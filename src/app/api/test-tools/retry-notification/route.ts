import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { retryNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const body = await req.json().catch(() => ({}));
  const id = (body as Record<string, unknown>)?.id;
  if (typeof id !== "string") {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const notification = await retryNotification(id);
  return NextResponse.json({ notification });
}

/** Lists FAILED notifications so the test-tools page can offer a retry button for each. */
export async function GET(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const failed = await prisma.notification.findMany({
    where: { status: "FAILED" },
    include: { provider: true, leadAssignment: { include: { lead: true } } },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    failed: failed.map((n) => ({
      id: n.id,
      providerCode: n.provider.code,
      customerName: n.leadAssignment.lead.customerName,
      attempts: n.attempts,
      lastError: n.lastError,
      updatedAt: n.updatedAt,
    })),
  });
}
