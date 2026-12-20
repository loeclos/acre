import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "font-display inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-md px-2 py-0.5 text-[11px] leading-5 whitespace-nowrap transition-colors [&_svg]:pointer-events-none [&_svg]:size-3",
  {
    variants: {
      variant: {
        neutral: "bg-muted text-smoke",
        outline: "border border-border bg-transparent text-smoke",
        income: "bg-sea-soft text-sea-ink",
        expense: "bg-berry-soft text-berry-ink",
        citron: "bg-sun text-ink",
        dark: "bg-ink text-white",
        soft: "bg-card text-foreground shadow-[inset_0_0_0_1px_var(--color-border)]",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
