import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const providers = await prisma.provider.findMany({
    orderBy: { code: "asc" },
    include: {
      services: { include: { service: true } },
      subscription: true,
      _count: { select: { assignments: true } },
    },
  });

  const data = providers.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    active: p.active,
    monthlyQuota: p.monthlyQuota,
    leadsUsedThisMonth: p.leadsUsedThisMonth,
    remainingQuota: Math.max(0, p.monthlyQuota - p.leadsUsedThisMonth),
    totalLeadsReceived: p._count.assignments,
    services: p.services.map((ps) => ps.service.code),
    subscriptionStatus: p.subscription?.status ?? "NONE",
  }));

  return NextResponse.json({ providers: data });
}
