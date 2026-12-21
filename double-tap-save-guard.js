/**
 * double-tap-save-guard.js — Plan 437: Quick Collect double-tap save guard.
 *
 * Problem: an impatient double-tap on Save can record the same quick
 * payment twice, because nothing stops the second tap while the first
 * save is still running.
 *
 * This module is the guard's whole rule, as pure state: one in-flight
 * save at a time. The controller arms it at the top of the submit
 * handler and clears it when the save settles, so a second tap for the
 * same payment is ignored while the first is still running, and a
 * second, separate payment after the first completes still works
 * normally. The guard never records, deletes, or changes any bill,
 * payment, or customer record by itself — it only answers "may this
 * save start now".
 *
 * How it differs from the five-minute duplicate detector that already
 * exists: that detector compares a NEW payment against payments
 * already on the ledger and asks the operator before recording a
 * likely duplicate. It cannot see a second tap that lands while the
 * first save is still running, because the first payment is not on the
 * ledger yet. This guard covers exactly that window — the save in
 * progress — and the two work together, neither replacing the other.
 *
 * The key names the payment being saved (customer, amount, method,
 * bill month, date), so a test can prove the refused second tap was
 * for the SAME payment. While a save is in flight every further start
 * is refused, whatever its key — the form cannot start a second
 * payment until the first one settles. The key is still recorded, so
 * the in-flight payment is inspectable, never anonymous.
 *
 * Amounts follow the defensive rule: a null, undefined, empty, or
 * boolean figure is "not a number", never zero — it reads as the
 * literal part 'none' in the key, so two taps with the same unusable
 * figure still share one key and the second is still refused.
 *
 * No store: the guard lives in the controller's closure for one
 * opening only. No clock: the guard is a flag, not a timer — callers
 * supply nothing time-based and this module never reads the clock.
 */

function guardFold(value) {
  return String(value).replace(/[۰-۹٠-٩０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

const GUARD_PLACEHOLDERS = new Set(['', 'null', 'undefined', 'n/a', 'na', '-', '--', '.', 'none', 'unknown']);
function guardSafe(source, prop) {
  try { return source[prop]; } catch { return undefined; }
}
function guardCents(value) {
  let num = null;
  if (typeof value === 'number') num = value;
  else if (typeof value === 'bigint') num = Number(value);
  else if (typeof value === 'string') {
    const text = guardFold(value).trim()
      .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr)$/i, '')
      .replace(/\u066c/g, '').replace(/\u066b/g, '.').replace(/[,\s]/g, '');
    if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return null;
    num = Number(text);
  } else return null;
  if (!Number.isFinite(num) || Math.abs(num) > 1e12) return null;
  const cents = Math.round(num * 100);
  return Math.abs(num * 100 - cents) > 1e-6 ? null : cents;
}

function guardPart(value) {
  if (value === null || value === undefined || typeof value === 'object' || typeof value === 'boolean') return '';
  const cleaned = guardFold(value).normalize('NFKC')
    .replace(/[\u0640\u064b-\u0652\u0670]/g, '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Placeholder spellings ('null', 'N/A', '-') name nobody: one empty part.
  return GUARD_PLACEHOLDERS.has(cleaned.toLowerCase()) ? '' : encodeURIComponent(cleaned);
}

function guardMethodPart(value) {
  return encodeURIComponent(decodeURIComponent(guardPart(value)).toLowerCase().replace(/[\s_-]+/g, ''));
}

function guardMonthPart(value) {
  const text = decodeURIComponent(guardPart(value));
  const m = text.match(/^(\d{4})[-/](\d{1,2})$/);
  if (!m) return encodeURIComponent(text);
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? `${m[1]}-${m[2].padStart(2, '0')}` : '';
}

function guardDatePart(value) {
  const text = decodeURIComponent(guardPart(value));
  const m = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!m) return encodeURIComponent(text);
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] || 0;
  return day >= 1 && day <= days
    ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
}

/**
 * A stable key identifying ONE save attempt: this customer, this
 * amount, this method, this bill month, this date. Two taps on Save
 * with the form untouched build the same key; any changed figure
 * builds a different one.
 */
export function doubleTapSaveGuardKey(input) {
  const source = input && typeof input === 'object' ? input : {};
  const cents = guardCents(guardSafe(source, 'amount'));
  const amountPart = cents === null ? 'none' : String(cents);
  return [
    guardPart(guardSafe(source, 'customerId')),
    amountPart,
    guardMethodPart(guardSafe(source, 'method')),
    guardMonthPart(guardSafe(source, 'month')),
    guardDatePart(guardSafe(source, 'date'))
  ].join('|');
}

/** A fresh guard: no save in flight. */
export function createDoubleTapSaveGuard() {
  return { saving: false, key: null };
}

/**
 * Try to start a save for `key`. Returns true and arms the guard when
 * no save is in flight; returns false and changes nothing when one
 * already is — the caller ignores the second tap.
 */
export function doubleTapSaveGuardTryStart(guard, key) {
  if (!guard || typeof guard !== 'object' || Array.isArray(guard)) return false;
  if (doubleTapSaveGuardIsSaving(guard)) return false;
  try {
    guard.saving = true;
    guard.key = typeof key === 'string' ? key : String(key ?? '');
  } catch {
    return false;
  }
  return guard.saving === true;
}

/** Clear the guard: the save has settled, the next save may start. */
export function doubleTapSaveGuardFinish(guard) {
  if (!guard || typeof guard !== 'object' || Array.isArray(guard)) return;
  try {
    guard.saving = false;
    guard.key = null;
  } catch { /* a frozen guard simply stays as it is */ }
}

/** True while a save started through this guard is still in flight. */
export function doubleTapSaveGuardIsSaving(guard) {
  if (!guard || typeof guard !== 'object' || Array.isArray(guard)) return false;
  let saving;
  try { saving = guard.saving; } catch { return true; }
  // A damaged numeric flag (1, from a restored sheet) still means a
  // save may be running: refuse until Finish clears it to a real false.
  // Text stays strict, as pinned: 'yes' is not a save in flight.
  return saving === true || saving === 1;
}

/**
 * The visible half of the guard: disable a save button while a save
 * is in progress, enable it again when the save settles. Null-safe —
 * a host page that predates the button simply has nothing to disable.
 */
export function doubleTapSaveGuardSetDisabled(button, disabled) {
  if (!button || typeof button !== 'object') return;
  try { button.disabled = Boolean(disabled); } catch { /* host button refused; never throw into a save */ }
  try {
    if (typeof button.setAttribute === 'function') button.setAttribute('aria-disabled', String(Boolean(disabled)));
  } catch { /* aria is a courtesy, not a save blocker */ }
}
