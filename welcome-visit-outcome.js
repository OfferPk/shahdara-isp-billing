// Plan 274 (Plan 203-350) — Welcome visit outcome note.
//
// A new customer's welcome visit happens, but its outcome was
// not recorded, so nobody knew whether the welcome actually
// landed or left questions open. This module adds only the
// missing piece: one outcome note per welcome visit — the
// customer, the visit date, the outcome (settled or questions
// open), and the open questions noted — so a new customer shows
// their welcome visit outcome with open questions still listed
// until answered.
//
// What this module is NOT, stated plainly:
//   - It is not the onboarding checklist. That checklist tracks
//     the onboarding steps themselves, and it is neither read
//     nor rewritten here. This module records only the outcome
//     of the welcome visit itself.
//   - It is not the welcome pack draft. That draft is the
//     welcome material prepared in advance, and it is neither
//     read nor rewritten here.
//   - It is not the new-customer check-in list. That list tracks
//     who still needs a check-in, and it is neither read nor
//     rewritten here.
//   - It never changes any onboarding, bill, or payment record.
//     This module holds no onboarding status, bill, or payment
//     field, so there is nothing here that could rewrite one.
//     Recording a note only adds the note.
//   - A note is refused when it has no customer or no date.
//   - A note is never edited, only annotated. There is no edit
//     function: only record, annotate, and remove. Adding an
//     open question or marking one answered never rewrites the
//     customer, the date, the outcome, or the note.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

export const WELCOME_VISIT_OUTCOME_STORE = 'shahdara_welcome_visit_outcomes_v1';
export const WELCOME_VISIT_OUTCOME_FILENAME = 'welcome-visit-outcomes.csv';

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u034F\uFE0F\u061D]/g;
// Re-audit 2: a bracket-wrapped paste ('[Pattern Fake]') unwraps.
function unwrapBracket(value) {
  let clean = value;
  while (/^[[(].*[\])]$/.test(clean) && clean.length > 2) clean = clean.slice(1, -1).trim();
  return clean;
}

function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Fix 9: numeric ids/customers are read as text; invisible, bidi and
// control characters (including newlines that could forge a line)
// are stripped and whitespace collapsed, so an invisible-only
// customer is refused like an empty one.
function text(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return unwrapBracket(value
    .replace(INVISIBLE_RE, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim());
}

const PLACEHOLDER_RE = /^(?:unknown|n\/?a|none|null|not set|not recorded|tbd|na|nil|-{1,2}|—|–|\?|\.{2,})$/i;
// Re-audit 1959 fix 9: placeholder variants (fullwidth, tatweel /
// soft-hyphen, trailing punctuation) are still placeholders.
function placeholderKey(value) {
  const clean = text(value).normalize('NFKC').replace(/[\u0640\u00AD]/g, '').trim().toLowerCase();
  const stripped = clean.replace(/[!?.…]+$/, '').trim();
  return stripped || clean;
}
function isPlaceholder(value) {
  if (PLACEHOLDER_RE.test(placeholderKey(value))) return true;
  // Re-audit 2 fix 8: a compound placeholder ('unknown / n/a') is
  // still a placeholder; n/a folds before splitting.
  const parts = placeholderKey(value).replace(/n\/a/g, 'na').split(/[\/|·,;]+|\s[-–—]\s/)
    .map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDER_RE.test(part));
}
// Re-audit 1959 fix 15: a throwing getter reads as absent.
function safeGet(obj, key) {
  try { return obj == null ? undefined : obj[key]; } catch { return undefined; }
}
function strictFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && /^(?:true|yes|1)$/i.test(text(value)));
}

function identityKey(value) {
  // Re-audit 1959 fix 11: id identity folds leading zeros too
  // ('001' == '1'); stored ids are never rewritten.
  // Re-audit 2 fix 12/13: identity also folds accents ('Café' ==
  // 'Cafe') for matching only; the stored spelling stays verbatim.
  const key = foldDigits(text(value)).normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase();
  return /^0+(\d+)$/.test(key) ? key.replace(/^0+/, '') : key;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validWelcomeVisitOutcomeDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

const SETTLED_WORDS = new Set(['settled', 'done', 'complete', 'completed', 'resolved', 'all settled', 'mukammal', 'مکمل', 'theek', 'ٹھیک', 'sab theek', 'all done', 'sab mukammal']);
const OPEN_WORDS = new Set(['questions open', 'open', 'pending', 'questions', 'unresolved', 'not settled', 'sawal baqi', 'سوال باقی', 'baqi', 'open questions', 'pending questions']);

export function foldWelcomeVisitOutcome(value) {
  // Fix 8: extra internal whitespace and a trailing full stop do
  // not turn a recorded outcome into an unknown one.
  // Re-audit 1959 fix 12: comma/parenthesis-wrapped and Urdu/Roman
  // outcome words fold like the plain English ones.
  const clean = text(value).normalize('NFKC').toLowerCase().replace(/[-_]+/g, ' ')
    .replace(/^[([\s]+/, '').replace(/[!?.,)\]]+$/, '').replace(/\s+/g, ' ').trim();
  if (SETTLED_WORDS.has(clean)) return 'settled';
  if (OPEN_WORDS.has(clean)) return 'questions open';
  return null;
}

function answeredFlag(value) {
  if (typeof value === 'string' && /^(?:true|yes|1|done|answered|haan|ہاں|complete|completed)[!?.]*$/i.test(text(value))) return true;
  // Re-audit 1959 fix 13: 'done' / 'answered' / 'haan' / 'ہاں'
  // count as answered, like true/yes/1.
  if (strictFlag(value)) return true;
  return typeof value === 'string'
    && /^(?:done|answered|haan|ہاں|complete|completed)$/i.test(text(value).replace(/[!?.]+$/, ''));
}
function cleanQuestion(raw) {
  if (typeof raw === 'string') {
    const question = text(raw);
    // Re-audit 1959 fix 10: a placeholder is not an open question.
    return question && !isPlaceholder(question) ? { question, answered: false } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const question = text(safeGet(raw, 'question'));
  if (!question || isPlaceholder(question)) return null;
  return { question, answered: answeredFlag(safeGet(raw, 'answered')) };
}

function cleanQuestions(raw) {
  // Re-audit 2 fix 9 (cont.): a single question object (not a list)
  // is one question, the shape a hand-edited backup can carry.
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) raw = [raw];
  const items = typeof raw === 'string'
    // Re-audit 1959 fix 14: a semicolon-joined question string
    // (the CSV shape) splits back into its questions.
    ? raw.split(/[\n;]/).map(cleanQuestion).filter(Boolean)
    : Array.isArray(raw) ? raw.map(cleanQuestion).filter(Boolean) : [];
  // Fix 10: the same question listed twice (case/whitespace/invisible
  // variants) is one question; if any copy is answered, it is answered.
  const byKey = new Map();
  for (const item of items) {
    const key = identityKey(item.question);
    const existing = byKey.get(key);
    if (existing) existing.answered = existing.answered || item.answered;
    else byKey.set(key, { ...item });
  }
  return [...byKey.values()];
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Fix 9 (cont.): a deleted/archived/cancelled note is not a live
  // welcome-visit outcome and never resurfaces in lists or exports.
  const status = placeholderKey(safeGet(raw, 'status'));
  if (strictFlag(safeGet(raw, 'deleted')) || strictFlag(safeGet(raw, 'archived')) || strictFlag(safeGet(raw, 'cancelled'))
    || strictFlag(safeGet(raw, 'isDeleted')) || strictFlag(safeGet(raw, 'isArchived'))
    || ['deleted', 'archived', 'cancelled', 'canceled', 'void', 'voided', 'trashed'].includes(status)) return null;
  const id = text(safeGet(raw, 'id'));
  const customerRaw = safeGet(raw, 'customer') ?? safeGet(raw, 'customer_name') ?? safeGet(raw, 'customerName');
  const customer = isPlaceholder(customerRaw) ? '' : text(customerRaw);
  // Re-audit 2 fix 9 (cont.): a slash YMD date ('2026/11/10') is
  // the same day; stored output stays YYYY-MM-DD.
  const date = foldDigits(text(safeGet(raw, 'date') ?? safeGet(raw, 'visit_date') ?? safeGet(raw, 'visitDate')))
    .replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, '$1-$2-$3');
  if (!id || !customer) return null;
  if (!validWelcomeVisitOutcomeDate(date)) return null;
  const openQuestions = cleanQuestions(safeGet(raw, 'openQuestions') ?? safeGet(raw, 'open_questions') ?? safeGet(raw, 'questions'));
  let outcome = foldWelcomeVisitOutcome(safeGet(raw, 'outcome'));
  if (!outcome) outcome = openQuestions.some((q) => !q.answered) ? 'questions open' : 'settled';
  const note = isPlaceholder(safeGet(raw, 'note')) ? '' : text(safeGet(raw, 'note'));
  return { id, customer, date, outcome, openQuestions, note };
}

export function normalizeWelcomeVisitOutcomeList(list) {
  // Re-audit 2 fix 9/10: a single-object record and an
  // {items:[...]} wrapper load like the plain list.
  if (list && typeof list === 'object' && !Array.isArray(list)) {
    const wrapped = safeGet(list, 'items') ?? safeGet(list, 'outcomes') ?? safeGet(list, 'list');
    list = Array.isArray(wrapped) ? wrapped : [list];
  }
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    const idKey = identityKey(entry.id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    out.push(entry);
  }
  return out;
}

export function recordWelcomeVisitOutcome(list, raw) {
  const clean = normalizeWelcomeVisitOutcomeList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => identityKey(item.id) === identityKey(entry.id))) return clean;
  return [...clean, entry];
}

export function removeWelcomeVisitOutcome(list, id) {
  const clean = normalizeWelcomeVisitOutcomeList(list);
  const wanted = identityKey(id);
  if (!wanted) return clean;
  return clean.filter((item) => identityKey(item.id) !== wanted);
}

export function findWelcomeVisitOutcome(list, id) {
  const clean = normalizeWelcomeVisitOutcomeList(list);
  const wanted = identityKey(id);
  if (!wanted) return null;
  return clean.find((item) => identityKey(item.id) === wanted) || null;
}

export function addWelcomeVisitOpenQuestion(list, id, question) {
  const clean = normalizeWelcomeVisitOutcomeList(list);
  const wanted = identityKey(id);
  const entry = cleanQuestion(question);
  if (!wanted || !entry) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (identityKey(item.id) !== wanted) return item;
    // Fix 11: re-adding an already-open question (any case/whitespace
    // variant) is a no-op; re-adding an answered one reopens it
    // instead of listing it twice.
    const key = identityKey(entry.question);
    const existing = item.openQuestions.find((q) => identityKey(q.question) === key);
    if (existing && !existing.answered) return item;
    changed = true;
    if (existing) {
      return {
        ...item,
        openQuestions: item.openQuestions.map((q) => (q === existing ? { ...q, answered: false } : q)),
      };
    }
    return { ...item, openQuestions: [...item.openQuestions, entry] };
  });
  return changed ? out : clean;
}

export function answerWelcomeVisitQuestion(list, id, question) {
  const clean = normalizeWelcomeVisitOutcomeList(list);
  const wanted = identityKey(id);
  const wantedQuestion = identityKey(question);
  if (!wanted || !wantedQuestion) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (identityKey(item.id) !== wanted) return item;
    let answeredOne = false;
    const openQuestions = item.openQuestions.map((q) => {
      if (!answeredOne && !q.answered && identityKey(q.question) === wantedQuestion) {
        answeredOne = true;
        return { ...q, answered: true };
      }
      return q;
    });
    if (!answeredOne) return item;
    changed = true;
    return { ...item, openQuestions };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.customer !== b.customer) return a.customer < b.customer ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function welcomeVisitOutcomeSorted(list) {
  return normalizeWelcomeVisitOutcomeList(list).sort(compareEntries);
}

export function outcomesForCustomer(list, customer) {
  // Fix 12: lookup matches case/whitespace/invisible variants of
  // the same customer name, the way the operator types it.
  const wanted = identityKey(customer);
  if (!wanted) return [];
  return welcomeVisitOutcomeSorted(list).filter((item) => identityKey(item.customer) === wanted);
}

export function notesWithOpenQuestions(list) {
  return welcomeVisitOutcomeSorted(list).filter((item) =>
    item.openQuestions.some((q) => !q.answered));
}

export function openQuestionsForCustomer(list, customer) {
  const wanted = identityKey(customer);
  if (!wanted) return [];
  const out = [];
  for (const item of outcomesForCustomer(list, customer)) {
    for (const q of item.openQuestions) {
      if (!q.answered) out.push({ noteId: item.id, date: item.date, question: q.question });
    }
  }
  return out;
}

export function welcomeVisitOutcomeCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of welcomeVisitOutcomeSorted(list)) {
    const key = identityKey(item.customer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

export function welcomeVisitOutcomeSummaryText(list) {
  const clean = normalizeWelcomeVisitOutcomeList(list);
  if (!clean.length) return 'No welcome visit outcomes recorded.';
  const open = notesWithOpenQuestions(list).length;
  return `${clean.length} welcome visit outcome${clean.length === 1 ? '' : 's'} recorded, ${open} with open question${open === 1 ? '' : 's'} still to answer.`;
}

export function welcomeVisitOutcomeText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No welcome visit outcome recorded.';
  const open = clean.openQuestions.filter((q) => !q.answered).map((q) => q.question);
  const answered = clean.openQuestions.filter((q) => q.answered).map((q) => q.question);
  const questions = open.length ? ` Open questions: ${open.join('; ')}.` : '';
  const done = answered.length ? ` Answered: ${answered.join('; ')}.` : '';
  const note = clean.note ? ` ${clean.note.replace(/\.+$/, '')}.` : '';
  return `${clean.date}: welcome visit for ${clean.customer} — ${clean.outcome}.${questions}${done}${note}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function welcomeVisitOutcomeHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No welcome visit outcome recorded.</p>';
  return `<p>${escapeHtml(welcomeVisitOutcomeText(entry))}</p>`;
}

export function welcomeVisitOutcomeAllHtml(list) {
  const sorted = welcomeVisitOutcomeSorted(list);
  if (!sorted.length) return '<p>No welcome visit outcomes recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(welcomeVisitOutcomeText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  // Fix 13: a cell starting with = + - @ (or whitespace before one)
  // is a spreadsheet formula when the export is opened — neutralise
  // it. Every cell stays quoted, as before.
  // Re-audit 2 fix 11: a fullwidth formula lead ('＝') folds to
  // '=' and a pipe lead is neutralised too.
  let clean = String(value ?? '').replace(/\r/g, ' ').normalize('NFKC');
  if (/^[\t ]*[=+\-@|]/.test(clean)) clean = `'${clean}`;
  return `"${clean.replace(/"/g, '""')}"`;
}

export function welcomeVisitOutcomeCsv(list) {
  const sorted = welcomeVisitOutcomeSorted(list);
  const header = ['id', 'customer', 'date', 'outcome', 'open questions', 'answered questions', 'note'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.date,
    item.outcome,
    item.openQuestions.filter((q) => !q.answered).map((q) => q.question).join('; '),
    item.openQuestions.filter((q) => q.answered).map((q) => q.question).join('; '),
    item.note,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function welcomeVisitOutcomeFilename() {
  return 'welcome-visit-outcomes.csv';
}
