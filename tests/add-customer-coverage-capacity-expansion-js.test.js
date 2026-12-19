import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalCoverageMohalla, normalizeCoverageDate, normalizeCoverageEstimate,
  buildCoverageRegister, coverageRegisterSummaryText, coverageRegisterHtml,
  coverageDashboardHtml, coverageRegisterCsv,
} from '../coverage-register.js';
import {
  normalizeCapacityThreshold, normalizeCapacityRecord, buildCapacityForecast,
  capacityForecastSummaryText, capacityForecastHtml, capacityForecastCsv,
} from '../capacity-forecast.js';
import {
  normalizeExpansionInputs, computeExpansionEstimate, expansionDefaultsFromState,
} from '../expansion-estimator.js';

// Add Customer coverage/capacity/expansion guards. Pattern-fake only.
// 1
test('coverage premises: Urdu/fullwidth/grouped in, bool/hex/exp/array/unsafe out, history same', () => {
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: '۱۰۰' }).premises, 100);
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: '１,０００' }).premises, 1000);
  for (const bad of [true, '0x10', '1e2', [100], 9007199254740993, '  ']) {
    assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: bad }), null, String(bad));
  }
  const h = normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, history: [{ premises: '۵' }, { premises: true }, { premises: 5 }, { premises: 5 }] });
  assert.deepEqual(h.history.map((e) => e.premises), [5]);
});
// 2
test('coverage date: Urdu digits fold in, year 0000 out', () => {
  assert.equal(normalizeCoverageDate('۲۰۲۶-۰۱-۱۵'), '2026-01-15');
  assert.equal(normalizeCoverageDate('0000-01-01'), null);
  assert.equal(normalizeCoverageDate('2026-02-30'), null);
});
// 3
test('coverage mohalla: placeholder is no mohalla, bidi/ZW forge stripped to the real mohalla', () => {
  for (const p of ['not set', 'N/A', '-', 'unknown']) assert.equal(canonicalCoverageMohalla(p), null, p);
  assert.equal(canonicalCoverageMohalla('BANII\u202E\u200B').key, 'banii');
  const reg = buildCoverageRegister({ customers: [{ id: 'c1', mohalla: 'not set' }], estimates: [] });
  assert.equal(reg.rows[0].label, 'Unassigned');
});
// 4
test('coverage mohalla: constructor/__proto__/toString are plain names, never prototype objects', () => {
  for (const name of ['constructor', '__proto__', 'toString']) {
    const c = canonicalCoverageMohalla(name);
    assert.equal(typeof c.stored, 'string', name);
    assert.ok(!/function|object Object/i.test(c.label), `${name}: ${c.label}`);
  }
});
// 5
test('coverage basis/CSV: placeholder basis empty, forge stripped, CSV formula neutralised', () => {
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, basis: 'not set' }).basis, '');
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, basis: 'walk\u202E' }).basis, 'walk');
  const csv = coverageRegisterCsv(buildCoverageRegister({ customers: [], estimates: [{ mohalla: '=cmd', premises: 10, basis: '+evil' }] }));
  assert.ok(!/(^|\n)=cmd/.test(csv) && !csv.includes(',+evil'), csv);
});
// 6
test('coverage register: archived false-string stays active, dead variants out, duplicate id once, damaged rows out', () => {
  const reg = buildCoverageRegister({
    customers: [
      { id: 'c1', mohalla: 'BANII', archived: 'false' },
      { id: ' C1 ', mohalla: 'BANII' },
      { id: 2, mohalla: 'BANII' },
      { id: '2', mohalla: 'BANII' },
      { id: 'c3', mohalla: 'BANII', deleted: 'yes' },
      { id: 'c4', mohalla: 'BANII', status: 'Deleted' },
      'junk', null, [],
    ],
    estimates: [{ mohalla: 'BANII', premises: 10 }],
  });
  assert.equal(reg.totalActive, 2);
  assert.equal(reg.rows[0].activeCount, 2);
});
// 7
test('coverage damaged register: summary/html/dashboard/csv never crash or print undefined/NaN', () => {
  assert.ok(!/undefined|NaN/.test(coverageRegisterSummaryText({ rows: 'x' })));
  const html = coverageRegisterHtml({ rows: [{ label: 'X', activeCount: 1, surveyed: true, premises: 10, takeUpPercent: 10, remainingPremises: 9 }] });
  assert.ok(!/undefined|NaN/.test(html));
  assert.ok(!/undefined|NaN/.test(coverageDashboardHtml({ rows: [null, { label: 'Y', surveyed: true, premises: 'x' }] })));
  assert.ok(!/undefined|NaN/.test(coverageRegisterCsv({ rows: [null, { label: 'Z' }] })));
});
// 8
test('capacity threshold: Urdu/fullwidth in, bool/hex/array fall back to 80', () => {
  assert.equal(normalizeCapacityThreshold('۹۰'), 90);
  assert.equal(normalizeCapacityThreshold('９０'), 90);
  for (const bad of [true, '0x10', [90], '80%']) assert.equal(normalizeCapacityThreshold(bad), 80, String(bad));
});
// 9
test('capacity record: numeric id in, placeholder id out, placeholder/forge fields cleaned', () => {
  const r = normalizeCapacityRecord({ customerId: 123, customerName: 'not set', unitId: 'N/A', ponPort: '3', splitter: 'not set' });
  assert.deepEqual(r, { customerId: '123', customerName: '', unitId: '', ponPort: '3', splitter: '' });
  assert.equal(normalizeCapacityRecord({ customerId: 'not set', unitId: 'U1' }), null);
  assert.equal(normalizeCapacityRecord({ customerId: 'c1', customerName: 'Fake\u202E\u200B', unitId: 'U\u202E1' }).customerName, 'Fake');
});
// 10
test('capacity port: Urdu fold, 03 and 3 are one port, port 0 is no port and free stays known', () => {
  const f = buildCapacityForecast([
    { customerId: 'c1', unitId: 'U1', ponPort: '۰۳' },
    { customerId: 'c2', unitId: 'U1', ponPort: '3' },
    { customerId: 'c3', unitId: 'U1', ponPort: '0' },
  ], { U1: 4 });
  assert.deepEqual(f.units[0].usedPorts, ['3']);
  assert.deepEqual(f.units[0].freePorts, ['1', '2', '4']);
  assert.equal(f.units[0].customersWithoutPort, 1);
});
// 11
test('capacity totals: Urdu/grouped in, bool/hex/array/placeholder-unit/huge out, unit variant merges', () => {
  const f = buildCapacityForecast(
    [{ customerId: 'c1', unitId: 'u1', ponPort: '1' }],
    { ' U1 ': '۸', U2: true, U3: '0x10', U4: [8], 'not set': 8, U5: 100001 },
  );
  assert.equal(f.units.length, 1);
  assert.equal(f.units[0].totalPorts, 8);
  assert.equal(f.units[0].freeCount, 7);
});
// 12
test('capacity prototype units: constructor/__proto__ totals are numbers or unknown, never inherited objects', () => {
  const a = buildCapacityForecast([{ customerId: 'c1', unitId: 'constructor', ponPort: '1' }], {});
  assert.equal(a.units[0].totalPorts, null);
  assert.equal(a.units[0].freePorts, null);
  const b = buildCapacityForecast(
    [{ customerId: 'c1', unitId: '__proto__', ponPort: '1' }],
    JSON.parse('{"__proto__":4}'),
  );
  assert.equal(b.units[0].totalPorts, 4);
  assert.deepEqual(b.units[0].freePorts, ['2', '3', '4']);
});
// 13
test('capacity records: duplicate id variant once (last wins), dead variants and damaged rows out', () => {
  const f = buildCapacityForecast([
    { customerId: 'C1', unitId: 'U1', ponPort: '1' },
    { customerId: ' c1 ', unitId: 'U1', ponPort: '2' },
    { customerId: 'c2', unitId: 'U1', ponPort: '3', archived: 'yes' },
    { customerId: 'c3', unitId: 'U1', ponPort: '4', status: 'deleted' },
    'junk', null,
  ], { U1: 4 });
  assert.equal(f.totalRecords, 1);
  assert.deepEqual(f.units[0].usedPorts, ['2']);
});
// 14
test('capacity splitter/CSV/damaged: splitter variant once, placeholder is none, formula safe, no crash', () => {
  const f = buildCapacityForecast([
    { customerId: 'c1', unitId: '=cmd', splitter: ' Box 1 ' },
    { customerId: 'c2', unitId: '=cmd', splitter: 'box  1' },
    { customerId: 'c3', unitId: '=cmd', splitter: 'not set' },
  ], {});
  assert.deepEqual(f.units[0].splitters.map((s) => [s.label, s.customerCount]), [['Box 1', 2], ['No splitter recorded', 1]]);
  const csv = capacityForecastCsv(f);
  assert.ok(!/(^|\n)=cmd/.test(csv), csv);
  assert.ok(!/undefined|NaN/.test(capacityForecastSummaryText({ units: 'x', signalCount: 'y' })));
  assert.ok(!/undefined|NaN/.test(capacityForecastHtml({ units: [{ label: 'U', usedCount: 1 }] })));
});
// 15
test('expansion inputs: Urdu/fullwidth/grouped counts and money fold in', () => {
  const n = normalizeExpansionInputs({ subscribers: '۲۰', monthlyFeePerSubscriber: '3,000', connectionFeePerSubscriber: '２５００' });
  assert.equal(n.subscribers, 20);
  assert.equal(n.monthlyFeePerSubscriber, 3000);
  assert.equal(n.connectionFeePerSubscriber, 2500);
});
// 16
test('expansion meters: Urdu decimal and grouped meters fold in', () => {
  const n = normalizeExpansionInputs({ dropMeters: '۱۰۰٫۵', feederMeters: '1,000.25' });
  assert.equal(n.dropMeters, 100.5);
  assert.equal(n.feederMeters, 1000.25);
});
// 17
test('expansion inputs: bool/hex/exp/array/binary are zero, never invented figures', () => {
  const n = normalizeExpansionInputs({ subscribers: true, splitterBoxes: '0x2', polesClamps: '1e2', splicingJobs: [3], monthlyOpex: '0b10' });
  assert.deepEqual([n.subscribers, n.splitterBoxes, n.polesClamps, n.splicingJobs, n.monthlyOpex], [0, 0, 0, 0, 0]);
});
// 18
test('expansion huge inputs: every figure stays finite, never Infinity/NaN', () => {
  const est = computeExpansionEstimate({ subscribers: 1e308, monthlyFeePerSubscriber: 1e308, dropMeters: 1e308, dropPricePerMeter: 1e308 });
  for (const k of ['totalCapex', 'netUpfront', 'monthlyRevenue', 'monthlyNet', 'partnerEach']) {
    assert.ok(Number.isFinite(est[k]), `${k}=${est[k]}`);
  }
  assert.ok(est.breakEvenMonths === null || Number.isFinite(est.breakEvenMonths));
});
// 19
test('expansion defaults: archived false-string in, dead variants out, duplicate id once, damaged out', () => {
  const { defaults } = expansionDefaultsFromState({ customers: [
    { id: 'c1', archived: 'false', connectionFee: 2500, monthlySellingAmount: 3000, fiberPerMeterRate: 40 },
    { id: ' C1 ', connectionFee: 2500, monthlySellingAmount: 3000, fiberPerMeterRate: 40 },
    { id: 'c2', connectionFee: 3000, monthlySellingAmount: 2000, fiberPerMeterRate: 45 },
    { id: 'c3', deleted: 'yes', connectionFee: 9999, monthlySellingAmount: 9999, fiberPerMeterRate: 99 },
    { id: 'c4', status: 'archived', connectionFee: 9999, monthlySellingAmount: 9999, fiberPerMeterRate: 99 },
    'junk', null, [],
  ] });
  // c1 once + c2: tie 1-1 goes to the smaller recorded value.
  assert.equal(defaults.connectionFeePerSubscriber, 2500);
  assert.equal(defaults.monthlyFeePerSubscriber, 2000);
  assert.equal(defaults.dropPricePerMeter, 40);
});
// 20
test('expansion defaults: Urdu/grouped recorded figures in, bool/hex/array figures out', () => {
  const a = expansionDefaultsFromState({ customers: [{ id: 'c1', connectionFee: '۲۵۰۰', monthlySellingAmount: '3,000', fiberPerMeterRate: '۴۰' }] });
  assert.deepEqual(a.defaults, { connectionFeePerSubscriber: 2500, monthlyFeePerSubscriber: 3000, dropPricePerMeter: 40, feederPricePerMeter: 40 });
  const b = expansionDefaultsFromState({ customers: [{ id: 'c1', connectionFee: true, monthlySellingAmount: '0x10', fiberPerMeterRate: [40] }] });
  assert.deepEqual(b.defaults, { connectionFeePerSubscriber: 0, monthlyFeePerSubscriber: 0, dropPricePerMeter: 0, feederPricePerMeter: 0 });
  assert.ok(Object.values(b.sources).every((v) => v === false));
});
