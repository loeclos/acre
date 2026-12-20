import { Plus, ShieldCheck, X } from "lucide-react";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { clampPercent, formatMoney } from "@/lib/money";
import { monthSummary } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { PRIMARY_NAV, SETTINGS_NAV, type PageId } from "@/lib/navigation";
import type { Snapshot } from "@/lib/types";

interface SidebarContentProps {
  snapshot: Snapshot;
  page: PageId;
  onNavigate: (page: PageId) => void;
  onAdd: () => void;
  onClose?: () => void;
  mobile?: boolean;
}

export function SidebarContent({ snapshot, page, onNavigate, onAdd, onClose, mobile = false }: SidebarContentProps) {
  const { settings, transactions, presets, goals } = snapshot;
  const summary = monthSummary(transactions, settings);
  const currency = settings.currency;
  const budgetPct = clampPercent(summary.budgetPct);
  const counts: Partial<Record<PageId, number>> = {
    transactions: summary.totalCount,
    presets: presets.length,
    goals: goals.length,
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto px-4 py-4">
      <div className="flex items-center justify-between px-1">
        <Brand />
        {mobile && onClose && (
          <SheetClose asChild>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-8 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-[3px] focus-visible:ring-sun/50 focus-visible:outline-none"
              aria-label="Close navigation"
            >
              <X className="size-4" />
            </button>
          </SheetClose>
        )}
      </div>

      <Button
        variant="accent"
        className="mt-5 h-10 w-full justify-between rounded-md px-3.5 text-[14px]"
        onClick={onAdd}
      >
        <span className="flex items-center gap-2">
          <Plus className="size-4" strokeWidth={2.4} />
          Add entry
        </span>
        <kbd className="rounded-sm bg-ink/10 px-1.5 py-0.5 font-mono text-[10px] text-ink/60">N</kbd>
      </Button>

      <nav className="mt-5 flex flex-col gap-0.5" aria-label="Main navigation">
        <p className="mb-1.5 px-3 text-[11px] text-white/40">Workspace</p>
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          const count = counts[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "font-display group relative flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-sun/50",
                active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/[0.06] hover:text-white",
              )}
            >
              {active && <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 bg-sun" />}
              <Icon
                className={cn("size-[17px] shrink-0 transition-colors", active ? "text-sun" : "text-white/40 group-hover:text-white/75")}
                strokeWidth={2}
              />
              <span className="flex-1">{item.label}</span>
              {typeof count === "number" && count > 0 && (
                <span className="rounded-sm bg-white/10 px-1.5 py-0.5 font-mono text-[10px] leading-4 text-white/60">{count}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="min-h-5 flex-1" />

      <div className="rounded-lg border border-white/15 bg-white/[0.04] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-[11px] text-white/55">Monthly budget</span>
          <span className="font-mono text-[10px] text-white/40">{summary.monthName}</span>
        </div>
        {summary.budgetCents > 0 ? (
          <>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="font-display text-[25px] leading-none tracking-[-0.03em] text-white tabular-nums">
                {formatMoney(Math.max(0, summary.budgetLeftCents), currency, { decimals: 0 })}
              </span>
              <span className="text-xs text-white/45">{summary.overBudget ? "over" : "left"}</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-sm bg-white/15">
              <div
                className={cn("h-full rounded-sm transition-[width] duration-500", summary.overBudget ? "bg-berry" : "bg-sun")}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-white/45">
              <span>{formatMoney(summary.expense, currency, { decimals: 0 })} spent</span>
              <span>{Math.round(summary.budgetPct)}%</span>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="mt-2 text-left text-xs leading-relaxed text-white/55 underline-offset-4 hover:text-white hover:underline"
          >
            Set a monthly budget in Settings to track your pace here.
          </button>
        )}
      </div>

      <div className="mt-3 border-t border-white/10 pt-2.5">
        <button
          type="button"
          onClick={() => onNavigate(SETTINGS_NAV.id)}
          aria-current={page === "settings" ? "page" : undefined}
          className={cn(
            "font-display flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-sun/50",
            page === "settings" ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/[0.06] hover:text-white",
          )}
        >
          <SETTINGS_NAV.icon className={cn("size-[17px]", page === "settings" ? "text-sun" : "text-white/40")} strokeWidth={2} />
          Settings
        </button>
        <div className="mt-1.5 flex items-center gap-2 px-3 text-[11px] text-white/35">
          <ShieldCheck className="size-3.5" />
          <span>Local-first · stored on this device</span>
        </div>
      </div>
    </div>
  );
}

interface SidebarProps {
  snapshot: Snapshot;
  page: PageId;
  onNavigate: (page: PageId) => void;
  onAdd: () => void;
}

export function Sidebar({ snapshot, page, onNavigate, onAdd }: SidebarProps) {
  return (
    <aside className="hidden h-dvh w-[264px] shrink-0 bg-ink text-white lg:block">
      <SidebarContent snapshot={snapshot} page={page} onNavigate={onNavigate} onAdd={onAdd} />
    </aside>
  );
}
