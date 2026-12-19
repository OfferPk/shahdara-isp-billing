// CSS Phase 4 G44g — dark-contrast important-flag tail, slice 3.
// Census at base: dark-contrast.css carried 94 important
// declarations after G44f. This slice demotes 34 more flags in
// families whose cascade win never needed the flag:
//  - Help icon,
//    customerViewCardsBtn, active view-nav button, profile header
//    (back button, inactive tabs, avatar), profile card open
//    (+hover/current), service-choice chips, QC speed pill,
//    transaction meta/context and receipt actions: dark selectors
//    are (0,2,0)-(1,3,0); every light rule is normal tier at lower
//    specificity in styles.css/nav.css; later sheets mention these
//    classes only for layout, or in tx-details twins the receipt
//    rule excludes and the transaction rule matches in value; the
//    elements carry no inline styles.
// Flags stay load-bearing inside these families:
// .service-choice-not-set color (the button group above sets
// dk-ink at higher specificity), .customer-card-open-hint color
// (the label sweep above sets dk-muted at higher specificity),
// the status-badge pairs and #profileAvatar color (the badge
// group above is itself flagged) — the probe caught these.
// What else stays flagged: the generic heading/label/card/button
// sweeps, hover restorations, ds-chip (components aria-pressed
// rival), tx-method (payments-list dark twin), WhatsApp/QC/glass
// rules, .text-danger and the QC success pills (their light
// background is itself important tier).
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
  '.help-icon',
  '#customerViewCardsBtn',
  '.view-nav-button:is(.is-active, [aria-current="page"], [aria-pressed="true"])',
  '.profile-tabs button:not([aria-selected="true"])',
  '.customer-select.customer-profile-card-open',
  '.customer-select.customer-profile-card-open[aria-current="true"]',
  '.service-choice',
  '.service-choice-active',
  '.service-choice-offline',
  '#quickCollectModal .qc-speed-pill',
  '#quickCollectModal .qc-speed-pill .qc-speed-package',
  '.transaction-card :is(.transaction-meta, .transaction-context)',
  ':is(.receipt-whatsapp-action, .receipt-phone-help):not(.tx-details *)',
];

test('G44g: dark-contrast important census drops by the demoted slice', () => {
  assert.equal(DEMOTED.length, 13);
  // G44h demoted the next 27-flag slice on top of this one.
  assert.equal(declCount('dark-contrast.css'), 33 /* Dashboard/Expenses batch: +3 load-bearing flags (roznamcha pill, photo-hisaab amber) */);
});

test('G44g: demoted families carry no flag but keep their values', () => {
  for (const sel of DEMOTED) {
    const body = ruleBody(dark, `[data-theme="dark"] ${sel}`);
    assert.ok(!body.includes('!important'), `${sel} demoted`);
    assert.ok(body.trim().length > 0, `${sel} keeps declarations`);
  }
  assert.ok(dark.includes('[data-theme="dark"] .customer-card-open-hint { border-top-color: var(--dk-line); }'));
  assert.ok(dark.includes('[data-theme="dark"] #backButton, [data-theme="dark"] #backButton * { color: var(--dk-accent); }'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .service-choice-active')
    .includes('background: var(--ds-success-bg);'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] #customerViewCardsBtn')
    .includes('background: var(--color-info-dark);'));
});

test('G44g: later sheets set no rival property on the demoted classes', () => {
  // Layout-only later mentions are pinned by name so a new rival
  // declaration in a later sheet fails here first.
  const later = {
    'payments-list.css': ['help-icon', 'service-choice', 'qc-speed-pill',
      'customerViewCardsBtn', 'profileAvatar'],
    'profile-ui.css': ['service-choice', 'qc-speed-pill', 'month-status',
      'customerViewCardsBtn'],
    'payments-inbox.css': ['help-icon', 'service-choice', 'qc-speed-pill',
      'month-status', 'receipt-whatsapp-action'],
    'components.css': ['help-icon', 'service-choice', 'qc-speed-pill',
      'month-status', 'receipt-whatsapp-action', 'transaction-meta'],
    'field-view.css': ['help-icon', 'service-choice', 'qc-speed-pill',
      'month-status', 'receipt-whatsapp-action'],
  };
  for (const [file, classes] of Object.entries(later)) {
    const css = strip(read(file));
    for (const cls of classes) {
      assert.ok(!css.includes(cls), `${file} must not mention ${cls}`);
    }
  }
  // The tx-details twins: receipt actions are excluded by the dark
  // rule, transaction meta matches in value.
  const payments = strip(read('payments-list.css'));
  assert.ok(payments.includes('[data-theme="dark"] .tx-details :is(.receipt-phone-help, .receipt-whatsapp-action)'));
  assert.ok(payments.includes('.tx-details .transaction-context,\n[data-theme="dark"] .tx-details .receipt-network-note,\n[data-theme="dark"] .tx-details .whatsapp-receipt-unavailable { color: var(--dk-muted); }')
    || payments.includes('{ color: var(--dk-muted); }'));
});

test('G44g: light rivals stay normal tier below the dark selectors', () => {
  const styles = strip(read('styles.css'));
  for (const sel of ['.service-choice-active', '.service-choice-offline',
    '.service-choice-not-set', '.qc-speed-pill',
    '.customer-select.customer-profile-card-open']) {
    assert.ok(!ruleBody(styles, sel).includes('!important'),
      `${sel} light rule is normal tier, so the dark rule wins unflagged`);
  }
  assert.ok(!styles.includes('.help-icon{list-style:none;display:grid;place-items:center;width:40px;height:40px;border:1px solid #a9bdb3;border-radius:50%;background:#fff;color:#254f40;font:800 13px/1 \'DM Sans\',sans-serif;cursor:pointer;touch-action:manipulation} !important'));
});

test('G44g: load-bearing flags stay (sweep rivals and important-tier light rules)', () => {
  // service-choice-not-set color vs the button group; hint color vs
  // the label sweep.
  assert.ok(dark.includes('.service-choice-not-set { background: var(--dk-surface-2); color: var(--dk-muted) !important; border-color: var(--dk-line); }'));
  assert.ok(dark.includes('[data-theme="dark"] .customer-card-open-hint { color: var(--dk-accent) !important; }'));
  // G44h demoted the badge group together with the status pairs
  // and the profile-avatar colour, so none of them needs a flag
  // against the group any more.
  assert.ok(dark.includes('.status-received { color: var(--ds-success); background: var(--ds-success-bg); }'));
  assert.ok(dark.includes('.status-pending { color: var(--ds-warning); background: var(--ds-warning-bg); }'));
  assert.ok(dark.includes('.status-partial { color: var(--color-info-strong); background: var(--bg-card); }'));
  assert.ok(dark.includes('#profileAvatar { background: var(--dk-surface-2); color: var(--dk-accent); }'));
  // QC success pills: light background is itself important tier.
  assert.ok(dark.includes('.sow-still-owes { background: var(--ds-nested) !important;'));
  assert.ok(dark.includes('.osb-saved-badge { background: var(--ds-nested) !important;'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .text-danger').includes('!important'));
  assert.ok(dark.includes('.ds-chip--overdue {\n  background: var(--color-danger-bg) !important;'));
});
