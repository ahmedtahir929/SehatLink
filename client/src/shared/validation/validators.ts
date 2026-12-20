/**
 * Browser-side validation mirroring server rules (`server/src/core/validation.ts`).
 * Per AC-04.14, validation runs in the browser AND again on the server.
 */

const PK_LOCAL_PHONE = /^0(3\d{9})$/;
const PK_E164_PHONE = /^\+92(3\d{9})$/;
const PK_NAKED_PHONE = /^(3\d{9})$/;

const CNIC_PLAIN = /^\d{13}$/;
const CNIC_DASHED = /^\d{5}-\d{7}-\d$/;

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

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

export function validatePakistaniPhone(input: string): string | undefined {
  const compact = input.trim().replace(/[\s()-]/g, '');
  if (PK_E164_PHONE.test(compact) || PK_LOCAL_PHONE.test(compact) || PK_NAKED_PHONE.test(compact)) {
    return undefined;
  }
  return 'Enter a valid Pakistani mobile number';
}

export function validatePatientName(input: string): string | undefined {
  const normalized = input.trim().replace(/\s+/g, ' ');
  if (normalized.length < 2 || normalized.length > 50 || !PATIENT_NAME_REGEX.test(normalized)) {
    return 'Enter your full name (2–50 letters)';
  }
  return undefined;
}

export function validateDoctorName(input: string): string | undefined {
  const normalized = input.trim().replace(/\s+/g, ' ');
  if (normalized.length < 3 || normalized.length > 60 || !DOCTOR_NAME_REGEX.test(normalized)) {
    return 'Enter your name exactly as on your CNIC';
  }
  return undefined;
}

export function validateCnicInput(input: string): string | undefined {
  const trimmed = input.trim();
  if (CNIC_PLAIN.test(trimmed) || CNIC_DASHED.test(trimmed)) {
    return undefined;
  }
  return 'Enter a valid 13-digit CNIC number';
}

export function validateDoctorDobInput(dobStr: string, now: Date = new Date()): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobStr.trim());
  if (!match) {
    return 'Enter a valid date of birth as shown on your CNIC';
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
    return 'Enter a valid date of birth as shown on your CNIC';
  }
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (date.getTime() >= todayUtc) {
    return 'Enter a valid date of birth as shown on your CNIC';
  }
  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  if (age < 22) {
    return 'Enter a valid date of birth as shown on your CNIC';
  }
  return undefined;
}

export function validatePmdcInput(input: string): string | undefined {
  const normalized = input.trim().toUpperCase();
  if (normalized.length < 3 || normalized.length > 15 || !PMDC_REGEX.test(normalized)) {
    return 'Enter a valid PMDC registration number (3–15 alphanumeric characters)';
  }
  return undefined;
}

export function validateEmailInput(input: string): string | undefined {
  const normalized = input.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized) || normalized.length > 254) {
    return 'Enter a valid email address';
  }
  return undefined;
}

export function validatePasswordInput(
  password: string,
  context: { email?: string; fullName?: string } = {},
): string | undefined {
  if (password.length < 8 || password.length > 64) {
    return 'Password must be 8–64 characters with uppercase, lowercase, digit, and special character';
  }
  if (
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return 'Password must include an uppercase letter, lowercase letter, digit, and special character';
  }
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    return 'Password is too common. Choose a stronger password';
  }
  if (context.email) {
    const emailLocal = context.email.split('@')[0]?.toLowerCase() ?? '';
    if (emailLocal.length >= 3 && lower.includes(emailLocal)) {
      return 'Password must not contain your email address';
    }
  }
  if (context.fullName) {
    const tokens = context.fullName
      .toLowerCase()
      .split(/[\s.'-]+/)
      .filter((t) => t.length >= 3);
    for (const token of tokens) {
      if (lower.includes(token)) {
        return 'Password must not contain your name';
      }
    }
  }
  return undefined;
}

export function validateDocumentFile(file: File): string | undefined {
  if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
    return 'Only JPG, PNG, or PDF files are accepted';
  }
  if (file.size <= 0) {
    return 'Uploaded file is empty or unreadable';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'File size must be 5 MB or less';
  }
  return undefined;
}
