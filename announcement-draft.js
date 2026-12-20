// Plan 166 (Plan 101-202) — New-Package Announcement Draft Per Mohalla.
//
// When a new package appears, telling customers one by one is slow and
// uneven, so some mohallas hear about it weeks later than others. This
// module prepares ONE announcement draft per new package per mohalla:
// package name, monthly rate, and a plain-words description, prepared
// once and then copied per mohalla with only the mohalla name changed.
// The operator reviews and sends each copy by hand.
//
// What this module is NOT, stated plainly:
//   - It is not Plan 14's mohalla broadcast. Plan 14 prepares drafts for
//     a maintenance window, a price change, or a planned outage,
//     addressed to mohallas the operator selected, with a sent log
//     through the WhatsApp route. It is neither read nor written here.
//     This module is for NEW-PACKAGE announcements only, one draft
//     per package per mohalla, with a sent / not-sent mark per copy.
//   - It never sends anything by itself, and it never enrols anyone.
//     Marking a copy sent only records that the operator sent that
//     copy; it changes no customer's package, bill, or payment.
//   - It never alters a customer list. Preparing a draft touches no
//     customer record at all — a draft names a package and a mohalla,
//     not a customer.
//   - It is not proof that the details are right. The draft shows the
//     stored package, rate, and description exactly as recorded; the
//     module verifies format and ordering, not truth.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record and
//     the module never reads storage, the clock, or the network, and
//     never touches another record.
//   - A draft with no id, no package name, no usable monthly rate, no
//     description, or no mohalla is refused outright. Unknown fields
//     are dropped, so a draft can never grow a customer, package
//     assignment, bill, payment, enrolment, or sending field.
//   - One draft per package per mohalla (case-insensitive): a second
//     draft for the same package and mohalla with a different id is
//     refused outright. To change a draft the operator removes the
//     old one and records a new one.
//   - A duplicate id is never rewritten: an identical re-save leaves
//     the list unchanged, and a re-save with different figures also
//     leaves the list unchanged.
//   - A draft for one mohalla never appears as sent to another: the
//     sent mark lives on that mohalla's copy record only, so marking
//     one copy sent leaves every other copy untouched.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}


// Slot4 re-audit 2026-12-21: placeholder spellings (N/A, unknown,
// not-set, tatweel/punctuation variants) and zero ids are not real
// records; fullwidth text folds to ASCII for checks; canonical id
// keys compare 09/9 spellings without ever rewriting a stored id.
function foldFullwidth(value) {
  return String(value).replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
}
function placeholderKey(value) {
  return foldFullwidth(String(value)).toLowerCase().replace(/\u0640/g, '').replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
}
function isPlaceholder(value) {
  const key = placeholderKey(value);
  return key === '' || ['na', 'unknown', 'notset', 'none', 'null', 'tbd', 'نامعلوم'].includes(key);
}
function isZeroId(value) {
  return /^0+$/.test(foldDigits(String(value)).trim());
}
function canonicalIdKey(value) {
  return foldDigits(foldFullwidth(String(value))).toLowerCase().replace(/\u0640/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}
function flexibleDate(value) {
  const raw = foldDigits(foldFullwidth(String(value))).trim();
  let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(raw);
  let year; let month; let day;
  if (m) { [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]; }
  else if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(raw))) {
    [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else return '';
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

function foldDigits(value) {
  return value
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function isStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

// Zero-width and bidi controls can forge a sent line in the draft
// text or split a mohalla name so the one-per-mohalla rule misses a
// duplicate; they never belong in a stored draft. Newlines collapse
// too, so one field can never forge another line of the draft.
const FORGE_CHARS = /[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

function cleanText(value) {
  return typeof value === 'string'
    ? value.replace(FORGE_CHARS, '').replace(/\s+/g, ' ').trim()
    : '';
}

function cleanKey(value) {
  return foldDigits(cleanText(value)).replace(/[\u200c\u200d\u0640]/g, '').toLowerCase()
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

// A numeric id from an imported record is a real id; a boolean,
// array, or object id is not.
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return cleanText(value);
}

// The operator's sent mark may be stored as a word; a bare 1 is not
// a mark the operator made.
function sentFlag(value) {
  if (value === true) return true;
  const word = cleanText(value).toLowerCase().replace(/[.!؟۔]+$/, '');
  return word === 'true' || word === 'yes' || word === 'ہاں';
}

function truthyFlag(value) {
  return value === true || value === 1 || sentFlag(value);
}

// An archived, cancelled, or opted-out draft must never come back
// as a live draft just because those fields are unknown here.
function retiredDraft(draft) {
  if (truthyFlag(draft.archived) || truthyFlag(draft.optedOut)
    || truthyFlag(draft.optOut) || truthyFlag(draft.opt_out)) return true;
  const status = cleanText(draft.status).toLowerCase().replace(/[^a-z]+/g, '');
  return status === 'archived' || status === 'cancelled' || status === 'canceled';
}

// The stored sent date is always plain ASCII digits, however the
// operator typed it.
function canonicalDate(value) {
  return flexibleDate(cleanText(value));
}

// A monthly rate is a plain decimal figure the operator typed:
// Urdu digits and grouped thousands are read, but hex, exponent,
// boolean, and absurd figures are not rates.
const MAX_MONTHLY_RATE = 10000000;

function usableRate(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > MAX_MONTHLY_RATE) return null;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents) || Math.abs(value * 100 - cents) > 1e-9) return null;
    return cents / 100;
  }
  if (typeof value === 'string') {
    const folded = foldDigits(foldFullwidth(value.trim())).replace(/\u066b/g, '.').replace(/\u066c/g, ',');
    const plain = /^\d+(\.\d{1,2})?$/.test(folded);
    const grouped = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(folded);
    const lakh = /^\d{1,2}(,\d{2})+,\d{3}(\.\d{1,2})?$/.test(folded);
    if (!plain && !grouped && !lakh) return null;
    const parsed = Number(folded.replace(/,/g, ''));
    if (!Number.isFinite(parsed) || parsed > MAX_MONTHLY_RATE) return null;
    return parsed;
  }
  return null;
}

function sameRecord(a, b) {
  return a.id === b.id
    && a.packageName === b.packageName
    && a.monthlyRate === b.monthlyRate
    && a.description === b.description
    && a.mohalla === b.mohalla
    && a.sent === b.sent
    && a.sentDate === b.sentDate;
}

export function normalizeAnnouncementDraft(draft) {
  try { return normalizeAnnouncementDraftInner(draft); } catch { return null; }
}
function normalizeAnnouncementDraftInner(draft) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  if (retiredDraft(draft)) return null;
  const id = idText(draft.id);
  const packageName = cleanText(draft.packageName);
  const description = cleanText(draft.description);
  const mohalla = cleanText(draft.mohalla);
  if (!id || isZeroId(id) || isPlaceholder(id) || isPlaceholder(packageName)
    || isPlaceholder(mohalla) || !packageName || !description || !mohalla) return null;
  const monthlyRate = usableRate(draft.monthlyRate);
  if (monthlyRate === null) return null;
  const sent = sentFlag(draft.sent);
  // A sent date belongs only to a sent copy: an unsent copy carrying
  // a date would look sent in the export, and a corrupted date drops
  // the date, never the whole draft.
  const sentDate = sent ? canonicalDate(draft.sentDate) : '';
  return { id, packageName, monthlyRate, description, mohalla, sent, sentDate };
}

export function normalizeAnnouncementDraftList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenPairs = new Set();
  for (const item of list) {
    const record = normalizeAnnouncementDraft(item);
    if (!record) continue;
    if (seenIds.has(canonicalIdKey(record.id))) continue;
    const pair = `${cleanKey(record.packageName)}\n${cleanKey(record.mohalla)}`;
    if (seenPairs.has(pair)) continue;
    seenIds.add(canonicalIdKey(record.id));
    seenPairs.add(pair);
    out.push(record);
  }
  return out;
}

export function findAnnouncementDraft(list, id) {
  const clean = canonicalIdKey(idText(id));
  if (!clean) return null;
  for (const record of normalizeAnnouncementDraftList(list)) {
    if (canonicalIdKey(record.id) === clean) return record;
  }
  return null;
}

export function upsertAnnouncementDraft(list, draft) {
  const clean = normalizeAnnouncementDraftList(list);
  const record = normalizeAnnouncementDraft(draft);
  if (!record) return clean;
  const existing = clean.find((item) => canonicalIdKey(item.id) === canonicalIdKey(record.id));
  if (existing) return sameRecord(existing, record) ? clean : clean;
  const pairTaken = clean.some((item) =>
    cleanKey(item.packageName) === cleanKey(record.packageName)
    && cleanKey(item.mohalla) === cleanKey(record.mohalla));
  if (pairTaken) return clean;
  return [...clean, record];
}

export function buildAnnouncementCopy(draft, mohalla, id) {
  const source = normalizeAnnouncementDraft(draft);
  if (!source) return null;
  return normalizeAnnouncementDraft({
    id,
    packageName: source.packageName,
    monthlyRate: source.monthlyRate,
    description: source.description,
    mohalla,
    sent: false,
    sentDate: '',
  });
}

export function copyAnnouncementDraft(list, id, mohalla, newId) {
  const clean = normalizeAnnouncementDraftList(list);
  const source = findAnnouncementDraft(clean, id);
  if (!source) return clean;
  const copy = buildAnnouncementCopy(source, mohalla, newId);
  if (!copy) return clean;
  return upsertAnnouncementDraft(clean, copy);
}

export function removeAnnouncementDraft(list, id) {
  const clean = canonicalIdKey(idText(id));
  if (!clean) return normalizeAnnouncementDraftList(list);
  return normalizeAnnouncementDraftList(list).filter((item) => canonicalIdKey(item.id) !== clean);
}

export function markAnnouncementSent(list, id, sentDate) {
  const clean = normalizeAnnouncementDraftList(list);
  const target = canonicalIdKey(idText(id));
  if (!target) return clean;
  let date = '';
  if (sentDate !== undefined && sentDate !== null && cleanText(sentDate) !== '') {
    date = canonicalDate(sentDate);
    if (!date) return clean;
  }
  return clean.map((item) => (canonicalIdKey(item.id) === target
    ? { ...item, sent: true, sentDate: date }
    : item));
}

export function markAnnouncementUnsent(list, id) {
  const clean = normalizeAnnouncementDraftList(list);
  const target = canonicalIdKey(idText(id));
  if (!target) return clean;
  return clean.map((item) => (canonicalIdKey(item.id) === target
    ? { ...item, sent: false, sentDate: '' }
    : item));
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Draft views order names the way the operator reads them, not by
// capital-letter code points: 'mohalla a' belongs before 'Mohalla B'.
function compareName(a, b) {
  return compareText(a.toLowerCase(), b.toLowerCase()) || compareText(a, b);
}

export function announcementDraftsForMohalla(list, mohalla) {
  const key = cleanKey(mohalla);
  if (!key) return [];
  return normalizeAnnouncementDraftList(list)
    .filter((item) => cleanKey(item.mohalla) === key)
    .sort((a, b) => compareName(a.packageName, b.packageName) || compareName(a.id, b.id));
}

export function announcementDraftsForPackage(list, packageName) {
  const key = cleanKey(packageName);
  if (!key) return [];
  return normalizeAnnouncementDraftList(list)
    .filter((item) => cleanKey(item.packageName) === key)
    .sort((a, b) => compareName(a.mohalla, b.mohalla) || compareName(a.id, b.id));
}

export function announcementDraftMohallas(list) {
  const seen = new Map();
  for (const item of normalizeAnnouncementDraftList(list)) {
    const key = cleanKey(item.mohalla);
    if (!seen.has(key)) seen.set(key, item.mohalla);
  }
  return [...seen.values()].sort(compareText);
}

export function announcementDraftPackages(list) {
  const seen = new Map();
  for (const item of normalizeAnnouncementDraftList(list)) {
    const key = cleanKey(item.packageName);
    if (!seen.has(key)) seen.set(key, item.packageName);
  }
  return [...seen.values()].sort(compareText);
}

export function announcementDraftSentList(list) {
  return normalizeAnnouncementDraftList(list)
    .filter((item) => item.sent)
    .sort((a, b) => compareName(a.mohalla, b.mohalla) || compareName(a.packageName, b.packageName));
}

export function announcementDraftUnsentList(list) {
  return normalizeAnnouncementDraftList(list)
    .filter((item) => !item.sent)
    .sort((a, b) => compareName(a.mohalla, b.mohalla) || compareName(a.packageName, b.packageName));
}

export function announcementDraftText(draft) {
  const record = normalizeAnnouncementDraft(draft);
  if (!record) return '';
  return `New package in ${record.mohalla}: ${record.packageName} — Rs ${record.monthlyRate}/month. ${record.description}`;
}

export function announcementDraftSummaryText(list) {
  const clean = normalizeAnnouncementDraftList(list);
  const sent = clean.filter((item) => item.sent).length;
  const mohallas = announcementDraftMohallas(clean).length;
  return `${clean.length} announcement drafts · ${mohallas} mohallas · ${sent} sent`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function announcementDraftHtml(draft) {
  const record = normalizeAnnouncementDraft(draft);
  if (!record) return '';
  const sentLabel = record.sent
    ? `Sent${record.sentDate ? ` on ${escapeHtml(record.sentDate)}` : ''}`
    : 'Not sent';
  return `<div><strong>${escapeHtml(record.packageName)}</strong> — ${escapeHtml(record.mohalla)} — Rs ${record.monthlyRate}/month — ${escapeHtml(sentLabel)}<br>${escapeHtml(announcementDraftText(record))}</div>`;
}

export function announcementDraftAllHtml(list) {
  const clean = normalizeAnnouncementDraftList(list);
  if (clean.length === 0) return '<p>No announcement drafts recorded yet.</p>';
  const sorted = [...clean].sort((a, b) =>
    compareName(a.mohalla, b.mohalla) || compareName(a.packageName, b.packageName));
  return sorted.map((item) => announcementDraftHtml(item)).join('');
}

export function announcementDraftMohallaHtml(list, mohalla) {
  const rows = announcementDraftsForMohalla(list, mohalla);
  if (rows.length === 0) return '<p>No announcement drafts for this mohalla.</p>';
  return rows.map((item) => announcementDraftHtml(item)).join('');
}

function csvCell(value) {
  const text = String(value);
  // A cell starting with a formula character is defused so a
  // spreadsheet can never run it, and a carriage return can never
  // forge another export row.
  const safe = /^[=+\-@|%\t\r]/.test(text.trimStart()) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function announcementDraftCsv(list) {
  const rows = normalizeAnnouncementDraftList(list);
  const lines = ['id,packageName,monthlyRate,description,mohalla,sent,sentDate'];
  for (const item of rows) {
    lines.push([
      csvCell(item.id),
      csvCell(item.packageName),
      csvCell(item.monthlyRate),
      csvCell(item.description),
      csvCell(item.mohalla),
      csvCell(item.sent ? 'yes' : 'no'),
      csvCell(item.sentDate),
    ].join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function announcementDraftFilename() {
  return 'announcement-drafts.csv';
}
