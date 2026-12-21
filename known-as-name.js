/**
 * known-as-name.js — Plan 355: customer known-as / nickname, shown beside
 * the formal name.
 *
 * The record already carries the names the mohalla actually uses — a
 * father / reference name and a short nickname list, both editable on the
 * profile — but until now they only ever appeared buried in the profile's
 * contact group and in search matching, never beside the formal name.
 * This module only derives the one display string from those existing
 * fields: the father / reference name first (the "son of" name the
 * collector asks for at the door), else the first nickname. It adds no
 * field, no store, and no record: it renames nothing, changes no billing
 * name, and never touches a bill, a payment, or any other customer field.
 *
 * Pure and import-free: plain strings in, plain strings out. Callers do
 * the escaping and the label translation. A record with neither field
 * yields '' so the caller shows only the formal name.
 */

// i18n keys for the beside-name label — the app already owns both strings
// ("Father / reference" and "Also known as"), so no new key is needed.
export const KNOWN_AS_FATHER_LABEL_KEY = 'fas_field_father';
export const KNOWN_AS_ALIAS_LABEL_KEY = 'fas_field_aliases';

// Display caps mirror the save-time caps of the two source fields, so a
// legacy record that was never re-saved still renders within bounds.
export const KNOWN_AS_FATHER_MAX_LENGTH = 100;
export const KNOWN_AS_ALIAS_MAX_LENGTH = 40;

/**
 * First usable nickname from the record's nickname list. Accepts the
 * stored array form or the profile form's comma-separated string form;
 * trims each entry, drops empties, caps each at 40 characters.
 *
 * @param {Object} customer
 * @returns {string} '' when the record carries no nickname.
 */
const stripControls = (value) => String(value)
  .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
  // Bidi isolates / arabic letter mark / word joiner variants too:
  // invisible direction controls never belong in a display name.
  .replace(/[\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF\u00AD]/g, '');
// Imported placeholder text is not a name: a father recorded as
// "N/A" / "unknown" / Urdu "namaloom" must fall through to the
// nickname instead of being shown beside the formal name.
const PLACEHOLDER_NAMES = new Set(['na', 'unknown', 'none', 'null',
  'undefined', 'notavailable', 'nofather', 'fatherunknown', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const placeholderKey = (value) => value.normalize('NFKC').toLocaleLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '');
// Compound placeholders ("Unknown Father", "Mr. Unknown", Urdu
// "namaloom walid") are the same imported blank with a label word.
const isPlaceholderName = (value) => {
  const key = placeholderKey(value);
  // Compound placeholder ("unknown / n/a", Urdu pair too): every
  // separated part is itself a placeholder, unlike a real compound
  // name ("Aslam / Raza") which stays.
  const parts = String(value).replace(/\bn\s*\/\s*a\b/gi, 'na').split(/[/|\\,;]+/).map((part) => placeholderKey(part)).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDER_NAMES.has(part)
    || /^(mr|father|name|person)?unknown(father|name|person)?$/.test(part))) return true;
  return PLACEHOLDER_NAMES.has(key)
    || /^(mr|father|name|person)?unknown(father|name|person)?$/.test(key)
    || /^(\u0648\u0627\u0644\u062f)?\u0646\u0627\u0645\u0639\u0644\u0648\u0645(\u0648\u0627\u0644\u062f)?$/.test(key);
};
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const safeGet = (record, key) => { try { return record[key]; } catch { return undefined; } };
// Folded form for identity comparison (same-as-formal check).
// Punctuation, tatweel/diacritics and Urdu/Arabic keyboard variants
// (yeh/kaf/teh-marbuta) do not make a different name.
const foldForCompare = (value) => stripControls(value).normalize('NFKC')
  .replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
  .replace(/\u0629/g, '\u06C1').replace(/[\u0640\u064B-\u0652\u0670]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/\s+/g, ' ').trim().toLocaleLowerCase();
// One cleaned display name, or '' when the value is not a name at all:
// numbers/booleans/objects, a bare phone-like digit string, and
// zero-width-only text are never shown beside the formal name.
function cleanName(value, maxLength) {
  if (typeof value !== 'string') return '';
  // Wrapping quotes/brackets and stray edge punctuation from a
  // brought-in record are not part of the display name.
  const cleaned = stripControls(value).replace(/[\s\u00A0]+/g, ' ').trim()
    .replace(/^[\s"'‘’“”«»()[\]{}<>,;:|/\\\-–—]+/, '')
    .replace(/[\s"'‘’“”«»()[\]{}<>,;:|/\\\-–—]+$/, '').trim();
  if (!cleaned || isPlaceholderName(cleaned)) return '';
  // An email / web address typed into the father field is a contact,
  // never a name to show beside the formal name.
  if (/@|https?:|www\./i.test(cleaned)) return '';
  // Punctuation-only / combining-marks-only text renders as nothing
  // meaningful beside the formal name.
  if (!/\p{L}/u.test(cleaned)) return '';
  // Phone-like values in fullwidth or Urdu/Arabic digits are still
  // phone numbers, never a father name.
  const digitFolded = cleaned.normalize('NFKC')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0));
  if (/^[\d+\-()\s]+$/.test(digitFolded)) return '';
  // A long digit run embedded with a label word is an id/phone-like
  // value ("35202-1234567-1 Fake"), not a father name.
  if (/\d[\d\s-]{8,}\d/.test(digitFolded)) return '';
  // Cap by code point so an emoji/combining pair is never split into
  // a lone surrogate at the boundary.
  return [...cleaned].slice(0, maxLength).join('').trim();
}

function firstNickname(customer, formalFold = '') {
  const raw = safeGet(customer, 'searchAliases');
  const list = Array.isArray(raw)
    ? raw
    : (typeof raw === 'string' ? raw.split(/[,;،؛\n\r\t/|•·｜；，]+/) : []);
  for (let index = 0; index < list.length; index += 1) {
    // A damaged entry (throwing index getter) is skipped, never
    // allowed to break the whole list row.
    let entry;
    try { entry = list[index]; } catch { continue; }
    const cleaned = cleanName(entry, KNOWN_AS_ALIAS_MAX_LENGTH);
    // A nickname identical to the formal name adds nothing beside it.
    if (cleaned && foldForCompare(cleaned) !== formalFold) return cleaned;
  }
  return '';
}

/**
 * The known-as name to show beside the formal name: the father /
 * reference name when the record has one, else the first nickname,
 * else ''.
 *
 * @param {Object} customer
 * @returns {string}
 */
export function knownAsNameFor(customer) {
  if (!isRecord(customer)) return '';
  const formalFold = foldForCompare(cleanName(safeGet(customer, 'name'), 500));
  const father = cleanName(safeGet(customer, 'fatherOrReferenceName'), KNOWN_AS_FATHER_MAX_LENGTH);
  if (father && foldForCompare(father) !== formalFold) return father;
  return firstNickname(customer, formalFold);
}

/**
 * The i18n key for the beside-name label matching knownAsNameFor:
 * the father label when the name came from the father / reference
 * field, the "also known as" label when it came from a nickname,
 * '' when there is no known-as name at all.
 *
 * @param {Object} customer
 * @returns {string}
 */
export function knownAsLabelKeyFor(customer) {
  // Same cleaned check as knownAsNameFor, so the label never points at
  // a father name that was actually dropped as unusable.
  if (!isRecord(customer)) return '';
  const formalFold = foldForCompare(cleanName(safeGet(customer, 'name'), 500));
  const father = cleanName(safeGet(customer, 'fatherOrReferenceName'), KNOWN_AS_FATHER_MAX_LENGTH);
  if (father && foldForCompare(father) !== formalFold) return KNOWN_AS_FATHER_LABEL_KEY;
  if (firstNickname(customer, formalFold)) return KNOWN_AS_ALIAS_LABEL_KEY;
  return '';
}

/**
 * Whether the record carries any known-as name to show.
 *
 * @param {Object} customer
 * @returns {boolean}
 */
export function hasKnownAsName(customer) {
  return knownAsNameFor(customer) !== '';
}
