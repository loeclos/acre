import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, Calculator, Info, Landmark, PiggyBank, WalletCards } from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { PercentInput } from "@/components/ui/percent-input";
import { Segmented } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatDateMedium, monthsElapsedInYear } from "@/lib/date";
import { formatMoney, formatPercent } from "@/lib/money";
import { ytdProfit } from "@/lib/stats";
import {
  TAX_JURISDICTIONS,
  calculateTax,
  jurisdictionInfo,
  quickTax,
  standardDeductionFor,
  taxCurrencyCode,
  type TaxJurisdiction,
} from "@/lib/tax";
import type { Snapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface TaxStudioPageProps {
  snapshot: Snapshot;
}

const QUICK_RATE_PRESETS = [8.25, 10, 20];

function bracketRangeLabel(fromCents: number, toCents: number | null, currency: string): string {
  const from = formatMoney(fromCents, currency, { decimals: 0 });
  if (toCents === null) return `Over ${from}`;
  return `${from} – ${formatMoney(toCents, currency, { decimals: 0 })}`;
}

export function TaxStudioPage({ snapshot }: TaxStudioPageProps) {
  const { transactions, settings } = snapshot;
  const ledgerCurrency = settings.currency;
  const now = React.useMemo(() => new Date(), []);

  const ytd = React.useMemo(() => ytdProfit(transactions, now), [transactions, now]);
  const monthsElapsed = monthsElapsedInYear(now);
  const annualizedLedgerProfit = React.useMemo(
    () => Math.max(0, Math.round((ytd.profit * 12) / Math.max(0.1, monthsElapsed))),
    [ytd.profit, monthsElapsed],
  );

  const [jurisdiction, setJurisdiction] = React.useState<TaxJurisdiction>("us-single");
  const [annualProfit, setAnnualProfit] = React.useState<number | null>(9_500_000);
  const [otherIncome, setOtherIncome] = React.useState<number | null>(null);
  const [deductions, setDeductions] = React.useState<number | null>(null);
  const [useStandardDeduction, setUseStandardDeduction] = React.useState(true);
  const [flatRatePct, setFlatRatePct] = React.useState(25);

  const [quickMode, setQuickMode] = React.useState<"add" | "remove">("add");
  const [quickAmount, setQuickAmount] = React.useState<number | null>(10_000);
  const [quickRatePct, setQuickRatePct] = React.useState(8.25);

  const info = jurisdictionInfo(jurisdiction);
  const taxCurrency = taxCurrencyCode(jurisdiction, ledgerCurrency);
  const isUS = jurisdiction === "us-single" || jurisdiction === "us-married";
  const isFlat = jurisdiction === "flat";
  const isUK = jurisdiction === "uk";

  const result = React.useMemo(
    () =>
      calculateTax({
        jurisdiction,
        annualProfitCents: annualProfit ?? 0,
        otherIncomeCents: otherIncome ?? 0,
        deductionsCents: deductions ?? 0,
        useStandardDeduction,
        flatRatePct,
      }),
    [jurisdiction, annualProfit, otherIncome, deductions, useStandardDeduction, flatRatePct],
  );

  const quick = React.useMemo(() => quickTax(quickAmount ?? 0, quickRatePct, quickMode), [quickAmount, quickRatePct, quickMode]);

  const activeSlices = result.bracketSlices.filter((slice) => slice.taxedCents > 0);
  const taxShare = result.grossCents > 0 ? Math.min(100, Math.max(0, (result.taxCents / result.grossCents) * 100)) : 0;
  const suggestedReserve = Math.max(0, Math.round((Math.max(0, ytd.profit) * result.effectiveRatePct) / 100));

  const handleUseLedger = () => {
    if (annualizedLedgerProfit <= 0) {
      toast.info("No positive year-to-date profit yet", {
        description: "Add some profit or lower your spending, then try this again.",
      });
      return;
    }
    setAnnualProfit(annualizedLedgerProfit);
    toast.success("Annual profit filled from your ledger", {
      description: `${formatMoney(ytd.profit, ledgerCurrency, { decimals: 0 })} year-to-date profit, annualized over ${monthsElapsed.toFixed(1)} months.`,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] sm:text-[27px]">
            Know what to set aside.
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-smoke">
            Estimate income tax from an annual profit figure, see which brackets do the work, and calculate tax on a single amount.
          </p>
        </div>
        <span className="font-display inline-flex items-center gap-2 rounded-md border border-line bg-white px-2.5 py-1 text-[11px] text-smoke">
          <Info className="size-3.5 text-berry" />
          Estimates only · not tax advice
        </span>
      </div>

      {/* Estimator + result */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Income tax estimator</CardTitle>
              <CardDescription>Plug in a yearly figure. Change jurisdiction to compare.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div>
              <Label htmlFor="tax-jurisdiction">Tax jurisdiction</Label>
              <Select value={jurisdiction} onValueChange={(value) => setJurisdiction(value as TaxJurisdiction)}>
                <SelectTrigger id="tax-jurisdiction" className="mt-2 h-11 rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAX_JURISDICTIONS.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1.5 text-[11px] text-smoke">{info.note}</p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="tax-profit">Annual profit / income</Label>
                  <button
                    type="button"
                    onClick={handleUseLedger}
                    className="rounded-md text-[12px] font-semibold text-sea-ink underline-offset-4 transition-colors hover:text-ink hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none"
                  >
                    Use ledger YTD
                  </button>
                </div>
                <MoneyInput
                  id="tax-profit"
                  value={annualProfit}
                  onChange={setAnnualProfit}
                  currency={taxCurrency}
                  size="lg"
                  placeholder="0.00"
                  className="mt-2"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">
                  Pre-tax profit or salary for the year, in {taxCurrency}. Ledger annualized:{" "}
                  <span className="font-medium text-ink/75">{formatMoney(annualizedLedgerProfit, taxCurrency, { decimals: 0 })}</span>
                  {taxCurrency !== ledgerCurrency && " (no FX conversion)"}.
                </p>
              </div>
              <div>
                <Label htmlFor="tax-other">Other annual income</Label>
                <MoneyInput
                  id="tax-other"
                  value={otherIncome}
                  onChange={setOtherIncome}
                  currency={taxCurrency}
                  size="lg"
                  placeholder="0.00"
                  className="mt-2"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">Interest, dividends, a second job — anything taxed alongside it.</p>
              </div>
              <div>
                <Label htmlFor="tax-deductions">Pre-tax deductions</Label>
                <MoneyInput
                  id="tax-deductions"
                  value={deductions}
                  onChange={setDeductions}
                  currency={taxCurrency}
                  placeholder="0.00"
                  className="mt-2"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">Retirement, HSA or pension contributions that lower taxable income.</p>
              </div>

              {isUS && (
                <div className="flex items-center justify-between gap-4 rounded-md bg-mist px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">Standard deduction</div>
                    <div className="mt-0.5 text-xs text-smoke">
                      Apply {formatMoney(standardDeductionFor(jurisdiction), taxCurrency, { decimals: 0 })} automatically
                    </div>
                  </div>
                  <Switch checked={useStandardDeduction} onCheckedChange={setUseStandardDeduction} aria-label="Apply standard deduction" />
                </div>
              )}

              {isFlat && (
                <div>
                  <Label htmlFor="tax-flat">Flat tax rate</Label>
                  <PercentInput id="tax-flat" value={flatRatePct} onChange={setFlatRatePct} max={100} className="mt-2 h-10" />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-smoke">One rate applied to profit after deductions.</p>
                </div>
              )}

              {isUK && (
                <div className="rounded-md bg-mist px-4 py-3 text-xs leading-relaxed text-smoke">
                  <span className="font-medium text-ink">Personal allowance</span> — £12,570, tapered by £1 for every £2 earned over £100,000.
                  That taper creates an effective 60% marginal rate between £100k and £125,140.
                </div>
              )}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-md border border-line px-3.5 py-3 text-[11px] leading-relaxed text-smoke">
              <Info className="mt-0.5 size-3.5 shrink-0 text-sea-ink" />
              <span>
                {isUS && "Uses 2025 US federal brackets and standard deduction. State and local taxes, credits and FICA are not included. "}
                {isUK && "Uses 2025/26 income tax rates for England, Wales and Northern Ireland. Scottish rates, National Insurance and credits are not included. "}
                {isFlat && "A simple flat-rate estimate on profit after deductions. "}
                Brackets are applied to the {info.currency ?? ledgerCurrency} amount you enter above.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Result */}
        <section className="relative overflow-hidden rounded-lg bg-ink p-4 text-white shadow-card sm:p-5 xl:col-span-5">
          <div className="relative flex h-full flex-col">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-white/55">Estimated annual tax</span>
              <span className="rounded-md border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white/65">
                {info.shortLabel}
              </span>
            </div>
            <div className="font-display mt-3 text-[38px] leading-none tracking-[-0.035em] tabular-nums sm:text-[44px]">
              {formatMoney(result.taxCents, taxCurrency)}
            </div>
            <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
              <span>
                Effective rate <span className="font-mono font-semibold text-white/85">{formatPercent(result.effectiveRatePct, 1)}</span>
              </span>
              <span className="size-1 rounded-md bg-white/25" />
              <span>
                Marginal rate <span className="font-mono font-semibold text-white/85">{formatPercent(result.marginalRatePct, 1)}</span>
              </span>
            </div>

            <div className="mt-6">
              <div className="flex h-2.5 w-full overflow-hidden rounded-sm bg-white/10">
                <div className="h-full bg-berry transition-[width] duration-500" style={{ width: `${taxShare}%` }} />
                <div className="h-full bg-sea transition-[width] duration-500" style={{ width: `${100 - taxShare}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-white/45">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-berry" />
                  Tax {formatPercent(taxShare, 1)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-sea" />
                  Take-home {formatPercent(100 - taxShare, 1)}
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-white/10 pt-5">
              <div>
                <div className="text-[11px] text-white/40">After-tax income</div>
                <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{formatMoney(result.afterTaxCents, taxCurrency)}</div>
              </div>
              <div>
                <div className="text-[11px] text-white/40">Monthly take-home</div>
                <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{formatMoney(result.monthlyTakeHomeCents, taxCurrency)}</div>
              </div>
              <div>
                <div className="text-[11px] text-white/40">Reserve per {formatMoney(100_000, taxCurrency, { decimals: 0 })} profit</div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-sun tabular-nums">
                  {formatMoney(result.setAsidePerThousandCents, taxCurrency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-white/40">Set aside each quarter</div>
                <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{formatMoney(result.quarterlySetAsideCents, taxCurrency)}</div>
              </div>
            </div>

            <div className="mt-auto pt-6 text-[11px] leading-relaxed text-white/40">
              Taxable income {formatMoney(result.taxableCents, taxCurrency, { decimals: 0 })} after{" "}
              {formatMoney(result.deductionsCents + result.allowanceCents + result.standardDeductionCents, taxCurrency, { decimals: 0 })} in deductions and allowances.
            </div>
          </div>
        </section>
      </div>

      {/* Brackets + quick calculator */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>How it&apos;s built</CardTitle>
              <CardDescription>Taxable income by bracket · {info.note}</CardDescription>
            </div>
            <span className="flex size-9 items-center justify-center rounded-md bg-sea-soft text-sea-ink">
              <Landmark className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {activeSlices.length === 0 ? (
              <div className="rounded-md bg-mist p-4 text-sm leading-relaxed text-smoke">
                <span className="font-medium text-ink">No tax is due on this estimate.</span> After deductions and allowances, taxable income is{" "}
                {formatMoney(result.taxableCents, taxCurrency, { decimals: 0 })}. Try a higher annual profit to see brackets fill in.
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-4">
                  {activeSlices.map((slice) => (
                    <div key={slice.ratePct} className="grid grid-cols-[50px_minmax(0,1fr)_96px] items-center gap-3 sm:grid-cols-[56px_minmax(0,1fr)_112px] sm:gap-4">
                      <span className="inline-flex h-7 w-[50px] items-center justify-center rounded-md bg-sea-soft font-mono text-xs text-ink sm:w-[56px]">
                        {slice.ratePct}%
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[11px] text-smoke">
                          <span>{bracketRangeLabel(slice.fromCents, slice.toCents, taxCurrency)}</span>
                          <span className="font-mono">{formatMoney(slice.taxedCents, taxCurrency, { decimals: 0 })} taxed</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-md bg-mist">
                          <div
                            className="h-full rounded-md bg-sea transition-[width] duration-500"
                            style={{ width: `${Math.max(3, (slice.taxedCents / Math.max(1, result.taxableCents)) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-right font-mono text-sm font-semibold tabular-nums">{formatMoney(slice.taxCents, taxCurrency)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
                  <span className="text-sm font-medium">Total estimated tax</span>
                  <span className="font-mono text-base font-semibold tabular-nums">{formatMoney(result.taxCents, taxCurrency)}</span>
                </div>
                <div className="mt-4 flex items-start gap-2 rounded-md bg-mist px-3.5 py-3 text-[11px] leading-relaxed text-smoke">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-sea-ink" />
                  <span>
                    Your marginal rate is {formatPercent(result.marginalRatePct, 1)}. The next {formatMoney(100_000, taxCurrency, { decimals: 0 })} of profit would add about{" "}
                    <span className="font-medium text-ink/80">{formatMoney(result.setAsidePerThousandCents, taxCurrency)}</span> of tax.
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Quick tax on an amount</CardTitle>
              <CardDescription>Add tax to a net price, or pull it out of a gross one.</CardDescription>
            </div>
            <span className="flex size-9 items-center justify-center rounded-md bg-sun-soft text-sun-ink">
              <Calculator className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <Segmented
              options={[
                { value: "add", label: "Add tax" },
                { value: "remove", label: "Remove tax" },
              ]}
              value={quickMode}
              onChange={setQuickMode}
              ariaLabel="Quick tax mode"
              size="sm"
            />

            <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_112px]">
              <div>
                <Label htmlFor="quick-amount">{quickMode === "add" ? "Net price before tax" : "Gross price including tax"}</Label>
                <MoneyInput
                  id="quick-amount"
                  value={quickAmount}
                  onChange={setQuickAmount}
                  currency={ledgerCurrency}
                  size="lg"
                  placeholder="0.00"
                  className="mt-2"
                />
              </div>
              <div>
                <Label htmlFor="quick-rate">Tax rate</Label>
                <PercentInput id="quick-rate" value={quickRatePct} onChange={setQuickRatePct} max={1000} className="mt-2 h-12 rounded-md text-base" />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-smoke">Common rates</span>
              {QUICK_RATE_PRESETS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setQuickRatePct(rate)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35",
                    quickRatePct === rate ? "bg-ink text-white" : "bg-mist text-smoke hover:bg-sea-soft hover:text-ink",
                  )}
                >
                  {rate}%
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-md bg-mist p-3.5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-smoke">
                  <ArrowUpRight className="size-4 text-smoke/70" />
                  Net amount
                </span>
                <span className="font-mono font-medium tabular-nums">{formatMoney(quick.netCents, ledgerCurrency)}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-smoke">
                  <Calculator className="size-4 text-smoke/70" />
                  Tax at {quickRatePct}%
                </span>
                <span className="font-mono font-medium tabular-nums">{formatMoney(quick.taxCents, ledgerCurrency)}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                <span className="text-sm font-semibold">Gross total</span>
                <span className="font-display text-[22px] leading-none font-semibold tracking-[-0.02em] tabular-nums">
                  {formatMoney(quick.grossCents, ledgerCurrency)}
                </span>
              </div>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-smoke">
              {quickMode === "add"
                ? "Add tax: tax = net × rate, then gross = net + tax."
                : "Remove tax: net = gross ÷ (1 + rate), then tax = gross − net."}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tax pot from ledger */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Tax pot from your ledger</CardTitle>
            <CardDescription>A sanity check based on your logged profit this year</CardDescription>
          </div>
          <span className="hidden items-center gap-2 rounded-md bg-mist px-3 py-1.5 text-[11px] font-medium text-smoke sm:inline-flex">
            {formatDateMedium(ytd.start)} – {formatDateMedium(ytd.end)}
          </span>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-stretch">
            <div className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-smoke">
                  <WalletCards className="size-3.5 text-sea-ink" />
                  Year-to-date profit in {ledgerCurrency}
                </div>
                <div
                  className={cn(
                    "font-display mt-2 text-[38px] leading-none font-semibold tracking-[-0.04em] tabular-nums sm:text-[44px]",
                    ytd.profit >= 0 ? "text-sea-ink" : "text-destructive",
                  )}
                >
                  {formatMoney(ytd.profit, ledgerCurrency, { showPlus: true })}
                </div>
                <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-smoke">
                  {formatMoney(ytd.income, ledgerCurrency, { decimals: 0 })} profit minus {formatMoney(ytd.expense, ledgerCurrency, { decimals: 0 })} spending so far this year.
                  {ytd.profit > 0
                    ? " Apply your estimated effective rate to see what to keep aside for tax."
                    : " There's no positive profit to reserve against yet."}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-md bg-mist px-3.5 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-smoke">
                    <ArrowDownLeft className="size-3.5 text-sea-ink" />
                    Profit logged
                  </div>
                  <div className="mt-1.5 font-mono text-[13px] font-semibold tabular-nums">{formatMoney(ytd.income, ledgerCurrency, { decimals: 0 })}</div>
                </div>
                <div className="rounded-md bg-mist px-3.5 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-smoke">
                    <ArrowUpRight className="size-3.5 text-berry" />
                    Spent
                  </div>
                  <div className="mt-1.5 font-mono text-[13px] font-semibold tabular-nums">{formatMoney(ytd.expense, ledgerCurrency, { decimals: 0 })}</div>
                </div>
                <div className="rounded-md bg-mist px-3.5 py-3">
                  <div className="text-[11px] text-smoke">Annualized profit</div>
                  <div className="mt-1.5 font-mono text-[13px] font-semibold tabular-nums">
                    {formatMoney(annualizedLedgerProfit, ledgerCurrency, { decimals: 0 })}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative flex flex-col justify-between overflow-hidden rounded-lg bg-sun p-4 text-ink sm:p-5">
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display flex items-center gap-2 text-xs">
                    <PiggyBank className="size-4 text-berry" />
                    Suggested tax pot
                  </span>
                  <span className="font-display rounded-md bg-white/70 px-2 py-0.5 font-mono text-[10px]">
                    {formatPercent(result.effectiveRatePct, 1)} effective
                  </span>
                </div>
                <div className="font-display mt-2.5 text-[36px] leading-none tracking-[-0.035em] tabular-nums sm:text-[40px]">
                  {formatMoney(suggestedReserve, ledgerCurrency, { decimals: 0 })}
                </div>
                <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-ink/75">
                  {formatPercent(result.effectiveRatePct, 1)} × {formatMoney(Math.max(0, ytd.profit), ledgerCurrency, { decimals: 0 })} year-to-date profit. Move it to a separate savings pot so quarter-end feels boring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickRatePct(Math.round(result.effectiveRatePct * 100) / 100)}
                className="font-display relative mt-4 inline-flex w-fit items-center gap-2 rounded-md bg-ink px-3.5 py-2.5 text-xs text-white transition-colors outline-none hover:bg-ink-soft focus-visible:ring-[3px] focus-visible:ring-black/30"
              >
                <Calculator className="size-3.5 text-sun" />
                Use {formatPercent(result.effectiveRatePct, 1)} in quick tax
              </button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
