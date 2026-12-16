// G13q0: contrast edge rides var(--border-width) (exactly 1px); pin spelling updated, intent preserved.
// CSS Phase 4 G31e — dashboard motion + contrast tail. Census at
// base: one exact-scale literal duration (total-install fill);
// dash pills and selected/active rows (inline slices) had no
// forced-colors or prefers-contrast edge; the glass sheen kept
// its translucent band under reduced transparency; no
// will-change; off-scale width fills stay literal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G31e: exact-scale fill duration on the motion token', () => {
  assert.doesNotMatch(css, /transition: width \.7s ease;/);
  assert.match(css, /#totalInstallationSection \.total-install-progress-fill \{[^}]*transition: width var\(--motion-spin\) ease;/);
  // G31f: off-scale width fills now ride calc on the motion scale
  // at the exact same value (components.css precedent).
  assert.equal((css.match(/transition: width calc\(var\(--motion-slow\) \* 1\.5\) ease;/g) || []).length, 2);
});

test('G31e: no will-change, decorative animations stay gated', () => {
  assert.doesNotMatch(css, /will-change/);
  // G13o0: pulse duration rides calc on the motion scale
  // (spin step doubled = the old literal, exact value).
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?animation: ds-pulse calc\(var\(--motion-spin\) \* 2\) ease-in-out infinite;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.summary-card::before/);
});

test('G31e: forced-colors edges for dash pills, Highlight for selected rows', () => {
  const blocks = [...css.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  const tail = blocks.find((b) => b.includes('.dash-pill-critical'));
  assert.ok(tail, 'G31e forced-colors block');
  assert.match(tail, /\.dash-pill-critical, \.dash-pill-warning, \.dash-pill-info, \.dash-pill-good \{\s*border: var\(--border-width\) solid CanvasText;/);
  assert.match(tail, /\.selected-row, \.active-row \{\s*outline: var\(--border-width-2\) solid Highlight;/); // G13y0: exact-value token ride
});

test('G31e: prefers-contrast edges for dash pills', () => {
  const blocks = [...css.matchAll(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  const tail = blocks.find((b) => b.includes('.dash-pill-critical'));
  assert.ok(tail, 'G31e prefers-contrast block');
  assert.match(tail, /\.dash-pill-critical, \.dash-pill-warning, \.dash-pill-info, \.dash-pill-good \{\s*border: var\(--border-width\) solid var\(--muted\);/);
});

test('G31e: reduced transparency drops the glass sheen', () => {
  const block = css.match(/@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/)[1];
  assert.match(block, /#totalInstallationSection \.total-install-collected::after \{\s*display: none;/);
});
