// Plan 120 (Plan 101-202) — Bank deposit slip record.
//
// Cash handed to the bank has no link back to the collections it
// came from, so a deposit that does not arrive cannot be traced to
// a day's takings. This module is that link, and nothing more: one
// record per bank deposit, naming the slip or reference number, the
// collector, the date, the amount, and the collection days it
// covers. It records the deposit only.
//
// The fences, stated plainly:
//   - A slip never changes a payment or a handover figure. There
//     is no edit function and no remove function, and no payment,
//     handover, bill, or total field anywhere in a record.
//   - Slips for a period sum to a deposited total, and that sum is
//     checked against a caller-supplied deposited figure — the
//     figure from the month-end record is typed or supplied by
//     the caller, never opened, read, or rewritten here. A
//     mismatch is reported plainly, never corrected.
//   - A slip number cannot be reused silently: a second slip
//     carrying a slip number already on record is refused unless
//     it carries a recorded explanation for the reuse, stored on
//     the second slip itself.
//   - Money is integer cents throughout. A plain rupees figure
//     converts exactly once on the way in; a figure already in
//     cents passes through as-is. An unusable figure refuses the
//     whole record instead of being guessed.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function text(value) {
  // Bidi/control/zero-width marks are stripped and fullwidth
  // spellings fold, so a collector or slip number cannot display
  // as a different record than the one stored.
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001F\u007F\u00AD\u0640\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .trim() : '';
}

// Urdu/Arabic-Indic digits typed on a phone keyboard fold to ASCII
// before any date, period, or amount check, so the same value
// written either way is one value, never a refused record.
function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xFF10) return String(code - 0xFF10);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  }).replace(/\uFF0C/g, ',').replace(/\uFF0E/g, '.');
}

// A placeholder spelling is not an id, a reference, a name or a
// reason; it reads as not recorded, never as a real record.
const PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'unknown', 'false', 'undefined', 'nan', 'todo', 'tbd',
  'notrecorded', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isPlaceholder(value) {
  // Punctuated spellings count too: "(unknown)", "N/A!" and "---"
  // are not recorded either, never a real id, name or reason.
  return PLACEHOLDERS.has(
    String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''));
}
// One identity however it was typed: case, spaces and punctuation
// do not make the same slip id a different one. Matching uses
// this key only; the stored spelling never changes.
function idKey(value) {
  const clean = text(value);
  const key = foldDigits(clean).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return key || clean.toLowerCase();
}

// One entry date however it was typed on the phone: slash or dot
// separators and a bounded ISO time part read as the same day.
// The strict validators stay ISO-only; only entry converts, and
// an absurd time or timezone offset is refused, never guessed.
function entryDate(value) {
  const clean = foldDigits(text(value));
  const dt = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:?\d{2})?$/.exec(clean);
  if (dt) {
    if (Number(dt[4]) > 23 || Number(dt[5]) > 59 || Number(dt[6] || 0) > 59) return clean;
    if (dt[7] && dt[7] !== 'Z') {
      const off = /^[+-](\d{2}):?(\d{2})$/.exec(dt[7]);
      if (!off || Number(off[1]) > 14 || Number(off[2]) > 59
        || (Number(off[1]) === 14 && Number(off[2]) !== 0)) return clean;
    }
    return `${dt[1]}-${dt[2]}-${dt[3]}`;
  }
  const m = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(clean);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : clean;
}

function entryMonth(value) {
  const clean = foldDigits(text(value));
  const m = /^(\d{4})[/.](\d{1,2})$/.exec(clean);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}` : clean;
}


// One slip number however it was typed: case, spaces, and dashes
// do not make a reused number a new one.
function slipNumberKey(value) {
  return foldDigits(text(value)).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Strict YYYY-MM-DD calendar date, or null (2026-02-30 is not a date). */
export function validDepositSlipDate(value) {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(foldDigits(value.trim()));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  // A year outside 2000-2099 is a mistyped year, not a real
  // bank-deposit date; it is refused, never sorted first.
  if (year < 2000 || year > 2099) return null;
  const max = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > max) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** Strict YYYY-MM month, or null. */
export function validDepositSlipMonth(value) {
  if (typeof value !== 'string') return null;
  const m = MONTH_RE.exec(foldDigits(value.trim()));
  if (!m) return null;
  const year = Number(m[1]);
  return year >= 2000 && year <= 2099 ? `${m[1]}-${m[2]}` : null;
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

// One money figure: a cents field passes through as-is; otherwise a
// plain rupees figure converts exactly once. Anything else is
// unusable (null), never guessed.
function moneyCents(raw, key) {
  const centsValue = raw[`${key}Cents`];
  if (Number.isInteger(centsValue)) {
    return Number.isSafeInteger(centsValue) ? centsValue : null;
  }
  // Cents typed as text (grouped or fullwidth) are still cents,
  // but only as a plain integer; a plain rupees string stays
  // refused, never guessed.
  if (typeof centsValue === 'string') {
    const centsText = foldDigits(centsValue.trim()).replace(/,/g, '');
    if (/^[+-]?\d+$/.test(centsText)) {
      const cents = Number(centsText);
      return Number.isSafeInteger(cents) ? cents : null;
    }
  }
  const plain = raw[key];
  if (isFiniteNumber(plain)) {
    const cents = Math.round(plain * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  return null;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  let s = String(value ?? '');
  // A cell starting = + - or @ can run as a spreadsheet formula on
  // open; a plain signed number is not one.
  if (/^[ \t]*[=+\-@|%]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s.trim())) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatRs(cents) {
  if (!Number.isSafeInteger(cents)) return 'not recorded';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

// Covered collection days: an array of strict dates, deduped and
// sorted, or null when the input carries no usable day at all. A
// slip with no covered day is half-formed, never assumed.
function coveredDays(raw) {
  const input = raw.coveredDates ?? raw.coveredDays;
  if (!Array.isArray(input)) return null;
  const days = [];
  const seen = new Set();
  for (let i = 0; i < input.length; i++) {
    let value;
    try { value = input[i]; } catch { continue; }
    const date = validDepositSlipDate(entryDate(value));
    if (date && !seen.has(date)) {
      seen.add(date);
      days.push(date);
    }
  }
  if (days.length === 0) return null;
  return days.sort();
}

// Normalise one slip, or null when half-formed. Unknown fields
// are dropped, so a slip can never grow a payment, handover, bill,
// or total field.
export function normalizeDepositSlip(raw) {
  // A stored row whose fields throw on read is refused whole,
  // never a crash that empties the whole slip register.
  try { return normalizeDepositSlipInner(raw); } catch { return null; }
}

function normalizeDepositSlipInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = text(raw.id);
  const date = validDepositSlipDate(entryDate(raw.date));
  const slipNumber = text(raw.slipNumber);
  const collector = text(raw.collector);
  if (!id || !date || !slipNumber || !collector) return null;
  if (isPlaceholder(id) || isPlaceholder(slipNumber)
    || isPlaceholder(collector)) return null;
  const amountCents = moneyCents(raw, 'amount');
  if (amountCents === null || amountCents <= 0) return null;
  const covered = coveredDays(raw);
  if (!covered) return null;
  // A deposit cannot cover a collection day that has not happened
  // yet: a covered day after the slip date is a forged or mistyped
  // record, refused whole rather than silently trimmed.
  if (covered.some((day) => day > date)) return null;
  return Object.freeze({
    id,
    date,
    month: date.slice(0, 7),
    amountCents,
    slipNumber,
    collector,
    coveredDates: covered,
    bank: isPlaceholder(text(raw.bank)) ? '' : text(raw.bank),
    // A placeholder is not a recorded reuse explanation, so a
    // reused number carrying only one still never counts.
    reuseExplanation: isPlaceholder(text(raw.reuseExplanation))
      ? '' : text(raw.reuseExplanation),
  });
}

export function normalizeDepositSlipList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  const seenNumbers = new Set();
  for (let i = 0; i < list.length; i++) {
    let raw;
    try { raw = list[i]; } catch { continue; }
    const slip = normalizeDepositSlip(raw);
    if (!slip || seen.has(idKey(slip.id))) continue;
    // A stored second slip reusing a number with no recorded
    // explanation never counts toward a deposited total.
    const numberKey = slipNumberKey(slip.slipNumber);
    if (seenNumbers.has(numberKey) && !slip.reuseExplanation) continue;
    seen.add(idKey(slip.id));
    seenNumbers.add(numberKey);
    out.push(slip);
  }
  return out;
}

function sameSlip(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Add a slip. A duplicate id is never rewritten: an identical
// re-save leaves the list unchanged, and different figures for an
// existing id are refused with the list exactly unchanged. A slip
// number already on record needs a recorded reuse explanation on
// the new slip itself, or the slip is refused outright.
export function addDepositSlip(list, raw) {
  const base = normalizeDepositSlipList(list);
  const slip = normalizeDepositSlip(raw);
  if (!slip) return base;
  const existing = base.find((item) => idKey(item.id) === idKey(slip.id));
  if (existing) return sameSlip(existing, slip) ? base : base;
  const reused = base.find((item) => slipNumberKey(item.slipNumber) === slipNumberKey(slip.slipNumber));
  if (reused && !slip.reuseExplanation) return base;
  return [...base, slip];
}

export function findDepositSlip(list, id) {
  return normalizeDepositSlipList(list).find((item) => idKey(item.id) === idKey(id)) ?? null;
}

export function depositSlipsForMonth(list, month) {
  const valid = validDepositSlipMonth(entryMonth(month));
  if (!valid) return [];
  return normalizeDepositSlipList(list).filter((item) => item.month === valid);
}

// Slips for a period sum to one deposited total, in integer cents.
export function depositedTotalForMonth(list, month) {
  return depositSlipsForMonth(list, month)
    .reduce((sum, item) => sum + item.amountCents, 0);
}

// Check a month's slips against a caller-supplied deposited
// figure. Agreement is reported plainly; a mismatch is never
// corrected here, and an unusable figure gives no answer at all
// rather than a guessed one.
export function verifyAgainstDepositedTotal(list, month, depositedCents) {
  const valid = validDepositSlipMonth(entryMonth(month));
  if (!valid) return null;
  if (!Number.isSafeInteger(depositedCents) || depositedCents < 0) return null;
  const slipsTotalCents = depositedTotalForMonth(list, month);
  if (!Number.isSafeInteger(slipsTotalCents)) return null;
  const differenceCents = depositedCents - slipsTotalCents;
  return {
    month: valid,
    slipsTotalCents,
    depositedCents,
    differenceCents,
    agrees: differenceCents === 0,
    slipCount: depositSlipsForMonth(list, month).length,
  };
}

export function depositSlipSummary(list) {
  const slips = normalizeDepositSlipList(list);
  const reused = slips.filter((item) => item.reuseExplanation).length;
  const totalCents = slips.reduce((sum, item) => sum + item.amountCents, 0);
  return { total: slips.length, totalCents, reused };
}

export function depositSlipSummaryText(list) {
  const summary = depositSlipSummary(list);
  if (summary.total === 0) return 'No bank deposit slip recorded yet.';
  return `${summary.total} deposit slip(s) totalling ${formatRs(summary.totalCents)}` +
    `${summary.reused ? `, ${summary.reused} with a recorded slip-number reuse explanation` : ''}.`;
}

export function depositSlipHtml(slip) {
  const clean = normalizeDepositSlip(slip);
  if (!clean) return '';
  const reuse = clean.reuseExplanation
    ? ` — slip number reused, explained: ${escapeHtml(clean.reuseExplanation)}` : '';
  return `<div class="deposit-slip-row"><strong>${escapeHtml(clean.slipNumber)}</strong> — ` +
    `${formatRs(clean.amountCents)} on ${escapeHtml(clean.date)} by ${escapeHtml(clean.collector)}` +
    `${clean.bank ? ` at ${escapeHtml(clean.bank)}` : ''} — covers ` +
    `${clean.coveredDates.map((d) => escapeHtml(d)).join(', ')}${reuse}</div>`;
}

export function depositSlipCsv(list) {
  const slips = normalizeDepositSlipList(list);
  const header = 'id,date,month,amount_cents,slip_number,collector,covered_dates,bank,reuse_explanation';
  const rows = slips.map((item) => [
    item.id, item.date, item.month, item.amountCents, item.slipNumber,
    item.collector, item.coveredDates.join(';'), item.bank, item.reuseExplanation,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function depositSlipFilename() {
  return 'bank-deposit-slips.csv';
}
