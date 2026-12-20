import { cn } from "@/lib/utils";

interface BrandProps {
  className?: string;
  compact?: boolean;
  tone?: "light" | "dark";
}

/** The Acre mark: three ascending bars on a flat yellow tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9 shrink-0", className)} aria-hidden="true">
      <rect width="40" height="40" rx="6" fill="#f1d302" />
      <path
        d="M12.5 28V22.5M20 28V16.5M27.5 28V11.5"
        stroke="#000000"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Brand({ className, compact = false, tone = "light" }: BrandProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      {!compact && (
        <div className="leading-none">
          <div
            className={cn(
              "font-display text-[25px] leading-none tracking-[-0.035em]",
              tone === "light" ? "text-white" : "text-ink",
            )}
          >
            acre
          </div>
          <div
            className={cn(
              "mt-1.5 text-[11px] font-medium tracking-[0.02em]",
              tone === "light" ? "text-white/45" : "text-smoke",
            )}
          >
            personal ledger
          </div>
        </div>
      )}
    </div>
  );
}
