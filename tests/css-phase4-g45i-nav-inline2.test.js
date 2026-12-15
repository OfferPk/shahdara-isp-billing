// CSS Phase 4 G45i — nav inline slice 2: collection-rounds in-app,
// midspan, macro-bend and fiber-probe static inline styles migrated
// to classes in nav.css. The printable slip keeps inline styles
// because it is written into a blank print window with no stylesheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G45i: outcome badges ride exact status tokens', () => {
  assert.match(nav, /\.role-badge\.route-outcome-paid \{\s*background: var\(--color-emerald-dark\);/);
  assert.match(nav, /\.role-badge\.route-outcome-partial \{\s*background: var\(--qc-low-text\);/);
  assert.match(nav, /\.role-badge\.route-outcome-warn \{\s*background: var\(--ds-warning\);/);
  assert.match(nav, /\.role-badge\.route-outcome-muted \{\s*background: var\(--color-slate-500\);/);
  assert.match(nav, /\.role-badge\.route-outcome-refused \{\s*background: var\(--ds-danger-strong\);/);
  const js = read('nav-collection-rounds.js');
  for (const c of ['route-outcome-paid', 'route-outcome-partial',
    'route-outcome-warn', 'route-outcome-muted', 'route-outcome-refused']) {
    assert.ok(js.includes(c), c);
  }
});

test('G45i: promise and note info classes carry the old values', () => {
  assert.match(nav, /\.route-stop-promise-info \{\s*margin-top: var\(--space-1\);\s*font-size: var\(--text-xs\);\s*color: var\(--ds-warning\);\s*font-weight: 600;/);
  // G13k1: the 2px margin-top rides its half-step token now,
  // value-identical.
  assert.match(nav, /\.route-stop-note-info \{\s*margin-top: var\(--space-0-5\);\s*font-size: var\(--text-xs\);\s*color: var\(--muted\);/); // G33g: dead italic line deleted (no italic face, synthesis none)
  assert.match(read('nav-collection-rounds.js'), /class="route-stop-toggle-label">/);
});

test('G45i: print slip inline styles stay load-bearing', () => {
  const js = read('nav-collection-rounds.js');
  const slip = js.slice(js.indexOf('generateFieldRouteSlipHtml'),
    js.indexOf('function escapeHtml'));
  assert.equal((slip.match(/style=/g) || []).length, 19);
  assert.match(js, /printWindow\.document\.write/);
});

test('G45i: midspan, macro-bend and fiber-probe have no inline left', () => {
  for (const f of ['nav-midspan-access.js', 'nav-macro-bend.js',
    'nav-fiber-probe.js']) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
  }
  assert.match(read('nav-midspan-access.js'), /nav-inline-empty-cell/);
  assert.match(read('nav-macro-bend.js'), /macro-history-item/);
  assert.match(read('nav-fiber-probe.js'), /nav-inline-strong-meta/);
  assert.match(nav, /\.macro-history-title \{\s*font-weight: 700;\s*color: var\(--ink\);/);
  assert.match(nav, /\.nav-inline-end \{\s*text-align: right;/);
});

test('G45i: no new hex in nav.css additions, CRLF preserved', () => {
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.role-badge.route-outcome-paid'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45i block');
});
