/**
 * dues-reissue-js-batch.test.js — Dues List bill-reissue and
 * bill-format-version JS batch (20 fixes). Pattern-fake data only.
 * Pins from plan216 / plan228 stay: a reissue is a copy mark, never
 * a new charge or amount; one version record per version, one
 * stamp per bill; unknown-version stamps stay flagged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validReissueDate, normalizeBillReissue, normalizeBillReissueList,
  findBillReissue, recordBillReissue, removeBillReissue,
  billReissuesSorted, billReissuesForCustomer, billReissueSummaryText,
  reissueCopyText, billReissueHtml, billReissueCsv,
} from '../bill-reissue.js';
import {
  validFormatDate, normalizeFormatVersionList, normalizeBillFormatStampList,
  formatVersionsSorted, billFormatStampsSorted, findFormatVersion,
  recordFormatVersion, removeFormatVersion, stampBillFormat,
  removeBillFormatStamp, flaggedBillFormatStamps, billFormatStampText,
  buildFormatVersionSummary, formatVersionEntryHtml, formatVersionCsv,
} from '../bill-format-version.js';

const note = (o = {}) => ({
  id: 'BR-1', customer: 'Fake Ahmed', originalBillRef: 'BILL-1',
  reissueDate: '2026-11-05', reason: 'Lost copy', reissuedBy: 'Fake Saad', ...o,
});
const ver = (o = {}) => ({
  id: 'FV-1', version: '2', dateEffective: '2026-10-01',
  description: 'Bigger total box', ...o,
});
const stamp = (o = {}) => ({
  id: 'BS-1', billRef: 'B-101', version: '2', dateStamped: '2026-10-12', ...o,
});

test('1 reissue text guards: numeric ids kept, bool/object refused, bidi/newline stripped', () => {
  const clean = normalizeBillReissue(note({ id: 101, customer: 202, originalBillRef: 303 }));
  assert.deepEqual([clean.id, clean.customer, clean.originalBillRef], ['101', '202', '303']);
  assert.equal(normalizeBillReissue(note({ id: true })), null);
  assert.equal(normalizeBillReissue(note({ customer: { name: 'x' } })), null);
  assert.equal(normalizeBillReissue(note({ originalBillRef: ['BILL-1'] })), null);
  const forged = normalizeBillReissue(note({ customer: 'Fake\u202EAhmed\nForged', reason: 'Lost\u200B copy' }));
  assert.equal(forged.customer, 'FakeAhmed Forged');
  assert.equal(forged.reason, 'Lost copy');
});

test('2 reissue Urdu-digit date and bill ref fold to ASCII, impossible refused', () => {
  assert.equal(validReissueDate('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(validReissueDate('۲۰۲۶-۰۲-۳۰'), false);
  assert.equal(normalizeBillReissue(note({ reissueDate: '۲۰۲۶-۱۱-۰۵' })).reissueDate, '2026-11-05');
  assert.equal(normalizeBillReissue(note({ reissueDate: '2026-02-30' })), null);
  assert.match(reissueCopyText('BILL-۱۲۳', '۲۰۲۶-۱۱-۰۵'), /BILL-123, reissued on 2026-11-05/);
});

test('3 reissue fallback fields count when the primary is unusable', () => {
  const clean = normalizeBillReissue(note({
    originalBillRef: true, originalBill: 'BILL-9', reissueDate: 'garbage', date: '2026-11-06',
  }));
  assert.equal(clean.originalBillRef, 'BILL-9');
  assert.equal(clean.reissueDate, '2026-11-06');
});

test('4 reissue duplicate id case variant once; find/remove fold case and numeric', () => {
  assert.equal(normalizeBillReissueList([note(), note({ id: 'br-1', reason: 'Other' })]).length, 1);
  assert.equal(findBillReissue([note()], 'br-1').id, 'BR-1');
  assert.equal(removeBillReissue([note()], 'BR-1 ').length, 0);
  assert.equal(findBillReissue([note({ id: 101 })], 101).id, '101');
  assert.equal(removeBillReissue([note({ id: 101 })], '101').length, 0);
});

test('5 exact duplicate reissue under a fresh id counted once, replay idempotent', () => {
  assert.equal(normalizeBillReissueList([note(), note({ id: 'BR-2' })]).length, 1);
  assert.equal(recordBillReissue([note()], note({ id: 'BR-9' })).length, 1);
  assert.equal(recordBillReissue([note()], note({ id: 'BR-9', reason: 'Damaged' })).length, 2);
});

test('6 archived/cancelled reissue retired from list, summary, and CSV', () => {
  const list = [note({ archived: true }), note({ id: 'BR-2', status: 'cancelled' }),
    note({ id: 'BR-3', archived: 'yes', originalBillRef: 'BILL-3' })];
  assert.deepEqual(normalizeBillReissueList(list), []);
  assert.equal(billReissueSummaryText(list), 'No bill reissues recorded.');
  assert.equal(billReissueCsv(list).split('\n').length, 1);
});

test('7 summary customer case variant is one customer; bool query leaks nothing', () => {
  assert.equal(
    billReissueSummaryText([note(), note({ id: 'BR-2', customer: 'fake ahmed', originalBillRef: 'BILL-2' })]),
    '2 bill reissues recorded for 1 customer.');
  assert.deepEqual(billReissuesForCustomer([note()], true), []);
  assert.deepEqual(billReissuesForCustomer([note()], {}), []);
  assert.equal(billReissuesForCustomer([note({ customer: 'CUST-۱۲۳' })], '123').length, 1);
  assert.equal(billReissuesForCustomer([note()], '').length, 1);
});

test('8 reissue CSV formula defused and CR quoted; HTML single quote escaped', () => {
  const csv = billReissueCsv([note({ customer: '=2+2', reason: '@SUM(A1)' })]);
  assert.match(csv, /'=2\+2/);
  assert.match(csv, /'@SUM/);
  assert.match(billReissueHtml(note({ reason: "it's <b>" })), /it&#39;s &lt;b&gt;/);
});

test('9 format text guards: numeric kept, bool/object/array refused, bidi stripped', () => {
  assert.equal(normalizeFormatVersionList([ver({ id: 101, version: 2 })])[0].id, '101');
  assert.equal(normalizeBillFormatStampList([stamp({ id: 201, billRef: 101, version: 2 })])[0].billRef, '101');
  assert.deepEqual(normalizeFormatVersionList([ver({ version: true })]), []);
  assert.deepEqual(normalizeFormatVersionList([Object.assign([], ver())]), []);
  assert.deepEqual(normalizeBillFormatStampList([Object.assign([], stamp())]), []);
  assert.equal(normalizeFormatVersionList([ver({ description: 'Big\nForged\u202E' })])[0].description, 'Big Forged');
});

test('10 format Urdu-digit dates and version fold to ASCII, impossible refused', () => {
  assert.equal(validFormatDate('۲۰۲۶-۱۰-۰۱'), true);
  assert.equal(validFormatDate(' 2026-10-01 '), true);
  assert.equal(validFormatDate('۲۰۲۶-۰۲-۳۰'), false);
  const clean = normalizeFormatVersionList([ver({ version: '۲', dateEffective: '۲۰۲۶-۱۰-۰۱' })])[0];
  assert.deepEqual([clean.version, clean.dateEffective], ['2', '2026-10-01']);
  assert.equal(normalizeBillFormatStampList([stamp({ dateStamped: '۲۰۲۶-۱۰-۱۲' })])[0].dateStamped, '2026-10-12');
});

test('11 version spelling variants are one version; hex/exponent/bool refused', () => {
  const list = [ver(), ver({ id: 'FV-2', version: 'v2' }), ver({ id: 'FV-3', version: '02' }),
    ver({ id: 'FV-4', version: '۲' }), ver({ id: 'FV-5', version: 2 })];
  assert.equal(normalizeFormatVersionList(list).length, 1);
  assert.equal(recordFormatVersion([ver()], ver({ id: 'FV-9', version: 'V2' })), null);
  assert.deepEqual(normalizeFormatVersionList([ver({ version: '0x2' })]), []);
  assert.deepEqual(normalizeFormatVersionList([ver({ version: '2e0' })]), []);
  assert.deepEqual(normalizeFormatVersionList([ver({ version: '-2' })]), []);
});

test('12 format duplicate id case variant once; find/remove fold and numeric', () => {
  assert.equal(normalizeFormatVersionList([ver(), ver({ id: 'fv-1', version: '3' })]).length, 1);
  assert.equal(findFormatVersion([ver()], 2).id, 'FV-1');
  assert.equal(findFormatVersion([ver()], 'v02').id, 'FV-1');
  assert.equal(findFormatVersion([ver()], true), null);
  assert.equal(removeFormatVersion([ver()], 'fv-1').length, 0);
});

test('13 stamp duplicate bill case variant is one stamp; remove folds', () => {
  assert.equal(normalizeBillFormatStampList([stamp(), stamp({ id: 'BS-2', billRef: 'b-101', version: '3' })]).length, 1);
  assert.equal(stampBillFormat([stamp()], stamp({ id: 'BS-9', billRef: 'B-101 ' })), null);
  assert.equal(removeBillFormatStamp([stamp()], 'bs-1').length, 0);
  assert.equal(removeBillFormatStamp([stamp({ id: 201 })], 201).length, 0);
});

test('14 archived version/stamp retired; stamp of a retired version is flagged', () => {
  assert.deepEqual(normalizeFormatVersionList([ver({ archived: true })]), []);
  assert.deepEqual(normalizeBillFormatStampList([stamp({ status: 'cancelled' })]), []);
  assert.deepEqual(buildFormatVersionSummary([ver({ archived: true })], [stamp()]),
    { versions: 0, billsStamped: 1, flaggedBills: 1 });
});

test('15 stamp version spelling variant matches its record, not flagged', () => {
  assert.deepEqual(flaggedBillFormatStamps([stamp({ version: 'v2' })], [ver()]), []);
  assert.equal(billFormatStampText(stamp({ version: '۰۲' }), [ver()]),
    'Bill B-101 uses format version 2 (effective 2026-10-01).');
});

test('16 stamp dated before its format became effective is flagged', () => {
  const early = stamp({ dateStamped: '2026-09-01' });
  assert.equal(flaggedBillFormatStamps([early], [ver()]).length, 1);
  assert.match(billFormatStampText(early, [ver()]), /before that format became effective 2026-10-01 — flagged/);
  assert.deepEqual(flaggedBillFormatStamps([stamp()], [ver()]), []);
});

test('17 format CSV formula defused; HTML single quote escaped', () => {
  const csv = formatVersionCsv([ver({ description: '=2+2' })], [stamp({ billRef: '@B-1' })]);
  assert.match(csv, /'=2\+2/);
  assert.match(csv, /'@B-1/);
  assert.match(formatVersionEntryHtml(ver({ description: "it's" })), /it&#39;s/);
});

test('18 numeric-aware sort: version 2 before 10, bill B-2 before B-10', () => {
  assert.deepEqual(
    formatVersionsSorted([ver({ id: 'FV-10', version: '10' }), ver({ id: 'FV-2', version: '2' })]).map((v) => v.version),
    ['2', '10']);
  assert.deepEqual(
    billFormatStampsSorted([stamp({ id: 'BS-10', billRef: 'B-10' }), stamp({ id: 'BS-2', billRef: 'B-2' })]).map((s) => s.billRef),
    ['B-2', 'B-10']);
});

test('19 summary counts case/spelling duplicates once', () => {
  const versions = [ver(), ver({ id: 'fv-1', version: '3' }), ver({ id: 'FV-9', version: 'v2' })];
  const stamps = [stamp(), stamp({ id: 'BS-2', billRef: 'b-101', version: '9' })];
  assert.deepEqual(buildFormatVersionSummary(versions, stamps),
    { versions: 1, billsStamped: 1, flaggedBills: 0 });
});

test('20 corrupt rows ignored and reissue sort is numeric-aware', () => {
  assert.equal(normalizeBillReissueList([note(), 'x', null, 42, []]).length, 1);
  assert.equal(normalizeFormatVersionList([ver(), 'x', null, 42]).length, 1);
  const sorted = billReissuesSorted([
    note({ id: 'BR-10', originalBillRef: 'BILL-10' }),
    note({ id: 'BR-2', originalBillRef: 'BILL-2' }),
  ]);
  assert.deepEqual(sorted.map((n) => n.originalBillRef), ['BILL-2', 'BILL-10']);
});
