import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, MoreHorizontal, Pencil, Plus, RotateCcw, Search, SearchX, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PresetGlyph } from "@/components/PresetGlyph";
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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { categoriesFor, iconForCategory } from "@/lib/constants";
import { addDaysISO, addMonthsISO, formatDayHeading, startOfMonthISO, todayISO } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { useApp } from "@/lib/store";
import { totalsOf } from "@/lib/stats";
import type { Snapshot, Transaction, TransactionInput, TxKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface TransactionsPageProps {
  snapshot: Snapshot;
  onAdd: (prefill?: Partial<TransactionInput>) => void;
  onEditTransaction: (transaction: Transaction) => void;
}

type KindFilter = "all" | TxKind;
type RangeFilter = "all" | "this-month" | "30d" | "3m" | "this-year";

const RANGE_OPTIONS: { value: RangeFilter; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "this-month", label: "This month" },
  { value: "30d", label: "Last 30 days" },
  { value: "3m", label: "Last 3 months" },
  { value: "this-year", label: "This year" },
];

const PAGE_SIZE = 20;

export function TransactionsPage({ snapshot, onAdd, onEditTransaction }: TransactionsPageProps) {
  const { deleteTransaction } = useApp();
  const { transactions, presets, settings } = snapshot;
  const currency = settings.currency;
  const today = todayISO();
  const presetMap = React.useMemo(() => new Map(presets.map((preset) => [preset.id, preset])), [presets]);

  const [query, setQuery] = React.useState("");
  const deferredQuery = React.useDeferredValue(query);
  const [kindFilter, setKindFilter] = React.useState<KindFilter>("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [presetFilter, setPresetFilter] = React.useState("all");
  const [rangeFilter, setRangeFilter] = React.useState<RangeFilter>("all");
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);
  const [deleteTarget, setDeleteTarget] = React.useState<Transaction | null>(null);

  React.useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredQuery, kindFilter, categoryFilter, presetFilter, rangeFilter]);

  const rangeStart = React.useMemo(() => {
    switch (rangeFilter) {
      case "this-month":
        return startOfMonthISO(today);
      case "30d":
        return addDaysISO(today, -29);
      case "3m":
        return startOfMonthISO(addMonthsISO(today, -2));
      case "this-year":
        return `${today.slice(0, 4)}-01-01`;
      default:
        return "0000-01-01";
    }
  }, [rangeFilter, today]);

  const categoryOptions = React.useMemo(() => {
    if (kindFilter === "all") {
      return [...new Set([...categoriesFor("expense"), ...categoriesFor("income")])].sort((a, b) => a.localeCompare(b));
    }
    return [...categoriesFor(kindFilter)];
  }, [kindFilter]);

  const presetOptions = React.useMemo(
    () => presets.filter((preset) => kindFilter === "all" || preset.kind === kindFilter),
    [presets, kindFilter],
  );

  const filtersActive = query.trim() !== "" || kindFilter !== "all" || categoryFilter !== "all" || presetFilter !== "all" || rangeFilter !== "all";

  const resetFilters = () => {
    setQuery("");
    setKindFilter("all");
    setCategoryFilter("all");
    setPresetFilter("all");
    setRangeFilter("all");
  };

  const filtered = React.useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    return transactions.filter((transaction) => {
      if (transaction.occurredOn > today) return false;
      if (transaction.occurredOn < rangeStart) return false;
      if (kindFilter !== "all" && transaction.kind !== kindFilter) return false;
      if (categoryFilter !== "all" && transaction.category !== categoryFilter) return false;
      if (presetFilter === "none" && transaction.presetId !== null) return false;
      if (presetFilter !== "all" && presetFilter !== "none" && transaction.presetId !== presetFilter) return false;
      if (needle) {
        const preset = transaction.presetId ? presetMap.get(transaction.presetId) : undefined;
        const haystack = [transaction.note, transaction.category, preset?.name ?? "", transaction.occurredOn, (transaction.amountCents / 100).toFixed(2)]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [transactions, deferredQuery, kindFilter, categoryFilter, presetFilter, rangeStart, today, presetMap]);

  const totals = React.useMemo(() => totalsOf(filtered), [filtered]);
  const visible = filtered.slice(0, visibleCount);

  const handleKindFilter = (next: KindFilter) => {
    setKindFilter(next);
    if (next !== "all" && categoryFilter !== "all" && !(categoriesFor(next) as readonly string[]).includes(categoryFilter)) {
      setCategoryFilter("all");
    }
    if (presetFilter !== "all" && presetFilter !== "none") {
      const preset = presetMap.get(presetFilter);
      if (preset && next !== "all" && preset.kind !== next) setPresetFilter("all");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const preset = target.presetId ? presetMap.get(target.presetId) : undefined;
    try {
      await deleteTransaction(target.id);
      toast.success("Entry deleted", {
        description: `${preset?.name ?? target.category} · ${formatMoney(target.amountCents, currency)} · ${formatDayHeading(target.occurredOn, today)}`,
      });
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The entry could not be deleted.");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">
            Every entry, in one place.
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-smoke">
            Search by note, preset or category. Open any row to edit the amount, note or date.
          </p>
        </div>
        <Button onClick={() => onAdd()} className="rounded-md">
          <Plus className="size-4" />
          New entry
        </Button>
      </div>

      {/* Toolbar */}
      <div className="rounded-lg border border-border bg-card p-3 shadow-card">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-smoke" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search notes, presets, categories…"
              aria-label="Search transactions"
              className="h-10 rounded-md pr-9 pl-9"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-smoke transition-colors hover:bg-mist hover:text-ink"
                aria-label="Clear search"
              >
                <RotateCcw className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-10 items-center rounded-md bg-mist p-1" role="group" aria-label="Filter by type">
              {(["all", "expense", "income"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleKindFilter(option)}
                  aria-pressed={kindFilter === option}
                  className={cn(
                    "font-display h-8 rounded-sm px-3 text-[13px] transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                    kindFilter === option ? "bg-ink text-white" : "text-smoke hover:text-ink",
                  )}
                >
                  {option === "all" ? "All" : option === "expense" ? "Spend" : "Profit"}
                </button>
              ))}
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="h-10 w-[136px] rounded-md text-[13px]" aria-label="Filter by category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categoryOptions.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={presetFilter} onValueChange={setPresetFilter}>
              <SelectTrigger className="h-10 w-[146px] rounded-md text-[13px]" aria-label="Filter by preset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All presets</SelectItem>
                <SelectItem value="none">No preset</SelectItem>
                {presetOptions.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {preset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={rangeFilter} onValueChange={(value) => setRangeFilter(value as RangeFilter)}>
              <SelectTrigger className="h-10 w-[132px] rounded-md text-[13px]" aria-label="Filter by date range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RANGE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {filtersActive && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="h-10 rounded-md px-3 text-smoke">
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-line shadow-card sm:grid-cols-4">
        {[
          { label: "Entries shown", value: `${totals.count}`, tone: "text-ink" },
          { label: "Profit", value: formatMoney(totals.income, currency), tone: "text-sea-ink" },
          { label: "Spent", value: formatMoney(totals.expense, currency), tone: "text-ink" },
          {
            label: "Net",
            value: formatMoney(totals.net, currency, { showPlus: true }),
            tone: totals.net >= 0 ? "text-sea-ink" : "text-destructive",
          },
        ].map((item) => (
          <div key={item.label} className="bg-card px-4 py-3.5 sm:px-4">
            <div className="text-[11px] font-medium text-smoke">{item.label}</div>
            <div className={cn("mt-1 font-mono text-[15px] font-semibold tabular-nums sm:text-base", item.tone)}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Ledger table */}
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
        {filtered.length === 0 ? (
          <div className="p-4 sm:p-5">
            {transactions.length === 0 ? (
              <EmptyState
                icon={ArrowUpRight}
                title="No entries yet"
                description="Add your first spend or profit. You can attach a preset and a note so it's easy to find later."
                action={
                  <Button onClick={() => onAdd()}>
                    <Plus className="size-4" />
                    Add your first entry
                  </Button>
                }
                className="border-0 bg-mist"
              />
            ) : (
              <EmptyState
                icon={SearchX}
                title="No entries match those filters"
                description="Try a different search, a wider date range, or reset the filters to see everything again."
                action={
                  <Button variant="outline" onClick={resetFilters}>
                    <RotateCcw className="size-4" />
                    Reset filters
                  </Button>
                }
                className="border-0 bg-mist"
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[86px_minmax(0,1.35fr)_minmax(0,1fr)_120px_36px] items-center gap-3 border-b border-border/80 bg-mist px-4 py-2.5 text-[11px] font-semibold text-smoke md:grid">
              <span>Date</span>
              <span>Entry</span>
              <span>Note</span>
              <span className="text-right">Amount</span>
              <span className="sr-only">Actions</span>
            </div>
            <div className="divide-y divide-border/70">
              {visible.map((transaction) => {
                const preset = transaction.presetId ? presetMap.get(transaction.presetId) : undefined;
                const note = transaction.note.trim();
                const title = preset ? preset.name : note || transaction.category;
                return (
                  <div
                    key={transaction.id}
                    className="group grid grid-cols-[minmax(0,1fr)_auto_32px] items-center gap-3 px-4 py-3 transition-colors hover:bg-mist md:grid-cols-[86px_minmax(0,1.35fr)_minmax(0,1fr)_120px_36px] md:px-4"
                  >
                    <div className="hidden md:block">
                      <div className="text-[13px] font-semibold">{formatDayHeading(transaction.occurredOn, today)}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-smoke">{transaction.occurredOn.slice(0, 4)}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onEditTransaction(transaction)}
                      className="flex min-w-0 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
                      title="Edit entry"
                    >
                      <PresetGlyph
                        icon={preset?.icon ?? iconForCategory(transaction.category)}
                        accent={preset?.accent ?? "moss"}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{title}</div>
                        <div className="mt-0.5 truncate text-xs text-smoke">
                          {preset ? (
                            <>
                              <span>{transaction.category}</span>
                              <span className="md:hidden"> · {note || "No note"}</span>
                            </>
                          ) : (
                            <>
                              <span>No preset</span>
                              <span className="md:hidden"> · {transaction.category}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="hidden min-w-0 md:block">
                      <p className="truncate text-[13px] text-smoke" title={preset ? note : ""}>
                        {preset ? note || "—" : "—"}
                      </p>
                    </div>

                    <div className="text-right">
                      <div
                        className={cn(
                          "font-mono text-[13px] font-semibold tabular-nums sm:text-sm",
                          transaction.kind === "income" ? "text-sea-ink" : "text-ink",
                        )}
                      >
                        {formatMoney(transaction.kind === "income" ? transaction.amountCents : -transaction.amountCents, currency, { showPlus: true })}
                      </div>
                      <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] font-medium text-smoke md:hidden">
                        {transaction.kind === "income" ? <ArrowDownLeft className="size-3 text-sea-ink" /> : <ArrowUpRight className="size-3 text-berry" />}
                        {formatDayHeading(transaction.occurredOn, today)}
                      </div>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-smoke data-[state=open]:bg-mist"
                          aria-label={`Actions for ${title}`}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem onSelect={() => onEditTransaction(transaction)}>
                          <Pencil className="size-4" />
                          Edit entry
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(transaction)}>
                          <Trash2 className="size-4" />
                          Delete entry
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-mist px-4 py-3.5">
              <span className="text-xs text-smoke">
                Showing <span className="font-medium text-ink">{visible.length}</span> of {filtered.length}{" "}
                {filtered.length === 1 ? "entry" : "entries"}
              </span>
              {visible.length < filtered.length && (
                <Button variant="outline" size="sm" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete this entry?"
        description={
          deleteTarget
            ? `${deleteTarget.presetId ? presetMap.get(deleteTarget.presetId)?.name ?? deleteTarget.category : deleteTarget.category} for ${formatMoney(deleteTarget.amountCents, currency)} on ${formatDayHeading(deleteTarget.occurredOn, today)}. This also removes it from your stats and forecasts.`
            : ""
        }
        confirmLabel="Delete entry"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  );
}
