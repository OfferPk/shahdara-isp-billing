// Packages list tests — pattern-fake only, no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PACKAGES_ORDER, buildPackagesModel, computePackagesLayout,
  parsePackagePrice, sanitizePackagePriceOverrides,
  packagePricesForBackup, mergePackagePricesFromBackup,
  packagesSharePlan, packagesSectionHtml, PACKAGES_PAYMENT_LINE
} from '../packages-list.js';
import { BILL_PACKAGES } from '../package-catalog.js';

const EXPECTED = [
  ['3mbps-100gb', 3, '100 GB', 1000, ''],
  ['3mbps-300gb', 3, '300 GB', 1600, ''],
  ['5mbps-150gb', 5, '150 GB', 1500, ''],
  ['5mbps-200gb', 5, '200 GB', 2000, ''],
  ['5mbps-500gb', 5, '500 GB', 2500, ''],
  ['15mbps-unlimited', 15, 'Unlimited', 3000, 'Best Value'],
  ['29mbps-unlimited', 29, 'Unlimited', 3999, 'New Package']
];

test('exact 7 packages, Chief order, prices, badges', () => {
  const model = buildPackagesModel();
  assert.equal(model.rows.length, 7);
  assert.deepEqual(model.rows.map((r) => [r.id, r.speedMbps, r.dataLabel, r.price, r.badge]), EXPECTED);
  assert.deepEqual(PACKAGES_ORDER, EXPECTED.map((r) => r[0]));
});

test('payment line exact, no country code prefix', () => {
  assert.equal(PACKAGES_PAYMENT_LINE, 'Easypaisa / JazzCash: 0305-5669955 — Aqib Ejaz');
  assert.ok(!PACKAGES_PAYMENT_LINE.includes('+92'));
  const layout = computePackagesLayout(buildPackagesModel());
  const texts = layout.commands.filter((c) => c.type === 'text').map((c) => c.text).join(' ');
  assert.ok(texts.includes('0305-5669955') && texts.includes('Aqib Ejaz'));
  assert.ok(!texts.includes('+92'));
});

test('layout: 1600 HD, 7 rows inside bounds, both badges once', () => {
  const layout = computePackagesLayout(buildPackagesModel());
  assert.equal(layout.width, 1600);
  for (const c of layout.commands) {
    if (c.x !== undefined) assert.ok(c.x >= 0 && c.x <= layout.designWidth, JSON.stringify(c));
    if (c.y !== undefined) assert.ok(c.y >= 0 && c.y <= layout.designHeight, JSON.stringify(c));
  }
  const pills = layout.commands.filter((c) => c.type === 'pill').map((c) => c.text);
  assert.deepEqual(pills, ['Best Value', 'New Package']);
});

test('price parse: Urdu digits, commas ok; bad values rejected', () => {
  assert.deepEqual(parsePackagePrice('۱٬۶۰۰'), { ok: true, price: 1600 });
  assert.deepEqual(parsePackagePrice('1,600'), { ok: true, price: 1600 });
  assert.equal(parsePackagePrice('').ok, false);
  assert.equal(parsePackagePrice('-5').ok, false);
  assert.equal(parsePackagePrice('0').ok, false);
  assert.equal(parsePackagePrice('1500.50').ok, false);
  assert.equal(parsePackagePrice('100000').ok, false);
  assert.equal(parsePackagePrice('abc').ok, false);
});

test('edit changes model+layout only; catalogue untouched; badge stays', () => {
  const before = BILL_PACKAGES.map((p) => p.price);
  const model = buildPackagesModel({ '15mbps-unlimited': 3200 });
  const row = model.rows.find((r) => r.id === '15mbps-unlimited');
  assert.equal(row.price, 3200);
  assert.equal(row.badge, 'Best Value');
  assert.equal(row.edited, true);
  const texts = computePackagesLayout(model).commands
    .filter((c) => c.type === 'text').map((c) => c.text).join(' ');
  assert.ok(texts.includes('Rs 3,200'));
  assert.ok(!texts.includes('Rs 3,000'));
  assert.deepEqual(BILL_PACKAGES.map((p) => p.price), before);
});

test('sanitize drops unknown ids and catalogue-equal prices', () => {
  assert.deepEqual(
    sanitizePackagePriceOverrides({ 'nope': 5, '3mbps-100gb': 1000, '3mbps-300gb': 1700 }),
    { '3mbps-300gb': 1700 });
  assert.deepEqual(sanitizePackagePriceOverrides(null), {});
  assert.deepEqual(sanitizePackagePriceOverrides([1, 2]), {});
});

test('backup slice only when edited; old backup without slice merges clean', () => {
  assert.equal(packagePricesForBackup({}), undefined);
  assert.deepEqual(packagePricesForBackup({ '5mbps-150gb': 1550 }), { '5mbps-150gb': 1550 });
  const old = mergePackagePricesFromBackup({ '5mbps-150gb': 1550 }, undefined);
  assert.deepEqual(old.overrides, { '5mbps-150gb': 1550 });
  assert.deepEqual(old.conflicts, []);
});

test('backup restore never crushes a local edit; conflicts reported', () => {
  const merged = mergePackagePricesFromBackup(
    { '5mbps-150gb': 1550 },
    { '5mbps-150gb': 1600, '3mbps-100gb': 1100, 'unknown-id': 9 });
  assert.equal(merged.overrides['5mbps-150gb'], 1550);
  assert.equal(merged.overrides['3mbps-100gb'], 1100);
  assert.deepEqual(merged.conflicts, ['5mbps-150gb']);
  assert.deepEqual(merged.skipped, ['unknown-id']);
});

test('share plan: chosen pattern-fake customer vs general', () => {
  const fake = { name: 'Namuna Gahak', phone: '0300-0000000' };
  const chosen = packagesSharePlan(fake);
  assert.equal(chosen.mode, 'customer');
  assert.equal(chosen.chatUrl, 'https://wa.me/923000000000');
  assert.equal(packagesSharePlan(null).mode, 'general');
  assert.equal(packagesSharePlan({ archived: true, phone: '0300-0000000' }).mode, 'general');
  assert.equal(packagesSharePlan({ phone: '123' }).mode, 'general');
});

test('section html: Urdu RTL + English LTR, 44px targets, 16px inputs', () => {
  const ur = packagesSectionHtml(buildPackagesModel({}, { lang: 'ur' }));
  const en = packagesSectionHtml(buildPackagesModel({}, { lang: 'en' }));
  assert.ok(ur.includes('dir="rtl"') && ur.includes('پیکیجز کی فہرست'));
  assert.ok(en.includes('dir="ltr"') && en.includes('Packages List'));
  assert.ok(ur.includes('min-height:44px') && ur.includes('font-size:16px'));
  assert.ok(ur.includes('Best Value') && ur.includes('New Package'));
  assert.ok(!ur.includes('+92'));
});

test('source pins: double-tap guard, stale render dropped, zero deletion seams', () => {
  const src = readFileSync(new URL('../packages-list.js', import.meta.url), 'utf8');
  assert.ok(src.includes('if (sharing) return'));
  assert.ok(src.includes('gen === generation'));
  assert.ok(src.includes("sisp_package_prices_v1"));
  assert.ok(!src.replace(/^\s*\/\/.*$/gm,'').includes('bill-reminder')) ;
});

// --- Draft ki 7 kharabiyan, band saboot (2026-12-22) ---
import { savePackagePriceOverrides, loadPackagePriceOverrides } from '../packages-list.js';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';

test('fix1: no bill-reminder dependency in running code; inverse catches a real join', () => {
  const src = readFileSync(new URL('../packages-list.js', import.meta.url), 'utf8');
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!codeOnly.includes('bill-reminder'));
  assert.ok((codeOnly + "\nimport x from './bill-reminder.js';").includes('bill-reminder'));
});

test('fix3: save tells the truth when storage is missing or throws', () => {
  assert.equal(savePackagePriceOverrides({ '3mbps-100gb': 1100 }, null), false);
  assert.equal(savePackagePriceOverrides({ '3mbps-100gb': 1100 }, {}), false);
  const throwing = { setItem() { throw new Error('full'); }, removeItem() { throw new Error('full'); }, getItem: () => null };
  assert.equal(savePackagePriceOverrides({ '3mbps-100gb': 1100 }, throwing), false);
  const mem = new Map();
  const ok = { setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k), getItem: (k) => mem.get(k) ?? null };
  assert.equal(savePackagePriceOverrides({ '3mbps-100gb': 1100 }, ok), true);
  assert.deepEqual(loadPackagePriceOverrides(ok), { '3mbps-100gb': 1100 });
  const src = readFileSync(new URL('../packages-list.js', import.meta.url), 'utf8');
  assert.ok(src.includes('Price could not be saved; previous price kept'));
  assert.ok(!src.includes('active now but could not be saved'));
});

test('fix5: invalid backup prices are skipped, never false conflicts', () => {
  for (const bad of ['abc', 100000, 0, -5, 1500.5]) {
    const m = mergePackagePricesFromBackup({ '5mbps-150gb': 1550 }, { '5mbps-150gb': bad });
    assert.deepEqual(m.conflicts, [], String(bad));
    assert.deepEqual(m.skipped, ['5mbps-150gb'], String(bad));
    assert.equal(m.overrides['5mbps-150gb'], 1550);
  }
  const real = mergePackagePricesFromBackup({ '5mbps-150gb': 1550 }, { '5mbps-150gb': 1600 });
  assert.deepEqual(real.conflicts, ['5mbps-150gb']);
});

test('fix6+7: undo button on screen (disabled state kept), empty-box hint both languages', () => {
  const off = packagesSectionHtml(buildPackagesModel({}, { lang: 'ur' }), packagesSharePlan(), { canUndo: false });
  assert.ok(off.includes('data-pkg-undo') && off.includes('disabled'));
  assert.ok(off.includes('پچھلی قیمتیں واپس'));
  assert.ok(off.includes('خانہ خالی چھوڑنے سے قیمت نہیں بدلے گی'));
  const on = packagesSectionHtml(buildPackagesModel({}, { lang: 'en' }), packagesSharePlan(), { canUndo: true });
  assert.ok(on.includes('data-pkg-undo') && !on.includes('data-pkg-undo disabled'));
  assert.ok(on.includes('Undo last price change'));
  assert.ok(on.includes('Leaving a price box empty does not change the price'));
});

test('fix2+4+7 source pins: same-tap typed price, cancel vs failure, empty keeps price', () => {
  const src = readFileSync(new URL('../packages-list.js', import.meta.url), 'utf8');
  assert.ok(src.includes('Same-tap pending edit'));
  assert.ok(src.includes("err?.name === 'AbortError'"));
  assert.ok(src.includes('failure: fallback exactly once'));
  assert.ok(src.includes('Box is empty; previous price kept'));
  assert.ok(!src.includes("parsed.error === 'empty') {\n            const next"));
});

test('backup join: edited prices travel in settings.packagePrices and restore merges safely', () => {
  const state = createInitialState();
  const plain = JSON.parse(createJsonBackup(state, new Date('2026-12-22T23:00:00Z'), {}));
  assert.equal(plain.settings?.packagePrices, undefined);
  const withPrices = createJsonBackup(state, new Date('2026-12-22T23:00:00Z'),
    { packagePrices: { '15mbps-unlimited': 3200, '3mbps-100gb': 1000 } });
  assert.deepEqual(JSON.parse(withPrices).settings.packagePrices, { '15mbps-unlimited': 3200 });
  const preview = previewJsonBackupMerge(createInitialState(), withPrices, { currentPackagePrices: {} });
  assert.deepEqual(preview.packagePrices, { '15mbps-unlimited': 3200 });
  assert.equal(preview.counts.packagePricesRestored, 1);
  const clash = previewJsonBackupMerge(createInitialState(), withPrices,
    { currentPackagePrices: { '15mbps-unlimited': 3100 } });
  assert.equal(clash.packagePrices, null);
  assert.equal(clash.counts.packagePricesConflicts, 1);
  const oldPreview = previewJsonBackupMerge(createInitialState(),
    createJsonBackup(state, new Date('2026-12-22T23:00:00Z'), {}), { currentPackagePrices: { '3mbps-100gb': 1100 } });
  assert.equal(oldPreview.packagePrices, null);
  assert.equal(oldPreview.counts.packagePricesRestored, 0);
});

test('app join pins: nav entry, sheet opener, backup apply', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(app.includes('injectPackagesEntries') && app.includes('data-open-packages'));
  assert.ok(app.includes('openPackagesSheet'));
  assert.ok(app.includes('packagePrices: loadPackagePriceOverrides()'));
  assert.ok(app.includes('savePackagePriceOverrides(pendingBackupPreview.packagePrices)'));
});
