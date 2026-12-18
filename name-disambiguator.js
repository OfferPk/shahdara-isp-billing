/**
 * name-disambiguator.js — SISP-77: Same-Name / Homonym Customer
 * Disambiguation Guard.
 *
 * Two different subscribers can share one name (the classic case: two
 * "Ali Khan" records in different mohallas). Collecting from the wrong
 * one is a real money error, so every surface that lists a customer by
 * name — the Customers list / search results, the Field Mode cards and
 * the Quick Collect picker — appends a high-contrast badge to a
 * customer whose name is NOT unique among active customers:
 *
 *   ⚠️ Same Name • Barrian • #12 • Rs. 3,000
 *
 * (zone = canonicalMohalla label, #ID = customerNumber, rate = the
 * current monthly fee from the plan engine — applicablePriceForMonth
 * for the current month).
 *
 * The guard is strictly READ-ONLY: it never renames, merges or edits a
 * record. A customer whose normalized name is unique renders no badge
 * at all, so unique names stay visually untouched.
 *
 * Collision detection mirrors the house name normalization used by
 * customer search (customer-search-filter.js / phase3.js): NFKC,
 * whitespace collapsed, case folded — plus the Urdu-script fold of
 * field-mode.js's normalizeUrduText (Arabic Yeh/Kaf folded to their
 * Urdu forms, harakat/tatweel/zero-width marks stripped), so a name
 * stored in Urdu script collides with the same name typed or stored
 * with Arabic-keyboard variants. Both the Roman `name` and the saved
 * `nameUrdu` participate: a customer collides when EITHER normalized
 * form is shared with another ACTIVE (non-archived) customer.
 */
import { canonicalMohalla } from './phase3.js';
import { monthsForHistory } from './core.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { t } from './nav-language.js';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/**
 * The house name key: NFKC + Urdu-script fold + case fold + whitespace
 * collapse. Empty/blank names produce '' and never collide.
 */
// Placeholder spellings are not names: two records both holding
// "Not set" are two unknowns, not two namesakes.
const NAME_PLACEHOLDERS = new Set([
  '', 'not set', 'not-set', 'not_set', 'notset', '-', '\u2013', '\u2014',
  'null', 'undefined', 'n/a',
]);

export function normalizeCustomerNameKey(value) {
  // Only a real string is a name. An object/array/boolean name used
  // to stringify ("[object Object]", "Ali,Khan") and collide with
  // every other damaged record.
  if (typeof value !== 'string') return '';
  const key = value
    .normalize('NFKC')
    // Invisible / bidi forge marks are a word boundary, not glue:
    // "Ali\u200BKhan" is Ali Khan, never "alikhan".
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/[\u064A\u06CC\u0649]/g, '\u06CC')
    .replace(/[\u0643\u06A9]/g, '\u06A9')
    // Arabic-keyboard spellings of the same Urdu name: alef
    // variants, teh marbuta and the two heh forms fold together,
    // so آصف/اصف, فاطمة/فاطمہ and اللہ/الله collide as one name.
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0629/g, '\u06C1')
    .replace(/\u0647/g, '\u06C1')
    .replace(/[\u064B-\u0652\u0670\u0640\u200C\u200D]/g, '')
    // Urdu/Arabic/fullwidth digits in a name fold to Latin digits.
    .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
      const code = ch.charCodeAt(0);
      const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
      return String(code - base);
    })
    .toLocaleLowerCase()
    // Punctuation is spacing, not identity: "Ali-Khan", "Ali Khan."
    // and "Ali Khan" are the same namesake.
    .replace(/[-\u2013\u2014_.,'\u2019]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return NAME_PLACEHOLDERS.has(key) ? '' : key;
}

// Archived in any spelling the ledger has carried. A stored
// archived:"false" / "no" / 0 is an ACTIVE customer (truthiness
// used to archive them), while status:"archived"/"deleted" and a
// deleted flag archive even when the boolean was never set.
function isArchivedCustomer(customer) {
  const truthy = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', 'archived', 'deleted'].includes(v.trim().toLowerCase()));
  if (truthy(customer?.archived) || truthy(customer?.deleted)) return true;
  const status = typeof customer?.status === 'string' ? customer.status.trim().toLowerCase() : '';
  return ['archived', 'deleted', 'cancelled', 'canceled', 'inactive'].includes(status);
}

// One canonical id: 12 and "12" are the same customer (a duplicated
// row must not badge itself as its own namesake), and a record
// with no usable id can never be badged, so it never enters the
// index — it used to inflate the other customer's sharedWith.
function canonicalCustomerId(customer) {
  const id = customer?.id;
  if (typeof id === 'string') return id.trim();
  if (typeof id === 'number' && Number.isFinite(id)) return String(id);
  return '';
}

/** Every normalized name form a customer answers to (Roman + Urdu). */
function nameKeysOf(customer) {
  if (!customer || typeof customer !== 'object') return [];
  return [...new Set([customer.name, customer.customerName, customer.nameUrdu].map(normalizeCustomerNameKey).filter(Boolean))];
}

/**
 * Index of same-name collisions over the ACTIVE (non-archived)
 * customers of a list. Returns a Map customerId -> { sharedWith } for
 * ONLY the customers whose name actually collides; unique names are
 * absent from the map. `sharedWith` counts the OTHER active customers
 * sharing at least one normalized name form with this one.
 */
export function buildSameNameIndex(customers) {
  const list = (Array.isArray(customers) ? customers : [])
    .filter((customer) => customer && typeof customer === 'object' && !isArchivedCustomer(customer)
      && canonicalCustomerId(customer) !== '');
  const idsByKey = new Map();
  for (const customer of list) {
    for (const key of nameKeysOf(customer)) {
      if (!idsByKey.has(key)) idsByKey.set(key, new Set());
      idsByKey.get(key).add(canonicalCustomerId(customer));
    }
  }
  const index = new Map();
  for (const customer of list) {
    const ownId = canonicalCustomerId(customer);
    const others = new Set();
    for (const key of nameKeysOf(customer)) {
      for (const id of idsByKey.get(key) ?? []) {
        if (id !== ownId) others.add(id);
      }
    }
    // Keyed by the record's own id value so existing callers that
    // look the customer up by customer.id keep working.
    if (others.size > 0) index.set(customer.id, { sharedWith: others.size });
  }
  return index;
}

/**
 * The badge facts for one customer, or null when the customer renders
 * no badge (unique name, archived, or not found in the index). `index`
 * may be supplied by list renderers that badge many rows at once;
 * otherwise it is built from state.customers.
 */
// The badge #ID: a positive whole number, Urdu/Arabic digits
// folded. A negative, fractional, boolean or object number is not
// an id and drops out instead of rendering "#-3.5".
function badgeCustomerNumber(value) {
  let raw = NaN;
  if (typeof value === 'number') raw = value;
  else if (typeof value === 'string') {
    const folded = value.trim()
      .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
        const code = ch.charCodeAt(0);
        const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
        return String(code - base);
      });
    if (/^\d+$/.test(folded)) raw = Number(folded);
  }
  return Number.isInteger(raw) && raw > 0 ? raw : null;
}

export function sameNameInfo(state, customer, referenceDate = new Date(), index = null) {
  if (!customer || typeof customer !== 'object' || isArchivedCustomer(customer)) return null;
  const idx = index ?? buildSameNameIndex(state?.customers);
  if (!idx.has(customer.id)) return null;
  const mohallaText = typeof customer.mohalla === 'string' ? customer.mohalla
    : (typeof customer.area === 'string' ? customer.area : '');
  const canon = canonicalMohalla(mohallaText);
  // A placeholder mohalla ("Not set") is no zone at all, and forge
  // marks never ride into the badge.
  let zone = (canon?.label || mohallaText)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim();
  if (NAME_PLACEHOLDERS.has(zone.toLowerCase())) zone = '';
  // A damaged reference date (invalid Date, a date string) must
  // not crash every list that renders a badge.
  let ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  if (Number.isNaN(ref.getTime())) ref = new Date();
  const currentMonth = monthsForHistory(ref)[0];
  const priced = applicablePriceForMonth(customer, currentMonth);
  const rate = typeof priced === 'number' && Number.isFinite(priced) && priced > 0 ? priced : null;
  return {
    zone,
    customerNumber: badgeCustomerNumber(customer.customerNumber),
    rate,
    sharedWith: idx.get(customer.id).sharedWith,
  };
}

/**
 * The badge markup: `<span class="same-name-badge">⚠️ Same Name •
 * Zone • #ID • Rs. Rate</span>`, or '' when the customer's name is
 * unique. Zone and rate segments drop out gracefully when unset (no
 * mohalla recorded / no fee priced yet) — the #ID segment always
 * renders, so the badge can never be ambiguous about who it marks.
 */
export function sameNameBadgeHtml(state, customer, referenceDate = new Date(), index = null) {
  const info = sameNameInfo(state, customer, referenceDate, index);
  if (!info) return '';
  const parts = [t('same_name_label')];
  if (info.zone) parts.push(info.zone);
  if (info.customerNumber !== null && info.customerNumber !== '') parts.push(`#${info.customerNumber}`);
  if (info.rate !== null) parts.push(`Rs. ${Number(info.rate).toLocaleString('en-PK')}`);
  return `<span class="same-name-badge">${parts.map(escapeHtml).join(' • ')}</span>`;
}
