// Plan 423 — History quick jump from a payment line to its receipt.
// A payment line in the history gives no way to open its receipt, so
// reprinting one means searching for it by number first. This module
// supplies the missing piece: given a shown history entry, it resolves
// exactly the receipt that payment carries — the stored number first,
// else the derived number the receipt builder prints for a payment
// with no stored number — plus how many times that receipt is already
// recorded as reprinted in the reprint register. It navigates only:
// it reads the bills and the reprint list it is handed, writes to no
// store, and changes no bill, payment, receipt, or customer record.
// The receipt itself opens through the same print path the month-card
// payment rows already use; this module only says which receipt to
// open. A charge line is the bill itself and a credit line belongs to
// no bill, so neither is a payment line and neither jumps.
export const HISTORY_JUMP_TO_RECEIPT_NO_RECEIPT_TEXT = 'This payment has no receipt to open.';
export const HISTORY_JUMP_TO_RECEIPT_BUTTON_TEXT = 'Receipt';
export const HISTORY_JUMP_TO_RECEIPT_BUTTON_CLASS = 'hjr-receipt-button';
export const HISTORY_JUMP_TO_RECEIPT_PAYMENT_TYPES = Object.freeze([
  'payment',
  'advance',
  'adjustment',
  'refund',
]);

function foldReceiptDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
function cleanReceiptText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return foldReceiptDigits(value.normalize('NFKC'))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').trim();
}
function cleanReceiptKey(value) {
  return cleanReceiptText(value).toLowerCase();
}
function validReceiptMonth(value) {
  const month = cleanReceiptText(value);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : '';
}
function validReceiptDate(value) {
  const date = cleanReceiptText(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]);
  if (month < 1 || month > 12) return '';
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return Number(m[3]) >= 1 && Number(m[3]) <= days ? date : '';
}
function saneStoredReceiptNumber(value) {
  if (typeof value !== 'string') return '';
  // A stored number is one token: whitespace, controls or bidi marks
  // mean it was damaged or forged, so the derived number stands.
  if (/[\s\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/.test(value.trim())) return '';
  return cleanReceiptText(value);
}

export function historyJumpToReceiptIsPaymentEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  return HISTORY_JUMP_TO_RECEIPT_PAYMENT_TYPES.includes(cleanReceiptKey(entry.type));
}

export function historyJumpToReceiptShownEntry(shown, rowIndex) {
  if (!Array.isArray(shown)) return null;
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= shown.length) return null;
  const entry = shown[rowIndex];
  return entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : null;
}

// The derived receipt number, restated from the receipt builder so
// this module stays import-free: REC-YYMM-CCCC-XXXX, where YYMM comes
// from the payment date (else the bill month), CCCC is the customer
// number padded to four digits, and XXXX is the last four alphanumeric
// characters of the payment id, upper-cased ('1001' when the payment
// carries no id). A payment with a stored number keeps that number.
export function historyJumpToReceiptNumber(payment, customerNumber, billMonth) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return '';
  const stored = saneStoredReceiptNumber(payment.receiptNumber)
    || saneStoredReceiptNumber(payment.permanentReceiptNumber);
  if (stored) return stored;
  const date = validReceiptDate(payment.date);
  const month = validReceiptMonth(billMonth);
  const digits = date
    ? date.replace(/-/g, '').slice(2, 6)
    : month
      ? month.replace(/-/g, '').slice(2, 6)
      : '2601';
  const rawCustomer = typeof customerNumber === 'number'
    ? (Number.isFinite(customerNumber) && customerNumber > 0 ? String(Math.trunc(customerNumber)) : '0')
    : cleanReceiptText(customerNumber);
  const customerPart = (/^\d+$/.test(rawCustomer) ? rawCustomer : '0').padStart(4, '0');
  const idText = cleanReceiptText(payment.id).replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
  const idPart = idText ? idText.padStart(4, '0') : '1001';
  return `REC-${digits}-${customerPart}-${idPart}`;
}

// How many times this receipt number is already recorded as reprinted
// in the reprint register: the register matches by receipt number, so
// this counts entries carrying exactly the same number, trimmed.
export function historyJumpToReceiptReprintCount(reprints, receiptNumber) {
  const number = cleanReceiptText(receiptNumber);
  if (!number) return 0;
  if (!Array.isArray(reprints)) return 0;
  let count = 0;
  for (const item of reprints) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    if (saneStoredReceiptNumber(item.receiptNumber) === number) count += 1;
  }
  return count;
}

export function historyJumpToReceiptTarget(entry, bills, reprints, customerNumber) {
  if (!historyJumpToReceiptIsPaymentEntry(entry)) return null;
  const ref = cleanReceiptText(entry.ref);
  if (!ref) return null;
  if (!Array.isArray(bills)) return null;
  const found = [];
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
    const payments = Array.isArray(bill.payments) ? bill.payments : [];
    for (const payment of payments) {
      if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
      if (cleanReceiptText(payment.id) === ref) found.push({ bill, payment });
    }
  }
  if (found.length !== 1) return null;
  const { bill, payment } = found[0];
  const receiptNumber = historyJumpToReceiptNumber(payment, customerNumber, bill.month);
  return {
    month: validReceiptMonth(bill.month),
    paymentId: cleanReceiptText(payment.id),
    receiptNumber,
    reprintCount: historyJumpToReceiptReprintCount(reprints, receiptNumber),
  };
}

export function historyJumpToReceiptButtonText(target) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) return HISTORY_JUMP_TO_RECEIPT_BUTTON_TEXT;
  const count = target.reprintCount;
  if (Number.isInteger(count) && count > 0 && count <= 9999) {
    return `${HISTORY_JUMP_TO_RECEIPT_BUTTON_TEXT} · REPRINT ×${count}`;
  }
  return HISTORY_JUMP_TO_RECEIPT_BUTTON_TEXT;
}
