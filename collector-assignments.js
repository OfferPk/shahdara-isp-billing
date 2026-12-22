// Plan 99 (Plan 1-100) — Mohalla-to-collector assignment for a second
// collector.
//
// This module is the ASSIGNMENT RECORD and the FILTER only, and nothing
// else:
//
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     and never mutates an input. It names no record field of its own
//     beyond id, mohalla, and collector, and it never reads or
//     rewrites the route list (Plan 1), the visit queue (Plan 2), or
//     the dispatch queue (Plan 23) — those live elsewhere and are
//     untouched. The three filter functions below only select, from a
//     caller-supplied list, the entries whose mohalla belongs to one
//     collector; they never change an entry.
//   - Each mohalla carries at most one assigned collector. Assigning
//     a mohalla that already has one replaces the old assignment, so
//     a mohalla can never point at two collectors at once. A mohalla
//     with no assignment stays visible to the owner view, which
//     always shows every mohalla together.
//   - Reassigning a mohalla moves only future filtered views: the
//     assignment list is the only thing this module ever changes, so
//     no past record of any kind is rewritten by an assignment change.
//   - A blank collector filter means the owner view: every entry is
//     shown, assigned or not. A named collector sees exactly the
//     entries of their assigned mohallas, and nothing else.
//   - Mohalla names are canonicalised the same way the other
//     mohalla-aware plans do: case and surrounding space ignored,
//     a leading "MOHALLA " prefix ignored, and the known aliases
//     BANI, KISHTI, and CHAMYAA folded to their canonical spellings.
//     An entry whose mohalla cannot be read belongs to no collector
//     and appears only in the owner view.
//   - Half-formed records are refused outright, never stored
//     half-formed. Unknown fields are dropped on normalisation, so
//     the record can never grow a field it does not own.

const MOHALLA_ALIASES = Object.freeze({
  bani: 'BANII',
  kishti: 'KISHTII',
  chamyaa: 'CHAMYAAA',
  'بنی': 'BANII',
  'کشتی': 'KISHTII',
  'چمیا': 'CHAMYAAA',
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA. Charyaa is NOT an alias — it is its own mohalla.
  jabbiyaaa: 'JABBIYAA',
});

/** Canonical mohalla key for a raw name, or null for a blank name. */
// Bidi/control/zero-width marks never name a mohalla or a collector:
// they only spoof the printed label, so they are stripped on read.
const stripBidiControls = text => text.replace(/[\u0000-\u001f\u007f\u00ad\u0640\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '');
// A placeholder word never names a mohalla, a collector, or an id.
const PLACEHOLDER_RE = /^(?:[-\u2013\u2014_.?]+|n\/?a|na|unknown|none|null|nil|tbd)$/i;
// A placeholder is an exact word, never a substring: Urdu/compound
// spellings (نامعلوم۔, معلوم نہیں, unknown:) are nobody, while a
// single-letter collector like "A" is a real collector.
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a', 'unknown', 'none', 'null', 'nil', 'tbd', 'undefined', '?', 'نامعلوم', 'معلوم نہیں', 'not recorded', 'not available']);
const arabicFold = text => text.replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9').replace(/[\u0629\u0647]/g, '\u06c1');
function placeholderKey(value) {
  return arabicFold(stripBidiControls(String(value).normalize('NFKC'))).trim().toLowerCase()
    .replace(/\s+/g, ' ').replace(/[\s.:۔!]+$/g, '');
}
const isPlaceholder = value => typeof value === 'string' && PLACEHOLDERS.has(placeholderKey(value));
// Keycap/Indic digit respellings are one assignment id.
function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/\uFE0F?\u20E3/g, '').replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    return String(code - 0x09e6);
  });
}
const canonicalStatus = value => typeof value === 'string'
  ? arabicFold(stripBidiControls(value.normalize('NFKC'))).trim().toLowerCase().replace(/[\s.:۔!]+$/g, '') : '';
// Name identity fold: tatweel/diacritics and Arabic/Urdu letter
// variants (ي/ی, ك/ک, ة/ه/ہ) never split one collector into two.
const foldNameKey = value => stripBidiControls(String(value).normalize('NFKC'))
  .replace(/[\u064b-\u0652\u0670]/g, '')
  .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
  .replace(/[\u0629\u0647]/g, '\u06c1')
  .trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const flagOn = value => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'on', '1', 'ہاں', 'جی ہاں', '✓'].includes(canonicalStatus(value)));
const GONE_STATUS = new Set(['deleted', 'archived', 'voided', 'void', 'inactive', 'cancelled', 'canceled', 'removed', 'منسوخ', 'حذف شدہ', 'محفوظ شدہ']);
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
// Alternate stored keys are read separately: a throwing, blank or
// placeholder primary field never hides the value underneath.
function pickField(obj, keys) {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value === undefined || value === null || value === '') continue;
    if (isPlaceholder(value)) continue;
    return value;
  }
  return undefined;
}
function isGoneRecord(record) {
  for (const key of ['deleted', 'isDeleted', 'archived', 'isArchived', 'voided', 'isVoided']) {
    if (flagOn(safeGet(record, key))) return true;
  }
  return GONE_STATUS.has(canonicalStatus(pickField(record, ['status', 'state'])));
}

export function canonicalCollectorMohalla(value) {
  if (typeof value !== 'string') return null;
  let key = stripBidiControls(value.normalize('NFKC')).trim().toLocaleUpperCase().replace(/\s+/g, ' ');
  if (!key || isPlaceholder(key)) return null;
  // The generic word alone names nothing, and a repeated prefix is
  // still just the prefix ("Mohalla Mohalla Bani" is BANII). A
  // punctuated or Urdu prefix (Mohalla: Bani, محلہ بنی) is the same.
  for (;;) {
    const prefix = /^(?:MOHALLA|محلہ)(?:[\s:.-]+|$)/.exec(key);
    if (!prefix) break;
    key = key.slice(prefix[0].length).trim();
    if (!key) return null;
  }
  if (isPlaceholder(key)) return null;
  const folded = MOHALLA_ALIASES[key.toLocaleLowerCase()] ?? MOHALLA_ALIASES[key];
  return folded ?? key;
}

function cleanText(value) {
  // Only written text cleans: a boolean/object/array is never a name
  // ("true", "[object Object]", "Saad,Bilal"), and inner whitespace
  // collapses so "Saad  Ali" and "Saad Ali" are one collector.
  if (typeof value !== 'string') return '';
  return stripBidiControls(value.normalize('NFKC')).trim().replace(/\s+/g, ' ');
}
function cleanId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  // Fullwidth/Urdu-digit respellings are one assignment id, and a
  // placeholder id names no record.
  const id = foldDigits(cleanText(value));
  return isPlaceholder(id) ? '' : id;
}
function cleanCollectorName(value) {
  const name = cleanText(value);
  return isPlaceholder(name) ? '' : name;
}
// A caller-supplied area order must never crash or scramble the
// owner view: a throwing/NaN comparator falls back to A–Z.
function sortMohallas(rows, compareAreas, keyOf) {
  const byName = (a, b) => keyOf(a).localeCompare(keyOf(b));
  if (typeof compareAreas !== 'function') return rows.sort(byName);
  try {
    return rows.sort((a, b) => {
      const result = compareAreas(keyOf(a), keyOf(b));
      return typeof result === 'number' && Number.isFinite(result) && result !== 0
        ? result : byName(a, b);
    });
  } catch {
    return rows.sort(byName);
  }
}

/**
 * Normalise one assignment record, or null when it is half-formed:
 * no id, a blank mohalla, or a blank collector. Unknown fields are
 * dropped, so the returned record carries exactly id, mohalla, and
 * collector.
 */
export function normalizeAssignment(record) {
  if (!record || typeof record !== 'object') return null;
  try {
    // A gone (archived/deleted/voided) assignment never re-enters,
    // and a throwing getter is damaged input, never a crash.
    if (isGoneRecord(record)) return null;
    const id = cleanId(pickField(record, ['id', 'assignmentId', 'assignment_id']));
    const mohalla = canonicalCollectorMohalla(pickField(record, ['mohalla', 'area', 'mohallaName', 'mohalla_name']));
    const collector = cleanCollectorName(pickField(record, ['collector', 'collectorName', 'collector_name']));
    if (!id || !mohalla || !collector) return null;
    return { id, mohalla, collector };
  } catch {
    return null;
  }
}

/** Normalise a list, dropping every half-formed record. A stored
 * list that somehow carries a mohalla (or an id) twice keeps only
 * the last row — one mohalla, one collector, as upsert guarantees. */
export function normalizeAssignmentList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const record of list) {
    const row = normalizeAssignment(record);
    if (!row) continue;
    const kept = out.filter((entry) => entry.mohalla !== row.mohalla && entry.id !== row.id);
    kept.push(row);
    out.length = 0;
    out.push(...kept);
  }
  return out;
}

/** Find the assignment for one mohalla, or null when unassigned. */
export function findAssignment(list, mohalla) {
  const key = canonicalCollectorMohalla(mohalla);
  if (!key) return null;
  const rows = normalizeAssignmentList(list);
  return rows.find((row) => row.mohalla === key) ?? null;
}

/** The collector assigned to one mohalla, or null when unassigned. */
export function collectorForMohalla(list, mohalla) {
  const row = findAssignment(list, mohalla);
  return row ? row.collector : null;
}

/**
 * Save one assignment. A mohalla that already has an assignment gets
 * the new collector instead: the old row is replaced, never kept
 * alongside. A half-formed record leaves the list unchanged. The
 * input list is never mutated.
 */
export function upsertAssignment(list, record) {
  const rows = normalizeAssignmentList(list);
  const row = normalizeAssignment(record);
  if (!row) return rows;
  // Replacing by mohalla also retires the same id elsewhere, so an
  // id can never point at two mohallas after a save.
  const next = rows.filter((entry) => entry.mohalla !== row.mohalla && entry.id !== row.id);
  next.push(row);
  return next;
}

/**
 * Remove an assignment, by its id or by its mohalla. Removing a
 * mohalla that has no assignment leaves the list unchanged.
 */
export function removeAssignment(list, mohallaOrId) {
  const rows = normalizeAssignmentList(list);
  const key = canonicalCollectorMohalla(mohallaOrId);
  const id = cleanId(mohallaOrId);
  // One argument removes one assignment: when the text is both one
  // row's id and another row's mohalla, the exact id wins and the
  // mohalla's row stays.
  if (id && rows.some((entry) => entry.id === id)) {
    return rows.filter((entry) => entry.id !== id);
  }
  return rows.filter((entry) => entry.mohalla !== key);
}

/** Every mohalla assigned to one collector, in the caller's mohalla order when given (the app passes the numbered order), otherwise A–Z. */
export function assignedMohallasForCollector(list, collector, compareAreas = null) {
  const name = foldNameKey(cleanCollectorName(collector));
  if (!name) return [];
  const rows = normalizeAssignmentList(list).filter(
    (row) => foldNameKey(row.collector) === name,
  );
  return sortMohallas(rows.map((row) => row.mohalla), compareAreas, (name) => name);
}

/** Every collector named in the list, sorted A–Z, each named once. */
export function collectorsList(list) {
  const seen = new Set();
  const out = [];
  for (const row of normalizeAssignmentList(list)) {
    const key = foldNameKey(row.collector);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(row.collector);
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/**
 * Every mohalla in the caller's full list that carries no assignment,
 * in the caller's mohalla order when given (the app passes the numbered
 * order), otherwise A–Z. These stay visible to the owner view.
 */
export function unassignedMohallas(allMohallas, list, compareAreas = null) {
  const assigned = new Set(normalizeAssignmentList(list).map((row) => row.mohalla));
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(allMohallas) ? allMohallas : []) {
    // A caller list of area objects ({name}/{mohalla}) reads the same
    // as a list of written names.
    const written = raw && typeof raw === 'object'
      ? pickField(raw, ['mohalla', 'name', 'area', 'mohallaName']) : raw;
    const key = canonicalCollectorMohalla(written);
    if (!key || assigned.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return sortMohallas(out, compareAreas, (name) => name);
}

/** The mohalla an entry belongs to, from any of its usual fields. */
export function itemMohalla(item) {
  if (!item || typeof item !== 'object') return '';
  // The first written name wins: a blank or non-text mohalla falls
  // back to the area fields instead of hiding the entry from its
  // collector.
  for (const value of [safeGet(item, 'mohalla'), safeGet(item, 'area'), safeGet(item, 'customerMohalla'), safeGet(item, 'customer_area'), safeGet(item, 'mohalla_name')]) {
    // A placeholder mohalla names no street: fall back to the area
    // fields instead of hiding the entry from its collector.
    if (typeof value === 'string' && stripBidiControls(value.normalize('NFKC')).trim() && !isPlaceholder(value)) return value;
  }
  return '';
}

/**
 * Filter one list to one collector's assigned mohallas. A blank
 * collector means the owner view: every entry is returned. The input
 * list is never mutated, and no entry is changed.
 */
export function filterForCollector(items, collector, assignments) {
  const rows = Array.isArray(items) ? items : [];
  // A blank written name is the owner view; a non-text collector
  // (true, an object) is corrupt input and sees nothing, never all.
  if (collector !== null && collector !== undefined && typeof collector !== 'string') return [];
  // A placeholder collector is a named corrupt filter, not the
  // blank owner view: it sees nothing, never every entry.
  if (typeof collector === 'string' && cleanText(collector) && isPlaceholder(collector)) return [];
  const name = cleanCollectorName(collector);
  if (!name) return [...rows];
  const allowed = new Set(assignedMohallasForCollector(assignments, name));
  return rows.filter((item) => allowed.has(canonicalCollectorMohalla(itemMohalla(item))));
}

/** The route list (Plan 1) filtered to one collector's mohallas. */
export function filterRouteForCollector(stops, collector, assignments) {
  return filterForCollector(stops, collector, assignments);
}

/** The visit queue (Plan 2) filtered to one collector's mohallas. */
export function filterVisitQueueForCollector(queue, collector, assignments) {
  return filterForCollector(queue, collector, assignments);
}

/** The dispatch queue (Plan 23) filtered to one collector's mohallas. */
export function filterDispatchForCollector(queue, collector, assignments) {
  return filterForCollector(queue, collector, assignments);
}

/** The owner view: every assignment, in the caller's mohalla order when given (the app passes the numbered order), otherwise A–Z. */
export function assignmentsForOwner(list, compareAreas = null) {
  const rows = normalizeAssignmentList(list);
  return sortMohallas(rows, compareAreas, (row) => row.mohalla);
}

/**
 * A preview for one collector: their assigned mohallas, how many
 * entries of a caller-supplied list fall in them, and the filtered
 * list itself. A blank collector previews the owner view.
 */
export function collectorPreview(list, collector, items, compareAreas = null) {
  const mohallas = assignedMohallasForCollector(list, collector, compareAreas);
  const filtered = filterForCollector(items, collector, assignmentsForOwner(list, compareAreas));
  return {
    collector: cleanCollectorName(collector),
    mohallas,
    total: Array.isArray(items) ? items.length : 0,
    filteredCount: filtered.length,
    filtered,
  };
}

/** One-line summary of the assignment state. */
export function assignmentSummaryText(list, allMohallas, compareAreas = null) {
  const rows = normalizeAssignmentList(list);
  const collectors = collectorsList(list);
  const unassigned = unassignedMohallas(allMohallas, list, compareAreas);
  const assignedWord = rows.length === 1 ? 'mohalla' : 'mohallas';
  const collectorWord = collectors.length === 1 ? 'collector' : 'collectors';
  const unassignedWord = unassigned.length === 1 ? 'mohalla' : 'mohallas';
  return `${rows.length} ${assignedWord} assigned to ${collectors.length} ${collectorWord}; ${unassigned.length} ${unassignedWord} unassigned and still visible to the owner.`;
}

function escapeCell(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Assignment table HTML; an empty list says so plainly. */
export function assignmentHtml(list, compareAreas = null) {
  const rows = assignmentsForOwner(list, compareAreas);
  if (rows.length === 0) return '<p>No mohalla is assigned to a collector yet. Unassigned mohallas stay visible to the owner.</p>';
  const body = rows.map((row) => `<tr><td>${escapeCell(row.mohalla)}</td><td>${escapeCell(row.collector)}</td></tr>`).join('');
  return `<table><thead><tr><th>Mohalla</th><th>Assigned collector</th></tr></thead><tbody>${body}</tbody></table>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  // Spreadsheet formula defuse: a cell starting = + - @ (or after a
  // tab/CR) is text, never a formula, when the export is opened.
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Assignment list as CSV rows, header first. */
export function assignmentCsv(list, compareAreas = null) {
  const rows = assignmentsForOwner(list, compareAreas);
  const lines = ['id,mohalla,collector'];
  for (const row of rows) lines.push([row.id, row.mohalla, row.collector].map(csvCell).join(','));
  return lines.join('\n');
}

/** Stable CSV filename for an assignment export. */
export function assignmentFilename() {
  return 'collector-assignments.csv';
}
