import type { ReactNode } from "react";

export function Step({
  n,
  title,
  children,
  variant = "grid",
}: {
  n: string;
  title: string;
  children: ReactNode;
  variant?: "grid" | "rail";
}) {
  if (variant === "rail") {
    return (
      <div className="flex gap-3">
        <span className="mt-0.5 font-mono text-[11px] text-muted">{n}</span>
        <div>
          <p className="text-sm font-medium text-ink">{title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{children}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-line pt-5">
      <span className="font-mono text-xs text-muted">{n}</span>
      <h3 className="mt-2 font-display text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-2.5 text-[15px] leading-relaxed text-ink/75">{children}</p>
    </div>
  );
}
