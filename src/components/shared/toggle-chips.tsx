"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function ToggleChips({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
              on ? "border-primary bg-primary/10 text-primary dark:text-foreground" : "border-input text-muted-foreground hover:bg-surface-2",
            )}
          >
            {on ? <Check className="size-3" /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
