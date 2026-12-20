import * as React from "react";
import { Database, Download, Info, Keyboard, RefreshCw, Save, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { BrandMark } from "@/components/Brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { todayISO } from "@/lib/date";
import { CURRENCIES, formatMoney } from "@/lib/money";
import { useApp } from "@/lib/store";
import type { Snapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SettingsPageProps {
  snapshot: Snapshot;
}

type DataAction = "sample" | "clear";

const SHORTCUTS = [
  { keys: ["N"], label: "Add a new spend or profit from anywhere" },
  { keys: ["Esc"], label: "Close an open dialog or menu" },
  { keys: ["Tab"], label: "Move between fields and controls" },
  { keys: ["↑", "↓"], label: "Step through options in a select or menu" },
];

export function SettingsPage({ snapshot }: SettingsPageProps) {
  const { updateSettings, seedDemo, clearAll } = useApp();
  const { settings } = snapshot;

  const [displayName, setDisplayName] = React.useState(settings.displayName);
  const [currency, setCurrency] = React.useState(settings.currency);
  const [budget, setBudget] = React.useState<number | null>(settings.monthlyBudgetCents > 0 ? settings.monthlyBudgetCents : null);
  const [saving, setSaving] = React.useState(false);
  const [action, setAction] = React.useState<DataAction | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<DataAction | null>(null);

  React.useEffect(() => {
    setDisplayName(settings.displayName);
    setCurrency(settings.currency);
    setBudget(settings.monthlyBudgetCents > 0 ? settings.monthlyBudgetCents : null);
  }, [settings.displayName, settings.currency, settings.monthlyBudgetCents]);

  const dirty =
    displayName.trim() !== settings.displayName ||
    currency !== settings.currency ||
    (budget ?? 0) !== settings.monthlyBudgetCents;

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const nextBudget = budget ?? 0;
      await updateSettings({ displayName: displayName.trim() || "Friend", currency, monthlyBudgetCents: nextBudget });
      toast.success("Settings saved", {
        description: `Currency ${currency} · monthly budget ${nextBudget > 0 ? formatMoney(nextBudget, currency, { decimals: 0 }) : "hidden"}.`,
      });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    try {
      const exportedAt = new Date().toISOString();
      const payload = {
        app: "Acre",
        version: 1,
        exportedAt,
        snapshot: {
          ...snapshot,
          settings: { displayName: displayName.trim() || "Friend", currency, monthlyBudgetCents: budget ?? 0 },
        },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const filename = `acre-export-${todayISO()}.json`;
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Export downloaded", { description: `${filename} · ${snapshot.transactions.length} entries and ${snapshot.presets.length} presets.` });
    } catch {
      toast.error("The export could not be created.");
    }
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    const current = confirmAction;
    setAction(current);
    try {
      if (current === "sample") {
        await seedDemo();
        toast.success("Sample ledger loaded", { description: "Six months of realistic spends, profits and presets." });
      } else {
        await clearAll();
        toast.success("Ledger cleared", { description: "Entries and presets were removed. Your profile and budget are unchanged." });
      }
      setConfirmAction(null);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "That action could not be completed.");
    } finally {
      setAction(null);
    }
  };

  const currencyInfo = CURRENCIES.find((item) => item.code === currency) ?? CURRENCIES[0];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">
          Make Acre yours.
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-smoke">
          Set how your name, currency and budget appear. Everything lives on this device — no account, no cloud, no telemetry.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Profile form */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Profile &amp; money</CardTitle>
              <CardDescription>Used across your dashboard, budget pacing and formatting.</CardDescription>
            </div>
            <Badge variant={snapshot.isDemo ? "citron" : "income"}>{snapshot.isDemo ? "Sample ledger" : "Personal ledger"}</Badge>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="flex flex-col gap-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="settings-name">Your name</Label>
                  <Input
                    id="settings-name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    maxLength={40}
                    placeholder="e.g. Alex"
                    className="mt-2"
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">Shown in the greeting on your overview.</p>
                </div>
                <div>
                  <Label htmlFor="settings-currency">Currency</Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger id="settings-currency" className="mt-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((item) => (
                        <SelectItem key={item.code} value={item.code}>
                          {item.code} · {item.name}
                          <span className="ml-1.5 text-xs font-normal text-smoke">({item.symbol})</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">
                    Preview: <span className="font-medium text-ink/75">{formatMoney(123_456, currency)}</span>. Existing amounts are not converted.
                  </p>
                </div>
              </div>

              <div>
                <Label htmlFor="settings-budget">Monthly budget</Label>
                <MoneyInput
                  id="settings-budget"
                  value={budget}
                  onChange={setBudget}
                  currency={currency}
                  size="lg"
                  placeholder="0.00"
                  className="mt-2 max-w-sm"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">
                  Compared with your spending each month. Leave blank to hide budget pace.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <span className="text-xs text-smoke">
                  {dirty ? "You have unsaved changes." : `Signed in locally as ${settings.displayName}. Nothing leaves this device.`}
                </span>
                <Button type="submit" disabled={saving || !dirty} className="min-w-[132px] rounded-md">
                  <Save className="size-4" />
                  {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Data */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Your data</CardTitle>
              <CardDescription>It stays on this machine. You are in charge of it.</CardDescription>
            </div>
            <span className="flex size-9 items-center justify-center rounded-md bg-sea-soft text-sea-ink">
              <Database className="size-4" />
            </span>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="rounded-lg bg-mist p-4 text-xs leading-relaxed text-smoke">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                <ShieldCheck className="size-4 text-sea-ink" />
                {snapshot.isDemo ? "You're exploring the sample ledger" : "Your personal ledger"}
              </div>
              <p className="mt-2">
                {snapshot.isDemo
                  ? "It's here so every screen has something to show. Clear it whenever you're ready to start your own ledger."
                  : "Entries, presets and settings are stored in SQLite at ~/.local/share/dev.acre.ledger/acre.db in the desktop app."}
              </p>
              <p className="mt-2">
                {snapshot.transactions.length} entries · {snapshot.presets.length} presets · {snapshot.goals.length} goals · {currencyInfo.name}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Button variant="outline" className="justify-start rounded-md" onClick={handleExport}>
                <Download className="size-4" />
                Export ledger as JSON
              </Button>
              <Button
                variant="outline"
                className="justify-start rounded-md"
                onClick={() => setConfirmAction("sample")}
                disabled={action !== null}
              >
                <RefreshCw className="size-4" />
                Load sample ledger
              </Button>
              <Button
                variant="outline"
                className="justify-start rounded-md border-destructive/25 text-destructive hover:bg-destructive/5 hover:text-destructive"
                onClick={() => setConfirmAction("clear")}
                disabled={action !== null}
              >
                <Trash2 className="size-4" />
                Clear all data
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-smoke">
              Loading the sample ledger or clearing data replaces everything currently in Acre. Export a copy first if you want to keep it.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Keyboard shortcuts</CardTitle>
              <CardDescription>A couple of small things that make logging faster.</CardDescription>
            </div>
            <span className="flex size-9 items-center justify-center rounded-md bg-sea-soft text-sea-ink">
              <Keyboard className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border/70">
              {SHORTCUTS.map((shortcut) => (
                <div key={shortcut.label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <span className="text-[13px] text-smoke">{shortcut.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {shortcut.keys.map((key) => (
                      <kbd
                        key={key}
                        className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-line bg-mist px-2 font-mono text-[11px] font-semibold text-ink/75 shadow-[0_1px_0_rgb(16_36_29/0.08)]"
                      >
                        {key}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>About Acre</CardTitle>
              <CardDescription>Version 0.1.0</CardDescription>
            </div>
            <BrandMark className="size-10" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-[13px] leading-relaxed text-smoke">
            <p>
              A fast, local-first personal ledger built with <span className="font-medium text-ink">Rust</span>,{" "}
              <span className="font-medium text-ink">Tauri</span>, <span className="font-medium text-ink">React</span>,{" "}
              <span className="font-medium text-ink">Tailwind CSS</span> and shadcn/ui.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {["Rust storage", "Offline by default", "No accounts", "No tracking"].map((item) => (
                <div key={item} className={cn("flex items-center gap-2 rounded-md bg-mist px-3 py-2 text-xs font-medium text-ink/80")}>
                  <span className="size-1.5 rounded-md bg-sea" />
                  {item}
                </div>
              ))}
            </div>
            <p className="flex items-start gap-2 text-xs">
              <Info className="mt-0.5 size-3.5 shrink-0 text-sea-ink" />
              Budget, tax and forecast numbers are estimates to help you plan — not financial or tax advice.
            </p>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmAction === "sample"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Replace your ledger with sample data?"
        description="This replaces every entry, preset and setting with the six-month sample ledger. Export your current data first if you want to keep it."
        confirmLabel="Load sample ledger"
        destructive
        onConfirm={handleConfirm}
      />
      <ConfirmDialog
        open={confirmAction === "clear"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Clear all data?"
        description="Every entry and preset will be deleted from this device. Your name, currency and monthly budget are kept. This can't be undone."
        confirmLabel="Clear everything"
        destructive
        onConfirm={handleConfirm}
      />
    </div>
  );
}
