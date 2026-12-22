// Plan 145 (Plan 101-202) — Splice/joint repair record.
//
// Splice and joint repairs are buried inside general fault notes, so a
// weak joint that keeps failing cannot be tracked. This module is that
// record: one record per repair, with a segment, a joint location note,
// a date, a repair type, and a linked ticket. A joint location then
// lists its repairs newest first with a repeat count, so repeat joint
// failures point to a proper rework instead of another quick patch.
//
// What this module is NOT, stated plainly:
//   - It is not a fault ticket and not a second copy of one. A record
//     names a ticket by id only; recording it never opens, closes,
//     rewrites, or otherwise changes any fault ticket, any fault
//     record, any bill, or any payment.
//   - It is not the SISP-78 splice-closure map. That module records
//     which core of a joint closure goes where (an asset map); this
//     module records that a repair happened at a joint on a date.
//     The closure map is neither read nor written here, and a repair
//     record never changes a core assignment.
//   - It is not a repair order. Recording a repair does not schedule
//     a fix, order a part, or change any service state; it only
//     makes the joint's repair history visible.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     never imports another module, and never mutates an input.
//     Every function returns a new list or new rows.
//   - Half-formed records are refused outright, never stored
//     half-formed: a record needs an id, a segment, a joint
//     location note, and a real calendar date. A record with no
//     segment or no date is refused, and so is one with an
//     impossible date or no joint location. Unknown fields are
//     dropped, so a record can never grow a ticket-status, bill,
//     or payment field.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures is refused outright. There is no edit function; the
//     only later change is removal.
//   - Repair type is one of re-splice, re-terminate,
//     closure-replaced, or other; anything else is recorded as
//     other, never stored as a fifth type.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed; 2026-08-31, 2026-10-31 and
//     2026-12-31 are real and pass).
//   - A joint location's repairs list newest first, and its repeat
//     count is simply how many repairs that joint location has. A
//     joint location with no repair is not hidden, it is reported
//     as having none.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */
export function validSpliceRepairDate(value) {
  if (typeof value !== 'string') return null;
  const folded = foldFullwidth(foldRepairDigits(value)).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match || Number(match[1]) < 1) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? folded : null;
}

const REPAIR_TYPES = ['re-splice', 're-terminate', 'closure-replaced', 'other'];

function foldRepairDigits(value) {
  return String(value)
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GETTER = Symbol('getter');
function get(raw, key) {
  try { return raw[key]; } catch { return GETTER; }
}
function foldFullwidth(value) {
  return String(value)
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ');
}
function keyOf(value) {
  return foldFullwidth(cleanText(value)).replace(/\u0640/g, '').toLowerCase()
    .replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}


const PLACEHOLDER_RE = /^(?:n\/?a|na|unknown|tbd|none|null|-|--|\u2014|\?+)$/i;
function isPlaceholder(value) {
  const clean = foldFullwidth(cleanText(value)).replace(/\u0640/g, '').trim();
  if (PLACEHOLDER_RE.test(clean)) return true;
  const tokens = clean.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return false;
  const weak = new Set(['n', 'a', 'na', 'unknown', 'tbd', 'none', 'null',
    'pending', 'not', 'available', 'missing', 'blank']);
  return tokens.every((token) => weak.has(token));
}
function storedFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string'
      && /^(?:true|yes|on|1)[.!]*$/i.test(foldFullwidth(value).trim()));
}
function cleanId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : '';
  const cleaned = cleanText(value);
  const digits = foldRepairDigits(cleaned);
  if (/^\d+$/.test(digits)) {
    const parsed = Number(digits);
    return Number.isSafeInteger(parsed) ? String(parsed) : '';
  }
  return cleaned;
}
function compareNatural(a, b) {
  const ax = foldFullwidth(a).split(/(\d+)/);
  const bx = foldFullwidth(b).split(/(\d+)/);
  for (let i = 0; i < Math.max(ax.length, bx.length); i++) {
    const x = ax[i] ?? '';
    const y = bx[i] ?? '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const xs = x.replace(/^0+/, '') || '0';
      const ys = y.replace(/^0+/, '') || '0';
      if (xs.length !== ys.length) return xs.length - ys.length;
      if (xs !== ys) return xs < ys ? -1 : 1;
      continue;
    }
    return x < y ? -1 : 1;
  }
  return 0;
}
function goneStatus(value) {
  const tokens = foldFullwidth(cleanText(value)).toLowerCase()
    .replace(/[^a-z]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  return tokens.some((token, i) => ['deleted', 'archived', 'cancelled', 'canceled'].includes(token)
    && !['not', 'never', 'no'].includes(tokens[i - 1]));
}

function isGone(raw) {
  const deleted = get(raw, 'deleted');
  const archived = get(raw, 'archived');
  const isDeleted = get(raw, 'isDeleted');
  const status = get(raw, 'status');
  if ([deleted, archived, isDeleted, status].includes(GETTER)) return true;
  return storedFlag(deleted) || storedFlag(archived) || storedFlag(isDeleted)
    || goneStatus(status);
}

function cleanRepairType(value) {
  const type = foldFullwidth(cleanText(value)).toLowerCase().replace(/[\s_]+/g, '-')
    .replace(/^[^a-z]+/, '').replace(/[^a-z]+$/, '');
  return REPAIR_TYPES.includes(type) ? type : 'other';
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Normalize one splice/joint repair record, or null when half-formed. */
export function normalizeSpliceRepairRecord(raw) {
  if (!raw || typeof raw !== 'object' || isGone(raw)) return null;
  const rawId = get(raw, 'id');
  const rawSegment = get(raw, 'segment');
  const rawJoint = get(raw, 'joint');
  const rawDate = get(raw, 'date');
  if ([rawId, rawSegment, rawJoint, rawDate].includes(GETTER)) return null;
  const id = cleanId(rawId);
  const segment = cleanText(rawSegment);
  const joint = cleanText(rawJoint);
  const date = validSpliceRepairDate(rawDate);
  if (!id || isPlaceholder(id) || !segment || isPlaceholder(segment)
    || !joint || isPlaceholder(joint) || !date) return null;
  const repairType = get(raw, 'repairType');
  const ticket = get(raw, 'ticket');
  return {
    id,
    segment,
    joint,
    date,
    repairType: repairType === GETTER ? 'other' : cleanRepairType(repairType),
    ticket: ticket === GETTER || isPlaceholder(ticket) ? '' : cleanText(ticket),
  };
}

/** Normalize a list: drop half-formed records and duplicate ids (first wins). */
export function normalizeSpliceRepairList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i++) {
    let raw;
    try { raw = list[i]; } catch { continue; }
    const record = normalizeSpliceRepairRecord(raw);
    if (!record || seen.has(keyOf(record.id))) continue;
    seen.add(keyOf(record.id));
    out.push(record);
  }
  return out;
}

/** Find one record by id, or null. */
export function findSpliceRepairRecord(list, id) {
  const clean = cleanId(id);
  if (!clean) return null;
  return normalizeSpliceRepairList(list).find((item) => keyOf(item.id) === keyOf(clean)) || null;
}

/**
 * Save one record. Returns a new list, or the input unchanged when
 * the record is half-formed or repeats an id.
 */
export function upsertSpliceRepairRecord(list, raw) {
  const clean = normalizeSpliceRepairList(list);
  const record = normalizeSpliceRepairRecord(raw);
  if (!record) return clean;
  const existing = clean.find((item) => keyOf(item.id) === keyOf(record.id));
  if (existing) return clean;
  return [...clean, record];
}

/** Remove one record by id. Returns a new list. */
export function removeSpliceRepairRecord(list, id) {
  const clean = cleanId(id);
  if (!clean) return normalizeSpliceRepairList(list);
  return normalizeSpliceRepairList(list).filter((item) => keyOf(item.id) !== keyOf(clean));
}

function matchesPair(item, segment, joint) {
  const segmentKey = keyOf(segment);
  const jointKey = keyOf(joint);
  if (!segmentKey || !jointKey) return false;
  return keyOf(item.segment) === segmentKey && keyOf(item.joint) === jointKey;
}

/** A joint location's repairs, newest first (then id A-Z for a stable order). */
export function repairsForJoint(list, segment, joint) {
  const clean = normalizeSpliceRepairList(list);
  return clean
    .filter((item) => matchesPair(item, segment, joint))
    .sort((a, b) => compareText(b.date, a.date) || compareNatural(a.id, b.id));
}

/** How many times a joint location has been repaired (0 when never). */
export function jointRepeatCount(list, segment, joint) {
  return repairsForJoint(list, segment, joint).length;
}

/** Every joint location in a segment with its repair count and latest date, joint A-Z. */
export function jointsForSegment(list, segment) {
  const clean = normalizeSpliceRepairList(list);
  const key = keyOf(segment);
  if (!key) return [];
  const byJoint = new Map();
  for (const item of clean) {
    if (keyOf(item.segment) !== key) continue;
    const jointKey = keyOf(item.joint);
    const row = byJoint.get(jointKey);
    if (!row) {
      byJoint.set(jointKey, { joint: item.joint, count: 1, latestDate: item.date });
    } else {
      row.count += 1;
      if (item.date > row.latestDate) row.latestDate = item.date;
    }
  }
  return [...byJoint.values()].sort((a, b) => compareNatural(keyOf(a.joint), keyOf(b.joint)));
}

/** One-line summary of all splice/joint repairs. */
export function spliceRepairSummaryText(list) {
  const clean = normalizeSpliceRepairList(list);
  if (clean.length === 0) return 'No splice/joint repair recorded yet.';
  const segments = new Set(clean.map((item) => keyOf(item.segment))).size;
  const joints = new Set(clean.map((item) => `${keyOf(item.segment)}|${keyOf(item.joint)}`)).size;
  return `${clean.length} repair${clean.length === 1 ? '' : 's'} across ${joints} joint location${joints === 1 ? '' : 's'} in ${segments} segment${segments === 1 ? '' : 's'}.`;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function repairRowHtml(item) {
  return `<tr><td>${esc(item.date)}</td><td>${esc(item.repairType)}</td>`
    + `<td>${esc(item.ticket)}</td><td>${esc(item.id)}</td></tr>`;
}

/**
 * A joint location page: its repairs newest first with the repeat
 * count prominent. A joint location with no repair says so plainly.
 */
export function spliceRepairHtml(list, segment, joint) {
  const rows = repairsForJoint(list, segment, joint);
  if (rows.length === 0) return '<p>No splice/joint repair recorded for this joint location.</p>';
  const heading = `<p><strong>Repeat count: ${rows.length}</strong> `
    + `repair${rows.length === 1 ? '' : 's'} at ${esc(rows[0].joint)} `
    + `(${esc(rows[0].segment)}), latest on ${esc(rows[0].date)}.</p>`;
  const body = rows.map(repairRowHtml).join('');
  return `${heading}<table><thead><tr><th>Date</th><th>Repair type</th>`
    + '<th>Linked ticket</th><th>Record id</th></tr></thead><tbody>' + body + '</tbody></table>';
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(foldFullwidth(text))) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV for a list of splice/joint repair records. */
export function spliceRepairCsv(list) {
  const rows = normalizeSpliceRepairList(list);
  const lines = ['id,segment,joint,date,repairType,ticket'];
  for (const item of rows) {
    lines.push([item.id, item.segment, item.joint, item.date, item.repairType, item.ticket].map(csvCell).join(','));
  }
  return lines.join('\n');
}

/** CSV filename for splice/joint repairs. */
export function spliceRepairFilename() {
  return 'splice-joint-repairs.csv';
}
