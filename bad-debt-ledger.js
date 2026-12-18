/**
 * bad-debt-ledger.js — SISP-64: Churned Customer Bad-Debt Write-Off &
 * Reconnection Guard ("ناقابلِ وصول بقایا معافی اور بحالی گارڈ").
 *
 * A customer who leaves for good (archived) often leaves an unpaid
 * balance behind. Until now that balance stayed in the collectible
 * arrears pool forever, inflating collection targets, the collection
 * forecaster and defaulter follow-ups with money nobody will ever pay.
 * The 1-click "Write Off as Uncollectible Bad Debt" on an ARCHIVED
 * customer's profile moves the whole unpaid balance into this register:
 *
 *  - Each affected bill is stamped with audited fields
 *    (badDebtWriteOffAmount + badDebtWriteOffReason + badDebtWriteOffAt
 *    plus an amountHistory entry), mirroring the SISP-50 deposit-offset
 *    shape. core.js calculatePaymentAllocations subtracts the stamp
 *    before advance credit and receipts apply, so the engine balance —
 *    and with it the forecaster target, defaulter lists and the Khata
 *    Doctor — stops counting the written-off money. The customer's
 *    receipts are NEVER touched: a write-off waives a due, it does not
 *    pretend a payment happened.
 *  - One register entry per write-off lives here (localStorage key
 *    sisp_bad_debts_v1): { badDebtId, customerId, customerNumber,
 *    amount, bills: [{ month, amount }], writeOffDate, writeOffReason,
 *    status, restoredAt }. Its amount is exactly the sum of its bill
 *    shares, which is exactly what was stamped — the record always
 *    reconciles with the ledger.
 *  - Reconnection guard: un-archiving the customer finds the still
 *    active entry and offers the one-shot restore, which removes the
 *    stamps by exactly the recorded shares and flips the entry to
 *    status 'restored' (audit kept). A restored entry can never be
 *    restored again, and a customer with an active write-off can never
 *    be written off twice.
 *
 * Backup: entries travel in the JSON backup `settings.badDebts`
 * section (see core.js), under the same safe-merge rule as suspense
 * payments and referral credits: adopted only when this device has
 * none stored yet.
 *
 * This module imports nothing: customers, entries and storage are
 * passed in by callers, so the pure helpers stay testable without the
 * app and core.js can import the sanitizer without a module cycle.
 */

export const BAD_DEBTS_KEY = 'sisp_bad_debts_v1';

/** Reason stamped when the operator leaves the reason field blank. */
export const DEFAULT_BAD_DEBT_REASON = 'Uncollectible — customer churned';

const ID_RE = /^BD-(\d+)$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = new Set(['written-off', 'restored']);


function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(value.normalize('NFKC')).trim();
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text);
  const plain = /^-?\d+(\.\d+)?$/.test(text);
  if (!grouped && !plain) return null;
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 && (negative || n >= 0) ? n : null;
}

const cents = (value) => Math.round((plainNumber(value, { negative: true }) ?? 0) * 100);
const rupees = (centsValue) => centsValue / 100;

function cleanText(value, max = 200) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return typeof value === 'string' ? stripBidi(value.normalize('NFKC')).trim().slice(0, max) : '';
}
function cleanId(value) { return cleanText(value, 128); }
function cleanMonth(value) {
  const text = foldDigits(cleanText(value, 16));
  return MONTH_RE.test(text) ? text : '';
}
function cleanCustomerNumber(value) {
  const n = plainNumber(value);
  return n !== null && Number.isSafeInteger(n) && n > 0 ? n : null;
}

function cleanAmount(value) {
  const n = plainNumber(value);
  if (n === null || n <= 0) return 0;
  return rupees(cents(n));
}

function cleanDate(value) {
  const text = foldDigits(cleanText(value, 16));
  if (!DATE_RE.test(text)) return '';
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text ? text : '';
}
function isValidDateString(value) { return cleanDate(value) !== ''; }

/** Next entry id: one above the highest BD-N already stored (starts at 101). */
export function nextBadDebtId(entries) {
  let max = 100;
  for (const entry of Array.isArray(entries) ? entries : []) {
    const match = ID_RE.exec(cleanText(entry?.badDebtId, 32).toUpperCase());
    if (match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) <= 1e9) {
      max = Math.max(max, Number(match[1]));
    }
  }
  return `BD-${max + 1}`;
}

function sanitizeBillShares(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seenMonths = new Set();
  for (const row of value) {
    if (!row || typeof row !== 'object') continue;
    const month = cleanMonth(row.month);
    if (!month) continue;
    if (seenMonths.has(month)) continue;
    const amount = cleanAmount(row.amount);
    if (!(amount > 0)) continue;
    seenMonths.add(month);
    out.push({ month, amount });
  }
  return out.sort((a, b) => a.month.localeCompare(b.month));
}

/**
 * Drops malformed rows; keeps clean entries in stored order. The entry
 * amount is recomputed from its bill shares whenever shares exist, so
 * a stored total can never drift from its parts. At most ONE active
 * ('written-off') entry per customer survives — the first one wins,
 * exactly like the one-shot guard the write-off itself enforces.
 */
export function sanitizeBadDebts(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seenIds = new Set();
  const activeCustomers = new Set();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const badDebtId = cleanText(entry.badDebtId, 32).toUpperCase();
    if (!ID_RE.test(badDebtId) || seenIds.has(badDebtId)) continue;
    const customerId = cleanId(entry.customerId);
    if (!customerId) continue;
    const bills = sanitizeBillShares(entry.bills);
    const amount = bills.length
      ? rupees(bills.reduce((sum, row) => sum + cents(row.amount), 0))
      : cleanAmount(entry.amount);
    if (!(amount > 0)) continue;
    const rawStatus = cleanText(entry.status, 32).toLowerCase();
    const status = STATUSES.has(rawStatus) ? rawStatus : 'written-off';
    if (status === 'written-off') {
      if (activeCustomers.has(customerId)) continue;
      activeCustomers.add(customerId);
    }
    seenIds.add(badDebtId);
    out.push({
      badDebtId,
      customerId,
      customerNumber: cleanCustomerNumber(entry.customerNumber),
      amount,
      bills,
      writeOffDate: cleanDate(entry.writeOffDate),
      writeOffReason: cleanText(entry.writeOffReason),
      status,
      restoredAt: status === 'restored' ? cleanDate(entry.restoredAt) : ''
    });
  }
  return out;
}

export function loadBadDebts(storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(BAD_DEBTS_KEY);
    if (!raw) return [];
    return sanitizeBadDebts(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveBadDebts(entries, storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return;
  store.setItem(BAD_DEBTS_KEY, JSON.stringify(sanitizeBadDebts(entries)));
}

// ---------------------------------------------------------------- lookups
/** The still-active (unrestored) write-off for one customer, or null. */
export function activeBadDebtFor(entries, customerId) {
  const clean = cleanId(customerId);
  if (!clean) return null;
  return sanitizeBadDebts(entries)
    .find((entry) => entry.customerId === clean && entry.status === 'written-off') ?? null;
}

/** Every register entry for one customer (active + restored history). */
export function badDebtEntriesForCustomer(entries, customerId) {
  const clean = cleanId(customerId);
  if (!clean) return [];
  return sanitizeBadDebts(entries).filter((entry) => entry.customerId === clean);
}

/** Register totals for the Owner Khata: money still written off vs
 * money that came back through a reconnection restore. */
export function badDebtSummary(entries) {
  let activeCents = 0;
  let activeCount = 0;
  let restoredCents = 0;
  let restoredCount = 0;
  for (const entry of sanitizeBadDebts(entries)) {
    if (entry.status === 'written-off') {
      activeCents += cents(entry.amount);
      activeCount++;
    } else {
      restoredCents += cents(entry.amount);
      restoredCount++;
    }
  }
  return {
    activeTotal: rupees(activeCents),
    activeCount,
    restoredTotal: rupees(restoredCents),
    restoredCount
  };
}

// ---------------------------------------------------------------- write-off
/**
 * Eligibility for the 1-click write-off. Pure: the money itself is
 * decided by the caller's engine snapshot (unpaidArrears), exactly
 * like the SISP-50 deposit quote — this only judges the record.
 */
export function badDebtWriteOffQuote(customer, entries, unpaidArrears = 0) {
  const arrears = cleanAmount(unpaidArrears);
  const active = customer ? activeBadDebtFor(entries, customer.id) : null;
  const reason = !customer || typeof customer !== 'object' ? 'no-customer'
    : customer.archived !== true ? 'not-archived'
      : active ? 'already-written-off'
        : !(arrears > 0) ? 'no-balance'
          : null;
  return {
    eligible: reason === null,
    reason,
    activeEntry: active,
    amount: reason === null ? arrears : 0
  };
}

/**
 * Write off an archived customer's whole unpaid balance. billBalances
 * = [{ month, balanceDue }] from the caller's FRESH allocation-engine
 * snapshot (the same snapshot the profile renders); the total is
 * distributed oldest month first and each bill's share is clamped to
 * that bill's balance, so the recorded write-off is exactly what was
 * stamped even if the snapshot was stale. Pure: returns the next
 * register + the next customer; inputs are never mutated. Throws on
 * an ineligible customer so the UI can never record a meaningless or
 * duplicate write-off.
 */
export function writeOffBadDebt(entries, customer, billBalances, { date: rawDate, reason = '' } = {}) {
  const date = cleanDate(rawDate);
  if (!date) throw new Error('Enter a valid write-off date.');
  // One share per month: a duplicated snapshot row for the same
  // month must never stamp the same bill twice.
  const byMonth = new Map();
  for (const row of Array.isArray(billBalances) ? billBalances : []) {
    if (!row || typeof row !== 'object') continue;
    const month = cleanMonth(row.month);
    const balanceDue = cleanAmount(row.balanceDue);
    if (!month || !(balanceDue > 0)) continue;
    if (!byMonth.has(month) || balanceDue > byMonth.get(month).balanceDue) {
      byMonth.set(month, { month, balanceDue });
    }
  }
  const ordered = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  const totalCents = ordered.reduce((sum, row) => sum + cents(row.balanceDue), 0);
  const quote = badDebtWriteOffQuote(customer, entries, rupees(totalCents));
  if (!quote.eligible) {
    throw new Error(quote.reason === 'already-written-off'
      ? 'This customer already has an active bad-debt write-off.'
      : quote.reason === 'not-archived'
        ? 'Only an archived (churned) customer can be written off as bad debt.'
        : quote.reason === 'no-balance'
          ? 'This customer has no unpaid balance to write off.'
          : 'Customer not found.');
  }
  const cleanReason = cleanText(reason) || DEFAULT_BAD_DEBT_REASON;
  const badDebtId = nextBadDebtId(entries);
  let remainingC = totalCents;
  const shares = [];
  const bills = (Array.isArray(customer.bills) ? customer.bills : []).map((bill) => ({ ...bill }));
  for (const row of ordered) {
    if (remainingC <= 0) break;
    const index = bills.findIndex((bill) => bill && cleanMonth(bill.month) === row.month);
    if (index < 0) continue;
    const shareC = Math.min(remainingC, cents(row.balanceDue));
    if (shareC <= 0) continue;
    const share = rupees(shareC);
    const bill = bills[index];
    const previousWriteOff = cleanAmount(bill.badDebtWriteOffAmount);
    const newWriteOff = rupees(cents(previousWriteOff) + shareC);
    bills[index] = {
      ...bill,
      badDebtWriteOffAmount: newWriteOff,
      badDebtWriteOffReason: cleanReason,
      badDebtWriteOffAt: date,
      amountHistory: [
        ...(Array.isArray(bill.amountHistory) ? bill.amountHistory : []),
        {
          changedAt: `${date}T00:00`,
          type: 'bad_debt_write_off',
          badDebtId,
          previousBadDebtWriteOff: previousWriteOff,
          badDebtWriteOff: newWriteOff,
          note: cleanReason
        }
      ]
    };
    shares.push({ month: row.month, amount: share });
    remainingC -= shareC;
  }
  const appliedCents = totalCents - remainingC;
  if (appliedCents <= 0) throw new Error('This customer has no unpaid balance to write off.');
  const entry = {
    badDebtId,
    customerId: cleanId(customer.id),
    customerNumber: cleanCustomerNumber(customer.customerNumber),
    amount: rupees(appliedCents),
    bills: shares,
    writeOffDate: date,
    writeOffReason: cleanReason,
    status: 'written-off',
    restoredAt: ''
  };
  return {
    entries: sanitizeBadDebts([...(Array.isArray(entries) ? entries : []), entry]),
    customer: { ...customer, bills },
    entry
  };
}

// ---------------------------------------------------------------- restore
/**
 * The reconnection guard's restore: remove one customer's active
 * write-off stamps by exactly the recorded shares (each clamped to
 * what is actually stamped, so a tampered bill can never resurrect
 * more than was waived) and flip the entry to 'restored' with the
 * restore date. Pure. One-shot by construction: with no active entry
 * it throws, so a balance can never be restored twice.
 */
export function restoreBadDebt(entries, customer, { date: rawDate } = {}) {
  const date = cleanDate(rawDate);
  if (!date) throw new Error('Enter a valid restore date.');
  if (!customer || typeof customer !== 'object') throw new Error('Customer not found.');
  const active = activeBadDebtFor(entries, customer.id);
  if (!active) throw new Error('This customer has no active bad-debt write-off to restore.');
  const shareByMonth = new Map();
  for (const row of active.bills) {
    shareByMonth.set(row.month, (shareByMonth.get(row.month) ?? 0) + cents(row.amount));
  }
  let restoredCents = 0;
  const bills = (Array.isArray(customer.bills) ? customer.bills : []).map((bill) => {
    const month = bill ? cleanMonth(bill.month) : '';
    if (!bill || !month || !shareByMonth.has(month)) return bill;
    const stampedC = cents(cleanAmount(bill.badDebtWriteOffAmount));
    // The recorded share is consumed once, even if the customer
    // carries duplicate bill rows for the same month.
    const restoreC = Math.min(shareByMonth.get(month), stampedC);
    shareByMonth.set(month, shareByMonth.get(month) - restoreC);
    if (restoreC <= 0) return bill;
    restoredCents += restoreC;
    const remaining = rupees(stampedC - restoreC);
    return {
      ...bill,
      badDebtWriteOffAmount: remaining,
      amountHistory: [
        ...(Array.isArray(bill.amountHistory) ? bill.amountHistory : []),
        {
          changedAt: `${date}T00:00`,
          type: 'bad_debt_restored',
          badDebtId: active.badDebtId,
          previousBadDebtWriteOff: rupees(stampedC),
          badDebtWriteOff: remaining,
          note: active.writeOffReason
        }
      ]
    };
  });
  const nextEntries = sanitizeBadDebts((Array.isArray(entries) ? entries : []).map((entry) =>
    entry.badDebtId === active.badDebtId ? { ...entry, status: 'restored', restoredAt: date } : entry));
  return {
    entries: nextEntries,
    customer: { ...customer, bills },
    entry: nextEntries.find((entry) => entry.badDebtId === active.badDebtId) ?? null,
    restoredAmount: rupees(restoredCents)
  };
}
