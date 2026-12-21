/*
 * Plan 470 — Share search results as a plain-text list.
 *
 * After a good search — the overdue list for one mohalla, say — the
 * operator cannot take that list to the field, because the results
 * live only on the search screen and must be copied out by hand.
 * This module is the missing piece: one plain-text list from the
 * search result the sheet already computed, in the same order —
 * name, mohalla, phone, dues in PKR, status per customer — prepared
 * as a draft the operator reads first and sends onward with one
 * tap. It drafts only and sends nothing automatically.
 *
 * What this module NEVER does, stated plainly:
 *   - it never sends anything: Send is the operator's tap, and the
 *     wiring routes it through a recipient-less share link, so the
 *     operator picks who gets the list;
 *   - it never changes a customer, bill, or payment record, and it
 *     never invents a figure: a row with no usable dues figure
 *     reads as dues not recorded, never a guessed zero, and a row
 *     with no usable status reads as status not recorded;
 *   - it never reorders, filters, or drops a result: the list
 *     contains exactly the rows it was given, in the same order —
 *     the dues figure is the sheet's own figure on each row, and a
 *     manual baqaya is a separate record the sheet does not
 *     display, so it is never part of it;
 *   - it never reads storage, the clock, or the page, takes no
 *     other module, and never mutates an input.
 */

export const SEARCH_RESULTS_SHARE_EMPTY_TEXT = 'No customers to share.';
export const SEARCH_RESULTS_SHARE_DRAFT_HEADING_TEXT = 'Customer list draft';
export const SEARCH_RESULTS_SHARE_SEND_TEXT = 'Send on WhatsApp';
export const SEARCH_RESULTS_SHARE_DISMISS_TEXT = 'Dismiss';
export const SEARCH_RESULTS_SHARE_SENT_TEXT = 'List ready to send.';

// One line of text, whitespace collapsed so one customer always
// stays on one line: a name carrying a stray newline or double
// space can never split the list.
// Placeholder band by canonical key ('unknown'/'TBD'/'--'/'n.a.'
// are the old 'n/a'/'-' never-typed values). 'pending' is a real
// billing status here, so it is deliberately not in the band.
const SEARCH_SHARE_PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'notavailable', 'unknown', 'unnamed', 'noname', 'undefined',
  'nan', 'todo', 'tbd', 'xxx', 'objectobject']);
const searchSharePlaceholderKey = (text) => text.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
// Compound placeholders ('Unknown Father', 'Mr. Unknown', 'Unknown
// Method') are the same never-typed value with a filler word stuck
// on: a core placeholder word plus only filler words reads empty,
// while a real name carrying one of those words stays.
const SEARCH_SHARE_PLACEHOLDER_CORE = new Set(['unknown', 'unnamed', 'noname',
  'na', 'null', 'none', 'nil', 'tbd', 'todo', 'xxx', 'undefined', 'nan']);
const SEARCH_SHARE_PLACEHOLDER_FILLER = new Set([...SEARCH_SHARE_PLACEHOLDER_CORE,
  'mr', 'mrs', 'ms', 'father', 'mother', 'payer', 'method', 'area',
  'number', 'customer', 'status', 'name', 'not', 'available', 'set',
  'recorded', 'the', 'a', 'an']);
const searchShareIsCompoundPlaceholder = (text) => {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  return words.length > 1 && words.some((w) => SEARCH_SHARE_PLACEHOLDER_CORE.has(w))
    && words.every((w) => SEARCH_SHARE_PLACEHOLDER_FILLER.has(w));
};

function cleanSearchResultsShareText(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  const text = String(value).normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u0640\u00ad\u061c]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF))
    .replace(/\s+/g, ' ').trim();
  return SEARCH_SHARE_PLACEHOLDER_KEYS.has(searchSharePlaceholderKey(text)) || searchShareIsCompoundPlaceholder(text) ? '' : text;
}
// A damaged row whose field getter throws reads as that field
// missing; the rest of the shared list still renders.
const searchShareSafeGet = (row, key) => { try { return row?.[key]; } catch { return undefined; } };
// Strict money in rupees -> integer cents, or null (see dues below).
function searchShareMoneyCents(value) {
  let rupees;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    rupees = value;
  } else if (typeof value === 'string') {
    let text = cleanSearchResultsShareText(value).replace(/\u066C/g, ',').replace(/\u066B/g, '.');
    text = text.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/^\+(?=\d)/, '').replace(/(\d)\.$/, '$1');
    if (/^-?\d{1,3}(?: \d{3})+(?:\.\d{1,2})?$/.test(text) || /^-?\d{1,2}(?: \d{2})* \d{3}(?:\.\d{1,2})?$/.test(text)) text = text.replace(/ /g, ',');
    if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
    rupees = Number(text.replace(/,/g, ''));
  } else return null;
  const cents = Math.round(rupees * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(rupees * 100 - cents) > 1e-6) return null;
  return cents;
}

function escapeSearchResultsShareHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

// A missing, boolean or blank figure is not a number, never zero:
// Number(null) is 0 and Number(true) is 1, and both would invent an
// amount out of nothing. The value is the row's dues in rupees; the
// result is in integer cents.
export function searchResultsShareDuesCents(row) {
  return searchShareMoneyCents(searchShareSafeGet(row, 'totalDues'));
}

// Min-0 decimals, grouped like the other live lines: 250000 cents
// reads '2,500', 100050 cents reads '1,000.5'.
export function formatSearchResultsShareAmount(cents) {
  let value = null;
  if (typeof cents === 'number' && Number.isSafeInteger(cents)) value = cents;
  else if (typeof cents === 'string') {
    let text = cleanSearchResultsShareText(cents).replace(/\u066C/g, ',');
    text = text.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/^\+(?=\d)/, '');
    if (/^-?\d{1,3}(?: \d{3})+$/.test(text) || /^-?\d{1,2}(?: \d{2})* \d{3}$/.test(text)) text = text.replace(/ /g, ',');
    if (/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})$/.test(text)) {
      const parsed = Number(text.replace(/,/g, ''));
      if (Number.isSafeInteger(parsed)) value = parsed;
    }
  }
  const safe = value === null || value === 0 ? 0 : value;
  return (safe / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// The status in plain words: the row's own account-status labels
// first (Overdue, Due, Paid up, then Suspended, then New), joined
// the way the row shows them; a row without labels falls back to
// its billing tag in plain words, exactly as the row renders it.
// A row with neither reads as status not recorded, never a guess.
function searchResultsShareStatusText(row) {
  const seen = new Set();
  const rawLabels = searchShareSafeGet(row, 'accountStatusLabels');
  const rawList = [];
  if (Array.isArray(rawLabels)) {
    let len = 0;
    try { len = Math.min(rawLabels.length || 0, 50); } catch { len = 0; }
    for (let i = 0; i < len; i += 1) {
      try { rawList.push(rawLabels[i]); } catch { /* one damaged label drops */ }
    }
  }
  const labels = rawList
    .map((label) => cleanSearchResultsShareText(label).replace(/[.!]+$/, '').trim())
    .filter((label) => {
      const key = label.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!label || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (labels.length > 0) return labels.join(' · ');
  const billingRaw = searchShareSafeGet(row, 'billingStatus');
  // 'not-set' is a real billing state, not a placeholder here.
  if (typeof billingRaw === 'string' && searchSharePlaceholderKey(billingRaw.trim()) === 'notset') return 'Not set';
  const billing = cleanSearchResultsShareText(billingRaw).toLowerCase().replace(/[^a-z]/g, '');
  if (billing === 'paid' || billing === 'paidup') return 'Paid';
  if (billing === 'partial' || billing === 'partpaid' || billing === 'partiallypaid') return 'Partial';
  if (billing === 'pending') return 'Pending';
  if (billing === 'overdue') return 'Overdue';
  if (billing === 'due') return 'Due';
  if (billing === 'unpaid') return 'Unpaid';
  if (billing === 'suspended') return 'Suspended';
  if (billing === 'new') return 'New';
  if (billing !== '') return 'Not set';
  return 'status not recorded';
}

// One customer, one line: name, mohalla, phone, dues in PKR,
// status. A row that is not an object is not a customer and
// renders nothing.
export function searchResultsShareLineText(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return '';
  const name = cleanSearchResultsShareText(searchShareSafeGet(row, 'name')) || 'Customer';
  const mohalla = cleanSearchResultsShareText(searchShareSafeGet(row, 'mohalla'))
    || cleanSearchResultsShareText(searchShareSafeGet(row, 'area'))
    || 'Unassigned';
  const phone = cleanSearchResultsShareText(searchShareSafeGet(row, 'phone')) || 'no phone';
  const duesCents = searchResultsShareDuesCents(row);
  const dues = duesCents === null
    ? 'dues not recorded'
    : `PKR ${formatSearchResultsShareAmount(duesCents)}`;
  const status = searchResultsShareStatusText(row);
  return `${name} · ${mohalla} · ${phone} · ${dues} · ${status}`;
}

// The whole list: a heading with the count, then one numbered line
// per customer, in the order given. A search with no results shares
// nothing — an empty string, never a heading over an empty list.
export function searchResultsShareText(results) {
  const rows = (Array.isArray(results) ? results : [])
    .filter((row) => row && typeof row === 'object' && !Array.isArray(row));
  if (rows.length === 0) return '';
  const heading = rows.length === 1
    ? 'Customer list (1 customer)'
    : `Customer list (${rows.length} customers)`;
  const lines = rows.map((row, index) => `${index + 1}. ${searchResultsShareLineText(row)}`);
  return [heading, ...lines].join('\n');
}

// The draft as shown: heading, the list text exactly as it will go
// out, and Send / Dismiss. The buttons only ask; the wiring sends
// or dismisses, and nothing here posts anything.
export function searchResultsShareDraftHtml(text) {
  if (!text || typeof text !== 'string') return '';
  text = text.normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u0640\u00ad\u061c]/g, '')
    .replace(/\r\n?/g, '\n').trim();
  if (text === '' || SEARCH_SHARE_PLACEHOLDER_KEYS.has(searchSharePlaceholderKey(text)) || searchShareIsCompoundPlaceholder(text)) return '';
  return `<div class="srs-share-draft" role="region" aria-label="${escapeSearchResultsShareHtml(SEARCH_RESULTS_SHARE_DRAFT_HEADING_TEXT)}">`
    + `<p class="srs-share-draft-heading">${escapeSearchResultsShareHtml(SEARCH_RESULTS_SHARE_DRAFT_HEADING_TEXT)}</p>`
    + `<pre class="srs-share-draft-text">${escapeSearchResultsShareHtml(text)}</pre>`
    + '<div class="srs-share-draft-actions">'
    + `<button type="button" class="primary-button" data-srs-send>${escapeSearchResultsShareHtml(SEARCH_RESULTS_SHARE_SEND_TEXT)}</button>`
    + `<button type="button" class="secondary-button" data-srs-dismiss>${escapeSearchResultsShareHtml(SEARCH_RESULTS_SHARE_DISMISS_TEXT)}</button>`
    + '</div></div>';
}
