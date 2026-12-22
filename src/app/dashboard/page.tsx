"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ProviderCard, type ProviderSummary } from "@/components/provider-card";
import { StatTile } from "@/components/ui/stat-tile";
import { cn } from "@/lib/utils";

const POLL_MS = 4000;

export default function DashboardPage() {
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const sinceRef = useRef<string>(new Date().toISOString());

  const fetchProviders = useCallback(async (flashCodes?: Set<string>) => {
    const res = await fetch("/api/providers", { cache: "no-store" });
    const data = await res.json();
    setProviders(
      (data.providers as ProviderSummary[]).map((p) => ({ ...p, justUpdated: flashCodes?.has(p.code) ?? false })),
    );
    setLastSync(new Date());
    setLoading(false);
  }, []);

  const pollRecent = useCallback(async () => {
    const res = await fetch(`/api/leads/recent?since=${encodeURIComponent(sinceRef.current)}`, { cache: "no-store" });
    const data = await res.json();
    sinceRef.current = data.serverTime;

    if (data.leads.length > 0) {
      const touchedCodes = new Set<string>();
      for (const lead of data.leads) {
        for (const code of lead.providerCodes) touchedCodes.add(code);
        toast.message(`New lead: ${lead.customerName} (${lead.serviceCode.replace("_", " ")})`, {
          description:
            lead.providerCodes.length > 0
              ? `Routed to ${lead.providerCodes.join(", ")}`
              : "Could not be fully allocated - see Test Tools",
        });
      }
      await fetchProviders(touchedCodes);
      setTimeout(() => fetchProviders(), 2000);
    }
  }, [fetchProviders]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load on mount
    fetchProviders();
    const providersInterval = setInterval(() => fetchProviders(), POLL_MS);
    const recentInterval = setInterval(pollRecent, POLL_MS / 2);
    return () => {
      clearInterval(providersInterval);
      clearInterval(recentInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-14 sm:px-6 lg:py-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted">All 8 providers</p>
          <h1 className="text-page-heading mt-3 font-display font-semibold text-ink">Provider dashboard</h1>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 font-mono text-xs text-muted">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
          </span>
          synced {lastSync ? lastSync.toLocaleTimeString() : "-"}
          <button onClick={() => fetchProviders()} className="rounded-full p-1 hover:bg-surface-sunken">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!loading && providers.length > 0 && <SummaryStrip providers={providers} />}

      {loading ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-60 animate-pulse rounded-xl border border-line bg-surface-sunken" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {providers.map((p) => (
            <ProviderCard key={p.id} provider={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function SummaryStrip({ providers }: { providers: ProviderSummary[] }) {
  const active = providers.filter((p) => p.active).length;
  const totalQuota = providers.reduce((sum, p) => sum + p.monthlyQuota, 0);
  const totalUsed = providers.reduce((sum, p) => sum + p.leadsUsedThisMonth, 0);
  const totalReceived = providers.reduce((sum, p) => sum + p.totalLeadsReceived, 0);
  const capacityPct = totalQuota > 0 ? Math.round((totalUsed / totalQuota) * 100) : 0;

  const nearLimit = capacityPct >= 80;

  return (
    <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-5">
      <div className="bg-surface p-5 sm:col-span-2">
        <div className="flex items-baseline justify-between">
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted">Capacity used</p>
          <p className={cn("font-tabular font-display text-2xl font-semibold", nearLimit ? "text-warning" : "text-accent")}>
            {capacityPct}%
          </p>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
          <div
            className={cn("h-full rounded-full", nearLimit ? "bg-warning" : "bg-accent")}
            style={{ width: `${capacityPct}%` }}
          />
        </div>
        <p className="mt-1.5 font-mono text-[11px] text-muted">{totalUsed} / {totalQuota} leads this month</p>
      </div>
      <StatTile label="Providers active" value={`${active} / ${providers.length}`} tabular padding="sm" />
      <StatTile label="Leads received" value={totalReceived.toLocaleString()} tabular padding="sm" />
      <StatTile label="Quota remaining" value={String(totalQuota - totalUsed)} tabular padding="sm" />
    </div>
  );
}
