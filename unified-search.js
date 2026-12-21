/*
 * Plan 468 — unified search across customers and ledger.
 *
 * The operator used to choose up front whether to search customers
 * or search the ledger, but the question at the counter is often
 * just "find everything about Ahmed" — his profile and his payments
 * together. This module is the missing piece: the payments side of
 * the fast search sheet, so one typed query answers the whole
 * question in two labelled groups — the matching customers above,
 * the matching ledger entries below — instead of two separate
 * searches on two screens.
 *
 * Nothing here is a new matcher. The payments side reads the ledger
 * exactly the way the ledger's own live search reads it: the same
 * three-character threshold, the same name, phone, amount, and
 * customer-number matching (with the same phonetic matcher for
 * Roman-Urdu spelling variants), the same order the ledger arrives
 * in. The date on each row reads the way the payments list reads
 * it, and the amount is PKR only, never converted. A voided entry
 * still lists as history, the way the ledger lists it — labelled
 * Voided, never counted as collected cash.
 *
 * The module is pure and reads only: it takes the app state and the
 * typed query and returns plain data or an HTML string. It never
 * changes any customer, bill, or payment record, adds no customer,
 * and keeps no store. The customer chips on the sheet do not narrow
 * the payments: the section follows the typed query only, exactly
 * as the ledger's own live search does.
 */

import { listTransactions } from './core.js';
import { searchLedgerLive, normalizeLiveLedgerSearch } from './ledger-live-search.js';
import { paymentDayLabel } from './payments-list.js';

/** The payments side goes live at three typed characters, the same threshold as the ledger's own live search. */
export const UNIFIED_SEARCH_MIN_CHARS = 3;


const foldUnifiedText = (value) => {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  return String(value).normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u0640\u00ad\u061c]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
};
// Placeholder band by canonical key, so 'unknown', 'TBD', '--',
// 'n.a.' and 'not available' are the same never-typed value as the
// old 'n/a'/'-' spellings, in display fields and in the query box.
const UNIFIED_PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'notavailable', 'unknown', 'unnamed', 'noname', 'undefined',
  'nan', 'todo', 'tbd', 'xxx', 'objectobject']);
const unifiedPlaceholderKey = (text) => text.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
// Compound placeholders ('Unknown Father', 'Mr. Unknown', 'Unknown
// Method') are the same never-typed value with a filler word stuck
// on: a core placeholder word plus only filler words reads empty,
// while a real name carrying one of those words stays.
const UNIFIED_PLACEHOLDER_CORE = new Set(['unknown', 'unnamed', 'noname',
  'na', 'null', 'none', 'nil', 'tbd', 'todo', 'xxx', 'undefined', 'nan']);
const UNIFIED_PLACEHOLDER_FILLER = new Set([...UNIFIED_PLACEHOLDER_CORE,
  'mr', 'mrs', 'ms', 'father', 'mother', 'payer', 'method', 'area',
  'number', 'customer', 'status', 'name', 'not', 'available', 'set',
  'recorded', 'the', 'a', 'an']);
const unifiedIsCompoundPlaceholder = (text) => {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  return words.length > 1 && words.some((w) => UNIFIED_PLACEHOLDER_CORE.has(w))
    && words.every((w) => UNIFIED_PLACEHOLDER_FILLER.has(w));
};

function cleanUnifiedDisplay(value) {
  const text = foldUnifiedText(value).replace(/\s+/g, ' ').trim();
  return UNIFIED_PLACEHOLDER_KEYS.has(unifiedPlaceholderKey(text)) || unifiedIsCompoundPlaceholder(text) ? '' : text;
}
function cleanUnifiedQuery(query) {
  if (typeof query !== 'string') return '';
  const text = foldUnifiedText(query).replace(/\s+/g, ' ').trim();
  return UNIFIED_PLACEHOLDER_KEYS.has(unifiedPlaceholderKey(text)) || unifiedIsCompoundPlaceholder(text) ? '' : text;
}
// A damaged record whose field getter throws reads as that field
// missing; the rest of the section still renders.
const unifiedSafeGet = (entry, key) => { try { return entry?.[key]; } catch { return undefined; } };
// Strict money in rupees -> integer cents, or null: Urdu digits and
// grouped thousands are real typing; booleans, lists, hex, exponent
// and sub-cent figures invent an amount nobody recorded.
function unifiedAmountCents(value) {
  let rupees;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    rupees = value;
  } else if (typeof value === 'string') {
    let text = foldUnifiedText(value).trim().replace(/\u066C/g, ',').replace(/\u066B/g, '.');
    // Currency word, leading plus, trailing dot and space-grouped
    // thousands are how the amount is typed at the counter.
    text = text.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/^\+(?=\d)/, '').replace(/(\d)\.$/, '$1');
    if (/^-?\d{1,3}(?: \d{3})+(?:\.\d{1,2})?$/.test(text) || /^-?\d{1,2}(?: \d{2})* \d{3}(?:\.\d{1,2})?$/.test(text)) text = text.replace(/ /g, ',');
    if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
    rupees = Number(text.replace(/,/g, ''));
  } else return null;
  const cents = Math.round(rupees * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(rupees * 100 - cents) > 1e-6) return null;
  return cents;
}
function unifiedCustomerNumberText(value) {
  const text = foldUnifiedText(value).trim().replace(/^#\s*/, '').replace(/^\+(?=\d)/, '')
    .replace(/(\d)\.$/, '$1').replace(/^(\d[\d ]*\d)$/, (m) => m.replace(/ /g, ''));
  if (!/^\d+$/.test(text) || /^0+$/.test(text)) return '—';
  return text.replace(/^0+(?=\d)/, '');
}
const UNIFIED_METHODS = { cash: 'Cash', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', banktransfer: 'Bank Transfer', bank: 'Bank', online: 'Online', cheque: 'Cheque', check: 'Cheque' };
function unifiedMethodText(value) {
  const text = cleanUnifiedDisplay(value);
  if (!text) return 'Other';
  return UNIFIED_METHODS[text.toLowerCase().replace(/[^a-z]/g, '')] || text;
}
const UNIFIED_TAKEN_BACK = new Set(['true', 'yes', 'y', 'on', 'voided', 'void',
  'cancelled', 'canceled', 'reversed', 'trashed', 'deleted', 'removed',
  'refunded', 'returned', 'chargeback', 'optout', 'mergedinto', 'gone']);
const unifiedWordKey = (value) => cleanUnifiedDisplay(value).toLowerCase().replace(/[^a-z]/g, '');
function unifiedIsVoided(entry) {
  const flag = unifiedSafeGet(entry, 'voided');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && UNIFIED_TAKEN_BACK.has(unifiedWordKey(flag))) return true;
  const isVoided = unifiedSafeGet(entry, 'isVoided');
  if (isVoided === true || isVoided === 1
    || (typeof isVoided === 'string' && UNIFIED_TAKEN_BACK.has(unifiedWordKey(isVoided)))) return true;
  // A stamped void/delete moment is taken back however it is spelt;
  // a placeholder stamp is a migration artefact, not a void.
  for (const key of ['voidedAt', 'deletedAt']) {
    const stamp = cleanUnifiedDisplay(unifiedSafeGet(entry, key));
    if (stamp) return true;
  }
  // 'not voided' keys to 'notvoided', never a taken-back word.
  return UNIFIED_TAKEN_BACK.has(unifiedWordKey(unifiedSafeGet(entry, 'status')));
}
// A real calendar day only: Urdu digits and a datetime prefix read
// fine; an impossible day, year zero or junk reads as no date.
function unifiedDateText(value) {
  const text = foldUnifiedText(value).trim();
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(?:Z|([+-])(\d{1,2}):?(\d{2}))?)?$/.exec(text);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12) return '';
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] || 0) > 59)) return '';
  // An impossible zone offset is no recorded moment at all.
  if (m[8] !== undefined && (Number(m[8]) > 14 || Number(m[9]) > 59)) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const pad = (n) => String(n).padStart(2, '0');
  return day >= 1 && day <= days ? `${m[1]}-${pad(month)}-${pad(day)}` : '';
}
// Display rows only: a non-record never counts, and the same payment
// id never lists twice.
function cleanUnifiedEntries(entries) {
  const seen = new Set();
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const rawId = cleanUnifiedDisplay(unifiedSafeGet(entry, 'paymentId') ?? unifiedSafeGet(entry, 'id')).toLowerCase();
    // Canonical matching key only (stored id untouched): 'P-001',
    // 'p001', 'p.001' and '#p 001' are one payment. Hash-zero ids
    // are one id; placeholder ids never dedupe rows.
    const canon = rawId.replace(/[^a-z0-9]/g, '');
    const id = /^0+$/.test(canon) ? '0' : canon;
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** The total, formatted the way the ledger's summary bar shows it. */
function formatUnifiedSearchPkrAmount(amount) {
  const cents = unifiedAmountCents(amount);
  if (cents === null || cents < 0) return 'PKR —';
  return `PKR ${Math.round(cents / 100).toLocaleString('en-PK')}`;
}

/** Escapes HTML characters for safe template string interpolation. */
function escapeUnifiedSearchHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * The ledger entries matching the typed query, in ledger order.
 * An inactive query — blank, one or two characters, or a
 * non-string value — returns no entries at all, so the payments
 * section stays hidden until the search goes live; the full
 * ledger is never dumped into the sheet. The input state and its
 * entries are never mutated — the result is a new array.
 */
export function searchUnifiedPayments(state, query) {
  const search = normalizeLiveLedgerSearch(cleanUnifiedQuery(query));
  if (!search.active) return [];
  if (!state || !Array.isArray(state.customers)) return [];
  return cleanUnifiedEntries(searchLedgerLive(listTransactions(state), search.query));
}

/** The plain message for a typed query that matches no payment. */
export function unifiedPaymentsEmptyText(query) {
  const search = normalizeLiveLedgerSearch(cleanUnifiedQuery(query));
  if (!search.active) return '';
  return `No payments match "${search.query}".`;
}

/**
 * One payment row: the payer's name, the day label and method,
 * and the amount in PKR. The row reuses the search sheet's own
 * card shell for its look, but it carries no customer id and no
 * action buttons — it is a read-only display row, so the sheet's
 * keyboard navigation and click delegation never touch it. A
 * voided entry reads Voided on the amount label, never Paid.
 */
function unifiedPaymentRowHtml(entry, today) {
  const number = unifiedCustomerNumberText(unifiedSafeGet(entry, 'customerNumber'));
  const name = cleanUnifiedDisplay(unifiedSafeGet(entry, 'customerName')) || cleanUnifiedDisplay(unifiedSafeGet(entry, 'paidBy')) || 'Customer';
  const day = paymentDayLabel(unifiedDateText(unifiedSafeGet(entry, 'date')), today);
  const method = unifiedMethodText(unifiedSafeGet(entry, 'method'));
  const voided = unifiedIsVoided(entry);
  return `
    <article class="fcs-card">
      <div class="fcs-card-main">
        <div class="fcs-avatar">#${escapeUnifiedSearchHtml(String(number))}</div>
        <div class="fcs-info">
          <div class="fcs-name-row">
            <strong class="fcs-name">${escapeUnifiedSearchHtml(name)}</strong>
          </div>
          <div class="fcs-meta-row">
            <span>${escapeUnifiedSearchHtml(day)} · ${escapeUnifiedSearchHtml(method)}</span>
          </div>
        </div>
        <div class="fcs-dues-col">
          <span class="fcs-dues-label">${voided ? 'Voided' : 'Paid'}</span>
          <strong class="fcs-dues-val${voided ? '' : ' settled'}">${escapeUnifiedSearchHtml(formatUnifiedSearchPkrAmount(unifiedSafeGet(entry, 'amount')))}</strong>
        </div>
      </div>
    </article>`;
}

/**
 * The labelled Payments section HTML for the fast search sheet:
 * a "Payments" header with the count, then one row per matched
 * entry. An active search with no match says so plainly under
 * the header, so each group speaks for itself. An inactive
 * search returns '' — the section hides entirely until three
 * characters are typed.
 */
export function unifiedPaymentsSectionHtml(entries, query, today) {
  const search = normalizeLiveLedgerSearch(cleanUnifiedQuery(query));
  if (!search.active) return '';
  const list = cleanUnifiedEntries(entries);
  const countWord = list.length === 1 ? 'payment' : 'payments';
  const rows = list.map((entry) => unifiedPaymentRowHtml(entry, today)).join('');
  return `
    <div class="fcs-section-header">
      <h3 class="fcs-section-title">Payments</h3>
      <span class="fcs-count-badge">${list.length} ${countWord}</span>
    </div>
    ${rows || `<div class="fcs-meta-row"><span>${escapeUnifiedSearchHtml(unifiedPaymentsEmptyText(query))}</span></div>`}
  `;
}
