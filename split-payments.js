// Plan 130 (Plan 101-202) — Split payment across methods on one receipt.
//
// A customer who pays part in cash and part by transfer used to get
// two receipts, or one receipt that hid the split, so a per-method
// reconciliation could never tie back to the receipt. This module
// is the one honest receipt for that one payment:
//
//   - One receipt, one receipt number, one total: a record carries
//     a single payment split across two or more methods, each part
//     naming its method and its amount. The parts sum exactly to
//     the receipt total in integer cents, and a caller-supplied
//     total that disagrees with its parts is refused outright,
//     never silently corrected.
//   - Splitting never creates a second payment record or a second
//     receipt number: a receipt number already on record is never
//     recorded again, and there is no edit or remove function —
//     a wrong split is corrected by the correction workflow, not
//     by rewriting this record.
//   - Each part appears in its method's reconciliation: parts are
//     grouped by method the same way the per-method reconciliation
//     groups them — cash (Cash and every "Cash at … shop" variant),
//     bank transfer (Bank Transfer, Raast), mobile wallet
//     (JazzCash, Easypaisa, NayaPay) — and any other recorded
//     method keeps its own label as its own group, never coerced.
//     This module imports nothing and reads no other record: the
//     grouping is mirrored here in plain code, and the
//     reconciliation itself is never opened or rewritten.
//   - This is a different split from allocating one payment across
//     bills: that allocation is never read or rewritten here. This
//     record only says how one payment's money arrived, method by
//     method, under one receipt number.
//   - Pure and import-free: the caller supplies every record, and
//     the module never reads storage, the clock, or the network,
//     never mutates an input, and never changes any payment total.
//     Amounts are integer cents: a plain rupees figure converts
//     exactly once, a `*Cents` figure passes through as-is.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */
export function validSplitReceiptDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? value : null;
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return foldStored(value.normalize('NFKC').replace(INVISIBLE_RE, '')).replace(/\s+/g, ' ').trim();
}

function foldDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}


// Stored-form rescue (re-audit): fullwidth ASCII and tatweel fold
// away, a compound placeholder ("N/A - name") is no value at all
// while a pure Urdu name is real, and one throwing getter must
// never hide the rest of the row or the list. Text stays
// string-only: a number, boolean, or object is never an identity.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
function foldStored(value) {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/\u0640/g, '');
}
const PLACEHOLDER_RE = /^(?:n\s*\/\s*a|na|none|null|nil|unknown|tbd|نامعلوم)(?:$|[\s\-\/:.,|])/i;
function isPlaceholder(cleaned) {
  if (!cleaned) return true;
  if (/^[-?._]+$/.test(cleaned)) return true;
  return PLACEHOLDER_RE.test(cleaned);
}
function safeGet(obj, key) {
  try { return obj[key]; } catch { return undefined; }
}
function pickText(raw, keys) {
  for (const key of keys) {
    const cleaned = cleanText(safeGet(raw, key));
    if (cleaned && !isPlaceholder(cleaned)) return cleaned;
  }
  return '';
}
// Canonical identity: "#REC-001", "rec1", and "REC-1" are one
// record; the stored spelling itself is never rewritten.
function canonicalKey(value) {
  const cleaned = foldDigits(cleanText(value)).toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return cleaned.replace(/\d+/g, (run) => String(Number(run)));
}
function isArchivedRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const flag = safeGet(value, 'archived');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'archived', 'haan', 'ji haan', 'ہاں', 'جی ہاں']
    .includes(cleanText(flag).toLowerCase().replace(/[.]+$/, ''))) return true;
  const status = cleanText(safeGet(value, 'status')).toLowerCase().replace(/[.]+$/, '');
  return status === 'archived' || status === 'cancelled' || status === 'canceled' || status === 'منسوخ';
}
// A stored dot/slash/datetime date is read as its calendar date;
// the public validator stays strict ISO only.
function canonicalDate(value) {
  const cleaned = foldDigits(cleanText(value));
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(cleaned) || /^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/.exec(cleaned);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return validDateIso(iso) ? iso : null;
}
function centsFromStored(value) {
  if (Number.isSafeInteger(value)) return value;
  if (typeof value === 'string') {
    const text = foldDigits(foldStored(value).trim());
    if (/^-?\d+$/.test(text)) {
      const parsed = Number(text);
      if (Number.isSafeInteger(parsed)) return parsed;
    }
  }
  return null;
}

function validDateIso(iso) { return validSplitReceiptDate(iso) !== null; }

/** Strict rupees to cents: plain decimal only, at most two places. */
function strictRupeesCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents) || Math.abs(value * 100 - cents) > 1e-6) return null;
    return cents;
  }
  if (typeof value === 'string') {
    const text = foldDigits(foldStored(value).trim());
    if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return null;
    const cents = Math.round(Number(text) * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  return null;
}


/**
 * One part amount to integer cents, without ever guessing the unit:
 * an integer `amountCents` is used as-is, while a plain `amount`
 * is always rupees and converts exactly once (×100). Anything else
 * — or a zero or negative part, which is not a part of a payment —
 * is null.
 */
export function splitPartAmountCents(part) {
  if (!part || typeof part !== 'object') return null;
  let cents = centsFromStored(safeGet(part, 'amountCents'));
  if (cents === null) {
    for (const key of ['amount', 'partAmount', 'value']) {
      const raw = safeGet(part, key);
      if (raw !== undefined && raw !== null && raw !== '') { cents = strictRupeesCents(raw); break; }
    }
  }
  if (cents === null || cents <= 0) return null;
  return cents;
}

// Canonical method group, mirroring the per-method reconciliation
// grouping: cash variants group under cash, bank transfer and Raast
// under bank transfer, the three wallets under mobile wallet, and
// anything else keeps its own lower-cased label as its group.
const CASH_ALIASES = new Set(['cash']);
const BANK_ALIASES = new Set(['bank transfer', 'banktransfer', 'bank_transfer', 'raast']);
const WALLET_ALIASES = new Set(['jazzcash', 'jazz cash', 'easypaisa', 'easy paisa', 'nayapay', 'naya pay', 'mobile wallet', 'mobilewallet', 'mobile_wallet', 'wallet']);

export function splitMethodGroup(method) {
  const raw = cleanText(method);
  if (!raw || isPlaceholder(raw)) return null;
  const key = raw.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[\s\-_]+/g, ' ').replace(/[.]+$/, '').trim();
  if (!key) return null;
  if (CASH_ALIASES.has(key) || key.startsWith('cash at ') || key.startsWith('cash ')) return 'cash';
  if (BANK_ALIASES.has(key) || key.startsWith('bank transfer') || key.startsWith('raast')) return 'bank_transfer';
  if (WALLET_ALIASES.has(key) || /^(jazz ?cash|easy ?paisa|naya ?pay)\b/.test(key)) return 'mobile_wallet';
  return key;
}

export function splitMethodGroupLabel(group) {
  if (group === 'cash') return 'Cash';
  if (group === 'bank_transfer') return 'Bank transfer';
  if (group === 'mobile_wallet') return 'Mobile wallet';
  return group || 'Not recorded';
}

// Only these keys ever survive normalisation on a part.
const SPLIT_PART_KEYS = ['method', 'group', 'amountCents'];

export function normalizeSplitPart(part) {
  if (!part || typeof part !== 'object') return null;
  const method = pickText(part, ['method', 'paymentMethod', 'mode']);
  const amountCents = splitPartAmountCents(part);
  if (!method || amountCents === null) return null;
  const group = splitMethodGroup(method);
  if (!group) return null;
  const out = { method, group, amountCents };
  if (Object.keys(out).some((key) => !SPLIT_PART_KEYS.includes(key))) return null;
  return out;
}

// Only these keys ever survive normalisation on a receipt.
const SPLIT_RECEIPT_KEYS = ['id', 'receiptNumber', 'customer', 'customerName', 'date', 'parts', 'totalCents', 'note'];

export function normalizeSplitReceipt(record) {
  if (!record || typeof record !== 'object' || isArchivedRecord(record)) return null;
  const id = pickText(record, ['id', 'splitId', 'recordId']);
  const receiptNumber = pickText(record, ['receiptNumber', 'receiptNo', 'receipt']);
  const customer = pickText(record, ['customer', 'customerId']);
  const date = canonicalDate(pickText(record, ['date', 'receiptDate', 'paymentDate']));
  if (!id || !receiptNumber || !customer || !date) return null;
  const rawParts = safeGet(record, 'parts') || safeGet(record, 'splitParts');
  if (!Array.isArray(rawParts) || rawParts.length < 2) return null;
  const parts = [];
  const seenMethods = new Set();
  for (const rawPart of rawParts) {
    const part = normalizeSplitPart(rawPart);
    if (!part) return null;
    // The same method twice is not a split across methods.
    const methodKey = part.method.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
    if (seenMethods.has(methodKey)) return null;
    seenMethods.add(methodKey);
    parts.push(part);
  }
  const totalCents = parts.reduce((sum, part) => sum + part.amountCents, 0);
  // A caller-supplied total that disagrees with its parts is
  // refused outright, never silently corrected to match.
  const storedTotalCents = safeGet(record, 'totalCents');
  if (storedTotalCents !== undefined && storedTotalCents !== null && storedTotalCents !== ''
      && !(typeof storedTotalCents === 'string' && isPlaceholder(cleanText(storedTotalCents)))) {
    if (centsFromStored(storedTotalCents) !== totalCents) return null;
  }
  const storedTotal = safeGet(record, 'total') ?? safeGet(record, 'totalAmount');
  if (storedTotal !== undefined && storedTotal !== null && storedTotal !== ''
      && !(typeof storedTotal === 'string' && isPlaceholder(cleanText(storedTotal)))) {
    const supplied = strictRupeesCents(storedTotal);
    if (supplied === null || supplied !== totalCents) return null;
  }
  const out = {
    id,
    receiptNumber,
    customer,
    customerName: pickText(record, ['customerName', 'name']),
    date,
    parts,
    totalCents,
    note: pickText(record, ['note', 'remarks']),
  };
  if (Object.keys(out).some((key) => !SPLIT_RECEIPT_KEYS.includes(key))) return null;
  return out;
}

/**
 * Normalised list, first record wins: a later record reusing an id
 * or a receipt number is dropped, never rewritten over the first —
 * so one payment can never grow a second receipt number.
 */
export function normalizeSplitReceiptList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenNumbers = new Set();
  const out = [];
  for (const item of list) {
    const record = normalizeSplitReceipt(item);
    if (!record) continue;
    const numberKey = canonicalKey(record.receiptNumber);
    if (seenIds.has(canonicalKey(record.id)) || seenNumbers.has(numberKey)) continue;
    seenIds.add(canonicalKey(record.id));
    seenNumbers.add(numberKey);
    out.push(record);
  }
  return out;
}

/** Append-only: a refused record leaves the list exactly as it was. */
export function upsertSplitReceipt(list, record) {
  const normalized = normalizeSplitReceipt(record);
  const base = normalizeSplitReceiptList(list);
  if (!normalized) return base;
  if (base.some((item) => canonicalKey(item.id) === canonicalKey(normalized.id) || canonicalKey(item.receiptNumber) === canonicalKey(normalized.receiptNumber))) return base;
  return [...base, normalized];
}

export function findSplitReceipt(list, receiptNumber) {
  const wanted = canonicalKey(receiptNumber);
  if (!wanted || isPlaceholder(cleanText(receiptNumber))) return null;
  return normalizeSplitReceiptList(list).find((item) => canonicalKey(item.receiptNumber) === wanted) || null;
}

/** One customer's split receipts, newest date first, then receipt number A–Z. */
export function splitReceiptsForCustomer(list, customer) {
  const wanted = canonicalKey(customer);
  if (!wanted || isPlaceholder(cleanText(customer))) return [];
  return normalizeSplitReceiptList(list)
    .filter((item) => canonicalKey(item.customer) === wanted)
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.receiptNumber < b.receiptNumber ? -1 : a.receiptNumber > b.receiptNumber ? 1 : 0)));
}

/** Per-method totals for one receipt: parts in one group sum into one row. */
export function methodTotalsForReceipt(receipt) {
  const record = normalizeSplitReceipt(receipt);
  if (!record) return [];
  const byGroup = new Map();
  for (const part of record.parts) {
    const row = byGroup.get(part.group) || { group: part.group, label: splitMethodGroupLabel(part.group), methods: [], amountCents: 0 };
    if (!row.methods.includes(part.method)) row.methods.push(part.method);
    row.amountCents += part.amountCents;
    byGroup.set(part.group, row);
  }
  return [...byGroup.values()];
}

/** Per-method totals across receipts: every part lands in its method's row. */
export function methodTotalsAcrossReceipts(list) {
  const byGroup = new Map();
  for (const receipt of normalizeSplitReceiptList(list)) {
    for (const row of methodTotalsForReceipt(receipt)) {
      const existing = byGroup.get(row.group) || { group: row.group, label: row.label, methods: [], amountCents: 0 };
      for (const method of row.methods) {
        if (!existing.methods.includes(method)) existing.methods.push(method);
      }
      existing.amountCents += row.amountCents;
      byGroup.set(row.group, existing);
    }
  }
  return [...byGroup.values()];
}

export function formatSplitCents(cents) {
  if (!Number.isInteger(cents)) return '—';
  return `Rs. ${(cents / 100).toFixed(2)}`;
}

export function splitReceiptSummaryText(list, receiptNumber) {
  const receipt = findSplitReceipt(list, receiptNumber);
  if (!receipt) return 'No split receipt recorded.';
  const parts = receipt.parts.map((part) => `${part.method} ${formatSplitCents(part.amountCents)}`).join(' + ');
  return `Receipt ${receipt.receiptNumber} (${receipt.date}): ${parts} = ${formatSplitCents(receipt.totalCents)}. One receipt, one total — split across ${receipt.parts.length} methods.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function splitReceiptHtml(receipt) {
  const record = normalizeSplitReceipt(receipt);
  if (!record) return '<p>No split receipt recorded.</p>';
  const rows = record.parts.map((part) => `<tr><td>${escapeHtml(part.method)}</td><td>${escapeHtml(splitMethodGroupLabel(part.group))}</td><td>${formatSplitCents(part.amountCents)}</td></tr>`).join('');
  return `<p><strong>Receipt ${escapeHtml(record.receiptNumber)}</strong> — ${escapeHtml(record.customerName || record.customer)} — ${escapeHtml(record.date)}</p><table><thead><tr><th>Method</th><th>Method group</th><th>Amount</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="2">Receipt total (one payment, one receipt)</th><th>${formatSplitCents(record.totalCents)}</th></tr></tfoot></table>${record.note ? `<p>${escapeHtml(record.note)}</p>` : ''}`;
}

export function splitReceiptListHtml(list, receiptNumber) {
  const rows = receiptNumber ? [findSplitReceipt(list, receiptNumber)].filter(Boolean) : normalizeSplitReceiptList(list);
  if (rows.length === 0) return '<p>No split receipt recorded.</p>';
  return rows.map((receipt) => splitReceiptHtml(receipt)).join('');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One CSV row per part, so each part ties to its method's reconciliation. */
export function splitReceiptCsv(list, receiptNumber) {
  const rows = receiptNumber ? [findSplitReceipt(list, receiptNumber)].filter(Boolean) : normalizeSplitReceiptList(list);
  const lines = [];
  for (const receipt of rows) {
    for (const part of receipt.parts) {
      lines.push([receipt.receiptNumber, receipt.customer, receipt.customerName, receipt.date, part.method, part.group, part.amountCents, receipt.totalCents, receipt.note].map(csvCell).join(','));
    }
  }
  return `receipt_number,customer,customer_name,date,method,method_group,part_cents,receipt_total_cents,note\n${lines.join('\n')}${lines.length > 0 ? '\n' : ''}`;
}

export function splitReceiptFilename() {
  return 'split-receipts.csv';
}
