// CSS Phase 4 G13i9 — nav spacing tail 1. The nav clip lane is
// exhausted; this slice starts the spacing tail. Every literal
// gap on the half-step scale rides its token instead: the 6px
// gaps use --space-1-5 and the 2px gaps use --space-0-5, both
// value-identical. Off-scale gaps (3/5/7/14/18px) and the
// remaining padding/margin/offset literals stay for later
// slices. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13i9: half-step tokens carry the exact gap values', () => {
  assert.ok(tokens.includes('--space-1-5: 6px;'));
  assert.ok(tokens.includes('--space-0-5: 2px;'));
});

test('G13i9: no half-step literal gap remains in nav.css', () => {
  assert.ok(!/(?<![-\w])gap:\s*6px\s*;/.test(css));
  assert.ok(!/(?<![-\w])gap:\s*2px\s*;/.test(css));
});

test('G13i9: token gaps replace the literal gaps one for one', () => {
  assert.equal((css.match(/(?<![-\w])gap:\s*var\(--space-1-5\);/g) || []).length, 35); // topbar-icons actions gap
  assert.equal((css.match(/(?<![-\w])gap:\s*var\(--space-0-5\);/g) || []).length, 8);
});

test('G13i9: spacing census drops by the converted gaps', () => {
  const prop = /^\s*(margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left|margin-[a-z]+|padding-[a-z]+|inset-[a-z-]+|scroll-[a-z-]+|text-indent)\s*:\s*([^;]+);/;
  const scale = new Set([1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32]);
  let total = 0; let convertible = 0;
  for (const line of css.split('\n')) {
    const m = prop.exec(line);
    if (!m) continue;
    const outside = m[2].replace(/var\([^()]*\)/g, '');
    for (const px of outside.matchAll(/(-?[\d.]+)px/g)) {
      total += 1;
      if (scale.has(Math.abs(Number(px[1])))) convertible += 1;
    }
  }
  // Was 260 spacing px / 131 convertible before this slice;
  // G13j3 then converted the padding family (62 sites) and
  // G13k1 the margin/offset family (27 sites).
  assert.equal(total, 41); // G14i9: 8 off-scale gaps ride --nav-gap-3/5/7 // G14i4 ptr margin rides btn token // G14g5: final 31 spacing components ride half steps // G14g3: 24 spacing components ride half steps // G14g0: 24 spacing components ride half steps
  assert.equal(convertible, 0);
});

test('G13i9: off-scale gaps ride nav tokens (G14i9), CRLF preserved, no new hex', () => {
  // G14g0 re-pin: gap 14px rides --space-3-5 now.
  for (const keep of ['gap: var(--nav-gap-3);', 'gap: var(--nav-gap-5);', 'gap: var(--nav-gap-7);', 'gap: var(--space-3-5);', 'gap: var(--space-4-5);']) { // G14g5: gap 18px rides --space-4-5
    assert.ok(css.includes(keep), keep);
  }
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
