// Plan 257 (Plan 203-350) — Field visit customer signature note.
//
// A customer later disputes that a visit happened or that work was
// agreed, and there is no record that the customer acknowledged the
// visit at the time. This module adds only the missing piece: one
// acknowledgement note per visit — the visit reference, the customer,
// the date, whether acknowledgement was recorded yes or no, and a
// note of what was acknowledged in plain words.
//
// What this module is NOT, stated plainly:
//   - It is not a signature image and never a legal paper. It
//     records only that the customer acknowledged the visit, in
//     plain words. No image, no signature file, and no legal
//     wording is stored anywhere here.
//   - It is not the Plan 162 feedback after a visit, which records
//     how satisfied the customer was after the visit. That record
//     is neither read nor rewritten here, and this module imports
//     nothing. Acknowledgement is about what was agreed at the
//     door, not about satisfaction afterwards.
//   - It is not the Plan 140 second visit rule, which governs
//     unresolved tickets with a due date and an outcome. That rule
//     is neither read nor rewritten here. An acknowledgement note
//     never names a ticket and never changes a ticket, a visit,
//     a bill, a payment, or a customer status.
//   - A note is never edited, only annotated. There is no edit
//     function: only record, annotate, and remove. A dated
//     follow-up never rewrites the visit reference, the customer,
//     the date, the acknowledgement, or the note of what was
//     acknowledged.
//   - One note per visit: a second note for the same visit
//     reference is refused, so a visit never shows two different
//     acknowledgement statuses.
//   - Visits without acknowledgement are listed as exceptions:
//     a visit with no note at all, or a note that says no,
//     appears in the exceptions list. The list is built from the
//     visit references the caller supplies, so it can never
//     disagree with the visits it was checked against.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

export const VISIT_ACKNOWLEDGEMENT_STORE = 'shahdara_visit_acknowledgements_v1';
export const VISIT_ACKNOWLEDGEMENT_FILENAME = 'visit-acknowledgements.csv';

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];


// QC visit JS batch: one identity fold everywhere (NFKC, control/bidi
// marks stripped, whitespace collapsed, Urdu/Arabic-Indic digits folded)
// so duplicate checks, lookups and sorting can never disagree.
function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/\u0640/g, '')
    .replace(/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function identityKey(value) {
  // Compare-only canonical key: separators and leading zeros never
  // split one visit/id/customer into two; stored spelling is kept.
  return foldDigits(cleanText(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

const PLACEHOLDER_KEYS = new Set(['', '0', 'na', 'unknown', 'notknown', 'notset', 'none', 'null', 'nil', 'tbd', 'notavailable', 'notgiven', 'notrecorded', 'missing', 'placeholder', 'xxx', 'نامعلوم']);
function isPlaceholder(value) {
  const key = identityKey(value ?? '');
  return PLACEHOLDER_KEYS.has(key) || /^0+$/.test(key);
}

function meaningful(value) {
  return /[\p{L}\p{N}]/u.test(value);
}

// A row the caller has deleted or archived is not a live note: it must
// never count, list, or answer a status lookup.
function isGone(raw) {
  if (!raw || typeof raw !== 'object') return false;
  for (const field of ['deleted', 'archived', 'isDeleted', 'isArchived']) {
    const v = raw[field];
    if (v === true || v === 1) return true;
    if (typeof v === 'string' && ['true', 'yes', 'haan'].includes(v.trim().toLowerCase())) return true;
  }
  const status = identityKey(raw.status || raw.state || '');
  return status === 'deleted' || status === 'archived';
}

function text(value) {
  return cleanText(value);
}

function idText(value) {
  return typeof value === 'number' && Number.isInteger(value) ? String(value) : cleanText(value);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validVisitAcknowledgementDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function cleanAcknowledged(raw) {
  if (raw === true) return true;
  if (raw === false) return false;
  if (typeof raw === 'string') {
    const value = cleanText(raw).toLowerCase();
    if (['yes', 'y', 'true', 'haan', '\u06C1\u0627\u06BA'].includes(value)) return true;
    if (['no', 'n', 'false', 'nahi', 'nahin', '\u0646\u06C1\u06CC\u06BA'].includes(value)) return false;
  }
  return null;
}

function foldDate(value) {
  const cleaned = foldDigits(text(value));
  if (validVisitAcknowledgementDate(cleaned)) return cleaned;
  // Normalize paths also read slash/dot dates; the strict
  // validator above stays strict ISO only.
  const m = /^(\d{1,4})[/.](\d{1,2})[/.](\d{1,4})$/.exec(cleaned);
  if (!m) return '';
  let iso;
  if (m[1].length === 4) iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  else if (m[3].length === 4) iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  else return '';
  return validVisitAcknowledgementDate(iso) ? iso : '';
}

function cleanFollowup(raw, notBefore = '') {
  try { return cleanFollowupInner(raw, notBefore); } catch { return null; }
}

function cleanFollowupInner(raw, notBefore = '') {
  if (isGone(raw)) return null;
  if (!raw || typeof raw !== 'object') return null;
  const date = foldDate(raw.date);
  const note = text(raw.note);
  if (!date || !meaningful(note) || isPlaceholder(note)) return null;
  if (notBefore && date < notBefore) return null;
  return { date, note };
}

function cleanFollowups(raw, notBefore) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const followup = cleanFollowup(item, notBefore);
    if (!followup) continue;
    const key = `${followup.date}|${identityKey(followup.note)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(followup);
  }
  out.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1)
    : (identityKey(a.note) < identityKey(b.note) ? -1 : 1)));
  return out;
}

function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}

function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || isGone(raw)) return null;
  const id = idText(raw.id);
  const visitRef = text(raw.visitRef);
  const customer = text(raw.customer);
  const date = foldDate(raw.date);
  const note = text(raw.note);
  if (!id || !meaningful(visitRef) || !meaningful(customer) || !meaningful(note)) return null;
  if (isPlaceholder(id) || isPlaceholder(visitRef) || isPlaceholder(customer) || isPlaceholder(note)) return null;
  if (!date) return null;
  const acknowledged = cleanAcknowledged(raw.acknowledged);
  if (acknowledged === null) return null;
  const followups = cleanFollowups(raw.followups, date);
  return { id, visitRef, customer, date, acknowledged, note, followups };
}

export function normalizeVisitAcknowledgementList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenVisitRefs = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(identityKey(entry.id))) continue;
    const key = identityKey(entry.visitRef);
    if (seenVisitRefs.has(key)) continue;
    seenIds.add(identityKey(entry.id));
    seenVisitRefs.add(key);
    out.push(entry);
  }
  return out;
}

export function recordVisitAcknowledgement(list, raw) {
  const clean = normalizeVisitAcknowledgementList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => identityKey(item.id) === identityKey(entry.id))) return clean;
  if (clean.some((item) => identityKey(item.visitRef) === identityKey(entry.visitRef))) return clean;
  return [...clean, entry];
}

export function removeVisitAcknowledgement(list, id) {
  const clean = normalizeVisitAcknowledgementList(list);
  const wanted = idText(id);
  if (!wanted) return clean;
  return clean.filter((item) => identityKey(item.id) !== identityKey(wanted));
}

export function findVisitAcknowledgement(list, id) {
  const clean = normalizeVisitAcknowledgementList(list);
  const wanted = idText(id);
  if (!wanted) return null;
  return clean.find((item) => identityKey(item.id) === identityKey(wanted)) || null;
}

export function addVisitAcknowledgementFollowup(list, id, date, note) {
  const clean = normalizeVisitAcknowledgementList(list);
  const wanted = idText(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (identityKey(item.id) !== identityKey(wanted)) return item;
    if (followup.date < item.date) return item;
    if (item.followups.some((f) => f.date === followup.date
      && identityKey(f.note) === identityKey(followup.note))) return item;
    changed = true;
    return { ...item, followups: cleanFollowups([...item.followups, followup], item.date) };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const ka = identityKey(a.visitRef); const kb = identityKey(b.visitRef);
  if (ka !== kb) return ka < kb ? -1 : 1;
  if (a.visitRef !== b.visitRef) return a.visitRef < b.visitRef ? -1 : 1;
  const ia = identityKey(a.id); const ib = identityKey(b.id);
  if (ia !== ib) return ia < ib ? -1 : 1;
  return 0;
}

export function visitAcknowledgementSorted(list) {
  return normalizeVisitAcknowledgementList(list).sort(compareEntries);
}

export function visitAcknowledgementsForCustomer(list, customer) {
  const wanted = identityKey(customer);
  if (!wanted) return [];
  return visitAcknowledgementSorted(list).filter((item) => identityKey(item.customer) === wanted);
}

export function visitAcknowledgementCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of visitAcknowledgementSorted(list)) {
    const key = identityKey(item.customer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

export function visitAcknowledgementStatus(list, visitRef) {
  const wanted = text(visitRef);
  if (!wanted) return null;
  const clean = normalizeVisitAcknowledgementList(list);
  const found = clean.find((item) => identityKey(item.visitRef) === identityKey(wanted));
  if (!found) return { visitRef: wanted, status: 'no note recorded' };
  return { visitRef: found.visitRef, status: found.acknowledged ? 'acknowledged' : 'not acknowledged' };
}

// Visits without acknowledgement, checked against the visit
// references the caller supplies as plain text. A visit appears
// here when it has no note at all, or when its note says no.
// Blank references are dropped and duplicates are listed once,
// keeping the first spelling.
export function visitsWithoutAcknowledgement(list, visitRefs) {
  if (!Array.isArray(visitRefs)) return [];
  const clean = normalizeVisitAcknowledgementList(list);
  const seen = new Set();
  const out = [];
  for (const raw of visitRefs) {
    const visitRef = text(raw);
    if (!visitRef || isPlaceholder(visitRef)) continue;
    const key = identityKey(visitRef);
    if (seen.has(key)) continue;
    seen.add(key);
    const found = clean.find((item) => identityKey(item.visitRef) === key);
    if (!found) {
      out.push({ visitRef, status: 'no note recorded' });
    } else if (!found.acknowledged) {
      out.push({ visitRef: found.visitRef, status: 'not acknowledged' });
    }
  }
  return out;
}

export function visitAcknowledgementSummaryText(list) {
  const clean = normalizeVisitAcknowledgementList(list);
  if (!clean.length) return 'No visit acknowledgement notes recorded.';
  const yes = clean.filter((item) => item.acknowledged).length;
  const no = clean.length - yes;
  return `${clean.length} visit acknowledgement note${clean.length === 1 ? '' : 's'}: ${yes} acknowledged, ${no} not acknowledged.`;
}

export function visitAcknowledgementText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No visit acknowledgement note recorded.';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `Visit ${clean.visitRef} (${clean.customer}, ${clean.date}): ${clean.acknowledged ? 'acknowledged' : 'not acknowledged'} — ${clean.note.replace(/\.+$/, '')}.${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function visitAcknowledgementHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No visit acknowledgement note recorded.</p>';
  const notes = clean.followups.length
    ? `<br>Follow-ups: ${escapeHtml(clean.followups.map((f) => `${f.date}: ${f.note}`).join('; '))}`
    : '';
  return `<p>Visit <strong>${escapeHtml(clean.visitRef)}</strong> (${escapeHtml(clean.customer)}, ${escapeHtml(clean.date)}): ${clean.acknowledged ? 'acknowledged' : 'not acknowledged'} — ${escapeHtml(clean.note.replace(/\.+$/, ''))}.${notes}</p>`;
}

export function visitAcknowledgementAllHtml(list) {
  const sorted = visitAcknowledgementSorted(list);
  if (!sorted.length) return '<p>No visit acknowledgement notes recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(visitAcknowledgementText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  if (/^["'\s]*[=+\-@|%]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function visitAcknowledgementCsv(list) {
  const sorted = visitAcknowledgementSorted(list);
  const header = ['id', 'visit reference', 'customer', 'date', 'acknowledged', 'note', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.visitRef,
    item.customer,
    item.date,
    item.acknowledged ? 'yes' : 'no',
    item.note,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function visitAcknowledgementFilename() {
  return 'visit-acknowledgements.csv';
}
