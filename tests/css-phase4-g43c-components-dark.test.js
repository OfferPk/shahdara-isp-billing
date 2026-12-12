// CSS Phase 4 G43c — components dark tail. One dark twin only repeated
// base declarations on tokens that already flip (surface/line/elevation),
// so they are deleted. Missing dark: emerald-dark text sat on mint
// surfaces that flip dark (swapped to the light-identical flipping
// qc-emerald-text), two row-action buttons kept a white surface in dark
// (surface token, light-identical), and the paid light pills plus the
// field-mode collected gradient stayed light in dark (dark twins on the
// flipping ds-success pair, like the ds-chip fix in dark-contrast.css).
// No new hex; components.css stays hex-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('components.css');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('G43c: redundant dark twins are gone, load-bearing ones stay', () => {
  assert.ok(code.includes('[data-theme="dark"] .home-today-card'), 'home-today twin kept (beats screen-router dark shadow)');
  assert.ok(!/\[data-theme="dark"\] \.ds-stat \{/.test(code), 'ds-stat twin deleted');
  assert.ok(code.includes('[data-theme="dark"] input[readonly]'), 'readonly twin kept');
  assert.ok(code.includes('calendar-picker-indicator'), 'picker invert kept');
});

test('G43c: emerald text uses the flipping token, none left behind', () => {
  assert.ok(!code.includes('var(--color-emerald-dark)'), 'no non-flipping emerald-dark');
  for (const sel of ['.ds-stat-box__value--emerald', '.ncm-count-pill', '.mvc-diff-pill--more']) {
    const rule = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*\\}').exec(code)?.[0] || '';
    assert.ok(rule.includes('color: var(--qc-emerald-text)'), sel + ' flipping emerald');
  }
});

test('G43c: row-action buttons ride the surface token', () => {
  for (const sel of ['.reassign-channel', '.void-payment']) {
    const rule = new RegExp('\\' + sel + ' \\{[^}]*\\}').exec(code)?.[0] || '';
    assert.ok(rule.includes('background: var(--surface)'), sel + ' surface');
    assert.ok(!rule.includes('neutral-0'), sel + ' no white surface');
  }
});

test('G43c: paid light pills and collected gradient get dark twins', () => {
  assert.ok(code.includes('[data-theme="dark"] :is(.ticket-preset-btn.ticket-preset-active, .manual-baqaya-status-paid, .contact-cooldown-badge)'), 'paid pill twin');
  assert.ok(code.includes('[data-theme="dark"] .speed-entry-row-recorded { background: var(--ds-success-bg); }'), 'speed entry twin');
  assert.ok(/\[data-theme="dark"\] \.field-mode-hud-tile--collected \{\s*background: linear-gradient\(135deg, var\(--qc-mint-bg\) 0%, var\(--ds-success-bg\) 100%\);/.test(code), 'hud gradient twin');
});

test('G43c: no hex in components.css', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), 'hex-free');
});
