// CSS Phase 3 P3-9 PR-C: button-height tokens. The 44px tap floor
// and 48px large-button sizes get tokens in tokens.css
// (--btn-min-h / --btn-min-h-lg, values equal to the literals they
// replace), and the five ui-feedback.css 48px min-height
// declarations migrate onto var(--btn-min-h-lg) with their
// !important kept exactly as-is — those !importants are load-bearing
// against the styles.css 44px floor (P3-9 prep: 62 of 63 button
// height !importants must stay). Zero visual change: probe proved
// identical computed heights before/after. The floor value itself
// and the qc-wa-btn 48 live in styles.css (PR-A's file) and migrate
// in a later same-file PR. No real customer data; no parity totals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const tokens = read('tokens.css');
const ui = read('ui-feedback.css');

function ruleBody(css, selector) {
  const i = css.indexOf(selector);
  assert.ok(i >= 0, `selector present: ${selector}`);
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('P3-9 PR-C: --btn-min-h tokens defined once at the literal values', () => {
  assert.equal(tokens.split('--btn-min-h:').length - 1, 1,
    '--btn-min-h defined exactly once');
  assert.equal(tokens.split('--btn-min-h-lg:').length - 1, 1,
    '--btn-min-h-lg defined exactly once');
  assert.ok(tokens.includes('--btn-min-h: 44px'),
    '44px equals the tap-floor literal it will replace');
  assert.ok(tokens.includes('--btn-min-h-lg: 48px'),
    '48px equals the large-button literal it replaces');
  const ease = tokens.indexOf('--motion-ease:');
  const btn = tokens.indexOf('--btn-min-h:');
  const brand = tokens.indexOf('--color-brand-700:');
  assert.ok(ease < btn && btn < brand,
    'button-height tokens sit between the motion group and brand');
});

const QUINTET = [
  'button.app-confirm-btn:not([hidden])',
  '#editProfileButton.profile-edit-button:not([hidden])',
  'button.profile-action-btn:not([hidden])',
  '#saveMohallaButton:not([hidden]), #cancelProfileEditButton:not([hidden])',
  '#addCustomerDialog .add-customer-actions > button:not([hidden])',
];

test('P3-9 PR-C: the five ui-feedback 48px rules use the token, !important kept', () => {
  for (const selector of QUINTET) {
    const body = ruleBody(ui, selector);
    assert.match(body, /min-height: var\(--btn-min-h-lg\) !important;/,
      `${selector} migrated to var(--btn-min-h-lg) with !important intact`);
    assert.ok(!body.includes('min-height: 48px'),
      `${selector} carries no literal 48px min-height any more`);
  }
  assert.equal(ui.split('var(--btn-min-h-lg)').length - 1, 5,
    'exactly five token uses in ui-feedback.css');
});

test('P3-9 PR-C: no literal 48px !important min-height left in ui-feedback.css', () => {
  assert.ok(!ui.includes('min-height: 48px !important'),
    'the quintet was the whole !important set in this file');
  // Scope boundary, pinned so a later migration updates it on purpose:
  // the plain payment-form 48px pair (no !important, dead against the
  // floor as min-height) is 4aa/4f territory, not this slice.
  assert.equal(ui.split('min-height: 48px;').length - 1, 2,
    'plain payment-form 48px pair untouched');
  // Deferred, documented: .cust-density-toggle is a <button>
  // (ui-feedback.js createElement), so its 44px !important restates
  // the floor and is removable zero-change in a later same-file PR.
  assert.match(ruleBody(ui, '.cust-density-toggle:not([hidden])'),
    /min-height: 44px !important;/,
    'cust-density-toggle literal left for its own removal PR');
});

test('P3-9 PR-C: P3-6 spinner rules undisturbed', () => {
  const body = ruleBody(ui, '.btn-spinner, #saveMohallaButton.is-saving::before');
  assert.match(body, /animation:\s*pf-spin var\(--motion-spin\) linear infinite;/,
    'shared spinner declaration intact');
  assert.match(ruleBody(ui, 'button[aria-busy="true"]'),
    /pointer-events: none;/, 'busy-button tap guard intact');
});
