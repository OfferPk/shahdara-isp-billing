// Plan 410 — History printed statement per customer.
//
// Some customers want a paper statement of their history, but the
// only statement is a WhatsApp draft, which does not help a customer
// without a phone in hand. This module adds only the missing piece:
// one printable history statement per customer — customer details,
// history lines with running balance, totals, print date — printed
// from the history view. It prints only and changes nothing: it
// reads the entries the history list already composed, in the same
// order, and writes to no store. The statement follows the same
// shown rows as the list, so a filter that hides a row hides it
// from the paper too. Every figure matches the on-screen history:
// each line carries the entry's own running balance, the amounts
// print in the same shape the list uses, and the totals are the
// same billed, paid and still-owed arithmetic the monthly and
// yearly views use. The print date is supplied by the caller and
// is never invented here: a statement with no usable print date
// is refused, because a shop file without a print date cannot be
// trusted. Inputs are never mutated, and the module never reads
// storage, the clock, or the network.

export const HISTORY_PRINTED_STATEMENT_EMPTY_TEXT = 'No transactions yet';

export const HISTORY_PRINTED_STATEMENT_UNDATED_LABEL = 'date not recorded';

const HISTORY_PRINTED_STATEMENT_TYPE_LABELS = Object.freeze({
  charge: 'Charge',
  payment: 'Payment',
  advance: 'Advance',
  credit: 'Credit',
  refund: 'Refund',
  adjustment: 'Adjustment',
  info: 'Info',
});

const PRINTED_STATEMENT_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapPrintedStatementYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// A strict calendar date: YYYY-MM-DD with a real day in a real
// month, leap years included, so 2028-02-29 prints and 2027-02-29
// never does.
export function isStrictPrintedStatementDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const lastDay = month === 2 && isLeapPrintedStatementYear(year) ? 29 : PRINTED_STATEMENT_DAYS_IN_MONTH[month - 1];
  return day <= lastDay;
}

const PRINTED_STATEMENT_PLACEHOLDERS = new Set(['-', '—', '–', 'n/a', 'na', 'null', 'undefined', 'none']);

function stripPrintedStatementMarks(value) {
  return String(value ?? '').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 15));
}

function cleanPrintedStatementKey(value) {
  return stripPrintedStatementMarks(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

function cleanPrintedStatementText(value) {
  return stripPrintedStatementMarks(value).replace(/\s+/g, ' ').trim();
}

function cleanPrintedStatementField(value) {
  const shown = cleanPrintedStatementText(value);
  return PRINTED_STATEMENT_PLACEHOLDERS.has(shown.toLowerCase()) ? '' : shown;
}

// A missing, boolean or blank figure is not a number, never zero:
// Number(null) is 0 and Number(true) is 1, and both would invent
// an amount out of nothing. This helper is for the totals
// arithmetic only; the display formatter below mirrors the
// on-screen one instead, so the paper matches the screen figure
// for figure.
function finitePrintedStatementCents(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return null;
  const text = typeof value === 'string' ? cleanPrintedStatementField(value) : value;
  if (text === '') return null;
  const amount = Number(text);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount);
}

// Amounts print in the same shape the on-screen history uses:
// no decimals for whole rupees (PKR 1,500), one decimal for a
// paisa remainder (PKR 1,500.5), the minus sign before PKR. A
// figure the list cannot read prints as a bare dash, exactly as the
// list does, so the paper never disagrees with the screen (Sharafat
// 13: the screen prints '—' for a figure that is not a number, so
// the paper must too — PKR 0 would invent money out of nothing).
export function formatPrintedStatementAmount(cents) {
  // Sharafat 13: guard the RAW value before Number() — Number(null)
  // is 0, Number('') is 0 and Number(true) is 1. Same guard shape
  // as finitePrintedStatementCents above and formatHistoryAmount.
  const amount = finitePrintedStatementCents(cents);
  if (amount === null) return '—';
  const sign = amount < 0 ? '-' : '';
  const text = (Math.abs(amount) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${sign}PKR ${text}`;
}

// The running-balance note, in the same plain words the list
// uses: what is still owed, what stands as credit, or settled.
export function historyPrintedStatementBalanceNote(balanceCents) {
  const balance = finitePrintedStatementCents(balanceCents);
  if (balance === null || balance === 0) return 'Settled';
  if (balance > 0) return `Still owed ${formatPrintedStatementAmount(balance)}`;
  return `Credit ${formatPrintedStatementAmount(-balance)}`;
}

// The type label the list shows, with a voided entry marked
// plainly so the paper never hides that the payment was voided.
// An unknown type reads as a payment, never a guessed type.
export function historyPrintedStatementTypeLabel(type, voided) {
  const key = cleanPrintedStatementKey(type);
  const label = Object.prototype.hasOwnProperty.call(HISTORY_PRINTED_STATEMENT_TYPE_LABELS, key)
    ? HISTORY_PRINTED_STATEMENT_TYPE_LABELS[key] : 'Payment';
  return voided === true ? `${label} (voided)` : label;
}

// The running-balance movement of one entry: charges and refunds
// add to what is owed; payments, advances and adjustments reduce
// it. A credit from an overpayment is already counted inside its
// source payment, so it moves nothing; a credit from an approved
// adjustment reduces what is owed. A voided entry is listed but
// moves nothing. A missing or non-finite amount is not a number,
// never zero-filled into a movement: it moves nothing.
export function historyPrintedStatementDelta(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  if (entry.voided === true) return 0;
  const amountCents = finitePrintedStatementCents(entry.amountCents);
  if (amountCents === null) return 0;
  const type = cleanPrintedStatementKey(entry.type);
  if (type === 'charge' || type === 'refund') return amountCents;
  if (type === 'payment' || type === 'advance' || type === 'adjustment') return -amountCents;
  if (type === 'credit') {
    return cleanPrintedStatementKey(entry.source) === 'adjustment' ? -amountCents : 0;
  }
  return 0;
}

function isPrintedStatementPayment(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.voided === true) return false;
  const type = cleanPrintedStatementKey(entry.type);
  return type === 'payment' || type === 'advance';
}

// The totals of the entries given: billed is what increased what
// is owed, paid is what reduced it, still owed is billed minus
// paid, and the payment count is the non-voided payments and
// advances. On the full list the still-owed figure is the last
// entry's own running balance; on a filtered view it is the
// shown rows' own total.
export function historyPrintedStatementTotals(entries) {
  const totals = {
    entryCount: 0,
    billedCents: 0,
    paidCents: 0,
    stillOwedCents: 0,
    paymentCount: 0,
  };
  if (!Array.isArray(entries)) return totals;
  totals.entryCount = entries.length;
  for (const entry of entries) {
    const delta = historyPrintedStatementDelta(entry);
    if (delta > 0) totals.billedCents += delta;
    if (delta < 0) totals.paidCents += -delta;
    if (isPrintedStatementPayment(entry)) totals.paymentCount += 1;
  }
  totals.stillOwedCents = totals.billedCents - totals.paidCents;
  return totals;
}

// One plain-text line for one entry: date, type, amount, and the
// running balance after it — the same four facts the list shows
// for that entry.
export function historyPrintedStatementLineText(entry) {
  if (!entry || typeof entry !== 'object') {
    return `${HISTORY_PRINTED_STATEMENT_UNDATED_LABEL} · Payment · PKR 0 · Balance PKR 0`;
  }
  const date = entry.date ? cleanPrintedStatementText(entry.date) : HISTORY_PRINTED_STATEMENT_UNDATED_LABEL;
  const label = historyPrintedStatementTypeLabel(entry.type, entry.voided);
  const amount = formatPrintedStatementAmount(entry.amountCents);
  const balance = formatPrintedStatementAmount(entry.runningBalanceCents);
  return `${date} · ${label} · ${amount} · Balance ${balance}`;
}

// One plain-text summary of a totals object, in the same plain
// words the list uses for its running note.
export function historyPrintedStatementSummaryText(totals) {
  if (!totals || typeof totals !== 'object') return HISTORY_PRINTED_STATEMENT_EMPTY_TEXT;
  const count = totals.entryCount === 1 ? '1 entry' : `${totals.entryCount} entries`;
  const payments = totals.paymentCount === 1 ? '1 payment' : `${totals.paymentCount} payments`;
  return `${count} · Billed ${formatPrintedStatementAmount(totals.billedCents)} · Paid ${formatPrintedStatementAmount(totals.paidCents)} · ${historyPrintedStatementBalanceNote(totals.stillOwedCents)} · ${payments}`;
}

function escapePrintedStatementHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The table rows for the entries given, in the order given: the
// caller passes the shown rows, so the paper matches the on-screen
// history exactly. The input entries are never mutated and never
// reordered. A missing entry is an undated payment row, never a
// crash.
export function historyPrintedStatementRowsHtml(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  return entries.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      return `<tr><td>${escapePrintedStatementHtml(HISTORY_PRINTED_STATEMENT_UNDATED_LABEL)}</td><td>Payment</td><td class="num">PKR 0</td><td></td><td></td><td class="num">PKR 0</td></tr>`;
    }
    const date = entry.date ? cleanPrintedStatementText(entry.date) : HISTORY_PRINTED_STATEMENT_UNDATED_LABEL;
    const label = historyPrintedStatementTypeLabel(entry.type, entry.voided);
    // Detailed Statement (Chief 2026-12-20): Payment Method saaf
    // (Easypaisa jo ho wohi), Txn ID aur Sender chhoti subline par,
    // number/ID LRI/PDI isolate se seedha LTR, ulta kabhi nahi.
    const method = cleanPrintedStatementField(entry.method);
    const txn = cleanPrintedStatementField(entry.transactionId) || cleanPrintedStatementField(entry.ref);
    const sender = cleanPrintedStatementField(entry.sender) || cleanPrintedStatementField(entry.senderLabel);
    const sub = [txn ? `Txn ID: \u2066${escapePrintedStatementHtml(txn)}\u2069` : '', sender ? `Sender: ${escapePrintedStatementHtml(sender)}` : ''].filter(Boolean).join(' · ');
    const methodCell = `${method ? `<strong>${escapePrintedStatementHtml(method)}</strong>` : ''}${sub ? `<div class="sub" dir="ltr">${sub}</div>` : ''}`;
    return `<tr><td>${escapePrintedStatementHtml(date)}</td><td>${escapePrintedStatementHtml(label)}</td><td class="num">${escapePrintedStatementHtml(formatPrintedStatementAmount(entry.amountCents))}</td><td>${methodCell}</td><td dir="ltr"><bdi>${escapePrintedStatementHtml(cleanPrintedStatementField(entry.ref))}</bdi></td><td class="num">${escapePrintedStatementHtml(formatPrintedStatementAmount(entry.runningBalanceCents))}</td></tr>`;
  }).join('');
}

// The whole printable page: customer details, one line per entry
// in the order given, and the totals footer. The page is a
// standalone printable page with its own plain styling, so it
// prints the same from any browser. A statement with no usable
// print date is refused (null), never printed with a guessed
// date. An empty history still prints, with the plain-words
// empty line and zero totals, so the paper never pretends there
// were transactions.
export function buildHistoryPrintedStatementHtml(input = {}) {
  if (!input || typeof input !== 'object') return null;
  const printDate = isStrictPrintedStatementDate(input.printDate) ? input.printDate : '';
  if (!printDate) return null;
  const entries = Array.isArray(input.entries) ? input.entries : [];
  const totals = historyPrintedStatementTotals(entries);
  const name = cleanPrintedStatementField(input.customerName) || 'Customer';
  const number = cleanPrintedStatementField(input.customerNumber);
  const mohalla = cleanPrintedStatementField(input.mohalla);
  const business = cleanPrintedStatementField(input.businessName) || 'Shahdara ISP';
  const rows = historyPrintedStatementRowsHtml(entries);
  const body = rows === ''
    ? `<tr><td colspan="6">${escapePrintedStatementHtml(HISTORY_PRINTED_STATEMENT_EMPTY_TEXT)}</td></tr>`
    : rows;
  // Detailed Statement design (Chief 2026-12-20): Deep Forest +
  // Gold header strip, hisaab cards ki shakl mein, Urdu footer
  // Nastaliq asal script salees spelling, footer clip nahi
  // (padding-bottom + line-height 2.2).
  const owed = totals.stillOwedCents;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>History statement — ${escapePrintedStatementHtml(name)}</title><style>body{font-family:Arial,Helvetica,sans-serif;color:#14201c;background:#f4f7f5;margin:0;padding:0 0 40px}.strip{position:relative;background:#0b3d2e;color:#fff;padding:22px 24px 18px;border-bottom:6px solid #c9a227;text-align:center}.strip h1{font-size:24px;margin:0;letter-spacing:.4px}.strip .muted{color:#d9e8dd;margin:6px 0 0}.pk-flag{position:absolute;top:14px;right:16px;width:66px;height:44px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.35)}@media(max-width:480px){.pk-flag{width:48px;height:32px}.strip h1{font-size:19px;padding:0 56px}}.wrap{padding:18px 24px 0}.card{background:#fff;border:1px solid #d8dee0;border-radius:14px;padding:14px 16px;margin:0 0 14px}.cards{display:flex;gap:12px;flex-wrap:wrap}.cards .card{flex:1 1 140px;margin:0}.card .k{font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:#5a6b64}.card .v{font-size:20px;font-weight:700;margin-top:4px}.owed{color:#dc2626}p{margin:4px 0}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #d8dee0;padding:8px;text-align:left;font-size:13px;vertical-align:top}th{color:#0b3d2e}.num{text-align:right}.sub{font-size:11px;color:#5a6b64;margin-top:2px}tfoot td{font-weight:700}.urdu-footer{font-family:'Noto Nastaliq Urdu','Noto Naskh Arabic',serif;line-height:2.2;text-align:center;color:#0b3d2e;padding:18px 24px 8px;font-size:16px}@media print{body{background:#fff;padding-bottom:24px}.wrap{padding:12px 0 0}}</style></head><body><header class="strip"><svg class="pk-flag" viewBox="0 0 60 40" role="img" aria-label="Pakistan flag"><defs><clipPath id="pkf"><rect width="60" height="40" rx="5"/></clipPath></defs><g clip-path="url(#pkf)"><rect width="60" height="40" fill="#01411c"/><rect width="15" height="40" fill="#ffffff"/><circle cx="37" cy="21" r="12" fill="#ffffff"/><circle cx="42" cy="18.4" r="10.3" fill="#01411c"/><path d="M46.5 6.5l1.7 4.6 4.9.1-3.9 3 1.4 4.7-4.1-2.8-4 2.8 1.3-4.7-3.9-3 4.9-.1z" fill="#ffffff"/></g><rect width="59" height="39" x=".5" y=".5" rx="5" fill="none" stroke="rgba(255,255,255,.85)"/></svg><h1>SHAHDARA FIBER NETWORK</h1><p class="muted">Detailed Statement · Customer history statement · ${escapePrintedStatementHtml(business)}</p></header><main class="wrap"><section class="card"><p><strong>Customer:</strong> ${escapePrintedStatementHtml(name)}</p>${number ? `<p>Customer no: <bdi dir="ltr">${escapePrintedStatementHtml(number)}</bdi></p>` : ''}${mohalla ? `<p>Mohalla: ${escapePrintedStatementHtml(mohalla)}</p>` : ''}<p>Print date: <bdi dir="ltr">${escapePrintedStatementHtml(printDate)}</bdi></p></section><section class="cards"><div class="card"><div class="k">Billed / کل بل</div><div class="v">${escapePrintedStatementHtml(formatPrintedStatementAmount(totals.billedCents))}</div></div><div class="card"><div class="k">Paid / ادا شدہ</div><div class="v">${escapePrintedStatementHtml(formatPrintedStatementAmount(totals.paidCents))}</div></div><div class="card"><div class="k">Balance / بقایا</div><div class="v${owed > 0 ? ' owed' : ''}">${owed === 0 ? 'Settled / مکمل ادا شدہ' : escapePrintedStatementHtml(formatPrintedStatementAmount(owed))}</div></div></section><section class="card"><table><thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Method</th><th>Reference</th><th>Running balance</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="6">Totals — ${escapePrintedStatementHtml(historyPrintedStatementSummaryText(totals))}</td></tr></tfoot></table></section></main><p style="text-align:center;font-weight:700;font-size:17px;margin:18px 16px 0">Computer generated receipt ! Shukriya.</p><footer class="urdu-footer" dir="rtl" lang="ur">شکریہ! برائے مہربانی اس رسید کو سنبھال کر رکھیں۔ کسی اہم معلومات کے لیے ہم سے رابطہ کریں۔</footer></body></html>`;
}

// The button the profile history section shows, beside the CSV
// export. It carries no behaviour itself: the wiring in the app
// attaches the print to it.
export function historyPrintedStatementButtonMarkup() {
  return '<button id="hpsHistoryPrintedStatement" class="secondary-button export-button" type="button">Print history statement</button>';
}
