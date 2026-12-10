export interface FormatINROptions {
  /** Treat numeric input as paise and divide by 100 before formatting. Defaults to false (rupees). */
  fromPaise?: boolean;
  /** Prefix with INR Rupee symbol (₹). Defaults to true. */
  showSymbol?: boolean;
  /** Number of decimal digits (0 or 2). Defaults to 0 for whole rupees if no fractional part, else 2 unless overridden. */
  decimals?: number;
}

/**
 * Convert integer paise to rupees with exact 2-decimal precision.
 */
export function paiseToINR(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

/**
 * Convert rupees to integer paise safely.
 */
export function inrToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/**
 * Group an integer digit string using the Indian numbering system (xx,xx,xxx).
 */
function groupIndianDigits(integerDigits: string): string {
  if (integerDigits.length <= 3) return integerDigits;
  const lastThree = integerDigits.slice(-3);
  const rest = integerDigits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

/**
 * Deterministic pure-JS Indian Rupee formatter (no Intl / Hermes ICU dependency).
 */
export function formatINR(amount: number, options: FormatINROptions = {}): string {
  const { fromPaise = false, showSymbol = true, decimals } = options;

  const safeValue = Number.isFinite(amount) ? (fromPaise ? paiseToINR(amount) : amount) : 0;
  const isNegative = safeValue < 0;
  const absPaise = Math.round(Math.abs(safeValue) * 100);
  const wholePart = Math.floor(absPaise / 100);
  const fracPaise = absPaise % 100;

  const resolvedDecimals =
    typeof decimals === 'number' ? Math.max(0, Math.min(2, decimals)) : fracPaise === 0 ? 0 : 2;

  const formattedInt = groupIndianDigits(String(wholePart));
  const fracStr =
    resolvedDecimals === 0
      ? ''
      : `.${String(fracPaise).padStart(2, '0').slice(0, resolvedDecimals)}`;

  const sign = isNegative ? '-' : '';
  const symbol = showSymbol ? '₹' : '';
  return `${sign}${symbol}${formattedInt}${fracStr}`;
}

/**
 * Convenience wrapper for endpoints whose money fields are integer paise.
 */
export function formatPaiseINR(
  paise: number,
  options: Omit<FormatINROptions, 'fromPaise'> = {}
): string {
  return formatINR(paise, { ...options, fromPaise: true });
}
