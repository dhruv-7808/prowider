import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
  A status tag, not a colored pill: a small dot carries the color, the text
  stays ink/muted. Reads as a data label on an operations panel rather than
  a decorative sticker.
*/
const dotVariants = cva("inline-block h-1.5 w-1.5 rounded-full shrink-0", {
  variants: {
    variant: {
      neutral: "bg-muted",
      success: "bg-success",
      warning: "bg-warning",
      danger: "bg-danger",
      info: "bg-info",
      accent: "bg-accent",
    },
  },
  defaultVariants: { variant: "neutral" },
});

export function Badge({
  className,
  variant,
  dot = true,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof dotVariants> & { dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink/80",
        className,
      )}
      {...props}
    >
      {dot && <span className={dotVariants({ variant })} />}
      {children}
    </span>
  );
}
