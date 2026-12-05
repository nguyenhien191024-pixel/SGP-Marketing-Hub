import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-surface-2 text-muted-foreground ring-1 ring-inset ring-border",
        muted: "bg-surface-2 text-muted-foreground",
        success: "bg-success-soft text-success",
        warning: "bg-warning-soft text-warning",
        danger: "bg-danger-soft text-danger",
        info: "bg-info-soft text-info",
        brand: "bg-primary/10 text-primary dark:bg-primary/25 dark:text-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color }}
    />
  );
}

/** Badge coloured with an arbitrary hex (status / pillar colours from the database). */
export function HexBadge({ color, children, className }: { color: string; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ring-1 ring-inset",
        className,
      )}
      style={{
        color: `color-mix(in oklab, ${color} 80%, var(--foreground))`,
        backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)`,
        // @ts-expect-error CSS custom property for ring colour
        "--tw-ring-color": `color-mix(in oklab, ${color} 30%, transparent)`,
      }}
    >
      <ColorDot color={color} />
      {children}
    </span>
  );
}
