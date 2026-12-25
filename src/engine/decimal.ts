/**
 * Exact decimal & currency calculation helpers.
 * Uses integer-scaled rounding to prevent IEEE 754 floating-point drift (e.g. 0.1 + 0.2 !== 0.3).
 */

export function sanitizeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function clampNonNegative(value: unknown): number {
  const n = sanitizeNumber(value, 0);
  return n < 0 ? 0 : n;
}

/** Round to fixed decimal places safely using exponential shift to avoid binary float artifacts */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  // Add tiny epsilon with sign to eliminate 1.005 * 100 = 100.49999999999999 errors
  const shifted = Math.round((value + Math.sign(value) * 1e-12) * factor);
  const res = shifted / factor;
  return Object.is(res, -0) ? 0 : res;
}

/** Round CNY money to 2 decimal places */
export function roundMoney(value: number): number {
  return roundTo(value, 2);
}

/** Round area to 4 decimal places internally, display 2-3 */
export function roundArea(value: number, decimals = 4): number {
  return roundTo(value, decimals);
}

/** Exact addition of monetary values in integer cents */
export function addMoney(...values: number[]): number {
  let cents = 0;
  for (const v of values) {
    cents += Math.round(roundMoney(sanitizeNumber(v, 0)) * 100);
  }
  return cents / 100;
}

/** Exact subtraction of monetary values in integer cents */
export function subMoney(a: number, b: number): number {
  const ca = Math.round(roundMoney(sanitizeNumber(a, 0)) * 100);
  const cb = Math.round(roundMoney(sanitizeNumber(b, 0)) * 100);
  return (ca - cb) / 100;
}

/** Multiply value by rate/quantity and round to money */
export function mulMoney(a: number, b: number): number {
  return roundMoney(sanitizeNumber(a, 0) * sanitizeNumber(b, 0));
}

/** Safe division that never yields NaN or Infinity */
export function divSafe(numerator: number, denominator: number, fallback = 0): number {
  const n = sanitizeNumber(numerator, 0);
  const d = sanitizeNumber(denominator, 0);
  if (Math.abs(d) < 1e-12) return fallback;
  const result = n / d;
  return Number.isFinite(result) ? result : fallback;
}

/** Ceiling step rounding for area (e.g. step = 0.05 or 0.1 or 0.5) */
export function ceilAreaStep(area: number, step: number): number {
  const safeArea = clampNonNegative(area);
  if (step <= 0 || safeArea === 0) return roundArea(safeArea, 4);
  // Scale to avoid floating point issues like 0.3 / 0.1 = 3.0000000000000004
  const ratio = safeArea / step;
  const ceiled = Math.ceil(roundTo(ratio, 9));
  return roundArea(ceiled * step, 4);
}

export function formatMoney(value: number, withSymbol = true): string {
  const safe = roundMoney(sanitizeNumber(value, 0));
  const formatted = safe.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withSymbol ? `¥${formatted}` : formatted;
}

export function formatArea(value: number): string {
  const safe = roundTo(sanitizeNumber(value, 0), 2);
  return safe.toFixed(2);
}

export function formatPercent(value: number): string {
  const safe = roundTo(sanitizeNumber(value, 0), 1);
  return `${safe.toFixed(1)}%`;
}
