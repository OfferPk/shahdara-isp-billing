// CSS Phase 4 G14e1 — dashboard tail audit (z / rgba / mono /
// font stacks). The sheet's z-index already rides tokens, it
// holds no rgba and no mono stack; the three literal sans
// stacks have no exact token (the sans token leads with
// Inter, so riding it would change rendering) and stay
// pinned exact here until the tokens lane names them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const count = (re) => (css.match(re) || []).length;
const values = (prop) => decls.filter(([p]) => p === prop).map(([, v]) => v);

test('G14e1: z-index is token-only, both steps named once', () => {
  assert.deepEqual(values('z-index'), ['var(--z-2)', 'var(--z-1)']);
  for (const step of ['--z-1', '--z-2']) {
    assert.equal((tokens.match(new RegExp(`${step}:`, 'g')) || []).length, 1, step);
  }
});

test('G14e1: no rgba; the three rgb sites stay accounted', () => {
  assert.equal(count(/rgba\(/g), 0);
  // Two dark summary tints plus one print ink, as pinned by
  // the final audit; neither has a frozen exact token yet.
  assert.equal(count(/\brgb\(/g), 3);
  assert.match(css, /\[data-theme="dark"\] \.summary-daily-closing \{[^}]*rgb\(37 99 235 \/ 5%\)[^}]*rgb\(37 99 235 \/ 22%\)/);
  assert.match(css, /\.briefing-slip \{[^}]*rgb\(24 46 42\) !important;/);
});

test('G14e1: no mono stack rides or hides in the sheet', () => {
  assert.equal(count(/monospace/g), 0);
  assert.equal(count(/var\(--font-mono\)/g), 0);
  // The mono token exists for other sheets; dashboard simply
  // has no mono site to ride it.
  assert.match(tokens, /--font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;/);
});

test('G14e1: font-family census exact, three literal stacks', () => {
  // G14e6 re-pin: the three literal stacks now ride the
  // exact tokens named for them in G14e4; no literal
  // font stack remains in the sheet.
  assert.deepEqual(values('font-family'), [
    'inherit',
    'var(--font-system)',
    'inherit',
    'var(--font-system-ui)',
    'var(--font-system-compact)',
    'var(--font-sans)',
  ]);
  // Why they stay literal here: the sans token leads
  // with Inter, so no literal stack equals it and riding
  // it would move rendering.
  assert.match(tokens, /--font-sans: "Inter", system-ui/);
  // G14e4 named the three stacks exact (--font-system /
  // --font-system-ui / --font-system-compact, double-quoted
  // there); G14e6 is the consumer slice that rides them.
  for (const name of ['--font-system:', '--font-system-ui:',
    '--font-system-compact:']) {
    assert.equal(tokens.split(name).length - 1, 1, name);
  }
});

test('G14e1: sheet fences unmoved by the audit', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
  // G14e6 re-pin: three font rides add three var reads.
  // G14f7 re-pin: twenty-four px rides add twenty-four var reads.
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
});
