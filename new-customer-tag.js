/**
 * Polish #23 — Due list: batch new-customer tag (first month free).
 *
 * Pure helpers + batch apply for the tag. A new connection's install
 * already includes the first month's bill, so the operator tags the
 * customer's earliest unpaid month and that month's whole gross
 * (dueAmount + lateFee, tax included) is waived as audited bill fields
 * (core.js applyFirstMonthWaiverToBill) — the bill itself is never
 * rewritten, so untagging restores it in full. The allocation engine
 * subtracts the field, so the customer drops out of the Pending due
 * list by the existing totalDues > 0 rule.
 *
 * Shape mirrors concession-helper.js (SISP-30): the field accessors
 * and the month resolution are pure; the state transforms live in
 * core.js. Tests use synthetic data only — never real customer names
 * or numbers.
 */
import {
  applyFirstMonthWaiverToBill,
  removeFirstMonthWaiverFromBill,
  generateMonthlyBillsThroughCurrentMonth,
  customerJoinMonth,
  calculatePaymentAllocations,
  monthsForHistory,
  FIRST_MONTH_WAIVER_REASON_DEFAULT,
  FIRST_MONTH_WAIVER_HISTORY_TYPE,
  FIRST_MONTH_TAG_REMOVED_HISTORY_TYPE,
} from './core.js';
import { getPendingCollectionCustomers } from './nav-quick-collect.js';

export {
  FIRST_MONTH_WAIVER_REASON_DEFAULT,
  FIRST_MONTH_WAIVER_HISTORY_TYPE,
  FIRST_MONTH_TAG_REMOVED_HISTORY_TYPE,
};

const TAG_INVISIBLE = /[\u0000-\u001F\u007F\u00AD\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
function foldTagWide(value) {
  return value.replace(/[\uFF01-\uFF5E\u3000]/g, (ch) =>
    ch === '\u3000' ? ' ' : String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}
function cleanTagText(value) {
  // One clean line only: control/newline/bidi forges collapse, and
  // placeholder spellings ('unknown.', '(unknown)', 'نامعلوم۔',
  // fullwidth) read as missing wherever identity or reason shows.
  const text = typeof value === 'string'
    ? value.replace(TAG_INVISIBLE, ' ').replace(/\s+/g, ' ').trim() : '';
  const key = foldTagWide(text).toLowerCase()
    .replace(/[\s./_()!\u060C\u061B\u061F\u06D4-]+/g, '');
  // Compound placeholders ('Unknown Father', 'Mr. Unknown',
  // 'نامعلوم شخص') read as missing too, not as a person.
  if (/^(?:(?:mr|mrs|ms|miss)?unknown(?:father|mother|customer|person|name|mohalla|area|address|phone|package)?|(?:father|mother|customer|person)unknown|(?:mr|mrs|ms|miss)(?:unnamed|noname)|\u0646\u0627\u0645\u0639\u0644\u0648\u0645(?:\u0634\u062e\u0635|\u0646\u0627\u0645|\u0645\u062d\u0644\u06c1)?|\u0634\u062e\u0635\u0646\u0627\u0645\u0639\u0644\u0648\u0645)$/.test(key)) return '';
  return ['unknown', 'unnamed', 'noname', 'na', 'null', 'undefined',
    'notavailable', 'نامعلوم'].includes(key) ? '' : text;
}
function tagCanonicalId(value) {
  const id = foldTagDigits(cleanTagText(typeof value === 'number' ? String(value) : value));
  // Matching key only: '+007', '7.', '0 7' and 'CUST-007'/'cust 7'
  // are one customer; the stored/displayed id is never rewritten.
  const compact = id.replace(/\s+/g, '');
  if (/^#?\+?\d+\.?$/.test(compact)) {
    return compact.replace(/^#?\+?0+(?=\d)/, '').replace(/\.$/, '');
  }
  return compact.toLowerCase().replace(/[-_]+/g, '')
    .replace(/^(\D*?)0+(?=\d)/, '$1');
}
// A damaged record whose getter throws reads that field as missing.
function tagField(record, key) {
  try { return record?.[key]; } catch { return undefined; }
}
function tagGoneKind(customer) {
  const status = foldTagWide(cleanTagText(tagField(customer, 'status')))
    .toLowerCase().replace(/[.!]+$/, '');
  const stamp = (k) => cleanTagText(tagField(customer, k)) !== '';
  if (tagFlagOn(tagField(customer, 'deleted')) || tagFlagOn(tagField(customer, 'isDeleted'))
    || status === 'deleted' || status === 'removed' || stamp('deletedAt')) return 'deleted';
  if (tagFlagOn(tagField(customer, 'archived')) || tagFlagOn(tagField(customer, 'isArchived'))
    || status === 'archived' || status === 'inactive' || status === 'disabled'
    || status === 'suspended' || stamp('archivedAt')) return 'archived';
  const merged = tagField(customer, 'mergedInto');
  if (cleanTagText(merged) || (typeof merged === 'number' && merged > 0)) return 'merged';
  return '';
}
function foldTagDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g,
    (ch) => String(ch.charCodeAt(0) % 16));
}
function tagFlagOn(value) {
  return value === true || value === 1
    || (typeof value === 'string'
      && /^(?:true|yes|on|1|archived|deleted|removed)[.!]?$/i.test(foldTagWide(value.trim())));
}
/** Amount from a bill field: Urdu/Arabic digits and thousand commas in a
 *  stored string still mean the same rupees; anything else is NaN. */
function tagAmount(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  const text = foldTagWide(foldTagDigits(value)).trim()
    .replace(/^\+/, '')
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*\/-$/, '')
    .replace(/,/g, '').replace(/^(\d{1,3}(?: \d{3})+)(\.\d+)?$/, (m, g, d) => g.replace(/ /g, '') + (d || ''));
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
}
// A stamp naming a day that never happened (2026-02-30) is damaged,
// however kindly Date.parse rolls it into March.
function tagStampOk(value) {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return true;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1
    && d.getUTCDate() === +m[3];
}
function tagMonthOk(month) {
  return typeof month === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month);
}
// Slash/dot/single-digit month spellings ('2026/11', '2026.1') are
// the same bill month as '2026-11'/'2026-01', never a second month.
function tagMonthCanon(value) {
  const text = foldTagDigits(typeof value === 'string' ? value : '').trim();
  const m = /^([1-9]\d{3})[-/.](\d{1,2})$/.exec(text);
  if (!m || +m[2] < 1 || +m[2] > 12) return '';
  return `${m[1]}-${String(+m[2]).padStart(2, '0')}`;
}

/** The waiver stamped on a bill, or null when the bill carries no tag. */
export function firstMonthWaiverOf(bill) {
  if (!bill || typeof bill !== 'object' || Array.isArray(bill)) return null;
  const amount = tagAmount(tagField(bill, 'firstMonthWaivedAmount'));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const rounded = Math.round(amount * 100) / 100;
  // A sub-paisa stamp (1500.555) is not an audited gross, and an
  // unsafe figure cannot be one either — neither is a real tag.
  if (rounded <= 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6
    || !Number.isSafeInteger(Math.round(amount * 100))) return null;
  return {
    amount: rounded,
    reason: cleanTagText(tagField(bill, 'firstMonthWaivedReason')) || FIRST_MONTH_WAIVER_REASON_DEFAULT,
    at: tagStampOk(tagField(bill, 'firstMonthWaivedAt')) ? cleanTagText(tagField(bill, 'firstMonthWaivedAt')) : null,
  };
}

/** Does this bill carry a first-month tag? */
export function isFirstMonthWaived(bill) {
  return firstMonthWaiverOf(bill) !== null;
}

/** Every tagged month on a customer, newest first: { month, amount, reason }. */
export function taggedFirstMonths(customer) {
  const rawBills = tagField(customer, 'bills');
  const bills = Array.isArray(rawBills) ? rawBills : [];
  const seen = new Set();
  return bills
    .map(bill => ({
      month: tagMonthCanon(tagField(bill, 'month')),
      waiver: firstMonthWaiverOf(bill),
    }))
    .filter(entry => {
      if (!entry.waiver || !tagMonthOk(entry.month) || seen.has(entry.month)) return false;
      seen.add(entry.month);
      return true;
    })
    .sort((a, b) => b.month.localeCompare(a.month))
    .map(entry => ({ month: entry.month, amount: entry.waiver.amount, reason: entry.waiver.reason }));
}

/** "2026-11" -> "Nov 2026" (the profile's month label, same shape as formatReceiptMonth). Null for a malformed month. */
export function monthLabel(month) {
  const text = tagMonthCanon(month);
  if (!tagMonthOk(text)) return null;
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${text}-01T00:00:00Z`));
}

function currentMonthOf(referenceDate) {
  return monthsForHistory(referenceDate)[0];
}

/** Earliest bill month on this customer with a positive engine balance, or null. */
function earliestUnpaidMonthOf(state, customerId) {
  const customer = (state?.customers ?? []).find(c => c.id === customerId);
  if (!customer) return null;
  const allocations = calculatePaymentAllocations(state);
  const months = [...(customer.bills ?? [])]
    .map(bill => bill?.month)
    .filter(month => typeof month === 'string')
    .sort();
  for (const month of months) {
    const balance = allocations.forMonth(customerId, month)?.balanceDueCents;
    if (typeof balance === 'number' && balance > 0) return month;
  }
  return null;
}

/**
 * Picker rows for the batch sheet: exactly the Pending-tab population
 * (getPendingCollectionCustomers, 'all-dues'), each with the target
 * month (the earliest unpaid month) and the gross that will become 0.
 * Join-this-month customers sort first (then highest dues, then
 * customer number). Nobody is ever pre-selected (selected: false).
 * A row whose target month already carries a payment, or has no bill
 * at all (baqaya-only dues), is flagged untaggable with the reason.
 */
export function tagPickerRows(state, query = '', referenceDate = new Date()) {
  const currentMonth = currentMonthOf(referenceDate);
  const pendingRaw = getPendingCollectionCustomers(state, query, 'all-dues', referenceDate);
  const seenPending = new Set();
  const pending = (Array.isArray(pendingRaw) ? pendingRaw : []).filter(entry => {
    const key = String(entry?.id ?? '');
    if (!key || seenPending.has(key)) return false;
    seenPending.add(key);
    return true;
  });
  const rows = pending.map(entry => {
    const customer = (state?.customers ?? []).find(c => c.id === entry.id);
    const bill = (Array.isArray(customer?.bills) ? customer.bills : [])
      .find(b => b?.month === entry.targetMonth);
    const lateFee = tagAmount(bill?.lateFee === '' || bill?.lateFee == null ? 0 : bill.lateFee);
    const gross = bill ? tagAmount(bill.dueAmount) + (Number.isFinite(lateFee) ? Math.max(0, lateFee) : NaN) : 0;
    let canTag = true;
    let cannotTagReason = '';
    if (!bill) {
      canTag = false;
      cannotTagReason = `No bill for ${monthLabel(entry.targetMonth) ?? entry.targetMonth} yet — only a manual baqaya is due`;
    } else if (firstMonthWaiverOf(bill)) {
      canTag = false;
      cannotTagReason = 'Already tagged';
    } else if (!Number.isFinite(gross) || gross <= 0) {
      canTag = false;
      cannotTagReason = 'Bill has no amount — can\'t tag';
    } else if ((bill.payments != null && !Array.isArray(bill.payments))
      || (Array.isArray(bill.payments) ? bill.payments : [])
        .some(payment => payment?.voided !== true && payment?.voided !== 'true')) {
      canTag = false;
      cannotTagReason = 'Payment already recorded — can\'t tag';
    }
    return {
      customerId: entry.id,
      customerNumber: entry.customerNumber,
      name: entry.name,
      phone: entry.phone || '',
      area: entry.area || '',
      totalDues: entry.totalDues,
      targetMonth: entry.targetMonth,
      monthLabel: monthLabel(entry.targetMonth),
      waivedAmount: canTag ? Math.round(gross * 100) / 100 : 0,
      isNewThisMonth: customer ? customerJoinMonth(customer) === currentMonth : false,
      canTag,
      cannotTagReason,
      selected: false,
    };
  });
  const duesOf = (row) => (Number.isFinite(Number(row.totalDues)) ? Number(row.totalDues) : 0);
  const numberOf = (row) => (Number.isFinite(Number(row.customerNumber)) ? Number(row.customerNumber) : 0);
  rows.sort((a, b) => (Number(b.isNewThisMonth) - Number(a.isNewThisMonth))
    || (duesOf(b) - duesOf(a))
    || (numberOf(a) - numberOf(b)));
  return rows;
}

/** Customers tagged for one month (the sheet's Tagged view), by customer number. */
export function taggedCustomersForMonth(state, month) {
  month = tagMonthCanon(month);
  if (!month) return [];
  const list = Array.isArray(state?.customers) ? state.customers : [];
  const rows = [];
  const seenCustomers = new Set();
  for (const customer of list) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)
      || tagGoneKind(customer)) continue;
    const key = tagCanonicalId(tagField(customer, 'id'));
    if (!key || seenCustomers.has(key)) continue;
    seenCustomers.add(key);
    const rawBills = tagField(customer, 'bills');
    const bill = (Array.isArray(rawBills) ? rawBills : [])
      .find(b => tagMonthCanon(tagField(b, 'month')) === month);
    const waiver = firstMonthWaiverOf(bill);
    if (!waiver) continue;
    rows.push({
      customerId: tagField(customer, 'id'),
      customerNumber: tagField(customer, 'customerNumber') ?? null,
      name: cleanTagText(tagField(customer, 'name')),
      phone: /^(?:0092|\+?92|0)?3\d{2}0{7}$/.test(cleanTagText(tagField(customer, 'phone')).replace(/[-\s().]/g, ''))
        ? '' : cleanTagText(tagField(customer, 'phone')),
      area: cleanTagText(tagField(customer, 'mohalla')) || cleanTagText(tagField(customer, 'area')),
      month,
      monthLabel: monthLabel(month),
      waivedAmount: waiver.amount,
      reason: waiver.reason,
    });
  }
  const numberOf = (row) => {
    const n = Number(tagCanonicalId(row.customerNumber));
    return Number.isFinite(n) ? n : 0;
  };
  rows.sort((a, b) => numberOf(a) - numberOf(b));
  return rows;
}

/**
 * Tag every selected customer. All-or-nothing, on the Bulk Collect
 * commitBatch pattern: the applies run on a scratch copy, so if any
 * selected customer cannot be tagged the error names them and nothing
 * is applied at all. A missing target bill runs the normal monthly
 * generation first (the same call the app makes at startup) and then
 * stamps — generation is normally already done, so this is an edge
 * path, not the common one.
 * @returns {{ nextState, applied: Array<{ customerId, customerNumber, name, month, waivedAmount }> }}
 */
export function applyTagBatch(state, customerIds, { reason = '' } = {}, referenceDate = new Date()) {
  const ids = [...new Set(Array.isArray(customerIds) ? customerIds : [])];
  if (!ids.length) throw new Error('Select at least one customer to tag.');
  const cleanReason = cleanTagText(reason) || FIRST_MONTH_WAIVER_REASON_DEFAULT;
  if (!state || typeof state !== 'object' || !Array.isArray(state.customers)) {
    throw new Error('Customer list is not available to tag.');
  }
  let next = state;
  let generated = false;
  const applied = [];
  for (const id of ids) {
    const customer = (next.customers ?? []).find(c => c.id === id);
    if (!customer) throw new Error(`Customer ${id} not found.`);
    const gone = tagGoneKind(customer);
    if (gone) {
      const who = cleanTagText(tagField(customer, 'name')) || 'Customer';
      throw new Error(`${who} (#${customer.customerNumber}) is ${gone} and cannot be tagged.`);
    }
    let target = earliestUnpaidMonthOf(next, id);
    if (!target) {
      if (!generated) {
        next = generateMonthlyBillsThroughCurrentMonth(next, referenceDate);
        generated = true;
      }
      target = earliestUnpaidMonthOf(next, id);
    }
    if (!target) throw new Error(`${customer.name} (#${customer.customerNumber}) has no unpaid bill to tag.`);
    try {
      next = applyFirstMonthWaiverToBill(next, id, target, { reason: cleanReason }, referenceDate);
    } catch (err) {
      throw new Error(`${customer.name} (#${customer.customerNumber}): ${err.message} — nothing was tagged.`);
    }
    const bill = next.customers.find(c => c.id === id).bills.find(b => b.month === target);
    applied.push({
      customerId: id,
      customerNumber: customer.customerNumber ?? null,
      name: customer.name || '',
      month: target,
      waivedAmount: Number(bill?.firstMonthWaivedAmount) || 0,
    });
  }
  return { nextState: next, applied };
}

/** Remove one customer's tag for one month (the profile + Tagged-view untag path). */
export function untagTaggedMonth(state, customerId, month, { reason = 'Tag removed by owner' } = {}, referenceDate = new Date()) {
  return removeFirstMonthWaiverFromBill(state, customerId, tagMonthCanon(month) || month, { reason }, referenceDate);
}
