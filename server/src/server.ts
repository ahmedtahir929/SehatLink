import http from 'http';
import { loadConfig } from './core/config';
import { createLogger } from './core/logger';
import { createApp } from './app';
import { connectMongo, disconnectMongo } from './repositories/mongo/models';
import { MongoRateLimitStore } from './repositories/mongo/mongoRateLimitStore';
import { disconnectPrisma, getPrismaClient } from './repositories/postgres/prisma';
import { PrismaAuthRepository } from './repositories/postgres/prismaAuth.repository';
import { PrismaDoctorRegistrationRepository } from './repositories/postgres/prismaDoctorRegistration.repository';
import { MockSmsAdapter, TwilioSmsAdapter } from './integrations/sms/sms.adapter';
import { MockEmailAdapter } from './integrations/email/email.adapter';
import {
  InMemoryEncryptedDocumentVault,
  LocalEncryptedDocumentVault,
} from './integrations/storage/documentVault.adapter';
import {
  MockCaptchaVerifier,
  TurnstileCaptchaVerifier,
} from './integrations/captcha/captcha.adapter';
import { AuthService } from './modules/auth/auth.service';
import { createAuthRouter } from './modules/auth/auth.routes';
import { DoctorRegistrationService } from './modules/doctors/doctor-registration.service';
import {
  createDoctorRegistrationRouter,
  createSpecializationsRouter,
} from './modules/doctors/doctor-registration.routes';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.nodeEnv);

  const mongoConnected = await connectMongo(config.mongodbUri);
  if (mongoConnected) {
    logger.info('Connected to MongoDB (secondary dynamic store).');
  } else {
    logger.warn('MongoDB unavailable; continuing with in-memory rate-limit fallback.');
  }

  const prisma = getPrismaClient();
  const rateLimitStore = new MongoRateLimitStore();
  const authRepo = new PrismaAuthRepository(prisma);
  const doctorRepo = new PrismaDoctorRegistrationRepository(prisma);

  const smsSender =
    config.smsProvider === 'twilio' &&
    process.env['TWILIO_ACCOUNT_SID'] &&
    process.env['TWILIO_AUTH_TOKEN'] &&
    process.env['TWILIO_FROM_NUMBER']
      ? new TwilioSmsAdapter(
          process.env['TWILIO_ACCOUNT_SID'],
          process.env['TWILIO_AUTH_TOKEN'],
          process.env['TWILIO_FROM_NUMBER'],
        )
      : new MockSmsAdapter();

  const emailSender = new MockEmailAdapter();

  const documentVault =
    config.storageProvider === 'memory'
      ? new InMemoryEncryptedDocumentVault(config.documentEncryptionKeyHex)
      : new LocalEncryptedDocumentVault(config.localVaultDir, config.documentEncryptionKeyHex);

  const captchaVerifier =
    config.captchaProvider === 'turnstile' && config.captchaSecretKey
      ? new TurnstileCaptchaVerifier(config.captchaSecretKey)
      : new MockCaptchaVerifier();

  const authService = new AuthService({
    authRepo,
    smsSender,
    rateLimitStore,
    logger,
    jwtAccessSecret: config.jwtAccessSecret,
    otpPepper: config.otpPepper,
  });

  const doctorService = new DoctorRegistrationService({
    doctorRepo,
    authRepo,
    documentVault,
    emailSender,
    captchaVerifier,
    rateLimitStore,
    logger,
    cnicEncryptionKeyHex: config.cnicEncryptionKeyHex,
    cnicHmacKey: config.cnicHmacKey,
    jwtAccessSecret: config.jwtAccessSecret,
    otpPepper: config.otpPepper,
    bcryptRounds: config.bcryptRounds,
    clientBaseUrl: config.clientOrigins[0] ?? 'http://localhost:5173',
  });

  const app = createApp({
    config,
    logger,
    routers: [
      {
        path: '/auth',
        router: createAuthRouter({
          authService,
          jwtAccessSecret: config.jwtAccessSecret,
          isProduction: config.isProduction,
        }),
      },
      { path: '/specializations', router: createSpecializationsRouter(doctorService) },
      { path: '/doctors', router: createDoctorRegistrationRouter(doctorService) },
    ],
  });

  const server = http.createServer(app);

  server.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'SehatLink API listening.');
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down gracefully...');
    server.close(async () => {
      await disconnectPrisma();
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
