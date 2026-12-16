// CSS Phase 4 G45q — nav inline slice 6: wdm-spectrum, vfl-tracer,
// splitter-tree and ribbon-separator history/table inline styles
// migrated to classes in nav.css. Pass/fail state is a class on the
// ds status tokens; small text uses the 12px floor token.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G45q: wdm table classes carry the old values', () => {
  assert.match(nav, /\.nav-cell-semibold \{\s*font-weight: 600;/);
  assert.match(nav, /\.wdm-input-wide \{\s*width: 90px;\s*padding: 3px;/);
  assert.match(nav, /\.wdm-input-narrow \{\s*width: 75px;\s*padding: 3px;/);
  assert.match(nav, /\.wdm-remove-btn \{\s*font-size: var\(--text-sm\);\s*padding: var\(--space-0-5\) var\(--space-1-5\);/); // G13j3: 2px and 6px padding ride half-step tokens
  const wdm = read('nav-wdm-spectrum.js');
  assert.match(wdm, /class="fdt-input wdm-input-wide"/);
  assert.match(wdm, /class="fdt-input wdm-input-narrow"/);
  assert.match(wdm, /colspan="6" class="nav-inline-empty-cell"/);
  assert.match(wdm, /class="nav-inline-mono-cell"/);
});

test('G45q: vfl log classes ride flipping tokens', () => {
  assert.match(nav, /\.vfl-log-item \{\s*padding: var\(--space-2\) var\(--space-2-5\);/);
  assert.match(nav, /\.vfl-log-core \{\s*font-weight: 700;\s*color: var\(--qc-low-text\);/);
  assert.match(nav, /\.nav-history-empty--center \{\s*text-align: center;/);
  const vfl = read('nav-vfl-tracer.js');
  assert.match(vfl, /class="nav-history-empty nav-history-empty--pad nav-history-empty--center"/);
  assert.match(vfl, /<li class="vfl-log-item">/);
  assert.match(vfl, /nav-inline-small-cell">\$\{l\.faultCondition/);
});

test('G45q: splitter history state is a class, not a colour', () => {
  // G13k1: the 2px margin-top rides its half-step token now,
  // value-identical.
  assert.match(nav, /\.nav-history-sub \{\s*font-size: var\(--text-xs\);\s*margin-top: var\(--space-0-5\);/);
  const split = read('nav-splitter-tree.js');
  assert.match(split, /<li class="nav-inline-empty-cell">/);
  assert.match(split, /<strong class="\$\{item\.status === 'PASS' \? 'nav-audit-verdict-pass' : 'nav-audit-verdict-fail'\}">/);
  assert.match(split, /class="nav-inline-end"/);
});

test('G45q: ribbon log classes carry the old values', () => {
  // G14d6: the 6px radius rides --radius-6 (exact).
  assert.match(nav, /\.ribbon-log-item \{\s*border: var\(--border-width\) solid var\(--line\);\s*border-radius: var\(--radius-6\);\s*padding: var\(--space-2\) var\(--space-3\);/);
  assert.match(nav, /\.ribbon-log-head \{\s*display: flex;\s*justify-content: space-between;\s*font-weight: 700;/);
  assert.match(nav, /\.ribbon-log-meta \{\s*color: var\(--muted\);\s*font-size: var\(--text-tab\);/);
  const rib = read('nav-ribbon-separator.js');
  assert.match(rib, /class="ribbon-separator-svg nav-fluid-svg"/);
  assert.match(rib, /class="history-item ribbon-log-item"/);
  assert.match(rib, /r\.metrics\.isOverallPass \? 'nav-audit-verdict-pass' : 'nav-audit-verdict-fail'/);
});

test('G45q: four modules inline-free, no new hex, CRLF preserved', () => {
  for (const f of ['nav-wdm-spectrum.js', 'nav-vfl-tracer.js', 'nav-splitter-tree.js', 'nav-ribbon-separator.js']) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
  }
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.nav-cell-semibold'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45q block');
});
