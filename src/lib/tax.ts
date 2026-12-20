export type TaxJurisdiction = "us-single" | "us-married" | "uk" | "flat";

export interface TaxJurisdictionInfo {
  id: TaxJurisdiction;
  label: string;
  shortLabel: string;
  note: string;
  currency: "USD" | "GBP" | null;
}

export const TAX_JURISDICTIONS: TaxJurisdictionInfo[] = [
  { id: "us-single", label: "United States · Single", shortLabel: "US Single", note: "Federal, 2025 brackets", currency: "USD" },
  { id: "us-married", label: "United States · Married filing jointly", shortLabel: "US Joint", note: "Federal, 2025 brackets", currency: "USD" },
  { id: "uk", label: "United Kingdom · England, Wales & NI", shortLabel: "UK", note: "Income tax, 2025/26", currency: "GBP" },
  { id: "flat", label: "Custom flat rate", shortLabel: "Flat rate", note: "One rate on taxable profit", currency: null },
];

export function jurisdictionInfo(id: TaxJurisdiction): TaxJurisdictionInfo {
  return TAX_JURISDICTIONS.find((item) => item.id === id) ?? TAX_JURISDICTIONS[0];
}

/** The currency a jurisdiction's thresholds are expressed in. Flat-rate uses the ledger currency. */
export function taxCurrencyCode(jurisdiction: TaxJurisdiction, ledgerCurrency: string): string {
  return jurisdictionInfo(jurisdiction).currency ?? ledgerCurrency;
}

export interface TaxInput {
  jurisdiction: TaxJurisdiction;
  annualProfitCents: number;
  otherIncomeCents: number;
  deductionsCents: number;
  useStandardDeduction: boolean;
  flatRatePct: number;
}

export interface BracketSlice {
  ratePct: number;
  fromCents: number;
  toCents: number | null;
  taxedCents: number;
  taxCents: number;
}

export interface TaxResult {
  jurisdiction: TaxJurisdiction;
  grossCents: number;
  deductionsCents: number;
  allowanceCents: number;
  standardDeductionCents: number;
  taxableCents: number;
  taxCents: number;
  effectiveRatePct: number;
  marginalRatePct: number;
  afterTaxCents: number;
  monthlyTakeHomeCents: number;
  quarterlySetAsideCents: number;
  setAsidePerThousandCents: number;
  bracketSlices: BracketSlice[];
}

interface Bracket {
  fromCents: number;
  toCents: number | null;
  ratePct: number;
}

const dollars = (value: number) => Math.round(value * 100);

// IRS federal income tax brackets, 2025 (Rev. Proc. 2024-40).
const US_SINGLE_BRACKETS: Bracket[] = [
  { fromCents: dollars(0), toCents: dollars(11_925), ratePct: 10 },
  { fromCents: dollars(11_925), toCents: dollars(48_475), ratePct: 12 },
  { fromCents: dollars(48_475), toCents: dollars(103_350), ratePct: 22 },
  { fromCents: dollars(103_350), toCents: dollars(197_300), ratePct: 24 },
  { fromCents: dollars(197_300), toCents: dollars(250_525), ratePct: 32 },
  { fromCents: dollars(250_525), toCents: dollars(626_350), ratePct: 35 },
  { fromCents: dollars(626_350), toCents: null, ratePct: 37 },
];

const US_MARRIED_BRACKETS: Bracket[] = [
  { fromCents: dollars(0), toCents: dollars(23_850), ratePct: 10 },
  { fromCents: dollars(23_850), toCents: dollars(96_950), ratePct: 12 },
  { fromCents: dollars(96_950), toCents: dollars(206_700), ratePct: 22 },
  { fromCents: dollars(206_700), toCents: dollars(394_600), ratePct: 24 },
  { fromCents: dollars(394_600), toCents: dollars(501_050), ratePct: 32 },
  { fromCents: dollars(501_050), toCents: dollars(751_600), ratePct: 35 },
  { fromCents: dollars(751_600), toCents: null, ratePct: 37 },
];

// UK income tax rates and bands, 2025/26 (England, Wales and Northern Ireland).
const UK_PERSONAL_ALLOWANCE = dollars(12_570);
const UK_TAPER_THRESHOLD = dollars(100_000);
const UK_BRACKETS: Bracket[] = [
  { fromCents: dollars(0), toCents: dollars(37_700), ratePct: 20 },
  { fromCents: dollars(37_700), toCents: dollars(125_140), ratePct: 40 },
  { fromCents: dollars(125_140), toCents: null, ratePct: 45 },
];

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function applyBrackets(taxableCents: number, brackets: Bracket[]): { taxCents: number; slices: BracketSlice[] } {
  let taxCents = 0;
  const slices: BracketSlice[] = brackets.map((bracket) => {
    const upper = bracket.toCents ?? Number.POSITIVE_INFINITY;
    const taxedCents = Math.max(0, Math.min(taxableCents, upper) - bracket.fromCents);
    const sliceTax = Math.round((taxedCents * bracket.ratePct) / 100);
    taxCents += sliceTax;
    return {
      ratePct: bracket.ratePct,
      fromCents: bracket.fromCents,
      toCents: bracket.toCents,
      taxedCents,
      taxCents: sliceTax,
    };
  });
  return { taxCents, slices };
}

export function standardDeductionFor(jurisdiction: TaxJurisdiction): number {
  if (jurisdiction === "us-single") return dollars(15_000);
  if (jurisdiction === "us-married") return dollars(30_000);
  return 0;
}

interface RawEstimate {
  grossCents: number;
  deductionsCents: number;
  allowanceCents: number;
  standardDeductionCents: number;
  taxableCents: number;
  taxCents: number;
  bracketSlices: BracketSlice[];
}

function estimateRaw(input: TaxInput, annualProfitCents: number): RawEstimate {
  const profit = nonNegative(annualProfitCents);
  const other = nonNegative(input.otherIncomeCents);
  const deductions = nonNegative(input.deductionsCents);
  const grossCents = profit + other;

  if (input.jurisdiction === "flat") {
    const rate = Math.min(100, Math.max(0, Number.isFinite(input.flatRatePct) ? input.flatRatePct : 0));
    const taxableCents = Math.max(0, grossCents - deductions);
    const taxCents = Math.round((taxableCents * rate) / 100);
    return {
      grossCents,
      deductionsCents: Math.min(deductions, grossCents),
      allowanceCents: 0,
      standardDeductionCents: 0,
      taxableCents,
      taxCents,
      bracketSlices: [
        {
          ratePct: rate,
          fromCents: 0,
          toCents: null,
          taxedCents: taxableCents,
          taxCents,
        },
      ],
    };
  }

  if (input.jurisdiction === "uk") {
    const adjustedIncome = Math.max(0, grossCents - deductions);
    // Personal allowance is reduced by £1 for every £2 of income over £100,000.
    const excess = Math.max(0, adjustedIncome - UK_TAPER_THRESHOLD);
    const allowanceCents = Math.max(0, UK_PERSONAL_ALLOWANCE - Math.floor(excess / 2));
    const taxableCents = Math.max(0, adjustedIncome - allowanceCents);
    const { taxCents, slices } = applyBrackets(taxableCents, UK_BRACKETS);
    return {
      grossCents,
      deductionsCents: Math.min(deductions, grossCents),
      allowanceCents,
      standardDeductionCents: 0,
      taxableCents,
      taxCents,
      bracketSlices: slices,
    };
  }

  const incomeAfterDeductions = Math.max(0, grossCents - deductions);
  const standardDeductionCents = input.useStandardDeduction ? standardDeductionFor(input.jurisdiction) : 0;
  const taxableCents = Math.max(0, incomeAfterDeductions - standardDeductionCents);
  const brackets = input.jurisdiction === "us-married" ? US_MARRIED_BRACKETS : US_SINGLE_BRACKETS;
  const { taxCents, slices } = applyBrackets(taxableCents, brackets);
  return {
    grossCents,
    deductionsCents: Math.min(deductions, grossCents),
    allowanceCents: 0,
    standardDeductionCents,
    taxableCents,
    taxCents,
    bracketSlices: slices,
  };
}

function finalize(input: TaxInput, raw: RawEstimate, marginalRatePct: number): TaxResult {
  const effectiveRatePct = raw.grossCents > 0 ? (raw.taxCents / raw.grossCents) * 100 : 0;
  return {
    jurisdiction: input.jurisdiction,
    grossCents: raw.grossCents,
    deductionsCents: raw.deductionsCents,
    allowanceCents: raw.allowanceCents,
    standardDeductionCents: raw.standardDeductionCents,
    taxableCents: raw.taxableCents,
    taxCents: raw.taxCents,
    effectiveRatePct,
    marginalRatePct,
    afterTaxCents: raw.grossCents - raw.taxCents,
    monthlyTakeHomeCents: Math.round((raw.grossCents - raw.taxCents) / 12),
    quarterlySetAsideCents: Math.round(raw.taxCents / 4),
    setAsidePerThousandCents: Math.round(100_000 * (marginalRatePct / 100)),
    bracketSlices: raw.bracketSlices,
  };
}

/** Estimates annual income tax and the amount to set aside from each additional profit. */
export function calculateTax(input: TaxInput): TaxResult {
  const profit = nonNegative(input.annualProfitCents);
  const raw = estimateRaw(input, profit);

  // Measuring a small step of extra profit captures allowance taper and deduction phase-ins
  // (for example the UK's effective 60% marginal rate between £100k and £125,140).
  // $10 keeps the result stable around bracket edges while resolving the £1-for-£2 taper.
  const step = dollars(10);
  const bumped = estimateRaw(input, profit + step);
  const marginalRatePct = step > 0 ? Math.max(0, ((bumped.taxCents - raw.taxCents) / step) * 100) : 0;

  return finalize(input, raw, marginalRatePct);
}

export interface QuickTaxResult {
  netCents: number;
  taxCents: number;
  grossCents: number;
  ratePct: number;
}

/** Adds tax to a net amount, or extracts tax from a gross amount. */
export function quickTax(amountCents: number, ratePct: number, mode: "add" | "remove"): QuickTaxResult {
  const amount = nonNegative(amountCents);
  const rate = Math.min(1000, Math.max(0, Number.isFinite(ratePct) ? ratePct : 0));
  if (mode === "add") {
    const taxCents = Math.round((amount * rate) / 100);
    return { netCents: amount, taxCents, grossCents: amount + taxCents, ratePct: rate };
  }
  const netCents = Math.round(amount / (1 + rate / 100));
  return { netCents, taxCents: amount - netCents, grossCents: amount, ratePct: rate };
}
