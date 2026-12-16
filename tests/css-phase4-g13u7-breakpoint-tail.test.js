// CSS Phase 4 G13u7 — breakpoint tail audit + scale registry.
// Census at fresh base: every sheet except styles.css already
// sits on the de-facto width scale (plus the nav drawer
// boundary); the whole rare tail — the small-phone, mid and
// wide one-offs — lives in styles.css alone, which another
// lane held at spawn, so this slice does not touch it. What
// lands instead: the scale itself is named once in tokens.css
// at its exact values (media conditions cannot read custom
// properties, so no sheet literal changes and no pixel moves),
// and the census below pins both halves — no new rare value
// may creep into a free sheet, and the styles tail may only
// shrink when its own lane aligns it onto the scale.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SHEETS = ['bulk-collect.css', 'components.css', 'customer-import.css',
  'dark-contrast.css', 'dashboard.css', 'field-view.css', 'inter-font.css',
  'nav.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css', 'styles.css',
  'tokens.css', 'ui-feedback.css', 'urdu-font.css'];
const SCALE = [380, 480, 620, 640, 700, 800, 900, 1024, 1150];

function census(file) {
  const counts = new Map();
  for (const m of strip(read(file)).matchAll(/@media([^{]*)/g)) {
    for (const w of m[1].matchAll(
      /(?:(?:max|min)-width\s*:\s*|width\s*[<>]=?\s*)([0-9.]+)px/g)) {
      const value = Number(w[1]);
      counts.set(value, (counts.get(value) || 0) + 1);
    }
  }
  return counts;
}

test('G13u7: the breakpoint scale is named once at exact values', () => {
  const tokens = read('tokens.css');
  for (const value of SCALE) {
    const def = `  --bp-${value}: ${value}px;`;
    assert.equal(tokens.split(def).length - 1, 1, def);
    assert.equal(tokens.split(`--bp-${value}:`).length - 1, 1,
      `--bp-${value} redefined`);
  }
});

test('G13u7: no sheet outside styles.css carries a rare width', () => {
  for (const file of SHEETS) {
    if (file === 'styles.css') continue;
    for (const value of census(file).keys()) {
      assert.ok(SCALE.includes(value), `${file}: rare width ${value}`);
    }
  }
});

test('G13u7: the styles rare tail is pinned at its census', () => {
  const styles = census('styles.css');
  const rare = Object.fromEntries(
    [...styles].filter(([value]) => !SCALE.includes(value))
      .sort((a, b) => a[0] - b[0]));
  // G13v8: the styles lane aligned the tail onto the scale;
  // only the held 320 site remains for its final slice.
  assert.deepEqual(rare, { 320: 1 });
});

test('G13u7: every scale step is in live use somewhere', () => {
  const used = new Set();
  for (const file of SHEETS) {
    for (const value of census(file).keys()) used.add(value);
  }
  for (const value of SCALE) assert.ok(used.has(value), `${value} unused`);
});

test('G13u7: range-syntax boundaries stay closed', () => {
  const styles = strip(read('styles.css'));
  const nav = strip(read('nav.css'));
  assert.equal(styles.split('@media (width > 700px)').length - 1, 3);
  assert.equal(styles.split('@media (width > 800px)').length - 1, 1);
  assert.equal(styles.split('@media (width > 1150px)').length - 1, 2);
  assert.equal(nav.split('@media (width < 1024px)').length - 1, 1);
  assert.ok(!/@media ?\(max-width: ?900px\)/.test(styles));
});
