/*
 * Dashboard pending clearance total — one plain total on the
 * billing dashboard, so the owner sees at a glance, in rupees,
 * how much cheque and bank-transfer money has been recorded
 * but has not cleared yet, and how many payments that money
 * came from. A pending payment still sits inside the collected
 * total, so without this line the dashboard overstates the
 * money that is truly available.
 *
 * The total is composed from the records the app already keeps
 * — nothing here edits a bill, a payment, or a customer. The
 * clearance record is the authority for "not yet cleared":
 * only a record whose status is pending counts, and the list
 * is read the way the clearance screen reads it, so a cleared
 * or bounced payment never appears. The payment record is the
 * authority for the amount: the total is the sum of the
 * recorded amounts of the payments those pending records
 * name. A payment whose record is voided is history, never
 * collected cash, so it counts towards neither the total nor
 * the count; a pending record naming a payment that is no
 * longer there contributes nothing, never a guessed amount;
 * archived customers never appear; one payment counts once,
 * however many records name it. A cheque recorded in the app
 * arrives as a bank transfer, so the payment's own method
 * spelling is never the test — the clearance record's method
 * already says cheque or bank transfer. The total has no month
 * scope: a cheque from last month that still has not cleared
 * is still money that is not truly available, so it counts
 * until it clears. A business with nothing pending shows zero,
 * never a blank. All money is PKR only, never converted to any
 * other currency. The caller passes the clearance records in,
 * so this module reads no store, clock, or page itself.
 */

import { pendingClearances } from './payment-clearance.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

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
function isMark(value, words) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return words.includes(value.trim().toLowerCase());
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
function canonicalId(value) {
  let id = '';
  if (typeof value === 'string') id = value.trim();
  else if (typeof value === 'number' && Number.isFinite(value)) id = String(value);
  return PLACEHOLDERS.has(id.toLowerCase()) ? '' : id;
}
function safeCount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }
  if (typeof value !== 'string') return 0;
  const cleaned = foldDigits(value).trim().replace(/,/g, '');
  return /^\d+$/.test(cleaned) ? Number(cleaned) : 0;
}

// The recorded payments of the state, by payment id: amount in
// integer cents and whether the receipt is voided. Archived
// customers never appear, and a payment with no usable positive
// amount contributes nothing. A live duplicate replaces a voided
// or unusable first copy of the same payment id.
function paymentAmountsById(state) {
  const byId = new Map();
  const customers = safeGet(state, 'customers');
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (isMark(safeGet(customer, 'archived'), ['true', 'yes', 'y', 'archived'])) continue;
    const bills = safeGet(customer, 'bills');
    for (const bill of (Array.isArray(bills) ? bills : [])) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      const payments = safeGet(bill, 'payments');
      for (const payment of (Array.isArray(payments) ? payments : [])) {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
        const id = canonicalId(safeGet(payment, 'id'));
        if (!id) continue;
        const cents = strictCents(safeGet(payment, 'amount'));
        // Batch30: voided canonical set ('1'/'void' bhi); archived
        // qaida achhoota, likha 'false' zinda receipt hai.
        const voided = isMark(safeGet(payment, 'voided'), ['true', 'yes', 'y', '1', 'void', 'voided']);
        const existing = byId.get(id);
        if (existing && !existing.voided && existing.cents > 0) continue;
        if (existing && (voided || cents <= 0)) continue;
        byId.set(id, { cents, voided });
      }
    }
  }
  return byId;
}

/**
 * Reads the pending-clearance total, in integer cents: the
 * recorded amounts of the cheque and transfer payments whose
 * clearance record is still pending, plus the count of
 * payments behind it.
 *
 * @param {Object} state - The app state
 * @param {Array} clearanceList - The clearance records, read
 *   the way the clearance screen reads them
 * @returns {Object} { amountCents, count } — money in integer
 *   cents; count is the number of pending payments behind the
 *   total
 */
export function calculatePendingClearance(state, clearanceList) {
  const summary = { amountCents: 0, count: 0 };
  const payments = paymentAmountsById(state);
  const seen = new Set();
  let records = [];
  try { records = pendingClearances(clearanceList); } catch { records = []; }
  for (const record of (Array.isArray(records) ? records : [])) {
    const paymentId = canonicalId(safeGet(record, 'paymentId'));
    if (!paymentId || seen.has(paymentId)) continue;
    seen.add(paymentId);
    const payment = payments.get(paymentId);
    if (!payment || payment.voided) continue;
    if (!(payment.cents > 0)) continue;
    summary.amountCents += payment.cents;
    summary.count += 1;
  }
  return summary;
}

/**
 * Reads the count line in plain words: how many payments the
 * pending total came from.
 *
 * @param {Object} summary - Output of calculatePendingClearance
 * @returns {string} The plain-word count line
 */
export function pendingClearanceCountText(summary) {
  const count = safeCount(safeGet(summary, 'count'));
  return t(count === 1 ? 'dash_pendingclear_count_sing' : 'dash_pendingclear_count_plur', null, { count });
}

/**
 * Renders the pending-clearance total into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculatePendingClearance
 */
export function renderDashboardPendingClearance(doc, summary) {
  if (!doc || !summary) return;
  summary = {
    amountCents: safeCount(safeGet(summary, 'amountCents')),
    count: safeCount(safeGet(summary, 'count'))
  };
  const element = (id) => {
    try { return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null; }
    catch { return null; }
  };
  const totalEl = element('pclPendingTotal');
  if (totalEl) totalEl.textContent = formatPKR((summary.amountCents ?? 0) / 100);
  const lineEl = element('pclPendingLine');
  if (lineEl) lineEl.textContent = pendingClearanceCountText(summary);
  const emptyEl = element('pclPendingEmpty');
  if (emptyEl) emptyEl.hidden = (summary.count ?? 0) > 0;
  // Home Dashboard overhaul: a zero card hides itself — with
  // nothing pending there is no clearance figure to show, so the
  // whole section stays out of the Collect tab until a payment is
  // actually waiting on clearance.
  const sectionEl = element('pendingClearanceSection');
  if (sectionEl) sectionEl.hidden = (summary.count ?? 0) === 0;
}
