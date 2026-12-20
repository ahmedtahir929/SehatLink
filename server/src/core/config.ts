import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const hex32BytesRegex = /^[0-9a-fA-F]{64}$/;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .default('postgresql://sehatlink:sehatlink_dev_password@localhost:5432/sehatlink?schema=public'),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/sehatlink'),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_REFRESH_SECRET: z.string().min(32).optional(),
  CNIC_ENCRYPTION_KEY_HEX: z.string().regex(hex32BytesRegex).optional(),
  CNIC_HMAC_KEY: z.string().min(16).optional(),
  DOCUMENT_ENCRYPTION_KEY_HEX: z.string().regex(hex32BytesRegex).optional(),
  OTP_PEPPER: z.string().min(16).optional(),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).optional(),
  SMS_PROVIDER: z.enum(['mock', 'twilio']).default('mock'),
  EMAIL_PROVIDER: z.enum(['mock', 'smtp']).default('mock'),
  STORAGE_PROVIDER: z.enum(['local', 'memory', 's3']).default('local'),
  LOCAL_VAULT_DIR: z.string().default('.vault'),
  CAPTCHA_PROVIDER: z.enum(['mock', 'turnstile']).default('mock'),
  CAPTCHA_SECRET_KEY: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  AWS_REGION: z.string().optional(),
  AWS_S3_PRIVATE_BUCKET: z.string().optional(),
});

export interface AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
  readonly clientOrigins: string[];
  readonly databaseUrl: string;
  readonly mongodbUri: string;
  readonly jwtAccessSecret: string;
  readonly jwtRefreshSecret: string;
  readonly cnicEncryptionKeyHex: string;
  readonly cnicHmacKey: string;
  readonly documentEncryptionKeyHex: string;
  readonly otpPepper: string;
  readonly bcryptRounds: number;
  readonly smsProvider: 'mock' | 'twilio';
  readonly emailProvider: 'mock' | 'smtp';
  readonly storageProvider: 'local' | 'memory' | 's3';
  readonly localVaultDir: string;
  readonly captchaProvider: 'mock' | 'turnstile';
  readonly captchaSecretKey?: string;
}

const DEV_DEFAULTS = {
  jwtAccessSecret: 'dev-only-access-secret-change-in-production-32bytes-min!',
  jwtRefreshSecret: 'dev-only-refresh-secret-change-in-production-32bytes-min!',
  cnicEncryptionKeyHex: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  cnicHmacKey: 'dev-only-cnic-hmac-key-change-in-prod',
  documentEncryptionKeyHex: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
  otpPepper: 'dev-only-otp-pepper-change-in-prod',
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const isProduction = parsed.NODE_ENV === 'production';

  if (isProduction) {
    const requiredProdKeys: Array<keyof typeof parsed> = [
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'CNIC_ENCRYPTION_KEY_HEX',
      'CNIC_HMAC_KEY',
      'DOCUMENT_ENCRYPTION_KEY_HEX',
      'OTP_PEPPER',
    ];
    for (const key of requiredProdKeys) {
      if (!parsed[key]) {
        throw new Error(`Missing required production environment variable: ${key}`);
      }
    }
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    isProduction,
    isTest: parsed.NODE_ENV === 'test',
    port: parsed.PORT,
    clientOrigins: parsed.CLIENT_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    databaseUrl: parsed.DATABASE_URL,
    mongodbUri: parsed.MONGODB_URI,
    jwtAccessSecret: parsed.JWT_ACCESS_SECRET ?? DEV_DEFAULTS.jwtAccessSecret,
    jwtRefreshSecret: parsed.JWT_REFRESH_SECRET ?? DEV_DEFAULTS.jwtRefreshSecret,
    cnicEncryptionKeyHex: parsed.CNIC_ENCRYPTION_KEY_HEX ?? DEV_DEFAULTS.cnicEncryptionKeyHex,
    cnicHmacKey: parsed.CNIC_HMAC_KEY ?? DEV_DEFAULTS.cnicHmacKey,
    documentEncryptionKeyHex:
      parsed.DOCUMENT_ENCRYPTION_KEY_HEX ?? DEV_DEFAULTS.documentEncryptionKeyHex,
    otpPepper: parsed.OTP_PEPPER ?? DEV_DEFAULTS.otpPepper,
    bcryptRounds: parsed.BCRYPT_ROUNDS ?? (parsed.NODE_ENV === 'test' ? 6 : 12),
    smsProvider: parsed.SMS_PROVIDER,
    emailProvider: parsed.EMAIL_PROVIDER,
    storageProvider: parsed.STORAGE_PROVIDER,
    localVaultDir: parsed.LOCAL_VAULT_DIR,
    captchaProvider: parsed.CAPTCHA_PROVIDER,
    captchaSecretKey: parsed.CAPTCHA_SECRET_KEY,
  };
}
