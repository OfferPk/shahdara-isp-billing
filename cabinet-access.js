// Plan 250 (Plan 203-350) — Field cabinet key access note.
//
// Field cabinets are opened by different people, but there was no
// note of who opened which cabinet and when, so a cabinet left
// unlocked or disturbed could not be traced. This module adds only
// the missing piece: one access note per field cabinet opening —
// the cabinet reference, the date, who opened it, the reason, and
// whether it was confirmed locked again.
//
// The fences, stated plainly:
//   - This records field cabinet openings only. It does not
//     replace the shop keys register (Plan 196), which covers
//     shop keys: no shop key record is read nor rewritten here,
//     and this module imports nothing.
//   - It is not an inspection record: the pole and cabinet
//     inspection round records inspection results, and no
//     inspection record is read nor rewritten here. A note names
//     a cabinet by reference only and changes no cabinet,
//     inspection, or route record.
//   - Openings list by cabinet and by date, and openings without
//     a locked-again confirmation are flagged, so a disturbed
//     cabinet can be traced to a visit instead of becoming a
//     mystery.
//   - A note is never edited, only annotated: there is no edit
//     function, only record, annotate, and remove. An annotation
//     never rewrites the cabinet, the date, who opened it, the
//     reason, or the locked-again confirmation.
//   - Recording access never changes any bill, payment, customer,
//     cabinet, or staff record by itself: the module takes no
//     bill, payment, customer, cabinet, or staff object in,
//     edits none, and returns none. It holds cabinet access
//     notes only.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const CABINET_ACCESS_STORE = 'shahdara_cabinet_access_v1';
export const CABINET_ACCESS_FILENAME = 'cabinet-access-notes.csv';

function text(value) {
  return typeof value === 'string'
    ? value.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim()
    : '';
}

function urduDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function collapse(value) {
  return text(value).replace(/\s+/g, ' ');
}

function foldWide(value) {
  return String(value ?? '')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-');
}
function isPlaceholder(value) {
  const word = foldWide(value).toLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/^[\s.!?\u061F\u060C,;:_-]+|[\s.!?\u061F\u060C,;:_-]+$/g, '');
  return word === '' || ['unknown', 'tbd', 'n/a', 'na', 'none', 'null', 'نامعلوم'].includes(word);
}
function goneFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const word = foldWide(value).toLowerCase().trim().replace(/^[.!?\s]+|[.!?\s]+$/g, '');
  return ['true', 'y', 'yes', 'on', '1', 'deleted', 'archived', 'removed'].includes(word);
}
function isGone(raw) {
  if (goneFlag(raw.deleted) || goneFlag(raw.archived)) return true;
  if (typeof raw.status !== 'string') return false;
  const word = foldWide(raw.status).toLowerCase().trim().replace(/^[.!?\s]+|[.!?\s]+$/g, '');
  return ['deleted', 'archived', 'removed', 'gone'].includes(word);
}

function cleanDate(value) {
  return urduDigits(foldWide(text(value)));
}
function idKey(value) {
  return foldWide(text(value)).toLowerCase();
}
function cabinetKey(value) {
  const parts = foldWide(collapse(value)).toLowerCase()
    .replace(/[#_\-]+/g, ' ').split(' ').filter(Boolean)
    .map((p) => (/^\d+$/.test(p) ? String(Number(p)) : p));
  if (parts[0] === 'cabinet' && parts.length > 1) parts.shift();
  return parts.join(' ');
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validCabinetAccessDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(urduDigits(foldWide(value.trim())));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

// Locked again is a plain yes or no: only an explicit yes counts
// as confirmed, so an opening that never says so stays flagged.
function cleanLockedAgain(value) {
  if (value === true || value === 1) return true;
  const word = foldWide(collapse(value)).toLowerCase()
    .replace(/^[.!?\s]+|[.!?\s]+$/g, '');
  return word === 'yes' || word === 'true' || word === 'y' || word === 'locked'
    || word === 'on' || word === '1' || word === 'confirmed'
    || word === 'ہاں' || word === 'جی ہاں';
}

function cleanAnnotations(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const item of value) {
    try {
    if (!item || typeof item !== 'object') continue;
    const date = cleanDate(item.date);
    const note = text(item.note);
    if (!validCabinetAccessDate(date) || !note || isPlaceholder(note)) continue;
    const key = `${date}\n${note.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ date, note });
    } catch { continue; }
  }
  return out;
}

function normalizeEntry(entry) {
  try {
  if (!entry || typeof entry !== 'object') return null;
  if (isGone(entry)) return null;
  const id = text(entry.id);
  const cabinet = collapse(entry.cabinet);
  const date = cleanDate(entry.date);
  const openedBy = text(entry.openedBy);
  const reason = text(entry.reason);
  if (!id || !cabinet || !date || !openedBy || !reason) return null;
  if (isPlaceholder(id) || isPlaceholder(cabinet)
    || isPlaceholder(openedBy) || isPlaceholder(reason)) return null;
  if (!validCabinetAccessDate(date)) return null;
  return {
    id,
    cabinet,
    date,
    openedBy,
    reason,
    lockedAgain: cleanLockedAgain(entry.lockedAgain),
    annotations: cleanAnnotations(entry.annotations).filter((a) => a.date >= date),
  };
  } catch { return null; }
}

export function normalizeCabinetAccessList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const entry of list) {
    const clean = normalizeEntry(entry);
    if (!clean) continue;
    if (seenIds.has(idKey(clean.id))) continue;
    seenIds.add(idKey(clean.id));
    out.push(clean);
  }
  return out;
}

// One note per opening: the same cabinet may be opened many
// times, so only a repeated id is refused, never a repeated
// cabinet.
export function recordCabinetAccess(list, entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return null;
  const base = normalizeCabinetAccessList(list);
  if (base.some((item) => idKey(item.id) === idKey(clean.id))) return base;
  return [...base, clean];
}

export function removeCabinetAccess(list, id) {
  const base = normalizeCabinetAccessList(list);
  return base.filter((item) => idKey(item.id) !== idKey(id));
}

export function findCabinetAccess(list, id) {
  const base = normalizeCabinetAccessList(list);
  return base.find((item) => idKey(item.id) === idKey(id)) || null;
}

// An annotation is a dated note added after the opening, never a
// rewrite: the cabinet, the date, who opened it, the reason, and
// the locked-again confirmation all stay exactly as recorded.
export function annotateCabinetAccess(list, id, annotation) {
  const base = normalizeCabinetAccessList(list);
  const target = idKey(id);
  if (!annotation || typeof annotation !== 'object') return list;
  let date; let note;
  try { date = cleanDate(annotation.date); note = text(annotation.note); }
  catch { return list; }
  if (!validCabinetAccessDate(date) || !note || isPlaceholder(note)) return list;
  const existing = base.find((item) => idKey(item.id) === target);
  if (!existing) return list;
  // An annotation predating the opening, or an exact repeat of one
  // already recorded, is refused — the note stays as recorded.
  if (date < existing.date) return list;
  if (existing.annotations.some((a) => a.date === date && a.note === note)) return list;
  return base.map((item) =>
    idKey(item.id) === target
      ? { ...item, annotations: [...item.annotations, { date, note }] }
      : item,
  );
}

export function cabinetAccessSorted(list) {
  const base = normalizeCabinetAccessList(list);
  return [...base].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const byCabinet = a.cabinet
      .toLowerCase()
      .localeCompare(b.cabinet.toLowerCase());
    if (byCabinet !== 0) return byCabinet;
    return a.id.localeCompare(b.id);
  });
}

export function cabinetAccessByCabinet(list, cabinet) {
  const wanted = cabinetKey(cabinet);
  if (!wanted || isPlaceholder(cabinet)) return [];
  return cabinetAccessSorted(list).filter(
    (item) => cabinetKey(item.cabinet) === wanted,
  );
}

export function cabinetAccessByDate(list, date) {
  const wanted = cleanDate(date);
  return cabinetAccessSorted(list).filter((item) => item.date === wanted);
}

export function cabinetAccessCabinets(list) {
  const base = normalizeCabinetAccessList(list);
  const seen = new Set();
  const out = [];
  for (const item of base) {
    const key = cabinetKey(item.cabinet);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.cabinet);
  }
  return out;
}

// Openings without a locked-again confirmation are flagged: a
// cabinet that was never confirmed locked again is the first
// place to check when something looks disturbed.
export function unconfirmedCabinetAccess(list) {
  return cabinetAccessSorted(list).filter((item) => !item.lockedAgain);
}

export function cabinetAccessSummaryText(list) {
  const base = normalizeCabinetAccessList(list);
  const confirmed = base.filter((item) => item.lockedAgain).length;
  const unconfirmed = base.length - confirmed;
  const openingWord = base.length === 1 ? 'opening' : 'openings';
  const unconfirmedText =
    unconfirmed === 0
      ? 'Every opening was confirmed locked again.'
      : `${unconfirmed} opening${unconfirmed === 1 ? '' : 's'} without a locked-again confirmation.`;
  return (
    `${base.length} ${openingWord}: ${confirmed} confirmed locked again, ` +
    `${unconfirmed} not confirmed. ${unconfirmedText}`
  );
}

export function cabinetAccessText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '';
  const annotations =
    clean.annotations.length === 0
      ? 'No dated annotations yet.'
      : `${clean.annotations.length} dated annotation${clean.annotations.length === 1 ? '' : 's'}, latest ${[...clean.annotations].sort((a, b) => (a.date < b.date ? -1 : 1))[clean.annotations.length - 1].date}.`;
  const reasonText = clean.reason.endsWith('.')
    ? clean.reason
    : `${clean.reason}.`;
  return (
    `Cabinet ${clean.cabinet} opened by ${clean.openedBy} on ${clean.date} ` +
    `for ${reasonText} Locked again: ${clean.lockedAgain ? 'yes' : 'no'}. ${annotations}`
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cabinetAccessHtml(list) {
  const rows = cabinetAccessSorted(list);
  if (rows.length === 0) return '<p>No cabinet access notes recorded.</p>';
  const items = rows
    .map((item) => `<li>${escapeHtml(cabinetAccessText(item))}</li>`)
    .join('');
  return `<ul>${items}</ul>`;
}

function csvCell(value) {
  let raw = String(value);
  if (/^[=+\-@\t\r]/.test(raw)) raw = `'${raw}`;
  return `"${raw.replace(/"/g, '""')}"`;
}

export function cabinetAccessCsv(list) {
  const rows = cabinetAccessSorted(list);
  const header = [
    'id',
    'cabinet',
    'date',
    'opened by',
    'reason',
    'locked again',
    'dated annotations',
  ]
    .map(csvCell)
    .join(',');
  const lines = rows.map((item) =>
    [
      item.id,
      item.cabinet,
      item.date,
      item.openedBy,
      item.reason,
      item.lockedAgain ? 'yes' : 'no',
      item.annotations.map((a) => `${a.date}: ${a.note}`).join(' | '),
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...lines].join('\n');
}

export function cabinetAccessFilename() {
  return CABINET_ACCESS_FILENAME;
}
