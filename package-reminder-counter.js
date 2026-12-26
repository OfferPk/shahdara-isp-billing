// Pure Package Reminder send counter (owner spec 2026-12-19):
// how many times the Package Reminder picture was sent to this
// customer (1, 2, 3, ...), shown as a badge on the button on every
// surface. Deliberately SEPARATE from the Bill Reminder monthly
// tracker (bill-reminder-tracker.js): different field, different
// meaning (lifetime total here, per-month there), never mixed.
// No DOM, no core imports — core.js sanitizes through this module
// without an import cycle, so the count rides the customer record
// into backup/export and back.
const foldDigits = (v) => v.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16));
const stripInvisible = (v) => v.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad\u0640]/g, '');
const cleanText = (v) => stripInvisible(foldDigits(v.trim())).replace(/－/g, '-').replace(/：/g, ':');
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const safeCopy = (customer) => {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return {};
  const out = {};
  let keys = [];
  try { keys = Object.keys(customer); } catch { return {}; }
  for (const key of keys) {
    try { Object.defineProperty(out, key, { value: customer[key], enumerable: true, writable: true, configurable: true }); } catch { /* damaged getter: skip that field, keep the rest */ }
  }
  return out;
};
// Grouped count (western 1,000 / lakh 1,00,000 shape, Arabic/fullwidth
// separator too) or plain digits; bad grouping is null, never a guess.
// No cap (Phase 1): 1000 and beyond read in full; only unsafe
// integers are refused so a count can never silently wrap.
const parseCountString = (value) => {
  const raw = cleanText(value).replace(/[，٬]/g, ',');
  if (!/^\d+$/.test(raw) && !/^\d{1,3}(?:,\d{3})+$/.test(raw) && !/^\d{1,2}(?:,\d{2})*,\d{3}$/.test(raw)) return null;
  const digits = raw.replace(/,/g, '').replace(/^0+(?=\d)/, '');
  const n = Number(digits); return Number.isSafeInteger(n) ? n : null;
};
const DATE_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const validStamp = (v) => {
  if (typeof v !== 'string') return '';
  const raw = cleanText(v).replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3');
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(raw);
  if (!match) return '';
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const built = new Date(Date.UTC(y, m - 1, d));
  if (!DATE_KEY.test(raw.slice(0, 10))
    || built.getUTCFullYear() !== y || built.getUTCMonth() !== m - 1 || built.getUTCDate() !== d) return '';
  if (match[4] !== undefined) {
    const [hh, mm, ss] = [Number(match[4]), Number(match[5]), Number(match[6] ?? 0)];
    if (hh > 23 || mm > 59 || ss > 59) return '';
    const offset = match[7];
    if (offset && offset !== 'Z') {
      const digits = offset.slice(1).replace(':', '');
      const [oh, om] = [Number(digits.slice(0, 2)), Number(digits.slice(2, 4))];
      if (oh > 14 || om > 59 || (oh === 14 && om !== 0)) return '';
    }
  }
  // A stamp far in the future is tampered/damaged, not a send record:
  // drop the stamp (the count itself is kept by the caller). Two days
  // of slack covers a phone clock set a little ahead.
  const iso = raw.replace(' ', 'T');
  const instant = new Date(match[4] === undefined ? `${iso}T00:00:00Z`
    : (match[7] ? iso : `${iso}Z`));
  if (!Number.isFinite(instant.getTime()) || instant.getTime() > Date.now() + 48 * 60 * 60 * 1000) return '';
  return raw;
};

/** A count is a whole number with no cap; Urdu/Arabic digits fold, junk is 0. */
export function sanitizePackageReminderCount(value) {
  if (typeof value === 'string') return parseCountString(value) ?? 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
  return Number.isSafeInteger(value) ? value : 0;
}
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
// Batch7 speed: cached formatter, output identical.
const packageReminderMonthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' });
export function packageReminderMonthKey(date = new Date()) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) date = new Date();
  const parts = packageReminderMonthFormat.formatToParts(date);
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}`;
}
/** Monthly package map; junk keys (incl. __proto__) drop, good months stay. */
export function sanitizePackageReminderMonths(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  let entries = [];
  try { entries = Object.entries(value); } catch { return {}; }
  for (const [rawMonth, rec] of entries) {
    const month = typeof rawMonth === 'string' ? cleanText(rawMonth) : '';
    if (!MONTH_KEY.test(month) || month.startsWith('0000-') || !rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    const count = sanitizePackageReminderCount(safeGet(rec, 'count'));
    if (!count) continue;
    const clean = { count };
    const stamp = validStamp(safeGet(rec, 'lastSentAt'));
    if (stamp) clean.lastSentAt = stamp;
    out[month] = clean;
  }
  return out;
}
export function packageReminderMonthlyCount(customer, month = packageReminderMonthKey()) {
  const key = typeof month === 'string' && MONTH_KEY.test(month) ? month : packageReminderMonthKey();
  return sanitizePackageReminderMonths(safeGet(customer, 'packageReminderMonths'))[key]?.count ?? 0;
}

/** Sanitize the stored counter; legacy/junk loads as none sent. */
export function sanitizePackageReminders(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const count = sanitizePackageReminderCount(safeGet(value, 'count'));
  if (!count) return {};
  const clean = { count };
  const stamp = validStamp(safeGet(value, 'lastSentAt'));
  if (stamp) clean.lastSentAt = stamp;
  return clean;
}

export function packageReminderCount(customer) {
  return sanitizePackageReminders(safeGet(customer, 'packageReminders')).count ?? 0;
}

/**
 * Record one completed send (shared/downloaded only — callers must
 * not call this on cancel/error). Returns a NEW customer; the
 * input and its Bill Reminder counter are untouched.
 */
export function recordPackageReminderSent(customer, options = {}) {
  const now = safeGet(options, 'now') ?? new Date();
  const prev = sanitizePackageReminders(safeGet(customer, 'packageReminders'));
  const parsedNow = now instanceof Date ? now
    : (typeof now === 'string' ? new Date(cleanText(now).replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3'))
      : (typeof now === 'number' ? new Date(now) : null));
  // An absurd clock (year 0000 / far future) must not stamp a send
  // record that the sanitizer then drops; fall back to the real now.
  const usable = parsedNow && Number.isFinite(parsedNow.getTime())
    && parsedNow.getUTCFullYear() >= 2000
    && parsedNow.getTime() <= Date.now() + 48 * 60 * 60 * 1000;
  const safeNow = usable ? parsedNow : new Date();
  const month = packageReminderMonthKey(safeNow);
  const months = sanitizePackageReminderMonths(safeGet(customer, 'packageReminderMonths'));
  const prevMonth = months[month] ?? { count: 0 };
  return {
    ...safeCopy(customer),
    packageReminders: { count: (prev.count ?? 0) + 1, lastSentAt: safeNow.toISOString() },
    packageReminderMonths: { ...months, [month]: { count: prevMonth.count + 1, lastSentAt: safeNow.toISOString() } }
  };
}

/**
 * Owner correction: set the count by hand (0 = reset, badge gone).
 * Returns a NEW customer, or null when the typed value is not a
 * whole number so the caller can refuse instead of guessing.
 */
export function setPackageReminderCount(customer, value) {
  let count;
  if (typeof value === 'string') {
    count = parseCountString(value);
    if (count === null) return null;
  } else if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    count = value;
  } else return null;
  const prev = sanitizePackageReminders(safeGet(customer, 'packageReminders'));
  const base = safeCopy(customer);
  // Correction moves the current month by the same delta as the
  // lifetime total (floor 0); other months are untouched.
  const month = packageReminderMonthKey();
  const months = sanitizePackageReminderMonths(safeGet(customer, 'packageReminderMonths'));
  const delta = count - (prev.count ?? 0);
  const monthCount = Math.max(0, (months[month]?.count ?? 0) + delta);
  const nextMonths = { ...months };
  if (monthCount) nextMonths[month] = { count: monthCount, ...(months[month]?.lastSentAt ? { lastSentAt: months[month].lastSentAt } : {}) };
  else delete nextMonths[month];
  if (!count) return { ...base, packageReminders: {}, packageReminderMonths: nextMonths };
  const next = { count };
  if (prev.lastSentAt) next.lastSentAt = prev.lastSentAt;
  return { ...base, packageReminders: next, packageReminderMonths: nextMonths };
}

/** Badge html for the button corner ('' when none sent yet). */
export function packageReminderCountBadgeHtml(customer, month = packageReminderMonthKey()) {
  const count = packageReminderMonthlyCount(customer, month);
  const tone = count === 0 ? 'zero' : count === 1 ? 'one' : count === 2 ? 'two' : 'many';
  return `<span class="reminder-count-badge reminder-count-badge--${tone}" data-reminder-kind="package" data-reminder-month="${month}" data-reminder-count="${count}" data-package-reminder-count="${count}" aria-hidden="true">${count}</span>`;
}
