// Quick Collect amount default (Plan 429): the amount field defaults
// to the customer's FULL current dues — every open bill's remaining
// balance, from the allocation engine's own figures, plus unpaid
// manual baqaya — filled in as soon as the customer is chosen, still
// editable before saving. The default only offers; it posts nothing
// by itself and it changes no bill, payment, or customer record.
//
// What already exists, and what this plan does NOT rebuild: the
// oldest-bill pre-fill offers the oldest open bill only, and the
// picker already shows the shared total (bill dues plus unpaid manual
// baqaya). The missing piece is only the amount default itself: the
// field used to start at the oldest bill alone, so a customer with
// two open bills made the operator look up the rest and type it.
// Ticket and boost charges are NOT dues — they stay on the
// charge-settling override in the wiring, which lifts the suggested
// amount to the full payable when charges are pending; this module
// never adds them.
//
// A customer with no dues defaults to nothing: the default is null
// and the field starts blank, exactly as before. Only a bill the
// engine still shows as open counts: a bill whose balance is zero or
// negative is not open, and a bill with no usable month is skipped.
//
// The module is standalone: it reads no storage, clock, network, or
// page. Inputs are never mutated.

const DUES_AMOUNT_DEFAULT_MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const DUES_AMOUNT_DEFAULT_PLACEHOLDERS = new Set([
  '', 'not set', 'n/a', 'na', 'null', 'undefined', '-', '--', 'none',
  'unknown', 'nil',
]);

function foldDuesAmountDefaultDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return String(code - 0xff10);
  });
}

function cleanDuesAmountDefaultText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDuesAmountDefaultPlaceholder(value) {
  return DUES_AMOUNT_DEFAULT_PLACEHOLDERS.has(
    cleanDuesAmountDefaultText(value).toLowerCase(),
  );
}

/** Canonical YYYY-MM month, or null. Urdu/Arabic/fullwidth digits fold. */
function canonicalDuesAmountDefaultMonth(value) {
  if (typeof value !== 'string') return null;
  const folded = foldDuesAmountDefaultDigits(value.trim());
  const match = DUES_AMOUNT_DEFAULT_MONTH_PATTERN.exec(folded);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || month < 1 || month > 12) return null;
  return folded;
}

/** Strict YYYY-MM month (01–12, year 0000 refused; digits fold). */
export function isStrictDuesAmountDefaultMonth(value) {
  return canonicalDuesAmountDefaultMonth(value) !== null;
}

function safeDuesAmountDefaultGet(object, key) {
  try {
    return object?.[key];
  } catch {
    return undefined;
  }
}

// A figure counts as cents only when it is a finite number: null,
// undefined, an empty string, or a boolean is "not a number", never
// zero — a null figure must never invent a zero-cent due, and a
// boolean must never read as one cent. (Same defensive rule as the
// overpayment choice.)
function finiteDuesAmountDefaultCents(value) {
  let number = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    number = value;
  } else if (typeof value === 'string') {
    const folded = foldDuesAmountDefaultDigits(value.trim());
    if (/^-?\d+(\.\d+)?$/.test(folded)) number = Number(folded);
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)) {
      number = Number(folded.replace(/,/g, ''));
    }
  }
  if (number === null || !Number.isFinite(number)) return null;
  // Fractional cents truncate: a default never invents a paisa, and
  // the figure is capped so a damaged huge value stays exact.
  const cents = Math.trunc(number);
  return Math.max(
    -Number.MAX_SAFE_INTEGER,
    Math.min(Number.MAX_SAFE_INTEGER, cents),
  );
}

/**
 * The customer's full current dues, in whole cents: every open bill's
 * remaining balance from the allocation engine, plus unpaid manual
 * baqaya in cents as supplied by the caller. 0 when the customer has
 * no dues, no usable id, or no allocation lookup — a figure that
 * cannot be worked out is never guessed.
 *
 * @param {Object} customer - the customer record ({ id, bills }).
 * @param {Object} allocations - the allocation engine result for the
 *   state, with a forMonth(customerId, month) lookup.
 * @param {number} manualBaqayaCents - unpaid manual baqaya, in cents.
 * @returns {number} whole cents of full dues, 0 when none.
 */
export function duesAmountDefaultCents(customer, allocations, manualBaqayaCents) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return 0;
  const rawId = safeDuesAmountDefaultGet(customer, 'id');
  if (isDuesAmountDefaultPlaceholder(rawId)) return 0;
  const customerId = cleanDuesAmountDefaultText(rawId);
  if (!customerId) return 0;
  const rawBills = safeDuesAmountDefaultGet(customer, 'bills');
  const bills = Array.isArray(rawBills) ? rawBills : [];
  const rawForMonth = allocations && typeof allocations === 'object'
    ? safeDuesAmountDefaultGet(allocations, 'forMonth')
    : null;
  const forMonth = typeof rawForMonth === 'function' ? rawForMonth : null;
  if (!forMonth) return 0;
  const seenMonths = new Set();
  const ordered = [];
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
    const month = canonicalDuesAmountDefaultMonth(
      safeDuesAmountDefaultGet(bill, 'month'),
    );
    if (!month || seenMonths.has(month)) continue;
    seenMonths.add(month);
    ordered.push(month);
  }
  ordered.sort();
  let totalCents = 0;
  for (const month of ordered) {
    let summary = null;
    try {
      summary = forMonth(customerId, month);
    } catch {
      return 0;
    }
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) continue;
    const balanceCents = finiteDuesAmountDefaultCents(
      safeDuesAmountDefaultGet(summary, 'balanceDueCents'),
    );
    if (balanceCents === null || balanceCents <= 0) continue;
    totalCents = Math.min(
      Number.MAX_SAFE_INTEGER,
      totalCents + balanceCents,
    );
  }
  const baqayaCents = finiteDuesAmountDefaultCents(manualBaqayaCents);
  if (baqayaCents !== null && baqayaCents > 0) {
    totalCents = Math.min(
      Number.MAX_SAFE_INTEGER,
      totalCents + baqayaCents,
    );
  }
  return Math.max(0, totalCents);
}

/**
 * The Quick Collect amount default, in PKR — the customer's full
 * current dues — or null when the customer has no dues, so the field
 * starts blank. The operator can change the filled amount freely
 * before saving; the default itself posts nothing.
 *
 * @param {Object} customer - the customer record ({ id, bills }).
 * @param {Object} allocations - the allocation engine result for the
 *   state, with a forMonth(customerId, month) lookup.
 * @param {number} manualBaqayaCents - unpaid manual baqaya, in cents.
 * @returns {number|null} full dues in PKR, or null when there are none.
 */
export function duesAmountDefault(customer, allocations, manualBaqayaCents) {
  const cents = duesAmountDefaultCents(customer, allocations, manualBaqayaCents);
  if (cents <= 0) return null;
  return cents / 100;
}

/** Format a default amount the way the app shows money (min-0 decimals). */
export function formatDuesAmountDefault(amount) {
  let number = null;
  if (typeof amount === 'number' && Number.isFinite(amount)) {
    number = amount;
  } else if (typeof amount === 'string') {
    const folded = foldDuesAmountDefaultDigits(amount.trim());
    if (/^-?\d+(\.\d+)?$/.test(folded)) number = Number(folded);
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)) {
      number = Number(folded.replace(/,/g, ''));
    }
  }
  if (number === null || !Number.isFinite(number) || number < 0) return '0';
  return number.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
