import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const pending = await prisma.pendingAllocation.findMany({
    where: { resolved: false },
    include: { lead: { include: { service: true } }, provider: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    pending: pending.map((p) => ({
      id: p.id,
      leadId: p.leadId,
      customerName: p.lead.customerName,
      serviceCode: p.lead.service.code,
      slotType: p.slotType,
      providerCode: p.provider?.code ?? null,
      reason: p.reason,
      createdAt: p.createdAt,
    })),
  });
}
