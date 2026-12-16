// CSS Phase 3 P3-9 PR-A: dead/redundant button-height !important
// removals in styles.css only. The 44px floor + defeaters architecture
// is load-bearing (62 of 63 button height !importants stay); this
// slice removes only prep-proven dead/redundant declarations, with
// probe-verified identical computed heights before/after.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function ruleBlocks(selector) {
  const blocks = [];
  let i = 0;
  while (true) {
    const start = styles.indexOf(selector + ' {', i);
    if (start === -1) break;
    const open = styles.indexOf('{', start);
    const close = styles.indexOf('}', open);
    blocks.push(styles.slice(open + 1, close));
    i = close + 1;
  }
  return blocks;
}

test('P3-9: the 44px floor rule is untouched, exact text', () => {
  assert.ok(styles.includes('button:not([hidden]) { min-height: 44px !important; }'));
});

test('P3-9: the 34px close defeater is untouched, exact text', () => {
  assert.ok(styles.includes(
    'button:not([hidden]).sheet-close-btn { min-height: 34px !important; }'));
});

test('P3-9: QC close dead 32px height pair is gone, governing 34px stays', () => {
  const blocks = ruleBlocks('#quickCollectModal #closeQuickCollectModalBtn');
  assert.equal(blocks.length, 2, 'base rule + one governing 34px rule (duplicate removed)');
  for (const b of blocks) {
    assert.ok(!b.includes('height: 32px'), 'no dead 32px height');
    assert.ok(!b.includes('min-height: 32px'), 'no dead 32px min-height');
  }
  assert.ok(blocks.some((b) => b.includes('height: 34px')
    && b.includes('min-height: 34px;')), 'governing 34px pair present; generic flagged close rule beats floor (G42c8)');
});

test('P3-9: QC help-info dead 40px min-height gone, state rules govern', () => {
  const blocks = ruleBlocks('#quickCollectModal .help-info-btn');
  assert.equal(blocks.length, 2, 'both base (i) rules remain for width/colour');
  for (const b of blocks) {
    assert.ok(!b.includes('min-height: 40px'), 'dead 40px min-height removed');
    assert.ok(b.includes('width: 40px'), 'base geometry kept');
  }
  assert.ok(styles.includes(
    '#quickCollectModal:not(.qc-success-open) .help-info-btn {\n  width: 34px;\n  height: 34px;\n  min-width: 34px;\n  min-height: 34px !important;\n}'),
    'non-success 34px governing rule exact');
  assert.ok(styles.includes(
    '#quickCollectModal.qc-success-open .help-info-btn { width: 36px; height: 36px; min-width: 36px; min-height: 36px !important; }'),
    'success 36px governing rule exact');
});

test('P3-9: report-filter redundant 44px !important gone, floor covers it', () => {
  const blocks = ruleBlocks('  .report-filter-button');
  for (const b of blocks) {
    assert.ok(!b.includes('min-height: 44px !important'),
      'no restated-floor declaration');
  }
  // G42b8 demoted the sibling font-size flag (latest equal-specificity
  // rule); the declaration itself is kept at the same value.
  assert.ok(blocks.some((b) => b.includes('font-size: 12px;')),
    'sibling font-size declaration kept');
});

test('P3-9: below-44 defeaters sampled stay (chips, payroll, eds)', () => {
  assert.ok(styles.includes('button:not([hidden]).quick-method-chip {\n  min-height: 40px !important;'));
  assert.ok(styles.includes('button:not([hidden]).quick-method-chip.bwb-big {\n  min-height: 40px;'),
    'bwb-big flag demoted G42c5: base chip flagged 40px governs');
  assert.ok(styles.includes('min-height:42px !important'), 'payroll-log-btn defeater stays');
});
