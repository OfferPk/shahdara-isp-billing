// Top Defaulters compact sheet (2026-12-18, owner phone screenshot,
// re-derived on fresh main, supersedes stale PR 2662): the eyebrow +
// two-line title + stacked summary strips + three filter rows +
// manual-add bar ate half the phone sheet, leaving one customer card
// visible. Mobile CSS compacts the header, puts total/blocked in one
// summary row, makes the selects a true 2x2 grid, restores the 16px
// input floor, and tightens the manual-add bar and cards. Same batch:
// chart amount contrast, Partially Paid/Blocked badge tone, pre-lock
// WhatsApp gradient contrast. Every control and per-card action
// stays. Pattern-fake data only.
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
  assert.match(block, /\.td-modal-intro \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\);/); // Chief 2026-12-27: stacked, no overlap
  assert.match(block, /\.urdu-subtitle \{[^}]*grid-column: 1 \/ -1;/);
  assert.match(block, /\.td-balance-strip \{[^}]*flex-direction: column;/);
});

test('compact: filter labels get full rows at the 16px input floor', () => {
  const block = compactBlock();
  // Area keeps its base full-width span (no mobile auto override) and
  // risk takes a full row; dense flow pulls waada beside limit, so no
  // default or selected area/risk label truncates at 360px.
  assert.ok(!/\.defaulter-select-box:first-child \{\s*grid-column: auto;/.test(block),
    'mobile area-span override gone');
  assert.match(block, /\.defaulter-filter-grid \{\s*grid-auto-flow: dense;/);
  assert.match(block, /\.defaulter-select-box:nth-child\(3\) \{\s*grid-column: 1 \/ -1;/);
  for (const sel of ['defaulter-search-input', 'defaulter-area-select',
    'defaulter-limit-select', 'defaulter-risk-select', 'defaulter-waada-select']) {
    assert.ok(block.includes(`.${sel}`), `${sel} in compact input rule`);
  }
  assert.match(block, /min-height: var\(--btn-min-h\);/);
  // The 16px floor lives on the base rule now, so tablet widths are
  // covered too and the mobile override carries layout only.
  assert.match(css, /\.defaulter-waada-select \{[^}]*font-size: var\(--text-md\);/);
  assert.ok(!/\.defaulter-waada-select \{[^}]*font-size: 0\.85rem;/.test(css),
    'no 13.6px residue on defaulter inputs');
});

test('compact: long shield and vacation badges wrap inside the card', () => {
  assert.match(css, /\.defaulter-card-badges \.wada-badge \{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;[^}]*max-width: 100%;/);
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

test('dues contrast: chart amounts ride deep text tokens, fills stay bright', () => {
  assert.match(css, /\.td-bar-amount--critical \{ color: var\(--ds-danger\); \}/);
  assert.match(css, /\.td-bar-amount--high \{ color: var\(--qc-amber-text\); \}/);
  assert.match(css, /\.td-bar-amount--moderate \{ color: var\(--ds-warning\); \}/);
  assert.match(css, /\.td-chart-telemetry \.td-telemetry-critical \{ color: var\(--ds-danger\); \}/);
  assert.match(css, /\.td-bar-fill--critical \{ background: var\(--td-risk-critical\); \}/);
  assert.match(css, /\.td-bar-fill--high \{ background: var\(--td-risk-high\); \}/);
  assert.match(css, /\.td-bar-fill--moderate \{ background: var\(--td-risk-moderate\); \}/);
});

test('dues badges: Partially Paid and Blocked carry token tone', () => {
  assert.match(css, /\.partial-paid-badge \{[^}]*background: var\(--ds-success-bg\);[^}]*color: var\(--ds-success\);[^}]*border: 1px solid var\(--ds-success-border\);/);
  assert.match(css, /\.due-block-badge \{[^}]*background: var\(--ds-warning-bg\);[^}]*color: var\(--ds-warning\);[^}]*border: 1px solid var\(--ds-warning-border\);/);
});

test('dues prelock: WhatsApp gradient stops pass white-label contrast', () => {
  assert.match(css, /\.td-prelock-btn \{[^}]*background: linear-gradient\(90deg, var\(--color-whatsapp\), var\(--roster-kist-active\)\);/);
  assert.ok(!/\.td-prelock-btn \{[^}]*small-whatsapp-bright/.test(css), 'bright stop gone from prelock');
});
