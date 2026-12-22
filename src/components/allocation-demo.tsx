"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ALLOCATION_RULES,
  PROVIDER_CODES,
  SERVICE_CODES,
  SERVICE_LABELS,
  providerNumber,
  type ServiceCode,
} from "@/lib/rules";
import { cn } from "@/lib/utils";

type Phase = "idle" | "sending" | "mandatory" | "rotation" | "done";

interface Lit {
  mandatory: Set<string>;
  rotation: Set<string>;
}

const EMPTY_LIT: Lit = { mandatory: new Set(), rotation: new Set() };

/**
 * A live, faithful re-enactment of the real backend allocation rule (same
 * data from src/lib/rules.ts - this is not a mocked-up illustration). The
 * rotation cursor advances in this component exactly like the real one, so
 * running the same service twice visibly hands the pool slot to a different
 * provider the second time - the actual "fair rotation" guarantee, made
 * watchable.
 */
export function AllocationDemo() {
  const [service, setService] = useState<ServiceCode>("SERVICE_1");
  const [phase, setPhase] = useState<Phase>("idle");
  const [lit, setLit] = useState<Lit>(EMPTY_LIT);
  const [caption, setCaption] = useState("Pick a service and watch it route.");
  // Keyed off the real poolKey from lib/rules.ts, not re-typed here, so a
  // renamed or added pool can't silently desync from the backend's rule data.
  const cursors = useRef<Record<string, number>>(
    Object.fromEntries(SERVICE_CODES.map((s) => [ALLOCATION_RULES[s].poolKey, -1])),
  );
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const reduceMotion = useReducedMotion();

  function clearTimers() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }

  function run(nextService: ServiceCode) {
    clearTimers();
    const rule = ALLOCATION_RULES[nextService];
    setService(nextService);
    setPhase("sending");
    setLit(EMPTY_LIT);
    setCaption(`New ${SERVICE_LABELS[nextService]} enquiry received...`);

    const poolSize = rule.pool.length;
    let idx = cursors.current[rule.poolKey];
    const rotationPicks: string[] = [];
    for (let i = 0; i < rule.poolPicks; i++) {
      idx = (idx + 1) % poolSize;
      rotationPicks.push(rule.pool[idx]);
    }
    cursors.current[rule.poolKey] = idx;

    timers.current.push(
      setTimeout(() => {
        setPhase("mandatory");
        setLit({ mandatory: new Set(rule.mandatory), rotation: new Set() });
        setCaption(
          `${rule.mandatory.map((c) => `Provider ${providerNumber(c)}`).join(" & ")} - mandatory for every ${SERVICE_LABELS[nextService]} lead.`,
        );
      }, 500),
    );

    timers.current.push(
      setTimeout(() => {
        setPhase("rotation");
        setLit({ mandatory: new Set(rule.mandatory), rotation: new Set(rotationPicks) });
        setCaption(
          `${rotationPicks.map((c) => `Provider ${providerNumber(c)}`).join(", ")} - next in the fair rotation.`,
        );
      }, 1300),
    );

    timers.current.push(
      setTimeout(() => {
        setPhase("done");
        setCaption(`Routed to exactly 3 providers. Run it again - rotation moves on.`);
      }, 2000),
    );
  }

  const active = phase !== "idle";
  const rule = ALLOCATION_RULES[service];
  const eligible = useMemo(() => new Set([...rule.mandatory, ...rule.pool]), [rule]);
  const assignedCount = lit.mandatory.size + lit.rotation.size;
  const thinking = phase === "sending" || phase === "mandatory" || phase === "rotation";

  return (
    <div className="rounded-xl border border-line bg-surface p-6 shadow-[0_24px_54px_-36px_rgba(32,39,43,0.35)] sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {SERVICE_CODES.map((s) => (
            <button
              key={s}
              onClick={() => run(s)}
              className={cn(
                "rounded-[8px] px-3 py-1.5 font-mono text-xs transition-colors",
                service === s && active
                  ? "bg-accent text-accent-foreground"
                  : "border border-line text-muted hover:border-ink/30 hover:text-ink",
              )}
            >
              {SERVICE_LABELS[s]}
            </button>
          ))}
        </div>
        <button
          onClick={() => run(service)}
          className="font-mono text-xs text-muted underline decoration-line underline-offset-4 hover:text-ink hover:decoration-accent"
        >
          run again &#8635;
        </button>
      </div>

      <div className="mt-9 flex items-center gap-3 sm:gap-5">
        <div className="flex flex-col items-center gap-1.5">
          <MiniNode pulsing={phase === "sending"} reduceMotion={reduceMotion} />
          <span className="hidden font-mono text-[10px] text-muted sm:inline">Customer</span>
        </div>

        <Connector active={phase === "sending"} />

        <Engine thinking={thinking} assignedCount={assignedCount} reduceMotion={reduceMotion} />

        <Connector active={phase === "mandatory" || phase === "rotation"} />

        <div className="grid flex-1 grid-cols-4 gap-2 sm:gap-2.5">
          {PROVIDER_CODES.map((code) => {
            const num = providerNumber(code);
            const isMandatory = lit.mandatory.has(code);
            const isRotation = lit.rotation.has(code);
            const isEligible = eligible.has(code);
            return (
              <motion.div
                key={code}
                animate={
                  isMandatory
                    ? { scale: [1, 1.12, 1], y: [0, -2, 0] }
                    : isRotation
                      ? { scale: [1, 1.1, 1] }
                      : { scale: 1 }
                }
                transition={{ duration: 0.5, ease: "easeOut" }}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-[8px] border py-2.5 font-mono text-[11px] transition-[background-color,border-color,box-shadow,opacity] duration-300",
                  isMandatory
                    ? "border-accent bg-accent text-accent-foreground shadow-[0_0_0_3px_var(--accent-soft)]"
                    : isRotation
                      ? "border-accent bg-accent-soft text-accent shadow-[0_0_0_3px_var(--accent-soft)]"
                      : isEligible
                        ? "border-line bg-surface-sunken text-ink/70"
                        : "border-line/60 text-muted/50 opacity-60",
                )}
              >
                <span className="text-xs">P{num}</span>
                <AnimatePresence mode="wait">
                  {(isMandatory || isRotation) && (
                    <motion.span
                      initial={{ opacity: 0, y: -2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="text-[9px] uppercase tracking-wide"
                    >
                      {isMandatory ? "fixed" : "rotated"}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 h-5 border-t border-line pt-3">
        <AnimatePresence mode="wait">
          <motion.p
            key={caption}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="font-mono text-xs text-muted"
          >
            {caption}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

function MiniNode({ pulsing, reduceMotion }: { pulsing?: boolean; reduceMotion?: boolean | null }) {
  const animated = !reduceMotion && pulsing;
  return (
    <motion.div
      animate={animated ? { scale: [1, 1.1, 1] } : { scale: 1 }}
      transition={{ duration: 0.7, ease: "easeInOut" }}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line font-display text-xs text-muted"
    >
      C
    </motion.div>
  );
}

/** The engine is the visual focal point: larger than every other node, with a
 *  teal glow ring while deciding and a live, real (not fabricated) assigned-slot
 *  counter in Lime once it starts placing providers. */
function Engine({
  thinking,
  assignedCount,
  reduceMotion,
}: {
  thinking: boolean;
  assignedCount: number;
  reduceMotion?: boolean | null;
}) {
  const animated = !reduceMotion && thinking;
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <div className="relative h-16 w-16 sm:h-[72px] sm:w-[72px]">
        {animated && (
          <motion.span
            initial={{ opacity: 0.5, scale: 1 }}
            animate={{ opacity: 0, scale: 1.6 }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
            className="absolute inset-0 rounded-full bg-accent/40"
          />
        )}
        <motion.div
          animate={animated ? { scale: [1, 1.05, 1] } : { scale: 1 }}
          transition={{ duration: 1, repeat: animated ? Infinity : 0, ease: "easeInOut" }}
          className={cn(
            "relative flex h-full w-full items-center justify-center rounded-full border font-display text-base font-semibold transition-colors duration-500",
            thinking ? "border-accent bg-accent text-accent-foreground" : "border-graphite bg-graphite text-graphite-foreground",
          )}
        >
          P
          {assignedCount > 0 && (
            <motion.span
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-lime font-mono text-[11px] font-semibold text-lime-foreground"
            >
              {assignedCount}
            </motion.span>
          )}
        </motion.div>
      </div>
      <span className="font-mono text-[10px] text-muted">Engine</span>
    </div>
  );
}

function Connector({ active }: { active: boolean }) {
  return (
    <div className="relative hidden h-px w-6 shrink-0 bg-line sm:block sm:w-10">
      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ left: "0%", opacity: 0 }}
            animate={{ left: "100%", opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeInOut" }}
            className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
