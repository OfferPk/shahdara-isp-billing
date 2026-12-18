// CSS Phase 4 G13r6 — dashboard tail close-out
// (dashboard.css only). Census at base: font-size literals
// 14.5px x1 and flagged 15.5px x1, line-height literals
// 1.35 x2 / 1.55 x1 / 18px x1, z-index literal 1 x1,
// ambient animation durations 7s/6s/5s, and 19 literal
// shadows. Exactly one of these has an exact token today:
// the 18px line-height rides --leading-px-18 (defined once
// in tokens.css, never redefined for dark). The rest have
// no exact token and stay literal — disclosed and pinned
// below, not approximated — until a tokens.css slice names
// their exact values. No new hex, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const count = (re) => [...css.matchAll(re)].length;

test('G13r6-1: the 18px line-height rides the exact token', () => {
  assert.ok(css.includes(
    '.collector-rank-tag {\n  display: inline-block;\n' +
    '  width: var(--space-4-5);\n  height: var(--space-4-5);\n' + // G14g1: icon size rides the step
    '  line-height: var(--leading-px-18);'));
  assert.equal(count(/line-height:\s*18px;/g), 0);
  // Defined once at the identical value, never redefined.
  assert.equal([...tokens.matchAll(/--leading-px-18\s*:/g)].length, 1);
  assert.ok(tokens.includes('--leading-px-18: 18px;'));
});

test('G13r6-2: font tail rides the exact tokens', () => {
  // G13s2: the consumer slice rides the G13r9 exact-value
  // tokens at the identical rendered sizes, flag kept.
  assert.equal(count(/font-size:\s*14\.5px;/g), 0);
  assert.equal(count(/font-size:\s*15\.5px !important;/g), 0);
  assert.equal(count(/font-size:\s*var\(--text-px-14-5\);/g), 1);
  assert.equal(count(/font-size:\s*var\(--text-px-15-5\) !important;/g), 1);
  assert.ok(tokens.includes('--text-px-14-5: 14.5px;'));
  assert.ok(tokens.includes('--text-px-15-5: 15.5px;'));
});

test('G13r6-3: unitless leading tail rides the tokens', () => {
  // G13s2: the consumer slice rides the G13r9 exact-value
  // tokens; no unitless literal longhand remains.
  assert.equal(count(/line-height:\s*1\.35;/g), 0);
  assert.equal(count(/line-height:\s*1\.55;/g), 0);
  assert.equal(count(/line-height:\s*var\(--leading-1-35\);/g), 2);
  assert.equal(count(/line-height:\s*var\(--leading-1-55\);/g), 1);
  assert.ok(tokens.includes('--leading-1-35: 1.35;'));
  assert.ok(tokens.includes('--leading-1-55: 1.55;'));
});

test('G13r6-4: z tail rides --z-1', () => {
  // G13s2: the consumer slice rides the G13r9 --z-1 token
  // at the identical rendered step.
  assert.equal(count(/z-index:\s*1;/g), 0);
  assert.equal(count(/z-index:\s*var\(--z-1\);/g), 1);
  assert.equal(count(/z-index:\s*var\(--z-2\);/g), 1);
  assert.ok(tokens.includes('--z-1: 1;'));
});

test('G13r6-5: ambient motion and shadow tails pinned', () => {
  // G13s6: ambient loops ride the G13s3 exact-value tokens
  // (not calc multiples of the interaction steps), closing
  // the ambient tail at identical durations.
  assert.equal(count(/animation:\s*summary-line-flow var\(--motion-ambient-7s\) /g), 2);
  assert.equal(count(/animation:\s*total-install-strip-flow var\(--motion-ambient-6s\) /g), 1);
  assert.equal(count(/animation:\s*total-install-sheen var\(--motion-ambient-5s\) /g), 1);
  const shadows = [...css.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(shadows.length, 33); // slot4 focus ring: two inset rings
  // G13t0/G13t5: all literals ride exact-value tokens.
  assert.equal(shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')).length, 0); // slot4 inset rings
});
