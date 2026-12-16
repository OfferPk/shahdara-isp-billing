// G13p8: border width spelling rides --border-width (exact 1px).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(here, '..', name), 'utf8');

const ruleBody = (css, selectorPattern) => {
  const m = css.match(selectorPattern);
  assert.ok(m, `rule must exist: ${selectorPattern}`);
  return m[1];
};

// The profile Edit button must read as the primary action in the header
// row: filled with the app green token and white text, not another pale
// outlined button like its neighbours.
test('profile Edit button is a filled primary button', () => {
  const css = read('ui-feedback.css');
  const body = ruleBody(css, /#editProfileButton\.profile-edit-button:not\(\[hidden\]\) \{([^}]*)\}/);
  assert.match(body, /background: var\(--green/);
  assert.match(body, /border: var\(--border-width\) solid var\(--green/);
  assert.match(body, /color: var\(--white\)/); // G42b
  assert.match(body, /font-weight: 700/);
  assert.match(body, /white-space: nowrap/);
  assert.match(body, /box-shadow:/);
});

test('profile Edit button keeps its thumb-sized target and single pencil icon', () => {
  const css = read('ui-feedback.css');
  const body = ruleBody(css, /#editProfileButton\.profile-edit-button:not\(\[hidden\]\) \{([^}]*)\}/);
  // P3-9 PR-C: the 48px literal moved onto the --btn-min-h-lg token
  // (tokens.css, value still 48px); pin both ends so the thumb-sized
  // target cannot silently shrink.
  assert.match(body, /min-height: var\(--btn-min-h-lg\) !important/);
  assert.match(read('tokens.css'), /--btn-min-h-lg: 48px/);
  assert.match(body, /font-size: var\(--text-sm\)/ /* G13j0: 14px via --text-sm */);
  assert.match(body, /padding: 0 var\(--space-4\)/); // G38a: 16px on the spacing token
  // Live visual bugs (Nov 2026): the button rendered TWO pencils — the
  // old .profile-edit-button::before '✎' plus the ds-icons Pencil SVG
  // in the button's .ds-action-icon span. The ::before is deleted; the
  // SVG is the single pencil. The old pin below used to assert the
  // ::before existed; it now asserts it is gone.
  assert.doesNotMatch(css, /\.profile-edit-button::before\s*\{[^}]*content:\s*'✎'/);
  const html = read('index.html');
  assert.match(html, /id="editProfileButton"[^>]*><span class="ds-action-icon" data-ds-icon="Pencil" aria-hidden="true"><\/span>/,
    'the Edit button carries exactly one pencil: the ds-icons Pencil hook');
});

// Profile redesign (DS 8.1, user-locked): the utility row is an even
// 4-column grid, not a wrapping flex row — the minmax(0,1fr) columns
// shrink instead of wrapping, so flex-wrap no longer applies. The row
// still cannot overflow. Customer information card polish (2026-11-22):
// the nowrap rule is DELETED — it was the proven cause of 'Welcome Slip'
// overflowing its tile at 360px — and the labels now wrap inside their
// own .profile-info-btn-label spans.
test('profile header action row wraps and labels wrap inside their tiles', () => {
  const css = read('styles.css');
  const actions = ruleBody(css, /\.profile-view-actions\{([^}]*)\}/);
  assert.match(actions, /display:grid/);
  assert.match(actions, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  // The shared heading rule also contains `.profile-view-heading`, so
  // check every occurrence: the profile-only rule must carry the wrap.
  const headings = [...css.matchAll(/\.profile-view-heading\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(headings.some((b) => /flex-wrap:wrap/.test(b)), 'a .profile-view-heading rule must wrap');
  const feedback = read('ui-feedback.css');
  assert.doesNotMatch(feedback, /\.profile-view-actions \.secondary-button \{ white-space: nowrap; \}/, 'the tile nowrap rule is gone (Customer information card polish 2026-11-22)');
});

// Root cause of the reported overlap: the author `display: flex` on the
// floating button overrode the UA `hidden` rule, and the base rule had no
// opacity, so the button showed even at the top of the page, sitting over
// the profile Speak Due button. It must stay invisible until JS adds
// .is-visible after scrolling past 300px.
test('floating scroll-top button is hidden until scrolled', () => {
  const css = read('nav.css');
  const base = ruleBody(css, /\.scroll-top-button \{([^}]*)\}/);
  assert.match(base, /opacity: 0/);
  assert.match(base, /pointer-events: none/);
  const hidden = ruleBody(css, /\.scroll-top-button\[hidden\] \{([^}]*)\}/);
  assert.match(hidden, /display: none/);
  const visible = ruleBody(css, /\.scroll-top-button\.is-visible \{([^}]*)\}/);
  // Transactions & Recent Receipts Polish §5 (D2): the visible button
  // is deliberately semi-transparent (0.85, was 1) so it never fully
  // covers amounts and pills underneath it. Geometry and the
  // >400px threshold are unchanged (Pucho §4 owns them).
  assert.match(visible, /opacity: 0\.85/);
  assert.match(visible, /pointer-events: auto/);
});

test('floating scroll-top button keeps clearance above the mobile bottom nav', () => {
  const css = read('nav.css');
  const mobile = css.slice(css.indexOf('.scroll-top-button {\n    bottom:'));
  assert.match(mobile, /bottom: 60px/);
  // Sharafat 95: the phone scroll-top offset is logical now
  // (inset-inline-end: var(--space-3), G49d spacing token) so it mirrors in Urdu mode.
  assert.match(mobile, /inset-inline-end: var\(--space-3\)/);
});

// Behaviour is untouched: same button, same id, same edit flow, and the
// per-field Save wiring from the earlier profile polish is still present.
// Polish #24 — the button moved from a re-rendered heading into static
// header markup, so the markup lives in index.html now and its listener
// attaches once at startup to the id directly.
test('Edit button wiring and per-field save wiring are unchanged', () => {
  const app = read('app.js');
  const html = read('index.html');
  assert.ok(html.includes('id="editProfileButton"'), 'Edit button markup must exist in the static header');
  assert.ok(html.includes('profile-edit-button'), 'Edit button class must exist in the static header');
  assert.ok(app.includes("$('#editProfileButton').addEventListener('click'"), 'Edit click listener must exist');
  assert.ok(app.includes('profileEditMode = true'), 'Edit must still open the edit flow');
  assert.ok(app.includes('profile-field-save'), 'per-field Save wiring from PR #813 must remain');
});
