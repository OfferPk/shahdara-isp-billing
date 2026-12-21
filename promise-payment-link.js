// Transaction linked to the collection promise it fulfils (Plan 399):
// a customer promises "I will pay by Friday" and then pays, but the
// payment is never linked to the promise, so the promise stays open
// and the collector chases a customer who already paid. One link
// record joins a transaction to the promise it fulfils — the promise
// reference, the transaction reference, and the date — recorded when
// the payment is entered. The link rides the payment record itself
// (the same field the payment validator keeps), so it needs no store
// of its own: the record is the link.
//
// A fulfilled promise shows its payment and the payment shows its
// promise, resolved by scanning the transaction rows — the promise
// record itself is never written to. The link links only: it closes
// nothing by itself, it never fills the promise's paid date or
// amount, and it never changes any bill, payment total, promise
// record, or customer record by itself. An unlinked promise stays
// open and shows nothing extra; a payment with no link shows
// nothing extra. A voided payment never counts as fulfilling a
// promise — voided receipts are frozen history.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Inputs are never mutated.

export const PROMISE_PAYMENT_LINK_PROMISE_ID_MAX_LENGTH = 64;

const PROMISE_LINK_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const PROMISE_LINK_PLACEHOLDERS = new Set(['', '-', 'null', 'undefined', 'none', 'n/a', 'na', 'unknown', 'missing', 'placeholder', 'tbd', '?', 'نامعلوم', 'معلوم نہیں', 'معلومنہیں', '__proto__', 'constructor', 'prototype']);
function safePromiseRead(obj, key) { try { return obj?.[key]; } catch { return undefined; } }
function cleanPromiseLinkText(value) {
  // Control, bidi and zero-width marks fold away with line breaks, so
  // an id can never hide characters or break the one-line display.
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  return typeof text === 'string'
    ? text.replace(/[\u200b\u2060\ufeff\u202a-\u202e\u2066-\u2069]+/g, '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}
function isPromiseLinkPlaceholder(value) {
  const raw = cleanPromiseLinkText(value).toLowerCase();
  const cleaned = raw.replace(/^[\s.:۔،-]+|[\s.:۔،-]+$/g, '');
  return PROMISE_LINK_PLACEHOLDERS.has(raw) || PROMISE_LINK_PLACEHOLDERS.has(cleaned)
    || (raw !== '' && cleaned === '');
}
function firstPromiseLinkText(record, keys) {
  for (const key of keys) {
    const cleaned = cleanPromiseLinkText(safePromiseRead(record, key));
    if (cleaned && !isPromiseLinkPlaceholder(cleaned)) return cleaned;
  }
  return '';
}
function foldPromiseLinkDigits(value) {
  return value
    .replace(/([0-9])\uFE0F?\u20E3/g, '$1')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[\u0966-\u096f]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u09e6-\u09ef]/g, (ch) => String(ch.charCodeAt(0) - 0x09e6));
}
function canonicalPromiseLinkDate(value) {
  const folded = foldPromiseLinkDigits(cleanPromiseLinkText(value))
    .replace(/^(\d{4})[/.](\d{2})[/.](\d{2})/, '$1-$2-$3')
    .replace(/^(\d{4}-\d{2}-\d{2})[T ].*$/, '$1');
  return isStrictPromisePaymentLinkDate(folded) ? folded : '';
}

// Strict money read: a boolean, array, hex or exponent string is
// never an amount; a plain decimal string (Urdu digits included)
// still reads, because form fields hand numbers over as text.
function strictPromiseAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN;
  if (typeof value !== 'string') return NaN;
  let text = foldPromiseLinkDigits(value.trim())
    .replace(/^(?:rs:|rs\.?|pkr|روپے)\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|روپے)$/i, '')
    .replace(/\s*\/-$/, '');
  let multiplier = 1;
  const word = /^(\d+(?:\.\d+)?)\s+(lakh|lac|ہزار|hazar|لاکھ)$/i.exec(text);
  if (word) {
    multiplier = /lakh|lac|لاکھ/i.test(word[2]) ? 100000 : 1000;
    text = word[1];
  }
  if (/^-?\d{1,3}(?: \d{2,3})+(\.\d+)?$/.test(text)) {
    const parts = text.replace(/^-/, '').split('.')[0].split(' ');
    const grouped = parts[parts.length - 1].length === 3
      && parts.slice(1, -1).every((part) => part.length === 2 || part.length === 3);
    if (!grouped) return NaN;
    text = text.replace(/ /g, '');
  }
  return /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(\.\d+)?$/.test(text)
    ? Math.round(Number(text.replace(/,/g, '')) * multiplier * 100) / 100 : NaN;
}
function strictPromiseCentsAmount(record, keys) {
  for (const key of keys) {
    const value = safePromiseRead(record, key);
    if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value) / 100;
    if (typeof value === 'string' && /^\d+$/.test(foldPromiseLinkDigits(value.trim()))) {
      return Number(foldPromiseLinkDigits(value.trim())) / 100;
    }
  }
  return NaN;
}

function isPromiseLinkLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictPromisePaymentLinkDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  let limit = PROMISE_LINK_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isPromiseLinkLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

/**
 * Normalize one promise-payment link record. A link needs the
 * promise it fulfils (promiseId) and a date: the date supplied on
 * the link, else the fallback date (the payment's own day). The
 * value may be an object { promiseId, date } or a plain string
 * (the promise id only, dated by the fallback). A link with no
 * promise id, or with a date that is neither strict on the link
 * nor strict as a fallback, is refused and reads as null, never
 * silently kept. The promise id caps at 64 chars and is kept
 * exactly as given, never stored raw beyond the cap.
 */
export function normalizePromisePaymentLink(raw, fallbackDate) {
  if (typeof raw === 'string' || typeof raw === 'number') raw = { promiseId: raw };
  if (!raw || typeof raw !== 'object') return null;
  const promiseId = firstPromiseLinkText(raw, ['promiseId', 'promise_id', 'promiseID', 'linkedPromiseId'])
    .slice(0, PROMISE_PAYMENT_LINK_PROMISE_ID_MAX_LENGTH);
  if (!promiseId || isPromiseLinkPlaceholder(promiseId)) return null;
  const rawDate = firstPromiseLinkText(raw, ['date', 'linkedDate', 'paymentDate']);
  const date = canonicalPromiseLinkDate(rawDate) || canonicalPromiseLinkDate(fallbackDate);
  if (!date) return null;
  return { promiseId, date };
}

/**
 * The promise-payment link on a payment record, or null when the
 * payment carries none. Reads the same field the payment validator
 * keeps, so a link recorded with the payment is the link shown.
 * The fallback date is the payment's own day.
 */
export function promisePaymentLinkOf(payment) {
  if (!payment || typeof payment !== 'object') return null;
  const link = safePromiseRead(payment, 'promiseLink') ?? safePromiseRead(payment, 'promise_link');
  return normalizePromisePaymentLink(link, safePromiseRead(payment, 'date'));
}

/**
 * One promise record, read defensively: the fields the link needs
 * (id, customer, promised date, promised amount, paid date) with
 * nothing else. A record with no id, no customer, no strict
 * promised date, or no positive promised amount reads as null, so
 * a damaged record can never offer itself as a promise to fulfil.
 * The customer match is case-insensitive, so a promise recorded
 * under a differently-cased id still belongs to its customer.
 */
function cleanPromiseRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const id = firstPromiseLinkText(record, ['id', 'promiseId']);
  const customer = firstPromiseLinkText(record, ['customer', 'customerId', 'customer_id', 'customerName']);
  const promisedDate = canonicalPromiseLinkDate(firstPromiseLinkText(record, ['promisedDate', 'promised_date', 'dueDate']));
  if (!id || !customer || !promisedDate) return null;
  let amountPromised = strictPromiseAmount(safePromiseRead(record, 'amountPromised'));
  if (!Number.isFinite(amountPromised)) amountPromised = strictPromiseAmount(safePromiseRead(record, 'promisedAmount'));
  if (!Number.isFinite(amountPromised)) amountPromised = strictPromiseAmount(safePromiseRead(record, 'amount'));
  if (!Number.isFinite(amountPromised)) {
    amountPromised = strictPromiseCentsAmount(record, ['amountPromisedCents', 'promisedAmountCents']);
  }
  if (!Number.isFinite(amountPromised) || amountPromised <= 0) return null;
  const paidDateRaw = firstPromiseLinkText(record, ['paidDate', 'paid_date', 'paidOn']);
  // A paid date that is present but damaged means the promise may
  // already be paid: refuse the record instead of offering it again.
  const paidDate = paidDateRaw ? canonicalPromiseLinkDate(paidDateRaw) : '';
  if (paidDateRaw && !paidDate) return null;
  return { id, customer, amountPromised, promisedDate, paidDate };
}

function byPromisedThenId(a, b) {
  if (a.promisedDate !== b.promisedDate) return a.promisedDate < b.promisedDate ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The customer's still-unpaid promises — open or overdue, the
 * ones a payment can fulfil — earliest promised date first. A
 * promise that already carries a paid date is never offered: it
 * was already paid, so no new payment can fulfil it. The customer
 * may be the customer record ({ id, name }) or a plain id string:
 * the promise's customer field is operator-typed free text, so it
 * is matched against the id and the name alike, case-insensitively.
 * The list never mutates its input.
 */
export function openPromisesForCustomer(promises, customer) {
  if (!Array.isArray(promises)) return [];
  const keys = new Set();
  const candidates = typeof customer === 'string'
    ? [customer]
    : (customer && typeof customer === 'object' ? [safePromiseRead(customer, 'id'), safePromiseRead(customer, 'name')] : []);
  for (const field of candidates) {
    const key = cleanPromiseLinkText(field).toLowerCase();
    if (key) keys.add(key);
  }
  if (keys.size === 0) return [];
  const out = [];
  for (const record of promises) {
    const clean = cleanPromiseRecord(record);
    if (!clean) continue;
    if (!keys.has(clean.customer.toLowerCase())) continue;
    if (clean.paidDate) continue;
    out.push(clean);
  }
  // One promise id is one promise, even when storage repeats the row.
  const seen = new Set();
  return out.sort(byPromisedThenId).filter((row) => {
    if (seen.has(row.id.toLowerCase())) return false;
    seen.add(row.id.toLowerCase());
    return true;
  });
}

/**
 * The entry-form options for the promise picker: a blank "no
 * promise" option first, then one option per unpaid promise —
 * "Rs 3,000 promised by 2026-11-10 (CP-…)". The value is the
 * promise id. Every word is always escaped. The selected id is
 * honoured when it names one of the options.
 */
export function promisePaymentLinkSelectOptions(promises, selectedId) {
  const wanted = cleanPromiseLinkText(selectedId);
  const seen = new Set();
  const open = [];
  for (const record of (Array.isArray(promises) ? promises : [])) {
    const clean = cleanPromiseRecord(record);
    // The picker offers unpaid promises only, once each — a paid or
    // duplicated row is never offered for a second fulfilment.
    if (!clean || clean.paidDate || seen.has(clean.id.toLowerCase())) continue;
    seen.add(clean.id.toLowerCase());
    open.push(clean);
  }
  open.sort(byPromisedThenId);
  const selected = open.find((row) => row.id.toLowerCase() === wanted.toLowerCase())?.id || '';
  const blank = `<option value=""${selected ? '' : ' selected'}>No promise</option>`;
  const options = open.map((clean) => {
    const amountText = Number.isInteger(clean.amountPromised) ? String(clean.amountPromised) : clean.amountPromised.toFixed(2);
    const label = `Rs ${amountText} promised by ${clean.promisedDate} (${clean.id})`;
    return `<option value="${escapePromiseLinkHtml(clean.id)}"${clean.id === selected ? ' selected' : ''}>${escapePromiseLinkHtml(label)}</option>`;
  }).join('');
  return blank + options;
}

function escapePromiseLinkHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The payment fulfilling a promise, found by scanning flat
 * transaction rows (the listTransactions projection, which
 * carries the normalized link) for the row whose link names the
 * promise — or null when no payment fulfils it. A voided payment
 * never counts: voided receipts are frozen history, not a kept
 * promise. When several payments link the same promise, the
 * earliest dated one wins (then the lowest payment id), so the
 * promise shows one payment, deterministically.
 */
export function paymentFulfillingPromise(promiseId, rows) {
  const wanted = cleanPromiseLinkText(promiseId);
  if (!wanted || !Array.isArray(rows)) return null;
  let found = null;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    // Voided in any stored spelling never counts as fulfilment.
    const status = cleanPromiseLinkText(safePromiseRead(row, 'status')).toLowerCase()
      .replace(/^[\s.:۔،-]+|[\s.:۔،-]+$/g, '');
    const voidedFlag = safePromiseRead(row, 'voided');
    const voidedText = cleanPromiseLinkText(voidedFlag).toLowerCase().replace(/^[\s.:۔،-]+|[\s.:۔،-]+$/g, '');
    const voidedAt = firstPromiseLinkText(row, ['voidedAt', 'voided_at']);
    if (voidedFlag === true || voidedFlag === 1
      || ['true', 'yes', 'on', '1', 'ہاں', 'منسوخ'].includes(voidedText)
      || voidedAt || ['void', 'voided', 'cancelled', 'canceled', 'reversed', 'منسوخ', 'رد'].includes(status)) continue;
    const link = promisePaymentLinkOf(row);
    if (!link || link.promiseId.toLowerCase() !== wanted.toLowerCase()) continue;
    if (!found) { found = row; continue; }
    const rowDate = canonicalPromiseLinkDate(safePromiseRead(row, 'date'));
    const foundDate = canonicalPromiseLinkDate(safePromiseRead(found, 'date'));
    // A strict-dated payment always beats a damaged-date row; among
    // strict dates the earliest wins, then the lowest payment id.
    if (rowDate && !foundDate) { found = row; continue; }
    if (rowDate && foundDate && rowDate !== foundDate) {
      if (rowDate < foundDate) found = row;
    } else if (Boolean(rowDate) === Boolean(foundDate)
      && cleanPromiseLinkText(safePromiseRead(row, 'paymentId') ?? safePromiseRead(row, 'id'))
        < cleanPromiseLinkText(safePromiseRead(found, 'paymentId') ?? safePromiseRead(found, 'id'))) {
      found = row;
    }
  }
  return found;
}

/**
 * The link in plain words. With the fulfilling payment supplied:
 * "Fulfils promise CP-… — Rs 3,000 on 2026-11-10". Without it:
 * "Fulfils promise CP-…". Empty when the link has nothing to
 * say. The returned text is unescaped: callers that put it in
 * HTML must escape it, as the markup helper below does.
 */
export function promisePaymentLinkLineText(link, payment) {
  const normalized = normalizePromisePaymentLink(link, safePromiseRead(link, 'date'));
  if (!normalized) return '';
  let text = `Fulfils promise ${normalized.promiseId}`;
  if (payment && typeof payment === 'object') {
    const amount = strictPromiseAmount(safePromiseRead(payment, 'amount'));
    const date = canonicalPromiseLinkDate(safePromiseRead(payment, 'date'));
    if (Number.isFinite(amount) && amount > 0) text += ` — Rs ${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
    if (date) text += ` on ${date}`;
  }
  return text;
}

/**
 * The link as it appears beside a transaction: a ' · …' suffix
 * for the payment-meta line, or '' when the payment carries no
 * link, so a transaction without one shows nothing extra. The
 * promise id is always escaped.
 */
export function promisePaymentLinkMarkup(payment) {
  const link = promisePaymentLinkOf(payment);
  if (!link) return '';
  return ` · ${escapePromiseLinkHtml(promisePaymentLinkLineText(link))}`;
}

/**
 * The receipt reference printed for a payment: the payment's real
 * stored receipt number, else its permanent receipt number (the
 * same read the receipt-number search uses). Never derived or
 * fabricated — a payment carrying neither yields ''.
 */
export function promiseLinkReceiptRef(payment) {
  // An empty stored number falls through to the permanent one; a
  // non-string value is never printed as [object Object].
  if (!payment || typeof payment !== 'object') return '';
  return firstPromiseLinkText(payment, ['receiptNumber', 'receiptNo', 'receipt_no']).slice(0, 64)
    || firstPromiseLinkText(payment, ['permanentReceiptNumber', 'permanentReceiptNo']).slice(0, 64);
}

/**
 * The fulfilment line on a promise's display: "Linked payment:
 * PKR 3,000 on 2026-11-10 (receipt RCPT-…)." — the payment that
 * fulfils this promise, found by scanning the transaction rows.
 * '' when no payment fulfils the promise, so an unlinked promise
 * stays open and shows nothing extra. The amount formatter is
 * the caller's (the app's PKR formatter); without one the amount
 * reads as plain "Rs <amount>". The line says "linked", never
 * "kept" or "paid": the link links only and closes nothing by
 * itself, so the promise record still carries its own status.
 */
export function promiseFulfilmentLineHtml(promise, rows, formatAmount) {
  const clean = cleanPromiseRecord(promise);
  if (!clean) return '';
  const payment = paymentFulfillingPromise(clean.id, rows);
  if (!payment) return '';
  const fmt = typeof formatAmount === 'function' ? formatAmount : (amount) => `Rs ${amount}`;
  const amount = strictPromiseAmount(safePromiseRead(payment, 'amount'));
  const date = canonicalPromiseLinkDate(safePromiseRead(payment, 'date'));
  const ref = promiseLinkReceiptRef(payment);
  let text = 'Linked payment:';
  if (Number.isFinite(amount) && amount > 0) {
    let formatted;
    try { formatted = fmt(amount); } catch { formatted = `Rs ${amount}`; }
    text += ` ${escapePromiseLinkHtml(cleanPromiseLinkText(formatted) || `Rs ${amount}`)}`;
  }
  if (date) text += ` on ${escapePromiseLinkHtml(date)}`;
  if (ref) text += ` (receipt ${escapePromiseLinkHtml(ref)})`;
  return `<p>${text}.</p>`;
}
