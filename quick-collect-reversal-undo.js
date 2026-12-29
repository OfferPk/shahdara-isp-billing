// Quick Collect reversal undo (Plan 435): one undo action on the
// success screen, available for sixty seconds after saving, which
// reverses that payment through the reversal link and returns to
// the entry form. It undoes only that one payment and only within
// the window; it never deletes any bill, payment, or customer
// record — the original stays visible with its reversal, and the
// pair together nets to zero.
//
// This is NOT the five-second undo that deletes a just-made
// payment: that undo removes the record (and reopens any ticket
// charges, waived late fee, or promise it touched), while this one
// records a normal negative entry linked by reference, so the
// original is never edited or deleted. The two undos coexist on
// the success screen; each clears the other when it runs, so a
// payment can never be both deleted and reversed.
//
// The window is a pure comparison: the caller supplies both the
// instant the payment was saved and the instant of the check, so
// this module never reads the clock. A split collection records
// two legs of its own, so it never arms this undo — reversing one
// leg alone would leave half a collection standing. A payment
// that settled ticket or boost charges, waived a late fee, or
// touched a promise is not offered this undo either: the reversal
// moves money only, and those side effects stay as they are —
// the five-second undo, which restores them, is the path for
// those. The caller decides that from the receipt and the saved
// payment record; this module only checks the figures it is
// given.
//
// Pure and import-free: no storage, no page, no network, no other
// module, no clock. Inputs are never mutated.

export const QUICK_COLLECT_REVERSAL_UNDO_WINDOW_MS = 60000;
export const QUICK_COLLECT_REVERSAL_UNDO_REASON = 'Undone within sixty seconds';

const QUICK_COLLECT_REVERSAL_UNDO_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isQuickCollectReversalUndoLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function quickCollectReversalUndoIsStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = QUICK_COLLECT_REVERSAL_UNDO_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isQuickCollectReversalUndoLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

/**
 * True only while the sixty-second window is open: both instants
 * finite numbers, the check at or after the save, and no more than
 * sixty seconds between them. Exactly sixty seconds still counts;
 * sixty seconds and one millisecond does not. A check before the
 * save (a clock moved backwards) never counts, and a null, empty,
 * boolean, or string instant is never read as a number.
 */
export function quickCollectReversalUndoAllowed(savedAtMs, nowMs) {
  if (typeof savedAtMs !== 'number' || typeof nowMs !== 'number') return false;
  if (!Number.isFinite(savedAtMs) || !Number.isFinite(nowMs)) return false;
  if (nowMs < savedAtMs) return false;
  return nowMs - savedAtMs <= QUICK_COLLECT_REVERSAL_UNDO_WINDOW_MS;
}

/**
 * Whole seconds left in the window (60 down to 0), for the live
 * countdown label. Zero when the window is closed or the instants
 * are unusable — never a negative number, never a guess.
 */
export function quickCollectReversalUndoSecondsLeft(savedAtMs, nowMs) {
  if (!quickCollectReversalUndoAllowed(savedAtMs, nowMs)) return 0;
  return Math.max(0, Math.min(60, Math.ceil((savedAtMs + QUICK_COLLECT_REVERSAL_UNDO_WINDOW_MS - nowMs) / 1000)));
}

/** The button label for the seconds left: plain words, never a guess. */
export function quickCollectReversalUndoButtonText(secondsLeft) {
  if (typeof secondsLeft !== 'number') {
    return '↩ Undo by reversal — original stays visible';
  }
  const left = secondsLeft;
  if (Number.isFinite(left) && left >= 1 && left <= 60) return `↩ Undo by reversal — original stays visible (${Math.floor(left)}s)`;
  return '↩ Undo by reversal — original stays visible';
}

const REVERSAL_BIDI = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
// Urdu placeholder/flag spellings name the same empty/gone state as
// their English twins; trailing punctuation never rescues them.
const REVERSAL_PLACEHOLDERS = new Set(['', '—', '–', '-', 'n/a', 'na', 'null', 'undefined', 'none', 'not set',
  'unknown', 'tbd', 'نامعلوم', 'کوئی نہیں', 'درج نہیں', 'خالی', 'معلوم نہیں', 'not recorded']);
function cleanQuickCollectReversalUndoText(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(REVERSAL_BIDI, '').replace(/[\u00AD\u061C\u0640\u180E]/g, '')
      .replace(/[\r\n\u2028\u2029]+/g, ' ').trim().replace(/\s+/g, ' ')
    : '';
}
function reversalFoldKey(value) {
  return cleanQuickCollectReversalUndoText(value).toLowerCase()
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/\u0647/g, '\u06c1').replace(/\u0629/g, '\u06c1').replace(/\u0649/g, '\u06cc')
    .replace(/[.!؟?،,؛;:۔]+$/u, '').trim();
}
function reversalIsPlaceholder(value) {
  const key = reversalFoldKey(value);
  if (REVERSAL_PLACEHOLDERS.has(key)) return true;
  const parts = key.split(/\s+\/\s+|\s*\|\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => REVERSAL_PLACEHOLDERS.has(part));
}
function reversalFlagTrue(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', 'y', 'voided', 'void', 'archived', 'deleted', 'cancelled', 'canceled',
      'ہاں', 'منسوخ', 'حذف'].includes(reversalFoldKey(value));
}
function reversalSafeGet(object, key) {
  try { return { ok: true, value: object?.[key] }; } catch { return { ok: false, value: undefined }; }
}
function reversalFoldDigits(text) {
  return text.normalize('NFKC').replace(/(\d)\ufe0f?\u20e3/g, '$1')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.codePointAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.codePointAt(0) - 0x09E6))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10));
}
// A slash/dot spelling of the same calendar day normalises to the
// strict shape; an impossible day stays refused.
function reversalNormaliseDate(value) {
  const text = reversalFoldDigits(cleanQuickCollectReversalUndoText(value));
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(text);
  if (!match) return '';
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  return quickCollectReversalUndoIsStrictDate(iso) ? iso : '';
}
function reversalCapText(text, cap) {
  let out = text.slice(0, cap);
  if (/[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1);
  return out.trim();
}

/**
 * True only for a plain single payment: no settled ticket charges,
 * no settled boost charges, no waived late fee, no promise touched.
 * A payment that did more than move money is not offered this
 * undo — its side effects would stay behind while the money came
 * back. Missing lists read as none; a damaged (non-array) list
 * reads as not plain, never as empty.
 */
export function quickCollectReversalUndoIsPlainPayment(facts = {}) {
  if (facts === null || facts === undefined) facts = {};
  if (typeof facts !== 'object' || Array.isArray(facts)) return false;
  const ticketCharges = reversalSafeGet(facts, 'ticketCharges').value
    ?? reversalSafeGet(facts, 'ticket_charges').value;
  const addonCharges = reversalSafeGet(facts, 'addonCharges').value
    ?? reversalSafeGet(facts, 'addon_charges').value;
  // Batch 20: a manual-baqaya settlement is a side effect too — the
  // reversal moves money only and would leave the baqaya entries
  // settled by cash that came back. Same for a package follow: the
  // auto-package rollback stamp means the payment repriced the
  // customer, and a money-only reversal would leave the new package
  // standing. Both keep the five-second undo, which restores them.
  const manualBaqayaSettlements = reversalSafeGet(facts, 'manualBaqayaSettlements').value
    ?? reversalSafeGet(facts, 'manual_baqaya_settlements').value;
  for (const key of ['hasWaiver', 'has_waiver', 'hasWaadaStamp', 'has_waada_stamp',
    'hasManualBaqaya', 'has_manual_baqaya', 'hasPackageRollback', 'has_package_rollback']) {
    const got = reversalSafeGet(facts, key);
    if (!got.ok) return false;
    const flag = got.value;
    if (typeof flag === 'string'
      && ['false', 'no', 'n', '0', '', 'نہیں', 'نہ'].includes(reversalFoldKey(flag))) continue;
    if (flag) return false;
  }
  for (const list of [ticketCharges, addonCharges, manualBaqayaSettlements]) {
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list)) return false;
    const real = list.filter((entry) => entry !== null && entry !== undefined && entry !== false
      && entry !== 0 && !(typeof entry === 'string'
        && (reversalIsPlaceholder(entry) || entry.trim() === '0')));
    if (real.length > 0) return false;
  }
  return true;
}

/**
 * The fields for the reversing entry, ready for the payment
 * recorder: the same date, the negative of the original amount,
 * the original method, and the link naming the original. Null
 * when the original cannot be reversed — no usable id, no finite
 * positive numeric amount (a null, empty, boolean, or string
 * amount is never read as a number, and never as zero), an amount
 * that is not clean to two decimals, no usable method, no strict
 * date, or a cleared waada (the original auto-cleared the
 * customer's promise, and a money-only reversal would leave that
 * promise cleared with no payment behind it — the five-second
 * undo restores it instead). The reason caps at 200 chars; a
 * missing reason reads as the plain default, never as an invented
 * detail.
 */
export function quickCollectReversalUndoFields(payment, options = {}) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return null;
  if (!options || typeof options !== 'object' || Array.isArray(options)) return null;
  // Never reverse a voided/archived row or a row that is itself a
  // reversal — that would double-reverse money already undone. An
  // unreadable gone-state is unknown, never guessed live.
  for (const key of ['voided', 'deleted', 'archived', 'isReversal', 'cancelled', 'canceled',
    'isVoided', 'void', 'isDeleted', 'isArchived', 'isCancelled', 'isCanceled', 'is_reversal']) {
    const got = reversalSafeGet(payment, key);
    if (!got.ok || reversalFlagTrue(got.value)) return null;
  }
  for (const key of ['status', 'state']) {
    const statusGot = reversalSafeGet(payment, key);
    if (!statusGot.ok) return null;
    const status = reversalFoldKey(statusGot.value);
    if (['void', 'voided', 'deleted', 'archived', 'cancelled', 'canceled', 'منسوخ', 'حذف'].includes(status)) return null;
  }
  const linkGot = reversalSafeGet(payment, 'reversalLink');
  if (!linkGot.ok) return null;
  if (linkGot.value && typeof linkGot.value === 'object') {
    // A placeholder link names no original, so it is no link at all;
    // a stored reference is read as stored, never invented.
    const linkedId = cleanQuickCollectReversalUndoText(reversalSafeGet(linkGot.value, 'reversesPaymentId').value)
      || cleanQuickCollectReversalUndoText(reversalSafeGet(linkGot.value, 'reverses_payment_id').value);
    if (linkedId && !reversalIsPlaceholder(linkedId)) return null;
    if (!linkedId && Object.keys(linkGot.value).length > 0
      && reversalSafeGet(linkGot.value, 'reversesPaymentId').ok
      && reversalSafeGet(linkGot.value, 'reversesPaymentId').value !== undefined) return null;
  }
  const reversesId = cleanQuickCollectReversalUndoText(reversalSafeGet(payment, 'reversesPaymentId').value)
    || cleanQuickCollectReversalUndoText(reversalSafeGet(payment, 'reverses_payment_id').value);
  if (reversesId && !reversalIsPlaceholder(reversesId)) return null;
  let id = '';
  for (const idKey of ['id', 'payment_id', 'paymentId']) {
    id = cleanQuickCollectReversalUndoText(reversalSafeGet(payment, idKey).value);
    if (id && !reversalIsPlaceholder(id)) break;
  }
  if (!id || reversalIsPlaceholder(id)) return null;
  // Money fields are read separately: a damaged rupee amount falls
  // back to the stored cents field, while a plain string amount
  // with no cents field stays refused exactly as before.
  const amountGot = reversalSafeGet(payment, 'amount');
  let cents = null;
  if (amountGot.ok && typeof amountGot.value === 'number' && Number.isFinite(amountGot.value) && amountGot.value > 0) {
    const rounded = Math.round(amountGot.value * 100);
    if (Number.isSafeInteger(rounded) && rounded > 0 && rounded / 100 === amountGot.value) cents = rounded;
  }
  if (cents === null && !(amountGot.ok && typeof amountGot.value === 'string'
    && /^\d+(?:\.\d+)?$/.test(amountGot.value.trim()))) {
    for (const centsKey of ['amountCents', 'amount_cents']) {
      const centsGot = reversalSafeGet(payment, centsKey);
      const rawCents = centsGot.ok ? centsGot.value : undefined;
      const centsText = typeof rawCents === 'string' ? reversalFoldDigits(rawCents.trim()) : '';
      const centsFigure = typeof rawCents === 'number' ? rawCents
        : /^\d+$/.test(centsText) ? Number(centsText) : null;
      if (centsFigure !== null && Number.isSafeInteger(centsFigure) && centsFigure > 0) { cents = centsFigure; break; }
    }
  }
  if (cents === null) return null;
  let method = '';
  for (const methodKey of ['method', 'payment_method', 'paymentMethod']) {
    const methodGot = reversalSafeGet(payment, methodKey);
    method = methodGot.ok
      ? reversalCapText(cleanQuickCollectReversalUndoText(methodGot.value), 80) : '';
    if (method && !reversalIsPlaceholder(method)) break;
  }
  if (!method || reversalIsPlaceholder(method)) return null;
  const methodKey = reversalFoldKey(method);
  if (methodKey === 'نقد' || methodKey === 'نقدی' || methodKey === 'cash') method = 'Cash';
  else if (methodKey === 'ایزی پیسہ' || methodKey === 'easypaisa') method = 'Easypaisa';
  else if (methodKey === 'جاز کیش' || methodKey === 'jazzcash') method = 'JazzCash';
  const date = reversalNormaliseDate(reversalSafeGet(options, 'date').value)
    || reversalNormaliseDate(reversalSafeGet(options, 'reversalDate').value)
    || reversalNormaliseDate(reversalSafeGet(options, 'reversal_date').value);
  if (!date) return null;
  // Sharafat 3: a payment that cleared a waada is never reversed —
  // only a stamp with a usable (strict) promise date counts, so a
  // damaged stamp holding no restorable promise never blocks a
  // reversal. This module stays import-free, so the stamp is read
  // inline here, mirroring voidPayment's own stamp check.
  let clearedValue;
  try { clearedValue = payment.clearedWaada; } catch { clearedValue = undefined; }
  if (!clearedValue || typeof clearedValue !== 'object') {
    try { clearedValue = payment.cleared_waada; } catch { clearedValue = undefined; }
  }
  const clearedStamp = clearedValue && typeof clearedValue === 'object'
    ? clearedValue
    : null;
  if (clearedStamp && typeof clearedStamp.promiseDate === 'string'
    && quickCollectReversalUndoIsStrictDate(clearedStamp.promiseDate.trim())) return null;
  if (clearedStamp && reversalNormaliseDate(reversalSafeGet(clearedStamp, 'promiseDate').value)) return null;
  if (clearedStamp && reversalNormaliseDate(reversalSafeGet(clearedStamp, 'promise_date').value)) return null;
  const rawReason = cleanQuickCollectReversalUndoText(reversalSafeGet(options, 'reason').value)
    || cleanQuickCollectReversalUndoText(reversalSafeGet(options, 'reversalReason').value)
    || cleanQuickCollectReversalUndoText(reversalSafeGet(options, 'note').value);
  const reason = (reversalIsPlaceholder(rawReason)
    ? '' : reversalCapText(rawReason, 200)) || QUICK_COLLECT_REVERSAL_UNDO_REASON;
  return {
    date,
    amount: -cents / 100,
    method,
    reversalLink: {
      reversesPaymentId: id,
      reason,
      date,
    },
  };
}
