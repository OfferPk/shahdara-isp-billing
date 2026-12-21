// Data anonymisation note (Plan 340): one note per demo or training copy,
// so the shop knows exactly what was anonymised before a copy is used to
// train a new collector. A note carries the copy reference, the fields
// anonymised, the method in plain words, the date the copy was made, and
// the holder. A copy with no note is flagged as unapproved for training
// use. The note only describes a copy: it never creates a copy and never
// changes any live customer, bill, or payment record. Inputs are never
// mutated, and the module never reads storage, the clock, the network, or
// the page.

const ANONYMISATION_NOTE_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isAnonymisationNoteLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function foldAnonymisationNoteDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

export function validAnonymisationNoteDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldAnonymisationNoteDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12) return false;
  let lastDay = ANONYMISATION_NOTE_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isAnonymisationNoteLeapYear(year)) lastDay = 29;
  return day >= 1 && day <= lastDay;
}

const ANONYMISATION_NOTE_PLACEHOLDERS = new Set(['-', '--', 'n/a', 'na', 'none', 'null', 'not set', 'tbd', 'unknown']);

function cleanAnonymisationNoteText(value) {
  const raw = typeof value === 'string' ? value
    : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  return raw.replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

function isAnonymisationNotePlaceholder(value) {
  const lower = value.toLowerCase();
  const stripped = lower.replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
  return ANONYMISATION_NOTE_PLACEHOLDERS.has(lower) || ANONYMISATION_NOTE_PLACEHOLDERS.has(stripped);
}

function anonymisationNoteKey(value) {
  return String(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

export function normalizeAnonymisationNoteFields(value) {
  let parts;
  try { parts = Array.isArray(value) ? [...value] : typeof value === 'string' ? value.split(',') : []; }
  catch { return []; }
  const out = [];
  const seen = new Set();
  for (const part of parts) {
    const clean = cleanAnonymisationNoteText(part);
    if (!clean || isAnonymisationNotePlaceholder(clean)) continue;
    const key = anonymisationNoteKey(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function normalizeAnonymisationNote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  try {
  const id = cleanAnonymisationNoteText(raw.id);
  const copyRef = cleanAnonymisationNoteText(raw.copyRef);
  const fields = normalizeAnonymisationNoteFields(raw.fields);
  const method = cleanAnonymisationNoteText(raw.method);
  const dateMade = foldAnonymisationNoteDigits(cleanAnonymisationNoteText(raw.dateMade)).replace(/[/.]/g, '-');
  const holder = cleanAnonymisationNoteText(raw.holder);
  if (!id || !copyRef || !fields.length || !method || !validAnonymisationNoteDay(dateMade) || !holder) return null;
  if ([id, copyRef, method, holder].some(isAnonymisationNotePlaceholder)) return null;
  return { id, copyRef, fields, method, dateMade, holder };
  } catch { return null; }
}

export function normalizeAnonymisationNoteList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  for (const raw of list) {
    const clean = normalizeAnonymisationNote(raw);
    if (!clean) continue;
    const key = anonymisationNoteKey(clean.id);
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    out.push(clean);
  }
  return out;
}

export function recordAnonymisationNote(list, note) {
  const known = normalizeAnonymisationNoteList(list);
  const clean = normalizeAnonymisationNote(note);
  if (!clean) return known;
  if (known.some((entry) => anonymisationNoteKey(entry.id) === anonymisationNoteKey(clean.id))) return known;
  return [...known, clean];
}

export function anonymisationNoteForCopy(list, copyRef) {
  const clean = normalizeAnonymisationNoteList(list);
  const wanted = anonymisationNoteKey(cleanAnonymisationNoteText(copyRef));
  if (!wanted) return null;
  return clean.find((note) => anonymisationNoteKey(note.copyRef) === wanted) ?? null;
}

function anonymisationNoteCompareDate(a, b) {
  if (a.dateMade !== b.dateMade) return a.dateMade < b.dateMade ? -1 : 1;
  const aRef = anonymisationNoteKey(a.copyRef);
  const bRef = anonymisationNoteKey(b.copyRef);
  if (aRef !== bRef) return aRef < bRef ? -1 : 1;
  return 0;
}

export function anonymisationNotesForHolder(list, holder) {
  const clean = normalizeAnonymisationNoteList(list);
  const wanted = anonymisationNoteKey(cleanAnonymisationNoteText(holder));
  if (!wanted) return [];
  return clean
    .filter((note) => anonymisationNoteKey(note.holder) === wanted)
    .sort(anonymisationNoteCompareDate);
}

export function normalizeAnonymisationNoteCopyRefs(value) {
  let parts;
  try { parts = Array.isArray(value) ? [...value] : typeof value === 'string' ? value.split(',') : []; }
  catch { return []; }
  const out = [];
  const seen = new Set();
  for (const part of parts) {
    const clean = cleanAnonymisationNoteText(part);
    if (!clean || isAnonymisationNotePlaceholder(clean)) continue;
    const key = anonymisationNoteKey(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function unapprovedAnonymisationCopies(list, copyRefs) {
  const refs = normalizeAnonymisationNoteCopyRefs(copyRefs);
  const clean = normalizeAnonymisationNoteList(list);
  const noted = new Set(clean.map((note) => anonymisationNoteKey(note.copyRef)));
  return refs.filter((ref) => !noted.has(anonymisationNoteKey(ref)));
}

export function anonymisationNoteCoverage(list, copyRefs) {
  const refs = normalizeAnonymisationNoteCopyRefs(copyRefs);
  const unapprovedRefs = unapprovedAnonymisationCopies(list, refs);
  return { total: refs.length, noted: refs.length - unapprovedRefs.length, unapproved: unapprovedRefs.length, unapprovedRefs };
}

export function anonymisationNoteCounts(list) {
  const clean = normalizeAnonymisationNoteList(list);
  const copies = new Set(clean.map((note) => anonymisationNoteKey(note.copyRef))).size;
  return { total: clean.length, copies };
}

export function anonymisationNoteSummaryText(list, copyRefs) {
  const counts = anonymisationNoteCounts(list);
  const coverage = anonymisationNoteCoverage(list, copyRefs);
  if (!counts.total && !coverage.total) return 'No anonymisation notes.';
  const noteText = counts.total === 1 ? '1 anonymisation note' : `${counts.total} anonymisation notes`;
  const copyText = counts.copies === 1 ? '1 copy' : `${counts.copies} copies`;
  let text = `${noteText} covering ${copyText}.`;
  if (coverage.unapproved) {
    const unapprovedText = coverage.unapproved === 1 ? '1 copy' : `${coverage.unapproved} copies`;
    text += ` ${unapprovedText} unapproved for training use.`;
  }
  return text;
}

function anonymisationNoteDetailText(note) {
  return `fields: ${note.fields.join(', ')}; method: ${note.method}; made ${note.dateMade}; holder ${note.holder}`;
}

export function anonymisationNoteText(note) {
  const clean = normalizeAnonymisationNote(note);
  if (!clean) return '';
  return `${clean.copyRef} — ${anonymisationNoteDetailText(clean)}`;
}

export function anonymisationNotesText(list) {
  const clean = normalizeAnonymisationNoteList(list);
  if (!clean.length) return 'No anonymisation notes.';
  return [...clean].sort(anonymisationNoteCompareDate).map((note) => anonymisationNoteText(note)).join('\n');
}

function escapeAnonymisationNoteHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function anonymisationNoteHtml(note) {
  const clean = normalizeAnonymisationNote(note);
  if (!clean) return '';
  return `<div><strong>${escapeAnonymisationNoteHtml(clean.copyRef)}</strong> — ${escapeAnonymisationNoteHtml(anonymisationNoteDetailText(clean))}</div>`;
}

export function anonymisationNotesHtml(list) {
  const clean = normalizeAnonymisationNoteList(list);
  if (!clean.length) return '<p>No anonymisation notes yet.</p>';
  const items = [...clean]
    .sort(anonymisationNoteCompareDate)
    .map((note) => `<li>${escapeAnonymisationNoteHtml(anonymisationNoteText(note))}</li>`)
    .join('');
  return `<ul>${items}</ul>`;
}

export function anonymisationNoteUnapprovedHtml(list, copyRefs) {
  const unapproved = unapprovedAnonymisationCopies(list, copyRefs);
  if (!unapproved.length) return '<p>No copies unapproved for training use.</p>';
  const items = unapproved.map((ref) => `<li>${escapeAnonymisationNoteHtml(ref)} — no anonymisation note</li>`).join('');
  return `<ul>${items}</ul>`;
}

function anonymisationNoteCsvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@|%]/.test(text.trim()) && !/^-\d+(\.\d+)?$/.test(text.trim())) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function anonymisationNoteCsv(list) {
  const clean = normalizeAnonymisationNoteList(list);
  const header = ['id', 'copyRef', 'fields', 'method', 'dateMade', 'holder'];
  const lines = [header.map(anonymisationNoteCsvCell).join(',')];
  for (const note of clean) {
    lines.push([
      note.id,
      note.copyRef,
      note.fields.join('; '),
      note.method,
      note.dateMade,
      note.holder,
    ].map(anonymisationNoteCsvCell).join(','));
  }
  return lines.join('\n');
}

export function anonymisationNoteFilename() {
  return 'data-anonymisation-notes.csv';
}
