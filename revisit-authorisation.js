// Plan 244 (Plan 203-350) — Site revisit authorisation note.
//
// A technician returns to a site for further work without any
// written authorisation, so the revisit looks unofficial to the
// customer and is hard to justify later. This module adds only the
// missing piece: one authorisation note per site revisit — the
// original job reference, the reason for the revisit, who
// authorised it, the date it was authorised, and the work allowed.
//
// One authorisation note: the id, the original job reference, the
// reason for the revisit in plain words, who authorised it, the
// date authorised, the work allowed in plain words, and the
// superseding note when a newer note replaces it.
//
// The fences, stated plainly:
//   - This authorises the revisit only. It grants no payment, no
//     discount, and no scope change, and it is not the Plan 140
//     second visit rule, which records a due date and an outcome
//     for a second visit, and it is not the Plan 240 fault revisit
//     pattern view, which only counts repeat faults per segment:
//     those modules are neither read nor rewritten here, and this
//     module imports nothing.
//   - A revisit names its authorisation note, and revisits
//     without one are listed as exceptions by
//     unauthorisedRevisits, from the caller-supplied revisit list.
//   - An authorisation note is never edited, only superseded by
//     a dated newer note: there is no edit function, only record,
//     supersede, and remove. Superseding marks the old note with
//     the newer note's id and the date it was superseded, and the
//     old note's job reference, reason, authoriser, date, and
//     work allowed are never rewritten.
//   - Recording authorisation never changes any bill, payment,
//     customer, fault, or job record by itself: the module takes
//     no bill, payment, customer, fault, or job object in, edits
//     none, and returns none. It holds authorisation notes only.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const REVISIT_AUTHORISATION_STORE =
  'shahdara_revisit_authorisations_v1';
export const REVISIT_AUTHORISATION_FILENAME =
  'revisit-authorisations.csv';

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function collapsed(value) {
  return text(value).replace(/\s+/g, ' ');
}

function asciiDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
      const code = ch.codePointAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    })
    .replace(/[\uFF10-\uFF19]/g, (ch) =>
      String(ch.codePointAt(0) - 0xff10),
    );
}

const PLACEHOLDER_TEXT = new Set([
  'n/a', 'na', 'null', 'undefined', 'none', 'unknown',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645',
]);

function isPlaceholder(value) {
  const cleaned = collapsed(value)
    .replace(/[\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[.\u3002!\u061F]+$/, '');
  if (!cleaned) return true;
  if (/^[-\u2014\u2013_\s.]+$/.test(cleaned)) return true;
  return PLACEHOLDER_TEXT.has(cleaned);
}

// Matching key only: tatweel / invisible shapes of the same id or
// job reference are one note / one job; the displayed spelling of
// the first record is always kept as stored.
function canonicalKey(value) {
  return collapsed(value)
    .replace(/[\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .toLowerCase();
}

function goneFlag(value) {
  if (value === true) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1'].includes(
    value.trim().toLowerCase().replace(/[.]+$/, ''),
  );
}

function isGoneNote(entry) {
  if (goneFlag(entry.deleted) || goneFlag(entry.archived)) return true;
  const status = typeof entry.status === 'string'
    ? entry.status.trim().toLowerCase().replace(/[.]+$/, '')
    : '';
  return ['deleted', 'archived', 'cancelled', 'canceled'].includes(status);
}

function naturalCompare(a, b) {
  const chunks = (value) => String(value).match(/\d+|\D+/g) || [];
  const left = chunks(a);
  const right = chunks(b);
  for (let i = 0; i < Math.min(left.length, right.length); i += 1) {
    const x = left[i];
    const y = right[i];
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const xn = x.replace(/^0+/, '') || '0';
      const yn = y.replace(/^0+/, '') || '0';
      if (xn.length !== yn.length) return xn.length - yn.length;
      if (xn !== yn) return xn < yn ? -1 : 1;
    } else {
      const order = x.toLowerCase().localeCompare(y.toLowerCase());
      if (order !== 0) return order;
    }
  }
  return left.length - right.length;
}

function idText(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : '';
  return text(value);
}

function dateText(value) {
  const folded = asciiDigits(text(value));
  const slash = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(folded);
  return slash ? `${slash[1]}-${slash[2]}-${slash[3]}` : folded;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validRevisitAuthorisationDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText(value));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function normalizeNote(entry) {
  try {
    return normalizeNoteInner(entry);
  } catch {
    return null;
  }
}

function normalizeNoteInner(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (isGoneNote(entry)) return null;
  const id = idText(entry.id);
  const jobRef = collapsed(entry.jobRef);
  const reason = collapsed(entry.reason);
  const authorisedBy = collapsed(entry.authorisedBy);
  const dateAuthorised = dateText(entry.dateAuthorised);
  const workAllowed = collapsed(entry.workAllowed);
  if (!id || isPlaceholder(id) || isPlaceholder(jobRef)) return null;
  if (isPlaceholder(reason) || isPlaceholder(authorisedBy)) return null;
  if (!validRevisitAuthorisationDate(dateAuthorised)) return null;
  if (isPlaceholder(workAllowed)) return null;
  const rawSupersededBy = idText(entry.supersededBy);
  const rawSupersededDate = dateText(entry.supersededDate);
  // A note cannot supersede itself; a supersede date before the
  // authorisation date is impossible and is dropped, not shown.
  const supersededBy =
    canonicalKey(rawSupersededBy) === canonicalKey(id) ? '' : rawSupersededBy;
  const supersededDate =
    supersededBy !== '' &&
    rawSupersededDate !== '' &&
    validRevisitAuthorisationDate(rawSupersededDate) &&
    rawSupersededDate >= dateAuthorised
      ? rawSupersededDate
      : '';
  return {
    id,
    jobRef,
    reason,
    authorisedBy,
    dateAuthorised,
    workAllowed,
    supersededBy,
    supersededDate,
  };
}

export function normalizeRevisitAuthorisationList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    const clean = normalizeNote(entry);
    if (!clean) continue;
    const key = canonicalKey(clean.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function recordRevisitAuthorisation(list, entry) {
  const clean = normalizeNote(entry);
  if (!clean) return null;
  const base = normalizeRevisitAuthorisationList(list);
  if (base.some((item) => canonicalKey(item.id) === canonicalKey(clean.id))) {
    return base;
  }
  // Double-submit under a new id is one note, not two.
  const keyOf = (n) => [canonicalKey(n.jobRef), canonicalKey(n.reason),
    canonicalKey(n.authorisedBy), n.dateAuthorised,
    canonicalKey(n.workAllowed)].join('|');
  if (base.some((item) => keyOf(item) === keyOf(clean))) return base;
  return [...base, clean];
}

export function removeRevisitAuthorisation(list, id) {
  const base = normalizeRevisitAuthorisationList(list);
  const wanted = canonicalKey(idText(id));
  return base.filter((item) => canonicalKey(item.id) !== wanted);
}

export function findRevisitAuthorisation(list, id) {
  const base = normalizeRevisitAuthorisationList(list);
  const wanted = canonicalKey(idText(id));
  return base.find((item) => canonicalKey(item.id) === wanted) || null;
}

// An authorisation note is never edited, only superseded by a
// dated newer note for the same job: the newer note is recorded
// as its own note, and the old note keeps its own words while
// naming the newer note and the date it was superseded. A note
// that is already superseded cannot be superseded again.
export function supersedeRevisitAuthorisation(
  list,
  id,
  supersedingEntry,
  supersededDate,
) {
  const base = normalizeRevisitAuthorisationList(list);
  const target = canonicalKey(idText(id));
  const when = dateText(supersededDate);
  const old = base.find((item) => canonicalKey(item.id) === target);
  if (!old) return list;
  if (old.supersededBy !== '') return list;
  if (!validRevisitAuthorisationDate(when)) return list;
  if (when < old.dateAuthorised) return list;
  const next = normalizeNote(supersedingEntry);
  if (!next) return list;
  if (when < next.dateAuthorised) return list;
  if (canonicalKey(next.jobRef) !== canonicalKey(old.jobRef)) return list;
  if (base.some((item) => canonicalKey(item.id) === canonicalKey(next.id))) {
    return list;
  }
  return base.map((item) =>
    canonicalKey(item.id) === target
      ? { ...item, supersededBy: next.id, supersededDate: when }
      : item,
  ).concat([next]);
}

export function revisitAuthorisationSorted(list) {
  const base = normalizeRevisitAuthorisationList(list);
  return [...base].sort((a, b) => {
    if (a.dateAuthorised !== b.dateAuthorised) {
      return a.dateAuthorised.localeCompare(b.dateAuthorised);
    }
    const byJob = naturalCompare(a.jobRef, b.jobRef);
    if (byJob !== 0) return byJob;
    return naturalCompare(a.id, b.id);
  });
}

export function revisitAuthorisationsInPeriod(list, from, to) {
  const fromDate = validRevisitAuthorisationDate(text(from))
    ? dateText(from)
    : '';
  const toDate = validRevisitAuthorisationDate(text(to)) ? dateText(to) : '';
  return revisitAuthorisationSorted(list).filter((item) => {
    if (fromDate !== '' && item.dateAuthorised < fromDate) return false;
    if (toDate !== '' && item.dateAuthorised > toDate) return false;
    return true;
  });
}

export function revisitAuthorisationsForJob(list, jobRef) {
  const wanted = canonicalKey(jobRef);
  if (!wanted || isPlaceholder(jobRef)) return [];
  return revisitAuthorisationSorted(list).filter(
    (item) => canonicalKey(item.jobRef) === wanted,
  );
}

export function revisitAuthorisationJobs(list) {
  const base = normalizeRevisitAuthorisationList(list);
  const seen = new Map();
  for (const item of base) {
    const key = canonicalKey(item.jobRef);
    if (!seen.has(key)) seen.set(key, item.jobRef);
  }
  return [...seen.values()].sort(naturalCompare);
}

// The current authorisation for a job is its latest note that has
// not been superseded; a job whose notes are all superseded has
// no current note.
export function currentRevisitAuthorisationForJob(list, jobRef) {
  const knownIds = new Set(
    normalizeRevisitAuthorisationList(list).map((item) =>
      canonicalKey(item.id),
    ),
  );
  // A supersededBy naming no note in the list replaces nothing, so
  // that note is still the current one for its job.
  const notes = revisitAuthorisationsForJob(list, jobRef).filter(
    (item) =>
      item.supersededBy === '' ||
      !knownIds.has(canonicalKey(item.supersededBy)),
  );
  if (notes.length === 0) return null;
  return notes[notes.length - 1];
}

function normalizeRevisitRow(row) {
  try {
    if (!row || typeof row !== 'object') return null;
    const jobRef = collapsed(row.jobRef);
    const date = dateText(row.date);
    if (isPlaceholder(jobRef)) return null;
    if (!validRevisitAuthorisationDate(date)) return null;
    return { jobRef, date };
  } catch {
    return null;
  }
}

// Revisits in the period with no authorisation note are the
// exceptions: every revisit should name its authorisation note.
// A note authorises a revisit only when it was authorised on or
// before the revisit date. The revisit list is supplied by the
// caller; this module never reads any job or visit record itself.
export function unauthorisedRevisits(revisits, authorisations, from, to) {
  if (!Array.isArray(revisits)) return [];
  const fromDate = validRevisitAuthorisationDate(text(from))
    ? dateText(from)
    : '';
  const toDate = validRevisitAuthorisationDate(text(to)) ? dateText(to) : '';
  const notes = normalizeRevisitAuthorisationList(authorisations);
  const seen = new Set();
  const out = [];
  for (const row of revisits) {
    const clean = normalizeRevisitRow(row);
    if (!clean) continue;
    if (fromDate !== '' && clean.date < fromDate) continue;
    if (toDate !== '' && clean.date > toDate) continue;
    const authorised = notes.some(
      (item) =>
        canonicalKey(item.jobRef) === canonicalKey(clean.jobRef) &&
        item.dateAuthorised <= clean.date,
    );
    if (authorised) continue;
    const key = `${canonicalKey(clean.jobRef)}|${clean.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return naturalCompare(a.jobRef, b.jobRef);
  });
}

export function revisitAuthorisationSummaryText(list) {
  const base = normalizeRevisitAuthorisationList(list);
  const jobs = revisitAuthorisationJobs(base);
  const superseded = base.filter((item) => item.supersededBy !== '').length;
  const noteWord = base.length === 1 ? 'authorisation note' : 'authorisation notes';
  const jobWord = jobs.length === 1 ? 'job' : 'jobs';
  return (
    `${base.length} site revisit ${noteWord} for ${jobs.length} ${jobWord}. ` +
    `${superseded} superseded by a newer note.`
  );
}

export function unauthorisedRevisitSummaryText(
  revisits,
  authorisations,
  from,
  to,
) {
  const missing = unauthorisedRevisits(revisits, authorisations, from, to);
  const revisitWord = missing.length === 1 ? 'revisit' : 'revisits';
  return missing.length === 0
    ? 'No revisits without an authorisation note in the period.'
    : `${missing.length} ${revisitWord} without an authorisation note in the period: ${missing
        .map((row) => `${row.jobRef} (${row.date})`)
        .join(', ')}.`;
}

export function revisitAuthorisationText(note) {
  const clean = normalizeNote(note);
  if (!clean) return '';
  const superseded =
    clean.supersededBy !== ''
      ? clean.supersededDate !== ''
        ? ` Superseded by ${clean.supersededBy} on ${clean.supersededDate}.`
        : ` Superseded by ${clean.supersededBy}.`
      : '';
  return (
    `Revisit ${clean.jobRef} — authorised ${clean.dateAuthorised} by ` +
    `${clean.authorisedBy} — reason: ${clean.reason} — work allowed: ` +
    `${clean.workAllowed}.${superseded}`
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

export function revisitAuthorisationHtml(list) {
  const rows = revisitAuthorisationSorted(list);
  if (rows.length === 0) {
    return '<p>No site revisit authorisation notes.</p>';
  }
  const items = rows
    .map((item) => `<li>${escapeHtml(revisitAuthorisationText(item))}</li>`)
    .join('');
  return `<ul>${items}</ul>`;
}

function csvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str.trimStart())) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

export function revisitAuthorisationCsv(list) {
  const rows = revisitAuthorisationSorted(list);
  const header = [
    'id',
    'job reference',
    'reason',
    'authorised by',
    'date authorised',
    'work allowed',
    'superseded by',
    'superseded date',
  ]
    .map(csvCell)
    .join(',');
  const lines = rows.map((item) =>
    [
      item.id,
      item.jobRef,
      item.reason,
      item.authorisedBy,
      item.dateAuthorised,
      item.workAllowed,
      item.supersededBy,
      item.supersededDate,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...lines].join('\n');
}

export function revisitAuthorisationFilename() {
  return REVISIT_AUTHORISATION_FILENAME;
}
