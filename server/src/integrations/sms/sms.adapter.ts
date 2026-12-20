/**
 * Replaceable SMS Gateway adapter interface (CMP-01).
 * Implementors: ConsoleMockSmsAdapter (dev/test), TwilioSmsAdapter (prod/staging).
 */
export interface SmsSender {
  send(phoneE164: string, message: string): Promise<{ providerMessageId: string }>;
}

export class MockSmsAdapter implements SmsSender {
  readonly sentMessages: Array<{ phoneE164: string; message: string; sentAt: Date }> = [];
  shouldFail = false;

  async send(phoneE164: string, message: string): Promise<{ providerMessageId: string }> {
    if (this.shouldFail) {
      throw new Error('SMS gateway unavailable');
    }
    const providerMessageId = `mock-sms-${Date.now()}-${this.sentMessages.length + 1}`;
    this.sentMessages.push({ phoneE164, message, sentAt: new Date() });
    // Note: Never log raw OTP codes in production/test logs.
    if (process.env['NODE_ENV'] === 'development') {
      console.info(`[DEV SMS ADAPTER] Message queued to ${phoneE164} (id=${providerMessageId})`);
    }
    return { providerMessageId };
  }
}

export class TwilioSmsAdapter implements SmsSender {
  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly fromNumber: string,
  ) {}

  async send(phoneE164: string, message: string): Promise<{ providerMessageId: string }> {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`;
    const body = new URLSearchParams({
      To: phoneE164,
      From: this.fromNumber,
      Body: message,
    });
    const authHeader = Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64');

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`Twilio SMS failed with HTTP ${response.status}`);
    }

    const data = (await response.json()) as { sid?: string };
    return { providerMessageId: data.sid ?? 'unknown' };
  }
}
