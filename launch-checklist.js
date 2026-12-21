// Plan 261 (Plan 203-350) — New-mohalla launch checklist.
//
// Once a new mohalla is approved for expansion, the launch itself
// (first connections, collector route, announcements) has no ordered
// checklist, so launch steps are improvised. This module adds only
// the missing piece: one launch checklist per new mohalla — launch
// steps in order, owner per step, done date per step.
//
// What this module is NOT, stated plainly:
//   - It is not the expansion readiness checklist. That checklist
//     judges whether a mohalla is ready before approval — fixed
//     readiness steps plus a go/no-go note — and it is neither read
//     nor rewritten here. This module covers execution after
//     approval only, and it imports nothing.
//   - It never changes a coverage register, any bill, or any
//     payment. Recording a launch never changes any of those, and
//     this module holds no coverage, bill, or payment field, so
//     there is nothing here that could rewrite one.
//   - A launch shows ticked and unticked steps in order, and a
//     launch cannot be marked complete with unticked steps unless
//     a reason is recorded.
//   - A launch is never edited, only ticked and annotated. There
//     is no edit function: only record, tick a step, mark complete,
//     annotate, and remove. A dated follow-up never rewrites the
//     mohalla, the approved date, the steps, the completion, or
//     the reason.
//   - One launch checklist per new mohalla: a second checklist
//     for the same mohalla is refused.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A record with no id, no mohalla, no strict approved date,
//     or no steps is refused outright. Every step needs its step
//     text and its owner, and a done date must be a real date or
//     empty (unticked). Unknown fields are dropped, so a record
//     can never grow a coverage, bill, payment, or sending field.
//   - A duplicate id is never rewritten, and a second checklist
//     for the same mohalla is refused.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  return typeof value === 'string'
    ? value.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
    : '';
}

const PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'not_set', 'n/a', 'n.a', 'na', '-', '--', '\u2014', '\u2013', 'none', 'null', 'undefined', 'unknown', 'tbd', '.', '...']);
function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xFF10) return String(code - 0xFF10);
    if (code >= 0x06F0) return String(code - 0x06F0);
    return String(code - 0x0660);
  });
}
function isPlaceholder(value) {
  const folded = foldFullwidthLetters(text(value)).toLowerCase().replace(/\s+/g, ' ')
    .replace(/^[\s([{<"'`]+/, '').replace(/[\s)\]}>"'`.,;:!?]+$/, '');
  return PLACEHOLDERS.has(folded);
}
function csvFormulaGuard(cell) {
  return /^[=+\-@\t\r|%]/.test(cell) ? `'${cell}` : cell;
}
function foldFullwidthLetters(value) {
  return String(value).replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String.fromCharCode(code >= 0xFF41 ? code - 0xFF41 + 97 : code - 0xFF21 + 65);
  });
}
function canonDateText(value) {
  return foldDigits(value).replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3');
}
function canonIdKey(value) {
  return foldFullwidthLetters(String(value)).toLowerCase().replace(/\s+/g, '')
    .replace(/(^|[^0-9])0+([0-9])/g, '$1$2');
}
function canonTextKey(value) {
  return foldFullwidthLetters(String(value)).toLowerCase().replace(/\s+/g, ' ').trim();
}
function isDeletedRow(raw) {
  const flag = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes'].includes(foldFullwidthLetters(v).trim().toLowerCase()));
  if (flag(raw.deleted) || flag(raw.archived)) return true;
  const state = typeof raw.status === 'string' ? foldFullwidthLetters(raw.status).trim().toLowerCase() : '';
  return state === 'deleted' || state === 'archived' || state === 'trashed' || state === 'removed';
}



function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validLaunchChecklistDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function cleanFollowup(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = canonDateText(text(raw.date));
  const note = text(raw.note);
  if (!validLaunchChecklistDate(date) || !note || isPlaceholder(note)) return null;
  return { date, note };
}

function cleanStep(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const step = text(raw.step);
  const owner = text(raw.owner);
  if (!step || !owner || isPlaceholder(step) || isPlaceholder(owner)) return null;
  const doneDate = canonDateText(text(raw.doneDate));
  if (doneDate !== '' && !validLaunchChecklistDate(doneDate)) return null;
  return { step, owner, doneDate };
}

function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (isDeletedRow(raw)) return null;
  const id = text(raw.id);
  const mohalla = text(raw.mohalla);
  const approvedDate = canonDateText(text(raw.approvedDate));
  if (!id || !mohalla || isPlaceholder(id) || isPlaceholder(mohalla)) return null;
  if (!validLaunchChecklistDate(approvedDate)) return null;
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) return null;
  const seenSteps = new Set();
  const steps = [];
  for (const rawStep of raw.steps) {
    const step = cleanStep(rawStep);
    if (!step) return null;
    const key = canonTextKey(step.step);
    if (seenSteps.has(key)) return null;
    seenSteps.add(key);
    steps.push(step);
  }
  if (steps.some((step) => step.doneDate !== '' && step.doneDate < approvedDate)) return null;
  const complete = raw.complete === true;
  const unticked = steps.some((step) => step.doneDate === '');
  const rawReason = text(raw.incompleteReason);
  if (complete && unticked && (!rawReason || isPlaceholder(rawReason))) return null;
  const incompleteReason = complete && unticked ? rawReason : '';
  const seenFollowups = new Set();
  const followups = [];
  if (Array.isArray(raw.followups)) {
    for (const rawFollowup of raw.followups) {
      const followup = cleanFollowup(rawFollowup);
      if (!followup) continue;
      const key = `${followup.date}|${canonTextKey(followup.note)}`;
      if (seenFollowups.has(key)) continue;
      seenFollowups.add(key);
      followups.push(followup);
    }
  }
  return { id, mohalla, approvedDate, steps, complete, incompleteReason, followups };
}

function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}

export function normalizeLaunchChecklistList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenMohallas = new Set();
  const out = [];
  for (const raw of list) {
    let entry = null;
    try { entry = normalizeEntry(raw); } catch { entry = null; }
    if (!entry) continue;
    if (seenIds.has(canonIdKey(entry.id))) continue;
    const key = canonTextKey(entry.mohalla);
    if (seenMohallas.has(key)) continue;
    seenIds.add(canonIdKey(entry.id));
    seenMohallas.add(key);
    out.push(entry);
  }
  return out;
}

export function recordLaunchChecklist(list, raw) {
  const clean = normalizeLaunchChecklistList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => canonIdKey(item.id) === canonIdKey(entry.id))) return clean;
  if (clean.some((item) => canonTextKey(item.mohalla) === canonTextKey(entry.mohalla))) return clean;
  return [...clean, entry];
}

export function removeLaunchChecklist(list, id) {
  const clean = normalizeLaunchChecklistList(list);
  const wanted = text(id);
  if (!wanted) return clean;
  return clean.filter((item) => item.id !== wanted);
}

export function findLaunchChecklist(list, id) {
  const clean = normalizeLaunchChecklistList(list);
  const wanted = text(id);
  if (!wanted) return null;
  return clean.find((item) => item.id === wanted) || null;
}

export function addLaunchChecklistNote(list, id, date, note) {
  const clean = normalizeLaunchChecklistList(list);
  const wanted = text(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id !== wanted) return item;
    const key = `${followup.date}|${canonTextKey(followup.note)}`;
    if (item.followups.some((f) => `${f.date}|${canonTextKey(f.note)}` === key)) return item;
    changed = true;
    return { ...item, followups: [...item.followups, followup] };
  });
  return changed ? out : clean;
}

// Tick one step of a launch: the step is named by its step text
// (first spelling kept, matched case-insensitively) and the done
// date must be a real date. An unknown step, a bad date, or an
// already-ticked step leaves the list unchanged.
export function tickLaunchChecklistStep(list, id, step, doneDate) {
  const clean = normalizeLaunchChecklistList(list);
  const wanted = text(id);
  const stepText = text(step);
  const date = canonDateText(text(doneDate));
  if (!wanted || !stepText || !validLaunchChecklistDate(date)) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id !== wanted || item.complete || date < item.approvedDate) return item;
    const index = item.steps.findIndex((entry) => canonTextKey(entry.step) === canonTextKey(stepText));
    if (index === -1 || item.steps[index].doneDate !== '') return item;
    changed = true;
    const steps = item.steps.map((entry, i) => (i === index ? { ...entry, doneDate: date } : entry));
    return { ...item, steps };
  });
  return changed ? out : clean;
}

// Mark a launch complete. With every step ticked it completes
// plainly; with unticked steps it completes only when a reason is
// recorded. With unticked steps and no reason, the list is
// unchanged.
export function completeLaunchChecklist(list, id, reason) {
  const clean = normalizeLaunchChecklistList(list);
  const wanted = text(id);
  const reasonRaw = text(reason);
  const reasonText = isPlaceholder(reasonRaw) ? '' : reasonRaw;
  if (!wanted) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id !== wanted || item.complete) return item;
    const unticked = item.steps.some((step) => step.doneDate === '');
    if (unticked && !reasonText) return item;
    changed = true;
    return { ...item, complete: true, incompleteReason: unticked ? reasonText : '' };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.approvedDate !== b.approvedDate) return a.approvedDate < b.approvedDate ? -1 : 1;
  if (a.mohalla.toLowerCase() !== b.mohalla.toLowerCase()) return a.mohalla.toLowerCase() < b.mohalla.toLowerCase() ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function launchChecklistSorted(list) {
  return normalizeLaunchChecklistList(list).sort(compareEntries);
}

export function launchesForMohalla(list, mohalla) {
  const wanted = canonTextKey(text(mohalla));
  if (!wanted) return [];
  return launchChecklistSorted(list).filter((item) => canonTextKey(item.mohalla) === wanted);
}

export function launchChecklistMohallas(list) {
  const seen = new Set();
  const out = [];
  for (const item of launchChecklistSorted(list)) {
    const key = item.mohalla.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.mohalla);
  }
  return out;
}

export function launchChecklistUntickedSteps(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return [];
  return clean.steps.filter((step) => step.doneDate === '');
}

export function launchChecklistProgress(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return { done: 0, total: 0 };
  const done = clean.steps.filter((step) => step.doneDate !== '').length;
  return { done, total: clean.steps.length };
}

export function launchChecklistStatus(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'no launch checklist recorded';
  const { done, total } = launchChecklistProgress(clean);
  if (clean.complete && clean.incompleteReason) return `complete — ${total - done} step${total - done === 1 ? '' : 's'} unticked, reason recorded`;
  if (clean.complete) return 'complete';
  return `in progress — ${done}/${total} steps done`;
}

export function launchChecklistSummaryText(list) {
  const clean = normalizeLaunchChecklistList(list);
  if (!clean.length) return 'No launch checklists recorded.';
  const complete = clean.filter((item) => item.complete).length;
  const inProgress = clean.length - complete;
  return `${clean.length} launch checklist${clean.length === 1 ? '' : 's'}: ${complete} complete, ${inProgress} in progress.`;
}

function stepText(step, index) {
  const done = step.doneDate === '' ? 'not done' : `done ${step.doneDate}`;
  return `${index + 1}. ${step.step} (${step.owner}) — ${done}`;
}

export function launchChecklistText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No launch checklist recorded.';
  const { done, total } = launchChecklistProgress(clean);
  const steps = clean.steps.map(stepText).join('; ');
  const reason = clean.complete && clean.incompleteReason
    ? ` Reason for unticked steps: ${clean.incompleteReason.replace(/\.+$/, '')}.`
    : '';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `Launch for ${clean.mohalla} (approved ${clean.approvedDate}): ${done}/${total} steps done — ${launchChecklistStatus(clean)}. Steps: ${steps}.${reason}${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function launchChecklistHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No launch checklist recorded.</p>';
  return `<p>${escapeHtml(launchChecklistText(clean))}</p>`;
}

export function launchChecklistAllHtml(list) {
  const sorted = launchChecklistSorted(list);
  if (!sorted.length) return '<p>No launch checklists recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(launchChecklistText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  return `"${csvFormulaGuard(String(value ?? '')).replace(/"/g, '""')}"`;
}

export function launchChecklistCsv(list) {
  const sorted = launchChecklistSorted(list);
  const header = ['id', 'mohalla', 'approved date', 'steps', 'complete', 'incomplete reason', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.mohalla,
    item.approvedDate,
    item.steps.map((step) => `${step.step} | ${step.owner} | ${step.doneDate || 'not done'}`).join('; '),
    item.complete ? 'yes' : 'no',
    item.incompleteReason,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function launchChecklistFilename() {
  return 'launch-checklists.csv';
}
