"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Layers, XCircle, Copy, ShieldAlert, RefreshCcw, MailWarning } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { callTestApi, getStoredTestSecret, setStoredTestSecret } from "@/lib/test-client";
import { cn } from "@/lib/utils";

interface LogEntry {
  id: string;
  title: string;
  ok: boolean;
  time: string;
  data: unknown;
}

interface ProviderSummary {
  id: string;
  code: string;
  name: string;
  active: boolean;
  monthlyQuota: number;
  leadsUsedThisMonth: number;
  remainingQuota: number;
  totalLeadsReceived: number;
  subscriptionStatus: string;
}

interface PendingRow {
  id: string;
  customerName: string;
  serviceCode: string;
  slotType: string;
  providerCode: string | null;
  reason: string;
}

interface FailedNotificationRow {
  id: string;
  providerCode: string;
  customerName: string;
  attempts: number;
  lastError: string | null;
}

export default function TestToolsPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [secretInput, setSecretInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [failedNotifications, setFailedNotifications] = useState<FailedNotificationRow[]>([]);
  const [paymentProvider, setPaymentProvider] = useState("PROVIDER_1");

  function pushLog(title: string, ok: boolean, data: unknown) {
    setLog((l) => [{ id: crypto.randomUUID(), title, ok, time: new Date().toLocaleTimeString(), data }, ...l].slice(0, 25));
  }

  const refreshProviders = useCallback(async () => {
    const res = await fetch("/api/providers", { cache: "no-store" });
    const data = await res.json();
    setProviders(data.providers);
    if (data.providers[0]) setPaymentProvider((p) => p || data.providers[0].code);
  }, []);

  const refreshPendingAndFailed = useCallback(async () => {
    const [p, f] = await Promise.all([
      callTestApi<{ pending: PendingRow[] }>("/api/test-tools/pending-allocations"),
      callTestApi<{ failed: FailedNotificationRow[] }>("/api/test-tools/retry-notification"),
    ]);
    if (p.ok) setPending(p.data.pending);
    if (f.ok) setFailedNotifications(f.data.failed);
  }, []);

  const checkAuth = useCallback(async () => {
    const res = await callTestApi("/api/test-tools/pending-allocations");
    setAuthed(res.ok);
    if (res.ok) {
      await Promise.all([refreshProviders(), refreshPendingAndFailed()]);
    }
  }, [refreshProviders, refreshPendingAndFailed]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial auth check on mount
    if (getStoredTestSecret()) checkAuth();
    else setAuthed(false);
  }, [checkAuth]);

  function unlock() {
    setStoredTestSecret(secretInput);
    checkAuth();
  }

  async function run(key: string, title: string, fn: () => Promise<{ ok: boolean; data: unknown }>) {
    setBusy(key);
    try {
      const { ok, data } = await fn();
      pushLog(title, ok, data);
      if (ok) toast.success(title);
      else toast.error(`${title} failed`);
      await Promise.all([refreshProviders(), refreshPendingAndFailed()]);
    } finally {
      setBusy(null);
    }
  }

  if (authed === null) {
    return (
      <div className="flex items-center justify-center py-32 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="mx-auto max-w-sm px-4 py-24">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Restricted</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Test tools</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/80">
          This panel can activate subscriptions and alter provider state, so it asks for the admin key
          (<span className="font-mono text-xs">TEST_TOOLS_SECRET</span>) before anything else loads.
        </p>
        <div className="mt-6 grid gap-3">
          <Input
            type="password"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && unlock()}
            placeholder="Paste TEST_TOOLS_SECRET"
            className="font-mono"
          />
          <Button onClick={unlock} className="justify-self-start">
            Unlock
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-14 sm:px-6 lg:py-20">
      <p className="font-mono text-xs uppercase tracking-widest text-muted">Operations panel</p>
      <h1 className="text-page-heading mt-3 font-display font-semibold text-ink">Test tools</h1>
      <p className="mt-2 text-[15px] text-muted">Exercise every rule - concurrency, payments, webhooks and recovery - without Postman.</p>

      {providers.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
          <Stat label="Providers active" value={`${providers.filter((p) => p.active).length} / ${providers.length}`} />
          <Stat
            label="Pending allocations"
            value={String(pending.length)}
            tone={pending.length > 0 ? "warning" : undefined}
          />
          <Stat
            label="Failed notifications"
            value={String(failedNotifications.length)}
            tone={failedNotifications.length > 0 ? "danger" : undefined}
          />
          <Stat label="Actions run" value={String(log.length)} />
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {/* Lead generation & concurrency */}
        <Card>
          <CardHeader>
            <CardTitle>Lead generation &amp; concurrency</CardTitle>
            <CardDescription>Fires requests concurrently with Promise.allSettled - a real race, not a loop.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={busy !== null}
              onClick={() => run("gen1", "Generate 1 test lead", () => callTestApi("/api/test-tools/generate-lead", { body: {} }))}
            >
              {busy === "gen1" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} 1 lead
            </Button>
            <Button
              variant="secondary"
              disabled={busy !== null}
              onClick={() => run("gen10", "Generate 10 leads simultaneously", () => callTestApi("/api/test-tools/generate-bulk", { body: { count: 10 } }))}
            >
              {busy === "gen10" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />} 10 leads
            </Button>
            <Button
              variant="secondary"
              disabled={busy !== null}
              onClick={() => run("gen20", "Generate 20 leads simultaneously", () => callTestApi("/api/test-tools/generate-bulk", { body: { count: 20 } }))}
            >
              {busy === "gen20" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />} 20 leads
            </Button>
            <Button
              variant="outlineDanger"
              disabled={busy !== null}
              onClick={() =>
                run("failnotif", "Generate lead with forced notification failure", () =>
                  callTestApi("/api/test-tools/generate-lead", { body: { forceNotificationFailure: true } }),
                )
              }
            >
              <MailWarning className="h-4 w-4" /> Force notification failure
            </Button>
          </CardContent>
        </Card>

        {/* Payments & webhooks */}
        <Card>
          <CardHeader>
            <CardTitle>Subscription &amp; payment webhook</CardTitle>
            <CardDescription>Signed via HMAC shared secret; replays and bad signatures are rejected.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="payProvider">Provider</Label>
              <Select id="payProvider" value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value)}>
                {providers.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy !== null}
                onClick={() =>
                  run("paysuccess", "Simulate successful payment", () =>
                    callTestApi("/api/test-tools/simulate-payment", { body: { providerCode: paymentProvider, result: "success" } }),
                  )
                }
              >
                Simulate success
              </Button>
              <Button
                variant="outlineDanger"
                disabled={busy !== null}
                onClick={() =>
                  run("payfail", "Simulate failed payment", () =>
                    callTestApi("/api/test-tools/simulate-payment", { body: { providerCode: paymentProvider, result: "failed" } }),
                  )
                }
              >
                <XCircle className="h-4 w-4" /> Simulate failure
              </Button>
              <Button
                variant="secondary"
                disabled={busy !== null}
                onClick={() =>
                  run("payduplicate", "Trigger duplicate webhook event", () =>
                    callTestApi("/api/test-tools/simulate-payment", { body: { providerCode: paymentProvider, result: "success", duplicate: true } }),
                  )
                }
              >
                <Copy className="h-4 w-4" /> Duplicate webhook
              </Button>
              <Button
                variant="secondary"
                disabled={busy !== null}
                onClick={() =>
                  run("payinvalid", "Test invalid webhook signature", () =>
                    callTestApi("/api/test-tools/simulate-payment", { body: { providerCode: paymentProvider, result: "success", invalidSignature: true } }),
                  )
                }
              >
                <ShieldAlert className="h-4 w-4" /> Invalid signature
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Provider quotas & controls */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Provider quotas &amp; activation</CardTitle>
            <CardDescription>Deactivate a mandatory provider (e.g. Provider 1) then submit a Service 1 lead to see pending allocation kick in.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-2 font-medium">Provider</th>
                  <th className="px-3 py-2 font-medium">Quota</th>
                  <th className="px-3 py-2 font-medium">Received</th>
                  <th className="px-3 py-2 font-medium">Subscription</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-5 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {providers.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-2.5 font-medium text-ink">{p.name}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">
                      {p.leadsUsedThisMonth}/{p.monthlyQuota}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">{p.totalLeadsReceived}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant={p.subscriptionStatus === "ACTIVE" ? "success" : "neutral"}>{p.subscriptionStatus}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={p.active ? "success" : "danger"}>{p.active ? "Active" : "Inactive"}</Badge>
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant={p.active ? "outlineDanger" : "secondary"}
                        disabled={busy !== null}
                        onClick={() =>
                          run(`toggle-${p.code}`, `${p.active ? "Deactivate" : "Activate"} ${p.name}`, () =>
                            callTestApi("/api/test-tools/toggle-provider", { body: { providerCode: p.code, active: !p.active } }),
                          )
                        }
                      >
                        {p.active ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Pending allocations */}
        <Card>
          <CardHeader>
            <CardTitle>Pending allocations</CardTitle>
            <CardDescription>Slots that couldn&apos;t be filled without breaking a rule. Retry after fixing the cause.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col divide-y divide-line p-0">
            {pending.length === 0 && <p className="px-5 py-4 text-sm text-muted">None right now.</p>}
            {pending.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {p.customerName} - {p.serviceCode.replace("_", " ")} ({p.slotType})
                  </p>
                  <p className="truncate text-xs text-muted">{p.reason}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => run(`retry-alloc-${p.id}`, "Retry pending allocation", () => callTestApi("/api/test-tools/retry-allocation", { body: { id: p.id } }))}
                >
                  <RefreshCcw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Failed notifications */}
        <Card>
          <CardHeader>
            <CardTitle>Failed notifications</CardTitle>
            <CardDescription>The lead was saved regardless - only the provider email simulation failed. Safe to retry.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col divide-y divide-line p-0">
            {failedNotifications.length === 0 && <p className="px-5 py-4 text-sm text-muted">None right now.</p>}
            {failedNotifications.map((n) => (
              <div key={n.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {n.customerName} &rarr; {n.providerCode}
                  </p>
                  <p className="truncate text-xs text-muted">{n.lastError} ({n.attempts} attempt{n.attempts === 1 ? "" : "s"})</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => run(`retry-notif-${n.id}`, "Retry notification", () => callTestApi("/api/test-tools/retry-notification", { body: { id: n.id } }))}
                >
                  <RefreshCcw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Activity log */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Activity log</CardTitle>
          <CardDescription>Raw result of every operation above, most recent first.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-line p-0">
          {log.length === 0 && <p className="px-5 py-4 text-sm text-muted">Run an action above to see results here.</p>}
          <AnimatePresence initial={false}>
            {log.map((entry) => (
              <motion.details
                key={entry.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="group overflow-hidden"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3 text-sm">
                  <span className="font-medium text-ink">{entry.title}</span>
                  <span className="flex items-center gap-2 font-mono text-xs text-muted">
                    {entry.time}
                    <Badge variant={entry.ok ? "success" : "danger"}>{entry.ok ? "ok" : "error"}</Badge>
                  </span>
                </summary>
                <pre className="overflow-x-auto border-t border-line bg-surface-sunken p-3 font-mono text-xs text-ink/80">
                  {JSON.stringify(entry.data, null, 2)}
                </pre>
              </motion.details>
            ))}
          </AnimatePresence>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warning" | "danger" }) {
  return (
    <div className="bg-surface p-5">
      <p className="font-mono text-[11px] uppercase tracking-wide text-muted">{label}</p>
      <p
        className={cn(
          "mt-1.5 font-tabular font-display text-2xl font-semibold text-ink",
          tone === "warning" && "text-warning",
          tone === "danger" && "text-danger",
        )}
      >
        {value}
      </p>
    </div>
  );
}
