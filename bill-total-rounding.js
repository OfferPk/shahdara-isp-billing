// Plan 106: bill amount rounding and paisa remainder rule — the visible
// rule for the last few paisa on a bill total, so dues never drift by a
// few rupees with no record of why.
//
// One rule, applied at bill issue only: a bill total is rounded to the
// nearest whole rupee, and the difference is carried as a named remainder
// line on that bill's record. Every record shows its unrounded total, its
// rounding adjustment, and its final total, and the three always reconcile
// in integer cents.
//
// This is NOT the earlier credit-note rounding helper: that helper rounds
// computed credits to clean note figures behind a toggle. This module
// rounds bill totals to whole rupees, always, at issue, and keeps the
// remainder visible per customer instead of absorbing it. Neither module
// reads or rewrites the other.
//
// A remainder is never written off silently: a record can only move from
// open to written-off with an operator-recorded reason and date, and a
// written-off remainder stays listed and stays in the reconciliation
// totals. An issued record's figures are never edited in place — a
// correction goes through the correction workflow, never through a silent
// recalculation of a past bill.
//
// Pure and import-free: no storage, no DOM, no network, no other module.
// Money is integer cents throughout; a plain rupees figure converts to
// cents exactly once on the way in. This module changes no catalogue
// price and no collected figure — it only records how a total was rounded.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonthFor(year, month) {
  if (!Number.isInteger(year) || year < 1 || year > 9999
    || !Number.isInteger(month) || month < 1 || month > 12) return null;
  if (month === 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)) return 29;
  return DAYS_IN_MONTH[month - 1];
}

// One canonical fold for month/date/id/status identity: fullwidth
// and Urdu/Arabic digits read as ASCII, tatweel/bidi respellings are
// the same record, never a duplicate remainder.
function foldDigits(value) {
  if (typeof value !== 'string') return null;
  return value.normalize('NFKC').replace(/[\u0640\u200B-\u200F\uFEFF\u00AD\u2060\u202A-\u202E\u2066-\u2069]/g, '').trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}
function safeBtGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
const BT_MAX_PLAUSIBLE_CENTS = 100000000 * 100;
const BT_PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'unknown', 'none', 'nil', '.', '..']);
function isBtPlaceholder(value) {
  const key = foldDigits(String(value ?? ''))?.trim().toLowerCase().replace(/\s+/g, ' ') ?? '';
  if (BT_PLACEHOLDERS.has(key)) return true;
  const compact = key.replace(/[\s-]/g, '');
  return compact.length >= 4 && /^0+$/.test(compact);
}

function canonicalRoundingMonth(value) {
  const clean = foldDigits(value);
  if (clean === null) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  // A placeholder/absurd year is not a bill month.
  if (year < 1990 || year > 2100 || month < 1 || month > 12) return null;
  return clean;
}

function canonicalRoundingDate(value) {
  let clean = foldDigits(value);
  if (clean === null) return null;
  const dateTime = /^(\d{4}-\d{2}-\d{2})[T ]/.exec(clean);
  if (dateTime) clean = dateTime[1];
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1990 || year > 2100) return null;
  const dim = daysInMonthFor(year, month);
  if (dim === null || day < 1 || day > dim) return null;
  const built = new Date(Date.UTC(year, month - 1, day));
  const ok = built.getUTCFullYear() === year && built.getUTCMonth() === month - 1 && built.getUTCDate() === day;
  return ok ? clean : null;
}

export function validRoundingMonth(value) {
  return canonicalRoundingMonth(value) !== null;
}

export function validRoundingDate(value) {
  return canonicalRoundingDate(value) !== null;
}

export function formatRoundingRs(cents) {
  if (!Number.isSafeInteger(cents) || Math.abs(cents) > BT_MAX_PLAUSIBLE_CENTS) return 'unrecorded';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

// A plain rupees figure converts to cents exactly once; an explicit
// integer-cents figure is used as-is. The two paths never mix.
export function roundingCents(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  let unroundedCents;
  let unrounded;
  try { unroundedCents = raw.unroundedCents; unrounded = raw.unrounded; } catch { return null; }
  if (unroundedCents !== undefined) {
    // A present-but-corrupt cents figure is refused, never silently
    // replaced by the rupees figure beside it.
    if (Number.isSafeInteger(unroundedCents) && unroundedCents >= 0
      && unroundedCents <= BT_MAX_PLAUSIBLE_CENTS) {
      return unroundedCents + 0;
    }
    return null;
  }
  if (typeof unrounded === 'number' && Number.isFinite(unrounded) && unrounded >= 0) {
    const centsFloat = unrounded * 100;
    const cents = Math.round(centsFloat);
    if (!Number.isSafeInteger(cents)) return null;
    // Exact paisa only: a sub-cent figure is refused, not rounded away.
    const tolerance = Math.max(1e-6, Math.abs(centsFloat) * Number.EPSILON * 4);
    if (Math.abs(centsFloat - cents) > tolerance) return null;
    return cents <= BT_MAX_PLAUSIBLE_CENTS ? cents : null;
  }
  return null;
}

// A stored adjustment/final is a plain integer: Urdu/grouped digits are
// read, bool/hex/exponent coercions are not.
function parsePlainInteger(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value + 0 : null;
  if (typeof value !== 'string') return null;
  let clean = foldDigits(value).replace(/\u2212/g, '-').replace(/\u066C/g, ',');
  if (clean.includes(',')) {
    if (!/^-?\d{1,3}(,\d{3})+$/.test(clean)) return null;
    clean = clean.replace(/,/g, '');
  }
  if (!/^-?\d+$/.test(clean)) return null;
  const parsed = Number(clean);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

// The single rule: nearest whole rupee (nearest 100 cents). An exact
// half-rupee (50 cents) rounds up, in the customer's favour on a bill
// they still owe — stated here so the rule is checkable, not a habit.
export function roundBillTotalCents(unroundedCents) {
  if (!Number.isSafeInteger(unroundedCents) || unroundedCents < 0
    || unroundedCents > BT_MAX_PLAUSIBLE_CENTS) return null;
  const cents = unroundedCents + 0;
  const finalCents = Math.round(cents / 100) * 100;
  if (!Number.isSafeInteger(finalCents)) return null;
  return { unroundedCents: cents, adjustmentCents: finalCents - cents, finalCents };
}

export function roundingRecordCheck(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { matches: false, expected: null };
  const expected = roundBillTotalCents(record.unroundedCents);
  if (!expected) return { matches: false, expected: null };
  return {
    matches: expected.adjustmentCents === parsePlainInteger(record.adjustmentCents)
      && expected.finalCents === parsePlainInteger(record.finalCents),
    expected,
  };
}

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  const cleaned = value.normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return isBtPlaceholder(cleaned) ? '' : cleaned;
}

function cleanId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : '';
  }
  return cleanText(value);
}

function idKey(value) {
  return (foldDigits(cleanId(value)) ?? '').toLowerCase().replace(/\s+/g, '');
}

function normalizeRoundingRecordInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  // A dead record never resurrects as an open remainder.
  if (safeBtGet(raw, 'deleted') === true || safeBtGet(raw, 'voided') === true) return null;
  let id;
  try { id = cleanId(raw.id); } catch { return null; }
  const customerId = cleanId(raw.customerId);
  if (!id || !customerId) return null;
  const billMonth = canonicalRoundingMonth(raw.billMonth);
  const issueDate = canonicalRoundingDate(raw.issueDate);
  if (billMonth === null || issueDate === null) return null;
  const archived = safeBtGet(raw, 'archived');
  if (archived === true || archived === 1
    || (typeof archived === 'string' && ['true', 'yes'].includes((foldDigits(archived) ?? '').trim().toLowerCase()))) return null;
  const unroundedCents = roundingCents(raw);
  if (unroundedCents === null) return null;
  const expected = roundBillTotalCents(unroundedCents);
  if (!expected) return null;
  // The trio must already reconcile: a stored record whose adjustment or
  // final does not match its unrounded total is refused, never repaired.
  if (raw.adjustmentCents !== undefined && parsePlainInteger(raw.adjustmentCents) !== expected.adjustmentCents) return null;
  if (raw.finalCents !== undefined && parsePlainInteger(raw.finalCents) !== expected.finalCents) return null;
  let status = 'open';
  if (raw.status !== undefined && raw.status !== null && raw.status !== '') {
    if (typeof raw.status !== 'string') return null;
    const folded = (foldDigits(raw.status) ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
    if (folded === 'open') status = 'open';
    else if (folded === 'written-off' || folded === 'writtenoff' || folded === 'write-off') status = 'written-off';
    // Archived/cancelled/unknown never resurrects as an open remainder.
    else return null;
  }
  const reason = cleanText(raw.writtenOffReason);
  const writtenOffDate = canonicalRoundingDate(raw.writtenOffDate) || '';
  if (status === 'written-off') {
    if (!reason || !writtenOffDate || writtenOffDate < issueDate) return null;
  }
  return {
    id,
    customerId,
    customerName: cleanText(raw.customerName),
    billMonth,
    issueDate,
    unroundedCents,
    adjustmentCents: expected.adjustmentCents,
    finalCents: expected.finalCents,
    status,
    writtenOffReason: status === 'written-off' ? reason : '',
    writtenOffDate: status === 'written-off' ? writtenOffDate : '',
    note: cleanText(raw.note),
  };
}

export function normalizeRoundingRecord(raw) {
  // One damaged row (throwing getter) is refused alone; the rest of
  // the remainder list still builds.
  try { return normalizeRoundingRecordInner(raw); } catch { return null; }
}

export function normalizeRoundingRecordList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const record = normalizeRoundingRecord(item);
    if (record && !seen.has(idKey(record.id))) {
      seen.add(idKey(record.id));
      out.push(record);
    }
  }
  return out;
}

export function findRoundingRecord(list, id) {
  const key = idKey(id);
  if (!key) return null;
  const records = normalizeRoundingRecordList(list);
  return records.find((item) => idKey(item.id) === key) || null;
}

// Recording is append-only in effect: a new id is added, an identical
// re-save leaves the list unchanged, and an existing id with different
// figures is refused outright — an issued record is never edited in place.
export function upsertRoundingRecord(list, raw) {
  const record = normalizeRoundingRecord(raw);
  if (!record) return null;
  const records = normalizeRoundingRecordList(list);
  const existing = records.find((item) => idKey(item.id) === idKey(record.id));
  if (existing) {
    if (JSON.stringify(existing) === JSON.stringify(record)) return records;
    return null;
  }
  return [...records, record];
}

// The only way a remainder leaves the open list: with a recorded reason
// and date. The record stays listed and stays in the reconciliation.
export function writeOffRoundingRecord(list, id, reason, date) {
  const key = idKey(id);
  if (!key) return null;
  const records = normalizeRoundingRecordList(list);
  const target = records.find((item) => idKey(item.id) === key);
  if (!target || target.status !== 'open') return null;
  const writtenOffDate = canonicalRoundingDate(date);
  if (!cleanText(reason) || writtenOffDate === null || writtenOffDate < target.issueDate) return null;
  return records.map((item) => (idKey(item.id) === key
    ? { ...item, status: 'written-off', writtenOffReason: cleanText(reason), writtenOffDate }
    : item));
}

export function roundingRecordsForCustomer(list, customerId) {
  const key = idKey(customerId);
  if (!key) return [];
  return normalizeRoundingRecordList(list).filter((item) => idKey(item.customerId) === key);
}

export function roundingRemainderTotals(list, customerId) {
  const records = roundingRecordsForCustomer(list, customerId);
  const open = records.filter((item) => item.status === 'open');
  const writtenOff = records.filter((item) => item.status === 'written-off');
  return {
    count: records.length,
    openCount: open.length,
    writtenOffCount: writtenOff.length,
    unroundedCents: records.reduce((sum, item) => sum + item.unroundedCents, 0),
    adjustmentCents: records.reduce((sum, item) => sum + item.adjustmentCents, 0),
    finalCents: records.reduce((sum, item) => sum + item.finalCents, 0),
    openRemainderCents: open.reduce((sum, item) => sum + item.adjustmentCents, 0),
  };
}

// The reconciliation fixture: the sum of all bills plus the sum of all
// remainders must equal the sum of all final totals, on the same list.
export function reconcileRounding(list) {
  const records = normalizeRoundingRecordList(list);
  const unroundedCents = records.reduce((sum, item) => sum + item.unroundedCents, 0);
  const adjustmentCents = records.reduce((sum, item) => sum + item.adjustmentCents, 0);
  const finalCents = records.reduce((sum, item) => sum + item.finalCents, 0);
  const everyRecordReconciles = records.every((item) => roundingRecordCheck(item).matches);
  return {
    recordCount: records.length,
    unroundedCents,
    adjustmentCents,
    finalCents,
    reconciles: everyRecordReconciles && unroundedCents + adjustmentCents === finalCents,
  };
}

export function roundingRecordLineText(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return '';
  const sign = Number.isSafeInteger(record.adjustmentCents) && record.adjustmentCents >= 0 ? '+' : '';
  return `Unrounded ${formatRoundingRs(record.unroundedCents)} · rounding ${sign}${formatRoundingRs(record.adjustmentCents)} · final ${formatRoundingRs(record.finalCents)}`;
}

export function roundingSummaryText(list) {
  const records = normalizeRoundingRecordList(list);
  const check = reconcileRounding(records);
  const open = records.filter((item) => item.status === 'open').length;
  return `${records.length} rounding record${records.length === 1 ? '' : 's'} · ${open} open remainder${open === 1 ? '' : 's'} · unrounded ${formatRoundingRs(check.unroundedCents)} + adjustments ${formatRoundingRs(check.adjustmentCents)} = final ${formatRoundingRs(check.finalCents)}${check.reconciles ? '' : ' · ⚠ does not reconcile — correct through the correction workflow.'}`;
}

function escapeRounding(value) {
  return cleanText(typeof value === 'string' || typeof value === 'number' ? value : '')
    .replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function roundingRecordHtml(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return '';
  const check = roundingRecordCheck(record);
  return `<div><strong>${escapeRounding(record.customerName || record.customerId)}</strong> · bill month ${escapeRounding(record.billMonth)} · issued ${escapeRounding(record.issueDate)}<br>${escapeRounding(roundingRecordLineText(record))}<br>Remainder: ${escapeRounding(formatRoundingRs(record.adjustmentCents))} · ${record.status === 'written-off' ? `written off ${escapeRounding(record.writtenOffDate)} — ${escapeRounding(record.writtenOffReason)}` : 'open, carried as a remainder line'}${record.note ? `<br>Note: ${escapeRounding(record.note)}` : ''}${check.matches ? '' : '<br>⚠ Stored figures do not reconcile — correct through the correction workflow, never by editing this record.'}</div>`;
}

export function roundingRecordCsv(list) {
  const records = normalizeRoundingRecordList(list);
  const cell = (value) => {
    let text = String(value ?? '').replace(/[\r\n]/g, ' ');
    const probe = text.normalize('NFKC').replace(/^[\s\t]+/, '');
    if (/^[=+@]/.test(probe) || /^-[^0-9]/.test(probe) || /^-\d+[-+*/]/.test(probe)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines = ['id,customerId,customerName,billMonth,issueDate,unroundedCents,adjustmentCents,finalCents,status,writtenOffReason,writtenOffDate,note'];
  for (const record of records) {
    lines.push([record.id, record.customerId, record.customerName, record.billMonth, record.issueDate, record.unroundedCents, record.adjustmentCents, record.finalCents, record.status, record.writtenOffReason, record.writtenOffDate, record.note].map(cell).join(','));
  }
  return lines.join('\n');
}

export function roundingRecordFilename() {
  return 'bill-rounding-records.csv';
}
