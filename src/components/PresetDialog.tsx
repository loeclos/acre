import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, CircleAlert } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACCENTS, ACCENT_KEYS, PRESET_ICON_KEYS, categoriesFor, kindLabel } from "@/lib/constants";
import { formatMoney } from "@/lib/money";
import { useApp } from "@/lib/store";
import type { AccentKey, Preset, PresetInput, Snapshot, TxKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PresetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset: Preset | null;
  snapshot: Snapshot;
}

export function PresetDialog({ open, onOpenChange, preset, snapshot }: PresetDialogProps) {
  const { createPreset, updatePreset } = useApp();
  const currency = snapshot.settings.currency;

  const [kind, setKind] = React.useState<TxKind>("expense");
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState<string>("Dining");
  const [amountCents, setAmountCents] = React.useState<number | null>(null);
  const [defaultNote, setDefaultNote] = React.useState("");
  const [icon, setIcon] = React.useState("coffee");
  const [accent, setAccent] = React.useState<AccentKey>("coral");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (preset) {
      setKind(preset.kind);
      setName(preset.name);
      setCategory(preset.category);
      setAmountCents(preset.defaultAmountCents > 0 ? preset.defaultAmountCents : null);
      setDefaultNote(preset.defaultNote);
      setIcon(preset.icon);
      setAccent(preset.accent);
    } else {
      setKind("expense");
      setName("");
      setCategory("Dining");
      setAmountCents(null);
      setDefaultNote("");
      setIcon("coffee");
      setAccent("coral");
    }
  }, [open, preset]);

  const categories = categoriesFor(kind);
  const usageCount = preset ? snapshot.transactions.filter((transaction) => transaction.presetId === preset.id).length : 0;

  const handleKindChange = (next: TxKind) => {
    if (next === kind) return;
    setKind(next);
    if (!(categoriesFor(next) as readonly string[]).includes(category)) setCategory(categoriesFor(next)[0]);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError("Give the preset a name, like “Morning Starbucks” or “Weekly Pay”.");
      return;
    }
    if (!(categories as readonly string[]).includes(category)) {
      setError("Choose a category.");
      return;
    }
    const input: PresetInput = {
      name: name.trim().slice(0, 48),
      kind,
      category,
      defaultAmountCents: amountCents ?? 0,
      defaultNote: defaultNote.trim().slice(0, 280),
      icon,
      accent,
    };
    setSaving(true);
    setError(null);
    try {
      if (preset) await updatePreset(preset.id, input);
      else await createPreset(input);
      toast.success(preset ? "Preset updated" : "Preset created", {
        description: `${input.name} · ${kindLabel(input.kind)} · ${input.defaultAmountCents > 0 ? formatMoney(input.defaultAmountCents, currency) : "Amount entered each time"}`,
      });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The preset could not be saved.");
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
          <DialogTitle>{preset ? "Edit preset" : "New preset"}</DialogTitle>
          <DialogDescription>
            {preset
              ? `Used ${usageCount} ${usageCount === 1 ? "time" : "times"}. Changes apply the next time you pick it and keep existing entries marked with this preset.`
              : "Presets prefill the amount, category and note, so a regular spend or profit takes one tap to log."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 pb-5" noValidate>
          {/* Live preview */}
          <div className="flex items-center gap-3 rounded-md border border-line bg-mist p-3">
            <PresetGlyph icon={icon} accent={accent} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-[16px] leading-tight tracking-[-0.01em]">
                {name.trim() || "Preset name"}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-smoke">
                <span>{category}</span>
                <span className="size-1 rounded-sm bg-smoke/40" />
                <span>{kindLabel(kind)}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-sm font-semibold tabular-nums">
                {amountCents && amountCents > 0 ? formatMoney(amountCents, currency) : "Variable"}
              </div>
              <div className="mt-0.5 text-[11px] text-smoke">{amountCents && amountCents > 0 ? "default amount" : "amount each time"}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-md bg-mist p-1" role="group" aria-label="Preset type">
            <button
              type="button"
              onClick={() => handleKindChange("expense")}
              aria-pressed={kind === "expense"}
              className={cn(
                "font-display flex h-10 items-center justify-center gap-2 rounded-md text-[13px] transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                kind === "expense" ? "bg-ink text-white" : "text-smoke hover:bg-white hover:text-ink",
              )}
            >
              <ArrowUpRight className={cn("size-4", kind === "expense" && "text-berry")} strokeWidth={2.4} />
              Spend preset
            </button>
            <button
              type="button"
              onClick={() => handleKindChange("income")}
              aria-pressed={kind === "income"}
              className={cn(
                "font-display flex h-10 items-center justify-center gap-2 rounded-md text-[13px] transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                kind === "income" ? "bg-ink text-white" : "text-smoke hover:bg-white hover:text-ink",
              )}
            >
              <ArrowDownLeft className={cn("size-4", kind === "income" && "text-sun")} strokeWidth={2.4} />
              Profit preset
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="preset-name">Name</Label>
              <Input
                id="preset-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={48}
                placeholder="e.g. Morning Starbucks"
                className="mt-2"
                autoFocus
                aria-invalid={error?.toLowerCase().includes("name") || undefined}
              />
            </div>
            <div>
              <Label htmlFor="preset-category">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="preset-category" className="mt-2">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="preset-amount">
                Default amount <span className="font-normal text-smoke">optional</span>
              </Label>
              <MoneyInput
                id="preset-amount"
                value={amountCents}
                onChange={setAmountCents}
                currency={currency}
                placeholder="0.00"
                className="mt-2"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">Leave blank to enter the amount each time.</p>
            </div>
            <div>
              <Label htmlFor="preset-note">
                Default note <span className="font-normal text-smoke">optional</span>
              </Label>
              <Input
                id="preset-note"
                value={defaultNote}
                onChange={(event) => setDefaultNote(event.target.value)}
                maxLength={140}
                placeholder="e.g. Oat latte before standup"
                className="mt-2"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">Filled in when you pick this preset; easy to edit.</p>
            </div>
          </div>

          <div>
            <Label>Icon</Label>
            <div className="mt-2 grid grid-cols-8 gap-1.5 rounded-md border border-line bg-mist p-1.5">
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
                      "inline-flex aspect-square items-center justify-center rounded-md transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35",
                      selected
                        ? "bg-ink text-sun shadow-sm"
                        : "text-smoke hover:bg-card hover:text-ink",
                    )}
                  >
                    <Icon className="size-[18px]" strokeWidth={2} />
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

          <DialogFooter className="pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="min-w-[132px]">
              {saving ? "Saving…" : preset ? "Save changes" : "Create preset"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
