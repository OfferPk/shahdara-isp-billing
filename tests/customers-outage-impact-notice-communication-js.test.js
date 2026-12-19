// Customers outage batch: outage-impact + outage-notice +
// outage-communication damaged-record guards. Pattern-fake data only.
// Probe on the pre-fix modules: 0/29; every check below failed there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTAGE_MESSAGE_ROMAN, OUTAGE_MESSAGE_URDU, buildOutageMessage,
  buildOutageQueueText, buildUpstreamChainCheck, normalizeFeederFields,
  normalizeFiberZone, outageWhatsAppLink, summarizeFeederNetwork,
  traceDownstreamImpact, validateUpstreamLink,
} from '../outage-impact.js';
import {
  addOutageNoticeStep, annotateOutageNotice, findOutageNotice,
  normalizeOutageNoticeList, outageNoticeCsv, outageNoticeForOutage,
  outageNoticeHtml, outageNoticeIsComplete, outageNoticeMohallasPending,
  outageNoticeRefs, outageNoticeText, recordOutageNotice,
  validOutageNoticeDate,
} from '../outage-notice.js';
import {
  communicationsForIncident, findOutageCommunication,
  normalizeOutageCommunicationList, outageCommunicationChannels,
  outageCommunicationCsv, outageCommunicationIncidents,
  outageCommunicationText, recordOutageCommunication,
  removeOutageCommunication, validOutageCommunicationDate,
  validOutageCommunicationTime,
} from '../outage-communication.js';

const house = (id, o = {}) => ({
  id, name: `House ${id}`, mohalla: 'Mohalla A', phone: '+923001234567',
  archived: false, upstreamCustomerId: '', fiberZone: '', ...o,
});

test('I1 fiber zone alias: case, double space and Urdu digit fold', () => {
  assert.equal(normalizeFiberZone(' side  ۱a '), 'Side 1a');
  assert.equal(normalizeFiberZone('SIDE 4C'), 'Side 4c');
  assert.equal(normalizeFiberZone('Side 5'), null);
});

test('I2 feeder placeholder upstream is a direct feed', () => {
  assert.equal(normalizeFeederFields({ upstreamCustomerId: 'N/A' }).upstreamCustomerId, null);
  assert.equal(normalizeFeederFields({ upstreamCustomerId: 'not set' }).upstreamCustomerId, null);
});

test('I3 feeder numeric upstream id is kept canonical', () => {
  assert.equal(normalizeFeederFields({ upstreamCustomerId: 123 }).upstreamCustomerId, '123');
});

test('I4 archived spelling: false-string active, true-string traversed not listed', () => {
  const cs = [house('A'), house('B', { upstreamCustomerId: 'A', archived: 'false' }),
    house('C', { upstreamCustomerId: 'B', archived: 'true' }),
    house('D', { upstreamCustomerId: 'C' })];
  assert.deepEqual(traceDownstreamImpact(cs, 'A').map((c) => c.id), ['B', 'D']);
});

test('I5 WhatsApp Urdu digits and 00 prefix fold to one link', () => {
  assert.equal(outageWhatsAppLink('۹۲۳۰۰۱۲۳۴۵۶۷'), 'https://wa.me/923001234567');
  assert.equal(outageWhatsAppLink('00923001234567'), 'https://wa.me/923001234567');
});

test('I6 WhatsApp overlong, placeholder and letter numbers get no fake link', () => {
  assert.equal(outageWhatsAppLink('92300123456789012345'), null);
  assert.equal(outageWhatsAppLink('N/A'), null);
  assert.equal(outageWhatsAppLink('92300abc1234567'), null);
  assert.equal(outageWhatsAppLink('03001234567'), null);
});

test('I7 blank source impacts nobody, blank-id child unlisted, bidi upstream links', () => {
  const cs = [house(''), house('B', { upstreamCustomerId: '' }), house('A'),
    house('C', { upstreamCustomerId: 'A\u200e' }), house('  ', { upstreamCustomerId: 'A' })];
  assert.deepEqual(traceDownstreamImpact(cs, ''), []);
  assert.deepEqual(traceDownstreamImpact(cs, ' A\u200e').map((c) => c.id), ['C']);
});

test('I8 validate: placeholder direct, blank customer refused, bidi self-link', () => {
  const cs = [house('A'), house('B', { upstreamCustomerId: 'A' })];
  assert.equal(validateUpstreamLink(cs, 'B', 'not set'), null);
  assert.equal(typeof validateUpstreamLink(cs, '', 'A'), 'string');
  assert.match(validateUpstreamLink(cs, 'A', 'A\u200e'), /itself/);
});

test('I9 only canonical Open/In Progress warn; duplicate id once; placeholder label empty', () => {
  const cs = [house('A'), house('B', { upstreamCustomerId: 'A' })];
  const check = buildUpstreamChainCheck(cs, 'B', {
    complaints: [
      { id: 'CMP-1', customerId: 'A', issueCategory: 'Fiber Cut', status: 'resolved' },
      { id: 'CMP-2', customerId: 'A', issueCategory: 'Fiber Cut', status: 'Closed' },
      { id: 'CMP-3', customerId: ' A\u200e', issueCategory: 'N/A', status: 'in-progress' },
      { id: 'CMP-3', customerId: 'A', issueCategory: 'Fiber Cut', status: 'Open' },
    ],
    tickets: [{ id: 'TKT-1', customerId: 'A', complaintId: 'N/A', faultPreset: 'N/A', customFault: '', status: 'OPEN' }],
  });
  assert.equal(check.warnings.length, 2);
  assert.equal(check.warnings[0].issue.label, '');
  assert.equal(check.warnings[0].issue.status, 'In Progress');
});

test('I10 feeder summary: damaged, duplicate and placeholder rows never double-count', () => {
  const s = summarizeFeederNetwork([null, house('A'),
    house('B', { upstreamCustomerId: 'A' }), house('B', { upstreamCustomerId: 'A' }),
    house('C', { upstreamCustomerId: 'N/A' })]);
  assert.equal(s.linkedCount, 1);
  assert.equal(s.maxDownstream, 1);
});

test('I11 queue text: placeholder and damaged entries read Unknown with fallback', () => {
  const t = buildOutageQueueText({ source: { name: 'N/A' }, impacted: [
    { customer: { name: 'N/A' }, message: 'N/A' }, { customer: null, message: '' }, null,
  ] });
  assert.ok(t.includes('feeder: Unknown'));
  assert.equal((t.match(/Unknown:/g) || []).length, 3);
  assert.ok(t.includes('Assalam-o-Alaikum'));
});

test('I12 urdu flag spelling: false-string is Roman, true-string is Urdu', () => {
  assert.equal(buildOutageMessage({ urdu: 'false' }), OUTAGE_MESSAGE_ROMAN);
  assert.equal(buildOutageMessage({ urdu: 'true' }), OUTAGE_MESSAGE_URDU);
});

test('N1 notice placeholders: id, ref, mohalla, method, unreached, note are empty', () => {
  const r = normalizeOutageNoticeList([
    { id: 'N/A', outageRef: 'OUT-1', mohallas: ['Mohalla A'] },
    { id: 'n1', outageRef: 'not set', mohallas: ['Mohalla A'] },
    { id: 'n2', outageRef: 'OUT-2',
      mohallas: ['N/A', { mohalla: 'Mohalla B', method: 'N/A', date: '2026-07-10', operator: 'Saad' }],
      unreached: ['N/A', 'Ahmed'], annotations: [{ date: '2026-07-10', note: 'N/A' }] },
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].mohallas.length, 1);
  assert.equal(r[0].mohallas[0].method, '');
  assert.deepEqual(r[0].unreached, ['Ahmed']);
  assert.equal(r[0].annotations.length, 0);
});

test('N2 Urdu-digit notice date is valid and stored canonical', () => {
  const r = recordOutageNotice([], { id: 'n1', outageRef: 'OUT-1',
    mohallas: [{ mohalla: 'Mohalla A', method: 'Call', date: '۲۰۲۶-۰۷-۱۰', operator: 'Saad' }] });
  assert.equal(validOutageNoticeDate('۲۰۲۶-۰۷-۱۰'), true);
  assert.equal(r[0].mohallas[0].date, '2026-07-10');
  assert.equal(outageNoticeIsComplete(r[0]), true);
});

test('N3 mohalla and unreached alias spellings share one row, noticed wins', () => {
  const r = normalizeOutageNoticeList([{ id: 'n1', outageRef: 'OUT-1',
    mohallas: ['Mohalla  A', { mohalla: 'Mohalla A\u200e', method: 'Call', date: '2026-07-10', operator: 'Saad' }],
    unreached: ['Ahmed  Khan', 'Ahmed Khan\u200b'] }]);
  assert.equal(r[0].mohallas.length, 1);
  assert.equal(r[0].mohallas[0].method, 'Call');
  assert.equal(r[0].unreached.length, 1);
});

test('N4 duplicate annotation is stored and added once', () => {
  const base = [{ id: 'n1', outageRef: 'OUT-1', mohallas: ['Mohalla A'],
    annotations: [{ date: '2026-07-10', note: 'Told.' }, { date: '2026-07-10', note: 'Told.' }] }];
  assert.equal(normalizeOutageNoticeList(base)[0].annotations.length, 1);
  const once = annotateOutageNotice(base, 'n1', '2026-07-11', 'Again.');
  assert.equal(annotateOutageNotice(once, 'n1', '2026-07-11', 'Again.'), once);
});

test('N5 damaged checklist readers never crash; placeholder method is incomplete', () => {
  const bad = { outageRef: 'OUT-1', mohallas: [null, 'Mohalla A',
    { mohalla: 'Mohalla B', method: 'N/A', date: '2026-07-10' }] };
  assert.equal(outageNoticeIsComplete(bad), false);
  assert.deepEqual(outageNoticeMohallasPending(bad), ['Mohalla A', 'Mohalla B']);
  assert.ok(outageNoticeText(bad).includes('Customers not yet reached'));
  assert.ok(outageNoticeHtml(bad).includes('Mohalla A'));
  assert.ok(outageNoticeText({ outageRef: 'OUT-2' }).length > 0);
  assert.ok(outageNoticeHtml({}).length > 0);
});

test('N6 notice CSV formula cells are guarded, plain negative stays a number', () => {
  const csv = outageNoticeCsv([{ id: 'n1', outageRef: '=cmd',
    mohallas: [{ mohalla: '+Mohalla', method: '@Call', date: '2026-07-10', operator: '-Saad' }],
    unreached: ['=Ahmed'] }]);
  assert.ok(!csv.includes('"=cmd"'));
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('"+Mohalla"'));
});

test('N7 notice HTML escapes single quotes', () => {
  const html = outageNoticeHtml({ outageRef: "OUT-'1",
    mohallas: [{ mohalla: "Mohalla 'A", method: 'Call', date: '2026-07-10', operator: "Sa'ad" }],
    unreached: [] });
  assert.ok(html.includes('&#39;'));
});

test('N8 notice id and ref alias: duplicate refused, find and refs fold', () => {
  const list = [
    { id: 'n1', outageRef: 'OUT  101', mohallas: ['Mohalla A'] },
    { id: 'n2', outageRef: 'OUT 101\u200e', mohallas: ['Mohalla B'] },
  ];
  assert.equal(recordOutageNotice(list, { id: 'n1\u200e', outageRef: 'OUT-9', mohallas: ['Mohalla C'] }).length, 2);
  assert.equal(findOutageNotice(list, ' n1\u200e').id, 'n1');
  assert.equal(outageNoticeRefs(list).length, 1);
  assert.equal(outageNoticeForOutage(list, 'out 101').length, 2);
});

test('N9 notice step: alias mohalla and Urdu date fill, placeholder method refused', () => {
  const list = [{ id: 'n1', outageRef: 'OUT-1', mohallas: ['Mohalla A'] }];
  const stepped = addOutageNoticeStep(list, 'n1', 'Mohalla  A\u200e',
    { method: 'Call', date: '۲۰۲۶-۰۷-۱۲', operator: 'Saad' });
  assert.equal(stepped[0].mohallas[0].date, '2026-07-12');
  assert.equal(addOutageNoticeStep(list, 'n1', 'Mohalla A',
    { method: 'N/A', date: '2026-07-12', operator: 'Saad' }), list);
});

test('C1 communication placeholders: id, incident, mohalla, message, channel empty', () => {
  const r = normalizeOutageCommunicationList([
    { id: 'N/A', incidentId: 'OUT-7', date: '2026-11-10', time: '14:30', mohallas: ['Mohalla A'] },
    { id: 'OC-1', incidentId: 'not set', date: '2026-11-10', time: '14:30', mohallas: ['Mohalla A'] },
    { id: 'OC-2', incidentId: 'OUT-7', date: '2026-11-10', time: '14:30',
      mohallas: ['N/A', 'Mohalla A'], message: 'N/A', channel: 'not set' },
  ]);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].mohallas, ['Mohalla A']);
  assert.equal(r[0].message, '');
  assert.equal(r[0].channel, '');
});

test('C2 Urdu-digit communication date and time stored canonical', () => {
  const r = recordOutageCommunication([], { id: 'OC-1', incidentId: 'OUT-7',
    date: '۲۰۲۶-۱۱-۱۰', time: '۱۴:۳۰', mohallas: ['Mohalla A'] });
  assert.equal(validOutageCommunicationDate('۲۰۲۶-۱۱-۱۰'), true);
  assert.equal(validOutageCommunicationTime('۱۴:۳۰'), true);
  assert.equal(r[0].date, '2026-11-10');
  assert.equal(r[0].time, '14:30');
});

test('C3 mohalla alias merge with Urdu-comma and semicolon separators', () => {
  const r = recordOutageCommunication([], { id: 'OC-1', incidentId: 'OUT-7',
    date: '2026-11-10', time: '14:30',
    mohallas: 'Mohalla  A، Mohalla A\u200e; Mohalla B' });
  assert.deepEqual(r[0].mohallas, ['Mohalla A', 'Mohalla B']);
});

test('C4 incident alias spellings are one incident, lookup folds', () => {
  const list = [
    { id: 'OC-1', incidentId: 'OUT-7', date: '2026-11-10', time: '14:30', mohallas: ['Mohalla A'] },
    { id: 'OC-2', incidentId: 'out-۷\u200e', date: '2026-11-10', time: '15:30', mohallas: ['Mohalla B'] },
  ];
  assert.equal(outageCommunicationIncidents(list).length, 1);
  assert.equal(communicationsForIncident(list, 'OUT-7').length, 2);
});

test('C5 channel alias spellings share one row, first spelling kept', () => {
  const list = [
    { id: 'OC-1', incidentId: 'OUT-7', date: '2026-11-10', time: '14:30', mohallas: ['Mohalla A'], channel: 'Whats  App' },
    { id: 'OC-2', incidentId: 'OUT-7', date: '2026-11-10', time: '15:30', mohallas: ['Mohalla A'], channel: 'whats app\u200e' },
  ];
  assert.deepEqual(outageCommunicationChannels(list), ['Whats App']);
});

test('C6 communication CSV formula cells are guarded', () => {
  const csv = outageCommunicationCsv([{ id: 'OC-1', incidentId: '=OUT',
    date: '2026-11-10', time: '14:30', mohallas: ['+Mohalla'],
    channel: '@WhatsApp', message: '=cmd' }]);
  assert.ok(!csv.includes('"=cmd"'));
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('"+Mohalla"'));
});

test('C7 communication id alias: duplicate refused, find and remove fold', () => {
  const list = [{ id: 'OC-1', incidentId: 'OUT-7', date: '2026-11-10', time: '14:30', mohallas: ['Mohalla A'] }];
  assert.equal(recordOutageCommunication(list,
    { id: 'OC-1\u200e', incidentId: 'OUT-8', date: '2026-11-10', time: '15:30', mohallas: ['Mohalla B'] }).length, 1);
  assert.equal(findOutageCommunication(list, ' OC-1\u200e').id, 'OC-1');
  assert.equal(removeOutageCommunication(list, 'OC-1\u200e').length, 0);
});

test('C8 communication text omits placeholder channel and message', () => {
  const t = outageCommunicationText({ id: 'OC-1', incidentId: 'OUT-7',
    date: '2026-11-10', time: '14:30', mohallas: ['Mohalla A'],
    message: 'N/A', channel: 'not set' });
  assert.ok(!t.includes('N/A'));
  assert.ok(!t.includes('not set'));
});
