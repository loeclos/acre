import * as React from "react";
import { CalendarDays, MoreHorizontal, Pencil, Plus, Target, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";

import { PresetGlyph } from "@/components/PresetGlyph";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { getAccent } from "@/lib/constants";
import { formatDateMedium } from "@/lib/date";
import { formatMonths, goalsSummary, type GoalProgress } from "@/lib/goals";
import { formatMoney, formatPercent } from "@/lib/money";
import { useApp } from "@/lib/store";
import type { Goal, Snapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface GoalsPageProps {
  snapshot: Snapshot;
  onAddGoal: () => void;
  onEditGoal: (goal: Goal) => void;
}

function shareText(pct: number): string {
  return formatPercent(pct, pct % 1 === 0 ? 0 : 1);
}

function statusFor(item: GoalProgress): { label: string; className: string } {
  if (item.funded) return { label: "Funded", className: "bg-sun text-ink" };
  if (item.onTrack === true) return { label: "On track", className: "bg-sea-soft text-sea-ink" };
  if (item.onTrack === false) return { label: "Behind", className: "bg-berry-soft text-berry-ink" };
  return { label: "No deadline", className: "bg-mist text-smoke" };
}

export function GoalsPage({ snapshot, onAddGoal, onEditGoal }: GoalsPageProps) {
  const { deleteGoal } = useApp();
  const { goals, transactions, settings } = snapshot;
  const currency = settings.currency;
  const now = React.useMemo(() => new Date(), []);
  const view = React.useMemo(() => goalsSummary(goals, transactions, now), [goals, transactions, now]);
  const [deleteTarget, setDeleteTarget] = React.useState<Goal | null>(null);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await deleteGoal(target.id);
      toast.success("Goal deleted", {
        description: `${target.name} was removed. Your profit is no longer earmarked for it.`,
      });
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The goal could not be deleted.");
    }
  };

  const barBase = Math.max(100, view.totalSharePct);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">Turn profit into something real.</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-smoke">
            Give each goal a share of your profit. Every time you log profit, Acre calculates how much is earmarked for it and how close you are to the target.
          </p>
        </div>
        <Button onClick={onAddGoal} className="rounded-md">
          <Plus className="size-4" />
          New goal
        </Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Create a goal like “Buy a car” or “Emergency fund”, pick the share of profit that funds it, and Acre will track the sum as your profit grows."
          action={
            <Button onClick={onAddGoal}>
              <Plus className="size-4" />
              Create your first goal
            </Button>
          }
        />
      ) : (
        <>
          {/* Allocation summary */}
          <section className="rounded-lg border border-line bg-card p-4 shadow-card sm:p-5">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
              <div className="flex flex-col">
                <div className="font-display text-[11px] text-smoke">Allocated from profit</div>
                <div className="font-display mt-1.5 text-[34px] leading-none tracking-[-0.035em] tabular-nums sm:text-[38px]">
                  {formatMoney(view.totalAllocatedFromProfitCents, currency, { decimals: 0 })}
                </div>
                <p className="mt-2.5 max-w-xl text-[13px] leading-relaxed text-smoke">
                  <span className="font-mono text-ink">{shareText(view.totalSharePct)}</span> of your{" "}
                  <span className="font-mono text-ink">{formatMoney(view.totalProfitCents, currency, { decimals: 0 })}</span> all-time profit is earmarked across{" "}
                  {view.goals.length} {view.goals.length === 1 ? "goal" : "goals"}.
                  {view.overAllocated && (
                    <span className="mt-1 block text-berry">
                      Goals currently ask for more than 100% of profit. Lower a share or edit a goal so the plan adds up.
                    </span>
                  )}
                </p>

                {/* Earmark bar: flat palette segments, no gradients */}
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-sm bg-[#e9e9e9]">
                  {view.goals.map((item) => {
                    const width = (Math.min(100, Math.max(0, item.goal.profitSharePct)) / barBase) * 100;
                    if (width <= 0) return null;
                    return (
                      <div
                        key={item.goal.id}
                        className="h-full border-r border-white/60 last:border-r-0"
                        style={{ width: `${width}%`, backgroundColor: getAccent(item.goal.accent).solid }}
                        title={`${item.goal.name}: ${shareText(item.goal.profitSharePct)} of profit`}
                      />
                    );
                  })}
                  {view.unallocatedPct > 0 && (
                    <div
                      className="h-full bg-[#e9e9e9]"
                      style={{ width: `${(view.unallocatedPct / barBase) * 100}%` }}
                      title={`Unallocated: ${shareText(view.unallocatedPct)} of profit`}
                    />
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                  {view.goals.map((item) => (
                    <span key={item.goal.id} className="inline-flex items-center gap-1.5 text-xs text-smoke">
                      <span className="size-2.5 rounded-sm" style={{ backgroundColor: getAccent(item.goal.accent).solid }} />
                      <span className="text-ink">{item.goal.name}</span>
                      <span className="font-mono">{shareText(item.goal.profitSharePct)}</span>
                    </span>
                  ))}
                  {view.unallocatedPct > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-smoke">
                      <span className="size-2.5 rounded-sm bg-[#e0e0e0]" />
                      <span>Unallocated</span>
                      <span className="font-mono">{shareText(view.unallocatedPct)}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: "Total target", value: view.totalTargetCents },
                  { label: "Tracked so far", value: view.totalCurrentCents },
                  { label: "Already saved", value: view.totalSavedCents },
                  { label: "Still to go", value: view.totalRemainingCents },
                ].map((item) => (
                  <div key={item.label} className="rounded-md bg-mist px-3 py-2.5">
                    <div className="font-display text-[11px] text-smoke">{item.label}</div>
                    <div className="mt-1 font-mono text-[15px] tabular-nums">{formatMoney(item.value, currency, { decimals: 0 })}</div>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-smoke">
              Allocated from profit = all-time profit × each goal&apos;s share. Monthly pace uses your average monthly profit over the last three complete months. “Already saved” is money you put aside before Acre.
            </p>
          </section>

          {/* Goal cards */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {view.goals.map((item) => {
              const accent = getAccent(item.goal.accent);
              const status = statusFor(item);
              const progressWidth = Math.min(100, Math.max(2, item.progressPct));
              return (
                <article key={item.goal.id} className="flex flex-col rounded-lg border border-line bg-card p-4 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PresetGlyph icon={item.goal.icon} accent={item.goal.accent} size="lg" />
                      <div className="min-w-0">
                        <h3 className="font-display truncate text-[18px] leading-tight tracking-[-0.01em]">{item.goal.name}</h3>
                        <p className="mt-1 text-xs text-smoke">
                          {formatMoney(item.goal.targetCents, currency, { decimals: 0 })} target
                          {item.goal.targetDate ? ` · by ${formatDateMedium(item.goal.targetDate)}` : " · no deadline"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className={cn("font-display rounded-md px-2 py-1 text-[11px]", status.className)}>{status.label}</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="-mr-1 text-smoke data-[state=open]:bg-mist"
                            aria-label={`Actions for ${item.goal.name}`}
                          >
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onSelect={() => onEditGoal(item.goal)}>
                            <Pencil className="size-4" />
                            Edit goal
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(item.goal)}>
                            <Trash2 className="size-4" />
                            Delete goal
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between gap-3">
                    <div>
                      <span className="font-display text-[25px] leading-none tracking-[-0.025em] tabular-nums">
                        {formatMoney(item.currentCents, currency, { decimals: 0 })}
                      </span>
                      <span className="ml-1.5 text-[13px] text-smoke">
                        of {formatMoney(item.goal.targetCents, currency, { decimals: 0 })}
                      </span>
                    </div>
                    <span className="font-mono text-[13px]">{Math.round(item.progressPct)}%</span>
                  </div>

                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-sm bg-[#ececec]">
                    <div
                      className="h-full rounded-sm transition-[width] duration-500"
                      style={{ width: `${progressWidth}%`, backgroundColor: accent.solid }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-smoke">
                    <span>
                      {item.funded ? (
                        <span className="text-ink">Target reached{item.currentCents > item.goal.targetCents ? ` · ${formatMoney(item.currentCents - item.goal.targetCents, currency, { decimals: 0 })} over` : ""}</span>
                      ) : (
                        <>
                          <span className="font-mono text-ink">{formatMoney(item.remainingCents, currency, { decimals: 0 })}</span> still to go
                        </>
                      )}
                    </span>
                    <span>{formatMonths(item.monthsToGoal)} at current pace</span>
                  </div>

                  {/* Profit calculation */}
                  <div className="mt-3.5 flex flex-col gap-1.5 rounded-md bg-mist p-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-smoke">
                        From profit <span className="font-mono text-ink">{shareText(item.goal.profitSharePct)}</span> ×{" "}
                        <span className="font-mono text-ink">{formatMoney(view.totalProfitCents, currency, { decimals: 0 })}</span>
                      </span>
                      <span className="shrink-0 font-mono text-ink">{formatMoney(item.allocatedFromProfitCents, currency)}</span>
                    </div>
                    {item.goal.savedCents > 0 && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-smoke">Already saved</span>
                        <span className="shrink-0 font-mono text-ink">{formatMoney(item.goal.savedCents, currency)}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 grid grid-cols-2 gap-3 border-t border-line pt-3">
                    <div>
                      <div className="font-display flex items-center gap-1.5 text-[11px] text-smoke">
                        <TrendingUp className="size-3.5 text-sea-ink" />
                        Monthly pace
                      </div>
                      <div className="mt-1 font-mono text-[13px]">
                        {formatMoney(item.monthlyContributionCents, currency, { decimals: 0 })}/mo
                      </div>
                      <div className="mt-0.5 text-[11px] text-smoke">
                        {shareText(item.goal.profitSharePct)} of {formatMoney(item.monthlyProfitAverageCents, currency, { decimals: 0 })} avg profit
                      </div>
                    </div>
                    <div className="border-l border-line pl-3">
                      <div className="font-display flex items-center gap-1.5 text-[11px] text-smoke">
                        <CalendarDays className="size-3.5 text-berry" />
                        {item.goal.targetDate ? "Needed to hit deadline" : "Estimated finish"}
                      </div>
                      {item.goal.targetDate ? (
                        <>
                          <div className="mt-1 font-mono text-[13px]">
                            {item.requiredMonthlyCents !== null ? `${formatMoney(item.requiredMonthlyCents, currency, { decimals: 0 })}/mo` : "—"}
                          </div>
                          <div className="mt-0.5 text-[11px] text-smoke">
                            {item.funded
                              ? "Already reached"
                              : item.onTrack
                                ? "Your profit share covers it"
                                : `${formatMoney(Math.max(0, (item.requiredMonthlyCents ?? 0) - item.monthlyContributionCents), currency, { decimals: 0 })}/mo short at this share`}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mt-1 font-mono text-[13px]">
                            {item.monthsToGoal === null ? "—" : formatMonths(item.monthsToGoal)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-smoke">
                            {item.monthsToGoal === null ? "Set a profit share to start tracking" : "At your current profit pace"}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-smoke">
                      {item.goal.profitSharePct > 0
                        ? `Earmarking ${shareText(item.goal.profitSharePct)} of every profit entry`
                        : "No profit share set yet"}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => onEditGoal(item.goal)}>
                      <Pencil className="size-3.5" />
                      Edit goal
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete this goal?"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be removed and its profit share released. Your transactions and profit stay exactly as they are.`
            : ""
        }
        confirmLabel="Delete goal"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  );
}
