import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  title?: string;
  count?: number;
}

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  size?: "sm" | "default";
}

/** Accessible single-select segmented control built like shadcn Tabs. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  size = "default",
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("inline-flex w-fit items-center rounded-md bg-mist p-1", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            title={option.title}
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              "font-display inline-flex items-center justify-center gap-1.5 rounded-sm whitespace-nowrap transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              active
                ? "bg-ink text-white"
                : "text-smoke hover:text-ink",
            )}
          >
            {option.label}
            {typeof option.count === "number" && (
              <span className="font-mono text-[10px] text-muted-foreground">{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
