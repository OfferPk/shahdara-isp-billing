// SISP-131: Pro-Rata & Concession "Nearest Rs. 50" Note Rounding.
//
// Collectors settle in cash notes, so an odd computed credit — a SISP-30
// outage concession of Rs. 2,419, or a SISP-8 mid-month package-change
// pro-rata credit — is awkward to honour exactly. This module rounds such
// CREDIT computations to clean Rs. 50 notes, but only when the operator
// explicitly turns the [Round to Rs. 50] toggle on in the flow that stamps
// the credit. With the toggle off, nothing in this module is consulted and
// both flows behave exactly as before.
//
// The stamped figure IS the rounded figure: the concession stamp
// (bill.concessionAmount) and the recorded pro-rata credit are what the
// allocation engine, receipts and the Khata Doctor read, so rounding at
// stamp time needs zero engine changes and can never split the ledger.
// The unrounded figure survives in an audit tag — { rawAmount,
// roundedAmount, mode } — recorded on the bill's amountHistory entry
// (concession) or the customer's packageHistory entry (pro-rata). No tag
// is written when raw == rounded (nothing was actually rounded).
//
// Rounding NEVER applies to payments, package fees or kist amounts — the
// only callers are the two credit computations above.
//
// Pure helpers, no imports, synthetic data only in tests.

/** The three rounding modes accepted by roundToNearest50. */
export const ROUNDING_MODES = Object.freeze(['nearest', 'down', 'exact']);

/** Note step every rounded credit lands on. */
export const ROUNDING_STEP_PKR = 50;

const ROUNDING_MODE_ALIASES = new Map([
  ['قریب ترین', 'nearest'], ['قریب', 'nearest'],
  ['نیچے', 'down'], ['کم', 'down'],
  ['اصل', 'exact'], ['عین', 'exact'],
]);
// Plausible-money ceiling shared with the other QC guards.
const BH_MAX_PLAUSIBLE_PKR = 100000000;
function foldBhText(value) {
  return String(value ?? '').normalize('NFKC').replace(/[\u0640\u200B-\u200F\uFEFF\u00AD\u2060\u202A-\u202E\u2066-\u2069]/g, '');
}
function safeBhGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
function canonicalRoundingMode(mode) {
  if (typeof mode !== 'string') return null;
  const clean = foldBhText(mode).trim().toLowerCase().replace(/\s+/g, ' ');
  if (ROUNDING_MODES.includes(clean)) return clean;
  return ROUNDING_MODE_ALIASES.get(clean) ?? null;
}

export function isRoundingMode(mode) {
  return canonicalRoundingMode(mode) !== null;
}

// A tag amount is a plain decimal figure: Urdu/Arabic digits and grouped
// thousands are read, bool/hex/exponent/array/blank coercions are not.
function parseTagAmount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > BH_MAX_PLAUSIBLE_PKR) return null;
    return value + 0;
  }
  if (typeof value !== 'string') return null;
  let clean = foldBhText(value).trim().replace(/^(?:Rs\.?|PKR)\s*/i, '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066B/g, '.').replace(/\u066C/g, ',');
  if (clean.includes(',')) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(clean)) return null;
    clean = clean.replace(/,/g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) && parsed <= BH_MAX_PLAUSIBLE_PKR ? parsed : null;
}

/**
 * Round a whole-rupee credit amount to a clean Rs. 50 note figure.
 *
 *   'nearest' — closest multiple of 50; an exact midpoint rounds UP
 *               (Rs. 2,425 -> Rs. 2,450), matching how a collector would
 *               settle a half-note in the customer's favour.
 *   'down'    — floor to a multiple of 50 (Rs. 2,499 -> Rs. 2,450).
 *   'exact'   — no rounding; the amount is returned unchanged.
 *
 * Amounts in this app's credit flows are whole rupees; a fractional input
 * is accepted and absorbed by the rounding for 'nearest'/'down' (the
 * result is always a whole multiple of 50), while 'exact' returns the
 * input untouched, fraction included.
 *
 * Credits are >= 0 by construction (the concession sanitizer and the
 * pro-rata credit magnitude both guarantee it), so invalid input is a
 * caller bug and fails loudly instead of being silently "fixed":
 *   - non-number or non-finite amount -> TypeError
 *   - negative amount                 -> RangeError
 *   - unknown mode                    -> Error
 */
export function roundToNearest50(amountPKR, mode = 'nearest') {
  if (typeof amountPKR !== 'number' || !Number.isFinite(amountPKR)) {
    throw new TypeError('Rounding amount must be a finite number.');
  }
  if (amountPKR < 0 || amountPKR > BH_MAX_PLAUSIBLE_PKR) {
    throw new RangeError('Rounding amount cannot be negative or unsafe.');
  }
  const canonicalMode = canonicalRoundingMode(mode);
  if (canonicalMode === null) {
    const label = typeof mode === 'string'
      ? mode.replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').slice(0, 32)
      : 'invalid';
    throw new Error(`Unknown rounding mode: ${label}.`);
  }
  const amount = amountPKR + 0;
  if (canonicalMode === 'exact') return amount;
  if (canonicalMode === 'down') return Math.floor(amount / ROUNDING_STEP_PKR) * ROUNDING_STEP_PKR;
  // 'nearest': Math.round sends exact halves toward +Infinity, which for
  // these non-negative amounts is exactly "midpoints round up".
  return Math.round(amount / ROUNDING_STEP_PKR) * ROUNDING_STEP_PKR;
}

/**
 * The audit tag for one rounding, or null when nothing was rounded
 * (raw == rounded, e.g. an exact multiple of 50, or mode 'exact') or
 * when the described rounding is not a valid one. The tag is the only
 * place the unrounded figure survives once the rounded figure is
 * stamped, so it carries exactly { rawAmount, roundedAmount, mode }.
 */
export function roundingTagFor(rawAmount, roundedAmount, mode) {
  const canonicalMode = canonicalRoundingMode(mode);
  if (canonicalMode === null) return null;
  const raw = parseTagAmount(rawAmount);
  const rounded = parseTagAmount(roundedAmount);
  if (raw === null || rounded === null) return null;
  if (raw === rounded) return null;
  // The tag must describe the rounding the mode actually performs: an
  // 'exact' change, a non-note figure, or the wrong direction is a forge.
  if (rounded !== roundToNearest50(raw, canonicalMode)) return null;
  return { rawAmount: raw, roundedAmount: rounded, mode: canonicalMode };
}

/**
 * Validate a rounding tag arriving from a caller (profile save, collect
 * flow) before it is written into a ledger history entry. Returns a
 * clean { rawAmount, roundedAmount, mode } or null for anything
 * malformed or for a "rounding" that changed nothing.
 */
export function sanitizeRoundingTag(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  // A dead tag describes no live rounding, however it is labelled.
  if (safeBhGet(value, 'deleted') === true || safeBhGet(value, 'voided') === true) return null;
  const status = foldBhText(safeBhGet(value, 'status')).trim().toLowerCase();
  if (status === 'deleted' || status === 'voided' || status === 'archived' || status === 'cancelled') return null;
  return roundingTagFor(safeBhGet(value, 'rawAmount'), safeBhGet(value, 'roundedAmount'), safeBhGet(value, 'mode'));
}

/**
 * Apply the toggle to one computed credit amount.
 * Returns { amount, rounding } — with the toggle off (or mode 'exact',
 * or an amount already on a note boundary) amount is the input and
 * rounding is null; with rounding actually applied, amount is the
 * rounded figure and rounding is its audit tag.
 */
export function roundedAmountFor(amountPKR, options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    return { amount: amountPKR, rounding: null };
  }
  // An unreadable toggle is an off toggle: the credit stays exact
  // rather than crashing the flow that stamps it.
  let enabled;
  let rawMode;
  try { enabled = options.enabled; rawMode = options.mode; } catch {
    return { amount: amountPKR, rounding: null };
  }
  if (enabled !== true) return { amount: amountPKR, rounding: null };
  const mode = rawMode === undefined ? 'nearest' : rawMode;
  const rounded = roundToNearest50(amountPKR, mode);
  return { amount: rounded, rounding: roundingTagFor(amountPKR, rounded, mode) };
}
