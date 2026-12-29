import test from 'node:test';
import assert from 'node:assert/strict';

import { TRANSLATIONS } from '../nav-language.js';
import { calculateDashboard } from '../core.js';
import {
  buildBusinessMashirAggregate, buildMashirPrompt,
  saveMashirAdvice, loadMashirAdvice, saveMashirRoadmap, loadMashirRoadmap,
  MASHIR_ADVICE_STORAGE_KEY, MASHIR_ROADMAP_STORAGE_KEY
} from '../business-mashir.js';
import { initBusinessMashirCard } from '../business-mashir-ui.js';
import {
  addGeminiKey, addGeminiKeysBulk, getGeminiKeys, removeGeminiKey,
  removeAllGeminiKeys, renameGeminiKey, setGeminiKeyEnabled,
  recordKeyTest, markKeyActive, GEMINI_KEYS_STORAGE_KEY
} from '../gemini-keys.js';
import { initGeminiKeysSettingsModal } from '../gemini-keys-settings.js';

// Pattern-fake data only — never a real customer, never a real key.
const REF_JAN = new Date(2027, 0, 15); // 15 Jan 2027, local
const REF_DEC = new Date(2026, 11, 15); // 15 Dec 2026, local
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    _data: data
  };
}

// Storage jo likhnay par nakam ho: throw, khamosh no-op, ya ghalat value.
function failingStorage(mode = 'throw', failKeys = null) {
  const inner = fakeStorage();
  return {
    getItem: (k) => inner.getItem(k),
    setItem: (k, v) => {
      if (failKeys && !failKeys.includes(k)) { inner.setItem(k, v); return; }
      if (mode === 'throw') throw new Error('storage full');
      if (mode === 'noop') return;
      inner.setItem(k, 'corrupt-value');
    },
    removeItem: (k) => inner.removeItem(k),
    _data: inner._data,
    _inner: inner
  };
}

/* ---------- (1) expected profit: complete profiles gintee ---------- */

test('batch23 khooji: 2 active 1 complete — munafa 700 payload mein nahi jata', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      { id: 'c-1', archived: false, bills: [] },
      { id: 'c-2', archived: false, bills: [] }
    ],
    expenses: []
  }, {
    referenceDate: REF_DEC,
    dashboard: { expectedMonthlyPackageProfit: 700, totalCustomers: 2, incompleteProfitProfiles: 1 }
  });
  assert.equal(payload.customers.active, 2);
  assert.equal(payload.munafa.expectedPackageProfit, null);
  assert.ok(payload.headlineSuppressed.includes('munafa.expectedPackageProfit'));
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  assert.ok(!wire.includes('700'), 'ek customer ka munafa serialized payload mein khul gaya');
});

test('batch23 khooji: 2 complete profiles — majmooi munafa exact jata hai', () => {
  const state = {
    customers: [
      { id: 'c-1', archived: false, bills: [] },
      { id: 'c-2', archived: false, bills: [] }
    ],
    expenses: []
  };
  const byIncomplete = buildBusinessMashirAggregate(state, {
    referenceDate: REF_DEC,
    dashboard: { expectedMonthlyPackageProfit: 700, totalCustomers: 2, incompleteProfitProfiles: 0 }
  });
  assert.equal(byIncomplete.munafa.expectedPackageProfit, 700);
  assert.ok(!(byIncomplete.headlineSuppressed ?? []).includes('munafa.expectedPackageProfit'));
  const byDirect = buildBusinessMashirAggregate(state, {
    referenceDate: REF_DEC,
    dashboard: { expectedMonthlyPackageProfit: 700, completeProfitProfiles: 2 }
  });
  assert.equal(byDirect.munafa.expectedPackageProfit, 700);
});

test('batch23 khooji: complete gintee na ho ya shak wali ho to suppress safe', () => {
  const state = {
    customers: Array.from({ length: 5 }, (_, i) => ({ id: `c-${i}`, archived: false, bills: [] })),
    expenses: []
  };
  for (const dashboard of [
    { expectedMonthlyPackageProfit: 700 },
    { expectedMonthlyPackageProfit: 700, incompleteProfitProfiles: 1 },
    { expectedMonthlyPackageProfit: 700, totalCustomers: 2, incompleteProfitProfiles: 3 },
    { expectedMonthlyPackageProfit: 700, totalCustomers: 5, incompleteProfitProfiles: 4.5 },
    { expectedMonthlyPackageProfit: 700, completeProfitProfiles: '5' },
    { expectedMonthlyPackageProfit: 700, completeProfitProfiles: 1 },
    { expectedMonthlyPackageProfit: -700, completeProfitProfiles: 0 }
  ]) {
    const payload = buildBusinessMashirAggregate(state, { referenceDate: REF_DEC, dashboard });
    assert.equal(payload.munafa.expectedPackageProfit, null, JSON.stringify(dashboard));
    assert.ok(payload.headlineSuppressed.includes('munafa.expectedPackageProfit'));
    assert.ok(!JSON.stringify(payload).includes('700'));
  }
  // Profit hi na ho to suppression ka jhoota nishan bhi nahi.
  const none = buildBusinessMashirAggregate(state, { referenceDate: REF_DEC, dashboard: {} });
  assert.equal(none.munafa.expectedPackageProfit, null);
  assert.ok(!(none.headlineSuppressed ?? []).includes('munafa.expectedPackageProfit'));
  // Local chart phone par asal number, prompt mein kabhi nahi.
  const chart = buildBusinessMashirAggregate(state, {
    referenceDate: REF_DEC, forLocalChart: true,
    dashboard: { expectedMonthlyPackageProfit: 700, completeProfitProfiles: 1 }
  });
  assert.equal(chart.munafa.expectedPackageProfit, 700);
  assert.ok(!buildMashirPrompt(chart).includes('700'));
});

/* ---------- (2) allocation parity: dashboard engine ---------- */

function advanceCustomers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `c-adv-${i}`, name: `PatternFakeName${i}`, archived: false,
    bills: [
      { month: '2026-12', dueAmount: 1000, payments: [
        { id: `p-adv-${i}`, date: '2027-01-05', amount: 2000 }
      ] },
      { month: '2027-01', dueAmount: 1000, payments: [] }
    ]
  }));
}

test('batch23 khooji: Jan payment 2000 Dec+Jan — engine baqi 0, paid, settlement 100', () => {
  const state = { customers: advanceCustomers(2), expenses: [] };
  const dashboard = calculateDashboard(state, REF_JAN);
  assert.equal(dashboard.totalDue, 0);
  const payload = buildBusinessMashirAggregate(state, { referenceDate: REF_JAN, dashboard });
  assert.deepEqual(payload.baqi, { current: 0, previous: 0, total: 0 });
  assert.equal(payload.baqi.total, dashboard.totalDue);
  assert.deepEqual(payload.currentMonthBills, { paid: 2, partial: 0, unpaid: 0 });
  assert.equal(payload.billed.current, 2000);
  assert.equal(payload.collection.current, 4000);
  // Cash rate purani wasooli samait 200 hai, settlement engine se 100.
  assert.equal(payload.collectionRatePercent, 200);
  assert.equal(payload.currentMonthSettlementPercent, 100);
  assert.deepEqual(payload.collectionBreakdown.current, {
    billCash: 4000, ticketCharges: 0, addonCharges: 0, manualBaqayaSettled: 0
  });
  // Ek customer par bhi baqi/count engine wala hai, raqam roki gayi.
  const single = buildBusinessMashirAggregate(
    { customers: advanceCustomers(1), expenses: [] }, { referenceDate: REF_JAN });
  assert.deepEqual(single.baqi, { current: 0, previous: 0, total: 0 });
  assert.deepEqual(single.currentMonthBills, { paid: 1, partial: 0, unpaid: 0 });
  assert.equal(single.collection.current, null);
});

test('batch23 khooji: discount engine se lagta hai — paid aur partial exact', () => {
  const paidState = {
    customers: [0, 1].map((i) => ({
      id: `c-d-${i}`, archived: false,
      bills: [{ month: '2027-01', dueAmount: 1000, payments: [
        { id: `p-d-${i}`, date: '2027-01-06', amount: 800, discount: 200 }
      ] }]
    })),
    expenses: []
  };
  const paid = buildBusinessMashirAggregate(paidState, { referenceDate: REF_JAN });
  assert.deepEqual(paid.baqi, { current: 0, previous: 0, total: 0 });
  assert.deepEqual(paid.currentMonthBills, { paid: 2, partial: 0, unpaid: 0 });
  assert.equal(paid.collection.current, 1600);
  assert.equal(paid.currentMonthSettlementPercent, 80);

  const partialState = {
    customers: [0, 1].map((i) => ({
      id: `c-p-${i}`, archived: false,
      bills: [{ month: '2027-01', dueAmount: 1000, payments: [
        { id: `p-p-${i}`, date: '2027-01-06', amount: 0, discount: 500 }
      ] }]
    })),
    expenses: []
  };
  const partial = buildBusinessMashirAggregate(partialState, { referenceDate: REF_JAN });
  assert.equal(partial.baqi.current, 1000);
  assert.deepEqual(partial.currentMonthBills, { paid: 0, partial: 2, unpaid: 0 });
});

test('batch23 khooji: voided har shakl bahar, false/0 wali receipt andar', () => {
  const state = {
    customers: [
      { id: 'c-v-1', archived: false, bills: [
        { month: '2026-12', dueAmount: 1000, payments: [
          { id: 'p-v-1', date: '2026-12-05', amount: 1000, voided: 'yes' }
        ] },
        { month: '2027-01', dueAmount: 1000, payments: [
          { id: 'p-v-2', date: '2027-01-05', amount: 1000, voided: 'false' }
        ] }
      ] },
      { id: 'c-v-2', archived: false, bills: [
        { month: '2026-12', dueAmount: 1000, payments: [
          { id: 'p-v-3', date: '2026-12-06', amount: 1000, voided: 1 }
        ] },
        { month: '2027-01', dueAmount: 1000, payments: [
          { id: 'p-v-4', date: '2027-01-06', amount: 1000, voided: '0' }
        ] }
      ] }
    ],
    expenses: []
  };
  const dashboard = calculateDashboard(state, REF_JAN);
  const payload = buildBusinessMashirAggregate(state, { referenceDate: REF_JAN });
  assert.equal(payload.collection.previous, 0);
  assert.equal(payload.collection.previous, dashboard.previousMonthCollection);
  assert.equal(payload.baqi.previous, 2000);
  assert.equal(payload.collection.current, 2000);
  assert.equal(payload.baqi.current, 0);
  assert.deepEqual(payload.currentMonthBills, { paid: 2, partial: 0, unpaid: 0 });
});

test('batch23 khooji: duplicate payment copy aur duplicate bill mahina dedupe', () => {
  const copyState = {
    customers: [0, 1].map((i) => ({
      id: `c-copy-${i}`, archived: false,
      bills: [
        { month: '2026-12', dueAmount: 1000, payments: [
          { id: `p-copy-${i}`, date: '2027-01-05', amount: 1000 }
        ] },
        { month: '2027-01', dueAmount: 1000, payments: [
          { id: `p-copy-${i}`, date: '2027-01-05', amount: 1000 }
        ] }
      ]
    })),
    expenses: []
  };
  const dashboard = calculateDashboard(copyState, REF_JAN);
  const payload = buildBusinessMashirAggregate(copyState, { referenceDate: REF_JAN, dashboard });
  assert.equal(payload.collection.current, 2000, 'copy do dafa cash ban gayi');
  assert.equal(payload.baqi.previous, 0);
  assert.equal(payload.baqi.current, 2000);
  assert.equal(payload.baqi.total, dashboard.totalDue);
  assert.deepEqual(payload.currentMonthBills, { paid: 0, partial: 0, unpaid: 2 });

  const dupBillState = {
    customers: [0, 1].map((i) => ({
      id: `c-dup-${i}`, archived: false,
      bills: [
        { month: '2027-01', dueAmount: 1000, payments: [] },
        { month: '2027-01', dueAmount: 1000, payments: [] }
      ]
    })),
    expenses: []
  };
  const dup = buildBusinessMashirAggregate(dupBillState, { referenceDate: REF_JAN });
  assert.equal(dup.billed.current, 2000);
  assert.equal(dup.baqi.current, 2000);
  assert.deepEqual(dup.currentMonthBills, { paid: 0, partial: 0, unpaid: 2 });
});

function chargesCustomer(i, amounts) {
  return {
    id: `c-ch-${i}`, archived: false,
    connectionFee: amounts.fee, connectionFeeCollected: amounts.collected,
    manualBaqaya: [{ id: `MBQ-10${i}`, amount: amounts.manualEntry, date: '2026-12-01' }],
    bills: [{ month: '2027-01', dueAmount: 1000, payments: [{
      id: `p-ch-${i}`, date: '2027-01-07',
      amount: 1000 + amounts.ticket + amounts.addon + amounts.manualSettled,
      ticketCharges: [{ ticketId: 'TKT-101', amount: amounts.ticket }],
      addonCharges: [{ boostId: 'BST-101', amount: amounts.addon }],
      manualBaqayaSettlements: [{ entryId: `MBQ-10${i}`, amount: amounts.manualSettled }]
    }] }]
  };
}

test('batch23 khooji: charges/manual/install alag labelled, total dashboard barabar', () => {
  const amounts = { ticket: 200, addon: 100, manualSettled: 200, manualEntry: 500, fee: 8000, collected: 3000 };
  const state = { customers: [chargesCustomer(1, amounts), chargesCustomer(2, amounts)], expenses: [] };
  const dashboard = calculateDashboard(state, REF_JAN);
  assert.equal(dashboard.totalDue, 600); // manual 300+300, bill baqi 0
  const payload = buildBusinessMashirAggregate(state, { referenceDate: REF_JAN, dashboard });
  assert.equal(payload.baqi.total, dashboard.totalDue);
  assert.equal(payload.baqi.current, 0);
  assert.deepEqual(payload.currentMonthBills, { paid: 2, partial: 0, unpaid: 0 });
  assert.equal(payload.collection.current, 3000);
  assert.deepEqual(payload.collectionBreakdown.current, {
    billCash: 2000, ticketCharges: 400, addonCharges: 200, manualBaqayaSettled: 400
  });
  assert.deepEqual(payload.otherDues, {
    manualBaqaya: 600, installationFeePendingRecorded: 10000
  });
  assert.ok(buildMashirPrompt(payload)
    .includes('installationFeePendingRecorded baqi.total mein shamil nahi'));
});

test('batch23 khooji: ek customer ke charges/manual/install sab roke gaye', () => {
  const amounts = { ticket: 234, addon: 123, manualSettled: 345, manualEntry: 987, fee: 8765, collected: 1234 };
  const payload = buildBusinessMashirAggregate(
    { customers: [chargesCustomer(1, amounts)], expenses: [] }, { referenceDate: REF_JAN });
  assert.deepEqual(payload.collectionBreakdown.current, {
    billCash: null, ticketCharges: null, addonCharges: null, manualBaqayaSettled: null
  });
  assert.deepEqual(payload.otherDues, {
    manualBaqaya: null, installationFeePendingRecorded: null
  });
  for (const field of ['collectionBreakdown.current', 'otherDues.manualBaqaya',
    'otherDues.installationFeePendingRecorded', 'baqi.total']) {
    assert.ok(payload.headlineSuppressed.includes(field), `suppressed missing: ${field}`);
  }
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  for (const secret of ['234', '345', '642', '7531', '1702']) {
    assert.ok(!wire.includes(secret), `payload leaked: ${secret}`);
  }
  // Collected record na ho to installation pending andaza nahi banta.
  const unknown = buildBusinessMashirAggregate({
    customers: [0, 1].map((i) => ({
      id: `c-inst-${i}`, archived: false, connectionFee: 8000,
      connectionFeeCollected: null, bills: []
    })),
    expenses: []
  }, { referenceDate: REF_JAN });
  assert.equal(unknown.otherDues.installationFeePendingRecorded, 0);
});

test('batch23 khooji: Khooji number dashboard engine ke barabar (mila jula ledger)', () => {
  const state = {
    customers: [
      { id: 'c-a', archived: false, monthlySellingAmount: 2000, monthlyPurchaseCost: 1300,
        bills: [
          { month: '2026-12', dueAmount: 1000, payments: [
            { id: 'p-a', date: '2027-01-05', amount: 2000 }] },
          { month: '2027-01', dueAmount: 1000, payments: [] }
        ] },
      { id: 'c-b', archived: false, monthlySellingAmount: 1800, monthlyPurchaseCost: 1200,
        manualBaqaya: [{ id: 'MBQ-202', amount: 200, date: '2026-12-01' }],
        bills: [
          { month: '2026-12', dueAmount: 1000, payments: [
            { id: 'p-b1', date: '2026-12-10', amount: 1000 }] },
          { month: '2027-01', dueAmount: 1000, payments: [
            { id: 'p-b2', date: '2027-01-06', amount: 500, discount: 100 }] }
        ] },
      { id: 'c-c', archived: false, monthlySellingAmount: 1500, monthlyPurchaseCost: null,
        manualBaqaya: [{ id: 'MBQ-201', amount: 400, date: '2026-12-01' }],
        bills: [
          { month: '2026-12', dueAmount: 1000, payments: [
            { id: 'p-c1', date: '2026-12-11', amount: 1000 }] },
          { month: '2027-01', dueAmount: 1000, payments: [] }
        ] },
      { id: 'c-d', archived: true, bills: [
        { month: '2027-01', dueAmount: 1000, payments: [
          { id: 'p-d', date: '2027-01-07', amount: 1000 }] }
      ] }
    ],
    expenses: []
  };
  const dashboard = calculateDashboard(state, REF_JAN);
  const payload = buildBusinessMashirAggregate(state, { referenceDate: REF_JAN, dashboard });
  assert.equal(payload.customers.active, dashboard.totalCustomers);
  assert.equal(payload.baqi.total, dashboard.totalDue);
  assert.equal(payload.baqi.total, 2000);
  assert.equal(payload.baqi.current, 1400);
  assert.equal(payload.baqi.previous, 0);
  assert.equal(payload.collection.current, 3500);
  assert.equal(payload.collection.previous, dashboard.previousMonthCollection);
  assert.equal(payload.collection.previous, 2000);
  assert.equal(payload.billed.current, 3000);
  assert.deepEqual(payload.currentMonthBills, { paid: 1, partial: 1, unpaid: 1 });
  assert.equal(payload.currentMonthSettlementPercent, 50);
  assert.equal(payload.collectionRatePercent, 116.7);
  assert.equal(payload.munafa.expectedPackageProfit, dashboard.expectedMonthlyPackageProfit);
  assert.equal(payload.munafa.expectedPackageProfit, 1300);
  assert.equal(payload.otherDues.manualBaqaya, 600); // do customer ka majmooi manual
});

/* ---------- (3) storage fail: jhoota paighaam nahi ---------- */

test('batch23 khooji: key add storage fail par ok nahi, key value kahin nahi', () => {
  for (const mode of ['throw', 'noop', 'corrupt']) {
    const storage = failingStorage(mode);
    const result = addGeminiKey('A', 'pattern-key-storage-0001', storage);
    assert.deepEqual(result, { ok: false, error: 'storage' }, mode);
    assert.ok(!JSON.stringify(result).includes('pattern-key-storage-0001'));
    assert.deepEqual(getGeminiKeys(storage), []);
    const bulk = addGeminiKeysBulk('pattern-key-storage-0002\npattern-key-storage-0003', storage);
    assert.equal(bulk.addedCount, 0, mode);
    assert.equal(bulk.storageError, true, mode);
    assert.deepEqual(bulk.added, []);
    assert.ok(!JSON.stringify(bulk).includes('pattern-key-storage'));
  }
});

test('batch23 khooji: delete/rename/status storage fail par sach, key waisi ki waisi', () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-storage-0010', storage).entry;
  const realSet = storage.setItem;
  storage.setItem = () => { throw new Error('storage full'); };
  assert.equal(removeGeminiKey(entry.id, storage), false);
  assert.equal(removeAllGeminiKeys(storage), -1);
  assert.equal(renameGeminiKey(entry.id, 'Naya naam', storage), false);
  assert.equal(setGeminiKeyEnabled(entry.id, false, storage), false);
  assert.equal(recordKeyTest(entry.id, { status: 'ok' }, storage), null);
  assert.equal(markKeyActive(entry.id, storage), null);
  storage.setItem = realSet;
  const kept = getGeminiKeys(storage);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].label, 'A');
  assert.equal(kept[0].enabled, true);
  assert.equal(kept[0].status, 'unused');
  // Storage theek ho to delete sach mein hota hai.
  assert.equal(removeGeminiKey(entry.id, storage), true);
  assert.deepEqual(getGeminiKeys(storage), []);
});

test('batch23 khooji: advice/roadmap save read-back tasdeeq, fail par saved false', () => {
  for (const mode of ['throw', 'noop', 'corrupt']) {
    const storage = failingStorage(mode);
    const advice = saveMashirAdvice(
      { mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی', number: 'بقایا 3000' },
      storage, REF_DEC);
    assert.equal(advice.saved, false, mode);
    assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
    assert.equal(loadMashirAdvice(storage), null, mode);
    const roadmap = saveMashirRoadmap([{ text: 'Wasooli pehle', done: false }], storage);
    assert.equal(roadmap.saved, false, mode);
    assert.deepEqual(roadmap.steps, [{ text: 'Wasooli pehle', done: false }]);
    assert.deepEqual(loadMashirRoadmap(storage), [], mode);
  }
  const okStorage = fakeStorage();
  assert.equal(saveMashirAdvice({ mashwara: 'M', qadam: '', number: '' }, okStorage, REF_DEC).saved, true);
  assert.equal(loadMashirAdvice(okStorage).mashwara, 'M');
  assert.equal(saveMashirRoadmap([{ text: 'Step', done: true }], okStorage).saved, true);
  assert.deepEqual(loadMashirRoadmap(okStorage), [{ text: 'Step', done: true }]);
});

/* ---------- card flow: storage warning screen par ---------- */

function fakeElement(id) {
  const listeners = {};
  const el = {
    id, value: '', textContent: '', innerHTML: '', hidden: false, disabled: false,
    _attrs: {},
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type, event = {}) {
      const full = { ...event, target: event.target ?? el, preventDefault() {} };
      for (const fn of listeners[type] ?? []) fn(full);
    },
    setAttribute(name, value) { el._attrs[name] = value; },
    getAttribute(name) { return el._attrs[name] ?? null; },
    closest() { return null; }
  };
  return el;
}

function fakeDocument(ids) {
  const elements = {};
  for (const id of ids) elements[id] = fakeElement(id);
  return { getElementById: (id) => elements[id] ?? null, _elements: elements };
}

function fakeActionTarget(action) {
  const target = {
    getAttribute: (name) => (name === 'data-bm-action' ? action : null),
    closest: (selector) => (selector === '[data-bm-action]' ? target : null)
  };
  return target;
}

const CARD_IDS = ['businessMashirCard', 'bmKeyInput', 'bmQuestionInput', 'bmChart'];
const cardState = () => ({
  customers: [0, 1, 2].map((i) => ({
    id: `c-card-${i}`, archived: false,
    bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }]
  })),
  expenses: []
});

test('batch23 khooji: card par key save fail — storage paighaam, test nahi, key ghayab', async () => {
  const storage = failingStorage('throw', [GEMINI_KEYS_STORAGE_KEY]);
  const doc = fakeDocument(CARD_IDS);
  let fetchCalls = 0;
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false,
    fetchFn: async () => { fetchCalls += 1; return { ok: true, status: 200, json: async () => ({}) }; },
    getState: cardState
  });
  const card = doc._elements.businessMashirCard;
  doc._elements.bmKeyInput.value = 'pattern-key-card-storage-0001';
  card.fire('click', { target: fakeActionTarget('save-key') });
  await tick();
  assert.equal(fetchCalls, 0, 'save fail par test chal gaya');
  assert.ok(/was not saved|محفوظ نہیں ہوئی/.test(card.innerHTML), 'storage paighaam nahi dikha');
  assert.ok(!card.innerHTML.includes('pattern-key-card-storage-0001'));
  assert.deepEqual(getGeminiKeys(storage), []);
});

test('batch23 khooji: card par key delete fail — sach dikha, key maujood rahi', async () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-card-storage-0002', storage);
  const doc = fakeDocument(CARD_IDS);
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false, getState: cardState
  });
  const card = doc._elements.businessMashirCard;
  const realSet = storage.setItem;
  storage.setItem = () => { throw new Error('storage full'); };
  card.fire('click', { target: fakeActionTarget('delete-key') });
  await tick();
  assert.ok(/was not deleted|حذف نہیں ہوئی/.test(card.innerHTML), 'delete fail paighaam nahi dikha');
  storage.setItem = realSet;
  assert.equal(getGeminiKeys(storage).length, 1);
  assert.ok(card.innerHTML.includes('0002'), 'masked key card par rehni chahiye');
});

test('batch23 khooji: advice save fail — mashwara warning ke saath screen par', async () => {
  const storage = failingStorage('throw', [MASHIR_ADVICE_STORAGE_KEY]);
  addGeminiKey('A', 'pattern-key-card-storage-0003', storage);
  const doc = fakeDocument(CARD_IDS);
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false,
    provider: {
      id: 'gemini',
      ask: async () => ({
        ok: true,
        text: JSON.stringify({
          mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی بھیجیں',
          number: 'بقایا 3000', steps: ['وصولی پہلے']
        })
      })
    },
    getState: cardState
  });
  const card = doc._elements.businessMashirCard;
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(loadMashirAdvice(storage), null, 'advice save honay ka jhoota daawa');
  assert.ok(card.innerHTML.includes('وصولی پہلے رکھیں'), 'mashwara screen par nahi');
  assert.ok(/could not be saved in phone storage|محفوظ نہیں ہو سکا/.test(card.innerHTML),
    'storage warning screen par nahi');
  // Roadmap alag key par save ho gaya — woh sach bhi barqarar hai.
  assert.deepEqual(loadMashirRoadmap(storage), [{ text: 'وصولی پہلے', done: false }]);
});

test('batch23 khooji: roadmap tick save fail — warning, tick purani haalat par', async () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-card-storage-0004', storage);
  saveMashirRoadmap([{ text: 'Wasooli pehle', done: false }], storage);
  const doc = fakeDocument(CARD_IDS);
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false, getState: cardState
  });
  const card = doc._elements.businessMashirCard;
  const realSet = storage.setItem;
  storage.setItem = (k, v) => {
    if (k === MASHIR_ROADMAP_STORAGE_KEY) throw new Error('storage full');
    realSet(k, v);
  };
  card.fire('change', {
    target: { getAttribute: (name) => (name === 'data-bm-step' ? '0' : null) }
  });
  await tick();
  assert.ok(/roadmap steps could not be saved|روڈ میپ کے قدم/.test(card.innerHTML),
    'roadmap storage warning nahi dikhi');
  storage.setItem = realSet;
  assert.deepEqual(loadMashirRoadmap(storage), [{ text: 'Wasooli pehle', done: false }]);
});

test('batch23 khooji: settings bulk storage fail — paste rehta hai, gintee jhooti nahi', () => {
  const storage = failingStorage('throw', [GEMINI_KEYS_STORAGE_KEY]);
  const doc = fakeDocument([
    'geminiKeysSettingsModal', 'geminiKeysList', 'geminiKeysEmpty', 'geminiKeysCount',
    'geminiKeysMessage', 'geminiKeysAddForm', 'geminiNewKeyLabel', 'geminiNewKeyInput',
    'geminiNewKeyShowBtn', 'geminiKeysBulkInput', 'geminiKeysBulkAddBtn', 'geminiKeysBulkSummary',
    'closeGeminiKeysSettingsModalBtn', 'geminiKeysCloseFooterBtn', 'mobileMoreGeminiKeysBtn'
  ]);
  const controller = initGeminiKeysSettingsModal({ document: doc, storage });
  controller.open();
  doc._elements.geminiKeysBulkInput.value = 'pattern-key-settings-0001\npattern-key-settings-0002';
  doc._elements.geminiKeysBulkAddBtn.fire('click');
  assert.ok(/Could not save in phone storage|محفوظ نہیں ہو سکا/
    .test(doc._elements.geminiKeysMessage.textContent), 'storage paighaam nahi dikha');
  assert.ok(doc._elements.geminiKeysBulkInput.value.includes('pattern-key-settings-0001'),
    'paste dobara koshish ke liye rehna chahiye');
  assert.deepEqual(getGeminiKeys(storage), []);
  // Add form par bhi wahi sach, key input saaf nahi hota.
  doc._elements.geminiNewKeyInput.value = 'pattern-key-settings-0003';
  doc._elements.geminiKeysAddForm.fire('submit');
  assert.ok(/Could not save in phone storage|محفوظ نہیں ہو سکا/
    .test(doc._elements.geminiKeysMessage.textContent));
  assert.equal(doc._elements.geminiNewKeyInput.value, 'pattern-key-settings-0003');
});

test('batch23 khooji: naye storage label EN + UR, UR salees Urdu script mein', () => {
  for (const key of ['bm_key_limit', 'bm_storage_not_saved', 'bm_storage_key_save_failed',
    'bm_storage_key_delete_failed', 'bm_storage_advice_not_saved',
    'bm_storage_roadmap_not_saved', 'gemini_keys_storage_failed']) {
    assert.ok(TRANSLATIONS.en[key], `missing en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `missing ur ${key}`);
    assert.ok(/[\u0600-\u06FF]/.test(TRANSLATIONS.ur[key]), `ur ${key} Urdu script mein nahi`);
    assert.ok(!TRANSLATIONS.en[key].includes('pattern-key'), `en ${key} mein key value`);
    assert.ok(!TRANSLATIONS.ur[key].includes('pattern-key'), `ur ${key} mein key value`);
  }
});
