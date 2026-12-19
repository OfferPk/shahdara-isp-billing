/* Profile "Clear dues" (2026-11-10): one green button per profile that
 * pays the customer's FULL due in one Cash payment. "Due" is the
 * payableTotal from getCustomerPaymentDefaults — open bills PLUS
 * pending ticket charges, add-on (boost) charges and unpaid manual
 * baqaya — never just the profile's displayed outstanding (bills +
 * baqaya only). The confirm dialog therefore shows the total with a
 * breakdown, and the result line shows the honest remainder the
 * receipt reports: a bill priced between the check and the record can
 * leave a small remainder, and a non-finite remainder is reported as
 * unclear rather than guessed. Pure and import-free: no storage, no
 * DOM, no network, no other module. Inputs are never mutated. */

const CLEAR_DUES_PLACEHOLDERS = new Set([
  '', 'not set', 'n/a', 'na', 'null', 'undefined', '-', '--', 'none',
  'unknown', 'nil',
]);

function foldClearDuesDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return String(code - 0xff10);
  });
}

function cleanClearDuesText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isClearDuesPlaceholder(value) {
  return CLEAR_DUES_PLACEHOLDERS.has(cleanClearDuesText(value).toLowerCase());
}

function safeClearDuesGet(object, key) {
  try {
    return object?.[key];
  } catch {
    return undefined;
  }
}

// Plain money only: a boolean, array, object, junk suffix, or
// non-finite figure is never rupees. Urdu/Arabic/fullwidth digits
// and grouped commas fold. Returns null when not plain money.
function plainClearDuesMoney(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const folded = foldClearDuesDigits(value.trim());
  if (/^-?\d+(\.\d+)?$/.test(folded)) return Number(folded);
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)) {
    return Number(folded.replace(/,/g, ''));
  }
  return null;
}

function clearDuesMoneyField(value) {
  const number = plainClearDuesMoney(value);
  return number !== null && number > 0 ? number : 0;
}

function clearDuesMoneyFn(formatAmount) {
  const fallback = (value) => `PKR ${Number(value || 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  if (typeof formatAmount !== 'function') return fallback;
  return (value) => {
    let rendered;
    try {
      rendered = formatAmount(value);
    } catch {
      return fallback(value);
    }
    const cleaned = cleanClearDuesText(
      typeof rendered === 'string' ? rendered : '',
    );
    return cleaned && !isClearDuesPlaceholder(cleaned)
      ? cleaned
      : fallback(value);
  };
}

export function buildClearDuesConfirm(defaults, options = {}) {
  const opts = options && typeof options === 'object' && !Array.isArray(options)
    ? options
    : {};
  const money = clearDuesMoneyFn(safeClearDuesGet(opts, 'formatAmount'));
  const source = defaults && typeof defaults === 'object' && !Array.isArray(defaults)
    ? defaults
    : {};
  const totalDues = clearDuesMoneyField(safeClearDuesGet(source, 'totalDues'));
  const ticketChargesPending = clearDuesMoneyField(safeClearDuesGet(source, 'ticketChargesPending'));
  const addonChargesPending = clearDuesMoneyField(safeClearDuesGet(source, 'addonChargesPending'));
  const manualBaqayaPending = clearDuesMoneyField(safeClearDuesGet(source, 'manualBaqayaPending'));
  const breakdownTotal = totalDues + ticketChargesPending
    + addonChargesPending + manualBaqayaPending;
  // The Pay figure never undercuts its own breakdown: a missing,
  // zero, or damaged payable total falls back to the breakdown sum,
  // while a larger payable (charges beyond the lines) is kept.
  const payableTotal = Math.max(
    clearDuesMoneyField(safeClearDuesGet(source, 'payableTotal')),
    breakdownTotal,
  );
  const lines = [];
  if (totalDues > 0) lines.push(`Bills: ${money(totalDues)}`);
  if (ticketChargesPending > 0) lines.push(`Ticket charges: ${money(ticketChargesPending)}`);
  if (addonChargesPending > 0) lines.push(`Add-on charges: ${money(addonChargesPending)}`);
  if (manualBaqayaPending > 0) lines.push(`Additional (baqaya): ${money(manualBaqayaPending)}`);
  lines.push(`Total due: ${money(payableTotal)}`);
  const subjectParts = [];
  const rawNumber = safeClearDuesGet(source, 'customerNumber');
  const foldedNumber = typeof rawNumber === 'number' && Number.isFinite(rawNumber)
    ? String(Math.trunc(rawNumber))
    : foldClearDuesDigits(cleanClearDuesText(rawNumber));
  if (/^\d+$/.test(foldedNumber) && Number(foldedNumber) > 0) {
    subjectParts.push(`#${Number(foldedNumber)}`);
  }
  const name = cleanClearDuesText(safeClearDuesGet(source, 'name'));
  if (name && !isClearDuesPlaceholder(name)) subjectParts.push(name);
  const rawTitle = cleanClearDuesText(safeClearDuesGet(opts, 'title'));
  return {
    title: rawTitle && !isClearDuesPlaceholder(rawTitle) ? rawTitle : 'Clear dues',
    subject: subjectParts.join(' '),
    // The themed confirm dialog renders its message as flowing text
    // (no preserved line breaks), so the breakdown joins with middots
    // instead of newlines — the figures stay scannable in one paragraph.
    message: `${lines.join(' \u00b7 ')}. One Cash payment settles the full due, oldest months first.`,
    confirmLabel: `Pay ${money(payableTotal)}`
  };
}

/**
 * The honest remainder line for the result toast, from the receipt's
 * own payableRemaining (bills + ticket + add-on + baqaya still due
 * after the record). "Fully paid" only when the receipt says nothing
 * is left; a non-finite figure is never printed as a number.
 */
export function clearDuesRemainderLine(receipt, formatAmount) {
  const money = clearDuesMoneyFn(formatAmount);
  const source = receipt && typeof receipt === 'object' && !Array.isArray(receipt)
    ? receipt
    : {};
  const remaining = plainClearDuesMoney(
    safeClearDuesGet(source, 'payableRemaining'),
  );
  if (remaining === null) return 'Remainder unclear \u2014 check the ledger.';
  if (remaining > 0) {
    // Round up to the paisa so a tiny remainder never reads PKR 0.
    const shown = Math.ceil((remaining - 1e-9) * 100) / 100;
    return `Still owes ${money(shown)}.`;
  }
  return 'Fully paid.';
}
