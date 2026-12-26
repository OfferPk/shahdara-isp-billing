/*
 * Dashboard cash in hand now — one plain figure on the billing
 * dashboard, so the owner sees at any moment, in rupees, how
 * much cash collected is still sitting with the collector until
 * handover, and how many payments that cash came from.
 *
 * The figure is composed from the records the app already keeps
 * — nothing here edits a bill, a payment, or a customer. Cash
 * receipts are read through the daily closing summary, asked
 * once per payment date, so the cash rule is the ledger's own
 * rule verbatim: a voided receipt is history, never collected
 * cash; archived customers never appear; a payment counts on
 * its recorded date, in full, and only with a positive amount;
 * a payment with no method recorded reads as cash, exactly as
 * the closing register reads it. A handover record for a date
 * covers that date's cash — the same rule the collector
 * cash-in-hand prompt and the pre-close sweep already use — so
 * the figure is the sum of cash receipts on dates with no
 * handover record at all. Cash collected after the dashboard's
 * own day is not in hand yet, so dates after that day never
 * count. A day with no cash in hand shows zero, never a blank.
 * All money is PKR only, never converted to any other currency.
 * The caller owns the clock — the reference date is a required
 * parameter — and passes the record store the handovers were
 * saved in, so this module reads no store, clock, or page
 * itself.
 */

import { calculateDailyClosingSummary, getDailyCashHandovers, formatDateYmd } from './dashboard-daily-closing.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// A real calendar date in YYYY-MM-DD, Urdu/Arabic-Indic digits
// folded; month 00/13, day 45, Feb 30 and year zero are not dates.
function validDateYmd(value) {
  if (typeof value !== 'string') return '';
  const date = foldDigits(value.trim()).slice(0, 10);
  if (!DATE_RE.test(date)) return '';
  const [year, month, day] = date.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? date : '';
}

// Receipt amount (PKR) -> integer cents, or null when the figure
// is not a plain positive amount (boolean/hex/array/negative/
// overflow never subtract from or inflate the cash in hand).
function receiptCents(amount) {
  let text;
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return null;
    text = String(amount);
  } else if (typeof amount === 'string') {
    text = foldDigits(amount.trim());
  } else return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const frac = match[2] ?? '';
  let cents = BigInt(match[1]) * 100n + BigInt((frac + '00').slice(0, 2));
  if (frac.length > 2 && frac[2] >= '5') cents += 1n;
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}

function safeCount(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function safeAmountCents(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

// Every distinct payment date in the state, in order — the
// customer bills first, then the legacy billing list the daily
// closing summary itself falls back to, so no date the summary
// would count is ever missed.
const asArray = (value) => (Array.isArray(value) ? value : []);

// A shallow copy with every payment date folded to a valid
// YYYY-MM-DD (or ''), so the closing summary — which matches the
// recorded date string exactly — sees Urdu-digit dates too, and
// damaged non-array containers read as empty instead of throwing.
// The caller's state is never mutated.
function normalizedState(state) {
  const fixPayment = (payment) => (payment && typeof payment === 'object'
    ? { ...payment, date: validDateYmd(payment.date) }
    : payment);
  return {
    ...(state && typeof state === 'object' ? state : {}),
    customers: asArray(state?.customers).map((customer) => (customer && typeof customer === 'object'
      ? {
        ...customer,
        bills: asArray(customer.bills).map((bill) => (bill && typeof bill === 'object'
          ? { ...bill, payments: asArray(bill.payments).map(fixPayment) }
          : bill)),
      }
      : customer)),
    billing: asArray(state?.billing).map((entry) => (entry && typeof entry === 'object'
      ? {
        ...entry,
        date: validDateYmd(entry.date),
        payments: Array.isArray(entry.payments) ? entry.payments.map(fixPayment) : entry.payments,
      }
      : entry)),
  };
}

function paymentDates(state) {
  const dates = new Set();
  for (const customer of asArray(state?.customers)) {
    for (const bill of asArray(customer?.bills)) {
      for (const payment of asArray(bill?.payments)) {
        const date = validDateYmd(payment?.date);
        if (date) dates.add(date);
      }
    }
  }
  for (const entry of asArray(state?.billing)) {
    const payments = Array.isArray(entry?.payments)
      ? entry.payments
      : (entry?.amount && entry?.date ? [entry] : []);
    for (const payment of payments) {
      const date = validDateYmd(payment?.date);
      if (date) dates.add(date);
    }
  }
  return [...dates].sort();
}

/**
 * Reads the cash in hand now, in integer cents: the physical
 * cash receipts on dates with no handover record, up to the
 * dashboard's own day, plus the count of payments behind it.
 *
 * @param {Object} state - The app state
 * @param {Date} referenceDate - The day "now" is (required; the
 *   caller owns the clock, this module never reads it)
 * @param {Object|null} [storage=null] - The record store the
 *   handovers were saved in; null means no handover record is
 *   read, so every cash receipt counts as still in hand
 * @returns {Object} { today, amountCents, count } — money in
 *   integer cents; count is the number of cash payments behind
 *   the figure
 */
export function calculateCashInHand(state, referenceDate, storage = null) {
  const today = formatDateYmd(referenceDate);
  const summary = { today, amountCents: 0, count: 0, oldestDate: null, oldestAgeDays: 0 };
  if (!today) return summary;
  const safeState = normalizedState(state);
  const handedOverDates = new Set();
  for (const handover of getDailyCashHandovers(storage)) {
    const date = validDateYmd(handover?.date);
    if (date) handedOverDates.add(date);
  }
  for (const date of paymentDates(safeState)) {
    if (date > today) continue;
    if (handedOverDates.has(date)) continue;
    const daily = calculateDailyClosingSummary(safeState, referenceDate, { selectedDate: date });
    for (const receipt of daily?.receipts ?? []) {
      if (!receipt?.isCash) continue;
      const cents = receiptCents(receipt.amount);
      if (cents === null) continue;
      const total = summary.amountCents + cents;
      if (!Number.isSafeInteger(total)) continue;
      summary.amountCents = total;
      summary.count += 1;
      if (!summary.oldestDate) summary.oldestDate = date;
    }
  }
  if (summary.oldestDate) {
    summary.oldestAgeDays = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${summary.oldestDate}T00:00:00Z`)) / 86400000));
  }
  return summary;
}

/**
 * Reads the count line in plain words: how many payments the
 * cash in hand came from.
 *
 * @param {Object} summary - Output of calculateCashInHand
 * @returns {string} The plain-word count line
 */
export function cashInHandCountText(summary) {
  const count = safeCount(summary?.count);
  return t(count === 1 ? 'dash_cashinhand_count_sing' : 'dash_cashinhand_count_plur', null, { count });
}

/**
 * Renders the cash-in-hand figure into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateCashInHand
 */
export function renderDashboardCashInHand(doc, summary) {
  if (!doc || !summary) return;
  const totalEl = doc.getElementById('cihCashTotal');
  if (totalEl) totalEl.textContent = formatPKR(safeAmountCents(summary.amountCents) / 100);
  const lineEl = doc.getElementById('cihCashLine');
  if (lineEl) lineEl.textContent = cashInHandCountText(summary);
  const emptyEl = doc.getElementById('cihCashEmpty');
  if (emptyEl) emptyEl.hidden = safeCount(summary.count) > 0;
  // Batch7 Dashboard: oldest un-handed cash date + age, hidden when
  // nothing is in hand or the oldest cash is today's.
  const oldestEl = doc.getElementById('cihCashOldest');
  if (oldestEl) {
    const show = safeCount(summary.count) > 0 && summary.oldestDate && summary.oldestAgeDays > 0;
    oldestEl.hidden = !show;
    oldestEl.textContent = show ? t('dash_cash_oldest', null, { date: summary.oldestDate, days: summary.oldestAgeDays }) : '';
  }
}
