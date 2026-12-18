import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditActionLabel, validAuditDate, validAuditTimestamp,
  normalizeAuditEntry, normalizeAuditLog, appendAuditEntry,
  filterAuditEntries, auditSummary, auditSummaryText,
  auditHtml, auditCsv, auditFilename,
} from '../audit-log.js';

const e = (o = {}) => ({
  id: 'audit-1', timestamp: '2026-11-03T10:15:00.000Z',
  action: 'customer_archived', recordRef: 'cust-1',
  customerId: 'cust-1', customerName: 'Fake Customer',
  detail: 'Fake detail.', by: 'Fake Worker', ...o,
});

test('1 Urdu-digit date/timestamp/filter folded, year 0000 refused', () => {
  assert.equal(validAuditDate('۲۰۲۶-۱۱-۰۳'), true);
  assert.equal(validAuditDate('0000-11-03'), false);
  assert.equal(validAuditTimestamp('۲۰۲۶-۱۱-۰۳T۱۰:۱۵:۰۰Z'), true);
  const row = normalizeAuditEntry(e({ timestamp: '۲۰۲۶-۱۱-۰۳T۱۰:۱۵:۰۰Z' }));
  assert.equal(row.date, '2026-11-03'); assert.equal(row.time, '10:15');
  assert.equal(normalizeAuditEntry(e({ timestamp: '0000-11-03T10:15' })), null);
  assert.deepEqual(filterAuditEntries([e()], { date: '۲۰۲۶-۱۱-۰۳' }).map((r) => r.id), ['audit-1']);
});

test('2 numeric id/record/customer/name/detail/by kept, bool/object refused', () => {
  const row = normalizeAuditEntry(e({ id: 0, recordRef: 123, customerId: 0, customerName: 456, detail: 0, by: 789 }));
  assert.equal(row.id, '0'); assert.equal(row.recordRef, '123');
  assert.equal(row.customerId, '0'); assert.equal(row.customerName, '456');
  assert.equal(row.detail, '0'); assert.equal(row.by, '789');
  for (const o of [{ id: true }, { recordRef: {} }, { customerId: [] }, { customerName: true }, { detail: {} }, { by: false }]) {
    assert.equal(normalizeAuditEntry(e(o)), null, JSON.stringify(o));
  }
  assert.equal(normalizeAuditEntry(e({ by: null, detail: undefined })).by, '');
});

test('3 action separator/case/label variants canonical, unknown refused', () => {
  for (const a of ['Customer Archived', 'customer-archived', 'CUSTOMER_ARCHIVED', ' customer  archived ']) {
    assert.equal(normalizeAuditEntry(e({ action: a })).action, 'customer_archived', a);
  }
  assert.equal(normalizeAuditEntry(e({ action: 'Manual bakaya added' })).action, 'manual_baqaya_added');
  assert.equal(auditActionLabel('payment-recorded'), 'Payment recorded');
  assert.equal(normalizeAuditEntry(e({ action: 'bill deleted' })), null);
  assert.deepEqual(filterAuditEntries([e()], { action: 'Customer Archived' }).length, 1);
  assert.deepEqual(filterAuditEntries([e()], { action: 'bill deleted' }), []);
});

test('4 timestamp offset and lowercase t/z accepted, bad offset refused', () => {
  const row = normalizeAuditEntry(e({ timestamp: '2026-11-03t10:15:00+05:00' }));
  assert.equal(row.date, '2026-11-03'); assert.equal(row.time, '10:15');
  assert.equal(row.timestamp, '2026-11-03T10:15:00+05:00');
  assert.equal(validAuditTimestamp('2026-11-03T10:15:00z'), true);
  assert.equal(validAuditTimestamp('2026-11-03T10:15:00+99:99'), false);
  assert.equal(validAuditTimestamp('2026-11-03T10:15:00+14:01'), false);
  assert.equal(validAuditTimestamp('2026-11-03 10:15'), false);
});

test('5 exact retry same id counted once, same-id re-mark kept', () => {
  const list = normalizeAuditLog([e(), e({ id: ' AUDIT-\u200b1 ' })]);
  assert.equal(list.length, 1);
  assert.equal(appendAuditEntry([e()], e()).length, 1);
  assert.equal(auditSummary([e(), e()]).total, 1);
  // Field-visit writer id is audit-<millis>-<customer>: a same-ms
  // re-mark shares the id but is a second action, never erased.
  const remark = e({ action: 'field_visit', detail: 'Refused.' });
  const first = e({ action: 'field_visit', detail: 'Not home.' });
  assert.equal(normalizeAuditLog([first, remark]).length, 2);
  assert.equal(appendAuditEntry([first], remark).length, 2);
});

test('6 exact duplicate content different id counted once', () => {
  const dup = e({ id: 'audit-2', customerName: ' fake   CUSTOMER ', detail: 'fake detail.', by: 'FAKE worker' });
  assert.equal(normalizeAuditLog([e(), dup]).length, 1);
  assert.equal(appendAuditEntry([e()], dup).length, 1);
  assert.match(auditSummaryText(auditSummary([e(), dup])), /^1 action logged/);
  assert.equal(auditCsv([e(), dup]).split('\n').length, 2);
});

test('7 valid append normalizes and dedupes raw stored base', () => {
  const base = [e({ recordRef: ' cust-1 ', detail: ' Fake detail. ' }), e({ id: 'bad', action: 'nope' }), e()];
  const next = appendAuditEntry(base, e({ id: 'audit-9', action: 'customer_unarchived', timestamp: '2026-11-04T09:00:00Z' }));
  assert.deepEqual(next.map((r) => r.id), ['audit-1', 'audit-9']);
  assert.equal(next[0].recordRef, 'cust-1');
  assert.equal(base.length, 3);
});

test('8 filter by customerId and recordRef folds, not whole log', () => {
  const log = [e(), e({ id: 'audit-2', customerId: 0, recordRef: 'cust-2', customerName: 'Other' })];
  assert.deepEqual(filterAuditEntries(log, { customerId: ' CUST-1 ' }).map((r) => r.id), ['audit-1']);
  assert.deepEqual(filterAuditEntries(log, { customerId: 0 }).map((r) => r.id), ['audit-2']);
  assert.deepEqual(filterAuditEntries(log, { recordRef: 'CUST-2' }).map((r) => r.id), ['audit-2']);
  assert.deepEqual(filterAuditEntries(log, { customerId: 'cust-99' }), []);
});

test('9 reversed range swapped, datetime filter date extracted', () => {
  const log = [e(), e({ id: 'audit-2', timestamp: '2026-11-05T09:00:00Z', detail: 'Later.' })];
  assert.deepEqual(
    filterAuditEntries(log, { fromDate: '2026-11-05', toDate: '2026-11-03' }).map((r) => r.id),
    ['audit-1', 'audit-2']);
  assert.deepEqual(filterAuditEntries(log, { date: '2026-11-05T23:59:00Z' }).map((r) => r.id), ['audit-2']);
});

test('10 CSV formula cells defused', () => {
  const csv = auditCsv([e({ recordRef: '=cmd', detail: '+cmd', by: '@cmd' })]);
  assert.ok(csv.includes('"\'=cmd')); assert.ok(csv.includes('"\' +cmd"'.replace(' ', '')));
  assert.ok(csv.includes('"\'@cmd"'));
  assert.equal(csv.split('\n').length, 2);
});

test('11 CSV CR/newline forge stays one row per entry', () => {
  const csv = auditCsv([e({ detail: 'Fake\r\nForged, "row"', customerName: 'Fake\nCustomer' })]);
  assert.equal(csv.split('\n').length, 2);
  assert.ok(!csv.includes('\r'));
  assert.ok(csv.includes('Fake Forged'));
});

test('12 newline/bidi/ZWSP forge cleaned, ZWNJ preserved, quote escaped', () => {
  const row = normalizeAuditEntry(e({
    customerName: "O'Brien\nFake\u202eName", detail: 'x\r\ny\u2066z\u200b', by: 'A\ufeffB',
  }));
  assert.equal(row.customerName, "O'Brien FakeName");
  assert.equal(row.detail, 'x yz'); assert.equal(row.by, 'AB');
  assert.ok(auditHtml([row]).includes('O&#39;Brien'));
  assert.equal(normalizeAuditEntry(e({ customerName: 'Fake\u200cCustomer' })).customerName, 'Fake\u200cCustomer');
});

test('13 phone Urdu digits in detail/record/by folded to ASCII', () => {
  const row = normalizeAuditEntry(e({
    recordRef: 'cust-۱۲۳', detail: 'Call ۰۳۰۰-۱۲۳۴۵۶۷', by: 'Worker ۴۵۶',
  }));
  assert.equal(row.recordRef, 'cust-123');
  assert.equal(row.detail, 'Call 0300-1234567');
  assert.equal(row.by, 'Worker 456');
});

test('14 summary text garbage summary sanitized, no crash or NaN', () => {
  assert.equal(auditSummaryText({ total: 2 }), '2 actions logged');
  assert.equal(auditSummaryText({ total: 'x', byAction: { customer_archived: '۲', payment_recorded: -3, waada_set: NaN } }),
    '2 actions logged — Customer archived: 2');
  assert.equal(auditSummaryText({ total: 99, byAction: { customer_archived: 1 } }),
    '1 action logged — Customer archived: 1');
  assert.equal(auditSummaryText(null), 'No operator actions logged yet.');
});

test('15 stored log chronological, same instant natural id order', () => {
  const log = [
    e({ id: 'audit-10', timestamp: '2026-11-03T10:15:00Z', detail: 'Ten.' }),
    e({ id: 'audit-2', timestamp: '2026-11-03T10:15:00Z', detail: 'Two.' }),
    e({ id: 'audit-1', timestamp: '2026-11-02T09:00:00Z', detail: 'First.' }),
  ];
  assert.deepEqual(normalizeAuditLog(log).map((r) => r.id), ['audit-1', 'audit-2', 'audit-10']);
  assert.deepEqual(filterAuditEntries(log, {}).map((r) => r.id), ['audit-1', 'audit-2', 'audit-10']);
});

test('16 placeholder operator/name/detail treated missing, archived trail retained', () => {
  const row = normalizeAuditEntry(e({
    customerName: 'null', detail: '-', by: 'Not recorded',
    archived: true, optOut: 'yes', status: 'archived', deleted: true,
  }));
  assert.equal(row.customerName, ''); assert.equal(row.detail, ''); assert.equal(row.by, '');
  assert.equal(row.action, 'customer_archived');
  assert.ok(auditHtml([row]).includes('Not recorded'));
  assert.equal(auditSummary([row, e({ id: 'audit-2', action: 'customer_unarchived', timestamp: '2026-11-04T09:00:00Z' })]).total, 2);
});

test('17 HTML and CSV carry customer name and id identity', () => {
  const html = auditHtml([e()]);
  assert.ok(html.includes('Fake Customer')); assert.ok(html.includes('cust-1'));
  const noName = auditHtml([e({ customerName: '', recordRef: 'pay-9' })]);
  assert.ok(noName.includes('pay-9')); assert.ok(noName.includes('cust-1'));
  const csv = auditCsv([e({ recordRef: 'pay-9' })]);
  assert.ok(csv.split('\n')[1].includes('Fake Customer'));
  assert.ok(csv.split('\n')[1].includes('cust-1'));
});

test('18 filename dated variant folds Urdu date, invalid defaults', () => {
  assert.equal(auditFilename(), 'operator-audit-log.csv');
  assert.equal(auditFilename('2026-11-03'), 'operator-audit-log-2026-11-03.csv');
  assert.equal(auditFilename('۲۰۲۶-۱۱-۰۳'), 'operator-audit-log-2026-11-03.csv');
  assert.equal(auditFilename('junk'), 'operator-audit-log.csv');
});

test('19 internal spacing/tabs/ZWSP in id and text collapsed', () => {
  const row = normalizeAuditEntry(e({
    id: ' audit-\u200b1 ', customerName: '  Fake\t\tCustomer  ',
    detail: 'Fake   detail.', by: ' Fake   Worker ',
  }));
  assert.equal(row.id, 'audit-1');
  assert.equal(row.customerName, 'Fake Customer');
  assert.equal(row.detail, 'Fake detail.'); assert.equal(row.by, 'Fake Worker');
});

test('20 append out-of-order entry lands chronological, not last', () => {
  const later = e({ id: 'audit-9', timestamp: '2026-11-05T09:00:00Z', detail: 'Later.' });
  const earlier = e({ id: 'audit-8', timestamp: '2026-11-01T09:00:00Z', detail: 'Earlier.' });
  assert.deepEqual(appendAuditEntry([later], earlier).map((r) => r.id), ['audit-8', 'audit-9']);
  assert.deepEqual(filterAuditEntries([later, earlier], {}).map((r) => r.detail), ['Earlier.', 'Later.']);
});
