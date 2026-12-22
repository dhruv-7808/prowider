import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import { ALLOCATION_RULES, type ServiceCode } from "@/lib/rules";
import { DuplicateLeadError, ValidationError } from "@/lib/errors";

interface ProviderRow {
  id: string;
  code: string;
  name: string;
  active: boolean;
  monthlyQuota: number;
  leadsUsedThisMonth: number;
}

interface SubmitLeadInput {
  customerName: string;
  mobile: string;
  city: string;
  serviceCode: ServiceCode;
  description: string;
}

/**
 * Creates a lead and allocates it to providers, all inside one DB transaction.
 *
 * Concurrency strategy:
 * - The (mobile, serviceId) unique index on Lead is what actually stops a
 *   duplicate enquiry; we just translate the resulting P2002 error.
 * - Each provider slot is claimed with a single atomic, conditional
 *   statement: `UPDATE "Provider" SET "leadsUsedThisMonth" = ... + 1
 *   WHERE code = $1 AND active AND "leadsUsedThisMonth" < "monthlyQuota"
 *   RETURNING ...`. The quota check and the increment happen as one
 *   indivisible operation on the database, so there is no read-then-write
 *   gap for two concurrent requests to race through - Postgres resolves the
 *   race at the row level and only one of them can ever get the row back.
 *   We never pre-lock providers we might not end up touching, which keeps
 *   each transaction's "blast radius" to just the providers it actually
 *   assigns.
 * - Providers are always touched in a fixed order - the rule's mandatory
 *   array (a constant, same for every request of that service) first, then
 *   the rotation pool - which is itself serialized per service by the
 *   persisted rotation cursor's row lock (only one request at a time can be
 *   walking a given service's pool). Two transactions can only ever want a
 *   shared provider row in the same relative order, which is what rules out
 *   a lock-ordering deadlock between them.
 */
export async function submitLead(input: SubmitLeadInput) {
  const rule = ALLOCATION_RULES[input.serviceCode];
  if (!rule) {
    throw new ValidationError(`Unknown service code: ${input.serviceCode}`);
  }

  const service = await prisma.service.findUnique({ where: { code: input.serviceCode } });
  if (!service) {
    throw new ValidationError(`Service ${input.serviceCode} does not exist`);
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        // 1. Insert the lead. The unique (mobile, serviceId) index throws
        //    P2002 here if this is a duplicate, rolling the transaction back.
        const lead = await tx.lead.create({
          data: {
            customerName: input.customerName,
            mobile: input.mobile,
            city: input.city,
            description: input.description,
            serviceId: service.id,
          },
        });

        const assigned: { providerId: string; code: string; name: string; slotType: "MANDATORY" | "ROTATION" }[] = [];
        const pending: { providerId: string | null; slotType: "MANDATORY" | "ROTATION"; reason: string }[] = [];

        // 2. Mandatory slots: one atomic claim attempt each, fixed order.
        for (const code of rule.mandatory) {
          const claimed = await tryClaimProvider(tx, code);
          if (claimed) {
            assigned.push({ providerId: claimed.id, code, name: claimed.name, slotType: "MANDATORY" });
          } else {
            const info = await explainUnavailable(tx, code);
            pending.push({ providerId: info.providerId, slotType: "MANDATORY", reason: info.reason });
          }
        }

        // 3. Rotation pool slots, via the persisted round-robin cursor.
        //    Locking the cursor row serializes the whole pool walk for this
        //    poolKey, so only one request at a time is ever trying pool
        //    providers for a given service.
        const cursor = await lockOrCreateCursor(tx, rule.poolKey);
        let idx = cursor.lastIndex;
        let picked = 0;
        const poolSize = rule.pool.length;

        for (let attempts = 0; attempts < poolSize && picked < rule.poolPicks; attempts++) {
          idx = (idx + 1) % poolSize;
          const code = rule.pool[idx];
          const claimed = await tryClaimProvider(tx, code);
          if (!claimed) continue;

          assigned.push({ providerId: claimed.id, code, name: claimed.name, slotType: "ROTATION" });
          picked++;
          await tx.rotationCursor.update({ where: { id: cursor.id }, data: { lastIndex: idx } });
        }

        for (let i = picked; i < rule.poolPicks; i++) {
          pending.push({
            providerId: null,
            slotType: "ROTATION",
            reason: `No eligible provider available in rotation pool (${rule.poolKey}) - all are inactive or at quota`,
          });
        }

        // 4. Persist assignments + notifications, and pending allocations,
        //    batched into a handful of statements rather than several per
        //    provider - this transaction is holding row locks other
        //    concurrent requests may be waiting on, so keeping it short
        //    matters for throughput under load.
        let createdAssignments: { id: string; providerId: string; slotType: string }[] = [];
        let createdNotifications: { id: string; leadAssignmentId: string; providerId: string; status: string }[] = [];

        if (assigned.length > 0) {
          createdAssignments = await tx.leadAssignment.createManyAndReturn({
            data: assigned.map((a) => ({ leadId: lead.id, providerId: a.providerId, slotType: a.slotType })),
          });
          createdNotifications = await tx.notification.createManyAndReturn({
            data: createdAssignments.map((a) => ({ leadAssignmentId: a.id, providerId: a.providerId })),
          });
        }

        if (pending.length > 0) {
          await tx.pendingAllocation.createMany({
            data: pending.map((p) => ({
              leadId: lead.id,
              providerId: p.providerId ?? undefined,
              slotType: p.slotType,
              reason: p.reason,
            })),
          });
        }

        const status = assigned.length === 3 ? "ALLOCATED" : assigned.length === 0 ? "PENDING" : "PARTIALLY_ALLOCATED";
        await tx.lead.update({ where: { id: lead.id }, data: { status } });

        const notificationByAssignment = new Map(createdNotifications.map((n) => [n.leadAssignmentId, n]));

        return {
          ...lead,
          status,
          service,
          assignments: createdAssignments.map((a) => {
            const match = assigned.find((x) => x.providerId === a.providerId)!;
            const notification = notificationByAssignment.get(a.id) ?? null;
            return {
              id: a.id,
              slotType: a.slotType,
              providerId: a.providerId,
              provider: { id: match.providerId, code: match.code, name: match.name },
              notification: notification ? { id: notification.id, status: notification.status } : null,
            };
          }),
          pendingAllocations: pending.map((p) => ({ slotType: p.slotType, reason: p.reason, providerId: p.providerId })),
        };
      },
      { maxWait: 20_000, timeout: 45_000 },
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new DuplicateLeadError(
        `Mobile number ${input.mobile} has already submitted an enquiry for ${input.serviceCode}`,
      );
    }
    throw err;
  }
}

/**
 * Atomically claims one lead-slot on a provider: the quota/active check and
 * the increment happen in the same statement, so this is race-free even
 * without a prior SELECT ... FOR UPDATE.
 */
async function tryClaimProvider(
  tx: Prisma.TransactionClient,
  code: string,
): Promise<{ id: string; name: string } | null> {
  const rows = await tx.$queryRaw<{ id: string; name: string }[]>`
    UPDATE "Provider"
    SET "leadsUsedThisMonth" = "leadsUsedThisMonth" + 1
    WHERE code = ${code} AND active = true AND "leadsUsedThisMonth" < "monthlyQuota"
    RETURNING id, name
  `;
  return rows[0] ?? null;
}

async function explainUnavailable(
  tx: Prisma.TransactionClient,
  code: string,
): Promise<{ providerId: string | null; reason: string }> {
  const rows = await tx.$queryRaw<ProviderRow[]>`
    SELECT id, code, name, active, "monthlyQuota", "leadsUsedThisMonth" FROM "Provider" WHERE code = ${code}
  `;
  const p = rows[0];
  if (!p) return { providerId: null, reason: `Provider ${code} does not exist` };
  if (!p.active) return { providerId: p.id, reason: `Provider ${code} is inactive` };
  return { providerId: p.id, reason: `Provider ${code} has exhausted its monthly quota (${p.monthlyQuota})` };
}

async function lockOrCreateCursor(tx: Prisma.TransactionClient, poolKey: string) {
  await tx.rotationCursor.upsert({
    where: { poolKey },
    update: {},
    create: { poolKey, lastIndex: -1 },
  });
  const rows = await tx.$queryRaw<{ id: string; lastIndex: number }[]>`
    SELECT id, "lastIndex" FROM "RotationCursor" WHERE "poolKey" = ${poolKey} FOR UPDATE
  `;
  return rows[0];
}

/**
 * Re-attempts a single pending slot (e.g. after an admin reactivates a
 * provider, resets their quota via subscription, or we want to retry the
 * rotation pool). Safe to call repeatedly: once resolved, it is skipped.
 */
export async function retryPendingAllocation(pendingAllocationId: string) {
  return prisma.$transaction(async (tx) => {
    const pending = await tx.pendingAllocation.findUnique({
      where: { id: pendingAllocationId },
      include: { lead: true },
    });
    if (!pending) throw new ValidationError("Pending allocation not found");
    if (pending.resolved) return pending;

    const service = await tx.service.findUnique({ where: { id: pending.lead.serviceId } });
    const actualRule = service ? ALLOCATION_RULES[service.code as ServiceCode] : undefined;
    if (!actualRule) throw new ValidationError("Could not resolve allocation rule for this lead's service");

    // Already-assigned providers for this lead must not receive it twice.
    const existingAssignments = await tx.leadAssignment.findMany({ where: { leadId: pending.leadId } });
    const alreadyAssignedIds = new Set(existingAssignments.map((a) => a.providerId));

    let claimed: { id: string; name: string } | null = null;
    let cursorToAdvance: { id: string; idx: number } | null = null;

    if (pending.slotType === "MANDATORY" && pending.providerId) {
      const rows = await tx.$queryRaw<{ id: string; name: string; code: string }[]>`
        SELECT id, name, code FROM "Provider" WHERE id = ${pending.providerId}
      `;
      const target = rows[0];
      if (target && !alreadyAssignedIds.has(target.id)) {
        claimed = await tryClaimProvider(tx, target.code);
      }
    } else {
      // ROTATION slot with no fixed provider: walk the pool from the current
      // cursor looking for anyone now eligible and not already assigned.
      const cursor = await lockOrCreateCursor(tx, actualRule.poolKey);
      let idx = cursor.lastIndex;
      for (let attempts = 0; attempts < actualRule.pool.length; attempts++) {
        idx = (idx + 1) % actualRule.pool.length;
        const code = actualRule.pool[idx];
        const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Provider" WHERE code = ${code}`;
        if (rows[0] && alreadyAssignedIds.has(rows[0].id)) continue;
        const result = await tryClaimProvider(tx, code);
        if (result) {
          claimed = result;
          cursorToAdvance = { id: cursor.id, idx };
          break;
        }
      }
    }

    if (!claimed) return pending; // still nothing eligible; leave unresolved

    if (cursorToAdvance) {
      await tx.rotationCursor.update({ where: { id: cursorToAdvance.id }, data: { lastIndex: cursorToAdvance.idx } });
    }

    const leadAssignment = await tx.leadAssignment.create({
      data: { leadId: pending.leadId, providerId: claimed.id, slotType: pending.slotType },
    });
    await tx.notification.create({ data: { leadAssignmentId: leadAssignment.id, providerId: claimed.id } });
    const resolvedPending = await tx.pendingAllocation.update({
      where: { id: pending.id },
      data: { resolved: true, resolvedAt: new Date(), providerId: claimed.id },
    });

    // Recompute the lead's overall status.
    const totalAssigned = await tx.leadAssignment.count({ where: { leadId: pending.leadId } });
    const status = totalAssigned === 3 ? "ALLOCATED" : totalAssigned === 0 ? "PENDING" : "PARTIALLY_ALLOCATED";
    await tx.lead.update({ where: { id: pending.leadId }, data: { status } });

    return resolvedPending;
  });
}
