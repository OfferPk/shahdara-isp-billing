/**
 * revenue-leak-detector.js — SISP-85: Monthly Unbilled / Zero-Rate /
 * Expired-Pause Revenue Leak Detector.
 *
 * A strictly read-only audit of the live ledger. It flags non-archived,
 * non-FREE customers in exactly five situations:
 *
 *   1. zero-rate — an active customer whose recorded package price is
 *      exactly Rs 0. The shipped price fields are honoured in the
 *      app's own order: an explicit `packagePrice` when one is stored,
 *      otherwise the canonical `monthlySellingAmount`. An unset price
 *      (null / missing) is NOT zero and is never flagged by this rule.
 *      FREE connections (isFreeConnection) are Rs 0 by design and are
 *      excluded from the whole audit — they never receive a bill.
 *   2. expired-pause — a customer still recorded as paused whose
 *      autoResumeDate is strictly before today. The detector only
 *      flags the stale hold; it never resumes, edits or bills anyone
 *      (resuming stays the explicit operator action of SISP-8/47).
 *   3. missing-current-bill — an active, non-paused customer with no
 *      bill record for the current month's cycle. Customers whose
 *      billing has not started yet (billingStartMonth in the future),
 *      customers paused for the month (including a recorded skipped
 *      month) and FREE connections are not leaks and stay unflagged.
 *   4. missing-selling-amount — a customer whose monthlySellingAmount
 *      is null, undefined or blank (the same predicate the dashboard
 *      totals count). Not gated on active status.
 *   5. missing-provider-cost — a customer whose monthlyPurchaseCost
 *      is null, blank, non-finite or negative (the same hasCost
 *      predicate the dashboard totals use; zero counts as recorded).
 *      Not gated on active status.
 * Flags 4–5 are data-completeness rows: they carry a null estimate
 * (no price or no cost means no honest leakage figure) and exist so
 * the old footer paragraph's "3 unset prices / 12 missing margins"
 * accounts surface as actionable rows instead of a raw paragraph.
 *
 * Estimated monthly leakage is DATA-HONEST: it is only ever the
 * customer's own recorded money —
 *   - the applicable scheduled rate for the month
 *     (applicablePriceForMonth, the billing cycle's own rule, or the
 *     customer's recorded current rate when no schedule entry exists),
 *     or
 *   - the amount of the customer's own last priced bill before the
 *     current month (priceSnapshot first, then dueAmount).
 * When neither exists the flag is reported with a null estimate — a
 * rate is never invented from the package catalogue, a label, or
 * another customer's bill. A zero-rate flag is estimated from the last
 * priced bill only: the recorded current rate is zero, and an older
 * schedule entry must not silently override that fact.
 *
 * Amounts are PKR rupees. Tests use synthetic data only.
 */

import { applicablePriceForMonth, isBillingCycleMonth } from './billing-cycle.js';
import { isBillingPaused, isValidPauseDate, sanitizePauseFields } from './pause-billing.js';

export const REVENUE_LEAK_ZERO_RATE = 'zero-rate';
export const REVENUE_LEAK_EXPIRED_PAUSE = 'expired-pause';
export const REVENUE_LEAK_MISSING_BILL = 'missing-current-bill';
// Home Dashboard overhaul: the footer paragraph that used to say
// "Selling amount unset for 3 customers" / "12 profiles missing a
// selling amount or provider cost" is removed; those accounts now
// surface here as actionable audit rows instead. These two flags are
// data-completeness flags, not lost-revenue flags: they fire for any
// non-archived, non-free customer (the same population the dashboard
// totals count), carry no honest estimate (null), and open the
// profile on tap like every other row.
export const REVENUE_LEAK_MISSING_SELLING_AMOUNT = 'missing-selling-amount';
export const REVENUE_LEAK_MISSING_PROVIDER_COST = 'missing-provider-cost';

const FLAG_ORDER = {
  [REVENUE_LEAK_MISSING_BILL]: 0,
  [REVENUE_LEAK_EXPIRED_PAUSE]: 1,
  [REVENUE_LEAK_ZERO_RATE]: 2,
  [REVENUE_LEAK_MISSING_SELLING_AMOUNT]: 3,
  [REVENUE_LEAK_MISSING_PROVIDER_COST]: 4
};

// Damaged-row guards (dues khata/revenue/notes batch): Urdu/Arabic
// digits fold to ASCII, a blank or placeholder ('Not set') price is
// unset — never a measured Rs 0 — a boolean is never money, and
// bidi/invisible marks are stripped while Urdu joining marks stay.
const foldDigits = (value) => String(value)
  .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
  .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
const PLACEHOLDER_RE = /^(not set|n\/a|none|null|undefined|-+)$/i;
const stripInvisible = (value) => value.replace(/[\u200B\u202A-\u202E\u2066-\u2069\uFEFF\u061C]/g, '');

function text(value) {
  if (typeof value !== 'string') return '';
  const clean = stripInvisible(value).trim();
  return PLACEHOLDER_RE.test(clean) ? '' : clean;
}

function amountOrNull(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  let raw = value;
  if (typeof value === 'string') {
    raw = foldDigits(value).replace(/[,\u066C\s]/g, '');
    if (!raw || PLACEHOLDER_RE.test(raw)) return null;
  }
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100) / 100;
}

// Archived / FREE in every stored spelling; 'false'/'no' stay live.
const truthyFlag = (value) => value === true || value === 1
  || (typeof value === 'string' && /^(true|yes|1)$/i.test(value.trim()));
const canonicalMonth = (value) => {
  const clean = foldDigits(value ?? '').trim();
  return isBillingCycleMonth(clean) ? clean : null;
};
const canonicalKey = (value) => {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const clean = stripInvisible(foldDigits(value)).trim();
  return clean && !PLACEHOLDER_RE.test(clean) ? clean : null;
};

function positiveAmountOrNull(value) {
  const amount = amountOrNull(value);
  return amount !== null && amount > 0 ? amount : null;
}

/** YYYY-MM-DD for a Date in Pakistan time (the app's wall clock). */
export function pakistanDateKey(referenceDate = new Date()) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function resolveContext(referenceDate, options) {
  const opts = options && typeof options === 'object' ? options : {};
  let reference = referenceDate;
  if (reference && typeof reference === 'object' && !(reference instanceof Date)) {
    Object.assign(opts, reference);
    reference = new Date();
  }
  let today = null;
  const foldedToday = typeof opts.today === 'string' ? foldDigits(opts.today).trim() : opts.today;
  if (isValidPauseDate(foldedToday)) today = foldedToday;
  else if (typeof reference === 'string' && isValidPauseDate(foldDigits(reference).slice(0, 10))) today = foldDigits(reference).slice(0, 10);
  else today = pakistanDateKey(reference instanceof Date ? reference : new Date());
  const month = canonicalMonth(opts.month) ?? today.slice(0, 7);
  return { today, month };
}

function normalizedStatus(customer) {
  const raw = typeof customer?.serviceStatus === 'string'
    ? customer.serviceStatus
    : (typeof customer?.status === 'string' ? customer.status : '');
  return stripInvisible(raw).trim().toLocaleLowerCase();
}

/** True when the record reads as an active subscriber. */
export function isActiveRevenueCustomer(customer) {
  if (!customer || typeof customer !== 'object') return false;
  return normalizedStatus(customer) === 'active';
}

function isPausedRecord(customer, pause) {
  return pause.paused === true || normalizedStatus(customer) === 'paused';
}

/**
 * The customer's recorded package price: an explicit `packagePrice`
 * when one is stored, otherwise the canonical `monthlySellingAmount`.
 * Null when no price is recorded at all (unset is not zero).
 */
export function recordedPackagePrice(customer) {
  if (!customer || typeof customer !== 'object') return null;
  const explicit = amountOrNull(customer.packagePrice);
  if (explicit !== null) return explicit;
  return amountOrNull(customer.monthlySellingAmount);
}

function billsOf(customer) {
  return (Array.isArray(customer?.bills) ? customer.bills : [])
    .filter((bill) => bill && typeof bill === 'object' && canonicalMonth(bill.month))
    .map((bill) => ({ ...bill, month: canonicalMonth(bill.month) }));
}

function billRecordedAmount(bill) {
  return positiveAmountOrNull(bill?.priceSnapshot) ?? positiveAmountOrNull(bill?.dueAmount);
}

/** The customer's own last priced bill before `month`, or null. */
export function lastPricedBillBefore(customer, month) {
  let best = null;
  for (const bill of billsOf(customer)) {
    if (bill.month >= month) continue;
    const amount = billRecordedAmount(bill);
    if (amount === null) continue;
    if (!best || bill.month > best.month || (bill.month === best.month && amount > best.amount)) best = { month: bill.month, amount };
  }
  return best;
}

function scheduledRate(customer, month) {
  const scheduled = positiveAmountOrNull(applicablePriceForMonth(customer, month));
  if (scheduled !== null) return { amount: scheduled, source: 'scheduled-rate' };
  const recorded = positiveAmountOrNull(recordedPackagePrice(customer));
  if (recorded !== null) return { amount: recorded, source: 'scheduled-rate' };
  return null;
}

function rateOrLastBill(customer, month) {
  return scheduledRate(customer, month)
    ?? (() => {
      const last = lastPricedBillBefore(customer, month);
      return last ? { amount: last.amount, source: 'last-priced-bill', billMonth: last.month } : null;
    })();
}

function evaluateCustomer(customer, { today, month }) {
  if (!customer || typeof customer !== 'object') return [];
  if (truthyFlag(customer.archived) || normalizedStatus(customer) === 'archived') return [];
  // Owner rule: FREE connections are Rs 0 by design and never billed —
  // no state they can be in is a revenue leak.
  if (truthyFlag(customer.isFreeConnection)) return [];

  const pause = sanitizePauseFields(customer);
  const pausedRecord = isPausedRecord(customer, pause);
  const active = isActiveRevenueCustomer(customer);
  const bills = billsOf(customer);
  const currentBills = bills.filter((bill) => bill.month === month);
  const currentBill = currentBills.find((bill) => billRecordedAmount(bill) !== null) ?? currentBills[0] ?? null;
  const hasCurrentBill = currentBill !== null;
  const hasPricedCurrentBill = currentBill !== null && billRecordedAmount(currentBill) !== null;
  const packagePrice = recordedPackagePrice(customer);

  const base = {
    customerId: customer.id ?? null,
    customerNumber: customer.customerNumber ?? null,
    customerName: text(customer.name),
    mohalla: text(customer.mohalla),
    currentMonth: month,
    today,
    packagePrice,
    autoResumeDate: pause.autoResumeDate,
    hasCurrentBill
  };
  const rows = [];
  const push = (flag, estimate) => rows.push({
    ...base,
    flag,
    reason: flag,
    estimatedMonthlyLeakage: estimate ? estimate.amount : null,
    estimateSource: estimate ? estimate.source : null,
    estimateBillMonth: estimate?.billMonth ?? null
  });

  // (1) Zero-rate: active + a recorded price of exactly Rs 0. The
  // estimate can only come from the customer's own last priced bill —
  // the current recorded rate is zero by definition of the flag.
  if (active && packagePrice === 0) {
    const last = lastPricedBillBefore(customer, month);
    push(REVENUE_LEAK_ZERO_RATE, last ? { amount: last.amount, source: 'last-priced-bill', billMonth: last.month } : null);
  }

  // (2) Expired pause: still recorded as paused, auto-resume day
  // strictly before today. Flag only — never resume or edit. When the
  // current month is already priced there is no missing month to
  // price, so the flag carries no estimate.
  if (pausedRecord && pause.autoResumeDate && pause.autoResumeDate < today) {
    push(REVENUE_LEAK_EXPIRED_PAUSE, hasPricedCurrentBill ? null : rateOrLastBill(customer, month));
  }

  // (3) Missing current bill: active, not paused for this month
  // (recorded hold or a recorded skipped month), billing already
  // started, and no bill record for the current month at all.
  const billingStartMonth = canonicalMonth(customer.billingStartMonth);
  const billingNotStarted = billingStartMonth !== null && billingStartMonth > month;
  if (active && !hasCurrentBill && !billingNotStarted
    && !pausedRecord && !isBillingPaused(customer, month)) {
    push(REVENUE_LEAK_MISSING_BILL, rateOrLastBill(customer, month));
  }

  // (4) Selling amount unset: the dashboard totals count exactly
  // these records (monthlySellingAmount null, undefined or blank),
  // so the audit count agrees with that count. No honest estimate
  // exists without a price, so the row carries null and the card
  // shows "no estimate" — the row is still actionable (tap opens
  // the profile). Not gated on active status: an unset price is a
  // data gap whatever the service state reads. Gated on the record
  // being identifiable at all (an id, a number, or a name): a bare
  // malformed record with none of those has no profile to open,
  // so it is noise, not an actionable row.
  const identifiable = canonicalKey(base.customerId) !== null
    || canonicalKey(base.customerNumber) !== null
    || base.customerName !== '';
  if (identifiable && amountOrNull(customer.monthlySellingAmount) === null) {
    push(REVENUE_LEAK_MISSING_SELLING_AMOUNT, null);
  }

  // (5) Provider cost missing: the same hasCost predicate the
  // dashboard totals use (null, blank, non-finite or negative cost
  // counts as missing; zero counts as a recorded cost). The margin
  // cannot be estimated without a cost, so the row carries null.
  // Same identifiability gate as (4).
  const hasProviderCost = amountOrNull(customer.monthlyPurchaseCost) !== null;
  if (identifiable && !hasProviderCost) {
    push(REVENUE_LEAK_MISSING_PROVIDER_COST, null);
  }

  return rows;
}

/**
 * All revenue-leak flags in the ledger for the current month, largest
 * known estimate first (flags without an honest estimate last), then
 * by flag severity and customer number. Pure and read-only.
 */
export function buildRevenueLeakAudit(state, referenceDate = new Date(), options = {}) {
  const context = resolveContext(referenceDate, options);
  const customers = state && Array.isArray(state.customers) ? state.customers : [];
  const rows = [];
  const seenCustomers = new Set();
  for (const customer of customers) {
    const key = customer && typeof customer === 'object' ? canonicalKey(customer.id) : null;
    if (key) {
      if (seenCustomers.has(key)) continue;
      seenCustomers.add(key);
    }
    rows.push(...evaluateCustomer(customer, context));
  }
  const numberOf = (value) => amountOrNull(value) ?? 0;
  rows.sort((a, b) => ((b.estimatedMonthlyLeakage ?? -1) - (a.estimatedMonthlyLeakage ?? -1))
    || ((FLAG_ORDER[a.flag] ?? 9) - (FLAG_ORDER[b.flag] ?? 9))
    || (numberOf(a.customerNumber) - numberOf(b.customerNumber)));
  return rows;
}

/** Alias matching the detector naming used by the dashboard wiring. */
export const scanRevenueLeaks = buildRevenueLeakAudit;

/** One customer's flags (possibly empty), in audit order. */
export function revenueLeaksForCustomer(customer, referenceDate = new Date(), options = {}) {
  const context = resolveContext(referenceDate, options);
  return evaluateCustomer(customer, context)
    .sort((a, b) => ((b.estimatedMonthlyLeakage ?? -1) - (a.estimatedMonthlyLeakage ?? -1))
      || ((FLAG_ORDER[a.flag] ?? 9) - (FLAG_ORDER[b.flag] ?? 9)));
}

/**
 * Headline figures for the dashboard card. The total never double
 * counts a customer: a connection flagged twice for the same month
 * (e.g. zero-rate AND missing bill) leaks one monthly amount, so the
 * total takes the largest known estimate per customer.
 */
export function buildRevenueLeakSummary(rows) {
  const rawList = Array.isArray(rows) ? rows : [];
  const seenRows = new Set();
  const list = rawList.filter((row) => {
    const key = canonicalKey(row?.customerId) ?? canonicalKey(row?.customerNumber);
    if (!key || !row?.flag) return true;
    const rowKey = `${key}|${row.flag}`;
    if (seenRows.has(rowKey)) return false;
    seenRows.add(rowKey);
    return true;
  });
  const counts = {
    [REVENUE_LEAK_ZERO_RATE]: 0,
    [REVENUE_LEAK_EXPIRED_PAUSE]: 0,
    [REVENUE_LEAK_MISSING_BILL]: 0,
    [REVENUE_LEAK_MISSING_SELLING_AMOUNT]: 0,
    [REVENUE_LEAK_MISSING_PROVIDER_COST]: 0
  };
  const largestByCustomer = new Map();
  for (const row of list) {
    if (row && Object.hasOwn(counts, row.flag)) counts[row.flag] += 1;
    if (!row || row.estimatedMonthlyLeakage === null || row.estimatedMonthlyLeakage === undefined) continue;
    const key = canonicalKey(row.customerId) ?? canonicalKey(row.customerNumber);
    if (!key) continue;
    const amount = amountOrNull(row.estimatedMonthlyLeakage) ?? 0;
    if (amount > (largestByCustomer.get(key) ?? 0)) largestByCustomer.set(key, amount);
  }
  const totalEstimatedMonthlyLeakage = Math.round(
    [...largestByCustomer.values()].reduce((sum, amount) => sum + amount, 0) * 100
  ) / 100;
  return {
    count: list.length,
    flaggedCustomers: new Set(list.map((row) => canonicalKey(row?.customerId) ?? canonicalKey(row?.customerNumber)).filter(Boolean)).size,
    counts,
    zeroRateCount: counts[REVENUE_LEAK_ZERO_RATE],
    expiredPauseCount: counts[REVENUE_LEAK_EXPIRED_PAUSE],
    missingBillCount: counts[REVENUE_LEAK_MISSING_BILL],
    missingSellingAmountCount: counts[REVENUE_LEAK_MISSING_SELLING_AMOUNT],
    missingProviderCostCount: counts[REVENUE_LEAK_MISSING_PROVIDER_COST],
    totalEstimatedMonthlyLeakage,
    totalEstimatedLeakage: totalEstimatedMonthlyLeakage
  };
}
