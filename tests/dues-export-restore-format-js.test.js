import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExportVerificationChecklist, normalizeExportVerificationChecklistList, validExportVerificationDay, foldExportVerificationResult, exportVerificationVerdict, exportVerificationCsv } from '../export-verification.js';
import { normalizeRestoreVerification, normalizeRestoreVerificationList, validRestoreVerificationDay, findRestoreVerification, removeRestoreVerification, restoreVerificationCsv } from '../restore-verification.js';
import { normalizeExportFormatVersion, recordExportFormatVersion, stampExportFormat, normalizeExportFormatStamp, validExportFormatVersionDay, exportFormatVersionCsv } from '../export-format-version.js';

const base = { id: 'EVC-1', exportRef: 'EXP-1', expectedCount: 100, foundCount: 100, dateFrom: '2026-11-01', dateTo: '2026-11-05', checker: 'Owner', result: 'match' };
const note = (id, o = {}) => ({ id, restoreDate: '2026-11-05', source: 'Shop USB 1', countsBefore: { customers: 100, bills: 120, payments: 95 }, countsAfter: { customers: 100, bills: 120, payments: 95 }, verifier: 'Saad', verified: true, ...o });
const fnote = (id, o = {}) => ({ id, format: 'Customer list CSV', version: 'v3', fields: ['id', 'name', 'balance'], dateAdopted: '2026-11-05', supersededVersions: ['v2'], ...o });

test('export verification refuses placeholder id, reference, and checker', () => {
  assert.equal(normalizeExportVerificationChecklist({ ...base, checker: 'N/A' }), null);
  assert.equal(normalizeExportVerificationChecklist({ ...base, exportRef: 'not set' }), null);
  assert.equal(normalizeExportVerificationChecklist({ ...base, id: '-' }), null);
});
test('export verification folds Urdu-digit and comma counts', () => {
  const clean = normalizeExportVerificationChecklist({ ...base, expectedCount: '١٠٠', foundCount: '1,000' });
  assert.equal(clean.expectedCount, 100);
  assert.equal(clean.foundCount, 1000);
});
test('export verification folds Urdu-digit dates', () => {
  assert.equal(normalizeExportVerificationChecklist({ ...base, dateFrom: '٢٠٢٦-١١-٠١', dateTo: '٢٠٢٦-١١-٠٥' }).dateFrom, '2026-11-01');
});
test('export verification refuses year zero and unsafe counts', () => {
  assert.equal(validExportVerificationDay('0000-01-01'), false);
  assert.equal(normalizeExportVerificationChecklist({ ...base, expectedCount: '9'.repeat(400) }), null);
  assert.equal(normalizeExportVerificationChecklist({ ...base, expectedCount: true }), null);
  assert.equal(normalizeExportVerificationChecklist({ ...base, expectedCount: '0x10' }), null);
});
test('export verification counts exact duplicate content once', () => {
  assert.equal(normalizeExportVerificationChecklistList([base, { ...base, id: 'EVC-9' }]).length, 1);
});
test('export verification csv guards formulas and carriage returns', () => {
  const csv = exportVerificationCsv([{ ...base, checker: '=SUM(A1:A9)', exportRef: '+EXP\rX' }]);
  assert.ok(csv.includes("'=SUM"));
  assert.ok(csv.includes("'+EXP"));
  assert.equal(csv.includes('\r'), false);
});
test('export verification folds verified and failed results', () => {
  assert.equal(foldExportVerificationResult('verified'), 'match');
  assert.equal(foldExportVerificationResult('failed'), 'mismatch');
  assert.equal(exportVerificationVerdict({ ...base, result: 'verified', foundCount: 99 }), 'mismatch');
  assert.equal(foldExportVerificationResult('not checked'), 'unchecked');
});
test('restore verification folds verified spellings, false stays unverified', () => {
  assert.equal(normalizeRestoreVerification(note('RVN-1', { verified: 'true' })).verified, true);
  assert.equal(normalizeRestoreVerification(note('RVN-1', { verified: 'yes' })).verified, true);
  assert.equal(normalizeRestoreVerification(note('RVN-1', { verified: 'false' })).verified, false);
});
test('restore verification refuses placeholder id, source, and verifier', () => {
  assert.equal(normalizeRestoreVerification(note('RVN-1', { source: 'unknown' })), null);
  assert.equal(normalizeRestoreVerification(note('N/A')), null);
  assert.equal(normalizeRestoreVerification(note('RVN-1', { verifier: '-' })), null);
});
test('restore verification folds Urdu-digit and comma counts', () => {
  const clean = normalizeRestoreVerification(note('RVN-1', { countsBefore: { customers: '١٠٠', bills: '1,200', payments: 95 } }));
  assert.equal(clean.countsBefore.customers, 100);
  assert.equal(clean.countsBefore.bills, 1200);
});
test('restore verification folds Urdu-digit date and refuses year zero', () => {
  assert.equal(normalizeRestoreVerification(note('RVN-1', { restoreDate: '٢٠٢٦-١١-٠٥' })).restoreDate, '2026-11-05');
  assert.equal(validRestoreVerificationDay('0000-06-01'), false);
});
test('restore verification counts exact duplicate content once', () => {
  assert.equal(normalizeRestoreVerificationList([note('RVN-1'), note('RVN-9')]).length, 1);
});
test('restore verification csv guards formulas and carriage returns', () => {
  const csv = restoreVerificationCsv([note('RVN-1', { source: '@SUM(1)', verifier: '-cmd\rx' })]);
  assert.ok(csv.includes("'@SUM"));
  assert.ok(csv.includes("'-cmd"));
  assert.equal(csv.includes('\r'), false);
});
test('restore verification id lookup trims spaces', () => {
  assert.equal(findRestoreVerification([note('RVN-1')], '  RVN-1 ').id, 'RVN-1');
  assert.equal(removeRestoreVerification([note('RVN-1')], ' RVN-1').length, 0);
});
test('export format version refuses placeholder format, version, and fields', () => {
  assert.equal(normalizeExportFormatVersion(fnote('EFV-1', { format: 'N/A' })), null);
  assert.equal(normalizeExportFormatVersion(fnote('EFV-1', { version: 'unknown' })), null);
  assert.equal(normalizeExportFormatVersion(fnote('EFV-1', { fields: ['N/A', '-'] })), null);
});
test('export format version treats version case as the same version', () => {
  const known = [fnote('EFV-1')];
  assert.equal(recordExportFormatVersion(known, fnote('EFV-9', { version: 'V3' })).length, 1);
  assert.equal(stampExportFormat([], known, { id: 'EFS-1', exportRef: 'a.csv', format: 'Customer list CSV', version: 'V3', date: '2026-11-05' }).length, 1);
});
test('export format version collapses field case variants', () => {
  assert.deepEqual(normalizeExportFormatVersion(fnote('EFV-1', { fields: ['Name', 'name', 'NAME', 'balance'] })).fields, ['Name', 'balance']);
});
test('export format version folds Urdu-digit date and refuses year zero', () => {
  assert.equal(normalizeExportFormatVersion(fnote('EFV-1', { dateAdopted: '٢٠٢٦-١١-٠٥' })).dateAdopted, '2026-11-05');
  assert.equal(validExportFormatVersionDay('0000-01-01'), false);
});
test('export format version csv guards formulas and carriage returns', () => {
  const csv = exportFormatVersionCsv([fnote('EFV-1', { format: '=SUM(A1)', fields: ['id\rx', 'name'] })]);
  assert.ok(csv.includes("'=SUM"));
  assert.equal(csv.includes('\r'), false);
});
test('export format stamp refuses case-variant duplicate export and placeholder reference', () => {
  const known = [fnote('EFV-1')];
  const first = stampExportFormat([], known, { id: 'EFS-1', exportRef: 'A.csv', format: 'Customer list CSV', version: 'v3', date: '2026-11-05' });
  assert.equal(stampExportFormat(first, known, { id: 'EFS-2', exportRef: 'a.csv', format: 'Customer list CSV', version: 'v3', date: '2026-11-05' }).length, 1);
  assert.equal(normalizeExportFormatStamp({ id: 'EFS-3', exportRef: 'N/A', format: 'Customer list CSV', version: 'v3', date: '2026-11-05' }), null);
});
