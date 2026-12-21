// Plan 276 (Plan 203-350) — Customer-requested callback queue.
//
// Customers who ask for a call back were noted informally and
// forgotten. This module adds only the missing piece: one callback
// entry per customer request — the customer, the requested date and
// time, the reason in plain words, and the status pending, done, or
// missed.
//
// What this module is NOT, stated plainly:
//   - It is not the inbound enquiry log from Plan 76. That log
//     records enquiries of all kinds; it is neither read nor
//     rewritten here, and this module imports nothing. A callback
//     entry only queues a promised call back, nothing else.
//   - It never sends any message. Queueing a callback only records
//     the promise; nobody is called or messaged by this module.
//   - It never changes any customer, bill, or payment record.
//     This module holds no customer status, bill, or payment
//     field, so there is nothing here that could rewrite one.
//   - A callback entry is never edited, only its status moves:
//     pending to done, pending to missed, or missed back to
//     pending with a new requested time (rebooked). There is no
//     edit function. Marking done, marking missed, or rebooking
//     never rewrites the customer, the reason, or the entry id.
//   - Missed callbacks stay visible until they are done or
//     rebooked; nothing here clears a missed callback on its own.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

export const CALLBACK_QUEUE_STORE = 'shahdara_callback_queue_v1';
export const CALLBACK_QUEUE_FILENAME = 'callback-queue.csv';

const PLACEHOLDERS = new Set(['', 'n/a', 'na', 'n.a.', 'not set', 'not-set',
  'unknown', 'none', 'null', 'undefined', 'tbd', '-', '--']);
function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF]/g, '')
    .replace(/[\u200B-\u200D]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function foldWide(value) {
  return String(value ?? '')
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u00AD]/g, '');
}
function isPlaceholder(value) {
  const key = foldWide(cleanText(value)).toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  return PLACEHOLDERS.has(key) || /^[-\u2014\u2013?.\s]+$/.test(key);
}
function foldDigits(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    : value;
}
function idText(value) {
  if (typeof value === 'number' && (!Number.isInteger(value) || value <= 0)) return '';
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF\u200B-\u200D]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^-?\d+(\.\d+)?$/.test(cleaned) && (!Number.isInteger(Number(cleaned)) || Number(cleaned) <= 0)) return '';
  return isPlaceholder(cleaned) ? '' : cleaned;
}
function idKey(value) { return idText(value).toLowerCase(); }
function flagOn(value) {
  if (value === true || value === 1) return true;
  const key = cleanText(value).toLowerCase();
  return key === 'true' || key === 'yes' || key === '1';
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const STATUS_WORDS = {
  pending: 'pending',
  waiting: 'pending',
  open: 'pending',
  done: 'done',
  completed: 'done',
  finished: 'done',
  called: 'done',
  missed: 'missed',
  'no answer': 'missed',
  'no-answer': 'missed',
  unanswered: 'missed',
};

function text(value) {
  return cleanText(value);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validCallbackQueueDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

export function validCallbackQueueTime(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{2}):(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

const DEAD_STATUSES = new Set(['cancelled', 'canceled', 'archived', 'deleted', 'void', 'voided']);
function foldStatus(value) {
  const key = foldWide(text(value)).toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  if (!key) return 'pending';
  if (DEAD_STATUSES.has(key)) return null;
  return STATUS_WORDS[key] || 'pending';
}
function canonicalDate(value) { return foldDigits(text(value)).replace(/[/.]/g, '-'); }
function canonicalTime(value) {
  const t = foldDigits(text(value)).replace(/\./g, ':');
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(t);
  return m ? `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}` : t;
}

function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}
function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (flagOn(raw.deleted) || flagOn(raw.archived) || flagOn(raw.cancelled)) return null;
  const id = idText(raw.id);
  const customer = text(raw.customer);
  const requestedDate = canonicalDate(raw.requestedDate);
  const requestedTime = canonicalTime(raw.requestedTime);
  const reason = text(raw.reason);
  if (!id || !customer || isPlaceholder(customer) || !reason || isPlaceholder(reason)) return null;
  if (!validCallbackQueueDate(requestedDate)) return null;
  if (!validCallbackQueueTime(requestedTime)) return null;
  const status = foldStatus(raw.status);
  if (!status) return null;
  return { id, customer, requestedDate, requestedTime, reason, status };
}

export function normalizeCallbackQueueList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(entry.id.toLowerCase())) continue;
    seenIds.add(entry.id.toLowerCase());
    out.push(entry);
  }
  return out;
}

export function recordCallback(list, raw) {
  const clean = normalizeCallbackQueueList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => item.id.toLowerCase() === entry.id.toLowerCase())) return clean;
  return [...clean, entry];
}

export function removeCallback(list, id) {
  const clean = normalizeCallbackQueueList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((item) => item.id.toLowerCase() !== wanted);
}

export function findCallback(list, id) {
  const clean = normalizeCallbackQueueList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((item) => item.id.toLowerCase() === wanted) || null;
}

function setStatus(list, id, status) {
  const clean = normalizeCallbackQueueList(list);
  const wanted = idKey(id);
  if (!wanted) return Array.isArray(list) ? list : clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id.toLowerCase() !== wanted || item.status === status) return item;
    if (item.status === 'done') return item;
    changed = true;
    return { ...item, status };
  });
  return changed ? out : (Array.isArray(list) ? list : clean);
}

// Marking a callback done only moves its status; the customer, the
// requested time, and the reason are never rewritten.
export function markCallbackDone(list, id) {
  return setStatus(list, id, 'done');
}

// Marking a callback missed only moves its status; the entry stays
// visible until it is done or rebooked.
export function markCallbackMissed(list, id) {
  return setStatus(list, id, 'missed');
}

// Rebooking only moves a missed (or pending) callback to a new
// requested date and time and back to pending; the customer and the
// reason are never rewritten.
export function rebookCallback(list, id, requestedDate, requestedTime) {
  const clean = normalizeCallbackQueueList(list);
  const wanted = idKey(id);
  const date = canonicalDate(requestedDate);
  const time = canonicalTime(requestedTime);
  if (!wanted || !validCallbackQueueDate(date) || !validCallbackQueueTime(time)) return Array.isArray(list) ? list : clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id.toLowerCase() !== wanted || item.status === 'done') return item;
    changed = true;
    return { ...item, requestedDate: date, requestedTime: time, status: 'pending' };
  });
  return changed ? out : (Array.isArray(list) ? list : clean);
}

function compareEntries(a, b) {
  if (a.requestedDate !== b.requestedDate) return a.requestedDate < b.requestedDate ? -1 : 1;
  if (a.requestedTime !== b.requestedTime) return a.requestedTime < b.requestedTime ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function callbackQueueSorted(list) {
  return normalizeCallbackQueueList(list).sort(compareEntries);
}

// The queue itself: pending callbacks only, sorted by requested
// time, so the next call to make is always first.
export function pendingCallbackQueue(list) {
  return callbackQueueSorted(list).filter((item) => item.status === 'pending');
}

// Missed callbacks stay visible until done or rebooked.
export function missedCallbacks(list) {
  return callbackQueueSorted(list).filter((item) => item.status === 'missed');
}

// Pending callbacks whose requested time is already past, against a
// caller-supplied as-of date and time. This only lists them; it
// never changes any status by itself.
export function overdueCallbacks(list, asOfDate, asOfTime) {
  const date = canonicalDate(asOfDate);
  const time = canonicalTime(asOfTime);
  if (!validCallbackQueueDate(date) || !validCallbackQueueTime(time)) return [];
  return pendingCallbackQueue(list).filter((item) => {
    if (item.requestedDate < date) return true;
    if (item.requestedDate > date) return false;
    return item.requestedTime < time;
  });
}

export function callbacksForCustomer(list, customer) {
  const wanted = text(customer).toLowerCase();
  if (!wanted || isPlaceholder(wanted)) return [];
  return callbackQueueSorted(list).filter((item) => item.customer.toLowerCase() === wanted);
}

export function callbackQueueCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of callbackQueueSorted(list)) {
    const key = item.customer.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

export function callbackQueueSummaryText(list) {
  const clean = normalizeCallbackQueueList(list);
  if (!clean.length) return 'No callbacks queued.';
  const pending = clean.filter((item) => item.status === 'pending').length;
  const done = clean.filter((item) => item.status === 'done').length;
  const missed = clean.filter((item) => item.status === 'missed').length;
  return `${clean.length} callback${clean.length === 1 ? '' : 's'} queued, ${pending} pending, ${done} done, ${missed} missed.`;
}

export function callbackQueueText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No callback queued.';
  return `Call ${clean.customer} on ${clean.requestedDate} at ${clean.requestedTime} (${clean.status}): ${clean.reason.replace(/\.+$/, '')}.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function callbackQueueHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No callback queued.</p>';
  return `<p>${escapeHtml(callbackQueueText(entry))}</p>`;
}

export function callbackQueueAllHtml(list) {
  const sorted = callbackQueueSorted(list);
  if (!sorted.length) return '<p>No callbacks queued.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(callbackQueueText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  if (/^[=+\-@|%\t\r]/.test(cell.trimStart()) && !/^-\d+(\.\d+)?$/.test(cell.trim())) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function callbackQueueCsv(list) {
  const sorted = callbackQueueSorted(list);
  const header = ['id', 'customer', 'requested date', 'requested time', 'reason', 'status'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.requestedDate,
    item.requestedTime,
    item.reason,
    item.status,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function callbackQueueFilename() {
  return CALLBACK_QUEUE_FILENAME;
}
