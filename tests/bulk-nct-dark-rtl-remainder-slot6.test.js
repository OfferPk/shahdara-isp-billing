// Slot6 deliberate-remainder close-out: bulk-collect + new-customer-tag
// re-audited 1-1 after item31/nct RTL. Two real remainders fixed:
// the mohalla pill edge fade had no RTL mirror, and the dark current
// customer-card accent bar sat physical-left. Everything else left is
// deliberate and fenced here so a later sweep does not flip it:
// numeric amounts stay right, the method-sheet group labels are
// hardcoded Latin ('Digital / Bank') so their tracking is safe, the
// caret rotate and zero-x shadows are direction-free, and the 145deg
// card gradients match their light twins in styles.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const bulk = read('bulk-collect.css');
const nct = read('new-customer-tag.css');
const dark = read('dark-contrast.css');

test('slot6w: mohalla pill fade mirrors in RTL, LTR unchanged', () => {
  assert.ok(bulk.includes('mask-image: linear-gradient(to right, black 96%, transparent)'));
  assert.ok(bulk.includes('[dir="rtl"] .bc-mohalla-pills { mask-image: linear-gradient(to left, black 96%, transparent); -webkit-mask-image: linear-gradient(to left, black 96%, transparent); }'));
});

test('slot6w: dark current-card accent bar mirrors in RTL', () => {
  assert.ok(dark.includes('box-shadow: inset 3px 0 0 var(--dk-accent);'));
  assert.ok(dark.includes('[dir="rtl"][data-theme="dark"] .customer-select.customer-profile-card-open[aria-current="true"]'));
  assert.ok(dark.includes('box-shadow: inset -3px 0 0 var(--dk-accent);'));
});

test('slot6w: deliberate remainders stay pinned (bulk + nct + dark)', () => {
  assert.equal((bulk.match(/text-align: right;/g) || []).length, 1); // bc amount numeric
  assert.equal((nct.match(/text-align: right;/g) || []).length, 1); // nct amount numeric
  assert.equal((nct.match(/letter-spacing/g) || []).length, 0);
  assert.ok(bulk.includes('.bc-sheet-group {') && bulk.includes('letter-spacing: 0.04em;')); // Latin label
  assert.ok(bulk.includes('transform: rotate(180deg);')); // caret, direction-free
  assert.equal((dark.match(/linear-gradient\(145deg/g) || []).length, 3); // light-twin diagonal
  for (const css of [bulk, nct, dark]) {
    assert.ok(!/(margin|padding|border)-(left|right)\s*:/.test(css));
    assert.ok(!/text-align:\s*left/.test(css));
  }
});
