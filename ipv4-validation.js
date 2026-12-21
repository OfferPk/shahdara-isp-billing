/* ipv4-validation.js — strict IPv4 validation for the profile's static
 * IP field (Polish #28 Phase E, Req 8). Pure and import-free: no DOM,
 * no state, no network — the same shape as mac-oui-lookup.js.
 *
 * A valid address is exactly four dot-separated parts, digits only,
 * each 0–255, with no leading zeros except a lone "0" (so 192.168.01.1
 * is a typo, not an address). IPv6 is out of scope (design Q7): the
 * field's maxlength (45) would fit it, but the RouterOS queue target
 * this field feeds is IPv4-only.
 *
 * The live-hint state mirrors the phone/CNIC validators
 * (form-validation.js): empty / valid / partial-tip (still typable
 * into a valid address) / malformed-invalid (cannot become valid by
 * typing more). The hint never blocks anything — only the save-time
 * check in updateCustomerProfile refuses an invalid value.
 */
const DIGIT_BLOCKS_IP = [0x0966,0x09E6,0x0A66,0x0AE6,0x0B66,0x0BE6,0x0C66,0x0CE6,0x0D66,0x0E50,0x17E0,0x1810,0x1946,0x19D0,0x1A80,0x1A90,0x1B50,0x1BB0,0x1C40,0x1C50,0xA620,0xA8D0,0xA900,0xA9D0,0xA9F0,0xAA50,0xABF0];
function foldScriptDigits_IP(value) {
  return String(value).replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u17E0-\u17E9\u1810-\u1819\u1946-\u194F\u19D0-\u19D9\u1A80-\u1A89\u1A90-\u1A99\u1B50-\u1B59\u1BB0-\u1BB9\u1C40-\u1C49\u1C50-\u1C59\uA620-\uA629\uA8D0-\uA8D9\uA900-\uA909\uA9D0-\uA9D9\uA9F0-\uA9F9\uAA50-\uAA59\uABF0-\uABF9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    for (const base of DIGIT_BLOCKS_IP) if (code >= base && code <= base + 9) return String(code - base);
    return ch;
  });
}
function foldDigits(value) {
  return foldScriptDigits_IP(String(value))
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}
const PLACEHOLDERS = new Set(['', 'notset', 'na', 'unknown', 'none', 'null', 'undefined', 'pending', 'tbd', 'nil',
  'notsetyet', 'tobeconfirmed', 'yettobeconfirmed', 'pendingverification', 'noip', 'nodata', 'notrecorded',
  'notavailable', 'unavailable', 'missing', 'blank', 'empty', 'tbc', 'unknownyet']);

function placeholderKey(value) {
  return foldDigits(String(value).replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD\u0640\u061C\u061D\u034F\u180E\uFE00-\uFE0F]/g, ''))
    .toLowerCase().replace(/[\s._\-\u2013\u2014\u2026/()[\]{}<>!?:;,'\u201C\u201D\u2018\u2019*#+|\\]+/g, '');
}

function cleanIpv4(value) {
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD\u0640\u061C\u061D\u034F\u180E\uFE00-\uFE0F]/g, ''))
    .replace(/[\u3002\uFF0E\uFF61\u066B\u2024\u00B7\u30FB\uFF65,]/g, '.')
    .trim()
    .replace(/^(?:ip(?:\s*address)?|static\s*ip)\s*[:=\-]\s*/i, '')
    .replace(/^[\[(]\s*(.*?)\s*[\])]$/, '$1')
    .replace(/[.,;]+$/, '')
    .replace(/\s*\.\s*/g, '.');
  return cleaned;
}

export function isValidIpv4(value) {
  const raw = cleanIpv4(value);
  if (!raw || raw === '0.0.0.0' || raw === '255.255.255.255') return false;
  const parts = raw.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^(0|[1-9][0-9]*)$/.test(part) && Number(part) <= 255);
}

export function ipv4HintState(value) {
  if (value === null || value === undefined) return { empty: true, valid: false, tip: false };
  const raw = cleanIpv4(value);
  if (raw === null) return { empty: false, valid: false, tip: false };
  if (PLACEHOLDERS.has(placeholderKey(raw)) || raw === '0.0.0.0' || raw === '255.255.255.255') return { empty: true, valid: false, tip: false };
  if (isValidIpv4(raw)) return { empty: false, valid: true, tip: false };
  // Partial: only digits and dots, at most four parts, every complete
  // octet in range with no leading zero, and an empty part only as the
  // trailing part (typing more can finish it; a hole in the middle or
  // a leading dot can never become valid by appending).
  if (/^[0-9.]+$/.test(raw)) {
    const parts = raw.split('.');
    const appendable = parts.length <= 4 && parts.every((part, index) => (
      part === ''
        ? index === parts.length - 1 && index > 0
        : /^(0|[1-9][0-9]*)$/.test(part) && Number(part) <= 255
    ));
    if (appendable) return { empty: false, valid: false, tip: true };
  }
  return { empty: false, valid: false, tip: false };
}
