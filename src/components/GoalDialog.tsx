import * as React from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";

import { PRESET_ICONS, PresetGlyph, iconComponent } from "@/components/PresetGlyph";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { PercentInput } from "@/components/ui/percent-input";
import { ACCENTS, ACCENT_KEYS, PRESET_ICON_KEYS } from "@/lib/constants";
import { todayISO } from "@/lib/date";
import { formatMoney, formatPercent } from "@/lib/money";
import { useApp } from "@/lib/store";
import { totalsOf } from "@/lib/stats";
import type { AccentKey, Goal, GoalInput, Snapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface GoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Goal | null;
  snapshot: Snapshot;
}

const SHARE_PRESETS = [5, 10, 15, 20, 25];

export function GoalDialog({ open, onOpenChange, goal, snapshot }: GoalDialogProps) {
  const { createGoal, updateGoal } = useApp();
  const currency = snapshot.settings.currency;
  const today = todayISO();
  const allTimeProfitCents = React.useMemo(() => totalsOf(snapshot.transactions).income, [snapshot.transactions]);

  const [name, setName] = React.useState("");
  const [targetCents, setTargetCents] = React.useState<number | null>(null);
  const [savedCents, setSavedCents] = React.useState<number | null>(null);
  const [profitSharePct, setProfitSharePct] = React.useState(10);
  const [targetDate, setTargetDate] = React.useState("");
  const [icon, setIcon] = React.useState("piggy-bank");
  const [accent, setAccent] = React.useState<AccentKey>("moss");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (goal) {
      setName(goal.name);
      setTargetCents(goal.targetCents);
      setSavedCents(goal.savedCents > 0 ? goal.savedCents : null);
      setProfitSharePct(goal.profitSharePct);
      setTargetDate(goal.targetDate ?? "");
      setIcon(goal.icon);
      setAccent(goal.accent);
    } else {
      setName("");
      setTargetCents(null);
      setSavedCents(null);
      setProfitSharePct(10);
      setTargetDate("");
      setIcon("piggy-bank");
      setAccent("moss");
    }
  }, [open, goal]);

  const otherSharePct = snapshot.goals
    .filter((item) => item.id !== goal?.id)
    .reduce((sum, item) => sum + Math.min(100, Math.max(0, item.profitSharePct)), 0);
  const combinedSharePct = Math.round((otherSharePct + profitSharePct) * 100) / 100;
  const allocatedPreview = Math.round((allTimeProfitCents * Math.min(100, Math.max(0, profitSharePct))) / 100);
  const currentPreview = (savedCents ?? 0) + allocatedPreview;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError("Give the goal a name, like “Buy a car” or “Emergency fund”.");
      return;
    }
    if (targetCents === null || targetCents <= 0) {
      setError("Enter a target amount greater than zero.");
      return;
    }
    if (targetDate && targetDate < today) {
      setError("Choose a future target date, or leave it empty for an open-ended goal.");
      return;
    }
    const input: GoalInput = {
      name: name.trim().slice(0, 60),
      targetCents,
      savedCents: savedCents ?? 0,
      profitSharePct: Math.round(Math.min(100, Math.max(0, profitSharePct)) * 100) / 100,
      targetDate: targetDate || null,
      icon,
      accent,
    };
    setSaving(true);
    setError(null);
    try {
      if (goal) await updateGoal(goal.id, input);
      else await createGoal(input);
      toast.success(goal ? "Goal updated" : "Goal created", {
        description: `${input.name} · ${formatMoney(input.targetCents, currency, { decimals: 0 })} target · ${formatPercent(input.profitSharePct, input.profitSharePct % 1 === 0 ? 0 : 1)} of profit`,
      });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The goal could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-[620px] gap-0 p-0">
        <DialogHeader className="px-5 pt-5 pb-3">
          <DialogTitle>{goal ? "Edit goal" : "New goal"}</DialogTitle>
          <DialogDescription>
            {goal
              ? "Change the target, what you have already saved, or the share of profit that funds it."
              : "Set a target and choose what share of every profit entry is earmarked for it. Acre does the maths as profit comes in."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 pb-5" noValidate>
          {/* Live preview */}
          <div className="flex items-center gap-3 rounded-md border border-line bg-mist p-3">
            <PresetGlyph icon={icon} accent={accent} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="font-display truncate text-[16px] leading-tight">{name.trim() || "Goal name"}</div>
              <div className="mt-1 text-xs text-smoke">
                {targetCents && targetCents > 0 ? `${formatMoney(targetCents, currency, { decimals: 0 })} target` : "Set a target"}
                <span className="mx-1.5 text-smoke/40">·</span>
                {formatPercent(profitSharePct, profitSharePct % 1 === 0 ? 0 : 1)} of profit
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-sm">{formatMoney(currentPreview, currency, { decimals: 0 })}</div>
              <div className="mt-0.5 text-[11px] text-smoke">tracked so far</div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="goal-name">Goal name</Label>
              <Input
                id="goal-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={48}
                placeholder="e.g. Buy a car"
                className="mt-2"
                autoFocus
                aria-invalid={error?.toLowerCase().includes("name") || undefined}
              />
            </div>
            <div>
              <Label htmlFor="goal-target">Target amount</Label>
              <MoneyInput
                id="goal-target"
                value={targetCents}
                onChange={setTargetCents}
                currency={currency}
                placeholder="0.00"
                className="mt-2"
                aria-invalid={error?.toLowerCase().includes("target amount") || undefined}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="goal-saved">
                Already saved <span className="font-sans font-normal text-smoke">optional</span>
              </Label>
              <MoneyInput
                id="goal-saved"
                value={savedCents}
                onChange={setSavedCents}
                currency={currency}
                placeholder="0.00"
                className="mt-2"
              />
              <p className="mt-1.5 text-[11px] leading-snug text-smoke">Money you have put aside before Acre. Leave blank to start from zero.</p>
            </div>
            <div>
              <Label htmlFor="goal-date">
                Target date <span className="font-sans font-normal text-smoke">optional</span>
              </Label>
              <Input
                id="goal-date"
                type="date"
                min={today}
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
                className="mt-2"
                aria-invalid={error?.toLowerCase().includes("target date") || undefined}
              />
              <p className="mt-1.5 text-[11px] leading-snug text-smoke">Leave empty for an open-ended goal with no deadline.</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="goal-share">Share of profit</Label>
              <div className="flex items-center gap-1.5">
                {SHARE_PRESETS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setProfitSharePct(rate)}
                    className={cn(
                      "font-display rounded-md px-2 py-1 font-mono text-[11px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                      profitSharePct === rate ? "bg-ink text-white" : "bg-mist text-smoke hover:bg-sun-soft hover:text-ink",
                    )}
                  >
                    {rate}%
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <PercentInput
                id="goal-share"
                value={profitSharePct}
                onChange={setProfitSharePct}
                max={100}
                className="w-28"
              />
              <p className="text-xs leading-snug text-smoke">
                At <span className="font-mono text-ink">{formatPercent(profitSharePct, profitSharePct % 1 === 0 ? 0 : 1)}</span> of your{" "}
                <span className="font-mono text-ink">{formatMoney(allTimeProfitCents, currency, { decimals: 0 })}</span> all-time profit,{" "}
                <span className="font-mono text-ink">{formatMoney(allocatedPreview, currency, { decimals: 0 })}</span> is earmarked for this goal.
              </p>
            </div>
            <p className={cn("mt-2 text-[11px] leading-snug", combinedSharePct > 100 ? "text-berry" : "text-smoke")}>
              {combinedSharePct > 100
                ? `All goals would earmark ${formatPercent(combinedSharePct, combinedSharePct % 1 === 0 ? 0 : 1)} of profit — that's more than 100%. Lower a share or edit another goal.`
                : `All goals will earmark ${formatPercent(combinedSharePct, combinedSharePct % 1 === 0 ? 0 : 1)} of profit in total.`}
            </p>
          </div>

          <div>
            <Label>Icon</Label>
            <div className="mt-2 grid grid-cols-8 gap-1.5 rounded-md border border-line bg-mist p-1.5 sm:grid-cols-9">
              {PRESET_ICON_KEYS.map((key) => {
                const Icon = PRESET_ICONS[key] ?? iconComponent("sparkles");
                const selected = icon === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIcon(key)}
                    aria-label={key.replace(/-/g, " ")}
                    aria-pressed={selected}
                    title={key.replace(/-/g, " ")}
                    className={cn(
                      "inline-flex aspect-square items-center justify-center rounded-md transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                      selected ? "bg-ink text-sun" : "text-smoke hover:bg-white hover:text-ink",
                    )}
                  >
                    <Icon className="size-[17px]" strokeWidth={2} />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <Label>Colour</Label>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {ACCENT_KEYS.map((key) => {
                const info = ACCENTS[key];
                const selected = accent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAccent(key)}
                    aria-label={`${info.label} colour`}
                    aria-pressed={selected}
                    title={info.label}
                    className={cn(
                      "size-8 rounded-md transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 hover:scale-105",
                      selected && "ring-2 ring-ink ring-offset-2 ring-offset-card",
                    )}
                    style={{ backgroundColor: info.soft }}
                  >
                    <span className="mx-auto block size-3.5 rounded-sm" style={{ backgroundColor: info.solid }} />
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-md bg-berry-soft px-3 py-2.5 text-[13px] leading-snug text-berry-ink">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter className="pt-0.5">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="min-w-[128px]">
              {saving ? "Saving…" : goal ? "Save changes" : "Create goal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
