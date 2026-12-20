/**
 * TYPE-ONLY STUB — Planned for Ahmed Tahir in Sprint 3–4 (`US-23`, `US-24`, `US-25`).
 */
export interface CheckoutSession {
  readonly gatewayRef: string;
  readonly checkoutUrl: string;
}

export interface PaymentGatewayAdapter {
  createCheckout(amountPkr: number, bookingRef: string, idempotencyKey: string): Promise<CheckoutSession>;
  payout(gatewayRef: string, amountPkr: number): Promise<{ settled: boolean }>;
  refund(gatewayRef: string, amountPkr: number): Promise<{ settled: boolean }>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;
}
