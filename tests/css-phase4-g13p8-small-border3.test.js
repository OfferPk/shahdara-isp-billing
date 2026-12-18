// CSS Phase 4 G13p8 — small border widths, third slice
// (profile-ui.css + ui-feedback.css only). Census at base:
// 59 literal 1px border sites left across the four remaining
// small sheets after G13p4. --border-width holds exactly 1px,
// defined once in tokens.css and never redefined for dark,
// so this bounded slice — all 12 profile-ui sites and all
// 9 ui-feedback sites — rides it at the identical value.
// The other two sheets and the 2/4px accents stay literal
// for later slices — not approximated. No new hex/token,
// no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const profile = strip(read('profile-ui.css'));
const ui = strip(read('ui-feedback.css'));
const tokens = strip(read('tokens.css'));
const widths = (css) => [...css.matchAll(
  /border(?:-(?:top|right|bottom|left|inline-start|inline-end))?\s*:\s*([0-9.]+px|var\(--border-width[^)]*\))/g)]
  .map((m) => m[1]);

test('G13p8-1: profile-ui census — 14 token, no literal 1px', () => {
  const w = widths(profile);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 14); // installation slotc category contrast pair
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13p8-2: ui-feedback census — 10 token, no literal 1px', () => {
  const w = widths(ui);
  assert.equal(w.filter((v) => v === 'var(--border-width)').length, 10); // customers stack summary border
  assert.equal(w.filter((v) => v === '1px').length, 0);
});

test('G13p8-3: accent widths ride exact tokens (G13q8)', () => {
  assert.ok(widths(profile).includes('var(--border-width-2)'));
  assert.ok(widths(ui).includes('var(--border-width-2)'));
  assert.ok(widths(ui).includes('var(--border-width-4)'));
});

test('G13p8-4: token defined once at exactly 1px, samples ride it', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
  assert.ok(profile.includes('.empty-months { border: var(--border-width) solid var(--line);'));
  assert.ok(profile.includes('.empty-month-paid { border: var(--border-width) solid CanvasText; }'));
  assert.ok(ui.includes('.tsx-icon { border: var(--border-width) solid CanvasText; }'));
  assert.ok(ui.includes('border-top: var(--border-width) solid var(--line);'));
});

test('G13p8-5: important census unmoved in the two sheets', () => {
  assert.equal((profile.match(/!important/g) || []).length, 0);
  assert.equal((ui.match(/!important/g) || []).length, 12); // G13u2: 8 toast/delete flags demoted
});
