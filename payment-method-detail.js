// Transaction payment-method detail note (Plan 380):
// one method-detail note on the transaction — the wallet or bank
// reference as given, and the last digits of the sending account
// where the customer offers them — in plain words. The note records
// the reference only: it clears nothing, and it never changes any
// bill, payment total, clearance status, or unmatched-credit record
// by itself. A transaction without a reference shows only the method.
//
// The note rides the payment record itself — the reference and the
// sender proof are the fields the payment validator already keeps —
// so it needs no store of its own: the record is the note. The
// reference is kept exactly as given (trimmed, line breaks folded,
// capped at 64 characters, the validator's cap); the sender digits
// are digits only and only the last 4 survive, so a full account
// number typed by mistake is never shown whole. The sender title is
// capped at 100 characters, the payer-name cap.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const PAYMENT_METHOD_DETAIL_REFERENCE_MAX_LENGTH = 64;
export const PAYMENT_METHOD_DETAIL_SENDER_TITLE_MAX_LENGTH = 100;

const CONTROL_RE = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640]/g;
function cleanPaymentMethodDetailText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'bigint') return String(value);
  return typeof value === 'string'
    ? value.replace(CONTROL_RE, '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
      .replace(/\s+/g, ' ').trim() : '';
}
function isPlaceholderDetailText(text) {
  const key = text.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return key === 'na' || key === 'none' || key === 'null'
    || key === 'undefined' || key === 'notrecorded'
    || /^[-—–.·]+$/.test(text);
}
function capDetailText(text, max) {
  const capped = text.slice(0, max);
  const last = capped.charCodeAt(capped.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? capped.slice(0, -1) : capped;
}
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
function safeLabel(labels, key, fallback, token) {
  try {
    const v = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels[key] : null;
    const t = cleanPaymentMethodDetailText(v);
    if (t === '' || isPlaceholderDetailText(t)) return fallback;
    if (token && !t.includes(token)) return fallback;
    return t;
  } catch { return fallback; }
}
function fillLabel(template, token, value) {
  return template.split(token).join(value);
}

/**
 * The wallet or bank reference on a payment, exactly as given:
 * the transaction id first, the older reference field second. A
 * payment without either reads as '' — never invented.
 */
export function paymentMethodReferenceOf(payment) {
  try {
    if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return '';
  } catch { return ''; }
  // A string/number transaction id wins as given (even empty);
  // only a damaged value (or a throwing getter) falls back to the
  // older reference field, read on its own so one bad field can
  // never hide the other.
  let raw;
  try { raw = payment.transactionId; } catch { raw = undefined; }
  let chosen = raw;
  if (!(typeof raw === 'string' || typeof raw === 'bigint'
    || (typeof raw === 'number' && Number.isFinite(raw)))) {
    try { chosen = payment.reference; } catch { chosen = ''; }
  }
  const text = cleanPaymentMethodDetailText(chosen);
  if (isPlaceholderDetailText(text)) return '';
  return capDetailText(text, PAYMENT_METHOD_DETAIL_REFERENCE_MAX_LENGTH);
}

/** The sender title, trimmed and capped, or '' when absent. */
export function paymentMethodSenderTitleOf(payment) {
  try {
    if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return '';
    const text = cleanPaymentMethodDetailText(payment.senderTitle);
    if (isPlaceholderDetailText(text)) return '';
    return capDetailText(text, PAYMENT_METHOD_DETAIL_SENDER_TITLE_MAX_LENGTH);
  } catch { return ''; }
}

/** The sender digits: digits only, only the last 4 survive. */
export function paymentMethodSenderDigitsOf(payment) {
  try {
    if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return '';
    const raw = payment.senderDigits;
    if (typeof raw === 'number'
      && (!Number.isSafeInteger(raw) || raw < 0)) return '';
    if (typeof raw === 'bigint' && raw < 0n) return '';
    if (typeof raw !== 'string' && typeof raw !== 'number'
      && typeof raw !== 'bigint') return '';
    return foldDigits(raw).replace(/\D/g, '').slice(-4);
  } catch { return ''; }
}

/**
 * The sender label: "Title · Account last 4 digit: 3310", "Title",
 * "Account last 4 digit: 3310", or '' when absent (Chief
 * 2027-01-01: plain words, never the code-like "(…digits)") — the
 * same words the payment record's own sender reader builds, so the
 * two can never disagree.
 */
export function paymentMethodSenderLabelOf(payment) {
  const title = paymentMethodSenderTitleOf(payment);
  const digits = paymentMethodSenderDigitsOf(payment);
  if (title && digits) return `${title} · Account last 4 digit: ${digits}`;
  return title || (digits ? `Account last 4 digit: ${digits}` : '');
}

/**
 * Normalize one method-detail note. A note with no reference, no
 * sender title, and no sender digits is not a note at all and reads
 * as null, so a transaction without one shows only the method.
 * Accepts a payment record or a detail-shaped object.
 */
export function normalizePaymentMethodDetail(raw) {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  } catch { return null; }
  const reference = paymentMethodReferenceOf(raw);
  const senderTitle = paymentMethodSenderTitleOf(raw);
  const senderDigits = paymentMethodSenderDigitsOf(raw);
  if (!reference && !senderTitle && !senderDigits) return null;
  return {
    ...(reference ? { reference } : {}),
    ...(senderTitle ? { senderTitle } : {}),
    ...(senderDigits ? { senderDigits } : {}),
  };
}

/**
 * The method-detail note on a payment record, or null when the
 * payment carries none. Reads the same fields the payment
 * validator keeps, so a note recorded with the payment is the note
 * shown.
 */
export function paymentMethodDetailOf(payment) {
  return normalizePaymentMethodDetail(payment);
}

const PAYMENT_METHOD_DETAIL_DEFAULT_LABELS = {
  reference: 'Ref {reference}',
  senderRow: 'Sender: {label}',
};

/**
 * The note in plain words — reference first, then the sender, each
 * shown only when given, joined with ' · '. Empty when the note has
 * nothing to say. The caller supplies labels (the profile passes a
 * translated reference label); the plain defaults are used otherwise.
 * The returned text is unescaped: callers that put it in HTML must
 * escape it, as the markup helpers below do.
 */
export function paymentMethodDetailLineText(detail, labels = {}) {
  const normalized = normalizePaymentMethodDetail(detail);
  if (!normalized) return '';
  const referenceLabel = safeLabel(labels, 'reference', PAYMENT_METHOD_DETAIL_DEFAULT_LABELS.reference, '{reference}');
  const senderRowLabel = safeLabel(labels, 'senderRow', PAYMENT_METHOD_DETAIL_DEFAULT_LABELS.senderRow, '{label}');
  const parts = [];
  if (normalized.reference) parts.push(fillLabel(referenceLabel, '{reference}', normalized.reference));
  const senderLabel = paymentMethodSenderLabelOf(normalized);
  if (senderLabel) parts.push(fillLabel(senderRowLabel, '{label}', senderLabel));
  return parts.join(' · ');
}

function escapePaymentMethodDetailHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The note as it appears on the transaction: a ' · …' suffix for the
 * payment-meta line, or '' when the payment carries no note, so a
 * transaction without one shows only the method. The reference and
 * the sender name are always escaped.
 */
export function paymentMethodDetailMarkup(payment, labels = {}) {
  const text = paymentMethodDetailLineText(paymentMethodDetailOf(payment), labels);
  return text ? ` · ${escapePaymentMethodDetailHtml(text)}` : '';
}

/**
 * The reference alone as it appears on the transaction: a ' · …'
 * suffix, or '' when the payment carries no reference. The profile
 * history row uses this one — the sender label already shows beside
 * it there — so the sender is never shown twice.
 */
export function paymentMethodReferenceMarkup(payment, labels = {}) {
  const reference = paymentMethodReferenceOf(payment);
  if (!reference) return '';
  const referenceLabel = safeLabel(labels, 'reference', PAYMENT_METHOD_DETAIL_DEFAULT_LABELS.reference, '{reference}');
  return ` · ${escapePaymentMethodDetailHtml(fillLabel(referenceLabel, '{reference}', reference))}`;
}
