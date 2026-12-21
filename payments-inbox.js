/**
 * payments-inbox.js - Easypaisa Payments Inbox module (#305).
 *
 * Provides a dedicated Payments Inbox view (#/easypaisa) that:
 * 1. Synchronizes transaction rows from John's published Google Sheet CSV (or web app)
 *    and supports manual paste, CSV upload, and PDF statement imports.
 * 2. Displays Today & This Month Sent vs Received KPI summary cards.
 * 3. Filters transactions by Direction, Status, Search query, and Date.
 * 4. Matches incoming payments by sender phone to existing CRM customers.
 * 5. Provides one-tap "Record Payment" writing directly to the customer ledger via core addPayment,
 *    strictly de-duplicated by Transaction ID against existing payments, with toast confirmation & undo.
 *
 * Part of GitHub Issue #305 (OfferPk/shahdara-isp-billing).
 */

import {
  parseEasypaisaEmail,
  parseEasypaisaEmails,
  parseEasypaisaCsv,
  normalizeEasypaisaPhone,
  parseEasypaisaAmount,
  parsePakistanDateTime,
  inboxContentHash
} from './easypaisa-parser.js';

import {
  addPayment,
  findDuplicatePaymentReference,
  formatPKR,
  calculatePaymentAllocations,
  setPaymentWalletVerified
} from './core.js';

import {
  voidPayment,
  loadVoidPayments,
  saveVoidPayments
} from './payment-void-audit.js';

import { buildWalletReconciliation } from './wallet-reconciliation.js';

import { loadSuspensePayments, unclaimedSuspense } from './suspense-payments.js';

// More Tab & Wallet Inbox Polish (Nov 2026): the toolbar + empty state
// lose their last 3D emoji — ClipboardList (Paste SMS / CSV) and Inbox
// (empty state) come from the DS-0 set via direct dsIcon() calls: the
// inbox renders after startup, so the nav.js bootstrapper (static
// markup only) never sees these templates.
import { dsIcon } from './ds-icons.js';

export const PAKISTAN_TIME_ZONE = 'Asia/Karachi';

// Re-audit helpers (Slot 3 QC refill): stored rows can arrive from CSV /
// sheet / backup spellings, so flags, keys and dates are read by meaning,
// never by raw truthiness. Stored record/schema/method strings unchanged.
const INVISIBLE_MARKS = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u061c\u0640]/g;
function cleanMarks(value) {
  return String(value ?? '').replace(INVISIBLE_MARKS, '');
}
function flagValue(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  if (typeof value === 'string') {
    const v = cleanMarks(value).trim().toLowerCase().replace(/[.!]+$/, '');
    if (['true', 'yes', 'y', '1', '01', 'recorded', 'archived', 'void', 'voided'].includes(v)) return true;
    if (['false', 'no', 'n', '0', '00', '', 'unrecorded', 'active'].includes(v)) return false;
  }
  return Boolean(value);
}
function isRecordedRow(item) { return flagValue(item?.recorded); }
function isArchivedCustomer(c) { return flagValue(c?.archived); }
function canonicalKey(value) {
  if (value === null || value === undefined) return '';
  const v = cleanMarks(value).trim();
  if (/^(?:n\/?a|none|null|undefined|-|—|–|\(none\))\.?$/i.test(v)) return '';
  return v;
}
function validMonth(value) {
  const v = cleanMarks(value).trim();
  const m = /^(\d{4})[-/.](\d{1,2})$/.exec(v);
  if (!m) return '';
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? `${m[1]}-${String(month).padStart(2, '0')}` : '';
}
function rowDateKey(item) {
  const raw = cleanMarks(item?.date || (item?.datetimeIso ? String(item.datetimeIso).slice(0, 10) : '')).trim();
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(raw);
  if (!m) return raw;
  const month = Number(m[2]); const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return raw;
  return `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function sortStamp(item) {
  return cleanMarks(item?.datetimeIso || item?.date || '').trim();
}
function foldDigits(value) {
  return cleanMarks(value).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}


export function dateKey(date = new Date()) {
  let d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) d = new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: PAKISTAN_TIME_ZONE
    }).formatToParts(d).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export const INBOX_STORAGE_KEY = 'easypaisaInbox.items';
export const INBOX_SETTINGS_KEY = 'easypaisaInbox.settings';

// Sharafat 59 (D1(c)): the inbox keeps at most this many rows in
// localStorage. 2,000 typical rows ≈ 397 KB, under 8% of the ~5 MB
// budget the ledger shares. The cap is enforced by planInboxCap, which
// drops the oldest RECORDED rows first — never an unrecorded one.
export const INBOX_MAX_ROWS = 2000;

export const DEFAULT_SETTINGS = {
  sheetUrl: '',
  ownerNumber: '',
  autoMatchPhone: true
};

/**
 * Loads inbox settings from localStorage.
 *
 * @returns {{ sheetUrl: string, ownerNumber: string, autoMatchPhone: boolean }}
 */
export function getInboxSettings() {
  try {
    const raw = localStorage.getItem(INBOX_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      sheetUrl: typeof parsed.sheetUrl === 'string' ? parsed.sheetUrl.trim() : DEFAULT_SETTINGS.sheetUrl,
      ownerNumber: typeof parsed.ownerNumber === 'string' ? normalizeEasypaisaPhone(parsed.ownerNumber) || DEFAULT_SETTINGS.ownerNumber : DEFAULT_SETTINGS.ownerNumber,
      autoMatchPhone: parsed.autoMatchPhone === undefined ? true : flagValue(parsed.autoMatchPhone)
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Saves inbox settings to localStorage.
 *
 * @param {Object} settings
 */
export function saveInboxSettings(settings) {
  try {
    const current = getInboxSettings();
    const input = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
    const updated = {
      sheetUrl: typeof input.sheetUrl === 'string' ? input.sheetUrl.trim() : current.sheetUrl,
      ownerNumber: normalizeEasypaisaPhone(input.ownerNumber || current.ownerNumber),
      autoMatchPhone: input.autoMatchPhone === undefined ? current.autoMatchPhone : flagValue(input.autoMatchPhone)
    };
    localStorage.setItem(INBOX_SETTINGS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return getInboxSettings();
  }
}

/**
 * Loads all cached inbox items from localStorage.
 *
 * @returns {Object[]}
 */
export function loadInboxItems() {
  try {
    const raw = localStorage.getItem(INBOX_STORAGE_KEY);
    if (!raw) return [];
    const items = JSON.parse(String(raw).replace(/^\ufeff/, ''));
    return Array.isArray(items) ? items.filter(item => item && typeof item === 'object' && !Array.isArray(item)) : [];
  } catch {
    return [];
  }
}

/**
 * Plans the inbox cap for a list without writing anything.
 *
 * Sharafat 59 (D1(c)): the cap drops the oldest RECORDED rows first —
 * a recorded row is already safe in the ledger, while an unrecorded row
 * is a live transfer with nowhere else to go. The surviving rows keep
 * their input order (the cap never re-sorts the list); only the drop
 * set is chosen by recorded-first order, newest-first inside each
 * partition (date desc, row-key tiebreak, same as the merge sort).
 * When the unrecorded rows alone exceed the cap, no row can be dropped
 * safely — the plan refuses (`wouldDropUnrecorded: true`) and the
 * caller must not save the new list (D4(a)).
 *
 * @param {Object[]} [items=[]]
 * @returns {{ saved: Object[], dropped: number, droppedUnrecorded: number, droppedRecorded: number, wouldDropUnrecorded: boolean }}
 */
export function planInboxCap(items = []) {
  const list = Array.isArray(items) ? items : [];
  const unrecorded = list.filter(item => !isRecordedRow(item));
  const recorded = list.filter(item => isRecordedRow(item));
  if (unrecorded.length > INBOX_MAX_ROWS) {
    return { saved: list, dropped: 0, droppedUnrecorded: 0, droppedRecorded: 0, wouldDropUnrecorded: true };
  }
  const keepRecordedCount = INBOX_MAX_ROWS - unrecorded.length;
  const recordedNewest = [...recorded].sort((a, b) => {
    return sortStamp(b).localeCompare(sortStamp(a)) || inboxRowKey(b).localeCompare(inboxRowKey(a));
  });
  const keptRecorded = new Set(recordedNewest.slice(0, keepRecordedCount));
  const saved = list.filter(item => !isRecordedRow(item) || keptRecorded.has(item));
  const droppedRecorded = recorded.length - keptRecorded.size;
  return { saved, dropped: droppedRecorded, droppedUnrecorded: 0, droppedRecorded, wouldDropUnrecorded: false };
}

/**
 * Saves inbox items array to localStorage.
 *
 * Sharafat 59 (D2(a)): returns a result object instead of the bare
 * array — `{ saved, dropped, droppedUnrecorded, droppedRecorded,
 * wouldDropUnrecorded, ok, refused }`. `ok: false` on a `setItem`
 * throw (the old catch returned the UNSLICED input, so a caller could
 * not tell a quota failure from a save); `refused: true` when the cap
 * cannot be met without dropping an unrecorded row — nothing is
 * written then (D4(a)).
 *
 * @param {Object[]} items
 * @returns {{ saved: Object[], dropped: number, droppedUnrecorded: number, droppedRecorded: number, wouldDropUnrecorded: boolean, ok: boolean, refused: boolean }}
 */
export function saveInboxItems(items) {
  const plan = planInboxCap(items);
  if (plan.wouldDropUnrecorded) {
    return { ...plan, ok: false, refused: true };
  }
  try {
    localStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(plan.saved));
    return { ...plan, ok: true, refused: false };
  } catch {
    return { saved: [], dropped: 0, droppedUnrecorded: 0, droppedRecorded: 0, wouldDropUnrecorded: false, ok: false, refused: false };
  }
}

/**
 * Sharafat 59 (D2(a)): the cap-drop tail for an import toast, composing
 * with Sharafat 58's kept/dropped/duplicate counts instead of replacing
 * them. Empty when nothing was dropped at the cap.
 *
 * @param {{ dropped: number }} capResult
 * @returns {string}
 */
export function formatCapDrop(capResult) {
  const dropped = Math.floor(Number(capResult?.dropped));
  return Number.isFinite(dropped) && dropped > 0 ? ` · ${dropped} dropped at cap` : '';
}

/**
 * Calculates Today and This Month Sent vs Received totals, plus counts.
 *
 * @param {Object[]} items
 * @param {Date} [referenceDate]
 * @returns {Object}
 */
export function calculateInboxTotals(items = [], referenceDate = new Date()) {
  const todayDateStr = dateKey(referenceDate);
  const currentMonthStr = todayDateStr.slice(0, 7);

  let todayReceived = 0;
  let todayReceivedCount = 0;
  let todaySent = 0;
  let todaySentCount = 0;

  let monthReceived = 0;
  let monthReceivedCount = 0;
  let monthSent = 0;
  let monthSentCount = 0;

  let totalReceived = 0;
  let totalSent = 0;
  let unrecordedCount = 0;
  let needsReviewCount = 0;
  let unreadableCount = 0;

  const rows = (Array.isArray(items) ? items : []).filter(item => item && typeof item === 'object' && !Array.isArray(item));
  for (const item of rows) {
    const foldedAmount = typeof item.amount === 'string' ? foldDigits(item.amount).trim() : item.amount;
    const hexAmount = typeof foldedAmount === 'string' && /^[+-]?0x[0-9a-f]+$/i.test(foldedAmount);
    const amt = hexAmount ? 0 : Number(foldedAmount || 0);
    // Sharafat 54: a stored amount Number() cannot parse ("abc",
    // "1,000") is NaN, and adding it would poison every total it
    // touches to NaN. Skip such amounts from the money sums only —
    // the counts below still move for the row. Unreadable is
    // present-but-not-finite via Number(): item.amount is not
    // null/undefined/'' AND Number(item.amount) is not finite — so
    // "abc", "1,000" and an in-memory NaN count, null/undefined/''
    // stay 0, and true still counts as PKR 1 (Number(true) is 1,
    // finite). The test is on Number(item.amount), not on amt: amt
    // has already been through `|| 0`, which would mask an
    // in-memory NaN to 0.
    const unreadable = hexAmount || (item.amount !== null && item.amount !== undefined && item.amount !== '' && !Number.isFinite(Number(foldedAmount)));
    if (unreadable) {
      unreadableCount++;
    }
    const date = rowDateKey(item);
    const isToday = date === todayDateStr;
    const isThisMonth = date.slice(0, 7) === currentMonthStr;

    if (cleanMarks(item.status).trim().toLowerCase() === 'needs review') {
      needsReviewCount++;
    }

    const direction = cleanMarks(item.direction).trim().toLowerCase();
    if (direction === 'received') {
      if (!unreadable) {
        totalReceived += amt;
        if (isToday) {
          todayReceived += amt;
        }
        if (isThisMonth) {
          monthReceived += amt;
        }
      }
      if (isToday) {
        todayReceivedCount++;
      }
      if (isThisMonth) {
        monthReceivedCount++;
      }
      if (!isRecordedRow(item)) {
        unrecordedCount++;
      }
    } else if (direction === 'sent') {
      if (!unreadable) {
        totalSent += amt;
        if (isToday) {
          todaySent += amt;
        }
        if (isThisMonth) {
          monthSent += amt;
        }
      }
      if (isToday) {
        todaySentCount++;
      }
      if (isThisMonth) {
        monthSentCount++;
      }
    }
  }

  return {
    today: {
      date: todayDateStr,
      received: Math.round(todayReceived * 100) / 100,
      receivedCount: todayReceivedCount,
      sent: Math.round(todaySent * 100) / 100,
      sentCount: todaySentCount
    },
    month: {
      month: currentMonthStr,
      received: Math.round(monthReceived * 100) / 100,
      receivedCount: monthReceivedCount,
      sent: Math.round(monthSent * 100) / 100,
      sentCount: monthSentCount
    },
    total: {
      received: Math.round(totalReceived * 100) / 100,
      sent: Math.round(totalSent * 100) / 100,
      unrecordedCount,
      needsReviewCount,
      unreadableCount,
      totalCount: rows.length
    }
  };
}

/**
 * Matches customers by phone number (sender phone for received transfers).
 *
 * Sharafat 56: returns ALL matches — two customers sharing one phone is
 * ambiguous, never a silent first-match pick. Both the primary `phone`
 * and the legacy `customerPhone` alias count as holders (house precedent:
 * `findPhoneConflicts` core.js:795); a phone-vs-alias pair sharing one
 * number IS ambiguous, while one customer matching via both fields counts
 * once (dedupe by customer id).
 *
 * @param {string} phone
 * @param {Object[]} customers
 * @returns {{ match: Object|null, matches: Object[], ambiguous: boolean }}
 */
export function matchCustomerByPhone(phone, customers = []) {
  const none = { match: null, matches: [], ambiguous: false };
  if (!phone || !Array.isArray(customers)) return none;
  const normPhone = normalizeEasypaisaPhone(phone);
  if (!normPhone) return none;

  const matches = [];
  const seenIds = new Set();
  for (const c of customers) {
    if (!c || typeof c !== 'object' || isArchivedCustomer(c)) continue;
    const heldPhones = [normalizeEasypaisaPhone(c.phone), normalizeEasypaisaPhone(c.customerPhone)];
    const identity = c.id === null || c.id === undefined || c.id === '' ? c : String(c.id);
    if (heldPhones.includes(normPhone) && !seenIds.has(identity)) {
      seenIds.add(identity);
      matches.push(c);
    }
  }
  return { match: matches.length === 1 ? matches[0] : null, matches, ambiguous: matches.length > 1 };
}

/**
 * Matches customers by name (sender name on a payment receipt).
 *
 * Photo se Hisaab advanced (2026-12-01): app receipts print the
 * sender's account MASKED, so the sender phone is structurally
 * absent and matchCustomerByPhone can never match — the sender NAME
 * is the only identifier. Same { match, matches, ambiguous } shape
 * as the phone matcher: exact normalised match first, then an
 * all-token match (every token of the receipt name appears in the
 * customer name, in any order — "Rub Khan" matches "Muhammad Abdul
 * Rub Khan"). A shared / ambiguous name never auto-picks; the
 * review screen's customer picker is the decider. Archived
 * customers are skipped, exactly like the phone matcher.
 *
 * @param {string} name
 * @param {Object[]} customers
 * @returns {{ match: Object|null, matches: Object[], ambiguous: boolean }}
 */
const NAME_HONORIFICS = new Set([
  'mr', 'mrs', 'miss', 'ms', 'dr', 'ch', 'chaudhry', 'chaudhary',
  'raja', 'malik', 'haji', 'mian', 'syed', 'shah', 'bibi', 'begum'
]);

export function normalizeCustomerName(name) {
  if (!name || typeof name !== 'string') return '';
  if (/^(?:n\/?a|none|null|undefined|-|—|–|\(none\))\.?$/i.test(cleanMarks(name).trim())) return '';
  const tokens = cleanMarks(name)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,;:'"()\[\]{}]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter(token => !NAME_HONORIFICS.has(token));
  return tokens.join(' ');
}

export function matchCustomerByName(name, customers = []) {
  const none = { match: null, matches: [], ambiguous: false };
  const normName = normalizeCustomerName(name);
  if (!normName || !Array.isArray(customers)) return none;
  const wanted = normName.split(' ');

  const active = [];
  const seenCustomers = new Set();
  for (const c of customers) {
    if (!c || typeof c !== 'object' || isArchivedCustomer(c)) continue;
    const identity = c.id === null || c.id === undefined || c.id === '' ? c : String(c.id);
    if (seenCustomers.has(identity)) continue;
    seenCustomers.add(identity);
    const normCustomer = normalizeCustomerName(typeof c.name === 'string' ? c.name : '');
    if (normCustomer) active.push({ customer: c, norm: normCustomer });
  }

  const exact = active.filter(row => row.norm === normName).map(row => row.customer);
  if (exact.length) {
    return { match: exact.length === 1 ? exact[0] : null, matches: exact, ambiguous: exact.length > 1 };
  }
  const tokenMatches = active
    .filter(row => {
      const have = new Set(row.norm.split(' '));
      return wanted.every(token => have.has(token));
    })
    .map(row => row.customer);
  return {
    match: tokenMatches.length === 1 ? tokenMatches[0] : null,
    matches: tokenMatches,
    ambiguous: tokenMatches.length > 1
  };
}

/**
 * Finds best candidate bill month for recording payment (earliest month with
 * a real balance per the allocation engine, or current month).
 *
 * @param {Object} customer
 * @param {string} dateStr 'YYYY-MM-DD'
 * @param {Date} [referenceDate]
 * @returns {string} Month 'YYYY-MM'
 */
export function findCandidateBillMonth(customer, dateStr, referenceDate = new Date()) {
  const currentMonth = dateKey(referenceDate).slice(0, 7);
  if (!customer || !Array.isArray(customer.bills)) return currentMonth;

  // Look for unpaid / pending bills, sorted earliest first
  const sortedBills = customer.bills
    .filter(b => b && typeof b === 'object' && validMonth(b.month))
    .map(b => ({ ...b, month: validMonth(b.month) }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // Sharafat 55: the earliest month with a real balance comes from the
  // allocation engine (the figure Quick Collect already uses) — the old
  // dueAmount-vs-payments comparison cannot see late fees, concessions,
  // referral/feeder credits or FIFO credit. The engine throws on dateless
  // payments (order-dependently), so on throw fall back to the old
  // comparison instead of breaking the record.
  let allocations = null;
  try {
    allocations = calculatePaymentAllocations({ customers: [customer] });
  } catch {
    allocations = null;
  }
  for (const b of sortedBills) {
    if (allocations) {
      // QC pattern: balanceDueCents > 0; null (unpriced bill) is skipped.
      const balance = allocations.forMonth(customer.id, b.month)?.balanceDueCents;
      if (typeof balance === 'number' && balance > 0) {
        return b.month;
      }
    } else {
      const due = Number(foldDigits(b.dueAmount ?? '').replace(/[^0-9.+-]/g, '') || 0);
      const paid = (Array.isArray(b.payments) ? b.payments : []).filter((p) => !flagValue(p?.voided)).reduce((sum, p) => sum + (Number(foldDigits(p?.amount ?? '')) || 0), 0);
      if (due > paid || cleanMarks(b.status).trim().toLowerCase() === 'pending') {
        return b.month;
      }
    }
  }

  // Fallback to month of payment date
  const dateMonth = validMonth(cleanMarks(dateStr).trim().slice(0, 7));
  if (dateMonth) return dateMonth;

  return currentMonth;
}

/**
 * Sharafat 58 (D1): the stable identity of an inbox row. Rows with a
 * transaction id key on it; rows without one (the parser's Needs-review
 * fallback) key on a content-derived `mergeKey` minted at merge time,
 * so they survive in the same list instead of being dropped — and so
 * two TID-less rows never share the empty-string key in the render
 * (`data-txn-id`, the match select, the Record button) or in the
 * operator's match-override map.
 *
 * @param {Object} item Inbox row.
 * @returns {string} `mergeKey` for a TID-less row, else `txnId`, else ''.
 */
export function inboxRowKey(item) {
  if (!item || typeof item !== 'object') return '';
  return canonicalKey(item.mergeKey) || canonicalKey(item.txnId);
}

/**
 * Sharafat 58 (D1): the content-derived bucket key for a TID-less row —
 * a hash of date + amount + sender + raw text, so the same transfer
 * re-imported mints the same key and dedupes, while a different
 * transfer mints a different key. Shares the hash rule with the
 * parser's `EP-CSV-` / `REVIEW-CSV-` keys (one rule, both sides).
 *
 * @param {Object} item Inbox row without a transaction id.
 * @returns {string} `INBOX-REVIEW-<8 hex chars>`.
 */
export function inboxContentKey(item) {
  const canonical = [
    item?.date || item?.datetimeIso || '',
    String(item?.amount ?? ''),
    item?.senderName || '',
    item?.senderNumber || '',
    item?.rawText || ''
  ].join('|');
  return `INBOX-REVIEW-${inboxContentHash(canonical)}`;
}

// Copy a row into merge shape: a TID-less row gets its stable bucket key
// and is forced to 'Needs review' (D1) — it can be reviewed, never
// recorded, until a re-import supplies a real transaction id.
function keyedInboxItem(item) {
  const copy = { ...item };
  if (!canonicalKey(copy.txnId) && !canonicalKey(copy.mergeKey)) {
    copy.mergeKey = inboxContentKey(copy);
  }
  if (!canonicalKey(copy.txnId)) {
    copy.status = 'Needs review';
  }
  return copy;
}

/**
 * Sharafat 58 (D2/D3): what a re-import disagreed about on a recorded
 * row, or null when it agrees. The stored row keeps its money/party
 * fields (the ledger payment it represents is untouched by the
 * re-import); the disagreement is surfaced on the row instead of
 * silently overwriting it.
 *
 * @param {Object} prev Stored (recorded) row.
 * @param {Object} fresh Fresh parse of the same transaction.
 * @returns {string|null} e.g. 'Re-import changed amount 3000 → 2500'.
 */
function describeImportConflict(prev, fresh) {
  const parts = [];
  const show = v => (v === null || v === undefined || v === '' ? '—' : String(v));
  const numOrBlank = v => (v === null || v === undefined || v === '' ? '' : Number(v));
  if (numOrBlank(prev.amount) !== numOrBlank(fresh.amount)) {
    parts.push(`amount ${show(prev.amount)} → ${show(fresh.amount)}`);
  }
  if ((prev.senderName || '') !== (fresh.senderName || '')) {
    parts.push(`sender '${prev.senderName || ''}' → '${fresh.senderName || ''}'`);
  }
  if ((prev.senderNumber || '') !== (fresh.senderNumber || '')) {
    parts.push(`sender number '${prev.senderNumber || ''}' → '${fresh.senderNumber || ''}'`);
  }
  if ((prev.date || '') !== (fresh.date || '')) {
    parts.push(`date ${prev.date || ''} → ${fresh.date || ''}`);
  }
  return parts.length ? `Re-import changed ${parts.join('; ')}` : null;
}

/**
 * Sharafat 58 (D5): one shared rendering for the import counts every
 * import toast reports, so a dropped row is counted, not silent.
 *
 * @param {{ kept: number, dropped: number, duplicates: number }} report
 * @returns {string} e.g. 'kept 2 · dropped 1 (no TID) · 0 duplicates'.
 */
export function formatImportCounts(report) {
  const count = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
  const kept = count(report?.kept);
  const dropped = count(report?.dropped);
  const duplicates = count(report?.duplicates);
  return `kept ${kept} · dropped ${dropped} (no TID) · ${duplicates} duplicates`;
}

/**
 * Merges new items into existing list, de-duplicating by transaction ID.
 * Preserves existing 'recorded' status on previous items.
 *
 * Sharafat 58: TID-less rows are kept in a Needs-review bucket under a
 * stable content-derived key instead of being dropped (both the stored
 * rows and the incoming rows); on a recorded row the re-import preserves
 * the money/party fields and flags the disagreement, while an
 * unrecorded row takes the fresh parse whole.
 *
 * @param {Object[]} existingItems
 * @param {Object[]} newItems
 * @returns {{ items: Object[], kept: number, dropped: number, duplicates: number }}
 *   `items` is the merged list (newest first); `kept` counts incoming
 *   rows newly added, `dropped` counts incoming entries that could not
 *   be kept at all, `duplicates` counts incoming rows that overlaid an
 *   already-stored row.
 */
export function mergeInboxItemsWithReport(existingItems = [], newItems = []) {
  const map = new Map();
  let kept = 0;
  let dropped = 0;
  let duplicates = 0;

  // Existing items first (TID-less stored rows get their bucket key here).
  for (const item of (Array.isArray(existingItems) ? existingItems : [])) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const keyed = keyedInboxItem(item);
    map.set(inboxRowKey(keyed), keyed);
  }

  // Overlay new items (preserving recorded flag if already recorded).
  for (const item of (Array.isArray(newItems) ? newItems : [])) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      dropped++;
      continue;
    }
    const fresh = keyedInboxItem(item);
    const key = inboxRowKey(fresh);
    const prev = map.get(key);
    if (prev) {
      duplicates++;
      const merged = {
        ...fresh,
        recorded: isRecordedRow(prev),
        recordedPaymentId: prev.recordedPaymentId || null,
        recordedMonth: prev.recordedMonth || null,
        recordedCustomerId: prev.recordedCustomerId || null
      };
      if (isRecordedRow(prev)) {
        // D2: a recorded row represents a ledger payment — the re-import
        // must not move its money or party. (There is no in-app
        // hand-edit of inbox rows, so the "operator correction" being
        // protected here is the ledger agreement itself; the fresh
        // parse IS the correction channel for unrecorded rows, which
        // take it whole below.) The date's timestamp companions ride
        // along so the row stays internally consistent.
        merged.amount = prev.amount;
        merged.senderName = prev.senderName;
        merged.senderNumber = prev.senderNumber;
        merged.date = prev.date;
        merged.datetime = prev.datetime;
        merged.datetimeIso = prev.datetimeIso;
        merged.importConflict = describeImportConflict(prev, fresh);
      } else {
        merged.importConflict = null;
      }
      map.set(key, merged);
    } else {
      kept++;
      map.set(key, { ...fresh, importConflict: fresh.importConflict ?? null });
    }
  }

  // Return sorted newest first
  const items = Array.from(map.values()).sort((a, b) => {
    return sortStamp(b).localeCompare(sortStamp(a)) || inboxRowKey(b).localeCompare(inboxRowKey(a));
  });
  return { items, kept, dropped, duplicates };
}

/**
 * Merges new items into existing list, de-duplicating by transaction ID.
 * Preserves existing 'recorded' status on previous items.
 *
 * @param {Object[]} existingItems
 * @param {Object[]} newItems
 * @returns {Object[]}
 */
export function mergeInboxItems(existingItems = [], newItems = []) {
  return mergeInboxItemsWithReport(existingItems, newItems).items;
}

/**
 * Filters items according to active search, direction, status, and date filters.
 *
 * @param {Object[]} items
 * @param {Object} filters
 * @param {Object} state
 * @param {Date} [referenceDate]
 * @returns {Object[]}
 */
export function filterInboxItems(items = [], filters = {}, state = null, referenceDate = new Date()) {
  const safeFilters = filters && typeof filters === 'object' ? filters : {};
  const query = cleanMarks(safeFilters.query ?? '').trim().toLowerCase();
  const direction = cleanMarks(safeFilters.direction || 'all').trim().toLowerCase() || 'all';
  const status = cleanMarks(safeFilters.status || 'all').trim().toLowerCase() || 'all';
  const dateRange = cleanMarks(safeFilters.dateRange || 'all').trim().toLowerCase() || 'all';
  const todayStr = dateKey(referenceDate);
  const currentMonthStr = todayStr.slice(0, 7);

  return (Array.isArray(items) ? items : []).filter(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    // 1. Direction filter
    if (direction !== 'all') {
      if (cleanMarks(item.direction).trim().toLowerCase() !== direction) return false;
    }

    // 2. Status filter
    if (status === 'recorded') {
      const isRec = isRecordedRow(item) || (state && canonicalKey(item.txnId) && findDuplicatePaymentReference(state, canonicalKey(item.txnId)));
      if (!isRec) return false;
    } else if (status === 'unrecorded') {
      const isRec = isRecordedRow(item) || (state && canonicalKey(item.txnId) && findDuplicatePaymentReference(state, canonicalKey(item.txnId)));
      if (isRec || cleanMarks(item.direction).trim().toLowerCase() !== 'received') return false;
    } else if (status === 'review') {
      if (cleanMarks(item.status).trim().toLowerCase() !== 'needs review') return false;
    }

    // 3. Date filter
    const itemDate = rowDateKey(item);
    if (dateRange === 'today') {
      if (itemDate !== todayStr) return false;
    } else if (dateRange === 'month') {
      if (!itemDate.startsWith(currentMonthStr)) return false;
    }

    // 4. Query search
    if (query) {
      const matchTxn = cleanMarks(item.txnId ?? '').toLowerCase().includes(query);
      const matchSender = cleanMarks(item.senderName ?? '').toLowerCase().includes(query) || cleanMarks(item.senderNumber ?? '').includes(query);
      const matchReceiver = cleanMarks(item.receiverName ?? '').toLowerCase().includes(query) || cleanMarks(item.receiverNumber ?? '').includes(query);
      const matchAmount = foldDigits(item.amount ?? '').includes(foldDigits(query));
      if (!matchTxn && !matchSender && !matchReceiver && !matchAmount) return false;
    }

    return true;
  });
}

/**
 * Records an incoming Easypaisa payment against a customer's monthly bill.
 * Uses core addPayment and strictly checks for duplicate transaction references.
 *
 * @param {Object} params
 * @param {Object} params.state Live CRM state
 * @param {Object} params.txn Parsed inbox transaction
 * @param {string} params.customerId
 * @param {string} params.month Target month 'YYYY-MM'
 * @param {Date} [params.referenceDate]
 * @returns {{ nextState: Object, payment: Object, txn: Object }}
 */
export function recordInboxPayment({ state, txn, customerId, month, referenceDate = new Date(), method = 'Easypaisa', screenshot }) {
  if (!state || !Array.isArray(state.customers)) {
    throw new Error('Invalid app state');
  }
  if (!txn || !canonicalKey(txn.txnId)) {
    throw new Error('Invalid transaction record: missing transaction ID');
  }
  const txnId = canonicalKey(txn.txnId);
  const amount = parseEasypaisaAmount(txn.amount) ?? Number(foldDigits(txn.amount ?? ''));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Invalid transaction amount for payment recording');
  }

  // Deduplication check: check if this transaction ID was already recorded anywhere in CRM ledger
  const dup = findDuplicatePaymentReference(state, txnId);
  if (dup) {
    throw new Error(`Transaction ${txnId} was already recorded for #${dup.customerNumber} ${dup.customerName} in ${dup.month}.`);
  }

  const customer = state.customers.find(c => c && String(c.id) === String(customerId));
  if (!customer) {
    throw new Error('Selected customer not found in CRM');
  }
  // Sharafat 60 (D1(a)): an archived customer can never be recorded —
  // mirrors claimSuspensePayment (suspense-payments.js), same wording.
  if (isArchivedCustomer(customer)) {
    throw new Error('Archived customers cannot receive payments. Unarchive the customer first.');
  }

  const targetDate = rowDateKey(txn) || dateKey(referenceDate);
  const targetMonth = validMonth(month) || findCandidateBillMonth(customer, targetDate, referenceDate);

  // Photo se Hisaab: the method is parameterised (Easypaisa or
  // JazzCash) instead of forked, and a <=100 KB audit thumbnail rides
  // the payment's existing proof-screenshot field (validatePayment
  // keeps data:image/ values, capped at 350,000 chars). Callers that
  // omit both keep the old behaviour exactly.
  const paymentFields = {
    date: targetDate,
    amount: amount,
    method,
    paidBy: cleanMarks(typeof txn.senderName === 'string' && txn.senderName.trim() ? txn.senderName : (customer.name || '')).slice(0, 100),
    transactionId: txnId,
    ...(typeof screenshot === 'string' && screenshot.startsWith('data:image/') ? { screenshot } : {})
  };

  const nextState = addPayment(state, customer.id, targetMonth, paymentFields, referenceDate);

  const updatedCustomer = nextState.customers.find(c => String(c.id) === String(customer.id));
  const targetBill = updatedCustomer?.bills?.find(b => b.month === targetMonth);
  const recordedPayment = targetBill?.payments?.find(p => canonicalKey(p.transactionId) === txnId) ||
    targetBill?.payments?.[targetBill.payments.length - 1];

  const updatedTxn = {
    ...txn,
    recorded: true,
    recordedPaymentId: recordedPayment?.id || null,
    recordedMonth: targetMonth,
    recordedCustomerId: customer.id
  };

  return {
    nextState,
    payment: recordedPayment,
    txn: updatedTxn
  };
}

/**
 * Builds the Inbox's wallet-review list: the same unverified digital
 * payments the Digital Wallet Ledger shows for `month`, plus duplicate
 * TIDs and unclaimed suspense entries — so they can be reviewed and
 * verified here instead of only in the ledger modal.
 *
 * Pure function (no DOM, no storage reads except through its arguments).
 *
 * @param {Object} params
 * @param {Array} params.customers state.customers (plain objects)
 * @param {string} params.month 'YYYY-MM' (same basis as the dashboard
 *   wallet card: payments matched by payment DATE)
 * @param {Array} [params.settlements] SISP-1 shop settlement records
 * @param {Array} [params.suspenseEntries] raw suspense register entries
 * @returns {{ month: string, pending: Object[], duplicateGroups: Object[], unclaimed: Object[] }}
 */
export function buildInboxWalletReview({ customers = [], month, settlements = [], suspenseEntries = [] } = {}) {
  const report = buildWalletReconciliation(Array.isArray(customers) ? customers : [], month, Array.isArray(settlements) ? settlements : []);
  // The reconciliation report does not carry the voided flag on its
  // entries, and a voided payment must never be offered for
  // verification — collect voided payment ids from the raw ledger and
  // drop them from both the pending list and the duplicate groups.
  const voidedIds = new Set();
  for (const customer of (Array.isArray(customers) ? customers : [])) {
    for (const bill of (Array.isArray(customer?.bills) ? customer.bills : [])) {
      for (const payment of (Array.isArray(bill?.payments) ? bill.payments : [])) {
        if (flagValue(payment?.voided) && payment.id) voidedIds.add(payment.id);
      }
    }
  }
  const pending = (Array.isArray(report?.pendingVerification) ? report.pendingVerification : []).filter((p) => !voidedIds.has(p.paymentId));
  const duplicateGroups = (Array.isArray(report?.duplicateGroups) ? report.duplicateGroups : [])
    .map((group) => ({ ...group, payments: group.payments.filter((p) => !voidedIds.has(p.paymentId)) }))
    .filter((group) => group.payments.length >= 2);
  const unclaimed = unclaimedSuspense(Array.isArray(suspenseEntries) ? suspenseEntries : []);
  return { month, pending, duplicateGroups, unclaimed };
}

/**
 * Controller class that manages the DOM lifecycle for #easypaisaView.
 */
export class PaymentsInboxController {
  constructor(options = {}) {
    this.options = options;
    this.container = null;
    this.items = [];
    this.filters = {
      query: '',
      direction: 'all',
      status: 'all',
      dateRange: 'all'
    };
    this.selectedCustomerMatches = new Map(); // txnId -> customerId override
    // Sharafat 59 (D2(a)): rows dropped at the cap this session, for the
    // durable Inbox Status note. Session-scoped — a reload starts at 0,
    // because the stored list is already trimmed by then.
    this.capDroppedTotal = 0;
  }

  init() {
    this.container = document.getElementById('easypaisaView');
    if (!this.container) return;

    this.items = loadInboxItems();
    this.render();
    this.bindEvents();

    // Re-render when route changes to #/easypaisa
    window.addEventListener('hashchange', () => {
      if (window.location.hash.includes('easypaisa')) {
        this.refresh();
      }
    });
  }

  getState() {
    if (typeof this.options.getState === 'function') {
      return this.options.getState();
    }
    if (window.quickCollectModalController?.getState) {
      return window.quickCollectModalController.getState();
    }
    return null;
  }

  commitState(nextState) {
    if (typeof this.options.onSaveState === 'function') {
      this.options.onSaveState(nextState);
      return;
    }
    if (window.quickCollectModalController?.commitState) {
      window.quickCollectModalController.commitState(nextState);
    }
  }

  notify(message, opts = {}) {
    if (typeof window.toast === 'function') {
      window.toast(message, opts);
    } else {
      console.log(`[Inbox Toast] ${message}`);
    }
  }

  // Sharafat 59 (D3(a)): keep memory == storage after a save — assign
  // the saved list the cap returned, and accumulate the session's
  // cap-drop count for the durable Inbox Status note. On a failed save
  // memory keeps its previous list; the caller branches on the returned
  // result (ok / refused) for its own message.
  applySaveResult(result) {
    if (result?.ok) {
      this.items = result.saved;
      if (result.dropped > 0) this.capDroppedTotal += result.dropped;
    }
    return result;
  }

  async confirm(opts) {
    if (typeof window.appConfirm === 'function') {
      return await window.appConfirm(opts);
    }
    return window.confirm(opts.message || 'Are you sure?');
  }

  refresh() {
    this.items = loadInboxItems();
    this.render();
  }

  async syncSheet() {
    const settings = getInboxSettings();
    if (!settings.sheetUrl) {
      this.openSettingsModal();
      this.notify('Please enter your Google Sheet published CSV link first.', { type: 'info', title: 'Setup Needed' });
      return;
    }

    const syncBtn = this.container.querySelector('#easypaisaSyncBtn');
    if (syncBtn) {
      syncBtn.disabled = true;
      syncBtn.textContent = 'Syncing...';
    }

    try {
      this.notify('Fetching Easypaisa sheet CSV...', { type: 'info' });
      const resp = await fetch(settings.sheetUrl, { cache: 'no-cache' });
      if (!resp.ok) {
        throw new Error(`Failed to fetch sheet (HTTP ${resp.status})`);
      }
      const csvText = await resp.text();
      const parsedRows = parseEasypaisaCsv(csvText, { ownerNumber: settings.ownerNumber });

      if (!parsedRows.length) {
        this.notify('Sheet reached, but no transaction rows were found.', { type: 'warning' });
        return;
      }

      // Sharafat 58 (D5): the toast reports the merge counts, not the
      // parse count — a row the merge drops is counted, not silent.
      const report = mergeInboxItemsWithReport(this.items, parsedRows);
      // Sharafat 59 (D4(a)): at an all-unrecorded cap the import is
      // refused outright — saving it would drop a live transfer.
      const cap = this.applySaveResult(saveInboxItems(report.items));
      if (!cap.ok && cap.refused) {
        this.notify('Inbox full — record or clear older transfers first.', { type: 'warning' });
        return;
      }
      if (!cap.ok) {
        // Quota failure: nothing was written. Keep the merged list in
        // memory (today's behaviour) so the rows stay visible, and say
        // plainly that they are not stored.
        this.items = report.items;
        this.render();
        this.notify('Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-sync.', { type: 'error' });
        return;
      }
      this.render();

      this.notify(`Synced ${parsedRows.length} transactions from Google Sheet — ${formatImportCounts(report)}${formatCapDrop(cap)}.`, {
        type: 'success',
        title: 'Sheet Synced'
      });
    } catch (err) {
      this.notify(`Sync failed: ${err.message}`, { type: 'error', title: 'Sync Error' });
    } finally {
      if (syncBtn) {
        syncBtn.disabled = false;
        syncBtn.textContent = 'Sync Sheet';
      }
    }
  }

  render() {
    if (!this.container) return;
    const settings = getInboxSettings();
    const state = this.getState();
    const totals = calculateInboxTotals(this.items);
    const filteredItems = filterInboxItems(this.items, this.filters, state);
    const customers = state?.customers?.filter(c => !c.archived) || [];
    this.pruneStaleCustomerMatches(customers);

    this.container.innerHTML = `
      <div class="easypaisa-inbox-shell">
        <!-- Top Action Bar -->
        <div class="easypaisa-top-bar">
          <div class="easypaisa-top-actions">
            <button type="button" id="easypaisaSyncBtn" class="primary-button easypaisa-btn-sync">
              <span aria-hidden="true">↻</span> Sync Sheet
            </button>
            <button type="button" id="easypaisaImportManualBtn" class="secondary-button">
              <span class="ds-icon-tile ds-icon-tile--sm" aria-hidden="true">${dsIcon('ClipboardList', 14)}</span> Paste SMS / CSV
            </button>
            <button type="button" id="easypaisaSettingsBtn" class="secondary-button" title="Configure Sheet URL & Owner Number" aria-label="Configure Sheet URL & Owner Number">
              <span aria-hidden="true">⚙</span>
            </button>
          </div>
        </div>

        <!-- KPI Summary Cards -->
        <div class="easypaisa-kpi-grid">
          <div class="easypaisa-kpi-card highlight-green">
            <div class="kpi-label">Today Received</div>
            <div class="kpi-value">${formatPKR(totals.today.received)}</div>
            <div class="kpi-sub">${totals.today.receivedCount} incoming payment(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-blue">
            <div class="kpi-label">Today Sent</div>
            <div class="kpi-value">${formatPKR(totals.today.sent)}</div>
            <div class="kpi-sub">${totals.today.sentCount} outgoing transfer(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-green">
            <div class="kpi-label">This Month Received</div>
            <div class="kpi-value">${formatPKR(totals.month.received)}</div>
            <div class="kpi-sub">${totals.month.receivedCount} incoming transfer(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-blue">
            <div class="kpi-label">Inbox Status</div>
            <div class="kpi-value">${totals.total.unrecordedCount} Pending</div>
            <div class="kpi-sub">${totals.total.totalCount} total (${totals.total.needsReviewCount} review)${totals.total.unreadableCount > 0 ? ` · ${totals.total.unreadableCount} unreadable amount${totals.total.unreadableCount === 1 ? '' : 's'}` : ''}${this.capDroppedTotal > 0 ? ` · ${this.capDroppedTotal} dropped at cap` : ''}</div>
          </div>
        </div>

        <!-- Wallet review: the ledger's unverified digital payments,
             duplicate TIDs and unclaimed suspense, reviewable here.
             Rendered only when there is something to review. -->
        ${this.renderWalletReview(state)}

        <!-- Filter & Search Toolbar: hidden while the inbox itself is
             empty — there is nothing to search or filter yet. -->
        ${this.items.length === 0 ? '' : `
        <div class="easypaisa-filter-toolbar">
          <div class="filter-search-group">
            <input type="search" id="easypaisaSearchInput" class="easypaisa-search-input" placeholder="Search by TID, name, phone, or amount" value="${escapeHtml(this.filters.query)}">
          </div>
          <div class="filter-selects-group">
            <select id="easypaisaFilterDirection" class="table-filter-select">
              <option value="all" ${this.filters.direction === 'all' ? 'selected' : ''}>All Directions</option>
              <option value="Received" ${this.filters.direction === 'Received' ? 'selected' : ''}>Received (Incoming)</option>
              <option value="Sent" ${this.filters.direction === 'Sent' ? 'selected' : ''}>Sent (Outgoing)</option>
            </select>
            <select id="easypaisaFilterStatus" class="table-filter-select">
              <option value="all" ${this.filters.status === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="unrecorded" ${this.filters.status === 'unrecorded' ? 'selected' : ''}>Unrecorded Only</option>
              <option value="recorded" ${this.filters.status === 'recorded' ? 'selected' : ''}>Recorded on Ledger</option>
              <option value="review" ${this.filters.status === 'review' ? 'selected' : ''}>Needs Review</option>
            </select>
            <select id="easypaisaFilterDate" class="table-filter-select">
              <option value="all" ${this.filters.dateRange === 'all' ? 'selected' : ''}>All Dates</option>
              <option value="today" ${this.filters.dateRange === 'today' ? 'selected' : ''}>Today</option>
              <option value="month" ${this.filters.dateRange === 'month' ? 'selected' : ''}>This Month</option>
            </select>
            ${(this.filters.query || this.filters.direction !== 'all' || this.filters.status !== 'all' || this.filters.dateRange !== 'all')
              ? '<button type="button" id="easypaisaClearFiltersBtn" class="secondary-button table-filter-clear">Clear</button>'
              : ''}
          </div>
        </div>`}

        <!-- Transactions Container -->
        <div class="easypaisa-list-container">
          ${filteredItems.length === 0
            ? this.renderEmptyState()
            : this.renderTransactionsList(filteredItems, customers, state)}
        </div>
      </div>

      <!-- Settings Dialog -->
      <dialog id="easypaisaSettingsModal" class="modal-dialog easypaisa-modal">
        <div class="modal-heading">
          <h2>Easypaisa Sheet Settings</h2>
          <button type="button" class="close-btn" data-close-settings aria-label="Close">${dsIcon('X', 16)}</button>
        </div>
        <form id="easypaisaSettingsForm" class="easypaisa-form">
          <div class="form-group">
            <label for="settingSheetUrl">Published Google Sheet CSV URL</label>
            <input type="url" id="settingSheetUrl" name="sheetUrl" class="form-input" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv" value="${escapeHtml(settings.sheetUrl)}">
            <small class="form-hint">Publish your Google Sheet: File &gt; Share &gt; Publish to web &gt; Select 'Easypaisa Transactions' sheet tab &gt; CSV.</small>
          </div>
          <div class="form-group">
            <label for="settingOwnerNumber">Your Registered Easypaisa Mobile Number <span class="required-star" aria-hidden="true">*</span></label>
            <input type="tel" id="settingOwnerNumber" name="ownerNumber" class="form-input" placeholder="Your Easypaisa number, e.g. 03XX-XXXXXXX" value="${escapeHtml(settings.ownerNumber)}" required>
            <small class="form-hint">Used to automatically classify transfers as Received vs Sent.</small>
          </div>
          <div class="modal-actions">
            <button type="submit" class="primary-button btn-neon-glass">Save Settings</button>
            <button type="button" class="secondary-button btn-glass-secondary" data-close-settings>Cancel</button>
          </div>
        </form>
      </dialog>

      <!-- Manual Import Modal -->
      <dialog id="easypaisaImportModal" class="modal-dialog easypaisa-modal">
        <div class="modal-heading">
          <h2>Import Easypaisa Transactions</h2>
          <button type="button" class="close-btn" data-close-import aria-label="Close">${dsIcon('X', 16)}</button>
        </div>
        <div class="easypaisa-import-content">
          <div class="import-section">
            <h3>Option A: Paste Notification Email or SMS Text</h3>
            <textarea id="manualPasteInput" class="form-textarea" rows="6" placeholder="Paste standard Easypaisa notification email or SMS text here..."></textarea>
            <button type="button" id="manualPasteSubmitBtn" class="primary-button">Parse &amp; Add</button>
          </div>
          <hr class="modal-separator">
          <div class="import-section">
            <h3>Option B: Upload CSV File</h3>
            <input type="file" id="csvFileInput" accept=".csv,text/csv" class="form-file-input">
          </div>
          <hr class="modal-separator">
          <div class="import-section">
            <h3>Option C: Upload PDF Statement</h3>
            <input type="file" id="pdfFileInput" accept=".pdf,application/pdf" class="form-file-input">
            <small class="form-hint">Extracts transaction rows from Easypaisa monthly statements.</small>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="secondary-button btn-glass-secondary" data-close-import>Close</button>
        </div>
      </dialog>
    `;
  }

  /**
   * Renders the wallet-review card: this month's unverified digital
   * payments (from the live ledger, same basis as the Digital Wallet
   * Ledger card), duplicate TIDs, and unclaimed suspense entries.
   * Returns '' when there is nothing to review or no live state — the
   * KPI cards already show the zero state, so an empty card would be
   * noise. Verification reuses the ledger's own toggle
   * (setPaymentWalletVerified) through the controller's commitState,
   * exactly like the wallet ledger modal does.
   *
   * @param {Object|null} state Live CRM state, or null when unavailable.
   * @returns {string} HTML for the wallet-review card, or ''.
   */
  renderWalletReview(state) {
    if (!state || !Array.isArray(state.customers)) return '';
    const month = dateKey(new Date()).slice(0, 7);
    const review = buildInboxWalletReview({
      customers: state.customers,
      month,
      suspenseEntries: loadSuspensePayments()
    });
    const { pending, duplicateGroups, unclaimed } = review;
    if (pending.length === 0 && duplicateGroups.length === 0 && unclaimed.length === 0) return '';

    const summaryBits = [];
    if (pending.length > 0) summaryBits.push(`${pending.length} pending verification`);
    if (duplicateGroups.length > 0) summaryBits.push(`${duplicateGroups.length} duplicate TID${duplicateGroups.length === 1 ? '' : 's'}`);
    if (unclaimed.length > 0) summaryBits.push(`${unclaimed.length} unclaimed suspense`);
    return `
      <section class="easypaisa-wallet-review" aria-label="Wallet review">
        <div class="wallet-review-heading">
          <div>
            <h3>Wallet review — ${escapeHtml(month)}</h3>
            <p>${escapeHtml(summaryBits.join(' · '))} · from the ledger, not the inbox sync</p>
          </div>
          <button type="button" class="secondary-button wallet-review-open-ledger" data-open-wallet-ledger>Open ledger</button>
        </div>
        ${pending.length > 0 ? `
        <div class="wallet-review-group">
          <h4>Unverified digital payments</h4>
          ${pending.map((p) => `
          <article class="wallet-review-row">
            <div class="wallet-review-main">
              <strong>#${escapeHtml(String(p.customerNumber))} ${escapeHtml(p.customerName)}</strong>
              <span>${escapeHtml(p.date)} · ${escapeHtml(p.method)}${p.transactionId ? ` · TID ${escapeHtml(p.transactionId)}` : ''}${p.senderLabel ? ` · ${escapeHtml(p.senderLabel)}` : ''}</span>
            </div>
            <div class="wallet-review-side">
              <strong class="wallet-review-amount">${escapeHtml(formatPKR(p.amount))}</strong>
              <button type="button" class="secondary-button wallet-review-verify" data-wallet-toggle="${escapeHtml(p.customerId)}|${escapeHtml(p.billMonth)}|${escapeHtml(p.paymentId)}|verified">Mark verified ✓</button>
            </div>
          </article>`).join('')}
        </div>` : ''}
        ${duplicateGroups.length > 0 ? `
        <div class="wallet-review-group">
          <h4>Duplicate TIDs — check before re-logging</h4>
          ${duplicateGroups.map((group) => `
          <article class="wallet-review-dup">
            <p><strong>⚠️ Duplicate TID ${escapeHtml(group.displayTid)}</strong></p>
            <ul>${group.payments.map((p) => `<li>#${escapeHtml(String(p.customerNumber))} ${escapeHtml(p.customerName)} · ${escapeHtml(p.date)} · ${escapeHtml(formatPKR(p.amount))} · ${escapeHtml(p.method)}</li>`).join('')}</ul>
            <p class="wallet-review-note">The same TID is logged more than once. Correct or delete the extra payment from the customer profile — do not log it again.</p>
          </article>`).join('')}
        </div>` : ''}
        ${unclaimed.length > 0 ? `
        <div class="wallet-review-group">
          <h4>Unclaimed suspense transfers</h4>
          ${unclaimed.map((entry) => `
          <article class="wallet-review-row">
            <div class="wallet-review-main">
              <strong>${escapeHtml(entry.wallet || 'Wallet')} · ${escapeHtml(entry.suspenseId || '')}</strong>
              <span>${escapeHtml(entry.date || '')}${entry.tid ? ` · TID ${escapeHtml(entry.tid)}` : ''}${entry.senderName ? ` · ${escapeHtml(entry.senderName)}` : ''}</span>
            </div>
            <div class="wallet-review-side">
              <strong class="wallet-review-amount">${escapeHtml(formatPKR(entry.amount))}</strong>
              <button type="button" class="secondary-button" data-suspense-review>Review &amp; claim</button>
            </div>
          </article>`).join('')}
        </div>` : ''}
      </section>
    `;
  }

  renderEmptyState() {
    return `
      <div class="easypaisa-empty-state">
        <div class="empty-icon">${dsIcon('Inbox', 40)}</div>
        <h3>No Easypaisa transactions found</h3>
        <p>Sync your Google Sheet or paste an Easypaisa email to populate the inbox.</p>
        <div class="empty-actions">
          <button type="button" class="secondary-button" id="emptyPasteBtn">Paste SMS / CSV</button>
        </div>
      </div>
    `;
  }

  renderTransactionsList(items, customers, state) {
    return `
      <div class="easypaisa-table-card">
        <table class="easypaisa-table">
          <thead>
            <tr>
              <th>Status / Date</th>
              <th>Transaction ID</th>
              <th>Direction</th>
              <th>Amount</th>
              <th>Counterparty</th>
              <th>Customer Matching</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(item => this.renderTransactionRow(item, customers, state)).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  renderTransactionRow(item, customers, state) {
    const isRecorded = item.recorded || (state && item.txnId && findDuplicatePaymentReference(state, item.txnId));
    const isReceived = item.direction === 'Received';
    const isNeedsReview = item.status === 'Needs review';

    // Resolve matching customer: either overridden in UI, auto-matched by phone, or matched via existing recorded payment
    let matchedCustomer = null;
    let isSharedNumber = false;
    // Sharafat 58: the override map is keyed by the row key, not the
    // raw txnId — two TID-less rows must not share one override.
    const overriddenId = this.selectedCustomerMatches.get(inboxRowKey(item));
    if (overriddenId) {
      matchedCustomer = customers.find(c => c.id === overriddenId);
    } else if (isRecorded && typeof isRecorded === 'object' && isRecorded.customerId) {
      matchedCustomer = customers.find(c => c.id === isRecorded.customerId);
    } else if (item.recordedCustomerId) {
      matchedCustomer = customers.find(c => c.id === item.recordedCustomerId);
    } else if (isReceived && item.senderNumber) {
      // Sharafat 56: a shared number never auto-matches — the operator picks.
      const autoMatch = matchCustomerByPhone(item.senderNumber, customers);
      matchedCustomer = autoMatch.match;
      isSharedNumber = autoMatch.ambiguous;
    }

    // Sharafat 60 (D3(a)): a recorded row keeps showing who the payment
    // belongs to even if the customer was archived afterwards — resolve
    // the badge against the full roster (display-only; the dropdown
    // below stays filtered). Sharafat 60 (D4(a)): the dropdown options
    // filter archived customers at their map site too, so this row
    // function is safe even when fed the raw roster.
    if (isRecorded && !matchedCustomer) {
      const recordedId = overriddenId
        || (isRecorded && typeof isRecorded === 'object' && isRecorded.customerId)
        || item.recordedCustomerId;
      if (recordedId) {
        matchedCustomer = (state?.customers || []).find(c => c.id === recordedId) || null;
      }
    }

    const directionBadge = isReceived
      ? '<span class="badge badge-received">Received</span>'
      : item.direction === 'Sent'
        ? '<span class="badge badge-sent">Sent</span>'
        : '<span class="badge badge-review">Review</span>';

    const statusBadge = isRecorded
      ? '<span class="badge badge-recorded" title="Recorded on CRM ledger">✓ Recorded</span>'
      : isNeedsReview
        ? '<span class="badge badge-review">Needs review</span>'
        : isReceived
          ? '<span class="badge badge-pending">Unrecorded</span>'
          : '<span class="badge badge-sent">Sent Transfer</span>';

    const candidateMonth = matchedCustomer
      ? findCandidateBillMonth(matchedCustomer, item.date || item.datetimeIso?.slice(0, 10))
      : '';

    return `
      <tr class="easypaisa-row ${isRecorded ? 'row-recorded' : ''}" data-txn-id="${escapeHtml(inboxRowKey(item))}">
        <td class="col-date">
          <div class="date-primary">${escapeHtml(item.date || item.datetime?.slice(0, 11) || '')}</div>
          <div class="date-secondary">${escapeHtml(item.datetime || '')}</div>
          <div class="row-status-mobile">${statusBadge}</div>
        </td>
        <td class="col-txnid">
          <code class="txnid-badge">${escapeHtml(item.txnId || item.mergeKey || '')}</code>
          <div class="txnid-type">${escapeHtml(item.type || '')}</div>
          ${item.importConflict ? `<div class="import-conflict text-muted">${escapeHtml(item.importConflict)}</div>` : ''}
        </td>
        <td class="col-direction">
          ${directionBadge}
        </td>
        <td class="col-amount">
          <strong class="amount-val">${formatPKR(item.amount)}</strong>
          ${item.fee ? `<span class="fee-val">Fee: ${formatPKR(item.fee)}</span>` : ''}
        </td>
        <td class="col-party">
          ${isReceived
            ? `<div><strong>From:</strong> ${escapeHtml(item.senderName || 'Anonymous')}</div><div class="phone-num">${escapeHtml(item.senderNumber || '')}</div>`
            : `<div><strong>To:</strong> ${escapeHtml(item.receiverName || 'Recipient')}</div><div class="phone-num">${escapeHtml(item.receiverNumber || '')}</div>`}
        </td>
        <td class="col-match">
          ${isRecorded
            ? `<div class="matched-cust-badge">✓ #${escapeHtml(matchedCustomer?.customerNumber || '')} ${escapeHtml(matchedCustomer?.name || 'Customer')} (${escapeHtml(item.recordedMonth || candidateMonth)})</div>`
            : isReceived
              ? `<select class="easypaisa-customer-select" data-select-match="${escapeHtml(inboxRowKey(item))}" aria-label="Match Customer">
                  <option value="">${matchedCustomer ? `✓ Matched: #${matchedCustomer.customerNumber} ${matchedCustomer.name}` : isSharedNumber ? 'needs review — shared number' : '-- Link to Customer --'}</option>
                  ${customers.filter(c => !c.archived).map(c => `<option value="${escapeHtml(c.id)}" ${matchedCustomer?.id === c.id ? 'selected' : ''}>#${escapeHtml(c.customerNumber)} ${escapeHtml(c.name)} (${escapeHtml(c.area || 'No Area')})</option>`).join('')}
                </select>`
              : '<span class="text-muted">—</span>'}
        </td>
        <td class="col-actions">
          ${isRecorded
            ? `<span class="text-success-label">Ledger Updated</span>`
            : isReceived && !isNeedsReview && item.txnId
              ? `<button type="button" class="primary-button btn-record-payment" data-record-txn="${escapeHtml(inboxRowKey(item))}">
                  Record Payment
                </button>`
              : isNeedsReview
                ? `<span class="text-muted">Review Required</span>`
                : `<span class="text-muted">Outgoing</span>`}
        </td>
      </tr>
    `;
  }

  bindEvents() {
    if (!this.container) return;

    // Delegated click handler
    this.container.addEventListener('click', async (e) => {
      // Sync button (the one toolbar copy — the header and empty-state
      // copies were removed as duplicates).
      if (e.target.closest('#easypaisaSyncBtn')) {
        this.syncSheet();
        return;
      }

      // Settings Modal open
      if (e.target.closest('#easypaisaSettingsBtn')) {
        this.openSettingsModal();
        return;
      }

      // Settings Modal close
      if (e.target.closest('[data-close-settings]')) {
        this.container.querySelector('#easypaisaSettingsModal')?.close();
        return;
      }

      // Manual Import Modal open
      if (e.target.closest('#easypaisaImportManualBtn, #emptyPasteBtn')) {
        const importModal = this.container.querySelector('#easypaisaImportModal');
        if (typeof importModal?.showModal === 'function') importModal.showModal();
        else importModal?.setAttribute('open', '');
        return;
      }

      // Manual Import Modal close
      if (e.target.closest('[data-close-import]')) {
        this.container.querySelector('#easypaisaImportModal')?.close();
        return;
      }

      // Wallet review: verify one ledger payment (the ledger modal's
      // own toggle, reused here through the controller's commitState).
      const walletToggleBtn = e.target.closest('[data-wallet-toggle]');
      if (walletToggleBtn) {
        const [customerId, billMonth, paymentId, target] = walletToggleBtn.dataset.walletToggle.split('|');
        const liveState = this.getState();
        if (!liveState) {
          this.notify('Unable to access live CRM state.', { type: 'error' });
          return;
        }
        try {
          const nextState = setPaymentWalletVerified(liveState, customerId, billMonth, paymentId, target === 'verified');
          this.commitState(nextState);
          this.render();
          this.notify(target === 'verified' ? 'Marked verified in statement.' : 'Marked pending verification.');
        } catch (err) {
          this.notify(err.message, { type: 'error' });
        }
        return;
      }

      // Wallet review: open the Digital Wallet Ledger modal for the
      // full breakdown (same entry point as the dashboard card).
      if (e.target.closest('[data-open-wallet-ledger]')) {
        const openBtn = document.getElementById('openWalletLedgerModalBtn');
        if (openBtn) openBtn.click();
        else this.notify('Wallet ledger is not available on this screen.', { type: 'info' });
        return;
      }

      // Wallet review: open the Suspense Register to claim an
      // unidentified transfer (the claim flow itself lives there).
      if (e.target.closest('[data-suspense-review]')) {
        const suspense = typeof window !== 'undefined' ? window.suspensePaymentsModalController : null;
        if (suspense?.open) suspense.open();
        else this.notify('Suspense register is not available on this screen.', { type: 'info' });
        return;
      }

      // Clear filters
      if (e.target.closest('#easypaisaClearFiltersBtn')) {
        this.filters = { query: '', direction: 'all', status: 'all', dateRange: 'all' };
        this.render();
        return;
      }

      // Manual Paste Submit
      if (e.target.closest('#manualPasteSubmitBtn')) {
        const text = this.container.querySelector('#manualPasteInput')?.value || '';
        if (!text.trim()) {
          this.notify('Please paste email or SMS notification text.', { type: 'warning' });
          return;
        }
        const settings = getInboxSettings();
        const parsed = parseEasypaisaEmails(text, { ownerNumber: settings.ownerNumber });
        if (!parsed.length) {
          this.notify('Could not detect any valid Easypaisa transactions.', { type: 'error' });
          return;
        }
        // Sharafat 58 (D5): the toast reports the merge counts — the
        // parse count alone over-counted whenever the merge dropped a row.
        const report = mergeInboxItemsWithReport(this.items, parsed);
        // Sharafat 59 (D4(a)): at an all-unrecorded cap the import is
        // refused outright — the pasted source stays in the box so the
        // operator can record or clear older transfers and retry.
        const cap = this.applySaveResult(saveInboxItems(report.items));
        if (!cap.ok && cap.refused) {
          this.notify('Inbox full — record or clear older transfers first.', { type: 'warning' });
          return;
        }
        if (!cap.ok) {
          this.items = report.items;
          this.render();
          this.notify('Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-import.', { type: 'error' });
          return;
        }
        const input = this.container.querySelector('#manualPasteInput');
        if (input) input.value = '';
        this.container.querySelector('#easypaisaImportModal')?.close();
        this.render();
        this.notify(`Parsed ${parsed.length} transaction(s) — ${formatImportCounts(report)}${formatCapDrop(cap)}.`, { type: 'success' });
        return;
      }

      // Record Payment Click
      const btn = e.target.closest('[data-record-txn]');
      if (!btn) return;

      // Sharafat 58: the button carries the row key (a TID-less row
      // never gets a button — the render gates on a non-empty txnId).
      const txnId = btn.dataset.recordTxn;
      const txn = this.items.find(i => inboxRowKey(i) === txnId);
      if (!txn) return;

      const state = this.getState();
      if (!state) {
        this.notify('Unable to access live CRM state.', { type: 'error' });
        return;
      }

      const customers = state.customers?.filter(c => !c.archived) || [];

      // Determine customer: user-selected or auto-matched
      let customerId = this.selectedCustomerMatches.get(txnId);
      if (!customerId && txn.senderNumber) {
        // Sharafat 56: an ambiguous auto-match is no match — the operator picks.
        const autoMatch = matchCustomerByPhone(txn.senderNumber, customers);
        if (autoMatch.match) customerId = autoMatch.match.id;
      }

      if (!customerId) {
        this.notify('Please choose a customer from the dropdown first.', { type: 'warning' });
        const row = btn.closest('tr');
        row?.querySelector('.easypaisa-customer-select')?.focus();
        return;
      }

      const customer = customers.find(c => c.id === customerId);
      if (!customer) {
        // Sharafat 60 (D1(a)): a stale pick of a customer archived after
        // the pick — name the archived case instead of the generic error.
        const pickedCustomer = (state.customers || []).find(c => c.id === customerId);
        if (pickedCustomer?.archived) {
          this.notify('Archived customers cannot receive payments. Unarchive the customer first.', { type: 'error' });
          return;
        }
        this.notify('Selected customer not found.', { type: 'error' });
        return;
      }

      const targetDate = txn.date || dateKey(new Date());
      const targetMonth = findCandidateBillMonth(customer, targetDate);

      // Confirm with user
      const ok = await this.confirm({
        title: 'Record Easypaisa Payment',
        message: `Record ${formatPKR(txn.amount)} from #${customer.customerNumber} ${customer.name} for ${targetMonth}? (Txn ID: ${txn.txnId})`,
        confirmLabel: 'Record Payment',
        tone: 'default'
      });
      if (!ok) return;

      btn.disabled = true;
      btn.textContent = 'Recording...';

      try {
        const res = recordInboxPayment({
          state,
          txn,
          customerId,
          month: targetMonth
        });

        // Commit live CRM state
        this.commitState(res.nextState);

        // Update local inbox cache
        this.items = this.items.map(i => inboxRowKey(i) === txnId ? res.txn : i);
        // Sharafat 59 (D3(a)): assign the capped list so memory == storage.
        this.applySaveResult(saveInboxItems(this.items));

        // Provide undo action in toast
        const undoAction = {
          label: 'Undo',
          onAction: () => {
            try {
              const liveState = this.getState();
              if (!liveState) return;
              // Sharafat 57 (D2(b)): refuse when the payment settled a
              // ticket/addon charge — voidPayment never reopens those
              // charges, and the reopen machinery is not built for a
              // path a fresh inbox payment cannot produce (a fresh
              // inbox payment carries no ticket/addon stamps).
              const liveCustomer = (liveState.customers || []).find(c => c && c.id === customerId);
              const liveBill = (liveCustomer?.bills || []).find(b => b && b.month === targetMonth);
              const livePayment = (liveBill?.payments || []).find(p => p && p.id === res.payment.id);
              if (livePayment && ((Array.isArray(livePayment.ticketCharges) && livePayment.ticketCharges.length > 0) ||
                  (Array.isArray(livePayment.addonCharges) && livePayment.addonCharges.length > 0))) {
                this.notify('This payment settled a ticket charge — void it from the profile instead.', { type: 'error' });
                return;
              }
              // Sharafat 57 (D1(a)): undo via voidPayment, so an
              // auto-cleared waada (and a waived late fee) is restored
              // and the TID stays re-recordable (CP-01).
              const previousLog = loadVoidPayments();
              const { state: undoneState, voidRecord } = voidPayment(liveState, customerId, targetMonth, res.payment.id, { voidReason: 'Inbox recording undone' });
              this.commitState(undoneState);
              // Sharafat 57 (D3(a)): persist the void record; on save
              // failure restore the previous state AND the previous
              // log, change nothing.
              if (!saveVoidPayments([...previousLog, voidRecord])) {
                this.commitState(liveState);
                saveVoidPayments(previousLog);
                this.notify('Void log could not be saved — nothing was changed. Check storage and try again.', { type: 'error' });
                return;
              }

              // Sharafat 57 (D4(a)): clear ALL FOUR recorded fields.
              this.items = this.items.map(i => inboxRowKey(i) === txnId ? { ...i, recorded: false, recordedPaymentId: null, recordedMonth: null, recordedCustomerId: null } : i);
              // Sharafat 59 (D3(a)): assign the capped list so memory == storage.
              this.applySaveResult(saveInboxItems(this.items));
              this.render();
              this.notify('Payment voided. Ledger restored.', { type: 'info' });
            } catch (err) {
              this.notify(`Undo failed: ${err.message}`, { type: 'error' });
            }
          }
        };

        this.notify(`Payment of ${formatPKR(txn.amount)} recorded for #${customer.customerNumber} ${customer.name} (${targetMonth}).`, {
          type: 'success',
          title: 'Payment Recorded',
          actions: [undoAction]
        });

        this.render();
      } catch (err) {
        this.notify(`Failed to record payment: ${err.message}`, { type: 'error', title: 'Payment Error' });
        btn.disabled = false;
        btn.textContent = 'Record Payment';
      }
    });

    // Delegated change handler
    this.container.addEventListener('change', async (e) => {
      // CSV File Upload
      if (e.target.matches('#csvFileInput')) {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          try {
            const csvText = evt.target.result;
            const settings = getInboxSettings();
            const parsed = parseEasypaisaCsv(csvText, { ownerNumber: settings.ownerNumber });
            if (!parsed.length) {
              this.notify('No valid transaction rows found in CSV.', { type: 'warning' });
              return;
            }
            // Sharafat 58 (D5): the toast reports the merge counts.
            const report = mergeInboxItemsWithReport(this.items, parsed);
            // Sharafat 59 (D4(a)): at an all-unrecorded cap the import is
            // refused outright — the modal stays open so the operator can
            // record or clear older transfers and retry.
            const cap = this.applySaveResult(saveInboxItems(report.items));
            if (!cap.ok && cap.refused) {
              this.notify('Inbox full — record or clear older transfers first.', { type: 'warning' });
              return;
            }
            if (!cap.ok) {
              this.items = report.items;
              this.render();
              this.notify('Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-import.', { type: 'error' });
              return;
            }
            this.container.querySelector('#easypaisaImportModal')?.close();
            this.render();
            this.notify(`Imported ${parsed.length} transaction(s) from CSV — ${formatImportCounts(report)}${formatCapDrop(cap)}.`, { type: 'success' });
          } catch (err) {
            this.notify(`CSV import failed: ${err.message}`, { type: 'error' });
          }
        };
        reader.readAsText(file);
        return;
      }

      // PDF Statement Upload
      if (e.target.matches('#pdfFileInput')) {
        const file = e.target.files?.[0];
        if (!file) return;
        this.notify('Processing PDF statement...', { type: 'info' });
        try {
          const text = await extractTextFromPdf(file);
          const settings = getInboxSettings();
          const parsed = parseEasypaisaEmails(text, { ownerNumber: settings.ownerNumber });
          if (!parsed.length) {
            this.notify('No recognizable transactions in PDF.', { type: 'warning' });
            return;
          }
          // Sharafat 58 (D5): the toast reports the merge counts.
          const report = mergeInboxItemsWithReport(this.items, parsed);
          // Sharafat 59 (D4(a)): at an all-unrecorded cap the import is
          // refused outright — the modal stays open so the operator can
          // record or clear older transfers and retry.
          const cap = this.applySaveResult(saveInboxItems(report.items));
          if (!cap.ok && cap.refused) {
            this.notify('Inbox full — record or clear older transfers first.', { type: 'warning' });
            return;
          }
          if (!cap.ok) {
            this.items = report.items;
            this.render();
            this.notify('Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-import.', { type: 'error' });
            return;
          }
          this.container.querySelector('#easypaisaImportModal')?.close();
          this.render();
          this.notify(`Imported ${parsed.length} transaction(s) from statement — ${formatImportCounts(report)}${formatCapDrop(cap)}.`, { type: 'success' });
        } catch (err) {
          this.notify(`PDF import error: ${err.message}`, { type: 'error' });
        }
        return;
      }

      // Direction filter
      if (e.target.matches('#easypaisaFilterDirection')) {
        this.filters.direction = e.target.value;
        this.updateListOnly();
        return;
      }

      // Status filter
      if (e.target.matches('#easypaisaFilterStatus')) {
        this.filters.status = e.target.value;
        this.updateListOnly();
        return;
      }

      // Date filter
      if (e.target.matches('#easypaisaFilterDate')) {
        this.filters.dateRange = e.target.value;
        this.updateListOnly();
        return;
      }

      // Customer manual match dropdown change
      const select = e.target.closest('[data-select-match]');
      if (select) {
        const txnId = select.dataset.selectMatch;
        const customerId = select.value;
        if (customerId) {
          this.selectedCustomerMatches.set(txnId, customerId);
        } else {
          this.selectedCustomerMatches.delete(txnId);
        }
      }
    });

    // Delegated input handler for search
    this.container.addEventListener('input', (e) => {
      if (e.target.matches('#easypaisaSearchInput')) {
        this.filters.query = e.target.value;
        this.updateListOnly();
      }
    });

    // Delegated submit handler for settings
    this.container.addEventListener('submit', (e) => {
      if (e.target.matches('#easypaisaSettingsForm')) {
        e.preventDefault();
        const form = e.target;
        const sheetUrl = form.sheetUrl.value.trim();
        const ownerNumber = form.ownerNumber.value.trim();
        saveInboxSettings({ sheetUrl, ownerNumber });
        this.container.querySelector('#easypaisaSettingsModal')?.close();
        this.notify('Settings saved. You can now sync your Google Sheet.', { type: 'success' });
        this.render();
      }
    });
  }



  openSettingsModal() {
    const modal = this.container?.querySelector('#easypaisaSettingsModal');
    if (modal) {
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.setAttribute('open', '');
    }
  }

  // Sharafat 60 (D2(a)): drop stale operator picks of customers archived
  // after the pick (or removed from the roster), so the row falls back
  // to auto-match instead of erroring at record time.
  pruneStaleCustomerMatches(customers) {
    for (const [rowKey, pickedId] of this.selectedCustomerMatches) {
      if (!customers.some(c => c.id === pickedId)) this.selectedCustomerMatches.delete(rowKey);
    }
  }

  updateListOnly() {
    const state = this.getState();
    const customers = state?.customers?.filter(c => !c.archived) || [];
    this.pruneStaleCustomerMatches(customers);
    const filteredItems = filterInboxItems(this.items, this.filters, state);
    const listContainer = this.container?.querySelector('.easypaisa-list-container');
    if (!listContainer) return;

    listContainer.innerHTML = filteredItems.length === 0
      ? this.renderEmptyState()
      : this.renderTransactionsList(filteredItems, customers, state);
  }
}

/**
 * Helper to extract plain text from PDF statement files.
 * Uses window.pdfjsLib if available, or simple binary string scan.
 */
async function extractTextFromPdf(file) {
  if (typeof window !== 'undefined' && window.pdfjsLib) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const strings = content.items.map(item => item.str);
      fullText += strings.join(' ') + '\n';
    }
    return fullText;
  }

  // Fallback: simple text decoding from ArrayBuffer
  const buffer = await file.arrayBuffer();
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(buffer);
  // Match text objects inside stream (...)Tj
  const textMatches = [...raw.matchAll(/\((.*?)\)\s*Tj/g)].map(m => m[1]);
  if (textMatches.length > 0) {
    return textMatches.join(' ');
  }
  return raw;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Setup function that bootstraps Payments Inbox module on the page.
 */
export function setupPaymentsInbox(options = {}) {
  const controller = new PaymentsInboxController(options);
  controller.init();
  if (typeof window !== 'undefined') {
    window.paymentsInboxController = controller;
  }
  return controller;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setupPaymentsInbox());
  } else {
    setupPaymentsInbox();
  }
}
