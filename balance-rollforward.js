// balance-rollforward.js — Plan 68 (Plan 1-100): customer balance
// roll-forward (opening plus charges minus payments equals closing).
//
// A customer's closing balance used to be shown as one number, so
// nobody could prove, in one view, how the opening balance became
// the closing balance during the month. This module is the proof
// view only, per customer and for the whole business:
//
//   closing = opening + charges - payments - concessions
//
// in integer cents, so no float drift. Charges are the bills raised
// in the month, payments are the cash received in the month, and
// concessions are the waivers applied through their existing paths
// (Plan K correction, concession path, and the other bill-field
// credits Plan P already displays). Every line traces to its source
// record by id, so Saad or the owner can walk one line at a time
// from last month to this month.
//
// The fences, stated plainly:
//   - Read-only. The module composes figures from caller-supplied
//     lines; it creates no new calculation of its own and never
//     rewrites any figure. It holds no bill, payment, concession,
//     or Waada field of its own: only amounts, source ids, and
//     labels the caller supplies.
//   - A roll-forward that does not reconcile shows the difference
//     plainly instead of forcing agreement. The computed closing
//     is never overwritten with the reported closing.
//   - An unusable figure (blank, boolean, negative where a total
//     cannot be negative, or non-finite) is counted and named,
//     never zero-filled: a missing amount is not a zero amount.
//   - Months are strict YYYY-MM. Inputs are never mutated, and
//     the module never reads storage, the clock, or the network.


function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(value.normalize('NFKC')).trim();
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text);
  const plain = /^-?\d+(\.\d+)?$/.test(text);
  if (!grouped && !plain) return null;
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 && (negative || n >= 0) ? n : null;
}
function plainCents(value, opts) {
  const n = plainNumber(value, opts);
  return n === null || !Number.isInteger(n) ? null : n;
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
function foldMonth(value) {
  return typeof value === 'string' ? foldDigits(value.normalize('NFKC')).trim() : '';
}
function cleanRollText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return stripBidi(String(value).normalize('NFKC')).trim();
}

/** Strict YYYY-MM month key, or false. Urdu/Arabic digits read. */
export function validRollMonth(value) {
  return MONTH_RE.test(foldMonth(value));
}

/**
 * Amount to integer cents, or null when unusable. Booleans, blanks,
 * null, undefined, and non-finite values are unusable — never zero.
 * Negative amounts are unusable for opening, reported closing, and
 * charge lines (a balance or a bill raised cannot be negative);
 * payment and concession lines are non-negative by the same rule,
 * since a negative payment or waiver is a correction, not a line.
 */
export function toRollCents(value) {
  const n = plainNumber(value);
  return n === null ? null : Math.round(n * 100);
}

const rupeesOf = (cents) => (cents === null ? null : cents / 100);

/** Line kinds, in roll-forward order. */
export const ROLL_LINE_KINDS = Object.freeze(['charge', 'payment', 'concession']);

/**
 * Normalise one caller-supplied line. Returns null when the line
 * carries no source id or no label — a line that cannot be traced
 * to its source record is not a line at all. An unusable amount
 * stays null on the line and is counted by the builder, never
 * zero-filled.
 */
export function normalizeRollLine(line, kind) {
  if (!line || typeof line !== 'object') return null;
  const sourceId = cleanRollText(line.sourceId);
  const label = cleanRollText(line.label);
  if (!sourceId || !label || !ROLL_LINE_KINDS.includes(kind)) return null;
  return { sourceId, label, kind, amountCents: toRollCents(line.amount) };
}

function normalizeLines(lines, kind) {
  if (!Array.isArray(lines)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of lines) {
    const line = normalizeRollLine(raw, kind);
    if (!line) continue;
    // Exact duplicate line counted once; same bill with a different
    // component label (package / late fee) is a different line.
    const key = `${line.kind}::${line.sourceId}::${line.label}::${line.amountCents}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

function sumLines(lines) {
  return lines.reduce((total, line) => total + (line.amountCents ?? 0), 0);
}

/**
 * One customer's roll-forward for one month. Returns null for a
 * missing customer id or an invalid month. The caller supplies the
 * opening balance, the three line groups, and (when the app has
 * one) the independently reported closing balance to check against.
 * When no reported closing is supplied, reconciles is null: the
 * computed closing stands on its own and is never claimed checked.
 */
export function buildCustomerRollForward(input) {
  if (!input || typeof input !== 'object') return null;
  const customerId = cleanRollText(input.customerId);
  if (customerId === '') return null;
  if (!validRollMonth(input.month)) return null;
  const month = foldMonth(input.month);
  const customerName = cleanRollText(input.customerName) || customerId;
  const mohalla = cleanRollText(input.mohalla);

  const charges = normalizeLines(input.charges, 'charge');
  const payments = normalizeLines(input.payments, 'payment');
  const concessions = normalizeLines(input.concessions, 'concession');
  const allLines = [...charges, ...payments, ...concessions];
  const unusableLines = allLines.filter((line) => line.amountCents === null);

  const openingCents = toRollCents(input.opening);
  const reportedCents = input.reportedClosing === undefined ? null : toRollCents(input.reportedClosing);
  // A group total is null when any of its lines is unusable: a partial
  // sum presented as a total would hide the missing amount.
  const groupTotal = (lines) => (lines.some((line) => line.amountCents === null) ? null : sumLines(lines));
  const chargesCents = groupTotal(charges);
  const paymentsCents = groupTotal(payments);
  const concessionsCents = groupTotal(concessions);
  const computedCents = openingCents === null || unusableLines.length > 0
    ? null
    : openingCents + chargesCents - paymentsCents - concessionsCents;
  const reconciles = computedCents === null || reportedCents === null
    ? null
    : computedCents === reportedCents;
  const differenceCents = reconciles === false ? computedCents - reportedCents : null;
  const status = reconciles === true ? 'reconciles'
    : reconciles === false ? 'difference' : 'uncheckable';

  return {
    customerId: String(customerId),
    customerName,
    mohalla,
    month,
    opening: rupeesOf(openingCents),
    openingCents,
    charges,
    payments,
    concessions,
    chargesTotal: rupeesOf(chargesCents),
    chargesCents,
    paymentsTotal: rupeesOf(paymentsCents),
    paymentsCents,
    concessionsTotal: rupeesOf(concessionsCents),
    concessionsCents,
    computedClosing: rupeesOf(computedCents),
    computedCents,
    reportedClosing: rupeesOf(reportedCents),
    reportedCents,
    reconciles,
    difference: rupeesOf(differenceCents),
    differenceCents,
    unusableLines: unusableLines.map((line) => ({ sourceId: line.sourceId, label: line.label, kind: line.kind })),
    status,
  };
}

/**
 * Whole-business totals over per-customer rows. Totals reconcile
 * only when every row reconciles; a single differing row makes the
 * total differ, and the summed difference is shown plainly. Rows
 * that are uncheckable keep the total uncheckable, never forced.
 */
export function buildRollForwardTotals(rows) {
  const byCustomerMonth = new Map();
  for (const row of Array.isArray(rows) ? rows.filter((r) => r && typeof r === 'object') : []) {
    if (!row || typeof row !== 'object' || row.archived === true) continue;
    const key = row.customerId !== undefined && row.month !== undefined
      ? `${cleanRollText(row.customerId)}::${foldMonth(row.month)}` : Symbol();
    byCustomerMonth.set(key, row);
  }
  const list = [...byCustomerMonth.values()];
  // A totals component is null when any row lacks it: summing over a
  // missing figure would silently zero-fill it.
  const sumOrNull = (key) => (list.length > 0 && list.every((row) => Number.isFinite(row[key]))
    ? list.reduce((total, row) => total + row[key], 0) : null);
  const sum = (key) => sumOrNull(key) ?? 0;
  const allUsable = list.length > 0 && list.every((row) => Number.isFinite(row.computedCents));
  const computedCents = allUsable ? sum('computedCents') : null;
  const reportedCents = sumOrNull('reportedCents');
  const reconciles = computedCents === null || reportedCents === null
    ? null
    : computedCents === reportedCents;
  const differenceCents = reconciles === false ? computedCents - reportedCents : null;
  return {
    customerCount: list.length,
    reconcilingCount: list.filter((row) => row.reconciles === true).length,
    differingCount: list.filter((row) => row.reconciles === false).length,
    uncheckableCount: list.filter((row) => row.reconciles !== true && row.reconciles !== false).length,
    opening: rupeesOf(sumOrNull('openingCents')),
    openingCents: sumOrNull('openingCents'),
    chargesTotal: rupeesOf(sumOrNull('chargesCents')),
    chargesCents: sumOrNull('chargesCents'),
    paymentsTotal: rupeesOf(sumOrNull('paymentsCents')),
    paymentsCents: sumOrNull('paymentsCents'),
    concessionsTotal: rupeesOf(sumOrNull('concessionsCents')),
    concessionsCents: sumOrNull('concessionsCents'),
    computedClosing: rupeesOf(computedCents),
    computedCents,
    reportedClosing: rupeesOf(reportedCents),
    reportedCents,
    reconciles,
    difference: rupeesOf(differenceCents),
    differenceCents,
    status: reconciles === true ? 'reconciles' : reconciles === false ? 'difference' : 'uncheckable',
  };
}

/** Plain-words summary of one row or of the whole-business totals. */
export function rollForwardSummaryText(view) {
  if (!view || typeof view !== 'object') return '';
  // Owner 5-part fix: whole-rupee amounts print without decimals and
  // with thousands grouping (Rs. 6,000, not Rs. 6000.00); a fractional
  // amount keeps up to two decimals. Null stays "not recorded", never 0.
  const money = (cents) => (!Number.isFinite(cents) ? 'not recorded' : `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);
  const head = view.customerName
    ? `${view.customerName} — ${view.month}`
    : `All customers${view.month ? ` — ${view.month}` : ''} — ${view.customerCount} customer${view.customerCount === 1 ? '' : 's'}`;
  const proof = `${head}: opening ${money(view.openingCents)} + charges ${money(view.chargesCents)} - payments ${money(view.paymentsCents)} - concessions ${money(view.concessionsCents)} = computed closing ${money(view.computedCents)}.`;
  if (view.reconciles === true) return `${proof} Reported closing ${money(view.reportedCents)} matches.`;
  if (view.reconciles === false) {
    return `${proof} Reported closing ${money(view.reportedCents)} differs by ${money(view.differenceCents)} — the difference is shown, not forced away.`;
  }
  const unusable = (view.unusableLines ?? []).length;
  return `${proof} No independent closing to check against${unusable ? `, and ${unusable} unusable line${unusable === 1 ? '' : 's'}` : ''}.`;
}

/**
 * Totals-view reconciliation grid: the same six figures as
 * rollForwardSummaryText, as 2x3 stat boxes instead of one long
 * sentence. Totals view only — the per-customer sentence stays a
 * sentence. Null is never 0 ("Not recorded"); a differing total
 * shows its difference plainly in the sixth box, never forced away.
 */
export function rollForwardEquationHtml(view) {
  if (!view || typeof view !== 'object') return '';
  const money = (cents) => (!Number.isFinite(cents) ? 'Not recorded' : `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);
  const reported = view.reconciles === true ? `${money(view.reportedCents)} ✓`
    : view.reconciles === false ? `${money(view.reportedCents)} · Δ ${money(view.differenceCents)}`
    : 'Not recorded';
  const box = (label, value) => `<div class="ds-stat-box"><span class="ds-stat-box__label">${label}</span><span class="ds-stat-box__value">${value}</span></div>`;
  return `<div class="roll-forward-equation" role="status">`
    + box('Opening', money(view.openingCents))
    + box('+ Charges', money(view.chargesCents))
    + box('− Payments', money(view.paymentsCents))
    + box('− Concessions', money(view.concessionsCents))
    + box('= Computed', money(view.computedCents))
    + box('Reported', reported)
    + `</div>`;
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const moneyCell = (cents) => (!Number.isFinite(cents) ? 'Not recorded' : `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);

function rollLinesHtml(lines, title) {
  const safe = Array.isArray(lines) ? lines.filter((line) => line && typeof line === 'object') : [];
  if (!safe.length) return '';
  const rows = safe.map((line) => `<tr><td>${escapeHtml(line.label)}</td><td>${escapeHtml(line.sourceId)}</td><td>${moneyCell(line.amountCents)}</td></tr>`).join('');
  return `<p class="ds-note-text ds-note-text--title"><strong>${escapeHtml(title)}</strong></p><div class="table-scroll"><table class="data-table"><thead><tr><th>Line</th><th>Source record</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Detail table for one customer's roll-forward, every line traced. */
export function rollForwardHtml(row) {
  if (!row || typeof row !== 'object') return '';
  const statusText = row.reconciles === true ? 'Reconciles — computed and reported closing match.'
    : row.reconciles === false ? `Does NOT reconcile — difference ${moneyCell(row.differenceCents)} shown plainly, not forced away.`
    : 'Uncheckable — no independent closing supplied, or a figure is unusable.';
  const unusableNote = (row.unusableLines ?? []).length
    ? `<p class="ds-note-text">Unusable amounts (counted, never zero-filled): ${escapeHtml(row.unusableLines.map((line) => `${line.label} (${line.sourceId})`).join(', '))}.</p>`
    : '';
  return `<p class="ds-note-text">${escapeHtml(rollForwardSummaryText(row))}</p>`
    + `<p class="ds-note-text"><strong>${escapeHtml(statusText)}</strong></p>`
    + unusableNote
    + rollLinesHtml(row.charges, 'Charges — bills raised this month')
    + rollLinesHtml(row.payments, 'Payments — cash received this month')
    + rollLinesHtml(row.concessions, 'Concessions and waivers — existing paths only');
}

/** Summary table over per-customer rows. */
export function rollForwardTableHtml(rows) {
  const list = Array.isArray(rows) ? rows.filter((row) => row && typeof row === 'object') : [];
  if (!list.length) return '<p class="ds-note-text">No roll-forward rows for this month.</p>';
  const body = list.map((row) => `<tr><td>${escapeHtml(row.customerName)}</td><td>${escapeHtml(row.mohalla || 'Not recorded')}</td><td>${moneyCell(row.openingCents)}</td><td>${moneyCell(row.chargesCents)}</td><td>${moneyCell(row.paymentsCents)}</td><td>${moneyCell(row.concessionsCents)}</td><td>${moneyCell(row.computedCents)}</td><td>${moneyCell(row.reportedCents)}</td><td>${row.reconciles === true ? '<span class="report-status report-status-paid">✓ Match</span>' : row.reconciles === false ? `<span class="report-status report-status-partial">Differs ${moneyCell(row.differenceCents)}</span>` : '<span class="report-status report-status-not-set">Uncheckable</span>'}</td></tr>`).join('');
  // Owner 5-part fix: the nine-column table scrolls inside its own
  // card on a phone instead of clipping the columns after Charges.
  // Area Analytics polish: short headers (Paid / Computed / Reported /
  // Status) + the Matches pill keep the table readable at phone width.
  return `<div class="table-scroll"><table class="data-table roll-forward-table"><thead><tr><th>Customer</th><th>Mohalla</th><th>Opening</th><th>Charges</th><th>Paid</th><th>Concessions</th><th>Computed</th><th>Reported</th><th>Status</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

const csvCell = (value) => {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** CSV over per-customer rows, one row per customer plus a totals row. */
export function rollForwardCsv(rows, totals) {
  const lines = [['Customer', 'Mohalla', 'Month', 'Opening', 'Charges', 'Payments', 'Concessions', 'Computed closing', 'Reported closing', 'Reconciles', 'Difference'].map(csvCell).join(',')];
  for (const row of Array.isArray(rows) ? rows : []) {
    lines.push([row.customerName, row.mohalla || '', row.month, row.opening ?? '', row.chargesTotal ?? '', row.paymentsTotal ?? '', row.concessionsTotal ?? '', row.computedClosing ?? '', row.reportedClosing ?? '', row.reconciles === null ? 'uncheckable' : String(row.reconciles), row.difference ?? ''].map(csvCell).join(','));
  }
  if (totals) {
    lines.push(['TOTAL', '', totals.month ?? '', totals.opening ?? '', totals.chargesTotal ?? '', totals.paymentsTotal ?? '', totals.concessionsTotal ?? '', totals.computedClosing ?? '', totals.reportedClosing ?? '', totals.reconciles === null ? 'uncheckable' : String(totals.reconciles), totals.difference ?? ''].map(csvCell).join(','));
  }
  return lines.join('\n');
}

/** Export filename for a month's roll-forward. */
export function rollForwardFilename(month) {
  return validRollMonth(month) ? `balance-roll-forward-${foldMonth(month)}.csv` : 'balance-roll-forward.csv';
}
