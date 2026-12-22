// Plan 7 (Plan 1-100) — Receivables ageing by BILL age (not promise age).
//
// READ-ONLY. This module groups outstanding BILLS by how many whole
// calendar months have passed since the bill month, as of a given
// month:
//
//   current  — bill month is the as-of month (0 months old)
//   one      — bill month is 1 month before the as-of month
//   two      — bill month is 2 months before the as-of month
//   threePlus— bill month is 3 or more months before the as-of month
//
// This is deliberately NOT the other two ageing views in the app, and
// it replaces neither of them:
//   - dashboard-dues-aging.js buckets by DAYS past the due date
//     (0-30 / 31-60 / 61-90 / 90+ days overdue);
//   - Plan O Waada age bands (1-3 / 4-7 / 8-14 / 15+ days) bucket
//     PROMISE age, i.e. how long a promise has been broken.
// Plan 7 buckets BILL age only: a bill from three months ago sits in
// "3+ months" even if no Waada was ever made against it, and a
// Waada broken yesterday does not move a current bill into an
// older bucket. No Waada field is read here at all.
//
// Sharafat 88: the module now imports { t } from nav-language.js ONLY
// — nav-language.js itself imports nothing, so the module still pulls
// in no app graph (no store, no DOM, no app.js) and stays usable
// standalone; the import exists so the renderers can translate at
// render time while the data model stays English-canonical. The caller
// supplies bill-level entries
// (one per outstanding bill) together with the as-of month; the
// module never reads a record, never recounts a payment, and never
// changes a bill, a total, or a Waada record.
//
// Input entry shape:
//   {
//     customerId, customerName, mohalla (raw string, may be blank),
//     billMonth ("YYYY-MM"), amount (outstanding integer CENTS for
//     this bill — Sharafat 14: the module carries cents end-to-end
//     and rounds only at display; a caller passing rupees would
//     silently inflate ageing 100x, so never pass rupees here)
//   }
// Optional per-entry overrides: mohallaKey / mohallaLabel, when the
// caller has already resolved the mohalla through the app's
// canonical rule (phase3 canonicalMohalla). Otherwise the module
// derives a key itself: trimmed, upper-cased, with a leading
// "MOHALLA " prefix stripped, so "Bani", "MOHALLA BANI" and "BANII"
// spellings that canonicalise alike group together; a blank mohalla
// groups under "Unassigned" and is never dropped.
//
// Ageing rules, stated plainly:
//   - A bill dated in a FUTURE month relative to the as-of month
//     counts as current (age clamped to 0): it is not yet aged.
//   - An entry with an unparseable bill month is NOT silently put
//     in a bucket. It is listed in `unaged` and its amount still
//     counts in `totalOutstanding`, so nothing vanishes. The
//     invariant is: sum(bucket amounts) + unaged amount =
//     totalOutstanding, and when every entry has a valid month,
//     sum(bucket amounts) = totalOutstanding exactly.
//   - Entries with amount <= 0 are not outstanding bills and are
//     excluded, reported as `skippedNonOutstanding` (a count, not
//     an amount). Zero-amount bills therefore cannot inflate a
//     bucket or break the sum.
//   - Amounts are integer cents end-to-end (Sharafat 14): the caller
//     passes balanceDueCents straight through, buckets and totals
//     stay in cents, and only the display (formatAmount) rounds to
//     whole rupees; num() guards non-integer input by rounding to the
//     nearest cent. The CSV writes exact decimal rupees (ageingCsv).
//   - Nothing is mutated: input entries are read, never written.

import { t } from './nav-language.js';

// Sharafat 88: bucket keys ('current'/'one'/'two'/'threePlus') map to the
// ageing_bucket_* dict keys at RENDER time only — the data model
// (AGEING_BUCKETS labels/descriptions) stays English-canonical, so
// 'threePlus' needs its 'three_plus' suffix here, not a model change.
const AGEING_BUCKET_DICT_SUFFIX = Object.freeze({ current: 'current', one: 'one', two: 'two', threePlus: 'three_plus' });
function ageingBucketLabel(bucketKey, lang = null) {
  return t(`ageing_bucket_${AGEING_BUCKET_DICT_SUFFIX[bucketKey] ?? bucketKey}`, lang);
}
function ageingBucketDescription(bucketKey, lang = null) {
  return t(`ageing_bucket_${AGEING_BUCKET_DICT_SUFFIX[bucketKey] ?? bucketKey}_desc`, lang);
}

// Sharafat 88: the CSV totals header is lowercase by convention
// ('mohalla,total,bills,current,…' — pinned by the plan7 CSV test),
// while the per-row bucket label keeps the Title Case bucket label.
// Lowercasing the first character is a no-op for Urdu script (no
// case), so the Urdu header shows exactly the translated bucket label.
function ageingCsvBucketLabel(bucketKey, lang = null) {
  const label = ageingBucketLabel(bucketKey, lang);
  return label.charAt(0).toLowerCase() + label.slice(1);
}

export const AGEING_BUCKETS = Object.freeze([
  Object.freeze({ key: 'current', label: 'Current', ageMonths: 0, description: 'Bill month is the as-of month' }),
  Object.freeze({ key: 'one', label: '1 month', ageMonths: 1, description: 'Bill month is 1 month before the as-of month' }),
  Object.freeze({ key: 'two', label: '2 months', ageMonths: 2, description: 'Bill month is 2 months before the as-of month' }),
  Object.freeze({ key: 'threePlus', label: '3+ months', ageMonths: 3, description: 'Bill month is 3 or more months before the as-of month' }),
]);

export const AGEING_BUCKET_KEYS = Object.freeze(AGEING_BUCKETS.map((bucket) => bucket.key));


// Dues re-audit 2: stored/imported spellings rescue. Slash/dot/
// single-digit months and dates, tatweel/bracket canonical text,
// compound placeholders, fallback fields and Rs/PKR amounts read
// plainly. Canonical exact values win first, ambiguous text
// refuses, pure Urdu is never a placeholder, a stored spelling is
// never rewritten, and strict public validators stay strict.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks2(value) {
  return String(value).replace(/\u0640/g, '');
}
function unwrapText(value) {
  if (!/[\u0640\uff01-\uff5e\[\({]/.test(value) && !/[.\u06d4]\s*$/.test(value)) return String(value).trim();
  const raw = stripMarks2(foldFullwidthAscii(value)).trim();
  const hadLead = /^[\[\({]/.test(raw);
  const noLead = raw.replace(/^[\[\({\s]+/, '');
  return (hadLead ? noLead.replace(/[\]\)\}\s.\u06d4]+$/, '') : noLead.replace(/[.\u06d4]+$/, '')).trim();
}
function isCompoundPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const cleaned = unwrapText(value).toLowerCase();
  if (!cleaned) return true;
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', 'unknown', 'tbd', '__proto__', 'constructor', 'prototype', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
  if (!/[\s\/\-–—|,;:]/.test(cleaned)) return bad.has(cleaned);
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function stripCurrency(value) {
  return String(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '').trim();
}

const MONTH_RE = /^(\d{4})-(\d{2})$/;

// Sharafat 14: amounts are integer cents — Math.round here is only
// the guard against non-integer input, never a rupee rounding.
// Urdu/Arabic-Indic digits fold to ASCII so a figure or month typed
// on an Urdu keyboard is read, not silently dropped to zero/unaged.
function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}
const PLACEHOLDERS = new Set(['', 'n/a', 'na', 'not set', 'not-set', 'none', 'nil', 'null', 'undefined', '-', '--', 'unknown', 'mohalla']);
function isPlaceholder(value) {
  const text = String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  return PLACEHOLDERS.has(text.toLowerCase()) || isCompoundPlaceholder(text);
}
const MAX_AGEING_CENTS = 1e14;
function num(value) {
  if (typeof value === 'boolean' || value == null) return 0;
  let n = null;
  if (typeof value === 'number') {
    n = Number.isFinite(value) ? value : null;
  } else if (typeof value === 'string') {
    // Plain grouped decimal only: a grouped/fullwidth/Arabic-separator
    // figure counts; exponent and hex never become outstanding cents.
    const folded = stripCurrency(foldDigits(foldFullwidthAscii(unwrapText(value)))).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded) || /^-?\d+(\.\d+)?$/.test(folded)) {
      n = Number(folded.replace(/,/g, ''));
    }
  }
  if (n === null || !Number.isFinite(n) || Math.abs(n) > MAX_AGEING_CENTS) return 0;
  return Math.round(n);
}
const countOf = (value) => Math.max(0, Math.trunc(num(value)));
const safeGet = (obj, key) => { try { return obj[key]; } catch { return undefined; } };

function str(value) {
  if (value == null || typeof value === 'boolean' || typeof value === 'object') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return stripMarks2(String(value).normalize('NFKC'))
    .replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]+/g, ' ');
}
function cleanName(value) {
  const text = str(value).trim().replace(/\s+/g, ' ');
  return isPlaceholder(text) ? '' : text;
}
const idKey = (value) => unwrapText(foldDigits(cleanName(value))).toLowerCase();

function escapeHtml(value) {
  return str(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = str(value);
  // Spreadsheet formula guard: a name starting = + - @ (or tab/CR
  // before one) must not execute when the CSV is opened.
  if (/^[\t\r ]*[=+@-]/.test(text) && !/^-\d+(\.\d+)?$/.test(text.trim())) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatAmount(value) {
  // Sharafat 14: value is integer cents — round to whole rupees ONLY
  // at display, so 150050 cents prints "Rs. 1,501", never "Rs. 150,050".
  return `Rs. ${Math.round(num(value) / 100).toLocaleString('en-US')}`;
}

// Sharafat 14 (parent decision 2026-11-13): the CSV writes exact
// decimal rupees — 150050 cents is "1500.50", never "150050" (cents
// in a CSV would be misread as rupees). Two decimals always, so the
// row section and the mohalla-totals section reconcile to the paisa.
function formatCsvAmount(cents) {
  return (num(cents) / 100).toFixed(2);
}

/** Strict YYYY-MM validation against the real calendar (month 01-12). */
export function isValidBillMonth(value) {
  if (typeof value !== 'string') return false;
  const match = MONTH_RE.exec(foldDigits(value).trim());
  if (!match) return false;
  const month = Number(match[2]);
  return Number(match[1]) >= 1 && month >= 1 && month <= 12;
}

function canonicalMonth(value) {
  if (typeof value !== 'string') return '';
  const m = /^(\d{4})[-\/.](\d{1,2})$/.exec(unwrapText(foldDigits(value)));
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]);
  if (year < 1 || month < 1 || month > 12) return '';
  return `${m[1]}-${String(month).padStart(2, '0')}`;
}

/**
 * Whole calendar months between a bill month and the as-of month.
 * Positive when the bill is older, 0 for the as-of month itself,
 * negative for a future bill month. Returns null when either month
 * is not a valid YYYY-MM value.
 */
export function billAgeMonths(billMonth, asOfMonth) {
  const bill = canonicalMonth(billMonth);
  const asOf = canonicalMonth(asOfMonth);
  if (!bill || !asOf) return null;
  const [billYear, billMon] = bill.split('-').map(Number);
  const [asOfYear, asOfMon] = asOf.split('-').map(Number);
  return (asOfYear - billYear) * 12 + (asOfMon - billMon);
}

/**
 * Bucket key for a bill age in months, or null when the age is
 * unknown. Future bills (negative age) count as current.
 */
export function ageingBucketForMonths(ageMonths) {
  if (!Number.isInteger(ageMonths)) return null;
  if (ageMonths <= 0) return 'current';
  if (ageMonths === 1) return 'one';
  if (ageMonths === 2) return 'two';
  return 'threePlus';
}

/** Bucket key for one bill month as of a given month, or null. */
export function ageingBucketForBill(billMonth, asOfMonth) {
  return ageingBucketForMonths(billAgeMonths(billMonth, asOfMonth));
}

/**
 * Default mohalla grouping key: trimmed, upper-cased, leading
 * "MOHALLA " stripped, internal whitespace collapsed. Blank input
 * maps to the sentinel key "UNASSIGNED" so unassigned bills are
 * grouped, never dropped. A caller that already resolved the
 * canonical mohalla may pass mohallaKey / mohallaLabel on the
 * entry instead; those win over this derivation.
 */
export function ageingMohallaKey(raw) {
  const text = unwrapText(str(raw)).trim().replace(/\s+/g, ' ');
  if (!text || isPlaceholder(text)) return 'UNASSIGNED';
  const upper = text.toUpperCase();
  const stripped = upper.startsWith('MOHALLA ') ? upper.slice('MOHALLA '.length) : upper;
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA, so it folds to the same key. Charyaa is its own
  // mohalla and never folds to Chamyaa.
  return stripped === 'JABBIYAAA' ? 'JABBIYAA' : stripped;
}

export function ageingMohallaLabel(raw, lang = null) {
  const text = unwrapText(str(raw)).trim().replace(/\s+/g, ' ');
  if (!text || isPlaceholder(text)) return t('ageing_unassigned', lang);
  // Owner 5-part fix: display label in consistent Title Case, so a
  // stored 'CHARYAA' and a stored 'Charyaa' read the same; the folded
  // JABBIYAAA spelling reads as its canonical 'Jabbiyaa'.
  if (ageingMohallaKey(raw) === 'JABBIYAA') return 'Jabbiyaa';
  return text.split(' ').map((word) => {
    const chars = Array.from(word);
    if (!chars.length) return word;
    // Same rule as phase3's readableLabel: a 2–3-letter all-caps
    // word (an acronym or a short label such as 'X<Y') keeps its
    // own casing instead of being forced to Title Case.
    const letters = word.match(/\p{L}/gu) ?? [];
    if (letters.length >= 2 && letters.length <= 3 && letters.every((letter) => letter === letter.toLocaleUpperCase('en-US'))) return word;
    return chars[0].toLocaleUpperCase('en-US') + chars.slice(1).join('').toLocaleLowerCase('en-US');
  }).join(' ');
}

function compareEntries(a, b) {
  if (b.amount !== a.amount) return b.amount - a.amount;
  return str(a.customerName).localeCompare(str(b.customerName));
}

function compareCustomers(a, b) {
  if (b.amount !== a.amount) return b.amount - a.amount;
  return str(a.customerName).localeCompare(str(b.customerName));
}

function compareMohallas(a, b, compareAreas = null) {
  if (b.total !== a.total) return b.total - a.total;
  // Mohalla Numbering: the amount stays the primary rank; ties break
  // by the caller's mohalla order when given (the app passes the
  // numbered order), otherwise by label — the order is supplied, never
  // copied here (the module's only import is nav-language.js, which
  // carries no mohalla order).
  if (typeof compareAreas === 'function') return compareAreas(a.label, b.label);
  return str(a.label).localeCompare(str(b.label));
}

/**
 * Build the ageing view for one as-of month.
 *
 * Returns:
 *   {
 *     valid, asOfMonth,
 *     buckets: { current, one, two, threePlus } — each
 *       { key, label, description, amount, billCount,
 *         customerCount, customers: [
 *           { customerId, customerName, mohallaKey, mohallaLabel,
 *             amount, billCount, billMonths[] } ] } (amount desc),
 *     mohallaTotals: [ { key, label, total, billCount,
 *       byBucket: { current, one, two, threePlus } } ] (total desc),
 *     bucketTotal, unaged: [ { customerId, customerName,
 *       mohallaKey, mohallaLabel, billMonth, amount } ],
 *     unagedAmount, totalOutstanding,
 *     billCount, customerCount, skippedNonOutstanding,
 *     sumsMatch  // mohalla totals sum === totalOutstanding
 *   }
 *
 * `valid` is false (and every total is 0) when asOfMonth is not a
 * valid YYYY-MM value; the caller must not render an invalid view.
 */
export function buildReceivablesAgeing(entries, asOfMonth, compareAreas = null) {
  const emptyBuckets = () => {
    const out = {};
    for (const bucket of AGEING_BUCKETS) {
      out[bucket.key] = {
        key: bucket.key,
        label: bucket.label,
        description: bucket.description,
        amount: 0,
        billCount: 0,
        customerCount: 0,
        customers: [],
      };
    }
    return out;
  };
  const empty = (valid) => ({
    valid,
    asOfMonth: canonicalMonth(asOfMonth),
    buckets: emptyBuckets(),
    mohallaTotals: [],
    bucketTotal: 0,
    unaged: [],
    unagedAmount: 0,
    totalOutstanding: 0,
    billCount: 0,
    customerCount: 0,
    skippedNonOutstanding: 0,
    sumsMatch: true,
  });
  if (!canonicalMonth(asOfMonth)) return empty(false);

  const asOf = canonicalMonth(asOfMonth);
  const buckets = emptyBuckets();
  const bucketCustomerMaps = { current: new Map(), one: new Map(), two: new Map(), threePlus: new Map() };
  const unaged = [];
  const mohallaMap = new Map();
  const customerIds = new Set();
  let skippedNonOutstanding = 0;

  const addToMohalla = (key, label, bucketKey, amount) => {
    let row = mohallaMap.get(key);
    if (!row) {
      row = {
        key,
        label,
        total: 0,
        billCount: 0,
        byBucket: { current: 0, one: 0, two: 0, threePlus: 0 },
      };
      mohallaMap.set(key, row);
    }
    row.total += amount;
    row.billCount += 1;
    if (bucketKey) row.byBucket[bucketKey] += amount;
  };

  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== 'object') continue;
    const amount = num(safeGet(entry, 'amount') ?? safeGet(entry, 'balanceDueCents') ?? safeGet(entry, 'balanceCents'));
    if (!(amount > 0)) {
      skippedNonOutstanding += 1;
      continue;
    }
    const customerId = cleanName(safeGet(entry, 'customerId') ?? safeGet(entry, 'customer_id'));
    const customerName = cleanName(safeGet(entry, 'customerName') ?? safeGet(entry, 'name'));
    const callerKey = str(safeGet(entry, 'mohallaKey')).trim().replace(/\s+/g, ' ');
    const callerLabel = str(safeGet(entry, 'mohallaLabel')).trim().replace(/\s+/g, ' ');
    const rawMohalla = safeGet(entry, 'mohalla') ?? safeGet(entry, 'area') ?? safeGet(entry, 'mohallaName');
    const mohallaKey = (callerKey && !isPlaceholder(callerKey) ? ageingMohallaKey(callerKey) : '') || ageingMohallaKey(rawMohalla);
    const mohallaLabel = (callerLabel && !isPlaceholder(callerLabel) ? callerLabel : '') || ageingMohallaLabel(rawMohalla);
    const rawBillMonth = foldDigits(str(safeGet(entry, 'billMonth') ?? safeGet(entry, 'month'))).trim();
    const billMonth = canonicalMonth(rawBillMonth) || rawBillMonth;
    const bucketKey = ageingBucketForBill(billMonth, asOf);
    if (bucketKey === null) {
      unaged.push({ customerId, customerName, mohallaKey, mohallaLabel, billMonth, amount });
      addToMohalla(mohallaKey, mohallaLabel, null, amount);
      if (customerId) customerIds.add(idKey(customerId));
      continue;
    }
    const bucket = buckets[bucketKey];
    bucket.amount += amount;
    bucket.billCount += 1;
    const customerMapKey = customerId ? `id:${idKey(customerId)}` : `name:${customerName}`;
    let customer = bucketCustomerMaps[bucketKey].get(customerMapKey);
    if (!customer) {
      customer = {
        customerId,
        customerName,
        mohallaKey,
        mohallaLabel,
        amount: 0,
        billCount: 0,
        billMonths: [],
      };
      bucketCustomerMaps[bucketKey].set(customerMapKey, customer);
      bucket.customers.push(customer);
    }
    customer.amount += amount;
    customer.billCount += 1;
    if (billMonth && !customer.billMonths.includes(billMonth)) customer.billMonths.push(billMonth);
    addToMohalla(mohallaKey, mohallaLabel, bucketKey, amount);
    if (customerId) customerIds.add(idKey(customerId));
  }

  let bucketTotal = 0;
  let billCount = 0;
  for (const bucket of Object.values(buckets)) {
    bucket.customers.sort(compareCustomers);
    for (const customer of bucket.customers) customer.billMonths.sort();
    bucket.customerCount = bucket.customers.length;
    bucketTotal += bucket.amount;
    billCount += bucket.billCount;
  }
  const unagedAmount = unaged.reduce((sum, item) => sum + item.amount, 0);
  const mohallaTotals = [...mohallaMap.values()].sort((a, b) => compareMohallas(a, b, compareAreas));
  const mohallaSum = mohallaTotals.reduce((sum, row) => sum + row.total, 0);
  return {
    valid: true,
    asOfMonth: asOf,
    buckets,
    mohallaTotals,
    bucketTotal,
    unaged: unaged.sort(compareEntries),
    unagedAmount,
    totalOutstanding: bucketTotal + unagedAmount,
    billCount: billCount + unaged.length,
    customerCount: customerIds.size,
    skippedNonOutstanding,
    // Independent cross-check: mohalla totals are accumulated on a
    // separate path from the buckets, so their sum must agree with
    // the headline total. (bucketTotal + unagedAmount is the
    // definition of totalOutstanding; the mohalla sum is the check.)
    sumsMatch: mohallaSum === bucketTotal + unagedAmount,
  };
}

/** Headline figures for a view, in bucket order. */
export function ageingSummary(view) {
  if (!view || typeof view !== 'object' || !safeGet(view, 'valid') || !safeGet(view, 'buckets')) return null;
  const buckets = safeGet(view, 'buckets');
  if (AGEING_BUCKETS.some((bucket) => !safeGet(buckets, bucket.key) || typeof safeGet(buckets, bucket.key) !== 'object')) return null;
  return {
    asOfMonth: canonicalMonth(safeGet(view, 'asOfMonth')),
    totalOutstanding: Math.max(0, num(safeGet(view, 'totalOutstanding'))),
    billCount: countOf(safeGet(view, 'billCount')),
    customerCount: countOf(safeGet(view, 'customerCount')),
    buckets: AGEING_BUCKETS.map((bucket) => {
      const b = safeGet(buckets, bucket.key);
      return {
        key: bucket.key,
        label: bucket.label,
        amount: Math.max(0, num(safeGet(b, 'amount'))),
        billCount: countOf(safeGet(b, 'billCount')),
        customerCount: countOf(safeGet(b, 'customerCount')),
      };
    }),
  };
}

// A tampered/restored view renders as empty figures, never throws.
function safeAgeingView(view) {
  if (!view || typeof view !== 'object' || !safeGet(view, 'valid')) return null;
  const rawBuckets = safeGet(view, 'buckets');
  const buckets = {};
  for (const bucket of AGEING_BUCKETS) {
    const b = rawBuckets && typeof rawBuckets === 'object' ? safeGet(rawBuckets, bucket.key) : null;
    const ok = b && typeof b === 'object';
    buckets[bucket.key] = {
      amount: ok ? Math.max(0, num(safeGet(b, 'amount'))) : 0,
      billCount: ok ? countOf(safeGet(b, 'billCount')) : 0,
      customerCount: ok ? countOf(safeGet(b, 'customerCount')) : 0,
      customers: ok && Array.isArray(safeGet(b, 'customers'))
        ? safeGet(b, 'customers').filter((c) => c && typeof c === 'object').map((c) => ({
          customerName: cleanName(safeGet(c, 'customerName')),
          mohallaLabel: cleanName(safeGet(c, 'mohallaLabel')),
          amount: Math.max(0, num(safeGet(c, 'amount'))),
          billCount: countOf(safeGet(c, 'billCount')),
          billMonths: Array.isArray(safeGet(c, 'billMonths')) ? safeGet(c, 'billMonths').map((m) => str(m).trim()).filter(Boolean) : [],
        })) : [],
    };
  }
  const rawTotals = safeGet(view, 'mohallaTotals');
  const mohallaTotals = Array.isArray(rawTotals)
    ? rawTotals.filter((r) => r && typeof r === 'object').map((r) => {
      const by = safeGet(r, 'byBucket');
      const byOk = by && typeof by === 'object';
      return {
        label: cleanName(safeGet(r, 'label')),
        total: Math.max(0, num(safeGet(r, 'total'))),
        billCount: countOf(safeGet(r, 'billCount')),
        byBucket: {
          current: byOk ? Math.max(0, num(safeGet(by, 'current'))) : 0,
          one: byOk ? Math.max(0, num(safeGet(by, 'one'))) : 0,
          two: byOk ? Math.max(0, num(safeGet(by, 'two'))) : 0,
          threePlus: byOk ? Math.max(0, num(safeGet(by, 'threePlus'))) : 0,
        },
      };
    }) : [];
  const rawUnaged = safeGet(view, 'unaged');
  const unaged = Array.isArray(rawUnaged)
    ? rawUnaged.filter((i) => i && typeof i === 'object').map((i) => ({
      customerName: cleanName(safeGet(i, 'customerName')),
      mohallaLabel: cleanName(safeGet(i, 'mohallaLabel')),
      amount: Math.max(0, num(safeGet(i, 'amount'))),
      billMonth: foldDigits(str(safeGet(i, 'billMonth'))).trim(),
    })) : [];
  return {
    asOfMonth: canonicalMonth(safeGet(view, 'asOfMonth')),
    buckets, mohallaTotals, unaged,
    totalOutstanding: Math.max(0, num(safeGet(view, 'totalOutstanding'))),
    billCount: countOf(safeGet(view, 'billCount')),
    customerCount: countOf(safeGet(view, 'customerCount')),
  };
}

/** Printable HTML for a view: bucket table, mohalla table, customer lists. */
export function ageingHtml(rawView, lang = null) {
  const view = safeAgeingView(rawView);
  if (!view) return '';
  const bucketRows = AGEING_BUCKETS.map((bucket) => {
    const b = view.buckets[bucket.key];
    return `<tr><td>${escapeHtml(ageingBucketLabel(bucket.key, lang))}</td><td>${escapeHtml(ageingBucketDescription(bucket.key, lang))}</td><td>${formatAmount(b.amount)}</td><td>${b.billCount}</td><td>${b.customerCount}</td></tr>`;
  }).join('');
  const mohallaRows = view.mohallaTotals.map((row) => `<tr><td>${escapeHtml(row.label)}</td><td>${formatAmount(row.total)}</td><td>${row.billCount}</td><td>${formatAmount(row.byBucket.current)}</td><td>${formatAmount(row.byBucket.one)}</td><td>${formatAmount(row.byBucket.two)}</td><td>${formatAmount(row.byBucket.threePlus)}</td></tr>`).join('')
    || `<tr><td colspan="7">${escapeHtml(t('ageing_empty_no_bills', lang))}</td></tr>`;
  const customerSections = AGEING_BUCKETS.map((bucket) => {
    const b = view.buckets[bucket.key];
    if (b.customers.length === 0) return '';
    const rows = b.customers.map((c) => `<tr><td>${escapeHtml(c.customerName || '—')}</td><td>${escapeHtml(c.mohallaLabel)}</td><td>${formatAmount(c.amount)}</td><td>${c.billCount}</td><td>${escapeHtml(c.billMonths.join(', '))}</td></tr>`).join('');
    return `<h4>${escapeHtml(t('ageing_heading_customers', lang, { label: ageingBucketLabel(bucket.key, lang) }))}</h4><table><thead><tr><th>${escapeHtml(t('ageing_col_customer', lang))}</th><th>${escapeHtml(t('ageing_col_mohalla', lang))}</th><th>${escapeHtml(t('ageing_col_amount', lang))}</th><th>${escapeHtml(t('ageing_col_bills', lang))}</th><th>${escapeHtml(t('ageing_col_bill_months', lang))}</th></tr></thead><tbody>${rows}</tbody></table>`;
  }).join('');
  const unagedSection = view.unaged.length === 0 ? ''
    : `<h4>${escapeHtml(t('ageing_heading_unaged', lang))}</h4><table><thead><tr><th>${escapeHtml(t('ageing_col_customer', lang))}</th><th>${escapeHtml(t('ageing_col_mohalla', lang))}</th><th>${escapeHtml(t('ageing_col_amount', lang))}</th><th>${escapeHtml(t('ageing_col_bill_month_as_recorded', lang))}</th></tr></thead><tbody>${view.unaged.map((item) => `<tr><td>${escapeHtml(item.customerName || '—')}</td><td>${escapeHtml(item.mohallaLabel)}</td><td>${formatAmount(item.amount)}</td><td>${escapeHtml(item.billMonth || '—')}</td></tr>`).join('')}</tbody></table>`;
  return `<p>${escapeHtml(t('ageing_intro', lang, { asOf: view.asOfMonth }))}</p>`
    + `<table><thead><tr><th>${escapeHtml(t('ageing_col_age_bucket', lang))}</th><th>${escapeHtml(t('ageing_col_meaning', lang))}</th><th>${escapeHtml(t('ageing_col_amount', lang))}</th><th>${escapeHtml(t('ageing_col_bills', lang))}</th><th>${escapeHtml(t('ageing_col_customers', lang))}</th></tr></thead><tbody>${bucketRows}</tbody>`
    + `<tfoot><tr><td colspan="2">${escapeHtml(t('ageing_total_outstanding', lang))}</td><td>${formatAmount(view.totalOutstanding)}</td><td>${view.billCount}</td><td>${view.customerCount}</td></tr></tfoot></table>`
    // Owner 5-part fix: the seven-column mohalla totals table scrolls
    // inside its own card on a phone instead of clipping the
    // right-side columns. (The narrow bucket and per-customer tables
    // fit and keep no wrapper.)
    + `<h4>${escapeHtml(t('ageing_heading_mohalla_totals', lang))}</h4><div class="table-scroll"><table><thead><tr><th>${escapeHtml(t('ageing_col_mohalla', lang))}</th><th>${escapeHtml(t('ageing_col_total', lang))}</th><th>${escapeHtml(t('ageing_col_bills', lang))}</th><th>${escapeHtml(ageingBucketLabel('current', lang))}</th><th>${escapeHtml(ageingBucketLabel('one', lang))}</th><th>${escapeHtml(ageingBucketLabel('two', lang))}</th><th>${escapeHtml(ageingBucketLabel('threePlus', lang))}</th></tr></thead><tbody>${mohallaRows}</tbody></table></div>`
    + customerSections + unagedSection;
}

/** CSV export: one row per bill entry, then mohalla totals.
 * Sharafat 15 (parent decision 2026-11-13): unaged rows are no longer
 * dropped — they print under the 'Unaged' bucket label, in a block
 * after the aged rows, so the row section sums to the mohalla-totals
 * section (buildReceivablesAgeing already counts unaged amounts in
 * those totals). A blank bill month prints '—', mirroring ageingHtml. */
export function ageingCsv(rawView, agedEntries, lang = null) {
  const view = safeAgeingView(rawView);
  if (!view) return '';
  const lines = [[t('ageing_csv_bucket', lang), t('ageing_csv_customer', lang), t('ageing_csv_mohalla', lang), t('ageing_csv_bill_month', lang), t('ageing_csv_amount', lang)].join(',')];
  const unagedLines = [];
  for (const entry of Array.isArray(agedEntries) ? agedEntries : []) {
    if (!entry || typeof entry !== 'object') continue;
    // Rows the view skipped as non-outstanding must not reappear in
    // the CSV, or its row section stops reconciling with totals.
    const entryAmount = safeGet(entry, 'amount') ?? safeGet(entry, 'balanceDueCents') ?? safeGet(entry, 'balanceCents');
    if (!(num(entryAmount) > 0)) continue;
    const rawMonth = foldDigits(str(safeGet(entry, 'billMonth') ?? safeGet(entry, 'month'))).trim();
    const entryMonth = canonicalMonth(rawMonth) || rawMonth;
    const bucketKey = ageingBucketForBill(entryMonth, view.asOfMonth);
    const line = [
      csvCell(bucketKey === null ? t('ageing_unaged', lang) : ageingBucketLabel(bucketKey, lang)),
      csvCell(cleanName(safeGet(entry, 'customerName') ?? safeGet(entry, 'name')) || '—'),
      csvCell(cleanName(safeGet(entry, 'mohallaLabel')) || ageingMohallaLabel(safeGet(entry, 'mohalla') ?? safeGet(entry, 'area'), lang)),
      csvCell(entryMonth || '—'),
      csvCell(formatCsvAmount(entryAmount)),
    ].join(',');
    if (bucketKey === null) unagedLines.push(line);
    else lines.push(line);
  }
  lines.push(...unagedLines);
  lines.push('');
  lines.push([t('ageing_csv_mohalla', lang), t('ageing_csv_total', lang), t('ageing_csv_bills', lang), ageingCsvBucketLabel('current', lang), ageingCsvBucketLabel('one', lang), ageingCsvBucketLabel('two', lang), ageingCsvBucketLabel('threePlus', lang)].join(','));
  for (const row of view.mohallaTotals) {
    lines.push([
      csvCell(row.label),
      csvCell(formatCsvAmount(row.total)),
      csvCell(row.billCount),
      csvCell(formatCsvAmount(row.byBucket.current)),
      csvCell(formatCsvAmount(row.byBucket.one)),
      csvCell(formatCsvAmount(row.byBucket.two)),
      csvCell(formatCsvAmount(row.byBucket.threePlus)),
    ].join(','));
  }
  return lines.join('\n');
}

export function ageingFilename(view) {
  const month = view ? (canonicalMonth(view.asOfMonth) || 'unknown') : 'unknown';
  return `receivables-ageing-${month}.csv`;
}
