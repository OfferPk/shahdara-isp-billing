// Eyebrow RTL letter-spacing reset (bug-log 2026-12-17 21:52 PKT).
// .eyebrow carries English tracking (styles.css letter-spacing:1.1px,
// plus .08em heading variants). In Urdu mode the translated eyebrows
// inherit that tracking; WebKit/Safari applies letter-spacing inside
// cursive Arabic script and breaks the letter joins. The reset lives
// in nav.css RTL typography block: nav.css is unlayered while
// styles.css sits in a layer, so the reset wins the cascade
// without !important. English mode tracking is untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('eyebrow RTL: letter-spacing reset for rtl and lang-ur', () => {
  assert.match(nav, /\[dir="rtl"\] \.eyebrow,\s*\.lang-ur \.eyebrow \{\s*letter-spacing: normal;\s*\}/);
  assert.equal((nav.match(/letter-spacing: normal;/g) || []).length, 1);
});

test('eyebrow RTL: English tracking source still present, fences hold', () => {
  const styles = read('styles.css');
  assert.ok(styles.includes('.eyebrow{font-size:10px;font-weight:700;letter-spacing:1.1px;'));
  const decls = [...nav.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */); // G14i8: 9 modal-width rides // G14i6 control ride
  assert.equal(px.filter(([p]) => p === 'letter-spacing').length, 0);
});
