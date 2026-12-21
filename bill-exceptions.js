// Plan 107 (Plan 101-202) — Pre-issue bill exception report.
//
// A read-only check run BEFORE bills are posted, so a wrong price or a
// duplicated bill is caught while it is still easy to correct, instead
// of becoming a dispute afterwards (Plans 61-65). This module posts
// nothing itself and changes no bill, payment, or customer record.
//
// Four reasons, and only four:
//   - zero_amount: the bill carries no amount (exactly zero, or no usable
//     amount recorded at all — the detail says which, never guessed).
//   - duplicate_bill: a second (or third) bill for the same customer
//     and the same month. The first bill for that customer-month is
//     never flagged; only the later copies are. The customer match
//     folds case, spacing, and zero-width marks, so a spelling
//     variant of the same customer cannot hide the duplicate.
//   - outdated_price: the bill was priced at a package price that no
//     longer matches the price in force for it (caller supplies both
//     figures, e.g. from the Plan 34 price history — this module never
//     opens a price record itself).
//   - suspended_or_exited: the bill belongs to a customer with an open
//     suspension record or an exit record (caller supplies the id lists
//     — this module never opens a suspension or exit record itself).
//     The id match folds case and keeps numeric ids; a boolean or
//     object in the list is never an id.
//
// Clearing: an exception can be cleared only by recording that the
// underlying record was fixed, or by recording why the exception is
// acceptable — both need a non-blank note and a real date, and the
// clearance must name the same customer, bill, and reason as the
// exception it clears. A clearance is a separate record; it never
// touches, rewrites, or deletes any bill, posted or not. A cleared
// exception stays listed as cleared, never silently dropped. Every
// exception id is unique in one report, even when two bills share
// one bill id, so a clearance can never clear the wrong row.
//
// Pure and self-contained: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a plain rupees figure
// converts to cents exactly once on the way in. Amounts read as
// plain decimal only — Urdu digits and grouped thousands read,
// while a boolean, hex, exponent, array, or absurd figure is never
// money. An archived or cancelled bill is out of the report: it is
// not going to be issued.

const INVISIBLE_RE = /[\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFE0E\uFE0F\uFEFF]/g;

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Text that can be shown or matched: a string, or a finite number
// kept as its digits (numeric ids are real ids). A boolean, object,
// or array is never text — it must not become "true" or
// "[object Object]". Bidi and zero-width marks are stripped and
// whitespace, newlines included, collapses to one space.
function cleanText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();
}

const foldKey = (value) => canonicalIdKey(cleanText(value)) || foldDigits(cleanText(value)).toLowerCase();


// Stored backup shapes: a compound placeholder ("N/A - unknown") is
// no value at all, while a pure Urdu name or reason never is. The
// n/a token is folded first so its letters cannot escape as a name.
const PLACEHOLDER_TOKENS = new Set(['na', 'unknown', 'none', 'null', 'nil', 'tbd', 'missing', 'blank', 'empty', 'x', 'xx', 'xxx', 'not', 'recorded', 'available', 'given', 'no', 'name', 'customer', 'id', 'bill']);
function isPlaceholderText(value) {
  const cleaned = foldDigits(String(value ?? '').normalize('NFKC')).toLowerCase().replace(/n\s*\/\s*a/g, ' na ');
  const tokens = cleaned.split(/[^a-z0-9\u0600-\u06FF]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token));
}
function safeGet(value, key) {
  try { return value?.[key]; } catch { return undefined; }
}
// Canonical id matching: "#C-001", "c 001" and "c001" are one id;
// the stored spelling itself is never rewritten.
function canonicalIdKey(value) {
  const compact = foldDigits(String(value ?? '').normalize('NFKC')).toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return compact.replace(/^([a-z\u0600-\u06FF]*)0+(\d.*)$/, '$1$2');
}
function isArchivedWord(value) {
  const cleaned = String(value ?? '').normalize('NFKC').toLowerCase().replace(/[.!\s]+$/g, '').trim();
  return ['archived', 'cancelled', 'canceled', 'منسوخ', 'محفوظ'].includes(cleaned);
}
function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'haan', 'archived', 'cancelled', 'canceled', 'منسوخ'].includes(value.normalize('NFKC').trim().toLowerCase().replace(/[.!]+$/g, ''));
}

function firstText(value, keys) {
  for (const key of keys) {
    const cleaned = cleanText(safeGet(value, key));
    if (cleaned && !isPlaceholderText(cleaned)) return cleaned;
  }
  return '';
}
function isArchivedRecord(value) {
  if (!value || typeof value !== 'object') return false;
  if (isTruthyFlag(safeGet(value, 'archived'))) return true;
  return isArchivedWord(cleanText(safeGet(value, 'status'))) || isArchivedWord(cleanText(safeGet(value, 'state')));
}

function escapeHtml(value) {
  return cleanText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// A spreadsheet must never run a stored cell as a formula, and a
// carriage return must never split one record into two rows.
function csvCell(value) {
  let text = cleanText(value);
  if (/^\s*[=+\-@|%]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Billing month key: YYYY-MM, real month only. Urdu digits fold to ASCII. */
function canonicalMonth(value) {
  const cleaned = foldDigits(cleanText(value));
  const match = /^(\d{4})[-/.](0[1-9]|1[0-2])$/.exec(cleaned);
  return match ? `${match[1]}-${match[2]}` : null;
}

export function validBillExceptionMonth(value) {
  const cleaned = foldDigits(cleanText(value));
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(cleaned);
}

/** Strict calendar date: YYYY-MM-DD that really exists. Urdu digits fold to ASCII. */
function canonicalDate(value) {
  const cleaned = foldDigits(cleanText(value));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return null;
  const [year, month, day] = cleaned.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const built = new Date(Date.UTC(year, month - 1, day));
  return built.getUTCFullYear() === year && built.getUTCMonth() === month - 1 && built.getUTCDate() === day
    ? cleaned
    : null;
}

export function validBillExceptionDate(value) {
  return canonicalDate(value) !== null;
}

// A stored date may carry dot/slash separators or a time part; the
// strict validator above stays ISO-only.
function storedDate(value) {
  const cleaned = foldDigits(cleanText(value));
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/.exec(cleaned);
  if (!match) return null;
  return canonicalDate(`${match[1]}-${match[2]}-${match[3]}`);
}
function firstStoredDate(value, keys) {
  for (const key of keys) {
    const raw = safeGet(value, key);
    if (isPlaceholderText(cleanText(raw))) continue;
    const date = storedDate(raw);
    if (date) return date;
  }
  return null;
}

// Plain decimal only: digits with optional grouped thousands and an
// optional fraction, Urdu digits and the Urdu decimal mark folded.
// A hex, exponent, signed, or absurd figure is not money.
function plainDecimalCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    const cents = Math.round(value * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC').replace(INVISIBLE_RE, '').trim())
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',')
    .replace(/^(?:pkr|rs\.?|روپے)\s*/i, '')
    .replace(/^\+\s*/, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned) && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned) && !/^\d{1,3}( \d{3})+(\.\d+)?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned.replace(/[, ]/g, '')) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

// An integer-cents figure: a safe integer number, or a plain digit
// string (Urdu digits folded, grouped thousands read). A decimal
// cents string is ambiguous and refused, never rounded into money.
function plainIntegerCents(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  if (isPlaceholderText(value)) return null;
  const cleaned = foldDigits(value.normalize('NFKC').replace(INVISIBLE_RE, '').trim()).replace(/\u066C/g, ',').replace(/^(?:pkr|rs\.?|روپے)\s*/i, '').replace(/^\+\s*/, '');
  if (!/^\d+$/.test(cleaned) && !/^\d{1,3}(,\d{3})+$/.test(cleaned)) return null;
  const cents = Number(cleaned.replace(/,/g, ''));
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `amountCents` integer is used as-is, while a plain `amount` (rupees,
 * number or plain-decimal string) converts exactly once (x100).
 * Anything else is null — never zero-filled, because a missing amount
 * is itself the exception this report exists to flag.
 */
export function billExceptionAmountCents(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const cents = plainIntegerCents(safeGet(value, 'amountCents'));
  if (cents !== null) return cents;
  return plainDecimalCents(safeGet(value, 'amount'));
}

function optionalCents(value) {
  if (value === null || value === undefined || value === '' || (typeof value === 'string' && isPlaceholderText(value))) return null;
  if (typeof value === 'object') {
    return Array.isArray(value) ? null : billExceptionAmountCents(value);
  }
  // An integer figure is already cents; a fractional figure or a
  // plain-decimal string is rupees and converts once. A boolean,
  // hex, exponent, or absurd figure is never a price.
  if (typeof value === 'number' && Number.isSafeInteger(value)) {
    return value >= 0 ? value : null;
  }
  return plainDecimalCents(value);
}

export const BILL_EXCEPTION_REASONS = ['zero_amount', 'duplicate_bill', 'outdated_price', 'suspended_or_exited'];

export const BILL_EXCEPTION_REASON_LABELS = {
  zero_amount: 'Zero-amount bill',
  duplicate_bill: 'Duplicate bill',
  outdated_price: 'Outdated package price',
  suspended_or_exited: 'Suspended or exited customer',
};

export const BILL_EXCEPTION_CLEAR_METHODS = ['fixed', 'accepted'];

export const BILL_EXCEPTION_CLEAR_METHOD_LABELS = {
  fixed: 'Underlying record fixed',
  accepted: 'Acceptable as recorded',
};

function formatRs(cents) {
  if (!Number.isSafeInteger(cents)) return 'unrecorded';
  return `PKR ${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * One bill the report can name, or null when it cannot be named: a
 * missing id, customer, or real month is refused outright, never
 * reported half-formed, and an archived or cancelled bill is out of
 * the report. A bill with no usable amount still normalises (with
 * amountCents null) so the report can flag it instead of dropping it
 * silently — that is the zero-amount exception doing its job.
 * Unknown fields are dropped, so a bill input can never grow a
 * payment, price-history, or dispute field.
 */
export function normalizeExceptionBill(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (isArchivedRecord(value)) return null;
  const id = firstText(value, ['id', 'billId']);
  const customerId = firstText(value, ['customerId', 'customer']);
  const month = canonicalMonth(safeGet(value, 'month')) || canonicalMonth(safeGet(value, 'billMonth'));
  if (!id || !customerId || !month) return null;
  const priced = optionalCents(safeGet(value, 'pricedCents'));
  const expected = optionalCents(safeGet(value, 'expectedCents'));
  return {
    id,
    customerId,
    customerName: firstText(value, ['customerName', 'name']),
    month,
    amountCents: billExceptionAmountCents(value),
    pricedCents: priced !== null ? priced : optionalCents(safeGet(value, 'pricedAmount')),
    expectedCents: expected !== null ? expected : optionalCents(safeGet(value, 'expectedAmount')),
  };
}

export function normalizeExceptionBillList(values) {
  if (!Array.isArray(values)) return [];
  const out = [];
  for (const entry of values) {
    const clean = normalizeExceptionBill(entry);
    if (clean) out.push(clean);
  }
  return out;
}

function idSet(values) {
  const set = new Set();
  if (!Array.isArray(values)) return set;
  for (const entry of values) {
    const id = foldKey(entry);
    if (id) set.add(id);
  }
  return set;
}

const REASON_ORDER = {
  zero_amount: 0,
  duplicate_bill: 1,
  outdated_price: 2,
  suspended_or_exited: 3,
};

function compareExceptions(a, b) {
  const nameA = a.customerName || a.customerId;
  const nameB = b.customerName || b.customerId;
  return nameA.localeCompare(nameB)
    || a.month.localeCompare(b.month)
    || a.billId.localeCompare(b.billId)
    || REASON_ORDER[a.reason] - REASON_ORDER[b.reason];
}

/**
 * The report itself: one exception per bill per reason, each naming the
 * customer, the bill, and the reason flagged. The inputs are never
 * mutated and no bill is changed, posted, or removed by this call.
 * Bills that cannot be named (no id, customer, or month) are skipped
 * by normalisation; callers that need the count can compare the input
 * length against normalizeExceptionBillList(input).length.
 */
export function buildBillExceptions(input) {
  const bills = normalizeExceptionBillList(safeGet(input, 'bills'));
  const suspended = idSet(safeGet(input, 'suspendedCustomerIds'));
  const exited = idSet(safeGet(input, 'exitedCustomerIds'));
  const seenCustomerMonth = new Set();
  const seenExceptionIds = new Map();
  const exceptions = [];
  const push = (bill, reason, detail) => {
    // Two bills can share one bill id; the second exception with the
    // same base id carries a suffix so its clearance targets it alone.
    const base = `${bill.customerId}::${bill.id}::${reason}`;
    const count = (seenExceptionIds.get(base) || 0) + 1;
    seenExceptionIds.set(base, count);
    exceptions.push({
      id: count === 1 ? base : `${base}#${count}`,
      customerId: bill.customerId,
      customerName: bill.customerName,
      billId: bill.id,
      month: bill.month,
      reason,
      reasonLabel: BILL_EXCEPTION_REASON_LABELS[reason],
      detail,
    });
  };
  for (const bill of bills) {
    if (bill.amountCents === null) {
      push(bill, 'zero_amount', 'No usable amount recorded for this bill.');
    } else if (bill.amountCents === 0) {
      push(bill, 'zero_amount', 'Bill amount is zero.');
    }
    const key = `${foldKey(bill.customerId)}::${bill.month}`;
    if (seenCustomerMonth.has(key)) {
      push(bill, 'duplicate_bill', `A bill already exists for this customer in ${bill.month}; this is an extra copy.`);
    } else {
      seenCustomerMonth.add(key);
    }
    if (bill.pricedCents !== null && bill.expectedCents !== null && bill.pricedCents !== bill.expectedCents) {
      push(bill, 'outdated_price', `Priced at ${formatRs(bill.pricedCents)} but the price in force is ${formatRs(bill.expectedCents)}.`);
    }
    const customerKey = foldKey(bill.customerId);
    const isSuspended = suspended.has(customerKey);
    const isExited = exited.has(customerKey);
    if (isSuspended || isExited) {
      const parts = [];
      if (isSuspended) parts.push('an open suspension record');
      if (isExited) parts.push('an exit record');
      push(bill, 'suspended_or_exited', `Customer has ${parts.join(' and ')}.`);
    }
  }
  exceptions.sort(compareExceptions);
  return exceptions;
}

// A spelling variant of a catalogue word (" Zero Amount ",
// "FIXED") reads as that word; anything else stays unknown.
function canonicalWord(value, catalogue) {
  const raw = cleanText(value);
  const urdu = { 'ٹھیک کیا': 'fixed', 'قبول': 'accepted', 'صفر رقم': 'zero_amount', 'دوہرا بل': 'duplicate_bill' };
  if (urdu[raw] && catalogue.includes(urdu[raw])) return urdu[raw];
  const cleaned = raw.toLowerCase().replace(/[.!]+$/g, '').replace(/[\s-]+/g, '_');
  return catalogue.includes(cleaned) ? cleaned : '';
}

/**
 * One clearance record, or null when it cannot be one: clearing needs
 * a method (fixed or accepted), a non-blank note saying what was fixed
 * or why it is acceptable, and a real date. Anything less is refused
 * outright — an exception is never cleared on a bare tap.
 * Unknown fields are dropped.
 */
export function normalizeExceptionClearance(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const exceptionId = cleanText(safeGet(value, 'exceptionId'));
  const customerId = firstText(value, ['customerId', 'customer']);
  const billId = firstText(value, ['billId', 'bill']);
  const reason = canonicalWord(safeGet(value, 'reason'), BILL_EXCEPTION_REASONS);
  const method = canonicalWord(safeGet(value, 'method'), BILL_EXCEPTION_CLEAR_METHODS);
  const note = firstText(value, ['note', 'reasonNote']);
  const date = firstStoredDate(value, ['date', 'clearedDate']);
  if (!exceptionId || !customerId || !billId) return null;
  if (!reason || !method) return null;
  if (!note || !date) return null;
  return { exceptionId, customerId, billId, reason, method, note, date };
}

export function normalizeExceptionClearanceList(values) {
  if (!Array.isArray(values)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of values) {
    const clean = normalizeExceptionClearance(entry);
    if (!clean || seen.has(foldKey(clean.exceptionId))) continue;
    seen.add(foldKey(clean.exceptionId));
    out.push(clean);
  }
  return out;
}

export function findExceptionClearance(clearances, exceptionId) {
  const target = foldKey(cleanText(exceptionId));
  if (!target) return null;
  const list = normalizeExceptionClearanceList(clearances);
  return list.find((entry) => foldKey(entry.exceptionId) === target) ?? null;
}

// Exceptions the report views can trust: plain objects naming a
// bill and a known reason, each exception id once. A corrupt row
// is ignored instead of counted as open or cleared.
function validExceptions(exceptions) {
  if (!Array.isArray(exceptions)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of exceptions) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const id = cleanText(safeGet(entry, 'id'));
    const reason = canonicalWord(safeGet(entry, 'reason'), BILL_EXCEPTION_REASONS);
    if (!id || !reason || seen.has(foldKey(id))) continue;
    seen.add(foldKey(id));
    out.push({
      id,
      reason,
      customerId: firstText(entry, ['customerId', 'customer']),
      customerName: firstText(entry, ['customerName', 'name']),
      billId: firstText(entry, ['billId', 'bill']),
      month: canonicalMonth(safeGet(entry, 'month')) || firstText(entry, ['month']),
      reasonLabel: BILL_EXCEPTION_REASON_LABELS[reason],
      detail: cleanText(safeGet(entry, 'detail')),
    });
  }
  return out;
}

/**
 * Clear one open exception. Returns the new clearance list, or null
 * when the clearance is refused: the exception must be in the current
 * report, the clearance must name that exception's customer, bill,
 * and reason, the method must be fixed or accepted, and a note and a
 * real date are required. Clearing the same exception twice is
 * refused. The exception list and every bill are left exactly as
 * they were.
 */
export function applyBillExceptionClearance(exceptions, clearances, clearance) {
  const clean = normalizeExceptionClearance(clearance);
  if (!clean) return null;
  const open = openBillExceptions(exceptions, clearances);
  const target = open.find((entry) => foldKey(entry.id) === foldKey(clean.exceptionId));
  if (!target) return null;
  if (foldKey(target.customerId) !== foldKey(clean.customerId)) return null;
  if (foldKey(target.billId) !== foldKey(clean.billId)) return null;
  if (target.reason !== clean.reason) return null;
  const list = normalizeExceptionClearanceList(clearances);
  if (list.some((entry) => foldKey(entry.exceptionId) === foldKey(clean.exceptionId))) return null;
  return [...list, clean];
}

/** Exceptions not yet cleared, in report order. */
export function openBillExceptions(exceptions, clearances) {
  const cleared = new Set(normalizeExceptionClearanceList(clearances).map((entry) => foldKey(entry.exceptionId)));
  return validExceptions(exceptions).filter((entry) => !cleared.has(foldKey(entry.id)));
}

/** Exceptions already cleared, each paired with its clearance record. */
export function clearedBillExceptions(exceptions, clearances) {
  const list = normalizeExceptionClearanceList(clearances);
  const byId = new Map(list.map((entry) => [foldKey(entry.exceptionId), entry]));
  return validExceptions(exceptions)
    .filter((entry) => byId.has(foldKey(entry.id)))
    .map((entry) => ({ exception: entry, clearance: byId.get(foldKey(entry.id)) }));
}

export function billExceptionSummaryText(exceptions, clearances = []) {
  const list = validExceptions(exceptions);
  const open = openBillExceptions(list, clearances);
  const counts = {};
  for (const entry of open) counts[entry.reason] = (counts[entry.reason] ?? 0) + 1;
  const parts = BILL_EXCEPTION_REASONS
    .filter((reason) => counts[reason])
    .map((reason) => `${counts[reason]} ${BILL_EXCEPTION_REASON_LABELS[reason].toLowerCase()}`);
  const clearedCount = list.length - open.length;
  const clearedPart = clearedCount ? `, ${clearedCount} cleared` : '';
  if (!list.length) return 'No bill exceptions.';
  if (!open.length) return `All ${list.length} exception${list.length === 1 ? '' : 's'} cleared — nothing open.`;
  return `${open.length} open exception${open.length === 1 ? '' : 's'} (${parts.join(', ')})${clearedPart}.`;
}

export function billExceptionHtml(exception, clearance = null) {
  if (!exception || typeof exception !== 'object' || Array.isArray(exception)) return '';
  const reason = canonicalWord(safeGet(exception, 'reason'), BILL_EXCEPTION_REASONS);
  const label = reason ? BILL_EXCEPTION_REASON_LABELS[reason] : cleanText(safeGet(exception, 'reasonLabel')) || cleanText(safeGet(exception, 'reason'));
  const cleanClearance = clearance ? normalizeExceptionClearance(clearance) : null;
  const clearedLine = cleanClearance
    ? `<br><span>Cleared (${escapeHtml(BILL_EXCEPTION_CLEAR_METHOD_LABELS[cleanClearance.method])}, ${escapeHtml(cleanClearance.date)}): ${escapeHtml(cleanClearance.note)}</span>`
    : '';
  return `<p><strong>${escapeHtml(firstText(exception, ['customerName', 'name', 'customerId', 'customer']))}</strong> · ${escapeHtml(cleanText(safeGet(exception, 'month')))} · <strong>${escapeHtml(label)}</strong><br><span>${escapeHtml(cleanText(safeGet(exception, 'detail')))}</span>${clearedLine}</p>`;
}

export function billExceptionCsv(exceptions, clearances = []) {
  const list = normalizeExceptionClearanceList(clearances);
  const byId = new Map(list.map((entry) => [foldKey(entry.exceptionId), entry]));
  const rows = [['Customer', 'Bill', 'Month', 'Reason', 'Detail', 'Status', 'Clearance method', 'Clearance note', 'Clearance date']];
  for (const entry of validExceptions(exceptions)) {
    const clearance = byId.get(foldKey(entry.id)) ?? null;
    rows.push([
      entry.customerName || entry.customerId,
      entry.billId,
      entry.month,
      entry.reasonLabel,
      entry.detail || '',
      clearance ? 'cleared' : 'open',
      clearance ? BILL_EXCEPTION_CLEAR_METHOD_LABELS[clearance.method] : '',
      clearance ? clearance.note : '',
      clearance ? clearance.date : '',
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function billExceptionFilename() {
  return 'bill-exceptions.csv';
}
