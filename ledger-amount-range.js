/**
 * Plan 453 — Search ledger by amount range.
 *
 * The owner wants every ledger entry between two amounts — for
 * example all payments between Rs 1,000 and Rs 2,000 — but the
 * whole-ledger list could only be narrowed by one exact amount on a
 * single customer's history, so the range had to be checked entry by
 * entry. This module is the missing piece for the whole ledger: one
 * amount-range search over the recorded payments, minimum and
 * maximum in whole rupees, both inclusive, listing every matching
 * entry with date, customer, and method.
 *
 * The search reads entries only and changes nothing: it never
 * changes any bill, payment, or customer record, and the input list
 * and its entries are never mutated. All money is PKR only (Rs),
 * never converted — the bounds are shown as Rs and the total as PKR,
 * the same currency the ledger itself shows.
 *
 * Bounds are whole rupees, parsed the same way the per-customer
 * exact-amount search parses its amount: an optional Rs/PKR prefix,
 * commas and spaces stripped, digits only. A blank side is open
 * (no lower or no upper bound); a typed range with the small end
 * after the big end is read as the interval between the two values.
 * An amount with paisa is still inside a range that covers it — the
 * range compares numbers, it does not require a whole-rupee amount.
 *
 * Order is date order, oldest first; an entry with no usable date
 * sorts after the dated ones and keeps its place among them. The
 * screen's own sort control still governs display order afterwards,
 * exactly as it does for the other ledger filters.
 *
 * Voided rows stay listed as history (they are ledger entries), so
 * a voided entry in the range appears in the results; the count and
 * total on the range line follow the ledger's own rule that voided
 * rows are history, not collected cash, so a voided entry counts
 * neither towards the count nor towards the total there.
 */

/** Whole rupees, formatted the way the owner types them. */

/** Urdu/Arabic-Indic/fullwidth digits folded to ASCII (Urdu keyboard). */
function foldLedgerDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

/**
 * One recorded amount as a number, or null when damaged: a finite
 * number, or a plain decimal string (commas allowed). Booleans,
 * blank/null, hex/scientific strings and objects are not money —
 * Number() would read them as 0/1/2000 and invent a payment.
 */
function ledgerEntryAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = ledgerAmountText(value);
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}
/** Throwing-getter safe field read: damaged rows never crash a search. */
const ledgerThrow = Symbol('throw');
function ledgerSafe(entry, key) {
  try { return entry?.[key]; } catch { return ledgerThrow; }
}

/** Gone in any stored spelling: voided/deleted/archived flags, status
 * or state ('voided.'/'cancelled'), 'haan'/'1' — never 'false'/'nahi',
 * and a live status ('paid'/'partial') is never gone. */
function ledgerEntryGone(entry) {
  const truthy = (v) => v === true || v === 1 ||
    (typeof v === 'string' && /^(true|yes|haan|1|void|voided|cancelled|canceled|deleted|archived)[.!]?$/i.test(v.trim()));
  for (const k of ['voided', 'isVoided', 'deleted', 'isDeleted', 'archived', 'isArchived']) {
    const fv = ledgerSafe(entry, k);
    if (fv === ledgerThrow || truthy(fv)) return true;
  }
  for (const k of ['deletedAt', 'archivedAt', 'voidedAt']) {
    const v = ledgerSafe(entry, k);
    if (v === ledgerThrow) return true;
    if (typeof v === 'string' && v.trim() !== '') return true;
  }
  for (const k of ['status', 'state']) {
    const v = ledgerSafe(entry, k);
    if (v === ledgerThrow) return true;
    if (typeof v === 'string' && /^(void|voided|cancel|cancelled|canceled|deleted|archived|gone|reversed)[.!]?$/i.test(v.trim())) return true;
  }
  return false;
}

/** Canonical payment id: case/trailing-dot/leading-zero variants are
 * one row; a placeholder id is no id, so those rows are never merged. */
function ledgerEntryKey2(entry) {
  const id = ledgerSafe(entry, 'paymentId') ?? ledgerSafe(entry, 'id');
  if (typeof id === 'number') return Number.isFinite(id) ? String(id) : '';
  if (typeof id !== 'string') return '';
  const text = id.replace(/[\u200b-\u200f\u0640\u00ad]/g, '').trim().toLowerCase().replace(/\.+$/, '');
  if (['', '-', '--', '—', '–', 'n/a', 'na', 'n.a', 'none', 'null', 'unknown', 'not set', 'not-set'].includes(text)) return '';
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text.replace(/\s+/g, ' ');
}

/** Stored amount text cleaned: currency prefix/suffix, Arabic
 * thousands separator, spaces and tatweel/zero-width stripped. */
function ledgerAmountText(value) {
  let text = foldLedgerDigits(value.trim()).replace(/[\u200b-\u200f\u0640\u00ad]/g, '');
  text = text.replace(/\u066c/g, '').replace(/\u066b/g, '.');
  text = text.replace(/^(rs|pkr)[.:]?\s*/i, '').replace(/\s*\/-$/, '');
  return text.replace(/[,\s\u00a0]/g, '');
}


/** Voided/gone in any stored spelling or field, never 'false'. */
function ledgerEntryVoided(entry) {
  return ledgerEntryGone(entry);
}

/** Canonical payment id for duplicate rows, '' when none recorded. */
function ledgerEntryKey(entry) {
  return ledgerEntryKey2(entry);
}

/** Real calendar day check for a YYYY-MM-DD string. */
function ledgerRealDay(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function formatLedgerRupees(rupees) {
  return `Rs ${Math.round(ledgerEntryAmount(rupees) ?? 0).toLocaleString('en-PK')}`;
}

/** The total, formatted the way the ledger's summary bar shows it. */
export function formatLedgerPkrTotal(rupees) {
  return `PKR ${Math.round(ledgerEntryAmount(rupees) ?? 0).toLocaleString('en-PK')}`;
}

/**
 * Parse one bound: a whole-rupee amount, or null when the side is
 * blank or unusable. A number input must be a positive safe integer;
 * a string may carry an Rs/PKR prefix, commas, and spaces. Zero or
 * less is null — a zero bound is the same as no bound, since no
 * recorded payment is Rs 0.
 */
export function normalizeLedgerAmount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) return null;
    return value;
  }
  if (typeof value !== 'string') return null;
  let text = foldLedgerDigits(value.trim()).replace(/[\u200b-\u200f\u0640\u00ad]/g, '').toLowerCase();
  if (text === '') return null;
  text = text.replace(/^(rs|pkr)[.:]?\s*/, '').replace(/\s*\/-$/, '');
  text = text.replace(/[,\s\u00a0]/g, '');
  if (!/^\d+$/.test(text)) return null;
  const rupees = Number(text);
  if (!Number.isSafeInteger(rupees) || rupees <= 0) return null;
  return rupees;
}

/**
 * The typed range as { min, max, active }: each bound a whole-rupee
 * amount or null when blank or unusable. A range typed backwards is
 * read as the interval between the two values. The search is active
 * when at least one side parses.
 */
export function normalizeLedgerAmountRange(min, max) {
  let low = normalizeLedgerAmount(min);
  let high = normalizeLedgerAmount(max);
  if (low !== null && high !== null && low > high) {
    const swap = low;
    low = high;
    high = swap;
  }
  return { min: low, max: high, active: low !== null || high !== null };
}

/** True when at least one bound is a usable whole-rupee amount. */
export function ledgerAmountRangeActive(min, max) {
  return normalizeLedgerAmountRange(min, max).active;
}

/**
 * Does one ledger entry fall inside the range, both ends inclusive?
 * A blank side is open. An entry with no numeric amount never
 * matches. A voided entry still matches — it stays listed as
 * history; only the count and total skip voided rows.
 */
export function ledgerAmountRangeMatches(entry, min, max) {
  const range = normalizeLedgerAmountRange(min, max);
  if (!range.active) return true;
  const amount = ledgerEntryAmount(ledgerSafe(entry, 'amount'));
  if (amount === null) return false;
  if (range.min !== null && amount < range.min) return false;
  if (range.max !== null && amount > range.max) return false;
  return true;
}

/**
 * The entries whose amount falls inside the range, in date order
 * (oldest first; undated entries last, in list order). With no
 * usable bound every entry is kept, in the same order. The input
 * list and its entries are never mutated — the result is a new
 * array.
 */
export function searchLedgerByAmountRange(transactions, min, max) {
  const list = Array.isArray(transactions) ? transactions : [];
  const range = normalizeLedgerAmountRange(min, max);
  if (!range.active) return [...list];
  const matched = list.filter((entry) => ledgerAmountRangeMatches(entry, range.min, range.max));
  const dated = (entry) => {
    const raw = ledgerSafe(entry, 'date');
    const text = typeof raw === 'string' ? foldLedgerDigits(raw.trim()) : '';
    const m = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})(?:[Tt ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(text);
    if (!m) return null;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    return ledgerRealDay(date) ? date : null;
  };
  return matched.sort((a, b) => {
    const dateA = dated(a);
    const dateB = dated(b);
    if (dateA === null && dateB === null) return 0;
    if (dateA === null) return 1;
    if (dateB === null) return -1;
    return dateA < dateB ? -1 : dateA > dateB ? 1 : 0;
  });
}

/**
 * Count and total of the matched entries, following the ledger's own
 * rule: voided rows are history, not collected cash, so they count
 * towards neither. A non-numeric amount contributes nothing to the
 * total. The total is in rupees.
 */
export function ledgerAmountRangeSummary(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let count = 0;
  let total = 0;
  const seen = new Set();
  for (const entry of list) {
    if (ledgerEntryVoided(entry)) continue;
    const key = ledgerEntryKey(entry);
    if (key !== '') {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    count += 1;
    total += ledgerEntryAmount(ledgerSafe(entry, 'amount')) ?? 0;
  }
  return { count, total };
}

/** The range as the screen shows it: both bounds, or one open side. */
export function ledgerAmountRangeText(min, max) {
  const range = normalizeLedgerAmountRange(min, max);
  if (range.min !== null && range.max !== null) {
    return `${formatLedgerRupees(range.min)} – ${formatLedgerRupees(range.max)}`;
  }
  if (range.min !== null) return `${formatLedgerRupees(range.min)} and above`;
  if (range.max !== null) return `Up to ${formatLedgerRupees(range.max)}`;
  return '';
}

/**
 * The range line for the summary bar: the range, the count, and the
 * total in PKR — "Rs 1,000 – Rs 2,000: 3 entries · PKR 4,500 total".
 */
export function ledgerAmountRangeSummaryText(entries, min, max) {
  const summary = ledgerAmountRangeSummary(entries);
  const rangeText = ledgerAmountRangeText(min, max);
  const entriesWord = summary.count === 1 ? 'entry' : 'entries';
  return `${rangeText}: ${summary.count} ${entriesWord} · ${formatLedgerPkrTotal(summary.total)} total`;
}

/** The plain message for a range that matches nothing. */
export function ledgerAmountRangeEmptyText(min, max) {
  const range = normalizeLedgerAmountRange(min, max);
  if (range.min !== null && range.max !== null) {
    return `No entries between ${formatLedgerRupees(range.min)} and ${formatLedgerRupees(range.max)}.`;
  }
  if (range.min !== null) {
    return `No entries of ${formatLedgerRupees(range.min)} or more.`;
  }
  if (range.max !== null) {
    return `No entries up to ${formatLedgerRupees(range.max)}.`;
  }
  return 'No recorded payments match these filters.';
}
