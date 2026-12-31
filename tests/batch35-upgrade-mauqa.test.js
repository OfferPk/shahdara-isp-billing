// Batch35 (Chief idea): package upgrade mauqa list — speed shikayat /
// zyada devices nishan, auto price/message nahi. Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isManyDevicesText, countManyDevicesSignals, buildUpsellCandidates } from '../upsell-optimizer.js';
import { buildUpgradeMauqa, upgradeMauqaHtml } from '../upgrade-mauqa.js';
import { TRANSLATIONS } from '../nav-language.js';

const cust = (o = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Test Customer', mohalla: 'Test Mohalla',
  serviceStatus: 'active', archived: false, isFreeConnection: false,
  packageSpeed: '5Mbps / 200GB', monthlySellingAmount: 2000, bills: [], incidents: [], ...o,
});

test('devices text: Roman/English/Urdu nishan, sirf device lafz kaafi nahi', () => {
  assert.equal(isManyDevicesText('ghar mein mobile zyada hain, speed slow'), true);
  assert.equal(isManyDevicesText('too many devices connected'), true);
  assert.equal(isManyDevicesText('bohat users hain'), true);
  assert.equal(isManyDevicesText('ڈیوائس بہت زیادہ ہیں'), true);
  assert.equal(isManyDevicesText('router device kharab hai'), false);
  assert.equal(isManyDevicesText('speed slow hai'), false);
  assert.equal(isManyDevicesText(''), false);
});

test('devices gintee: teen ledger, duplicate record ek dafa', () => {
  const counts = countManyDevicesSignals(cust(), {
    complaints: [
      { id: 'r1', customerId: 'c1', issueCategory: 'mobile zyada', resolutionNote: '' },
      { id: 'r1', customerId: 'c1', issueCategory: 'mobile zyada', resolutionNote: '' },
      { id: 'r2', customerId: 'other', issueCategory: 'mobile zyada', resolutionNote: '' },
    ],
    tickets: [{ id: 't1', customerId: 'c1', customFault: 'too many devices', note: '' }],
  });
  assert.equal(counts.total, 2);
  assert.equal(counts.register, 1);
  assert.equal(counts.tickets, 1);
});

test('devices-only candidate mauqa mein aata hai, archived nahi', () => {
  const state = { customers: [cust(), cust({ id: 'c2', customerNumber: 2, archived: true })] };
  const tickets = [
    { id: 't1', customerId: 'c1', customFault: 'devices zyada hain', note: '' },
    { id: 't2', customerId: 'c2', customFault: 'devices zyada hain', note: '' },
  ];
  const candidates = buildUpsellCandidates(state, { complaints: [], tickets }, new Date('2027-01-01T12:00:00+05:00'));
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].manyDevicesSignals, 1);
  assert.ok(candidates[0].reasons.includes('devices'));
  const view = buildUpgradeMauqa(candidates);
  assert.equal(view.summary.total, 1);
  assert.equal(view.summary.withDevices, 1);
  const html = upgradeMauqaHtml(view);
  assert.match(html, /Test Customer/);
  assert.match(html, /Many-devices signals: 1/);
  // auto price/message nahi: rakam, wa.me, offer button ghayab
  assert.doesNotMatch(html, /wa\.me|Rs|PKR|Send offer/);
  assert.match(html, /no price and no message/);
});

test('mauqa khaali imaandari se, duplicate candidate ek row', () => {
  assert.match(upgradeMauqaHtml(buildUpgradeMauqa([])), /No upgrade opportunity/);
  const dup = { customerId: 'c1', customerName: 'Test', currentLabel: '5Mbps / 200GB', slowSpeedComplaints: 1, manyDevicesSignals: 0, onTimeStreak: 0 };
  assert.equal(buildUpgradeMauqa([dup, dup]).rows.length, 1);
});

test('wiring/i18n: analytics section, 9 keys parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderUpgradeMauqa\(\)/);
  assert.match(app, /upgradeMauqaSection/);
  assert.match(app, /data-mauqa-customer/);
  for (const key of ['mauqa_heading', 'mauqa_summary', 'mauqa_empty', 'mauqa_note', 'mauqa_package', 'mauqa_complaints', 'mauqa_devices', 'mauqa_ontime', 'mauqa_not_recorded']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
