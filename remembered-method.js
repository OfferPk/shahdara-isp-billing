// Plan 431 — Quick Collect payment method remembered per customer.
//
// The regular who always pays by JazzCash should not have to choose the
// method again every month: the Quick Collect screen pre-selects the
// method of the customer's last payment. The module only remembers —
// it pre-selects nothing on its own and never writes anything.
//
// Rules, stated plainly:
//   - The remembered method is the method of the customer's latest
//     payment (latest date first; same-day ties break by payment id —
//     the same ordering the payment sheet already uses for its last
//     payment). A payment on any of the customer's bills counts.
//   - The method must be one of the methods the caller passes in; a
//     last payment whose method is missing, blank, or not in that
//     list remembers nothing.
//   - A customer with no past payment remembers nothing: null, and
//     the screen pre-selects nothing. The operator picks.
//   - No store: the method is derived from the payment records the
//     app already keeps. Nothing here reads storage, the clock, or
//     the network, and no input is mutated.
//   - This is not a preferred channel: what it reads is the last
//     payment, never the channel setting, and nothing here writes a
//     channel, a bill, a payment, or a customer record.

// QC method JS batch helpers: Urdu/Arabic digits read as typed, a
// date must be a real calendar date to be "latest", and same-day
// ids compare naturally (p-10 after p-9, 10 after 9).
function rememberedAsciiDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function rememberedStrictDate(value) {
  if (typeof value !== 'string') return '';
  const text = rememberedAsciiDigits(value.trim());
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? text : '';
}

function rememberedIdKey(value) {
  const text = rememberedAsciiDigits(
    typeof value === 'string' || typeof value === 'number' ? String(value) : '',
  );
  return text.split(/(\d+)/).map((part) => (/^\d+$/.test(part)
    ? part.padStart(12, '0') : part)).join('');
}

function rememberedAmountUsable(payment) {
  // A missing amount on an old record does not erase the payment;
  // a present amount must be real money — zero, negative, boolean
  // or hex is a reversal/damaged row, not a payment to remember.
  if (!payment || payment.amount === null || payment.amount === undefined) return true;
  const amount = payment.amount;
  if (typeof amount === 'number') return Number.isFinite(amount) && amount > 0;
  if (typeof amount !== 'string') return false;
  const cleaned = rememberedAsciiDigits(amount.trim()).replace(/\s/g, '');
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(cleaned)) return false;
  return Number(cleaned.replace(/,/g, '')) > 0;
}

/**
 * The remembered method from a list of payment records, or null.
 *
 * @param {Array} payments - payment records ({ date, id, method })
 * @param {Array<string>} methods - the methods the screen offers
 * @returns {string|null} the last payment's method, or null
 */
export function rememberedPaymentMethodOfPayments(payments, methods) {
  const list = Array.isArray(payments) ? payments : [];
  const known = Array.isArray(methods) ? methods : [];
  if (list.length === 0 || known.length === 0) return null;
  // Voided rows are history, an impossible date is never the
  // latest, and a zero/negative/damaged amount is not a payment:
  // none of them may choose next month's method.
  const usable = list.filter((payment) => payment && typeof payment === 'object'
    && payment.voided !== true && payment.voided !== 'true'
    && rememberedStrictDate(payment.date) !== ''
    && rememberedAmountUsable(payment));
  if (usable.length === 0) return null;
  const sorted = [...usable].sort((a, b) => {
    const dateA = rememberedStrictDate(a.date);
    const dateB = rememberedStrictDate(b.date);
    return dateA.localeCompare(dateB)
      || rememberedIdKey(a.id).localeCompare(rememberedIdKey(b.id));
  });
  const last = sorted[sorted.length - 1];
  const method = typeof last?.method === 'string' ? last.method.trim() : '';
  if (method === '') return null;
  // The offered spelling wins: ' jazzcash ' remembers 'JazzCash',
  // the exact value the select can hold.
  const key = method.toLowerCase().replace(/\s+/g, ' ');
  const canonical = known.find((candidate) => typeof candidate === 'string'
    && candidate.trim().toLowerCase().replace(/\s+/g, ' ') === key);
  return canonical ? canonical.trim() : null;
}

/**
 * The remembered method for one customer, or null.
 *
 * @param {Object} customer - the customer record ({ bills: [{ payments }] })
 * @param {Array<string>} methods - the methods the screen offers
 * @returns {string|null} the method of the customer's last payment, or null
 */
export function rememberedPaymentMethod(customer, methods) {
  if (!customer || typeof customer !== 'object') return null;
  const bills = Array.isArray(customer.bills) ? customer.bills : [];
  const payments = bills.flatMap((bill) => (Array.isArray(bill?.payments) ? bill.payments : []));
  return rememberedPaymentMethodOfPayments(payments, methods);
}
