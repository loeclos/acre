import { describe, expect, it } from "vitest";

import { buildForecast, calculateRecurring, frequencyLabel, type ForecastInput } from "./forecast";

const now = new Date(2026, 11, 20, 12, 0, 0); // Sunday, December 20, 2026 (local time)

const baseInput: ForecastInput = {
  startingBalanceCents: 100_000,
  monthlyIncomeCents: 500_000,
  monthlyExpenseCents: 300_000,
  incomeGrowthPct: 0,
  expenseGrowthPct: 0,
  horizonMonths: 3,
  oneOffLabel: "Trip",
  oneOffCents: 100_000,
  oneOffMonth: 2,
};

describe("buildForecast", () => {
  it("projects balance, net and summary with a one-off expense", () => {
    const { points, summary } = buildForecast(baseInput, now);
    expect(points).toHaveLength(3);
    expect(points.map((point) => point.netCents)).toEqual([200_000, 100_000, 200_000]);
    expect(points.map((point) => point.endingBalanceCents)).toEqual([300_000, 400_000, 600_000]);
    expect(points[1].oneOffCents).toBe(100_000);
    expect(points[0].monthKey).toBe("2027-01");
    expect(points[2].monthKey).toBe("2027-03");

    expect(summary.endingBalanceCents).toBe(600_000);
    expect(summary.totalIncomeCents).toBe(1_500_000);
    expect(summary.totalExpenseCents).toBe(1_000_000);
    expect(summary.totalOneOffCents).toBe(100_000);
    expect(summary.netChangeCents).toBe(500_000);
    expect(summary.avgMonthlyNetCents).toBe(166_667);
    expect(summary.firstSurplusMonth).toBe(1);
    expect(summary.savingsRatePct).toBeCloseTo(33.333, 2);
    expect(summary.lowestBalanceCents).toBe(100_000);
  });

  it("applies growth once per year, not once per month", () => {
    const { points } = buildForecast(
      {
        ...baseInput,
        startingBalanceCents: 0,
        monthlyIncomeCents: 100_000,
        monthlyExpenseCents: 0,
        incomeGrowthPct: 10,
        oneOffCents: 0,
        horizonMonths: 14,
      },
      now,
    );
    expect(points[0].incomeCents).toBe(100_000);
    expect(points[10].incomeCents).toBe(100_000);
    expect(points[11].incomeCents).toBe(100_000); // month 12 is still year one
    expect(points[12].incomeCents).toBe(110_000); // month 13 steps up 10%
    expect(points[13].incomeCents).toBe(110_000);
  });

  it("handles drawing down into negative balance", () => {
    const { points, summary } = buildForecast(
      {
        ...baseInput,
        startingBalanceCents: 50_000,
        monthlyIncomeCents: 0,
        monthlyExpenseCents: 100_000,
        oneOffCents: 0,
        horizonMonths: 2,
      },
      now,
    );
    expect(points.map((point) => point.endingBalanceCents)).toEqual([-50_000, -150_000]);
    expect(summary.lowestBalanceCents).toBe(-150_000);
    expect(summary.firstSurplusMonth).toBeNull();
    expect(summary.savingsRatePct).toBe(0);
  });

  it("ignores a one-off outside the horizon and clamps bad inputs", () => {
    const { points } = buildForecast({ ...baseInput, oneOffMonth: 9, horizonMonths: 0 }, now);
    expect(points).toHaveLength(1);
    expect(points[0].oneOffCents).toBe(0);
    expect(points[0].incomeCents).toBe(500_000);
  });
});

describe("calculateRecurring", () => {
  it("counts every calendar day across a month boundary", () => {
    const result = calculateRecurring(
      { kind: "expense", label: "Coffee", amountCents: 100, frequency: "daily", horizonMonths: 1, growthPct: 0 },
      now,
    );
    expect(result.occurrences).toBe(31); // Dec 20 → Jan 19 inclusive
    expect(result.totalCents).toBe(3_100);
    expect(result.perMonthCents).toBe(3_100);
    expect(result.firstYearCents).toBe(3_100);
  });

  it("counts weekdays only", () => {
    const monday = new Date(2026, 11, 21, 12, 0, 0);
    const result = calculateRecurring(
      { kind: "expense", label: "Lunch", amountCents: 500, frequency: "weekdays", horizonMonths: 1, growthPct: 0 },
      monday,
    );
    expect(result.occurrences).toBe(23); // Dec 21 → Jan 20 inclusive, weekdays only
    expect(result.totalCents).toBe(11_500);
  });

  it("counts weekly and biweekly repeats from today", () => {
    const weekly = calculateRecurring(
      { kind: "expense", label: "Gym", amountCents: 1_000, frequency: "weekly", horizonMonths: 3, growthPct: 0 },
      now,
    );
    expect(weekly.occurrences).toBe(13); // Dec 20 … Mar 14, Mar 20 is excluded
    expect(weekly.totalCents).toBe(13_000);

    const biweekly = calculateRecurring(
      { kind: "income", label: "Pay", amountCents: 1_000, frequency: "biweekly", horizonMonths: 2, growthPct: 0 },
      now,
    );
    expect(biweekly.occurrences).toBe(5); // Dec 20, Jan 3, Jan 17, Jan 31, Feb 14
  });

  it("clamps monthly repeats to the last day of shorter months", () => {
    const jan31 = new Date(2026, 0, 31, 12, 0, 0);
    const result = calculateRecurring(
      { kind: "expense", label: "Rent", amountCents: 1_000, frequency: "monthly", horizonMonths: 3, growthPct: 0 },
      jan31,
    );
    expect(result.occurrences).toBe(3); // Jan 31, Feb 28, Mar 31 — Apr 30 is the exclusive end
    expect(result.totalCents).toBe(3_000);
  });

  it("applies yearly growth and counts yearly repeats", () => {
    const result = calculateRecurring(
      { kind: "income", label: "Dividend", amountCents: 1_000, frequency: "yearly", horizonMonths: 24, growthPct: 10 },
      now,
    );
    expect(result.occurrences).toBe(2);
    expect(result.totalCents).toBe(2_100);
    expect(result.firstYearCents).toBe(1_000);
    expect(result.perMonthCents).toBe(88);
    expect(result.perYearCents).toBe(1_050);
  });

  it("handles zero amounts safely and labels frequencies", () => {
    const result = calculateRecurring(
      { kind: "expense", label: "", amountCents: 0, frequency: "daily", horizonMonths: 6, growthPct: 0 },
      now,
    );
    expect(result.totalCents).toBe(0);
    expect(result.occurrences).toBeGreaterThan(150);
    expect(frequencyLabel("biweekly")).toBe("Every 2 weeks");
  });
});
