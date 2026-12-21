/**
 * star-subscribers.js — SISP-120: Star Timely Payer recognition.
 *
 * The star is a pure, live derivation from the saved ledger. It is never
 * stored on the customer, so voiding a receipt (SISP-34), recording a late
 * completion, or breaking a Waada removes it on the next render without a
 * migration or a second balance.
 *
 * Streak rule (explicit):
 * - Only the three completed calendar months immediately before the
 *   reference month are evaluated. The current, in-progress month neither
 *   earns nor breaks the streak.
 * - Each evaluated month must have a priced bill and that bill must be
 *   fully paid under core's allocation engine (derivedBillStatus).
 * - A month is timely when the last settlement contribution the engine
 *   actually used carries a recorded date on or before the 10th of that
 *   bill month. Contributions are the engine's carry-forward credit
 *   sources (whose recorded date is the original advance/receipt date),
 *   same-month receipt and discount allocations, and — only for any
 *   remaining balance the allocation summary cannot account for — the
 *   bill's audited waiver/offset stamps and their AppliedAt dates. An
 *   advance therefore completes a later bill on the date the advance was
 *   recorded, not on the later bill's generation date.
 * - A missing bill in one of the three completed months breaks the
 *   streak, including a paused/skipped month. Months before the customer
 *   existed simply are not there yet, so a newer customer cannot have
 *   the required three completed billed months.
 * - Any positive engine balance on a completed bill month (including an
 *   older month outside the three-month window) is completed arrears and
 *   blocks the star. The in-progress month's balance is not arrears for
 *   this recognition rule.
 *
 * Broken Waadas are counted by SISP-98's computeWaadaScore
 * (waada-queue.js) — the single house definition: a non-voided payment
 * whose clearedWaada stamp was paid after the stamped promiseDate is
 * broken, plus the customer's live promise when its tier is broken,
 * judged against the total outstanding over priced bills computed
 * below. (This module originally mirrored that definition locally from
 * the recorded primitives; the SISP-120 reconciliation replaced the
 * mirror with the shared function — see brokenWaadaCount.)
 */
import { calculatePaymentAllocations, derivedBillStatus } from './core.js';
import { computeWaadaScore, getWaadaTodayString, isValidWaadaDate } from './waada-queue.js';
import { t } from './nav-language.js';

export const STAR_TIMELY_PAYER_REQUIRED_MONTHS = 3;
export const STAR_TIMELY_PAYER_DEADLINE_DAY = 10;

const foldDigits = (value) => String(value ?? '')
  .replace(/[\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '')
  .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g,
    (ch) => String(ch.charCodeAt(0) % 16));
const canonicalMonth = (value) => {
  const match = /^([1-9]\d{3})[-/.](\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  const mon = Number(match[2]);
  return mon >= 1 && mon <= 12 ? `${match[1]}-${String(mon).padStart(2, '0')}` : null;
};
const validMonth = (value) => canonicalMonth(value) !== null;
// Plain decimal money only: Urdu/fullwidth digits + grouping fold in;
// bool/array/hex/exponent/sub-paisa/unsafe amounts settle nothing.
function plainAmount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.round(value * 100) / 100 === value ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim()
    .replace(/\u066b/g, '.').replace(/\u066c/g, '')
    .replace(/[\s,]/g, '')
    .replace(/^(?:rs\.?|pkr|\u20a8)/i, '').replace(/\/-$/, '');
  if (!/^[+-]?(?:\d+(?:\.\d{1,2})?|\d+\.)$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}
const cents = (value) => {
  const amount = plainAmount(value);
  if (amount === null || amount < 0) return 0;
  const result = Math.round(amount * 100);
  return Number.isSafeInteger(result) ? result : 0;
};
// Allocation cents must be a whole, safe, non-negative plain integer.
function plainCents(value) {
  const amount = plainAmount(value);
  return amount !== null && Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}
const datePart = (value) => {
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim();
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/.exec(text);
  if (!match) return null;
  const day = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  if (Number(match[1]) < 2000 || Number(match[1]) > 2100) return null;
  // An impossible clock time ('25:99') is no recorded date at all,
  // and neither is an impossible zone offset ('+99:99').
  if (match[4] !== undefined && (Number(match[4]) > 23 || Number(match[5]) > 59
    || (match[6] !== undefined && Number(match[6]) > 59))) return null;
  if (match[7] !== undefined && (Number(match[8]) > 14 || Number(match[9]) > 59)) return null;
  return isValidWaadaDate(day) ? day : null;
};
const flagOn = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', '1', 'on', 'y'].includes(
    foldDigits(value).trim().toLowerCase().replace(/^[.!]+|[.!]+$/g, '')));
const stampedAt = (value) => value === true
  || (typeof value === 'string' && value.trim()
    && !isStarPlaceholder(value));
// A placeholder ('N/A', '-', 'unknown') identifies nobody: it never
// resolves a customer, never dedupes two settlement sources into
// one, and a placeholder mergedInto merges into nobody.
const STAR_PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'notavailable', 'unknown', 'unnamed', 'noname', 'false',
  'undefined', 'nan', 'todo', 'tbd', 'pending', 'xxx',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const starPlaceholderKey = (value) => foldDigits(value).trim().toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '');
// A compound placeholder ('Unknown Father') identifies nobody either.
const isStarPlaceholder = (value) => STAR_PLACEHOLDER_KEYS.has(starPlaceholderKey(value))
  || foldDigits(value).trim().toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .some((token) => token && STAR_PLACEHOLDER_KEYS.has(token));
const inactiveCustomer = (customer) => {
  try {
    const status = String(customer?.status ?? '').trim().toLowerCase()
      .replace(/[\s_\/.-]+/g, '-')
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const mergedInto = customer?.mergedInto;
    return flagOn(customer?.deleted)
      || flagOn(customer?.archived)
      || flagOn(customer?.optOut)
      || flagOn(customer?.isDeleted) || flagOn(customer?.isArchived)
      || stampedAt(customer?.deletedAt) || stampedAt(customer?.archivedAt)
      || ['deleted', 'merged', 'merged-into', 'archived', 'archive', 'opt-out', 'optout'].includes(status)
      || ((typeof mergedInto === 'string' || typeof mergedInto === 'number')
        && !isStarPlaceholder(mergedInto));
  } catch {
    // A record whose own fields throw on read earns no star.
    return true;
  }
};
// '#007', '007' and '7' are the same customer; a placeholder id is
// nobody, so it keys to nothing and dedupes nothing.
const idKey = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (/^-\d/.test(String(value).trim())) return '';
  const compact = foldDigits(value).trim().toLowerCase()
    .replace(/^#+/, '').replace(/^\+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  // A zero id identifies nobody, so it resolves and dedupes nothing.
  if (!compact || /^0+$/.test(compact) || isStarPlaceholder(value)) return '';
  return compact.replace(/^(\p{L}*?)0+(?=\d)/u, '$1');
};

function referenceDateString(referenceDate = new Date()) {
  const folded = typeof referenceDate === 'string' ? datePart(referenceDate) : null;
  if (folded) return folded;
  return getWaadaTodayString(referenceDate instanceof Date ? referenceDate : new Date());
}

function monthIndex(month) {
  const [year, mon] = String(month).split('-').map(Number);
  return year * 12 + (mon - 1);
}

function monthAtIndex(index) {
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

function resolveCustomer(state, customerInput) {
  const customers = (Array.isArray(state?.customers) ? state.customers : [])
    .filter((customer) => customer && typeof customer === 'object' && !Array.isArray(customer));
  const byId = (id) => {
    const key = idKey(id);
    if (!key) return null;
    const matches = customers.filter((customer) => {
      try { return idKey(customer.id) === key; } catch { return false; }
    });
    // A deleted duplicate record never shadows the live customer.
    return matches.find((customer) => !inactiveCustomer(customer)) ?? matches[0] ?? null;
  };
  if (typeof customerInput === 'string' || typeof customerInput === 'number') {
    return byId(customerInput);
  }
  if (!customerInput || typeof customerInput !== 'object' || Array.isArray(customerInput)) return null;
  let number = null;
  let inputId;
  try {
    const rawNumber = customerInput.customerNumber;
    number = plainAmount(typeof rawNumber === 'string'
      ? rawNumber.trim().replace(/^#+/, '') : rawNumber);
    inputId = customerInput.id;
  } catch {
    number = null;
  }
  const byNumber = number !== null && Number.isSafeInteger(number) && number > 0
    ? customers.filter((customer) => {
      try {
        const raw = customer?.customerNumber;
        return plainAmount(typeof raw === 'string'
          ? raw.trim().replace(/^#+/, '') : raw) === number;
      } catch { return false; }
    })
    : [];
  return customers.find((customer) => customer === customerInput)
    ?? byId(inputId)
    ?? byNumber.find((customer) => !inactiveCustomer(customer))
    ?? byNumber[0]
    ?? customerInput;
}
// One bill per canonical month: a deleted/cancelled duplicate never
// shadows the live bill, and a valid duplicate never double-counts.
function billsByCanonicalMonth(customer) {
  const map = new Map();
  let bills = [];
  try {
    bills = Array.isArray(customer?.bills) ? customer.bills : [];
  } catch {
    return map;
  }
  for (const bill of bills) {
    try {
      const month = canonicalMonth(bill?.month);
      if (!month || !bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      const billStatus = String(bill.status ?? '').trim().toLowerCase()
        .replace(/[\s_\/.-]+/g, '-').replace(/^-+|-+$/g, '');
      const dead = flagOn(bill.deleted) || flagOn(bill.cancelled) || flagOn(bill.voided)
        || flagOn(bill.isDeleted) || stampedAt(bill.deletedAt)
        || stampedAt(bill.cancelledAt) || stampedAt(bill.voidedAt)
        || ['deleted', 'cancelled', 'canceled', 'voided', 'void', 'trash', 'trashed']
          .includes(billStatus);
      if (!map.has(month) || (map.get(month).dead && !dead)) {
        map.set(month, { bill: { ...bill, month }, dead });
      }
    } catch {
      continue;
    }
  }
  return new Map([...map.entries()].map(([month, entry]) => [month, entry.bill]));
}

function waiverStampContributions(bill, remainingCents) {
  const stamps = [
    { amount: bill?.depositOffsetAmount, date: bill?.depositOffsetAppliedAt },
    { amount: bill?.concessionAmount, date: bill?.concessionAppliedAt },
    { amount: bill?.referralCreditAmount, date: bill?.referralCreditAppliedAt }
  ];
  const contributions = [];
  let remaining = Math.max(0, remainingCents);
  for (const stamp of stamps) {
    if (remaining <= 0) break;
    const appliedCents = Math.min(Math.max(0, cents(stamp.amount)), remaining);
    if (appliedCents <= 0) continue;
    contributions.push({ amountCents: appliedCents, date: datePart(stamp.date), kind: 'bill-stamp' });
    remaining -= appliedCents;
  }
  return contributions;
}

/**
 * Settlement detail for one bill under an already-computed allocation
 * result. completionDate is the latest recorded date among the settlement
 * contributions the engine actually used; it is null when a paid bill's
 * provenance is incomplete, in which case timely is honestly false.
 */
export function starBillSettlement(customer, bill, allocations) {
  const month = canonicalMonth(bill?.month);
  if (!customer || !bill || !month) {
    return {
      month,
      billPresent: Boolean(bill),
      priced: false,
      status: 'not-set',
      completionDate: null,
      timely: false
    };
  }

  const summary = allocations?.forMonth?.(customer.id, month) ?? null;
  const status = derivedBillStatus(customer, bill, allocations);
  const billAmountCents = plainCents(summary?.billAmountCents);
  const priced = billAmountCents !== null;
  if (!priced || status !== 'paid') {
    return { month, billPresent: true, priced, status, completionDate: null, timely: false };
  }

  const contributions = [];
  let allocatedCents = 0;

  const seenSources = new Set();
  for (const source of Array.isArray(summary.creditSources) ? summary.creditSources : []) {
    const amountCents = plainCents(source?.amountCents);
    if (!amountCents) continue;
    const sourceKey = idKey(source?.paymentId ?? source?.id ?? source?.receiptId);
    if (sourceKey && seenSources.has(sourceKey)) continue;
    if (sourceKey) seenSources.add(sourceKey);
    allocatedCents += amountCents;
    contributions.push({ amountCents, date: datePart(source.paymentDate), kind: 'carry-forward-credit' });
  }

  const payments = [...(Array.isArray(bill.payments) ? bill.payments : [])]
    .filter((payment) => {
      try {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return false;
        const status = String(payment.status ?? '').trim().toLowerCase()
          .replace(/[\s_\/.-]+/g, '-').replace(/^-+|-+$/g, '');
        return !flagOn(payment.voided) && !flagOn(payment.deleted)
          && !flagOn(payment.cancelled) && !flagOn(payment.isVoided)
          && !flagOn(payment.isDeleted)
          && !stampedAt(payment.voidedAt) && !stampedAt(payment.deletedAt)
          && !stampedAt(payment.cancelledAt)
          && !['voided', 'void', 'deleted', 'cancelled', 'canceled',
            'reversed', 'trash', 'trashed', 'refunded', 'refund',
            'returned', 'chargeback'].includes(status);
      } catch {
        return false;
      }
    })
    .sort((a, b) => String(a?.date ?? '').localeCompare(String(b?.date ?? '')) || String(a?.id ?? '').localeCompare(String(b?.id ?? '')));
  const seenPayments = new Set();
  for (const payment of payments) {
    const paymentKey = idKey(payment?.id);
    if (paymentKey && seenPayments.has(paymentKey)) continue;
    if (paymentKey) seenPayments.add(paymentKey);
    const ledger = allocations?.byPaymentId?.get?.(payment.id);
    if (!ledger || ledger.customerId !== customer.id) continue;
    for (const allocation of Array.isArray(ledger.allocations) ? ledger.allocations : []) {
      if (canonicalMonth(allocation?.month) !== month) continue;
      if (allocation.kind !== 'same-month' && allocation.kind !== 'discount') continue;
      const amountCents = plainCents(allocation.amountCents);
      if (!amountCents) continue;
      allocatedCents += amountCents;
      contributions.push({ amountCents, date: datePart(payment.date), kind: allocation.kind });
    }
  }

  const unaccountedCents = Math.max(0, billAmountCents - allocatedCents);
  if (unaccountedCents > 0) contributions.push(...waiverStampContributions(bill, unaccountedCents));

  const accountedCents = contributions.reduce((sum, item) => sum + item.amountCents, 0);
  const completionDate = accountedCents >= billAmountCents
    && contributions.length > 0
    && contributions.every((item) => item.date)
    ? contributions.map((item) => item.date).sort().at(-1)
    : null;

  return {
    month,
    billPresent: true,
    priced: true,
    status,
    completionDate,
    timely: Boolean(completionDate && completionDate <= `${month}-${String(STAR_TIMELY_PAYER_DEADLINE_DAY).padStart(2, '0')}`)
  };
}

// Core allocation keys bills by ASCII month, so a stored Urdu-digit
// month/date must fold before the engine sees it (clone, never mutate).
function normalizedCustomer(customer) {
  if (!customer || typeof customer !== 'object') return customer;
  let bills = [];
  try {
    bills = Array.isArray(customer.bills) ? customer.bills : [];
  } catch {
    bills = [];
  }
  let clone;
  try {
    clone = { ...customer };
  } catch {
    let safeId;
    try { safeId = customer.id; } catch { safeId = undefined; }
    clone = { id: safeId };
  }
  return {
    ...clone,
    bills: bills.map((bill) => {
      try {
        if (!bill || typeof bill !== 'object') return bill;
        let payments = [];
        try {
          payments = Array.isArray(bill.payments) ? bill.payments : [];
        } catch {
          payments = [];
        }
        return { ...bill, month: canonicalMonth(bill.month) ?? bill.month,
          payments: payments.map((payment) => {
            try {
              return payment && typeof payment === 'object'
                ? { ...payment, date: datePart(payment.date) ?? payment.date }
                : payment;
            } catch {
              return payment;
            }
          }) };
      } catch {
        return bill;
      }
    })
  };
}
function normalizedState(state) {
  return { ...state, customers: (Array.isArray(state?.customers) ? state.customers : []).map(normalizedCustomer) };
}

function brokenWaadaCount(customer, allocations, todayStr) {
  let totalOutstandingCents = 0;
  for (const month of billsByCanonicalMonth(customer).keys()) {
    const summary = allocations?.forMonth?.(customer.id, month);
    const balance = plainCents(summary?.balanceDueCents);
    if (plainCents(summary?.billAmountCents) !== null && balance !== null) {
      totalOutstandingCents += balance;
    }
  }
  // SISP-98 swap (SISP-120 reconciliation): the broken count is
  // computeWaadaScore's `broken` — stamped payments paid after their
  // promise date (voided payments skipped) plus the live broken tier —
  // fed with the same total outstanding (the allocation sum over priced
  // bills) this function used to pass to getWaadaTier directly. The
  // engine clamps balanceDueCents at 0 on priced bills and reports null
  // for unpriced ones, so this sum is the canonical outstanding both
  // merged SISP-98 call sites use.
  return computeWaadaScore(customer, totalOutstandingCents / 100, todayStr).broken;
}

/** Count broken Waadas via SISP-98's computeWaadaScore (SISP-34 stamps + live tier). */
export function countBrokenWaadas(state, customerInput, referenceDate = new Date()) {
  const sourceState = state && Array.isArray(state.customers)
    ? state
    : { customers: customerInput && typeof customerInput === 'object' ? [customerInput] : [] };
  const customer = resolveCustomer(sourceState, customerInput);
  if (!customer) return 0;
  const todayStr = referenceDateString(referenceDate);
  return brokenWaadaCount(normalizedCustomer(customer), calculatePaymentAllocations(normalizedState(sourceState)), todayStr);
}

/**
 * Evaluate the SISP-120 star for one customer. `customerInput` may be a
 * customer object or id; `referenceDate` may be a Date or YYYY-MM-DD and
 * is injectable for tests. The input state is never mutated.
 */
export function evaluateStarTimelyPayer(state, customerInput, referenceDate = new Date()) {
  const sourceState = state && Array.isArray(state.customers)
    ? state
    : { customers: customerInput && typeof customerInput === 'object' ? [customerInput] : [] };
  const customer = resolveCustomer(sourceState, customerInput);
  const todayStr = referenceDateString(referenceDate);
  const currentMonth = todayStr.slice(0, 7);
  const empty = {
    starred: false,
    customerId: customer?.id ?? null,
    today: todayStr,
    currentMonth,
    requiredMonths: [],
    months: [],
    brokenWaadaCount: 0,
    completedOutstandingCents: 0,
    completedOutstanding: 0,
    reason: 'customer-not-found'
  };
  if (!customer) return empty;

  const allocations = calculatePaymentAllocations(normalizedState(sourceState));
  const billsByMonth = billsByCanonicalMonth(customer);

  const currentIndex = monthIndex(currentMonth);
  const requiredMonths = [currentIndex - 3, currentIndex - 2, currentIndex - 1].map(monthAtIndex);
  const months = requiredMonths.map((month) => {
    const bill = billsByMonth.get(month) ?? null;
    if (!bill) {
      return { month, billPresent: false, priced: false, status: 'not-set', completionDate: null, timely: false };
    }
    return starBillSettlement(customer, bill, allocations);
  });

  let completedOutstandingCents = 0;
  for (const [month, bill] of billsByMonth.entries()) {
    if (month >= currentMonth) continue;
    const summary = allocations?.forMonth?.(customer.id, month);
    const balance = plainCents(summary?.balanceDueCents);
    if (plainCents(summary?.billAmountCents) !== null && balance !== null) {
      completedOutstandingCents += balance;
    }
  }

  const brokenWaadas = brokenWaadaCount(normalizedCustomer(customer), allocations, todayStr);
  let reason = 'starred';
  if (inactiveCustomer(customer)) reason = 'archived';
  else if (flagOn(customer.isFreeConnection) || flagOn(customer.free)) reason = 'free-connection';
  else if (completedOutstandingCents > 0) reason = 'completed-arrears';
  else if (months.some((item) => !item.billPresent || !item.priced)) reason = 'missing-billed-month';
  else if (months.some((item) => item.status !== 'paid')) reason = 'unpaid-completed-month';
  else if (months.some((item) => !item.timely)) reason = 'late-completion';
  else if (brokenWaadas > 0) reason = 'broken-waada';

  return {
    starred: reason === 'starred',
    customerId: customer.id ?? null,
    today: todayStr,
    currentMonth,
    requiredMonths,
    months,
    brokenWaadaCount: brokenWaadas,
    completedOutstandingCents,
    completedOutstanding: completedOutstandingCents / 100,
    reason
  };
}

export function isStarTimelyPayer(state, customerInput, referenceDate = new Date()) {
  return evaluateStarTimelyPayer(state, customerInput, referenceDate).starred;
}

/** The fixed receipt thank-you line in the active app language. */
export function starReceiptThankYouNote(lang = null) {
  return t('star_receipt_thanks', lang);
}
