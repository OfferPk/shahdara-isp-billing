/*
 * QC-6 — Collection insights card: one card on the main dashboard,
 * right after the QC-5 Today's Field Recovery card, showing the three
 * collection-insight figures the audit found missing:
 *
 * 1. Collection success rate — ONE named rate, collected ÷ billed
 *    for the current month. It is the area-collections overall rate
 *    (dashboard-area-collections.js), reused here, not re-derived:
 *    the card reads summary.totalBilled / totalCollected /
 *    overallCollectionRate from calculateAreaWiseCollections, so the
 *    rate on this card can never disagree with the area-collections
 *    surface on the same fixture. Billed is this month's bills;
 *    collected is every payment dated this month, including old-
 *    balance receipts — so the rate can honestly exceed 100% when
 *    old balances are paid. The existing area-collections rule is
 *    kept: billed 0 with collections reads 100%. One display rule is
 *    added here only: billed 0 AND collected 0 reads no rate at all
 *    (an em dash), never a guessed 0% or 100%. The area-collections
 *    summary rounds its totals to whole rupees (3300.50 reads as
 *    3301 there), so the card's "Collected X of Y billed" line shows
 *    the same whole-rupee figures the area-collections surface
 *    shows — the ratio on the card always matches its rate.
 * 2. Average collected per visit — today's collected ÷ the distinct
 *    customers visited today. Both figures come from the same daily-
 *    closing receipts the today card and the QC-5 card already use
 *    (calculateDashboardTodayCard for the collected amount,
 *    calculateDailyClosingSummary receipts for the visited
 *    customers), so this average can never disagree with either card.
 *    A customer with two receipts today counts as one visit. A day
 *    with no visits reads no average, never a guessed zero.
 * 3. Day-over-day recovery — today's collected vs yesterday's
 *    collected, from the same daily-closing source (the summary is
 *    asked for yesterday's date, one day back from the caller's
 *    reference date). When yesterday had no receipts at all, the
 *    card says so plainly ("No collections yesterday") and shows no
 *    change — a missing yesterday is never zero-filled into a
 *    fabricated percent. When yesterday did have receipts, the change
 *    is shown in PKR with its percent, including a real −100% when
 *    today is empty.
 *
 * The audit's "+ prior-days trend" (a multi-day trend line) is
 * deliberately NOT built here: the brief's three figures are the
 * whole surface, and a trend needs a longer window than today vs
 * yesterday. Nothing here invents a figure, a target, or a store.
 *
 * Pure: the caller owns the clock (referenceDate) and the state.
 * Yesterday is computed by shifting the caller's date, never by
 * reading the clock. This module never touches storage directly,
 * never mutates its inputs, and never edits a bill, a payment, or
 * a customer.
 */

import { calculateDashboardTodayCard } from './dashboard-today-card.js';
import { calculateDailyClosingSummary, formatDateYmd } from './dashboard-daily-closing.js';
import { calculateAreaWiseCollections } from './dashboard-area-collections.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';


// QC insights batch: figures plain-parse and stay finite — Urdu digits
// fold in, booleans/hex/exponent spellings refuse, and a garbage figure
// reads as no figure (null/em dash), never NaN/Infinity on the card.
function foldDigits(value) {
  return String(value).replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}
function parsePlainAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value.trim()).replace(/٫/g, '.').replace(/[,٬\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? n : null;
}
function finiteCents(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0;
}
function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function safeCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
// Dues collection batch: a visited customer is a real identity —
// Urdu/fullwidth digits fold, padding/zero-width/bidi marks strip,
// and placeholder spellings never count as a visit.
const PLACEHOLDER_IDS = new Set(['null', 'undefined', 'nan', 'none', '-', '__proto__', 'constructor']);
function normalizedVisitId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const folded = foldDigits(String(value)).replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '').trim();
  return PLACEHOLDER_IDS.has(folded.toLowerCase()) ? '' : folded;
}

function toCents(rupees) {
  const parsed = parsePlainAmount(rupees);
  return parsed === null ? 0 : Math.round(parsed * 100);
}

/**
 * Calculates the collection-insights figures for one day.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The day to report on (required; the
 *   caller owns the clock, this module never reads it)
 * @returns {Object} { today, month, successRatePct, monthBilledCents,
 *   monthCollectedCents, avgPerVisitCents, customersVisitedCount,
 *   todayCollectedCents, todayPaymentCount, yesterday,
 *   yesterdayCollectedCents, yesterdayPaymentCount, hasYesterdayData,
 *   dayOverDayChangeCents, dayOverDayChangePct } — money in integer
 *   cents; the three "no data" figures are null, never a guessed 0
 */
export function calculateCollectionInsights(state, referenceDate) {
  let safeState = { customers: [] };
  try {
    if (state && typeof state === 'object' && !Array.isArray(state)) {
      safeState = { ...state, customers: Array.isArray(state.customers) ? state.customers : [] };
    }
  } catch {
    safeState = { customers: [] };
  }
  const today = referenceDate instanceof Date ? formatDateYmd(referenceDate) : '';
  const summary = {
    today,
    month: today ? today.slice(0, 7) : '',
    successRatePct: null,
    monthBilledCents: 0,
    monthCollectedCents: 0,
    avgPerVisitCents: null,
    customersVisitedCount: 0,
    todayCollectedCents: 0,
    todayPaymentCount: 0,
    yesterday: '',
    yesterdayCollectedCents: 0,
    yesterdayPaymentCount: 0,
    hasYesterdayData: false,
    dayOverDayChangeCents: null,
    dayOverDayChangePct: null,
  };
  if (!today) return summary;

  // Today: the same source as the today card and the QC-5 card, so
  // the collected figure and the visited count always agree with
  // both. The today card sums the daily-closing receipts; the
  // visited count is the distinct customers among those receipts.
  const todayCard = calculateDashboardTodayCard(safeState, referenceDate);
  summary.todayCollectedCents = finiteCents(todayCard.todayCollectedCents);
  summary.todayPaymentCount = safeCount(todayCard.todayPaymentCount);
  const daily = calculateDailyClosingSummary(safeState, referenceDate, { selectedDate: today });
  const visited = new Set();
  for (const receipt of (Array.isArray(daily.receipts) ? daily.receipts : [])) {
    let customerId = '';
    try { customerId = normalizedVisitId(receipt?.customerId); } catch { customerId = ''; }
    if (customerId !== '') visited.add(customerId);
  }
  summary.customersVisitedCount = visited.size;
  summary.avgPerVisitCents = visited.size > 0
    ? Math.round(summary.todayCollectedCents / visited.size)
    : null;

  // Yesterday: the same daily-closing source, asked for one day back.
  // The date is shifted from the caller's reference date — the clock
  // is never read here.
  const yesterdayDate = new Date(referenceDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = formatDateYmd(yesterdayDate);
  summary.yesterday = yesterday;
  const yesterdayDaily = calculateDailyClosingSummary(safeState, yesterdayDate, { selectedDate: yesterday });
  const yesterdayReceipts = Array.isArray(yesterdayDaily.receipts) ? yesterdayDaily.receipts : [];
  summary.yesterdayCollectedCents = yesterdayReceipts.reduce((sum, receipt) => sum + toCents(receipt?.amount), 0);
  summary.yesterdayPaymentCount = safeCount(yesterdayDaily.todayCount);
  summary.hasYesterdayData = summary.yesterdayPaymentCount > 0;
  if (summary.hasYesterdayData && summary.yesterdayCollectedCents > 0) {
    summary.dayOverDayChangeCents = summary.todayCollectedCents - summary.yesterdayCollectedCents;
    summary.dayOverDayChangePct = Math.round(
      (summary.dayOverDayChangeCents / summary.yesterdayCollectedCents) * 100,
    );
  }

  // Success rate: this month, collected ÷ billed, from the
  // area-collections summary — the same definition and the same
  // numbers the area-collections surface already shows.
  const area = calculateAreaWiseCollections(safeState, { month: summary.month, referenceDate });
  summary.monthBilledCents = Math.max(0, toCents(area?.summary?.totalBilled));
  summary.monthCollectedCents = Math.max(0, toCents(area?.summary?.totalCollected));
  const areaRate = finiteOrNull(area?.summary?.overallCollectionRate);
  summary.successRatePct = (summary.monthBilledCents === 0 && summary.monthCollectedCents === 0)
    || areaRate === null || areaRate < 0
    ? null
    : areaRate;
  return summary;
}

/**
 * Renders the collection-insights card's figures into the billing
 * dashboard. The card is found by class and its fields by class —
 * no element ids are introduced.
 *
 * @param {Document} doc - The host page for the card
 * @param {Object} summary - Output of calculateCollectionInsights
 */
export function renderCollectionInsightsCard(doc, summary) {
  if (!doc || !summary) return;
  const card = doc.querySelector('.qc6-collection-insights-card');
  if (!card) return;
  const setText = (selector, value) => {
    const el = card.querySelector(selector);
    if (el) el.textContent = value;
  };
  const rawRate = finiteOrNull(summary.successRatePct);
  const rate = rawRate !== null && rawRate >= 0 ? rawRate : null;
  setText('.qc6-rate', rate === null ? '—' : `${rate}%`);
  setText('.qc6-rate-detail', rate === null
    ? t('qc6_no_rate')
    : t('qc6_rate_detail', null, {
      collected: formatPKR(Math.max(0, finiteCents(summary.monthCollectedCents)) / 100),
      billed: formatPKR(Math.max(0, finiteCents(summary.monthBilledCents)) / 100),
    }));
  const rawAvg = finiteOrNull(summary.avgPerVisitCents);
  const avg = rawAvg !== null && rawAvg >= 0 ? rawAvg : null;
  setText('.qc6-avg', avg === null ? '—' : formatPKR(avg / 100));
  const visitedCount = safeCount(summary.customersVisitedCount);
  setText('.qc6-avg-sub', visitedCount > 0
    ? t('qc6_avg_sub', null, { count: String(visitedCount) })
    : t('qc6_no_visits'));
  const changeCents = finiteOrNull(summary.dayOverDayChangeCents);
  const changePct = finiteOrNull(summary.dayOverDayChangePct);
  if (!summary.hasYesterdayData || changeCents === null || changePct === null) {
    setText('.qc6-dod', '—');
    setText('.qc6-dod-badge', '');
    setText('.qc6-dod-sub', summary.hasYesterdayData
      ? t('qc6_dod_sub', null, {
        today: formatPKR(finiteCents(summary.todayCollectedCents) / 100),
        yesterday: formatPKR(finiteCents(summary.yesterdayCollectedCents) / 100),
      })
      : t('qc6_no_yesterday'));
  } else {
    const pct = changePct;
    const signedPct = (pct > 0 ? '+' : '') + String(pct);
    // Collect Tab polish: the percent leaves the nowrap value (it
    // clipped to "(+18...") and becomes a compact green badge under
    // it, so the percent never truncates.
    setText('.qc6-dod', formatPKR(changeCents / 100));
    setText('.qc6-dod-badge', `${signedPct}%`);
    setText('.qc6-dod-sub', t('qc6_dod_sub', null, {
      today: formatPKR(finiteCents(summary.todayCollectedCents) / 100),
      yesterday: formatPKR(finiteCents(summary.yesterdayCollectedCents) / 100),
    }));
  }
}
