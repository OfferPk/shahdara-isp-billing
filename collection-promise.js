// Plan 214 (Plan 203-350) — Collection Promise Versus Actual Tracker.
//
// Sharafat 74: amounts print through the shared formatPKR formatter
// (core.js) — "PKR 10,000", never raw "Rs 10000".
import { formatPKR } from './core.js';
//
// A customer promises "I will pay on Friday" and the promise is
// forgotten, so nobody can tell which promises were kept and which
// were not. This module records one promise per customer promise:
// customer, amount promised, date promised for, date actually paid
// (or still unpaid), and the collector who recorded it. Each promise
// shows the promised date and amount against the actual payment date
// and amount, or plainly as unkept once its date passes, and kept and
// unkept promises count per customer.
//
// What this module is NOT, stated plainly:
//   - It is not a bill extension (Plan 38). Recording a promise never
//     extends, moves, or changes any due date, bill, or payment.
//   - It is not the Waada record (SISP-3). The Waada record holds the
//     one live promise on the customer record and is auto-cleared on
//     full payment; this module keeps a separate promise history and
//     never reads or writes any Waada, bill, payment, customer, or
//     staff record. A promise recorded here changes nothing else.
//   - It is not the operator promise tracker (Plan 176). That tracker
//     covers service promises only and explicitly excludes payment
//     promises; this module covers payment promises only.
//   - It is not the collector performance view (Plan 9). That view
//     aggregates performance but keeps no per-customer promise
//     record; this module is the per-customer record itself.
//   - It never sends anything and never collects anything. The
//     collector acts on each promise by hand.
//
// How the module keeps those fences:
//   - It is pure and imports only the pure formatPKR formatter: the
//     caller supplies every record, and the module never reads
//     storage, the clock, or the network, and never mutates an input.
//     Dates compare as YYYY-MM-DD strings, so no Date object is ever
//     used. (Sharafat 74: the module used to be import-free; the
//     purity fence now pins that the import is the pure formatter
//     only — see the plan214 test.)
//   - A record with no id, no customer, no strict promised date, or
//     no positive promised amount is refused outright. Unknown
//     fields are dropped, so a record can never grow a bill,
//     payment, due-date, or customer-status field.
//   - A duplicate id is never rewritten: a re-save with different
//     figures also leaves the list unchanged. There is no edit
//     function; only recording a promise, recording its payment,
//     and removal.
//   - Recording a payment only fills the actual payment date and
//     amount of an unpaid promise. An invalid date or amount, or a
//     promise already paid, leaves the record unchanged.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

function cleanDateText(value) {
  // Dot/slash dates and a space/lower-t datetime are the same
  // calendar date; canonical form is YYYY-MM-DD, bad time refused.
  const folded = foldDigits(cleanText(value));
  const raw = folded.slice(0, 10).replace(/[/.]/g, '-') + folded.slice(10);
  if (raw.length > 10) {
    const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(raw.slice(10));
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return '';
    return raw.slice(0, 10);
  }
  return raw;
}

function isStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

const PLACEHOLDERS = new Set(['-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', '.', 'nil', '?', 'not recorded', 'not available', 'not set', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholderText(value) {
  const raw = foldDigits(String(value ?? '')).toLowerCase().trim();
  if (PLACEHOLDERS.has(raw)) return true;
  const cleaned = raw.replace(/\u0640/g, '').replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ').trim();
  return PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'));
}

function cleanText(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanKey(value) {
  // Tatweel and trailing dots cannot split one record into two.
  return foldDigits(cleanText(value)).toLowerCase().replace(/\u0640/g, '').replace(/\.+$/, '').trim();
}

function isPlaceholder(value) {
  return isPlaceholderText(cleanText(value));
}

// A placeholder in the first field must not hide a real fallback
// field behind it (customer 'unknown' with customerId 'C-101').
function pickText(record, keys) {
  const texts = keys.map((key) => cleanText(record[key]));
  return texts.find((text) => text !== '' && !isPlaceholder(text)) ?? texts.find((text) => text !== '') ?? '';
}

function flagOn(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', '1', 'on', 'haan', 'ہاں', 'جی ہاں'].includes(cleanKey(value).replace(/[.!,]+$/, '')));
}

function isGone(record) {
  if (flagOn(record.deleted) || flagOn(record.archived) || flagOn(record.cancelled)
    || flagOn(record.canceled) || flagOn(record.voided) || flagOn(record.isDeleted)
    || flagOn(record.trashed) || flagOn(record.optOut) || flagOn(record.optedOut)) return true;
  // Both fields are read: a live-looking status must never hide a
  // deleted state behind it (and the other way round).
  for (const key of ['status', 'state']) {
    if (cleanText(record[key]) === 'حذف') return true;
    const status = cleanKey(record[key]).replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (['deleted', 'archived', 'cancelled', 'canceled', 'voided', 'trashed', 'opt out', 'optout'].includes(status)) return true;
  }
  return false;
}

function naturalCompare(a, b) {
  const ax = cleanKey(a).match(/\d+|\D+/g) || [];
  const bx = cleanKey(b).match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(ax.length, bx.length); i += 1) {
    if (ax[i] === bx[i]) continue;
    if (/^\d+$/.test(ax[i]) && /^\d+$/.test(bx[i])) return Number(ax[i]) - Number(bx[i]);
    return ax[i] < bx[i] ? -1 : 1;
  }
  return ax.length - bx.length;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+\-@|%\t\r]/.test(text)) text = `'${text.trimStart()}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parseAmount(value, allowSubCent = false) {
  let amount = null;
  if (typeof value === 'number' && Number.isFinite(value)) amount = value;
  else if (typeof value === 'string') {
    // Currency words (Rs. 1,500 / 1500 PKR / روپے 1,500) are the
    // same money typed another way; strict shape still applies.
    const folded = foldDigits(value.trim()).replace(/\u066b/g, '.').replace(/\u2212/g, '-')
      .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '')
      .replace(/[,\u066c\s]/g, '');
    if ((allowSubCent ? /^\+?(?:\d+(?:\.\d+)?|\.\d+)$/ : /^\+?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/).test(folded)) amount = Number(folded);
  }
  if (amount === null) return null;
  const cents = Math.round(amount * 100);
  if (!allowSubCent && Math.abs(amount * 100 - cents) > 1e-6) return null;
  if (!Number.isSafeInteger(cents)) return null;
  return allowSubCent ? amount : cents / 100;
}

function cleanPositiveAmount(value, allowSubCent = false) {
  const amount = parseAmount(value, allowSubCent);
  return amount !== null && amount > 0 ? amount : null;
}

function cleanPaidAmount(value) {
  // A recorded paid figure may carry a sub-paisa fraction (Sharafat 74:
  // 2999.995 stays partial, display rounds only) — never refused here.
  const amount = parseAmount(value, true);
  return amount !== null && amount >= 0 ? amount : null;
}

export function normalizeCollectionPromise(record) {
  try {
    if (!record || typeof record !== 'object' || isGone(record)) return null;
    const id = pickText(record, ['id', 'promiseId']);
    const customer = pickText(record, ['customer', 'customerId', 'customerName', 'name']);
    const promisedDate = cleanDateText(record.promisedDate);
    if (!id || !customer || isPlaceholder(id) || isPlaceholder(customer)
      || !isStrictDate(promisedDate)) return null;
    const amountPromised = cleanPositiveAmount(record.amountPromised);
    if (amountPromised === null) return null;
    const paidDateRaw = cleanDateText(record.paidDate);
    const paidDate = paidDateRaw && isStrictDate(paidDateRaw) ? paidDateRaw : '';
    const amountPaid = paidDate ? cleanPaidAmount(record.amountPaid) : null;
    const collector = pickText(record, ['collector', 'collectorName', 'recordedBy']);
    return {
      id,
      customer,
      amountPromised,
      promisedDate,
      paidDate,
      amountPaid,
      collector: isPlaceholder(collector) ? '' : collector,
    };
  } catch {
    return null;
  }
}

export function normalizeCollectionPromiseList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const record = normalizeCollectionPromise(item);
    if (!record || seen.has(cleanKey(record.id))) continue;
    seen.add(cleanKey(record.id));
    out.push(record);
  }
  return out;
}

export function findCollectionPromise(list, id) {
  const wanted = cleanKey(id);
  if (!wanted || isPlaceholder(id)) return null;
  return normalizeCollectionPromiseList(list).find((record) => cleanKey(record.id) === wanted) || null;
}

export function recordCollectionPromise(list, record) {
  const base = normalizeCollectionPromiseList(list);
  const next = normalizeCollectionPromise(record);
  if (!next) return base;
  if (base.some((record) => cleanKey(record.id) === cleanKey(next.id))) return base;
  return [...base, next];
}

export function removeCollectionPromise(list, id) {
  const wanted = cleanKey(id);
  if (!wanted) return normalizeCollectionPromiseList(list);
  return normalizeCollectionPromiseList(list).filter((record) => cleanKey(record.id) !== wanted);
}

export function recordCollectionPromisePayment(list, id, paidDate, amountPaid) {
  const base = normalizeCollectionPromiseList(list);
  const wanted = cleanKey(id);
  const date = cleanDateText(paidDate);
  const amount = cleanPositiveAmount(amountPaid, true);
  if (!wanted || !isStrictDate(date) || amount === null) return base;
  return base.map((record) => {
    if (cleanKey(record.id) !== wanted || record.paidDate) return record;
    return { ...record, paidDate: date, amountPaid: amount };
  });
}

function byPromisedThenCustomer(a, b) {
  if (a.promisedDate !== b.promisedDate) return a.promisedDate < b.promisedDate ? -1 : 1;
  const byCustomer = naturalCompare(a.customer, b.customer);
  if (byCustomer !== 0) return byCustomer;
  return naturalCompare(a.id, b.id);
}

export function collectionPromisesSorted(list) {
  return normalizeCollectionPromiseList(list).sort(byPromisedThenCustomer);
}

export function collectionPromisesForCustomer(list, customerId) {
  const wanted = cleanKey(customerId);
  if (!wanted) return [];
  return collectionPromisesSorted(list).filter((record) => cleanKey(record.customer) === wanted);
}

export function collectionPromiseStatus(record, today) {
  const normalized = normalizeCollectionPromise(record);
  if (!normalized) return '';
  if (normalized.paidDate) {
    // Sharafat 65: a paid date alone no longer means kept — the amount
    // decides. A null amount (a legacy record with no amount recorded)
    // or a short payment reads as 'partial', never kept; a full payment
    // reads 'paid' on time and 'paidLate' when the paid date falls
    // after the promised date. Direct Number comparison, no rounding:
    // paisa is real, and rounding would forgive a 1-paisa shortfall.
    if (normalized.amountPaid === null || normalized.amountPaid < normalized.amountPromised) return 'partial';
    return normalized.paidDate > normalized.promisedDate ? 'paidLate' : 'paid';
  }
  const day = cleanDateText(today);
  if (isStrictDate(day) && day > normalized.promisedDate) return 'unkept';
  return 'open';
}

export function collectionPromiseCountsForCustomer(list, customerId, today) {
  const promises = collectionPromisesForCustomer(list, customerId);
  let kept = 0;
  let keptLate = 0;
  let partial = 0;
  let unkept = 0;
  let open = 0;
  for (const promise of promises) {
    const status = collectionPromiseStatus(promise, today);
    if (status === 'paid') kept += 1;
    else if (status === 'paidLate') keptLate += 1;
    else if (status === 'partial') partial += 1;
    else if (status === 'unkept') unkept += 1;
    else open += 1;
  }
  return { kept, keptLate, partial, unkept, open, total: promises.length };
}

export function collectionPromiseText(record, today) {
  const normalized = normalizeCollectionPromise(record);
  if (!normalized) return '';
  const promised = `${formatPKR(normalized.amountPromised)} promised by ${normalized.promisedDate}`;
  const status = collectionPromiseStatus(normalized, today);
  if (status === 'paid' || status === 'paidLate') {
    const amountPart = normalized.amountPaid !== null ? `${formatPKR(normalized.amountPaid)}` : 'amount not recorded';
    const late = normalized.paidDate > normalized.promisedDate ? ' (paid late)' : '';
    return `${normalized.customer}: ${promised} — paid on ${normalized.paidDate} (${amountPart})${late}.`;
  }
  if (status === 'partial') {
    // Sharafat 65: a short payment names its shortfall, computed from
    // the promise's own amountPaid only; a paid date with no recorded
    // amount keeps "amount not recorded" and no shortfall figure — one
    // cannot be computed, and "short by PKR NaN" must never print.
    const late = normalized.paidDate > normalized.promisedDate ? ' (paid late)' : '';
    if (normalized.amountPaid === null) {
      return `${normalized.customer}: ${promised} — paid on ${normalized.paidDate} (amount not recorded)${late}.`;
    }
    const shortfall = normalized.amountPromised - normalized.amountPaid;
    return `${normalized.customer}: ${promised} — paid on ${normalized.paidDate} (paid ${formatPKR(normalized.amountPaid)} of ${formatPKR(normalized.amountPromised)} (short by ${formatPKR(shortfall)}))${late}.`;
  }
  if (status === 'unkept') {
    return `${normalized.customer}: ${promised} — unkept, still unpaid.`;
  }
  return `${normalized.customer}: ${promised} — still open.`;
}

export function collectionPromiseSummaryText(list, today) {
  const promises = normalizeCollectionPromiseList(list);
  if (!promises.length) return 'No collection promises recorded.';
  let kept = 0;
  let keptLate = 0;
  let partial = 0;
  let unkept = 0;
  let open = 0;
  for (const promise of promises) {
    const status = collectionPromiseStatus(promise, today);
    if (status === 'paid') kept += 1;
    else if (status === 'paidLate') keptLate += 1;
    else if (status === 'partial') partial += 1;
    else if (status === 'unkept') unkept += 1;
    else open += 1;
  }
  return `${promises.length} collection promise(s): ${kept} kept, ${keptLate} kept late, ${partial} partial, ${unkept} unkept, ${open} still open.`;
}

export function collectionPromiseHtml(record, today) {
  const normalized = normalizeCollectionPromise(record);
  if (!normalized) return '';
  const status = collectionPromiseStatus(normalized, today);
  // Sharafat 65: the row names a shortfall exactly like the text twin,
  // and notes a late payment the same way — the two surfaces must never
  // disagree about the same promise.
  let paid = 'Still unpaid';
  if (normalized.paidDate) {
    const late = normalized.paidDate > normalized.promisedDate ? ' (paid late)' : '';
    if (status === 'partial' && normalized.amountPaid !== null) {
      const shortfall = normalized.amountPromised - normalized.amountPaid;
      paid = `${escapeHtml(normalized.paidDate)} (paid ${formatPKR(normalized.amountPaid)} of ${formatPKR(normalized.amountPromised)} (short by ${formatPKR(shortfall)}))${late}`;
    } else {
      paid = `${escapeHtml(normalized.paidDate)} (${normalized.amountPaid !== null ? `${formatPKR(normalized.amountPaid)}` : 'amount not recorded'})${late}`;
    }
  }
  return `<p><strong>${escapeHtml(normalized.customer)}</strong> — promised ${formatPKR(normalized.amountPromised)} by ${escapeHtml(normalized.promisedDate)}; actual: ${paid}; status: ${status}; recorded by ${normalized.collector ? escapeHtml(normalized.collector) : 'No collector noted.'}</p>`;
}

export function collectionPromiseAllHtml(list, today) {
  return collectionPromisesSorted(list).map((record) => collectionPromiseHtml(record, today)).join('');
}

export function collectionPromiseCsv(list, today) {
  const rows = [['id', 'customer', 'amount_promised', 'promised_date', 'paid_date', 'amount_paid', 'collector', 'status']];
  for (const record of collectionPromisesSorted(list)) {
    rows.push([
      record.id,
      record.customer,
      formatPKR(record.amountPromised),
      record.promisedDate,
      record.paidDate,
      record.amountPaid !== null ? formatPKR(record.amountPaid) : '',
      record.collector,
      collectionPromiseStatus(record, today),
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function collectionPromiseFilename() {
  return 'collection-promises.csv';
}
