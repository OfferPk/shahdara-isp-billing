// Plan 232 (Plan 203-350) — Splice loss note per joint.
//
// When a splice is redone, nobody knows what loss the joint showed
// before, so a marginal joint keeps being reworked without any trend
// to judge it by. This module adds only the missing piece: one loss
// note per reading for a joint — the joint reference, the date, the
// loss reading exactly as the technician entered it, an instrument
// note if any, and the technician.
//
// One loss note: the id, the joint reference, a strict calendar date,
// the loss reading as entered, the instrument note, and the
// technician.
//
// The fences, stated plainly:
//   - This records readings only. It does not replace the splice and
//     joint repair record (Plan 145), which records the repair
//     itself: that module is neither read nor rewritten here, and
//     this module imports nothing.
//   - A note is never edited, only followed by a newer note. There
//     is no edit function: only record and remove. A newer note
//     never rewrites an earlier note.
//   - Loss notes for one joint list in date order and show the
//     latest reading alongside earlier ones, so the trend is visible
//     at a glance.
//   - Recording a loss note never changes any bill, payment,
//     customer, fault, or repair record by itself: the module takes
//     no bill, payment, customer, fault, or repair object in, edits
//     none, and returns none. It holds loss notes only.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function foldDigits(value) {
  return String(value)
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

function text(value) {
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
  return foldFullwidth(text(value)).replace(/\u0640/g, '').toLowerCase()
    .replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}


const PLACEHOLDER_RE = /^(?:n\/?a|na|unknown|tbd|none|null|-|--|\u2014|\?+)$/i;
function isPlaceholder(value) {
  const clean = foldFullwidth(text(value)).replace(/\u0640/g, '').trim();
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
  const cleaned = text(value);
  const digits = foldDigits(cleaned);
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
  const tokens = foldFullwidth(text(value)).toLowerCase()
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
function absurdLoss(value) {
  const folded = foldFullwidth(text(value));
  const match = /(-?\d+(?:\.\d+)?)\s*db\b/i.exec(folded)
    || (/^-?\d+(?:\.\d+)?$/.test(folded) ? [null, folded] : null);
  return Boolean(match) && Math.abs(Number(match[1])) > 60;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function cleanDate(value) {
  if (typeof value !== 'string') return '';
  const folded = foldFullwidth(foldDigits(value)).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match || Number(match[1]) < 1) return '';
  return folded;
}

export function validSpliceLossDate(value) {
  const folded = cleanDate(value);
  if (!folded) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function cleanNote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (isGone(raw)) return null;
  const rawId = get(raw, 'id');
  const rawJoint = get(raw, 'jointRef');
  const rawDate = get(raw, 'date');
  const rawLoss = get(raw, 'loss');
  if ([rawId, rawJoint, rawDate, rawLoss].includes(GETTER)) return null;
  const id = cleanId(rawId);
  const jointRef = text(rawJoint);
  const date = cleanDate(rawDate);
  const loss = text(rawLoss);
  if (!id || isPlaceholder(id) || !jointRef || isPlaceholder(jointRef)
    || !validSpliceLossDate(date) || !loss || isPlaceholder(loss)
    || absurdLoss(loss)) return null;
  const instrument = get(raw, 'instrument');
  const technician = get(raw, 'technician');
  return {
    id,
    jointRef,
    date,
    loss,
    instrument: instrument === GETTER || isPlaceholder(instrument) ? '' : text(instrument),
    technician: technician === GETTER || isPlaceholder(technician) ? '' : text(technician),
  };
}

export function normalizeSpliceLossList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i++) {
    let raw;
    try { raw = list[i]; } catch { continue; }
    const note = cleanNote(raw);
    if (!note) continue;
    if (seen.has(keyOf(note.id))) continue;
    seen.add(keyOf(note.id));
    out.push(note);
  }
  return out;
}

export function recordSpliceLoss(list, raw) {
  const base = normalizeSpliceLossList(list);
  const note = cleanNote(raw);
  if (!note) return null;
  if (base.some((item) => keyOf(item.id) === keyOf(note.id))) return null;
  return [...base, note];
}

export function removeSpliceLoss(list, id) {
  const base = normalizeSpliceLossList(list);
  const wanted = cleanId(id);
  if (!wanted) return base;
  return base.filter((item) => keyOf(item.id) !== keyOf(wanted));
}

export function findSpliceLoss(list, id) {
  const wanted = cleanId(id);
  if (!wanted) return null;
  return normalizeSpliceLossList(list).find((item) => keyOf(item.id) === keyOf(wanted)) ?? null;
}

function byJointThenDate(a, b) {
  const joint = compareNatural(keyOf(a.jointRef), keyOf(b.jointRef));
  if (joint) return joint;
  if (a.date < b.date) return -1;
  if (a.date > b.date) return 1;
  return compareNatural(a.id, b.id);
}

export function spliceLossSorted(list) {
  return normalizeSpliceLossList(list).slice().sort(byJointThenDate);
}

export function spliceLossForJoint(list, jointRef) {
  const wanted = text(jointRef);
  if (!wanted) return [];
  return spliceLossSorted(list).filter((item) => keyOf(item.jointRef) === keyOf(wanted));
}

export function spliceLossLatest(list, jointRef) {
  const notes = spliceLossForJoint(list, jointRef);
  return notes.length ? notes[notes.length - 1] : null;
}

export function spliceLossJoints(list) {
  const joints = [];
  const seen = new Set();
  for (const note of normalizeSpliceLossList(list)) {
    if (seen.has(keyOf(note.jointRef))) continue;
    seen.add(keyOf(note.jointRef));
    joints.push(note.jointRef);
  }
  return joints.sort(compareNatural);
}

export function spliceLossSummaryText(list) {
  const notes = normalizeSpliceLossList(list);
  const joints = spliceLossJoints(list);
  if (!notes.length) return 'No splice loss notes recorded.';
  return `${notes.length} loss note${notes.length === 1 ? '' : 's'} across ${joints.length} joint${joints.length === 1 ? '' : 's'}.`;
}

export function spliceLossText(note) {
  if (!note) return '';
  const clean = cleanNote(note);
  if (!clean) return '';
  const instrument = clean.instrument || 'No instrument noted';
  const technician = clean.technician || 'No technician noted';
  return `${clean.jointRef} — ${clean.date} — loss ${clean.loss} — ${instrument} — ${technician}.`;
}

export function spliceLossJointText(list, jointRef) {
  const notes = spliceLossForJoint(list, jointRef);
  if (!notes.length) return `No loss notes for ${text(jointRef)}.`;
  const latest = notes[notes.length - 1];
  const earlier = notes.slice(0, -1);
  let out = `Joint ${latest.jointRef} — latest reading: ${latest.loss} on ${latest.date}.`;
  if (earlier.length) {
    out += ` Earlier readings: ${earlier.map((note) => `${note.loss} on ${note.date}`).join('; ')}.`;
  }
  return out;
}

export function spliceLossHtml(note) {
  const clean = cleanNote(note);
  if (!clean) return '';
  return `<p>${escapeHtml(spliceLossText(clean))}</p>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(foldFullwidth(cell))) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function spliceLossCsv(list) {
  const rows = [['id', 'jointRef', 'date', 'loss', 'instrument', 'technician']];
  for (const note of spliceLossSorted(list)) {
    rows.push([note.id, note.jointRef, note.date, note.loss, note.instrument, note.technician]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function spliceLossFilename() {
  return 'splice-loss-notes.csv';
}
