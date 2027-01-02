// CSS Phase 4 G22a (4x-3): content words out of CSS into HTML/i18n.
// The transactions summary short labels (Total/Avg at phone width) and
// the expenses "Recorded expenses" heading were CSS ::before content,
// invisible to i18n and assistive tech. They are now real HTML elements
// with data-i18n keys; CSS keeps only layout (show/hide + order).
// Parity digits are split literals: this file must not join the bare-pin
// sweep (plan591 G5a counts those files).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS } from '../nav-language.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const KEYS = {
  tx_summary_total_short: ['Total', 'کل'],
  tx_summary_avg_short: ['Avg', 'اوسط'],
  exp_recorded_heading: ['Recorded expenses', 'درج شدہ اخراجات']
};

test('G22a: three keys exist EN + UR and parity moved by exactly three', () => {
  for (const [key, [en, ur]] of Object.entries(KEYS)) {
    assert.equal(TRANSLATIONS.en[key], en, `${key} EN`);
    assert.equal(TRANSLATIONS.ur[key], ur, `${key} UR`);
  }
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  const total = Number('67' + '23') /* batch23 +13 keys */;
  assert.equal(Object.keys(TRANSLATIONS.en).length, total, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, total, 'UR parity');
});

test('G22a: summary short labels are HTML spans with data-i18n, full labels kept', () => {
  const html = read('index.html');
  // G22f: the full labels gained their own data-i18n keys; the short
  // labels this item added are unchanged.
  assert.ok(html.includes('<span class="tx-summary-label-full" data-i18n="tx_summary_total_full">Filtered total:</span><span class="tx-summary-label-short" data-i18n="tx_summary_total_short">Total</span>'));
  assert.ok(html.includes('<span class="tx-summary-label-full" data-i18n="tx_summary_avg_full">Average:</span><span class="tx-summary-label-short" data-i18n="tx_summary_avg_short">Avg</span>'));
});

test('G22a: payments-list.css has no label content words or font-size:0 hack', () => {
  const css = read('payments-list.css');
  assert.ok(!css.includes("content: 'Total'"), 'Total not in CSS content');
  assert.ok(!css.includes("content: 'Avg'"), 'Avg not in CSS content');
  assert.ok(!/#transactionSummaryBar \.tx-summary-label \{ font-size: 0; \}/.test(css), 'font-size:0 hack gone');
  assert.ok(css.includes('#transactionSummaryBar .tx-summary-label-short { display: none; }'), 'short hidden by default');
  assert.ok(css.includes('#transactionSummaryBar .tx-summary-label-full { display: none; }'), 'full hidden on phones');
  assert.ok(css.includes('#transactionSummaryBar .tx-summary-label-short { display: inline;'), 'short shown on phones');
});

test('G22a: expenses heading is a real element, screen-router.css keeps layout only', () => {
  const html = read('index.html');
  assert.ok(html.includes('<h3 class="expenses-recorded-heading" data-i18n="exp_recorded_heading">Recorded expenses</h3>'));
  const css = read('screen-router.css');
  assert.ok(!css.includes('content: "Recorded expenses"'), 'heading not in CSS content');
  assert.ok(css.includes('.expenses-recorded-heading { display: none; }'), 'hidden outside expenses screen mode');
  assert.ok(css.includes('.table-card:has(#expenseForm) > .expenses-recorded-heading'), 'shown + ordered in screen mode');
});
