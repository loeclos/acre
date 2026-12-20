import { describe, expect, it } from "vitest";

import {
  centsToInput,
  formatAxisMoney,
  formatMoney,
  formatPercent,
  initialsOf,
  parseAmountToCents,
} from "./money";

describe("parseAmountToCents", () => {
  it("parses plain and decimal amounts", () => {
    expect(parseAmountToCents("42")).toBe(4200);
    expect(parseAmountToCents("42.5")).toBe(4250);
    expect(parseAmountToCents("42.50")).toBe(4250);
    expect(parseAmountToCents("12.")).toBe(1200);
    expect(parseAmountToCents("0.01")).toBe(1);
    expect(parseAmountToCents(".5")).toBe(50);
  });

  it("handles grouping separators and currency symbols", () => {
    expect(parseAmountToCents("1,234.56")).toBe(123456);
    expect(parseAmountToCents("1.234,56")).toBe(123456);
    expect(parseAmountToCents("$1,200")).toBe(120000);
    expect(parseAmountToCents("€ 99,90")).toBe(9990);
    expect(parseAmountToCents("5,75")).toBe(575);
    expect(parseAmountToCents("1,234")).toBe(123400);
  });

  it("supports a leading minus", () => {
    expect(parseAmountToCents("-12.50")).toBe(-1250);
  });

  it("rounds to the nearest cent", () => {
    expect(parseAmountToCents("0.005")).toBe(1);
    expect(parseAmountToCents("10.999")).toBe(1100);
  });

  it("returns null for empty or malformed input", () => {
    expect(parseAmountToCents("")).toBeNull();
    expect(parseAmountToCents("   ")).toBeNull();
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents(".")).toBeNull();
    expect(parseAmountToCents("-")).toBeNull();
  });
});

describe("formatMoney", () => {
  it("formats USD amounts", () => {
    expect(formatMoney(123456, "USD")).toBe("$1,234.56");
    expect(formatMoney(0, "USD")).toBe("$0.00");
    expect(formatMoney(575, "USD")).toBe("$5.75");
  });

  it("formats negatives, explicit plus signs and zero-decimal currencies", () => {
    expect(formatMoney(-123456, "USD")).toBe("-$1,234.56");
    expect(formatMoney(123456, "USD", { showPlus: true })).toBe("+$1,234.56");
    expect(formatMoney(-575, "USD", { showPlus: true })).toBe("-$5.75");
    expect(formatMoney(120_000, "JPY")).toBe("¥1,200");
    expect(formatMoney(123456, "USD", { decimals: 0 })).toBe("$1,235");
    expect(formatMoney(-12_345_600, "USD", { compact: true })).toBe("-$123.5K");
    expect(formatMoney(-12_345_600, "USD", { compact: true, showPlus: true })).toBe("-$123.5K");
  });

  it("falls back to USD for unknown currencies", () => {
    expect(formatMoney(1000, "NOPE")).toBe("$10.00");
  });

  it("formats compact axis labels", () => {
    expect(formatAxisMoney(123456_00, "USD")).toBe("$123K");
    expect(formatAxisMoney(0, "USD")).toBe("$0");
  });
});

describe("small formatting helpers", () => {
  it("converts cents to input strings", () => {
    expect(centsToInput(0)).toBe("");
    expect(centsToInput(123456)).toBe("1234.56");
    expect(centsToInput(575)).toBe("5.75");
  });

  it("formats percentages", () => {
    expect(formatPercent(12.345, 1)).toBe("12.3%");
    expect(formatPercent(12.345, 1, true)).toBe("+12.3%");
    expect(formatPercent(Number.NaN)).toBe("—");
  });

  it("derives initials", () => {
    expect(initialsOf("Alex Morgan")).toBe("AM");
    expect(initialsOf("  sam  ")).toBe("S");
    expect(initialsOf("")).toBe("A");
  });
});
