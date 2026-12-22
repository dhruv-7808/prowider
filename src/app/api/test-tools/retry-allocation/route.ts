import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { retryPendingAllocation } from "@/lib/allocation";

export async function POST(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const body = await req.json().catch(() => ({}));
  const id = (body as Record<string, unknown>)?.id;
  if (typeof id !== "string") {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  try {
    const result = await retryPendingAllocation(id);
    return NextResponse.json({ result });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Retry failed" }, { status: 500 });
  }
}
