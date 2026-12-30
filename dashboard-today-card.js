/*
 * Dashboard today card — one-glance today figures for the billing
 * dashboard: collections so far today in PKR, the count of payments
 * today, and the dues falling due today in PKR.
 *
 * The three figures are composed from the records the app already
 * keeps — nothing here edits a bill, a payment, or a customer.
 * Today's collections and payment count come from the daily closing
 * summary for the dashboard's own day (voided receipts are history,
 * never collected cash, and archived customers never appear), and
 * the dues due today are the positive remaining balances of the
 * bills whose due date is today, read through the allocation
 * engine, so a bill already paid in full counts for nothing. A day
 * with no payments yet reads zero, never a blank. All money is PKR
 * only, never converted to any other currency.
 */

import { calculateDailyClosingSummary, formatDateYmd } from './dashboard-daily-closing.js';
import { calculatePaymentAllocations, formatPKR, canonicalBillMonth, paymentCopyKey } from './core.js';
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
    // Batch24: copy receipt duplicate bill sataron par bhi ek dafa
    // (payment id customer bhar mein ek), aur bill mahina canonical
    // hai — '2026-12' + '2026/12' do satar ek hi mahina, dues due
    // today dugna nahi. Priced satar unpriced duplicate se jeet-ti
    // hai, warna aakhri satar (core dedupedCustomerMonthBills wala
    // wahi qaida); namumkin mahina wali satar apni jagah rehti hai
    // taake us ki aaj ki receipt Today se ghayab na ho.
    const seenPayments = new Set();
    const byMonth = new Map();
    const looseBills = [];
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      const payments = [];
      for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
        // Batch28: copy pehchan core paymentCopyKey hai
        // (id|rakam|tareekh) — wahi id alag rakam/tareekh wali
        // asal adaigi Today se ghayab nahi hoti, copy ek dafa.
        const payKey = paymentCopyKey(payment);
        if (payKey && seenPayments.has(payKey)) continue;
        if (payKey) seenPayments.add(payKey);
        payments.push(payment);
      }
      const cleaned = {
        ...bill,
        dueDate: typeof bill.dueDate === 'string' ? foldDigits(bill.dueDate).trim() : bill.dueDate,
        dueAmount: bill.dueAmount === null || bill.dueAmount === undefined ? bill.dueAmount : moneyNumber(bill.dueAmount),
        payments
      };
      const month = canonicalBillMonth(bill.month);
      if (!month) { looseBills.push(cleaned); continue; }
      const existing = byMonth.get(month);
      const priced = (row) => row.dueAmount !== null && row.dueAmount !== undefined
        && Number.isFinite(Number(row.dueAmount)) && Number(row.dueAmount) > 0;
      if (existing && priced(existing) && !priced(cleaned)) {
        // Priced satar rehti hai; duplicate ki receipts (copy
        // dedupe ke baad bachi hui) usi mein mil jati hain.
        existing.payments = [...existing.payments, ...payments];
        continue;
      }
      if (existing) {
        cleaned.payments = [...existing.payments, ...payments];
        if (!cleaned.dueDate && existing.dueDate) cleaned.dueDate = existing.dueDate;
      }
      byMonth.set(month, cleaned);
    }
    customers.push({ ...customer, archived: isArchived(customer.archived), bills: [...byMonth.values(), ...looseBills] });
  }
  return { ...source, customers };
}

/**
 * Calculates the today card's three figures for one day.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The day to report on (required; the
 *   caller owns the clock, this module never reads it)
 * @returns {Object} { today, todayCollectedCents, todayPaymentCount,
 *   duesDueTodayCents, duesDueTodayCount } — money in integer cents
 */
export function calculateDashboardTodayCard(state, referenceDate) {
  const today = referenceDate instanceof Date && Number.isFinite(referenceDate.getTime())
    ? formatDateYmd(referenceDate) : '';
  const summary = {
    today,
    todayCollectedCents: 0,
    todayPaymentCount: 0,
    duesDueTodayCents: 0,
    duesDueTodayCount: 0
  };
  if (!today) return summary;

  // The daily closing summary is asked for the dashboard's own day,
  // so the count and the amount below always agree on which day is
  // "today". Its receipts carry the exact amounts, so the collected
  // figure keeps paisa precision.
  const clean = cleanState(state);
  const daily = calculateDailyClosingSummary(clean, referenceDate, { selectedDate: today });
  const receipts = Array.isArray(daily.receipts) ? daily.receipts : [];
  summary.todayCollectedCents = receipts.reduce((sum, receipt) => sum + toCents(receipt?.amount), 0);
  summary.todayPaymentCount = Math.max(0, Math.floor(moneyNumber(daily.todayCount) ?? 0));

  const allocations = calculatePaymentAllocations(clean);
  for (const customer of clean.customers) {
    if (customer.archived) continue;
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    for (const bill of bills) {
      if (bill.dueDate !== today) continue;
      const amount = moneyNumber(bill.dueAmount);
      if (amount === null) continue;
      const allocation = allocations.forMonth(customer.id, bill.month);
      const balanceCents = guardCents(allocation?.balanceDueCents ?? toCents(amount));
      if (balanceCents > 0) {
        summary.duesDueTodayCents += balanceCents;
        summary.duesDueTodayCount += 1;
      }
    }
  }
  return summary;
}

/**
 * Renders the today card's figures into the billing dashboard.
 *
 * @param {Document} doc - The host page for the card
 * @param {Object} summary - Output of calculateDashboardTodayCard
 */
export function renderDashboardTodayCard(doc, summary) {
  if (!doc || !summary) return;
  const collectedEl = doc.getElementById('dtcTodayCollected');
  if (collectedEl) collectedEl.textContent = formatPKR(guardCents(summary.todayCollectedCents) / 100);
  const countEl = doc.getElementById('dtcTodayCount');
  if (countEl) countEl.textContent = String(Math.max(0, Math.floor(moneyNumber(summary.todayPaymentCount) ?? 0)));
  const dueEl = doc.getElementById('dtcDuesDueToday');
  if (dueEl) dueEl.textContent = formatPKR(guardCents(summary.duesDueTodayCents) / 100);
  const periodEl = doc.getElementById('dtcTodayPeriod');
  if (periodEl) periodEl.textContent = t('dash_todaycard_period', null, { date: summary.today ?? '' });
}
