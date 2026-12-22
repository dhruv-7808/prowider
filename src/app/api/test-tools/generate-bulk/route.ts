import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedTestRequest, unauthorizedResponse } from "@/lib/test-auth";
import { submitLead } from "@/lib/allocation";
import { simulateSendNotification } from "@/lib/notifications";
import { randomLeadBatch } from "@/lib/fake-data";
import { DuplicateLeadError } from "@/lib/errors";

/**
 * This is the "fire 10/20 leads at the same time" test from the assignment's
 * Feature 6 / Feature 8. All submissions are launched concurrently with
 * Promise.allSettled - nothing here is sequential - so this genuinely
 * exercises the DB-level locking in submitLead rather than just looking
 * concurrent.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedTestRequest(req)) return unauthorizedResponse();

  const body = await req.json().catch(() => ({}));
  const count = Math.min(50, Math.max(1, Number((body as Record<string, unknown>)?.count ?? 10)));
  const batch = randomLeadBatch(count);

  const started = Date.now();
  const outcomes = await Promise.allSettled(
    batch.map(async (input) => {
      const lead = await submitLead(input);
      await Promise.all(
        lead.assignments.filter((a) => a.notification).map((a) => simulateSendNotification(a.notification!.id)),
      );
      return { input, lead };
    }),
  );
  const durationMs = Date.now() - started;

  const succeeded = outcomes.filter((o) => o.status === "fulfilled") as PromiseFulfilledResult<unknown>[];
  const failed = outcomes.filter((o) => o.status === "rejected") as PromiseRejectedResult[];
  const duplicates = failed.filter((f) => f.reason instanceof DuplicateLeadError);
  const otherErrors = failed.filter((f) => !(f.reason instanceof DuplicateLeadError));

  return NextResponse.json({
    requested: count,
    durationMs,
    succeeded: succeeded.length,
    duplicatesRejected: duplicates.length,
    otherErrors: otherErrors.map((e) => String((e.reason as Error)?.message ?? e.reason)),
    results: succeeded.map((s) => s.value),
  });
}
