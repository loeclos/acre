import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface PercentInputProps extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

/** Decimal-friendly percentage input. Keeps raw text while typing and clamps the numeric value. */
function PercentInput({ value, onChange, min = 0, max = 100, className, ...props }: PercentInputProps) {
  const format = (next: number) => (Number.isFinite(next) && next !== 0 ? String(Math.round(next * 100) / 100) : "0");
  const [raw, setRaw] = React.useState(() => format(value));

  React.useEffect(() => {
    const parsed = Number.parseFloat(raw.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed !== value) {
      setRaw(format(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="relative">
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={raw}
        onChange={(event) => {
          const next = event.target.value;
          setRaw(next);
          if (next.trim() === "") {
            onChange(0);
            return;
          }
          const parsed = Number.parseFloat(next.replace(",", "."));
          if (Number.isFinite(parsed)) onChange(Math.min(max, Math.max(min, parsed)));
        }}
        onBlur={(event) => {
          setRaw(format(value));
          props.onBlur?.(event);
        }}
        className={cn("font-display pr-8 tabular-nums", className)}
      />
      <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">%</span>
    </div>
  );
}

export { PercentInput };
