import { randomUUID } from 'crypto';
import type { Logger } from 'pino';
import {
  generateOpaqueToken,
  generateOtpCode,
  generatePatientCode,
  hashOtp,
  sha256Hex,
  verifyOtpHash,
} from '../../core/crypto';
import { AppError } from '../../core/errors';
import {
  REFRESH_TOKEN_TTL_SECONDS,
  issueAccessToken,
} from '../../core/jwt';
import { maskPhone, normalizePhone, validateFullName } from '../../core/validation';
import type { SmsSender } from '../../integrations/sms/sms.adapter';
import type { RateLimitStore } from '../../middleware/rateLimiter';
import type {
  AuthRepository,
  AuthUserRecord,
  OtpPurposeType,
} from '../../repositories/interfaces/auth.repository';

export const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes (AC-01.5)
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds (AC-01.7)
export const OTP_RESEND_WINDOW_MS = 15 * 60 * 1000; // 15 minutes (AC-01.7)
export const OTP_MAX_SENDS_PER_15M = 4; // 1 initial + 3 resends (AC-01.7)
export const OTP_HOUR_WINDOW_MS = 60 * 60 * 1000; // 1 hour (AC-01.8)
export const OTP_MAX_PER_PHONE_PER_HOUR = 5; // AC-01.8
export const OTP_MAX_PER_IP_PER_HOUR = 20; // AC-01.8
export const OTP_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes after 5 wrong attempts (AC-01.5)

export interface PublicUserDto {
  readonly userId: string;
  readonly role: AuthUserRecord['role'];
  readonly accountStatus: AuthUserRecord['accountStatus'];
  readonly fullName: string | null;
  readonly patientCode: string | null;
  readonly maskedPhone: string | null;
  readonly phoneVerified: boolean;
  readonly preferredLanguage: string;
}

export function toPublicUserDto(user: AuthUserRecord): PublicUserDto {
  return {
    userId: user.userId,
    role: user.role,
    accountStatus: user.accountStatus,
    fullName: user.fullName,
    patientCode: user.patientCode,
    maskedPhone: user.phoneE164 ? maskPhone(user.phoneE164) : null,
    phoneVerified: user.phoneVerifiedAt !== null,
    preferredLanguage: user.preferredLanguage,
  };
}

export interface AuthServiceDeps {
  readonly authRepo: AuthRepository;
  readonly smsSender: SmsSender;
  readonly rateLimitStore: RateLimitStore;
  readonly logger: Logger;
  readonly jwtAccessSecret: string;
  readonly otpPepper: string;
}

export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  private lockoutKey(phoneE164: string): string {
    return `otp-lock:${phoneE164}`;
  }

  /**
   * Generates and dispatches a 6-digit OTP adhering to NIST SP 800-63B (AC-01.1–AC-01.9, REL-07).
   * Raw OTP values are NEVER logged.
   */
  async requestOtp(params: {
    phone: string;
    purpose: OtpPurposeType;
    ip: string;
    now?: Date;
  }): Promise<{ otpId: string; maskedPhone: string; resendAfter: number; expiresIn: number }> {
    const now = params.now ?? new Date();
    const nowMs = now.getTime();
    const phoneE164 = normalizePhone(params.phone);

    // 1. Check 15-minute wrong-attempt lockout (AC-01.5)
    const lockUntil = await this.deps.rateLimitStore.getBlockUntil(this.lockoutKey(phoneE164), nowMs);
    if (lockUntil && lockUntil > nowMs) {
      const minutes = Math.max(1, Math.ceil((lockUntil - nowMs) / 60_000));
      throw new AppError(
        429,
        'RATE_LIMITED',
        `Too many attempts. Try again in ${minutes} minutes`,
        undefined,
        { retryAfterSeconds: Math.ceil((lockUntil - nowMs) / 1000) },
      );
    }

    // 2. Check hourly phone & IP limits (AC-01.8)
    const hourAgo = new Date(nowMs - OTP_HOUR_WINDOW_MS);
    const [phoneHourCount, ipHourCount] = await Promise.all([
      this.deps.authRepo.countRecentOtpsByPhone(phoneE164, hourAgo),
      this.deps.authRepo.countRecentOtpsByIp(params.ip, hourAgo),
    ]);

    if (phoneHourCount >= OTP_MAX_PER_PHONE_PER_HOUR || ipHourCount >= OTP_MAX_PER_IP_PER_HOUR) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Too many attempts. Try again in 60 minutes',
        undefined,
        { retryAfterSeconds: 3600 },
      );
    }

    // 3. Check 30s resend cooldown and max 3 resends per 15 min (AC-01.7)
    const latest = await this.deps.authRepo.findLatestOtpByPhonePurpose(phoneE164, params.purpose);
    if (latest) {
      const elapsedMs = nowMs - latest.createdAt.getTime();
      if (elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
        throw new AppError(
          429,
          'RESEND_COOLDOWN',
          `Please wait ${retryAfterSeconds} seconds before requesting another code`,
          undefined,
          { retryAfterSeconds },
        );
      }
    }

    const fifteenMinAgo = new Date(nowMs - OTP_RESEND_WINDOW_MS);
    const recentResendCount = await this.deps.authRepo.countRecentOtpsByPhonePurpose(
      phoneE164,
      params.purpose,
      fifteenMinAgo,
    );
    if (recentResendCount >= OTP_MAX_SENDS_PER_15M) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Too many attempts. Try again in 15 minutes',
        undefined,
        { retryAfterSeconds: 900 },
      );
    }

    // 4. Invalidate previous active OTPs for same phone+purpose (AC-01.7)
    await this.deps.authRepo.invalidateActiveOtps(phoneE164, params.purpose, now);

    // 5. Generate CSPRNG 6-digit OTP and store only salted scrypt hash (AC-01.8)
    const rawOtp = generateOtpCode();
    const codeHash = hashOtp(rawOtp, this.deps.otpPepper);
    const existingUser = await this.deps.authRepo.findUserByPhone(phoneE164);

    const record = await this.deps.authRepo.createOtp({
      phoneE164,
      userId: existingUser?.userId ?? null,
      purpose: params.purpose,
      codeHash,
      expiresAt: new Date(nowMs + OTP_EXPIRY_MS),
      requestIp: params.ip,
      createdAt: now,
    });

    // 6. Send via replaceable SMS adapter; failed sends do NOT count against limits (AC-01.9, REL-07)
    try {
      await this.deps.smsSender.send(
        phoneE164,
        `Your SehatLink verification code is ${rawOtp}. It expires in 5 minutes. Do not share this code.`,
      );
    } catch (error) {
      await this.deps.authRepo.markOtpSmsFailed(record.otpId, now);
      this.deps.logger.error(
        { err: error instanceof Error ? error.message : 'SMS send failed', purpose: params.purpose },
        'Failed to deliver OTP SMS',
      );
      throw new AppError(
        503,
        'SMS_DELIVERY_FAILED',
        'We could not send the code. Please try again',
      );
    }

    return {
      otpId: record.otpId,
      maskedPhone: maskPhone(phoneE164),
      resendAfter: OTP_RESEND_COOLDOWN_MS / 1000,
      expiresIn: OTP_EXPIRY_MS / 1000,
    };
  }

  /**
   * Verifies a patient login OTP and issues HttpOnly session tokens (AC-01.3–AC-01.6, AC-01.10).
   */
  async verifyPatientLoginOtp(params: {
    otpId: string;
    code: string;
    userAgent: string | null;
    now?: Date;
  }): Promise<{
    user: PublicUserDto;
    isNew: boolean;
    requiresFullName: boolean;
    tokens: { accessToken: string; refreshToken: string };
  }> {
    const now = params.now ?? new Date();
    const record = await this.deps.authRepo.findOtpById(params.otpId);

    if (
      !record ||
      record.purpose !== 'PATIENT_LOGIN' ||
      record.smsFailed ||
      record.consumedAt !== null ||
      record.expiresAt <= now
    ) {
      throw new AppError(400, 'OTP_EXPIRED', 'Code expired. Request a new code');
    }

    const isValid = verifyOtpHash(params.code, record.codeHash, this.deps.otpPepper);
    if (!isValid) {
      const remaining = await this.deps.authRepo.decrementOtpAttempts(record.otpId, now);
      if (remaining === 0) {
        await this.deps.rateLimitStore.setBlock(
          this.lockoutKey(record.phoneE164),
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

    // Single-use atomic consumption (prevents replay attacks)
    const consumed = await this.deps.authRepo.consumeOtpAtomic(record.otpId, now);
    if (!consumed) {
      throw new AppError(400, 'OTP_EXPIRED', 'Code expired. Request a new code');
    }

    // Find existing or create new Active patient (no duplicates — AC-01.3, AC-01.4)
    let user = await this.deps.authRepo.findUserByPhone(record.phoneE164);
    let isNew = false;

    if (user) {
      if (user.accountStatus === 'SUSPENDED') {
        throw new AppError(
          403,
          'ACCOUNT_SUSPENDED',
          'Your account is suspended. Please contact support',
        );
      }
    } else {
      user = await this.deps.authRepo.createActivePatient({
        phoneE164: record.phoneE164,
        patientCode: generatePatientCode(),
        now,
      });
      isNew = true;
    }

    // Issue refresh session & 1-hour access JWT (SEC-02)
    const refreshToken = generateOpaqueToken(32);
    const session = await this.deps.authRepo.createSession({
      userId: user.userId,
      familyId: randomUUID(),
      refreshTokenHash: sha256Hex(refreshToken),
      userAgent: params.userAgent,
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000),
      now,
    });

    const accessToken = issueAccessToken(
      {
        sub: user.userId,
        role: user.role,
        accountStatus: user.accountStatus,
        sessionId: session.sessionId,
      },
      this.deps.jwtAccessSecret,
    );

    return {
      user: toPublicUserDto(user),
      isNew,
      requiresFullName: !user.fullName,
      tokens: { accessToken, refreshToken },
    };
  }

  /**
   * Saves initial full name for a newly registered patient (AC-01.3).
   */
  async setInitialPatientName(params: {
    userId: string;
    fullName: string;
  }): Promise<PublicUserDto> {
    const validatedName = validateFullName(params.fullName, 'patient');
    const user = await this.deps.authRepo.findUserById(params.userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    }
    if (user.role !== 'PATIENT') {
      throw new AppError(403, 'FORBIDDEN', 'Only patients can use this endpoint');
    }
    if (user.accountStatus === 'SUSPENDED') {
      throw new AppError(
        403,
        'ACCOUNT_SUSPENDED',
        'Your account is suspended. Please contact support',
      );
    }
    const updated = await this.deps.authRepo.updatePatientFullName(user.userId, validatedName);
    return toPublicUserDto(updated);
  }

  async getCurrentUser(userId: string): Promise<PublicUserDto> {
    const user = await this.deps.authRepo.findUserById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    }
    return toPublicUserDto(user);
  }
}
