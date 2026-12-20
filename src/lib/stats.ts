import {
  addDaysISO,
  addMonthsISO,
  daysBetween,
  endOfMonthISO,
  monthKeyFromDate,
  monthKeyOf,
  monthKeysBetween,
  monthLabel,
  lastMonthKeys,
  parseISODate,
  shiftMonthKey,
  startOfMonthISO,
  todayISO,
  weekdayIndex,
  WEEKDAY_LABELS,
} from "./date";
import { iconForCategory } from "./constants";
import { formatMoney } from "./money";
import type { AccentKey, Preset, Settings, Snapshot, Transaction, TxKind } from "./types";

function formatRoundedMoney(cents: number, currency: string): string {
  return formatMoney(cents, currency, { decimals: 0 });
}

export interface Totals {
  income: number;
  expense: number;
  net: number;
  count: number;
  savingsRate: number;
}

export function totalsOf(transactions: Transaction[]): Totals {
  let income = 0;
  let expense = 0;
  for (const transaction of transactions) {
    if (transaction.kind === "income") income += transaction.amountCents;
    else expense += transaction.amountCents;
  }
  const net = income - expense;
  return {
    income,
    expense,
    net,
    count: transactions.length,
    savingsRate: income > 0 ? (net / income) * 100 : 0,
  };
}

export function inRange(transactions: Transaction[], start: string, end: string): Transaction[] {
  if (start > end) return [];
  return transactions.filter((transaction) => transaction.occurredOn >= start && transaction.occurredOn <= end);
}

export function inMonth(transactions: Transaction[], monthKey: string): Transaction[] {
  return transactions.filter((transaction) => monthKeyOf(transaction.occurredOn) === monthKey);
}

/** Percentage change from previous to current. Returns 0 for 0→0 and null when there is no base. */
export function changePct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export interface MonthSummary {
  monthKey: string;
  monthName: string;
  income: number;
  expense: number;
  net: number;
  prevIncome: number;
  prevExpense: number;
  prevNet: number;
  incomeChange: number | null;
  expenseChange: number | null;
  savingsRate: number;
  budgetCents: number;
  budgetPct: number;
  budgetLeftCents: number;
  overBudget: boolean;
  daysElapsed: number;
  daysInMonth: number;
  avgDailySpend: number;
  projectedSpend: number;
  projectedVsBudgetPct: number | null;
  totalCount: number;
}

/** Current month-to-date summary, compared with the same stretch of last month. */
export function monthSummary(
  transactions: Transaction[],
  settings: Settings,
  now = new Date(),
): MonthSummary {
  const today = todayISO(now);
  const monthStart = startOfMonthISO(today);
  const prevStart = startOfMonthISO(addMonthsISO(today, -1));
  const prevSameDay = addMonthsISO(today, -1);

  const current = inRange(transactions, monthStart, today);
  const previous = inRange(transactions, prevStart, prevSameDay);

  const currentTotals = totalsOf(current);
  const previousTotals = totalsOf(previous);

  const daysElapsed = parseISODate(today).getDate();
  const daysInMonth = parseISODate(endOfMonthISO(today)).getDate();
  const avgDailySpend = Math.round(currentTotals.expense / Math.max(1, daysElapsed));
  const projectedSpend = Math.round((currentTotals.expense / Math.max(1, daysElapsed)) * daysInMonth);
  const budgetCents = Math.max(0, settings.monthlyBudgetCents);
  const budgetPct = budgetCents > 0 ? (currentTotals.expense / budgetCents) * 100 : 0;

  return {
    monthKey: monthKeyOf(today),
    monthName: monthLabel(monthKeyOf(today), { long: true, withYear: false }),
    income: currentTotals.income,
    expense: currentTotals.expense,
    net: currentTotals.net,
    prevIncome: previousTotals.income,
    prevExpense: previousTotals.expense,
    prevNet: previousTotals.net,
    incomeChange: changePct(currentTotals.income, previousTotals.income),
    expenseChange: changePct(currentTotals.expense, previousTotals.expense),
    savingsRate: currentTotals.savingsRate,
    budgetCents,
    budgetPct,
    budgetLeftCents: budgetCents - currentTotals.expense,
    overBudget: budgetCents > 0 && currentTotals.expense > budgetCents,
    daysElapsed,
    daysInMonth,
    avgDailySpend,
    projectedSpend,
    projectedVsBudgetPct: budgetCents > 0 ? ((projectedSpend - budgetCents) / budgetCents) * 100 : null,
    totalCount: currentTotals.count,
  };
}

export interface MonthPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export function monthSeries(transactions: Transaction[], keys: string[]): MonthPoint[] {
  const map = new Map<string, MonthPoint>();
  for (const key of keys) {
    map.set(key, { key, label: monthLabel(key), income: 0, expense: 0, net: 0 });
  }
  for (const transaction of transactions) {
    const point = map.get(monthKeyOf(transaction.occurredOn));
    if (!point) continue;
    if (transaction.kind === "income") point.income += transaction.amountCents;
    else point.expense += transaction.amountCents;
  }
  for (const point of map.values()) point.net = point.income - point.expense;
  return keys.map((key) => map.get(key)!);
}

export interface BalancePoint extends MonthPoint {
  balance: number;
}

/**
 * Cumulative balance at the end of each of the last `count` months (including the current,
 * partial month). The starting balance before the window is the net of all earlier entries.
 */
export function balanceHistory(transactions: Transaction[], count = 6, now = new Date()): BalancePoint[] {
  const keys = lastMonthKeys(count, now);
  const windowStart = `${keys[0]}-01`;
  let running = transactions
    .filter((transaction) => transaction.occurredOn < windowStart)
    .reduce(
      (balance, transaction) =>
        balance + (transaction.kind === "income" ? transaction.amountCents : -transaction.amountCents),
      0,
    );

  const points = monthSeries(transactions, keys);
  return points.map((point) => {
    running += point.net;
    return { ...point, balance: running };
  });
}

export interface CategoryStat {
  category: string;
  total: number;
  count: number;
  share: number;
  previous: number;
  change: number | null;
}

export function categoryBreakdown(
  transactions: Transaction[],
  kind: TxKind,
  start: string,
  end: string,
  prevStart: string | null = null,
  prevEnd: string | null = null,
): CategoryStat[] {
  const current = inRange(transactions, start, end).filter((transaction) => transaction.kind === kind);
  const previous =
    prevStart && prevEnd
      ? inRange(transactions, prevStart, prevEnd).filter((transaction) => transaction.kind === kind)
      : [];

  const currentMap = new Map<string, { total: number; count: number }>();
  for (const transaction of current) {
    const entry = currentMap.get(transaction.category) ?? { total: 0, count: 0 };
    entry.total += transaction.amountCents;
    entry.count += 1;
    currentMap.set(transaction.category, entry);
  }

  const previousMap = new Map<string, number>();
  for (const transaction of previous) {
    previousMap.set(transaction.category, (previousMap.get(transaction.category) ?? 0) + transaction.amountCents);
  }

  const total = current.reduce((sum, transaction) => sum + transaction.amountCents, 0);
  return [...currentMap.entries()]
    .map(([category, entry]) => {
      const prev = previousMap.get(category) ?? 0;
      return {
        category,
        total: entry.total,
        count: entry.count,
        share: total > 0 ? (entry.total / total) * 100 : 0,
        previous: prev,
        change: changePct(entry.total, prev),
      };
    })
    .sort((a, b) => b.total - a.total);
}

export interface ItemStat {
  key: string;
  label: string;
  sublabel: string;
  icon: string;
  accent: AccentKey;
  isPreset: boolean;
  total: number;
  count: number;
  average: number;
  share: number;
  previous: number;
  change: number | null;
}

function accentForKey(key: string): AccentKey {
  const accents: AccentKey[] = ["moss", "coral", "sky", "amber", "indigo", "teal", "rose", "citrus"];
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  return accents[hash % accents.length];
}

/**
 * Item-level stats. In "presets" mode a transaction is grouped by its preset, and entries
 * without a preset are grouped by category. In "categories" mode everything groups by category.
 */
export function itemStats(
  transactions: Transaction[],
  presets: Preset[],
  kind: TxKind,
  start: string,
  end: string,
  prevStart: string | null = null,
  prevEnd: string | null = null,
  mode: "presets" | "categories" = "presets",
): ItemStat[] {
  const presetMap = new Map(presets.map((preset) => [preset.id, preset]));
  const current = inRange(transactions, start, end).filter((transaction) => transaction.kind === kind);
  const previous =
    prevStart && prevEnd
      ? inRange(transactions, prevStart, prevEnd).filter((transaction) => transaction.kind === kind)
      : [];

  interface Accumulator {
    label: string;
    sublabel: string;
    icon: string;
    accent: AccentKey;
    isPreset: boolean;
    total: number;
    count: number;
  }

  const groupOf = (transaction: Transaction): { key: string; meta: Omit<Accumulator, "total" | "count"> } => {
    const preset = transaction.presetId ? presetMap.get(transaction.presetId) : undefined;
    if (mode === "presets" && preset) {
      return {
        key: `preset:${preset.id}`,
        meta: {
          label: preset.name,
          sublabel: preset.category,
          icon: preset.icon,
          accent: preset.accent,
          isPreset: true,
        },
      };
    }
    const category = transaction.category;
    return {
      key: `category:${category}`,
      meta: {
        label: category,
        sublabel: mode === "presets" ? "No preset" : kind === "expense" ? "Spending category" : "Profit category",
        icon: iconForCategory(category),
        accent: accentForKey(category),
        isPreset: false,
      },
    };
  };

  const map = new Map<string, Accumulator>();
  for (const transaction of current) {
    const group = groupOf(transaction);
    const entry = map.get(group.key) ?? { ...group.meta, total: 0, count: 0 };
    entry.total += transaction.amountCents;
    entry.count += 1;
    map.set(group.key, entry);
  }

  const previousMap = new Map<string, number>();
  for (const transaction of previous) {
    const { key } = groupOf(transaction);
    previousMap.set(key, (previousMap.get(key) ?? 0) + transaction.amountCents);
  }

  const total = current.reduce((sum, transaction) => sum + transaction.amountCents, 0);
  return [...map.entries()]
    .map(([key, entry]) => {
      const prev = previousMap.get(key) ?? 0;
      return {
        key,
        label: entry.label,
        sublabel: entry.sublabel,
        icon: entry.icon,
        accent: entry.accent,
        isPreset: entry.isPreset,
        total: entry.total,
        count: entry.count,
        average: Math.round(entry.total / entry.count),
        share: total > 0 ? (entry.total / total) * 100 : 0,
        previous: prev,
        change: changePct(entry.total, prev),
      };
    })
    .sort((a, b) => b.total - a.total);
}

export interface WeekdayStat {
  index: number;
  label: string;
  total: number;
  count: number;
  average: number;
}

export function weekdayStats(transactions: Transaction[], start: string, end: string): WeekdayStat[] {
  const stats: WeekdayStat[] = WEEKDAY_LABELS.map((label, index) => ({
    index,
    label,
    total: 0,
    count: 0,
    average: 0,
  }));
  for (const transaction of inRange(transactions, start, end)) {
    if (transaction.kind !== "expense") continue;
    const stat = stats[weekdayIndex(transaction.occurredOn)];
    stat.total += transaction.amountCents;
    stat.count += 1;
  }
  for (const stat of stats) stat.average = stat.count > 0 ? Math.round(stat.total / stat.count) : 0;
  return stats;
}

export interface BiggestExpense {
  transaction: Transaction;
  preset: Preset | undefined;
}

/**
 * The largest single expenses in a range, keeping only the biggest entry per preset
 * (or per category for entries without a preset), so a monthly bill doesn't fill the list.
 */
export function biggestExpenses(
  transactions: Transaction[],
  presets: Preset[],
  start: string,
  end: string,
  limit = 5,
): BiggestExpense[] {
  const presetMap = new Map(presets.map((preset) => [preset.id, preset]));
  const sorted = inRange(transactions, start, end)
    .filter((transaction) => transaction.kind === "expense")
    .sort((a, b) => b.amountCents - a.amountCents || b.occurredOn.localeCompare(a.occurredOn));

  const seen = new Set<string>();
  const picked: BiggestExpense[] = [];
  for (const transaction of sorted) {
    const preset = transaction.presetId ? presetMap.get(transaction.presetId) : undefined;
    const key = preset ? `preset:${preset.id}` : `category:${transaction.category}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push({ transaction, preset });
    if (picked.length >= limit) break;
  }
  return picked;
}

export type InsightsRange = "3m" | "6m" | "12m" | "all";

export interface DateRange {
  key: InsightsRange;
  label: string;
  start: string;
  end: string;
  prevStart: string | null;
  prevEnd: string | null;
  months: string[];
}

export function rangeFor(key: InsightsRange, transactions: Transaction[], now = new Date()): DateRange {
  const today = todayISO(now);
  const build = (monthsBack: number, label: string): DateRange => {
    const start = startOfMonthISO(addMonthsISO(today, -(monthsBack - 1)));
    const prevStart = startOfMonthISO(addMonthsISO(start, -monthsBack));
    const prevEnd = addDaysISO(start, -1);
    return {
      key,
      label,
      start,
      end: today,
      prevStart,
      prevEnd,
      months: monthKeysBetween(monthKeyOf(start), monthKeyOf(today)),
    };
  };

  if (key === "3m") return build(3, "Last 3 months");
  if (key === "6m") return build(6, "Last 6 months");
  if (key === "12m") return build(12, "Last 12 months");

  const earliest = transactions.reduce<string | null>(
    (min, transaction) => (min === null || transaction.occurredOn < min ? transaction.occurredOn : min),
    null,
  );
  const start = earliest && earliest <= today ? earliest : startOfMonthISO(today);
  return {
    key,
    label: "All time",
    start,
    end: today,
    prevStart: null,
    prevEnd: null,
    months: monthKeysBetween(monthKeyOf(start), monthKeyOf(today)),
  };
}

export interface PeriodStats {
  current: Totals;
  previous: Totals;
  incomeChange: number | null;
  expenseChange: number | null;
  netChange: number | null;
  savingsRateChange: number | null;
  avgMonthlyIncome: number;
  avgMonthlyExpense: number;
  avgMonthlyNet: number;
}

export function periodStats(transactions: Transaction[], range: DateRange): PeriodStats {
  const current = totalsOf(inRange(transactions, range.start, range.end));
  const previous =
    range.prevStart && range.prevEnd ? totalsOf(inRange(transactions, range.prevStart, range.prevEnd)) : totalsOf([]);
  const monthCount = Math.max(1, range.months.length);
  return {
    current,
    previous,
    incomeChange: range.prevStart ? changePct(current.income, previous.income) : null,
    expenseChange: range.prevStart ? changePct(current.expense, previous.expense) : null,
    netChange: range.prevStart ? changePct(current.net, previous.net) : null,
    savingsRateChange: range.prevStart ? current.savingsRate - previous.savingsRate : null,
    avgMonthlyIncome: Math.round(current.income / monthCount),
    avgMonthlyExpense: Math.round(current.expense / monthCount),
    avgMonthlyNet: Math.round(current.net / monthCount),
  };
}

export interface Insight {
  id: string;
  tone: "good" | "watch" | "info";
  icon: "category" | "coffee" | "savings" | "budget";
  title: string;
  body: string;
}

export function buildInsights(snapshot: Snapshot, now = new Date()): Insight[] {
  const { transactions, presets, settings } = snapshot;
  const summary = monthSummary(transactions, settings, now);
  const today = todayISO(now);
  const start = startOfMonthISO(today);
  const insights: Insight[] = [];

  const categories = categoryBreakdown(transactions, "expense", start, today);
  if (categories.length > 0) {
    const top = categories[0];
    insights.push({
      id: "top-category",
      tone: "info",
      icon: "category",
      title: `${top.category} leads your spending`,
      body: `You've spent ${formatRoundedMoney(top.total, settings.currency)} on ${top.category} this month — ${Math.round(top.share)}% of all spending.`,
    });
  }

  const monthExpenses = inRange(transactions, start, today).filter((transaction) => transaction.kind === "expense");
  const presetCounts = new Map<string, { count: number; total: number }>();
  for (const transaction of monthExpenses) {
    if (!transaction.presetId) continue;
    const entry = presetCounts.get(transaction.presetId) ?? { count: 0, total: 0 };
    entry.count += 1;
    entry.total += transaction.amountCents;
    presetCounts.set(transaction.presetId, entry);
  }
  const presetMap = new Map(presets.map((preset) => [preset.id, preset]));
  let habitPreset: Preset | undefined;
  let habitEntry: { count: number; total: number } | undefined;
  for (const [id, entry] of presetCounts) {
    const preset = presetMap.get(id);
    if (!preset) continue;
    if (!habitEntry || entry.count > habitEntry.count) {
      habitPreset = preset;
      habitEntry = entry;
    }
  }
  if (habitPreset && habitEntry && habitEntry.count >= 2) {
    const weeks = Math.max(1, summary.daysElapsed / 7);
    insights.push({
      id: "preset-habit",
      tone: "watch",
      icon: "coffee",
      title: `${habitPreset.name} is your most-used preset`,
      body: `${habitEntry.count} entries this month add up to ${formatRoundedMoney(habitEntry.total, settings.currency)} — about ${formatRoundedMoney(Math.round(habitEntry.total / weeks), settings.currency)} a week.`,
    });
  }

  if (summary.budgetCents > 0) {
    const over = summary.projectedSpend > summary.budgetCents;
    const difference = Math.abs(summary.projectedSpend - summary.budgetCents);
    insights.push({
      id: "budget-pace",
      tone: over ? "watch" : "good",
      icon: "budget",
      title: over ? "Projected to finish over budget" : "On pace to stay under budget",
      body: over
        ? `At this pace you'll spend ${formatRoundedMoney(summary.projectedSpend, settings.currency)} by month-end — ${formatRoundedMoney(difference, settings.currency)} over your ${formatRoundedMoney(summary.budgetCents, settings.currency)} budget.`
        : `At this pace you'll spend ${formatRoundedMoney(summary.projectedSpend, settings.currency)} by month-end — ${formatRoundedMoney(difference, settings.currency)} under your ${formatRoundedMoney(summary.budgetCents, settings.currency)} budget.`,
    });
  } else if (summary.income > 0) {
    insights.push({
      id: "savings-rate",
      tone: summary.savingsRate >= 20 ? "good" : "info",
      icon: "savings",
      title: `You're keeping ${Math.round(summary.savingsRate)}% of profit`,
      body: `That's ${formatRoundedMoney(summary.net, settings.currency)} left after ${formatRoundedMoney(summary.expense, settings.currency)} of spending this month.`,
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "empty",
      tone: "info",
      icon: "budget",
      title: "Your reads will appear here",
      body: "Add a few spends and profits and Acre will point out the patterns that matter.",
    });
  }

  return insights.slice(0, 3);
}

export interface TrailingAverages {
  income: number;
  expense: number;
  monthsUsed: number;
}

/**
 * Average monthly profit and spending over the last three complete months.
 * Falls back to the current month when there is no earlier history.
 */
export function trailingAverages(transactions: Transaction[], now = new Date()): TrailingAverages {
  const currentKey = monthKeyFromDate(now);
  const keys = [3, 2, 1].map((offset) => shiftMonthKey(currentKey, -offset));
  const previousEntries = transactions.filter((transaction) => keys.includes(monthKeyOf(transaction.occurredOn)));
  if (previousEntries.length > 0) {
    const totals = totalsOf(previousEntries);
    return {
      income: Math.round(totals.income / 3),
      expense: Math.round(totals.expense / 3),
      monthsUsed: 3,
    };
  }
  const currentTotals = totalsOf(inMonth(transactions, currentKey));
  return { income: currentTotals.income, expense: currentTotals.expense, monthsUsed: currentTotals.count > 0 ? 1 : 0 };
}

export interface YtdProfit {
  income: number;
  expense: number;
  profit: number;
  start: string;
  end: string;
}

export function ytdProfit(transactions: Transaction[], now = new Date()): YtdProfit {
  const end = todayISO(now);
  const start = `${now.getFullYear()}-01-01`;
  const totals = totalsOf(inRange(transactions, start, end));
  return { income: totals.income, expense: totals.expense, profit: totals.net, start, end };
}

/** Spend per day for the trailing `days` days, ending today, oldest first. Useful for compact charts. */
export function dailySpend(transactions: Transaction[], days: number, now = new Date()): { date: string; total: number }[] {
  const today = todayISO(now);
  const start = addDaysISO(today, -(days - 1));
  const map = new Map<string, number>();
  for (let offset = 0; offset < days; offset += 1) map.set(addDaysISO(start, offset), 0);
  for (const transaction of transactions) {
    if (transaction.kind !== "expense") continue;
    if (map.has(transaction.occurredOn)) map.set(transaction.occurredOn, (map.get(transaction.occurredOn) ?? 0) + transaction.amountCents);
  }
  return [...map.entries()].map(([date, total]) => ({ date, total }));
}

/** Inclusive number of days covered by a range. */
export function rangeDayCount(start: string, end: string): number {
  return Math.max(1, daysBetween(start, end) + 1);
}
