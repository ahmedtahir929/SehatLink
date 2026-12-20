import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const SCRYPT_KEY_LENGTH = 32;
const AES_IV_LENGTH = 12;
const AES_TAG_LENGTH = 16;

/**
 * Generates a cryptographically strong 6-digit numeric OTP (NIST SP 800-63B).
 */
export function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * Hashes a 6-digit OTP with a unique per-OTP random salt using scrypt.
 * Format: `<saltHex>:<hashHex>`
 */
export function hashOtp(code: string, pepper = ''): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(`${code}:${pepper}`, salt, SCRYPT_KEY_LENGTH);
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}

/**
 * Verifies an OTP input against its stored salted hash using constant-time comparison.
 */
export function verifyOtpHash(code: string, storedHash: string, pepper = ''): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) {
    return false;
  }
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (expected.length !== SCRYPT_KEY_LENGTH) {
    return false;
  }
  const actual = crypto.scryptSync(`${code}:${pepper}`, salt, SCRYPT_KEY_LENGTH);
  return crypto.timingSafeEqual(actual, expected);
}

/**
 * Hashes a staff password using salted bcrypt (SEC-01).
 */
export async function hashPassword(plain: string, rounds = 12): Promise<string> {
  return bcrypt.hash(plain, rounds);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 */
export async function comparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Encrypts sensitive bytes or text using AES-256-GCM.
 * Returns packed buffer: [12-byte IV][16-byte AuthTag][Ciphertext].
 */
export function encryptAes256Gcm(plaintext: Buffer | string, keyHex: string): Buffer {
  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 32) {
    throw new Error('AES-256-GCM key must be 32 bytes (64 hex characters)');
  }
  const iv = crypto.randomBytes(AES_IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const input = typeof plaintext === 'string' ? Buffer.from(plaintext, 'utf8') : plaintext;
  const encrypted = Buffer.concat([cipher.update(input), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]);
}

/**
 * Decrypts a buffer previously created by `encryptAes256Gcm`.
 */
export function decryptAes256Gcm(payload: Buffer, keyHex: string): Buffer {
  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 32) {
    throw new Error('AES-256-GCM key must be 32 bytes (64 hex characters)');
  }
  if (payload.length < AES_IV_LENGTH + AES_TAG_LENGTH) {
    throw new Error('Invalid AES-256-GCM payload length');
  }
  const iv = payload.subarray(0, AES_IV_LENGTH);
  const authTag = payload.subarray(AES_IV_LENGTH, AES_IV_LENGTH + AES_TAG_LENGTH);
  const encrypted = payload.subarray(AES_IV_LENGTH + AES_TAG_LENGTH);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

/**
 * Computes a deterministic keyed HMAC-SHA256 hash of a normalized 13-digit CNIC
 * for uniqueness checks without decrypting stored CNICs (SDS Table 15 & Table 25).
 */
export function computeCnicHash(normalizedCnic13: string, hmacKey: string): string {
  return crypto.createHmac('sha256', hmacKey).update(normalizedCnic13).digest('hex');
}

/**
 * SHA-256 hex digest (64 chars) used for refresh tokens and one-time email links.
 */
export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Generates a cryptographically strong opaque token (base64url).
 */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Generates a readable Patient ID (e.g., `SL-0048291`).
 */
export function generatePatientCode(): string {
  const num = crypto.randomInt(1000000, 9999999);
  return `SL-${num}`;
}
