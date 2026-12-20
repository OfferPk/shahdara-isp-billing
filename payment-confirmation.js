// Plan 13 (Plan 1-100) — Payment confirmation message drafts.
//
// AFTER a payment is recorded, the customer hears back in their own
// language — not only on paper. This module prepares one short
// bilingual confirmation draft per recorded payment (amount, date,
// remaining balance if any), ready to send through the existing
// WhatsApp route, plus a send log. It sends nothing by itself: the
// operator taps Send, the existing WhatsApp route opens with the
// draft prefilled, and only then is the send logged (payment,
// time, channel) in a log that lives apart from every payment
// record. Sending a confirmation advances that log and nothing
// else.
//
// What this module NEVER does, stated plainly:
//   - it never changes a receipt or its delivery status (Plan 5
//     owns receipt delivery: generated / sent / pending / failed);
//     a confirmation is a message draft, not a receipt, and the
//     two are tracked separately — sending a confirmation does
//     not mark a receipt sent, and vice versa;
//   - it never changes a payment total, a bill, or a balance;
//   - it never creates, clears, or changes a Waada promise —
//     Waada clearing stays exactly where the payment flow already
//     does it, and a confirmation draft is not a Waada action;
//   - it never generates a draft for a voided payment. A voided
//     payment is frozen history (payment-void-audit.js: voided
//     === true), so it is counted as excluded, never drafted.
//
// Figures are verbatim from the payment record: amount comes from
// payment.amount, date from payment.date, method from
// payment.method when present. The remaining balance is NOT
// derived here — the module reads no ledger, no bill, and no
// storage. The caller supplies remainingBalance when it knows it
// (for example the bill's current balance after the payment was
// recorded); when it is absent the draft simply carries no
// remaining-balance line, never an invented one. A supplied
// balance of exactly 0 is stated as "no balance remains"; a
// positive balance is stated as the amount still due.
//
// The module is import-free by design (like pre-due-reminders.js
// and escalation-ladder.js): the caller supplies every payment,
// and the module never reads storage, the clock, or the network.
// Every timestamp in the send log is caller-supplied, so a logged
// send always carries a real send time.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];


const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
function foldDigits(value) {
  return String(value).replace(/[۰-۹٠-٩０-９]/g, (ch) => {
    const c = ch.codePointAt(0);
    if (c >= 0x06f0 && c <= 0x06f9) return String(c - 0x06f0);
    if (c >= 0x0660 && c <= 0x0669) return String(c - 0x0660);
    return String(c - 0xff10);
  });
}
function cleanText(value) {
  return typeof value === 'string'
    ? value.replace(CONTROL_RE, '').replace(/[\t\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
}
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return cleanText(value);
}
// Strict money: a real number, or a plain/grouped/Urdu-digit decimal
// string. Booleans, arrays, objects, hex and exponent forms are not
// money and never invent a figure.
function strictMoney(value) {
  let n;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    const t = foldDigits(value).replace(CONTROL_RE, '').replace(/[,٬]/g, '').trim();
    if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
    n = Number(t);
  } else return null;
  if (!Number.isFinite(n) || Math.abs(n) > 90071992547409) return null;
  return n;
}
function canonicalDateKey(value) {
  if (typeof value !== 'string') return '';
  const t = foldDigits(value).replace(CONTROL_RE, '').trim();
  if (!DATE_RE.test(t)) return '';
  const [y, m, d] = t.split('-').map(Number);
  const date = new Date(Date.UTC(2000, m - 1, d));
  date.setUTCFullYear(y);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? t : '';
}
function canonicalVariant(value) {
  const t = typeof value === 'string'
    ? value.normalize('NFKC').replace(CONTROL_RE, '').trim().toLowerCase() : '';
  return t === CONFIRMATION_DRAFT_VARIANTS.URDU
    ? CONFIRMATION_DRAFT_VARIANTS.URDU : CONFIRMATION_DRAFT_VARIANTS.ROMAN;
}

function validSentAt(value) {
  const t = cleanText(value);
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(t);
  if (!m || !canonicalDateKey(m[1])) return '';
  if (Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4] || 0) > 59) return '';
  return t;
}
const PLACEHOLDER_RE = /^(?:—|–|-|n\/a|null|undefined|none)$/i;

export const CONFIRMATION_DRAFT_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

export function isValidConfirmationDate(value) {
  return canonicalDateKey(value) !== '';
}

export function formatConfirmationAmount(value) {
  const amount = strictMoney(value);
  if (amount === null) return '';
  const formatter = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `PKR ${formatter.format(amount)}`;
}

export function formatConfirmationDate(value) {
  const key = canonicalDateKey(value);
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function text(value) {
  return cleanText(value);
}

function money(value) {
  const n = strictMoney(value);
  return n === null ? 0 : Math.round(n);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = typeof value === 'string' ? cleanText(value)
    : (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  // A leading = + - @ would run as a spreadsheet formula; quote it off.
  if (/^[=+\-@]/.test(str)) str = `'${str}`;
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// Mirrors payment-void-audit.js isVoidedPayment (voided === true)
// without importing the app graph, so this module stays import-free.
export function isVoidedConfirmationPayment(payment) {
  try {
    return Boolean(payment) && typeof payment === 'object' && payment.voided === true;
  } catch { return false; }
}

function remainingBalanceLine(balance, variant) {
  if (balance === null || balance === undefined) return null;
  const n = strictMoney(balance);
  if (n === null) return null;
  if (n > 0) {
    return variant === CONFIRMATION_DRAFT_VARIANTS.URDU
      ? `بقایا ${formatConfirmationAmount(n)} باقی ہے۔`
      : `Baqaya ${formatConfirmationAmount(n)} baqi hai.`;
  }
  if (n === 0) {
    return variant === CONFIRMATION_DRAFT_VARIANTS.URDU
      ? `کوئی بقایا باقی نہیں ہے۔`
      : `Koi baqaya baqi nahi hai.`;
  }
  return null;
}

// One draft for one payment record, or null when no draft may be
// made: a voided payment, a non-record, a missing payment id, a
// non-positive or non-numeric amount, or an invalid payment date.
// The caller may pass customerName / remainingBalance either on
// the payment itself or in options; options win when both exist.
// The original payment object is never touched.
export function buildPaymentConfirmationDraft(payment, options = {}) {
  try {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return null;
  if (!options || typeof options !== 'object' || Array.isArray(options)) options = {};
  if (isVoidedConfirmationPayment(payment)) return null;
  const paymentId = idText(options.paymentId ?? payment.id);
  if (!paymentId) return null;
  const amount = strictMoney(payment.amount);
  if (amount === null || !(amount > 0)) return null;
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) return null;
  const date = canonicalDateKey(payment.date);
  if (!date) return null;
  const variant = canonicalVariant(options.variant);
  const name = text(options.customerName ?? payment.customerName) || '—';
  const rawMethod = text(options.method ?? payment.method);
  const method = PLACEHOLDER_RE.test(rawMethod) ? '' : rawMethod;
  const balance = options.remainingBalance !== undefined ? options.remainingBalance : payment.remainingBalance;
  const balanceLine = remainingBalanceLine(balance, variant);
  if (variant === CONFIRMATION_DRAFT_VARIANTS.URDU) {
    const parts = [
      `السلام علیکم ${name}،`,
      `آپ کی ادائیگی ${formatConfirmationAmount(amount)} ${formatConfirmationDate(date)} کو موصول ہو گئی ہے۔`,
    ];
    if (method) parts.push(`طریقہ: ${method}۔`);
    if (balanceLine) parts.push(balanceLine);
    parts.push('شکریہ — شاہدرہ فائبر نیٹ۔');
    return { variant, paymentId, text: parts.join(' ') };
  }
  const parts = [
    `Assalam-o-Alaikum ${name},`,
    `aap ki adaigi ${formatConfirmationAmount(amount)} ${formatConfirmationDate(date)} ko wasool ho gayi hai.`,
  ];
  if (method) parts.push(`Tareeqa: ${method}.`);
  if (balanceLine) parts.push(balanceLine);
  parts.push('Shukriya — Shahdara Fiber Net.');
  return { variant, paymentId, text: parts.join(' ') };
  } catch { return null; }
}

// One row per recorded payment, newest first (date descending,
// then customer name A–Z, then payment id). Voided payments and
// undraftable records are counted, never drafted and never
// dropped silently from the counts.
export function buildPaymentConfirmationList(input = {}) {
  let payments;
  try { payments = input && typeof input === 'object' ? input.payments : undefined; }
  catch { payments = undefined; }
  const counts = {
    totalPayments: 0,
    drafted: 0,
    excludedVoided: 0,
    excludedInvalid: 0,
  };
  const rows = [];
  const seenPaymentIds = new Set();
  for (const payment of Array.isArray(payments) ? payments : []) {
    counts.totalPayments += 1;
    if (isVoidedConfirmationPayment(payment)) { counts.excludedVoided += 1; continue; }
    const draft = buildPaymentConfirmationDraft(payment);
    if (!draft || seenPaymentIds.has(draft.paymentId)) { counts.excludedInvalid += 1; continue; }
    seenPaymentIds.add(draft.paymentId);
    const draftUrdu = buildPaymentConfirmationDraft(payment, { variant: CONFIRMATION_DRAFT_VARIANTS.URDU });
    counts.drafted += 1;
    rows.push({
      paymentId: draft.paymentId,
      customerId: idText(payment.customerId),
      customerName: text(payment.customerName) || '—',
      mohalla: text(payment.mohalla),
      amount: money(payment.amount),
      date: canonicalDateKey(payment.date),
      method: text(payment.method),
      remainingBalance: strictMoney(payment.remainingBalance) !== null
        ? Math.round(strictMoney(payment.remainingBalance))
        : null,
      draft: draft.text,
      draftUrdu: draftUrdu ? draftUrdu.text : '',
    });
  }
  rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const an = a.customerName.toLowerCase();
    const bn = b.customerName.toLowerCase();
    if (an !== bn) return an < bn ? -1 : 1;
    return a.paymentId < b.paymentId ? -1 : 1;
  });
  return {
    rows,
    counts,
    totalAmount: rows.reduce((sum, row) => sum + row.amount, 0),
  };
}

// Send log: a plain array of { paymentId, customerId, sentAt,
// channel }. It lives apart from payment, receipt-delivery, and
// Waada records by construction — appending here touches none of
// them. Returns a NEW array; an entry without a payment id or a
// send time is not recorded.
export function logConfirmationSent(log, entry = {}) {
  const list = Array.isArray(log) ? [...log] : [];
  try {
    if (!entry || typeof entry !== 'object') return list;
    const id = idText(entry.paymentId);
    const time = validSentAt(entry.sentAt);
    if (!id || !time) return list;
    list.push({
      paymentId: id,
      customerId: idText(entry.customerId),
      sentAt: time,
      channel: PLACEHOLDER_RE.test(text(entry.channel)) ? 'whatsapp' : (text(entry.channel) || 'whatsapp'),
    });
  } catch { /* a damaged entry is not recorded */ }
  return list;
}

export function confirmationSentAt(log, paymentId) {
  const id = idText(paymentId);
  if (!id || !Array.isArray(log)) return null;
  let found = null;
  for (const entry of log) {
    try {
      if (entry && typeof entry === 'object' && idText(entry.paymentId) === id && validSentAt(entry.sentAt)) {
        found = validSentAt(entry.sentAt);
      }
    } catch { /* skip damaged entry */ }
  }
  return found;
}

export function paymentConfirmationSummaryText(list) {
  let rows;
  try { rows = list && typeof list === 'object' ? list.rows : null; } catch { rows = null; }
  if (!Array.isArray(rows)) return 'Payment confirmations unavailable.';
  let voided = 0;
  try {
    const v = list.counts && typeof list.counts === 'object' ? list.counts.excludedVoided : 0;
    if (Number.isSafeInteger(v) && v > 0) voided = v;
  } catch { voided = 0; }
  if (rows.length === 0) {
    return voided > 0
      ? `No confirmations ready — ${voided} voided payment${voided === 1 ? '' : 's'} correctly have no draft.`
      : 'No recorded payments to confirm.';
  }
  const voidedNote = voided > 0
    ? ` (${voided} voided payment${voided === 1 ? '' : 's'} excluded, no draft)`
    : '';
  let total = 0;
  try { total = Math.max(0, strictMoney(list.totalAmount) ?? 0); } catch { total = 0; }
  return `${rows.length} payment confirmation${rows.length === 1 ? '' : 's'} ready, total ${formatConfirmationAmount(total)}${voidedNote}.`;
}

export function paymentConfirmationFilename(today) {
  const day = canonicalDateKey(today) || 'unknown-date';
  return `payment-confirmations-${day}.csv`;
}

function formatSentAt(sentAt) {
  const value = text(sentAt);
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return `${value.slice(0, 10)} ${value.slice(11, 16)} UTC`;
  return value;
}

export function paymentConfirmationHtml(list, sentLog = []) {
  let listRows;
  try { listRows = list && typeof list === 'object' ? list.rows : null; } catch { listRows = null; }
  if (!Array.isArray(listRows)) return '<p class="empty-state">Payment confirmations unavailable.</p>';
  if (listRows.length === 0) return '<p class="empty-state">No recorded payments to confirm.</p>';
  const rows = listRows.map((rawRow) => {
    const row = rawRow && typeof rawRow === 'object' ? rawRow : {};
    let name = '', mohalla = '', method = '', draft = '', draftUrdu = '', pid = '', amount = '', date = '', balance = null;
    try {
      name = text(row.customerName) || '—'; mohalla = text(row.mohalla); method = text(row.method);
      draft = text(row.draft); draftUrdu = text(row.draftUrdu); pid = idText(row.paymentId);
      const rawAmount = strictMoney(row.amount);
      amount = rawAmount !== null && rawAmount > 0 ? formatConfirmationAmount(rawAmount) : '';
      date = formatConfirmationDate(row.date);
      const rawBalance = strictMoney(row.remainingBalance);
      balance = rawBalance !== null && rawBalance >= 0 ? rawBalance : null;
    } catch { /* damaged row renders blank, never crashes */ }
    const sentAt = confirmationSentAt(sentLog, pid);
    return `<tr><td><strong>${escapeHtml(name)}</strong>${mohalla ? `<br><small>${escapeHtml(mohalla)}</small>` : ''}</td><td>${amount}</td><td>${escapeHtml(date)}${method ? `<br><small>${escapeHtml(method)}</small>` : ''}${balance !== null ? `<br><small>Baqaya: ${escapeHtml(formatConfirmationAmount(balance))}</small>` : ''}</td><td><small>${escapeHtml(draft)}</small><details><summary>Urdu draft</summary><small>${escapeHtml(draftUrdu)}</small></details></td><td>${sentAt ? `<small>Sent ${escapeHtml(formatSentAt(sentAt))}</small>` : '<small>Not sent</small>'}<br><button class="secondary-button btn-sm payment-confirmation-send-btn" type="button" data-payment-id="${escapeHtml(pid)}">📲 Send via WhatsApp</button></td></tr>`;
  }).join('');
  return `<div class="modal-table-scroll-wrapper"><table class="payment-confirmations-table data-table"><thead><tr><th>Customer</th><th>Amount</th><th>Date</th><th>Confirmation draft</th><th>Send</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function paymentConfirmationCsv(list, sentLog = []) {
  const lines = ['Customer, Mohalla, Amount (PKR), Date, Method, Remaining balance (PKR), Sent at, Channel'];
  let listRows = [];
  try { if (list && typeof list === 'object' && Array.isArray(list.rows)) listRows = list.rows; }
  catch { listRows = []; }
  for (const rawRow of listRows) {
    const row = rawRow && typeof rawRow === 'object' ? rawRow : {};
    let pid = '', amount = '', balance = '';
    try {
      pid = idText(row.paymentId);
      amount = strictMoney(row.amount) ?? '';
      balance = strictMoney(row.remainingBalance) ?? '';
    } catch { /* damaged row stays blank */ }
    let sentEntry;
    if (Array.isArray(sentLog)) {
      for (let i = sentLog.length - 1; i >= 0; i -= 1) {
        try {
          const e = sentLog[i];
          if (e && typeof e === 'object' && idText(e.paymentId) === pid && pid) { sentEntry = e; break; }
        } catch { /* skip damaged entry */ }
      }
    }
    let sentAt = '', channel = '', name = '', mohalla = '', date = '', method = '';
    try {
      name = row.customerName; mohalla = row.mohalla; date = canonicalDateKey(row.date) || text(row.date);
      method = row.method;
      if (sentEntry) { sentAt = sentEntry.sentAt; channel = sentEntry.channel; }
    } catch { /* blank */ }
    lines.push([
      csvCell(name), csvCell(mohalla), amount,
      csvCell(date), csvCell(method), balance,
      csvCell(sentAt), csvCell(channel),
    ].join(','));
  }
  return lines.join('\n');
}
