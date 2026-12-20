import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Info, Plus, RotateCcw, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";

import { ForecastChart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { PercentInput } from "@/components/ui/percent-input";
import { Segmented } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  RECURRING_FREQUENCIES,
  buildForecast,
  calculateRecurring,
  frequencyLabel,
  type RecurringFrequency,
} from "@/lib/forecast";
import { monthKeyFromDate, monthLabel, shiftMonthKey } from "@/lib/date";
import { formatMoney, formatPercent } from "@/lib/money";
import { totalsOf, trailingAverages } from "@/lib/stats";
import type { Snapshot, TxKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ForecastPageProps {
  snapshot: Snapshot;
  onAdd: () => void;
}

const HORIZON_OPTIONS = [
  { value: "6", label: "6M", title: "6 months" },
  { value: "12", label: "1Y", title: "12 months" },
  { value: "24", label: "2Y", title: "24 months" },
];

const RECURRING_HORIZON_OPTIONS = [
  { value: "6", label: "6M", title: "6 months" },
  { value: "12", label: "1Y", title: "1 year" },
  { value: "24", label: "2Y", title: "2 years" },
  { value: "36", label: "3Y", title: "3 years" },
  { value: "60", label: "5Y", title: "5 years" },
];

const KIND_OPTIONS: { value: TxKind; label: string }[] = [
  { value: "expense", label: "Spend" },
  { value: "income", label: "Profit" },
];

function durationLabel(months: number): string {
  if (months === 12) return "1 year";
  if (months === 24) return "2 years";
  if (months === 36) return "3 years";
  if (months === 60) return "5 years";
  return `${months} months`;
}

export function ForecastPage({ snapshot, onAdd }: ForecastPageProps) {
  const { transactions, settings } = snapshot;
  const currency = settings.currency;
  const now = React.useMemo(() => new Date(), []);
  const currentKey = monthKeyFromDate(now);

  const averages = React.useMemo(() => trailingAverages(transactions, now), [transactions, now]);
  const allTime = React.useMemo(() => totalsOf(transactions), [transactions]);
  const hasHistory = transactions.length > 0;

  const fallbackIncome = averages.income > 0 ? averages.income : 400_000;
  const fallbackExpense = averages.expense > 0 ? averages.expense : 280_000;

  const [startingBalance, setStartingBalance] = React.useState<number | null>(allTime.net !== 0 ? allTime.net : null);
  const [monthlyIncome, setMonthlyIncome] = React.useState<number | null>(fallbackIncome);
  const [monthlyExpense, setMonthlyExpense] = React.useState<number | null>(fallbackExpense);
  const [incomeGrowthPct, setIncomeGrowthPct] = React.useState(2);
  const [expenseGrowthPct, setExpenseGrowthPct] = React.useState(2.5);
  const [horizonMonths, setHorizonMonths] = React.useState(12);
  const [oneOffLabel, setOneOffLabel] = React.useState("");
  const [oneOffCents, setOneOffCents] = React.useState<number | null>(null);
  const [oneOffMonth, setOneOffMonth] = React.useState(1);

  // Recurring estimate
  const [recurringKind, setRecurringKind] = React.useState<TxKind>("expense");
  const [recurringLabel, setRecurringLabel] = React.useState("Morning coffee");
  const [recurringAmount, setRecurringAmount] = React.useState<number | null>(575);
  const [recurringFrequency, setRecurringFrequency] = React.useState<RecurringFrequency>("weekdays");
  const [recurringHorizon, setRecurringHorizon] = React.useState(12);
  const [recurringGrowth, setRecurringGrowth] = React.useState(0);

  React.useEffect(() => {
    if (oneOffMonth > horizonMonths) setOneOffMonth(horizonMonths);
  }, [horizonMonths, oneOffMonth]);

  const effectiveOneOffMonth = Math.min(oneOffMonth, horizonMonths);
  const forecast = React.useMemo(
    () =>
      buildForecast(
        {
          startingBalanceCents: startingBalance ?? 0,
          monthlyIncomeCents: monthlyIncome ?? 0,
          monthlyExpenseCents: monthlyExpense ?? 0,
          incomeGrowthPct,
          expenseGrowthPct,
          horizonMonths,
          oneOffLabel,
          oneOffCents: oneOffCents ?? 0,
          oneOffMonth: (oneOffCents ?? 0) > 0 ? effectiveOneOffMonth : 0,
        },
        now,
      ),
    [
      startingBalance,
      monthlyIncome,
      monthlyExpense,
      incomeGrowthPct,
      expenseGrowthPct,
      horizonMonths,
      oneOffLabel,
      oneOffCents,
      effectiveOneOffMonth,
      now,
    ],
  );
  const { points, summary } = forecast;

  const recurring = React.useMemo(
    () =>
      calculateRecurring(
        {
          kind: recurringKind,
          label: recurringLabel,
          amountCents: recurringAmount ?? 0,
          frequency: recurringFrequency,
          horizonMonths: recurringHorizon,
          growthPct: recurringGrowth,
        },
        now,
      ),
    [recurringKind, recurringLabel, recurringAmount, recurringFrequency, recurringHorizon, recurringGrowth, now],
  );

  const horizonUnit = horizonMonths === 12 ? "1 year" : horizonMonths === 24 ? "2 years" : "6 months";
  const firstProjectedMonthLabel = monthLabel(shiftMonthKey(currentKey, 1), { withYear: true });
  const endLabel = monthLabel(shiftMonthKey(currentKey, horizonMonths), { withYear: true });
  const oneOffMonthLabel = monthLabel(shiftMonthKey(currentKey, effectiveOneOffMonth), { withYear: true });

  const applyLedgerAverages = () => {
    if (!hasHistory) {
      toast.info("No ledger history yet", { description: "Add a few entries or keep editing the assumptions by hand." });
      return;
    }
    const latest = trailingAverages(transactions, now);
    setStartingBalance(allTime.net !== 0 ? allTime.net : null);
    setMonthlyIncome(latest.income > 0 ? latest.income : null);
    setMonthlyExpense(latest.expense > 0 ? latest.expense : null);
    setIncomeGrowthPct(2);
    setExpenseGrowthPct(2.5);
    toast.success("Assumptions refreshed from your ledger", {
      description:
        latest.monthsUsed === 3
          ? "Monthly profit and spend use your last 3 complete months."
          : "Not enough complete months yet, so this month's totals were used.",
    });
  };

  const addRecurringToProjection = () => {
    if ((recurringAmount ?? 0) <= 0) {
      toast.error("Enter an amount for the recurring estimate first.");
      return;
    }
    if (recurringKind === "income") {
      setMonthlyIncome((value) => (value ?? 0) + recurring.perMonthCents);
    } else {
      setMonthlyExpense((value) => (value ?? 0) + recurring.perMonthCents);
    }
    toast.success("Added to your projection", {
      description: `${recurringLabel.trim() || (recurringKind === "income" ? "Recurring profit" : "Recurring spend")} adds ${formatMoney(recurring.perMonthCents, currency, { decimals: 0 })} per month to ${recurringKind === "income" ? "monthly profit" : "monthly spend"}.`,
    });
  };

  const growing = summary.netChangeCents >= 0;
  const recurringTone = recurringKind === "income" ? "bg-sun text-ink" : "bg-berry text-white";
  const lowestEndingBalance = Math.min(...points.map((point) => point.endingBalanceCents));
  const lowestLabel = (startingBalance ?? 0) < lowestEndingBalance ? "At the start" : monthLabel(summary.lowestMonthKey, { withYear: true });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">
            See where your balance is heading.
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-smoke">
            Project your balance from a few simple assumptions, then test what a recurring spend or profit does to the picture.
          </p>
        </div>
        <Button variant="outline" onClick={applyLedgerAverages} className="rounded-md">
          <RotateCcw className="size-4" />
          Use ledger averages
        </Button>
      </div>

      {!hasHistory && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm text-smoke shadow-card">
          <span className="flex items-start gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-sea-ink" />
            Your ledger is empty, so the forecast starts from an example: $4,000 monthly profit and $2,800 monthly spend. Add entries or edit the numbers to make it yours.
          </span>
          <Button size="sm" variant="outline" onClick={onAdd}>
            <Plus className="size-3.5" />
            Add entry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Assumptions */}
        <Card className="xl:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Assumptions</CardTitle>
              <CardDescription>Change any lever and the projection updates live.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <Label htmlFor="forecast-start">Starting balance</Label>
              <MoneyInput
                id="forecast-start"
                value={startingBalance}
                onChange={setStartingBalance}
                currency={currency}
                placeholder="0.00"
                className="mt-2"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">Starts at your current total balance when you use ledger averages.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <div>
                <Label htmlFor="forecast-income">Monthly profit</Label>
                <MoneyInput
                  id="forecast-income"
                  value={monthlyIncome}
                  onChange={setMonthlyIncome}
                  currency={currency}
                  placeholder="0.00"
                  className="mt-2"
                />
              </div>
              <div>
                <Label htmlFor="forecast-expense">Monthly spend</Label>
                <MoneyInput
                  id="forecast-expense"
                  value={monthlyExpense}
                  onChange={setMonthlyExpense}
                  currency={currency}
                  placeholder="0.00"
                  className="mt-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="forecast-income-growth" className="text-xs">
                  Profit growth / yr
                </Label>
                <PercentInput
                  id="forecast-income-growth"
                  value={incomeGrowthPct}
                  onChange={setIncomeGrowthPct}
                  min={-50}
                  max={50}
                  className="mt-2"
                />
              </div>
              <div>
                <Label htmlFor="forecast-expense-growth" className="text-xs">
                  Spend growth / yr
                </Label>
                <PercentInput
                  id="forecast-expense-growth"
                  value={expenseGrowthPct}
                  onChange={setExpenseGrowthPct}
                  min={-50}
                  max={50}
                  className="mt-2"
                />
              </div>
            </div>

            <div>
              <Label>Horizon</Label>
              <Segmented
                options={HORIZON_OPTIONS}
                value={String(horizonMonths)}
                onChange={(value) => setHorizonMonths(Number(value))}
                ariaLabel="Forecast horizon"
                className="mt-2 w-full"
              />
            </div>

            <div className="border-t border-line pt-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="size-4 text-sea-ink" />
                <span className="text-sm font-medium">One-off plan</span>
                <span className="text-[11px] text-smoke">optional</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-smoke">A large expense or windfall in a single month — a trip, a tax bill, a bonus.</p>
              <div className="mt-3 flex flex-col gap-3">
                <div>
                  <Label htmlFor="forecast-oneoff-label" className="text-xs">
                    What is it?
                  </Label>
                  <Input
                    id="forecast-oneoff-label"
                    value={oneOffLabel}
                    onChange={(event) => setOneOffLabel(event.target.value)}
                    maxLength={40}
                    placeholder="e.g. Holiday gifts"
                    className="mt-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="forecast-oneoff-amount" className="text-xs">
                      Amount
                    </Label>
                    <MoneyInput
                      id="forecast-oneoff-amount"
                      value={oneOffCents}
                      onChange={setOneOffCents}
                      currency={currency}
                      placeholder="0.00"
                      className="mt-2"
                    />
                  </div>
                  <div>
                    <Label htmlFor="forecast-oneoff-month" className="text-xs">
                      When
                    </Label>
                    <Select value={String(effectiveOneOffMonth)} onValueChange={(value) => setOneOffMonth(Number(value))}>
                      <SelectTrigger id="forecast-oneoff-month" className="mt-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: horizonMonths }, (_, index) => index + 1).map((month) => (
                          <SelectItem key={month} value={String(month)}>
                            Month {month}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-smoke">
                  {oneOffMonthLabel}
                  {(oneOffCents ?? 0) > 0
                    ? ` · ${oneOffLabel.trim() || "One-off"} · ${formatMoney(oneOffCents ?? 0, currency, { decimals: 0 })}`
                    : " · add an amount to include it in the projection"}
                  .
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Projection */}
        <Card className="xl:col-span-8">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle>Balance projection</CardTitle>
              <CardDescription>
                {horizonUnit} · {firstProjectedMonthLabel} to {endLabel}
              </CardDescription>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold",
                growing ? "bg-sea-soft text-sea-ink" : "bg-berry-soft text-berry-ink",
              )}
            >
              {growing ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
              {growing ? "Growing" : "Drawing down"}
            </span>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div>
                <div className="text-xs font-medium text-smoke">Projected balance in {horizonUnit}</div>
                <div
                  className={cn(
                    "font-display mt-1.5 text-[34px] leading-none tracking-[-0.035em] tabular-nums sm:text-[40px]",
                    summary.endingBalanceCents < 0 && "text-destructive",
                  )}
                >
                  {formatMoney(summary.endingBalanceCents, currency)}
                </div>
              </div>
              <div className="pb-0.5 text-right">
                <div
                  className={cn(
                    "font-mono text-sm font-semibold tabular-nums",
                    summary.netChangeCents >= 0 ? "text-sea-ink" : "text-destructive",
                  )}
                >
                  {formatMoney(summary.netChangeCents, currency, { showPlus: true, decimals: 0 })} over the period
                </div>
                <div className="mt-1 text-xs text-smoke">
                  {summary.savingsRatePct >= 0 ? `${formatPercent(summary.savingsRatePct, 0)} of profit kept` : "Spending exceeds profit"}
                </div>
              </div>
            </div>

            <div className="mt-2">
              <ForecastChart points={points} startingBalanceCents={startingBalance ?? 0} currency={currency} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-md bg-mist px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-smoke">
                  <ArrowDownLeft className="size-3.5 text-sea-ink" />
                  Total profit
                </div>
                <div className="mt-1.5 font-mono text-[13px] font-semibold tabular-nums sm:text-sm">
                  {formatMoney(summary.totalIncomeCents, currency, { decimals: 0 })}
                </div>
              </div>
              <div className="rounded-md bg-mist px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-smoke">
                  <ArrowUpRight className="size-3.5 text-berry" />
                  Total spend
                </div>
                <div className="mt-1.5 font-mono text-[13px] font-semibold tabular-nums sm:text-sm">
                  {formatMoney(summary.totalExpenseCents, currency, { decimals: 0 })}
                </div>
                {summary.totalOneOffCents > 0 && (
                  <div className="mt-0.5 text-[10px] text-smoke">incl. {formatMoney(summary.totalOneOffCents, currency, { decimals: 0 })} one-off</div>
                )}
              </div>
              <div className="rounded-md bg-mist px-3.5 py-3">
                <div className="text-[11px] font-medium text-smoke">Avg monthly net</div>
                <div
                  className={cn(
                    "mt-1.5 font-mono text-[13px] font-semibold tabular-nums sm:text-sm",
                    summary.avgMonthlyNetCents < 0 && "text-destructive",
                  )}
                >
                  {formatMoney(summary.avgMonthlyNetCents, currency, { showPlus: true, decimals: 0 })}
                </div>
              </div>
              <div className="rounded-md bg-mist px-3.5 py-3">
                <div className="text-[11px] font-medium text-smoke">Lowest point</div>
                <div
                  className={cn(
                    "mt-1.5 font-mono text-[13px] font-semibold tabular-nums sm:text-sm",
                    summary.lowestBalanceCents < 0 && "text-destructive",
                  )}
                >
                  {formatMoney(summary.lowestBalanceCents, currency, { decimals: 0 })}
                </div>
                <div className="mt-0.5 text-[10px] text-smoke">{lowestLabel}</div>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-md border border-line">
              <div className="max-h-[286px] overflow-auto">
                <table className="w-full min-w-[540px] border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-mist text-[11px] font-semibold text-smoke">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Month</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Profit</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Spend</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Net</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {points.map((point) => {
                      const spendTotal = point.expenseCents + point.oneOffCents;
                      return (
                        <tr key={point.monthKey} className="text-[13px] transition-colors hover:bg-mist">
                          <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                            {monthLabel(point.monthKey, { withYear: horizonMonths > 12 })}
                            <span className="ml-1.5 font-mono text-[10px] font-normal text-smoke">M{point.month}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatMoney(point.incomeCents, currency, { decimals: 0 })}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {formatMoney(spendTotal, currency, { decimals: 0 })}
                            {point.oneOffCents > 0 && (
                              <span className="block text-[10px] text-berry">incl. one-off{oneOffLabel.trim() ? ` · ${oneOffLabel.trim()}` : ""}</span>
                            )}
                          </td>
                          <td className={cn("px-4 py-2.5 text-right font-mono tabular-nums", point.netCents >= 0 ? "text-sea-ink" : "text-destructive")}>
                            {formatMoney(point.netCents, currency, { showPlus: true, decimals: 0 })}
                          </td>
                          <td className={cn("px-4 py-2.5 text-right font-mono font-semibold tabular-nums", point.endingBalanceCents < 0 && "text-destructive")}>
                            {formatMoney(point.endingBalanceCents, currency, { decimals: 0 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recurring estimate */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recurring estimate</CardTitle>
            <CardDescription>What a repeated spend or profit adds up to over time — and what it does to your forecast.</CardDescription>
          </div>
          <span className="hidden size-9 items-center justify-center rounded-md bg-sea-soft text-sea-ink sm:flex">
            <Sparkles className="size-4" />
          </span>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="flex flex-col gap-4">
              <Segmented options={KIND_OPTIONS} value={recurringKind} onChange={setRecurringKind} ariaLabel="Recurring estimate type" />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="recurring-label">
                    Name <span className="font-normal text-smoke">optional</span>
                  </Label>
                  <Input
                    id="recurring-label"
                    value={recurringLabel}
                    onChange={(event) => setRecurringLabel(event.target.value)}
                    maxLength={48}
                    placeholder={recurringKind === "expense" ? "e.g. Morning coffee" : "e.g. Side project retainer"}
                    className="mt-2"
                  />
                </div>
                <div>
                  <Label htmlFor="recurring-amount">Amount each time</Label>
                  <MoneyInput
                    id="recurring-amount"
                    value={recurringAmount}
                    onChange={setRecurringAmount}
                    currency={currency}
                    placeholder="0.00"
                    className="mt-2"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_130px]">
                <div>
                  <Label htmlFor="recurring-frequency">How often?</Label>
                  <Select value={recurringFrequency} onValueChange={(value) => setRecurringFrequency(value as RecurringFrequency)}>
                    <SelectTrigger id="recurring-frequency" className="mt-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RECURRING_FREQUENCIES.map((frequency) => (
                        <SelectItem key={frequency.id} value={frequency.id}>
                          {frequency.label}
                          <span className="ml-1.5 text-xs font-normal text-smoke">· {frequency.hint}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="recurring-growth" className="text-xs sm:text-[13px]">
                    Growth / yr
                  </Label>
                  <PercentInput
                    id="recurring-growth"
                    value={recurringGrowth}
                    onChange={setRecurringGrowth}
                    min={-50}
                    max={50}
                    className="mt-2"
                  />
                </div>
              </div>

              <div>
                <Label>Over how long?</Label>
                <Segmented
                  options={RECURRING_HORIZON_OPTIONS}
                  value={String(recurringHorizon)}
                  onChange={(value) => setRecurringHorizon(Number(value))}
                  ariaLabel="Recurring estimate duration"
                  className="mt-2 w-full"
                />
              </div>

              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-smoke">
                <Info className="mt-0.5 size-3.5 shrink-0 text-sea-ink" />
                Counts real calendar days from today. Weekdays skip weekends, monthly repeats clamp to the last day of shorter months, and growth is applied once a year.
              </p>
            </div>

            {/* Recurring result */}
            <section className="relative flex flex-col justify-between overflow-hidden rounded-lg bg-ink p-4 text-white sm:p-5">
              <div className="relative">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-white/55">Total over {durationLabel(recurringHorizon)}</span>
                  <span className={cn("rounded-md px-2.5 py-1 text-[11px] font-semibold", recurringTone)}>
                    {recurringKind === "income" ? "Profit" : "Spend"}
                  </span>
                </div>
                <div className="font-display mt-3 text-[36px] leading-none tracking-[-0.035em] tabular-nums sm:text-[40px]">
                  {formatMoney(recurring.totalCents, currency, { decimals: 0 })}
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed text-white/50">
                  {recurringLabel.trim() ? `“${recurringLabel.trim()}” · ` : ""}
                  {formatMoney(recurringAmount ?? 0, currency)} · {frequencyLabel(recurringFrequency).toLowerCase()
                  } · {recurring.occurrences} {recurring.occurrences === 1 ? "charge" : "charges"}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-white/10 pt-4">
                  <div>
                    <div className="text-[11px] text-white/40">Average per month</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(recurring.perMonthCents, currency, { decimals: 0 })}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/40">Average per year</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(recurring.perYearCents, currency, { decimals: 0 })}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/40">First 12 months</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(recurring.firstYearCents, currency, { decimals: 0 })}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/40">Times charged</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{recurring.occurrences}</div>
                  </div>
                </div>
              </div>

              <div className="relative mt-5">
                <Button variant="accent" className="w-full rounded-md" onClick={addRecurringToProjection} disabled={(recurringAmount ?? 0) <= 0}>
                  <Plus className="size-4" strokeWidth={2.5} />
                  Add to monthly {recurringKind === "income" ? "profit" : "spend"}
                </Button>
                <p className="mt-2 text-center text-[11px] text-white/40">
                  Adds {formatMoney(recurring.perMonthCents, currency, { decimals: 0 })}/month to the projection above.
                </p>
              </div>
            </section>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
