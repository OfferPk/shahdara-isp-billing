/**
 * dues-photo-hisaab-js.test.js - Photo se Hisaab extract/apply/thumbs
 * hardening batch (20 fixes). Pattern-fake data only: the
 * 03012345678 family, "Test Traders", TID-TEST-001.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeOcrText, parseBillDate, classifyPhotoText, extractNayatelBill,
  extractShopBill, shopLineParts, findExistingProviderBill,
  buildReviewModel, applyReviewEdits, buildShopNotes
} from '../photo-hisaab-extract.js';
import {
  resolveOperatorNumbers, checkPaymentReceiver, applyScannedNayatelBill,
  applyScannedShopStock, applyScannedPayment
} from '../photo-hisaab-apply.js';
import {
  PHOTO_HISAAB_THUMBS_KEY, savePhotoHisaabThumb, readPhotoHisaabThumb,
  photoHisaabThumbBytes
} from '../photo-hisaab-thumbs.js';

const REF = new Date('2026-12-01T12:00:00+05:00');
const NAYATEL = 'Nayatel\nBill Date: 01 Nov 2026\nBilling Period: November 2026\nAmount Due: Rs 60,575';
const SHOP = 'Test Traders\nBill Date: 01 Dec 2026\nFiber Router 3101 XPON x 4 12000\nGrand Total Rs 12,000';
const EASY = ['Easypaisa', 'Transaction ID: TID-TEST-001', 'Date: 01 Dec 2026',
  'Sender Name: Test Customer', 'Sender Number: 03012345678',
  'Receiver Number: 03012345679', 'Transfer Amount: Rs 3,000'].join('\n');

function testState() {
  return {
    customers: [{
      id: 'cust-test-1', customerNumber: '1', name: 'Test Customer',
      phone: '03012345678', archived: false,
      bills: [{ id: 'b-dec', month: '2026-12', dueAmount: 3000, dueDate: '2026-12-05', status: 'pending', payments: [], amountHistory: [] }]
    }],
    expenses: [], inventoryItems: [], inventoryMovements: []
  };
}

class FakeStorage {
  constructor() { this.store = new Map(); }
  getItem(key) { return this.store.has(key) ? this.store.get(key) : null; }
  setItem(key, value) { this.store.set(key, String(value)); }
  removeItem(key) { this.store.delete(key); }
}

// photo-hisaab-extract.js

test('edited amount: Urdu digits and commas count, junk/array/hex/negative refuse', () => {
  const model = buildReviewModel(NAYATEL, { state: testState(), providersData: { providers: [] }, referenceDate: REF });
  assert.equal(applyReviewEdits(model, { amount: '۱۵٬۰۰۰' }).amount, 15000);
  assert.equal(applyReviewEdits(model, { amount: '15,000' }).amount, 15000);
  assert.equal(applyReviewEdits(model, { amount: '1500abc' }).amount, null);
  assert.equal(applyReviewEdits(model, { amount: [1500] }).amount, null);
  assert.equal(applyReviewEdits(model, { amount: '0x10' }).amount, null);
  assert.equal(applyReviewEdits(model, { amount: '-500' }).amount, null);
  assert.equal(applyReviewEdits(model, { amount: true }).amount, null);
});

test('normalizeOcrText strips zero-width/bidi controls and folds Urdu separators', () => {
  assert.equal(normalizeOcrText('Rs\u200b ۳٬۰۰۰\u202e received'), 'Rs 3,000 received');
  assert.equal(normalizeOcrText('Amount ۱۵۰۰٫۵۰'), 'Amount 1500.50');
});

test('parseBillDate prefers the bill date over a due date printed above it', () => {
  assert.equal(parseBillDate('Due Date: 15 Dec 2026\nBill Date: 01 Dec 2026', REF).date, '2026-12-01');
  assert.equal(parseBillDate('Due Date: 15 Dec 2026', REF).date, '2026-12-15');
});

test('extractShopBill: grand total wins over a subtotal printed above it', () => {
  const extraction = extractShopBill(
    'Test Traders\nFiber Router XPON x 4 12000\nSub Total Rs 10,000\nGrand Total Rs 12,000', REF);
  assert.equal(extraction.total, 12000);
});

test('shopLineParts reads Urdu digits and never keeps a zero quantity', () => {
  const parts = shopLineParts('Fiber Router XPON x ۲ ۶۰۰۰');
  assert.equal(parts.qty, 2);
  assert.equal(parts.lineTotal, 6000);
  assert.equal(parts.unitPrice, 3000);
  const zero = shopLineParts('Fiber Router XPON x 0 3000');
  assert.ok(!zero || zero.qty >= 1);
});

test('findExistingProviderBill: damaged rows safe, blank amount never matches a zero bill', () => {
  const data = { providers: [null, { id: 'prov-nayatel', bills: [null, { id: 'b0', date: '2026-11-01', amount: 0 }] }] };
  assert.equal(findExistingProviderBill(data, 'prov-nayatel', '2026-11-01', ''), null);
  assert.equal(findExistingProviderBill(data, 'prov-nayatel', '2026-11-01', null), null);
  assert.equal(findExistingProviderBill(data, 'prov-nayatel', '2026-11-01', true), null);
  assert.ok(findExistingProviderBill(
    { providers: [{ id: 'p', bills: [{ id: 'b', date: '2026-11-01', amount: 60575 }] }] },
    'p', '2026-11-01', '۶۰٬۵۷۵'));
});

test('buildReviewModel: junk forced type is unknown, non-array operators never crash', () => {
  assert.equal(buildReviewModel(SHOP, { state: testState(), referenceDate: REF, type: 'foo' }).type, 'unknown');
  assert.equal(buildReviewModel(EASY, { state: testState(), operatorNumbers: '03012345679', referenceDate: REF }).type, 'payment');
  const model = buildReviewModel(NAYATEL, {
    state: testState(),
    providersData: { providers: [null, { name: 'Nayatel', id: 'prov-nayatel', bills: [] }] },
    referenceDate: REF
  });
  assert.equal(model.type, 'nayatel');
});

test('applyReviewEdits: damaged lines dropped, placeholders blank, invalid month falls back', () => {
  const shop = buildReviewModel(SHOP, { state: testState(), referenceDate: REF });
  const edited = applyReviewEdits(shop, null, [
    null,
    { name: 'Fiber Router XPON', qty: '۲', unitPrice: '۳۰۰۰' },
    { name: 'ONU', qty: 1, unitPrice: -500 }
  ]);
  assert.equal(edited.lines.length, 2);
  assert.equal(edited.lines[0].qty, 2);
  assert.equal(edited.lines[0].lineTotal, 6000);
  assert.equal(edited.lines[1].unitPrice, 0);
  const pay = buildReviewModel(EASY, { state: testState(), operatorNumbers: ['03012345679'], referenceDate: REF });
  const payEdited = applyReviewEdits(pay, { tid: 'N/A', senderName: '-', month: '2026-13' });
  assert.equal(payEdited.txn.txnId, '');
  assert.equal(payEdited.txn.senderName, '');
  assert.equal(payEdited.month, '2026-12');
  assert.equal(
    buildShopNotes({ shopName: 'Test Traders', lines: [null, { name: 'ONU', qty: 1, unitPrice: 100 }] }),
    'Shop: Test Traders; ONU x1 @ 100');
});

test('classifyPhotoText: a phone-shaped run inside a longer account number is no phone signal', () => {
  const classified = classifyPhotoText('Easypaisa\nAccount 1230301234567899\nAmount Rs 3,000');
  assert.ok(!classified.signals.includes('phone'));
  assert.ok(classifyPhotoText(EASY).signals.includes('phone'));
});

test('extractNayatelBill: a printed Rs 0 amount due falls back to the largest figure', () => {
  const extraction = extractNayatelBill('Nayatel\nAmount Due: Rs 0\nCharges Rs 5,000', REF);
  assert.equal(extraction.amount, 5000);
  assert.equal(extraction.confidence.amount, 'low');
});

// photo-hisaab-apply.js

test('operator numbers: damaged settings and non-array lists never crash', () => {
  assert.deepEqual(resolveOperatorNumbers(null), []);
  assert.deepEqual(resolveOperatorNumbers('junk'), []);
  assert.deepEqual(checkPaymentReceiver({ receiverNumber: 'N/A' }, '03012345679'), { ok: true, unchecked: true });
  assert.deepEqual(checkPaymentReceiver(null, { 0: '03012345679' }), { ok: true, unchecked: true });
});

test('applyScannedNayatelBill: damaged register rows safe, name variant reuses the provider', () => {
  const result = applyScannedNayatelBill({
    providersData: { providers: [null, { id: 'prov-nayatel', name: ' nayatel ', bills: [] }] },
    expenses: [],
    extraction: { provider: 'Nayatel', amount: 1000, date: '2026-11-01', billMonth: '2026-11', method: '', note: '' },
    referenceDate: REF
  });
  assert.equal(result.providers.providers.filter(row => row && /nayatel/i.test(row.name)).length, 1);
  assert.equal(result.bill.amount, 1000);
});

test('applyScannedShopStock: damaged lines safe, Urdu quantity counts, boolean quantity is one', () => {
  const result = applyScannedShopStock({
    state: { customers: [], expenses: [], inventoryItems: [null], inventoryMovements: [] },
    extraction: {
      type: 'shop', shopName: 'Test Traders', date: '2026-12-01', total: 6000, category: 'Routers',
      lines: [
        null,
        { name: 'Fiber Router XPON', qty: '۲', unitPrice: 3000, lineTotal: 6000 },
        { name: 'ONU Huawei', qty: true, unitPrice: 'junk', lineTotal: 0 }
      ]
    },
    referenceDate: REF
  });
  assert.equal(result.stock.length, 2);
  assert.equal(result.stock[0].movement.quantity, 2);
  assert.equal(result.stock[1].movement.quantity, 1);
  const junk = applyScannedShopStock({
    state: testState(),
    extraction: { lines: 'junk', date: '2026-12-01' },
    referenceDate: REF
  });
  assert.equal(junk.stock.length, 0);
});

test('applyScannedShopStock: junk unit price never stored, placeholder line makes no stock', () => {
  const result = applyScannedShopStock({
    state: testState(),
    extraction: {
      type: 'shop', shopName: 'Test Traders', date: '2026-12-01',
      lines: [
        { name: 'Fiber Router XPON', qty: 1, unitPrice: 'junk', lineTotal: 0 },
        { name: '-', qty: 1, unitPrice: 100, lineTotal: 100 }
      ]
    },
    referenceDate: REF
  });
  assert.equal(result.stock.length, 1);
  assert.ok(Number.isFinite(result.stock[0].item.unitCost) && result.stock[0].item.unitCost >= 0);
});

test('applyScannedPayment: method case folds, junk method refused, Urdu month folds', () => {
  const txn = {
    parsed: true, txnId: 'TID-TEST-009', date: '2026-12-01', senderName: 'Test Customer',
    senderNumber: '03012345678', receiverNumber: '03012345679',
    amount: 3000, fee: 0, total: 3000, direction: 'Received'
  };
  const result = applyScannedPayment({
    state: testState(), txn, customerId: 'cust-test-1',
    month: '۲۰۲۶-۱۲', referenceDate: REF, method: 'jazzcash'
  });
  assert.equal(result.payment.method, 'JazzCash');
  assert.throws(() => applyScannedPayment({
    state: testState(), txn: { ...txn, txnId: 'TID-TEST-010' }, customerId: 'cust-test-1',
    month: '2026-12', referenceDate: REF, method: 'Bank'
  }), /Easypaisa or JazzCash/);
});

// photo-hisaab-thumbs.js

test('savePhotoHisaabThumb: uppercase MIME stores, empty body and SVG script refuse', () => {
  const storage = new FakeStorage();
  assert.equal(savePhotoHisaabThumb(storage, 'expense:a', 'DATA:IMAGE/PNG;base64,aaaa'), true);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:b', 'data:image/png;base64,'), false);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:c', 'data:image/svg+xml,<svg onload=alert(1)>'), false);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:d', 'data:image/png;base64,not!base64!'), false);
});

test('photoHisaabThumbBytes ignores MIME whitespace wrapping', () => {
  assert.equal(photoHisaabThumbBytes('data:image/jpeg;base64,aa\naa'), 3);
  assert.equal(photoHisaabThumbBytes('data:image/jpeg;base64, aaaa '), 3);
  assert.equal(photoHisaabThumbBytes('data:image/jpeg;base64,aaa='), 2);
});

test('readPhotoHisaabThumb: a tampered store row reads blank, array entries drop', () => {
  const storage = new FakeStorage();
  storage.setItem(PHOTO_HISAAB_THUMBS_KEY, JSON.stringify({
    entries: {
      'expense:big': { dataUrl: 'data:image/png;base64,' + 'a'.repeat(200000), savedAt: '2026-12-01T00:00:00.000Z' },
      'expense:txt': { dataUrl: 'data:text/html;base64,aaaa', savedAt: '2026-12-01T00:00:00.000Z' },
      'expense:ok': { dataUrl: 'data:image/png;base64,aaaa', savedAt: '2026-12-01T00:00:00.000Z' }
    }
  }));
  assert.equal(readPhotoHisaabThumb(storage, 'expense:big'), '');
  assert.equal(readPhotoHisaabThumb(storage, 'expense:txt'), '');
  assert.equal(readPhotoHisaabThumb(storage, 'expense:ok'), 'data:image/png;base64,aaaa');
  const arrayStore = new FakeStorage();
  arrayStore.setItem(PHOTO_HISAAB_THUMBS_KEY, JSON.stringify({ entries: ['junk'] }));
  assert.equal(savePhotoHisaabThumb(arrayStore, 'expense:x', 'data:image/png;base64,aaaa'), true);
  assert.equal(readPhotoHisaabThumb(arrayStore, 'expense:x'), 'data:image/png;base64,aaaa');
  assert.equal(readPhotoHisaabThumb(arrayStore, '0'), '');
});

test('savePhotoHisaabThumb: the just-saved thumbnail is never evicted by future-dated rows', () => {
  const storage = new FakeStorage();
  const entries = {};
  for (let i = 0; i < 50; i++) {
    entries[`expense:f${i}`] = { dataUrl: 'data:image/png;base64,aaaa', savedAt: '9999-01-01T00:00:00.000Z' };
  }
  storage.setItem(PHOTO_HISAAB_THUMBS_KEY, JSON.stringify({ entries }));
  assert.equal(savePhotoHisaabThumb(storage, 'expense:new', 'data:image/png;base64,bbbb'), true);
  assert.equal(readPhotoHisaabThumb(storage, 'expense:new'), 'data:image/png;base64,bbbb');
  assert.equal(Object.keys(JSON.parse(storage.getItem(PHOTO_HISAAB_THUMBS_KEY)).entries).length, 50);
});

test('thumbnail record key: blank refused, __proto__ key round-trips safely', () => {
  const storage = new FakeStorage();
  assert.equal(savePhotoHisaabThumb(storage, '   ', 'data:image/png;base64,aaaa'), false);
  assert.equal(savePhotoHisaabThumb(storage, '__proto__', 'data:image/png;base64,aaaa'), true);
  assert.equal(readPhotoHisaabThumb(storage, '__proto__'), 'data:image/png;base64,aaaa');
  assert.equal({}.polluted, undefined);
});
