// Plan 223 (Plan 203-350) — Bank reconciliation exception note.
//
// When bank and ledger disagree, the difference used to be chased
// informally. Method reconciliation (Plan 118) covers one method in
// one period, deposit slips (Plan 120) cover slips, and the matching
// queue (Plan 124) covers unmatched bank credits — each covers only
// its own corner. This module is the missing piece, and nothing more:
// one dated, explainable exception note per unexplained bank
// difference.
//
// What this module is NOT:
//   - It explains differences only. It never edits any payment, bank
//     record, deposit slip, or bank credit. A linked slip or credit
//     here is text only: the Plan 120 slip record and the Plan 124
//     credit record are never opened, read, or rewritten, and no
//     bill, payment, or deposit record changes because a note was
//     recorded. Recording a note never moves money.
//   - It is not a reconciliation engine. It does not compute the
//     bank difference itself; the caller supplies the period's bank
//     difference, and this module only checks that the open plus
//     explained exceptions sum to it on the same fixture.
//   - It invents nothing: an exception with no usable date, amount,
//     or method is refused, and a bad figure returns null, never a
//     zero-filled balance.
//
// One record per unexplained bank difference:
//   id, date (strict YYYY-MM-DD), amountCents (signed: positive
//   means the bank figure is higher than the ledger figure, negative
//   means the ledger figure is higher), method, linkedSlip (text,
//   optional), linkedCredit (text, optional), status ('open' or
//   'explained'), explanation (once found), explainedDate (once
//   found). Open exceptions list oldest first, so the oldest gap is
//   chased first; an explained exception keeps its explanation and
//   its date, and is never re-explained.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a plain rupees figure
// converts to cents exactly once on the way in. Dates are strict
// civil dates checked against a days-in-month table, so no clock
// and no timezone can move a date.

function cleanText(value) {
  if (typeof value === 'string') return value.normalize('NFKC').trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

// Urdu (۰-۹) and Arabic (٠-٩) digits read as typed on a phone.
function asciiDigits(value) {
  return value.replace(/[۰-۹٠-٩]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = String(value ?? '');
  // A stored method or explanation must never run as a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatMoney(cents) {
  const sign = cents < 0 ? '-' : '';
  const rupees = Math.abs(cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}PKR ${rupees}`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict calendar date as YYYY-MM-DD text, or null. */
function normalizedDate(value) {
  if (typeof value !== 'string') return null;
  const text = asciiDigits(value.trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day <= limit ? text : null;
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validBankReconExceptionDate(value) {
  return normalizedDate(value) !== null;
}

/** Civil date to a day count (Howard Hinnant's algorithm, pure arithmetic). */
function daysFromCivil(value) {
  const [year, month, day] = value.split('-').map(Number);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = month > 2 ? month - 3 : month + 9;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe;
}

/** Amount to cents: an amountCents field passes through as-is, a plain amount converts rupees exactly once. */
// Strict decimal rupees text (Urdu/Arabic digits and grouped
// thousands read as typed) to exact integer cents. Hex,
// exponent, boolean, array, object, and bad grouping never
// become money, and paisa converts from the decimal text
// itself so 1.005 is 101 cents, never a float guess.
function decimalCents(value) {
  let s;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    s = String(value);
  } else if (typeof value === 'string') {
    s = asciiDigits(value.trim());
  } else {
    return null;
  }
  const m = /^(-?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) return null;
  const whole = BigInt(m[2].replace(/,/g, ''));
  const frac = m[3] ?? '';
  let cents = whole * 100n + BigInt((frac + '00').slice(0, 2));
  if (frac.length > 2 && frac[2] >= '5') cents += 1n;
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(m[1] === '-' ? -cents : cents);
}

// A *Cents figure is a whole number of cents, as a number or
// strict integer text; a fractional or unsafe figure is
// damaged, never truncated into money.
function integerCents(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const s = asciiDigits(value.trim());
  if (!/^-?(\d{1,3}(?:,\d{3})+|\d+)$/.test(s)) return null;
  const cents = BigInt(s.replace(/,/g, ''));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER) || cents < -BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}

function toCents(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.amountCents !== undefined && raw.amountCents !== null && raw.amountCents !== '') {
    return integerCents(raw.amountCents);
  }
  if (raw.amount !== undefined && raw.amount !== null && raw.amount !== '') {
    return decimalCents(raw.amount);
  }
  return null;
}

/** A period difference supplied as integer cents, or null when unusable. */
function toPeriodCents(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object' && !Array.isArray(value) && 'amountCents' in value) {
    return integerCents(value.amountCents);
  }
  return integerCents(value);
}

/** Normalize one exception, or null when it cannot be used. */
export function normalizeBankReconException(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanText(raw.id);
  const date = normalizedDate(raw.date);
  const method = cleanText(raw.method);
  if (!id || !date || !method) return null;
  const amountCents = toCents(raw);
  if (amountCents === null || amountCents === 0) return null;
  const status = raw.status === undefined || raw.status === null || raw.status === ''
    ? 'open'
    : cleanText(raw.status).toLowerCase();
  if (status !== 'open' && status !== 'explained') return null;
  const explanation = cleanText(raw.explanation);
  const explainedDate = normalizedDate(raw.explainedDate) ?? '';
  // An explained exception without an explanation, a real date,
  // or a date on/after the exception itself is not explained at
  // all: it stays open, unexplained.
  if (status === 'explained' && (!explanation || !explainedDate || explainedDate < date)) {
    return {
      id,
      date,
      amountCents,
      method,
      linkedSlip: cleanText(raw.linkedSlip),
      linkedCredit: cleanText(raw.linkedCredit),
      status: 'open',
      explanation: '',
      explainedDate: '',
    };
  }
  return {
    id,
    date,
    amountCents,
    method,
    linkedSlip: cleanText(raw.linkedSlip),
    linkedCredit: cleanText(raw.linkedCredit),
    status,
    explanation: status === 'explained' ? explanation : '',
    explainedDate: status === 'explained' ? explainedDate : '',
  };
}

/** Normalize a list: drop unusable rows, drop later duplicates by id. */
export function normalizeBankReconExceptionList(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawList) {
    const row = normalizeBankReconException(raw);
    if (!row || seen.has(row.id.toLowerCase())) continue;
    seen.add(row.id.toLowerCase());
    out.push(row);
  }
  return out;
}

/** Record one exception. Returns null when the record is unusable or the id is taken. */
export function recordBankReconException(list, raw) {
  const base = normalizeBankReconExceptionList(list);
  const row = normalizeBankReconException(raw);
  if (!row) return null;
  if (base.some((item) => item.id.toLowerCase() === row.id.toLowerCase())) return null;
  return [...base, row];
}

/** Remove one exception by id. Always returns a new list. */
export function removeBankReconException(list, id) {
  const base = normalizeBankReconExceptionList(list);
  const wanted = cleanText(id).toLowerCase();
  return base.filter((item) => item.id.toLowerCase() !== wanted);
}

/** Find one exception by id, or null. */
export function findBankReconException(list, id) {
  const wanted = cleanText(id).toLowerCase();
  if (!wanted) return null;
  return normalizeBankReconExceptionList(list)
    .find((item) => item.id.toLowerCase() === wanted) ?? null;
}

/** All exceptions sorted by date, then id. */
export function exceptionsSorted(list) {
  return normalizeBankReconExceptionList(list).sort((a, b) =>
    a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : (a.date < b.date ? -1 : 1));
}

/** Open exceptions only, oldest first — the age-ordered chase list. */
export function exceptionsOpen(list) {
  return exceptionsSorted(list).filter((item) => item.status === 'open');
}

/** Explained exceptions only, oldest first. */
export function exceptionsExplained(list) {
  return exceptionsSorted(list).filter((item) => item.status === 'explained');
}

/** Age of one exception in whole days against a caller-supplied as-of date, or null. */
export function exceptionAgeDays(exception, asOfDate) {
  const row = normalizeBankReconException(exception);
  const asOf = normalizedDate(asOfDate);
  if (!row || !asOf) return null;
  return daysFromCivil(asOf) - daysFromCivil(row.date);
}

/** Exceptions in a period, inclusive at both ends; a bad range yields nothing. */
export function exceptionsForPeriod(list, period) {
  if (!period || typeof period !== 'object' || Array.isArray(period)) return [];
  const fromRaw = period.from;
  const toRaw = period.to;
  const from = fromRaw === undefined || fromRaw === null || fromRaw === '' ? '' : normalizedDate(fromRaw);
  const to = toRaw === undefined || toRaw === null || toRaw === '' ? '' : normalizedDate(toRaw);
  if (from === null || to === null) return [];
  if (from && to && from > to) return [];
  return exceptionsSorted(list).filter((item) =>
    (!from || item.date >= from) && (!to || item.date <= to));
}

/** Exceptions for one method, case-insensitive. */
export function exceptionsForMethod(list, method) {
  const wanted = cleanText(method).toLowerCase();
  if (!wanted) return [];
  return exceptionsSorted(list).filter((item) => item.method.toLowerCase() === wanted);
}

function sumCents(rows) {
  return rows.reduce((total, item) => total + item.amountCents, 0);
}

/** Sum of open exceptions. */
export function sumOpenExceptions(list) {
  return sumCents(exceptionsOpen(list));
}

/** Sum of explained exceptions. */
export function sumExplainedExceptions(list) {
  return sumCents(exceptionsExplained(list));
}

/**
 * Reconcile the exception list against the period's bank difference
 * supplied by the caller. The list reconciles exactly when open plus
 * explained equals that difference. A bad figure returns null, never
 * a zero-filled answer.
 */
export function reconcileToPeriodDifference(list, periodDifferenceCents) {
  const diff = toPeriodCents(periodDifferenceCents);
  if (diff === null) return null;
  const openCents = sumOpenExceptions(list);
  const explainedCents = sumExplainedExceptions(list);
  const totalCents = openCents + explainedCents;
  return {
    openCents,
    explainedCents,
    totalCents,
    periodDifferenceCents: diff,
    matches: totalCents === diff,
    remainingCents: diff - totalCents,
  };
}

/**
 * Explain one open exception. The explanation and its date are kept
 * exactly; an explained exception is never re-explained, and a bad
 * explanation or date leaves the list unchanged.
 */
export function explainBankReconException(list, id, explanation, explainedDate) {
  const base = normalizeBankReconExceptionList(list);
  const text = cleanText(explanation);
  const date = normalizedDate(explainedDate);
  if (!text || !date) return base;
  const wanted = cleanText(id).toLowerCase();
  let changed = false;
  const next = base.map((item) => {
    if (item.id.toLowerCase() !== wanted || item.status !== 'open' || date < item.date) return item;
    changed = true;
    return { ...item, status: 'explained', explanation: text, explainedDate: date };
  });
  return changed ? next : base;
}

/** One exception as a plain line of text. */
export function bankReconExceptionText(item) {
  const row = normalizeBankReconException(item);
  if (!row) return '';
  const link = [row.linkedSlip ? `slip ${row.linkedSlip}` : '', row.linkedCredit ? `credit ${row.linkedCredit}` : '']
    .filter(Boolean).join(', ');
  const base = `${row.date} — ${row.method} — ${formatMoney(row.amountCents)}${link ? ` (${link})` : ''} — ${row.status}`;
  return row.status === 'explained'
    ? `${base} — explained ${row.explainedDate}: ${row.explanation}`
    : `${base} — no explanation yet.`;
}

/** One exception as an escaped HTML row. */
export function bankReconExceptionHtml(item) {
  const row = normalizeBankReconException(item);
  if (!row) return '';
  return `<p>${escapeHtml(bankReconExceptionText(row))}</p>`;
}

/** A whole list as escaped HTML. */
export function bankReconExceptionAllHtml(list) {
  const rows = exceptionsSorted(list);
  if (!rows.length) return '<p>No bank reconciliation exceptions recorded.</p>';
  return rows.map((row) => bankReconExceptionHtml(row)).join('');
}

/** Summary line: counts and sums, open and explained. */
export function bankReconExceptionSummaryText(list) {
  const rows = normalizeBankReconExceptionList(list);
  const open = rows.filter((item) => item.status === 'open');
  const explained = rows.filter((item) => item.status === 'explained');
  return `${rows.length} bank reconciliation exception(s): ${open.length} open (${formatMoney(sumCents(open))}), ${explained.length} explained (${formatMoney(sumCents(explained))}).`;
}

/** CSV export of a list, sorted by date. */
export function bankReconExceptionCsv(list) {
  const header = 'id,date,amount_cents,method,linked_slip,linked_credit,status,explanation,explained_date';
  const rows = exceptionsSorted(list).map((row) => [
    row.id, row.date, row.amountCents, row.method, row.linkedSlip,
    row.linkedCredit, row.status, row.explanation, row.explainedDate,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function bankReconExceptionFilename() {
  return 'bank-reconciliation-exceptions.csv';
}
