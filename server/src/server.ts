import http from 'http';
import { loadConfig } from './core/config';
import { createLogger } from './core/logger';
import { createApp } from './app';
import { connectMongo, disconnectMongo } from './repositories/mongo/models';
import { disconnectPrisma } from './repositories/postgres/prisma';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.nodeEnv);

  // MongoDB degrades gracefully if unavailable (SDS Table 83)
  const mongoConnected = await connectMongo(config.mongodbUri);
  if (mongoConnected) {
    logger.info('Connected to MongoDB (secondary dynamic store).');
  } else {
    logger.warn('MongoDB unavailable; continuing with in-memory rate-limit fallback.');
  }

  const app = createApp({ config, logger, routers: [] });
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
