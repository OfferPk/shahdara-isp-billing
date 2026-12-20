// SISP-113: 100% offline MAC address OUI vendor lookup + randomized-MAC
// guard. Pure and import-free: no network fetch of any vendor database,
// ever — the table below is a small curated subset of well-known IEEE
// MA-L (OUI) assignments for the CPE/router brands this ISP actually
// installs. It is public vendor reference data, NOT customer data.
//
// An OUI match is only ever a display hint: an unknown prefix shows
// nothing (no guessed vendor), a known prefix never blocks or changes
// saving, and the stored MAC is never rewritten.
//
// MAC normalization: this module keeps its own scoped bare-hex
// normalizer (normalizeMacHex) even though SISP-74 has since landed
// core.js normalizeIdentityValue. The two are NOT interchangeable:
// normalizeIdentityValue is a lenient dedup canonicalizer (it strips
// every non-hex character, so garbage silently vanishes), while this
// module's contract is strict validation — any non-hex character makes
// the value malformed (null), so a mistyped MAC can never be treated
// as a valid full MAC or matched to a vendor. The scoped normalizer is
// genuinely MAC-format-specific, so it stays; the shared helper is
// neither renamed nor duplicated for identity purposes.

const VENDOR_OUI_PREFIXES = Object.freeze({
  Tenda: ['C83A35'],
  'TP-Link': [
    '10FEED', '14CC20', '14CF92', '14E6E4', '50C7BF', '98DED0',
    'AC84C6', 'C025E9', 'EC086B', 'F4EC38', 'F4F26D', 'F81A67'
  ],
  Huawei: ['00E0FC', '149D09', '14A0F8', '14A51A', '14D11F', '80FB06', '884477', 'F823B2'],
  ZTE: ['D0154A'],
  FiberHome: [
    '0C8447', '1077B0', '1088CE', '10DC4A', '142233', '14E9B2',
    '185282', 'D041C9', 'F4573E', 'F84D33'
  ],
  Mercusys: ['386B1C', 'C0252F', 'C0A5DD', 'C8E7D8'],
  MikroTik: ['000C42', '4C5E0C', '48A98A', '64D154', 'CC2DE0', 'DC2C6E', 'E48D8C']
});

// Flat prefix -> vendor lookup, built once from the table above.
export const MAC_OUI_VENDORS = Object.freeze(Object.fromEntries(
  Object.entries(VENDOR_OUI_PREFIXES).flatMap(([vendor, prefixes]) => prefixes.map((prefix) => [prefix, vendor]))
));

// Second hex digit of the first octet when the locally-administered
// (U/L) bit is set on a unicast address: 2, 6, A or E.
const RANDOMIZED_SECOND_DIGITS = new Set(['2', '6', 'A', 'E']);

function foldDigits(value) {
  return String(value)
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

/**
 * Bare-hex MAC normalization: accepts colon, hyphen, dot or bare-hex
 * input in any case and returns the uppercase hex digits, or null when
 * the value is empty or contains anything that is not hex/separators.
 * Separator placement is part of the format: colon/hyphen/space pairs
 * (2-hex groups), Cisco dot quads (4-hex groups) or bare hex — mixed,
 * doubled, leading or irregularly grouped separators are malformed.
 * While typing (fewer than 12 digits) the last group may be short and
 * one trailing separator may stand; a complete address may not.
 */
export function normalizeMacHex(value) {
  if (typeof value !== 'string') return null;
  const raw = foldDigits(value.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD\u0640\u061C]/g, ''))
    .replace(/\uFF1A/g, ':').replace(/[\uFF0D\u2010-\u2015\u2212]/g, '-').replace(/[\uFF0E\u2024]/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return null;
  if (/^[0-9A-Fa-f]+$/.test(raw)) return raw.length <= 12 ? raw.toUpperCase() : null;
  const separators = [...new Set(raw.replace(/[0-9A-Fa-f]/g, ''))];
  if (separators.length !== 1) return null;
  const separator = separators[0];
  if (![':', '-', '.', ' '].includes(separator)) return null;
  const groupSize = separator === '.' ? 4 : 2;
  const groups = raw.split(separator);
  const hexLength = groups.join('').length;
  if (hexLength > 12) return null;
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    const last = index === groups.length - 1;
    if (!/^[0-9A-Fa-f]*$/.test(group)) return null;
    if (last && group === '') {
      // One trailing separator only while still typing.
      if (hexLength === 0 || hexLength >= 12) return null;
    } else if (last && hexLength < 12) {
      if (group.length < 1 || group.length > groupSize) return null;
    } else if (group.length !== groupSize) {
      return null;
    }
  }
  const hex = groups.join('');
  return hex ? hex.toUpperCase() : null;
}

// The all-zero and broadcast addresses are placeholders, never a
// router's factory MAC, so they never read as a complete address.
function isPlaceholderMacHex(hex) {
  return hex === '000000000000' || hex === 'FFFFFFFFFFFF';
}

/** True only for a complete 48-bit MAC (exactly 12 hex digits). */
export function isFullMacAddress(value) {
  const hex = normalizeMacHex(value);
  return hex !== null && hex.length === 12 && !isPlaceholderMacHex(hex);
}

/** The 3-octet OUI prefix (6 uppercase hex chars) of a full MAC, else null. */
export function macOuiPrefix(value) {
  const hex = normalizeMacHex(value);
  return hex !== null && hex.length === 12 && !isPlaceholderMacHex(hex) ? hex.slice(0, 6) : null;
}

/**
 * Vendor name for a full MAC's OUI, or null when the prefix is not in
 * the offline table (unknown OUIs are never guessed). Partial or
 * malformed input also returns null.
 */
export function macOuiVendor(value) {
  const prefix = macOuiPrefix(value);
  return prefix === null ? null : (MAC_OUI_VENDORS[prefix] ?? null);
}

/**
 * True when the first octet carries the locally-administered bit
 * (second hex digit 2/6/A/E) — the mark of a phone's randomized MAC
 * rather than a factory router MAC. Needs only the first octet, so it
 * can warn while the address is still being typed; malformed input is
 * false, never a throw.
 */
export function isRandomizedMac(value) {
  const hex = normalizeMacHex(value);
  return hex !== null && hex.length >= 2 && RANDOMIZED_SECOND_DIGITS.has(hex[1]);
}

/** Combined lookup for UI surfaces: { vendor, randomized, prefix }. */
export function macOuiLookup(value) {
  return {
    vendor: macOuiVendor(value),
    randomized: isRandomizedMac(value),
    prefix: macOuiPrefix(value)
  };
}
