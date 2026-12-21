// Plan 222 (Plan 203-350) — Refund approval note (pre-refund sign-off).
//
// The refund record (Plan 116) shows a refund after it happens, but
// a refund above the operator tier had no separate pre-approval
// showing it was signed off before the money went back. This module
// is that missing piece, and nothing more.
//
// What this module is NOT:
//   - It posts no refund and it does not replace the refund record
//     itself. A refund reference here is text only: the Plan 116
//     refund record is never opened, read, or rewritten, and no
//     refund, payment, or bill changes because an approval was
//     recorded. Recording an approval never moves money.
//   - It grants no discount and no waiver. Plan 110 covers approval
//     limits; no Plan 110 tier, discount, or waiver record is read
//     or rewritten here. The operator-tier limit used to flag a
//     refund without prior approval is supplied by the caller at
//     review time, so this module invents no threshold of its own.
//   - It is not a permission system. Recording an approval never
//     grants anyone the right to do anything; it only writes down
//     who approved a refund, for how much, and on which date.
//
// One record per refund approval:
//   id, refundRef, approver, date, amountCents (the refund amount
//   being approved). A refund above the operator tier without a
//   prior approval is flagged: refundApprovalStatus() is
//   'missing-approval' when the refund amount is strictly greater
//   than the operator-tier limit supplied at review time and no
//   approval for that refund reference is dated on or before the
//   refund date. A refund at or below the tier needs no approval
//   ('not-required'); a refund with no usable amount, or with no
//   usable tier limit supplied, is 'unknown' — the flag must come
//   from recorded figures, never from a guess. Approvals are
//   reviewable by period (approvalsForPeriod, inclusive at both
//   ends).
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a plain rupees figure
// converts to cents exactly once on the way in. Dates are strict
// civil dates checked against a days-in-month table, so no clock
// and no timezone can move a date.


const PLACEHOLDERS = new Set(['', 'n/a', 'na', 'not set', 'not-set', '-', '--', 'null', 'undefined', 'none', 'unknown']);
function foldDigits(text) {
  return text.replace(/[۰-۹٠-٩]/g, (ch) => String(ch.charCodeAt(0) % 16));
}
function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return foldDigits(value.normalize('NFKC').replace(/\u0640/g, ''))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function idText(value) {
  const text = cleanText(value);
  return isPlaceholder(text) ? '' : text;
}
function plainToCents(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const cents = Math.round(value * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  if (typeof value === 'string') {
    const text = moneyText(value)
      .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\/-$/, '')
      .replace(/,/g, '').replace(/(\d)\s+(?=\d)/g, '$1');
    if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return null;
    const cents = Math.round(Number(text) * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  return null;
}
function centsValue(value) {
  if (Number.isSafeInteger(value)) return value;
  if (typeof value === 'string') {
    const text = moneyText(value).replace(/,/g, '').replace(/(\d)\s+(?=\d)/g, '$1');
    if (/^[+-]?\d+$/.test(text)) {
      const cents = Number(text);
      return Number.isSafeInteger(cents) ? cents : null;
    }
  }
  return null;
}

function moneyText(value) {
  return foldDigits(value.normalize('NFKC').trim()).replace(/\u0640/g, '');
}

// Stored-form rescue (re-audit): fullwidth ASCII and tatweel fold
// away, a compound placeholder ("N/A - name") is no value at all
// while a pure Urdu name is real, fallback field spellings are
// read when the primary field is missing or a placeholder, and
// one throwing getter must never hide the rest of the row/list.
const PLACEHOLDER_RE = /^(?:n\s*\/\s*a|na|none|null|nil|unknown|tbd|undefined|not[\s-]+set|نامعلوم)(?:$|[\s\-\/:.,|()])/i;
function isPlaceholder(text) {
  if (!text) return true;
  const stripped = text.replace(/^[([{]+/, '').replace(/[)\]}.]+$/, '');
  if (/^[-?._]+$/.test(stripped)) return true;
  return PLACEHOLDER_RE.test(stripped);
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
// Canonical identity: "#REF-1", "ref1", and "REF-01" are one
// record; the stored spelling itself is never rewritten.
function canonicalKey(value) {
  const cleaned = foldDigits(cleanText(value)).toLowerCase().replace(/^#+/, '')
    .replace(/[^a-z0-9\u0600-\u06ff]/g, '');
  return cleaned.replace(/\d+/g, (run) => String(Number(run)));
}
function isGoneRecord(record) {
  const words = ['true', 'yes', '1', 'void', 'voided', 'reversed', 'cancelled',
    'canceled', 'archived', 'deleted', 'haan', 'ji haan', 'ہاں', 'جی ہاں', 'منسوخ'];
  for (const key of ['voided', 'archived', 'deleted']) {
    const flag = safeGet(record, key);
    if (flag === true || flag === 1) return true;
    if (typeof flag === 'string'
      && words.includes(cleanText(flag).toLowerCase().replace(/[.]+$/, ''))) return true;
  }
  const status = cleanText(safeGet(record, 'status')).toLowerCase().replace(/[.]+$/, '');
  return words.includes(status);
}


function tierLimit(value) {
  if (value === null || value === undefined) return null;
  const cents = centsValue(value);
  return cents !== null && cents >= 0 ? cents : -1;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  let text = String(value ?? '').replace(/\r/g, ' ');
  if (/^[=+\-@]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatMoney(cents) {
  const sign = cents < 0 ? '-' : '';
  const rupees = Math.abs(cents) / 100;
  const shown = Number.isInteger(rupees)
    ? rupees.toLocaleString('en-US')
    : rupees.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}PKR ${shown}`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validRefundApprovalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day <= limit;
}

function moneyFrom(record, centsKeys, plainKeys) {
  for (const key of centsKeys) {
    const raw = safeGet(record, key);
    if (raw === null || raw === undefined || raw === '') continue;
    if (typeof raw === 'string' && isPlaceholder(cleanText(raw))) continue;
    return centsValue(raw);
  }
  for (const key of plainKeys) {
    const raw = safeGet(record, key);
    if (raw === null || raw === undefined || raw === '') continue;
    if (typeof raw === 'string' && isPlaceholder(cleanText(raw))) continue;
    return plainToCents(raw);
  }
  return null;
}
// A stored slash/dot/datetime date is read as its calendar date;
// the public validator stays strict ISO only.
function canonicalDate(value) {
  const cleaned = foldDigits(cleanText(value));
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(cleaned);
  if (!m) return '';
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return validRefundApprovalDate(iso) ? iso : '';
}

/**
 * Normalize one refund approval record. Returns null when
 * half-formed: no id, no refund reference, no approver, no strict
 * date, or no positive amount being approved. Unknown fields are
 * dropped.
 */
export function normalizeRefundApproval(input) {
  if (!input || typeof input !== 'object') return null;
  if (isGoneRecord(input)) return null;
  const id = pickText(input, ['id', 'approvalId', 'recordId']);
  const refundRef = pickText(input, ['refundRef', 'refund_ref', 'reference', 'ref', 'refundId']);
  const approver = pickText(input, ['approver', 'approvedBy', 'approved_by', 'approverName']);
  const date = canonicalDate(pickText(input, ['date', 'approvalDate', 'approval_date', 'approvedDate']));
  if (!id || !refundRef || !approver) return null;
  if (!date) return null;
  const amountCents = moneyFrom(input, ['amountCents'],
    ['amount', 'approvedAmount', 'approved_amount', 'refundAmount', 'refund_amount']);
  if (amountCents === null || amountCents <= 0) return null;
  return { id, refundRef, approver, date, amountCents };
}

export function normalizeRefundApprovalList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const clean = normalizeRefundApproval(item);
    if (!clean || seen.has(canonicalKey(clean.id))) continue;
    seen.add(canonicalKey(clean.id));
    out.push(clean);
  }
  return out;
}

/**
 * Record an approval. Returns null when half-formed or when the id
 * is already recorded — a recorded approval is never overwritten.
 * Otherwise returns a new list with the approval appended.
 */
export function recordRefundApproval(list, input) {
  const clean = normalizeRefundApproval(input);
  if (!clean) return null;
  const base = normalizeRefundApprovalList(list);
  if (base.some((item) => canonicalKey(item.id) === canonicalKey(clean.id))) return null;
  return [...base, clean];
}

export function removeRefundApproval(list, id) {
  const cleanId = cleanText(id);
  if (!cleanId || isPlaceholder(cleanId)) return normalizeRefundApprovalList(list);
  const wanted = canonicalKey(cleanId);
  return normalizeRefundApprovalList(list).filter((item) => canonicalKey(item.id) !== wanted);
}

export function findRefundApproval(list, id) {
  const cleanId = cleanText(id);
  if (!cleanId || isPlaceholder(cleanId)) return null;
  const wanted = canonicalKey(cleanId);
  return normalizeRefundApprovalList(list).find((item) => canonicalKey(item.id) === wanted) ?? null;
}

/** Approvals for one refund reference, in recorded order. */
export function approvalsForRefund(list, refundRef) {
  const ref = cleanText(refundRef);
  if (!ref || isPlaceholder(ref)) return [];
  const wanted = canonicalKey(ref);
  return normalizeRefundApprovalList(list).filter((item) => canonicalKey(item.refundRef) === wanted);
}

/** All approvals, by date, then refund reference, then id. */
export function approvalsSorted(list) {
  return normalizeRefundApprovalList(list).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const refA = canonicalKey(a.refundRef); const refB = canonicalKey(b.refundRef);
    if (refA !== refB) return refA < refB ? -1 : 1;
    const idA = canonicalKey(a.id); const idB = canonicalKey(b.id);
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });
}

/**
 * Approvals inside a period, inclusive at both ends. Either bound
 * may be empty (open-ended); an empty or reversed range yields [].
 */
export function approvalsForPeriod(list, bounds = {}) {
  const rawFrom = bounds && typeof bounds === 'object'
    ? pickText(bounds, ['from', 'fromDate', 'start']) : '';
  const rawTo = bounds && typeof bounds === 'object'
    ? pickText(bounds, ['to', 'toDate', 'end']) : '';
  const fromDate = rawFrom ? canonicalDate(rawFrom) : '';
  const toDate = rawTo ? canonicalDate(rawTo) : '';
  if (rawFrom && !fromDate) return [];
  if (rawTo && !toDate) return [];
  if (fromDate && toDate && fromDate > toDate) return [];
  return approvalsSorted(list).filter((item) => {
    if (fromDate && item.date < fromDate) return false;
    if (toDate && item.date > toDate) return false;
    return true;
  });
}

/**
 * Normalize one refund fixture supplied by the caller for a tier
 * check (the refund record itself is never opened here). Returns
 * null when half-formed: no refund reference or no positive
 * amount. A date, when given, must be a strict date; a missing
 * date is kept as an empty string.
 */
export function normalizeRefundForCheck(input) {
  if (!input || typeof input !== 'object') return null;
  if (isGoneRecord(input)) return null;
  const refundRef = pickText(input, ['refundRef', 'refund_ref', 'reference', 'ref', 'refundId', 'id']);
  if (!refundRef) return null;
  const amountCents = moneyFrom(input, ['amountCents'],
    ['amount', 'approvedAmount', 'approved_amount', 'refundAmount', 'refund_amount']);
  if (amountCents === null || amountCents <= 0) return null;
  const rawDate = pickText(input, ['date', 'refundDate', 'refund_date']);
  const date = rawDate ? canonicalDate(rawDate) : '';
  if (rawDate && !date) return null;
  return { refundRef, amountCents, date };
}

/**
 * True when the refund amount is strictly greater than the
 * operator-tier limit supplied at review time. An amount equal to
 * the limit needs no approval, and a missing or invalid limit
 * never requires one.
 */
export function refundNeedsApproval(refund, operatorTierLimitCents) {
  const clean = normalizeRefundForCheck(refund);
  if (!clean) return false;
  const tier = tierLimit(operatorTierLimitCents);
  if (tier === null || tier === -1) return false;
  return clean.amountCents > tier;
}

/**
 * True when an approval for the same refund reference is dated on
 * or before the refund date. When the refund carries no date, any
 * approval for that reference counts as prior.
 */
export function refundHasPriorApproval(refund, approvals) {
  const clean = normalizeRefundForCheck(refund);
  if (!clean) return false;
  return approvalsForRefund(approvals, clean.refundRef).some(
    (approval) => !clean.date || approval.date <= clean.date,
  );
}

/**
 * One of 'not-required', 'approved', 'missing-approval', or
 * 'unknown'. 'unknown' covers a half-formed refund fixture and a
 * missing or invalid tier limit: without a recorded amount and a
 * real limit there is nothing honest to flag.
 */
export function refundApprovalStatus(refund, approvals, operatorTierLimitCents) {
  const clean = normalizeRefundForCheck(refund);
  if (!clean) return 'unknown';
  const tier = tierLimit(operatorTierLimitCents);
  if (tier === null || tier === -1) return 'unknown';
  if (clean.amountCents <= tier) return 'not-required';
  return refundHasPriorApproval(clean, approvals) ? 'approved' : 'missing-approval';
}

/** Refunds (caller-supplied fixtures) flagged as missing approval. */
export function refundsMissingApproval(refunds, approvals, operatorTierLimitCents) {
  if (!Array.isArray(refunds)) return [];
  const seen = new Set();
  return refunds
    .map((refund) => normalizeRefundForCheck(refund))
    .filter((clean) => {
      if (!clean || seen.has(canonicalKey(clean.refundRef))) return false;
      seen.add(canonicalKey(clean.refundRef));
      return refundApprovalStatus(clean, approvals, operatorTierLimitCents) === 'missing-approval';
    });
}

/** One-line plain text for one approval. */
export function refundApprovalText(approval) {
  const clean = normalizeRefundApproval(approval);
  if (!clean) return '';
  return `Refund ${clean.refundRef} approved by ${clean.approver} on ${clean.date} for ${formatMoney(clean.amountCents)}.`;
}

/** One-line escaped HTML for one approval. */
export function refundApprovalHtml(approval) {
  const clean = normalizeRefundApproval(approval);
  if (!clean) return '';
  return `<p>Refund ${escapeHtml(clean.refundRef)} approved by ${escapeHtml(clean.approver)} on ${escapeHtml(clean.date)} for ${escapeHtml(formatMoney(clean.amountCents))}.</p>`;
}

export function refundApprovalAllHtml(list) {
  const sorted = approvalsSorted(list);
  if (!sorted.length) return '<p>No refund approvals recorded.</p>';
  return sorted.map((item) => refundApprovalHtml(item)).join('');
}

/** Summary: total approvals, and how many refunds are flagged. */
export function refundApprovalSummaryText(list, refunds, operatorTierLimitCents) {
  const approvals = normalizeRefundApprovalList(list);
  const flagged = refundsMissingApproval(refunds ?? [], approvals, operatorTierLimitCents);
  return `${approvals.length} refund approval(s) recorded. ${flagged.length} refund(s) flagged as missing prior approval.`;
}

export function refundApprovalCsv(list) {
  const rows = [['id', 'refundRef', 'approver', 'date', 'amountCents']];
  for (const item of approvalsSorted(list)) {
    rows.push([item.id, item.refundRef, item.approver, item.date, String(item.amountCents)]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function refundApprovalFilename() {
  return 'refund-approvals.csv';
}
