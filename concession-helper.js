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
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069\u0640]/g, '')
    .trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\/-$/, '')
    .trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
  if (clean.includes(',')) {
    if (!/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(clean)) return null;
    clean = clean.replace(/,/g, '');
  } else if (clean.includes(' ')) {
    // Space-grouped thousands as written on a slip ("2 000"); any
    // other spacing is ambiguous and stays refused.
    if (!/^-?\d{1,3}( \d{3})+(\.\d+)?$/.test(clean)) return null;
    clean = clean.replace(/ /g, '');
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
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069\u0640]/g, '')
    .trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
  // Stored slash/dot months, a full stored date, or a single-digit
  // month all name the same bill month; an impossible day or an
  // absurd year is no month at all.
  const match = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[T ].*)?$/.exec(clean);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || year > 2100 || month < 1 || month > 12) return '';
  if (match[3] !== undefined) {
    const day = Number(match[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return '';
  }
  return `${match[1]}-${String(month).padStart(2, '0')}`;
}

// A compound placeholder ("N/A - outage") is no reason at all, while
// a pure Urdu reason is real and stays.
const CONCESSION_PLACEHOLDER_RE = /^(?:n\s*\/\s*a|na|none|null|nil|unknown|tbd|undefined|not[\s-]+set|نامعلوم)(?:$|[\s\-\/:.,|()])/i;

function cleanConcessionReason(value) {
  if (typeof value !== 'string') return '';
  const clean = value
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069\u0640]/g, '')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (CONCESSION_PLACEHOLDERS.has(clean.toLowerCase())) return '';
  return CONCESSION_PLACEHOLDER_RE.test(clean) ? '' : clean;
}

// Stored-form rescue: fallback field spellings are read when the
// primary field is missing, a placeholder, or damaged, and one
// throwing getter must never hide the rest of the record. The
// stored spelling itself is never rewritten.
function safeGet(record, key) {
  try { return record?.[key]; } catch { return undefined; }
}

function pickMoney(record, keys) {
  for (const key of keys) {
    const parsed = plainConcessionNumber(safeGet(record, key));
    if (parsed !== null) return parsed;
  }
  return null;
}

function pickReason(record, keys) {
  for (const key of keys) {
    const cleaned = cleanConcessionReason(safeGet(record, key));
    if (cleaned) return cleaned;
  }
  return '';
}

function pickMonth(record, keys) {
  for (const key of keys) {
    const month = normalizeConcessionMonth(safeGet(record, key));
    if (month) return month;
  }
  return '';
}

function pickCustomerId(customer) {
  for (const key of ['id', 'customerId', 'customer_id', 'customerRef']) {
    const raw = safeGet(customer, key);
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string') {
      const clean = raw.replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069\u0640]/g, '').trim();
      if (clean && !CONCESSION_PLACEHOLDER_RE.test(clean)) return clean;
    }
  }
  return null;
}

// A getter-safe shallow copy for the dependency helpers, with the
// rescued id in place; the original record is never mutated.
function safeCustomerCopy(customer, customerId) {
  const copy = {};
  if (customer && typeof customer === 'object') {
    for (const key of Object.keys(customer)) {
      const value = safeGet(customer, key);
      if (value !== undefined) copy[key] = value;
    }
  }
  if (customerId !== null) copy.id = customerId;
  return copy;
}

function existingConcession(bill) {
  const amount = pickMoney(bill, ['concessionAmount', 'concession_amount']);
  const existingAmount = amount !== null && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  return {
    existingAmount,
    existingReason: pickReason(bill, ['concessionReason', 'concession_reason']),
    alreadyApplied: existingAmount > 0
  };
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
  // Absurd stored hours clamp to the billing month for display; the
  // amount formula already caps there, so nothing is invented.
  const shown = hours !== null && hours > 0
    ? Math.min(CONCESSION_HOURS_PER_MONTH, Math.round(hours * 100) / 100)
    : 0;
  return `Outage Reaayat: ${shown}h offline`;
}

/**
 * Pure suggestion from a package rate + downtime hours. Eligible only at or
 * above the threshold; below it the suggested amount is still computed for
 * display but eligible is false and no apply button should render.
 */
export function suggestConcession(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const hours = plainConcessionNumber(
    safeGet(opts, 'downtimeHours') ?? safeGet(opts, 'downtime_hours') ?? safeGet(opts, 'hours') ?? 0
  );
  const safeHours = hours !== null && hours > 0
    ? Math.min(hours, CONCESSION_HOURS_PER_MONTH)
    : 0;
  const rate = positiveNumber(
    safeGet(opts, 'packageRate') ?? safeGet(opts, 'package_rate') ?? safeGet(opts, 'rate') ?? null
  );
  const parsedThreshold = plainConcessionNumber(
    safeGet(opts, 'thresholdHours') ?? safeGet(opts, 'threshold_hours') ?? safeGet(opts, 'threshold')
    ?? CONCESSION_THRESHOLD_HOURS
  );
  const threshold = parsedThreshold !== null && parsedThreshold > 0
    ? Math.min(parsedThreshold, CONCESSION_HOURS_PER_MONTH)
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
export function buildConcessionSuggestion(customer, bill, complaints, options = {}) {
  const thresholdHours = safeGet(options, 'thresholdHours') ?? CONCESSION_THRESHOLD_HOURS;
  const month = pickMonth(bill, ['month', 'billMonth', 'bill_month']);
  const customerId = pickCustomerId(customer);
  if (!customer || typeof customer !== 'object' || !bill || typeof bill !== 'object' || !month) {
    return { ...suggestConcession({ packageRate: null, downtimeHours: 0, thresholdHours }), month, customerId, ...existingConcession(bill) };
  }
  const safeCustomer = safeCustomerCopy(customer, customerId);
  const summary = buildCustomerDowntimeSummary(Array.isArray(complaints) ? complaints : [], customerId, month);
  const scheduled = applicablePriceForMonth(safeCustomer, month);
  const fallbackRaw = pickMoney(bill, ['dueAmount', 'due_amount']);
  const fallback = fallbackRaw !== null && fallbackRaw > 0 ? fallbackRaw : null;
  const suggestion = suggestConcession({ packageRate: scheduled ?? fallback, downtimeHours: summary.totalDowntime, thresholdHours });
  return {
    ...suggestion,
    month,
    customerId,
    complaintCount: summary.complaintCount,
    ...existingConcession(bill)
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
export function buildUptimeConcessionSuggestion(customer, bill, options = {}) {
  const thresholdHours = safeGet(options, 'thresholdHours') ?? CONCESSION_THRESHOLD_HOURS;
  const referenceDate = safeGet(options, 'referenceDate') ?? new Date();
  const month = pickMonth(bill, ['month', 'billMonth', 'bill_month']);
  const customerId = pickCustomerId(customer);
  if (!customer || typeof customer !== 'object' || !bill || typeof bill !== 'object' || !month) {
    return { ...suggestConcession({ packageRate: null, downtimeHours: 0, thresholdHours }), month, customerId, ...existingConcession(bill), offlineMinutes: 0, source: 'uptime' };
  }
  const safeReference = referenceDate instanceof Date && Number.isFinite(referenceDate.getTime()) ? referenceDate : new Date();
  const uptime = buildMonthlyUptime(safeCustomerCopy(customer, customerId), month, safeReference);
  const offlineMinutes = plainConcessionNumber(uptime?.offlineMinutes);
  const downtimeHours = Math.round(((offlineMinutes !== null && offlineMinutes > 0 ? offlineMinutes : 0) / 60) * 100) / 100;
  const scheduled = applicablePriceForMonth(safeCustomerCopy(customer, customerId), month);
  const fallbackRaw = pickMoney(bill, ['dueAmount', 'due_amount']);
  const fallback = fallbackRaw !== null && fallbackRaw > 0 ? fallbackRaw : null;
  const suggestion = suggestConcession({ packageRate: scheduled ?? fallback, downtimeHours, thresholdHours });
  return {
    ...suggestion,
    month,
    customerId,
    offlineMinutes: offlineMinutes !== null && offlineMinutes > 0 ? offlineMinutes : 0,
    source: 'uptime',
    ...existingConcession(bill)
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
export function roundedConcessionSuggestion(suggestion, options = {}) {
  if (!suggestion || typeof suggestion !== 'object' || Array.isArray(suggestion)) return suggestion;
  const enabled = safeGet(options, 'enabled') ?? false;
  const mode = safeGet(options, 'mode') ?? 'nearest';
  const raw = sanitizeConcessionAmount(safeGet(suggestion, 'suggestedAmount'));
  const modeKey = typeof mode === 'string'
    ? mode.normalize('NFKC').replace(/\u0640/g, '').trim().toLowerCase().replace(/[.]+$/, '')
    : '';
  const cleanMode = ['nearest', 'down', 'exact'].includes(modeKey) ? modeKey : 'nearest';
  // Stored toggle spellings ("yes"/"haan"/ہاں) mean on; "nahi" and
  // every other value stay off, exactly as the default did.
  const enabledOn = enabled === true || enabled === 1
    || (typeof enabled === 'string'
      && ['true', 'yes', 'haan', 'ji haan', 'on', '1', 'ہاں', 'جی ہاں'].includes(enabled.trim().toLowerCase()));
  const { amount, rounding } = roundedAmountFor(raw, { enabled: enabledOn, mode: cleanMode });
  const copy = {};
  for (const key of Object.keys(suggestion)) {
    const value = safeGet(suggestion, key);
    if (value !== undefined) copy[key] = value;
  }
  return { ...copy, rawSuggestedAmount: raw, suggestedAmount: amount, rounding };
}

/** Exact badge text required by the spec for the Collect / Profile surfaces. */
export function concessionBadgeText(suggestion) {
  const parsedHours = plainConcessionNumber(safeGet(suggestion, 'downtimeHours'));
  const hours = parsedHours !== null && parsedHours > 0
    ? Math.min(CONCESSION_HOURS_PER_MONTH, Math.round(parsedHours * 100) / 100)
    : 0;
  const amount = sanitizeConcessionAmount(safeGet(suggestion, 'suggestedAmount'));
  return `Monthly Downtime: ${hours} hrs • Suggested Pro-Rata Concession: ${formatPKR(amount)}`;
}
