// Plan 192 (Plan 101-202) — New Collector Onboarding Checklist.
//
// A new collector learns the job by shadowing and memory, so some
// steps (shop routines, record-keeping, handover rules) are taught
// and others are missed. This module writes those steps down, one
// checklist per new collector, each step showing its own status, so
// a second collector can be brought in consistently.
//
// What this module is NOT, stated plainly:
//   - It is not customer onboarding. The new-connection onboarding
//     checklist and the new-customer check-in modules are neither
//     read nor written here; this covers staff onboarding only.
//   - It is not an assignment. It never assigns mohallas, routes,
//     or payments by itself, and it never changes any bill,
//     payment, route, or customer record: ticking a step moves only
//     that step's own marker inside its own checklist.
//   - It is not a settlement, commission, or performance record.
//     Collector assignment, settlement, commission, and performance
//     modules are neither read nor written here.
//   - It is not a task list that reassigns work. A step is plain
//     text only; ticking it never creates, closes, or reassigns any
//     other record.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     and never touches another record type.
//   - Unknown fields are dropped, so no mohalla, route, bill,
//     payment, customer, or sending field can ever creep into a
//     checklist record.
//   - One checklist per collector (case-insensitive): a second
//     checklist for the same collector is refused outright, so a
//     collector can never quietly carry two conflicting checklists.
//   - Duplicate ids are never rewritten, and there is no edit
//     function at all: a checklist is recorded, a step is ticked or
//     unticked, or the checklist is removed — never silently
//     rewritten.
//   - Completed checklists stay as history: ticking the last step
//     only marks the checklist complete, it never removes it.

function text(value) {
  const raw = typeof value === 'string' ? value
    : (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  // Tatweel never splits a name; the spelling shown is preserved
  // (fullwidth folds only in keyOf, for identity matching).
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldDigits(value) {
  // Keycap, Devanagari and Bengali digits are the same digits too.
  return String(value ?? '').replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.charCodeAt(0) - 0x09E6))
    .replace(/\uFF0D/g, '-');
}

// Arabic-script letter variants are one identity for matching; the
// first spelling seen stays the one shown.
function foldArabic(value) {
  return String(value).replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
    .replace(/\u0629/g, '\u06C1').replace(/\u0649/g, '\u06CC');
}

function keyOf(value) { return foldArabic(foldDigits(text(value).normalize('NFKC'))).toLowerCase(); }
const PLACEHOLDERS = new Set(['unknown','test','testing','dummy','sample','example','n/a','na','none','null','tbd','placeholder','xxx','-','--','نامعلوم','معلوم نہیں','ٹیسٹ']);
// Compound placeholders (نامعلوم۔ / معلوم نہیں / unknown:) are
// nobody; a single letter or a substring is never a placeholder.
function isPlaceholder(value) { return PLACEHOLDERS.has(keyOf(value).replace(/[\s:\u06D4.]+$/, '')); }

// Read one field past damaged (throwing) primaries: alternate stored
// keys are read separately, the first usable value wins.
function readField(record, keys) {
  for (const key of keys) {
    try {
      const value = record ? record[key] : undefined;
      if (value !== undefined && value !== null && value !== '') return value;
    } catch { /* damaged field, try the alternate */ }
  }
  return undefined;
}


function isGone(record) {
  if (!record || typeof record !== 'object') return false;
  // A written نہیں (no) is never a gone flag.
  const flag = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', 'on', '1', 'ہاں'].includes(v.normalize('NFKC').trim().toLowerCase().replace(/[\s:\u06D4.]+$/, '')));
  if (['deleted', 'archived', 'cancelled', 'canceled', 'void', 'optOut', 'optedOut', 'opt_out', 'voided', 'removed']
    .some((key) => flag(readField(record, [key])))) return true;
  const clean = (v) => keyOf(v).replace(/[\s:\u06D4.]+$/, '').replace(/[\s-]+/g, '_');
  return ['deleted', 'archived', 'cancelled', 'canceled', 'void', 'voided', 'removed', 'opt_out', 'opted_out', 'منسوخ', 'حذف']
    .includes(clean(readField(record, ['status'])))
    || ['deleted', 'archived', 'cancelled', 'canceled', 'void', 'voided', 'removed', 'opt_out', 'opted_out', 'منسوخ', 'حذف']
      .includes(clean(readField(record, ['state'])));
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
  const raw = String(value);
  const safe = /^\s*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20\u2212]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function normalizeDate(value) {
  const date = foldDigits(text(value));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const year = Number(date.slice(0, 4));
  if (year === 0) return null;
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  if (month < 1 || month > 12) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > maxDay) return null;
  return date;
}

// A stored slash / single-digit / Indic-digit date reads
// canonically; normalizeDate above stays the strict validator and
// the stored record itself is never rewritten.
function storedDate(value) {
  const match = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(foldDigits(text(value)));
  if (!match) return null;
  const canonical = `${match[1]}-${String(Number(match[2])).padStart(2, '0')}-${String(Number(match[3])).padStart(2, '0')}`;
  return normalizeDate(canonical);
}

function normalizeStep(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const step = text(readField(raw, ['step', 'title', 'name', 'step_name']));
  if (!step || isPlaceholder(step)) return null;
  const doneRaw = readField(raw, ['done', 'completed', 'is_done', 'isDone']);
  const done = doneRaw === true || doneRaw === 1
    || (typeof doneRaw === 'string' && ['true', '1', 'yes', 'on', 'done', 'complete', 'completed', 'ہاں']
      .includes(doneRaw.normalize('NFKC').trim().toLowerCase().replace(/[\s:\u06D4.]+$/, '')));
  const date = done ? storedDate(readField(raw, ['date', 'checked_date', 'completed_date'])) : null;
  const checkedBy = readField(raw, ['checkedBy', 'checked_by', 'checker']);
  const note = readField(raw, ['note', 'notes', 'remark']);
  return {
    step,
    done,
    date,
    checkedBy: done && !isPlaceholder(checkedBy) ? text(checkedBy) : '',
    note: isPlaceholder(note) ? '' : text(note),
  };
}

function normalizeStepList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    const step = normalizeStep(entry);
    if (!step) continue;
    const key = keyOf(step.step).replace(/[-_]+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(step);
  }
  return out;
}

function normalizeChecklist(raw) {
  if (!raw || typeof raw !== 'object' || isGone(raw)) return null;
  const id = text(readField(raw, ['id', 'checklist_id', 'checklistId']));
  const collector = text(readField(raw, ['collector', 'collector_name', 'collectorName', 'name']));
  if (!id || !collector || isPlaceholder(id) || isPlaceholder(collector)) return null;
  const steps = normalizeStepList(readField(raw, ['steps', 'checklist_steps', 'checklistSteps', 'items']));
  if (!steps.length) return null;
  return { id, collector, steps };
}

function normalizeChecklistList(raw) {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set();
  const seenCollectors = new Set();
  const out = [];
  for (const entry of raw) {
    const checklist = normalizeChecklist(entry);
    if (!checklist) continue;
    if (seenIds.has(keyOf(checklist.id))) continue;
    const collectorKey = keyOf(checklist.collector);
    if (seenCollectors.has(collectorKey)) continue;
    seenIds.add(keyOf(checklist.id));
    seenCollectors.add(collectorKey);
    out.push(checklist);
  }
  return out;
}

function findChecklist(list, id) {
  const wanted = keyOf(id);
  if (!wanted) return null;
  return normalizeChecklistList(list).find((entry) => keyOf(entry.id) === wanted) || null;
}

function recordChecklist(list, raw) {
  const entries = normalizeChecklistList(list);
  const checklist = normalizeChecklist(raw);
  if (!checklist) return entries;
  if (entries.some((entry) => keyOf(entry.id) === keyOf(checklist.id))) return entries;
  if (entries.some((entry) => keyOf(entry.collector) === keyOf(checklist.collector))) return entries;
  return [...entries, checklist];
}

function removeChecklist(list, id) {
  const wanted = keyOf(id);
  if (!wanted) return normalizeChecklistList(list);
  return normalizeChecklistList(list).filter((entry) => keyOf(entry.id) !== wanted);
}

function tickChecklistStep(list, id, stepName, tick) {
  const wanted = keyOf(id);
  const wantedStep = keyOf(stepName).replace(/[-_]+/g, ' ');
  if (!wanted || !wantedStep) return normalizeChecklistList(list);
  const date = storedDate(tick && readField(tick, ['date', 'checked_date', 'completed_date']));
  if (!date) return normalizeChecklistList(list);
  const tickCheckedBy = tick && readField(tick, ['checkedBy', 'checked_by', 'checker']);
  const tickNote = tick && readField(tick, ['note', 'notes', 'remark']);
  return normalizeChecklistList(list).map((entry) => {
    if (keyOf(entry.id) !== wanted) return entry;
    const steps = entry.steps.map((step) =>
      keyOf(step.step).replace(/[-_]+/g, ' ') === wantedStep
        ? { ...step, done: true, date,
            checkedBy: (text(tickCheckedBy) && !isPlaceholder(tickCheckedBy) ? text(tickCheckedBy) : '') || step.checkedBy,
            note: (isPlaceholder(tickNote) ? '' : text(tickNote)) || step.note }
        : step
    );
    return { ...entry, steps };
  });
}

function untickChecklistStep(list, id, stepName) {
  const wanted = keyOf(id);
  const wantedStep = keyOf(stepName).replace(/[-_]+/g, ' ');
  if (!wanted || !wantedStep) return normalizeChecklistList(list);
  return normalizeChecklistList(list).map((entry) => {
    if (keyOf(entry.id) !== wanted) return entry;
    const steps = entry.steps.map((step) =>
      keyOf(step.step).replace(/[-_]+/g, ' ') === wantedStep
        ? { ...step, done: false, date: null, checkedBy: '' }
        : step
    );
    return { ...entry, steps };
  });
}

function checklistsSorted(list) {
  return normalizeChecklistList(list).sort((a, b) => {
    const byCollector = a.collector.localeCompare(b.collector, undefined, { numeric: true, sensitivity: 'base' });
    if (byCollector !== 0) return byCollector;
    return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
  });
}

function checklistsForCollector(list, query) {
  const wanted = keyOf(query);
  if (!wanted) return checklistsSorted(list);
  if (isPlaceholder(query)) return [];
  return checklistsSorted(list).filter((entry) => keyOf(entry.collector).includes(wanted));
}

function isChecklistComplete(entry) {
  const clean = normalizeChecklist(entry);
  return !!clean && clean.steps.every((step) => step.done);
}

function completedChecklists(list) {
  return checklistsSorted(list).filter(isChecklistComplete);
}

function pendingChecklists(list) {
  return checklistsSorted(list).filter((entry) => !isChecklistComplete(entry));
}

function starterCollectorSteps() {
  return [
    'Shop opening and closing routine',
    'Receipt book and record-keeping',
    'Cash handover rules',
    'Collection trust and customer manner',
    'Fault visit note handover',
  ];
}

function checklistSummaryText(list) {
  const entries = normalizeChecklistList(list);
  const done = entries.filter(isChecklistComplete).length;
  return `${done}/${entries.length} collector checklists complete`;
}

function checklistText(entry) {
  const clean = normalizeChecklist(entry);
  if (!clean) return '';
  const lines = [`${clean.collector} [${isChecklistComplete(clean) ? 'complete' : 'in progress'}]`];
  for (const step of clean.steps) {
    const mark = step.done ? 'done' : 'not done';
    const parts = step.done ? [step.date, step.checkedBy ? `checked by ${step.checkedBy}` : ''].filter(Boolean) : [];
    const detail = parts.length ? ` (${parts.join(', ')})` : '';
    lines.push(`- ${step.step} [${mark}]${detail}`);
    if (step.note) lines.push(`  Note: ${step.note}`);
  }
  return lines.join('\n');
}

function checklistHtml(entry) {
  const clean = normalizeChecklist(entry);
  if (!clean) return '';
  const status = isChecklistComplete(clean) ? 'complete' : 'in progress';
  const items = clean.steps.map((step) => {
    const mark = step.done ? 'done' : 'not done';
    const parts = step.done ? [step.date, step.checkedBy ? `checked by ${step.checkedBy}` : ''].filter(Boolean) : [];
    const detail = parts.length ? ` (${escapeHtml(parts.join(', '))})` : '';
    const note = step.note ? `<br>Note: ${escapeHtml(step.note)}` : '';
    return `<li>${escapeHtml(step.step)} [${mark}]${detail}${note}</li>`;
  }).join('');
  return `<p><strong>${escapeHtml(clean.collector)}</strong> [${status}]</p><ul>${items}</ul>`;
}

function checklistAllHtml(list) {
  return checklistsSorted(list).map(checklistHtml).join('');
}

function checklistCsv(list) {
  const rows = [['id', 'collector', 'step', 'done', 'date', 'checkedBy', 'note', 'checklistComplete']];
  for (const entry of checklistsSorted(list)) {
    for (const step of entry.steps) {
      rows.push([
        entry.id,
        entry.collector,
        step.step,
        step.done ? 'done' : 'not done',
        step.date || '',
        step.checkedBy,
        step.note,
        isChecklistComplete(entry) ? 'complete' : 'in progress',
      ]);
    }
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

function checklistFilename() {
  return 'collector-onboarding.csv';
}

export {
  normalizeDate,
  normalizeStep,
  normalizeStepList,
  normalizeChecklist,
  normalizeChecklistList,
  findChecklist,
  recordChecklist,
  removeChecklist,
  tickChecklistStep,
  untickChecklistStep,
  checklistsSorted,
  checklistsForCollector,
  isChecklistComplete,
  completedChecklists,
  pendingChecklists,
  starterCollectorSteps,
  checklistSummaryText,
  checklistText,
  checklistHtml,
  checklistAllHtml,
  checklistCsv,
  checklistFilename,
};
