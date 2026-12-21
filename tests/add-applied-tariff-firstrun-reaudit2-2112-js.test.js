/**
 * add-applied-tariff-firstrun-reaudit2-2112-js.test.js — Add Customer
 * applied-price/bulk-tariff-updater/first-run re-audit 2 (Slot 4,
 * 2026-12-21 21:12 PKT). 20 probe-verified fixes: compound placeholder,
 * extended invisible, bracket paste, snake_case backup fields,
 * wrapper/single-object lists, dot/month-name dates, history backup
 * shapes, absurd fee ceiling and bracket count/shortcut forms.
 * Stored spelling/schema/counters untouched; canonical keys only.
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAppliedPrice, normalizeAppliedPrice, normalizeAppliedPriceList,
  validAppliedDate
} from '../applied-price.js';
import {
  buildTariffNoticeText, listTariffMatches, nextTariffMonth,
  tariffEffectiveMonth, tariffMonthLabel, validateTariffNewRate
} from '../bulk-tariff-updater.js';
import {
  businessSetupChecklist, emptyBusinessHtml, isFreshBusiness,
  manifestShortcutAlignment, sanitizeBusinessName, shortcutActionFromUrl,
  validateOwnerPhone
} from '../first-run.js';

const REF = new Date('2026-10-15T12:00:00+05:00');
const PKG = '5mbps-200gb';
const cust = (o = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern Fake', phone: '03001234567',
  mohalla: 'Pattern Mohalla', serviceStatus: 'active', archived: false,
  isFreeConnection: false, packageSpeed: '5Mbps / 200GB',
  monthlySellingAmount: 2000, bills: [], ...o
});
const rec = (o = {}) => ({
  id: 'a1', customerId: 'c1', billId: 'b1', packageKey: '5mbps-200gb',
  packageLabel: '5Mbps / 200GB', priceApplied: 2000,
  effectiveDate: '2026-10-01', billDate: '2026-10', ...o
});

test('1 compound placeholder applied ids/label are no record', () => {
  assert.equal(normalizeAppliedPrice(rec({ id: 'unknown / n/a' })), null);
  assert.equal(normalizeAppliedPrice(rec({ customerId: 'n/a - none' })), null);
  assert.equal(normalizeAppliedPrice(rec({ packageLabel: 'unknown / none' })).packageLabel, '');
});

test('2 extended invisible applied fields clean, placeholder refused', () => {
  assert.equal(normalizeAppliedPrice(rec({ id: 'unk\u034Fnown' })), null);
  const r = normalizeAppliedPrice(rec({ customerId: 'c\u061D1', billId: 'b\uFE0F1', packageKey: '5mbps\u034F-200gb' }));
  assert.deepEqual([r.customerId, r.billId, r.packageKey], ['c1', 'b1', '5mbps-200gb']);
});

test('3 bracket paste applied record unwraps', () => {
  const r = normalizeAppliedPrice(rec({
    id: '[a1]', customerId: '(c1)', billId: '{b1}',
    packageLabel: '[5Mbps / 200GB]', priceApplied: '[2,000]',
    effectiveDate: '[2026-10-01]', billDate: '[2026-10]'
  }));
  assert.deepEqual([r.id, r.customerId, r.billId, r.packageLabel, r.priceApplied, r.effectiveDate, r.billDate],
    ['a1', 'c1', 'b1', '5Mbps / 200GB', 2000, '2026-10-01', '2026-10-01']);
});

test('4 snake_case applied backup fields read', () => {
  const r = normalizeAppliedPrice({
    id: 'a9', customer_id: 'c9', bill_id: 'b9', package_key: '5mbps-200gb',
    package_label: '5Mbps / 200GB', price_applied: '2,000',
    effective_date: '2026-10-01', bill_date: '2026-10'
  });
  assert.deepEqual([r.customerId, r.billId, r.priceApplied, r.effectiveDate],
    ['c9', 'b9', 2000, '2026-10-01']);
});

test('5 wrapper and single-object applied lists read', () => {
  assert.equal(normalizeAppliedPriceList({ items: [rec()] }).length, 1);
  assert.equal(normalizeAppliedPriceList({ data: rec() }).length, 1);
  assert.equal(normalizeAppliedPriceList(rec()).length, 1);
  assert.deepEqual(normalizeAppliedPriceList(null), []);
});

test('6 dot applied dates normalize, strict valid stays strict', () => {
  const r = normalizeAppliedPrice(rec({ effectiveDate: '2026.10.01', billDate: '2026.10' }));
  assert.deepEqual([r.effectiveDate, r.billDate], ['2026-10-01', '2026-10-01']);
  assert.equal(validAppliedDate('2026.10.01'), false);
});

test('7 history backup shapes still check the applied price', () => {
  const check = checkAppliedPrice(rec(), {
    items: [{ package_key: '5mbps-200gb', amount: '[2,000] rupees', effective_date: '2026.09.01' }]
  });
  assert.equal(check.status, 'matches');
  assert.equal(check.expected, 2000);
});

test('8 compound placeholder tariff id/notice never leak', () => {
  assert.equal(listTariffMatches({ customers: [cust({ id: 'unknown / n/a' })] }, { packageId: PKG }).rows.length, 0);
  const text = buildTariffNoticeText({ name: 'unknown / none', packageLabel: 'n/a - tbd', oldRate: 2000, newRate: 2200, effectiveMonth: '2026-11' });
  assert.ok(text.startsWith('Assalam o Alaikum! '));
  assert.ok(!/unknown|none|tbd/i.test(text));
});

test('9 extended invisible tariff flags/status read', () => {
  assert.equal(listTariffMatches({ customers: [cust({ archived: 'y\u034Fes' })] }, { packageId: PKG }).rows.length, 0);
  const free = listTariffMatches({ customers: [cust({ isFreeConnection: 'fr\uFE0Fee' })] }, { packageId: PKG });
  assert.deepEqual([free.rows.length, free.freeSkipped], [0, 1]);
  assert.equal(listTariffMatches({ customers: [cust({ serviceStatus: 'act\u061Dive' })] }, { packageId: PKG }).rows.length, 1);
});

test('10 bracket tariff fee and bracket id dedupe', () => {
  assert.equal(validateTariffNewRate('[2,200] rupees', 2000), 2200);
  const { rows } = listTariffMatches(
    { customers: [cust({ id: '[9]' }), cust({ id: 9, customerNumber: 2 })] },
    { packageId: PKG });
  assert.deepEqual(rows.map((r) => r.customerId), ['9']);
});

test('11 snake_case tariff customer fields read', () => {
  const row = {
    id: 'c7', customer_number: 7, name: 'Pattern Fake', phone: '03001234567',
    mohalla: 'Pattern Mohalla', service_status: 'active', is_archived: false,
    is_free_connection: false, package_speed: '5Mbps / 200GB',
    monthly_selling_amount: 2000, bills: []
  };
  const { rows } = listTariffMatches({ customers: [row] }, { packageId: PKG });
  assert.deepEqual(rows.map((r) => [r.customerId, r.customerNumber, r.oldRate]), [['c7', 7, 2000]]);
});

test('12 wrapper tariff state and bills keep the rate lock', () => {
  assert.equal(listTariffMatches({ customers: { items: [cust()] } }, { packageId: PKG }).rows.length, 1);
  assert.equal(tariffEffectiveMonth(cust({ bills: { items: [{ bill_month: '2026-10' }] } }), REF), '2026-11');
});

test('13 dot and month-name tariff months read', () => {
  assert.equal(nextTariffMonth('2026.10'), '2026-11');
  assert.equal(nextTariffMonth('October 2026'), '2026-11');
  assert.equal(tariffMonthLabel('2026.11'), 'November 2026');
  assert.equal(tariffMonthLabel('2026-Nov'), 'November 2026');
});

test('14 absurd tariff fee refused, bracket rupees notice reads', () => {
  assert.throws(() => validateTariffNewRate(2000000, 2000), /too large|greater than zero/);
  const text = buildTariffNoticeText({ name: 'Pattern Fake', packageLabel: '5Mbps / 200GB', oldRate: '[2,000] rupees', newRate: 2200, effectiveMonth: '2026.11' });
  assert.ok(text.includes('PKR 2,000') && text.includes('November 2026'));
});

test('15 compound placeholder first-run setup is never done', () => {
  assert.equal(sanitizeBusinessName('unknown / n/a'), 'Shahdara Fiber Net');
  const list = businessSetupChecklist({
    digitalSettings: { ownerAccountTitle: 'none - tbd', ownerPhone: 'unknown / none' },
    receiptFooter: { footerText: 'n/a / unknown' }
  });
  assert.deepEqual(list.steps.map((s) => s.done), [false, false, false]);
});

test('16 extended invisible first-run name/phone/shortcut read', () => {
  assert.equal(sanitizeBusinessName('unk\u034Fnown'), 'Shahdara Fiber Net');
  assert.equal(validateOwnerPhone('0300\uFE0F1234567').valid, true);
  assert.equal(shortcutActionFromUrl('./#add\u061D-customer'), 'add-customer');
});

test('17 bracket paste first-run name/phone/footer read', () => {
  assert.equal(sanitizeBusinessName('[Pattern ISP]'), 'Pattern ISP');
  assert.deepEqual(validateOwnerPhone('[03001234567]'),
    { valid: true, normalized: '03001234567', reason: null });
  assert.equal(businessSetupChecklist({ receiptFooter: { footerText: '[Pattern footer]' } }).steps[2].done, true);
});

test('18 snake_case first-run settings read', () => {
  const list = businessSetupChecklist({
    digital_settings: { owner_account_title: 'Pattern ISP', owner_phone: '03001234567' },
    receipt_footer: { footer_text: 'Pattern footer' }
  });
  assert.deepEqual(list.steps.map((s) => s.done), [true, true, true]);
  assert.equal(isFreshBusiness({ customer_count: 0 }), true);
  assert.equal(isFreshBusiness({ customer_count: 2 }), false);
});

test('19 wrapper first-run steps and manifest shortcuts read', () => {
  const html = emptyBusinessHtml({
    businessName: 'Pattern ISP',
    checklist: { steps: { items: [{ label: 'Business name', detail: 'Pattern ISP', done: true }] } }
  });
  assert.ok(html.includes('1 of 1 steps done'));
  const aligned = manifestShortcutAlignment({
    shortcuts: { items: [{ name: 'Add Customer', url: './#add-customer' }] }
  });
  assert.equal(aligned.find((e) => e.action === 'add-customer').inManifest, true);
});

test('20 bracket fresh count, shortcut and manifest url read', () => {
  assert.equal(isFreshBusiness({ customerCount: '[0]' }), true);
  assert.equal(shortcutActionFromUrl('[./#add-customer]'), 'add-customer');
  const aligned = manifestShortcutAlignment({
    shortcuts: [{ name: 'Quick Collect (2 Taps)', url: '[./#quick-collect]' }]
  });
  const entry = aligned.find((e) => e.action === 'quick-collect');
  assert.deepEqual([entry.inManifest, entry.urlMatches], [true, true]);
});
