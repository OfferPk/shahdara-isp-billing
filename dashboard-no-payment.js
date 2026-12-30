/*
 * Dashboard customers with no payment this month yet — the quiet
 * customers, named in rupees before the month ends, so a reminder
 * goes out while there is still time to pay: every customer with
 * no payment recorded this month, with their mohalla and the
 * amount they still owe in PKR, plus the count and the total
 * outstanding.
 *
 * The view is composed from the records the app already keeps —
 * nothing here edits a bill, a payment, or a customer. A payment
 * counts when it is a non-voided payment with a positive amount
 * dated in the reference month, the same way the area
 * collections view counts a month's cash, so a voided receipt
 * is history and never counts as paid, and a payment dated
 * last month never rescues this month. The list is exactly the
 * customers with no such payment and no other: a customer who
 * owes nothing still appears, with PKR 0, so the operator reads
 * the dues figure before sending any reminder. Archived
 * customers never appear. The dues shown are the positive
 * remaining balances of every priced bill, read through the
 * allocation engine, so a bill paid in full counts for nothing
 * and a partly paid bill counts only its remainder; a free
 * connection never owes anything, so it reads PKR 0, and a bill
 * with no usable month never contributes — no month is ever
 * invented. Rows are ordered largest dues first, then name
 * A–Z, so the biggest outstanding amount is named first. A
 * month in which everyone has paid reads zero with a plain
 * empty state, never a blank. All money is PKR only, never
 * converted to any other currency.
 */

import { calculatePaymentAllocations, formatPKR } from './core.js?v=1.11.0';
import { escapeHtml } from './dashboard-daily-closing.js?v=1.11.0';
import { t } from './nav-language.js?v=1.11.0';
import { pktMonth, canonicalMohalla } from './phase3.js?v=1.11.0';

const MONTH_RE = /^\d{4}-\d{2}$/;
const UNASSIGNED_LABEL = 'Unassigned';

// Amounts can be typed in Urdu/Arabic/fullwidth digits or with
// thousands separators; fold before reading. A blank, boolean,
// array, object, or unreadable amount is missing (null), never a
// fake payment: an unreadable amount used to read as NaN, and
// NaN <= 0 is false, so it counted as paid.
function foldDigits(text) {
  return text.replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
    if (code >= 0x6f0 && code <= 0x6f9) return String(code - 0x6f0);
    return String(code - 0xff10);
  });
}

function measured(amount) {
  if (typeof amount === 'number') return Number.isFinite(amount) ? amount : null;
  if (typeof amount !== 'string') return null;
  const text = foldDigits(amount).replace(/[,٬\s]/g, '').trim();
  if (text === '' || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function toCents(amount) {
  const n = measured(amount);
  return n === null ? null : Math.round(n * 100);
}

// Written flag spellings: 'false' is live, 'true'/'yes'/1 are set.
function flagSet(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', 'y', '1'].includes(value.trim().toLowerCase()));
}
// Batch30: voided canonical set; archived/free qaida (flagSet)
// achhoota, likha 'false' zinda receipt hai.
function voidedSet(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', 'y', '1', 'void', 'voided'].includes(value.trim().toLowerCase()));
}

// Only string/number values are text; bidi controls never render.
function safeText(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\ufeff]/g, '').trim()
    : '';
}

const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'null', 'undefined', 'unknown', 'none']);

// A real calendar day in canonical form, or '' for an impossible
// or unreadable date; Urdu-digit dates and datetimes fold first.
function canonicalDay(value) {
  const text = foldDigits(safeText(value));
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(text);
  if (!match) return '';
  const [, y, m, d] = match;
  const leap = (Number(y) % 4 === 0 && Number(y) % 100 !== 0) || Number(y) % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(m) - 1];
  const real = daysInMonth !== undefined && Number(d) >= 1 && Number(d) <= daysInMonth;
  return real ? `${y}-${m}-${d}` : '';
}

function canonicalMonth(value) {
  const text = foldDigits(safeText(value));
  const match = /^(\d{4})-(\d{2})$/.exec(text);
  if (!match) return '';
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? text : '';
}

/**
 * Reads the mohalla label for one customer: the canonical label
 * for the stored mohalla (or area), the stored text itself when
 * it is not a known mohalla, and Unassigned when nothing is
 * recorded.
 *
 * @param {Object} customer - The customer record
 * @returns {string} The mohalla label to show
 */
function customerMohallaLabel(customer) {
  // A placeholder mohalla records nothing, so the recorded area
  // still names the place instead of the placeholder showing.
  for (const raw of [customer?.mohalla, customer?.area]) {
    const text = safeText(raw);
    if (PLACEHOLDERS.has(text.toLowerCase())) continue;
    const canonical = canonicalMohalla(text);
    if (canonical?.label) return safeText(canonical.label) || UNASSIGNED_LABEL;
    return text;
  }
  return UNASSIGNED_LABEL;
}

/**
 * Says whether the customer has a payment recorded in the
 * reference month: a non-voided payment with a positive amount
 * dated in that month. A voided receipt is history, never a
 * payment, and a zero-amount record pays nothing.
 *
 * @param {Object} customer - The customer record
 * @param {string} month - The reference month, YYYY-MM
 * @returns {boolean} True when a payment is recorded this month
 */
function hasPaymentInMonth(customer, month) {
  const bills = Array.isArray(customer?.bills) ? customer.bills : [];
  for (const bill of bills) {
    const payments = Array.isArray(bill?.payments) ? bill.payments : [];
    for (const payment of payments) {
      if (!payment || typeof payment !== 'object') continue;
      if (voidedSet(payment.voided)) continue;
      if (!canonicalDay(payment.date).startsWith(month)) continue;
      const cents = toCents(payment.amount);
      if (cents === null || cents <= 0) continue;
      return true;
    }
  }
  return false;
}

/**
 * Reads one customer's outstanding dues in integer cents: the
 * positive remaining balance of every priced bill, read through
 * the allocation engine. A free connection never owes anything,
 * so it reads PKR 0; a bill with no usable month never
 * contributes.
 *
 * @param {Object} customer - The customer record
 * @param {Object} allocations - Output of calculatePaymentAllocations
 * @returns {number} The outstanding dues in cents, never negative
 */
function outstandingDuesCents(customer, allocations) {
  if (flagSet(customer?.isFreeConnection)) return 0;
  let total = 0;
  const bills = Array.isArray(customer?.bills) ? customer.bills : [];
  const seenMonths = new Set();
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object') continue;
    const month = canonicalMonth(bill.month);
    if (month === '' || seenMonths.has(month)) continue;
    seenMonths.add(month);
    const fallbackCents = toCents(bill.dueAmount);
    if (fallbackCents === null) continue;
    const allocation = allocations.forMonth(customer.id, month)
      ?? allocations.forMonth(customer.id, bill.month);
    const balanceCents = measured(allocation?.balanceDueCents) ?? fallbackCents;
    if (balanceCents > 0) total += Math.round(balanceCents);
  }
  return total;
}

/**
 * Lists the customers with no payment recorded in the reference
 * month, largest dues first, then name A–Z.
 *
 * @param {Object} state - The app state
 * @param {Date} referenceDate - The dashboard's own day; the
 *   month is read from it in Pakistan time
 * @returns {Object} The month, the quiet customers in order,
 *   the count, and the total outstanding in integer cents
 */
export function calculateNoPaymentCustomers(state, referenceDate) {
  const month = pktMonth(referenceDate);
  const rows = (Array.isArray(state?.customers) ? state.customers : [])
    .filter((c) => c && typeof c === 'object');
  // The allocation engine reads every row, so hand it a sanitised
  // copy: damaged rows dropped, damaged bill lists emptied.
  const allocations = calculatePaymentAllocations({
    ...(state && typeof state === 'object' ? state : {}),
    // Allocation engine sirf boolean true parhta hai: canonical
    // boolean wali copy, asal record achhoota.
    customers: rows.map((c) => ({
      ...c,
      bills: (Array.isArray(c.bills) ? c.bills : [])
        .filter((b) => b && typeof b === 'object')
        .map((b) => ({
          ...b,
          payments: (Array.isArray(b.payments) ? b.payments : []).map((p) => (
            p && typeof p === 'object' ? { ...p, voided: voidedSet(p.voided) } : p))
        }))
    }))
  });
  const customers = [];
  for (const customer of rows) {
    if (!customer || typeof customer !== 'object') continue;
    if (flagSet(customer.archived)) continue;
    if (hasPaymentInMonth(customer, month)) continue;
    customers.push({
      name: safeText(customer.name),
      mohalla: customerMohallaLabel(customer),
      duesCents: outstandingDuesCents(customer, allocations)
    });
  }
  customers.sort((a, b) => {
    if (a.duesCents !== b.duesCents) return b.duesCents - a.duesCents;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return 0;
  });
  return {
    month,
    customers,
    customerCount: customers.length,
    totalDueCents: customers.reduce((sum, row) => sum + row.duesCents, 0)
  };
}

/**
 * Builds the quiet-customers rows HTML: one row per customer,
 * with the name, the amount still due in PKR, and the mohalla.
 *
 * @param {Object} summary - Output of calculateNoPaymentCustomers
 * @returns {string} The row items HTML
 */
export function noPaymentSectionHtml(summary) {
  const customers = Array.isArray(summary?.customers) ? summary.customers : [];
  return customers.map((customer) => {
    const cents = Math.max(0, measured(customer?.duesCents) ?? 0);
    const dues = formatPKR(cents / 100);
    return `<li><span class="provider-breakdown-name">${escapeHtml(safeText(customer?.name))}</span><strong>${escapeHtml(dues)}</strong><span class="provider-breakdown-meta">${escapeHtml(safeText(customer?.mohalla) || UNASSIGNED_LABEL)}</span></li>`;
  }).join('');
}

/**
 * Renders the quiet-customers view into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateNoPaymentCustomers
 */
export function renderNoPayment(doc, summary) {
  if (!doc || !summary) return;
  const count = Math.max(0, Math.round(measured(summary.customerCount) ?? 0));
  const totalEl = doc.getElementById('nqpNoPaymentTotal');
  if (totalEl) totalEl.textContent = formatPKR(Math.max(0, measured(summary.totalDueCents) ?? 0) / 100);
  const lineEl = doc.getElementById('nqpNoPaymentLine');
  if (lineEl) {
    lineEl.textContent = t(count === 1 ? 'dash_nopayment_count_sing' : 'dash_nopayment_count_plur', null, { count });
  }
  const rowsEl = doc.getElementById('nqpNoPaymentRows');
  if (rowsEl) rowsEl.innerHTML = noPaymentSectionHtml(summary);
  const emptyEl = doc.getElementById('nqpNoPaymentEmpty');
  if (emptyEl) emptyEl.hidden = count > 0;
}
