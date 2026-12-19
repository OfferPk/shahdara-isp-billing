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
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F]/g, '');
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
  if (typeof value !== 'string') return '';
  const cleaned = foldRecentSearchDigits(stripRecentSearchInvisible(value.normalize('NFKC')))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\u200C\u200D]+|[\u200C\u200D]+$/g, '');
  return capRecentSearchText(cleaned, max);
}

// A stored spelling of a known filter (paid_up, "paid up", fullwidth
// letters, the label's own words) folds to the filter it names
// instead of silently widening to the full list; a truly unknown
// value still reads as no filter.
const RECENT_SEARCH_ALIASES = {
  'pending-dues': 'pending',
  'partial-paid': 'partial',
  settled: 'paid',
  'over-due': 'overdue',
  paidup: 'paid-up',
};

function foldRecentSearchFilter(value, allowed) {
  if (typeof value !== 'string') return 'all';
  let text = stripRecentSearchInvisible(value.normalize('NFKC'))
    .trim().toLowerCase().replace(/[_\s]+/g, '-').replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (RECENT_SEARCH_ALIASES[text]) text = RECENT_SEARCH_ALIASES[text];
  if (text === 'paid-up' && allowed === BILLING_FILTERS) text = 'paid';
  return allowed.includes(text) ? text : 'all';
}

function escapeRecentSearchHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function normalizeRecentSearch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const entry = {
    text: cleanRecentSearchText(raw.text),
    statusFilter: foldRecentSearchFilter(raw.statusFilter, BILLING_FILTERS),
    customerStatus: foldRecentSearchFilter(raw.customerStatus, ACCOUNT_FILTERS),
    mohalla: cleanRecentSearchText(raw.mohalla, RECENT_SEARCH_MOHALLA_MAX),
  };
  // A blank box with every filter cleared is not a search worth
  // remembering — recording it would fill the list with empty rows.
  if (!entry.text && entry.statusFilter === 'all' && entry.customerStatus === 'all' && !entry.mohalla) return null;
  return entry;
}

export function normalizeRecentSearchList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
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
  return JSON.stringify([
    normalized.text.toLowerCase(),
    normalized.statusFilter,
    normalized.customerStatus,
    normalized.mohalla.toLowerCase(),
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
  return parts.join(' · ');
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
  const items = list.map((row, index) => `<button type="button" class="fcs-status-chip" data-recent-search-index="${index}" title="Run this search again">${escapeRecentSearchHtml(recentSearchRowText(row))}</button>`).join('');
  return items;
}
