"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/request-service", label: "Request a Service", shortLabel: "Request" },
  { href: "/dashboard", label: "Provider Dashboard", shortLabel: "Dashboard" },
  { href: "/test-tools", label: "Test Tools", shortLabel: "Test Tools" },
];

export function Nav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 bg-graphite shadow-[0_8px_28px_-16px_rgba(32,39,43,0.55)]">
      <div className="mx-auto flex h-[70px] max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex shrink-0 items-center gap-2.5">
          <Mark />
          <span className="flex flex-col leading-none">
            <span className="font-display text-base font-semibold text-graphite-foreground transition-colors group-hover:text-lime">
              Prowider
            </span>
            <span className="hidden font-mono text-[10px] uppercase tracking-wide text-graphite-foreground/45 sm:inline">
              lead distribution
            </span>
          </span>
        </Link>

        <nav className="flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-1">
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-4 sm:text-sm",
                  active ? "text-graphite-foreground" : "text-graphite-foreground/55 hover:text-graphite-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-full bg-accent"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <span className="relative z-10 whitespace-nowrap">
                  <span className="sm:hidden">{link.shortLabel}</span>
                  <span className="hidden sm:inline">{link.label}</span>
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

/** The wordmark's only "icon": one enquiry, fanned out to three providers - the actual product, not a generic glyph. */
function Mark() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" fill="none" className="shrink-0 rounded-[9px] bg-accent">
      <circle cx="8" cy="15" r="1.8" fill="white" />
      <path
        d="M9.4 14.2L19.6 7.6M9.7 15L19.6 15M9.4 15.8L19.6 22.4"
        stroke="white"
        strokeOpacity="0.6"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="21" cy="7.6" r="1.6" fill="var(--lime)" />
      <circle cx="21" cy="15" r="1.6" fill="white" fillOpacity="0.95" />
      <circle cx="21" cy="22.4" r="1.6" fill="white" fillOpacity="0.95" />
    </svg>
  );
}
