import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  Bookmark,
  ChartNoAxesCombined,
  ChartSpline,
  LayoutDashboard,
  Landmark,
  Settings,
  Target,
} from "lucide-react";

export type PageId = "overview" | "transactions" | "presets" | "goals" | "insights" | "tax" | "forecast" | "settings";

export interface NavItem {
  id: PageId;
  label: string;
  hint: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV: NavItem[] = [
  { id: "overview", label: "Overview", hint: "Your money at a glance", icon: LayoutDashboard },
  { id: "transactions", label: "Transactions", hint: "Every spend and profit, with notes and presets", icon: ArrowLeftRight },
  { id: "presets", label: "Presets", hint: "One-tap labels for the entries you make all the time", icon: Bookmark },
  { id: "goals", label: "Goals", hint: "Earmark a share of profit toward the things you're saving for", icon: Target },
  { id: "insights", label: "Insights", hint: "Detailed stats for your money and the things you spend it on", icon: ChartNoAxesCombined },
  { id: "tax", label: "Tax studio", hint: "Estimate income tax and set aside the right amount", icon: Landmark },
  { id: "forecast", label: "Forecast", hint: "Estimate where your balance is heading", icon: ChartSpline },
];

export const SETTINGS_NAV: NavItem = {
  id: "settings",
  label: "Settings",
  hint: "Profile, currency, budget, and local data",
  icon: Settings,
};

export const ALL_NAV: NavItem[] = [...PRIMARY_NAV, SETTINGS_NAV];

const PAGE_IDS = new Set<string>(ALL_NAV.map((item) => item.id));

export function pageFromHash(hash: string): PageId {
  const candidate = hash.replace(/^#\/?/, "").split("?")[0];
  return PAGE_IDS.has(candidate) ? (candidate as PageId) : "overview";
}

export function metaForPage(page: PageId): NavItem {
  return ALL_NAV.find((item) => item.id === page) ?? PRIMARY_NAV[0];
}
