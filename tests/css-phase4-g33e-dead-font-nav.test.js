// CSS Phase 4 G33e — dead font names, nav lane (nav.css only).
// Prep: css-phase4-g33-prep.md option C. Inter is the one live
// English font: styles.css carries
// `body, body * { font-family: var(--font-sans) !important; }`
// and --font-sans is the Inter stack, so every Manrope / DM Sans
// name in nav.css was dead text that never rendered (no
// @font-face for either family exists). Census at base: 57 dead
// mentions (Manrope 48, DM Sans 9), 56 inside `font:` shorthands
// and 1 longhand. 56 sites now ride var(--font-sans) — the stack
// that already rendered — a visual no-op in both themes.
// The one flagged shorthand (#mobileMoreMenu
// #mobileActionSheetToggle) beat the body rule and rendered
// system-ui; it keeps that exact behaviour (dead name dropped,
// system-ui stack and flag kept), disclosed in the PR body.
// Weight 800 is NOT unlocked here (separate decision, G33a).
// CRLF preserved. No new hex, no new tokens, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('nav.css');
const css = strip(raw);
const tokens = strip(read('tokens.css'));

test('G33e-1: no dead family name remains in nav.css', () => {
  assert.ok(!/manrope/i.test(css));
  assert.ok(!/dm sans/i.test(css));
});

test('G33e-2: 56 sites ride var(--font-sans)', () => {
  assert.equal((css.match(/var\(--font-sans\)/g) || []).length, 56);
});

test('G33e-3: --font-sans is the Inter stack, defined once', () => {
  const defs = [...tokens.matchAll(/--font-sans\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(defs.length, 1);
  assert.ok(defs[0].startsWith('"Inter", system-ui'));
});

test('G33e-4: shorthand weight/size/leading preserved at sample sites', () => {
  // 800 stays 800 in the text (clamp behaviour unchanged; the
  // unlock decision is G33a, not this slice).
  assert.ok(css.includes('font: 800 var(--text-2xs)/var(--leading-px-18) var(--font-sans);')); // G13n9: 18px leading rides --leading-px-18, same value
  assert.ok(css.includes('font: 700 var(--text-card-name)/var(--leading-1-2) var(--font-sans);')); // G13n2: 1.2 leading rides --leading-1-2, same value
  assert.ok(css.includes('font: 600 var(--text-md)/var(--leading-1-2) var(--font-sans);'));
  assert.ok(css.includes('font-family: var(--font-sans);'));
});

test('G33e-5: flagged toggle keeps system-ui behaviour, CRLF intact', () => {
  assert.match(css, /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/var\(--leading-1-3\) system-ui, sans-serif !important;/); // G13n9: 1.3 leading rides --leading-1-3, system-ui behaviour kept
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
