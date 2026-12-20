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
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
}
function rememberedCleanText(value) {
  if (typeof value !== 'string') return '';
  // NFKC folds fullwidth spellings; tatweel, isolates, the Arabic
  // letter mark and soft hyphens are ride-alongs, never letters.
  return value.normalize('NFKC')
    .replace(/[\u00AD\u061C\u0640\u180E\u2066-\u2069]/g, '')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function rememberedFlagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    return ['true', 'yes', 'y', '1', 'archived', 'deleted'].includes(rememberedCleanText(value).toLowerCase());
  }
  return false;
}
function rememberedGone(record) {
  if (rememberedFlagOn(record?.archived) || rememberedFlagOn(record?.deleted)
    || rememberedFlagOn(record?.cancelled) || rememberedFlagOn(record?.canceled)
    || rememberedFlagOn(record?.voided)) return true;
  const status = rememberedCleanText(record?.status).toLowerCase();
  return ['void', 'voided', 'cancelled', 'canceled', 'deleted', 'archived'].includes(status);
}

function rememberedStrictDate(value) {
  if (typeof value !== 'string') return '';
  const text = rememberedAsciiDigits(rememberedCleanText(value)).replace(/\s+/g, '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // A year no payment this app holds can carry is a damaged date,
  // never the latest payment.
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? text : '';
}

function rememberedIdKey(value) {
  const text = rememberedAsciiDigits(
    typeof value === 'string' || typeof value === 'number' ? String(value) : '',
  );
  // Length-then-digits keeps natural order at any width, so a
  // fourteen-digit id still sorts after a thirteen-digit one.
  return text.split(/(\d+)/).map((part) => {
    if (!/^\d+$/.test(part)) return part;
    const stripped = part.replace(/^0+(?=\d)/, '');
    return `${String(stripped.length).padStart(6, '0')}${stripped}`;
  }).join('');
}

function rememberedAmountUsable(payment) {
  // A missing amount on an old record does not erase the payment;
  // a present amount must be real money — zero, negative, boolean
  // or hex is a reversal/damaged row, not a payment to remember.
  if (!payment || payment.amount === null || payment.amount === undefined) return true;
  const amount = payment.amount;
  // Real money only: at least one paisa, paisa-exact, and under
  // the nine-digit ceiling — a sub-paisa or absurd row is damaged.
  const sane = (n) => Number.isFinite(n) && n > 0 && n <= 999999999
    && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6 && Math.round(n * 100) >= 1;
  if (typeof amount === 'number') return sane(amount);
  if (typeof amount !== 'string') return false;
  const cleaned = rememberedAsciiDigits(rememberedCleanText(amount))
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.').replace(/\s/g, '');
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(cleaned)) return false;
  return sane(Number(cleaned.replace(/,/g, '')));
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
  // none of them may choose next month's method. One unreadable
  // row skips that row only, never the whole memory.
  const usable = [];
  for (let i = 0; i < list.length; i += 1) {
    try {
      const payment = list[i];
      if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
      if (rememberedGone(payment)) continue;
      const date = rememberedStrictDate(payment.date);
      if (date === '') continue;
      if (!rememberedAmountUsable(payment)) continue;
      const method = rememberedCleanText(payment.method);
      usable.push({ date, idKey: rememberedIdKey(payment.id), method });
    } catch { /* skip this payment row only */ }
  }
  if (usable.length === 0) return null;
  usable.sort((a, b) => a.date.localeCompare(b.date) || a.idKey.localeCompare(b.idKey));
  const last = usable[usable.length - 1];
  if (last.method === '') return null;
  // The offered spelling wins: ' jazzcash ', a fullwidth spelling
  // or 'Jazz Cash' remembers 'JazzCash', the exact select value.
  const keyOf = (text) => rememberedCleanText(text).toLowerCase().replace(/[\s_-]+/g, '');
  const key = keyOf(last.method);
  for (let i = 0; i < known.length; i += 1) {
    try {
      const candidate = known[i];
      if (typeof candidate === 'string' && keyOf(candidate) === key) return candidate.trim();
    } catch { /* skip this offered method only */ }
  }
  return null;
}

/**
 * The remembered method for one customer, or null.
 *
 * @param {Object} customer - the customer record ({ bills: [{ payments }] })
 * @param {Array<string>} methods - the methods the screen offers
 * @returns {string|null} the method of the customer's last payment, or null
 */
export function rememberedPaymentMethod(customer, methods) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  let bills;
  try {
    // A gone customer remembers nothing; an unreadable record is
    // unknown, never guessed live.
    if (rememberedGone(customer)) return null;
    bills = Array.isArray(customer.bills) ? customer.bills : [];
  } catch {
    return null;
  }
  const payments = [];
  for (let i = 0; i < bills.length; i += 1) {
    try {
      const billPayments = bills[i]?.payments;
      if (!Array.isArray(billPayments)) continue;
      for (let k = 0; k < billPayments.length; k += 1) {
        try { payments.push(billPayments[k]); } catch { /* skip this payment only */ }
      }
    } catch { /* skip this bill only */ }
  }
  return rememberedPaymentMethodOfPayments(payments, methods);
}
