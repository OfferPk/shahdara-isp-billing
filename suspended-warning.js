// Transaction warning when the customer is suspended (Plan 388): a
// suspended customer pays at the counter and the operator takes the
// money without realising the service is suspended, so the customer
// leaves still disconnected and angry. On the transaction entry form
// the warning says, in plain words, that the service is suspended —
// the payment is recorded, and reconnection needs its own step — so
// the operator can tell a returning customer at the moment of
// payment, before they walk home expecting the net to work.
//
// The warning only reads. It warns and blocks nothing, takes the
// payment normally, and never changes any suspension, reconnection,
// bill, or payment record by itself: the caller supplies the
// suspension records (the same list the app itself loads) and the
// customer, and the warning is shown only while that customer holds
// an open suspension record — a closed record, another customer's
// record, or no record at all warns about nothing. The suspension
// record itself (Plan 83) is a different thing and is left
// untouched: this module never reads it, never writes it, and never
// reconnects anyone.
//
// The module never reads storage, the clock, the network, or the
// page. Inputs are never mutated. A suspension date is shown only
// when it is a strict real calendar date; anything else is dropped,
// never guessed.

const SUSPENDED_WARNING_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isSuspendedWarningLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

// Imported/pasted values fold to one reading: Urdu/Arabic-Indic/fullwidth
// digits, invisible bidi marks, and case/space variants of a status or id
// are the same value; a placeholder (dash, n/a, null) is no value at all.
function foldWarningText(value) {
  return String(value)
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
}

const WARNING_PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'none', 'undefined', 'not set']);

function warningIdKey(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'object') return '';
  const key = foldWarningText(value).trim().toLowerCase();
  return WARNING_PLACEHOLDERS.has(key) ? '' : key;
}

function warningFlagOn(value) {
  if (value === true) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', '1', 'deleted', 'archived'].includes(foldWarningText(value).trim().toLowerCase());
}

function normalizeWarningDate(value) {
  if (typeof value !== 'string') return '';
  const text = foldWarningText(value).trim();
  return isStrictSuspendedWarningDate(text) ? text : '';
}

function labelOr(labels, key, fallback) {
  const value = labels && typeof labels === 'object' ? labels[key] : undefined;
  if (typeof value !== 'string') return fallback;
  const clean = foldWarningText(value).replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
  return clean && !WARNING_PLACEHOLDERS.has(clean.toLowerCase()) ? clean : fallback;
}

/**
 * Strict YYYY-MM-DD validation against the real calendar (leap-aware).
 * A date that is not a real calendar date is never shown on the
 * warning, so a damaged record cannot print a made-up suspension day.
 */
export function isStrictSuspendedWarningDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldWarningText(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  let limit = SUSPENDED_WARNING_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isSuspendedWarningLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

/**
 * The customer's open suspension record, or null when there is none
 * to warn about: the records are not a list, the customer is not
 * given, the record is not an object, its status is not open, or its
 * customer is someone else. A closed suspension never warns — the
 * service is back — and a record for another customer never warns
 * this one. The first open record wins; the list is never mutated.
 * The status check is the app's own idiom: only 'open' counts.
 */
export function openSuspensionFor(records, customerId) {
  if (!Array.isArray(records)) return null;
  const wanted = warningIdKey(customerId);
  if (!wanted) return null;
  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
    if (warningFlagOn(record.deleted) || warningFlagOn(record.archived)) continue;
    const status = typeof record.status === 'string' ? foldWarningText(record.status).trim().toLowerCase() : '';
    if (status !== 'open') continue;
    if (warningIdKey(record.customerId) !== wanted) continue;
    return record;
  }
  return null;
}

/**
 * The warning in plain words for one open suspension record, or ''
 * when there is no record to warn about. The core sentence is always
 * the same — the service is suspended, the payment is recorded, and
 * reconnection needs its own step — with the suspension day added
 * only when it is a strict real calendar date. Labels may supply the
 * two halves in another language; the date is never relabelled.
 */
export function suspendedWarningLineText(record, labels = {}) {
  if (!record || typeof record !== 'object') return '';
  const suspended = labelOr(labels, 'suspended', 'Service suspended');
  const reconnection = labelOr(labels, 'reconnection', 'payment recorded, reconnection needs its own step');
  const shown = normalizeWarningDate(record.date);
  const date = shown ? ` since ${shown}` : '';
  return `${suspended}${date} — ${reconnection}`;
}

/**
 * The warning as escaped markup for the entry form, or '' when there
 * is no open suspension to warn about. The caller escapes nothing:
 * a suspension date or label carrying markup is printed as text.
 */
export function suspendedWarningMarkup(record, labels = {}) {
  const line = suspendedWarningLineText(record, labels);
  return line === '' ? '' : escapeHtml(line);
}
