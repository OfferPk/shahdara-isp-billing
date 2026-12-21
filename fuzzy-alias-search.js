/**
 * fuzzy-alias-search.js — SISP-165: Father / reference name, search aliases
 * and Roman-Urdu phonetic fuzzy name search.
 *
 * Field linemen rarely know how a customer's name is spelled in the ledger:
 * the same man is "Faisal" in one mouth and "Fesal" in another, and half the
 * village knows him only as "Haji Sahab" or by his father's name. This module
 * gives the record two extra FINDING fields and a phonetic matcher for them:
 *
 *   customer.fatherOrReferenceName — free text, e.g. the father's name the
 *     customer is known by ("Muhammad Aslam" for his son).
 *   customer.searchAliases — a short list of nicknames / landmarks
 *     ("Haji Sahab", "Corner Medical Store").
 *
 * Both are search data only: they never enter duplicate detection, the
 * SISP-74 identity guard, billing, or any printed record.
 *
 * The matcher is pure and import-free so core.js can use its sanitizers
 * without an import cycle (the sibling-sanitizer pattern used by
 * shop-settlement.js, suspense-payments.js, ...).
 */

export const FATHER_OR_REFERENCE_NAME_MAX_LENGTH = 100;
export const SEARCH_ALIAS_MAX_LENGTH = 40;
export const SEARCH_ALIASES_MAX_COUNT = 5;

// Cap without leaving a trailing space or half of a surrogate
// pair behind at the cut.
function capText(text, maxLength) {
  let capped = text.slice(0, maxLength);
  const last = capped.charCodeAt(capped.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) capped = capped.slice(0, -1);
  return capped.trimEnd();
}

// Urdu keyboard variants of the same letters, so a name typed on
// an Arabic keyboard still finds the Urdu-script record: Arabic
// yeh/kaf/teh-marbuta fold to the Urdu forms, vowel marks and
// tatweel drop, and joining marks never split a word.
function normalizeUrduLetters(text) {
  return text
    .replace(/\u064A/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/\u0629/g, '\u06C1')
    .replace(/[\u0640\u064B-\u065F\u0670\u200C\u200D\u00AD\u061C\u200B\u2060\u180E\uFE00-\uFE0F\uFEFF]/g, '');
}

function normalizeUrduText(text) {
  return normalizeUrduLetters(String(text ?? '').normalize('NFKC').toLocaleLowerCase())
    // Urdu/Arabic digits fold to ASCII and punctuation (the Urdu
    // full stop a typist ends a query with) is a word boundary,
    // never part of the word being searched for.
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    })
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A placeholder somebody typed instead of a real name is not a
// name: it must never be stored or searched as one.
function isPlaceholderName(text) {
  const clean = (value) => stripInvisibleControls(value.normalize('NFKC')).trim().toLocaleLowerCase()
    .replace(/[.!?\u061F\u06D4,;:]+$/, '').replace(/^[\[({]+/, '').replace(/[\])}]+$/, '').trim()
    .replace(/[.!?\u061F\u06D4,;:]+$/, '');
  const words = ['-', '--', '\u2013', '\u2014', 'n/a', 'na', 'n.a', 'none', 'unknown', 'null', 'nil', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645'];
  const word = clean(text);
  if (words.includes(word)) return true;
  // A compound placeholder ('unknown / n/a', the Urdu pair) is
  // still no name; a real compound ('Aslam / Raza') stays a name.
  // Only a spaced slash splits, so 'n/a' itself stays one word.
  const parts = word.split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => words.includes(clean(part)));
}

// Bidi overrides and other invisible controls in a stored name can
// reorder what the list shows; they are never part of a name.
function stripInvisibleControls(text) {
  return text.replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200C\u200D\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF]/g, '');
}

/** Lenient load-path sanitizer: trimmed text, capped, '' when absent. */
export function sanitizeFatherOrReferenceName(value) {
  if (typeof value !== 'string') return '';
  const cleaned = stripInvisibleControls(value).trim().replace(/\s+/g, ' ');
  // Punctuation alone is not a name either.
  if (!/[\p{L}\p{N}]/u.test(cleaned) || isPlaceholderName(cleaned)) return '';
  return capText(cleaned, FATHER_OR_REFERENCE_NAME_MAX_LENGTH);
}

/**
 * Sanitizes the alias list. Accepts the stored array form OR the profile
 * form's single comma-separated input string. Rules: each alias is trimmed,
 * internal whitespace collapsed, capped at SEARCH_ALIAS_MAX_LENGTH chars,
 * empties dropped, duplicates removed case-insensitively (first spelling
 * wins), and at most SEARCH_ALIASES_MAX_COUNT aliases are kept.
 */
export function sanitizeSearchAliases(value) {
  // The Arabic comma and semicolon an Urdu keyboard offers, and
  // the fullwidth comma, separate aliases exactly like ',' does.
  const splitAliases = (text) => text.split(/[,\u060C\u061B;\uFF0C\uFF1B|\uFF5C]/);
  const seen = new Set();
  const aliases = [];
  // A stored list item carrying a comma is two aliases, exactly as
  // the profile form reads it back, so the round trip is stable.
  // A corrupt entry whose getter throws is skipped, never a crash.
  const items = [];
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      let item;
      try { item = value[index]; } catch { continue; }
      if (typeof item === 'string') items.push(...splitAliases(item));
      else items.push(item);
    }
  } else if (typeof value === 'string') {
    items.push(...splitAliases(value));
  }
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const cleaned = capText(stripInvisibleControls(item).trim().replace(/\s+/g, ' '), SEARCH_ALIAS_MAX_LENGTH);
    if (!cleaned || !/[\p{L}\p{N}]/u.test(cleaned) || isPlaceholderName(cleaned)) continue;
    const key = normalizeUrduText(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    aliases.push(cleaned);
    if (aliases.length >= SEARCH_ALIASES_MAX_COUNT) break;
  }
  return aliases;
}

/** The profile form renders the stored list back as one comma-joined input. */
export function formatSearchAliasesInput(aliases) {
  return sanitizeSearchAliases(aliases).join(', ');
}

/** The Latin-only canonicalizer never touches Urdu/Arabic script text.
 *  Letters only: Urdu digits alone are a number search, not a name. */
export function hasUrduScript(text) {
  return /[\u0621-\u064A\u066E-\u06EF\u06FA-\u06FC\u06FF]/.test(typeof text === 'string' ? text : '');
}

/**
 * Canonical phonetic key for a Roman-Urdu name. Transforms, applied in this
 * exact order:
 *   1. NFKC-normalize + lowercase.
 *   2. Apostrophes are deleted (they join letters: "Qur'ban" -> "qurban").
 *   3. Every other punctuation mark becomes a space (token boundary:
 *      "M." -> "m", "Aslam," -> "aslam").
 *   4. Whitespace runs collapse to one space; ends trimmed.
 *   5. Digraph fold: 'ph' -> 'f' ("Philip" is read "Filip" here).
 *   6. Long-vowel folds: 'ee' -> 'i', 'ai' -> 'e', 'oo' -> 'u'.
 *   7. Runs of the same letter collapse to one ("hussain" -> "husen" after
 *      the vowel folds, "allah" -> "alah" — acceptable for a search key).
 * Net effect: "Waseem" and "Wasim" both key to "wasim"; "Faisal" and
 * "Fesal" both key to "fesal". "M. Aslam" keys to "m aslam" while
 * "Muhammad Aslam" keys to "muhamad aslam" — NOT equal, by design: the
 * initial-expansion rule in the token matcher below bridges that gap
 * instead of mangling the key.
 */
/** Steps 1–4 only: the raw tokens a person actually typed / stored. */
export function romanUrduRawTokens(text) {
  const raw = typeof text === 'string'
    ? text
    : (typeof text === 'number' && Number.isFinite(text) ? String(text) : '');
  let cleaned = normalizeUrduLetters(raw.normalize('NFKC').toLocaleLowerCase());
  // Urdu/Arabic digits are the same digits as ASCII in a token.
  cleaned = cleaned.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
  cleaned = cleaned.replace(/['\u2018\u2019\u02BC\u0060]/g, '');
  cleaned = cleaned.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.split(' ').filter(Boolean) : [];
}

/** Steps 5–7 on ONE raw token (the folds never cross a token boundary). */
function foldRomanUrduToken(token) {
  return token
    .replace(/ph/g, 'f')
    .replace(/ee/g, 'i').replace(/ai/g, 'e').replace(/oo/g, 'u')
    // Only letter runs collapse: a shop or house number keeps its
    // digits, so "1122" never keys the same as "12".
    .replace(/(\p{L})\1+/gu, '$1');
}

export function romanUrduNameKey(text) {
  return romanUrduRawTokens(text).map(foldRomanUrduToken).join(' ');
}

/** Canonical tokens of one name text. */
export function romanUrduNameTokens(text) {
  const key = romanUrduNameKey(text);
  return key ? key.split(' ').filter(Boolean) : [];
}

// A corrupt record whose field getter throws must not break the
// whole search; that one field simply reads as absent.
function safeField(customer, key) {
  try { return customer[key]; } catch { return undefined; }
}

/** The raw texts the fuzzy matcher searches, in display order. */
export function fuzzySearchFieldTexts(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return [];
  const name = safeField(customer, 'name');
  return [
    typeof name === 'string' ? name : '',
    sanitizeFatherOrReferenceName(safeField(customer, 'fatherOrReferenceName')),
    ...sanitizeSearchAliases(safeField(customer, 'searchAliases')),
  ].filter((value) => value.trim());
}

/**
 * One query token (kept as a { raw, key } pair) against the pooled field
 * token pairs. Equality and the initial rule run on canonical keys;
 * prefix tolerance runs on BOTH tracks, because an owner types the start
 * of the spelling he knows ("wase" for "Waseem") while the stored key is
 * the folded form ("wasim") — either prefix must find it.
 */
function tokenMatchesFieldTokens(queryToken, fieldTokenPairs) {
  for (const fieldToken of fieldTokenPairs) {
    if (fieldToken.key === queryToken.key) return true;
    // Initial rule: a single-letter query token matches any field token
    // starting with it — "M." finds "Muhammad". A lone digit is not
    // an initial and never matches a longer number token.
    if (queryToken.key.length === 1 && /\p{L}/u.test(queryToken.key)
      && fieldToken.key.startsWith(queryToken.key)) return true;
    // Prefix tolerance: a typed start of a name (3+ letters) matches the
    // full token, on the canonical key or on the raw spelling.
    if (queryToken.key.length >= 3 && fieldToken.key.startsWith(queryToken.key)) return true;
    if (queryToken.raw.length >= 3 && fieldToken.raw.startsWith(queryToken.raw)) return true;
  }
  return false;
}

const tokenPairsOf = (text) => romanUrduRawTokens(text).map((raw) => ({ raw, key: foldRomanUrduToken(raw) }));

/**
 * Does `query` find this customer by name, father's/reference name, or any
 * alias?
 *
 * Latin queries go through the phonetic canonicalizer: the query is
 * tokenized and EVERY query token must match some field token (pooled
 * across name + father name + all aliases) by canonical equality, the
 * single-letter initial rule, or the >= 3-letter prefix rule. One
 * unmatched token fails the whole query, so "Fesal Ahmed" never matches
 * a "Faisal Raza".
 *
 * Urdu-script queries take the plain contains path against the stored
 * name, Urdu name, father name and aliases — exactly how Urdu names are
 * matched elsewhere in the app; the canonicalizer is Latin-only.
 */
export function fuzzyCustomerNameMatches(customer, query) {
  const raw = (typeof query === 'string'
    ? query
    : (typeof query === 'number' && Number.isFinite(query) ? String(query) : '')
  ).normalize('NFKC').trim();
  if (!raw || !customer || typeof customer !== 'object' || Array.isArray(customer)) return false;
  if (hasUrduScript(raw)) {
    // Every typed word must appear in some searched field, with
    // keyboard variants folded; the father name and aliases are
    // searched even when the record carries no Latin name.
    const name = safeField(customer, 'name');
    const nameUrdu = safeField(customer, 'nameUrdu');
    const texts = [
      typeof name === 'string' ? name : '',
      typeof nameUrdu === 'string' ? nameUrdu : '',
      sanitizeFatherOrReferenceName(safeField(customer, 'fatherOrReferenceName')),
      ...sanitizeSearchAliases(safeField(customer, 'searchAliases')),
    ].map(normalizeUrduText).filter(Boolean);
    const words = normalizeUrduText(raw).split(' ').filter(Boolean);
    return words.length > 0
      && words.every((word) => texts.some((text) => text.includes(word)));
  }
  const queryTokens = tokenPairsOf(raw);
  if (!queryTokens.length) return false;
  const fieldTexts = fuzzySearchFieldTexts(customer);
  const fieldTokens = [];
  for (const text of fieldTexts) {
    fieldTokens.push(...tokenPairsOf(text));
  }
  if (!fieldTokens.length) return false;
  if (queryTokens.every((queryToken) => tokenMatchesFieldTokens(queryToken, fieldTokens))) return true;
  // Joined writing: "Alhaji" finds "Al Haji" and "al haji" finds
  // "Alhaji" — the joined query key against one field's joined key.
  const joinedQuery = queryTokens.map((token) => token.key).join('');
  if (joinedQuery.length < 3) return false;
  return fieldTexts.some((text) => {
    const keys = tokenPairsOf(text).map((token) => token.key);
    return keys.some((_, start) => {
      let joined = '';
      for (let end = start; end < keys.length; end += 1) {
        joined += keys[end];
        if (joined === joinedQuery) return true;
        if (joined.length > joinedQuery.length) return false;
      }
      return false;
    });
  });
}
