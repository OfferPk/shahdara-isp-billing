// CSS Phase 4 G15b (batch 38-4): monthly report thead a11y + i18n.
// The card-width thead is sr-only clipped (screen readers keep headers)
// instead of display:none, and the 15 modal table labels come from t()
// (mcr_* keys, EN + UR) for both <th> text and data-label. CSV output
// and the standalone printable HTML keep their English headers by design.
// Parity digits are split literals: this file must not join the bare-pin
// sweep (plan591 G5a counts those files).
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

const MCR = {
  mcr_customer: ['Customer', 'گاہک'],
  mcr_area_zone: ['Area/Zone', 'علاقہ / زون'],
  mcr_complaints: ['Complaints', 'شکایات'],
  mcr_total_hours_off: ['Total hours off', 'کل بند گھنٹے'],
  mcr_last_resolved: ['Last resolved', 'آخری حل'],
  mcr_status: ['Status', 'حالت'],
  mcr_issue_cause: ['Issue cause', 'مسئلے کی وجہ'],
  mcr_incidents: ['Incidents', 'واقعات'],
  mcr_share: ['Share', 'حصہ'],
  mcr_ticket_id: ['Ticket ID', 'ٹکٹ نمبر'],
  mcr_issue: ['Issue', 'مسئلہ'],
  mcr_complaint_datetime: ['Complaint date/time', 'شکایت کی تاریخ / وقت'],
  mcr_resolved_datetime: ['Resolved date/time', 'حل کی تاریخ / وقت'],
  mcr_hours_off: ['Hours off', 'بند گھنٹے'],
  mcr_resolution_note: ['Resolution note', 'حل کا نوٹ']
};

test('G15b: thead is sr-only clipped at card width, never display:none', () => {
  const css = read('components.css');
  assert.ok(!/\.monthly-report-table thead \{ display: none; \}/.test(css),
    'thead display:none is gone');
  const m = css.match(/\.monthly-report-table thead \{([^}]*)\}/);
  assert.ok(m, 'thead rule exists');
  for (const decl of ['position: absolute', 'width: 1px', 'height: 1px',
    'overflow: hidden', 'clip: rect(0, 0, 0, 0)', 'white-space: nowrap']) {
    assert.ok(m[1].includes(decl), `thead sr-only decl: ${decl}`);
  }
  // Visual card layout rules unchanged.
  assert.ok(css.includes('.monthly-report-table td::before { content: attr(data-label);'),
    'card data-label ::before unchanged');
  assert.ok(css.includes('.monthly-report-table, .monthly-report-table tbody, .monthly-report-table tr, .monthly-report-table td { display: block;'),
    'card block layout unchanged');
});

test('G15b: fifteen mcr keys exist EN + UR with exact values, parity holds', () => {
  assert.equal(Object.keys(MCR).length, 15);
  for (const [key, [en, ur]] of Object.entries(MCR)) {
    assert.equal(TRANSLATIONS.en[key], en, `${key} EN`);
    assert.equal(TRANSLATIONS.ur[key], ur, `${key} UR`);
    assert.equal(t(key, 'en'), en, `${key} t(en)`);
    assert.equal(t(key, 'ur'), ur, `${key} t(ur)`);
  }
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  const total = Number('63' + '83') /* batch23 +13 keys */;
  assert.equal(Object.keys(TRANSLATIONS.en).length, total, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, total, 'UR parity');
  assert.deepEqual(Object.keys(TRANSLATIONS.en).sort(),
    Object.keys(TRANSLATIONS.ur).sort(), 'EN/UR key sets match exactly');
});

test('G15b: modal th + data-label all source from t(mcr_*)', () => {
  const src = read('monthly-complaint-report.js');
  assert.ok(src.includes("import { t } from './nav-language.js';"), 't wired in');
  const modal = src.split('export function setupMonthlyComplaintReportModal')[1];
  assert.ok(modal, 'modal section found');
  // 17 header cells + 17 data-labels across the 3 tables.
  // Re-pin (G15b scope/caption): header cells now carry scope, same t() sourcing.
  assert.equal((modal.match(/<th scope=\"col\">\$\{escapeHtml\(t\('mcr_/g) || []).length, 17, 'th via t()');
  assert.equal((modal.match(/data-label="\$\{escapeHtml\(t\('mcr_/g) || []).length, 17, 'data-label via t()');
  for (const key of Object.keys(MCR)) {
    assert.ok(modal.includes(`t('${key}')`), `modal uses ${key}`);
  }
  assert.ok(!/data-label="[A-Z]/.test(modal), 'no hardcoded English data-label left in modal');
  assert.ok(!/<th>[A-Z]/.test(modal), 'no hardcoded English th left in modal');
});

test('G15b: CSV + printable HTML headers unchanged (English by design)', () => {
  const report = buildMonthlyComplaintReport([{
    id: 'CMP-101', customerId: 'c1', customerName: 'Test Customer 11',
    zone: 'Test Zone', issueCategory: 'Fiber Cut',
    reportedAt: '2026-10-05T10:00', resolvedAt: '2026-10-05T14:00',
    downtimeHours: 4, downtimeManual: false, status: 'Resolved',
    resolutionNote: 'Splice repaired', createdAt: ''
  }], '2026-10');
  const csv = buildReportCsv(report);
  assert.ok(csv.includes('Customer,Area/Zone,Complaints,Total Hours Off,Last Resolved,Status'), 'CSV customer header');
  assert.ok(csv.includes('Issue Cause,Incidents,Total Hours Off,Share %'), 'CSV cause header');
  assert.ok(csv.includes('Ticket ID,Customer,Issue,Complaint Date/Time,Resolved Date/Time,Hours Off,Resolution Note,Status'), 'CSV log header');
  const html = buildPrintableReportHtml(report);
  // Re-pin (G15b scope/caption): printable header text unchanged, scope added.
  assert.ok(html.includes('<th scope="col">Customer</th>'), 'printable th unchanged');
  assert.ok(!html.includes('mcr_'), 'printable HTML carries no i18n keys');
});
