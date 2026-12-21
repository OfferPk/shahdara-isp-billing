// missing-fields-checklist.js — which profile fields are still empty,
// listed by name with a jump to each field.
//
// The profile already shows a fields-filled counter (filled/total over
// the per-field-save controls), but the operator still has to hunt for
// WHICH fields are missing, so incomplete profiles stay incomplete.
// This module is the missing piece: given a customer record and the
// field list the counter itself counts, it returns exactly the fields
// that are empty, in the same order the form shows them, plus the
// section HTML that lists them by name. The list renders collapsed
// behind a <details> whose summary carries the fields-filled title,
// the show-missing label and a neutral bar (Profile View Polish —
// the counter and the checklist merged into one bar), so a sparse
// profile shows one line instead of dozens of rows. Tapping one
// jumps to that field for editing (the jump itself lives in app.js
// and reuses the existing error-jump scroll-and-focus behaviour).
//
// This module lists only. It fills nothing by itself, it scores
// nothing, and it holds no percentage or count of filled fields —
// the completeness score lives in a separate module and is not
// recomputed here; the caller passes the precomputed percent in
// for the summary bar. It reads no store and writes no record; the
// checklist never changes any bill, payment, or customer record by
// itself. The caller supplies the field list and the display names,
// so this module never reads the form or the clock and never drifts
// from the counter: the same field list and the same filled rule.
//
// Filled rule (identical to the counter's rule, stated plainly so the
// two can never disagree): a string counts when, after invisible /
// bidi forge marks are stripped and spacing is collapsed, it is not
// one of the placeholder spellings ("Not set" in any spacing or
// separator, "-", en/em dash, "null", "undefined", "n/a", with any
// trailing dots); a finite number counts (0 is a recorded figure,
// not a blank); a boolean counts only when true; an array counts
// when any entry counts; null, undefined, NaN and anything else do
// not count. The counter widened its placeholder set after this
// module was written and the two drifted apart — a field holding
// "N/A" counted unfilled in the counter yet never appeared on this
// checklist, so missing + filled no longer equalled the total.
// The rule is restated here in full (this module imports nothing)
// and must be kept in step with the counter's.

const MISSING_PLACEHOLDERS = new Set([
  '', 'not set', 'not-set', 'not_set', 'notset', '-', '--', '\u2013', '\u2014',
  'null', 'undefined', 'n/a', 'unknown', 'false', 'true', 'nan', 'tbd',
  'not set yet', 'no data', 'none', 'nil', 'no name', 'not recorded',
  'not provided', 'not available',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '\u06a9\u0648\u0626\u06cc \u0646\u06c1\u06cc\u06ba',
]);

// A throwing getter on a damaged record/row/labels object must
// never crash the profile bar: the field reads as missing/absent.
function safeMissingGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}

// Placeholder spelling in any script width: NFKC folds fullwidth
// spellings first, exactly as the counter does, so the checklist
// and the counter can never disagree about a filled field.
function isMissingPlaceholderText(value) {
  if (typeof value !== 'string') return false;
  const cleaned = stripMissingForge(value.normalize('NFKC'))
    .replace(/[\u200c\u200d]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    // Punctuated placeholder spellings ("(Not set)", "[N/A]",
    // "unknown!") are the same placeholder wearing brackets.
    .replace(/^[\s\[\](){}<>!?:;*\u2022\u00b7'"\u201c\u201d\u2018\u2019]+/, '')
    .replace(/[\s\[\](){}<>!?:;*\u2022\u00b7'"\u201c\u201d\u2018\u2019.]+$/, '');
  return MISSING_PLACEHOLDERS.has(cleaned);
}

// Invisible / bidi forge marks never make a value (or a label) real.
function stripMissingForge(text) {
  // Tatweel, soft hyphen and the Arabic letter mark are forge
  // marks too: a tatweel-only value is no value at all.
  return text.replace(/[\u00ad\u061c\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}

// A value counts as filled under the counter's rule.
function isProfileFieldFilledValue(value, seen = new Set()) {
  if (typeof value === 'string') return !isMissingPlaceholderText(value);
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return value === true;
  if (Array.isArray(value)) {
    // A cyclic damaged array must not overflow the stack.
    if (seen.has(value)) return false;
    seen.add(value);
    try {
      // A throwing getter on one element reads as an empty entry,
      // never a crash of the whole profile bar.
      for (let i = 0; i < value.length; i += 1) {
        let entry;
        try { entry = value[i]; } catch { continue; }
        if (isProfileFieldFilledValue(entry, seen)) return true;
      }
      return false;
    } finally { seen.delete(value); }
  }
  return false;
}

// True when the value counts as missing under the counter's rule.
export function isProfileFieldMissing(value) {
  return !isProfileFieldFilledValue(value);
}

// The missing fields of a record, in the order the caller lists them.
// `fields` is an array of { controlId, fieldKey } — the caller passes
// the per-field-save controls in form order. Returns a fresh array of
// { controlId, fieldKey } for the entries whose record value is
// missing; a null record counts as every field missing. Inputs are
// never mutated.
export function missingProfileFields(record, fields) {
  const list = Array.isArray(fields) ? fields : [];
  const missing = [];
  const seenControls = new Set();
  for (const field of list) {
    // A jump target is an element id: surrounding spacing or forge
    // marks would never match the control, so both are stripped,
    // and a control listed twice yields one jump row, not two.
    // An id with inner spacing or a placeholder id can never match
    // a real control either, so that row is dropped, not rendered
    // as a dead jump button.
    const rawControl = safeMissingGet(field, 'controlId');
    const rawKey = safeMissingGet(field, 'fieldKey');
    const controlId = typeof rawControl === 'string' ? stripMissingForge(rawControl.normalize('NFKC')).trim() : '';
    const fieldKey = typeof rawKey === 'string' ? stripMissingForge(rawKey).trim() : '';
    if (controlId === '' || fieldKey === '') continue;
    // A selector-shaped id ("#phoneInput") can never match the
    // control getElementById looks up: dead jump row, dropped.
    if (/^[#.]/.test(controlId)) continue;
    if (/\s/.test(controlId) || /\s/.test(fieldKey)) continue;
    if (isMissingPlaceholderText(controlId)) continue;
    if (seenControls.has(controlId)) continue;
    seenControls.add(controlId);
    if (isProfileFieldMissing(safeMissingGet(record, fieldKey))) missing.push({ controlId, fieldKey });
  }
  return missing;
}

function escapeMissingFieldsHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Profile View Polish — the merged details bar: the fields-filled
// counter and this checklist are ONE collapsible <details> now (the
// caller passes the already-interpolated summary title, the
// show/hide labels and the live percent via `texts`). The summary
// carries the title, the show-missing label and a neutral slate /
// emerald bar; the body is the same jump list in the same order.
// A complete profile shows the all-filled line and no show label.
// The old count pill + red/yellow missing-share bar are gone: the
// tone bands made a valid profile look broken. This module still
// scores nothing — the percent arrives precomputed from the caller.
// Display text from the caller: only a real string counts (an
// object/array/boolean label must fall back, never render as
// "[object Object]"), forge marks and line breaks are stripped so
// a label can never forge a second line or flip the bar's text.
function missingDisplayText(value) {
  if (typeof value !== 'string') return '';
  // A placeholder title/label is no title at all: fall back to the
  // real default instead of rendering "Not set" / "N/A \u25be".
  if (isMissingPlaceholderText(value)) return '';
  return stripMissingForge(value.normalize('NFKC')).replace(/\s+/g, ' ').trim();
}

// The caller's percent: a finite number, or a digit string in
// Latin, Urdu or Arabic digits with an optional trailing %.
// Booleans and objects are refused (true used to render as 1%).
function missingPercent(value) {
  let raw = NaN;
  if (typeof value === 'number') raw = value;
  else if (typeof value === 'string') {
    const folded = value.normalize('NFKC').trim()
      .replace(/^\((.*)\)$/, '$1').trim()
      .replace(/\s*[%\u066a]$/, '').trim()
      .replace(/\u066b/g, '.').replace(/\u066c/g, '')
      .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
        const code = ch.charCodeAt(0);
        const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
        return String(code - base);
      });
    if (/^\+?\d+(\.\d+)?$/.test(folded)) raw = Number(folded);
  }
  return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
}

export function missingFieldsChecklistHtml(missing, labels, texts) {
  // Malformed rows (null, non-object, no usable control id) are
  // dropped instead of crashing the whole profile bar, and a
  // control listed twice renders one jump button.
  const seenControls = new Set();
  const items = [];
  for (const item of (Array.isArray(missing) ? missing : [])) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rawControl = safeMissingGet(item, 'controlId');
    const controlId = typeof rawControl === 'string' ? stripMissingForge(rawControl.normalize('NFKC')).trim() : '';
    if (controlId === '' || /\s/.test(controlId) || /^[#.]/.test(controlId) || isMissingPlaceholderText(controlId)) continue;
    if (seenControls.has(controlId)) continue;
    seenControls.add(controlId);
    const rawKey = safeMissingGet(item, 'fieldKey');
    items.push({ controlId, fieldKey: typeof rawKey === 'string' ? rawKey : '' });
  }
  const names = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels : {};
  const title = missingDisplayText(safeMissingGet(texts, 'title')) || missingDisplayText(safeMissingGet(texts, 'heading')) || 'Profile Details';
  const showMissing = missingDisplayText(safeMissingGet(texts, 'showMissing'));
  const allFilled = missingDisplayText(safeMissingGet(texts, 'allFilled')) || 'All fields filled';
  const percent = missingPercent(safeMissingGet(texts, 'percent'));
  if (items.length === 0) {
    return `<details class="profile-completion-details mfc-checklist" aria-label="${escapeMissingFieldsHtml(title)}"><summary class="profile-details-summary"><span class="profile-details-row"><span class="ds-action-icon" data-ds-icon="ClipboardList" aria-hidden="true"></span><span class="profile-details-title">${escapeMissingFieldsHtml(title)}</span></span><span class="profile-details-bar" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeMissingFieldsHtml(title)}"><span class="profile-details-fill" style="width:${percent}%"></span></span></summary><p class="mfc-all-filled">${escapeMissingFieldsHtml(allFilled)}</p></details>`;
  }
  const rows = items.map((item) => {
    const name = missingDisplayText(safeMissingGet(names, item.controlId))
      || missingDisplayText(item.fieldKey) || item.controlId;
    return `<li><button type="button" class="mfc-jump" data-missing-field="${escapeMissingFieldsHtml(item.controlId)}">${escapeMissingFieldsHtml(name)}</button></li>`;
  }).join('');
  // The summary carries the title, the show-missing label and the
  // neutral bar, so the operator sees how many fields are missing
  // without opening it; expanding still shows the same jump buttons
  // in the same order. The ▾ is a text glyph the app already uses
  // (e.g. 'Receipt ▾'); the caller swaps it for the hide label when
  // the details opens (see the toggle listener in app.js).
  // Customer information card polish (2026-11-22): the summary is one
  // title/toggle row with the bar as a full-width block beneath it —
  // the trailing '•' separator is gone with the old inline 120px bar.
  return `<details class="profile-completion-details mfc-checklist" aria-label="${escapeMissingFieldsHtml(title)}"><summary class="profile-details-summary"><span class="profile-details-row"><span class="ds-action-icon" data-ds-icon="ClipboardList" aria-hidden="true"></span><span class="profile-details-title">${escapeMissingFieldsHtml(title)}</span><span class="profile-details-toggle-text">${showMissing ? `${escapeMissingFieldsHtml(showMissing)} ▾` : ''}</span></span><span class="profile-details-bar" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeMissingFieldsHtml(title)}"><span class="profile-details-fill" style="width:${percent}%"></span></span></summary><ul class="mfc-list">${rows}</ul></details>`;
}
