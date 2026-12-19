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
function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}
const PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'n/a', 'na', '-', '--', 'unknown', 'none', 'null', 'undefined']);

function cleanIpv4(value) {
  if (typeof value !== 'string') return null;
  return foldDigits(value.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g, ''))
    .replace(/[\u3002\uFF0E\uFF61\u066B]/g, '.')
    .trim();
}

export function isValidIpv4(value) {
  const raw = cleanIpv4(value);
  if (!raw) return false;
  const parts = raw.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^(0|[1-9][0-9]*)$/.test(part) && Number(part) <= 255);
}

export function ipv4HintState(value) {
  if (value === null || value === undefined) return { empty: true, valid: false, tip: false };
  const raw = cleanIpv4(value);
  if (raw === null) return { empty: false, valid: false, tip: false };
  if (PLACEHOLDERS.has(raw.toLowerCase())) return { empty: true, valid: false, tip: false };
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
