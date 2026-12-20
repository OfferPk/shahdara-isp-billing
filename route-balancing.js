// Plan 208 (Plan 203-350) — Collector route balancing record.
//
// One collector can end up with all the far mohallas and another with
// the near ones, because route load is never measured per collector
// per day. This module is that measurement in writing: one route-load
// record per collector per day (collector, mohallas assigned, stops
// planned, estimated visits, note).
//
// Scope fence, stated plainly:
//   - This measures and records load only. It does NOT re-sequence
//     routes (route-sequencing.js, Plan 1) and it does NOT reassign
//     mohallas (collector-assignments.js, Plan 99): those modules are
//     neither read nor written here, and recording load never changes
//     any route, visit, or payment by itself.
//   - It is import-free: the caller supplies every record and the
//     module never reads storage, the clock, or the network, and
//     never mutates an input.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     refused, never mapped onto a neighbouring date).
//   - One record per collector per day: a second record for the same
//     collector (case-insensitive) on the same date is refused, so a
//     day view can never double-count one collector.
//   - Imbalance is flagged, never silently resolved: a day where one
//     collector carries more than twice another collector's stops is
//     flagged for the owner to explain or fix.
//   - There is no edit function: only record and remove. A wrong
//     record is removed and re-recorded, so history is never quietly
//     rewritten.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Urdu/Arabic-Indic digits fold to ASCII so a date or stop count typed
// on an Urdu keyboard reads the same as ASCII.
function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660);
  });
}

function foldedDate(value) {
  return typeof value === 'string' ? foldDigits(value).trim() : '';
}

export function validRouteLoadDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldedDate(value));
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) limit = 29;
  return day <= limit;
}

// Control/bidi marks strip and whitespace collapses, so one collector
// or mohalla cannot hide behind a double space or a direction mark.
function cleanText(value) {
  return typeof value === 'string'
    ? value
        .normalize('NFKC')
        .replace(/[\u0000-\u001f\u007f\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
        .replace(/\s+/gu, ' ')
        .trim()
    : '';
}

function identityKey(value) {
  return foldDigits(cleanText(value)).toLowerCase();
}

const PLACEHOLDERS = new Set(['null', 'undefined', 'n/a', 'na', 'n.a.', 'none', 'unknown', 'tbd', 'not set', 'not-set', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isPlaceholderText(text) {
  const key = String(text || '').trim().toLowerCase();
  return !key || PLACEHOLDERS.has(key) || /^[-\u2013\u2014._?]+$/.test(key);
}
function idText(value) {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 ? String(value) : '';
  const text = cleanText(value);
  return isPlaceholderText(text) ? '' : text;
}
function idKey(value) {
  const text = idText(value);
  if (!text) return '';
  return foldDigits(text).toLowerCase().replace(/[-_\s]+/g, '').replace(/([a-z])0+(\d)/g, '$1$2').replace(/^0+(\d)/, '$1');
}


// A stop count is a whole number a collector could walk in a day:
// numeric and Urdu-digit strings read, booleans/hex/floats and absurd
// counts (over 100000) are refused, never silently rounded.
function wholeStops(value) {
  let n = value;
  if (typeof value === 'string') {
    const text = foldDigits(value).trim();
    if (!/^\d+$/.test(text)) return null;
    n = Number(text);
  }
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 100000) return null;
  return n;
}

function cleanMohallas(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of value) {
    const name = cleanText(entry);
    const key = identityKey(name);
    if (name && !isPlaceholderText(name) && !seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

export function normalizeRouteLoadRecord(record) {
  try { return normalizeRouteLoadRecordInner(record); } catch { return null; }
}
function normalizeRouteLoadRecordInner(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const id = idText(record.id);
  const collector = cleanText(record.collector);
  if (isPlaceholderText(collector)) return null;
  const date = foldedDate(record.date);
  const mohallas = cleanMohallas(record.mohallas);
  const stopsPlanned = wholeStops(record.stopsPlanned);
  if (!id || !collector || !validRouteLoadDate(date) || mohallas.length === 0 || stopsPlanned === null) return null;
  const normalized = {
    id,
    date,
    collector,
    mohallas,
    stopsPlanned,
    estimatedVisits: null,
    note: isPlaceholderText(cleanText(record.note)) ? '' : cleanText(record.note),
  };
  if (record.estimatedVisits !== undefined && record.estimatedVisits !== null && record.estimatedVisits !== '') {
    const visits = wholeStops(record.estimatedVisits);
    if (visits !== null) normalized.estimatedVisits = visits;
  }
  return normalized;
}

export function normalizeRouteLoadList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenCollectorDays = new Set();
  for (const entry of list) {
    const record = normalizeRouteLoadRecord(entry);
    if (!record) continue;
    if (seenIds.has(idKey(record.id))) continue;
    const key = `${record.date}|${identityKey(record.collector)}`;
    if (seenCollectorDays.has(key)) continue;
    seenIds.add(idKey(record.id));
    seenCollectorDays.add(key);
    out.push(record);
  }
  return out;
}

export function findRouteLoadRecord(list, id) {
  const wanted = idKey(id);
  if (!wanted) return null;
  for (const record of normalizeRouteLoadList(list)) {
    if (idKey(record.id) === wanted) return record;
  }
  return null;
}

export function recordRouteLoad(list, record) {
  const normalized = normalizeRouteLoadRecord(record);
  const base = normalizeRouteLoadList(list);
  if (!normalized) return base;
  if (base.some((entry) => idKey(entry.id) === idKey(normalized.id))) return base;
  if (base.some((entry) => entry.date === normalized.date && identityKey(entry.collector) === identityKey(normalized.collector))) return base;
  return [...base, normalized];
}

export function removeRouteLoad(list, id) {
  const wanted = idKey(id);
  return normalizeRouteLoadList(list).filter((record) => idKey(record.id) !== wanted);
}

export function routeLoadsSorted(list) {
  return normalizeRouteLoadList(list).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ca = a.collector.toLowerCase();
    const cb = b.collector.toLowerCase();
    if (ca !== cb) return ca < cb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function routeLoadsForDate(list, date) {
  if (!validRouteLoadDate(date)) return [];
  const day = foldedDate(date);
  return routeLoadsSorted(list).filter((record) => record.date === day);
}

export function routeLoadsForCollector(list, collector) {
  const query = cleanText(collector).toLowerCase();
  if (!query) return routeLoadsSorted(list);
  return routeLoadsSorted(list).filter((record) => record.collector.toLowerCase().includes(query));
}

// The day view: one row per collector for the chosen date, collectors
// A-Z, so the owner can compare planned stops side by side.
export function routeDayView(list, date) {
  if (!validRouteLoadDate(date)) return [];
  return routeLoadsForDate(list, date).map((record) => ({
    id: record.id,
    collector: record.collector,
    mohallas: [...record.mohallas],
    stopsPlanned: record.stopsPlanned,
    estimatedVisits: record.estimatedVisits,
  }));
}

// The day total is the plain sum of the day view's planned stops, so
// the view and its total can never disagree.
export function routeDayTotal(list, date) {
  return routeDayView(list, date).reduce((sum, row) => sum + row.stopsPlanned, 0);
}

// Flagged when one collector carries more than twice another
// collector's stops on the same day. A day with fewer than two
// collectors has nothing to compare, and a day where every collector
// planned zero stops is not flagged.
export function routeDayImbalance(list, date) {
  const view = routeDayView(list, date);
  if (view.length < 2) return null;
  let maxRow = view[0];
  let minRow = view[0];
  for (const row of view) {
    if (row.stopsPlanned > maxRow.stopsPlanned) maxRow = row;
    if (row.stopsPlanned < minRow.stopsPlanned) minRow = row;
  }
  if (maxRow.stopsPlanned <= 2 * minRow.stopsPlanned) return null;
  return {
    flagged: true,
    maxCollector: maxRow.collector,
    maxStops: maxRow.stopsPlanned,
    minCollector: minRow.collector,
    minStops: minRow.stopsPlanned,
  };
}

export function routeDayImbalanceText(list, date) {
  const imbalance = routeDayImbalance(list, date);
  if (!imbalance) return '';
  return `Imbalance flagged: ${imbalance.maxCollector} carries ${imbalance.maxStops} stops, more than twice ${imbalance.minCollector}'s ${imbalance.minStops} stops.`;
}

export function routeDaySummaryText(list, date) {
  if (!validRouteLoadDate(date)) return 'Give a real date to view a day\'s route load.';
  const day = foldedDate(date);
  const view = routeDayView(list, day);
  if (view.length === 0) return `No route load recorded for ${day}.`;
  const collectors = view.length === 1 ? 'collector' : 'collectors';
  return `${day}: ${view.length} ${collectors}, ${routeDayTotal(list, day)} planned stops.`;
}

export function routeLoadRecordText(record) {
  const normalized = normalizeRouteLoadRecord(record);
  if (!normalized) return '';
  const visits = normalized.estimatedVisits === null ? '' : `, ${normalized.estimatedVisits} estimated visits`;
  const note = normalized.note ? ` — ${normalized.note}` : '';
  return `${normalized.date}: ${normalized.collector} — ${normalized.mohallas.join(', ')} — ${normalized.stopsPlanned} planned stops${visits}${note}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function routeLoadRecordHtml(record) {
  const normalized = normalizeRouteLoadRecord(record);
  if (!normalized) return '';
  return `<p>${escapeHtml(routeLoadRecordText(normalized))} <span class="ds-muted-text">(${escapeHtml(normalized.id)})</span></p>`;
}

export function routeLoadAllHtml(list) {
  return routeLoadsSorted(list).map((record) => routeLoadRecordHtml(record)).join('');
}

export function routeLoadDayHtml(list, date) {
  return routeDayView(list, date).map((row) => {
    const visits = row.estimatedVisits === null ? '' : `, ${row.estimatedVisits} estimated visits`;
    return `<p>${escapeHtml(row.collector)} — ${escapeHtml(row.mohallas.join(', '))} — ${row.stopsPlanned} planned stops${visits}</p>`;
  }).join('');
}

function csvCell(value) {
  let text = String(value ?? '');
  // A leading = + - @ (or tab/CR before one) is a spreadsheet formula,
  // never a collector name: neutralise it, and quote CR like LF.
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function routeLoadCsv(list) {
  const lines = ['id,date,collector,mohallas,stopsPlanned,estimatedVisits,note'];
  for (const record of routeLoadsSorted(list)) {
    lines.push([
      record.id,
      record.date,
      record.collector,
      record.mohallas.join('; '),
      record.stopsPlanned,
      record.estimatedVisits === null ? '' : record.estimatedVisits,
      record.note,
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function routeLoadFilename() {
  return 'route-load.csv';
}
