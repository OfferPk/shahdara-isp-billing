// Plan 181 (Plan 101-202) — Second-OLT migration checklist and
// port-move log.
//
// When a second OLT is added, moving customers between OLTs without
// a written checklist risks missed ports, duplicate assignments, and
// no record of who moved when. This module adds only the migration
// piece: an ordered checklist (step, done/not-done, date, done-by)
// plus a port-move log (customer, old OLT/port, new OLT/port, date,
// reason). It is a written trail, not a live router feed.
//
// Scope fence, stated plainly:
//   - The existing OLT/ONU register (connection-register.js, wired
//     in app.js as loadOltOnuRegister) and the capacity forecast
//     (capacity-forecast.js) are neither read nor written here.
//     This module stores only its own checklist steps and port
//     moves, supplied by the caller; it never touches a bill,
//     payment, package, customer, or connection record, and it
//     never changes any status.
//   - It is import-free (like comms-timeline.js): the caller
//     supplies every record, and the module never reads storage,
//     the clock, or the network, and never mutates an input.
//   - A move is logged once: a second move with the same customer,
//     date, old OLT/port, and new OLT/port is refused, and a move
//     from an OLT/port to itself is not a move at all.
//   - Nothing here sends anything automatically, and nothing here
//     talks to a live router.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const PLACEHOLDERS = new Set(['', '-', '—', '–', 'null', 'undefined', 'n/a', 'na', 'unknown', 'none']);
function stripForge(value) {
  return String(value ?? '').replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '');
}
function isPlaceholder(value) {
  const core = stripForge(value).trim().toLowerCase().replace(/^[([\s]+/u, '').replace(/[)\].:;!?\s]+$/u, '');
  return PLACEHOLDERS.has(core);
}
function canonicalKey(value) {
  return stripForge(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}
function foldDigits(value) {
  return String(value ?? '').replace(/[٠-٩۰-۹０-９]/gu, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
    if (code >= 0x6F0 && code <= 0x6F9) return String(code - 0x6F0);
    return String(code - 0xFF10);
  });
}
function idText(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  const id = text(value);
  return isPlaceholder(id) ? '' : id;
}
function portText(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 && value <= 9999 ? String(value) : '';
  }
  const port = text(value);
  if (!port || isPlaceholder(port)) return '';
  const digits = foldDigits(port).replace(/^(?:port|p)\s*[-:]?\s*/iu, '');
  if (/^-?\d+$/.test(digits)) {
    const n = Number(digits);
    if (n < 0 || n > 9999) return '';
  }
  return port;
}
function portKey(value) {
  const folded = foldDigits(text(value)).toLowerCase().replace(/^(?:port|p)\s*[-:]?\s*/u, '');
  return /^\d+$/.test(folded) ? String(Number(folded)) : canonicalKey(folded);
}
function doneFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const core = stripForge(value).trim().toLowerCase().replace(/^[([\s]+/u, '').replace(/[)\].:;!?\s]+$/u, '');
  return ['true', 'yes', '1', 'done', 'completed', 'complete', 'finished'].includes(core);
}
function canonicalDate(value) {
  const parsed = parseFlexibleDate(value);
  if (!parsed) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${String(parsed.year).padStart(4, '0')}-${pad(parsed.month)}-${pad(parsed.day)}`;
}

function text(value) {
  return typeof value === 'string' ? stripForge(value).replace(/\s+/gu, ' ').trim() : '';
}

function lower(value) {
  return text(value).toLowerCase();
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return DAYS_IN_MONTH[month - 1];
}

function parseStrictDate(value) {
  return parseDateWith(value, '-');
}
function parseFlexibleDate(value) {
  return parseDateWith(value, '[-/.]');
}
function parseDateWith(value, separator) {
  if (typeof value !== 'string') return null;
  const match = new RegExp(`^(\\d{4})${separator}(\\d{2})${separator}(\\d{2})$`).exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isStrictDate(value) {
  return parseStrictDate(value) !== null;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let cell = stripForge(String(value ?? ''));
  if (/^\s*[=+\-@|%\t\r]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

function orderValue(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 9999) return value;
  if (typeof value === 'string') {
    const folded = foldDigits(value).trim();
    const match = /^\+?(\d{1,4})(?:\.0+)?$/.exec(folded);
    if (match) {
      const n = Number(match[1]);
      if (n >= 1) return n;
    }
  }
  return null;
}

// ---------------------------------------------------------------- steps

// Normalize one checklist step. Returns null when half-formed: no
// id, no step text, or no valid order (a positive whole number).
// A done step with a bad done date keeps its done flag but no done
// date, so a bad date can never be mistaken for a real one. Unknown
// fields are dropped.
export function normalizeMigrationStep(value) {
  try { return normalizeMigrationStepInner(value); } catch { return null; }
}
function normalizeMigrationStepInner(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = idText(value.id);
  const step = text(value.step);
  const order = orderValue(value.order);
  if (!id || !step || isPlaceholder(step) || order === null) return null;
  const done = doneFlag(value.done);
  const doneDate = done ? canonicalDate(value.doneDate) : '';
  const doneBy = done && !isPlaceholder(text(value.doneBy)) ? text(value.doneBy) : '';
  return { id, step, order, done, doneDate, doneBy };
}

export function normalizeMigrationStepList(value) {
  if (!Array.isArray(value)) return [];
  const out = []; const seen = new Set();
  for (const item of value) {
    const step = normalizeMigrationStep(item);
    if (step && !seen.has(canonicalKey(step.id))) { seen.add(canonicalKey(step.id)); out.push(step); }
  }
  return out;
}

export function findMigrationStep(list, id) {
  const wanted = canonicalKey(idText(id));
  if (!wanted) return null;
  for (const step of normalizeMigrationStepList(list)) {
    if (canonicalKey(step.id) === wanted) return step;
  }
  return null;
}

// Steps in checklist order, then id A-Z. Duplicate ids are never
// rewritten: an identical re-save leaves the list unchanged, and a
// different step under the same id is refused.
export function upsertMigrationStep(list, value) {
  const clean = normalizeMigrationStepList(list);
  const step = normalizeMigrationStep(value);
  if (!step) return clean;
  const existing = clean.find((item) => canonicalKey(item.id) === canonicalKey(step.id));
  if (existing) {
    if (JSON.stringify(existing) === JSON.stringify(step)) return clean;
    return clean;
  }
  return [...clean, step];
}

export function removeMigrationStep(list, id) {
  const wanted = canonicalKey(idText(id));
  if (!wanted) return normalizeMigrationStepList(list);
  return normalizeMigrationStepList(list).filter((item) => canonicalKey(item.id) !== wanted);
}

// Marking done records only the completion date; an invalid date
// leaves the record unchanged. Marking not done clears both the
// flag and the date.
export function markMigrationStepDone(list, id, date, doneBy) {
  const clean = normalizeMigrationStepList(list);
  const doneDate = canonicalDate(date);
  if (!doneDate) return clean;
  const wanted = canonicalKey(idText(id));
  return clean.map((item) => {
    if (canonicalKey(item.id) !== wanted) return item;
    return { ...item, done: true, doneDate, doneBy: isPlaceholder(text(doneBy)) ? '' : text(doneBy) };
  });
}

export function markMigrationStepUndone(list, id) {
  const clean = normalizeMigrationStepList(list);
  const wanted = canonicalKey(idText(id));
  return clean.map((item) => {
    if (canonicalKey(item.id) !== wanted) return item;
    return { ...item, done: false, doneDate: '', doneBy: '' };
  });
}

export function migrationStepsSorted(list) {
  return normalizeMigrationStepList(list).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function migrationStepsDone(list) {
  return migrationStepsSorted(list).filter((item) => item.done);
}

export function migrationStepsOpen(list) {
  return migrationStepsSorted(list).filter((item) => !item.done);
}

export function migrationStepSummaryText(list) {
  const clean = normalizeMigrationStepList(list);
  const done = clean.filter((item) => item.done).length;
  return `${done}/${clean.length} migration steps done`;
}

export function migrationStepText(step) {
  const clean = normalizeMigrationStep(step);
  if (!clean) return '';
  const status = clean.done
    ? `Done${clean.doneDate ? ` on ${clean.doneDate}` : ''}${clean.doneBy ? ` by ${clean.doneBy}` : ''}`
    : 'Not done';
  return `Step ${clean.order}: ${clean.step} — ${status}`;
}

export function migrationStepHtml(step) {
  const clean = normalizeMigrationStep(step);
  if (!clean) return '';
  return `<p>${escapeHtml(migrationStepText(clean))}</p>`;
}

export function migrationStepAllHtml(list) {
  const rows = migrationStepsSorted(list);
  if (!rows.length) return '';
  return rows.map((item) => migrationStepHtml(item)).join('');
}

export function migrationStepCsv(list) {
  const header = ['id', 'order', 'step', 'done', 'doneDate', 'doneBy'].map(csvCell).join(',');
  const rows = migrationStepsSorted(list).map((item) => [
    item.id, item.order, item.step, item.done ? 'yes' : 'no', item.doneDate, item.doneBy,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function migrationStepFilename() {
  return 'migration-checklist.csv';
}

// A sensible starter checklist for a second-OLT move, with fixed
// ids, so recording it twice changes nothing.
export function migrationStepStarters() {
  return [
    { id: 'MIG-1', step: 'Confirm the second unit capacity and port plan', order: 1, done: false, doneDate: '', doneBy: '' },
    { id: 'MIG-2', step: 'Record the old unit and port for each moving customer', order: 2, done: false, doneDate: '', doneBy: '' },
    { id: 'MIG-3', step: 'Move one customer and verify the service works', order: 3, done: false, doneDate: '', doneBy: '' },
    { id: 'MIG-4', step: 'Move the remaining customers in batches', order: 4, done: false, doneDate: '', doneBy: '' },
    { id: 'MIG-5', step: 'Verify no customer is on two units at once', order: 5, done: false, doneDate: '', doneBy: '' },
    { id: 'MIG-6', step: 'Close the migration and file the port-move log', order: 6, done: false, doneDate: '', doneBy: '' },
  ];
}

// ---------------------------------------------------------------- moves

// Normalize one port move. Returns null when half-formed: no id, no
// customer, no old unit, no old port, no new unit, no new port, no
// strict date, or no reason; or when the move is from a unit/port
// to itself. Unknown fields are dropped.
export function normalizePortMove(value) {
  try { return normalizePortMoveInner(value); } catch { return null; }
}
function normalizePortMoveInner(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = idText(value.id);
  const customerId = idText(value.customerId);
  const oldUnit = text(value.oldUnit);
  const oldPort = portText(value.oldPort);
  const newUnit = text(value.newUnit);
  const newPort = portText(value.newPort);
  const date = canonicalDate(value.date);
  const reason = text(value.reason);
  if (!id || !customerId || !oldUnit || isPlaceholder(oldUnit) || !oldPort || !newUnit || isPlaceholder(newUnit) || !newPort || !date || !reason || isPlaceholder(reason)) return null;
  if (canonicalKey(oldUnit) === canonicalKey(newUnit) && portKey(oldPort) === portKey(newPort)) return null;
  return { id, customerId, oldUnit, oldPort, newUnit, newPort, date, reason };
}

export function normalizePortMoveList(value) {
  if (!Array.isArray(value)) return [];
  const out = []; const seen = new Set();
  for (const item of value) {
    const move = normalizePortMove(item);
    if (!move || seen.has(canonicalKey(move.id))) continue;
    if (out.some((existing) => sameMove(existing, move))) continue;
    seen.add(canonicalKey(move.id)); out.push(move);
  }
  return out;
}

export function findPortMove(list, id) {
  const wanted = canonicalKey(idText(id));
  if (!wanted) return null;
  for (const move of normalizePortMoveList(list)) {
    if (canonicalKey(move.id) === wanted) return move;
  }
  return null;
}

function sameMove(a, b) {
  return canonicalKey(a.customerId) === canonicalKey(b.customerId)
    && a.date === b.date
    && canonicalKey(a.oldUnit) === canonicalKey(b.oldUnit)
    && portKey(a.oldPort) === portKey(b.oldPort)
    && canonicalKey(a.newUnit) === canonicalKey(b.newUnit)
    && portKey(a.newPort) === portKey(b.newPort);
}

// Every move is logged once: an identical re-save leaves the list
// unchanged, a different move under the same id is refused, and a
// second move with the same customer, date, and old/new unit/port
// under a different id is refused too.
export function upsertPortMove(list, value) {
  const clean = normalizePortMoveList(list);
  const move = normalizePortMove(value);
  if (!move) return clean;
  const existing = clean.find((item) => canonicalKey(item.id) === canonicalKey(move.id));
  if (existing) {
    if (JSON.stringify(existing) === JSON.stringify(move)) return clean;
    return clean;
  }
  if (clean.some((item) => sameMove(item, move))) return clean;
  return [...clean, move];
}

export function removePortMove(list, id) {
  const wanted = canonicalKey(idText(id));
  if (!wanted) return normalizePortMoveList(list);
  return normalizePortMoveList(list).filter((item) => canonicalKey(item.id) !== wanted);
}

// Newest first, then customer A-Z.
export function portMovesSorted(list) {
  return normalizePortMoveList(list).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const ca = lower(a.customerId);
    const cb = lower(b.customerId);
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  });
}

export function portMovesForCustomer(list, customerId) {
  const wanted = canonicalKey(idText(customerId));
  if (!wanted) return [];
  return portMovesSorted(list).filter((item) => canonicalKey(item.customerId) === wanted);
}

export function portMovesOnDate(list, date) {
  const wanted = canonicalDate(date);
  if (!wanted) return [];
  return portMovesSorted(list).filter((item) => item.date === wanted);
}

export function portMoveCustomers(list) {
  const seen = new Map();
  for (const move of normalizePortMoveList(list)) {
    const key = canonicalKey(move.customerId);
    if (!seen.has(key)) seen.set(key, move.customerId);
  }
  return [...seen.values()].sort((a, b) => {
    const x = lower(a);
    const y = lower(b);
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

export function portMoveSummaryText(list) {
  const clean = normalizePortMoveList(list);
  return `${clean.length} port move${clean.length === 1 ? '' : 's'} logged`;
}

export function portMoveText(move) {
  const clean = normalizePortMove(move);
  if (!clean) return '';
  return `${clean.customerId}: ${clean.oldUnit}/${clean.oldPort} → ${clean.newUnit}/${clean.newPort} on ${clean.date} — ${clean.reason}`;
}

export function portMoveHtml(move) {
  const clean = normalizePortMove(move);
  if (!clean) return '';
  return `<p>${escapeHtml(portMoveText(clean))}</p>`;
}

export function portMoveAllHtml(list) {
  const rows = portMovesSorted(list);
  if (!rows.length) return '';
  return rows.map((item) => portMoveHtml(item)).join('');
}

export function portMoveCsv(list) {
  const header = ['id', 'customerId', 'oldUnit', 'oldPort', 'newUnit', 'newPort', 'date', 'reason'].map(csvCell).join(',');
  const rows = portMovesSorted(list).map((item) => [
    item.id, item.customerId, item.oldUnit, item.oldPort, item.newUnit, item.newPort, item.date, item.reason,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function portMoveFilename() {
  return 'port-moves.csv';
}
