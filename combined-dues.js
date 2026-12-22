// Plan 127 (Plan 101-202) — Multi-connection customer combined dues view.
//
// This module is a READ-ONLY VIEW and nothing else:
//
//   - It is pure and import-free: the caller supplies every connection
//     and every payment, and the module never reads storage, the clock,
//     or the network, never imports another module, and never mutates
//     an input. It merges no customer records and changes no bill,
//     payment, or connection — every figure it returns lives only in
//     the view.
//   - One customer, many connections (for example a house and a shop):
//     the view lists each connection's dues separately and one combined
//     total, and the combined total equals the sum of the per-connection
//     dues on the same fixture, in integer cents, exactly.
//   - A payment recorded against the combined view is allocated to
//     connections by the part-payment allocation rule: oldest
//     outstanding first. Connections are ordered by their oldest
//     outstanding month, oldest first, undated last, ties by connection
//     id; a custom order is honoured only with a recorded reason, and
//     any connection the custom order did not name still follows in
//     default order. Allocated amounts plus the unallocated remainder
//     sum exactly to the payment, and an overpayment beyond every
//     outstanding connection is shown plainly as unallocated, never
//     forced onto a connection.

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\u00ad]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

const foldDigits = (s) => String(s).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
const safeGet = (o, key) => { try { return o?.[key]; } catch { return undefined; } };
// One canonical key for ids and customers: case, spacing, digit
// script and leading zeros never split one record into two.
// A pasted bracket wrapper is view only; '<House>' is never unwrapped.
const stripBracket = (s) => { let t = cleanText(s).replace(/[.!,،۔]+$/g, ''); while (/^[[({].*[\])}]$/.test(t)) t = t.slice(1, -1).trim().replace(/[.!,،۔]+$/g, ''); return t; };
const canonKey = (value) => {
  const folded = foldDigits(stripBracket(value)).toLowerCase();
  const numeric = /^(\d+)(?:\.0+)?$/.exec(folded);
  return numeric ? numeric[1].replace(/^0+(?=\d)/, '') : folded;
};

function isNonNegativeIntegerCents(value) {
  return Number.isInteger(value) && value >= 0;
}

/** Billing month key: YYYY-MM, real year, any digit script. */
export function validCombinedMonth(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})[-/.](0[1-9]|1[0-2])$/.exec(foldDigits(cleanText(value)));
  return Boolean(m) && Number(m[1]) >= 1;
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validCombinedDate(value) {
  if (typeof value !== 'string') return false;
  const folded = foldDigits(cleanText(value));
  if (!/^\d{4}[-/.]\d{2}[-/.]\d{2}$/.test(folded)) return false;
  const [year, month, day] = folded.split(/[-/.]/).map(Number);
  if (year < 1) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `amountCents` integer is used as-is, while a plain `amount` is
 * always rupees and converts exactly once (×100). Anything else is null.
 */
export function combinedDuesAmountCents(value) {
  if (!value || typeof value !== 'object') return null;
  const amountCents = safeGet(value, 'amountCents');
  if (Number.isSafeInteger(amountCents)) return amountCents;
  const amount = safeGet(value, 'amount');
  if (typeof amount === 'number' && Number.isFinite(amount)) {
    const cents = Math.round(amount * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  if (typeof amount === 'string') {
    const s = foldDigits(cleanText(amount)).replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/,/g, '')
      .replace(/^(?:rs\.?|pkr|روپے)\s*:?\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے|\/-)$/i, '');
    if (/^[+-]?(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(s)) {
      const cents = Math.round(Number(s) * 100);
      return Number.isSafeInteger(cents) ? cents : null;
    }
  }
  return null;
}

function centsField(value, key) {
  const raw = safeGet(value, key);
  if (Number.isSafeInteger(raw)) return raw;
  if (typeof raw === 'string') {
    const s = foldDigits(cleanText(raw)).replace(/\u066c/g, ',').replace(/,/g, '');
    if (/^-?\d+$/.test(s) && Number.isSafeInteger(Number(s))) return Number(s);
  }
  return null;
}

function outstandingFrom(value, amountCents) {
  const outstanding = centsField(value, 'outstandingCents');
  if (outstanding !== null) return Math.min(amountCents, Math.max(0, outstanding));
  const dues = centsField(value, 'duesCents');
  if (dues !== null) return Math.min(amountCents, Math.max(0, dues));
  return amountCents;
}

/**
 * One normalised connection-dues row, or null when it cannot be one:
 * a missing id or customer, or a negative or unusable amount, is
 * refused outright. A zero-dues connection is still a row — it owes
 * nothing, and dropping it would hide a connection. The month is the
 * connection's oldest outstanding month; an unusable month becomes
 * '', so the connection sorts last, never first. Unknown fields are
 * dropped, so a row can never grow a bill, payment, or total field.
 */
const flagOn = (v) => v === true || v === 1 || v === 2 || (typeof v === 'string' && ['true', 'yes', 'y', '1', 'on', 'enabled', 'ہاں', 'haan'].includes(stripBracket(v).toLowerCase()));
const isGone = (o) => {
  if (['deleted', 'cancelled', 'canceled', 'archived', 'optOut', 'optedOut', 'isDeleted'].some((key) => flagOn(safeGet(o, key)))) return true;
  const goneWords = ['deleted', 'cancelled', 'canceled', 'archived', 'opt-out', 'optout', 'opted-out', 'optedout', 'حذف-شدہ', 'منسوخ-شدہ'];
  const goneValue = (v) => { const t = stripBracket(v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!,،۔]+$/g, ''); return goneWords.includes(t) || t.split(/[-/|]+/).some((w) => goneWords.includes(w)); };
  return ['status', 'state'].some((key) => goneValue(safeGet(o, key)));
};

const PLACEHOLDER_WORDS = new Set(['null', 'undefined', 'unknown', 'none', 'n/a', 'na', '-', '--', '—', '–', '...']);
const isCompoundPlaceholder = (s) => { const parts = stripBracket(s).toLowerCase().replace(/n\/a/g, ' na ').split(/[\s/|,;]+/).map((w) => w.replace(/^[.!,،۔-]+|[.!,،۔-]+$/g, '')).filter(Boolean); return parts.length > 1 && parts.every((w) => PLACEHOLDER_WORDS.has(w)); };
const isPlaceholder = (s) => PLACEHOLDER_WORDS.has(stripBracket(s).toLowerCase()) || isCompoundPlaceholder(s);
// Normalize/view month: single-digit or bracket-wrapped canonicalises
// here only; validCombinedMonth above stays strict as pinned.
const canonicalMonth = (value) => { const m = /^(\d{4})[-/.](\d{1,2})$/.exec(foldDigits(stripBracket(value))); return m && Number(m[1]) >= 1 && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${String(Number(m[2])).padStart(2, '0')}` : ''; };
export function normalizeConnectionDues(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || isGone(value)) return null;
  const id = stripBracket(safeGet(value, 'id')) || stripBracket(safeGet(value, 'connectionId'));
  const customer = stripBracket(safeGet(value, 'customer')) || stripBracket(safeGet(value, 'customerId'));
  if (!id || !customer || isPlaceholder(id) || isPlaceholder(customer)) return null;
  const amountCents = combinedDuesAmountCents(value);
  if (amountCents === null || !isNonNegativeIntegerCents(amountCents)) return null;
  const month = canonicalMonth(safeGet(value, 'month'));
  const rawLabel = stripBracket(safeGet(value, 'label')) && !isPlaceholder(safeGet(value, 'label')) ? safeGet(value, 'label') : safeGet(value, 'name');
  return {
    id,
    customer,
    label: isPlaceholder(rawLabel) ? '' : stripBracket(rawLabel),
    month,
    amountCents,
    outstandingCents: outstandingFrom(value, amountCents),
  };
}

export function normalizeConnectionDuesList(values) {
  if (!Array.isArray(values)) return [];
  const out = [];
  const seen = new Set();
  values.forEach((entry) => {
    const clean = normalizeConnectionDues(entry);
    if (!clean) return;
    const key = `${canonKey(clean.customer)}|${canonKey(clean.id)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  });
  return out;
}

export function connectionsForCustomer(list, customer) {
  const wanted = canonKey(customer);
  if (!wanted) return [];
  return normalizeConnectionDuesList(list).filter((row) => canonKey(row.customer) === wanted);
}

function compareIdsNatural(a, b) {
  const pa = String(a).split(/(\d+)/); const pb = String(b).split(/(\d+)/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    if (/^\d+$/.test(pa[i]) && /^\d+$/.test(pb[i])) { const d = Number(pa[i]) - Number(pb[i]); if (d) return d; }
    else if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}
function compareConnectionOrder(a, b) {
  if (a.month === '' && b.month === '') return compareIdsNatural(a.id, b.id);
  if (a.month === '') return 1;
  if (b.month === '') return -1;
  if (a.month !== b.month) return a.month < b.month ? -1 : 1;
  return compareIdsNatural(a.id, b.id);
}

/**
 * The default allocation order over a customer's connections, as
 * connection ids: oldest outstanding month first, undated last, ties
 * by connection id. Fully settled connections never enter the order.
 */
export function defaultConnectionOrder(connections) {
  return normalizeConnectionDuesList(connections)
    .filter((row) => row.outstandingCents > 0)
    .sort(compareConnectionOrder)
    .map((row) => row.id);
}

/**
 * The read-only combined view for one customer, or null when there is
 * no customer or no usable connection row. The combined total is the
 * sum of the per-connection outstanding dues, in integer cents, and
 * nothing else — no record is merged, deleted, or changed.
 */
export function buildCombinedDuesView(customer, connections) {
  const wanted = stripBracket(customer);
  if (!wanted || isPlaceholder(wanted)) return null;
  const rows = connectionsForCustomer(connections, wanted).sort(compareConnectionOrder);
  if (rows.length === 0) return null;
  return {
    customer: wanted,
    connections: rows.map((row) => ({
      connectionId: row.id,
      label: row.label,
      month: row.month,
      amountCents: row.amountCents,
      outstandingCents: row.outstandingCents,
    })),
    connectionCount: rows.length,
    totalAmountCents: rows.reduce((sum, row) => sum + row.amountCents, 0),
    totalOutstandingCents: rows.reduce((sum, row) => sum + row.outstandingCents, 0),
  };
}

function splitOrderInput(value) {
  if (Array.isArray(value)) return value.map(cleanText).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,;\n]+/).map(cleanText).filter(Boolean);
  return [];
}

/**
 * Allocate one payment recorded against the combined view across the
 * customer's connections, oldest outstanding first, without changing
 * any connection, bill, or payment total. Returns null when the
 * payment is half-formed (no customer, or a non-positive amount), or
 * when a custom order is supplied without a recorded reason. Otherwise
 * returns the allocation view: one line per connection (settled
 * connections included, allocated 0, remaining 0), allocated amounts
 * plus the unallocated remainder summing exactly to the payment.
 */
export function allocateCombinedPayment(payment, connections, options = {}) {
  if (!payment || typeof payment !== 'object') return null;
  const opts = options && typeof options === 'object' ? options : {};
  const customer = stripBracket(safeGet(payment, 'customer')) || stripBracket(safeGet(payment, 'customerId'));
  const amountCents = combinedDuesAmountCents(payment);
  if (!customer || amountCents === null || amountCents <= 0) return null;
  const rows = connectionsForCustomer(connections, customer);
  const byId = new Map();
  rows.forEach((row) => byId.set(canonKey(row.id), row));

  const customOrder = splitOrderInput(safeGet(opts, 'order'));
  const orderReason = isPlaceholder(safeGet(opts, 'orderReason')) ? '' : cleanText(safeGet(opts, 'orderReason'));
  let order;
  let customUsed = 0;
  if (customOrder.length > 0) {
    if (!orderReason) return null;
    const seen = new Set();
    order = [];
    customOrder.forEach((id) => {
      const target = byId.get(canonKey(id));
      if (target && target.outstandingCents > 0 && !seen.has(target.id)) {
        seen.add(target.id);
        customUsed += 1;
        order.push(target.id);
      }
    });
    // Connections the custom order did not name still follow, in default order.
    defaultConnectionOrder(rows).forEach((id) => {
      if (!seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    });
  } else {
    order = defaultConnectionOrder(rows);
  }

  let remaining = amountCents;
  const lines = [];
  const allocatedIds = new Set();
  order.forEach((id) => {
    const target = byId.get(canonKey(id));
    if (!target) return;
    const allocated = Math.min(target.outstandingCents, remaining);
    remaining -= allocated;
    allocatedIds.add(id);
    lines.push({
      connectionId: target.id,
      label: target.label,
      month: target.month,
      amountCents: target.amountCents,
      outstandingCents: target.outstandingCents,
      allocatedCents: allocated,
      remainingCents: target.outstandingCents - allocated,
    });
  });
  // Settled connections show plainly as already settled, allocated nothing.
  rows
    .filter((row) => row.outstandingCents === 0 && !allocatedIds.has(row.id))
    .sort(compareConnectionOrder)
    .forEach((row) => {
      lines.push({
        connectionId: row.id,
        label: row.label,
        month: row.month,
        amountCents: row.amountCents,
        outstandingCents: 0,
        allocatedCents: 0,
        remainingCents: 0,
      });
    });

  const allocatedTotalCents = lines.reduce((sum, line) => sum + line.allocatedCents, 0);
  return {
    paymentId: stripBracket(safeGet(payment, 'id')),
    customer,
    amountCents,
    orderUsed: order,
    orderReason: customUsed > 0 ? orderReason : '',
    lines,
    allocatedTotalCents,
    unallocatedCents: amountCents - allocatedTotalCents,
  };
}

export function formatCombinedCents(cents) {
  if (!Number.isSafeInteger(cents)) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const rawWhole = String(Math.trunc(abs / 100));
  const whole = rawWhole.length > 5 ? rawWhole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : rawWhole;
  return `${sign}Rs. ${whole}.${String(abs % 100).padStart(2, '0')}`;
}

const viewRows = (view) => (view && Array.isArray(view.connections) ? view.connections.filter((row) => row && typeof row === 'object') : []);
const allocLines = (allocation) => (allocation && Array.isArray(allocation.lines) ? allocation.lines : []);
// A forged view total never outranks its own rows: with rows present
// the printed total is the rows' sum, exactly as built views agree.
const viewTotals = (view) => {
  const rows = viewRows(view);
  if (!rows.length) return { amount: view?.totalAmountCents, outstanding: view?.totalOutstandingCents };
  const sum = (key) => rows.reduce((s, r) => s + (Number.isSafeInteger(r?.[key]) ? r[key] : 0), 0);
  return { amount: sum('amountCents'), outstanding: sum('outstandingCents') };
};

export function combinedDuesSummaryText(view) {
  if (!view || typeof view !== 'object') return 'No combined dues view.';
  const count = viewRows(view).length;
  const totals = viewTotals(view);
  return `${stripBracket(view.customer)}: ${count} connection${count === 1 ? '' : 's'}, combined dues ${formatCombinedCents(totals.outstanding)} (of ${formatCombinedCents(totals.amount)} billed).`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function combinedDuesHtml(view, allocation = null) {
  if (!view || typeof view !== 'object') return '<p>No combined dues view.</p>';
  const rows = viewRows(view).map((row) => {
    const line = allocLines(allocation).find((item) => item && canonKey(item.connectionId) === canonKey(row.connectionId)) || null;
    const alloc = line
      ? `<td>${formatCombinedCents(line.allocatedCents)}</td><td>${formatCombinedCents(line.remainingCents)}</td>`
      : '<td>—</td><td>—</td>';
    return `<tr><td>${escapeHtml(stripBracket(row.label) || stripBracket(row.connectionId))}</td><td>${escapeHtml(canonicalMonth(row.month) || 'No month recorded')}</td><td>${formatCombinedCents(row.amountCents)}</td><td>${formatCombinedCents(row.outstandingCents)}</td>${alloc}</tr>`;
  }).join('');
  const foot = allocation
    ? `<p>Payment ${formatCombinedCents(allocation.amountCents)}: allocated ${formatCombinedCents(allocation.allocatedTotalCents)}, unallocated ${formatCombinedCents(allocation.unallocatedCents)}.</p>`
    : '';
  return `<table><thead><tr><th>Connection</th><th>Oldest month</th><th>Billed</th><th>Dues</th><th>Allocated</th><th>Remaining</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="3">Combined total</th><th>${formatCombinedCents(viewTotals(view).outstanding)}</th><th colspan="2"></th></tr></tfoot></table>${foot}`;
}

function csvCell(value) {
  let text = String(value ?? '').normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\u00ad]/g, '');
  // A label starting with = + - @ or a tab is a spreadsheet formula,
  // never a name: quote it inert. CR quotes like LF.
  if (/^\s*[=+@\t|]/.test(text) || /^\s*[-+][^\d.]/.test(text)) text = `'${text.trimStart()}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function combinedDuesCsv(view, allocation = null) {
  if (!view || typeof view !== 'object') return 'customer,connection,month,billed_cents,dues_cents,allocated_cents,remaining_cents\n';
  const lines = viewRows(view).map((row) => {
    const line = allocLines(allocation).find((item) => item && canonKey(item.connectionId) === canonKey(row.connectionId)) || null;
    const csvLabel = /^\s*[[({]/.test(String(row.label ?? '')) ? stripBracket(row.label) : row.label;
    return [stripBracket(view.customer), csvLabel || stripBracket(row.connectionId), canonicalMonth(row.month), row.amountCents, row.outstandingCents, line ? line.allocatedCents : '', line ? line.remainingCents : ''].map(csvCell).join(',');
  });
  const totals = viewTotals(view);
  lines.push([stripBracket(view.customer), 'COMBINED TOTAL', '', totals.amount, totals.outstanding, allocation ? allocation.allocatedTotalCents : '', allocation ? allocation.unallocatedCents : ''].map(csvCell).join(','));
  return `customer,connection,month,billed_cents,dues_cents,allocated_cents,remaining_cents\n${lines.join('\n')}\n`;
}

export function combinedDuesFilename() {
  return 'combined-dues.csv';
}
