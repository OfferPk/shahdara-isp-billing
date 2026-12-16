// CSS Phase 4 G45r — nav inline slice 7: reference-jumpers,
// ont-diagnostics and mechanical-splice history/diagram inline
// styles migrated to classes in nav.css. Pass/fail state is a
// class on the ds status tokens; small text uses the floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G45r: shared log classes carry the old values', () => {
  assert.match(nav, /\.nav-log-empty \{\s*padding: var\(--space-2-5\);\s*color: var\(--muted\);\s*font-size: var\(--text-tab\);\s*text-align: center;/);
  // G14d6: the 6px radius rides --radius-6 (exact).
  assert.match(nav, /\.nav-log-item \{\s*border: var\(--border-width\) solid var\(--line\);\s*border-radius: var\(--radius-6\);\s*padding: var\(--space-2\) var\(--space-3\);/);
  assert.match(nav, /\.nav-log-head \{\s*display: flex;\s*justify-content: space-between;\s*font-weight: 700;/);
  assert.match(nav, /\.nav-log-meta \{\s*color: var\(--muted\);\s*font-size: var\(--text-tab\);/);
});

test('G45r: reference jumpers state is a class, not a colour', () => {
  const ref = read('nav-reference-jumpers.js');
  assert.match(ref, /class="ref-jumpers-svg nav-fluid-svg"/);
  assert.match(ref, /class="history-item nav-log-item"/);
  assert.match(ref, /r\.metrics\.trcVerificationPass \? 'nav-audit-verdict-pass' : 'nav-audit-verdict-fail'/);
});

test('G45r: mechanical splice state is a class, not a colour', () => {
  const mech = read('nav-mechanical-splice.js');
  assert.match(mech, /class="mechanical-splice-svg nav-fluid-svg"/);
  assert.match(mech, /class="empty-log-item nav-log-empty"/);
  assert.match(mech, /r\.metrics\.isOverallPass \? 'nav-audit-verdict-pass' : 'nav-audit-verdict-fail'/);
});

test('G45r: ont log classes ride tokens and the floor', () => {
  assert.match(nav, /\.ont-log-row \{\s*display: flex;\s*justify-content: space-between;\s*width: 100%;\s*align-items: center;/);
  assert.match(nav, /\.ont-score-badge \{\s*background: var\(--roster-slate-800\);\s*color: var\(--ds-strip-blue\);/);
  const ont = read('nav-ont-diagnostics.js');
  assert.match(ont, /class="ont-history-empty nav-history-empty nav-history-empty--pad"/);
  assert.match(ont, /class="count-badge ont-score-badge"/);
  assert.match(ont, /class="nav-inline-strong-meta"/);
});

test('G45r: three modules inline-free, no new hex, CRLF preserved', () => {
  for (const f of ['nav-reference-jumpers.js', 'nav-ont-diagnostics.js', 'nav-mechanical-splice.js']) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
  }
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.nav-log-empty'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45r block');
});
