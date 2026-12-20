import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { cn } from "@/lib/utils";

interface ChangePillProps {
  /** Percentage change, or null when there is no previous period / base to compare with. */
  value: number | null;
  /** Set true for spending, where an increase is not a good thing. */
  invert?: boolean;
  suffix?: string;
  emptyLabel?: string;
  className?: string;
}

export function ChangePill({ value, invert = false, suffix = "%", emptyLabel = "New", className }: ChangePillProps) {
  if (value === null || !Number.isFinite(value)) {
    return (
      <span
        className={cn(
          "font-display inline-flex items-center gap-1 rounded-md bg-mist px-1.5 py-0.5 text-[11px] leading-4 text-smoke",
          className,
        )}
      >
        {emptyLabel}
      </span>
    );
  }
  const rounded = Math.round(value);
  if (rounded === 0) {
    return (
      <span
        className={cn(
          "font-display inline-flex items-center gap-1 rounded-md bg-mist px-1.5 py-0.5 text-[11px] leading-4 text-smoke",
          className,
        )}
      >
        <Minus className="size-3" />
        0{suffix}
      </span>
    );
  }
  const up = rounded > 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "font-display inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] leading-4 tabular-nums",
        good ? "bg-sea-soft text-sea-ink" : "bg-berry-soft text-berry-ink",
        className,
      )}
    >
      <Icon className="size-3" strokeWidth={2.2} />
      {Math.abs(rounded)}
      {suffix}
    </span>
  );
}
