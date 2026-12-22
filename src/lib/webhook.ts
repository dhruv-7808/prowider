import crypto from "crypto";

const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET ?? "dev-only-insecure-secret";

/** Signs a raw request body the same way our simulated payment gateway would. */
export function signWebhookPayload(rawBody: string): string {
  return crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");
}

/**
 * Verifies a webhook signature against the RAW body text (never the
 * re-serialized/parsed object - re-serializing can reorder keys or change
 * whitespace and make a valid signature look invalid).
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = signWebhookPayload(rawBody);
  const expectedBuf = Buffer.from(expected, "utf8");
  const givenBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== givenBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, givenBuf);
}
