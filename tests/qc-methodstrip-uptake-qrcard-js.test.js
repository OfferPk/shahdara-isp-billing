import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMethodStrip, methodStripSectionHtml, renderMethodStrip } from '../dashboard-method-strip.js';
import {
  normalizePackageUptakeRow, validPackageUptakeDate, packageUptakeTotal,
  packageUptakeFor, packageUptakeCsv, packageUptakeText,
} from '../package-uptake.js';
import {
  KHATA_APP_URL, buildKhataDeepLink, parseCustomerDeepLink,
  resolveDeepLinkCustomer, resolveQrBaseUrl, buildKhataCardModel,
  buildKhataCardPrintHtml,
} from '../qr-card.js';

// QC method-strip / package-uptake / QR-card JS batch (20 fixes).
// Pattern-fake data only.
const REF = new Date('2026-11-08T12:00:00Z');
const stateWith = (payments) => ({
  customers: [{
    id: 'cust-fake1', name: 'Fake One',
    bills: [{ id: 'b1', month: '2026-11', dueAmount: 5000, status: 'pending', dueDate: '2026-11-08', payments }],
  }],
});
const row = { mohalla: 'Mohalla North', package: '5 Mbps', customer: 'Fake A', date: '2026-11-02', moved: true };

test('1 method strip: Infinity receipt amount is skipped, total stays finite', () => {
  const s = calculateMethodStrip(stateWith([{ id: 'p1', date: '2026-11-08', amount: Infinity, method: 'Cash' }]), REF);
  assert.equal(s.totalCents, 0);
  assert.equal(s.totalCount, 0);
});

test('2 method strip: bidi-wrapped method folds to its own group, not other', () => {
  const s = calculateMethodStrip(stateWith([{ id: 'p1', date: '2026-11-08', amount: 100, method: '\u202aJazzCash\u202c' }]), REF);
  assert.equal(s.methods.find((m) => m.group === 'jazzcash').amountCents, 10000);
});

test('3 method strip: duplicate receipt id is counted once', () => {
  const s = calculateMethodStrip(stateWith([
    { id: 'p1', date: '2026-11-08', amount: 100, method: 'Cash' },
    { id: 'p1', date: '2026-11-08', amount: 100, method: 'Cash' },
  ]), REF);
  assert.equal(s.totalCents, 10000);
  assert.equal(s.totalCount, 1);
});

test('4 method strip html: damaged summary shows no negative PKR or object label', () => {
  const html = methodStripSectionHtml({
    methods: [
      { group: 'cash', label: 'Cash', amountCents: -50000, count: 2 },
      { group: 'other', label: { x: 1 }, amountCents: 100, count: '2' },
    ],
  });
  assert.equal(/PKR -|\[object/.test(html), false);
});

test('5 method strip render: damaged totals clamp to zero', () => {
  const els = {};
  renderMethodStrip(
    { getElementById: (id) => (els[id] ??= { textContent: '', innerHTML: '', hidden: false }) },
    { totalCents: -100, totalCount: -2, methods: [] },
  );
  assert.equal(els.dmsMethodTotal.textContent, 'PKR 0');
  assert.ok(els.dmsMethodLine.textContent.startsWith('0 '));
});

test('6 package uptake: placeholder mohalla/package/customer rows are refused', () => {
  assert.equal(normalizePackageUptakeRow({ ...row, mohalla: 'N/A' }), null);
  assert.equal(normalizePackageUptakeRow({ ...row, package: 'Not set' }), null);
  assert.equal(normalizePackageUptakeRow({ ...row, customer: '-' }), null);
});

test('7 package uptake: Urdu and fullwidth digit dates fold to ISO', () => {
  assert.equal(validPackageUptakeDate('۲۰۲۶-۱۱-۰۲'), true);
  assert.equal(normalizePackageUptakeRow({ ...row, date: '２０２６-１１-０２' }).date, '2026-11-02');
});

test('8 package uptake: moved Urdu/fullwidth digit spellings fold', () => {
  assert.equal(normalizePackageUptakeRow({ ...row, moved: '۱' }).moved, true);
  assert.equal(normalizePackageUptakeRow({ ...row, moved: '０' }).moved, false);
});

test('9 package uptake: exact duplicate row does not double count', () => {
  const up = packageUptakeTotal([row, { ...row }], '5 Mbps', '2026-11-01', '2026-11-30');
  assert.equal(up.offered, 1);
  assert.equal(up.moved, 1);
});

test('10 package uptake: double-space mohalla/package land in the same bucket', () => {
  const up = packageUptakeFor(
    [{ ...row, mohalla: 'Mohalla  North', package: '5  Mbps' }],
    '5 Mbps', 'Mohalla North', '2026-11-01', '2026-11-30',
  );
  assert.equal(up.offered, 1);
});

test('11 package uptake csv: formula guard, CR quoting, null row skipped', () => {
  const csv = packageUptakeCsv([
    { package: '=cmd', mohalla: '+Fake\rTown', from: '2026-11-01', to: '2026-11-30', offered: 1, moved: 1, uptake: 1 },
    null,
  ]);
  assert.ok(csv.includes("'=cmd"));
  assert.equal(csv.includes('\n=cmd'), false);
});

test('12 package uptake text: damaged uptake shows no undefined or moved over offered', () => {
  const txt = packageUptakeText({
    hasUptake: 'false', offered: 1, moved: 5, uptake: 5,
    mohalla: undefined, package: '5 Mbps', from: '2026-11-01', to: '2026-11-30',
  });
  assert.equal(/undefined/.test(txt), false);
  assert.equal(txt.includes('5 moved'), false);
});

test('13 qr card: placeholder or boolean customer id makes no deep link or card', () => {
  assert.equal(buildKhataDeepLink('N/A'), null);
  assert.equal(buildKhataDeepLink(true), null);
  assert.equal(buildKhataCardModel({ id: 'not set', name: 'Fake' }), null);
});

test('14 qr card: resolve folds Urdu and fullwidth customer numbers', () => {
  const customers = [{ id: 'cust-42', customerNumber: 42 }];
  assert.equal(resolveDeepLinkCustomer(customers, '۴۲').id, 'cust-42');
  assert.equal(resolveDeepLinkCustomer(customers, 'cust-４２').id, 'cust-42');
});

test('15 qr card: javascript base falls back canonical and PAY action folds', () => {
  assert.ok(buildKhataDeepLink('cust-1', { baseUrl: 'javascript:alert(1)' }).startsWith(KHATA_APP_URL));
  assert.ok(buildKhataDeepLink('cust-1', { action: 'PAY' }).includes('action=pay'));
  assert.equal(parseCustomerDeepLink('?customer=cust-1&action=PAY').action, 'pay');
});

test('16 qr card: placeholder customer in deep link parses to null', () => {
  assert.equal(parseCustomerDeepLink('?customer=N%2FA&action=pay'), null);
});

test('17 qr card rate: boolean is not 1, blank is not 0, Urdu/comma fold, negative null', () => {
  assert.equal(buildKhataCardModel({ id: 'c1', monthlySellingAmount: true }).monthlyPackageRate, null);
  assert.equal(buildKhataCardModel({ id: 'c1', monthlySellingAmount: ' ' }).monthlyPackageRate, null);
  assert.equal(buildKhataCardModel({ id: 'c1', monthlySellingAmount: '۱۵۰۰' }).monthlyPackageRate, 1500);
  assert.equal(buildKhataCardModel({ id: 'c1', monthlySellingAmount: '1,500' }).monthlyPackageRate, 1500);
  assert.equal(buildKhataCardModel({ id: 'c1', monthlySellingAmount: -500 }).monthlyPackageRate, null);
});

test('18 qr card model: placeholder name/area/speed and damaged shops cleaned', () => {
  const m = buildKhataCardModel(
    { id: 'c1', name: 'N/A', mohalla: 'Not set', zone: '-', packageSpeed: 'N/A', customerNumber: '۴۲' },
    { shops: ['Fake Shop', '', 'N/A', 'Fake Shop', { x: 1 }, null] },
  );
  assert.equal(m.customerName, 'Unnamed customer');
  assert.equal(m.areaZone, '');
  assert.equal(m.packageSpeed, '');
  assert.equal(m.connectionLabel, '#42');
  assert.deepEqual(m.shops, ['Fake Shop']);
});

test('19 qr print: damaged rate, qr src, link and labels print clean', () => {
  const html = buildKhataCardPrintHtml(
    {
      ispName: 'Shahdara ISP', customerName: 'Fake', connectionLabel: '#1',
      monthlyPackageRate: NaN, packageSpeed: '', shops: ['Fake Shop'],
      areaZone: '', deepLink: 'javascript:alert(1)',
    },
    'javascript:alert(2)',
    { cardSub: { x: 1 } },
  );
  assert.equal(/NaN|javascript:|\[object/.test(html), false);
});

test('20 qr base: localhost subdomain and 0.0.0.0 stay canonical', () => {
  assert.equal(resolveQrBaseUrl('http://app.localhost:8080/index.html'), KHATA_APP_URL);
  assert.equal(resolveQrBaseUrl('http://0.0.0.0:8080/index.html'), KHATA_APP_URL);
});
