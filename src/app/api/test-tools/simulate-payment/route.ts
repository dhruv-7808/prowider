import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { signWebhookPayload } from "@/lib/webhook";
import { prisma } from "@/lib/prisma";

/**
 * Drives the real /api/webhook/payment-success endpoint over HTTP (not by
 * calling its handler function directly) so this genuinely exercises
 * signature verification end-to-end, exactly as a real payment gateway
 * would call it.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const body = await req.json().catch(() => ({}));
  const {
    providerCode,
    result = "success",
    duplicate = false,
    invalidSignature = false,
  } = (body ?? {}) as Record<string, unknown>;

  if (typeof providerCode !== "string") {
    return NextResponse.json({ error: "providerCode is required" }, { status: 400 });
  }

  const provider = await prisma.provider.findUnique({ where: { code: providerCode } });
  if (!provider) {
    return NextResponse.json({ error: `Provider ${providerCode} not found` }, { status: 404 });
  }

  // Ensure there is a pending subscription to confirm, same as a real flow would.
  await prisma.subscription.upsert({
    where: { providerId: provider.id },
    update: {},
    create: { providerId: provider.id, status: "PENDING" },
  });

  const eventId = `evt_test_${providerCode}_${Date.now()}`;
  const payload = {
    providerCode,
    eventId,
    status: result === "failed" ? "failed" : "success",
  };
  const rawBody = JSON.stringify(payload);
  const signature = invalidSignature ? signWebhookPayload(rawBody) + "tampered" : signWebhookPayload(rawBody);

  const webhookUrl = new URL("/api/webhook/payment-success", req.nextUrl.origin);

  async function callWebhook() {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-signature": signature },
      body: rawBody,
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  }

  const first = await callWebhook();
  const second = duplicate ? await callWebhook() : null;

  return NextResponse.json({
    eventId,
    payloadSent: payload,
    invalidSignature: Boolean(invalidSignature),
    firstCall: first,
    secondCall: second,
    note: duplicate
      ? "Sent the exact same event twice to prove the second call is a no-op."
      : invalidSignature
        ? "Sent with a tampered signature to prove it is rejected before any DB write."
        : undefined,
  });
}
