import { randomUUID } from 'crypto';
import type { Logger } from 'pino';
import {
  computeCnicHash,
  encryptAes256Gcm,
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyOtpHash,
} from '../../core/crypto';
import { AppError } from '../../core/errors';
import {
  issuePhoneVerificationToken,
  verifyPhoneVerificationToken,
} from '../../core/jwt';
import {
  maskCnic,
  maskPhone,
  normalizePhone,
  validateCnic,
  validateDoctorDob,
  validateDoctorRegistration,
  validateEmail,
  validateFullName,
  validatePmdcNumber,
  validateStrongPassword,
  validateUploadedFile,
  type DoctorRegistrationFormInput,
  type FileLike,
} from '../../core/validation';
import type { CaptchaVerifier } from '../../integrations/captcha/captcha.adapter';
import type { EmailSender } from '../../integrations/email/email.adapter';
import type { DocumentVault } from '../../integrations/storage/documentVault.adapter';
import type { RateLimitStore } from '../../middleware/rateLimiter';
import type { AuthRepository } from '../../repositories/interfaces/auth.repository';
import type {
  DoctorDocumentType,
  DoctorRegistrationRepository,
  SpecializationRecord,
} from '../../repositories/interfaces/doctorRegistration.repository';
import { OTP_LOCKOUT_MS } from '../auth/auth.service';

export const REG_IP_WINDOW_MS = 60 * 60 * 1000; // 1 hour (AC-04.13)
export const REG_MAX_ATTEMPTS_PER_IP = 5; // AC-04.13
export const REG_CAPTCHA_FAILURE_THRESHOLD = 3; // AC-04.13
export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (AC-04.8)

export interface DoctorRegistrationServiceDeps {
  readonly doctorRepo: DoctorRegistrationRepository;
  readonly authRepo: AuthRepository;
  readonly documentVault: DocumentVault;
  readonly emailSender: EmailSender;
  readonly captchaVerifier: CaptchaVerifier;
  readonly rateLimitStore: RateLimitStore;
  readonly logger: Logger;
  readonly cnicEncryptionKeyHex: string;
  readonly cnicHmacKey: string;
  readonly jwtAccessSecret: string;
  readonly otpPepper: string;
  readonly bcryptRounds: number;
  readonly clientBaseUrl: string;
}

export interface DoctorRegistrationUploadedFiles {
  cnicFront?: FileLike;
  cnicBack?: FileLike;
  pmdcCertificate?: FileLike;
}

export class DoctorRegistrationService {
  constructor(private readonly deps: DoctorRegistrationServiceDeps) {}

  private attemptsKey(ip: string): string {
    return `doc-reg-attempts:${ip}`;
  }

  private failuresKey(ip: string): string {
    return `doc-reg-failures:${ip}`;
  }

  async listSpecializations(): Promise<SpecializationRecord[]> {
    return this.deps.doctorRepo.listSpecializations();
  }

  /**
   * Server-side validation for a single step of the 4-step doctor form (AC-04.14).
   */
  async validateStep(params: {
    step: number;
    data: Record<string, unknown>;
    now?: Date;
  }): Promise<{ valid: true; captchaRequired?: boolean }> {
    const now = params.now ?? new Date();
    const fields: Record<string, string> = {};
    const capture = (field: string, fn: () => void): void => {
      try {
        fn();
      } catch (error) {
        if (error instanceof AppError) {
          fields[field] = error.message;
        } else {
          throw error;
        }
      }
    };

    if (params.step === 1) {
      let cnicHash: string | undefined;
      capture('fullName', () => {
        validateFullName(String(params.data['fullName'] ?? ''), 'doctor');
      });
      capture('cnic', () => {
        const digits = validateCnic(String(params.data['cnic'] ?? ''));
        cnicHash = computeCnicHash(digits, this.deps.cnicHmacKey);
      });
      capture('dateOfBirth', () => {
        validateDoctorDob(String(params.data['dateOfBirth'] ?? ''), now);
      });
      if (Object.keys(fields).length > 0) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Please check your personal details', fields);
      }
      if (cnicHash) {
        const dup = await this.deps.doctorRepo.checkDuplicates({ cnicHash });
        if (dup.cnic) {
          throw new AppError(409, 'DUPLICATE_FIELD', 'This CNIC is already registered', {
            cnic: 'This CNIC is already registered',
          });
        }
      }
      return { valid: true };
    }

    if (params.step === 2) {
      let pmdcNumber: string | undefined;
      capture('pmdcNumber', () => {
        pmdcNumber = validatePmdcNumber(String(params.data['pmdcNumber'] ?? ''));
      });
      const slug = String(params.data['specializationSlug'] ?? '').trim().toLowerCase();
      if (!slug) {
        fields['specializationSlug'] = 'Select a specialization';
      } else {
        const spec = await this.deps.doctorRepo.findSpecializationBySlug(slug);
        if (!spec) {
          fields['specializationSlug'] = 'Selected specialization is not valid';
        }
      }
      const years = Number(params.data['yearsExperience']);
      if (!Number.isInteger(years) || years < 0 || years > 65) {
        fields['yearsExperience'] = 'Enter years of experience between 0 and 65';
      }
      if (Object.keys(fields).length > 0) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Please check your professional details', fields);
      }
      if (pmdcNumber) {
        const dup = await this.deps.doctorRepo.checkDuplicates({ pmdcNumber });
        if (dup.pmdcNumber) {
          throw new AppError(
            409,
            'DUPLICATE_FIELD',
            'This PMDC registration number is already registered',
            { pmdcNumber: 'This PMDC registration number is already registered' },
          );
        }
      }
      return { valid: true };
    }

    if (params.step === 3) {
      let email: string | undefined;
      let phoneE164: string | undefined;
      const fullName = String(params.data['fullName'] ?? '');
      capture('email', () => {
        email = validateEmail(String(params.data['email'] ?? ''));
      });
      capture('phone', () => {
        phoneE164 = normalizePhone(String(params.data['phone'] ?? ''));
      });
      capture('password', () => {
        validateStrongPassword(String(params.data['password'] ?? ''), { email, fullName });
      });
      if (params.data['password'] !== params.data['confirmPassword']) {
        fields['confirmPassword'] = 'Passwords do not match';
      }
      if (Object.keys(fields).length > 0) {
        throw new AppError(
          422,
          'VALIDATION_ERROR',
          'Please check your contact and security details',
          fields,
        );
      }
      const dup = await this.deps.doctorRepo.checkDuplicates({ email, phoneE164 });
      if (dup.email) {
        throw new AppError(409, 'DUPLICATE_FIELD', 'This email is already registered', {
          email: 'This email is already registered',
        });
      }
      if (dup.phone) {
        throw new AppError(409, 'DUPLICATE_FIELD', 'This mobile number is already registered', {
          phone: 'This mobile number is already registered',
        });
      }
      return { valid: true };
    }

    return { valid: true };
  }

  /**
   * Verifies a DOCTOR_REGISTER mobile OTP and returns a short-lived signed proof token (AC-04.8).
   */
  async verifyDoctorPhoneOtp(params: {
    otpId: string;
    code: string;
    now?: Date;
  }): Promise<{ phoneVerificationToken: string; maskedPhone: string }> {
    const now = params.now ?? new Date();
    const record = await this.deps.authRepo.findOtpById(params.otpId);

    if (
      !record ||
      record.purpose !== 'DOCTOR_REGISTER' ||
      record.smsFailed ||
      record.consumedAt !== null ||
      record.expiresAt <= now
    ) {
      throw new AppError(400, 'OTP_EXPIRED', 'Code expired. Request a new code');
    }

    const valid = verifyOtpHash(params.code, record.codeHash, this.deps.otpPepper);
    if (!valid) {
      const remaining = await this.deps.authRepo.decrementOtpAttempts(record.otpId, now);
      if (remaining === 0) {
        await this.deps.rateLimitStore.setBlock(
          `otp-lock:${record.phoneE164}`,
          OTP_LOCKOUT_MS,
          now.getTime(),
        );
      }
      throw new AppError(
        400,
        'OTP_INVALID',
        `Incorrect code. ${remaining} attempts left`,
        { code: `Incorrect code. ${remaining} attempts left` },
        { attemptsLeft: remaining },
      );
    }

    const consumed = await this.deps.authRepo.consumeOtpAtomic(record.otpId, now);
    if (!consumed) {
      throw new AppError(400, 'OTP_EXPIRED', 'Code expired. Request a new code');
    }

    return {
      phoneVerificationToken: issuePhoneVerificationToken(
        record.phoneE164,
        this.deps.jwtAccessSecret,
      ),
      maskedPhone: maskPhone(record.phoneE164),
    };
  }

  /**
   * Submits complete 4-step doctor registration (AC-04.1–AC-04.14, SEC-08, PRV-03).
   */
  async registerDoctor(params: {
    form: DoctorRegistrationFormInput;
    files: DoctorRegistrationUploadedFiles;
    phoneVerificationToken: string | undefined;
    captchaToken: string | undefined;
    ip: string;
    requestId?: string;
    now?: Date;
  }): Promise<{
    applicationId: string;
    status: 'PENDING_VERIFICATION';
    maskedCnic: string;
    message: string;
  }> {
    const now = params.now ?? new Date();
    const nowMs = now.getTime();

    // 1. Check IP rate limit (>5 attempts per hour blocked — AC-04.13)
    const attemptEntry = await this.deps.rateLimitStore.get(this.attemptsKey(params.ip), nowMs);
    if (attemptEntry && attemptEntry.count >= REG_MAX_ATTEMPTS_PER_IP) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Too many registration attempts. Please try again in an hour',
        undefined,
        { retryAfterSeconds: Math.ceil((attemptEntry.resetAt - nowMs) / 1000) },
      );
    }

    // 2. Check CAPTCHA requirement after 3 failures (AC-04.13)
    const failureEntry = await this.deps.rateLimitStore.get(this.failuresKey(params.ip), nowMs);
    const priorFailures = failureEntry?.count ?? 0;
    if (priorFailures >= REG_CAPTCHA_FAILURE_THRESHOLD) {
      const captchaValid = await this.deps.captchaVerifier.verify(params.captchaToken, params.ip);
      if (!captchaValid) {
        await this.deps.rateLimitStore.increment(this.attemptsKey(params.ip), REG_IP_WINDOW_MS, nowMs);
        await this.deps.rateLimitStore.increment(this.failuresKey(params.ip), REG_IP_WINDOW_MS, nowMs);
        throw new AppError(
          400,
          'CAPTCHA_REQUIRED',
          'Please complete the bot protection verification to continue',
          undefined,
          { captchaRequired: true },
        );
      }
    }

    await this.deps.rateLimitStore.increment(this.attemptsKey(params.ip), REG_IP_WINDOW_MS, nowMs);

    const recordFailure = async (error: AppError): Promise<never> => {
      const updated = await this.deps.rateLimitStore.increment(
        this.failuresKey(params.ip),
        REG_IP_WINDOW_MS,
        nowMs,
      );
      const captchaRequired = updated.count >= REG_CAPTCHA_FAILURE_THRESHOLD;
      throw new AppError(error.statusCode, error.code, error.message, error.fields, {
        ...error.meta,
        captchaRequired,
      });
    };

    // 3. Validate all form fields
    let validated;
    try {
      validated = validateDoctorRegistration(params.form, now);
    } catch (error) {
      if (error instanceof AppError) {
        return recordFailure(error);
      }
      throw error;
    }

    // 4. Verify mobile OTP token proof matches normalized phone (AC-04.8)
    if (!params.phoneVerificationToken) {
      return recordFailure(
        new AppError(422, 'PHONE_NOT_VERIFIED', 'Verify your mobile number by OTP before submitting', {
          phone: 'Verify your mobile number by OTP before submitting',
        }),
      );
    }
    try {
      const payload = verifyPhoneVerificationToken(
        params.phoneVerificationToken,
        this.deps.jwtAccessSecret,
      );
      if (payload.phoneE164 !== validated.phoneE164) {
        return recordFailure(
          new AppError(
            422,
            'PHONE_NOT_VERIFIED',
            'Verified mobile number does not match the entered number',
            { phone: 'Verified mobile number does not match the entered number' },
          ),
        );
      }
    } catch {
      return recordFailure(
        new AppError(
          422,
          'PHONE_NOT_VERIFIED',
          'Mobile verification expired. Please verify your number again',
          { phone: 'Mobile verification expired. Please verify your number again' },
        ),
      );
    }

    // 5. Verify specialization exists in catalogue
    const spec = await this.deps.doctorRepo.findSpecializationBySlug(validated.specializationSlug);
    if (!spec) {
      return recordFailure(
        new AppError(422, 'VALIDATION_ERROR', 'Selected specialization is not valid', {
          specializationSlug: 'Selected specialization is not valid',
        }),
      );
    }

    // 6. Validate uploaded documents by MIME, size & magic bytes (AC-04.9)
    if (!params.files.cnicFront) {
      return recordFailure(
        new AppError(422, 'VALIDATION_ERROR', 'CNIC front image is required', {
          cnicFront: 'CNIC front image is required',
        }),
      );
    }
    if (!params.files.cnicBack) {
      return recordFailure(
        new AppError(422, 'VALIDATION_ERROR', 'CNIC back image is required', {
          cnicBack: 'CNIC back image is required',
        }),
      );
    }

    try {
      validateUploadedFile(params.files.cnicFront, { fieldName: 'cnicFront' });
      validateUploadedFile(params.files.cnicBack, { fieldName: 'cnicBack' });
      if (params.files.pmdcCertificate) {
        validateUploadedFile(params.files.pmdcCertificate, { fieldName: 'pmdcCertificate' });
      }
    } catch (error) {
      if (error instanceof AppError) {
        return recordFailure(error);
      }
      throw error;
    }

    // 7. Duplicate uniqueness checks (CNIC hash, PMDC, email, phone — AC-04.11)
    const cnicHash = computeCnicHash(validated.cnicDigits, this.deps.cnicHmacKey);
    const dups = await this.deps.doctorRepo.checkDuplicates({
      cnicHash,
      pmdcNumber: validated.pmdcNumber,
      email: validated.email,
      phoneE164: validated.phoneE164,
    });

    if (dups.cnic) {
      return recordFailure(
        new AppError(409, 'DUPLICATE_FIELD', 'This CNIC is already registered', {
          cnic: 'This CNIC is already registered',
        }),
      );
    }
    if (dups.pmdcNumber) {
      return recordFailure(
        new AppError(
          409,
          'DUPLICATE_FIELD',
          'This PMDC registration number is already registered',
          { pmdcNumber: 'This PMDC registration number is already registered' },
        ),
      );
    }
    if (dups.email) {
      return recordFailure(
        new AppError(409, 'DUPLICATE_FIELD', 'This email is already registered', {
          email: 'This email is already registered',
        }),
      );
    }
    if (dups.phone) {
      return recordFailure(
        new AppError(409, 'DUPLICATE_FIELD', 'This mobile number is already registered', {
          phone: 'This mobile number is already registered',
        }),
      );
    }

    // 8. Encrypt CNIC & documents, hash password (AC-04.12, SEC-01, SEC-08)
    const cnicEncrypted = encryptAes256Gcm(validated.cnicDigits, this.deps.cnicEncryptionKeyHex);
    const passwordHash = await hashPassword(validated.password, this.deps.bcryptRounds);

    const filesToStore: Array<{ type: DoctorDocumentType; file: FileLike }> = [
      { type: 'CNIC_FRONT', file: params.files.cnicFront },
      { type: 'CNIC_BACK', file: params.files.cnicBack },
    ];
    if (params.files.pmdcCertificate) {
      filesToStore.push({ type: 'PMDC_CERTIFICATE', file: params.files.pmdcCertificate });
    }

    const storedDocs: Array<{
      type: DoctorDocumentType;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    for (const item of filesToStore) {
      const storageKey = `${randomUUID()}.enc`;
      await this.deps.documentVault.storeEncrypted(storageKey, item.file.buffer, item.file.mimetype);
      storedDocs.push({
        type: item.type,
        storageKey,
        mimeType: item.file.mimetype,
        sizeBytes: item.file.size,
      });
    }

    // 9. Create single-use 24-hour email verification token (AC-04.8)
    const rawEmailToken = generateOpaqueToken(32);
    const emailVerifyTokenHash = sha256Hex(rawEmailToken);
    const emailVerifyExpiresAt = new Date(nowMs + EMAIL_VERIFY_TTL_MS);

    let created;
    try {
      created = await this.deps.doctorRepo.createDoctorApplication({
        fullName: validated.fullName,
        cnicEncrypted,
        cnicHash,
        pmdcNumber: validated.pmdcNumber,
        dateOfBirth: validated.dateOfBirth,
        specializationId: spec.specializationId,
        yearsExperience: validated.yearsExperience,
        email: validated.email,
        phoneE164: validated.phoneE164,
        passwordHash,
        termsAcceptedAt: now,
        emailVerifyTokenHash,
        emailVerifyExpiresAt,
        documents: storedDocs,
        requestId: params.requestId,
      });
    } catch (error) {
      // Cleanup encrypted files if DB transaction failed
      for (const doc of storedDocs) {
        await this.deps.documentVault.delete(doc.storageKey).catch(() => undefined);
      }
      throw error;
    }

    // 10. Dispatch confirmation + 24h email verification link (non-blocking failure)
    const verifyUrl = `${this.deps.clientBaseUrl}/doctor/verify-email?token=${encodeURIComponent(rawEmailToken)}`;
    try {
      await this.deps.emailSender.send({
        to: validated.email,
        subject: 'SehatLink — Doctor Application Submitted',
        text: `Application submitted. We will verify your CNIC and PMDC details within 3 working days.\n\nPlease verify your email address within 24 hours: ${verifyUrl}`,
      });
    } catch (error) {
      this.deps.logger.error(
        { err: error instanceof Error ? error.message : 'Email send failed' },
        'Failed to deliver doctor confirmation email',
      );
    }

    return {
      applicationId: created.applicationId,
      status: 'PENDING_VERIFICATION',
      maskedCnic: maskCnic(validated.cnicDigits),
      message: 'Application submitted. We will verify your CNIC and PMDC details within 3 working days',
    };
  }

  /**
   * Verifies a doctor's email address from the single-use 24-hour link (AC-04.8).
   */
  async verifyDoctorEmail(params: { token: string; now?: Date }): Promise<void> {
    const now = params.now ?? new Date();
    const tokenHash = sha256Hex(params.token);
    const record = await this.deps.doctorRepo.findEmailVerifyToken(tokenHash);
    if (!record || record.usedAt !== null || record.expiresAt <= now) {
      throw new AppError(410, 'LINK_EXPIRED', 'Link expired');
    }
    await this.deps.doctorRepo.markEmailVerified(record.tokenId, record.userId, now);
  }
}
