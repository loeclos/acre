export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  locale: string;
  zeroDecimal?: boolean;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: "USD", symbol: "$", name: "US dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", name: "Euro", locale: "de-DE" },
  { code: "GBP", symbol: "£", name: "British pound", locale: "en-GB" },
  { code: "JPY", symbol: "¥", name: "Japanese yen", locale: "en-US", zeroDecimal: true },
  { code: "CAD", symbol: "CA$", name: "Canadian dollar", locale: "en-CA" },
  { code: "AUD", symbol: "A$", name: "Australian dollar", locale: "en-AU" },
  { code: "CHF", symbol: "CHF", name: "Swiss franc", locale: "de-CH" },
  { code: "INR", symbol: "₹", name: "Indian rupee", locale: "en-IN" },
  { code: "SEK", symbol: "kr", name: "Swedish krona", locale: "sv-SE" },
  { code: "PLN", symbol: "zł", name: "Polish złoty", locale: "pl-PL" },
];

export function getCurrency(code: string): CurrencyInfo {
  return CURRENCIES.find((currency) => currency.code === code) ?? CURRENCIES[0];
}

export function currencySymbol(code: string): string {
  return getCurrency(code).symbol;
}

function fractionDigits(code: string): number {
  return getCurrency(code).zeroDecimal ? 0 : 2;
}

export interface FormatMoneyOptions {
  compact?: boolean;
  showPlus?: boolean;
  signed?: boolean;
  decimals?: number;
}

/** Formats integer cents as currency. Never throws on unknown currency codes. */
export function formatMoney(cents: number, code = "USD", options: FormatMoneyOptions = {}): string {
  const currency = getCurrency(code);
  const safeCents = Number.isFinite(cents) ? cents : 0;
  const value = safeCents / 100;
  const digits = options.decimals ?? fractionDigits(currency.code);

  let formatted: string;
  try {
    if (options.compact) {
      formatted = new Intl.NumberFormat(currency.locale, {
        style: "currency",
        currency: currency.code,
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(Math.abs(value));
    } else {
      formatted = new Intl.NumberFormat(currency.locale, {
        style: "currency",
        currency: currency.code,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(Math.abs(value));
    }
  } catch {
    formatted = `${currency.symbol}${Math.abs(value).toFixed(digits)}`;
  }

  if (safeCents < 0) {
    return `-${formatted}`;
  }
  if (options.showPlus && safeCents > 0) {
    return `+${formatted}`;
  }
  if (options.signed) {
    return `${safeCents >= 0 ? "+" : "-"}${formatted}`;
  }
  return formatted;
}

/** Short currency label for chart axes, e.g. $1.2K. */
export function formatAxisMoney(cents: number, code = "USD"): string {
  const currency = getCurrency(code);
  const value = (Number.isFinite(cents) ? cents : 0) / 100;
  try {
    return new Intl.NumberFormat(currency.locale, {
      style: "currency",
      currency: currency.code,
      notation: "compact",
      maximumFractionDigits: value >= 1000 || value <= -1000 ? 0 : 1,
    }).format(value);
  } catch {
    return `${currency.symbol}${Math.round(value)}`;
  }
}

/**
 * Parses a human-typed amount into integer cents.
 * Accepts "1,234.56", "1.234,56", "42", "$42.50", and a leading minus.
 * Returns null for empty or malformed input.
 */
export function parseAmountToCents(raw: string): number | null {
  let text = raw.trim();
  if (!text) return null;

  let negative = false;
  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1);
  }
  text = text.replace(/[^\d.,]/g, "");
  if (!text || !/\d/.test(text)) return null;
  // Allow shorthand like ".50" or ",50".
  if (text.startsWith(".") || text.startsWith(",")) text = `0${text}`;

  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    // Whichever separator comes last is the decimal separator.
    if (lastComma > lastDot) {
      text = text.replace(/\./g, "").replace(",", ".");
    } else {
      text = text.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const parts = text.split(",");
    if (parts.length > 2) {
      text = parts.join("");
    } else if (parts[1].length === 3) {
      text = parts.join("");
    } else {
      text = parts.join(".");
    }
  } else if (lastDot !== -1) {
    const parts = text.split(".");
    if (parts.length > 2) {
      // "1.234.567" — treat extra dots as thousands separators.
      text = parts.join("");
    }
  }

  if (!/^\d+(\.\d*)?$/.test(text)) return null;
  const value = Number.parseFloat(text);
  if (!Number.isFinite(value)) return null;

  const cents = Math.round(value * 100);
  if (!Number.isSafeInteger(cents) || cents > 999_999_999_999) return null;
  return negative ? -cents : cents;
}

/** Formats integer cents for an editable amount input, e.g. 123456 -> "1234.56". */
export function centsToInput(cents: number): string {
  if (!Number.isFinite(cents) || cents === 0) return "";
  return (cents / 100).toFixed(2);
}

/** Formats a percentage with a fixed number of decimals. */
export function formatPercent(value: number, digits = 1, showSign = false): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = value.toFixed(digits);
  const sign = showSign && value > 0 ? "+" : "";
  return `${sign}${rounded}%`;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return "A";
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}
