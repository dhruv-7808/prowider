"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ProviderLeadsDialog } from "@/components/provider-leads-dialog";

export interface ProviderSummary {
  id: string;
  code: string;
  name: string;
  active: boolean;
  monthlyQuota: number;
  leadsUsedThisMonth: number;
  remainingQuota: number;
  totalLeadsReceived: number;
  services: string[];
  subscriptionStatus: string;
  justUpdated?: boolean;
}

export function ProviderCard({ provider }: { provider: ProviderSummary }) {
  const [open, setOpen] = useState(false);
  const pct = Math.min(100, Math.round((provider.leadsUsedThisMonth / provider.monthlyQuota) * 100));
  const near = pct >= 80;

  return (
    <>
      <motion.div
        animate={provider.justUpdated ? { boxShadow: "0 0 0 2px var(--color-accent)" } : { boxShadow: "0 0 0 0px transparent" }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        whileHover={{ y: -2 }}
      >
        <Card
          className={cn(
            "flex flex-col border-l-[3px] shadow-[0_14px_32px_-26px_rgba(32,39,43,0.35)] transition-[background-color,box-shadow] duration-200 hover:shadow-[0_18px_36px_-18px_rgba(32,39,43,0.32)]",
            provider.active ? "border-l-success" : "border-l-danger",
            provider.justUpdated && "bg-accent-soft",
            !provider.active && "opacity-70",
          )}
        >
          <CardContent className="flex flex-1 flex-col gap-4 p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-base font-semibold text-ink">{provider.name}</p>
                <p className="font-mono text-[11px] text-muted">{provider.code}</p>
              </div>
              <Badge variant={provider.active ? "success" : "danger"}>{provider.active ? "Active" : "Inactive"}</Badge>
            </div>

            <div className="flex gap-1.5">
              {provider.services.map((s) => (
                <span key={s} className="font-mono text-[11px] text-muted">
                  {s.replace("SERVICE_", "S")}
                </span>
              ))}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <motion.span
                  key={provider.leadsUsedThisMonth}
                  initial={{ opacity: 0.4, y: -3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35 }}
                  className="font-tabular font-mono text-2xl text-ink"
                >
                  {provider.leadsUsedThisMonth}
                </motion.span>
                <span className="font-tabular font-mono text-xs text-muted">/ {provider.monthlyQuota} quota</span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-sunken">
                <motion.div
                  className={cn("h-full", near ? "bg-warning" : "bg-accent")}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">{provider.totalLeadsReceived} leads received</span>
              <Badge
                variant={
                  provider.subscriptionStatus === "ACTIVE"
                    ? "success"
                    : provider.subscriptionStatus === "PENDING"
                      ? "warning"
                      : provider.subscriptionStatus === "FAILED"
                        ? "danger"
                        : "neutral"
                }
              >
                {provider.subscriptionStatus}
              </Badge>
            </div>

            <button
              onClick={() => setOpen(true)}
              className="mt-auto border-t border-line pt-2.5 text-left text-xs font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-accent"
            >
              View leads &rarr;
            </button>
          </CardContent>
        </Card>
      </motion.div>
      <ProviderLeadsDialog providerCode={provider.code} providerName={provider.name} open={open} onOpenChange={setOpen} />
    </>
  );
}
