/**
 * advance-dashboard.js — Owner feature (2026-10-29): Dashboard
 * "Advance Held" KPI card + advance holders dialog data.
 *
 * The owner asked for the advance money to show on the Home dashboard:
 * how much advance is being held right now, and how much advance was
 * collected this month. This module is a PURE builder: it reads the
 * ledger and returns the figures. It writes nothing, mutates nothing,
 * adds no storage keys, and changes NO money logic — recording and
 * consumption stay exactly where PR #488 put them (advance-payment.js
 * + the core allocation engine).
 *
 * Definitions (pinned by tests/advance-dashboard.test.js):
 *   1. heldTotalCents — the advance money held RIGHT NOW: the sum,
 *      across ALL customers, of advanceBalanceCents (the allocation
 *      engine's unapplied credit per customer). Consumed credit is
 *      excluded by construction: once a generated bill applies the
 *      credit, it is no longer "unapplied". Voided payments are
 *      excluded by the engine itself — calculatePaymentAllocations
 *      filters `voided !== true` before allocating, so a voided
 *      advance contributes no credit (verified in core.js and pinned
 *      in the tests below the builder).
 *   2. collectedThisMonthCents — the advance money RECEIVED in the
 *      given month: the sum of the amounts of payments tagged
 *      kind: 'advance' (isAdvancePayment) whose own `date` falls in
 *      that month, voided payments excluded. This counts receipts,
 *      whether or not a later bill has since consumed them — it is
 *      the month's advance intake, distinct from the held figure.
 *   3. holders — every customer whose held balance is above zero,
 *      sorted by amount descending (ties: customerNumber ascending,
 *      then name), carrying name + mohalla for the dialog rows. Each
 *      holder also carries `targets`: the month targets still holding
 *      money, per payment ledger (a ledger's unapplied remainder is
 *      attributable to its own payment, so the split is exact) —
 *      [{ month, amountCents }] ascending by month, empty when all of
 *      the holder's credit is untargeted.
 *
 * Tests use synthetic data only.
 */

import { calculatePaymentAllocations, isAdvancePayment } from './core.js';
import { advanceBalanceCents } from './advance-payment.js';
import { isVoidedPayment } from './payment-void-audit.js';

const PLACEHOLDERS = new Set(['n/a', 'na', '-', '--', '---', 'unknown', 'null', 'none', 'not set', '.']);

function safeGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}
function foldDigits(value) {
  return String(value).replace(/[۰-۹٠-٩]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}
function text(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return PLACEHOLDERS.has(trimmed.toLowerCase()) ? '' : trimmed;
}
function isVoidedMark(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', 'voided'].includes(value.trim().toLowerCase());
}
function strictCents(amount) {
  if (typeof amount === 'number') {
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
  }
  if (typeof amount !== 'string') return 0;
  const cleaned = foldDigits(amount).trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return 0;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 ? cents : 0;
}
function validMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(value).trim();
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(folded) ? folded : '';
}
function validDateMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match) return '';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? folded.slice(0, 7) : '';
}
function customerNumberValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return Number.MAX_SAFE_INTEGER;
  const match = /\d+/.exec(foldDigits(value));
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}
function canonicalId(value) {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function plainCopy(object) {
  const copy = {};
  let descriptors = {};
  try { descriptors = Object.getOwnPropertyDescriptors(object); } catch { return copy; }
  for (const [key, descriptor] of Object.entries(descriptors)) {
    if ('value' in descriptor) copy[key] = descriptor.value;
  }
  return copy;
}
function sanitizedCustomer(customer) {
  const copy = plainCopy(customer);
  const bills = safeGet(customer, 'bills');
  copy.bills = (Array.isArray(bills) ? bills : [])
    .filter((bill) => bill && typeof bill === 'object' && !Array.isArray(bill))
    .map((bill) => {
      const billCopy = plainCopy(bill);
      const payments = safeGet(bill, 'payments');
      billCopy.payments = (Array.isArray(payments) ? payments : [])
        .filter((payment) => payment && typeof payment === 'object' && !Array.isArray(payment))
        .map((payment) => plainCopy(payment));
      return billCopy;
    });
  return copy;
}

/**
 * Build the dashboard advance figures.
 *
 * @param {object} state - the app ledger state ({ customers: [...] }).
 * @param {string} currentMonth - 'YYYY-MM' month for the collected
 *   figure; anything else yields a collected figure of 0 (never guessed).
 * @returns {{heldTotalCents: number, collectedThisMonthCents: number,
 *   holders: Array<{customerId, customerNumber, customerName, mohalla,
 *   amountCents, targets?: Array<{month, amountCents}>}>}}
 */
export function buildAdvanceDashboard(state, currentMonth) {
  const rawCustomers = safeGet(state, 'customers');
  const seenCustomers = new Set();
  const customers = (Array.isArray(rawCustomers) ? rawCustomers : [])
    .filter((customer) => {
      if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
      const id = canonicalId(safeGet(customer, 'id'));
      if (!id) return true;
      if (seenCustomers.has(id)) return false;
      seenCustomers.add(id);
      return true;
    })
    .map((customer) => sanitizedCustomer(customer));
  const month = validMonth(currentMonth);
  // One allocation pass for the whole ledger, shared by every
  // per-customer balance lookup. The engine iterates state.customers
  // directly, so it receives the normalized list.
  let allocations;
  try {
    allocations = calculatePaymentAllocations({ customers });
  } catch {
    allocations = { byPaymentId: new Map() };
  }

  // Month targets still holding money, per customer: a payment
  // ledger's unapplied remainder belongs to that payment alone, so
  // grouping the remainders by their (sanitized) target is exact.
  const targetsByCustomer = new Map();
  const ledgers = allocations?.byPaymentId instanceof Map ? allocations.byPaymentId.values() : [];
  for (const ledger of ledgers) {
    const cents = safeGet(ledger, 'unappliedCreditCents');
    const targetMonth = validMonth(safeGet(ledger, 'targetMonth'));
    if (!Number.isSafeInteger(cents) || cents <= 0 || !targetMonth) continue;
    const customerId = safeGet(ledger, 'customerId');
    const byMonth = targetsByCustomer.get(customerId) ?? new Map();
    byMonth.set(targetMonth, (byMonth.get(targetMonth) ?? 0) + cents);
    targetsByCustomer.set(customerId, byMonth);
  }

  const holders = [];
  let heldTotalCents = 0;
  for (const customer of customers) {
    const customerId = safeGet(customer, 'id');
    let amountCents = 0;
    try {
      amountCents = advanceBalanceCents(state, customerId, allocations);
    } catch { amountCents = 0; }
    if (!Number.isSafeInteger(amountCents) || !(amountCents > 0)) continue;
    heldTotalCents += amountCents;
    const targets = [...(targetsByCustomer.get(customerId)?.entries() ?? [])]
      .map(([targetMonth, targetAmountCents]) => ({ month: targetMonth, amountCents: targetAmountCents }))
      .sort((a, b) => a.month.localeCompare(b.month));
    holders.push({
      customerId: customerId ?? '',
      customerNumber: safeGet(customer, 'customerNumber') ?? null,
      customerName: text(safeGet(customer, 'name')),
      mohalla: text(safeGet(customer, 'mohalla')),
      amountCents,
      // Present only when the holder actually has targeted money —
      // an untargeted holder's row is byte-identical to before.
      ...(targets.length > 0 ? { targets } : {})
    });
  }
  holders.sort((a, b) => b.amountCents - a.amountCents
    || customerNumberValue(a.customerNumber) - customerNumberValue(b.customerNumber)
    || a.customerName.localeCompare(b.customerName));

  let collectedThisMonthCents = 0;
  if (month) {
    const seenPayments = new Set();
    for (const customer of customers) {
      const bills = safeGet(customer, 'bills');
      for (const bill of (Array.isArray(bills) ? bills : [])) {
        if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
        const payments = safeGet(bill, 'payments');
        for (const payment of (Array.isArray(payments) ? payments : [])) {
          if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
          let advance = false;
          try { advance = isAdvancePayment(payment); } catch { advance = false; }
          if (!advance) continue;
          let voided = isVoidedMark(safeGet(payment, 'voided'));
          if (!voided) {
            try { voided = isVoidedPayment(payment); } catch { voided = false; }
          }
          if (voided) continue;
          if (validDateMonth(safeGet(payment, 'date')) !== month) continue;
          const paymentId = canonicalId(safeGet(payment, 'id'));
          if (paymentId) {
            if (seenPayments.has(paymentId)) continue;
            seenPayments.add(paymentId);
          }
          collectedThisMonthCents += strictCents(safeGet(payment, 'amount'));
        }
      }
    }
  }

  return { heldTotalCents, collectedThisMonthCents, holders };
}
