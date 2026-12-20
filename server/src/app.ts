import express, { type Express, type Router } from 'express';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import type { Logger } from 'pino';
import type { AppConfig } from './core/config';
import { requestIdMiddleware } from './middleware/requestId';
import { createCorsMiddleware, createSecurityHeaders } from './middleware/securityHeaders';
import { csrfProtection } from './middleware/csrf';
import { createErrorHandler } from './middleware/errorHandler';
import { AppError } from './core/errors';

export interface AppDependencies {
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly routers?: Array<{ path: string; router: Router }>;
}

export function createApp(deps: AppDependencies): Express {
  const { config, logger, routers = [] } = deps;
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(createSecurityHeaders());
  app.use(createCorsMiddleware(config.clientOrigins));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).requestId,
      autoLogging: !config.isTest,
    }),
  );

  // Health endpoint (public)
  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'sehatlink-api',
      timestamp: new Date().toISOString(),
    });
  });

  // CSRF check for authenticated state-changing requests (SDS Table 62)
  app.use('/api/v1', csrfProtection);

  for (const entry of routers) {
    app.use(`/api/v1${entry.path}`, entry.router);
  }

  // 404 fallback
  app.use((req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`));
  });

  app.use(createErrorHandler(logger));

  return app;
}
