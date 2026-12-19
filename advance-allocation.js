// Plan 101 (Plan 101-202) — Advance payment allocation across future bills.
//
// This module is the ALLOCATION RECORD and the ALLOCATION VIEW only,
// and nothing else:
//
//   - It is pure and import-free: the caller supplies every record and
//     every bill, and the module never reads storage, the clock, or
//     the network, and never mutates an input. It names no record
//     field of its own beyond id, customer, date, amount, and months
//     covered, and it never reads or rewrites any bill, payment, or
//     total anywhere else. A bill covered by an advance still exists
//     in full: the covered mark lives only in the view this module
//     returns, never on the bill itself.
//   - One advance-payment record: customer, amount, date, and the
//     months it covers, in the operator's order. The money is
//     consumed oldest covered month first as each bill is issued:
//     bills are taken in months-covered order, never in any other
//     order, and an advance is never applied to a bill that is
//     already paid — paid bills are skipped outright, and a bill
//     outside the covered months is never touched.
//   - Every advance shows amount paid, amount consumed, and amount
//     remaining, and those three figures always sum exactly to the
//     original in integer cents: consumed + remaining === paid, with
//     no rounding anywhere, because rupees convert to cents exactly
//     once on the way in and cents are never converted back.
//   - This record is not a repayment schedule and it grants no price
//     reduction of any kind: it only says which future months money
//     already paid covers. It never replaces, reads, or rewrites the
//     arrears repayment arrangement, and it never changes a bill,
//     a payment, or a total.

function cleanText(value) {
  // Fix 8: only text (or a finite number id) is text — a bool/object/
  // array must never stringify into a fake id or customer key.
  if (typeof value === 'string') return value.normalize('NFKC').trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function isIntegerCents(value) {
  // Fix 7: cents must stay exactly representable — an unsafe integer
  // silently loses rupees in every sum built on it.
  return Number.isSafeInteger(value) && value > 0;
}

// Fix 6: plain-decimal money only. Urdu/Arabic-Indic digits are folded
// to ASCII first (the operator may type them on a phone keypad);
// hex, exponent, bool and array forms are refused, never coerced by
// Number(), and more than two decimal places is refused instead of
// being rounded into money nobody paid.
function parsePlainMoney(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents) || cents < 1) return null;
    if (Math.abs(value * 100 - cents) > 1e-6) return null;
    return cents;
  }
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
  if (!/^\d+(\.\d{1,2})?$/.test(folded)) return null;
  const cents = Math.round(Number(folded) * 100);
  return Number.isSafeInteger(cents) && cents >= 1 ? cents : null;
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validAdvanceDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Billing month key: YYYY-MM. */
export function validAdvanceMonth(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  // Fix 11: year 0000 is not a billing month anyone can owe.
  return Number(value.slice(0, 4)) >= 1 && month >= 1 && month <= 12;
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `amountCents` integer is used as-is, while a plain `amount` is
 * always rupees and converts exactly once (×100). A rupees figure
 * must never be mistaken for cents, so the two paths stay separate.
 */
function toCents(record) {
  if (record.amountCents !== undefined && record.amountCents !== null) {
    return isIntegerCents(record.amountCents) ? record.amountCents : null;
  }
  return parsePlainMoney(record.amount);
}

function normaliseMonths(value) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(',');
  const out = [];
  for (const entry of raw) {
    const month = cleanText(entry);
    if (!validAdvanceMonth(month)) return null;
    if (!out.includes(month)) out.push(month);
  }
  return out.length > 0 ? out : null;
}

/**
 * Normalise one advance record, or null when it is half-formed:
 * no id, a blank customer, no usable positive amount, an impossible
 * date, or no covered months. Unknown fields are dropped, so the
 * returned record carries exactly id, customer, customerName, date,
 * amountCents, and monthsCovered. A `amount` in rupees converts to
 * cents exactly once; an `amountCents` integer is used as-is.
 */
export function normalizeAdvanceAllocation(record) {
  if (!record || typeof record !== 'object') return null;
  const id = cleanText(record.id);
  const customer = cleanText(record.customer);
  if (!id || !customer) return null;
  const amountCents = toCents(record);
  if (!isIntegerCents(amountCents)) return null;
  const date = cleanText(record.date);
  if (!validAdvanceDate(date)) return null;
  const monthsCovered = normaliseMonths(record.monthsCovered ?? record.months);
  if (!monthsCovered) return null;
  return {
    id,
    customer,
    customerName: cleanText(record.customerName),
    date,
    amountCents,
    monthsCovered,
  };
}

/** Normalise a list, dropping every half-formed record. */
export function normalizeAdvanceAllocationList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const record of list) {
    const row = normalizeAdvanceAllocation(record);
    // Fix 1: a duplicated record (double submit / double import) is
    // one advance — keeping both double-counts paid and remaining in
    // every summary, table and export built on this list.
    if (row && !seen.has(row.id)) { seen.add(row.id); out.push(row); }
  }
  return out;
}

/** Insert or replace by id; a half-formed record leaves the list unchanged. */
export function upsertAdvanceAllocation(list, record) {
  const row = normalizeAdvanceAllocation(record);
  if (!row) return normalizeAdvanceAllocationList(list);
  const base = normalizeAdvanceAllocationList(list).filter((item) => item.id !== row.id);
  return [...base, row];
}

/** Remove one advance by id. */
export function removeAdvanceAllocation(list, id) {
  return normalizeAdvanceAllocationList(list).filter((item) => item.id !== cleanText(id));
}

/** Find one advance by id, or null. */
export function findAdvanceAllocation(list, id) {
  return normalizeAdvanceAllocationList(list).find((item) => item.id === cleanText(id)) ?? null;
}

/**
 * Normalise one caller-supplied bill for allocation, or null when it
 * cannot take part: no month, no usable positive amount, or already
 * paid. A bill with `paid: true` (or status 'paid') is already paid
 * and is never allocated to, whatever its amount.
 */
function billIsPaid(bill) {
  // Fix 5: paid flags arrive from storage/imports in more shapes than
  // boolean true — 'true', 'paid', 1 and a paid status all mean the
  // bill is settled, and a voided bill must never take advance money.
  if (!bill || typeof bill !== 'object') return false;
  if (bill.voided === true) return true;
  if (bill.paid === true || bill.paid === 1) return true;
  const flag = cleanText(bill.paid).toLowerCase();
  if (flag === 'true' || flag === 'paid' || flag === 'yes') return true;
  return cleanText(bill.status).toLowerCase() === 'paid';
}

export function normalizeAllocationBill(bill) {
  if (!bill || typeof bill !== 'object') return null;
  const month = cleanText(bill.month);
  if (!validAdvanceMonth(month)) return null;
  const amountCents = toCents(bill);
  if (!isIntegerCents(amountCents)) return null;
  if (billIsPaid(bill)) return null;
  const customer = cleanText(bill.customer ?? bill.customerId);
  return { id: cleanText(bill.id) || month, month, amountCents, ...(customer ? { customer } : {}) };
}

/**
 * Allocate one advance across caller-supplied bills, oldest covered
 * month first: bills are taken in the advance's months-covered order
 * (input order breaks ties inside one month), already-paid bills and
 * bills outside the covered months never receive anything, and a
 * bill is covered only up to its own amount. The advance, the bills,
 * and every input are left untouched; the result is a fresh view.
 * consumedCents + remainingCents always equals amountCents exactly.
 */
export function allocateAdvance(advance, bills) {
  const row = normalizeAdvanceAllocation(advance);
  const empty = { advanceId: row?.id ?? '', allocations: [], consumedCents: 0, remainingCents: row?.amountCents ?? 0 };
  if (!row) return empty;
  const order = new Map(row.monthsCovered.map((month, index) => [month, index]));
  const usable = [];
  const seenBillIds = new Set();
  for (const bill of Array.isArray(bills) ? bills : []) {
    const clean = normalizeAllocationBill(bill);
    if (!clean || !order.has(clean.month)) continue;
    // Fix 4: a bill that names a different customer never receives
    // this customer's advance money.
    if (clean.customer && clean.customer !== row.customer) continue;
    // Fix 2: the same bill listed twice (double submit / merged
    // lists) is allocated once — twice would consume the advance
    // against one bill two times.
    if (seenBillIds.has(clean.id)) continue;
    seenBillIds.add(clean.id);
    usable.push(clean);
  }
  usable.sort((a, b) => (order.get(a.month) - order.get(b.month)) || 0);
  let remaining = row.amountCents;
  const allocations = [];
  for (const bill of usable) {
    if (remaining <= 0) break;
    const taken = Math.min(remaining, bill.amountCents);
    allocations.push({ billId: bill.id, month: bill.month, amountCents: taken, fullyCovered: taken === bill.amountCents });
    remaining -= taken;
  }
  return {
    advanceId: row.id,
    allocations,
    consumedCents: row.amountCents - remaining,
    remainingCents: remaining,
  };
}

/** One advance with its allocation attached — a fresh view object. */
export function advanceWithAllocation(advance, bills) {
  const row = normalizeAdvanceAllocation(advance);
  if (!row) return null;
  const allocation = allocateAdvance(row, bills);
  return { ...row, ...allocation };
}

/** Advances for one customer, in the order recorded. */
export function advancesForCustomer(list, customer) {
  const key = cleanText(customer);
  if (!key) return [];
  return normalizeAdvanceAllocationList(list).filter((item) => item.customer === key);
}

/**
 * Caller-supplied bills with their advance cover marked on fresh view
 * objects: a bill fully covered by the advance reads covered, a bill
 * partly covered reads partial, any other bill reads open, and an
 * already-paid bill reads paid. The original bills are never changed,
 * and a bill covered by an advance still carries its full amount.
 */
export function billsMarkedCovered(advance, bills) {
  const allocation = allocateAdvance(advance, bills);
  // Fix 3: cover is consumed row by row, keyed by bill id AND month —
  // a duplicated bill row, or the same id reused in another month,
  // must not each display the full covered amount.
  const covered = new Map();
  for (const row of allocation.allocations) {
    const key = `${row.billId}\u0000${row.month}`;
    if (!covered.has(key)) covered.set(key, []);
    covered.get(key).push(row);
  }
  const out = [];
  for (const bill of Array.isArray(bills) ? bills : []) {
    const view = { ...(typeof bill === 'object' && bill !== null ? bill : {}), coveredByAdvance: false, coveredAmountCents: 0, coverStatus: 'open' };
    if (billIsPaid(bill)) {
      view.coverStatus = 'paid';
      out.push(view);
      continue;
    }
    const queue = covered.get(`${cleanText(bill?.id) || cleanText(bill?.month)}\u0000${cleanText(bill?.month)}`);
    const row = queue && queue.length > 0 ? queue.shift() : null;
    if (row) {
      view.coveredByAdvance = true;
      view.coveredAmountCents = row.amountCents;
      view.coverStatus = row.fullyCovered ? 'covered' : 'partial';
    }
    out.push(view);
  }
  return out;
}

// Fix 9: summary/table/export figures are rebuilt from safe cents —
// a negative, fractional, NaN or over-consumed view can never print
// NaN or negative money, consumed+remaining always equals paid, and
// a duplicated advance view is counted once.
function cleanViews(views) {
  const out = [];
  const seen = new Set();
  for (const view of Array.isArray(views) ? views : []) {
    if (!view || typeof view !== 'object' || !isIntegerCents(view.amountCents)) continue;
    const key = cleanText(view.advanceId ?? view.id);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const consumedRaw = Number.isSafeInteger(view.consumedCents) ? view.consumedCents : 0;
    const consumedCents = Math.max(0, Math.min(view.amountCents, consumedRaw));
    const allocations = (Array.isArray(view.allocations) ? view.allocations : [])
      .filter((row) => row && validAdvanceMonth(cleanText(row.month)) && isIntegerCents(row.amountCents))
      .map((row) => ({ month: cleanText(row.month), amountCents: row.amountCents, fullyCovered: row.fullyCovered === true }));
    out.push({
      ...view,
      customer: cleanText(view.customer),
      customerName: cleanText(view.customerName),
      date: cleanText(view.date),
      consumedCents,
      remainingCents: view.amountCents - consumedCents,
      monthsCovered: (Array.isArray(view.monthsCovered) ? view.monthsCovered : []).map(cleanText).filter(validAdvanceMonth),
      allocations,
    });
  }
  return out;
}

function formatCents(cents) {
  return `PKR ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** Summary line over advances already paired with their allocations. */
export function advanceSummaryText(views) {
  const rows = cleanViews(views);
  const paid = rows.reduce((sum, view) => sum + view.amountCents, 0);
  const consumed = rows.reduce((sum, view) => sum + (view.consumedCents ?? 0), 0);
  const remaining = rows.reduce((sum, view) => sum + (view.remainingCents ?? 0), 0);
  return `${rows.length} advance${rows.length === 1 ? '' : 's'} — paid ${formatCents(paid)}, consumed ${formatCents(consumed)}, remaining ${formatCents(remaining)}.`;
}

/** HTML table of advances with their paid / consumed / remaining figures. */
export function advanceHtml(views) {
  const rows = cleanViews(views);
  if (rows.length === 0) return '<p class="ds-note-text ds-note-text--md">No advances recorded yet.</p>';
  const body = rows.map((view) => {
    const months = (view.monthsCovered ?? []).join(', ');
    const covered = (view.allocations ?? []).map((row) => `${escapeHtml(row.month)} (${formatCents(row.amountCents)}${row.fullyCovered ? '' : ', partial'})`).join(', ') || 'Not yet allocated';
    return `<tr><td>${escapeHtml(view.customerName || view.customer)}</td><td>${escapeHtml(view.date)}</td><td>${escapeHtml(months)}</td><td>${formatCents(view.amountCents)}</td><td>${formatCents(view.consumedCents ?? 0)}</td><td>${formatCents(view.remainingCents ?? 0)}</td><td>${covered}</td></tr>`;
  }).join('');
  return `<table class="data-table"><thead><tr><th>Customer</th><th>Date paid</th><th>Months covered</th><th>Paid</th><th>Consumed</th><th>Remaining</th><th>Allocated to</th></tr></thead><tbody>${body}</tbody></table>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  // Fix 10: a name starting with = + - @ (or tab/CR before one) is a
  // spreadsheet formula when the export is opened — neutralise it,
  // and quote carriage returns like newlines.
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV export of advances with their paid / consumed / remaining figures. */
export function advanceCsv(views) {
  const rows = cleanViews(views);
  const lines = ['Customer,Date paid,Months covered,Paid (PKR),Consumed (PKR),Remaining (PKR),Allocated to'];
  for (const view of rows) {
    const covered = (view.allocations ?? []).map((row) => `${row.month} (${(row.amountCents / 100).toFixed(2)}${row.fullyCovered ? '' : ', partial'})`).join('; ');
    lines.push([
      csvCell(view.customerName || view.customer),
      csvCell(view.date),
      csvCell((view.monthsCovered ?? []).join('; ')),
      csvCell((view.amountCents / 100).toFixed(2)),
      csvCell(((view.consumedCents ?? 0) / 100).toFixed(2)),
      csvCell(((view.remainingCents ?? 0) / 100).toFixed(2)),
      csvCell(covered),
    ].join(','));
  }
  return lines.join('\n');
}

/** CSV filename for an advance export. */
export function advanceFilename() {
  return 'advance-allocations.csv';
}
