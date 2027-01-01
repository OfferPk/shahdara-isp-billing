// Chief idea 2027-01-01: installation material stock warning.
// Pattern-fake movements only, no real customer/stock data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INVENTORY_ITEMS, buildInstallMaterialWarning, computeStock } from '../inventory-book.js';

const mv = (id, itemId, kind, qty, date = '2027-01-01') => ({ id, itemId, kind, qty, date });
const full = [
  mv('STK-1', 'router', 'in', 10), mv('STK-2', 'fiber-2core', 'in', 2000),
  mv('STK-3', 'sc-connector', 'in', 40), mv('STK-4', 'patch-cord', 'in', 20)
];

test('SC connector is in the catalog with a low threshold', () => {
  const row = INVENTORY_ITEMS.find((i) => i.id === 'sc-connector');
  assert.ok(row); assert.equal(row.unit, 'units'); assert.ok(row.lowThreshold > 0);
  assert.ok(computeStock([mv('STK-9', 'sc-connector', 'in', 12)]).find((r) => r.id === 'sc-connector').available === 12);
});

test('healthy stock: severity ok, bottleneck connections exact', () => {
  const w = buildInstallMaterialWarning(full);
  assert.equal(w.severity, 'ok'); assert.equal(w.problems.length, 0);
  // router 10, fiber 2000/100=20, SC 40/2=20, patch 20 -> bottleneck router 10
  assert.equal(w.connectionsLeft, 10); assert.equal(w.bottleneckId, 'router');
});

test('low router warns, connections follow bottleneck', () => {
  const w = buildInstallMaterialWarning([...full.slice(1), mv('STK-1', 'router', 'in', 2)]);
  assert.equal(w.severity, 'low');
  assert.deepEqual(w.problems.map((r) => r.id), ['router']);
  assert.equal(w.connectionsLeft, 2);
});

test('recorded zero is out, severity out, zero connections', () => {
  const w = buildInstallMaterialWarning([...full, mv('STK-5', 'sc-connector', 'out', 40)]);
  assert.equal(w.severity, 'out');
  assert.equal(w.problems.find((r) => r.id === 'sc-connector').state, 'out');
  assert.equal(w.connectionsLeft, 0);
});

test('unrecorded critical item is named, never guessed available', () => {
  const w = buildInstallMaterialWarning([mv('STK-1', 'router', 'in', 10)]);
  assert.equal(w.hasAnyStock, true);
  assert.deepEqual(w.problems.map((r) => r.state), ['unrecorded', 'unrecorded', 'unrecorded']);
  assert.equal(w.connectionsLeft, null);
});

test('empty book: hasAnyStock false so the strip stays hidden', () => {
  const w = buildInstallMaterialWarning([]);
  assert.equal(w.hasAnyStock, false); assert.equal(w.lastMovementDate, null);
});

test('fiber meters bottleneck uses 100 m per connection, floored', () => {
  const w = buildInstallMaterialWarning([
    mv('STK-1', 'router', 'in', 10), mv('STK-2', 'fiber-2core', 'in', 350),
    mv('STK-3', 'sc-connector', 'in', 40), mv('STK-4', 'patch-cord', 'in', 20)
  ]);
  assert.equal(w.connectionsLeft, 3); assert.equal(w.bottleneckId, 'fiber-2core');
});

test('malformed movements never invent stock', () => {
  const w = buildInstallMaterialWarning([mv('STK-1', 'router', 'in', '1e3'), null, { itemId: 'router' }]);
  assert.equal(w.hasAnyStock, false);
});

test('strip hosts, tap target and i18n keys are wired', () => {
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const lang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');
  assert.ok(index.includes('id="installMaterialWarning"'));
  assert.ok(index.includes('id="installMaterialWarningInstall"'));
  assert.ok(app.includes('buildInstallMaterialWarning(movements)'));
  assert.ok(app.includes("getElementById('openInventoryBookModalBtn')"));
  for (const k of ['mat_warn_title_out', 'mat_warn_title_low', 'mat_warn_conn', 'mat_warn_open']) {
    assert.equal(lang.split(k + ':').length - 1, 2, k + ' EN+UR');
  }
});
