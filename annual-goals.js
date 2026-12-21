/**
 * annual-goals.js — Plan 198: owner annual goals tracker.
 *
 * The year's intentions stay visible and reviewable, separate from
 * the day-to-day numbers. One record per goal: year, goal in plain
 * words, target exactly as the owner entered it, status
 * not-started/in-progress/done, a review note, and dated progress
 * notes. Past years stay as history — nothing here ever drops a
 * past year, and recording or completing a goal never changes any
 * bill, payment, customer, or route record.
 *
 * How the module keeps those fences:
 *   - It is pure and import-free: the caller supplies every
 *     record, and the module never reads storage, the clock,
 *     or the network, and never touches another record type.
 *   - Unknown fields are dropped, so no bill, payment,
 *     customer, route, or sending field can ever creep into a
 *     goal.
 *   - Duplicate ids are never rewritten.
 *   - There is no edit function at all: only record, remove,
 *     set-status, and add-note. A goal's year, goal text, and
 *     target never move once recorded.
 *   - Targets are kept exactly as entered, never parsed or
 *     totalled: no progress percentage and no score exist here.
 *   - Inputs are never mutated: every function returns new
 *     records.
 *   - dashboard-collection-target.js (the monthly collection
 *     target) and collection-forecaster.js are neither read nor
 *     written here — those are monthly operational targets,
 *     not the owner's annual intentions.
 */

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Urdu/Arabic-Indic digits read as ASCII, so a year or date typed either way is the same. */
function foldDigits(value) {
  return String(value)
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    })
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

/** One-line plain text: bidi controls dropped, newlines/spacing collapsed, so text cannot forge lines. */
function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** An id as text: a numeric id (0 is real) is kept, a boolean is refused. */
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return cleanText(value);
}

// Matching key only: fullwidth, tatweel and invisible marks fold, so
// the same goal/id typed in another shape is still the same one; the
// stored words themselves are never rewritten.
function goalKey(value) {
  return foldDigits(cleanText(value).normalize('NFKC'))
    .replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .toLowerCase();
}

function idKey(value) {
  return goalKey(idText(value));
}

const PLACEHOLDER_WORDS = new Set(['unknown', 'unnamed', 'none', 'nil', 'null', 'tbd', 'tbc',
  'na', 'n', 'a', 'no', 'name', 'person', 'staff', 'member', 'cover', 'covering', 'goal',
  'task', 'step', 'x', 'xx', 'xxx', 'missing', 'vacant', 'unassigned', 'not', 'assigned',
  'to', 'be', 'decided', 'yet']);
// A placeholder ("Unknown", "N/A", "-", "Unknown Person") is not a real
// name/goal/label: every word must be a placeholder word, so a real name
// like "Noor Ahmed" or a real goal like "No balance due" never falls.
function isPlaceholder(value) {
  const clean = cleanText(value);
  if (!clean) return false;
  if (/^[-\u2013\u2014_?.\s]+$/.test(clean)) return true;
  const words = clean.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
  return words.length > 0 && words.every((word) => PLACEHOLDER_WORDS.has(word));
}


function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsv(value) {
  let cell = String(value).replace(/\r/g, ' ');
  // A leading formula marker is neutralised so a spreadsheet never runs it.
  if (/^[\s\u200b-\u200f\u2060\ufeff]*[=+\-@|%]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function normalizeDate(value) {
  // Slash/dot/fullwidth shapes of the same day read as that day; the
  // year keeps the same 1900-2100 bounds as a goal year.
  const raw = foldDigits(text(value));
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > maxDay) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

// A year is a whole calendar year, 1900-2100, entered as a number
// or a four-digit string. Anything else is refused, never mapped
// onto a neighbouring year.
function normalizeYear(value) {
  if (typeof value === 'number' && Number.isInteger(value)) {
    return value >= 1900 && value <= 2100 ? value : null;
  }
  const raw = foldDigits(text(value));
  if (!/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return year >= 1900 && year <= 2100 ? year : null;
}

const STATUSES = ['not-started', 'in-progress', 'done', 'archived'];

function normalizeStatus(value) {
  // Spacing/underscore variants fold ("in progress" is in-progress,
  // never resurrected as not-started); an archived/cancelled goal
  // stays archived history instead of coming back as not-started.
  const status = cleanText(value).toLowerCase().replace(/[\s_]+/g, '-').replace(/\.+$/, '');
  if (['cancelled', 'canceled', 'deleted', 'voided', 'void', 'removed'].includes(status)) return 'archived';
  return STATUSES.includes(status) ? status : 'not-started';
}

function foldStatusInput(value) {
  const status = cleanText(value).toLowerCase().replace(/[\s_]+/g, '-').replace(/\.+$/, '');
  if (['cancelled', 'canceled', 'deleted', 'voided', 'void', 'removed'].includes(status)) return 'archived';
  return STATUSES.includes(status) ? status : null;
}

function normalizeNote(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const date = normalizeDate(entry.date);
  const note = cleanText(entry.note);
  if (!date || !note || /^[.\-\u2013\u2014_ ]+$/.test(note)) return null;
  return { date, note };
}

function normalizeAnnualGoal(entry) {
  // A throwing getter on one record refuses that record alone; the
  // rest of the list is never taken down with it.
  try {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const id = idText(entry.id);
  const goal = cleanText(entry.goal);
  const year = normalizeYear(entry.year);
  if (!id || !goal || isPlaceholder(goal) || year === null) return null;
  const seenNotes = new Set();
  const notes = (Array.isArray(entry.progressNotes)
    ? entry.progressNotes.map(normalizeNote).filter(Boolean)
    : [])
    .filter((note) => {
      // A double-submitted progress note (same date, same words) counts once.
      const key = `${note.date}|${goalKey(note.note)}`;
      if (seenNotes.has(key)) return false;
      seenNotes.add(key);
      return true;
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    id,
    year,
    goal,
    // A numeric target is kept as entered; a boolean is not a target.
    target: typeof entry.target === 'number' && Number.isFinite(entry.target)
      ? String(entry.target) : cleanText(entry.target),
    status: normalizeStatus(entry.status),
    reviewNote: cleanText(entry.reviewNote),
    progressNotes: notes,
  };
  } catch { return null; }
}

function normalizeAnnualGoalList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    const goal = normalizeAnnualGoal(entry);
    if (!goal || seen.has(idKey(goal.id))) continue;
    // The same live goal in the same year (case/spacing folded) is one
    // goal; an archived one is history and never blocks a live retry.
    if (goal.status !== 'archived' && out.some((item) => item.status !== 'archived'
      && item.year === goal.year && goalKey(item.goal) === goalKey(goal.goal))) continue;
    seen.add(idKey(goal.id));
    out.push(goal);
  }
  return out;
}

function findAnnualGoal(list, id) {
  const goals = normalizeAnnualGoalList(list);
  const wanted = idText(id);
  if (!wanted) return null;
  return goals.find((goal) => idKey(goal.id) === idKey(wanted)) || null;
}

function recordAnnualGoal(list, entry) {
  const goals = normalizeAnnualGoalList(list);
  const goal = normalizeAnnualGoal(entry);
  if (!goal) return goals;
  if (goals.some((item) => idKey(item.id) === idKey(goal.id))) return goals;
  if (goal.status !== 'archived' && goals.some((item) => item.status !== 'archived'
    && item.year === goal.year && goalKey(item.goal) === goalKey(goal.goal))) return goals;
  return [...goals, goal];
}

function removeAnnualGoal(list, id) {
  const wanted = idText(id);
  if (!wanted) return normalizeAnnualGoalList(list);
  return normalizeAnnualGoalList(list).filter((goal) => idKey(goal.id) !== idKey(wanted));
}

// Setting a status changes only the status marker. An unknown
// status leaves the list unchanged, never hidden behind a fallback.
function setAnnualGoalStatus(list, id, status) {
  const wanted = foldStatusInput(status);
  if (wanted === null) return normalizeAnnualGoalList(list);
  const wantedId = idText(id);
  return normalizeAnnualGoalList(list).map((goal) =>
    idKey(goal.id) === idKey(wantedId) ? { ...goal, status: wanted } : goal,
  );
}

// A progress note is dated, always: a bad date or an empty note
// leaves the record unchanged.
function addAnnualGoalNote(list, id, date, note) {
  const dated = normalizeNote({ date, note });
  if (!dated) return normalizeAnnualGoalList(list);
  const wantedId = idText(id);
  return normalizeAnnualGoalList(list).map((goal) => {
    if (idKey(goal.id) !== idKey(wantedId)) return goal;
    // Re-adding the same dated note changes nothing, and notes stay date-ordered.
    const notes = [...goal.progressNotes, dated]
      .filter((note, index, all) => all.findIndex(
        (other) => other.date === note.date && goalKey(other.note) === goalKey(note.note),
      ) === index)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return { ...goal, progressNotes: notes };
  });
}

// Listed by year, newest year first, then goal A-Z, then id A-Z,
// so past years stay readable as history below the current year.
function annualGoalsSorted(list) {
  return normalizeAnnualGoalList(list).sort((a, b) =>
    b.year - a.year
    || a.goal.toLowerCase().localeCompare(b.goal.toLowerCase())
    || a.id.toLowerCase().localeCompare(b.id.toLowerCase()),
  );
}

function annualGoalsForYear(list, year) {
  const wanted = normalizeYear(year);
  if (wanted === null) return [];
  return annualGoalsSorted(list).filter((goal) => goal.year === wanted);
}

function annualGoalsByStatus(list, status) {
  const wanted = foldStatusInput(status);
  if (wanted === null) return [];
  return annualGoalsSorted(list).filter((goal) => goal.status === wanted);
}

function annualGoalSummaryText(list) {
  const all = normalizeAnnualGoalList(list);
  if (!all.length) return 'No annual goals recorded.';
  // Archived goals are history: named separately, never counted as not started.
  const goals = all.filter((goal) => goal.status !== 'archived');
  const archived = all.length - goals.length;
  const archivedWord = archived ? `, ${archived} archived` : '';
  if (!goals.length) return `${archived} archived annual goal${archived === 1 ? '' : 's'}.`;
  const years = new Set(goals.map((goal) => goal.year)).size;
  const done = goals.filter((goal) => goal.status === 'done').length;
  const inProgress = goals.filter((goal) => goal.status === 'in-progress').length;
  return `${goals.length} annual goal${goals.length === 1 ? '' : 's'} across ${years} year${years === 1 ? '' : 's'}: ${done} done, ${inProgress} in progress, ${goals.length - done - inProgress} not started${archivedWord}.`;
}

function annualGoalText(goal) {
  const entry = normalizeAnnualGoal(goal);
  if (!entry) return '';
  const lines = [
    `${entry.year} — ${entry.goal}`,
    `Target: ${entry.target || 'No target entered.'}`,
    `Status: ${entry.status}`,
  ];
  if (entry.reviewNote) lines.push(`Review note: ${entry.reviewNote}`);
  for (const note of entry.progressNotes) {
    lines.push(`${note.date}: ${note.note}`);
  }
  return lines.join('\n');
}

function annualGoalHtml(goal) {
  const entry = normalizeAnnualGoal(goal);
  if (!entry) return '';
  const notes = entry.progressNotes
    .map((note) => `<li>${escapeHtml(note.date)}: ${escapeHtml(note.note)}</li>`)
    .join('');
  return `<article><h4>${escapeHtml(entry.year)} — ${escapeHtml(entry.goal)}</h4>`
    + `<p>Target: ${escapeHtml(entry.target || 'No target entered.')} | Status: ${escapeHtml(entry.status)}</p>`
    + (entry.reviewNote ? `<p>Review note: ${escapeHtml(entry.reviewNote)}</p>` : '')
    + (notes ? `<ul>${notes}</ul>` : '')
    + `<p><small>Id: ${escapeHtml(entry.id)}</small></p></article>`;
}

function annualGoalsAllHtml(list) {
  return annualGoalsSorted(list).map(annualGoalHtml).join('');
}

function annualGoalsCsv(list) {
  const rows = [['id', 'year', 'goal', 'target', 'status', 'reviewNote', 'progressNotes']];
  for (const goal of annualGoalsSorted(list)) {
    rows.push([
      goal.id,
      String(goal.year),
      goal.goal,
      goal.target,
      goal.status,
      goal.reviewNote,
      goal.progressNotes.map((note) => `${note.date}: ${note.note}`).join(' | '),
    ]);
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

function annualGoalsFilename() {
  return 'annual-goals.csv';
}

export {
  normalizeDate,
  normalizeYear,
  normalizeStatus,
  normalizeAnnualGoal,
  normalizeAnnualGoalList,
  findAnnualGoal,
  recordAnnualGoal,
  removeAnnualGoal,
  setAnnualGoalStatus,
  addAnnualGoalNote,
  annualGoalsSorted,
  annualGoalsForYear,
  annualGoalsByStatus,
  annualGoalSummaryText,
  annualGoalText,
  annualGoalHtml,
  annualGoalsAllHtml,
  annualGoalsCsv,
  annualGoalsFilename,
};
