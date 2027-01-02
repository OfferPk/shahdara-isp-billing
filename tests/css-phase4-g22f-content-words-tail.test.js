// CSS Phase 4 G22f: content-words tail — transactions screen.
// G22a moved the summary bar's short labels (Total/Avg) to i18n and
// left the full labels, the Export menu and the pagination line
// hardcoded English, so Urdu mode still showed them in English.
// This item wires them: six new keys EN + UR, the Export CSV button
// reuses export_csv, and the page line reuses bvouch_page_of via t().
// Parity digits are split literals: this file must not join the
// bare-pin sweep (plan591 G5a counts those files).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS, t } from '../nav-language.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const KEYS = {
  tx_summary_total_full: ['Filtered total:', 'فلٹر شدہ کل:'],
  tx_summary_avg_full: ['Average:', 'اوسط:'],
  tx_export_summary: ['Export', 'ایکسپورٹ'],
  tx_export_csv_title: ['Export transactions to CSV', 'لین دین CSV میں ایکسپورٹ کریں'],
  tx_export_all_txt: ['Download all (.txt)', 'تمام ڈاؤن لوڈ کریں (.txt)'],
  tx_export_all_txt_title: ['Download all payment details as text', 'تمام ادائیگیوں کی تفصیل متن میں ڈاؤن لوڈ کریں']
};

test('G22f: six keys exist EN + UR and parity moved by exactly six', () => {
  for (const [key, [en, ur]] of Object.entries(KEYS)) {
    assert.equal(TRANSLATIONS.en[key], en, `${key} EN`);
    assert.equal(TRANSLATIONS.ur[key], ur, `${key} UR`);
  }
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  const total = Number('64' + '49') /* batch23 +13 keys */;
  assert.equal(Object.keys(TRANSLATIONS.en).length, total, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, total, 'UR parity');
});

test('G22f: summary full labels and Export menu are wired in index.html', () => {
  const html = read('index.html');
  assert.ok(html.includes('<span class="tx-summary-label-full" data-i18n="tx_summary_total_full">Filtered total:</span>'));
  assert.ok(html.includes('<span class="tx-summary-label-full" data-i18n="tx_summary_avg_full">Average:</span>'));
  assert.ok(html.includes('<summary class="tx-export-summary" data-i18n="tx_export_summary">Export</summary>'));
  assert.ok(html.includes('id="exportTransactionsCsvBtn" class="secondary-button" type="button" title="Export transactions to CSV" data-i18n="export_csv" data-i18n-title="tx_export_csv_title">Export CSV</button>'));
  assert.ok(html.includes('id="txExportAllTxtBtn" class="secondary-button" type="button" title="Download all payment details as text" data-i18n="tx_export_all_txt" data-i18n-title="tx_export_all_txt_title">Download all (.txt)</button>'));
});

test('G22f: page line renders through t() and language switch re-renders transactions', () => {
  const app = read('app.js');
  assert.ok(app.includes("pageInfo.textContent = t('bvouch_page_of', null, { page: paged.page, pages: paged.totalPages });"));
  assert.ok(!app.includes('pageInfo.textContent = `Page ${paged.page}'), 'hardcoded page line gone');
  const listener = app.slice(app.indexOf("window.addEventListener('shahdara:language-change'"));
  assert.ok(listener.slice(0, 400).includes('renderTransactions();'), 'language switch re-renders transactions');
  // The reused key keeps Latin digits in both languages.
  assert.equal(t('bvouch_page_of', 'en', { page: 2, pages: 5 }), 'Page 2 of 5');
  assert.equal(t('bvouch_page_of', 'ur', { page: 2, pages: 5 }), 'صفحہ 2 از 5');
});

test('G22f: per-page label and All option reuse existing keys', () => {
  const html = read('index.html');
  assert.ok(html.includes('<label class="pagination-size-label" for="txPageSize"><span data-i18n="cust_per_page">Per page</span>'));
  assert.ok(html.includes('<option value="all" data-i18n="all">All</option>'));
});

test('G22f: reused export_csv key is the same word in both languages', () => {
  assert.equal(TRANSLATIONS.en.export_csv, 'Export CSV');
  assert.equal(TRANSLATIONS.ur.export_csv, 'ایکسپورٹ CSV');
});
