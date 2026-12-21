// Plan 400 — Transaction daily entry summary on the entry screen:
// during a busy day the operator has no running sense of how much
// has been taken today, so the day's total is only discovered at
// settlement time. One live daily summary on the transaction entry
// screen — today's transaction count and total amount on this
// device, updated after each save. It summarises only: it settles
// nothing and never changes any bill, payment, digest, or
// settlement record.
//
// What already exists, and what this plan does NOT rebuild: the
// owner digest (the daily and weekly collection digest for the
// owner) and the collector settlement statement both already exist
// and are left alone; the offline queue view already lists today's
// recorded transactions, but it is a list, not a count and total.
// This module adds only the summary, derived from the transaction
// rows the app already projects — no store of its own, because the
// payments already recorded on this device ARE the day's takings.
// "Today" is the payment date, the same day the Transactions list
// groups by; a voided row is history, not a taking, so it counts
// for neither the count nor the total. A reversal (a negative
// payment) is a recorded transaction today, so it counts and nets
// into the total.

const STRICT_SUMMARY_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Urdu/Arabic digits fold to ASCII so a date or amount typed on an
// Urdu keyboard reads the same as the ASCII one.
function foldSummaryDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function canonicalSummaryDate(value) {
  if (typeof value !== 'string') return value;
  // Stored shapes: dot/slash separators and a datetime stamp read
  // as the same calendar date. isStrictSummaryDate stays strict;
  // only the summary reader canonicalizes, nothing is rewritten.
  const text = foldSummaryDigits(value).trim();
  const match = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})(?:[T ][0-2]\d:[0-5]\d(?::[0-5]\d)?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : text;
}

function safeSummaryField(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}

// A strict amount: a finite number, or a numeric string (Urdu
// digits and thousands separators folded). Blank, placeholder,
// boolean, and damaged values are missing, never a fake zero or
// a fake one.
function strictSummaryAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Currency-marked, plus-signed, unicode-minus, and '/-' stored
  // spellings read as the figure they carry.
  const raw = foldSummaryDigits(value).trim().replace(/\u2212/g, '-');
  const text = raw.replace(/[,\u066c\s]/g, '');
  if (!text || /^(n\/a|na|notset|none|null|unknown|-+)$/i.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

// Every voided spelling counts as voided; the 'false' spelling
// and a measured 0 stay live, exactly like boolean false.
function isVoidedSummaryRow(row) {
  // Gone is gone in either field: voided/deleted/trashed/archived,
  // or a status/state word saying so, in any stored spelling.
  const gone = (value, words) => {
    if (value === true || value === 1) return true;
    if (typeof value !== 'string') return false;
    const folded = value.replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
      .trim().toLowerCase().replace(/[.\u06d4,;:!]+$/, '');
    return words.includes(folded);
  };
  const yesWords = ['true', 'yes', '1'];
  return gone(safeSummaryField(row, 'voided'), [...yesWords, 'voided']);
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * Whether the value is a strict YYYY-MM-DD calendar date (month
 * 01-12, a real day for that month, leap-aware). A blank, a typo, a
 * month outside 01-12, or a day that month never has — 30 February,
 * 31 April, 29 February in a common year — is never a summary date.
 */
export function isStrictSummaryDate(value) {
  if (typeof value !== 'string') return false;
  const match = STRICT_SUMMARY_DATE.exec(typeof value === 'string' ? foldSummaryDigits(value) : value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day >= 1 && day <= daysInMonth;
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing amount must never
// be printed as PKR 0.
export function formatSummaryAmount(value) {
  const amount = strictSummaryAmount(value);
  if (amount === null) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

/**
 * Today's transaction count and total amount from the transaction
 * rows the app already projects. Only rows dated todayKey count,
 * and only when todayKey is a strict date; a voided row counts for
 * neither the count nor the total. Only finite amounts count toward
 * the total, so a missing amount never counts as zero — the row
 * still counts as a recorded transaction. Pure: the caller supplies
 * the rows and the day, and the module never reads storage, the
 * clock, or the network, and never mutates an input.
 */
export function dailyEntrySummary(rows, todayKey) {
  const canonicalToday = canonicalSummaryDate(todayKey);
  const date = isStrictSummaryDate(canonicalToday) ? canonicalToday : '';
  if (!date || !Array.isArray(rows)) return { date, count: 0, total: 0 };
  let count = 0;
  let total = 0;
  const seenIds = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const rowDate = canonicalSummaryDate(safeSummaryField(row, 'date'));
    if (!isStrictSummaryDate(rowDate) || rowDate !== date) continue;
    if (isVoidedSummaryRow(row)) continue;
    // The same recorded payment read twice is one taking; a
    // numeric id and its string spelling are the same payment.
    // Rows carrying no id each count on their own.
    const rawId = safeSummaryField(row, 'paymentId') ?? safeSummaryField(row, 'id');
    const idKey = typeof rawId === 'number' && Number.isFinite(rawId)
      ? String(rawId)
      : (typeof rawId === 'string' && rawId.trim() ? rawId.trim() : '');
    if (idKey) {
      if (seenIds.has(idKey)) continue;
      seenIds.add(idKey);
    }
    count += 1;
    // Money fields are read separately: a placeholder or a damaged
    // getter in one never hides the figure recorded in the next.
    let amount = null;
    for (const key of ['amount']) {
      amount = strictSummaryAmount(safeSummaryField(row, key));
      if (amount !== null) break;
    }
    if (amount !== null) total += amount;
  }
  return { date, count, total };
}

/**
 * "Today: 3 payments · PKR 9,000" for the entry-screen line, or
 * "Today: no payments yet" for an empty day — said plainly, never
 * hidden behind a blank. Plain English, like the other live lines
 * on that screen.
 */
export function dailyEntrySummaryText(summary) {
  const rawCount = strictSummaryAmount(safeSummaryField(summary, 'count'));
  const count = rawCount === null ? 0 : Math.floor(rawCount);
  if (count <= 0) return 'Today: no payments yet';
  const word = count === 1 ? 'payment' : 'payments';
  // A missing or damaged total is said plainly, never printed as
  // a measured PKR 0 the day never took.
  return `Today: ${count} ${word} · ${formatSummaryAmount(safeSummaryField(summary, 'total'))}`;
}
