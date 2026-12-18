/**
 * backdated-payment-helper.js — SISP-161: Backdated Receipt paymentDate
 * Chips (Today / Yesterday / Prev Month End) & Month Attribution Guard.
 *
 * Late-entered shop or night collections belong to the day the money was
 * actually received, not the day the operator got around to typing them
 * in. Every month-attribution surface in the app (Roznamcha drawer and
 * month-end cash, Owner Khata, P&L paymentEntries, daily closing) already
 * keys off `payment.date`, so the whole feature is a 1-tap date-entry
 * affordance on the Quick Collect sheet: the chips only set the existing
 * #quickCollectDateInput value, and the chosen date flows through the
 * EXISTING recorder path (executeQuickCollection -> core addPayment)
 * unchanged. Bill-month allocation is deliberately untouched — allocations
 * key off the bill month, never the payment date.
 *
 * The future-date guard itself already lives at the recorder:
 * core validatePayment refuses `date > dateKey(referenceDate)` (the PKT
 * calendar day of the entry moment) with 'Payment date cannot be in the
 * future.' — this module only mirrors that rule for the sheet's inline
 * pre-check so the operator gets the localized message before submit.
 *
 * Pure functions only: the "today" input is a PKT 'YYYY-MM-DD' string
 * (getPakistanLocalDate in nav-quick-collect.js), so chip math is plain
 * calendar arithmetic and unit-testable with an injectable today. The
 * shape mirrors the SISP-3 precedent, computeWaadaChipDate in
 * waada-queue.js.
 *
 * Imported only by nav-quick-collect.js (itself an existing build entry),
 * so this module stays inside the existing chunk graph and the dist
 * bundle count is unchanged (perf budget #219).
 */

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Canonical 'YYYY-MM-DD' or null: Urdu/Arabic/fullwidth digits fold to
 * ASCII, stray whitespace and zero-width/bidi marks are stripped, and
 * the day must really exist on the calendar (2026-02-30 never does).
 * Component math, not Date parsing, so years 0000-0099 stay themselves.
 */
function canonicalPaymentDateKey(value) {
  if (typeof value !== 'string') return null;
  const s = value.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .trim();
  const m = DATE_KEY_RE.exec(s);
  if (!m) return null;
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? s : null;
}

/** Strict 'YYYY-MM-DD' that is also a real calendar date. */
export function isValidPaymentDateKey(value) {
  return canonicalPaymentDateKey(value) !== null;
}

function utcDate(year, month, day) {
  // setUTCFullYear, never Date.UTC: Date.UTC maps years 0-99 to 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function dateKeyFromUtc(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * The three chip target dates for a given PKT today.
 * - yesterday: today - 1 calendar day (month/year boundaries handled by
 *   UTC date arithmetic: 2026-01-01 -> 2025-12-31).
 * - prevMonthEnd: the last calendar day of the previous month, computed
 *   as "day 0 of the current month" (2026-03-01 -> 2026-02-28;
 *   2024-03-01 -> 2024-02-29).
 * Returns null when todayStr is not a valid date key. The today field
 * is the canonical key, whatever script the caller typed it in.
 */
export function paymentDateChipTargets(todayStr) {
  const todayKey = canonicalPaymentDateKey(todayStr);
  if (!todayKey) return null;
  const [year, month, day] = todayKey.split('-').map(Number);
  const yesterday = utcDate(year, month, day);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return {
    today: todayKey,
    yesterday: dateKeyFromUtc(yesterday),
    prevMonthEnd: dateKeyFromUtc(utcDate(year, month, 0))
  };
}

function foldChipName(chip) {
  return typeof chip === 'string'
    ? chip.normalize('NFKC').replace(/[^a-zA-Z]/g, '').toLowerCase()
    : '';
}

/**
 * Resolve a chip tap to the payment date it selects.
 * chip: 'today' | 'yesterday' | 'prev-month-end' | 'custom' (case,
 * separator and fullwidth variants fold to the same chip).
 * 'custom' returns the operator's own typed date, canonicalized —
 * the chip itself never invents a date. Anything unknown/invalid
 * returns null.
 */
export function computePaymentDateChip(chip, todayStr, customDate = null) {
  const targets = paymentDateChipTargets(todayStr);
  if (!targets) return null;
  const name = foldChipName(chip);
  if (name === 'today') return targets.today;
  if (name === 'yesterday') return targets.yesterday;
  if (name === 'prevmonthend') return targets.prevMonthEnd;
  if (name === 'custom') return canonicalPaymentDateKey(customDate);
  return null;
}

/**
 * Plan 544: the reverse of computePaymentDateChip — which chip, if any,
 * describes a date already sitting in the input. 'today' / 'yesterday' /
 * 'prev-month-end' in that order, then 'custom' for any other valid
 * date; an empty or invalid date matches no chip (null). On the 1st of
 * a month yesterday and prev-month-end are the same day, and
 * 'yesterday' wins — it is the more recent description. Uses the same
 * targets the taps use, so a lit chip can never disagree with what
 * tapping it would set.
 */
export function paymentDateChipForDate(dateStr, todayStr) {
  const dateKey = canonicalPaymentDateKey(dateStr);
  if (!dateKey) return null;
  const targets = paymentDateChipTargets(todayStr);
  if (!targets) return null;
  if (dateKey === targets.today) return 'today';
  if (dateKey === targets.yesterday) return 'yesterday';
  if (dateKey === targets.prevMonthEnd) return 'prev-month-end';
  return 'custom';
}

/**
 * The month-attribution guard, mirrored for UI pre-checks: a payment date
 * after the PKT entry day is refused (core validatePayment enforces the
 * same rule at record time). String comparison is exact for canonical
 * 'YYYY-MM-DD' keys. Invalid inputs are not "future" — the recorder's own
 * date validation reports those.
 */
export function isFuturePaymentDate(dateStr, todayStr) {
  const dateKey = canonicalPaymentDateKey(dateStr);
  const todayKey = canonicalPaymentDateKey(todayStr);
  if (!dateKey || !todayKey) return false;
  return dateKey > todayKey;
}
