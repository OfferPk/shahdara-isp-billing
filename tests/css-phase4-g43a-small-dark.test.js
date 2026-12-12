// CSS Phase 4 G43a — small-files dark-rules tail. Dark twins whose
// declarations only repeated base values on tokens that already carry
// dark values (surface/line/ink and the ds danger/info pairs) are
// deleted; the base rule renders identically in both themes. Missing
// dark coverage is fixed the other way: mint surfaces carried dark
// but their green-dark text did not read on them, the search-help
// popover stayed white in dark, inbox muted hex text sat on dark
// surfaces, and the inbox dark input twin rendered white inputs
// (theme-inverted slate tokens). No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('G43a: redundant dark twins are gone (base tokens carry dark)', () => {
  const gone = {
    'bulk-collect.css': ['[data-theme="dark"] .bc-footer', '[data-theme="dark"] .cs-row',
      '[data-theme="dark"] .bc-row,'],
    'customer-import.css': ['[data-theme="dark"] .ci-footer',
      '[data-theme="dark"] .ci-row.is-warn .ci-detail',
      '[data-theme="dark"] .ci-row, [data-theme="dark"] .ci-text'],
    'screen-router.css': ['[data-theme="dark"] .sr-screen-title',
      '[data-theme="dark"] .home-today-title', '[data-theme="dark"] .today-cell-val',
      '[data-theme="dark"] .overdue-header-title', '[data-theme="dark"] .overdue-item-name'],
    'ui-feedback.css': ['[data-theme="dark"] .app-confirm-title'],
    'payments-inbox.css': ['[data-theme="dark"] .easypaisa-kpi-card {',
      '[data-theme="dark"] .easypaisa-filter-toolbar',
      '[data-theme="dark"] .easypaisa-table td',
      '[data-theme="dark"] .easypaisa-wallet-review',
      '[data-theme="dark"] .wallet-review-row'],
  };
  for (const [file, needles] of Object.entries(gone)) {
    const css = strip(read(file));
    for (const n of needles) assert.ok(!css.includes(n), `${file} still carries ${n}`);
  }
});

test('G43a: base rules the twins repeated still carry the theme tokens', () => {
  assert.ok(strip(read('bulk-collect.css')).includes('.bc-footer'));
  assert.ok(read('bulk-collect.css').includes('background: var(--surface)'));
  assert.ok(strip(read('customer-import.css')).includes('.ci-status[data-kind="error"] { background: var(--ds-danger-bg); color: var(--ds-danger); }'));
  assert.ok(strip(read('payments-list.css')).includes('.tx-method-bank'));
  const tokens = read('tokens.css');
  const dark = tokens.slice(tokens.indexOf('[data-theme="dark"]'));
  for (const t of ['--surface:', '--line:', '--ink:', '--ds-danger:', '--ds-danger-bg:',
    '--color-info-bg:', '--color-info-strong:', '--color-brand-soft:']) {
    assert.ok(dark.includes(t), `${t} must keep a dark value`);
  }
});

test('G43a: mint-surface text reads in dark (dk-accent twins added)', () => {
  assert.ok(read('bulk-collect.css').includes('[data-theme="dark"] .bc-open-btn, [data-theme="dark"] .qc-all-collected h4 { color: var(--dk-accent); }'));
  assert.ok(read('customer-import.css').includes('[data-theme="dark"] .bog-chip-free, [data-theme="dark"] .bog-status:not([data-kind="error"]) { color: var(--dk-accent); }'));
  assert.ok(read('screen-router.css').includes('[data-theme="dark"] .pkr-note-chip { color: var(--dk-accent); }'));
  const nct = read('new-customer-tag.css');
  for (const sel of ['.nct-open-btn', '.nct-view-btn.is-active', '.nct-count', '.nct-badge',
    '.nct-status:not([data-kind="error"])']) {
    assert.ok(nct.includes(`[data-theme="dark"] ${sel}`), `nct dark twin for ${sel}`);
  }
});

test('G43a: search-help popover and inbox inputs are dark in dark', () => {
  const ui = strip(read('ui-feedback.css'));
  const help = ui.slice(ui.indexOf('.search-help .search-help-body'));
  assert.ok(help.slice(0, 400).includes('background: var(--surface)'));
  assert.ok(!help.slice(0, 400).includes('background: var(--white)'));
  const inbox = strip(read('payments-inbox.css'));
  assert.ok(!inbox.includes('background: var(--color-slate-900)'),
    'white-input dark twin must stay deleted');
  assert.ok(!inbox.includes('color: var(--color-slate-400)'),
    'slate-400 dark text (poor on dark) must stay replaced');
});

test('G43a: inbox muted text and neutral badges use dk tokens in dark', () => {
  const inbox = read('payments-inbox.css');
  for (const sel of ['.col-date .date-secondary', '.fee-val', '.form-hint',
    '.wallet-review-heading p', '.wallet-review-main span']) {
    assert.ok(inbox.includes(`[data-theme="dark"] ${sel}`), `dark muted twin for ${sel}`);
  }
  assert.ok(inbox.includes('[data-theme="dark"] .badge-pending {\n  background: var(--dk-surface-2);\n  color: var(--dk-muted);\n}'));
  assert.ok(inbox.includes('[data-theme="dark"] .col-txnid .txnid-badge {\n  background: var(--dk-surface-2);\n  color: var(--dk-muted);\n}'));
});
