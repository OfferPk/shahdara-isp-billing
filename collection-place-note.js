// Transaction collected-by and collection place note (Plan 379):
// one collection note on the transaction — who collected the payment,
// where it was taken (shop counter or field), and the mohalla where it
// was collected — recorded with the payment, in plain words. The note
// records the collection only: it never changes any bill, payment
// total, handover, or settlement record by itself. A transaction
// without a note shows the customer only.
//
// The note rides the payment record itself (the same three fields the
// payment validator keeps), so it needs no store of its own: the
// record is the note. Place folds to exactly two values, shop or
// field; anything else is dropped, never stored raw, so a damaged
// record can never claim a third place.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const COLLECTION_PLACE_SHOP = 'shop';
export const COLLECTION_PLACE_FIELD = 'field';
export const COLLECTION_NOTE_COLLECTED_BY_MAX_LENGTH = 100;
export const COLLECTION_NOTE_MOHALLA_MAX_LENGTH = 60;

function cleanCollectionNoteText(value) {
  // Control, zero-width and bidi-override characters never ride a
  // collector name or mohalla into the payment line.
  return typeof value === 'number' && Number.isFinite(value) ? String(value)
    : typeof value === 'string'
    ? value.replace(/[\u00AD\u0640\u180E\u2060]+/g, '').replace(/[\u0000-\u001F\u007F\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]+/g, ' ')
      .replace(/\s+/g, ' ').trim()
    : '';
}

// A placeholder word is not a collector or a mohalla.
const COLLECTION_NOTE_PLACEHOLDERS = new Set([
  'undefined', 'null', 'nan', 'n/a', 'na', 'none', 'unknown', 'missing',
  'placeholder', 'tbd', '-', '--', '.', '?', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645',
]);
function isCollectionNotePlaceholder(value) {
  const word = cleanCollectionNoteText(value).toLowerCase().replace(/[:.\u06d4]+$/u, '');
  return COLLECTION_NOTE_PLACEHOLDERS.has(word);
}
function safeCollectionNoteRead(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}
function safeCollectionNoteRecord(raw, keys) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const key of keys) out[key] = safeCollectionNoteRead(raw, key);
  return out;
}

// Slice without leaving a lone high surrogate at the cut.
function sliceCollectionNoteText(value, maxLength) {
  let sliced = value.slice(0, maxLength);
  const next = value.charCodeAt(maxLength);
  if (next >= 0x0300 && next <= 0x036F) sliced = sliced.slice(0, -1);
  sliced = sliced.replace(/[\u0300-\u036f\u200d]+$/u, '');
  const last = sliced.charCodeAt(sliced.length - 1);
  return last >= 0xD800 && last <= 0xDBFF ? sliced.slice(0, -1) : sliced;
}

function cleanCollectionNoteKey(value) {
  return cleanCollectionNoteText(value).toLowerCase();
}

/** The only two collection places: the shop counter or the field. */
export function isCollectionPlace(value) {
  return normalizeCollectionPlace(value) !== '';
}

/**
 * Fold a place to 'shop' or 'field'; anything else reads as no place,
 * never stored raw.
 */
// A Map, never a plain object: '__proto__' or 'constructor' typed as a
// place must read as no place, never as an inherited object.
const COLLECTION_PLACE_ALIASES = new Map([
  ['shop', COLLECTION_PLACE_SHOP],
  ['shopcounter', COLLECTION_PLACE_SHOP],
  ['\u062F\u06A9\u0627\u0646\u067E\u0631', COLLECTION_PLACE_SHOP],
  ['\u0645\u06CC\u062F\u0627\u0646', COLLECTION_PLACE_FIELD],
  ['\u062F\u06A9\u0627\u0646', COLLECTION_PLACE_SHOP],
  ['field', COLLECTION_PLACE_FIELD],
  ['fieldvisit', COLLECTION_PLACE_FIELD],
  ['\u0641\u06CC\u0644\u0688', COLLECTION_PLACE_FIELD],
]);

export function normalizeCollectionPlace(value) {
  // Fullwidth letters and shop-counter / field_visit spellings fold to
  // the same two places; anything else is still dropped, never raw.
  const key = cleanCollectionNoteKey(value).replace(/[:.\u06d4]+$/u, '')
    .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[-_\s]+/g, '');
  return COLLECTION_PLACE_ALIASES.get(key) || '';
}

/**
 * Normalize one collection note. A note with no collector, no place,
 * and no mohalla is not a note at all and reads as null, so a
 * transaction without one shows the customer only.
 */
export function normalizeCollectionNote(rawInput) {
  const raw = safeCollectionNoteRecord(rawInput,
    ['collectedBy', 'place', 'collectionPlace', 'mohalla', 'collectionMohalla']);
  if (!raw) return null;
  const collectedByRaw = cleanCollectionNoteText(raw.collectedBy);
  const collectedBy = isCollectionNotePlaceholder(collectedByRaw) ? ''
    : sliceCollectionNoteText(collectedByRaw, COLLECTION_NOTE_COLLECTED_BY_MAX_LENGTH);
  // A damaged primary field never hides a valid stored one.
  const place = normalizeCollectionPlace(raw.place) || normalizeCollectionPlace(raw.collectionPlace);
  const mohallaPrimary = cleanCollectionNoteText(raw.mohalla);
  const mohallaFallback = cleanCollectionNoteText(raw.collectionMohalla);
  const mohallaRaw = mohallaPrimary && !isCollectionNotePlaceholder(mohallaPrimary)
    ? mohallaPrimary : mohallaFallback;
  const mohalla = isCollectionNotePlaceholder(mohallaRaw) ? ''
    : sliceCollectionNoteText(mohallaRaw, COLLECTION_NOTE_MOHALLA_MAX_LENGTH);
  if (!collectedBy && !place && !mohalla) return null;
  return {
    ...(collectedBy ? { collectedBy } : {}),
    ...(place ? { place } : {}),
    ...(mohalla ? { mohalla } : {}),
  };
}

/**
 * The collection note on a payment record, or null when the payment
 * carries none. Reads the same three fields the payment validator
 * keeps, so a note recorded with the payment is the note shown.
 */
export function collectionNoteOf(paymentInput) {
  const payment = safeCollectionNoteRecord(paymentInput,
    ['collectedBy', 'collectionPlace', 'collectionMohalla', 'place', 'mohalla']);
  if (!payment) return null;
  return normalizeCollectionNote({
    collectedBy: payment.collectedBy,
    place: payment.collectionPlace,
    collectionPlace: payment.place,
    mohalla: payment.collectionMohalla,
    collectionMohalla: payment.mohalla,
  });
}

const COLLECTION_NOTE_DEFAULT_LABELS = {
  collectedBy: 'Collected by {name}',
  shop: 'Shop',
  field: 'Field',
};

/**
 * The note in plain words — collector, place, mohalla, each shown only
 * when given, joined with ' · '. Empty when the note has nothing to
 * say. The caller supplies labels (the profile passes translated
 * ones); the plain defaults are used otherwise. The returned text is
 * unescaped: callers that put it in HTML must escape it, as the
 * markup helper below does.
 */
export function collectionNoteLineText(note, labels = {}) {
  const normalized = normalizeCollectionNote(note);
  if (!normalized) return '';
  const safeLabels = safeCollectionNoteRecord(labels, ['collectedBy', 'shop', 'field']) || {};
  const cleanLabel = (value, fallback) => {
    const cleaned = cleanCollectionNoteText(value);
    return cleaned && !isCollectionNotePlaceholder(cleaned) ? cleaned : fallback;
  };
  const collectedByLabel = cleanLabel(safeLabels.collectedBy, COLLECTION_NOTE_DEFAULT_LABELS.collectedBy);
  const shopLabel = cleanLabel(safeLabels.shop, COLLECTION_NOTE_DEFAULT_LABELS.shop);
  const fieldLabel = cleanLabel(safeLabels.field, COLLECTION_NOTE_DEFAULT_LABELS.field);
  const parts = [];
  // Function replacer: a name holding $& or $$ stays literal, and
  // every {name} in the label is filled.
  if (normalized.collectedBy) {
    // A label with no {name} slot still names the collector.
    parts.push(collectedByLabel.includes('{name}')
      ? collectedByLabel.replaceAll('{name}', () => normalized.collectedBy)
      : `${collectedByLabel} ${normalized.collectedBy}`);
  }
  if (normalized.place) parts.push(normalized.place === COLLECTION_PLACE_SHOP ? shopLabel : fieldLabel);
  if (normalized.mohalla) parts.push(normalized.mohalla);
  return parts.join(' · ');
}

function escapeCollectionNoteHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The note as it appears on the transaction: a ' · …' suffix for the
 * payment-meta line, or '' when the payment carries no note, so a
 * transaction without one shows the customer only. The collector name
 * and mohalla are always escaped.
 */
export function collectionNoteMarkup(payment, labels = {}) {
  const text = collectionNoteLineText(collectionNoteOf(payment), labels);
  return text ? ` · ${escapeCollectionNoteHtml(text)}` : '';
}
