/*
 * Dashboard one-page printable summary — the billing dashboard on
 * one clean page, for a quick look away from the screen or to show
 * someone: today's collections, this month's collections, total
 * dues, the overdue total, and cash in hand, all in PKR, with a
 * single print action.
 *
 * The five figures are composed from the records the app already
 * keeps — nothing here edits a bill, a payment, or a customer.
 * Each figure is read through the same helper the live dashboard
 * section already uses, so the printed page can never disagree
 * with the screen on the same fixture:
 *   - today's collections: the today card's collected figure for
 *     the dashboard's own day (voided receipts are history,
 *     never collected cash, and archived customers never
 *     appear);
 *   - this month's collections: the month comparison's current
 *     figure, the ledger's own monthly total for the dashboard's
 *     month — the monthly snapshot counts every recorded
 *     payment by its date, so a payment from a customer who is
 *     archived now still counts here, exactly as the monthly
 *     report counts it;
 *   - total dues: the dashboard's own total-due figure, the
 *     outstanding balances of the retained bills through the
 *     allocation engine — the same figure the summary grid
 *     already shows, quirks included, so the page and the grid
 *     can never disagree;
 *   - overdue total: the overdue list's total, the positive
 *     remaining balances of bills already past due;
 *   - cash in hand: the cash-in-hand figure, the cash collected
 *     and not yet handed over.
 * A business with nothing to show reads zero, never a blank.
 *
 * The module only calculates and renders the five figures into
 * the summary section on the page. The print action itself lives
 * with the page: one tap adds the print-only class and opens the
 * print dialog, and the print rules show only the summary
 * section, so the printed page is the summary and nothing else.
 * Plan 328's monthly report pack checklist is about assembling a
 * month's pack of reports and never prints a dashboard page, and
 * the owner report pack is a monthly pack of analytics sections,
 * not a one-page dashboard summary — so this module is the
 * missing piece. All money is PKR only, never converted to any
 * other currency. The caller owns the clock — the reference date
 * is a required parameter — and passes the record store the
 * handovers were saved in, so this module reads no store, clock,
 * or page itself.
 */

import { calculateDashboard, formatPKR } from './core.js';
import { calculateDashboardTodayCard } from './dashboard-today-card.js';
import { calculateMonthComparison } from './dashboard-month-comparison.js';
import { calculateOverdueList } from './dashboard-overdue-list.js';
import { calculateCashInHand } from './dashboard-cash-in-hand.js';
import { formatDateYmd } from './dashboard-daily-closing.js';
import { pktMonth } from './phase3.js';
import { t } from './nav-language.js';


function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

function moneyNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined) return null;
  const text = typeof value === 'string' ? foldDigits(value).trim().replace(/,/g, '') : value;
  if (text === '') return null;
  if (typeof text === 'string') {
    const match = /^-?\d+(\.\d+)?/.exec(text);
    if (!match || match[0] !== text) return null;
  }
  const number = Number(text);
  if (!Number.isFinite(number) || Math.abs(number) > 90071992547409) return null;
  return number;
}

function toCents(amount) {
  const number = moneyNumber(amount);
  return number === null ? 0 : Math.round(number * 100);
}

function guardCents(value) {
  const number = moneyNumber(value);
  return number === null ? 0 : Math.round(number);
}

function isArchived(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1', 'yes'].includes(value.trim().toLowerCase()));
}

// A damaged stored row must never crash the glance figures or count
// twice: the helpers below read a sanitised copy (the caller's state
// is never mutated) with duplicate customers, bills and payments
// kept once, archived read canonically ('false' is a live customer),
// and Urdu-digit due dates and amounts folded to plain figures.
function cleanState(state) {
  const source = state && typeof state === 'object' ? state : {};
  const rows = Array.isArray(source.customers) ? source.customers : [];
  const seenCustomers = new Set();
  const customers = [];
  for (const customer of rows) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    const idKey = customer.id === null || customer.id === undefined ? '' : String(customer.id);
    if (idKey && seenCustomers.has(idKey)) continue;
    if (idKey) seenCustomers.add(idKey);
    const seenBills = new Set();
    const bills = [];
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      const billKey = bill.id !== null && bill.id !== undefined && String(bill.id).trim() !== ''
        ? 'id:' + String(bill.id)
        : (bill.month ? 'month:' + foldDigits(bill.month).trim() : '');
      if (billKey && seenBills.has(billKey)) continue;
      if (billKey) seenBills.add(billKey);
      const seenPayments = new Set();
      const payments = [];
      for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
        const payKey = payment.id === null || payment.id === undefined ? '' : String(payment.id);
        if (payKey && seenPayments.has(payKey)) continue;
        if (payKey) seenPayments.add(payKey);
        payments.push(payment);
      }
      bills.push({
        ...bill,
        dueDate: typeof bill.dueDate === 'string' ? foldDigits(bill.dueDate).trim() : bill.dueDate,
        dueAmount: bill.dueAmount === null || bill.dueAmount === undefined ? bill.dueAmount : moneyNumber(bill.dueAmount),
        payments
      });
    }
    customers.push({ ...customer, archived: isArchived(customer.archived), bills });
  }
  return { ...source, customers };
}

/**
 * Calculates the one-page summary's five figures for the
 * dashboard's own day, in integer cents.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The dashboard's own day; the
 *   month is read from it in Pakistan time
 * @param {Object|null} [storage=null] - The record store the
 *   handovers were saved in; null means no handover record is
 *   read, so every cash receipt counts as still in hand
 * @param {Object|null} [cashSummary=null] - Batch11: an already
 *   calculated calculateCashInHand summary for the same day, so
 *   one render calculates cash once and the printed figure is
 *   the card figure to the cent. Omit it and the summary
 *   calculates cash itself, exactly as before; a summary dated
 *   another day is never reused.
 * @returns {Object} { today, month, todayCollectedCents,
 *   monthCollectedCents, totalDuesCents, overdueTotalCents,
 *   cashInHandCents } — money in integer cents
 */
export function calculatePrintSummary(state, referenceDate, storage = null, cashSummary = null) {
  const validDate = referenceDate instanceof Date && Number.isFinite(referenceDate.getTime());
  const today = validDate ? formatDateYmd(referenceDate) : '';
  const month = validDate ? pktMonth(referenceDate) : '';
  const summary = {
    today,
    month,
    todayCollectedCents: 0,
    monthCollectedCents: 0,
    totalDuesCents: 0,
    overdueTotalCents: 0,
    cashInHandCents: 0
  };
  if (!today || !month) return summary;
  // Each figure comes from the helper its live section already
  // uses, so the printed page and the screen always agree.
  const clean = cleanState(state);
  summary.todayCollectedCents = guardCents(calculateDashboardTodayCard(clean, referenceDate).todayCollectedCents);
  summary.monthCollectedCents = guardCents(calculateMonthComparison(clean, referenceDate).currentCents);
  summary.totalDuesCents = toCents(calculateDashboard(clean, referenceDate).totalDue);
  summary.overdueTotalCents = guardCents(calculateOverdueList(clean, referenceDate).totalCents);
  const sharedCash = cashSummary && typeof cashSummary === 'object'
    && (!cashSummary.today || cashSummary.today === today)
    ? cashSummary
    : null;
  summary.cashInHandCents = guardCents(
    (sharedCash ?? calculateCashInHand(clean, referenceDate, storage)).amountCents,
  );
  return summary;
}

/**
 * Renders the summary's five figures into the billing dashboard.
 *
 * @param {Object} doc - The host page for the view
 * @param {Object} summary - Output of calculatePrintSummary
 */
export function renderPrintSummary(doc, summary) {
  if (!doc || !summary) return;
  const dateEl = doc.getElementById('ppsPrintDate');
  if (dateEl) dateEl.textContent = t('dash_printsummary_date', null, { date: summary.today ?? '' });
  const todayEl = doc.getElementById('ppsTodayCollected');
  if (todayEl) todayEl.textContent = formatPKR(guardCents(summary.todayCollectedCents) / 100);
  const monthEl = doc.getElementById('ppsMonthCollected');
  if (monthEl) monthEl.textContent = formatPKR(guardCents(summary.monthCollectedCents) / 100);
  const duesEl = doc.getElementById('ppsTotalDues');
  if (duesEl) duesEl.textContent = formatPKR(guardCents(summary.totalDuesCents) / 100);
  const overdueEl = doc.getElementById('ppsOverdueTotal');
  if (overdueEl) overdueEl.textContent = formatPKR(guardCents(summary.overdueTotalCents) / 100);
  const cashEl = doc.getElementById('ppsCashInHand');
  if (cashEl) cashEl.textContent = formatPKR(guardCents(summary.cashInHandCents) / 100);
}
