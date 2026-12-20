import {
  addDaysISO,
  addMonthsISO,
  daysBetween,
  daysInMonthOf,
  monthKeyFromDate,
  monthLabel,
  parseISODate,
  shiftMonthKey,
  todayISO,
} from "./date";
import { formatMoney } from "./money";
import type { TxKind } from "./types";

export interface ForecastInput {
  startingBalanceCents: number;
  monthlyIncomeCents: number;
  monthlyExpenseCents: number;
  incomeGrowthPct: number;
  expenseGrowthPct: number;
  horizonMonths: number;
  oneOffLabel: string;
  oneOffCents: number;
  oneOffMonth: number; // 1-based within the horizon; 0 means no one-off
}

export interface ForecastPoint {
  month: number;
  monthKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
  oneOffCents: number;
  netCents: number;
  endingBalanceCents: number;
}

export interface ForecastSummary {
  months: number;
  endingBalanceCents: number;
  totalIncomeCents: number;
  totalExpenseCents: number;
  totalOneOffCents: number;
  netChangeCents: number;
  avgMonthlyNetCents: number;
  lowestBalanceCents: number;
  lowestMonthKey: string;
  firstSurplusMonth: number | null;
  savingsRatePct: number;
}

export interface ForecastResult {
  points: ForecastPoint[];
  summary: ForecastSummary;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function clampGrowth(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(50, Math.max(-50, value));
}

export function buildForecast(input: ForecastInput, now = new Date()): ForecastResult {
  const horizon = Math.min(120, Math.max(1, Math.round(Number.isFinite(input.horizonMonths) ? input.horizonMonths : 12)));
  const startingBalance = Number.isFinite(input.startingBalanceCents) ? input.startingBalanceCents : 0;
  const monthlyIncome = nonNegative(input.monthlyIncomeCents);
  const monthlyExpense = nonNegative(input.monthlyExpenseCents);
  const incomeGrowth = clampGrowth(input.incomeGrowthPct) / 100;
  const expenseGrowth = clampGrowth(input.expenseGrowthPct) / 100;
  const oneOff = nonNegative(input.oneOffCents);
  const oneOffMonth = Math.round(input.oneOffMonth);
  const currentMonthKey = monthKeyFromDate(now);

  const points: ForecastPoint[] = [];
  let balance = startingBalance;
  let totalIncome = 0;
  let totalExpense = 0;
  let totalOneOff = 0;
  let firstSurplusMonth: number | null = null;

  for (let month = 1; month <= horizon; month += 1) {
    // Growth is annual: it steps up once every 12 months, not every month.
    const yearIndex = Math.floor((month - 1) / 12);
    const incomeCents = Math.round(monthlyIncome * (1 + incomeGrowth) ** yearIndex);
    const expenseCents = Math.round(monthlyExpense * (1 + expenseGrowth) ** yearIndex);
    const monthOneOff = month === oneOffMonth ? oneOff : 0;
    const netCents = incomeCents - expenseCents - monthOneOff;
    balance += netCents;
    totalIncome += incomeCents;
    totalExpense += expenseCents;
    totalOneOff += monthOneOff;
    if (firstSurplusMonth === null && netCents > 0) firstSurplusMonth = month;

    const monthKey = shiftMonthKey(currentMonthKey, month);
    points.push({
      month,
      monthKey,
      label: monthLabel(monthKey, { withYear: horizon > 12 }),
      incomeCents,
      expenseCents,
      oneOffCents: monthOneOff,
      netCents,
      endingBalanceCents: balance,
    });
  }

  let lowest = points[0];
  for (const point of points) {
    if (point.endingBalanceCents < lowest.endingBalanceCents) lowest = point;
  }

  const totalExpenseWithOneOff = totalExpense + totalOneOff;
  const netChange = totalIncome - totalExpenseWithOneOff;
  const summary: ForecastSummary = {
    months: horizon,
    endingBalanceCents: balance,
    totalIncomeCents: totalIncome,
    totalExpenseCents: totalExpenseWithOneOff,
    totalOneOffCents: totalOneOff,
    netChangeCents: netChange,
    avgMonthlyNetCents: Math.round(netChange / horizon),
    lowestBalanceCents: Math.min(startingBalance, lowest.endingBalanceCents),
    lowestMonthKey: lowest.monthKey,
    firstSurplusMonth,
    savingsRatePct: totalIncome > 0 ? (netChange / totalIncome) * 100 : 0,
  };

  return { points, summary };
}

export type RecurringFrequency = "daily" | "weekdays" | "weekly" | "biweekly" | "monthly" | "yearly";

export interface RecurringFrequencyInfo {
  id: RecurringFrequency;
  label: string;
  hint: string;
}

export const RECURRING_FREQUENCIES: RecurringFrequencyInfo[] = [
  { id: "daily", label: "Every day", hint: "7 times a week" },
  { id: "weekdays", label: "Weekdays", hint: "Monday to Friday" },
  { id: "weekly", label: "Every week", hint: "Same day each week" },
  { id: "biweekly", label: "Every 2 weeks", hint: "26 times a year" },
  { id: "monthly", label: "Every month", hint: "Same date each month" },
  { id: "yearly", label: "Every year", hint: "Once a year" },
];

export function frequencyLabel(frequency: RecurringFrequency): string {
  return RECURRING_FREQUENCIES.find((item) => item.id === frequency)?.label ?? frequency;
}

export interface RecurringInput {
  kind: TxKind;
  label: string;
  amountCents: number;
  frequency: RecurringFrequency;
  horizonMonths: number;
  growthPct: number;
}

export interface RecurringResult {
  occurrences: number;
  totalCents: number;
  firstYearCents: number;
  perMonthCents: number;
  perYearCents: number;
}

/**
 * Projects a repeating spend or profit from today across the horizon.
 * Optionally grows the amount once per year by `growthPct`.
 */
export function calculateRecurring(input: RecurringInput, now = new Date()): RecurringResult {
  const start = todayISO(now);
  const horizonMonths = Math.min(120, Math.max(1, Math.round(Number.isFinite(input.horizonMonths) ? input.horizonMonths : 12)));
  const endExclusive = addMonthsISO(start, horizonMonths);
  const amount = nonNegative(input.amountCents);
  const growth = clampGrowth(input.growthPct) / 100;
  const startDate = parseISODate(start);
  const startDay = startDate.getDate();
  const startMonth = startDate.getMonth();

  let occurrences = 0;
  let totalCents = 0;
  let firstYearCents = 0;
  let cursor = start;
  let guard = 0;

  while (cursor < endExclusive && guard < 5000) {
    const date = parseISODate(cursor);
    const diff = daysBetween(start, cursor);
    let occurs = false;

    switch (input.frequency) {
      case "daily":
        occurs = true;
        break;
      case "weekdays": {
        const day = date.getDay();
        occurs = day >= 1 && day <= 5;
        break;
      }
      case "weekly":
        occurs = diff % 7 === 0;
        break;
      case "biweekly":
        occurs = diff % 14 === 0;
        break;
      case "monthly": {
        const lastDay = daysInMonthOf(cursor);
        occurs = date.getDate() === Math.min(startDay, lastDay);
        break;
      }
      case "yearly": {
        const lastDay = daysInMonthOf(cursor);
        occurs = date.getMonth() === startMonth && date.getDate() === Math.min(startDay, lastDay);
        break;
      }
    }

    if (occurs) {
      const yearIndex = Math.floor(diff / 365);
      const grown = Math.round(amount * (1 + growth) ** yearIndex);
      occurrences += 1;
      totalCents += grown;
      if (diff < 365) firstYearCents += grown;
    }

    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }

  return {
    occurrences,
    totalCents,
    firstYearCents,
    perMonthCents: Math.round(totalCents / horizonMonths),
    perYearCents: Math.round((totalCents * 12) / horizonMonths),
  };
}

/** Formats the total of a recurring estimate depending on whether it is a spend or profit. */
export function describeRecurring(input: RecurringInput, result: RecurringResult, currency: string): string {
  const verb = input.kind === "expense" ? "spending" : "earning";
  return `${formatMoney(result.totalCents, currency, { decimals: 0 })} ${verb} over ${input.horizonMonths} months`;
}
