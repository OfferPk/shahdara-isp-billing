/**
 * Plan 454 — Search ledger for one single day.
 *
 * At closing time the owner asks one simple question — "what came in
 * yesterday, and how much in total?" — but the Transactions screen
 * only had an exact-date filter that narrowed the list: the day's
 * total had to be read off the generic "Filtered total", which
 * changes meaning with every filter combination, and a day with no
 * entries only said "No recorded payments match these filters."
 *
 * This module is the missing piece for the single-day search. It does
 * not replace the exact-date filter — that filter already returns
 * exactly one day's entries and no other day's, and this module keeps
 * that strict match. It adds what was missing around it: the day's
 * entries in time order (the order the day's work happened, by the
 * time each payment was recorded), the day line that names the day
 * with its count and total in PKR, and the plain message for a day
 * with no entries.
 *
 * The search reads entries only and changes nothing: it never changes
 * any bill, payment, or customer record, and the input list and its
 * entries are never mutated. All money is PKR only (Rs), never
 * converted — the day total is shown as PKR, the same currency the
 * ledger itself shows.
 *
 * A day is one strict date (YYYY-MM-DD). An entry belongs to the day
 * when its recorded date equals it exactly, the same strict match the
 * Transactions list already uses. The day line's count and total
 * follow the ledger's own rule (SISP-34) that voided rows are
 * history, not collected cash, so a voided entry on the day stays
 * listed but counts towards neither the count nor the total — the
 * same rule Plan 453 uses for its range line, so the two lines agree
 * with each other and with the sum of the listed non-voided entries.
 */

const LEDGER_DAY_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Whole rupees, formatted the way the owner types them. */

/** Urdu/Arabic-Indic/fullwidth digits folded to ASCII (Urdu keyboard). */
function foldLedgerDayDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

/** One recorded amount, or null when damaged (bool/hex/blank/object). */
function ledgerDayEntryAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = ledgerDayAmountText(value);
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}
/** Throwing-getter safe field read: damaged rows never crash a search. */
const ledgerDayThrow = Symbol('throw');
function ledgerDaySafe(entry, key) {
  try { return entry?.[key]; } catch { return ledgerDayThrow; }
}

/** Gone in any stored spelling: voided/deleted/archived flags, status
 * or state ('voided.'/'cancelled'), 'haan'/'1' — never 'false'/'nahi',
 * and a live status ('paid'/'partial') is never gone. */
function ledgerDayEntryGone(entry) {
  const truthy = (v) => v === true || v === 1 ||
    (typeof v === 'string' && /^(true|yes|haan|1|void|voided|cancelled|canceled|deleted|archived)[.!]?$/i.test(v.trim()));
  for (const k of ['voided', 'isVoided', 'deleted', 'isDeleted', 'archived', 'isArchived']) {
    const fv = ledgerDaySafe(entry, k);
    if (fv === ledgerDayThrow || truthy(fv)) return true;
  }
  for (const k of ['deletedAt', 'archivedAt', 'voidedAt']) {
    const v = ledgerDaySafe(entry, k);
    if (v === ledgerDayThrow) return true;
    if (typeof v === 'string' && v.trim() !== '') return true;
  }
  for (const k of ['status', 'state']) {
    const v = ledgerDaySafe(entry, k);
    if (v === ledgerDayThrow) return true;
    if (typeof v === 'string' && /^(void|voided|cancel|cancelled|canceled|deleted|archived|gone|reversed)[.!]?$/i.test(v.trim())) return true;
  }
  return false;
}

/** Canonical payment id: case/trailing-dot/leading-zero variants are
 * one row; a placeholder id is no id, so those rows are never merged. */
function ledgerDayEntryKey2(entry) {
  const id = ledgerDaySafe(entry, 'paymentId') ?? ledgerDaySafe(entry, 'id');
  if (typeof id === 'number') return Number.isFinite(id) ? String(id) : '';
  if (typeof id !== 'string') return '';
  const text = id.replace(/[\u200b-\u200f\u0640\u00ad]/g, '').trim().toLowerCase().replace(/\.+$/, '');
  if (['', '-', '--', '—', '–', 'n/a', 'na', 'n.a', 'none', 'null', 'unknown', 'not set', 'not-set'].includes(text)) return '';
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text.replace(/\s+/g, ' ');
}

/** Stored amount text cleaned: currency prefix/suffix, Arabic
 * thousands separator, spaces and tatweel/zero-width stripped. */
function ledgerDayAmountText(value) {
  let text = foldLedgerDayDigits(value.trim()).replace(/[\u200b-\u200f\u0640\u00ad]/g, '');
  text = text.replace(/\u066c/g, '').replace(/\u066b/g, '.');
  text = text.replace(/^(rs|pkr)[.:]?\s*/i, '').replace(/\s*\/-$/, '');
  return text.replace(/[,\s\u00a0]/g, '');
}


/** Voided/gone in any stored spelling or field, never 'false'. */
function ledgerDayEntryVoided(entry) {
  return ledgerDayEntryGone(entry);
}

/** Canonical payment id for duplicate rows, '' when none recorded. */
function ledgerDayEntryKey(entry) {
  return ledgerDayEntryKey2(entry);
}

export function formatLedgerDayRupees(rupees) {
  return `Rs ${Math.round(ledgerDayEntryAmount(rupees) ?? 0).toLocaleString('en-PK')}`;
}

/** The total, formatted the way the ledger's summary bar shows it. */
export function formatLedgerDayPkrTotal(rupees) {
  return `PKR ${Math.round(ledgerDayEntryAmount(rupees) ?? 0).toLocaleString('en-PK')}`;
}

/**
 * Days in a month, with the leap-year rule. The table must list 31
 * for January, March, May, July, August, October, and December —
 * a short table here once rejected 31 August, October, and December
 * (Plan 128, fixed inside Plan 130), so the table is pinned by
 * tests for every month.
 */
function ledgerDayDaysInMonth(year, month) {
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return days[month - 1];
}

/**
 * One strict date (YYYY-MM-DD) as typed by the date input, or null
 * when the value is blank, malformed, or not a real calendar day.
 * No Date object is built — the check is pure arithmetic, so a date
 * like 2026-02-30 or 2027-02-29 never slips through.
 */
export function normalizeLedgerDay(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldLedgerDayDigits(value.trim()));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > ledgerDayDaysInMonth(year, month)) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** True when the value is one usable strict date. */
export function ledgerDayActive(value) {
  return normalizeLedgerDay(value) !== null;
}

/**
 * The day as the screen shows it — "5 Nov 2026", the same shape the
 * app's own date display uses — or '' when the value is not a usable
 * date.
 */
export function formatLedgerDay(value) {
  const day = normalizeLedgerDay(value);
  if (!day) return '';
  const parts = day.split('-');
  const monthName = LEDGER_DAY_MONTH_NAMES[Number(parts[1]) - 1] || parts[1];
  return `${Number(parts[2])} ${monthName} ${parts[0]}`;
}

/**
 * Does one ledger entry belong to the day? The recorded date must
 * equal the day exactly — the same strict match the Transactions
 * list already uses, so no neighbouring day ever leaks in.
 */
export function ledgerDayMatches(entry, date) {
  const day = normalizeLedgerDay(date);
  if (!day) return false;
  const raw = ledgerDaySafe(entry, 'date');
  if (typeof raw !== 'string') return false;
  const m = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})(?:[Tt ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(foldLedgerDayDigits(raw.trim()));
  if (!m) return false;
  return normalizeLedgerDay(`${m[1]}-${m[2]}-${m[3]}`) === day;
}

/**
 * A usable recorded-at stamp: the instant a payment was logged, as
 * an ISO string ("2026-11-05T09:30:00.000Z") or the local
 * "YYYY-MM-DDTHH:mm" shape. Only the prefix is compared, so both
 * shapes sort in time order; anything else reads as unstamped.
 */
function ledgerDayRecordedAt(entry) {
  const raw = ledgerDaySafe(entry, 'recordedAt');
  const stamp = typeof raw === 'string' ? foldLedgerDayDigits(raw.trim()) : '';
  const m = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(stamp);
  if (!m) return null;
  if (!normalizeLedgerDay(`${m[1]}-${m[2]}-${m[3]}`)) return null;
  if (Number(m[4]) > 23 || Number(m[5]) > 59 || (m[6] !== undefined && Number(m[6]) > 59)) return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}`;
}

/**
 * The entries of one day, in time order — the order the day's work
 * happened, oldest first, by the time each payment was recorded. An
 * entry logged later (for example a backdated payment recorded days
 * after its date) sorts after the ones logged on the day. Entries
 * with no usable recorded-at stamp keep their list order after the
 * stamped ones. With no usable date every entry is kept, in the
 * same order. The input list and its entries are never mutated —
 * the result is a new array.
 */
export function searchLedgerByDay(transactions, date) {
  const list = Array.isArray(transactions) ? transactions : [];
  const day = normalizeLedgerDay(date);
  if (!day) return [...list];
  const matched = list
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => ledgerDayMatches(entry, day));
  matched.sort((a, b) => {
    const timeA = ledgerDayRecordedAt(a.entry);
    const timeB = ledgerDayRecordedAt(b.entry);
    if (timeA !== null && timeB !== null) {
      if (timeA !== timeB) return timeA < timeB ? -1 : 1;
    } else if (timeA !== null) {
      return -1;
    } else if (timeB !== null) {
      return 1;
    }
    const foldName = (entry) => {
      const raw = ledgerDaySafe(entry, 'customerName');
      return (typeof raw === 'string' ? raw : '')
        .normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200f\u0640\u00ad]/g, '')
        .trim().replace(/\s+/g, ' ').toLowerCase();
    };
    const nameA = foldName(a.entry);
    const nameB = foldName(b.entry);
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    const idA = ledgerDayEntryKey(a.entry);
    const idB = ledgerDayEntryKey(b.entry);
    if (idA !== idB) {
      if (/^\d+$/.test(idA) && /^\d+$/.test(idB) && idA.length !== idB.length) return idA.length - idB.length;
      return idA < idB ? -1 : 1;
    }
    return a.index - b.index;
  });
  return matched.map(({ entry }) => entry);
}

/**
 * Count and total of the entries, following the ledger's own rule:
 * voided rows are history, not collected cash, so they count
 * towards neither. A non-numeric amount contributes nothing to the
 * total. The total is in rupees.
 */
export function ledgerDaySummary(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let count = 0;
  let total = 0;
  const seen = new Set();
  for (const entry of list) {
    if (ledgerDayEntryVoided(entry)) continue;
    const key = ledgerDayEntryKey(entry);
    if (key !== '') {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    count += 1;
    total += ledgerDayEntryAmount(ledgerDaySafe(entry, 'amount')) ?? 0;
  }
  return { count, total };
}

/**
 * The day line for the summary bar: the day, the count, and the
 * total in PKR — "5 Nov 2026: 3 entries · PKR 4,500 total". The
 * count and total are over the entries passed in, so on the screen
 * they are the listed entries' own count and total. With no usable
 * date the line is empty.
 */
export function ledgerDaySummaryText(entries, date) {
  const label = formatLedgerDay(date);
  if (!label) return '';
  const summary = ledgerDaySummary(entries);
  const entriesWord = summary.count === 1 ? 'entry' : 'entries';
  return `${label}: ${summary.count} ${entriesWord} · ${formatLedgerDayPkrTotal(summary.total)} total`;
}

/** The plain message for a day that has no entries. */
export function ledgerDayEmptyText(date) {
  const label = formatLedgerDay(date);
  if (!label) return 'No recorded payments match these filters.';
  return `No entries on ${label}.`;
}

/**
 * One bound of an amount range, parsed the same way Plan 453 parses
 * its bounds: a whole-rupee amount, or null when the side is blank
 * or unusable. A number input must be a positive safe integer; a
 * string may carry an Rs/PKR prefix, commas, and spaces. Zero or
 * less is null.
 */
function normalizeLedgerDayRangeBound(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) return null;
    return value;
  }
  if (typeof value !== 'string') return null;
  let text = foldLedgerDayDigits(value.trim()).replace(/[\u200b-\u200f\u0640\u00ad]/g, '').toLowerCase();
  if (text === '') return null;
  text = text.replace(/^(rs|pkr)[.:]?\s*/, '').replace(/\s*\/-$/, '');
  text = text.replace(/[,\s\u00a0]/g, '');
  if (!/^\d+$/.test(text)) return null;
  const rupees = Number(text);
  if (!Number.isSafeInteger(rupees) || rupees <= 0) return null;
  return rupees;
}

/**
 * The plain message for a day that has no entries inside the
 * amount range — the day and the range both named, so the owner can
 * tell a quiet day apart from a range that matches nothing. With no
 * usable bound it reads as the plain day message; with no usable
 * date it reads as the generic message.
 */
export function ledgerDayRangeEmptyText(date, min, max) {
  const label = formatLedgerDay(date);
  if (!label) return 'No recorded payments match these filters.';
  const low = normalizeLedgerDayRangeBound(min);
  const high = normalizeLedgerDayRangeBound(max);
  if (low !== null && high !== null) {
    const from = Math.min(low, high);
    const to = Math.max(low, high);
    return `No entries on ${label} between ${formatLedgerDayRupees(from)} and ${formatLedgerDayRupees(to)}.`;
  }
  if (low !== null) return `No entries on ${label} of ${formatLedgerDayRupees(low)} or more.`;
  if (high !== null) return `No entries on ${label} up to ${formatLedgerDayRupees(high)}.`;
  return `No entries on ${label}.`;
}
