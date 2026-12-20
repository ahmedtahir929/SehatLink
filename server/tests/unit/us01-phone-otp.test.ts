import { createLogger } from '../../src/core/logger';
import { generateOtpCode, hashOtp, verifyOtpHash } from '../../src/core/crypto';
import { maskPhone, normalizePhone } from '../../src/core/validation';
import { MockSmsAdapter } from '../../src/integrations/sms/sms.adapter';
import { InMemoryRateLimitStore } from '../../src/middleware/rateLimiter';
import { InMemoryAuthRepository } from '../../src/repositories/memory/inMemoryAuth.repository';
import {
  AuthService,
  OTP_EXPIRY_MS,
  OTP_LOCKOUT_MS,
  OTP_RESEND_COOLDOWN_MS,
} from '../../src/modules/auth/auth.service';
import { AppError } from '../../src/core/errors';

function extractCodeFromSms(message: string): string {
  const match = /(\d{6})/.exec(message);
  if (!match?.[1]) {
    throw new Error(`No 6-digit OTP found in SMS: ${message}`);
  }
  return match[1];
}

describe('US-01 Unit Tests — Phone Normalization, OTP & Rate Limiting (SRS Table 21)', () => {
  const jwtSecret = 'test-jwt-secret-with-at-least-32-characters-long!';
  const pepper = 'test-otp-pepper-secret';

  describe('normalizePhone(input)', () => {
    it.each([
      ['03001234567', '+923001234567'],
      ['+923001234567', '+923001234567'],
      ['0300-1234567', '+923001234567'],
      ['+92 300 1234567', '+923001234567'],
      ['00923001234567', '+923001234567'],
    ])('normalizes valid input %s to %s', (input, expected) => {
      expect(normalizePhone(input)).toBe(expected);
    });

    it.each(['12345', '+923001234', '02001234567', '0300ABCDEFG', ''])(
      'throws INVALID_PHONE for invalid input %s',
      (input) => {
        expect(() => normalizePhone(input)).toThrow(AppError);
        try {
          normalizePhone(input);
        } catch (err) {
          expect(err).toBeInstanceOf(AppError);
          expect((err as AppError).code).toBe('INVALID_PHONE');
          expect((err as AppError).message).toBe('Enter a valid Pakistani mobile number');
        }
      },
    );

    it('masks phone number in expected format', () => {
      expect(maskPhone('+923001234545')).toBe('+92 3•• •••• 45');
    });
  });

  describe('generateOtp() / hashOtp() / verifyOtpHash()', () => {
    it('generates 6-digit numeric OTP and validates salted hash in constant time', () => {
      const code = generateOtpCode();
      expect(code).toMatch(/^\d{6}$/);
      const hash1 = hashOtp(code, pepper);
      const hash2 = hashOtp(code, pepper);
      expect(hash1).not.toBe(hash2); // unique random salt per OTP
      expect(hash1).not.toContain(code);
      expect(verifyOtpHash(code, hash1, pepper)).toBe(true);
      expect(verifyOtpHash('000000', hash1, pepper)).toBe(false);
    });
  });

  describe('AuthService OTP lifecycle & rate limits', () => {
    let repo: InMemoryAuthRepository;
    let sms: MockSmsAdapter;
    let rateLimits: InMemoryRateLimitStore;
    let service: AuthService;

    beforeEach(() => {
      repo = new InMemoryAuthRepository();
      sms = new MockSmsAdapter();
      rateLimits = new InMemoryRateLimitStore();
      service = new AuthService({
        authRepo: repo,
        smsSender: sms,
        rateLimitStore: rateLimits,
        logger: createLogger('test'),
        jwtAccessSecret: jwtSecret,
        otpPepper: pepper,
      });
    });

    it('accepts valid OTP at 2 min, rejects reuse, and rejects expired OTP at 6 min', async () => {
      const t0 = new Date('2026-12-20T10:00:00.000Z');
      const res = await service.requestOtp({
        phone: '03001234567',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.1',
        now: t0,
      });
      const code = extractCodeFromSms(sms.sentMessages[0]!.message);

      // Valid at 2 minutes
      const t2 = new Date(t0.getTime() + 2 * 60 * 1000);
      const verified = await service.verifyPatientLoginOtp({
        otpId: res.otpId,
        code,
        userAgent: 'jest',
        now: t2,
      });
      expect(verified.isNew).toBe(true);
      expect(verified.user.accountStatus).toBe('ACTIVE');
      expect(verified.user.patientCode).toMatch(/^SL-\d{7}$/);

      // Reused OTP rejected (AC-01.6)
      await expect(
        service.verifyPatientLoginOtp({
          otpId: res.otpId,
          code,
          userAgent: 'jest',
          now: t2,
        }),
      ).rejects.toMatchObject({ code: 'OTP_EXPIRED' });

      // Expired at 6 minutes (AC-01.6)
      const tLate = new Date(t0.getTime() + OTP_EXPIRY_MS + 60_000);
      const res2 = await service.requestOtp({
        phone: '03001234568',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.1',
        now: t0,
      });
      const code2 = extractCodeFromSms(sms.sentMessages[1]!.message);
      await expect(
        service.verifyPatientLoginOtp({
          otpId: res2.otpId,
          code: code2,
          userAgent: 'jest',
          now: tLate,
        }),
      ).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('decrements attempts on wrong code and locks phone for 15 minutes after 5th failure (AC-01.5)', async () => {
      const t0 = new Date('2026-12-20T10:00:00.000Z');
      const res = await service.requestOtp({
        phone: '03001112233',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.2',
        now: t0,
      });
      const realCode = extractCodeFromSms(sms.sentMessages[0]!.message);
      const wrongCode = realCode === '999999' ? '888888' : '999999';

      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const expectedLeft = 5 - attempt;
        await expect(
          service.verifyPatientLoginOtp({
            otpId: res.otpId,
            code: wrongCode,
            userAgent: 'jest',
            now: new Date(t0.getTime() + 1000 * attempt),
          }),
        ).rejects.toMatchObject({
          code: 'OTP_INVALID',
          message: `Incorrect code. ${expectedLeft} attempts left`,
        });
      }

      // Blocked for 15 min
      await expect(
        service.requestOtp({
          phone: '03001112233',
          purpose: 'PATIENT_LOGIN',
          ip: '10.0.0.2',
          now: new Date(t0.getTime() + 60_000),
        }),
      ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });

      // Allowed again after 15 min from the 5th wrong attempt (t0 + 5s)
      const afterLock = new Date(t0.getTime() + OTP_LOCKOUT_MS + 6000);
      const resAfter = await service.requestOtp({
        phone: '03001112233',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.2',
        now: afterLock,
      });
      expect(resAfter.otpId).toBeDefined();
    });

    it('enforces 30s resend cooldown, invalidates previous OTP, and limits to 3 resends per 15 min (AC-01.7)', async () => {
      const t0 = new Date('2026-12-20T10:00:00.000Z');
      const first = await service.requestOtp({
        phone: '03005556677',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.3',
        now: t0,
      });
      const firstCode = extractCodeFromSms(sms.sentMessages[0]!.message);

      // Blocked within 30s cooldown
      await expect(
        service.requestOtp({
          phone: '03005556677',
          purpose: 'PATIENT_LOGIN',
          ip: '10.0.0.3',
          now: new Date(t0.getTime() + 10_000),
        }),
      ).rejects.toMatchObject({ statusCode: 429, code: 'RESEND_COOLDOWN' });

      // 3 resends spaced 31s apart succeed
      for (let i = 1; i <= 3; i += 1) {
        await service.requestOtp({
          phone: '03005556677',
          purpose: 'PATIENT_LOGIN',
          ip: '10.0.0.3',
          now: new Date(t0.getTime() + i * (OTP_RESEND_COOLDOWN_MS + 1000)),
        });
      }

      // First OTP is now invalidated
      await expect(
        service.verifyPatientLoginOtp({
          otpId: first.otpId,
          code: firstCode,
          userAgent: 'jest',
          now: new Date(t0.getTime() + 120_000),
        }),
      ).rejects.toMatchObject({ code: 'OTP_EXPIRED' });

      // 5th send within 15 min is rejected (1 initial + 3 resends = 4 max)
      await expect(
        service.requestOtp({
          phone: '03005556677',
          purpose: 'PATIENT_LOGIN',
          ip: '10.0.0.3',
          now: new Date(t0.getTime() + 4 * (OTP_RESEND_COOLDOWN_MS + 1000)),
        }),
      ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
    });

    it('enforces max 5 OTP requests per phone per hour (Table 21 otpRateLimiter)', async () => {
      const t0 = new Date('2026-12-20T10:00:00.000Z');
      // 4 sends in first 15 min, 1 send at +20 min => 5 total allowed
      for (let i = 0; i < 4; i += 1) {
        await service.requestOtp({
          phone: '03009998877',
          purpose: 'PATIENT_LOGIN',
          ip: '10.0.0.4',
          now: new Date(t0.getTime() + i * 35_000),
        });
      }
      await service.requestOtp({
        phone: '03009998877',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.4',
        now: new Date(t0.getTime() + 20 * 60_000),
      });

      // 6th request within 1 hour throws RATE_LIMITED (HTTP 429)
      await expect(
        service.requestOtp({
          phone: '03009998877',
          purpose: 'PATIENT_LOGIN',
          ip: '10.0.0.4',
          now: new Date(t0.getTime() + 21 * 60_000),
        }),
      ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
    });

    it('enforces max 20 OTP requests per IP per hour (AC-01.8)', async () => {
      const t0 = new Date('2026-12-20T10:00:00.000Z');
      for (let i = 0; i < 20; i += 1) {
        const suffix = String(1000000 + i).padStart(7, '0');
        await service.requestOtp({
          phone: `0301${suffix}`,
          purpose: 'PATIENT_LOGIN',
          ip: '192.168.1.99',
          now: t0,
        });
      }
      await expect(
        service.requestOtp({
          phone: '03019999999',
          purpose: 'PATIENT_LOGIN',
          ip: '192.168.1.99',
          now: t0,
        }),
      ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
    });

    it('does not count failed SMS sends against rate limits (AC-01.9, REL-07)', async () => {
      const t0 = new Date('2026-12-20T10:00:00.000Z');
      sms.shouldFail = true;
      for (let i = 0; i < 6; i += 1) {
        await expect(
          service.requestOtp({
            phone: '03007778899',
            purpose: 'PATIENT_LOGIN',
            ip: '10.0.0.5',
            now: t0,
          }),
        ).rejects.toMatchObject({
          statusCode: 503,
          code: 'SMS_DELIVERY_FAILED',
          message: 'We could not send the code. Please try again',
        });
      }

      // Gateway recovers — user is NOT locked out!
      sms.shouldFail = false;
      const res = await service.requestOtp({
        phone: '03007778899',
        purpose: 'PATIENT_LOGIN',
        ip: '10.0.0.5',
        now: t0,
      });
      expect(res.otpId).toBeDefined();
    });
  });
});
