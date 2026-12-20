import * as React from "react";
import { Bookmark, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PresetGlyph } from "@/components/PresetGlyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { kindLabel } from "@/lib/constants";
import { formatDateShort, todayISO } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { useApp } from "@/lib/store";
import type { Preset, Snapshot, TransactionInput } from "@/lib/types";

interface PresetsPageProps {
  snapshot: Snapshot;
  onAddPreset: () => void;
  onEditPreset: (preset: Preset) => void;
  onAddTransaction: (prefill: Partial<TransactionInput>) => void;
}

type PresetTab = "all" | "expense" | "income";

export function PresetsPage({ snapshot, onAddPreset, onEditPreset, onAddTransaction }: PresetsPageProps) {
  const { createTransaction, deletePreset } = useApp();
  const { presets, transactions, settings } = snapshot;
  const currency = settings.currency;

  const [tab, setTab] = React.useState<PresetTab>("all");
  const [loggingId, setLoggingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Preset | null>(null);

  const usage = React.useMemo(() => {
    const map = new Map<string, { count: number; total: number; lastUsed: string | null }>();
    for (const transaction of transactions) {
      if (!transaction.presetId) continue;
      const entry = map.get(transaction.presetId) ?? { count: 0, total: 0, lastUsed: null };
      entry.count += 1;
      entry.total += transaction.amountCents;
      if (!entry.lastUsed || transaction.occurredOn > entry.lastUsed) entry.lastUsed = transaction.occurredOn;
      map.set(transaction.presetId, entry);
    }
    return map;
  }, [transactions]);

  const counts = React.useMemo(
    () => ({
      all: presets.length,
      expense: presets.filter((preset) => preset.kind === "expense").length,
      income: presets.filter((preset) => preset.kind === "income").length,
    }),
    [presets],
  );

  const visible = presets.filter((preset) => tab === "all" || preset.kind === tab);

  const handleLog = async (preset: Preset) => {
    if (loggingId) return;
    if (preset.defaultAmountCents <= 0) {
      onAddTransaction({
        presetId: preset.id,
        kind: preset.kind,
        category: preset.category,
        note: preset.defaultNote,
      });
      return;
    }
    setLoggingId(preset.id);
    try {
      await createTransaction({
        kind: preset.kind,
        amountCents: preset.defaultAmountCents,
        category: preset.category,
        note: preset.defaultNote,
        presetId: preset.id,
        occurredOn: todayISO(),
      });
      toast.success(preset.kind === "expense" ? "Spend logged" : "Profit logged", {
        description: `${preset.name} · ${formatMoney(preset.defaultAmountCents, currency)} · today`,
      });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The preset could not be logged.");
    } finally {
      setLoggingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await deletePreset(target.id);
      toast.success("Preset deleted", {
        description: `${target.name} was removed. Entries that used it are kept and now show no preset.`,
      });
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The preset could not be deleted.");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">
            Your one-tap shortcuts.
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-smoke">
            Pick a preset while adding an entry to fill in its category, amount and note — or log a fixed-amount preset straight from here.
          </p>
        </div>
        <Button onClick={onAddPreset} className="rounded-md">
          <Plus className="size-4" />
          New preset
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as PresetTab)}>
        <TabsList className="bg-mist">
          <TabsTrigger value="all">
            All presets
            <span className="font-mono text-[10px] text-smoke">{counts.all}</span>
          </TabsTrigger>
          <TabsTrigger value="expense">
            Spend
            <span className="font-mono text-[10px] text-smoke">{counts.expense}</span>
          </TabsTrigger>
          <TabsTrigger value="income">
            Profit
            <span className="font-mono text-[10px] text-smoke">{counts.income}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {visible.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title={presets.length === 0 ? "No presets yet" : "Nothing in this group"}
          description={
            presets.length === 0
              ? "Create shortcuts like “Morning Starbucks” or “Weekly Pay”. They fill in the details when you log an entry and keep your item stats tidy."
              : "Switch tabs to see your other presets, or create a new one for this type."
          }
          action={
            <Button onClick={onAddPreset}>
              <Plus className="size-4" />
              New preset
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((preset) => {
            const stats = usage.get(preset.id) ?? { count: 0, total: 0, lastUsed: null };
            const isLogging = loggingId === preset.id;
            return (
              <article
                key={preset.id}
                className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-card transition-colors duration-150 hover:border-ink/35"
              >
                <div className="flex items-start justify-between gap-3">
                  <PresetGlyph icon={preset.icon} accent={preset.accent} size="lg" />
                  <div className="flex items-center gap-1.5">
                    <Badge variant={preset.kind === "income" ? "income" : "expense"}>{kindLabel(preset.kind)}</Badge>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="-mr-1.5 text-smoke data-[state=open]:bg-mist"
                          aria-label={`Actions for ${preset.name}`}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem onSelect={() => onEditPreset(preset)}>
                          <Pencil className="size-4" />
                          Edit preset
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(preset)}>
                          <Trash2 className="size-4" />
                          Delete preset
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div className="mt-4">
                  <h3 className="font-display text-[18px] leading-tight tracking-[-0.01em]">{preset.name}</h3>
                  <p className="mt-1.5 text-xs text-smoke">
                    {preset.category}
                    <span className="mx-1.5 text-smoke/40">·</span>
                    {preset.defaultAmountCents > 0 ? (
                      <span className="font-mono text-[11px] font-medium text-ink/80">
                        {formatMoney(preset.defaultAmountCents, currency)} default
                      </span>
                    ) : (
                      "Amount each time"
                    )}
                  </p>
                </div>

                <p className="mt-3 line-clamp-2 min-h-[2.7em] text-[13px] leading-relaxed text-smoke">
                  {preset.defaultNote ? `“${preset.defaultNote}”` : "No default note"}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-xs">
                  <span>
                    <span className="font-mono font-semibold text-ink">{stats.count}</span>{" "}
                    <span className="text-smoke">{stats.count === 1 ? "use" : "uses"}</span>
                  </span>
                  <span className="text-smoke/35">·</span>
                  <span>
                    <span className="font-mono font-semibold text-ink">{formatMoney(stats.total, currency, { decimals: 0 })}</span>{" "}
                    <span className="text-smoke">logged</span>
                  </span>
                  {stats.lastUsed && (
                    <span className="ml-auto text-[11px] text-smoke">Last {formatDateShort(stats.lastUsed)}</span>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    className="h-9 flex-1 rounded-md"
                    onClick={() => handleLog(preset)}
                    disabled={loggingId !== null}
                  >
                    <Plus className="size-3.5" strokeWidth={2.5} />
                    {isLogging ? "Logging…" : preset.defaultAmountCents > 0 ? "Log preset" : "Log with amount"}
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="outline"
                    className="size-9 rounded-md"
                    onClick={() => onEditPreset(preset)}
                    aria-label={`Edit ${preset.name}`}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete this preset?"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be removed from your shortcuts. Entries that used it stay in your ledger and stats, but will no longer carry a preset.`
            : ""
        }
        confirmLabel="Delete preset"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  );
}
