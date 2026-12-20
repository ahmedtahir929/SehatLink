import type { Request, Response } from 'express';
import { AppError } from '../../core/errors';
import { setAuthCookies } from '../../core/jwt';
import {
  requestOtpSchema,
  setPatientNameSchema,
  verifyOtpSchema,
} from './auth.schemas';
import type { AuthService } from './auth.service';

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly isProduction: boolean,
  ) {}

  requestOtp = async (req: Request, res: Response): Promise<void> => {
    const parsed = requestOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Enter a valid Pakistani mobile number';
      throw new AppError(400, 'INVALID_PHONE', msg, { phone: msg });
    }
    const result = await this.authService.requestOtp({
      phone: parsed.data.phone,
      purpose: parsed.data.purpose,
      ip: req.ip ?? '127.0.0.1',
    });
    res.status(200).json(result);
  };

  verifyOtp = async (req: Request, res: Response): Promise<void> => {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid verification request';
      throw new AppError(400, 'OTP_INVALID', msg, { code: msg });
    }
    const result = await this.authService.verifyPatientLoginOtp({
      otpId: parsed.data.otpId,
      code: parsed.data.code,
      userAgent: req.header('user-agent')?.slice(0, 255) ?? null,
    });

    setAuthCookies(res, result.tokens, this.isProduction);

    res.status(200).json({
      user: result.user,
      isNew: result.isNew,
      requiresFullName: result.requiresFullName,
    });
  };

  setPatientName = async (req: Request, res: Response): Promise<void> => {
    if (!req.authUser) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }
    const parsed = setPatientNameSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Enter your full name (2–50 letters)';
      throw new AppError(400, 'INVALID_NAME', msg, { fullName: msg });
    }
    const user = await this.authService.setInitialPatientName({
      userId: req.authUser.userId,
      fullName: parsed.data.fullName,
    });
    res.status(200).json({ user });
  };

  getMe = async (req: Request, res: Response): Promise<void> => {
    if (!req.authUser) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }
    const user = await this.authService.getCurrentUser(req.authUser.userId);
    res.status(200).json({ user });
  };
}
