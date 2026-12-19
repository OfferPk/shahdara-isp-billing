// CSS Phase 4 G44f — dark-contrast important-flag tail, slice 2.
// Census at base: dark-contrast.css carried 139 important
// declarations after G44e. This slice demotes 45 more flags in
// families whose cascade win never needed the flag:
//  - Plan 590 status text (badge/revleak/hwaudit/power-outage/
//    cash/digital/collector/recovery/undo): dark selectors are
//    (0,2,0)-(1,1,0); every light rule is normal tier at (0,1,0)-
//    (1,0,0) in dashboard/styles/bulk-collect; no later sheet
//    mentions the classes; no inline styles. Only .text-danger
//    keeps its flag (its light rule is itself important tier).
//  - Business-health panel/score/text, customer receipt summary
//    and month rows, archived panel/item/unarchive button,
//    customer-card row family, tenure pill, prelock button and
//    profile service status: same proof against styles.css light
//    rules at (0,1,0)-(0,1,1), dark at (0,2,0)-(0,3,0).
// What stays flagged is load-bearing: the generic heading/label/
// card/button sweeps, hover restorations, ds-chip (components
// aria-pressed rival), tx-method (payments-list dark twin),
// WhatsApp/QC/glass rules and .text-danger.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const declCount = (rel) => strip(read(rel)).split('!important').length - 1;
const dark = strip(read('dark-contrast.css'));
const ruleBody = (css, sel) => {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, `rule ${sel} exists`);
  return css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
};

const DEMOTED = [
  '.badge-below-target', '.revleak-total', '.revleak-flag', '.revleak-amount',
  '.hwaudit-count', '.hwaudit-rx',
  '.power-outage-item-depleted .power-outage-remaining',
  '.cash-stat', '.digital-stat',
  '.collector-role-badge.digital-gateway', '.collector-role-badge.field-collector',
  '#quickCollectUndoBtn', '.recovery-age-badge', '.recovery-phone-line',
  '.business-health-panel', '.business-health-score',
  '.business-health-score > span',
  '.customer-receipt-summary', '.receipt-month-row',
  '.archived-customers-panel', '.archived-customers-panel > summary',
  '.archived-customer-item', '.archived-unarchive-button',
  '.customer-card-row-value strong', '.customer-card-row',
  '.customer-card-pill-row--spread .customer-card-tenure-pill',
  '.td-prelock-btn',
  '.profile-service-status-online', '.profile-service-status-offline',
];

test('G44f: dark-contrast important census drops by the demoted slice', () => {
  assert.equal(DEMOTED.length, 29);
  // G44g demoted the next 34-flag slice on top of this one;
  // G44h demoted 27 more on top of that.
  assert.equal(declCount('dark-contrast.css'), 33 /* Dashboard/Expenses batch: +3 load-bearing flags (roznamcha pill, photo-hisaab amber) */);
});

test('G44f: demoted families carry no flag but keep their values', () => {
  for (const sel of DEMOTED) {
    const body = ruleBody(dark, `[data-theme="dark"] ${sel}`);
    assert.ok(!body.includes('!important'), `${sel} demoted`);
    assert.ok(body.trim().length > 0, `${sel} keeps declarations`);
  }
  assert.ok(ruleBody(dark, '[data-theme="dark"] .revleak-total')
    .includes('color: var(--ds-danger);'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .business-health-panel')
    .includes('background: var(--dk-surface);'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .collector-role-badge.field-collector')
    .includes('background: var(--ds-success-bg);'));
});

test('G44f: no later sheet mentions the demoted classes', () => {
  const later = ['payments-list.css', 'profile-ui.css', 'payments-inbox.css',
    'components.css', 'field-view.css'];
  const classes = ['badge-below-target', 'revleak-total', 'revleak-flag', 'revleak-amount',
    'hwaudit-count', 'hwaudit-rx', 'cash-stat',
    'digital-stat', 'collector-role-badge', 'recovery-age-badge',
    'recovery-phone-line', 'business-health-panel', 'business-health-score',
    'customer-receipt-summary', 'receipt-month-row', 'archived-customer',
    'archived-unarchive', 'customer-card-row', 'customer-card-tenure',
    'td-prelock', 'profile-service-status-'];
  for (const file of later) {
    const css = read(file);
    for (const cls of classes) {
      assert.ok(!css.includes(cls), `${file} must not mention ${cls}`);
    }
  }
});

test('G44f: light rivals stay normal tier below the dark selectors', () => {
  const dashboard = strip(read('dashboard.css'));
  for (const sel of ['.revleak-total', '.cash-stat', '.hwaudit-count']) {
    assert.ok(!ruleBody(dashboard, sel).includes('!important'),
      `${sel} light rule is normal tier, so the dark rule wins unflagged`);
  }
  const styles = strip(read('styles.css'));
  for (const sel of ['.customer-receipt-summary', '.receipt-month-row',
    '.archived-unarchive-button']) {
    assert.ok(!ruleBody(styles, sel).includes('!important'),
      `${sel} light rule is normal tier`);
  }
});

test('G44f: load-bearing flags stay (important-tier and later-sheet rivals)', () => {
  assert.ok(ruleBody(dark, '[data-theme="dark"] .text-danger').includes('!important'));
  // business-health-next-step light rule is itself important tier.
  assert.ok(ruleBody(dark, '[data-theme="dark"] .business-health-next-step').includes('!important'));
  assert.ok(dark.includes('.ds-chip--overdue {\n  background: var(--color-danger-bg) !important;'));
  assert.ok(dark.includes(':is(.tx-method-cash, .tx-method-easypaisa) {\n  background: var(--ds-success-bg) !important;'));
  assert.ok(dark.includes('color: var(--dk-ink) !important;'));
  assert.ok(dark.includes('background: var(--dk-line) !important;'));
});
