import helmet from 'helmet';
import cors from 'cors';
import type { RequestHandler } from 'express';

export function createSecurityHeaders(): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
    referrerPolicy: { policy: 'no-referrer' },
  });
}

export function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  const originSet = new Set(allowedOrigins);
  return cors({
    origin(origin, callback) {
      // Allow non-browser requests (curl, Supertest, server-to-server) with no Origin header
      if (!origin || originSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id', 'Idempotency-Key'],
  });
}
