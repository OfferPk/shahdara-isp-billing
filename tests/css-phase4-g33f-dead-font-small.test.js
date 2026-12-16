// CSS Phase 4 G33f — dead font names, small sheets lane.
// Prep: css-phase4-g33-prep.md option C. Inter is the one live
// English font: styles.css carries
// `body, body * { font-family: var(--font-sans) !important; }`
// and --font-sans is the Inter stack, so every Manrope / DM Sans
// name in the small sheets was dead text that never rendered (no
// @font-face for either family exists). Census at base: 36 dead
// mentions across 35 `font:` shorthand sites in 7 sheets
// (bulk-collect 9, new-customer-tag 5, payments-inbox 6,
// screen-router 7 sites / 8 mentions, customer-import 3,
// ui-feedback 3, payments-list 2; field-view and profile-ui had
// none). All now ride var(--font-sans) — the stack that already
// rendered — so this is a visual no-op in both themes. Weight 800
// is NOT unlocked here (separate decision, G33a). No new hex, no
// new tokens, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const sheets = Object.fromEntries(SMALL.map((f) => [f, strip(read(f))]));
const tokens = strip(read('tokens.css'));

test('G33f-1: no dead family name remains in any small sheet', () => {
  for (const [f, css] of Object.entries(sheets)) {
    assert.ok(!/manrope/i.test(css), f);
    assert.ok(!/dm sans/i.test(css), f);
  }
});

test('G33f-2: all 35 sites ride var(--font-sans), per-sheet census', () => {
  const want = { 'bulk-collect.css': 9, 'customer-import.css': 3,
    'field-view.css': 0, 'new-customer-tag.css': 5,
    'payments-inbox.css': 6, 'payments-list.css': 2,
    'profile-ui.css': 0, 'screen-router.css': 7, 'ui-feedback.css': 3 };
  let total = 0;
  for (const [f, css] of Object.entries(sheets)) {
    const n = (css.match(/var\(--font-sans\)/g) || []).length;
    assert.equal(n, want[f], f);
    total += n;
  }
  assert.equal(total, 35);
});

test('G33f-3: --font-sans is the Inter stack, defined once', () => {
  const defs = [...tokens.matchAll(/--font-sans\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.equal(defs.length, 1);
  assert.ok(defs[0].startsWith('"Inter", system-ui'));
});

test('G33f-4: shorthand weight/size/leading preserved at sample sites', () => {
  // 800 stays 800 in the text (clamp behaviour unchanged; the
  // unlock decision is G33a, not this slice).
  assert.ok(sheets['bulk-collect.css'].includes('font: 800 var(--text-rem-1) var(--font-sans);')); // G13n7: 1rem shorthand rides --text-rem-1
  assert.ok(sheets['screen-router.css'].includes('font: 800 var(--text-px-22)/var(--leading-1-15) var(--font-sans);', 'G13m9 exact px token'));
  assert.ok(sheets['payments-list.css'].includes('font: 700 var(--text-tab)/var(--leading-1-3) var(--font-sans);')); // G13n4: 13px shorthand rides --text-tab
  assert.ok(sheets['ui-feedback.css'].includes('font: 800 var(--text-px-18)/var(--leading-1-25) var(--font-sans);', 'G13m9 exact px token'));
});

test('G33f-5: no shorthand still names a literal family in the small lane', () => {
  for (const [f, css] of Object.entries(sheets)) {
    assert.ok(!/font:[^;}]*\b(Manrope|DM Sans)\b/.test(css), f);
    assert.ok(!/font-family:\s*(Manrope|'DM Sans')/.test(css), f);
  }
});
