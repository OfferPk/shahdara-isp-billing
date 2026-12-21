// Transaction entry pre-fill (Plan 376): the transaction entry form
// names the customer's oldest open bill — its amount and its month —
// as a reference under the amount field, so the operator sees which
// bill is oldest and what is still open on it. The offered amount
// is the amount still open on that bill, taken from the allocation
// engine's own figures, so it comes from the bill itself and never
// from memory — and never an invented figure for an unpriced bill.
// (Plan 429 / Plan 522: the field's starting amount is the
// customer's FULL dues, not the oldest bill alone — the line says so
// plainly and never claims the oldest bill is the starting amount.)
// A customer with no open bill offers nothing: the pre-fill is null
// and the form starts blank. The pre-fill only offers; it posts
// nothing by itself and it changes no bill, payment, or customer
// record.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

const TRANSACTION_PREFILL_MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

const TRANSACTION_PREFILL_LINE_TEMPLATE =
  'Oldest open bill {month}: PKR {amount} still open — the amount field starts with your full dues.';

const PREFILL_PLACEHOLDER_WORDS = new Set(['na', 'unknown', 'none', 'null', 'undefined', 'not', 'recorded', 'unassigned', 'set', 'available', 'dash', 'blank', 'empty']);
function cleanPrefillInvisible(value) {
  return String(value).replace(/[\u0640\uFE00-\uFE0F\u202A-\u202E\u2066-\u2069]/g, '');
}
// Urdu/Arabic-Indic and fullwidth digits fold to ASCII, so a date or
// amount typed on an Urdu or fullwidth keyboard reads the same.
function foldPrefillDigits(value) {
  return cleanPrefillInvisible(value).normalize('NFKC')
    .replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
      const code = ch.codePointAt(0);
      return String(code >= 0xFF10 ? code - 0xFF10 : code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
    })
    .replace(/\uFF0D/g, '-');
}
// A placeholder is not a name, an id, or a note: '-', 'N/A',
// '(none / not recorded)' and friends read as empty. Urdu-script
// words are never placeholders.
function isPrefillPlaceholder(value) {
  const clean = cleanPrefillInvisible(value).normalize('NFKC').trim();
  if (/[\u0627-\u064A\u066E-\u06D3]/.test(clean)) return false;
  if (['', '-', '--', '\u2014', '\u2013', '.', '...'].includes(clean)) return true;
  const tokens = clean.toLowerCase().replace(/n\s*\/\s*a/g, 'na').split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => PREFILL_PLACEHOLDER_WORDS.has(token));
}
function canonicalPrefillIdKey(value) {
  return foldPrefillDigits(value).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? String(Number(part)) : part)).join('');
}
function canonicalPrefillWord(value) {
  return foldPrefillDigits(value).toLowerCase().replace(/[^a-z]/g, '');
}
function cleanTransactionPrefillText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const clean = cleanPrefillInvisible(value).normalize('NFKC').replace(/[ \t]+/g, ' ').trim();
  return isPrefillPlaceholder(clean) ? '' : clean;
}
// Stored/imported month spellings (2026.09, 2026/09, 09/2026) read
// as the canonical YYYY-MM key; the strict validator below stays
// strict, and a month name is never guessed into a month.
function canonicalPrefillMonth(value) {
  if (typeof value !== 'string') return '';
  const clean = foldPrefillDigits(value).trim();
  let m = /^(\d{4})[-/.](\d{1,2})$/.exec(clean);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = /^(\d{1,2})[-/](\d{4})$/.exec(clean);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`;
  return '';
}
function parsePrefillMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let clean = foldPrefillDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|\/-)$/i, '')
    .replace(/,/g, '')
    .replace(/(?<=\d)[ \u00A0](?=\d)/g, '');
  if (!clean || !/^-?\d+(?:\.\d+)?$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
}
function isVoidedPrefillBill(bill) {
  // Voided may be recorded as a flag, a status, or a state, in
  // English or as haan; false/nahi/no stay live, and a paid or
  // pending status is decided by the balance, never here.
  for (const key of ['voided', 'status', 'state']) {
    let flag;
    try { flag = bill[key]; } catch { continue; }
    if (flag === true || flag === 1) {
      if (key === 'voided') return true;
      continue;
    }
    if (typeof flag !== 'string') continue;
    const word = canonicalPrefillWord(flag);
    if (['true', 'yes', 'y', '1', 'voided', 'void', 'haan', 'han', 'cancelled', 'canceled'].includes(word)) {
      if (key === 'voided' || word === 'voided' || word === 'void' || word === 'cancelled' || word === 'canceled') return true;
    }
  }
  return false;
}

/** Strict YYYY-MM month (01–12). */
export function isStrictTransactionPrefillMonth(value) {
  if (typeof value !== 'string') return false;
  const match = TRANSACTION_PREFILL_MONTH_PATTERN.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

function escapeTransactionPrefillHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function formatTransactionPrefillAmount(amount) {
  return Number(amount).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/**
 * The pre-fill for the transaction entry form: the customer's oldest
 * open bill — the earliest bill month whose remaining balance (from
 * the allocation engine) is still positive.
 *
 * @param {Object} customer - the customer record ({ id, bills }).
 * @param {Object} allocations - the allocation engine result for the
 *   state, with a forMonth(customerId, month) lookup.
 * @returns {{ amount: number, month: string, billAmount: number|null } | null}
 *   amount is the amount still open on that bill, in PKR; month is
 *   the bill's month; billAmount is the bill's full due amount (null
 *   when the bill is unpriced). Null when the customer has no open
 *   bill — an unpriced bill never offers an amount, and a bill whose
 *   balance is zero or negative is not open.
 */
export function oldestOpenBillPrefill(customer, allocations) {
  let customerId = '';
  let bills = [];
  try {
    if (!customer || typeof customer !== 'object') return null;
    customerId = cleanTransactionPrefillText(customer.id);
    bills = Array.isArray(customer.bills) ? customer.bills : [];
  } catch {
    return null;
  }
  if (!customerId) return null;
  let forMonth = null;
  try {
    forMonth = allocations && typeof allocations.forMonth === 'function'
      ? allocations.forMonth
      : null;
  } catch {
    return null;
  }
  if (!forMonth) return null;
  // One row per canonical month: duplicate-month bills share one
  // outstanding figure (looked up once), and a priced duplicate
  // names the bill amount even when an unpriced duplicate sits
  // first. A damaged row is skipped, never drops the rest.
  const byMonth = new Map();
  for (const bill of bills) {
    try {
      if (!bill || typeof bill !== 'object' || isVoidedPrefillBill(bill)) continue;
      const month = canonicalPrefillMonth(bill.month);
      if (!month) continue;
      const due = parsePrefillMoney(bill.dueAmount);
      const dueAmount = due !== null && due > 0 ? due : null;
      const existing = byMonth.get(month);
      if (!existing || (existing.billAmount === null && dueAmount !== null)) {
        byMonth.set(month, { month, billAmount: dueAmount });
      }
    } catch {
      continue;
    }
  }
  const ordered = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  for (const bill of ordered) {
    let summary = null;
    try {
      summary = forMonth(customerId, bill.month);
    } catch {
      continue;
    }
    // The cents and rupees balance fields are read separately: one
    // damaged field never drops a usable figure in the other.
    let balanceCents = null;
    try { balanceCents = parsePrefillMoney(summary?.balanceDueCents); } catch { balanceCents = null; }
    if (balanceCents === null) {
      let balanceDue = null;
      try { balanceDue = parsePrefillMoney(summary?.balanceDue); } catch { balanceDue = null; }
      if (balanceDue !== null) balanceCents = Math.round(balanceDue * 100);
    }
    if (balanceCents === null || balanceCents <= 0) continue;
    return { amount: balanceCents / 100, month: bill.month, billAmount: bill.billAmount };
  }
  return null;
}

/**
 * Plain-words line for the offered pre-fill, e.g.
 * "Oldest open bill 2026-09: PKR 1,500 still open — the amount
 * field starts with your full dues." The oldest bill is named as a
 * reference; the line never claims it is the starting amount — the
 * field holds full dues (Plan 429). Returns '' when there is no
 * pre-fill to offer.
 * `template` may carry {month} and {amount} placeholders; a template
 * without both placeholders falls back to the plain default.
 */
export function transactionPrefillLineText(prefill, template) {
  try {
    if (!prefill || typeof prefill !== 'object') return '';
    const month = canonicalPrefillMonth(prefill.month);
    if (!month) return '';
    const amount = parsePrefillMoney(prefill.amount);
    if (amount === null || amount <= 0) return '';
    const hasPlaceholders = typeof template === 'string'
      && /\{\s*month\s*\}/.test(template) && /\{\s*amount\s*\}/.test(template);
    const text = hasPlaceholders ? template : TRANSACTION_PREFILL_LINE_TEMPLATE;
    return text
      .replace(/\{\s*month\s*\}/g, month)
      .replace(/\{\s*amount\s*\}/g, formatTransactionPrefillAmount(amount));
  } catch {
    return '';
  }
}

/**
 * The pre-fill line as escaped HTML for the transaction entry form,
 * or '' when there is no pre-fill to offer. `labels.line` is the
 * template for the line (plain default when omitted).
 */
export function transactionPrefillLineHtml(prefill, labels = {}) {
  let line;
  try { line = labels && typeof labels === 'object' ? labels.line : undefined; } catch { line = undefined; }
  const text = transactionPrefillLineText(prefill, line);
  if (!text) return '';
  return `<p class="txp-prefill-line">${escapeTransactionPrefillHtml(text)}</p>`;
}
