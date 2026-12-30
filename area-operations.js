// Plan T — Area and mohalla operations: one shared area-filter rule and
// one area view, composed from the figures the source screens already
// derive. Nothing here changes a record, a calculation, or a zone-merging
// rule; it only assembles and filters what already exists.
//
// THE FILTER PROBLEM THIS PLAN FIXES
// Before Plan T, three screens filtered "area" three different ways:
//  - the Customers list dropdown (form-validation.js filterCustomersByArea)
//    grouped by canonicalMohalla key, so "Bani", "MOHALLA BANI" and
//    "BANII" are one area;
//  - the Customers list Area search field (customer-search-filter.js)
//    did the same canonical match, plus a partial label/stored fallback
//    for typed queries;
//  - Top Defaulters (dashboard-top-defaulters.js calculateTopDefaulters)
//    compared the raw saved `area` field exactly, so a customer whose
//    mohalla is "BANII" but whose area field says something else (or
//    nothing) vanished from an area-filtered defaulter list.
// The helpers below are now the single rule every screen uses:
// an area is identified by its canonicalMohalla key (phase3.js, PR #428 —
// untouched here), and a customer belongs to an area when the canonical
// key of (mohalla || area) equals that key. The two refactored call
// sites delegate to these helpers; their behaviour is unchanged except
// for the Top Defaulters fix, which is the point of the plan.
//
// FIGURE AGREEMENT
// buildAreaOperationsView derives its figures from the same fields the
// source screens read, on the same fixture:
//  - dues / billed / paid: allocation balanceDueCents and billAmountCents
//    via allocations.forMonth — the exact fields buildMohallaCardStats
//    (SISP-175) sums for the Mohalla dashboard card, including its
//    rules (archived excluded, free connections never owe, a null
//    balance contributes 0);
//  - defaulters: the same per-customer outstanding sum, ranked the same
//    way calculateTopDefaulters ranks (outstanding desc, oldest overdue
//    desc, customer number asc) with the same risk thresholds (>=3
//    unpaid months or >=60 days overdue = critical; >=2 or >=30 = high;
//    otherwise moderate) and the same due-date fallback (bill.dueDate
//    or the 5th of the bill month);
//  - promises: the customer record's promiseDate / promiseAmount with
//    waada-queue.js overdue days and age bands (Plan O bands);
//  - collections: non-voided bill payments dated in the selected month
//    (payment.voided === true excluded, Plan K rule), the same payment
//    records the register reads.
// Inputs are never mutated; every returned row is a fresh object.

import { canonicalMohalla, DEFAULT_MOHALLAS } from './phase3.js';
import { waadaOverdueDays, waadaAgeBand } from './waada-queue.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { transliterateRomanToUrdu } from './urdu-names.js';

const normalizedText = (value) => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase();

// Strict figure parser shared by the guards below: real numbers and
// plain decimal strings (Urdu/Arabic digits folded to ASCII) only.
// Booleans, hex strings, Infinity and objects are garbage, not money.
function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(folded)) return null;
  const parsed = Number(folded);
  return Number.isFinite(parsed) ? parsed : null;
}

const textField = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

// Batch29 Customers: ONE placeholder-aware area-text rule for every
// Customers surface (card, dropdown, search, grouping, No-area).
// Placeholder text names no place: a stored mohalla of 'unknown' /
// 'n/a' / 'نامعلوم' must not shadow a real area underneath it, and a
// placeholder-only customer is No-area — never an "Unknown" dropdown
// option (canonicalMohalla itself is untouched, globally). The set is
// the customer-search-filter placeholder set, plus the phase3
// placeholder words canonicalMohalla already refuses (todo / fixme /
// lorem / placeholder / nan / xxx), so no placeholder spelling can
// hide the real area. A non-string field (mohalla: 123 from a damaged
// import) is likewise no area text, never a .trim() crash, and the
// stored record is never rewritten.
const AREA_PLACEHOLDER_TEXT = new Set([
  '', 'undefined', 'null', 'n/a', 'na', 'none', 'unknown', '-', '--',
  '{id}', '__proto__', 'tbd', 'nil', 'notset', 'not set', 'notrecorded',
  'not recorded', 'نامعلوم',
  'todo', 'fixme', 'lorem', 'lorem ipsum', 'placeholder', 'nan',
]);
const INVISIBLE_AREA_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufe00-\ufe0f\u0640\u00ad\u061c]/g;
const stripInvisibleArea = (value) => String(value ?? '').replace(INVISIBLE_AREA_RE, '');
const placeholderAreaBase = (value) => {
  const base = stripInvisibleArea(value).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/[.!\u06d4]+$/, '');
  return AREA_PLACEHOLDER_TEXT.has(base) || /^xxx+$/.test(base);
};
// A compound of placeholders ('N/A - unknown') is still no place; a
// real compound ('Pull - Side') is kept whole.
export function isPlaceholderAreaText(value) {
  if (typeof value !== 'string') return true;
  if (placeholderAreaBase(value)) return true;
  const text = stripInvisibleArea(value).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/n\/a/g, 'na');
  const parts = text.split(/\s*[-\u2013\u2014]\s*|\s*\/\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => placeholderAreaBase(part));
}
// A damaged record whose field getter throws reads as missing.
const safeAreaField = (customer, key) => {
  try { return customer?.[key]; } catch { return undefined; }
};
const realAreaField = (customer, key) => {
  const value = safeAreaField(customer, key);
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return text && !isPlaceholderAreaText(text) ? text : '';
};

/**
 * A customer's area text: the first real (non-blank, non-placeholder
 * string) of mohalla, then area. This is the grouping / dropdown /
 * canonical-key identity — zone deliberately does NOT join it, so a
 * zone never becomes a mohalla in a dropdown or a headcount.
 */
export function customerAreaText(customer) {
  if (!customer || typeof customer !== 'object') return '';
  return realAreaField(customer, 'mohalla') || realAreaField(customer, 'area');
}

/**
 * The display chain the customer card already used — mohalla, then
 * area, then zone — under the same placeholder / non-string rule.
 * "No area set" is defined by THIS chain: a zone-only customer shows
 * its zone on the card, so it is not a no-area customer.
 */
export function customerAreaDisplayText(customer) {
  if (!customer || typeof customer !== 'object') return '';
  return customerAreaText(customer) || realAreaField(customer, 'zone');
}
const customerAreaRaw = customerAreaText;

// Batch29 Customers: Urdu area search. Only Urdu spellings that
// already exist in the app are aliased — collector-assignments /
// dispute-cases (بنی، کشتی، چمیا) and the urdu-names place shapes
// (پلالیہ، چڑیہ، بریاں، ملہ، تھلی، نکر، سوڈا، حویلی، چوڑیہ،
// شاہدرہ، پل) — no new spelling is invented. Anything else matches
// through transliterateRomanToUrdu of the canonical label / stored
// spelling, so an Urdu query finds a Roman record and a Roman query
// finds an Urdu-stored record (بنی resolves to BANII identity).
const URDU_AREA_ALIASES = Object.freeze({
  'بنی': 'BANII',
  'کشتی': 'KISHTII',
  'چمیا': 'CHAMYAAA',
  'چمیہ': 'CHAMYAAA',
  'پلالیہ': 'PALALIYAA',
  'چڑیہ': 'CHARYAA',
  'بریاں': 'BARRIAN',
  'ملہ': 'MALLA',
  'تھلی': 'THALII',
  'نکر': 'NAKAR',
  'سوڈا': 'SODAA',
  'حویلی': 'HAVELI',
  'چوڑیہ': 'CHUDRIYAA',
  'شاہدرہ': 'SHAHDARA',
  'پل': 'PULL SIDE',
});
// Arabic-keyboard fold: ي/ك/ة/ه/ى spellings are the same Urdu word;
// diacritics and tatweel carry no place identity.
const foldUrduArea = (value) => stripInvisibleArea(value).normalize('NFKC')
  .replace(/[\u064b-\u0652\u0670]/g, '')
  .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
  .replace(/[\u0629\u0647]/g, '\u06c1').replace(/\u0649/g, '\u06cc')
  .trim().replace(/\s+/g, ' ');
// The generic محلہ prefix is not part of a mohalla's identity,
// exactly as canonicalMohalla treats a leading Roman "Mohalla".
const stripUrduMohallaPrefix = (value) => {
  let text = foldUrduArea(value);
  for (;;) {
    const prefix = /^محلہ(?:[\s:\-\u2013\u2014]+|$)/.exec(text);
    if (!prefix) return text;
    text = text.slice(prefix[0].length).trim();
  }
};
const hasUrduScript = (value) => /[\u0600-\u06ff]/.test(value);
// Batch30 Customers: Urdu display label for a mohalla — ONLY the
// Urdu spellings already in the app (the alias table above, read
// backwards by canonical key; بنی/تھلی, never an invented بانیی).
// A mohalla with no existing Urdu spelling (GANGALL, JABBIYAA, a
// custom area) keeps its canonical Roman label in Urdu mode too,
// and an Urdu-stored spelling prints exactly as stored. English
// is the canonical label the card already showed, byte-identical.
const URDU_AREA_LABELS = Object.freeze({
  banii: 'بنی',
  kishtii: 'کشتی',
  chamyaaa: 'چمیا',
  palaliyaa: 'پلالیہ',
  charyaa: 'چڑیہ',
  barrian: 'بریاں',
  malla: 'ملہ',
  thalii: 'تھلی',
  nakar: 'نکر',
  sodaa: 'سوڈا',
  haveli: 'حویلی',
  chudriyaa: 'چوڑیہ',
  shahdara: 'شاہدرہ',
  'pull side': 'پل',
});
const isUrduLang = (lang) => typeof lang === 'string'
  && (/^(?:ur(?:[-_].*)?|urdu(?:[-_].*)?|nastaliq)$/i.test(lang.trim()) || lang.trim() === 'اردو');

/**
 * Display label for one area spelling in the given language.
 * Placeholder / non-string text names no place and labels ''.
 * The stored record and the filter VALUE stay Roman canonical;
 * only this label changes with the language.
 */
export function areaDisplayLabel(raw, lang = 'en') {
  if (typeof raw !== 'string') return '';
  const text = raw.trim();
  if (!text || isPlaceholderAreaText(text)) return '';
  if (isUrduLang(lang)) {
    if (hasUrduScript(text)) return text;
    const resolved = resolveAreaFilter(text);
    return (resolved && URDU_AREA_LABELS[resolved.key]) || resolved?.label || text;
  }
  return resolveAreaFilter(text)?.label ?? text;
}
// Canonical identity of one area spelling: placeholder text resolves
// to nothing, a known Urdu spelling to its mohalla, everything else
// through canonicalMohalla unchanged.
function resolveAreaCanon(raw) {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || isPlaceholderAreaText(text)) return null;
  const urdu = stripUrduMohallaPrefix(text);
  if (!urdu) return null;
  const aliased = URDU_AREA_ALIASES[urdu];
  if (aliased) return canonicalMohalla(aliased);
  return canonicalMohalla(urdu === text ? text : urdu);
}

// 'YYYY-MM' with Urdu/Arabic digits folded and a real month, or ''.
function normalizeMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = value.trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(folded) ? folded : '';
}

// A real calendar 'YYYY-MM-DD' (no 2026-12-99, no 2026-02-30), or ''.
function validYmd(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return '';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? text : '';
}

const displayName = (customer) => textField(customer?.name) ?? 'Unnamed Subscriber';
const displayPhone = (customer) => textField(customer?.phone)
  ?? (typeof customer?.phone === 'number' && Number.isFinite(customer.phone) ? String(customer.phone) : '');
const numberSortKey = (value) => strictNumber(value) ?? 0;

const CANONICAL_KEYS = new Set(DEFAULT_MOHALLAS.map((name) => canonicalMohalla(name)?.key).filter(Boolean));

/** Canonical key for an area selection, or null for a blank selection. */
export function areaFilterKey(raw) {
  const canon = resolveAreaCanon(raw);
  return canon ? canon.key : null;
}

/**
 * The resolved identity of an area selection: its canonical key, readable
 * label, owner-standard stored spelling, and whether it is one of the
 * owner's canonical mohallas. Null for a blank selection.
 */
export function resolveAreaFilter(raw) {
  const canon = resolveAreaCanon(raw);
  if (!canon) return null;
  return { key: canon.key, label: canon.label, stored: canon.stored, canonical: CANONICAL_KEYS.has(canon.key) };
}

/** Canonical area key of a customer (or defaulter row) record, or null when it has no area set. */
export function customerAreaKey(customer) {
  if (!customer || typeof customer !== 'object') return null;
  return resolveAreaCanon(customerAreaRaw(customer))?.key ?? null;
}

/**
 * Exact area membership: blank / 'all' matches every customer; otherwise
 * the customer's canonical area key must equal the filter key. This is
 * the rule the Customers dropdown and the Top Defaulters area filter
 * now share.
 */
export function customerInArea(customer, areaKey) {
  if (typeof areaKey !== 'string') return true;
  const key = areaKey.trim().toLowerCase();
  if (!key || key === 'all') return true;
  return customerAreaKey(customer) === key;
}

/**
 * Customers-list Area search semantics: a canonical key match wins,
 * and partial typing still finds a mohalla by its readable label /
 * canonical spelling. Batch29: the zone is searchable too (partial
 * and canonical — the card shows a zone-only customer, so search must
 * find it), without joining the grouping identity above; and Urdu
 * queries match through the existing Urdu spellings /
 * transliteration, محلہ prefix stripped, Arabic letters folded. An
 * empty query matches everyone; a placeholder query matches nobody.
 */
export function customerMatchesAreaFilter(customer, query) {
  if (typeof query !== 'string') return true;
  const rawQuery = query.normalize('NFKC').trim();
  if (!rawQuery) return true;
  if (!customer || typeof customer !== 'object') return false;
  const queryText = stripUrduMohallaPrefix(rawQuery);
  if (!queryText || isPlaceholderAreaText(queryText)) return false;
  const queryCanon = resolveAreaCanon(queryText);
  const needle = normalizedText(queryText);
  const needleUrdu = foldUrduArea(queryText);
  // An exact known Urdu spelling is that mohalla only: بنی must not
  // prefix-match a stored بنیادی, and پل must not drag in پلالیہ.
  const exactUrduAlias = hasUrduScript(needleUrdu)
    && Object.hasOwn(URDU_AREA_ALIASES, needleUrdu);
  const candidates = [customerAreaText(customer), realAreaField(customer, 'zone')]
    .filter(Boolean)
    .filter((text, index, list) => list.indexOf(text) === index);
  for (const candidate of candidates) {
    const canon = resolveAreaCanon(candidate);
    if (queryCanon && canon && canon.key === queryCanon.key) return true;
    if (exactUrduAlias) continue;
    if (canon && (normalizedText(canon.label).includes(needle)
      || normalizedText(canon.stored).includes(needle))) return true;
    if (!hasUrduScript(needleUrdu)) continue;
    // Urdu forms of this candidate: its known Urdu spelling(s), the
    // transliteration of its canonical label / stored spelling, and
    // the stored text itself when it is already Urdu. Partial typing
    // matches at the start of the form or of a word in it — never
    // mid-word, so a short query cannot forge a match.
    const forms = new Set();
    if (canon) {
      for (const [urdu, roman] of Object.entries(URDU_AREA_ALIASES)) {
        if (canonicalMohalla(roman)?.key === canon.key) forms.add(urdu);
      }
      for (const roman of [canon.label, canon.stored]) {
        const urdu = transliterateRomanToUrdu(roman);
        if (urdu) forms.add(foldUrduArea(stripUrduMohallaPrefix(urdu)));
      }
    }
    if (hasUrduScript(candidate)) forms.add(stripUrduMohallaPrefix(candidate));
    else {
      const urdu = transliterateRomanToUrdu(candidate);
      if (urdu) forms.add(foldUrduArea(stripUrduMohallaPrefix(urdu)));
    }
    for (const form of forms) {
      if (!form) continue;
      if (form === needleUrdu || form.startsWith(needleUrdu)) return true;
      if (!needleUrdu.includes(' ')
        && form.split(' ').some((word) => word.startsWith(needleUrdu))) return true;
    }
  }
  return false;
}
function calendarDaysBetween(laterYmd, earlierYmd) {
  const parse = (s) => {
    const [y, m, d] = String(s).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((parse(laterYmd) - parse(earlierYmd)) / 86400000);
}

function defaulterRiskCategory(unpaidMonthsCount, oldestOverdueDays) {
  if (unpaidMonthsCount >= 3 || oldestOverdueDays >= 60) return 'critical';
  if (unpaidMonthsCount >= 2 || oldestOverdueDays >= 30) return 'high';
  return 'moderate';
}

/**
 * One area view: dues, defaulters, promises and collections for a single
 * area, for one month. `allocations` is a calculatePaymentAllocations
 * result (only forMonth is read). `todayStr` is 'YYYY-MM-DD' in PKT.
 * A blank area returns validArea: false with empty sections; an area
 * with no customers returns a valid, empty view (zeros, empty lists).
 */
export function buildAreaOperationsView({ customers, allocations, currentMonth, area, todayStr } = {}) {
  const empty = (extra) => ({
    validArea: false, area: null, month: normalizeMonth(currentMonth),
    customerCount: 0, freeCount: 0, duesPKR: 0, billedCount: 0, paidCount: 0, paidPct: null,
    collectionsPKR: 0, collectionReceiptCount: 0, promiseCount: 0, promisedPKR: 0, defaulterCount: 0,
    defaulters: [], promises: [], ...extra,
  });
  const resolved = resolveAreaFilter(area);
  if (!resolved) return empty({ reason: 'Choose an area to open its operations view.' });
  const month = normalizeMonth(currentMonth);
  const today = validYmd(todayStr);
  const list = Array.isArray(customers) ? customers : [];
  // Only a real archived flag excludes; the same customer record listed
  // twice (same object or same id) is one roster row, never double money.
  const seenCustomers = new Set();
  const seenIds = new Set();
  const roster = list.filter((customer) => {
    if (!customer || typeof customer !== 'object' || customer.archived === true) return false;
    if (customerAreaKey(customer) !== resolved.key) return false;
    if (seenCustomers.has(customer)) return false;
    const id = customer.id;
    if ((typeof id === 'string' && id.trim()) || (typeof id === 'number' && Number.isFinite(id))) {
      if (seenIds.has(id)) return false;
      seenIds.add(id);
    }
    seenCustomers.add(customer);
    return true;
  });

  let freeCount = 0;
  let duesCents = 0;
  let billedCount = 0;
  let paidCount = 0;
  let collectionsPKR = 0;
  let collectionReceiptCount = 0;
  const defaulters = [];
  const promises = [];
  const seenPayments = new Set();
  const seenPaymentIds = new Set();

  for (const customer of roster) {
    if (customer.isFreeConnection === true) {
      freeCount += 1;
      continue;
    }
    let outstandingCents = 0;
    const unpaidMonths = [];
    const seenBillMonths = new Set();
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      const billMonth = normalizeMonth(bill.month);
      // One balance per customer-month: a duplicated bill entry (or an
      // invalid month like 2026-13) never double-counts dues/billed.
      if (billMonth && !seenBillMonths.has(billMonth)) {
        seenBillMonths.add(billMonth);
        const summary = allocations?.forMonth?.(customer.id, billMonth);
        const balance = strictNumber(summary?.balanceDueCents);
        if (balance !== null && balance > 0) {
          outstandingCents += balance;
          const dueYmd = validYmd(bill.dueDate) || `${billMonth}-05`;
          unpaidMonths.push({
            month: billMonth,
            dueYmd,
            daysOverdue: today ? Math.max(0, calendarDaysBetween(today, dueYmd)) : 0,
            balanceDuePKR: Math.round(balance / 100),
          });
        }
        if (month && billMonth === month && strictNumber(summary?.billAmountCents) !== null) {
          billedCount += 1;
          if (balance === 0) paidCount += 1;
        }
      }
      for (const payment of Array.isArray(bill.payments) ? bill.payments : []) {
        if (!payment || typeof payment !== 'object' || isVoidedPayment(payment)) continue;
        const paymentDate = validYmd(payment.date);
        if (!month || !paymentDate || paymentDate.slice(0, 7) !== month) continue;
        const amount = strictNumber(payment.amount);
        if (amount === null || amount <= 0) continue;
        if (seenPayments.has(payment)) continue;
        const paymentId = payment.id;
        if ((typeof paymentId === 'string' && paymentId.trim()) || (typeof paymentId === 'number' && Number.isFinite(paymentId))) {
          if (seenPaymentIds.has(paymentId)) continue;
          seenPaymentIds.add(paymentId);
        }
        seenPayments.add(payment);
        collectionsPKR += amount;
        collectionReceiptCount += 1;
      }
    }
    duesCents += outstandingCents;
    if (outstandingCents > 0) {
      unpaidMonths.sort((a, b) => a.month.localeCompare(b.month));
      const oldestOverdueDays = unpaidMonths.reduce((max, row) => Math.max(max, row.daysOverdue), 0);
      defaulters.push({
        id: customer.id,
        customerNumber: customer.customerNumber ?? null,
        name: displayName(customer),
        phone: displayPhone(customer),
        totalOutstandingPKR: Math.round(outstandingCents / 100),
        unpaidMonths,
        unpaidMonthsCount: unpaidMonths.length,
        oldestDueDate: unpaidMonths[0]?.dueYmd ?? null,
        oldestOverdueDays,
        riskCategory: defaulterRiskCategory(unpaidMonths.length, oldestOverdueDays),
      });
    }
  }
  defaulters.sort((a, b) =>
    b.totalOutstandingPKR - a.totalOutstandingPKR
    || b.oldestOverdueDays - a.oldestOverdueDays
    || numberSortKey(a.customerNumber) - numberSortKey(b.customerNumber));

  for (const customer of roster) {
    const promiseDate = typeof customer.promiseDate === 'string' ? customer.promiseDate.trim() : '';
    const overdueDays = waadaOverdueDays(promiseDate, today || undefined);
    if (overdueDays === null) continue;
    promises.push({
      id: customer.id,
      customerNumber: customer.customerNumber ?? null,
      name: displayName(customer),
      phone: displayPhone(customer),
      promiseDate,
      promiseAmount: (() => { const amount = strictNumber(customer.promiseAmount); return amount !== null && amount > 0 ? amount : null; })(),
      promiseNote: customer.promiseNote ?? '',
      overdueDays,
      ageBand: waadaAgeBand(promiseDate, today || undefined),
      isOverdue: overdueDays > 0,
    });
  }
  promises.sort((a, b) =>
    b.overdueDays - a.overdueDays
    || a.promiseDate.localeCompare(b.promiseDate)
    || numberSortKey(a.customerNumber) - numberSortKey(b.customerNumber));

  const promisedPKR = promises.reduce((sum, row) => sum + (row.promiseAmount ?? 0), 0);

  return {
    validArea: true,
    area: resolved,
    month,
    customerCount: roster.length,
    freeCount,
    duesPKR: Math.round(duesCents / 100),
    billedCount,
    paidCount,
    paidPct: billedCount > 0 ? Math.min(100, Math.max(0, Math.round((paidCount / billedCount) * 100))) : null,
    collectionsPKR: Math.round(collectionsPKR),
    collectionReceiptCount,
    promiseCount: promises.length,
    promisedPKR: Math.round(promisedPKR),
    defaulterCount: defaulters.length,
    defaulters,
    promises,
    sources: 'Dues, billed and paid: allocation balanceDueCents / billAmountCents (same fields as the Mohalla card). '
      + 'Defaulters: same per-customer outstanding sum and ranking as Top Defaulters. '
      + 'Promises: customer promiseDate / promiseAmount with waada-queue overdue days and age bands. '
      + 'Collections: non-voided bill payments dated in the selected month. This view changes no record.',
  };
}

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Read-only HTML rendering of an area view for the app dialog. All values are escaped. */
export function areaOperationsViewHtml(view) {
  if (!view || !view.validArea) {
    return `<p>${escapeHtml(view?.reason || 'Choose an area to open its operations view.')}</p>`;
  }
  const paidText = view.paidPct === null || view.paidPct === undefined ? '—' : `${escapeHtml(view.paidPct)}%`;
  const defaulterLines = view.defaulters.length
    ? view.defaulters.map((row) => `<p><span>${escapeHtml(row.name)}${row.customerNumber !== null ? ` #${escapeHtml(row.customerNumber)}` : ''} · ${escapeHtml(row.unpaidMonthsCount)} unpaid month${row.unpaidMonthsCount === 1 ? '' : 's'} · ${escapeHtml(row.riskCategory)}</span><strong>${escapeHtml(row.totalOutstandingPKR)} PKR</strong></p>`).join('')
    : '<p><span>No defaulters in this area.</span></p>';
  const promiseLines = view.promises.length
    ? view.promises.map((row) => `<p><span>${escapeHtml(row.name)}${row.customerNumber !== null ? ` #${escapeHtml(row.customerNumber)}` : ''} · promise ${escapeHtml(row.promiseDate)}${row.isOverdue ? ` · ${escapeHtml(row.overdueDays)} days overdue${row.ageBand ? ` (${escapeHtml(row.ageBand)})` : ''}` : ' · not yet due'}</span><strong>${row.promiseAmount !== null ? `${escapeHtml(row.promiseAmount)} PKR` : '—'}</strong></p>`).join('')
    : '<p><span>No promises recorded in this area.</span></p>';
  return `<article class="owner-month-report-section"><h3>${escapeHtml(view.area.stored)} — ${escapeHtml(view.month)}</h3>`
    + `<p><span>Customers</span><strong>${escapeHtml(view.customerCount)}${view.freeCount > 0 ? ` (${escapeHtml(view.freeCount)} free)` : ''}</strong></p>`
    + `<p><span>Total dues</span><strong>${escapeHtml(view.duesPKR)} PKR</strong></p>`
    + `<p><span>This month billed / paid</span><strong>${escapeHtml(view.billedCount)} / ${escapeHtml(view.paidCount)} (${paidText})</strong></p>`
    + `<p><span>Collections this month</span><strong>${escapeHtml(view.collectionsPKR)} PKR · ${escapeHtml(view.collectionReceiptCount)} receipts</strong></p>`
    + `<p><span>Promises</span><strong>${escapeHtml(view.promiseCount)} · ${escapeHtml(view.promisedPKR)} PKR promised</strong></p></article>`
    + `<article class="owner-month-report-section"><h3>Defaulters</h3>${defaulterLines}</article>`
    + `<article class="owner-month-report-section"><h3>Promises (Waada)</h3>${promiseLines}</article>`
    + `<p class="owner-month-report-footnote">${escapeHtml(view.sources)}</p>`;
}
