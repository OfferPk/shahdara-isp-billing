// CSS Phase 4 G13x7 — styles inline tail 2 (styles.css only).
// The asymmetric label/indent sites named as the G13w8 tail:
// every remaining text-align:left label rides text-align:start,
// the analytics link card end reserve rides padding-inline-end,
// and the skip-link hide/show offsets ride inset-inline-start.
// LTR rendering is identical; Urdu (RTL) now mirrors. The
// customer-card name box keeps direction:ltr, so start is still
// its physical left there. Deliberate physical sites stay:
// amount text-align:right columns, the global-search icon/input
// reserve, print-area left:0 anchors, centred left:50%
// transforms, and symmetric left/right pairs. No new hex,
// parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function physicalCensus() {
  const counts = {};
  for (const rule of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const decl of rule[2].split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      const prop = decl.slice(0, i).trim();
      const value = decl.slice(i + 1).trim().replace('!important', '').trim();
      if (['margin-left', 'margin-right', 'padding-left', 'padding-right',
        'border-left', 'border-right', 'left', 'right'].includes(prop)) {
        counts[prop] = (counts[prop] || 0) + 1;
      } else if (prop === 'text-align' && (value === 'left' || value === 'right')) {
        counts[`text-align-${value}`] = (counts[`text-align-${value}`] || 0) + 1;
      }
    }
  }
  return counts;
}

test('G13x7-1: physical census drops by the twelve converted sites', () => {
  const c = physicalCensus();
  assert.equal(c['text-align-left'] || 0, 0, 'last text-align:left converted');
  // G13y4 converted six symmetric pairs (twelve sites):
  // left 16 -> 13, right 7 -> 4, padding-left/right 7 -> 4.
  // G13z3 converted the last six symmetric pairs (twelve sites):
  // left 13 -> 10, right 4 -> 1, padding-left/right 4 -> 1.
  assert.equal(c['padding-left'], 1);
  assert.equal(c['padding-right'], 1);
  assert.equal(c.left, 10);
  assert.equal(c.right, 1);
  assert.equal(c['text-align-right'], 37, 'amount columns stay physical right');
  assert.equal(Object.values(c).reduce((a, b) => a + b, 0), 50);
});

test('G13x7-2: summary, report and section values align to the inline start', () => {
  assert.ok(bare.includes('.summary-value, .phase3-metric strong {\n  max-width: 100%;\n  margin: var(--space-1) 0;\n  text-align:start;'));
  assert.ok(bare.includes('.monthly-report-list .report-row > .report-cell:nth-of-type(6) .report-cell-value {\n    text-align: start;'));
  assert.ok(bare.includes('#dailyRoznamchaSection .summary-value,\n#ownerKhataSection .summary-value { text-align: start; }'));
});

test('G13x7-3: card and row labels align to the inline start', () => {
  assert.ok(bare.includes('direction: ltr;\n  text-align: start;'),
    'customer name box stays LTR, start is its left');
  assert.ok(bare.includes('#homeBudgetView .phase3-metric strong{text-align:start}'));
  assert.ok(bare.includes('button.home-budget-month-row{min-height:0 !important;width:100%;padding:0;border:0;background:none;cursor:pointer;text-align:start;'));
  assert.ok(bare.includes('.expense-kpi-grid .phase3-metric strong{text-align:start;'));
  assert.ok(bare.includes('border-top:1px solid var(--ds-divider);text-align:start;cursor:pointer}'));
});

test('G13x7-4: skip-link offsets ride the inline start', () => {
  assert.ok(bare.includes('.skip-link{position:absolute;inset-inline-start:-999px;'));
  assert.ok(bare.includes('.skip-link:focus{inset-inline-start:8px}'));
});

test('G13x7-5: analytics card end reserve rides padding-inline-end', () => {
  assert.ok(bare.includes('.analytics-link-card{display:grid;gap:var(--space-1);padding:var(--space-2-5) var(--space-3);padding-inline-end:56px;'));
  // Deliberate physical reserve stays: search icon sits right in
  // both directions, so the input keeps its physical padding.
  assert.ok(bare.includes('padding-left: var(--space-2);\n    padding-right: 36px;'),
    'search input physical reserve kept');
});
