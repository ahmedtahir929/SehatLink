/**
 * Replaceable Email Service adapter interface (CMP-01).
 */
export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html?: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<{ providerMessageId: string }>;
}

export class MockEmailAdapter implements EmailSender {
  readonly sentEmails: Array<EmailMessage & { sentAt: Date }> = [];
  shouldFail = false;

  async send(message: EmailMessage): Promise<{ providerMessageId: string }> {
    if (this.shouldFail) {
      throw new Error('Email service unavailable');
    }
    const providerMessageId = `mock-email-${Date.now()}-${this.sentEmails.length + 1}`;
    this.sentEmails.push({ ...message, sentAt: new Date() });
    if (process.env['NODE_ENV'] === 'development') {
      console.info(
        `[DEV EMAIL ADAPTER] Subject="${message.subject}" queued to ${message.to} (id=${providerMessageId})`,
      );
    }
    return { providerMessageId };
  }
}
