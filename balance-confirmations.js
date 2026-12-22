// Plan 128 (Plan 101-202) — Balance confirmation acknowledgement record:
// a dated "you confirmed this balance on this date" ends the most
// common version of the "I never agreed to that balance" dispute,
// without settling, reducing, or increasing anything.
//
// This module is the RECORD only, and nothing else:
//
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     never imports another module, and never mutates an input.
//     Recording a confirmation changes no balance at all — a later
//     balance change leaves every earlier confirmation exactly as
//     recorded, and confirming a balance never settles, reduces, or
//     increases it. The record is only evidence of what was agreed.
//   - One balance-confirmation record per customer per date: saving
//     a second record for the same customer and date replaces the
//     first, so a customer can never carry two answers for one date.
//     A later confirmation is a new record for its own date; it
//     never rewrites an earlier one.
//   - A record names a customer, the exact balance confirmed, a
//     date, and how it was confirmed (in person, by message, or on
//     paper kept at the shop). It is not a payment, and it is not
//     the Plan 95 acknowledgement record — that record is neither
//     read nor written here, and this record carries no version
//     field of its own.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed). Half-formed records are refused
//     outright, never stored half-formed. Amounts are integer cents:
//     a plain rupees figure converts exactly once, a `*Cents`
//     figure passes through as-is, and anything else is refused.
//     A confirmed balance of zero is a real record (nothing due);
//     a negative figure is a credit balance, shown plainly as one.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */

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
function plainCents(value, opts) {
  const n = plainNumber(value, opts);
  return n === null || !Number.isInteger(n) ? null : n;
}

export function validBalanceConfirmationDate(value) {
  if (typeof value !== 'string') return null;
  const rawFolded = unwrapBracket(foldDigits(stripBidi(value.normalize('NFKC')).trim()));
  const dm = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})([\s\S]*)$/.exec(rawFolded);
  if (!dm) return null;
  const folded = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
  if (dm[4]) {
    const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(dm[4]);
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || year > 2099 || month < 1 || month > 12 || day < 1) return null;
  // Plan 130 fix: this table previously had 13 entries, shifting every
  // month from August onward by one and wrongly rejecting Aug 31,
  // Oct 31, and Dec 31 (while wrongly accepting Sep 31 and Nov 31).
  // The correct calendar has exactly 12 entries.
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? folded : null;
}

export const BALANCE_CONFIRMATION_METHODS = {
  IN_PERSON: 'in-person',
  MESSAGE: 'message',
  PAPER: 'paper',
};

export const BALANCE_CONFIRMATION_METHOD_LABELS = {
  'in-person': 'In person',
  message: 'By message',
  paper: 'On paper kept at the shop',
};

function cleanMethod(value) {
  const text = unwrapBracket(cleanText(value)).replace(/\u0640/g, '').toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!,\u06d4]+$/, '');
  if (['پیغام', 'بذریعہ-پیغام', 'فون', 'فون-کال', 'کال', 'واٹس-ایپ', 'بذریعہ-واٹس-ایپ', 'phone', 'phone-call', 'call'].includes(text)) return 'message';
  if (['حاضری', 'بالمشافہ', 'روبرو', 'روبرو-حاضری'].includes(text)) return 'in-person';
  if (['کاغذ', 'تحریری', 'کاغذ-پر', 'تحریری-ثبوت'].includes(text)) return 'paper';
  if (text === 'inperson') return 'in-person';
  if (text === 'by-message' || text === 'whatsapp' || text === 'sms' || text === 'text-message') return 'message';
  if (text === 'on-paper' || text === 'paper-kept-at-the-shop') return 'paper';
  return text;
}
export function balanceConfirmationMethodLabel(method) {
  const key = cleanMethod(method);
  return Object.prototype.hasOwnProperty.call(BALANCE_CONFIRMATION_METHOD_LABELS, key)
    ? BALANCE_CONFIRMATION_METHOD_LABELS[key] : 'Not recorded';
}

function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return stripBidi(String(value).normalize('NFKC')).trim();
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * integer `balanceCents` is used as-is, while a plain `balance` is
 * always rupees and converts exactly once (×100). Anything else is
 * null. Zero is allowed (nothing due); a negative figure is a
 * credit balance, not an error.
 */
export function balanceConfirmationAmountCents(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rawCents = safeGet(value, firstPresentKey(value, ['balanceCents', 'amountCents']) ?? 'balanceCents');
  const centsPresent = rawCents !== undefined && rawCents !== null
    && !(typeof rawCents === 'string' && rawCents.trim() === '');
  if (centsPresent) {
    // Present-but-corrupt cents refuse outright; falling back to
    // the rupees field would confirm a different balance.
    return plainCents(rawCents, { negative: true });
  }
  const plain = plainNumber(safeGet(value, firstPresentKey(value, ['balance', 'amount', 'balanceDue']) ?? 'balance'), { negative: true });
  if (plain === null) return null;
  const exact = plain * 100;
  return Math.abs(exact - Math.round(exact)) < 1e-6 ? Math.round(exact) : null;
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

// Matching key only: stored spelling is never rewritten, but case,
// tatweel and a trailing dot cannot split one record into two.
function idKey(text) { return text.replace(/\u0640/g, '').replace(/\.+$/, '').toLowerCase(); }
function cleanIdentity(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
  const raw = unwrapBracket(cleanText(value));
  if (/[\u0000-\u001F\u007F]/.test(raw) || raw.length > 128) return '';
  const text = foldDigits(raw).replace(/\u0640/g, '').replace(/ {2,}/g, ' ');
  if (!text || isPlaceholderText(text)) return '';
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text;
}
function cleanDisplay(value) {
  const text = cleanText(value);
  if (isPlaceholderText(text)) return '';
  const capped = text.slice(0, 500);
  return /[\uD800-\uDBFF]$/.test(capped) ? capped.slice(0, -1) : capped;
}

const GONE_STATUSES = ['deleted', 'cancelled', 'canceled', 'voided', 'void', 'trashed', 'removed', 'حذف', 'حذف-شدہ', 'منسوخ', 'منسوخ-شدہ'];
function isGoneRecord(record) {
  const flag = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', 'ہاں', 'جی', 'جی ہاں', 'haan', '1'].includes(unwrapBracket(cleanText(v)).replace(/\u0640/g, '').toLowerCase().replace(/[.!,\u06d4]+$/, '')));
  if (flag(safeGet(record, 'deleted')) || flag(safeGet(record, 'cancelled')) || flag(safeGet(record, 'canceled')) || flag(safeGet(record, 'isDeleted'))) return true;
  // Both fields, compound/bracket/Urdu gone in any part.
  return [safeGet(record, 'status'), safeGet(record, 'state')]
    .some((v) => unwrapBracket(cleanText(v)).replace(/\u0640/g, '').toLowerCase()
      .split(/\s*[/|,;]\s*|\s+-\s+/)
      .some((part) => GONE_STATUSES.includes(part.trim().replace(/[\s_]+/g, '-').replace(/[.!,\u06d4]+$/, ''))));
}

// Only these keys ever survive normalisation. Anything else on the
// input — including any payment, bill, or version field — is dropped,
// so a confirmation can never grow into a payment or a version record.
const BALANCE_CONFIRMATION_KEYS = ['id', 'customer', 'customerName', 'balanceCents', 'date', 'method', 'recordedBy', 'note'];

export function normalizeBalanceConfirmation(record) {
  if (!record || typeof record !== 'object') return null;
  // A deleted/cancelled confirmation is withdrawn evidence; it
  // must not keep proving a balance the record no longer stands by.
  if (isGoneRecord(record)) return null;
  const id = firstClean(record, ['id', 'confirmationId'], cleanIdentity);
  const customer = firstClean(record, ['customer', 'customerId', 'customer_id'], cleanIdentity);
  const balanceCents = balanceConfirmationAmountCents(record);
  const date = firstClean(record, ['date', 'confirmedAt', 'confirmationDate', 'confirmedDate'], (v) => validBalanceConfirmationDate(v) ?? '');
  const method = firstClean(record, ['method', 'channel', 'via'], (v) => {
    const m = cleanMethod(v);
    return Object.values(BALANCE_CONFIRMATION_METHODS).includes(m) ? m : '';
  });
  if (!id || !customer || balanceCents === null || !date) return null;
  if (!Object.values(BALANCE_CONFIRMATION_METHODS).includes(method)) return null;
  const out = {
    id,
    customer,
    customerName: firstClean(record, ['customerName', 'name'], cleanDisplay),
    balanceCents,
    date,
    method,
    recordedBy: firstClean(record, ['recordedBy', 'by', 'recorded_by'], cleanDisplay),
    note: firstClean(record, ['note', 'notes', 'remark'], cleanDisplay),
  };
  // Prove the fence: the normalised record carries exactly the
  // allowed keys, nothing more.
  if (Object.keys(out).some((key) => !BALANCE_CONFIRMATION_KEYS.includes(key))) return null;
  return out;
}

export function normalizeBalanceConfirmationList(list) {
  if (!Array.isArray(list)) return [];
  const byKey = new Map();
  for (const item of list) {
    const record = normalizeBalanceConfirmation(item);
    if (!record) continue;
    // Last record wins for one customer + one date, and takes the
    // last position too (delete-then-set), matching upsert order.
    const key = `${idKey(record.customer)}::${record.date}`;
    byKey.delete(key);
    byKey.set(key, record);
  }
  const byId = new Map();
  for (const record of byKey.values()) {
    byId.set(idKey(record.id), record);
  }
  // When two records share an id but different customer/date keys,
  // the later one wins and the earlier key is dropped with it.
  const kept = [...byKey.values()].filter((record) => byId.get(idKey(record.id)) === record);
  return kept;
}

export function upsertBalanceConfirmation(list, record) {
  const normalized = normalizeBalanceConfirmation(record);
  if (!normalized) return Array.isArray(list) ? normalizeBalanceConfirmationList(list) : [];
  const kept = normalizeBalanceConfirmationList(list).filter(
    (item) => idKey(item.id) !== idKey(normalized.id)
      && !(idKey(item.customer) === idKey(normalized.customer) && item.date === normalized.date),
  );
  return [...kept, normalized];
}

export function removeBalanceConfirmation(list, id) {
  const wanted = cleanIdentity(id);
  if (!wanted) return Array.isArray(list) ? normalizeBalanceConfirmationList(list) : [];
  return normalizeBalanceConfirmationList(list).filter((item) => idKey(item.id) !== idKey(wanted));
}

export function findBalanceConfirmation(list, id) {
  const wanted = cleanIdentity(id);
  if (!wanted) return null;
  return normalizeBalanceConfirmationList(list).find((item) => idKey(item.id) === idKey(wanted)) || null;
}

/** One customer's confirmations, newest date first, then id A–Z. */
export function confirmationsForCustomer(list, customer) {
  const wanted = cleanIdentity(customer);
  if (!wanted) return [];
  return normalizeBalanceConfirmationList(list)
    .filter((item) => idKey(item.customer) === idKey(wanted))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

export function latestConfirmationForCustomer(list, customer) {
  const rows = confirmationsForCustomer(list, customer);
  return rows.length > 0 ? rows[0] : null;
}

export function formatBalanceConfirmationCents(cents) {
  if (!Number.isInteger(cents) || Math.abs(cents) > 1e14) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

export function balanceConfirmationSummaryText(list, customer) {
  const rows = confirmationsForCustomer(list, customer);
  if (rows.length === 0) return 'No balance confirmation recorded.';
  const latest = rows[0];
  return `${rows.length} confirmation${rows.length === 1 ? '' : 's'}; latest ${latest.date}: ${formatBalanceConfirmationCents(latest.balanceCents)} (${balanceConfirmationMethodLabel(latest.method)}).`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function balanceConfirmationHtml(list, customer) {
  const rows = customer ? confirmationsForCustomer(list, customer) : normalizeBalanceConfirmationList(list).sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  if (rows.length === 0) return '<p>No balance confirmation recorded.</p>';
  const body = rows.map((row) => {
    const balance = row.balanceCents < 0
      ? `${formatBalanceConfirmationCents(row.balanceCents)} (credit)`
      : formatBalanceConfirmationCents(row.balanceCents);
    return `<tr><td>${escapeHtml(labelView(row.customerName) || row.customer)}</td><td>${escapeHtml(row.date)}</td><td>${balance}</td><td>${escapeHtml(balanceConfirmationMethodLabel(row.method))}</td><td>${escapeHtml(labelView(row.recordedBy) || '—')}</td><td>${escapeHtml(labelView(row.note) || '—')}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Customer</th><th>Date</th><th>Balance confirmed</th><th>Method</th><th>Recorded by</th><th>Note</th></tr></thead><tbody>${body}</tbody></table><p>Confirming a balance never settles, reduces, or increases it — this is only the dated record of what the customer agreed.</p>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@|%]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function balanceConfirmationCsv(list, customer) {
  const rows = customer ? confirmationsForCustomer(list, customer) : normalizeBalanceConfirmationList(list);
  const lines = rows.map((row) => [row.id, row.customer, labelView(row.customerName), row.balanceCents, row.date, row.method, labelView(row.recordedBy), labelView(row.note)].map(csvCell).join(','));
  return `id,customer,customer_name,balance_cents,date,method,recorded_by,note\n${lines.join('\n')}${lines.length > 0 ? '\n' : ''}`;
}

export function balanceConfirmationFilename() {
  return 'balance-confirmations.csv';
}
