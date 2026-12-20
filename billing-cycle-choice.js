// Plan 36 — Per-customer billing cycle and due-date choice.
//
// A billing-cycle record only: one due day per customer (for example the
// 1st or the 15th), with the date the choice changed. It is applied to
// bills raised after the change; past bills, existing due dates, payment
// totals and Waada promises are never rewritten by this module, and
// billing presentation (Plan P) is untouched.
//
// The app's shared rhythm is unchanged: a customer with no cycle record
// keeps the existing default — bills fall due on the 5th of the bill
// month, exactly as the auto-generator stamps them today. A cycle record
// only changes the due date of bills whose month is the change month or
// later; bills for earlier months keep whatever due date they already
// have (or the 5th default when they have none).
//
// The reminder queue (Plan 11) reads a bill's own dueDate, so a bill
// raised with a cycle due date is automatically reminded on the
// customer's own date — Plan 11 itself is neither duplicated nor
// rewritten here.
//
// Pure and import-free: every helper takes plain data and returns new
// data. The caller owns storage (the app keeps one record per customer
// in its own localStorage store); nothing here touches localStorage,
// a bill, a payment, or a Waada record.

/** The shared default: bills fall due on the 5th of the bill month. */
export const DEFAULT_BILL_DUE_DAY = 5;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DIGIT_FOLD = { '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9',
  '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9' };
const foldDigits = (value) => String(value).normalize('NFKC').replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_FOLD[ch] ?? ch);
const stripControls = (value) => String(value)
  .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u0640\u00AD]/g, '');
// A placeholder id is not a customer: a cycle recorded for "unknown"
// would silently move nobody's due date while looking saved.
const PLACEHOLDERS = new Set(['unknown', 'na', 'none', 'nil', 'tbd', 'notknown',
  'notavailable', 'missing', 'blank', 'نامعلوم', 'معلومنہیں', 'خالی', 'کوئینہیں']);
const isPlaceholder = (value) => {
  const compact = stripControls(foldDigits(text(value))).toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
  return compact === '' || PLACEHOLDERS.has(compact);
};
const safeGet = (obj, key) => { try { return obj[key]; } catch { return undefined; } };
const text = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return typeof value === 'string'
    ? stripControls(value).replace(/[\s\u00A0]+/g, ' ').trim() : '';
};
const idText = (value) => foldDigits(text(value));
const idKey = (value) => {
  const key = stripControls(idText(value)).toLowerCase().replace(/\s+/g, ' ');
  // A purely numeric id re-typed with leading zeros is the same customer;
  // the stored id itself is never rewritten.
  return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, '') : key;
};
// Urdu-digit / slash dates and months normalise to ASCII; years before
// 2000 are a typing slip, never a real billing choice.
const normalizeDate = (value) => {
  const str = foldDigits(text(value)).replace(/\//g, '-');
  const year = Number(str.slice(0, 4));
  if (!DATE_RE.test(str) || year < 2000 || year > 2100) return null;
  const parsed = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === str ? str : null;
};
const normalizeMonth = (value) => {
  const str = foldDigits(text(value)).replace(/\//g, '-');
  const year = Number(str.slice(0, 4));
  return MONTH_RE.test(str) && year >= 2000 && year <= 2100 ? str : null;
};

/** True only for a real calendar date (2026-02-30 is rejected, never guessed). */
export function isValidBillingCycleDate(value) {
  return normalizeDate(value) !== null;
}

export function isValidBillingCycleMonth(value) {
  return normalizeMonth(value) !== null;
}

/**
 * A due day is an integer day-of-month, 1–31. Numeric strings are
 * accepted ("15" → 15); anything else — 0, 32, fractions, blanks,
 * non-numeric text — is null, never silently clamped or rounded.
 */
export function normalizeBillingDueDay(value) {
  if (typeof value === 'number' && Number.isInteger(value)) {
    return value >= 1 && value <= 31 ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    // Urdu digits and an ordinal suffix ("15th") are the same due day;
    // hex ("0xf") and fractions are not a day anyone chose.
    const cleaned = foldDigits(stripControls(value)).trim().toLowerCase()
      .replace(/(?:st|nd|rd|th)$/, '');
    if (!/^\d+$/.test(cleaned)) return null;
    const num = Number(cleaned);
    if (num >= 1 && num <= 31) return num;
  }
  return null;
}

/**
 * One normalised cycle record, or null when it cannot be one: a missing
 * customer id or an invalid due day is rejected outright, never stored
 * half-formed. An invalid change date becomes null (the record then
 * applies to every bill month — the operator's current choice) rather
 * than a guessed date; a note is trimmed, never invented.
 */
export function normalizeBillingCycleChoice(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const customerId = stripControls(idText(safeGet(value, 'customerId')));
  const dueDay = normalizeBillingDueDay(safeGet(value, 'dueDay'));
  if (isPlaceholder(customerId) || dueDay === null) return null;
  const note = text(safeGet(value, 'note'));
  return {
    customerId,
    dueDay,
    changedAt: normalizeDate(safeGet(value, 'changedAt')),
    note: isPlaceholder(note) ? '' : note,
  };
}

/**
 * A caller-owned list, normalised: rejects dropped, one record per
 * customer with the last record winning, sorted by customer id so the
 * same input always yields the same list. Inputs are never mutated.
 */
export function normalizeBillingCycleChoices(list) {
  if (!Array.isArray(list)) return [];
  const byCustomer = new Map();
  for (const entry of list) {
    const choice = normalizeBillingCycleChoice(entry);
    // One record per customer even when the id was re-typed in another
    // case or with Urdu digits — last record still wins.
    if (choice) byCustomer.set(idKey(choice.customerId), choice);
  }
  return [...byCustomer.values()].sort((a, b) => (a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0));
}

export function findBillingCycleChoice(choices, customerId) {
  const id = idKey(customerId);
  if (!id) return null;
  return normalizeBillingCycleChoices(choices).find((choice) => idKey(choice.customerId) === id) ?? null;
}

/** Upsert: one record per customer, last write wins, inputs never mutated. */
export function upsertBillingCycleChoice(choices, choice) {
  const next = normalizeBillingCycleChoices(choices);
  const clean = normalizeBillingCycleChoice(choice);
  if (!clean) return next;
  return normalizeBillingCycleChoices([...next.filter((entry) => idKey(entry.customerId) !== idKey(clean.customerId)), clean]);
}

/** Remove a customer's record; an unknown id leaves the list unchanged. */
export function removeBillingCycleChoice(choices, customerId) {
  const id = idKey(customerId);
  const next = normalizeBillingCycleChoices(choices);
  if (!id) return next;
  return next.filter((entry) => idKey(entry.customerId) !== id);
}

/** Days in a bill month (leap-aware); null for an invalid month. */
export function daysInBillingMonth(month) {
  const cleanMonth = normalizeMonth(month);
  if (cleanMonth === null) return null;
  const [year, monthNumber] = cleanMonth.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

const padDay = (day) => String(day).padStart(2, '0');

/**
 * The due date a bill for `month` gets under `choice`: the due day,
 * clamped to the month's length (the 31st becomes the 28th/29th/30th in
 * a shorter month — never an invalid date). No choice means the shared
 * 5th default. An invalid month yields null, never a guessed date.
 */
export function dueDateForBillMonth(choice, month) {
  const cleanMonth = normalizeMonth(month);
  const days = daysInBillingMonth(cleanMonth);
  if (days === null) return null;
  const clean = normalizeBillingCycleChoice(choice);
  const day = clean ? Math.min(clean.dueDay, days) : DEFAULT_BILL_DUE_DAY;
  return `${cleanMonth}-${padDay(day)}`;
}

/**
 * The due date for one bill, honouring the change month:
 * - no cycle record → the bill's existing due date, or the 5th default;
 * - bill month before the change month → the bill's existing due date,
 *   or the 5th default (an earlier bill keeps its old date);
 * - bill month in or after the change month, or a record with no change
 *   date recorded → the cycle due date for that month.
 * Existing bills are therefore never repriced by this helper; only a
 * bill being raised (or explicitly re-resolved) moves to the new date.
 */
export function dueDateForBill(input = {}) {
  const src = (input && typeof input === 'object') ? input : {};
  const choice = safeGet(src, 'choice') ?? null;
  const month = safeGet(src, 'month') ?? '';
  const existingDueDate = safeGet(src, 'existingDueDate') ?? null;
  const cleanMonth = normalizeMonth(month);
  const existing = normalizeDate(existingDueDate);
  if (cleanMonth === null) return existing;
  const clean = normalizeBillingCycleChoice(choice);
  if (!clean) return existing ?? dueDateForBillMonth(null, cleanMonth);
  const changeMonth = clean.changedAt ? clean.changedAt.slice(0, 7) : null;
  if (changeMonth && cleanMonth < changeMonth) {
    return existing ?? dueDateForBillMonth(null, cleanMonth);
  }
  return dueDateForBillMonth(clean, cleanMonth);
}

const ordinalSuffix = (day) => {
  if (day % 100 >= 11 && day % 100 <= 13) return 'th';
  if (day % 10 === 1) return 'st';
  if (day % 10 === 2) return 'nd';
  if (day % 10 === 3) return 'rd';
  return 'th';
};

// Plan 601 — labels object: the app passes t('prv_bc_*') values; every
// entry defaults to the exact English string this module used to
// hardcode, so existing callers are unchanged. The module never
// imports t(). `day` is the {day}{suffix} shape: the ordinal suffix
// is English morphology, so the Urdu value takes the bare day.
const DEFAULT_LABELS = {
  noChoice: 'No billing cycle choice recorded — bills fall due on the 5th of each month.',
  dueOn: 'Due on the {day} of each month{changed}.{note}',
  changedOn: ', changed on {date}',
  changeNotRecorded: ', change date not recorded',
  note: ' Note: {note}',
  day: '{day}{suffix}',
};

const fill = (template, params = {}) =>
  String(template ?? '').replaceAll(
    /\{(\w+)\}/g,
    (match, name) => (params[name] ?? match),
  );

function resolveLabels(labels) {
  const out = { ...DEFAULT_LABELS };
  if (labels && typeof labels === 'object') {
    for (const key of Object.keys(DEFAULT_LABELS)) {
      const value = safeGet(labels, key);
      if (typeof value === 'string' && value.trim() !== '') out[key] = value;
    }
  }
  return out;
}

/** Plain-words summary for the profile: current cycle and change date. */
export function billingCycleChoiceSummaryText(choice, labels) {
  const L = resolveLabels(labels);
  const clean = normalizeBillingCycleChoice(choice);
  if (!clean) return L.noChoice;
  const changed = clean.changedAt ? fill(L.changedOn, { date: clean.changedAt }) : L.changeNotRecorded;
  const note = clean.note ? fill(L.note, { note: clean.note }) : '';
  return fill(L.dueOn, {
    day: fill(L.day, { day: clean.dueDay, suffix: ordinalSuffix(clean.dueDay) }),
    changed,
    note,
  });
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Escaped profile line for the current cycle; never throws on bad input. */
export function billingCycleChoiceHtml(choice, labels) {
  return `<p>${escapeHtml(billingCycleChoiceSummaryText(choice, labels))}</p>`;
}
