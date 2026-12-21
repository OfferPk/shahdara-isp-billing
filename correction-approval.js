// Plan 211 (Plan 203-350) — Bill correction approval trail.
//
// Plan 109's correction workflow preserves the original bill and the
// corrected bill, and records one approver on the correction itself.
// What it does not record separately is the approval trail: who
// approved a correction, and whether a large correction had a second
// approver. This module is that missing piece, and nothing more.
//
// What this module is NOT:
//   - It does not itself correct any bill. A correction reference
//     here is text only: the Plan 109 correction record is never
//     opened, read, or rewritten, and no bill, payment, or
//     correction changes because an approval was recorded.
//   - It grants no discount and no waiver. Plan 110 covers discount
//     tiers; no Plan 110 tier, discount, or waiver record is read or
//     rewritten here. The operator-tier limit used to flag a missing
//     second approver is supplied by the caller at review time, so
//     this module invents no threshold of its own.
//   - It is not a permission system. Recording an approval never
//     grants anyone the right to do anything; it only writes down
//     who approved, and whether a second approver was present.
//
// One record per bill correction approval:
//   id, correctionRef, approver, secondApprover (empty when none),
//   date, amountCents (the correction amount being approved, when
//   known; null when the operator records an approval without an
//   amount, in which case no tier flag can apply).
//
// A correction above the operator tier without a second approver is
// flagged: requiresSecondApprover() is true when the recorded amount
// is strictly greater than the operator-tier limit supplied at
// review time. The approval list is reviewable by period
// (approvalsForPeriod, inclusive at both ends).
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a plain rupees figure
// converts to cents exactly once on the way in. Dates are strict
// civil dates checked against a days-in-month table, so no clock and
// no timezone can move a date.

const PLACEHOLDER_WORDS = new Set(['na', 'unknown', 'none', 'null', 'undefined', 'not', 'recorded', 'unassigned', 'set', 'available', 'dash', 'blank', 'empty']);
function cleanInvisible(value) {
  return String(value).replace(/[\u0640\uFE00-\uFE0F\u202A-\u202E\u2066-\u2069]/g, '');
}
// Urdu/Arabic-Indic and fullwidth digits fold to ASCII, so a date or
// amount typed on an Urdu or fullwidth keyboard reads the same.
function foldDigits(value) {
  return cleanInvisible(value).normalize('NFKC')
    .replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
      const code = ch.codePointAt(0);
      return String(code >= 0xFF10 ? code - 0xFF10 : code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
    })
    .replace(/\uFF0D/g, '-');
}
// A placeholder is not a name, an id, or a note: '-', 'N/A',
// '(none / not recorded)' and friends read as empty. Urdu-script
// words are never placeholders.
function isPlaceholder(value) {
  const clean = cleanInvisible(value).normalize('NFKC').trim();
  if (/[\u0627-\u064A\u066E-\u06D3]/.test(clean)) return false;
  if (['', '-', '--', '\u2014', '\u2013', '.', '...'].includes(clean)) return true;
  const tokens = clean.toLowerCase().replace(/n\s*\/\s*a/g, 'na').split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => PLACEHOLDER_WORDS.has(token));
}
function canonicalIdKey(value) {
  return foldDigits(value).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? String(Number(part)) : part)).join('');
}
function canonicalWord(value) {
  return foldDigits(value).toLowerCase().replace(/[^a-z]/g, '');
}
function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const clean = cleanInvisible(value).normalize('NFKC').replace(/[ \t]+/g, ' ').trim();
  return isPlaceholder(clean) ? '' : clean;
}
function canonicalPersonKey(value) {
  return cleanText(value).toLowerCase().replace(/[^a-z0-9\u0627-\u064A\u066E-\u06D3]+/g, ' ').trim();
}
function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let clean = foldDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|\/-)$/i, '')
    .replace(/,/g, '')
    .replace(/(?<=\d)[ \u00A0](?=\d)/g, '');
  if (!clean || !/^-?\d+(?:\.\d+)?$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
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
  if (typeof value === 'string' && /^[ \t]*[=+\-@|%\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatMoney(cents) {
  if (cents === null || cents === undefined) return 'Amount not recorded';
  const sign = cents < 0 ? '-' : '';
  return `${sign}PKR ${Math.abs(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validApprovalDate(value) {
  if (typeof value !== 'string') return false;
  const clean = foldDigits(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const [year, month, day] = clean.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day <= limit;
}

// Stored/imported spellings (2026.11.02, 2026/11/02, a datetime
// stamp) read as the canonical day when a record or a period bound
// is read; validApprovalDate above stays strict.
function storedApprovalDate(value) {
  if (typeof value !== 'string') return '';
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(foldDigits(value).trim());
  if (!m) return '';
  const date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return validApprovalDate(date) ? date : '';
}

function moneyToCents(centsValue, rupeesValue) {
  // A *Cents figure is already cents: a fractional one rounds to the
  // nearest cent, it never converts again (that inflated it 100x).
  const cents = parseMoney(centsValue);
  if (cents !== null) return Math.round(cents);
  const rupees = parseMoney(rupeesValue);
  return rupees === null ? null : Math.round(rupees * 100);
}

/**
 * Normalize one approval record. Returns null when half-formed:
 * no id, no correction reference, no approver, or no strict date.
 * A second approver is optional; unknown fields are dropped.
 */
export function normalizeCorrectionApproval(input) {
  try {
    if (!input || typeof input !== 'object') return null;
    const id = cleanText(input.id);
    const correctionRef = cleanText(input.correctionRef);
    const approver = cleanText(input.approver);
    const date = storedApprovalDate(cleanText(input.date));
    if (!id || !correctionRef || !approver) return null;
    if (!date) return null;
    // The same person cannot be their own second approver, however
    // the name is spaced, punctuated, or keyboarded.
    const second = cleanText(input.secondApprover);
    const secondApprover = canonicalPersonKey(second) === canonicalPersonKey(approver) ? '' : second;
    const amountCentsValue = input.amountCents;
    const amountValue = input.amount;
    const amountCents = moneyToCents(amountCentsValue, amountValue);
    if (amountCents !== null && amountCents < 0) return null;
    return {
      id,
      correctionRef,
      approver,
      secondApprover,
      date,
      amountCents,
    };
  } catch {
    return null;
  }
}

export function normalizeCorrectionApprovalList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const clean = normalizeCorrectionApproval(item);
    if (!clean || seen.has(canonicalIdKey(clean.id))) continue;
    seen.add(canonicalIdKey(clean.id));
    out.push(clean);
  }
  return out;
}

/**
 * Record an approval. Returns null when half-formed or when the id
 * is already recorded — a recorded approval is never overwritten.
 * Otherwise returns a new list with the approval appended.
 */
export function recordCorrectionApproval(list, input) {
  const clean = normalizeCorrectionApproval(input);
  if (!clean) return null;
  const base = normalizeCorrectionApprovalList(list);
  if (base.some((item) => canonicalIdKey(item.id) === canonicalIdKey(clean.id))) return null;
  return [...base, clean];
}

export function removeCorrectionApproval(list, id) {
  const cleanId = cleanText(id);
  if (!cleanId) return normalizeCorrectionApprovalList(list);
  return normalizeCorrectionApprovalList(list).filter((item) => canonicalIdKey(item.id) !== canonicalIdKey(cleanId));
}

export function findCorrectionApproval(list, id) {
  const cleanId = cleanText(id);
  if (!cleanId) return null;
  return normalizeCorrectionApprovalList(list).find((item) => canonicalIdKey(item.id) === canonicalIdKey(cleanId)) ?? null;
}

/** Approvals for one correction reference, in recorded order. */
export function approvalsForCorrection(list, correctionRef) {
  const ref = cleanText(correctionRef);
  if (!ref) return [];
  return normalizeCorrectionApprovalList(list).filter((item) => canonicalIdKey(item.correctionRef) === canonicalIdKey(ref));
}

/** All approvals, by date, then correction reference, then id. */
export function approvalsSorted(list) {
  return normalizeCorrectionApprovalList(list).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.correctionRef !== b.correctionRef) return a.correctionRef < b.correctionRef ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Approvals inside a period, inclusive at both ends. Either bound
 * may be empty (open-ended); an empty or reversed range yields [].
 */
export function approvalsForPeriod(list, bounds = {}) {
  let from = '';
  let to = '';
  try { from = bounds && typeof bounds === 'object' ? bounds.from : ''; } catch { from = ''; }
  try { to = bounds && typeof bounds === 'object' ? bounds.to : ''; } catch { to = ''; }
  const fromText = cleanText(from);
  const toText = cleanText(to);
  const fromDate = fromText ? storedApprovalDate(fromText) : '';
  const toDate = toText ? storedApprovalDate(toText) : '';
  if (fromText && !fromDate) return [];
  if (toText && !toDate) return [];
  if (fromDate && toDate && fromDate > toDate) return [];
  return approvalsSorted(list).filter((item) => {
    if (fromDate && item.date < fromDate) return false;
    if (toDate && item.date > toDate) return false;
    return true;
  });
}

/**
 * True when the recorded amount is strictly greater than the
 * operator-tier limit supplied at review time. An approval with no
 * recorded amount, or a missing/invalid limit, never requires a
 * second approver — the flag must come from a recorded figure,
 * never from a guess.
 */
export function requiresSecondApprover(approval, operatorTierLimitCents) {
  const clean = normalizeCorrectionApproval(approval);
  if (!clean || clean.amountCents === null) return false;
  const limit = typeof operatorTierLimitCents === 'string'
    ? parseMoney(operatorTierLimitCents)
    : operatorTierLimitCents;
  if (!Number.isInteger(limit) || limit < 0) return false;
  return clean.amountCents > limit;
}

/** Approvals above the operator tier with no second approver. */
export function approvalsMissingSecondApprover(list, operatorTierLimitCents) {
  return normalizeCorrectionApprovalList(list).filter(
    (item) => requiresSecondApprover(item, operatorTierLimitCents) && !item.secondApprover,
  );
}

export function correctionApprovalSummaryText(list, operatorTierLimitCents) {
  const clean = normalizeCorrectionApprovalList(list);
  if (clean.length === 0) return 'No correction approvals recorded.';
  const flagged = approvalsMissingSecondApprover(clean, operatorTierLimitCents);
  const flagPart = flagged.length
    ? ` ${flagged.length} flagged: above the operator tier with no second approver.`
    : ' None flagged missing a second approver.';
  return `${clean.length} correction approval${clean.length === 1 ? '' : 's'} recorded.${flagPart} Recording an approval never changes any bill, payment, or correction.`;
}

export function correctionApprovalText(approval, operatorTierLimitCents) {
  const clean = normalizeCorrectionApproval(approval);
  if (!clean) return '';
  const second = clean.secondApprover ? `Second approver: ${clean.secondApprover}` : 'No second approver';
  const flag = requiresSecondApprover(clean, operatorTierLimitCents) && !clean.secondApprover
    ? ' — FLAGGED: above the operator tier with no second approver'
    : '';
  return `${clean.correctionRef} · Approver: ${clean.approver} · ${second} · ${clean.date} · ${formatMoney(clean.amountCents)}${flag}`;
}

export function correctionApprovalHtml(approval, operatorTierLimitCents) {
  const clean = normalizeCorrectionApproval(approval);
  if (!clean) return '';
  return `<div><p><strong>${escapeHtml(clean.correctionRef)}</strong> · Approver: ${escapeHtml(clean.approver)} · ${escapeHtml(clean.secondApprover || 'No second approver')} · ${escapeHtml(clean.date)} · ${escapeHtml(formatMoney(clean.amountCents))}${requiresSecondApprover(clean, operatorTierLimitCents) && !clean.secondApprover ? ' · <strong>FLAGGED: above the operator tier with no second approver</strong>' : ''}</p></div>`;
}

export function correctionApprovalAllHtml(list, operatorTierLimitCents) {
  return approvalsSorted(list).map((item) => correctionApprovalHtml(item, operatorTierLimitCents)).join('');
}

export function correctionApprovalCsv(list) {
  const clean = approvalsSorted(list);
  const header = 'id,correctionRef,approver,secondApprover,date,amountCents';
  const rows = clean.map((item) => [item.id, item.correctionRef, item.approver, item.secondApprover, item.date, item.amountCents ?? ''].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function correctionApprovalFilename() {
  return 'correction-approvals.csv';
}
