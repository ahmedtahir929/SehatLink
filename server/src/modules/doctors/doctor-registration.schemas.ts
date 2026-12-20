import { z } from 'zod';

export const validateStepSchema = z.object({
  step: z.coerce.number().int().min(1).max(4),
  data: z.record(z.string(), z.unknown()),
});

export const verifyDoctorPhoneSchema = z.object({
  otpId: z.string().uuid('Invalid verification session'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit numeric code'),
});

export const verifyDoctorEmailSchema = z.object({
  token: z.string().min(16, 'Invalid verification link'),
});
