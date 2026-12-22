import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { prisma } from "@/lib/prisma";

/** Lets the test-tools page deactivate/reactivate a provider to demonstrate the "pending allocation" rule. */
export async function POST(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const body = await req.json().catch(() => ({}));
  const { providerCode, active } = (body ?? {}) as Record<string, unknown>;
  if (typeof providerCode !== "string" || typeof active !== "boolean") {
    return NextResponse.json({ error: "providerCode (string) and active (boolean) are required" }, { status: 400 });
  }

  const provider = await prisma.provider.update({
    where: { code: providerCode },
    data: { active },
  });

  return NextResponse.json({ provider });
}
