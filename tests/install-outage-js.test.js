// Installation outage/power-backup JS batch pins. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOutageType, validOutageTypeDate, outageTypeCounts, outagesForMohalla, outageTypeCsv, normalizeOutageTypeList, isMissingNotice, upsertOutageType } from '../outage-type.js';
import { normalizeOutage, outageSummary, linkTicketToOutage, outageCsv, outageSummaryText, pendingResolutionTickets, buildOutageStatusDraft, updateOutageStatus } from '../outage-grouping.js';
import { sanitizeUpsNodes, powerBackupSummary, checkUpsNodeDepletions, endOutage, updateUpsNode, cleanFedZones, nextUpsNodeId, formatBatteryDuration, formatRatedHours } from '../power-backup-monitor.js';

const node = (o = {}) => ({ nodeId: 'UPS-101', name: 'Fake OLT', kind: 'OLT', ratedBatteryHours: 4, fedZones: ['Fake A'], outage: null, history: [], createdAt: '2026-12-18T00:00:00.000Z', ...o });

test('urdu digits fold in outage dates, rated hours, node id and ISO timestamps', () => {
  assert.equal(normalizeOutageType({ id: 'OT-1', type: 'planned', mohallas: ['Fake A'], startDate: '۲۰۲۶-۱۲-۱۸' }).startDate, '2026-12-18');
  const clean = sanitizeUpsNodes([node({ nodeId: 'UPS-۱۰۱', kind: 'olt', ratedBatteryHours: '۴', outage: { startedAt: '۲۰۲۶-۱۲-۱۸T۰۰:۰۰:۰۰Z' } })]);
  assert.equal(clean[0].nodeId, 'UPS-101');
  assert.equal(clean[0].kind, 'OLT');
  assert.equal(clean[0].ratedBatteryHours, 4);
  assert.equal(clean[0].outage.startedAt, '2026-12-18T00:00:00.000Z');
});

test('year 0000 is not a real outage date', () => {
  assert.equal(validOutageTypeDate('0000-01-01'), null);
});

test('archived/deleted rows are excluded in all three modules', () => {
  assert.equal(outageTypeCounts([{ id: 'OT-1', type: 'planned', mohallas: ['Fake A'], startDate: '2026-12-18', archived: true }]).total, 0);
  assert.equal(outageSummary([{ id: 'OG-1', area: 'Fake A', status: 'open', ticketIds: ['T-1'], isDeleted: true }]).total, 0);
  const summary = powerBackupSummary([node({ archived: true, outage: { startedAt: '2026-12-18T00:00:00Z' } })], '2026-12-18T01:00:00Z');
  assert.equal(summary.nodeCount, 0);
  assert.equal(summary.activeCount, 0);
});

test('whitespace collapses so one place is one place', () => {
  const item = normalizeOutageType({ id: 'OT-1', type: 'planned', mohallas: ['Fake  A', 'Fake A'], startDate: '2026-12-18', noticeNote: 'note\n\nnext' });
  assert.deepEqual(item.mohallas, ['Fake A']);
  assert.equal(item.noticeNote, 'note next');
  assert.equal(outagesForMohalla([item], 'Fake  A').length, 1);
  assert.deepEqual(cleanFedZones(['Fake  A', 'Fake A', 'Fake\nB']), ['Fake A', 'Fake B']);
});

test('csv formula cells are defused in both outage exports', () => {
  assert.match(outageTypeCsv([{ id: '=cmd', type: 'planned', mohallas: ['+Fake'], startDate: '2026-12-18', noticeNote: '@x' }]), /'=cmd,planned,'\+Fake/);
  assert.match(outageCsv([{ id: '=x', area: 'Fake A', causeNote: '@cut', ticketIds: [] }]), /'=x,Fake A,,,'@cut/);
});

test('duplicate identity is case-insensitive in all three modules', () => {
  assert.equal(normalizeOutageTypeList([
    { id: 'OT-1', type: 'planned', mohallas: ['Fake A'], startDate: '2026-12-18' },
    { id: 'ot-1', type: 'unplanned', mohallas: ['Fake A'], startDate: '2026-12-18' },
  ]).length, 1);
  const linked = linkTicketToOutage([
    { id: 'OG-1', area: 'Fake A', ticketIds: [] },
    { id: 'og-1', area: 'Fake B', ticketIds: [] },
  ], 'OG-1', 'T-9');
  assert.equal(linked.length, 1);
  assert.deepEqual(linked[0].ticketIds, ['T-9']);
  assert.deepEqual(normalizeOutage({ id: 'OG-1', area: 'Fake A', ticketIds: ['T-1', 't-1'] }).ticketIds, ['T-1']);
  assert.equal(sanitizeUpsNodes([node(), node({ name: 'Fake Two' })]).length, 1);
});

test('grouping status and pending-ticket status are case-insensitive', () => {
  assert.equal(normalizeOutage({ id: 'OG-1', area: 'Fake A', status: 'RESOLVED' }).status, 'resolved');
  const pending = pendingResolutionTickets(
    { id: 'OG-1', area: 'Fake A', ticketIds: ['T-1'] },
    [{ id: 'T-1', status: 'Open' }],
    { openTicketStatuses: ['OPEN'] },
  );
  assert.equal(pending.length, 1);
  assert.deepEqual(updateOutageStatus([{ id: '', area: 'Fake A', status: 'open' }], '', 'resolved').map((o) => o.status), ['open']);
});

test('summary text clamps negative and NaN figures', () => {
  assert.equal(outageSummaryText({ open: -1, total: NaN, linkedTickets: -5 }), '0 open of 0 outages, 0 tickets linked');
  assert.equal(outageSummaryText({ open: 9, total: 2, linkedTickets: 3 }), '2 open of 2 outages, 3 tickets linked');
});

test('status draft cannot be forged with newlines and has one full stop', () => {
  const draft = buildOutageStatusDraft(
    { id: 'OG-1', area: 'Fake A\nForged line', causeNote: 'Cable cut.', status: 'open' },
    { customerName: 'Fake\nName' },
  );
  assert.match(draft.text, /Assalam-o-Alaikum Fake Name,/);
  assert.doesNotMatch(draft.text, /\nForged line/);
  assert.match(draft.text, /Wajah: Cable cut\.\n/);
});

test('missing-notice flag reads raw type case; mohalla reorder is the same record', () => {
  assert.equal(isMissingNotice({ type: ' Planned ', noticeNote: '' }), true);
  const list = [{ id: 'OT-1', type: 'planned', mohallas: ['Fake A', 'Fake B'], startDate: '2026-12-18' }];
  assert.deepEqual(upsertOutageType(list, { id: 'OT-1', type: 'planned', mohallas: ['Fake B', 'Fake A'], startDate: '2026-12-18' })[0].mohallas, ['Fake A', 'Fake B']);
});

test('rated hours are strict decimals; tiny ratings rounding to zero are refused', () => {
  for (const bad of ['0x4', true, [4], '1e2', 0.001]) {
    assert.equal(sanitizeUpsNodes([node({ ratedBatteryHours: bad })]).length, 0, String(bad));
  }
});

test('history: reversed dropped, duration recomputed, exact duplicates deduped', () => {
  const clean = sanitizeUpsNodes([node({ history: [
    { startedAt: '2026-12-18T03:00:00Z', restoredAt: '2026-12-18T01:00:00Z', durationMinutes: 9999 },
    { startedAt: '2026-12-18T00:00:00Z', restoredAt: '2026-12-18T01:00:00Z', durationMinutes: 9999 },
    { startedAt: '2026-12-18T00:00:00Z', restoredAt: '2026-12-18T01:00:00Z', durationMinutes: 9999 },
  ] })]);
  assert.equal(clean[0].history.length, 1);
  assert.equal(clean[0].history[0].durationMinutes, 60);
});

test('timestamps are strict ISO: no rollover, no garbage, no huge-epoch throw', () => {
  assert.equal(sanitizeUpsNodes([node({ outage: { startedAt: '2026-02-30T00:00:00Z' } })])[0].outage, null);
  assert.equal(sanitizeUpsNodes([node({ outage: { startedAt: 'Dec 18 2026' } })])[0].outage, null);
  assert.equal(sanitizeUpsNodes([node({ outage: { startedAt: 1e20 } })])[0].outage, null);
  assert.equal(sanitizeUpsNodes([node({ createdAt: 'not-a-date' })])[0].createdAt, '');
});

test('formatters refuse Infinity and non-decimal ratings', () => {
  assert.equal(formatBatteryDuration(Infinity), '0m');
  assert.equal(formatRatedHours(-4), '');
  assert.equal(formatRatedHours('0x4'), '');
});

test('an existing complaint id is never logged twice by the sweep', () => {
  let calls = 0;
  const result = checkUpsNodeDepletions(
    [node({ outage: { startedAt: '2026-12-18T00:00:00Z', batteryDepletedLogged: false, complaintId: 'CMP-9' } })],
    '2026-12-18T05:00:00Z',
    () => { calls += 1; return 'CMP-10'; },
  );
  assert.equal(calls, 0);
  assert.equal(result.logged.length, 0);
});

test('restore before start clamps; node lookup trims; huge ids stay exact', () => {
  const { record } = endOutage([node({ outage: { startedAt: '2026-12-18T03:00:00Z' } })], 'UPS-101', '2026-12-18T01:00:00Z');
  assert.equal(record.restoredAt, '2026-12-18T03:00:00.000Z');
  assert.equal(record.durationMinutes, 0);
  assert.equal(updateUpsNode([node()], ' UPS-101 ', { name: 'Fake New' })[0].name, 'Fake New');
  assert.equal(nextUpsNodeId([{ nodeId: 'UPS-9007199254740993' }]), 'UPS-9007199254740994');
});
