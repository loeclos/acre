import { describe, expect, it } from "vitest";

import { createDemoSnapshot } from "./demo";
import {
  addDaysISO,
  addMonthsISO,
  formatDayHeading,
  lastMonthKeys,
  monthKeyOf,
  weekdayIndex,
} from "./date";
import {
  balanceHistory,
  biggestExpenses,
  buildInsights,
  categoryBreakdown,
  changePct,
  dailySpend,
  inRange,
  itemStats,
  monthSeries,
  monthSummary,
  periodStats,
  rangeFor,
  totalsOf,
  trailingAverages,
  weekdayStats,
  ytdProfit,
} from "./stats";
import { DEFAULT_SETTINGS, type Preset, type Snapshot, type Transaction, type TxKind } from "./types";

const NOW = new Date(2026, 11, 20, 12, 0, 0); // Sunday, Dec 20, 2026 local time
const TODAY = "2026-12-20";

function tx(
  id: string,
  kind: TxKind,
  amountCents: number,
  category: string,
  occurredOn: string,
  presetId: string | null = null,
  note = "",
): Transaction {
  return {
    id,
    kind,
    amountCents,
    category,
    note,
    presetId,
    occurredOn,
    createdAt: `${occurredOn}T12:00:00.000Z`,
  };
}

const coffeePreset: Preset = {
  id: "p-coffee",
  name: "Morning Coffee",
  kind: "expense",
  category: "Dining",
  defaultAmountCents: 575,
  defaultNote: "Oat latte",
  icon: "coffee",
  accent: "coral",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const payPreset: Preset = {
  id: "p-pay",
  name: "Weekly Pay",
  kind: "income",
  category: "Salary",
  defaultAmountCents: 100_000,
  defaultNote: "Direct deposit",
  icon: "briefcase",
  accent: "citrus",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("date helpers used by stats", () => {
  it("formats day headings relative to today", () => {
    expect(formatDayHeading(TODAY, TODAY)).toBe("Today");
    expect(formatDayHeading(addDaysISO(TODAY, -1), TODAY)).toBe("Yesterday");
    expect(formatDayHeading("2026-12-18", TODAY)).toBe("Fri, Dec 18");
  });

  it("clamps month arithmetic at month end", () => {
    expect(addMonthsISO("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsISO("2026-03-31", -1)).toBe("2026-02-28");
    expect(lastMonthKeys(3, NOW)).toEqual(["2026-10", "2026-11", "2026-12"]);
  });

  it("uses Monday-based weekday indexes", () => {
    expect(weekdayIndex("2026-12-20")).toBe(6); // Sunday
    expect(weekdayIndex("2026-12-21")).toBe(0); // Monday
  });

  it("produces the demo ledger anchored to today", () => {
    const demo = createDemoSnapshot(NOW);
    expect(demo.isDemo).toBe(true);
    expect(demo.presets).toHaveLength(12);
    expect(demo.settings.monthlyBudgetCents).toBe(420_000);
    expect(demo.transactions.length).toBeGreaterThan(50);
    expect(demo.transactions.every((entry) => entry.occurredOn <= TODAY)).toBe(true);
    expect(demo.transactions.every((entry) => entry.note.trim().length > 0)).toBe(true);
    expect(monthKeyOf(demo.transactions[demo.transactions.length - 1].occurredOn)).toBe("2026-07");
    const presetMap = new Map(demo.presets.map((preset) => [preset.id, preset]));
    for (const entry of demo.transactions) {
      if (entry.presetId) expect(presetMap.get(entry.presetId)?.kind).toBe(entry.kind);
    }
    // Sorted newest first
    expect(demo.transactions[0].occurredOn >= demo.transactions[1].occurredOn).toBe(true);
  });
});

describe("monthSummary", () => {
  const entries = [
    tx("1", "income", 100_000, "Salary", "2026-12-01"),
    tx("2", "expense", 20_000, "Dining", "2026-12-05"),
    tx("3", "expense", 10_000, "Dining", "2026-12-19"),
    tx("4", "income", 80_000, "Salary", "2026-11-10"),
    tx("5", "expense", 15_000, "Dining", "2026-11-12"),
    tx("6", "expense", 5_000, "Dining", "2026-11-19"),
    tx("7", "expense", 50_000, "Housing", "2026-11-25"), // after the same-day cutoff
    tx("8", "expense", 7_000, "Dining", "2026-10-15"),
    tx("9", "expense", 99_000, "Dining", "2026-12-25"), // future, ignored
  ];
  const summary = monthSummary(entries, { ...DEFAULT_SETTINGS, monthlyBudgetCents: 100_000 }, NOW);

  it("computes month-to-date totals and compares with the same stretch last month", () => {
    expect(summary.income).toBe(100_000);
    expect(summary.expense).toBe(30_000);
    expect(summary.net).toBe(70_000);
    expect(summary.prevIncome).toBe(80_000);
    expect(summary.prevExpense).toBe(20_000);
    expect(summary.prevNet).toBe(60_000);
    expect(summary.incomeChange).toBeCloseTo(25, 5);
    expect(summary.expenseChange).toBeCloseTo(50, 5);
    expect(summary.savingsRate).toBeCloseTo(70, 5);
    expect(summary.totalCount).toBe(3);
  });

  it("computes budget pace and projections", () => {
    expect(summary.daysElapsed).toBe(20);
    expect(summary.daysInMonth).toBe(31);
    expect(summary.budgetPct).toBeCloseTo(30, 5);
    expect(summary.budgetLeftCents).toBe(70_000);
    expect(summary.overBudget).toBe(false);
    expect(summary.avgDailySpend).toBe(1_500);
    expect(summary.projectedSpend).toBe(46_500);
    expect(summary.projectedVsBudgetPct).toBeCloseTo(-53.5, 5);
  });

  it("handles a missing budget gracefully", () => {
    const noBudget = monthSummary(entries, { ...DEFAULT_SETTINGS, monthlyBudgetCents: 0 }, NOW);
    expect(noBudget.budgetPct).toBe(0);
    expect(noBudget.projectedVsBudgetPct).toBeNull();
    expect(noBudget.overBudget).toBe(false);
  });
});

describe("series, ranges and totals", () => {
  it("computes totals and percentage change", () => {
    expect(totalsOf([tx("1", "income", 10_000, "Salary", "2026-12-01"), tx("2", "expense", 4_000, "Dining", "2026-12-02")])).toMatchObject({
      income: 10_000,
      expense: 4_000,
      net: 6_000,
      count: 2,
      savingsRate: 60,
    });
    expect(changePct(120, 100)).toBeCloseTo(20, 5);
    expect(changePct(80, 100)).toBeCloseTo(-20, 5);
    expect(changePct(0, 0)).toBe(0);
    expect(changePct(50, 0)).toBeNull();
  });

  it("builds monthly series and cumulative balance history", () => {
    const entries = [
      tx("0", "income", 100_000, "Salary", "2026-06-15"), // before the 6-month window
      tx("1", "expense", 10_000, "Dining", "2026-07-10"),
      tx("2", "income", 50_000, "Salary", "2026-08-01"),
      tx("3", "expense", 20_000, "Dining", "2026-12-18"),
    ];
    const keys = lastMonthKeys(6, NOW);
    const series = monthSeries(entries, keys);
    expect(series).toHaveLength(6);
    expect(series[0]).toMatchObject({ key: "2026-07", income: 0, expense: 10_000, net: -10_000 });
    expect(series[1]).toMatchObject({ key: "2026-08", income: 50_000, expense: 0, net: 50_000 });
    expect(series[5]).toMatchObject({ key: "2026-12", income: 0, expense: 20_000, net: -20_000 });

    const history = balanceHistory(entries, 6, NOW);
    expect(history.map((point) => point.balance)).toEqual([90_000, 140_000, 140_000, 140_000, 140_000, 120_000]);
  });

  it("resolves insight ranges with comparable previous periods", () => {
    const three = rangeFor("3m", [], NOW);
    expect(three).toMatchObject({
      start: "2026-10-01",
      end: TODAY,
      prevStart: "2026-07-01",
      prevEnd: "2026-09-30",
      months: ["2026-10", "2026-11", "2026-12"],
    });

    const six = rangeFor("6m", [], NOW);
    expect(six.start).toBe("2026-07-01");
    expect(six.prevStart).toBe("2026-01-01");
    expect(six.prevEnd).toBe("2026-06-30");
    expect(six.months).toHaveLength(6);

    const twelve = rangeFor("12m", [], NOW);
    expect(twelve.start).toBe("2026-01-01");
    expect(twelve.prevStart).toBe("2025-01-01");
    expect(twelve.prevEnd).toBe("2025-12-31");
    expect(twelve.months).toHaveLength(12);

    const all = rangeFor("all", [tx("1", "expense", 100, "Dining", "2026-05-04")], NOW);
    expect(all.prevStart).toBeNull();
    expect(all.start).toBe("2026-05-04");
    expect(all.months[0]).toBe("2026-05");
  });

  it("computes period stats and averages per month", () => {
    const entries = [
      tx("1", "income", 300_000, "Salary", "2026-12-01"),
      tx("2", "expense", 100_000, "Dining", "2026-12-02"),
      tx("3", "income", 200_000, "Salary", "2026-11-01"),
      tx("4", "expense", 80_000, "Dining", "2026-11-02"),
      tx("5", "expense", 200_000, "Dining", "2026-09-15"), // previous period
    ];
    const range = rangeFor("3m", entries, NOW);
    const stats = periodStats(entries, range);
    expect(stats.current.income).toBe(500_000);
    expect(stats.current.expense).toBe(180_000);
    expect(stats.current.net).toBe(320_000);
    expect(stats.previous.expense).toBe(200_000);
    expect(stats.expenseChange).toBeCloseTo(-10, 5);
    expect(stats.incomeChange).toBeNull(); // previous period had no income
    expect(stats.avgMonthlyIncome).toBe(166_667);
    expect(stats.avgMonthlyExpense).toBe(60_000);
    expect(stats.avgMonthlyNet).toBe(106_667);
  });

  it("filters ranges inclusively and builds daily spend series", () => {
    const entries = [
      tx("1", "expense", 100, "Dining", "2026-12-18"),
      tx("2", "expense", 200, "Dining", "2026-12-19"),
      tx("3", "income", 500, "Salary", "2026-12-19"),
      tx("4", "expense", 50, "Dining", "2026-12-20"),
    ];
    expect(inRange(entries, "2026-12-19", TODAY)).toHaveLength(3);
    const daily = dailySpend(entries, 4, NOW);
    expect(daily.map((day) => day.date)).toEqual(["2026-12-17", "2026-12-18", "2026-12-19", TODAY]);
    expect(daily.map((day) => day.total)).toEqual([0, 100, 200, 50]);
  });
});

describe("breakdowns and item stats", () => {
  const entries = [
    tx("1", "expense", 1_150, "Dining", "2026-12-01", "p-coffee"),
    tx("2", "expense", 575, "Dining", "2026-12-02", "p-coffee"),
    tx("3", "expense", 575, "Dining", "2026-12-03", "p-coffee"),
    tx("4", "expense", 12_000, "Groceries", "2026-12-04", null),
    tx("5", "expense", 10_000, "Dining", "2026-11-10", "p-coffee"),
    tx("6", "expense", 6_000, "Groceries", "2026-11-11", null),
    tx("7", "income", 100_000, "Salary", "2026-12-05", "p-pay"),
    tx("8", "income", 20_000, "Freelance", "2026-12-06", null),
    tx("9", "income", 80_000, "Salary", "2026-11-06", "p-pay"),
  ];
  const currentStart = "2026-12-01";
  const currentEnd = TODAY;
  const previousStart = "2026-11-01";
  const previousEnd = "2026-11-30";

  it("breaks down categories with share and previous-period change", () => {
    const categories = categoryBreakdown(entries, "expense", currentStart, currentEnd, previousStart, previousEnd);
    expect(categories.map((item) => item.category)).toEqual(["Groceries", "Dining"]);
    const groceries = categories[0];
    expect(groceries.total).toBe(12_000);
    expect(groceries.count).toBe(1);
    expect(groceries.share).toBeCloseTo(83.92, 2);
    expect(groceries.change).toBeCloseTo(100, 5);
    const dining = categories[1];
    expect(dining.total).toBe(2_300);
    expect(dining.count).toBe(3);
    expect(dining.share).toBeCloseTo(16.08, 2);
    expect(dining.change).toBeCloseTo(-77, 5);
  });

  it("groups item stats by preset, falling back to category for entries without one", () => {
    const items = itemStats(entries, [coffeePreset, payPreset], "expense", currentStart, currentEnd, previousStart, previousEnd, "presets");
    expect(items.map((item) => item.key)).toEqual(["category:Groceries", "preset:p-coffee"]);
    const coffee = items[1];
    expect(coffee).toMatchObject({ label: "Morning Coffee", sublabel: "Dining", count: 3, total: 2_300, average: 767, isPreset: true });
    expect(coffee.share).toBeCloseTo(16.08, 2);
    expect(coffee.change).toBeCloseTo(-77, 5);
    expect(items[0]).toMatchObject({ label: "Groceries", sublabel: "No preset", isPreset: false, count: 1, total: 12_000 });
    expect(items[0].change).toBeCloseTo(100, 5);

    const byCategory = itemStats(entries, [coffeePreset, payPreset], "expense", currentStart, currentEnd, previousStart, previousEnd, "categories");
    expect(byCategory.map((item) => item.key)).toEqual(["category:Groceries", "category:Dining"]);
    expect(byCategory[1]).toMatchObject({ count: 3, total: 2_300 });
    expect(byCategory[1].share).toBeCloseTo(16.08, 2);

    const income = itemStats(entries, [coffeePreset, payPreset], "income", currentStart, currentEnd, previousStart, previousEnd, "presets");
    expect(income.map((item) => item.key)).toEqual(["preset:p-pay", "category:Freelance"]);
    expect(income[0]).toMatchObject({ label: "Weekly Pay", count: 1, total: 100_000, isPreset: true });
  });

  it("keeps only the biggest expense per preset or category for the largest-expenses list", () => {
    const entries = [
      tx("1", "expense", 185_000, "Housing", "2026-12-01", "p-rent"),
      tx("2", "expense", 185_000, "Housing", "2026-11-01", "p-rent"),
      tx("3", "expense", 185_000, "Housing", "2026-10-01", "p-rent"),
      tx("4", "expense", 14_600, "Travel", "2026-10-21"),
      tx("5", "expense", 9_000, "Travel", "2026-11-21"),
      tx("6", "expense", 8_000, "Dining", "2026-12-02", "p-coffee"),
      tx("7", "income", 99_000, "Salary", "2026-12-01", "p-pay"),
    ];
    const presets = [{ ...coffeePreset, id: "p-rent", name: "Monthly Rent", category: "Housing" }, coffeePreset];
    const list = biggestExpenses(entries, presets, "2026-10-01", TODAY, 5);
    expect(list.map((item) => item.transaction.id)).toEqual(["1", "4", "6"]);
    expect(list[0].preset?.name).toBe("Monthly Rent");
    expect(list[1].preset).toBeUndefined();
    expect(biggestExpenses(entries, presets, "2026-10-01", TODAY, 2)).toHaveLength(2);
  });

  it("does not depend on old preset fields after a preset is deleted", () => {
    const deleted = entries.map((entry) => (entry.presetId === "p-coffee" ? { ...entry, presetId: null } : entry));
    const items = itemStats(deleted, [payPreset], "expense", currentStart, currentEnd, null, null, "presets");
    expect(items).toHaveLength(2); // both Dining and Groceries fall back to category
    expect(items.find((item) => item.label === "Dining")?.count).toBe(3);
  });
});

describe("weekday stats and insights", () => {
  it("buckets expenses by weekday", () => {
    const entries = [
      tx("1", "expense", 1_000, "Dining", "2026-12-07"), // Monday
      tx("2", "expense", 2_000, "Dining", "2026-12-14"), // Monday
      tx("3", "expense", 5_000, "Dining", "2026-12-19"), // Saturday
      tx("4", "income", 9_000, "Salary", "2026-12-19"), // ignored
    ];
    const stats = weekdayStats(entries, "2026-12-01", TODAY);
    expect(stats[0]).toMatchObject({ label: "Mon", total: 3_000, count: 2, average: 1_500 });
    expect(stats[5]).toMatchObject({ label: "Sat", total: 5_000, count: 1 });
    expect(stats[6].total).toBe(0);
    expect(stats.reduce((sum, day) => sum + day.total, 0)).toBe(8_000);
  });

  it("generates smart reads from the sample ledger", () => {
    const snapshot = createDemoSnapshot(NOW);
    const insights = buildInsights(snapshot, NOW);
    expect(insights.length).toBe(3);
    expect(insights.map((insight) => insight.id)).toContain("top-category");
    expect(insights.every((insight) => insight.title.length > 0 && insight.body.length > 0)).toBe(true);
    expect(insights.map((insight) => insight.body).join(" ")).toContain("$");
  });

  it("computes trailing averages from the last three complete months", () => {
    const lastMonth = addMonthsISO("2026-12-01", -1); // Nov 1
    const entries = [
      tx("1", "income", 300_000, "Salary", lastMonth),
      tx("2", "expense", 100_000, "Housing", lastMonth),
      tx("3", "income", 300_000, "Salary", addMonthsISO("2026-12-01", -2)),
      tx("4", "expense", 150_000, "Housing", addMonthsISO("2026-12-01", -2)),
      tx("5", "income", 300_000, "Salary", addMonthsISO("2026-12-01", -3)),
      tx("6", "expense", 200_000, "Housing", addMonthsISO("2026-12-01", -3)),
      tx("7", "income", 999_000, "Salary", "2026-12-05"), // current month excluded
    ];
    const averages = trailingAverages(entries, NOW);
    expect(averages).toEqual({ income: 300_000, expense: 150_000, monthsUsed: 3 });
  });

  it("computes year-to-date profit", () => {
    const snapshot = createDemoSnapshot(NOW) as Snapshot;
    const ytd = ytdProfit(snapshot.transactions, NOW);
    expect(ytd.start).toBe("2026-01-01");
    expect(ytd.end).toBe(TODAY);
    expect(ytd.income).toBeGreaterThan(ytd.expense);
    expect(ytd.profit).toBe(ytd.income - ytd.expense);
  });
});
