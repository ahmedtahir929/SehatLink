import { z } from 'zod';

export const requestOtpSchema = z.object({
  phone: z.string({
    error: (issue) =>
      issue.input === undefined
        ? 'Enter a valid Pakistani mobile number'
        : 'Enter a valid Pakistani mobile number',
  }),
  purpose: z.enum(['PATIENT_LOGIN', 'DOCTOR_REGISTER']).default('PATIENT_LOGIN'),
});

export const verifyOtpSchema = z.object({
  otpId: z.string().uuid('Invalid verification session'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit numeric code'),
});

export const setPatientNameSchema = z.object({
  fullName: z.string({
    error: (issue) =>
      issue.input === undefined
        ? 'Enter your full name (2–50 letters)'
        : 'Enter your full name (2–50 letters)',
  }),
});
