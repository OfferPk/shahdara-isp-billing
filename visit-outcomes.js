// Plan 2 (Plan 1-100) — Field visit outcomes and next-action queue.
//
// RECORDING ONLY. This module records what happened on a field visit and
// derives the follow-up queue from those records. It changes no payment,
// Waada, or dispute rule, and it never creates a payment, a Waada
// promise, or a dispute case by itself:
//
//   * A 'paid' outcome is only a visit note. It counts as a real
//     payment only when a payment record exists for it — see
//     validatePaidVisit. A paid outcome recorded without payment
//     evidence is flagged, never silently treated as paid money.
//   * A 'promised' outcome is a visit note with a next-action date.
//     It does not create a Waada promise on its own; Waada promises
//     are still created only through the existing promise flow
//     (saveFieldRouteOutcome's promise sync in
//     nav-collection-rounds.js), which this module does not touch.
//   * A 'dispute' outcome is a visit note that the customer disputed
//     the bill. It does NOT create or resolve a dispute case —
//     dispute cases live in Plan 61's flow, and a dispute visit
//     entry carries disputeCaseCreated: false so no reader can
//     mistake the note for a case.
//
// Why a new module exists when the route sheet already records
// outcomes: the existing storage (nav-collection-rounds.js) covered
// paid, partial, promised, not_home and refused, but Plan 2's
// catalogue also needs 'dispute' and 'no_answer', and nothing
// anywhere built a next-action queue from the recorded visits.
// This module supplies exactly those two gaps: the full six-outcome
// catalogue (with aliases, so "not home" and "no answer" typed with
// spaces still land on one canonical outcome) and the queue.
//
// The module is import-free by design (like route-sequencing.js and
// field-day-flow.js), so the route sheet can use it without pulling
// in the app graph. It never mutates its inputs and never reads
// storage, dates from the clock, or any other module: the caller
// passes visits and, for overdue flags, today's date explicitly.

// Plan 2's outcome catalogue: every visit ends with exactly one of
// these. 'pending' (no outcome recorded yet) and 'partial' (an
// existing payment-split outcome from the route sheet) are NOT Plan 2
// outcomes: pending means "no visit outcome yet" and partial is
// handled by the payment flow, so neither ever enters the queue.
export const VISIT_OUTCOMES = Object.freeze([
  'paid',
  'promised',
  'not_home',
  'refused',
  'dispute',
  'no_answer',
  // QC-1: a "call them later" visit — attended, no money, follow up
  // by phone. A missed-visit outcome like not_home / no_answer.
  'call_later',
]);

export const VISIT_OUTCOME_LABELS = Object.freeze({
  paid: 'Paid',
  promised: 'Promised',
  not_home: 'Not home',
  refused: 'Refused',
  dispute: 'Dispute',
  no_answer: 'No answer',
  call_later: 'Call later',
});

// Outcomes that automatically appear in the next-action queue:
// promised visits and every missed-visit outcome. Paid visits do
// not (the money is in), pending visits do not (nothing happened
// yet to follow up), and partial visits do not (they are followed
// through the payment flow, not the visit queue).
export const QUEUEABLE_VISIT_OUTCOMES = Object.freeze([
  'promised',
  'not_home',
  'refused',
  'dispute',
  'no_answer',
  'call_later',
]);

const ALIASES = Object.freeze({
  'not home': 'not_home',
  'not-home': 'not_home',
  'nothome': 'not_home',
  'no answer': 'no_answer',
  'no-answer': 'no_answer',
  'noanswer': 'no_answer',
  'not answered': 'no_answer',
  'disputed': 'dispute',
  'promised to pay': 'promised',
  'call later': 'call_later',
  'call-later': 'call_later',
  'calllater': 'call_later',
});

// Invisible / forge characters: C0+C1 controls (tab/newline/CR are
// left for whitespace collapsing), soft hyphen, Arabic letter mark,
// Mongolian vowel separator, zero-width space, bidi marks, overrides
// and isolates, word joiner and friends, BOM, and tag characters.
// ZWNJ/ZWJ are NOT stripped from display text: they are meaningful
// inside Urdu words. They are stripped from ids, where they can only
// be used to forge a look-alike id.
const FORGE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u{E0001}\u{E0020}-\u{E007F}]/gu;
const ID_INVISIBLE_RE = /[\u200C\u200D\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu;

// Placeholder spellings that mean "nothing recorded", never a real
// name, area, note, id, or payment reference.
const PLACEHOLDERS = new Set([
  'n/a', 'na', 'null', 'undefined', 'none', 'nil', 'unknown',
  'not available', 'not known', 'no name', 'نامعلوم',
  'not set', 'not recorded', 'unknown customer', 'unknown id', 'tbd',
]);

function placeholderKey(text) {
  return text.toLowerCase()
    .replace(/^[\s([{"']+|[\s)\]}"'.]+$/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlaceholder(text, extra) {
  const key = placeholderKey(text);
  return PLACEHOLDERS.has(key) || (extra !== undefined && extra.has(key));
}

// Cleans display text (name / mohalla / note): only real strings (or
// a positive finite number, e.g. a numeric mohalla) count — a bool,
// array, or object must never stringify into a fake name. Forge
// characters are removed, whitespace runs collapse to one space,
// and placeholder or punctuation/invisible-only text blanks to ''.
function cleanText(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return '';
    value = String(value);
  }
  if (typeof value !== 'string') return '';
  const cleaned = value.normalize('NFKC')
    .replace(/\u0640/g, '')
    .replace(FORGE_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || isPlaceholder(cleaned)) return '';
  if (!/[\p{L}\p{N}]/u.test(cleaned)) return '';
  return cleaned;
}

function firstCleanText(...values) {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned) return cleaned;
  }
  return '';
}

// Folds Urdu/Arabic-Indic (۰-۹, ٠-٩) and fullwidth (０-９) digits to
// ASCII, so a date or numeric id typed on an Urdu keyboard lands on
// the same canonical value as its ASCII spelling.
function foldDigits(text) {
  return text.replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    const base = code >= 0xFF10 ? 0xFF10 : code >= 0x06F0 ? 0x06F0 : 0x0660;
    return String(code - base);
  });
}

// Canonicalises a date to YYYY-MM-DD, or null. Accepts Urdu/fullwidth
// digits and year-first -, / or . separators (fullwidth － folds via
// NFKC). Year 0000 is rejected: it is a placeholder, never a real
// visit/promise/next-action/today date, and letting it through made
// overdue and next-day maths run on a fake year.
function canonicalDate(value) {
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value.normalize('NFKC'))
    .replace(FORGE_RE, '')
    .replace(ID_INVISIBLE_RE, '')
    .trim()
    .replace(/[‐-―−]/g, '-')
    .replace(/\s*[-/.]\s*/g, '-');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(folded)) return null;
  if (folded.startsWith('0000-') || Number(folded.slice(0, 4)) > 2100) return null;
  const d = new Date(`${folded}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== folded) return null;
  return folded;
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  // 9999-12-31 + 1 would slice into a bogus year; dateless is honest.
  return canonicalDate(d.toISOString().slice(0, 10));
}

// Canonical customer id, or null. A numeric id is one id however it
// was typed: 7, '7', '007', '+7', '7.0' and '۷' all become '7'.
// Bool/array/object ids, placeholders, invisible-only ids, zero and
// negative numbers are rejected instead of stringifying into a fake
// customer ('true', '[object Object]', a zero-width look-alike).
function canonicalCustomerId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  }
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC'))
    .replace(/\u0640/g, '')
    .replace(FORGE_RE, '')
    .replace(ID_INVISIBLE_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || isPlaceholder(cleaned)) return null;
  const compact = cleaned.replace(/\s+/g, '');
  const numeric = /^\+?(\d+)(?:\.0+)?$/.exec(compact);
  if (numeric) {
    const stripped = numeric[1].replace(/^0+/, '');
    return stripped === '' ? null : stripped;
  }
  if (/^[+-]?\d/.test(compact) && /^[+-]?[\d.]+$/.test(compact)) return null;
  if (!/[\p{L}\p{N}]/u.test(compact)) return null;
  return compact;
}

const PAYMENT_PLACEHOLDERS = new Set([
  'pending', 'unpaid', 'not paid', 'no payment', 'due', 'tid',
  'payment', 'paid',
]);

// Canonical payment reference, or null. Placeholder/bool/array/
// invisible payment ids must never count as payment evidence: a paid
// visit backed only by paymentId: true / 'n/a' / a zero-width string
// is still a visit note with no real payment record.
function canonicalPaymentId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  }
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC'))
    .replace(/\u0640/g, '')
    .replace(FORGE_RE, '')
    .replace(ID_INVISIBLE_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || isPlaceholder(cleaned, PAYMENT_PLACEHOLDERS)) return null;
  if (/^0+$/.test(cleaned)) return null;
  if (!/[\p{L}\p{N}]/u.test(cleaned)) return null;
  return cleaned;
}

// Folds an outcome spelling to its lookup key: case, extra spaces,
// tabs/newlines, and any run of underscores/hyphens between words all
// collapse, so 'not  home', 'no--answer', 'call___later' and
// 'NOT_HOME' are the one canonical outcome, not four unknowns.
// Non-strings (['paid'], true) have no key and never canonicalise.
function outcomeKey(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(FORGE_RE, '')
    .replace(ID_INVISIBLE_RE, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim()
    .replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g, '');
}

// Canonicalises a raw outcome string to one of VISIT_OUTCOMES, or
// null when it is not a Plan 2 outcome. Null is deliberate: an
// unrecognised outcome must never be silently re-labelled as a
// real one, and a visit with no outcome stays "no outcome yet".
export function normalizeVisitOutcome(value) {
  const raw = outcomeKey(value);
  if (!raw) return null;
  const underscored = raw.replace(/ /g, '_');
  if (VISIT_OUTCOMES.includes(underscored)) return underscored;
  if (Object.prototype.hasOwnProperty.call(ALIASES, raw)) return ALIASES[raw];
  return null;
}

export function isPlan2Outcome(value) {
  return normalizeVisitOutcome(value) !== null;
}

export function isQueueableOutcome(value) {
  const outcome = normalizeVisitOutcome(value);
  return outcome !== null && QUEUEABLE_VISIT_OUTCOMES.includes(outcome);
}

// Derives the next-action date for one visit, in priority order:
//   1. an explicit nextActionDate the operator recorded;
//   2. for a promised visit, its promiseDate;
//   3. otherwise the day after the visit (a missed visit is
//      revisited next, not left dateless).
// Returns null only when no usable date exists at all (no visit
// date and no explicit date), so such an entry sorts last in the
// queue instead of being dropped or given an invented date.
export function deriveNextActionDate(outcome, details = {}) {
  const safe = details && typeof details === 'object' ? details : {};
  const explicit = canonicalDate(safe.nextActionDate);
  if (explicit) return explicit;
  const canonical = normalizeVisitOutcome(outcome);
  const promiseDate = canonicalDate(safe.promiseDate);
  if (canonical === 'promised' && promiseDate) return promiseDate;
  const visitDate = canonicalDate(safe.visitDate);
  if (visitDate) return addDays(visitDate, 1);
  return null;
}

// Normalises one raw visit record to the queue's shape, or null
// when it carries no Plan 2 outcome or no customer id. A null
// result means "this record cannot appear in the queue", never
// "invent an outcome for it".
export function normalizeVisitRecord(record) {
  try {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const outcome = normalizeVisitOutcome(record.outcome);
  if (outcome === null) return null;
  // First usable id wins: a placeholder/bool customerId must not
  // shadow a real fallback id, and vice versa.
  const customerId = canonicalCustomerId(record.customerId)
    ?? canonicalCustomerId(record.id);
  if (!customerId) return null;
  const visitDate = canonicalDate(record.visitDate) ?? canonicalDate(record.date);
  const paymentId = canonicalPaymentId(record.paymentId);
  const entry = {
    customerId,
    customerName: firstCleanText(record.customerName, record.name),
    mohalla: firstCleanText(record.mohalla, record.area, record.sector),
    outcome,
    outcomeLabel: VISIT_OUTCOME_LABELS[outcome],
    note: firstCleanText(record.note, record.visitNote),
    visitDate,
    promiseDate: canonicalDate(record.promiseDate),
    nextActionDate: deriveNextActionDate(outcome, {
      visitDate,
      nextActionDate: record.nextActionDate,
      promiseDate: record.promiseDate,
    }),
    paymentRecorded: record.paymentRecorded === true || paymentId !== null,
    paymentId,
  };
  // A dispute visit note is not a dispute case (see header).
  if (outcome === 'dispute') entry.disputeCaseCreated = false;
  return entry;
  } catch { return null; }
}

// A payment outcome still requires a real payment record, never an
// implied one. Returns null when the record is fine, or a plain
// error string when a paid/partial visit has no payment evidence.
// Non-payment outcomes always return null: this check is only
// about money, and it must not block follow-ups for missed visits.
export function validatePaidVisit(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return 'No visit record to validate.';
  }
  const outcome = normalizeVisitOutcome(record.outcome);
  // 'partial' is not a Plan 2 outcome (normalizeVisitOutcome stays
  // null for it), but a partial visit still needs payment evidence —
  // including variant spellings (' PARTIAL '), which must not slip
  // past the money check.
  if (outcome !== 'paid' && outcomeKey(record.outcome) !== 'partial') return null;
  const hasEvidence = record.paymentRecorded === true
    || canonicalPaymentId(record.paymentId) !== null;
  if (hasEvidence) return null;
  return 'A paid visit requires a real payment record; a visit note alone is not a payment.';
}

// Builds the next-action queue from recorded visits: only
// promised and missed-visit outcomes, sorted by next-action date
// (earliest first, dateless entries last), then customer name
// A-Z, then customer id — fully deterministic. When `today` is
// supplied (YYYY-MM-DD), each entry also carries `overdue`:
// true when its next-action date is before today. When today is
// not supplied, overdue is false rather than guessed from the
// clock, because this module never reads the clock.
// A deleted/archived record never enters the queue, however the flag
// was stored: boolean/1/'true'/'yes' flags, a deletedAt/archivedAt
// stamp, or a status/state spelling. A 'false' string is NOT a flag
// (truthy-string trap), and placeholder stamps do not count either.
function flagTrue(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', '1', 'ہاں'].includes(
      value.trim().toLowerCase().replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g, ''));
}

function isRemovedRecord(record) {
  if (flagTrue(record.deleted) || flagTrue(record.archived)
    || flagTrue(record.isDeleted) || flagTrue(record.isArchived)) return true;
  for (const stamp of [record.deletedAt, record.archivedAt]) {
    if (typeof stamp === 'number' && stamp > 0) return true;
    if (typeof stamp === 'string' && cleanText(stamp)) return true;
  }
  for (const status of [record.status, record.state, record.recordStatus]) {
    if (typeof status !== 'string') continue;
    const key = status.normalize('NFKC').replace(FORGE_RE, '')
      .toLowerCase().replace(/[\s_-]+/g, ' ').trim()
      .replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g, '');
    if (['deleted', 'archived', 'archive', 'removed', 'trashed'].includes(key)) return true;
  }
  return false;
}

export function buildNextActionQueue(visits, options = {}) {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const today = canonicalDate(safeOptions.today);
  // Collapse duplicates: the same canonical customer + outcome +
  // queue date is one follow-up, however many times the record was
  // imported/typed (numeric-id and outcome/date spellings already
  // canonicalised, so '007'/'not  home'/Urdu-date copies collapse
  // too). The first copy wins; blank fields fill from later copies
  // so collapsing never loses a name, area, note, or payment ref.
  const byKey = new Map();
  for (const raw of Array.isArray(visits) ? visits : []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    try { if (isRemovedRecord(raw)) continue; } catch { continue; }
    const entry = normalizeVisitRecord(raw);
    if (entry === null || !QUEUEABLE_VISIT_OUTCOMES.includes(entry.outcome)) continue;
    const key = JSON.stringify([
      entry.customerId.toLowerCase().replace(/\s+/g, '-')
        .replace(/(^|-)0+(?=\d)/g, '$1'),
      entry.outcome,
      entry.nextActionDate ?? entry.visitDate ?? '',
    ]);
    const kept = byKey.get(key);
    if (!kept) {
      byKey.set(key, entry);
      continue;
    }
    if (!kept.customerName) kept.customerName = entry.customerName;
    if (!kept.mohalla) kept.mohalla = entry.mohalla;
    if (!kept.note) kept.note = entry.note;
    if (!kept.visitDate) kept.visitDate = entry.visitDate;
    if (!kept.promiseDate) kept.promiseDate = entry.promiseDate;
    if (!kept.paymentId) kept.paymentId = entry.paymentId;
    kept.paymentRecorded = kept.paymentRecorded || entry.paymentRecorded;
  }
  const list = [...byKey.values()]
    .map((entry) => ({
      ...entry,
      overdue: today !== null && entry.nextActionDate !== null && entry.nextActionDate < today,
    }));
  list.sort((a, b) => {
    if (a.nextActionDate === null && b.nextActionDate !== null) return 1;
    if (a.nextActionDate !== null && b.nextActionDate === null) return -1;
    if (a.nextActionDate !== null && b.nextActionDate !== null && a.nextActionDate !== b.nextActionDate) {
      return a.nextActionDate < b.nextActionDate ? -1 : 1;
    }
    const nameA = a.customerName.toLowerCase();
    const nameB = b.customerName.toLowerCase();
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    return a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0;
  });
  return list;
}

// Counts for a queue built by buildNextActionQueue: total,
// overdue, and per-outcome counts. Counts are derived from the
// queue itself, so they can never drift from what is displayed.
export function queueSummary(queue) {
  const counts = {};
  for (const outcome of QUEUEABLE_VISIT_OUTCOMES) counts[outcome] = 0;
  let overdue = 0;
  for (const entry of Array.isArray(queue) ? queue : []) {
    if (!entry || typeof entry !== 'object') continue;
    if (Object.prototype.hasOwnProperty.call(counts, entry.outcome)) counts[entry.outcome] += 1;
    if (entry.overdue) overdue += 1;
  }
  return {
    total: Array.isArray(queue) ? queue.length : 0,
    overdue,
    byOutcome: counts,
  };
}
