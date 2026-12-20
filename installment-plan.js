// SISP-4: Hardware & Wire Installment (Kist / EMI) Auto-Billing Engine.
//
// Customers buy routers (Tenda/TP-Link), ONUs, media converters, or extra
// fiber drop wire on 2-6 monthly installments (kist) alongside their monthly
// internet package. A plan lives on the customer record
// (customer.installmentPlans[]) and is deliberately SEPARATE from the
// one-time new-customer fields (connectionFee, routerModel, routerPrice,
// fiberMeters): those describe what was installed once; a plan describes
// money still owed in monthly slices.
//
// INTEGRATION — this module imports only addMonths from phase3.js
// (phase3.js itself imports only payment-void-audit.js, which imports
// nothing), so core.js can import it without a cycle. The billing
// integration lives in billing-cycle.js: when the SISP-2 monthly cycle
// runs, any active plan
// with monthsBilled < totalMonths appends one line item to that month's
// bill ("Kist [N]/[Total]: [ItemTitle]") and monthsBilled increments by
// one; when monthsBilled reaches totalMonths the plan marks itself
// "completed". No parallel billing path is created — the cycle's existing
// adopt-or-create bill rule still applies, and a kist line is never added
// twice for the same plan + installment (the bill's own kistLines are the
// guard, so even a repeated apply for the same month is safe).
//
// monthsPaid is NOT incremented by the cycle. It is derived at display
// time (buildKistProgress) from settled bills: a billed installment counts
// as paid when its bill month's FIFO balance is zero. The stored
// monthsPaid field is kept only as a fallback for callers without
// allocation data, and sanitize() never lets it exceed monthsBilled.
//
// Tests use synthetic data only; no customer, bill or payment data is ever
// fabricated here.
//
// SISP-29: Early Payoff & Down-Payment Receipt. A plan may be settled early
// (settlePlanEarly) — monthsBilled/monthsPaid jump to totalMonths and the
// status flips to "completed", so dueKistLines (and therefore the SISP-2
// cycle) never bills it again. The payoff amount is exactly
// totalAmount - downPayment - monthlyKist * monthsBilled. A settled-early
// plan keeps optional payoffAmount/payoffDate audit fields, which
// buildKistProgress honours (paid in full, Rs 0 remaining) even when the
// allocation-derived paid count would say otherwise, because the unbilled
// installments were never turned into bills. kistSchedule mirrors cycle
// billing (monthlyKist per installment) for receipts; any rounding
// remainder is reconciled by the payoff formula at settlement, and the
// cycle's per-month math is never changed by this module.

// Sharafat 47: the due month of each schedule row comes from phase3.js
// addMonths (plan start month + installment offset); see kistSchedule.
import { addMonths } from './phase3.js';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const isKistMonth = (value) => typeof value === 'string' && MONTH_RE.test(value);

const makeId = () => globalThis.crypto?.randomUUID?.() ?? `kist-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const money = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100) / 100;
};
// Dues kist-waada-maafi batch: stored/form values are read strictly.
// A boolean, array, hex or exponent string is never money or a month
// count (Number(true) is 1 and Number('0x3e8') is 1000 — both spoofs);
// a plain decimal string (Urdu digits included) still reads, because
// form fields hand numbers over as text.
const plainDigits = (value) => value.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16));
const foldFullwidth = (value) => String(value ?? '').replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
const MAX_KIST_MONEY = 100000000;
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const canonKistId = (value) => foldFullwidth(cleanKistText(value)).replace(/[\u00ad\u0640]/g, '').toLowerCase();
const PLACEHOLDER_TEXT = new Set(['-', '--', '\u2014', '\u2013', 'null', 'undefined', 'n/a', 'na', 'none', 'nil']);
const isPlaceholderText = (value) => PLACEHOLDER_TEXT.has(canonKistId(value));
const strictMoney = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? money(value) : NaN;
  if (typeof value !== 'string') return NaN;
  const text = plainDigits(value.trim()).replace(/[\u066c\uff0c]/g, ',').replace(/\u066b/g, '.');
  // Plain, western-grouped (100,000) or lakh-grouped (1,00,000) only;
  // a malformed grouping (6,00) is corruption, not money.
  if (!/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(text)) return NaN;
  return money(Number(text.replace(/,/g, '')));
};
const strictInt = (value) => {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const text = plainDigits(value.trim());
  return /^-?\d+$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : NaN;
};
// One-line display text: control/bidi/zero-width marks fold away so a
// stored title or id can never break a receipt line or hide characters.
const cleanKistText = (value) => (typeof value === 'string'
  ? value.replace(/[\u200b-\u200d\u2060\ufeff\u00ad\u0640\u202a-\u202e\u2066-\u2069]+/g, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  : '');
// Canonical YYYY-MM-DD from ASCII/Urdu/fullwidth digits; year 0000 and
// other pre-1900 stamps are corruption, never a billing anchor.
const canonDate = (value) => {
  if (typeof value !== 'string') return null;
  const text = plainDigits(value.trim());
  if (!DATE_RE.test(text) || Number(text.slice(0, 4)) < 1900) return null;
  const date = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
};
const validDate = (value) => canonDate(value) !== null;

/** Month (YYYY-MM) a plan starts billing from; null means "already started". */
export function planStartMonth(plan) {
  const start = canonDate(safeGet(plan, 'startDate'));
  return start ? start.slice(0, 7) : null;
}

/**
 * Sanitize one stored kist line on a bill. A line is the receipt of one
 * installment: which plan, which installment number, how much, for what.
 */
export function sanitizeKistLine(value) {
  if (!value || typeof value !== 'object') return null;
  const installmentNumber = strictInt(safeGet(value, 'installmentNumber'));
  const totalMonths = strictInt(safeGet(value, 'totalMonths'));
  const amount = strictMoney(safeGet(value, 'amount'));
  const planId = cleanKistText(safeGet(value, 'planId')).slice(0, 128);
  if (!planId || isPlaceholderText(planId)) return null;
  if (!Number.isSafeInteger(installmentNumber) || installmentNumber < 1) return null;
  if (!Number.isSafeInteger(totalMonths) || totalMonths < 1 || totalMonths > 120) return null;
  // Kist 9/3 is not a receipt line, and a sub-paisa amount that rounds
  // to Rs 0 is not a billed installment.
  if (installmentNumber > totalMonths) return null;
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_KIST_MONEY) return null;
  return {
    planId,
    installmentNumber,
    totalMonths,
    amount,
    itemTitle: isPlaceholderText(safeGet(value, 'itemTitle')) ? '' : cleanKistText(safeGet(value, 'itemTitle')).slice(0, 100)
  };
}

/** Sanitized kist lines for one bill (deduplicated by plan + installment). */
export function sanitizeBillKistLines(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const lines = [];
  for (const entry of value) {
    const line = sanitizeKistLine(entry);
    if (!line) continue;
    const key = `${canonKistId(line.planId)}:${line.installmentNumber}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
  }
  return lines.sort((a, b) => a.installmentNumber - b.installmentNumber || a.planId.localeCompare(b.planId));
}

/** Total kist already recorded on a bill (prefers the stored total). */
export function billKistTotal(bill) {
  if (!bill || typeof bill !== 'object') return 0;
  // The lines are the receipt truth: a stored total that disagrees
  // with them (or is a boolean/hex spoof) never overstates the bill.
  // The stored total is only the legacy fallback when no lines ride.
  const lines = sanitizeBillKistLines(safeGet(bill, 'kistLines'));
  if (lines.length) return money(lines.reduce((sum, line) => sum + line.amount, 0));
  const stored = strictMoney(safeGet(bill, 'kistTotal'));
  return Number.isFinite(stored) && stored >= 0 && stored <= MAX_KIST_MONEY ? stored : 0;
}

/** Sanitize one stored installment plan; returns null when unusable. */
export function sanitizeInstallmentPlan(value) {
  if (!value || typeof value !== 'object') return null;
  const totalAmount = strictMoney(safeGet(value, 'totalAmount'));
  const downPayment = strictMoney(safeGet(value, 'downPayment'));
  const monthlyKist = strictMoney(safeGet(value, 'monthlyKist'));
  const totalMonths = strictInt(safeGet(value, 'totalMonths'));
  const id = cleanKistText(safeGet(value, 'id')).slice(0, 128);
  const itemTitle = cleanKistText(safeGet(value, 'itemTitle')).slice(0, 100);
  if (!id || isPlaceholderText(id)) return null;
  if (!itemTitle || isPlaceholderText(itemTitle)) return null;
  if (!Number.isFinite(totalAmount) || totalAmount <= 0 || totalAmount > MAX_KIST_MONEY) return null;
  if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment >= totalAmount) return null;
  if (!Number.isFinite(monthlyKist) || monthlyKist <= 0 || monthlyKist > MAX_KIST_MONEY) return null;
  // Stored plans may run longer than the 2-6 form range, but a
  // five-figure month count is corruption, not a plan (schedule DoS).
  if (!Number.isSafeInteger(totalMonths) || totalMonths < 1 || totalMonths > 120) return null;
  let monthsBilled = Number.isSafeInteger(strictInt(safeGet(value, 'monthsBilled'))) ? strictInt(safeGet(value, 'monthsBilled')) : 0;
  let monthsPaid = Number.isSafeInteger(strictInt(safeGet(value, 'monthsPaid'))) ? strictInt(safeGet(value, 'monthsPaid')) : 0;
  monthsBilled = Math.max(0, Math.min(totalMonths, monthsBilled));
  monthsPaid = Math.max(0, Math.min(monthsBilled, monthsPaid));
  // SISP-29: optional early-payoff audit fields. Absent on old plans
  // (null); a settled-early plan always carries at least payoffAmount
  // (0 is valid — a rounding-zero remainder still counts as settled).
  // NOTE: Number(null) is 0, so null/undefined must map to NaN first,
  // otherwise every old plan would look settled-early.
  const payoffAmountRaw = safeGet(value, 'payoffAmount') ?? NaN;
  const payoffAmountStrict = payoffAmountRaw === '' ? NaN : strictMoney(payoffAmountRaw);
  const payoffAmount = Number.isFinite(payoffAmountStrict) && payoffAmountStrict >= 0 && payoffAmountStrict <= MAX_KIST_MONEY
    ? payoffAmountStrict
    : null;
  const payoffDate = canonDate(safeGet(value, 'payoffDate'));
  // Plan N: how a settled-early plan was closed — a recorded payment or
  // an explicit waiver with a stored reason. Absent on old plans (null);
  // an invalid method, an empty reason or a non-string payment id is
  // dropped, never trusted from storage.
  const payoffMethodRaw = safeGet(value, 'payoffMethod');
  const payoffMethod = payoffMethodRaw === 'payment' || payoffMethodRaw === 'waiver' ? payoffMethodRaw : null;
  const payoffReasonRaw = isPlaceholderText(safeGet(value, 'payoffReason')) ? '' : cleanKistText(safeGet(value, 'payoffReason'));
  const payoffReason = payoffReasonRaw ? payoffReasonRaw.slice(0, 200) : null;
  const payoffPaymentIdRaw = isPlaceholderText(safeGet(value, 'payoffPaymentId')) ? '' : cleanKistText(safeGet(value, 'payoffPaymentId')).slice(0, 128);
  const payoffPaymentId = payoffPaymentIdRaw || null;
  return {
    id,
    itemTitle,
    totalAmount,
    downPayment,
    monthlyKist,
    totalMonths,
    monthsBilled,
    monthsPaid,
    payoffAmount,
    payoffDate,
    payoffMethod,
    payoffReason,
    payoffPaymentId,
    startDate: canonDate(safeGet(value, 'startDate')),
    // Status is derived, never trusted from storage: a plan is completed
    // exactly when every installment has been billed.
    status: monthsBilled >= totalMonths ? 'completed' : 'active'
  };
}

/** Sanitized installment plans for one customer (deduplicated by id). */
export function sanitizeInstallmentPlans(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const plans = [];
  for (const entry of value) {
    const plan = sanitizeInstallmentPlan(entry);
    if (!plan || seen.has(canonKistId(plan.id))) continue;
    seen.add(canonKistId(plan.id));
    plans.push(plan);
  }
  return plans;
}

/**
 * Validate + build a new plan from form input. Throws with a plain message
 * on bad input (the profile form surfaces it as a toast). Spec range is
 * 2-6 monthly installments; monthlyKist may be omitted, in which case it
 * is derived as (totalAmount - downPayment) / totalMonths.
 */
export function createInstallmentPlan(input, { id = makeId() } = {}) {
  const itemTitle = cleanKistText(safeGet(input, 'itemTitle'));
  if (!itemTitle || isPlaceholderText(itemTitle)) throw new Error('Enter what the installment is for (e.g. Tenda F3 Router + 120m Fiber).');
  if (itemTitle.length > 100) throw new Error('Installment item name must be 100 characters or less.');
  const totalAmount = strictMoney(safeGet(input, 'totalAmount'));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) throw new Error('Enter a total installment amount greater than zero.');
  const downPayment = safeGet(input, 'downPayment') === '' || safeGet(input, 'downPayment') === null || safeGet(input, 'downPayment') === undefined
    ? 0
    : strictMoney(safeGet(input, 'downPayment'));
  if (!Number.isFinite(downPayment) || downPayment < 0) throw new Error('Down payment cannot be negative.');
  if (downPayment >= totalAmount) throw new Error('Down payment must be less than the total amount — otherwise there is nothing left to pay in installments.');
  const totalMonths = strictInt(safeGet(input, 'totalMonths'));
  if (!Number.isSafeInteger(totalMonths) || totalMonths < 2 || totalMonths > 6) {
    throw new Error('Installments must be between 2 and 6 months.');
  }
  let monthlyKist;
  if (safeGet(input, 'monthlyKist') === '' || safeGet(input, 'monthlyKist') === null || safeGet(input, 'monthlyKist') === undefined) {
    monthlyKist = money((totalAmount - downPayment) / totalMonths);
  } else {
    monthlyKist = strictMoney(safeGet(input, 'monthlyKist'));
  }
  if (!Number.isFinite(monthlyKist) || monthlyKist <= 0) throw new Error('Enter a monthly installment amount greater than zero.');
  // One kist can never exceed everything still owed after the down
  // payment — that would bill the customer more than the item price.
  if (monthlyKist > money(totalAmount - downPayment)) throw new Error('Monthly installment cannot be more than the amount left after the down payment.');
  let startDate = null;
  if (typeof safeGet(input, 'startDate') === 'string' && safeGet(input, 'startDate').trim() !== '') {
    startDate = canonDate(safeGet(input, 'startDate'));
    if (!startDate) throw new Error('Enter a valid installment start date.');
  }
  return sanitizeInstallmentPlan({
    id,
    itemTitle,
    totalAmount,
    downPayment,
    monthlyKist,
    totalMonths,
    monthsBilled: 0,
    monthsPaid: 0,
    startDate,
    status: 'active'
  });
}

/**
 * The kist lines a billing cycle for `month` still owes this customer:
 * one per active plan whose next installment has not been billed yet and
 * is not already recorded on this month's bill. Plans whose start month
 * is after the cycle month are not due yet.
 *
 * Idempotency rule: if this month's bill already carries ANY line for a
 * plan, that plan is done for this month — even though monthsBilled has
 * already advanced past that installment. Without this, a repeated apply
 * for the same month would bill the NEXT installment into the same bill.
 */
export function dueKistLines(customer, month) {
  if (!customer || !isKistMonth(month)) return [];
  const billsRaw = safeGet(customer, 'bills');
  const bills = Array.isArray(billsRaw) ? billsRaw : [];
  const bill = bills.find((row) => safeGet(row, 'month') === month) ?? null;
  const billLines = sanitizeBillKistLines(safeGet(bill, 'kistLines'));
  const applied = new Set(billLines.map((line) => `${canonKistId(line.planId)}:${line.installmentNumber}`));
  const appliedPlans = new Set(billLines.map((line) => canonKistId(line.planId)));
  const lines = [];
  for (const plan of sanitizeInstallmentPlans(safeGet(customer, 'installmentPlans'))) {
    if (plan.status !== 'active') continue;
    if (plan.monthsBilled >= plan.totalMonths) continue;
    if (appliedPlans.has(canonKistId(plan.id))) continue;
    const startMonth = planStartMonth(plan);
    if (startMonth && startMonth > month) continue;
    const installmentNumber = plan.monthsBilled + 1;
    if (applied.has(`${canonKistId(plan.id)}:${installmentNumber}`)) continue;
    lines.push({
      planId: plan.id,
      installmentNumber,
      totalMonths: plan.totalMonths,
      amount: plan.monthlyKist,
      itemTitle: plan.itemTitle
    });
  }
  return lines;
}

/** Display label for one kist line, e.g. "Kist 2/3: Tenda F3 Router". */
export function kistLineLabel(line) {
  // Label-only validation: receipt breakdown rows carry the numbers
  // and title without a planId/amount, so those are not required
  // here — but kist 9/3 or a spoofed count still reads empty.
  if (!line || typeof line !== 'object') return '';
  const installmentNumber = strictInt(safeGet(line, 'installmentNumber'));
  const totalMonths = strictInt(safeGet(line, 'totalMonths'));
  if (!Number.isSafeInteger(installmentNumber) || installmentNumber < 1) return '';
  if (!Number.isSafeInteger(totalMonths) || totalMonths < 1 || totalMonths > 120) return '';
  if (installmentNumber > totalMonths) return '';
  const title = (isPlaceholderText(safeGet(line, 'itemTitle')) ? '' : cleanKistText(safeGet(line, 'itemTitle')).slice(0, 100)) || 'Installment';
  return `Kist ${installmentNumber}/${totalMonths}: ${title}`;
}

/**
 * Advance plans after a cycle billed `appliedLines` for a month. Returns a
 * new sanitized plan list: monthsBilled +1 per applied line, status flips
 * to "completed" exactly when the last installment is billed. Plans with
 * no applied line are returned unchanged.
 */
export function advancePlansForBilledLines(plans, appliedLines) {
  const sanitized = sanitizeInstallmentPlans(plans);
  if (!Array.isArray(appliedLines) || !appliedLines.length) return sanitized;
  const billedByPlan = new Map();
  // Sanitized + deduplicated: the same applied line twice (double
  // tap / repeated cycle) advances the plan once, and an invalid
  // line (kist 9/3, Rs 0) never advances it at all.
  for (const line of sanitizeBillKistLines(appliedLines)) {
    billedByPlan.set(canonKistId(line.planId), (billedByPlan.get(canonKistId(line.planId)) ?? 0) + 1);
  }
  return sanitized.map((plan) => {
    const billed = billedByPlan.get(canonKistId(plan.id));
    if (!billed) return plan;
    return sanitizeInstallmentPlan({ ...plan, monthsBilled: plan.monthsBilled + billed });
  });
}

/**
 * Remaining unpaid balance of one plan, exactly as SISP-29 defines it:
 * totalAmount - downPayment - monthlyKist * monthsBilled. Zero for
 * completed plans (including settled-early ones) and for unusable input.
 */
export function earlyPayoffAmount(plan) {
  const sanitized = sanitizeInstallmentPlan(plan);
  if (!sanitized || sanitized.status !== 'active') return 0;
  return Math.max(0, money(sanitized.totalAmount - sanitized.downPayment - sanitized.monthlyKist * sanitized.monthsBilled));
}

/**
 * Plan N: validate one payoff path choice before anything is settled.
 * Returns an error string, or null when the choice is usable. A payoff
 * is either a recorded payment or an explicit waiver with a stored
 * reason — never a silent close. A waiver with a blank reason and any
 * other method are both errors; the caller must not settle on an error.
 */
export function validatePayoffChoice(choice) {
  const method = safeGet(choice, 'method');
  if (method !== 'payment' && method !== 'waiver') return 'Choose how the remaining kist is closed: record a payoff payment, or waive it with a reason.';
  if (method === 'waiver' && (!cleanKistText(safeGet(choice, 'reason')) || isPlaceholderText(safeGet(choice, 'reason')))) {
    return 'A waived payoff needs a reason on record.';
  }
  return null;
}

/**
 * Settle one active plan early. Returns a new sanitized plan list: the
 * matching plan gets monthsBilled = monthsPaid = totalMonths (so sanitize
 * derives status "completed") plus payoffAmount/payoffDate audit fields.
 * Completed plans, unknown ids and unusable input leave the list
 * unchanged (sanitized). This alone guarantees the next SISP-2 cycle
 * bills Rs 0 for the plan: dueKistLines skips completed plans and plans
 * with monthsBilled >= totalMonths.
 *
 * Plan N: when `method` is given it is recorded (payment, optionally
 * with the payment id the operator just recorded, or waiver with its
 * required reason). An invalid method, or a waiver without a reason,
 * leaves the list unchanged — the plan is never silently closed.
 * Omitting `method` preserves the pre-Plan-N behaviour (settles with no
 * method on record) so existing callers and their tests keep working;
 * the profile UI always passes a method.
 */
export function settlePlanEarly(plans, planId, { date = null, method = null, reason = null, paymentId = null } = {}) {
  const sanitized = sanitizeInstallmentPlans(plans);
  if (typeof planId !== 'string' || !canonKistId(planId)) return sanitized;
  if (method !== null && validatePayoffChoice({ method, reason }) !== null) return sanitized;
  return sanitized.map((plan) => {
    if (canonKistId(plan.id) !== canonKistId(planId) || plan.status !== 'active') return plan;
    return sanitizeInstallmentPlan({
      ...plan,
      monthsBilled: plan.totalMonths,
      monthsPaid: plan.totalMonths,
      payoffAmount: earlyPayoffAmount(plan),
      payoffDate: canonDate(date),
      payoffMethod: method,
      payoffReason: method === 'waiver' ? reason : null,
      payoffPaymentId: method === 'payment' ? paymentId : null
    });
  });
}

/**
 * Receipt schedule for one plan: one row per installment at the cycle's
 * monthlyKist, marked billed/remaining by monthsBilled. Each row also
 * names the month it falls due — the plan start month plus the
 * installment offset (installment i is due in startMonth + (i - 1),
 * per the cycle's own rule in dueKistLines); a plan with no startDate
 * has no anchor, so its rows carry month: null. The rows mirror
 * what the SISP-2 cycle bills each month; they are not a second billing
 * path, and the payoff formula (not this schedule) reconciles any
 * rounding remainder when a plan is settled early.
 */
export function kistSchedule(plan) {
  const sanitized = sanitizeInstallmentPlan(plan);
  if (!sanitized) return [];
  const startMonth = planStartMonth(sanitized);
  const rows = [];
  for (let i = 1; i <= sanitized.totalMonths; i++) {
    rows.push({
      installmentNumber: i,
      totalMonths: sanitized.totalMonths,
      month: startMonth ? addMonths(startMonth, i - 1) : null,
      amount: sanitized.monthlyKist,
      status: i <= sanitized.monthsBilled ? 'billed' : 'remaining'
    });
  }
  return rows;
}
/**
 * Advance plans whose installment was fully covered by a SISP-33 FIFO
 * payment: monthsPaid +1 per covered plan. sanitize() caps monthsPaid at
 * monthsBilled, so a covered installment never counts before it was
 * billed. Plans not in the covered set are returned unchanged (sanitized).
 * This is the stored fallback field only — buildKistProgress still derives
 * monthsPaid from settled bill months whenever allocations are supplied.
 */
export function advancePlansForCoveredKist(plans, coveredPlanIds) {
  const coveredRaw = coveredPlanIds instanceof Set ? [...coveredPlanIds] : (Array.isArray(coveredPlanIds) ? coveredPlanIds : []);
  const covered = new Set(coveredRaw.map((id) => canonKistId(id)).filter(Boolean));
  const sanitized = sanitizeInstallmentPlans(plans);
  if (covered.size === 0) return sanitized;
  return sanitized.map((plan) => (covered.has(canonKistId(plan.id))
    ? sanitizeInstallmentPlan({ ...plan, monthsPaid: plan.monthsPaid + 1 })
    : plan));
}

/**
 * Progress for every plan on a customer, for the profile progress bar.
 * `allocations` is the optional result of core.calculatePaymentAllocations
 * ({ forMonth(customerId, month) -> { balanceDueCents } }); when supplied,
 * monthsPaid counts billed installments whose bill month is fully settled
 * (FIFO balance zero). Without it, the stored monthsPaid is used.
 * Returns { plans: [...], totals: { activeCount, completedCount,
 * totalRemaining, totalMonthlyKist } }.
 */
export function buildKistProgress(customer, allocations = null) {
  const plans = sanitizeInstallmentPlans(safeGet(customer, 'installmentPlans'));
  const billsRaw = safeGet(customer, 'bills');
  const bills = Array.isArray(billsRaw) ? billsRaw : [];
  const settledMonths = new Set();
  if (allocations && typeof allocations.forMonth === 'function') {
    for (const bill of bills) {
      const billMonth = safeGet(bill, 'month');
      if (!bill || !isKistMonth(billMonth)) continue;
      let summary = null;
      try { summary = allocations.forMonth(safeGet(customer, 'id'), billMonth); } catch { summary = null; }
      if (summary && safeGet(summary, 'balanceDueCents') === 0) settledMonths.add(billMonth);
    }
  }
  const detailed = plans.map((plan) => {
    // SISP-29: a settled-early plan is paid in full with Rs 0 remaining,
    // even though its unbilled installments never became bills (so the
    // allocation-derived paid count below would undercount them).
    // A payoff date alone is not a settlement: the audit amount is
    // what a settled-early plan always carries, so a stray date can
    // never zero a real remaining balance.
    const settledEarly = plan.payoffAmount !== null;
    let monthsPaid = plan.monthsPaid;
    if (!settledEarly && allocations && typeof allocations.forMonth === 'function') {
      // One installment counts once even when a duplicated bill row
      // repeats its line in the same settled month.
      const paidInstallments = new Set(bills.flatMap((bill) => (settledMonths.has(safeGet(bill, 'month'))
        ? sanitizeBillKistLines(safeGet(bill, 'kistLines'))
          .filter((line) => canonKistId(line.planId) === canonKistId(plan.id))
          .map((line) => line.installmentNumber)
        : [])));
      monthsPaid = Math.min(plan.monthsBilled, paidInstallments.size);
    }
    if (settledEarly) monthsPaid = plan.totalMonths;
    const remainingAmount = settledEarly
      ? 0
      : Math.max(0, money(plan.totalAmount - plan.downPayment - plan.monthlyKist * monthsPaid));
    return {
      ...plan,
      monthsPaid,
      remainingAmount,
      percentBilled: plan.totalMonths ? Math.round((plan.monthsBilled / plan.totalMonths) * 100) : 0,
      percentPaid: plan.totalMonths ? Math.round((monthsPaid / plan.totalMonths) * 100) : 0,
      statusLabel: plan.status === 'completed' ? 'Completed' : 'Active'
    };
  });
  return {
    plans: detailed,
    totals: {
      activeCount: detailed.filter((plan) => plan.status === 'active').length,
      completedCount: detailed.filter((plan) => plan.status === 'completed').length,
      totalRemaining: money(detailed.reduce((sum, plan) => sum + plan.remainingAmount, 0)),
      totalMonthlyKist: money(detailed.filter((plan) => plan.status === 'active').reduce((sum, plan) => sum + plan.monthlyKist, 0))
    }
  };
}
