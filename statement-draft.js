// Plan 39 (Plan 1-100) — Monthly customer statement draft via WhatsApp.
//
// A customer who asks "what do I actually owe and for what?" gets a
// verbal answer or a single receipt, never a clear month statement, so
// the same question returns every month. This module is the monthly
// statement DRAFT that answers it once per month: opening balance,
// this month's charges, payments received, and closing balance, sent by
// the operator through the existing WhatsApp route. It sends nothing
// by itself, it creates no new calculation, and it changes no bill or
// payment: every figure is a sum of ledger rows the caller supplies
// (the customer's own bills and payments), so the statement always
// matches the ledger on the same fixture.
//
// What is new here, stated plainly against the existing statement
// material: the printed statement (Plan P billing-clarity breakdowns,
// shown on the profile and in print) is the detailed, range-based
// ledger view, and form-validation.js already formats that full ledger
// for WhatsApp. This plan is the MONTHLY draft instead: one statement
// per customer per month, offered once for that month, re-sendable
// from the profile, with its own send log. The draft's figures are the
// bill's own due/late/shifting figures — the same figures Plan P
// displays for the month — and the header brand mirrors Plan Q's
// BRAND_DEFAULTS ("Shahdara ISP"); neither Plan P nor Plan Q is
// rewritten, and the printed statement is untouched.
//
// Plan 15 contact preferences are respected by the CALLER, not here:
// this module never reads a preference. The profile wiring picks the
// draft variant from the customer's preferred language (Urdu script
// or Roman Urdu, default Roman), sends to the preferred WhatsApp
// number first, and refuses to send at all for a do-not-message
// customer — exactly as Plans 11–13 and Plan 19 do.
//
// The module is import-free by design (like welcome-pack.js): the
// caller supplies every figure, and the module never reads storage,
// the clock, or the network. Every timestamp in the send log is
// caller-supplied, so a logged send always carries a real send time.
// All money is summed in integer cents, so no float drift can move a
// figure by a paisa.

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const STATEMENT_DRAFT_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Urdu/Arabic-Indic digits fold to ASCII so a month, date or amount
// typed on an Urdu keyboard reads the same as its English twin.
function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xFF10) return String(code - 0xFF10);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Tatweel, variation selectors and bidi controls are decoration a
// stored/imported name can carry; they never change who it names.
function cleanText(value) {
  return foldDigits(text(value)).replace(/[\u0640\uFE0E\uFE0F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
}

const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'undefined', 'unknown', 'notset', 'unassigned']);
function isPlaceholder(value) {
  const cleaned = cleanText(value);
  const key = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
  return PLACEHOLDER_KEYS.has(key) && !/[\u0600-\u06FF]/.test(cleaned);
}

const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'null', 'none', 'undefined', '?']);

// A display/id field: placeholder spellings are empty, a numeric id
// is its canonical string form, anything else non-text is empty.
function cleanField(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const cleaned = cleanText(value);
  if (isPlaceholder(cleaned)) return '';
  // A purely numeric id is one id however many leading zeroes a
  // stored/imported copy carries: 0101, fullwidth and 101 agree.
  return /^\d+$/.test(cleaned) ? String(Number(cleaned)) : cleaned;
}

// A money value as a number, or null: blank/placeholder text is not
// zero, booleans and arrays are not money, grouped and Urdu-digit
// spellings read at face value.
function moneyNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let cleaned = foldDigits(value).trim().replace(/,/g, '');
  if (isPlaceholder(cleaned)) return null;
  cleaned = cleaned.replace(/^(?:pkr|rs\.?|rupees?)\s*/i, '').replace(/\s*(?:pkr|rs\.?|rupees?)$/i, '')
    .replace(/\/-$/, '').replace(/(\d)\s+(?=\d)/g, '$1').trim();
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

// Voided in any stored spelling; the written word 'false' is live.
function isVoidedMark(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', 'haan', 'voided', 'void', 'cancelled', 'canceled', 'deleted']
    .includes(value.trim().toLowerCase().replace(/[^a-z]/g, ''));
}

// Gone in any field a stored/imported row can hide it in: the voided
// flag, a status/state word, or a deleted/voided stamp. The written
// 'nahi'/'false' and an 'active' status stay live.
function isGoneRow(row) {
  if (isVoidedMark(row.voided)) return true;
  if (isVoidedMark(row.status) || isVoidedMark(row.state)) return true;
  return Boolean(cleanField(row.deletedAt) || cleanField(row.voidedAt));
}

function normMonth(value) {
  const month = foldDigits(text(value)).replace(/^(\d{4})[.\/](\d{2})$/, '$1-$2');
  return MONTH_RE.test(month) ? month : '';
}

function normDate(value) {
  const raw = foldDigits(text(value)).replace(/^(\d{4})[.\/](\d{2})[.\/](\d{2})/, '$1-$2-$3');
  const date = raw.slice(0, 10);
  if (raw.length > 10 && !/^[T ]/.test(raw.slice(10))) return '';
  return isValidStatementDate(date) ? date : '';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

// A real calendar date in YYYY-MM-DD form, or null. 2026-02-30 is
// rejected: the Date round-trip must reproduce the same string.
export function isValidStatementDate(value) {
  if (typeof value !== 'string') return false;
  value = foldDigits(value.trim());
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isValidStatementMonth(value) {
  return typeof value === 'string' && MONTH_RE.test(foldDigits(value.trim()));
}

export function normalizeStatementVariant(value) {
  const key = cleanText(value).toLowerCase().replace(/[^a-z\u0600-\u06FF]/g, '');
  return key === STATEMENT_DRAFT_VARIANTS.URDU || key === 'اردو'
    ? STATEMENT_DRAFT_VARIANTS.URDU
    : STATEMENT_DRAFT_VARIANTS.ROMAN;
}

function truthyMark(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', 'haan'].includes(value.trim().toLowerCase().replace(/[^a-z]/g, ''));
}

export function formatStatementAmount(value) {
  const amount = moneyNumber(value);
  if (amount === null) return '';
  const formatter = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `PKR ${formatter.format(amount)}`;
}

export function formatStatementMonth(value) {
  value = normMonth(value);
  if (!value) return '';
  const [y, m] = value.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function formatStatementDate(value) {
  value = normDate(value);
  if (!value) return '';
  const [y, m, d] = value.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

// Cents of a money value: non-finite and negative amounts are not
// money and count as zero here, never as a guessed figure.
function centsOf(value) {
  const n = moneyNumber(value);
  return n !== null && n > 0 ? Math.round(n * 100) : 0;
}

function rupeesOf(centsValue) {
  return centsValue / 100;
}

// One bill row, normalised, or null when it carries no usable month.
// A bill counts toward the month it names; its charges are its own
// due amount plus its own late and shifting fees — the same figures
// Plan P displays for that bill month.
function normalizeStatementBill(bill) {
  try { return normalizeStatementBillInner(bill); } catch { return null; }
}
function normalizeStatementBillInner(bill) {
  if (!bill || typeof bill !== 'object' || Array.isArray(bill)) return null;
  const month = normMonth(bill.month);
  if (!month) return null;
  const due = moneyNumber(bill.dueAmount);
  if (due === null || due < 0) return null;
  return {
    month,
    dueCents: Math.round(due * 100),
    lateCents: centsOf(bill.lateFee),
    shiftingCents: centsOf(bill.shiftingFee),
  };
}

// One payment row, normalised, or null when it cannot be placed in a
// month at all (no valid date). Voided payments are kept, flagged,
// and never counted toward any total — voided is history, not money.
function normalizeStatementPayment(payment) {
  try { return normalizeStatementPaymentInner(payment); } catch { return null; }
}
function normalizeStatementPaymentInner(payment) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return null;
  const date = normDate(payment.date);
  if (!date) return null;
  const amount = moneyNumber(payment.amount);
  return {
    month: date.slice(0, 7),
    date,
    amountCents: amount !== null && amount > 0 ? Math.round(amount * 100) : 0,
    voided: isGoneRow(payment),
    method: cleanField(payment.method),
  };
}

// The monthly statement for one customer and one month, or null when
// there is no customer or no valid month — never a statement for a
// guessed customer or month. Inputs are never mutated.
//
//   openingBalance .... prior months' charges minus prior months'
//                        payments (non-voided, positive only); a
//                        negative opening is advance, kept as-is.
//   charges ............ this month's bills: due + late + shifting.
//   paymentsReceived ... this month's non-voided payments by date.
//   closingBalance ..... opening + charges - paymentsReceived.
// A month with no bill still gets a statement (charges 0, and the
// draft says so) — a customer with only prior balance still deserves
// one clear page; hasBill tells the caller whether a bill exists.
export function buildMonthlyStatement(args = {}) {
  try { return buildMonthlyStatementInner(args); } catch { return null; }
}
function buildMonthlyStatementInner({ customerId, customerName, month, bills, payments } = {}) {
  const id = cleanField(customerId);
  month = normMonth(month);
  if (!id || !month) return null;
  const billRows = (Array.isArray(bills) ? bills : [])
    .map(normalizeStatementBill)
    .filter(Boolean);
  const paymentRows = (Array.isArray(payments) ? payments : [])
    .map(normalizeStatementPayment)
    .filter(Boolean);

  const chargeLines = [];
  let chargesCents = 0;
  let hasBill = false;
  for (const bill of billRows) {
    if (bill.month !== month) continue;
    hasBill = true;
    chargeLines.push({ label: `Monthly bill (${month})`, amount: rupeesOf(bill.dueCents) });
    if (bill.lateCents > 0) chargeLines.push({ label: 'Late fee', amount: rupeesOf(bill.lateCents) });
    if (bill.shiftingCents > 0) chargeLines.push({ label: 'Shifting fee', amount: rupeesOf(bill.shiftingCents) });
    chargesCents += bill.dueCents + bill.lateCents + bill.shiftingCents;
  }

  let priorChargesCents = 0;
  for (const bill of billRows) {
    if (bill.month < month) priorChargesCents += bill.dueCents + bill.lateCents + bill.shiftingCents;
  }

  let priorPaymentsCents = 0;
  let paymentsReceivedCents = 0;
  let paymentCount = 0;
  let voidedCount = 0;
  let excludedCount = 0;
  const monthPayments = [];
  for (const payment of paymentRows) {
    if (payment.voided) {
      // Voided payments are counted wherever they fall, never totalled.
      if (payment.month === month) voidedCount += 1;
      continue;
    }
    if (payment.amountCents <= 0) {
      if (payment.month === month) excludedCount += 1;
      continue;
    }
    if (payment.month === month) {
      paymentsReceivedCents += payment.amountCents;
      paymentCount += 1;
      monthPayments.push(payment);
    } else if (payment.month < month) {
      priorPaymentsCents += payment.amountCents;
    }
  }

  const openingCents = priorChargesCents - priorPaymentsCents;
  const closingCents = openingCents + chargesCents - paymentsReceivedCents;
  return {
    customerId: id,
    customerName: cleanField(customerName) || '—',
    month,
    hasBill,
    openingBalance: rupeesOf(openingCents),
    charges: rupeesOf(chargesCents),
    chargeLines,
    paymentsReceived: rupeesOf(paymentsReceivedCents),
    paymentCount,
    voidedCount,
    excludedCount,
    closingBalance: rupeesOf(closingCents),
    payments: monthPayments,
  };
}

function closingLine(balance, variant) {
  const n = Number(balance);
  if (!Number.isFinite(n)) return null;
  if (n > 0) {
    return variant === STATEMENT_DRAFT_VARIANTS.URDU
      ? `بقایا ${formatStatementAmount(n)} باقی ہے۔`
      : `Baqaya ${formatStatementAmount(n)} baqi hai.`;
  }
  if (n === 0) {
    return variant === STATEMENT_DRAFT_VARIANTS.URDU
      ? `کوئی بقایا باقی نہیں ہے۔`
      : `Koi baqaya baqi nahi hai.`;
  }
  return variant === STATEMENT_DRAFT_VARIANTS.URDU
    ? `ایڈوانس ${formatStatementAmount(-n)} آپ کے کھاتے میں موجود ہے۔`
    : `Advance ${formatStatementAmount(-n)} aap ke khaatay mein maujood hai.`;
}

// One WhatsApp draft for one monthly statement, or null when no
// draft may be made (no statement). The draft carries the statement
// figures verbatim — it never rounds, re-allocates, or re-prices.
export function buildStatementDraftText(statement, variant = STATEMENT_DRAFT_VARIANTS.ROMAN) {
  if (!statement || typeof statement !== 'object' || Array.isArray(statement)) return null;
  const month = normMonth(statement.month);
  const figures = [statement.openingBalance, statement.charges, statement.paymentsReceived, statement.closingBalance]
    .map(moneyNumber);
  if (!month || figures.some((figure) => figure === null)) return null;
  statement = { ...statement, month, customerName: cleanField(statement.customerName) || '—',
    openingBalance: figures[0], charges: figures[1], paymentsReceived: figures[2], closingBalance: figures[3] };
  const useVariant = normalizeStatementVariant(variant);
  const monthLabel = formatStatementMonth(statement.month) || statement.month;
  const closing = closingLine(statement.closingBalance, useVariant);
  if (useVariant === STATEMENT_DRAFT_VARIANTS.URDU) {
    const parts = [
      `السلام علیکم ${statement.customerName}،`,
      `شاہدرہ آئی ایس پی — ${monthLabel} کا ماہانہ اسٹیٹمنٹ:`,
      `ابتدائی بقایا: ${formatStatementAmount(statement.openingBalance)}۔`,
      `اس ماہ کے چارجز: ${formatStatementAmount(statement.charges)}۔`,
    ];
    if (!truthyMark(statement.hasBill)) parts.push('اس ماہ کا کوئی بل جاری نہیں ہوا۔');
    parts.push(`اس ماہ موصول ادائیگیاں: ${formatStatementAmount(statement.paymentsReceived)}۔`);
    parts.push(`اختتامی بقایا: ${formatStatementAmount(statement.closingBalance)}۔`);
    if (closing) parts.push(closing);
    parts.push('شکریہ — شاہدرہ فائبر نیٹ۔');
    return { variant: useVariant, month: statement.month, text: parts.join(' ') };
  }
  // Profile Billing tab M3 (Specs P+Q+R, 2026-11-22) — the 'roman'
  // variant is Roman Urdu, not English. The Urdu-script branch above
  // is untouched (Plan 39 pins it); only this branch changes, and the
  // figures render exactly as before. The closing line already read
  // as Roman Urdu (closingLine) and stays verbatim.
  const parts = [
    `Assalam-o-Alaikum ${statement.customerName},`,
    `Shahdara ISP — ${monthLabel} ka mahana statement:`,
    `Ibtedai baqaya: ${formatStatementAmount(statement.openingBalance)}.`,
    `Is mahine ke charges: ${formatStatementAmount(statement.charges)}.`,
  ];
  if (!truthyMark(statement.hasBill)) parts.push('Is mahine ka koi bill jari nahi hua.');
  parts.push(`Is mahine mein mili adaigiyan: ${formatStatementAmount(statement.paymentsReceived)}.`);
  parts.push(`Ikhtitami baqaya: ${formatStatementAmount(statement.closingBalance)}.`);
  if (closing) parts.push(closing);
  parts.push('Shukriya — Shahdara Fiber Net.');
  return { variant: useVariant, month: statement.month, text: parts.join(' ') };
}

// Plan 600 — the preview chrome renders through a caller-supplied
// labels object (the 591 header-strip pattern), so this module stays
// import-free. Defaults are the English strings, so old callers (and
// old tests) keep byte-identical output. 'Monthly statement
// unavailable.' is the shared template key (dft_statement_unavailable).
const DEFAULT_STATEMENT_DRAFT_LABELS = {
  unavailable: 'Monthly statement unavailable.',
  summary: 'Monthly statement for {name} — {month}: opening {opening}, charges {charges}, payments {payments}, closing {closing}.',
  notSent: 'Monthly statement not sent yet — send it once for this month.',
  sent1: 'Monthly statement sent on {date}.',
  sentN1: 'Monthly statement sent on {date} and 1 more time — re-send anytime from here.',
  sentN: 'Monthly statement sent on {date} and {count} more times — re-send anytime from here.',
  month: 'Month:',
  opening: 'Opening balance:',
  charges: 'This month\'s charges:',
  payments: 'Payments received:',
  closing: 'Closing balance:',
  onePayment: '({count} payment)',
  manyPayments: '({count} payments)',
  noBill: 'No bill was raised for this month.',
  voidedCount: 'Voided payments this month (not counted): {count}',
};
function stmtLabel(labels, key) {
  try {
    const value = labels && typeof labels[key] === 'string' ? cleanText(labels[key]) : '';
    return value && !isPlaceholder(value) ? value : DEFAULT_STATEMENT_DRAFT_LABELS[key];
  } catch { return DEFAULT_STATEMENT_DRAFT_LABELS[key]; }
}
function stmtFill(template, params) {
  let out = String(template);
  for (const [k, v] of Object.entries(params || {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

// Append a send to the log (customer, month, time, channel), returning
// a new list. Entries without a customer id, a month, or a send time
// are ignored: a logged send always carries a real send time. The log
// never touches a payment, bill, Waada, or lifecycle record.
export function logStatementSent(log, { customerId, month, sentAt, channel, variant } = {}) {
  const list = Array.isArray(log) ? [...log] : [];
  const id = cleanField(customerId);
  month = normMonth(month);
  const time = foldDigits(text(sentAt));
  if (!id || !month || !normDate(time.slice(0, 10))) return list;
  const entry = {
    customerId: id,
    month,
    sentAt: time,
    channel: (cleanField(channel).toLowerCase().replace(/[^a-z0-9]/g, '') || 'whatsapp'),
    variant: normalizeStatementVariant(variant),
  };
  const duplicate = list.some((row) => { try {
    return row && cleanField(row.customerId) === id
      && normMonth(row.month) === month && foldDigits(text(row.sentAt)) === time
      && (cleanField(row.channel).toLowerCase().replace(/[^a-z0-9]/g, '') || 'whatsapp') === entry.channel;
  } catch { return false; } });
  if (!duplicate) list.push(entry);
  return list;
}

export function findStatementSends(log, customerId, month) {
  const id = cleanField(customerId);
  month = normMonth(month);
  if (!id || !month || !Array.isArray(log)) return [];
  return log.filter((entry) => { try {
    return entry && cleanField(entry.customerId) === id && normMonth(entry.month) === month;
  } catch { return false; } });
}

export function statementSentText(sends, labels = DEFAULT_STATEMENT_DRAFT_LABELS) {
  const list = (Array.isArray(sends) ? sends : [])
    .filter((entry) => { try { return entry && normDate(foldDigits(text(entry.sentAt)).slice(0, 10)); } catch { return false; } })
    .sort((a, b) => foldDigits(text(a.sentAt)).localeCompare(foldDigits(text(b.sentAt))));
  if (list.length === 0) return stmtLabel(labels, 'notSent');
  const first = list[0];
  const datePart = foldDigits(text(first?.sentAt)).slice(0, 10);
  const shown = formatStatementDate(datePart) || datePart;
  if (list.length === 1) return stmtFill(stmtLabel(labels, 'sent1'), { date: shown });
  if (list.length - 1 === 1) return stmtFill(stmtLabel(labels, 'sentN1'), { date: shown });
  return stmtFill(stmtLabel(labels, 'sentN'), { date: shown, count: list.length - 1 });
}

export function statementDraftHtml(statement, { draftText = '', sends = [], labels = DEFAULT_STATEMENT_DRAFT_LABELS } = {}) {
  if (!statement || typeof statement !== 'object' || Array.isArray(statement)) return `<p class="empty-state">${escapeHtml(stmtLabel(labels, 'unavailable'))}</p>`;
  // Profile Billing tab M3 (Specs P+Q+R, 2026-11-22) — the middle
  // summary <p> and the field pills are gone: the WhatsApp preview
  // below carries the same figures, so the section no longer repeats
  // them three times. statementDraftSummaryText is deleted with them
  // (its only callers were this function and the tests that retire
  // with it).
  return (draftText ? `<p class="statement-draft-text">${escapeHtml(draftText)}</p>` : '')
    + `<p id="statementDraftSent">${escapeHtml(statementSentText(sends, labels))}</p>`;
}
