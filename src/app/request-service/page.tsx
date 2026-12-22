"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Step } from "@/components/ui/step";
import { toast } from "sonner";

const SERVICES = [
  { value: "SERVICE_1", label: "Service 1" },
  { value: "SERVICE_2", label: "Service 2" },
  { value: "SERVICE_3", label: "Service 3" },
];

interface AssignmentView {
  slotType: string;
  provider: { code: string; name: string };
  notification?: { status: string } | null;
}
interface PendingView {
  slotType: string;
  reason: string;
}
interface LeadResult {
  id: string;
  status: "ALLOCATED" | "PARTIALLY_ALLOCATED" | "PENDING";
  service: { name: string };
  assignments: AssignmentView[];
  pendingAllocations: PendingView[];
}

export default function RequestServicePage() {
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<LeadResult | null>(null);
  const [form, setForm] = useState({
    customerName: "",
    mobile: "",
    city: "",
    serviceCode: "",
    description: "",
  });

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.serviceCode) {
      toast.error("Please choose a service type");
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not submit enquiry");
        return;
      }
      setResult(data.lead);
      toast.success("Enquiry submitted and routed to providers");
      setForm({ customerName: "", mobile: "", city: "", serviceCode: "", description: "" });
    } catch {
      toast.error("Network error, please try again");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:py-20">
      <p className="font-mono text-xs uppercase tracking-widest text-muted">Customer enquiry</p>
      <h1 className="text-page-heading mt-3 font-display font-semibold text-ink">Request a service</h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink/75">
        Submit your requirement once; it is routed to the right providers immediately.
      </p>

      <div className="mt-10 overflow-hidden rounded-xl border border-line bg-surface shadow-[0_20px_50px_-30px_rgba(32,39,43,0.25)] lg:grid lg:grid-cols-[232px_1fr]">
        <div className="border-b border-line bg-paper p-6 lg:border-b-0 lg:border-r">
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted">What happens next</p>
          <div className="mt-5 space-y-5">
            <Step n="01" title="Submitted instantly" variant="rail">
              Your enquiry is checked and saved the moment you submit it.
            </Step>
            <Step n="02" title="Routed to 3 providers" variant="rail">
              Fixed rules plus a fair rotation decide who receives it - never just one.
            </Step>
            <Step n="03" title="Providers are notified" variant="rail">
              Each assigned provider gets your details right away.
            </Step>
          </div>
          <p className="mt-7 border-t border-line pt-5 text-xs leading-relaxed text-muted">
            One enquiry per mobile number, per service. A different service is still allowed.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-6 p-6 sm:p-9">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Customer name">
              <Input
                required
                minLength={2}
                value={form.customerName}
                onChange={(e) => update("customerName", e.target.value)}
                placeholder="Rohan Mehta"
              />
            </Field>
            <Field label="Mobile number">
              <Input
                required
                inputMode="numeric"
                pattern="\d{10}"
                title="10-digit mobile number"
                value={form.mobile}
                onChange={(e) => update("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit number"
                className="font-mono"
              />
            </Field>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="City">
              <Input
                required
                minLength={2}
                value={form.city}
                onChange={(e) => update("city", e.target.value)}
                placeholder="Pune"
              />
            </Field>
            <Field label="Service type">
              <Select required value={form.serviceCode} onChange={(e) => update("serviceCode", e.target.value)}>
                <option value="" disabled>
                  Select a service
                </option>
                {SERVICES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Description of the requirement">
            <Textarea
              required
              minLength={5}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="Tell providers what you need..."
            />
          </Field>

          <div className="flex justify-end border-t border-line pt-6">
            <Button type="submit" disabled={submitting} size="lg">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit enquiry
            </Button>
          </div>
        </form>
      </div>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-10 rounded-xl border border-line bg-surface p-6 sm:p-9"
        >
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-medium text-ink">Allocation result</h2>
            <StatusBadge status={result.status} />
          </div>
          <p className="mt-1 text-sm text-muted">{result.service.name} enquiry has been processed.</p>

          <div className="mt-5 divide-y divide-line border-y border-line">
            {result.assignments.map((a, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: 0.15 + i * 0.12 }}
                className="flex items-center justify-between py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink">{a.provider.name}</span>
                  <Badge variant={a.slotType === "MANDATORY" ? "accent" : "neutral"}>
                    {a.slotType === "MANDATORY" ? "Mandatory" : "Rotation"}
                  </Badge>
                </div>
                <Badge variant={a.notification?.status === "SENT" ? "success" : "warning"}>
                  {a.notification?.status === "SENT" ? "Notified" : (a.notification?.status ?? "Pending notify")}
                </Badge>
              </motion.div>
            ))}
            {result.pendingAllocations.map((p, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: 0.15 + (result.assignments.length + i) * 0.12 }}
                className="flex items-start justify-between gap-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-ink">
                    {p.slotType === "MANDATORY" ? "Mandatory slot pending" : "Rotation slot pending"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{p.reason}</p>
                </div>
                <Badge variant="warning">Pending</Badge>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function StatusBadge({ status }: { status: LeadResult["status"] }) {
  if (status === "ALLOCATED") return <Badge variant="success">Fully allocated</Badge>;
  if (status === "PARTIALLY_ALLOCATED") return <Badge variant="warning">Partially allocated</Badge>;
  return <Badge variant="danger">Pending allocation</Badge>;
}
