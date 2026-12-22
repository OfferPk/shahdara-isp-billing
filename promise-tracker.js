// Plan 176 (Plan 101-202) — Operator Promise and Commitment Tracker.
//
// The operator promises a customer something — a call back by
// Friday, a visit next week, an answer about a package — and the
// promise lives only in memory, so it is forgotten and trust is
// lost. This module records one commitment per promise: customer
// id, the promise in plain words, the date it was promised by,
// and a done / still open state.
//
// What this module is NOT, stated plainly:
//   - It is not a Waada record. Payment promises remain under the
//     existing Waada record and are never duplicated here: this
//     tracker covers service promises only, and it never reads
//     or writes any Waada record.
//   - It is not a bill, payment, fault, or customer-status
//     record. Marking a commitment done or withdrawing it never
//     changes any Waada, bill, payment, fault, or customer
//     status, and this module never reads or writes one.
//   - It never sends anything. There is no message, no call, and
//     no notification of any kind. The operator acts on each
//     commitment by hand.
//   - An overdue commitment is never hidden. It stays visible
//     until the operator marks it done or withdraws it.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A record with no id, no customer, no promise, or no
//     strict promised-by date is refused outright. Unknown
//     fields are dropped, so a record can never grow a Waada,
//     bill, payment, fault, status, or sending field.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures also leaves the list unchanged. There is no edit
//     function; only marking done, withdrawing, and removal.
//   - Marking done records only the completion date, and only
//     from the open state with a strict date. An invalid
//     completion date leaves the record unchanged.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function isStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Dues baqaya/promise JS batch: Urdu/Arabic-Indic digits fold in dates,
// a finite numeric id/customerId is preserved as text (never dropped),
// and free text collapses control characters so a pasted newline can
// never break the CSV/HTML rows built from it.
const foldDigits = (value) => String(value)
  .replace(/[\u06f0-\u06f9\u0660-\u0669]/g,
    (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
  .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
// Fullwidth letters/digits typed on some keyboards fold to ASCII so
// 'Ｐ-１' can never duplicate 'P-1'; bidi/zero-width marks are stripped
// so they can never hide inside an id or a promise.
const foldFullwidth = (value) => String(value)
  .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
  .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
const PLACEHOLDER_IDS = new Set(['undefined', 'null', 'nan', 'none', 'n/a', 'na', '-', '--']);
// Re-audit 2: a compound placeholder ('undefined / null', 'n/a -
// undefined') is refused like a lone one, while real text that merely
// contains such a word, and pure Urdu text, is always kept.
const isPlaceholderId = (value) => {
  const key = String(value).toLowerCase().trim();
  if (PLACEHOLDER_IDS.has(key)) return true;
  const parts = key.replace(/\bn\/a\b/g, 'na').split(/[\s/|\u00b7\u2022,;]+/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDER_IDS.has(part));
};
// Re-audit 2: tatweel, surrounding brackets/quotes and a trailing
// dot from a paste canonicalise away, so the same id can never be
// stored or looked up twice under two spellings.
function cleanId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return foldFullwidth(cleanText(value)).replace(/\u0640/g, '')
    .replace(/^[\[\({"']+/, '').replace(/[\]\)}".\u06d4]+$/, '').trim();
}
// Re-audit 2: fallback field spellings from an older export rescue a
// record whose primary field is missing or a placeholder; the
// primary field always wins when it carries a real value.
function pickField(record, keys, cleaner) {
  for (const key of keys) {
    const value = cleaner(record[key]);
    if (value && !isPlaceholderId(value)) return value;
  }
  return '';
}
function cleanPromiseText(value) {
  return foldFullwidth(cleanText(value)).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}
// Re-audit 2: slash/dot and single-digit stored dates canonicalise
// to YYYY-MM-DD (same separator both times, tatweel ignored); an
// impossible day is still refused by the strict calendar check, and
// an absurd year past 2100 is refused rather than sorted forever.
const cleanDate = (value) => {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(value).replace(/\u0640/g, '').trim();
  const match = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(folded);
  if (!match) return folded;
  const year = Number(match[1]);
  if (year < 1 || year > 2100) return '';
  return `${match[1]}-${match[3].padStart(2, '0')}-${match[4].padStart(2, '0')}`;
};

function cleanKey(value) {
  return cleanText(value).toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = String(value ?? '');
  // Formula injection: a cell starting = + - @ (or tab/CR) is defused
  // with a leading apostrophe, the same guard the dues CSVs use.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function cleanStatus(value) {
  // Re-audit 2: safe written spellings ('Done.', fullwidth, Urdu
  // full stop) read as written; 'undone' and 'not done' never do.
  const key = foldFullwidth(cleanText(value)).replace(/\u0640/g, '')
    .toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')
    .replace(/[!?.\u06d4]+$/, '').trim();
  if (key === 'done' || key === 'completed' || key === 'complete' || key === 'مکمل' || key === 'ہو گیا' || key === 'ہوگیا') return 'done';
  if (key === 'withdrawn' || key === 'cancelled' || key === 'canceled' || key === 'منسوخ' || key === 'واپس لیا') return 'withdrawn';
  return 'open';
}

function normalizePromiseInner(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const id = pickField(record, ['id', 'promiseId', 'promise_id'], cleanId);
  const customerId = pickField(record, ['customerId', 'customer_id', 'customer'], cleanId);
  const promise = pickField(record, ['promise', 'text', 'description', 'commitment'], cleanPromiseText);
  const dueDate = pickField(record, ['dueDate', 'promisedBy', 'due_date', 'promised_by'], cleanDate);
  if (!id || !customerId || !promise || !dueDate) return null;
  if (!isStrictDate(dueDate)) return null;
  const status = cleanStatus(record.status ?? record.state);
  let completionDate = '';
  const rawCompletion = record.completionDate ?? record.completedDate ?? record.completion_date;
  if (rawCompletion !== undefined && rawCompletion !== null && rawCompletion !== '') {
    const folded = cleanDate(rawCompletion);
    if (!isStrictDate(folded)) return null;
    completionDate = folded;
  }
  // Only a done commitment carries a completion date: an open or
  // withdrawn record with one stamped on it reads inconsistently in
  // every list, so the stray date is dropped, never shown.
  if (status !== 'done') completionDate = '';
  return { id, customerId, promise, dueDate, status, completionDate };
}

// A record whose fields throw on read (hostile getter) is refused,
// never allowed to break the whole list.
export function normalizePromise(record) {
  try { return normalizePromiseInner(record); } catch { return null; }
}

export function normalizePromiseList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  for (const item of list) {
    const record = normalizePromise(item);
    if (!record) continue;
    const key = record.id.toLowerCase();
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    out.push(record);
  }
  return out;
}

export function findPromise(list, id) {
  const clean = cleanId(id);
  if (!clean) return null;
  for (const record of normalizePromiseList(list)) {
    if (record.id.toLowerCase() === clean.toLowerCase()) return record;
  }
  return null;
}

export function upsertPromise(list, record) {
  const clean = normalizePromiseList(list);
  const next = normalizePromise(record);
  if (!next) return clean;
  if (clean.some((item) => item.id.toLowerCase() === next.id.toLowerCase())) return clean;
  return [...clean, next];
}

export function removePromise(list, id) {
  const clean = cleanId(id);
  if (!clean) return normalizePromiseList(list);
  return normalizePromiseList(list).filter((item) => item.id.toLowerCase() !== clean.toLowerCase());
}

export function markPromiseDone(list, id, completionDate) {
  const clean = cleanId(id);
  const date = cleanDate(completionDate);
  const records = normalizePromiseList(list);
  if (!clean || !isStrictDate(date)) return records;
  return records.map((item) => {
    if (item.id.toLowerCase() !== clean.toLowerCase() || item.status !== 'open') return item;
    return { ...item, status: 'done', completionDate: date };
  });
}

export function markPromiseWithdrawn(list, id) {
  const clean = cleanId(id);
  const records = normalizePromiseList(list);
  if (!clean) return records;
  return records.map((item) => {
    if (item.id.toLowerCase() !== clean.toLowerCase() || item.status !== 'open') return item;
    return { ...item, status: 'withdrawn' };
  });
}

function byDueThenCustomer(a, b) {
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  const ka = cleanKey(a.customerId);
  const kb = cleanKey(b.customerId);
  if (ka !== kb) return ka < kb ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function openPromises(list) {
  return normalizePromiseList(list)
    .filter((item) => item.status === 'open')
    .sort(byDueThenCustomer);
}

export function overduePromises(list, today) {
  const day = cleanDate(today);
  if (!isStrictDate(day)) return [];
  return openPromises(list).filter((item) => item.dueDate < day);
}

export function donePromises(list) {
  return normalizePromiseList(list)
    .filter((item) => item.status === 'done')
    .sort(byDueThenCustomer);
}

export function withdrawnPromises(list) {
  return normalizePromiseList(list)
    .filter((item) => item.status === 'withdrawn')
    .sort(byDueThenCustomer);
}

export function promisesForCustomer(list, customerId) {
  const key = cleanKey(cleanId(customerId));
  if (!key) return [];
  return normalizePromiseList(list)
    .filter((item) => cleanKey(item.customerId) === key)
    .sort(byDueThenCustomer);
}

export function promiseCustomers(list) {
  const seen = new Map();
  for (const item of normalizePromiseList(list)) {
    const key = cleanKey(item.customerId);
    if (!seen.has(key)) seen.set(key, item.customerId);
  }
  return [...seen.values()].sort((a, b) => {
    const ka = cleanKey(a);
    const kb = cleanKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

export function promiseText(record) {
  const item = normalizePromise(record);
  if (!item) return '';
  const state = item.status === 'done'
    ? ` Done on ${item.completionDate || 'an unrecorded date'}.`
    : item.status === 'withdrawn' ? ' Withdrawn by the operator.' : ' Still open.';
  return `Promise to ${item.customerId}: ${item.promise} — promised by ${item.dueDate}.${state}`;
}

export function promiseSummaryText(list) {
  const records = normalizePromiseList(list);
  const open = records.filter((item) => item.status === 'open').length;
  const done = records.filter((item) => item.status === 'done').length;
  const withdrawn = records.filter((item) => item.status === 'withdrawn').length;
  return `${records.length} commitments: ${open} open, ${done} done, ${withdrawn} withdrawn.`;
}

export function promiseHtml(record) {
  const item = normalizePromise(record);
  if (!item) return '';
  return `<div class="promise-row"><strong>${escapeHtml(item.customerId)}</strong> — ${escapeHtml(item.promise)}`
    + ` <span>promised by ${escapeHtml(item.dueDate)}</span>`
    + ` <span>(${escapeHtml(item.status)}${item.completionDate ? `, completed ${escapeHtml(item.completionDate)}` : ''})</span></div>`;
}

export function promiseAllHtml(list) {
  const records = normalizePromiseList(list).sort(byDueThenCustomer);
  if (!records.length) return '<p>No commitments recorded.</p>';
  return records.map(promiseHtml).join('');
}

export function promiseOpenHtml(list) {
  const records = openPromises(list);
  if (!records.length) return '<p>No open commitments.</p>';
  return records.map(promiseHtml).join('');
}

export function promiseCsv(list) {
  const header = 'id,customerId,promise,dueDate,status,completionDate';
  const rows = normalizePromiseList(list).sort(byDueThenCustomer).map((item) =>
    [item.id, item.customerId, item.promise, item.dueDate, item.status, item.completionDate]
      .map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function promiseFilename() {
  return 'promise-tracker.csv';
}
