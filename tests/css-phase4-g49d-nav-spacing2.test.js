// CSS Phase 4 G49d — nav spacing tail 2. G39a tokenized every
// exact-scale padding/margin/radius literal in nav.css and gap
// already rides the scale; this slice closes the rest of the
// spacing family: position offsets (top/right/bottom/left,
// inset-inline-end), exact-scale addends inside calc/max, and
// the one negative margin. Every replacement is value-identical.
// Off-scale values (46px dial trigger, 18px padding, 14px calc
// addend) and var() fallbacks stay literal by design. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

test('G49d: no exact-scale spacing literal remains in nav.css', () => {
  const scale = new Set(['4', '8', '10', '12', '16', '20', '24', '28', '32']);
  const decl = /(?<![-\w])([a-z-]+)\s*:\s*([^;{}]+);/g;
  const keep = (p) => p.startsWith('padding') || p.startsWith('margin')
    || p.startsWith('gap') || p.startsWith('inset') || p.startsWith('scroll-')
    || ['row-gap', 'column-gap', 'top', 'right', 'bottom', 'left', 'text-indent'].includes(p);
  for (const m of css.matchAll(decl)) {
    if (!keep(m[1])) continue;
    // var() fallbacks are not spacing values; drop var spans.
    const outside = m[2].replace(/var\([^()]*\)/g, '');
    for (const px of outside.matchAll(/(?<![\w.])(-?\d+)px\b/g)) {
      assert.ok(!scale.has(px[1].replace('-', '')),
        `nav.css: ${m[1]} exact literal ${px[0]} in "${m[2].trim()}"`);
    }
  }
});

test('G49d: position offsets ride spacing tokens', () => {
  assert.ok(css.includes('inset-inline-end: var(--space-3);'));
  assert.ok(css.includes('inset-inline-end: var(--space-4);'));
  assert.ok(css.includes('inset-inline-end: var(--space-1);'));
  assert.ok(css.includes('left: var(--space-4);'));
  assert.ok(css.includes('right: var(--space-4);'));
  assert.ok(css.includes('top: var(--space-4);'));
  assert.ok(css.includes('top: var(--space-1);'));
});

test('G49d: calc and max addends ride spacing tokens', () => {
  assert.ok(css.includes('bottom: calc(var(--bottom-nav-height, 60px) + var(--space-4) + 46px + var(--space-3));'));
  assert.ok(css.includes('bottom: calc(var(--bottom-nav-height, 64px) + var(--space-4) + 46px + var(--space-3));'));
  assert.ok(css.includes('bottom: calc(var(--bottom-nav-height, 60px) + var(--space-4) + env(safe-area-inset-bottom, 0px));'));
  assert.ok(css.includes('bottom: calc(100% + var(--space-2));'));
  assert.ok(css.includes('top: calc(var(--topbar-height, 66px) + var(--space-2));'));
  assert.ok(css.includes('padding-bottom: max(var(--space-6), env(safe-area-inset-bottom));'));
  // G14g0 re-pin: the 18px component rides --space-4-5.
  assert.ok(css.includes('padding: var(--space-3) var(--space-4-5) max(var(--space-6), env(safe-area-inset-bottom));'));
});

test('G49d: negative margin uses calc negation, off-scale stays literal', () => {
  assert.ok(css.includes('margin-top: calc(-1 * var(--space-3));'));
  assert.ok(!css.includes('margin-top: -12px;'));
  assert.ok(css.includes('46px'), 'off-scale dial trigger stays literal');
  assert.ok(css.includes('padding-bottom: calc(var(--space-3-5) + env(safe-area-inset-bottom, 0px));')); // G14g5 close
});

test('G49d: nav.css CRLF endings preserved, no new hex', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
