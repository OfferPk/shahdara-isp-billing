// The due date and the day count are the app's own rules, reused
// from the dues-aging module — never re-derived here.
import { parseBillDueDate, calculateDaysOverdue } from './dashboard-dues-aging.js';

/**
 * Plan 452 — Search customers by status.
 *
 * The operator often needs all the customers in one state — everyone
 * overdue, everyone paid up, everyone suspended, everyone new — but
 * the fast customer search sheet only filtered by the current month's
 * billing chips (Pending / Partial / Paid), so each list had to be
 * built by eye. This module is the missing piece: one status filter
 * with five states that lists every customer in the chosen state with
 * name, mohalla, and dues.
 *
 * The five states, all read from the app's own existing rules — no
 * status is invented here and no status rule is changed:
 *
 * - paid up: nothing owed. The customer owes nothing on any open bill
 *   balance — the same dues figure the search card itself shows (the
 *   allocation engine's balanceDueCents summed over bills). A manual
 *   baqaya is a separate record the sheet does not display, so it is
 *   not part of this figure; the card and the filter agree exactly.
 * - due: owes money, but no bill is past its due date yet.
 * - overdue: at least one bill still owes money past its due date.
 *   The due date is the app's own rule (the dues-aging module):
 *   the bill's explicit dueDate, else the 5th of the bill month, and
 *   a bill is overdue only once that calendar day has passed in
 *   Pakistan time. A bill due today is due, not overdue.
 * - suspended: the customer holds an OPEN suspension record (Plan 83)
 *   — a closed suspension does not count. The
 *   open suspension ids are caller-supplied, exactly like Plan 449's
 *   caller-supplied billing links: this module reads no storage and
 *   never opens, closes, or changes any suspension.
 * - new: the customer was added in the current month (the record's
 *   addedOn date falls in the reference month) — the same "new
 *   customers this month" meaning the programme uses elsewhere.
 *   A record with no addedOn is never new.
 *
 * The states are not all mutually exclusive, and the filter does not
 * pretend they are: paid up / due / overdue are one dues state each
 * (overdue wins over due when a customer owes both a past-due bill
 * and a not-yet-due one), while suspended and new are independent —
 * a suspended customer who also owes past-due money appears under
 * both "suspended" and "overdue", and a new customer who already owes
 * appears under both "new" and "due". Choosing one state lists
 * exactly the customers in that state and no others; clearing the
 * filter ("all") returns the full list. The filter never changes any
 * customer, bill, payment, or suspension record.
 */

// Plan 452: the five states, in the order the sheet shows them.
export const CUSTOMER_STATUS_FILTERS = Object.freeze([
  'paid-up',
  'due',
  'overdue',
  'suspended',
  'new',
]);

/** Unknown, blank, or missing values fall back to the full list. */
const INVISIBLE_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufe00-\ufe0f\u0640\u00ad\u061c]/g;
const stripInvisible = (value) => String(value ?? '').replace(INVISIBLE_RE, '');

export function normalizeCustomerStatusFilter(value) {
  const id = stripInvisible(value).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/[.!]+$/, '').replace(/[\s_]+/g, '-');
  const alias = {
    'paidup': 'paid-up', 'over-due': 'overdue',
    'معطل': 'suspended', 'نیا': 'new', 'ادا-شدہ': 'paid-up', 'بقایا': 'due',
  }[id] ?? id;
  return CUSTOMER_STATUS_FILTERS.includes(alias) ? alias : 'all';
}

const asciiDigits = (value) => String(value ?? '').normalize('NFKC')
  .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
// One bill month however it was typed: Urdu digits and stray spaces
// fold to the canonical 'YYYY-MM' the allocation engine is keyed by.
const canonicalMonth = (value) => {
  const text = asciiDigits(stripInvisible(value)).trim();
  // Dot months and month names ('2026.11', 'Nov 2026') are the
  // same bill month; an unknown month name is no bill.
  const names = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const named = /^([a-z]{3,})\.?[\s-]+(\d{4})$/i.exec(text)
    || /^(\d{4})[\s-]+([a-z]{3,})\.?$/i.exec(text);
  if (named) {
    const namePart = /^\d/.test(named[1]) ? named[2] : named[1];
    const yearPart = /^\d/.test(named[1]) ? named[1] : named[2];
    const monthNumber = names[namePart.slice(0, 3).toLocaleLowerCase()];
    const namedYear = Number(yearPart);
    if (!monthNumber || namedYear < 1900 || namedYear > 2100) return '';
    return `${yearPart}-${String(monthNumber).padStart(2, '0')}`;
  }
  const match = /^(\d{4})[-/.](\d{1,2})$/.exec(text) || /^(\d{4})(\d{2})$/.exec(text);
  const year = match ? Number(match[1]) : 0;
  if (!match || year < 1900 || year > 2100) return '';
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return '';
  return `${match[1]}-${String(monthNumber).padStart(2, '0')}`;
};
const PLACEHOLDER_TEXT = new Set(['', 'undefined', 'null', 'n/a', 'na', 'none', 'unknown', '-', '--', '{id}', '__proto__', 'tbd', 'nil', 'notset', 'not set', 'notrecorded', 'not recorded', 'نامعلوم']);
const placeholderBase = (value) => PLACEHOLDER_TEXT.has(
  stripInvisible(value).normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ')
    .replace(/\s*\/\s*/g, '/').replace(/[.!]+$/, ''));
// A compound of placeholders ('N/A - unknown', 'unknown / tbd') is
// still no name, no id and no place; a real compound ('Ahmad - Raza')
// is kept whole.
const isPlaceholderText = (value) => {
  if (placeholderBase(value)) return true;
  const text = stripInvisible(value).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/n\/a/g, 'na');
  const parts = text.split(/\s*[-\u2013\u2014]\s*|\s*\/\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => placeholderBase(part));
};
const safeGet = (record, key) => { try { return record?.[key]; } catch { return undefined; } };
// Cents are whole and exact: a fractional or unsafe-integer
// balance is damaged data, never dues. A merely huge safe balance
// still counts — callers cap their totals (dues-band contract).
const saneBalanceCents = (value) => (Number.isSafeInteger(value) ? value : null);
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const safeSummary = (allocations, id, month) => {
  try { return allocations?.forMonth?.(id, month) ?? null; } catch { return null; }
};
const canonicalCustomerId = (raw) => {
  if ((typeof raw !== 'string' && !(typeof raw === 'number' && Number.isFinite(raw)))
    || isPlaceholderText(raw)) return '';
  const text = asciiDigits(stripInvisible(raw)).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/^#+\s*/, '');
  // '#0102', '0102' and 102 are one customer. Zero is no usable
  // id, so zero-id records are never merged or suspended.
  if (/^0+$/.test(text)) return '';
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, '') : text;
};

/** The label the sheet shows for one state. */
export function customerStatusFilterLabel(filter) {
  switch (normalizeCustomerStatusFilter(filter)) {
    case 'paid-up': return 'Paid up';
    case 'due': return 'Due';
    case 'overdue': return 'Overdue';
    case 'suspended': return 'Suspended';
    case 'new': return 'New';
    default: return 'All';
  }
}

/**
 * The dues figure the search card shows for one customer: the sum of
 * the allocation engine's positive balanceDueCents over the
 * customer's bills. A null balance (an unpriced bill) contributes
 * nothing, exactly as the sheet computes it today.
 */
export function customerStatusDuesCents(customer, allocations) {
  if (!isRecord(customer)) return 0;
  const rawBills = safeGet(customer, 'bills');
  const bills = Array.isArray(rawBills) ? rawBills : [];
  let total = 0;
  const seenMonths = new Set();
  for (const bill of bills) {
    if (!bill) continue;
    const billMonth = canonicalMonth(safeGet(bill, 'month'));
    if (!billMonth || seenMonths.has(billMonth)) continue;
    seenMonths.add(billMonth);
    const summary = safeSummary(allocations, safeGet(customer, 'id'), billMonth);
    const balance = saneBalanceCents(safeGet(summary, 'balanceDueCents'));
    if (balance !== null && balance > 0) total = Math.min(Number.MAX_SAFE_INTEGER, total + balance);
  }
  return total;
}

/**
 * Does the customer still owe money on a bill past its due date?
 * The due date and the day count are the app's own rules, reused
 * from the dues-aging module — never re-derived here.
 */
export function customerHasOverdueBill(customer, allocations, referenceDate) {
  if (!isRecord(customer)) return false;
  const rawBills = safeGet(customer, 'bills');
  const bills = Array.isArray(rawBills) ? rawBills : [];
  // No month dedupe here (unlike the money sum): duplicate rows for
  // one month can carry different due dates, and the earliest due
  // date is the one that makes the bill overdue.
  // Urdu-digit months, due dates and reference dates fold to ASCII
  // before the app's own due-date rule sees them.
  const reference = typeof referenceDate === 'string'
    ? asciiDigits(stripInvisible(referenceDate)).trim() : referenceDate;
  for (const bill of bills) {
    if (!bill) continue;
    const billMonth = canonicalMonth(safeGet(bill, 'month'));
    if (!billMonth) continue;
    const summary = safeSummary(allocations, safeGet(customer, 'id'), billMonth);
    const balance = saneBalanceCents(safeGet(summary, 'balanceDueCents'));
    if (balance === null || balance <= 0) continue;
    const rawDueDate = safeGet(bill, 'dueDate');
    const foldedBill = {
      month: billMonth,
      dueDate: typeof rawDueDate === 'string'
        ? asciiDigits(stripInvisible(rawDueDate)).trim() : rawDueDate,
    };
    if (calculateDaysOverdue(parseBillDueDate(foldedBill), reference) > 0) return true;
  }
  return false;
}

/**
 * Does the customer hold an open suspension? The caller supplies the
 * ids of customers with an open suspension record (Plan 83); a list,
 * a Set, or anything else is accepted, and anything unusable means
 * nobody is suspended. Closed suspensions never reach this module.
 */
export function customerIsSuspended(customer, suspendedCustomerIds) {
  if (!isRecord(customer)) return false;
  const wanted = canonicalCustomerId(safeGet(customer, 'id'));
  if (!wanted) return false;
  try {
    if (Array.isArray(suspendedCustomerIds)) {
      return suspendedCustomerIds.some((id) => canonicalCustomerId(id) === wanted);
    }
    if (suspendedCustomerIds instanceof Set) {
      return [...suspendedCustomerIds].some((id) => canonicalCustomerId(id) === wanted);
    }
  } catch { return false; }
  return false;
}

/**
 * Was the customer added in the current month? The record's addedOn
 * date (set when the customer is added) falls in the reference month
 * given as 'YYYY-MM'. A record with no usable addedOn is never new.
 */
export function customerIsNew(customer, currentMonth) {
  if (!isRecord(customer)) return false;
  const month = canonicalMonth(currentMonth);
  if (!month) return false;
  // Dot dates and month names ('2026.12.01', '01 Dec 2026') are
  // the same added day; an impossible day is still refused below.
  const monthNames = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const addedOn = asciiDigits(stripInvisible(safeGet(customer, 'addedOn'))).trim()
    .replace(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})/, '$1-$2-$3')
    .replace(/^(\d{1,2})\s+([a-z]{3,})\.?\s+(\d{4})$/i,
      (whole, day, name, year) => (monthNames[name.slice(0, 3).toLocaleLowerCase()]
        ? `${year}-${monthNames[name.slice(0, 3).toLocaleLowerCase()]}-${day}` : whole))
    .replace(/^([a-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/i,
      (whole, name, day, year) => (monthNames[name.slice(0, 3).toLocaleLowerCase()]
        ? `${year}-${monthNames[name.slice(0, 3).toLocaleLowerCase()]}-${day}` : whole));
  const match = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/
    .exec(addedOn);
  if (!match || Number(match[1]) < 1900 || Number(match[1]) > 2100) return false;
  if (match[4] !== undefined
    && (Number(match[4]) > 23 || Number(match[5]) > 59
      || (match[6] !== undefined && Number(match[6]) > 59))) return false;
  if (match[3] !== undefined) {
    const year = Number(match[1]);
    const monthNumber = Number(match[2]);
    const day = Number(match[3]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthNumber - 1];
    if (monthNumber < 1 || monthNumber > 12 || day < 1 || day > daysInMonth) return false;
  }
  if (match[7]) {
    // A timestamp with a zone is an instant: its month is the
    // Pakistan calendar month, not the typed UTC month
    // (2026-11-30T20:00Z is already 1 Dec in Karachi).
    const pad = (part) => String(part ?? '00').padStart(2, '0');
    const zone = match[7] === 'Z' ? 'Z'
      : match[7].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
    // Date.parse of the typed instant only — no clock is read.
    const instant = Date.parse(`${match[1]}-${pad(match[2])}-${pad(match[3] ?? '01')}T${pad(match[4])}:${pad(match[5])}:${pad(match[6])}${zone}`);
    if (Number.isNaN(instant)) return false;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit',
    }).formatToParts(instant);
    const year = parts.find((part) => part.type === 'year')?.value;
    const monthPart = parts.find((part) => part.type === 'month')?.value;
    return `${year}-${monthPart}` === month;
  }
  return `${match[1]}-${match[2].padStart(2, '0')}` === month;
}

/**
 * Does one customer belong to the chosen state? The context carries
 * what the sheet already computes: the allocation engine, the open
 * suspension ids, and the current month — never a clock or storage.
 * An unknown filter is the full list.
 */
export function customerStatusFilterMatches(customer, filter, context = {}) {
  const wanted = normalizeCustomerStatusFilter(filter);
  if (wanted === 'all') return true;
  if (!isRecord(customer)) return false;
  const allocations = safeGet(context, 'allocations') ?? null;
  const referenceDate = safeGet(context, 'referenceDate');
  if (wanted === 'suspended') return customerIsSuspended(customer, safeGet(context, 'suspendedCustomerIds'));
  if (wanted === 'new') return customerIsNew(customer, safeGet(context, 'currentMonth'));
  if (wanted === 'overdue') return customerHasOverdueBill(customer, allocations, referenceDate);
  const duesCents = customerStatusDuesCents(customer, allocations);
  if (wanted === 'paid-up') return duesCents === 0;
  // 'due': owes money, but no bill is past its due date — an overdue
  // bill puts the customer under 'overdue' instead.
  return duesCents > 0 && !customerHasOverdueBill(customer, allocations, referenceDate);
}

/** The customers in the chosen state, in list order; a non-list is empty. */
export function filterCustomersByStatus(customers, filter, context = {}) {
  const list = Array.isArray(customers) ? customers : [];
  const wanted = normalizeCustomerStatusFilter(filter);
  const matched = wanted === 'all'
    ? list.filter(isRecord)
    : list.filter((customer) => customerStatusFilterMatches(customer, wanted, context));
  // One row per customer id; records with no usable id are kept.
  const seen = new Set();
  return matched.filter((customer) => {
    const id = canonicalCustomerId(safeGet(customer, 'id'));
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
