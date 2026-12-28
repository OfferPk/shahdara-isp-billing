// Notebook Library + dummy-tools hide + QC card-cut fix
// (Chief orders 2026-12-28). Pattern-fake data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildNotebookPage, notebookMonths, notebookMonthOf } from '../notebook-library.js';

const state = { customers: [
  { name: 'Fake Alpha', customerNumber: 7, packageSpeed: '5 Mbps', monthlySellingAmount: 1500, bills: [
    { month: '2026-12', dueAmount: 1500, payments: [
      { id: 'p1', date: '2026-12-28', amount: 1500, method: 'Cash', recordedAt: '2026-12-28T10:00:00' },
      { id: 'p2', date: '2026-12-28', amount: 500, method: 'EasyPaisa', voided: true, recordedAt: '2026-12-28T11:00:00' },
    ] },
    { month: '2026-12', dueAmount: 1500, payments: [
      { id: 'p3', date: '2026-12-28', amount: 1500, method: 'Cash', kind: 'advance', targetMonth: '2027-01', recordedAt: '2026-12-28T12:00:00' },
    ] },
  ] },
  { name: 'Fake Beta', customerNumber: 9, packageSpeed: '3 Mbps', monthlySellingAmount: 1000, bills: [
    { month: '2026-12', dueAmount: 1000, payments: [
      { id: 'p4', date: '2026-12-27', amount: 1000, method: 'Cash', recordedAt: '2026-12-27T09:00:00' },
      { id: 'bad', date: 'not-a-date', amount: 999 },
      { id: 'zero', date: '2026-12-27', amount: 0 },
    ] },
  ] },
] };

// December page: advance for January is NOT here; voided shown, not counted.
const dec = buildNotebookPage(state, { month: '2026-12' });
assert.equal(dec.totalCents, 250000);
assert.equal(dec.entryCount, 2);
assert.equal(dec.voidedCount, 1);
assert.equal(dec.days[0].date, '2026-12-28');
assert.deepEqual(dec.days[0].entries.map((e) => e.number), [1, 2]);
assert.equal(dec.days[0].totalCents, 150000);
assert.equal(dec.days[1].totalCents, 100000);

// January page: the December-paid advance sits here (Chief logic).
const jan = buildNotebookPage(state, { month: '2027-01' });
assert.equal(jan.totalCents, 150000);
assert.equal(jan.days[0].entries[0].isAdvance, true);
assert.equal(jan.days[0].entries[0].packageSpeed, '5 Mbps');
assert.equal(jan.days[0].entries[0].packagePriceCents, 150000);

// Search narrows and labels itself filtered; month list newest first.
const found = buildNotebookPage(state, { month: '2026-12', query: 'beta' });
assert.equal(found.filtered, true);
assert.equal(found.totalCents, 100000);
assert.deepEqual(notebookMonths(state), ['2027-01', '2026-12']);
assert.equal(notebookMonthOf({ month: '2026-12' }, { kind: 'advance', targetMonth: 'bad', date: '2026-12-01' }), '2026-12');
assert.equal(buildNotebookPage(state, { month: 'bad' }).days.length, 0);

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = index + app;
const lang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

// Notebook wiring: section, month input, render on transactions render.
for (const id of ['notebookHeading', 'notebookMonthInput', 'notebookSearchInput', 'notebookPage', 'notebookMonthTotal']) {
  assert.ok(index.includes(`id="${id}"`), id);
}
assert.ok(app.includes('renderNotebook();'));
assert.ok(app.includes("from './notebook-library.js"));
for (const key of ['notebook_heading', 'notebook_month_total', 'notebook_empty']) {
  assert.equal(lang.split(`${key}:`).length - 1, 2, key);
}

// Hide: entry points hidden by CSS, code/markup still present (unhide = remove block).
for (const sel of ['id="mobileMoreFieldToolsBtn"', 'id="moreMenuOpsToolsDetails"', 'id="moreMenuFieldToolsDetails"', 'id="mobileMoreInfoBtn"', 'diagnostics-lab']) {
  assert.ok(css.includes(sel), sel);
}
assert.ok(index.includes('id="fieldToolsModal"'), 'field tools code kept');
assert.ok(index.includes('All Field Tools'), 'field tools markup kept');
// Kaam ki cheezein never hidden.
for (const keep of ['data-mobile-more="backup"', 'data-mobile-more="recovery"', 'data-mobile-more="installations"']) {
  assert.ok(index.includes(keep), keep);
}
assert.ok(!css.includes('[data-mobile-more="backup"]{display:none'));

// QC card-cut fix pins.
assert.ok(index.includes('id="quickCollectCustomerList" class="qc-customer-list" style="max-height:none;overflow-y:visible"'));
assert.ok(readFileSync(new URL('../nav-quick-collect.js', import.meta.url), 'utf8').includes('grid-template-columns:auto auto minmax(0,1fr)'));
console.log('notebook-hide-qcfix: all pass');
