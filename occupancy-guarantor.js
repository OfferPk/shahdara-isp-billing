// SISP-143: Tenant (کرائے دار) vs. Homeowner Tag & Guarantor/Deposit Guard.
//
// Three optional fields ride the customer record:
//   residenceType            'owner' | 'tenant' | 'commercial_shop'
//   landlordOrGuarantorName  free text (single line, max 100 chars)
//   landlordPhone            free text (single line, max 40 chars)
// All three are absent-by-default: legacy records carry none of them and
// behave exactly as before (no migration). Sanitizers here are the single
// reading point — any value that is not exactly one of the enum values
// (residenceType) normalizes to '' (not recorded), and the text fields
// are trimmed, flattened to a single line and length-capped, mirroring
// the SISP-19 custody sanitizers in hardware-custody.js. Junk in storage
// or in a backup therefore degrades to "not recorded", never to a crash
// and never to invented data.
//
// The guard is a pure derivation: a TENANT holding ISP-owned hardware
// (SISP-19 custody) with NO security deposit recorded is a deposit risk
// — the ISP's router/ONU can walk away with the tenant. Owner and
// commercial customers with the same hardware and no deposit do NOT
// warn (the rule is tenant-specific by design), and a tenant who has
// paid any deposit does not warn either. The warning is display-only;
// nothing in this module writes state or blocks any flow.
import { CUSTODY_OWNERSHIP_ISP_OWNED, normalizeCustodyFields } from './hardware-custody.js';

export const RESIDENCE_TYPES = Object.freeze(['owner', 'tenant', 'commercial_shop']);
export const LANDLORD_NAME_MAX_LENGTH = 100;
export const LANDLORD_PHONE_MAX_LENGTH = 40;

// Control and bidi-override characters in a stored name/phone can
// spoof how the guarantor reads on screen; they are stripped, a
// tab reads as a space, and the cap counts code points so it can
// never split a surrogate pair. Urdu ZWNJ/ZWJ are kept.
const singleLine = (value, maxLength) => Array.from(
  String(value ?? '')
    .replace(/[\r\n\u2028\u2029\t]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
).slice(0, maxLength).join('').trim();

// A guarantor phone typed with Urdu digits dials as ASCII digits.
const foldDigits = (value) => value.replace(/[٠-٩۰-۹]/g, (ch) => {
  const code = ch.codePointAt(0);
  return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
});

/** Enum reader: only the exact stored values count; anything else is absent. */
export function sanitizeResidenceType(value) {
  return RESIDENCE_TYPES.includes(value) ? value : '';
}

export function sanitizeLandlordOrGuarantorName(value) {
  return typeof value === 'string' ? singleLine(value, LANDLORD_NAME_MAX_LENGTH) : '';
}

export function sanitizeLandlordPhone(value) {
  return typeof value === 'string' ? foldDigits(singleLine(value, LANDLORD_PHONE_MAX_LENGTH)) : '';
}

/** Safe occupancy fields for any customer, old or new. Never throws. */
export function normalizeOccupancyFields(customer = {}) {
  const source = customer && typeof customer === 'object' ? customer : {};
  return {
    residenceType: sanitizeResidenceType(source.residenceType),
    landlordOrGuarantorName: sanitizeLandlordOrGuarantorName(source.landlordOrGuarantorName),
    landlordPhone: sanitizeLandlordPhone(source.landlordPhone)
  };
}

/** True when at least one occupancy/guarantor field is actually recorded. */
export function hasOccupancyRecord(customer = {}) {
  const fields = normalizeOccupancyFields(customer);
  return Boolean(fields.residenceType || fields.landlordOrGuarantorName || fields.landlordPhone);
}

/** True when the customer holds any ISP-owned custody hardware (SISP-19). */
export function holdsIspOwnedHardware(customer = {}) {
  const custody = normalizeCustodyFields(customer);
  return custody.routerOwnership === CUSTODY_OWNERSHIP_ISP_OWNED
    || custody.mediaConverterOwnership === CUSTODY_OWNERSHIP_ISP_OWNED;
}

/**
 * The deposit guard: tenant + ISP-owned hardware + no security deposit.
 * securityDeposit is read as a plain recorded figure, so an absent,
 * zero or unreadable deposit all count as "no deposit"; any positive
 * recorded deposit clears the risk.
 */
// The deposit figure as recorded: a plain decimal (Urdu digits
// fold, thousands commas as typed are read). A boolean, array or
// other junk is no deposit, never a coerced positive figure.
function recordedDeposit(customer) {
  const value = customer && typeof customer === 'object' ? customer.securityDeposit : undefined;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
  if (typeof value !== 'string') return 0;
  const raw = foldDigits(value).trim();
  if (!/^(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$|^\.\d+$/.test(raw)) return 0;
  const num = Number(raw.replace(/,/g, ''));
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function tenantDepositRisk(customer = {}) {
  if (normalizeOccupancyFields(customer).residenceType !== 'tenant') return false;
  if (!holdsIspOwnedHardware(customer)) return false;
  return !(recordedDeposit(customer) > 0);
}
