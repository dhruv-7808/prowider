import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  size = "md",
  tabular,
  padding = "md",
}: {
  label: string;
  value: string;
  size?: "md" | "lg";
  tabular?: boolean;
  padding?: "sm" | "md";
}) {
  return (
    <div className={cn("bg-surface", padding === "sm" ? "p-5" : "p-6")}>
      <p className="font-mono text-[11px] uppercase tracking-wide text-muted">{label}</p>
      <p
        className={cn(
          "font-display font-semibold text-ink",
          size === "lg" ? "mt-2 text-3xl" : "mt-1.5 text-2xl",
          tabular && "font-tabular",
        )}
      >
        {value}
      </p>
    </div>
  );
}
