import type { NextFunction, Request, Response } from 'express';
import { COOKIE_NAMES, verifyAccessToken } from '../core/jwt';
import { AppError } from '../core/errors';

export function createAuthenticateMiddleware(jwtAccessSecret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = req.cookies?.[COOKIE_NAMES.access] as string | undefined;
    if (!token) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
      return;
    }

    try {
      const payload = verifyAccessToken(token, jwtAccessSecret);
      req.authUser = {
        userId: payload.sub,
        role: payload.role,
        accountStatus: payload.accountStatus,
        sessionId: payload.sessionId,
      };
      next();
    } catch {
      next(new AppError(401, 'UNAUTHENTICATED', 'Session is invalid or expired'));
    }
  };
}
