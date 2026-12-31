// Reminder JS2 batch: bill-reminder.js + package-reminder.js guards.
// Pattern-fake fixtures only; fake account settings throughout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildBillReminderModel, computeBillReminderLayout, renderBillReminder,
  wrapReminderText, normalizeBillReminderPhone, billReminderWhatsAppUrl,
  billReminderDueAmount, billReminderWaadaPlusDate,
  generateBillReminderPNG, shareOrDownloadBillReminder
} from '../bill-reminder.js';
import {
  buildPackageReminderModel, computePackageReminderLayout,
  renderPackageReminder, packageReminderButtonMarkup,
  generatePackageReminderPNG, shareOrDownloadPackageReminder
} from '../package-reminder.js';

const cust = (extra = {}) => ({
  id: 7, customerNumber: 7, name: 'Test Subscriber', area: 'Fake Area',
  phone: '03000000000', packageSpeed: '5Mbps', ...extra
});
const fakeSettings = {
  packageReminderAccountName: 'TEST ACCOUNT',
  packageReminderAccountNumber: '03001234567'
};
const stubCtx = (drawn = []) => ({
  font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: '',
  direction: '', globalAlpha: 1, lineCap: '',
  fillRect() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {},
  stroke() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
  arc() {}, ellipse() {}, save() {}, restore() {}, translate() {},
  rotate() {}, closePath() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  measureText(t) {
    const size = Number(this.font.match(/(\d+)px/)?.[1] || 10);
    return { width: String(t).length * size };
  },
  fillText(t, x, y, maxWidth) { drawn.push({ t, font: this.font, maxWidth }); }
});
const downloadDoc = (seen) => ({
  createElement: () => ({
    click() { seen.name = this.download; }, remove() {}
  }),
  body: { appendChild() {} }
});
const blobUrl = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };

test('1 bill model: invalid month/stage/amount/waada never crash or print junk', () => {
  const m = buildBillReminderModel(cust(), { month: null, stage: '2', amount: Infinity, waada: '2026-02-31' });
  assert.match(m.month, /^\d{4}-(0[1-9]|1[0-2])$/);
  assert.equal(m.stage, 2);
  assert.equal(m.amount, 0);
  assert.equal(m.waada, '');
  assert.match(m.dueDate, /^05\/(0[1-9]|1[0-2])\/\d{4}$/);
  assert.equal(buildBillReminderModel(cust(), { month: '2026-13' }).monthLabel.includes('13'), false);
  assert.equal(buildBillReminderModel(cust(), { waada: '2028-02-29' }).waada, '2028-02-29');
});

test('2 bill filename sanitized/capped, empty account has no dangling label', () => {
  assert.equal(
    buildBillReminderModel(cust({ customerNumber: '7/8 x' }), { month: '2026-12' }).filename,
    'Bill-Reminder-7-8-x-202612-R1.png');
  assert.ok(buildBillReminderModel(cust({ customerNumber: '9'.repeat(200) }), { month: '2026-12' }).filename.length <= 80);
  const layout = computeBillReminderLayout(buildBillReminderModel(cust({ customerNumber: '' }), { month: '2026-12' }));
  assert.ok(!layout.commands.some((c) => c.text?.includes('Account # ·')));
  assert.match(buildBillReminderModel(cust({ customerNumber: '' }), { month: '2026-12' }).filename, /-customer-/);
});

test('3 bill text collapses whitespace, strips bidi, coerces numbers, note slice is codepoint-safe', () => {
  const m = buildBillReminderModel(
    cust({ name: 'Test\n\tSubscriber\u202Eevil', packageSpeed: 5 }),
    { note: `${'a'.repeat(199)}😀extra` });
  assert.equal(m.name, 'Test Subscriberevil');
  assert.equal(m.packageLabel, '5');
  assert.equal([...m.note].length, 200);
  assert.ok(m.note.endsWith('😀'));
});

test('4 bill canvas: every text/pill has a fitting bound, long pill shrinks', () => {
  const layout = computeBillReminderLayout(buildBillReminderModel(
    cust({ packageSpeed: 'P'.repeat(80) }), { month: '2026-12', amount: 999999999, waada: '2026-12-20', note: 'n'.repeat(200) }));
  for (const c of layout.commands.filter((x) => x.type === 'text' || x.type === 'pill')) {
    assert.ok(c.maxWidth > 0 && c.maxWidth <= layout.width, c.text);
  }
  const drawn = [];
  renderBillReminder(stubCtx(drawn), layout);
  const pill = drawn.find((d) => d.t.startsWith('PPP'));
  assert.ok(Number(pill.font.match(/(\d+)px/)[1]) < 32, pill.font);
  assert.ok(pill.maxWidth > 0);
});

test('5 wrap splits over-long words and guards a junk limit', () => {
  assert.deepEqual(wrapReminderText('x'.repeat(90), 44).map((s) => s.length), [44, 44, 2]);
  assert.ok(wrapReminderText('one two three', 0).every((s) => s.length <= 44));
  assert.ok(wrapReminderText('one two', NaN).length >= 1);
});

test('6 phone: Urdu/Arabic digits resolve like ASCII', () => {
  const urdu = normalizeBillReminderPhone('۰۳۰۰۱۲۳۴۵۶۷');
  assert.equal(urdu.valid, true);
  assert.equal(urdu.intlDigits, '923001234567');
  assert.equal(normalizeBillReminderPhone('٠٣٠٠١٢٣٤٥٦٧').valid, true);
});

test('7 WhatsApp draft: archived gets no URL, amount clamps finite', () => {
  assert.equal(billReminderWhatsAppUrl(cust({ archived: true }), 100), '');
  assert.match(decodeURIComponent(billReminderWhatsAppUrl(cust(), -500)), /PKR 0/);
  assert.match(decodeURIComponent(billReminderWhatsAppUrl(cust(), Infinity)), /PKR 0/);
});

test('8 due amount: archived/infinite/throwing ledger maths yield 0', () => {
  assert.equal(billReminderDueAmount({}, cust({ archived: true }), '2026-12', { dueAmount: () => 500 }), 0);
  assert.equal(billReminderDueAmount({}, cust(), '2026-12', { dueAmount: () => Infinity }), 0);
  assert.equal(billReminderDueAmount({}, cust(), '2026-12', { dueAmount: () => { throw new Error('x'); } }), 0);
  assert.equal(billReminderDueAmount({}, cust(), '2026-12', { dueAmount: () => 1500.6 }), 1500.6); // Batch22: exact cents, whole-rupee rounding gone
});

test('9 waada +days uses the Pakistan date, not UTC', () => {
  // 2026-12-18 20:30 UTC is already 2026-12-19 in Karachi.
  assert.equal(billReminderWaadaPlusDate(2, new Date('2026-12-18T20:30:00Z')), '2026-12-21');
  assert.equal(billReminderWaadaPlusDate(5, new Date('2026-12-18T10:00:00Z')), '2026-12-23');
});

test('10 bill share/download fallback guards', async () => {
  assert.equal(await shareOrDownloadBillReminder({ blob: null }), 'error');
  const seen = {};
  const nav = { canShare: () => { throw new Error('no'); }, share: async () => {} };
  assert.equal(await shareOrDownloadBillReminder(
    { blob: new Blob(['x']), filename: 'a/b' },
    { navigatorRef: nav, documentRef: downloadDoc(seen), urlRef: blobUrl }), 'downloaded');
  assert.equal(seen.name, 'a-b.png');
  const noBody = { createElement: () => ({ click() {}, remove() {} }), body: null, documentElement: null };
  assert.equal(await shareOrDownloadBillReminder(
    { blob: new Blob(['x']), filename: 'f.png' },
    { navigatorRef: {}, documentRef: noBody, urlRef: blobUrl }), 'error');
});

test('11 bill generate guards: null model, no ctx, dataUrl failure keeps blob', async () => {
  const canvas = {
    width: 0, height: 0, getContext: () => stubCtx(),
    toBlob: (cb) => cb(new Blob(['x'])),
    toDataURL: () => { throw new Error('tainted'); }
  };
  const png = await generateBillReminderPNG(null, {
    documentRef: { createElement: () => canvas }, fonts: null
  });
  assert.ok(png.blob);
  assert.equal(png.dataUrl, '');
  assert.match(png.filename, /\.png$/);
  await assert.rejects(
    generateBillReminderPNG(null, {
      documentRef: { createElement: () => ({ getContext: () => null }) }, fonts: null
    }), /context unavailable/);
});

test('12-15 modal guards pinned: numeric id, archived, duplicate setup, share snapshot, preview race', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /String\(c\.id\) === String\(customerId\)/);
  assert.match(src, /if \(!customer \|\| truthyFlag\(customer\.archived\)\)/); // Batch32: archived canonical, 'false' zinda
  assert.match(src, /if \(billReminderSetupResult\) return billReminderSetupResult/);
  assert.match(src, /const snap = \{ \.\.\.current \}/);
  assert.match(src, /commitSend\(snap\)/);
  assert.match(src, /if \(current\?\.sending\) return/);
  assert.match(src, /result === 'error'/);
  assert.match(src, /seq !== previewSeq/);
  assert.match(src, /billReminderWaadaPlusDate\(Number\(plus\.dataset\.brWaadaPlus\)\)/);
});

test('16 package fitText condenses inside maxWidth even at min size', () => {
  const drawn = [];
  renderPackageReminder(stubCtx(drawn), computePackageReminderLayout({
    accountName: 'A'.repeat(80), accountNumber: '0'.repeat(60),
    customerLine: 'C'.repeat(200)
  }));
  for (const prefix of ['AAA', '000', 'CCC']) {
    const d = drawn.find((x) => x.t.includes(prefix));
    assert.ok(d.maxWidth > 0 && d.maxWidth <= 1080, `${prefix} ${d.maxWidth}`);
  }
});

test('17 package model: numeric settings/name coerce, bidi stripped, filename capped, button classes deduped', () => {
  const m = buildPackageReminderModel(
    cust({ name: 12345, customerNumber: ' 7 ' }),
    { settings: { packageReminderAccountName: 123, packageReminderAccountNumber: 3001234567 } });
  assert.equal(m.accountName, '123');
  assert.equal(m.accountNumber, '3001234567');
  assert.match(m.customerLine, /#7 · 12345/);
  const bidi = buildPackageReminderModel(cust({ name: 'Test\u202Eevil' }), { settings: fakeSettings });
  assert.ok(!bidi.customerLine.includes('\u202E'));
  assert.ok(buildPackageReminderModel(cust({ customerNumber: '9'.repeat(200) }), { settings: fakeSettings }).filename.length <= 80);
  assert.match(
    packageReminderButtonMarkup(cust(), 'package-reminder-btn package-reminder-btn'),
    /class="package-reminder-btn"/);
});

test('18 package generate/share/render guards', async () => {
  const canvas = {
    width: 0, height: 0, getContext: () => stubCtx(),
    toBlob: (cb) => cb(new Blob(['x'])),
    toDataURL: () => { throw new Error('tainted'); }
  };
  const png = await generatePackageReminderPNG(null, {
    documentRef: { createElement: () => canvas }, fonts: null
  });
  assert.ok(png.blob);
  assert.equal(png.dataUrl, '');
  assert.match(png.filename, /\.png$/);
  const seen = {};
  assert.equal(await shareOrDownloadPackageReminder(
    { blob: new Blob(['x']), filename: '///' },
    { navigatorRef: {}, documentRef: downloadDoc(seen), urlRef: blobUrl }), 'downloaded');
  assert.match(seen.name, /\.png$/);
  const noBody = { createElement: () => ({ click() {}, remove() {} }), body: null, documentElement: null };
  assert.equal(await shareOrDownloadPackageReminder(
    { blob: new Blob(['x']), filename: 'f.png' },
    { navigatorRef: {}, documentRef: noBody, urlRef: blobUrl }), 'error');
  assert.throws(() => renderPackageReminder(null, null), /context unavailable/);
  assert.throws(() => renderBillReminder(null, null), /context unavailable/);
  const src = readFileSync(new URL('../package-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /Array\.isArray\(state\?\.customers\)/);
});
