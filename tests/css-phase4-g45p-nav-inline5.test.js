// CSS Phase 4 G45p — nav inline slice 5: optical-return-loss,
// optical-attenuator, van-inventory and fiber-cleaver history/diagram
// inline styles migrated to classes in nav.css. Dynamic per-record
// colours stay inline; small text uses the 12px floor token.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G45p: diagram svg classes carry the old values', () => {
  assert.match(nav, /\.nav-fluid-svg \{\s*height: auto;\s*max-width: 100%;\s*display: block;/);
  assert.match(nav, /\.attenuator-svg \{\s*width: 100%;\s*height: auto;\s*background: var\(--bg-card\);\s*border-radius: var\(--radius-sm\);/);
  assert.match(read('nav-optical-return-loss.js'), /class="orl-svg nav-fluid-svg"/);
  assert.match(read('nav-van-inventory.js'), /van-inventory-svg nav-fluid-svg/);
  assert.match(read('nav-fiber-cleaver.js'), /class="cleaver-dial-svg nav-fluid-svg"/);
  assert.match(read('nav-optical-attenuator.js'), /class="attenuator-svg"/);
});

test('G45p: shared history classes ride flipping tokens', () => {
  assert.match(nav, /\.nav-history-item \{\s*display: flex;\s*justify-content: space-between;\s*padding: var\(--space-2\) var\(--space-2-5\);\s*border-bottom: var\(--border-width\) solid var\(--line\);\s*font-size: var\(--text-xs\);/);
  assert.match(nav, /\.nav-history-title \{\s*font-weight: 700;\s*color: var\(--ink\);/);
  assert.match(nav, /\.nav-history-value \{\s*color: var\(--qc-low-text\);/);
  assert.match(nav, /\.nav-history-badge-pass \{\s*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);/);
  assert.match(nav, /\.nav-history-badge-fail \{\s*background: var\(--ds-danger-bg\);\s*color: var\(--ds-danger-strong\);/);
  for (const f of ['nav-optical-return-loss.js', 'nav-optical-attenuator.js']) {
    assert.match(read(f), /nav-history-badge \$\{item\.status === 'OPTIMAL' \? 'nav-history-badge-pass' : 'nav-history-badge-fail'\}/, f);
  }
});

test('G45p: van transfer and cleaver classes carry the old values', () => {
  assert.match(nav, /\.van-transfer-item \{\s*display: flex;\s*justify-content: space-between;\s*padding: var\(--space-1-5\) 0;\s*border-bottom: var\(--border-width\) solid var\(--line\);\s*font-size: var\(--text-xs\);/); // G13j3: 6px padding rides --space-1-5
  assert.match(nav, /\.van-stock-badge \{\s*font-size: var\(--text-xs\);\s*padding: var\(--space-0-5\) var\(--space-1-5\);/); // G13j3: 2px and 6px padding ride half-step tokens
  assert.match(read('nav-fiber-cleaver.js'), /class="nav-inline-meta">\+\$\{rec\.estimatedSpliceLossDb\}/);
  assert.match(read('nav-van-inventory.js'), /transfer-log-item van-transfer-item/);
  assert.match(read('nav-fiber-cleaver.js'), /probe-history-empty nav-history-empty nav-history-empty--pad/);
});

test('G45p: only dynamic per-record colours stay inline', () => {
  for (const f of ['nav-optical-return-loss.js', 'nav-optical-attenuator.js']) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
  }
  const van = read('nav-van-inventory.js');
  assert.equal((van.match(/style=/g) || []).length, 1);
  assert.match(van, /van-stock-badge" style="background:\$\{color\}22; color:\$\{color\};">/);
  const cleaver = read('nav-fiber-cleaver.js');
  assert.equal((cleaver.match(/style=/g) || []).length, 1);
  assert.match(cleaver, /nav-history-quality" style="color:\$\{rec\.badgeColor/);
});

test('G45p: no new hex in nav.css additions, CRLF preserved', () => {
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.nav-fluid-svg'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45p block');
});
