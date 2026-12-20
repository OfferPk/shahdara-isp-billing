// CSS Phase 4 G13s6 — dashboard ambient (dashboard.css only).
// The four ambient loop sites ride the G13s3 exact-value
// tokens at identical durations: summary flow twice, strip
// flow and sheen once each. That closes the dashboard
// ambient motion tail; the pop-in delays stayed literal then
// (G13t7 later named the stagger step, scoped to the section),
// and the literal shadows stay pinned (G13r6).
// No new hex, no new tokens, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const count = (needle) => css.split(needle).length - 1;

test('G13s6-1: summary flow rides the 7s token twice', () => {
  assert.equal(count(
    'animation: summary-line-flow var(--motion-ambient-7s) linear infinite;'), 2);
  assert.ok(!css.includes('summary-line-flow 7s'));
  assert.ok(tokens.includes('--motion-ambient-7s: 7s;'));
});

test('G13s6-2: strip flow rides the 6s token once', () => {
  assert.equal(count(
    'animation: total-install-strip-flow var(--motion-ambient-6s) linear infinite;'), 1);
  assert.ok(!css.includes('total-install-strip-flow 6s'));
  assert.ok(tokens.includes('--motion-ambient-6s: 6s;'));
});

test('G13s6-3: sheen rides the 5s token once', () => {
  assert.equal(count(
    'animation: total-install-sheen var(--motion-ambient-5s) linear infinite;'), 1);
  assert.ok(!css.includes('total-install-sheen 5s'));
  assert.ok(tokens.includes('--motion-ambient-5s: 5s;'));
});

test('G13s6-4: no literal animation duration remains', () => {
  const vals = [...css.matchAll(/animation\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(vals.length, 10); // slot2-css-1926 spinner
  for (const v of vals) {
    if (v === 'none') continue;
    assert.ok(v.includes('var(--motion-'), v);
  }
});

test('G13s6-5: pop-in delays and hex census untouched', () => {
  // G13t7: delays ride the scoped 90ms stagger step (0 / 1x / 2x),
  // computed stagger still exactly 0/90/180ms.
  assert.ok(css.includes('--total-install-pop-step: 90ms;'));
  for (const delay of ['0ms', 'var(--total-install-pop-step)',
    'calc(var(--total-install-pop-step) * 2)']) {
    assert.ok(css.includes(
      'animation: total-install-pop-in calc(var(--motion-med) * 3) ease-out ' +
      delay + ' backwards;'), delay);
  }
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
  assert.equal([...css.matchAll(/!important/g)].length, 19);
});
