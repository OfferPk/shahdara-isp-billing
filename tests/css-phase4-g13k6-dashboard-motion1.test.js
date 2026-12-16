// CSS Phase 4 G13k6 — dashboard motion tail 1 (dashboard.css
// only). Census at base: 21 transition declarations, every
// duration already on a motion token; 9 animation declarations
// whose durations (ambient flows, pulse, pop-in) have no exact
// motion token; z-index literals 2 and 1, below every z token;
// 21 line-height literals with no leading token; 31 box-shadow
// declarations — 9 on elevation-1, 1 on the shadow alias, 19
// literal shadows matching no elevation step, and 2 print
// `none` sites. Those two ride elevation-0, which is exactly
// none and defined once, so print output is identical in both
// themes. No new hex, no new tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const decls = (prop) => [...css.matchAll(new RegExp(prop + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13k6-1: elevation-0 is exactly none, defined once', () => {
  const defs = [...tokens.matchAll(/--elevation-0\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.deepEqual(defs, ['none']);
});

test('G13k6-2: both print shadow sites ride elevation-0', () => {
  assert.equal(css.split('box-shadow: var(--elevation-0);').length - 1, 2);
  assert.ok(!css.includes('box-shadow: none'));
  assert.ok(css.includes('.briefing-modal-card {'));
  assert.ok(css.includes('.briefing-slip {'));
});

test('G13k6-3: transition durations already fully tokenized', () => {
  const vals = decls('transition');
  assert.equal(vals.length, 21);
  for (const v of vals) {
    assert.ok(!/(?<![\w-])\d+(?:\.\d+)?m?s\b/.test(v.replace(/calc\([^)]*\)/g, '')),
      'no literal duration: ' + v);
    assert.ok(v.includes('var(--motion-'), 'motion token: ' + v);
  }
});

test('G13k6-4: animation, z and line-height censuses stay literal', () => {
  assert.equal(decls('animation').length, 9);
  // G13n5: the sticky tabs z rides --z-2 (exact value, named
  // by G13m3 for the small lane); the modal-table header z 1
  // has no exact token and stays literal.
  assert.deepEqual(decls('z-index').sort(), ['1', 'var(--z-2)']);
  assert.equal(decls('line-height').length, 21);
  // G13m2 added --leading-* tokens for the small lane; G13m8
  // rides the 17 exact-value dashboard longhands on them, the
  // 4 unmatched (1.35 x2, 1.55, 18px) stay literal.
  assert.ok(/--leading-1-5:/.test(tokens));
});

test('G13k6-5: shadow census — only the none sites converted', () => {
  const vals = decls('box-shadow');
  assert.equal(vals.length, 31);
  assert.equal(vals.filter((v) => v === 'var(--elevation-1)').length, 9);
  assert.equal(vals.filter((v) => v === 'var(--shadow)').length, 1);
  assert.equal(vals.filter((v) => v === 'var(--elevation-0)').length, 2);
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
});
