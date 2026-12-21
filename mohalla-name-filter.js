/**
 * Plan 353 — Find customer by mohalla plus name combined filter.
 *
 * Common names repeat across mohallas, so searching by name alone
 * returns several look-alike customers and the operator can open the
 * wrong profile. This module is the mohalla-first half of the fix:
 * pick a mohalla, then search names within that mohalla only. The
 * mohalla list itself is never copied here — the caller passes the
 * app's own list in, so there is exactly one list in the whole app.
 *
 * Matching is by cleaned key, so spelling variants fold together:
 * "Bani", "BANII" and "MOHALLA BANI" are the same mohalla, and a
 * customer whose record carries only the legacy area field is still
 * found through that field. A blank mohalla means the full list —
 * clearing the filter returns to every customer.
 *
 * The filter is read-only and stores nothing: it takes the customer
 * list, the chosen mohalla and the typed name from the caller and
 * returns the matching records in name order. It never changes any
 * customer record, adds no new field, and never invents a mohalla.
 */

/** Collapse whitespace and trim, so "  Bani  " and "Bani" compare equal. */
const INVISIBLE_RE = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe00-\ufe0f\ufeff]/g;
function cleanText(value) {
  // Damaged shapes (symbol, null-prototype object, NaN/Infinity)
  // are blank text, never a crash and never the word "NaN".
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return String(value).replace(INVISIBLE_RE, '').normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/gu, ' ').trim();
}
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const safeGet = (record, key) => { try { return record[key]; } catch { return undefined; } };
// Urdu/Arabic keyboard variants of one name fold together.
const foldName = (value) => cleanText(value)
  .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
  .replace(/\u0629/g, '\u06c1').replace(/[\u0640\u064b-\u0652\u0670]/g, '')
  // Urdu/Arabic/fullwidth digits and typed punctuation fold, so
  // "Ali," and the Urdu-digit spelling find the same stored name.
  .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
  .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
  .replace(/[-_.,;:!?'"()\[\]{}|/\\]+/gu, ' ')
  .replace(/\s+/gu, ' ').trim()
  .toLocaleLowerCase();
// Imported placeholder text ("N/A", "unknown", "-") is not a mohalla,
// an id, or a merged-into target.
const PLACEHOLDERS = new Set(['na', 'unknown', 'none', 'null', 'undefined',
  'notavailable', 'false', 'no', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const isPlaceholderText = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return true;
  const key = cleanText(value).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  if (key === '' || PLACEHOLDERS.has(key)) return true;
  // Compound placeholder ("unknown / n/a", Urdu pair too) is the
  // same imported blank; a real compound place name stays.
  const parts = cleanText(value).replace(/\bn\s*\/\s*a\b/gi, 'na').split(/[/|\\,;]+/)
    .map((part) => part.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDERS.has(part));
};
const truthyFlag = (value) => value === true || value === 1
  || (typeof value === 'string'
    && ['true', '1', 'yes', 'archived', 'deleted', 'on'].includes(
      cleanText(value).replace(/[\u0660-\u0669\u06f0-\u06f9]/g,
        (ch) => String(ch.charCodeAt(0) & 0xF))
        .replace(/[.!]+$/g, '').trim().toLowerCase()));
const isGoneRecord = (customer) => truthyFlag(safeGet(customer, 'archived'))
  || truthyFlag(safeGet(customer, 'deleted')) || truthyFlag(safeGet(customer, 'isDeleted'))
  || truthyFlag(safeGet(customer, 'optedOut')) || truthyFlag(safeGet(customer, 'optOut'))
  || truthyFlag(safeGet(customer, 'merged'))
  // A zero merged-into target ("0" string like numeric 0) is an
  // imported blank, not a merge into a real customer.
  || (() => {
    const target = safeGet(customer, 'mergedInto');
    return target !== null && target !== undefined && target !== 0
      && !isPlaceholderText(target)
      && canonicalCustomerId(target) !== '0'
      && !/^0+(\.0+)?$/.test(cleanText(target));
  })()
  // Status spellings fold: "archived.", fullwidth, "opted out" and
  // "merged" are the same gone states as their plain forms; imported
  // inactive/disabled/suspended/closed states are gone too.
  || ['deleted', 'cancelled', 'canceled', 'archived', 'merged', 'optedout',
    'inactive', 'disabled', 'suspended', 'closed', 'deactivated']
    .includes(cleanText(safeGet(customer, 'status')).toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ''));
const canonicalCustomerId = (raw) => {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return '';
  if (isPlaceholderText(raw)) return '';
  // "#005", "# 5", "+5", "005" and 5 are one customer; placeholder
  // ids are no-id. Leading zeros on an alphanumeric id ("005A")
  // fold the same way ("5A").
  const folded = cleanText(raw).toLocaleLowerCase()
    // A label prefix ("ID: 5", "Customer No. 5") is not part of the id.
    .replace(/^(?:customer\s*)?(?:id|no\.?|number)\s*[:#\-]?\s*/, '')
    .replace(/^[#+\s]+/, '')
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
  if (/^\d+$/.test(folded)) return folded.replace(/^0+(?=\d)/, '');
  return folded.replace(/^0+([1-9]\d*[a-z].*)$/, '$1');
};

/**
 * Comparison key for a mohalla value: cleaned, lowercased, with the
 * leading generic "Mohalla" word stripped, since it is not part of a
 * mohalla's identity. Blank values give an empty key.
 *
 * Evidenced spelling variants fold into their canonical key: the old
 * suggestion list wrote single-i KISHTI/CHAMYAA and "MOHALAA BANI",
 * while the owner's list uses double-i KISHTII/CHAMYAAA and BANII.
 * These three foldings mirror the canonical module's table, so a
 * customer stored under an old spelling is still found.
 */
const MOHALLA_KEY_ALIASES = Object.freeze({ bani: 'banii', kishti: 'kishtii', chamyaa: 'chamyaaa' });

export function mohallaNameFilterKey(value) {
  // Punctuation between words ('PULL-SIDE', 'Mohalla: Bani') is not
  // part of a mohalla's identity either.
  if (isPlaceholderText(value)) return '';
  const text = cleanText(value)
    .replace(/['\u2019]/gu, '')
    // Urdu/Arabic keyboard variants and tatweel/diacritics fold, so
    // the same Urdu mohalla typed two ways is one mohalla.
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/\u0629/g, '\u06c1').replace(/[\u0640\u064b-\u0652\u0670]/g, '')
    .replace(/[-_:;,.|/\\()\[\]{}"]+/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  if (!text) return '';
  // The generic word is stripped at either end, in English or Urdu
  // script, repeated or with the "-e-" linker ("Mohalla-e-Bani",
  // "Mohalla Mohalla Bani"); a bare generic word keeps its own key.
  let stripped = text;
  for (let pass = 0; pass < 4; pass += 1) {
    const next = stripped
      .replace(/^(?:mohalla|mohalaa|\u0645\u062d\u0644\u06c1)(?:\s+e)?\s+/iu, '')
      .replace(/\s+(?:mohalla|mohalaa|\u0645\u062d\u0644\u06c1)$/iu, '');
    if (next === stripped) break;
    stripped = next;
  }
  const key = (stripped || text).toLocaleLowerCase();
  return MOHALLA_KEY_ALIASES[key] ?? key;
}

/**
 * The canonical list entry for a typed or selected mohalla value, or
 * null when the value is blank or matches no entry in the list. The
 * returned spelling is the list's own spelling, so the filter always
 * displays the standard form.
 */
export function resolveMohallaFilter(value, mohallaList) {
  const key = mohallaNameFilterKey(value);
  if (!key) return null;
  const list = Array.isArray(mohallaList) ? mohallaList : [];
  for (let index = 0; index < list.length; index += 1) {
    let entry;
    try { entry = list[index]; } catch { continue; }
    if (typeof entry !== 'string') continue;
    if (mohallaNameFilterKey(entry) === key) return cleanText(entry);
  }
  return null;
}

/**
 * True when the customer belongs to the chosen mohalla — or when no
 * mohalla is chosen at all, in which case every customer passes. The
 * customer's mohalla field is read first and the legacy area field is
 * the fallback, the same order the app reads them everywhere else.
 */
export function mohallaNameMatches(customer, mohalla) {
  const key = mohallaNameFilterKey(mohalla);
  if (!key) return true;
  if (!isRecord(customer)) return false;
  const mohallaValue = safeGet(customer, 'mohalla');
  const areaValue = safeGet(customer, 'area');
  const ownMohalla = typeof mohallaValue === 'string' && !isPlaceholderText(mohallaValue)
    ? mohallaValue.trim() : '';
  const stored = ownMohalla
    || (typeof areaValue === 'string' && !isPlaceholderText(areaValue) ? areaValue : '');
  return mohallaNameFilterKey(stored) === key;
}

/**
 * True when the typed name fragment appears anywhere in the
 * customer's name, case-insensitively — or when nothing is typed, in
 * which case every customer passes.
 */
export function mohallaNameQueryMatches(customer, nameQuery) {
  const query = foldName(nameQuery);
  if (!query) return true;
  if (!isRecord(customer)) return false;
  // The Urdu-script name is searchable too, and typed words may come
  // in either order ('Raza Ali' finds 'Ali Raza').
  return [safeGet(customer, 'name'), safeGet(customer, 'nameUrdu')].some((value) => {
    const stored = foldName(value);
    if (!stored) return false;
    if (stored.includes(query)) return true;
    const storedWords = stored.split(' ');
    return query.split(' ')
      .every((word) => storedWords.some((storedWord) => storedWord.includes(word)));
  });
}

/**
 * True when the customer passes both halves of the combined filter:
 * the chosen mohalla, and the typed name within it.
 */
export function mohallaAndNameMatches(customer, mohalla, nameQuery) {
  return mohallaNameMatches(customer, mohalla) && mohallaNameQueryMatches(customer, nameQuery);
}

/**
 * Every live customer in the chosen mohalla whose name contains the
 * typed fragment, in name order (then id, so the order is stable when
 * names repeat). Archived customers never appear — the finder lists
 * live records only. A blank mohalla returns the full list; a blank
 * name returns the whole mohalla. The input list is never mutated and
 * no record is changed.
 */
export function findCustomersByMohallaAndName(customers, mohalla, nameQuery) {
  const list = Array.isArray(customers) ? customers : [];
  const seen = new Set();
  return list
    .filter((customer) => {
      if (!isRecord(customer) || isGoneRecord(customer)) return false;
      if (!mohallaAndNameMatches(customer, mohalla, nameQuery)) return false;
      // A zero id is an imported blank row, never listed; a truly
      // missing/placeholder id record is still kept below.
      if (canonicalCustomerId(safeGet(customer, 'id')) === '0') return false;
      // One row per customer id; no-id records are kept.
      const id = canonicalCustomerId(safeGet(customer, 'id'));
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((a, b) => foldName(safeGet(a, 'name')).localeCompare(foldName(safeGet(b, 'name')))
      || cleanText(safeGet(a, 'id')).localeCompare(cleanText(safeGet(b, 'id')), undefined, { numeric: true }));
}

/** Plain-words summary of a combined mohalla-plus-name search, for
 *  the finder to show when a search finds nobody — or how many it
 *  found. The mohalla is shown exactly as the operator chose it. */
export function mohallaNameFilterSummaryText(matches, mohalla, nameQuery) {
  const count = Array.isArray(matches) ? matches.length : 0;
  const place = isPlaceholderText(mohalla) ? '' : cleanText(mohalla).replace(/"/g, "'");
  const name = cleanText(nameQuery).replace(/"/g, "'");
  const where = place && name
    ? `in ${place} matching "${name}"`
    : place ? `in ${place}` : name ? `matching "${name}"` : '';
  if (count === 0) return where ? `No customers ${where}.` : 'No customers found.';
  if (count === 1) return where ? `1 customer ${where}.` : '1 customer.';
  return where ? `${count} customers ${where}.` : `${count} customers.`;
}

/** Escapes HTML characters for safe template string interpolation. */
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * The mohalla filter options for the finder select, built from the
 * app's own mohalla list: "All mohallas" first, then one option per
 * list entry in list order. The selected value is matched by key, so
 * a variant spelling still selects its canonical entry. Every value
 * and label is escaped before it reaches the page.
 */
export function mohallaFilterOptionsHtml(mohallaList, selected) {
  const list = Array.isArray(mohallaList) ? mohallaList : [];
  const selectedKey = mohallaNameFilterKey(selected);
  const options = ['<option value="">All mohallas</option>'];
  const seenKeys = new Set();
  for (let index = 0; index < list.length; index += 1) {
    let entry;
    try { entry = list[index]; } catch { continue; }
    if (typeof entry !== 'string') continue;
    const value = cleanText(entry);
    if (!value) continue;
    // Variant spellings of one mohalla earn one option, so the
    // selected state can never land on two rows at once.
    const entryKey = mohallaNameFilterKey(value);
    if (!entryKey || seenKeys.has(entryKey)) continue;
    seenKeys.add(entryKey);
    const isSelected = selectedKey !== '' && entryKey === selectedKey;
    options.push(`<option value="${escapeHtml(value)}"${isSelected ? ' selected' : ''}>${escapeHtml(value)}</option>`);
  }
  return options.join('');
}
