// Customers JS batch: maintenance-notice + escalation-timer +
// downtime-analytics guards (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMaintenanceNotice, normalizeMaintenanceNoticeList,
  markMaintenanceSent, maintenanceNoticeCsv,
} from '../maintenance-notice.js';
import {
  validEscalationDate, normalizeEscalation, normalizeEscalationList,
  upsertEscalation, recordEscalationStage, effectiveEscalation,
  thresholdStage, escalationCsv,
} from '../escalation-timer.js';
import {
  buildMonthlyDowntimeAnalytics, buildCustomerDowntimeSummary,
  buildPowerOutageCorrelation, primaryIssueTag,
} from '../downtime-analytics.js';

const notice = (o = {}) => ({ id: 'MN-1', workItem: 'Replace battery', expectedDate: '2026-11-10', timeWindow: '9am-12pm', mohalla: 'Main Bazar', sent: false, sentDate: '', ...o });
const rec = (o = {}) => ({ id: 'ESC-1', ticket: 'T-100', openedDate: '2026-11-01', watchDays: 3, escalatedDays: 7, stage: 'open', stageChangedDate: '2026-11-01', status: 'open', note: '', ...o });
const cmp = (o = {}) => ({ id: 'CMP-1', customerId: 'c1', customerName: 'Test Customer 11', issueCategory: 'Fiber Cut', reportedAt: '2026-10-05T10:00', resolvedAt: '2026-10-05T14:00', downtimeHours: 4, status: 'Resolved', ...o });

test('1 maintenance year 0000 refused', () => {
  assert.equal(normalizeMaintenanceNotice(notice({ expectedDate: '0000-11-10' })), null);
  assert.equal(normalizeMaintenanceNotice(notice({ sent: true, sentDate: '0000-11-09' })), null);
});
test('2 maintenance placeholder id refused, numeric id kept', () => {
  assert.equal(normalizeMaintenanceNotice(notice({ id: 'unknown' })), null);
  assert.equal(normalizeMaintenanceNotice(notice({ id: ' null ' })), null);
  assert.equal(normalizeMaintenanceNotice(notice({ id: 123 })).id, '123');
});
test('3 maintenance sent spelling folds, unsent date cleared, sentDate trimmed', () => {
  assert.equal(normalizeMaintenanceNotice(notice({ sent: ' True ', sentDate: ' 2026-11-09 ' })).sent, true);
  assert.equal(normalizeMaintenanceNotice(notice({ sent: ' True ', sentDate: ' 2026-11-09 ' })).sentDate, '2026-11-09');
  assert.equal(normalizeMaintenanceNotice(notice({ sent: 'false', sentDate: '2026-11-09' })).sentDate, '');
});
test('4 maintenance duplicate pair folds hyphen/space/Urdu digit, names collapse', () => {
  assert.equal(normalizeMaintenanceNoticeList([
    notice({ mohalla: 'Main-Bazar', workItem: 'Block 2 work' }),
    notice({ id: 'MN-2', mohalla: 'main  bazar', workItem: 'block ۲ work' }),
  ]).length, 1);
  assert.equal(normalizeMaintenanceNotice(notice({ mohalla: 'Main   Bazar' })).mohalla, 'Main Bazar');
});
test('5 maintenance CSV formula guard', () => {
  assert.ok(maintenanceNoticeCsv([notice({ workItem: '=2+2' })]).includes("'=2+2"));
  assert.ok(maintenanceNoticeCsv([notice({ mohalla: '@evil' })]).includes("'@evil"));
});
test('6 maintenance mark-sent without date keeps stored sentDate', () => {
  assert.equal(markMaintenanceSent([notice({ sent: true, sentDate: '2026-11-09' })], 'MN-1')[0].sentDate, '2026-11-09');
});
test('7 escalation year 0000 refused', () => {
  assert.equal(validEscalationDate('0000-11-01'), null);
  assert.equal(normalizeEscalation(rec({ openedDate: '0000-11-01' })), null);
});
test('8 escalation stage/status case-space fold', () => {
  assert.equal(normalizeEscalation(rec({ stage: ' Escalated ', status: ' Closed ' })).stage, 'escalated');
  assert.equal(normalizeEscalation(rec({ status: ' Closed ' })).status, 'closed');
});
test('9 escalation duplicate open ticket deduped in list and upsert', () => {
  assert.equal(normalizeEscalationList([rec(), rec({ id: 'ESC-2', ticket: 't-100' })]).length, 1);
  assert.equal(upsertEscalation([rec()], rec({ id: 'ESC-2', ticket: 'T-100 ' })).length, 1);
});
test('10 escalation stage date never before opened or previous change', () => {
  assert.equal(normalizeEscalation(rec({ stage: 'watch', stageChangedDate: '2026-10-01' })).stageChangedDate, '2026-11-01');
  assert.equal(recordEscalationStage([rec({ stage: 'watch', stageChangedDate: '2026-11-04' })], 'ESC-1', 'escalated', '2026-11-02')[0].stage, 'watch');
});
test('11 escalation Urdu-digit days accepted, absurd threshold refused', () => {
  assert.equal(normalizeEscalation(rec({ watchDays: '۳', escalatedDays: '۷' })).watchDays, 3);
  assert.equal(normalizeEscalation(rec({ escalatedDays: 99999 })), null);
});
test('12 escalation CSV formula guard and placeholder ticket refused', () => {
  assert.ok(escalationCsv([rec({ note: '=cmd' })]).includes("'=cmd"));
  assert.equal(normalizeEscalation(rec({ ticket: 'unknown' })), null);
});
test('13 escalation null record never crashes', () => {
  assert.equal(effectiveEscalation(null, '2026-11-10').stage, 'open');
  assert.equal(thresholdStage(null, '2026-11-10'), 'open');
});
test('14 downtime strict month, Urdu-digit month folds', () => {
  assert.equal(buildMonthlyDowntimeAnalytics([cmp({ reportedAt: '2026-13-05T10:00' })], '2026-13').totalComplaints, 0);
  assert.equal(buildMonthlyDowntimeAnalytics([cmp()], '۲۰۲۶-۱۰').totalComplaints, 1);
});
test('15 downtime impossible/junk reportedAt excluded', () => {
  assert.equal(buildMonthlyDowntimeAnalytics([
    cmp({ reportedAt: '2026-10-99T10:00' }),
    cmp({ id: 'CMP-2', reportedAt: '2026-10junk' }),
  ], '2026-10').totalComplaints, 0);
});
test('16 downtime unresolved stored hours contribute 0, resolved fold counts', () => {
  assert.equal(buildMonthlyDowntimeAnalytics([cmp({ status: 'Open', downtimeHours: 5 })], '2026-10').totalDowntime, 0);
  assert.equal(buildMonthlyDowntimeAnalytics([cmp({ status: ' resolved ' })], '2026-10').totalDowntime, 4);
});
test('17 downtime duplicate complaint id counts once everywhere', () => {
  assert.equal(buildMonthlyDowntimeAnalytics([cmp(), cmp()], '2026-10').totalComplaints, 1);
  assert.equal(buildCustomerDowntimeSummary([cmp(), cmp()], 'c1', '2026-10').complaintCount, 1);
  assert.equal(buildPowerOutageCorrelation({ complaints: [cmp(), cmp()], tickets: [], customers: [] }, '2026-10').closedIncidents, 1);
});
test('18 downtime category/status/preset fold', () => {
  assert.equal(buildMonthlyDowntimeAnalytics([cmp({ issueCategory: 'fiber-cut' })], '2026-10')
    .byCause.find((r) => r.category === 'Fiber Cut').incidents, 1);
  const report = buildPowerOutageCorrelation({
    complaints: [],
    tickets: [{ id: 'TK-1', customerId: 'c1', status: ' resolved ', createdAt: '2026-10-05T10:00', resolvedAt: '2026-10-05T12:00', faultPreset: 'fiber cut / splice loss' }],
    customers: [],
  }, '2026-10');
  assert.equal(report.buckets.find((b) => b.key === 'fiber').minutes, 120);
});
test('19 downtime strict hours: bool/hex never print', () => {
  assert.equal(buildMonthlyDowntimeAnalytics([
    cmp({ downtimeHours: true }),
    cmp({ id: 'CMP-2', downtimeHours: '0x10' }),
  ], '2026-10').totalDowntime, 0);
});
test('20 downtime placeholder/area customer and forged tag never rank', () => {
  const a = buildMonthlyDowntimeAnalytics([
    cmp({ customerId: 'unknown', customerName: 'unknown' }),
    cmp({ id: 'CMP-2', customerId: ' area_outage ', customerName: 'x' }),
  ], '2026-10');
  assert.equal(a.perCustomer.length, 0);
  assert.equal(a.areaOutageComplaints, 1);
  assert.equal(a.totalComplaints, 2);
  assert.equal(primaryIssueTag({ 'Fiber Cut': true, Other: 2 }), 'Other');
  assert.equal(buildMonthlyDowntimeAnalytics([
    cmp({ customerName: '  ' }),
    cmp({ id: 'CMP-2', customerName: 'Test   Customer 11', reportedAt: '2026-10-06T10:00' }),
  ], '2026-10').perCustomer[0].customerName, 'Test Customer 11');
});
