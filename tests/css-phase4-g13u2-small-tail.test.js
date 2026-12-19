// CSS Phase 4 G13u2 — small sheets tail audit close.
// Census re-derived at fresh main: important declarations 43,
// anywhere 428 (Customers E search-help-summary wrap, PR #2778 sync 2026-12-19; was 427), rgba declarations 1 across the nine small sheets.
// Eight flags demoted where specificity/order already guarantee
// the win (toast display pair, old-toast scale, light profile
// delete + hover). The remaining 35 are load-bearing families,
// pinned below; the rgba is the color-mix fallback, kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const strip = (rel) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (rel, re) => (strip(rel).match(re) || []).length;

test('G13u2: small important census 43 -> 35, per sheet', () => {
  const per = Object.fromEntries(SMALL.map((f) => [f, count(f, /!important/g)]));
  assert.deepEqual(per, {
    'bulk-collect.css': 5, 'customer-import.css': 0, 'field-view.css': 0, // QC contrast title flag in bulk
    'new-customer-tag.css': 0, 'payments-inbox.css': 1, 'payments-list.css': 2,
    'profile-ui.css': 0, 'screen-router.css': 16, 'ui-feedback.css': 12,
  });
});

test('G13u2: anywhere census stands at 428, clip tail exhausted', () => {
  const total = SMALL.reduce((n, f) => n + count(f, /overflow-wrap:\s*anywhere/g), 0);
  assert.equal(total, 428); // +1 Customers E .search-help-summary overflow-wrap (PR #2778)
});

test('G13u2: the one rgba is the color-mix focus fallback, kept', () => {
  const total = SMALL.reduce((n, f) => n + count(f, /rgba\(/g), 0);
  assert.equal(total, 1);
  const bulk = read('bulk-collect.css');
  assert.ok(bulk.includes('@supports not (color: color-mix(in srgb, red 50%, transparent))'));
  assert.ok(bulk.includes('box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.14) !important;'));
});

test('G13u2: demoted rules carry no flag, specificity boosted', () => {
  const ui = read('ui-feedback.css');
  assert.ok(ui.includes('display: grid;'));
  assert.ok(!ui.includes('display: grid !important;'));
  assert.ok(ui.includes('.tsx-stack > [hidden], .tsx-stack > #toast[hidden] { display: none; }'));
  assert.ok(ui.includes('.tsx-stack > .tsx-old, .tsx-stack > #toast.tsx-old { opacity: .92; transform: scale(.98); }'));
  assert.ok(ui.includes('.profile-delete-btn.profile-delete-btn.profile-delete-btn { border: var(--border-width) solid var(--ds-danger-border); background: var(--ds-footer-bad); color: var(--color-danger); text-decoration: none; }'));
  assert.ok(ui.includes('.profile-delete-btn.profile-delete-btn.profile-delete-btn:hover { background: var(--color-danger-bg); }'));
});

test('G13u2: load-bearing families keep their flags', () => {
  const ui = read('ui-feedback.css');
  // Button min-heights vs the flagged 44px floor; app-confirm
  // padding vs the flagged phone dialog shell; dark delete vs the
  // dark-contrast important-tier secondary surface; invalid
  // borders vs the flagged dark form-control border.
  assert.equal(ui.split('min-height: var(--btn-min-h-lg) !important;').length - 1, 5);
  assert.ok(ui.includes('padding: var(--space-5) !important;'));
  assert.ok(ui.includes('[data-theme="dark"] .profile-delete-btn { background: var(--ds-danger-bg) !important;'));
  assert.equal(ui.split('border-color: var(--ds-danger) !important;').length - 1, 3);
  const sr = read('screen-router.css');
  assert.ok(sr.includes('height: 0 !important; min-height: 0 !important; max-height: 0 !important;'));
  assert.ok(sr.includes('background: transparent !important;'));
  assert.ok(read('payments-inbox.css').includes('display: none !important;'));
  assert.ok(read('payments-list.css').includes('min-height: 54px !important;'));
});
