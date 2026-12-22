import { NextRequest, NextResponse } from "next/server";
import { submitLead } from "@/lib/allocation";
import { simulateSendNotification } from "@/lib/notifications";
import { DuplicateLeadError, ValidationError } from "@/lib/errors";
import { isServiceCode } from "@/lib/rules";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { customerName, mobile, city, serviceCode, description, _forceNotificationFailure } =
    (body ?? {}) as Record<string, unknown>;

  if (
    typeof customerName !== "string" ||
    customerName.trim().length < 2 ||
    typeof mobile !== "string" ||
    !/^\d{10}$/.test(mobile) ||
    typeof city !== "string" ||
    city.trim().length < 2 ||
    typeof serviceCode !== "string" ||
    !isServiceCode(serviceCode) ||
    typeof description !== "string" ||
    description.trim().length < 5
  ) {
    return NextResponse.json(
      {
        error:
          "Invalid input. customerName (min 2 chars), mobile (10 digits), city (min 2 chars), serviceCode (SERVICE_1|SERVICE_2|SERVICE_3) and description (min 5 chars) are required.",
      },
      { status: 400 },
    );
  }

  try {
    const lead = await submitLead({
      customerName: customerName.trim(),
      mobile: mobile.trim(),
      city: city.trim(),
      serviceCode,
      description: description.trim(),
    });

    // Fire the (simulated) provider notifications now that the lead and its
    // assignments are safely committed. A failure here never loses the lead.
    await Promise.all(
      lead.assignments
        .filter((a) => a.notification)
        .map((a) => simulateSendNotification(a.notification!.id, Boolean(_forceNotificationFailure))),
    );

    const refreshed = await submitLeadRefresh(lead.id);
    return NextResponse.json({ lead: refreshed }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateLeadError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Lead submission failed", err);
    return NextResponse.json({ error: "Internal error while submitting the lead" }, { status: 500 });
  }
}

// Re-fetch with fresh notification statuses after simulateSendNotification runs.
async function submitLeadRefresh(leadId: string) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.lead.findUnique({
    where: { id: leadId },
    include: {
      service: true,
      assignments: { include: { provider: true, notification: true } },
      pendingAllocations: true,
    },
  });
}
