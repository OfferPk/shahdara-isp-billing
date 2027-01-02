// Chief No.2+14 (2027-01-02): backup health detail nishan — date, real
// size, aggregate customer count, 7-day red mark. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BACKUP_HEALTH_STALE_RED_MS, backupHealthDetail, backupTextByteSize,
  createBackupHealthRecord, recordBackupHealthExport, shareBackupOffDevice
} from '../backup-health.js';

const NOW = new Date('2027-01-02T10:00:00.000Z');
const daysAgo = d => new Date(NOW.getTime() - d * 86400000).toISOString();
const fakeState = n => ({ customers: Array.from({ length: n }, (_, i) => ({ id: `fake-${i}`, bills: [{ payments: [{}] }] })) });

test('record carries aggregate customer count and real byte size, no names', () => {
  const text = JSON.stringify({ note: 'اردو' });
  const rec = createBackupHealthRecord(fakeState(3), NOW, { backupText: text });
  assert.equal(rec.customerCountAtExport, 3);
  assert.equal(rec.sizeBytes, new TextEncoder().encode(text).length);
  assert.equal(rec.paymentCountAtExport, 3);
  assert.deepEqual(Object.keys(rec).sort(), ['customerCountAtExport', 'lastExportAt', 'paymentCountAtExport', 'sizeBytes']);
  assert.equal(backupTextByteSize(''), null);
  assert.equal(createBackupHealthRecord(fakeState(1), NOW).sizeBytes, null);
  assert.equal(createBackupHealthRecord(fakeState(1), NOW, { sizeBytes: -5 }).sizeBytes, null);
});

test('never backed up is red and honest', () => {
  const d = backupHealthDetail({ record: { lastExportAt: null }, currentCustomerCount: 9, now: NOW });
  assert.equal(d.state, 'never'); assert.equal(d.isRed, true);
  assert.equal(d.ageDays, null); assert.equal(d.sizeBytes, null); assert.equal(d.customerCount, null);
});

test('7-day boundary: 6d23h warning not red, exactly 7d red', () => {
  const almost = backupHealthDetail({ record: { lastExportAt: new Date(NOW - BACKUP_HEALTH_STALE_RED_MS + 3600000).toISOString(), sizeBytes: 2048, customerCountAtExport: 5 }, currentCustomerCount: 8, now: NOW });
  assert.equal(almost.state, 'old'); assert.equal(almost.isRed, false); assert.equal(almost.warning, true);
  assert.equal(almost.customersAddedSince, 3);
  const exact = backupHealthDetail({ record: { lastExportAt: daysAgo(7), sizeBytes: 2048, customerCountAtExport: 5 }, now: NOW });
  assert.equal(exact.state, 'stale7'); assert.equal(exact.isRed, true); assert.equal(exact.ageDays, 7);
  const nine = backupHealthDetail({ record: { lastExportAt: daysAgo(9) }, now: NOW });
  assert.equal(nine.isRed, true); assert.equal(nine.ageDays, 9);
});

test('fresh and aging states; old record missing size/count stays null', () => {
  assert.equal(backupHealthDetail({ record: { lastExportAt: daysAgo(0) }, now: NOW }).state, 'fresh');
  const aging = backupHealthDetail({ record: { lastExportAt: daysAgo(2) }, now: NOW });
  assert.equal(aging.state, 'aging'); assert.equal(aging.sizeBytes, null); assert.equal(aging.customerCount, null);
  assert.equal(aging.customersAddedSince, null);
});

test('future stamp beyond a day is red, small skew is fresh', () => {
  assert.equal(backupHealthDetail({ record: { lastExportAt: daysAgo(-3) }, now: NOW }).state, 'future');
  assert.equal(backupHealthDetail({ record: { lastExportAt: new Date(NOW.getTime() + 3600000).toISOString() }, now: NOW }).state, 'fresh');
});

test('share flow stamps size+count; cancelled share stamps nothing', async () => {
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: k => store.get(k) ?? null };
  const text = '{"fake":true}';
  const ok = await shareBackupOffDevice({ backupText: text, filename: 'f.json', state: fakeState(2), storage, shareFile: async () => ({ method: 'share' }), now: NOW });
  assert.equal(ok.healthRecord.customerCountAtExport, 2);
  assert.equal(ok.healthRecord.sizeBytes, text.length);
  const store2 = new Map();
  const no = await shareBackupOffDevice({ backupText: text, filename: 'f.json', state: fakeState(2), storage: { setItem: (k, v) => store2.set(k, v) }, shareFile: async () => ({ method: 'cancelled' }), now: NOW });
  assert.equal(no.healthRecord, null); assert.equal(store2.size, 0);
  const rec = recordBackupHealthExport(storage, fakeState(4), NOW, { backupText: text });
  assert.equal(rec.customerCountAtExport, 4);
});

test('wiring: panel in backup section, one derivation, real text on every export path', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="backupHealthDetail"/);
  assert.match(html, /id="backupHealthDetailDate"/);
  assert.match(app, /renderBackupHealthDetail\(record\)/);
  assert.match(app, /backupHealthDetailStatusText\(backupHealthDetailModel\(record\)\)/);
  assert.equal((app.match(/recordOffDeviceBackupExport\(backupText\)/g) || []).length, 3);
  assert.equal((app.match(/recordOffDeviceBackupExport\(encrypted\)/g) || []).length, 3);
  assert.doesNotMatch(app, /recordOffDeviceBackupExport\(\);/);
  // null size must never render as an invented "0 bytes"
  assert.match(app, /bytes === null \|\| bytes === undefined/);
});

test('i18n parity for detail keys EN+UR', () => {
  const nav = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');
  for (const key of ['bkup_detail_title', 'bkup_detail_never', 'bkup_detail_future', 'bkup_detail_stale7', 'bkup_detail_old', 'bkup_detail_aging', 'bkup_detail_fresh', 'bkup_detail_date', 'bkup_detail_size', 'bkup_detail_customers', 'bkup_detail_age', 'bkup_detail_not_recorded', 'bkup_detail_added', 'bkup_detail_age_days', 'bkup_detail_age_today']) {
    assert.equal((nav.match(new RegExp(`${key}:`, 'g')) || []).length, 2, key);
  }
});
