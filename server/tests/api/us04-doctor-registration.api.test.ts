import request from 'supertest';
import { createApp } from '../../src/app';
import { loadConfig } from '../../src/core/config';
import { createLogger } from '../../src/core/logger';
import { MockSmsAdapter } from '../../src/integrations/sms/sms.adapter';
import { MockEmailAdapter } from '../../src/integrations/email/email.adapter';
import { InMemoryEncryptedDocumentVault } from '../../src/integrations/storage/documentVault.adapter';
import { MockCaptchaVerifier } from '../../src/integrations/captcha/captcha.adapter';
import { InMemoryRateLimitStore } from '../../src/middleware/rateLimiter';
import { InMemoryAuthRepository } from '../../src/repositories/memory/inMemoryAuth.repository';
import { InMemoryDoctorRegistrationRepository } from '../../src/repositories/memory/inMemoryDoctorRegistration.repository';
import { AuthService } from '../../src/modules/auth/auth.service';
import { createAuthRouter } from '../../src/modules/auth/auth.routes';
import { DoctorRegistrationService } from '../../src/modules/doctors/doctor-registration.service';
import {
  createDoctorRegistrationRouter,
  createSpecializationsRouter,
} from '../../src/modules/doctors/doctor-registration.routes';

const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const VALID_PDF = Buffer.from('%PDF-1.7\n%test-certificate\n');

function extractOtp(smsBody: string): string {
  return /(\d{6})/.exec(smsBody)![1]!;
}

describe('US-04 API Tests — /api/v1/doctors/* & /api/v1/specializations', () => {
  const config = loadConfig({ NODE_ENV: 'test' });
  let authRepo: InMemoryAuthRepository;
  let doctorRepo: InMemoryDoctorRegistrationRepository;
  let sms: MockSmsAdapter;
  let email: MockEmailAdapter;
  let vault: InMemoryEncryptedDocumentVault;
  let app: ReturnType<typeof createApp>;

  async function verifyPhone(phone: string): Promise<string> {
    const otpReq = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone, purpose: 'DOCTOR_REGISTER' });
    expect(otpReq.status).toBe(200);
    const code = extractOtp(sms.sentMessages[sms.sentMessages.length - 1]!.message);
    const verifyRes = await request(app)
      .post('/api/v1/doctors/register/verify-phone')
      .send({ otpId: otpReq.body.otpId, code });
    expect(verifyRes.status).toBe(200);
    return verifyRes.body.phoneVerificationToken as string;
  }

  beforeEach(() => {
    authRepo = new InMemoryAuthRepository();
    doctorRepo = new InMemoryDoctorRegistrationRepository();
    sms = new MockSmsAdapter();
    email = new MockEmailAdapter();
    vault = new InMemoryEncryptedDocumentVault(config.documentEncryptionKeyHex);
    const rateLimitStore = new InMemoryRateLimitStore();
    const logger = createLogger('test');

    const authService = new AuthService({
      authRepo,
      smsSender: sms,
      rateLimitStore,
      logger,
      jwtAccessSecret: config.jwtAccessSecret,
      otpPepper: config.otpPepper,
    });
    const doctorService = new DoctorRegistrationService({
      doctorRepo,
      authRepo,
      documentVault: vault,
      emailSender: email,
      captchaVerifier: new MockCaptchaVerifier(),
      rateLimitStore,
      logger,
      cnicEncryptionKeyHex: config.cnicEncryptionKeyHex,
      cnicHmacKey: config.cnicHmacKey,
      jwtAccessSecret: config.jwtAccessSecret,
      otpPepper: config.otpPepper,
      bcryptRounds: 6,
      clientBaseUrl: 'http://localhost:5173',
    });

    app = createApp({
      config,
      logger,
      routers: [
        {
          path: '/auth',
          router: createAuthRouter({
            authService,
            jwtAccessSecret: config.jwtAccessSecret,
            isProduction: false,
          }),
        },
        { path: '/specializations', router: createSpecializationsRouter(doctorService) },
        { path: '/doctors', router: createDoctorRegistrationRouter(doctorService) },
      ],
    });
  });

  it('GET /api/v1/specializations returns seeded catalogue', async () => {
    const res = await request(app).get('/api/v1/specializations');
    expect(res.status).toBe(200);
    expect(res.body.specializations.length).toBeGreaterThanOrEqual(5);
  });

  it('completes full 4-step registration, encrypts CNIC & docs, sends email verify token, and verifies email (AC-04.8–AC-04.12, AC-04.14)', async () => {
    const step1Start = Date.now();
    const step1Res = await request(app)
      .post('/api/v1/doctors/register/validate-step')
      .send({
        step: 1,
        data: {
          fullName: 'Dr. Nida Karim',
          cnic: '35202-1234567-1',
          dateOfBirth: '1991-08-14',
        },
      });
    expect(step1Res.status).toBe(200);
    expect(Date.now() - step1Start).toBeLessThan(500);

    const phoneToken = await verifyPhone('03001234567');

    const regRes = await request(app)
      .post('/api/v1/doctors/register')
      .field('fullName', 'Dr. Nida Karim')
      .field('cnic', '35202-1234567-1')
      .field('dateOfBirth', '1991-08-14')
      .field('pmdcNumber', 'PMDC-12345-P')
      .field('specializationSlug', 'pediatrician')
      .field('yearsExperience', '8')
      .field('email', 'nida.karim@example.com')
      .field('phone', '03001234567')
      .field('phoneVerificationToken', phoneToken)
      .field('password', 'Strong#Pass99!')
      .field('confirmPassword', 'Strong#Pass99!')
      .field('termsAccepted', 'true')
      .attach('cnicFront', VALID_JPEG, { filename: 'front.jpg', contentType: 'image/jpeg' })
      .attach('cnicBack', VALID_PNG, { filename: 'back.png', contentType: 'image/png' })
      .attach('pmdcCertificate', VALID_PDF, { filename: 'cert.pdf', contentType: 'application/pdf' });

    expect(regRes.status).toBe(201);
    expect(regRes.body.status).toBe('PENDING_VERIFICATION');
    expect(regRes.body.maskedCnic).toBe('XXXXX-XXXXXXX-1');
    expect(regRes.body.message).toBe(
      'Application submitted. We will verify your CNIC and PMDC details within 3 working days',
    );

    // Ensure CNIC & files are encrypted at rest
    const storedDoctor = [...doctorRepo.doctors.values()][0]!;
    expect(storedDoctor.cnicEncrypted.toString('utf8')).not.toContain('3520212345671');
    expect(storedDoctor.passwordHash.startsWith('$2')).toBe(true);
    expect(storedDoctor.documents).toHaveLength(3);
    const frontKey = storedDoctor.documents[0]!.storageKey;
    const rawCipher = await vault.getRawCiphertext(frontKey);
    expect(rawCipher).toBeDefined();
    expect(rawCipher!.equals(VALID_JPEG)).toBe(false);
    const decrypted = await vault.readDecrypted(frontKey);
    expect(decrypted.content.equals(VALID_JPEG)).toBe(true);

    // Extract email verification token & verify it once; second use returns 410 LINK_EXPIRED
    expect(email.sentEmails).toHaveLength(1);
    const tokenMatch = /token=([^&\s]+)/.exec(email.sentEmails[0]!.text);
    const emailToken = decodeURIComponent(tokenMatch![1]!);

    const verifyOk = await request(app)
      .post('/api/v1/doctors/email/verify')
      .send({ token: emailToken });
    expect(verifyOk.status).toBe(204);

    const verifyReused = await request(app)
      .post('/api/v1/doctors/email/verify')
      .send({ token: emailToken });
    expect(verifyReused.status).toBe(410);
    expect(verifyReused.body.error.code).toBe('LINK_EXPIRED');

    // Audit log & outbox event created
    expect(doctorRepo.auditLogs[0]?.action).toBe('DOCTOR_REGISTERED');
    expect(doctorRepo.outboxEvents[0]?.eventType).toBe('DOCTOR_APPLICATION_SUBMITTED');
  });

  it('names duplicate CNIC field with HTTP 409 (AC-04.11)', async () => {
    const token1 = await verifyPhone('03001111111');
    await request(app)
      .post('/api/v1/doctors/register')
      .field('fullName', 'Dr. First Doctor')
      .field('cnic', '35202-1234567-1')
      .field('dateOfBirth', '1990-01-01')
      .field('pmdcNumber', 'PMDC-11111-P')
      .field('specializationSlug', 'cardiologist')
      .field('yearsExperience', '10')
      .field('email', 'doc1@example.com')
      .field('phone', '03001111111')
      .field('phoneVerificationToken', token1)
      .field('password', 'Strong#Pass99!')
      .field('confirmPassword', 'Strong#Pass99!')
      .field('termsAccepted', 'true')
      .attach('cnicFront', VALID_JPEG, { filename: 'f.jpg', contentType: 'image/jpeg' })
      .attach('cnicBack', VALID_PNG, { filename: 'b.png', contentType: 'image/png' });

    const token2 = await verifyPhone('03002222222');
    const dupRes = await request(app)
      .post('/api/v1/doctors/register')
      .field('fullName', 'Dr. Second Doctor')
      .field('cnic', '3520212345671')
      .field('dateOfBirth', '1989-05-05')
      .field('pmdcNumber', 'PMDC-22222-P')
      .field('specializationSlug', 'cardiologist')
      .field('yearsExperience', '11')
      .field('email', 'doc2@example.com')
      .field('phone', '03002222222')
      .field('phoneVerificationToken', token2)
      .field('password', 'Strong#Pass99!')
      .field('confirmPassword', 'Strong#Pass99!')
      .field('termsAccepted', 'true')
      .attach('cnicFront', VALID_JPEG, { filename: 'f.jpg', contentType: 'image/jpeg' })
      .attach('cnicBack', VALID_PNG, { filename: 'b.png', contentType: 'image/png' });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_FIELD');
    expect(dupRes.body.error.message).toBe('This CNIC is already registered');
    expect(dupRes.body.error.fields.cnic).toBe('This CNIC is already registered');
  });

  it('requires CAPTCHA after 3 failed attempts and blocks IP after 5 attempts/hr (AC-04.13)', async () => {
    for (let i = 1; i <= 3; i += 1) {
      const res = await request(app)
        .post('/api/v1/doctors/register')
        .field('fullName', 'X')
        .field('cnic', 'bad');
      expect(res.status).toBe(422);
      if (i === 3) {
        expect(res.body.error.meta?.captchaRequired).toBe(true);
      }
    }

    // Attempt 4 without CAPTCHA token -> CAPTCHA_REQUIRED
    const captchaMiss = await request(app)
      .post('/api/v1/doctors/register')
      .field('fullName', 'Dr. Test User')
      .field('cnic', 'bad');
    expect(captchaMiss.status).toBe(400);
    expect(captchaMiss.body.error.code).toBe('CAPTCHA_REQUIRED');
    expect(captchaMiss.body.error.meta?.captchaRequired).toBe(true);

    // Attempt 5 with valid CAPTCHA still counts toward 5 attempts/hr
    await request(app)
      .post('/api/v1/doctors/register')
      .field('fullName', 'Dr. Test User')
      .field('cnic', 'bad')
      .field('captchaToken', 'valid-captcha-token');

    // Attempt 6 blocked with HTTP 429
    const blocked = await request(app)
      .post('/api/v1/doctors/register')
      .field('fullName', 'Dr. Test User')
      .field('cnic', 'bad')
      .field('captchaToken', 'valid-captcha-token');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
