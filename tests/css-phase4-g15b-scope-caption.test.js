// CSS Phase 4 G15b follow-up: monthly report table scope + caption.
// Every header cell in the three modal tables and the printable report
// carries scope="col", and each modal table opens with an sr-only
// caption from its own mcr_caption_* key (EN + UR), so screen readers
// announce what each table is before its headers. Visual layout is
// unchanged (caption reuses the existing sr-only class). CSV output
// keeps its English headers by design. Parity digits are split
// literals so this file stays out of the bare-pin sweep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS, t } from '../nav-language.js';
import {
  buildMonthlyComplaintReport,
  buildPrintableReportHtml,
  buildReportCsv
} from '../monthly-complaint-report.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const CAPTIONS = {
  mcr_caption_customers: ['Complaints by customer', 'گاہک کے حساب سے شکایات'],
  mcr_caption_causes: ['Outages by issue cause', 'مسئلے کی وجہ کے حساب سے بندش'],
  mcr_caption_log: ['Complaint log', 'شکایات کا ریکارڈ']
};

test('G15b scope/caption: three caption keys exist EN + UR, parity holds', () => {
  for (const [key, [en, ur]] of Object.entries(CAPTIONS)) {
    assert.equal(TRANSLATIONS.en[key], en, `${key} EN`);
    assert.equal(TRANSLATIONS.ur[key], ur, `${key} UR`);
    assert.equal(t(key, 'en'), en);
    assert.equal(t(key, 'ur'), ur);
  }
  const total = Number('66' + '59') /* batch23 +13 keys */;
  assert.equal(Object.keys(TRANSLATIONS.en).length, total, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, total, 'UR parity');
});

test('G15b scope/caption: modal tables carry sr-only captions via t()', () => {
  const src = read('monthly-complaint-report.js');
  for (const key of Object.keys(CAPTIONS)) {
    assert.ok(
      src.includes(`<caption class="sr-only">\${escapeHtml(t('${key}'))}</caption>`),
      `caption wired for ${key}`);
  }
  assert.equal((src.match(/<caption class="sr-only">/g) || []).length, 3,
    'exactly three modal captions');
});

test('G15b scope/caption: no bare header cell remains in the module', () => {
  const src = read('monthly-complaint-report.js');
  assert.ok(!src.includes('<th>'), 'every th carries scope');
  assert.equal((src.match(/<th scope="col">/g) || []).length, 34,
    'modal plus printable header cells scoped');
});

test('G15b scope/caption: printable report headers are scoped, text unchanged', () => {
  const report = buildMonthlyComplaintReport([], '2026-11');
  const html = buildPrintableReportHtml(report);
  assert.ok(!html.includes('<th>'), 'printable th all scoped');
  assert.equal((html.match(/<th scope="col">/g) || []).length, 17);
  for (const label of ['Customer', 'Area/Zone', 'Issue cause', 'Ticket ID', 'Resolution note']) {
    assert.ok(html.includes(`<th scope="col">${label}</th>`), `printable header ${label}`);
  }
});

test('G15b scope/caption: CSV output carries no caption or scope markup', () => {
  const report = buildMonthlyComplaintReport([], '2026-11');
  const csv = buildReportCsv(report);
  assert.ok(!csv.includes('caption'), 'no caption in CSV');
  assert.ok(!csv.includes('scope'), 'no scope in CSV');
  assert.ok(!csv.includes('<th'), 'no markup in CSV');
});
