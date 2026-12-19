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
const DATE_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const validStamp = (v) => {
  if (typeof v !== 'string') return '';
  const raw = foldDigits(v.trim());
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

/** A count is a whole number 0..999; Urdu/Arabic digits fold, junk is 0. */
export function sanitizePackageReminderCount(value) {
  if (typeof value === 'string') {
    const raw = foldDigits(value.trim());
    if (!/^\d+$/.test(raw)) return 0;
    value = Number(raw);
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) return 0;
  return Math.min(999, value);
}

/** Sanitize the stored counter; legacy/junk loads as none sent. */
export function sanitizePackageReminders(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const count = sanitizePackageReminderCount(value.count);
  if (!count) return {};
  const clean = { count };
  const stamp = validStamp(value.lastSentAt);
  if (stamp) clean.lastSentAt = stamp;
  return clean;
}

export function packageReminderCount(customer) {
  return sanitizePackageReminders(customer?.packageReminders).count ?? 0;
}

/**
 * Record one completed send (shared/downloaded only — callers must
 * not call this on cancel/error). Returns a NEW customer; the
 * input and its Bill Reminder counter are untouched.
 */
export function recordPackageReminderSent(customer, { now = new Date() } = {}) {
  const prev = sanitizePackageReminders(customer?.packageReminders);
  const parsedNow = now instanceof Date ? now
    : (typeof now === 'string' || typeof now === 'number' ? new Date(now) : null);
  const safeNow = parsedNow && Number.isFinite(parsedNow.getTime()) ? parsedNow : new Date();
  const base = customer && typeof customer === 'object' && !Array.isArray(customer) ? customer : {};
  return {
    ...base,
    packageReminders: { count: Math.min(999, (prev.count ?? 0) + 1), lastSentAt: safeNow.toISOString() }
  };
}

/**
 * Owner correction: set the count by hand (0 = reset, badge gone).
 * Returns a NEW customer, or null when the typed value is not a
 * whole number so the caller can refuse instead of guessing.
 */
export function setPackageReminderCount(customer, value) {
  const raw = typeof value === 'string' ? foldDigits(value.trim()) : value;
  if (typeof raw === 'string' && !/^\d+$/.test(raw)) return null;
  if (typeof raw !== 'string' && !(typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0)) return null;
  const count = sanitizePackageReminderCount(raw);
  const prev = sanitizePackageReminders(customer?.packageReminders);
  const base = customer && typeof customer === 'object' && !Array.isArray(customer) ? customer : {};
  if (!count) return { ...base, packageReminders: {} };
  const next = { count };
  if (prev.lastSentAt) next.lastSentAt = prev.lastSentAt;
  return { ...base, packageReminders: next };
}

/** Badge html for the button corner ('' when none sent yet). */
export function packageReminderCountBadgeHtml(customer) {
  const count = packageReminderCount(customer);
  if (!count) return '';
  return `<span class="package-reminder-count" data-package-reminder-count="${count}" title="Package Reminder ${count} baar bheja gaya / sent ${count} time${count === 1 ? '' : 's'}" aria-label="Package Reminder sent ${count} time${count === 1 ? '' : 's'}">${count}</span>`;
}
