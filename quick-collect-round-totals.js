// Plan 439 — Quick Collect end-of-round totals on screen: during a
// collection round the collector never sees the round's running
// total, so the day's figure is only learned at settlement time.
// One live round total on the Quick Collect screen — the payments
// taken this round: count and total amount, updated after each save.
// It totals only: it settles nothing and never changes any bill,
// payment, digest, or settlement record.
//
// What already exists, and what this plan does NOT rebuild: the day
// total line already on the entry screen totals the whole day, and
// the owner digest and the collector settlement statement both
// already exist and are left alone. A round is shorter than a day:
// it starts when the Quick Collect sheet opens and ends when the
// sheet closes, so payments taken before this opening — an earlier
// round, or a payment taken at the shop — are not this round's.
// This module adds only the round total, derived from the payments
// already recorded on this device, so it needs no store of its own:
// a payment belongs to this round when the stamp the recorder put
// on it falls at or after the round start the caller supplies.
// A voided row is history, not a taking, so it counts for neither
// the count nor the total. A reversal (a negative payment) is a
// recorded transaction in this round, so it counts and nets into
// the total. A row with no usable stamp is never guessed into the
// round. Pure: the caller supplies the rows and the round start,
// and the module never reads storage, the clock, or the network,
// and never mutates an input.

/**
 * Whether the value is a finite epoch-millisecond instant. A null,
 * undefined, empty, boolean, or non-numeric value is "not a
 * number", never zero — a missing instant must never be read as
 * the start of time.
 */
// Damaged-record guards: invisible/bidi text, placeholder words, and
// voided/archived spellings must never be read as a real taking.
function cleanText(value) {
  return String(value ?? '')
    .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\u0640]/g, '')
    .replace(/\s+/g, ' ').trim();
}
function foldKey(value) {
  return cleanText(value).toLowerCase()
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/\u0629/g, '\u06c1').replace(/\u0649/g, '\u06cc')
    .replace(/[.!؟۔:]+$/g, '').trim();
}
const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'n.a', 'null', 'undefined', 'unknown', 'not recorded', 'not set', 'none', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholder(value) {
  const key = foldKey(value);
  if (PLACEHOLDERS.has(key)) return true;
  const parts = key.split(/\s+\/\s+|\s*\|\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDERS.has(part));
}
function safeGet(record, key) {
  try { return record?.[key]; } catch { return undefined; }
}
function foldDigits(value) {
  return String(value ?? '').normalize('NFKC').replace(/\u0640/g, '').replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.');
}
function readAny(record, keys) {
  // A null/throwing, empty or placeholder primary is missing: the
  // alternate key is read, exactly as a missing primary is.
  for (const key of keys) {
    const v = safeGet(record, key);
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && isPlaceholder(v)) continue;
    return v;
  }
  return undefined;
}
function stripCurrency(text) {
  let out = text.trim();
  out = out.replace(/^(?:rs\.?|pkr|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?\s*:?\s*/i, '');
  out = out.replace(/\s*(?:(?:rs\.?|pkr|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?|\/-)\s*[:۔.]?\s*$/i, '');
  return out.trim();
}
function strictMoney(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-9 ? value : NaN;
  }
  if (typeof value !== 'string') return NaN;
  let text = stripCurrency(foldDigits(value).trim()).replace(/\s+/g, ' ');
  // An accounting reversal "(500)" or trailing-minus "200-" nets
  // negative, exactly as a signed reversal does.
  let sign = 1;
  const accounting = /^\((.+)\)$/.exec(text) || /^(.+)-$/.exec(text);
  if (accounting && !text.startsWith('-')) { sign = -1; text = accounting[1].trim(); }
  const derh = /^(ڈیڑھ|ڈھائی|آدھا)\s*(لاکھ|لاكھ|ہزار|هزار|سو)$/.exec(text);
  if (derh) {
    const base = derh[1] === 'ڈھائی' ? 2.5 : derh[1] === 'آدھا' ? 0.5 : 1.5;
    return sign * base * (/لاکھ|لاكھ/.test(derh[2]) ? 100000 : /ہزار|هزار/.test(derh[2]) ? 1000 : 100);
  }
  const wordFigure = /^(.+?)\s*(لاکھ|لاكھ|lakhs?|ہزار|هزار|thousands?|سو|hundreds?)$/i.exec(text);
  if (wordFigure) {
    const inner = strictMoney(wordFigure[1]);
    const multiplier = /لاکھ|لاكھ|lakhs?/i.test(wordFigure[2]) ? 100000
      : /ہزار|هزار|thousands?/i.test(wordFigure[2]) ? 1000 : 100;
    return Number.isFinite(inner) ? sign * inner * multiplier : NaN;
  }
  if (/^-?(\d{1,3}( \d{3})+|\d{1,2}( \d{2})* \d{3})(\.\d{1,2})?$/.test(text)) {
    return sign * Number(text.replace(/ /g, ''));
  }
  if (!/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(text)) return NaN;
  return sign * Number(text.replace(/,/g, ''));
}
function strictCentsFigure(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const text = foldDigits(value).trim();
  if (!/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})$/.test(text)) return NaN;
  const cents = Number(text.replace(/,/g, ''));
  return Number.isSafeInteger(cents) ? cents : NaN;
}
function isVoidedRow(row) {
  const truthy = (v) => v === true || v === 1
    || ['true', 'yes', 'voided', 'void', 'archived', 'deleted', 'cancelled', 'canceled', 'cancel', 'inactive', 'gone', 'ہاں', 'جی ہاں', 'منسوخ', 'حذف', 'ختم', 'بند'].includes(foldKey(v));
  return truthy(safeGet(row, 'voided')) || truthy(safeGet(row, 'void')) || truthy(safeGet(row, 'archived')) || truthy(safeGet(row, 'deleted'))
    || truthy(safeGet(row, 'cancelled')) || truthy(safeGet(row, 'canceled'))
    || truthy(safeGet(row, 'isVoided')) || truthy(safeGet(row, 'isArchived'))
    || truthy(safeGet(row, 'isCancelled')) || truthy(safeGet(row, 'inactive'))
    || truthy(safeGet(row, 'isInactive')) || truthy(safeGet(row, 'gone'))
    || ['voided', 'void', 'archived', 'deleted', 'cancelled', 'cancel', 'inactive', 'gone', 'removed', 'closed', 'منسوخ', 'حذف', 'ختم', 'بند']
      .some((w) => foldKey(safeGet(row, 'status')) === w || foldKey(safeGet(row, 'state')) === w);
}

export function isFiniteRoundInstant(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value);
  if (typeof value !== 'string') return false;
  const text = foldDigits(value).trim();
  return /^-?\d+$/.test(text) && Number.isSafeInteger(Number(text));
}

/**
 * The epoch-millisecond instant a recorded-at stamp names, or null
 * when the stamp is missing, blank, or unparseable. The recorder
 * stamps payments with a UTC ISO stamp; a stamp that parses to
 * nothing is never guessed into a time.
 */
export function roundStampMs(stamp) {
  // An epoch-seconds stamp (ten digits, the shape other tools
  // write) is the same instant in milliseconds, never 1970.
  const epochSeconds = (v) => (v >= 1000000000 && v < 100000000000 ? v * 1000 : v);
  if (typeof stamp === 'number') {
    return Number.isSafeInteger(stamp) && stamp > 0 ? epochSeconds(stamp) : null;
  }
  if (typeof stamp !== 'string' || stamp.trim() === '') return null;
  const digits = foldDigits(stamp).trim();
  if (/^\d+$/.test(digits) && Number.isSafeInteger(Number(digits))) {
    return epochSeconds(Number(digits));
  }
  const text = foldDigits(cleanText(stamp))
    .replace(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})/, (m, y, mo, d) => `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`);
  // An impossible calendar day must not roll into the next month.
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (day) {
    const year = Number(day[1]); const month = Number(day[2]); const date = Number(day[3]);
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
    if (year < 1 || month < 1 || month > 12 || date < 1 || date > days) return null;
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : null;
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing amount must never
// be printed as PKR 0.
export function formatRoundTotalsAmount(value) {
  const amount = strictMoney(value);
  if (!Number.isFinite(amount)) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

/**
 * This round's payment count and total amount from the transaction
 * rows the app already projects. Only rows whose recorded-at stamp
 * falls at or after roundStartMs count, and only when roundStartMs
 * is a finite instant; a voided row counts for neither the count
 * nor the total. Only finite amounts count toward the total, so a
 * missing amount never counts as zero — the row still counts as a
 * recorded payment in this round. Pure: the caller supplies the
 * rows and the round start, and the module never reads storage,
 * the clock, or the network, and never mutates an input.
 */
export function quickCollectRoundTotals(rows, roundStartMs) {
  // A digit-script start (Bengali/Urdu digits) is the same instant
  // its folded digits name, never NaN.
  const startedAtMs = isFiniteRoundInstant(roundStartMs)
    ? Number(typeof roundStartMs === 'string' ? foldDigits(roundStartMs).trim() : roundStartMs) : null;
  if (startedAtMs === null || !Array.isArray(rows)) return { count: 0, total: 0, startedAtMs };
  let count = 0;
  let total = 0;
  const seenIds = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    if (isVoidedRow(row)) continue;
    const recordedMs = roundStampMs(readAny(row, ['recordedAt', 'recorded_at', 'createdAt', 'created_at', 'timestamp']));
    if (recordedMs === null || recordedMs < startedAtMs) continue;
    // The same payment projected twice counts once; a placeholder
    // id is no identity, so those rows are never merged together.
    const rawId = readAny(row, ['id', 'paymentId', 'payment_id']) ?? '';
    const id = foldDigits(cleanText(rawId)).replace(/^#+/, '').trim();
    if (!isPlaceholder(id)) {
      // A prefixed id canonicalises across separators and leading
      // zeros (CUST-013 is cust_13), so one payment counts once.
      const idKey = foldKey(id).replace(/^([a-z]+)[-_ ]?0*(\d+)$/, '$1$2')
        .replace(/^0+(?=\d)/, '');
      if (seenIds.has(idKey)) continue;
      seenIds.add(idKey);
    }
    count += 1;
    // A boolean/hex/exponent/sub-cent amount is not a recorded
    // figure: the row still counts, but it never moves the total.
    let amount = strictMoney(readAny(row, ['amount', 'payment_amount', 'paymentAmount']));
    if (!Number.isFinite(amount)) {
      const cents = strictCentsFigure(readAny(row, ['amountCents', 'amount_cents']));
      if (Number.isFinite(cents)) amount = cents / 100;
    }
    if (Number.isFinite(amount)) total += amount;
  }
  return { count, total, startedAtMs };
}

/**
 * QC Modal Fix: the round segment of the picker's ONE compact
 * summary line — "Round: 3 · PKR 9,000", or "Round: 0" for an empty
 * round. The old sentence ("This round: 3 payments · PKR 9,000")
 * is gone: the banner shows Today + Round on a single line, so the
 * words have to be short — the count is the payments count, and the
 * figure is the round total, exactly as before, only shorter.
 */
export function quickCollectRoundTotalsText(totals) {
  const rawCount = readAny(totals, ['count', 'paymentCount', 'payment_count']);
  // A plain string count stays forged (pinned); a count typed in
  // Urdu/Indic/keycap digits is the same count.
  const count = typeof rawCount === 'string' && /[^\x00-\x7F]/.test(rawCount)
    && /^-?\d+$/.test(foldDigits(rawCount).trim())
    ? Number(foldDigits(rawCount).trim()) : rawCount;
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count <= 0) return 'Round: 0';
  return `Round: ${count} · ${formatRoundTotalsAmount(readAny(totals, ['total', 'totalAmount', 'total_amount']))}`;
}
