// Plan 140 (Plan 101-202) — Second-visit rule for unresolved tickets.
//
// An unresolved ticket drifts because no rule forces a second visit
// by a date. This module is that rule: one second-visit record per
// unresolved ticket with a ticket link, a due date for the second
// visit, and the outcome of that visit.
//
// What this module is NOT, stated plainly:
//   - It is not a ticket closer. Recording an outcome of "closed"
//     here only takes the rule off the open list; the ticket
//     itself is closed through its own flow, which this module
//     never reads and never writes. A rule never closes a ticket
//     by itself.
//   - It is not a second copy of any ticket, fault, or visit
//     record. No existing second-visit rule module was found to
//     check against: the ticket log (ticket-log.js), the visit
//     outcomes (visit-outcomes.js), and the day-part visit
//     schedule (visit-day-part.js) hold no second-visit due date
//     or outcome, and they are neither read nor written here.
//     A rule names a ticket by id only; it never changes that
//     ticket, any fault, any bill, or any payment.
//   - It is not proof that a visit happened. A due date and an
//     outcome say what the operator planned and recorded; the
//     module verifies format and ordering, not truth.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, never imports another module, and never
//     mutates an input. Every function returns a new list or
//     new rows.
//   - Half-formed records are refused outright, never stored
//     half-formed: a record needs an id, a ticket link, and a
//     real calendar due date. Unknown fields are dropped, so a
//     record can never grow a ticket-status, bill, or payment
//     field.
//   - One open rule per ticket: a ticket that already has an
//     open rule (outcome not "closed") cannot gain a second
//     open rule. A ticket whose rule is closed may gain a fresh
//     rule later, because a ticket can come back.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures is refused outright. There is no edit function;
//     the only later changes are recording an outcome and
//     removal.
//   - An outcome moves forward only: pending -> still-open /
//     missed / closed, still-open or missed -> closed. A closed
//     rule is terminal and never reopens through this module.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed; 2026-08-31, 2026-10-31 and
//     2026-12-31 are real and pass). Urdu, Arabic-Indic and
//     fullwidth digits fold to ASCII first; year 0000 is refused.
//   - Ids and ticket links are canonical: a positive integer
//     (number, or digit string with leading zeros) is stored as
//     its plain digit string, whitespace runs collapse to one
//     space, and invisible/control characters are stripped.
//     Booleans, arrays, objects, placeholders ("null", "N/A",
//     "-", ...) and invisible-only values are refused. Duplicate
//     checks fold case and spacing, so "sv-1" / "SV  1" variants
//     of an existing id or open ticket never slip past.
//   - Outcome spelling variants fold ("Still Open", "still_open",
//     "CLOSED"); anything else, including "deleted"/"archived"
//     (this module has no deleted field), is unknown and reads
//     as "pending" on a record, unchanged through the marker.
//   - Notes collapse to one line: newline/tab runs become one
//     space and control/bidi/invisible characters are stripped,
//     so a note cannot forge a second row. CSV cells starting
//     with = + - @ are apostrophe-defused and CR forces quoting.
//   - The open list holds every rule whose outcome is not
//     "closed", sorted by due date, then id A-Z. The overdue
//     list is the open list filtered to due dates before the
//     reference date. A ticket closed on the second visit
//     leaves both lists at once.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Fold Urdu, Arabic-Indic and fullwidth digits to ASCII 0-9. */
function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const zero = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - zero);
  });
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */
export function validSecondVisitDate(value) {
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value).replace(/\uff0d/g, '-')
    .replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, '$1-$2-$3');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? folded : null;
}

const OUTCOMES = ['pending', 'still-open', 'missed', 'closed'];

// Zero-width, bidi and other invisible characters; control
// characters other than whitespace (whitespace collapses below).
const INVISIBLE = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
// Notes keep ZWNJ/ZWJ, which Urdu spelling uses; the rest goes.
const INVISIBLE_NOTE = /[\u00ad\u034f\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
const CONTROLS = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f]/g;

const PLACEHOLDERS = new Set([
  'null', 'undefined', 'nan', 'none', 'true', 'false',
  'n/a', 'n / a', 'na', '-', '--', '–', '—', '.', '?',
  'unknown', 'unknown ticket', 'unknown id', 'not set',
  'not recorded', 'not available', 'tbd', 'نامعلوم',
]);

/** Compound-placeholder key: "(unknown)", "N/A.", "not-set" fold. */
function placeholderKey(text) {
  return text.toLowerCase().replace(/[_-]+/g, ' ')
    .replace(/^[\s()[\]{}"'.,!?]+|[\s()[\]{}"'.,!?]+$/g, '')
    .replace(/\s+/g, ' ').trim();
}

/**
 * Canonical id / ticket link, or '' when refused. A positive
 * integer (number or digit string, Urdu/fullwidth digits folded,
 * leading zeros dropped) becomes its plain digit string; other
 * text keeps its case with whitespace runs collapsed to one
 * space. Booleans, arrays, objects, non-integer or non-positive
 * numbers, placeholders and invisible-only values are refused.
 */
function cleanId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  }
  if (typeof value !== 'string') return '';
  const text = foldDigits(value)
    .replace(/\u0640/g, '')
    .replace(CONTROLS, '')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || PLACEHOLDERS.has(placeholderKey(text))) return '';
  // Pure digits canonicalize ("007" -> "7"); all-zero is a placeholder.
  if (/^\d+$/.test(text)) return text.replace(/^0+/, '');
  return text;
}

/** Duplicate-lookup key: canonical id folded for case/spacing variants. */
function idKey(value) {
  return cleanId(value).toLowerCase().replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, '-').replace(/(^|-)0+(?=\d)/g, '$1');
}

/** Note as one line: whitespace collapses, control/bidi/invisible stripped. */
function cleanNote(value) {
  if (typeof value !== 'string') return '';
  if (PLACEHOLDERS.has(placeholderKey(value.replace(/\u0640/g, '')))) return '';
  return value
    .replace(CONTROLS, '')
    .replace(INVISIBLE_NOTE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Canonical outcome ("Still Open"/"still_open"/"CLOSED" fold), or null. */
function canonicalOutcome(value) {
  if (typeof value !== 'string') return null;
  const folded = value
    .replace(CONTROLS, '')
    .replace(INVISIBLE, '')
    .trim()
    .toLowerCase()
    .replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return OUTCOMES.includes(folded) ? folded : null;
}

function cleanOutcome(value) {
  return canonicalOutcome(value) || 'pending';
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Normalize one raw record, or null when half-formed. */
export function normalizeSecondVisit(raw) {
  try {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanId(raw.id);
  const ticket = cleanId(raw.ticket);
  const dueDate = validSecondVisitDate(raw.dueDate);
  if (!id || !ticket || !dueDate) return null;
  return {
    id,
    ticket,
    dueDate,
    outcome: cleanOutcome(raw.outcome),
    note: cleanNote(raw.note),
  };
  } catch { return null; }
}

/** Normalize a list: drop half-formed rows and duplicate ids (first wins). */
export function normalizeSecondVisitList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const record = normalizeSecondVisit(raw);
    if (!record || seen.has(idKey(record.id))) continue;
    seen.add(idKey(record.id));
    out.push(record);
  }
  return out;
}

export function findSecondVisit(list, id) {
  const key = idKey(id);
  if (!key) return null;
  return normalizeSecondVisitList(list).find((item) => idKey(item.id) === key) || null;
}

/**
 * Insert a record. Returns a new list, or the input unchanged when
 * the record is half-formed, repeats an id with different figures,
 * or would give a ticket a second open rule.
 */
export function upsertSecondVisit(list, raw) {
  const clean = normalizeSecondVisitList(list);
  const record = normalizeSecondVisit(raw);
  if (!record) return clean;
  const existing = clean.find((item) => idKey(item.id) === idKey(record.id));
  if (existing) return clean;
  const openForTicket = clean.some(
    (item) => idKey(item.ticket) === idKey(record.ticket) && item.outcome !== 'closed',
  );
  if (openForTicket) return clean;
  return [...clean, record];
}

export function removeSecondVisit(list, id) {
  const key = idKey(id);
  if (!key) return normalizeSecondVisitList(list);
  return normalizeSecondVisitList(list).filter((item) => idKey(item.id) !== key);
}

const NEXT_OUTCOMES = {
  pending: ['still-open', 'missed', 'closed'],
  'still-open': ['closed'],
  missed: ['closed'],
  closed: [],
};

/**
 * Record the outcome of the second visit. Returns a new list, or
 * the input unchanged for an unknown id, an unknown outcome, or
 * a move the rule does not allow (a closed rule never reopens).
 */
export function markSecondVisitOutcome(list, id, outcome) {
  const clean = normalizeSecondVisitList(list);
  const target = canonicalOutcome(outcome);
  const key = idKey(id);
  if (!target || !key) return clean;
  let changed = false;
  const next = clean.map((item) => {
    if (idKey(item.id) !== key) return item;
    if (!NEXT_OUTCOMES[item.outcome].includes(target)) return item;
    changed = true;
    return { ...item, outcome: target };
  });
  return changed ? next : clean;
}

function byDueDateThenId(a, b) {
  return a.dueDate === b.dueDate ? compareText(a.id, b.id) : compareText(a.dueDate, b.dueDate);
}

/** Open rules: outcome not "closed", sorted by due date, then id A-Z. */
export function openSecondVisits(list) {
  return normalizeSecondVisitList(list)
    .filter((item) => item.outcome !== 'closed')
    .sort(byDueDateThenId);
}

/** Overdue open rules: due date strictly before the reference date. */
export function overdueSecondVisits(list, today) {
  const ref = validSecondVisitDate(today);
  if (!ref) return [];
  return openSecondVisits(list).filter((item) => item.dueDate < ref);
}

export function secondVisitSummaryText(list) {
  const clean = normalizeSecondVisitList(list);
  const open = openSecondVisits(clean);
  return `${clean.length} second-visit rule${clean.length === 1 ? '' : 's'}, `
    + `${open.length} open`;
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function secondVisitRowHtml(item) {
  return `<tr><td>${esc(item.id)}</td><td>${esc(item.ticket)}</td>`
    + `<td>${esc(item.dueDate)}</td><td>${esc(item.outcome)}</td>`
    + `<td>${esc(item.note)}</td></tr>`;
}

function secondVisitTableHtml(rows) {
  return '<table><thead><tr><th>Id</th><th>Ticket</th><th>Due date</th>'
    + '<th>Outcome</th><th>Note</th></tr></thead><tbody>'
    + rows.map(secondVisitRowHtml).join('') + '</tbody></table>';
}

/** Open list as HTML, optionally filtered to one ticket (blank shows all). */
export function secondVisitHtml(list, ticketFilter) {
  // Blank (or invisible-only) filter shows all; a given but invalid
  // filter (placeholder, zero, ...) matches nothing, never all.
  const given = typeof ticketFilter === 'number'
    || (typeof ticketFilter === 'string' && ticketFilter.replace(INVISIBLE, '').trim() !== '');
  const filterKey = idKey(ticketFilter);
  const rows = openSecondVisits(list)
    .filter((item) => !given || (filterKey !== '' && idKey(item.ticket) === filterKey));
  if (rows.length === 0) return '<p>No open second visit. A ticket closed on its second visit leaves this list.</p>';
  return secondVisitTableHtml(rows);
}

/** Overdue list as HTML; an empty overdue list says so plainly. */
export function secondVisitOverdueHtml(list, today) {
  const rows = overdueSecondVisits(list, today);
  if (rows.length === 0) return '<p>No second visit is overdue.</p>';
  return secondVisitTableHtml(rows);
}

function csvCell(value) {
  const raw = String(value ?? '');
  // Defuse spreadsheet formulas: a cell whose first real character
  // is = + - or @ gets an apostrophe prefix before any quoting.
  const text = /^[=+\-@]/.test(raw.trimStart()) ? `'${raw}` : raw;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function secondVisitCsv(list) {
  const rows = normalizeSecondVisitList(list);
  const lines = ['id,ticket,dueDate,outcome,note'];
  for (const item of rows) {
    lines.push([item.id, item.ticket, item.dueDate, item.outcome, item.note].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function secondVisitFilename() {
  return 'second-visits.csv';
}
