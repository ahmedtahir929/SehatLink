import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { generateOpaqueToken } from './crypto';

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60; // 1 hour (SEC-02)
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days (SDS Table 21)
export const PHONE_VERIFY_TOKEN_TTL_SECONDS = 15 * 60; // 15 min for doctor registration

export const COOKIE_NAMES = {
  access: 'sehatlink_access',
  refresh: 'sehatlink_refresh',
  csrf: 'sehatlink_csrf',
} as const;

export interface AccessTokenPayload {
  readonly sub: string;
  readonly role: 'PATIENT' | 'DOCTOR' | 'ADMIN';
  readonly accountStatus: string;
  readonly sessionId: string;
}

export interface PhoneVerificationTokenPayload {
  readonly purpose: 'DOCTOR_REGISTER_VERIFIED';
  readonly phoneE164: string;
}

export function issueAccessToken(payload: AccessTokenPayload, secret: string): string {
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    issuer: 'sehatlink-api',
    audience: 'sehatlink-client',
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'sehatlink-api',
    audience: 'sehatlink-client',
  });
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    typeof decoded['role'] !== 'string' ||
    typeof decoded['accountStatus'] !== 'string' ||
    typeof decoded['sessionId'] !== 'string'
  ) {
    throw new Error('Malformed access token');
  }
  return {
    sub: decoded.sub,
    role: decoded['role'] as AccessTokenPayload['role'],
    accountStatus: decoded['accountStatus'],
    sessionId: decoded['sessionId'],
  };
}

export function issuePhoneVerificationToken(phoneE164: string, secret: string): string {
  const payload: PhoneVerificationTokenPayload = {
    purpose: 'DOCTOR_REGISTER_VERIFIED',
    phoneE164,
  };
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: PHONE_VERIFY_TOKEN_TTL_SECONDS,
    issuer: 'sehatlink-api',
    audience: 'sehatlink-doctor-registration',
  });
}

export function verifyPhoneVerificationToken(
  token: string,
  secret: string,
): PhoneVerificationTokenPayload {
  const decoded = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'sehatlink-api',
    audience: 'sehatlink-doctor-registration',
  });
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    decoded['purpose'] !== 'DOCTOR_REGISTER_VERIFIED' ||
    typeof decoded['phoneE164'] !== 'string'
  ) {
    throw new Error('Malformed phone verification token');
  }
  return {
    purpose: 'DOCTOR_REGISTER_VERIFIED',
    phoneE164: decoded['phoneE164'],
  };
}

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
  isProduction: boolean,
): string {
  const csrfToken = generateOpaqueToken(24);
  res.cookie(COOKIE_NAMES.access, tokens.accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
    path: '/',
  });
  res.cookie(COOKIE_NAMES.refresh, tokens.refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    path: '/api/v1/auth',
  });
  // Double-submit CSRF cookie readable by same-origin React app
  res.cookie(COOKIE_NAMES.csrf, csrfToken, {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    path: '/',
  });
  return csrfToken;
}
