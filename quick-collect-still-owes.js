// Quick Collect still-owes line (Plan 440): after a Quick Collect
// save, the success screen says in one plain line how much of the
// customer's BILL DUES is still owed — "Bill dues still owed
// PKR 1,500" — or "Bill dues fully paid" when nothing is left. The
// customer hears the remaining balance before leaving the counter,
// so the next visit starts from an agreed figure. The line names
// bill dues explicitly (Plan 526): the receipt's payable remainder
// folds pending ticket and boost charges in as well, and the
// next-steps panel shows that wider figure — so this line says
// which figure it is, and the two lines can no longer read as a
// contradiction.
//
// The figure is the customer's DUES after the payment, read from
// the customer's own post-save record: every open bill's remaining
// balance from the allocation engine's own figures, plus unpaid
// manual baqaya. That is the same dues figure the picker shows and
// the amount field defaults to — and it is deliberately NOT the
// receipt's payable remainder: the receipt also folds in ticket
// and boost charges still pending, and those are not dues. A
// customer whose bill is fully paid but who still has a repair
// charge pending reads "Fully paid" here, because their dues are
// settled; the charge is not hidden, it simply is not dues.
//
// The line shows only. It records nothing new, changes no bill,
// payment, or customer record, and holds no store of its own: every
// figure comes from the post-save record the caller supplies. A
// figure that cannot be worked out shows no line at all — never a
// guessed figure, and never a "Fully paid" for a customer whose
// record could not be read.
//
// The module is standalone: it reads no storage, no clock, and no
// page, takes no other module, and never mutates an input. There
// is no user text in the line, so there is nothing to escape.

const STILL_OWES_MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

export const STILL_OWES_FULLY_PAID_TEXT = 'Bill dues fully paid';
export const STILL_OWES_STILL_OWED_TEXT = 'Bill dues still owed';

const STILL_OWES_PLACEHOLDERS = new Set([
  '', 'n/a', 'na', 'n.a.', 'unknown', 'tbd', '-', '--', '---', '...',
  '?', 'none', 'null', 'undefined', 'not set', 'not-set', 'unassigned',
]);
function cleanStillOwesText(value) {
  if (typeof value === 'string') {
    return value.normalize('NFC')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}
function canonicalStillOwesId(value) {
  const text = foldStillOwesDigits(cleanStillOwesText(value));
  if (STILL_OWES_PLACEHOLDERS.has(text.toLowerCase())) return '';
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, '') : text;
}
function stillOwesFlagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    return ['true', 'yes', 'y', '1'].includes(value.trim().toLowerCase());
  }
  return false;
}
function stillOwesArchived(customer) {
  const v = customer?.archived;
  if (stillOwesFlagOn(v)) return true;
  return typeof v === 'string' && v.trim().toLowerCase() === 'archived';
}
function stillOwesBillVoided(bill) {
  if (stillOwesFlagOn(bill?.voided) || stillOwesFlagOn(bill?.cancelled)
    || stillOwesFlagOn(bill?.canceled) || stillOwesFlagOn(bill?.deleted)) return true;
  const status = typeof bill?.status === 'string' ? bill.status.trim().toLowerCase() : '';
  return ['void', 'voided', 'cancelled', 'canceled', 'deleted'].includes(status);
}
function foldStillOwesDigits(text) {
  return text
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10));
}
// The canonical YYYY-MM of a bill month, or '' when it is not a
// real month: Urdu/fullwidth digits and stray spaces fold, a
// year-0000 month is no bill month at all.
function canonicalStillOwesMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = foldStillOwesDigits(value).trim();
  const match = STILL_OWES_MONTH_PATTERN.exec(folded);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  // A year far beyond any bill this app will issue is a damaged
  // month, never a future due to add to the line.
  if (year < 1 || year > 2100 || month < 1 || month > 12) return '';
  return folded;
}

/** Strict YYYY-MM month (01–12, real year). */
export function stillOwesIsStrictMonth(value) {
  return canonicalStillOwesMonth(value) !== '';
}

// A figure counts as cents only when it is a finite number: null,
// undefined, an empty string, or a boolean is "not a number", never
// zero — a null figure must never invent a zero-cent due, and a
// boolean must never read as one cent. (Same defensive rule as the
// overpayment choice.)
// The largest cents figure the line may print: nine whole rupees
// digits in cents. A larger figure is a damaged record, and the
// line stays silent instead of printing an absurd balance.
const STILL_OWES_MAX_CENTS = 99999999900;
export function stillOwesFigureCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  return Math.abs(rounded) <= STILL_OWES_MAX_CENTS ? rounded : null;
}

/** Format an amount the way the app shows money (min-0 decimals). */
export function formatStillOwesAmount(amount) {
  const n = typeof amount === 'number' && Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return n.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/**
 * The customer's dues after the payment, in whole cents: every open
 * bill's remaining balance from the allocation engine, plus unpaid
 * manual baqaya in cents as supplied by the caller. 0 when the
 * customer has no dues left. Null when the figure cannot be worked
 * out — no usable customer id, no allocation lookup, or a lookup
 * that throws — so the caller shows no line instead of guessing.
 *
 * Only a bill the engine still shows as open counts: a bill whose
 * balance is zero or negative is not open, and a bill with no usable
 * month is skipped. Ticket and boost charges are NOT dues and are
 * never an input here, so they can never enter the figure.
 *
 * @param {Object} customer - the customer record ({ id, bills }).
 * @param {Object} allocations - the allocation engine result for the
 *   post-save state, with a forMonth(customerId, month) lookup.
 * @param {number} manualBaqayaCents - unpaid manual baqaya, in cents.
 * @returns {number|null} whole cents of dues left, or null.
 */
export function stillOwesCents(customer, allocations, manualBaqayaCents) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  try {
    if (stillOwesArchived(customer)) return null;
  } catch {
    return null;
  }
  let customerId = '';
  let bills = [];
  let forMonth = null;
  try {
    customerId = canonicalStillOwesId(customer.id);
    bills = Array.isArray(customer.bills) ? customer.bills : [];
    forMonth = allocations && typeof allocations.forMonth === 'function'
      ? allocations.forMonth
      : null;
  } catch {
    return null;
  }
  if (!customerId || !forMonth) return null;
  let totalCents = 0;
  const months = [];
  try {
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      if (stillOwesBillVoided(bill)) continue;
      const month = canonicalStillOwesMonth(bill.month);
      if (month) months.push(month);
    }
  } catch {
    return null;
  }
  months.sort((a, b) => a.localeCompare(b));
  const seenMonths = new Set();
  for (const month of months) {
    // A duplicated bill row for one month is one month's balance,
    // never twice the dues — folded spellings included.
    if (seenMonths.has(month)) continue;
    seenMonths.add(month);
    let balanceCents = null;
    try {
      const summary = forMonth(customerId, month);
      balanceCents = stillOwesFigureCents(summary?.balanceDueCents);
    } catch {
      return null;
    }
    if (balanceCents === null || balanceCents <= 0) continue;
    totalCents += balanceCents;
  }
  const baqayaCents = stillOwesFigureCents(manualBaqayaCents);
  if (baqayaCents !== null && baqayaCents > 0) totalCents += baqayaCents;
  return Math.max(0, totalCents);
}

/**
 * One still-owes line from the customer's post-save record, or null
 * when the figure cannot be worked out. A still-owed figure of zero
 * or less reads fully paid: the next bill has not been issued yet,
 * and this line never invents one.
 */
export function stillOwesLine(customer, allocations, manualBaqayaCents) {
  const cents = stillOwesCents(customer, allocations, manualBaqayaCents);
  if (cents === null) return null;
  return {
    stillOwedCents: cents,
    stillOwed: cents / 100,
    fullyPaid: cents <= 0,
  };
}

// The line as one plain-text line, for the screen-reader
// announcement and for tests: the bill dues still owed, or bill
// dues fully paid. The label names bill dues (Plan 526) because
// the figure is dues only — pending ticket and boost charges are
// not dues and never enter it.
// Whole cents still owed, or null for an unusable line. A
// sub-paisa figure rounds to no cents at all, so it can never
// print as a still-owed PKR 0.
function stillOwesLineCents(line) {
  if (!line || typeof line !== 'object' || Array.isArray(line)) return null;
  if (typeof line.stillOwed !== 'number' || !Number.isFinite(line.stillOwed)) return null;
  return Math.round(line.stillOwed * 100);
}
export function stillOwesLineText(line) {
  const cents = stillOwesLineCents(line);
  if (cents === null) return '';
  if (cents <= 0) return STILL_OWES_FULLY_PAID_TEXT;
  return `${STILL_OWES_STILL_OWED_TEXT} PKR ${formatStillOwesAmount(cents / 100)}`;
}

// The line markup: one prominent line, reusing the receipt card's
// own balance classes, so no new colour enters the stylesheet —
// red while something is still owed, green when fully paid.
export function stillOwesLineHtml(line) {
  const cents = stillOwesLineCents(line);
  if (cents === null) return '';
  if (cents <= 0) {
    // Polish 17 (Req 2 S1): the merged status row shows the settled line
    // as a "✓ Bill dues fully paid" pill next to the saved badge. The plain-text
    // line (stillOwesLineText) stays "Bill dues fully paid" for screen readers.
    return `<strong class="qc-meta-val zero-balance">✓ ${STILL_OWES_FULLY_PAID_TEXT}</strong>`;
  }
  return `<strong class="qc-meta-val has-balance">${STILL_OWES_STILL_OWED_TEXT} PKR ${formatStillOwesAmount(cents / 100)}</strong>`;
}
