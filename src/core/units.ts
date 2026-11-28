import type { Currency, UnitSystem } from './types';

export const FOOT = 0.3048;
export const INCH = 0.0254;
export const SQFT_PER_M2 = 10.7639;

export type LengthHint = 'large' | 'small';

function trimNum(n: number, digits: number): string {
  const s = n.toFixed(digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Feet and inches, rounded to the nearest inch, e.g. 12' 6". */
export function formatFeetInches(m: number): string {
  const sign = m < 0 ? '-' : '';
  let totalIn = Math.round(Math.abs(m) / INCH);
  const ft = Math.floor(totalIn / 12);
  totalIn -= ft * 12;
  if (ft === 0) return `${sign}${totalIn}"`;
  return `${sign}${ft}' ${totalIn}"`;
}

/** Inches with 1/8" precision, for pure imperial small values. */
function formatInches(m: number): string {
  const eighths = Math.round((Math.abs(m) / INCH) * 8);
  const whole = Math.floor(eighths / 8);
  const frac = eighths % 8;
  const sign = m < 0 ? '-' : '';
  if (frac === 0) return `${sign}${whole}"`;
  let num = frac;
  let den = 8;
  while (num % 2 === 0) {
    num /= 2;
    den /= 2;
  }
  return `${sign}${whole ? whole + ' ' : ''}${num}/${den}"`;
}

/**
 * Formats a length (metres) for display.
 * Smart hybrid: >= 1 ft as feet + inches, < 1 ft in centimetres.
 */
export function formatLength(m: number, units: UnitSystem): string {
  const abs = Math.abs(m);
  if (units === 'metric') {
    if (abs < 1) return `${trimNum(m * 100, 1)} cm`;
    return `${trimNum(m, 2)} m`;
  }
  if (units === 'imperial') {
    if (abs < FOOT) return formatInches(m);
    return formatFeetInches(m);
  }
  if (abs < FOOT - INCH / 2) return `${trimNum(m * 100, 1)} cm`;
  return formatFeetInches(m);
}

/** Compact value for an input box (no thousands separators). */
export function lengthToInput(m: number, units: UnitSystem, hint: LengthHint = 'large'): string {
  if (units === 'metric') return hint === 'small' ? `${trimNum(m * 100, 1)} cm` : `${trimNum(m, 3)} m`;
  if (units === 'imperial' && hint === 'small') return `${trimNum(m / INCH, 2)}"`;
  if (units === 'hybrid' && (hint === 'small' || Math.abs(m) < FOOT - INCH / 2)) return `${trimNum(m * 100, 1)} cm`;
  return formatFeetInches(m);
}

/** Interprets "12.6" as 12 ft 6 in (foot.inch notation). */
function parseFootDotInch(s: string): number | null {
  const m = /^(-?\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const ft = parseInt(m[1], 10);
  const inch = m[2] ? parseInt(m[2], 10) : 0;
  if (inch >= 12) return null;
  const sign = ft < 0 || m[1].startsWith('-') ? -1 : 1;
  return sign * (Math.abs(ft) * FOOT + inch * INCH);
}

/**
 * Parses a user-typed length into metres. Accepts:
 *  12' 6"  12'6  12ft 6in  12.6 (ft.in)  6"  6in  30cm  300mm  3.5m  2 1/2"
 * A bare number is interpreted per unit system and hint:
 *  hybrid: large → ft.in, small → cm
 *  metric: large → m, small → cm
 *  imperial: large → ft.in, small → inches
 */
export function parseLength(input: string, units: UnitSystem, hint: LengthHint = 'large'): number | null {
  const s = input.trim().toLowerCase().replace(/,/g, '').replace(/[’′]/g, "'").replace(/[”″]/g, '"');
  if (!s) return null;

  let m = /^(-?\d*\.?\d+)\s*(mm|cm|m)$/.exec(s);
  if (m) {
    const v = parseFloat(m[1]);
    return m[2] === 'mm' ? v / 1000 : m[2] === 'cm' ? v / 100 : v;
  }

  // Feet and optional inches with optional fraction: 12' 6 1/2"
  m = /^(-?\d*\.?\d+)\s*(?:'|ft|feet|foot)\s*(?:(\d*\.?\d+)?\s*(?:(\d+)\/(\d+))?\s*(?:"|in|inch|inches)?)?$/.exec(s);
  if (m) {
    const ft = parseFloat(m[1]);
    const inch = (m[2] ? parseFloat(m[2]) : 0) + (m[3] && m[4] ? parseInt(m[3], 10) / parseInt(m[4], 10) : 0);
    const sign = ft < 0 ? -1 : 1;
    return sign * (Math.abs(ft) * FOOT + inch * INCH);
  }

  // Inches only: 6"  6 in  2 1/2"
  m = /^(-?\d*\.?\d+)?\s*(?:(\d+)\/(\d+))?\s*(?:"|in|inch|inches)$/.exec(s);
  if (m && (m[1] || m[2])) {
    const inch = (m[1] ? parseFloat(m[1]) : 0) + (m[2] && m[3] ? parseInt(m[2], 10) / parseInt(m[3], 10) : 0);
    return inch * INCH;
  }

  if (!/^-?\d*\.?\d+$/.test(s)) return null;
  const v = parseFloat(s);
  if (units === 'metric') return hint === 'small' ? v / 100 : v;
  if (hint === 'small') return units === 'imperial' ? v * INCH : v / 100;
  return parseFootDotInch(s) ?? v * FOOT;
}

export function formatArea(m2: number, units: UnitSystem): string {
  if (units === 'metric') return `${trimNum(m2, 1)} m²`;
  const sqft = m2 * SQFT_PER_M2;
  if (units === 'imperial') return `${Math.round(sqft).toLocaleString()} sq ft`;
  return `${Math.round(sqft).toLocaleString()} sq ft · ${trimNum(m2, 1)} m²`;
}

export function formatAreaShort(m2: number, units: UnitSystem): string {
  if (units === 'metric') return `${trimNum(m2, 1)} m²`;
  return `${Math.round(m2 * SQFT_PER_M2).toLocaleString()} sq ft`;
}

export function formatAngle(rad: number): string {
  let deg = (rad * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return `${trimNum(deg, 1)}°`;
}

export function formatMoney(mvr: number, currency: Currency, usdRate: number): string {
  const v = currency === 'USD' ? mvr / usdRate : mvr;
  const prefix = currency === 'USD' ? '$' : 'MVR ';
  return prefix + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatQty(n: number, digits = 1): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}
