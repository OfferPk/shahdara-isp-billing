/**
 * defaulter-risk-segment.js — SISP-159: First-Time Late vs. Chronic
 * Defaulter Risk Segmentation (ڈیفالٹر درجہ بندی).
 *
 * Classifies subscribers who owe money into three outreach segments so the
 * owner talks to each defaulter in the right tone:
 *
 *   🟢 'polite'   — Polite Reminder: first-time late AND a reliable waada
 *                   history (reliability >= 80).
 *   🟡 'standard' — Standard Follow-Up: owes money, but neither chronic
 *                   nor a clean first-timer.
 *   🔴 'chronic'  — High-Risk / Chronic: 2+ months of arrears OR at least
 *                   one broken waada. Chronic wins over polite, always.
 *
 * Everything here is a PURE DERIVATION over recorded data — the module
 * never writes to the ledger, never stores a segment, and never sends
 * anything. Segments are recomputed from the same allocation-engine
 * per-month summaries the reminder queue (reminder-queue.js
 * getCustomerOutstandingDues) and the Top Defaulters list
 * (dashboard-top-defaulters.js) already read, so a segment can never
 * disagree with the dues figure shown next to it.
 *
 * POPULATION: active (non-archived), non-FREE customers whose total
 * engine-derived outstanding is > 0. FREE connections never owe anything
 * (owner rule) and archived records are history, not outreach targets.
 *
 * WAADA OUTCOMES + RELIABILITY: the kept/broken counting comes from
 * SISP-98's canonical computeWaadaScore(customer, outstanding, todayStr)
 * in waada-queue.js. This phase was originally built with a deliberate
 * local mirror, `deriveWaadaOutcomes`, implementing SISP-98's derivation
 * EXACTLY as specified there:
 *   kept   — a non-voided payment carrying a SISP-34 `clearedWaada` stamp
 *            whose payment date is on/before the stamped promise date.
 *   broken — a stamped payment dated AFTER the stamped promise date,
 *            PLUS 1 when the customer's live promise tier
 *            (getWaadaTier) is 'broken' right now.
 *   total  — kept + broken.
 * At the SISP-159 merge (SISP-98 already on main) the mirror was deleted
 * and replaced by the canonical call, exactly as planned — the two were
 * verified behaviour-identical ({ kept, broken, total }) on the phase's
 * own fixtures before the swap, so nothing else here changed.
 *
 * RELIABILITY CONVERSION (this phase's own definition, stated openly):
 * SISP-98 returns counts only, so the percentage the segmentation rule
 * needs is defined here as
 *   reliability = total === 0 ? 100 : Math.round((kept / total) * 100)
 * A customer with no recorded waada resolution has no evidence of
 * unreliability, hence 100. Note the interplay with precedence: any
 * broken waada (broken >= 1) already forces 🔴 chronic, so in live data
 * the >= 80 test only ever decides between 🟢 and 🟡 for customers whose
 * record is all-kept resolutions (reliability 100) — the 79/80 boundary
 * is still pinned on the pure classifier, whose inputs are explicit.
 *
 * TEMPLATE AUTO-SELECTION: each segment maps to tones that already ship.
 * - Reminder-queue flow (form-validation.js template types):
 *     polite → 'due', standard → 'overdue', chronic → 'disconnection'.
 * - WhatsApp Template Studio (whatsapp-templates.js ids; the picker
 *   pre-selects by ID, so owner customizations saved in the studio ride
 *   along untouched):
 *     polite → 'politeReminder', standard → 'billGenerated',
 *     chronic → 'brokenWaada' when a broken waada exists, else
 *     'billGenerated' (the studio ships no generic firm/disconnection
 *     template — stated honestly rather than faked).
 * Selection only PRE-SELECTS in the existing pickers; the owner can
 * override, and sending stays the owner's wa.me tap, as always.
 */

import { calculatePaymentAllocations } from './core.js';
import {
  computeWaadaScore,
  getWaadaTodayString
} from './waada-queue.js';
import { t } from './nav-language.js';

export const DEFAULTER_SEGMENTS = Object.freeze({
  POLITE: 'polite',
  STANDARD: 'standard',
  CHRONIC: 'chronic'
});

const SEGMENT_EMOJI = Object.freeze({
  polite: '🟢',
  standard: '🟡',
  chronic: '🔴'
});

const SEGMENT_BADGE_CLASS = Object.freeze({
  polite: 'badge-healthy',
  standard: 'badge-warning',
  chronic: 'badge-danger'
});

/**
 * Reliability percentage for the segmentation rule (see header):
 * no recorded resolutions → 100 (no evidence of unreliability).
 */
const foldDigits = (s) => String(s).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
const cleanText = (v) => (typeof v === 'string' ? v.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// A month key as stored may carry Urdu/fullwidth digits, zero-width
// marks, or a full date ('2026-12-01'); all fold to 'YYYY-MM'. Year
// 0000 and impossible days are refused, never guessed.
const monthKey = (v) => {
  const s = foldDigits(cleanText(v)).replace(/[/.]/g, '-');
  const m = /^(\d{4})-(0[1-9]|1[0-2])(?:-(\d{2}))?$/.exec(s);
  if (!m || Number(m[1]) < 1) return '';
  if (m[3] !== undefined && (Number(m[3]) < 1 || Number(m[3]) > DAYS_IN_MONTH[Number(m[2]) - 1])) return '';
  return `${m[1]}-${m[2]}`;
};
// Counts are numbers only (a string count is sanitised to zero, the
// pinned classifier contract); booleans are never a count.
const safeCount = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0);
const flagOn = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', 'y', 'on', '1'].includes(cleanText(v).toLowerCase()));
const safeGet = (o, k) => { try { return o?.[k]; } catch { return undefined; } };
// Deleted/cancelled/archived/opt-out records are history, not outreach.
const isGone = (o) => {
  if (!o || typeof o !== 'object') return false;
  if (flagOn(safeGet(o, 'deleted')) || flagOn(safeGet(o, 'cancelled')) || flagOn(safeGet(o, 'canceled')) || flagOn(safeGet(o, 'archived')) || flagOn(safeGet(o, 'optOut')) || flagOn(safeGet(o, 'optedOut')) || flagOn(safeGet(o, 'isDeleted'))) return true;
  // Both fields are read: a placeholder/active status must never hide
  // a deleted state behind it (and the reverse).
  const gone = ['deleted', 'cancelled', 'canceled', 'archived', 'opt-out', 'optout', 'disconnected', 'removed', 'inactive', 'voided', 'void'];
  return [safeGet(o, 'status'), safeGet(o, 'state')].some((v) => gone.includes(cleanText(v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!]+$/, '')));
};
const amountRupees = (v) => {
  let n = null;
  if (typeof v === 'number' && Number.isFinite(v)) n = v;
  else if (typeof v === 'string') { const s = foldDigits(cleanText(v)).replace(/٬/g, ',').replace(/٫/g, '.').replace(/,/g, '').replace(/^(?:rs\.?|pkr)\s*/i, ''); if (/^[+]?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(s)) n = Number(s); }
  return n;
};
// A fractional cent (10.999) is refused, never rounded up into a due;
// grouped and fullwidth/Urdu-digit amounts are read as written.
const amountCents = (v) => { const n = amountRupees(v); if (n === null) return null; const raw = n * 100; const c = Math.round(raw); if (Math.abs(raw - c) > 1e-6) return null; return c > 0 && Number.isSafeInteger(c) ? c : null; };
const balanceCents = (v) => { let n = null; if (typeof v === 'number' && Number.isFinite(v)) n = v; else if (typeof v === 'string') { const s = foldDigits(cleanText(v)).replace(/,/g, ''); if (/^-?\d+$/.test(s)) n = Number(s); } if (n === null) return null; const c = Math.round(n); return c > 0 && Number.isSafeInteger(c) ? c : null; };
// Segment ids may arrive cased/spaced/zero-width from stored state.
const normalizeSegment = (v) => {
  const s = cleanText(typeof v === 'object' && v !== null ? safeGet(v, 'segment') : v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!]+$/, '');
  if (Object.prototype.hasOwnProperty.call(SEGMENT_BADGE_CLASS, s)) return s;
  const synonyms = { 'high-risk': 'chronic', 'high': 'chronic', 'risky': 'chronic', 'first-time-late': 'polite', 'first-late': 'polite', 'normal': 'standard', 'follow-up': 'standard' };
  return Object.prototype.hasOwnProperty.call(synonyms, s) ? synonyms[s] : '';
};
// Today may be Urdu-digit or a datetime; fold to its calendar date so
// the waada score and first-late month read the same day.
const normalizeToday = (v) => {
  const s = foldDigits(cleanText(v));
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/.exec(s);
  return m && monthKey(m[1]) ? m[1] : (typeof v === 'string' ? v.trim() : v);
};
export function waadaReliabilityScore(outcomes) {
  const total = safeCount(safeGet(outcomes, 'total'));
  const kept = Math.min(total, safeCount(safeGet(outcomes, 'kept')));
  if (!(total > 0)) return 100;
  return Math.round((kept / total) * 100);
}

/**
 * First-time-late test: at least one unpaid month, NO unpaid month before
 * the current cycle month, and no broken waada ever. Pure.
 */
export function computeFirstLate(unpaidMonths, currentMonth, brokenWaada) {
  if (safeCount(brokenWaada) > 0) return false;
  const months = [...new Set((Array.isArray(unpaidMonths) ? unpaidMonths : []).map(monthKey).filter(Boolean))];
  const current = monthKey(currentMonth);
  if (months.length === 0 || !current) return false;
  return months.every(month => month >= current);
}

/**
 * Derives every classifier input for one customer from real records.
 * monthsWithArrears / outstanding come from the allocation engine's
 * per-month summaries (allocations.forMonth), the identical source the
 * reminder queue and Top Defaulters read; when a month has no summary
 * (unpriced bill) the recorded dueAmount is used, mirroring
 * calculateTopDefaulters so the two surfaces always agree.
 * `allocations` may be supplied by callers that already computed it.
 */
export function deriveDefaulterInputs(customer, state, todayStr = getWaadaTodayString(), allocations = null) {
  const empty = {
    outstanding: 0,
    monthsWithArrears: 0,
    unpaidMonths: [],
    keptWaada: 0,
    brokenWaada: 0,
    waadaTotal: 0,
    reliability: 100,
    firstLate: false
  };
  if (!customer || typeof customer !== 'object') return empty;
  const stateCustomers = Array.isArray(safeGet(state, 'customers')) ? state.customers : [];
  const safeCustomers = stateCustomers
    .filter((c) => c && typeof c === 'object')
    .map((c) => {
      // Data-only copy: a throwing getter on one stored record must
      // never lose every customer's segment.
      const copy = {};
      for (const k of Object.keys(c)) { const v = safeGet(c, k); if (v !== undefined) copy[k] = v; }
      copy.bills = (Array.isArray(safeGet(c, 'bills')) ? c.bills : []).filter((b) => b && typeof b === 'object');
      return copy;
    });
  let allocs = allocations;
  if (!allocs) {
    try { allocs = calculatePaymentAllocations({ ...(state || {}), customers: safeCustomers }); }
    catch { allocs = null; }
  }
  const centsByMonth = new Map();
  for (const bill of Array.isArray(safeGet(customer, 'bills')) ? customer.bills : []) {
    if (!bill || typeof bill !== 'object' || isGone(bill)) continue;
    const key = monthKey(safeGet(bill, 'month'));
    if (!key) continue;
    let summary = null;
    try {
      summary = allocs && typeof allocs.forMonth === 'function'
        ? allocs.forMonth(safeGet(customer, 'id'), key)
        : null;
    } catch { summary = null; }
    const cents = balanceCents(safeGet(summary, 'balanceDueCents')) ?? (typeof safeGet(summary, 'balanceDueCents') === 'number' ? null : (amountCents(safeGet(bill, 'dueAmount')) ?? amountCents(safeGet(bill, 'amount'))));
    // A duplicated month row (hand-edited backup) counts once, and a
    // zero shadow row never hides the valid bill behind it.
    if (cents && cents > (centsByMonth.get(key) || 0)) centsByMonth.set(key, cents);
  }
  const unpaidMonths = [...centsByMonth.keys()].sort();
  const duesCents = [...centsByMonth.values()].reduce((sum, c) => sum + c, 0);
  // Exact paisa: Rs 1,500.50 owed is never rounded up to Rs 1,501.
  const outstanding = duesCents / 100;
  const today = normalizeToday(todayStr);
  let outcomes = { kept: 0, broken: 0, total: 0 };
  try { outcomes = computeWaadaScore(customer, outstanding, today) || outcomes; } catch { /* keep zeros */ }
  const currentMonth = typeof today === 'string' ? today.slice(0, 7) : '';
  return {
    outstanding,
    monthsWithArrears: unpaidMonths.length,
    unpaidMonths,
    keptWaada: safeCount(outcomes?.kept),
    brokenWaada: safeCount(outcomes?.broken),
    waadaTotal: safeCount(outcomes?.total),
    reliability: waadaReliabilityScore(outcomes),
    firstLate: computeFirstLate(unpaidMonths, currentMonth, outcomes.broken)
  };
}

/**
 * Pure classifier — the segmentation contract. `derived` carries
 * { monthsWithArrears, brokenWaada, reliability, firstLate }.
 * Precedence: 🔴 chronic (2+ months arrears OR any broken waada) beats
 * 🟢 polite (first-time late AND reliability >= 80, exactly 80 qualifies);
 * everything else is 🟡 standard. Reasons are stable machine keys the UI
 * maps to i18n labels.
 */
export function classifyDefaulter(customer, derived) {
  const monthsWithArrears = safeCount(safeGet(derived, 'monthsWithArrears'));
  const brokenWaada = safeCount(safeGet(derived, 'brokenWaada'));
  const rawReliability = safeGet(derived, 'reliability');
  const reliability = rawReliability === undefined ? 100
    : (typeof rawReliability === 'number' && Number.isFinite(rawReliability) ? Math.min(100, Math.max(0, rawReliability)) : 0);
  const firstLate = flagOn(safeGet(derived, 'firstLate'));
  const reasons = [];
  if (monthsWithArrears >= 2) reasons.push('two_plus_months_arrears');
  if (brokenWaada >= 1) reasons.push('broken_waada');
  if (reasons.length > 0) {
    return { segment: DEFAULTER_SEGMENTS.CHRONIC, reasons };
  }
  if (firstLate && reliability >= 80) {
    return {
      segment: DEFAULTER_SEGMENTS.POLITE,
      reasons: ['first_time_late', 'reliable_history']
    };
  }
  if (firstLate) reasons.push('first_time_late');
  if (reliability < 80) reasons.push('low_reliability');
  reasons.push('standard_follow_up');
  return { segment: DEFAULTER_SEGMENTS.STANDARD, reasons };
}

/**
 * Population gate + classification in one call. Returns null when the
 * customer is outside the segmentation population (archived, FREE, or no
 * engine-derived dues); otherwise { segment, reasons, derived }.
 */
export function classifyCustomerDefaulter(customer, state, todayStr = getWaadaTodayString(), allocations = null) {
  if (!customer || typeof customer !== 'object') return null;
  if (isGone(customer)) return null;
  if (flagOn(safeGet(customer, 'isFreeConnection'))) return null;
  const derived = deriveDefaulterInputs(customer, state, todayStr, allocations);
  if (!(derived.outstanding > 0)) return null;
  const { segment, reasons } = classifyDefaulter(customer, derived);
  return { segment, reasons, derived };
}

/**
 * Classification for callers that already hold a customer's unpaid-month
 * list and total outstanding (the Top Defaulters row builder) — same
 * outcomes/first-late/classifier pipeline as classifyCustomerDefaulter,
 * without re-running the allocation engine.
 */
export function classifyDefaulterFromMonths(customer, { outstanding = 0, unpaidMonths = [], todayStr = getWaadaTodayString() } = {}) {
  // Same population gate as classifyCustomerDefaulter: gone/free
  // records are history, never a defaulter segment.
  if (!customer || typeof customer !== 'object' || isGone(customer) || flagOn(safeGet(customer, 'isFreeConnection'))) return null;
  const outstandingCents = amountCents(outstanding);
  const safeOutstanding = outstandingCents === null ? 0 : outstandingCents / 100;
  const today = normalizeToday(todayStr);
  let outcomes = { kept: 0, broken: 0, total: 0 };
  try { outcomes = computeWaadaScore(customer, safeOutstanding, today) || outcomes; } catch { /* keep zeros */ }
  const months = [...new Set((Array.isArray(unpaidMonths) ? unpaidMonths : [])
    .map(monthKey)
    .filter(Boolean))].sort();
  const derived = {
    outstanding: safeOutstanding,
    monthsWithArrears: months.length,
    unpaidMonths: months,
    keptWaada: safeCount(outcomes?.kept),
    brokenWaada: safeCount(outcomes?.broken),
    waadaTotal: safeCount(outcomes?.total),
    reliability: waadaReliabilityScore(outcomes),
    firstLate: computeFirstLate(months, typeof today === 'string' ? today.slice(0, 7) : '', outcomes.broken)
  };
  const { segment, reasons } = classifyDefaulter(customer, derived);
  return { segment, reasons, derived };
}

/** Reminder-queue template type (form-validation.js) per segment. */
export function segmentTemplateType(segment) {
  const s = normalizeSegment(segment);
  if (s === DEFAULTER_SEGMENTS.POLITE) return 'due';
  if (s === DEFAULTER_SEGMENTS.CHRONIC) return 'disconnection';
  return 'overdue';
}

/**
 * WhatsApp Template Studio template id (whatsapp-templates.js) per
 * segment. Chronic without a broken waada falls back to the neutral
 * 'bill_generated' — the studio ships no generic firm template (see
 * header). Selection is by ID, so owner-customized studio texts apply.
 */
export function segmentStudioTemplateId(segment, derived) {
  const s = normalizeSegment(segment);
  if (s === DEFAULTER_SEGMENTS.POLITE) return 'politeReminder';
  if (s === DEFAULTER_SEGMENTS.CHRONIC && safeCount(safeGet(derived, 'brokenWaada')) >= 1) {
    return 'brokenWaada';
  }
  return 'billGenerated';
}

/** i18n label key per segment (nav-language.js, prefix riskseg_). */
export function segmentLabelKey(segment) {
  const s = normalizeSegment(segment);
  if (s === DEFAULTER_SEGMENTS.POLITE) return 'riskseg_polite';
  if (s === DEFAULTER_SEGMENTS.CHRONIC) return 'riskseg_chronic';
  return 'riskseg_standard';
}

/**
 * Segment chip markup using the shared .safety-badge tones (theme-token
 * rgba pairs with dark-mode variants in styles.css) — no new colours, no
 * new CSS. `result` is a classifyCustomerDefaulter result.
 */
const normalizeSegmentLang = (lang) => { const s = cleanText(lang).toLowerCase(); return s.startsWith('ur') ? 'ur' : s.startsWith('en') ? 'en' : lang; };
export function defaulterSegmentChipHtml(result, lang = null) {
  const segment = normalizeSegment(result && typeof result === 'object' ? safeGet(result, 'segment') : result);
  if (!segment) return '';
  const label = t(segmentLabelKey(segment), normalizeSegmentLang(lang));
  return `<span class="safety-badge ${SEGMENT_BADGE_CLASS[segment]}">${SEGMENT_EMOJI[segment]} ${label}</span>`;
}

/** Plain-text segment label (emoji + i18n label), for text surfaces. */
export function defaulterSegmentLabel(result, lang = null) {
  const segment = normalizeSegment(result && typeof result === 'object' ? safeGet(result, 'segment') : result);
  if (!segment) return '';
  return `${SEGMENT_EMOJI[segment]} ${t(segmentLabelKey(segment), normalizeSegmentLang(lang))}`;
}
