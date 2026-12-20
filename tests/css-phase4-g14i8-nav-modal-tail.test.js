// CSS Phase 4 G14i8 — nav modal tail widths naming slice.
// The 117-decl census left by G14i7 still held the modal
// tail widths as literals: five widths over nine
// declarations. Each now has an exact-meaning token
// (--modal-w-520/560/580/600/620), defined once in :root
// and never redefined for dark or print, so every modal
// consumer rides at the identical rendered value. The
// cross-meaning fences stay literal: the offline banner
// (520), the diagram SVGs (560/600) are not modals, and
// the 620 breakpoint name is never borrowed for a modal.
// Census 117 -> 108 in this slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;
const rule = (sel) => {
  const i = css.indexOf(`${sel} {`);
  assert.notEqual(i, -1, sel);
  return css.slice(i, css.indexOf('\n}', i));
};

const RIDES = [
  ['--modal-w-520', '520px', 3],
  ['--modal-w-560', '560px', 1],
  ['--modal-w-580', '580px', 2],
  ['--modal-w-600', '600px', 1],
  ['--modal-w-620', '620px', 2],
];

test('G14i8: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of RIDES) {
    const def = `${name}: ${value};`;
    assert.equal(tokens.split(def).length - 1, 1, def);
  }
  assert.equal(tokens.split('--space-8: 32px;').length - 1, 1);
});

test('G14i8: modal tail consumers ride their width token', () => {
  for (const [name, , sites] of RIDES) {
    assert.equal(count(new RegExp(`var\\(${name}\\)`, 'g')), sites, name);
  }
  assert.match(rule('.shortcuts-modal'),
    /max-width: var\(--modal-w-620\);\s*width: min\(var\(--modal-w-620\), 94vw\);/);
  assert.match(rule('.mobile-action-sheet'),
    /max-width: var\(--modal-w-560\);/);
  assert.match(rule('.command-palette-dialog'),
    /max-width: var\(--modal-w-600\);/);
  assert.match(rule('.network-health-modal'),
    /max-width: var\(--modal-w-520\);\s*width: min\(var\(--modal-w-520\), calc\(100vw - var\(--space-8\)\)\);/);
  assert.match(rule('.queue-modal'),
    /max-width: var\(--modal-w-520\);/);
  assert.match(rule('.enrollment-wizard-modal'),
    /max-width: var\(--modal-w-580\);/);
  assert.match(rule('.pending-actions-modal'),
    /max-width: var\(--modal-w-580\);/);
});

test('G14i8: cross-meaning fences stay literal', () => {
  assert.match(rule('.offline-sync-banner'), /max-width: 520px;/);
  assert.match(rule('.cleaning-diagram-svg'), /max-width: 560px;/);
  assert.match(rule('.vfl-expanded-svg'), /max-width: 600px;/);
  assert.equal(count(/var\(--bp-620\)/g), 0);
});

test('G14i8: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */);
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
