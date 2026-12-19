// Plan 392 — Find a transaction by receipt number: one search that
// finds the transaction carrying a typed receipt number and opens
// it with customer, amount, date, and method — or says plainly that
// no such receipt exists. Search only: it never changes any bill,
// payment, or receipt record. A voided payment's number is still
// found, because voided rows stay in history, so a number from a
// returned series resolves like any other. Pure; no store — it
// imports only the pure display formatter (receipt-sequence.js),
// itself import-free, so the Plan 392 invariant (no store key,
// no storage access) still holds.
import { formatReceiptDisplayNumber } from './receipt-sequence.js';

export const RECEIPT_NUMBER_MAX_LENGTH = 64;

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits fold to ASCII, so a number
// typed on an Urdu keyboard finds the same receipt as the printed one.
function foldDigits(value) {
  return value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));
}

// Only a plain string / finite number / bigint is text. An object,
// array, boolean or symbol from damaged storage is '' — never
// "[object Object]", "true" or a thrown conversion.
function text(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'bigint') return String(value);
  return '';
}

function field(row, key) {
  try { return row?.[key]; } catch { return undefined; }
}

// One display line: control/invisible characters gone, whitespace
// collapsed, capped — a crafted name or number cannot forge a second
// line (a fake VOID / amount) under the real one.
function cleanLine(value, cap = 80) {
  return foldDigits(text(value).normalize('NFKC'))
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\ufeff\u00ad]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, cap);
}

// A plain typed/stored figure only: grouped thousands and Urdu digits
// read; hex, exponent, trailing junk and wrapped shapes do not.
function strictAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const amount = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

// The typed number as printed: surrounding space gone, uppercased,
// inner spaces dropped, capped. '' when nothing usable was typed —
// a bare '#' carries no number either, so it reads as empty and the
// search asks for a number instead of reporting a missing '#'.
export function normalizeReceiptNumber(value) {
  const cleaned = foldDigits(text(value).normalize('NFKC'))
    .replace(/[\u200b-\u200f\ufeff\u00ad]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase()
    .slice(0, RECEIPT_NUMBER_MAX_LENGTH);
  return cleaned === '#' ? '' : cleaned;
}

// The receipt number a transaction row carries: the stored number
// first, then the stored permanent number, then — only when the
// caller supplies one — the caller's deterministic derivation
// (same shape the receipt verification lookup uses). '' when the
// row carries no number at all. A throwing deriver never breaks
// the search; it just means no derived number.
export function receiptNumberOfRow(row, deriveReceiptNumber) {
  if (!row || typeof row !== 'object') return '';
  // A damaged stored shape (array/object/boolean) falls through to the
  // permanent number, then to the deriver — it never becomes the ref.
  const stored = cleanLine(field(row, 'receiptNumber'), RECEIPT_NUMBER_MAX_LENGTH)
    || cleanLine(field(row, 'permanentReceiptNumber'), RECEIPT_NUMBER_MAX_LENGTH);
  if (stored) return stored;
  if (typeof deriveReceiptNumber === 'function') {
    try {
      const derived = cleanLine(deriveReceiptNumber({
        customerNumber: field(row, 'customerNumber'),
        paymentDate: field(row, 'date'),
        paymentId: field(row, 'paymentId') ?? field(row, 'id'),
        billMonth: field(row, 'month')
      }), RECEIPT_NUMBER_MAX_LENGTH);
      if (derived) return derived;
    } catch {
      return '';
    }
  }
  return '';
}

// The first transaction whose receipt number equals the typed
// number (case and spacing ignored), or whose global receipt sequence
// equals the typed digits, or null. A typed sequence wins over a stored
// number: the sequence is what the receipt card shows, so "1" finds
// receipt 1 even when a physical receipt-book integer 1 exists
// elsewhere. The display number is typed with its hash and padding —
// "276", "0276", "#276" and "#0276" all find receipt 276: one leading
// '#' is stripped and leading zeros are dropped before the sequence
// comparison. Voided rows are searched like any other — a voided
// payment is still found.
// The input list is never changed.
export function findTransactionByReceiptNumber(transactions, query, { deriveReceiptNumber } = {}) {
  const wanted = normalizeReceiptNumber(query);
  if (!wanted) return null;
  if (!Array.isArray(transactions)) return null;
  const digits = wanted.replace(/^#/, '').replace(/^0+(?=\d)/, '');
  if (/^\d+$/.test(digits)) {
    for (const row of transactions) {
      // A sequence stored as a digit string (damaged/imported ledger)
      // is the same sequence; a float, negative or throwing row is not.
      const raw = field(row, 'receiptSequence');
      let seq = '';
      if (Number.isSafeInteger(raw) && raw > 0) seq = String(raw);
      else if (typeof raw === 'string' && /^\d{1,15}$/.test(foldDigits(raw.trim()))) {
        seq = foldDigits(raw.trim()).replace(/^0+(?=\d)/, '');
        if (seq === '0') seq = '';
      }
      if (seq && seq === digits) return row;
    }
  }
  for (const row of transactions) {
    const ref = receiptNumberOfRow(row, deriveReceiptNumber);
    if (ref && normalizeReceiptNumber(ref) === wanted) return row;
  }
  return null;
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5) — the Plan 385/386 convention.
export function formatReceiptSearchAmount(value) {
  // A missing or damaged figure is "not a number", never zero —
  // Number(null) is 0, and a missing amount must never be printed as
  // PKR 0 (the Plan 386 finiteCents lesson). Only a plain figure
  // (grouped / Urdu digits included) prints.
  const amount = strictAmount(value);
  if (amount === null) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The result line for the search: the found transaction with its
// customer, amount, date, and method (VOID flagged when voided),
// or the plain not-found line. '' query asks for a number first.
export function receiptNumberSearchLineText(query, row) {
  const wanted = normalizeReceiptNumber(query);
  if (!wanted) return 'Type a receipt number.';
  if (!row || typeof row !== 'object') return `No receipt ${wanted} exists.`;
  const ref = cleanLine(formatReceiptDisplayNumber(row), RECEIPT_NUMBER_MAX_LENGTH) || receiptNumberOfRow(row) || wanted;
  const number = foldDigits(text(field(row, 'customerNumber')).trim());
  const who = `#${/^\d+$/.test(number) ? number.replace(/^0+(?=\d)/, '') : '?'} ${cleanLine(field(row, 'customerName')) || 'Customer'}`;
  const found = `Receipt ${ref} — ${who}, ${formatReceiptSearchAmount(field(row, 'amount'))}, ${cleanLine(field(row, 'date'), 32) || 'no date'}, ${cleanLine(field(row, 'method'), 40) || 'no method'}`;
  const voidedAt = field(row, 'voidedAt');
  const voided = field(row, 'voided') === true || (typeof voidedAt === 'string' && voidedAt.trim() !== '') || (typeof voidedAt === 'number' && Number.isFinite(voidedAt));
  return voided ? `${found} · VOID` : found;
}

// The receipt line on a transaction row's details: '' when the row
// carries no receipt number, so a row without one shows nothing
// extra. Always escaped. The caller may pass the same deterministic
// deriver the receipt verification lookup uses, so a payment with
// no stored number still shows its derived code (REC-…) — the
// code the removed 'Today on this device' box used to show for
// today's payments. Display shows the formatted sequence first
// (#0276); the stored/derived number underneath is the identity
// the search and void flows still read (receiptNumberOfRow is
// untouched) — display priority changes, identity does not.
export function receiptNumberSearchRowMarkup(row, deriveReceiptNumber) {
  const ref = cleanLine(formatReceiptDisplayNumber(row), RECEIPT_NUMBER_MAX_LENGTH) || receiptNumberOfRow(row, deriveReceiptNumber);
  if (!ref) return '';
  return ` · Receipt ${escapeHtml(ref)}`;
}
