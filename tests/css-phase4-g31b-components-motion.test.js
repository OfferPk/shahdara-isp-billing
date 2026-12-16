// CSS Phase 4 G31b — motion + contrast, components lane (35-5,
// 4v-2, 4v-3, 30-1, 4d-2, 4l-1, 33-2). Census at base: no
// will-change; two pulse keyframes (ds-pulse skeleton, backup
// critical badge); nine transition durations exactly on the motion
// scale; three faded rows below the .85 floor the nav lane set; no
// forced-colors, prefers-contrast or reduced-transparency block.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G31b: no will-change, one pulse keyframe (35-5, 4v-3)', () => {
  assert.doesNotMatch(css, /will-change/);
  const pulses = [...css.matchAll(/@keyframes ([\w-]*pulse[\w-]*)/g)].map((m) => m[1]);
  assert.deepEqual(pulses, ['ds-pulse']);
  assert.match(css, /\.backup-health-badge\.is-critical \{ animation: ds-pulse 1\.6s ease-in-out infinite; \}/);
  assert.match(css, /\.ds-skeleton \{[^}]*animation: ds-pulse 1\.4s ease-in-out infinite;/);
});

test('G31b: exact-scale durations on motion tokens (4v-2)', () => {
  assert.doesNotMatch(css, /transition:[^;]*\b0\.2s\b/);
  assert.doesNotMatch(css, /transition:[^;]*\.12s\b/);
  assert.equal((css.match(/var\(--motion-slow\) ease/g) || []).length, 8);
  assert.match(css, /transition: transform var\(--motion-fast\) ease;/);
  // G31d: the off-scale thermo fill now rides the motion scale
  // (slow step doubled, value-identical) — no literal remains.
  assert.match(css, /\.fcst-thermo-fill \{[^}]*transition: width calc\(var\(--motion-slow\) \* 2\) ease;/);
});

test('G31b: faded rows at the .85 floor (4l-1)', () => {
  for (const sel of ['.daisy-node-archived', '.pending-works-card.pending-works-done',
    '.roster-pill--zero', '.suspense-card-claimed', '.supplier-khata-card-settled']) {
    assert.match(css, new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{ opacity: 0\\.85; \\}'), sel);
  }
  assert.match(css, /\.roster-pill--zero\[aria-pressed="true"\] \{ opacity: 1; \}/);
});

test('G31b: forced-colors edges and pressed outline (30-1)', () => {
  const block = css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/)[1];
  assert.match(block, /\.ds-status[^{]*\{ border: var\(--border-width\) solid CanvasText; \}/); // G13z9: width rides exact token
  assert.match(block, /\.roster-pill\[aria-pressed="true"\] \{ outline: 2px solid Highlight;/);
});

test('G31b: prefers-contrast unfades, reduced-transparency drops glass blur (4d-2, 33-2)', () => {
  const contrast = css.match(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/)[1];
  assert.match(contrast, /\.daisy-node-archived[^{]*\{ opacity: 1; \}/);
  assert.match(contrast, /\.ds-status, \.backup-health-badge \{ border: var\(--border-width\) solid var\(--muted\); \}/); // G13z9: width rides exact token
  const transparency = css.match(/@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/)[1];
  assert.match(transparency, /\.btn-neon-glass, \.btn-glass-secondary \{[^}]*backdrop-filter: none;/);
  assert.match(transparency, /-webkit-backdrop-filter: none;/);
});
