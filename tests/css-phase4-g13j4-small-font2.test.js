// CSS Phase 4 G13j4 — small sheets font tail 2.
// Seventeen convertible font-size literals across five
// small sheets now use the existing text tokens at
// identical values. The five 15px sites stay literal:
// the only 15px tokens are card-name and profile-header
// value sizes, neither semantically matches buttons,
// amounts or headings. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const TXT = new Set([10, 11, 12, 13, 14, 15, 16, 20, 24, 32]);
const lits = () => SMALL.flatMap((f) => {
  const css = strip(read(f)); const vals = [];
  for (const m of css.matchAll(/font-size\s*:\s*([^;{}]+)/g)) {
    for (const x of m[1].matchAll(/(-?[\d.]+)px/g)) vals.push(Number(x[1]));
  }
  return vals;
});
const count = (f, t) => strip(read(f))
  .split('font-size: var(' + t + ')').length - 1;

test('G13j4: text tokens carry the converted values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--text-tab: 13px', '--text-sm: 14px',
    '--text-xl: 24px']) {
    assert.ok(tokens.includes(t), t);
  }
});

test('G13j4: converted sheets use the text tokens', () => {
  assert.equal(count('bulk-collect.css', '--text-tab'), 1);
  assert.equal(count('field-view.css', '--text-xl'), 2);
  assert.equal(count('field-view.css', '--text-sm'), 1);
  assert.equal(count('payments-inbox.css', '--text-tab'), 10);
  assert.equal(count('payments-list.css', '--text-tab'), 1);
  assert.equal(count('profile-ui.css', '--text-tab'), 2);
});

test('G13j4: 15px sites ride --text-px-15, no card-name misuse', () => {
  for (const f of ['field-view.css', 'payments-inbox.css']) {
    const css = strip(read(f));
    assert.equal(css.includes('var(--text-card-name)'), false, f);
    assert.equal(css.includes('var(--text-phs-value)'), false, f);
  }
  assert.equal(lits().filter((v) => v === 15).length, 0); // G13o6
});

test('G13j4: small-lane font census after slice 2', () => {
  const all = lits();
  assert.equal(all.length, 0); // G13o6: 15px sites ride --text-px-15 and the profile clamp pair rides --text-px-22/30; no px font-size literal remains
  // 18 convertible by value: screen-router 13 for the
  // next slice plus the 5 semantic-blocked 15px sites.
  assert.equal(all.filter((v) => TXT.has(v)).length, 0); // G13o6: semantic-blocked 15px sites ride --text-px-15
});

test('G13j4: hex stays 0 across the small lane', () => {
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});
