// Plan 325 (Plan 203-350) — Data entry error log.
//
// Wrong entries (a mistyped amount, a wrong customer
// picked) are corrected and forgotten, so the same
// mistake repeats. This module adds only the missing
// piece: one error record per data entry error — the
// record affected, the error type, the date found, and
// the correction reference it links to — so errors list
// by type with counts over a period, and each error
// links to its correction.
//
// What this module is NOT, stated plainly:
//   - It is not the billing error correction workflow
//     (Plan 109), which is for bill errors specifically.
//     That workflow already exists and is neither read
//     nor rewritten here; this log only records that an
//     entry error happened and which correction it
//     links to, it never corrects a bill itself.
//   - It is not a print template register (Plan 324),
//     which records which template version a printout
//     uses. That register already exists and is neither
//     read nor rewritten here; an error record is about
//     a wrong entry, never about a template version.
//   - It is not a record duplication check (Plan 326),
//     which lists suspected duplicate records for
//     operator review. That check is a different plan
//     and is not implemented here; this log records
//     entry errors only, it never checks for, merges,
//     or deletes duplicates.
//   - It is not a bill, payment, or customer change.
//     Logging an error never changes any bill,
//     payment, or customer record by itself: the log
//     only lists errors and their corrections.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies
//     every record, and the module never reads storage,
//     the clock, or the network, and never mutates an
//     input.
//   - A record with no id, no record affected, no
//     strict date found, or no correction reference is
//     refused outright. Unknown fields are dropped, so
//     a record can never grow a bill, payment, or
//     customer field.
//   - A duplicate id is never rewritten: the first
//     record stays.
//   - The error type folds to a short fixed list of
//     plain words; anything unknown reads as other.
//   - Counts over a period are computed from the same
//     records they report on, and a bad period returns
//     null, never a guessed count.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const ERROR_TYPES = [
  'wrong amount',
  'wrong customer',
  'wrong date',
  'wrong package',
  'wrong mohalla',
  'other',
];

const PLACEHOLDERS = new Set(['', 'n/a', 'na', '-', '--', 'not set', 'unknown', 'none', 'null', 'nil', 'tbd', '?', '.']);

function text(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

function isPlaceholder(value) {
  const clean = text(value).replace(/\u0640/g, '').toLowerCase();
  if (/^[\u2014\u2013-]+$/.test(clean)) return true;
  const folded = clean.replace(/[._]+/g, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[!?]+$/, '').trim();
  return PLACEHOLDERS.has(clean) || PLACEHOLDERS.has(folded) || folded === 'n a';
}

function canonicalKey(clean) {
  const digits = clean.replace(/,/g, '');
  return /^\d+$/.test(digits) ? digits.replace(/^0+(?=\d)/, '') : clean.toLowerCase();
}

function idText(value) {
  const clean = typeof value === 'number' && Number.isFinite(value) ? String(value) : text(value);
  if (isPlaceholder(clean)) return '';
  return canonicalKey(clean) === '0' ? '' : clean;
}

function idKey(value) {
  return canonicalKey(idText(value));
}

function normalizeDay(value) {
  const clean = foldDigits(text(value));
  const match = /^(\d{4})[-\/](\d{2})[-\/](\d{2})(?:[T ].*)?$/.exec(clean);
  if (!match) return '';
  const day = `${match[1]}-${match[2]}-${match[3]}`;
  const year = Number(match[1]);
  return year >= 1900 && year <= 2100 && validDataEntryErrorDay(day) ? day : '';
}

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or false. */
export function validDataEntryErrorDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

/** Fold an error type to the fixed plain-words list; anything unknown reads as other. */
export function foldDataEntryErrorType(value) {
  const clean = text(value).replace(/\u0640/g, '').toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[!?.]+$/, '').trim();
  return ERROR_TYPES.includes(clean) ? clean : 'other';
}

/**
 * One data entry error record, or null when
 * half-formed. A record needs an id, the record
 * affected in plain words, a strict date found, and
 * a correction reference linking it to its correction.
 * The error type folds to the fixed list (missing or
 * unknown reads as other). Who found it and a short
 * note are optional plain words. Unknown fields are
 * dropped; the input is never mutated.
 */
export function normalizeDataEntryError(raw) {
  try { return normalizeDataEntryErrorInner(raw); } catch { return null; }
}

function normalizeDataEntryErrorInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = idText(raw.id);
  const recordAffected = text(raw.recordAffected);
  const dateFound = normalizeDay(raw.dateFound);
  const correctionRef = text(raw.correctionRef);
  if (!id) return null;
  if (!recordAffected || isPlaceholder(recordAffected)) return null;
  if (!dateFound) return null;
  if (!correctionRef || isPlaceholder(correctionRef)) return null;
  const foundBy = text(raw.foundBy);
  const note = text(raw.note);
  return {
    id,
    recordAffected,
    errorType: foldDataEntryErrorType(raw.errorType),
    dateFound,
    correctionRef,
    foundBy: isPlaceholder(foundBy) ? '' : foundBy,
    note: isPlaceholder(note) ? '' : note,
  };
}

/** Normalised data entry error records only; a duplicate id is never rewritten, the first stays. */
export function normalizeDataEntryErrorList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const clean = normalizeDataEntryError(raw);
    if (!clean) continue;
    if (seen.has(idKey(clean.id))) continue;
    seen.add(idKey(clean.id));
    out.push(clean);
  }
  return out;
}

/** Find one record by id, or null. */
export function findDataEntryError(list, id) {
  const clean = normalizeDataEntryErrorList(list);
  return clean.find((entry) => idKey(entry.id) === idKey(id) && idKey(id)) ?? null;
}

/** Record one error; a half-formed record or a duplicate id leaves the list unchanged. */
export function recordDataEntryError(list, raw) {
  const clean = normalizeDataEntryErrorList(list);
  const entry = normalizeDataEntryError(raw);
  if (!entry) return clean;
  if (clean.some((item) => idKey(item.id) === idKey(entry.id))) return clean;
  const sameError = (item) => item.recordAffected.toLowerCase() === entry.recordAffected.toLowerCase()
    && item.errorType === entry.errorType && item.dateFound === entry.dateFound
    && item.correctionRef.toLowerCase() === entry.correctionRef.toLowerCase();
  if (clean.some(sameError)) return clean;
  return [...clean, entry];
}

/** Remove one record by id; removing a missing id leaves the list unchanged. */
export function removeDataEntryError(list, id) {
  const clean = normalizeDataEntryErrorList(list);
  const wanted = idKey(id);
  if (!wanted || !clean.some((entry) => idKey(entry.id) === wanted)) return clean;
  return clean.filter((entry) => idKey(entry.id) !== wanted);
}

/** Errors of one type, folded first, newest date found first, then id A-Z. */
export function dataEntryErrorsForType(list, type) {
  const wanted = foldDataEntryErrorType(type);
  return normalizeDataEntryErrorList(list)
    .filter((entry) => entry.errorType === wanted)
    .sort((a, b) => (a.dateFound < b.dateFound ? 1 : a.dateFound > b.dateFound ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Error types present in the list, A-Z. */
export function dataEntryErrorTypes(list) {
  return [...new Set(normalizeDataEntryErrorList(list).map((entry) => entry.errorType))].sort();
}

/**
 * Counts by error type over a period, inclusive of both
 * ends. Returns null for a bad period (a date that is
 * not a strict calendar date, or a start after the
 * end), never a guessed count. Types with no error in
 * the period are left out.
 */
export function dataEntryErrorCountsByType(list, from, to) {
  const fromDay = normalizeDay(from);
  const toDay = normalizeDay(to);
  if (!fromDay || !toDay) return null;
  if (fromDay > toDay) return null;
  const counts = {};
  for (const entry of normalizeDataEntryErrorList(list)) {
    if (entry.dateFound < fromDay || entry.dateFound > toDay) continue;
    counts[entry.errorType] = (counts[entry.errorType] ?? 0) + 1;
  }
  return Object.keys(counts)
    .sort()
    .map((errorType) => ({ errorType, count: counts[errorType] }));
}

/** Plain-words summary of the whole log. */
export function dataEntryErrorSummaryText(list) {
  const clean = normalizeDataEntryErrorList(list);
  if (!clean.length) return 'No data entry errors logged.';
  const counts = dataEntryErrorCountsByType(list, '1900-01-01', '2100-12-31') ?? [];
  const parts = counts.map((row) => `${row.count} ${row.errorType}`);
  const noun = clean.length === 1 ? 'data entry error' : 'data entry errors';
  return `${clean.length} ${noun} logged: ${parts.join(', ')}.`;
}

/** One error as one plain-words line, naming its correction link. */
export function dataEntryErrorEntryText(entry) {
  const clean = normalizeDataEntryError(entry);
  if (!clean) return '';
  const who = clean.foundBy ? `, found by ${clean.foundBy}` : '';
  const note = clean.note ? ` — ${clean.note}` : '';
  return `${clean.dateFound}: ${clean.errorType} on ${clean.recordAffected} (correction ${clean.correctionRef})${who}${note}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** One error as one HTML list item, with user text escaped. */
export function dataEntryErrorEntryHtml(entry) {
  const clean = normalizeDataEntryError(entry);
  if (!clean) return '';
  return `<li>${escapeHtml(dataEntryErrorEntryText(clean))}</li>`;
}

/** Errors grouped by type A-Z, each group a heading with its errors newest first. */
export function dataEntryErrorsByTypeHtml(list) {
  const clean = normalizeDataEntryErrorList(list);
  if (!clean.length) return '<p>No data entry errors logged.</p>';
  return dataEntryErrorTypes(clean)
    .map((errorType) => {
      const items = dataEntryErrorsForType(clean, errorType)
        .map((entry) => dataEntryErrorEntryHtml(entry))
        .join('');
      return `<h4>${escapeHtml(errorType)}</h4><ul>${items}</ul>`;
    })
    .join('');
}

/** The whole log as HTML: summary plus errors grouped by type. */
export function dataEntryErrorAllHtml(list) {
  const clean = normalizeDataEntryErrorList(list);
  return `<p>${escapeHtml(dataEntryErrorSummaryText(clean))}</p>${dataEntryErrorsByTypeHtml(clean)}`;
}

function csvCell(value) {
  let clean = String(value ?? '');
  const stripped = clean.replace(/^[\s\t]+/, '');
  if (/^[=+@|%]/.test(stripped) && !/^\+?\d[\d\s-]*$/.test(stripped)) clean = `'${stripped}`;
  else if (/^-/.test(stripped) && !/^-\d+(\.\d+)?$/.test(stripped)) clean = `'${stripped}`;
  return /[",\n]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
}

/** The whole log as CSV text, one row per error. */
export function dataEntryErrorCsv(list) {
  const clean = normalizeDataEntryErrorList(list);
  const header = 'id,record affected,error type,date found,correction reference,found by,note';
  const rows = clean.map((entry) =>
    [
      entry.id,
      entry.recordAffected,
      entry.errorType,
      entry.dateFound,
      entry.correctionRef,
      entry.foundBy,
      entry.note,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...rows].join('\n');
}

/** CSV filename for the log. */
export function dataEntryErrorFilename() {
  return 'data-entry-errors.csv';
}
