// Plan 439 — Quick Collect end-of-round totals on screen: during a
// collection round the collector never sees the round's running
// total, so the day's figure is only learned at settlement time.
// One live round total on the Quick Collect screen — the payments
// taken this round: count and total amount, updated after each save.
// It totals only: it settles nothing and never changes any bill,
// payment, digest, or settlement record.
//
// What already exists, and what this plan does NOT rebuild: the day
// total line already on the entry screen totals the whole day, and
// the owner digest and the collector settlement statement both
// already exist and are left alone. A round is shorter than a day:
// it starts when the Quick Collect sheet opens and ends when the
// sheet closes, so payments taken before this opening — an earlier
// round, or a payment taken at the shop — are not this round's.
// This module adds only the round total, derived from the payments
// already recorded on this device, so it needs no store of its own:
// a payment belongs to this round when the stamp the recorder put
// on it falls at or after the round start the caller supplies.
// A voided row is history, not a taking, so it counts for neither
// the count nor the total. A reversal (a negative payment) is a
// recorded transaction in this round, so it counts and nets into
// the total. A row with no usable stamp is never guessed into the
// round. Pure: the caller supplies the rows and the round start,
// and the module never reads storage, the clock, or the network,
// and never mutates an input.

/**
 * Whether the value is a finite epoch-millisecond instant. A null,
 * undefined, empty, boolean, or non-numeric value is "not a
 * number", never zero — a missing instant must never be read as
 * the start of time.
 */
// Damaged-record guards: invisible/bidi text, placeholder words, and
// voided/archived spellings must never be read as a real taking.
function cleanText(value) {
  return String(value ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim();
}
const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'null', 'undefined', 'unknown', 'not recorded', 'none']);
function isPlaceholder(value) {
  return PLACEHOLDERS.has(cleanText(value).toLowerCase());
}
function foldDigits(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u066c/g, ',');
}
function strictMoney(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-9 ? value : NaN;
  }
  if (typeof value !== 'string') return NaN;
  const text = foldDigits(value).trim();
  if (!/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(text)) return NaN;
  return Number(text.replace(/,/g, ''));
}
function isVoidedRow(row) {
  const truthy = (v) => v === true || v === 1
    || ['true', 'yes', 'voided', 'archived', 'deleted'].includes(cleanText(v).toLowerCase());
  return truthy(row?.voided) || truthy(row?.archived) || truthy(row?.deleted)
    || ['voided', 'archived', 'deleted'].includes(cleanText(row?.status).toLowerCase());
}

export function isFiniteRoundInstant(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value);
  if (typeof value !== 'string') return false;
  const text = foldDigits(value).trim();
  return /^-?\d+$/.test(text) && Number.isSafeInteger(Number(text));
}

/**
 * The epoch-millisecond instant a recorded-at stamp names, or null
 * when the stamp is missing, blank, or unparseable. The recorder
 * stamps payments with a UTC ISO stamp; a stamp that parses to
 * nothing is never guessed into a time.
 */
export function roundStampMs(stamp) {
  if (typeof stamp !== 'string' || stamp.trim() === '') return null;
  const text = foldDigits(cleanText(stamp));
  // An impossible calendar day must not roll into the next month.
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (day) {
    const year = Number(day[1]); const month = Number(day[2]); const date = Number(day[3]);
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
    if (year < 1 || month < 1 || month > 12 || date < 1 || date > days) return null;
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : null;
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing amount must never
// be printed as PKR 0.
export function formatRoundTotalsAmount(value) {
  const amount = strictMoney(value);
  if (!Number.isFinite(amount)) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

/**
 * This round's payment count and total amount from the transaction
 * rows the app already projects. Only rows whose recorded-at stamp
 * falls at or after roundStartMs count, and only when roundStartMs
 * is a finite instant; a voided row counts for neither the count
 * nor the total. Only finite amounts count toward the total, so a
 * missing amount never counts as zero — the row still counts as a
 * recorded payment in this round. Pure: the caller supplies the
 * rows and the round start, and the module never reads storage,
 * the clock, or the network, and never mutates an input.
 */
export function quickCollectRoundTotals(rows, roundStartMs) {
  const startedAtMs = isFiniteRoundInstant(roundStartMs) ? Number(roundStartMs) : null;
  if (startedAtMs === null || !Array.isArray(rows)) return { count: 0, total: 0, startedAtMs };
  let count = 0;
  let total = 0;
  const seenIds = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    if (isVoidedRow(row)) continue;
    const recordedMs = roundStampMs(row.recordedAt);
    if (recordedMs === null || recordedMs < startedAtMs) continue;
    // The same payment projected twice counts once; a placeholder
    // id is no identity, so those rows are never merged together.
    const id = cleanText(row.id ?? row.paymentId ?? '');
    if (!isPlaceholder(id)) {
      if (seenIds.has(id.toLowerCase())) continue;
      seenIds.add(id.toLowerCase());
    }
    count += 1;
    // A boolean/hex/exponent/sub-cent amount is not a recorded
    // figure: the row still counts, but it never moves the total.
    const amount = strictMoney(row.amount);
    if (Number.isFinite(amount)) total += amount;
  }
  return { count, total, startedAtMs };
}

/**
 * QC Modal Fix: the round segment of the picker's ONE compact
 * summary line — "Round: 3 · PKR 9,000", or "Round: 0" for an empty
 * round. The old sentence ("This round: 3 payments · PKR 9,000")
 * is gone: the banner shows Today + Round on a single line, so the
 * words have to be short — the count is the payments count, and the
 * figure is the round total, exactly as before, only shorter.
 */
export function quickCollectRoundTotalsText(totals) {
  const count = totals?.count;
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count <= 0) return 'Round: 0';
  return `Round: ${count} · ${formatRoundTotalsAmount(totals?.total)}`;
}
