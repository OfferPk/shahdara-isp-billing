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
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(value.normalize('NFKC')).trim();
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text);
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
  const folded = foldDigits(value.normalize('NFKC')).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(folded);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || month < 1 || month > 12 || day < 1) return null;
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
  const text = cleanText(value).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!,]+$/, '');
  if (text === 'inperson') return 'in-person';
  if (text === 'by-message') return 'message';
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
  const rawCents = value.balanceCents;
  const centsPresent = rawCents !== undefined && rawCents !== null
    && !(typeof rawCents === 'string' && rawCents.trim() === '');
  if (centsPresent) {
    // Present-but-corrupt cents refuse outright; falling back to
    // the rupees field would confirm a different balance.
    return plainCents(rawCents, { negative: true });
  }
  const plain = plainNumber(value.balance, { negative: true });
  if (plain === null) return null;
  const exact = plain * 100;
  return Math.abs(exact - Math.round(exact)) < 1e-6 ? Math.round(exact) : null;
}
const PLACEHOLDERS = new Set(['n/a', 'na', 'n.a.', 'unknown', 'tbd', '-', '--', 'null', 'undefined', 'none', 'nil']);
function cleanIdentity(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
  const raw = cleanText(value);
  if (/[\u0000-\u001F\u007F]/.test(raw) || raw.length > 128) return '';
  const text = foldDigits(raw).replace(/ {2,}/g, ' ');
  if (!text || PLACEHOLDERS.has(text.toLowerCase())) return '';
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text;
}
function cleanDisplay(value) {
  const text = cleanText(value);
  if (PLACEHOLDERS.has(text.toLowerCase())) return '';
  const capped = text.slice(0, 500);
  return /[\uD800-\uDBFF]$/.test(capped) ? capped.slice(0, -1) : capped;
}

// Only these keys ever survive normalisation. Anything else on the
// input — including any payment, bill, or version field — is dropped,
// so a confirmation can never grow into a payment or a version record.
const BALANCE_CONFIRMATION_KEYS = ['id', 'customer', 'customerName', 'balanceCents', 'date', 'method', 'recordedBy', 'note'];

export function normalizeBalanceConfirmation(record) {
  if (!record || typeof record !== 'object') return null;
  const id = cleanIdentity(record.id);
  const customer = cleanIdentity(record.customer);
  const balanceCents = balanceConfirmationAmountCents(record);
  const date = validBalanceConfirmationDate(record.date);
  const method = cleanMethod(record.method);
  if (!id || !customer || balanceCents === null || !date) return null;
  if (!Object.values(BALANCE_CONFIRMATION_METHODS).includes(method)) return null;
  const out = {
    id,
    customer,
    customerName: cleanDisplay(record.customerName),
    balanceCents,
    date,
    method,
    recordedBy: cleanDisplay(record.recordedBy),
    note: cleanDisplay(record.note),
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
    // Last record wins for one customer + one date, and for one id.
    byKey.set(`${record.customer}::${record.date}`, record);
  }
  const byId = new Map();
  for (const record of byKey.values()) {
    byId.set(record.id, record);
  }
  // When two records share an id but different customer/date keys,
  // the later one wins and the earlier key is dropped with it.
  const kept = [...byKey.values()].filter((record) => byId.get(record.id) === record);
  return kept;
}

export function upsertBalanceConfirmation(list, record) {
  const normalized = normalizeBalanceConfirmation(record);
  if (!normalized) return Array.isArray(list) ? normalizeBalanceConfirmationList(list) : [];
  const kept = normalizeBalanceConfirmationList(list).filter(
    (item) => item.id !== normalized.id
      && !(item.customer === normalized.customer && item.date === normalized.date),
  );
  return [...kept, normalized];
}

export function removeBalanceConfirmation(list, id) {
  const wanted = cleanIdentity(id);
  if (!wanted) return Array.isArray(list) ? normalizeBalanceConfirmationList(list) : [];
  return normalizeBalanceConfirmationList(list).filter((item) => item.id !== wanted);
}

export function findBalanceConfirmation(list, id) {
  const wanted = cleanIdentity(id);
  if (!wanted) return null;
  return normalizeBalanceConfirmationList(list).find((item) => item.id === wanted) || null;
}

/** One customer's confirmations, newest date first, then id A–Z. */
export function confirmationsForCustomer(list, customer) {
  const wanted = cleanIdentity(customer);
  if (!wanted) return [];
  return normalizeBalanceConfirmationList(list)
    .filter((item) => item.customer === wanted)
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
    return `<tr><td>${escapeHtml(row.customerName || row.customer)}</td><td>${escapeHtml(row.date)}</td><td>${balance}</td><td>${escapeHtml(balanceConfirmationMethodLabel(row.method))}</td><td>${escapeHtml(row.recordedBy || '—')}</td><td>${escapeHtml(row.note || '—')}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Customer</th><th>Date</th><th>Balance confirmed</th><th>Method</th><th>Recorded by</th><th>Note</th></tr></thead><tbody>${body}</tbody></table><p>Confirming a balance never settles, reduces, or increases it — this is only the dated record of what the customer agreed.</p>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function balanceConfirmationCsv(list, customer) {
  const rows = customer ? confirmationsForCustomer(list, customer) : normalizeBalanceConfirmationList(list);
  const lines = rows.map((row) => [row.id, row.customer, row.customerName, row.balanceCents, row.date, row.method, row.recordedBy, row.note].map(csvCell).join(','));
  return `id,customer,customer_name,balance_cents,date,method,recorded_by,note\n${lines.join('\n')}${lines.length > 0 ? '\n' : ''}`;
}

export function balanceConfirmationFilename() {
  return 'balance-confirmations.csv';
}
