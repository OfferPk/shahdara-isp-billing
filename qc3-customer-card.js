/*
 * QC-3 — Proposed customer card (audit MISSING #9, user-specified
 * Image 2). The Quick Collect picker card and the Field Mode card
 * become: #ID + NAME, DUE badge, Mohalla · phone, Outstanding vs
 * Monthly package, and Call / Location / Collect buttons.
 *
 * This module is the shared read-only layer both card renderers use.
 * It composes three pieces that already exist, and invents nothing:
 * - Monthly package: packagePriceForCustomer (quick-amount-buttons.js)
 *   — the customer's monthlySellingAmount first, else the catalogue
 *   price for the packageSpeed label. A customer with no priced
 *   package gets null here, and the renderer shows the em dash —
 *   never a guessed amount.
 * - Call: contactActionTargets (profile-ui.js) — the profile contact
 *   shortcut action. The tel: link comes from the customer's own
 *   recorded phone field; a phone that cannot be dialled gives null
 *   and the renderer shows a disabled Call button.
 * - Location: googleMapsUrl (gps-pin-helper.js) — the customer's
 *   recorded GPS pin, already validated as a pair. No pin gives null
 *   and the renderer shows a disabled Location button — never an
 *   invented or guessed location.
 *
 * Collect is deliberately NOT a new flow: it is the existing
 * tap-to-collect behaviour as an explicit button, so this module
 * exports nothing for it — the click handlers fall through to the
 * card-tap path (openCustomerCollectionForm in the picker,
 * selectCustomer in Field Mode).
 *
 * Pure: no DOM, no clock, no storage, no mutation of its inputs.
 * The caller owns the customer record and passes it in; the pool
 * (getPendingCollectionCustomers) computes the fields once so both
 * renderers read them from the entry.
 */

import { contactActionTargets } from './profile-ui.js';
import { googleMapsUrl } from './gps-pin-helper.js';
import { packagePriceForCustomer } from './quick-amount-buttons.js';

// Typed figures arrive from whichever keyboard the operator last
// used: Urdu digits, Arabic-Indic digits and full-width digits name
// the same figure as ASCII digits, the Urdu decimal separator is
// the same dot and the Urdu thousands separator the same comma.
// Invisible bidi/joiner marks ride along on pasted text and name
// nothing, so they are dropped before any reading.
function foldTypedDigits(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',');
}

// A plain figure only: a finite number, or a plain decimal string
// (grouping commas allowed) naming one. Anything else — null,
// blank, boolean, an array wrapping a figure, an object whose
// valueOf names one, hex or exponent text — is "not a number",
// never a figure somebody recorded.
function plainFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldTypedDigits(value).trim();
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text) && !/^-?\.\d+$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

// Placeholder spellings name nothing recorded: a dash, N/A, null
// and friends are empty, never a label, an id, or a reason.
function isPlaceholderText(value) {
  if (typeof value !== 'string') return true;
  const text = foldTypedDigits(value).trim().toLowerCase().replace(/\s+/g, ' ');
  return ['', '-', '--', '---', '...', '?', '\u2013', '\u2014', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'none', 'not set', 'not-set', 'unknown', 'tbd', 'unassigned'].includes(text);
}

function cleanLabel(value) {
  return typeof value === 'string'
    ? foldTypedDigits(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().replace(/\s+/g, ' ')
    : '';
}

// A damaged record may throw on a plain field read; a throwing read
// is a missing field, never a crash on the collection card. Fields
// are read one by one — spreading the record would run every getter
// it carries, including ones this card never shows.
function safeField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}


/**
 * The customer's monthly package figure in rupees, or null when the
 * customer has no priced package. Non-object input is null.
 */
export function qc3MonthlyPackage(source, catalogue) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const rawSpeed = safeField(source, 'packageSpeed');
  const packageName = isPlaceholderText(rawSpeed) ? '' : cleanLabel(rawSpeed);
  const selling = plainFigure(safeField(source, 'monthlySellingAmount'));
  return packagePriceForCustomer(
    { packageSpeed: packageName, monthlySellingAmount: selling !== null && selling > 0 ? selling : null },
    catalogue,
  );
}

// The card subtitle names the package the operator sells, not the
// catalogue id a record may carry: an id spelling resolves to its
// catalogue label, a label spelling stays as recorded.
function qc3PackageDisplayName(rawSpeed, catalogue) {
  if (isPlaceholderText(rawSpeed)) return '';
  const recorded = cleanLabel(rawSpeed);
  if (!Array.isArray(catalogue)) return recorded;
  const key = recorded.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const entry of catalogue) {
    if (!entry || typeof entry !== 'object') continue;
    const entryId = cleanLabel(safeField(entry, 'id'));
    if (entryId && entryId.toLowerCase().replace(/[^a-z0-9]/g, '') === key) {
      const label = cleanLabel(safeField(entry, 'label'));
      if (label && !isPlaceholderText(label)) return label;
    }
  }
  return recorded;
}

/**
 * One object per customer card: the monthly package figure, the
 * tel: link for the recorded phone, and the maps URL for the recorded
 * GPS pin. Each field is null when its data is missing — the
 * renderers show the honest disabled / em-dash state, never a guess.
 * QC Modal Fix: the package NAME too (the customer's own
 * packageSpeed label, '' when none is recorded) — the picker card
 * subtitle reads "Mohalla • Package Name", so the name comes from
 * the same once-computed entry as the figure, never re-derived at
 * render time. A missing name is '', never a guessed package.
 */
export function qc3CardActions(source, catalogue) {
  const customer = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
  const rawPhone = safeField(customer, 'phone');
  const phone = typeof rawPhone === 'string' || typeof rawPhone === 'number'
    ? foldTypedDigits(String(rawPhone))
    : rawPhone;
  const target = contactActionTargets(phone);
  // A three-digit fragment is not a diallable number, a placeholder
  // number (one digit repeated, an all-zero subscriber part) dials
  // nobody, and no real number carries more than fifteen digits:
  // the card shows the disabled Call state instead of a tel: link
  // to nowhere.
  const telDigits = target ? target.tel.replace(/\D/g, '') : '';
  const subscriber = telDigits.replace(/^(?:923|03|92|0)/, '');
  const placeholderPhone = /^(\d)\1+$/.test(telDigits) || /^(\d)\1+$/.test(subscriber);
  const diallable = target && telDigits.length >= 10 && telDigits.length <= 15 && !placeholderPhone
    ? target.tel : null;
  // The pin fields pass through as recorded (a leading + and the
  // lat/lng fallback spellings are the pin helper's own reading);
  // only the fields the helper reads are handed over.
  const pin = {
    gpsLat: safeField(customer, 'gpsLat'),
    gpsLng: safeField(customer, 'gpsLng'),
    lat: safeField(customer, 'lat'),
    lng: safeField(customer, 'lng'),
  };
  const lat = plainFigure(pin.gpsLat) ?? plainFigure(pin.lat);
  const lng = plainFigure(pin.gpsLng) ?? plainFigure(pin.lng);
  // A 0,0 pin is the placeholder every unset GPS field defaults to,
  // never a place in the Atlantic the operator should navigate to —
  // whichever field spelling carried the zeros.
  const mapsUrl = lat === 0 && lng === 0 ? null : googleMapsUrl(pin);
  return {
    monthlyPackage: qc3MonthlyPackage(customer, catalogue),
    packageName: qc3PackageDisplayName(safeField(customer, 'packageSpeed'), catalogue),
    callHref: diallable,
    mapsUrl,
  };
}
