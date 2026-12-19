// G42aa: stable-token quintet migrated; ratchet re-pinned.
// CSS Phase 4 G44h — dark-contrast important-flag tail, slice 4.
// Census at base: dark-contrast.css carried 60 important
// declarations after G44g. This slice demotes 27 more flags in
// families whose cascade win never needed the flag:
//  - Summary/accent/danger text, badge group + status pairs,
//    danger-button, primary-button, glass-secondary, add/icon
//    button, profile/receipt/backup/chart text, chart-svg and
//    profile-avatar: dark selectors are (0,2,0)-(1,1,0); every
//    light rule is normal tier at lower specificity in
//    styles.css/dashboard.css/nav.css; later sheets mention
//    these classes only for layout; the elements carry no inline
//    styles. The glass-secondary element also rides
//    .secondary-button, so the flagged button group still governs
//    its resting surface exactly as before. Demoting the badge
//    group lets the forced-colors / prefers-contrast badge
//    borders take their intended colour and revives the
//    profile-service online/offline text colours (probe delta:
//    muted before, success/danger after).
// Flags stay load-bearing where a flagged sweep or an
// important-tier light rule is the rival: heading/label/card/
// button sweeps, service-choice-not-set, customer-card-open-hint,
// btn-neon-glass, WhatsApp, ds-chip, tx-method, text-danger,
// business-health-next-step and the QC success pills.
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
  'summary:not(.help-icon):not(.primary-button)', // slot-css-1657 primary summary dark label
  '.danger, [data-theme="dark"] .text-button.danger',
  '.text-button.danger',
  ':is(.primary-button, #srPrimaryAction, .skip-link)',
  '.btn-glass-secondary',
  ':is(#addCustomerButton, .icon-button)',
  '.receipt-month-heading strong',
  'svg[class*="svg"]',
  '#profileAvatar',
];

test('G44h: dark-contrast important census drops by the demoted slice', () => {
  assert.equal(declCount('dark-contrast.css'), 33 /* Dashboard/Expenses batch: +3 load-bearing flags (roznamcha pill, photo-hisaab amber) */);
});

test('G44h: demoted families carry no flag but keep their values', () => {
  for (const sel of DEMOTED) {
    const body = ruleBody(dark, `[data-theme="dark"] ${sel}`);
    assert.ok(!body.includes('!important'), `${sel} demoted`);
    assert.ok(body.trim().length > 0, `${sel} keeps declarations`);
  }
  assert.ok(dark.includes('[data-theme="dark"] #welcomeCount { color: var(--dk-accent); }'));
  assert.ok(dark.includes('.status-received { color: var(--ds-success); background: var(--ds-success-bg); }'));
  assert.ok(dark.includes('.status-pending { color: var(--ds-warning); background: var(--ds-warning-bg); }'));
  assert.ok(dark.includes('.status-partial { color: var(--color-info-strong); background: var(--bg-card); }'));
  assert.ok(dark.includes('#backupStorageQuota) { color: var(--dk-ink); }'));
  assert.ok(dark.includes('.chart-card figcaption p, .chart-card p) { color: var(--dk-muted); }'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .btn-glass-secondary')
    .includes('background: var(--btn-glass-secondary-bg);'));
});

test('G44h: later sheets set no rival property on the demoted classes', () => {
  const later = {
    'payments-list.css': ['footer-export', 'closing-metrics',
      'profile-summary-stat', 'receipt-month-heading', 'backup-manager-heading',
      'phase3-metric', 'global-search-help', 'chart-card', 'text-button',
      'skip-link', 'icon-button'],
    'profile-ui.css': ['footer-export', 'closing-metrics',
      'profile-summary-stat', 'receipt-month-heading', 'backup-manager-heading',
      'phase3-metric', 'global-search-help', 'chart-card', 'text-button',
      'skip-link', 'icon-button'],
    'payments-inbox.css': ['footer-export', 'closing-metrics',
      'profile-summary-stat', 'receipt-month-heading', 'backup-manager-heading',
      'phase3-metric', 'global-search-help', 'chart-card', 'text-button',
      'skip-link', 'icon-button'],
    'components.css': ['footer-export', 'closing-metrics',
      'profile-summary-stat', 'receipt-month-heading', 'backup-manager-heading',
      'phase3-metric', 'global-search-help', 'text-button',
      'skip-link', 'icon-button'],
    'field-view.css': ['footer-export', 'closing-metrics',
      'profile-summary-stat', 'receipt-month-heading', 'backup-manager-heading',
      'phase3-metric', 'global-search-help', 'chart-card', 'text-button',
      'skip-link', 'icon-button'],
  };
  for (const [file, classes] of Object.entries(later)) {
    const css = strip(read(file));
    for (const cls of classes) {
      assert.ok(!css.includes(cls), `${file} must not mention ${cls}`);
    }
  }
  // Layout-only later mentions pinned by name.
  assert.ok(strip(read('components.css'))
    .includes('.register-customer-top .report-status { margin-inline-start: auto; overflow-wrap: anywhere; }' /* G13m1: anywhere added, margin intent unchanged */));
  assert.ok(strip(read('profile-ui.css'))
    .includes('.current-bill-stat .customer-billing-badge { white-space: nowrap; }'));
});

test('G44h: light rivals stay normal tier below the dark selectors', () => {
  const styles = strip(read('styles.css'));
  assert.ok(styles.includes('.danger{color:var(--color-overdue)}' /* G42aa */));
  assert.ok(styles.includes('.primary-button{border:1px solid var(--green);background:var(--green);color:white}'));
  assert.ok(styles.includes('.status-received{background:var(--color-paid-bg);color:var(--color-paid)}' /* G42aa */));
  // G42d8 demoted the WhatsApp light rule (tripled class (0,3,0)
  // beats the primary/secondary base + hover rivals); the flagged
  // dark WhatsApp rule in this sheet still governs dark.
  assert.ok(!ruleBody(styles, '.whatsapp-button.whatsapp-button.whatsapp-button').includes('!important'));
});

test('G44h: load-bearing flags stay (sweep rivals and important-tier light rules)', () => {
  assert.ok(dark.includes('.service-choice-not-set { background: var(--dk-surface-2); color: var(--dk-muted) !important; border-color: var(--dk-line); }'));
  assert.ok(dark.includes('[data-theme="dark"] .customer-card-open-hint { color: var(--dk-accent) !important; }'));
  assert.ok(dark.includes('[data-theme="dark"] .btn-neon-glass { color: var(--dk-ink) !important; }')); // G44j probe: primary :is() ID rival, flag load-bearing
  assert.ok(dark.includes('.sow-still-owes { background: var(--ds-nested) !important;'));
  assert.ok(dark.includes('.osb-saved-badge { background: var(--ds-nested) !important;'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .text-danger').includes('!important'));
  assert.ok(dark.includes('.ds-chip--overdue {\n  background: var(--color-danger-bg) !important;'));
  assert.ok(dark.includes('background: var(--roster-kist-active) !important;'));
});
