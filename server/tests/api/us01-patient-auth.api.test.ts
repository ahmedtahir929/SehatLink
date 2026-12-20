import request from 'supertest';
import { createApp } from '../../src/app';
import { loadConfig } from '../../src/core/config';
import { createLogger } from '../../src/core/logger';
import { MockSmsAdapter } from '../../src/integrations/sms/sms.adapter';
import { InMemoryRateLimitStore } from '../../src/middleware/rateLimiter';
import { InMemoryAuthRepository } from '../../src/repositories/memory/inMemoryAuth.repository';
import { AuthService } from '../../src/modules/auth/auth.service';
import { createAuthRouter } from '../../src/modules/auth/auth.routes';

function extractCookieValue(setCookies: string[], name: string): string | undefined {
  for (const cookie of setCookies) {
    if (cookie.startsWith(`${name}=`)) {
      return cookie.slice(name.length + 1).split(';')[0];
    }
  }
  return undefined;
}

function extractOtp(smsBody: string): string {
  return /(\d{6})/.exec(smsBody)![1]!;
}

describe('US-01 API Tests — /api/v1/auth/*', () => {
  const config = loadConfig({ NODE_ENV: 'test' });
  let repo: InMemoryAuthRepository;
  let sms: MockSmsAdapter;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new InMemoryAuthRepository();
    sms = new MockSmsAdapter();
    const logger = createLogger('test');
    const authService = new AuthService({
      authRepo: repo,
      smsSender: sms,
      rateLimitStore: new InMemoryRateLimitStore(),
      logger,
      jwtAccessSecret: config.jwtAccessSecret,
      otpPepper: config.otpPepper,
    });
    const authRouter = createAuthRouter({
      authService,
      jwtAccessSecret: config.jwtAccessSecret,
      isProduction: false,
    });
    app = createApp({
      config,
      logger,
      routers: [{ path: '/auth', router: authRouter }],
    });
  });

  it('GET /api/v1/health returns ok with security headers', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('completes new patient signup, sets HttpOnly/SameSite cookies, enforces CSRF, and saves full name (AC-01.1, AC-01.3, AC-01.11)', async () => {
    const reqRes = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '0300-1234567', purpose: 'PATIENT_LOGIN' });

    expect(reqRes.status).toBe(200);
    expect(reqRes.body.maskedPhone).toBe('+92 3•• •••• 67');
    expect(reqRes.body.resendAfter).toBe(30);
    const code = extractOtp(sms.sentMessages[0]!.message);

    const start = Date.now();
    const verifyRes = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ otpId: reqRes.body.otpId, code });
    const elapsed = Date.now() - start;

    expect(verifyRes.status).toBe(200);
    expect(elapsed).toBeLessThan(500); // AC-01.11
    expect(verifyRes.body.isNew).toBe(true);
    expect(verifyRes.body.requiresFullName).toBe(true);
    expect(verifyRes.body.user.role).toBe('PATIENT');
    expect(verifyRes.body.user.accountStatus).toBe('ACTIVE');
    expect(verifyRes.body.user.phoneVerified).toBe(true);
    expect(verifyRes.body.user.patientCode).toMatch(/^SL-\d{7}$/);

    const cookies = verifyRes.headers['set-cookie'] as unknown as string[];
    const accessCookie = cookies.find((c) => c.startsWith('sehatlink_access='))!;
    const refreshCookie = cookies.find((c) => c.startsWith('sehatlink_refresh='))!;
    expect(accessCookie).toContain('HttpOnly');
    expect(accessCookie).toContain('SameSite=Lax');
    expect(refreshCookie).toContain('HttpOnly');
    const csrfToken = extractCookieValue(cookies, 'sehatlink_csrf')!;

    // CSRF missing -> 403
    const noCsrf = await request(app)
      .post('/api/v1/auth/patient/name')
      .set('Cookie', cookies)
      .send({ fullName: 'Ayesha Khan' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');

    // Valid CSRF -> 200
    const nameRes = await request(app)
      .post('/api/v1/auth/patient/name')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ fullName: 'Ayesha Khan' });
    expect(nameRes.status).toBe(200);
    expect(nameRes.body.user.fullName).toBe('Ayesha Khan');

    // GET /auth/me returns hydrated patient
    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.fullName).toBe('Ayesha Khan');
  });

  it('logs in returning patient without creating duplicate account (AC-01.4)', async () => {
    const existing = repo.seedUser({
      phoneE164: '+923009876543',
      fullName: 'Bilal Ahmed',
      patientCode: 'SL-1000001',
    });

    const reqRes = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '03009876543', purpose: 'PATIENT_LOGIN' });
    const code = extractOtp(sms.sentMessages[0]!.message);

    const verifyRes = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ otpId: reqRes.body.otpId, code });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.isNew).toBe(false);
    expect(verifyRes.body.requiresFullName).toBe(false);
    expect(verifyRes.body.user.userId).toBe(existing.userId);
    expect(repo.users.size).toBe(1);
  });

  it('denies login with HTTP 403 for suspended account and issues no session (AC-01.10)', async () => {
    repo.seedUser({
      phoneE164: '+923004445566',
      accountStatus: 'SUSPENDED',
    });

    const reqRes = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '+92 300 4445566', purpose: 'PATIENT_LOGIN' });
    const code = extractOtp(sms.sentMessages[0]!.message);

    const verifyRes = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ otpId: reqRes.body.otpId, code });

    expect(verifyRes.status).toBe(403);
    expect(verifyRes.body.error.code).toBe('ACCOUNT_SUSPENDED');
    expect(verifyRes.body.error.message).toBe('Your account is suspended. Please contact support');
    expect(verifyRes.headers['set-cookie']).toBeUndefined();
  });

  it('returns 400 INVALID_PHONE and sends no SMS on bad mobile input (AC-01.2)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '02134567890', purpose: 'PATIENT_LOGIN' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PHONE');
    expect(res.body.error.message).toBe('Enter a valid Pakistani mobile number');
    expect(sms.sentMessages).toHaveLength(0);
  });

  it('returns 401 when accessing /auth/me without session cookie', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});
