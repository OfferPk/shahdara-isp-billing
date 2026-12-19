import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDowngradeConversationList,
  downgradeConversationCsv,
  validDowngradeConversationDate,
} from '../downgrade-conversation.js';
import {
  normalizeInactiveRecordArchive,
  normalizeInactiveRecordArchiveList,
  recordInactiveRecordArchive,
  inactiveRecordArchiveLiveRecords,
  inactiveRecordArchiveHistory,
  inactiveRecordArchiveCountsAll,
  inactiveRecordArchiveCsv,
  validInactiveRecordArchiveDay,
} from '../inactive-record-archive.js';
import {
  normalizeRetentionRule,
  normalizeRetentionRuleList,
  overdueRetentionRules,
  retentionRuleCsv,
  retentionRuleHtml,
  isStrictDate,
} from '../retention-policy.js';

// Pattern-fake fixtures only — no real customer data.
const dc = { id: 'DC-1', customer: 'Fake Customer One', date: '2026-01-15', reason: 'Rate zyada hai', outcome: 'downgraded', note: '' };
const ia = { id: 'IA-1', recordRef: 'CUST-FAKE-1', reasonInactive: 'Ghar chhod gaya', archiveDate: '2026-01-15', archiver: 'Fake Staff', retrievalRef: 'BOX-1' };
const rr = { id: 'RR-1', kind: 'Bills', keepPeriod: '5 years', archiveAction: 'Archive to box', reviewDate: '2027-01-15', note: '' };

test('Urdu/Arabic digits fold in all three dates and the overdue today', () => {
  assert.equal(normalizeDowngradeConversationList([{ ...dc, date: '۲۰۲۶-۰۱-۱۵' }])[0].date, '2026-01-15');
  assert.equal(normalizeInactiveRecordArchive({ ...ia, archiveDate: '۲۰۲۶-۰۱-۱۵' }).archiveDate, '2026-01-15');
  assert.equal(normalizeRetentionRule({ ...rr, reviewDate: '۲۰۲۷-۰۱-۱۵' }).reviewDate, '2027-01-15');
  assert.equal(overdueRetentionRules([rr], '۲۰۲۷-۰۲-۰۱').length, 1);
});

test('placeholder-as-empty refused in required fields', () => {
  assert.equal(normalizeDowngradeConversationList([{ ...dc, customer: 'not set' }]).length, 0);
  assert.equal(normalizeDowngradeConversationList([{ ...dc, reason: 'N/A' }]).length, 0);
  assert.equal(normalizeDowngradeConversationList([{ ...dc, id: '-' }]).length, 0);
  assert.equal(normalizeInactiveRecordArchive({ ...ia, recordRef: 'not set' }), null);
  assert.equal(normalizeInactiveRecordArchive({ ...ia, archiver: 'N/A' }), null);
  assert.equal(normalizeRetentionRule({ ...rr, kind: 'not set' }), null);
  assert.equal(normalizeRetentionRule({ ...rr, keepPeriod: '-' }), null);
  assert.equal(normalizeRetentionRule({ ...rr, archiveAction: 'N/A' }), null);
});

test('placeholder optional note/retrieval reference reads as empty', () => {
  assert.equal(normalizeDowngradeConversationList([{ ...dc, note: 'not set' }])[0].note, '');
  assert.equal(normalizeInactiveRecordArchive({ ...ia, retrievalRef: 'not set' }).retrievalRef, '');
  assert.equal(normalizeRetentionRule({ ...rr, note: 'N/A' }).note, '');
});

test('outcome lookup is prototype-safe', () => {
  assert.equal(normalizeDowngradeConversationList([{ ...dc, outcome: 'constructor' }])[0].outcome, 'kept package');
});

test('outcome separator spellings fold', () => {
  assert.equal(normalizeDowngradeConversationList([{ ...dc, outcome: 'Moved-Down' }])[0].outcome, 'downgraded');
});

test('CSV formula guard on all three exports', () => {
  assert.ok(!downgradeConversationCsv([{ ...dc, reason: '=2+2' }]).includes('"=2+2"'));
  assert.ok(!inactiveRecordArchiveCsv([{ ...ia, reasonInactive: '=2+2' }]).split('\n')[1].includes(',=2+2'));
  assert.ok(!retentionRuleCsv([{ ...rr, kind: '=2+2' }]).includes('"=2+2"'));
});

test('zero-width marks cannot forge a second id, ref, or kind', () => {
  assert.equal(normalizeDowngradeConversationList([dc, { ...dc, id: 'DC-1\u200b' }]).length, 1);
  assert.equal(inactiveRecordArchiveLiveRecords([ia], ['CUST-FAKE-1\u200b']).length, 0);
  assert.equal(normalizeRetentionRuleList([rr, { ...rr, id: 'RR-2', kind: 'Bills\u200b' }]).length, 1);
});

test('inactive list dedupes id and recordRef, first wins, counts reconcile', () => {
  assert.equal(normalizeInactiveRecordArchiveList([ia, { ...ia, recordRef: 'CUST-FAKE-2' }]).length, 1);
  assert.equal(normalizeInactiveRecordArchiveList([ia, { ...ia, id: 'IA-2' }]).length, 1);
  const counts = inactiveRecordArchiveCountsAll([ia, { ...ia, id: 'IA-2' }]);
  assert.equal(counts.notes, counts.archived);
});

test('unchanged archive record returns the normalised list, not raw rows', () => {
  assert.equal(recordInactiveRecordArchive([ia, { bad: 1 }], ia).length, 1);
  assert.equal(recordInactiveRecordArchive([ia, { bad: 1 }], { bad: 2 }).length, 1);
});

test('forged history rows are dropped, real history stays', () => {
  const hist = inactiveRecordArchiveHistory(ia, [{
    reference: 'CUST-FAKE-1',
    history: [
      { date: '2026-02-30', text: 'Fake forged' },
      { date: '2026-01-01', text: 'not set' },
      { date: '2026-01-02', text: 'Real fake entry' },
    ],
  }]);
  assert.equal(hist.history.length, 1);
  assert.equal(hist.history[0].text, 'Real fake entry');
});

test('year 0000 dates refused in all three modules', () => {
  assert.equal(validDowngradeConversationDate('0000-01-01'), false);
  assert.equal(validInactiveRecordArchiveDay('0000-01-01'), false);
  assert.equal(isStrictDate('0000-01-01'), false);
});

test('placeholder live reference is dropped, real refs stay live', () => {
  assert.deepEqual(inactiveRecordArchiveLiveRecords([], ['not set', 'CUST-FAKE-9']), ['CUST-FAKE-9']);
});

test('single-letter customer/archiver names refused', () => {
  assert.equal(normalizeDowngradeConversationList([{ ...dc, customer: 'A' }]).length, 0);
  assert.equal(normalizeInactiveRecordArchive({ ...ia, archiver: 'A' }), null);
});

test('retention HTML escapes single quotes', () => {
  assert.ok(!retentionRuleHtml({ ...rr, kind: "a'b" }).includes("a'b"));
});
