import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient();

const SERVICES = [
  { code: "SERVICE_1", name: "Service 1" },
  { code: "SERVICE_2", name: "Service 2" },
  { code: "SERVICE_3", name: "Service 3" },
];

const PROVIDER_SERVICES: Record<string, string[]> = {
  PROVIDER_1: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_2: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_3: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_4: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_5: ["SERVICE_2", "SERVICE_3"],
  PROVIDER_6: ["SERVICE_2", "SERVICE_3"],
  PROVIDER_7: ["SERVICE_2", "SERVICE_3"],
  PROVIDER_8: ["SERVICE_2", "SERVICE_3"],
};

async function main() {
  console.log("Seeding services...");
  const serviceByCode = new Map<string, string>();
  for (const s of SERVICES) {
    const service = await prisma.service.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: s,
    });
    serviceByCode.set(s.code, service.id);
  }

  console.log("Seeding providers...");
  for (const [code, serviceCodes] of Object.entries(PROVIDER_SERVICES)) {
    const name = `Provider ${code.split("_")[1]}`;
    const provider = await prisma.provider.upsert({
      where: { code },
      update: { name },
      create: {
        code,
        name,
        active: true,
        monthlyQuota: 10,
        leadsUsedThisMonth: 0,
      },
    });

    for (const serviceCode of serviceCodes) {
      const serviceId = serviceByCode.get(serviceCode)!;
      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: provider.id, serviceId } },
        update: {},
        create: { providerId: provider.id, serviceId },
      });
    }

    // Every provider starts with an active subscription so the demo dashboard
    // isn't empty; the subscribe/webhook flow is for *resetting* quota, not
    // for first-time activation.
    await prisma.subscription.upsert({
      where: { providerId: provider.id },
      update: {},
      create: { providerId: provider.id, status: "ACTIVE" },
    });
  }

  console.log("Seeding rotation cursors...");
  for (const poolKey of ["SERVICE_1_POOL", "SERVICE_2_POOL", "SERVICE_3_POOL"]) {
    await prisma.rotationCursor.upsert({
      where: { poolKey },
      update: {},
      create: { poolKey, lastIndex: -1 },
    });
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
