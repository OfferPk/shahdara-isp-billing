// CSS Phase 3 P3-6: shared button spinner. The profile-save
// .is-saving ring in ui-feedback.css is generalized into ONE shared
// pattern — a .btn-spinner element for any busy button, plus the
// existing profile-save ::before swap — sharing a single declaration
// and the existing pf-spin keyframes. Duration moves from the
// literal .7s to the --motion-spin token (700ms, same speed).
// Profile save is the only wired button; its JS wiring (is-saving +
// aria-busy + double-tap guard) already existed and is pinned here.
// Save Payment keeps its own overlay spinner (item 38 / PR #1693)
// and is deliberately NOT wired to this pattern in this slice.
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const tokens = read('tokens.css');
const ui = read('ui-feedback.css');
const app = read('app.js');

function ruleBody(css, selector) {
  const i = css.indexOf(selector);
  assert.ok(i >= 0, `selector present: ${selector}`);
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('P3-6: --motion-spin token defined once at 700ms with the motion group', () => {
  assert.equal(tokens.split('--motion-spin:').length - 1, 1,
    '--motion-spin defined exactly once');
  assert.ok(tokens.includes('--motion-spin: 700ms'),
    '700ms preserves the old literal .7s speed');
  const slow = tokens.indexOf('--motion-slow:');
  const spin = tokens.indexOf('--motion-spin:');
  const ease = tokens.indexOf('--motion-ease:');
  assert.ok(slow < spin && spin < ease,
    '--motion-spin sits inside the --motion-* group');
});

test('P3-6: one shared rule serves .btn-spinner and profile-save ::before', () => {
  const body = ruleBody(ui, '.btn-spinner, #saveMohallaButton.is-saving::before');
  assert.match(body, /animation:\s*pf-spin var\(--motion-spin\) linear infinite;/,
    'tokenized duration, existing pf-spin keyframes');
  assert.ok(!body.includes('!important'),
    'no !important, so the reduced-motion global kill still wins');
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(body),
    'no hard-coded hex — currentColor follows light/dark button colour');
  assert.match(body, /border:\s*var\(--border-width-2\) solid currentColor;/); // G13q8: exact accent token carries 2px
  assert.match(body, /border-right-color:\s*transparent;/);
  assert.match(body, /border-radius:\s*50%;/);
  // The old literal duration is gone from the file.
  assert.ok(!ui.includes('pf-spin .7s'), 'literal .7s replaced by the token');
  assert.equal(ui.split('animation: pf-spin').length - 1, 1,
    'exactly one pf-spin animation declaration (P3-5 inventory holds)');
});

test('P3-6: no new spinner keyframes — pf-spin defined exactly once tree-wide', () => {
  const cssFiles = readdirSync(root).filter((f) => f.endsWith('.css'));
  const defs = cssFiles.flatMap((f) =>
    [...read(f).matchAll(/@keyframes\s+pf-spin\b/g)].map(() => f));
  assert.deepEqual(defs, ['ui-feedback.css'],
    'pf-spin keyframes exist once, in ui-feedback.css');
});

test('P3-6: fixed slot — check and spinner share the 14px width, no jump', () => {
  const check = ruleBody(ui, "#saveMohallaButton::before {");
  assert.match(check, /content:\s*'✓';/, 'idle state still shows the check');
  assert.match(check, /width:\s*14px;/, 'check slot is fixed at 14px');
  assert.match(check, /flex:\s*none;/, 'check slot never shrinks');
  const spin = ruleBody(ui, '.btn-spinner, #saveMohallaButton.is-saving::before');
  assert.match(spin, /width:\s*14px;/);
  assert.match(spin, /height:\s*14px;/);
  assert.match(spin, /flex:\s*none;/, 'spinner never shrinks beside a long label');
  assert.match(spin, /box-sizing:\s*border-box;/,
    'rendered ring is exactly 14px including its border');
  assert.match(spin, /display:\s*inline-block;/,
    '.btn-spinner span renders inline beside a label');
});

test('P3-6: busy buttons take no taps while aria-busy', () => {
  const body = ruleBody(ui, 'button[aria-busy="true"]');
  assert.match(body, /pointer-events:\s*none;/,
    'double-tap blocked at the tap layer while busy');
  // The older payment-form busy dim is untouched and still wins by
  // specificity for that one form.
  const pay = ruleBody(ui, '.payment-form .primary-button[aria-busy="true"]');
  assert.match(pay, /opacity:\s*\.7;/);
  assert.match(pay, /cursor:\s*progress;/);
});

test('P3-6: profile save wiring — guard, busy flags set and always cleared', () => {
  assert.ok(app.includes(
    "if (saveProfileButton?.classList.contains('is-saving')) return;"),
    'second click while saving returns at once (JS guard)');
  assert.ok(app.includes("saveProfileButton?.classList.add('is-saving');"),
    'save start adds .is-saving (spinner swaps in)');
  assert.ok(app.includes("saveProfileButton?.setAttribute('aria-busy', 'true');"),
    'save start sets aria-busy (tap lock + AT state)');
  assert.equal(app.split("saveProfileButton?.classList.remove('is-saving');").length - 1, 2,
    'is-saving cleared on both success and error paths');
  assert.equal(app.split("saveProfileButton?.removeAttribute('aria-busy');").length - 1, 2,
    'aria-busy cleared on both success and error paths');
  // Form-close cleanup in syncProfileSaveHint clears a stuck state.
  assert.ok(app.includes("save.classList.remove('is-saving');"),
    'closing the form clears any stuck saving state');
  assert.ok(app.includes("save.removeAttribute('aria-busy');"),
    'closing the form clears any stuck aria-busy');
});

test('P3-6: Save Payment is NOT wired here — .btn-spinner lives in CSS only', () => {
  const codeFiles = readdirSync(root)
    .filter((f) => f.endsWith('.js') || f.endsWith('.html'));
  const users = codeFiles.filter((f) => read(f).includes('btn-spinner'));
  assert.deepEqual(users, [],
    'no JS/HTML uses .btn-spinner yet (item 38 owns Save Payment)');
  assert.ok(!app.includes('save-payment-spinner'),
    'the PR #1693 overlay spinner is not adopted or duplicated here');
});

test('P3-6: reduced motion — global kill stops the shared spinner', () => {
  const styles = read('styles.css');
  assert.match(styles,
    /@media \(prefers-reduced-motion: reduce\) \{\s*html \{ scroll-behavior: auto; \}\s*\*, \*::before, \*::after \{[^}]*animation: none !important;/,
    'styles.css global reduce kill covers ::before and elements alike');
  // A static ring still reads as busy under reduce: the arc gap
  // (transparent right border) is shape, not motion.
  const spin = ruleBody(ui, '.btn-spinner, #saveMohallaButton.is-saving::before');
  assert.match(spin, /border-right-color:\s*transparent;/,
    'static arc remains visible when animation is killed');
});
