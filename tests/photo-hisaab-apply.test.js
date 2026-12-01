/**
 * photo-hisaab-apply.test.js - Photo se Hisaab: confirmed writes.
 *
 * Every apply function pushes a user-confirmed extraction through the
 * EXISTING write paths (addProviderBillMirror / addExpense +
 * addStockMovement / recordInboxPayment). Fake data only — the
 * pattern-fake 03012345678 family, "Test Traders", TID-TEST-001.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyScannedNayatelBill,
  applyScannedShopBill,
  applyScannedShopStock,
  applyScannedPayment,
  resolveOperatorNumbers,
  checkPaymentReceiver
} from '../photo-hisaab-apply.js';

const REF = new Date('2026-12-01T12:00:00+05:00');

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

function testState() {
  return { customers: [testCustomer()], expenses: [], inventoryItems: [], inventoryMovements: [] };
}

function easypaisaTxn(overrides = {}) {
  return {
    status: 'Parsed',
    parsed: true,
    type: 'Money Transfer from Easypaisa',
    txnId: 'TID-TEST-001',
    datetime: '01 Dec 2026',
    datetimeIso: '2026-12-01T00:00:00+05:00',
    date: '2026-12-01',
    senderName: 'Test Customer',
    senderNumber: '03012345678',
    receiverName: '',
    receiverNumber: '03012345679',
    amount: 3000,
    fee: 0,
    total: 3000,
    direction: 'Received',
    rawText: '',
    ...overrides
  };
}

// ---------------------------------------------------------------------------
// Receiver check
// ---------------------------------------------------------------------------

test('resolveOperatorNumbers normalizes the owner phone + Raast id, deduped', () => {
  assert.deepEqual(resolveOperatorNumbers({ ownerPhone: '03012345679', ownerRaastId: '03012345679' }), ['03012345679']);
  assert.deepEqual(resolveOperatorNumbers({ ownerPhone: '+92 301 2345679' }), ['03012345679']);
  assert.deepEqual(resolveOperatorNumbers({}), []);
  assert.deepEqual(resolveOperatorNumbers(), []);
});

test('checkPaymentReceiver: match ok, mismatch refused, unset means unchecked', () => {
  assert.deepEqual(checkPaymentReceiver(easypaisaTxn(), ['03012345679']), { ok: true, unchecked: false });
  assert.deepEqual(checkPaymentReceiver(easypaisaTxn(), ['03012345670']), { ok: false, unchecked: false });
  assert.deepEqual(checkPaymentReceiver(easypaisaTxn(), []), { ok: true, unchecked: true });
  assert.deepEqual(checkPaymentReceiver(easypaisaTxn({ receiverNumber: '' }), ['03012345679']), { ok: true, unchecked: true });
});

// ---------------------------------------------------------------------------
// Nayatel bill
// ---------------------------------------------------------------------------

test('applyScannedNayatelBill creates the provider, the bill and the mirror expense', () => {
  const result = applyScannedNayatelBill({
    providersData: { providers: [] },
    expenses: [],
    extraction: { provider: 'Nayatel', amount: 60575, date: '2026-11-01', billMonth: '2026-11', method: '', note: '' },
    referenceDate: REF
  });
  assert.equal(result.providers.providers.length, 1);
  assert.equal(result.providers.providers[0].name, 'Nayatel');
  assert.equal(result.bill.amount, 60575);
  assert.equal(result.bill.date, '2026-11-01');
  assert.equal(result.expense.amount, 60575);
  assert.equal(result.added, true);
  // A second identical bill is refused — same provider + date + amount.
  assert.throws(() => applyScannedNayatelBill({
    providersData: result.providers,
    expenses: result.expenses,
    extraction: { provider: 'Nayatel', amount: 60575, date: '2026-11-01', billMonth: '2026-11', method: '', note: '' },
    referenceDate: REF
  }), /already recorded/);
});

test('applyScannedNayatelBill resolves any fixed-list provider by name', () => {
  const result = applyScannedNayatelBill({
    providersData: { providers: [] },
    expenses: [],
    extraction: { provider: 'PTCL', amount: 1000, date: '2026-11-01', billMonth: '2026-11', method: '', note: '' },
    referenceDate: REF
  });
  assert.equal(result.providers.providers[0].name, 'PTCL');
  assert.equal(result.bill.amount, 1000);
});

// ---------------------------------------------------------------------------
// Shop bill
// ---------------------------------------------------------------------------

test('applyScannedShopBill writes one expense and a stock receive movement for the router line', () => {
  const extraction = {
    type: 'shop',
    shopName: 'Test Traders',
    date: '2026-12-01',
    lines: [{ name: 'Fiber Router 3101 XPON', qty: 4, unitPrice: 3000, lineTotal: 12000, confidence: 'high' }],
    total: 12000,
    sumOfLines: 12000,
    totalMismatch: false,
    category: 'Routers'
  };
  const result = applyScannedShopBill({ state: testState(), extraction, referenceDate: REF });
  assert.equal(result.state.expenses.length, 1);
  assert.equal(result.expense.amount, 12000);
  assert.equal(result.expense.category, 'Routers');
  assert.equal(result.expense.providerBillId, undefined, 'a shop row never carries providerBillId');
  assert.ok(result.expense.notes.includes('Fiber Router 3101 XPON x4 @ 3000'));
  assert.ok(result.expense.notes.includes('Shop: Test Traders'));
  assert.equal(result.stock.length, 1);
  assert.equal(result.stock[0].item.name, 'Fiber Router 3101 XPON');
  assert.equal(result.stock[0].item.category, 'Router');
  assert.equal(result.stock[0].createdItem, true);
  assert.equal(result.stock[0].movement.type, 'receive');
  assert.equal(result.stock[0].movement.quantity, 4);
  assert.equal(result.state.inventoryItems.length, 1);
  assert.equal(result.state.inventoryMovements.length, 1);
});

test('applyScannedShopBill reuses an existing stock item and skips non-stock lines', () => {
  const extraction = {
    type: 'shop',
    shopName: 'Test Traders',
    date: '2026-12-01',
    lines: [
      { name: 'Fiber Router 3101 XPON', qty: 1, unitPrice: 3000, lineTotal: 3000, confidence: 'high' },
      { name: '12V Charger', qty: 1, unitPrice: 500, lineTotal: 500, confidence: 'high' }
    ],
    total: 3500,
    sumOfLines: 3500,
    totalMismatch: false,
    category: 'Routers'
  };
  const first = applyScannedShopBill({ state: testState(), extraction, referenceDate: REF });
  assert.equal(first.stock.length, 1, 'the charger line creates no stock movement');
  const second = applyScannedShopBill({ state: first.state, extraction, referenceDate: REF });
  assert.equal(second.stock.length, 1);
  assert.equal(second.stock[0].createdItem, false, 'the router item is found, not duplicated');
  assert.equal(second.state.inventoryItems.length, 1);
  assert.equal(second.state.inventoryMovements.length, 2);
});

// Photo se Hisaab advanced: in Expenses mode the scanner still writes
// the stock on Confirm, while the expense itself is only prefilled
// into the native form — so the stock-only apply writes NO expense.
test('applyScannedShopStock writes ONLY the stock movements — no expense row', () => {
  const extraction = {
    type: 'shop',
    shopName: 'Test Traders',
    date: '2026-12-01',
    lines: [
      { name: 'Fiber Router 3101 XPON', qty: 2, unitPrice: 3000, lineTotal: 6000, confidence: 'high' },
      { name: 'SC/APC Patch Cord 3m', qty: 10, unitPrice: 150, lineTotal: 1500, confidence: 'high' },
      { name: '1x8 PLC Splitter', qty: 1, unitPrice: 2500, lineTotal: 2500, confidence: 'high' },
      { name: '12V Charger', qty: 1, unitPrice: 500, lineTotal: 500, confidence: 'high' }
    ],
    total: 10500,
    sumOfLines: 10500,
    totalMismatch: false,
    category: 'Routers'
  };
  const result = applyScannedShopStock({ state: testState(), extraction, referenceDate: REF });
  assert.equal(result.state.expenses.length, 0, 'the expense itself is only prefilled — the scanner never writes it');
  assert.equal(result.stock.length, 3, 'router + patch cord + splitter stock; the charger does not');
  assert.deepEqual(result.stock.map(s => s.item.category), ['Router', 'Fiber cable', 'Other']);
  assert.equal(result.state.inventoryItems.length, 3);
  assert.equal(result.state.inventoryMovements.length, 3);
  assert.ok(result.state.inventoryMovements.every(m => m.type === 'receive'));
  assert.ok(result.state.inventoryMovements.every(m => m.quantity >= 1));
});

// ---------------------------------------------------------------------------
// Payment receipt
// ---------------------------------------------------------------------------

test('applyScannedPayment records an Easypaisa receipt through the inbox path', () => {
  const state = testState();
  const result = applyScannedPayment({
    state,
    txn: easypaisaTxn(),
    customerId: 'cust-test-1',
    month: '2026-12',
    referenceDate: REF,
    method: 'Easypaisa'
  });
  const bill = result.nextState.customers[0].bills[0];
  assert.equal(bill.payments.length, 1);
  assert.equal(bill.payments[0].transactionId, 'TID-TEST-001');
  assert.equal(bill.payments[0].amount, 3000);
  assert.equal(bill.payments[0].method, 'Easypaisa');
  assert.equal(result.payment.transactionId, 'TID-TEST-001');
  // The same receipt twice is refused.
  assert.throws(() => applyScannedPayment({
    state: result.nextState,
    txn: easypaisaTxn(),
    customerId: 'cust-test-1',
    month: '2026-12',
    referenceDate: REF,
    method: 'Easypaisa'
  }), /already recorded/);
});

test('applyScannedPayment parameterises the method — JazzCash records as JazzCash', () => {
  const result = applyScannedPayment({
    state: testState(),
    txn: easypaisaTxn({ txnId: 'TID-TEST-002' }),
    customerId: 'cust-test-1',
    month: '2026-12',
    referenceDate: REF,
    method: 'JazzCash'
  });
  assert.equal(result.payment.method, 'JazzCash');
  assert.equal(result.nextState.customers[0].bills[0].payments[0].method, 'JazzCash');
});
