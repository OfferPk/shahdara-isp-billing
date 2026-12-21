// Plan 321 (Plan 203-350) — Archive retrieval log.
//
// Archived material is taken out and nobody records who
// retrieved it or why, so an archive can go missing without
// a trace. This module adds only the missing piece: one
// retrieval record per archive taken out — the archive
// reference, who retrieved it, the date out, the date
// returned, and the reason — so unreturned retrievals stay
// visible on an open list by age until the item comes back.
//
// What this module is NOT, stated plainly:
//   - It is not the year-end archive index (Plan 200),
//     which indexes what is archived at year end. That
//     index already exists and is neither read nor
//     rewritten here; this module logs retrievals only.
//   - It is not the retention policy (Plan 187), which
//     says how long material is kept. That policy already
//     exists and is neither read nor rewritten here; a
//     retrieval never changes how long anything is kept.
//   - It is not the seasonal comparison view (Plan 320),
//     which compares monthly figures across seasons.
//     That view already exists and is neither read nor
//     rewritten here; retrievals carry no figures.
//   - It is not the export verification checklist
//     (Plan 315), which checks an export before it is
//     shared. That checklist already exists and is
//     neither read nor rewritten here; a retrieval is a
//     physical take-out, not an export.
//   - It is not a bill, payment, or customer change.
//     Recording or returning a retrieval never changes
//     any archived record, bill, or payment: the log
//     only notes that an archive went out and came back.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies
//     every record, and the module never reads storage,
//     the clock, or the network, and never mutates an
//     input.
//   - A record with no id, no archive reference, no
//     retriever in plain words, no strict date out, or
//     no reason is refused outright, as is a return date
//     that is not a strict date or that falls before the
//     date out. Unknown fields are dropped, so a record
//     can never grow a bill, payment, or customer field.
//   - Returning an item only sets its return date; it
//     changes nothing else about the record, and a
//     returned item can never be returned a second time.
//   - A duplicate id is never rewritten: the first
//     record stays.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];


function urduDigits(value) {
  return String(value).normalize('NFKC')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u0640\u00AD\u061C\u2060\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180D\u206A-\u206F\uFE00-\uFE0F\uFFF0-\uFFF8]/g, '')
    .replace(/[\u{E0100}-\u{E01EF}]/gu, '')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PLACEHOLDER_KEYS = new Set(['unknown', 'na', 'none', 'null', 'undefined', 'tbd', 'notset', 'notavailable', 'namaloom', 'untitled', 'missing', 'blank', 'empty', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const PLACEHOLDER_WORDS = new Set(['unknown', 'no', 'not', 'none', 'na', 'available', 'untitled', 'missing', 'blank', 'empty', 'pack', 'place', 'name', 'person', 'ref', 'reference', 'record', 'note', 'reason', 'set', 'tbd', 'null', 'undefined', 'namaloom', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function alnumKey(value) {
  return cleanText(value).normalize('NFD').replace(/[\u0300-\u036F\u064B-\u0652\u0670]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}
function isPlaceholder(value) {
  const text = cleanText(value);
  if (!/[\p{L}\p{N}]/u.test(text) || PLACEHOLDER_KEYS.has(alnumKey(text))) return true;
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.length > 1 && words.every((w) => PLACEHOLDER_WORDS.has(w))
    && words.some((w) => ['unknown', 'no', 'not', 'untitled', 'missing', 'none', 'na'].includes(w));
}
function canonKey(value) {
  return urduDigits(cleanText(value)).normalize('NFD').replace(/[\u0300-\u036F\u064B-\u0652\u0670]/g, '').toLowerCase()
    .replace(/^[#\s]+/, '')
    .replace(/[\s#._+()\[\]{}'"`\/:;,]/g, '')
    .replace(/\d+/g, (n) => n.replace(/^0+(?=\d)/, ''));
}

function idText(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return String(value);
  if (typeof value === 'bigint' && value >= 0n) return String(value);
  return cleanText(value);
}

function foldKey(value) {
  return cleanText(value).toLowerCase();
}

function idKey(value) {
  return canonKey(idText(value));
}

function hasWord(value) {
  return /[\p{L}\p{N}]/u.test(value);
}

function statusOut(raw) {
  const status = alnumKey(typeof raw.status === 'string' ? raw.status : raw.state);
  if (['deleted', 'cancelled', 'canceled', 'optout', 'optedout', 'removed', 'void', 'voided', 'trashed', 'mergedinto', 'merged'].includes(status)) return true;
  for (const at of [raw.deletedAt, raw.removedAt, raw.cancelledAt]) {
    if (at === true) return true;
    if (typeof at === 'string' && /\d/.test(at) && !isPlaceholder(at)) return true;
  }
  for (const flag of [raw.deleted, raw.optOut, raw.optedOut, raw.cancelled, raw.isDeleted, raw.isRemoved, raw.isCancelled]) {
    if (flag === true || flag === 1) return true;
    if (typeof flag === 'string' && ['true', 'yes', 'on', '1', '\u06C1\u0627\u06BA'].includes(alnumKey(flag))) return true;
  }
  return false;
}

/** Canonical YYYY-MM-DD from Urdu digits or a valid datetime, or ''. */
function canonicalDate(value) {
  if (typeof value !== 'string') return '';
  const text = urduDigits(value).trim();
  const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:\s*(?:Z|[+-]\d{2}:?\d{2}))?)?$/.exec(text);
  if (!m) return '';
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] || 0) > 59)) return '';
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  return validArchiveRetrievalDay(day) ? day : '';
}

function text(value) {
  return cleanText(value);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or false. */
export function validArchiveRetrievalDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(urduDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

/** Day number for a strict date, by integer arithmetic only. */
function dayNumber(value) {
  const parts = value.split('-').map(Number);
  let year = parts[0];
  const month = parts[1];
  const day = parts[2];
  year -= month <= 2 ? 1 : 0;
  const era = Math.floor(year / 400);
  const yearOfEra = year - era * 400;
  const monthShifted = month > 2 ? month - 3 : month + 9;
  const dayOfYear = Math.floor((153 * monthShifted + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/**
 * One archive retrieval record, or null when half-formed.
 * A record needs an id, an archive reference, a retriever
 * in plain words, a strict date out, and a reason. The
 * return date is empty while the item is still out; when
 * present it must be a strict date on or after the date
 * out. Unknown fields are dropped; the input is never
 * mutated.
 */
export function normalizeArchiveRetrieval(raw) {
  try { return normalizeArchiveRetrievalInner(raw); } catch { return null; }
}
function normalizeArchiveRetrievalInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (statusOut(raw)) return null;
  const id = idText(raw.id);
  const archiveRef = idText(raw.archiveRef);
  const retrievedBy = text(raw.retrievedBy);
  const dateOut = canonicalDate(raw.dateOut);
  const reason = text(raw.reason);
  if (!id || isPlaceholder(id)) return null;
  if (!hasWord(archiveRef) || isPlaceholder(archiveRef)) return null;
  if (!hasWord(retrievedBy) || isPlaceholder(retrievedBy)) return null;
  if (!dateOut) return null;
  if (!hasWord(reason) || isPlaceholder(reason)) return null;
  const returnedText = text(raw.dateReturned);
  const stillOut = ['notreturned', 'stillout', 'pending', 'awaited', 'awaitingreturn', 'notyetreturned'].includes(alnumKey(returnedText));
  const dateReturned = returnedText && !isPlaceholder(returnedText) && !stillOut ? canonicalDate(raw.dateReturned) : '';
  if (returnedText && !isPlaceholder(returnedText) && !stillOut && !dateReturned) return null;
  if (dateReturned && dayNumber(dateReturned) < dayNumber(dateOut)) return null;
  return { id, archiveRef, retrievedBy, dateOut, dateReturned, reason };
}

/** Normalised retrieval records only; a duplicate id is never rewritten, the first stays. */
function retrievalKey(record) {
  return JSON.stringify([canonKey(record.archiveRef), alnumKey(record.retrievedBy), record.dateOut, record.dateReturned, alnumKey(record.reason)]);
}

export function normalizeArchiveRetrievalList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const exact = new Set();
  const out = [];
  for (const raw of list) {
    const record = normalizeArchiveRetrieval(raw);
    if (!record || seen.has(idKey(record.id)) || exact.has(retrievalKey(record))) continue;
    seen.add(idKey(record.id));
    exact.add(retrievalKey(record));
    out.push(record);
  }
  return out;
}

export function findArchiveRetrieval(list, id) {
  const clean = normalizeArchiveRetrievalList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((record) => idKey(record.id) === wanted) ?? null;
}

/**
 * Record a retrieval. Refused when half-formed or when its
 * id is already recorded — the first record for an id
 * always stays.
 */
export function recordArchiveRetrieval(list, raw) {
  const clean = normalizeArchiveRetrievalList(list);
  const record = normalizeArchiveRetrieval(raw);
  if (!record) return clean;
  if (clean.some((item) => idKey(item.id) === idKey(record.id))) return clean;
  if (clean.some((item) => retrievalKey(item) === retrievalKey(record))) return clean;
  return [...clean, record];
}

export function removeArchiveRetrieval(list, id) {
  const clean = normalizeArchiveRetrievalList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((record) => idKey(record.id) !== wanted);
}

/**
 * Mark a retrieval returned on a strict date. Refused when
 * the record is missing, already returned, or the return
 * date is not a strict date on or after the date out.
 * Returning changes only the return date of that record.
 */
export function returnArchiveItem(list, id, dateReturned) {
  const clean = normalizeArchiveRetrievalList(list);
  const wanted = idKey(id);
  const returnedOn = canonicalDate(dateReturned);
  if (!wanted) return clean;
  if (!returnedOn) return clean;
  return clean.map((record) => {
    if (idKey(record.id) !== wanted) return record;
    if (record.dateReturned) return record;
    if (dayNumber(returnedOn) < dayNumber(record.dateOut)) return record;
    return { ...record, dateReturned: returnedOn };
  });
}

/** Whole days between the date out and a strict as-of date, or null when either date is not strict. */
export function archiveRetrievalDaysOut(record, asOf) {
  const clean = normalizeArchiveRetrieval(record);
  if (!clean) return null;
  const asOfDay = canonicalDate(asOf);
  if (!asOfDay) return null;
  const days = dayNumber(asOfDay) - dayNumber(clean.dateOut);
  return days < 0 ? null : days;
}

/** Unreturned retrievals, oldest out first, so the longest-out item is at the top. */
export function archiveRetrievalOpen(list) {
  const clean = normalizeArchiveRetrievalList(list);
  return clean
    .filter((record) => !record.dateReturned)
    .sort((a, b) => {
      if (a.dateOut !== b.dateOut) return a.dateOut < b.dateOut ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** Returned retrievals, most recently returned first. */
export function archiveRetrievalReturned(list) {
  const clean = normalizeArchiveRetrievalList(list);
  return clean
    .filter((record) => record.dateReturned)
    .sort((a, b) => {
      if (a.dateReturned !== b.dateReturned) return a.dateReturned < b.dateReturned ? 1 : -1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** Retrieval records for one archive reference, in date-out order; the match is case-insensitive. */
export function archiveRetrievalsForRef(list, archiveRef) {
  if (isPlaceholder(idText(archiveRef))) return [];
  const wanted = canonKey(idText(archiveRef));
  if (!wanted) return [];
  return normalizeArchiveRetrievalList(list)
    .filter((record) => canonKey(record.archiveRef) === wanted)
    .sort((a, b) => {
      if (a.dateOut !== b.dateOut) return a.dateOut < b.dateOut ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** Plain-words summary: how many are still out and how many have come back. */
export function archiveRetrievalSummaryText(list) {
  const clean = normalizeArchiveRetrievalList(list);
  if (!clean.length) return 'No archive retrievals recorded.';
  const open = archiveRetrievalOpen(clean);
  const totalWord = clean.length === 1 ? '1 archive retrieval recorded' : `${clean.length} archive retrievals recorded`;
  const openWord = open.length === 1 ? '1 retrieval still out' : `${open.length} retrievals still out`;
  const backWord =
    clean.length - open.length === 1 ? '1 returned' : `${clean.length - open.length} returned`;
  return `${totalWord}: ${openWord}, ${backWord}.`;
}

/** One line naming a retrieval, for lists and messages. */
export function archiveRetrievalEntryText(record) {
  const clean = normalizeArchiveRetrieval(record);
  if (!clean) return '';
  const status = clean.dateReturned
    ? `returned ${clean.dateReturned}`
    : 'still out';
  return `${clean.dateOut} — ${clean.archiveRef} taken out by ${clean.retrievedBy} (${clean.reason}), ${status}.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function archiveRetrievalEntryHtml(record, asOf) {
  const clean = normalizeArchiveRetrieval(record);
  if (!clean) return '';
  const days = archiveRetrievalDaysOut(clean, asOf);
  const age = days === null ? '' : ` — out ${days} day${days === 1 ? '' : 's'}`;
  return `<li>${escapeHtml(archiveRetrievalEntryText(clean))}${escapeHtml(age)}</li>`;
}

/** The open list by age, oldest out first; an empty list says so plainly. */
export function archiveRetrievalOpenHtml(list, asOf) {
  const open = archiveRetrievalOpen(list);
  if (!open.length) return '<p>No archive retrievals are still out.</p>';
  return `<ul>${open.map((record) => archiveRetrievalEntryHtml(record, asOf)).join('')}</ul>`;
}

export function archiveRetrievalAllHtml(list, asOf) {
  const clean = normalizeArchiveRetrievalList(list);
  if (!clean.length) return '<p>No archive retrievals recorded.</p>';
  const sorted = [...clean].sort((a, b) => {
    if (a.dateOut !== b.dateOut) return a.dateOut < b.dateOut ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return `<ul>${sorted.map((record) => archiveRetrievalEntryHtml(record, asOf)).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(cell.trimStart())) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function archiveRetrievalCsv(list) {
  const clean = normalizeArchiveRetrievalList(list);
  const sorted = [...clean].sort((a, b) => {
    if (a.dateOut !== b.dateOut) return a.dateOut < b.dateOut ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const header = ['id', 'archive_ref', 'retrieved_by', 'date_out', 'date_returned', 'reason'].join(',');
  const rows = sorted.map((record) =>
    [record.id, record.archiveRef, record.retrievedBy, record.dateOut, record.dateReturned, record.reason]
      .map(csvCell)
      .join(','),
  );
  return [header, ...rows].join('\n');
}

export function archiveRetrievalFilename() {
  return 'archive-retrievals.csv';
}
