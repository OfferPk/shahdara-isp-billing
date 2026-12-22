// Plan 260 (Plan 203-350) — Service promise delivery check.
//
// A promise made to a customer (a visit date, a fix, a package
// change) is tracked as a commitment, but nobody verifies afterwards
// whether it was actually delivered as promised. This module adds
// only the missing piece: one delivery check per promise — the
// promise link, what was promised, what was delivered, the delivered
// date, and met / partly met / missed.
//
// What this module is NOT, stated plainly:
//   - It is not the operator promise tracker. That tracker records
//     commitments — customer, the promise in plain words, the date
//     it was promised by, and a done / still open state — and it is
//     neither read nor rewritten here. This module only verifies
//     delivery afterwards, and it imports nothing.
//   - It never changes a promise. Recording a check never changes
//     the promise record, any customer record, any bill, or any
//     payment. This module holds no promise status, bill, or
//     payment field, so there is nothing here that could rewrite
//     one.
//   - Each checked promise shows promised versus delivered side by
//     side, and missed promises appear on one list sorted by
//     promise date.
//   - A check is never edited, only annotated. There is no edit
//     function: only record, annotate, and remove. A dated
//     follow-up never rewrites the promise link, what was promised,
//     what was delivered, the delivered date, the outcome, or the
//     note.
//   - One check per promise: a second check for the same promise
//     reference is refused.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A record with no id, no promise reference, no customer, no
//     strict promise date, no promised text, no delivered text,
//     no strict delivered date, no clear outcome, or no note is
//     refused outright. Unknown fields are dropped, so a record
//     can never grow a promise-status, bill, payment, or sending
//     field.
//   - A duplicate id is never rewritten, and a second check for
//     the same promise reference is refused.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const OUTCOMES = ['met', 'partly met', 'missed'];

function text(value) {
  return typeof value === 'string'
    ? value.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().replace(/\s+/g, ' ')
    : '';
}

// Urdu/Arabic-Indic/fullwidth digits fold in dates; a finite numeric
// id/reference is preserved as text, never dropped; placeholder
// references from a broken export are refused, never checked.
const foldDigits = (value) => String(value)
  .replace(/[\u06f0-\u06f9\u0660-\u0669]/g,
    (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
  .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
// Re-audit 2: slash/dot and single-digit stored dates canonicalise
// to YYYY-MM-DD (same separator both times, tatweel ignored); an
// impossible day is still refused by the strict calendar check, and
// an absurd year past 2100 is refused rather than sorted forever.
const cleanDate = (value) => {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(value).replace(/\u0640/g, '').trim();
  const match = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(folded);
  if (!match) return folded;
  const year = Number(match[1]);
  if (year < 1 || year > 2100) return '';
  return `${match[1]}-${match[3].padStart(2, '0')}-${match[4].padStart(2, '0')}`;
};
function cleanId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  // Re-audit 2: tatweel, surrounding brackets/quotes and a trailing
  // dot from a paste canonicalise away, so one check or promise can
  // never be stored or looked up under two spellings.
  return text(value).replace(/[\uff01-\uff5e]/g,
    (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u0640/g, '').replace(/^[\[\({"']+/, '')
    .replace(/[\]\)}".\u06d4]+$/, '').trim();
}
const PLACEHOLDER_IDS = new Set(['undefined', 'null', 'nan', 'none', 'n/a', 'na', '-', '--']);
// Re-audit 2: a compound placeholder ('undefined / null', 'n/a -
// undefined') is refused like a lone one, while real text that merely
// contains such a word, and pure Urdu text, is always kept.
const isPlaceholderId = (value) => {
  const key = String(value).toLowerCase().trim();
  if (PLACEHOLDER_IDS.has(key)) return true;
  const parts = key.replace(/\bn\/a\b/g, 'na').split(/[\s/|\u00b7\u2022,;]+/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDER_IDS.has(part));
};
// Re-audit 2: fallback field spellings from an older export rescue a
// record whose primary field is missing or a placeholder; the
// primary field always wins when it carries a real value.
function pickField(record, keys, cleaner) {
  for (const key of keys) {
    const value = cleaner(record[key]);
    if (value && !isPlaceholderId(value)) return value;
  }
  return '';
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validPromiseDeliveryCheckDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function cleanOutcome(raw) {
  if (typeof raw !== 'string') return undefined;
  // Re-audit 2: safe written spellings ('Met.', fullwidth, Urdu full
  // stop) read as written; 'unmet' and 'not met' are still refused.
  const value = raw.replace(/[\uff01-\uff5e]/g,
    (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u0640/g, '').trim().toLowerCase().replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ').replace(/[!?.\u06d4]+$/, '').trim();
  if (OUTCOMES.includes(value)) return value;
  if (value === 'partially met' || value === 'partial' || value === 'partly' || value === 'جزوی' || value === 'آدھا') return 'partly met';
  if (value === 'مکمل' || value === 'پورا') return 'met';
  if (value === 'رہ گیا' || value === 'ناکام') return 'missed';
  return undefined;
}

function cleanFollowup(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = pickField(raw, ['date', 'followupDate', 'followUpDate'], cleanDate);
  const note = pickField(raw, ['note', 'text', 'remark'], text);
  if (!validPromiseDeliveryCheckDate(date) || !note) return null;
  return { date, note };
}

function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = pickField(raw, ['id', 'checkId', 'check_id'], cleanId);
  const promiseRef = pickField(raw, ['promiseRef', 'promiseId', 'promise_id', 'promise'], cleanId);
  const customer = pickField(raw, ['customer', 'customerId', 'customer_id'], cleanId);
  const promiseDate = pickField(raw, ['promiseDate', 'promisedDate', 'promise_date'], cleanDate);
  const promised = pickField(raw, ['promised', 'promisedText'], text);
  const delivered = pickField(raw, ['delivered', 'deliveredText'], text);
  const deliveredDate = pickField(raw, ['deliveredDate', 'deliveryDate', 'delivered_date'], cleanDate);
  const note = pickField(raw, ['note', 'remarks', 'remark'], text);
  if (!id || !promiseRef || !customer || !promised || !delivered || !note) return null;
  if (!validPromiseDeliveryCheckDate(promiseDate)) return null;
  if (!validPromiseDeliveryCheckDate(deliveredDate)) return null;
  const outcome = cleanOutcome(raw.outcome ?? raw.result);
  if (outcome === undefined) return null;
  // A delivery cannot predate the promise it is checked against.
  if (deliveredDate < promiseDate) return null;
  const seenFollowups = new Set();
  const followups = (Array.isArray(raw.followups)
    ? raw.followups.map(cleanFollowup).filter(Boolean)
    : []).filter((followup) => {
    // Follow-ups annotate the delivery, so none may predate it,
    // and a double-tapped identical note is stored only once.
    if (followup.date < deliveredDate) return false;
    const key = `${followup.date}|${followup.note.toLowerCase()}`;
    if (seenFollowups.has(key)) return false;
    seenFollowups.add(key);
    return true;
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1
    : a.note.toLowerCase() < b.note.toLowerCase() ? -1 : 1));
  return { id, promiseRef, customer, promiseDate, promised, delivered, deliveredDate, outcome, note, followups };
}

// A record whose fields throw on read (hostile getter) is refused,
// never allowed to break the whole check list.
function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}

export function normalizePromiseDeliveryCheckList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenPromises = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    const idKey = entry.id.toLowerCase();
    if (seenIds.has(idKey)) continue;
    const key = entry.promiseRef.toLowerCase();
    if (seenPromises.has(key)) continue;
    seenIds.add(idKey);
    seenPromises.add(key);
    out.push(entry);
  }
  return out;
}

export function recordPromiseDeliveryCheck(list, raw) {
  const clean = normalizePromiseDeliveryCheckList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => item.id.toLowerCase() === entry.id.toLowerCase())) return clean;
  if (clean.some((item) => item.promiseRef.toLowerCase() === entry.promiseRef.toLowerCase())) return clean;
  return [...clean, entry];
}

export function removePromiseDeliveryCheck(list, id) {
  const clean = normalizePromiseDeliveryCheckList(list);
  const wanted = cleanId(id);
  if (!wanted) return clean;
  return clean.filter((item) => item.id.toLowerCase() !== wanted.toLowerCase());
}

export function findPromiseDeliveryCheck(list, id) {
  const clean = normalizePromiseDeliveryCheckList(list);
  const wanted = cleanId(id);
  if (!wanted) return null;
  return clean.find((item) => item.id.toLowerCase() === wanted.toLowerCase()) || null;
}

export function addPromiseDeliveryCheckNote(list, id, date, note) {
  const clean = normalizePromiseDeliveryCheckList(list);
  const wanted = cleanId(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (item.id.toLowerCase() !== wanted.toLowerCase()) return item;
    if (followup.date < item.deliveredDate) return item;
    if (item.followups.some((f) => f.date === followup.date
      && f.note.toLowerCase() === followup.note.toLowerCase())) return item;
    changed = true;
    return { ...item, followups: [...item.followups, followup]
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.promiseDate !== b.promiseDate) return a.promiseDate < b.promiseDate ? -1 : 1;
  if (a.promiseRef !== b.promiseRef) return a.promiseRef < b.promiseRef ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function promiseDeliveryCheckSorted(list) {
  return normalizePromiseDeliveryCheckList(list).sort(compareEntries);
}

export function checksForPromise(list, promiseRef) {
  const wanted = cleanId(promiseRef).toLowerCase();
  if (!wanted) return [];
  return promiseDeliveryCheckSorted(list).filter((item) => item.promiseRef.toLowerCase() === wanted);
}

export function checksForCustomer(list, customer) {
  const wanted = cleanId(customer).toLowerCase();
  if (!wanted) return [];
  return promiseDeliveryCheckSorted(list).filter((item) => item.customer.toLowerCase() === wanted);
}

export function promiseDeliveryCheckCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of promiseDeliveryCheckSorted(list)) {
    const key = item.customer.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

// Missed promises appear on one list, sorted by promise date —
// the oldest promise first, so the owner apologises and fixes
// before trust is lost.
export function missedPromiseDeliveryChecks(list) {
  return promiseDeliveryCheckSorted(list).filter((item) => item.outcome === 'missed');
}

export function promiseDeliveryCheckSummaryText(list) {
  const clean = normalizePromiseDeliveryCheckList(list);
  if (!clean.length) return 'No promise delivery checks recorded.';
  const met = clean.filter((item) => item.outcome === 'met').length;
  const partly = clean.filter((item) => item.outcome === 'partly met').length;
  const missed = clean.filter((item) => item.outcome === 'missed').length;
  return `${clean.length} promise delivery check${clean.length === 1 ? '' : 's'}: ${met} met, ${partly} partly met, ${missed} missed.`;
}

export function promiseDeliveryCheckText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No promise delivery check recorded.';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `Promise ${clean.promiseRef} for ${clean.customer} (promised ${clean.promiseDate}): promised \u201c${clean.promised.replace(/\.+$/, '')}\u201d — delivered \u201c${clean.delivered.replace(/\.+$/, '')}\u201d on ${clean.deliveredDate}: ${clean.outcome}. ${clean.note.replace(/\.+$/, '')}.${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function promiseDeliveryCheckHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No promise delivery check recorded.</p>';
  const notes = clean.followups.length
    ? `<br>Follow-ups: ${escapeHtml(clean.followups.map((f) => `${f.date}: ${f.note}`).join('; '))}`
    : '';
  return `<p>Promise <strong>${escapeHtml(clean.promiseRef)}</strong> for ${escapeHtml(clean.customer)} (promised ${escapeHtml(clean.promiseDate)}): promised \u201c${escapeHtml(clean.promised.replace(/\.+$/, ''))}\u201d — delivered \u201c${escapeHtml(clean.delivered.replace(/\.+$/, ''))}\u201d on ${escapeHtml(clean.deliveredDate)}: ${clean.outcome}. ${escapeHtml(clean.note.replace(/\.+$/, ''))}.${notes}</p>`;
}

export function promiseDeliveryCheckAllHtml(list) {
  const sorted = promiseDeliveryCheckSorted(list);
  if (!sorted.length) return '<p>No promise delivery checks recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(promiseDeliveryCheckText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  const cell = String(value ?? '');
  const safe = /^[=+\-@]/.test(cell.trimStart()) ? `'${cell}` : cell;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function promiseDeliveryCheckCsv(list) {
  const sorted = promiseDeliveryCheckSorted(list);
  const header = ['id', 'promise reference', 'customer', 'promise date', 'promised', 'delivered', 'delivered date', 'outcome', 'note', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.promiseRef,
    item.customer,
    item.promiseDate,
    item.promised,
    item.delivered,
    item.deliveredDate,
    item.outcome,
    item.note,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function promiseDeliveryCheckFilename() {
  return 'promise-delivery-checks.csv';
}
