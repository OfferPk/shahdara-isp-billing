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
  // Currency words (Rs. 1,000 / 1000 PKR), a leading + and the
  // unicode minus are the same money typed another way; grouping
  // rules below still refuse malformed figures outright.
  const text = foldDigits(value.normalize('NFKC')).replace(/\u066C/g, ',').replace(/\u066B/g, '.').replace(/\u2212/g, '-').trim()
    .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '').replace(/^\+(?=\d)/, '');
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) || /^-?\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/.test(text);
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
  // Dot/slash months (2026.11) and a full date (2026-11-01) name the
  // same month; canonical form is YYYY-MM, impossible days refused.
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})[-/.](\d{2})(?:[-/.](\d{2}))?$/.exec(foldDigits(value.normalize('NFKC')).trim());
  if (!match) return '';
  const [year, month, day] = [Number(match[1]), Number(match[2]), match[3] === undefined ? 1 : Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${match[1]}-${match[2]}`;
}
function cleanRollText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return stripBidi(String(value).normalize('NFKC')).replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim();
}
function safeGet(obj, key) { try { return obj ? obj[key] : undefined; } catch { return undefined; } }
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', 'nil', '?', 'not recorded', 'not available', 'not set', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholder(text) {
  // Punctuated placeholders ((unknown), [n/a], unknown!, نامعلوم۔)
  // are the same placeholder wearing punctuation; strip the wrapping
  // before the set lookup so none slips through as a real identity.
  const raw = String(text).toLowerCase().trim();
  if (PLACEHOLDERS.has(raw)) return true;
  const cleaned = raw.replace(/\u0640/g, '').replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ').trim();
  return PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'));
}
function canonicalKey(text) {
  // Tatweel and a trailing dot cannot split one record into two.
  return foldDigits(String(text).normalize('NFKC')).toLowerCase().replace(/\u0640/g, '').replace(/\s+/g, '').replace(/\.+$/, '').replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}
function flagOn(value) { return value === true || value === 1 || (typeof value === 'string' && ['true', 'yes', 'on', '1', 'haan', 'ہاں', 'جی ہاں'].includes(value.trim().toLowerCase().replace(/[.!,]+$/, ''))); }
function isGone(value) {
  if (!value || typeof value !== 'object') return false;
  for (const key of ['deleted', 'archived', 'voided', 'cancelled', 'canceled', 'removed']) if (flagOn(safeGet(value, key))) return true;
  // Both fields are read: a live-looking status must never hide a
  // deleted state behind it (and the other way round).
  for (const key of ['status', 'state']) {
    const word = cleanRollText(safeGet(value, key)).toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    if (['deleted', 'cancelled', 'canceled', 'void', 'voided', 'archived', 'removed', 'trashed', 'opted out', 'inactive'].includes(word)) return true;
    if (cleanRollText(safeGet(value, key)) === 'حذف') return true;
  }
  return false;
}
function safeCents(value) { return Number.isSafeInteger(value) ? value : null; }


/** Strict YYYY-MM month key, or false. Urdu/Arabic digits read. */
export function validRollMonth(value) {
  const month = foldMonth(value);
  return MONTH_RE.test(month) && Number(month.slice(0, 4)) >= 1000;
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
  if (n === null || Math.abs(n * 100 - Math.round(n * 100)) > 1e-9) return null;
  return Math.round(n * 100);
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
  if (!line || typeof line !== 'object' || Array.isArray(line) || isGone(line)) return null;
  const sourceId = cleanRollText(safeGet(line, 'sourceId'));
  const label = cleanRollText(safeGet(line, 'label'));
  if (isPlaceholder(sourceId) || isPlaceholder(label) || !ROLL_LINE_KINDS.includes(kind)) return null;
  const cents = plainCents(safeGet(line, 'amountCents'));
  return { sourceId, label, kind, amountCents: cents !== null ? cents : toRollCents(safeGet(line, 'amount')) };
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
    const key = `${line.kind}::${canonicalKey(line.sourceId)}::${canonicalKey(line.label)}::${line.amountCents}`;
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
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const customerId = cleanRollText(safeGet(input, 'customerId'));
  if (isPlaceholder(customerId)) return null;
  if (!validRollMonth(safeGet(input, 'month'))) return null;
  const month = foldMonth(safeGet(input, 'month'));
  const rawName = cleanRollText(safeGet(input, 'customerName'));
  const customerName = isPlaceholder(rawName) ? customerId : rawName;
  const mohalla = isPlaceholder(cleanRollText(safeGet(input, 'mohalla'))) ? '' : cleanRollText(safeGet(input, 'mohalla'));

  const charges = normalizeLines(safeGet(input, 'charges'), 'charge');
  const payments = normalizeLines(safeGet(input, 'payments'), 'payment');
  const concessions = normalizeLines(safeGet(input, 'concessions'), 'concession');
  const allLines = [...charges, ...payments, ...concessions];
  const unusableLines = allLines.filter((line) => line.amountCents === null);

  // Cents fields (openingCents/reportedClosingCents, the shape rows
  // themselves carry) read as-is; rupee fields convert exactly once.
  const openingCentsField = plainCents(safeGet(input, 'openingCents'));
  const openingCents = openingCentsField !== null ? openingCentsField : toRollCents(safeGet(input, 'opening'));
  const reportedCentsField = plainCents(safeGet(input, 'reportedClosingCents'));
  const reportedCents = reportedCentsField !== null ? reportedCentsField
    : safeGet(input, 'reportedClosing') === undefined ? null : toRollCents(safeGet(input, 'reportedClosing'));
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
    if (!row || typeof row !== 'object' || isGone(row)) continue;
    const customerId = cleanRollText(safeGet(row, 'customerId'));
    // A row with no real customer or month is not a customer row;
    // counting it would inflate the whole-business count.
    if (isPlaceholder(customerId) || !validRollMonth(safeGet(row, 'month'))) continue;
    const key = `${canonicalKey(customerId)}::${foldMonth(safeGet(row, 'month'))}`;
    byCustomerMonth.delete(key); // last duplicate wins, at last position
    byCustomerMonth.set(key, row);
  }
  const list = [...byCustomerMonth.values()];
  // A totals component is null when any row lacks it: summing over a
  // missing figure would silently zero-fill it.
  const sumOrNull = (key) => {
    if (!list.length || !list.every((row) => safeCents(safeGet(row, key)) !== null)) return null;
    const total = list.reduce((acc, row) => acc + safeGet(row, key), 0);
    return Number.isSafeInteger(total) ? total : null;
  };
  const sum = (key) => sumOrNull(key) ?? 0;
  const allUsable = list.length > 0 && list.every((row) => safeCents(safeGet(row, 'computedCents')) !== null);
  const computedCents = allUsable ? sum('computedCents') : null;
  const reportedCents = sumOrNull('reportedCents');
  const reconciles = computedCents === null || reportedCents === null
    ? null
    : computedCents === reportedCents;
  const differenceCents = reconciles === false ? computedCents - reportedCents : null;
  return {
    customerCount: list.length,
    reconcilingCount: list.filter((row) => safeGet(row, 'reconciles') === true).length,
    differingCount: list.filter((row) => safeGet(row, 'reconciles') === false).length,
    uncheckableCount: list.filter((row) => safeGet(row, 'reconciles') !== true && safeGet(row, 'reconciles') !== false).length,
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
  const money = (cents) => (safeCents(cents) === null ? 'not recorded' : `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);
  const name = cleanRollText(safeGet(view, 'customerName'));
  const month = validRollMonth(safeGet(view, 'month')) ? foldMonth(safeGet(view, 'month')) : '';
  const count = Number.isSafeInteger(safeGet(view, 'customerCount')) && safeGet(view, 'customerCount') >= 0 ? safeGet(view, 'customerCount') : 0;
  const head = name && !isPlaceholder(name)
    ? `${name}${month ? ` — ${month}` : ''}`
    : `All customers${month ? ` — ${month}` : ''} — ${count} customer${count === 1 ? '' : 's'}`;
  const proof = `${head}: opening ${money(safeGet(view, 'openingCents'))} + charges ${money(safeGet(view, 'chargesCents'))} - payments ${money(safeGet(view, 'paymentsCents'))} - concessions ${money(safeGet(view, 'concessionsCents'))} = computed closing ${money(safeGet(view, 'computedCents'))}.`;
  if (safeGet(view, 'reconciles') === true) return `${proof} Reported closing ${money(safeGet(view, 'reportedCents'))} matches.`;
  if (safeGet(view, 'reconciles') === false) {
    return `${proof} Reported closing ${money(safeGet(view, 'reportedCents'))} differs by ${money(safeGet(view, 'differenceCents'))} — the difference is shown, not forced away.`;
  }
  const unusable = Array.isArray(safeGet(view, 'unusableLines')) ? safeGet(view, 'unusableLines').length : 0;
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
  const money = (cents) => (safeCents(cents) === null ? 'Not recorded' : `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);
  const reported = safeGet(view, 'reconciles') === true ? `${money(safeGet(view, 'reportedCents'))} ✓`
    : safeGet(view, 'reconciles') === false ? `${money(safeGet(view, 'reportedCents'))} · Δ ${money(safeGet(view, 'differenceCents'))}`
    : 'Not recorded';
  const box = (label, value) => `<div class="ds-stat-box"><span class="ds-stat-box__label">${label}</span><span class="ds-stat-box__value">${value}</span></div>`;
  return `<div class="roll-forward-equation" role="status">`
    + box('Opening', money(safeGet(view, 'openingCents')))
    + box('+ Charges', money(safeGet(view, 'chargesCents')))
    + box('− Payments', money(safeGet(view, 'paymentsCents')))
    + box('− Concessions', money(safeGet(view, 'concessionsCents')))
    + box('= Computed', money(safeGet(view, 'computedCents')))
    + box('Reported', reported)
    + `</div>`;
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const moneyCell = (cents) => (safeCents(cents) === null ? 'Not recorded' : `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);

function rollLinesHtml(lines, title) {
  const safe = Array.isArray(lines) ? lines.filter((line) => line && typeof line === 'object') : [];
  if (!safe.length) return '';
  const rows = safe.map((line) => `<tr><td>${escapeHtml(cleanRollText(safeGet(line, 'label')))}</td><td>${escapeHtml(cleanRollText(safeGet(line, 'sourceId')))}</td><td>${moneyCell(safeGet(line, 'amountCents'))}</td></tr>`).join('');
  return `<p class="ds-note-text ds-note-text--title"><strong>${escapeHtml(title)}</strong></p><div class="table-scroll"><table class="data-table"><thead><tr><th>Line</th><th>Source record</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Detail table for one customer's roll-forward, every line traced. */
export function rollForwardHtml(row) {
  if (!row || typeof row !== 'object') return '';
  const statusText = safeGet(row, 'reconciles') === true ? 'Reconciles — computed and reported closing match.'
    : safeGet(row, 'reconciles') === false ? `Does NOT reconcile — difference ${moneyCell(safeGet(row, 'differenceCents'))} shown plainly, not forced away.`
    : 'Uncheckable — no independent closing supplied, or a figure is unusable.';
  const unusableList = Array.isArray(safeGet(row, 'unusableLines')) ? safeGet(row, 'unusableLines').filter((line) => line && typeof line === 'object') : [];
  const unusableNote = unusableList.length
    ? `<p class="ds-note-text">Unusable amounts (counted, never zero-filled): ${escapeHtml(unusableList.map((line) => `${cleanRollText(safeGet(line, 'label'))} (${cleanRollText(safeGet(line, 'sourceId'))})`).join(', '))}.</p>`
    : '';
  return `<p class="ds-note-text">${escapeHtml(rollForwardSummaryText(row))}</p>`
    + `<p class="ds-note-text"><strong>${escapeHtml(statusText)}</strong></p>`
    + unusableNote
    + rollLinesHtml(safeGet(row, 'charges'), 'Charges — bills raised this month')
    + rollLinesHtml(safeGet(row, 'payments'), 'Payments — cash received this month')
    + rollLinesHtml(safeGet(row, 'concessions'), 'Concessions and waivers — existing paths only');
}

/** Summary table over per-customer rows. */
export function rollForwardTableHtml(rows) {
  const list = Array.isArray(rows) ? rows.filter((row) => row && typeof row === 'object') : [];
  if (!list.length) return '<p class="ds-note-text">No roll-forward rows for this month.</p>';
  const body = list.map((row) => `<tr><td>${escapeHtml(cleanRollText(safeGet(row, 'customerName')))}</td><td>${escapeHtml(cleanRollText(safeGet(row, 'mohalla')) || 'Not recorded')}</td><td>${moneyCell(safeGet(row, 'openingCents'))}</td><td>${moneyCell(safeGet(row, 'chargesCents'))}</td><td>${moneyCell(safeGet(row, 'paymentsCents'))}</td><td>${moneyCell(safeGet(row, 'concessionsCents'))}</td><td>${moneyCell(safeGet(row, 'computedCents'))}</td><td>${moneyCell(safeGet(row, 'reportedCents'))}</td><td>${safeGet(row, 'reconciles') === true ? '<span class="report-status report-status-paid">✓ Match</span>' : safeGet(row, 'reconciles') === false ? `<span class="report-status report-status-partial">Differs ${moneyCell(safeGet(row, 'differenceCents'))}</span>` : '<span class="report-status report-status-not-set">Uncheckable</span>'}</td></tr>`).join('');
  // Owner 5-part fix: the nine-column table scrolls inside its own
  // card on a phone instead of clipping the columns after Charges.
  // Area Analytics polish: short headers (Paid / Computed / Reported /
  // Status) + the Matches pill keep the table readable at phone width.
  return `<div class="table-scroll"><table class="data-table roll-forward-table"><thead><tr><th>Customer</th><th>Mohalla</th><th>Opening</th><th>Charges</th><th>Paid</th><th>Concessions</th><th>Computed</th><th>Reported</th><th>Status</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

const csvCell = (value) => {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@|%]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** CSV over per-customer rows, one row per customer plus a totals row. */
export function rollForwardCsv(rows, totals) {
  const lines = [['Customer', 'Mohalla', 'Month', 'Opening', 'Charges', 'Payments', 'Concessions', 'Computed closing', 'Reported closing', 'Reconciles', 'Difference'].map(csvCell).join(',')];
  // Fractional cents have no exact rupee figure; blank, never print 1.005.
  const num = (row, key) => { const v = safeGet(row, key); return Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-9 ? v : ''; };
  const rec = (row) => (safeGet(row, 'reconciles') === true ? 'true' : safeGet(row, 'reconciles') === false ? 'false' : 'uncheckable');
  const csvText = (row, key) => { const v = safeGet(row, key); return (typeof v === 'string' || typeof v === 'number') ? stripBidi(String(v)) : ''; };
  for (const row of (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === 'object')) {
    lines.push([csvText(row, 'customerName'), csvText(row, 'mohalla'), validRollMonth(safeGet(row, 'month')) ? foldMonth(safeGet(row, 'month')) : '', num(row, 'opening'), num(row, 'chargesTotal'), num(row, 'paymentsTotal'), num(row, 'concessionsTotal'), num(row, 'computedClosing'), num(row, 'reportedClosing'), rec(row), num(row, 'difference')].map(csvCell).join(','));
  }
  if (totals && typeof totals === 'object') {
    lines.push(['TOTAL', '', validRollMonth(safeGet(totals, 'month')) ? foldMonth(safeGet(totals, 'month')) : '', num(totals, 'opening'), num(totals, 'chargesTotal'), num(totals, 'paymentsTotal'), num(totals, 'concessionsTotal'), num(totals, 'computedClosing'), num(totals, 'reportedClosing'), rec(totals), num(totals, 'difference')].map(csvCell).join(','));
  }
  return lines.join('\n');
}

/** Export filename for a month's roll-forward. */
export function rollForwardFilename(month) {
  return validRollMonth(month) ? `balance-roll-forward-${foldMonth(month)}.csv` : 'balance-roll-forward.csv';
}
