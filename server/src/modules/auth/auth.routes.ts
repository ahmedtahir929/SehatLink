import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { createAuthenticateMiddleware } from '../../middleware/authenticate';
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void fn(req, res, next).catch(next);
  };
}

export function createAuthRouter(options: {
  authService: AuthService;
  jwtAccessSecret: string;
  isProduction: boolean;
}): Router {
  const router = Router();
  const controller = new AuthController(options.authService, options.isProduction);
  const authenticate = createAuthenticateMiddleware(options.jwtAccessSecret);

  // US-01: Patient Sign-Up & Login with Phone Number (OTP) — Ahmed Tahir
  router.post('/otp/request', asyncHandler(controller.requestOtp));
  router.post('/otp/verify', asyncHandler(controller.verifyOtp));
  router.post('/patient/name', authenticate, asyncHandler(controller.setPatientName));
  router.get('/me', authenticate, asyncHandler(controller.getMe));

  // TODO(US-02 — Irtaza Naseer): POST /auth/google
  // TODO(US-03 — Rana Muhammad Ahmad): POST /auth/phone/verify
  // TODO(US-05 — Rana Muhammad Ahmad): POST /auth/staff/login, POST /auth/staff/step-up
  // TODO(US-06 — Irtaza Naseer): POST /auth/refresh, POST /auth/logout
  // TODO(US-07 — Rana Muhammad Ahmad): POST /auth/password/forgot, /otp, /reset

  return router;
}
