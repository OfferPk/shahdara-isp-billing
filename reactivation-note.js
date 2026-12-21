// Plan 275 (Plan 203-350) — Dormant customer reactivation note.
//
// A dormant customer who comes back had no reactivation note, so what
// brought them back — and what they need now — was lost. This module
// adds only the missing piece: one reactivation note per dormant
// customer who returns — the customer, the return date, the reason
// for the return in plain words, and the package resumed.
//
// What this module is NOT, stated plainly:
//   - It is not the dormant-but-paid check-in list from Plan 172.
//     That list checks in on customers who are still dormant and
//     paying; it is neither read nor rewritten here, and this
//     module imports nothing. A reactivation note only records a
//     return that already happened.
//   - It is not the winback queue from Plan 59. That queue lists
//     former customers to revisit; it is neither read nor rewritten
//     here. This module records returns only and never queues or
//     schedules a step.
//   - It never reactivates anyone and never changes any customer,
//     bill, or payment record. A reactivation note only says a
//     customer came back, when, why, and on which package. The
//     reactivated customer simply leaves the dormant list shown
//     here; the customer record itself is untouched, and this
//     module holds no customer status, bill, or payment field, so
//     there is nothing here that could rewrite one.
//   - A note is never edited, only annotated. There is no edit
//     function: only record, annotate, and remove. A dated
//     follow-up never rewrites the customer, the return date, the
//     reason, or the package resumed.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

export const REACTIVATION_NOTE_STORE = 'shahdara_reactivation_notes_v1';
export const REACTIVATION_NOTE_FILENAME = 'reactivation-notes.csv';

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  return cleanText(value);
}
const PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'notset', 'n/a', 'na', 'n.a', 'null', 'undefined', 'none', '-', '--', 'unknown', 'tbd', 'not set yet', 'no data', 'no name', 'no record', 'not available', 'not recorded', 'not provided', 'nil', 'نامعلوم', 'معلوم نہیں']);

function foldDigits(value) {
  return String(value)
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10));
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKC')
    .replace(/\u001b\[[0-9;]*m/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\ufeff]/g, '')
    .replace(/[\u00ad\u061c]/g, '')
    .replace(/\u200b/g, ' ')
    .replace(/\u0640/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlaceholder(value) {
  const folded = cleanText(value).toLowerCase()
    .replace(/_/g, '-')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/^[\s([{<"'*]+/g, '')
    .replace(/[\s)\]}>"'*]+$/g, '')
    .replace(/[.\u06d4!\u061f?]+$/g, '')
    .trim();
  return PLACEHOLDERS.has(folded);
}

function idText(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  const cleaned = cleanText(value);
  return isPlaceholder(cleaned) ? '' : cleaned;
}

function idKey(value) {
  const folded = foldDigits(idText(value)).toLowerCase()
    .replace(/^#\s*/, '')
    .replace(/(\d),(?=\d)/g, '$1');
  const match = /^\+?([a-z]+)?[-_ .]*0*(\d+)(?:\.0+)?$/.exec(folded);
  return match ? `${match[1] || ''}${match[2]}` : folded;
}

function identityKey(value) {
  return cleanText(value).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^[\s([{<]+/g, '').replace(/[\s)\]}>]+$/g, '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک');
}

function isGone(raw) {
  const unwrap = (v) => cleanText(v).toLowerCase()
    .replace(/^[\s([{<]+/g, '').replace(/[\s)\]}>]+$/g, '')
    .replace(/[.\u06d4!\u061f?]+$/g, '');
  const flag = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', '1', 'on'].includes(unwrap(v)));
  const goneAt = (v) => v === true || (typeof v === 'number' && v > 0)
    || (typeof v === 'string' && cleanText(v) !== '' && !isPlaceholder(v));
  if (flag(raw.deleted) || flag(raw.archived) || flag(raw.isDeleted)) return true;
  if (goneAt(raw.deletedAt) || goneAt(raw.archivedAt)) return true;
  return ['deleted', 'archived'].includes(unwrap(raw.status))
    || ['deleted', 'archived'].includes(unwrap(raw.state));
}

function safeItems(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  let length = 0;
  try { length = list.length; } catch { return out; }
  for (let i = 0; i < length; i += 1) {
    try { out.push(list[i]); } catch { /* skip unreadable element */ }
  }
  return out;
}

function foldDateShape(value) {
  if (typeof value !== 'string') return '';
  return foldDigits(value.trim())
    .replace(/^[\s([{<]+/g, '').replace(/[\s)\]}>]+$/g, '')
    .replace(/[\u2212\u2010-\u2015]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\.+$/g, '');
}

function csvSafe(value) {
  let str = String(value ?? '').replace(/\r\n?/g, ' ');
  if (/^\s*[=+\-@|\t]/.test(str)) str = `'${str.trimStart()}`;
  return str;
}


function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function foldedNoteDate(value) {
  return foldDateShape(value);
}

export function validReactivationNoteDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldedNoteDate(value));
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
  try { return cleanFollowupInner(raw); } catch { return null; }
}

function cleanFollowupInner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = foldedNoteDate(raw.date);
  const note = text(raw.note);
  if (!validReactivationNoteDate(date) || isPlaceholder(note)) return null;
  return { date, note };
}

function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object' || isGone(raw)) return null;
  const id = idText(raw.id);
  const customer = text(raw.customer);
  const returnDate = foldedNoteDate(raw.returnDate);
  const reason = text(raw.reason);
  const packageResumed = isPlaceholder(raw.packageResumed) ? '' : text(raw.packageResumed);
  if (!id || isPlaceholder(customer) || isPlaceholder(reason)) return null;
  if (!validReactivationNoteDate(returnDate)) return null;
  const followupSeen = new Set();
  const rawFollowups = Array.isArray(raw.followups)
    ? safeItems(raw.followups)
    : (raw.followups && typeof raw.followups === 'object' ? [raw.followups] : []);
  const followups = rawFollowups.map(cleanFollowup).filter(Boolean).filter((f) => {
    if (f.date < returnDate) return false;
    const key = `${f.date}|${identityKey(f.note)}`;
    if (followupSeen.has(key)) return false;
    followupSeen.add(key);
    return true;
  });
  return { id, customer, returnDate, reason, packageResumed, followups };
}

function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}

export function normalizeReactivationNoteList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of safeItems(list)) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(idKey(entry.id))) continue;
    seenIds.add(idKey(entry.id));
    out.push(entry);
  }
  return out;
}

export function recordReactivationNote(list, raw) {
  const clean = normalizeReactivationNoteList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => idKey(item.id) === idKey(entry.id))) return clean;
  return [...clean, entry];
}

export function removeReactivationNote(list, id) {
  const clean = normalizeReactivationNoteList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((item) => idKey(item.id) !== wanted);
}

export function findReactivationNote(list, id) {
  const clean = normalizeReactivationNoteList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((item) => idKey(item.id) === wanted) || null;
}

export function addReactivationNoteFollowup(list, id, date, note) {
  const clean = normalizeReactivationNoteList(list);
  const wanted = idKey(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (idKey(item.id) !== wanted) return item;
    if (followup.date < item.returnDate) return item;
    if (item.followups.some((f) => f.date === followup.date
      && identityKey(f.note) === identityKey(followup.note))) return item;
    changed = true;
    return { ...item, followups: [...item.followups, followup] };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.returnDate !== b.returnDate) return a.returnDate < b.returnDate ? -1 : 1;
  if (a.customer !== b.customer) return a.customer < b.customer ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function reactivationNoteSorted(list) {
  return normalizeReactivationNoteList(list).sort(compareEntries);
}

export function reactivationNotesForCustomer(list, customer) {
  const wanted = identityKey(customer);
  if (!wanted) return [];
  return reactivationNoteSorted(list).filter((item) => identityKey(item.customer) === wanted);
}

export function reactivationNoteCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of reactivationNoteSorted(list)) {
    const key = identityKey(item.customer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

// The latest reactivation note for one customer: the note with the
// latest return date, or null when the customer has no note recorded.
export function latestReactivationNote(list, customer) {
  const notes = reactivationNotesForCustomer(list, customer);
  return notes.length ? notes[notes.length - 1] : null;
}

// Reactivated customers leave the dormant list: given the
// caller-supplied dormant-customer references, return the ones with
// no recorded reactivation note. Blank references are dropped,
// duplicates are listed once, and the first spelling is kept.
export function stillDormantCustomers(list, customers) {
  if (!Array.isArray(customers)) return [];
  const clean = normalizeReactivationNoteList(list);
  const reactivated = new Set();
  for (const item of clean) {
    reactivated.add(identityKey(item.customer));
    reactivated.add(idKey(item.customer));
  }
  const seen = new Set();
  const out = [];
  for (const raw of safeItems(customers)) {
    const customer = typeof raw === 'number' ? idText(raw) : text(raw);
    if (!customer || isPlaceholder(customer)) continue;
    const key = identityKey(customer);
    const numericKey = idKey(customer);
    if (seen.has(key) || seen.has(numericKey)
      || reactivated.has(key) || reactivated.has(numericKey)) continue;
    seen.add(key);
    seen.add(numericKey);
    out.push(customer);
  }
  return out;
}

export function reactivationNoteSummaryText(list) {
  const clean = normalizeReactivationNoteList(list);
  if (!clean.length) return 'No reactivation notes recorded.';
  const withPackage = clean.filter((item) => item.packageResumed).length;
  return `${clean.length} reactivation note${clean.length === 1 ? '' : 's'} recorded, ${withPackage} with a package resumed.`;
}

export function reactivationNoteText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No reactivation note recorded.';
  const packagePart = clean.packageResumed ? ` Package resumed: ${clean.packageResumed}.` : '';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `Customer ${clean.customer} returned ${clean.returnDate}: ${clean.reason.replace(/\.+$/, '')}.${packagePart}${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function reactivationNoteHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No reactivation note recorded.</p>';
  return `<p>${escapeHtml(reactivationNoteText(entry))}</p>`;
}

export function reactivationNoteAllHtml(list) {
  const sorted = reactivationNoteSorted(list);
  if (!sorted.length) return '<p>No reactivation notes recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(reactivationNoteText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  return `"${csvSafe(value).replace(/"/g, '""')}"`;
}

export function reactivationNoteCsv(list) {
  const sorted = reactivationNoteSorted(list);
  const header = ['id', 'customer', 'return date', 'reason', 'package resumed', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.returnDate,
    item.reason,
    item.packageResumed,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function reactivationNoteFilename() {
  return REACTIVATION_NOTE_FILENAME;
}
