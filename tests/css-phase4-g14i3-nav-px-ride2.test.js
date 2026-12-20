// CSS Phase 4 G14i3 — nav px ride 2 (border widths). The
// outline and inline-start accent bars still spelled their
// width literally inside var()-carrying declarations, so
// they sat outside the 222-decl census. --border-width-3
// and --border-width-4 already name those exact widths
// (defined once in :root, never redefined for dark or
// print), and border width is their exact meaning, so the
// sites ride them with no value able to move. The census
// stays 222 at this slice; var reads rise by the 19
// sites (the same PR then rides G14i4/G14i5 to 198).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14i3: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--border-width-3: 3px;', '--border-width-4: 4px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14i3: focus outlines ride the 3px border token', () => {
  assert.equal(count(/outline: var\(--border-width-3\) solid var\(--green\);/g), 11);
  assert.equal(count(/outline: 3px solid/g), 0);
});

test('G14i3: inline-start accent bars ride their border token', () => {
  assert.equal(count(/border-inline-start: var\(--border-width-4\) solid var\(/g), 7);
  assert.equal(count(/border-inline-start: var\(--border-width-3\) solid var\(/g), 1);
  assert.equal(count(/border-inline-start: [34]px solid/g), 0);
});

test('G14i3: census unmoved, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides (3 space/btn + 21 naming);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */); // G14i4-i5 rides in same PR
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
