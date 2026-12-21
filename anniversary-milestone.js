// Plan 262 (Plan 203-350) — Customer anniversary milestone record.
//
// Years of service are only visible as a recognition list or a
// greeting draft, so there is no per-customer dated record of which
// milestones were actually reached. This module adds only the
// missing piece: one dated milestone entry per customer per
// anniversary reached — customer, years reached, date reached,
// acknowledged yes or no, plus dated follow-up notes.
//
// What this module is NOT, stated plainly:
//   - It is not the long-standing recognition list. That list names
//     loyal customers by tenure and drafts a thank-you for full
//     years of service — it is neither read nor rewritten here.
//     This module is a dated ledger of milestones actually
//     reached, one entry per customer per anniversary year.
//   - It is not the greeting draft. The greeting draft stores one
//     optional birthday or anniversary date per customer plus a
//     short draft to send by hand — it is neither read nor
//     rewritten here. This module records that a milestone was
//     reached, and whether it was acknowledged.
//   - It never changes any customer record, any bill, or any
//     payment. Recording a milestone never changes any of those,
//     and this module holds no customer, bill, or payment field
//     beyond the customer name on the entry itself, so there is
//     nothing here that could rewrite one.
//   - A customer page lists milestone entries in date order with
//     no duplicate entry for the same year: a second entry for the
//     same customer in the same anniversary year is refused.
//   - A milestone entry is never edited, only annotated. There
//     is no edit function: only record, annotate, and remove. A
//     dated follow-up never rewrites the customer, the years
//     reached, the date reached, the acknowledgement, or the note.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A record with no id, no customer, no years reached, no
//     strict date reached, or no clear acknowledgement is refused
//     outright. Years reached must be a whole number of at least
//     one. Unknown fields are dropped, so a record can never grow
//     a customer, bill, or payment field.
//   - A duplicate id is never rewritten, and a second entry for
//     the same customer in the same anniversary year is refused.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

// One clean line of text: a finite number reads as its digits, any
// other non-text (boolean, array, object) is refused, and bidi or
// zero-width controls plus line breaks can never forge a second
// line in a summary, draft, or export.
function text(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    value = String(value);
  }
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}


// Slot 7 Customers re-audit 2026-12-20: disguised-placeholder and
// canonical-identity guards. Placeholder is checked BEFORE any
// canonical key is built, so "N/A" can never canonicalise into a
// real-looking identity. Stored ids/names are never rewritten;
// canonical keys are for matching only.
const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil', 'unknown', 'notset', 'notrecorded', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function stripDisguise(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u0640\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}
function isPlaceholderText(value) {
  const key = stripDisguise(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
  if (PLACEHOLDER_KEYS.has(key)) return true;
  // Re-audit 2: a compound placeholder ("Unknown / N/A") is still a
  // placeholder when every part is one; a real compound name is kept.
  // "N/A" is folded first so its slash is not read as a separator.
  const folded = stripDisguise(value).toLowerCase().replace(/\bn\s*[/.]\s*a\b/g, 'na');
  const parts = folded.split(/\s*[/|,;&+]\s*|\s+-\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDER_KEYS.has(
    part.replace(/[^a-z0-9\u0600-\u06ff]+/g, '')))) return true;
  const words = folded.split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean);
  const placeholderWords = new Set(['unknown', 'none', 'null', 'nil', 'missing', 'not', 'set', 'recorded', 'available', 'no', 'name', 'na']);
  return words.length > 1 && words.every((word) => placeholderWords.has(word));
}
function isZeroIdentity(value) {
  return identityKey(value) === '0';
}
function identityKey(value) {
  return foldDigits(stripDisguise(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validAnniversaryMilestoneDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function cleanAcknowledged(raw) {
  if (raw === true) return true;
  if (raw === false) return false;
  // Re-audit 2: punctuated and label spellings read the same way;
  // an unclear answer is still refused, never guessed.
  const value = stripDisguise(text(raw)).toLowerCase().replace(/[.!\u06d4]+$/g, '').trim();
  if (value === 'yes' || value === 'acknowledged' || value === '\u06c1\u0627\u06ba') return true;
  if (value === 'no' || value === 'not acknowledged' || value === 'not yet acknowledged'
    || value === '\u0646\u06c1\u06cc\u06ba') return false;
  return null;
}

// Re-audit 2: slash/dot and datetime record dates canonicalise to
// YYYY-MM-DD in normalize only; the strict validator above is
// unchanged and impossible dates are still refused.
function canonicalMilestoneDate(value) {
  const folded = foldDigits(text(value));
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(folded);
  if (!match) return '';
  const canonical = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  return validAnniversaryMilestoneDate(canonical) ? canonical : '';
}

function cleanFollowup(raw) {
  try {
    if (!raw || typeof raw !== 'object') return null;
    const date = canonicalMilestoneDate(raw.date);
    const note = text(raw.note);
    if (!validAnniversaryMilestoneDate(date) || !note || isPlaceholderText(note)) return null;
    return { date, note };
  } catch { return null; }
}

function normalizeEntry(raw) {
  try {
  if (!raw || typeof raw !== 'object') return null;
  const id = text(raw.id);
  const customer = text(raw.customer);
  const dateReached = canonicalMilestoneDate(raw.dateReached);
  if (!id || !customer || isPlaceholderText(id) || isPlaceholderText(customer)
    || isZeroIdentity(id) || isZeroIdentity(customer)) return null;
  if (!validAnniversaryMilestoneDate(dateReached)) return null;
  const yearsReached = raw.yearsReached;
  if (typeof yearsReached !== 'number' || !Number.isSafeInteger(yearsReached) || yearsReached < 1 || yearsReached > 100) return null;
  const acknowledged = cleanAcknowledged(raw.acknowledged);
  if (acknowledged === null) return null;
  const note = isPlaceholderText(text(raw.note)) ? '' : text(raw.note);
  const seenFollowups = new Set();
  const followups = (Array.isArray(raw.followups)
    ? raw.followups.map(cleanFollowup).filter(Boolean)
    : []).filter((item) => {
      const key = `${item.date}|${item.note.toLowerCase().replace(/[.!]+$/g, '')}`;
      if (seenFollowups.has(key)) return false;
      seenFollowups.add(key);
      return true;
    }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1
      : a.note.toLowerCase() < b.note.toLowerCase() ? -1
        : a.note.toLowerCase() > b.note.toLowerCase() ? 1 : 0));
  return { id, customer, yearsReached, dateReached, acknowledged, note, followups };
  } catch { return null; }
}

export function normalizeAnniversaryMilestoneList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomerYears = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(identityKey(entry.id))) continue;
    const key = `${identityKey(entry.customer)}|${entry.yearsReached}`;
    if (seenCustomerYears.has(key)) continue;
    seenIds.add(identityKey(entry.id));
    seenCustomerYears.add(key);
    out.push(entry);
  }
  return out;
}

export function recordAnniversaryMilestone(list, raw) {
  const clean = normalizeAnniversaryMilestoneList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => identityKey(item.id) === identityKey(entry.id))) return clean;
  if (clean.some((item) => identityKey(item.customer) === identityKey(entry.customer) && item.yearsReached === entry.yearsReached)) return clean;
  return [...clean, entry];
}

export function removeAnniversaryMilestone(list, id) {
  const clean = normalizeAnniversaryMilestoneList(list);
  const wanted = text(id);
  if (!wanted || isPlaceholderText(wanted) || isZeroIdentity(wanted)) return clean;
  return clean.filter((item) => identityKey(item.id) !== identityKey(wanted));
}

export function findAnniversaryMilestone(list, id) {
  const clean = normalizeAnniversaryMilestoneList(list);
  const wanted = text(id);
  if (!wanted || isPlaceholderText(wanted) || isZeroIdentity(wanted)) return null;
  return clean.find((item) => identityKey(item.id) === identityKey(wanted)) || null;
}

export function addAnniversaryMilestoneNote(list, id, date, note) {
  const clean = normalizeAnniversaryMilestoneList(list);
  const wanted = text(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || isPlaceholderText(wanted) || isZeroIdentity(wanted) || !followup) return clean;
  const target = clean.find((item) => identityKey(item.id) === identityKey(wanted));
  if (target && target.followups.some((item) => item.date === followup.date
    && item.note.toLowerCase().replace(/[.!]+$/g, '') === followup.note.toLowerCase().replace(/[.!]+$/g, ''))) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (identityKey(item.id) !== identityKey(wanted)) return item;
    changed = true;
    return { ...item, followups: [...item.followups, followup] };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.dateReached !== b.dateReached) return a.dateReached < b.dateReached ? -1 : 1;
  if (a.yearsReached !== b.yearsReached) return a.yearsReached - b.yearsReached;
  if (a.customer.toLowerCase() !== b.customer.toLowerCase()) return a.customer.toLowerCase() < b.customer.toLowerCase() ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function anniversaryMilestoneSorted(list) {
  return normalizeAnniversaryMilestoneList(list).sort(compareEntries);
}

export function milestonesForCustomer(list, customer) {
  const wanted = text(customer);
  if (!wanted || isPlaceholderText(wanted) || isZeroIdentity(wanted)) return [];
  return anniversaryMilestoneSorted(list).filter((item) => identityKey(item.customer) === identityKey(wanted));
}

export function anniversaryMilestoneCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of anniversaryMilestoneSorted(list)) {
    const key = identityKey(item.customer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

export function anniversaryMilestoneSummaryText(list) {
  const clean = normalizeAnniversaryMilestoneList(list);
  if (!clean.length) return 'No anniversary milestones recorded.';
  const acknowledged = clean.filter((item) => item.acknowledged).length;
  const unacknowledged = clean.length - acknowledged;
  return `${clean.length} anniversary milestone${clean.length === 1 ? '' : 's'}: ${acknowledged} acknowledged, ${unacknowledged} not yet acknowledged.`;
}

function yearsWord(years) {
  return years === 1 ? '1 year' : `${years} years`;
}

export function anniversaryMilestoneText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No anniversary milestone recorded.';
  const ack = clean.acknowledged ? 'acknowledged' : 'not yet acknowledged';
  const note = clean.note ? ` Note: ${clean.note.replace(/\.+$/, '')}.` : '';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `${clean.customer} — ${yearsWord(clean.yearsReached)} reached ${clean.dateReached}, ${ack}.${note}${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function anniversaryMilestoneHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No anniversary milestone recorded.</p>';
  return `<p>${escapeHtml(anniversaryMilestoneText(clean))}</p>`;
}

export function anniversaryMilestoneAllHtml(list) {
  const sorted = anniversaryMilestoneSorted(list);
  if (!sorted.length) return '<p>No anniversary milestones recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(anniversaryMilestoneText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  // A cell a spreadsheet would run as a formula is defused, even
  // when spaces hide the leading sign.
  if (/^\s*[=+\-@|%\t\r]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function anniversaryMilestoneCsv(list) {
  const sorted = anniversaryMilestoneSorted(list);
  const header = ['id', 'customer', 'years reached', 'date reached', 'acknowledged', 'note', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.yearsReached,
    item.dateReached,
    item.acknowledged ? 'yes' : 'no',
    item.note,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function anniversaryMilestoneFilename() {
  return 'anniversary-milestones.csv';
}
