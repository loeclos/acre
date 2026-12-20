import type { AccentKey, Preset, Snapshot } from "./types";

export interface AccentInfo {
  key: AccentKey;
  label: string;
  solid: string;
  soft: string;
  tint: string;
  ink: string;
}

/**
 * Accent keys are kept stable for stored presets and goals. Their colours all come
 * from the Acre palette: berry #A13D63, yellow #F1D302, teal #62BBC1, black and white.
 */
export const ACCENTS: Record<AccentKey, AccentInfo> = {
  coral: { key: "coral", label: "Berry", solid: "#a13d63", soft: "#f6e7ec", tint: "#eccbd6", ink: "#7a2746" },
  citrus: { key: "citrus", label: "Yellow", solid: "#f1d302", soft: "#fbf5cc", tint: "#f3e58a", ink: "#5c5000" },
  moss: { key: "moss", label: "Teal", solid: "#62bbc1", soft: "#e4f4f5", tint: "#c5e7ea", ink: "#1f5f64" },
  teal: { key: "teal", label: "Deep teal", solid: "#2f848b", soft: "#e0f1f2", tint: "#bfe2e4", ink: "#1a4b4f" },
  sky: { key: "sky", label: "Black", solid: "#000000", soft: "#ececec", tint: "#d6d6d6", ink: "#000000" },
  indigo: { key: "indigo", label: "Plum", solid: "#7a2746", soft: "#f1e1e7", tint: "#e0bdc9", ink: "#521a2f" },
  rose: { key: "rose", label: "Rose", solid: "#c77a99", soft: "#f8e9ef", tint: "#efcfdb", ink: "#7a2746" },
  amber: { key: "amber", label: "Mustard", solid: "#b89f00", soft: "#f7f1cc", tint: "#eadf9a", ink: "#5c5000" },
};

export const ACCENT_KEYS = Object.keys(ACCENTS) as AccentKey[];

export function getAccent(key: string | undefined | null): AccentInfo {
  return ACCENTS[key as AccentKey] ?? ACCENTS.moss;
}

export const PRESET_ICON_KEYS = [
  "coffee",
  "shopping-basket",
  "house",
  "briefcase",
  "laptop",
  "heart",
  "clapperboard",
  "train-front",
  "dumbbell",
  "package",
  "zap",
  "pill",
  "utensils",
  "car",
  "plane",
  "gift",
  "graduation-cap",
  "music",
  "fuel",
  "wifi",
  "paw-print",
  "baby",
  "wallet",
  "banknote",
  "receipt",
  "sparkles",
  "repeat",
  "bus",
  "smartphone",
  "book-open",
  "shirt",
  "cake",
  "piggy-bank",
  "shield",
] as const;

export const DEFAULT_PRESET_ICONS: Record<string, string> = {
  Housing: "house",
  Groceries: "shopping-basket",
  Dining: "utensils",
  Transport: "train-front",
  Utilities: "zap",
  Health: "pill",
  Shopping: "package",
  Entertainment: "clapperboard",
  Fitness: "dumbbell",
  Travel: "plane",
  Education: "book-open",
  Subscriptions: "repeat",
  Pets: "paw-print",
  Salary: "briefcase",
  Freelance: "laptop",
  Investments: "banknote",
  Gifts: "gift",
  Refunds: "receipt",
  "Other income": "wallet",
  Other: "sparkles",
};

export function iconForCategory(category: string): string {
  return DEFAULT_PRESET_ICONS[category] ?? "sparkles";
}

export const EXPENSE_CATEGORIES = [
  "Housing",
  "Groceries",
  "Dining",
  "Transport",
  "Utilities",
  "Health",
  "Shopping",
  "Entertainment",
  "Fitness",
  "Travel",
  "Education",
  "Subscriptions",
  "Pets",
  "Other",
] as const;

export const INCOME_CATEGORIES = [
  "Salary",
  "Freelance",
  "Investments",
  "Gifts",
  "Refunds",
  "Other income",
] as const;

export function categoriesFor(kind: "expense" | "income"): readonly string[] {
  return kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
}

/** Category colours stay inside the palette: berry, teal, yellow, black and their tints/shades. */
export const CATEGORY_COLORS: Record<string, string> = {
  Housing: "#a13d63",
  Groceries: "#62bbc1",
  Dining: "#f1d302",
  Transport: "#000000",
  Utilities: "#2f848b",
  Health: "#c77a99",
  Shopping: "#7a2746",
  Entertainment: "#b89f00",
  Fitness: "#3f8f96",
  Travel: "#8a8a8a",
  Education: "#5c5000",
  Subscriptions: "#c77a99",
  Pets: "#b89f00",
  Other: "#8a8a8a",
  Salary: "#2f848b",
  Freelance: "#62bbc1",
  Investments: "#1f5f64",
  Gifts: "#c77a99",
  Refunds: "#62bbc1",
  "Other income": "#8a8a8a",
};

export const CHART_COLORS = [
  "#a13d63",
  "#62bbc1",
  "#f1d302",
  "#000000",
  "#c77a99",
  "#2f848b",
  "#b89f00",
  "#8a8a8a",
  "#7a2746",
  "#3f8f96",
];

export function categoryColor(category: string, fallbackIndex = 0): string {
  return CATEGORY_COLORS[category] ?? CHART_COLORS[fallbackIndex % CHART_COLORS.length];
}

export function kindLabel(kind: "expense" | "income"): string {
  return kind === "expense" ? "Spend" : "Profit";
}

export function presetLabel(preset: Preset | undefined | null): string {
  return preset?.name ?? "No preset";
}

export function findPreset(snapshot: Snapshot, id: string | null | undefined): Preset | undefined {
  if (!id) return undefined;
  return snapshot.presets.find((preset) => preset.id === id);
}
