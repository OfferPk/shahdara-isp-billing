import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalCoverageMohalla, normalizeCoverageDate, normalizeCoverageEstimate,
  buildCoverageRegister, coverageRegisterCsv,
} from '../coverage-register.js';
import {
  normalizeCapacityRecord, buildCapacityForecast, capacityForecastHtml, capacityForecastCsv,
} from '../capacity-forecast.js';
import {
  normalizeExpansionInputs, expansionDefaultsFromState, setupExpansionEstimatorInline,
} from '../expansion-estimator.js';

// Slot 4 Add Customer re-audit pins (0617). Pattern-fake/dummy data only;
// stored customer IDs are never rewritten (canonical matching only).
const getter = (obj, key) => { Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } }); return obj; };

// 1
test('coverage punctuated placeholder mohalla/basis refused', () => {
  assert.equal(canonicalCoverageMohalla('(none)'), null);
  assert.equal(canonicalCoverageMohalla('N/A.'), null);
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, basis: '(not set)' }).basis, '');
});
// 2
test('coverage slash/dot survey date canonicalised, impossible date refused', () => {
  assert.equal(normalizeCoverageDate('2026/11/01'), '2026-11-01');
  assert.equal(normalizeCoverageDate('2026.11.05'), '2026-11-05');
  assert.equal(normalizeCoverageDate('2026/02/30'), null);
});
// 3
test('coverage C1/SHY/tatweel/ALM stripped from basis', () => {
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, basis: 'walk\u0085\u00AD\u0640\u061C' }).basis, 'walk');
});
// 4
test('coverage archived/deleted estimate dropped, never surveyed', () => {
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, archived: true }), null);
  assert.equal(normalizeCoverageEstimate({ mohalla: 'BANII', premises: 10, status: 'deleted' }), null);
  assert.equal(buildCoverageRegister({ customers: [], estimates: [{ mohalla: 'BANII', premises: 10, deleted: 'yes' }] }).rows.length, 0);
});
// 5
test('coverage canonical duplicate customer id counted once', () => {
  const reg = buildCoverageRegister({ customers: [{ id: 'c-01', mohalla: 'BANII' }, { id: 'C-1', mohalla: 'BANII' }], estimates: [] });
  assert.equal(reg.totalActive, 1);
});
// 6
test('coverage throwing-getter customer/estimate refused, never crash', () => {
  const reg = buildCoverageRegister({
    customers: [getter({ id: 'c1' }, 'mohalla'), { id: 'c2', mohalla: 'BANII' }],
    estimates: [getter({ mohalla: 'BANII' }, 'premises'), { mohalla: 'BANII', premises: 10 }],
  });
  assert.equal(reg.totalActive, 1);
  assert.equal(reg.rows[0].premises, 10);
});
// 7
test('coverage CSV pipe/percent formula guard', () => {
  const csv = coverageRegisterCsv(buildCoverageRegister({ customers: [], estimates: [{ mohalla: '|cmd', premises: 10, basis: '%cmd' }] }));
  assert.ok(!/(^|\n)\|cmd/.test(csv) && !csv.includes(',%cmd'), csv);
});
// 8
test('capacity punctuated placeholder id/unit/splitter refused', () => {
  assert.equal(normalizeCapacityRecord({ customerId: '(none)', unitId: 'U1' }), null);
  const r = normalizeCapacityRecord({ customerId: 'c1', unitId: 'N/A.', splitter: '(unknown)', customerName: 'none!' });
  assert.equal(r.unitId, '');
  assert.equal(r.splitter, '');
  assert.equal(r.customerName, '');
});
// 9
test('capacity ponPort +3 and 3.0 are port 3, free list known', () => {
  const f = buildCapacityForecast([
    { customerId: 'c1', unitId: 'U1', ponPort: '+3' },
    { customerId: 'c2', unitId: 'U1', ponPort: '3.0' },
  ], { U1: 4 });
  assert.deepEqual(f.units[0].usedPorts, ['3']);
  assert.deepEqual(f.units[0].freePorts, ['1', '2', '4']);
});
// 10
test('capacity C1/SHY/tatweel/ALM stripped from name/unit', () => {
  const r = normalizeCapacityRecord({ customerId: 'c1', customerName: 'Fake\u0085\u00AD\u0640', unitId: 'U\u061C1' });
  assert.equal(r.customerName, 'Fake');
  assert.equal(r.unitId, 'U1');
});
// 11
test('capacity signal false-string is not a signal in html/csv', () => {
  const damaged = { units: [{ label: 'U1', usedCount: 1, freeCount: 1, totalPorts: 2, usedPercent: 50, customerCount: 1, signal: 'false', splitters: [] }], threshold: 80, totalUsed: 1, signalCount: 0 };
  assert.ok(!capacityForecastCsv(damaged).includes('At threshold'));
  assert.ok(!capacityForecastHtml(damaged).includes('⚠️ At threshold'));
});
// 12
test('capacity canonical duplicate id last wins once, stored id as written', () => {
  const f = buildCapacityForecast([
    { customerId: 'c-01', unitId: 'U1', ponPort: '1' },
    { customerId: 'C-1', unitId: 'U1', ponPort: '2' },
  ], { U1: 4 });
  assert.equal(f.totalRecords, 1);
  assert.deepEqual(f.units[0].usedPorts, ['2']);
});
// 13
test('capacity throwing-getter record/totals/options refused, never crash', () => {
  const totals = {}; getter(totals, 'U1');
  const f = buildCapacityForecast(
    [getter({ customerId: 'c1', unitId: 'U1' }, 'ponPort'), { customerId: 'c2', unitId: 'U1', ponPort: '1' }],
    totals, getter({}, 'threshold'));
  assert.equal(f.totalRecords, 1);
});
// 14
test('capacity CSV pipe/percent formula guard', () => {
  const csv = capacityForecastCsv(buildCapacityForecast([{ customerId: 'c1', unitId: '|cmd', splitter: '%cmd' }], {}));
  assert.ok(!/(^|\n)\|cmd/.test(csv) && !csv.includes(',%cmd') && csv.includes("'%cmd"), csv);
});
// 15
test('expansion lakh grouping in, bad grouping out', () => {
  const n = normalizeExpansionInputs({ subscribers: '1,00,000', monthlyFeePerSubscriber: '12,34,567', dropMeters: '1,00,000.25', monthlyOpex: '1,0,00' });
  assert.equal(n.subscribers, 100000);
  assert.equal(n.monthlyFeePerSubscriber, 1234567);
  assert.equal(n.dropMeters, 100000.25);
  assert.equal(n.monthlyOpex, 0);
});
// 16
test('expansion canonical duplicate id counted once in defaults', () => {
  const { defaults } = expansionDefaultsFromState({ customers: [
    { id: 'c-01', connectionFee: 9000, monthlySellingAmount: 9000, fiberPerMeterRate: 90 },
    { id: 'C-1', connectionFee: 9000, monthlySellingAmount: 9000, fiberPerMeterRate: 90 },
    { id: 'c2', connectionFee: 2500, monthlySellingAmount: 3000, fiberPerMeterRate: 40 },
  ] });
  assert.equal(defaults.connectionFeePerSubscriber, 2500);
});
// 17
test('expansion throwing-getter inputs/state/fee refused, never crash', () => {
  assert.equal(normalizeExpansionInputs(getter({ subscribers: 20 }, 'monthlyOpex')).subscribers, 20);
  const d = expansionDefaultsFromState({ customers: [getter({ id: 'c1' }, 'connectionFee'), { id: 'c2', connectionFee: 2500, monthlySellingAmount: 3000, fiberPerMeterRate: 40 }] });
  assert.equal(d.defaults.connectionFeePerSubscriber, 2500);
  assert.equal(expansionDefaultsFromState(getter({}, 'customers')).defaults.connectionFeePerSubscriber, 0);
});
// 18
test('expansion punctuated dead status out of defaults', () => {
  const { defaults } = expansionDefaultsFromState({ customers: [
    { id: 'c1', status: 'archived.', connectionFee: 9999, monthlySellingAmount: 9999, fiberPerMeterRate: 99 },
    { id: 'c2', status: '(deleted)', connectionFee: 9999, monthlySellingAmount: 9999, fiberPerMeterRate: 99 },
    { id: 'c3', connectionFee: 2500, monthlySellingAmount: 3000, fiberPerMeterRate: 40 },
  ] });
  assert.equal(defaults.connectionFeePerSubscriber, 2500);
});
// 19
test('expansion meters decimal half-up rounding', () => {
  assert.equal(normalizeExpansionInputs({ dropMeters: '1.005' }).dropMeters, 1.01);
  assert.equal(normalizeExpansionInputs({ dropMeters: '4.015' }).dropMeters, 4.02);
});
// 20
test('expansion setup throwing getState never crashes prefill', () => {
  const els = {};
  const mk = () => ({ value: '', hidden: false, textContent: '', addEventListener() {} });
  globalThis.document = { getElementById: (id) => (els[id] ??= mk()) };
  try {
    const ctl = setupExpansionEstimatorInline(() => { throw new Error('boom'); });
    assert.ok(ctl !== null && typeof ctl.render === 'function');
  } finally { delete globalThis.document; }
});
