// Plan 226 (Plan 203-350) — Overdue account watchlist.
//
// Overdue accounts are already chased through the escalation ladder
// (Plan 12) and the at-risk signals list (Plan 56), but neither one
// is a single operator-curated list of the accounts currently being
// watched, with a review date for each. The dashboard health
// "watchlist" category is also not this: it is a computed standing
// bucket, not a list the operator chooses. This module adds only the
// missing curated piece.
//
// One watchlist entry per overdue account: the customer, the amount
// overdue, the reason for watching, the review date, and the owner
// (the operator watching it). Entries are added and removed by the
// operator only — nothing here ever adds an account by itself, and
// the list never suspends or disconnects anyone by itself. Adding or
// removing an entry never changes any bill, payment, or customer
// status by itself.
//
// The fences, stated plainly:
//   - The Plan 12 escalation ladder, the Plan 56 at-risk signals
//     list, the dashboard health watchlist category, and any billing,
//     payment, or customer module are neither read nor rewritten
//     here. Customers, amounts, reasons, dates, and owners arrive as
//     caller-supplied values only.
//   - One active entry per customer: a second active entry for the
//     same customer is refused, never used to overwrite the first.
//     A customer removed from the watchlist may be watched again
//     later with a fresh entry, because removal moves the old entry
//     to dated history instead of erasing it.
//   - Removing an entry keeps it in a dated history: the entry stays
//     in the list with its removed date, and only the active view
//     hides it. History is never rewritten or deleted by this module
//     except through the remove function itself.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function foldDigits(s) {
  return String(s).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
}
function text(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return foldDigits(String(value));
  return foldDigits(text(value));
}
const PLACEHOLDERS = new Set(['', '—', '-', '–', '--', '?', '...', 'n/a', 'na', 'null', 'undefined', 'unknown', 'none', 'no name', 'tbd', 'to be decided', 'not decided', 'نامعلوم']);
function isPlaceholder(value) { return PLACEHOLDERS.has(text(value).toLowerCase().replace(/[\u0640\u00ad]/g, '').replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim()); }
function isGone(value) {
  if (!value || typeof value !== 'object') return false;
  const flag = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', '1', 'on', 'y', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(text(v).toLowerCase().replace(/[\u0640\u00ad]/g, '').replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim()));
  if (flag(value.deleted) || flag(value.cancelled) || flag(value.canceled) || flag(value.archived) || flag(value.optOut) || flag(value.optedOut) || flag(value.isDeleted) || flag(value.voided) || flag(value.reversed)) return true;
  const status = text(value.status || value.state).toLowerCase().replace(/[\u0640\u00ad]/g, '').replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim().replace(/[\s_]+/g, '-');
  return ['deleted', 'cancelled', 'canceled', 'archived', 'opt-out', 'optout', 'inactive', 'void', 'voided', 'reversed', 'refunded', 'settled', 'paid', 'closed', 'removed'].includes(status);
}
function datePart(value) {
  const s = foldDigits(text(value)).replace(/^(\d{4})[/.](\d{2})[/.](\d{2})(?=$|[T ])/, '$1-$2-$3');
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-](\d{2}):?(\d{2}))?)?$/.exec(s);
  if (!m) return '';
  if (m[2] !== undefined && (Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4] || 0) > 59)) return '';
  if (m[6] !== undefined && (Number(m[6]) > 14 || Number(m[7]) > 59 || (Number(m[6]) === 14 && Number(m[7]) !== 0))) return '';
  return validWatchlistDate(m[1]) ? m[1] : '';
}
function searchKey(value) {
  const key = foldDigits(text(value)).toLowerCase().replace(/[\u0640\u00ad]/g, '').replace(/\s+/g, ' ').replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim();
  return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, '') : key;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validWatchlistDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function moneyText(value) {
  return foldDigits(value).replace(/\u00a0/g, ' ').trim().replace(/[\u066c\u060c\uff0c]/g, ',').replace(/[\u066b\uff0e]/g, '.');
}
const GROUPED = '(\\d+|\\d{1,3}(,\\d{3})+|\\d{1,2}(,\\d{2})*,\\d{3}|\\d{1,3}( \\d{3})+|\\d{1,2}( \\d{2})* \\d{3})';

function amountToCents(value) {
  let n = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) return null;
    n = value;
  } else if (typeof value === 'string' && new RegExp('^' + GROUPED + '(\\.\\d{1,2})?$').test(moneyText(value))) n = Number(moneyText(value).replace(/[, ]/g, ''));
  if (n === null) return null;
  const cents = Math.round(n * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

function centsField(value) {
  let n = null;
  if (typeof value === 'number' && Number.isFinite(value)) n = value;
  else if (typeof value === 'string' && new RegExp('^' + GROUPED + '$').test(moneyText(value))) n = Number(moneyText(value).replace(/[, ]/g, ''));
  if (n === null || !Number.isInteger(n) || n <= 0 || !Number.isSafeInteger(n)) return null;
  return n;
}

// A raw entry is usable only when it names its customer, carries a
// positive amount overdue, and carries a strict review date. A missing
// reason or owner renders as a plain fallback, never as an invented
// reason or owner. Unknown fields are dropped, never kept. Amounts
// are integer cents: an *Cents field passes through as-is, a plain
// amount converts rupees once, so a re-read never inflates a
// hundredfold. A removedDate, when present, must itself be a strict
// date, or the whole entry is unusable.
function normalizeOverdueWatchlistEntry(value) {
  try { return normalizeWatchlistEntryInner(value); } catch { return null; }
}
function normalizeWatchlistEntryInner(value) {
  if (!value || typeof value !== 'object' || isGone(value)) return null;
  const id = idText(value.id);
  if (['__proto__', 'constructor', 'prototype'].includes(id.toLowerCase())) return null;
  const customer = text(value.customer);
  const reviewDate = datePart(value.reviewDate);
  if (!id || isPlaceholder(id) || !customer || isPlaceholder(customer) || !reviewDate) return null;
  let amountOverdueCents = null;
  if (value.amountOverdueCents != null && value.amountOverdueCents !== '') {
    amountOverdueCents = centsField(value.amountOverdueCents);
    if (amountOverdueCents === null && value.amountOverdue != null && value.amountOverdue !== '') {
      amountOverdueCents = amountToCents(value.amountOverdue);
    }
  } else {
    amountOverdueCents = amountToCents(value.amountOverdue);
  }
  if (amountOverdueCents === null) return null;
  let removedDate = null;
  if (value.removedDate != null && value.removedDate !== '') {
    removedDate = datePart(value.removedDate);
    if (!removedDate) return null;
  }
  const entry = {
    id,
    customer,
    amountOverdueCents,
    reason: isPlaceholder(value.reason) ? 'No reason noted.' : text(value.reason),
    reviewDate,
    owner: isPlaceholder(value.owner) ? 'No owner noted.' : text(value.owner),
  };
  if (removedDate) entry.removedDate = removedDate;
  return entry;
}

export function normalizeOverdueWatchlistList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const seenActiveCustomers = new Set();
  const out = [];
  let rawLength = 0;
  try { rawLength = value.length; } catch { return []; }
  for (let index = 0; index < rawLength; index += 1) {
    let raw;
    try { raw = value[index]; } catch { continue; }
    const entry = normalizeOverdueWatchlistEntry(raw);
    if (!entry || seen.has(searchKey(entry.id))) continue;
    if (!entry.removedDate) {
      const customerKey = searchKey(entry.customer);
      if (seenActiveCustomers.has(customerKey)) continue;
      seenActiveCustomers.add(customerKey);
    }
    seen.add(searchKey(entry.id));
    out.push(entry);
  }
  return out;
}

export function overdueWatchlistSorted(list) {
  const entries = normalizeOverdueWatchlistList(list);
  entries.sort((a, b) => {
    if (a.reviewDate !== b.reviewDate) return a.reviewDate < b.reviewDate ? -1 : 1;
    const ca = a.customer.toLowerCase();
    const cb = b.customer.toLowerCase();
    if (ca !== cb) return ca < cb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return entries;
}

// The active watchlist: entries not yet removed, sorted by review date.
export function watchlistActive(list) {
  return overdueWatchlistSorted(list).filter((entry) => !entry.removedDate);
}

// The dated history: removed entries, newest removal first.
export function watchlistHistory(list) {
  const removed = normalizeOverdueWatchlistList(list).filter((entry) => entry.removedDate);
  removed.sort((a, b) => {
    if (a.removedDate !== b.removedDate) return a.removedDate < b.removedDate ? 1 : -1;
    const ca = a.customer.toLowerCase();
    const cb = b.customer.toLowerCase();
    if (ca !== cb) return ca < cb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return removed;
}

export function findOverdueWatchlistEntry(list, id) {
  const wanted = searchKey(idText(id));
  if (!wanted) return null;
  return normalizeOverdueWatchlistList(list).find((entry) => searchKey(entry.id) === wanted) || null;
}

// Record a new watch entry. Returns the new list, or null when the
// entry is half-formed, its id is already used, or its customer
// already has an active entry. The input list is never mutated.
export function recordOverdueWatchlistEntry(list, entry) {
  const clean = normalizeOverdueWatchlistList(list);
  const next = normalizeOverdueWatchlistEntry(entry);
  if (!next || next.removedDate) return null;
  if (clean.some((row) => searchKey(row.id) === searchKey(next.id))) return null;
  if (clean.some((row) => !row.removedDate && searchKey(row.customer) === searchKey(next.customer))) return null;
  return [...clean, next];
}

// Remove an entry from the active watchlist, keeping it in dated
// history. Returns the new list, or the unchanged list when the id
// is unknown, already removed, or the removed date is not strict.
// The input list is never mutated.
export function removeOverdueWatchlistEntry(list, id, removedDate) {
  const clean = normalizeOverdueWatchlistList(list);
  const wanted = searchKey(idText(id));
  const date = datePart(removedDate);
  if (!wanted || !date) return clean;
  const target = clean.find((row) => searchKey(row.id) === wanted && !row.removedDate);
  if (!target) return clean;
  return clean.map((row) => (searchKey(row.id) === wanted ? { ...row, removedDate: date } : row));
}

// Active entries whose review date has passed as of the caller-given
// date. A review due today is not overdue; only a review date
// strictly before the as-of date is flagged. String comparison is
// safe here because both dates are strict YYYY-MM-DD.
export function watchlistOverdueReviews(list, asOf) {
  const date = datePart(asOf);
  if (!date) return [];
  return watchlistActive(list).filter((entry) => entry.reviewDate < date);
}

export function watchlistForCustomer(list, query) {
  const tokens = searchKey(query).split(' ').filter(Boolean);
  if (!tokens.length) return watchlistActive(list);
  return watchlistActive(list).filter((entry) => tokens.every((token) => searchKey(entry.customer).includes(token)));
}

export function watchlistForOwner(list, query) {
  const tokens = searchKey(query).split(' ').filter(Boolean);
  if (!tokens.length) return watchlistActive(list);
  return watchlistActive(list).filter((entry) => tokens.every((token) => searchKey(entry.owner).includes(token)));
}

export function watchlistTotalOverdueCents(list) {
  return watchlistActive(list).reduce((sum, entry) => Math.min(Number.MAX_SAFE_INTEGER, sum + entry.amountOverdueCents), 0);
}

function rupees(cents) {
  return `Rs. ${Math.round(cents / 100).toLocaleString('en-US')}`;
}

export function overdueWatchlistEntryText(entry, asOf) {
  const clean = normalizeOverdueWatchlistEntry(entry);
  if (!clean) return '';
  const overdue = asOf && datePart(asOf) && !clean.removedDate && clean.reviewDate < datePart(asOf);
  let line = `${clean.customer} — ${rupees(clean.amountOverdueCents)} overdue — review ${clean.reviewDate} — ${clean.reason} — owner ${clean.owner}.`;
  if (overdue) line += ' REVIEW OVERDUE.';
  if (clean.removedDate) line += ` Removed ${clean.removedDate}.`;
  return line;
}

export function overdueWatchlistSummaryText(list, asOf) {
  const active = watchlistActive(list);
  const overdue = watchlistOverdueReviews(list, asOf);
  const history = watchlistHistory(list);
  return `${active.length} account(s) on the watchlist, ${rupees(watchlistTotalOverdueCents(list))} overdue in total, ${overdue.length} review(s) overdue, ${history.length} removed entr(ies) kept in history.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function overdueWatchlistEntryHtml(entry, asOf) {
  const clean = normalizeOverdueWatchlistEntry(entry);
  if (!clean) return '';
  return `<p>${escapeHtml(overdueWatchlistEntryText(clean, asOf))}</p>`;
}

export function overdueWatchlistAllHtml(list, asOf) {
  const active = watchlistActive(list);
  if (!active.length) return '<p>No accounts on the watchlist.</p>';
  return active.map((entry) => overdueWatchlistEntryHtml(entry, asOf)).join('');
}

function csvCell(value) {
  let s = String(value);
  if (typeof value === 'string' && /^[\s\ufeff\u200b-\u200f\u202a-\u202e\u2060]*[=+\-@\t\r\uff1d\uff0b\uff0d\uff20]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function overdueWatchlistCsv(list) {
  const rows = [['id', 'customer', 'amountOverdueCents', 'reason', 'reviewDate', 'owner', 'removedDate']];
  for (const entry of normalizeOverdueWatchlistList(list)) {
    rows.push([entry.id, entry.customer, entry.amountOverdueCents, entry.reason, entry.reviewDate, entry.owner, entry.removedDate || '']);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function overdueWatchlistFilename() {
  return 'overdue-watchlist.csv';
}
