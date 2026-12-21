/**
 * Plan 451 — Search customer by customer ID or connection ID.
 *
 * A customer quotes their ID from a bill or a receipt — the record ID
 * (the full displayed id, e.g. "seed-001" or a UUID) or the connection
 * ID (the customer number shown as #102) — but the fast customer
 * search sheet only accepted names and phone numbers for finding a
 * customer: it matched a typed number only as a substring, so "102"
 * dragged in #102, #1021 and #2102 together, and it never matched the
 * record id at all. The field-scoped Customers list search does have
 * an exact User ID field, but the counter sheet — where an ID is
 * actually quoted — had no exact-ID path.
 *
 * This module is the missing piece for that sheet: one exact ID lookup
 * that accepts a customer ID or a connection ID and returns that one
 * customer and no other. A connection ID is the customer number
 * (the same number the bulk import reads from a "connectionid" column
 * and the billing links store as a connectionId), a customer ID is the
 * record id. The lookup reads IDs only and stores no new field; it
 * never changes any customer, bill, or payment record, and searching
 * never changes any record.
 *
 * Matching is exact on purpose: a numeric query matches only the
 * customer whose number equals it ("#102", "102" and " 102 " all mean
 * 102, and #102 never drags in #1021), and a record-id query matches
 * only the record whose id equals it, case-insensitively. Anything
 * without an exact hit falls through to the sheet's existing partial
 * matching unchanged — an exact hit only ever narrows results, never
 * widens them.
 *
 * An unknown ID says so plainly: a query shaped like an ID (a short
 * number, or a dashed id such as a UUID or "seed-001") that matches
 * nobody earns the plain "No customer with ID … found" text instead
 * of the generic empty state. A full phone number is not an ID query,
 * so a phone lookup that finds nobody keeps the generic hint.
 */

// Plan 451: one leading "#" (with optional spaces after it) is the
// way the app itself writes a connection ID, so "#102" and "102"
// mean the same lookup.
const asciiDigits = (value) => String(value ?? '')
  .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF));

export function normalizeCustomerIdQuery(query) {
  return asciiDigits(String(query ?? '').normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\uFE00-\uFE0F\u0640\u00ad\u061c]/g, ''))
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .trim().replace(/^#+\s*/, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

const PLACEHOLDER_TEXT = new Set(['', 'undefined', 'null', 'n/a', 'na', 'none', 'unknown', '-', '--', '{id}', '__proto__', 'tbd', 'nil', 'notset', 'not set', 'notrecorded', 'not recorded', 'نامعلوم']);
const placeholderBase = (value) => PLACEHOLDER_TEXT.has(
  normalizeCustomerIdQuery(value).replace(/\s*\/\s*/g, '/').replace(/[.!]+$/, ''));
// A compound of placeholders ('N/A - unknown') names nobody; a
// real dashed id is kept whole.
const isPlaceholderText = (value) => {
  if (placeholderBase(value)) return true;
  const text = normalizeCustomerIdQuery(value).replace(/n\/a/g, 'na');
  const parts = text.split(/\s*[-\u2013\u2014]\s*|\s*\/\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => placeholderBase(part));
};
// 'ID: 102' / 'No. 102' quoted off a bill, and a trailing '#',
// still name customer 102. The stored id itself never changes.
const queryNeedle = (query) => numericIdText(normalizeCustomerIdQuery(query)
  .replace(/^(?:customer\s*(?:id|number)|connection\s*id|id|no\.?|number)\s*[:#]?\s*/, '')
  .replace(/#+$/, ''));
const safeGet = (record, key) => { try { return record?.[key]; } catch { return undefined; } };
// '#102.' quoted off a receipt and a number stored as the
// float-string '102.0' are still customer number 102.
const numericIdText = (text) => text.replace(/\.0+$/, '').replace(/\.$/, '');
// Only a stored string / finite number is a real id or number.
const scalarText = (value) => (typeof value === 'string' ? value
  : (typeof value === 'number' && Number.isFinite(value) ? String(value) : ''));
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const truthyFlag = (value) => value === true || value === 1
  || (typeof value === 'string'
    && ['true', '1', 'yes', 'archived', 'deleted', 'on', 'ہاں']
      .includes(normalizeCustomerIdQuery(value).replace(/[.!]+$/, '')));
const isArchivedRecord = (customer) => ['archived', 'deleted', 'isDeleted', 'optedOut', 'optOut']
    .some((key) => truthyFlag(safeGet(customer, key)))
  // A compound gone status ('deleted / archived') is still gone.
  || normalizeCustomerIdQuery(safeGet(customer, 'status')).replace(/[.!]+$/, '')
    .split(/\s*[-/]\s*/)
    .some((part) => ['deleted', 'cancelled', 'canceled', 'archived'].includes(part.trim()));

/** A query that is only digits, after the "#" is stripped, is a
 *  connection-ID query: the customer number it names. */
export function customerIdLookupIsConnectionId(query) {
  const needle = queryNeedle(query);
  // Zero is no customer number.
  return needle !== '' && /^\d+$/.test(needle) && !/^0+$/.test(needle);
}

/**
 * Does one customer exactly match the typed ID? A numeric query
 * matches only the customer whose number equals it; any other query
 * matches only the record whose id equals it, case-insensitively.
 * A blank query, a missing record, or a record with no usable id or
 * number never matches.
 */
export function customerIdLookupMatches(customer, query) {
  const needle = queryNeedle(query);
  if (!needle || isPlaceholderText(needle) || !isRecord(customer)) return false;
  if (/^\d+$/.test(needle)) {
    // Zero is no customer number; 036 stays customer 36.
    if (/^0+$/.test(needle)) return false;
    const canon = (digits) => digits.replace(/^0+(?=\d)/, '');
    // Stored as '#102' is the same connection ID as 102. Matching
    // folds a copy only — the stored id itself never changes.
    const stored = numericIdText(asciiDigits(scalarText(safeGet(customer, 'customerNumber'))).trim()
      .replace(/^#+\s*/, ''));
    if (/^\d+$/.test(stored) && canon(stored) === canon(needle)) return true;
    // A purely numeric record id is an ID too, even when the
    // customer number differs.
    const storedId = numericIdText(normalizeCustomerIdQuery(scalarText(safeGet(customer, 'id'))));
    return /^\d+$/.test(storedId) && canon(storedId) === canon(needle);
  }
  const storedId = normalizeCustomerIdQuery(scalarText(safeGet(customer, 'id')));
  return storedId !== '' && !isPlaceholderText(storedId) && storedId === needle;
}

/**
 * The one customer whose ID exactly matches the query, or null when
 * the query is blank, unknown, or not a list. The first exact match
 * wins; IDs are unique, so there is never a second one.
 */
export function findCustomerById(customers, query) {
  const list = Array.isArray(customers) ? customers : [];
  if (!normalizeCustomerIdQuery(query)) return null;
  return list.find((customer) => isRecord(customer) && !isArchivedRecord(customer)
    && customerIdLookupMatches(customer, query)) ?? null;
}

/**
 * Is the typed query shaped like an ID at all? A short number is a
 * connection ID; a dashed id with a digit in it (a UUID, "seed-001")
 * is a record ID. A full phone number (ten or more digits, with or
 * without dashes) is not an ID query, and neither is a name — those
 * keep the sheet's generic empty text.
 */
export function customerIdLookupIsIdQuery(query) {
  const needle = queryNeedle(query);
  if (!needle || /^0+$/.test(needle)) return false;
  if (/^\d+$/.test(needle)) return needle.length <= 6;
  // A full phone number is digits with separators only (ten or more
  // digits, no letters) — not an ID query. A UUID carries letters
  // too, so it is not caught by this guard.
  const compact = needle.replace(/[\s()+.-]/g, '');
  if (/^\d+$/.test(compact) && compact.length >= 10) return false;
  return needle.length >= 4 && /[-_.]/.test(needle) && /\d/.test(needle) && /^[0-9a-z_.-]+$/.test(needle);
}

/** The plain message for an unknown ID: the ID as typed, with the
 *  "#" the app itself uses for a connection ID. */
export function customerIdLookupUnknownText(query) {
  const needle = queryNeedle(query);
  if (!needle || /^0+$/.test(needle) || isPlaceholderText(needle)) return 'No customer with that ID found. Check the ID and try again.';
  const shown = needle.length > 40 ? `${needle.slice(0, 40)}…` : needle;
  const display = /^\d+$/.test(needle) ? `#${shown}` : shown;
  return `No customer with ID ${display} found. Check the ID and try again.`;
}

/**
 * Enter on an exact-ID lookup opens the matching customer directly:
 * exactly one result, and that result is the exact ID match. Any
 * other single result keeps the sheet's usual Enter action.
 */
export function customerIdLookupOpensProfileDirectly(query, results) {
  if (!Array.isArray(results) || results.length !== 1) return false;
  return isRecord(results[0]) && !isArchivedRecord(results[0])
    && customerIdLookupMatches(results[0], query);
}
