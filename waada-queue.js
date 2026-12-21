/**
 * waada-queue.js — "Waada Tareekh" (Promise-to-Pay) & 3-Tier Reminder Snooze Queue (SISP-3)
 *
 * Spec model (distinct from the older store-based promises in reminder-queue.js,
 * which live under shahdara_collection_promises_v1 and are left untouched):
 * promise metadata lives ON the customer record:
 *   promiseDate (YYYY-MM-DD), promiseAmount (PKR or null), promiseNote (string).
 *
 * Tiers for unpaid customers (outstanding > 0):
 *   - 'broken'   : promiseDate < today (overdue promise, pinned at the top)
 *   - 'promised' : promiseDate >= today (snoozed — kept OUT of daily collection lists)
 *   - 'active'   : no promise set (standard unpaid subscriber)
 * Customers with no outstanding balance have no tier (null) — they are not in
 * any collection queue, and a full payment auto-clears their promise.
 *
 * This module is dependency-free on purpose: reminder-queue.js,
 * dashboard-top-defaulters.js and app.js all import it, and it imports nothing,
 * so no module cycle is possible. All date math is UTC-calendar based on
 * YYYY-MM-DD strings (lexicographic compare == chronological compare).
 */

export const WAADA_TIERS = Object.freeze({
  BROKEN: 'broken',
  ACTIVE: 'active',
  PROMISED: 'promised'
});

// Dues baqaya/waada JS batch: Urdu/Arabic-Indic digits fold to ASCII in
// every date/amount this module reads (the operator types them on an
// Urdu keyboard), and amounts are plain decimals only — a boolean is
// never PKR 1 and a hex/exponent string never parses as money.
const foldDigits = (value) => String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g,
  (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0xff10 ? 0xff10 : ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)));
const stripMarks = (value) => value.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '');
const cleanDateStr = (value) => (typeof value === 'string' ? stripMarks(foldDigits(value)).trim().replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3') : '');
const safeGet = (o, k) => { try { return o?.[k]; } catch { return undefined; } };
const canonicalWaadaMonth = (v) => { const s = stripMarks(foldDigits(typeof v === 'string' ? v : '')).trim().replace(/[/.]/g, '-'); const m = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.exec(s); return m && Number(m[1]) >= 1 ? `${m[1]}-${m[2]}` : ''; };
const canonicalId = (v) => stripMarks(foldDigits(typeof v === 'number' && Number.isFinite(v) ? String(v) : (typeof v === 'string' ? v : ''))).replace(/\s+/g, ' ').trim().toLowerCase().replace(/[\s_]+/g, '-');
const isPlaceholderId = (v) => ['', '-', '--', 'n/a', 'na', 'null', 'none', 'unknown', 'undefined', '0'].includes(canonicalId(v).replace(/[.!]+$/, ''));
const flagOn = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', 'y', 'on', '1'].includes(stripMarks(v).trim().toLowerCase()));
const isGoneRecord = (o) => {
  if (!o || typeof o !== 'object') return false;
  if (flagOn(safeGet(o, 'deleted')) || flagOn(safeGet(o, 'cancelled')) || flagOn(safeGet(o, 'canceled')) || flagOn(safeGet(o, 'archived')) || flagOn(safeGet(o, 'voided')) || flagOn(safeGet(o, 'isDeleted')) || flagOn(safeGet(o, 'optOut')) || flagOn(safeGet(o, 'optedOut'))) return true;
  // Both fields are read: a placeholder/active status must never hide
  // a deleted state behind it (and the reverse).
  const gone = ['deleted', 'cancelled', 'canceled', 'archived', 'voided', 'void', 'disconnected', 'removed', 'inactive', 'opt-out', 'optout'];
  return [safeGet(o, 'status'), safeGet(o, 'state')].some((v) => gone.includes(stripMarks(String(v || '')).trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!]+$/, '')));
};
// Plain-decimal amount or null: finite number, or a folded string like
// '500' / '500.50' / '-5'. Booleans, hex, exponents, commas, objects
// and empty strings are not amounts.
const parsePlainAmount = (value) => {
  let amount = null;
  if (typeof value === 'number' && Number.isFinite(value)) amount = value;
  else if (typeof value === 'string') {
    // Fullwidth digits and the Arabic decimal separator (۱۵۰۰٫۵۰)
    // read as written; commas stay refused (pinned plain-decimal
    // contract), as do hex/exponents/booleans.
    const text = stripMarks(foldDigits(value)).trim().replace(/٫/g, '.');
    if (/^-?\d+(\.\d{1,2})?$/.test(text)) amount = Number(text);
  }
  if (amount === null || !Number.isFinite(amount)) return null;
  return Math.round(amount * 100) / 100;
};
// Unrounded figure, for the setter's sub-paisa refusal below. Stamp
// readers keep the pinned round-to-cents behaviour above.
const parseRawAmount = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const text = stripMarks(foldDigits(value)).trim().replace(/٫/g, '.');
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
};
const cleanNote = (value) => {
  const text = typeof value === 'string' ? stripMarks(value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
    : (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  return isPlaceholderId(text) ? '' : text;
};
const isExcludedCustomer = (customer) => !customer || typeof customer !== 'object' || Array.isArray(customer)
  || isGoneRecord(customer) || flagOn(safeGet(customer, 'isFreeConnection'));

/**
 * Today's date as YYYY-MM-DD in Pakistan Standard Time (Asia/Karachi).
 * Same Intl pattern as reminder-queue.js, duplicated here so this module
 * stays dependency-free.
 */
export function getWaadaTodayString(date = new Date()) {
  try {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) throw new Error('Invalid date');
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = Object.fromEntries(
      formatter.formatToParts(d).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isValidWaadaDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanDateStr(dateStr));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

/** Plan 608: true only when dateStr is a valid date strictly before
 * todayStr. Invalid or empty input is NOT "in the past" — the caller
 * keeps its own validity message for those. (Plain string compare:
 * both sides are validated YYYY-MM-DD.) */
export function isWaadaDateInPast(dateStr, todayStr) {
  if (!isValidWaadaDate(dateStr) || !isValidWaadaDate(todayStr)) return false;
  return cleanDateStr(dateStr) < cleanDateStr(todayStr);
}

function parseWaadaParts(dateStr) {
  if (!isValidWaadaDate(dateStr)) return null;
  const [year, month, day] = cleanDateStr(dateStr).split('-').map(Number);
  return { year, month, day };
}

function formatWaadaYmd(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Adds N calendar days to a YYYY-MM-DD string. Returns null for invalid input. */
export function addWaadaDays(dateStr, days) {
  const parts = parseWaadaParts(dateStr);
  // Whole-day offsets only: a boolean, fraction, hex string, NaN or
  // Infinity offset used to yield 'NaN-NaN-NaN' or silently shift by 1.
  const offset = typeof days === 'string' && /^[+-]?\d+$/.test(foldDigits(days).trim())
    ? Number(foldDigits(days).trim()) : days;
  if (!parts || typeof offset !== 'number' || !Number.isInteger(offset)) return null;
  const d = new Date(Date.UTC(2000, parts.month - 1, parts.day));
  d.setUTCFullYear(parts.year); // Date.UTC maps years 0-99 onto 1900-1999
  d.setUTCDate(d.getUTCDate() + offset);
  const year = d.getUTCFullYear();
  if (year < 0 || year > 9999) return null;
  return formatWaadaYmd(year, d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * A day-of-month chip date: that day of the current month when today is on
 * or before it, otherwise the same day of next month (a promise date in the
 * past would instantly read as broken, so it always lands in the future).
 */
export function dayOfMonthWaadaDate(todayStr, dayOfMonth) {
  const parts = parseWaadaParts(todayStr);
  const rawDay = typeof dayOfMonth === 'string' && /^\d+$/.test(foldDigits(dayOfMonth).trim())
    ? Number(foldDigits(dayOfMonth).trim()) : dayOfMonth;
  const day = rawDay;
  if (!parts || typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 31) return null;
  let year = parts.year;
  let month = parts.month;
  if (parts.day > day) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  // Sharafat 70: clamp to the target month's last day when the month is
  // shorter (31st in November -> 2026-11-30; 30th from 2026-01-31 rolls
  // into February -> 2026-02-28). Leap-aware, the same expression
  // isValidWaadaDate uses for the month length. The clamp can never offer
  // a past date: in the same-month branch the clamp floor is the month's
  // last day, which is always >= today; the rollover branch is next month
  // by construction.
  if (year > 9999) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return formatWaadaYmd(year, month, Math.min(day, daysInMonth));
}

/**
 * The "10th of Month" chip date: the 10th of the current month when today is
 * on or before the 10th, otherwise the 10th of next month (a promise date in
 * the past would instantly read as broken, so it always lands in the future).
 */
export function tenthOfMonthWaadaDate(todayStr) {
  return dayOfMonthWaadaDate(todayStr, 10);
}

/** The "5th of Month" chip date — same rule as the 10th, for the 5th (the bill due date). */
export function fifthOfMonthWaadaDate(todayStr) {
  return dayOfMonthWaadaDate(todayStr, 5);
}

/** The "15th of Month" chip date — same rule as the 10th, for the 15th. */
export function fifteenthOfMonthWaadaDate(todayStr) {
  return dayOfMonthWaadaDate(todayStr, 15);
}

/**
 * One-tap chip dates. chip: 'plus2' | 'plus5' | 'tenth' | 'fifth' |
 * '29th' | '30th' | '31st' | 'custom', plus the SISP-126 remainder-waada
 * chips 'plus3' | 'plus7' | 'fifteenth'.
 * Returns a YYYY-MM-DD string, or null for an unknown chip / invalid input.
 */
export function computeWaadaChipDate(chip, todayStr, customDate = null) {
  if (!isValidWaadaDate(todayStr)) return null;
  // Chip ids may arrive spaced/hyphenated/cased or with Urdu digits
  // ('Plus 2', 'plus-2', '+2', 'plus۲', '10th.') from stored state.
  chip = typeof chip === 'string'
    ? stripMarks(foldDigits(chip)).trim().toLowerCase().replace(/[\s_-]+/g, '').replace(/[.!]+$/, '').replace(/^\+(\d)$/, 'plus$1')
    : chip;
  chip = { '10th': 'tenth', '5th': 'fifth', '15th': 'fifteenth' }[chip] || chip;
  if (chip === 'plus2') return addWaadaDays(todayStr, 2);
  if (chip === 'plus5') return addWaadaDays(todayStr, 5);
  if (chip === 'plus3') return addWaadaDays(todayStr, 3);
  if (chip === 'plus7') return addWaadaDays(todayStr, 7);
  if (chip === 'tenth') return tenthOfMonthWaadaDate(todayStr);
  if (chip === 'fifth') return fifthOfMonthWaadaDate(todayStr);
  if (chip === 'fifteenth') return fifteenthOfMonthWaadaDate(todayStr);
  if (chip === '29th') return dayOfMonthWaadaDate(todayStr, 29);
  if (chip === '30th') return dayOfMonthWaadaDate(todayStr, 30);
  if (chip === '31st') return dayOfMonthWaadaDate(todayStr, 31);
  if (chip === 'custom') return isValidWaadaDate(customDate) ? cleanDateStr(customDate) : null;
  return null;
}

/**
 * Sets (or replaces) the Waada promise on a customer record. Returns a NEW
 * customer object; the input is never mutated. Throws on an invalid date.
 */
export function setCustomerWaada(customer, { promiseDate, promiseAmount = null, promiseNote = '' } = {}) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) throw new Error('Customer required');
  if (!isValidWaadaDate(promiseDate)) throw new Error('Promise date must be YYYY-MM-DD');
  // Sharafat 69: a non-positive amount is refused, never silently clamped
  // to Rs 0. Only FINITE numbers <= 0 throw; null / undefined / '' stay
  // amount-less and non-numeric input stays null, exactly as before.
  const rawAmount = promiseAmount === null || promiseAmount === undefined || promiseAmount === ''
    ? null
    : parsePlainAmount(promiseAmount);
  if (rawAmount !== null && Number.isFinite(rawAmount) && rawAmount <= 0) throw new Error('Promise amount must be more than Rs 0');
  // A sub-paisa promise typed at the setter is refused (amount-less),
  // never rounded into money the customer did not promise.
  const unrounded = parseRawAmount(promiseAmount);
  const amount = unrounded !== null && Math.abs(unrounded * 100 - Math.round(unrounded * 100)) > 1e-6 ? null : rawAmount;
  return {
    ...customer,
    promiseDate: cleanDateStr(promiseDate),
    promiseAmount: Number.isFinite(amount) ? amount : null,
    promiseNote: cleanNote(promiseNote)
  };
}

/** Removes the Waada promise fields from a customer record. New object, input untouched. */
export function clearCustomerWaada(customer) {
  if (!customer || typeof customer !== 'object') return customer;
  const next = { ...customer };
  delete next.promiseDate;
  delete next.promiseAmount;
  delete next.promiseNote;
  return next;
}

// ---------------------------------------------------------------------------
// SISP-126: Partial Payment "Remainder Waada" — when a collection leaves a
// balance behind, the collector can promise the REST with one tap. The
// promise itself is an ordinary SISP-3 waada written through
// setCustomerWaada above (promiseDate / promiseAmount / promiseNote on the
// customer); this section only holds the shared pure arithmetic so the
// Quick Collect modal and Field Mode compute the remainder identically.
// The remainder ALWAYS derives from the caller's engine figure (the same
// total due the collect surface displays) minus the amount being paid —
// never from a second hand-summed computation here.
// ---------------------------------------------------------------------------

/** Marker note stamped on every remainder waada (and on the payment stamp). */
export const REMAINDER_WAADA_NOTE = 'Remainder waada — partial payment';

/**
 * The remainder of a partial payment: totalDue − amountPaid, in PKR rounded
 * to cents. Returns { remainder } ONLY for a true partial
 * (0 < amountPaid < totalDue); null for a full payment, an overpayment, a
 * zero/invalid amount, or no due at all — in those cases no waada row shows
 * and no promise may be written.
 */
export function computeRemainderWaada(totalDue, amountPaid) {
  const due = parsePlainAmount(totalDue);
  const paid = parsePlainAmount(amountPaid);
  if (due === null || paid === null) return null;
  if (due <= 0 || paid <= 0 || paid >= due) return null;
  const remainder = Math.round((due - paid) * 100) / 100;
  return remainder > 0 ? { remainder } : null;
}

/**
 * The four remainder-waada chip dates for a payment made on baseDateStr
 * (the payment's own date, YYYY-MM-DD): +3 days, +7 days, the 10th and the
 * 15th (this month's when still ahead, otherwise next month's — a chip
 * never offers a past date). Returns null for an invalid base date.
 */
export function remainderWaadaChipDates(baseDateStr) {
  if (!isValidWaadaDate(baseDateStr)) return null;
  const base = cleanDateStr(baseDateStr);
  return {
    plus3: addWaadaDays(base, 3),
    plus7: addWaadaDays(base, 7),
    tenth: tenthOfMonthWaadaDate(base),
    fifteenth: fifteenthOfMonthWaadaDate(base)
  };
}

/**
 * Reads the remainder-waada stamp a partial payment carries
 * (payment.remainderWaada = { promiseDate, promiseAmount, previousWaada? },
 * written by the collect recorder in the same save as the payment itself).
 * Returns a validated { promiseDate, promiseAmount } or null — receipts and
 * the void path trust only this reader, never the raw stamp.
 */
export function remainderWaadaOf(payment) {
  const stamp = safeGet(payment, 'remainderWaada');
  if (!stamp || typeof stamp !== 'object') return null;
  const promiseDate = cleanDateStr(safeGet(stamp, 'promiseDate'));
  const promiseAmount = parsePlainAmount(safeGet(stamp, 'promiseAmount'));
  if (!isValidWaadaDate(promiseDate)) return null;
  if (promiseAmount === null || promiseAmount <= 0) return null;
  return { promiseDate, promiseAmount: Math.round(promiseAmount * 100) / 100 };
}

/**
 * True when the customer's live promise is still exactly the remainder
 * waada a stamp describes (same date, same amount, the remainder marker
 * note) — the void/undo paths use this so they only ever roll back the
 * promise the payment itself set, never a newer one set afterwards.
 */
export function isRemainderWaadaCurrent(customer, stamp) {
  if (!customer || typeof customer !== 'object' || !stamp) return false;
  const liveAmount = parsePlainAmount(safeGet(customer, 'promiseAmount'));
  const stampAmount = parsePlainAmount(safeGet(stamp, 'promiseAmount'));
  return cleanDateStr(safeGet(customer, 'promiseDate')) === cleanDateStr(safeGet(stamp, 'promiseDate'))
    && liveAmount !== null && stampAmount !== null && liveAmount === stampAmount
    && cleanNote(safeGet(customer, 'promiseNote')) === REMAINDER_WAADA_NOTE;
}

/**
 * The promise a remainder waada replaced, as kept on the payment stamp
 * (previousWaada), validated for the void/undo restore paths. Returns
 * { promiseDate, promiseAmount, promiseNote } or null when the stamp holds
 * no usable previous promise.
 */
export function remainderWaadaPreviousOf(payment) {
  const prev = safeGet(safeGet(payment, 'remainderWaada'), 'previousWaada');
  if (!prev || typeof prev !== 'object') return null;
  const promiseDate = cleanDateStr(safeGet(prev, 'promiseDate'));
  if (!isValidWaadaDate(promiseDate)) return null;
  const amount = safeGet(prev, 'promiseAmount') === null || safeGet(prev, 'promiseAmount') === undefined || safeGet(prev, 'promiseAmount') === ''
    ? null
    : parsePlainAmount(safeGet(prev, 'promiseAmount'));
  // Sharafat 69: a stamped non-positive amount (legacy Rs 0) restores as
  // amount-less, so both undo paths can restore the previous waada
  // instead of failing on the setter's refusal.
  const cleanAmount = Number.isFinite(amount) ? amount : null;
  return {
    promiseDate,
    promiseAmount: cleanAmount !== null && cleanAmount <= 0 ? null : cleanAmount,
    promiseNote: cleanNote(safeGet(prev, 'promiseNote'))
  };
}

// ---------------------------------------------------------------------------
// Sharafat 3: SISP-34 cleared-waada restore for the delete-undo paths.
// Recording a FULL payment auto-clears the customer's promise (SISP-3)
// and stamps the cleared promise onto that payment as clearedWaada
// (core.addPayment). Only voiding the payment restored it — the
// five-second delete-undo never did, so undoing a full payment left
// the promise gone with no payment behind it. These readers mirror
// voidPayment's restore discipline exactly: the stamp is data, the
// restore happens only while no newer promise exists, and a damaged
// stamp (no usable date) restores nothing.
// ---------------------------------------------------------------------------

/**
 * Reads the SISP-34 cleared-waada stamp a full payment carries
 * (payment.clearedWaada = { promiseDate, promiseAmount, promiseNote },
 * written by core.addPayment when the payment cleared the customer's
 * promise). Returns a validated { promiseDate, promiseAmount,
 * promiseNote } or null — the undo paths trust only this reader,
 * never the raw stamp. Unlike the remainder-waada reader, no amount
 * is required: a promise with no recorded amount still clears and
 * still restores, exactly as voidPayment treats it.
 */
export function clearedWaadaOf(payment) {
  const stamp = safeGet(payment, 'clearedWaada');
  if (!stamp || typeof stamp !== 'object') return null;
  const promiseDate = cleanDateStr(safeGet(stamp, 'promiseDate'));
  if (!isValidWaadaDate(promiseDate)) return null;
  const amount = parsePlainAmount(safeGet(stamp, 'promiseAmount'));
  return {
    promiseDate,
    // A stamped negative/boolean/hex amount restores as amount-less,
    // never as a live negative promise (Sharafat 69 discipline).
    promiseAmount: amount !== null && amount > 0 ? amount : null,
    promiseNote: cleanNote(safeGet(stamp, 'promiseNote'))
  };
}

/**
 * Restores the promise a cleared-waada stamp describes onto a customer,
 * exactly as voidPayment does it: the stamped date (trimmed), the
 * stamped amount only when the stamp carries one, the stamped note
 * only when it is a non-empty string. Returns a NEW customer object;
 * the input is never mutated. Returns null — and restores nothing —
 * when the stamp holds no usable date, or when the customer already
 * carries a live promise (a newer promise set after the payment is
 * never clobbered by undoing the old one).
 */
export function restoreClearedWaada(customer, stamp) {
  if (!customer || typeof customer !== 'object' || !stamp || typeof stamp !== 'object') return null;
  const promiseDate = cleanDateStr(safeGet(stamp, 'promiseDate'));
  if (!isValidWaadaDate(promiseDate)) return null;
  // Only a real live promise blocks restore; a placeholder date does not.
  if (isValidWaadaDate(safeGet(customer, 'promiseDate'))) return null;
  const next = { ...customer, promiseDate };
  const amount = parsePlainAmount(safeGet(stamp, 'promiseAmount'));
  if (amount !== null && amount > 0) {
    next.promiseAmount = amount;
  }
  const note = cleanNote(safeGet(stamp, 'promiseNote'));
  if (note !== '') {
    next.promiseNote = note;
  }
  return next;
}

/**
 * Plan N: stamp a profile-form partial payment exactly as Quick Collect
 * does (SISP-126). Returns a NEW customer object — the payment inside
 * the given month's bill carries remainderWaada { promiseDate,
 * promiseAmount, previousWaada? } and the customer's live promise is set
 * through setCustomerWaada with REMAINDER_WAADA_NOTE — or null when
 * nothing may be stamped (invalid date, non-positive remainder, unknown
 * customer/month/payment). The input customer is never mutated, and a
 * payment that is not stamped leaves the customer's promise untouched.
 * Callers must only call this after the payment itself is recorded, and
 * only when a remainder is genuinely still due, so a waada can never
 * exist without its payment.
 */
export function stampRemainderWaada(customer, month, paymentId, { promiseDate, promiseAmount } = {}) {
  if (!customer || typeof customer !== 'object') return null;
  if (!isValidWaadaDate(promiseDate)) return null;
  const amount = parsePlainAmount(promiseAmount);
  if (amount === null || amount <= 0) return null;
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  const wantedMonth = canonicalWaadaMonth(month);
  if (!wantedMonth) return null;
  const paymentMatches = (row) => row && typeof row === 'object'
    && (isPlaceholderId(paymentId) ? safeGet(row, 'id') === paymentId : canonicalId(safeGet(row, 'id')) === canonicalId(paymentId));
  const bill = bills.find((row) => row && typeof row === 'object' && canonicalWaadaMonth(safeGet(row, 'month')) === wantedMonth
    && (Array.isArray(safeGet(row, 'payments')) ? row.payments : []).some(paymentMatches));
  const payment = bill ? bill.payments.find(paymentMatches) : null;
  if (!payment) return null;
  // Only a usable previous promise is kept on the stamp: an invalid
  // stored date or a negative/boolean amount never rides into undo.
  const previousDate = cleanDateStr(safeGet(customer, 'promiseDate'));
  const previousAmount = parsePlainAmount(safeGet(customer, 'promiseAmount'));
  const previousWaada = isValidWaadaDate(previousDate)
    ? {
      promiseDate: previousDate,
      promiseAmount: previousAmount !== null && previousAmount > 0 ? previousAmount : null,
      promiseNote: cleanNote(safeGet(customer, 'promiseNote'))
    }
    : null;
  const stamp = {
    promiseDate: cleanDateStr(promiseDate),
    promiseAmount: Math.round(amount * 100) / 100,
    ...(previousWaada ? { previousWaada } : {})
  };
  const waadaed = setCustomerWaada(customer, {
    promiseDate: cleanDateStr(promiseDate),
    promiseAmount: Math.round(amount * 100) / 100,
    promiseNote: REMAINDER_WAADA_NOTE
  });
  // Duplicate month rows / duplicate payment ids (hand-edited backup)
  // stamp exactly once — the first matching bill and payment — so the
  // undo paths never see two stamps for one remainder waada.
  let stampedBill = false;
  return {
    ...waadaed,
    bills: bills.map((row) => {
      if (stampedBill || !row || typeof row !== 'object' || canonicalWaadaMonth(safeGet(row, 'month')) !== wantedMonth
        || !(Array.isArray(safeGet(row, 'payments')) ? row.payments : []).some(paymentMatches)) return row;
      stampedBill = true;
      let stampedPayment = false;
      return {
        ...row,
        payments: (Array.isArray(safeGet(row, 'payments')) ? row.payments : []).map((rowPayment) => {
          if (stampedPayment || !paymentMatches(rowPayment)) return rowPayment;
          stampedPayment = true;
          return { ...rowPayment, remainderWaada: stamp };
        })
      };
    })
  };
}

/**
 * Tier of one customer in a collection queue. outstanding must be the
 * customer's total unpaid balance (PKR). Returns 'broken' | 'promised' |
 * 'active', or null when the customer has no outstanding balance (not queued).
 * An invalid stored promiseDate is treated as no promise.
 */
export function getWaadaTier(customer, outstanding, todayStr = getWaadaTodayString()) {
  // Archived/deleted/free customers are never queued (free never owes;
  // archived stays readable on the profile, not in a collection queue).
  if (isExcludedCustomer(customer)) return null;
  const due = parsePlainAmount(outstanding);
  if (due === null || !(due > 0)) return null;
  const promiseDate = cleanDateStr(safeGet(customer, 'promiseDate'));
  if (!promiseDate || !isValidWaadaDate(promiseDate)) return WAADA_TIERS.ACTIVE;
  const today = isValidWaadaDate(todayStr) ? cleanDateStr(todayStr) : getWaadaTodayString();
  return promiseDate < today ? WAADA_TIERS.BROKEN : WAADA_TIERS.PROMISED;
}

/**
 * SISP-71: which Template Studio template (SISP-25, sisp_wa_templates_v1)
 * speaks for a Waada tier once the operator customizes it — broken
 * promises use the Broken Waada Alert, every other queued tier uses the
 * Polite Reminder. A pure string mapping on purpose: this module imports
 * nothing, and the rendering itself lives in whatsapp-templates.js
 * (renderCustomWaTemplate), which callers combine with this id.
 */
export function waadaTemplateIdForTier(tier) {
  const value = stripMarks(String(tier && typeof tier === 'object' ? safeGet(tier, 'tier') || '' : tier || '')).trim().toLowerCase().replace(/[.!]+$/, '');
  if (value === WAADA_TIERS.BROKEN) return 'brokenWaada';
  if (value === WAADA_TIERS.ACTIVE || value === WAADA_TIERS.PROMISED) return 'politeReminder';
  return null;
}

/** Badge label for a customer's promise, or null when no badge applies. */
export function waadaBadgeLabel(customer, todayStr = getWaadaTodayString()) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer) || isExcludedCustomer(customer)) return null;
  const promiseDate = cleanDateStr(safeGet(customer, 'promiseDate'));
  if (!promiseDate || !isValidWaadaDate(promiseDate)) return null;
  const today = isValidWaadaDate(todayStr) ? cleanDateStr(todayStr) : getWaadaTodayString();
  return promiseDate < today
    ? `Waada Expired: ${promiseDate}`
    : `Waada: ${promiseDate}`;
}

/**
 * Plan O — overdue-age bands for broken promises, derived from
 * promiseDate vs today (no new stored fields). The plan lists the bands
 * as 1–3, 4–7, 8–15, 15+ days; day 15 cannot belong to two bands, so the
 * bands are read as 1–3, 4–7, 8–14, 15+ — every overdue day lands in
 * exactly one band, and the 15+ band still starts at day 15 as written.
 */
export const WAADA_AGE_BANDS = Object.freeze([
  Object.freeze({ id: '1-3', min: 1, max: 3, label: '1–3 days overdue' }),
  Object.freeze({ id: '4-7', min: 4, max: 7, label: '4–7 days overdue' }),
  Object.freeze({ id: '8-14', min: 8, max: 14, label: '8–14 days overdue' }),
  Object.freeze({ id: '15+', min: 15, max: Infinity, label: '15+ days overdue' })
]);

/**
 * Whole days a promise is overdue: today minus promiseDate in UTC
 * calendar days. Returns null for an invalid promiseDate, and 0 for a
 * promise that is due today or still in the future (not overdue).
 */
export function waadaOverdueDays(promiseDate, todayStr = getWaadaTodayString()) {
  const promise = parseWaadaParts(cleanDateStr(promiseDate));
  const today = parseWaadaParts(cleanDateStr(todayStr));
  if (!promise || !today) return null;
  // Days-from-civil (Howard Hinnant): exact for every 4-digit year,
  // where Date.UTC would map years 0-99 onto 1900-1999.
  const civil = ({ year, month, day }) => {
    const y = month <= 2 ? year - 1 : year;
    const era = Math.floor(y / 400);
    const yoe = y - era * 400;
    const mp = (month + 9) % 12;
    const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe;
  };
  return Math.max(0, civil(today) - civil(promise));
}

/** Age-band id for a promise ('1-3' | '4-7' | '8-14' | '15+'), or null when not overdue. */
export function waadaAgeBand(promiseDate, todayStr = getWaadaTodayString()) {
  const days = waadaOverdueDays(promiseDate, todayStr);
  if (days === null || days < 1) return null;
  return (WAADA_AGE_BANDS.find((band) => days >= band.min && days <= band.max) || WAADA_AGE_BANDS[WAADA_AGE_BANDS.length - 1]).id;
}

/**
 * Splits queue entries into the 3 tiers. entries: [{ customer, outstanding }].
 * Customers with no outstanding balance are excluded (they are not queued).
 * Sort: broken by promiseDate ascending (most overdue first), then
 * outstanding descending; active by outstanding descending; promised by
 * promiseDate ascending, then outstanding descending.
 * Plan O: broken items also carry overdueDays + ageBand, and the return
 * gains brokenByAgeBand (the same broken items grouped by band, in band
 * order) plus brokenAgeBandCounts — the follow-up queue is grouped by
 * age band without changing the existing tier buckets.
 */
export function tierWaadaQueue(entries, todayStr = getWaadaTodayString()) {
  const broken = [];
  const active = [];
  const promised = [];
  // One queue row per customer: a duplicated entry (same id, case/space
  // variants) keeps only its largest outstanding figure, never double.
  const deduped = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const customer = safeGet(entry, 'customer');
    const outstanding = parsePlainAmount(safeGet(entry, 'outstanding'));
    if (!customer || typeof customer !== 'object' || outstanding === null || !(outstanding > 0)) continue;
    // Placeholder ids never merge two customers into one queue row;
    // canonical ids (case/Urdu-digit variants) are one customer.
    const key = isPlaceholderId(safeGet(customer, 'id')) ? null : canonicalId(safeGet(customer, 'id'));
    if (key !== null && deduped.has(key) && deduped.get(key).outstanding >= outstanding) continue;
    if (key !== null) deduped.set(key, { customer, outstanding });
    else deduped.set(Symbol(), { customer, outstanding });
  }
  for (const { customer, outstanding } of deduped.values()) {
    const tier = getWaadaTier(customer, outstanding, todayStr);
    if (!tier) continue;
    const item = {
      customer,
      outstanding,
      tier,
      promiseDate: cleanDateStr(safeGet(customer, 'promiseDate')) || null,
      promiseAmount: (() => { const a = parsePlainAmount(safeGet(customer, 'promiseAmount')); return a !== null && a > 0 ? a : null; })(),
      promiseNote: cleanNote(safeGet(customer, 'promiseNote'))
    };
    if (tier === WAADA_TIERS.BROKEN) {
      item.overdueDays = waadaOverdueDays(safeGet(customer, 'promiseDate'), todayStr);
      item.ageBand = waadaAgeBand(safeGet(customer, 'promiseDate'), todayStr);
      broken.push(item);
    }
    else if (tier === WAADA_TIERS.PROMISED) promised.push(item);
    else active.push(item);
  }
  const byId = (a, b) => canonicalId(safeGet(a.customer, 'id')).localeCompare(canonicalId(safeGet(b.customer, 'id')), undefined, { numeric: true });
  broken.sort((a, b) =>
    String(a.promiseDate).localeCompare(String(b.promiseDate)) || b.outstanding - a.outstanding || byId(a, b));
  active.sort((a, b) => b.outstanding - a.outstanding || byId(a, b));
  promised.sort((a, b) =>
    String(a.promiseDate).localeCompare(String(b.promiseDate)) || b.outstanding - a.outstanding || byId(a, b));
  const brokenByAgeBand = {};
  for (const band of WAADA_AGE_BANDS) brokenByAgeBand[band.id] = [];
  for (const item of broken) {
    if (item.ageBand && brokenByAgeBand[item.ageBand]) brokenByAgeBand[item.ageBand].push(item);
  }
  const brokenAgeBandCounts = {};
  for (const band of WAADA_AGE_BANDS) brokenAgeBandCounts[band.id] = brokenByAgeBand[band.id].length;
  return { broken, active, promised, brokenByAgeBand, brokenAgeBandCounts };
}

/**
 * Plan O: the broken-promise follow-up list grouped by age band.
 * Returns [{ id, label, count, totalOutstanding, items }] in band
 * order — the same items tierWaadaQueue puts in `broken`, grouped so a
 * collector works the oldest band first. Bands with no items are kept
 * (count 0) so the UI can show every band, not just the populated ones.
 */
export function groupBrokenWaadaByAgeBand(entries, todayStr = getWaadaTodayString()) {
  const { broken, brokenByAgeBand } = tierWaadaQueue(entries, todayStr);
  void broken;
  return WAADA_AGE_BANDS.map((band) => {
    const items = brokenByAgeBand[band.id];
    return {
      id: band.id,
      label: band.label,
      count: items.length,
      totalOutstanding: Math.round(items.reduce((sum, item) => sum + item.outstanding, 0) * 100) / 100,
      items
    };
  });
}

/**
 * Auto-clear rule (spec): recording a FULL payment of the customer's pending
 * balance clears the promise. Pure helper — the caller supplies the
 * post-payment outstanding balance.
 * Returns { customer, cleared } (customer is a new object when cleared).
 */
export function clearWaadaOnFullPayment(customer, outstanding) {
  if (!customer || typeof customer !== 'object') return { customer, cleared: false };
  const hasPromise = isValidWaadaDate(safeGet(customer, 'promiseDate'));
  // An unknown balance (NaN/boolean/hex/garbage) never auto-clears a
  // live promise — only a plain figure at or below zero does.
  const due = parsePlainAmount(outstanding);
  if (!hasPromise || due === null || due > 0) return { customer, cleared: false };
  return { customer: clearCustomerWaada(customer), cleared: true };
}

// ============================================================================
// WAADA RELIABILITY SCORE (SISP-98)
// ============================================================================

/**
 * SISP-98: Waada reliability score — how many of a customer's promises were
 * KEPT vs BROKEN, derived PURELY from recorded data. There are deliberately
 * NO stored counters: the score is a pure function of the ledger, so
 * re-renders, reloads and backup restores recompute the identical numbers
 * and can never double-count a resolution.
 *
 *   kept   — a non-voided payment carries a SISP-34 `clearedWaada` stamp
 *            (recording it fully settled the balance, so core.addPayment
 *            auto-cleared the promise and stamped the payment with it) and
 *            the payment's own date is on or before the stamped promise
 *            date: the customer paid on/before the promised date.
 *   broken — the mirror image: a stamped payment dated AFTER the stamped
 *            promise date (the promise expired unpaid, then was paid
 *            late), PLUS the customer's currently-live promise when its
 *            tier is 'broken' right now (expired, still unpaid) — judged
 *            by the same getWaadaTier definition the queues use, never a
 *            second broken-promise definition.
 *
 * Void interplay (SISP-34): voided payments are skipped everywhere in this
 * app, so a voided clearing payment's stamp counts for nothing — and the
 * void itself restores the stamped promise onto the customer, where the
 * live-tier term picks it up again while it is expired and unpaid. A void
 * therefore unwinds the score exactly, with no bookkeeping of its own.
 *
 * Honest limits (nothing is invented): a promise enters the score only
 * when it resolves ON THE RECORD. Kept/late-paid resolutions need the
 * SISP-34 stamp, so promises cleared by payments recorded before that
 * stamp existed leave no trace and are not reconstructed. Snoozing a
 * promise replaces its date (setCustomerWaada), so a re-promised promise
 * is judged at its new date — exactly how the queues judge it — and a
 * promise the owner clears by hand without payment leaves no trace
 * either.
 *
 * outstanding is the customer's total unpaid balance (PKR) from the same
 * allocation engine the tiers use. Returns { kept, broken, total }.
 */
export function computeWaadaScore(customer, outstanding, todayStr = getWaadaTodayString()) {
  const score = { kept: 0, broken: 0, total: 0 };
  if (!customer || typeof customer !== 'object') return score;
  const seenPayments = new Set();
  for (const bill of Array.isArray(safeGet(customer, 'bills')) ? customer.bills : []) {
    for (const payment of Array.isArray(safeGet(bill, 'payments')) ? bill.payments : []) {
      if (!payment || typeof payment !== 'object') continue;
      if (isGoneRecord(payment)) continue;
      // A duplicated payment row (canonical id) resolves a promise
      // once; placeholder ids each resolve their own promise.
      const paymentKey = isPlaceholderId(safeGet(payment, 'id')) ? null : canonicalId(safeGet(payment, 'id'));
      if (paymentKey !== null) {
        if (seenPayments.has(paymentKey)) continue;
        seenPayments.add(paymentKey);
      }
      const stamp = safeGet(payment, 'clearedWaada');
      if (!stamp || typeof stamp !== 'object') continue;
      const promised = cleanDateStr(safeGet(stamp, 'promiseDate'));
      const paidOn = cleanDateStr(safeGet(payment, 'date'));
      if (!isValidWaadaDate(promised) || !isValidWaadaDate(paidOn)) continue;
      if (paidOn <= promised) score.kept += 1;
      else score.broken += 1;
    }
  }
  if (getWaadaTier(customer, outstanding, todayStr) === WAADA_TIERS.BROKEN) score.broken += 1;
  score.total = score.kept + score.broken;
  return score;
}

// ============================================================================
// CHIP DIALOG CONTROLLER (DOM; returns null outside a browser)
// ============================================================================

/**
 * Wires the small Waada chip dialog (markup lives in index.html).
 * options: getCustomer(id) -> live customer object (or null),
 *          getToday() -> YYYY-MM-DD (defaults to PKT today),
 *          onApply(updatedCustomer) -> host persists + refreshes views,
 *          onToast(msg) -> optional toast.
 * Returns { open(customerId), close() } or null when no document exists.
 * The dialog never touches storage itself — the host owns persistence.
 */
export function setupWaadaChipDialog({ getCustomer, getToday, onApply, onToast, pastDateMessage } = {}) {
  if (typeof document === 'undefined') return null;
  const dialog = document.getElementById('waadaChipDialog');
  if (!dialog) return null;
  const customerLabel = document.getElementById('waadaChipCustomerLabel');
  const currentLine = document.getElementById('waadaChipCurrent');
  const customInput = document.getElementById('waadaChipCustomDate');
  const setCustomBtn = document.getElementById('waadaChipSetCustomBtn');
  const clearBtn = document.getElementById('waadaChipClearBtn');
  const closeBtn = document.getElementById('waadaChipCloseBtn');

  let currentCustomerId = null;
  const todayStr = () => (typeof getToday === 'function' ? getToday() : getWaadaTodayString());

  const close = () => {
    if (dialog.close) dialog.close();
    else dialog.hidden = true;
    currentCustomerId = null;
  };

  const renderCurrent = (customer) => {
    if (customerLabel) {
      customerLabel.textContent = customer
        ? `${customer.name || 'Subscriber'}${customer.customerNumber != null ? ` (#${customer.customerNumber})` : ''}`
        : 'No customer selected';
    }
    if (currentLine) {
      if (!customer) {
        currentLine.textContent = '';
      } else if (customer.promiseDate) {
        const pd = String(customer.promiseDate).trim();
        const badge = isValidWaadaDate(pd) && pd < todayStr() ? ' — Waada Expired' : ' — Waada set';
        currentLine.textContent = `Current: ${customer.promiseDate}${parsePlainAmount(customer.promiseAmount) > 0 ? ` · PKR ${parsePlainAmount(customer.promiseAmount).toLocaleString('en-PK')}` : ''}${customer.promiseNote ? ` · ${customer.promiseNote}` : ''}${badge}`;
      } else {
        currentLine.textContent = 'Current: no promise set.';
      }
    }
    if (customInput) {
      customInput.value = '';
      // Plan 608: the picker offers no past date (min = PKT today, fresh
      // on every open); a typed past date is still refused at save.
      customInput.min = todayStr();
    }
  };

  const apply = (updated, message) => {
    if (typeof onApply === 'function') onApply(updated);
    if (message && typeof onToast === 'function') onToast(message);
    const customer = typeof getCustomer === 'function' ? getCustomer(currentCustomerId) : null;
    if (customer) renderCurrent(customer);
    else close();
  };

  const applyChip = (chip) => {
    const customer = typeof getCustomer === 'function' ? getCustomer(currentCustomerId) : null;
    if (!customer) {
      if (typeof onToast === 'function') onToast('Customer not found.');
      return;
    }
    const date = computeWaadaChipDate(chip, todayStr(), customInput ? customInput.value : null);
    if (!date) {
      if (typeof onToast === 'function') onToast('Pick a valid date first.');
      return;
    }
    if (isWaadaDateInPast(date, todayStr())) {
      // Plan 608: a typed past date is refused with the keyed message —
      // a Waada must never start its life already overdue. Chips can
      // never be past (computeWaadaChipDate rolls forward), so this
      // fires only for a typed custom date.
      if (typeof onToast === 'function') onToast(pastDateMessage || 'Promise date cannot be in the past — pick today or a future date.');
      return;
    }
    try {
      // Sharafat 69: a stored non-positive amount (legacy Rs 0) is
      // re-stamped as amount-less — a date-only change must never
      // throw, and the stored 0 heals instead of staying snoozed.
      const storedAmount = customer.promiseAmount ?? null;
      const amountToKeep = storedAmount !== null && storedAmount !== '' && Number.isFinite(Number(storedAmount)) && Number(storedAmount) <= 0
        ? null
        : storedAmount;
      const updated = setCustomerWaada(customer, {
        promiseDate: date,
        promiseAmount: amountToKeep,
        promiseNote: customer.promiseNote ?? ''
      });
      apply(updated, `Waada set: ${date}.`);
    } catch (err) {
      if (typeof onToast === 'function') onToast(err?.message || 'Could not set promise.');
    }
  };

  dialog.querySelectorAll('[data-waada-chip]').forEach(btn => {
    btn.addEventListener('click', () => applyChip(btn.getAttribute('data-waada-chip')));
  });
  if (setCustomBtn) setCustomBtn.addEventListener('click', () => applyChip('custom'));
  if (clearBtn) clearBtn.addEventListener('click', () => {
    const customer = typeof getCustomer === 'function' ? getCustomer(currentCustomerId) : null;
    if (!customer) return;
    apply(clearCustomerWaada(customer), 'Waada promise cleared.');
  });
  if (closeBtn) closeBtn.addEventListener('click', close);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });

  return {
    open(customerId) {
      currentCustomerId = customerId;
      const customer = typeof getCustomer === 'function' ? getCustomer(customerId) : null;
      renderCurrent(customer);
      if (dialog.showModal) dialog.showModal();
      else dialog.hidden = false;
    },
    close
  };
}
