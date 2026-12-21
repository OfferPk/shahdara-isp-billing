// Plan 162 (Plan 101-202) — Customer Feedback After a Visit.
//
// After a visit, nobody asks the customer whether the visit actually
// helped, so recurring irritation is only discovered when the
// customer leaves. This module is the RECORD for that answer: one
// feedback record per visit, collected by the operator after the
// visit, with a simple satisfied / partly satisfied / not satisfied
// choice, one short comment in the customer's own words, and a date.
//
// What this module is NOT, stated plainly:
//   - It is not a second copy of Plan 49's satisfaction note. Plan 49
//     records a rating per resolved TICKET (satisfied / neutral /
//     unhappy) with a monthly view by mohalla and category, and it
//     is neither read nor written here. This module records
//     feedback per VISIT, linked by visit id only: it never reads
//     any visit record, ticket, bill, payment, or customer status,
//     and it never changes one. A visit id here is a label the
//     operator types, not a lookup into another record.
//   - It is not a score. Counts are simple totals only — how many
//     satisfied, how many partly satisfied, how many not satisfied
//     — never a blended score, average, or percentage rating.
//   - It is not collected during billing or collection. The record
//     is made by the operator after the visit; nothing in this
//     module touches billing or collection at all.
//   - It is not proof that a visit really helped. The record says
//     what the operator recorded; the module verifies format and
//     ordering, not truth.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the
//     network, and never touches another record type.
//   - A record with no visit id, no customer, no date, or no
//     rating from the fixed three is refused outright, as is any
//     impossible date. Unknown fields are dropped, so a record can
//     never grow a visit-outcome, bill, payment, or status field.
//   - One feedback record per visit: a second record for the same
//     visit id is refused outright. A duplicate id is never
//     rewritten: an identical re-save leaves the list unchanged,
//     and a re-save with different figures is refused outright.
//     There is no edit function; the only later changes are
//     removal of the record itself, and marking a record reviewed.
//   - A not-satisfied record stays visible on the customer's
//     record and on the unreviewed list until the operator marks
//     it reviewed; marking reviewed only flips that flag and
//     changes nothing else.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const VISIT_FEEDBACK_RATINGS = ['satisfied', 'partly-satisfied', 'not-satisfied'];

export const VISIT_FEEDBACK_RATING_LABELS = {
  satisfied: 'Satisfied',
  'partly-satisfied': 'Partly satisfied',
  'not-satisfied': 'Not satisfied',
};

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Urdu/Arabic-Indic and fullwidth digits fold to ASCII wherever a
// date or id can arrive typed on an Urdu keyboard, so one entry
// never splits into two spellings.
function foldDigits(value) {
  return value.replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 0xff10 ? code - 0xff10 : code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

// Forge characters: C0/C1 controls (tab/newline/CR are whitespace
// and collapse instead), soft hyphen, Arabic letter mark, ZWSP,
// bidi marks/overrides/isolates, word joiner and BOM. ZWNJ/ZWJ are
// NOT in this set: Urdu spelling needs them inside a word.
const FORGE_CHARS =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/g;

function stripForge(value) {
  return value.replace(FORGE_CHARS, '');
}

function collapseSpace(value) {
  return value.replace(/\s+/g, ' ').trim();
}

// ZWNJ/ZWJ only survive between letters (Urdu spelling); at an edge
// or beside a space they are invisible forge padding.
function trimJoiners(value) {
  return value
    .replace(/(^|\s)[\u200c\u200d]+/g, '$1')
    .replace(/[\u200c\u200d]+(?=\s|$)/g, '')
    .trim();
}

// Placeholder spellings that mean "nothing was recorded", never a
// real id or customer. Compared with spaces/hyphens/underscores
// removed, so "not recorded", "not-recorded" and "N / A" all count.
const PLACEHOLDER_KEYS = new Set([
  'null', 'undefined', 'na', 'n/a', 'none', 'unknown', 'tbd',
  'not recorded', 'not available', 'not set', 'no name',
  'unknown customer', 'unknown visit', 'unknown id',
  'نامعلوم', '?',
]);

function isPlaceholder(value) {
  if (/^[-—–]+$/.test(value)) return true;
  const key = value.replace(/\u0640/g, '').toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/^[\s()[\]{}"'.,!?]+|[\s()[\]{}"'.,!?]+$/g, '')
    .replace(/\s+/g, ' ').trim();
  return PLACEHOLDER_KEYS.has(key);
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */
function strictDate(value) {
  if (typeof value !== 'string') return null;
  // NFKC folds the fullwidth hyphen and digits; foldDigits folds
  // Urdu/Arabic-Indic digits; forge characters never split a date.
  const folded = foldDigits(stripForge(value.normalize('NFKC')).replace(/[\u200c\u200d]/g, ''));
  const match = /^(\d{4})[-\/](\d{2})[-\/](\d{2})$/.exec(folded.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > limit) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

// A purely numeric id in any spelling ("007", "+7", "7.0", Urdu
// digits already folded) is the same id as the number 7. Done on
// the string, so a long numeric id never loses precision.
function canonicalNumericId(value) {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return value;
  const int = match[2].replace(/^0+(?=\d)/, '');
  const frac = (match[3] || '').replace(/0+$/, '');
  const body = frac ? `${int}.${frac}` : int;
  return body === '0' ? '0' : (match[1] === '-' ? '-' : '') + body;
}

/**
 * One id (record id or visit id), canonical, or '' when refused.
 * Finite numbers are real ids (7 and "007" are one id); booleans,
 * arrays, objects, placeholders and invisible-only spellings are
 * refused. Forge/invisible characters and fullwidth spellings fold
 * away, whitespace collapses; letter case is kept as first typed.
 */
function cleanId(value) {
  let raw;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    raw = String(value);
  } else if (typeof value === 'string') {
    raw = value;
  } else {
    return '';
  }
  const cleaned = collapseSpace(
    foldDigits(stripForge(raw.normalize('NFKC'))).replace(/\u0640/g, '').replace(
      /[\u034f\u115f\u1160\u17b4\u17b5\u200c\u200d\u3164\ufe00-\ufe0f\uffa0]/g,
      '',
    ),
  );
  if (!cleaned || isPlaceholder(cleaned)) return '';
  return canonicalNumericId(cleaned);
}

// Duplicate/match key for an id: case and spacing around a hyphen
// never make a second record for the same id or visit.
function idKey(cleaned) {
  return cleaned.toLowerCase().replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, '-').replace(/(^|-)0+(?=\d)/g, '$1');
}

/**
 * Customer name, or '' when refused: forge characters stripped,
 * fullwidth/Urdu-digit spellings folded, every whitespace run
 * (double space, tab, newline) collapsed to one space, and
 * placeholder/invisible-only names refused. Case is kept.
 */
function cleanCustomer(value) {
  if (typeof value !== 'string') return '';
  const cleaned = trimJoiners(collapseSpace(foldDigits(stripForge(value.normalize('NFKC'))).replace(/\u0640/g, '')));
  if (!cleaned || isPlaceholder(cleaned)) return '';
  return cleaned;
}

/**
 * The customer's own words, one line: control and bidi forge
 * characters stripped, whitespace runs collapsed, so a comment can
 * never render or export as two rows. Non-strings are no comment.
 */
function cleanComment(value) {
  if (typeof value !== 'string') return '';
  const cleaned = trimJoiners(collapseSpace(stripForge(value)));
  return isPlaceholder(cleaned) ? '' : cleaned;
}

/** Written reviewed flag: true/1/"1"/Urdu haan/"true." count; "false" never. */
function flagTrue(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', '1', 'ہاں'].includes(
      value.trim().toLowerCase().replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g, ''));
}

/**
 * Rating from the fixed three only. Separator spellings fold to
 * hyphens (space, underscore, spaced or doubled hyphens, fullwidth,
 * forge-split, no separator at all, trailing full stop); synonyms
 * such as "unhappy" or "partially satisfied" stay refused.
 */
function normalizeRating(value) {
  if (typeof value !== 'string') return null;
  const folded = stripForge(value.normalize('NFKC'))
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, '')
    .replace(/[\s_-]+/g, '-');
  if (folded === 'partly' || folded === 'partlysatisfied') return 'partly-satisfied';
  if (folded === 'not' || folded === 'notsatisfied') return 'not-satisfied';
  return VISIT_FEEDBACK_RATINGS.includes(folded) ? folded : null;
}

/** One feedback record, or null when half-formed. Never mutates its input. */
export function normalizeVisitFeedback(entry) {
  try {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const id = cleanId(entry.id);
  const visitId = cleanId(entry.visitId);
  const customer = cleanCustomer(entry.customer);
  const date = strictDate(entry.date);
  const rating = normalizeRating(entry.rating);
  if (!id || !visitId || !customer || !date || !rating) return null;
  return {
    id,
    visitId,
    customer,
    date,
    rating,
    comment: cleanComment(entry.comment),
    reviewed: flagTrue(entry.reviewed),
  };
  } catch { return null; }
}

export function normalizeVisitFeedbackList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenVisits = new Set();
  for (const raw of list) {
    const record = normalizeVisitFeedback(raw);
    if (!record) continue;
    // Variant spellings (case, spacing, forge, numeric, fullwidth)
    // of an id or visit already kept collapse to that first record.
    if (seenIds.has(idKey(record.id)) || seenVisits.has(idKey(record.visitId))) continue;
    seenIds.add(idKey(record.id));
    seenVisits.add(idKey(record.visitId));
    out.push(record);
  }
  return out;
}

export function findVisitFeedback(list, id) {
  const clean = normalizeVisitFeedbackList(list);
  const wanted = cleanId(id);
  if (!wanted) return null;
  return clean.find((record) => idKey(record.id) === idKey(wanted)) || null;
}

/**
 * Add a feedback record. An identical re-save leaves the list
 * unchanged; a re-save with different figures, or a second record
 * for the same visit id, is refused with the list unchanged.
 */
export function upsertVisitFeedback(list, raw) {
  const clean = normalizeVisitFeedbackList(list);
  const record = normalizeVisitFeedback(raw);
  if (!record) return clean;
  // An identical re-save leaves the list unchanged, and so does a
  // re-save with different figures: a duplicate id is never rewritten.
  if (clean.some((item) => idKey(item.id) === idKey(record.id))) return clean;
  if (clean.some((item) => idKey(item.visitId) === idKey(record.visitId))) return clean;
  return [...clean, record];
}

export function removeVisitFeedback(list, id) {
  const clean = normalizeVisitFeedbackList(list);
  const wanted = cleanId(id);
  if (!wanted) return clean;
  return clean.filter((record) => idKey(record.id) !== idKey(wanted));
}

/** Mark one record reviewed; changes nothing else, and never invents a record. */
export function markVisitFeedbackReviewed(list, id) {
  const clean = normalizeVisitFeedbackList(list);
  const wanted = cleanId(id);
  let changed = false;
  const out = clean.map((record) => {
    if (wanted && idKey(record.id) === idKey(wanted) && !record.reviewed) {
      changed = true;
      return { ...record, reviewed: true };
    }
    return record;
  });
  return changed ? out : clean;
}

function byDateDescThenId(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Feedback for one customer (case-insensitive), newest first. */
export function feedbackForCustomer(list, customer) {
  const clean = normalizeVisitFeedbackList(list);
  const wanted = cleanCustomer(customer).toLowerCase();
  if (!wanted) return [];
  return clean
    .filter((record) => record.customer.toLowerCase() === wanted)
    .sort(byDateDescThenId);
}

/** Feedback for one visit id, newest first. */
export function feedbackForVisit(list, visitId) {
  const clean = normalizeVisitFeedbackList(list);
  const wanted = cleanId(visitId);
  if (!wanted) return [];
  return clean
    .filter((record) => idKey(record.visitId) === idKey(wanted))
    .sort(byDateDescThenId);
}

/** Not-satisfied records not yet marked reviewed, newest first. */
export function unreviewedNotSatisfied(list) {
  const clean = normalizeVisitFeedbackList(list);
  return clean
    .filter((record) => record.rating === 'not-satisfied' && !record.reviewed)
    .sort(byDateDescThenId);
}

/** Customers with feedback, A-Z, first spelling kept. */
export function feedbackCustomers(list) {
  const clean = normalizeVisitFeedbackList(list);
  const seen = new Map();
  for (const record of clean) {
    const key = record.customer.toLowerCase();
    if (!seen.has(key)) seen.set(key, record.customer);
  }
  return [...seen.values()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Simple totals only — never a blended score, average, or percentage. */
export function feedbackCounts(list) {
  const clean = normalizeVisitFeedbackList(list);
  const counts = {
    total: clean.length,
    satisfied: 0,
    partlySatisfied: 0,
    notSatisfied: 0,
    unreviewedNotSatisfied: 0,
  };
  for (const record of clean) {
    if (record.rating === 'satisfied') counts.satisfied += 1;
    else if (record.rating === 'partly-satisfied') counts.partlySatisfied += 1;
    else if (record.rating === 'not-satisfied') {
      counts.notSatisfied += 1;
      if (!record.reviewed) counts.unreviewedNotSatisfied += 1;
    }
  }
  return counts;
}

export function feedbackSummaryText(list) {
  const counts = feedbackCounts(list);
  if (counts.total === 0) return 'No visit feedback recorded yet.';
  return (
    `${counts.total} feedback record${counts.total === 1 ? '' : 's'} — ` +
    `${counts.satisfied} satisfied, ${counts.partlySatisfied} partly satisfied, ` +
    `${counts.notSatisfied} not satisfied (${counts.unreviewedNotSatisfied} unreviewed).`
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function feedbackRowHtml(record) {
  const flag =
    record.rating === 'not-satisfied' && !record.reviewed
      ? ' ⚠ needs review'
      : record.rating === 'not-satisfied'
        ? ' (reviewed)'
        : '';
  return (
    `<tr><td>${escapeHtml(record.date)}</td>` +
    `<td>${escapeHtml(record.customer)}</td>` +
    `<td>${escapeHtml(record.visitId)}</td>` +
    `<td>${escapeHtml(VISIT_FEEDBACK_RATING_LABELS[record.rating])}${flag}</td>` +
    `<td>${escapeHtml(record.comment)}</td></tr>`
  );
}

function feedbackTableHtml(rows) {
  if (rows.length === 0) return '<p>No visit feedback to show.</p>';
  return (
    '<table><thead><tr><th>Date</th><th>Customer</th><th>Visit</th><th>Feedback</th><th>Comment</th></tr></thead>' +
    `<tbody>${rows.map(feedbackRowHtml).join('')}</tbody></table>`
  );
}

export function feedbackAllHtml(list) {
  const clean = normalizeVisitFeedbackList(list);
  return feedbackTableHtml([...clean].sort(byDateDescThenId));
}

export function feedbackCustomerHtml(list, customer) {
  const rows = feedbackForCustomer(list, customer);
  if (rows.length === 0) return '<p>No visit feedback for this customer.</p>';
  return feedbackTableHtml(rows);
}

export function feedbackUnreviewedHtml(list) {
  const rows = unreviewedNotSatisfied(list);
  if (rows.length === 0) return '<p>No unreviewed not-satisfied feedback.</p>';
  return feedbackTableHtml(rows);
}

function csvCell(value) {
  let cell = String(value ?? '');
  // Spreadsheet formula defuse: a cell opening with =, +, -, @, tab
  // or CR is text, never a formula, when the CSV is opened.
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
  // CR quotes exactly like LF, so a carriage return can never split
  // one record into two spreadsheet rows.
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function feedbackCsv(list) {
  const clean = normalizeVisitFeedbackList(list);
  const lines = ['id,visitId,customer,date,rating,comment,reviewed'];
  for (const record of clean) {
    lines.push(
      [
        record.id,
        record.visitId,
        record.customer,
        record.date,
        record.rating,
        record.comment,
        record.reviewed ? 'yes' : 'no',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function feedbackFilename() {
  return 'visit-feedback.csv';
}
