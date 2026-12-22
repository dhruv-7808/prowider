import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const provider = await prisma.provider.findUnique({ where: { code } });
  if (!provider) {
    return NextResponse.json({ error: `Provider ${code} not found` }, { status: 404 });
  }

  const searchParams = req.nextUrl.searchParams;
  const query = searchParams.get("query")?.trim() ?? "";
  const serviceCode = searchParams.get("service")?.trim() ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") ?? "10") || 10));

  const where = {
    providerId: provider.id,
    lead: {
      ...(query
        ? {
            OR: [
              { customerName: { contains: query, mode: "insensitive" as const } },
              { mobile: { contains: query } },
              { city: { contains: query, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(serviceCode ? { service: { code: serviceCode } } : {}),
    },
  };

  const [total, assignments] = await Promise.all([
    prisma.leadAssignment.count({ where }),
    prisma.leadAssignment.findMany({
      where,
      include: { lead: { include: { service: true } }, notification: true },
      orderBy: { assignedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    leads: assignments.map((a) => ({
      assignmentId: a.id,
      slotType: a.slotType,
      assignedAt: a.assignedAt,
      customerName: a.lead.customerName,
      mobile: a.lead.mobile,
      city: a.lead.city,
      description: a.lead.description,
      serviceCode: a.lead.service.code,
      notificationStatus: a.notification?.status ?? null,
      notificationId: a.notification?.id ?? null,
    })),
  });
}
