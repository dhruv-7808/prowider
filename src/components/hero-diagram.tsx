"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ALLOCATION_RULES, SERVICE_CODES, SERVICE_LABELS, providerNumber } from "@/lib/rules";

/**
 * Hero visual: a compact "engine status" panel, styled like a monitoring
 * widget rather than a repeat of the AllocationDemo further down the page.
 * It cycles through the real, fixed allocation rules (honest static data,
 * not fabricated live events) - this is deliberately the one place on the
 * page that uses the dark Graphite surface, as a one-off editorial device,
 * not a theme change.
 */
export function HeroDiagram() {
  const reduceMotion = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setI((n) => (n + 1) % SERVICE_CODES.length), 2600);
    return () => clearInterval(id);
  }, [reduceMotion]);

  const code = SERVICE_CODES[i];
  const rule = ALLOCATION_RULES[code];
  const mandatoryLabel = rule.mandatory.map((p) => `P${providerNumber(p)}`).join(" + ");
  const rotationLabel = `${rule.poolPicks} of ${rule.pool.length} rotating`;

  return (
    <div className="relative w-full max-w-sm rounded-2xl bg-graphite p-7 shadow-[0_32px_64px_-24px_rgba(32,39,43,0.5)]">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-widest text-graphite-foreground/40">
          Engine status
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" />
          <span className="font-mono text-[10px] uppercase tracking-wide text-graphite-foreground/50">online</span>
        </span>
      </div>

      <div className="mt-7 min-h-[92px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={code}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35 }}
          >
            <p className="font-mono text-[11px] uppercase tracking-wide text-graphite-foreground/40">
              {SERVICE_LABELS[code]}
            </p>
            <p className="mt-2 font-display text-2xl font-semibold text-graphite-foreground">
              {mandatoryLabel} <span className="text-graphite-foreground/35 text-lg font-normal">fixed</span>
            </p>
            <p className="mt-1.5 font-mono text-[13px] text-accent">+ {rotationLabel}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-6 flex items-center gap-1.5">
        {SERVICE_CODES.map((c, idx) => (
          <span
            key={c}
            className={`h-[3px] flex-1 rounded-full transition-colors duration-500 ${
              idx === i ? "bg-accent" : "bg-graphite-foreground/15"
            }`}
          />
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-graphite-foreground/10 pt-5 font-mono text-[11px] text-graphite-foreground/45">
        <span>3 services</span>
        <span>8 providers</span>
        <span className="text-lime">0 overruns</span>
      </div>
    </div>
  );
}
