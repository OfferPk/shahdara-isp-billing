// Plan 100 (Plan 1-100) — Long-standing customer recognition list and
// anniversary thank-you draft.
//
// This module is the RECOGNITION LIST and the DRAFT only, and nothing
// else:
//
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     and never mutates an input. It never reads or rewrites the
//     drifting-away list from Plan 56 — loyal customers and drifting
//     customers are two different lists, and this module touches only
//     the loyal side. It names no bill, payment, or lifecycle field
//     of its own: payment standing arrives as caller-supplied counts
//     only (bills counted, bills paid in full, bills still
//     outstanding), so the module never opens a bill record itself.
//   - Tenure counts from the customer's activation date. Where a
//     service period list is supplied, tenure counts from the start
//     of the LATEST period only: a customer whose service lapsed
//     and restarted shows tenure from the latest continuous period,
//     never from the original connection. A recorded restart date
//     (continuousSince / restartDate) beats the connection date the
//     same way. A customer whose latest period already ended before
//     the fixture date is not currently continuous and never enters
//     the list.
//   - The list contains exactly the customers meeting the milestone
//     on the same fixture date: full years of continuous service at
//     or above the operator-set milestone (default one full year).
//     A customer one day short of the milestone is not listed, and
//     a future start date is never listed.
//   - A thank-you draft is bilingual (Roman Urdu or Urdu script)
//     and carries only the customer's name and their full years of
//     service. It promises nothing and changes nothing: no price
//     change, no bill change, no lifecycle change. Sending is never
//     automatic — the operator sends through the existing WhatsApp
//     route, and logging a send only records that send.
//   - Half-formed records are refused outright, never stored
//     half-formed. Unknown fields are dropped on normalisation, so
//     a record can never grow a field it does not own.

function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

// One clean line of text: a finite number reads as its digits, any
// other non-text (boolean, array, object) is refused outright, and
// bidi or zero-width controls plus line breaks can never forge a
// second line in a draft, list, or export.
function cleanText(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    value = String(value);
  }
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}


// Slot 7 Customers re-audit 2026-12-20: disguised-placeholder and
// canonical-identity guards. Placeholder is checked BEFORE any
// canonical key is built, so "N/A" can never canonicalise into a
// real-looking identity. Stored ids/names are never rewritten;
// canonical keys are for matching only.
const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil', 'unknown', 'notset', 'notrecorded', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function stripDisguise(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u0640\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}
function isPlaceholderText(value) {
  const key = stripDisguise(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
  if (PLACEHOLDER_KEYS.has(key)) return true;
  // Re-audit 2: a compound placeholder ("Unknown / N/A") is still a
  // placeholder when every part is one; a real compound name is kept.
  // "N/A" is folded first so its slash is not read as a separator.
  const folded = stripDisguise(value).toLowerCase().replace(/\bn\s*[/.]\s*a\b/g, 'na');
  const parts = folded.split(/\s*[/|,;&+]\s*|\s+-\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDER_KEYS.has(
    part.replace(/[^a-z0-9\u0600-\u06ff]+/g, '')))) return true;
  const words = folded.split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean);
  const placeholderWords = new Set(['unknown', 'none', 'null', 'nil', 'missing', 'not', 'set', 'recorded', 'available', 'no', 'name', 'na']);
  return words.length > 1 && words.every((word) => placeholderWords.has(word));
}
function isZeroIdentity(value) {
  return identityKey(value) === '0';
}
function identityKey(value) {
  return foldDigits(stripDisguise(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

/** Strict YYYY-MM-DD calendar date, or null (2026-02-30 is refused). */
export function validLoyaltyDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

// Re-audit 2: slash/dot and datetime record dates canonicalise to
// YYYY-MM-DD for tenure/send/restart reading only; the strict
// validator above is unchanged and impossible dates stay refused.
function canonicalLoyaltyDate(value) {
  const strict = validLoyaltyDate(value);
  if (strict) return strict;
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/
    .exec(foldDigits(value.trim()));
  if (!match) return null;
  return validLoyaltyDate(`${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`);
}

function dateParts(value) {
  return { year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)), day: Number(value.slice(8, 10)) };
}

function compareDates(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Add whole calendar years, clamping 29 February to 28 February. */
export function addLoyaltyYears(start, years) {
  if (!canonicalLoyaltyDate(start) || typeof years !== 'number' || !Number.isSafeInteger(years) || Math.abs(years) > 200) return null;
  const { year, month, day } = dateParts(canonicalLoyaltyDate(start));
  const targetYear = year + years;
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return `${String(targetYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/** Add whole calendar months, clamping to the target month's last day. */
export function addLoyaltyMonths(start, months) {
  if (!canonicalLoyaltyDate(start) || typeof months !== 'number' || !Number.isSafeInteger(months) || Math.abs(months) > 2400) return null;
  const { year, month, day } = dateParts(canonicalLoyaltyDate(start));
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total - targetYear * 12 + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Whole calendar years between start and asOf (anniversary-based).
 * A 29 February start reaches its anniversary on 28 February in a
 * non-leap year, matching the clamped anniversary date.
 */
export function fullLoyaltyYears(start, asOf) {
  if (!canonicalLoyaltyDate(start) || !canonicalLoyaltyDate(asOf)) return null;
  start = canonicalLoyaltyDate(start); asOf = canonicalLoyaltyDate(asOf);
  const s = dateParts(start);
  const a = dateParts(asOf);
  let years = a.year - s.year;
  if (compareDates(asOf, addLoyaltyYears(start, years)) < 0) years -= 1;
  return years;
}

/** Whole calendar months between start and asOf, same clamping rule. */
export function fullLoyaltyMonths(start, asOf) {
  if (!canonicalLoyaltyDate(start) || !canonicalLoyaltyDate(asOf)) return null;
  start = canonicalLoyaltyDate(start); asOf = canonicalLoyaltyDate(asOf);
  const s = dateParts(start);
  const a = dateParts(asOf);
  let months = (a.year - s.year) * 12 + (a.month - s.month);
  if (compareDates(asOf, addLoyaltyMonths(start, months)) < 0) months -= 1;
  return months;
}

/**
 * Start of the latest continuous service period for one customer, or
 * null when no usable start is recorded. Precedence: the latest
 * entry of a supplied period list, then a recorded restart date,
 * then the activation / connection date.
 */
export function continuousStartDate(customer) {
  try {
  if (!customer || typeof customer !== 'object') return null;
  const periods = Array.isArray(customer.periods) ? customer.periods : [];
  const validPeriods = periods
    .map((period) => {
      try {
      if (!period || typeof period !== 'object') return null;
      const start = canonicalLoyaltyDate(period.start);
      if (!start) return null;
      return { start, end: canonicalLoyaltyDate(period.end) };
      } catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => compareDates(a.start, b.start) || compareDates(a.end ?? '9999-12-31', b.end ?? '9999-12-31'));
  if (validPeriods.length > 0) return validPeriods[validPeriods.length - 1].start;
  return canonicalLoyaltyDate(customer.continuousSince)
    || canonicalLoyaltyDate(customer.restartDate)
    || canonicalLoyaltyDate(customer.activationDate)
    || canonicalLoyaltyDate(customer.connectionDate);
  } catch { return null; }
}

/** Latest supplied period for one customer, or null when none is usable. */
export function latestServicePeriod(customer) {
  try {
  if (!customer || typeof customer !== 'object' || !Array.isArray(customer.periods)) return null;
  const validPeriods = customer.periods
    .map((period) => {
      try {
      if (!period || typeof period !== 'object') return null;
      const start = canonicalLoyaltyDate(period.start);
      if (!start) return null;
      return { start, end: canonicalLoyaltyDate(period.end) };
      } catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => compareDates(a.start, b.start) || compareDates(a.end ?? '9999-12-31', b.end ?? '9999-12-31'));
  return validPeriods.length > 0 ? validPeriods[validPeriods.length - 1] : null;
  } catch { return null; }
}

/**
 * Tenure of one customer on one fixture date. Statuses: 'current'
 * (continuous to the fixture date), 'future' (start after the
 * fixture date), 'ended' (latest period ended before the fixture
 * date), 'no-date' (no usable start recorded). Invalid fixture
 * dates and customers without an id return null.
 */
export function tenureFor(customer, asOf) {
  try {
  const fixture = canonicalLoyaltyDate(asOf);
  if (!fixture) return null;
  if (!customer || typeof customer !== 'object') return null;
  const customerId = cleanText(customer.id);
  if (!customerId || isPlaceholderText(customerId) || isZeroIdentity(customerId)) return null;
  const start = continuousStartDate(customer);
  const base = {
    customerId,
    customerName: isPlaceholderText(cleanText(customer.name ?? customer.customerName)) ? '' : cleanText(customer.name ?? customer.customerName),
    mohalla: isPlaceholderText(cleanText(customer.mohalla ?? customer.area)) ? '' : cleanText(customer.mohalla ?? customer.area),
    start,
    fullYears: null,
    fullMonths: null,
    nextAnniversary: null,
    status: 'no-date',
  };
  if (!start) return base;
  if (compareDates(start, fixture) > 0) return { ...base, status: 'future' };
  const archivedFlag = customer.archived === true || customer.archived === 1
    || (typeof customer.archived === 'string'
      && ['true', 'yes', 'archived'].includes(identityKey(customer.archived)))
    || ['archived', 'cancelled', 'canceled', 'expired'].includes(
      identityKey(customer.status ?? customer.serviceStatus ?? ''));
  const cancellationDate = canonicalLoyaltyDate(customer.cancellationDate);
  const expiryDate = canonicalLoyaltyDate(customer.expiryDate);
  const archiveDate = archivedFlag ? canonicalLoyaltyDate(customer.archivedAt) : null;
  const endDates = [
    cancellationDate && compareDates(cancellationDate, fixture) <= 0 ? cancellationDate : null,
    expiryDate && compareDates(expiryDate, fixture) < 0 ? expiryDate : null,
    archiveDate && compareDates(archiveDate, fixture) <= 0 ? archiveDate : null,
  ].filter(Boolean).sort(compareDates);
  if (archivedFlag || endDates.length > 0) {
    const end = endDates[0] ?? null;
    return {
      ...base,
      status: 'ended',
      fullYears: end && compareDates(end, start) >= 0 ? fullLoyaltyYears(start, end) : null,
      fullMonths: end && compareDates(end, start) >= 0 ? fullLoyaltyMonths(start, end) : null,
    };
  }
  const latest = latestServicePeriod(customer);
  if (latest && latest.end && compareDates(latest.end, fixture) < 0) {
    return { ...base, status: 'ended', fullYears: fullLoyaltyYears(start, latest.end), fullMonths: fullLoyaltyMonths(start, latest.end) };
  }
  const fullYears = fullLoyaltyYears(start, fixture);
  return {
    ...base,
    status: 'current',
    fullYears,
    fullMonths: fullLoyaltyMonths(start, fixture),
    nextAnniversary: addLoyaltyYears(start, fullYears + 1),
  };
  } catch { return null; }
}

/** Operator-set milestone in whole years; anything unusable is 1. */
export function normalizeMilestoneYears(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 1 && value <= 100 ? value : 1;
  }
  if (typeof value === 'string') {
    // Re-audit 2: a decorated whole-year label ("5 years", "5.")
    // reads as its number; hex/exponent shapes still fall back.
    const folded = foldDigits(stripDisguise(value).trim())
      .replace(/\s*(?:years?|yrs?)\.?$/i, '').replace(/\.$/, '');
    if (/^\d+$/.test(folded)) {
      const years = Number(folded);
      if (Number.isSafeInteger(years) && years >= 1 && years <= 100) return years;
    }
  }
  return 1;
}

// A count reads as a plain decimal only: Urdu digits and grouped
// thousands count, hex, exponent, boolean, and array shapes do not.
function cleanCount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  }
  if (typeof value === 'string') {
    // Re-audit 2: a plain count with its unit word ("2 bills",
    // "2 years") reads as the count; other shapes still do not.
    const folded = foldDigits(value.trim())
      .replace(/\s*(?:bills?|paid|outstanding|years?|months?)\.?$/i, '');
    if (/^\d+(\.\d+)?$/.test(folded) || /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)) {
      return Math.floor(Number(folded.replaceAll(',', '')));
    }
  }
  return 0;
}

/** Plain-words payment standing from caller-supplied counts only. */
export function standingLabel(standing) {
  try {
  const billsCount = cleanCount(standing?.billsCount);
  const paidInFullCount = cleanCount(standing?.paidInFullCount);
  const outstandingCount = cleanCount(standing?.outstandingCount);
  if (outstandingCount > 0) return `${outstandingCount} bill${outstandingCount === 1 ? '' : 's'} still outstanding`;
  if (paidInFullCount > 0) return 'All bills paid in full';
  if (billsCount > 0) return 'Bills recorded';
  return 'No bills recorded';
  } catch { return 'No bills recorded'; }
}

/**
 * The recognition list: exactly the customers with current tenure
 * at or above the milestone on the fixture date, longest tenure
 * first, then name A–Z. Caller-supplied standings are looked up by
 * customer id; a customer without a standing row shows 'No bills
 * recorded', never a guessed standing.
 */
export function buildRecognitionList(customers, { asOf, milestoneYears = 1, standings = [] } = {}) {
  const fixture = canonicalLoyaltyDate(asOf);
  if (!fixture || !Array.isArray(customers)) return [];
  const milestone = normalizeMilestoneYears(milestoneYears);
  const standingById = new Map();
  for (const row of Array.isArray(standings) ? standings : []) {
    try {
      if (row && typeof row === 'object' && cleanText(row.customerId) && !isPlaceholderText(cleanText(row.customerId))) {
        standingById.set(identityKey(row.customerId), row);
      }
    } catch { /* throwing-getter standing row skipped */ }
  }
  const rows = [];
  const seenCustomers = new Set();
  for (const customer of customers) {
    const tenure = tenureFor(customer, fixture);
    if (!tenure || tenure.status !== 'current') continue;
    if (tenure.fullYears < milestone) continue;
    const identity = identityKey(tenure.customerId);
    if (seenCustomers.has(identity)) continue;
    seenCustomers.add(identity);
    const standing = standingById.get(identity);
    rows.push({
      ...tenure,
      standing: standingLabel(standing),
      // A 29 February start reaches its anniversary on 28 February
      // in a non-leap year, the same clamp full years already use.
      isAnniversaryToday: tenure.fullYears >= 1
        && addLoyaltyYears(tenure.start, tenure.fullYears) === fixture,
    });
  }
  rows.sort((a, b) => b.fullYears - a.fullYears
    || b.fullMonths - a.fullMonths
    || a.customerName.localeCompare(b.customerName)
    || a.customerId.localeCompare(b.customerId));
  return rows;
}

const RECOGNITION_MOHALLA_ALIASES = Object.freeze({
  bani: 'BANII',
  kishti: 'KISHTII',
  chamyaa: 'CHAMYAAA',
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA. Charyaa is NOT an alias — it is its own mohalla.
  jabbiyaaa: 'JABBIYAA',
});

export function canonicalRecognitionMohalla(value) {
  if (isPlaceholderText(cleanText(value))) return null;
  const key = stripDisguise(cleanText(value)).toLocaleUpperCase().replace(/\s+/g, ' ')
    .replace(/^[.,;:!?-]+|[.,;:!?-]+$/g, '').trim();
  if (!key) return null;
  const stripped = key.startsWith('MOHALLA ') ? key.slice('MOHALLA '.length).trim() : key;
  if (!stripped) return null;
  return RECOGNITION_MOHALLA_ALIASES[stripped.toLocaleLowerCase()] ?? stripped;
}

/** Filter recognition rows by mohalla (aliases folded); blank keeps all. */
export function filterRecognitionByMohalla(rows, mohalla) {
  const wanted = canonicalRecognitionMohalla(mohalla);
  if (!wanted) return Array.isArray(rows) ? [...rows] : [];
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    try { return row && typeof row === 'object' && canonicalRecognitionMohalla(row.mohalla) === wanted; }
    catch { return false; }
  });
}

/**
 * One bilingual thank-you draft for one recognition row. The draft
 * thanks the customer for their full years of service and promises
 * nothing: it carries no offer, no price, and no change of any kind.
 */
export function thankYouDraft(row, variant = 'roman') {
  try {
  if (!row || typeof row !== 'object') return '';
  const name = (isPlaceholderText(cleanText(row.customerName)) ? '' : cleanText(row.customerName))
    || (isPlaceholderText(cleanText(row.customerId)) ? '' : cleanText(row.customerId));
  const years = cleanCount(row.fullYears);
  if (!name || years < 1) return '';
  if (['urdu', 'urduscript'].includes(identityKey(variant))) {
    return `السلام علیکم ${name}! شاہدرہ فائبر نیٹ کی طرف سے دل سے شکریہ — آپ ${years} سال سے ہمارے ساتھ ہیں۔ آپ کے اعتماد پر ہی ہماری سروس چلتی ہے۔ شکریہ!`;
  }
  return `Assalam-o-Alaikum ${name}! Shahdara Fiber Net ki taraf se dil se shukriya — aap ${years} saal se hamare saath hain. Aap ke bharose par hi hamari service chalti hai. Shukriya!`;
  } catch { return ''; }
}

// Only these keys ever survive normalisation of a send-log entry.
const THANK_YOU_SEND_KEYS = ['id', 'customer', 'customerName', 'date', 'channel', 'variant'];

export function normalizeThankYouSend(record) {
  try {
  if (!record || typeof record !== 'object') return null;
  const id = cleanText(record.id);
  const customer = cleanText(record.customer);
  const date = canonicalLoyaltyDate(record.date);
  const channel = identityKey(record.channel);
  // Re-audit 2: decorated variant labels ("Urdu script", "roman.")
  // read as the plain variant; unknown variants still refused.
  const variantKey = identityKey(record.variant);
  const variant = variantKey === 'urduscript' ? 'urdu'
    : variantKey === 'romanurdu' || variantKey === 'romanscript' ? 'roman'
      : variantKey || 'roman';
  if (!id || !customer || !date || isPlaceholderText(id) || isPlaceholderText(customer)
    || isZeroIdentity(id) || isZeroIdentity(customer)) return null;
  if (channel !== 'whatsapp') return null;
  if (variant !== 'roman' && variant !== 'urdu') return null;
  const out = {
    id,
    customer,
    customerName: isPlaceholderText(cleanText(record.customerName)) ? '' : cleanText(record.customerName),
    date,
    channel,
    variant,
  };
  if (Object.keys(out).some((key) => !THANK_YOU_SEND_KEYS.includes(key))) return null;
  return out;
  } catch { return null; }
}

export function normalizeThankYouSendList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const item of list) {
    const record = normalizeThankYouSend(item);
    if (record) byId.set(identityKey(record.id), record);
  }
  const seenSends = new Set();
  return [...byId.values()].filter((record) => {
    const key = `${identityKey(record.customer)}|${record.date}|${record.variant}`;
    if (seenSends.has(key)) return false;
    seenSends.add(key);
    return true;
  });
}

export function upsertThankYouSend(list, record) {
  const normalized = normalizeThankYouSend(record);
  const kept = normalizeThankYouSendList(list);
  if (!normalized) return kept;
  return [...kept.filter((item) => identityKey(item.id) !== identityKey(normalized.id)
    && !(identityKey(item.customer) === identityKey(normalized.customer)
      && item.date === normalized.date && item.variant === normalized.variant)), normalized];
}

export function removeThankYouSend(list, id) {
  if (isPlaceholderText(cleanText(id))) return normalizeThankYouSendList(list);
  return normalizeThankYouSendList(list).filter((item) => identityKey(item.id) !== identityKey(id));
}

export function sendsForCustomer(list, customerId) {
  if (isPlaceholderText(cleanText(customerId))) return [];
  return normalizeThankYouSendList(list)
    .filter((item) => identityKey(item.customer) === identityKey(customerId))
    .sort((a, b) => compareDates(b.date, a.date) || a.id.localeCompare(b.id));
}

// Only these keys ever survive normalisation of a restart record.
const RESTART_KEYS = ['customer', 'restartDate'];

export function normalizeRestart(record) {
  try {
  if (!record || typeof record !== 'object') return null;
  const customer = cleanText(record.customer);
  const restartDate = canonicalLoyaltyDate(record.restartDate);
  if (!customer || !restartDate || isPlaceholderText(customer) || isZeroIdentity(customer)) return null;
  const out = { customer, restartDate };
  if (Object.keys(out).some((key) => !RESTART_KEYS.includes(key))) return null;
  return out;
  } catch { return null; }
}

export function normalizeRestartList(list) {
  if (!Array.isArray(list)) return [];
  const byCustomer = new Map();
  for (const item of list) {
    const record = normalizeRestart(item);
    if (record) byCustomer.set(identityKey(record.customer), record);
  }
  return [...byCustomer.values()];
}

export function upsertRestart(list, record) {
  const normalized = normalizeRestart(record);
  const kept = normalizeRestartList(list);
  if (!normalized) return kept;
  return [...kept.filter((item) => identityKey(item.customer) !== identityKey(normalized.customer)), normalized];
}

export function removeRestart(list, customerId) {
  if (isPlaceholderText(cleanText(customerId))) return normalizeRestartList(list);
  return normalizeRestartList(list).filter((item) => identityKey(item.customer) !== identityKey(customerId));
}

export function restartDateFor(list, customerId) {
  if (isPlaceholderText(cleanText(customerId))) return null;
  const found = normalizeRestartList(list).find((item) => identityKey(item.customer) === identityKey(customerId));
  return found ? found.restartDate : null;
}

export function recognitionSummaryText(rows, milestoneYears) {
  // Re-audit 2: a throwing-getter row is skipped and only a real
  // boolean anniversary flag counts, never a forged truthy string.
  const list = (Array.isArray(rows) ? rows : []).filter((row) => {
    try { return row && typeof row === 'object' && !isPlaceholderText(cleanText(row.customerId ?? row.customerName ?? 'x')); }
    catch { return false; }
  });
  const milestone = normalizeMilestoneYears(milestoneYears);
  if (list.length === 0) return `No customer has reached ${milestone} full year${milestone === 1 ? '' : 's'} of continuous service yet.`;
  const anniversaries = list.filter((row) => { try { return row.isAnniversaryToday === true; } catch { return false; } }).length;
  const extra = anniversaries > 0 ? `, including ${anniversaries} anniversary today` : '';
  return `${list.length} loyal customer${list.length === 1 ? '' : 's'} at ${milestone} full year${milestone === 1 ? '' : 's'} or more of continuous service${extra}.`;
}

function escapeLoyaltyHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function recognitionHtml(rows, sends = []) {
  const list = (Array.isArray(rows) ? rows : []).filter((row) => {
    try { return row && typeof row === 'object' && cleanText(row.customerName ?? row.customerId) !== undefined; }
    catch { return false; }
  });
  if (list.length === 0) return '<p>No loyal customer meets the milestone yet.</p>';
  const sentByCustomer = new Map();
  for (const send of normalizeThankYouSendList(sends)) {
    const key = identityKey(send.customer);
    sentByCustomer.set(key, (sentByCustomer.get(key) ?? 0) + 1);
  }
  const body = list.map((row) => { try {
    const sentCount = sentByCustomer.get(identityKey(row.customerId)) ?? 0;
    const sentNote = sentCount > 0 ? ` · Thank-you sent ${sentCount} time${sentCount === 1 ? '' : 's'}` : ' · Thank-you not sent yet';
    const anniversaryNote = row.isAnniversaryToday ? ' · Anniversary today' : '';
    const fullYears = Math.min(cleanCount(row.fullYears), 100);
    const fullMonths = Math.min(cleanCount(row.fullMonths), 1200);
    return `<tr><td>${escapeLoyaltyHtml(cleanText(row.customerName) || cleanText(row.customerId))}</td><td>${escapeLoyaltyHtml(cleanText(row.mohalla) || 'Not recorded')}</td><td>${escapeLoyaltyHtml(cleanText(row.start))}</td><td>${fullYears} year${fullYears === 1 ? '' : 's'} (${fullMonths} months)</td><td>${escapeLoyaltyHtml(cleanText(row.standing))}</td><td>${escapeLoyaltyHtml(`Next anniversary ${cleanText(row.nextAnniversary)}${anniversaryNote}${sentNote}`)}</td></tr>`;
  } catch { return ''; } }).join('');
  return `<table><thead><tr><th>Customer</th><th>Mohalla</th><th>Continuous since</th><th>Tenure</th><th>Payment standing</th><th>Note</th></tr></thead><tbody>${body}</tbody></table>`;
}

function csvCell(value) {
  let text = typeof value === 'number' && Number.isFinite(value) ? String(value) : cleanText(value);
  // A cell a spreadsheet would run as a formula is defused, even
  // when spaces hide the leading sign.
  if (/^\s*[=+\-@|%\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function recognitionCsv(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  const lines = ['Customer,Mohalla,Continuous since,Full years,Full months,Payment standing,Next anniversary'];
  for (const row of list) {
    try {
      lines.push([cleanText(row.customerName) || cleanText(row.customerId), row.mohalla || '', row.start, Math.min(cleanCount(row.fullYears), 100), Math.min(cleanCount(row.fullMonths), 1200), row.standing, row.nextAnniversary].map(csvCell).join(','));
    } catch { /* Re-audit 2: throwing-getter row skipped */ }
  }
  return lines.join('\n');
}

export function recognitionFilename() {
  return 'loyalty-recognition.csv';
}
