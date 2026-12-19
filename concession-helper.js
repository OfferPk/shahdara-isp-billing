// SISP-30: Outage-Linked Bill Concession (Reaayat) Calculator & Dispute Guard.
//
// Problem: subscribers with multi-hour / multi-day fiber cuts (logged in the
// SISP-15 complaint register, summarized by SISP-16 downtime analytics) ask
// collectors for a bill discount, and collectors guess the number. This module
// computes the suggestion from logged downtime only — it never invents hours
// and never touches SISP-2 cycle math or SISP-16 analytics math.
//
// Formula (spec): suggested concession = round((packageRate / 720) * downtimeHours),
// where 720 = 30 days x 24 hours in a billing month. A customer is eligible
// when the month's logged downtime meets the threshold (default >= 12 hours).
//
// Dispute Guard: a concession is a bill field (concessionAmount +
// concessionReason + concessionAppliedAt), never a silent price edit. Applying
// SETS the amount (never adds to an existing one, so re-applying cannot stack),
// clamps it to the bill's gross amount (dueAmount + lateFee, never negative),
// and is recorded in the bill's amountHistory by core.js. Removing it clears
// the fields; the bill amount itself is never rewritten.
//
// All helpers are pure except buildConcessionSuggestion's reads of the passed
// complaints list. Tests use synthetic data only.
//
// SISP-181 adds buildUptimeConcessionSuggestion: the identical suggestion
// computation fed from uptime-tracking's recorded offline periods instead of
// the complaint register, so Quick Collect can fill the concession box from
// the customer's exact calendar-month offline hours.

import { formatPKR } from './core.js';
import { buildCustomerDowntimeSummary } from './downtime-analytics.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { buildMonthlyUptime } from './uptime-tracking.js';
import { roundedAmountFor } from './bill-rounding-helper.js';

/** Downtime hours in a billed month at/above which a concession is suggested. */
export const CONCESSION_THRESHOLD_HOURS = 12;
/** Hours in a billing month used for the pro-rata formula (30 days x 24h). */
export const CONCESSION_HOURS_PER_MONTH = 720;

// A money/hours figure is a plain decimal only: Urdu/Arabic-Indic/fullwidth
// digits and grouped thousands are read as the operator wrote them, while
// bool/hex/exponent/array coercions (true -> 1, '0x10' -> 16, [500] -> 500)
// are refused instead of silently becoming a raayat figure.
function plainConcessionNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER ? value + 0 : null;
  }
  if (typeof value !== 'string') return null;
  let clean = value
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
  if (clean.includes(',')) {
    if (!/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(clean)) return null;
    clean = clean.replace(/,/g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) && Math.abs(parsed) <= Number.MAX_SAFE_INTEGER ? parsed : null;
}

const positiveNumber = (value) => {
  const n = plainConcessionNumber(value);
  return n !== null && n > 0 ? n : null;
};

const CONCESSION_PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'none', 'undefined', 'not set']);

// A bill month is YYYY-MM; Urdu-digit months fold to it, a placeholder or
// damaged month is no month at all (never handed to a summary that throws).
function normalizeConcessionMonth(value) {
  if (typeof value !== 'string') return '';
  const clean = value
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
  const match = /^(\d{4})-(\d{2})$/.exec(clean);
  if (!match || Number(match[1]) < 1) return '';
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? clean : '';
}

function cleanConcessionReason(value) {
  if (typeof value !== 'string') return '';
  const clean = value
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return CONCESSION_PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}

/** Clamp a concession amount to a finite, non-negative, 2-decimal number. */
export function sanitizeConcessionAmount(value) {
  const n = plainConcessionNumber(value);
  if (n === null || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Pro-rata concession for a package rate and logged downtime hours.
 * Returns 0 for missing, zero or negative inputs — never a negative number.
 */
export function concessionAmountFor(packageRate, downtimeHours) {
  const rate = positiveNumber(packageRate);
  const hours = plainConcessionNumber(downtimeHours);
  if (rate === null || hours === null || hours <= 0) return 0;
  // A raayat can never exceed the package price itself: downtime past the
  // 720-hour billing month caps at the full rate, never above it.
  const cappedHours = Math.min(hours, CONCESSION_HOURS_PER_MONTH);
  return Math.min(Math.round(rate), Math.round((rate / CONCESSION_HOURS_PER_MONTH) * cappedHours));
}

/** Audit reason stored on the bill, e.g. "Outage Reaayat: 72h offline". */
export function concessionReasonFor(downtimeHours) {
  const hours = plainConcessionNumber(downtimeHours);
  const shown = hours !== null && hours > 0 ? Math.round(hours * 100) / 100 : 0;
  return `Outage Reaayat: ${shown}h offline`;
}

/**
 * Pure suggestion from a package rate + downtime hours. Eligible only at or
 * above the threshold; below it the suggested amount is still computed for
 * display but eligible is false and no apply button should render.
 */
export function suggestConcession({ packageRate = null, downtimeHours = 0, thresholdHours = CONCESSION_THRESHOLD_HOURS } = {}) {
  const hours = plainConcessionNumber(downtimeHours);
  const safeHours = hours !== null && hours > 0 ? hours : 0;
  const rate = positiveNumber(packageRate);
  const parsedThreshold = plainConcessionNumber(thresholdHours);
  const threshold = parsedThreshold !== null && parsedThreshold > 0
    ? parsedThreshold
    : CONCESSION_THRESHOLD_HOURS;
  const suggestedAmount = rate === null ? 0 : concessionAmountFor(rate, safeHours);
  const eligible = safeHours >= threshold && suggestedAmount > 0;
  return {
    eligible,
    downtimeHours: safeHours,
    packageRate: rate,
    thresholdHours: threshold,
    suggestedAmount,
    reason: eligible ? concessionReasonFor(safeHours) : ''
  };
}

/**
 * Full suggestion for one bill: downtime from SISP-16 (complaints in the
 * bill's month only), rate from the SISP-2 price-schedule rule, falling back
 * to the bill's own due amount when no price-schedule entry applies.
 * Returns the stored concession alongside, so callers can render the applied
 * state instead of a second suggestion.
 */
export function buildConcessionSuggestion(customer, bill, complaints, { thresholdHours = CONCESSION_THRESHOLD_HOURS } = {}) {
  const month = normalizeConcessionMonth(bill?.month);
  if (!customer || typeof customer !== 'object' || !bill || typeof bill !== 'object' || !month) {
    return { ...suggestConcession({ packageRate: null, downtimeHours: 0, thresholdHours }), month, customerId: customer?.id ?? null, existingAmount: sanitizeConcessionAmount(bill?.concessionAmount), existingReason: cleanConcessionReason(bill?.concessionReason), alreadyApplied: sanitizeConcessionAmount(bill?.concessionAmount) > 0 };
  }
  const summary = buildCustomerDowntimeSummary(Array.isArray(complaints) ? complaints : [], customer.id, month);
  const scheduled = applicablePriceForMonth(customer, month);
  const fallback = positiveNumber(bill.dueAmount);
  const suggestion = suggestConcession({ packageRate: scheduled ?? fallback, downtimeHours: summary.totalDowntime, thresholdHours });
  const existingAmount = sanitizeConcessionAmount(bill.concessionAmount);
  return {
    ...suggestion,
    month,
    customerId: customer.id,
    complaintCount: summary.complaintCount,
    existingAmount,
    existingReason: cleanConcessionReason(bill.concessionReason),
    alreadyApplied: existingAmount > 0
  };
}

/**
 * SISP-181 bridge: the SAME suggestion computation as
 * buildConcessionSuggestion (same pro-rata formula, same >= 12h threshold,
 * same price-schedule rate with the bill's due amount as fallback), but the
 * downtime hours come from uptime-tracking's exact calendar-month offline
 * total (buildMonthlyUptime: recorded offline periods UNIONED with the
 * service-status history, double-recorded periods counted once) instead of
 * the SISP-16 complaint-register downtime. There is deliberately no second
 * formula here: the hours are fed into suggestConcession untouched, so the
 * two sources can never drift apart mathematically.
 *
 * The offline minutes are exact; the hours handed to the shared formula are
 * rounded to 2 decimals so the stamped audit reason stays readable
 * (e.g. 54h, 54.5h). Pure: reads the customer record, stamps nothing.
 */
export function buildUptimeConcessionSuggestion(customer, bill, { thresholdHours = CONCESSION_THRESHOLD_HOURS, referenceDate = new Date() } = {}) {
  const month = normalizeConcessionMonth(bill?.month);
  if (!customer || typeof customer !== 'object' || !bill || typeof bill !== 'object' || !month) {
    return { ...suggestConcession({ packageRate: null, downtimeHours: 0, thresholdHours }), month, customerId: customer?.id ?? null, existingAmount: sanitizeConcessionAmount(bill?.concessionAmount), existingReason: cleanConcessionReason(bill?.concessionReason), alreadyApplied: sanitizeConcessionAmount(bill?.concessionAmount) > 0, offlineMinutes: 0, source: 'uptime' };
  }
  const safeReference = referenceDate instanceof Date && Number.isFinite(referenceDate.getTime()) ? referenceDate : new Date();
  const uptime = buildMonthlyUptime(customer, month, safeReference);
  const offlineMinutes = plainConcessionNumber(uptime?.offlineMinutes);
  const downtimeHours = Math.round(((offlineMinutes !== null && offlineMinutes > 0 ? offlineMinutes : 0) / 60) * 100) / 100;
  const scheduled = applicablePriceForMonth(customer, month);
  const fallback = positiveNumber(bill.dueAmount);
  const suggestion = suggestConcession({ packageRate: scheduled ?? fallback, downtimeHours, thresholdHours });
  const existingAmount = sanitizeConcessionAmount(bill.concessionAmount);
  return {
    ...suggestion,
    month,
    customerId: customer.id,
    offlineMinutes: offlineMinutes !== null && offlineMinutes > 0 ? offlineMinutes : 0,
    source: 'uptime',
    existingAmount,
    existingReason: cleanConcessionReason(bill.concessionReason),
    alreadyApplied: existingAmount > 0
  };
}

/**
 * Net due after a concession. Never increases the due and never goes below
 * zero — the guard that makes a concession a reduction only.
 */
export function netDueAfterConcession(netDue, concessionAmount) {
  const due = plainConcessionNumber(netDue);
  const safeDue = due !== null && due > 0 ? due : 0;
  return Math.max(0, Math.round((safeDue - sanitizeConcessionAmount(concessionAmount)) * 100) / 100);
}

/**
 * SISP-131: apply the operator's [Round to Rs. 50] toggle to a
 * suggestion. Returns the suggestion with suggestedAmount replaced by
 * the rounded figure, the original kept as rawSuggestedAmount, and the
 * audit tag (or null) as rounding — ready to hand to
 * applyConcessionToBill. With the toggle off (the default) the
 * suggestion is returned unchanged apart from the two bookkeeping
 * fields, so callers can route every apply through here safely.
 */
export function roundedConcessionSuggestion(suggestion, { enabled = false, mode = 'nearest' } = {}) {
  if (!suggestion || typeof suggestion !== 'object' || Array.isArray(suggestion)) return suggestion;
  const raw = sanitizeConcessionAmount(suggestion.suggestedAmount);
  const cleanMode = typeof mode === 'string' && ['nearest', 'down', 'exact'].includes(mode.trim().toLowerCase())
    ? mode.trim().toLowerCase()
    : 'nearest';
  const { amount, rounding } = roundedAmountFor(raw, { enabled: enabled === true, mode: cleanMode });
  return { ...suggestion, rawSuggestedAmount: raw, suggestedAmount: amount, rounding };
}

/** Exact badge text required by the spec for the Collect / Profile surfaces. */
export function concessionBadgeText(suggestion) {
  const parsedHours = plainConcessionNumber(suggestion?.downtimeHours);
  const hours = parsedHours !== null && parsedHours > 0 ? Math.round(parsedHours * 100) / 100 : 0;
  const amount = sanitizeConcessionAmount(suggestion?.suggestedAmount);
  return `Monthly Downtime: ${hours} hrs • Suggested Pro-Rata Concession: ${formatPKR(amount)}`;
}
