import * as React from "react";
import { ChartNoAxesCombined, Plus, ReceiptText } from "lucide-react";

import { FlowAreaChart } from "@/components/charts";
import { ChangePill } from "@/components/ChangePill";
import { PresetGlyph } from "@/components/PresetGlyph";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { categoryColor, iconForCategory, kindLabel } from "@/lib/constants";
import { formatDateShort } from "@/lib/date";
import { clampPercent, formatMoney, formatPercent } from "@/lib/money";
import {
  biggestExpenses,
  categoryBreakdown,
  itemStats,
  monthSeries,
  periodStats,
  rangeFor,
  weekdayStats,
  type InsightsRange,
} from "@/lib/stats";
import type { Snapshot, TransactionInput, TxKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface InsightsPageProps {
  snapshot: Snapshot;
  onAdd: (prefill?: Partial<TransactionInput>) => void;
}

const RANGE_OPTIONS: { value: InsightsRange; label: string; title: string }[] = [
  { value: "3m", label: "3M", title: "Last 3 months" },
  { value: "6m", label: "6M", title: "Last 6 months" },
  { value: "12m", label: "12M", title: "Last 12 months" },
  { value: "all", label: "All", title: "All time" },
];

const KIND_OPTIONS: { value: TxKind; label: string }[] = [
  { value: "expense", label: "Spend" },
  { value: "income", label: "Profit" },
];

const ITEM_MODE_OPTIONS = [
  { value: "presets" as const, label: "Presets" },
  { value: "categories" as const, label: "Categories" },
];

export function InsightsPage({ snapshot, onAdd }: InsightsPageProps) {
  const { transactions, presets, settings } = snapshot;
  const currency = settings.currency;
  const now = React.useMemo(() => new Date(), []);

  const [rangeKey, setRangeKey] = React.useState<InsightsRange>("6m");
  const [categoryKind, setCategoryKind] = React.useState<TxKind>("expense");
  const [itemKind, setItemKind] = React.useState<TxKind>("expense");
  const [itemMode, setItemMode] = React.useState<"presets" | "categories">("presets");

  const range = React.useMemo(() => rangeFor(rangeKey, transactions, now), [rangeKey, transactions, now]);
  const stats = React.useMemo(() => periodStats(transactions, range), [transactions, range]);
  const series = React.useMemo(() => monthSeries(transactions, range.months), [transactions, range.months]);
  const categories = React.useMemo(
    () => categoryBreakdown(transactions, categoryKind, range.start, range.end, range.prevStart, range.prevEnd),
    [transactions, categoryKind, range],
  );
  const items = React.useMemo(
    () => itemStats(transactions, presets, itemKind, range.start, range.end, range.prevStart, range.prevEnd, itemMode),
    [transactions, presets, itemKind, range, itemMode],
  );
  const weekdays = React.useMemo(() => weekdayStats(transactions, range.start, range.end), [transactions, range]);
  const largest = React.useMemo(
    () => biggestExpenses(transactions, presets, range.start, range.end, 5),
    [transactions, presets, range],
  );

  const bestMonth = React.useMemo(
    () => series.reduce((best, point) => (point.net > best.net ? point : best), series[0]),
    [series],
  );
  const weekdayMax = Math.max(1, ...weekdays.map((day) => day.total));
  const weekdayTotal = weekdays.reduce((sum, day) => sum + day.total, 0);
  const weekendTotal = weekdays.filter((day) => day.index >= 5).reduce((sum, day) => sum + day.total, 0);
  const heaviestDay = weekdays.reduce((best, day) => (day.total > best.total ? day : best), weekdays[0]);
  const weekendShare = weekdayTotal > 0 ? (weekendTotal / weekdayTotal) * 100 : 0;
  const shownCategories = categories.slice(0, 8);
  const hasPrevious = stats.previous.count > 0;
  const hasPreviousIncome = stats.previous.income > 0;
  const newItemLabel = hasPrevious ? "New" : "—";
  const priorNote = hasPrevious ? "vs previous period" : "no earlier entries to compare";

  const rangeSwitch = (
    <Segmented
      options={RANGE_OPTIONS}
      value={rangeKey}
      onChange={setRangeKey}
      ariaLabel="Select stats date range"
      className="border border-border bg-card shadow-card"
    />
  );

  const heading = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">
          The numbers behind your money.
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-smoke">
          Trends, habits and item-level stats for {range.label.toLowerCase()}.
        </p>
      </div>
      {rangeSwitch}
    </div>
  );

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <EmptyState
          icon={ChartNoAxesCombined}
          title="Nothing to analyse yet"
          description="Once you add a few spends and profits, this dashboard fills in with trends, category breakdowns, weekly rhythm and per-preset stats."
          action={
            <Button onClick={() => onAdd()}>
              <Plus className="size-4" />
              Add your first entry
            </Button>
          }
        />
      </div>
    );
  }

  if (stats.current.count === 0) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <EmptyState
          icon={ChartNoAxesCombined}
          title="No entries in this range"
          description="There's nothing logged in the selected period. Widen the range to all time to see everything you've recorded."
          action={
            <Button variant="outline" onClick={() => setRangeKey("all")}>
              View all time
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {heading}

      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className="relative overflow-hidden rounded-lg bg-ink p-4 text-white shadow-card">
          <div className="relative flex h-full flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/55">Net saved</span>
              <span className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-white/55">
                {range.label}
              </span>
            </div>
            <div
              className={cn(
                "font-display mt-3 text-[28px] leading-none tracking-[-0.03em] tabular-nums",
                stats.current.net < 0 && "text-[#f0a6c0]",
              )}
            >
              {formatMoney(stats.current.net, currency, { showPlus: true })}
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-white/45">
              {hasPrevious && <ChangePill value={stats.netChange} className="!bg-white/10 !text-white" />}
              <span>{range.prevStart ? priorNote : "all recorded time"}</span>
            </div>
          </div>
        </section>

        <Card className="p-4">
          <div className="flex h-full flex-col">
            <div className="text-xs font-medium text-smoke">Profit</div>
            <div className="font-display mt-3 text-[28px] leading-none tracking-[-0.03em] tabular-nums">
              {formatMoney(stats.current.income, currency)}
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-smoke">
              {hasPrevious && <ChangePill value={stats.incomeChange} emptyLabel={newItemLabel} />}
              <span>{priorNote}</span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-smoke">
              <span>Average per month</span>
              <span className="font-mono font-medium text-ink/80">{formatMoney(stats.avgMonthlyIncome, currency, { decimals: 0 })}</span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex h-full flex-col">
            <div className="text-xs font-medium text-smoke">Spent</div>
            <div className="font-display mt-3 text-[28px] leading-none tracking-[-0.03em] tabular-nums">
              {formatMoney(stats.current.expense, currency)}
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-smoke">
              {hasPrevious && <ChangePill value={stats.expenseChange} invert emptyLabel={newItemLabel} />}
              <span>{priorNote}</span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-smoke">
              <span>Average per month</span>
              <span className="font-mono font-medium text-ink/80">{formatMoney(stats.avgMonthlyExpense, currency, { decimals: 0 })}</span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-smoke">Savings rate</span>
              {hasPreviousIncome && stats.savingsRateChange !== null && (
                <ChangePill value={stats.savingsRateChange} suffix=" pts" emptyLabel="—" />
              )}
            </div>
            <div className="font-display mt-3 text-[28px] leading-none tracking-[-0.03em] tabular-nums">
              {formatPercent(stats.current.savingsRate, 1)}
            </div>
            <div className="mt-auto pt-4">
              <Progress
                value={clampPercent(stats.current.savingsRate)}
                className="h-2 bg-[#ececec]"
                indicatorClassName={stats.current.savingsRate >= 20 ? "bg-sea" : stats.current.savingsRate >= 0 ? "bg-sun" : "bg-berry"}
              />
              <div className="mt-2.5 flex items-center justify-between text-xs text-smoke">
                <span>{stats.current.savingsRate >= 20 ? "A healthy share kept" : stats.current.savingsRate >= 0 ? "Room to save more" : "Spending outpaced profit"}</span>
                <span className="font-mono font-medium text-ink/80">{formatMoney(stats.avgMonthlyNet, currency, { showPlus: true, decimals: 0 })}/mo</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Trend + rhythm */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle>Profit vs spending</CardTitle>
              <CardDescription>Monthly totals across {range.label.toLowerCase()}</CardDescription>
            </div>
            <div className="flex items-center gap-4 text-xs text-smoke">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-md bg-sea" />
                Profit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-md bg-berry" />
                Spend
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <FlowAreaChart data={series} currency={currency} />
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4">
              <div>
                <div className="text-[11px] font-medium text-smoke">Best month by net</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatMoney(bestMonth?.net ?? 0, currency, { showPlus: true, decimals: 0 })}
                  </span>
                  <span className="text-xs text-smoke">{bestMonth?.label}</span>
                </div>
              </div>
              <div className="border-l border-line pl-4">
                <div className="text-[11px] font-medium text-smoke">Day with the most spending</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatMoney(heaviestDay?.total ?? 0, currency, { decimals: 0 })}
                  </span>
                  <span className="text-xs text-smoke">{heaviestDay?.label}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Weekly rhythm</CardTitle>
              <CardDescription>When your spending happens</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3.5">
              {weekdays.map((day) => {
                const weekend = day.index >= 5;
                const width = day.total > 0 ? Math.max(3, (day.total / weekdayMax) * 100) : 0;
                return (
                  <div key={day.index} className="grid grid-cols-[34px_minmax(0,1fr)_62px] items-center gap-3">
                    <span className={cn("text-xs font-medium", weekend ? "text-berry" : "text-ink/75")}>{day.label}</span>
                    <div className="h-2.5 overflow-hidden rounded-md bg-[#ececec]">
                      <div
                        className={cn("h-full rounded-md transition-[width] duration-500", weekend ? "bg-berry" : "bg-sea")}
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    <span className="text-right font-mono text-[11px] font-medium tabular-nums">
                      {day.total > 0 ? formatMoney(day.total, currency, { decimals: 0 }) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
              <div>
                <div className="text-[11px] font-medium text-smoke">Heaviest day</div>
                <div className="mt-1 text-sm font-semibold">{heaviestDay && heaviestDay.total > 0 ? heaviestDay.label : "—"}</div>
              </div>
              <div className="border-l border-line pl-4">
                <div className="text-[11px] font-medium text-smoke">Weekend share</div>
                <div className="mt-1 text-sm font-semibold tabular-nums">{weekdayTotal > 0 ? formatPercent(weekendShare, 0) : "—"}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Categories + largest expenses */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle>Category breakdown</CardTitle>
              <CardDescription>
                {categoryKind === "expense" ? "Where your spending goes" : "Where your profit comes from"} · {range.label}
              </CardDescription>
            </div>
            <Segmented
              options={KIND_OPTIONS}
              value={categoryKind}
              onChange={setCategoryKind}
              ariaLabel="Category breakdown type"
              size="sm"
            />
          </CardHeader>
          <CardContent>
            {shownCategories.length === 0 ? (
              <EmptyState
                compact
                icon={ChartNoAxesCombined}
                title={`No ${kindLabel(categoryKind).toLowerCase()} in this range`}
                description={`Log a ${categoryKind === "expense" ? "spend" : "profit"} to see its category breakdown here.`}
                action={
                  <Button size="sm" variant="outline" onClick={() => onAdd({ kind: categoryKind })}>
                    <Plus className="size-3.5" />
                    Add {categoryKind === "expense" ? "spend" : "profit"}
                  </Button>
                }
                className="border-0 bg-mist"
              />
            ) : (
              <div className="flex flex-col gap-4">
                {shownCategories.map((category, index) => (
                  <div key={category.category} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: categoryColor(category.category, index) }} />
                        <span className="truncate text-[13px] font-medium">{category.category}</span>
                        <span className="shrink-0 text-[11px] text-smoke">
                          {Math.round(category.share)}% · {category.count} {category.count === 1 ? "entry" : "entries"}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <ChangePill value={category.change} invert={categoryKind === "expense"} emptyLabel={newItemLabel} />
                        <span className="w-[72px] text-right font-mono text-[13px] font-semibold tabular-nums">
                          {formatMoney(category.total, currency, { decimals: 0 })}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-md bg-[#ececec]">
                      <div
                        className="h-full rounded-md transition-[width] duration-500"
                        style={{ width: `${Math.max(2, category.share)}%`, backgroundColor: categoryColor(category.category, index) }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Largest expenses</CardTitle>
              <CardDescription>Biggest single spends, one per preset or category · {range.label}</CardDescription>
            </div>
            <span className="flex size-9 items-center justify-center rounded-md bg-berry-soft text-berry-ink">
              <ReceiptText className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {largest.length === 0 ? (
              <EmptyState
                compact
                icon={ReceiptText}
                title="No expenses in this range"
                description="Big purchases will be ranked here as soon as you log them."
                className="border-0 bg-mist"
              />
            ) : (
              <div className="flex flex-col gap-1">
                {largest.map(({ transaction, preset }, index) => {
                  const note = transaction.note.trim();
                  const title = preset ? preset.name : note || transaction.category;
                  return (
                    <div key={transaction.id} className="flex items-center gap-3 rounded-md px-1 py-2.5">
                      <span className="w-4 shrink-0 font-mono text-[11px] font-medium text-smoke">{index + 1}</span>
                      <PresetGlyph
                        icon={preset?.icon ?? iconForCategory(transaction.category)}
                        accent={preset?.accent ?? "moss"}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{title}</div>
                        <div className="mt-0.5 truncate text-xs text-smoke">
                          {preset ? transaction.category : "No preset"} · {formatDateShort(transaction.occurredOn)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-sm font-semibold tabular-nums">{formatMoney(transaction.amountCents, currency)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Item stats */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>Item stats</CardTitle>
            <CardDescription>
              {itemMode === "presets"
                ? "How each preset performs. Entries without a preset are grouped by category."
                : "How each category performs across this range."}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented options={ITEM_MODE_OPTIONS} value={itemMode} onChange={setItemMode} ariaLabel="Group item stats by" size="sm" />
            <Segmented options={KIND_OPTIONS} value={itemKind} onChange={setItemKind} ariaLabel="Item stats type" size="sm" />
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
          {items.length === 0 ? (
            <div className="px-4 pb-4">
              <EmptyState
                compact
                icon={ChartNoAxesCombined}
                title={`No ${kindLabel(itemKind).toLowerCase()} stats yet`}
                description="Once entries of this type exist in the selected range, their per-item totals, averages and trends show up here."
                className="border-0 bg-mist"
              />
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_64px_104px_96px_minmax(90px,0.7fr)_88px] items-center gap-x-4 border-y border-line bg-mist px-4 py-2 text-[11px] font-display text-smoke md:grid">
                <span>Item</span>
                <span className="text-right">Entries</span>
                <span className="text-right">Total</span>
                <span className="text-right">Average</span>
                <span>Share</span>
                <span className="text-right">vs prior</span>
              </div>
              <div className="divide-y divide-border/70">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 px-4 py-3.5 transition-colors hover:bg-mist md:grid-cols-[minmax(0,1fr)_64px_104px_96px_minmax(90px,0.7fr)_88px] md:px-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <PresetGlyph icon={item.icon} accent={item.accent} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{item.label}</div>
                        <div className="mt-0.5 truncate text-xs text-smoke">
                          {item.sublabel}
                          <span className="md:hidden">
                            {" "}
                            · {item.count} {item.count === 1 ? "entry" : "entries"} · avg {formatMoney(item.average, currency, { decimals: 0 })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono text-[13px] font-semibold tabular-nums md:hidden">
                      {formatMoney(item.total, currency)}
                    </div>

                    <div className="hidden text-right font-mono text-[13px] tabular-nums md:block">{item.count}</div>
                    <div className="hidden text-right font-mono text-[13px] font-semibold tabular-nums md:block">
                      {formatMoney(item.total, currency)}
                    </div>
                    <div className="hidden text-right font-mono text-[13px] text-smoke tabular-nums md:block">
                      {formatMoney(item.average, currency)}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-md bg-[#ececec]">
                        <div
                          className={cn("h-full rounded-md", itemKind === "income" ? "bg-sea" : "bg-berry")}
                          style={{ width: `${Math.max(2, item.share)}%` }}
                        />
                      </div>
                      <span className="w-9 text-right font-mono text-[11px] text-smoke">{Math.round(item.share)}%</span>
                    </div>

                    <div className="flex items-center justify-end">
                      <ChangePill value={item.change} invert={itemKind === "expense"} emptyLabel={newItemLabel} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-line px-4 py-3 text-xs text-smoke">
                {items.length} {itemMode === "presets" ? "items" : "categories"} · {stats.current.count} entries in {range.label.toLowerCase()}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
