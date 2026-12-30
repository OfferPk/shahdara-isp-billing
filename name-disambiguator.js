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
  '', 'not set', 'not-set', 'not_set', 'notset', '-', '--', '\u2013', '\u2014',
  'null', 'undefined', 'n/a', 'n.a', 'unknown', 'tbd',
  'not set yet', 'no data', 'none', 'nil', 'no name', 'not recorded',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '\u06a9\u0648\u0626\u06cc \u0646\u06c1\u06cc\u06ba',
]);

// A throwing getter on one damaged row must never crash every
// list that badges names: that row reads as absent.
function safeNameGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}

function foldNameDigits(text) {
  return text.replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

export function normalizeCustomerNameKey(value) {
  // Only a real string is a name. An object/array/boolean name used
  // to stringify ("[object Object]", "Ali,Khan") and collide with
  // every other damaged record.
  if (typeof value !== 'string') return '';
  const key = value
    .normalize('NFKC')
    // Soft hyphen / Arabic letter mark are invisible glue, and a
    // combining accent (import spelling) is the plain letter.
    .replace(/[\u00ad\u061c]/g, '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
    // Invisible / bidi forge marks are a word boundary, not glue:
    // "Ali\u200BKhan" is Ali Khan, never "alikhan". ZWNJ/ZWJ are
    // the opposite: intra-word join control, so they are glue and
    // drop out — "علی\u200Cرضا" and "علیرضا" are one namesake
    // (Batch24 Customers: the ZWNJ spelling used to read as a
    // spaced name and never badged against the joined spelling,
    // a wrong-customer money risk). nameKeysOf also keys the
    // spaced variant, so the ZWNJ spelling still collides with
    // "علی رضا" exactly as before.
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/[\u064A\u06CC\u0649]/g, '\u06CC')
    .replace(/[\u0643\u06A9]/g, '\u06A9')
    // Arabic-keyboard spellings of the same Urdu name: alef
    // variants, teh marbuta and the two heh forms fold together,
    // so آصف/اصف, فاطمة/فاطمہ and اللہ/الله collide as one name.
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0629/g, '\u06C1')
    .replace(/\u0647/g, '\u06C1')
    .replace(/[\u064B-\u0652\u0670\u0640\u200C\u200D]/g, '')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  // Placeholder check before punctuation folding, so "n.a." is
  // still a placeholder and not the two-letter name "n a".
  const bareKey = foldNameDigits(key)
    .replace(/^[\s\[\](){}<>!?:;*\u2022\u00b7'"\u201c\u201d\u2018\u2019]+/, '')
    .replace(/[\s\[\](){}<>!?:;*\u2022\u00b7'"\u201c\u201d\u2018\u2019.]+$/, '');
  if (NAME_PLACEHOLDERS.has(bareKey)) return '';
  // Urdu/Arabic/fullwidth digits in a name fold to Latin digits.
  // Punctuation is spacing, not identity: "Ali-Khan", "Ali/Khan",
  // "(Ali) Khan", "Ali: Khan" and "Ali Khan" are one namesake.
  const folded = foldNameDigits(key)
    .replace(/[-\u2013\u2014_.,'\u2019/\\|:;()\[\]{}<>!?\u201c\u201d\u00ab\u00bb\u2022\u00b7+*=~^`$#@%&"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return NAME_PLACEHOLDERS.has(folded) ? '' : folded;
}

// Archived in any spelling the ledger has carried. A stored
// archived:"false" / "no" / 0 is an ACTIVE customer (truthiness
// used to archive them), while status:"archived"/"deleted" and a
// deleted flag archive even when the boolean was never set.
function isArchivedCustomer(customer) {
  const clean = (v) => (typeof v === 'string'
    ? v.normalize('NFKC').replace(/[\u00ad\u061c\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .trim().toLowerCase()
      .replace(/^[\s\[\](){}<>!?:;*]+/, '').replace(/[\s\[\](){}<>!?:;*.!]+$/, '')
    : '');
  const truthy = (v) => v === true || v === 1
    || ['true', 'yes', '1', 'on', 'archived', 'deleted'].includes(clean(v));
  // Gone hides behind more than one field spelling: the flag, the
  // is-prefixed flag, the status/state word, or a gone-at stamp.
  if (['archived', 'deleted', 'isArchived', 'isDeleted']
    .some((k) => truthy(safeNameGet(customer, k)))) return true;
  const stamped = (k) => {
    const v = safeNameGet(customer, k);
    if (typeof v === 'string') return clean(v) !== '' && !NAME_PLACEHOLDERS.has(clean(v))
      && !['false', 'no', '0'].includes(clean(v));
    if (typeof v === 'number') return Number.isFinite(v) && v > 0;
    return v instanceof Date && !Number.isNaN(v.getTime());
  };
  if (stamped('deletedAt') || stamped('archivedAt')) return true;
  const goneWords = ['archived', 'deleted', 'cancelled', 'canceled', 'inactive', 'gone', 'removed'];
  return goneWords.includes(clean(safeNameGet(customer, 'status')))
    || goneWords.includes(clean(safeNameGet(customer, 'state')));
}

// One canonical id: 12 and "12" are the same customer (a duplicated
// row must not badge itself as its own namesake), and a record
// with no usable id can never be badged, so it never enters the
// index — it used to inflate the other customer's sharedWith.
function canonicalCustomerId(customer) {
  const id = safeNameGet(customer, 'id');
  if (typeof id === 'number') {
    // Zero is no identity: a zero-id row must not badge others.
    if (!Number.isFinite(id) || id === 0) return '';
    // An unsafe integer id has already lost its identity.
    if (Number.isInteger(id) && !Number.isSafeInteger(id)) return '';
    return String(id);
  }
  if (typeof id !== 'string') return '';
  const cleaned = foldNameDigits(id.normalize('NFKC'))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim();
  if (NAME_PLACEHOLDERS.has(cleaned.toLowerCase().replace(/\.+$/, ''))) return '';
  // "012", "+12", "#12", "12.0", fullwidth and Urdu-digit
  // spellings are customer 12, never a second namesake of 12.
  const numeric = cleaned.replace(/^#/, '');
  if (/^\+?\d+(\.0+)?$/.test(numeric)) {
    const bare = numeric.replace(/^\+/, '').replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
    return bare === '0' ? '' : bare;
  }
  return cleaned;
}

/** Every normalized name form a customer answers to (Roman + Urdu). */
function nameKeysOf(customer) {
  if (!customer || typeof customer !== 'object') return [];
  const keys = [];
  for (const field of ['name', 'customerName', 'nameUrdu']) {
    const raw = safeNameGet(customer, field);
    keys.push(normalizeCustomerNameKey(raw));
    // Batch24 Customers: a ZWNJ/ZWJ name answers to BOTH its
    // joined form (the primary key above) and its spaced form,
    // so it badges against either spelling of the same name.
    // A plain spaced or plain joined name keys only itself, so
    // no new collision appears between those two spellings.
    if (typeof raw === 'string' && /[\u200c\u200d]/.test(raw)) {
      keys.push(normalizeCustomerNameKey(raw.replace(/[\u200c\u200d]/g, ' ')));
    }
  }
  return [...new Set(keys.filter(Boolean))];
}

/**
 * Index of same-name collisions over the ACTIVE (non-archived)
 * customers of a list. Returns a Map customerId -> { sharedWith } for
 * ONLY the customers whose name actually collides; unique names are
 * absent from the map. `sharedWith` counts the OTHER active customers
 * sharing at least one normalized name form with this one.
 */
export function buildSameNameIndex(customers) {
  // Batch7 speed: name keys normalized once per customer (was 3x).
  const list = (Array.isArray(customers) ? customers : [])
    .filter((customer) => customer && typeof customer === 'object' && !Array.isArray(customer)
      && !isArchivedCustomer(customer) && canonicalCustomerId(customer) !== '')
    .map((customer) => ({ customer, keys: nameKeysOf(customer) }))
    .filter((entry) => entry.keys.length > 0);
  const idsByKey = new Map();
  for (const { customer, keys } of list) {
    for (const key of keys) {
      if (!idsByKey.has(key)) idsByKey.set(key, new Set());
      idsByKey.get(key).add(canonicalCustomerId(customer));
    }
  }
  const index = new Map();
  for (const { customer, keys } of list) {
    const ownId = canonicalCustomerId(customer);
    const others = new Set();
    for (const key of keys) {
      for (const id of idsByKey.get(key) ?? []) {
        if (id !== ownId) others.add(id);
      }
    }
    // Keyed by the record's own id value so existing callers that
    // look the customer up by customer.id keep working.
    if (others.size > 0) index.set(safeNameGet(customer, 'id'), { sharedWith: others.size });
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
    // "#12", "+12", "1,000" and "12.0" are the badge number 12.
    if (/^#?\+?[\d,]+(\.0+)?$/.test(folded)) raw = Number(folded.replace(/^[#+]/, '').replace(/,/g, '').replace(/\.0+$/, ''));
  }
  // An unsafe/absurd number is not a customer number: rendering
  // "#10000000000000000000" would badge the wrong identity.
  return Number.isSafeInteger(raw) && raw > 0 && raw <= 999999999 ? raw : null;
}

export function sameNameInfo(state, customer, referenceDate = new Date(), index = null) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer) || isArchivedCustomer(customer)) return null;
  // A malformed caller-supplied index (plain object, forged entry)
  // must not crash the list or invent a namesake count.
  const idx = (index && typeof index.has === 'function' && typeof index.get === 'function')
    ? index : buildSameNameIndex(safeNameGet(state, 'customers'));
  const ownId = safeNameGet(customer, 'id');
  if (!idx.has(ownId)) return null;
  const entry = idx.get(ownId);
  const sharedWith = entry && typeof entry === 'object' ? safeNameGet(entry, 'sharedWith') : undefined;
  if (!Number.isSafeInteger(sharedWith) || sharedWith < 1) return null;
  const rawMohalla = safeNameGet(customer, 'mohalla');
  const rawArea = safeNameGet(customer, 'area');
  const mohallaText = typeof rawMohalla === 'string' ? rawMohalla
    : (typeof rawArea === 'string' ? rawArea : '');
  let canon = null;
  try { canon = canonicalMohalla(mohallaText); } catch { canon = null; }
  // A placeholder mohalla ("Not set") is no zone at all, and forge
  // marks never ride into the badge.
  const canonLabel = canon && typeof canon === 'object' ? safeNameGet(canon, 'label') : '';
  let zone = (typeof canonLabel === 'string' && canonLabel ? canonLabel : mohallaText)
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const bareZone = zone.toLowerCase()
    .replace(/^[\s\[\](){}<>!?:;*]+/, '').replace(/[\s\[\](){}<>!?:;*.]+$/, '');
  if (NAME_PLACEHOLDERS.has(bareZone)) zone = '';
  // A damaged reference date (invalid Date, a date string) must
  // not crash every list that renders a badge.
  let ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  if (Number.isNaN(ref.getTime())) ref = new Date();
  let priced = null;
  try { priced = applicablePriceForMonth(customer, monthsForHistory(ref)[0]); } catch { priced = null; }
  // A sub-rupee or absurd rate would render "Rs. 0" / a fortune:
  // no rate segment is safer than a wrong figure on the badge.
  const rate = typeof priced === 'number' && Number.isFinite(priced)
    && priced >= 1 && priced <= 10000000 ? priced : null;
  return {
    zone,
    customerNumber: badgeCustomerNumber(safeNameGet(customer, 'customerNumber')),
    rate,
    sharedWith,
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
