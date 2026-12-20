import * as React from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChartSpline,
  Coffee,
  Layers,
  PiggyBank,
  Plus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from "lucide-react";

import { CashflowBars, Sparkline, SpendingDonut } from "@/components/charts";
import { ChangePill } from "@/components/ChangePill";
import { PresetGlyph } from "@/components/PresetGlyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { categoryColor, getAccent, iconForCategory } from "@/lib/constants";
import {
  formatDayHeading,
  greetingForHour,
  lastMonthKeys,
  monthLabel,
  startOfMonthISO,
  todayISO,
} from "@/lib/date";
import { formatMoney, formatPercent } from "@/lib/money";
import { goalsSummary } from "@/lib/goals";
import type { PageId } from "@/lib/navigation";
import {
  balanceHistory,
  buildInsights,
  categoryBreakdown,
  monthSeries,
  monthSummary,
  totalsOf,
  type Insight,
} from "@/lib/stats";
import type { Snapshot, Transaction, TransactionInput } from "@/lib/types";
import { cn } from "@/lib/utils";

interface OverviewPageProps {
  snapshot: Snapshot;
  onAdd: (prefill?: Partial<TransactionInput>) => void;
  onEditTransaction: (transaction: Transaction) => void;
  onNavigate: (page: PageId) => void;
}

const INSIGHT_ICONS = {
  category: Layers,
  coffee: Coffee,
  savings: PiggyBank,
  budget: Target,
} as const;

function insightToneClasses(tone: Insight["tone"]): string {
  if (tone === "good") return "bg-sea-soft text-sea-ink";
  if (tone === "watch") return "bg-berry text-white";
  return "bg-mist text-ink";
}

export function OverviewPage({ snapshot, onAdd, onEditTransaction, onNavigate }: OverviewPageProps) {
  const { transactions, presets, goals, settings, isDemo } = snapshot;
  const now = React.useMemo(() => new Date(), []);
  const today = todayISO(now);
  const currency = settings.currency;

  const summary = monthSummary(transactions, settings, now);
  const allTime = totalsOf(transactions);
  const history = balanceHistory(transactions, 6, now);
  const cashflow = monthSeries(transactions, lastMonthKeys(6, now));
  const categories = categoryBreakdown(transactions, "expense", startOfMonthISO(today), today);
  const insights = buildInsights(snapshot, now);
  const goalsView = goalsSummary(goals, transactions, now);
  const recent = transactions.slice(0, 6);
  const presetMap = new Map(presets.map((preset) => [preset.id, preset]));

  const donutData = (() => {
    if (categories.length <= 5) {
      return categories.map((item, index) => ({
        label: item.category,
        value: item.total,
        color: categoryColor(item.category, index),
      }));
    }
    const top = categories.slice(0, 4).map((item, index) => ({
      label: item.category,
      value: item.total,
      color: categoryColor(item.category, index),
    }));
    const rest = categories.slice(4);
    const restTotal = rest.reduce((sum, item) => sum + item.total, 0);
    return [...top, { label: `Other (${rest.length})`, value: restTotal, color: "#9a9a9a" }];
  })();

  const avgMonthlyNet = Math.round(cashflow.reduce((sum, point) => sum + point.net, 0) / Math.max(1, cashflow.length));
  const firstName = settings.displayName.trim().split(/\s+/)[0] || "there";
  const greeting = greetingForHour(now.getHours());
  const paceOver = summary.budgetCents > 0 && summary.projectedSpend > summary.budgetCents;
  const deltaPositive = summary.net >= 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-[12px] tracking-[0.01em] text-berry">
            {greeting}, {firstName}
          </p>
          <h2 className="font-display mt-1 text-[24px] leading-[1.1] tracking-[-0.025em] sm:text-[29px]">
            Here&apos;s how {summary.monthName} is shaping up.
          </h2>
        </div>
        {isDemo && (
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="font-display inline-flex items-center gap-2 rounded-md border border-line bg-white px-2.5 py-1 text-[11px] text-smoke transition-colors hover:border-ink/30 hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/25 focus-visible:outline-none"
            title="Sample data is loaded. Manage it in Settings."
          >
            <span className="size-2 rounded-sm bg-sun" />
            Sample ledger · manage in Settings
          </button>
        )}
      </div>

      {/* Hero row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="relative overflow-hidden rounded-lg bg-ink p-4 text-white sm:p-5 lg:col-span-7">
          <div className="relative">
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-[12px] text-white/55">Total balance</span>
              <span className="font-display inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] text-white/65">
                <WalletCards className="size-3.5 text-sun" />
                {transactions.length} entries on record
              </span>
            </div>

            <div className="font-display mt-2.5 text-[38px] leading-none tracking-[-0.04em] tabular-nums sm:text-[48px] xl:text-[54px]">
              {formatMoney(allTime.net, currency)}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <span
                className={cn(
                  "font-display inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px]",
                  deltaPositive ? "bg-sun text-ink" : "bg-berry text-white",
                )}
              >
                {deltaPositive ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                {formatMoney(summary.net, currency, { showPlus: true, decimals: 0 })} in {summary.monthName}
              </span>
              <span className="text-xs text-white/45">
                {summary.income > 0 ? `${formatPercent(summary.savingsRate, 0)} of profit kept` : "No profit logged yet this month"}
              </span>
            </div>

            <div className="mt-4 h-[82px] w-full sm:h-[94px]">
              <Sparkline values={history.map((point) => point.balance)} />
            </div>
            <div className="mt-1 flex justify-between px-0.5 font-mono text-[10px] text-white/40">
              {history.map((point) => (
                <span key={point.key}>{point.label}</span>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-3">
              <div>
                <div className="font-display flex items-center gap-1.5 text-[11px] text-white/45">
                  <ArrowDownLeft className="size-3.5 text-sun" />
                  Profit, all time
                </div>
                <div className="mt-1 font-mono text-[14px] text-white">{formatMoney(allTime.income, currency)}</div>
              </div>
              <div className="border-l border-white/10 pl-4">
                <div className="font-display flex items-center gap-1.5 text-[11px] text-white/45">
                  <ArrowUpRight className="size-3.5 text-sea" />
                  Spent, all time
                </div>
                <div className="mt-1 font-mono text-[14px] text-white">{formatMoney(allTime.expense, currency)}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Month pulse */}
        <Card className="flex flex-col lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>{summary.monthName} pulse</CardTitle>
              <CardDescription>
                Month to date · day {summary.daysElapsed} of {summary.daysInMonth}
              </CardDescription>
            </div>
            {summary.budgetCents > 0 ? (
              <span
                className={cn(
                  "font-display inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px]",
                  paceOver ? "bg-berry-soft text-berry-ink" : "bg-sea-soft text-sea-ink",
                )}
              >
                <span className={cn("size-1.5 rounded-sm", paceOver ? "bg-berry" : "bg-sea")} />
                {paceOver ? "Over pace" : "On track"}
              </span>
            ) : (
              <Badge variant="outline">No budget</Badge>
            )}
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-sea-soft text-sea-ink">
                  <ArrowDownLeft className="size-4" strokeWidth={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[13px]">Profit</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-smoke">
                    <span>{monthLabel(summary.monthKey)} so far</span>
                    <ChangePill value={summary.incomeChange} />
                  </div>
                </div>
                <div className="font-mono text-[14px] tabular-nums">{formatMoney(summary.income, currency)}</div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-berry-soft text-berry-ink">
                  <ArrowUpRight className="size-4" strokeWidth={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[13px]">Spent</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-smoke">
                    <span>{monthLabel(summary.monthKey)} so far</span>
                    <ChangePill value={summary.expenseChange} invert />
                  </div>
                </div>
                <div className="font-mono text-[14px] tabular-nums">{formatMoney(summary.expense, currency)}</div>
              </div>
            </div>

            <div className="my-3 border-t border-line" />

            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="font-display text-[13px]">Net saved</div>
                <div className="mt-0.5 text-xs text-smoke">Savings rate {formatPercent(summary.savingsRate, 0)}</div>
              </div>
              <div
                className={cn(
                  "font-display text-[24px] leading-none tracking-[-0.025em] tabular-nums",
                  summary.net >= 0 ? "text-sea-ink" : "text-berry",
                )}
              >
                {formatMoney(summary.net, currency, { showPlus: true })}
              </div>
            </div>

            <div className="mt-auto pt-4">
              {summary.budgetCents > 0 ? (
                <div className="rounded-md bg-mist p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display text-smoke">Budget pace</span>
                    <span className="font-mono text-ink">{Math.round(summary.budgetPct)}% used</span>
                  </div>
                  <Progress
                    value={summary.budgetPct}
                    className="mt-2 h-2 rounded-sm bg-[#e6e6e6]"
                    indicatorClassName={summary.overBudget || paceOver ? "bg-berry" : "bg-sea"}
                  />
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-smoke">
                    <span>
                      Projected{" "}
                      <span className="font-mono text-ink">{formatMoney(summary.projectedSpend, currency, { decimals: 0 })}</span>
                    </span>
                    <span>
                      Budget <span className="font-mono text-ink">{formatMoney(summary.budgetCents, currency, { decimals: 0 })}</span>
                    </span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate("settings")}
                  className="font-display flex w-full items-center justify-between rounded-md bg-mist px-3 py-2.5 text-left text-xs text-smoke transition-colors hover:bg-[#eaeaea] hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/25 focus-visible:outline-none"
                >
                  Set a monthly budget to track your pace
                  <ArrowRight className="size-3.5" />
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle>Cash flow</CardTitle>
              <CardDescription>Profit and spending over the last 6 months</CardDescription>
            </div>
            <div className="font-display flex items-center gap-3 text-[11px] text-smoke">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-sea" />
                Profit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-berry" />
                Spend
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <CashflowBars data={cashflow} currency={currency} />
            <div className="mt-3 grid grid-cols-2 gap-4 border-t border-line pt-3">
              <div>
                <div className="font-display text-[11px] text-smoke">6-month net</div>
                <div className="mt-1 font-mono text-[13px]">
                  {formatMoney(cashflow.reduce((sum, point) => sum + point.net, 0), currency, { showPlus: true, decimals: 0 })}
                </div>
              </div>
              <div className="border-l border-line pl-4">
                <div className="font-display text-[11px] text-smoke">Average net per month</div>
                <div className="mt-1 font-mono text-[13px]">
                  {formatMoney(avgMonthlyNet, currency, { showPlus: true, decimals: 0 })}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Where it went</CardTitle>
              <CardDescription>{summary.monthName} spending by category</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {donutData.length > 0 ? (
              <>
                <div className="py-0.5">
                  <SpendingDonut data={donutData} total={summary.expense} currency={currency} />
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  {donutData.map((item) => (
                    <div key={item.label} className="flex items-center gap-2 text-xs">
                      <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />
                      <span className="min-w-0 flex-1 truncate text-ink">{item.label}</span>
                      <span className="font-mono text-[11px] text-smoke">
                        {Math.round((item.value / Math.max(1, summary.expense)) * 100)}%
                      </span>
                      <span className="w-[62px] text-right font-mono text-[11px]">
                        {formatMoney(item.value, currency, { decimals: 0 })}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex h-[250px] flex-col items-center justify-center text-center">
                <div className="flex size-10 items-center justify-center rounded-md bg-sea-soft text-sea-ink">
                  <Layers className="size-5" />
                </div>
                <p className="font-display mt-3 text-sm">No spending yet this month</p>
                <p className="mt-1 max-w-[210px] text-xs leading-relaxed text-smoke">
                  Add a spend and your category mix will appear here.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Goals strip */}
      {goalsView.goals.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="font-display text-[19px] leading-tight tracking-[-0.015em]">Goals funded from profit</h3>
              <p className="mt-0.5 text-[13px] text-smoke">
                <span className="font-mono text-ink">{goalsView.totalSharePct}%</span> of profit earmarked ·{" "}
                <span className="font-mono text-ink">{formatMoney(goalsView.totalAllocatedFromProfitCents, currency, { decimals: 0 })}</span> set aside so far
              </p>
            </div>
            <Button variant="ghost" size="sm" className="-mr-2 text-smoke" onClick={() => onNavigate("goals")}>
              View goals
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {goalsView.goals.map((item) => {
              const accent = getAccent(item.goal.accent);
              return (
                <button
                  key={item.goal.id}
                  type="button"
                  onClick={() => onNavigate("goals")}
                  className="flex flex-col rounded-lg border border-line bg-card p-3.5 text-left shadow-card transition-colors outline-none hover:border-ink/35 focus-visible:ring-[3px] focus-visible:ring-ring/25"
                >
                  <div className="flex items-center gap-2.5">
                    <PresetGlyph icon={item.goal.icon} accent={item.goal.accent} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-[14px] leading-tight">{item.goal.name}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-smoke">
                        {item.goal.profitSharePct}% of profit · {formatMoney(item.allocatedFromProfitCents, currency, { decimals: 0 })} allocated
                      </div>
                    </div>
                    <span className="font-mono text-[12px] text-ink">{Math.round(Math.min(100, item.progressPct))}%</span>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-sm bg-[#ececec]">
                    <div
                      className="h-full rounded-sm transition-[width] duration-500"
                      style={{ width: `${Math.min(100, Math.max(2, item.progressPct))}%`, backgroundColor: accent.solid }}
                    />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[12px]">{formatMoney(item.currentCents, currency, { decimals: 0 })}</span>
                    <span className="font-mono text-[11px] text-smoke">of {formatMoney(item.goal.targetCents, currency, { decimals: 0 })}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Activity + insights */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>The latest entries in your ledger</CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="-mr-2 text-smoke" onClick={() => onNavigate("transactions")}>
              View all
              <ArrowRight className="size-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="px-2 pb-2 sm:px-2">
            {recent.length > 0 ? (
              <div className="flex flex-col">
                {recent.map((transaction) => {
                  const preset = transaction.presetId ? presetMap.get(transaction.presetId) : undefined;
                  const title = preset?.name ?? (transaction.note || transaction.category);
                  const subtitle = preset
                    ? [transaction.category, transaction.note].filter(Boolean).join(" · ")
                    : transaction.note
                      ? transaction.category
                      : "No note";
                  return (
                    <button
                      key={transaction.id}
                      type="button"
                      onClick={() => onEditTransaction(transaction)}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors outline-none hover:bg-mist focus-visible:bg-mist focus-visible:ring-[3px] focus-visible:ring-ring/25"
                    >
                      <PresetGlyph
                        icon={preset?.icon ?? iconForCategory(transaction.category)}
                        accent={preset?.accent ?? "moss"}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-display truncate text-[13px]">{title}</div>
                        <div className="mt-0.5 truncate text-xs text-smoke">{subtitle}</div>
                      </div>
                      <div className="hidden shrink-0 text-right sm:block">
                        <div className={cn("font-mono text-[13px]", transaction.kind === "income" ? "text-sea-ink" : "text-ink")}>
                          {formatMoney(
                            transaction.kind === "income" ? transaction.amountCents : -transaction.amountCents,
                            currency,
                            { showPlus: true },
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-smoke">{formatDayHeading(transaction.occurredOn, today)}</div>
                      </div>
                      <div className="shrink-0 text-right sm:hidden">
                        <div className={cn("font-mono text-[12px]", transaction.kind === "income" ? "text-sea-ink" : "text-ink")}>
                          {formatMoney(
                            transaction.kind === "income" ? transaction.amountCents : -transaction.amountCents,
                            currency,
                            { showPlus: true, decimals: 0 },
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-smoke">{formatDayHeading(transaction.occurredOn, today)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                compact
                icon={WalletCards}
                title="Your ledger is ready"
                description="Add your first spend or profit and it will show up here, with notes and presets attached."
                action={
                  <Button size="sm" onClick={() => onAdd()}>
                    <Plus className="size-4" />
                    Add your first entry
                  </Button>
                }
                className="mx-2 border-0 bg-mist"
              />
            )}
          </CardContent>
        </Card>

        <section className="flex flex-col rounded-lg bg-sun p-4 text-ink sm:p-5 xl:col-span-5">
          <div className="flex items-start gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-ink text-sun">
              <Sparkles className="size-4" />
            </span>
            <div>
              <h3 className="font-display text-[18px] leading-tight tracking-[-0.01em]">Smart reads</h3>
              <p className="mt-0.5 text-[13px] text-ink/70">A few patterns worth noticing this month</p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {insights.map((insight) => {
              const Icon = INSIGHT_ICONS[insight.icon];
              return (
                <div key={insight.id} className="flex items-start gap-2.5 rounded-md border border-black/10 bg-white p-3">
                  <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", insightToneClasses(insight.tone))}>
                    <Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-display text-[13px] leading-snug">{insight.title}</div>
                    <p className="mt-0.5 text-[13px] leading-snug text-ink/70">{insight.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("forecast")}
            className="font-display mt-3 flex w-full items-center justify-between gap-3 rounded-md bg-ink px-3.5 py-2.5 text-left text-[13px] text-white transition-colors outline-none hover:bg-ink-soft focus-visible:ring-[3px] focus-visible:ring-black/30"
          >
            <span className="flex items-center gap-2">
              <ChartSpline className="size-4 text-sun" />
              See where this pace leads
            </span>
            <ArrowRight className="size-4 text-white/55" />
          </button>
        </section>
      </div>
    </div>
  );
}
