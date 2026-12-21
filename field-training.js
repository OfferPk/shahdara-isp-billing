// Plan 251 (Plan 203-350) — Field training note per technician.
//
// Field skills are learned on the job — splicing, pole work, ONU
// setup — but there was no record of who has practised what, so a
// technician could be sent to a job they had never done. This module
// adds only the missing piece: one training note per technician per
// field skill — the technician, the skill in plain words, the date
// practised or observed, who observed it, and a note.
//
// The fences, stated plainly:
//   - This covers field skills only, not general staff training
//     records. It does not replace the new collector onboarding
//     checklist, which covers collector onboarding steps: no
//     onboarding record is read nor rewritten here, and this
//     module imports nothing.
//   - A technician with no note for a skill is plainly shown as
//     unrecorded for that skill, never as trained, so the owner
//     can match the right person to each job across 11 mohallas.
//   - A note is never edited, only followed by newer notes: there
//     is no edit function, only record, annotate, and remove. A
//     dated follow-up note never rewrites the technician, the
//     skill, the date practised or observed, who observed it, or
//     the note.
//   - Recording training never changes any bill, payment, customer,
//     visit, or staff record by itself: the module takes no bill,
//     payment, customer, visit, or staff object in, edits none,
//     and returns none. It holds field training notes only.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const FIELD_TRAINING_STORE = 'shahdara_field_training_v1';
export const FIELD_TRAINING_FILENAME = 'field-training-notes.csv';

function text(value) {
  return typeof value === 'string' ? value.replace(/\u0640/g, '').trim() : '';
}

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits mean the same date.
function latinDigits(value) {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

// Placeholder words are not a technician, skill, observer, or note.
const PLACEHOLDERS = new Set(['-', '--', '—', 'n/a', 'na', 'unknown', 'none', 'null', 'test', '?']);
function isPlaceholder(value) {
  return PLACEHOLDERS.has(value.toLowerCase());
}

const PLACEHOLDER_EXTRA = new Set(['unknown','unknown id','unknown customer','unknown visit','unknown technician','unknown skill','unknown observedby','unknown observer','unknown note','not set','not recorded','not available','tbd','نامعلوم']);
function placeholderKey(text){return text.replace(/\u0640/g,'').toLowerCase().replace(/[_-]+/g,' ').replace(/^[\s()[\]{}"'.,!?]+|[\s()[\]{}"'.,!?]+$/g,'').replace(/\s+/g,' ').trim();}
function isCompoundPlaceholder(text){const t=text.trim().toLowerCase();if(/^[\-\u2013\u2014_?.\s]+$/.test(t))return true;const k=placeholderKey(text);return PLACEHOLDERS.has(t)||PLACEHOLDERS.has(k)||PLACEHOLDER_EXTRA.has(k);}
function writtenYes(value){
  if(value===true||value===1) return true;
  if(typeof value!=='string') return false;
  const k=value.replace(/\u0640/g,'').trim().toLowerCase().replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g,'');
  return ['1','true','yes','ہاں','جی ہاں'].includes(k);
}
function goneFlag(record){return writtenYes(record.deleted)||writtenYes(record.archived);}
function canonIdKey(value){return String(value??'').replace(/\u0640/g,'').trim().toLowerCase().replace(/\s*-\s*/g,'-').replace(/\s+/g,'-').replace(/(^|-)0+(?=\d)/g,'$1');}

function cleanName(value){return text(value).replace(/^[()[\]{}"'.,!?]+|[()[\]{}"'.,!?]+$/g,'').trim();}
function nameKey(value){return cleanName(value).toLowerCase().replace(/\s+/g,' ');}
function canonDate(value){const d=latinDigits(text(value)).replace(/^(\d{4})\/(\d{2})\/(\d{2})$/,'$1-$2-$3');return validFieldTrainingDate(d)?d:'';}


function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validFieldTrainingDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(latinDigits(value.trim()).replace(/^(\d{4})\/(\d{2})\/(\d{2})$/,'$1-$2-$3'));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year > 2100 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function cleanFollowUps(value, entryDate) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const item of value) {
    try {
    if (!item || typeof item !== 'object') continue;
    const date = canonDate(item.date);
    const note = text(item.note);
    if (!date || !note || isCompoundPlaceholder(note)) continue;
    // A follow-up cannot predate the training it follows, and the
    // same dated note twice is one note, not two.
    if (entryDate && date < entryDate) continue;
    const key = `${date}\n${note.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ date, note });
    } catch { continue; }
  }
  return out;
}

function normalizeEntry(entry) {
  try {
  if (!entry || typeof entry !== 'object') return null;
  if (goneFlag(entry)) return null;
  const id = text(entry.id);
  const technician = cleanName(entry.technician);
  const skill = cleanName(entry.skill);
  const date = canonDate(entry.date);
  const observedBy = text(entry.observedBy);
  const note = text(entry.note);
  if (!id || !technician || !skill || !date || !observedBy || !note) return null;
  if ([id, technician, skill, observedBy, note].some(isCompoundPlaceholder)) return null;
  return {
    id,
    technician,
    skill,
    date,
    observedBy,
    note,
    followUps: cleanFollowUps(entry.followUps, date),
  };
  } catch { return null; }
}

export function normalizeFieldTrainingList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenPairs = new Set();
  const out = [];
  for (const entry of list) {
    const clean = normalizeEntry(entry);
    if (!clean) continue;
    if (seenIds.has(canonIdKey(clean.id))) continue;
    // One note per technician per skill holds in a stored list too,
    // not only at record time: the first note for a pair stays.
    const pair = `${nameKey(clean.technician)}\n${nameKey(clean.skill)}`;
    if (seenPairs.has(pair)) continue;
    seenIds.add(canonIdKey(clean.id));
    seenPairs.add(pair);
    out.push(clean);
  }
  return out;
}

// One note per technician per skill: a second note for the same
// technician and skill (case-insensitive) is refused, so the
// record stays one note per pair and newer notes arrive only as
// dated follow-ups on that note.
export function recordFieldTraining(list, entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return null;
  const base = normalizeFieldTrainingList(list);
  if (base.some((item) => canonIdKey(item.id) === canonIdKey(clean.id))) return base;
  if (
    base.some(
      (item) =>
        nameKey(item.technician) === nameKey(clean.technician) &&
        nameKey(item.skill) === nameKey(clean.skill),
    )
  ) {
    return base;
  }
  return [...base, clean];
}

export function removeFieldTraining(list, id) {
  const base = normalizeFieldTrainingList(list);
  return base.filter((item) => canonIdKey(item.id) !== canonIdKey(text(id)));
}

export function findFieldTraining(list, id) {
  const base = normalizeFieldTrainingList(list);
  return base.find((item) => canonIdKey(item.id) === canonIdKey(text(id))) || null;
}

// A follow-up is a dated note added after the training, never a
// rewrite: the technician, the skill, the date practised or
// observed, who observed it, and the note all stay exactly as
// recorded.
export function annotateFieldTraining(list, id, followUp) {
  const base = normalizeFieldTrainingList(list);
  const target = text(id);
  // A refused follow-up hands back the clean list, never a dirty
  // input with half-formed rows still in it. An already-clean list
  // is handed back as itself.
  let unchanged = base;
  try {
    unchanged = Array.isArray(list)
      && JSON.stringify(list) === JSON.stringify(base) ? list : base;
  } catch { unchanged = base; }
  let date = '';
  let note = '';
  try {
    if (!followUp || typeof followUp !== 'object') return unchanged;
    date = canonDate(followUp.date);
    note = text(followUp.note);
  } catch { return unchanged; }
  if (!date || !note || isCompoundPlaceholder(note)) return unchanged;
  const existing = base.find((item) => canonIdKey(item.id) === canonIdKey(target));
  if (!existing) return unchanged;
  if (date < existing.date) return unchanged;
  if (existing.followUps.some(
    (item) => item.date === date && item.note.toLowerCase() === note.toLowerCase(),
  )) return unchanged;
  return base.map((item) =>
    canonIdKey(item.id) === canonIdKey(target)
      ? { ...item, followUps: [...item.followUps, { date, note }] }
      : item,
  );
}

export function fieldTrainingSorted(list) {
  const base = normalizeFieldTrainingList(list);
  return [...base].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const byTechnician = a.technician
      .toLowerCase()
      .localeCompare(b.technician.toLowerCase());
    if (byTechnician !== 0) return byTechnician;
    const bySkill = a.skill.toLowerCase().localeCompare(b.skill.toLowerCase());
    if (bySkill !== 0) return bySkill;
    return a.id.localeCompare(b.id);
  });
}

export function fieldTrainingForTechnician(list, technician) {
  const wanted = nameKey(technician);
  return fieldTrainingSorted(list).filter(
    (item) => nameKey(item.technician) === wanted,
  );
}

export function fieldTrainingTechnicians(list) {
  const base = normalizeFieldTrainingList(list);
  const seen = new Set();
  const out = [];
  for (const item of base) {
    const key = nameKey(item.technician);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.technician);
  }
  return out;
}

// Skills list per technician with dates, one line per skill,
// in skill order (A-Z, case-insensitive, first spelling kept).
export function fieldTrainingSkillsForTechnician(list, technician) {
  const rows = fieldTrainingForTechnician(list, technician);
  const seen = new Set();
  const out = [];
  for (const item of rows) {
    const key = nameKey(item.skill);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      skill: item.skill,
      date: item.date,
      observedBy: item.observedBy,
      noteId: item.id,
    });
  }
  return out.sort((a, b) =>
    a.skill.toLowerCase().localeCompare(b.skill.toLowerCase()),
  );
}

// A technician with no note for a skill is plainly shown as
// unrecorded for that skill, never as trained.
export function technicianSkillStatus(list, technician, skill) {
  const wantedSkill = nameKey(skill);
  const rows = fieldTrainingForTechnician(list, technician);
  const found = rows.find((item) => nameKey(item.skill) === wantedSkill);
  if (!found) {
    return { status: 'unrecorded', date: null, observedBy: null, noteId: null };
  }
  return {
    status: 'recorded',
    date: found.date,
    observedBy: found.observedBy,
    noteId: found.id,
  };
}

export function unrecordedFieldSkills(list, technician, skills) {
  if (!Array.isArray(skills)) return [];
  const out = [];
  const seen = new Set();
  for (const skill of skills) {
    const name = cleanName(skill);
    if (!name || isCompoundPlaceholder(name)) continue;
    const key = nameKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    if (technicianSkillStatus(list, technician, name).status === 'unrecorded') {
      out.push(name);
    }
  }
  return out;
}

export function fieldTrainingSummaryText(list) {
  const base = normalizeFieldTrainingList(list);
  const technicians = fieldTrainingTechnicians(list);
  const noteWord = base.length === 1 ? 'note' : 'notes';
  const technicianWord = technicians.length === 1 ? 'technician' : 'technicians';
  if (base.length === 0) return 'No field training notes recorded.';
  return (
    `${base.length} training ${noteWord} for ${technicians.length} ${technicianWord}. ` +
    `A skill with no note is unrecorded, never trained.`
  );
}

export function fieldTrainingText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '';
  const followUps =
    clean.followUps.length === 0
      ? 'No dated follow-up notes yet.'
      : `${clean.followUps.length} dated follow-up note${clean.followUps.length === 1 ? '' : 's'}, latest ${clean.followUps[clean.followUps.length - 1].date}.`;
  const noteText = clean.note.endsWith('.') ? clean.note : `${clean.note}.`;
  return (
    `${clean.technician} practised ${clean.skill} on ${clean.date}, ` +
    `observed by ${clean.observedBy}. ${noteText} ${followUps}`
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fieldTrainingHtml(list) {
  const rows = fieldTrainingSorted(list);
  if (rows.length === 0) return '<p>No field training notes recorded.</p>';
  const items = rows
    .map((item) => `<li>${escapeHtml(fieldTrainingText(item))}</li>`)
    .join('');
  return `<ul>${items}</ul>`;
}

function csvCell(value) {
  let cell = String(value);
  // A cell starting = + - @ runs as a spreadsheet formula; keep text.
  if (/^[\t\r ]*[=+\-@]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function fieldTrainingCsv(list) {
  const rows = fieldTrainingSorted(list);
  const header = [
    'id',
    'technician',
    'skill',
    'date',
    'observed by',
    'note',
    'dated follow-up notes',
  ]
    .map(csvCell)
    .join(',');
  const lines = rows.map((item) =>
    [
      item.id,
      item.technician,
      item.skill,
      item.date,
      item.observedBy,
      item.note,
      item.followUps.map((a) => `${a.date}: ${a.note}`).join(' | '),
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...lines].join('\n');
}

export function fieldTrainingFilename() {
  return FIELD_TRAINING_FILENAME;
}
