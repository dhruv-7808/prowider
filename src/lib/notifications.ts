import { prisma } from "@/lib/prisma";

/**
 * Simulates emailing a provider about a new lead. There is no real email
 * provider wired up for this assignment - this stands in for "the external
 * call that can fail" that Feature 7 asks us to handle gracefully.
 *
 * The lead + assignment are already committed before this ever runs, so a
 * failure here never loses the lead - it only marks the Notification row
 * FAILED so it can be retried later without touching LeadAssignment at all.
 */
export async function simulateSendNotification(notificationId: string, forceFail = false) {
  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!notification) return null;

  // Simulate network latency.
  await new Promise((resolve) => setTimeout(resolve, 150 + Math.random() * 250));

  const shouldFail = forceFail || Math.random() < 0.15;

  if (shouldFail) {
    return prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: "FAILED",
        attempts: { increment: 1 },
        lastError: "Simulated SMTP timeout while notifying provider",
      },
    });
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: {
      status: "SENT",
      attempts: { increment: 1 },
      lastError: null,
    },
  });
}

/** Retries a FAILED (or still PENDING) notification. Idempotent: never creates a new LeadAssignment. */
export async function retryNotification(notificationId: string) {
  return simulateSendNotification(notificationId, false);
}
