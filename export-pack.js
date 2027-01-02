// Plan 32 (Plan 1-100) — Accountant and portability data export pack.
//
// Figures for an accountant, or for moving to another tool one day,
// can only be copied screen by screen, so totals get mistyped and
// history is left behind. This module builds one offline export pack
// on demand: customers, bills, payments, Waada records, and expenses
// as plain CSV rows plus one JSON document, all stamped with a single
// export date, so the accountant gets the same figures the ledger
// already holds — no re-typing, no re-deriving.
//
// Scope fence, stated plainly:
//   - This is a data export only. It never writes, edits, voids, or
//     deletes any record, never changes any money total, and never
//     creates a record by exporting. Re-importing is out of scope:
//     there is no import helper here.
//   - It is NOT Plan J's backup verification (no backup is produced,
//     verified, or restored here) and NOT Plan R's owner report pack
//     (no presentation, no new metric, no composed report document).
//     The pack is the raw rows plus their totals and counts.
//   - It is import-free (like audit-log.js and campaign-planner.js):
//     the caller supplies every record and the module never reads
//     storage, the clock, or the network, and never mutates an input.
//   - Every exported row carries its customer reference: bill,
//     payment, and Waada rows carry the customer id and name; expense
//     rows are business-level, so they carry an empty customer id
//     unless the expense itself names a customer — the field is
//     always present, never silently dropped.
//   - Amounts are summed only when they are finite numbers (numeric
//     strings accepted, as the ledger stores some amounts as text).
//     A non-finite amount is never counted as zero: the row keeps a
//     null amount, is excluded from the total, and is counted in
//     `excluded` so the accountant can see something was left out.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed). The pack's date range is derived
//     from the dated rows it actually contains (payment dates,
//     expense dates, Waada dates); bill months are reported
//     separately as a month range, never converted into dates.
//   - Voided payments are exported and flagged, but never counted
//     in the collected total: `paymentTotal` is non-voided only,
//     and `voidedTotal` is shown separately, so the two never blend.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const foldExportDigits = (value) => String(value).replace(/[\u0660-\u0669\u06F0-\u06F9]/g,
  (ch) => String(ch.charCodeAt(0) % 16));
const EXPORT_PLACEHOLDERS = new Set(['-', '--', 'unknown', 'n/a', 'na', 'none', 'null', 'undefined']);
const isExportPlaceholder = (value) => EXPORT_PLACEHOLDERS.has(String(value ?? '').trim().toLowerCase());
const isExportFlag = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', '1'].includes(value.trim().toLowerCase()));

export function validExportDate(value) {
  if (typeof value !== 'string') return null;
  const folded = foldExportDigits(value.trim());
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? folded : null;
}

// Strict money: bool/hex/array/exponent/blank never become a fake
// figure; an Urdu/Arabic digit string still counts.
function finiteAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = foldExportDigits(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) return null;
  return Number(raw);
}

function exportMonth(value) {
  const raw = foldExportDigits(text(value));
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : '';
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function customerNameOf(customer) {
  const name = text(customer.name) || text(customer.customerName) || '';
  return isExportPlaceholder(name) ? '' : name;
}

// Duplicate customer ids (any case) and placeholder ids never
// export twice or as a real customer: first real row wins.
function dedupeCustomers(customers) {
  const seen = new Set();
  const list = [];
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') { list.push(customer); continue; }
    const id = customerIdOf(customer);
    if (id && isExportPlaceholder(id)) continue;
    const key = id.toLowerCase();
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    list.push(customer);
  }
  return list;
}

function customerIdOf(customer) {
  return text(customer.id) || text(customer.customerId) || '';
}

function sortRows(rows, compare) {
  return [...rows].sort(compare);
}

export const EXPORT_PACK_SECTIONS = Object.freeze([
  'customers',
  'bills',
  'payments',
  'waadas',
  'expenses',
]);

function buildCustomerRows(rawCustomers) {
  const customers = dedupeCustomers(rawCustomers);
  const rows = [];
  let excluded = 0;
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') { excluded += 1; continue; }
    const id = customerIdOf(customer);
    if (!id) { excluded += 1; continue; }
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    let paymentCount = 0;
    for (const bill of bills) {
      if (bill && Array.isArray(bill.payments)) paymentCount += bill.payments.length;
    }
    rows.push({
      customerId: id,
      customerName: customerNameOf(customer),
      phone: text(customer.phone) || text(customer.billingPhone) || '',
      mohalla: text(customer.mohalla) || text(customer.area) || '',
      package: text(customer.packageSpeed) || text(customer.package) || '',
      monthlyAmount: finiteAmount(customer.monthlySellingAmount ?? customer.monthlyAmount),
      archived: isExportFlag(customer.archived),
      billCount: bills.length,
      paymentCount,
    });
  }
  return { rows: sortRows(rows, (a, b) => a.customerName.localeCompare(b.customerName) || a.customerId.localeCompare(b.customerId)), excluded };
}

function buildBillRows(rawCustomers) {
  const customers = dedupeCustomers(rawCustomers);
  const rows = [];
  let excluded = 0;
  let total = 0;
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') continue;
    const id = customerIdOf(customer);
    if (!id) continue;
    const seenMonths = new Set();
    for (const bill of Array.isArray(customer.bills) ? customer.bills : []) {
      if (!bill || typeof bill !== 'object' || !exportMonth(bill.month)) { excluded += 1; continue; }
      const monthKey = exportMonth(bill.month);
      if (seenMonths.has(monthKey)) { excluded += 1; continue; }
      seenMonths.add(monthKey);
      const amount = finiteAmount(bill.dueAmount ?? bill.amount);
      if (amount !== null) total += amount;
      else excluded += 1;
      rows.push({
        customerId: id,
        customerName: customerNameOf(customer),
        month: exportMonth(bill.month),
        dueAmount: amount,
        dueDate: validExportDate(bill.dueDate) ?? '',
        paymentCount: Array.isArray(bill.payments) ? bill.payments.length : 0,
      });
    }
  }
  return {
    rows: sortRows(rows, (a, b) => a.customerId.localeCompare(b.customerId) || a.month.localeCompare(b.month)),
    total: Math.round(total * 100) / 100,
    excluded,
  };
}

function buildPaymentRows(rawCustomers) {
  const customers = dedupeCustomers(rawCustomers);
  const rows = [];
  let excluded = 0;
  let total = 0;
  let voidedTotal = 0;
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') continue;
    const id = customerIdOf(customer);
    if (!id) continue;
    for (const bill of Array.isArray(customer.bills) ? customer.bills : []) {
      if (!bill || typeof bill !== 'object') continue;
      for (const payment of Array.isArray(bill.payments) ? bill.payments : []) {
        if (!payment || typeof payment !== 'object') { excluded += 1; continue; }
        const amount = finiteAmount(payment.amount);
        const voided = isExportFlag(payment.voided);
        if (amount !== null) {
          if (voided) voidedTotal += amount;
          else total += amount;
        } else {
          excluded += 1;
        }
        rows.push({
          customerId: id,
          customerName: customerNameOf(customer),
          billMonth: exportMonth(bill.month),
          date: validExportDate(payment.date) ?? '',
          amount,
          method: text(payment.method),
          transactionId: text(payment.transactionId),
          voided,
        });
      }
    }
  }
  return {
    rows: sortRows(rows, (a, b) => (a.date || '').localeCompare(b.date || '') || a.customerId.localeCompare(b.customerId)),
    total: Math.round(total * 100) / 100,
    voidedTotal: Math.round(voidedTotal * 100) / 100,
    excluded,
  };
}

function buildWaadaRows(rawCustomers) {
  const customers = dedupeCustomers(rawCustomers);
  const rows = [];
  let total = 0;
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') continue;
    const id = customerIdOf(customer);
    if (!id) continue;
    const date = text(customer.promiseDate);
    const amount = finiteAmount(customer.promiseAmount);
    const note = text(customer.promiseNote);
    if (!date && amount === null && !note) continue;
    if (amount !== null) total += amount;
    rows.push({
      customerId: id,
      customerName: customerNameOf(customer),
      promiseDate: validExportDate(date) ?? '',
      promiseAmount: amount,
      promiseNote: note,
    });
  }
  return {
    rows: sortRows(rows, (a, b) => (a.promiseDate || '').localeCompare(b.promiseDate || '') || a.customerId.localeCompare(b.customerId)),
    total: Math.round(total * 100) / 100,
  };
}

function buildExpenseRows(expenses) {
  const rows = [];
  let excluded = 0;
  let total = 0;
  for (const expense of Array.isArray(expenses) ? expenses : []) {
    if (!expense || typeof expense !== 'object') { excluded += 1; continue; }
    const amount = finiteAmount(expense.amount);
    if (amount !== null) total += amount;
    else excluded += 1;
    rows.push({
      expenseId: text(expense.id) || '',
      customerId: text(expense.customerId) || '',
      date: validExportDate(expense.date) ?? '',
      amount,
      category: text(expense.category),
      notes: text(expense.notes) || text(expense.note) || '',
    });
  }
  return {
    rows: sortRows(rows, (a, b) => (a.date || '').localeCompare(b.date || '') || a.expenseId.localeCompare(b.expenseId)),
    total: Math.round(total * 100) / 100,
    excluded,
  };
}

// Plan 70: flat month-snapshot rows for the pack. A snapshot row is
// one frozen per-customer closing balance; rows with no month, no
// close date, no customer, or no usable closing balance are dropped
// and counted, never zero-filled. The pack's counts and totals are
// untouched by snapshots — they stay exactly as Plan 32 defined
// them — so existing pack tests keep passing.
function buildSnapshotRows(snapshots) {
  const rows = [];
  let excluded = 0;
  for (const snapshot of Array.isArray(snapshots) ? snapshots : []) {
    if (!snapshot || typeof snapshot !== 'object') { excluded += 1; continue; }
    const month = exportMonth(snapshot.month);
    const closeDate = validExportDate(snapshot.closeDate) ?? '';
    if (!month || !closeDate) { excluded += 1; continue; }
    for (const row of Array.isArray(snapshot.customers) ? snapshot.customers : []) {
      if (!row || typeof row !== 'object') { excluded += 1; continue; }
      const customerId = text(row.customerId);
      const customerName = text(row.customerName);
      const closing = finiteAmount(row.closing ?? row.closingBalance);
      if (!customerId || !customerName || closing === null) { excluded += 1; continue; }
      if (isExportPlaceholder(customerId) || isExportPlaceholder(customerName)) { excluded += 1; continue; }
      rows.push({ month, closeDate, customerId, customerName, mohalla: text(row.mohalla), closingBalance: closing });
    }
  }
  rows.sort((a, b) => a.month.localeCompare(b.month) || a.customerName.localeCompare(b.customerName) || a.customerId.localeCompare(b.customerId));
  return { rows, excluded };
}

// Din-band snapshots (Chief No.7): ek satar har band din, sirf
// aggregate. Kharab satar gin kar bahar, zero-fill kabhi nahi.
// Pack ke counts/totals achhootay rehte hain, month snapshots ki tarah.
function buildDinBandRows(list) {
  const rows = [];
  let excluded = 0;
  const cents = (v) => (Number.isSafeInteger(v) ? v : null);
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object' || !validExportDate(row.date)) { excluded += 1; continue; }
    const fields = ['cashCents','jazzCashCents','easypaisaCents','otherOnlineCents','onlineCents','totalCents','baqayaCents','expensesCents','netCashCents'];
    if (fields.some((f) => cents(row[f]) === null)
      || !Number.isSafeInteger(row.paymentCount) || row.paymentCount < 0
      || !Number.isSafeInteger(row.customerCount) || row.customerCount < 0
      || row.onlineCents !== row.jazzCashCents + row.easypaisaCents + row.otherOnlineCents
      || row.totalCents !== row.cashCents + row.onlineCents) { excluded += 1; continue; }
    const rupees = (c) => c / 100;
    rows.push({
      date: row.date, closedAt: text(row.closedAt), revision: Number.isSafeInteger(row.revision) ? row.revision : 1,
      cash: rupees(row.cashCents), jazzCash: rupees(row.jazzCashCents), easypaisa: rupees(row.easypaisaCents),
      otherOnline: rupees(row.otherOnlineCents), onlineTotal: rupees(row.onlineCents),
      totalCollected: rupees(row.totalCents), baqaya: rupees(row.baqayaCents),
      expenses: rupees(row.expensesCents), netCash: rupees(row.netCashCents),
      paymentCount: row.paymentCount, customerCount: row.customerCount,
    });
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { rows, excluded };
}

// Extra Charges (Chief 2027-01-02): ek satar har entry, void bhi
// nishan ke saath. Kharab satar gin kar bahar, zero-fill nahi.
function buildExtraChargeRows(store) {
  const rows = [];
  let excluded = 0;
  const entries = Array.isArray(store?.entries) ? store.entries : (Array.isArray(store) ? store : []);
  for (const row of entries) {
    if (!row || typeof row !== 'object' || !validExportDate(row.date)
      || !Number.isSafeInteger(row.qty) || row.qty < 1
      || !Number.isSafeInteger(row.unitPriceCents) || row.unitPriceCents <= 0
      || !Number.isSafeInteger(row.totalCents) || row.totalCents !== row.qty * row.unitPriceCents
      || !['paid', 'baqaya', 'void'].includes(row.status)) { excluded += 1; continue; }
    rows.push({
      id: text(row.id), date: row.date,
      customerNumber: Number.isSafeInteger(row.customerNumber) ? row.customerNumber : null,
      customerName: text(row.customerName), item: text(row.itemLabel) || text(row.itemKey),
      qty: row.qty, unitPrice: row.unitPriceCents / 100, total: row.totalCents / 100,
      method: text(row.method), status: row.status,
      manualBaqayaEntryId: text(row.manualBaqayaEntryId), note: text(row.note),
    });
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { rows, excluded };
}

// Duplicate guard aggregate ginti (Chief Gemini HAAN 2027-01-02):
// ek satar har mahina, sirf ginti. Kharab satar gin kar bahar.
function buildDuplicateGuardRows(list) {
  const rows = [];
  let excluded = 0;
  const fields = ['stopped','confirmed','stoppedCents','cash','easypaisa','jazzcash','other','recent','sameday'];
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(row.month ?? ''))
      || fields.some((f) => !Number.isSafeInteger(row[f]) || row[f] < 0)) { excluded += 1; continue; }
    rows.push({
      month: row.month, stopped: row.stopped, confirmed: row.confirmed,
      stoppedAmount: row.stoppedCents / 100, cash: row.cash, easypaisa: row.easypaisa,
      jazzcash: row.jazzcash, other: row.other, doubleTap: row.recent, sameDay: row.sameday,
    });
  }
  rows.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
  return { rows, excluded };
}

// Bill mismatch aggregate ginti (Chief Gemini HAAN 2027-01-02):
// ek satar har mahina, sirf ginti.
function buildBillMismatchRows(list) {
  const rows = [];
  let excluded = 0;
  const fields = ['stopped','confirmed','less','more','stoppedDiffCents'];
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(row.month ?? ''))
      || fields.some((f) => !Number.isSafeInteger(row[f]) || row[f] < 0)) { excluded += 1; continue; }
    rows.push({
      month: row.month, stopped: row.stopped, confirmed: row.confirmed,
      less: row.less, more: row.more, stoppedDiffAmount: row.stoppedDiffCents / 100,
    });
  }
  rows.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
  return { rows, excluded };
}

// Backdated entry aggregate ginti (Chief Gemini HAAN 2027-01-02).
function buildBackdatedEntryRows(list) {
  const rows = [];
  let excluded = 0;
  const fields = ['stopped','confirmed','payment','bill'];
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(row.month ?? ''))
      || fields.some((f) => !Number.isSafeInteger(row[f]) || row[f] < 0)) { excluded += 1; continue; }
    rows.push({ month: row.month, stopped: row.stopped, confirmed: row.confirmed, payment: row.payment, bill: row.bill });
  }
  rows.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
  return { rows, excluded };
}

// Band-connection bill aggregate ginti (Chief Gemini HAAN 2027-01-02).
function buildClosedBillRows(list) {
  const rows = [];
  let excluded = 0;
  const fields = ['stopped','confirmed','archived','paused','offline','free'];
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(row.month ?? ''))
      || fields.some((f) => !Number.isSafeInteger(row[f]) || row[f] < 0)) { excluded += 1; continue; }
    rows.push({ month: row.month, stopped: row.stopped, confirmed: row.confirmed, archived: row.archived, paused: row.paused, offline: row.offline, free: row.free });
  }
  rows.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
  return { rows, excluded };
}

// Bill pre-check tasdeeq ginti (Chief Gemini HAAN No.9).
function buildBillPrecheckRows(list) {
  const rows = [];
  let excluded = 0;
  const fields = ['confirmations','flagged','packageChange','disconnect','advance'];
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(row.month ?? ''))
      || fields.some((f) => !Number.isSafeInteger(row[f]) || row[f] < 0)) { excluded += 1; continue; }
    rows.push({ month: row.month, confirmations: row.confirmations, flagged: row.flagged, packageChange: row.packageChange, disconnect: row.disconnect, advance: row.advance });
  }
  rows.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
  return { rows, excluded };
}

// Missing-bill leak aggregate (Chief Gemini HAAN 2027-01-02):
// area/package satar, sirf ginti aur mutawaqqa raqam.
function buildMissingBillRows(board) {
  const rows = [];
  let excluded = 0;
  if (!board || typeof board !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(board.month ?? ''))) {
    return { rows, excluded: board ? 1 : 0 };
  }
  const add = (section, list) => {
    for (const row of Array.isArray(list) ? list : []) {
      if (!row || typeof row !== 'object' || typeof row.label !== 'string' || !row.label.trim()
        || !Number.isSafeInteger(row.leak) || row.leak < 0
        || !Number.isSafeInteger(row.expectedCents) || row.expectedCents < 0) { excluded += 1; continue; }
      rows.push({ month: board.month, section, label: row.label.trim().slice(0, 80), leak: row.leak, expectedAmount: row.expectedCents / 100 });
    }
  };
  add('area', board.byArea);
  add('package', board.byPackage);
  return { rows, excluded };
}

export function buildExportPack({ customers = [], expenses = [], exportDate = '', snapshots = [], dinBandSnapshots = [], duplicateGuardLog = [], billMismatchLog = [], backdatedEntryLog = [], closedBillLog = [], billPrecheckLog = [], missingBillBoard = null, extraCharges = null } = {}) {
  const customerPart = buildCustomerRows(customers);
  const billPart = buildBillRows(customers);
  const paymentPart = buildPaymentRows(customers);
  const waadaPart = buildWaadaRows(customers);
  const expensePart = buildExpenseRows(expenses);
  const snapshotPart = buildSnapshotRows(snapshots);
  const dinBandPart = buildDinBandRows(dinBandSnapshots);
  const duplicateGuardPart = buildDuplicateGuardRows(duplicateGuardLog);
  const billMismatchPart = buildBillMismatchRows(billMismatchLog);
  const backdatedEntryPart = buildBackdatedEntryRows(backdatedEntryLog);
  const closedBillPart = buildClosedBillRows(closedBillLog);
  const billPrecheckPart = buildBillPrecheckRows(billPrecheckLog);
  const missingBillPart = buildMissingBillRows(missingBillBoard);
  const extraChargePart = buildExtraChargeRows(extraCharges);

  const dated = [];
  for (const row of paymentPart.rows) if (row.date) dated.push(row.date);
  for (const row of expensePart.rows) if (row.date) dated.push(row.date);
  for (const row of waadaPart.rows) if (row.promiseDate) dated.push(row.promiseDate);
  dated.sort();
  const months = billPart.rows.map((row) => row.month).sort();

  return {
    exportDate: validExportDate(exportDate),
    dateRange: dated.length > 0 ? { start: dated[0], end: dated[dated.length - 1] } : null,
    billMonthRange: months.length > 0 ? { first: months[0], last: months[months.length - 1] } : null,
    counts: {
      customers: customerPart.rows.length,
      bills: billPart.rows.length,
      payments: paymentPart.rows.length,
      waadas: waadaPart.rows.length,
      expenses: expensePart.rows.length,
    },
    excluded: {
      customers: customerPart.excluded,
      bills: billPart.excluded,
      payments: paymentPart.excluded,
      expenses: expensePart.excluded,
    },
    totals: {
      billTotal: billPart.total,
      paymentTotal: paymentPart.total,
      voidedPaymentTotal: paymentPart.voidedTotal,
      waadaTotal: waadaPart.total,
      expenseTotal: expensePart.total,
    },
    customers: customerPart.rows,
    bills: billPart.rows,
    payments: paymentPart.rows,
    waadas: waadaPart.rows,
    expenses: expensePart.rows,
    snapshots: snapshotPart.rows,
    snapshotCount: snapshotPart.rows.length,
    snapshotExcluded: snapshotPart.excluded,
    dinBandSnapshots: dinBandPart.rows,
    dinBandCount: dinBandPart.rows.length,
    dinBandExcluded: dinBandPart.excluded,
    duplicateGuardLog: duplicateGuardPart.rows,
    duplicateGuardCount: duplicateGuardPart.rows.length,
    duplicateGuardExcluded: duplicateGuardPart.excluded,
    billMismatchLog: billMismatchPart.rows,
    billMismatchCount: billMismatchPart.rows.length,
    billMismatchExcluded: billMismatchPart.excluded,
    backdatedEntryLog: backdatedEntryPart.rows,
    backdatedEntryCount: backdatedEntryPart.rows.length,
    backdatedEntryExcluded: backdatedEntryPart.excluded,
    closedBillLog: closedBillPart.rows,
    closedBillCount: closedBillPart.rows.length,
    closedBillExcluded: closedBillPart.excluded,
    billPrecheckLog: billPrecheckPart.rows,
    billPrecheckCount: billPrecheckPart.rows.length,
    billPrecheckExcluded: billPrecheckPart.excluded,
    missingBillLeak: missingBillPart.rows,
    missingBillCount: missingBillPart.rows.length,
    missingBillExcluded: missingBillPart.excluded,
    extraCharges: extraChargePart.rows,
    extraChargeCount: extraChargePart.rows.length,
    extraChargeExcluded: extraChargePart.excluded,
  };
}

const strictPackCount = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
const strictPackTotal = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
function safePack(pack) {
  const counts = pack && typeof pack === 'object' && pack.counts && typeof pack.counts === 'object' ? pack.counts : {};
  const totals = pack && typeof pack === 'object' && pack.totals && typeof pack.totals === 'object' ? pack.totals : {};
  return {
    counts: {
      customers: strictPackCount(counts.customers), bills: strictPackCount(counts.bills),
      payments: strictPackCount(counts.payments), waadas: strictPackCount(counts.waadas),
      expenses: strictPackCount(counts.expenses),
    },
    totals: {
      billTotal: strictPackTotal(totals.billTotal), paymentTotal: strictPackTotal(totals.paymentTotal),
      voidedPaymentTotal: strictPackTotal(totals.voidedPaymentTotal),
      waadaTotal: strictPackTotal(totals.waadaTotal), expenseTotal: strictPackTotal(totals.expenseTotal),
    },
  };
}

export function exportPackSummaryText(pack) {
  if (!pack || typeof pack !== 'object') return 'No export pack built yet.';
  const { counts, totals } = safePack(pack);
  const range = pack.dateRange ? `${pack.dateRange.start} to ${pack.dateRange.end}` : 'no dated rows';
  return `Export ${pack.exportDate ?? 'date not recorded'} · ${range} · ${counts.customers} customers, ${counts.bills} bills (PKR ${totals.billTotal.toLocaleString()}), ${counts.payments} payments (PKR ${totals.paymentTotal.toLocaleString()} collected, PKR ${totals.voidedPaymentTotal.toLocaleString()} voided), ${counts.waadas} Waada records, ${counts.expenses} expenses (PKR ${totals.expenseTotal.toLocaleString()}). Re-importing is out of scope; exporting creates no record.`;
}

function escapeExportHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function exportPackHtml(pack) {
  if (!pack || typeof pack !== 'object') return '<p class="empty-state">No export pack built yet.</p>';
  const { counts, totals } = safePack(pack);
  const range = pack.dateRange ? `${pack.dateRange.start} to ${pack.dateRange.end}` : 'No dated rows';
  const months = pack.billMonthRange ? `${pack.billMonthRange.first} to ${pack.billMonthRange.last}` : 'No bills';
  return `<table class="export-pack-table"><thead><tr><th>Section</th><th>Rows</th><th>Total</th></tr></thead><tbody>`
    + `<tr><td>Customers</td><td>${counts.customers}</td><td>—</td></tr>`
    + `<tr><td>Bills (${escapeExportHtml(months)})</td><td>${counts.bills}</td><td>PKR ${totals.billTotal.toLocaleString()}</td></tr>`
    + `<tr><td>Payments</td><td>${counts.payments}</td><td>PKR ${totals.paymentTotal.toLocaleString()} collected · PKR ${totals.voidedPaymentTotal.toLocaleString()} voided</td></tr>`
    + `<tr><td>Waada records</td><td>${counts.waadas}</td><td>PKR ${totals.waadaTotal.toLocaleString()}</td></tr>`
    + `<tr><td>Expenses</td><td>${counts.expenses}</td><td>PKR ${totals.expenseTotal.toLocaleString()}</td></tr>`
    + `</tbody></table><p>Date range: ${escapeExportHtml(range)} · Export date: ${escapeExportHtml(pack.exportDate ?? 'Not recorded')} · Re-importing is out of scope; exporting creates no record.</p>`;
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  let textValue = String(value);
  if (/^[=+\-@\t]/.test(textValue)) textValue = `'${textValue}`;
  return /[",\n\r]/.test(textValue) ? `"${textValue.replaceAll('"', '""')}"` : textValue;
}

function rowsToCsv(header, rows, pick) {
  return [header, ...rows.map((row) => pick(row).map(csvCell).join(','))].join('\n');
}

export function exportPackCsv(pack, section) {
  if (!pack || typeof pack !== 'object') return '';
  const rowsOf = (rows) => (Array.isArray(rows) ? rows.filter((row) => row && typeof row === 'object') : []);
  pack = {
    ...pack,
    customers: rowsOf(pack.customers), bills: rowsOf(pack.bills),
    payments: rowsOf(pack.payments), waadas: rowsOf(pack.waadas),
    expenses: rowsOf(pack.expenses), snapshots: rowsOf(pack.snapshots), dinBandSnapshots: rowsOf(pack.dinBandSnapshots), duplicateGuardLog: rowsOf(pack.duplicateGuardLog), billMismatchLog: rowsOf(pack.billMismatchLog), backdatedEntryLog: rowsOf(pack.backdatedEntryLog), closedBillLog: rowsOf(pack.closedBillLog), billPrecheckLog: rowsOf(pack.billPrecheckLog), missingBillLeak: rowsOf(pack.missingBillLeak), extraCharges: rowsOf(pack.extraCharges),
    counts: safePack(pack).counts, totals: safePack(pack).totals,
  };
  switch (section) {
    case 'customers':
      return rowsToCsv('customerId,customerName,phone,mohalla,package,monthlyAmount,archived,billCount,paymentCount', pack.customers, (r) => [r.customerId, r.customerName, r.phone, r.mohalla, r.package, r.monthlyAmount, r.archived ? 'yes' : 'no', r.billCount, r.paymentCount]);
    case 'bills':
      return rowsToCsv('customerId,customerName,month,dueAmount,dueDate,paymentCount', pack.bills, (r) => [r.customerId, r.customerName, r.month, r.dueAmount, r.dueDate, r.paymentCount]);
    case 'payments':
      return rowsToCsv('customerId,customerName,billMonth,date,amount,method,transactionId,voided', pack.payments, (r) => [r.customerId, r.customerName, r.billMonth, r.date, r.amount, r.method, r.transactionId, r.voided ? 'yes' : 'no']);
    case 'waadas':
      return rowsToCsv('customerId,customerName,promiseDate,promiseAmount,promiseNote', pack.waadas, (r) => [r.customerId, r.customerName, r.promiseDate, r.promiseAmount, r.promiseNote]);
    case 'expenses':
      return rowsToCsv('expenseId,customerId,date,amount,category,notes', pack.expenses, (r) => [r.expenseId, r.customerId, r.date, r.amount, r.category, r.notes]);
    case 'snapshots':
      return rowsToCsv('month,closeDate,customerId,customerName,mohalla,closingBalance', pack.snapshots ?? [], (r) => [r.month, r.closeDate, r.customerId, r.customerName, r.mohalla, r.closingBalance]);
    case 'dinBandSnapshots':
      return rowsToCsv('date,closedAt,revision,cash,jazzCash,easypaisa,otherOnline,onlineTotal,totalCollected,baqaya,expenses,netCash,paymentCount,customerCount', pack.dinBandSnapshots ?? [], (r) => [r.date, r.closedAt, r.revision, r.cash, r.jazzCash, r.easypaisa, r.otherOnline, r.onlineTotal, r.totalCollected, r.baqaya, r.expenses, r.netCash, r.paymentCount, r.customerCount]);
    case 'duplicateGuardLog':
      return rowsToCsv('month,stopped,confirmed,stoppedAmount,cash,easypaisa,jazzcash,other,doubleTap,sameDay', pack.duplicateGuardLog ?? [], (r) => [r.month, r.stopped, r.confirmed, r.stoppedAmount, r.cash, r.easypaisa, r.jazzcash, r.other, r.doubleTap, r.sameDay]);
    case 'billMismatchLog':
      return rowsToCsv('month,stopped,confirmed,less,more,stoppedDiffAmount', pack.billMismatchLog ?? [], (r) => [r.month, r.stopped, r.confirmed, r.less, r.more, r.stoppedDiffAmount]);
    case 'backdatedEntryLog':
      return rowsToCsv('month,stopped,confirmed,payment,bill', pack.backdatedEntryLog ?? [], (r) => [r.month, r.stopped, r.confirmed, r.payment, r.bill]);
    case 'closedBillLog':
      return rowsToCsv('month,stopped,confirmed,archived,paused,offline,free', pack.closedBillLog ?? [], (r) => [r.month, r.stopped, r.confirmed, r.archived, r.paused, r.offline, r.free]);
    case 'billPrecheckLog':
      return rowsToCsv('month,confirmations,flagged,packageChange,disconnect,advance', pack.billPrecheckLog ?? [], (r) => [r.month, r.confirmations, r.flagged, r.packageChange, r.disconnect, r.advance]);
    case 'missingBillLeak':
      return rowsToCsv('month,section,label,leak,expectedAmount', pack.missingBillLeak ?? [], (r) => [r.month, r.section, r.label, r.leak, r.expectedAmount]);
    case 'extraCharges':
      return rowsToCsv('id,date,customerNumber,customerName,item,qty,unitPrice,total,method,status,manualBaqayaEntryId,note', pack.extraCharges ?? [], (r) => [r.id, r.date, r.customerNumber, r.customerName, r.item, r.qty, r.unitPrice, r.total, r.method, r.status, r.manualBaqayaEntryId, r.note]);
    case 'manifest':
      return rowsToCsv('key,value', [
        ['exportDate', pack.exportDate ?? ''],
        ['dateRangeStart', pack.dateRange?.start ?? ''],
        ['dateRangeEnd', pack.dateRange?.end ?? ''],
        ['billMonthFirst', pack.billMonthRange?.first ?? ''],
        ['billMonthLast', pack.billMonthRange?.last ?? ''],
        ['customers', pack.counts.customers],
        ['bills', pack.counts.bills],
        ['payments', pack.counts.payments],
        ['waadas', pack.counts.waadas],
        ['expenses', pack.counts.expenses],
        ['billTotal', pack.totals.billTotal],
        ['paymentTotal', pack.totals.paymentTotal],
        ['voidedPaymentTotal', pack.totals.voidedPaymentTotal],
        ['waadaTotal', pack.totals.waadaTotal],
        ['expenseTotal', pack.totals.expenseTotal],
      ], (r) => r);
    default:
      return '';
  }
}

export function exportPackJson(pack) {
  return JSON.stringify(pack ?? null, null, 2);
}

export function exportPackFilename(section, exportDate) {
  const date = validExportDate(exportDate) ?? 'undated';
  if (section === 'json') return `export-pack-${date}.json`;
  return `export-pack-${section}-${date}.csv`;
}
