/**
 * Replaceable Bot Protection (CAPTCHA) verifier interface (AC-04.13, CMP-01).
 */
export interface CaptchaVerifier {
  verify(token: string | undefined, remoteIp: string): Promise<boolean>;
}

export class MockCaptchaVerifier implements CaptchaVerifier {
  async verify(token: string | undefined, _remoteIp: string): Promise<boolean> {
    if (!token || typeof token !== 'string') {
      return false;
    }
    return token === 'valid-captcha-token' || token.startsWith('pass-');
  }
}

export class TurnstileCaptchaVerifier implements CaptchaVerifier {
  constructor(private readonly secretKey: string) {}

  async verify(token: string | undefined, remoteIp: string): Promise<boolean> {
    if (!token) {
      return false;
    }
    const body = new URLSearchParams({
      secret: this.secretKey,
      response: token,
      remoteip: remoteIp,
    });
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      return false;
    }
    const data = (await response.json()) as { success?: boolean };
    return data.success === true;
  }
}
