import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const components = read('components.css');
const tokens = read('tokens.css');

// Priority Add Customer (babar 2026-12-18) F3/F4/F9 CSS cluster.
// Pattern-fake data only; no customer data in this file.

test('F3: dark duplicate guidance/reasons inherit the review colour, no new hex', () => {
  const block = styles.match(
    /\[data-theme="dark"\] \.duplicate-customer-guidance,\s*\[data-theme="dark"\] \.duplicate-match-reasons \{([^}]*)\}/);
  assert.ok(block, 'dark twin exists for both selectors');
  assert.match(block[1], /color:\s*inherit/);
  assert.ok(!/#[0-9a-f]{3,8}/i.test(block[1]), 'token only, no hex in the dark twin');
  assert.match(styles, /\[data-theme="dark"\] \.duplicate-customer-review \{[^}]*color: rgb\(252 211 77\)/, 'inherited colour measured 11.6:1 on the review, 11.2:1 on the match card');
});

test('F4: open-existing profile button clears the 44px tap floor', () => {
  assert.match(styles, /\.duplicate-customer-match>\.secondary-button\{justify-self:start;min-height:44px\}/);
  assert.ok(!styles.includes('.duplicate-customer-match>.secondary-button{justify-self:start;min-height:42px}'),
    'the 42px rule that beat the global floor is gone');
});

test('F4: Add Customer close is 44px scoped, global 34px sweep untouched', () => {
  assert.match(styles,
    /#addCustomerDialog \.close-button\{width:44px;height:44px;min-width:44px;min-height:44px\}/);
  assert.match(components, /\.close-button,[\s\S]{0,400}?width:\s*34px/,
    'other modals keep the unified 34px close (parent decision D1)');
});

test('F9: draft Discard never wraps its word and clears 44px', () => {
  const block = styles.match(/\.draft-discard-btn \{([^}]*)\}/);
  assert.ok(block, 'discard rule exists');
  assert.match(block[1], /flex-shrink:\s*0/);
  assert.match(block[1], /white-space:\s*nowrap/);
  assert.match(block[1], /min-height:\s*44px/);
});
