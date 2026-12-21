/* Recent searches (Plan 458): one on-device list of the customer
 * searches the operator just ran, latest first, with the search text
 * and the filter shown — so a search run five minutes ago is one tap
 * away instead of a re-type during a busy collection round.
 *
 * No such list existed anywhere: the fast sheet keeps a recents cache
 * of customers picked, and the recently viewed list records profiles
 * opened — neither remembers a search. This module is the missing
 * piece, not a second list: it stores the search itself (the typed
 * text plus the billing chip, the account-state chip, and the mohalla
 * filter that were active), deduplicated, newest first, capped at
 * twelve, and cleared by the operator.
 *
 * The list records searching only. It never changes any customer,
 * bill, or payment record, and it never sends anything. Inputs are
 * never mutated, and the module never reads storage, the clock, the
 * network, or the page. */

export const RECENT_SEARCHES_STORE_KEY = 'shahdara_recent_searches_v1';
export const RECENT_SEARCHES_MAX = 12;

const BILLING_FILTERS = ['all', 'pending', 'partial', 'paid'];
const ACCOUNT_FILTERS = ['all', 'paid-up', 'due', 'overdue', 'suspended', 'new'];

const RECENT_SEARCH_TEXT_MAX = 120;
const RECENT_SEARCH_MOHALLA_MAX = 80;

// Invisible and direction-flipping marks never carry meaning in a
// search: left in, they make an empty-looking chip, split one name
// into two buttons, or forge a second line in a title. The zero
// width space reads as a word break; the joiner marks only trim
// from the edges, so a word that truly uses one keeps it inside.
function stripRecentSearchInvisible(value) {
  return value
    .replace(/[\u200B\uFEFF]/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u0640\u115F\u1160\u17B4\u17B5\u180E\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFFA0]/g, '')
    .replace(/\uDB40[\uDC00-\uDDEF]/g, '');
}

// Urdu and Arabic-Indic digits fold to ASCII, so a phone number
// typed either way is the same search and runs the same way.
function foldRecentSearchDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ch =>
    String(ch.codePointAt(0) - (ch.codePointAt(0) >= 0x06F0 ? 0x06F0 : 0x0660)));
}

// Cap without splitting a character in half or leaving a dangling
// space where the cut fell.
function capRecentSearchText(value, max) {
  if (value.length <= max) return value;
  let cut = value.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xD800 && last <= 0xDBFF) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

function cleanRecentSearchText(value, max = RECENT_SEARCH_TEXT_MAX) {
  // A customer number stored as a plain integer is still that search;
  // a flag or a list is not text.
  if (typeof value === 'number') value = Number.isSafeInteger(value) ? String(value) : '';
  if (typeof value === 'bigint') value = value.toString();
  if (typeof value !== 'string') return '';
  const cleaned = foldRecentSearchDigits(stripRecentSearchInvisible(value.normalize('NFKC')))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\u200C\u200D]+|[\u200C\u200D]+$/g, '');
  return capRecentSearchText(cleaned, max);
}

// A placeholder word is no search text or mohalla: left in, it makes
// a chip that searches for the word itself. A real word like pending
// is not a placeholder and stays.
const RECENT_SEARCH_PLACEHOLDERS = new Set(['undefined', 'null', 'nan', 'n/a', 'na', 'unknown', 'tbd', '{name}', '{text}', '__proto__', 'untitled', 'untitled filter', 'untitled search',
  'no name', 'not available', 'not known', 'unknown name', 'unknown mohalla',
  'unknown filter', 'unknown text', 'unknown search', 'unknown customer',
  'name unknown', 'mr unknown', 'mrs unknown', 'miss unknown', 'no mohalla', 'no filter']);
function cleanRecentSearchField(value, max) {
  const cleaned = cleanRecentSearchText(value, max);
  const bare = cleaned.toLowerCase().replace(/^[-.!?()\[\]{}'"`]+|[-.!?()\[\]{}'"`]+$/g, '')
    .replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return RECENT_SEARCH_PLACEHOLDERS.has(bare) || (bare.includes(' ') && bare.split(' ').every(word => RECENT_SEARCH_PLACEHOLDERS.has(word))) || /^[-\u2013\u2014_]+$/.test(cleaned) ? '' : cleaned;
}

// A stored spelling of a known filter (paid_up, "paid up", fullwidth
// letters, the label's own words) folds to the filter it names
// instead of silently widening to the full list; a truly unknown
// value still reads as no filter.
const RECENT_SEARCH_ALIASES = {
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

function foldRecentSearchFilter(value, allowed) {
  if (typeof value !== 'string') return 'all';
  let text = stripRecentSearchInvisible(value.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, ''))
    .trim().toLowerCase().replace(/[_\s/\\]+/g, '-').replace(/-+/g, '-')
    .replace(/^[.!?()\[\]{}'\"`«»*#:;,]+|[.!?()\[\]{}'\"`«»*#:;,]+$/g, '').replace(/^-|-$/g, '');
  if (RECENT_SEARCH_ALIASES[text]) text = RECENT_SEARCH_ALIASES[text];
  // A known filter stored in the other field still names its list,
  // never the full list (same reading as the saved list).
  if (allowed === BILLING_FILTERS && text === 'due') text = 'pending';
  if (allowed === ACCOUNT_FILTERS && (text === 'pending' || text === 'partial')) text = 'due';
  if (allowed === ACCOUNT_FILTERS && text === 'paid') text = 'paid-up';
  if (text === 'paid-up' && allowed === BILLING_FILTERS) text = 'paid';
  return allowed.includes(text) ? text : 'all';
}

function escapeRecentSearchHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function readRecentSearchField(raw, key) {
  try { return raw[key]; } catch { return undefined; }
}

export function normalizeRecentSearch(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entry = {
    text: cleanRecentSearchField(readRecentSearchField(raw, 'text'), RECENT_SEARCH_TEXT_MAX),
    statusFilter: foldRecentSearchFilter(readRecentSearchField(raw, 'statusFilter'), BILLING_FILTERS),
    customerStatus: foldRecentSearchFilter(readRecentSearchField(raw, 'customerStatus'), ACCOUNT_FILTERS),
    mohalla: cleanRecentSearchField(readRecentSearchField(raw, 'mohalla'), RECENT_SEARCH_MOHALLA_MAX),
  };
  // A blank box with every filter cleared is not a search worth
  // remembering — recording it would fill the list with empty rows.
  if (!entry.text && entry.statusFilter === 'all' && entry.customerStatus === 'all' && !entry.mohalla) return null;
  return entry;
}

export function normalizeRecentSearchList(list) {
  if (!Array.isArray(list)) return [];
  let listLength;
  try { listLength = list.length; } catch { return []; }
  const seen = new Set();
  const out = [];
  for (let index = 0; index < listLength; index += 1) {
    let raw;
    try { raw = list[index]; } catch { continue; }
    const entry = normalizeRecentSearch(raw);
    if (!entry) continue;
    const key = recentSearchKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= RECENT_SEARCHES_MAX) break;
  }
  return out;
}

export function recentSearchKey(entry) {
  const normalized = normalizeRecentSearch(entry);
  if (!normalized) return '';
  // A tuple, never a joined string: search text or a mohalla that
  // itself carries the separator could otherwise spell the same
  // key as a different search and swallow it from the list.
  const bare = value => {
    const folded = value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036F]/g, '')
      .replace(/^[.!?,;:()\[\]{}'"`]+|[.!?,;:()\[\]{}'"`]+$/g, '')
      .replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim();
    // A customer number typed +102, 102. or 1 02 is the same search;
    // a leading zero (a phone start) is kept, and the shown text is
    // never rewritten — only this matching key is canonical.
    if (/^[+#]?[1-9][\d .]*$/.test(folded)) return folded.replace(/^[+#]/, '').replace(/[ .]/g, '');
    return folded;
  };
  return JSON.stringify([
    bare(normalized.text),
    normalized.statusFilter,
    normalized.customerStatus,
    bare(normalized.mohalla),
  ]);
}

export function recordRecentSearch(list, entry) {
  const normalized = normalizeRecentSearchList(list);
  const fresh = normalizeRecentSearch(entry);
  if (!fresh) return normalized;
  return normalizeRecentSearchList([fresh, ...normalized]);
}

export function recentSearchFilterLabel(entry) {
  const normalized = normalizeRecentSearch(entry);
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
  const seen = new Set();
  return parts.filter(part => {
    const key = part.toLowerCase().normalize('NFD').replace(/[\u0300-\u036F]/g, '')
      .replace(/^[.!?,;:()\[\]{}'"`]+|[.!?,;:()\[\]{}'"`]+$/g, '').replace(/[-_/]+/g, ' ');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(' · ');
}

export function recentSearchRowText(entry) {
  const normalized = normalizeRecentSearch(entry);
  if (!normalized) return '';
  const text = normalized.text ? `"${normalized.text}"` : 'All customers';
  const filter = recentSearchFilterLabel(normalized);
  return filter ? `${text} — ${filter}` : text;
}

export function recentSearchHtml(rows) {
  const list = normalizeRecentSearchList(rows);
  if (list.length === 0) return '<p>No recent searches yet.</p>';
  const items = list.map((row, index) => {
    const label = escapeRecentSearchHtml(recentSearchRowText(row));
    return `<button type="button" class="fcs-status-chip" data-recent-search-index="${index}" title="Run this search again" aria-label="Run recent search ${label}">${label}</button>`;
  }).join('');
  return items;
}
