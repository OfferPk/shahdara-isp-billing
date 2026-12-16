// CSS Phase 4 G33d — dead font names, dashboard lane
// (dashboard.css only). Prep: css-phase4-g33-prep.md option C.
// Inter is the one live English font: styles.css carries
// `body, body * { font-family: var(--font-sans) !important; }`
// and --font-sans is the Inter stack, so every Manrope / DM Sans
// name in dashboard.css was dead text that never rendered (no
// @font-face for either family exists). Census at base: 50 dead
// mentions (Manrope 32, DM Sans 18), 49 inside `font:` shorthands
// and 1 longhand. All now ride var(--font-sans) — the stack that
// already rendered — so this is a visual no-op in both themes.
// Weight 800 is NOT unlocked here (separate decision, G33a).
// No new hex, no new tokens, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

test('G33d-1: no dead family name remains in dashboard.css', () => {
  assert.ok(!/manrope/i.test(css));
  assert.ok(!/dm sans/i.test(css));
});

test('G33d-2: all 50 sites ride var(--font-sans)', () => {
  assert.equal((css.match(/var\(--font-sans\)/g) || []).length, 50);
});

test('G33d-3: --font-sans is the Inter stack, defined once', () => {
  const defs = [...tokens.matchAll(/--font-sans\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(defs.length, 1);
  assert.ok(defs[0].startsWith('"Inter", system-ui'));
});

test('G33d-4: shorthand weight/size/leading preserved at sample sites', () => {
  // 800 stays 800 in the text (clamp behaviour unchanged; the
  // unlock decision is G33a, not this slice).
  // G13n1: leadings ride exact-value tokens; values unchanged.
  // G13n8: size rides its exact-value token; weight/leading unchanged.
  assert.ok(css.includes('font: 800 var(--text-px-18)/var(--leading-1-25) var(--font-sans);'));
  assert.ok(css.includes('font: 700 var(--text-card-name) var(--font-sans);'));
  assert.ok(css.includes('font: 600 var(--text-md)/var(--leading-1-3) var(--font-sans);'));
});

test('G33d-5: the one longhand site rides the token too', () => {
  assert.ok(css.includes('font-family: var(--font-sans); }'));
  assert.ok(!/font-family:\s*(Manrope|'DM Sans')/.test(css));
});
