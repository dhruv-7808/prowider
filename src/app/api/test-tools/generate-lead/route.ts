import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { submitLead } from "@/lib/allocation";
import { simulateSendNotification } from "@/lib/notifications";
import { randomLeadInput } from "@/lib/fake-data";
import { DuplicateLeadError } from "@/lib/errors";

export async function POST(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const body = await req.json().catch(() => ({}));
  const forceNotificationFailure = Boolean((body as Record<string, unknown>)?.forceNotificationFailure);
  const input = randomLeadInput();

  try {
    const lead = await submitLead(input);
    await Promise.all(
      lead.assignments
        .filter((a) => a.notification)
        .map((a) => simulateSendNotification(a.notification!.id, forceNotificationFailure)),
    );
    return NextResponse.json({ input, lead });
  } catch (err) {
    if (err instanceof DuplicateLeadError) {
      return NextResponse.json({ input, error: err.message }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to generate test lead" }, { status: 500 });
  }
}
