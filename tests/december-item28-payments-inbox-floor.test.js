// December item28 — Payments Inbox form controls at the 16px floor.
// Fresh re-derive (no parked item28 PR). The global
// input,select,textarea{font-size:16px} rule in styles.css lost to
// class specificity in payments-inbox.css, so every inbox control
// sat at 12-14px and iPhone Safari auto-zoomed on focus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../payments-inbox.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel) => {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, sel);
  return css.slice(i, css.indexOf('}', i));
};

test('item28: search and form inputs ride the 16px token', () => {
  assert.ok(rule('.easypaisa-search-input').includes('font: 500 var(--text-md) var(--font-sans)'));
  assert.ok(rule('.easypaisa-form .form-input').includes('font: 500 var(--text-md) var(--font-sans)'));
});

test('item28: filter selects ride 16px on desktop and mobile', () => {
  assert.ok(rule('.filter-selects-group select').includes('font: 600 var(--text-md) var(--font-sans)'));
  assert.ok(!css.includes('font-size: var(--text-xs);\n  }\n\n  .table-filter-clear'));
});

test('item28: customer select is 16px and 44px tall', () => {
  const r = rule('.easypaisa-customer-select');
  assert.ok(r.includes('min-height: 44px'));
  assert.ok(r.includes('font: 500 var(--text-md) var(--font-sans)'));
});

test('item28: import textarea rides the 16px token', () => {
  assert.ok(rule('.form-textarea').includes('font: 500 var(--text-md) var(--font-sans)'));
});

test('item28: no inbox control keeps a sub-16 font token', () => {
  for (const sel of ['.easypaisa-search-input', '.filter-selects-group select',
    '.easypaisa-customer-select', '.easypaisa-form .form-input', '.form-textarea']) {
    const r = rule(sel);
    for (const small of ['--text-xs', '--text-tab', '--text-sm']) {
      assert.ok(!r.includes(small), sel + ' ' + small);
    }
  }
});
