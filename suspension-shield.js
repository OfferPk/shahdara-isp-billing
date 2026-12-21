// SISP-148: Do-Not-Suspend Exam / Emergency Shield.
//
// Pure helpers for the suspension shield. This module imports nothing,
// so core.js, mikrotik-generator.js, dashboard-top-defaulters.js and
// profile-ui.js can all use it without a cycle (the pause-billing.js
// precedent).
//
// Model (flat fields on the customer record, backward compatible):
//   doNotSuspendUntil  'YYYY-MM-DD' | null — the last day the shield
//                      holds (the shield is active THROUGH this date)
//   doNotSuspendReason stable enum key | '' — one of
//                      SUSPENSION_SHIELD_REASONS. The display text
//                      lives in nav-language.js (shield_reason_* keys);
//                      the spec's English phrases ("Student Exams",
//                      "Medical / Family Emergency", "Owner Approved")
//                      are labels, never stored free text.
//
// A shield is ACTIVE only when BOTH halves are valid AND the until
// date is today or later. A date without a valid reason (or a reason
// without a valid date) is inert: it excludes nobody and renders no
// badge. Expired values may stay on the record but are equally inert
// everywhere. Unknown or corrupt values sanitize to the absent
// defaults (null / ''), so old saves load exactly as before.
//
// BOUNDARY (deliberate, and it matters): the shield guards SUSPENSION
// actions only — the MikroTik bulk lock script, the Lock Due (15th+)
// suspension script, and the Top Defaulters surface that feeds them.
// It never touches billing: a shielded defaulter still owes, still
// accrues dues, and still appears in defaulter lists, reminders and
// waada flows exactly as before. Only the suspension sweep skips them.

export const SUSPENSION_SHIELD_REASONS = Object.freeze([
  'student_exams',
  'medical_emergency',
  'owner_approved'
]);

// Stored/imported shield values arrive in the shapes the operator or an
// import actually produced: Urdu/Arabic-Indic/fullwidth digits, invisible
// bidi marks from a paste, slash/dot separators, or an ISO datetime stamp.
// All of those name the same calendar day and are folded to the one
// canonical YYYY-MM-DD; anything else stays absent, never guessed.
function foldShieldText(value) {
  return String(value)
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\uFEFF\u202A-\u202E\u2066-\u2069\u0640]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
}

const DATE_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function normalizeShieldDate(value) {
  // A stored Date names its UTC calendar day; anything else that is
  // not a string stays absent.
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
  }
  if (typeof value !== 'string') return null;
  const cleaned = foldShieldText(value).trim()
    .replace(/^[([{]+/, '').replace(/[)\]}.]+$/, '').trim();
  const match = DATE_RE.exec(cleaned);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // An absurd year (9999) is a damaged value, not a shield forever.
  if (year < 1 || year > 2100) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  const real = probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  return real
    ? `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : null;
}

function isRealCalendarDate(value) {
  return normalizeShieldDate(value) !== null;
}

/** True only for a real YYYY-MM-DD calendar date (leap-aware). */
export function isValidShieldDate(value) {
  return isRealCalendarDate(value);
}

/**
 * Sanitize the until date: a real calendar date survives (trimmed);
 * anything else — empty, malformed, impossible (2026-02-30), or not a
 * string — becomes null (absent). Never throws: a corrupt saved value
 * must not break a profile save or a state load.
 */
export function sanitizeDoNotSuspendUntil(value) {
  return normalizeShieldDate(value);
}

/**
 * Sanitize the reason: only the stable enum keys survive; anything
 * else (including the spec's display phrases typed as free text)
 * becomes '' (absent).
 */
export function sanitizeDoNotSuspendReason(value) {
  if (typeof value !== 'string') return '';
  // The enum key itself in another case/separator spelling (an import's
  // STUDENT-EXAMS) is the same reason; the display phrases stay refused.
  // Separator spellings of the enum key itself (student.exams,
  // student/exams, a trailing dot) are the same reason; a space
  // spelling is the display phrase and stays refused above all.
  const key = foldShieldText(value).trim().toLowerCase()
    .replace(/[-/.]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  return SUSPENSION_SHIELD_REASONS.includes(key) ? key : '';
}

/** Normalize the shield pair from any stored shape. */
export function sanitizeShieldFields(customer) {
  const record = customer && typeof customer === 'object' ? customer : {};
  // Fallback spellings and a nested shield object are read when the
  // primary field is missing, a compound placeholder, or damaged;
  // one throwing getter must never hide the rest of the record.
  // The first valid stored value wins, exactly as before.
  const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
  const nested = [safeGet(record, 'shield'), safeGet(record, 'doNotSuspend')]
    .filter((value) => value && typeof value === 'object');
  const untilCandidates = [
    safeGet(record, 'doNotSuspendUntil'), safeGet(record, 'do_not_suspend_until'),
    safeGet(record, 'shieldUntil'), safeGet(record, 'shield_until'),
    ...nested.flatMap((obj) => [safeGet(obj, 'until'), safeGet(obj, 'doNotSuspendUntil')])
  ];
  const reasonCandidates = [
    safeGet(record, 'doNotSuspendReason'), safeGet(record, 'do_not_suspend_reason'),
    safeGet(record, 'shieldReason'), safeGet(record, 'shield_reason'),
    ...nested.flatMap((obj) => [safeGet(obj, 'reason'), safeGet(obj, 'doNotSuspendReason')])
  ];
  let doNotSuspendUntil = null;
  for (const candidate of untilCandidates) {
    doNotSuspendUntil = sanitizeDoNotSuspendUntil(candidate);
    if (doNotSuspendUntil !== null) break;
  }
  let doNotSuspendReason = '';
  for (const candidate of reasonCandidates) {
    doNotSuspendReason = sanitizeDoNotSuspendReason(candidate);
    if (doNotSuspendReason !== '') break;
  }
  return { doNotSuspendUntil, doNotSuspendReason };
}

/**
 * The one shield derivation every surface shares. Active means: a
 * valid until date AND a valid reason AND until >= today (the shield
 * holds through its until date; it expires the day after). An
 * unparseable `todayStr` fails open (not shielded) — the same rule
 * the generator's future-Waada guard uses — so a broken clock input
 * can never silently protect or expose anyone by accident.
 */
export function isShielded(customer, todayStr) {
  const today = normalizeShieldDate(todayStr);
  if (today === null) return false;
  const { doNotSuspendUntil, doNotSuspendReason } = sanitizeShieldFields(customer);
  if (doNotSuspendUntil === null || doNotSuspendReason === '') return false;
  return doNotSuspendUntil >= today;
}
