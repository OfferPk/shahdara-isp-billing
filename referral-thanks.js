// Plan 170 (Plan 101-202) — Referral Thank-You Draft.
//
// A customer who brings a new customer hears nothing for it, so the
// goodwill that brought the new connection fades and is rarely
// repeated. This module prepares ONE thank-you draft per referring
// customer per new customer: linked by the referring customer's id
// and the new customer's id only, with a short personal thank-you in
// the referrer's preferred draft language. The operator reviews and
// sends it by hand after the new connection is confirmed.
//
// What this module is NOT, stated plainly:
//   - It is not the referral record itself. Plan 28's referral
//     tracking stores who referred whom; this module only prepares
//     a thank-you draft where such a link is already stored, and it
//     neither reads nor writes that record. The caller supplies the
//     stored links, and a draft naming a pair with no stored link is
//     refused outright.
//   - It is not the SISP-40 hamsaya referral credit engine, and it
//     neither reads nor writes it. A thank-you draft states no
//     offer, discount, or credit, and grants no benefit by itself:
//     the draft carries no offer, discount, or credit field at all,
//     and unknown fields are dropped.
//   - It never changes any bill, payment, package, or referral
//     record. Preparing, marking, or removing a draft touches no
//     other record type.
//   - It never sends anything by itself. Marking a draft sent only
//     records that the operator sent it by hand; the sending itself
//     happened outside this module.
//   - It is not proof that the thanks are deserved or the wording
//     right. The draft shows exactly what the operator recorded;
//     the module verifies format and ordering, not truth.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record
//     and every stored referral link, and the module never reads
//     storage, the clock, or the network, and never touches
//     another record.
//   - A draft with no id, no referring customer, no new customer,
//     or no thank-you message is refused outright. Unknown fields
//     are dropped, so a draft can never grow an offer, discount,
//     credit, bill, payment, package, status, or sending field.
//   - A draft can only be prepared where a referral link is already
//     stored for exactly that referrer and new customer. The link
//     itself is only matched, never created, changed, or removed.
//   - One draft per referrer and new customer (case-insensitive):
//     a second draft for the same pair with a different id is
//     refused outright. To change a draft the operator removes the
//     old one and records a new one.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures also leaves the list unchanged.
//   - The sent mark lives on that draft only, so marking one
//     draft sent never marks another draft sent.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xff10) return String(code - 0xff10);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}
const PLACEHOLDERS = new Set(['not set', 'todo', 'tbd', 'n/a', 'na', 'unknown',
  'none', 'null', 'undefined', 'placeholder', '-', '--']);
function isPlaceholder(value) {
  const bare = value.toLowerCase()
    .replace(/^[\s()[\]{}<>"'.,;:!?]+|[\s()[\]{}<>"'.,;:!?]+$/g, '');
  return PLACEHOLDERS.has(bare) || /^[-._]+$/.test(value);
}
// First alias that actually carries text wins: a junk '' in the
// primary field must not hide a valid value in the legacy alias.
function pickText(...values) {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned && !isPlaceholder(cleaned)) return cleaned;
  }
  return '';
}

function isStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u0640\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .trim();
}

function cleanKey(value) {
  return cleanText(value).toLowerCase();
}
// Matching key only (stored spelling untouched): 'T-01' is 't 01',
// 'CUST-01' is 'cust 01'.
function canonKey(value) {
  return foldDigits(cleanText(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/([a-z])0+(?=\d)/g, '$1');
}
function flagKey(value) {
  return cleanKey(value)
    .replace(/^[\s()[\]{}<>"'.,;:!?]+|[\s()[\]{}<>"'.,;:!?]+$/g, '');
}
function foldDateSep(value) {
  return foldDigits(cleanText(value))
    .replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3');
}

function normalizeLanguage(value) {
  const key = flagKey(value).replace(/[\s_]+/g, '-').replace(/[()]/g, '');
  return ['urdu', 'ur', 'ur-pk', 'urdu-script', 'urdu-nastaliq', 'nastaliq', '\u0627\u0631\u062f\u0648'].includes(key)
    ? 'urdu' : 'roman';
}

function foldSent(value) {
  if (value === true || value === 1) return true;
  const key = flagKey(value).replace(/[\s_-]+/g, ' ');
  return ['true', 'yes', 'sent', '1', 'done', 'bhej diya', 'bheja',
    '\u06c1\u0627\u06ba', '\u0628\u06be\u06cc\u062c \u062f\u06cc\u0627'].includes(key);
}

function sameRecord(a, b) {
  return a.id === b.id
    && a.referrerId === b.referrerId
    && a.newCustomerId === b.newCustomerId
    && a.message === b.message
    && a.language === b.language
    && a.sent === b.sent
    && a.sentDate === b.sentDate;
}

export function normalizeReferralThanks(draft) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  let id; let referrerId; let newCustomerId; let message;
  let language; let sent; let rawSentDate;
  try {
    id = pickText(draft.id);
    referrerId = pickText(draft.referrerId, draft.referrer);
    newCustomerId = pickText(draft.newCustomerId, draft.newCustomer);
    message = pickText(draft.message, draft.thankYou);
    language = normalizeLanguage(draft.language);
    sent = foldSent(draft.sent);
    rawSentDate = draft.sentDate;
  } catch { return null; }
  if (!id || !referrerId || !newCustomerId) return null;
  if (canonKey(referrerId) === canonKey(newCustomerId)) return null;
  if (!message) return null;
  let sentDate = '';
  if (rawSentDate !== undefined && rawSentDate !== null && rawSentDate !== '') {
    const foldedDate = typeof rawSentDate === 'string' ? foldDateSep(rawSentDate) : rawSentDate;
    if (!isStrictDate(foldedDate)) return null;
    // An unsent draft carries no sent date; the pair stays consistent.
    sentDate = sent ? foldedDate : '';
  }
  return { id, referrerId, newCustomerId, message, language, sent, sentDate };
}

export function normalizeReferralThanksList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenPairs = new Set();
  for (const item of list) {
    const record = normalizeReferralThanks(item);
    if (!record) continue;
    if (seenIds.has(canonKey(record.id))) continue;
    const pair = `${canonKey(record.referrerId)}\n${canonKey(record.newCustomerId)}`;
    if (seenPairs.has(pair)) continue;
    seenIds.add(canonKey(record.id));
    seenPairs.add(pair);
    out.push(record);
  }
  return out;
}

export function findReferralThanks(list, id) {
  const clean = canonKey(id);
  if (!clean) return null;
  for (const record of normalizeReferralThanksList(list)) {
    if (canonKey(record.id) === clean) return record;
  }
  return null;
}

// A stored referral link names a referrer and a referred customer
// under the field names Plan 28 uses (with its accepted aliases).
// The link is only matched here, never created or changed.
export function hasStoredReferralLink(links, referrerId, newCustomerId) {
  const referrer = canonKey(referrerId);
  const referred = canonKey(newCustomerId);
  if (!referrer || !referred) return false;
  if (!Array.isArray(links)) return false;
  if (referrer === referred) return false;
  return links.some((link) => {
    if (!link || typeof link !== 'object' || Array.isArray(link)) return false;
    try {
      // A cancelled/archived/deleted referral link earns no draft,
      // however the dead flag is spelled ('yes'/'true'/1 included).
      const status = flagKey(link.status);
      if (['cancelled', 'canceled', 'archived', 'void', 'voided', 'inactive', 'rejected', 'deleted'].includes(status)) return false;
      const deadFlag = (v) => v === true || v === 1
        || ['true', 'yes', '1'].includes(flagKey(v));
      if (deadFlag(link.archived) || deadFlag(link.cancelled)
        || deadFlag(link.canceled) || deadFlag(link.deleted)) return false;
      const linkReferrer = canonKey(pickText(
        link.referrerCustomerId, link.referrerId, link.referredByCustomerId));
      const linkReferred = canonKey(pickText(
        link.referredCustomerId, link.referredId, link.customerId));
      return linkReferrer === referrer && linkReferred === referred;
    } catch { return false; }
  });
}

export function upsertReferralThanks(list, draft, referralLinks) {
  const clean = normalizeReferralThanksList(list);
  const record = normalizeReferralThanks(draft);
  if (!record) return clean;
  if (!hasStoredReferralLink(referralLinks, record.referrerId, record.newCustomerId)) return clean;
  const existing = clean.find((item) => canonKey(item.id) === canonKey(record.id));
  if (existing) return sameRecord(existing, record) ? clean : clean;
  const pairTaken = clean.some((item) =>
    canonKey(item.referrerId) === canonKey(record.referrerId)
    && canonKey(item.newCustomerId) === canonKey(record.newCustomerId));
  if (pairTaken) return clean;
  return [...clean, record];
}

// When nothing changes and the caller's list was already clean,
// hand the same array back: identity is the not-found signal.
function unchanged(list, normalized) {
  try {
    return Array.isArray(list)
      && JSON.stringify(list) === JSON.stringify(normalized) ? list : normalized;
  } catch { return normalized; }
}

export function removeReferralThanks(list, id) {
  const clean = canonKey(id);
  const normalized = normalizeReferralThanksList(list);
  if (!clean) return unchanged(list, normalized);
  if (!normalized.some((item) => canonKey(item.id) === clean)) return unchanged(list, normalized);
  return normalized.filter((item) => canonKey(item.id) !== clean);
}

export function markReferralThanksSent(list, id, sentDate) {
  const clean = normalizeReferralThanksList(list);
  const target = canonKey(id);
  if (!target) return clean;
  let date = '';
  if (sentDate !== undefined && sentDate !== null && sentDate !== '') {
    const foldedDate = typeof sentDate === 'string' ? foldDateSep(sentDate) : sentDate;
    if (!isStrictDate(foldedDate)) return clean;
    date = foldedDate;
  }
  if (!clean.some((item) => canonKey(item.id) === target)) return unchanged(list, clean);
  return clean.map((item) => {
    if (canonKey(item.id) !== target) return item;
    // Re-marking sent without a date keeps the recorded date, and a
    // supplied earlier date never rewrites a later recorded one.
    const nextDate = date && (!item.sentDate || date >= item.sentDate) ? date : item.sentDate;
    return { ...item, sent: true, sentDate: nextDate };
  });
}

export function markReferralThanksUnsent(list, id) {
  const clean = normalizeReferralThanksList(list);
  const target = canonKey(id);
  if (!target || !clean.some((item) => canonKey(item.id) === target)) return unchanged(list, clean);
  return clean.map((item) => (canonKey(item.id) === target
    ? { ...item, sent: false, sentDate: '' }
    : item));
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function referralThanksForReferrer(list, referrerId) {
  const key = canonKey(referrerId);
  if (!key) return [];
  return normalizeReferralThanksList(list)
    .filter((item) => canonKey(item.referrerId) === key)
    .sort((a, b) => compareText(a.newCustomerId, b.newCustomerId) || compareText(a.id, b.id));
}

export function referralThanksForNewCustomer(list, newCustomerId) {
  const key = canonKey(newCustomerId);
  if (!key) return [];
  return normalizeReferralThanksList(list)
    .filter((item) => canonKey(item.newCustomerId) === key)
    .sort((a, b) => compareText(a.referrerId, b.referrerId) || compareText(a.id, b.id));
}

export function referralThanksReferrers(list) {
  const seen = new Map();
  for (const item of normalizeReferralThanksList(list)) {
    const key = canonKey(item.referrerId);
    if (!seen.has(key)) seen.set(key, item.referrerId);
  }
  return [...seen.values()].sort(compareText);
}

export function referralThanksSentList(list) {
  return normalizeReferralThanksList(list)
    .filter((item) => item.sent)
    .sort((a, b) => compareText(a.referrerId, b.referrerId) || compareText(a.newCustomerId, b.newCustomerId));
}

export function referralThanksUnsentList(list) {
  return normalizeReferralThanksList(list)
    .filter((item) => !item.sent)
    .sort((a, b) => compareText(a.referrerId, b.referrerId) || compareText(a.newCustomerId, b.newCustomerId));
}

export function referralThanksText(draft) {
  const record = normalizeReferralThanks(draft);
  if (!record) return '';
  return record.message;
}

export function referralThanksSummaryText(list) {
  const clean = normalizeReferralThanksList(list);
  const sent = clean.filter((item) => item.sent).length;
  const referrers = referralThanksReferrers(clean).length;
  return `${clean.length} referral thank-you drafts · ${referrers} referrers · ${sent} sent`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function referralThanksHtml(draft) {
  const record = normalizeReferralThanks(draft);
  if (!record) return '';
  const sentLabel = record.sent
    ? `Sent${record.sentDate ? ` on ${escapeHtml(record.sentDate)}` : ''}`
    : 'Not sent';
  const languageLabel = record.language === 'urdu' ? 'Urdu script' : 'Roman Urdu';
  return `<div><strong>${escapeHtml(record.referrerId)}</strong> thanked for referring ${escapeHtml(record.newCustomerId)} — ${escapeHtml(languageLabel)} — ${escapeHtml(sentLabel)}<br>${escapeHtml(record.message)}</div>`;
}

export function referralThanksAllHtml(list) {
  const clean = normalizeReferralThanksList(list);
  if (clean.length === 0) return '<p>No referral thank-you drafts recorded yet.</p>';
  const sorted = [...clean].sort((a, b) =>
    compareText(a.referrerId, b.referrerId) || compareText(a.newCustomerId, b.newCustomerId));
  return sorted.map((item) => referralThanksHtml(item)).join('');
}

function csvCell(value) {
  let text = cleanText(String(value));
  const guarded = /^[=+\-@|%\t\r]/.test(text.trimStart());
  if (guarded) text = `'${text}`;
  return guarded || /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function referralThanksCsv(list) {
  const rows = normalizeReferralThanksList(list);
  const lines = ['id,referrerId,newCustomerId,message,language,sent,sentDate'];
  for (const item of rows) {
    lines.push([
      csvCell(item.id),
      csvCell(item.referrerId),
      csvCell(item.newCustomerId),
      csvCell(item.message),
      csvCell(item.language),
      csvCell(item.sent ? 'yes' : 'no'),
      csvCell(item.sentDate),
    ].join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function referralThanksFilename() {
  return 'referral-thank-you-drafts.csv';
}
