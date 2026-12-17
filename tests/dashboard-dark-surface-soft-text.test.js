// Dashboard dark text on a background token: six dark rules set
// color: var(--surface-soft), a background token that flips to a
// dark green in dark mode, so the text sat dark-on-dark. The modal
// table cells and the briefing slip body/signature were ~1.0:1
// (invisible) on the dark modal/slip surface; the charts header,
// chart titles and modal header were only saved by the generic
// heading sweep in dark-contrast.css. All six now ride --dk-ink,
// the same ink the neighbouring dark rules already use.
// Token-only, no new hex, light mode untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const darkInkRules = [
  '\\[data-theme="dark"\\] \\.dashboard-charts-header h3',
  '\\[data-theme="dark"\\] \\.chart-title',
  '\\[data-theme="dark"\\] \\.dashboard-modal-header h3',
  '\\[data-theme="dark"\\] \\.dashboard-modal-table td',
  '\\[data-theme="dark"\\] \\.briefing-slip',
  '\\[data-theme="dark"\\] \\.briefing-slip-title,\\s*\\[data-theme="dark"\\] \\.briefing-signature',
];

test('dashboard dark headings, modal cells and briefing slip use dark ink', () => {
  for (const sel of darkInkRules) {
    assert.match(css, new RegExp(`${sel} \\{[^}]*color: var\\(--dk-ink\\);`), sel);
  }
});

test('no dashboard rule puts the surface-soft background token on text', () => {
  assert.doesNotMatch(css, /(?<!-)color: var\(--surface-soft\)/);
});
