/**
 * monthly-closing-notes.js — SISP-20
 * Owner's permanent per-month closing notes for the Monthly Owner Khata
 * Closing Report.
 *
 * A note is plain text the owner writes when closing a month (e.g. "NayaPay
 * bill paid late, Rs. 2,000 fine waived"). Notes live outside the ledger
 * state under their own localStorage key (same pattern as the SISP-1 shop
 * settlements and the SISP-15 complaint register), and travel inside JSON
 * backups as an optional `settings.monthlyClosingNotes` section under the
 * SISP-15 safe-merge rule (adopt only when this device has none, else a
 * conflict is reported and nothing is overwritten).
 *
 * This module imports nothing, on purpose: core.js imports
 * sanitizeMonthlyClosingNotes from here for backup restore, and a core
 * import here would be a cycle.
 */

export const MONTHLY_CLOSING_NOTES_KEY = 'sisp_monthly_closing_notes_v1';

// Damaged-row guards (dues khata/revenue/notes batch): Urdu/Arabic
// digit months canonicalize to YYYY-MM, impossible months (2026-13)
// are dropped, a placeholder or invisible-only note is no note, and
// bidi marks are stripped while Urdu joining marks stay. savedAt is
// still kept verbatim when it is a string (owner-khata pin).
const foldDigits = (value) => String(value)
  .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
  .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
const PLACEHOLDER_RE = /^(not set|n\/a|none|null|undefined|-+)$/i;

function canonicalMonth(value) {
  const clean = foldDigits(value ?? '').trim();
  const match = /^(\d{4})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1900 && year <= 2999 && month >= 1 && month <= 12 ? clean : null;
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  const clean = value.replace(/[\u200B\u202A-\u202E\u2066-\u2069\uFEFF\u061C]/g, '').trim();
  return PLACEHOLDER_RE.test(clean) ? '' : clean;
}

/**
 * Normalizes a raw notes value into { [YYYY-MM]: { note, savedAt } }.
 * Corrupt entries are dropped, never thrown on. savedAt must be a string;
 * anything else becomes ''.
 */
export function sanitizeMonthlyClosingNotes(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [rawMonth, entry] of Object.entries(value)) {
    const month = canonicalMonth(rawMonth);
    if (!month) continue;
    // A legacy plain-string entry is the note itself.
    const record = typeof entry === 'string' ? { note: entry, savedAt: '' } : entry;
    if (!record || typeof record !== 'object') continue;
    const note = cleanText(record.note);
    if (!note) continue;
    const candidate = {
      note,
      savedAt: typeof record.savedAt === 'string' ? record.savedAt : ''
    };
    const existing = out[month];
    if (existing) {
      // Same canonical month stored twice: the later savedAt wins;
      // an unparseable stamp never beats a parseable one.
      const existingTime = Date.parse(existing.savedAt);
      const candidateTime = Date.parse(candidate.savedAt);
      const candidateWins = Number.isFinite(candidateTime)
        && (!Number.isFinite(existingTime) || candidateTime > existingTime);
      if (!candidateWins) continue;
    }
    out[month] = candidate;
  }
  return out;
}

/** Reads saved closing notes; {} on missing/corrupt storage. */
export function loadMonthlyClosingNotes(storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return {};
    const raw = store.getItem(MONTHLY_CLOSING_NOTES_KEY);
    if (!raw) return {};
    return sanitizeMonthlyClosingNotes(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Persists closing notes; never throws. Returns true on success. */
export function saveMonthlyClosingNotes(notes, storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return false;
    store.setItem(MONTHLY_CLOSING_NOTES_KEY, JSON.stringify(sanitizeMonthlyClosingNotes(notes)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure: returns a NEW notes map with `month` set to `note` (savedAt stamped
 * from `referenceDate`). An empty note deletes the month's entry. The input
 * map is never mutated.
 */
export function setMonthlyClosingNote(notes, month, note, referenceDate = new Date()) {
  const clean = sanitizeMonthlyClosingNotes(notes);
  const canonical = canonicalMonth(month);
  if (!canonical) return clean;
  const text = cleanText(note);
  if (!text) {
    delete clean[canonical];
    return clean;
  }
  const parsed = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const stamp = !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString();
  return { ...clean, [canonical]: { note: text, savedAt: stamp } };
}

/** Returns the saved note text for a month, or '' when none exists. */
export function getMonthlyClosingNote(notes, month) {
  const clean = sanitizeMonthlyClosingNotes(notes);
  const canonical = canonicalMonth(month);
  return canonical ? (clean[canonical]?.note ?? '') : '';
}
