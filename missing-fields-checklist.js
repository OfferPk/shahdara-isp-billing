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
  '', 'not set', 'not-set', 'not_set', 'notset', '-', '\u2013', '\u2014',
  'null', 'undefined', 'n/a',
]);

// Invisible / bidi forge marks never make a value (or a label) real.
function stripMissingForge(text) {
  return text.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}

// A value counts as filled under the counter's rule.
function isProfileFieldFilledValue(value) {
  if (typeof value === 'string') {
    const cleaned = stripMissingForge(value)
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/\.+$/, '');
    return !MISSING_PLACEHOLDERS.has(cleaned);
  }
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return value === true;
  if (Array.isArray(value)) return value.some((entry) => isProfileFieldFilledValue(entry));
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
    const controlId = typeof field?.controlId === 'string' ? stripMissingForge(field.controlId).trim() : '';
    const fieldKey = typeof field?.fieldKey === 'string' ? stripMissingForge(field.fieldKey).trim() : '';
    if (controlId === '' || fieldKey === '') continue;
    if (seenControls.has(controlId)) continue;
    seenControls.add(controlId);
    if (isProfileFieldMissing(record?.[fieldKey])) missing.push({ controlId, fieldKey });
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
  return stripMissingForge(value).replace(/\s+/g, ' ').trim();
}

// The caller's percent: a finite number, or a digit string in
// Latin, Urdu or Arabic digits with an optional trailing %.
// Booleans and objects are refused (true used to render as 1%).
function missingPercent(value) {
  let raw = NaN;
  if (typeof value === 'number') raw = value;
  else if (typeof value === 'string') {
    const folded = value.trim().replace(/%$/, '').trim()
      .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
        const code = ch.charCodeAt(0);
        const base = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
        return String(code - base);
      });
    if (/^\d+(\.\d+)?$/.test(folded)) raw = Number(folded);
  }
  return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
}

export function missingFieldsChecklistHtml(missing, labels, texts) {
  // Malformed rows (null, non-object, no usable control id) are
  // dropped instead of crashing the whole profile bar, and a
  // control listed twice renders one jump button.
  const seenControls = new Set();
  const items = (Array.isArray(missing) ? missing : []).filter((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const controlId = typeof item.controlId === 'string' ? stripMissingForge(item.controlId).trim() : '';
    if (controlId === '' || seenControls.has(controlId)) return false;
    seenControls.add(controlId);
    item = { ...item, controlId };
    return true;
  }).map((item) => ({ ...item, controlId: stripMissingForge(item.controlId).trim() }));
  const names = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels : {};
  const title = missingDisplayText(texts?.title) || missingDisplayText(texts?.heading) || 'Profile Details';
  const showMissing = missingDisplayText(texts?.showMissing);
  const allFilled = missingDisplayText(texts?.allFilled) || 'All fields filled';
  const percent = missingPercent(texts?.percent);
  if (items.length === 0) {
    return `<details class="profile-completion-details mfc-checklist" aria-label="${escapeMissingFieldsHtml(title)}"><summary class="profile-details-summary"><span class="profile-details-row"><span class="ds-action-icon" data-ds-icon="ClipboardList" aria-hidden="true"></span><span class="profile-details-title">${escapeMissingFieldsHtml(title)}</span></span><span class="profile-details-bar" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeMissingFieldsHtml(title)}"><span class="profile-details-fill" style="width:${percent}%"></span></span></summary><p class="mfc-all-filled">${escapeMissingFieldsHtml(allFilled)}</p></details>`;
  }
  const rows = items.map((item) => {
    const name = missingDisplayText(names[item.controlId])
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
