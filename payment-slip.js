// Plan 73 (Plan 1-100) — Payment history mini-slip on request.
//
// A customer who asks "maine kab kab pay kiya?" gets a verbal list
// or a single receipt, never a short, checkable history, so an old
// payment is argued about instead of shown. This module is the short
// payment-history DRAFT that answers it: the last few payments
// (operator-set count, default 6) with date, amount, and channel,
// plus the current balance line, sent by the operator through the
// existing WhatsApp route.
//
// The fences, stated plainly:
//   - Drafting or sending never changes any bill, payment, or
//     Waada record. The module holds no bill total, payment row,
//     or Waada field of its own: the ledger rows it prints are
//     caller-supplied, carried verbatim, and never written back
//     anywhere. Sending is by the operator through the existing
//     WhatsApp route only; nothing here sends anything on its
//     own, and every send is logged.
//   - It creates no new calculation: every listed payment matches
//     the caller-supplied ledger on the same fixture, in date
//     order, and the subtotal is the exact integer-cent sum of
//     the live payments listed — never a rounded or forced fit.
//   - A voided payment (Plan K) is never presented as a
//     successful payment: it is listed marked VOID, excluded
//     from the subtotal, and the exclusion is stated in the
//     draft itself ("N voided payment(s) excluded from the
//     subtotal").
//   - Money is integer cents throughout, so no float drift. A
//     missing or unusable balance figure refuses the whole
//     draft — never zero-filled, never guessed. A payment row
//     with no usable date or amount is counted as skipped
//     (never zero-filled into the subtotal) and the skip count
//     is stated. A blank channel is said plainly ("not
//     recorded"), never invented.
//   - Dates are strict YYYY-MM-DD calendar dates (2026-02-30 is
//     not a date). Inputs are never mutated, and the module never
//     reads storage, the clock, or the network.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const PAYMENT_SLIP_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

export const PAYMENT_SLIP_DEFAULT_COUNT = 6;


const CONTROL_RE = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640]/g;
function foldDigits(value) {
  return String(value).replace(/[۰-۹٠-٩０-９੦-੯०-९০-৯૦-૯]/g, (ch) => {
    const c = ch.codePointAt(0);
    if (c >= 0x06f0 && c <= 0x06f9) return String(c - 0x06f0);
    if (c >= 0x0660 && c <= 0x0669) return String(c - 0x0660);
    if (c >= 0x0a66 && c <= 0x0a6f) return String(c - 0x0a66);
    if (c >= 0x0966 && c <= 0x096f) return String(c - 0x0966);
    if (c >= 0x09e6 && c <= 0x09ef) return String(c - 0x09e6);
    if (c >= 0x0ae6 && c <= 0x0aef) return String(c - 0x0ae6);
    return String(c - 0xff10);
  });
}
function cleanText(value) {
  return typeof value === 'string'
    ? value.replace(CONTROL_RE, '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
      .replace(/\s+/g, ' ').trim() : '';
}
function isPlaceholderText(text) {
  const key = text.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return key === '' || key === 'na' || key === 'none' || key === 'null'
    || key === 'undefined' || key === 'notrecorded'
    || /^[-—–]+$/.test(text);
}
function idText(value) {
  let text = '';
  if (typeof value === 'number' && Number.isFinite(value)) text = String(value);
  else if (typeof value === 'bigint') text = String(value);
  else text = cleanText(value);
  return isPlaceholderText(text) ? '' : text;
}
function safeField(obj, key) {
  try { return obj && typeof obj === 'object' ? obj[key] : undefined; }
  catch { return undefined; }
}
function strictMoney(value) {
  let n;
  if (typeof value === 'number') {
    n = value;
    // A number with a real sub-cent part is not a ledger figure:
    // never round it into the subtotal or the balance.
    if (Number.isFinite(n)
      && Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return null;
  } else if (typeof value === 'string') {
    let t = foldDigits(value).replace(CONTROL_RE, '').replace(/٫/g, '.').trim();
    t = t.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*\/-$/, '');
    t = t.replace(/[,٬\s]/g, '');
    if (!/^[+-]?\d+(\.\d*)?$/.test(t)) return null;
    const frac = t.includes('.') ? t.split('.')[1] : '';
    if (frac.length > 2 && !/^0*$/.test(frac.slice(2))) return null;
    n = Number(t.endsWith('.') ? t.slice(0, -1) : t);
  } else return null;
  if (!Number.isFinite(n) || Math.abs(n) > 90071992547409) return null;
  return n;
}
function safeCount(value) {
  if (Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === 'string') {
    const t = foldDigits(value).replace(CONTROL_RE, '').replace(/[,٬\s]/g, '');
    if (/^\d+$/.test(t)) {
      const n = Number(t);
      if (Number.isSafeInteger(n) && n > 0) return n;
    }
  }
  return 0;
}

function text(value) {
  return cleanText(value);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// A ledger figure in integer cents, or null when missing or
// unusable. Zero is a real figure; a blank, a boolean, a
// non-finite value, or a negative amount is not a figure at all.
function toLedgerCents(amount) {
  const num = strictMoney(amount);
  if (num === null || num < 0) return null;
  const cents = Math.round(num * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function fromCents(cents) {
  return cents / 100;
}

export function normalizePaymentSlipVariant(value) {
  const raw = typeof value === 'string'
    ? value.normalize('NFKC').replace(CONTROL_RE, '').replace(/\s+/g, ' ').trim().toLowerCase() : '';
  return ['urdu', 'ur', 'urdu-script', 'urdu script', 'اردو'].includes(raw)
    ? PAYMENT_SLIP_VARIANTS.URDU : PAYMENT_SLIP_VARIANTS.ROMAN;
}

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
export function validPaymentSlipDate(value) {
  if (typeof value !== 'string') return null;
  const raw = foldDigits(value).replace(CONTROL_RE, '').trim();
  // A bare date, or a datetime whose time part is really a time —
  // trailing garbage after the date is not a date, and neither is
  // an impossible time (25:99) riding on a real date.
  const whole = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([Zz]|[+-]\d{2}:?\d{2})?)?$/.exec(raw);
  if (!whole) return null;
  if (whole[4] !== undefined) {
    const hh = Number(whole[4]); const mm = Number(whole[5]);
    const ss = whole[6] === undefined ? 0 : Number(whole[6]);
    if (hh > 23 || mm > 59 || ss > 59) return null;
    const tz = whole[7];
    if (tz && tz.length > 1) {
      const digits = tz.slice(1).replace(':', '');
      if (Number(digits.slice(0, 2)) > 23 || Number(digits.slice(2)) > 59) return null;
    }
  }
  const year = Number(whole[1]);
  const month = Number(whole[2]);
  const day = Number(whole[3]);
  const datePart = `${whole[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const built = new Date(Date.UTC(2000, month - 1, day));
  built.setUTCFullYear(year);
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return datePart;
}

// The operator-set count of payments to list: a positive integer,
// defaulting to 6 for anything else (blank, zero, negative,
// fractional, non-numeric). The default is a display choice, never
// a ledger figure, so falling back to it invents nothing.
export function normalizePaymentSlipCount(value) {
  let num = null;
  if (typeof value === 'number' && Number.isSafeInteger(value)) num = value;
  else if (typeof value === 'string') {
    const t = foldDigits(value).replace(CONTROL_RE, '').trim();
    if (/^\+?\d+(\.0+)?$/.test(t)) num = Number(t);
  }
  if (num === null || !Number.isSafeInteger(num) || num < 1) return PAYMENT_SLIP_DEFAULT_COUNT;
  return num;
}

// One caller-supplied payment row, normalised, or null when it
// cannot be listed honestly: no usable date, or no usable amount.
// A row with a usable figure but a blank channel keeps the row
// with channel "not recorded" — the channel is display text, and
// saying it is not recorded invents nothing.
function goneFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const key = cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, '');
  return ['yes', 'true', '1', 'void', 'voided', 'deleted', 'archived',
    'reversed', 'cancelled', 'canceled'].includes(key);
}
function rowVoided(raw) {
  return ['voided', 'void', 'deleted', 'archived', 'reversed'].some(
    (key) => goneFlag(safeField(raw, key)))
    || goneFlag(safeField(raw, 'status')) || goneFlag(safeField(raw, 'state'));
}
function rowChannel(raw) {
  for (const key of ['channel', 'method']) {
    const value = safeField(raw, key);
    if (typeof value !== 'string') continue;
    const channel = text(value);
    if (channel && !isPlaceholderText(channel)) return channel;
  }
  return 'not recorded';
}
function normalizeSlipPayment(raw) {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const date = validPaymentSlipDate(safeField(raw, 'date'));
    const amountCents = toLedgerCents(safeField(raw, 'amount'));
    if (!date || amountCents === null) return null;
    return {
      date,
      amountCents,
      amount: fromCents(amountCents),
      channel: rowChannel(raw),
      voided: rowVoided(raw),
    };
  } catch { return null; }
}
// One display row from a caller-built slip, or null when the row
// cannot be shown honestly (array/damaged row, impossible date,
// negative or unusable amount) — never a blank or invented line.
function displaySlipRow(raw) {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const date = validPaymentSlipDate(safeField(raw, 'date'));
    const amount = strictMoney(safeField(raw, 'amount'));
    if (!date || amount === null || amount < 0) return null;
    return { date, amount, channel: rowChannel(raw), voided: rowVoided(raw) };
  } catch { return null; }
}

// Build one customer's payment-history mini-slip. Returns null
// when the slip cannot be built honestly: no customer id, or no
// usable balance figure. A customer with no usable payment rows
// still gets a slip — an empty history plus the balance line —
// because "no payments listed" is a true statement about the
// supplied ledger, not a guessed figure.
export function buildPaymentSlip(input = {}) {
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  } catch { return null; }
  // Each field is read on its own: a damaged name/count/variant
  // falls back to its default and never sinks a slip whose id,
  // balance, and payments are sound.
  const customerId = safeField(input, 'customerId');
  const customerName = safeField(input, 'customerName');
  let payments;
  try { payments = input.payments; } catch { return null; }
  const count = safeField(input, 'count');
  const balance = safeField(input, 'balance');
  const variant = safeField(input, 'variant');
  const id = idText(customerId);
  if (!id) return null;
  const balanceCents = toLedgerCents(balance);
  if (balanceCents === null) return null;
  const wanted = normalizePaymentSlipCount(count);
  const rows = Array.isArray(payments) ? payments : [];
  let skippedUnusable = 0;
  const usable = [];
  for (const raw of rows) {
    const row = normalizeSlipPayment(raw);
    if (!row) skippedUnusable += 1;
    else usable.push(row);
  }
  // Date order, oldest first; the last `wanted` rows are the most
  // recent ones, and they are presented in that same date order.
  usable.sort((a, b) => (a.date < b.date ? -1 : (a.date > b.date ? 1 : 0)));
  const listed = usable.slice(-wanted);
  let subtotalCents = 0;
  let voidedCount = 0;
  for (const row of listed) {
    if (row.voided) voidedCount += 1;
    else subtotalCents += row.amountCents;
  }
  const slip = {
    customerId: id,
    customerName: (isPlaceholderText(text(customerName)) ? '' : text(customerName)) || id,
    variant: normalizePaymentSlipVariant(variant),
    count: wanted,
    payments: listed,
    liveCount: listed.length - voidedCount,
    voidedCount,
    skippedUnusable,
    subtotalCents,
    subtotal: fromCents(subtotalCents),
    balanceCents,
    balance: fromCents(balanceCents),
  };
  slip.text = buildPaymentSlipText(slip);
  return slip;
}

function formatAmount(value) {
  const n = strictMoney(value);
  return n === null ? 'Rs. —' : `Rs. ${n}`;
}

export function buildPaymentSlipText(rawSlip) {
  if (!rawSlip || typeof rawSlip !== 'object' || Array.isArray(rawSlip)) return '';
  let slip;
  try {
    const rows = Array.isArray(rawSlip.payments) ? rawSlip.payments : [];
    const name = text(safeField(rawSlip, 'customerName'));
    slip = {
      variant: normalizePaymentSlipVariant(safeField(rawSlip, 'variant')),
      customerName: (isPlaceholderText(name) ? '' : name)
        || idText(safeField(rawSlip, 'customerId')) || '—',
      payments: rows.map(displaySlipRow).filter(Boolean),
      subtotal: strictMoney(safeField(rawSlip, 'subtotal')),
      balance: strictMoney(safeField(rawSlip, 'balance')),
      voidedCount: safeCount(safeField(rawSlip, 'voidedCount')),
      skippedUnusable: safeCount(safeField(rawSlip, 'skippedUnusable')),
    };
  } catch { return ''; }
  const lines = [];
  if (slip.variant === PAYMENT_SLIP_VARIANTS.URDU) {
    // Profile Billing tab M3 (Specs P+Q+R, 2026-11-22) — the 'urdu'
    // variant was Roman Urdu text mislabeled "Urdu script"; it now
    // emits real Urdu script. The 'roman' branch below carries the
    // Roman Urdu wording the old 'urdu' branch used to hold.
    lines.push(`شاہدرہ آئی ایس پی — ${slip.customerName} کی ادائیگی کی تاریخ`);
    if (slip.payments.length === 0) {
      lines.push('کوئی ادائیگی درج نہیں ہے۔');
    } else {
      for (const row of slip.payments) {
        lines.push(`${row.date} — ${formatAmount(row.amount)} — ${row.channel}${row.voided ? ' — VOID' : ''}`);
      }
    }
    lines.push(`ذیلی مجموعہ (زندہ ادائیگیاں): ${formatAmount(slip.subtotal)}`);
    if (slip.voidedCount > 0) lines.push(`${slip.voidedCount} منسوخ ادائیگیاں ذیلی مجموعے میں شامل نہیں ہیں — یہ کامیاب ادائیگیاں نہیں ہیں۔`);
    if (slip.skippedUnusable > 0) lines.push(`${slip.skippedUnusable} ادائیگی کی قطاریں تاریخ یا رقم نہ ہونے کی وجہ سے درج نہیں ہو سکیں۔`);
    lines.push(`موجودہ بیلنس: ${formatAmount(slip.balance)}`);
    return lines.join('\n');
  }
  // The 'roman' variant is Roman Urdu, not English: the draft a
  // customer reads on WhatsApp speaks the operator's language. The
  // figures (amounts, dates, the VOID stamp) render exactly as before.
  lines.push(`Shahdara ISP — ${slip.customerName} ki payment history`);
  if (slip.payments.length === 0) {
    lines.push('Koi payment list nahi hai.');
  } else {
    for (const row of slip.payments) {
      lines.push(`${row.date} — ${formatAmount(row.amount)} — ${row.channel}${row.voided ? ' — VOID' : ''}`);
    }
  }
  lines.push(`Kul (zinda adaigiyan): ${formatAmount(slip.subtotal)}`);
  if (slip.voidedCount > 0) lines.push(`${slip.voidedCount} voided payment(s) kul mein shamil nahi hain — ye kamyab adaigiyan nahi hain.`);
  if (slip.skippedUnusable > 0) lines.push(`${slip.skippedUnusable} payment row(s) tareekh ya raqam na hone ki wajah se list nahi ho sakin.`);
  lines.push(`Maujooda balance: ${formatAmount(slip.balance)}`);
  return lines.join('\n');
}

// Plan 600 — the preview chrome renders through a caller-supplied
// labels object (the 591 header-strip pattern), so this module stays
// import-free. Defaults are the English strings, so old callers (and
// old tests) keep byte-identical output. 'Payment slip unavailable.'
// is the shared template key (dft_slip_unavailable); 'Not sent yet.'
// is shared with status-reply; 'Current balance:' with balance-reply.
// The VOID stamp stays 'VOID' in both languages (a code stamp, like
// the draft text's own VOID marking).
const DEFAULT_PAYMENT_SLIP_LABELS = {
  unavailable: 'Payment slip unavailable.',
  summary: 'Payment history: {live} live payment(s), {voided} voided, subtotal {subtotal}, current balance {balance}.',
  notSent: 'Not sent yet.',
  sent: 'Sent {count} time(s), last {last}.',
  noPayments: 'No payments listed.',
  subtotal: 'Subtotal (live payments):',
  currentLine: 'Current balance:',
  voidStamp: 'VOID',
  voidedExcluded: '{count} voided payment(s) excluded from the subtotal — not successful payments.',
  skippedRows: '{count} payment row(s) could not be listed (no usable date or amount).',
  unavailableLong: 'Payment slip unavailable — the balance figure is missing or unusable.',
};
function slipLabel(labels, key) {
  try {
    const v = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels[key] : null;
    const t = cleanText(v);
    return t !== '' && !isPlaceholderText(t) ? t : DEFAULT_PAYMENT_SLIP_LABELS[key];
  } catch { return DEFAULT_PAYMENT_SLIP_LABELS[key]; }
}
function slipFill(template, params) {
  let out = cleanText(template);
  for (const [k, v] of Object.entries(params || {})) {
    const val = typeof v === 'string' ? cleanText(v)
      : (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
    out = out.split(`{${k}}`).join(val);
  }
  return out;
}

export function paymentSlipSummaryText(slip, labels = DEFAULT_PAYMENT_SLIP_LABELS) {
  if (!slip || typeof slip !== 'object' || Array.isArray(slip)) return slipLabel(labels, 'unavailable');
  const live = safeCount(safeField(slip, 'liveCount'));
  const voided = safeCount(safeField(slip, 'voidedCount'));
  const subtotal = strictMoney(safeField(slip, 'subtotal'));
  const balance = strictMoney(safeField(slip, 'balance'));
  return slipFill(slipLabel(labels, 'summary'), { live, voided, subtotal: formatAmount(subtotal), balance: formatAmount(balance) });
}

// The send log: one entry per send (customer, time, channel,
// variant). A half-formed entry is ignored, never stored
// half-formed; logging a send changes no payment record.
// A send time as stored: a real date/datetime kept as given, an
// epoch (seconds or milliseconds, number or numeric text) read as
// the same instant in ISO words, anything else not a send time.
function canonicalSentAt(value) {
  if (typeof value === 'number' || typeof value === 'bigint'
    || (typeof value === 'string' && /^\d+$/.test(foldDigits(value).trim()))) {
    const raw = Number(value);
    if (!Number.isFinite(raw) || raw <= 0) return '';
    const ms = raw < 100000000000 ? raw * 1000 : raw;
    if (ms < Date.UTC(2000, 0, 1) || ms > Date.UTC(2100, 0, 1)) return '';
    return new Date(ms).toISOString();
  }
  const sentAt = text(value);
  return sentAt && validPaymentSlipDate(sentAt) ? sentAt : '';
}
export function logPaymentSlipSent(list, entry) {
  const base = Array.isArray(list) ? list.slice() : [];
  try {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return base;
    const customerId = idText(safeField(entry, 'customerId'));
    const sentAt = canonicalSentAt(safeField(entry, 'sentAt'));
    if (!customerId || !sentAt) return base;
    const channel = text(safeField(entry, 'channel'));
    base.push({
      customerId,
      sentAt,
      channel: channel && !isPlaceholderText(channel) ? channel : 'whatsapp',
      variant: normalizePaymentSlipVariant(safeField(entry, 'variant')),
    });
  } catch { /* damaged entry not stored */ }
  return base;
}

export function findPaymentSlipSends(list, customerId) {
  const id = idText(customerId);
  if (!id || !Array.isArray(list)) return [];
  return list.filter((entry) => {
    try {
      return Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry)
        && idText(safeField(entry, 'customerId')) === id;
    } catch { return false; }
  });
}

export function paymentSlipSentText(sends, labels = DEFAULT_PAYMENT_SLIP_LABELS) {
  const list = Array.isArray(sends) ? sends : [];
  // Only real send entries count: a damaged entry neither inflates
  // the count nor hides the last real send time behind it.
  const valid = [];
  for (const entry of list) {
    try {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const sentAt = canonicalSentAt(safeField(entry, 'sentAt'));
      if (sentAt) valid.push(sentAt);
    } catch { /* damaged entry */ }
  }
  if (valid.length === 0) return slipLabel(labels, 'notSent');
  return slipFill(slipLabel(labels, 'sent'),
    { count: valid.length, last: valid[valid.length - 1] });
}

export function paymentSlipHtml(slip, options = {}) {
  let draftText = '', sends = [], labels = DEFAULT_PAYMENT_SLIP_LABELS;
  if (options && typeof options === 'object' && !Array.isArray(options)) {
    const rawDraft = safeField(options, 'draftText');
    draftText = typeof rawDraft === 'string' ? rawDraft.replace(CONTROL_RE, '') : '';
    const rawSends = safeField(options, 'sends');
    sends = Array.isArray(rawSends) ? rawSends : [];
    const rawLabels = safeField(options, 'labels');
    if (rawLabels !== undefined) labels = rawLabels;
  }
  try {
    if (!slip || typeof slip !== 'object' || Array.isArray(slip)) return `<p class="empty-state">${escapeHtml(slipLabel(labels, 'unavailableLong'))}</p>`;
  } catch { return `<p class="empty-state">${escapeHtml(slipLabel(labels, 'unavailableLong'))}</p>`; }
  let rawPayments;
  try { rawPayments = slip.payments; }
  catch { return `<p class="empty-state">${escapeHtml(slipLabel(labels, 'unavailableLong'))}</p>`; }
  const payments = (Array.isArray(rawPayments) ? rawPayments : [])
    .map(displaySlipRow).filter(Boolean);
  const subtotal = strictMoney(safeField(slip, 'subtotal'));
  const balance = strictMoney(safeField(slip, 'balance'));
  const voidedCount = safeCount(safeField(slip, 'voidedCount'));
  const skippedUnusable = safeCount(safeField(slip, 'skippedUnusable'));
  const rows = payments.length === 0
    ? `<li>${escapeHtml(slipLabel(labels, 'noPayments'))}</li>`
    : payments.map((row) => `<li>${escapeHtml(row.date)} — ${escapeHtml(formatAmount(row.amount))} — ${escapeHtml(row.channel)}${row.voided ? ` — <strong>${escapeHtml(slipLabel(labels, 'voidStamp'))}</strong>` : ''}</li>`).join('');
  const fields = [
    `${escapeHtml(slipLabel(labels, 'subtotal'))} ${escapeHtml(formatAmount(subtotal))}`,
    `${escapeHtml(slipLabel(labels, 'currentLine'))} ${escapeHtml(formatAmount(balance))}`,
  ];
  if (voidedCount > 0) fields.push(escapeHtml(slipFill(slipLabel(labels, 'voidedExcluded'), { count: voidedCount })));
  if (skippedUnusable > 0) fields.push(escapeHtml(slipFill(slipLabel(labels, 'skippedRows'), { count: skippedUnusable })));
  return `<p>${escapeHtml(paymentSlipSummaryText(slip, labels))}</p><ul class="ds-note-text">${rows}</ul><ul class="ds-note-text">${fields.map((field) => `<li>${field}</li>`).join('')}</ul>`
    + (draftText ? `<p class="ds-note-text ds-note-text--prewrap">${escapeHtml(draftText)}</p>` : '')
    + `<p class="ds-note-text">${escapeHtml(paymentSlipSentText(sends, labels))}</p>`;
}
