// Plan 122 (Plan 101-202) — Receipt series per collector.
//
// Receipt numbers used to come from one shared pool, so a missing
// number could not be traced to the collector who held that book.
// This module assigns number ranges only: one series record per
// collector, with a start number, an end number, the date issued,
// and the date returned. Every receipt number falls inside exactly
// one issued series, because a new series that overlaps any
// existing range is refused outright. A returned series shows its
// used, void, and unused numbers, and an unused number from a
// returned series is never reissued to another collector without
// a recorded reason.
//
// The fences, stated plainly:
//   - This module assigns ranges only. It never changes receipt
//     content, payment rules, or the gap audit (Plan 91): that
//     module is neither read nor rewritten, and no receipt,
//     payment, or gap record is ever opened here. Used and void
//     numbers arrive as caller-supplied lists, never by reading
//     another record.
//   - A series range is never edited in place. The only later
//     change to a series is its return date, recorded once; a
//     returned series can never be un-returned or re-dated.
//   - Numbers are plain integers. A range with a non-positive
//     start, an end below its start, or an impossible date is
//     refused outright, never repaired.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Typed or restored values may carry fullwidth letters and digits,
// Arabic-Indic or Urdu digits, and tatweel stretching; fold them to
// one canonical reading so the same collector, id, or date matches
// however it was typed.
function foldText(value) {
  return value.replace(/[\uff01-\uff5e\u0660-\u0669\u06f0-\u06f9\u2212]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0xff01 && code <= 0xff5e) return String.fromCodePoint(code - 0xfee0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return '-';
  });
}

function text(value, cap = 120) {
  if (typeof value !== 'string') return '';
  return foldText(value)
    .replace(/[\u0000-\u001f\u007f\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
    .slice(0, cap);
}

// A placeholder is not a collector, an id, or a recorded reason.
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a.', 'null', 'none', 'unknown', 'not recorded', 'not available', 'tbd', '\u2014', '\u2013', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isPlaceholder(value) {
  return PLACEHOLDERS.has(text(value).toLowerCase().replace(/\s+/g, ' '));
}

// A deleted series or reissue record was entered in error: it must
// not block a range or a number. An archived record still stands.
function isDeadRecord(raw) {
  try {
    if (raw?.deleted === true) return true;
    const status = text(raw?.status ?? raw?.state).toLowerCase().replace(/[\s_-]+/g, '');
    return ['deleted', 'gone', 'trashed', 'removed'].includes(status);
  } catch {
    return false;
  }
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Strict YYYY-MM-DD calendar date, or null (2026-02-30 is not a date). */
export function validSeriesDate(value) {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(text(value, 40));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return null;
  const max = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > max) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

// A receipt number past one hundred million is a corrupt typed or
// restored value, never a book range.
const MAX_RECEIPT_NUMBER = 100000000;
function isPositiveInt(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_RECEIPT_NUMBER;
}

// A range bound may arrive as a typed or restored digit string
// (fullwidth and Urdu digits included); that counts, other shapes
// never do.
function numberValue(value) {
  if (isPositiveInt(value)) return value;
  if (typeof value === 'string') {
    const folded = text(value, 40);
    if (/^\d+$/.test(folded)) {
      const n = Number(folded);
      if (isPositiveInt(n)) return n;
    }
  }
  return null;
}

// A caller-supplied number list may carry plain digit strings (a
// typed or restored list); those count, other shapes never do.
function numberSet(list) {
  const out = new Set();
  for (const value of (Array.isArray(list) ? list : [])) {
    const n = numberValue(value);
    if (n !== null) out.add(n);
  }
  return out;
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
  let s = String(value ?? '');
  // A collector name typed as a spreadsheet formula stays text,
  // even with leading spaces or a fullwidth formula sign.
  if (/^[\s\ufeff]*[=+\-@\uff1d\uff0b\uff0d\uff20\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Normalise one series record, or null when half-formed. Unknown
// fields are dropped, so a series can never grow a receipt,
// payment, or gap field. The return date is optional; when present
// it must be a real date on or after the issue date, because a
// book cannot come back before it went out.
export function normalizeReceiptSeries(raw) {
  try {
    return normalizeReceiptSeriesInner(raw);
  } catch {
    // A damaged row (a throwing getter) is refused, never a crash
    // that takes the good series beside it down.
    return null;
  }
}

function normalizeReceiptSeriesInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isDeadRecord(raw)) return null;
  const id = text(raw.id);
  const collector = text(raw.collector);
  const startNumber = numberValue(raw.startNumber);
  const endNumber = numberValue(raw.endNumber);
  const dateIssued = validSeriesDate(raw.dateIssued ?? raw.issuedDate);
  if (!id || isPlaceholder(id) || !collector || isPlaceholder(collector)) return null;
  if (startNumber === null || endNumber === null) return null;
  if (endNumber < startNumber) return null;
  // A receipt book is a physical range; an absurd span is a typed or
  // restored error, and refusing it keeps every breakdown bounded.
  if (endNumber - startNumber + 1 > 100000) return null;
  if (!dateIssued) return null;
  let dateReturned = null;
  // A placeholder return date means the book is still out, not that
  // the whole series record is corrupt.
  if (raw.dateReturned !== undefined && raw.dateReturned !== null
    && text(raw.dateReturned) !== '' && !isPlaceholder(raw.dateReturned)) {
    dateReturned = validSeriesDate(raw.dateReturned);
    if (!dateReturned || dateReturned < dateIssued) return null;
  }
  return Object.freeze({
    id,
    collector,
    startNumber,
    endNumber,
    dateIssued,
    dateReturned,
  });
}

export function normalizeReceiptSeriesList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const series = normalizeReceiptSeries(raw);
    if (!series || seen.has(series.id)) continue;
    // A restored list can carry ranges the add gate would have
    // refused; the first range wins so one number still falls
    // inside exactly one series.
    if (out.some((item) => seriesOverlap(item, series))) continue;
    seen.add(series.id);
    out.push(series);
  }
  return out;
}

export function findReceiptSeries(list, id) {
  const clean = normalizeReceiptSeriesList(list);
  const wanted = text(id);
  if (!wanted) return null;
  return clean.find((item) => item.id === wanted) ?? null;
}

export function seriesForCollector(list, collector) {
  const name = text(collector);
  if (!name || isPlaceholder(name)) return [];
  return normalizeReceiptSeriesList(list)
    .filter((item) => item.collector.toLowerCase() === name.toLowerCase());
}

// True when two ranges share at least one number. Ranges are
// inclusive on both ends, so touching at one number is an overlap.
export function seriesOverlap(a, b) {
  try {
    if (!a || !b) return false;
    const aStart = numberValue(a.startNumber);
    const aEnd = numberValue(a.endNumber);
    const bStart = numberValue(b.startNumber);
    const bEnd = numberValue(b.endNumber);
    if (aStart === null || aEnd === null || bStart === null || bEnd === null) return false;
    return aStart <= bEnd && bStart <= aEnd;
  } catch {
    return false;
  }
}

// The one series containing a number, or null. Because overlapping
// series are refused at add time, there is never more than one.
export function seriesForNumber(list, number) {
  if (!isPositiveInt(number)) return null;
  return normalizeReceiptSeriesList(list).find(
    (item) => number >= item.startNumber && number <= item.endNumber,
  ) ?? null;
}

// Add a series, or return the list unchanged when refused: a
// duplicate id, or a range overlapping any existing series. A
// refused add never rewrites anything, and an identical re-save
// is simply unchanged.
export function addReceiptSeries(list, raw) {
  const clean = normalizeReceiptSeriesList(list);
  const series = normalizeReceiptSeries(raw);
  if (!series) return clean;
  if (clean.some((item) => item.id === series.id)) return clean;
  if (clean.some((item) => seriesOverlap(item, series))) return clean;
  return [...clean, series];
}

// Record a series as returned, or return the list unchanged when
// refused: unknown series, already returned, or a bad return date
// (impossible, or before the issue date). There is no un-return
// and no re-date: a returned series stays returned.
export function returnReceiptSeries(list, id, dateReturned) {
  const clean = normalizeReceiptSeriesList(list);
  const date = validSeriesDate(dateReturned);
  if (!date) return clean;
  const index = clean.findIndex((item) => item.id === text(id));
  if (index < 0) return clean;
  const series = clean[index];
  if (series.dateReturned) return clean;
  if (date < series.dateIssued) return clean;
  const next = [...clean];
  next[index] = Object.freeze({ ...series, dateReturned: date });
  return next;
}

// Normalise one reissue record, or null when half-formed. A
// reissue names exactly one number, the series it came from, the
// collector it goes to, a recorded reason, and a real date.
// Without the reason there is no reissue at all.
export function normalizeReissue(raw) {
  try {
    return normalizeReissueInner(raw);
  } catch {
    return null;
  }
}

function normalizeReissueInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isDeadRecord(raw)) return null;
  const id = text(raw.id);
  const number = numberValue(raw.number);
  const fromSeriesId = text(raw.fromSeriesId);
  const toCollector = text(raw.toCollector);
  const reason = text(raw.reason, 300);
  const date = validSeriesDate(raw.date ?? raw.reissueDate);
  if (!id || isPlaceholder(id) || number === null) return null;
  if (!fromSeriesId || isPlaceholder(fromSeriesId)) return null;
  if (!toCollector || isPlaceholder(toCollector)) return null;
  // A placeholder reason is no recorded reason at all.
  if (!reason || isPlaceholder(reason) || !date) return null;
  return Object.freeze({ id, number, fromSeriesId, toCollector, reason, date });
}

export function normalizeReissueList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  const seenNumbers = new Set();
  for (const raw of list) {
    const record = normalizeReissue(raw);
    // One number, one reissue: a restored duplicate for the same
    // number never stands beside the first record.
    if (record && !seen.has(record.id) && !seenNumbers.has(record.number)) {
      seen.add(record.id);
      seenNumbers.add(record.number);
      out.push(record);
    }
  }
  return out;
}

// Reissue an unused number from a returned series to another
// collector, or return the reissue list unchanged when refused:
// the number is not inside a returned series, the number is
// already used or void (caller-supplied lists), the number was
// already reissued, or the record itself is half-formed. The
// series record is never touched: the reissue is its own record.
export function reissueUnusedNumber(seriesList, reissueList, usedNumbers, voidNumbers, raw) {
  const clean = normalizeReissueList(reissueList);
  const record = normalizeReissue(raw);
  if (!record) return clean;
  const series = findReceiptSeries(seriesList, record.fromSeriesId);
  if (!series || !series.dateReturned) return clean;
  // A number cannot be reissued before the book it came from was
  // returned.
  if (record.date < series.dateReturned) return clean;
  if (record.number < series.startNumber || record.number > series.endNumber) return clean;
  if (numberSet(usedNumbers).has(record.number) || numberSet(voidNumbers).has(record.number)) return clean;
  if (clean.some((item) => item.number === record.number)) return clean;
  return [...clean, record];
}

export function reissueForNumber(list, number) {
  if (!isPositiveInt(number)) return null;
  return normalizeReissueList(list).find((item) => item.number === number) ?? null;
}

// The returned-series breakdown: used, void, and unused numbers
// for one returned series, from caller-supplied used/void lists.
// A series that has not been returned has no breakdown at all —
// its numbers are still out in the book, not settled.
export function returnedSeriesBreakdown(series, usedNumbers, voidNumbers) {
  // A forged or half-formed series has no breakdown: normalising
  // first refuses reversed ranges, impossible return dates, and
  // absurd spans before any number is enumerated.
  const clean = normalizeReceiptSeries(series);
  if (!clean || !clean.dateReturned) return null;
  series = clean;
  const usedSet = numberSet(usedNumbers);
  const voidSet = numberSet(voidNumbers);
  const used = [];
  const voided = [];
  const unused = [];
  for (let n = series.startNumber; n <= series.endNumber; n += 1) {
    if (usedSet.has(n)) used.push(n);
    else if (voidSet.has(n)) voided.push(n);
    else unused.push(n);
  }
  return Object.freeze({
    id: series.id,
    collector: series.collector,
    startNumber: series.startNumber,
    endNumber: series.endNumber,
    total: series.endNumber - series.startNumber + 1,
    used,
    voided,
    unused,
  });
}

export function seriesCount(list) {
  return normalizeReceiptSeriesList(list).length;
}

export function receiptSeriesSummaryText(list) {
  const clean = normalizeReceiptSeriesList(list);
  const returned = clean.filter((item) => item.dateReturned).length;
  return `${clean.length} receipt series recorded, ${returned} returned.`;
}

export function receiptSeriesHtml(item) {
  item = normalizeReceiptSeries(item);
  if (!item) return '';
  const status = item.dateReturned ? `Returned ${escapeHtml(item.dateReturned)}` : 'Out with collector';
  return `<div class="series-row"><strong>${escapeHtml(item.collector)}</strong> — numbers ${item.startNumber} to ${item.endNumber} — issued ${escapeHtml(item.dateIssued)} — ${status}</div>`;
}

export function reissueHtml(item) {
  item = normalizeReissue(item);
  if (!item) return '';
  return `<div class="series-row">Number ${item.number} reissued from series ${escapeHtml(item.fromSeriesId)} to ${escapeHtml(item.toCollector)} on ${escapeHtml(item.date)} — reason: ${escapeHtml(item.reason)}</div>`;
}

export function receiptSeriesCsv(list) {
  const rows = [['id', 'collector', 'start_number', 'end_number', 'date_issued', 'date_returned']];
  for (const item of normalizeReceiptSeriesList(list)) {
    rows.push([item.id, item.collector, item.startNumber, item.endNumber, item.dateIssued, item.dateReturned ?? '']);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function reissueCsv(list) {
  const rows = [['id', 'number', 'from_series', 'to_collector', 'reason', 'date']];
  for (const item of normalizeReissueList(list)) {
    rows.push([item.id, item.number, item.fromSeriesId, item.toCollector, item.reason, item.date]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function receiptSeriesFilename() {
  return 'receipt-series.csv';
}

export function reissueFilename() {
  return 'receipt-series-reissues.csv';
}
