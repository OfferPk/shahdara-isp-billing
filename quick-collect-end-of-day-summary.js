// Plan 448 — Quick Collect end-of-day summary from the payment screen:
// at the end of the day the operator leaves Quick Collect and hunts
// through digests and settlements to learn what today brought in,
// because the payment screen itself never summarises the day. One
// end-of-day summary reachable from the Quick Collect screen —
// today's payments count and total, by method, with the cash total
// shown separately. It summarises only and it settles nothing.
//
// What already exists, and what this plan does NOT rebuild: the live
// daily entry summary (Plan 400) already gives today's count and
// total on the entry screen, the daily target progress (Plan 445)
// already sets that total against the day target, and the round
// total (Plan 439) already totals this round. The dashboard daily
// closing already gives the full closing — month benchmark, shop and
// collector splits, receipts, handovers, slips and exports — and
// the owner digest and the collector settlement statement both
// already exist and are left alone. None of those gives the
// operator, on the Quick Collect screen itself, today's payments
// broken down by method with the cash total shown separately, so
// the handover starts from figures already seen at the counter.
// This module adds only that summary, derived from the transaction
// rows the app already projects — no store of its own, because the
// payments already recorded on this device ARE the day's takings.
//
// "Today" is the payment date, the same day the Transactions list
// groups by and the same day the daily entry summary uses; a voided
// row is history, not a taking, so it counts for neither the count
// nor the total. A reversal (a negative payment) is a recorded
// transaction today, so it counts and nets into the total. The
// method parts sum exactly to the day total, because every part
// uses the same finite-amount rule: only finite amounts move a
// total, while a row with no usable amount still counts as a
// recorded payment.
//
// Cash rule: cash is whatever is not digital, mirroring the app's
// own cash/digital split — a method counts as digital when it names
// JazzCash, Easypaisa, NayaPay, a bank, Raast, or an online payment,
// and anything else counts as cash, including a payment with no
// method recorded (the shop's rule: an unrecorded method is cash
// taken at the counter). The method breakdown still labels a
// missing method "Method not recorded", so the breakdown never
// invents a method name; that row's amount counts toward the cash
// total, pinned by test. Pure: the caller supplies the rows and the
// day, and the module never reads storage, the clock, or the
// network, and never mutates an input.

const STRICT_SUMMARY_DATE = /^(\d{4})([-/.])(\d{2})\2(\d{2})$/;

export const END_OF_DAY_SUMMARY_UNRECORDED_METHOD = 'Method not recorded';

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * Whether the value is a strict YYYY-MM-DD calendar date (month
 * 01-12, a real day for that month, leap-aware). A blank, a typo, a
 * month outside 01-12, or a day that month never has — 30 February,
 * 31 April, 29 February in a common year — is never a summary date.
 */
// Re-audit (slot3-qc-1346): a date typed in Urdu, Arabic or
// fullwidth digits is the same day; tatweel/isolate marks inside it
// drop outright. The canonical form is plain YYYY-MM-DD.
function canonicalSummaryDate(value) {
  if (typeof value !== 'string') return '';
  const clean = value.normalize('NFKC').replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u00ad\u061c\u0640\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x9e6))
    .trim();
  const match = STRICT_SUMMARY_DATE.exec(clean);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return '';
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  // Slash and dot spellings are the same day; the canonical form
  // handed back is always YYYY-MM-DD, impossible days refuse.
  return day >= 1 && day <= daysInMonth ? `${match[1]}-${match[3]}-${match[4]}` : '';
}

export function isStrictEndOfDaySummaryDate(value) {
  return canonicalSummaryDate(value) !== '';
}
// A stored row/today date may be slash single-digit or Indic-digit
// typed; it reads as the same day while the strict validator above
// stays strict. Impossible days still refuse.
function looseSummaryDate(value) {
  if (typeof value !== 'string') return '';
  const clean = value.normalize('NFKC').replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u00ad\u061c\u0640\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x9e6)).trim();
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(clean);
  if (!m) return canonicalSummaryDate(value);
  return canonicalSummaryDate(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
}

// A damaged row (a throwing field) is skipped, never a crash that
// loses the whole day's summary.
function readField(obj, key) { try { return obj?.[key]; } catch { return undefined; } }
const EOD_THROWN = Symbol('eod-thrown');
function tryField(obj, key) { try { return obj?.[key]; } catch { return EOD_THROWN; } }

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// Re-audit (refill0154): recorded rows arrive from imports and older
// builds, so flags, amounts and method names are read defensively —
// a string "true" void, a placeholder method, a bidi control in a
// name, or Urdu/fullwidth digits must never change the day's money.
const EOD_BIDI = /[\u00ad\u061c\u0640\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;
const EOD_PLACEHOLDERS = new Set(['', '—', '–', '-', '--', 'n/a', 'na', 'n.a.', 'unknown', 'tbd', 'null', 'undefined', 'none', 'not set', 'not-set', 'نامعلوم', 'معلوم نہیں', 'not recorded', 'not-recorded']);
function eodClean(value) {
  // Fullwidth spellings fold to plain letters; tatweel, soft hyphen
  // and isolate marks inside a word drop outright, so a disguised
  // method or status reads as what it is.
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(EOD_BIDI, '')
      .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ہ').replace(/ه/g, 'ہ')
      .trim().replace(/\s+/g, ' ')
    : '';
}
function eodIsPlaceholder(value) {
  const clean = eodClean(value).toLowerCase().replace(/[!.,:،۔;]+$/, '');
  if (EOD_PLACEHOLDERS.has(clean)) return true;
  // A compound placeholder (N/A / نامعلوم) is still no value.
  const parts = (clean.includes(' / ') ? clean.split(/\s+\/\s+|\s+-\s+/) : clean.split(/\s*\/\s*|\s+-\s+/)).filter(Boolean);
  return parts.length > 1 && parts.every((part) => EOD_PLACEHOLDERS.has(part.replace(/[!.,:،۔;]+$/, '')));
}
function eodFlagTrue(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const clean = eodClean(value).toLowerCase().replace(/[!.,:،۔;]+$/, '');
  return ['true', 'yes', 'y', 'voided', 'void', 'archived', 'deleted', 'cancelled', 'canceled', 'gone', 'inactive', 'removed', 'closed', 'ہاں', 'جی ہاں', 'منسوخ', 'ختم', 'بند', 'حذف'].includes(clean);
}
function eodRowExcluded(row) {
  for (const field of ['voided', 'isVoided', 'is_voided', 'void', 'deleted', 'isDeleted', 'is_deleted', 'archived', 'isArchived', 'is_archived', 'gone', 'inactive', 'isInactive', 'cancelled', 'isCancelled', 'is_canceled', 'canceled']) {
    if (eodFlagTrue(readField(row, field))) return true;
  }
  for (const field of ['status', 'state']) {
    const rawStatus = eodClean(readField(row, field)).toLowerCase().replace(/[!.,:،۔;]+$/, '');
    if (['منسوخ', 'ختم', 'بند', 'حذف'].includes(rawStatus)) return true;
    if (['void', 'voided', 'deleted', 'archived', 'cancelled', 'canceled', 'gone', 'inactive', 'removed', 'closed'].includes(rawStatus.replace(/[^a-z]/g, ''))) return true;
  }
  return false;
}
// No single recorded payment exceeds ten crore rupees; beyond that
// the row's figure is damaged and moves no total.
const EOD_MAX_AMOUNT = 100000000;
function eodParseAmount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > EOD_MAX_AMOUNT) return null;
    const cents = Math.round(value * 100);
    return Number.isSafeInteger(cents) && Math.abs(value * 100 - cents) < 1e-9 ? cents / 100 : null;
  }
  if (typeof value !== 'string') return null;
  let text = value.normalize('NFKC').replace(EOD_BIDI, '').replace(/[\uFE0F\u20E3]/g, '').trim()
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة|ه/g, 'ہ')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09E6))
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.').trim();
  // Currency spellings ride on the same figure: Rs. 1,500/-, 1500
  // روپے: and 1500 PKR/- read; a damaged grouping still refuses.
  for (let i = 0; i < 3; i += 1) {
    text = text.replace(/^(?:pkr\s*(?:\/-)?|rs\.?|rupees?|روپے|روپیہ)\s*:?\s*/i, '')
      .replace(/\s*(?:pkr|rs\.?|rupees?|روپے|روپیہ|\/-)\s*:?\s*$/i, '').trim();
  }
  // A lakh/hazar word figure reads whole, ڈیڑھ is one and a half of
  // the unit, and Arabic-variant لاكھ/هزار fold to the same words.
  const word = /^(.+?)\s*(لاکھ|ہزار|سو|lakhs?|lac|hazar|thousands?|hundreds?)$/i.exec(text);
  if (word) {
    const inner = word[1].trim() === 'ڈیڑھ' ? 1.5 : word[1].trim() === 'ڈھائی' ? 2.5 : eodParseAmount(word[1]);
    const mult = /لاکھ|lakh|lac/i.test(word[2]) ? 100000 : /سو|hundred/i.test(word[2]) ? 100 : 1000;
    return inner === null ? null : eodParseAmount(inner * mult);
  }
  // Western grouping (1,000,000), lakh grouping (10,00,000) and the
  // same groupings typed with spaces are read; malformed refuses.
  if (/^-?(\d{1,3}( \d{3})+|\d{1,2}( \d{2})* \d{3})(\.\d{1,2})?$/.test(text)) text = text.replace(/ /g, '');
  if (!/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(text)) return null;
  const parsed = Number(text.replace(/,/g, ''));
  return Number.isFinite(parsed) && Math.abs(parsed) <= EOD_MAX_AMOUNT
    && Number.isSafeInteger(Math.round(parsed * 100)) ? parsed : null;
}

// The cents field is its own money field, read separately when the
// rupee amount is damaged or its getter throws; never added to it.
function eodParseCents(value) {
  let cents = null;
  if (typeof value === 'number' && Number.isFinite(value)) cents = value;
  if (typeof value === 'string') {
    const text = value.normalize('NFKC').replace(EOD_BIDI, '').replace(/[\uFE0F\u20E3]/g, '').trim()
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
      .replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09E6))
      .replace(/\u066C/g, ',');
    if (/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})$/.test(text)) cents = Number(text.replace(/,/g, ''));
  }
  if (cents === null || !Number.isInteger(cents) || Math.abs(cents) > EOD_MAX_AMOUNT * 100) return null;
  return cents / 100;
}
function eodAmountOf(row, rowAmount) {
  const amount = rowAmount === EOD_THROWN ? null : eodParseAmount(rowAmount);
  if (amount !== null) return amount;
  let centsField = tryField(row, 'amountCents');
  if (centsField === EOD_THROWN || centsField === undefined) centsField = tryField(row, 'amount_cents');
  return centsField === EOD_THROWN ? null : eodParseCents(centsField);
}

function str(value) {
  return value == null ? '' : String(value);
}

function escapeHtml(value) {
  return str(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing amount must never
// be printed as PKR 0.
export function formatEndOfDaySummaryAmount(value) {
  const amount = eodParseAmount(value);
  if (amount === null) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

// The digital words the app's own cash/digital split uses: a method
// naming one of these is digital, and anything else — including a
// missing or blank method — is cash taken at the counter.
const DIGITAL_METHOD_WORDS = ['jazzcash', 'easypaisa', 'nayapay', 'bank', 'raast', 'online', 'جاز کیش', 'جازکیش', 'ایزی پیسہ', 'ایزیپیسہ', 'نیا پے', 'بینک', 'راست', 'آن لائن'];

/**
 * Whether a payment method counts as cash for the end-of-day
 * handover. Mirrors the app's own cash/digital split: a method is
 * digital when it names JazzCash, Easypaisa, NayaPay, a bank, Raast,
 * or an online payment; anything else is cash, and a missing or
 * blank method is cash too, as the shop's rule reads it.
 */
// A method may ride as a plain name or a { name } record; an empty
// or placeholder primary falls to the alternate key.
function eodMethodText(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of ['name', 'method', 'value', 'label', 'payment_method', 'paymentMethod']) {
      const text = eodMethodText(readField(value, key));
      if (text && !eodIsPlaceholder(text)) return text;
    }
  }
  return '';
}
export function isEndOfDayCashMethod(method) {
  if (method === null || method === undefined) return true;
  method = eodMethodText(method);
  if (typeof method !== 'string') return true;
  let m = eodClean(method).toLowerCase();
  if (eodIsPlaceholder(m)) return true;
  // A negated digital word ("cash, not online") is cash, not digital;
  // the Urdu negation آن لائن نہیں reads the same way.
  m = m.replace(/\b(?:not|non|no)[-\s]+(?:online|jazz\s?cash|easy\s?paisa|naya\s?pay|bank|raast)\b/g, ' ')
    .replace(/(?:آن\s*لائن|جاز\s*کیش|ایزی\s*پیسہ|نیا\s*پے|بینک|راست)\s*نہیں/g, ' ');
  const compact = m.replace(/[\s-]+/g, '');
  return !DIGITAL_METHOD_WORDS.some((word) => m.includes(word) || compact.includes(word.replace(/[\s-]+/g, '')));
}

// One method, one label: "Jazz Cash", "jazzcash" and the fullwidth
// spelling are the same part of the day, never three rows.
const EOD_METHOD_LABELS = new Map([
  ['jazzcash', 'JazzCash'], ['easypaisa', 'Easypaisa'], ['nayapay', 'NayaPay'], ['cash', 'Cash'],
  ['نقد', 'Cash'], ['نقدی', 'Cash'], ['ایزیپیسہ', 'Easypaisa'], ['جازکیش', 'JazzCash'], ['نیاپے', 'NayaPay'], ['بینک', 'Bank'], ['بینکٹرانسفر', 'Bank'], ['banktransfer', 'Bank'],
]);
function methodLabel(method) {
  const label = eodClean(eodMethodText(method)).replace(/[!.,:،۔;]+$/, '');
  if (eodIsPlaceholder(label)) return END_OF_DAY_SUMMARY_UNRECORDED_METHOD;
  const canonical = EOD_METHOD_LABELS.get(label.toLowerCase().replace(/[\s-]+/g, ''));
  return canonical || [...label].slice(0, 60).join('').trim();
}
function methodKey(label) {
  return label.toLowerCase().replace(/[\s-]+/g, '');
}

/**
 * Today's payments count and total, by method, with the cash total
 * shown separately, from the transaction rows the app already
 * projects. Only rows dated todayKey count, and only when todayKey
 * is a strict date; a voided row counts for neither the count nor
 * the total. Only finite amounts count toward a total, so a missing
 * amount never counts as zero — the row still counts as a recorded
 * payment. The method parts sum exactly to the day total. Pure: the
 * caller supplies the rows and the day, and the module never reads
 * storage, the clock, or the network, and never mutates an input.
 */
export function quickCollectEndOfDaySummary(rows, todayKey) {
  const date = looseSummaryDate(todayKey);
  const empty = { date, count: 0, total: 0, cashTotal: 0, cashCount: 0, methods: [] };
  if (!date || !Array.isArray(rows)) return empty;
  const byMethod = new Map();
  let count = 0;
  let total = 0;
  let cashTotal = 0;
  let cashCount = 0;
  const seenIds = new Set();
  let rowCount = 0;
  try { rowCount = rows.length; } catch { return empty; }
  for (let i = 0; i < rowCount; i += 1) {
    let row;
    try { row = rows[i]; } catch { continue; }
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    // An empty or placeholder primary is no value: the alternate
    // key counts. A throwing primary with no usable alternate
    // keeps its thrown mark, so the pinned skip rules still hold.
    const readAlt = (keys) => {
      let thrown = false;
      for (const key of keys) {
        const value = tryField(row, key);
        if (value === EOD_THROWN) { thrown = true; continue; }
        if (value === undefined || value === null || value === '') continue;
        if (typeof value === 'string' && eodIsPlaceholder(value)) continue;
        return value;
      }
      return thrown ? EOD_THROWN : undefined;
    };
    const rowDate = readAlt(['date', 'payment_date', 'paymentDate']);
    const rowAmount = readAlt(['amount', 'payment_amount', 'paymentAmount']);
    const rowMethod = readAlt(['method', 'payment_method', 'paymentMethod']);
    if (rowDate === EOD_THROWN || rowMethod === EOD_THROWN) continue;
    if (looseSummaryDate(rowDate) !== date) continue;
    if (eodRowExcluded(row)) continue;
    const amount = eodAmountOf(row, rowAmount);
    // A throwing amount getter with no usable cents field skips the
    // row (pinned); a readable cents field still counts the taking.
    if (rowAmount === EOD_THROWN && amount === null) continue;
    let rawId = '';
    for (const key of ['id', 'paymentId', 'payment_id']) {
      const value = readField(row, key);
      if ((typeof value === 'string' || typeof value === 'number')
        && String(value).trim() !== '' && !eodIsPlaceholder(String(value))) { rawId = value; break; }
    }
    // The same payment under a natural, fullwidth or Urdu-digit id
    // spelling is still one payment; a placeholder id identifies
    // nothing, so placeholder rows never dedupe against each other.
    const foldedId = eodClean(String(rawId)).toLowerCase().replace(/^#+/, '').replace(/[\uFE0F\u20E3]/g, '')
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
      .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x966))
      .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x9e6))
      .replace(/[\s_-]+/g, '')
      .replace(/\d+/g, (run) => String(Number(run)));
    if (foldedId && !eodIsPlaceholder(String(rawId))) {
      if (seenIds.has(foldedId)) continue;
      seenIds.add(foldedId);
    }
    const method = rowMethod;
    count += 1;
    const usable = amount !== null;
    if (usable) total += amount;
    const label = methodLabel(method);
    const key = methodKey(label);
    const part = byMethod.get(key) || { method: label, count: 0, total: 0 };
    part.count += 1;
    if (usable) part.total += amount;
    byMethod.set(key, part);
    if (isEndOfDayCashMethod(method)) {
      cashCount += 1;
      if (usable) cashTotal += amount;
    }
  }
  const methods = [...byMethod.values()].sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.method < b.method ? -1 : a.method > b.method ? 1 : 0;
  });
  return { date, count, total, cashTotal, cashCount, methods };
}

/**
 * "End of day — today: 3 payments · PKR 9,000" for the summary
 * headline, or "End of day — today: no payments yet" for an empty
 * day — said plainly, never hidden behind a blank. Plain English,
 * like the other live lines on that screen.
 */
function eodReadAny(obj, keys) {
  for (const key of keys) {
    const v = readField(obj, key);
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'string' && eodIsPlaceholder(v)) continue;
    return v;
  }
  return undefined;
}
// A count typed in Indic/keycap digits or as plain text is the
// same count; anything else is no count at all.
function eodCount(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.normalize('NFKC').replace(/[\uFE0F\u20E3]/g, '').trim()
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09E6));
  return /^\d+$/.test(text) ? Number(text) : null;
}
export function quickCollectEndOfDaySummaryText(summary) {
  const count = eodCount(eodReadAny(summary, ['count', 'totalCount', 'paymentsCount', 'paymentCount']));
  if (count === null || count <= 0 || count > 1000000) return 'End of day — today: no payments yet';
  const word = count === 1 ? 'payment' : 'payments';
  const total = eodParseAmount(readField(summary, 'total'));
  const shown = total !== null ? total : eodParseCents(eodReadAny(summary, ['totalCents', 'total_cents']));
  return `End of day — today: ${count} ${word} · ${shown === null ? 'Not set' : formatEndOfDaySummaryAmount(shown)}`;
}

/**
 * The end-of-day summary panel: the headline, one row per method
 * with its count and total, the cash total on its own line, and a
 * Close button. Amounts are formatted here, never recomputed, so
 * the panel cannot drift from the summary object the tests pin.
 * Method names come from recorded data, so every name is escaped.
 * An empty day shows the headline and the Close button only — no
 * method list and no cash line, so an empty day never reads as a
 * taking of nothing.
 */
export function quickCollectEndOfDaySummaryHtml(summary) {
  const s = summary && typeof summary === 'object' ? summary : {};
  const line = `<p class="eds-summary-line">${escapeHtml(quickCollectEndOfDaySummaryText(s))}</p>`;
  // QC Cash Modal Overhaul: the Close is an inline × at the panel's
  // top right (styled by .eds-panel-dismiss), not a secondary button
  // below the rows. The id is unchanged: the picker's delegated
  // handler closes on #edsEndOfDaySummaryClose.
  const close = '<button type="button" id="edsEndOfDaySummaryClose" class="eds-panel-dismiss" aria-label="Close end-of-day summary">×</button>';
  const count = eodCount(eodReadAny(s, ['count', 'totalCount', 'paymentsCount', 'paymentCount']));
  const rawMethods = eodReadAny(s, ['methods', 'byMethod', 'methodBreakdown', 'parts']);
  if (count === null || count <= 0 || !Array.isArray(rawMethods) || rawMethods.length === 0) {
    return `<div class="eds-summary-panel" role="region" aria-label="End-of-day summary">${line}${close}</div>`;
  }
  const merged = new Map();
  let partCount = 0;
  try { partCount = rawMethods.length; } catch { partCount = 0; }
  for (let i = 0; i < partCount; i += 1) {
    let part;
    try { part = rawMethods[i]; } catch { continue; }
    if (!part || typeof part !== 'object' || Array.isArray(part)) continue;
    const partRows = eodCount(eodReadAny(part, ['count', 'payments', 'paymentCount', 'rows']));
    if (partRows === null || partRows <= 0 || partRows > 1000000) continue;
    const label = methodLabel(eodReadAny(part, ['method', 'name', 'label', 'payment_method', 'paymentMethod']));
    const key = methodKey(label);
    const partRupees = eodParseAmount(readField(part, 'total'));
    const partTotal = partRupees !== null ? partRupees : eodParseCents(eodReadAny(part, ['totalCents', 'total_cents']));
    const prev = merged.get(key) || { method: label, count: 0, total: 0, usable: true };
    prev.count += partRows;
    if (partTotal === null) prev.usable = false; else prev.total += partTotal;
    merged.set(key, prev);
  }
  const rows = [...merged.values()].map((part) => {
    const word = part.count === 1 ? 'payment' : 'payments';
    return `<li><span class="eds-method-name">${escapeHtml(part.method)}</span> — ${part.count} ${word} · ${escapeHtml(part.usable ? formatEndOfDaySummaryAmount(part.total) : 'Not set')}</li>`;
  }).join('');
  const cashRupees = eodParseAmount(eodReadAny(s, ['cashTotal', 'cash_total', 'cashAmount', 'cash_amount']));
  const cashShown = cashRupees !== null ? cashRupees : eodParseCents(eodReadAny(s, ['cashTotalCents', 'cash_total_cents']));
  const cash = `<p class="eds-cash-line">Cash in hand: ${escapeHtml(cashShown === null ? 'Not set' : formatEndOfDaySummaryAmount(cashShown))}</p>`;
  return `<div class="eds-summary-panel" role="region" aria-label="End-of-day summary">${line}<ul class="eds-summary-methods">${rows}</ul>${cash}${close}</div>`;
}
