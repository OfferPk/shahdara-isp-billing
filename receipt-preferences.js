/**
 * receipt-preferences.js — SISP-91: Per-Customer Receipt Language &
 * Channel Preference.
 *
 * A customer may carry two OPTIONAL receipt preferences on the record:
 *
 *   preferredReceiptLang:    'urdu' | 'roman' | 'english'
 *   preferredReceiptChannel: 'wa_text' | 'wa_png' | 'sms' | 'thermal_58'
 *
 * Both default to null (unset) — a customer without a saved preference
 * gets exactly the pre-SISP-91 behaviour everywhere: the bilingual
 * WhatsApp/PNG slips and the English profile draft, in the default
 * action order. A saved preference WINS over the current UI language
 * and over the default channel wherever a receipt is generated (the
 * WhatsApp text drafts, the PNG slip model, the Field Mode receipt
 * card, and the profile receipt actions).
 *
 * SISP-76 composition (ONE mapping, in this module only): SISP-76
 * stored the SMS-first preference as the boolean `prefersSms`. The
 * channel preference generalizes it, and the two are kept in agreement
 * by exactly one rule, applied here:
 *
 *   - an explicit preferredReceiptChannel always wins;
 *   - with no explicit channel, prefersSms === true means 'sms';
 *   - when a profile save SETS an explicit channel, core.js rewrites
 *     prefersSms from it ('sms' -> true, any other channel -> false),
 *     so the legacy SISP-76 readers (customerPrefersSms) never disagree
 *     with the channel a receipt actually used.
 *
 * This module is deliberately dependency-free (no core.js import), so
 * core.js itself can use the sanitizers without an import cycle.
 */

export const RECEIPT_LANGS = Object.freeze(['urdu', 'roman', 'english']);
export const RECEIPT_CHANNELS = Object.freeze(['wa_text', 'wa_png', 'sms', 'thermal_58']);

// A stored value may carry stray spaces or invisible bidi/zero-width
// marks from an import or a paste; those are not part of the choice.
// Tatweel (U+0640), the Arabic letter mark (U+061C) and bidi isolates
// (U+2066-U+2069) are decoration too, and fullwidth spellings fold to
// ASCII. Case is NOT folded: 'URDU' stays corrupt, exactly as pinned.
function cleanStored(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u061c\u0640\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .trim();
}

// Short language codes an imported record may carry.
const LANG_CODES = Object.freeze({
  ur: 'urdu', urd: 'urdu', 'ur-pk': 'urdu', nastaliq: 'urdu',
  'urdu-script': 'urdu', urdu_script: 'urdu', en: 'english', eng: 'english',
});

/** Stored language preference, or null when unset/corrupt. */
export function sanitizeReceiptLang(value) {
  const clean = cleanStored(value);
  if (RECEIPT_LANGS.includes(clean)) return clean;
  return Object.prototype.hasOwnProperty.call(LANG_CODES, clean) ? LANG_CODES[clean] : null;
}

/** Stored channel preference, or null when unset/corrupt. */
export function sanitizeReceiptChannel(value) {
  // Separator spellings ('wa-png', 'wa text', 'wa/png', 'wa__png',
  // '_wa_png', 'thermal-58', 'thermal58', 'thermal 58mm') name the same
  // channel; anything else stays corrupt ('thermal-80' included).
  const clean = cleanStored(value)
    .replace(/[\s./-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^thermal_?58(?:mm)?$/, 'thermal_58');
  return RECEIPT_CHANNELS.includes(clean) ? clean : null;
}

// A damaged record may throw on read; a preference read never crashes
// the counter — it reads as unset.
function readField(customer, field) {
  try {
    return customer && typeof customer === 'object' ? customer[field] : undefined;
  } catch {
    return undefined;
  }
}

// Legacy flag spellings from imports: true, 1, 'true', 'yes', '1', 'y'
// and 'on' mean yes (invisible marks around the word are decoration);
// a written 'false'/'no'/'off'/0 never does.
function flagIsYes(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', '1', 'y', 'on'].includes(cleanStored(value).toLowerCase());
}

/** The customer's saved receipt language ('urdu'|'roman'|'english'|null). */
export function receiptLangPreference(customer) {
  return sanitizeReceiptLang(readField(customer, 'preferredReceiptLang'));
}

/**
 * The customer's effective receipt channel — THE SISP-76 mapping:
 * explicit channel first, else the legacy prefersSms flag means 'sms',
 * else null (no preference; callers keep their default order).
 */
export function receiptChannelPreference(customer) {
  const channel = sanitizeReceiptChannel(readField(customer, 'preferredReceiptChannel'));
  if (channel) return channel;
  return flagIsYes(readField(customer, 'prefersSms')) ? 'sms' : null;
}

/**
 * prefersSms value implied by a channel choice: 'sms' -> true, any
 * other explicit channel -> false, no channel -> the fallback stands.
 * core.js applies this on profile saves that set a channel, so the
 * stored boolean and the stored channel can never disagree.
 */
export function prefersSmsForChannel(channel, fallbackPrefersSms = false) {
  const clean = sanitizeReceiptChannel(channel);
  if (clean) return clean === 'sms';
  return flagIsYes(fallbackPrefersSms);
}
