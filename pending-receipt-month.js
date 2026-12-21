/**
 * Pending-action receipt month (receipt polish 6, part A).
 *
 * A receipt sent from the Pending Action Center must always carry its
 * month (month name + year). The month is derived from data the receipt
 * already has, in this order:
 *   1. the bill month (YYYY-MM) when it is a valid month;
 *   2. the payment date's month when the payment date is a valid
 *      calendar date;
 *   3. nothing — a receipt with no usable date never invents a month.
 *
 * The bill month is preferred because it is the month the payment is
 * for; the payment date is only the fallback when the bill month is
 * missing or invalid. The same derivation feeds both the WhatsApp
 * draft and the clipboard fallback, so the month is present whichever
 * path the share takes.
 *
 * Pure module: no imports, no storage, no clock, no network. Dates are
 * checked with integer arithmetic against a days-in-month table, so no
 * date object is ever constructed here.
 */


// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits fold to ASCII so a
// month/date typed or imported in Urdu digits still resolves, and
// every value this module hands back is canonical ASCII.
// Fullwidth digits name the same month as ASCII, and invisible
// bidi/zero-width marks pasted around a month name nothing.
const foldDigits = value => String(value ?? '')
  .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/[０-９]/g, d => String(d.charCodeAt(0) - 0xff10));
// Placeholder spellings name nothing recorded: a dash, N/A or null
// is empty, never a customer id, name or number on a share. Tatweel
// and bidi marks are display noise, never part of a method label;
// the recorded method string itself is never rewritten anywhere.
const PLACEHOLDERS = ['', '-', '--', '\u2013', '\u2014', 'n/a', 'na', 'null', 'undefined', 'none'];
const cleanText = value => {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
  return PLACEHOLDERS.includes(text.toLowerCase()) ? '' : text;
};
const cleanId = value =>
  (typeof value === 'string' ? cleanText(value)
    : typeof value === 'number' && Number.isFinite(value) ? value
    : '');
// A damaged record whose getter throws reads as missing fields,
// never as a crashed share.
const safeField = (record, key) => {
  try { return record == null ? undefined : record[key]; } catch { return undefined; }
};
function parseShareAmount(value) {
  // One figure, one rule: a sub-paisa or absurd amount is damaged
  // as a number exactly as it already was as text.
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 1e12) return null;
    return Math.abs(value * 100 - Math.round(value * 100)) < 1e-9 ? value : null;
  }
  if (typeof value !== 'string') return null;
  // 'Rs. 1,500' and the Arabic separators (١٬٥٠٠٫٥٠) name the
  // same figure as '1500.50'.
  const folded = foldDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\u066b/g, '.').replace(/\u066c/g, ',')
    .replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) && n <= 1e12 ? n : null;
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const isLeapYear = year => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** True only for a strict YYYY-MM month (01–12). */
export function isValidReceiptMonth(value) {
  const folded = foldDigits(value).trim();
  return MONTH_PATTERN.test(folded) && !folded.startsWith('0000-');
}

/**
 * Parses a strict YYYY-MM-DD calendar date (real day for the month,
 * leap years included). Returns { year, month, day } or null.
 */
function parseCalendarDate(value) {
  const match = DATE_PATTERN.exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

/**
 * Derives the send month (YYYY-MM) for a receipt-like record with
 * `month` (bill month) and `date` (payment date) fields. Bill month
 * first, payment date second, empty string when neither is usable.
 */
export function deriveReceiptSendMonth(input) {
  const record = input == null ? {} : input;
  const month = foldDigits(safeField(record, 'month')).trim();
  if (isValidReceiptMonth(month)) return month;
  const parsed = parseCalendarDate(safeField(record, 'date'));
  if (parsed) return `${parsed.year}-${String(parsed.month).padStart(2, '0')}`;
  return '';
}

/** '2026-11' -> 'November 2026'; anything invalid -> ''. */
export function formatReceiptMonthLong(month) {
  if (!isValidReceiptMonth(month)) return '';
  const folded = foldDigits(month).trim();
  const monthIndex = Number(folded.slice(5, 7)) - 1;
  return `${MONTH_NAMES[monthIndex]} ${folded.slice(0, 4)}`;
}

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

/** '2026-11' -> 'Nov 2026'; anything invalid -> ''. */
export function formatReceiptMonthShort(month) {
  if (!isValidReceiptMonth(month)) return '';
  const folded = foldDigits(month).trim();
  const monthIndex = Number(folded.slice(5, 7)) - 1;
  return `${MONTH_NAMES_SHORT[monthIndex]} ${folded.slice(0, 4)}`;
}

/** Display label ('November 2026') for a receipt-like record, or ''. */
export function pendingReceiptMonthLabel(input) {
  return formatReceiptMonthLong(deriveReceiptSendMonth(input));
}

/**
 * Short display label ('Nov 2026') for a receipt-like record, or ''.
 * Same bill-month-first derivation as pendingReceiptMonthLabel — the
 * compact Pending Actions card meta line needs the short form so the
 * whole 'amount • method • month • phone' line fits on one row.
 */
export function pendingReceiptShortMonthLabel(input) {
  return formatReceiptMonthShort(deriveReceiptSendMonth(input));
}

/**
 * Builds the complete receipt object a WhatsApp share needs from a
 * Pending Action Center queue item plus the customer it belongs to.
 * The month is derived automatically (see above); the customer id,
 * name and number are carried so the share resolves to a real draft
 * instead of falling back with a blank month. Only the named fields
 * are copied — anything else on the queue item is dropped — and the
 * inputs are never mutated.
 */
export function pendingReceiptForShare(queueReceipt, customer) {
  const receipt = queueReceipt == null ? {} : queueReceipt;
  const person = customer == null ? {} : customer;
  const parsedDate = parseCalendarDate(safeField(receipt, 'date'));
  const amount = parseShareAmount(safeField(receipt, 'amount'));
  const out = {
    id: cleanId(safeField(receipt, 'id') ?? safeField(receipt, 'paymentId')),
    customerId: cleanId(safeField(person, 'id') ?? safeField(receipt, 'customerId')),
    customerName: cleanText(safeField(person, 'name') ?? safeField(receipt, 'customerName')),
    customerNumber: cleanId(safeField(person, 'customerNumber') ?? safeField(receipt, 'customerNumber')) || null,
    amount: amount === null ? 0 : amount,
    method: cleanText(safeField(receipt, 'method')),
    date: parsedDate
      ? `${String(parsedDate.year).padStart(4, '0')}-${String(parsedDate.month).padStart(2, '0')}-${String(parsedDate.day).padStart(2, '0')}`
      : '',
    month: deriveReceiptSendMonth(receipt)
  };
  const billAmount = parseShareAmount(safeField(receipt, 'billAmount'));
  if (billAmount !== null) out.billAmount = billAmount;
  return out;
}
