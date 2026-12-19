// CSS Phase 4 G44e — dark-contrast important-flag tail, slice 1.
// Census at base 321eb059: dark-contrast.css carried 186 important
// declarations (the G44a census; it loads before payments-list,
// profile-ui, payments-inbox, components and field-view, so most
// flags are load-bearing). This slice demotes 47 flags in four
// families whose cascade win never needed the flag:
//  - customer-card meta chips (8 rules), card name (3) and
//    customer-service badges (3): the dark selectors are (0,2,0),
//    every light rule for these classes is (0,1,0) in styles.css,
//    no later sheet mentions the classes, and the elements carry
//    no inline styles. Ancestor important colours (meta-line,
//    card button) only inherit; a direct normal declaration wins.
//  - status icon-tile borders (11): no other sheet sets a border
//    on these tile classes at all; dark selectors (0,2,0)-(0,4,0)
//    outrank the light tile background rules, which do not touch
//    border. (Plan 590 T5 pin updated: text overrides keep flags.)
// What stays flagged is load-bearing: group rules that must beat
// later sheets / important light rules (text-danger, ds-chip vs
// components aria-pressed, tx-method vs payments-list dark twin),
// hover restorations, and the generic heading/label/card sweeps.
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
  '.customer-service-active', '.customer-service-offline', '.customer-service-not-set',
  '.customer-card-name--paid', '.customer-card-name--pending', '.customer-card-name--not-set',
  '.customer-card-meta-chip--active', '.customer-card-meta-chip--offline',
  '.customer-card-meta-chip--not-set', '.customer-card-meta-chip--area',
  '.customer-card-meta-chip--package', '.customer-card-meta-chip--package-not-set',
  '.customer-card-meta-chip--ref', '.customer-card-meta-chip--lifetime',
  '.ds-stat--paid .ds-stat__icon', '.ds-stat--info .ds-stat__icon',
  '.ds-stat--overdue .ds-stat__icon', '.ds-stat--whatsapp .ds-stat__icon',
  '.home-kpi-card.ds-stat--paid .ds-icon-tile', '.home-kpi-card.ds-stat--info .ds-icon-tile',
  '.home-kpi-card.ds-stat--overdue .ds-icon-tile', '.home-kpi-card.ds-stat--whatsapp .ds-icon-tile',
  '.dc-action-icon--paid', '.dc-action-icon--info', '.dc-action-icon--whatsapp',
];

test('G44e: dark-contrast important census drops by the demoted slice', () => {
  assert.equal(DEMOTED.length, 25);
  // G44f demoted the next 45-flag slice on top of this one;
  // G44g demoted 34 more on top of that; G44h demoted 27 more.
  assert.equal(declCount('dark-contrast.css'), 33 /* Dashboard/Expenses batch: +3 load-bearing flags (roznamcha pill, photo-hisaab amber) */);
});

test('G44e: demoted families carry no flag but keep their values', () => {
  for (const sel of DEMOTED) {
    const body = ruleBody(dark, `[data-theme="dark"] ${sel}`);
    assert.ok(!body.includes('!important'), `${sel} demoted`);
    assert.ok(body.trim().length > 0, `${sel} keeps declarations`);
  }
  assert.ok(ruleBody(dark, '[data-theme="dark"] .customer-card-meta-chip--active')
    .includes('background: var(--ds-success-bg);'));
  assert.ok(ruleBody(dark, '[data-theme="dark"] .ds-stat--paid .ds-stat__icon')
    .includes('border: 1px solid var(--ds-success);'));
});

test('G44e: no later sheet mentions the demoted card classes', () => {
  const later = ['payments-list.css', 'profile-ui.css', 'payments-inbox.css',
    'components.css', 'field-view.css'];
  for (const file of later) {
    const css = read(file);
    for (const cls of ['customer-card-meta-chip', 'customer-card-name--', 'customer-service-']) {
      assert.ok(!css.includes(cls), `${file} must not mention ${cls}`);
    }
  }
});

test('G44e: light rules for the demoted classes stay single-class in styles.css', () => {
  const styles = strip(read('styles.css'));
  for (const sel of ['.customer-card-meta-chip--active', '.customer-card-name--paid',
    '.customer-service-active']) {
    assert.ok(ruleBody(styles, sel).trim().length > 0, `${sel} light rule exists`);
    assert.ok(!ruleBody(styles, sel).includes('!important'),
      `${sel} light rule is normal-tier, so (0,2,0) dark wins unflagged`);
  }
});

test('G44e: load-bearing flags stay (later-sheet and important-tier rivals)', () => {
  // text-danger light rule is itself important (dashboard.css).
  assert.ok(ruleBody(dark, '[data-theme="dark"] .text-danger').includes('!important'));
  // ds-chip must beat components.css .ds-chip[aria-pressed] (later, equal).
  assert.ok(dark.includes('.ds-chip--overdue {\n  background: var(--color-danger-bg) !important;'));
  // tx-method must beat the payments-list.css dark twin (later, equal).
  assert.ok(dark.includes(':is(.tx-method-cash, .tx-method-easypaisa) {\n  background: var(--ds-success-bg) !important;'));
  // Generic sweeps and hover restorations keep their flags.
  assert.ok(dark.includes('color: var(--dk-ink) !important;'));
  assert.ok(dark.includes('background: var(--dk-line) !important;'));
});
