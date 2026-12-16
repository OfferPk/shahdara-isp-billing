// CSS Phase 4 G45d — nav inline slice: static inline styles in
// eleven nav modules migrated to classes in nav.css. Dynamic
// per-record colours stay inline; muted text rides the flipping
// token and small text uses the 12px floor token.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G45d: empty/mono/small/meta/role classes carry the old values', () => {
  assert.match(nav, /\.nav-inline-empty-cell \{\s*text-align: center;\s*color: var\(--muted\);\s*padding: var\(--space-3\);/);
  // G14f3 re-pin: generic mono rides its exact token.
  assert.match(nav, /\.nav-inline-mono-cell \{\s*font-family: var\(--font-mono-generic\);\s*font-size: var\(--text-xs\);/);
  assert.match(nav, /\.nav-inline-small-cell \{\s*font-size: var\(--text-xs\);/);
  assert.match(nav, /\.nav-inline-meta \{\s*font-size: var\(--text-xs\);\s*color: var\(--muted\);/);
  assert.match(nav, /\.nav-inline-role \{\s*font-size: var\(--text-xs\);\s*font-weight: 700;\s*color: var\(--muted\);/);
});

test('G45d: migrated modules use the classes, no static inline left', () => {
  for (const f of ['nav-aerial-alerts.js', 'nav-drop-retention.js',
    'nav-power-logger.js', 'nav-gps-tracking.js',
    'nav-fiber-microscope.js', 'nav-optical-budget.js',
    'nav-optical-map.js', 'nav-otdr-deadzone.js',
    'nav-quick-collect.js']) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
  }
  assert.match(read('nav-aerial-alerts.js'), /signal-tag nav-resolved-tag/);
  assert.match(read('nav-drop-retention.js'), /nav-inline-empty-cell/);
  assert.match(read('nav-mpo-polarity.js'), /nav-inline-role/);
  // dynamic risk colour stays inline by design
  assert.match(read('nav-tube-shaving.js'), /background-color:\$\{/);
});

test('G45d: resolved tag rides exact emerald token', () => {
  assert.match(nav, /\.nav-resolved-tag \{\s*background: var\(--color-emerald\);\s*color: var\(--color-neutral-0\);/);
});

test('G45d: svg and proof-image classes carry the old geometry', () => {
  assert.match(nav, /\.gps-breadcrumbs-svg \{\s*background: var\(--ink\);\s*border-radius: var\(--radius-sm\);/);
  assert.match(nav, /\.microscope-svg \{\s*width: 100%;\s*height: auto;/);
  assert.match(nav, /\.optical-budget-svg \{\s*width: 100%;\s*max-width: 100%;/);
  assert.match(nav, /\.map-node-group \{\s*cursor: pointer;/);
  assert.match(nav, /\.otdr-empty-chart \{\s*padding: var\(--space-6\);\s*text-align: center;\s*color: var\(--muted\);/);
  assert.match(nav, /\.qc-proof-img \{\s*max-height: 80px;/);
});

test('G45d: no new hex in nav.css additions, CRLF preserved', () => {
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.nav-inline-empty-cell'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45d block');
});
