// CSS Phase 4 G08 — [hidden] guard + visibility audit (styles.css only).
// Fixes: batch 28 item 1 (4af-1) + batch 8 item 3 (4l-3).
//
// Audit on base 1781b2a4: a bare [hidden] guard already exists in
// nav.css (display:none with !important at specificity (0,1,0)), but it
// loses to any display rule with !important above that specificity.
// Tree-wide there were 24 such competing selectors; in styles.css the
// non-print ones were the QC modal-heading flex family and the
// small-screen dialog heading flex. One more real conflict reached
// into styles.css from a later stylesheet: the desktop
// transaction-filters flex rule (payments-list.css) beat the weak
// .transaction-filters[hidden] rule, so the collapsed advanced panel
// showed from 900px up. (The toast stack grid rule in
// ui-feedback.css looked like the same trap, but that file already
// carries its own stack-scoped [hidden] guard; it is pinned below.)
//
// This change adds specificity-adequate guards mirroring those
// competing selectors, and removes 32 class-specific [hidden]
// selectors in styles.css whose elements face no competing display
// rule with !important, so the nav.css bare guard provably covers
// them. Rules pinned by older tests and descendant guards stay for
// the tail programme. Visibility audit (4l-3): every
// visibility:hidden site in styles.css is deliberate space-keeping
// (9 print-technique selectors, 2 row check-marks), so none converts to
// display:none; the pins below keep that verdict honest.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const uiFeedbackCss = read('ui-feedback.css');
const paymentsListCss = read('payments-list.css');

test('4af-1: bare [hidden] guard stands in nav.css', () => {
  assert.ok(
    navCss.includes('[hidden],\n.speed-dial-backdrop[hidden],'),
    'bare guard selector list present',
  );
  const i = navCss.indexOf('[hidden],');
  const body = navCss.slice(navCss.indexOf('{', i), navCss.indexOf('}', i));
  assert.ok(body.includes('display: none !important;'), 'guard forces display none');
});

test('4af-1: toast hidden in the stack is already guarded in ui-feedback.css', () => {
  assert.ok(
    uiFeedbackCss.includes('.tsx-stack > .tsx, .tsx-stack > #toast {'),
    'competing stack rule still present (guard necessity)',
  );
  assert.ok(
    uiFeedbackCss.includes('.tsx-stack > [hidden], .tsx-stack > #toast[hidden] { display: none; }'),
    'pre-existing stack guard at (1,2,0) pinned — G13u2 demoted it with the grid rule it guards; nav bare [hidden] guard stays important-tier',
  );
  assert.ok(
    stylesCss.includes('#toast[hidden] {\n  display: none;\n}'),
    'plain toast guard kept for the out-of-stack state',
  );
});

test('4af-1: collapsed transaction filters stay hidden on desktop', () => {
  assert.ok(
    paymentsListCss.includes('#transactionsView .transaction-filters'),
    'competing desktop flex rule still present (guard necessity)',
  );
  assert.ok(
    stylesCss.includes('#transactionsView .transaction-filters[hidden] { display: none; }'),
    'mirrored guard at (1,2,0) present (G42c9: flag demoted, nav bare [hidden] flagged guard covers the normal flex rival)',
  );
  assert.ok(
    !stylesCss.includes('\n.transaction-filters[hidden] { display: none; }'),
    'old weak (0,2,0) non-important rule gone',
  );
});

test('4af-1: QC heading children hide in both modal states', () => {
  assert.ok(
    stylesCss.includes('#quickCollectModal.qc-success-open .modal-heading > div {'),
    'success flex rule still present (guard necessity)',
  );
  assert.ok(
    stylesCss.includes('#quickCollectModal:not(.qc-success-open) .modal-heading > div {'),
    'non-success flex rule still present (guard necessity)',
  );
  assert.ok(
    stylesCss.includes(
      '#quickCollectModal.qc-success-open .modal-heading > div[hidden],\n' +
      '#quickCollectModal:not(.qc-success-open) .modal-heading > div[hidden] { display: none !important; }',
    ),
    'state-mirrored heading guards present',
  );
  assert.ok(
    stylesCss.includes('#quickCollectModal .modal-heading > div.qc-help-popover[hidden] { display: none !important; }'),
    'original popover guard kept (pinned by qc-success tests)',
  );
});

test('4af-1: dialog heading guard beats the sticky-header flex rule', () => {
  assert.ok(
    stylesCss.includes('dialog .modal-heading[hidden] { display: none; }'),
    'dialog heading guard at (0,2,1) present (G42c9: flag demoted, nav bare [hidden] flagged guard covers)',
  );
});

test('4af-1: redundant class-specific [hidden] selectors removed', () => {
  const removed = [
    '.toast[hidden]', '.global-customer-results[hidden]',
    '.report-not-set-note[hidden]', '.incident-form[hidden]',
    '.incident-empty[hidden]', '.provider-cost-empty[hidden]',
    '.storage-recovery-warning[hidden]', '.empty-state[hidden]',
    '.annual-empty-month[hidden]', '.status-board-banner[hidden]',
    '.profile-tab-panel[hidden]', '.customer-profile-view[hidden]',
    '.customer-profile-form[hidden]', '.customer-search-clear[hidden]',
    '.backup-controls-panel[hidden]', '.detail-identity-actions[hidden]',
    '.mobile-more-menu[hidden]', '.owner-filter-grid label[hidden]',
    '#inventoryMovementForm label[hidden]', '.qa-favorites-row[hidden]',
    '.qa-recent-row[hidden]', '.qa-tool-cell[hidden]',
    '.voice-mic-btn[hidden]', '.home-backup-chip[hidden]',
    '.billing-slip-segment[hidden]', '.draft-restore-notice[hidden]',
    '.profile-prorata-preview[hidden]',
    '.customer-table-wrap[hidden]', '.field-error[hidden]',
    '#expensePayrollPrefillNotice[hidden]', '#expenseTableCount[hidden]',
  ];
  for (const sel of removed) {
    assert.ok(!stylesCss.includes(sel), `removed selector absent: ${sel}`);
  }
  assert.ok(
    stylesCss.includes('#expenseTableCount:empty {'),
    'expense count empty-state rule kept after dropping its [hidden] twin',
  );
});

test('4af-1: pinned and descendant [hidden] rules stay for the tail', () => {
  // G42c3: the class guards below dropped their own flag — the nav
  // bare [hidden] guard above already forces display:none.
  const kept = [
    '#clearGlobalSearch[hidden]{display:none}',
    '.table-card[hidden], .table-filter-toolbar[hidden]{display:none}',
    '.payroll-paid-strip[hidden]{display:none}',
    '.wa-tab-panel[hidden]{display:none}',
    '[data-area-network-tab][hidden]{display:none}',
    '#inventoryMetricGrid[hidden] { display: none; }',
    '#inventoryFilterToolbar[hidden] { display: none; }',
    // Pinned by qc-cash-modal-overhaul.test.js (CI caught its removal:
    // the bare guard covers .rqp-rows, but the older pin stays until
    // the tail programme retires both together).
    '.rqp-rows[hidden] {\n  display: none;\n}',
    '.form-actions [hidden]{display:none}',
    '.analytics-panel [hidden]{display:none}',
    '.form-grid [hidden] { display: none; }',
  ];
  for (const rule of kept) {
    assert.ok(stylesCss.includes(rule), `kept rule present: ${rule}`);
  }
});

test('4l-3: styles.css visibility:hidden sites are all deliberate', () => {
  const printSelectors = stylesCss.match(/body\.printing-[\w-]+(?:\.printing-[\w-]+){2} \*/g) || []; // G42d6: hidden arms triple the class (0,3,1), flags demoted
  assert.equal(printSelectors.length, 9, 'nine print-technique visibility selectors');
  const printDecls = stylesCss.match(/visibility:\s*hidden\s*;/g) || []; // G42d6: demoted, no flag
  assert.equal(printDecls.length, 8, 'eight print visibility declarations (register pair shares one)');
  for (const check of ['.newcust-month-row-check', '.bsp-row-check']) {
    assert.ok(
      stylesCss.includes(`${check} { flex-shrink: 0; visibility: hidden;`),
      `space-keeping check-mark kept: ${check}`,
    );
  }
  const all = stylesCss.match(/visibility:\s*hidden/g) || [];
  assert.equal(all.length, 10, 'no other visibility:hidden sites in styles.css');
});
