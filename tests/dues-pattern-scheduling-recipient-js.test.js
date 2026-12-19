import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../pattern-watch.js';
import * as S from '../report-scheduling-note.js';
import * as R from '../report-recipient-list.js';
// Pattern-fake data only; no real customer data.
const ev = (o = {}) => ({ date: '2026-01-05', kind: 'void', customerId: 'c1', customerName: 'Pattern Name', mohalla: 'Pattern Mohalla', by: 'Owner', ...o });
const note = (o = {}) => ({ id: 'RSN-1', reportName: 'Monthly collections', cycle: 'monthly', nextDueDate: '2026-11-15', recipients: 'Owner', owner: 'Pattern Owner', ...o });
const rec = (o = {}) => ({ id: 'RRL-1', reportName: 'Monthly collections', recipients: ['Owner'], deliveryMethod: 'in person', dateSet: '2026-11-06', ...o });

test('P1 placeholder customer name never hides the customer id', () => {
  assert.equal(P.groupPatternCounts([ev({ customerName: '-' })]).byCustomer[0].label, 'c1');
});
test('P2 later real name and mohalla replace a placeholder first row', () => {
  const g = P.groupPatternCounts([ev({ customerName: 'Unknown', mohalla: '-' }), ev()]).byCustomer[0];
  assert.equal(g.label, 'Pattern Name'); assert.equal(g.mohalla, 'Pattern Mohalla');
});
test('P3 operator spelling variants and placeholders form one group each', () => {
  const g = P.groupPatternCounts([ev({ by: 'Owner' }), ev({ by: 'owner', customerId: 'c2' }), ev({ by: '-', customerId: 'c3' }), ev({ by: '', customerId: 'c4' })]).byOperator;
  assert.equal(g.length, 2); assert.ok(g.every((x) => x.total === 2));
  assert.ok(g.some((x) => x.key === 'Owner')); assert.ok(g.some((x) => x.key === 'Not recorded'));
});
test('P4 Urdu digit event date folds to the same calendar date', () => {
  assert.equal(P.validPatternDate('۲۰۲۶-۰۱-۰۵'), true);
  assert.equal(P.normalizePatternEvents([ev({ date: '۲۰۲۶-۰۱-۰۵' })])[0].date, '2026-01-05');
});
test('P5 thresholds are type-strict, Urdu digit string still counts', () => {
  const s = P.normalizePatternSettings({ dayThreshold: true, operatorThreshold: '0x5', customerThreshold: [5] });
  assert.deepEqual(s, P.PATTERN_DEFAULTS);
  const s2 = P.normalizePatternSettings({ dayThreshold: '۵', operatorThreshold: '1e2', customerThreshold: 2.5 });
  assert.equal(s2.dayThreshold, 5); assert.equal(s2.operatorThreshold, 2); assert.equal(s2.customerThreshold, 2);
});
test('P6 review list strict counts, total reconciles, duplicate key last wins', () => {
  const rows = P.normalizeReviewList([
    { key: 'customer:c1', label: 'A', voids: true, corrections: '0x2', total: 99, threshold: -1, outcome: 'old' },
    { key: 'customer:c1', label: 'A', voids: 2, corrections: 1, total: 99, threshold: 2, outcome: 'new' },
  ]);
  assert.equal(rows.length, 1); assert.equal(rows[0].outcome, 'new');
  assert.equal(rows[0].total, 3); assert.equal(rows[0].voids, 2); assert.equal(rows[0].corrections, 1);
});
test('P7 pattern CSV formula cells are guarded', () => {
  const csv = P.patternCsv([{ dimension: 'customer', label: '=2+2', total: 3, voids: 3, corrections: 0, threshold: 2, mohalla: '@x' }]);
  assert.ok(csv.includes("'=2+2")); assert.ok(csv.includes("'@x"));
});
test('P8 null items never crash filter, html, or summary text', () => {
  assert.equal(P.filterReviewItems([null, undefined, { dimension: 'day', mohalla: 'Bani' }], { mohalla: 'Bani' }).length, 1);
  assert.ok(!P.reviewHtml([null]).includes('undefined'));
  assert.ok(!P.patternSummaryText({}).includes('undefined'));
  assert.ok(!P.patternSummaryText({}).includes('NaN'));
});
test('S1 duplicate scheduling id, any case, is kept once first-wins', () => {
  const l = S.normalizeReportSchedulingNoteList([note(), note({ id: 'rsn-1', reportName: 'Other', nextDueDate: '2026-12-15' })]);
  assert.equal(l.length, 1); assert.equal(l[0].nextDueDate, '2026-11-15');
});
test('S2 duplicate report name is refused and deduped', () => {
  assert.equal(S.recordReportSchedulingNote([note()], note({ id: 'RSN-2', reportName: 'monthly COLLECTIONS' })).length, 1);
  assert.equal(S.normalizeReportSchedulingNoteList([note(), note({ id: 'RSN-2', reportName: 'Monthly Collections' })]).length, 1);
});
test('S3 placeholder owner/report refused, placeholder recipients unset', () => {
  assert.equal(S.normalizeReportSchedulingNote(note({ owner: '-' })), null);
  assert.equal(S.normalizeReportSchedulingNote(note({ reportName: 'Unknown' })), null);
  assert.equal(S.normalizeReportSchedulingNote(note({ recipients: 'N/A' })).recipients, '');
});
test('S4 Urdu digit due, as-of, and produced dates fold', () => {
  const l = S.normalizeReportSchedulingNoteList([note({ nextDueDate: '۲۰۲۶-۱۱-۱۵' })]);
  assert.equal(l[0].nextDueDate, '2026-11-15');
  assert.equal(S.reportSchedulingNoteOverdue(l, '۲۰۲۶-۱۱-۱۶').length, 1);
  assert.equal(S.markReportSchedulingNoteProduced(l, 'RSN-1', '۲۰۲۶-۱۱-۱۵')[0].lastProducedDate, '2026-11-15');
});
test('S5 scheduling CSV formula cells are guarded', () => {
  assert.ok(S.reportSchedulingNoteCsv([note({ reportName: '=cmd', owner: '+x' })]).includes("'=cmd"));
});
test('S6 produced replay never advances the due date twice', () => {
  const l = [note({ lastProducedDate: '2026-11-15' })];
  assert.equal(S.markReportSchedulingNoteProduced(l, 'RSN-1', '2026-11-15')[0].nextDueDate, '2026-11-15');
  assert.equal(S.markReportSchedulingNoteProduced(l, 'RSN-1', '2026-11-10')[0].nextDueDate, '2026-11-15');
});
test('R1 duplicate recipient-list id or report name is kept once', () => {
  assert.equal(R.normalizeReportRecipientListList([rec(), rec({ id: 'rrl-1', reportName: 'Other' }), rec({ id: 'RRL-2', reportName: 'monthly collections' })]).length, 1);
});
test('R2 placeholder recipients are unset and flagged, placeholder report refused', () => {
  assert.equal(R.normalizeReportRecipientList(rec({ recipients: ['-', 'Unknown', 'N/A'] })).recipients.length, 0);
  assert.equal(R.normalizeReportRecipientList(rec({ reportName: '-' })), null);
});
test('R3 Urdu digit date-set folds', () => {
  assert.equal(R.normalizeReportRecipientList(rec({ dateSet: '۲۰۲۶-۱۱-۰۶' })).dateSet, '2026-11-06');
});
test('R4 semicolon and Urdu comma split recipients', () => {
  assert.deepEqual(R.normalizeReportRecipients('Owner; Accountant، Collector'), ['Owner', 'Accountant', 'Collector']);
});
test('R5 recipient CSV formula cells are guarded', () => {
  assert.ok(R.reportRecipientListCsv([rec({ reportName: '@cmd', recipients: ['=x'] })]).includes("'@cmd"));
});
test('R6 null or partial recipient item never crashes text or html', () => {
  assert.equal(R.reportRecipientListText(null), '');
  assert.equal(R.reportRecipientListHtml(null), '');
  assert.ok(R.reportRecipientListText({ reportName: 'X' }).length > 0);
  assert.ok(!R.reportRecipientListText({ reportName: 'X' }).includes('undefined'));
});
