/*
 * Dashboard per-mohalla compact dues bars — one short bar row on
 * the billing dashboard for every mohalla: what was collected
 * there this month and what is still due there, both in PKR, so
 * the lagging mohalla is visible in one glance instead of hiding
 * inside the healthy total.
 *
 * The row is composed from the records the app already keeps —
 * nothing here edits a bill, a payment, or a customer. Collected
 * is the non-voided payments dated in the current month for the
 * mohalla's customers, the way the area collections view counts
 * a month's cash; still due is the positive remaining balance of
 * every priced bill for the mohalla's customers, read through the
 * allocation engine, so a bill paid in full counts for nothing
 * and a partly paid bill counts only its remainder. Archived
 * customers never appear, and a free connection never owes
 * anything, so its bills never count as due. A bill with no
 * usable month never contributes — no month is ever invented —
 * and a mohalla with nothing collected or due reads zero, never
 * a blank. The bar is the collected share of the mohalla's two
 * figures together: a full bar means everything is in, an empty
 * bar means nothing is. The rows follow the app's own canonical
 * mohalla list in its own order, with an unassigned row last
 * only when a customer maps to no mohalla on that list. All
 * money is PKR only, never converted to any other currency.
 */

import { calculatePaymentAllocations, formatPKR } from './core.js';
import { DEFAULT_MOHALLAS, canonicalMohalla, pktMonth } from './phase3.js';
import { sortMohallaNamesByNumberedOrder } from './owner-insights.js';
import { escapeHtml } from './dashboard-daily-closing.js';
import { t } from './nav-language.js';

const MONTH_RE = /^\d{4}-\d{2}$/;
const UNASSIGNED_LABEL = 'Unassigned';


// QC JS hardening: Urdu/Arabic/fullwidth digits fold to ASCII, and
// only a plain number (or plain numeric text) is money — an array,
// boolean, hex/exponent text, or valueOf object never is.
const foldDigits = (v) => String(v).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
  const c = ch.charCodeAt(0);
  return String(c >= 0xff10 ? c - 0xff10 : c % 16);
});
function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = foldDigits(value.trim()).replace(/[,\u066c]/g, '');
  return /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : null;
}
const flagTrue = (v) => v === true || v === 1
  || (typeof v === 'string' && ['true', 'yes', '1'].includes(foldDigits(v.trim()).toLowerCase()));
// Batch30: voided canonical set (archived/free qaida achhoota);
// 'false' likha ho to receipt zinda hai.
const flagVoided = (v) => v === true || v === 1
  || (typeof v === 'string' && ['true', 'yes', 'y', '1', 'void', 'voided'].includes(foldDigits(v.trim()).toLowerCase()));
const voidedCanonicalState = (state) => ({
  ...(state && typeof state === 'object' ? state : {}),
  customers: (Array.isArray(state?.customers) ? state.customers : []).map((c) => (
    c && typeof c === 'object' ? {
      ...c,
      bills: (Array.isArray(c.bills) ? c.bills : []).map((b) => (
        b && typeof b === 'object' ? {
          ...b,
          payments: (Array.isArray(b.payments) ? b.payments : []).map((p) => (
            p && typeof p === 'object' ? { ...p, voided: flagVoided(p.voided) } : p))
        } : b))
    } : c))
});
const isPlaceholder = (v) => typeof v === 'string'
  && ['', '-', '\u2014', '\u2013', 'n/a', 'na', 'null', 'none', 'not set'].includes(v.trim().toLowerCase());
function validDateKey(value) {
  if (typeof value !== 'string') return '';
  const raw = foldDigits(value.trim());
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(raw);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return days && d >= 1 && d <= days ? raw.slice(0, 10) : '';
}
function validMonthKey(value) {
  if (typeof value !== 'string') return '';
  const raw = foldDigits(value.trim());
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : '';
}

function toCents(amount) {
  const value = plainNumber(amount);
  return value === null ? 0 : Math.round(value * 100);
}

// The canonical key for each name on the app's own mohalla list, so
// a customer whose mohalla matches one of them — by spelling or by
// alias — lands in that mohalla's row, and anyone else lands in the
// unassigned row.
function canonicalMohallaKeys() {
  return new Set(DEFAULT_MOHALLAS.map((name) => canonicalMohalla(name)?.key).filter(Boolean));
}

function resolveMohallaRowKey(customer, canonicalKeys) {
  // A placeholder mohalla ('—', 'N/A') is empty, never a place: the
  // recorded area still gets its chance to land the row.
  for (const raw of [customer?.mohalla, customer?.area]) {
    if (isPlaceholder(raw) || !raw) continue;
    const resolved = canonicalMohalla(raw);
    if (resolved && canonicalKeys.has(resolved.key)) return resolved.key;
  }
  return null;
}

/**
 * Calculates the per-mohalla bars for the reference month: one row
 * per mohalla on the app's canonical list, in that list's order,
 * plus an unassigned row last when a customer maps to no mohalla
 * on the list. Each row carries the collected and still-due
 * amounts in integer cents and the collected share in percent.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The month "this month" is
 *   (required; the caller owns the clock, this module never
 *   reads it)
 * @returns {Object} { month, rows, totalCollectedCents,
 *   totalDueCents, mohallaCount } — money in integer cents;
 *   rows carry key, label, collectedCents, dueCents, and
 *   collectedPercent, in list order with unassigned last
 */
export function calculateMohallaBars(state, referenceDate) {
  const month = pktMonth(referenceDate);
  const canonicalKeys = canonicalMohallaKeys();
  const rowsByKey = new Map();
  // Mohalla Numbering: the bars read in the numbered order (1 CHARYAA …
  // 12 HAWELI OR END POINT), then the mohallas outside the list
  // (KISHTII, PULL SIDE, CHUDRIYAA, "end side farm house") in their
  // existing relative order; unassigned stays last.
  for (const name of sortMohallaNamesByNumberedOrder(DEFAULT_MOHALLAS)) {
    const resolved = canonicalMohalla(name);
    rowsByKey.set(resolved.key, {
      key: resolved.key,
      label: resolved.label,
      collectedCents: 0,
      dueCents: 0,
      collectedPercent: 0
    });
  }
  let unassigned = null;
  const allocations = calculatePaymentAllocations(voidedCanonicalState(state));
  const seenCustomerIds = new Set();
  const seenPaymentIds = new Set();
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object') continue;
    // A duplicated customer record (same id) is one customer, once.
    const customerId = customer.id === null || customer.id === undefined || customer.id === ''
      ? null : String(customer.id);
    if (customerId !== null) {
      if (seenCustomerIds.has(customerId)) continue;
      seenCustomerIds.add(customerId);
    }
    if (flagTrue(customer.archived)) continue;
    const key = resolveMohallaRowKey(customer, canonicalKeys);
    let row;
    if (key) {
      row = rowsByKey.get(key);
    } else {
      if (!unassigned) {
        unassigned = {
          key: '__unassigned__',
          label: UNASSIGNED_LABEL,
          collectedCents: 0,
          dueCents: 0,
          collectedPercent: 0
        };
      }
      row = unassigned;
    }
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    const seenBillMonths = new Set();
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      const payments = Array.isArray(bill.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (!payment || typeof payment !== 'object') continue;
        const paymentId = payment.id === null || payment.id === undefined || payment.id === ''
          ? null : String(payment.id);
        if (paymentId !== null) {
          if (seenPaymentIds.has(paymentId)) continue;
          seenPaymentIds.add(paymentId);
        }
        if (flagVoided(payment.voided)) continue;
        const paymentDate = validDateKey(payment.date);
        if (!paymentDate.startsWith(month)) continue;
        const cents = toCents(payment.amount);
        if (cents > 0) row.collectedCents += cents;
      }
      // A free connection never owes anything, so its bills never
      // count as due; a bill with no usable month never
      // contributes either — no month is ever invented.
      if (flagTrue(customer.isFreeConnection)) continue;
      const billMonth = validMonthKey(bill.month);
      if (!billMonth) continue;
      // One bill month per customer carries its balance once, even
      // when the same month row is duplicated in the record.
      if (seenBillMonths.has(billMonth)) continue;
      seenBillMonths.add(billMonth);
      const amount = plainNumber(bill.dueAmount);
      if (amount === null) continue;
      const allocation = allocations.forMonth(customer.id, billMonth);
      const allocated = plainNumber(allocation?.balanceDueCents);
      const balanceCents = allocated === null ? toCents(amount) : Math.round(allocated);
      if (balanceCents > 0) row.dueCents += balanceCents;
    }
  }
  const rows = [...rowsByKey.values()];
  if (unassigned) rows.push(unassigned);
  for (const row of rows) {
    const total = row.collectedCents + row.dueCents;
    row.collectedPercent = total > 0 ? Math.round((row.collectedCents * 100) / total) : 0;
  }
  return {
    month,
    rows,
    totalCollectedCents: rows.reduce((sum, row) => sum + row.collectedCents, 0),
    totalDueCents: rows.reduce((sum, row) => sum + row.dueCents, 0),
    mohallaCount: rows.length
  };
}

/**
 * Builds the bar rows HTML: one compact row per mohalla, in list
 * order, with the mohalla name, the collected and still-due
 * figures in PKR, and a short bar showing the collected share.
 * A mohalla with nothing collected or due still reads PKR 0,
 * never a blank.
 *
 * @param {Object} summary - Output of calculateMohallaBars
 * @returns {string} The row items HTML
 */
export function mohallaBarsSectionHtml(summary) {
  const rows = (Array.isArray(summary?.rows) ? summary.rows : [])
    .filter((row) => row && typeof row === 'object');
  return rows.map((row) => {
    const pctValue = plainNumber(row.collectedPercent);
    const pct = pctValue === null ? 0 : Math.min(100, Math.max(0, Math.round(pctValue)));
    const label = typeof row.label === 'string' ? row.label : '';
    const key = typeof row.key === 'string' ? row.key : '';
    const figures = `${t('dash_mohallabars_collected_label')} ${formatPKR(toCents(row.collectedCents) / 10000)} · ${t('dash_mohallabars_due_label')} ${formatPKR(toCents(row.dueCents) / 10000)}`;
    return `<div class="fcst-area-row" data-area-key="${escapeHtml(key)}">
      <div class="fcst-area-head"><span class="fcst-area-label">${escapeHtml(label)}</span><span class="fcst-area-figures">${escapeHtml(figures)}</span></div>
      <div class="fcst-area-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${escapeHtml(label)}"><div class="fcst-area-fill" style="width: ${pct}%"></div></div>
    </div>`;
  }).join('');
}

/**
 * Renders the per-mohalla bars into the billing dashboard.
 *
 * @param {Document} doc - The host page for the bars
 * @param {Object} summary - Output of calculateMohallaBars
 */
export function renderMohallaBars(doc, summary) {
  if (!doc || !summary) return;
  const totalEl = doc.getElementById('mdbMohallaTotal');
  if (totalEl) totalEl.textContent = formatPKR(toCents(summary.totalDueCents) / 10000);
  const lineEl = doc.getElementById('mdbMohallaLine');
  if (lineEl) {
    const count = plainNumber(summary.mohallaCount);
    lineEl.textContent = t('dash_mohallabars_line', null, {
      collected: formatPKR(toCents(summary.totalCollectedCents) / 10000),
      count: count === null || count < 0 ? 0 : Math.round(count)
    });
  }
  const rowsEl = doc.getElementById('mdbMohallaRows');
  if (rowsEl) rowsEl.innerHTML = mohallaBarsSectionHtml(summary);
}
