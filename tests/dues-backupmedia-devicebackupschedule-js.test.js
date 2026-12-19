import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../backup-media-register.js';
import * as S from '../device-backup-schedule.js';

test('media date folds Urdu digits and refuses year 0000', () => {
  assert.equal(M.validBackupMediaDay('۲۰۲۶-۱۰-۰۵'), '2026-10-05');
  assert.equal(M.validBackupMediaDay('0000-01-01'), '');
});
test('placeholder media id or label is refused', () => {
  assert.equal(M.normalizeBackupMedium({ id: 'BM-1', label: 'N/A' }), null);
  assert.equal(M.normalizeBackupMedium({ id: 'unknown', label: 'USB A' }), null);
});
test('bidi characters are stripped from media label', () => {
  assert.equal(M.normalizeBackupMedium({ id: 'BM-1', label: 'USB\u202EA' }).label, 'USB A');
});
test('duplicate media id case variant lists once', () => {
  assert.equal(M.normalizeBackupMediaList([{ id: 'BM-1', label: 'A' }, { id: ' bm-1 ', label: 'B' }]).length, 1);
});
test('backups held dedupe case variants and drop placeholders', () => {
  assert.deepEqual(M.normalizeBackupMediaBackups(['Backup-1', ' backup-1 ', 'N/A', '-']), ['Backup-1']);
});
test('retired medium receives no new backup', () => {
  assert.deepEqual(M.addBackupToMedium([{ id: 'BM-1', label: 'A', condition: 'retired', backupsHeld: [] }], 'BM-1', 'b1')[0].backupsHeld, []);
});
test('retired medium is not resurrected to good', () => {
  assert.equal(M.setBackupMediumCondition([{ id: 'BM-1', label: 'A', condition: 'retired' }], 'BM-1', 'good')[0].condition, 'retired');
});
test('unknown condition list is empty, not not-recorded media', () => {
  assert.deepEqual(M.backupMediaByCondition([{ id: 'BM-1', label: 'A' }], 'banana'), []);
});
test('media CSV guards spreadsheet formulas', () => {
  assert.equal(M.backupMediaCsv([{ id: 'BM-1', label: '=cmd', condition: 'good' }]).includes("'=cmd"), true);
});
test('placeholder type and capacity read blank', () => {
  const e = M.normalizeBackupMedium({ id: 'BM-1', label: 'A', type: 'N/A', capacity: '-' });
  assert.deepEqual([e.type, e.capacity], ['', '']);
});
test('schedule Urdu-digit last backup folds and due moves', () => {
  assert.equal(S.normalizeDeviceBackupSchedule({ id: 'D1', device: 'Laptop', frequency: 'weekly', lastBackupDate: '۲۰۲۶-۱۰-۰۵' }).nextBackupDue, '2026-10-12');
});
test('schedule year 0000 is refused', () => {
  assert.equal(S.validDeviceBackupScheduleDay('0000-01-01'), false);
});
test('placeholder device is refused', () => {
  assert.equal(S.normalizeDeviceBackupSchedule({ id: 'D1', device: 'N/A', frequency: 'weekly' }), null);
});
test('placeholder owner reads blank', () => {
  assert.equal(S.normalizeDeviceBackupSchedule({ id: 'D1', device: 'Laptop', frequency: 'weekly', owner: 'unknown' }).owner, '');
});
test('duplicate schedule id case variant lists once and find folds case', () => {
  assert.equal(S.normalizeDeviceBackupScheduleList([{ id: 'D1', device: 'A', frequency: 'weekly' }, { id: ' d1 ', device: 'B', frequency: 'daily' }]).length, 1);
  assert.equal(S.findDeviceBackupSchedule([{ id: 'D1', device: 'A', frequency: 'weekly' }], ' d1 ').id, 'D1');
});
test('frequency folds underscores and extra spaces', () => {
  assert.equal(S.foldDeviceBackupScheduleFrequency('every_day'), 'daily');
  assert.equal(S.foldDeviceBackupScheduleFrequency('every   week'), 'weekly');
});
test('overdue list folds Urdu-digit as-of day', () => {
  assert.equal(S.overdueDeviceBackupSchedules([{ id: 'D1', device: 'A', frequency: 'weekly', lastBackupDate: '2026-10-05' }], '۲۰۲۶-۱۰-۲۰').length, 1);
});
test('schedule CSV guards spreadsheet formulas', () => {
  assert.equal(S.deviceBackupScheduleCsv([{ id: 'D1', device: '=cmd', frequency: 'weekly' }]).includes("'=cmd"), true);
});
test('invalid as-of never claims on track', () => {
  assert.equal(S.deviceBackupScheduleText({ id: 'D1', device: 'A', frequency: 'weekly', lastBackupDate: '2026-10-05' }, 'junk').includes('on track'), false);
});
test('device duplicate with extra spaces lists once', () => {
  assert.equal(S.normalizeDeviceBackupScheduleList([{ id: 'D1', device: 'Main  Laptop', frequency: 'weekly' }, { id: 'D2', device: 'main laptop', frequency: 'daily' }]).length, 1);
});
