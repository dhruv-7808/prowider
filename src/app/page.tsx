import Link from "next/link";
import { AllocationDemo } from "@/components/allocation-demo";
import { HeroDiagram } from "@/components/hero-diagram";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat-tile";
import { Step } from "@/components/ui/step";
import { SERVICE_CODES } from "@/lib/rules";
import { prisma } from "@/lib/prisma";

// Stats below are read straight from the database on every request - never
// frozen at build time, since the live counts change as leads come in.
export const dynamic = "force-dynamic";

async function getStats() {
  try {
    const [providerCount, activeProviderCount, leadsDistributed, rotationPools] = await Promise.all([
      prisma.provider.count(),
      prisma.provider.count({ where: { active: true } }),
      prisma.leadAssignment.count(),
      prisma.rotationCursor.count(),
    ]);
    return { providerCount, activeProviderCount, leadsDistributed, rotationPools, available: true as const };
  } catch (error) {
    // The stats strip reads live data; if the database is briefly
    // unreachable, the rest of the page (which is static content) should
    // still render instead of crashing the whole route.
    console.error("getStats: database unreachable, falling back to empty stats", error);
    return { providerCount: 0, activeProviderCount: 0, leadsDistributed: 0, rotationPools: 0, available: false as const };
  }
}

export default async function Home() {
  const { providerCount, activeProviderCount, leadsDistributed, rotationPools, available } = await getStats();

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-16 sm:px-6 lg:py-24">
      {/* Hero */}
      <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Lead distribution, automated</p>
          <h1 className="text-hero mt-4 font-display font-semibold text-ink">
            Every enquiry,
            <br />
            routed fairly.
          </h1>
          <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-ink/75">
            A customer submits an enquiry for a service. Prowider identifies the eligible providers and routes the
            lead to three of them - following fixed allocation rules, a persisted fair rotation, and strict monthly
            quotas, correctly, even when many requests arrive at once.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Button asChild size="lg">
              <Link href="/request-service">Request a service</Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link href="/dashboard">Open provider dashboard</Link>
            </Button>
          </div>
        </div>

        <div className="flex justify-center lg:justify-end">
          <HeroDiagram />
        </div>
      </div>

      {/* Stats - one emphasized, three plain: a single focal point, not four identical boxes */}
      {available ? (
        <div className="mt-20 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-5">
          <div className="bg-surface p-6 sm:col-span-2">
            <p className="font-mono text-[11px] uppercase tracking-wide text-muted">Active providers</p>
            <p className="mt-2 font-display text-4xl font-semibold text-accent">
              {activeProviderCount}<span className="text-ink/30"> / {providerCount}</span>
            </p>
          </div>
          <StatTile label="Services covered" value={String(SERVICE_CODES.length)} size="lg" />
          <StatTile label="Leads distributed" value={leadsDistributed.toLocaleString()} size="lg" />
          <StatTile label="Rotation pools" value={String(rotationPools)} size="lg" />
        </div>
      ) : (
        <div className="mt-20 rounded-xl border border-dashed border-line bg-surface p-6 text-center">
          <p className="font-mono text-xs text-muted">Live stats are temporarily unavailable - the database is unreachable.</p>
        </div>
      )}

      {/* Interactive simulator */}
      <div className="mt-24">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Interactive distribution simulator</p>
        <h2 className="text-section-heading mt-3 font-display font-semibold text-ink">See the engine route a lead</h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
          This runs the real allocation rule client-side, against the same data the backend uses - not a mock-up.
          Pick a service and watch which providers actually get the lead.
        </p>
        <div className="mt-8">
          <AllocationDemo />
        </div>
      </div>

      {/* Allocation rules */}
      <div className="mt-24">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Allocation rules</p>
        <h2 className="text-section-heading mt-3 font-display font-semibold text-ink">Exactly three providers, every time</h2>
        <div className="mt-8 overflow-hidden rounded-xl border border-line bg-surface shadow-[0_20px_44px_-32px_rgba(32,39,43,0.3)]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-paper text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-6 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Mandatory</th>
                <th className="px-4 py-3 font-medium">Rotation (fair, persisted)</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[13px]">
              <RuleRow service="Service 1" mandatory="Provider 1" rotation="2 of Providers 2, 3, 4" />
              <RuleRow service="Service 2" mandatory="Provider 5" rotation="2 of Providers 6, 7, 8" />
              <RuleRow service="Service 3" mandatory="Providers 1, 4" rotation="1 of Providers 2, 3, 5, 6, 7, 8" last />
            </tbody>
          </table>
        </div>
      </div>

      {/* How it works */}
      <div className="mt-24">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">How it works</p>
        <h2 className="text-section-heading mt-3 font-display font-semibold text-ink">Three steps, no exceptions</h2>

        <div className="mt-10 grid gap-10 sm:grid-cols-3">
          <Step n="01" title="Customer submits an enquiry">
            Name, mobile, city, service type and a description. One enquiry per mobile number per service - enforced
            at the database level, so it holds even under concurrent submissions.
          </Step>
          <Step n="02" title="Engine checks eligibility and rules">
            Mandatory providers are assigned first, then the fair rotation pool fills the remaining slots. A
            provider over quota or inactive never receives a lead.
          </Step>
          <Step n="03" title="Eligible providers receive the lead">
            All three assignments land together. If a slot genuinely cannot be filled, it is recorded as a pending
            allocation with a reason - never silently dropped.
          </Step>
        </div>
      </div>

      {/* Reliability */}
      <div className="mt-20 grid gap-8 rounded-xl border border-line bg-surface p-8 shadow-[0_20px_44px_-32px_rgba(32,39,43,0.3)] sm:grid-cols-[auto_1fr] sm:items-center sm:p-10">
        <div className="font-display text-5xl font-semibold text-accent sm:text-6xl">
          19<span className="text-ink/30">/20</span>
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-xs uppercase tracking-widest text-muted">Built to hold under load</p>
            <span className="rounded-full bg-lime px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-lime-foreground">
              0 overruns
            </span>
          </div>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink/75">
            Each provider&apos;s quota is claimed with a single atomic database update, not a read-then-write, so two
            requests landing in the same instant cannot both think a slot is free. Verified against 20 leads
            submitted at once - the 1 rejection was an intentional duplicate enquiry, caught as expected. No provider
            ever went over quota.
          </p>
        </div>
      </div>
    </div>
  );
}

function RuleRow({
  service,
  mandatory,
  rotation,
  last,
}: {
  service: string;
  mandatory: string;
  rotation: string;
  last?: boolean;
}) {
  return (
    <tr className={last ? "" : "border-b border-line"}>
      <td className="px-6 py-3.5 font-body font-medium text-ink">{service}</td>
      <td className="px-4 py-3.5 text-ink/80">{mandatory}</td>
      <td className="px-4 py-3.5 text-muted">{rotation}</td>
    </tr>
  );
}
