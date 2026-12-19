/*
 * Dashboard this month versus last month — one plain comparison
 * line on the billing dashboard, so the owner sees at a glance
 * whether this month is better or worse than last, without
 * opening any report: this month's collections in PKR beside
 * last month's collections in PKR, with the difference in plain
 * words — more, less, or the same.
 *
 * Both figures are read from the monthly closing snapshot, the
 * ledger's own monthly totals — the same source the dashboard
 * and the monthly report already show — so the line can never
 * disagree with them. Collections are non-voided payments
 * grouped by their payment date, never by bill month, so a
 * payment dated this month on last month's bill counts this
 * month, and a voided receipt is history, never collected cash.
 * A closed previous month reads its saved closing snapshot —
 * the closed month's official total — while the current month
 * always reads the live ledger. The multi-month momentum suite
 * behind its modal is charts, CSV, print and a briefing over
 * many months, not a plain dashboard line, and the per-customer
 * history comparison is a history line, not a dashboard line,
 * so this module is the missing piece.
 *
 * The line is read-only: it edits no bill, payment, or customer
 * record. All money is PKR only, never converted to any other
 * currency. The caller owns the clock — the reference date is a
 * required parameter and the month is read from it in Pakistan
 * time.
 */

import { buildMonthlyClosingSnapshot, formatPKR } from './core.js?v=1.11.0';
import { t } from './nav-language.js?v=1.11.0';
import { pktMonth } from './phase3.js?v=1.11.0';


// QC JS hardening: Urdu/Arabic/fullwidth digits fold to ASCII, and
// only a plain number (or plain numeric text) is money — an array,
// boolean, hex/exponent text, or valueOf object never is.
const foldDigits = (v) => String(v).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
  const c = ch.charCodeAt(0);
  return String(c >= 0xff10 ? c - 0xff10 : c % 16);
});
function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = foldDigits(value.trim()).replace(/[,\u066c]/g, '');
  return /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : null;
}
function validMonthKey(value) {
  if (typeof value !== 'string') return '';
  const raw = foldDigits(value.trim());
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : '';
}

function toCents(amount) {
  const value = plainNumber(amount);
  return value === null ? 0 : Math.round(value * 100);
}
const directionFor = (differenceCents) => differenceCents > 0 ? 'more' : differenceCents < 0 ? 'less' : 'same';

/**
 * Compares this month's collections with last month's, in
 * integer cents, from the ledger's own monthly totals.
 *
 * @param {Object} state - The app state
 * @param {Date} referenceDate - The dashboard's own day; the
 *   month is read from it in Pakistan time
 * @returns {Object} The two months, both figures in cents, the
 *   signed difference in cents, and its plain-word direction
 */
export function calculateMonthComparison(state, referenceDate) {
  const safeState = {
    ...(state ?? {}),
    customers: Array.isArray(state?.customers) ? state.customers : []
  };
  const currentMonth = pktMonth(referenceDate);
  const snapshot = buildMonthlyClosingSnapshot(safeState, currentMonth, referenceDate);
  const currentCents = toCents(snapshot?.collection);
  const previousMonth = validMonthKey(snapshot?.previousMonthComparison?.month);
  const previousCents = toCents(snapshot?.previousMonthComparison?.collection);
  const differenceCents = currentCents - previousCents;
  const direction = directionFor(differenceCents);
  return {
    currentMonth,
    previousMonth,
    currentCents,
    previousCents,
    differenceCents,
    direction
  };
}

/**
 * Reads the difference in plain words: how much more, how much
 * less, or the same as last month, in PKR.
 *
 * @param {Object} summary - Output of calculateMonthComparison
 * @returns {string} The plain-word difference line
 */
export function monthComparisonDifferenceText(summary) {
  // The words follow the signed figure itself, never a stored
  // direction that disagrees with it; junk reads as the same.
  const rawDifference = plainNumber(summary?.differenceCents);
  const differenceCents = rawDifference === null ? 0 : Math.round(rawDifference);
  const direction = directionFor(differenceCents);
  if (direction === 'more') {
    return t('dash_monthcompare_more', null, { amount: formatPKR(Math.abs(differenceCents) / 100) });
  }
  if (direction === 'less') {
    return t('dash_monthcompare_less', null, { amount: formatPKR(Math.abs(differenceCents) / 100) });
  }
  return t('dash_monthcompare_same');
}

/**
 * Renders the month-versus-month comparison line into the
 * billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateMonthComparison
 */
export function renderMonthComparison(doc, summary) {
  if (!doc || !summary) return;
  const totalEl = doc.getElementById('mvcMonthTotal');
  if (totalEl) totalEl.textContent = formatPKR(toCents(summary.currentCents) / 10000);
  // Reports Closing polish: the "#mvcMonthLine" repeat is removed —
  // the big total above already says this month's figure. The diff
  // keeps its text and gains a semantic pill class by direction.
  const diffEl = doc.getElementById('mvcMonthDiff');
  if (diffEl) {
    diffEl.textContent = monthComparisonDifferenceText(summary);
    const rawDifference = plainNumber(summary.differenceCents);
    const direction = rawDifference !== null
      ? directionFor(Math.round(rawDifference))
      : (['more', 'less', 'same'].includes(summary.direction) ? summary.direction : 'same');
    diffEl.className = `collection-forecast-collected mvc-diff-pill mvc-diff-pill--${direction}`;
  }
}
