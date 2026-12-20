// Profile polish #5 — Wada record: one promise per customer promise.
//
// The app already holds a single live promise on the customer record
// (promise date, amount, note) with its own chip dialog, and the
// earlier promise-history store keeps a separate history that
// requires an amount and records only a paid date. Neither of those
// covers what this module adds, and this module never reads or writes
// either of them, nor any bill, payment, or customer record:
//
//   - a wada may carry NO amount at all ("pay on the 7th" promises
//     the whole bill, not a figure), so the amount is optional here;
//   - a wada closes with an explicit outcome — kept (closed on or
//     before the promised date), kept late (closed after it), or
//     broken (overdue and explicitly marked not kept);
//   - the customer's wada health (kept on time / kept late / broken)
//     is counted from these outcomes, in plain words, with no scores
//     and no percentages;
//   - every promised date carries its weekday, computed from the
//     calendar alone, so a promised "7th" can never again be read as
//     a Monday when it is a Saturday.
//
// A record is { id, customer, promisedDate, amountPromised, note,
// status, closedDate }. status is 'pending' while the wada is open
// and 'kept' | 'keptLate' | 'broken' once closed. Past wadas are
// read-only: there is no edit function, only record, find, close,
// and remove. Closing a wada changes only that wada's own status
// and closed date. This module is pure and import-free: the caller
// supplies every record, and the module never reads storage, the
// clock, or the network, and never mutates an input. Dates compare
// as YYYY-MM-DD strings, and the weekday comes from integer
// arithmetic on the calendar (Zeller's congruence), so no clock
// object is ever used.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_NAMES = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export const WADA_STATUSES = Object.freeze({
  PENDING: 'pending',
  KEPT: 'kept',
  KEPT_LATE: 'keptLate',
  BROKEN: 'broken'
});

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictWadaDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function parseWadaDateParts(dateStr) {
  if (!isStrictWadaDate(dateStr)) return null;
  const [year, month, day] = dateStr.trim().split('-').map(Number);
  return { year, month, day };
}

/**
 * Weekday name for a strict date, from integer calendar arithmetic
 * only (Zeller's congruence for the Gregorian calendar). Returns
 * 'Monday' .. 'Sunday', or null for an invalid date.
 */
export function wadaWeekdayName(dateStr) {
  const parts = parseWadaDateParts(dateStr);
  if (!parts) return null;
  let month = parts.month;
  let year = parts.year;
  if (month < 3) {
    month += 12;
    year -= 1;
  }
  const k = year % 100;
  const j = Math.floor(year / 100);
  const h = (parts.day + Math.floor(13 * (month + 1) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) % 7;
  return WEEKDAY_NAMES[h];
}

/**
 * A promised date with its weekday, e.g. "7 Nov 2026 — Saturday".
 * Returns '' for an invalid date.
 */
export function formatWadaDate(dateStr) {
  const parts = parseWadaDateParts(dateStr);
  if (!parts) return '';
  const weekday = wadaWeekdayName(dateStr);
  return `${parts.day} ${MONTH_NAMES[parts.month - 1]} ${parts.year} — ${weekday}`;
}

function foldDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0xff10 ? code - 0xff10 : code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}
function foldFullwidth(value) {
  return String(value ?? '').replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };

function cleanText(value) {
  return foldDigits(value).trim();
}

function cleanKey(value) {
  return foldFullwidth(cleanText(value)).replace(/[\u00ad\u0640\u200b-\u200d\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

const PLACEHOLDERS = new Set(['-', '--', '\u2014', '\u2013', 'null', 'undefined', 'n/a', 'na', 'none', 'nil']);
function isPlaceholder(value) {
  return PLACEHOLDERS.has(cleanKey(value));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\t\r \ufeff\u00ad\u200b-\u200d]*[=+\-@\uff1d\uff0b\uff0d\uff20]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * A promised amount in whole rupees, or null when none was given.
 * Returns undefined when an amount was given but is not a whole
 * positive number of rupees — such a wada is refused.
 */
function cleanWholeRupees(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return undefined;
  if (typeof value === 'string') {
    const text = foldDigits(value).trim().replace(/[\u066C\uff0c]/g, ',');
    if (!text || isPlaceholder(text)) return null;
    // Plain, western-grouped or lakh-grouped (1,00,000) whole rupees.
    if (!/^\d+$|^\d{1,3}(,\d{3})+$|^\d{1,2}(,\d{2})*,\d{3}$/.test(text)) return undefined;
    const amount = Number(text.replace(/,/g, ''));
    return Number.isSafeInteger(amount) && amount > 0 && amount <= 100000000 ? amount : undefined;
  }
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100000000) return undefined;
  return amount;
}

function cleanStatus(value) {
  const status = cleanKey(value).replace(/[\s_-]+/g, '');
  // Fulfilled-family aliases reconcile to kept/keptLate by date in
  // normalize; without this a closed record read as pending and was lost.
  if (['kept', 'fulfilled', 'done', 'paid', 'complete', 'completed', 'closed'].includes(status)) return WADA_STATUSES.KEPT;
  if (status === 'keptlate') return WADA_STATUSES.KEPT_LATE;
  if (status === 'broken') return WADA_STATUSES.BROKEN;
  return WADA_STATUSES.PENDING;
}

function cleanNote(value) {
  const note = String(value ?? '').replace(/[\u200b-\u200d\u2060\ufeff\u00ad\u202a-\u202e\u2066-\u2069]+/g, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  return isPlaceholder(note) ? '' : note;
}

export function normalizeWadaRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const id = cleanText(safeGet(record, 'id'));
  const customer = cleanText(safeGet(record, 'customer'));
  const promisedDate = cleanText(safeGet(record, 'promisedDate'));
  if (!id || !customer || isPlaceholder(id) || isPlaceholder(customer) || !isStrictWadaDate(promisedDate)) return null;
  const amountPromised = cleanWholeRupees(safeGet(record, 'amountPromised'));
  if (amountPromised === undefined) return null;
  const status = cleanStatus(safeGet(record, 'status'));
  const closedRaw = cleanText(safeGet(record, 'closedDate'));
  const closedDate = closedRaw && isStrictWadaDate(closedRaw) ? closedRaw : '';
  if (status !== WADA_STATUSES.PENDING && !closedDate) return null;
  if (status === WADA_STATUSES.PENDING && closedDate) return null;
  const reconciledStatus = status === WADA_STATUSES.KEPT || status === WADA_STATUSES.KEPT_LATE
    ? (closedDate <= promisedDate ? WADA_STATUSES.KEPT : WADA_STATUSES.KEPT_LATE)
    : status;
  return {
    id,
    customer,
    promisedDate,
    amountPromised,
    note: cleanNote(safeGet(record, 'note')),
    status: reconciledStatus,
    closedDate
  };
}

export function normalizeWadaRecordList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const record = normalizeWadaRecord(item);
    if (!record || seen.has(cleanKey(record.id))) continue;
    seen.add(cleanKey(record.id));
    out.push(record);
  }
  return out;
}

export function findWadaRecord(list, id) {
  const wanted = cleanKey(id);
  if (!wanted) return null;
  return normalizeWadaRecordList(list).find((record) => cleanKey(record.id) === wanted) || null;
}

export function recordWadaRecord(list, record) {
  const base = normalizeWadaRecordList(list);
  const next = normalizeWadaRecord(record);
  if (!next) return base;
  if (base.some((record) => cleanKey(record.id) === cleanKey(next.id))) return base;
  return [...base, next];
}

export function removeWadaRecord(list, id) {
  const wanted = cleanKey(id);
  if (!wanted) return normalizeWadaRecordList(list);
  return normalizeWadaRecordList(list).filter((record) => cleanKey(record.id) !== wanted);
}

function closeWadaRecord(list, id, closedDate, outcome) {
  const base = normalizeWadaRecordList(list);
  const wanted = cleanKey(id);
  const closed = cleanText(closedDate);
  if (!wanted || !isStrictWadaDate(closed)) return base;
  return base.map((record) => {
    if (cleanKey(record.id) !== wanted || record.status !== WADA_STATUSES.PENDING) return record;
    const status = outcome === 'kept'
      ? (closed <= record.promisedDate ? WADA_STATUSES.KEPT : WADA_STATUSES.KEPT_LATE)
      : WADA_STATUSES.BROKEN;
    return { ...record, status, closedDate: closed };
  });
}

/**
 * Mark a pending wada kept. The outcome is derived from the closed
 * date against the promised date: closed on or before the promised
 * date reads as kept, closed after it reads as kept late. A wada
 * that is already closed, or a bad closed date, leaves the list
 * unchanged.
 */
export function markWadaRecordKept(list, id, closedDate) {
  return closeWadaRecord(list, id, closedDate, 'kept');
}

/**
 * Mark a pending wada broken (overdue and explicitly not kept).
 * A wada that is already closed, or a bad closed date, leaves the
 * list unchanged.
 */
export function markWadaRecordBroken(list, id, closedDate) {
  return closeWadaRecord(list, id, closedDate, 'broken');
}

function byPromisedThenId(a, b) {
  if (a.promisedDate !== b.promisedDate) return a.promisedDate < b.promisedDate ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Plan 601 — labels object: the app passes t('prv_wr_*') values; every
// entry defaults to the exact English string this module used to
// hardcode, so existing callers are unchanged. The module never
// imports t(). The month/weekday names in formatWadaDate are date
// formatting, not chrome.
// Plan 604 — the amount part is formatted through L.formatMoney
// (formatPKR in production, via wadaRecordLabels()); the no-labels
// default keeps the legacy raw `Rs {n}` form, so the module stays
// import-free and the polish5 fallback pins hold.
const DEFAULT_LABELS = {
  noWadas: 'No wadas recorded for this customer.',
  health: 'Wada health: {kept} kept on time · {keptLate} kept late · {broken} broken · {pending} still open.',
  promisedBy: 'promised by {date}',
  keptOn: ' — kept on {date}',
  keptLateOn: ' — kept late on {date}',
  broken: ' — broken',
  overdueSuffix: ' — overdue',
  overdueLabel: ' · Overdue',
  note: ' — “{note}”',
  poora: 'Poora hua',
  toota: 'Wada toota',
  remove: 'Remove',
  // Plan 604 — the money formatter rides the labels object: production
  // passes formatPKR; the default keeps the legacy raw `Rs {n}` form
  // (the documented fallback, pinned by polish5).
  formatMoney: (n) => `Rs ${n}`,
};

const fill = (template, params = {}) =>
  String(template ?? '').replaceAll(
    /\{(\w+)\}/g,
    (match, name) => (params[name] ?? match),
  );

function resolveLabels(labels) {
  const out = { ...DEFAULT_LABELS };
  if (labels && typeof labels === 'object' && !Array.isArray(labels)) {
    let entries = [];
    try { entries = Object.entries(labels); } catch { entries = []; }
    for (const [key, value] of entries) {
      if (key === 'formatMoney') { if (typeof value === 'function') out.formatMoney = value; }
      else if (typeof value === 'string' && value) out[key] = value;
    }
  }
  return out;
}

// Plan 604 — one shared amount part: `PKR 3,000 ` in production (via
// L.formatMoney), the legacy raw `Rs {n} ` form with no labels. Null
// amounts render no amount part at all.
function amountPartFor(L, amount) {
  if (amount === null || amount === undefined) return '';
  const format = typeof L?.formatMoney === 'function' ? L.formatMoney : DEFAULT_LABELS.formatMoney;
  try { return `${format(amount)} `; } catch { return `${DEFAULT_LABELS.formatMoney(amount)} `; }
}

export function wadaRecordsSorted(list) {
  return normalizeWadaRecordList(list).sort(byPromisedThenId);
}

export function wadaRecordsForCustomer(list, customerId) {
  const wanted = cleanKey(customerId);
  if (!wanted) return [];
  return wadaRecordsSorted(list).filter((record) => cleanKey(record.customer) === wanted);
}

/** A customer's still-open wadas, earliest due date first. */
export function activeWadaRecordsForCustomer(list, customerId) {
  return wadaRecordsForCustomer(list, customerId)
    .filter((record) => record.status === WADA_STATUSES.PENDING);
}

/**
 * Banner state of one wada against a caller-supplied today date:
 * 'onTrack' when pending and due today or later, 'overdue' when
 * pending and the due date has passed, '' when already closed.
 */
export function wadaRecordBannerState(record, today) {
  const normalized = normalizeWadaRecord(record);
  if (!normalized) return '';
  if (normalized.status !== WADA_STATUSES.PENDING) return '';
  const day = cleanText(today);
  if (!isStrictWadaDate(day)) return 'onTrack';
  return normalized.promisedDate < day ? 'overdue' : 'onTrack';
}

/** Wada health for one customer: counts only, in plain words, no scores. */
export function wadaHealthForCustomer(list, customerId) {
  const records = wadaRecordsForCustomer(list, customerId);
  const health = { kept: 0, keptLate: 0, broken: 0, pending: 0, total: records.length };
  for (const record of records) {
    if (record.status === WADA_STATUSES.KEPT) health.kept += 1;
    else if (record.status === WADA_STATUSES.KEPT_LATE) health.keptLate += 1;
    else if (record.status === WADA_STATUSES.BROKEN) health.broken += 1;
    else health.pending += 1;
  }
  return health;
}

export function wadaHealthText(list, customerId, labels) {
  const L = resolveLabels(labels);
  const health = wadaHealthForCustomer(list, customerId);
  if (!health.total) return L.noWadas;
  return fill(L.health, {
    kept: health.kept,
    keptLate: health.keptLate,
    broken: health.broken,
    pending: health.pending,
  });
}

export function wadaRecordText(record, today, labels) {
  const L = resolveLabels(labels);
  const normalized = normalizeWadaRecord(record);
  if (!normalized) return '';
  const amountPart = amountPartFor(L, normalized.amountPromised);
  const notePart = normalized.note ? fill(L.note, { note: normalized.note }) : '';
  const state = wadaRecordBannerState(normalized, today);
  if (normalized.status === WADA_STATUSES.KEPT) {
    return `${amountPart}${fill(L.promisedBy, { date: formatWadaDate(normalized.promisedDate) })}${fill(L.keptOn, { date: normalized.closedDate })}${notePart}.`;
  }
  if (normalized.status === WADA_STATUSES.KEPT_LATE) {
    return `${amountPart}${fill(L.promisedBy, { date: formatWadaDate(normalized.promisedDate) })}${fill(L.keptLateOn, { date: normalized.closedDate })}${notePart}.`;
  }
  if (normalized.status === WADA_STATUSES.BROKEN) {
    return `${amountPart}${fill(L.promisedBy, { date: formatWadaDate(normalized.promisedDate) })}${L.broken}${notePart}.`;
  }
  const overdue = state === 'overdue' ? L.overdueSuffix : '';
  return `${amountPart}${fill(L.promisedBy, { date: formatWadaDate(normalized.promisedDate) })}${overdue}${notePart}.`;
}

export function wadaRecordHtml(record, today, labels) {
  const L = resolveLabels(labels);
  const normalized = normalizeWadaRecord(record);
  if (!normalized) return '';
  const state = wadaRecordBannerState(normalized, today);
  const stateClass = state === 'overdue' ? 'wada-banner-overdue' : state === 'onTrack' ? 'wada-banner-on-track' : '';
  const stateLabel = state === 'overdue' ? L.overdueLabel : '';
  const amountPart = amountPartFor(L, normalized.amountPromised);
  const notePart = normalized.note ? fill(L.note, { note: escapeHtml(normalized.note) }) : '';
  const outcomePart = normalized.status === WADA_STATUSES.KEPT
    ? fill(L.keptOn, { date: escapeHtml(normalized.closedDate) })
    : normalized.status === WADA_STATUSES.KEPT_LATE
      ? fill(L.keptLateOn, { date: escapeHtml(normalized.closedDate) })
      : normalized.status === WADA_STATUSES.BROKEN
        ? L.broken
        : '';
  return `<p class="wada-banner-row ${stateClass}"><span>${escapeHtml(amountPart)}${escapeHtml(fill(L.promisedBy, { date: formatWadaDate(normalized.promisedDate) }))}${escapeHtml(stateLabel)}${escapeHtml(outcomePart)}${notePart}</span></p>`;
}

/**
 * Banner rows for a customer's still-open wadas, earliest due first.
 * Each row carries its own Poora hua / Wada toota actions; the host
 * wires those buttons and re-renders after each close.
 */
export function wadaBannerHtml(records, today, labels) {
  const L = resolveLabels(labels);
  const active = normalizeWadaRecordList(records)
    .filter((record) => record.status === WADA_STATUSES.PENDING)
    .sort(byPromisedThenId);
  return active.map((record) => {
    const state = wadaRecordBannerState(record, today);
    const stateClass = state === 'overdue' ? 'wada-banner-overdue' : 'wada-banner-on-track';
    const stateLabel = state === 'overdue' ? L.overdueLabel : '';
    const amountPart = amountPartFor(L, record.amountPromised);
    const notePart = record.note ? fill(L.note, { note: escapeHtml(record.note) }) : '';
    return `<div class="wada-banner-row ${stateClass}"><span>${escapeHtml(amountPart)}${escapeHtml(fill(L.promisedBy, { date: formatWadaDate(record.promisedDate) }))}${escapeHtml(stateLabel)}${notePart}</span><span class="wada-banner-actions"><button type="button" class="wada-banner-kept" data-wada-kept="${escapeHtml(record.id)}">${escapeHtml(L.poora)}</button><button type="button" class="wada-banner-broken" data-wada-broken="${escapeHtml(record.id)}">${escapeHtml(L.toota)}</button></span></div>`;
  }).join('');
}

/** History rows for a customer's closed wadas, with each outcome named. */
export function wadaHistoryHtml(records, today, labels) {
  const L = resolveLabels(labels);
  const closed = normalizeWadaRecordList(records)
    .filter((record) => record.status !== WADA_STATUSES.PENDING)
    .sort(byPromisedThenId);
  if (!closed.length) return '';
  return `<ul class="wada-history">${closed.map((record) => `<li>${escapeHtml(wadaRecordText(record, today, labels))} <button type="button" class="wada-history-remove" data-wada-remove="${escapeHtml(record.id)}">${escapeHtml(L.remove)}</button></li>`).join('')}</ul>`;
}

export function wadaRecordCsv(list) {
  const rows = [['id', 'customer', 'promised_date', 'amount_promised', 'note', 'status', 'closed_date']];
  for (const record of wadaRecordsSorted(list)) {
    rows.push([
      record.id,
      record.customer,
      record.promisedDate,
      record.amountPromised !== null ? String(record.amountPromised) : '',
      record.note,
      record.status,
      record.closedDate
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function wadaRecordFilename() {
  return 'wada-records.csv';
}
