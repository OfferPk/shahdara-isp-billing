// CSS Phase 4 G45l — nav inline slice 3: the shared audit-history
// table family (bare-fiber-adapter, fiber-talkset,
// stabilized-light-source) migrated to classes in nav.css. Verdict
// colours ride the flipping ds status tokens instead of fixed hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');
const MODULES = ['nav-bare-fiber-adapter.js', 'nav-fiber-talkset.js',
  'nav-stabilized-light-source.js'];

test('G45l: audit row and cell classes carry the old values', () => {
  assert.match(nav, /\.nav-audit-row \{\s*border-bottom: var\(--border-width\) solid var\(--line\);\s*font-size: var\(--text-xs\);/);
  assert.match(nav, /\.nav-audit-cell \{\s*padding: var\(--space-1-5\) var\(--space-2\);/); // G13j3: 6px padding rides --space-1-5
  assert.match(nav, /\.nav-audit-strong \{\s*font-weight: 700;/);
  assert.match(nav, /\.nav-audit-inspect \{\s*padding: var\(--space-0-5\) var\(--space-1-5\);\s*font-size: var\(--text-xs\);/); // G13j3: 2px and 6px padding ride half-step tokens
});

test('G45l: verdict classes ride ds status tokens', () => {
  assert.match(nav, /\.nav-audit-verdict-pass \{\s*color: var\(--ds-success\);/);
  assert.match(nav, /\.nav-audit-verdict-caution \{\s*color: var\(--ds-warning\);/);
  assert.match(nav, /\.nav-audit-verdict-fail \{\s*color: var\(--ds-danger-strong\);/);
  for (const f of MODULES) {
    assert.match(read(f), /nav-audit-verdict-\$\{a\.verdict === 'PASS' \? 'pass'/, f);
  }
});

test('G45l: the three audit modules have no inline left', () => {
  for (const f of MODULES) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
    assert.match(read(f), /class="nav-inline-empty-cell"/, f);
    assert.match(read(f), /class="nav-audit-row"/, f);
    assert.match(read(f), /nav-audit-inspect/, f);
  }
});

test('G45l: empty cell reuses the G45d class', () => {
  assert.match(nav, /\.nav-inline-empty-cell \{\s*text-align: center;\s*color: var\(--muted\);\s*padding: var\(--space-3\);/);
});

test('G45l: no new hex in nav.css additions, CRLF preserved', () => {
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.nav-audit-row'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45l block');
});
