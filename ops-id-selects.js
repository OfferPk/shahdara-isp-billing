/* ops-id-selects.js — Searchable dropdowns for the Operations panels
 * (Reports Tab Part 4B(3)).
 *
 * The ops forms used to take raw typed IDs (customer, collector, ticket,
 * bill, credit and payment ids), so a mistyped id silently recorded a
 * dead link. The fields are now dropdowns populated from saved records:
 * strict <select> where the code looks the value up (credit, payment,
 * visit/entry/series ids, bills), and a <datalist> where the stored
 * value is free text that may legitimately be new (collector names,
 * ticket ids from outside the complaint register).
 *
 * The ops forms store the customer NAME as free text (not the id), so
 * customer options keep the name as the value — the stored record is
 * identical to what typing the name produced; the label only adds the
 * customer number so same-named customers stay distinguishable.
 * Everything here is pure except fillSelectOptions, which only touches
 * the one element it is given. */

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));


// Damaged-record guards (Add Customer ops-select batch): placeholder
// text is never a customer/collector/id, bidi/ZW forge is stripped,
// Urdu/Arabic/fullwidth digits fold, duplicate ids list once, and a
// damaged row is skipped instead of crashing the dropdown.
function foldOpsDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g,
    (ch) => String(ch.charCodeAt(0) % 16));
}
function stripOpsForge(value) {
  return String(value).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
const OPS_PLACEHOLDERS = new Set(['', 'n/a', 'na', 'not set', 'not-set',
  'not recorded', 'none', 'null', 'undefined', '-', '--', '\u2014', 'unknown', 'tbd']);
function opsCleanText(value) {
  if (typeof value !== 'string') return '';
  const clean = stripOpsForge(value.normalize('NFKC')).replace(/\s+/g, ' ').trim();
  return OPS_PLACEHOLDERS.has(clean.toLowerCase().replace(/\.+$/, '')) ? '' : clean;
}
function opsCleanId(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const clean = opsCleanText(value);
  return clean;
}
function opsArchived(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', 'archived', '1'].includes(stripOpsForge(value).trim().toLowerCase());
}
function opsPlainMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const clean = foldOpsDigits(stripOpsForge(value)).trim().replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : 0;
}
function opsCustomerNumber(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const clean = foldOpsDigits(stripOpsForge(value)).trim().replace(/,/g, '');
  return /^\d+$/.test(clean) ? Number(clean) : null;
}
const OPS_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function opsCleanDay(value) {
  if (typeof value !== 'string') return '';
  const clean = foldOpsDigits(stripOpsForge(value)).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return '';
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return '';
  let last = OPS_DAYS_IN_MONTH[month - 1];
  if (month === 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)) last = 29;
  return day >= 1 && day <= last ? clean : '';
}
function opsCleanMonth(value) {
  if (typeof value !== 'string') return '';
  const clean = foldOpsDigits(stripOpsForge(value)).trim();
  const match = /^(\d{4})-(\d{2})$/.exec(clean);
  if (!match || Number(match[1]) < 1) return '';
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? clean : '';
}
function opsList(value) { return Array.isArray(value) ? value : []; }

/** Customer name options, active customers first, archived last. */
export function customerNameOptions(customers) {
  const seen = new Set();
  const rows = [];
  for (const customer of opsList(customers)) {
    if (!customer || typeof customer !== 'object') continue;
    const name = opsCleanText(customer.name);
    if (!name) continue;
    const id = opsCleanId(customer.id);
    const number = opsCustomerNumber(customer.customerNumber);
    const key = id ? `id:${id.toLowerCase()}` : `name:${name.toLowerCase()}|${number ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const place = opsCleanText(customer.mohalla) || opsCleanText(customer.area);
    const tag = number !== null ? `#${number} ` : (id ? `#${id} ` : '');
    rows.push({
      value: name,
      label: `${tag}${name}${place ? ` (${place})` : ''}`,
      archived: opsArchived(customer.archived),
    });
  }
  rows.sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0)
    || a.value.localeCompare(b.value));
  return rows.map(({ value, label }) => ({ value, label }));
}

/** Distinct collector names, most frequent first, then alphabetical. */
export function collectorNameOptions(names) {
  const counts = new Map();
  for (const name of opsList(names)) {
    const clean = opsCleanText(name);
    if (!clean) continue;
    // Case stays distinct (reports-tab pin: 'Saad' and 'saad' are
    // separate collector spellings); only trim/forge/placeholder fold.
    const key = clean;
    const entry = counts.get(key) || { name: clean, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map(({ name }) => ({ value: name, label: name }));
}

/** Record-id options: the value is the record id by default, or whatever
 * valueFn returns (the clearance mark box is looked up by payment id,
 * not by the clearance record's own id). */
export function recordIdOptions(records, labelFn, valueFn = (record) => String(record.id)) {
  const seen = new Set();
  const out = [];
  for (const record of opsList(records)) {
    if (!record || typeof record !== 'object') continue;
    if (!opsCleanId(record.id)) continue;
    let value; let label;
    try {
      value = opsCleanId(typeof valueFn === 'function' ? valueFn(record) : record.id);
      label = opsCleanText(typeof labelFn === 'function' ? labelFn(record) : value) || value;
    } catch { continue; }
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push({ value, label });
  }
  return out;
}

/** Payment options, most recent first, capped so the list stays usable. */
export function paymentIdOptions(payments, limit = 100) {
  const cap = Number.isInteger(limit) && limit > 0 ? limit : 100;
  const seen = new Set();
  const rows = [];
  for (const payment of opsList(payments)) {
    if (!payment || typeof payment !== 'object') continue;
    const id = opsCleanId(payment.id);
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    rows.push({ payment, id, date: opsCleanDay(payment.date) });
  }
  rows.sort((a, b) => (a.date && b.date ? b.date.localeCompare(a.date)
      : a.date ? -1 : b.date ? 1 : 0)
    || b.id.localeCompare(a.id));
  return rows.slice(0, cap).map(({ payment, id, date }) => {
    const parts = [opsCleanText(payment.customerName),
      `Rs. ${opsPlainMoney(payment.amount).toLocaleString('en-PK')}`,
      date, opsCleanText(payment.method)].filter(Boolean);
    return { value: id, label: `${id} — ${parts.join(' · ')}`.trim() };
  });
}

/** Bill options across customers, newest month first. */
export function billIdOptions(customers) {
  const seen = new Set();
  const rows = [];
  for (const customer of opsList(customers)) {
    if (!customer || typeof customer !== 'object') continue;
    for (const bill of opsList(customer.bills)) {
      if (!bill || typeof bill !== 'object') continue;
      const id = opsCleanId(bill.id);
      if (!id || seen.has(id.toLowerCase())) continue;
      seen.add(id.toLowerCase());
      rows.push({ customer, bill, id, month: opsCleanMonth(bill.month) });
    }
  }
  rows.sort((a, b) => (a.month && b.month ? b.month.localeCompare(a.month)
      : a.month ? -1 : b.month ? 1 : 0)
    || opsCleanText(a.customer.name).localeCompare(opsCleanText(b.customer.name)));
  return rows.map(({ customer, bill, id, month }) => {
    const parts = [opsCleanText(customer.name), month,
      `Rs. ${opsPlainMoney(bill.dueAmount).toLocaleString('en-PK')}`].filter(Boolean);
    return { value: id, label: `${id} — ${parts.join(' · ')}` };
  });
}

/** All payments across customers, with the customer name attached. */
export function allPaymentsWithCustomer(customers) {
  const seen = new Set();
  const rows = [];
  for (const customer of opsList(customers)) {
    if (!customer || typeof customer !== 'object') continue;
    for (const bill of opsList(customer.bills)) {
      if (!bill || typeof bill !== 'object') continue;
      for (const payment of opsList(bill.payments)) {
        if (!payment || typeof payment !== 'object') continue;
        const id = opsCleanId(payment.id);
        if (!id || seen.has(id.toLowerCase())) continue;
        seen.add(id.toLowerCase());
        rows.push({ ...payment, id, customerName: opsCleanText(customer.name),
          customerId: opsCleanId(customer.id) });
      }
    }
  }
  return rows;
}

/** HTML for a select's (or datalist's) options, blank first unless
 * blankLabel is null (datalists: no blank suggestion). */
export function optionsHtml(options, blankLabel = '— Choose —') {
  const blankText = blankLabel === null ? null
    : (opsCleanText(blankLabel) || '— Choose —');
  const blank = blankText === null ? ''
    : `<option value="">${escapeHtml(blankText)}</option>`;
  const seen = new Set();
  const parts = [];
  for (const option of opsList(options)) {
    if (!option || typeof option !== 'object') continue;
    const value = opsCleanId(option.value);
    if (!value) continue;
    const label = opsCleanText(option.label) || value;
    // Exact duplicates list once; same value with a different label
    // stays (same-named customers are told apart by their label).
    const key = `${value.toLowerCase()}|${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(`<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`);
  }
  return blank + parts.join('');
}

/** Fill a select/datalist's options, keeping the operator's current
 * pick when it is still listed, and never clobbering the element the
 * operator is typing in right now (same guard as the part-payment
 * customer select). */
export function fillSelectOptions(el, options, blankLabel) {
  if (!el || typeof el !== 'object') return;
  if (typeof document !== 'undefined' && document.activeElement === el) return;
  const picked = el.value ?? '';
  el.innerHTML = optionsHtml(options, blankLabel);
  if (opsList(options).some(option => option && typeof option === 'object'
    && String(opsCleanId(option.value)) === String(picked))) el.value = picked;
}
