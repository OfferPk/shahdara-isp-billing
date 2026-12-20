/*
 * Dashboard credit balances total — one plain total on the
 * billing dashboard, so the owner sees at a glance, in rupees,
 * how much credit customers hold with the shop in total, and
 * how many customers hold it. Customers who overpaid hold
 * credit with the shop, and without this line that money is
 * forgotten until a customer asks for it, so it is never
 * honoured on the next bill.
 *
 * The total is composed from the credit records the app already
 * keeps — nothing here edits a bill, a payment, or a customer.
 * One credit-balance record per customer, built from entries
 * created only from an identified overpayment or an approved
 * adjustment, read the way Plan 103 reads them: credit in
 * minus credit applied, in integer cents, so the total is the
 * sum of the individual customer credit balances. Only a
 * customer whose remaining credit is positive holds credit,
 * so only they count towards the total and the count; a fully
 * applied credit reads zero and never appears. Archived
 * customers never appear, and a credit entry naming no
 * customer on record contributes nothing, never a guessed
 * amount. The total has no month scope: credit stays
 * outstanding until it is applied to a bill, whenever that
 * is. A business with no credit outstanding shows zero,
 * never a blank. All money is PKR only, never converted to
 * any other currency. The caller passes the credit entries
 * and applications in, so this module reads no store, clock,
 * or page itself.
 */

import { creditBalanceForCustomer, normalizeCreditEntryList, normalizeCreditApplicationList } from './credit-balance.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

function foldDigits(value) {
  return String(value).replace(/[۰-۹٠-٩]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
// A customer id from an import may be a number, or carry Urdu digits
// or invisible marks: it is still the same customer.
function customerKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  const cleaned = foldDigits(String(value).normalize('NFKC'))
    .replace(/[\u0000-\u001f\u007f\u00ad\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
  if (['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', 'nil', '?', 'not recorded', 'not available'].includes(cleaned)) return '';
  return cleaned.replace(/\s+/g, '').replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}
// Archived/deleted/merged read from a saved record in any plain
// shape; the word for false is never treated as true.
function safeGet(obj, key) { try { return obj ? obj[key] : undefined; } catch { return undefined; } }
function flagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1', '01', 'on', 'archived', 'deleted', 'merged'].includes(value.normalize('NFKC').trim().toLowerCase());
}
function goneWord(value) {
  return typeof value === 'string' && ['archived', 'deleted', 'merged', 'inactive', 'removed', 'cancelled', 'canceled'].includes(value.normalize('NFKC').trim().toLowerCase());
}
// A summary figure is a whole, non-negative number or it is zero:
// never a blank, a negative, or a not-a-number total on the card.
function cleanFigure(value, cap) {
  let n = null;
  if (typeof value === 'number') n = Number.isFinite(value) ? value : null;
  else if (typeof value === 'string') {
    const text = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) || /^-?\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/.test(text) || /^-?\d+(\.\d+)?$/.test(text)) {
      n = Number(text.replace(/,/g, ''));
    }
  }
  if (n === null || !Number.isFinite(n) || n <= 0) return 0;
  return Math.min(cap, Math.round(n));
}

/**
 * Reads the credit-balances total, in integer cents: the sum of
 * the remaining credit of every customer who still holds
 * credit, plus the count of customers behind it.
 *
 * @param {Object} state - The app state
 * @param {Array} entries - The credit entries, read the way the
 *   credit screen reads them
 * @param {Array} applications - The credit applications, read
 *   the way the credit screen reads them
 * @returns {Object} { amountCents, count } — money in integer
 *   cents; count is the number of customers holding credit
 */
export function calculateCreditBalances(state, entries, applications) {
  const summary = { amountCents: 0, count: 0 };
  const safeEntries = normalizeCreditEntryList(entries);
  const safeApplications = normalizeCreditApplicationList(applications);
  const customers = new Map();
  const rawRows = safeGet(state, 'customers');
  const rows = Array.isArray(rawRows) ? rawRows : [];
  for (const customer of rows) {
    const id = customerKey(safeGet(customer, 'id'));
    if (!id) continue;
    // A duplicated row that says archived, deleted, or merged wins
    // over an active duplicate: that credit never appears.
    const gone = flagOn(safeGet(customer, 'archived')) || flagOn(safeGet(customer, 'deleted'))
      || flagOn(safeGet(customer, 'isDeleted')) || flagOn(safeGet(customer, 'merged'))
      || goneWord(safeGet(customer, 'status')) || goneWord(safeGet(customer, 'state'));
    customers.set(id, (customers.get(id) ?? false) || gone);
  }
  const seen = new Set();
  for (const entry of safeEntries) {
    const customerId = entry.customerId;
    const key = customerKey(customerId);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (!customers.has(key) || customers.get(key)) continue;
    const remaining = creditBalanceForCustomer(safeEntries, safeApplications, customerId).remainingCents;
    if (remaining <= 0) continue;
    summary.amountCents += remaining;
    summary.count += 1;
  }
  return summary;
}

/**
 * Reads the count line in plain words: how many customers hold
 * credit with the shop.
 *
 * @param {Object} summary - Output of calculateCreditBalances
 * @returns {string} The plain-word count line
 */
export function creditBalancesCountText(summary) {
  const count = cleanFigure(safeGet(summary, 'count'), 1e9);
  return t(count === 1 ? 'dash_creditbal_count_sing' : 'dash_creditbal_count_plur', null, { count });
}

/**
 * Renders the credit-balances total into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateCreditBalances
 */
export function renderDashboardCreditBalances(doc, summary) {
  if (!doc || typeof safeGet(doc, 'getElementById') !== 'function' || !summary) return;
  const amountCents = cleanFigure(safeGet(summary, 'amountCents'), 1e14);
  const count = cleanFigure(safeGet(summary, 'count'), 1e9);
  try {
    const totalEl = doc.getElementById('crbCreditTotal');
    if (totalEl) totalEl.textContent = formatPKR(amountCents / 100);
    const lineEl = doc.getElementById('crbCreditLine');
    if (lineEl) lineEl.textContent = creditBalancesCountText(summary);
    const emptyEl = doc.getElementById('crbCreditEmpty');
    if (emptyEl) emptyEl.hidden = count > 0;
    // Collect Tab polish: no credit outstanding collapses the card to
    // one compact row (same class as the upcoming-dues card above).
    const card = totalEl?.closest?.('.collection-forecast-card');
    if (card?.classList) card.classList.toggle('collection-forecast-card--compact-zero', count === 0);
  } catch { /* a broken host element never breaks the dashboard */ }
}
