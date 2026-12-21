// Installation revisit cluster re-audit pins — pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validRevisitAuthorisationDate, normalizeRevisitAuthorisationList,
  revisitAuthorisationsInPeriod, revisitAuthorisationsForJob,
  revisitAuthorisationJobs, currentRevisitAuthorisationForJob,
  findRevisitAuthorisation, unauthorisedRevisits,
} from '../revisit-authorisation.js';
import {
  SPLITTER_TYPES, evaluateSplitterPorts, validateSplitterQaInput,
  buildSplitterQaRecord, generateSplitterQaCertHtml,
} from '../qa-splitter-tolerance.js';
import {
  derivePppoeUsername, resolvePackageSpeedMbps, formatRateLimitMbps,
  hasFutureWaada, buildSpeedBoostSnippet, buildDefaulterLockScript,
} from '../mikrotik-generator.js';
import {
  routerCredentialsOf, buildWifiDetailsWhatsAppDraft,
  resolveWifiWhatsAppAction,
} from '../router-credentials.js';

const note = (o = {}) => ({
  id: 'RA-1', jobRef: 'JOB-1', reason: 'Fake reason',
  authorisedBy: 'Fake Authoriser', dateAuthorised: '2026-11-01',
  workAllowed: 'Fake work', ...o,
});
const cust = (o = {}) => ({
  id: 'c-1', customerNumber: 42, name: 'Fake Customer',
  packageSpeed: '5 Mbps', pppoeUsername: 'user42', ...o,
});
const getter = (base, field) => {
  const o = { ...base };
  Object.defineProperty(o, field, { get() { throw new Error('boom'); } });
  return o;
};
const losses = [9.85, 9.92, 10.05, 9.88, 9.95, 10.12, 9.80, 10.02];

test('R1 placeholder note fields refused', () => {
  assert.equal(normalizeRevisitAuthorisationList([note({ jobRef: 'N/A' })]).length, 0);
  assert.equal(normalizeRevisitAuthorisationList([note({ reason: '-' })]).length, 0);
  assert.equal(normalizeRevisitAuthorisationList([note({ authorisedBy: 'unknown.' })]).length, 0);
  assert.equal(normalizeRevisitAuthorisationList([note()]).length, 1);
});
test('R2 fullwidth date valid and stored canonical', () => {
  assert.equal(validRevisitAuthorisationDate('２０２６-１１-０１'), true);
  assert.equal(normalizeRevisitAuthorisationList([note({ dateAuthorised: '２０２６-１１-０１' })])[0].dateAuthorised, '2026-11-01');
});
test('R3 slash YMD date reads, dot DMY refused', () => {
  assert.equal(normalizeRevisitAuthorisationList([note({ dateAuthorised: '2026/11/01' })])[0].dateAuthorised, '2026-11-01');
  assert.equal(validRevisitAuthorisationDate('01.11.2026'), false);
  assert.equal(revisitAuthorisationsInPeriod([note()], '2026/11/01', '2026/11/30').length, 1);
});
test('R4 gone variants excluded, negation kept', () => {
  const out = normalizeRevisitAuthorisationList([
    note({ deleted: 'true' }), note({ id: 'RA-2', archived: 'yes' }),
    note({ id: 'RA-3', status: 'cancelled.' }),
    note({ id: 'RA-4', deleted: 'false' }),
  ]);
  assert.deepEqual(out.map((n) => n.id), ['RA-4']);
});
test('R5 tatweel/invisible canonical matching, display kept', () => {
  assert.equal(normalizeRevisitAuthorisationList([note(), note({ id: 'RAـ-1', dateAuthorised: '2026-11-02' })]).length, 1);
  assert.equal(revisitAuthorisationsForJob([note()], 'JOBـ-1').length, 1);
  assert.equal(findRevisitAuthorisation([note()], 'RA\u200b-1').id, 'RA-1');
  assert.equal(revisitAuthorisationJobs([note(), note({ id: 'RA-2', jobRef: 'JOBـ-1' })]).length, 1);
});
test('R6 throwing getter drops that record only', () => {
  assert.equal(normalizeRevisitAuthorisationList([getter(note(), 'reason'), note({ id: 'RA-2' })]).length, 1);
  assert.equal(unauthorisedRevisits([
    getter({ jobRef: 'JOB-9', date: '2026-11-02' }, 'jobRef'),
    { jobRef: 'JOB-8', date: '2026-11-02' },
  ], [], '', '').length, 1);
});
test('R7 ghost supersededBy keeps current note; numeric job sort', () => {
  assert.equal(currentRevisitAuthorisationForJob(
    [note({ supersededBy: 'GHOST-9', supersededDate: '2026-11-05' })], 'JOB-1',
  ).id, 'RA-1');
  assert.deepEqual(revisitAuthorisationJobs([
    note({ jobRef: 'JOB-10' }), note({ id: 'RA-2', jobRef: 'JOB-2' }),
  ]), ['JOB-2', 'JOB-10']);
});
test('Q1 placeholder with punctuation refused in validate', () => {
  const v = validateSplitterQaInput({ splitterType: '1:8', location: 'N/A.', technicianName: '- -' });
  assert.equal(v.valid, false);
  assert.ok(v.errors.location && v.errors.technicianName);
  assert.equal(validateSplitterQaInput({ splitterType: '1:8', location: 'FAT-9.', technicianName: 'Fake Tech' }).valid, true);
});
test('Q2 missing/lowercase port status never shown PASS', () => {
  const html = generateSplitterQaCertHtml({
    certId: 'SPL-1', testDate: '2026-11-01', splitterType: '1:8',
    serialNumber: 'PLC-1', location: 'Fake FAT', technicianName: 'Fake Tech',
    wavelengthNm: 1550, inputPowerDbm: 3.5, notes: '',
    evaluation: {
      config: SPLITTER_TYPES['1:8'],
      ports: [
        { portNumber: 1, measuredLossDb: 9.9 },
        { portNumber: 2, measuredLossDb: 9.9, status: 'pass' },
        { portNumber: 3, measuredLossDb: 11, status: 'failed_high_loss' },
      ],
      overallVerdict: 'REJECT_DEFECTIVE', verdictBadge: 'X',
    },
  });
  assert.ok(html.includes('UNKNOWN'));
  assert.ok(html.includes('>PASS<'));
  assert.ok(html.includes('FAILED_HIGH_LOSS'));
  assert.ok(!html.includes('>pass<'));
});
test('Q3 splitter slash/dash type canonical', () => {
  assert.equal(evaluateSplitterPorts({ splitterType: '1/8', portLosses: losses }).splitterType, '1:8');
  assert.equal(validateSplitterQaInput({ splitterType: '1-16', location: 'FAT-9', technicianName: 'Fake Tech' }).valid, true);
  assert.equal(evaluateSplitterPorts({ splitterType: 'tap 85/15', portLosses: [0.85, 8.6] }).splitterType, 'TAP_85_15');
});
test('Q4 invalid time after date refused', () => {
  assert.notEqual(buildSplitterQaRecord({
    splitterType: '1:8', location: 'FAT-9', technicianName: 'Fake Tech',
    testDate: '2026-11-01T99:99', portLosses: losses,
  }).testDate, '2026-11-01');
  assert.equal(buildSplitterQaRecord({
    splitterType: '1:8', location: 'FAT-9', technicianName: 'Fake Tech',
    testDate: '2026-11-01T10:30:00Z', portLosses: losses,
  }).testDate, '2026-11-01');
});
test('M1 placeholder/invisible username derived', () => {
  assert.equal(derivePppoeUsername(cust({ pppoeUsername: 'N/A' })), 'cust-42');
  assert.equal(derivePppoeUsername(cust({ pppoeUsername: '\u200b\u200b' })), 'cust-42');
  assert.equal(derivePppoeUsername(cust({ pppoeUsername: 'userـ42' })), 'user42');
});
test('M2 Urdu decimal separator speed read true', () => {
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '۱۰٫۵ Mbps' }), 10.5);
  assert.equal(formatRateLimitMbps('۱۰٫۵'), '10.5M');
  assert.equal(resolvePackageSpeedMbps({ packageSpeed: '۱٬۰۰۰ Mbps' }), null);
});
test('M3 slash Waada and boost dates protect/read', () => {
  assert.equal(hasFutureWaada({ promiseDate: '2027/01/01' }, '2026-12-19'), true);
  assert.ok(buildSpeedBoostSnippet(cust(), {
    boostMbps: 10, durationDays: 7,
    startDate: '2026/12/19', expiryDate: '2026/12/26',
  }).includes('max-limit=10M/10M'));
});
test('M4 gone variants never locked, negation kept', () => {
  const r = buildDefaulterLockScript([
    cust({ deleted: 'true' }),
    cust({ id: 'c-2', pppoeUsername: 'user43', status: 'cancelled.' }),
    cust({ id: 'c-3', pppoeUsername: 'user44', deleted: 'false' }),
  ], { todayStr: '2026-12-19' });
  assert.equal(r.locked.length, 1);
  assert.equal(r.locked[0].id, 'c-3');
  assert.equal(r.skippedDeleted.length, 2);
});
test('T1 placeholder SSID reads not-set, real password kept', () => {
  const c = routerCredentialsOf({ wifiSsid: 'N/A', wifiPassword: 'fake-pw-1' });
  assert.equal(c.wifiSsid, '');
  assert.equal(c.hasWifiDetails, true);
  assert.equal(routerCredentialsOf({ wifiSsid: 'unknown.' }).hasWifiDetails, false);
});
test('T2 throwing getter drops that vault field only', () => {
  const c = routerCredentialsOf(getter(
    { wifiSsid: 'FakeNet', wifiPassword: 'fake-pw-1', routerAdminPort: 8080 },
    'wifiPassword',
  ));
  assert.equal(c.wifiSsid, 'FakeNet');
  assert.equal(c.wifiPassword, '');
  assert.equal(c.routerAdminPort, 8080);
});
test('T3 gone variants get no Wi-Fi draft, negation kept', () => {
  const base = { wifiSsid: 'FakeNet', wifiPassword: 'fake-pw-1', phone: '03001234567' };
  assert.equal(buildWifiDetailsWhatsAppDraft({ ...base, deleted: 'true' }), null);
  assert.equal(resolveWifiWhatsAppAction({ ...base, status: 'cancelled.' }).type, 'unavailable');
  assert.ok(buildWifiDetailsWhatsAppDraft({ ...base, deleted: 'false' }));
});
