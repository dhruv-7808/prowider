import { SERVICE_CODES, type ServiceCode } from "@/lib/rules";

const NAMES = [
  "Aarav Sharma", "Vivaan Gupta", "Aditya Singh", "Vihaan Patel", "Arjun Reddy",
  "Sai Kumar", "Krishna Iyer", "Ishaan Nair", "Rohan Mehta", "Kabir Joshi",
  "Ananya Verma", "Diya Malhotra", "Priya Chawla", "Myra Kapoor", "Anika Rao",
  "Saanvi Pillai", "Aadhya Bose", "Kiara Desai", "Riya Agarwal", "Navya Menon",
];

const CITIES = [
  "Mumbai", "Delhi", "Bengaluru", "Pune", "Hyderabad", "Chennai", "Kolkata",
  "Ahmedabad", "Jaipur", "Lucknow", "Chandigarh", "Indore",
];

const DESCRIPTIONS = [
  "Need this done as soon as possible, preferably this week.",
  "Looking for a reliable provider, please call after 6 PM.",
  "First time using this service, please share pricing details.",
  "Urgent requirement, can pay a premium for same-day service.",
  "Need a quote before confirming, please reach out over call.",
  "Recurring requirement every month, looking for a long-term provider.",
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomMobile(): string {
  const first = String(6 + Math.floor(Math.random() * 4)); // 6-9
  let rest = "";
  for (let i = 0; i < 9; i++) rest += Math.floor(Math.random() * 10);
  return first + rest;
}

export interface FakeLeadInput {
  customerName: string;
  mobile: string;
  city: string;
  serviceCode: ServiceCode;
  description: string;
}

export function randomLeadInput(overrides?: Partial<FakeLeadInput>): FakeLeadInput {
  return {
    customerName: pick(NAMES),
    mobile: randomMobile(),
    city: pick(CITIES),
    serviceCode: pick([...SERVICE_CODES]),
    description: pick(DESCRIPTIONS),
    ...overrides,
  };
}

/**
 * Generates `count` fake leads for the bulk-concurrency test. A small
 * fraction deliberately reuse an earlier (mobile, service) pair so the batch
 * also exercises - and visibly reports - the duplicate-enquiry rule under
 * real concurrency, not just unique inserts.
 */
export function randomLeadBatch(count: number): FakeLeadInput[] {
  const batch: FakeLeadInput[] = [];
  for (let i = 0; i < count; i++) {
    if (i > 2 && Math.random() < 0.15) {
      const dupeOf = batch[Math.floor(Math.random() * batch.length)];
      batch.push({ ...dupeOf, customerName: pick(NAMES), description: pick(DESCRIPTIONS) });
    } else {
      batch.push(randomLeadInput());
    }
  }
  return batch;
}
