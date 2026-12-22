import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Provider requests a subscription (or a quota-refresh subscription cycle).
 * This only ever creates/updates a PENDING record - activation happens
 * exclusively through the signed webhook, never from this endpoint, so the
 * frontend alone can never grant an active subscription.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { providerCode } = (body ?? {}) as Record<string, unknown>;
  if (typeof providerCode !== "string") {
    return NextResponse.json({ error: "providerCode is required" }, { status: 400 });
  }

  const provider = await prisma.provider.findUnique({ where: { code: providerCode } });
  if (!provider) {
    return NextResponse.json({ error: `Provider ${providerCode} not found` }, { status: 404 });
  }

  const subscription = await prisma.subscription.upsert({
    where: { providerId: provider.id },
    update: { status: "PENDING" },
    create: { providerId: provider.id, status: "PENDING" },
  });

  return NextResponse.json({
    subscription,
    message: "Subscription is pending. It activates only once a signed payment webhook confirms it.",
  });
}
