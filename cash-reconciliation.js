// Plan 119 (Plan 101-202) — Month-end cash-to-ledger reconciliation.
//
// At month end, cash in hand, cash deposited, and the ledger can
// disagree, and the month-end close checklist ticks boxes without
// proving the money itself reconciles. This module is the cash proof
// only: one record per month that sets the ledger cash total beside
// the cash actually counted, the cash deposited, and the cash still
// in hand. Counted plus deposited plus in-hand either equals the
// ledger total, or the difference is named in plain words and
// explained while it is still fresh.
//
// The fences, stated plainly:
//   - This record proves cash; it never replaces the close
//     checklist, the pre-close sweep, or the frozen month snapshot.
//     Those are named only by reference text the operator types
//     (a close record id, a snapshot id); none of them is opened,
//     read, or rewritten here, and agreement with them is checked
//     by comparing caller-supplied figures, never by editing
//     anything.
//   - A difference is never resolved by editing a payment. There
//     is no edit function, no remove function, and no payment,
//     bill, or total field anywhere in a record. A record with a
//     difference is locked only once an explanation is recorded;
//     a locked record can never be changed again, and there is
//     deliberately no unlock function.
//   - Money is integer cents throughout. A plain rupees figure
//     converts exactly once on the way in; a figure already in
//     cents passes through as-is. A difference of zero means the
//     month balanced; a nonzero difference is never zero-filled
//     away, and an unusable figure refuses the whole record
//     instead of being guessed.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Canonical fold for typed identifiers/figures: fullwidth ASCII
// (ｎｏｔｅ-１０００) reads as ASCII, and tatweel, soft-hyphen,
// zero-width and bidi-control marks never change what a value is.
function foldCanonical(value) {
  return String(value)
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

// A throwing getter is damaged input, never a crash.
function safeGet(object, key) {
  try { return object == null ? undefined : object[key]; } catch { return undefined; }
}

// Placeholder words are not an operator, an id, or an explanation.
function isPlaceholder(value) {
  const folded = foldCanonical(text(value)).toLowerCase().replace(/[\s._-]+/g, '');
  return ['', 'na', 'n/a', 'unknown', 'none', 'null', 'nil', 'tbd', '?'].includes(folded);
}


// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits read as ASCII, so a
// figure, month, or date typed on an Urdu keyboard works.
function asciiDigits(value) {
  return foldCanonical(value)
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

// Plain decimal rupees to exact cents, or null. Hex, binary,
// exponent, boolean, array, and malformed comma grouping are
// never a different number; overflow past safe-integer cents is
// refused instead of rounding into a wrong ledger figure.
function decimalCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    value = String(value);
  }
  if (typeof value !== 'string') return null;
  const body = asciiDigits(value).trim().replace(/\s/g, '');
  const sign = body.startsWith('-') ? -1 : 1;
  const digits = sign < 0 || body.startsWith('+') ? body.slice(1) : body;
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d*)?$|^\.\d+$/.test(digits)) return null;
  const plain = digits.replace(/,/g, '');
  const dot = plain.indexOf('.');
  const whole = dot === -1 ? plain : plain.slice(0, dot) || '0';
  const fraction = dot === -1 ? '' : plain.slice(dot + 1);
  if (whole.length > 14) return null;
  let cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (fraction.length > 2 && fraction[2] >= '5') cents += 1;
  cents *= sign;
  // Absurd figure (> PKR 100,000,000) refuses the record.
  return Number.isSafeInteger(cents) && Math.abs(cents) <= 10000000000 ? cents : null;
}

function integerCents(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && Math.abs(value) <= 10000000000 ? value : null;
  if (typeof value !== 'string') return null;
  const body = asciiDigits(value).trim();
  if (!/^-?\d+$/.test(body) || body.replace('-', '').length > 15) return null;
  const cents = Number(body);
  return Number.isSafeInteger(cents) && Math.abs(cents) <= 10000000000 ? cents : null;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Strict YYYY-MM-DD calendar date, or null (2026-02-30 is not a date). */
export function validCashReconDate(value) {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(asciiDigits(value).trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12) return null;
  const max = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > max) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** Strict YYYY-MM month, or null. */
export function validCashReconMonth(value) {
  if (typeof value !== 'string') return null;
  const m = MONTH_RE.exec(asciiDigits(value).trim());
  return m ? `${m[1]}-${m[2]}` : null;
}

// One money figure: a cents field passes through as-is; otherwise a
// plain rupees figure converts exactly once. Anything else is
// unusable (null), never guessed.
function moneyCents(raw, key) {
  const centsValue = safeGet(raw, `${key}Cents`);
  // A cents field that is present must itself be a usable integer;
  // a fractional or overflow cents figure refuses the record
  // instead of silently falling back to the rupees figure.
  if (centsValue !== undefined && centsValue !== null && centsValue !== '') {
    return integerCents(centsValue);
  }
  return decimalCents(safeGet(raw, key));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  const s = String(value ?? '');
  const folded = foldCanonical(s).trimStart();
  const safe = /^[=+@\t\r]/.test(folded) || /^-[^\d.]/.test(folded) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function formatRs(cents) {
  if (!Number.isInteger(cents)) return 'not recorded';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

// Normalise one record, or null when half-formed. Unknown fields
// are dropped, so a record can never grow a payment, bill, or price
// field. Derived figures are always recomputed from the inputs.
export function normalizeCashRecon(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = text(safeGet(raw, 'id'));
  const month = validCashReconMonth(safeGet(raw, 'month'));
  const operator = text(safeGet(raw, 'operator'));
  const date = validCashReconDate(safeGet(raw, 'date'));
  if (!id || !month || !operator || !date) return null;
  if (isPlaceholder(id) || isPlaceholder(operator)) return null;
  const ledgerCashCents = moneyCents(raw, 'ledgerCash');
  const countedCents = moneyCents(raw, 'counted');
  const depositedCents = moneyCents(raw, 'deposited');
  const inHandCents = moneyCents(raw, 'inHand');
  if (
    ledgerCashCents === null || countedCents === null ||
    depositedCents === null || inHandCents === null ||
    ledgerCashCents < 0 || countedCents < 0 ||
    depositedCents < 0 || inHandCents < 0
  ) return null;
  const status = foldCanonical(text(safeGet(raw, 'status'))).toLowerCase() === 'locked' ? 'locked' : 'open';
  const lockedDate = status === 'locked' ? validCashReconDate(safeGet(raw, 'lockedDate')) : null;
  if (status === 'locked' && (!lockedDate || lockedDate < date)) return null;
  const accountedCents = countedCents + depositedCents + inHandCents;
  if (!Number.isSafeInteger(accountedCents)) return null;
  const differenceCents = ledgerCashCents - accountedCents;
  return Object.freeze({
    id,
    month,
    ledgerCashCents,
    countedCents,
    depositedCents,
    inHandCents,
    accountedCents,
    differenceCents,
    balanced: differenceCents === 0,
    explanation: isPlaceholder(safeGet(raw, 'explanation')) ? '' : text(safeGet(raw, 'explanation')),
    operator,
    date,
    closeRef: text(safeGet(raw, 'closeRef')),
    snapshotRef: text(safeGet(raw, 'snapshotRef')),
    status,
    lockedDate,
  });
}

export function normalizeCashReconList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < list.length; i += 1) {
    const record = normalizeCashRecon(safeGet(list, i));
    // Canonical id: CR-1, cr-1 and fullwidth spellings are one record.
    const key = record ? foldCanonical(record.id).trim().toLowerCase() : '';
    if (record && !seen.has(key)) {
      seen.add(key);
      out.push(record);
    }
  }
  return out;
}

function sameRecord(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Add a record. A duplicate id is never rewritten: an identical
// re-save leaves the list unchanged, and different figures for an
// existing id are refused with the list exactly unchanged.
export function addCashRecon(list, raw) {
  const base = normalizeCashReconList(list);
  const record = normalizeCashRecon(raw);
  if (!record) return base;
  const existing = base.find((item) => foldCanonical(item.id).trim().toLowerCase() === foldCanonical(record.id).trim().toLowerCase());
  if (existing) return sameRecord(existing, record) ? base : base;
  return [...base, record];
}

// Lock a record once its month is closed. A locked record can
// never be changed again, and there is no unlock. Locking refuses:
// an already-locked record, a bad lock date, and — the point of
// the whole record — a nonzero difference with no explanation.
export function lockCashRecon(list, id, lockDate) {
  const base = normalizeCashReconList(list);
  const date = validCashReconDate(lockDate);
  if (!date) return base;
  const index = base.findIndex((item) => foldCanonical(item.id).trim().toLowerCase() === foldCanonical(text(id)).trim().toLowerCase());
  if (index < 0) return base;
  const record = base[index];
  if (record.status === 'locked') return base;
  if (date < record.date) return base;
  if (record.differenceCents !== 0 && !record.explanation) return base;
  const locked = Object.freeze({ ...record, status: 'locked', lockedDate: date });
  return [...base.slice(0, index), locked, ...base.slice(index + 1)];
}

export function findCashRecon(list, id) {
  return normalizeCashReconList(list).find((item) => foldCanonical(item.id).trim().toLowerCase() === foldCanonical(text(id)).trim().toLowerCase()) ?? null;
}

export function cashReconsForMonth(list, month) {
  const valid = validCashReconMonth(month);
  if (!valid) return [];
  return normalizeCashReconList(list).filter((item) => item.month === valid);
}

// Compare a record's ledger figure against a caller-supplied
// snapshot figure. Agreement is reported plainly; a mismatch is
// never corrected here, and an unusable snapshot figure gives no
// answer at all rather than a guessed one.
export function verifyAgainstSnapshot(record, snapshotLedgerCents) {
  const clean = normalizeCashRecon(record);
  if (!clean) return null;
  if (!Number.isSafeInteger(snapshotLedgerCents) || snapshotLedgerCents < 0) return null;
  const differenceCents = clean.ledgerCashCents - snapshotLedgerCents;
  return {
    recordId: clean.id,
    month: clean.month,
    ledgerCashCents: clean.ledgerCashCents,
    snapshotLedgerCents,
    differenceCents,
    agrees: differenceCents === 0,
  };
}

export function cashReconSummary(list) {
  const records = normalizeCashReconList(list);
  const balanced = records.filter((item) => item.balanced).length;
  const locked = records.filter((item) => item.status === 'locked').length;
  const unexplained = records.filter(
    (item) => item.differenceCents !== 0 && !item.explanation,
  ).length;
  return { total: records.length, balanced, locked, unexplained };
}

export function cashReconSummaryText(list) {
  const summary = cashReconSummary(list);
  if (summary.total === 0) return 'No month-end cash reconciliation recorded yet.';
  return `${summary.total} reconciliation record(s): ${summary.balanced} balanced, ` +
    `${summary.total - summary.balanced} with a difference, ` +
    `${summary.unexplained} difference(s) still unexplained, ${summary.locked} locked.`;
}

export function cashReconHtml(record) {
  const clean = normalizeCashRecon(record);
  if (!clean) return '';
  const differenceLine = clean.balanced
    ? 'Balanced: counted + deposited + in-hand equals the ledger cash total.'
    : clean.explanation
      ? `Difference: ${formatRs(clean.differenceCents)} (${clean.differenceCents > 0 ? 'shortfall' : 'surplus'}) — explained: ${escapeHtml(clean.explanation)}`
      : `Difference: ${formatRs(clean.differenceCents)} (${clean.differenceCents > 0 ? 'shortfall' : 'surplus'}) — not yet explained.`;
  const refs = [clean.closeRef ? `Close record: ${escapeHtml(clean.closeRef)}` : '',
    clean.snapshotRef ? `Snapshot: ${escapeHtml(clean.snapshotRef)}` : ''].filter(Boolean).join(' · ');
  return `<div class="cash-recon-row"><strong>${escapeHtml(clean.month)}</strong> — ` +
    `ledger ${formatRs(clean.ledgerCashCents)}, counted ${formatRs(clean.countedCents)}, ` +
    `deposited ${formatRs(clean.depositedCents)}, in hand ${formatRs(clean.inHandCents)} ` +
    `(${differenceLine}) — ${escapeHtml(clean.operator)}, ${escapeHtml(clean.date)}` +
    `${clean.status === 'locked' ? ` — locked ${escapeHtml(clean.lockedDate)}` : ' — open'}` +
    `${refs ? ` — ${refs}` : ''}</div>`;
}

export function cashReconCsv(list) {
  const records = normalizeCashReconList(list);
  const header = 'id,month,ledger_cash_cents,counted_cents,deposited_cents,in_hand_cents,accounted_cents,difference_cents,balanced,explanation,operator,date,close_ref,snapshot_ref,status,locked_date';
  const rows = records.map((item) => [
    item.id, item.month, item.ledgerCashCents, item.countedCents,
    item.depositedCents, item.inHandCents, item.accountedCents,
    item.differenceCents, item.balanced ? 'yes' : 'no', item.explanation,
    item.operator, item.date, item.closeRef, item.snapshotRef,
    item.status, item.lockedDate ?? '',
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function cashReconFilename() {
  return 'month-end-cash-reconciliation.csv';
}
