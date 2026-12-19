// Installation splitter/QA-tools/visitor-log JS batch pins. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOpticalFields, rxSignalStatus, formatRxDbm, isAttenuationTicketRx,
  buildSplitterPortMap, buildSplitterBoxes, renderSplitterPortCell,
  renderSplitterPortGrid, createAttenuationTicket
} from '../splitter-map.js';
import {
  normalizeVisitorLog, validVisitorLogDate, validVisitorLogTime,
  visitorLogSearch, visitorLogVisitors, visitorLogEntryText, visitorLogCsv
} from '../visitor-log.js';
import {
  normalizeQaToolIdList, qaToolMatches, qaVisibleToolIds, qaRowTools
} from '../qa-tools-state.js';

const cust = (o = {}) => ({ id: 'c1', name: 'Fake One', splitterBoxId: 'SPL-FAKE-01', splitterPort: 4, lastRxDbm: -20.5, ...o });
const visit = (o = {}) => ({ id: 'SV-1', date: '2026-11-04', visitorName: 'Fake Supplier', purpose: 'Delivery', personMet: 'Fake Met', timeIn: '10:15', timeOut: '10:45', ...o });

test('1 splitter: Urdu/Arabic-Indic digits in port and RX normalise', () => {
  const n = normalizeOpticalFields(cust({ splitterPort: '۴', lastRxDbm: '-۲۸.۵' }));
  assert.equal(n.splitterPort, 4);
  assert.equal(n.lastRxDbm, -28.5);
  assert.equal(rxSignalStatus('-٢٨.٥'), 'weak');
  assert.equal(formatRxDbm('-۱۹.۴'), '-19.4 dBm');
});

test('2 splitter: boolean/array/blank port and RX never become port 1 / 0 dBm', () => {
  assert.equal(normalizeOpticalFields(cust({ splitterPort: true })).splitterPort, null);
  assert.equal(normalizeOpticalFields(cust({ splitterPort: [4] })).splitterPort, null);
  assert.equal(normalizeOpticalFields(cust({ splitterPort: '0x4' })).splitterPort, null);
  assert.equal(normalizeOpticalFields(cust({ lastRxDbm: true })).lastRxDbm, null);
  assert.equal(normalizeOpticalFields(cust({ lastRxDbm: '   ' })).lastRxDbm, null);
  assert.equal(rxSignalStatus('   '), 'unknown');
  assert.equal(rxSignalStatus(true), 'unknown');
});

test('3 splitter: impossible RX outside -60..10 dBm is unknown, no ticket', () => {
  assert.equal(normalizeOpticalFields(cust({ lastRxDbm: -99 })).lastRxDbm, null);
  assert.equal(normalizeOpticalFields(cust({ lastRxDbm: 50 })).lastRxDbm, null);
  assert.equal(rxSignalStatus(-99), 'unknown');
  assert.equal(isAttenuationTicketRx(-99), false);
  assert.equal(rxSignalStatus(-60), 'weak');
  assert.equal(rxSignalStatus(10), 'healthy');
});

test('4 splitter: placeholder box/PON ids create no phantom box', () => {
  assert.equal(normalizeOpticalFields(cust({ splitterBoxId: 'N/A', oltPonPort: 'not set' })).splitterBoxId, '');
  assert.equal(normalizeOpticalFields(cust({ splitterBoxId: 'N/A', oltPonPort: 'not set' })).oltPonPort, '');
  assert.deepEqual(buildSplitterBoxes([cust({ splitterBoxId: '-' })]), []);
});

test('5 splitter: string port count "16" from a select is honoured', () => {
  const box = buildSplitterPortMap([cust({ splitterPort: 12 })], 'SPL-FAKE-01', '16');
  assert.equal(box.portCount, 16);
  assert.equal(box.occupiedCount, 1);
  assert.equal(buildSplitterPortMap([], 'SPL-FAKE-01', true).portCount, 8);
});

test('6 splitter: same customer on two ports of one box does not double-occupy', () => {
  const box = buildSplitterPortMap([cust(), cust({ splitterPort: 5 })], 'SPL-FAKE-01', 8);
  assert.equal(box.occupiedCount, 1);
  assert.equal(box.outOfRange.length, 1);
  assert.equal(box.outOfRange[0].duplicateCustomer, true);
});

test('7 splitter: port cell/grid survive null or malformed slots', () => {
  assert.equal(renderSplitterPortCell(null), '');
  assert.equal(renderSplitterPortCell('junk'), '');
  assert.match(renderSplitterPortGrid({ boxId: 'SPL-FAKE-01' }), /No splitter box selected/);
  assert.match(renderSplitterPortGrid(null), /No splitter box selected/);
});

test('8 splitter: a forged port value cannot inject markup', () => {
  const html = renderSplitterPortCell({ port: '"><svg onload=x>', status: 'spare' }, { actions: true });
  assert.equal(html.includes('<svg'), false);
  assert.equal(html.includes('onload'), false);
});

test('9 splitter: placeholder box / boolean port refused for attenuation ticket', () => {
  assert.throws(() => createAttenuationTicket([], { customer: cust(), boxId: 'N/A', port: 4, lastRxDbm: -28.5, technician: 'Fake Tech' }), /splitter box/);
  assert.throws(() => createAttenuationTicket([], { customer: cust(), boxId: 'SPL-FAKE-01', port: true, lastRxDbm: -28.5, technician: 'Fake Tech' }), /splitter port/);
  assert.throws(() => createAttenuationTicket([], { customer: cust(), boxId: 'SPL-FAKE-01', port: 17, lastRxDbm: -28.5, technician: 'Fake Tech' }), /splitter port/);
});

test('10 splitter: resolved-status spelling variants do not block a fresh ticket', () => {
  const first = createAttenuationTicket([], { customer: cust(), boxId: 'SPL-FAKE-01', port: 4, lastRxDbm: -28.5, technician: 'Fake Tech' });
  const resolved = first.tickets.map((t) => ({ ...t, status: ' resolved ' }));
  const again = createAttenuationTicket(resolved, { customer: cust(), boxId: 'SPL-FAKE-01', port: 4, lastRxDbm: -28.5, technician: 'Fake Tech' });
  assert.equal(again.created, true);
  const open = first.tickets.map((t) => ({ ...t, status: 'OPEN' }));
  assert.equal(createAttenuationTicket(open, { customer: cust(), boxId: 'SPL-FAKE-01', port: 4, lastRxDbm: -28.5, technician: 'Fake Tech' }).created, false);
});

test('11 visitor: Urdu-digit date and times normalise to ASCII', () => {
  assert.equal(validVisitorLogDate('۲۰۲۶-۱۱-۰۴'), true);
  assert.equal(validVisitorLogTime('۱۰:۱۵'), true);
  const n = normalizeVisitorLog(visit({ date: '۲۰۲۶-۱۱-۰۴', timeIn: '۱۰:۱۵', timeOut: '۱۰:۴۵' }));
  assert.deepEqual([n.date, n.timeIn, n.timeOut], ['2026-11-04', '10:15', '10:45']);
});

test('12 visitor: placeholder id/name/purpose refused, placeholder person-met emptied', () => {
  assert.equal(normalizeVisitorLog(visit({ id: 'N/A' })), null);
  assert.equal(normalizeVisitorLog(visit({ visitorName: 'not set' })), null);
  assert.equal(normalizeVisitorLog(visit({ purpose: '-' })), null);
  assert.equal(normalizeVisitorLog(visit({ personMet: 'none' })).personMet, '');
});

test('13 visitor: whitespace/control variants collapse and search still finds', () => {
  const list = [visit({ visitorName: 'Fake\u200b  Supplier', purpose: 'Cable\u202e delivery' })];
  assert.equal(normalizeVisitorLog(list[0]).visitorName, 'Fake Supplier');
  assert.equal(normalizeVisitorLog(list[0]).purpose, 'Cable delivery');
  assert.equal(visitorLogSearch(list, '  fake   supplier ').length, 1);
  assert.deepEqual(visitorLogVisitors([visit(), visit({ id: 'SV-2', visitorName: 'Fake   Supplier' })]), ['Fake Supplier']);
});

test('14 visitor: CSV formula cells are quote-prefixed', () => {
  const csv = visitorLogCsv([visit({ visitorName: '=2+5', purpose: '@SUM(A1)' })]);
  assert.equal(csv.includes('"\'=2+5"'), true);
  assert.equal(csv.includes('"\'@SUM(A1)"'), true);
});

test('15 visitor: time-out alone is shown, not silently dropped', () => {
  assert.match(visitorLogEntryText(visit({ timeIn: '', timeOut: '11:00' })), /out 11:00/);
});

test('16 qa: case-variant and placeholder tool ids dedupe/drop', () => {
  assert.deepEqual(normalizeQaToolIdList(['OTDR-Pro', 'otdr-pro', 'N/A', '-', 'splice-kit']), ['OTDR-Pro', 'splice-kit']);
});

test('17 qa: string/fractional max caps are honoured floored', () => {
  assert.deepEqual(normalizeQaToolIdList(['a', 'b', 'c'], '2'), ['a', 'b']);
  assert.deepEqual(normalizeQaToolIdList(['a', 'b', 'c'], 2.9), ['a', 'b']);
  const tools = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(qaRowTools(['a', 'b', 'c'], tools, '2').length, 2);
});

test('18 qa: visible ids skip missing/duplicate, row tools match id case/type', () => {
  const tools = [{ id: 'OTDR-Pro', label: 'OTDR', group: 'otdr' }, { label: 'No id', group: 'otdr' }, { id: 'otdr-pro', label: 'Dup', group: 'otdr' }, { id: 7, label: 'Seven', group: 'safety' }];
  assert.deepEqual(qaVisibleToolIds(tools, '', 'all'), ['OTDR-Pro', 7]);
  assert.deepEqual(qaRowTools(['otdr-pro', '7'], tools).map((t) => t.label), ['OTDR', 'Seven']);
});

test('19 qa: stale unknown chip shows all, query whitespace collapses', () => {
  const tool = { id: 'x', label: 'Fusion   Splicer', title: 'Arc  test', group: 'splicing' };
  assert.equal(qaToolMatches(tool, 'fusion splicer', 'bogus-chip'), true);
  assert.equal(qaToolMatches(tool, '  arc   test ', 'Splicing'), true);
  assert.equal(qaToolMatches(tool, '', 'optical'), false);
});
