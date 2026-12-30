/*
 * Dashboard per-collector today card — one row on the billing
 * dashboard for every collector: what they brought in today in
 * PKR, how many payments they made, and the dues still open on
 * their round, so the owner sees in one glance who collected
 * what and whose round still owes money.
 *
 * The card is composed from the records the app already keeps —
 * nothing here edits a bill, a payment, or a customer. The day
 * total and payment count come from the daily closing summary
 * for the dashboard's own day, so the card total always agrees
 * with the today card. Each collector's own figures are read
 * straight from the customers' payment records: the collector
 * is the collectedBy name already on the payment, matched
 * exact-name case-insensitive, and a payment with no collector
 * recorded belongs to no collector — it counts in the day total
 * and under an explicit "No collector recorded" row, so the rows
 * always reconcile to the header total. The roster is every
 * collector who ever collected a payment, plus every collector
 * who holds a round, so a collector with no payment today still
 * shows, at zero, never a blank. A collector's round is their
 * assigned mohallas, and the dues still open on it are the
 * positive remaining balances of the unarchived customers'
 * priced bills in those mohallas, read through the allocation
 * engine, so a bill paid in full counts for nothing and a partly
 * paid bill counts only its remainder; a free connection never
 * owes anything, and a bill with no usable month never
 * contributes — no month is ever invented. A collector with no
 * assigned mohallas has no round, so their open dues read PKR 0.
 * Rows are ordered by today's collections, most first, then name
 * A–Z. All money is PKR only, never converted to any other
 * currency.
 */

import { calculateDailyClosingSummary, formatDateYmd, escapeHtml } from './dashboard-daily-closing.js';
import { calculatePaymentAllocations, formatPKR } from './core.js';
import { assignedMohallasForCollector, collectorsList, canonicalCollectorMohalla } from './collector-assignments.js';
import { ledgerCollectors } from './ledger-collector.js';
import { t } from './nav-language.js';

const MONTH_RE = /^\d{4}-\d{2}$/;

// Amounts and dates can be typed in Urdu/Arabic/fullwidth digits
// or with thousands separators; fold before reading. A blank,
// placeholder, boolean, or unreadable amount is missing, never a
// fake measured zero and never NaN poison in a money total.
function foldDigits(text) {
  return text.replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'null', 'undefined', 'unknown', 'none']);

function amountCents(amount) {
  if (typeof amount === 'number') {
    return Number.isFinite(amount) ? Math.round(amount * 100) : null;
  }
  if (typeof amount !== 'string') return null;
  const text = foldDigits(amount).trim().replace(/,/g, '');
  if (PLACEHOLDERS.has(text.toLowerCase())) return null;
  const value = Number(text);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

function toCents(amount) {
  return amountCents(amount) ?? 0;
}

// Flags arrive in many spellings from imports and older saves:
// 'true'/'yes'/1 mean yes, and a written 'false' is still live —
// a truthy string must never archive a customer or void cash.
function flagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', '1'].includes(value.trim().toLowerCase());
}
// Batch30: voided canonical set taake row ka jama din ke kul
// (daily closing, canonical) se hamesha milay; archived/free qaida
// (flagOn) achhoota, likha 'false' zinda receipt hai.
function voidedOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', '1', 'void', 'voided'].includes(value.trim().toLowerCase());
}

function cleanName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().replace(/\s+/g, ' ');
  return PLACEHOLDERS.has(name.toLowerCase()) ? '' : name;
}

function nameKey(value) {
  return cleanName(value).toLowerCase();
}

function paymentDay(value) {
  if (typeof value !== 'string') return '';
  return foldDigits(value).trim().slice(0, 10);
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

/**
 * Calculates the per-collector today card for one day: one row
 * per collector with today's collections in integer cents, the
 * count of payments, and the dues still open on their round in
 * integer cents, plus the day total and payment count from the
 * daily closing summary.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The day to report on (required;
 *   the caller owns the clock, this module never reads it)
 * @param {Array} assignments - Collector assignment records;
 *   a collector's round is their assigned mohallas
 * @returns {Object} { today, collectors, totalCents, totalCount,
 *   collectorCount, unassignedCents, unassignedCount } — money in
 *   integer cents; each collector row carries name, collectedCents,
 *   paymentCount, openDuesCents, openDuesCount, and roundMohallas,
 *   ordered by today's collections most first, then name A–Z.
 *   unassignedCents/unassignedCount are the day-total remainder no
 *   collector row claims (payments with no collector recorded, plus
 *   any legacy-ledger receipts the closing summary counts): the rows
 *   plus the unassigned remainder always reconcile to the header.
 */
export function calculateCollectorCard(state, referenceDate, assignments) {
  const today = formatDateYmd(referenceDate);
  const summary = {
    today,
    collectors: [],
    totalCents: 0,
    totalCount: 0,
    collectorCount: 0
  };
  if (!today) return summary;

  // The daily closing summary is asked for the dashboard's own
  // day, so the card total and count always agree with the today
  // card on which day is "today". Its receipts carry the exact
  // amounts, so the total keeps paisa precision.
  let daily = {};
  try {
    daily = calculateDailyClosingSummary(state ?? {}, referenceDate, { selectedDate: today }) ?? {};
  } catch {
    daily = {};
  }
  const receipts = Array.isArray(daily.receipts) ? daily.receipts : [];
  summary.totalCents = receipts.reduce((sum, receipt) => sum + toCents(receipt?.amount), 0);
  summary.totalCount = Number(daily.todayCount) || 0;

  // Each collector's own today figures, read straight from the
  // customers' payment records. Voided receipts are history,
  // never collected cash; a payment dated any other day is not
  // today's; a payment with no collector recorded belongs to no
  // collector and counts under no row.
  const byKey = new Map();
  const allPayments = [];
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
    if (flagOn(customer.archived)) continue;
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      const payments = Array.isArray(bill.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (!payment || typeof payment !== 'object') continue;
        allPayments.push(payment);
        if (voidedOn(payment.voided)) continue;
        if (paymentDay(payment.date) !== today) continue;
        const cents = amountCents(payment.amount);
        if (cents === null || cents <= 0) continue;
        const name = cleanName(payment.collectedBy);
        if (!name) continue;
        const key = nameKey(name);
        if (!byKey.has(key)) byKey.set(key, { collectedCents: 0, paymentCount: 0 });
        const row = byKey.get(key);
        row.collectedCents += cents;
        row.paymentCount += 1;
      }
    }
  }

  // The roster is every collector who ever collected a payment,
  // plus every collector who holds a round — so a collector with
  // no payment today still shows, at zero. Payment spellings
  // win where the same collector is named in both lists.
  const rosterByKey = new Map();
  for (const rawName of ledgerCollectors(allPayments)) {
    const name = cleanName(rawName);
    if (name) rosterByKey.set(nameKey(name), name);
  }
  for (const rawName of collectorsList(assignments)) {
    const name = cleanName(rawName);
    const key = nameKey(name);
    if (name && !rosterByKey.has(key)) rosterByKey.set(key, name);
  }

  let allocations = null;
  try {
    // Allocation engine sirf boolean true parhta hai: canonical
    // boolean wali copy, asal record achhoota.
    allocations = calculatePaymentAllocations({
      ...(state && typeof state === 'object' ? state : {}),
      customers: customers.map((c) => (c && typeof c === 'object' ? {
        ...c,
        bills: (Array.isArray(c.bills) ? c.bills : []).map((b) => (
          b && typeof b === 'object' ? {
            ...b,
            payments: (Array.isArray(b.payments) ? b.payments : []).map((p) => (
              p && typeof p === 'object' ? { ...p, voided: voidedOn(p.voided) } : p))
          } : b))
      } : c))
    });
  } catch {
    allocations = null;
  }
  const collectors = [...rosterByKey.values()].map((name) => {
    const figures = byKey.get(nameKey(name)) ?? { collectedCents: 0, paymentCount: 0 };
    const roundMohallas = assignedMohallasForCollector(assignments, name);
    const roundKeys = new Set(
      roundMohallas.map((mohalla) => canonicalCollectorMohalla(mohalla)).filter(Boolean)
    );
    let openDuesCents = 0;
    let openDuesCount = 0;
    if (roundKeys.size > 0) {
      for (const customer of customers) {
        if (!customer || typeof customer !== 'object') continue;
        if (flagOn(customer.archived)) continue;
        if (flagOn(customer.isFreeConnection)) continue;
        const customerKey = canonicalCollectorMohalla(customer?.mohalla ?? customer?.area);
        if (!customerKey || !roundKeys.has(customerKey)) continue;
        const bills = Array.isArray(customer.bills) ? customer.bills : [];
        for (const bill of bills) {
          if (!bill || typeof bill !== 'object') continue;
          // A bill with no usable month never contributes — no
          // month is ever invented — and an unpriced bill has
          // no usable amount, so it never counts as due. Month
          // 13 or 00 is not a month, however it is spelled.
          const month = typeof bill.month === 'string' ? foldDigits(bill.month).trim() : '';
          if (!MONTH_RE.test(month)) continue;
          const monthNumber = Number(month.slice(5, 7));
          if (monthNumber < 1 || monthNumber > 12) continue;
          const dueCents = amountCents(bill.dueAmount);
          if (dueCents === null) continue;
          let allocation = null;
          try {
            allocation = allocations?.forMonth(customer.id, month) ?? null;
          } catch {
            allocation = null;
          }
          const balanceCents = Number.isFinite(allocation?.balanceDueCents)
            ? allocation.balanceDueCents : dueCents;
          if (balanceCents > 0) {
            openDuesCents += balanceCents;
            openDuesCount += 1;
          }
        }
      }
    }
    return {
      name,
      collectedCents: figures.collectedCents,
      paymentCount: figures.paymentCount,
      openDuesCents,
      openDuesCount,
      roundMohallas
    };
  });
  // Most collected today first, then name A–Z, the way the daily
  // closing summary orders its own collector split.
  collectors.sort((a, b) => (b.collectedCents - a.collectedCents) || a.name.localeCompare(b.name));
  summary.collectors = collectors;
  summary.collectorCount = collectors.length;
  // The unassigned remainder: the day total minus what the rows
  // claim. A payment with no collector recorded lands here, so the
  // rows plus this remainder always reconcile to the header total
  // (the 1,500-today / 0-on-every-row contradiction). Clamped at
  // zero: the two sources should agree exactly, and a negative
  // remainder would be a counting bug, never a negative row.
  const assignedCents = collectors.reduce((sum, collector) => sum + (collector.collectedCents || 0), 0);
  const assignedCount = collectors.reduce((sum, collector) => sum + (collector.paymentCount || 0), 0);
  summary.unassignedCents = Math.max(0, summary.totalCents - assignedCents);
  summary.unassignedCount = Math.max(0, summary.totalCount - assignedCount);
  return summary;
}

/**
 * Builds the collector rows HTML: one row per collector, with
 * the name, today's collections in PKR, the payment count, the
 * dues still open on their round in PKR, and the round's
 * mohallas. A collector with no payment today still reads
 * PKR 0, never a blank. When the day total holds payments no
 * collector row claims, an explicit "No collector recorded" row
 * carries that remainder, so the rows reconcile to the header.
 *
 * @param {Object} summary - Output of calculateCollectorCard
 * @returns {string} The row items HTML
 */
export function collectorCardSectionHtml(summary) {
  const collectors = Array.isArray(summary?.collectors) ? summary.collectors : [];
  const rows = collectors.filter((collector) => collector && typeof collector === 'object').map((collector) => {
    const paymentCount = safeNumber(collector.paymentCount);
    const countText = t(paymentCount === 1 ? 'dash_collectorcard_payments_sing' : 'dash_collectorcard_payments_plur', null, { count: paymentCount });
    const roundText = (Array.isArray(collector.roundMohallas) && collector.roundMohallas.length > 0)
      ? collector.roundMohallas.join(', ')
      : t('dash_collectorcard_no_round');
    const meta = `${countText} · ${t('dash_collectorcard_due_label')} ${formatPKR(safeNumber(collector.openDuesCents) / 100)} · ${roundText}`;
    return `<li><span class="provider-breakdown-name">${escapeHtml(collector.name ?? '')}</span><strong>${escapeHtml(formatPKR(safeNumber(collector.collectedCents) / 100))}</strong><span class="provider-breakdown-meta">${escapeHtml(meta)}</span></li>`;
  });
  const unassignedCount = safeNumber(summary?.unassignedCount);
  const unassignedCents = safeNumber(summary?.unassignedCents);
  // Money with no collector row must show even when its count was
  // lost, or the rows stop reconciling to the header total.
  if (unassignedCount > 0 || unassignedCents > 0) {
    const countText = t(unassignedCount === 1 ? 'dash_collectorcard_payments_sing' : 'dash_collectorcard_payments_plur', null, { count: unassignedCount });
    const meta = `${countText} · ${t('dash_collectorcard_due_label')} ${formatPKR(0)} · ${t('dash_collectorcard_no_round')}`;
    rows.push(`<li><span class="provider-breakdown-name">${escapeHtml(t('dash_collectorcard_unassigned'))}</span><strong>${escapeHtml(formatPKR(unassignedCents / 100))}</strong><span class="provider-breakdown-meta">${escapeHtml(meta)}</span></li>`);
  }
  return rows.join('');
}

/**
 * Renders the per-collector today card into the billing
 * dashboard.
 *
 * @param {Document} doc - The host page for the card
 * @param {Object} summary - Output of calculateCollectorCard
 */
export function renderCollectorCard(doc, summary) {
  if (!doc || !summary) return;
  const totalEl = doc.getElementById('clcCollectorTotal');
  if (totalEl) totalEl.textContent = formatPKR(safeNumber(summary.totalCents) / 100);
  const lineEl = doc.getElementById('clcCollectorLine');
  if (lineEl) {
    const count = safeNumber(summary.totalCount);
    lineEl.textContent = t(count === 1 ? 'dash_collectorcard_count_sing' : 'dash_collectorcard_count_plur', null, { count });
  }
  const rowsEl = doc.getElementById('clcCollectorRows');
  if (rowsEl) rowsEl.innerHTML = collectorCardSectionHtml(summary);
  const emptyEl = doc.getElementById('clcCollectorEmpty');
  if (emptyEl) emptyEl.hidden = safeNumber(summary.collectorCount) > 0;
}
