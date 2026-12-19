// Quick Collect success screen with next steps (Plan 434): after a
// Quick Collect save, the screen shows what the customer still owes
// and when it is next due, beside the package success message — so
// the customer leaves knowing exactly what remains, and the operator
// is already ready for the next customer.
//
// QC receipt-modal overhaul (§4.3.1, §4.5.3): the panel itself is
// superseded — the merged Still-owed + Next-due row in the receipt
// card carries the figures, and the next-action row carries the
// collect-again handler. This module is KEPT: successNextStepsNextDueDate
// and successNextStepsChargesPending still compute the row's figures
// (called from renderActiveReceiptCard), and successNextStepsHtml /
// successNextStepsFromReceipt stay for their tests.
//
// This module shows ONLY. It records nothing new, changes no bill,
// payment, or customer record, and holds no store of its own: every
// figure comes from the receipt the save just issued and from the
// customer's own post-save record, supplied by the caller.
//
// Where each figure comes from, so the screen can never drift from
// the record:
//   - Amount paid: the receipt's own amount. On a split collection
//     the combined receipt's total received is the amount, never
//     one leg's amount alone.
//   - Still owed after this payment: the receipt's payable
//     remainder (the post-save total the save itself computed —
//     bill dues plus any ticket, boost, or manual baqaya still
//     pending). On a split collection the combined receipt's
//     balance due is the figure. The row labels what it counts
//     (Plan 526): "Still owed (incl. pending charges)" while
//     ticket or boost charges are still pending, plain "Still
//     owed" otherwise — so it can never read as contradicting
//     the still-owes line, which counts bill dues only. A
//     still-owed figure that cannot be worked out is never
//     guessed: there is no panel.
//   - Next due date: the caller-supplied fallback — the next bill
//     month's due date under the customer's own billing cycle
//     (Polish #22) — always. User decision 2026-11-12: the next
//     due date is the 5th of the next month after the bill month
//     just paid (a November payment shows 5 December), never the
//     earliest overdue date. An amount still owed is the Still-owed
//     figure, not a date: the overdue month's due date no longer
//     holds the line while the month is owed. When the caller
//     supplies no usable fallback, the line says so plainly instead
//     of guessing a date. The next bill genuinely falls due on the
//     fallback date, so it is a computed date, never an invented
//     bill. (The balance reply keeps its own rule — the earliest
//     open-balance date — this change is the success card only.)
//   - Fully paid: still owed of zero or less reads "Fully paid".
//     A fully paid customer has no open bill, so the next-due
//     line reads the fallback — the next bill month's due date
//     under the customer's own cycle — because the next bill has
//     not been issued yet and this screen never invents one.
//   - Collect again: a plain action that reopens the payment form
//     for the same customer. The button only asks for the form;
//     the wiring opens it, and nothing is recorded by the tap.
//
// The module is standalone: it reads no storage, no clock, and no
// page, takes no other module, and never mutates an input. All
// user text is escaped before it reaches HTML.

const SUCCESS_NEXT_STEPS_DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/;

const SUCCESS_NEXT_STEPS_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const SUCCESS_NEXT_STEPS_FULLY_PAID_TEXT = 'Fully paid';
export const SUCCESS_NEXT_STEPS_STILL_OWED_TEXT = 'Still owed';
export const SUCCESS_NEXT_STEPS_STILL_OWED_CHARGES_TEXT = 'Still owed (incl. pending charges)';
export const SUCCESS_NEXT_STEPS_NO_DUE_DATE_TEXT = 'Next due date not recorded';
export const SUCCESS_NEXT_STEPS_COLLECT_AGAIN_TEXT = 'Collect again — full dues';
export const SUCCESS_NEXT_STEPS_HEADING_TEXT = 'What is next';

function foldDigitsText(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

function text(value) {
  return typeof value === 'string' ? foldDigitsText(value).replace(/\s+/g, ' ').trim() : '';
}

const SUCCESS_PLACEHOLDERS = new Set(['-', '—', '–', 'n/a', 'na', 'unknown', 'null', 'undefined', 'false', 'none']);
function cleanName(value) {
  const clean = text(value);
  return SUCCESS_PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}

// A plain number only: a finite number, or a digit-folded plain
// numeric string (commas allowed). Hex, exponent, arrays and
// booleans are never a figure.
function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const clean = foldDigitsText(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
}

function canonicalDate(value) {
  if (typeof value !== 'string') return null;
  const clean = foldDigitsText(value).trim();
  return successNextStepsIsStrictDate(clean) ? clean.slice(0, 10) : null;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function daysInMonth(year, month) {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return SUCCESS_NEXT_STEPS_DAYS_IN_MONTH[month - 1];
}

// A strict calendar day (YYYY-MM-DD, leap-aware). Anything else has
// no usable date, so there is no next due date.
export function successNextStepsIsStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = SUCCESS_NEXT_STEPS_DATE_RE.exec(foldDigitsText(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return day >= 1 && day <= daysInMonth(year, month);
}

// A figure counts as cents only when it is a finite number: null,
// undefined, an empty string, or a boolean is "not a number", never
// zero — a null figure must never invent a zero-cent amount, and a
// boolean must never read as one cent. (Same defensive rule as the
// overpayment choice.)
export function successNextStepsFigureCents(value) {
  const num = plainNumber(value);
  if (num === null || Math.abs(num) > Number.MAX_SAFE_INTEGER / 100) return null;
  return Math.round(num * 100);
}

// Format an amount the way the app shows money (min-0 decimals).
export function formatSuccessNextStepsAmount(amount) {
  const num = plainNumber(amount) ?? 0;
  return (num === 0 ? 0 : num).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// The next due date for the success card: the caller-supplied
// fallback — the next bill month's due date under the customer's own
// billing cycle (Polish #22) — always. User decision 2026-11-12: the
// next due date is the 5th of the next month after the bill month
// just paid, never the earliest overdue date, so an open balance on
// the month just paid (or an older month) no longer holds the line
// at that month's due date; the amount still owed is the Still-owed
// figure. The customer and allocations arguments are accepted (the
// call site passes the post-save record) but deliberately not read:
// the date no longer comes from the ledger. An unusable fallback
// (missing, or not a strict calendar day) means no date, never a
// guessed date.
export function successNextStepsNextDueDate(customer, allocations, fallbackDueDate = null) {
  if (!customer || typeof customer !== 'object') return null;
  const customerId = typeof customer.id === 'number' && Number.isFinite(customer.id) ? String(customer.id) : text(customer.id);
  if (!customerId || SUCCESS_PLACEHOLDERS.has(customerId.toLowerCase())) return null;
  return canonicalDate(fallbackDueDate);
}

// Whether ticket or boost charges are still pending after this
// payment, read off the issued receipt's own pending fields (Rs):
// the receipt stamps ticketChargesPending and addonChargesPending
// at the save. Manual baqaya is dues, not a charge, so it never
// counts here. On a split collection the top-level receipt is the
// leg receipt, which carries the same pending fields, so the flag
// reads the same way on both success paths. A missing or
// non-numeric field is not pending — never a guessed flag.
export function successNextStepsChargesPending(receipt) {
  if (!receipt || typeof receipt !== 'object') return false;
  const sources = [receipt];
  if (receipt.splitTender && typeof receipt.splitTender === 'object') sources.push(receipt.splitTender);
  for (const source of sources) {
    for (const field of ['ticketChargesPending', 'addonChargesPending']) {
      const value = source[field];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) return true;
    }
  }
  return false;
}

// Build one next-steps panel from the receipt the save just issued
// plus the next due date the caller worked out from the customer's
// post-save record. Null when the amount paid or the still-owed
// figure cannot be worked out — a panel with a guessed figure is
// worse than no panel. A split collection reads its combined
// receipt: total received for the amount paid, balance due for the
// still-owed figure.
export function successNextStepsFromReceipt(receipt, nextDueDate) {
  if (!receipt || typeof receipt !== 'object') return null;
  const split = receipt.splitTender && typeof receipt.splitTender === 'object' ? receipt.splitTender : null;
  const firstCents = (values) => {
    for (const value of values) {
      const cents = successNextStepsFigureCents(value);
      if (cents !== null) return cents;
    }
    return null;
  };
  const amountCents = firstCents(split ? [split.totalReceived] : [receipt.amount]);
  const splitOwed = split ? plainNumber(split.balanceDueCents) : null;
  const stillOwedCents = split && splitOwed !== null && Math.abs(splitOwed) <= Number.MAX_SAFE_INTEGER
    ? Math.round(splitOwed)
    : firstCents([receipt.payableRemaining, receipt.newTotalDues, receipt.newBalanceDue]);
  if (amountCents === null || amountCents <= 0) return null;
  if (stillOwedCents === null) return null;
  const dueDate = canonicalDate(nextDueDate);
  const rawNumber = plainNumber(receipt.customerNumber);
  return {
    customerName: cleanName(receipt.customerName),
    customerNumber: rawNumber !== null && Number.isInteger(rawNumber) && rawNumber >= 0 ? rawNumber : null,
    amountPaidCents: amountCents,
    amountPaid: amountCents / 100,
    stillOwedCents,
    stillOwed: stillOwedCents / 100,
    chargesPending: successNextStepsChargesPending(receipt),
    nextDueDate: dueDate,
    fullyPaid: stillOwedCents <= 0,
  };
}

// The panel as one plain-text line, for the screen-reader
// announcement and for tests: amount paid, still owed (or fully
// paid), and the next due date (or that none is recorded). The
// still-owed part names the pending charges when any are pending
// (Plan 526), so the line cannot be misread as bill dues alone.
function flagTrue(value) {
  return value === true || value === 1 || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
}

export function successNextStepsLineText(nextSteps) {
  if (!nextSteps || typeof nextSteps !== 'object') return '';
  const amountPaid = plainNumber(nextSteps.amountPaid);
  const stillOwed = plainNumber(nextSteps.stillOwed);
  if (amountPaid === null || stillOwed === null) return '';
  const paid = `Paid PKR ${formatSuccessNextStepsAmount(amountPaid)}`;
  const owedLabel = flagTrue(nextSteps.chargesPending)
    ? SUCCESS_NEXT_STEPS_STILL_OWED_CHARGES_TEXT
    : SUCCESS_NEXT_STEPS_STILL_OWED_TEXT;
  const owed = stillOwed <= 0
    ? SUCCESS_NEXT_STEPS_FULLY_PAID_TEXT
    : `${owedLabel} PKR ${formatSuccessNextStepsAmount(stillOwed)}`;
  const dueDate = canonicalDate(nextSteps.nextDueDate);
  const due = dueDate
    ? `Next due ${dueDate}`
    : SUCCESS_NEXT_STEPS_NO_DUE_DATE_TEXT;
  return `${paid} · ${owed} · ${due}`;
}

// The panel markup: amount paid, still owed after this payment (or
// "Fully paid"), next due date, and a Collect again button that
// reopens the payment form for the same customer. All user text is
// escaped. The button carries only a data hook — the wiring owns
// what the tap does — and the panel reuses the receipt card's own
// row classes, so no new colour enters the stylesheet.
export function successNextStepsHtml(nextSteps) {
  if (!nextSteps || typeof nextSteps !== 'object') return '';
  const amountPaid = plainNumber(nextSteps.amountPaid);
  const stillOwed = plainNumber(nextSteps.stillOwed);
  if (amountPaid === null || stillOwed === null) return '';
  const cleanCustomerName = cleanName(nextSteps.customerName);
  const rawNumber = plainNumber(nextSteps.customerNumber);
  const customerNumber = rawNumber !== null && Number.isInteger(rawNumber) && rawNumber >= 0 ? rawNumber : null;
  const name = cleanCustomerName
    ? ` · ${escapeHtml(cleanCustomerName)}${customerNumber !== null ? ` (#${escapeHtml(String(customerNumber))})` : ''}`
    : '';
  const owedLabel = flagTrue(nextSteps.chargesPending)
    ? SUCCESS_NEXT_STEPS_STILL_OWED_CHARGES_TEXT
    : SUCCESS_NEXT_STEPS_STILL_OWED_TEXT;
  const dueDate = canonicalDate(nextSteps.nextDueDate);
  const owedRow = stillOwed <= 0
    ? `<div class="qc-receipt-item"><span class="qc-meta-label">Still owed</span><strong class="qc-meta-val zero-balance">${escapeHtml(SUCCESS_NEXT_STEPS_FULLY_PAID_TEXT)}</strong></div>`
    : `<div class="qc-receipt-item"><span class="qc-meta-label">${escapeHtml(owedLabel)}</span><strong class="qc-meta-val has-balance">PKR ${escapeHtml(formatSuccessNextStepsAmount(stillOwed))}</strong></div>`;
  const dueRow = dueDate
    ? `<div class="qc-receipt-item"><span class="qc-meta-label">Next due date</span><strong class="qc-meta-val">${escapeHtml(dueDate)}</strong></div>`
    : `<div class="qc-receipt-item"><span class="qc-meta-label">Next due date</span><strong class="qc-meta-val">${escapeHtml(SUCCESS_NEXT_STEPS_NO_DUE_DATE_TEXT)}</strong></div>`;
  return `<div class="qc-receipt-card sns-next-steps" role="region" aria-label="What is next">
      <div class="qc-receipt-item"><span class="qc-meta-label">Amount paid</span><strong class="qc-meta-val">PKR ${escapeHtml(formatSuccessNextStepsAmount(amountPaid))}</strong></div>
      ${owedRow}
      ${dueRow}
      <div class="qc-receipt-item full-width"><span class="qc-meta-label">${escapeHtml(SUCCESS_NEXT_STEPS_HEADING_TEXT)}${name}</span><button type="button" class="secondary-button sns-collect-again" data-sns-collect-again>${escapeHtml(SUCCESS_NEXT_STEPS_COLLECT_AGAIN_TEXT)}</button></div>
    </div>`;
}
