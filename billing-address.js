// Plan 229 (Plan 203-350) — Customer billing address note.
//
// The address where the bill should go — a shop, a relative's
// house, a different street — can differ from the service address,
// but only one address is kept, so bills are delivered to the wrong
// place. This module adds only the missing piece: one billing
// address record per customer, stating where bills go, from which
// date, and a note saying where it differs from the service address
// — so bills reach the person who pays, even when they do not live
// at the connected premises, and delivery failures fall.
//
// One billing-address record: the customer, the billing address,
// the effective date, and a note where it differs from the service
// address.
//
// The fences, stated plainly:
//   - This records where bills go only. It never moves the service
//     and never changes the service address: a move-house transfer
//     (Plan 85) is a different record that changes the service
//     itself, and it is neither read nor rewritten here. The bill
//     delivery log (Plan 205) records how a bill reached the
//     customer, not where it should go, and it is neither read nor
//     rewritten here either: the delivery address below is a pure
//     lookup the delivery code can call, not a change to the log.
//   - Recording a billing address never changes any bill, payment,
//     or service record by itself: the module takes no bill,
//     payment, or customer object in, edits none, and returns none.
//   - A billing address with no customer is refused outright, as is
//     a record with no id, no billing address, or a non-calendar
//     effective date. One record per customer: a second record for
//     the same customer is refused, never overwriting the first.
//     Duplicate ids are never rewritten. There is no edit function:
//     only record and remove.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function unwrapOuter(value) {
  let out = value.trim();
  for (;;) {
    const pairs = { '[': ']', '(': ')', '{': '}' };
    const close = pairs[out[0]];
    if (!close || out[out.length - 1] !== close || out.length < 3) return out;
    const inner = out.slice(1, -1).trim();
    if (!inner) return out;
    out = inner;
  }
}

function text(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const cleaned = unwrapOuter(value
    .replace(/\u200B/g, ' ')
    .replace(/[\u00AD\u034F\u061D\u180E\u2060\uFE0F]/g, '')
    .replace(/[\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim());
  // A value made only of zero-width joiners is empty, not an address.
  return /[\u200B-\u200D]/.test(cleaned) && !cleaned.replace(/[\u200B-\u200D\s]/g, '')
    ? '' : cleaned;
}

// Fold for matching only (display text is kept as entered): case,
// Urdu/Arabic letter variants, vowel marks, tatweel, Urdu/Arabic
// digits and punctuation all compare equal, so the same customer or
// address typed two ways is one record, not two.
function foldKey(value) {
  return text(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o')
    .toLowerCase()
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u064A/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/[\u0629\u0647]/g, '\u06C1')
    .replace(/\u0649/g, '\u06CC')
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/[\u064B-\u0652\u0670\u0640\u200B-\u200D]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((token) => (/^\d+$/.test(token) ? token.replace(/^0+(?=\d)/, '') : token))
    .join(' ');
}

function idKey(value) {
  return text(value).normalize('NFKC').normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u0640\u200B-\u200D\u00AD\u034F\u061D\u180E\u2060\uFE0F]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/[\s.,;:]+$/, '')
    .replace(/\d+/g, (n) => n.replace(/^0+(?=\d)/, ''));
}

// A placeholder is not a customer, an address, or a note: "unknown",
// "N/A", "نامعلوم" and their disguised spellings (soft hyphen, tatweel,
// zero-width, fullwidth) must never become a billing record a bill is
// then delivered to. Matching only; real text is kept as entered.
const PLACEHOLDERS = new Set(['unknown', 'na', 'none', 'nil', 'tbd', 'notknown',
  'notavailable', 'missing', 'blank', 'نامعلوم', 'معلومنہیں', 'خالی', 'کوئینہیں']);
function isPlaceholder(value) {
  const compact = text(value).normalize('NFKC').toLowerCase()
    .replace(/[\u0640\u200B-\u200D\u00AD\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  return compact === '' || PLACEHOLDERS.has(compact) || isCompoundPlaceholder(value);
}
function safeGet(obj, key) {
  try { return obj[key]; } catch { return undefined; }
}

const PLACEHOLDER_WORDS = new Set(['unknown', 'na', 'none', 'nil', 'tbd',
  'missing', 'blank', 'available', 'known', 'yet', 'still', 'currently',
  'now', 'not', 'no', 'نامعلوم', 'معلوم', 'نہیں', 'خالی', 'کوئی']);
function isCompoundPlaceholder(value) {
  const words = text(value).normalize('NFKC').toLowerCase()
    .replace(/[\u0640\u200B-\u200D\u00AD\u034F\u061D\u2060\uFE0F]/g, '')
    .split(/[^\p{L}\p{N}]+/gu).filter(Boolean);
  return words.length > 1 && words.every((word) => PLACEHOLDER_WORDS.has(word));
}

function isGoneRecord(raw) {
  const truthy = (v) => v === true || v === 1
    || (typeof v === 'string' && /^(true|yes|deleted|archived|gone|removed)$/i.test(text(v)));
  if (['deleted', 'isDeleted', 'is_deleted', 'archived', 'isArchived', 'is_archived']
    .some((key) => truthy(safeGet(raw, key)))) return true;
  const status = text(safeGet(raw, 'status') ?? safeGet(raw, 'state')).toLowerCase();
  return ['deleted', 'archived', 'gone', 'removed', 'trashed'].includes(status);
}

function firstValue(raw, keys) {
  for (const key of keys) {
    const value = safeGet(raw, key);
    if (value !== undefined && value !== null && text(value) !== '') return value;
  }
  return undefined;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function canonicalBillingDate(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const ascii = text(value).normalize('NFKC')
    .replace(/[\u2212\u2010-\u2015]/g, '-')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const match = /^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:[T\s].*)?$/.exec(ascii);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // A year outside 1900-2100 is a typing slip, never an effective date.
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  if (day > limit) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function validBillingAddressDate(value) {
  return canonicalBillingDate(value) !== null;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsv(value) {
  let cell = String(value ?? '');
  // Spreadsheet formula guard: a cell starting = + - @ (after any
  // leading blanks) must stay text when the CSV is opened.
  if (/^[ \t]*[=+\-@]/.test(cell)) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function normalizeBillingAddress(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isGoneRecord(raw)) return null;
  const id = text(firstValue(raw, ['id', 'record_id', 'recordId']));
  const customer = text(firstValue(raw, ['customer', 'customer_name', 'customerName', 'customer_id', 'customerId']));
  const billingAddress = text(firstValue(raw, ['billingAddress', 'billing_address', 'address']));
  const dateEffective = canonicalBillingDate(firstValue(raw,
    ['dateEffective', 'date_effective', 'effective_date', 'effectiveDate']));
  if (!id || isPlaceholder(id) || /^-?0+$/.test(id.replace(/^#+/, '')) || /^-[1-9]/.test(id)) return null;
  if (isPlaceholder(customer) || isPlaceholder(billingAddress)) return null;
  if (!dateEffective) return null;
  const note = text(firstValue(raw, ['note', 'notes']));
  return {
    id,
    customer,
    billingAddress,
    dateEffective,
    note: isPlaceholder(note) ? '' : note,
  };
}

export function normalizeBillingAddressList(list) {
  if (!Array.isArray(list)) {
    return (list && typeof list === 'object') ? normalizeBillingAddressList([list]) : [];
  }
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (const raw of list) {
    const record = normalizeBillingAddress(raw);
    if (!record) continue;
    if (seenIds.has(idKey(record.id))) continue;
    if (seenCustomers.has(foldKey(record.customer))) continue;
    seenIds.add(idKey(record.id));
    seenCustomers.add(foldKey(record.customer));
    out.push(record);
  }
  return out;
}

export function recordBillingAddress(list, raw) {
  const clean = normalizeBillingAddressList(list);
  const record = normalizeBillingAddress(raw);
  if (!record) return null;
  if (clean.some((item) => idKey(item.id) === idKey(record.id))) return null;
  if (clean.some((item) => foldKey(item.customer) === foldKey(record.customer))) return null;
  return [...clean, record];
}

export function removeBillingAddress(list, id) {
  const clean = normalizeBillingAddressList(list);
  const key = text(id);
  if (!key) return clean;
  return clean.filter((item) => idKey(item.id) !== idKey(key));
}

export function findBillingAddress(list, customer) {
  const clean = normalizeBillingAddressList(list);
  const key = foldKey(customer);
  if (!key) return null;
  return clean.find((item) => foldKey(item.customer) === key) || null;
}

export function billingAddressesSorted(list) {
  const clean = normalizeBillingAddressList(list);
  return [...clean].sort((a, b) => {
    const byCustomer = foldKey(a.customer).localeCompare(foldKey(b.customer), undefined, { numeric: true });
    if (byCustomer !== 0) return byCustomer;
    if (a.dateEffective !== b.dateEffective) return a.dateEffective < b.dateEffective ? -1 : 1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

export function billingAddressesForCustomer(list, customer) {
  const clean = normalizeBillingAddressList(list);
  const tokens = foldKey(customer).split(' ').filter(Boolean);
  if (!tokens.length) return clean;
  return clean.filter((item) => {
    const hay = foldKey(item.customer);
    return tokens.every((token) => hay.includes(token));
  });
}

// The address a bill should be delivered to: the billing address
// where one is set for this customer, otherwise the service address
// the caller supplies. This is the lookup bill delivery (Plan 205)
// uses; it changes no delivery record and no bill.
export function deliveryAddressFor(list, customer, serviceAddress) {
  const record = findBillingAddress(list, customer);
  if (record) return record.billingAddress;
  const service = text(serviceAddress);
  return isPlaceholder(service) ? '' : service;
}

// True when the billing address differs from the service address
// (trimmed, case-insensitive); a missing service address counts as
// differing, never as matching.
export function billingAddressDiffers(billingAddress, serviceAddress) {
  const billing = foldKey(billingAddress);
  const service = foldKey(serviceAddress);
  if (!billing) return false;
  if (!service) return true;
  return billing !== service;
}

// Service address and billing address side by side for one customer.
// Where no billing address is set, that is said plainly: bills go to
// the service address, and no billing address is invented.
export function billingAddressSideBySideText(serviceAddress, record) {
  const serviceText = text(serviceAddress);
  const service = (isPlaceholder(serviceText) ? '' : serviceText) || 'No service address noted.';
  const clean = normalizeBillingAddress(record);
  if (!clean) return `Service address: ${service}. Billing address: none set — bills go to the service address.`;
  const differs = billingAddressDiffers(clean.billingAddress, serviceAddress)
    ? 'Differs from the service address.'
    : 'Same as the service address.';
  const note = clean.note ? ` Note: ${clean.note}` : '';
  return `Service address: ${service}. Billing address (from ${clean.dateEffective}): ${clean.billingAddress}. ${differs}${note}`;
}

export function billingAddressText(record) {
  const clean = normalizeBillingAddress(record);
  if (!clean) return '';
  const note = clean.note ? ` Note: ${clean.note}` : '';
  return `${clean.customer} — bills to ${clean.billingAddress} (from ${clean.dateEffective}).${note}`;
}

export function billingAddressSummaryText(list) {
  const clean = normalizeBillingAddressList(list);
  if (clean.length === 0) return 'No billing addresses recorded.';
  if (clean.length === 1) return '1 customer has a separate billing address.';
  return `${clean.length} customers have separate billing addresses.`;
}

export function billingAddressEntryHtml(record, serviceAddress) {
  const sideBySide = billingAddressSideBySideText(serviceAddress, record);
  return `<p>${escapeHtml(sideBySide)}</p>`;
}

export function billingAddressHtml(list) {
  const sorted = billingAddressesSorted(list);
  if (sorted.length === 0) return '';
  return sorted.map((record) => `<p>${escapeHtml(billingAddressText(record))}</p>`).join('');
}

export function billingAddressCsv(list) {
  const sorted = billingAddressesSorted(list);
  const rows = [['id', 'customer', 'billing_address', 'date_effective', 'note']];
  for (const record of sorted) {
    rows.push([record.id, record.customer, record.billingAddress, record.dateEffective, record.note]);
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

export function billingAddressFilename() {
  return 'billing-addresses.csv';
}
