import type { LucideIcon } from "lucide-react";
import {
  Baby,
  Banknote,
  BookOpen,
  BriefcaseBusiness,
  Bus,
  CakeSlice,
  Car,
  Clapperboard,
  Coffee,
  Dumbbell,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  House,
  Laptop,
  Music2,
  Package,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  ReceiptText,
  Repeat2,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  TrainFront,
  Utensils,
  Wallet,
  Wifi,
  Zap,
} from "lucide-react";

import { getAccent } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const PRESET_ICONS: Record<string, LucideIcon> = {
  coffee: Coffee,
  "shopping-basket": ShoppingBasket,
  house: House,
  briefcase: BriefcaseBusiness,
  laptop: Laptop,
  heart: Heart,
  clapperboard: Clapperboard,
  "train-front": TrainFront,
  dumbbell: Dumbbell,
  package: Package,
  zap: Zap,
  pill: Pill,
  utensils: Utensils,
  car: Car,
  plane: Plane,
  gift: Gift,
  "graduation-cap": GraduationCap,
  music: Music2,
  fuel: Fuel,
  wifi: Wifi,
  "paw-print": PawPrint,
  baby: Baby,
  wallet: Wallet,
  banknote: Banknote,
  receipt: ReceiptText,
  sparkles: Sparkles,
  repeat: Repeat2,
  bus: Bus,
  smartphone: Smartphone,
  "book-open": BookOpen,
  shirt: Shirt,
  cake: CakeSlice,
  "piggy-bank": PiggyBank,
  shield: ShieldCheck,
};

export function iconComponent(name: string): LucideIcon {
  return PRESET_ICONS[name] ?? Sparkles;
}

interface PresetGlyphProps {
  icon: string;
  accent?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  xs: "size-7 rounded-md [&_svg]:size-3.5",
  sm: "size-9 rounded-md [&_svg]:size-[17px]",
  md: "size-10 rounded-md [&_svg]:size-[18px]",
  lg: "size-12 rounded-md [&_svg]:size-5",
};

export function PresetGlyph({ icon, accent, size = "md", className }: PresetGlyphProps) {
  const Icon = iconComponent(icon);
  const colors = getAccent(accent);
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center", SIZES[size], className)}
      style={{ backgroundColor: colors.soft, color: colors.ink }}
    >
      <Icon strokeWidth={2.1} />
    </span>
  );
}
