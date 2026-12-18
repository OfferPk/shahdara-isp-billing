// Plan 256 (Plan 203-350) — Repeat-visit customer note.
//
// Some customers need visit after visit, but each visit is treated
// as new, so nobody steps back and asks why this customer keeps
// needing help. This module adds only the missing piece: one note
// per customer flagged for repeat visits — the customer, the visits
// counted in the period, the reasons seen, the suggested next step
// in plain words, and the date noted. It is a note on the customer,
// not a rule: it sets no due date, closes nothing, and changes
// nothing by itself.
//
// The fences, stated plainly:
//   - This is not the Plan 140 rule for unresolved tickets, which
//     governs unresolved tickets with a due date and an outcome.
//     That rule is neither read nor rewritten here, and this module
//     imports nothing. A repeat-visit note never names a ticket
//     and never changes a ticket, a visit, a bill, a payment, or a
//     customer status.
//   - It is not the Plan 240 pattern view per segment, which counts
//     repeat faults per segment. That view is neither read nor
//     rewritten here. This note is per customer, not per segment.
//   - A note is never edited, only followed by a dated update.
//     There is no edit function: only record, follow up, and
//     remove. A follow-up never rewrites the customer, the period,
//     the visits counted, the reasons seen, the suggested next
//     step, or the date noted.
//   - One note per customer per period: a second note for the same
//     customer in the same period is refused, so a customer never
//     shows two different counts for one period. A later period
//     gets its own note.
//   - The flagged-customers list is counted from the visit records
//     the caller supplies for the same period, so a count can never
//     disagree with the records it was counted from. A customer
//     with fewer than two visits in the period is not flagged:
//     one visit is not a repeat visit.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

export const REPEAT_VISIT_STORE = 'shahdara_repeat_visit_notes_v1';
export const REPEAT_VISIT_FILENAME = 'repeat-visit-notes.csv';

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
  return value.normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function identityKey(value) {
  return foldDigits(cleanText(value)).toLowerCase();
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

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validRepeatVisitDate(value) {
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

function foldDate(value) {
  const cleaned = text(value);
  return validRepeatVisitDate(cleaned) ? foldDigits(cleaned) : '';
}

function cleanFollowup(raw, notBefore = '') {
  if (isGone(raw)) return null;
  if (!raw || typeof raw !== 'object') return null;
  const date = foldDate(raw.date);
  const note = text(raw.note);
  if (!date || !meaningful(note)) return null;
  if (notBefore && date < notBefore) return null;
  return { date, note };
}

function cleanReasons(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const reason = text(item);
    if (!meaningful(reason)) continue;
    const key = identityKey(reason);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(reason);
  }
  return out;
}

// Follow-ups are dated updates: duplicates collapse, a follow-up dated
// before the note itself is refused, and the list reads in date order.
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || isGone(raw)) return null;
  const id = text(raw.id);
  const customer = text(raw.customer);
  const periodFrom = foldDate(raw.periodFrom);
  const periodTo = foldDate(raw.periodTo);
  const nextStep = text(raw.nextStep);
  const dateNoted = foldDate(raw.dateNoted);
  if (!id || !meaningful(customer) || !meaningful(nextStep)) return null;
  if (!periodFrom || !periodTo || periodFrom > periodTo) return null;
  if (!dateNoted) return null;
  const visitsCounted = raw.visitsCounted;
  if (!Number.isInteger(visitsCounted) || visitsCounted < 2 || visitsCounted > 10000) return null;
  const reasons = cleanReasons(raw.reasons);
  if (!reasons.length) return null;
  const followups = cleanFollowups(raw.followups, dateNoted);
  return { id, customer, periodFrom, periodTo, visitsCounted, reasons, nextStep, dateNoted, followups };
}

export function normalizeRepeatVisitList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomerPeriods = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(identityKey(entry.id))) continue;
    const key = `${identityKey(entry.customer)}|${entry.periodFrom}|${entry.periodTo}`;
    if (seenCustomerPeriods.has(key)) continue;
    seenIds.add(identityKey(entry.id));
    seenCustomerPeriods.add(key);
    out.push(entry);
  }
  return out;
}

export function recordRepeatVisitNote(list, raw) {
  const clean = normalizeRepeatVisitList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => identityKey(item.id) === identityKey(entry.id))) return clean;
  if (clean.some(
    (item) => identityKey(item.customer) === identityKey(entry.customer)
      && item.periodFrom === entry.periodFrom
      && item.periodTo === entry.periodTo,
  )) return clean;
  return [...clean, entry];
}

export function removeRepeatVisitNote(list, id) {
  const clean = normalizeRepeatVisitList(list);
  const wanted = text(id);
  if (!wanted) return clean;
  return clean.filter((item) => identityKey(item.id) !== identityKey(wanted));
}

export function findRepeatVisitNote(list, id) {
  const clean = normalizeRepeatVisitList(list);
  const wanted = text(id);
  if (!wanted) return null;
  return clean.find((item) => identityKey(item.id) === identityKey(wanted)) || null;
}

export function addRepeatVisitFollowup(list, id, date, note) {
  const clean = normalizeRepeatVisitList(list);
  const wanted = text(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (identityKey(item.id) !== identityKey(wanted)) return item;
    if (followup.date < item.dateNoted) return item;
    if (item.followups.some((f) => f.date === followup.date
      && identityKey(f.note) === identityKey(followup.note))) return item;
    changed = true;
    return { ...item, followups: cleanFollowups([...item.followups, followup], item.dateNoted) };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.dateNoted !== b.dateNoted) return a.dateNoted < b.dateNoted ? -1 : 1;
  const ka = identityKey(a.customer); const kb = identityKey(b.customer);
  if (ka !== kb) return ka < kb ? -1 : 1;
  if (a.customer !== b.customer) return a.customer < b.customer ? -1 : 1;
  const ia = identityKey(a.id); const ib = identityKey(b.id);
  if (ia !== ib) return ia < ib ? -1 : 1;
  return 0;
}

export function repeatVisitSorted(list) {
  return normalizeRepeatVisitList(list).sort(compareEntries);
}

export function repeatVisitNotesForCustomer(list, customer) {
  const wanted = identityKey(customer);
  if (!wanted) return [];
  return repeatVisitSorted(list).filter((item) => identityKey(item.customer) === wanted);
}

export function repeatVisitCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of repeatVisitSorted(list)) {
    const key = identityKey(item.customer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

// A visit row the caller supplies: a customer and a date, as plain
// text. Bad rows are dropped, so a count can never be inflated by
// a row that is not a real visit.
function cleanVisitRow(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || isGone(raw)) return null;
  const customer = text(raw.customer);
  const date = foldDate(raw.date);
  if (!meaningful(customer) || !date) return null;
  return { customer, date };
}

// Counts per customer in the inclusive period, counted from the
// same visit rows the caller supplies. A customer with no visit in
// the period does not appear at all.
export function repeatVisitCountsForPeriod(visitRows, periodFrom, periodTo) {
  if (!Array.isArray(visitRows)) return [];
  const from = foldDate(periodFrom);
  const to = foldDate(periodTo);
  if (!from || !to || from > to) return [];
  const counts = new Map();
  const seenRows = new Set();
  for (const raw of visitRows) {
    const row = cleanVisitRow(raw);
    if (!row) continue;
    if (row.date < from || row.date > to) continue;
    // The same visit row pasted twice is one visit, never a repeat.
    const rowKey = `${identityKey(row.customer)}|${row.date}`;
    if (seenRows.has(rowKey)) continue;
    seenRows.add(rowKey);
    const key = identityKey(row.customer);
    const found = counts.get(key);
    if (found) {
      found.count += 1;
    } else {
      counts.set(key, { customer: row.customer, count: 1 });
    }
  }
  return [...counts.values()];
}

// Flagged customers: those with at least `threshold` visits in the
// period (two by default — one visit is not a repeat visit).
// Most visits first, then customer A-Z, first spelling kept. The
// count shown is the count of the visit records themselves, so it
// always matches the records for the same period.
export function flaggedRepeatVisitCustomers(visitRows, periodFrom, periodTo, threshold = 2) {
  const wanted = Number.isInteger(threshold) && threshold >= 2 ? threshold : 2;
  const counts = repeatVisitCountsForPeriod(visitRows, periodFrom, periodTo)
    .filter((item) => item.count >= wanted);
  counts.sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count;
    const ka = identityKey(a.customer); const kb = identityKey(b.customer);
    if (ka !== kb) return ka < kb ? -1 : 1;
    if (a.customer !== b.customer) return a.customer < b.customer ? -1 : 1;
    return 0;
  });
  return counts;
}

export function repeatVisitSummaryText(list) {
  const clean = normalizeRepeatVisitList(list);
  const customers = repeatVisitCustomers(list).length;
  if (!clean.length) return 'No repeat-visit customer notes recorded.';
  return `${clean.length} repeat-visit note${clean.length === 1 ? '' : 's'} across ${customers} customer${customers === 1 ? '' : 's'}.`;
}

export function repeatVisitText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No repeat-visit customer note recorded.';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `Customer ${clean.customer}: ${clean.visitsCounted} visits from ${clean.periodFrom} to ${clean.periodTo}. Reasons seen: ${clean.reasons.join('; ')}. Suggested next step: ${clean.nextStep.replace(/\.+$/, '')}. Noted ${clean.dateNoted}.${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function repeatVisitHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No repeat-visit customer note recorded.</p>';
  const notes = clean.followups.length
    ? `<br>Follow-ups: ${escapeHtml(clean.followups.map((f) => `${f.date}: ${f.note}`).join('; '))}`
    : '';
  return `<p>Customer <strong>${escapeHtml(clean.customer)}</strong>: ${clean.visitsCounted} visits from ${escapeHtml(clean.periodFrom)} to ${escapeHtml(clean.periodTo)}. Reasons seen: ${escapeHtml(clean.reasons.join('; '))}. Suggested next step: ${escapeHtml(clean.nextStep.replace(/\.+$/, ''))}. Noted ${escapeHtml(clean.dateNoted)}.${notes}</p>`;
}

export function repeatVisitAllHtml(list) {
  const sorted = repeatVisitSorted(list);
  if (!sorted.length) return '<p>No repeat-visit customer notes recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(repeatVisitText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  // A cell starting with a formula mark must open as text, not run.
  if (/^[=+\-@|%]/.test(cell.trimStart())) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function repeatVisitCsv(list) {
  const sorted = repeatVisitSorted(list);
  const header = ['id', 'customer', 'period from', 'period to', 'visits counted', 'reasons seen', 'suggested next step', 'date noted', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.periodFrom,
    item.periodTo,
    item.visitsCounted,
    item.reasons.join('; '),
    item.nextStep,
    item.dateNoted,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function repeatVisitFilename() {
  return 'repeat-visit-notes.csv';
}
