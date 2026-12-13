// CSS Phase 4 G47c — small breakpoint + container tail, second
// slice. Census at base: every small-lane width already sits on
// the de-facto breakpoint set and every scroll container already
// contains overscroll (G47a), so this slice takes what remained:
// the last bare viewport-height units ride the dynamic unit like
// the dialog caps, and the long-list rows that still rendered
// offscreen (transactions, empty months, home overdue, wallet
// review) skip offscreen rendering like the bulk/tag rows.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];

test('G47c: no bare viewport-height unit remains in the small lane', () => {
  for (const f of SMALL) {
    const css = strip(read(f));
    assert.ok(!/(?<!d)vh\b/.test(css), `${f}: bare vh remains`);
  }
  const ci = strip(read('customer-import.css'));
  assert.equal(ci.split('max-height: min(52dvh, 520px)').length - 1, 2);
  assert.ok(strip(read('profile-ui.css')).includes('max-height: 70dvh;'));
});

test('G47c: transaction rows skip offscreen rendering', () => {
  const css = strip(read('payments-list.css'));
  assert.ok(css.includes(
    '.tx-compact > button.tx-row:not([hidden]) { content-visibility: auto; ' +
    'contain-intrinsic-size: auto 54px; min-height: 54px !important;'));
});

test('G47c: empty-month rows skip offscreen rendering', () => {
  const css = strip(read('profile-ui.css'));
  assert.ok(css.includes(
    '.empty-month-row { content-visibility: auto; contain-intrinsic-size: auto 44px;'));
});

test('G47c: home overdue and wallet review rows skip offscreen rendering', () => {
  assert.ok(strip(read('screen-router.css')).includes(
    '.home-overdue-item {\n  content-visibility: auto;\n  contain-intrinsic-size: auto 40px;'));
  assert.ok(strip(read('payments-inbox.css')).includes(
    '.wallet-review-row {\n  content-visibility: auto;\n  contain-intrinsic-size: auto 56px;'));
});

test('G47c: every small-lane scroll container contains overscroll', () => {
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const body = m[2];
      if (/overflow(-x|-y)?\s*:\s*(auto|scroll)/.test(body)) {
        assert.ok(body.includes('overscroll-behavior'),
          `${f}: scroll container without overscroll: ${m[1].trim().slice(-60)}`);
      }
    }
  }
});
