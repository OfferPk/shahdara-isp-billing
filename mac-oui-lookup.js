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

const DIGIT_BLOCKS_MAC = [0x0966,0x09E6,0x0A66,0x0AE6,0x0B66,0x0BE6,0x0C66,0x0CE6,0x0D66,0x0E50,0x17E0,0x1810,0x1946,0x19D0,0x1A80,0x1A90,0x1B50,0x1BB0,0x1C40,0x1C50,0xA620,0xA8D0,0xA900,0xA9D0,0xA9F0,0xAA50,0xABF0];
function foldScriptDigits_MAC(value) {
  return String(value).replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u17E0-\u17E9\u1810-\u1819\u1946-\u194F\u19D0-\u19D9\u1A80-\u1A89\u1A90-\u1A99\u1B50-\u1B59\u1BB0-\u1BB9\u1C40-\u1C49\u1C50-\u1C59\uA620-\uA629\uA8D0-\uA8D9\uA900-\uA909\uA9D0-\uA9D9\uA9F0-\uA9F9\uAA50-\uAA59\uABF0-\uABF9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    for (const base of DIGIT_BLOCKS_MAC) if (code >= base && code <= base + 9) return String(code - base);
    return ch;
  });
}
function foldDigits(value) {
  return foldScriptDigits_MAC(String(value))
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
  const raw = foldDigits(value.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD\u0640\u061C\u061D\u034F\u180E\uFE00-\uFE0F]/g, ''))
    .replace(/\uFF1A/g, ':').replace(/[\uFF0D\u2010-\u2015\u2212\uFE58\uFE63]/g, '-')
    .replace(/[\uFF0E\u2024\u00B7\u30FB\uFF65]/g, '.').replace(/\u061B/g, ';')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:mac(?:\s*address)?)\s*[:=\-]\s*/i, '')
    .replace(/^[\[(]\s*(.*?)\s*[\])]$/, '$1')
    .replace(/[.,;]+$/, '');
  if (!raw) return null;
  if (/^[0-9A-Fa-f]+$/.test(raw)) return raw.length <= 12 ? raw.toUpperCase() : null;
  const separators = [...new Set(raw.replace(/[0-9A-Fa-f]/g, ''))];
  if (separators.length !== 1) return null;
  const separator = separators[0];
  if (![':', '-', '.', ' ', ',', '/', '_', ';'].includes(separator)) return null;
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

// A multicast address (odd first octet) is a group address, never one
// router's device MAC, so it never reads as a complete address.
function isMulticastMacHex(hex) {
  return hex.length >= 2 && parseInt(hex.slice(0, 2), 16) % 2 === 1;
}

/** True only for a complete 48-bit MAC (exactly 12 hex digits). */
export function isFullMacAddress(value) {
  const hex = normalizeMacHex(value);
  return hex !== null && hex.length === 12 && !isPlaceholderMacHex(hex) && !isMulticastMacHex(hex);
}

/** The 3-octet OUI prefix (6 uppercase hex chars) of a full MAC, else null. */
export function macOuiPrefix(value) {
  const hex = normalizeMacHex(value);
  return hex !== null && hex.length === 12 && !isPlaceholderMacHex(hex) && !isMulticastMacHex(hex) ? hex.slice(0, 6) : null;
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
