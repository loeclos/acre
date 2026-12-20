import { todayISO } from "./date";
import { totalsOf, trailingAverages } from "./stats";
import type { Goal, Snapshot, Transaction } from "./types";

export interface GoalProgress {
  goal: Goal;
  allocatedFromProfitCents: number;
  currentCents: number;
  remainingCents: number;
  progressPct: number;
  funded: boolean;
  monthlyProfitAverageCents: number;
  monthlyContributionCents: number;
  monthsToGoal: number | null;
  monthsUntilTarget: number | null;
  requiredMonthlyCents: number | null;
  onTrack: boolean | null;
}

export interface GoalsSummary {
  goals: GoalProgress[];
  totalProfitCents: number;
  totalTargetCents: number;
  totalCurrentCents: number;
  totalRemainingCents: number;
  totalAllocatedFromProfitCents: number;
  totalSavedCents: number;
  totalSharePct: number;
  unallocatedPct: number;
  overAllocated: boolean;
  fundedCount: number;
}

function safeNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Whole months between now and a future deadline (at least 1 for a future/current date). */
export function monthsUntilDate(targetDate: string | null, now = new Date()): number | null {
  if (!targetDate) return null;
  const today = todayISO(now);
  if (targetDate < today) return 0;
  const [year, month] = targetDate.split("-").map(Number);
  const raw = (year - now.getFullYear()) * 12 + (month - (now.getMonth() + 1));
  return Math.max(1, raw);
}

/**
 * Progress for one goal. The share of all-time profit is computed from logged profit
 * entries (income), added to any amount already saved toward the goal.
 */
export function calculateGoalProgress(
  goal: Goal,
  allTimeProfitCents: number,
  monthlyProfitAverageCents: number,
  now = new Date(),
): GoalProgress {
  const targetCents = safeNonNegative(goal.targetCents);
  const savedCents = safeNonNegative(goal.savedCents);
  const sharePct = Math.min(100, Math.max(0, Number.isFinite(goal.profitSharePct) ? goal.profitSharePct : 0));
  const profit = safeNonNegative(allTimeProfitCents);
  const monthlyProfit = safeNonNegative(monthlyProfitAverageCents);

  const allocatedFromProfitCents = Math.round((profit * sharePct) / 100);
  const currentCents = savedCents + allocatedFromProfitCents;
  const remainingCents = Math.max(0, targetCents - currentCents);
  const progressPct = targetCents > 0 ? (currentCents / targetCents) * 100 : 0;
  const funded = targetCents > 0 && currentCents >= targetCents;
  const monthlyContributionCents = Math.round((monthlyProfit * sharePct) / 100);

  const monthsToGoal =
    remainingCents <= 0 ? 0 : monthlyContributionCents > 0 ? Math.ceil(remainingCents / monthlyContributionCents) : null;
  const monthsUntilTarget = monthsUntilDate(goal.targetDate, now);
  const requiredMonthlyCents =
    monthsUntilTarget === null ? null : remainingCents <= 0 ? 0 : monthsUntilTarget > 0 ? Math.ceil(remainingCents / monthsUntilTarget) : remainingCents;
  const onTrack =
    monthsUntilTarget === null ? null : funded ? true : monthsUntilTarget > 0 && monthlyContributionCents >= (requiredMonthlyCents ?? Infinity);

  return {
    goal,
    allocatedFromProfitCents,
    currentCents,
    remainingCents,
    progressPct,
    funded,
    monthlyProfitAverageCents: monthlyProfit,
    monthlyContributionCents,
    monthsToGoal,
    monthsUntilTarget,
    requiredMonthlyCents,
    onTrack,
  };
}

export function goalsSummary(goals: Goal[], transactions: Transaction[], now = new Date()): GoalsSummary {
  const allTimeProfitCents = totalsOf(transactions).income;
  const monthlyProfitAverageCents = trailingAverages(transactions, now).income;
  const progress = goals.map((goal) => calculateGoalProgress(goal, allTimeProfitCents, monthlyProfitAverageCents, now));
  const totalShareRaw = goals.reduce((sum, goal) => sum + Math.min(100, Math.max(0, Number.isFinite(goal.profitSharePct) ? goal.profitSharePct : 0)), 0);
  const totalSharePct = Math.round(totalShareRaw * 100) / 100;

  return {
    goals: progress,
    totalProfitCents: allTimeProfitCents,
    totalTargetCents: progress.reduce((sum, item) => sum + item.goal.targetCents, 0),
    totalCurrentCents: progress.reduce((sum, item) => sum + item.currentCents, 0),
    totalRemainingCents: progress.reduce((sum, item) => sum + item.remainingCents, 0),
    totalAllocatedFromProfitCents: progress.reduce((sum, item) => sum + item.allocatedFromProfitCents, 0),
    totalSavedCents: progress.reduce((sum, item) => sum + item.goal.savedCents, 0),
    totalSharePct,
    unallocatedPct: Math.max(0, Math.round((100 - totalSharePct) * 100) / 100),
    overAllocated: totalSharePct > 100.0001,
    fundedCount: progress.filter((item) => item.funded).length,
  };
}

export function goalsForSnapshot(snapshot: Snapshot, now = new Date()): GoalsSummary {
  return goalsSummary(snapshot.goals, snapshot.transactions, now);
}

/** Compact human wording for a number of months, e.g. 14 -> "1 yr 2 mo". */
export function formatMonths(months: number | null): string {
  if (months === null) return "—";
  if (months <= 0) return "Now";
  if (months < 12) return `${months} mo`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0 ? `${years} yr` : `${years} yr ${rest} mo`;
}
