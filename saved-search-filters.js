/* Saved search filters (Plan 459): one on-device list of the
 * searches the operator chose to keep, each with a name in plain
 * words plus the search text and the filters it holds — so Saad's
 * daily "overdue in my round" search becomes a named one-tap button
 * instead of five taps every morning, and it always shows today's
 * truth.
 *
 * No such store existed anywhere: the recent searches list (Plan
 * 458) remembers the searches just run, and it has no names and no
 * keep/remove — a saved filter is the missing piece, not a second
 * list. It saves the filter definition only, never copies of the
 * results: running a saved filter re-applies its text and filters
 * to the live customer list, so it returns the current matching
 * entries, not a stale copy. Removing one removes only the saved
 * definition. Saving never changes any customer, bill, or payment
 * record, and it never sends anything. Inputs are never mutated,
 * and the module never reads storage, the clock, the network, or
 * the page. */

export const SAVED_SEARCH_FILTERS_STORE_KEY = 'shahdara_saved_filters_v1';
export const SAVED_SEARCH_FILTERS_MAX = 12;
export const SAVED_SEARCH_FILTER_NAME_MAX = 60;

const BILLING_FILTERS = ['all', 'pending', 'partial', 'paid'];
const ACCOUNT_FILTERS = ['all', 'paid-up', 'due', 'overdue', 'suspended', 'new'];

const SAVED_FILTER_TEXT_MAX = 120;
const SAVED_FILTER_MOHALLA_MAX = 80;

// Invisible and direction-flipping marks never carry meaning in a
// search: left in, they make an empty-looking chip, split one name
// into two buttons, or forge a second line in a title. The zero
// width space reads as a word break; the joiner marks only trim
// from the edges, so a word that truly uses one keeps it inside.
function stripSavedFilterInvisible(value) {
  return value
    .replace(/[\u200B\uFEFF]/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u0640\u115F\u1160\u17B4\u17B5\u180E\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFFA0]/g, '')
    .replace(/\uDB40[\uDC00-\uDDEF]/g, '');
}

// Urdu and Arabic-Indic digits fold to ASCII, so a phone number
// typed either way is the same search and runs the same way.
function foldSavedFilterDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ch =>
    String(ch.codePointAt(0) - (ch.codePointAt(0) >= 0x06F0 ? 0x06F0 : 0x0660)));
}

// Cap without splitting a character in half or leaving a dangling
// space where the cut fell.
function capSavedFilterText(value, max) {
  if (value.length <= max) return value;
  let cut = value.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xD800 && last <= 0xDBFF) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

function cleanSavedFilterText(value, max = SAVED_FILTER_TEXT_MAX) {
  // A customer number stored as a plain integer is still that search;
  // a flag or a list is not text.
  if (typeof value === 'number') value = Number.isSafeInteger(value) ? String(value) : '';
  if (typeof value === 'bigint') value = value.toString();
  if (typeof value !== 'string') return '';
  const cleaned = foldSavedFilterDigits(stripSavedFilterInvisible(value.normalize('NFKC')))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\u200C\u200D]+|[\u200C\u200D]+$/g, '');
  return capSavedFilterText(cleaned, max);
}

function cleanSavedFilterName(value) {
  return cleanSavedFilterText(value, SAVED_SEARCH_FILTER_NAME_MAX);
}

// A stored spelling of a known filter (paid_up, "paid up", fullwidth
// letters, the label's own words) folds to the filter it names
// instead of silently widening to the full list; a truly unknown
// value still reads as no filter.
const SAVED_FILTER_ALIASES = {
  'pending-dues': 'pending',
  'partial-paid': 'partial',
  'partially-paid': 'partial',
  'part-paid': 'partial',
  settled: 'paid',
  'over-due': 'overdue',
  defaulter: 'overdue',
  unpaid: 'due',
  disconnected: 'suspended',
  inactive: 'suspended',
  arrears: 'due',
  'balance-due': 'due',
  'cut-off': 'suspended',
  cutoff: 'suspended',
  'new-connection': 'new',
  recent: 'new',
  paidup: 'paid-up',
};
// A placeholder word is no name, text or mohalla: left in, it makes
// a button that searches for the word itself.
const SAVED_FILTER_PLACEHOLDERS = new Set(['undefined', 'null', 'nan', 'n/a', 'na', 'unknown', 'tbd', '{name}', '{text}', '__proto__', 'untitled', 'untitled filter', 'untitled search',
  'no name', 'not available', 'not known', 'unknown name', 'unknown mohalla',
  'unknown filter', 'unknown text', 'unknown search', 'unknown customer',
  'name unknown', 'mr unknown', 'mrs unknown', 'miss unknown', 'no mohalla', 'no filter']);
function cleanSavedFilterField(value, max) {
  const cleaned = cleanSavedFilterText(value, max);
  const bare = cleaned.toLowerCase().replace(/^[-.!?()\[\]{}'"`]+|[-.!?()\[\]{}'"`]+$/g, '')
    .replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return SAVED_FILTER_PLACEHOLDERS.has(bare) || (bare.includes(' ') && bare.split(' ').every(word => SAVED_FILTER_PLACEHOLDERS.has(word))) || /^[-\u2013\u2014_]+$/.test(cleaned) ? '' : cleaned;
}

function foldSavedFilterValue(value, allowed) {
  if (typeof value !== 'string') return 'all';
  let text = stripSavedFilterInvisible(value.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, ''))
    .trim().toLowerCase().replace(/[_\s/\\]+/g, '-').replace(/-+/g, '-')
    .replace(/^[.!?()\[\]{}'\"`«»*#:;,]+|[.!?()\[\]{}'\"`«»*#:;,]+$/g, '').replace(/^-|-$/g, '');
  if (SAVED_FILTER_ALIASES[text]) text = SAVED_FILTER_ALIASES[text];
  // A known filter stored in the other field still names its list,
  // never the full list.
  if (allowed === BILLING_FILTERS && text === 'due') text = 'pending';
  if (allowed === ACCOUNT_FILTERS && (text === 'pending' || text === 'partial')) text = 'due';
  if (allowed === ACCOUNT_FILTERS && text === 'paid') text = 'paid-up';
  if (text === 'paid-up' && allowed === BILLING_FILTERS) text = 'paid';
  return allowed.includes(text) ? text : 'all';
}

function escapeSavedFilterHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function readSavedFilterField(raw, key) {
  try { return raw[key]; } catch { return undefined; }
}

export function normalizeSavedSearchFilter(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = cleanSavedFilterField(readSavedFilterField(raw, 'name'), SAVED_SEARCH_FILTER_NAME_MAX);
  if (!name) return null;
  const entry = {
    name,
    text: cleanSavedFilterField(readSavedFilterField(raw, 'text'), SAVED_FILTER_TEXT_MAX),
    statusFilter: foldSavedFilterValue(readSavedFilterField(raw, 'statusFilter'), BILLING_FILTERS),
    customerStatus: foldSavedFilterValue(readSavedFilterField(raw, 'customerStatus'), ACCOUNT_FILTERS),
    mohalla: cleanSavedFilterField(readSavedFilterField(raw, 'mohalla'), SAVED_FILTER_MOHALLA_MAX),
  };
  // A name with nothing behind it is not a filter worth keeping —
  // saving it would fill the list with buttons that only show the
  // full list. A filter-only search (no text, overdue list) counts.
  if (!entry.text && entry.statusFilter === 'all' && entry.customerStatus === 'all' && !entry.mohalla) return null;
  return entry;
}

export function normalizeSavedSearchFilterList(list) {
  if (!Array.isArray(list)) return [];
  let listLength;
  try { listLength = list.length; } catch { return []; }
  const seen = new Set();
  const out = [];
  for (let index = 0; index < listLength; index += 1) {
    let raw;
    try { raw = list[index]; } catch { continue; }
    const entry = normalizeSavedSearchFilter(raw);
    if (!entry) continue;
    const key = savedSearchFilterKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= SAVED_SEARCH_FILTERS_MAX) break;
  }
  return out;
}

function canonicalSavedFilterName(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/^[.!?,;:()\[\]{}'"`]+|[.!?,;:()\[\]{}'"`]+$/g, '')
    .replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function savedSearchFilterKey(entry) {
  const normalized = normalizeSavedSearchFilter(entry);
  if (!normalized) return '';
  return canonicalSavedFilterName(normalized.name);
}

export function saveSavedSearchFilter(list, raw) {
  const normalized = normalizeSavedSearchFilterList(list);
  const fresh = normalizeSavedSearchFilter(raw);
  if (!fresh) return normalized;
  // The same name (case-insensitive) is the same filter: saving it
  // again replaces the definition and moves it to the top, never a
  // second button with the same name.
  const kept = normalized.filter(entry => savedSearchFilterKey(entry) !== savedSearchFilterKey(fresh));
  return normalizeSavedSearchFilterList([fresh, ...kept]);
}

export function removeSavedSearchFilter(list, nameOrIndex) {
  const normalized = normalizeSavedSearchFilterList(list);
  if (typeof nameOrIndex === 'number') {
    if (!Number.isInteger(nameOrIndex) || nameOrIndex < 0 || nameOrIndex >= normalized.length) return normalized;
    return normalized.filter((_, index) => index !== nameOrIndex);
  }
  // An index typed as digits (either script) removes that row.
  if (typeof nameOrIndex === 'string') {
    const digits = foldSavedFilterDigits(nameOrIndex.trim())
      .replace(/^[([{'"]+|[)\]}'"]+$/g, '').replace(/^\+/, '').replace(/\.$/, '');
    if (/^\d+$/.test(digits)) {
      const at = Number(digits);
      if (at < normalized.length) return normalized.filter((_, index) => index !== at);
    }
  }
  const key = canonicalSavedFilterName(cleanSavedFilterName(nameOrIndex));
  if (!key) return normalized;
  return normalized.filter(entry => savedSearchFilterKey(entry) !== key);
}

export function savedSearchFilterDefinition(entry) {
  const normalized = normalizeSavedSearchFilter(entry);
  if (!normalized) return null;
  return {
    text: normalized.text,
    statusFilter: normalized.statusFilter,
    customerStatus: normalized.customerStatus,
    mohalla: normalized.mohalla,
  };
}

export function savedSearchFilterLabel(entry) {
  const normalized = normalizeSavedSearchFilter(entry);
  if (!normalized) return '';
  const parts = [];
  if (normalized.statusFilter === 'pending') parts.push('Pending Dues');
  if (normalized.statusFilter === 'partial') parts.push('Partial Paid');
  if (normalized.statusFilter === 'paid') parts.push('Settled (Paid)');
  if (normalized.customerStatus === 'paid-up') parts.push('Paid up');
  if (normalized.customerStatus === 'due') parts.push('Due');
  if (normalized.customerStatus === 'overdue') parts.push('Overdue');
  if (normalized.customerStatus === 'suspended') parts.push('Suspended');
  if (normalized.customerStatus === 'new') parts.push('New');
  if (normalized.mohalla) parts.push(normalized.mohalla);
  const byKey = new Map();
  for (const part of parts) {
    const key = canonicalSavedFilterName(part);
    if (!byKey.has(key)) byKey.set(key, part);
  }
  return [...byKey.values()].join(' · ');
}

export function savedSearchFilterRowText(entry) {
  const normalized = normalizeSavedSearchFilter(entry);
  if (!normalized) return '';
  return normalized.name;
}

export function savedSearchFilterTitle(entry) {
  const normalized = normalizeSavedSearchFilter(entry);
  if (!normalized) return '';
  const text = normalized.text ? `"${normalized.text}"` : 'All customers';
  const filter = savedSearchFilterLabel(normalized);
  return filter ? `${text} — ${filter}` : text;
}

export function savedSearchFilterHtml(rows) {
  const list = normalizeSavedSearchFilterList(rows);
  if (list.length === 0) return '<p>No saved filters yet.</p>';
  return list.map((row, index) => {
    const name = escapeSavedFilterHtml(savedSearchFilterRowText(row));
    const title = escapeSavedFilterHtml(savedSearchFilterTitle(row));
    return `<span class="ds-chip-pair"><button type="button" class="fcs-status-chip" data-saved-filter-index="${index}" title="${title}" aria-label="Run saved filter ${name}: ${title}">${name}</button><button type="button" class="fcs-clear-recent-btn" data-saved-filter-remove-index="${index}" title="Remove this saved filter" aria-label="Remove saved filter ${name}">×</button></span>`;
  }).join('');
}
