// Batch15 (2026-12-28): Customers export preview lines (active +
// archived), empty-set disabled + reason, retention billMonths
// preview / zero guard / count toast, archived+filtered note scope.
// Pattern-fake data only; no real customer record anywhere here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRetentionView, retentionViewHtml, retentionYearCsv } from '../roster-scale.js';
import { generateCsvContent, generateCustomerRosterCsv } from '../form-validation.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const index = read('index.html');
const rosterScale = read('roster-scale.js');

// CSV data rows: total lines minus the header, minus the optional
// trailing note row the roster export appends.
const csvDataRows = (csv, { note = false } = {}) =>
  csv.replace(/^\uFEFF/, '').split('\r\n').length - 1 - (note ? 1 : 0);

const fakeCustomer = (overrides = {}) => ({
  id: 'fake-1', customerNumber: 1, name: 'Fake One', mohalla: 'Mohalla A',
  packageSpeed: '5 Mbps', monthlySellingAmount: 2000, bills: [],
  ...overrides,
});

test('Batch15 preview count equals CSV rows for active and archived sets', () => {
  const active = [1, 2, 3].map((n) => fakeCustomer({ id: `fake-a${n}`, customerNumber: n, name: `Fake Active ${n}` }));
  const archived = [4, 5].map((n) => fakeCustomer({
    id: `fake-r${n}`, customerNumber: n, name: `Fake Archived ${n}`,
    archived: true, archivedAt: '2026-10-02',
  }));
  const activeCsv = generateCustomerRosterCsv(active, { billingMonth: '2026-12', note: 'Note: 3' });
  const archivedCsv = generateCustomerRosterCsv(archived, { billingMonth: '2026-12', note: 'Note: 2' });
  assert.equal(csvDataRows(activeCsv, { note: true }), active.length);
  assert.equal(csvDataRows(archivedCsv, { note: true }), archived.length);
  // Wiring: the preview reuses renderCustomers' exact lengths and
  // the export downloads the same filtered sets — no second count.
  assert.ok(app.includes("syncCustomerExportPreviews(active.length, archived.length, customerQuery.trim() !== '')"));
  assert.ok(app.includes("const sorted = kind === 'archived' ? roster.archived : roster.active;"));
  assert.ok(app.includes('generateCustomerRosterCsv(sorted, {'));
});

test('Batch15 preview markup: aria-live, separate bdi count span, 360px wrap', () => {
  for (const id of ['customerExportPreview', 'archivedCustomerExportPreview']) {
    const at = index.indexOf(`id="${id}"`);
    assert.ok(at > 0, id);
    const tag = index.slice(at, index.indexOf('</p>', at));
    assert.match(tag, /aria-live="polite"/);
    assert.match(tag, /data-export-count="0"/);
    assert.match(tag, /<bdi dir="ltr"><span data-export-preview-count>0<\/span><\/bdi>/);
    assert.match(tag, /<span data-export-preview-text>/);
    assert.match(tag, /max-width:100%;white-space:normal;overflow-wrap:anywhere/);
  }
  assert.ok(index.includes('aria-describedby="customerExportPreview"'));
  assert.ok(index.includes('aria-describedby="archivedCustomerExportPreview"'));
});

test('Batch15 pill narrows active only; archived preview says pill does not apply', () => {
  // Pipeline order: archived is split out before the pill filter,
  // and the pill filter is applied to active alone.
  const splitAt = app.indexOf('let archived = filtered.filter(customer => isArchivedCustomer(customer));');
  const pillAt = app.indexOf('active = applyRosterPillFilter(active, rosterPillSummary, customerRosterPill);');
  assert.ok(splitAt > 0 && pillAt > splitAt);
  assert.ok(!app.includes('archived = applyRosterPillFilter'));
  // Scope parts list the pill for active only, never for archived.
  assert.ok(app.includes("if (kind === 'active' && customerRosterPill !== 'all')"));
  assert.match(TRANSLATIONS.en.cust_export_preview_archived, /quick pill does not apply/);
  assert.match(TRANSLATIONS.ur.cust_export_preview_archived, /فوری فلٹر لاگو نہیں/);
  assert.match(TRANSLATIONS.en.cust_export_preview_customers, /not just this page/);
  assert.match(TRANSLATIONS.ur.cust_export_preview_customers, /صرف یہ صفحہ نہیں/);
});

test('Batch15 search query text never reaches preview, filename or scope keys', () => {
  const sentinel = 'FAKE-QUERY-SENTINEL';
  // Only a boolean crosses into the preview sync.
  const helperStart = app.indexOf('function customerExportScopeParts(kind, searchOn)');
  const helperEnd = app.indexOf('function renderCustomers()');
  const helper = app.slice(helperStart, helperEnd);
  assert.ok(helperStart > 0 && helperEnd > helperStart);
  assert.ok(!helper.includes('customerQuery'), 'helper must not read the query');
  assert.ok(!helper.includes('searchQuery'), 'helper must not read the global query');
  assert.ok(!helper.includes('customerListQuery'), 'helper must not read the list query');
  // The export filename is built from kind/month/filtered/date only.
  const filenameLine = app.split('\n').find((line) => line.includes('const filename = `shahdara-'));
  assert.ok(filenameLine && !/query/i.test(filenameLine), filenameLine);
  // Scope wording is search-on only; no key interpolates a query.
  for (const key of ['cust_export_preview_search_on', 'cust_export_preview_customers', 'cust_export_preview_archived']) {
    assert.ok(!TRANSLATIONS.en[key].includes('{query}') && !TRANSLATIONS.ur[key].includes('{query}'), key);
    assert.ok(!TRANSLATIONS.en[key].includes(sentinel) && !TRANSLATIONS.ur[key].includes(sentinel), key);
  }
  // Collapsed filters summary names search-on + pill, still no text.
  const summary = app.slice(app.indexOf('function customerFiltersActiveSummaryParts()'), helperStart);
  assert.ok(summary.includes("t('cust_export_preview_search_on')"));
  assert.ok(summary.includes("t('cust_export_preview_scope_pill'"));
});

test('Batch15 empty set disables button with reason; guard toast and preview restore stay', () => {
  assert.ok(app.includes('button.disabled = safeCount === 0'));
  assert.ok(app.includes("const head = safeCount === 0\n          ? t('cust_export_empty')"));
  const exportFn = app.slice(app.indexOf('function exportCustomerRosterCsv(kind, event)'));
  const fnBody = exportFn.slice(0, exportFn.indexOf("$('#exportCustomerRosterCsvBtn')"));
  // Busy-only early return: a zero-count disabled button still
  // reaches the empty guard toast instead of swallowing the click.
  assert.ok(fnBody.includes("if (button?.disabled && button.getAttribute('aria-busy') === 'true') return;"));
  assert.ok(fnBody.includes("if (!sorted.length) { toast(t('cust_export_empty')); return; }"));
  assert.ok(fnBody.indexOf('cust_export_empty') < fnBody.indexOf('downloadCsvFile(filename, csv)'));
  // Finally restores from the preview count, never a blind enable.
  assert.ok(!fnBody.includes('button.disabled = false'));
  assert.ok(fnBody.includes('preview?.dataset.exportCount'));
  assert.ok(fnBody.includes('button.disabled = Number.isFinite(previewCount) ? previewCount === 0 : sorted.length === 0;'));
  // A render mid-export cannot re-enable the busy button.
  assert.ok(app.includes("button.getAttribute('aria-busy') !== 'true') button.disabled = safeCount === 0"));
});

test('Batch15 archived note scope is archived+filtered only when filtered', () => {
  assert.ok(app.includes("rosterExportIsFiltered(kind) ? 'archived+filtered' : 'archived'"));
  // The pill never counts as archived filtering (filename or note).
  const filteredFn = app.slice(app.indexOf('function rosterExportIsFiltered(kind)'));
  assert.ok(filteredFn.slice(0, 400).includes("(kind === 'active' && customerRosterPill !== 'all')"));
});

test('Batch15 retention billMonths=0 year is disabled with reason, no header-only download', () => {
  const customers = [
    fakeCustomer({ id: 'fake-arch-only', archived: true, archivedAt: '2024-08-15', bills: [] }),
    fakeCustomer({ id: 'fake-billed', customerNumber: 2, bills: [{ month: '2025-01', dueAmount: 1000, payments: [] }] }),
  ];
  const view = buildRetentionView(customers);
  const y2024 = view.years.find((row) => row.year === '2024');
  const y2025 = view.years.find((row) => row.year === '2025');
  assert.equal(y2024.billMonths, 0);
  assert.equal(y2025.billMonths, 1);
  // The CSV for the archived-only year really is header-only today,
  // which is exactly why the button/guard must stop the download.
  assert.equal(csvDataRows(retentionYearCsv(customers, '2024')), 0);
  const html = retentionViewHtml(view, {
    exportYearCount: t('cust_retention_export_year_count', 'en'),
    exportEmptyReason: t('cust_retention_export_empty_reason', 'en'),
  });
  assert.match(html, /data-retention-export-year="2024" data-retention-bill-months="0" disabled aria-describedby="retentionExportEmpty2024"/);
  assert.match(html, /id="retentionExportEmpty2024"[^>]*>No bill months in 2024 — nothing to export\.<\/div>/);
  assert.match(html, /Export 2024 CSV · 0 bill months/);
  assert.match(html, /data-retention-export-year="2025" data-retention-bill-months="1">Export 2025 CSV · 1 bill months<\/button>/);
  // App click guard runs on the fresh count before any download.
  const guardAt = app.indexOf("if (!count) { toast(t('cust_retention_export_empty_reason', null, { year })); return; }");
  const downloadAt = app.indexOf("downloadCsvFile(`retention-${year}.csv`");
  assert.ok(guardAt > 0 && downloadAt > guardAt);
  assert.ok(app.includes('const count = row?.billMonths ?? 0;'));
});

test('Batch15 retention count equals CSV rows and success toast states it', () => {
  const customers = [
    fakeCustomer({
      id: 'fake-r1',
      bills: [
        { month: '2025-01', dueAmount: 1000, payments: [{ date: '2025-01-05', amount: 400 }] },
        { month: '2025-01', dueAmount: 1000, payments: [] }, // duplicate month: one row
        { month: '2025-02', dueAmount: 1000, payments: [{ date: '2025-02-05', amount: 1000, voided: true }] },
      ],
    }),
    fakeCustomer({
      id: 'fake-r2', customerNumber: 2, archived: true, archivedAt: '2025-06-02',
      bills: [{ month: '2025-03', dueAmount: 1500, payments: [] }],
    }),
  ];
  const view = buildRetentionView(customers);
  const row2025 = view.years.find((row) => row.year === '2025');
  assert.equal(row2025.billMonths, 3);
  assert.equal(csvDataRows(retentionYearCsv(customers, '2025')), row2025.billMonths);
  // Default labels (no injection) still carry the count.
  assert.match(retentionViewHtml(view), /Export 2025 CSV · 3 bill months/);
  // Urdu injected labels carry year + count.
  const urHtml = retentionViewHtml(view, {
    exportYearCount: t('cust_retention_export_year_count', 'ur'),
    exportEmptyReason: t('cust_retention_export_empty_reason', 'ur'),
  });
  assert.ok(urHtml.includes('2025 کی CSV برآمد کریں · 3 بل کے مہینے'));
  // Legacy exportYear-only injection keeps its language + count.
  assert.ok(retentionViewHtml(view, { exportYear: '{year} کی CSV برآمد کریں' })
    .includes('2025 کی CSV برآمد کریں · 3'));
  // Success toast wiring + failure falls back to the export toast.
  assert.ok(app.includes("toast(ok ? t('cust_retention_export_done', null, { count, year }) : t('cust_export_failed'))"));
  assert.equal(t('cust_retention_export_done', 'en', { count: 3, year: '2025' }),
    'Exported 3 bill-month rows for 2025.');
});

test('Batch15 secret sentinel never exports from roster, retention or generic CSV', () => {
  const customer = fakeCustomer({
    pppoePassword: 'FAKE-PPPOE-SECRET', wifiPassword: 'FAKE-WIFI-SECRET',
    routerAdminPassword: 'FAKE-ROUTER-SECRET', password: 'FAKE-PLAIN-SECRET',
    disconnectNote: 'FAKE-NOTE-SECRET',
    bills: [{ month: '2025-01', dueAmount: 1000, payments: [] }],
  });
  assert.doesNotMatch(generateCustomerRosterCsv([customer], { billingMonth: '2026-12' }), /SECRET/);
  assert.doesNotMatch(generateCustomerRosterCsv([{ ...customer, archived: true }], { billingMonth: '2026-12' }), /SECRET/);
  assert.doesNotMatch(retentionYearCsv([customer], '2025'), /SECRET/);
  const generic = generateCsvContent(
    [{ key: 'name', label: 'Name' }, { key: 'pppoePassword', label: 'PPPoE' }],
    [{ name: 'Fake One', pppoePassword: 'FAKE-PPPOE-SECRET' }],
  );
  assert.doesNotMatch(generic, /SECRET/);
  assert.match(generic, /Fake One/);
});

test('Batch15 i18n parity for the seven new keys', () => {
  const keys = [
    'cust_export_preview_customers', 'cust_export_preview_archived',
    'cust_export_preview_search_on', 'cust_export_preview_scope_pill',
    'cust_retention_export_year_count', 'cust_retention_export_empty_reason',
    'cust_retention_export_done',
  ];
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const key of keys) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
    assert.deepEqual(placeholders(TRANSLATIONS.ur[key]), placeholders(TRANSLATIONS.en[key]), key);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
  // Retention CSV columns/output untouched by the preview work.
  assert.ok(rosterScale.includes("'Customer number', 'Customer name', 'Month', 'Bill amount',"));
});
