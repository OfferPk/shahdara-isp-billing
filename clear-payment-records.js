/* Clear All Record — pure payment wipe (Mohalla Seed item, Option A).
 *
 * Scope (owner decision, Option A): wipe payments + payment-derived
 * records ONLY. Bills become unpaid again; everything else stays.
 *
 * What is wiped:
 *   - Every `customer.bills[].payments` entry, all customers, all
 *     months. Advance/prepay payments live inside bills too (kind
 *     ADVANCE_PAYMENT_KIND) and go with them. There is no bare
 *     `shahdara_advance` key in this codebase — the separate advance
 *     stores are the allocations + expiry lists below.
 *   - `manualBaqaya` settlement lines ride the payment itself
 *     (core.js: a payment carries `manualBaqayaSettlements`), so
 *     they disappear with the payment. The manualBaqaya DUES stay
 *     outstanding — they are dues, not payments.
 *   - The satellite array stores in CLEAR_PAYMENT_RECORD_STORES
 *     (queued / orphan / in-flight payments, receipt artefacts of
 *     wiped payments, advance allocations + expiry, wallet-inbox
 *     items). Each is cleared to an empty array.
 *
 * What is NEVER touched:
 *   - Customers, bills, Waada/promises, complaints/tickets,
 *     settings (including the `defaultCustomersImport` marker),
 *     coverage estimates, inventory, expenses, monthly closings,
 *     collector settlements + daily cash handovers, receipt books /
 *     series + numbering, bill reissues — and ALL audit trails.
 *   - Void payments: the void audit trail lives in
 *     `sisp_voided_payments_v1` (VOIDED_PAYMENTS_KEY) and in the
 *     audit log — neither is in the wipe list, so the trail
 *     survives. The voided STUBS inside bill.payments arrays ARE
 *     wiped with the bill's array (they are payment records), but
 *     the counter never counts them: a voided payment is history,
 *     not live money (payment-void-audit.js: voided payments are
 *     NEVER live money, and all money derivations skip them). So
 *     the preview's payments / customers / total / bills-becoming-
 *     unpaid are all live (non-voided) only — a bill whose only
 *     payment is a voided stub is already unpaid, never "becoming"
 *     unpaid.
 *   - `localStorage.clear()` is never used: this is an in-app state
 *     transformation, persisted through the normal save path.
 *
 * Shape rules (mirrors customer-history-purge.js): a store whose
 * value is not an array is left exactly as it was — the wipe never
 * guesses. `billsBecomingUnpaid` counts bills with at least one
 * LIVE payment AND a positive due (an unpriced bill has no due to
 * become unpaid). `totalCents` is the NET sum of LIVE payments
 * only (reversal payments are negative and reduce the total
 * honestly).
 *
 * This module is pure and import-free by design: no DOM, no
 * storage, no clock, no mutation of its inputs. The storage
 * wrappers at the bottom do the localStorage IO for the dialog
 * glue in app.js.
 */

export const CLEAR_PAYMENT_RECORD_STORES = Object.freeze([
  // Queued / orphan / in-flight payments.
  'shahdara_offline_payment_queue',
  'shahdara_orphan_payments_v1',
  'shahdara_payment_claims_v1',
  'shahdara_payment_clearance_v1',
  'shahdara_part_payment_allocations_v1',
  'shahdara_part_payment_receipt_notes_v1',
  // Receipt artefacts of wiped payments (books/series/numbering kept).
  'shahdara_receipts_shared_v1',
  'shahdara_receipt_reprints_v1',
  'shahdara_split_receipts_v1',
  'shahdara_document_receipts_v1',
  'shahdara_receipt_gap_explanations_v1',
  // Advance / prepay derived from payments (no bare shahdara_advance key).
  'shahdara_advance_allocations_v1',
  'shahdara_advance_expiry_v1',
  // Wallet inbox items (inbox settings live under their own key: kept).
  'easypaisaInbox.items'
]);

// Urdu/Arabic/fullwidth digits fold to ASCII before any money parse:
// a hand-typed '۱۵۰۰' or '1,500' must count, never poison the total
// with NaN. Booleans/objects/Infinity are not money (true is not Rs.1).
// The same cleaning accepts the spellings hand-typed ledgers and
// spreadsheet imports actually carry — 'Rs. 1,500', 'PKR 500',
// space/NBSP/fullwidth-comma/Arabic-separator grouping, '1,500/-',
// reversal spellings '(500)' / '500-', and invisible marks (tatweel,
// zero-width, ALM, BOM) inside the digits — while a hex string like
// '0x10' is never money. Cents round on the decimal text itself, so
// '1.005' is 101 cents, never 100 from binary float error.
const MARKS = /[\u0640\u061C\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const stripMarks = text => text.replace(MARKS, '');
// A damaged record with a throwing getter must never crash the
// preview or the wipe; the unreadable field simply reads as absent.
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
function safeSpread(obj) {
  const out = {};
  let keys = [];
  try { keys = Object.keys(obj); } catch { return out; }
  for (const key of keys) {
    try { out[key] = obj[key]; } catch { /* unreadable field dropped */ }
  }
  return out;
}
function foldDigits(text) {
  return text.replace(/[۰-۹٠-٩０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}
const DECIMAL_TEXT = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
function cleanMoneyText(value) {
  if (typeof value !== 'string') return null;
  let text = stripMarks(foldDigits(value)).trim();
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1).trim(); }
  text = text.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr)$/i, '');
  text = text.replace(/\/-$/, '').trim();
  if (text.endsWith('-')) { negative = true; text = text.slice(0, -1).trim(); }
  text = text.replace(/\u066B/g, '.').replace(/[,\uFF0C\u066C\s]/g, '');
  if (!DECIMAL_TEXT.test(text)) return null;
  if (negative && !text.startsWith('-')) text = '-' + text.replace(/^\+/, '');
  return text;
}
function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const cleaned = cleanMoneyText(value);
  return cleaned === null ? 0 : Number(cleaned);
}
function decimalCents(text) {
  const negative = text.startsWith('-');
  const [intPart, fracPart = ''] = text.replace(/^[+-]/, '').split('.');
  let cents = Number(intPart || '0') * 100 + Number((fracPart + '00').slice(0, 2));
  if (Number(fracPart[2] || '0') >= 5) cents += 1;
  return negative ? -cents : cents;
}
function moneyCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    const text = String(value);
    return DECIMAL_TEXT.test(text) ? decimalCents(text) : Math.round(value * 100);
  }
  const cleaned = cleanMoneyText(value);
  return cleaned === null ? 0 : decimalCents(cleaned);
}

// Voided in every spelling storage may carry ('true'/1/'yes'/'void',
// trailing punctuation, spreadsheet '01', invisible marks inside the
// word), but a written 'false'/'no' is live money, never voided.
function isVoidedPayment(payment) {
  const v = safeGet(payment, 'voided');
  if (v === true || v === 1) return true;
  if (typeof v !== 'string') return false;
  const cleaned = stripMarks(v).trim().toLowerCase().replace(/[.!]+$/, '');
  return ['true', 'yes', 'y', '1', '01', '1.0', 'voided', 'void'].includes(cleaned);
}
const PLACEHOLDER_IDS = new Set(['', 'n/a', 'na', '-', '--', 'null', 'undefined', 'none', 'unknown']);
function canonicalCustomerKey(customer, index) {
  const raw = safeGet(customer, 'id');
  // Invisible marks inside an id never split one customer into two.
  const id = (typeof raw === 'string' || typeof raw === 'number') ? stripMarks(String(raw)).trim() : '';
  const probe = id.toLowerCase().replace(/^[([]+|[)\]]+$/g, '').replace(/[.!]+$/, '').trim();
  // Missing/placeholder ids (any punctuation spelling) never collapse
  // distinct customers into one.
  return PLACEHOLDER_IDS.has(probe) ? `\u0000row-${index}` : id;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function billsOf(customer) {
  if (!isObject(customer)) return [];
  const bills = safeGet(customer, 'bills');
  return Array.isArray(bills) ? bills : [];
}

function paymentsOf(bill) {
  if (!isObject(bill)) return [];
  const payments = safeGet(bill, 'payments');
  return Array.isArray(payments) ? payments : [];
}

// Live payments only: a voided stub (voided: true) is history, not
// live money — the counter never counts it (see the header). The
// wiper still removes the stub with the bill's array.
function livePaymentsOf(bill) {
  return paymentsOf(bill).filter((payment) => isObject(payment) && !isVoidedPayment(payment));
}

/**
 * Count what a wipe would remove, from the live state + the parsed
 * satellite stores. Pure: nothing is changed.
 * @returns {{ payments: number, customers: number, totalCents: number,
 *   billsBecomingUnpaid: number, satelliteCounts: Object }}
 */
export function countPaymentRecords(state, stores = {}) {
  const source = isObject(stores) ? stores : {};
  let payments = 0;
  let totalCents = 0;
  let billsBecomingUnpaid = 0;
  const customersWithPayments = new Set();
  const rawList = safeGet(state, 'customers');
  const list = Array.isArray(rawList) ? rawList : [];
  list.forEach((customer, customerIndex) => {
    for (const bill of billsOf(customer)) {
      const entries = livePaymentsOf(bill);
      if (!entries.length) continue;
      payments += entries.length;
      customersWithPayments.add(canonicalCustomerKey(customer, customerIndex));
      for (const payment of entries) totalCents += moneyCents(safeGet(payment, 'amount'));
      if (parseMoney(safeGet(bill, 'dueAmount')) > 0) billsBecomingUnpaid += 1;
    }
  });
  const satelliteCounts = {};
  for (const key of CLEAR_PAYMENT_RECORD_STORES) {
    // Only own keys are stores; an inherited key is not counted here
    // and not wiped below — the preview never promises more than the
    // wipe delivers. Holes/null/undefined entries are not records.
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    const value = safeGet(source, key);
    satelliteCounts[key] = Array.isArray(value)
      ? value.filter(entry => entry !== null && entry !== undefined).length : 0;
  }
  return {
    payments,
    customers: customersWithPayments.size,
    totalCents,
    billsBecomingUnpaid,
    satelliteCounts
  };
}

/**
 * Wipe payments + payment-derived records. Returns the next state
 * (bills present but with empty payments; everything else
 * byte-identical), the next satellite stores (array stores cleared
 * to []; absent keys stay absent; non-array values pass through
 * untouched), and the `result` counts measured on the BEFORE state
 * so the dialog can report exactly what was removed. Pure: inputs
 * are never mutated.
 */
export function clearPaymentRecords(state, stores = {}) {
  const source = isObject(stores) ? stores : {};
  const result = countPaymentRecords(state, source);
  const nextStores = safeSpread(source);
  for (const key of CLEAR_PAYMENT_RECORD_STORES) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    if (Array.isArray(safeGet(source, key))) nextStores[key] = [];
  }
  const rawCustomers = safeGet(state, 'customers');
  if (!state || typeof state !== 'object' || !Array.isArray(rawCustomers)) {
    return { nextState: state, nextStores, result };
  }
  const nextState = {
    ...safeSpread(state),
    customers: rawCustomers.map(customer => {
      // A damaged non-object row passes through exactly; spreading a
      // string would shred it into indexed characters. A customer
      // whose bills field is damaged or absent keeps it exactly —
      // the wipe never invents or destroys a bills field.
      if (!isObject(customer)) return customer;
      const bills = safeGet(customer, 'bills');
      if (!Array.isArray(bills)) return customer;
      return {
        ...safeSpread(customer),
        bills: bills.map(bill => (
          isObject(bill) && paymentsOf(bill).length ? { ...safeSpread(bill), payments: [] } : bill
        ))
      };
    })
  };
  return { nextState, nextStores, result };
}

function readStore(storage, key) {
  try {
    const getItem = safeGet(storage, 'getItem');
    if (typeof getItem !== 'function') return { present: false, value: undefined };
    const raw = getItem.call(storage, key);
    if (raw === null || raw === undefined) return { present: false, value: undefined };
    // A wrapper that already parsed the value hands it over as-is; a
    // BOM left by a backup restore never makes a store unreadable.
    if (typeof raw !== 'string') return { present: true, value: raw };
    return { present: true, value: JSON.parse(raw.replace(/^\uFEFF/, '')) };
  } catch {
    return { present: false, value: undefined };
  }
}

function writeStore(storage, key, value) {
  try {
    const setItem = safeGet(storage, 'setItem');
    if (typeof setItem !== 'function') return false;
    setItem.call(storage, key, JSON.stringify(value));
    return true;
  } catch { return false; /* a failed write leaves the previous value in place */ }
}

/**
 * Storage wrapper for the dialog glue: read the registry stores
 * from a storage-like object ({ getItem, setItem }). Never throws —
 * unreadable storage simply reads as absent.
 */
export function readPaymentRecordStores(storage) {
  const parsed = {};
  if (!storage || typeof safeGet(storage, 'getItem') !== 'function') return parsed;
  for (const key of CLEAR_PAYMENT_RECORD_STORES) {
    const { present, value } = readStore(storage, key);
    if (present) parsed[key] = value;
  }
  return parsed;
}

/**
 * Storage wrapper for the dialog glue: write back only the stores
 * the wipe actually emptied (non-empty arrays become []). Never
 * throws — a failed write leaves the previous value in place.
 * Returns the list of keys written.
 */
export function writePaymentRecordStores(storage, beforeStores, nextStores) {
  if (!storage || typeof safeGet(storage, 'setItem') !== 'function') return [];
  const written = [];
  for (const key of CLEAR_PAYMENT_RECORD_STORES) {
    const before = safeGet(beforeStores, key);
    const next = safeGet(nextStores, key);
    if (!Array.isArray(before) || before.length === 0) continue;
    // Only a store the wipe actually emptied is written back — a
    // still-populated next value is never persisted by this wrapper.
    if (!Array.isArray(next) || next.length !== 0) continue;
    // Only a write that actually landed is reported as written.
    if (writeStore(storage, key, next)) written.push(key);
  }
  return written;
}
