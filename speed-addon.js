// SISP-106: Temporary Bandwidth Boost / Add-On Micro-Billing.
//
// A boost is a paid, time-boxed speed upgrade sold on top of the
// customer's existing package: the operator logs it (boostMbps,
// durationDays, addonFeePKR, startDate -> expiryDate) and the customer
// keeps their base package — packagePrice / monthlySellingAmount and
// the package label are NEVER changed by a boost.
//
// Storage: the log rides the customer record as `speedBoosts: [...]`
// (sanitized by core.js sanitizeSpeedBoosts on every load), so it
// travels with the ledger state and its JSON backups with no new
// store. Legacy records carry no log and read as "no boosts".
//
// Money: the add-on fee is a ONE-TIME charge settled exactly like a
// SISP-43 billed ticket charge. The pending fee joins the Quick
// Collect payable once its start date has arrived (Batch28 Due:
// an upcoming-start fee is a named future hissa, never due-now);
// when a collection covers it, the settled lines ride
// the payment as `addonCharges: [{ boostId, amount }]` and core's
// allocation engine keeps that portion out of bill money, advance
// credit and the auto-package fee follow — the fee is add-on revenue,
// never package revenue. Void (SISP-34) / undo reopens exactly the
// boosts the voided payment's stamp settled. Charges settle whole,
// oldest first, only from the amount left after ALL bill dues (and
// after ticket charges) — the SISP-43 planner rule — and only on the
// Quick Collect surface, the same surface that settles ticket charges
// (Field Mode and bulk collect pass no ticket list and stay bill-only
// for charges, exactly as with SISP-43).
//
// Expiry is DERIVED live (expiryDate < today), never a stored flag, so
// it can never go stale. The MikroTik queue snippets live in
// mikrotik-generator.js (buildSpeedBoostSnippet /
// buildSpeedBoostRestoreSnippet), next to the other router text.
//
// Standing rules: a FREE connection (isFreeConnection) is never billed
// anything, so a paid boost is refused for one; a boost whose start
// falls inside an ACTIVE vacation hold (SISP-8/47) is refused — adding
// one must never unpause or bill around a hold. Tests use synthetic
// data only.
import { sanitizeSpeedBoosts } from './core.js';
import { vacationHoldState } from './pause-billing.js';

const round2 = (n) => Math.round(Number(n) * 100) / 100;
// Type-strict figure: a real number, or a plain digit string (Urdu/Arabic/
// fullwidth digits folded, comma groups allowed). Boolean/array/hex/
// scientific text is never a speed, a day count, or money.
function strictFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(folded) ? Number(folded) : null;
}
// Batch28 Due: stored flag spellings EK shared qaida hai —
// core isArchivedCustomer wala set (true/1/'true'/'1'/'yes'),
// taake Due List, Dashboard bridge aur boost guard ek hi
// customer ko ek hi tarah parhein. 'false'/'no'/'0'/'on'
// live/not-free hai, truthiness kabhi nahi.
function flagOn(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', '1'].includes(value.trim().toLowerCase());
}

/** Strict YYYY-MM-DD calendar validation (leap-aware), no Date parsing. */
export function isValidBoostDate(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const daysInMonth = [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 30, 31, 30, 31, 31][m - 1];
  return d <= daysInMonth;
}

/** Add whole days to a YYYY-MM-DD date (UTC math, DST-proof). */
export function addBoostDays(ymd, days) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** 'YYYY-MM-DD' for a Date in local time (the app's date-key shape). */
export function boostDateKey(referenceDate = new Date()) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime()) ? referenceDate : new Date();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

/** The customer's sanitized boost log ([] when none recorded). */
export function speedBoostsOf(customer) {
  return sanitizeSpeedBoosts(customer?.speedBoosts);
}

/** Next boost id for one customer: one above the highest BST-N, from BST-101. */
export function nextBoostId(customer) {
  let max = 100;
  for (const boost of speedBoostsOf(customer)) {
    const n = Number(String(boost.boostId).slice(4));
    if (Number.isSafeInteger(n) && n > max) max = n;
  }
  return `BST-${max + 1}`;
}

/**
 * Validate boost fields and build the record (throws on bad input).
 * expiryDate = startDate + durationDays: the boost runs through its
 * expiry date and is flagged expired only once expiryDate < today.
 */
export function createSpeedBoost(customer, fields = {}, referenceDate = new Date()) {
  const boostMbps = strictFigure(fields.boostMbps);
  if (boostMbps === null || round2(boostMbps) <= 0 || boostMbps > 10000) {
    throw new Error('Enter a valid boost speed in Mbps (greater than zero).');
  }
  const durationDays = strictFigure(fields.durationDays);
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) {
    throw new Error('Boost duration must be a whole number of days between 1 and 365.');
  }
  const addonFeePKR = strictFigure(fields.addonFeePKR);
  if (addonFeePKR === null || round2(addonFeePKR) <= 0) {
    throw new Error('Enter a valid add-on fee greater than zero.');
  }
  const startDate = typeof fields.startDate === 'string' && fields.startDate.trim()
    ? fields.startDate.trim()
    : boostDateKey(referenceDate);
  if (!isValidBoostDate(startDate)) throw new Error('Enter a valid boost start date.');
  return {
    boostId: nextBoostId(customer),
    boostMbps: round2(boostMbps),
    durationDays,
    addonFeePKR: round2(addonFeePKR),
    startDate,
    expiryDate: addBoostDays(startDate, durationDays),
    chargePaid: false,
    chargePaidAt: '',
    chargePaymentId: ''
  };
}

/**
 * Append a boost to a customer's log (pure state transform; the caller
 * persists). Guards: archived customers take no boosts; FREE
 * connections are never billed, so a paid add-on is refused; a boost
 * starting inside an ACTIVE vacation hold is refused (it must never
 * unpause billing — sell it when the customer resumes, or with a start
 * date after the hold).
 */
export function addSpeedBoost(state, customerId, fields = {}, referenceDate = new Date()) {
  const customer = state?.customers?.find((c) => c.id === customerId);
  if (!customer) throw new Error('Customer not found.');
  if (flagOn(customer.archived)) throw new Error('Archived customers cannot receive speed boosts. Unarchive the customer first.');
  if (flagOn(customer.isFreeConnection)) {
    throw new Error('FREE connections are never billed — a paid speed boost cannot be added to this customer.');
  }
  const boost = createSpeedBoost(customer, fields, referenceDate);
  if (vacationHoldState(customer, boost.startDate) === 'active') {
    throw new Error('This customer is on a vacation hold — a speed boost cannot start during the hold. Resume the customer first, or pick a start date after the hold.');
  }
  const speedBoosts = [...speedBoostsOf(customer), boost];
  return {
    state: {
      ...state,
      customers: state.customers.map((c) => (c.id === customerId ? { ...c, speedBoosts } : c))
    },
    boost
  };
}

/** Derived lifecycle of one boost on a given day — never stored. */
export function speedBoostStatus(boost, todayStr) {
  if (!boost || typeof boost !== 'object' || !isValidBoostDate(boost.startDate)
    || !isValidBoostDate(boost.expiryDate) || boost.expiryDate < boost.startDate) return 'unknown';
  const today = isValidBoostDate(todayStr) ? todayStr : boostDateKey();
  if (boost.expiryDate < today) return 'expired';
  if (boost.startDate > today) return 'upcoming';
  return 'active';
}

/** True once the boost's expiry date has passed (expiryDate < today). */
export function isSpeedBoostExpired(boost, todayStr) {
  return speedBoostStatus(boost, todayStr) === 'expired';
}

// Batch28 Due: boost fee due-now sirf jab start aaj ya past
// ho. Aanay walay start (upcoming) ki fee future bill ki
// tarah alag named hissa hai — Due kul mein start tareekh ke
// saath, magar due-now / Collect seam / QC payable /
// settlement se bahar, jab tak start ka din na aa jaye.
// Reference din PKT hai (scorer wala din), Date ya
// 'YYYY-MM-DD' dono qabool; na diya jaye to aaj PKT.
function boostReferenceDay(referenceDate = null) {
  if (typeof referenceDate === 'string' && isValidBoostDate(referenceDate.trim())) {
    return referenceDate.trim();
  }
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate : new Date();
  try {
    return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  } catch { return boostDateKey(date); }
}
const unpaidBoosts = (customer) => speedBoostsOf(customer)
  .filter((boost) => !boost.chargePaid && boost.addonFeePKR > 0)
  .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate))
    || (Number(String(a.boostId).slice(4)) - Number(String(b.boostId).slice(4))));
const isUpcomingBoost = (boost, today) =>
  isValidBoostDate(boost.startDate) && boost.startDate > today;

/**
 * Due-now unpaid add-on fee lines for one customer, oldest
 * boost first. Upcoming-start fees are NOT due-now lines, so
 * the QC payable (which reads these lines, not the charges
 * map) and the settlement planner exclude them too.
 */
export function pendingAddonChargeLines(customer, referenceDate = null) {
  const today = boostReferenceDay(referenceDate);
  return unpaidBoosts(customer)
    .filter((boost) => !isUpcomingBoost(boost, today))
    .map((boost) => ({ boostId: boost.boostId, amount: round2(boost.addonFeePKR) }));
}

/** Upcoming-start unpaid boost fees, named with start date. */
export function upcomingAddonChargeLines(customer, referenceDate = null) {
  const today = boostReferenceDay(referenceDate);
  return unpaidBoosts(customer)
    .filter((boost) => isUpcomingBoost(boost, today))
    .map((boost) => ({
      boostId: boost.boostId,
      amount: round2(boost.addonFeePKR),
      amountCents: Math.round(boost.addonFeePKR * 100),
      startDate: boost.startDate,
    }));
}

// Batch14 Due: pending boost totals bucketed arrears/current by
// start month (undated reads as arrears), for the Due row model.
// Batch28 Due: boostCents/arrears/current/oldestChargeDate
// sirf due-now (start aaj/past) hain; upcoming fee alag
// upcomingBoostCents + upcomingBoosts (start tareekh samait)
// hai, taake Due kul mein named rahay magar current bucket,
// score aur Collect due-now mein kabhi na ghusay.
export function pendingAddonChargeTotals(customer, currentMonth, referenceDate = null) {
  const today = boostReferenceDay(referenceDate);
  let boostCents = 0, arrearsCents = 0, currentCents = 0, oldestChargeDate = '';
  let upcomingBoostCents = 0;
  const upcomingBoosts = [];
  for (const boost of unpaidBoosts(customer)) {
    const cents = Math.round(boost.addonFeePKR * 100);
    const date = isValidBoostDate(boost.startDate) ? boost.startDate : '';
    if (date && date > today) {
      upcomingBoostCents += cents;
      upcomingBoosts.push({ boostId: boost.boostId, amountCents: cents, amount: cents / 100, startDate: date });
      continue;
    }
    boostCents += cents;
    if (date && date.slice(0, 7) >= String(currentMonth ?? '')) currentCents += cents;
    else arrearsCents += cents;
    if (date && (!oldestChargeDate || date < oldestChargeDate)) oldestChargeDate = date;
  }
  return {
    boostCents, arrearsCents, currentCents, oldestChargeDate,
    upcomingBoostCents, upcomingBoosts,
    totalBoostCents: boostCents + upcomingBoostCents,
  };
}

/** Due-now unpaid add-on fees for one customer (PKR rupees). */
export function addonChargesPending(customer, referenceDate = null) {
  return round2(pendingAddonChargeLines(customer, referenceDate)
    .reduce((sum, line) => sum + line.amount, 0));
}

/** Upcoming-start unpaid add-on fees (PKR rupees, not due now). */
export function upcomingAddonChargesPending(customer, referenceDate = null) {
  return round2(upcomingAddonChargeLines(customer, referenceDate)
    .reduce((sum, line) => sum + line.amount, 0));
}

/**
 * Plan which pending boost charges a collection remainder settles.
 * Whole charges only, oldest first — a boost fee is never split across
 * receipts (the SISP-43 planner rule for ticket charges).
 */
export function planAddonChargeSettlement(customer, availableCents, referenceDate = null) {
  const budgetFigure = strictFigure(availableCents);
  const budget = budgetFigure === null ? 0 : Math.max(0, Math.floor(budgetFigure));
  const lines = [];
  let totalCents = 0;
  // Batch28 Due: upcoming-start fee settle nahi hoti — woh
  // due-now hi nahi hai, start ke din se pehle wasooli nahi.
  for (const line of pendingAddonChargeLines(customer, referenceDate)) {
    const lineCents = Math.round(line.amount * 100);
    if (totalCents + lineCents > budget) break;
    lines.push(line);
    totalCents += lineCents;
  }
  return { lines, totalCents };
}

/**
 * Mark the planned boost charges paid by one recorded payment (pure
 * customer transform). The payment id is stamped on each boost so a
 * later void/undo of exactly that payment reopens exactly these
 * charges. A boost whose fee no longer matches the planned line, or
 * that is already paid, is skipped — a fee is never settled twice.
 */
export function settleAddonCharges(customer, lines, paymentId, paidDate = '') {
  const boosts = speedBoostsOf(customer);
  const stampId = typeof paymentId === 'string' ? paymentId.trim() : '';
  if (!stampId) return { ...customer, speedBoosts: boosts };
  const wanted = new Map((Array.isArray(lines) ? lines : [])
    .map((line) => [String(line?.boostId || ''), line])
    .filter(([boostId]) => boostId));
  if (wanted.size === 0) return { ...customer, speedBoosts: boosts };
  const next = boosts.map((boost) => {
    const line = wanted.get(boost.boostId);
    if (!line || boost.chargePaid) return boost;
    const lineAmount = strictFigure(line.amount);
    if (lineAmount === null || Math.round(lineAmount * 100) !== Math.round(boost.addonFeePKR * 100)) return boost;
    return {
      ...boost,
      chargePaid: true,
      chargePaidAt: isValidBoostDate(paidDate) ? paidDate.trim() : '',
      chargePaymentId: stampId
    };
  });
  return { ...customer, speedBoosts: next };
}

/**
 * Reopen the boost charges one payment settled (the void / undo
 * rollback). Only boosts whose settlement still belongs to that
 * payment are touched: a boost re-settled by a different payment is
 * left exactly as it is.
 */
export function unsettleAddonChargesForPayment(customer, payment) {
  const lines = Array.isArray(payment?.addonCharges) ? payment.addonCharges : [];
  const ids = new Set(lines.map((line) => String(line?.boostId || '')).filter(Boolean));
  const paymentId = typeof payment?.id === 'string' ? payment.id.trim() : '';
  // No readable payment id: never reopen a settlement that may belong
  // to a different payment.
  if (!paymentId) return { customer: { ...customer, speedBoosts: speedBoostsOf(customer) }, reopened: [] };
  const reopened = [];
  const next = speedBoostsOf(customer).map((boost) => {
    if (!ids.has(boost.boostId) || !boost.chargePaid) return boost;
    if (boost.chargePaymentId && boost.chargePaymentId !== paymentId) return boost;
    reopened.push(boost.boostId);
    return { ...boost, chargePaid: false, chargePaidAt: '', chargePaymentId: '' };
  });
  return { customer: { ...customer, speedBoosts: next }, reopened };
}
