// CSS Phase 4 G13l0 — tokens radius naming, small lane.
// The small-lane radius census (G13j0) held 17 px values
// with no exact token: 5/6/9/16px sites plus one derived
// calc. This slice names the four exact values as radius
// tokens in tokens.css and rides all 16 literal sites on
// them, value-identical in both themes (defined once,
// never redefined for dark). The derived calc stays.
// No visual change, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const lane = () => SMALL.map((f) => strip(read(f))).join('\n');
const count = (t) => lane().split(t).length - 1;

test('G13l0: radius tokens defined once at exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-5: 5px;', '--radius-6: 6px;',
    '--radius-9: 9px;', '--radius-16: 16px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G13l0: existing radius scale unmoved', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-none: 0;', '--radius-xs: 8px;',
    '--radius-sm: 10px;', '--radius-md: 14px;',
    '--radius-lg: 18px;', '--radius-xl: 24px;',
    '--radius-pill: 999px;']) {
    assert.ok(tokens.includes(t), t);
  }
});

test('G13l0: all 16 literal sites ride the named tokens', () => {
  assert.equal(count('var(--radius-5)'), 1); // ci-note code
  assert.equal(count('var(--radius-6)'), 5); // inbox 1 + screen-router 4
  assert.equal(count('var(--radius-9)'), 4); // bulk 1 + customer-import 3
  assert.equal(count('var(--radius-16)'), 6); // inbox 4 + screen-router 2
});

test('G13l0: no literal radius px left except derived calc', () => {
  const vals = [...lane().matchAll(/border-radius\s*:\s*([^;{}]+)/g)]
    .flatMap((m) => [...m[1].matchAll(/(-?[\d.]+)px/g)]
      .map((x) => Number(x[1])));
  assert.deepEqual(vals, [2]); // calc(var(--radius-sm) - 2px)
  assert.ok(strip(read('profile-ui.css'))
    .includes('border-radius: calc(var(--radius-sm) - 2px);'));
});

test('G13l0: small-lane hex stays 0', () => {
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});
