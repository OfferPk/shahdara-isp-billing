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
const DATE_TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?([Zz]|[+-]\d{2}:?\d{2})?$/;
const MONTH_NAME_DAY_FIRST_RE = /^(\d{1,2})[ -]([A-Za-z]{3,9})[ -](\d{4})$/;
const MONTH_NAME_MONTH_FIRST_RE = /^([A-Za-z]{3,9}) (\d{1,2}),? (\d{4})$/;
const URDU_MONTH_NAME_RE = /^(\d{1,2}) ([\u0600-\u06ff]+) (\d{4})$/;
const ENGLISH_MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10,
  october: 10, nov: 11, november: 11, dec: 12, december: 12
};
const URDU_MONTHS = {
  '\u062c\u0646\u0648\u0631\u06cc': 1, '\u0641\u0631\u0648\u0631\u06cc': 2,
  '\u0645\u0627\u0631\u0686': 3, '\u0627\u067e\u0631\u06cc\u0644': 4,
  '\u0645\u0626\u06cc': 5, '\u062c\u0648\u0646': 6,
  '\u062c\u0648\u0644\u0627\u0626\u06cc': 7, '\u0627\u06af\u0633\u062a': 8,
  '\u0633\u062a\u0645\u0628\u0631': 9, '\u0627\u06a9\u062a\u0648\u0628\u0631': 10,
  '\u0646\u0648\u0645\u0628\u0631': 11, '\u062f\u0633\u0645\u0628\u0631': 12
};
// Digit blocks that fold to ASCII: Extended Arabic-Indic (Urdu/Persian),
// Arabic-Indic, Devanagari, Bengali, Gurmukhi (Punjabi), Gujarati, Oriya,
// Tamil, Telugu, Kannada and Malayalam.
const DIGIT_BLOCKS = [0x6f0, 0x660, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
function foldDigits(text) {
  let out = text;
  for (const base of DIGIT_BLOCKS) {
    out = out.replace(new RegExp('[\\u' + base.toString(16).padStart(4, '0') + '-\\u' + (base + 9).toString(16).padStart(4, '0') + ']', 'g'),
      (d) => String(d.charCodeAt(0) - base));
  }
  return out;
}
function canonicalYmd(year, month, day) {
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;
}

/**
 * Canonical 'YYYY-MM-DD' or null: Urdu/Arabic/fullwidth digits fold to
 * ASCII, stray whitespace and zero-width/bidi marks are stripped, and
 * the day must really exist on the calendar (2026-02-30 never does).
 * Component math, not Date parsing, so years 0000-0099 stay themselves.
 */
function canonicalPaymentDateKey(value) {
  if (typeof value !== 'string' || value.length > 256) return null;
  let s = foldDigits(value.normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufe00-\ufe0f\ufeff]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-'))
    .trim();
  // Paste cleanup, repeated so wrappers, a trailing PKT label and
  // sentence punctuation can stack: '[2026-12-18].', '2026-12-18 (PKT)'.
  for (let i = 0; i < 4; i++) {
    const before = s;
    s = s.replace(/\s*\(?PKT\)?$/i, '').trim();
    s = s.replace(/^[\[({<"'\u00ab](.*)[\])}>"'\u00bb]$/, '$1').trim();
    s = s.replace(/[.,;]+$/, '').trim();
    if (s === before) break;
  }
  s = s.replace(/\s*-\s*/g, '-');
  let m = DATE_KEY_RE.exec(s);
  if (m) return canonicalYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = DATE_TIME_RE.exec(s);
  if (m) {
    const hour = Number(m[4]); const minute = Number(m[5]);
    const second = m[6] === undefined ? 0 : Number(m[6]);
    if (hour > 23 || minute > 59 || second > 59) return null;
    const offset = m[7];
    if (offset && offset.toUpperCase() !== 'Z') {
      const digits = offset.slice(1).replace(':', '');
      if (Number(digits.slice(0, 2)) > 14 || Number(digits.slice(2)) > 59) return null;
    }
    return canonicalYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  m = MONTH_NAME_DAY_FIRST_RE.exec(s);
  if (m && ENGLISH_MONTHS[m[2].toLowerCase()]) {
    return canonicalYmd(Number(m[3]), ENGLISH_MONTHS[m[2].toLowerCase()], Number(m[1]));
  }
  m = MONTH_NAME_MONTH_FIRST_RE.exec(s);
  if (m && ENGLISH_MONTHS[m[1].toLowerCase()]) {
    return canonicalYmd(Number(m[3]), ENGLISH_MONTHS[m[1].toLowerCase()], Number(m[2]));
  }
  m = URDU_MONTH_NAME_RE.exec(s);
  if (m && URDU_MONTHS[m[2]]) {
    return canonicalYmd(Number(m[3]), URDU_MONTHS[m[2]], Number(m[1]));
  }
  return null;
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
  const year = date.getUTCFullYear();
  // Before year 0000 (or after 9999) there is no YYYY-MM-DD key: the
  // chip target is null, never a malformed '-001-12-31' for the input.
  if (year < 0 || year > 9999) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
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

const URDU_CHIP_LABELS = {
  '\u0622\u062c': 'today',
  '\u06af\u0632\u0634\u062a\u06c1 \u06a9\u0644': 'yesterday',
  '\u067e\u0686\u06be\u0644\u0627 \u062f\u0646': 'yesterday',
  '\u067e\u0686\u06be\u0644\u06d2 \u0645\u06c1\u06cc\u0646\u06d2 \u06a9\u0627 \u0622\u062e\u0631\u06cc \u062f\u0646': 'prevmonthend',
  '\u0627\u067e\u0646\u06cc \u062a\u0627\u0631\u06cc\u062e': 'custom',
  '\u06a9\u0633\u0679\u0645': 'custom'
};
const CHIP_CONFUSABLES = {
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p',
  '\u0441': 'c', '\u0443': 'y', '\u0445': 'x', '\u0456': 'i',
  '\u0458': 'j', '\u0455': 's', '\u04bb': 'h', '\u0501': 'd',
  '\u03b1': 'a', '\u03b5': 'e', '\u03b9': 'i', '\u03ba': 'k',
  '\u03bc': 'm', '\u03bd': 'v', '\u03bf': 'o', '\u03c1': 'p',
  '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x', '\u03c9': 'w'
};
const CHIP_ALIASES = {
  previousmonthend: 'prevmonthend',
  lastmonthend: 'prevmonthend',
  customdate: 'custom'
};
function foldChipName(chip) {
  if (typeof chip !== 'string' || chip.length > 256) return '';
  const raw = chip.normalize('NFKC');
  // A chip name never carries a digit: 'today2' is junk, not today.
  if (/\d/.test(foldDigits(raw))) return '';
  const urdu = raw
    .replace(/[\u0640\u064b-\u0652\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/[\u0629\u0647]/g, '\u06c1')
    .replace(/\s+/g, ' ').trim();
  if (URDU_CHIP_LABELS[urdu]) return URDU_CHIP_LABELS[urdu];
  const latin = raw.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u03b1-\u03c9\u0430-\u0455\u04bb\u0501]/g, (c) => CHIP_CONFUSABLES[c] || c)
    .replace(/[^a-z]/g, '');
  return CHIP_ALIASES[latin] || latin;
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
  const name = foldChipName(chip);
  // Custom never invents a date and does not need today: the operator's
  // own valid date stands even if the today string is damaged.
  if (name === 'custom') return canonicalPaymentDateKey(customDate);
  const targets = paymentDateChipTargets(todayStr);
  if (!targets) return null;
  if (name === 'today') return targets.today;
  if (name === 'yesterday') return targets.yesterday;
  if (name === 'prevmonthend') return targets.prevMonthEnd;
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
