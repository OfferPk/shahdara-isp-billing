// CSS Phase 4 G13t6 — tokens nav tail.
// The last exact font/leading literals nav.css renders
// with (11.5px x4, 13.5px, rem 0.7 / 0.72 x3 / 0.84 /
// 0.86 / 1.1 / 1.8, line-height 1.1; G13t1 audit) are
// named at identical values on the established
// --text-px-* / --text-rem-* / --leading-* spellings.
// Naming only: no consumer rides them in this slice, so
// nothing renders differently in either theme. Each is
// defined once in :root and never redefined for dark.
// No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (css, t) => css.split(t).length - 1;

const PX = [
  ['--text-px-11-5', '11.5px'],
  ['--text-px-13-5', '13.5px'],
];
const REM = [
  ['--text-rem-0-7', '0.7rem'],
  ['--text-rem-0-72', '0.72rem'],
  ['--text-rem-0-84', '0.84rem'],
  ['--text-rem-0-86', '0.86rem'],
  ['--text-rem-1-1', '1.1rem'],
  ['--text-rem-1-8', '1.8rem'],
];

test('G13t6-1: px tail tokens defined once at exact values', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of PX) {
    assert.equal(count(tokens, name + ':'), 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13t6-2: rem tail tokens defined once at exact values', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of REM) {
    assert.equal(count(tokens, name + ':'), 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13t6-3: leading tail token defined once at exact value', () => {
  const tokens = read('tokens.css');
  assert.equal(count(tokens, '--leading-1-1:'), 1);
  assert.ok(tokens.includes('--leading-1-1: 1.1;'));
  // Neighbouring steps stay put, so 1-1 can never be
  // read as the 1 or 1.15 step.
  assert.ok(tokens.includes('--leading-1: 1;'));
  assert.ok(tokens.includes('--leading-1-15: 1.15;'));
});

test('G13t6-4: nav census closed by consumer (G13t8)', () => {
  const nav = strip(read('nav.css'));
  const lit = (v) => (nav.match(new RegExp('(?<![\\d.])' +
    v.replace('.', '\\.') + '\\b', 'g')) || []).length;
  assert.equal(lit('11.5px'), 0); // G13t8 consumer
  assert.equal(lit('13.5px'), 0); // G13t8 consumer
  assert.equal(lit('0.7rem'), 0); // G13t8 consumer
  assert.equal(lit('0.72rem'), 0); // G13t8 consumer
  assert.equal(lit('0.84rem'), 0); // G13t8 consumer
  assert.equal(lit('0.86rem'), 0); // G13t8 consumer
  assert.equal(lit('1.1rem'), 0); // G13t8 consumer
  assert.equal(lit('1.8rem'), 0); // G13t8 consumer
  assert.equal((nav.match(/line-height:\s*1\.1\s*;/g) || []).length, 0); // G13t8
});

test('G13t6-5: consumer rides tokens (G13t8), nav hex stays 0', () => {
  const nav = strip(read('nav.css'));
  for (const [name] of [...PX, ...REM, ['--leading-1-1']]) {
    assert.ok(count(nav, 'var(' + name + ')') >= 1, name); // G13t8
  }
  assert.equal(nav.match(/#[0-9a-fA-F]{3,8}\b/g), null);
});
