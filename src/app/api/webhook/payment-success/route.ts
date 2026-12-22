import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/webhook";

/**
 * Simulated payment-gateway callback.
 *
 * Security / reliability properties this endpoint guarantees:
 * - The signature is verified against the RAW request body using a shared
 *   secret (HMAC-SHA256). An invalid or missing signature is rejected
 *   before any database write, and the attempt is logged.
 * - Idempotency: `eventId` has a unique DB constraint. We try to INSERT the
 *   PaymentEvent row FIRST, inside the same transaction that would flip the
 *   subscription/quota. If that insert hits the unique constraint, this is a
 *   replay of an event we already processed - we return 200 and do nothing
 *   else, so a payment gateway retrying its webhook can never reset the
 *   quota twice.
 * - "failed" payment events are recorded and move the subscription to
 *   FAILED, but never touch the provider's quota.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-webhook-signature");
  const signatureValid = verifyWebhookSignature(rawBody, signature);

  let payload: { providerCode?: string; eventId?: string; status?: string };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { providerCode, eventId, status } = payload;

  if (!signatureValid) {
    // We still want this attempt visible in the payment history if we can
    // tell which subscription it was aimed at - but we never act on it.
    await logInvalidSignatureAttempt(providerCode, eventId, payload);
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  if (!providerCode || !eventId || (status !== "success" && status !== "failed")) {
    return NextResponse.json(
      { error: "providerCode, eventId and status ('success'|'failed') are required" },
      { status: 400 },
    );
  }

  const provider = await prisma.provider.findUnique({
    where: { code: providerCode },
    include: { subscription: true },
  });
  if (!provider) {
    return NextResponse.json({ error: `Provider ${providerCode} not found` }, { status: 404 });
  }
  if (!provider.subscription) {
    return NextResponse.json(
      { error: `Provider ${providerCode} has no pending subscription. Call /api/subscribe first.` },
      { status: 400 },
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Insert first: this is the idempotency gate. Unique eventId means a
      // replayed webhook call lands here as a P2002 and nothing below runs.
      await tx.paymentEvent.create({
        data: {
          subscriptionId: provider.subscription!.id,
          eventId,
          type: status === "success" ? "SUCCESS" : "FAILED",
          signatureValid: true,
          rawPayload: payload as Prisma.InputJsonValue,
        },
      });

      if (status === "success") {
        await tx.subscription.update({
          where: { id: provider.subscription!.id },
          data: { status: "ACTIVE" },
        });
        await tx.provider.update({
          where: { id: provider.id },
          data: { leadsUsedThisMonth: 0 },
        });
      } else {
        await tx.subscription.update({
          where: { id: provider.subscription!.id },
          data: { status: "FAILED" },
        });
      }

      return { duplicate: false };
    });

    return NextResponse.json({
      ok: true,
      duplicate: result.duplicate,
      status,
      message:
        status === "success"
          ? `Subscription activated and quota reset to ${provider.monthlyQuota} for ${providerCode}`
          : `Payment failure recorded for ${providerCode}; subscription marked FAILED`,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        message: `Event ${eventId} was already processed. No changes made.`,
      });
    }
    console.error("Webhook processing failed", err);
    return NextResponse.json({ error: "Internal error while processing webhook" }, { status: 500 });
  }
}

async function logInvalidSignatureAttempt(
  providerCode: string | undefined,
  eventId: string | undefined,
  rawPayload: unknown,
) {
  if (!providerCode || !eventId) return;
  try {
    const provider = await prisma.provider.findUnique({
      where: { code: providerCode },
      include: { subscription: true },
    });
    if (!provider?.subscription) return;
    await prisma.paymentEvent.create({
      data: {
        subscriptionId: provider.subscription.id,
        eventId: `${eventId}:invalid-sig:${Date.now()}`,
        type: "INVALID_SIGNATURE",
        signatureValid: false,
        rawPayload: (rawPayload ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch {
    // Best-effort logging only; never let this throw past the 401 response.
  }
}
