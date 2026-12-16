// CSS Phase 4 G13w8 — styles inline tail (styles.css only).
// Physical inline-direction declarations do not mirror in Urdu
// (RTL) mode (Sharafat 95). Twelve sites convert to logical
// properties: accent borders/bars and label alignment ride the
// inline start, the QC recent amount block and the analytics
// audit tooltip ride the inline end, and two symmetric shell
// padding pairs ride padding-inline-start/end. LTR rendering is
// identical; RTL now mirrors. Deliberate physical sites stay:
// the global-search icon/input reserve (icon sits physical right
// in both directions), print-area left:0 anchors, centred
// left:50% transforms, and amount text-align:right columns.
// No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

// Physical inline-direction census (comments stripped): longhand
// margin/padding/border left/right, left/right offsets, and
// text-align left/right.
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

test('G13w8-1: physical census drops by the twelve converted sites', () => {
  const c = physicalCensus();
  assert.equal(c['margin-left'] || 0, 0, 'last margin-left converted');
  assert.equal(c['border-left'] || 0, 0, 'last border-left converted');
  // G13x7 converted the next twelve asymmetric sites:
  // text-align-left 9 -> 0, padding-right 8 -> 7, left 18 -> 16.
  // G13y4 converted six symmetric pairs (twelve sites):
  // left 16 -> 13, right 7 -> 4, padding-left/right 7 -> 4.
  // G13z3 converted the last six symmetric pairs (twelve sites):
  // left 13 -> 10, right 4 -> 1, padding-left/right 4 -> 1.
  assert.equal(c['padding-left'], 1);
  assert.equal(c['padding-right'], 1);
  assert.equal(c.left, 10);
  assert.equal(c.right, 1);
  assert.equal(c['text-align-left'] || 0, 0);
  assert.equal(c['text-align-right'], 37, 'amount columns stay physical right');
  assert.equal(Object.values(c).reduce((a, b) => a + b, 0), 50);
});

test('G13w8-2: accent border and bars ride the inline start', () => {
  assert.ok(bare.includes('border-inline-start:3px solid var(--qc-indigo-text)'));
  assert.ok(bare.includes(".customer-item::before {\n  content: '';\n  position: absolute;\n  inset-inline-start: 0;"));
  assert.ok(bare.includes('#expensesView .table-scroll tbody tr::before {\n    content: "";\n    position: absolute;\n    inset-inline-start: 0;'));
});

test('G13w8-3: end-riding sites mirror to the inline end', () => {
  assert.ok(bare.includes('#quickCollectModal .rqp-row .qc-card-right {\n  flex-direction: column;\n  align-items: flex-end;\n  gap: 2px;\n  margin-inline-start: auto;'));
  assert.ok(bare.includes('.analytics-card-summary .audit-explainer .chart-caption{position:absolute;top:calc(100% + 4px);inset-inline-end:0;'));
  assert.ok(bare.includes('.qc-method-badge--nomark { padding-inline-start: var(--space-2); }'));
});

test('G13w8-4: card labels align to the inline start', () => {
  assert.ok(bare.includes('.staff-salary-card { display:grid; gap:var(--space-2); width:100%; min-height:44px; text-align:start;'));
  assert.ok(bare.includes('.analytics-card-toggle{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:var(--space-2);padding:0;border:0;background:transparent;cursor:pointer;text-align:start;'));
});

test('G13w8-5: symmetric shell padding pairs ride logical longhands', () => {
  assert.ok(bare.includes('.global-search-region,.view-nav,.transactions-view,.billing-reports-view{padding-inline-start:14px;padding-inline-end:14px}'));
  assert.ok(bare.includes('.transactions-view, .billing-reports-view, .phase3-view { padding-inline-start: var(--space-3); padding-inline-end: var(--space-3); }'));
  // Deliberate physical reserve stays: search icon sits right in
  // both directions, so the input keeps its physical padding.
  assert.ok(bare.includes('padding-left: var(--space-2);\n    padding-right: 36px;'),
    'search input physical reserve kept');
});
