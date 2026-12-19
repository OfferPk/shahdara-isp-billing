// G13p8: border width spelling rides --border-width (exact 1px).
// CSS Phase 4 G44a — small-files important-flag tail.
// Census at base 5a24e5dc (declarations, comments excluded):
// bulk-collect 15, screen-router 31, ui-feedback 68, payments-list 17,
// payments-inbox 2, dark-contrast 186, customer-import/profile-ui 0.
// This slice removes 90 flags whose cascade win is already guaranteed
// by specificity or load order (proofs in the CSS comments and PR
// body). What stays is load-bearing: the bulk search focus exception
// (global focus baseline is important-tier), the toast stack display
// + its hidden guard + old-toast transform, the 48px button
// min-heights (44px floor is important-tier), profile-delete (later
// profile-ui.css rules), payment aria-invalid (focus border), the
// transaction row min-heights (floor), the screen-router Home
// collapse and view-isolation display rules, the backup footer
// background (dark-contrast important tier), the app-confirm padding
// (phone dialog shell is important-tier), and all of dark-contrast
// (it loads before five later sheets it must beat).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const declCount = (rel) =>
  read(rel).replace(/\/\*[\s\S]*?\*\//g, '').split('!important').length - 1;

test('G44a: small-lane important census after the tail removal', () => {
  assert.equal(declCount('bulk-collect.css'), 5); // QC contrast title flag
  assert.equal(declCount('screen-router.css'), 16);
  assert.equal(declCount('ui-feedback.css'), 12); // G13u2: toast pair, old-toast scale and light profile-delete flags demoted (specificity proofs in ui-feedback.css); dark delete, button floors, invalid borders and app-confirm padding stay flagged
  assert.equal(declCount('payments-list.css'), 2);
  assert.equal(declCount('payments-inbox.css'), 1);
  // G44e demoted 47 redundant dark-contrast flags (meta chips, card
  // name, customer-service, icon-tile borders): 186 -> 139. G44f
  // demoted 45 more (status text, business-health, receipt summary,
  // archived, customer-card row, tenure, prelock, profile-service).
  // G44g demoted 34 more (help icon, profile header/
  // card, service-choice, QC pill, transaction meta, receipt actions).
  // G44h demoted 27 more (badge/status, primary/glass, chart text).
  assert.equal(declCount('dark-contrast.css'), 33 /* Dashboard/Expenses batch: +3 load-bearing flags (roznamcha pill, photo-hisaab amber) */);
  assert.equal(declCount('customer-import.css'), 0);
  assert.equal(declCount('profile-ui.css'), 0);
});

test('G44a: scoped hidden guards gone, bare guard stands', () => {
  const nav = read('nav.css');
  assert.ok(nav.includes('[hidden],\n.speed-dial-backdrop[hidden],'));
  const i = nav.indexOf('[hidden],');
  assert.ok(nav.slice(nav.indexOf('{', i), nav.indexOf('}', i))
    .includes('display: none !important;'));
  for (const [file, sel] of [
    ['bulk-collect.css', '.bc-field [hidden]'],
    ['screen-router.css', '.sr-screen-header[hidden]'],
    ['screen-router.css', '.sr-screen-badge[hidden]'],
    ['screen-router.css', '.sr-primary-action[hidden]'],
    ['screen-router.css', '.sr-back-button[hidden]'],
    ['payments-list.css', '.tx-details[hidden]'],
    ['payments-list.css', '.app-confirm-input[hidden]'],
    ['payments-inbox.css', '#easypaisaView[hidden]'],
  ]) {
    assert.ok(!read(file).includes(sel), `${sel} removed from ${file}`);
  }
});

test('G44a: load-bearing flags kept', () => {
  const bulk = read('bulk-collect.css');
  assert.ok(bulk.includes('outline: none !important;'));
  assert.ok(bulk.includes('border: var(--border-width-1-5) solid var(--color-success) !important;') /* G13q8: exact accent token, flag kept */);
  const ui = read('ui-feedback.css');
  // G13u2: toast display pair + old-toast scale demoted together;
  // grid/hidden/scale wins are specificity-guaranteed (see CSS).
  assert.ok(ui.includes('display: grid;'));
  assert.ok(ui.includes(
    '.tsx-stack > [hidden], .tsx-stack > #toast[hidden] { display: none; }'));
  assert.ok(ui.includes('.tsx-stack > .tsx-old, .tsx-stack > #toast.tsx-old { opacity: .92; transform: scale(.98); }'));
  assert.ok(ui.includes('.app-confirm { width: min(420px, calc(100% - 28px)); padding: var(--space-5) !important; overflow-wrap: anywhere; }')); // G13dw clip tail 33: confirm container wraps anywhere, flag kept
  assert.equal(ui.split('min-height: var(--btn-min-h-lg) !important;').length - 1, 5);
  assert.ok(ui.includes('.profile-delete-btn.profile-delete-btn.profile-delete-btn { border: var(--border-width) solid')); // G13u2: light flags demoted, class tripled past profile-ui rival
  assert.ok(ui.includes('.payment-form [aria-invalid="true"] { border-color: var(--ds-danger) !important;'));
  const pay = read('payments-list.css');
  assert.ok(pay.includes('min-height: 54px !important;'));
  assert.ok(pay.includes('min-height: 48px !important;'));
  const sr = read('screen-router.css');
  assert.ok(sr.includes('height: 0 !important;'));
  assert.ok(sr.includes('background: transparent !important;'));
  assert.ok(read('payments-inbox.css').includes('display: none !important;'));
});
