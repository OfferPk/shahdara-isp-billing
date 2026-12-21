// Plan 413 — History first payment and first bill dates.
// The history never says when a customer's money story began —
// their first bill and their first payment — so the start of the
// relationship is a guess. This module supplies the missing piece:
// one first-dates line on the customer history (date of first bill,
// date of first payment, in plain words), drawn from existing
// records. It displays only and it changes nothing: it reads the
// entries the full history list already composes and writes to no
// store, so no bill, payment, or customer record is ever changed by
// the line itself. A bill is a charge entry; a payment is a payment
// or an advance that was not voided, because money that was voided
// was never paid, and a charge, a credit, a refund, or an adjustment
// is not a payment. A month-only date counts as the first of that
// month for ordering, the same rule the list uses, but it is shown
// exactly as recorded — a day is never guessed. A customer with no
// payment yet says so plainly, in the acceptance's own words.

export const HISTORY_FIRST_DATES_NO_BILL_TEXT = 'No bill yet';

export const HISTORY_FIRST_DATES_NO_PAYMENT_TEXT = 'no payment yet';

export const HISTORY_FIRST_DATES_DATE_NOT_RECORDED_TEXT = 'date not recorded';

function foldFirstDatesDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (d) => String(d.charCodeAt(0) - 0xFF10));
}
function unwrapFirstDatesCell(value) {
  let text = String(value ?? '')
    .replace(/[\u034F\uFE0F\u061D\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) {
    const m = /^([\[({])(.*)([\])}])$/.exec(text);
    if (!m || '([{'.indexOf(m[1]) !== ')]}'.indexOf(m[3])) break;
    text = m[2].replace(/\s+/g, ' ').trim();
  }
  return text;
}
function cleanFirstDatesKey(value) {
  if (typeof value !== 'string') return '';
  return foldFirstDatesDigits(value.normalize('NFKC'))
    .replace(/[\u034F\uFE0F\u061D\u0640\u00ad\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .trim().toLowerCase().replace(/^[\[({]+|[\])}]+$/g, '')
    .replace(/[.!?\u061f\u060c,;:()[\]]+$/u, '').trim();
}
function safeFirstDatesGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
const FIRST_DATES_GONE = new Set(['deleted', 'voided', 'void', 'trashed',
  'archived', 'cancelled', 'canceled', 'reversed']);
// Backup/restore snake_case spellings read as the same field; the
// stored entry itself is never rewritten.
function firstDatesField(entry, keys) {
  for (const key of keys) {
    const value = safeFirstDatesGet(entry, key);
    if (value !== null && value !== undefined && value !== '') return value;
  }
  return undefined;
}
function isFirstDatesVoided(entry) {
  const voided = firstDatesField(entry, ['voided', 'is_voided']);
  if (voided === true || voided === 1) return true;
  const key = cleanFirstDatesKey(voided);
  if (['true', 'yes', 'y', '1', 'on', 'haan'].includes(key) || FIRST_DATES_GONE.has(key)) return true;
  if (safeFirstDatesGet(entry, 'isVoided') === true || safeFirstDatesGet(entry, 'is_voided') === true
    || safeFirstDatesGet(entry, 'isDeleted') === true || safeFirstDatesGet(entry, 'is_deleted') === true) return true;
  return cleanFirstDatesKey(safeFirstDatesGet(entry, 'status'))
    .split(/\s*(?:\/|\||,)\s*/).some((part) => FIRST_DATES_GONE.has(part));
}
const FIRST_DATES_MONTHS = { jan: '01', january: '01', feb: '02', february: '02',
  mar: '03', march: '03', apr: '04', april: '04', may: '05', jun: '06', june: '06',
  jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09',
  september: '09', oct: '10', october: '10', nov: '11', november: '11',
  dec: '12', december: '12' };
function validFirstDatesDate(value) {
  if (typeof value !== 'string') return '';
  let full = foldFirstDatesDigits(unwrapFirstDatesCell(value.normalize('NFKC')))
    .trim().replace(/\//g, '-')
    .replace(/(\d)\.(\d)/g, (m, a, b) => `${a}-${b}`).replace(/(\d)\.(\d)/g, (m, a, b) => `${a}-${b}`);
  // Month-name dates ("2 Dec 2026", "Dec 2, 2026") name the same day.
  const named = /^(\d{1,2})[ -]([A-Za-z]+)[ -](\d{4})$/.exec(full)
    || (() => { const m = /^([A-Za-z]+) (\d{1,2}),? (\d{4})$/.exec(full);
      return m ? [m[0], m[2], m[1], m[3]] : null; })();
  if (named && FIRST_DATES_MONTHS[named[2].toLowerCase()]) {
    full = `${named[3]}-${FIRST_DATES_MONTHS[named[2].toLowerCase()]}-${named[1].padStart(2, '0')}`;
  }
  if (full.length > 10 && !/[T ]/.test(full[10])) return '';
  const date = full.slice(0, 10);
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]);
  if (year < 1990 || year > 2100 || month < 1 || month > 12) return '';
  if (m[3] === undefined) return date;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return Number(m[3]) >= 1 && Number(m[3]) <= days ? date : '';
}
function saneFirstDatesAmount(entry) {
  // Integer cents only — a string amount still never counts.
  const amount = firstDatesField(entry, ['amountCents', 'amount_cents']);
  return Number.isInteger(amount) && amount > 0 && amount <= 999999999999;
}
function firstDatesType(entry) {
  const key = cleanFirstDatesKey(firstDatesField(entry, ['type', 'entry_type', 'entryType', 'kind', 'category']))
    .replace(/[\s_-]+/g, '');
  if (key === '\u0628\u0644' || key === 'bill' || key === 'invoice' || key === 'charges') return 'charge';
  if (key === '\u0627\u062f\u0627\u0626\u06cc\u06af\u06cc'
    || key === 'paid' || key === 'receipt' || key === 'paymentreceived' || key === 'cashreceived') return 'payment';
  if (key === 'advancepayment' || key === 'advancepaid') return 'advance';
  return key;
}
// A wrapper ({items:[...]}) or one bare entry reads as the list.
function firstDatesEntries(input) {
  if (Array.isArray(input)) return input;
  if (!input || typeof input !== 'object') return null;
  for (const key of ['items', 'entries', 'records', 'data']) {
    if (Array.isArray(safeFirstDatesGet(input, key))) return safeFirstDatesGet(input, key);
  }
  return firstDatesField(input, ['type', 'entry_type', 'entryType', 'kind']) !== undefined ? [input] : null;
}


// A bill that stands: a charge with a positive amount. Anything
// else is not a bill, so it can never be the first bill.
export function historyFirstDatesIsCharge(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  if (firstDatesType(entry) !== 'charge') return false;
  if (isFirstDatesVoided(entry)) return false;
  return saneFirstDatesAmount(entry);
}

// A payment that stands: a payment or an advance that was not
// voided, with a positive amount. Anything else is not a payment
// that was made, so it can never be the first payment.
export function historyFirstDatesIsPayment(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  const type = firstDatesType(entry);
  if (type !== 'payment' && type !== 'advance') return false;
  if (isFirstDatesVoided(entry)) return false;
  return saneFirstDatesAmount(entry);
}

function firstDatesSortKey(value) {
  if (typeof value !== 'string' || value === '') return '9999-99-99';
  if (value.length === 7) return `${value}-01`;
  return value;
}

function cleanFirstDatesText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

// The first bill date and the first payment date in the entries.
// The dates are the recorded values, never a guessed day. An entry
// with no date never wins the earliest spot, because its date is
// unknown; it only proves that a bill or a payment exists. The
// entries are never mutated.
export function historyFirstDates(entries) {
  const result = {
    firstBillDate: '',
    firstPaymentDate: '',
    hasBill: false,
    hasPayment: false,
  };
  const list = firstDatesEntries(entries);
  if (!list) return result;
  for (const entry of list) {
    if (historyFirstDatesIsCharge(entry)) {
      result.hasBill = true;
      const date = validFirstDatesDate(firstDatesField(entry, ['date', 'transaction_date', 'transactionDate', 'entry_date', 'entryDate']));
      if (date !== '' && (result.firstBillDate === '' || firstDatesSortKey(date) < firstDatesSortKey(result.firstBillDate))) {
        result.firstBillDate = date;
      }
    }
    if (historyFirstDatesIsPayment(entry)) {
      result.hasPayment = true;
      const date = validFirstDatesDate(firstDatesField(entry, ['date', 'transaction_date', 'transactionDate', 'entry_date', 'entryDate']));
      if (date !== '' && (result.firstPaymentDate === '' || firstDatesSortKey(date) < firstDatesSortKey(result.firstPaymentDate))) {
        result.firstPaymentDate = date;
      }
    }
  }
  return result;
}

// One plain-words line for the first dates: the date of the first
// bill and the date of the first payment. A customer with no bill
// yet or no payment yet says so plainly; a bill or a payment whose
// date was never recorded says so too, instead of a guessed date.
export function historyFirstDatesText(firstDates) {
  if (!firstDates || typeof firstDates !== 'object' || Array.isArray(firstDates)) return '';
  // Boolean flags only (a damaged 1/'false' still forges nothing);
  // snake_case keys from a backup read as the same fields.
  const billDate = firstDatesField(firstDates, ['hasBill', 'has_bill']) === true
    ? (validFirstDatesDate(firstDatesField(firstDates, ['firstBillDate', 'first_bill_date'])) || HISTORY_FIRST_DATES_DATE_NOT_RECORDED_TEXT)
    : HISTORY_FIRST_DATES_NO_BILL_TEXT;
  const paymentDate = firstDatesField(firstDates, ['hasPayment', 'has_payment']) === true
    ? (validFirstDatesDate(firstDatesField(firstDates, ['firstPaymentDate', 'first_payment_date'])) || HISTORY_FIRST_DATES_DATE_NOT_RECORDED_TEXT)
    : HISTORY_FIRST_DATES_NO_PAYMENT_TEXT;
  return `First bill: ${billDate} · First payment: ${paymentDate}`;
}

function escapeFirstDatesHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The first-dates line itself, for the top of the history. Empty
// when the history holds no entries at all, so an empty history
// keeps its own empty line instead of a second one. The dates are
// recorded values, so there is nothing user-entered to escape, but
// the line is escaped anyway before it reaches the page.
export function historyFirstDatesHtml(entries) {
  const list = firstDatesEntries(entries);
  if (!list || list.length === 0) return '';
  return `<p class="notice">${escapeFirstDatesHtml(historyFirstDatesText(historyFirstDates(entries)))}</p>`;
}
