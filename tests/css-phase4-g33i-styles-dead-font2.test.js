// CSS Phase 4 G33i — dead font names, styles.css section slice 2
// (after line 4000), lane close-out for styles.css.
// Prep: css-phase4-g33-prep.md options C + D. Inter is the one live
// English font: styles.css carries
// `body, body * { font-family: var(--font-sans) !important; }`
// and --font-sans is the Inter stack, so every Manrope / DM Sans
// name was dead text that never rendered (no @font-face for either
// family exists). Census at base: 94 dead mentions in styles.css
// (Manrope 48, DM Sans 46, all after line 4000, all inside font
// declarations); this slice converts all 94 sites to
// var(--font-sans) — the stack that already rendered — closing the
// styles.css dead census at zero. Weight 800 is NOT unlocked here
// (separate decision, G33a, held for the owner's word); 800 sites
// keep their text and current clamp behaviour. No new hex, no new
// tokens, parity untouched. Tail: components.css still carries a
// few dead mentions for its own lane slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const css = strip(raw);
const secondSection = raw.split('\n').slice(4000).join('\n');
const tokens = strip(read('tokens.css'));

test('G33i-1: no dead family name remains anywhere in styles.css', () => {
  assert.ok(!/manrope/i.test(raw));
  assert.ok(!/dm sans/i.test(raw));
});

test('G33i-2: second-section sites ride var(--font-sans)', () => {
  assert.equal((raw.match(/var\(--font-sans\)/g) || []).length, 201 /* batch23 install-editor font-sans +1 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */);
  assert.ok(secondSection.includes('font: 500 16px var(--font-sans)'));
  assert.ok(secondSection.includes('font-family: var(--font-sans)'));
});

test('G33i-3: --font-sans is the single Inter stack definition', () => {
  const defs = [...tokens.matchAll(/--font-sans\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(defs.length, 1);
  assert.ok(defs[0].startsWith('"Inter", system-ui'));
});

test('G33i-4: shorthand weight/size/leading preserved at sample sites', () => {
  // 800 stays 800 in the text (clamp behaviour unchanged; the
  // unlock decision is G33a, not this slice).
  assert.ok(css.includes('font: 800 26px var(--font-sans)'));
  assert.ok(css.includes('font: 700 14.5px/1.2 var(--font-sans)'));
  assert.ok(css.includes("font:700 15px var(--font-sans)"));
});

test('G33i-5: italic stays deleted, synthesis stays off', () => {
  assert.ok(!/font-style\s*:\s*italic/.test(css));
  assert.ok(css.includes('font-synthesis:none') || css.includes('font-synthesis: none'));
});
