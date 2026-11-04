/**
 * Integer paise representation to prevent JavaScript floating point errors.
 * 1 Rupee = 100 Paise.
 */

export function toPaise(rupees: number): number {
  if (isNaN(rupees) || !isFinite(rupees)) return 0;
  // Round to nearest integer to eliminate decimal representation artifacts like 19.999999999
  return Math.round(rupees * 100);
}

export function toRupees(paise: number): number {
  if (isNaN(paise) || !isFinite(paise)) return 0;
  return paise / 100;
}

export function roundToPaise(value: number): number {
  if (isNaN(value) || !isFinite(value)) return 0;
  return Math.round(value);
}

export function formatCurrency(
  paiseOrRupees: number,
  options?: { isPaise?: boolean; symbol?: string; showPaise?: boolean }
): string {
  const isPaise = options?.isPaise ?? true;
  const symbol = options?.symbol ?? '₹';
  const showPaise = options?.showPaise ?? true;

  const paise = isPaise ? Math.round(paiseOrRupees) : toPaise(paiseOrRupees);
  const rupees = toRupees(paise);

  const formattedNumber = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(rupees));

  const sign = paise < 0 ? '-' : '';
  return `${sign}${symbol}${formattedNumber}`;
}

export function safeDivide(numerator: number, denominator: number): number {
  if (denominator === 0 || isNaN(denominator) || isNaN(numerator)) return 0;
  return numerator / denominator;
}

export function calculateRoundOff(totalPaise: number): { roundedTotalPaise: number; roundOffPaise: number } {
  // Round to nearest whole Rupee (100 paise)
  const remainder = totalPaise % 100;
  let roundOffPaise = 0;

  if (remainder >= 50) {
    roundOffPaise = 100 - remainder;
  } else if (remainder > 0) {
    roundOffPaise = -remainder;
  } else if (remainder <= -50) {
    roundOffPaise = -100 - remainder;
  } else if (remainder < 0) {
    roundOffPaise = -remainder;
  }

  const roundedTotalPaise = totalPaise + roundOffPaise;
  return { roundedTotalPaise, roundOffPaise };
}

/**
 * Exact integer paise string formatting without floating point division or toFixed.
 * Example: 5000 -> "50.00", 12050 -> "120.50", 5 -> "0.05", -12050 -> "-120.50".
 */
export function formatPaiseToRupeeString(paise: number): string {
  if (isNaN(paise) || !isFinite(paise)) return '0.00';
  const p = Math.round(paise);
  const sign = p < 0 ? '-' : '';
  const absP = Math.abs(p);
  const rupees = Math.floor(absP / 100);
  const remainder = absP % 100;
  return `${sign}${rupees}.${String(remainder).padStart(2, '0')}`;
}

/**
 * Exact parsing from user-entered rupee string or number to integer paise without float multiplication artifacts.
 * Example: "120.50" -> 12050, "50" -> 5000, "1.14" -> 114, 50 -> 5000.
 */
export function parseRupeesToPaise(input: string | number | undefined | null): number {
  if (input === undefined || input === null) return 0;
  if (typeof input === 'number') {
    if (isNaN(input) || !isFinite(input)) return 0;
    return Math.round(input * 100);
  }
  const cleaned = String(input).trim().replace(/,/g, '');
  if (!cleaned) return 0;
  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const parts = unsigned.split('.');
  const whole = parseInt(parts[0], 10) || 0;
  let paise = whole * 100;
  if (parts.length > 1) {
    const fraction = (parts[1] + '00').slice(0, 2);
    paise += parseInt(fraction, 10) || 0;
  }
  return isNegative ? -paise : paise;
}


