// Top Defaulters compact sheet (2026-12-18, owner phone screenshot):
// the eyebrow + two-line title + stacked summary strips + three filter
// rows + manual-add bar ate half the phone sheet, leaving one customer
// card visible. Mobile CSS compacts the header, puts total/blocked in
// one summary row, makes the selects a true 2x2 grid, restores the
// 16px input floor, and tightens the manual-add bar and cards. Every
// control and per-card action stays. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const html = fs.readFileSync(path.resolve('./index.html'), 'utf-8');
const css = fs.readFileSync(path.resolve('./styles.css'), 'utf-8');

function modalSlice() {
  const start = html.indexOf('id="topDefaultersModal"');
  const end = html.indexOf('<dialog', start + 1);
  return html.slice(start, end === -1 ? undefined : end);
}
function compactBlock() {
  const at = css.indexOf('Top Defaulters compact sheet');
  assert.ok(at >= 0, 'compact sheet block exists');
  return css.slice(at, css.indexOf('.lock-due-toggle', at));
}

test('compact: mobile header is one line, eyebrow hidden', () => {
  const block = compactBlock();
  assert.match(block, /@media \(max-width: 640px\)/);
  assert.match(block, /#topDefaultersModal \.eyebrow \{\s*display: none;/);
  assert.match(block, /\.billing-modal-header h2 \{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/);
});

test('compact: total and blocked share one summary row', () => {
  const block = compactBlock();
  assert.match(block, /\.td-modal-intro \{[^}]*display: grid;[^}]*grid-template-columns: 1fr 1fr;/);
  assert.match(block, /\.urdu-subtitle \{[^}]*grid-column: 1 \/ -1;/);
  assert.match(block, /\.td-balance-strip \{[^}]*flex-direction: column;/);
});

test('compact: filters are a true 2x2 grid at the 16px input floor', () => {
  const block = compactBlock();
  assert.match(block, /\.defaulter-select-box:first-child \{\s*grid-column: auto;/);
  for (const sel of ['defaulter-search-input', 'defaulter-area-select',
    'defaulter-limit-select', 'defaulter-risk-select', 'defaulter-waada-select']) {
    assert.ok(block.includes(`.${sel}`), `${sel} in compact input rule`);
  }
  assert.match(block, /min-height: var\(--btn-min-h\);[^}]*font-size: var\(--text-md\);/);
});

test('compact: manual-add bar and cards tighten, tokens only', () => {
  const block = compactBlock();
  assert.match(block, /\.due-manual-add > summary\.secondary-button \{[^}]*min-height: var\(--btn-min-h\);[^}]*font-size: var\(--text-sm\);/);
  assert.match(block, /\.defaulter-card \{[^}]*padding: var\(--space-2\) var\(--space-2-5\);/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no raw hex in compact block');
  assert.ok(!block.includes('!important'), 'no new important in compact block');
});

test('compact: every control and action survives', () => {
  const modal = modalSlice();
  for (const id of ['topDefaultersSearchInput', 'topDefaultersAreaSelect',
    'topDefaultersLimitSelect', 'topDefaultersRiskSelect', 'topDefaultersWaadaSelect',
    'topDefaultersHeaderTotal', 'topDefaultersBlockedSummary', 'dueManualSearch',
    'dueManualCustomer', 'dueManualSaveBtn', 'topDefaultersList',
    'topDefaultersExportCsvBtn', 'topDefaultersPrintA4Btn',
    'topDefaultersCopyBriefingBtn', 'closeTopDefaultersModalBtn']) {
    assert.ok(modal.includes(`id="${id}"`), `${id} still in modal`);
  }
  assert.ok(modal.includes('value="20" selected'), 'Top 20 stays the default limit');
  assert.ok(!modal.includes('style="margin-top: 16px;"'), 'toolbar inline margin moved to CSS');
  assert.ok(!modal.includes('style="margin-top: 10px;"'), 'manual/list inline margins moved to CSS');
});
