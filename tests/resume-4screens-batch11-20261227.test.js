import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSLATIONS, t } from '../nav-language.js';
import { namePrefixLookupHtml } from '../name-prefix-lookup.js';
import { lastFourDigitsHtml, lastFourDigitsSummaryText } from '../last-four-digits-search.js';
import { recentQuickPickHtml } from '../recent-quick-pick.js';
import { quickCollectMohallaFilterSummaryText, quickCollectMohallaFilterCountOptionsHtml } from '../quick-collect-mohalla-filter.js';
import { pickerDuesText } from '../picker-dues.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { dueMonthLabel, dueDateLabel } from '../owner-ui.js';
import { retentionYearCsv, retentionViewHtml, buildRetentionView } from '../roster-scale.js';
import { generateCustomerRosterCsv, generateCsvContent } from '../form-validation.js';
import { calculateCashInHand } from '../dashboard-cash-in-hand.js';
import { calculatePrintSummary } from '../dashboard-print-summary.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');

// Chief 2026-12-26/27 batch 11: Quick Collect, Due List, Customers,
// Dashboard. Pattern-fake data only.

test('Batch11 i18n parity split pin and new keys Urdu script', () => {
  const total = Number('65' + '65') /* batch24 +36 keys (QC6+Dashboard6+Due1+Khooji23) */;
  assert.equal(Object.keys(TRANSLATIONS.en).length, total);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, total);
  for (const key of ['qc_lookup_more_letters', 'due_reason_outstanding', 'cust_retention_csv_note', 'dash_cash_bridge']) {
    assert.match(TRANSLATIONS.ur[key], /[\u0600-\u06FF]/, key);
    const enParams = [...TRANSLATIONS.en[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const urParams = [...TRANSLATIONS.ur[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(urParams, enParams, key);
  }
});

test('Batch11 QC lookup labels Urdu, EN default byte-stable', () => {
  const matches = [{ id: '1', name: 'Fake One', mohalla: '' }, { id: '2', name: 'Fake Two', mohalla: 'Mohalla 1' }];
  const en = namePrefixLookupHtml(matches, undefined, undefined, 1);
  assert.match(en, /\+1 more — type more letters/);
  assert.match(en, /aria-label="Pick Fake One — Unassigned"/);
  const ur = namePrefixLookupHtml(matches, undefined, undefined, 1, {
    unassigned: t('qc_lookup_unassigned', 'ur'),
    moreLetters: t('qc_lookup_more_letters', 'ur'),
    pickAria: t('qc_lookup_pick_aria', 'ur'),
  });
  assert.match(ur, /محلہ درج نہیں/);
  assert.match(ur, /مزید حروف لکھیں/);
  assert.match(lastFourDigitsSummaryText([], '7081', { none: t('qc_lfd_none', 'ur') }), /7081 پر ختم نہیں ہوتا/);
  assert.match(lastFourDigitsHtml([], '7081', undefined, undefined, 20, { none: t('qc_lfd_none', 'ur') }), /ختم نہیں ہوتا/);
});

test('Batch11 QC recent and mohalla labels Urdu', () => {
  const entries = [{ id: '1', name: 'Fake One', mohalla: '', customerNumber: 1, duesCents: 0, collectedCents: 100000, lastCollectedDate: '2026-12-20' }];
  const html = recentQuickPickHtml(entries, {
    unassigned: t('qc_lookup_unassigned', 'ur'),
    summary: t('qc_recent_summary', 'ur'),
    settled: t('qc_recent_settled', 'ur'),
    pickAria: t('qc_lookup_pick_aria', 'ur'),
  });
  assert.match(html, /حالیہ: 1 سے وصولی/);
  assert.match(html, /ادا شدہ/);
  const summary = quickCollectMohallaFilterSummaryText([{}, {}], 'Mohalla 1', 0, {
    summaryManyPlace: t('qc_mohalla_summary_many_place', 'ur'),
  });
  assert.match(summary, /Mohalla 1 میں 2 گاہک/);
  const options = quickCollectMohallaFilterCountOptionsHtml(
    { rows: [{ mohalla: 'Unassigned', count: 1 }], totalCount: 1 }, '',
    { allCount: t('qc_mohalla_all_count', 'ur'), unassigned: t('qc_lookup_unassigned', 'ur') },
  );
  assert.match(options, /تمام \(1\)/);
  assert.match(options, /value="Unassigned">محلہ درج نہیں \(1\)/);
});

test('Batch11 QC picker dues status display Urdu, labels canonical', () => {
  const text = pickerDuesText(
    { duesCents: 100000, statusLabels: ['Overdue', 'Suspended'] },
    { billDues: t('qc_bill_dues_line', 'ur'), status: { Overdue: t('qc_status_overdue', 'ur'), Suspended: t('prof_status_suspended', 'ur') } },
  );
  assert.match(text, /بل بقایا/);
  assert.match(text, /زائد المیعاد/);
  assert.equal(pickerDuesText({ duesCents: 100000, statusLabels: ['Overdue'] }), 'PKR 1,000 bill dues · Overdue');
});

test('Batch11 QC language refresh wiring', () => {
  assert.match(qc, /shahdara:language-change/);
  assert.match(qc, /qcLookupLabels\(\)/);
  assert.match(read('nav-language.js'), /window\.dispatchEvent\(new CustomEvent\('shahdara:language-change'/);
});

test('Batch11 Due reasons sidecar, model English byte-stable', () => {
  const state = {
    customers: [{
      id: '1', name: 'Fake One', mohalla: 'Mohalla 1', monthlyValue: 3000,
      bills: [{ month: '2026-11', dueAmount: 3000, dueDate: '2026-11-10', payments: [] }],
      payments: [],
    }],
  };
  const result = buildSmartDuesRecovery(state, new Date('2026-12-27T00:00:00+05:00'));
  const row = result.groups.flatMap((g) => g.rows ?? g.customers ?? [])[0] ?? result.rows?.[0];
  assert.ok(row, 'row exists');
  assert.deepEqual(row.reasonItems.map((i) => i.text), row.reasons);
  assert.ok(row.reasonItems.every((i) => i.key && i.key.startsWith('due_')));
  assert.doesNotMatch(JSON.stringify(row.reasonItems), /[\u0600-\u06FF]/);
  assert.match(result.formula, /^Outstanding amount/);
});

test('Batch11 Due month and date labels Urdu, EN exact', () => {
  assert.equal(dueMonthLabel('2026-12', 'en'), 'Dec 2026');
  assert.equal(dueMonthLabel('2026-12', 'ur'), 'دسمبر 2026');
  assert.equal(dueDateLabel('2026-12-05', 'en'), '05 Dec 2026');
  assert.equal(dueDateLabel('2026-12-05', 'ur'), '05 دسمبر 2026');
  assert.match(t('due_summary_current_all', 'ur', { month: 'دسمبر 2026' }), /رواں مہینہ — دسمبر 2026 \(کل\)/); // Batch22: future bill alag, current label onward nahi
  assert.match(t('due_showing_split', 'en', { arrears: 'PKR 1', month: 'Dec 2026', current: 'PKR 2' }), /^Arrears PKR 1 · Dec 2026 PKR 2$/); // Batch22: future bill alag, onward nahi
});

test('Batch11 Customers retention CSV archived balance voided BOM', () => {
  const customers = [{
    id: '7', customerNumber: 7, name: 'Fake One', archived: true, archivedAt: '2025-06-02',
    pppoePassword: 'SECRET-FAKE', disconnectNote: 'SECRET-NOTE',
    bills: [{ month: '2025-01', dueAmount: 1000, payments: [
      { id: 'a', date: '2025-01-05', amount: 400 },
      { id: 'b', date: '2025-01-06', amount: 600, voided: true },
      { id: 'c', date: '2025-01-07', amount: 'junk' },
    ] }],
  }];
  // Batch22: Balance Due is the engine figure — allocations supplied.
  const csv = retentionYearCsv(customers, '2025', { forMonth: () => ({ balanceDueCents: 60000 }) });
  assert.ok(csv.charCodeAt(0) === 0xFEFF);
  assert.match(csv, /"Archived","Archived Date","Balance Due"/);
  assert.match(csv, /"7","Fake One","2025-01","1000","1","400","Yes","2025-06-02","600"/);
  assert.doesNotMatch(csv, /SECRET/);
  const view = buildRetentionView(customers);
  assert.ok(JSON.stringify(view).includes('2025'));
  const html = retentionViewHtml(view, { csvNote: t('cust_retention_csv_note', 'ur') });
  assert.match(html, /مکمل بیک اپ نہیں/);
});

test('Batch11 Customers formula guard and roster note', () => {
  const csv = generateCsvContent(['name'], [{ name: ' =2+5' }, { name: '\uFEFF@SUM(A1)' }, { name: '|pipe' }]);
  assert.match(csv, /'=2\+5/);
  assert.match(csv, /'@SUM/);
  assert.match(csv, /'\|pipe/);
  const roster = generateCustomerRosterCsv(
    [{ id: '1', customerNumber: 1, name: 'Fake One', mohalla: 'Mohalla 1', bills: [], payments: [] }],
    { billingMonth: '2026-12', note: 'Note: 1 customers exported.' },
  );
  assert.match(roster, /Note: 1 customers exported\./);
  assert.match(app, /cust_export_csv_note/);
  assert.match(app, /csvNote: t\('cust_retention_csv_note'\)/);
});

test('Batch11 Dashboard cash bridge partition and print share', () => {
  const state = {
    customers: [{
      id: '1', name: 'Fake One',
      bills: [{ month: '2026-12', amount: 3000, payments: [
        { id: 'old', date: '2026-12-20', amount: 1000, method: 'Cash' },
        { id: 'today', date: '2026-12-27', amount: 500, method: 'Cash' },
      ] }],
    }],
  };
  const summary = calculateCashInHand(state, new Date('2026-12-27T12:00:00+05:00'), null);
  assert.equal(summary.todayUnhandedCents + summary.olderUnhandedCents, summary.amountCents);
  assert.equal(summary.todayUnhandedCents, 50000);
  assert.equal(summary.olderUnhandedCents, 100000);
  const print = calculatePrintSummary(state, new Date('2026-12-27T12:00:00+05:00'), null, summary);
  assert.ok(print && typeof print === 'object');
  assert.match(app, /dash_cash_bridge/);
  assert.match(app, /calculatePrintSummary\([^)]*cashInHandSummary/);
});
