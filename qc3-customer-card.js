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
  return ['', '-', '--', '\u2013', '\u2014', 'n/a', 'na', 'null', 'undefined', 'none', 'not set'].includes(text);
}

function cleanLabel(value) {
  return typeof value === 'string' ? foldTypedDigits(value).trim().replace(/\s+/g, ' ') : '';
}


/**
 * The customer's monthly package figure in rupees, or null when the
 * customer has no priced package. Non-object input is null.
 */
export function qc3MonthlyPackage(source, catalogue) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const packageName = isPlaceholderText(source.packageSpeed) ? '' : cleanLabel(source.packageSpeed);
  const selling = plainFigure(source.monthlySellingAmount);
  return packagePriceForCustomer(
    { ...source, packageSpeed: packageName, monthlySellingAmount: selling !== null && selling > 0 ? selling : null },
    catalogue,
  );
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
  const phone = typeof customer.phone === 'string' || typeof customer.phone === 'number'
    ? foldTypedDigits(String(customer.phone))
    : customer.phone;
  const target = contactActionTargets(phone);
  // A three-digit fragment is not a diallable number: the card
  // shows the disabled Call state instead of a tel: link to nowhere.
  const diallable = target && target.tel.replace(/\D/g, '').length >= 10 ? target.tel : null;
  const lat = typeof customer.gpsLat === 'string' ? plainFigure(customer.gpsLat) : customer.gpsLat;
  const lng = typeof customer.gpsLng === 'string' ? plainFigure(customer.gpsLng) : customer.gpsLng;
  // A 0,0 pin is the placeholder every unset GPS field defaults to,
  // never a place in the Atlantic the operator should navigate to.
  const mapsUrl = lat === 0 && lng === 0 ? null : googleMapsUrl({ ...customer, gpsLat: lat, gpsLng: lng });
  return {
    monthlyPackage: qc3MonthlyPackage(customer, catalogue),
    packageName: isPlaceholderText(customer.packageSpeed) ? '' : cleanLabel(customer.packageSpeed),
    callHref: diallable,
    mapsUrl,
  };
}
