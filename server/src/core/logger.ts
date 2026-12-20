import crypto from 'crypto';
import pino, { type Logger } from 'pino';

export const REDACT_PATHS = [
  'password',
  'confirmPassword',
  'newPassword',
  'passwordHash',
  'otp',
  'code',
  'codeHash',
  'cnic',
  'cnicNumber',
  'cnicEncrypted',
  'token',
  'accessToken',
  'refreshToken',
  'phoneVerificationToken',
  'captchaToken',
  'authorization',
  'cookie',
  'req.headers.authorization',
  'req.headers.cookie',
  '*.password',
  '*.otp',
  '*.code',
  '*.cnic',
  '*.token',
];

export function createLogger(nodeEnv: string): Logger {
  return pino({
    level: nodeEnv === 'test' ? 'silent' : process.env['LOG_LEVEL'] ?? 'info',
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    base: {
      service: 'sehatlink-api',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

/**
 * Produces a short non-reversible identifier for structured logs (REL-06).
 */
export function anonymizeUserId(userId: string): string {
  return crypto.createHash('sha256').update(userId).digest('hex').slice(0, 12);
}
