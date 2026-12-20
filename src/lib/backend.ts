import { invoke } from "@tauri-apps/api/core";
import { getAccent, ACCENT_KEYS, PRESET_ICON_KEYS, categoriesFor } from "./constants";
import { createDemoSnapshot } from "./demo";
import { CURRENCIES } from "./money";
import {
  DEFAULT_SETTINGS,
  isTxKind,
  type AccentKey,
  type Goal,
  type GoalInput,
  type Preset,
  type PresetInput,
  type Settings,
  type Snapshot,
  type Transaction,
  type TransactionInput,
  type TxKind,
} from "./types";

const STORAGE_KEY = "acre.preview.v1";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function sortSnapshot(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    transactions: [...snapshot.transactions].sort(
      (a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt),
    ),
    presets: [...snapshot.presets].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    goals: [...(snapshot.goals ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

function normalizeSnapshot(value: unknown): Snapshot {
  if (!value || typeof value !== "object") throw new Error("The ledger file could not be read.");
  const raw = value as Partial<Snapshot>;
  const settings = { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) };
  const snapshot: Snapshot = {
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    presets: Array.isArray(raw.presets) ? raw.presets : [],
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    settings: {
      displayName: typeof settings.displayName === "string" ? settings.displayName : DEFAULT_SETTINGS.displayName,
      currency: typeof settings.currency === "string" ? settings.currency : DEFAULT_SETTINGS.currency,
      monthlyBudgetCents:
        typeof settings.monthlyBudgetCents === "number" && Number.isFinite(settings.monthlyBudgetCents)
          ? Math.max(0, Math.round(settings.monthlyBudgetCents))
          : DEFAULT_SETTINGS.monthlyBudgetCents,
    },
    isDemo: Boolean(raw.isDemo),
  };
  return sortSnapshot(snapshot);
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function validateTransactionInput(input: TransactionInput): TransactionInput {
  if (!isTxKind(input.kind)) throw new Error("Choose spend or profit.");
  if (!Number.isFinite(input.amountCents) || Math.round(input.amountCents) <= 0) {
    throw new Error("Enter an amount greater than zero.");
  }
  if (Math.round(input.amountCents) > 999_999_999_999) throw new Error("That amount is too large.");
  if (!ISO_DATE.test(input.occurredOn)) throw new Error("Choose a valid date.");
  const category = input.category.trim() || categoriesFor(input.kind)[0];
  const note = input.note.trim().slice(0, 280);
  return {
    kind: input.kind,
    amountCents: Math.round(input.amountCents),
    category: category.slice(0, 60),
    note,
    presetId: input.presetId || null,
    occurredOn: input.occurredOn,
  };
}

function validatePresetInput(input: PresetInput): PresetInput {
  if (!isTxKind(input.kind)) throw new Error("Choose spend or profit.");
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new Error("Give the preset a name.");
  const accent = ACCENT_KEYS.includes(input.accent) ? input.accent : "moss";
  const icon = (PRESET_ICON_KEYS as readonly string[]).includes(input.icon) ? input.icon : "sparkles";
  const amount = Math.max(0, Math.round(Number.isFinite(input.defaultAmountCents) ? input.defaultAmountCents : 0));
  return {
    name,
    kind: input.kind,
    category: input.category.trim().slice(0, 60) || categoriesFor(input.kind)[0],
    defaultAmountCents: amount,
    defaultNote: input.defaultNote.trim().slice(0, 280),
    icon,
    accent,
  };
}

function validateGoalInput(input: GoalInput): GoalInput {
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new Error("Give the goal a name.");
  const targetCents = Math.round(Number.isFinite(input.targetCents) ? input.targetCents : 0);
  if (targetCents <= 0) throw new Error("Enter a target amount greater than zero.");
  if (targetCents > 999_999_999_999) throw new Error("That target is too large.");
  const savedCents = Math.max(0, Math.round(Number.isFinite(input.savedCents) ? input.savedCents : 0));
  if (savedCents > 999_999_999_999) throw new Error("That saved amount is too large.");
  const rawShare = Number.isFinite(input.profitSharePct) ? input.profitSharePct : 0;
  const profitSharePct = Math.round(Math.min(100, Math.max(0, rawShare)) * 100) / 100;
  const targetDate = input.targetDate && input.targetDate.trim() ? input.targetDate.trim() : null;
  if (targetDate && !ISO_DATE.test(targetDate)) throw new Error("Choose a valid target date or leave it empty.");
  const accent = ACCENT_KEYS.includes(input.accent) ? input.accent : "moss";
  const icon = (PRESET_ICON_KEYS as readonly string[]).includes(input.icon) ? input.icon : "piggy-bank";
  return { name, targetCents, savedCents, profitSharePct, targetDate, icon, accent };
}

function validateSettings(input: Settings): Settings {
  const displayName = input.displayName.trim().slice(0, 40) || "Friend";
  const currency = CURRENCIES.some((item) => item.code === input.currency) ? input.currency : "USD";
  const monthlyBudgetCents = Math.max(
    0,
    Math.round(Number.isFinite(input.monthlyBudgetCents) ? input.monthlyBudgetCents : 0),
  );
  return { displayName, currency, monthlyBudgetCents };
}

function cleanPreset(preset: Preset): Preset {
  return {
    ...preset,
    accent: getAccent(preset.accent).key,
  };
}

// ——— Browser preview adapter (localStorage) ——————————————————————————————————

function readWebSnapshot(): Snapshot {
  if (typeof window === "undefined") return normalizeSnapshot(createDemoSnapshot());
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      return normalizeSnapshot(JSON.parse(stored));
    } catch {
      // Corrupt preview state: fall through to a fresh sample ledger.
    }
  }
  const demo = normalizeSnapshot(createDemoSnapshot());
  writeWebSnapshot(demo);
  return demo;
}

function writeWebSnapshot(snapshot: Snapshot): Snapshot {
  const normalized = sortSnapshot(snapshot);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      throw new Error("The browser could not save your ledger. Local storage may be full.");
    }
  }
  return normalized;
}

function resolvePresetId(presets: Preset[], presetId: string | null, kind: TxKind): string | null {
  if (!presetId) return null;
  const preset = presets.find((item) => item.id === presetId);
  return preset && preset.kind === kind ? presetId : null;
}

function webCreateTransaction(input: TransactionInput): Snapshot {
  const snapshot = readWebSnapshot();
  const clean = validateTransactionInput(input);
  const transaction: Transaction = {
    id: makeId("tx"),
    ...clean,
    presetId: resolvePresetId(snapshot.presets, clean.presetId, clean.kind),
    createdAt: new Date().toISOString(),
  };
  return writeWebSnapshot({ ...snapshot, transactions: [transaction, ...snapshot.transactions] });
}

function webUpdateTransaction(id: string, input: TransactionInput): Snapshot {
  const snapshot = readWebSnapshot();
  const existing = snapshot.transactions.find((transaction) => transaction.id === id);
  if (!existing) throw new Error("That entry no longer exists.");
  const clean = validateTransactionInput(input);
  return writeWebSnapshot({
    ...snapshot,
    transactions: snapshot.transactions.map((transaction) =>
      transaction.id === id
        ? { ...transaction, ...clean, presetId: resolvePresetId(snapshot.presets, clean.presetId, clean.kind) }
        : transaction,
    ),
  });
}

function webDeleteTransaction(id: string): Snapshot {
  const snapshot = readWebSnapshot();
  return writeWebSnapshot({
    ...snapshot,
    transactions: snapshot.transactions.filter((transaction) => transaction.id !== id),
  });
}

function webCreatePreset(input: PresetInput): Snapshot {
  const snapshot = readWebSnapshot();
  const clean = validatePresetInput(input);
  const preset: Preset = {
    id: makeId("preset"),
    ...clean,
    createdAt: new Date().toISOString(),
  };
  return writeWebSnapshot({ ...snapshot, presets: [...snapshot.presets, preset] });
}

function webUpdatePreset(id: string, input: PresetInput): Snapshot {
  const snapshot = readWebSnapshot();
  if (!snapshot.presets.some((preset) => preset.id === id)) throw new Error("That preset no longer exists.");
  const clean = validatePresetInput(input);
  return writeWebSnapshot({
    ...snapshot,
    presets: snapshot.presets.map((preset) => (preset.id === id ? { ...preset, ...clean } : preset)),
    // If a preset switches between spend and profit, unlink entries of the other kind.
    transactions: snapshot.transactions.map((transaction) =>
      transaction.presetId === id && transaction.kind !== clean.kind
        ? { ...transaction, presetId: null }
        : transaction,
    ),
  });
}

function webDeletePreset(id: string): Snapshot {
  const snapshot = readWebSnapshot();
  return writeWebSnapshot({
    ...snapshot,
    presets: snapshot.presets.filter((preset) => preset.id !== id),
    transactions: snapshot.transactions.map((transaction) =>
      transaction.presetId === id ? { ...transaction, presetId: null } : transaction,
    ),
  });
}

function webCreateGoal(input: GoalInput): Snapshot {
  const snapshot = readWebSnapshot();
  const clean = validateGoalInput(input);
  const goal: Goal = {
    id: makeId("goal"),
    ...clean,
    createdAt: new Date().toISOString(),
  };
  return writeWebSnapshot({ ...snapshot, goals: [...snapshot.goals, goal] });
}

function webUpdateGoal(id: string, input: GoalInput): Snapshot {
  const snapshot = readWebSnapshot();
  if (!snapshot.goals.some((goal) => goal.id === id)) throw new Error("That goal no longer exists.");
  const clean = validateGoalInput(input);
  return writeWebSnapshot({
    ...snapshot,
    goals: snapshot.goals.map((goal) => (goal.id === id ? { ...goal, ...clean } : goal)),
  });
}

function webDeleteGoal(id: string): Snapshot {
  const snapshot = readWebSnapshot();
  return writeWebSnapshot({ ...snapshot, goals: snapshot.goals.filter((goal) => goal.id !== id) });
}

function webUpdateSettings(input: Settings): Snapshot {
  const snapshot = readWebSnapshot();
  return writeWebSnapshot({ ...snapshot, settings: validateSettings(input) });
}

function webSeedDemo(): Snapshot {
  return writeWebSnapshot(normalizeSnapshot(createDemoSnapshot()));
}

function webClearAll(): Snapshot {
  const snapshot = readWebSnapshot();
  return writeWebSnapshot({
    ...snapshot,
    transactions: [],
    presets: [],
    goals: [],
    isDemo: false,
  });
}

// ——— Tauri adapter (SQLite in Rust) ——————————————————————————————————————————

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    if (typeof error === "string") throw new Error(error);
    if (error instanceof Error) throw error;
    throw new Error("Something went wrong while talking to the local ledger.");
  }
}

async function tauriSnapshot(command: string, args?: Record<string, unknown>): Promise<Snapshot> {
  return normalizeSnapshot(await call<Snapshot>(command, args));
}

// ——— Public API ——————————————————————————————————————————————————————————————

export const backend = {
  async loadSnapshot(): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("load_snapshot");
    return readWebSnapshot();
  },

  async createTransaction(input: TransactionInput): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("create_transaction", { input: validateTransactionInput(input) });
    return webCreateTransaction(input);
  },

  async updateTransaction(id: string, input: TransactionInput): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("update_transaction", { id, input: validateTransactionInput(input) });
    return webUpdateTransaction(id, input);
  },

  async deleteTransaction(id: string): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("delete_transaction", { id });
    return webDeleteTransaction(id);
  },

  async createPreset(input: PresetInput): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("create_preset", { input: validatePresetInput(input) });
    return webCreatePreset(input);
  },

  async updatePreset(id: string, input: PresetInput): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("update_preset", { id, input: validatePresetInput(input) });
    return webUpdatePreset(id, input);
  },

  async deletePreset(id: string): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("delete_preset", { id });
    return webDeletePreset(id);
  },

  async createGoal(input: GoalInput): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("create_goal", { input: validateGoalInput(input) });
    return webCreateGoal(input);
  },

  async updateGoal(id: string, input: GoalInput): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("update_goal", { id, input: validateGoalInput(input) });
    return webUpdateGoal(id, input);
  },

  async deleteGoal(id: string): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("delete_goal", { id });
    return webDeleteGoal(id);
  },

  async updateSettings(input: Settings): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("update_settings", { input: validateSettings(input) });
    return webUpdateSettings(input);
  },

  async seedDemo(): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("seed_demo");
    return webSeedDemo();
  },

  async clearAll(): Promise<Snapshot> {
    if (isTauriRuntime()) return tauriSnapshot("clear_all");
    return webClearAll();
  },
};

export { cleanPreset, validateGoalInput, validatePresetInput, validateSettings, validateTransactionInput, sortSnapshot };
export type { AccentKey, Snapshot, Transaction, TxKind };
