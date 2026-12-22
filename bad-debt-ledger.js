/**
 * bad-debt-ledger.js — SISP-64: Churned Customer Bad-Debt Write-Off &
 * Reconnection Guard ("ناقابلِ وصول بقایا معافی اور بحالی گارڈ").
 *
 * A customer who leaves for good (archived) often leaves an unpaid
 * balance behind. Until now that balance stayed in the collectible
 * arrears pool forever, inflating collection targets, the collection
 * forecaster and defaulter follow-ups with money nobody will ever pay.
 * The 1-click "Write Off as Uncollectible Bad Debt" on an ARCHIVED
 * customer's profile moves the whole unpaid balance into this register:
 *
 *  - Each affected bill is stamped with audited fields
 *    (badDebtWriteOffAmount + badDebtWriteOffReason + badDebtWriteOffAt
 *    plus an amountHistory entry), mirroring the SISP-50 deposit-offset
 *    shape. core.js calculatePaymentAllocations subtracts the stamp
 *    before advance credit and receipts apply, so the engine balance —
 *    and with it the forecaster target, defaulter lists and the Khata
 *    Doctor — stops counting the written-off money. The customer's
 *    receipts are NEVER touched: a write-off waives a due, it does not
 *    pretend a payment happened.
 *  - One register entry per write-off lives here (localStorage key
 *    sisp_bad_debts_v1): { badDebtId, customerId, customerNumber,
 *    amount, bills: [{ month, amount }], writeOffDate, writeOffReason,
 *    status, restoredAt }. Its amount is exactly the sum of its bill
 *    shares, which is exactly what was stamped — the record always
 *    reconciles with the ledger.
 *  - Reconnection guard: un-archiving the customer finds the still
 *    active entry and offers the one-shot restore, which removes the
 *    stamps by exactly the recorded shares and flips the entry to
 *    status 'restored' (audit kept). A restored entry can never be
 *    restored again, and a customer with an active write-off can never
 *    be written off twice.
 *
 * Backup: entries travel in the JSON backup `settings.badDebts`
 * section (see core.js), under the same safe-merge rule as suspense
 * payments and referral credits: adopted only when this device has
 * none stored yet.
 *
 * This module imports nothing: customers, entries and storage are
 * passed in by callers, so the pure helpers stay testable without the
 * app and core.js can import the sanitizer without a module cycle.
 */

export const BAD_DEBTS_KEY = 'sisp_bad_debts_v1';

/** Reason stamped when the operator leaves the reason field blank. */
export const DEFAULT_BAD_DEBT_REASON = 'Uncollectible — customer churned';

const ID_RE = /^BD-(\d+)$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = new Set(['written-off', 'restored']);


function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

// Bracket/quoted wrapper around a whole identity, date or label
// ([C1]., "(2026-12-01)") is paste wrapping, not part of the
// record; unwrap paired wrappers only, never a bracket amount.
function unwrapBracket(text) {
  let t = String(text ?? '').trim();
  for (let i = 0; i < 3; i++) {
    const u = t.replace(/([)\]}"'\u201d\u2019])\.+$/, '$1');
    const m = /^([([{"'\u201c\u2018])([\s\S]*)([)\]}"'\u201d\u2019])$/.exec(u);
    if (!m) break;
    const pairs = { '[': ']', '(': ')', '{': '}', '"': '"', "'": "'", '\u201c': '\u201d', '\u2018': '\u2019' };
    if (pairs[m[1]] !== m[3]) break;
    t = m[2].trim();
  }
  return t;
}
function labelView(value) { return unwrapBracket(value); }
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  // Currency words (Rs. 1,000 / 1000 PKR), a leading +, the Arabic
  // decimal separator (١٠٠٫٥٠) and the unicode minus are the same
  // money typed another way; grouping rules below still refuse
  // malformed figures (Rs. 1,0,000) outright.
  const text = foldDigits(stripBidi(value.normalize('NFKC'))).trim().replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/\u2212/g, '-')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*$/i, '').replace(/\s*\/-\s*$/, '')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*$/i, '')
    .replace(/^(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*[:\uff1a]?\s*/i, '').replace(/^\+(?=\d)/, '');
  // Western (1,000,000) and lakh (10,00,000) grouping both read;
  // a malformed grouping (1,0,000) is corrupt, never guessed.
  const grouped = /^-?(?:\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(text);
  const plain = /^-?\d+(\.\d+)?$/.test(text);
  if (!grouped && !plain) return null;
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 && (negative || n >= 0) ? n : null;
}

const cents = (value) => Math.round((plainNumber(value, { negative: true }) ?? 0) * 100);
const rupees = (centsValue) => centsValue / 100;

function cleanText(value, max = 200) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const capped = stripBidi(value.normalize('NFKC')).trim().slice(0, max);
  // Never leave a lone high surrogate at the cap boundary.
  return /[\uD800-\uDBFF]$/.test(capped) ? capped.slice(0, -1) : capped;
}
const PLACEHOLDERS = new Set(['n/a', 'na', 'n.a.', 'unknown', 'tbd', '-', '--', 'null', 'undefined', 'none', 'nil', '?', 'not set', 'not recorded', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholderText(text) {
  // Punctuated placeholders ((unknown), unknown!, [n/a], نامعلوم۔,
  // not-set, n / a) are the same placeholder wearing punctuation;
  // strip the wrapping before the set lookup so none slips through
  // as a real name, reason or identity.
  const cleaned = text.replace(/\u0640/g, '').toLowerCase().replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ');
  if (PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'))) return true;
  // Compound placeholder (null/unknown, n/a - none, نامعلوم / معلوم نہیں):
  // every part is a placeholder, so the whole is one too. A real
  // Urdu reason has real words and never matches.
  const parts = cleaned.replace(/n\/a/g, '\u0001').split(/[\s\/|,;]+/).filter(Boolean);
  const singles = new Set(['\u0001', 'na', 'unknown', 'tbd', 'null', 'undefined', 'none', 'nil', '?', 'not', 'set', 'recorded', 'نامعلوم', 'معلوم', 'نہیں']);
  return parts.length > 1 && parts.every((p) => singles.has(p));
}
function safeGet(obj, key) { try { return obj?.[key]; } catch { return undefined; } }
function firstClean(record, keys, cleaner) {
  for (const k of keys) { const v = cleaner(safeGet(record, k)); if (v) return v; }
  return '';
}
function firstPresentKey(record, keys) {
  return keys.find((k) => { const v = safeGet(record, k); return v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === ''); });
}
function firstAmount(record, keys) {
  const k = firstPresentKey(record, keys);
  return k ? cleanAmount(safeGet(record, k)) : 0;
}

// Matching key only: stored spelling is never rewritten, but case,
// tatweel and a trailing dot cannot split one record into two.
function idKey(text) { return text.replace(/\u0640/g, '').replace(/\.+$/, '').toLowerCase(); }
function cleanId(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
  const raw = unwrapBracket(cleanText(value, 100000));
  // Overlong identities refuse outright: truncating at 128 made
  // two different customers collide into one register identity.
  if (/[\u0000-\u001F\u007F]/.test(raw) || raw.length > 128) return '';
  const text = foldDigits(raw).replace(/\u0640/g, '').replace(/ {2,}/g, ' ');
  if (!text || isPlaceholderText(text)) return '';
  // Purely numeric customer identity is canonical (01 = 1, Urdu
  // digits fold), so the one-active-entry guard cannot be dodged.
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text;
}
function cleanReason(value) {
  const text = cleanText(value);
  return isPlaceholderText(text) ? '' : text;
}
const GONE_STATUSES = ['deleted', 'cancelled', 'canceled', 'voided', 'void', 'trashed', 'removed', 'حذف', 'حذف-شدہ', 'منسوخ', 'منسوخ-شدہ'];
function cleanStatus(value) {
  // Bracket/compound/Urdu status ([written-off], معاف, بحال شدہ,
  // deleted/archived): gone in any part wins, then restored.
  const parts = unwrapBracket(cleanText(value, 64)).replace(/\u0640/g, '').toLowerCase()
    .split(/\s*[/|,;]\s*|\s+-\s+/)
    .map((p) => p.trim().replace(/[\s_]+/g, '-').replace(/[.!,\u06d4]+$/, '')).filter(Boolean);
  const gone = parts.find((p) => GONE_STATUSES.includes(p));
  if (gone) return gone;
  if (parts.some((p) => ['restored', 'restore', 'بحال', 'بحال-شدہ'].includes(p))) return 'restored';
  if (parts.some((p) => ['written-off', 'writtenoff', 'write-off', 'writeoff', 'معاف', 'معاف-شدہ'].includes(p))) return 'written-off';
  return parts[0] ?? '';
}
function cleanMonth(value) {
  // Dot months and a full date naming its month (2026-11-01) are
  // the same bill month; the day must still be a real day.
  let text = unwrapBracket(foldDigits(cleanText(value, 32)));
  const full = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (full) {
    text = `${full[1]}-${full[2].padStart(2, '0')}-${full[3].padStart(2, '0')}`;
    if (!cleanDate(text)) return '';
    text = text.slice(0, 7);
  } else {
    const mm = /^(\d{4})[-/.](\d{1,2})$/.exec(text);
    if (mm) text = `${mm[1]}-${mm[2].padStart(2, '0')}`;
  }
  if (!MONTH_RE.test(text)) return '';
  const year = Number(text.slice(0, 4));
  return year >= 1000 && year <= 2099 ? text : '';
}
function cleanCustomerNumber(value) {
  const n = plainNumber(value);
  return n !== null && Number.isSafeInteger(n) && n > 0 ? n : null;
}

function cleanAmount(value) {
  const n = plainNumber(value);
  if (n === null || n <= 0) return 0;
  // A sub-cent figure (Rs. 10.005) has no exact cent value;
  // rounding it would stamp a different amount than was written.
  const exact = n * 100;
  return Math.abs(exact - Math.round(exact)) < 1e-6 ? rupees(Math.round(exact)) : 0;
}

function cleanDate(value) {
  const folded = unwrapBracket(foldDigits(cleanText(value, 48)));
  const dm = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})([\s\S]*)$/.exec(folded);
  if (!dm) return '';
  const text = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
  if (dm[4]) {
    const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(dm[4]);
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return '';
  }
  if (!DATE_RE.test(text) || Number(text.slice(0, 4)) < 1000 || Number(text.slice(0, 4)) > 2099) return '';
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text ? text : '';
}
function isValidDateString(value) { return cleanDate(value) !== ''; }

/** Next entry id: one above the highest BD-N already stored (starts at 101). */
function parseBadDebtId(value) {
  // BD-0101, bd-101, BD-101., BD 101 and BD_101 are one register
  // number; every reader parses it the same canonical way.
  const text = unwrapBracket(foldDigits(cleanText(value, 48))).toUpperCase().replace(/[\s_]+/g, '-').replace(/\.+$/, '');
  const match = ID_RE.exec(text);
  return match && Number.isSafeInteger(Number(match[1])) ? Number(match[1]) : null;
}
export function nextBadDebtId(entries) {
  let max = 100;
  for (const entry of Array.isArray(entries) ? entries : []) {
    const parsed = parseBadDebtId(safeGet(entry, 'badDebtId')) ?? parseBadDebtId(safeGet(entry, 'id'));
    const match = parsed === null ? null : [null, String(parsed)];
    if (match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) <= 1e9) {
      max = Math.max(max, Number(match[1]));
    }
  }
  return `BD-${max + 1}`;
}

function sanitizeBillShares(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seenMonths = new Set();
  for (const row of value) {
    if (!row || typeof row !== 'object') continue;
    const month = firstClean(row, ['month', 'billMonth', 'billingMonth'], cleanMonth);
    if (!month) continue;
    const amount = firstAmount(row, ['amount', 'balanceDue', 'balance']);
    if (!(amount > 0)) continue;
    // One share per month; a duplicated stored row keeps the larger
    // share (same rule as a duplicated snapshot row), never whichever
    // happened to be stored first.
    const existing = out.find((share) => share.month === month);
    if (existing) {
      if (cents(amount) > cents(existing.amount)) existing.amount = amount;
      continue;
    }
    seenMonths.add(month);
    out.push({ month, amount });
  }
  return out.sort((a, b) => a.month.localeCompare(b.month));
}

/**
 * Drops malformed rows; keeps clean entries in stored order. The entry
 * amount is recomputed from its bill shares whenever shares exist, so
 * a stored total can never drift from its parts. At most ONE active
 * ('written-off') entry per customer survives — the first one wins,
 * exactly like the one-shot guard the write-off itself enforces.
 */
export function sanitizeBadDebts(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seenIds = new Set();
  const activeCustomers = new Set();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const parsedId = parseBadDebtId(safeGet(entry, 'badDebtId')) ?? parseBadDebtId(safeGet(entry, 'id'));
    // Canonical numeric id: BD-0101 and BD-101 are the same entry,
    // and BD-0 was never issued. Without this both spellings could
    // sit active for two customers under one register number.
    if (parsedId === null || parsedId < 1 || parsedId > 1e9) continue;
    const badDebtId = `BD-${parsedId}`;
    if (seenIds.has(badDebtId)) continue;
    const customerId = firstClean(entry, ['customerId', 'customer', 'customer_id'], cleanId);
    if (!customerId) continue;
    const bills = sanitizeBillShares(safeGet(entry, 'bills'));
    const amount = bills.length
      ? rupees(bills.reduce((sum, row) => sum + cents(row.amount), 0))
      : firstAmount(entry, ['amount', 'balanceDue', 'balance']);
    if (!(amount > 0)) continue;
    // Both fields are read: a written-off status must never hide a
    // restored (or deleted) state behind it, and the other way
    // round. Restored in either field means the money came back;
    // gone in either field (or a deleted flag) drops the row.
    if (flagOn(safeGet(entry, 'deleted')) || flagOn(safeGet(entry, 'cancelled')) || flagOn(safeGet(entry, 'isDeleted'))) continue;
    const statusFields = [cleanStatus(safeGet(entry, 'status')), cleanStatus(safeGet(entry, 'state'))];
    if (statusFields.some((s) => GONE_STATUSES.includes(s))) continue;
    const rawStatusValue = safeGet(entry, 'status');
    const stateValue = safeGet(entry, 'state');
    const statusPresent = [rawStatusValue, stateValue].some((v) => v !== undefined && v !== null
      && !(typeof v === 'string' && v.trim() === ''));
    // A missing status is a legacy entry and stays written-off
    // (pinned); a present-but-unknown status drops the row instead
    // of resurrecting it as an active write-off forever.
    if (statusPresent && !statusFields.some((s) => STATUSES.has(s))) continue;
    const status = statusFields.includes('restored') ? 'restored' : 'written-off';
    if (status === 'written-off') {
      if (activeCustomers.has(idKey(customerId))) continue;
      activeCustomers.add(idKey(customerId));
    }
    seenIds.add(badDebtId);
    out.push({
      badDebtId,
      customerId,
      customerNumber: cleanCustomerNumber(safeGet(entry, 'customerNumber')),
      amount,
      bills,
      writeOffDate: firstClean(entry, ['writeOffDate', 'date'], cleanDate),
      writeOffReason: firstClean(entry, ['writeOffReason', 'reason'], cleanReason),
      status,
      // A restore dated before the write-off is corrupt audit
      // text; clear it rather than print an impossible history.
      restoredAt: status === 'restored' && !(firstClean(entry, ['writeOffDate', 'date'], cleanDate) && firstClean(entry, ['restoredAt', 'restoreDate'], cleanDate) && firstClean(entry, ['restoredAt', 'restoreDate'], cleanDate) < firstClean(entry, ['writeOffDate', 'date'], cleanDate)) ? firstClean(entry, ['restoredAt', 'restoreDate'], cleanDate) : ''
    });
  }
  return out;
}

export function loadBadDebts(storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(BAD_DEBTS_KEY);
    if (!raw) return [];
    return sanitizeBadDebts(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveBadDebts(entries, storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(BAD_DEBTS_KEY, JSON.stringify(sanitizeBadDebts(entries)));
    return true;
  } catch {
    // Quota/private-mode failure is reported, not thrown into the
    // click handler after the bills were already stamped in memory.
    return false;
  }
}

// ---------------------------------------------------------------- lookups
/** The still-active (unrestored) write-off for one customer, or null. */
export function activeBadDebtFor(entries, customerId) {
  const clean = cleanId(customerId);
  if (!clean) return null;
  return sanitizeBadDebts(entries)
    .find((entry) => idKey(entry.customerId) === idKey(clean) && entry.status === 'written-off') ?? null;
}

/** Every register entry for one customer (active + restored history). */
export function badDebtEntriesForCustomer(entries, customerId) {
  const clean = cleanId(customerId);
  if (!clean) return [];
  return sanitizeBadDebts(entries).filter((entry) => idKey(entry.customerId) === idKey(clean));
}

/** Register totals for the Owner Khata: money still written off vs
 * money that came back through a reconnection restore. */
export function badDebtSummary(entries) {
  let activeCents = 0;
  let activeCount = 0;
  let restoredCents = 0;
  let restoredCount = 0;
  for (const entry of sanitizeBadDebts(entries)) {
    if (entry.status === 'written-off') {
      activeCents += cents(entry.amount);
      activeCount++;
    } else {
      restoredCents += cents(entry.amount);
      restoredCount++;
    }
  }
  return {
    activeTotal: rupees(activeCents),
    activeCount,
    restoredTotal: rupees(restoredCents),
    restoredCount
  };
}

// ---------------------------------------------------------------- write-off
/**
 * Eligibility for the 1-click write-off. Pure: the money itself is
 * decided by the caller's engine snapshot (unpaidArrears), exactly
 * like the SISP-50 deposit quote — this only judges the record.
 */
function flagOn(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', 'ہاں', 'جی', 'جی ہاں', 'haan', '1'].includes(unwrapBracket(cleanText(value, 48)).replace(/\u0640/g, '').toLowerCase().replace(/[.!,\u06d4]+$/, '')));
}
// Archived is the write-off path; deleted/cancelled is not. A record
// carrying both flags is gone, not churned, and must not be written
// off into the register.
function isDeletedCustomer(customer) {
  if (flagOn(safeGet(customer, 'deleted')) || flagOn(safeGet(customer, 'cancelled')) || flagOn(safeGet(customer, 'canceled')) || flagOn(safeGet(customer, 'isDeleted'))) return true;
  // Both fields: an active status never hides a deleted state.
  return [safeGet(customer, 'status'), safeGet(customer, 'state')]
    .some((v) => GONE_STATUSES.includes(cleanStatus(v)));
}

export function badDebtWriteOffQuote(customer, entries, unpaidArrears = 0) {
  const arrears = cleanAmount(unpaidArrears);
  const active = customer ? activeBadDebtFor(entries, firstClean(customer, ['id', 'customerId'], cleanId)) : null;
  // No customer id, no write-off: stamping bills for a nameless
  // record would create an entry sanitize drops, leaving stamped
  // bills with no register row and no way back.
  const reason = !customer || typeof customer !== 'object' || !firstClean(customer, ['id', 'customerId'], cleanId) ? 'no-customer'
    : isDeletedCustomer(customer) ? 'deleted'
    : !flagOn(safeGet(customer, 'archived')) ? 'not-archived'
      : active ? 'already-written-off'
        : !(arrears > 0) ? 'no-balance'
          : null;
  return {
    eligible: reason === null,
    reason,
    activeEntry: active,
    amount: reason === null ? arrears : 0
  };
}

/**
 * Write off an archived customer's whole unpaid balance. billBalances
 * = [{ month, balanceDue }] from the caller's FRESH allocation-engine
 * snapshot (the same snapshot the profile renders); the total is
 * distributed oldest month first and each bill's share is clamped to
 * that bill's balance, so the recorded write-off is exactly what was
 * stamped even if the snapshot was stale. Pure: returns the next
 * register + the next customer; inputs are never mutated. Throws on
 * an ineligible customer so the UI can never record a meaningless or
 * duplicate write-off.
 */
export function writeOffBadDebt(entries, customer, billBalances, { date: rawDate, reason = '' } = {}) {
  const date = cleanDate(rawDate);
  if (!date) throw new Error('Enter a valid write-off date.');
  // One share per month: a duplicated snapshot row for the same
  // month must never stamp the same bill twice.
  const byMonth = new Map();
  for (const row of Array.isArray(billBalances) ? billBalances : []) {
    if (!row || typeof row !== 'object') continue;
    const month = firstClean(row, ['month', 'billMonth', 'billingMonth'], cleanMonth);
    const balanceDue = firstAmount(row, ['balanceDue', 'amount', 'balance']);
    if (!month || !(balanceDue > 0)) continue;
    if (!byMonth.has(month) || balanceDue > byMonth.get(month).balanceDue) {
      byMonth.set(month, { month, balanceDue });
    }
  }
  const ordered = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  const totalCents = ordered.reduce((sum, row) => sum + cents(row.balanceDue), 0);
  const quote = badDebtWriteOffQuote(customer, entries, rupees(totalCents));
  if (!quote.eligible) {
    throw new Error(quote.reason === 'already-written-off'
      ? 'This customer already has an active bad-debt write-off.'
      : quote.reason === 'deleted'
        ? 'A deleted customer cannot be written off as bad debt.'
      : quote.reason === 'not-archived'
        ? 'Only an archived (churned) customer can be written off as bad debt.'
        : quote.reason === 'no-balance'
          ? 'This customer has no unpaid balance to write off.'
          : 'Customer not found.');
  }
  // Audit order: a write-off cannot predate the archiving, and it
  // cannot waive a bill month that has not arrived yet. Both mean
  // the snapshot or the clock is wrong; refuse before stamping.
  const archivedDate = firstClean(customer, ['archivedAt', 'archivedDate'], cleanDate);
  if (archivedDate && date < archivedDate) throw new Error('Write-off date is before the customer was archived.');
  if (ordered.some((row) => row.month > date.slice(0, 7))) throw new Error('A future bill month cannot be written off yet.');
  const cleanReasonText = cleanReason(reason) || DEFAULT_BAD_DEBT_REASON;
  const badDebtId = nextBadDebtId(entries);
  // The register id space ends at BD-1000000000 (sanitize drops
  // anything above): stamping bills under an id the register
  // then drops would strand them with no way back.
  if (Number(badDebtId.slice(3)) > 1e9) throw new Error('Bad-debt register is full.');
  let remainingC = totalCents;
  const shares = [];
  const rawCustomerBills = safeGet(customer, 'bills');
  const bills = (Array.isArray(rawCustomerBills) ? rawCustomerBills : []).map((bill) => (bill && typeof bill === 'object' ? { ...bill } : bill));
  for (const row of ordered) {
    if (remainingC <= 0) break;
    // A deleted/cancelled bill row is never stamped; with no live
    // bill for the month the partial-stamp fence below refuses.
    const index = bills.findIndex((bill) => bill && firstClean(bill, ['month', 'billMonth', 'billingMonth'], cleanMonth) === row.month && !isDeletedCustomer(bill));
    if (index < 0) continue;
    const shareC = Math.min(remainingC, cents(row.balanceDue));
    if (shareC <= 0) continue;
    const share = rupees(shareC);
    const bill = bills[index];
    const previousWriteOff = cleanAmount(safeGet(bill, 'badDebtWriteOffAmount'));
    const newWriteOff = rupees(cents(previousWriteOff) + shareC);
    bills[index] = {
      ...bill,
      badDebtWriteOffAmount: newWriteOff,
      badDebtWriteOffReason: cleanReasonText,
      badDebtWriteOffAt: date,
      amountHistory: [
        ...(Array.isArray(safeGet(bill, 'amountHistory')) ? safeGet(bill, 'amountHistory') : []),
        {
          changedAt: `${date}T00:00`,
          type: 'bad_debt_write_off',
          badDebtId,
          previousBadDebtWriteOff: previousWriteOff,
          badDebtWriteOff: newWriteOff,
          note: cleanReasonText
        }
      ]
    };
    shares.push({ month: row.month, amount: share });
    remainingC -= shareC;
  }
  const appliedCents = totalCents - remainingC;
  if (appliedCents <= 0) throw new Error('This customer has no unpaid balance to write off.');
  // Partial stamp lock-in: if a snapshot month has no bill to stamp,
  // recording only the rest would leave a live remainder that the
  // one-active-entry guard then blocks from ever being written off.
  // Refuse the whole write-off so the snapshot is refreshed first.
  if (appliedCents !== totalCents) throw new Error('Bill list changed since the balance was read. Refresh and try again.');
  const entry = {
    badDebtId,
    customerId: firstClean(customer, ['id', 'customerId'], cleanId),
    customerNumber: cleanCustomerNumber(safeGet(customer, 'customerNumber')),
    amount: rupees(appliedCents),
    bills: shares,
    writeOffDate: date,
    writeOffReason: cleanReasonText,
    status: 'written-off',
    restoredAt: ''
  };
  return {
    entries: sanitizeBadDebts([...(Array.isArray(entries) ? entries : []), entry]),
    customer: { ...customer, bills },
    entry
  };
}

// ---------------------------------------------------------------- restore
/**
 * The reconnection guard's restore: remove one customer's active
 * write-off stamps by exactly the recorded shares (each clamped to
 * what is actually stamped, so a tampered bill can never resurrect
 * more than was waived) and flip the entry to 'restored' with the
 * restore date. Pure. One-shot by construction: with no active entry
 * it throws, so a balance can never be restored twice.
 */
export function restoreBadDebt(entries, customer, { date: rawDate } = {}) {
  const date = cleanDate(rawDate);
  if (!date) throw new Error('Enter a valid restore date.');
  if (!customer || typeof customer !== 'object') throw new Error('Customer not found.');
  const active = activeBadDebtFor(entries, firstClean(customer, ['id', 'customerId'], cleanId));
  if (!active) throw new Error('This customer has no active bad-debt write-off to restore.');
  if (active.writeOffDate && date < active.writeOffDate) throw new Error('Restore date is before the write-off date.');
  // An amount-only entry has no recorded bill shares: flipping it to
  // restored would strand the stamps on the bills with no way back.
  // Refuse and leave it active until the shares are known.
  if (!active.bills.length) throw new Error('This write-off has no recorded bill shares, so it cannot be restored safely.');
  const shareByMonth = new Map();
  for (const row of active.bills) {
    shareByMonth.set(row.month, (shareByMonth.get(row.month) ?? 0) + cents(row.amount));
  }
  let restoredCents = 0;
  const rawRestoreBills = safeGet(customer, 'bills');
  const bills = (Array.isArray(rawRestoreBills) ? rawRestoreBills : []).map((bill) => {
    const month = bill ? firstClean(bill, ['month', 'billMonth', 'billingMonth'], cleanMonth) : '';
    if (!bill || !month || !shareByMonth.has(month)) return bill;
    const stampedC = cents(cleanAmount(safeGet(bill, 'badDebtWriteOffAmount')));
    // The recorded share is consumed once, even if the customer
    // carries duplicate bill rows for the same month.
    const restoreC = Math.min(shareByMonth.get(month), stampedC);
    shareByMonth.set(month, shareByMonth.get(month) - restoreC);
    if (restoreC <= 0) return bill;
    restoredCents += restoreC;
    const remaining = rupees(stampedC - restoreC);
    return {
      ...bill,
      badDebtWriteOffAmount: remaining,
      amountHistory: [
        ...(Array.isArray(safeGet(bill, 'amountHistory')) ? safeGet(bill, 'amountHistory') : []),
        {
          changedAt: `${date}T00:00`,
          type: 'bad_debt_restored',
          badDebtId: active.badDebtId,
          previousBadDebtWriteOff: rupees(stampedC),
          badDebtWriteOff: remaining,
          note: active.writeOffReason
        }
      ]
    };
  });
  // Partial restore lock-in: if a recorded share's bill or stamp
  // is missing, flipping to restored would strand the remainder
  // with the one-shot guard spent. Refuse whole, stay active.
  const shareTotalCents = active.bills.reduce((sum, row) => sum + cents(row.amount), 0);
  if (restoredCents !== shareTotalCents) throw new Error('Bill list changed since the write-off was recorded. Refresh and try again.');
  const nextEntries = sanitizeBadDebts((Array.isArray(entries) ? entries : []).map((entry) =>
    // Canonical id compare: BD-0101 / bd-101 must flip too, or the
    // stamps come off while the register stays active forever.
    entry && (parseBadDebtId(safeGet(entry, 'badDebtId')) ?? parseBadDebtId(safeGet(entry, 'id'))) === parseBadDebtId(active.badDebtId)
      ? { ...entry, status: 'restored', state: 'restored', restoredAt: date } : entry));
  return {
    entries: nextEntries,
    customer: { ...customer, bills },
    entry: nextEntries.find((entry) => entry.badDebtId === active.badDebtId) ?? null,
    restoredAmount: rupees(restoredCents)
  };
}
