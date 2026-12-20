import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, CircleAlert } from "lucide-react";
import { toast } from "sonner";

import { PresetGlyph } from "@/components/PresetGlyph";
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
import { Textarea } from "@/components/ui/textarea";
import { categoriesFor } from "@/lib/constants";
import { formatDateShort, todayISO } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { useApp } from "@/lib/store";
import type { Preset, Snapshot, Transaction, TransactionInput, TxKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface TransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: Transaction | null;
  prefill: Partial<TransactionInput> | null;
  snapshot: Snapshot;
}

export function TransactionDialog({ open, onOpenChange, transaction, prefill, snapshot }: TransactionDialogProps) {
  const { createTransaction, updateTransaction } = useApp();
  const { presets, settings } = snapshot;
  const currency = settings.currency;
  const today = todayISO();

  const [kind, setKind] = React.useState<TxKind>("expense");
  const [amountCents, setAmountCents] = React.useState<number | null>(null);
  const [category, setCategory] = React.useState<string>("Dining");
  const [note, setNote] = React.useState("");
  const [occurredOn, setOccurredOn] = React.useState(today);
  const [presetId, setPresetId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (transaction) {
      setKind(transaction.kind);
      setAmountCents(transaction.amountCents);
      setCategory(transaction.category);
      setNote(transaction.note);
      setOccurredOn(transaction.occurredOn);
      setPresetId(transaction.presetId);
      return;
    }
    const initialPreset = prefill?.presetId ? presets.find((preset) => preset.id === prefill.presetId) : undefined;
    const nextKind = prefill?.kind ?? initialPreset?.kind ?? "expense";
    setKind(nextKind);
    setCategory(prefill?.category ?? initialPreset?.category ?? categoriesFor(nextKind)[0]);
    setAmountCents(
      prefill?.amountCents ?? (initialPreset && initialPreset.defaultAmountCents > 0 ? initialPreset.defaultAmountCents : null),
    );
    setNote(prefill?.note ?? initialPreset?.defaultNote ?? "");
    setPresetId(initialPreset?.id ?? null);
    setOccurredOn(prefill?.occurredOn ?? today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, transaction, prefill]);

  const presetsForKind = React.useMemo(() => presets.filter((preset) => preset.kind === kind), [presets, kind]);
  const selectedPreset = presetId ? presets.find((preset) => preset.id === presetId) : undefined;
  const categories = categoriesFor(kind);

  const handleKindChange = (next: TxKind) => {
    if (next === kind) return;
    setKind(next);
    setError(null);
    if (presetId && selectedPreset && selectedPreset.kind !== next) setPresetId(null);
    if (!(categoriesFor(next) as readonly string[]).includes(category)) setCategory(categoriesFor(next)[0]);
  };

  const applyPreset = (preset: Preset) => {
    setPresetId(preset.id);
    setKind(preset.kind);
    setCategory(preset.category);
    if (preset.defaultAmountCents > 0) setAmountCents(preset.defaultAmountCents);
    if (preset.defaultNote) setNote(preset.defaultNote);
    setError(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (amountCents === null || amountCents <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!occurredOn) {
      setError("Choose a date for this entry.");
      return;
    }
    if (occurredOn > today) {
      setError("The date can't be in the future.");
      return;
    }
    if (!(categories as readonly string[]).includes(category)) {
      setError("Choose a category.");
      return;
    }

    const validPreset = selectedPreset && selectedPreset.kind === kind ? selectedPreset.id : null;
    const input: TransactionInput = {
      kind,
      amountCents,
      category,
      note: note.trim().slice(0, 280),
      presetId: validPreset,
      occurredOn,
    };

    setSaving(true);
    setError(null);
    try {
      if (transaction) {
        await updateTransaction(transaction.id, input);
      } else {
        await createTransaction(input);
      }
      toast.success(transaction ? "Entry updated" : kind === "expense" ? "Spend added" : "Profit added", {
        description: `${formatMoney(amountCents, currency)} · ${selectedPreset && validPreset ? selectedPreset.name : category} · ${formatDateShort(occurredOn)}`,
      });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The entry could not be saved.");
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
      <DialogContent className="max-w-[560px] gap-0 p-0">
        <DialogHeader className="px-5 pt-5 pb-3">
          <DialogTitle>{transaction ? "Edit entry" : kind === "expense" ? "Add a spend" : "Add profit"}</DialogTitle>
          <DialogDescription>
            {transaction
              ? "Update the amount, preset, note or date. Changes show up across your stats right away."
              : "Log what left or entered your account. Pick a preset to fill the details in one tap."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 pb-5" noValidate>
          <div className="grid grid-cols-2 gap-2 rounded-md bg-mist p-1" role="group" aria-label="Entry type">
            <button
              type="button"
              onClick={() => handleKindChange("expense")}
              aria-pressed={kind === "expense"}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-md font-display text-[13px] transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                kind === "expense" ? "bg-ink text-white" : "text-smoke hover:bg-white hover:text-ink",
              )}
            >
              <ArrowUpRight className={cn("size-4", kind === "expense" && "text-berry")} strokeWidth={2.4} />
              Spend
            </button>
            <button
              type="button"
              onClick={() => handleKindChange("income")}
              aria-pressed={kind === "income"}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-md font-display text-[13px] transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                kind === "income" ? "bg-ink text-white" : "text-smoke hover:bg-white hover:text-ink",
              )}
            >
              <ArrowDownLeft className={cn("size-4", kind === "income" && "text-sun")} strokeWidth={2.4} />
              Profit
            </button>
          </div>

          <div>
            <Label htmlFor="tx-amount">Amount</Label>
            <MoneyInput
              id="tx-amount"
              value={amountCents}
              onChange={setAmountCents}
              currency={currency}
              size="hero"
              placeholder="0.00"
              autoFocus
              className="mt-2"
              aria-invalid={error?.toLowerCase().includes("amount") || undefined}
            />
            {selectedPreset && selectedPreset.defaultAmountCents === 0 && (
              <p className="mt-2 text-xs text-smoke">
                <span className="font-medium text-ink/75">{selectedPreset.name}</span> has a variable amount — enter what this one came to.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label>Preset</Label>
              <span className="text-[11px] text-smoke">Optional · fills details</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPresetId(null)}
                aria-pressed={presetId === null}
                className={cn(
                  "inline-flex h-9 items-center rounded-md border border-dashed px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35",
                  presetId === null
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-card text-smoke hover:border-ink/30 hover:bg-mist hover:text-ink",
                )}
              >
                No preset
              </button>
              {presetsForKind.map((preset) => {
                const selected = presetId === preset.id;
                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => applyPreset(preset)}
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-md border px-2 pr-2.5 text-xs font-medium transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35",
                      selected
                        ? "border-ink bg-ink text-white shadow-sm"
                        : "border-line bg-card text-ink hover:border-ink/30 hover:bg-mist",
                    )}
                  >
                    <PresetGlyph icon={preset.icon} accent={preset.accent} size="xs" className="size-6 rounded-md" />
                    <span className="max-w-[132px] truncate">{preset.name}</span>
                    {preset.defaultAmountCents > 0 && (
                      <span className={cn("font-mono text-[10px]", selected ? "text-white/55" : "text-smoke")}>
                        {formatMoney(preset.defaultAmountCents, currency)}
                      </span>
                    )}
                  </button>
                );
              })}
              {presetsForKind.length === 0 && (
                <span className="inline-flex h-9 items-center text-xs text-smoke">
                  No {kind === "expense" ? "spending" : "profit"} presets yet.
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="tx-category">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="tx-category" className="mt-2">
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
            <div>
              <Label htmlFor="tx-date">Date</Label>
              <Input
                id="tx-date"
                type="date"
                max={today}
                value={occurredOn}
                onChange={(event) => setOccurredOn(event.target.value)}
                className="mt-2"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="tx-note">Note</Label>
              <span className="font-mono text-[10px] text-smoke">{note.length}/280</span>
            </div>
            <Textarea
              id="tx-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={280}
              placeholder={kind === "expense" ? "What was this for? e.g. Oat latte before standup" : "Where did it come from? e.g. Brand sprint invoice"}
              className="mt-2 min-h-[78px]"
            />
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
            <Button type="submit" disabled={saving} className="min-w-[136px]">
              {saving ? "Saving…" : transaction ? "Save changes" : kind === "expense" ? "Add spend" : "Add profit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
