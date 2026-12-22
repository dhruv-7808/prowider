// Static business rules for lead distribution.
// Kept as plain data (not hard-coded inline in the allocation engine) so the
// mapping between services and providers is easy to audit and change.

export const SERVICE_CODES = ["SERVICE_1", "SERVICE_2", "SERVICE_3"] as const;
export type ServiceCode = (typeof SERVICE_CODES)[number];

export const SERVICE_LABELS: Record<ServiceCode, string> = {
  SERVICE_1: "Service 1",
  SERVICE_2: "Service 2",
  SERVICE_3: "Service 3",
};

export const PROVIDER_CODES = [
  "PROVIDER_1",
  "PROVIDER_2",
  "PROVIDER_3",
  "PROVIDER_4",
  "PROVIDER_5",
  "PROVIDER_6",
  "PROVIDER_7",
  "PROVIDER_8",
] as const;

// Which services each provider offers (used only for seeding + display;
// the allocation engine itself is driven by ALLOCATION_RULES below).
export const PROVIDER_SERVICES: Record<string, ServiceCode[]> = {
  PROVIDER_1: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_2: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_3: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_4: ["SERVICE_1", "SERVICE_3"],
  PROVIDER_5: ["SERVICE_2", "SERVICE_3"],
  PROVIDER_6: ["SERVICE_2", "SERVICE_3"],
  PROVIDER_7: ["SERVICE_2", "SERVICE_3"],
  PROVIDER_8: ["SERVICE_2", "SERVICE_3"],
};

export interface AllocationRule {
  /** Providers that receive every lead for this service, no matter what. */
  mandatory: string[];
  /** Key for the persisted round-robin cursor for this service's rotation pool. */
  poolKey: string;
  /** Providers eligible for the remaining (non-mandatory) slot(s), in rotation order. */
  pool: string[];
  /** How many of the 3 slots come from the pool (3 - mandatory.length). */
  poolPicks: number;
}

export const ALLOCATION_RULES: Record<ServiceCode, AllocationRule> = {
  SERVICE_1: {
    mandatory: ["PROVIDER_1"],
    poolKey: "SERVICE_1_POOL",
    pool: ["PROVIDER_2", "PROVIDER_3", "PROVIDER_4"],
    poolPicks: 2,
  },
  SERVICE_2: {
    mandatory: ["PROVIDER_5"],
    poolKey: "SERVICE_2_POOL",
    pool: ["PROVIDER_6", "PROVIDER_7", "PROVIDER_8"],
    poolPicks: 2,
  },
  SERVICE_3: {
    mandatory: ["PROVIDER_1", "PROVIDER_4"],
    poolKey: "SERVICE_3_POOL",
    pool: ["PROVIDER_2", "PROVIDER_3", "PROVIDER_5", "PROVIDER_6", "PROVIDER_7", "PROVIDER_8"],
    poolPicks: 1,
  },
};

export function isServiceCode(value: string): value is ServiceCode {
  return (SERVICE_CODES as readonly string[]).includes(value);
}

/** Display number for a provider code, e.g. "PROVIDER_5" -> "5". */
export function providerNumber(code: string): string {
  return code.split("_")[1] ?? code;
}
