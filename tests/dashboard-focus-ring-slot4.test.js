// Slot 4 dashboard focus ring: the global focus outline is 3px
// at a 2px offset (styles.css, flagged), needing 5px outside
// the border box, but the three dashboard tab/pill scroll rows
// pad 4px (charts tabs, worklist tabs) or 0 (recent-payment
// filters) and overflow-x:auto clips the outline at the row's
// padding box — a focused method pill kept only its two side
// arcs. The rows' buttons now carry an inset ring that paints
// inside the border and cannot be clipped; --green on
// inactive pills, --surface on the green active pill, the
// same pair reversed (7.99:1 light, 6.41:1 dark).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const styles = read('styles.css');

test('slot4: the three scroll-row buttons carry the inset focus ring', () => {
  const ring = '.dashboard-charts-tab-button:focus-visible,\n' +
    '.recent-payment-pill:focus-visible,\n' +
    '.worklist-tab-btn:focus-visible {\n' +
    '  box-shadow: inset 0 0 0 var(--border-width-3) var(--green);\n}';
  assert.ok(css.includes(ring), 'grouped inset ring');
  // The rows really are the clipping kind: overflow-x auto with
  // under 5px of block padding (4 / 0 / 4 measured in Chrome).
  for (const row of ['.dashboard-charts-tabs', '.recent-payments-filters',
    '.worklist-tabs']) {
    const at = css.indexOf(row + ' {');
    assert.ok(at >= 0, row);
    assert.ok(css.slice(at, at + 600).includes('overflow-x: auto'), row);
  }
});

test('slot4: active green pills ring in surface, both themes', () => {
  const ring = '.dashboard-charts-tab-button.is-active:focus-visible,\n' +
    '.recent-payment-pill.is-active:focus-visible {\n' +
    '  box-shadow: inset 0 0 0 var(--border-width-3) var(--surface);\n}';
  assert.ok(css.includes(ring), 'active inset ring');
  // Worklist active sits on --surface, so the --green ring
  // already contrasts there; no third rule may appear.
  assert.ok(!css.includes('.worklist-tab-btn.active:focus-visible'));
});

test('slot4: global outline untouched, no flag or hex added', () => {
  assert.ok(styles.includes(
    ':focus-visible {\n  outline: 3px solid var(--green) !important;\n' +
    '  outline-offset: 2px !important;\n}'), 'global baseline');
  const tail = css.slice(css.indexOf(
    '.dashboard-charts-tab-button:focus-visible,'));
  assert.ok(!tail.includes('!important'), 'no flagged declaration');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'token colours only');
  assert.equal((css.match(/box-shadow: inset 0 0 0 var\(--border-width-3\)/g)
    || []).length, 2);
});
