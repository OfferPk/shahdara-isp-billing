/*
 * Plan 457 — relevance ranking for customer search results.
 *
 * A name search used to return every partial match in the order the
 * caller happened to sort it — dues first on the fast sheet, the
 * roster sort on the Customers list — so the exact customer the
 * operator wants could sit below several look-alikes and had to be
 * picked out by eye. This module ranks a matched list by how well
 * each name answers the typed text, best first:
 *
 *   exact name, then a name starting with the typed text, then a
 *   name containing it, then a nickname match (a father / reference
 *   name or a search alias), then anything that matched by another
 *   field (phone, number, area, address, identity), which keeps the
 *   order it arrived in.
 *
 * The ranking is pure and reads only: it takes the matched customers
 * and the query and returns a new array of the same records in
 * ranked order. It never changes any customer, bill, or payment
 * record, adds no new field, and keeps no store. Ties inside the
 * name tiers fall back to name order with the customer number as
 * the tiebreak, the same order the name-prefix lookup uses. A blank
 * query returns the list unchanged — there is nothing to rank.
 *
 * The tiers reuse the existing phonetic matcher for the spelling
 * variants it already knows: a typed "Fesal" still finds a "Faisal",
 * but only as a name match (never as an exact match — a literal
 * "Fesal" on the list always outranks it). The formal name is
 * checked on its own first, so a match that only arrives through
 * the father / reference name or an alias lands in the nickname
 * tier even when the query also brushes the formal name.
 */

import { fuzzyCustomerNameMatches } from './fuzzy-alias-search.js';

/** The relevance tiers, best first. */
export const SEARCH_RESULT_RANK_EXACT = 0;
export const SEARCH_RESULT_RANK_PREFIX = 1;
export const SEARCH_RESULT_RANK_CONTAINS = 2;
export const SEARCH_RESULT_RANK_NICKNAME = 3;
export const SEARCH_RESULT_RANK_OTHER = 4;

// Search folding: Urdu/Arabic digits, Arabic-script letter variants
// (Arabic yeh/kaf/heh typed on another keyboard), tatweel, harakat,
// Latin accents, and invisible/bidi forge characters all fold to the
// plain form, so the same name typed two ways ranks the same.
const foldSearchText = (value) => String(value ?? '')
  .normalize('NFKC')
  .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
  .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
  .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u0640\u064b-\u0652\u0670]/g, '')
  .replace(/\u064a/g, '\u06cc').replace(/\u0649/g, '\u06cc')
  .replace(/\u0643/g, '\u06a9')
  .replace(/[\u0647\u0629]/g, '\u06c1')
  .replace(/[\u0622\u0623\u0625]/g, '\u0627')
  .replace(/\u066b/g, '.').replace(/\u066c/g, '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');

const normalizedText = (value) => foldSearchText(value).trim().toLocaleLowerCase();

// Hyphen/underscore spellings answer the spaced query ('Test-Name' is
// 'test name'), and edge punctuation is typing noise ('Test Name.',
// 'test,') — internal marks (initials, 'n/a') stay.
const collapseSpaces = (value) => normalizedText(value)
  .replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')
  .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** The Plan 427 name-order key: NFKC, trimmed, single-spaced, lowercased. */
const normalizeName = (value) => collapseSpaces(value);

// A placeholder an import leaves behind ('N/A', '-', 'unknown') is
// nobody: it never matches a query, never dedupes two customers into
// one, and a placeholder mergedInto merges into nobody.
const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil', 'notset',
  'notavailable', 'unknown', 'unnamed', 'noname', 'false', 'undefined',
  'nan', 'todo', 'tbd', 'pending', 'xxx', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const placeholderKey = (value) => collapseSpaces(value).replace(/[^\p{L}\p{N}]+/gu, '');
// A compound placeholder ('Unknown Father', 'Mr. Unknown') names
// nobody just like the bare word.
const isPlaceholderText = (value) => typeof value !== 'string'
  || PLACEHOLDER_KEYS.has(placeholderKey(value))
  || collapseSpaces(value).split(/[^\p{L}\p{N}]+/u)
    .some((token) => token && PLACEHOLDER_KEYS.has(token));
const flagOn = (value) => value === true || value === 1
  || (typeof value === 'string'
    && ['true', 'yes', '1', 'on', 'y'].includes(
      collapseSpaces(value).replace(/^[.!]+|[.!]+$/g, '')));
const statusKey = (value) => collapseSpaces(value)
  .replace(/[\s_\/.-]+/g, '-').replace(/^-+|-+$/g, '');
// The same customer id however it was typed: '#007', '007' and '7'
// are one customer; a placeholder id identifies nobody, so it never
// dedupes two different customers into one row.
const canonicalIdKey = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (/^-\d/.test(String(value).trim())) return '';
  const compact = collapseSpaces(value).replace(/^#+/, '').replace(/^\+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  // A zero id identifies nobody, so it never dedupes two customers.
  if (!compact || /^0+$/.test(compact) || isPlaceholderText(String(value))) return '';
  return compact.replace(/^(\p{L}*?)0+(?=\d)/u, '$1');
};

function customerNumberOrZero(customer) {
  try {
    const raw = customer?.customerNumber;
    // Plain decimal only: a hex/bool/array forge is no number at all.
    if (typeof raw === 'string') {
      const text = foldSearchText(raw).replace(/[,\s]/g, '')
        .replace(/^#/, '').replace(/^\+/, '').replace(/\.$/, '');
      const number = /^\d+$/.test(text) ? Number(text) : 0;
      return Number.isSafeInteger(number) && number > 0
        ? number : Number.MAX_SAFE_INTEGER;
    }
    return Number.isSafeInteger(raw) && raw > 0 ? raw : Number.MAX_SAFE_INTEGER;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

// A deleted / opted-out record never ranks (the archived panel still
// ranks on purpose, so archived alone is kept), a non-record entry
// is dropped instead of crashing the list render, and the same
// customer id twice (spacing/case/invisible variants) lists once.
function rankableCustomers(list) {
  const seenIds = new Set();
  return list.filter((customer) => {
    try {
      if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
      const status = statusKey(customer.status);
      if (flagOn(customer.deleted) || flagOn(customer.optOut)
        || flagOn(customer.isDeleted)
        || (typeof customer.deletedAt === 'string' && customer.deletedAt.trim()
          && !isPlaceholderText(customer.deletedAt))
        || ['deleted', 'opt-out', 'optout', 'merged', 'merged-into'].includes(status)) return false;
      const mergedInto = customer.mergedInto;
      if ((typeof mergedInto === 'string' || typeof mergedInto === 'number')
        && !isPlaceholderText(String(mergedInto))) return false;
      const id = canonicalIdKey(customer.id);
      if (id) {
        if (seenIds.has(id)) return false;
        seenIds.add(id);
      }
      return true;
    } catch {
      return false;
    }
  });
}

/** The alias texts as a list, whatever shape the record stores them in. */
function aliasTexts(customer) {
  const aliases = customer?.searchAliases;
  if (Array.isArray(aliases)) return aliases.filter((a) => typeof a === 'string');
  if (typeof aliases === 'string') return aliases.split(',');
  return [];
}

/** The formal name texts, in display order: the name, then the Urdu name. */
function formalNameTexts(customer) {
  return [customer?.name, customer?.nameUrdu]
    .filter((value) => typeof value === 'string' && !isPlaceholderText(value))
    .map((value) => collapseSpaces(value))
    .filter(Boolean);
}

/**
 * How well one customer answers the typed text, best first:
 * exact formal name, formal name starting with the text, formal
 * name containing it (or matching it phonetically — the spelling
 * variants the phonetic matcher already knows), a nickname match
 * through the father / reference name, a search alias, or the
 * landlord / guarantor name, and finally anything that matched by
 * another field, which carries no name relevance at all. A blank
 * query or a missing record has no relevance.
 */
export function customerSearchRank(customer, query) {
  try {
    return customerSearchRankInner(customer, query);
  } catch {
    return SEARCH_RESULT_RANK_OTHER;
  }
}

function customerSearchRankInner(customer, query) {
  const needle = collapseSpaces(query);
  if (!needle || isPlaceholderText(needle)
    || !customer || typeof customer !== 'object' || Array.isArray(customer)) {
    return SEARCH_RESULT_RANK_OTHER;
  }
  const names = formalNameTexts(customer);
  if (names.some((name) => name === needle)) return SEARCH_RESULT_RANK_EXACT;
  if (names.some((name) => name.startsWith(needle))) return SEARCH_RESULT_RANK_PREFIX;
  if (names.some((name) => name.includes(needle))) return SEARCH_RESULT_RANK_CONTAINS;
  // The formal name matched phonetically but not literally ("Fesal"
  // finds "Faisal", "M. Aslam" finds "Muhammad Aslam"): a name
  // match, ranked below every literal contains.
  if (fuzzyCustomerNameMatches({
    name: typeof customer.name === 'string' && !isPlaceholderText(customer.name) ? customer.name : undefined,
    nameUrdu: typeof customer.nameUrdu === 'string' && !isPlaceholderText(customer.nameUrdu) ? customer.nameUrdu : undefined,
  }, query)) {
    return SEARCH_RESULT_RANK_CONTAINS;
  }
  // The match arrived through the father / reference name or a search
  // alias — the pooled matcher finds it — or through the landlord /
  // guarantor name, which the list's name branch matches by plain
  // contains. Either way it is a nickname match, never a name match.
  const pooled = {
    ...customer,
    name: typeof customer.name === 'string' && !isPlaceholderText(customer.name)
      ? customer.name : undefined,
    nameUrdu: typeof customer.nameUrdu === 'string' && !isPlaceholderText(customer.nameUrdu)
      ? customer.nameUrdu : undefined,
    fatherOrReferenceName: typeof customer.fatherOrReferenceName === 'string'
      && !isPlaceholderText(customer.fatherOrReferenceName)
      ? customer.fatherOrReferenceName : undefined,
    landlordOrGuarantorName: typeof customer.landlordOrGuarantorName === 'string'
      && !isPlaceholderText(customer.landlordOrGuarantorName)
      ? customer.landlordOrGuarantorName : undefined,
    searchAliases: aliasTexts(customer).filter((a) => !isPlaceholderText(a)),
  };
  if (fuzzyCustomerNameMatches(pooled, query)) return SEARCH_RESULT_RANK_NICKNAME;
  const nicknameTexts = [
    customer?.fatherOrReferenceName,
    ...aliasTexts(customer),
    customer?.landlordOrGuarantorName,
  ];
  if (nicknameTexts.some((value) => typeof value === 'string'
    && !isPlaceholderText(value) && collapseSpaces(value).includes(needle))) {
    return SEARCH_RESULT_RANK_NICKNAME;
  }
  return SEARCH_RESULT_RANK_OTHER;
}

/**
 * Rank a matched customer list by relevance to the typed query.
 * The input list is never mutated and no record is changed: the
 * returned array holds the same record references in ranked order.
 * Ties inside the name tiers fall back to name order (same name
 * twice lists both, the lower customer number first); results with
 * no name relevance keep the order they arrived in, so a caller's
 * own ordering (dues first, the roster sort) still governs them.
 * A blank query returns the list unchanged.
 */
export function rankCustomerSearchResults(customers, query) {
  const list = rankableCustomers(Array.isArray(customers) ? customers.slice() : []);
  if (!collapseSpaces(query)) return list;
  const decorated = list.map((customer, index) => ({
    customer,
    index,
    rank: customerSearchRank(customer, query),
  }));
  decorated.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.rank === SEARCH_RESULT_RANK_OTHER) return a.index - b.index;
    const nameKey = (customer) => {
      try {
        const name = typeof customer?.name === 'string' ? customer.name : '';
        const nameUrdu = typeof customer?.nameUrdu === 'string' ? customer.nameUrdu : '';
        return normalizeName(name) || normalizeName(nameUrdu);
      } catch {
        return '';
      }
    };
    const byName = nameKey(a.customer).localeCompare(nameKey(b.customer), 'en');
    if (byName !== 0) return byName;
    return customerNumberOrZero(a.customer) - customerNumberOrZero(b.customer);
  });
  return decorated.map((entry) => entry.customer);
}
