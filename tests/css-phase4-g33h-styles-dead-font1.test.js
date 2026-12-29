// CSS Phase 4 G33h — dead font names, styles.css section slice 1
// (first 4000 lines) + italic deletion.
// Prep: css-phase4-g33-prep.md options C + D. Inter is the one live
// English font: styles.css carries
// `body, body * { font-family: var(--font-sans) !important; }`
// and --font-sans is the Inter stack, so every Manrope / DM Sans
// name was dead text that never rendered (no @font-face for either
// family exists). Census at base: 193 dead mentions in styles.css
// (Manrope 87, DM Sans 106, comments included); this slice removes
// the 99 mentions in the first section (95 declaration sites now
// ride var(--font-sans) — the stack that already rendered), leaving
// 94 mentions for the second section slice. Italic: all 9
// `font-style: italic` sites deleted — no italic @font-face exists
// and font-synthesis is none, so they already rendered upright.
// Weight 800 is NOT unlocked here (separate decision, G33a); 800
// sites keep their text and current clamp behaviour. No new hex,
// no new tokens, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const css = strip(raw);
const firstSection = raw.split('\n').slice(0, 4000).join('\n');
const tokens = strip(read('tokens.css'));

test('G33h-1: no dead family name remains in the first section', () => {
  assert.ok(!/manrope/i.test(firstSection));
  assert.ok(!/dm sans/i.test(firstSection));
});

test('G33h-2: dead census for the remaining section is pinned', () => {
  // G33i slice 2 removed the remaining 94 mentions after line 4000;
  // the styles.css dead census is now zero (lane close-out).
  assert.equal((raw.match(/Manrope/g) || []).length, 0);
  assert.equal((raw.match(/DM Sans/g) || []).length, 0);
});

test('G33h-3: converted sites ride var(--font-sans)', () => {
  assert.equal((firstSection.match(/var\(--font-sans\)/g) || []).length, 102 /* batch23 install-editor font-sans +1 */);
  const defs = [...tokens.matchAll(/--font-sans\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(defs.length, 1);
  assert.ok(defs[0].startsWith('"Inter", system-ui'));
});

test('G33h-4: shorthand weight/size/leading preserved at sample sites', () => {
  // 800 stays 800 in the text (clamp behaviour unchanged; the
  // unlock decision is G33a, not this slice).
  assert.ok(css.includes('font:800 clamp(25px,3vw,34px)/1.08 var(--font-sans)'));
  assert.ok(firstSection.includes("font: 500 16px var(--font-sans)"));
});

test('G33h-5: italic declarations deleted, synthesis stays off', () => {
  assert.ok(!/font-style\s*:\s*italic/.test(css));
  assert.ok(css.includes('font-synthesis:none') || css.includes('font-synthesis: none'));
});
