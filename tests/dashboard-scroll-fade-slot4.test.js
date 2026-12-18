// Slot 4 dashboard scroll-fade: dashboard.css hides the scrollbar
// on exactly three horizontal rows (charts tabs, chart actions,
// recent-payment filters) but none carried the 96% edge fade
// every other hidden-scrollbar pill row has (QC pills, expense
// tabs, field-mode filters), so at 360px the cut-off last item
// looked like the end of the row. All three now fade, mirrored
// in RTL; mask alpha is theme-invariant so dark/light match.
// Worklist tabs and table/svg wraps keep a visible scrollbar
// and stay unfaded.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const ROWS = ['.dashboard-charts-tabs', '.chart-actions-scroll',
  '.recent-payments-filters'];

test('slot4: every hidden-scrollbar row carries the 96% edge fade', () => {
  assert.equal((css.match(/scrollbar-width: none;/g) || []).length, 3);
  const fade = '.dashboard-charts-tabs,\n.chart-actions-scroll,\n' +
    '.recent-payments-filters {\n' +
    '  mask-image: linear-gradient(to right, black 96%, transparent);\n' +
    '  -webkit-mask-image: linear-gradient(to right, black 96%, transparent);\n}';
  assert.ok(css.includes(fade), 'grouped fade rule');
  assert.ok(!css.includes('black 92%'), '92% stop fades the last badge');
});

test('slot4: RTL mirrors the fade to the overflow edge', () => {
  const rtl = ROWS.map((r) => `[dir="rtl"] ${r}`).join(',\n') + ' {\n' +
    '  mask-image: linear-gradient(to left, black 96%, transparent);\n' +
    '  -webkit-mask-image: linear-gradient(to left, black 96%, transparent);\n}';
  assert.ok(css.includes(rtl), 'rtl mirror rule');
  assert.equal((css.match(/mask-image:/g) || []).length, 4);
});

test('slot4: visible-scrollbar wraps stay unfaded, no hex added', () => {
  for (const sel of ['.worklist-tabs', '.dashboard-modal-table-wrap',
    '.staff-perf-table-wrap', '.otdr-modal-chart-wrap']) {
    assert.ok(!css.includes(`${sel} {\n  mask-image`), sel);
    assert.ok(!new RegExp(`\\[dir="rtl"\\] ${sel.replace('.', '\\.')}[,\\s{]`)
      .test(css), sel + ' rtl');
  }
  const tail = css.slice(css.indexOf('.dashboard-charts-tabs,\n.chart-actions-scroll'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'black keyword only');
});
