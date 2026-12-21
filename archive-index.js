// Plan 200 (Plan 101-202) — Year-end archive index.
//
// Year-end packs, summaries, and archived records accumulate without
// an index, so finding last year's pack means searching through
// everything again. This module is that index: one entry per pack,
// with its year, pack kind, pack reference, location as entered,
// date archived, and note.
//
// Scope fence, stated plainly:
//   - This indexes packs only. It creates no pack and moves no record
//     by itself, and it never deletes, moves, or changes any archived
//     record, bill, or payment.
//   - It stores references only — a pack name and a location as
//     entered — never the pack's contents and never any bill,
//     payment, or customer record content.
//   - An entry with no pack reference is allowed and is rendered
//     plainly as missing ("Pack missing"), never silently filled in
//     with a neighbouring pack's name.
//   - It is NOT the Plan 187 retention policy module: that module
//     stores the rule for how long each kind is kept, while this
//     module only says where a year's pack can be found. The
//     retention policy module is neither read nor written here.
//   - It is import-free: the caller supplies every entry and the
//     module never reads storage, the clock, or the network, and
//     never mutates an input.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     refused, never mapped onto a neighbouring date).
//   - Years are whole years in 1900-2100, never mapped onto a
//     neighbouring year.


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
  return validArchiveDate(day) ? day : '';
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function validArchiveDate(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(urduDigits(value).trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) limit = 29;
  return day <= limit;
}

export function normalizeArchiveYear(value) {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'bigint') return value >= 0n && value <= 9999n ? Number(value) : null;
  if (typeof value === 'string') {
    const text = urduDigits(value).trim().replace(/^[+([{'"\s]+/, '').replace(/[)\]}'".,\s]+$/, '').replace(/[,\s]/g, '');
    if (/^\d{4}$/.test(text)) return Number(text);
  }
  return null;
}

export function normalizeArchiveEntry(raw) {
  try { return normalizeArchiveEntryInner(raw); } catch { return null; }
}
function normalizeArchiveEntryInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (statusOut(raw)) return null;
  const id = idText(raw.id);
  const year = normalizeArchiveYear(raw.year);
  const packKind = cleanText(raw.packKind);
  const dateArchived = canonicalDate(raw.dateArchived);
  if (!id || isPlaceholder(id) || year === null || year < 1900 || year > 2100 || !hasWord(packKind) || isPlaceholder(packKind) || !dateArchived) return null;
  const packReference = cleanText(raw.packReference);
  const location = cleanText(raw.location);
  const note = cleanText(raw.note);
  return {
    id,
    year,
    packKind,
    packReference: hasWord(packReference) && !isPlaceholder(packReference) ? packReference : '',
    location: isPlaceholder(location) ? '' : location,
    dateArchived,
    note: isPlaceholder(note) ? '' : note,
  };
}

function packKey(entry) {
  return entry.packReference ? JSON.stringify([entry.year, canonKey(entry.packKind), canonKey(entry.packReference)]) : '';
}

export function normalizeArchiveList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const packs = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeArchiveEntry(raw);
    if (!entry || seen.has(idKey(entry.id))) continue;
    const key = packKey(entry);
    if (key && packs.has(key)) continue;
    seen.add(idKey(entry.id));
    if (key) packs.add(key);
    out.push(entry);
  }
  return out;
}

export function findArchiveEntry(list, id) {
  const clean = idKey(id);
  if (!clean) return null;
  return normalizeArchiveList(list).find((entry) => idKey(entry.id) === clean) ?? null;
}

export function recordArchiveEntry(list, entry) {
  const clean = normalizeArchiveList(list);
  const next = normalizeArchiveEntry(entry);
  if (!next) return clean;
  if (clean.some((entry) => idKey(entry.id) === idKey(next.id))) return clean;
  if (packKey(next) && clean.some((entry) => packKey(entry) === packKey(next))) return clean;
  return [...clean, next];
}

export function removeArchiveEntry(list, id) {
  const clean = idKey(id);
  if (!clean) return normalizeArchiveList(list);
  return normalizeArchiveList(list).filter((entry) => idKey(entry.id) !== clean);
}

export function archiveEntriesSorted(list) {
  return normalizeArchiveList(list).sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    const ka = foldKey(a.packKind);
    const kb = foldKey(b.packKind);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

export function archiveByYear(list, year) {
  const want = normalizeArchiveYear(year);
  if (want === null) return [];
  return archiveEntriesSorted(list).filter((entry) => entry.year === want);
}

export function archiveByKind(list, kind) {
  if (!cleanText(kind)) return archiveEntriesSorted(list);
  const want = canonKey(kind);
  return archiveEntriesSorted(list).filter((entry) => canonKey(entry.packKind) === want);
}

export function archiveMissing(list) {
  return archiveEntriesSorted(list).filter((entry) => !entry.packReference);
}

export function archiveSummaryText(list) {
  const clean = normalizeArchiveList(list);
  if (!clean.length) return 'No archive entries logged.';
  const years = new Set(clean.map((entry) => entry.year)).size;
  const missing = clean.filter((entry) => !entry.packReference).length;
  const yearWord = years === 1 ? 'year' : 'years';
  if (!missing) return `${clean.length} archive ${clean.length === 1 ? 'entry' : 'entries'} across ${years} ${yearWord}, none missing.`;
  return `${clean.length} archive ${clean.length === 1 ? 'entry' : 'entries'} across ${years} ${yearWord}, ${missing} missing.`;
}

export function archiveText(entry) {
  const clean = normalizeArchiveEntry(entry);
  if (!clean) return '';
  const pack = clean.packReference ? clean.packReference : 'Pack missing';
  const location = clean.location ? ` · kept at ${clean.location}` : '';
  const note = clean.note ? ` — ${clean.note}` : '';
  return `${clean.year} · ${clean.packKind} · ${pack}${location} · archived ${clean.dateArchived}${note}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function archiveHtml(entry) {
  const clean = normalizeArchiveEntry(entry);
  if (!clean) return '';
  const pack = clean.packReference ? escapeHtml(clean.packReference) : 'Pack missing';
  const location = clean.location ? ` · kept at ${escapeHtml(clean.location)}` : '';
  const note = clean.note ? ` — ${escapeHtml(clean.note)}` : '';
  return `<p>${clean.year} · ${escapeHtml(clean.packKind)} · ${pack}${location} · archived ${escapeHtml(clean.dateArchived)}${note}</p>`;
}

export function archiveAllHtml(list) {
  return archiveEntriesSorted(list).map(archiveHtml).join('');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text.trimStart())) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function archiveCsv(list) {
  const rows = [['id', 'year', 'pack_kind', 'pack_reference', 'location', 'date_archived', 'note']];
  for (const entry of archiveEntriesSorted(list)) {
    rows.push([entry.id, entry.year, entry.packKind, entry.packReference, entry.location, entry.dateArchived, entry.note]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function archiveFilename() {
  return 'archive-index.csv';
}
