// Slot 4 dashboard hisaab-metric value fit: the nine metric
// tiles (Hisaab month + lifetime, Total Installation) render
// bare JS figures (setBareMoney strips the PKR prefix). The
// design rule sizes them var(--text-sm) for the ~80px phone
// card, but it is (0,2,0) in dashboard.css and components.css
// loads later in the same layer with an equally specific
// generic .ds-stat .home-kpi-val rule, so phones computed
// 17px. Chrome on the real markup, pattern-fake lifetime
// figures, both themes: 4,140,000 needs 86px in a 79px box
// at 360px and a 65px box at 320px, where the last digit
// slides under the next tile. The scoped (0,3,0) phone rule
// restores the designed size; wider screens keep the
// generic size, which fits there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const html = read('index.html');
const app = read('app.js');

test('slot4: nine metric tiles render bare JS figures', () => {
  assert.equal((html.match(/class="ds-stat hisaab-metric/g) || []).length, 9,
    'exactly nine hisaab-metric tiles (month, lifetime, installation)');
  assert.equal((html.match(/hisaab-metric-grid/g) || []).length, 3,
    'exactly three metric grids');
  assert.ok(app.includes('setBareMoney'), 'JS strips the PKR prefix');
  // The original design rule stays; the tail only wins the cascade.
  assert.match(css, /\.hisaab-metric \.home-kpi-val \{[^}]*font-size:\s*var\(--text-sm\)/);
});

test('slot4: phone value restores the designed fit size', () => {
  const rule = '@media (max-width: 620px) {\n' +
    '  .hisaab-metric-grid .hisaab-metric .home-kpi-val {\n' +
    '    font-size: var(--text-sm);\n' +
    '    overflow-wrap: anywhere;\n  }\n}';
  assert.ok(css.includes(rule), 'scoped (0,3,0) phone fit rule at the tail');
  const pad = '@media (max-width: 380px) {\n' +
    '  .hisaab-metric-grid .hisaab-metric {\n' +
    '    padding-inline: var(--space-1);\n  }\n}';
  assert.ok(css.includes(pad), 'narrow tile padding rule at the tail');
  // No global value restyle: KPI strip values keep their size.
  assert.ok(!/(^|\n)\.home-kpi-val\s*\{[^}]*var\(--text-sm\)/.test(css.slice(css.lastIndexOf('@media (max-width: 620px)'))),
    'tail does not restyle every KPI value');
});

test('slot4: tail is flag/hex/weight-800 free, exceptions untouched', () => {
  const tail = css.slice(css.lastIndexOf('.hisaab-metric-grid .hisaab-metric .home-kpi-val'));
  assert.ok(!tail.includes('!important'), 'no flagged declaration');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'no new hex');
  assert.ok(!tail.includes('800'), 'weight-800 stays locked');
  assert.ok(!tail.includes('.modal-close-btn'), '34px close untouched');
  assert.ok(!tail.includes('recent-payment'), '28px summary untouched');
});
