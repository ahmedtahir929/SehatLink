import http from 'http';
import { loadConfig } from './core/config';
import { createLogger } from './core/logger';
import { createApp } from './app';
import { connectMongo, disconnectMongo } from './repositories/mongo/models';
import { MongoRateLimitStore } from './repositories/mongo/mongoRateLimitStore';
import { disconnectPrisma, getPrismaClient } from './repositories/postgres/prisma';
import { PrismaAuthRepository } from './repositories/postgres/prismaAuth.repository';
import { MockSmsAdapter, TwilioSmsAdapter } from './integrations/sms/sms.adapter';
import { AuthService } from './modules/auth/auth.service';
import { createAuthRouter } from './modules/auth/auth.routes';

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

  const authService = new AuthService({
    authRepo: new PrismaAuthRepository(prisma),
    smsSender,
    rateLimitStore,
    logger,
    jwtAccessSecret: config.jwtAccessSecret,
    otpPepper: config.otpPepper,
  });

  const authRouter = createAuthRouter({
    authService,
    jwtAccessSecret: config.jwtAccessSecret,
    isProduction: config.isProduction,
  });

  const app = createApp({
    config,
    logger,
    routers: [{ path: '/auth', router: authRouter }],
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
