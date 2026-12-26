/**
 * Plan 352 — Find customer by partial phone number.
 *
 * A customer calls or visits and gives only part of a phone number, so
 * the profile finder must find them from those digits alone — last
 * digits, middle digits, or the full number, whatever the caller
 * remembers. This module is the digit-normalized phone search behind
 * that finder: it compares digits only, so dashes, spaces, parentheses
 * and a leading plus in the stored number (or in the typed query) never
 * hide a match, and a number stored with the country code still matches
 * a query typed with the leading zero, and the other way round.
 *
 * The search is read-only and stores nothing: it takes the customer
 * list and the typed query from the caller and returns the matching
 * records in name order. It never changes any number and never changes
 * any customer record. A query with fewer than three digits is not a
 * phone search at all — it returns no phone matches, so a one- or
 * two-digit fragment can never drag in half the list.
 *
 * The field-scoped list search and the global search already match
 * phone digits in their own places; this module is the missing piece
 * for the fast customer search sheet, whose phone branch compared the
 * raw stored string and so missed a match whenever the stored and
 * typed formatting differed. The landlord or guarantor phone is
 * deliberately not matched here — it belongs to a different person and
 * the other searches already cover it.
 */

/** Digits only — separators, spaces and "+" are stripped, and
 *  Arabic-Indic digits fold to ASCII, so "٠٣٤١" and "0341" compare
 *  as the same digits. */
// Only real text (or a finite number) carries digits: a boolean,
// list or object value must never join into a number nobody stored.
function textValue(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

export function partialPhoneDigits(value) {
  const folded = textValue(value).normalize('NFKC').replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
  return folded.replace(/\D/g, '');
}

/**
 * The 10 national digits of a Pakistani mobile, or '' when the value
 * is not a Pakistani mobile form. "03012345678", "+92 301 2345678",
 * "00923012345678" and "3012345678" all collapse to "3012345678", so
 * the stored and typed forms meet even when one side carries the
 * country code and the other carries the leading zero.
 */
export function partialPhoneNationalDigits(value) {
  const digits = partialPhoneDigits(value);
  if (!digits) return '';
  let national = '';
  if (digits.startsWith('0092') && digits.length === 14) national = digits.slice(4);
  // The "+92 (0)3..." writing keeps the trunk zero after the
  // country code; it is the same mobile, not a longer number.
  else if (digits.startsWith('00920') && digits.length === 15) national = digits.slice(5);
  else if (digits.startsWith('92') && digits.length === 12) national = digits.slice(2);
  else if (digits.startsWith('920') && digits.length === 13) national = digits.slice(3);
  else if (digits.length === 11 && digits.startsWith('03')) national = digits.slice(1);
  else if (digits.length === 10 && digits.startsWith('3')) national = digits;
  return national.length === 10 && national.startsWith('3') ? national : '';
}

/**
 * The digits of the typed query, or '' when the query carries fewer
 * than three digits — a shorter fragment is never a phone search.
 */
export function partialPhoneQueryDigits(query) {
  const digits = partialPhoneDigits(query);
  return digits.length >= 3 ? digits : '';
}

const normalizedName = (value) => textValue(value).normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

// Archived as stored by older forms: "false"/"no"/0 is live,
// "true"/"yes"/1 is archived, other truthy marks stay hidden.
function archivedFlag(value) {
  if (typeof value === 'string') {
    // Fullwidth spellings, an Urdu-digit zero and a trailing full
    // stop are the same live mark older forms stored.
    const word = value.normalize('NFKC')
      .replace(/[\u00AD\u061C\u200B\u200C\u200D\u2060\uFE00-\uFE0F\uFEFF]/g, '')
      .trim().toLowerCase()
      .replace(/[\u0660\u06F0]/g, '0').replace(/^[\[({]+/, '').replace(/[\])}]+$/, '').trim()
      .replace(/[.\u06D4!,;:]+$/, '');
    if (['', 'false', 'no', 'n', '0'].includes(word)) return false;
    // A compound live mark ('false / no') is still a live record.
    const parts = word.split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/).filter(Boolean);
    if (parts.length > 1 && parts.every((part) => ['false', 'no', 'n', '0'].includes(part))) return false;
    // A zero written with padding or a decimal tail is still zero.
    if (/^[+-]?0+(\.0+)?$/.test(word)) return false;
    return true;
  }
  return Boolean(value);
}

// A placeholder typed instead of a name is not a customer the
// finder may list.
function isPlaceholderName(value) {
  const clean = (text) => textValue(text).normalize('NFKC')
    .replace(/[\u00AD\u061C\u200B\u200C\u200D\u2060\uFE00-\uFE0F\uFEFF]/g, '')
    .trim().toLowerCase()
    .replace(/[.!?\u061F\u06D4,;:]+$/, '').replace(/^[\[({]+/, '').replace(/[\])}]+$/, '').trim()
    .replace(/[.!?\u061F\u06D4,;:]+$/, '');
  const words = ['-', '--', '\u2013', '\u2014', 'n/a', 'na', 'n.a', 'none', 'unknown', 'null', 'nil', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645'];
  const word = clean(value);
  if (words.includes(word)) return true;
  // A compound placeholder ('unknown / n/a', the Urdu pair) is
  // still no name; a real compound stays a name. Only a spaced
  // slash splits, so 'n/a' itself stays one placeholder word.
  const parts = word.split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => words.includes(clean(part)));
}

// The same record under a hash-prefixed or zero-padded numeric id
// is one customer, never two rows.
function canonicalIdKey(value) {
  // "# 001", "+001", "001.", an "ID:"/"No." label and fullwidth
  // hash/digits are the same stored id written another way;
  // matching only, the stored id is never rewritten.
  const id = textValue(value).normalize('NFKC')
    .replace(/[\u00AD\u061C\u200B\u200C\u200D\u2060\uFE00-\uFE0F\uFEFF]/g, '')
    .trim().replace(/^#+\s*/, '')
    .replace(/^(?:id|no\.?)(?:\s*[:#\-]\s*|\s+)/i, '').replace(/^#+\s*/, '')
    .replace(/^\+(?=\d)/, '').replace(/[.\s]+$/, '');
  const numeric = /^0*(\d+)$/.exec(id.replace(/\s+/g, ''));
  return numeric ? numeric[1] : id;
}

// A corrupt record whose field getter throws reads as absent.
function safeField(customer, key) {
  try { return customer[key]; } catch { return undefined; }
}

/**
 * True when the typed query (three or more digits) appears anywhere
 * in the customer's stored phone number — last digits, middle digits,
 * or the full number. Both the raw digit strings and the national
 * forms are compared, so formatting and the 0-versus-92 prefix never
 * hide a match. The customer's own number is checked under both of
 * its field names; a missing number never matches.
 */
export function partialPhoneMatches(customer, query) {
  const digits = partialPhoneQueryDigits(query);
  if (!digits) return false;
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
  const nationalQuery = partialPhoneNationalDigits(query);
  // A typed prefix in another writing of the same mobile: "0300"
  // against a "+92 300..." record, or "+92 300" / "0092 300"
  // against an "0300..." record. The stripped form must anchor at
  // the start of the national number, so a prefix never matches a
  // number that merely contains those digits later on.
  const prefixForms = [];
  if (digits.startsWith('00920')) prefixForms.push(digits.slice(5));
  else if (digits.startsWith('0092')) prefixForms.push(digits.slice(4));
  else if (digits.startsWith('920')) prefixForms.push(digits.slice(3));
  else if (digits.startsWith('92')) prefixForms.push(digits.slice(2));
  else if (digits.startsWith('03')) prefixForms.push(digits.slice(1));
  for (const value of [safeField(customer, 'phone'), safeField(customer, 'customerPhone'), safeField(customer, 'whatsappPhone'), safeField(customer, 'alternatePhone')]) {
    const stored = partialPhoneDigits(value);
    if (stored && stored.includes(digits)) return true;
    const nationalStored = partialPhoneNationalDigits(value);
    if (nationalQuery && nationalStored && nationalStored.includes(nationalQuery)) return true;
    // The typed query already carries 3+ digits, so a 2-digit
    // anchored prefix ("030" / "+92 30") is still a real prefix.
    if (nationalStored && prefixForms.some((form) => form.length >= 2 && nationalStored.startsWith(form))) return true;
  }
  return false;
}

/**
 * Every customer whose stored number contains the typed digits, in
 * name order (then id, so the order is stable when names repeat).
 * Archived customers never appear — the finder lists live records
 * only. A query with fewer than three digits returns an empty list.
 * The input list is never mutated and no record is changed.
 */
export function findCustomersByPartialPhone(customers, query) {
  const digits = partialPhoneQueryDigits(query);
  if (!digits) return [];
  const list = Array.isArray(customers) ? customers : [];
  const seenIds = new Set();
  return list
    .filter((customer) => {
      if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
      if (archivedFlag(safeField(customer, 'archived'))) return false;
      const id = canonicalIdKey(safeField(customer, 'id'));
      const name = safeField(customer, 'name');
      // Customer zero names nobody: a zero-id row is never listed.
      if (!id || id === '0' || !textValue(name).trim() || isPlaceholderName(name) || seenIds.has(id)) return false;
      if (!partialPhoneMatches(customer, query)) return false;
      seenIds.add(id);
      return true;
    })
    .sort((a, b) => normalizedName(safeField(a, 'name')).localeCompare(normalizedName(safeField(b, 'name')))
      || textValue(safeField(a, 'id')).trim().localeCompare(textValue(safeField(b, 'id')).trim(), undefined, { numeric: true }));
}

/** Plain-words summary of a partial phone search, for the finder to
 *  show when a search finds nobody — or when the query is too short
 *  to be a phone search at all. */
export function partialPhoneSearchSummaryText(matches, query) {
  const digits = partialPhoneQueryDigits(query);
  if (!digits) return 'Type at least 3 digits to search by phone.';
  // A zero-id or placeholder row is not a usable match; usable
  // rows count as passed, exactly as the finder listed them.
  const count = Array.isArray(matches)
    ? matches.filter((match) => {
      if (!match || typeof match !== 'object' || Array.isArray(match)) return false;
      const id = canonicalIdKey(safeField(match, 'id'));
      if (!id || id === '0') return false;
      return Boolean(textValue(safeField(match, 'name')).trim())
        && !isPlaceholderName(safeField(match, 'name'));
    }).length
    : 0;
  if (count === 0) return `No customer found for phone digits ${digits} — no phone number contains those digits.`;
  if (count === 1) return `1 customer found for phone digits ${digits}.`;
  return `${count} customers found for phone digits ${digits}.`;
}
