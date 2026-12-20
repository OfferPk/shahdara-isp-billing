// SISP-153: Seasonal CCTV / Keep-Alive Package Downgrade & Auto-Restore
// (موسمی پیکج تبدیلی).
//
// Pure helpers for the seasonal keep-alive rate. This module imports
// nothing, so core.js and billing-cycle.js can both use it without a
// cycle (the pause-billing.js precedent).
//
// Model (flat fields on the customer record, backward compatible):
//   seasonalRatePKR       number | null — temporary keep-alive rate
//   seasonalUntilMonth    'YYYY-MM' | null — last month at that rate
//   restorePackageRatePKR number | null — regular rate billed again
//                         from the month after seasonalUntilMonth
//
// The triple is ALL-OR-NOTHING: if any part is missing or invalid the
// whole triple is inert and pricing falls back to the monthly price
// schedule exactly as before. Records that never had the fields price
// exactly as they always have — there is no migration.
//
// The seasonal rule lives at the ONE price seam (applicablePriceForMonth
// in billing-cycle.js, plus the auto-generator's bill creation in
// core.js, which prices new bills through the same helper):
//   billingMonth <= seasonalUntilMonth -> seasonalRatePKR
//   billingMonth >  seasonalUntilMonth -> restorePackageRatePKR
// The second line IS the auto-restore, and it is purely derived from
// the month: no job runs at expiry, no record is rewritten, and the
// fields stay on the record as history. Only the PRICE changes — the
// package name/speed never does, and no packageHistory entry is ever
// written for a seasonal set or restore (a seasonal rate is not a
// package change; changeCustomerPackage is a different flow).
//
// Retroactivity guard: this helper only ever prices a month when a
// bill for it does not exist yet. Already-generated bills keep their
// stamped dueAmount/priceSnapshot — the cycle planner adopts existing
// bills untouched and the auto-generator skips months that already
// have one — so setting a seasonal rate can never reprice history.

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const foldDigits = (v) => v.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16));
const stripInvisible = (v) => v.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad\u0640]/g, '');
const cleanText = (v) => stripInvisible(foldDigits(v.trim())).replace(/－/g, '-');
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };

// A month key as stored/typed: surrounding space and Urdu/Arabic/
// fullwidth digits normalize to plain YYYY-MM, anything else is null.
// Slash/fullwidth-hyphen/invisible forms canonicalise too; an absurd
// year (0000, 9999) is damaged data, never a seasonal window.
function normalizeSeasonalMonth(value) {
  if (typeof value !== 'string') return null;
  const clean = cleanText(value).replace(/^(\d{4})\/(\d{2})$/, '$1-$2');
  if (!MONTH_RE.test(clean)) return null;
  const year = Number(clean.slice(0, 4));
  return year >= 2000 && year <= 2099 ? clean : null;
}

export function isValidSeasonalMonth(value) {
  return normalizeSeasonalMonth(value) !== null;
}

const isEmpty = (value) => value === null || value === undefined
  || (typeof value === 'string' && cleanText(value) === '');

// A seasonal money field: a finite number above zero, rounded to
// paisa. Anything else (zero, negative, text, NaN) is not a rate.
// Strict parse: booleans/arrays/hex/scientific strings are never a
// rate, Urdu digits and well-formed comma grouping fold, and a
// sub-paisa amount that rounds to Rs 0 is not a rate either.
const MAX_MONEY_PKR = 10000000;
function seasonalMoneyOrNull(value) {
  if (isEmpty(value)) return null;
  let number;
  if (typeof value === 'number') {
    number = Number.isFinite(value) ? value : NaN;
  } else if (typeof value === 'string') {
    // Western (1,000,000) and lakh (10,00,000) grouping, Arabic/
    // fullwidth separator too; bad grouping is never a rate.
    const raw = cleanText(value).replace(/[，٬]/g, ',').replace(/٫/g, '.');
    if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(raw) && !/^\.\d+$/.test(raw)) return null;
    number = Number(raw.replace(/,/g, ''));
  } else {
    return null;
  }
  if (!Number.isFinite(number) || number <= 0 || number > MAX_MONEY_PKR) return null;
  const rounded = Math.round(number * 100) / 100;
  return rounded > 0 ? rounded : null;
}

// Normalize the three seasonal fields from any stored shape. A partial
// or corrupt triple sanitizes to all-null (inert), so old saves and
// hand-edited backups load exactly as if no seasonal rate were set.
export function sanitizeSeasonalFields(source) {
  const record = source && typeof source === 'object' ? source : {};
  const seasonalRatePKR = seasonalMoneyOrNull(safeGet(record, 'seasonalRatePKR'));
  const seasonalUntilMonth = normalizeSeasonalMonth(safeGet(record, 'seasonalUntilMonth'));
  const restorePackageRatePKR = seasonalMoneyOrNull(safeGet(record, 'restorePackageRatePKR'));
  if (seasonalRatePKR === null || seasonalUntilMonth === null || restorePackageRatePKR === null) {
    return { seasonalRatePKR: null, seasonalUntilMonth: null, restorePackageRatePKR: null };
  }
  return { seasonalRatePKR, seasonalUntilMonth, restorePackageRatePKR };
}

export function hasSeasonalTriple(customer) {
  return sanitizeSeasonalFields(customer).seasonalRatePKR !== null;
}

// Validate a seasonal triple as the profile edit form saves it.
// Returns an error message, or null when valid. The window is defined
// by rate + until month: both empty is a valid CLEAR (no seasonal
// rate — a lone restore value is inert and clears with them, which is
// what lets the form pre-fill the restore rate without forcing a
// seasonal rate onto every profile save). Once either window field is
// present, all three must be valid, so the form can never save half
// a rule.
export function validateSeasonalFields(fields) {
  const record = fields && typeof fields === 'object' ? fields : {};
  const seasonalRatePKR = safeGet(record, 'seasonalRatePKR');
  const seasonalUntilMonth = safeGet(record, 'seasonalUntilMonth');
  const restorePackageRatePKR = safeGet(record, 'restorePackageRatePKR');
  if (isEmpty(seasonalRatePKR) && isEmpty(seasonalUntilMonth)) return null;
  if (seasonalMoneyOrNull(seasonalRatePKR) === null) return 'Enter a seasonal keep-alive rate above zero, or clear the seasonal rate and until month.';
  if (!isValidSeasonalMonth(seasonalUntilMonth)) return 'Choose the last month billed at the seasonal rate, or clear the seasonal rate and until month.';
  if (seasonalMoneyOrNull(restorePackageRatePKR) === null) return 'Enter the regular rate to restore after the seasonal months.';
  return null;
}

// The price a valid seasonal triple assigns to a month, or null when
// the customer carries no valid triple (or the month is unreadable) —
// null means "not seasonal business: use the price schedule".
export function seasonalPriceFor(customer, month) {
  const cleanMonth = normalizeSeasonalMonth(month);
  if (cleanMonth === null) return null;
  const { seasonalRatePKR, seasonalUntilMonth, restorePackageRatePKR } = sanitizeSeasonalFields(customer);
  if (seasonalRatePKR === null) return null;
  return cleanMonth <= seasonalUntilMonth ? seasonalRatePKR : restorePackageRatePKR;
}

// Window state of a valid triple for one month: 'active' while the
// month is inside the seasonal window, 'expired' after it. Null when
// there is no valid triple or the month is unreadable.
export function seasonalStateForMonth(customer, month) {
  const cleanMonth = normalizeSeasonalMonth(month);
  if (cleanMonth === null) return null;
  const { seasonalRatePKR, seasonalUntilMonth } = sanitizeSeasonalFields(customer);
  if (seasonalRatePKR === null) return null;
  return cleanMonth <= seasonalUntilMonth ? 'active' : 'expired';
}
