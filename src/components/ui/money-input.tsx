import * as React from "react";

import { centsToInput, currencySymbol, parseAmountToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

interface MoneyInputProps extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "prefix" | "size"> {
  value: number | null;
  onChange: (cents: number | null) => void;
  currency: string;
  size?: "default" | "lg" | "hero";
}

/**
 * A currency-aware text input that stores integer cents.
 * Keeps its own raw string while typing so partial values ("12.") never fight the cursor.
 */
function MoneyInput({ value, onChange, currency, size = "default", className, onBlur, ...props }: MoneyInputProps) {
  const [raw, setRaw] = React.useState(() => (value ? centsToInput(value) : ""));
  const symbol = currencySymbol(currency);

  React.useEffect(() => {
    const parsed = parseAmountToCents(raw);
    const normalized = parsed === null ? null : Math.max(0, parsed);
    const incoming = value === null || value === 0 ? null : value;
    if (incoming !== normalized) {
      setRaw(incoming === null ? "" : centsToInput(incoming));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    setRaw(next);
    const parsed = parseAmountToCents(next);
    onChange(parsed === null ? null : Math.max(0, parsed));
  };

  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    const parsed = parseAmountToCents(raw);
    if (parsed === null) {
      setRaw("");
      onChange(null);
    } else {
      const normalized = Math.max(0, parsed);
      onChange(normalized === 0 ? null : normalized);
      setRaw(normalized === 0 ? "" : centsToInput(normalized));
    }
    onBlur?.(event);
  };

  return (
    <div className={cn("relative", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-muted-foreground select-none",
          size === "lg" && "left-4 text-base",
          size === "hero" && "font-display left-4 text-2xl font-semibold text-foreground/45 sm:text-3xl",
        )}
      >
        {symbol}
      </span>
      <input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={raw}
        onChange={handleChange}
        onBlur={handleBlur}
        className={cn(
          "font-display flex w-full min-w-0 rounded-md border border-input bg-card text-sm text-foreground transition-[border-color,box-shadow] outline-none placeholder:text-smoke/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
          size === "default" && "h-10 pr-3 pl-8",
          size === "lg" && "h-12 rounded-md pr-3.5 pl-9 text-base",
          size === "hero" && "font-display h-16 rounded-lg pr-4 pl-11 text-3xl font-semibold tracking-[-0.03em] tabular-nums sm:h-[4.5rem] sm:pl-14 sm:text-4xl",
        )}
      />
    </div>
  );
}

export { MoneyInput };
