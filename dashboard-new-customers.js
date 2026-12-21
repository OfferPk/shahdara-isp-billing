/*
 * Dashboard new-customers strip — the customers who joined this
 * month, in one glance on the billing dashboard, so the owner sees
 * growth while it happens: every new name with its mohalla, its
 * package, and its monthly dues in PKR, plus the count.
 *
 * The strip is composed from the records the app already keeps —
 * nothing here edits a bill, a payment, or a customer. Who counts
 * as new this month follows the dashboard's own new-connections
 * rule verbatim: an explicit connection date first, then the date
 * the customer was added when there is no connection date, so the
 * strip count always agrees with the dashboard's new-connections
 * figure. Archived customers never appear. The dues shown are each
 * customer's own package price — the monthly selling amount on
 * their record — in PKR only, never converted; a free connection
 * owes PKR 0, and a customer with no usable selling amount reads
 * "Dues not recorded", never a guessed zero. Rows are ordered by
 * the date they joined, earliest first, then name A–Z. A month
 * with no new customers reads zero with a plain empty state,
 * never a blank.
 */

import { formatPKR } from './core.js?v=1.11.0';
import { escapeHtml } from './dashboard-daily-closing.js?v=1.11.0';
import { t } from './nav-language.js?v=1.11.0';
import { pktMonth, canonicalMohalla } from './phase3.js?v=1.11.0';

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
  // Pakistani amount spellings ("1500/-", "Rs. 1,500", "1500 Rs")
  // are the same money; hex/exponent/array text still is not.
  const raw = foldDigits(cleanText(stripInvisible(value).replace(/\s+/g, ' ').trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:\/-|rupees?|rs\.?|pkr)$/i, '').trim()))
    .replace(/[,\u066c]/g, '')
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:\/-|rupees?|rs\.?|pkr)$/i, '').trim();
  return /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : null;
}
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const stripInvisible = (v) => String(v ?? '')
  .replace(/[\u034f\ufe0f\u061d\u0640\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '');
// Bracket paste unwraps, extended invisibles strip, spaces tidy —
// display text only; the stored spelling itself never changes.
const cleanText = (value) => {
  let text = stripInvisible(value).replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) {
    const m = /^([\[({])(.*)([\])}])$/.exec(text);
    if (!m || '([{'.indexOf(m[1]) !== ')]}'.indexOf(m[3])) break;
    text = stripInvisible(m[2]).replace(/\s+/g, ' ').trim();
  }
  return text;
};
const foldKey = (value) => (typeof value === 'string'
  ? stripInvisible(value.normalize('NFKC'))
    .trim().toLowerCase().replace(/^[\[({]+|[\])}]+$/g, '')
    .replace(/[.!?\u061f\u060c,;:()[\]]+$/u, '').trim()
  : '');
const flagTrue = (v) => v === true || v === 1
  || (typeof v === 'string' && ['true', 'yes', 'y', '1', 'on', 'haan', 'han', 'free',
    'free connection', '\u0645\u0641\u062a', '\u06c1\u0627\u06ba']
    .includes(foldKey(foldDigits(v))));
const PLACEHOLDER_KEYS = new Set(['', '-', '--', '\u2014', '\u2013', '...', '?', '\u061f',
  'n/a', 'na', 'null', 'none', 'nil', 'unknown', 'not set', 'notset', 'tbd',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
// Compound placeholder ("unknown / n/a", "none - tbd") is absent too:
// n/a folds to na first so the slash split never tears it apart.
const isPlaceholder = (v) => {
  if (typeof v !== 'string') return false;
  const key = foldKey(v);
  if (PLACEHOLDER_KEYS.has(key)) return true;
  const parts = key.replace(/n\/a/g, 'na').split(/\s*(?:\/|\||,|;|-|\u2013|\u2014)\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDER_KEYS.has(part));
};
// Backup/restore snake_case spellings read as the same field; the
// stored schema itself is never rewritten.
const pickField = (obj, keys) => {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value !== null && value !== undefined && !isPlaceholder(value)
      && !(typeof value === 'string' && !value.trim())) return value;
  }
  return undefined;
};
const GONE_KEYS = new Set(['deleted', 'voided', 'trashed', 'archived', 'cancelled', 'canceled']);
const isGoneCustomer = (customer) => flagTrue(safeGet(customer, 'archived'))
  || GONE_KEYS.has(foldKey(safeGet(customer, 'archived')))
  || flagTrue(safeGet(customer, 'isArchived')) || flagTrue(safeGet(customer, 'is_archived'))
  || flagTrue(safeGet(customer, 'isDeleted')) || flagTrue(safeGet(customer, 'is_deleted'))
  || foldKey(safeGet(customer, 'status')).split(/\s*(?:\/|\||,)\s*/)
    .some((part) => GONE_KEYS.has(part));
const canonicalCustomerId = (value) => {
  const text = cleanText(String(value).normalize('NFKC')).replace(/^#/, '').trim().toLowerCase();
  const m = /^([^0-9]*)([0-9]+)$/.exec(text);
  return m ? `${m[1]}${m[2].replace(/^0+(?=\d)/, '')}` : text;
};
function validDateKey(value) {
  if (typeof value !== 'string') return '';
  const raw = foldDigits(cleanText(value)).replace(/\//g, '-')
    .replace(/(\d)\.(\d)/g, (m, a, b) => `${a}-${b}`).replace(/(\d)\.(\d)/g, (m, a, b) => `${a}-${b}`);
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(raw);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1990 || y > 2100) return '';
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return days && d >= 1 && d <= days ? raw.slice(0, 10) : '';
}
function validMonthKey(value) {
  if (typeof value !== 'string') return '';
  const raw = foldDigits(value.trim());
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : '';
}


/**
 * Reads one customer's monthly dues in integer cents from their
 * own package price. A free connection owes nothing, so it reads
 * PKR 0. A customer with no usable selling amount has no dues
 * figure to show, so it reads null — never a guessed zero.
 *
 * @param {Object} customer - The customer record
 * @returns {number|null} The monthly dues in cents, or null
 */
function monthlyDuesCents(customer) {
  if (flagTrue(safeGet(customer, 'isFreeConnection')) || flagTrue(safeGet(customer, 'is_free_connection'))
    || flagTrue(safeGet(customer, 'free'))) return 0;
  // Blank/placeholder is not a measured zero, and only a plain
  // number is a package price — hex/array/boolean text is no dues
  // figure at all, while Urdu/fullwidth digits fold and count.
  const value = plainNumber(pickField(customer,
    ['monthlySellingAmount', 'monthly_selling_amount', 'monthlyAmount', 'monthly_amount']));
  if (value === null || value < 0) return null;
  return Math.round(value * 100);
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
  for (const raw of [safeGet(customer, 'mohalla'), safeGet(customer, 'mohalla_name'), safeGet(customer, 'area')]) {
    if (isPlaceholder(raw) || !raw) continue;
    const cleaned = typeof raw === 'string' ? cleanText(raw) : raw;
    const canonical = canonicalMohalla(cleaned);
    if (canonical?.label) return canonical.label;
    const text = typeof cleaned === 'string' ? cleaned : '';
    if (text && !isPlaceholder(text)) return text;
  }
  return UNASSIGNED_LABEL;
}

/**
 * Lists the customers who joined in the reference month.
 *
 * @param {Object} state - The app state
 * @param {Date} referenceDate - The dashboard's own day; the
 *   month is read from it in Pakistan time
 * @returns {Object} The month, the new customers in join order,
 *   and the count
 */
export function calculateNewCustomers(state, referenceDate) {
  const month = pktMonth(referenceDate);
  const customers = [];
  const seenCustomerIds = new Set();
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object') continue;
    const rawId = safeGet(customer, 'id');
    const customerId = rawId === null || rawId === undefined || rawId === ''
      ? null : canonicalCustomerId(rawId);
    if (customerId !== null) {
      if (seenCustomerIds.has(customerId)) continue;
      seenCustomerIds.add(customerId);
    }
    if (isGoneCustomer(customer)) continue;
    // The dashboard's own new-connections rule: an explicit
    // connection date first, then the added date when there is no
    // connection date. A blank/placeholder connection date is no
    // date, so the added date rules; a present but unreadable or
    // impossible connection date still blocks the rescue, and
    // Urdu-digit dates fold to the same calendar day.
    const connectionDate = pickField(customer, ['connectionDate', 'connection_date']);
    const hasConnection = !isPlaceholder(connectionDate)
      && connectionDate !== null && connectionDate !== undefined
      && !(typeof connectionDate === 'string' && !connectionDate.trim());
    const joinedDate = hasConnection
      ? validDateKey(connectionDate)
      : validDateKey(pickField(customer, ['addedOn', 'added_on', 'joinedDate', 'joined_date']));
    if (!joinedDate || joinedDate.slice(0, 7) !== month) continue;
    const rawName = pickField(customer, ['name', 'customerName', 'customer_name']);
    const rawPackage = pickField(customer, ['packageSpeed', 'package_speed', 'package']);
    customers.push({
      name: typeof rawName === 'string' && !isPlaceholder(rawName) ? cleanText(rawName)
        : (typeof rawName === 'number' && Number.isFinite(rawName) ? String(rawName) : ''),
      mohalla: customerMohallaLabel(customer),
      package: typeof rawPackage === 'string' && !isPlaceholder(rawPackage) ? cleanText(rawPackage)
        : (typeof rawPackage === 'number' && Number.isFinite(rawPackage)
          ? String(rawPackage) : ''),
      duesCents: monthlyDuesCents(customer),
      joinedDate
    });
  }
  customers.sort((a, b) => {
    if (a.joinedDate !== b.joinedDate) return a.joinedDate < b.joinedDate ? -1 : 1;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return 0;
  });
  return { month, customers, customerCount: customers.length };
}

/**
 * Builds the strip rows HTML: one row per new customer, with the
 * name, the monthly dues in PKR, and the mohalla and package.
 * A customer with no package reads "No package", and a customer
 * with no usable selling amount reads "Dues not recorded" —
 * never a guessed figure.
 *
 * @param {Object} summary - Output of calculateNewCustomers
 * @returns {string} The row items HTML
 */
export function newCustomersSectionHtml(summary) {
  const customers = (Array.isArray(summary?.customers) ? summary.customers : [])
    .filter((customer) => customer && typeof customer === 'object');
  return customers.map((customer) => {
    const duesValue = plainNumber(safeGet(customer, 'duesCents'));
    const dues = duesValue === null || duesValue < 0
      ? t('dash_newcustomers_dues_not_recorded')
      : formatPKR(Math.round(duesValue) / 100);
    const packageLabel = typeof safeGet(customer, 'package') === 'string'
      && safeGet(customer, 'package') && !isPlaceholder(safeGet(customer, 'package'))
      ? cleanText(safeGet(customer, 'package')) : t('dash_newcustomers_no_package');
    const mohalla = typeof safeGet(customer, 'mohalla') === 'string'
      && safeGet(customer, 'mohalla') && !isPlaceholder(safeGet(customer, 'mohalla'))
      ? cleanText(safeGet(customer, 'mohalla')) : UNASSIGNED_LABEL;
    const name = typeof safeGet(customer, 'name') === 'string'
      && !isPlaceholder(safeGet(customer, 'name')) ? cleanText(safeGet(customer, 'name')) : '';
    const meta = `${mohalla} · ${packageLabel}`;
    return `<li><span class="provider-breakdown-name">${escapeHtml(name)}</span><strong>${escapeHtml(dues)}</strong><span class="provider-breakdown-meta">${escapeHtml(meta)}</span></li>`;
  }).join('');
}

/**
 * Renders the new-customers strip into the billing dashboard.
 *
 * @param {Document} doc - The host page for the strip
 * @param {Object} summary - Output of calculateNewCustomers
 */
export function renderNewCustomers(doc, summary) {
  if (!doc || !summary) return;
  // A usable stored count carries the badge (reports-closing pin);
  // a junk count falls back to the rows actually shown, never NaN.
  const stored = plainNumber(safeGet(summary, 'customerCount'));
  const count = stored !== null && stored >= 0
    ? Math.round(stored)
    : (Array.isArray(summary.customers)
      ? summary.customers.filter((c) => c && typeof c === 'object').length : 0);
  const totalEl = doc.getElementById('ncmNewTotal');
  if (totalEl) totalEl.textContent = String(count);
  // Reports Closing polish: the "#ncmNewLine" count line is removed —
  // the pill badge on #ncmNewTotal already carries the count, so the
  // duplicate "N new customers this month" heading is gone.
  const rowsEl = doc.getElementById('ncmNewRows');
  if (rowsEl) rowsEl.innerHTML = newCustomersSectionHtml(summary);
  const emptyEl = doc.getElementById('ncmNewEmpty');
  if (emptyEl) emptyEl.hidden = count > 0;
}
