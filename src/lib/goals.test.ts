import { describe, expect, it } from "vitest";

import { calculateGoalProgress, formatMonths, goalsSummary, monthsUntilDate } from "./goals";
import type { Goal, Transaction } from "./types";

const NOW = new Date(2026, 11, 20, 12, 0, 0); // Dec 20, 2026 local

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "goal-car",
    name: "Buy a car",
    targetCents: 1_400_000,
    savedCents: 200_000,
    profitSharePct: 15,
    targetDate: "2027-12-20",
    icon: "car",
    accent: "coral",
    createdAt: "2026-12-20T09:00:00.000Z",
    ...overrides,
  };
}

function tx(kind: "income" | "expense", amountCents: number, occurredOn: string): Transaction {
  return {
    id: `${kind}-${amountCents}-${occurredOn}`,
    kind,
    amountCents,
    category: kind === "income" ? "Salary" : "Housing",
    note: "",
    presetId: null,
    occurredOn,
    createdAt: `${occurredOn}T12:00:00.000Z`,
  };
}

describe("monthsUntilDate", () => {
  it("counts whole months until a future deadline and clamps to at least one", () => {
    expect(monthsUntilDate(null, NOW)).toBeNull();
    expect(monthsUntilDate("2027-12-20", NOW)).toBe(12);
    expect(monthsUntilDate("2027-01-15", NOW)).toBe(1);
    expect(monthsUntilDate("2026-12-25", NOW)).toBe(1);
    expect(monthsUntilDate("2026-12-20", NOW)).toBe(1);
    expect(monthsUntilDate("2026-12-19", NOW)).toBe(0);
  });
});

describe("calculateGoalProgress", () => {
  it("earmarks a share of all-time profit and adds it to what is already saved", () => {
    const progress = calculateGoalProgress(goal(), 10_000_000, 500_000, NOW);
    expect(progress.allocatedFromProfitCents).toBe(1_500_000);
    expect(progress.currentCents).toBe(1_700_000);
    expect(progress.remainingCents).toBe(0);
    expect(progress.funded).toBe(true);
    expect(progress.progressPct).toBeCloseTo(121.428, 2);
    expect(progress.monthlyContributionCents).toBe(75_000);
    expect(progress.monthsToGoal).toBe(0);
    expect(progress.monthsUntilTarget).toBe(12);
    expect(progress.onTrack).toBe(true);
  });

  it("calculates remaining amount, ETA and whether a deadline is on track", () => {
    const progress = calculateGoalProgress(
      goal({ targetCents: 5_000_000, savedCents: 0, profitSharePct: 10, targetDate: "2027-12-20" }),
      10_000_000,
      500_000,
      NOW,
    );
    expect(progress.allocatedFromProfitCents).toBe(1_000_000);
    expect(progress.currentCents).toBe(1_000_000);
    expect(progress.remainingCents).toBe(4_000_000);
    expect(progress.funded).toBe(false);
    expect(progress.monthlyContributionCents).toBe(50_000);
    expect(progress.monthsToGoal).toBe(80);
    expect(progress.requiredMonthlyCents).toBe(333_334);
    expect(progress.onTrack).toBe(false);
  });

  it("marks a deadline on track when the monthly profit share covers the requirement", () => {
    const progress = calculateGoalProgress(
      goal({ targetCents: 500_000, savedCents: 0, profitSharePct: 20, targetDate: "2027-06-20" }),
      2_000_000,
      1_000_000,
      NOW,
    );
    // 20% of 2,000,000 = 400,000 allocated; 100,000 remaining over 6 months needs 16,667.
    expect(progress.allocatedFromProfitCents).toBe(400_000);
    expect(progress.remainingCents).toBe(100_000);
    expect(progress.requiredMonthlyCents).toBe(16_667);
    expect(progress.monthlyContributionCents).toBe(200_000);
    expect(progress.onTrack).toBe(true);
  });

  it("returns no deadline status and an ETA when targetDate is empty", () => {
    const progress = calculateGoalProgress(goal({ targetDate: null, targetCents: 3_000_000, savedCents: 0 }), 10_000_000, 500_000, NOW);
    expect(progress.onTrack).toBeNull();
    expect(progress.monthsUntilTarget).toBeNull();
    expect(progress.requiredMonthlyCents).toBeNull();
    expect(progress.monthsToGoal).toBe(20); // 1,500,000 remaining / 75,000 per month
  });

  it("marks an unfunded goal with a passed deadline as behind", () => {
    const progress = calculateGoalProgress(goal({ targetDate: "2026-01-01", savedCents: 0, targetCents: 5_000_000 }), 10_000_000, 500_000, NOW);
    expect(progress.monthsUntilTarget).toBe(0);
    expect(progress.onTrack).toBe(false);
    expect(progress.requiredMonthlyCents).toBe(progress.remainingCents);
  });

  it("handles a zero profit share or no profit without dividing by zero", () => {
    const noShare = calculateGoalProgress(goal({ profitSharePct: 0, savedCents: 0 }), 10_000_000, 500_000, NOW);
    expect(noShare.allocatedFromProfitCents).toBe(0);
    expect(noShare.monthlyContributionCents).toBe(0);
    expect(noShare.monthsToGoal).toBeNull();

    const noProfit = calculateGoalProgress(goal({ savedCents: 0 }), 0, 0, NOW);
    expect(noProfit.currentCents).toBe(0);
    expect(noProfit.progressPct).toBe(0);
    expect(noProfit.monthsToGoal).toBeNull();
  });
});

describe("goalsSummary", () => {
  const transactions = [
    tx("income", 6_000_000, "2026-10-01"),
    tx("income", 6_000_000, "2026-11-01"),
    tx("income", 6_000_000, "2026-12-05"),
    tx("expense", 2_000_000, "2026-12-06"),
  ];
  const goals = [
    goal({ id: "a", profitSharePct: 15 }),
    goal({ id: "b", name: "Emergency fund", targetCents: 600_000, savedCents: 150_000, profitSharePct: 10, targetDate: null, icon: "shield", accent: "moss" }),
    goal({ id: "c", name: "Japan trip", targetCents: 3_500_000, savedCents: 0, profitSharePct: 5, targetDate: "2027-06-20", icon: "plane", accent: "citrus" }),
  ];

  it("totals targets, tracked amounts, remaining amounts and profit shares", () => {
    const summary = goalsSummary(goals, transactions, NOW);
    expect(summary.totalProfitCents).toBe(18_000_000); // profit entries only, not spending
    expect(summary.totalSharePct).toBe(30);
    expect(summary.unallocatedPct).toBe(70);
    expect(summary.overAllocated).toBe(false);
    expect(summary.totalAllocatedFromProfitCents).toBe(5_400_000);
    expect(summary.totalSavedCents).toBe(350_000);
    expect(summary.totalCurrentCents).toBe(5_750_000);
    expect(summary.totalTargetCents).toBe(5_500_000);
    expect(summary.totalRemainingCents).toBe(2_600_000); // only the Japan trip is still short
    expect(summary.fundedCount).toBe(2);
    expect(summary.goals[2].monthsToGoal).toBe(13); // 2,600,000 remaining / 200,000 per month
  });

  it("flags over-allocation when shares add up to more than 100%", () => {
    const summary = goalsSummary(
      [goal({ id: "a", profitSharePct: 60 }), goal({ id: "b", profitSharePct: 50 })],
      transactions,
      NOW,
    );
    expect(summary.totalSharePct).toBe(110);
    expect(summary.unallocatedPct).toBe(0);
    expect(summary.overAllocated).toBe(true);
  });

  it("is empty and safe without goals", () => {
    const summary = goalsSummary([], transactions, NOW);
    expect(summary.goals).toHaveLength(0);
    expect(summary.totalSharePct).toBe(0);
    expect(summary.unallocatedPct).toBe(100);
    expect(summary.overAllocated).toBe(false);
  });

  it("counts only positive shares and clamps invalid values when totalling", () => {
    const summary = goalsSummary(
      [goal({ id: "a", profitSharePct: 150 }), goal({ id: "b", profitSharePct: -5 })],
      transactions,
      NOW,
    );
    expect(summary.totalSharePct).toBe(100);
    expect(summary.overAllocated).toBe(false);
    expect(summary.goals[0].allocatedFromProfitCents).toBe(18_000_000);
    expect(summary.goals[1].allocatedFromProfitCents).toBe(0);
  });
});

describe("formatMonths", () => {
  it("formats compact month durations", () => {
    expect(formatMonths(null)).toBe("—");
    expect(formatMonths(0)).toBe("Now");
    expect(formatMonths(1)).toBe("1 mo");
    expect(formatMonths(11)).toBe("11 mo");
    expect(formatMonths(12)).toBe("1 yr");
    expect(formatMonths(14)).toBe("1 yr 2 mo");
    expect(formatMonths(24)).toBe("2 yr");
  });
});
