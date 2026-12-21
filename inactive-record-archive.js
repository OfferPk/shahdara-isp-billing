// Inactive record archive note (Plan 349): one note per inactive record,
// so records of long-gone customers and closed matters stop cluttering
// every live list. A note names the record reference, the reason it is
// inactive, the archive date, the archiver, and the retrieval reference.
// It archives a record's listing status only, under the shop retention
// policy, and it never deletes anything: an archived record leaves live
// lists but stays retrievable by reference, and its history stays intact
// and visible. The note only records the archive: it never deletes any
// customer, bill, or payment record, and it never changes any of them.
// Inputs are never mutated, and the module never reads storage, the
// clock, the network, or the page.

const INACTIVE_RECORD_ARCHIVE_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isInactiveRecordArchiveLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validInactiveRecordArchiveDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12) return false;
  let lastDay = INACTIVE_RECORD_ARCHIVE_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isInactiveRecordArchiveLeapYear(year)) lastDay = 29;
  return day >= 1 && day <= lastDay;
}

function cleanInactiveRecordArchiveText(value) {
  return cleanField(value);
}

const PLACEHOLDER_KEYS = new Set(['unknown', 'na', 'none', 'null', 'undefined', 'tbd', 'notset', 'notavailable', 'namaloom', 'untitled', 'missing', 'blank', 'empty', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const PLACEHOLDER_WORDS = new Set(['unknown', 'no', 'not', 'none', 'na', 'available', 'untitled', 'missing', 'blank', 'empty', 'pack', 'place', 'name', 'person', 'ref', 'reference', 'record', 'note', 'reason', 'set', 'tbd', 'null', 'undefined', 'namaloom', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function foldDigits(value) {
  return value.normalize('NFKC').replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));
}
function cleanField(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.normalize('NFKC')
    .replace(/[\u0640\u00AD\u061C\u2060\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180D\u206A-\u206F\uFE00-\uFE0F\uFFF0-\uFFF8]/g, '')
    .replace(/[\u{E0100}-\u{E01EF}]/gu, '')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const key = cleaned.normalize('NFD').replace(/[\u0300-\u036F\u064B-\u0652\u0670]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (!key || PLACEHOLDER_KEYS.has(key)) return '';
  const words = cleaned.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const compound = words.length > 1 && words.every((w) => PLACEHOLDER_WORDS.has(w))
    && words.some((w) => ['unknown', 'no', 'not', 'untitled', 'missing', 'none', 'na'].includes(w));
  return compound ? '' : cleaned;
}
function idField(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? String(value) : '';
  if (typeof value === 'bigint') return value >= 0n ? String(value) : '';
  return cleanField(value);
}
function canonKey(value) {
  return foldDigits(cleanField(value)).normalize('NFD').replace(/[\u0300-\u036F\u064B-\u0652\u0670]/g, '').toLowerCase()
    .replace(/^[#\s]+/, '')
    .replace(/[\s#._+()\[\]{}'"`\/:;,]/g, '')
    .replace(/\d+/g, (n) => n.replace(/^0+(?=\d)/, ''));
}
function canonicalArchiveDate(value) {
  if (typeof value !== 'string') return '';
  const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:\s*(?:Z|[+-]\d{2}:?\d{2}))?)?$/.exec(foldDigits(value.trim()));
  if (!m) return '';
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] || 0) > 59)) return '';
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  return validInactiveRecordArchiveDay(day) ? day : '';
}
function statusOut(raw) {
  const statusText = typeof raw.status === 'string' ? raw.status : raw.state;
  const status = typeof statusText === 'string'
    ? statusText.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') : '';
  if (['deleted', 'cancelled', 'canceled', 'optout', 'optedout', 'removed', 'void', 'voided', 'trashed', 'mergedinto', 'merged'].includes(status)) return true;
  for (const at of [raw.deletedAt, raw.removedAt, raw.cancelledAt]) {
    if (at === true) return true;
    if (typeof at === 'string' && /\d/.test(at) && cleanField(at)) return true;
  }
  for (const flag of [raw.deleted, raw.optOut, raw.optedOut, raw.cancelled, raw.isDeleted, raw.isRemoved, raw.isCancelled]) {
    if (flag === true || flag === 1) return true;
    if (typeof flag === 'string' && ['true', 'yes', 'on', '1', '\u06C1\u0627\u06BA'].includes(flag.trim().toLowerCase())) return true;
  }
  return false;
}
function cleanName(value) {
  const cleaned = cleanField(value);
  return cleaned.length < 2 ? '' : cleaned;
}
function csvGuard(value) {
  const s = String(value ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}


export function normalizeInactiveRecordArchive(raw) {
  try { return normalizeInactiveRecordArchiveInner(raw); } catch { return null; }
}
function normalizeInactiveRecordArchiveInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (statusOut(raw)) return null;
  const id = idField(raw.id);
  const recordRef = idField(raw.recordRef);
  const reasonInactive = cleanInactiveRecordArchiveText(raw.reasonInactive);
  const archiveDate = canonicalArchiveDate(raw.archiveDate);
  const archiver = cleanName(raw.archiver);
  const retrievalRef = idField(raw.retrievalRef);
  if (!id) return null;
  if (!recordRef) return null;
  if (!reasonInactive) return null;
  if (!validInactiveRecordArchiveDay(archiveDate)) return null;
  if (!archiver) return null;
  return {
    id,
    recordRef,
    reasonInactive,
    archiveDate,
    archiver,
    retrievalRef,
  };
}

export function normalizeInactiveRecordArchiveList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenRefs = new Set();
  for (const raw of list) {
    const clean = normalizeInactiveRecordArchive(raw);
    if (!clean) continue;
    const refKey = canonKey(clean.recordRef);
    if (seenIds.has(canonKey(clean.id)) || seenRefs.has(refKey)) continue;
    seenIds.add(canonKey(clean.id));
    seenRefs.add(refKey);
    out.push(clean);
  }
  return out;
}

export function recordInactiveRecordArchive(list, note) {
  const known = normalizeInactiveRecordArchiveList(list);
  const clean = normalizeInactiveRecordArchive(note);
  if (!clean) return known;
  if (known.some((item) => canonKey(item.id) === canonKey(clean.id))) return known;
  if (known.some((item) => canonKey(item.recordRef) === canonKey(clean.recordRef))) return known;
  return [...known, clean];
}

export function inactiveRecordArchiveFor(list, recordRef) {
  const known = normalizeInactiveRecordArchiveList(list);
  const wanted = canonKey(idField(recordRef));
  if (!wanted) return null;
  const match = known.find((item) => canonKey(item.recordRef) === wanted);
  return match || null;
}

export function inactiveRecordArchiveRetrievable(list, recordRef) {
  return inactiveRecordArchiveFor(list, recordRef);
}

function inactiveRecordArchiveCompare(a, b) {
  if (a.archiveDate !== b.archiveDate) return a.archiveDate < b.archiveDate ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function inactiveRecordArchives(list) {
  const known = normalizeInactiveRecordArchiveList(list);
  return [...known].sort(inactiveRecordArchiveCompare);
}

function normalizeInactiveRecordArchiveRefList(value) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;\t\r\n]+/) : [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const text = idField(item);
    if (!text) continue;
    const key = canonKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

export function inactiveRecordArchiveLiveRecords(list, refs) {
  const known = normalizeInactiveRecordArchiveList(list);
  const archived = new Set(known.map((item) => canonKey(item.recordRef)));
  return normalizeInactiveRecordArchiveRefList(refs).filter((ref) => !archived.has(canonKey(ref)));
}

function normalizeInactiveRecordArchiveRecord(raw) {
  try { return normalizeInactiveRecordArchiveRecordInner(raw); } catch { return null; }
}
function normalizeInactiveRecordArchiveRecordInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const reference = idField(raw.reference);
  if (!reference) return null;
  const history = [];
  const seenHistory = new Set();
  if (Array.isArray(raw.history)) {
    for (const entry of raw.history) {
      try {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const text = cleanInactiveRecordArchiveText(entry.text);
        if (!text) continue;
        const date = canonicalArchiveDate(entry.date);
        if (!date) continue;
        const historyKey = `${date}|${text.normalize('NFD').replace(/[\u0300-\u036F\u064B-\u0652\u0670]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')}`;
        if (seenHistory.has(historyKey)) continue;
        seenHistory.add(historyKey);
        history.push({ date, text });
      } catch { continue; }
    }
  }
  return { reference, history };
}

export function inactiveRecordArchiveHistory(note, records) {
  const clean = normalizeInactiveRecordArchive(note);
  if (!clean) return null;
  const supplied = Array.isArray(records) ? records.map(normalizeInactiveRecordArchiveRecord).filter(Boolean) : [];
  const found = supplied.find((record) => canonKey(record.reference) === canonKey(clean.recordRef));
  if (!found) return null;
  const history = [...found.history].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
  });
  return {
    recordRef: clean.recordRef,
    reasonInactive: clean.reasonInactive,
    archiveDate: clean.archiveDate,
    retrievalRef: clean.retrievalRef,
    history,
  };
}

export function inactiveRecordArchiveCountsAll(list) {
  const known = normalizeInactiveRecordArchiveList(list);
  const archived = new Set(known.map((item) => canonKey(item.recordRef)));
  return { notes: known.length, archived: archived.size };
}

export function inactiveRecordArchiveSummaryText(list) {
  const counts = inactiveRecordArchiveCountsAll(list);
  if (counts.notes === 0) return 'No inactive records archived.';
  return `${counts.notes} archive note${counts.notes === 1 ? '' : 's'} recorded, ${counts.archived} record${counts.archived === 1 ? '' : 's'} archived, none deleted.`;
}

export function inactiveRecordArchiveText(note) {
  const clean = normalizeInactiveRecordArchive(note);
  if (!clean) return '';
  const retrieval = clean.retrievalRef ? `, retrieval reference: ${clean.retrievalRef}` : ', no retrieval reference recorded';
  return `${clean.archiveDate} — ${clean.recordRef} archived by ${clean.archiver}, reason: ${clean.reasonInactive}${retrieval}.`;
}

function escapeInactiveRecordArchiveHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function inactiveRecordArchivesHtml(list) {
  const items = inactiveRecordArchives(list).map((item) => `<li>${escapeInactiveRecordArchiveHtml(inactiveRecordArchiveText(item))} Kept as archived, never deleted.</li>`).join('');
  return `<ul>${items}</ul>`;
}

export function inactiveRecordArchiveLiveHtml(list, refs) {
  const live = inactiveRecordArchiveLiveRecords(list, refs);
  const items = live.map((ref) => `<li>${escapeInactiveRecordArchiveHtml(ref)}</li>`).join('');
  return `<ul>${items}</ul>`;
}

function inactiveRecordArchiveCsvCell(value) {
  const text = csvGuard(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function inactiveRecordArchiveCsv(list) {
  const known = inactiveRecordArchives(list);
  const header = ['id', 'recordRef', 'reasonInactive', 'archiveDate', 'archiver', 'retrievalRef'];
  const lines = [header.map(inactiveRecordArchiveCsvCell).join(',')];
  for (const item of known) {
    lines.push([
      item.id,
      item.recordRef,
      item.reasonInactive,
      item.archiveDate,
      item.archiver,
      item.retrievalRef,
    ].map(inactiveRecordArchiveCsvCell).join(','));
  }
  return lines.join('\n');
}

export function inactiveRecordArchiveFilename() {
  return 'inactive-record-archive-notes.csv';
}
