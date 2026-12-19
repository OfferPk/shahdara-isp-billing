// CSS Phase 4 G13w3 — small sheets clip close-out audit.
// The clip lane closed at anywhere 427 in G13h0 (clip tail 46);
// this audit re-derives the census on fresh main and classifies
// every remaining single-class rule with no overflow-wrap, so
// the lane stays closed on evidence, not on memory. No CSS
// change: the 43 remaining rules are inputs/selects/buttons,
// colour-only chips, bars/spinners/images, hidden rules, a
// separator, grid-placement cells, and media-only container
// overrides whose base rule lives outside the small lane
// (styles.css/nav.css). The one table rule left already wraps
// at card and cell level. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (f, needle) => strip(read(f)).split(needle).length - 1;

// Single-class selectors with no overflow-wrap, nowrap or
// ellipsis in any rule for that selector in the same sheet.
const unwrapped = (f) => {
  const css = strip(read(f));
  const rules = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].replace(/\s+/g, ' ').trim();
    if (sel.startsWith('@')) continue;
    rules.push([sel, m[2]]);
  }
  const settled = new Set();
  for (const [sel, body] of rules)
    if (/overflow-wrap|nowrap|ellipsis/.test(body))
      for (const s of sel.split(',')) settled.add(s.trim());
  const out = new Set();
  for (const [sel] of rules)
    for (const s of sel.split(',')) {
      const t = s.trim();
      if (/^\.[a-zA-Z0-9_-]+$/.test(t) && !settled.has(t)) out.add(t);
    }
  return [...out].sort();
};

test('G13w3: wrap census across the small lane is unchanged', () => {
  const sum = (needle) => SMALL.reduce((n, f) => n + count(f, needle), 0);
  assert.equal(sum('overflow-wrap: anywhere'), 427);
  assert.equal(sum('overflow-wrap: break-word'), 130);
  assert.equal(sum('text-overflow: ellipsis'), 14); // customers stack summary label
  assert.equal(sum('white-space: nowrap'), 39); // customers stack summary label
  assert.equal(sum('!important'), 36); // QC contrast title flag
  for (const f of SMALL)
    assert.ok(!strip(read(f)).includes('word-break: break-all'), f);
});

test('G13w3: G48a row-meta fence stays break-word only', () => {
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word;'));
  assert.ok(!nct.includes('.nct-row-meta { font-size: var(--text-rem-0-78); color: var(--muted); overflow-wrap: break-word; overflow-wrap: anywhere;'));
});

test('G13w3: easypaisa table already wraps at card and cell level', () => {
  const pi = strip(read('payments-inbox.css'));
  const card = pi.slice(pi.indexOf('.easypaisa-table-card {'));
  assert.ok(card.slice(0, card.indexOf('}')).includes('overflow-wrap: anywhere;'));
  const td = pi.slice(pi.indexOf('.easypaisa-table td {'));
  assert.ok(td.slice(0, td.indexOf('}')).includes('overflow-wrap: anywhere;'));
  const th = pi.slice(pi.indexOf('.easypaisa-table th {'));
  assert.ok(th.slice(0, th.indexOf('}')).includes('white-space: nowrap;'));
});

test('G13w3: remaining unwrapped single-class rules, by sheet', () => {
  assert.deepEqual(unwrapped('bulk-collect.css'),
    ['.bc-dup-confirm', '.qc-method-badge--cash',
     '.qc-method-badge--other', '.qc-one-screen-save', '.qc-step-badge']);
  assert.deepEqual(unwrapped('customer-import.css'),
    ['.bog-file', '.bog-mohalla-select', '.ci-f-name', '.ci-f-pkg', '.ci-file']);
  assert.deepEqual(unwrapped('field-view.css'), []);
  assert.deepEqual(unwrapped('new-customer-tag.css'), ['.nct-select']);
  assert.deepEqual(unwrapped('payments-inbox.css'),
    ['.easypaisa-customer-select', '.easypaisa-search-input',
     '.easypaisa-table', '.form-textarea', '.modal-separator',
     '.table-filter-clear']);
  assert.deepEqual(unwrapped('payments-list.css'),
    ['.tx-method-bank', '.tx-method-bank-transfer', '.tx-method-cash',
     '.tx-method-easypaisa', '.tx-method-jazzcash']);
  assert.deepEqual(unwrapped('profile-ui.css'),
    ['.current-bill-grid', '.customer-profile-card', '.help-icon',
     '.help-tip', '.payment-proof-full', '.payment-proof-thumb',
     '.profile-action-group', '.profile-completion-bar',
     '.profile-completion-fill', '.profile-status-stack']);
  assert.deepEqual(unwrapped('screen-router.css'),
    ['.expenses-recorded-heading', '.fcs-count-badge', '.first-run-actions',
     '.first-run-banner', '.mobile-bottom-nav', '.modal-controls-bar',
     '.osb-saved-badge', '.qc-receipt-grid', '.qc-receipt-item',
     '.qc-wa-icon', '.recovery-customer-card', '.sin-standing-line',
     '.sr-filter-jump', '.sr-loading-bar', '.table-filter-clear',
     '.table-filter-input', '.table-filter-select']); // slot-css-1657 controls/cards, no prose lines
  assert.deepEqual(unwrapped('ui-feedback.css'),
    ['.btn-spinner', '.topbar', '.tsx', '.tsx-close', '.tsx-progress']);
});

test('G13w3: no prose candidate hides in the remaining rules', () => {
  // Every remaining rule is a control, chip colour, bar/image,
  // hidden rule, separator, grid cell, or a media-only container
  // override; none is a text line a long word could clip.
  const all = SMALL.flatMap(unwrapped);
  assert.equal(all.length, 54); // slot-css-1657 +10 control/card rules
  for (const prose of ['-title', '-label', '-note', '-text',
    '-meta', '-summary', '-desc', '-message', '-content', '-body'])
    assert.ok(!all.some((s) => s.endsWith(prose)), prose);
});
