import { AppError } from './errors';

const PK_LOCAL_PHONE_REGEX = /^0(3\d{9})$/;
const PK_E164_PHONE_REGEX = /^\+92(3\d{9})$/;
const PK_INTL_ZEROS_REGEX = /^0092(3\d{9})$/;
const PK_NAKED_REGEX = /^(3\d{9})$/;

const CNIC_PLAIN_REGEX = /^\d{13}$/;
const CNIC_DASHED_REGEX = /^\d{5}-\d{7}-\d$/;

const PATIENT_NAME_REGEX = /^[A-Za-z][A-Za-z\s]{1,49}$/;
const DOCTOR_NAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{2,59}$/;
const PMDC_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{1,13}[A-Za-z0-9])$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password@123',
  'admin@123',
  'qwerty123',
  'qwerty@123',
  'welcome1',
  'welcome@123',
  'pakistan1',
  'pakistan@123',
  '12345678',
  '123456789',
  'abc@1234',
  'letmein1!',
  'p@ssw0rd',
  'p@ssword1',
  'doctor@123',
  'sehatlink1',
  'sehatlink@123',
]);

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB (AC-04.9)

export const ALLOWED_DOCUMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

export interface FileLike {
  readonly originalname: string;
  readonly mimetype: string;
  readonly size: number;
  readonly buffer: Buffer;
}

export interface DoctorRegistrationFormInput {
  fullName: string;
  cnic: string;
  dateOfBirth: string;
  pmdcNumber: string;
  specializationSlug: string;
  yearsExperience: number | string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean | string;
}

/**
 * Normalizes Pakistani mobile numbers to E.164 (`+923XXXXXXXXX`).
 * Throws `AppError(400, 'INVALID_PHONE', ...)` on invalid input (AC-01.1, AC-01.2).
 */
export function normalizePhone(input: string): string {
  if (typeof input !== 'string') {
    throw new AppError(400, 'INVALID_PHONE', 'Enter a valid Pakistani mobile number', {
      phone: 'Enter a valid Pakistani mobile number',
    });
  }

  const compact = input.trim().replace(/[\s()-]/g, '');

  const e164Match = PK_E164_PHONE_REGEX.exec(compact);
  if (e164Match?.[1]) {
    return `+92${e164Match[1]}`;
  }
  const intlMatch = PK_INTL_ZEROS_REGEX.exec(compact);
  if (intlMatch?.[1]) {
    return `+92${intlMatch[1]}`;
  }
  const localMatch = PK_LOCAL_PHONE_REGEX.exec(compact);
  if (localMatch?.[1]) {
    return `+92${localMatch[1]}`;
  }
  const nakedMatch = PK_NAKED_REGEX.exec(compact);
  if (nakedMatch?.[1]) {
    return `+92${nakedMatch[1]}`;
  }

  throw new AppError(400, 'INVALID_PHONE', 'Enter a valid Pakistani mobile number', {
    phone: 'Enter a valid Pakistani mobile number',
  });
}

/**
 * Formats an E.164 Pakistani number as masked display text (e.g., `+92 3•• •••• 45`).
 */
export function maskPhone(e164: string): string {
  const lastTwo = e164.slice(-2);
  return `+92 3•• •••• ${lastTwo}`;
}

/**
 * Validates and normalizes a Pakistani CNIC number to 13 digits only (AC-04.3).
 * Accepts either `3520212345671` or strictly dashed `35202-1234567-1`.
 */
export function validateCnic(input: string): string {
  const trimmed = (input ?? '').trim();
  if (CNIC_PLAIN_REGEX.test(trimmed)) {
    return trimmed;
  }
  if (CNIC_DASHED_REGEX.test(trimmed)) {
    return trimmed.replace(/-/g, '');
  }
  throw new AppError(422, 'INVALID_CNIC', 'Enter a valid 13-digit CNIC number', {
    cnic: 'Enter a valid 13-digit CNIC number',
  });
}

/**
 * Masks a 13-digit CNIC as `XXXXX-XXXXXXX-1` (AC-04.12).
 */
export function maskCnic(digits13: string): string {
  return `XXXXX-XXXXXXX-${digits13.slice(-1)}`;
}

/**
 * Validates full name for patients (2–50 letters/spaces) or doctors (3–60 chars, CNIC-safe punctuation).
 */
export function validateFullName(name: string, context: 'patient' | 'doctor'): string {
  const normalized = (name ?? '').trim().replace(/\s+/g, ' ');
  if (context === 'patient') {
    if (normalized.length < 2 || normalized.length > 50 || !PATIENT_NAME_REGEX.test(normalized)) {
      throw new AppError(400, 'INVALID_NAME', 'Enter your full name (2–50 letters)', {
        fullName: 'Enter your full name (2–50 letters)',
      });
    }
    return normalized;
  }
  if (normalized.length < 3 || normalized.length > 60 || !DOCTOR_NAME_REGEX.test(normalized)) {
    throw new AppError(422, 'INVALID_NAME', 'Enter your name exactly as on your CNIC', {
      fullName: 'Enter your name exactly as on your CNIC',
    });
  }
  return normalized;
}

/**
 * Validates doctor date of birth: real past calendar date and age >= 22 (AC-04.4).
 */
export function validateDoctorDob(dobStr: string, now: Date = new Date()): Date {
  const trimmed = (dobStr ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new AppError(422, 'INVALID_DOB', 'Enter a valid date of birth as shown on your CNIC', {
      dateOfBirth: 'Enter a valid date of birth as shown on your CNIC',
    });
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    year < 1900
  ) {
    throw new AppError(422, 'INVALID_DOB', 'Enter a valid date of birth as shown on your CNIC', {
      dateOfBirth: 'Enter a valid date of birth as shown on your CNIC',
    });
  }

  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (date.getTime() >= todayUtc) {
    throw new AppError(422, 'INVALID_DOB', 'Enter a valid date of birth as shown on your CNIC', {
      dateOfBirth: 'Enter a valid date of birth as shown on your CNIC',
    });
  }

  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }

  if (age < 22) {
    throw new AppError(422, 'INVALID_DOB', 'Enter a valid date of birth as shown on your CNIC', {
      dateOfBirth: 'Enter a valid date of birth as shown on your CNIC',
    });
  }

  return date;
}

/**
 * Validates PMDC registration number: 3–15 alphanumeric characters, hyphens allowed (AC-04.6).
 */
export function validatePmdcNumber(pmdc: string): string {
  const normalized = (pmdc ?? '').trim().toUpperCase();
  if (normalized.length < 3 || normalized.length > 15 || !PMDC_REGEX.test(normalized)) {
    throw new AppError(
      422,
      'INVALID_PMDC',
      'Enter a valid PMDC registration number (3–15 alphanumeric characters)',
      { pmdcNumber: 'Enter a valid PMDC registration number (3–15 alphanumeric characters)' },
    );
  }
  return normalized;
}

/**
 * Validates email format and normalizes to lowercase.
 */
export function validateEmail(email: string): string {
  const normalized = (email ?? '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized) || normalized.length > 254) {
    throw new AppError(422, 'INVALID_EMAIL', 'Enter a valid email address', {
      email: 'Enter a valid email address',
    });
  }
  return normalized;
}

/**
 * Validates password complexity, blocklist, and ensures it does not contain email or name (AC-04.7).
 */
export function validateStrongPassword(
  password: string,
  context: { email?: string; fullName?: string } = {},
): void {
  const value = password ?? '';
  if (value.length < 8 || value.length > 64) {
    throw new AppError(
      422,
      'WEAK_PASSWORD',
      'Password must be 8–64 characters with uppercase, lowercase, digit, and special character',
      {
        password:
          'Password must be 8–64 characters with uppercase, lowercase, digit, and special character',
      },
    );
  }
  const hasUpper = /[A-Z]/.test(value);
  const hasLower = /[a-z]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasSpecial = /[^A-Za-z0-9]/.test(value);
  if (!hasUpper || !hasLower || !hasDigit || !hasSpecial) {
    throw new AppError(
      422,
      'WEAK_PASSWORD',
      'Password must include an uppercase letter, lowercase letter, digit, and special character',
      {
        password:
          'Password must include an uppercase letter, lowercase letter, digit, and special character',
      },
    );
  }

  const lower = value.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    throw new AppError(
      422,
      'WEAK_PASSWORD',
      'Password is too common. Choose a stronger password',
      { password: 'Password is too common. Choose a stronger password' },
    );
  }

  if (context.email) {
    const emailLocal = context.email.split('@')[0]?.toLowerCase() ?? '';
    if (emailLocal.length >= 3 && lower.includes(emailLocal)) {
      throw new AppError(422, 'WEAK_PASSWORD', 'Password must not contain your email address', {
        password: 'Password must not contain your email address',
      });
    }
  }

  if (context.fullName) {
    const tokens = context.fullName
      .toLowerCase()
      .split(/[\s.'-]+/)
      .filter((token) => token.length >= 3);
    for (const token of tokens) {
      if (lower.includes(token)) {
        throw new AppError(422, 'WEAK_PASSWORD', 'Password must not contain your name', {
          password: 'Password must not contain your name',
        });
      }
    }
  }
}

/**
 * Inspects binary magic bytes to verify uploaded files are genuinely JPEG, PNG, or PDF (OWASP A04/A05, AC-04.9).
 */
export function hasValidDocumentMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length < 4) {
    return false;
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export function validateUploadedFile(
  file: FileLike,
  options: { fieldName: string; maxBytes?: number },
): void {
  const maxBytes = options.maxBytes ?? MAX_DOCUMENT_BYTES;
  if (!ALLOWED_DOCUMENT_MIMES.has(file.mimetype)) {
    throw new AppError(
      422,
      'INVALID_FILE_TYPE',
      'Only JPG, PNG, or PDF files are accepted',
      { [options.fieldName]: 'Only JPG, PNG, or PDF files are accepted' },
    );
  }
  if (file.size <= 0 || file.buffer.length <= 0) {
    throw new AppError(422, 'UNREADABLE_FILE', 'Uploaded file is empty or unreadable', {
      [options.fieldName]: 'Uploaded file is empty or unreadable',
    });
  }
  if (file.size > maxBytes || file.buffer.length > maxBytes) {
    throw new AppError(413, 'FILE_TOO_LARGE', 'File size must be 5 MB or less', {
      [options.fieldName]: 'File size must be 5 MB or less',
    });
  }
  if (!hasValidDocumentMagicBytes(file.buffer, file.mimetype)) {
    throw new AppError(
      422,
      'UNREADABLE_FILE',
      'Uploaded file is unreadable or does not match its file type',
      { [options.fieldName]: 'Uploaded file is unreadable or does not match its file type' },
    );
  }
}

export interface ValidatedDoctorRegistration {
  fullName: string;
  cnicDigits: string;
  dateOfBirth: Date;
  pmdcNumber: string;
  specializationSlug: string;
  yearsExperience: number;
  email: string;
  phoneE164: string;
  password: string;
}

/**
 * Validates the complete 4-step doctor registration payload (SRS Table 21 contract).
 * Collects field-specific errors rather than stopping at the first error.
 */
export function validateDoctorRegistration(
  form: DoctorRegistrationFormInput,
  now: Date = new Date(),
): ValidatedDoctorRegistration {
  const fields: Record<string, string> = {};
  let fullName = '';
  let cnicDigits = '';
  let dateOfBirth = new Date(0);
  let pmdcNumber = '';
  let email = '';
  let phoneE164 = '';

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

  capture('fullName', () => {
    fullName = validateFullName(form.fullName, 'doctor');
  });
  capture('cnic', () => {
    cnicDigits = validateCnic(form.cnic);
  });
  capture('dateOfBirth', () => {
    dateOfBirth = validateDoctorDob(form.dateOfBirth, now);
  });
  capture('pmdcNumber', () => {
    pmdcNumber = validatePmdcNumber(form.pmdcNumber);
  });

  const specializationSlug = (form.specializationSlug ?? '').trim().toLowerCase();
  if (!specializationSlug) {
    fields['specializationSlug'] = 'Select a specialization';
  }

  const yearsNum =
    typeof form.yearsExperience === 'number'
      ? form.yearsExperience
      : Number((form.yearsExperience ?? '').trim());
  if (!Number.isInteger(yearsNum) || yearsNum < 0 || yearsNum > 65) {
    fields['yearsExperience'] = 'Enter years of experience between 0 and 65';
  }

  capture('email', () => {
    email = validateEmail(form.email);
  });
  capture('phone', () => {
    phoneE164 = normalizePhone(form.phone);
  });
  capture('password', () => {
    validateStrongPassword(form.password, { email, fullName });
  });

  if (form.password !== form.confirmPassword) {
    fields['confirmPassword'] = 'Passwords do not match';
  }

  const terms =
    form.termsAccepted === true || form.termsAccepted === 'true' || form.termsAccepted === '1';
  if (!terms) {
    fields['termsAccepted'] = 'You must accept the terms and privacy policy';
  }

  if (Object.keys(fields).length > 0) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'Please correct the highlighted fields and try again',
      fields,
    );
  }

  return {
    fullName,
    cnicDigits,
    dateOfBirth,
    pmdcNumber,
    specializationSlug,
    yearsExperience: yearsNum,
    email,
    phoneE164,
    password: form.password,
  };
}
