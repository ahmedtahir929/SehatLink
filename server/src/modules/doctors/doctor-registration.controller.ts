import type { Request, Response } from 'express';
import { AppError } from '../../core/errors';
import {
  validateStepSchema,
  verifyDoctorEmailSchema,
  verifyDoctorPhoneSchema,
} from './doctor-registration.schemas';
import type {
  DoctorRegistrationService,
  DoctorRegistrationUploadedFiles,
} from './doctor-registration.service';

export class DoctorRegistrationController {
  constructor(private readonly service: DoctorRegistrationService) {}

  listSpecializations = async (_req: Request, res: Response): Promise<void> => {
    const specializations = await this.service.listSpecializations();
    res.status(200).json({ specializations });
  };

  validateStep = async (req: Request, res: Response): Promise<void> => {
    const parsed = validateStepSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Invalid step validation request');
    }
    const result = await this.service.validateStep({
      step: parsed.data.step,
      data: parsed.data.data,
    });
    res.status(200).json(result);
  };

  verifyPhone = async (req: Request, res: Response): Promise<void> => {
    const parsed = verifyDoctorPhoneSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid verification code';
      throw new AppError(400, 'OTP_INVALID', msg, { code: msg });
    }
    const result = await this.service.verifyDoctorPhoneOtp({
      otpId: parsed.data.otpId,
      code: parsed.data.code,
    });
    res.status(200).json(result);
  };

  register = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as Record<string, string | undefined>;
    const fileMap = req.files as Record<string, Express.Multer.File[]> | undefined;

    const files: DoctorRegistrationUploadedFiles = {
      cnicFront: fileMap?.['cnicFront']?.[0],
      cnicBack: fileMap?.['cnicBack']?.[0],
      pmdcCertificate: fileMap?.['pmdcCertificate']?.[0],
    };

    const result = await this.service.registerDoctor({
      form: {
        fullName: body['fullName'] ?? '',
        cnic: body['cnic'] ?? '',
        dateOfBirth: body['dateOfBirth'] ?? '',
        pmdcNumber: body['pmdcNumber'] ?? '',
        specializationSlug: body['specializationSlug'] ?? '',
        yearsExperience: body['yearsExperience'] ?? '',
        email: body['email'] ?? '',
        phone: body['phone'] ?? '',
        password: body['password'] ?? '',
        confirmPassword: body['confirmPassword'] ?? '',
        termsAccepted: body['termsAccepted'] ?? false,
      },
      files,
      phoneVerificationToken: body['phoneVerificationToken'],
      captchaToken: body['captchaToken'],
      ip: req.ip ?? '127.0.0.1',
      requestId: req.requestId,
    });

    res.status(201).json(result);
  };

  verifyEmail = async (req: Request, res: Response): Promise<void> => {
    const parsed = verifyDoctorEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(410, 'LINK_EXPIRED', 'Link expired');
    }
    await this.service.verifyDoctorEmail({ token: parsed.data.token });
    res.status(204).send();
  };
}
