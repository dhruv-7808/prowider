"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

interface LeadRow {
  assignmentId: string;
  slotType: string;
  assignedAt: string;
  customerName: string;
  mobile: string;
  city: string;
  description: string;
  serviceCode: string;
  notificationStatus: string | null;
}

export function ProviderLeadsDialog({
  providerCode,
  providerName,
  open,
  onOpenChange,
}: {
  providerCode: string;
  providerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [service, setService] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ leads: LeadRow[]; total: number; totalPages: number; page: number } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: "8" });
    if (query) params.set("query", query);
    if (service) params.set("service", service);
    const res = await fetch(`/api/providers/${providerCode}/leads?${params}`);
    const json = await res.json();
    setData(json);
    setLoading(false);
  }, [providerCode, page, query, service]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load leads when the dialog opens
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset to page 1 when filters change
    setPage(1);
  }, [query, service]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{providerName} - Received Leads</DialogTitle>
          <DialogDescription>Search, filter by service, and page through this provider&apos;s leads.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, mobile or city..."
                className="pl-9"
              />
            </div>
            <Select value={service} onChange={(e) => setService(e.target.value)} className="sm:w-48">
              <option value="">All services</option>
              <option value="SERVICE_1">Service 1</option>
              <option value="SERVICE_2">Service 2</option>
              <option value="SERVICE_3">Service 3</option>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : !data || data.leads.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No leads found.</p>
          ) : (
            <div className="flex flex-col divide-y divide-line border-y border-line">
              {data.leads.map((l) => (
                <div key={l.assignmentId} className="flex flex-col gap-1 py-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink">{l.customerName}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={l.slotType === "MANDATORY" ? "accent" : "neutral"}>
                        {l.serviceCode.replace("_", " ")}
                      </Badge>
                      <Badge variant={l.notificationStatus === "SENT" ? "success" : l.notificationStatus === "FAILED" ? "danger" : "warning"}>
                        {l.notificationStatus ?? "pending"}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted">
                    {l.mobile} &middot; {l.city} &middot; {format(new Date(l.assignedAt), "d MMM yyyy, h:mm a")}
                  </p>
                  <p className="text-xs text-ink/80">{l.description}</p>
                </div>
              ))}
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-muted">
                Page {data.page} of {data.totalPages} &middot; {data.total} total
              </span>
              <div className="flex gap-1">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-sm border border-line p-1.5 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-sm border border-line p-1.5 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
