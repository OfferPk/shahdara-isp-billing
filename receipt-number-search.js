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
  const line = foldDigits(text(value).normalize('NFKC'))
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...line].slice(0, cap).join('');
}
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'none', 'unknown', 'unknown customer', 'unknown person', 'not recorded', 'not available', 'no method', 'tbd', '\u2014', '\u2013', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const isPlaceholder = (value) => PLACEHOLDERS.has(
  text(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().toLowerCase().replace(/\s+/g, ' '),
);
// A placeholder stored number is no number: the permanent/derived
// number underneath stands instead of being blocked by 'null'/'N/A'.
const cleanRef = (value, cap = RECEIPT_NUMBER_MAX_LENGTH) => (isPlaceholder(value) ? '' : cleanLine(value, cap));
const FALSE_WORDS = new Set(['', 'false', '0', 'no', 'null', 'undefined', 'none', 'n/a', '-']);
const isVoidedShape = (row) => {
  const flag = field(row, 'voided');
  if (flag === true || (typeof flag === 'string' && ['true', 'yes', '1'].includes(flag.trim().toLowerCase()))) return true;
  const at = field(row, 'voidedAt');
  if (at === true) return true;
  if (typeof at === 'number') return Number.isFinite(at) && at > 0;
  if (typeof at === 'string') return !FALSE_WORDS.has(at.trim().toLowerCase());
  return false;
};
function validDate(value) {
  const match = foldDigits(text(value).trim()).match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/);
  if (!match) return '';
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso ? '' : iso;
}


// A plain typed/stored figure only: grouped thousands and Urdu digits
// read; hex, exponent, trailing junk and wrapped shapes do not.
function strictAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const amount = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

// The typed number as printed: surrounding space gone, uppercased,
// inner spaces dropped, capped. '' when nothing usable was typed —
// a bare '#' carries no number either, so it reads as empty and the
// search asks for a number instead of reporting a missing '#'.
export function normalizeReceiptNumber(value) {
  const cleaned = foldDigits(text(value).normalize('NFKC'))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase()
    // '##276' is the printed '#276' typed with a doubled hash, and
    // 'REC--1' is 'REC-1'; a bare run of hashes carries no number.
    .replace(/^#+/, '#')
    .replace(/-{2,}/g, '-')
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
  const stored = cleanRef(field(row, 'receiptNumber'))
    || cleanRef(field(row, 'permanentReceiptNumber'));
  if (stored) return stored;
  if (typeof deriveReceiptNumber === 'function') {
    try {
      const derived = cleanRef(deriveReceiptNumber({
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
export function findTransactionByReceiptNumber(transactions, query, options = {}) {
  const { deriveReceiptNumber } = options && typeof options === 'object' ? options : {};
  const wanted = normalizeReceiptNumber(query);
  if (!wanted) return null;
  if (!Array.isArray(transactions)) return null;
  const typedSeq = wanted.replace(/^#/, '').match(/^\+?(\d+)(?:\.0+)?$/);
  const digits = typedSeq ? typedSeq[1].replace(/^0+(?=\d)/, '') : '';
  if (digits) {
    for (const row of transactions) {
      // A sequence stored as a digit string (damaged/imported ledger)
      // is the same sequence; a float, negative or throwing row is not.
      const raw = field(row, 'receiptSequence');
      let seq = '';
      if (Number.isSafeInteger(raw) && raw > 0) seq = String(raw);
      else if (typeof raw === 'bigint' && raw > 0n && raw <= 999999999999999n) seq = String(raw);
      else if (typeof raw === 'string') {
        // '+276' and '276.0' are the same sequence 276 in damaged
        // or imported storage; a real fraction is not a sequence.
        const shape = foldDigits(raw.trim()).match(/^\+?(\d{1,15})(?:\.0+)?$/);
        if (shape) {
          seq = shape[1].replace(/^0+(?=\d)/, '');
          if (seq === '0') seq = '';
        }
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
  // A negative figure is damaged storage, never a printed amount.
  if (amount === null || amount < 0) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount === 0 ? 0 : amount)}`;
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
  const ref = cleanRef(formatReceiptDisplayNumber(row)) || receiptNumberOfRow(row) || wanted;
  const numberShape = foldDigits(text(field(row, 'customerNumber')).trim()).match(/^\+?\(?(\d{1,15})\)?$/);
  const number = numberShape ? numberShape[1].replace(/^0+(?=\d)/, '') : '';
  const name = isPlaceholder(field(row, 'customerName')) ? '' : cleanLine(field(row, 'customerName'));
  const method = isPlaceholder(field(row, 'method')) ? '' : cleanLine(field(row, 'method'), 40);
  const who = `#${number || '?'} ${name || 'Customer'}`;
  const found = `Receipt ${ref} — ${who}, ${formatReceiptSearchAmount(field(row, 'amount'))}, ${validDate(field(row, 'date')) || 'no date'}, ${method || 'no method'}`;
  return isVoidedShape(row) ? `${found} · VOID` : found;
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
  const ref = cleanRef(formatReceiptDisplayNumber(row)) || receiptNumberOfRow(row, deriveReceiptNumber);
  if (!ref) return '';
  return ` · Receipt ${escapeHtml(ref)}`;
}
