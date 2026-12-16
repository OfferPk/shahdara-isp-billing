// CSS Phase 4 G43j — nav dark tail: light chip/text pairs whose
// tokens never flip gain dark twins riding the flipping pairs
// their sibling variants already use. Light rules are untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const nav = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G43j: info chips ride the flipping info pair in dark', () => {
  for (const sel of [
    '.queue-status-tag.status-pending',
    '.conflict-type-tag.info',
    '.pending-card-badge.badge-receipt',
  ]) {
    assert.ok(nav.includes(`[data-theme="dark"] ${sel}`), `${sel} dark twin`);
  }
  assert.match(nav, /\[data-theme="dark"\] \.queue-status-tag\.status-pending,[^}]*background: var\(--color-info-bg\);[^}]*color: var\(--color-info-strong\)/);
  // Light pair stays as designed.
  assert.match(nav, /\.queue-status-tag\.status-pending \{\s*background: var\(--color-info-soft\);/);
});

test('G43j: success chips ride the flipping ds-success pair in dark', () => {
  assert.match(nav, /\[data-theme="dark"\] \.queue-status-tag\.status-synced,[^}]*background: var\(--ds-success-bg\);[^}]*color: var\(--ds-success\)/);
  assert.ok(nav.includes('[data-theme="dark"] .pending-actions-empty .empty-icon'));
  assert.match(nav, /\.queue-status-tag\.status-synced \{\s*background: var\(--color-success-bg\);/);
});

test('G43j: emerald-dark text lines flip to ds-success in dark', () => {
  for (const sel of [
    '.route-empty-title',
    '.work-order-empty-title',
    '.wo-card-res-notes',
    '.gps-badge-in',
    '.fdt-metric-pill.pill-active strong',
  ]) {
    assert.ok(nav.includes(`[data-theme="dark"] ${sel}`), `${sel} dark twin`);
  }
  assert.match(nav, /\[data-theme="dark"\] \.route-empty-title,[^}]*color: var\(--ds-success\)/);
});

test('G43j: advisory panels stay always-dark, tools text flips', () => {
  for (const sel of ['.olts-advisory-panel', '.identifier-advisory-panel', '.mpo-advisory-panel']) {
    assert.ok(nav.includes(`[data-theme="dark"] ${sel}`), `${sel} dark twin`);
  }
  assert.match(nav, /\[data-theme="dark"\] \.olts-advisory-panel,[^}]*background: var\(--color-neutral-900\)/);
  assert.match(nav, /\[data-theme="dark"\] \.speed-dial-action-tools\.speed-dial-action-tools\.speed-dial-action-tools \{[^}]*border-color: var\(--green\);[^}]*color: var\(--green\)/);
});

test('G43j: black-alpha hairlines flip to white-alpha in dark', () => {
  // G14e7 re-pin: the white-alpha sites ride color-mix at
  // the identical alpha (black/white rgba lane closed).
  assert.match(nav, /\[data-theme="dark"\] \.wizard-progress-track,[^}]*background: color-mix\(in srgb, white 8%, transparent\)/);
  assert.match(nav, /\[data-theme="dark"\] \.wizard-summary-header \{[^}]*border-bottom-color: color-mix\(in srgb, white 8%, transparent\)/);
  assert.match(nav, /\[data-theme="dark"\] \.sheet-context-clear:hover \{[^}]*background: color-mix\(in srgb, white 8%, transparent\)/);
  const darkCount = (nav.match(/\[data-theme="dark"\]/g) || []).length;
  assert.ok(darkCount <= 278, `dark selectors ${darkCount} over fence`);
});
