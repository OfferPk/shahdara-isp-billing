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
  'نامعلوم', 'n.a', 'معلوم نہیں', 'not recorded',
]);
function cleanStillOwesText(value) {
  if (typeof value === 'string') {
    // NFKC folds fullwidth spellings; tatweel, isolates, the Arabic
    // letter mark and soft hyphens are ride-alongs, never letters.
    return value.normalize('NFKC')
      .replace(/[\u00AD\u061C\u0640\u180E\u2066-\u2069]/g, '')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}
function canonicalStillOwesId(value) {
  const text = foldStillOwesDigits(cleanStillOwesText(value)).replace(/^[#\uFF03]/, '');
  if (STILL_OWES_PLACEHOLDERS.has(stillOwesFoldKey(text))) return '';
  // A compound placeholder id is still no identity, never a line.
  const parts = text.toLowerCase().split(/\s+\/\s+|\s*\|\s*/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => STILL_OWES_PLACEHOLDERS.has(part))) return '';
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, '') : text;
}
function stillOwesFlagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const text = cleanStillOwesText(value).toLowerCase().replace(/[!.,؟۔:]+$/, '');
    return ['true', 'yes', 'y', '1', 'archived', 'deleted', 'ہاں'].includes(text);
  }
  return false;
}
function stillOwesStatusGone(value) {
  if (typeof value !== 'string') return false;
  const text = cleanStillOwesText(value).toLowerCase().replace(/[!.,؟۔:]+$/, '');
  return ['void', 'voided', 'cancelled', 'canceled', 'deleted', 'archived', 'منسوخ', 'حذف'].includes(stillOwesFoldKey(text));
}
function stillOwesArchived(customer) {
  // A gone customer (archived/deleted, however disguised) gets no
  // line; an unreadable field throws to the caller, which stays
  // silent rather than guessing the customer is live.
  if (['archived', 'deleted', 'cancelled', 'canceled', 'isArchived', 'isDeleted',
    'isCancelled', 'isCanceled', 'isVoided', 'voided', 'void']
    .some((key) => stillOwesFlagOn(customer?.[key]))) return true;
  return stillOwesStatusGone(customer?.status) || stillOwesStatusGone(customer?.state);
}
function stillOwesBillVoided(bill) {
  if (['voided', 'cancelled', 'canceled', 'deleted', 'isVoided', 'void',
    'isDeleted', 'isArchived', 'archived']
    .some((key) => stillOwesFlagOn(bill?.[key]))) return true;
  return stillOwesStatusGone(bill?.status);
}
function foldStillOwesDigits(text) {
  return text.normalize('NFKC').replace(/(\d)\ufe0f?\u20e3/g, '$1')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.codePointAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.codePointAt(0) - 0x09E6))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10))
    .replace(/\u066B/g, '.');
}
function stillOwesFoldKey(value) {
  return cleanStillOwesText(value).toLowerCase()
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/\u0647/g, '\u06c1').replace(/\u0629/g, '\u06c1').replace(/\u0649/g, '\u06cc');
}
// A typed rupee figure (Rs:/روپے, ہزار/لاکھ word, grouped or plain,
// local digits) reads whole; a damaged figure is no figure.
function stillOwesTypedRupees(value) {
  if (typeof value !== 'string') return null;
  let text = foldStillOwesDigits(cleanStillOwesText(value)).replace(/\s+/g, ' ');
  text = text.replace(/^(?:rs\.?\s*:?|pkr(?:\s*\/-)?\s*:?|rupees?\s*:?|روپے|روپیہ|روپيہ)\s*:?\s*/i, '');
  text = text.replace(/\s*(?:rs\.?|pkr|rupees?|روپے|روپیہ|روپيہ)(?:\s*[:۔.]|\s*\/-)?$/i, '').trim();
  const word = /^(ڈیڑھ|ڈھائی|\d{1,3}(?:[ ,]\d{3})+|\d+(?:\.\d{1,2})?)\s*(lakhs?|lacs?|لاکھ|لاكھ|thousands?|hazar|ہزار|هزار|سو)$/i.exec(text);
  if (word) {
    const baseFigure = word[1] === 'ڈیڑھ' ? 1.5 : word[1] === 'ڈھائی' ? 2.5 : Number(word[1].replace(/[ ,]/g, ''));
    return baseFigure * (/lakh|lac|لاکھ|لاكھ/i.test(word[2]) ? 100000 : word[2] === 'سو' ? 100 : 1000);
  }
  if (/^(\d{1,3}( \d{3})+|\d{1,2}( \d{2})* \d{3})(\.\d{1,2})?$/.test(text)) {
    return Number(text.replace(/ /g, ''));
  }
  if (!/^(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(text)) return null;
  return Number(text.replace(/,/g, ''));
}
// The canonical YYYY-MM of a bill month, or '' when it is not a
// real month: Urdu/fullwidth digits and stray spaces fold, a
// year-0000 month is no bill month at all.
function canonicalStillOwesMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = foldStillOwesDigits(cleanStillOwesText(value)).replace(/\s+/g, '')
    .replace(/^(\d{4})[/.](\d{2})$/, '$1-$2');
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
  // Paisa-exact and capped at the same nine-digit ceiling as the
  // cents figure: an absurd amount prints zero, never a fantasy.
  // A plain typed figure (Urdu/fullwidth digits) prints the same;
  // a grouped or exponent spelling prints zero, never a guess.
  let figure = amount;
  if (typeof amount === 'string') {
    const text = foldStillOwesDigits(cleanStillOwesText(amount));
    figure = text.includes(',') || /^\d+ \d/.test(text) ? null : stillOwesTypedRupees(amount);
  }
  const usable = typeof figure === 'number' && Number.isFinite(figure)
    && figure >= 0 && figure <= STILL_OWES_MAX_CENTS / 100;
  const n = usable ? Math.round(figure * 100) / 100 : 0;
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
 * @param {string} [currentMonth] - Batch27: the current YYYY-MM.
 *   When given, bills after it are future bills, not dues owed
 *   today, and stay out of the line (due-now ek qaida har satah).
 *   Omitted keeps the old all-open-bills figure exactly.
 * @returns {number|null} whole cents of dues left, or null.
 */
export function stillOwesCents(customer, allocations, manualBaqayaCents, currentMonth) {
  const dueNowThrough = canonicalStillOwesMonth(currentMonth);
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
    for (const idKey of ['id', 'customer_id', 'customerId']) {
      try { customerId = canonicalStillOwesId(customer[idKey]); } catch { customerId = ''; }
      if (customerId) break;
    }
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
  // One damaged bill row (an unreadable field or element) skips
  // that row only; the readable bills still make the line.
  for (let i = 0; i < bills.length; i += 1) {
    try {
      const bill = bills[i];
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      if (stillOwesBillVoided(bill)) continue;
      let month = '';
      for (const monthKey of ['month', 'bill_month', 'billingMonth', 'billing_month']) {
        try { month = canonicalStillOwesMonth(bill[monthKey]); } catch { month = ''; }
        if (month) break;
      }
      // Batch27: a future bill is named on its own receipt line,
      // never counted as still owed today.
      if (month && (!dueNowThrough || month <= dueNowThrough)) months.push(month);
    } catch { /* skip this bill row only */ }
  }
  months.sort((a, b) => a.localeCompare(b));
  const seenMonths = new Set();
  for (const month of months) {
    // A duplicated bill row for one month is one month's balance,
    // never twice the dues — folded spellings included.
    if (seenMonths.has(month)) continue;
    seenMonths.add(month);
    let balanceCents = null;
    let summary;
    try {
      summary = forMonth(customerId, month);
    } catch {
      return null;
    }
    // Money fields are read separately: a damaged or throwing
    // cents field falls back to the rupees field, never silence
    // for the whole line. A string cents figure stays unusable
    // exactly as pinned when no rupees field is present.
    let centsThrew = false;
    for (const centsKey of ['balanceDueCents', 'balance_due_cents']) {
      try {
        balanceCents = stillOwesFigureCents(summary?.[centsKey]);
      } catch {
        balanceCents = null;
        if (centsKey === 'balanceDueCents') centsThrew = true;
      }
      if (balanceCents !== null) break;
    }
    if (balanceCents === null) {
      for (const rupeesKey of ['balanceDue', 'balance_due']) {
        try {
          const rupees = summary?.[rupeesKey];
          const figure = typeof rupees === 'number' ? rupees : stillOwesTypedRupees(rupees);
          if (typeof figure === 'number' && Number.isFinite(figure)
            && Math.abs(figure * 100 - Math.round(figure * 100)) < 1e-9) {
            balanceCents = stillOwesFigureCents(Math.round(figure * 100));
          }
        } catch {
          balanceCents = null;
        }
        if (balanceCents !== null) break;
      }
      // A throwing cents field with no usable rupees field stays
      // silent for the whole line, exactly as pinned.
      if (balanceCents === null && centsThrew) return null;
    }
    if (balanceCents === null || balanceCents <= 0) continue;
    totalCents += balanceCents;
    // A total past the ceiling is a damaged record: stay silent
    // instead of printing an absurd balance as agreed dues.
    if (totalCents > STILL_OWES_MAX_CENTS) return null;
  }
  // A stored baqaya cents figure written as plain digits (local
  // digits included) reads the same; grouped/damaged stays unusable.
  const baqayaText = typeof manualBaqayaCents === 'string'
    ? foldStillOwesDigits(cleanStillOwesText(manualBaqayaCents)) : '';
  const baqayaCents = stillOwesFigureCents(typeof manualBaqayaCents === 'string'
    ? (/^-?\d+$/.test(baqayaText) ? Number(baqayaText) : null)
    : manualBaqayaCents);
  if (baqayaCents !== null && baqayaCents > 0) totalCents += baqayaCents;
  if (totalCents > STILL_OWES_MAX_CENTS) return null;
  return Math.max(0, totalCents);
}

/**
 * One still-owes line from the customer's post-save record, or null
 * when the figure cannot be worked out. A still-owed figure of zero
 * or less reads fully paid: the next bill has not been issued yet,
 * and this line never invents one.
 */
export function stillOwesLine(customer, allocations, manualBaqayaCents, currentMonth) {
  const cents = stillOwesCents(customer, allocations, manualBaqayaCents, currentMonth);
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
  let stillOwed;
  try { stillOwed = line.stillOwed; } catch { stillOwed = undefined; }
  if (stillOwed === undefined) {
    try { stillOwed = line.still_owed; } catch { stillOwed = undefined; }
  }
  if (typeof stillOwed === 'number' && Number.isFinite(stillOwed)) {
    // A forged absurd figure is no line at all, never a printed one.
    if (Math.abs(stillOwed) > STILL_OWES_MAX_CENTS / 100) return null;
    return Math.round(stillOwed * 100);
  }
  // The cents field is read separately: a missing or damaged rupee
  // field falls back to the stored cents figure, never a guess.
  // A string rupee figure stays unusable exactly as pinned.
  if (stillOwed !== undefined) return null;
  let cents = null;
  for (const centsKey of ['stillOwedCents', 'still_owed_cents']) {
    let raw;
    try { raw = line[centsKey]; } catch { raw = undefined; }
    if (typeof raw === 'string') {
      const text = foldStillOwesDigits(cleanStillOwesText(raw));
      raw = /^-?\d+$/.test(text) ? Number(text) : null;
    }
    cents = stillOwesFigureCents(raw);
    if (cents !== null) break;
  }
  return cents;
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
