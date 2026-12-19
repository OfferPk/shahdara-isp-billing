/*
 * QC-5 — Today's Field Recovery card: one card on the main dashboard
 * composing the day's recovery figures that already exist in five
 * different places — today's recovered and payment count (the today
 * card), the day target (the field day target), the progress bar
 * (the Quick Collect daily-target bar), and the pending customers
 * (the QC picker pool) — plus the one figure that is new, distinct
 * customers visited today, derived from today's receipts. Composition,
 * not new computation: every figure is read from the module that
 * already owns it, so this card can never disagree with the today
 * card, the QC target bar, or the picker on the same fixture.
 *
 * Target rule: the operator-set day target (day-target.js, stored
 * date-indexed under its own key) is used when one is set for today.
 * When none is set, the target is derived honestly from existing
 * data — today's total pending dues at day start, which is the
 * pending dues still outstanding now plus what has already been
 * collected today (the only thing that changes outstanding dues
 * intraday is today's collections; the current month's bills already
 * exist at day start). The card always says which target it is
 * showing (operator / today's pending dues), and it never invents a
 * target-setting UI or a hardcoded target. Remaining is target minus
 * collected, never negative; the bar is capped at 100%, so collecting
 * past the target fills it without overflowing it. A day with nothing
 * pending and nothing collected reads zero, never a blank.
 *
 * Pure: the caller owns the clock (referenceDate) and the storage
 * (passed through to getDayTarget). This module never reads the
 * clock, never touches storage directly, never mutates its inputs,
 * and never edits a bill, a payment, or a customer.
 */

import { calculateDashboardTodayCard } from './dashboard-today-card.js';
import { calculateDailyClosingSummary, formatDateYmd } from './dashboard-daily-closing.js';
import { getDayTarget } from './day-target.js';
import { getPendingCollectionCustomers } from './nav-quick-collect.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

function foldDigitsText(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const clean = foldDigitsText(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
}

function toCents(rupees) {
  const num = plainNumber(rupees);
  if (num === null || num <= 0) return 0;
  return Math.round(num * 100);
}

function safeCount(value) {
  const num = plainNumber(value);
  return num === null || num <= 0 ? 0 : Math.round(num);
}

function safeCents(value) {
  const num = plainNumber(value);
  return num === null || num <= 0 ? 0 : Math.round(num);
}

const FIELD_PLACEHOLDERS = new Set(['-', '—', '–', 'n/a', 'na', 'unknown', 'null', 'undefined', 'false', 'none']);
function visitedId(value) {
  const clean = typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : (typeof value === 'string' ? foldDigitsText(value).trim() : '');
  return clean && !FIELD_PLACEHOLDERS.has(clean.toLowerCase()) ? clean : '';
}

// Damaged state never throws the card: non-object customers drop
// out, a non-array bills list reads as no bills, and a missing
// state reads as an empty day.
function safeState(state) {
  const base = state && typeof state === 'object' ? state : {};
  const customers = Array.isArray(base.customers)
    ? base.customers
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry) => (Array.isArray(entry.bills) ? entry : { ...entry, bills: [] }))
    : [];
  return { ...base, customers };
}

// The caller owns the clock: anything that is not a usable Date
// reads as no day (zero summary), never a throw.
function safeReferenceDate(referenceDate) {
  return referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : null;
}

export function calculateFieldRecoveryToday(state, referenceDate, storage = null) {
  const refDate = safeReferenceDate(referenceDate);
  const cleanState = safeState(state);
  let today = '';
  try { today = refDate ? (formatDateYmd(refDate) || '') : ''; } catch { today = ''; }
  const summary = {
    today,
    todayCollectedCents: 0,
    todayPaymentCount: 0,
    customersVisitedCount: 0,
    pendingCustomersCount: 0,
    pendingDuesCents: 0,
    operatorTargetCents: null,
    targetCents: 0,
    targetSource: 'pending',
    progressPct: 0,
    remainingCents: 0,
    targetReached: false,
  };
  if (!today) return summary;

  // Collected and payment count come from the today card itself, so
  // this card and the today card always agree on the same day.
  const todayCard = calculateDashboardTodayCard(cleanState, refDate);
  summary.todayCollectedCents = safeCents(todayCard.todayCollectedCents);
  summary.todayPaymentCount = safeCount(todayCard.todayPaymentCount);

  // Customers visited is the one new figure: distinct customers
  // among today's receipts, from the same daily closing summary the
  // today card sums. A customer with two receipts today counts once;
  // a receipt with no customer id counts for nobody. Voided receipts
  // and archived customers never appear in the summary's receipts.
  const daily = calculateDailyClosingSummary(cleanState, refDate, { selectedDate: today });
  const receipts = Array.isArray(daily.receipts) ? daily.receipts : [];
  const visited = new Set();
  for (const receipt of receipts) {
    const customerId = visitedId(receipt?.customerId);
    if (customerId) visited.add(customerId);
  }
  summary.customersVisitedCount = visited.size;

  // Pending customers and pending dues come from the QC picker pool,
  // so the card's pending count always agrees with the picker.
  const pending = getPendingCollectionCustomers(cleanState, '', 'all-dues', refDate);
  summary.pendingCustomersCount = pending.length;
  summary.pendingDuesCents = pending.reduce((sum, entry) => sum + toCents(entry?.totalDues), 0);

  // The target: the operator-set day target when one is set for
  // today, otherwise today's pending dues at day start (pending now
  // plus collected today — see the module header).
  let operatorTarget = null;
  try { operatorTarget = getDayTarget(storage, today).amount; } catch { operatorTarget = null; }
  const operatorNum = plainNumber(operatorTarget);
  summary.operatorTargetCents = operatorNum === null || operatorNum <= 0
    ? null
    : Math.round(operatorNum * 100);
  if (summary.operatorTargetCents !== null) {
    summary.targetSource = 'operator';
    summary.targetCents = summary.operatorTargetCents;
  } else {
    summary.targetSource = 'pending';
    summary.targetCents = summary.pendingDuesCents + summary.todayCollectedCents;
  }

  // Progress and remaining follow the daily-target-progress rule:
  // capped at 100%, remaining never negative.
  summary.progressPct = summary.targetCents > 0
    ? Math.min(100, Math.round((summary.todayCollectedCents / summary.targetCents) * 100))
    : 0;
  summary.remainingCents = Math.max(summary.targetCents - summary.todayCollectedCents, 0);
  summary.targetReached = summary.targetCents > 0 && summary.todayCollectedCents >= summary.targetCents;
  return summary;
}

/**
 * Renders the field recovery card's figures into the billing
 * dashboard. The card is found by class and its fields by class —
 * no element ids are introduced.
 *
 * @param {Document} doc - The host page for the card
 * @param {Object} summary - Output of calculateFieldRecoveryToday
 */
export function renderFieldRecoveryTodayCard(doc, summary) {
  if (!doc || !summary || typeof summary !== 'object') return;
  let card = null;
  try { card = doc.querySelector('.qc5-field-recovery-card'); } catch { return; }
  if (!card) return;
  const collectedCents = safeCents(summary.todayCollectedCents);
  const targetCents = safeCents(summary.targetCents);
  const remainingCents = safeCents(summary.remainingCents);
  const setText = (selector, value) => {
    try {
      const el = card.querySelector(selector);
      if (el) el.textContent = value;
    } catch { /* a damaged node never breaks the card */ }
  };
  setText('.qc5-recovered', formatPKR(collectedCents / 100));
  setText('.qc5-target', formatPKR(targetCents / 100));
  setText('.qc5-target-source', summary.targetSource === 'operator'
    ? t('qc5_target_source_operator')
    : t('qc5_target_source_pending'));
  setText('.qc5-payments', String(safeCount(summary.todayPaymentCount)));
  setText('.qc5-visited', String(safeCount(summary.customersVisitedCount)));
  setText('.qc5-remaining', formatPKR(remainingCents / 100));
  setText('.qc5-pending', String(safeCount(summary.pendingCustomersCount)));
  const pct = Math.max(0, Math.min(100, safeCount(summary.progressPct)));
  try {
    const fill = card.querySelector('.qc5-progress-fill');
    if (fill && fill.style) fill.style.width = `${pct}%`;
    const track = card.querySelector('.qc5-progress-track');
    if (track && typeof track.setAttribute === 'function') track.setAttribute('aria-valuenow', String(pct));
  } catch { /* progress decoration never breaks the figures */ }
  setText('.qc5-progress-text', targetCents <= 0
    ? t('qc5_nothing_pending')
    : t('qc5_progress_text', null, {
      collected: formatPKR(collectedCents / 100),
      target: formatPKR(targetCents / 100),
      pct: String(pct),
    }));
}
