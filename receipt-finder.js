/**
 * receipt-finder.js — Unpaid Cards: the Recent receipts finder.
 *
 * A dedicated search over the local ledger (listTransactions entries):
 * find any receipt by customer name, phone, or customer ID, then
 * reopen it (print) or re-send it (WhatsApp text / PNG screenshot)
 * from the finder row. With a blank box the finder shows the most
 * recent receipts instead of an empty list, so the operator's usual
 * case — "the receipt I just issued" — needs no typing at all.
 *
 * This module is PURE: it reads entries and returns rows. It writes
 * nothing, mutates nothing, and changes no bill, payment, or
 * customer record. The receipt-number match reuses the ledger's own
 * exact finder (receipt-number-search.js), so the stored number and
 * the derived number behave exactly as the Transactions screen's
 * "Find by receipt number" does. Name matching is a plain substring
 * (case-insensitive); phone matching is digits-only, so "5277"
 * finds the phone; the customer number matches as "25" or "#25";
 * the stored customer id matches as a substring, so a pasted id
 * finds its receipts.
 *
 * The search goes live at two characters, not three: a two-digit
 * customer number ("25") is a complete customer ID and must find
 * its receipts. Results are newest first (payment date, then the
 * recorded-at stamp) and capped — the recent list at 10, a search
 * at 20 — so the finder stays a quick path, not a second ledger.
 */

import { findTransactionByReceiptNumber } from './receipt-number-search.js';

/** The search goes live at two typed characters (a 2-digit customer number is a full ID). */
export const RECEIPT_FINDER_MIN_CHARS = 2;

/** How many of the most recent receipts the blank finder shows. */
export const RECEIPT_FINDER_RECENT_LIMIT = 10;

/** How many matching receipts a search shows at most. */
export const RECEIPT_FINDER_SEARCH_LIMIT = 20;

// Urdu/Arabic-Indic digits fold to ASCII; Arabic letter variants
// (ي ك ة ى) fold to the Urdu spellings (ی ک ہ ی) and joiner/diacritic
// marks drop, so a name typed either way finds the same customer.
const foldDigits = (value) => value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));
const safeText = (value) => (typeof value === 'string' ? value
  : typeof value === 'number' && Number.isFinite(value) ? String(value)
  : typeof value === 'bigint' ? String(value) : '');
const field = (row, key) => { try { return row?.[key]; } catch { return undefined; } };
const normalizedText = (value) => foldDigits(safeText(value).normalize('NFKC'))
  .replace(/\u064a/g, '\u06cc').replace(/\u0649/g, '\u06cc')
  .replace(/\u0643/g, '\u06a9').replace(/\u0629/g, '\u06c1')
  .replace(/[\u0640\u064b-\u0652\u0670\u034f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufe00-\ufe0f\ufeff\u00ad]/g, '')
  .replace(/\s+/g, '')
  .toLocaleLowerCase();
const digitsOnly = (value) => foldDigits(safeText(value)).replace(/\D/g, '');
// A Pakistan number typed with its country code (+92 / 0092) is the
// same phone as the stored local 03xx shape, and the other way round.
const phoneDigits = (value) => {
  const digits = digitsOnly(value);
  if (digits.startsWith('0092') && digits.length > 4) return `0${digits.slice(4)}`;
  if (digits.startsWith('92') && digits.length >= 12) return `0${digits.slice(2)}`;
  return digits;
};
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'none', 'unknown', 'unknown customer', 'unknown person', 'not recorded', 'not available', 'no method', 'tbd', '\u2014', '\u2013', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const isPlaceholder = (value) => PLACEHOLDERS.has(
  safeText(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().toLocaleLowerCase().replace(/\s+/g, ' '),
);
const cleanLabel = (value) => {
  const label = safeText(value).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return isPlaceholder(label) ? null : label;
};
const FALSE_WORDS = new Set(['', 'false', '0', 'no', 'null', 'undefined', 'none', 'n/a', '-', 'nahi', '\u0646\u06c1\u06cc\u06ba']);
const isVoidedShape = (payment) => {
  const flag = field(payment, 'voided');
  if (flag === true || (typeof flag === 'string' && ['true', 'yes', '1', '\u06c1\u0627\u06ba'].includes(flag.trim().toLocaleLowerCase()))) return true;
  const at = field(payment, 'voidedAt');
  if (at === true) return true;
  if (typeof at === 'number') return Number.isFinite(at) && at > 0;
  if (typeof at === 'string') return !FALSE_WORDS.has(at.trim().toLocaleLowerCase());
  return false;
};


// A plain figure only (grouped / Urdu digits read; wrapped, hex,
// exponent and trailing-junk shapes do not). Null when not a figure.
const strictAmount = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const amount = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
};
const validMonth = (value) => {
  const month = foldDigits(safeText(value).trim());
  return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) ? month : '';
};
const validDate = (value) => {
  const match = foldDigits(safeText(value).trim()).match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/);
  if (!match) return '';
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso ? '' : iso;
};

/**
 * The typed finder search as { query, active }: the query is the
 * trimmed text, and the search is active once two or more characters
 * are typed. A blank box, one character, or a non-string value is
 * inactive — the recent list shows.
 */
export function normalizeReceiptFinderQuery(query) {
  const raw = typeof query === 'string' ? query
    : typeof query === 'number' && Number.isFinite(query) ? String(query) : null;
  if (raw === null) return { query: '', active: false };
  const cleaned = raw.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u034f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufe00-\ufe0f\ufeff\u00ad]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Count visible characters (code points), not UTF-16 units: one
  // emoji is one character and stays inactive, and the 120 cap
  // never leaves a lone surrogate at the cut.
  const text = [...cleaned].slice(0, 120).join('');
  if ([...text].length < RECEIPT_FINDER_MIN_CHARS) return { query: '', active: false };
  return { query: text, active: true };
}

/** True when the typed text is a finder search (two or more characters). */
export function receiptFinderQueryActive(query) {
  return normalizeReceiptFinderQuery(query).active;
}

/** Newest first: payment date, then the recorded-at stamp; input order breaks ties (stable sort). */
// A damaged date ('2026-99-99') never outranks a real one, and the
// recorded stamp compares by time of day whether it was stored as
// 'HH:MM', an ISO stamp or epoch milliseconds.
function recordedKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(11, 19);
  }
  const text = foldDigits(safeText(value).trim());
  const validClock = (h, m, s) => h <= 23 && m <= 59 && s <= 59;
  const iso = text.match(/T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (iso) {
    const [h, m, s] = [Number(iso[1]), Number(iso[2]), Number(iso[3] ?? 0)];
    return validClock(h, m, s) ? `${iso[1]}:${iso[2]}:${iso[3] ?? '00'}` : '';
  }
  const clock = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/);
  if (clock) {
    let h = Number(clock[1]);
    const m = Number(clock[2]);
    const s = Number(clock[3] ?? 0);
    if (clock[4]) {
      if (h < 1 || h > 12) return '';
      if (/p/i.test(clock[4]) && h !== 12) h += 12;
      if (/a/i.test(clock[4]) && h === 12) h = 0;
    }
    return validClock(h, m, s) ? `${String(h).padStart(2, '0')}:${clock[2]}:${clock[3] ?? '00'}` : '';
  }
  return '';
}
function byRecency(a, b) {
  const date = validDate(field(b, 'date')).localeCompare(validDate(field(a, 'date')));
  if (date !== 0) return date;
  return recordedKey(field(b, 'recordedAt')).localeCompare(recordedKey(field(a, 'recordedAt')));
}

/**
 * Does one ledger entry match the finder search? A name fragment
 * (customer or payer name), a phone fragment (digits-only), the
 * customer number ("25" or "#25"), the stored customer id, or the
 * receipt number (stored, or the derived number the receipt
 * builder prints). An inactive search matches every entry.
 */
export function receiptFinderMatches(entry, query, options = {}) {
  const { deriveReceiptNumber } = options && typeof options === 'object' ? options : {};
  const search = normalizeReceiptFinderQuery(query);
  if (!search.active) return true;
  if (!entry || typeof entry !== 'object') return false;
  const needle = normalizedText(search.query);
  // The customer number is an exact ID, not a fragment: '25' finds
  // customer 25 (or '#25'), never 125 / 250 by substring. A pure-digit
  // query likewise skips the stored-id substring ('cust-125' holds
  // '25'); name, payer and receipt-number fragments still match.
  const typedNumber = foldDigits(search.query.replace(/^#/, '').trim());
  if (/^\d+$/.test(typedNumber)) {
    const own = digitsOnly(field(entry, 'customerNumber')).replace(/^0+(?=\d)/, '');
    if (own && own === typedNumber.replace(/^0+(?=\d)/, '')) return true;
  }
  const textFields = [field(entry, 'customerName'), field(entry, 'paidBy'), field(entry, 'receiptNumber')];
  if (!/^\d+$/.test(typedNumber)) textFields.push(field(entry, 'customerId'));
  if (textFields.some((value) => normalizedText(value).includes(needle))) return true;
  // A digit fragment matches the digit-stripped phone and the
  // digit-stripped customer number, so "5277" finds the phone and
  // "25" finds customer 25 even when the typed text carries a "#".
  const digits = phoneDigits(search.query);
  if (digits.length >= RECEIPT_FINDER_MIN_CHARS) {
    if (phoneDigits(field(entry, 'customerPhone')).includes(digits)) return true;
  }
  // The receipt-number match is the ledger's own exact finder, so a
  // typed number finds exactly the transaction carrying it — stored
  // or derived — never a neighbour.
  if (typeof deriveReceiptNumber === 'function') {
    return findTransactionByReceiptNumber([entry], search.query, { deriveReceiptNumber }) !== null;
  }
  return false;
}

/**
 * The finder rows for one typed query: { mode, rows, total }.
 * Blank query -> mode 'recent', the newest entries up to
 * recentLimit. Active query -> mode 'search', the matching entries
 * newest first up to searchLimit; total is the full match count, so
 * the caller can say how many more a narrower search would show.
 * The input list and its entries are never mutated.
 */
const saneLimit = (value, fallback) => {
  const num = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return typeof num === 'number' && Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
};
export function findReceipts(entries, query, options = {}) {
  let { recentLimit = RECEIPT_FINDER_RECENT_LIMIT, searchLimit = RECEIPT_FINDER_SEARCH_LIMIT, deriveReceiptNumber } =
    options && typeof options === 'object' ? options : {};
  recentLimit = saneLimit(recentLimit, RECEIPT_FINDER_RECENT_LIMIT);
  searchLimit = saneLimit(searchLimit, RECEIPT_FINDER_SEARCH_LIMIT);
  const list = (Array.isArray(entries) ? entries : []).filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry));
  const search = normalizeReceiptFinderQuery(query);
  if (!search.active) {
    const rows = [...list].sort(byRecency).slice(0, recentLimit);
    return { mode: 'recent', rows, total: list.length };
  }
  const matches = list.filter((entry) => receiptFinderMatches(entry, search.query, { deriveReceiptNumber }));
  const rows = matches.sort(byRecency).slice(0, searchLimit);
  return { mode: 'search', rows, total: matches.length };
}

/**
 * Receipt history (2026-12-16): tapping a customer name on Recent
 * receipts opens that customer's month-by-month payment history —
 * which months were billed, what was paid and when, and what is
 * still due. Pure: the caller supplies the derived status/balance
 * per bill (the allocation engine owns those) and, when the current
 * month bill is missing/unpriced, the missing-month due row, so the
 * unpaid current month shows instead of vanishing. Newest month
 * first; payments inside a month newest first; voided payments are
 * listed and marked, never counted as paid.
 */
export function customerPaymentHistory(customer, options = {}) {
  const { statusForBill, missingMonthDue = null } = options && typeof options === 'object' ? options : {};
  const bills = Array.isArray(field(customer, 'bills')) ? field(customer, 'bills') : [];
  const byMonth = new Map();
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object') continue;
    const month = validMonth(field(bill, 'month'));
    if (!month) continue;
    let derived = null;
    if (typeof statusForBill === 'function') {
      try { derived = statusForBill(bill); } catch { derived = null; }
    }
    const rawPayments = Array.isArray(field(bill, 'payments')) ? field(bill, 'payments') : [];
    const payments = rawPayments
      .filter((payment) => payment && typeof payment === 'object' && !Array.isArray(payment))
      .map((payment) => {
        const id = field(payment, 'id');
        const amount = strictAmount(field(payment, 'amount'));
        return {
          id: typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id)) ? id : null,
          date: validDate(field(payment, 'date')) || null,
          // A negative figure is damaged storage, never a payment
          // that reduces what the customer has paid.
          amount: amount === null || amount < 0 ? 0 : amount,
          method: cleanLabel(field(payment, 'method')),
          voided: isVoidedShape(payment)
        };
      });
    const due = strictAmount(field(bill, 'dueAmount'));
    const cents = strictAmount(field(derived, 'balanceDueCents'));
    const row = {
      month,
      billAmount: due === null || due < 0 ? null : due,
      status: cleanLabel(field(derived, 'status')),
      balanceDueCents: cents === null ? null : Math.round(cents),
      payments,
      paidTotal: 0,
      missingBill: false
    };
    const existing = byMonth.get(month);
    if (existing) {
      // A duplicated month in damaged storage is one month: payments
      // join, bill figures add, the first derived status stands.
      existing.payments.push(...row.payments);
      existing.billAmount = existing.billAmount === null ? row.billAmount
        : row.billAmount === null ? existing.billAmount
        : Math.round((existing.billAmount + row.billAmount) * 100) / 100;
      if (existing.status === null) existing.status = row.status;
      if (existing.balanceDueCents === null) existing.balanceDueCents = row.balanceDueCents;
    } else {
      byMonth.set(month, row);
    }
  }
  const rows = [...byMonth.values()];
  for (const row of rows) {
    row.payments.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
    // Cents-exact total: 100.1 + 200.2 is 300.3, never 300.29999…
    row.paidTotal = row.payments
      .filter((payment) => !payment.voided)
      .reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0) / 100;
  }
  const missingMonth = validMonth(field(missingMonthDue, 'month'));
  const missingCents = strictAmount(field(missingMonthDue, 'amountCents'));
  if (missingMonth && missingCents !== null && Number.isSafeInteger(Math.round(missingCents)) && missingCents > 0) {
    const amountCents = Math.round(missingCents);
    const rawPrice = strictAmount(field(missingMonthDue, 'price'));
    const price = rawPrice === null || rawPrice < 0 ? null : rawPrice;
    const existing = rows.find((row) => row.month === missingMonth);
    if (existing) {
      existing.billAmount = price ?? existing.billAmount;
      existing.status = 'pending';
      existing.balanceDueCents = amountCents;
      existing.missingBill = true;
    } else {
      rows.push({ month: missingMonth, billAmount: price, status: 'pending', balanceDueCents: amountCents, payments: [], paidTotal: 0, missingBill: true });
    }
  }
  return rows.sort((a, b) => b.month.localeCompare(a.month));
}
