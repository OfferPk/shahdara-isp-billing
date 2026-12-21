/**
 * customer-card-style.js — Unpaid Cards: presentation helpers for the
 * customer card, kept PURE so the roster render and the tests share
 * the same rules. No DOM, no storage, no money math.
 *
 * The ID pill cycles colours by customer number — 1 soft slate grey,
 * 2 yellow, 3 green, then blue, deeper slate grey-blue, red, teal,
 * orange, and back to soft grey (an 8-colour rotation; Customers-tab
 * polish softened the two dark slots, black and dark slate, to pastel
 * weight). The health value is coloured by SCORE band
 * (70+ green, 40–70 yellow, below 40 red), not by the category word:
 * the category text stays exactly as buildCustomerHealthScore
 * reports it. Every colour is one of the palettes already in
 * styles.css (health-good / health-risk / health-critical,
 * status-partial, status-received, the service badges) — no new hex.
 */

/** How many colours the ID pill rotates through. */
export const CUSTOMER_ID_PILL_CLASS_COUNT = 8;

/**
 * The rotation class for one customer number, or '' when the record
 * carries no usable number (the pill then keeps its default grey).
 * Customer 1 -> -0 (soft slate grey), 2 -> -1 (yellow),
 * 3 -> -2 (green), 4 -> -3 (blue), 5 -> -4 (deeper slate
 * grey-blue), 6 -> -5 (red), 7 -> -6 (teal), 8 -> -7 (orange),
 * 9 -> -0 again. A numeric string counts the same as the number;
 * 0, negatives and non-numbers get no class.
 */
const foldDigits = (value) => String(value).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g,
  (ch) => String(ch.charCodeAt(0) % 16));
// Plain decimal only: Urdu/fullwidth digits and grouping commas fold in,
// bool/array/hex/exponent/fractional/unsafe values are not a number here.
function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Invisible marks inside a copied number, a leading plus and the
  // Arabic decimal separator name the same plain number.
  // NFKC folds fullwidth hash/plus/slash spellings to the plain ones;
  // variation selectors and bidi isolates are invisible copy marks.
  let text = foldDigits(value.normalize('NFKC'))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF\u0640\u00AD\u061C]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/\u066B/g, '.').trim();
  // An "ID: 102" / "No. 102" label pasted from a card names customer 102.
  text = text.replace(/^(?:id|no\.?)(?:\s*[:#-]\s*|\s+)/i, '');
  if (/^[#+][#+]/.test(text)) text = text.slice(2).trim();
  else if (text.startsWith('+') || text.startsWith('#')) text = text.slice(1).trim();
  // Arabic thousands separator and space grouping name the same figure.
  text = text.replace(/\u066C/g, ',');
  if (/^-?\d{1,3}( \d{3})+(\.\d+)?$/.test(text)) text = text.replace(/ /g, '');
  if (/^-?\d+\.$/.test(text)) text = text.slice(0, -1);
  // Grouping commas only where grouping belongs: a stray comma is
  // a corrupt value, never a number to guess at.
  if (text.includes(',') && !/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) return null;
  text = text.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

export function customerIdPillClass(customerNumber) {
  const number = plainNumber(customerNumber);
  if (number === null || !Number.isSafeInteger(number) || number < 1) return '';
  return `customer-id-pill-${(number - 1) % CUSTOMER_ID_PILL_CLASS_COUNT}`;
}

/**
 * The score-band class for one health score, or '' when there is no
 * score to band (null / undefined / non-numeric — the value then
 * reads "New" with no band colour; Customers-tab polish shortened
 * the no-score label from "Insufficient history"). Bands follow
 * the user's rule: 70+ green, 40–70 yellow, below 40 red.
 */
export function healthScoreBandClass(score) {
  // A null/undefined/empty/boolean score is "no score", never zero —
  // Number(null) is 0, and a missing score must never read as a red
  // low band (the money formatter's finiteCents lesson).
  // A score written with its percent sign is still that score.
  const value = plainNumber(typeof score === 'string'
    ? score.normalize('NFKC')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF]/g, '')
      .trim().replace(/^[%\u066A]\s*/, '').replace(/\s*[%\u066A]$/, '')
      .replace(/\s*\/\s*100$/, '').replace(/\s+out\s+of\s+100$/i, '') : score);
  if (value === null || value < 0 || value > 100) return '';
  if (value >= 70) return 'health-score-high';
  if (value >= 40) return 'health-score-mid';
  return 'health-score-low';
}

// Health reasons live in the profile's Billing tab only (Customers
// Cards Compact, B2) — the card's <details> element and this helper
// were deleted with it; do not re-add a card-side reasons pill.
