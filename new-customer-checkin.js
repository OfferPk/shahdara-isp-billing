// Plan 177 (Plan 101-202) — New-customer check-in list after onboarding.
//
// A new customer is installed and then left alone, so early confusion
// about the package, the bill, or the equipment surfaces only as a
// complaint or a disconnection. This module adds only the timed
// check-in list and its short check-in draft; the onboarding
// checklist itself (onboarding-checklist.js) is neither read nor
// written, and no bill, payment, package, or onboarding record is
// ever changed here.
//
// Scope fence, stated plainly:
//   - This is a list ONLY. It never changes a bill, a payment, a
//     package, or an onboarding record, and it never sends anything
//     automatically — the operator works through the list with a
//     short check-in draft sent by hand.
//   - It is import-free (like promise-tracker.js): the caller supplies
//     every record and every date, and the module never reads
//     storage, the clock, or the network, and never mutates an input.
//   - The first-month window is one calendar month after the
//     connection date: a customer connected on 2026-11-04 is in the
//     list from 2026-11-04 through 2026-12-03, and leaves the list on
//     2026-12-04. A customer with no recorded window is never
//     assumed to be inside it — only a strict connection date counts.
//   - Checking in updates ONLY the last-contact date. It never
//     changes the connection date, the mohalla, or anything else.
//   - Dates are strict YYYY-MM-DD calendar dates. A date that is not
//     real becomes null, never a guessed date.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  const raw = typeof value === 'string' ? value
    : (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/\uFF0D/g, '-');
}

function keyOf(value) { return foldDigits(text(value)).toLowerCase(); }
const PLACEHOLDERS = new Set(['unknown','test','testing','dummy','sample','example','n/a','na','none','null','tbd','placeholder','xxx','-','--','نامعلوم','ٹیسٹ']);
function isPlaceholder(value) { return PLACEHOLDERS.has(keyOf(value)); }


function isGone(record) {
  if (!record || typeof record !== 'object') return false;
  const flag = (v) => v === true || v === 1 || (typeof v === 'string' && v.trim().toLowerCase() === 'true');
  if (flag(record.deleted) || flag(record.archived) || flag(record.cancelled)
    || flag(record.canceled) || flag(record.void) || flag(record.optOut)
    || flag(record.optedOut) || flag(record.opt_out) || flag(record.voided) || flag(record.removed)) return true;
  const status = keyOf(record.status ?? record.state).replace(/[\s-]+/g, '_');
  return ['deleted', 'archived', 'cancelled', 'canceled', 'void', 'voided', 'removed', 'opt_out', 'opted_out'].includes(status);
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return DAYS_IN_MONTH[month - 1];
}

function parseStrictDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

function isStrictDate(value) {
  return parseStrictDate(value) !== null;
}

function compareDates(a, b) {
  const pa = parseStrictDate(a);
  const pb = parseStrictDate(b);
  if (!pa || !pb) return 0;
  if (pa.year !== pb.year) return pa.year < pb.year ? -1 : 1;
  if (pa.month !== pb.month) return pa.month < pb.month ? -1 : 1;
  if (pa.day !== pb.day) return pa.day < pb.day ? -1 : 1;
  return 0;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

// One calendar month after the given date, with the day clamped to
// the target month (31 January -> 28 February, or 29 in a leap year).
export function windowEndDate(connectionDate) {
  const parsed = parseStrictDate(connectionDate);
  if (!parsed) return null;
  let year = parsed.year;
  let month = parsed.month + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  const day = Math.min(parsed.day, daysInMonth(year, month));
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function normalizeNewCustomerCheckin(record) {
  if (!record || typeof record !== 'object' || isGone(record)) return null;
  const id = text(record.id);
  const customerId = text(record.customerId);
  const connectionDate = foldDigits(text(record.connectionDate));
  const mohalla = text(record.mohalla);
  if (!id || !customerId || !mohalla) return null;
  if (isPlaceholder(id) || isPlaceholder(customerId) || isPlaceholder(mohalla)) return null;
  if (!isStrictDate(connectionDate)) return null;
  const lastContactDate = foldDigits(text(record.lastContactDate));
  if (lastContactDate && !isStrictDate(lastContactDate)) return null;
  if (lastContactDate && compareDates(lastContactDate, connectionDate) < 0) return null;
  return {
    id,
    customerId,
    connectionDate,
    mohalla,
    lastContactDate,
  };
}

export function normalizeNewCustomerCheckinList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenCustomers = new Set();
  for (const record of list) {
    const item = normalizeNewCustomerCheckin(record);
    if (!item) continue;
    const idKey = keyOf(item.id);
    const customerKey = keyOf(item.customerId);
    if (seenIds.has(idKey) || seenCustomers.has(customerKey)) continue;
    seenIds.add(idKey);
    seenCustomers.add(customerKey);
    out.push(item);
  }
  return out;
}

export function findNewCustomerCheckin(list, id) {
  const items = normalizeNewCustomerCheckinList(list);
  const wanted = keyOf(id);
  if (!wanted) return null;
  return items.find((item) => keyOf(item.id) === wanted) || null;
}

// A duplicate id is never rewritten: an identical re-save leaves the
// list unchanged, and a different record under the same id is
// refused. One record per customer (case-insensitive): a second
// record for the same customer is refused outright.
export function upsertNewCustomerCheckin(list, record) {
  const items = normalizeNewCustomerCheckinList(list);
  const item = normalizeNewCustomerCheckin(record);
  if (!item) return items;
  if (items.some((entry) => keyOf(entry.id) === keyOf(item.id))) return items;
  if (items.some((entry) => keyOf(entry.customerId) === keyOf(item.customerId))) return items;
  return [...items, item];
}

export function removeNewCustomerCheckin(list, id) {
  const items = normalizeNewCustomerCheckinList(list);
  const wanted = keyOf(id);
  return wanted ? items.filter((item) => keyOf(item.id) !== wanted) : items;
}

// Checking in updates ONLY the last-contact date. A bad date leaves
// the record unchanged; nothing else on the record ever moves.
export function markNewCustomerCheckedIn(list, id, contactDate) {
  const items = normalizeNewCustomerCheckinList(list);
  const wanted = keyOf(id);
  const date = foldDigits(text(contactDate));
  if (!wanted || !isStrictDate(date)) return items;
  return items.map((item) => {
    if (keyOf(item.id) !== wanted) return item;
    if (compareDates(date, item.connectionDate) < 0) return item;
    if (item.lastContactDate && compareDates(date, item.lastContactDate) < 0) return item;
    return { ...item, lastContactDate: date };
  });
}

// Inside the first-month window: connection date <= today < the date
// one calendar month after connection. A customer who leaves the
// window leaves the list; a future connection date is never inside.
export function isInFirstMonth(record, today) {
  const item = normalizeNewCustomerCheckin(record);
  if (!item) return false;
  if (!isStrictDate(today)) return false;
  const end = windowEndDate(item.connectionDate);
  if (!end) return false;
  return compareDates(item.connectionDate, today) <= 0 && compareDates(today, end) < 0;
}

// The timed list only: customers inside their first month, oldest
// connection first (those closest to leaving the window first), then
// customer A-Z.
export function newCustomerCheckinList(list, today) {
  const items = normalizeNewCustomerCheckinList(list);
  return items
    .filter((item) => isInFirstMonth(item, today))
    .sort((a, b) => {
      const byDate = compareDates(a.connectionDate, b.connectionDate);
      if (byDate !== 0) return byDate;
      return a.customerId.localeCompare(b.customerId, undefined, { numeric: true, sensitivity: 'base' });
    });
}

export function checkinsForCustomer(list, customerId) {
  const items = normalizeNewCustomerCheckinList(list);
  const wanted = keyOf(customerId);
  if (!wanted) return [];
  return items.filter((item) => keyOf(item.customerId) === wanted);
}

export function newCustomerCheckinCustomers(list) {
  const items = normalizeNewCustomerCheckinList(list);
  const seen = new Map();
  for (const item of items) {
    const key = keyOf(item.customerId);
    if (!seen.has(key)) seen.set(key, item.customerId);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

// Short plain-words check-in draft, sent by hand only. It promises no
// offer, discount, or credit — it only asks how the new connection is
// going and whether anything is confusing yet.
export function newCustomerCheckinDraftText(record) {
  const item = normalizeNewCustomerCheckin(record);
  if (!item) return '';
  return `Hello ${item.customerId}, just checking in on your new connection in ${item.mohalla} (connected ${item.connectionDate}). Is everything working as you expected — the package, the bill, and the equipment? If anything is confusing, tell us now while it is easy to fix.`;
}

export function newCustomerCheckinSummaryText(list, today) {
  const items = normalizeNewCustomerCheckinList(list);
  const inWindow = newCustomerCheckinList(items, today);
  const checkedIn = inWindow.filter((item) => item.lastContactDate !== '' && (!isStrictDate(today) || compareDates(item.lastContactDate, today) <= 0)).length;
  return `${inWindow.length} new customer(s) in their first month${isStrictDate(today) ? ` (as of ${foldDigits(text(today))})` : ''}, ${checkedIn} already checked in.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function newCustomerCheckinHtml(record) {
  const item = normalizeNewCustomerCheckin(record);
  if (!item) return '';
  const contact = item.lastContactDate ? `Last contact: ${escapeHtml(item.lastContactDate)}` : 'Not checked in yet';
  return `<p><strong>${escapeHtml(item.customerId)}</strong> — ${escapeHtml(item.mohalla)} — connected ${escapeHtml(item.connectionDate)} — ${contact}</p>`;
}

export function newCustomerCheckinAllHtml(list) {
  const items = normalizeNewCustomerCheckinList(list);
  if (!items.length) return '<p>No new-customer check-in records.</p>';
  return items.map((item) => newCustomerCheckinHtml(item)).join('');
}

export function newCustomerCheckinCsv(list) {
  const items = normalizeNewCustomerCheckinList(list);
  const cell = (value) => {
    const raw = String(value);
    const safe = /^\s*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20\u2212]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = ['id,customerId,connectionDate,mohalla,lastContactDate'];
  for (const item of items) {
    rows.push([item.id, item.customerId, item.connectionDate, item.mohalla, item.lastContactDate].map(cell).join(','));
  }
  return rows.join('\n');
}

export function newCustomerCheckinFilename() {
  return 'new-customer-checkins.csv';
}
