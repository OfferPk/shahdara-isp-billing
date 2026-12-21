// profile-completion.js — field-completion counter for the Customer Profile.
//
// The counter counts exactly the editable controls the PR #813 per-field
// Save work covers: the keys of PROFILE_FIELD_SAVE_MAP — except the pure
// opt-in flags listed in PROFILE_COMPLETION_EXCLUDED_KEYS (Plan 513).
// Nothing here reads or writes any store, bill, payment, visit, or
// lifecycle record — it only counts values it is handed.
//
// Filled rule (stated plainly, so the counter is never ambiguous):
// - a string counts when it is non-blank and not literally "Not set"
//   (case-insensitive) — placeholders and unset selects are unfilled;
// - a finite number counts (0 is a recorded figure, not a blank);
// - a boolean counts only when true (an unchecked optional flag is the
//   "not chosen" state, not a completed field);
// - null, undefined, NaN and anything else do not count.
//
// Plan 513 — the counted total excludes the pure opt-in flags:
// `prefersSms` ("Prefers SMS") and `paused` ("Vacation hold — pause
// billing") are legitimately false for most customers, so counting them
// left a fully completed profile stuck at 68/68 forever — a counter
// that can never reach full marks teaches the operator to ignore it.
// The per-field-save map itself is unchanged (both flags still save
// per-field); they are simply not part of what "complete" means, so
// the total is 68 and a profile with every applicable field filled
// shows full marks. The missing-fields checklist is built from this
// same counted list (see app.js), so the two can never disagree.
import {
  PROFILE_FIELD_SAVE_MAP, canonicalProfileFieldId, foldProfileDigits,
  isPlainProfileControl, isProfileCheckbox, stripProfileForge,
} from './profile-field-save.js';

export const PROFILE_COMPLETION_EXCLUDED_KEYS = Object.freeze(['prefersSms', 'paused']);

const PROFILE_PLACEHOLDERS = new Set([
  '', 'not set', 'not-set', 'not_set', 'notset', '-', '--', '\u2013', '\u2014',
  'null', 'undefined', 'n/a', 'unknown', 'false', 'true', 'nan', 'tbd',
  'نامعلوم', 'کوئی نہیں', 'nil', 'none', 'n.a', 'na', 'not recorded',
]);

export function isProfileFieldFilled(value) {
  if (typeof value === 'string') {
    // Invisible/bidi-only text, and placeholder spellings however they
    // are spaced or wrapped in forge characters, are unfilled. ZWNJ /
    // ZWJ count as invisible only for this emptiness check; real Urdu
    // text around them still counts.
    // NFKC first: a fullwidth placeholder spelling is the same
    // placeholder, never a filled field.
    const cleaned = stripProfileForge(value.normalize('NFKC'))
      .replace(/[\u200c\u200d]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/[\u0640\u00AD\u061C]/g, '')
      .replace(/[.?!\u06D4\u061F]+$/, '');
    // A bracketed/dashed placeholder and a compound placeholder
    // ('n/a - unknown', Urdu pair) are still unfilled; a real
    // compound ('Dummy - Staff') stays filled.
    const bare = cleaned.replace(/^[\[({]+/, '').replace(/[\])}]+$/, '').trim();
    if (PROFILE_PLACEHOLDERS.has(bare) || /^[-\u2013\u2014]+$/.test(bare)) return false;
    const parts = bare.split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/).filter(Boolean);
    if (parts.length > 1 && parts.every((part) => PROFILE_PLACEHOLDERS.has(part))) return false;
    return true;
  }
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return value === true;
  if (Array.isArray(value)) {
    // A throwing entry getter is an unfilled entry, never a crash.
    for (let i = 0; i < value.length; i++) {
      let entry; try { entry = value[i]; } catch { continue; }
      if (isProfileFieldFilled(entry)) return true;
    }
    return false;
  }
  return false;
}

// Count a customer record (field key -> value). Returns filled, total
// and the exact label text the profile shows: "11/20 fields filled"
// (filled first, then total, so the order is never ambiguous). The
// total is the counted keys only — the pure opt-in flags in
// PROFILE_COMPLETION_EXCLUDED_KEYS are not part of it (Plan 513).
export function countProfileCompletion(record) {
  const keys = Object.values(PROFILE_FIELD_SAVE_MAP).filter((key) => !PROFILE_COMPLETION_EXCLUDED_KEYS.includes(key));
  let filled = 0;
  for (const key of keys) {
    // A throwing getter on one stored field is an unfilled field,
    // never a crashed counter.
    let value; try { value = record?.[key]; } catch { continue; }
    if (isProfileFieldFilled(value)) filled++;
  }
  return { filled, total: keys.length, text: `${filled}/${keys.length} fields filled` };
}

// Count the live edit form from duck-typed controls ({ id, type, value,
// checked }) — the same map, so the form counter and the saved-record
// counter can never drift apart. Controls outside the map are ignored.
export function countProfileCompletionFromControls(controls) {
  const record = {};
  const list = controls && typeof controls !== 'string'
    && typeof controls[Symbol.iterator] === 'function' ? controls : [];
  for (const control of list) {
    // A control whose id/value/checked getter throws is skipped,
    // never a crashed form counter.
    try {
    if (!isPlainProfileControl(control)) continue;
    const id = canonicalProfileFieldId(typeof control.id === 'string' ? control.id.normalize('NFKC') : control.id);
    if (!id) continue;
    const key = PROFILE_FIELD_SAVE_MAP[id];
    const value = isProfileCheckbox(control) ? control.checked === true : control.value;
    // A filled duplicate control is never erased by a blank duplicate.
    if (key in record && isProfileFieldFilled(record[key]) && !isProfileFieldFilled(value)) continue;
    record[key] = value;
    } catch { continue; }
  }
  return countProfileCompletion(record);
}

// Profile View Polish — the completion bar for the merged details
// bar: the filled share as a whole percent, with a FIXED neutral
// emerald fill (no tone bands). The old green/yellow/red bands made a
// valid sparse profile look broken, so the tone return is dropped;
// the percent/clamp math is unchanged. Bad inputs read as 0%, never NaN.
function profileCompletionCount(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
  if (typeof value !== 'string') return 0;
  // Plain/grouped decimal in ASCII, Urdu or Arabic-Indic digits only;
  // hex, exponent and other garbage read as 0, never a figure.
  let folded = foldProfileDigits(value).trim().replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u0640\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF]/g, '')
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.');
  // A leading-zero count (034 of 068) is the same figure.
  folded = folded.replace(/^0+(?=\d)/, '');
  if (folded.startsWith('+')) folded = folded.slice(1);
  if (/^\d+\.$/.test(folded)) folded = folded.slice(0, -1);
  // Space-grouped counts (1 000) are the same figure; a malformed
  // grouping (10 00) still reads as no figure.
  if (!/^(0|[1-9]\d{0,2}([, ]\d{3})+|[1-9]\d*)(\.\d+)?$/.test(folded)) return 0;
  const parsed = Number(folded.replace(/[, ]/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function profileCompletionBar(filled, total) {
  const safeTotal = profileCompletionCount(total);
  const safeFilled = Math.min(profileCompletionCount(filled), safeTotal);
  const percent = safeTotal === 0 ? 0 : Math.round((safeFilled / safeTotal) * 100);
  return { percent };
}
