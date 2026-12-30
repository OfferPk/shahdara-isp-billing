import { canonicalMohalla, DEFAULT_MOHALLAS } from './phase3.js';
import { recoveryMohallaRank } from './owner-insights.js';
import { fuzzyCustomerNameMatches } from './fuzzy-alias-search.js';
import { identitySearchMatches } from './core.js';
import { customerMatchesAreaFilter } from './area-operations.js';
import { transliterateRomanToUrdu } from './urdu-names.js';

/**
 * Owner feature (2026-10-29): field-scoped search for the Customers list and
 * the Mohalla dashboard headcounts.
 *
 * The customers list search box gains a field selector — Name / Mobile /
 * User ID / Area / Identity — and the typed query is matched against ONLY
 * the chosen field. All area matching and counting goes through
 * canonicalMohalla (phase3.js, PR #428) so spelling variants such as
 * "Bani" and "BANII" resolve to the same mohalla everywhere.
 *
 * Plan L: the Identity field reuses core.js identitySearchMatches
 * (SISP-74) unchanged — PPPoE username, static IP, MAC address and
 * router serial, including the separator-insensitive MAC path. No
 * search logic is changed in this plan; the field only exposes the
 * existing global-search identity logic as a field-scoped choice.
 */

export const CUSTOMER_SEARCH_FIELDS = Object.freeze([
  { id: 'name', label: 'Name' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'userid', label: 'User ID' },
  { id: 'area', label: 'Area' },
  { id: 'identity', label: 'Identity' },
]);

/** Unknown or blank field ids fall back to the historical default: name. */
const INVISIBLE_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufe00-\ufe0f\u0640\u00ad\u061c]/g;
const stripInvisible = (value) => String(value ?? '').replace(INVISIBLE_RE, '');
// Placeholder text is not a real id / mohalla: a stored 'undefined'
// or 'n/a' names nobody and no place.
const PLACEHOLDER_TEXT = new Set(['', 'undefined', 'null', 'n/a', 'na', 'none', 'unknown', '-', '--', '{id}', '__proto__', 'tbd', 'nil', 'notset', 'not set', 'notrecorded', 'not recorded', 'نامعلوم']);
const placeholderBase = (value) => PLACEHOLDER_TEXT.has(
  stripInvisible(value).normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ')
    .replace(/\s*\/\s*/g, '/').replace(/[.!]+$/, ''));
// A compound of placeholders ('N/A - unknown', 'unknown / tbd') is
// still no name, no id and no place; a real compound ('Ahmad - Raza')
// is kept whole.
const isPlaceholderText = (value) => {
  if (placeholderBase(value)) return true;
  const text = stripInvisible(value).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/n\/a/g, 'na');
  const parts = text.split(/\s*[-\u2013\u2014]\s*|\s*\/\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => placeholderBase(part));
};
// A damaged record whose field getter throws must not crash the
// whole search: that field reads as missing, the rest still match.
const safeGet = (record, key) => { try { return record?.[key]; } catch { return undefined; } };
// Only a stored string / finite number is a real field value: a
// boolean or array ('true', ['0341...']) must never forge a match.
const scalarText = (value) => (typeof value === 'string' ? value
  : (typeof value === 'number' && Number.isFinite(value) ? String(value) : ''));
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

export function normalizeCustomerSearchField(field) {
  const id = stripInvisible(field).normalize('NFKC').trim().toLowerCase()
    .replace(/[\s_-]+/g, '');
  const canonical = {
    userid: 'userid', user: 'userid', customerid: 'userid',
    connectionid: 'userid', recordid: 'userid',
    phone: 'mobile', phonenumber: 'mobile', mobilephone: 'mobile',
    whatsapp: 'mobile', cellphone: 'mobile', contact: 'mobile',
    mohalla: 'area', location: 'area', fullname: 'name',
    // Urdu field names typed on the counter keyboard mean the
    // same field; matching folds a copy only.
    'نام': 'name', 'موبائل': 'mobile', 'موبائلنمبر': 'mobile',
    'علاقہ': 'area', 'محلہ': 'area', 'شناخت': 'userid', 'کسٹمرآئیڈی': 'userid',
  }[id] ?? id;
  return CUSTOMER_SEARCH_FIELDS.some((entry) => entry.id === canonical) ? canonical : 'name';
}

/** Digits only — spaces, dashes, parentheses and "+" are all stripped so a
 *  stored "0341-527 7081" and a typed "0341 5277" compare cleanly. */
const asciiDigits = (value) => String(value ?? '').normalize('NFKC')
  .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF));

export function normalizePhoneDigits(value) {
  return asciiDigits(value).replace(/\D/g, '');
}

// A Pakistan mobile typed in international form (+92 / 0092 / 92) and
// the same number stored in local form (03...) are one number; map
// both sides to the local form before the partial compare.
const localPhoneForm = (digits) => {
  if (digits.startsWith('0092') && digits.length > 4) return `0${digits.slice(4)}`;
  if (digits.startsWith('92') && digits.length >= 5 && digits[2] === '3') return `0${digits.slice(2)}`;
  // A number stored without the trunk 0 (3415...) is the same mobile
  // as its 03415... local form.
  if (digits.length === 10 && digits.startsWith('3')) return `0${digits}`;
  return digits;
};
export const phoneDigitsMatch = (stored, query) => {
  const storedDigits = normalizePhoneDigits(scalarText(stored));
  if (!storedDigits) return false;
  return storedDigits.includes(query)
    || localPhoneForm(storedDigits).includes(localPhoneForm(query));
};

const normalizedText = (value) => asciiDigits(stripInvisible(value))
  // Urdu/Arabic spelling variants typed on different keyboards are
  // one name: Arabic yeh/kaf, teh marbuta, tatweel and harakat fold
  // to the Urdu forms before comparing.
  // Batch24 Customers: the shared fold now matches the same-name
  // badge fold (name-disambiguator.js) — alef variants (آ أ إ),
  // alef maksura (ى) and Arabic heh (ه) fold too, so "اصف الله"
  // finds "آصف اللہ" on Customers, Quick Collect and Due alike.
  // One definition: every screen reading this helper folds the
  // same way; the stored name is never rewritten.
  .replace(/[\u064a\u0649]/g, '\u06cc').replace(/\u0643/g, '\u06a9')
  .replace(/[\u0622\u0623\u0625]/g, '\u0627')
  .replace(/\u0629/g, '\u06c1').replace(/\u0647/g, '\u06c1')
  .replace(/[\u0640\u064b-\u0652\u0670]/g, '')
  .trim().toLocaleLowerCase();

// Multiword name match that tolerates word order and repeated
// spaces: every typed word must appear inside some stored word.
const nameWordsMatch = (value, needle) => {
  if (!scalarText(value) || isPlaceholderText(value)) return false;
  const stored = normalizedText(scalarText(value)).replace(/\s+/g, ' ');
  const query = needle.replace(/\s+/g, ' ');
  if (!stored || !query) return false;
  if (stored.includes(query)) return true;
  const storedWords = stored.split(' ');
  return query.split(' ').every((word) => storedWords.some((storedWord) => storedWord.includes(word)));
};

/**
 * Batch4: shared free-text match for Quick Collect / Due List —
 * the Customers name-search rules (Urdu variant folding, every
 * typed word inside some stored word, word order free) over any
 * field list, so "ali bani" and an Urdu-script name find the same
 * customer on every screen. Empty query matches (callers gate).
 */
export function searchFieldsMatchQuery(fields, query) {
  const needle = normalizedText(query).replace(/\s+/g, ' ');
  if (!needle) return true;
  const rawFields = Array.isArray(fields) ? fields : [];
  // Batch6: transliteration parity (Field Mode already had it) — an
  // Urdu-script query also matches the Roman name transliterated to
  // Urdu, and a Roman query also matches a stored Urdu name through
  // its transliteration, so nameUrdu need not be hand-filled.
  const extraFields = /[\u0600-\u06FF]/.test(needle)
    ? rawFields.map((value) => { try { return transliterateRomanToUrdu(scalarText(value)); } catch { return ''; } })
    : [];
  const storedFields = [...rawFields, ...extraFields]
    .map((value) => normalizedText(scalarText(value)).replace(/\s+/g, ' '))
    .filter(Boolean);
  const matchesNeedle = (text) => storedFields.some((stored) => stored.includes(text))
    || text.split(' ').every((word) => storedFields.flatMap((stored) => stored.split(' '))
      .some((storedWord) => storedWord.includes(word)));
  if (matchesNeedle(needle)) return true;
  if (/[A-Za-z]/.test(needle)) {
    let urduNeedle = '';
    try { urduNeedle = normalizedText(transliterateRomanToUrdu(needle)).replace(/\s+/g, ' '); } catch { urduNeedle = ''; }
    if (urduNeedle && urduNeedle !== needle) return matchesNeedle(urduNeedle);
  }
  return false;
}

/**
 * Batch24 Due: the shared canonical customer-number parser — one
 * definition for the Customers User ID field and the Due List
 * exact-ID match/lift, applied to BOTH the typed query and the
 * stored customerNumber, so a receipt shape and a stored shape
 * name the same customer: '#102', '#102.', '# 102', 'ID 102',
 * 'ID:102', 'No.102', '102.0', leading zeros, Urdu/Arabic digits
 * and fullwidth digits/labels all canonicalise to '102'.
 * Anything else ('#102a', '102.5', a name, a phone fragment) is
 * null, never a guessed number; zero is no customer number.
 * Digit strings compare as strings, never as Number, so a long
 * customer number past 2^53 cannot match its neighbour.
 */
export function parseCanonicalCustomerNumber(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) {
    return null;
  }
  let text = asciiDigits(stripInvisible(scalarText(value))).trim();
  if (!text) return null;
  // 'ID: 102' / 'No. 102' quoted off a bill is customer 102.
  text = text.replace(/^(?:customer\s*(?:id|number)|connection\s*id|id|no\.?|number)\s*[:#]?\s*/i, '');
  text = text.replace(/^#+\s*/, '').trim();
  const match = /^(\d+)(?:\.0*)?$/.exec(text);
  if (!match) return null;
  const canonical = match[1].replace(/^0+(?=\d)/, '');
  return canonical === '0' ? null : canonical;
}

/**
 * Does one customer match the query under the chosen field only?
 * An empty query matches everyone (the unfiltered list).
 */
export function customerMatchesSearchField(customer, field, query) {
  const rawQuery = stripInvisible(query).normalize('NFKC').trim();
  if (!rawQuery) return true;
  if (!isRecord(customer)) return false;
  switch (normalizeCustomerSearchField(field)) {
    case 'mobile': {
      const digits = normalizePhoneDigits(rawQuery);
      if (!digits) return false;
      // SISP-143: the landlord/guarantor phone matches here too, under
      // the same digit-normalized partial rule as the customer's own.
      return ['phone', 'customerPhone', 'whatsappPhone', 'alternatePhone', 'landlordPhone']
        .some((key) => phoneDigitsMatch(safeGet(customer, key), digits));
    }
    case 'userid': {
      // "#102", "102" and "102" all mean customer number 102 — an exact
      // numeric match, so #3 never drags in #13 or #30. Anything else is
      // matched against the record id (e.g. the full displayed id).
      // Batch24 Due: the shared canonical parser above, on the typed
      // query AND the stored number alike ('#102.' off a receipt, a
      // stored '102.0' / '#0102' / fullwidth number — one customer).
      const canonicalQuery = parseCanonicalCustomerNumber(rawQuery);
      if (canonicalQuery !== null) {
        return parseCanonicalCustomerNumber(safeGet(customer, 'customerNumber')) === canonicalQuery;
      }
      // Zero is no customer number; 036 stays customer 36.
      if (/^(?:(?:customer\s*(?:id|number)|connection\s*id|id|no\.?|number)\s*[:#]?\s*)?#*\s*0+(?:\.0*)?$/i
        .test(asciiDigits(stripInvisible(rawQuery)).trim())) return false;
      const numericText = (text) => text.replace(/^#+\s*/, '').trim()
        .replace(/\.0+$/, '').replace(/\.$/, '');
      const unlabelled = rawQuery.replace(/^(?:customer\s*(?:id|number)|connection\s*id|id|no\.?|number)\s*[:#]?\s*/i, '');
      const noHash = numericText(asciiDigits(stripInvisible(unlabelled)));
      const needle = normalizedText(rawQuery);
      if (isPlaceholderText(needle)) return false;
      const storedId = safeGet(customer, 'id');
      const storedNumber = safeGet(customer, 'customerNumber');
      return (!!scalarText(storedId) && !isPlaceholderText(storedId)
          && normalizedText(scalarText(storedId)).includes(needle))
        || (!!scalarText(storedNumber)
          && normalizedText(scalarText(storedNumber)) === normalizedText(noHash));
    }
    case 'area': {
      // Plan T: the Area search rule now lives in area-operations.js,
      // shared with the Customers dropdown and Top Defaulters — the
      // semantics here are unchanged (canonical match, plus the partial
      // label/stored fallback for typed queries).
      try { return customerMatchesAreaFilter(customer, rawQuery); } catch { return false; }
    }
    case 'identity': {
      // Plan L: the existing SISP-74 identity logic, reused verbatim —
      // PPPoE username, static IP, MAC address, router serial, with
      // separator-insensitive MAC matching ("aabbcc" finds a MAC stored
      // as "AA:BB:CC:DD:EE:FF"). Nothing else on the record matches
      // here, and archived customers are not excluded by this helper:
      // callers filter archived/active exactly as they do for the
      // other fields.
      try { return identitySearchMatches(customer, rawQuery); } catch { return false; }
    }
    case 'name':
    default: {
      const needle = normalizedText(rawQuery);
      if (isPlaceholderText(needle)) return false;
      // SISP-143: a Name search also matches the landlord/guarantor
      // name recorded on the tenant's record.
      if (['name', 'nameUrdu', 'landlordOrGuarantorName']
        .some((key) => nameWordsMatch(safeGet(customer, key), needle))) return true;
      // Batch24 Customers: the shared Urdu-fold matcher Quick
      // Collect / Due already use (searchFieldsMatchQuery) also
      // answers here, so transliteration parity holds on the
      // Customers list too — an Urdu query finds a Roman-only
      // record ("فاطمہ" finds "Fatima") and a Roman query finds
      // an Urdu-only record, exactly as on QC/Due. Placeholder
      // stored names are withheld from the shared matcher, so
      // this branch adds no placeholder match of its own. This only
      // widens the name branch; Mobile/User ID/Area/Identity
      // are untouched.
      const sharedFields = ['name', 'nameUrdu', 'landlordOrGuarantorName']
        .map((key) => safeGet(customer, key))
        .filter((value) => scalarText(value) && !isPlaceholderText(value));
      try {
        if (sharedFields.length && searchFieldsMatchQuery(sharedFields, rawQuery)) return true;
      } catch { /* fall through to the fuzzy matcher */ }
      // SISP-165: the father's/reference name and the search aliases are
      // part of Name search, and Roman-Urdu spelling variants match
      // phonetically ("Fesal" finds "Faisal", "M. Aslam" finds
      // "Muhammad Aslam"). Urdu-script queries keep the plain contains
      // path inside the matcher. Mobile / User ID / Area are untouched.
      try { return fuzzyCustomerNameMatches(customer, rawQuery); } catch { return false; }
    }
  }
}

/** Field-scoped filter over a customer list; blank query = list unchanged. */
const canonicalCustomerId = (customer) => {
  const raw = safeGet(customer, 'id');
  if ((typeof raw !== 'string' && !(typeof raw === 'number' && Number.isFinite(raw)))
    || isPlaceholderText(raw)) return '';
  const text = stripInvisible(raw).normalize('NFKC').trim().toLocaleLowerCase()
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) & 0xF))
    .replace(/^#+\s*/, '');
  // '#0102', '0102' and 102 are one customer, never three rows.
  // Zero is no usable id, so zero-id records are never merged.
  if (/^0+$/.test(text)) return '';
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, '') : text;
};
// One row per customer id: a duplicated record in the list must not
// show the same customer twice. Records with no usable id are kept.
const dedupeCustomers = (list) => {
  const seen = new Set();
  return list.filter((customer) => {
    const id = canonicalCustomerId(customer);
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export function filterCustomersBySearchField(customers, field, query) {
  const list = Array.isArray(customers) ? customers : [];
  if (!stripInvisible(query).trim()) {
    return dedupeCustomers(list.filter(isRecord));
  }
  return dedupeCustomers(
    list.filter((customer) => customerMatchesSearchField(customer, field, query)));
}

const CANONICAL_ORDER = new Map(DEFAULT_MOHALLAS.map((name, index) => [canonicalMohalla(name)?.key, index]));

/**
 * Mohalla dashboard headcounts: one entry per mohalla that actually has
 * users. Non-archived customers are grouped by canonicalMohalla(mohalla ||
 * area), so variant spellings merge into a single count. A mohalla with
 * zero users produces NO entry (and therefore no card). Customers with no
 * mohalla/area set are counted nowhere — they belong to no mohalla.
 * Non-canonical areas (e.g. HAVELI) still earn their own card under their
 * stored name, because the owner's rule is "cards only where users are".
 * Order: the numbered mohallas 1–12 first, in order (Mohalla Numbering),
 * then any extra area by count (desc) and name. A mohalla not in the
 * numbered list (KISHTII, PULL SIDE, CHUDRIYAA, "end side farm house")
 * sorts after #12; HAVELI is #12 ("HAWELI OR END POINT").
 *
 * @returns {Array<{key: string, label: string, stored: string, count: number, canonical: boolean}>}
 */
const flagText = (value) => (typeof value === 'string'
  ? stripInvisible(value).normalize('NFKC').trim().toLowerCase()
    .replace(/[\s_-]+/g, ' ').replace(/[.!]+$/, '') : '');
const truthyFlag = (value) => value === true || value === 1
  || ['true', '1', 'yes', 'archived', 'deleted', 'on', 'ہاں'].includes(flagText(value));
const isArchivedRecord = (customer) => ['archived', 'deleted', 'isDeleted', 'optedOut', 'optOut']
    .some((key) => truthyFlag(safeGet(customer, key)))
  || ['deleted', 'cancelled', 'canceled', 'archived']
    .includes(stripInvisible(safeGet(customer, 'status')).normalize('NFKC')
      .trim().toLowerCase().replace(/[\s.!]+$/, ''));
// The mohalla field first, legacy area as fallback — a whitespace-only
// mohalla is blank, so the area still places the customer.
const customerMohallaValue = (customer) => {
  const rawMohalla = safeGet(customer, 'mohalla');
  const mohalla = typeof rawMohalla === 'string' ? rawMohalla.trim() : '';
  if (mohalla && !isPlaceholderText(mohalla)) return mohalla;
  const rawArea = safeGet(customer, 'area');
  const area = typeof rawArea === 'string' ? rawArea.trim() : '';
  return isPlaceholderText(area) ? '' : area;
};

export function buildMohallaUserCounts(customers) {
  const list = Array.isArray(customers) ? customers : [];
  const groups = new Map();
  for (const customer of dedupeCustomers(list.filter(isRecord))) {
    if (isArchivedRecord(customer)) continue;
    const canon = canonicalMohalla(customerMohallaValue(customer));
    if (!canon) continue;
    const existing = groups.get(canon.key);
    if (existing) existing.count += 1;
    else groups.set(canon.key, { key: canon.key, label: canon.label, stored: canon.stored, count: 1, canonical: CANONICAL_ORDER.has(canon.key) });
  }
  // Mohalla Numbering: the numbered 1–12 first, in order; a mohalla not
  // in the list sorts after #12, by count (desc) then name.
  return [...groups.values()].sort((a, b) => {
    const aOrder = recoveryMohallaRank(a.key)?.number ?? Number.POSITIVE_INFINITY;
    const bOrder = recoveryMohallaRank(b.key)?.number ?? Number.POSITIVE_INFINITY;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return b.count - a.count || a.label.localeCompare(b.label) || a.key.localeCompare(b.key);
  });
}

/**
 * SISP-175: the money/mix figures behind each Mohalla dashboard card —
 * the same rows, in the same order, with the same visibility rule as
 * buildMohallaUserCounts (a row exists only where users are; archived
 * excluded), extended per mohalla with:
 *
 * - unpaidPKR: LIVE total outstanding — the sum, over every bill of
 *   every non-archived, non-free customer in the mohalla, of the
 *   allocation engine's balanceDueCents (allocations.forMonth), the
 *   exact per-bill field getPendingCollectionCustomers (Quick Collect /
 *   Field Mode) sums into its totalDues. A null balance (unpriced bill)
 *   contributes 0, exactly as there. Nothing is stored; the figure is
 *   re-derived from the passed-in allocations on every render.
 * - freeCount: customers with isFreeConnection === true. FREE
 *   connections are skipped for dues entirely (owner rule 2026-10-29:
 *   a free connection never owes — bill generation never bills them,
 *   and Top Defaulters skip them explicitly; mirrored here). They DO
 *   still count in `count`, exactly as buildMohallaUserCounts counts
 *   them today — card visibility is unchanged.
 * - paidPct: of the mohalla's BILLED customers for `currentMonth`
 *   (non-archived, non-free, holding a PRICED bill for that month —
 *   the engine summary has a non-null billAmountCents), the percentage
 *   whose balance for that month is fully settled (balanceDueCents
 *   === 0, by cash and/or credit). FREE customers are neither paid nor
 *   unpaid, so they enter neither side. A customer can be "paid" for
 *   the cycle while still owing older arrears — that money shows in
 *   unpaidPKR, not here. null when nobody in the mohalla is billed
 *   for the month (nothing honest to show but a dash).
 *
 * @param {Array} customers
 * @param {{forMonth?: Function}} allocations - calculatePaymentAllocations(state)
 * @param {string} currentMonth - 'YYYY-MM'
 * @returns {Array<{key, label, stored, count, canonical, unpaidPKR: number, freeCount: number, billedCount: number, paidCount: number, paidPct: number|null}>}
 */
export function buildMohallaCardStats(customers, allocations, currentMonth) {
  const rows = buildMohallaUserCounts(customers);
  const buckets = new Map(rows.map((row) => [row.key, { unpaidCents: 0, freeCount: 0, billedCount: 0, paidCount: 0 }]));
  // One bill month however typed: '2026/11', '2026-1', Urdu digits
  // and stray spaces fold to 'YYYY-MM'; an invalid month is no bill.
  const canonicalMonth = (value) => {
    const text = asciiDigits(stripInvisible(value)).trim();
    // Dot months and month names ('2026.11', 'Nov 2026') are the
    // same bill month; an unknown month name is no bill.
    const names = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const named = /^([a-z]{3,})\.?[\s-]+(\d{4})$/i.exec(text)
      || /^(\d{4})[\s-]+([a-z]{3,})\.?$/i.exec(text);
    if (named) {
      const namePart = /^\d/.test(named[1]) ? named[2] : named[1];
      const yearPart = /^\d/.test(named[1]) ? named[1] : named[2];
      const monthNumber = names[namePart.slice(0, 3).toLocaleLowerCase()];
      const namedYear = Number(yearPart);
      if (!monthNumber || namedYear < 1900 || namedYear > 2100) return '';
      return `${yearPart}-${String(monthNumber).padStart(2, '0')}`;
    }
    const match = /^(\d{4})[-/.](\d{1,2})$/.exec(text) || /^(\d{4})(\d{2})$/.exec(text);
    const year = match ? Number(match[1]) : 0;
    if (!match || year < 1900 || year > 2100) return '';
    const monthNumber = Number(match[2]);
    if (monthNumber < 1 || monthNumber > 12) return '';
    return `${match[1]}-${String(monthNumber).padStart(2, '0')}`;
  };
  const month = canonicalMonth(currentMonth);
  const list = Array.isArray(customers) ? customers : [];
  for (const customer of dedupeCustomers(list.filter(isRecord))) {
    if (isArchivedRecord(customer)) continue;
    const canon = canonicalMohalla(customerMohallaValue(customer));
    if (!canon) continue;
    const bucket = buckets.get(canon.key);
    if (!bucket) continue;
    const freeFlag = safeGet(customer, 'isFreeConnection');
    if (truthyFlag(freeFlag) || ['free', 'free connection'].includes(flagText(freeFlag))) {
      bucket.freeCount += 1;
      continue;
    }
    const rawBills = safeGet(customer, 'bills');
    const bills = Array.isArray(rawBills) ? rawBills : [];
    const seenMonths = new Set();
    for (const bill of bills) {
      if (!bill) continue;
      // The same month typed with Urdu digits or stray spaces is
      // one bill, never two.
      const billMonth = canonicalMonth(safeGet(bill, 'month'));
      if (!billMonth || seenMonths.has(billMonth)) continue;
      seenMonths.add(billMonth);
      let summary = null;
      try { summary = allocations?.forMonth?.(safeGet(customer, 'id'), billMonth); } catch { summary = null; }
      // Cents are whole and exact: a fractional or unsafe-integer
      // figure is damaged data, never money on the card.
      const saneCents = (value) => (Number.isSafeInteger(value) ? value : null);
      const balance = saneCents(safeGet(summary, 'balanceDueCents'));
      if (balance !== null && balance > 0) bucket.unpaidCents = Math.min(Number.MAX_SAFE_INTEGER, bucket.unpaidCents + balance);
      if (month && billMonth === month && summary
        && saneCents(safeGet(summary, 'billAmountCents')) !== null) {
        bucket.billedCount += 1;
        // A credit balance (negative) is settled, not unpaid.
        if (balance !== null && balance <= 0) bucket.paidCount += 1;
      }
    }
  }
  return rows.map((row) => {
    const bucket = buckets.get(row.key);
    return {
      ...row,
      unpaidPKR: Math.round(bucket.unpaidCents / 100),
      freeCount: bucket.freeCount,
      billedCount: bucket.billedCount,
      paidCount: bucket.paidCount,
      paidPct: bucket.billedCount > 0 ? Math.round((bucket.paidCount / bucket.billedCount) * 100) : null,
    };
  });
}
