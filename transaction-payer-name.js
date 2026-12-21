// Transaction payer name note (Plan 378): the person who actually
// handed over the cash — a father, a son, a neighbour — recorded with
// the payment in plain words. The note names the payer only; it never
// changes any bill, payment total, or customer record by itself.
//
// The payer name is already recorded with the payment (the payment
// record's paid-by field, typed on the transaction entry form and on
// the profile payment form) and already shown on the transaction list,
// the profile payment history, the Quick Collect receipt card, and the
// WhatsApp receipt draft. The missing piece was the printed receipt:
// the receipt object never carried the payer name, so no printed
// layout showed it. This module normalizes the name and builds the
// receipt field for it; the receipt builder carries it, every printed
// layout prints it where given, and the slip model carries it on its
// method line. A transaction without one shows only the customer —
// no line at all, on any layout.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const TRANSACTION_PAYER_NAME_MAX_LENGTH = 100;

function escapeTransactionPayerHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The payer name as plain words: line breaks folded to spaces,
 * trimmed, capped at 100 characters (the same cap the payment record
 * enforces). '' when there is no name to show.
 */
const PAYER_PLACEHOLDERS = new Set(['n/a', 'na', 'not set', 'notset', 'none', 'null', 'unknown', '-', '--', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);

function isPayerPlaceholder(text) {
  const folded = text.toLowerCase().replace(/[.\u06d4,;:!]+$/, '');
  if (PAYER_PLACEHOLDERS.has(folded)) return true;
  // Compound placeholder ('n/a - unknown'): every token is a
  // placeholder word. A pure Urdu name carrying one such word
  // beside a real name is never a placeholder.
  const tokens = folded.split(/[\s\-\u2013\u2014\/|,;:\u2022\u00b7]+/).filter(Boolean);
  return tokens.length > 1 && tokens.every((tok) => ['n', 'a', 'na', 'not', 'set', 'none', 'null', 'unknown', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645'].includes(tok));
}

function cleanPayerText(value) {
  if (typeof value !== 'string') return '';
  // Bidi overrides, zero-width marks, and control marks never
  // belong in a printed name; the Urdu joining marks stay, they
  // shape the script.
  const text = value
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return isPayerPlaceholder(text) ? '' : text;
}

function safePayerField(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}

export function normalizeTransactionPayerName(value) {
  const text = cleanPayerText(value);
  if (!text) return '';
  // Cap without splitting a surrogate pair or leaving a tail space.
  return text.slice(0, TRANSACTION_PAYER_NAME_MAX_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd();
}

/** The payer name recorded on a payment, or '' when none was given. */
export function transactionPayerNameOf(payment) {
  if (!payment || typeof payment !== 'object') return '';
  // A placeholder or a damaged getter in one field never hides
  // the payer recorded in the next.
  for (const key of ['paidBy', 'paidByName']) {
    const name = normalizeTransactionPayerName(safePayerField(payment, key));
    if (name) return name;
  }
  return '';
}

/**
 * The payer field for the A4 receipt's fields array: [] when the
 * receipt carries no payer name, else one [label, name] entry to
 * spread into the array, right after the sender entry.
 */
export function transactionPayerReceiptField(receipt) {
  const name = transactionPayerNameOf(receipt);
  if (!name) return [];
  return [['Paid by / ادا کنندہ', name]];
}

/**
 * The payer field for the thermal receipt layouts: '' when the receipt
 * carries no payer name, else the receipt-field div with the caller's
 * label (thermal-58 passes 'Paid by', thermal-80 passes the bilingual
 * label). The name is always escaped.
 */
export function transactionPayerReceiptFieldHtml(receipt, label) {
  const name = transactionPayerNameOf(receipt);
  if (!name) return '';
  const cleanLabel = cleanPayerText(label) || 'Paid by';
  return `<div class="receipt-field"><dt>${escapeTransactionPayerHtml(cleanLabel)}:</dt><dd>${escapeTransactionPayerHtml(name)}</dd></div>`;
}
