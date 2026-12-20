import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { COOKIE_NAMES } from '../core/jwt';
import { AppError } from '../core/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF protection for authenticated state-changing requests (SDS Table 62).
 * Only enforced when a session cookie is present; public pre-session auth/registration
 * routes bypass this check cleanly.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const accessCookie = req.cookies?.[COOKIE_NAMES.access] as string | undefined;
  if (!accessCookie) {
    next();
    return;
  }

  const csrfCookie = req.cookies?.[COOKIE_NAMES.csrf] as string | undefined;
  const csrfHeader = req.header('x-csrf-token');

  if (!csrfCookie || !csrfHeader) {
    next(new AppError(403, 'CSRF_INVALID', 'Missing CSRF verification token'));
    return;
  }

  const cookieBuf = Buffer.from(csrfCookie, 'utf8');
  const headerBuf = Buffer.from(csrfHeader, 'utf8');
  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    next(new AppError(403, 'CSRF_INVALID', 'Invalid CSRF verification token'));
    return;
  }

  next();
}
