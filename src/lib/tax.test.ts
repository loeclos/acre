import { describe, expect, it } from "vitest";

import {
  calculateTax,
  jurisdictionInfo,
  quickTax,
  standardDeductionFor,
  taxCurrencyCode,
  type TaxInput,
} from "./tax";

const base: TaxInput = {
  jurisdiction: "us-single",
  annualProfitCents: 10_000_000, // $100,000
  otherIncomeCents: 0,
  deductionsCents: 0,
  useStandardDeduction: true,
  flatRatePct: 25,
};

describe("calculateTax — US federal 2025", () => {
  it("computes single filer tax at $100,000", () => {
    const result = calculateTax(base);
    expect(result.taxableCents).toBe(8_500_000);
    expect(result.standardDeductionCents).toBe(1_500_000);
    expect(result.taxCents).toBe(1_361_400);
    expect(result.effectiveRatePct).toBeCloseTo(13.614, 3);
    expect(result.marginalRatePct).toBeCloseTo(22, 5);
    expect(result.afterTaxCents).toBe(8_638_600);
    expect(result.monthlyTakeHomeCents).toBe(719_883);
    expect(result.quarterlySetAsideCents).toBe(340_350);
    expect(result.setAsidePerThousandCents).toBe(22_000);
    expect(result.bracketSlices.filter((slice) => slice.taxedCents > 0)).toHaveLength(3);
    expect(result.bracketSlices[0].taxCents).toBe(119_250);
  });

  it("uses the larger married-filing-jointly brackets and deduction", () => {
    const result = calculateTax({ ...base, jurisdiction: "us-married" });
    expect(result.standardDeductionCents).toBe(3_000_000);
    expect(result.taxableCents).toBe(7_000_000);
    expect(result.taxCents).toBe(792_300);
    expect(result.marginalRatePct).toBeCloseTo(12, 5);
    expect(result.setAsidePerThousandCents).toBe(12_000);
  });

  it("respects turning off the standard deduction", () => {
    const result = calculateTax({ ...base, useStandardDeduction: false });
    expect(result.standardDeductionCents).toBe(0);
    expect(result.taxableCents).toBe(10_000_000);
    expect(result.taxCents).toBe(1_691_400);
  });

  it("adds other income and subtracts pre-tax deductions", () => {
    const result = calculateTax({ ...base, otherIncomeCents: 1_000_000, deductionsCents: 500_000 });
    // 100k + 10k - 5k - 15k standard deduction = 90k taxable
    expect(result.taxableCents).toBe(9_000_000);
    expect(result.grossCents).toBe(11_000_000);
    expect(result.taxCents).toBeGreaterThan(calculateTax(base).taxCents);
  });

  it("never taxes below zero and reports a zero marginal rate inside the deduction", () => {
    const result = calculateTax({ ...base, annualProfitCents: 500_000 });
    expect(result.taxableCents).toBe(0);
    expect(result.taxCents).toBe(0);
    expect(result.effectiveRatePct).toBe(0);
    expect(result.marginalRatePct).toBe(0);
  });
});

describe("calculateTax — UK 2025/26", () => {
  const uk: TaxInput = { ...base, jurisdiction: "uk", annualProfitCents: 5_000_000 }; // £50,000

  it("computes basic-rate tax at £50,000", () => {
    const result = calculateTax(uk);
    expect(result.allowanceCents).toBe(1_257_000);
    expect(result.taxableCents).toBe(3_743_000);
    expect(result.taxCents).toBe(748_600);
    expect(result.effectiveRatePct).toBeCloseTo(14.972, 3);
    expect(result.marginalRatePct).toBeCloseTo(20, 5);
  });

  it("tapers the personal allowance and produces a 60% marginal rate at £110,000", () => {
    const result = calculateTax({ ...uk, annualProfitCents: 11_000_000 });
    expect(result.allowanceCents).toBe(757_000);
    expect(result.taxableCents).toBe(10_243_000);
    expect(result.taxCents).toBe(3_343_200);
    expect(result.marginalRatePct).toBeCloseTo(60, 5);
  });

  it("moves to the 45% additional rate once the allowance is gone", () => {
    const result = calculateTax({ ...uk, annualProfitCents: 13_000_000 });
    expect(result.allowanceCents).toBe(0);
    expect(result.taxableCents).toBe(13_000_000);
    expect(result.taxCents).toBe(4_470_300);
    expect(result.marginalRatePct).toBeCloseTo(45, 5);
  });
});

describe("calculateTax — flat rate", () => {
  it("applies the flat rate to profit after deductions", () => {
    const result = calculateTax({
      jurisdiction: "flat",
      annualProfitCents: 1_000_000,
      otherIncomeCents: 0,
      deductionsCents: 100_000,
      useStandardDeduction: true,
      flatRatePct: 25,
    });
    expect(result.taxableCents).toBe(900_000);
    expect(result.taxCents).toBe(225_000);
    expect(result.effectiveRatePct).toBeCloseTo(22.5, 5);
    expect(result.marginalRatePct).toBeCloseTo(25, 5);
    expect(result.bracketSlices).toHaveLength(1);
  });
});

describe("tax helpers", () => {
  it("returns jurisdiction metadata and currency hints", () => {
    expect(jurisdictionInfo("uk").currency).toBe("GBP");
    expect(jurisdictionInfo("us-single").currency).toBe("USD");
    expect(taxCurrencyCode("uk", "EUR")).toBe("GBP");
    expect(taxCurrencyCode("flat", "EUR")).toBe("EUR");
    expect(standardDeductionFor("us-single")).toBe(1_500_000);
    expect(standardDeductionFor("us-married")).toBe(3_000_000);
    expect(standardDeductionFor("uk")).toBe(0);
  });

  it("adds tax to a net amount", () => {
    expect(quickTax(10_000, 8.25, "add")).toMatchObject({ netCents: 10_000, taxCents: 825, grossCents: 10_825 });
  });

  it("removes tax from a gross amount", () => {
    expect(quickTax(10_825, 8.25, "remove")).toMatchObject({ netCents: 10_000, taxCents: 825, grossCents: 10_825 });
  });

  it("handles zero and negative values safely", () => {
    expect(quickTax(-500, 10, "add")).toMatchObject({ netCents: 0, taxCents: 0, grossCents: 0 });
    expect(quickTax(1_000, -5, "add")).toMatchObject({ netCents: 1_000, taxCents: 0, grossCents: 1_000 });
  });
});
