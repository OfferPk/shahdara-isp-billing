/**
 * Plan 456 — One search box for any identifier.
 *
 * The operator at the counter hears one thing first — a name, half a
 * phone number, or an ID off a bill — but the Customers list search
 * made them decide which it was and pick the matching field (Name /
 * Mobile / User ID / Area / Identity) before typing, while the
 * customer waits. The fast customer search sheet already takes any
 * identifier in one box; the list search did not.
 *
 * This module is the missing piece for the list: one classifier and
 * one filter that work out which identifier the typed query is and
 * match it, with name, mohalla and phone shown for every hit by the
 * existing card/table renderers. It stores no new field and never
 * changes any customer, bill, or payment record; searching only reads.
 *
 * How a query is read (the Plan 451 exact-ID rules, reused verbatim
 * — never re-implemented here):
 * - An explicit ID — a leading "#" (the way the app itself writes a
 *   connection ID, "#102") or a dashed id with a digit in it (a UUID,
 *   "seed-001") — matches exactly that record first, case-insensitively
 *   for the record id. Batch28: with no exact hit the same dashed
 *   shape may be a PPPoE username or router serial, so the identity
 *   branch answers; the box still never guesses a phone instead.
 * - CNIC digits (full or a fragment of 4+ digits, dashes/spaces
 *   ignored) and the network identity — PPPoE username, static IP,
 *   MAC address, router serial, via the existing identitySearchMatches
 *   (Batch28; label "Any identifier" ab sach hai).
 * - A bare query is tried as an ID first: a full ID ("102", "#102",
 *   "seed-001") returns that one customer alone, never look-alikes.
 *   With no exact hit it falls through to the other branches, exactly
 *   as the fast sheet does — so any digits of a phone number still
 *   find their customer ("5277" finds the phone that contains it)
 *   and a name still finds its customer.
 * - Phone digits are matched digit-normalized (Plan 352): dashes,
 *   spaces, parentheses, a leading "+" and the 0-versus-92 prefix
 *   never hide a match; fewer than three digits is never a phone
 *   search. Only the customer's own numbers match here — the
 *   landlord/guarantor phone belongs to a different person.
 * - Anything else is a name: the list's own name branch (plain
 *   contains over name, nameUrdu and landlord/guarantor name, plus
 *   the father's/reference name, search aliases and Roman-Urdu
 *   phonetic matching from SISP-165).
 *
 * A search with no match says so plainly: an ID-shaped query earns
 * the Plan 451 text ("No customer with ID #999 found. Check the ID
 * and try again."); any other empty search keeps the list's generic
 * hint. A blank query matches everyone, so the unfiltered list is
 * unchanged. Archived customers are not excluded by this helper:
 * callers filter archived/active exactly as they do for the other
 * fields.
 */

import {
  customerIdLookupMatches,
  customerIdLookupIsIdQuery,
  customerIdLookupUnknownText,
  findCustomerById,
} from './customer-id-lookup.js';
import { partialPhoneMatches } from './partial-phone-search.js';
import { customerMatchesSearchField, searchFieldsMatchQuery } from './customer-search-filter.js';

/**
 * The field id for the unified box — the "Any identifier" option in
 * the Customers list field select. It is the default: the operator
 * types into one box and never has to pick a field first. The other
 * field options stay for the operator who wants to narrow to one
 * field on purpose.
 */
export const UNIFIED_IDENTIFIER_FIELD_ID = 'any';

// Null means a value that was never typed text (a boolean, list or
// object): it matches nobody, unlike a blank box which matches all.
// Urdu digits, Arabic-script letter variants and invisible marks
// fold so the same identifier typed either way finds its record.
const normalizedQuery = (query) => {
  if (query === null || query === undefined) return '';
  if (typeof query !== 'string' && !(typeof query === 'number' && Number.isFinite(query))) return null;
  return String(query).normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u0640\u00ad\u061c]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF))
    .replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
    .replace(/\s+/g, ' ').trim();
};
// A damaged record whose field getter throws is skipped, never a
// crash for the whole list search.
const unifiedSafeGet = (customer, key) => { try { return customer?.[key]; } catch { return undefined; } };
const UNIFIED_PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'notavailable', 'unknown', 'unnamed', 'noname', 'undefined',
  'nan', 'todo', 'tbd', 'xxx', 'objectobject']);
const unifiedPlaceholderKey = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
const UNIFIED_PLACEHOLDER_CORE = new Set(['unknown', 'unnamed', 'noname',
  'na', 'null', 'none', 'nil', 'tbd', 'todo', 'xxx', 'undefined', 'nan']);
const UNIFIED_PLACEHOLDER_FILLER = new Set([...UNIFIED_PLACEHOLDER_CORE,
  'mr', 'mrs', 'ms', 'father', 'mother', 'payer', 'method', 'area',
  'number', 'customer', 'status', 'name', 'not', 'available', 'set',
  'recorded', 'the', 'a', 'an']);
const unifiedIsCompoundPlaceholder = (text) => {
  const words = String(text ?? '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  return words.length > 1 && words.some((w) => UNIFIED_PLACEHOLDER_CORE.has(w))
    && words.every((w) => UNIFIED_PLACEHOLDER_FILLER.has(w));
};
const unifiedIsPlaceholder = (value) => {
  const text = normalizedQuery(value);
  return text === null || UNIFIED_PLACEHOLDER_KEYS.has(unifiedPlaceholderKey(text))
    || unifiedIsCompoundPlaceholder(text);
};
const UNIFIED_GONE_WORDS = new Set(['deleted', 'trashed', 'removed', 'merged', 'gone', 'optout', 'mergedinto']);
const unifiedWordKey = (value) => String(value ?? '').trim().toLowerCase().replace(/[^a-z]/g, '');
const unifiedIsDeleted = (customer) => {
  const flag = unifiedSafeGet(customer, 'deleted');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'y', 'on', 'deleted'].includes(unifiedWordKey(flag))) return true;
  const isDeleted = unifiedSafeGet(customer, 'isDeleted');
  if (isDeleted === true || isDeleted === 1
    || (typeof isDeleted === 'string' && ['true', 'yes', 'y', 'on', 'deleted'].includes(unifiedWordKey(isDeleted)))) return true;
  // A stamped delete moment is gone; archivedAt is not — archived
  // customers stay for the caller's own archived filter.
  const deletedAt = normalizedQuery(unifiedSafeGet(customer, 'deletedAt'));
  if (deletedAt && !unifiedIsPlaceholder(deletedAt)) return true;
  if (UNIFIED_GONE_WORDS.has(unifiedWordKey(unifiedSafeGet(customer, 'status')))) return true;
  // Merged into a real record: gone. A placeholder target is an
  // migration artefact, not a merge, so the customer stays.
  const mergedInto = unifiedSafeGet(customer, 'mergedInto');
  return mergedInto !== null && mergedInto !== undefined && !unifiedIsPlaceholder(mergedInto);
};
const unifiedRecordKey = (customer) => {
  const id = normalizedQuery(unifiedSafeGet(customer, 'id'));
  if (!id || unifiedIsPlaceholder(id)) return '';
  // Canonical matching key only (stored id untouched): '+1007',
  // '1007.', '1 007', 'C-007' and 'c.007' are one record.
  const bare = id.toLowerCase().replace(/[^a-z0-9]/g, '');
  return /^0+$/.test(bare) ? '0' : bare;
};

/**
 * Is the typed query explicitly an ID, so only an exact match may
 * answer it? A leading "#" says "connection ID" in the app's own
 * writing, and a dashed id with a digit in it (a UUID, "seed-001")
 * is a record id. Digits with separators only ("0301-2345678") are a
 * phone number, never an ID — the compact form is all digits, so the
 * dashed-id shape does not apply to them.
 */
export function unifiedIdentifierIsExplicitId(query) {
  const needle = normalizedQuery(query);
  if (!needle) return false;
  // A lone "#" (or "#" with only punctuation) names no ID at all.
  if (needle.startsWith('#')) return /^[0-9a-z][0-9a-z_.-]*$/i.test(needle.slice(1).trim());
  const compact = needle.replace(/[\s()+-]/g, '');
  if (/^\d+$/.test(compact)) return false;
  // Dot ids ('seed.001') and spaced-dash ids ('seed - 001') are the
  // same explicit id typed with its separator spaced out.
  const joined = needle.replace(/\s*-\s*/g, '-');
  return joined.length >= 4 && /[-_./]/.test(joined) && /\d/.test(joined) && /[a-z]/i.test(joined) && /^[0-9a-z_.\/-]+$/i.test(joined);
}

/**
 * Batch28 Customers: CNIC + network identity bhi "Any identifier"
 * hai — pehle CNIC fragment/full, PPPoE, MAC aur static IP sab 0
 * result detay thay jabke label "Any identifier" tha. CNIC
 * digit-match core ke customerMatchesQuery jaisa hai (digit-shaped
 * query, kam az kam 4 digit, stored CNIC ke digits mein shamil;
 * all-zero placeholder CNIC kabhi nahi milta). Identity maujooda
 * identitySearchMatches hi hai (customer-search-filter ke Identity
 * field se: PPPoE username, static IP, MAC, router serial,
 * separator-free MAC samet) — naya qaida nahi. Identifier ek token
 * hota hai, is liye identity sirf single-token query par chalti
 * hai; mixed name+digits ka dono-hisa qaida (Batch6) barqarar hai.
 * Typed query yahan se kahin bahar nahi jati — preview/filename/
 * toast mein sirf search-on boolean jata hai (app.js).
 */
const unifiedIdentityOrCnicMatches = (customer, needle) => {
  if (/^[+#()\d\s-]+$/.test(needle)) {
    const digits = needle.replace(/\D/g, '');
    if (digits.length >= 4 && !/^0+$/.test(digits)) {
      for (const key of ['cnic', 'customerCnic']) {
        const stored = normalizedQuery(unifiedSafeGet(customer, key));
        if (!stored || unifiedIsPlaceholder(stored)) continue;
        const storedDigits = stored.replace(/\D/g, '');
        if (storedDigits.length >= digits.length
          && !/^0+$/.test(storedDigits)
          && storedDigits.includes(digits)) return true;
      }
    }
  }
  if (!/\s/.test(needle)) {
    try {
      if (customerMatchesSearchField(customer, 'identity', needle)) return true;
    } catch { /* damaged identity field: no match, never a crash */ }
  }
  return false;
};

/**
 * Does one customer match the query in the unified box? An explicit
 * ID ("#102", a UUID, "seed-001") matches exactly that record only
 * (Plan 451) — Batch28: exact hit na ho to wahi shakl PPPoE/serial
 * bhi ho sakti hai, is liye identity/CNIC match bhi jawab hai,
 * phone/name ka andaza phir bhi kabhi nahi. A bare query matches
 * its exact-ID customer first, then falls through to CNIC/identity,
 * any digits of the phone number (Plan 352) or the name branch
 * (SISP-165). A blank query matches everyone.
 */
export function unifiedIdentifierMatches(customer, query) {
  const rawNeedle = normalizedQuery(query);
  const needle = rawNeedle === null ? null : rawNeedle.replace(/\s*-\s*/g, '-');
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
  // A throwing gone-state getter means the record state is unknown:
  // skip it rather than guess it is live.
  try { void customer.deleted; void customer.status; void customer.mergedInto; } catch { return false; }
  if (needle === null || unifiedIsDeleted(customer)) return false;
  if (!needle) return true;
  // A placeholder query ('unknown', 'tbd') was never typed text for
  // a real customer; it matches nobody, not the placeholder row.
  if (unifiedIsPlaceholder(needle)) return false;
  // An explicit ID is answered by the exact match first — the box
  // never guesses a phone number for a query the operator marked
  // as an ID. Batch28: wahi dashed shakl PPPoE username ya router
  // serial bhi hoti hai ("pattern-user-7"), is liye exact hit ke
  // baghair identity/CNIC match jawab hai; phone/name phir bhi nahi.
  const idForm = needle.replace(/^\+(?=\d)/, '');
  if (unifiedIdentifierIsExplicitId(needle)) {
    return customerIdLookupMatches(customer, idForm)
      || unifiedIdentityOrCnicMatches(customer, needle);
  }
  // A bare query is checked against the exact ID first, so #102
  // matches "102" even when its phone does not contain 102. (The
  // list filter returns an exact hit alone; this predicate only
  // answers for one customer at a time.)
  if ((customerIdLookupIsIdQuery(needle) || customerIdLookupIsIdQuery(idForm))
    && customerIdLookupMatches(customer, idForm)) return true;
  // Batch28: CNIC digit-match + network identity (PPPoE / static
  // IP / MAC / serial) — exact-ID tarjeeh ke baad, phone/name se
  // pehle; mixed name+digits par ye helper khud ruk jata hai.
  if (unifiedIdentityOrCnicMatches(customer, needle)) return true;
  // Plan 352: digit-normalized partial phone — the typed digits
  // match any substring of the stored number, whatever the stored
  // or typed formatting. The landlord/guarantor phone is not
  // matched here; it belongs to a different person.
  // Batch6 Customers: mixed name+digits needs BOTH parts (Quick
  // Collect Batch5 parity) — "ali 5277" must not list every 5277
  // phone; and name+area ("ali bani") matches across fields.
  const tokens = needle.split(/\s+/).filter(Boolean);
  const digitTokens = tokens.filter((tok) => /^[+#()\d-]+$/.test(tok) && tok.replace(/\D/g, '').length >= 1);
  const letterTokens = tokens.filter((tok) => !digitTokens.includes(tok));
  const textFields = [customer.name, customer.nameUrdu, customer.fatherOrReferenceName,
    customer.landlordOrGuarantorName,
    ...(Array.isArray(customer.searchAliases) ? customer.searchAliases : []),
    customer.mohalla, customer.area, customer.address];
  if (digitTokens.length && letterTokens.length
    && digitTokens.map((tok) => tok.replace(/\D/g, '')).join('').length >= 3) {
    return searchFieldsMatchQuery(textFields, letterTokens.join(' '))
      && partialPhoneMatches(customer, digitTokens.join(' '));
  }
  if (letterTokens.length > 1 && searchFieldsMatchQuery(textFields, needle)) return true;
  if (partialPhoneMatches(customer, needle)) return true;
  // The list's own name branch: plain contains over name, nameUrdu
  // and landlord/guarantor name, plus the father's/reference name,
  // search aliases and Roman-Urdu phonetic matching (SISP-165).
  return customerMatchesSearchField(customer, 'name', needle);
}

/**
 * The unified filter over a customer list; blank query = list
 * unchanged (a new array, same order, same records). An exact-ID hit
 * is the whole answer; otherwise the fall-through branches decide.
 * The input list is never mutated and no record is changed.
 */
export function filterCustomersByUnifiedIdentifier(customers, query) {
  const list = Array.isArray(customers) ? customers : [];
  const rawNeedle = normalizedQuery(query);
  const needle = rawNeedle === null ? null : rawNeedle.replace(/\s*-\s*/g, '-');
  if (needle === null) return [];
  if (!needle) return list.slice();
  if (unifiedIsPlaceholder(needle)) return [];
  // An explicit ID answers exactly first — the box never guesses a
  // phone number for a query the operator marked as an ID.
  // Batch28: exact hit na ho to predicate ka explicit branch sirf
  // identity/CNIC (PPPoE/serial wali dashed shakl) talaash karta
  // hai, is liye neechay wala filter hi jawab hai; deleted exact
  // hit phir bhi khaali hai, kisi aur ko nahi uthata.
  const idForm = needle.replace(/^\+(?=\d)/, '');
  if (unifiedIdentifierIsExplicitId(needle)) {
    const hit = findCustomerById(list, idForm);
    if (hit) return unifiedIsDeleted(hit) ? [] : [hit];
  }
  // A bare query is tried as a full ID first (Plan 451): "102"
  // returns #102 alone and never drags in #1021. With no exact hit
  // it falls through, exactly as the fast sheet does, so phone
  // digits and names still find their customer from the same box.
  if (customerIdLookupIsIdQuery(needle) || customerIdLookupIsIdQuery(idForm)) {
    const hit = findCustomerById(list, idForm);
    if (hit && !unifiedIsDeleted(hit)) return [hit];
    if (hit) return [];
  }
  const seen = new Set();
  return list.filter((customer) => {
    let matched = false;
    try { matched = unifiedIdentifierMatches(customer, needle); } catch { return false; }
    if (!matched) return false;
    const key = unifiedRecordKey(customer);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The plain message for an empty unified search: an ID-shaped query
 * earns the Plan 451 unknown-ID text; any other query earns '' and
 * the caller keeps the list's generic hint.
 */
export function unifiedIdentifierEmptyText(query) {
  const needle = normalizedQuery(query);
  if (!needle || unifiedIsPlaceholder(needle)) return '';
  const idForm = needle.replace(/^\+(?=\d)/, '');
  return (customerIdLookupIsIdQuery(needle) || customerIdLookupIsIdQuery(idForm)
    || unifiedIdentifierIsExplicitId(needle))
    ? customerIdLookupUnknownText(idForm) : '';
}
