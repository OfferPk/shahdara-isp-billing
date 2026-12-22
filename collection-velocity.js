/**
 * collection-velocity.js — SISP-144: Dashboard "Collection Velocity"
 * card (4-bucket monthly collection curve).
 *
 * Groups one month's collected cash into four day-of-month buckets
 * (Days 1–5, 6–10, 11–20, 21–31) and compares each bucket against the
 * same bucket of the previous calendar month. The card answers "when
 * did this month's money actually arrive, and is it arriving earlier
 * or later than last month?"
 *
 * This module is PURE derivation + rendering: it reads the ledger and
 * returns figures / HTML strings. It writes nothing, mutates nothing,
 * adds no storage keys, and changes NO money logic.
 *
 * Definitions (pinned by tests/collection-velocity.test.js):
 *   1. COLLECTIONS source set — exactly the payment set the app's
 *      financial reports enumerate: phase3.js `paymentEntries(state)`
 *      (every bill's payments across the de-duplicated customer/bill
 *      rows — the same enumeration the partner-share report and the
 *      Owner Khata channel split consume). A payment counts in the
 *      month of its own `date` (cash basis, the P&L rule), never in
 *      its bill's month.
 *   2. VOIDED payments (SISP-34, payment.voided === true) NEVER count
 *      as collected — the app-wide rule is that voided payments are
 *      skipped everywhere (isVoidedPayment from payment-void-audit.js).
 *   3. AMOUNT = the payment's recorded `amount` only. A payment's
 *      `discount` portion is NOT cash and is never added — this is
 *      exactly dashboard-pnl.js's income treatment (income sums
 *      payment.amount; discounts settle dues but are not receipts).
 *      Advance/prepay and every other recorded payment kind counts the
 *      same way the P&L counts it: by its amount, in its date's month.
 *   4. BUCKETS by the payment date's day-of-month: 1–5, 6–10, 11–20,
 *      21–end-of-month. The fourth bucket's NAME stays "21–31" (the
 *      spec's label) but membership is day >= 21, so a February
 *      payment on day 28 (or 29) lands in bucket 4. Malformed dates
 *      never enter any bucket (never guessed).
 *   5. pct = bucket ÷ month total × 100, rounded to 1 decimal. When
 *      the month total is 0 every pct is null and renders "—" (never
 *      NaN / Infinity).
 *   6. COMPARISON — the previous calendar month is computed by the
 *      SAME builder (addMonths(month, -1)). Per bucket: deltaCents =
 *      this month − previous month (always a real figure, shown even
 *      when the previous month collected nothing); shareDeltaPp =
 *      this pct − previous pct in percentage points, computed ONLY
 *      when BOTH months have a non-zero total (both pcts exist) —
 *      otherwise null and rendered "—". No figure is ever estimated,
 *      carried over, or interpolated.
 *
 * Tests use synthetic data only.
 */

import { paymentEntries, addMonths } from './phase3.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Amount guards (dues-forecast batch): cash is a plain decimal only
// — Urdu/Arabic digits and grouped commas read as written, while a
// boolean (Number(true) is PKR 1), a hex/exponent string, a negative
// amount, Infinity or an absurd figure never enters a bucket.
const MAX_AMOUNT_RUPEES = 99999999;
const foldDigits = text => String(text)
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0)
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660);
const stripBidiControls = text => text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '');
// Placeholder spellings name nobody: a row stamped 'n/a'/'unknown' is
// an id-less row, never the same person/receipt as the next 'n/a'.
const PLACEHOLDER_TEXT = new Set(['', 'n/a', 'na', 'n.a.', 'unknown', 'null',
  'undefined', 'none', '-', '--', '?', 'tbd', 'missing']);
function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return typeof value === 'string'
    ? stripBidiControls(value.normalize('NFKC')).replace(/\s+/g, ' ').trim() : '';
}
function isPlaceholderText(value) {
  const text = cleanText(value).toLowerCase().replace(/\u0640/g, '');
  if (PLACEHOLDER_TEXT.has(text.replace(/\.+$/, ''))) return true;
  // Compound placeholder ('unknown - n/a', 'n/a/unknown') names
  // nobody either; a pure Urdu word or a single 'A'/'N' is a real
  // name and never a placeholder.
  const parts = text.replace(/n\/a/g, 'n_a')
    .split(/[\s\-\u2013\u2014|\\/,;]+/).filter(Boolean);
  return parts.length > 1 && parts.every(part =>
    part === 'n_a' || PLACEHOLDER_TEXT.has(part.replace(/\.+$/, '')));
}
// Canonical identity key: case, Urdu/Arabic/fullwidth digits, bidi and
// spacing variants of one id are one id; a placeholder is no id.
function canonicalKey(value) {
  const text = foldDigits(cleanText(value)).toLowerCase().replace(/\u0640/g, '');
  return isPlaceholderText(value) ? '' : text;
}
function safeGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}
function plainAmountCents(value) {
  if (typeof value === 'number') {
    // A sub-paisa figure is a forged/corrupt stamp, never rounded
    // into real money.
    const cents = value * 100;
    return Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT_RUPEES
      && Math.abs(cents - Math.round(cents)) <= 1e-6
      ? Math.round(cents) : 0;
  }
  if (typeof value !== 'string') return 0;
  // Arabic thousands/decimal separators read as written; lakh
  // grouping (1,50,000) reads beside western grouping (150,000).
  let text = foldDigits(stripBidiControls(value.normalize('NFKC')))
    .replace(/٬/g, ',').replace(/٫/g, '.').replace(/\u0640/g, '').trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '');
  // Space-grouped thousands ('5 000') read as written; a dollar
  // sign is never replaced or guessed at.
  if (/^\d{1,3}(?: \d{3})+(?:\.\d{1,2})?$/.test(text)
    || /^\d{1,2}(?: \d{2})+ \d{3}(?:\.\d{1,2})?$/.test(text)) {
    text = text.replace(/ /g, '');
  }
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d{1,2})?$/.test(text)) return 0;
  const amount = Number(text.replace(/,/g, ''));
  return amount <= MAX_AMOUNT_RUPEES ? Math.round(amount * 100) : 0;
}
const centsOf = plainAmountCents;
// 'YYYY-MM' as written by a person: surrounding space and Urdu/Arabic
// digits normalise; anything else is the zero model, never a guess.
function normalizeMonth(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(stripBidiControls(value.normalize('NFKC')))
    .replace(/\u0640/g, '').trim();
  const match = /^(\d{4})([-/.])(\d{1,2})$/.exec(text);
  if (!match || (match[2] === '-' && match[3].length !== 2)) return '';
  const year = Number(match[1]);
  const month = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return '';
  return `${match[1]}-${String(month).padStart(2, '0')}`;
}
// Fallback field spellings rescue a missing/placeholder primary;
// a readable primary always wins and nothing stored is rewritten.
function fieldOf(object, keys) {
  for (const key of keys) {
    const value = safeGet(object, key);
    if (value === undefined || value === null
      || (typeof value === 'string' && isPlaceholderText(value))) continue;
    return value;
  }
  return undefined;
}
// A gone receipt is no cash: voided (isVoidedPayment), or stamped
// deleted/archived/cancelled, or carrying a gone status spelling.
const GONE_STATUS = new Set(['voided', 'void', 'cancelled', 'canceled',
  'deleted', 'archived']);
function truthyMark(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  // Safe written forms only ('haan', 'YES.', fullwidth); 'false'
  // and 'nahi' stay firmly off.
  const text = cleanText(value).toLowerCase().replace(/\u0640/g, '')
    .replace(/[!.,]+$/, '');
  return ['true', 'yes', 'on', 'y', 'haan', 'han'].includes(text);
}
function isGonePayment(payment) {
  if (isVoidedPayment(payment)) return true;
  if (truthyMark(safeGet(payment, 'deleted'))
    || truthyMark(safeGet(payment, 'archived'))
    || truthyMark(safeGet(payment, 'cancelled'))) return true;
  const status = cleanText(fieldOf(payment, ['status', 'paymentStatus', 'state']))
    .toLowerCase().replace(/\u0640/g, '');
  // A compound gone stamp ('voided/deleted') is gone; a negated
  // word ('not voided') and live words ('active'/'offline') are not.
  const parts = status.split(/[\s\-\u2013\u2014|\\/,;]+/).filter(Boolean);
  return parts.some((part, index) =>
    GONE_STATUS.has(part.replace(/\.+$/, ''))
    && parts[index - 1] !== 'not' && parts[index - 1] !== 'non');
}
// A payment date must be a real calendar day (2026-02-30 and
// 2026-04-31 collect nothing), written with Latin or Urdu digits.
function normalizeDate(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(stripBidiControls(value.normalize('NFKC')))
    .replace(/\u0640/g, '').trim();
  const match = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(text);
  // Hyphen form stays canonical-exact ('2026-10-5' pinned malformed).
  if (!match || (match[2] === '-' && (match[3].length !== 2 || match[4].length !== 2))) return '';
  const year = Number(match[1]);
  if (year < 1) return '';
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (month < 1 || month > 12 || day < 1) return '';
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth
    ? `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : '';
}
// Render guards: only a finite number may print; a corrupt bucket
// figure reads as the same dash a zero month already shows.
const finiteOrNull = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const rupeesOf = cents => Number((cents / 100).toFixed(2));

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The four day-of-month buckets, in display order. `labelKey` is the
 * nav-language.js key for the bucket's name; the day range in the key
 * name is the bucket's identity, not a promise about short months. */
export const COLLECTION_VELOCITY_BUCKETS = Object.freeze([
  Object.freeze({ key: 'd1_5', fromDay: 1, toDay: 5, labelKey: 'vel_bucket_1_5' }),
  Object.freeze({ key: 'd6_10', fromDay: 6, toDay: 10, labelKey: 'vel_bucket_6_10' }),
  Object.freeze({ key: 'd11_20', fromDay: 11, toDay: 20, labelKey: 'vel_bucket_11_20' }),
  Object.freeze({ key: 'd21_31', fromDay: 21, toDay: 31, labelKey: 'vel_bucket_21_31' })
]);

function bucketIndexForDay(day) {
  for (let i = 0; i < COLLECTION_VELOCITY_BUCKETS.length; i += 1) {
    const bucket = COLLECTION_VELOCITY_BUCKETS[i];
    if (day >= bucket.fromDay && day <= bucket.toDay) return i;
  }
  return -1;
}

const pctOf = (partCents, totalCents) => (totalCents > 0
  ? Number(((partCents / totalCents) * 100).toFixed(1))
  : null);

/**
 * Build the 4-bucket collection velocity for one month.
 *
 * @param {object} state - the app ledger state ({ customers: [...] }).
 * @param {string} month - 'YYYY-MM'. A malformed month never guesses a
 *   figure: it returns the zero model with month echoed as given.
 * @returns {{month: string, totalCents: number, buckets: Array<{
 *   key: string, fromDay: number, toDay: number, labelKey: string,
 *   amountCents: number, pct: number|null }>}}
 */
export function buildCollectionVelocity(state, month) {
  const validMonth = normalizeMonth(month);
  const amounts = COLLECTION_VELOCITY_BUCKETS.map(() => 0);
  if (validMonth) {
    // A duplicated payment row (same id on the same customer) is one
    // receipt, never double cash; id-less rows each count as written.
    const seenPayments = new Set();
    const customerIndex = new Map();
    for (const { customer, payment } of paymentEntries(state ?? {})) {
      // One corrupt row (a throwing getter) never loses the month.
      try {
        if (!payment || typeof payment !== 'object') continue;
        if (isGonePayment(payment)) continue;
        const date = normalizeDate(fieldOf(payment, ['date', 'paymentDate', 'paidOn', 'payment_date']));
        if (!date || date.slice(0, 7) !== validMonth) continue;
        const paymentId = canonicalKey(fieldOf(payment, ['id', 'paymentId', 'receiptId', 'payment_id']));
        if (paymentId) {
          if (!customerIndex.has(customer)) customerIndex.set(customer, customerIndex.size);
          const key = `${customerIndex.get(customer)}|${paymentId}`;
          if (seenPayments.has(key)) continue;
          seenPayments.add(key);
        }
        const day = Number(date.slice(8, 10));
        const index = bucketIndexForDay(day);
        if (index < 0) continue;
        amounts[index] += centsOf(fieldOf(payment, ['amount', 'paidAmount', 'amountPKR', 'paid_amount']));
      } catch { continue; }
    }
  }
  const totalCents = amounts.reduce((sum, value) => sum + value, 0);
  return {
    month: validMonth || (typeof month === 'string' ? month : ''),
    totalCents,
    buckets: COLLECTION_VELOCITY_BUCKETS.map((bucket, index) => ({
      ...bucket,
      amountCents: amounts[index],
      pct: pctOf(amounts[index], totalCents)
    }))
  };
}

/**
 * Build the velocity for a month plus its previous-month comparison.
 *
 * @param {object} state - the app ledger state ({ customers: [...] }).
 * @param {string} month - 'YYYY-MM'.
 * @returns {{month: string, previousMonth: string, totalCents: number,
 *   previousTotalCents: number, totalDeltaCents: number, buckets:
 *   Array<object>}} each bucket additionally carries prevAmountCents,
 *   deltaCents and shareDeltaPp (null when either month's total is 0).
 */
export function buildCollectionVelocityComparison(state, month) {
  const current = buildCollectionVelocity(state, month);
  const validMonth = normalizeMonth(month);
  const previousMonth = validMonth ? addMonths(validMonth, -1) : '';
  const previous = buildCollectionVelocity(state, previousMonth);
  return {
    month: current.month,
    previousMonth,
    totalCents: current.totalCents,
    previousTotalCents: previous.totalCents,
    totalDeltaCents: current.totalCents - previous.totalCents,
    buckets: current.buckets.map((bucket, index) => {
      const prev = previous.buckets[index];
      return {
        ...bucket,
        prevAmountCents: prev.amountCents,
        deltaCents: bucket.amountCents - prev.amountCents,
        shareDeltaPp: bucket.pct !== null && prev.pct !== null
          ? Number((bucket.pct - prev.pct).toFixed(1))
          : null
      };
    })
  };
}

const signedMoney = cents => {
  const safe = finiteOrNull(cents);
  if (safe === null) return '—';
  const value = rupeesOf(safe);
  return `${value > 0 ? '+' : ''}${formatPKR(value)}`;
};

const signedPp = pp => {
  const safe = finiteOrNull(pp);
  return safe === null ? '—' : `${safe > 0 ? '+' : ''}${safe.toFixed(1)} pp`;
};

const deltaClass = cents => {
  const safe = finiteOrNull(cents) ?? 0;
  return safe > 0 ? 'vel-delta-up' : safe < 0 ? 'vel-delta-down' : 'vel-delta-flat';
};

/**
 * Render the card body rows (one per bucket) for the Dashboard
 * Collection Velocity card. Pure string building — no DOM access, no
 * mutation. Amounts via formatPKR; pct/days stay Latin digits; a null
 * pct or share delta renders "—".
 *
 * @param {object} comparison - buildCollectionVelocityComparison output.
 * @param {string} [lang] - 'en' | 'ur' (defaults to the app language).
 * @returns {string} HTML for the rows container.
 */
export function renderCollectionVelocityRowsHtml(comparison, lang = null) {
  const buckets = Array.isArray(comparison?.buckets) ? comparison.buckets : [];
  const rows = buckets.map(rawBucket => {
    // A corrupt bucket (null row, NaN/Infinity/boolean figures, a
    // non-text label key) renders dashes, never NaN% or a crash.
    const bucket = rawBucket && typeof rawBucket === 'object' ? rawBucket : {};
    // A forged share prints inside its real range, never 150% or
    // +999 pp; a negative bucket amount is corrupt, so it dashes.
    const rawPct = finiteOrNull(safeGet(bucket, 'pct'));
    const pct = rawPct === null ? null : Math.min(100, Math.max(0, rawPct));
    const rawAmount = finiteOrNull(safeGet(bucket, 'amountCents'));
    const amountCents = rawAmount === null || rawAmount < 0 ? null : rawAmount;
    const rawPp = finiteOrNull(safeGet(bucket, 'shareDeltaPp'));
    const shareDeltaPp = rawPp === null ? null : Math.min(100, Math.max(-100, rawPp));
    const pctText = pct === null ? '—' : `${pct.toFixed(1)}%`;
    const barWidth = pct === null ? 0 : pct;
    const deltaText = `${signedMoney(safeGet(bucket, 'deltaCents'))} · ${signedPp(shareDeltaPp)}`;
    const rawLabelKey = safeGet(bucket, 'labelKey');
    const labelKey = typeof rawLabelKey === 'string' && !isPlaceholderText(rawLabelKey)
      ? rawLabelKey : '';
    return `<div class="vel-row">
      <span class="vel-row-label">${escapeHtml(labelKey ? t(labelKey, lang) : '')}</span>
      <span class="vel-row-bar" aria-hidden="true"><span class="vel-row-bar-fill" style="width:${barWidth.toFixed(1)}%"></span></span>
      <strong class="vel-row-amount">${escapeHtml(amountCents === null ? '—' : formatPKR(rupeesOf(amountCents)))}</strong>
      <span class="vel-row-pct">${escapeHtml(pctText)}</span>
      <span class="vel-row-delta ${deltaClass(safeGet(bucket, 'deltaCents') ?? 0)}" title="${escapeHtml(t('vel_vs_prev', lang))}">${escapeHtml(deltaText)}</span>
    </div>`;
  }).join('');
  return `<div class="vel-rows">${rows}</div>`;
}
