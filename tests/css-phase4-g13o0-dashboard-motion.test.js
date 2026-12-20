// CSS Phase 4 G13o0 — dashboard motion (dashboard.css only).
// Census at base: 21 transitions, every duration already on a
// motion token; 9 animations — ambient flows (7s x2, 6s, 5s),
// pulse, pop-in x3 and one `none`. The pulse and pop-in
// durations are exact multiples of motion steps, so they ride
// calc on the scale at identical values (G31f precedent).
// Ambient flow durations have no exact sane multiple and stay
// literal, disclosed. (G13t7 later named the pop-in stagger step
// once, scoped to its section; computed delays unchanged.) Easing keywords
// stay: the ease token is a different curve, not `ease`.
// No new hex, no new tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const decls = (prop) => [...css.matchAll(new RegExp(prop + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13o0-1: motion steps the calc rides are exact', () => {
  assert.match(tokens, /--motion-med: 150ms;/);
  assert.match(tokens, /--motion-spin: 700ms;/);
});

test('G13o0-2: pulse rides calc, exact old duration', () => {
  assert.equal(css.split('animation: ds-pulse calc(var(--motion-spin) * 2) ease-in-out infinite;').length - 1, 1);
  assert.ok(!css.includes('ds-pulse 1.4s'));
});

test('G13o0-3: pop-in trio rides calc, delays untouched', () => {
  // G13t7: the 90ms stagger step is named once, scoped to the
  // section; tile delays are 0 / one step / two steps, so the
  // computed 0/90/180ms stagger is unchanged.
  assert.ok(css.includes('--total-install-pop-step: 90ms;'));
  for (const delay of ['0ms', 'var(--total-install-pop-step)',
    'calc(var(--total-install-pop-step) * 2)']) {
    assert.ok(css.includes(
      'animation: total-install-pop-in calc(var(--motion-med) * 3) ease-out ' + delay + ' backwards;'), delay);
  }
  assert.ok(!css.includes('total-install-pop-in .45s'));
});

test('G13o0-4: ambient flows ride the exact tokens', () => {
  // G13s6: the consumer slice rides the G13s3 exact-value
  // ambient tokens at identical durations; none stays.
  assert.equal(css.split('animation: summary-line-flow var(--motion-ambient-7s) linear infinite;').length - 1, 2);
  assert.equal(css.split('animation: total-install-strip-flow var(--motion-ambient-6s) linear infinite;').length - 1, 1);
  assert.equal(css.split('animation: total-install-sheen var(--motion-ambient-5s) linear infinite;').length - 1, 1);
  assert.equal(decls('animation').length, 10);
});

test('G13o0-5: transitions still fully tokenized, hex zero', () => {
  const vals = decls('transition');
  assert.equal(vals.length, 22); // slot2-css-1926 chevron transition
  for (const v of vals) assert.ok(v.includes('var(--motion-'), v);
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
});
