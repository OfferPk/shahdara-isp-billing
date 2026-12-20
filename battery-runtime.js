// Plan 147 (Plan 101-202) — Battery backup runtime log.
//
// Backup batteries are assumed to work until a power cut proves
// they do not. This module is the test log that stops that guess:
// one runtime record per backup unit test, with a unit/site name,
// a test date, the measured runtime, and a note. A unit page then
// shows its runtimes newest first with the latest runtime
// prominent, so a weak battery is replaced after a test, not
// discovered during a real outage.
//
// What this module is NOT, stated plainly:
//   - It is not a power status log. The power status log
//     (shahdara_power_status_log_v1) and the UPS node / live
//     outage monitor (power-backup-monitor.js) are neither read
//     nor written here: a runtime record is an operator's test
//     result, not a live outage reading, and recording it never
//     opens, closes, rewrites, or otherwise changes any power
//     status entry, any outage, any expense, or any payment.
//   - It is not a replacement order. A short runtime only makes
//     the weakness visible; it does not order a battery, change
//     any stock count, or change any service state.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, never imports another module, and never
//     mutates an input. Every function returns a new list or
//     new rows.
//   - Half-formed records are refused outright, never stored
//     half-formed: a record needs an id, a unit/site name, a
//     real calendar date, and a measured runtime above zero.
//     A record with no unit or no date is refused, and so is
//     one with an impossible date or a missing, zero, negative,
//     or non-numeric runtime. Unknown fields are dropped, so a
//     record can never grow a power-status, expense, or payment
//     field.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures is refused outright. There is no edit function;
//     the only later change is removal.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed; 2026-08-31, 2026-10-31 and
//     2026-12-31 are real and pass).
//   - Urdu/Arabic-Indic digits fold to ASCII in dates, runtimes,
//     ids, and unit names, so a figure typed on an Urdu keyboard
//     reads the same; hex/exponent runtime strings, archived or
//     deleted records, and an exact duplicate test (same unit,
//     date, runtime, and note under a new id) are refused, so a
//     retired unit or a double-save never counts twice.
//   - A unit's runtimes list newest first, and its latest
//     runtime is simply the newest record's runtime. A unit
//     with no runtime record is not hidden, it is reported as
//     having none.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Urdu/Arabic-Indic digits (۰-۹, ٠-٩) and the Arabic decimal /
// thousands separators fold to ASCII, so a date, runtime, id, or
// unit typed on an Urdu keyboard reads the same figure.
function foldDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',')
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\uff0d/g, '-')
    .replace(/\uff0e/g, '.')
    .replace(/\uff0c/g, ',');
}

/**
 * Strict calendar date: YYYY-MM-DD that really exists, or null.
 * Urdu digits fold and a single-digit month/day canonicalises
 * (2026-1-5 -> 2026-01-05); years outside 1900-2199 are refused.
 */
export function validBatteryRuntimeDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// One-line name text: NFC, Urdu digits folded, every whitespace run
// (space, tab, newline) collapsed to one space, so "Site  A\nUPS"
// and "Site A UPS" are the same unit, never two units.
function cleanText(value) {
  return typeof value === 'string'
    ? foldDigits(value.normalize('NFC'))
      .replace(/[\u0640\u200b\ufeff\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ').trim()
    : '';
}

// A placeholder ("-", "N/A", "unknown", tatweel variants after the
// strip above) is not a unit/site/id: it never becomes a record,
// so a half-filled form row can never count as a real test/fill.
function isPlaceholder(text) {
  const key = text.toLowerCase();
  return ['n/a', 'na', 'unknown', 'none', 'null', 'nil', 'tbd'].includes(key)
    || /^[-\u2013\u2014._?]+$/.test(key);
}

// Stored note keeps its own digits and inner line breaks (an Urdu
// note reads as typed, a CR cell stays quoted in CSV); only trim
// and invisible tatweel/ZW/bidi marks go. The duplicate key folds
// digits/whitespace/case, so the same test/fill typed two ways
// still counts once without rewriting the stored note.
function cleanNote(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return typeof value === 'string'
    ? value.normalize('NFC')
      .replace(/[\u0640\u200b\ufeff\u202a-\u202e\u2066-\u2069]/g, '').trim()
    : '';
}
function noteKey(note) {
  return foldDigits(note).replace(/\s+/g, ' ').trim().toLowerCase();
}

// Id/note text: a plain number is kept as its text (id 123, note
// 123); booleans, arrays, and objects are not text.
function cleanScalarText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return cleanText(value);
}

function truthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1', 'on', 'y', 'archived', 'deleted',
    'retired', 'inactive', 'dead', 'removed'].includes(value.trim().toLowerCase());
}

// An archived/deleted record is retired: it never counts, never
// shows, and never blocks a later active record with the same id.
function archivedRecord(raw) {
  if (truthyFlag(raw.archived) || truthyFlag(raw.isArchived)
    || truthyFlag(raw.deleted) || truthyFlag(raw.isDeleted)) return true;
  const status = cleanText(raw.status).toLowerCase();
  return ['archived', 'deleted', 'retired', 'inactive', 'dead',
    'removed', 'gone'].includes(status);
}

// Plain-decimal minutes only: hex/binary/exponent/plus-signed
// strings, booleans, arrays, and blank space are refused, never
// silently read as a figure (Number('0x10') is 16). Urdu-digit and
// comma-grouped figures read as the same number, and an unsafe
// huge figure is refused instead of stored.
function cleanRuntime(value) {
  let parsed = null;
  if (typeof value === 'number') {
    parsed = Number.isFinite(value) ? value : null;
  } else if (typeof value === 'string' && value.trim() !== '') {
    const folded = foldDigits(value).trim();
    if (/^\d+(\.\d+)?$/.test(folded)
      || /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)) {
      parsed = Number(folded.replace(/,/g, ''));
    }
  }
  // A week of minutes (168h, as in power-backup-monitor) is the
  // longest believable measured runtime; more is a typo.
  if (parsed === null || !Number.isFinite(parsed) || parsed <= 0 || parsed > 10080) return null;
  return Number.isSafeInteger(Math.round(parsed)) ? parsed : null;
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Normalize one runtime record, or null when half-formed. */
export function normalizeBatteryRuntimeRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (archivedRecord(raw)) return null;
  const id = cleanScalarText(raw.id);
  const unit = cleanText(raw.unit);
  const date = validBatteryRuntimeDate(raw.date);
  const runtimeMinutes = cleanRuntime(raw.runtimeMinutes);
  if (!id || !unit || isPlaceholder(id) || isPlaceholder(unit)
    || !date || runtimeMinutes === null) return null;
  return {
    id,
    unit,
    date,
    runtimeMinutes,
    note: cleanNote(raw.note),
  };
}

/** Normalize a list: drop half-formed/archived records, duplicate
 * ids (case-insensitive, first wins), and an exact duplicate test
 * (same unit, date, runtime, and note under a new id). A second
 * real test of the same unit on the same day still counts. */
export function normalizeBatteryRuntimeList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenTests = new Set();
  const out = [];
  for (const raw of list) {
    const record = normalizeBatteryRuntimeRecord(raw);
    if (!record) continue;
    const idKey = record.id.toLowerCase();
    const testKey = [record.unit.toLowerCase(), record.date,
      record.runtimeMinutes, noteKey(record.note)].join('\u0000');
    if (seenIds.has(idKey) || seenTests.has(testKey)) continue;
    seenIds.add(idKey);
    seenTests.add(testKey);
    out.push(record);
  }
  return out;
}

/** Find one record by id, or null. */
export function findBatteryRuntimeRecord(list, id) {
  const clean = cleanScalarText(id).toLowerCase();
  if (!clean) return null;
  return normalizeBatteryRuntimeList(list).find((item) => item.id.toLowerCase() === clean) || null;
}

/**
 * Save one record. Returns a new list, or the input unchanged when
 * the record is half-formed or repeats an id with different figures.
 */
export function upsertBatteryRuntimeRecord(list, raw) {
  const clean = normalizeBatteryRuntimeList(list);
  const record = normalizeBatteryRuntimeRecord(raw);
  if (!record) return clean;
  const existing = clean.find((item) => item.id.toLowerCase() === record.id.toLowerCase()
    || (item.unit.toLowerCase() === record.unit.toLowerCase() && item.date === record.date
      && item.runtimeMinutes === record.runtimeMinutes
      && noteKey(item.note) === noteKey(record.note)));
  if (existing) return clean;
  return [...clean, record];
}

/** Remove one record by id. Returns a new list. */
export function removeBatteryRuntimeRecord(list, id) {
  const clean = cleanScalarText(id).toLowerCase();
  if (!clean) return normalizeBatteryRuntimeList(list);
  return normalizeBatteryRuntimeList(list).filter((item) => item.id.toLowerCase() !== clean);
}

function matchesUnit(item, unit) {
  const key = cleanText(unit).toLowerCase();
  if (!key) return false;
  return item.unit.toLowerCase() === key;
}

/** A unit's runtimes, newest first (then id A-Z for a stable order). */
export function runtimesForUnit(list, unit) {
  const clean = normalizeBatteryRuntimeList(list);
  return clean
    .filter((item) => matchesUnit(item, unit))
    .sort((a, b) => compareText(b.date, a.date) || compareText(a.id, b.id));
}

/** Latest runtime record for a unit, or null when it has no record. */
export function latestBatteryRuntime(list, unit) {
  const rows = runtimesForUnit(list, unit);
  return rows.length === 0 ? null : rows[0];
}

/** Every unit with its latest runtime, unit name A-Z. */
export function unitLatestRuntimes(list) {
  const clean = normalizeBatteryRuntimeList(list);
  const byKey = new Map();
  for (const item of clean) {
    const key = item.unit.toLowerCase();
    const held = byKey.get(key);
    // Same-date tie breaks by id A-Z, exactly as runtimesForUnit /
    // latestBatteryRuntime order it, so the two never disagree.
    if (!held || item.date > held.date
      || (item.date === held.date && item.id.toLowerCase() < held.id.toLowerCase())) {
      byKey.set(key, { id: item.id, unit: item.unit, date: item.date, runtimeMinutes: item.runtimeMinutes });
    }
  }
  return [...byKey.values()]
    .map(({ unit, date, runtimeMinutes }) => ({ unit, date, runtimeMinutes }))
    .sort((a, b) => compareText(a.unit.toLowerCase(), b.unit.toLowerCase()));
}

/** Measured minutes as plain text: 45 -> "45 min", 90 -> "1h 30m". */
export function formatBatteryRuntime(minutes) {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0 || minutes > 10080) return '';
  const whole = Math.round(minutes);
  if (!Number.isSafeInteger(whole)) return '';
  if (whole === 0) return '<1 min';
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${String(rest).padStart(2, '0')}m`;
}

/** One-line summary of the whole log. */
export function batteryRuntimeSummaryText(list) {
  const clean = normalizeBatteryRuntimeList(list);
  if (clean.length === 0) return 'No battery runtime record yet.';
  const units = unitLatestRuntimes(clean);
  const shortest = units.reduce((best, row) => (best === null || row.runtimeMinutes < best.runtimeMinutes ? row : best), null);
  return `${clean.length} runtime record${clean.length === 1 ? '' : 's'} across ${units.length} unit${units.length === 1 ? '' : 's'}; `
    + `shortest latest runtime: ${formatBatteryRuntime(shortest.runtimeMinutes)} (${shortest.unit}).`;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function runtimeRowHtml(item) {
  return `<tr><td>${esc(item.date)}</td><td>${esc(formatBatteryRuntime(item.runtimeMinutes))}</td>`
    + `<td>${esc(item.note)}</td></tr>`;
}

/**
 * A unit page: its runtimes newest first with the latest runtime
 * prominent. A unit with no record says so plainly.
 */
export function batteryRuntimeHtml(list, unit) {
  const rows = runtimesForUnit(list, unit);
  if (rows.length === 0) return '<p>No runtime record for this unit.</p>';
  const heading = `<p><strong>Latest runtime: ${esc(formatBatteryRuntime(rows[0].runtimeMinutes))}</strong> `
    + `(as of ${esc(rows[0].date)}). ${rows.length} record${rows.length === 1 ? '' : 's'} recorded.</p>`;
  const body = rows.map(runtimeRowHtml).join('');
  return `${heading}<table><thead><tr><th>Test date</th><th>Measured runtime</th>`
    + '<th>Note</th></tr></thead><tbody>' + body + '</tbody></table>';
}

function csvCell(value) {
  let text = String(value ?? '');
  // Spreadsheet formula injection: a leading =, +, -, @, tab, or CR
  // cell is defused with a leading apostrophe, and CR quotes like LF
  // so a cell can never split into a second row.
  if (/^[=+\-@\t\r]/.test(text.replace(/^[\s\ufeff\u200b]+/, ''))) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV for a list of runtime records. */
export function batteryRuntimeCsv(list) {
  const rows = normalizeBatteryRuntimeList(list);
  const lines = ['id,unit,date,runtimeMinutes,note'];
  for (const item of rows) {
    lines.push([item.id, item.unit, item.date, item.runtimeMinutes, item.note].map(csvCell).join(','));
  }
  return lines.join('\n');
}

/** CSV filename for the log. */
export function batteryRuntimeFilename() {
  return 'battery-runtime.csv';
}
