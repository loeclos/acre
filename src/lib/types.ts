export type TxKind = "expense" | "income";

export interface Transaction {
  id: string;
  kind: TxKind;
  amountCents: number;
  category: string;
  note: string;
  presetId: string | null;
  occurredOn: string;
  createdAt: string;
}

export interface TransactionInput {
  kind: TxKind;
  amountCents: number;
  category: string;
  note: string;
  presetId: string | null;
  occurredOn: string;
}

export type AccentKey = "coral" | "citrus" | "moss" | "teal" | "sky" | "indigo" | "rose" | "amber";

export interface Preset {
  id: string;
  name: string;
  kind: TxKind;
  category: string;
  defaultAmountCents: number;
  defaultNote: string;
  icon: string;
  accent: AccentKey;
  createdAt: string;
}

export interface PresetInput {
  name: string;
  kind: TxKind;
  category: string;
  defaultAmountCents: number;
  defaultNote: string;
  icon: string;
  accent: AccentKey;
}

export interface Settings {
  displayName: string;
  currency: string;
  monthlyBudgetCents: number;
}

export interface Goal {
  id: string;
  name: string;
  targetCents: number;
  /** Money already set aside before Acre, plus any manual starting amount. */
  savedCents: number;
  /** Share of all-time profit earmarked for this goal (0–100). */
  profitSharePct: number;
  /** Optional future deadline, YYYY-MM-DD. */
  targetDate: string | null;
  icon: string;
  accent: AccentKey;
  createdAt: string;
}

export interface GoalInput {
  name: string;
  targetCents: number;
  savedCents: number;
  profitSharePct: number;
  targetDate: string | null;
  icon: string;
  accent: AccentKey;
}

export interface Snapshot {
  transactions: Transaction[];
  presets: Preset[];
  goals: Goal[];
  settings: Settings;
  isDemo: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  displayName: "Alex",
  currency: "USD",
  monthlyBudgetCents: 360000,
};

export function isTxKind(value: unknown): value is TxKind {
  return value === "expense" || value === "income";
}
