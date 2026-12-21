/**
 * next-bill-projector.js — SISP-151 [P1]: Projected Next-Month Invoice
 * Preview ("اگلے مہینے کا متوقع بل").
 *
 * Pure projector: projectNextMonthInvoice(customer, context) estimates
 * the invoice the NEXT monthly cycle will generate for one customer —
 *
 *   Base Package (price schedule for the target month)
 * + Next Hardware Kist (installment schedule for the target month)
 * + Unpaid Arrears (engine balances of every earlier month)
 * − Advance Wallet (released unapplied credit that is not prepay money)
 * − Pending Credits (queued referral credit + released prepay coverage)
 * = Projected Next Due
 *
 * NO PARALLEL MATH: every figure is an output of the app's real
 * engines, composed — never recomputed here:
 *   - Base / Kist / Arrears / total net due come from the billing
 *     cycle's own planner, planCustomerCycleLine (billing-cycle.js),
 *     run for the target month — the exact function the operator-
 *     confirmed cycle uses, so a projection and the later real cycle
 *     agree by construction whenever nothing changes in between.
 *   - The planner's single advanceCredit figure is PARTITIONED here
 *     (never re-derived): the per-payment ledgers of the same scoped
 *     allocation run arrearsAndAdvance performs are walked once and
 *     each released credit is classified by its source payment —
 *     prepay payments (core's prepayTermsOf) are "Prepay Coverage",
 *     everything else is the "Advance Wallet". The two parts always
 *     sum exactly to the planner's advanceCredit (pinned by tests).
 *   - Queued referral credit is the planner's referralCreditApplied,
 *     fed by the same queuedReferralTotalFor total the cycle planner
 *     receives (the caller passes it in context — this module reads
 *     no storage).
 *
 * PENDING-CREDIT SOURCES IN THIS BASE (each counted exactly once):
 *   1. SISP-40 queued hamsaya referral credit — not yet stamped on
 *      any bill; the planner applies it to the target month's gross.
 *   2. SISP-61 prepay coverage — cash excess + upfront discount held
 *      as ONE reserved credit under the prepay's targetMonth; the
 *      engine releases it from its start month on, so for the target
 *      month it is part of the released advance pool (partitioned
 *      out of the wallet above, never added twice).
 *   3. Credits already STAMPED on a bill (SISP-30 concession,
 *      SISP-40 referral, SISP-50 deposit offset, SISP-97 feeder-host
 *      credit) — these can only exist on a bill that already exists,
 *      so they are reported by the already-billed branch below as an
 *      informational total already inside the engine balance, never
 *      subtracted a second time.
 *
 * ALREADY-BILLED TARGET MONTH: when a priced bill for the target
 * month already exists, the month is no longer a projection. The
 * result carries status 'already-billed' and projectedDue =
 * previous arrears + that bill's live engine balance
 * (calculatePaymentAllocations.forMonth) — every figure still an
 * engine output. A still-queued referral credit is NOT folded in
 * (the cycle may stamp it when it next runs; the bill as it stands
 * does not carry it).
 *
 * SPECIAL CASES (via the planner's own skip semantics):
 *   - archived            -> null (projection refused);
 *   - FREE connection     -> status 'free', projected due Rs. 0;
 *   - billing paused for the target month (SISP-8 month rule,
 *     isBillingPaused — month-granular: a hold whose pause month is
 *     the target month pauses the whole month, exactly as the cycle
 *     treats it; SISP-47's day-level hold pro-rates nothing in the
 *     cycle, so nothing is pro-rated here) -> status 'paused', Rs. 0;
 *   - billing not started by the target month, or no price on the
 *     schedule for it, or an unpriced bill already sitting in it
 *     -> null (nothing honest to project).
 *
 * The projection looks ONE cycle ahead from the recorded ledger: it
 * assumes intervening cycles run in order (a target two months out
 * would still show credit an intervening bill will consume first).
 * The profile surface only ever asks for the immediate next month.
 *
 * PURITY: this module reads the customer record and returns fresh
 * objects. It creates no bill, stamps nothing, writes no storage and
 * mutates no input (pinned byte-for-byte by tests).
 */
import { calculatePaymentAllocations, prepayTermsOf } from './core.js';
import { arrearsAndAdvance, pakistanMonthKey, planCustomerCycleLine } from './billing-cycle.js';
import { billKistTotal } from './installment-plan.js';

// Urdu/Arabic-Indic digits fold to ASCII so an operator-typed month
// (۲۰۲۶-۱۰) is honoured instead of silently falling back to today.
// Stored-form rescue (re-audit): fullwidth ASCII and tatweel fold
// away, a compound placeholder ("N/A - 11") is no value at all
// while a pure Urdu word is real, and one throwing getter must
// never hide the rest of the record. The engines only ever see a
// canonical clone; the stored record is never rewritten.
const foldDigits = (value) => (typeof value === 'string'
  ? value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) % 16))
  : value);
const cleanText = (value) => (typeof value === 'string'
  ? value.normalize('NFKC')
    .replace(/[\u200b-\u200f\u0640\ufeff]/g, '')
      .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\s+/g, ' ').trim()
  : '');
const PLACEHOLDER_RE = /^(?:n\s*\/\s*a|na|none|null|nil|unknown|tbd|undefined|نامعلوم)(?:$|[\s\-\/:.,|])/i;
const isPlaceholder = (value) => !value || /^[-?._]+$/.test(value) || PLACEHOLDER_RE.test(value);
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
const canonicalKey = (value) => foldDigits(cleanText(
  typeof value === 'number' && Number.isFinite(value) ? String(value) : value))
  .toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9\u0600-\u06ff]/g, '')
  .replace(/\d+/g, (run) => String(Number(run)));
// A stored slash/dot/datetime/fullwidth month is read as its
// calendar month; an impossible month is still refused.
const monthKeyOf = (value) => {
  const cleaned = foldDigits(cleanText(value));
  const m = /^(\d{4})[-\/.](\d{1,2})(?:[-\/.](\d{1,2}))?(?:[T ].*)?$/.exec(cleaned);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  if (m[3] !== undefined && (Number(m[3]) < 1 || Number(m[3]) > 31)) return null;
  return `${m[1]}-${String(month).padStart(2, '0')}`;
};
const isMonthKey = (value) => monthKeyOf(value) !== null;
const canonicalDate = (value) => {
  const cleaned = foldDigits(cleanText(value));
  const m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T ].*)?$/.exec(cleaned);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[3]) < 1 || Number(m[3]) > 31) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
};
// Archived spelling variants: "false"/"nahi"/0 must not refuse a
// projection; "true"/"yes."/ہاں and a cancelled/archived/منسوخ
// status must.
const ARCHIVED_WORDS = ['true', 'yes', 'archived', 'cancelled', 'canceled', 'haan', 'ji haan', 'ہاں', 'جی ہاں', 'منسوخ'];
const isArchived = (customer) => {
  const flag = safeGet(customer, 'archived');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string'
    && ARCHIVED_WORDS.includes(cleanText(flag).toLowerCase().replace(/[.]+$/, ''))) return true;
  const status = cleanText(safeGet(customer, 'status')).toLowerCase().replace(/[.]+$/, '');
  return ARCHIVED_WORDS.includes(status);
};
// Strict stored money: plain decimal only (grouping, an Rs/PKR
// prefix, Urdu/fullwidth digits honoured); exponent, hex, boolean,
// and placeholder forms are refused, never guessed.
const cleanNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(cleanText(value))
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/,/g, '').replace(/\s+/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
};
const pickNumber = (obj, keys) => {
  for (const key of keys) {
    const parsed = cleanNumber(safeGet(obj, key));
    if (parsed !== null) return parsed;
  }
  return null;
};
const pickMonth = (obj, keys) => {
  for (const key of keys) {
    const month = monthKeyOf(safeGet(obj, key));
    if (month) return month;
  }
  return null;
};
const customerIdOf = (customer) => {
  for (const key of ['id', 'customerId', 'customer_id']) {
    const value = safeGet(customer, key);
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const cleaned = cleanText(value);
    if (cleaned && !isPlaceholder(cleaned)) return cleaned;
  }
  return null;
};
const safeClone = (obj) => {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const key of Object.keys(obj)) {
    const value = safeGet(obj, key);
    if (value !== undefined) out[key] = value;
  }
  return out;
};
const STAMPED_FIELDS = [
  ['referralCreditAmount', ['referralCreditAmount', 'referralCredit']],
  ['concessionAmount', ['concessionAmount', 'concession']],
  ['feederHostCreditAmount', ['feederHostCreditAmount', 'feederHostCredit', 'feederCredit']],
  ['depositOffsetAmount', ['depositOffsetAmount', 'depositOffset']],
];
const canonicalBill = (bill) => {
  if (!bill || typeof bill !== 'object') return bill;
  const clone = safeClone(bill);
  const month = monthKeyOf(safeGet(bill, 'month'));
  if (month) clone.month = month;
  const dueDate = canonicalDate(safeGet(bill, 'dueDate'));
  if (dueDate) clone.dueDate = dueDate;
  const due = pickNumber(bill, ['dueAmount', 'amount', 'totalDue', 'billAmount']);
  if (due !== null) clone.dueAmount = due;
  for (const [field, keys] of STAMPED_FIELDS) {
    const amount = pickNumber(bill, keys);
    if (amount !== null) clone[field] = amount;
  }
  const payments = safeGet(bill, 'payments');
  if (Array.isArray(payments)) {
    clone.payments = payments.map((payment) => {
      if (!payment || typeof payment !== 'object') return payment;
      const p = safeClone(payment);
      const date = canonicalDate(safeGet(payment, 'date'));
      if (date) p.date = date;
      const target = monthKeyOf(safeGet(payment, 'targetMonth'));
      if (target) p.targetMonth = target;
      return p;
    });
  }
  return clone;
};
// The canonical clone the engines see: bill/schedule months and
// fallback money fields normalised, identity resolved, throwing
// getters dropped. The stored customer is never mutated.
const canonicalCustomer = (customer) => {
  const clone = safeClone(customer);
  clone.id = customerIdOf(customer);
  const bills = safeGet(customer, 'bills');
  clone.bills = Array.isArray(bills) ? bills.map(canonicalBill) : [];
  const schedule = safeGet(customer, 'monthlyPriceSchedule');
  if (Array.isArray(schedule)) {
    clone.monthlyPriceSchedule = schedule.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const e = safeClone(entry);
      const month = monthKeyOf(safeGet(entry, 'effectiveMonth'));
      if (month) e.effectiveMonth = month;
      const amount = pickNumber(entry, ['amount', 'price', 'monthlyPrice']);
      if (amount !== null) e.amount = amount;
      return e;
    });
  }
  const start = monthKeyOf(safeGet(customer, 'billingStartMonth'));
  if (start) clone.billingStartMonth = start;
  return clone;
};
const cents = (value) => Math.round(Number(value) * 100);
const rupees = (centsValue) => centsValue / 100;
const moneyOrZero = (value) => {
  const amount = cleanNumber(value);
  return amount !== null && amount > 0 ? amount : 0;
};

/** The month key after a 'YYYY-MM' month (null for invalid input). */
export function nextMonthKey(month) {
  const key = monthKeyOf(month);
  if (!key) return null;
  const [year, mon] = key.split('-').map(Number);
  if (year >= 9999 && mon === 12) return null; // never mint 10000-01
  const total = year * 12 + mon; // mon is 1-based; +1 month lands on total
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/**
 * Partition the advance credit the engine releases for `month` into
 * prepay coverage vs plain wallet money. Mirrors arrearsAndAdvance's
 * release rule exactly (same scoped customer, same ledger walk), so
 * walletCents + prepayCents === arrearsAndAdvance(customer, month)
 * .advanceCredit in cents — pinned by tests.
 */
export function splitAdvanceCredit(customer, month) {
  month = monthKeyOf(month);
  if (!customer || typeof customer !== 'object' || !month) return { walletCents: 0, prepayCents: 0 };
  const canonical = canonicalCustomer(customer);
  const scoped = {
    ...canonical,
    bills: canonical.bills.filter((bill) => bill && typeof bill.month === 'string' && bill.month < month),
  };
  const allocations = calculatePaymentAllocations({ customers: [scoped] });
  const paymentsById = new Map();
  for (const bill of scoped.bills) {
    for (const payment of Array.isArray(bill?.payments) ? bill.payments : []) {
      const pid = safeGet(payment, 'id');
      if (pid) paymentsById.set(canonicalKey(pid), payment);
    }
  }
  let walletCents = 0;
  let prepayCents = 0;
  for (const ledger of allocations.byPaymentId.values()) {
    if (ledger.customerId !== canonical.id
      && canonicalKey(ledger.customerId) !== canonicalKey(canonical.id)) continue;
    if (!(ledger.unappliedCreditCents > 0)) continue;
    const ledgerTarget = monthKeyOf(ledger.targetMonth);
    if (ledgerTarget && ledgerTarget > month) continue;
    const payment = paymentsById.get(canonicalKey(ledger.paymentId));
    if (payment && prepayTermsOf(payment)) prepayCents += ledger.unappliedCreditCents;
    else walletCents += ledger.unappliedCreditCents;
  }
  return { walletCents, prepayCents };
}

const cleanCustomerNumber = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const cleaned = cleanText(value);
  return cleaned && !isPlaceholder(cleaned) ? cleaned : null;
};
const zeroProjection = (customer, targetMonth, currentMonth, status) => ({
  customerId: customerIdOf(customer),
  customerNumber: cleanCustomerNumber(safeGet(customer, 'customerNumber')),
  status,
  currentMonth,
  targetMonth,
  basePackage: 0,
  kist: 0,
  kistLines: [],
  previousArrears: 0,
  advanceWallet: 0,
  prepayCoverage: 0,
  referralCredit: 0,
  pendingCredits: 0,
  advanceCredit: 0,
  advanceApplied: 0,
  remainingAdvance: 0,
  billBalanceDue: null,
  stampedCredits: 0,
  projectedDue: 0
});

/**
 * Project the next billing cycle's invoice for one customer.
 * context: { currentMonth?, targetMonth?, today?, referralQueued? }
 *   - currentMonth defaults to the Pakistan month of `today`
 *     (default: now); targetMonth defaults to currentMonth + 1.
 *   - referralQueued is the customer's queued SISP-40 referral total
 *     (queuedReferralTotalFor) — the same input the cycle planner
 *     receives; omit it and no referral credit is projected.
 * Returns the projection object, or null when no honest projection
 * exists (archived, billing not started, no price, unpriced bill).
 */
export function projectNextMonthInvoice(customer, context = {}) {
  if (!customer || typeof customer !== 'object' || isArchived(customer)) return null;
  const ctx = context && typeof context === 'object' ? context : {};
  const todayRaw = safeGet(ctx, 'today');
  const todayMonth = todayRaw instanceof Date && Number.isFinite(todayRaw.getTime())
    ? pakistanMonthKey(todayRaw)
    : monthKeyOf(todayRaw);
  const currentMonth = pickMonth(ctx, ['currentMonth', 'current', 'month'])
    ?? todayMonth ?? pakistanMonthKey(new Date());
  const targetMonth = pickMonth(ctx, ['targetMonth', 'target', 'projectMonth'])
    ?? nextMonthKey(currentMonth);
  if (!isMonthKey(targetMonth)) return null;
  const referralParsed = pickNumber(ctx,
    ['referralQueued', 'referralCreditQueued', 'queuedReferral', 'referralAmount']);
  const referralQueued = referralParsed !== null && referralParsed > 0 ? referralParsed : 0;

  const canonical = canonicalCustomer(customer);
  const bills = canonical.bills;
  // A priced bill for the target month wins over an unpriced duplicate
  // sitting earlier in the list; a boolean dueAmount is not a price.
  const existing = bills.find((bill) => bill && monthKeyOf(bill.month) === targetMonth
    && moneyOrZero(bill.dueAmount) > 0) ?? null;

  // Already-billed branch: a priced bill for the target month exists,
  // so report its live engine balance instead of a projection.
  if (existing) {
    const allocations = calculatePaymentAllocations({ customers: [canonical] });
    const summary = allocations.forMonth(canonical.id, targetMonth);
    if (!summary || summary.balanceDueCents === null || summary.balanceDueCents === undefined) return null;
    const { previousArrears } = arrearsAndAdvance(canonical, targetMonth);
    const kist = billKistTotal(existing);
    const billBalanceDue = rupees(summary.balanceDueCents);
    const stampedCredits = rupees(
      cents(moneyOrZero(existing.referralCreditAmount))
      + cents(moneyOrZero(existing.concessionAmount))
      + cents(moneyOrZero(existing.feederHostCreditAmount))
      + cents(moneyOrZero(existing.depositOffsetAmount))
    );
    return {
      ...zeroProjection(customer, targetMonth, currentMonth, 'already-billed'),
      basePackage: Math.max(0, rupees(cents(moneyOrZero(existing.dueAmount)) - cents(kist))),
      kist,
      previousArrears,
      billBalanceDue,
      stampedCredits,
      projectedDue: rupees(cents(previousArrears) + cents(billBalanceDue))
    };
  }

  const line = planCustomerCycleLine(canonical, targetMonth, referralQueued);
  if (line.skipped) {
    if (line.reason === 'free-connection') return zeroProjection(customer, targetMonth, currentMonth, 'free');
    if (line.reason === 'paused') return zeroProjection(customer, targetMonth, currentMonth, 'paused');
    return null; // billing-not-started / no-price / unpriced-bill
  }

  const { walletCents, prepayCents } = splitAdvanceCredit(canonical, targetMonth);
  const referralCredit = line.referralCreditApplied;
  return {
    customerId: canonical.id ?? null,
    customerNumber: cleanCustomerNumber(safeGet(customer, 'customerNumber')),
    status: 'projected',
    currentMonth,
    targetMonth,
    basePackage: line.currentMonthBill,
    kist: line.kistAmount,
    kistLines: line.kistLines,
    previousArrears: line.previousArrears,
    advanceWallet: rupees(walletCents),
    prepayCoverage: rupees(prepayCents),
    referralCredit,
    pendingCredits: rupees(cents(referralCredit) + prepayCents),
    advanceCredit: line.advanceCredit,
    advanceApplied: line.advanceApplied,
    remainingAdvance: line.remainingAdvance,
    billBalanceDue: null,
    stampedCredits: 0,
    projectedDue: line.netDue
  };
}
