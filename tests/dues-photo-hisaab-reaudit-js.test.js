// Dues photo-hisaab extract/apply/thumbs re-audit: damaged/imported
// shapes must not invent a name, lose a figure, or evict a valid
// audit thumbnail. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ex from '../photo-hisaab-extract.js';
import * as ap from '../photo-hisaab-apply.js';
import * as th from '../photo-hisaab-thumbs.js';
const REF = new Date('2026-12-01T12:00:00+05:00');
const evil = (key, base) => { const e = { ...base }; Object.defineProperty(e, key, { get() { throw new Error('x'); } }); return e; };
const state = () => ({ customers: [{ id: 'cust-test-1', customerNumber: '1', name: 'Test Customer', phone: '03012345678', archived: false, bills: [{ id: 'b-dec', month: '2026-12', dueAmount: 3000, dueDate: '2026-12-05', status: 'pending', payments: [], amountHistory: [] }] }], expenses: [], inventoryItems: [], inventoryMovements: [] });
class FakeStorage { constructor() { this.store = new Map(); } getItem(k) { return this.store.has(k) ? this.store.get(k) : null; } setItem(k, v) { this.store.set(k, String(v)); } removeItem(k) { this.store.delete(k); } }
const NAYATEL = 'Nayatel\nBill Date: 01 Nov 2026\nBilling Period: November 2026\nAmount Due: Rs 60,575';
const checks = [
 ['1 extract money currency/fullwidth/slash-dash, hex refused', () => {
   const m = ex.buildReviewModel(NAYATEL, { state: state(), providersData: { providers: [] }, referenceDate: REF });
   return ex.applyReviewEdits(m, { amount: 'PKR １５,０００/-' }).amount === 15000
     && ex.applyReviewEdits(m, { amount: 'Rs. 2 500' }).amount === 2500
     && ex.applyReviewEdits(m, { amount: '0x10' }).amount === null
     && ex.applyReviewEdits(m, { amount: true }).amount === null; }],
 ['2 extract compound placeholder, Urdu never placeholder', () => {
   const shop = ex.extractShopBill('N/A.\nFiber Router XPON x 2 7000\nGrand Total Rs 7,000', REF);
   const urdu = ex.extractShopBill('ٹیسٹ ٹریڈرز\nFiber Router XPON x 2 7000\nGrand Total Rs 7,000', REF);
   const notes = ex.buildShopNotes({ shopName: '(unknown)', lines: [{ name: 'not-set!', qty: 1, unitPrice: 100 }, { name: 'روٹر', qty: 1, unitPrice: 100 }] });
   return shop.shopName === '' && urdu.shopName.includes('ٹیسٹ') && !notes.includes('unknown') && !notes.includes('not-set') && notes.includes('روٹر'); }],
 ['3 extract tatweel/VS clean in OCR + names', () => {
   const t = ex.normalizeOcrText('Test\u0640 Traders\uFE0F\nAmount Due: Rs 1,000');
   const notes = ex.buildShopNotes({ shopName: 'Test\u0640 Traders', lines: [{ name: 'Fiber\u0640 Router', qty: 1, unitPrice: 100 }] });
   return !t.includes('\u0640') && !t.includes('\uFE0F') && notes.includes('Test Traders') && notes.includes('Fiber Router'); }],
 ['4 extract dot date + period variants', () => {
   const d = ex.parseBillDate('Bill Date: 01.12.2026', REF);
   const n = ex.extractNayatelBill('Nayatel\nBill Date: 05.12.2026\nBilling Period: Dec-2026\nAmount Due: Rs 5,000', REF);
   const e = ex.extractElectricityBill('IESCO Electricity\nBill Date: 05/12/2026\nBilling Period: 11/2026\nTotal Amount: Rs 4,000', REF);
   return d?.date === '2026-12-01' && n.date === '2026-12-05' && n.billMonth === '2026-12' && e.billMonth === '2026-11'; }],
 ['5 shop Rs0 grand total fallback + placeholder line refused', () => {
   const s = ex.extractShopBill('Test Traders\nFiber Router XPON x 2 7000\nSub Total Rs 7,000\nGrand Total Rs 0', REF);
   return s.total === 7000 && ex.shopLineParts('N/A. x 2 100') === null && ex.shopLineParts('(unknown) x 2 100') === null; }],
 ['6 existing bill canonical id/date/amount', () => {
   const data = { providers: [{ id: 7, name: 'Nayatel', bills: [{ id: 'b1', date: '2026-11-01', amount: 60575 }] }] };
   return ex.findExistingProviderBill(data, '００７', '01.11.2026', 'PKR 60,575/-')?.id === 'b1'
     && ex.findExistingProviderBill(data, '7', '2026-11-01', 'junk') === null; }],
 ['7 review forced-type variant + provider variant dup + damaged state', () => {
   const providersData = { providers: [{ id: 'p1', name: ' nayatel ', bills: [{ id: 'b1', date: '2026-11-01', amount: 60575 }] }] };
   const m = ex.buildReviewModel(NAYATEL, { state: state(), providersData, referenceDate: REF, type: ' Nayatel. ' });
   let damagedOk = false;
   try { damagedOk = ex.buildReviewModel(NAYATEL, { state: null, providersData: null, operatorNumbers: 'junk', referenceDate: REF }).type === 'nayatel'; } catch { damagedOk = false; }
   return m.type === 'nayatel' && m.warnings.some(w => w.code === 'dup-bill') && damagedOk; }],
 ['8 edits date/month/category/app canonical', () => {
   const m = ex.buildReviewModel(NAYATEL, { state: state(), providersData: { providers: [] }, referenceDate: REF });
   const edited = ex.applyReviewEdits(m, { date: '05.12.2026', billMonth: '12/2026', method: 'N/A.' });
   const shopModel = ex.buildReviewModel('Test Traders\nFiber Router XPON x 2 7000\nGrand Total Rs 7,000', { state: state(), referenceDate: REF });
   const shopEdited = ex.applyReviewEdits(shopModel, { category: 'junk-cat', date: '01/12/2026', shopName: '(unknown)' });
   return edited.date === '2026-12-05' && edited.billMonth === '2026-12' && edited.method === ''
     && shopEdited.date === '2026-12-01' && shopEdited.shopName === '' && shopEdited.category !== 'junk-cat'; }],
 ['9 write summary money/placeholder safe', () => {
   const s = ex.buildWriteSummary({ type: 'shop', fields: [{ key: 'category', value: 'Routers' }, { key: 'total', value: 'PKR ７,０００/-' }, { key: 'shopName', value: 'N/A.' }], customer: {} });
   const bad = ex.buildWriteSummary({ type: 'shop', fields: [{ key: 'category', value: 'Routers' }, { key: 'total', value: 'junk' }, { key: 'shopName', value: 'Test Traders' }], customer: {} });
   return s.text.includes('7,000') && !s.text.includes('N/A') && !/NaN|junk/.test(bad.text); }],
 ['10 builder guards damaged/placeholder, money fields separate', () => {
   const n = ex.buildNayatelBillFields(null);
   const s = ex.buildShopExpenseFields({ date: '01.12.2026', total: 'PKR 7,000/-', category: 'junk', shopName: 'N/A.', lines: [{ name: 'Fiber Router', qty: '２', unitPrice: 'Rs 3,500' }] });
   const e = ex.buildElectricityExpenseFields(null);
   return n.provider === 'Nayatel' && n.amount === null && s.amount === 7000 && s.date === '2026-12-01'
     && s.category === 'Other expenses' && s.notes.includes('x2 @ 3500') && e.category === 'Electricity' && e.amount === null; }],
 ['11 apply money currency/fullwidth unit cost + qty', () => {
   const r = ap.applyScannedShopStock({ state: state(), extraction: { type: 'shop', shopName: 'Test Traders', date: '2026-12-01', lines: [{ name: 'Fiber Router XPON', qty: '２', unitPrice: 'PKR ３,５００/-' }] }, referenceDate: REF });
   return r.stock.length === 1 && r.stock[0].item.unitCost === 3500 && r.stock[0].movement.quantity === 2; }],
 ['12 apply placeholder provider never created/reused', () => {
   const providersData = { providers: [{ id: 'p-junk', name: 'N/A.', bills: [] }] };
   const r = ap.applyScannedNayatelBill({ providersData, expenses: [], extraction: { provider: '(unknown)', amount: 'PKR 5,000/-', date: '01.12.2026', billMonth: '12/2026', method: 'N/A.', note: '' }, referenceDate: REF });
   return r.providers.providers.some(p => p.name === 'Nayatel') && r.bill.amount === 5000 && r.bill.date === '2026-12-01'; }],
 ['13 apply stock canonical category/name/date/notes', () => {
   const st = state();
   st.inventoryItems = [{ id: 'item-1', name: 'Fiber\u0640 Router XPON', category: 'router', unit: 'pcs', unitCost: 3000, minimumStock: 0 }];
   const r = ap.applyScannedShopStock({ state: st, extraction: { type: 'shop', shopName: 'N/A.', date: '01.12.2026', lines: [{ name: 'fiber router xpon', qty: 1, unitPrice: 3500 }] }, referenceDate: REF });
   return r.stock.length === 1 && r.stock[0].createdItem === false && r.stock[0].movement.date === '2026-12-01' && !String(r.stock[0].movement.notes).includes('N/A'); }],
 ['14 apply method spaced variant + month variants', () => {
   const txn = { parsed: true, txnId: 'TID-TEST-101', date: '2026-12-01', senderName: 'Test Customer', senderNumber: '03012345678', receiverNumber: '03012345679', amount: 3000, fee: 0, total: 3000, direction: 'Received' };
   const r = ap.applyScannedPayment({ state: state(), txn, customerId: 'cust-test-1', month: '12/2026', referenceDate: REF, method: 'Easy Paisa' });
   return r.payment.method === 'Easypaisa' && r.nextState.customers[0].bills[0].payments.length === 1; }],
 ['15 receiver string list + getter guard', () => {
   let ok = false;
   try {
     ok = ap.checkPaymentReceiver({ receiverNumber: '03012345679' }, '03012345679').ok === true
       && ap.checkPaymentReceiver({ receiverNumber: '03012345679' }, '03012345679').unchecked === false
       && ap.checkPaymentReceiver(evil('receiverNumber', {}), ['03012345679']).unchecked === true
       && ap.resolveOperatorNumbers(evil('ownerPhone', { ownerRaastId: '03012345679' })).includes('03012345679');
   } catch { ok = false; }
   return ok; }],
 ['16 thumbs key canonical trim + compound placeholder refused', () => {
   const s = new FakeStorage();
   return th.savePhotoHisaabThumb(s, ' expense:a ', 'data:image/png;base64,aaaa') === true
     && th.readPhotoHisaabThumb(s, 'expense:a') === 'data:image/png;base64,aaaa'
     && th.savePhotoHisaabThumb(s, 'N/A.', 'data:image/png;base64,aaaa') === false
     && th.savePhotoHisaabThumb(s, '(unknown)', 'data:image/png;base64,aaaa') === false
     && th.removePhotoHisaabThumb(s, ' expense:a ') === true; }],
 ['17 thumbs base64 padding strict + charset param', () => {
   const s = new FakeStorage();
   return th.savePhotoHisaabThumb(s, 'expense:bad', 'data:image/png;base64,ab=c') === false
     && th.savePhotoHisaabThumb(s, 'expense:bad2', 'data:image/png;base64,ab===') === false
     && th.savePhotoHisaabThumb(s, 'expense:ok', 'data:image/png;charset=utf-8;base64,aaaa') === true
     && th.readPhotoHisaabThumb(s, 'expense:ok').includes('aaaa'); }],
 ['18 thumbs storage getter guard', () => {
   let ok = false;
   try {
     const bad = {}; Object.defineProperty(bad, 'getItem', { get() { throw new Error('x'); } });
     const bad2 = { getItem: () => null }; Object.defineProperty(bad2, 'setItem', { get() { throw new Error('x'); } });
     ok = th.readPhotoHisaabThumb(bad, 'expense:a') === '' && th.savePhotoHisaabThumb(bad, 'expense:a', 'data:image/png;base64,aaaa') === false
       && th.savePhotoHisaabThumb(bad2, 'expense:a', 'data:image/png;base64,aaaa') === false;
   } catch { ok = false; }
   return ok; }],
 ['19 thumbs eviction damaged rows first, valid kept', () => {
   const s = new FakeStorage(); const entries = {};
   for (let i = 0; i < 48; i++) entries[`expense:ok${i}`] = { dataUrl: 'data:image/png;base64,aaaa', savedAt: '2026-12-01T00:00:00.000Z' };
   entries['expense:damaged'] = { dataUrl: 'junk', savedAt: '9999-01-01T00:00:00.000Z' };
   entries['expense:future'] = { dataUrl: 'data:image/png;base64,bbbb', savedAt: '9999-01-01T00:00:00.000Z' };
   s.setItem(th.PHOTO_HISAAB_THUMBS_KEY, JSON.stringify({ entries }));
   const saved = th.savePhotoHisaabThumb(s, 'expense:new', 'data:image/png;base64,cccc');
   const after = JSON.parse(s.getItem(th.PHOTO_HISAAB_THUMBS_KEY)).entries;
   return saved && Object.keys(after).length === 50 && !after['expense:damaged'] && !!after['expense:new'] && !!after['expense:ok0']; }],
 ['20 extract getter guard lines/edits/model fields', () => {
   let ok = false;
   try {
     const notes = ex.buildShopNotes({ shopName: 'Test Traders', lines: [evil('name', { qty: 1, unitPrice: 100 }), { name: 'Fiber Router', qty: 1, unitPrice: 100 }] });
     const m = ex.buildReviewModel(NAYATEL, { state: state(), providersData: { providers: [] }, referenceDate: REF });
     const edited = ex.applyReviewEdits(m, evil('amount', { date: '2026-12-05' }));
     ok = notes.includes('Fiber Router') && edited.date === '2026-12-05';
   } catch { ok = false; }
   return ok; }],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
