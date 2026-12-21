// profile-error-jump.js — where a profile error banner jumps to.
//
// Pure rule only: given the field an error belongs to, resolve the jump
// target. The DOM work (scroll + focus) lives in app.js; this module
// decides, so the rule is testable without a DOM and can never invent
// a field link:
// - a known editable profile control id jumps to that control;
// - 'contributors' jumps to the Shared Router contributor editor (its
//   share amount is the field that needs changing);
// - anything else (empty, unknown, or a genuinely form-level error)
//   jumps to the top of the profile form, and the banner says so
//   plainly instead of faking a field link.
import {
  canonicalProfileFieldId, foldProfileFullwidth, isPlainProfileControl,
  isProfilePlaceholderText, safeProfileGet, stripProfileForge,
} from './profile-field-save.js';

export function resolveProfileErrorTarget(fieldId) {
  // A compound placeholder around one real target ('phoneInput -
  // unknown', 'contributors / tbd') still jumps to that exact
  // target; a placeholder-only error stays form-level, never a
  // fake field link.
  if (typeof fieldId === 'string') {
    const segments = stripProfileForge(foldProfileFullwidth(fieldId))
      .split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/)
      .map((segment) => segment.trim()).filter(Boolean);
    if (segments.length > 1) {
      const real = segments.filter((segment) => !isProfilePlaceholderText(segment));
      if (real.length === 1 && real.length !== segments.length) {
        return resolveProfileErrorTarget(real[0]);
      }
    }
  }
  if (typeof fieldId === 'string'
    && ['contributors', 'contributorseditor'].includes(
      foldProfileFullwidth(stripProfileForge(fieldId)).trim().toLowerCase().replace(/[^a-z]/g, ''))) {
    return { kind: 'contributors' };
  }
  // Whitespace/case/forge variants of a real control id still jump to
  // that exact control; anything else stays form-level.
  const id = canonicalProfileFieldId(fieldId);
  if (id) return { kind: 'field', id };
  return { kind: 'form' };
}

// Plan 501 — when typing clears the error banner. Pure rule only: the
// banner survives typing in any other field; only an edit to the field
// the error belongs to clears it. A form-level error (empty or unknown
// field) never clears on typing — only a tap on the banner does that.
// `input` is a plain descriptor, never a DOM node: { id, inContributors }.
export function profileErrorBannerClearsOnInput(errorField, input) {
  const target = resolveProfileErrorTarget(errorField);
  if (target.kind === 'field') {
    return isPlainProfileControl(input)
      && canonicalProfileFieldId(safeProfileGet(input, 'id')) === target.id;
  }
  if (target.kind === 'contributors') {
    if (!isPlainProfileControl(input)) return false;
    // Strict boolean only (existing pin: 'true' never clears).
    return safeProfileGet(input, 'inContributors') === true;
  }
  return false;
}
