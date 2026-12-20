// CSS Phase 4 G44i — components important tail, audit closure. The
// sixteen flags left by G44b were re-audited against their rivals,
// including a before/after probe demoting the analytics
// checkbox/radio width flag: at phone width the checkbox stretched
// to the full panel (the label-input width rule it defeats is itself
// flagged), so that flag is load-bearing too. Every remaining flag
// beats a flagged rival or an inline style; the census stays at
// sixteen and this test pins each family to its rival. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('components.css');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = read('styles.css');
const html = read('index.html');

test('G44i: census stays at seventeen flagged declarations', () => {
  assert.equal((code.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.ok(css.includes('G44i flag census'));
});

test('G44i: analytics width flags beat each other and inline widths', () => {
  // The full-width rule is flagged, so the checkbox/radio exemption
  // must be flagged too (probe: demoting it stretched the checkbox
  // to the full panel width at 360px).
  assert.ok(code.includes('label textarea { width: 100% !important; }'));
  assert.ok(code.includes('label input[type="radio"] { width: auto !important; }'));
  assert.ok(code.includes('display: grid !important'), 'vs inline display flex');
  assert.ok(/<textarea[^>]*style="width:/.test(html), 'inline textarea width rival exists');
});

test('G44i: collapsed ops bodies beat inline display children', () => {
  assert.ok(code.includes(
    '.ops-accordion[data-collapsed="true"] > :not(.table-heading) { display: none !important; }'));
  assert.ok(html.includes('style="display: flex; flex-wrap: wrap;'),
    'inline display rival exists in ops sections');
});

test('G44i: floor, focus and dark rivals are still flagged', () => {
  assert.ok(styles.includes('button:not([hidden]) { min-height: 44px !important; }'), 'button floor');
  assert.ok(styles.includes('outline: 3px solid var(--green) !important;'), 'focus baseline');
  assert.ok(/\[data-theme="dark"\] input,[\s\S]{0,200}background:[^;]+!important;/.test(styles),
    'dark generic input');
  for (const decl of ['min-height: 24px !important', 'min-height: 28px !important',
    'min-height: 34px !important', 'min-height: 40px !important',
    'min-height: 0 !important', 'outline: none !important',
    'background: var(--surface-soft) !important']) {
    assert.ok(code.includes(decl), decl + ' stays');
  }
});

test('G44i: components.css stays hex-free', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code));
});
