// Installation job-delay / pole-landmark / dark-fiber JS batch.
// Pattern-fake data only. One pin per numbered fix in the PR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validJobDelayDate, recordJobDelay, normalizeJobDelayList, annotateJobDelay,
  findJobDelay, removeJobDelay, jobDelayReasonCounts, jobDelaysForReason,
  jobDelaysInPeriod, jobDelayText, jobDelayCsv
} from '../job-delay.js';
import {
  buildCheatSheet, cheatSheetText, cheatSheetZones, converterStatus,
  normalizePoleFields, poleDirectorySummary, poleLandmarkDisplay,
  upstreamHouseName, ZONE_NOT_RECORDED
} from '../pole-landmark-book.js';
import {
  fiberCoreColor, nextFeederCableId, sanitizeFeederCables, createFeederCable,
  setCoreStatus, assignBoxToCore, swapBoxToSpareCore, findSpareCore,
  spareCoresOf, saveFeederCables, buildCableCoreView, renderCoreCell
} from '../dark-fiber-finder.js';

const entry = {
  id: 'JD-1', jobRef: 'JOB-101', plannedDate: '2026-11-01',
  actualDate: '2026-11-04', reason: 'Waiting for material'
};
const cust = (overrides = {}) => ({
  id: 'c-1', customerNumber: 1, name: 'Fake Ahmed', phone: '03000000000',
  zone: 'Fake Zone', archived: false, upstreamCustomerId: '',
  mediaConverterOwnership: '', hardwareRecovered: { mediaConverter: null },
  poleNumber: '', boxLocationNote: '', dropWireCoreColor: '', ...overrides
});
const cable = (cores, extra = {}) => sanitizeFeederCables([{
  cableId: 'FC-101', coreCount: 6, label: 'Fake cable', cores, ...extra
}]);

test('1 job dates: Urdu/fullwidth digits in, year 0000/pre-1900 out', () => {
  const out = recordJobDelay([], { ...entry, plannedDate: '۲۰۲۶-۱۱-۰۱', actualDate: '２０２６-１１-０４' });
  assert.equal(out[0].plannedDate, '2026-11-01');
  assert.equal(out[0].daysDelayed, 3);
  assert.equal(validJobDelayDate('0000-01-01'), false);
  assert.equal(validJobDelayDate('0099-01-01'), false);
});

test('2 job fields: invisible/placeholder refused, newline collapsed', () => {
  assert.equal(recordJobDelay([], { ...entry, reason: '\u200b\u2060' }), null);
  assert.equal(recordJobDelay([], { ...entry, reason: 'unknown' }), null);
  assert.equal(recordJobDelay([], { ...entry, jobRef: '---' }), null);
  const out = recordJobDelay([], { ...entry, reason: 'Rain\nJob JOB-999 done' });
  assert.equal(out[0].reason, 'Rain Job JOB-999 done');
  assert.ok(!jobDelayText(out[0]).includes('\n'));
});

test('3 job entries: deleted/archived/voided dropped', () => {
  assert.deepEqual(normalizeJobDelayList([
    { ...entry, deleted: true },
    { ...entry, id: 'JD-2', archived: 'true' },
    { ...entry, id: 'JD-3', voided: 1 },
    { ...entry, id: 'JD-4' }
  ]).map((e) => e.id), ['JD-4']);
});

test('4 job reasons: case/space/fullwidth/trailing-dot variants count once', () => {
  const list = [
    entry,
    { ...entry, id: 'JD-2', reason: 'waiting  for   material.' },
    { ...entry, id: 'JD-3', reason: 'ＷＡＩＴＩＮＧ FOR MATERIAL' }
  ];
  assert.deepEqual(jobDelayReasonCounts(list).rows, [{ reason: 'Waiting for material', count: 3 }]);
  assert.equal(jobDelaysForReason(list, 'Waiting for material.').length, 3);
});

test('5 job follow-ups: deduped, date-sorted, latest is max date', () => {
  const list = normalizeJobDelayList([{ ...entry, followUps: [
    { date: '2026-11-09', note: 'Later fake note' },
    { date: '2026-11-05', note: 'Earlier fake note' },
    { date: '2026-11-09', note: 'Later fake note' }
  ] }]);
  assert.equal(list[0].followUps.length, 2);
  assert.match(jobDelayText(list[0]), /latest 2026-11-09/);
  const again = annotateJobDelay(list, 'JD-1', { date: '2026-11-09', note: 'Later fake note' });
  assert.equal(again, list);
});

test('6 job CSV formula guard and reversed period refused', () => {
  const csv = jobDelayCsv([{ ...entry, jobRef: '+JOB-9', reason: '=2+5' }]);
  assert.ok(csv.includes(`"'+JOB-9"`));
  assert.ok(csv.includes(`"'=2+5"`));
  assert.equal(jobDelaysInPeriod([entry], '2026-11-30', '2026-11-01'), null);
  assert.equal(jobDelaysInPeriod([entry], '۲۰۲۶-۱۱-۰۱', '۲۰۲۶-۱۱-۳۰').length, 1);
});

test('7 job record: non-array list refused, fullwidth id lookup works', () => {
  assert.equal(recordJobDelay('corrupt', entry), null);
  assert.equal(findJobDelay([entry], 'ＪＤ-１').id, 'JD-1');
  assert.deepEqual(removeJobDelay([entry], 'ＪＤ-１'), []);
});

test('8 pole fields: placeholder/invisible is not a mapped pole', () => {
  assert.deepEqual(normalizePoleFields(cust({ poleNumber: 'unknown', boxLocationNote: '\u200b', dropWireCoreColor: '---' })),
    { poleNumber: '', boxLocationNote: '', dropWireCoreColor: '' });
  assert.equal(poleLandmarkDisplay(cust({ poleNumber: 'unknown' })), 'Not recorded');
  assert.deepEqual(poleDirectorySummary([cust({ poleNumber: '---' })]), { totalCustomers: 1, mappedCount: 0 });
});

test('9 pole list: archived/deleted variants excluded everywhere', () => {
  const customers = [
    cust({ name: 'Fake Arch', archived: 'true', poleNumber: 'Pole #1' }),
    cust({ id: 'c-2', name: 'Fake Del', deleted: 1, poleNumber: 'Pole #2' }),
    cust({ id: 'c-3', name: 'Fake Live', poleNumber: 'Pole #3' })
  ];
  assert.deepEqual(buildCheatSheet(customers).flatMap((g) => g.rows.map((r) => r.name)), ['Fake Live']);
  assert.deepEqual(poleDirectorySummary(customers), { totalCustomers: 1, mappedCount: 1 });
});

test('10 pole zones: spelling variants are one zone, placeholder zone unrecorded', () => {
  const customers = [
    cust({ zone: 'Fake Zone' }),
    cust({ id: 'c-2', name: 'Fake Bilal', zone: 'fake  zone' }),
    cust({ id: 'c-3', name: 'Fake Usman', zone: 'unknown' })
  ];
  assert.deepEqual(buildCheatSheet(customers).map((g) => g.zone), ['Fake Zone', ZONE_NOT_RECORDED]);
  assert.deepEqual(cheatSheetZones(customers), ['Fake Zone']);
  assert.equal(buildCheatSheet(customers, 'FAKE ZONE')[0].rows.length, 2);
});

test('11 pole list: duplicate customer id counted once', () => {
  const dup = cust({ poleNumber: 'Pole #1' });
  assert.deepEqual(poleDirectorySummary([dup, { ...dup }]), { totalCustomers: 1, mappedCount: 1 });
  assert.equal(buildCheatSheet([dup, { ...dup }])[0].rows.length, 1);
});

test('12 pole upstream: null-safe, numeric id, self/archived/object refused', () => {
  assert.equal(upstreamHouseName([null, cust({ id: 'up-1', name: 'Fake Up' })],
    cust({ upstreamCustomerId: 'up-1' })), 'Fake Up');
  assert.equal(upstreamHouseName([cust({ id: 7, name: 'Fake Up' })],
    cust({ upstreamCustomerId: 7 })), 'Fake Up');
  assert.equal(upstreamHouseName([cust({ upstreamCustomerId: 'c-1' })],
    cust({ upstreamCustomerId: 'c-1' })), 'Direct feed');
  assert.equal(upstreamHouseName([cust({ id: 'up-1', name: 'Fake Up', archived: true })],
    cust({ upstreamCustomerId: 'up-1' })), 'Direct feed');
  assert.equal(upstreamHouseName([cust({ id: 'up-1', name: { x: 1 } })],
    cust({ upstreamCustomerId: 'up-1' })), 'Direct feed');
});

test('13 pole row: object name, numeric phone, missing number stay clean', () => {
  const row = buildCheatSheet([cust({ name: { x: 1 }, phone: 3000000000, customerNumber: undefined })])[0].rows[0];
  assert.equal(row.name, 'Unknown');
  assert.equal(row.phone, '3000000000');
  assert.equal(row.customerNumber, '');
  const text = cheatSheetText(buildCheatSheet([cust({ customerNumber: undefined })]));
  assert.ok(!text.includes('undefined'));
  assert.ok(!text.includes('[object'));
});

test('14 pole converter date strict and cheat-sheet text malformed-safe', () => {
  assert.equal(converterStatus(cust({ hardwareRecovered: { mediaConverter: 'garbage' } })), 'Not recorded');
  assert.equal(converterStatus(cust({ hardwareRecovered: { mediaConverter: true } })), 'Not recorded');
  assert.match(converterStatus(cust({ hardwareRecovered: { mediaConverter: '۲۰۲۶-۱۰-۲۰' } })),
    /Recovered 2026-10-20/);
  assert.match(cheatSheetText([null, { zone: 'Fake', rows: [null] }]), /Zone: Fake/);
});

test('15 dark core colour and next id: strict, canonical, unsafe capped', () => {
  assert.deepEqual(fiberCoreColor(true), { name: '', cycle: 1 });
  assert.deepEqual(fiberCoreColor('0x2'), { name: '', cycle: 1 });
  assert.deepEqual(fiberCoreColor(25), { name: '', cycle: 1 });
  assert.deepEqual(fiberCoreColor('۲'), { name: 'Orange', cycle: 1 });
  assert.equal(nextFeederCableId([{ cableId: 'fc-500' }]), 'FC-501');
  assert.equal(nextFeederCableId([{ cableId: 'FC-999999999999999999' }]), 'FC-101');
  assert.equal(nextFeederCableId([{ cableId: 'FC-۰۱۰۱' }]), 'FC-102');
});

test('16 dark sanitize: canonical id/count/status/core/box, dup box folded', () => {
  const out = sanitizeFeederCables([{
    cableId: ' fc-0101 ', coreCount: '۶', label: 'unknown',
    cores: [
      { n: '۱', status: ' LIT ', boxId: 'SPL-FAKE-1' },
      { n: 2, status: 'lit', boxId: 'spl-fake-1' },
      { n: 3, status: 'lit', boxId: '\u200b' }
    ]
  }]);
  assert.equal(out[0].cableId, 'FC-101');
  assert.equal(out[0].coreCount, 6);
  assert.equal(out[0].label, '');
  assert.deepEqual(out[0].cores.slice(0, 3).map((c) => [c.status, c.boxId]),
    [['lit', 'SPL-FAKE-1'], ['lit', ''], ['lit', '']]);
  assert.equal(createFeederCable([], { label: 'Fake', coreCount: '0xC' }), null);
  assert.equal(createFeederCable([], { label: 'Fake', coreCount: true }), null);
});

test('17 dark history: real date, from!=to, strict cores, deduped', () => {
  const out = cable([], { history: [
    { at: '2026-02-31T00:00:00Z', boxId: 'SPL-FAKE-1', fromCore: 1, toCore: 2 },
    { at: '2026-10-01T00:00:00Z', boxId: 'SPL-FAKE-1', fromCore: 2, toCore: 2 },
    { at: '2026-10-01T00:00:00Z', boxId: 'SPL-FAKE-1', fromCore: true, toCore: 3 },
    { at: '2026-10-01T00:00:00Z', boxId: 'SPL-FAKE-1', fromCore: '۱', toCore: 2 },
    { at: '2026-10-01T00:00:00Z', boxId: 'spl-fake-1', fromCore: 1, toCore: 2 }
  ] });
  assert.deepEqual(out[0].history, [
    { at: '2026-10-01T00:00:00Z', boxId: 'SPL-FAKE-1', fromCore: 1, toCore: 2 }
  ]);
});

test('18 dark swap: invalid time refused, malformed register cannot crash', () => {
  const cables = cable([{ n: 1, status: 'damaged', boxId: 'SPL-FAKE-1' }]);
  const bad = swapBoxToSpareCore(cables, 'FC-101', 'SPL-FAKE-1', 'garbage');
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'invalid-time');
  assert.equal(bad.cables, cables);
  const raw = [{ cableId: 'FC-101', coreCount: 6, cores: [
    { n: 1, status: 'damaged', boxId: 'SPL-FAKE-1' },
    { n: 2, status: 'spare', boxId: 'SPL-FAKE-9' }
  ] }];
  const ok = swapBoxToSpareCore(raw, ' fc-101 ', 'spl-fake-1', new Date('2026-10-01T00:00:00Z'));
  assert.equal(ok.ok, true);
  assert.equal(ok.entry.toCore, 2);
  assert.equal(ok.cables[0].cores[1].boxId, 'SPL-FAKE-1');
});

test('19 dark assign/set: damaged core protected, canonical inputs work', () => {
  const cables = cable([{ n: 1, status: 'damaged', boxId: 'SPL-FAKE-1' }]);
  const refused = assignBoxToCore(cables, 'FC-101', 1, 'SPL-FAKE-2');
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'core-damaged');
  assert.equal(refused.cables, cables);
  const set = setCoreStatus(cables, ' fc-101 ', '۲', ' LIT ');
  assert.equal(set.ok, true);
  assert.equal(set.cables[0].cores[1].status, 'lit');
  assert.equal(setCoreStatus(cables, 'FC-101', '0x1', 'lit').ok, false);
});

test('20 dark spare/save/view/render: lowest spare, no wipe, no injection', () => {
  assert.equal(findSpareCore({ cores: [{ n: 5, status: 'spare' }, null, { n: 2, status: 'spare' }] }).n, 2);
  assert.deepEqual(spareCoresOf({ cores: [null, { n: 2, status: 'spare' }] }).map((c) => c.n), [2]);
  let stored = 'orig';
  const storage = { getItem: () => stored, setItem: (k, v) => { stored = v; } };
  assert.equal(saveFeederCables('junk', storage), false);
  assert.equal(stored, 'orig');
  const view = buildCableCoreView(
    { cableId: 'FC-101', cores: [null, { n: 2, status: 'lit', boxId: 'SPL-FAKE-1' }] }, [null]);
  assert.equal(view.cores.length, 1);
  const html = renderCoreCell({ cableId: 'FC-101' }, {
    n: '1"><script>', color: { name: 'Blue', cycle: 1 }, status: 'x"><script>',
    boxId: 'SPL-FAKE-1', boxExists: true, box: { portCount: '8"><script>' }, canSwap: false
  });
  assert.ok(!html.includes('<script>'));
});
