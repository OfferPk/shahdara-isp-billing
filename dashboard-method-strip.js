/*
 * Dashboard collections by method today — one strip on the billing
 * dashboard that closes the shop in a glance: today's collections
 * split by how the money arrived — cash, JazzCash, Easypaisa,
 * NayaPay, bank transfer, and other — each in PKR, with the day
 * total in PKR.
 *
 * The strip is composed from the records the app already keeps —
 * nothing here edits a bill, a payment, or a customer. The figures
 * come from the daily closing summary asked for the dashboard's
 * own day, so the strip total always agrees with the today card's
 * collections for the same day, and the strip count agrees with
 * its payment count. A payment counts on its recorded date, in
 * full, exactly as the closing register counts it; voided receipts
 * are history, never collected cash, and archived customers never
 * appear. Methods are folded the way the ledger's own method
 * filter folds them: cash is Cash and every "Cash at … shop"
 * variant, bank transfer is Bank Transfer and Raast, JazzCash,
 * Easypaisa, and NayaPay each keep their own figure, and anything
 * else reads as other — so the six figures always partition the
 * day's collections and the strip total always equals them. A
 * cheque is not a payment method the app records — a cheque or a
 * bank transfer is tracked for clearance, not recorded as a
 * method — so a cheque payment recorded in the app arrives as a
 * bank transfer and lands in the bank transfer figure, and a
 * cheque-labelled entry from an older or imported record reads as
 * other, never forced into a group it does not belong to. A day
 * with no payments yet reads zero, never a blank. Only method
 * groups with money today are shown: a zero group still reads
 * PKR 0 in the data but is hidden from the strip, so the strip
 * never lists empty rows. All money is PKR only, never converted
 * to any other currency.
 */

import { calculateDailyClosingSummary, formatDateYmd, escapeHtml } from './dashboard-daily-closing.js';
import { LEDGER_METHOD_FILTERS, LEDGER_METHOD_LABELS, ledgerMethodGroup } from './ledger-payment-method.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

function toCents(amount) {
  // A damaged receipt amount (boolean, blank, non-finite, negative)
  // is not collected money: refuse it instead of minting cents.
  if (typeof amount === 'boolean' || amount === null || amount === undefined) return null;
  if (typeof amount === 'string' && !amount.trim()) return null;
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

function cleanMethod(value) {
  return String(value ?? '')
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeCount(value) {
  const n = typeof value === 'boolean' ? NaN : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function safeCents(value) {
  const n = typeof value === 'boolean' ? NaN : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function safeLabel(value) {
  return typeof value === 'string' ? value : '';
}

/**
 * Calculates the method strip for the reference day: today's
 * collections split by the ledger's method groups, in the
 * filter's own order, plus the day total.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The day "today" is (required; the
 *   caller owns the clock, this module never reads it)
 * @returns {Object} { today, methods, totalCents, totalCount } —
 *   money in integer cents; methods carry group, label,
 *   amountCents, and count, one entry per method group
 */
export function calculateMethodStrip(state, referenceDate) {
  const today = formatDateYmd(referenceDate);
  const summary = {
    today,
    methods: LEDGER_METHOD_FILTERS.map((group) => ({
      group,
      label: LEDGER_METHOD_LABELS[group],
      amountCents: 0,
      count: 0
    })),
    totalCents: 0,
    totalCount: 0
  };
  if (!today) return summary;

  // The daily closing summary is asked for the dashboard's own
  // day, exactly as the today card asks it, so the strip total
  // and count always agree with the card for the same day. Its
  // receipts carry the exact amounts, so the figures keep paisa
  // precision.
  const daily = calculateDailyClosingSummary(state ?? {}, referenceDate, { selectedDate: today });
  const receipts = Array.isArray(daily.receipts) ? daily.receipts : [];
  const byGroup = new Map(summary.methods.map((method) => [method.group, method]));
  const seenReceipts = new Set();
  for (const receipt of receipts) {
    const slot = byGroup.get(ledgerMethodGroup(cleanMethod(receipt?.method)));
    if (!slot) continue;
    const cents = toCents(receipt?.amount);
    if (cents === null || cents === 0) continue;
    const receiptId = typeof receipt?.id === 'string' || typeof receipt?.id === 'number'
      ? String(receipt.id).trim() : '';
    if (receiptId) {
      if (seenReceipts.has(receiptId)) continue;
      seenReceipts.add(receiptId);
    }
    slot.amountCents += cents;
    slot.count += 1;
    summary.totalCents += cents;
    summary.totalCount += 1;
  }
  return summary;
}

/**
 * Builds the strip rows HTML: one row per method group with money
 * today, in the filter's own order, with the method label, the PKR
 * amount, and the payment count. A group with no payments today is
 * hidden, never a PKR 0 row.
 *
 * @param {Object} summary - Output of calculateMethodStrip
 * @returns {string} The row items HTML
 */
export function methodStripSectionHtml(summary) {
  const methods = Array.isArray(summary?.methods) ? summary.methods : [];
  return methods.filter((method) => method && typeof method === 'object'
    && (safeCents(method.amountCents) > 0 || safeCount(method.count) > 0)).map((method) => {
    const count = safeCount(method.count);
    const countText = t(count === 1 ? 'dash_methodstrip_payments_sing' : 'dash_methodstrip_payments_plur', null, { count });
    // Collect Tab polish: each method renders as a .ds-stat-box cell
    // in the 2-column #dmsMethodRows grid (components.css) instead of
    // a full-width stacked box. Label, figure and count text are
    // unchanged.
    return `<li class="ds-stat-box"><span class="ds-stat-box__label">${escapeHtml(safeLabel(method.label))}</span><strong class="ds-stat-box__value">${escapeHtml(formatPKR(safeCents(method.amountCents) / 100))}</strong><span class="ds-stat-box__meta">${escapeHtml(countText)}</span></li>`;
  }).join('');
}

/**
 * Renders the method strip into the billing dashboard.
 *
 * @param {Document} doc - The host page for the strip
 * @param {Object} summary - Output of calculateMethodStrip
 */
export function renderMethodStrip(doc, summary) {
  if (!doc || !summary) return;
  const totalEl = doc.getElementById('dmsMethodTotal');
  if (totalEl) totalEl.textContent = formatPKR(safeCents(summary.totalCents) / 100);
  const lineEl = doc.getElementById('dmsMethodLine');
  if (lineEl) {
    const count = safeCount(summary.totalCount);
    lineEl.textContent = t(count === 1 ? 'dash_methodstrip_count_sing' : 'dash_methodstrip_count_plur', null, { count });
  }
  const rowsEl = doc.getElementById('dmsMethodRows');
  if (rowsEl) rowsEl.innerHTML = methodStripSectionHtml(summary);
  const emptyEl = doc.getElementById('dmsMethodEmpty');
  if (emptyEl) emptyEl.hidden = safeCount(summary.totalCount) > 0;
}
