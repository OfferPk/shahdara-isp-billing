// CSS Phase 4 G45o — nav inline slice 4: the wifi-survey and
// fusion-splice log tables plus the connector-cleaning diagram and
// audit list migrated to classes in nav.css. Colours ride flipping
// tokens; small text uses the 12px floor token.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nav = read('nav.css').replace(/\/\*[\s\S]*?\*\//g, '');
const MODULES = ['nav-wifi-survey.js', 'nav-fusion-splice.js',
  'nav-connector-cleaning.js'];

test('G45o: log alert classes carry the old values', () => {
  assert.match(nav, /\.nav-log-alert \{\s*font-size: var\(--text-xs\);\s*padding: var\(--space-1-5\) var\(--space-2-5\);\s*margin: 0;/); // G13j3: 6px padding rides --space-1-5
  assert.match(nav, /\.nav-log-alert-gap \{\s*margin-bottom: var\(--space-1\);/);
  for (const f of MODULES.slice(0, 2)) {
    assert.match(read(f), /alert-success nav-log-alert"/, f);
    assert.match(read(f), /alert-warning nav-log-alert nav-log-alert-gap"/, f);
    assert.match(read(f), /class="nav-audit-row"/, f);
    assert.match(read(f), /nav-audit-cell nav-audit-strong nav-inline-mono/, f);
  }
});

test('G45o: connector diagram class carries the old values on tokens', () => {
  assert.match(nav, /\.cleaning-diagram-svg \{\s*width: 100%;\s*max-width: 560px;\s*height: auto;\s*display: block;\s*margin: 0 auto;\s*background: var\(--color-slate-900\);\s*border-radius: var\(--radius-xs\);/);
  assert.match(read('nav-connector-cleaning.js'), /class="cleaning-diagram-svg"/);
});

test('G45o: connector audit classes ride flipping tokens', () => {
  assert.match(nav, /\.clean-audit-item \{\s*border-bottom: var\(--border-width\) solid var\(--line\);/);
  assert.match(nav, /\.clean-audit-title \{\s*font-weight: 600;\s*color: var\(--ink\);/);
  assert.match(nav, /\.clean-audit-meta \{\s*color: var\(--muted\);\s*font-size: var\(--text-xs\);/);
  assert.match(nav, /\.clean-audit-badge-ok \{\s*background: var\(--color-emerald-dark\);/);
  assert.match(nav, /\.clean-audit-badge-low \{\s*background: var\(--color-danger-strong\);/);
  assert.match(nav, /\.clean-audit-risk-critical \{\s*color: var\(--ds-danger-strong\);/);
  const src = read('nav-connector-cleaning.js');
  assert.match(src, /clean-audit-badge \$\{r\.estimatedSuccessRatePercent >= 85 \? 'clean-audit-badge-ok' : 'clean-audit-badge-low'\}/);
  assert.match(src, /clean-audit-risk\$\{r\.staticRiskLevel === 'CRITICAL' \? ' clean-audit-risk-critical' : ''\}/);
});

test('G45o: the three modules have no inline left', () => {
  for (const f of MODULES) {
    assert.ok(!read(f).includes('style='), f + ' still has inline style');
  }
});

test('G45o: no new hex in nav.css additions, CRLF preserved', () => {
  const raw = fs.readFileSync(new URL('../nav.css', import.meta.url));
  assert.equal((raw.toString('latin1').match(/\r/g) || []).length, 309);
  const tail = nav.slice(nav.indexOf('.nav-log-alert'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'hex in G45o block');
});
