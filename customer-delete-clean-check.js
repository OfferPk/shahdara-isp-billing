// Customer delete clean check (Polish #10): the profile's Delete
// button removes a customer only when the money state is fully clean
// — no bills, no payments, no dues, no manual baqaya. Anything else
// is refused with the reason, so a customer who still has money on
// the account can never be deleted by mistake.
//
// The check reads the customer record only, plus two figures the
// caller supplies from the app's own canonical computations: the
// dues figure (open bill balances plus unpaid manual baqaya) and the
// unpaid manual baqaya in cents. It never changes a record, reads no
// storage, no clock, and no page, and holds no store of its own.
//
// Strictness is deliberate: a bill blocks even when it is fully paid,
// a payment blocks even when it was later voided, and a manual
// baqaya entry blocks even when it is fully settled — all of those
// are money history, and deleting the profile must never silently
// erase money history. A figure that cannot be worked out (dues
// null) also refuses: deletion never proceeds on a guessed figure.
//
// What deletion removes: only the customer record itself. The
// separate per-customer stores (wada records, emergency contacts,
// suspension records, notes, complaints) are not touched by the
// delete — their rows stay where they are, keyed by a customer id
// that no longer exists, and are only ever shown on that customer's
// own profile, so they become invisible. The safety snapshot taken
// before deleting still holds the full customer record for restore.

/** A figure counts as cents only when it is a finite number: null, undefined, an empty string, or a boolean is "not a number", never zero. A figure past the safe-integer range cannot be held exactly, so it is unknown, never a rounded guess. */
export function customerDeleteFigureCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  return Number.isSafeInteger(rounded) ? rounded : null;
}

/** Format a rupee amount the way the app shows money (min-0 decimals). A figure that is not a finite number reads as unknown, never as invented money. */
export function formatCustomerDeleteAmount(rupees) {
  if (typeof rupees !== 'number' || !Number.isFinite(rupees)) return 'PKR —';
  // Negative zero is zero money, never 'PKR -0'; a figure past the
  // safe-integer range cannot be named exactly, so it is unknown.
  // A figure that rounds to zero paisa is zero money, never 'PKR -0'.
  if (Math.abs(rupees) < 0.005) return 'PKR 0';
  if (Math.abs(rupees) > Number.MAX_SAFE_INTEGER) return 'PKR —';
  return `PKR ${rupees.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

const DELETE_INVISIBLE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const deleteSafeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };

function deleteCheckIdText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  // Fullwidth letters fold too: Ｂ1 is bill B1, not a second bill.
  return value.normalize('NFKC').replace(DELETE_INVISIBLE_RE, '').trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
}

function isDeleteCheckRecord(item) {
  return Boolean(item) && typeof item === 'object' && !Array.isArray(item);
}

/**
 * The records in a list, each id once: the same bill, payment or
 * baqaya row imported twice under a case/padding/Urdu-digit id
 * spelling is one piece of money history in the refusal count.
 * Rows with no id cannot be told apart, so each still counts.
 */
const DELETE_PLACEHOLDER_IDS = new Set(['', 'na', 'null', 'none', 'nil', 'unknown', 'undefined', 'false', 'notset', 'tbd', 'pending', 'notapplicable', '?']);
function deleteCheckIdKey(value) {
  const id = deleteCheckIdText(value);
  const folded = id.toLowerCase().replace(/[\s./_-]+/g, '');
  if (DELETE_PLACEHOLDER_IDS.has(folded)) return '';
  // A zero id names no record: it can never be the clean customer,
  // and zero-id money rows cannot be told apart, so each counts.
  if (/^0+$/.test(id)) return '';
  return /^\d+$/.test(id) ? id.replace(/^0+(?=\d)/, '') : id.toLowerCase();
}
function deleteCheckRecords(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!isDeleteCheckRecord(item)) continue;
    const key = deleteCheckIdKey(deleteSafeGet(item, 'id'));
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(item);
  }
  return out;
}

// A list that is present but not a list of records (corrupt import or
// restore) is unreadable, never empty: deletion must not proceed on a
// shape the check could not read. A missing list still reads as empty.
function deleteCheckListUnreadable(list) {
  if (list === undefined) return false;
  if (!Array.isArray(list)) return true;
  return list.some((item) => !isDeleteCheckRecord(item));
}

/**
 * Whether the customer's profile may be deleted, and why not.
 *
 * @param {Object} customer - the customer record ({ bills, manualBaqaya }).
 * @param {Object} figures - { duesCents, baqayaOutstandingCents } in whole
 *   cents, from the caller's own canonical computations; null when a
 *   figure could not be worked out.
 * @returns {Object} { clean, billCount, paymentCount, baqayaEntryCount,
 *   baqayaOutstandingCents, duesCents, reasons } where reasons is a
 *   list of 'has-bills' | 'has-payments' | 'has-dues' | 'has-baqaya' |
 *   'dues-unknown' | 'baqaya-unknown' | 'record-unreadable'.
 */
export function customerDeleteCleanCheck(customer, figures = {}) {
  const duesCents = customerDeleteFigureCents(deleteSafeGet(figures, 'duesCents'));
  const baqayaOutstandingCents = customerDeleteFigureCents(deleteSafeGet(figures, 'baqayaOutstandingCents'));
  // No usable record, no usable id: the account cannot be checked, so
  // it is never clean — deletion never proceeds on a record that
  // could not be read.
  const customerId = deleteCheckIdKey(deleteSafeGet(customer, 'id'));
  if (!customer || typeof customer !== 'object' || Array.isArray(customer) || !customerId) {
    return { clean: false, billCount: 0, paymentCount: 0, baqayaEntryCount: 0, baqayaOutstandingCents, duesCents, reasons: ['dues-unknown'] };
  }
  const customerBills = deleteSafeGet(customer, 'bills');
  const customerBaqaya = deleteSafeGet(customer, 'manualBaqaya');
  const rawBills = Array.isArray(customerBills)
    ? customerBills.filter(isDeleteCheckRecord) : [];
  const bills = deleteCheckRecords(customerBills);
  const billCount = bills.length;
  let unreadable = deleteCheckListUnreadable(customerBills)
    || deleteCheckListUnreadable(customerBaqaya);
  // A row whose id cannot even be read is unreadable money history:
  // deletion never proceeds past it.
  const hasUnreadableId = list => Array.isArray(list) && list.some(item => {
    if (!isDeleteCheckRecord(item)) return false;
    try { void item.id; return false; } catch { return true; }
  });
  if (hasUnreadableId(customerBills) || hasUnreadableId(customerBaqaya)) unreadable = true;
  for (const bill of rawBills) {
    if (deleteCheckListUnreadable(deleteSafeGet(bill, 'payments'))) unreadable = true;
    if (hasUnreadableId(deleteSafeGet(bill, 'payments'))) unreadable = true;
  }
  // Payments are read from every bill copy, keyed per bill: a
  // duplicate bill copy carrying an extra payment must not hide
  // that payment, and the same payment id on two different bills
  // is two pieces of money history, not one.
  const paymentCount = (() => {
    const seen = new Set();
    let count = 0;
    rawBills.forEach((bill, billIndex) => {
      const billKey = deleteCheckIdKey(deleteSafeGet(bill, 'id')) || `#${billIndex}`;
      const billPayments = deleteSafeGet(bill, 'payments');
      for (const payment of (Array.isArray(billPayments) ? billPayments : [])) {
        if (!isDeleteCheckRecord(payment)) continue;
        const paymentKey = deleteCheckIdKey(deleteSafeGet(payment, 'id'));
        if (paymentKey) {
          const key = `${billKey}|${paymentKey}`;
          if (seen.has(key)) continue;
          seen.add(key);
        }
        count += 1;
      }
    });
    return count;
  })();
  const baqayaEntryCount = deleteCheckRecords(customerBaqaya).length;
  const reasons = [];
  if (unreadable) reasons.push('record-unreadable');
  if (billCount > 0) reasons.push('has-bills');
  if (paymentCount > 0) reasons.push('has-payments');
  // A negative figure is advance/credit money still on the account,
  // not a clean zero: deleting would silently erase it.
  // A nonzero figure under half a cent rounds to zero cents, but
  // money still sits on the account; rounding must not clean it.
  const duesRaw = deleteSafeGet(figures, 'duesCents');
  const baqayaRaw = deleteSafeGet(figures, 'baqayaOutstandingCents');
  const duesRawNonzero = typeof duesRaw === 'number'
    && Number.isFinite(duesRaw) && duesRaw !== 0;
  const baqayaRawNonzero = typeof baqayaRaw === 'number'
    && Number.isFinite(baqayaRaw) && baqayaRaw !== 0;
  if (duesCents === null) reasons.push('dues-unknown');
  else if (duesCents !== 0 || duesRawNonzero) reasons.push('has-dues');
  if (baqayaOutstandingCents === null) reasons.push('baqaya-unknown');
  if (baqayaEntryCount > 0 || baqayaRawNonzero
    || (baqayaOutstandingCents !== null && baqayaOutstandingCents !== 0)) reasons.push('has-baqaya');
  return {
    clean: reasons.length === 0,
    billCount,
    paymentCount,
    baqayaEntryCount,
    baqayaOutstandingCents,
    duesCents,
    reasons,
  };
}

function deleteCheckCountText(count, singular, plural) {
  return `${count.toLocaleString('en-PK')} ${count === 1 ? singular : plural}`;
}

function deleteCheckJoinList(parts) {
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * The refusal message for a customer who may not be deleted: what is
 * still on the account, and what to do instead. Plain English, no
 * customer name in it — the caller puts the customer in the toast
 * title. Never invents a figure: when the dues figure could not be
 * worked out, it says so instead of naming an amount.
 */
export function customerDeleteRefusalText(check) {
  if (!check || typeof check !== 'object') {
    return 'Cannot delete this profile — the account could not be checked. Clear the account first, or archive the profile instead.';
  }
  const rawReasons = deleteSafeGet(check, 'reasons');
  const reasons = Array.isArray(rawReasons)
    ? rawReasons.filter((reason) => typeof reason === 'string') : [];
  const saneCount = (value) => (typeof value === 'number' && Number.isFinite(value)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value))) : 0);
  // Cents read through the same figure gate as the check itself:
  // fractional cents round to whole cents and an unsafe figure is
  // unknown, never a rounded guess named as money due.
  const saneCents = (value) => customerDeleteFigureCents(value);
  const billCount = saneCount(deleteSafeGet(check, 'billCount'));
  const paymentCount = saneCount(deleteSafeGet(check, 'paymentCount'));
  const baqayaEntryCount = saneCount(deleteSafeGet(check, 'baqayaEntryCount'));
  const duesCents = saneCents(deleteSafeGet(check, 'duesCents'));
  const baqayaOutstandingCents = saneCents(deleteSafeGet(check, 'baqayaOutstandingCents'));
  if (reasons.includes('record-unreadable') && billCount === 0 && paymentCount === 0 && baqayaEntryCount === 0) {
    return 'Cannot delete this profile — part of the account record could not be read. Clear the account first, or archive the profile instead.';
  }
  if ((reasons.includes('dues-unknown') || reasons.includes('baqaya-unknown')) && billCount === 0 && paymentCount === 0 && baqayaEntryCount === 0) {
    return 'Cannot delete this profile — the amount still due could not be worked out. Clear the account first, or archive the profile instead.';
  }
  const parts = [];
  if (billCount > 0) parts.push(`${deleteCheckCountText(billCount, 'bill', 'bills')} recorded`);
  if (paymentCount > 0) parts.push(`${deleteCheckCountText(paymentCount, 'payment', 'payments')} recorded`);
  if (baqayaEntryCount > 0) parts.push(`${deleteCheckCountText(baqayaEntryCount, 'manual baqaya entry', 'manual baqaya entries')} recorded`);
  let text = 'Cannot delete this profile';
  let named = parts.length > 0;
  if (parts.length > 0) text += ` — ${deleteCheckJoinList(parts)}`;
  if (duesCents !== null && duesCents > 0) {
    text += ` and ${formatCustomerDeleteAmount(duesCents / 100)} is still due`;
    named = true;
  } else if (duesCents !== null && duesCents < 0) {
    text += ` and ${formatCustomerDeleteAmount(-duesCents / 100)} advance is still on the account`;
    named = true;
  } else if (reasons.includes('dues-unknown')) {
    text += ' and the amount still due could not be worked out';
    named = true;
  } else if (reasons.includes('has-dues')) {
    text += ' and money is still due on the account';
    named = true;
  }
  // Baqaya money with no entry counted, baqaya advance beside an
  // entry, and an unknown baqaya figure must still be named — the
  // baqaya unknown beside a dues unknown too, never hidden by it.
  if (baqayaOutstandingCents !== null && baqayaOutstandingCents !== 0
    && (baqayaEntryCount === 0 || baqayaOutstandingCents < 0)) {
    text += ` and ${formatCustomerDeleteAmount(Math.abs(baqayaOutstandingCents) / 100)} manual baqaya is still on the account`;
    named = true;
  }
  if (reasons.includes('has-baqaya') && baqayaEntryCount === 0
    && !(baqayaOutstandingCents !== null && baqayaOutstandingCents !== 0)) {
    text += ' and manual baqaya is still on the account';
    named = true;
  }
  if (reasons.includes('baqaya-unknown')) {
    text += ' and the manual baqaya amount could not be worked out';
    named = true;
  }
  if (reasons.includes('record-unreadable')) {
    text += ' and part of the account record could not be read';
    named = true;
  }
  if (!named) {
    return 'Cannot delete this profile — the account could not be checked. Clear the account first, or archive the profile instead.';
  }
  return `${text}. Clear the account first, or archive the profile instead.`;
}
