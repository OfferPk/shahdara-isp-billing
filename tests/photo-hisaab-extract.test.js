/**
 * photo-hisaab-extract.test.js - Photo se Hisaab: OCR-text analysis.
 *
 * Pure module: classifier, Nayatel / shop-bill extraction, review
 * model, edit merge, write summary. Fake data only — the pattern-fake
 * 03012345678 family, "Test Traders", TID-TEST-001 — never a real
 * customer name, phone, amount or TID from a user screenshot.
 *
 * The re-pin set (plan591 G5a) counts this file as "pins no parity
 * total": it must contain neither the old nor the new parity digits,
 * so the key-count assertions here are by key name, not by total.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeOcrText,
  parseBillDate,
  classifyPhotoText,
  extractNayatelBill,
  extractElectricityBill,
  buildElectricityExpenseFields,
  extractShopBill,
  shopLineParts,
  mapShopLineToExpenseCategory,
  mapShopLineToInventoryCategory,
  buildReviewModel,
  applyReviewEdits,
  buildWriteSummary,
  findExistingProviderBill
} from '../photo-hisaab-extract.js';
import { parseJazzCashText } from '../jazzcash-parser.js';

const REF = new Date('2026-12-01T12:00:00+05:00');

const NAYATEL_TEXT = [
  'Nayatel',
  'Bill Date: 01 Nov 2026',
  'Billing Period: November 2026',
  'Amount Due: Rs 60,575'
].join('\n');

const SHOP_TEXT = [
  'Test Traders',
  'Bill Date: 01 Dec 2026',
  'Fiber Router 3101 XPON x 4 12000',
  'Grand Total Rs 12,000'
].join('\n');

const EASYPAISA_TEXT = [
  'Easypaisa',
  'Transaction Type: Money Transfer from Easypaisa',
  'Transaction ID: TID-TEST-001',
  'Date: 01 Dec 2026',
  'Sender Name: Test Customer',
  'Sender Number: 03012345678',
  'Receiver Number: 03012345679',
  'Transfer Amount: Rs 3,000'
].join('\n');

function testCustomer(overrides = {}) {
  return {
    id: 'cust-test-1',
    customerNumber: '1',
    name: 'Test Customer',
    phone: '03012345678',
    archived: false,
    bills: [{
      id: 'b-dec',
      month: '2026-12',
      dueAmount: 3000,
      dueDate: '2026-12-05',
      status: 'pending',
      payments: [],
      amountHistory: []
    }],
    ...overrides
  };
}

function testState(customers = [testCustomer()]) {
  return { customers, expenses: [], inventoryItems: [], inventoryMovements: [] };
}

// ---------------------------------------------------------------------------
// Normalisation + dates
// ---------------------------------------------------------------------------

test('normalizeOcrText converts Urdu digits to Latin and collapses spaces', () => {
  assert.equal(normalizeOcrText('Rs ۳۰۰۰  received'), 'Rs 3000 received');
  assert.equal(normalizeOcrText('  A   B \n  C  '), 'A B\nC');
  assert.equal(normalizeOcrText(''), '');
  assert.equal(normalizeOcrText(null), '');
});

test('parseBillDate prefers a labelled date, then any date in the text', () => {
  assert.deepEqual(parseBillDate('Bill Date: 01 Nov 2026\nOther: 02 Nov 2026', REF), { date: '2026-11-01', confidence: 'high' });
  assert.deepEqual(parseBillDate('Paid on 2026-11-15', REF).date, '2026-11-15');
  assert.equal(parseBillDate('no date here at all', REF), null);
});

// ---------------------------------------------------------------------------
// Classifier
// ---------------------------------------------------------------------------

test('classifyPhotoText picks nayatel / shop / payment / unknown', () => {
  assert.equal(classifyPhotoText(NAYATEL_TEXT).type, 'nayatel');
  assert.equal(classifyPhotoText(SHOP_TEXT).type, 'shop');
  assert.equal(classifyPhotoText(EASYPAISA_TEXT).type, 'payment');
  assert.equal(classifyPhotoText('').type, 'unknown');
  assert.equal(classifyPhotoText('hello world, nothing to see').type, 'unknown');
});

test('classifyPhotoText needs a TID for a payment win — a wallet name alone is not enough', () => {
  // Easypaisa named, Rs amount, no TID: the shop score wins over payment.
  const noTid = 'Easypaisa\nAmount Rs 3,000\nThank you';
  assert.notEqual(classifyPhotoText(noTid).type, 'payment');
});

// ---------------------------------------------------------------------------
// Nayatel bill
// ---------------------------------------------------------------------------

test('extractNayatelBill reads amount + date + period, never an account number', () => {
  const extraction = extractNayatelBill(NAYATEL_TEXT, REF);
  assert.equal(extraction.amount, 60575);
  assert.equal(extraction.date, '2026-11-01');
  assert.equal(extraction.billMonth, '2026-11');
  assert.equal(extraction.confidence.amount, 'high');
  assert.equal(extraction.confidence.date, 'high');
  assert.equal(extraction.confidence.billMonth, 'high');
  // HARD RULE: no account / bill-ID / consumer number is ever extracted.
  const keys = Object.keys(extraction);
  assert.ok(!keys.some(k => /account|consumer|billid|billno/i.test(k)), `no id field among ${keys.join(', ')}`);
  const blob = JSON.stringify(extraction);
  assert.ok(!blob.includes('1234567890'), 'the printed account digits never enter the extraction');
});

test('extractNayatelBill falls back to the largest Rs figure with low confidence', () => {
  const extraction = extractNayatelBill('Nayatel\nSome charge Rs 1,000\nOther Rs 60,575', REF);
  assert.equal(extraction.amount, 60575);
  assert.equal(extraction.confidence.amount, 'low');
});

test('findExistingProviderBill matches same provider + date + amount only', () => {
  const providersData = {
    providers: [{
      id: 'prov-nayatel',
      name: 'Nayatel',
      bills: [{ id: 'pb-1', date: '2026-11-01', amount: 60575 }]
    }]
  };
  assert.ok(findExistingProviderBill(providersData, 'prov-nayatel', '2026-11-01', 60575));
  assert.equal(findExistingProviderBill(providersData, 'prov-nayatel', '2026-11-01', 60000), null);
  assert.equal(findExistingProviderBill(providersData, 'prov-nayatel', '2026-12-01', 60575), null);
  assert.equal(findExistingProviderBill({ providers: [] }, 'prov-nayatel', '2026-11-01', 60575), null);
});

// ---------------------------------------------------------------------------
// Shop bill
// ---------------------------------------------------------------------------

test('shopLineParts splits an item row and rejects headers, dates and totals', () => {
  assert.deepEqual(
    shopLineParts('Fiber Router 3101 XPON x 4 12000'),
    { name: 'Fiber Router 3101 XPON', qty: 4, unitPrice: 3000, lineTotal: 12000, confidence: 'high' }
  );
  assert.equal(shopLineParts('Bill Date: 01 Dec 2026'), null);
  assert.equal(shopLineParts('Grand Total Rs 12,000'), null);
  assert.equal(shopLineParts('Test Traders'), null);
  assert.equal(shopLineParts('Thank you'), null);
  assert.equal(shopLineParts(''), null);
});

test('extractShopBill reads the shop, the lines and the total (no mismatch)', () => {
  const extraction = extractShopBill(SHOP_TEXT, REF);
  assert.equal(extraction.shopName, 'Test Traders');
  assert.equal(extraction.date, '2026-12-01');
  assert.equal(extraction.lines.length, 1);
  assert.equal(extraction.lines[0].name, 'Fiber Router 3101 XPON');
  assert.equal(extraction.lines[0].qty, 4);
  assert.equal(extraction.lines[0].unitPrice, 3000);
  assert.equal(extraction.total, 12000);
  assert.equal(extraction.sumOfLines, 12000);
  assert.equal(extraction.totalMismatch, false);
  assert.equal(extraction.category, 'Routers');
});

test('extractShopBill flags a total that does not match the lines', () => {
  const extraction = extractShopBill(SHOP_TEXT.replace('Rs 12,000', 'Rs 13,000'), REF);
  assert.equal(extraction.total, 13000);
  assert.equal(extraction.sumOfLines, 12000);
  assert.equal(extraction.totalMismatch, true);
});

test('extractShopBill falls back to the line sum when no total line is printed', () => {
  const extraction = extractShopBill(SHOP_TEXT.replace('\nGrand Total Rs 12,000', ''), REF);
  assert.equal(extraction.total, 12000);
  assert.equal(extraction.confidence.total, 'low');
});

test('mapShopLineToExpenseCategory / mapShopLineToInventoryCategory cover the stock lines', () => {
  assert.equal(mapShopLineToExpenseCategory('Fiber Router 3101 XPON'), 'Routers');
  assert.equal(mapShopLineToInventoryCategory('Fiber Router 3101 XPON'), 'Router');
  assert.equal(mapShopLineToExpenseCategory('ONU Huawei'), 'ONU');
  assert.equal(mapShopLineToInventoryCategory('ONU Huawei'), 'ONU');
  assert.equal(mapShopLineToExpenseCategory('Fiber cable 100m'), 'Cable');
  assert.equal(mapShopLineToInventoryCategory('Fiber cable 100m'), 'Fiber cable');
  assert.equal(mapShopLineToExpenseCategory('12V Charger'), 'Charger');
  assert.equal(mapShopLineToInventoryCategory('12V Charger'), null);
  assert.equal(mapShopLineToExpenseCategory('Misc screws'), 'Other expenses');
  assert.equal(mapShopLineToInventoryCategory('Misc screws'), null);
});

// ---------------------------------------------------------------------------
// Review model
// ---------------------------------------------------------------------------

test('buildReviewModel (nayatel): every field is an editable input, dup bill warns', () => {
  const model = buildReviewModel(NAYATEL_TEXT, { state: testState(), providersData: { providers: [] }, referenceDate: REF });
  assert.equal(model.type, 'nayatel');
  // D3 (user 2026-12-01): ALL fields editable — every field carries an input type.
  assert.ok(model.fields.length >= 5);
  for (const field of model.fields) assert.ok(field.input, `${field.key} must be an editable input`);
  assert.equal(model.fields.find(f => f.key === 'amount').value, 60575);
  assert.equal(model.fields.find(f => f.key === 'billMonth').value, '2026-11');
  assert.deepEqual(model.warnings, []);
  // Sharafat 85: the amount arrives pre-formatted through core.js
  // formatPKR — the dict carries no Rs token, so the summary reads PKR.
  assert.equal(model.writeSummary.text, '1 provider bill · Nayatel · PKR 60,575 · 2026-11');

  const dupProviders = { providers: [{ id: 'prov-nayatel', name: 'Nayatel', bills: [{ id: 'pb-1', date: '2026-11-01', amount: 60575 }] }] };
  const dup = buildReviewModel(NAYATEL_TEXT, { state: testState(), providersData: dupProviders, referenceDate: REF });
  assert.ok(dup.warnings.some(w => w.code === 'dup-bill'));
});

test('buildReviewModel (shop): stock lines are marked and the summary names the write', () => {
  const model = buildReviewModel(SHOP_TEXT, { state: testState(), referenceDate: REF });
  assert.equal(model.type, 'shop');
  assert.equal(model.stockLines.length, 1);
  assert.equal(model.stockLines[0].inventoryCategory, 'Router');
  assert.equal(model.writeSummary.text, '1 expense · Routers · PKR 12,000 · Test Traders');
  assert.deepEqual(model.warnings, []);
  for (const field of model.fields) assert.ok(field.input, `${field.key} must be an editable input`);
});

test('buildReviewModel (payment): matched customer, target month, exact write summary', () => {
  const model = buildReviewModel(EASYPAISA_TEXT, {
    state: testState(),
    operatorNumbers: ['03012345679'],
    referenceDate: REF
  });
  assert.equal(model.type, 'payment');
  assert.equal(model.customer.status, 'matched');
  assert.equal(model.customer.match.id, 'cust-test-1');
  assert.equal(model.targetMonth, '2026-12');
  assert.deepEqual(model.warnings, []);
  assert.equal(model.writeSummary.text, 'Payment PKR 3,000 → #1 Test Customer · 2026-12 · TID TID-TEST-001');
  for (const field of model.fields) assert.ok(field.input, `${field.key} must be an editable input`);
});

test('buildReviewModel (payment): wrong receiver, duplicate TID, not-found and shared phones warn', () => {
  const wrongReceiver = buildReviewModel(EASYPAISA_TEXT, {
    state: testState(),
    operatorNumbers: ['03012345670'],
    referenceDate: REF
  });
  assert.ok(wrongReceiver.warnings.some(w => w.code === 'wrong-receiver'));

  const dupState = testState();
  dupState.customers[0].bills[0].payments.push({ transactionId: 'TID-TEST-001', amount: 3000 });
  const dup = buildReviewModel(EASYPAISA_TEXT, { state: dupState, operatorNumbers: ['03012345679'], referenceDate: REF });
  const dupWarning = dup.warnings.find(w => w.code === 'dup-tid');
  assert.ok(dupWarning);
  assert.equal(dupWarning.dup.customerNumber, '1');

  const notFound = buildReviewModel(EASYPAISA_TEXT, { state: testState([]), operatorNumbers: ['03012345679'], referenceDate: REF });
  assert.equal(notFound.customer.status, 'not-found');
  assert.ok(notFound.warnings.some(w => w.code === 'customer-not-found'));

  const shared = buildReviewModel(EASYPAISA_TEXT, {
    // Both customers share the phone AND the name — the sender name
    // cannot disambiguate either (a name that singles one customer
    // out DOES resolve a shared phone; see the name-match tests).
    state: testState([testCustomer(), testCustomer({ id: 'cust-test-2', customerNumber: '2' })]),
    operatorNumbers: ['03012345679'],
    referenceDate: REF
  });
  assert.equal(shared.customer.status, 'ambiguous');
  assert.ok(shared.warnings.some(w => w.code === 'customer-shared'));
});

test('buildReviewModel (payment): a sent-direction receipt warns and is never a received payment', () => {
  const sent = EASYPAISA_TEXT.replace('Money Transfer from Easypaisa', 'Money Transfer to Easypaisa');
  const model = buildReviewModel(sent, { state: testState(), operatorNumbers: ['03012345679'], referenceDate: REF });
  assert.equal(model.extraction.txn.direction, 'Sent');
  assert.ok(model.warnings.some(w => w.code === 'sent-direction'));
});

test('buildReviewModel (unknown): empty text offers a manual type pick, no fields', () => {
  const model = buildReviewModel('', { state: testState(), referenceDate: REF });
  assert.equal(model.type, 'unknown');
  assert.equal(model.fields.length, 0);
  assert.ok(model.warnings.some(w => w.code === 'no-text'));
  assert.equal(buildWriteSummary(model), null);
});

test('buildReviewModel accepts a forced type (manual pick) and rebuilds the fields', () => {
  const model = buildReviewModel(SHOP_TEXT, { state: testState(), referenceDate: REF, type: 'payment' });
  assert.equal(model.type, 'payment');
  assert.equal(model.classification.signals[0], 'manual-pick');
  // No parseable receipt in a shop bill: all fields are empty inputs, not a crash.
  assert.ok(model.fields.length > 0);
  assert.ok(model.fields.every(f => f.confidence === 'missing'));
});

// ---------------------------------------------------------------------------
// Edit merge
// ---------------------------------------------------------------------------

test('applyReviewEdits merges corrected values — high-confidence fields are editable too', () => {
  const model = buildReviewModel(NAYATEL_TEXT, { state: testState(), providersData: { providers: [] }, referenceDate: REF });
  const edited = applyReviewEdits(model, { amount: '60000', method: 'Easypaisa' });
  assert.equal(edited.amount, 60000);
  assert.equal(edited.method, 'Easypaisa');
  assert.equal(edited.date, '2026-11-01');
  assert.equal(edited.provider, 'Nayatel');

  const shopModel = buildReviewModel(SHOP_TEXT, { state: testState(), referenceDate: REF });
  const shopEdited = applyReviewEdits(shopModel, { total: '12500' });
  assert.equal(shopEdited.total, 12500);
  assert.equal(shopEdited.totalMismatch, true);
  const shopEditedLines = applyReviewEdits(shopModel, {}, [{ name: 'Fiber Router 3101 XPON', qty: 2, unitPrice: 3000, lineTotal: 6000, confidence: 'high' }]);
  assert.equal(shopEditedLines.lines[0].qty, 2);
  assert.equal(shopEditedLines.total, 6000);

  const payModel = buildReviewModel(EASYPAISA_TEXT, { state: testState(), operatorNumbers: ['03012345679'], referenceDate: REF });
  const payEdited = applyReviewEdits(payModel, { tid: 'TID-TEST-002', amount: '2500' });
  assert.equal(payEdited.txn.txnId, 'TID-TEST-002');
  assert.equal(payEdited.txn.amount, 2500);
  assert.equal(payEdited.month, '2026-12');
});

// ---------------------------------------------------------------------------
// Photo se Hisaab ADVANCED (2026-12-01): app receipts, electricity,
// name match, fiber stock keywords. Synthetic fixtures only — the
// pattern-fake 03012345678 family, fake names and fake TIDs.
// ---------------------------------------------------------------------------

const JAZZCASH_APP_TEXT = [
  'Transaction Successful',
  'Transaction ID #12345678902',
  '01-Dec-2026, 6:43 PM',
  'JazzCash Account',
  'You have received money.',
  'Received by',
  'Test Receiver',
  '03012345678',
  'Sent by',
  'Test Sender',
  'PK12JAZZ****3456',
  'Charges',
  'Amount Rs. 2500.00',
  'Fee Rs. 0.00',
  'Total Amount Rs. 2,500.00'
].join('\n');

// Same section layout, but the sender is the test customer and the
// sender account is masked — the phone can never match; the name must.
const APP_RECEIPT_NAME_TEXT = [
  'Transaction Successful',
  'Transaction ID #12345678904',
  '01-Dec-2026, 6:43 PM',
  'easypaisa Account',
  'You have received money.',
  'Received by',
  'Test Receiver',
  '03012345679',
  'Sent by',
  'Test Customer',
  'PK12EASY****3456',
  'Charges',
  'Amount Rs. 3000.00',
  'Fee Rs. 0.00',
  'Total Amount Rs. 3,000.00'
].join('\n');

const ELECTRICITY_TEXT = [
  'IESCO ELECTRICITY BILL',
  'Consumer No: 12345678901234',
  'Billing Period: Nov 2026',
  'Amount Due Rs. 8450',
  'Total Amount Rs. 8450',
  'Due Date: 15-Dec-2026'
].join('\n');

test('classifyPhotoText picks electricity for a disco bill, Nayatel still wins on its own keyword', () => {
  assert.equal(classifyPhotoText(ELECTRICITY_TEXT).type, 'electricity');
  // A Nayatel bill carries a consumer number too — the weak
  // consumer-ref signal (+1) must not steal it from Nayatel (+3).
  assert.equal(classifyPhotoText(NAYATEL_TEXT + '\nConsumer No: 1234567890').type, 'nayatel');
  // A shop bill selling items "by units" must not read as electricity.
  assert.equal(classifyPhotoText(SHOP_TEXT + '\n2 units cable').type, 'shop');
});

test('extractElectricityBill reads amount + month; the reference goes in the note only, never as an ID', () => {
  const extraction = extractElectricityBill(ELECTRICITY_TEXT, REF);
  assert.equal(extraction.type, 'electricity');
  assert.equal(extraction.amount, 8450);
  assert.equal(extraction.billMonth, '2026-11');
  assert.equal(extraction.note, 'Ref: 12345678901234');
  assert.equal(extraction.confidence.amount, 'high');
  assert.equal(extraction.confidence.billMonth, 'high');
  // H2 guard: no bill-ID field — the reference is note text only.
  assert.ok(!Object.keys(extraction).some(k => /billid|providerbillid/i.test(k)), 'no providerBillId on a scanned electricity bill');
  assert.equal(buildElectricityExpenseFields(extraction).category, 'Electricity', 'the existing Electricity category is used — no new category');
});

test('buildReviewModel (electricity): fields + write summary', () => {
  const model = buildReviewModel(ELECTRICITY_TEXT, { state: testState(), referenceDate: REF });
  assert.equal(model.type, 'electricity');
  assert.equal(model.fields.find(f => f.key === 'amount').value, 8450);
  assert.equal(model.fields.find(f => f.key === 'billMonth').value, '2026-11');
  assert.equal(model.fields.find(f => f.key === 'provider').value, 'Electricity');
  assert.equal(model.writeSummary.kind, 'electricity');
  assert.equal(model.writeSummary.text, '1 expense · Electricity · PKR 8,450 · Electricity bill');
  for (const field of model.fields) assert.ok(field.input, `${field.key} must be an editable input`);
  const edited = applyReviewEdits(model, { amount: '9000' });
  assert.equal(edited.amount, 9000);
  assert.equal(edited.provider, 'Electricity');
});

test('buildReviewModel (payment): a masked sender matches by NAME, matchBy is name', () => {
  const model = buildReviewModel(APP_RECEIPT_NAME_TEXT, {
    state: testState(),
    operatorNumbers: ['03012345679'],
    referenceDate: REF
  });
  assert.equal(model.type, 'payment');
  assert.equal(model.extraction.txn.senderNumber, '', 'the masked sender account yields no phone');
  assert.equal(model.extraction.txn.senderName, 'Test Customer', 'the sender name reads from the Sent section');
  assert.equal(model.customer.status, 'matched');
  assert.equal(model.customer.match.id, 'cust-test-1');
  assert.equal(model.customer.matchBy, 'name', 'the match came from the name, not the phone');
  assert.equal(model.targetMonth, '2026-12');
  assert.ok(!model.warnings.some(w => w.code === 'customer-not-found'), 'a name match is not a not-found');
  assert.equal(model.fields.find(f => f.key === 'senderNumber').value, '');
  assert.equal(model.fields.find(f => f.key === 'senderNumber').confidence, 'missing');
  assert.equal(model.writeSummary.text, 'Payment PKR 3,000 → #1 Test Customer · 2026-12 · TID 12345678904');
});

test('buildReviewModel (payment): an ambiguous sender name never auto-picks', () => {
  const two = testState([
    testCustomer(),
    testCustomer({ id: 'cust-test-2', customerNumber: '2', phone: '03012345670' })
  ]);
  const model = buildReviewModel(APP_RECEIPT_NAME_TEXT, {
    state: two,
    operatorNumbers: ['03012345679'],
    referenceDate: REF
  });
  assert.equal(model.customer.status, 'ambiguous');
  assert.equal(model.customer.match, null, 'two customers share the name — the picker decides');
  assert.equal(model.customer.ambiguous, true);
  assert.ok(model.warnings.some(w => w.code === 'customer-shared'));
});

test('buildReviewModel (payment): Total != Amount + Fee warns', () => {
  const mismatch = APP_RECEIPT_NAME_TEXT.replace('Total Amount Rs. 3,000.00', 'Total Amount Rs. 3,200.00');
  const model = buildReviewModel(mismatch, {
    state: testState(),
    operatorNumbers: ['03012345679'],
    referenceDate: REF
  });
  assert.equal(model.extraction.txn.totalMismatch, true, 'the parser flags the mismatch');
  assert.ok(model.warnings.some(w => w.code === 'payment-total-mismatch'), 'the review warns the operator to check the figures');
  assert.equal(model.extraction.txn.amount, 3000, 'the amount stays the Charges Amount');
});

test('JazzCash app receipt parses through the review model', () => {
  const model = buildReviewModel(JAZZCASH_APP_TEXT, {
    state: testState(),
    operatorNumbers: ['03012345678'],
    referenceDate: REF
  });
  assert.equal(model.type, 'payment');
  assert.equal(model.extraction.app, 'JazzCash');
  assert.equal(model.extraction.txn.txnId, '12345678902');
  assert.equal(model.extraction.txn.amount, 2500);
  assert.equal(model.extraction.txn.senderName, 'Test Sender');
  assert.equal(model.extraction.txn.senderNumber, '', 'the masked JazzCash sender account is absent');
  assert.equal(model.extraction.txn.receiverNumber, '03012345678');
  assert.equal(model.extraction.txn.direction, 'Received');
});

test('JazzCash From/To lines: a phone From is a number, a name To is a name', () => {
  const txn = parseJazzCashText([
    'JazzCash',
    'Transaction ID 12345678903',
    'From: 03012345671',
    'To: Test Receiver',
    'Amount Rs. 1500',
    'Date: 01 Dec 2026'
  ].join('\n'));
  assert.equal(txn.parsed, true);
  assert.equal(txn.senderNumber, '03012345671');
  assert.equal(txn.senderName, '');
  assert.equal(txn.receiverNumber, '');
  assert.equal(txn.receiverName, 'Test Receiver', 'the name-valued To line is kept as the name');
});

test('mapShopLineToInventoryCategory covers the fiber stock list', () => {
  assert.equal(mapShopLineToInventoryCategory('SC/APC Patch Cord 3m'), 'Fiber cable', 'a patch cord stocks as fiber cable');
  assert.equal(mapShopLineToInventoryCategory('SC APC Fast Connector'), 'Connector');
  assert.equal(mapShopLineToInventoryCategory('Fiber Connector SC'), 'Connector', 'a fiber connector is a connector, not a cable');
  assert.equal(mapShopLineToInventoryCategory('1x8 PLC Splitter'), 'Other', 'a splitter stocks under Other — no dedicated category exists');
  assert.equal(mapShopLineToInventoryCategory('Fiber taar 100m'), 'Fiber cable', 'bare fiber / taar stocks as fiber cable');
  assert.equal(mapShopLineToInventoryCategory('Drop cable 50m'), 'Fiber cable');
  assert.equal(mapShopLineToInventoryCategory('Fiber Router 3101 XPON'), 'Router');
  assert.equal(mapShopLineToInventoryCategory('ONU Huawei'), 'ONU');
  assert.equal(mapShopLineToInventoryCategory('12V Charger'), null, 'a charger is not stock');
});
