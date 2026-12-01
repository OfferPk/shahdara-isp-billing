// Receipt screenshot history: the PNG slip re-rendered 15 s after a
// payment is recorded, saved as a frozen copy (IndexedDB blob +
// localStorage metadata), searchable by receipt number or customer
// name, refreshable from the payment's current data, deletable
// without touching the payment. Fake data only — pattern-fake
// customer names/numbers/amounts, never anything from a real record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findReceipts } from '../receipt-finder.js';
import { findTransactionByReceiptNumber } from '../receipt-number-search.js';
import { TRANSLATIONS } from '../nav-language.js';
import {
  RECEIPT_IMAGE_DB_NAME,
  RECEIPT_IMAGE_STORE_NAME,
  RECEIPT_IMAGE_META_KEY,
  RECEIPT_IMAGE_PENDING_KEY,
  RECEIPT_IMAGE_SAVE_DELAY_MS,
  RECEIPT_IMAGE_PURGE_DELAY_MS,
  RECEIPT_IMAGE_MAX_SAVED,
  RECEIPT_IMAGE_MAX_FAILURES,
  RECEIPT_IMAGE_MAX_BYTES,
  createReceiptImageStore,
  loadReceiptImageMeta,
  saveReceiptImageMeta,
  loadReceiptImagePending,
  saveReceiptImagePending,
  sanitizeReceiptImageMetaRow,
  findReceiptImagePayment,
  receiptImageFingerprint,
  receiptImageIsStale,
  receiptImageEntries,
  createReceiptImageHistory,
} from '../receipt-image-history.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

function createFakeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    _map: map,
  };
}

function createMemoryStore() {
  const map = new Map();
  return {
    put: async (id, blob) => { map.set(id, blob); },
    get: async (id) => (map.has(id) ? map.get(id) : null),
    remove: async (id) => { map.delete(id); },
    _map: map,
  };
}

// Minimal fake IndexedDB: enough of the request/transaction surface
// for the store's open/put/get/remove paths (oncomplete fires only
// after every request in the transaction has settled).
function createFakeIndexedDB() {
  const databases = new Map();
  return {
    open(name) {
      const request = { result: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
      queueMicrotask(() => {
        let db = databases.get(name);
        const isNew = !db;
        if (isNew) { db = { stores: new Map() }; databases.set(name, db); }
        const database = {
          objectStoreNames: { contains: (storeName) => db.stores.has(storeName) },
          createObjectStore: (storeName) => { if (!db.stores.has(storeName)) db.stores.set(storeName, new Map()); },
          transaction: (storeName) => {
            const storeMap = db.stores.get(storeName);
            let pending = 0;
            const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
            const settle = () => { if (pending === 0) queueMicrotask(() => tx.oncomplete?.()); };
            const wrap = (apply) => {
              const req = { result: undefined, onsuccess: null, onerror: null };
              pending += 1;
              queueMicrotask(() => {
                try { req.result = apply(); } catch (err) { req.error = err; }
                pending -= 1;
                if (req.error) req.onerror?.();
                else req.onsuccess?.();
                settle();
              });
              return req;
            };
            tx.objectStore = () => ({
              put: (value) => wrap(() => { storeMap.set(value.paymentId, value); return undefined; }),
              get: (key) => wrap(() => storeMap.get(key)),
              delete: (key) => wrap(() => { storeMap.delete(key); return undefined; }),
            });
            return tx;
          },
        };
        request.result = database;
        if (isNew) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

function createFakeTimers(startMs = 0) {
  let now = startMs;
  let nextId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  return {
    now: () => now,
    timers: {
      setTimeout: (fn, ms) => { const id = nextId++; timeouts.set(id, { fn, at: now + ms }); return id; },
      clearTimeout: (id) => { timeouts.delete(id); },
      setInterval: (fn, ms) => { const id = nextId++; intervals.set(id, { fn, ms, at: now + ms }); return id; },
      clearInterval: (id) => { intervals.delete(id); },
    },
    async advance(ms) {
      now += ms;
      const due = [...timeouts.entries()].filter(([, entry]) => entry.at <= now).sort((a, b) => a[1].at - b[1].at);
      for (const [id, entry] of due) { timeouts.delete(id); await entry.fn(); }
    },
    pendingTimeouts: () => timeouts.size,
    pendingIntervals: () => intervals.size,
  };
}

function fakePayment(overrides = {}) {
  return { id: 'pay-1', amount: 3000, date: '2026-10-05', method: 'Cash', receiptSequence: 1, receiptNumber: 'REC-2610-42-0001', ...overrides };
}

function fakeState(payments = [fakePayment()]) {
  return {
    customers: [{
      id: 'cust-1', customerNumber: 42, name: 'Test Customer 34',
      bills: [{ month: '2026-10', payments }],
    }],
  };
}

function fakeBlob(size) { return { size, type: 'image/png' }; }

function makeHistory(overrides = {}) {
  const storage = overrides.storage ?? createFakeStorage();
  const store = overrides.store ?? createMemoryStore();
  const timers = overrides.timers ?? createFakeTimers(1_000_000);
  const toasts = [];
  const changed = [];
  const renderCalls = [];
  const history = createReceiptImageHistory({
    getState: overrides.getState ?? (() => fakeState()),
    renderReceiptPng: overrides.renderReceiptPng ?? (async () => { renderCalls.push(1); return { blob: fakeBlob(overrides.blobSize ?? 120000), dataUrl: '', width: 1600, height: 2000 }; }),
    store,
    storage,
    timers: timers.timers,
    clock: timers.now,
    toast: (message, opts) => { toasts.push({ message, opts }); },
    translate: (key) => key,
    onChanged: () => { changed.push(1); },
    downscalePngBlob: overrides.downscalePngBlob,
  });
  return { history, storage, store, timers, toasts, changed, renderCalls };
}

test('metadata rows validate: garbage drops, note caps at 120 chars, no newlines', () => {
  assert.equal(sanitizeReceiptImageMetaRow(null), null);
  assert.equal(sanitizeReceiptImageMetaRow({}), null);
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: '' }), null);
  const row = sanitizeReceiptImageMetaRow({
    paymentId: 'pay-1', receiptSequence: 3, receiptNumber: 'REC-1', customerId: 'cust-1',
    customerNumber: 42, customerName: 'Test Customer 34', amount: 3000, date: '2026-10-05',
    month: '2026-10', method: 'Cash', source: 'record', savedAt: '2026-10-05T00:00:00.000Z',
    blobKey: 'pay-1', note: `line one\nline two ${'x'.repeat(200)}`,
  });
  assert.equal(row.receiptSequence, 3);
  assert.equal(row.source, 'record');
  assert.ok(!row.note.includes('\n'));
  assert.ok(row.note.length <= 120);
  assert.equal(loadReceiptImageMeta(createFakeStorage()).length, 0);
  const storage = createFakeStorage();
  saveReceiptImageMeta(storage, [row, { paymentId: '' }, null]);
  assert.equal(loadReceiptImageMeta(storage).length, 1);
  assert.equal(loadReceiptImageMeta(storage)[0].paymentId, 'pay-1');
});

test('pending rows validate and round-trip through storage', () => {
  const storage = createFakeStorage();
  saveReceiptImagePending(storage, [
    { paymentId: 'pay-1', customerId: 'cust-1', month: '2026-10', source: 'qc', dueAt: 1000, failures: 0 },
    { paymentId: '' },
  ]);
  const rows = loadReceiptImagePending(storage);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].dueAt, 1000);
  assert.equal(loadReceiptImagePending(createFakeStorage()).length, 0);
});

test('fingerprint: amount/date/method change marks the image stale, anything else does not', () => {
  const payment = fakePayment();
  const meta = { amount: 3000, date: '2026-10-05', method: 'Cash' };
  assert.equal(receiptImageIsStale(meta, payment), false);
  assert.equal(receiptImageIsStale(meta, fakePayment({ amount: 2500 })), true);
  assert.equal(receiptImageIsStale(meta, fakePayment({ date: '2026-10-06' })), true);
  assert.equal(receiptImageIsStale(meta, fakePayment({ method: 'Easypaisa' })), true);
  assert.equal(receiptImageIsStale(meta, fakePayment({ transactionId: 'TID999' })), false);
  assert.deepEqual(receiptImageFingerprint(payment), { amountCents: 300000, date: '2026-10-05', method: 'Cash' });
});

test('schedule writes a pending entry due in 15 s and the timer fires the save', async () => {
  const { history, storage, store, timers, toasts } = makeHistory();
  assert.equal(history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' }), true);
  assert.equal(loadReceiptImagePending(storage).length, 1);
  assert.equal(loadReceiptImagePending(storage)[0].dueAt, 1_000_000 + RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(timers.pendingTimeouts(), 1);
  // 14 s in: nothing saved yet.
  await timers.advance(14_000);
  assert.equal(store._map.size, 0);
  assert.equal(loadReceiptImageMeta(storage).length, 0);
  // 15 s in: the image saves, the pending entry clears, one toast fires.
  await timers.advance(1_000);
  assert.equal(store._map.size, 1);
  assert.equal(store._map.get('pay-1').size, 120000);
  const meta = loadReceiptImageMeta(storage);
  assert.equal(meta.length, 1);
  assert.equal(meta[0].paymentId, 'pay-1');
  assert.equal(meta[0].receiptSequence, 1);
  assert.equal(meta[0].receiptNumber, 'REC-2610-42-0001');
  assert.equal(meta[0].customerNumber, 42);
  assert.equal(meta[0].customerName, 'Test Customer 34');
  assert.equal(meta[0].source, 'qc');
  assert.equal(loadReceiptImagePending(storage).length, 0);
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].message, 'receipt_img_saved_toast');
});

test('schedule refuses refs without a payment, customer or month', () => {
  const { history, timers } = makeHistory();
  assert.equal(history.schedule({}), false);
  assert.equal(history.schedule({ paymentId: 'pay-1' }), false);
  assert.equal(history.schedule({ paymentId: 'pay-1', customerId: 'cust-1' }), false);
  assert.equal(history.schedule(null), false);
  assert.equal(timers.pendingTimeouts(), 0);
});

test('undo inside 15 s cancels the pending save — no image, no pending entry', async () => {
  const { history, storage, store, timers } = makeHistory();
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  history.onPaymentRemoved('pay-1');
  assert.equal(loadReceiptImagePending(storage).length, 0);
  assert.equal(timers.pendingTimeouts(), 0);
  await timers.advance(20_000);
  assert.equal(store._map.size, 0);
  assert.equal(loadReceiptImageMeta(storage).length, 0);
});

test('reload cannot lose a save: a pending entry rehydrated by a fresh instance still saves on sweep', async () => {
  const first = makeHistory();
  first.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'record' });
  // A fresh instance on the same storage (as after a reload) sweeps the due entry.
  const second = makeHistory({ storage: first.storage, store: first.store, timers: first.timers });
  await second.history.sweep(1_000_000 + RECEIPT_IMAGE_SAVE_DELAY_MS + 1);
  assert.equal(second.store._map.size, 1);
  assert.equal(loadReceiptImageMeta(first.storage).length, 1);
  assert.equal(loadReceiptImagePending(first.storage).length, 0);
});

test('a payment deleted before the save gets no image; a payment voided before the save gets none either', async () => {
  const deleted = makeHistory({ getState: () => fakeState([]) });
  deleted.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await deleted.history.sweep(1_000_000 + RECEIPT_IMAGE_SAVE_DELAY_MS + 1);
  assert.equal(deleted.store._map.size, 0);
  assert.equal(loadReceiptImagePending(deleted.storage).length, 0);

  const voided = makeHistory({ getState: () => fakeState([fakePayment({ voided: true })]) });
  voided.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await voided.history.sweep(1_000_000 + RECEIPT_IMAGE_SAVE_DELAY_MS + 1);
  assert.equal(voided.store._map.size, 0);
  assert.equal(loadReceiptImageMeta(voided.storage).length, 0);
});

test('render failure stays pending and retries; after 3 failures it drops with one toast and the payment is untouched', async () => {
  let calls = 0;
  const { history, storage, store, toasts, timers } = makeHistory({
    renderReceiptPng: async () => { calls += 1; throw new Error('Canvas 2D is not available.'); },
  });
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(calls, 1);
  assert.equal(loadReceiptImagePending(storage).length, 1);
  assert.equal(loadReceiptImagePending(storage)[0].failures, 1);
  assert.equal(store._map.size, 0);
  assert.equal(toasts.length, 0);
  await history.sweep(timers.now());
  await history.sweep(timers.now());
  assert.equal(calls, 3);
  assert.equal(loadReceiptImagePending(storage).length, 0);
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].message, 'receipt_img_failed_toast');
  // The payment itself is never affected by an image failure.
  assert.equal(fakeState().customers[0].bills[0].payments.length, 1);
});

test('IndexedDB unavailable: the save fails the same way, the payment is untouched', async () => {
  const failingStore = {
    put: async () => { throw new Error('Receipt image storage is unavailable in this browser.'); },
    get: async () => null,
    remove: async () => {},
  };
  const { history, storage, toasts, timers } = makeHistory({ store: failingStore });
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  await history.sweep(timers.now());
  await history.sweep(timers.now());
  assert.equal(loadReceiptImagePending(storage).length, 0);
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].message, 'receipt_img_failed_toast');
});

test('void after save keeps the image; correction marks it stale; refresh re-renders and keeps the note', async () => {
  const { history, storage, store, timers } = makeHistory();
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(store._map.size, 1);
  history.updateNote('pay-1', 'customer took a photo');
  assert.equal(loadReceiptImageMeta(storage)[0].note, 'customer took a photo');

  // Void: the sweep must NOT purge a voided payment's image.
  const voidedState = fakeState([fakePayment({ voided: true })]);
  const voided = makeHistory({ storage, store, timers, getState: () => voidedState });
  await voided.history.sweep(timers.now());
  assert.equal(store._map.size, 1);
  assert.equal(loadReceiptImageMeta(storage).length, 1);

  // Correction: amount changed -> stale.
  const correctedState = fakeState([fakePayment({ amount: 2500 })]);
  const meta = loadReceiptImageMeta(storage)[0];
  assert.equal(receiptImageIsStale(meta, correctedState.customers[0].bills[0].payments[0]), true);

  // Refresh re-renders from the corrected payment and clears the stale state; the note survives.
  const refreshed = makeHistory({ storage, store, timers, getState: () => correctedState });
  assert.equal(await refreshed.history.refreshImage({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1' }), true);
  const after = loadReceiptImageMeta(storage)[0];
  assert.equal(after.amount, 2500);
  assert.equal(after.note, 'customer took a photo');
  assert.equal(receiptImageIsStale(after, correctedState.customers[0].bills[0].payments[0]), false);
});

test('delete after save purges the image only after the undo window; an undone delete keeps it', async () => {
  const { history, storage, store, timers } = makeHistory();
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(store._map.size, 1);

  // The payment is deleted (the 5 s undo toast is still live).
  const deletedState = fakeState([]);
  const deleted = makeHistory({ storage, store, timers, getState: () => deletedState });
  deleted.history.onPaymentRemoved('pay-1');
  // Before the purge delay: the image is still there.
  await deleted.history.sweep(timers.now() + RECEIPT_IMAGE_PURGE_DELAY_MS - 1000);
  assert.equal(store._map.size, 1);
  assert.equal(loadReceiptImageMeta(storage).length, 1);
  // After the purge delay with the payment still gone: blob + row are gone.
  await deleted.history.sweep(timers.now() + RECEIPT_IMAGE_PURGE_DELAY_MS + 1000);
  assert.equal(store._map.size, 0);
  assert.equal(loadReceiptImageMeta(storage).length, 0);

  // Same flow, but the delete is undone inside the window: the image survives.
  const second = makeHistory();
  second.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await second.timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(second.store._map.size, 1);
  const restored = makeHistory({ storage: second.storage, store: second.store, timers: second.timers, getState: () => fakeState([]) });
  restored.history.onPaymentRemoved('pay-1');
  // The operator undoes: the payment is back before the purge fires.
  const back = makeHistory({ storage: second.storage, store: second.store, timers: second.timers, getState: () => fakeState() });
  await back.history.sweep(second.timers.now() + RECEIPT_IMAGE_PURGE_DELAY_MS + 1000);
  assert.equal(second.store._map.size, 1);
  assert.equal(loadReceiptImageMeta(second.storage).length, 1);
  assert.equal(loadReceiptImageMeta(second.storage)[0].purgeAfter, null);
});

test('operator delete removes only the image + metadata — the payment stays in the ledger', async () => {
  const { history, storage, store, timers } = makeHistory();
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(await history.deleteImage('pay-1'), true);
  assert.equal(store._map.size, 0);
  assert.equal(loadReceiptImageMeta(storage).length, 0);
  assert.equal(fakeState().customers[0].bills[0].payments.length, 1);
  assert.equal(await history.deleteImage('pay-1'), false);
  assert.equal(await history.deleteImage(''), false);
});

test('cap: the 201st image evicts the oldest first, with one toast', async () => {
  // A 2026 clock: the new save's savedAt must be NEWER than the
  // seeded rows, or the cap would evict the new row itself.
  const timers2026 = createFakeTimers(Date.parse('2026-12-01T10:00:00.000Z'));
  const { history, storage, store, timers } = makeHistory({ timers: timers2026 });
  const meta = [];
  for (let i = 0; i < RECEIPT_IMAGE_MAX_SAVED; i += 1) {
    const id = `pay-${String(i).padStart(3, '0')}`;
    meta.push({ paymentId: id, receiptSequence: i + 1, receiptNumber: '', customerId: 'cust-1', customerNumber: 42, customerName: 'Test Customer 34', amount: 3000, date: '2026-10-05', month: '2026-10', method: 'Cash', source: 'qc', savedAt: `2026-10-05T00:${String(i % 60).padStart(2, '0')}:00.000Z`, blobKey: id, note: '' });
    await store.put(id, fakeBlob(1000));
  }
  saveReceiptImageMeta(storage, meta);
  assert.equal(loadReceiptImageMeta(storage).length, RECEIPT_IMAGE_MAX_SAVED);
  // One more save pushes past the cap.
  const state = fakeState([fakePayment({ id: 'pay-new', receiptSequence: RECEIPT_IMAGE_MAX_SAVED + 1 })]);
  const over = makeHistory({ storage, store, timers, getState: () => state });
  over.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-new', source: 'qc' });
  await over.timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  const after = loadReceiptImageMeta(storage);
  assert.equal(after.length, RECEIPT_IMAGE_MAX_SAVED);
  assert.equal(after.some((row) => row.paymentId === 'pay-000'), false);
  assert.equal(after.some((row) => row.paymentId === 'pay-new'), true);
  assert.equal(await store.get('pay-000'), null);
  assert.ok(over.toasts.some((entry) => entry.message === 'receipt_img_evicted_toast'));
});

test('oversize renders downscale before storage; in-cap renders never touch the downscaler', async () => {
  let downscaleCalls = 0;
  const { history, storage, store, timers } = makeHistory({
    blobSize: 900000,
    downscalePngBlob: async (blob) => { downscaleCalls += 1; return { blob: fakeBlob(300000), downscaled: true }; },
  });
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(downscaleCalls, 1);
  assert.equal(store._map.get('pay-1').size, 300000);
  assert.equal(loadReceiptImageMeta(storage).length, 1);

  const inCap = makeHistory({ blobSize: 120000, downscalePngBlob: async () => { downscaleCalls += 1; return { blob: fakeBlob(1), downscaled: true }; } });
  inCap.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await inCap.timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(downscaleCalls, 1);
});

test('saved-images search reuses finder semantics: digits hit receiptSequence first, name substring, 2-char activation', () => {
  const rows = [
    { paymentId: 'pay-1', receiptSequence: 1, receiptNumber: 'REC-2610-42-0001', customerId: 'cust-1', customerNumber: 42, customerName: 'Test Customer 34', amount: 3000, date: '2026-10-05', month: '2026-10', method: 'Cash', source: 'qc', savedAt: '2026-10-05T10:00:00.000Z', blobKey: 'pay-1', note: '' },
    { paymentId: 'pay-2', receiptSequence: 2, receiptNumber: 'REC-2610-43-0002', customerId: 'cust-2', customerNumber: 43, customerName: 'Test Customer 34', amount: 1500, date: '2026-10-06', month: '2026-10', method: 'Easypaisa', source: 'record', savedAt: '2026-10-06T10:00:00.000Z', blobKey: 'pay-2', note: '' },
    { paymentId: 'pay-3', receiptSequence: 12, receiptNumber: 'REC-2610-44-0099', customerId: 'cust-3', customerNumber: 44, customerName: 'Another Name', amount: 2000, date: '2026-10-07', month: '2026-10', method: 'Cash', source: 'qc', savedAt: '2026-10-07T10:00:00.000Z', blobKey: 'pay-3', note: '' },
  ];
  const entries = receiptImageEntries(rows);
  // Blank: newest first.
  const recent = findReceipts(entries, '', { deriveReceiptNumber: () => '' });
  assert.equal(recent.mode, 'recent');
  assert.deepEqual(recent.rows.map((row) => row.paymentId), ['pay-3', 'pay-2', 'pay-1']);
  // "01" matches only the receipt-number substring in 'REC-2610-42-0001'.
  const byNumber = findReceipts(entries, '01', { deriveReceiptNumber: () => '' });
  assert.deepEqual(byNumber.rows.map((row) => row.paymentId), ['pay-1']);
  // "12" matches receiptSequence 12 only — no receipt number, name or
  // customer number in the fixture carries '12'.
  const bySeq = findReceipts(entries, '12', { deriveReceiptNumber: () => '' });
  assert.deepEqual(bySeq.rows.map((row) => row.paymentId), ['pay-3']);
  // Digits hit receiptSequence FIRST: a typed '12' finds the row whose
  // sequence is 12 even when another row's stored number also holds 12.
  const seqWins = findTransactionByReceiptNumber(
    [
      { receiptSequence: 12, receiptNumber: 'REC-2610-44-0099' },
      { receiptSequence: 99, receiptNumber: 'REC-12' },
    ],
    '12',
  );
  assert.equal(seqWins.receiptSequence, 12);
  // Duplicate names: all matches, newest first, told apart by #N/amount/date on the row.
  const byName = findReceipts(entries, 'Test Customer', { deriveReceiptNumber: () => '' });
  assert.deepEqual(byName.rows.map((row) => row.paymentId), ['pay-2', 'pay-1']);
  // Case + surrounding space ignored.
  const byNameCase = findReceipts(entries, '  test customer 34 ', { deriveReceiptNumber: () => '' });
  assert.equal(byNameCase.rows.length, 2);
  // No match.
  assert.equal(findReceipts(entries, 'No Such Name', { deriveReceiptNumber: () => '' }).rows.length, 0);
});

test('IndexedDB store: put/get/remove round-trip, missing key reads null, no IndexedDB rejects', async () => {
  const store = createReceiptImageStore({ indexedDB: createFakeIndexedDB() });
  await store.put('pay-1', fakeBlob(1234));
  assert.equal((await store.get('pay-1')).size, 1234);
  assert.equal(await store.get('pay-missing'), null);
  await store.remove('pay-1');
  assert.equal(await store.get('pay-1'), null);
  const noIdb = createReceiptImageStore({ indexedDB: null });
  await assert.rejects(() => noIdb.put('pay-1', fakeBlob(1)), /unavailable/);
  await assert.rejects(() => noIdb.get('pay-1'), /unavailable/);
});

test('boot sweeps once and arms the 30 s interval; dispose stops it', async () => {
  const { history, timers, store } = makeHistory();
  history.boot();
  history.boot();
  assert.equal(timers.pendingIntervals(), 1);
  // A due pending entry is picked up by the boot sweep.
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(store._map.size, 1);
  history.dispose();
  assert.equal(timers.pendingIntervals(), 0);
  assert.equal(timers.pendingTimeouts(), 0);
});

test('default timers stay bound to globalThis: boot + schedule never throw Illegal invocation', () => {
  // 2026-12-01: the default timers object held UNBOUND native
  // references ({ setInterval: globalThis.setInterval, ... }), so
  // boot()'s timers.setInterval(...) threw "TypeError: Illegal
  // invocation" in a real browser — and boot() runs at app.js module
  // level, so the throw blanked every sub-page (Home rendered, the
  // rest stayed hidden). Node's own timers never enforce a receiver,
  // so the test swaps in strict stand-ins that throw unless called
  // with this === globalThis, like a browser's native timers do.
  const real = {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  };
  const strict = (name) => function (...args) {
    if (this !== globalThis) throw new TypeError('Illegal invocation');
    return real[name](...args);
  };
  globalThis.setTimeout = strict('setTimeout');
  globalThis.clearTimeout = strict('clearTimeout');
  globalThis.setInterval = strict('setInterval');
  globalThis.clearInterval = strict('clearInterval');
  try {
    const history = createReceiptImageHistory({
      getState: () => fakeState(),
      renderReceiptPng: async () => ({ blob: fakeBlob(120000), dataUrl: '', width: 1600, height: 2000 }),
      store: createMemoryStore(),
      storage: createFakeStorage(),
      // No timers option: the defaults under test.
    });
    assert.doesNotThrow(() => history.boot());
    assert.doesNotThrow(() => history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' }));
    assert.doesNotThrow(() => history.dispose());
  } finally {
    globalThis.setTimeout = real.setTimeout;
    globalThis.clearTimeout = real.clearTimeout;
    globalThis.setInterval = real.setInterval;
    globalThis.clearInterval = real.clearInterval;
  }
});

test('storage that throws never breaks scheduling or the sweep', async () => {
  // localStorage itself is down: the pending write cannot land, so
  // the timer's sweep finds nothing to save — the image is lost, but
  // scheduling and the sweep never throw and the payment is untouched.
  // (A down localStorage already breaks the app's own state save, so
  // the image queue cannot promise more than not crashing.)
  const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => { throw new Error('denied'); } };
  const { history, timers, store } = makeHistory({ storage: throwing });
  assert.equal(history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' }), true);
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  await history.sweep(timers.now());
  assert.equal(store._map.size, 0);
  assert.equal(history.loadMeta().length, 0);
  assert.equal(history.loadPending().length, 0);
  assert.equal(fakeState().customers[0].bills[0].payments.length, 1);
});

test('every new string has an EN + UR twin in the dictionaries', () => {
  const keys = [
    'receipt_img_filter', 'receipt_img_search_placeholder', 'receipt_img_badge',
    'receipt_img_refresh', 'receipt_img_delete', 'receipt_img_delete_title',
    'receipt_img_delete_msg', 'receipt_img_deleted_toast', 'receipt_img_saved_toast',
    'receipt_img_failed_toast', 'receipt_img_refreshed_toast', 'receipt_img_device_note',
    'receipt_img_stale', 'receipt_img_empty', 'receipt_img_dialog_title',
    'receipt_img_note_label', 'receipt_img_note_placeholder', 'receipt_img_evicted_toast',
    'receipt_img_note_saved',
  ];
  for (const key of keys) {
    assert.equal(typeof TRANSLATIONS.en[key], 'string', `EN missing ${key}`);
    assert.ok(TRANSLATIONS.en[key].length > 0, `EN empty ${key}`);
    assert.equal(typeof TRANSLATIONS.ur[key], 'string', `UR missing ${key}`);
    assert.ok(TRANSLATIONS.ur[key].length > 0, `UR empty ${key}`);
  }
});

test('wiring: QC schedules the image at both success steps and drops it on undo/reversal', () => {
  const qc = read('nav-quick-collect.js');
  // Single path: right after the success step + announcement.
  assert.ok(qc.includes("showStep('success');\n      updateCounts();\n\n      // Accessible screen reader announcement"), 'single success block intact');
  assert.ok(qc.includes('onPaymentRecorded'), 'QC calls the onPaymentRecorded hook');
  // Split path: both legs are scheduled, not just the combined receipt.
  assert.ok(qc.includes('splitTender'), 'split receipt legs exist');
  // Undo + 60 s reversal undo both drop the saved image.
  assert.ok(qc.includes('onPaymentRemoved'), 'QC calls the onPaymentRemoved hook');
  // The hooks are optional options on the modal setup, never required.
  assert.ok(qc.includes('onPaymentRecorded,'), 'onPaymentRecorded is a setup option');
  assert.ok(qc.includes('onPaymentRemoved'), 'onPaymentRemoved is a setup option');
});

test('wiring: Record Payment schedules after the save; deletes drop the image; the finder carries the saved-images UI', () => {
  const app = read('app.js');
  assert.ok(app.includes('receiptImageHistory.schedule'), 'onPaymentSubmit schedules the image save');
  assert.ok(app.includes('receiptImageHistory.onPaymentRemoved'), 'payment deletes drop the saved image');
  assert.ok(app.includes('receiptImageHistory.boot()'), 'the history boots with the app');
  assert.ok(app.includes('data-receipt-img-open'), 'finder rows carry the saved-image viewer');
  assert.ok(app.includes('data-receipt-img-refresh'), 'finder rows carry Refresh image');
  assert.ok(app.includes('data-receipt-img-delete'), 'finder rows carry Delete image');
  assert.ok(app.includes('receiptImageSearch'), 'the saved-images search input is wired');
  assert.ok(app.includes('receiptImageFilterBtn'), 'the Saved images filter is wired');
  assert.ok(app.includes('openReceiptImageDialog'), 'the image viewer dialog opens from a row');
  const html = read('index.html');
  assert.ok(html.includes('id="receiptImageSearch"'), 'saved-images search input exists');
  assert.ok(html.includes('id="receiptImageFilterBtn"'), 'Saved images filter button exists');
  assert.ok(html.includes('id="receiptImageDialog"'), 'receipt image viewer dialog exists');
  assert.ok(html.includes('receipt_img_device_note'), 'saved-on-this-device note exists');
});

test('wiring: the render hook receives (state, entry) — the app adapter shape saves, the 3-arg shape fails', async () => {
  // 2026-12-01: app.js wired renderReceiptPng as (customerId, month,
  // paymentId) but the factory calls it as (state, entry) — the
  // renderer received the whole state object as customerId, so no
  // image EVER saved: 3 sweeps, then the failed toast. The adapter
  // must take (state, entry) and read the ids off the entry.
  // A fake buildReceiptPngForPayment that does the same
  // id/month/payment lookup the real one in app.js does.
  const fakeBuildReceiptPng = async (customerId, month, paymentId) => {
    const state = fakeState();
    const customer = state.customers.find((row) => row.id === customerId);
    const bill = customer?.bills?.find((row) => row.month === month);
    const payment = bill?.payments?.find((row) => row.id === paymentId);
    if (!customer || !bill || !payment) return null;
    return { blob: fakeBlob(120000), dataUrl: '', width: 1600, height: 2000 };
  };
  // The app's fixed adapter shape: (state, entry) =>
  // fake(entry.customerId, entry.month, entry.paymentId).
  const fixed = makeHistory({ renderReceiptPng: async (state, entry) => fakeBuildReceiptPng(entry.customerId, entry.month, entry.paymentId) });
  fixed.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await fixed.timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(fixed.store._map.size, 1);
  assert.equal(loadReceiptImageMeta(fixed.storage).length, 1);
  assert.equal(fixed.toasts[0].message, 'receipt_img_saved_toast');

  // Negative twin: the OLD app.js shape (customerId, month,
  // paymentId) wired directly — the factory passes (state, entry),
  // so the lookup gets objects instead of ids and the save must fail
  // exactly like the user's phone did (3 failures, then the failed
  // toast, and the sweep logs the payment id for diagnosis).
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warnings.push(args.join(' ')); };
  try {
    const broken = makeHistory({ renderReceiptPng: async (customerId, month, paymentId) => fakeBuildReceiptPng(customerId, month, paymentId) });
    broken.history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
    await broken.timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
    await broken.history.sweep(broken.timers.now());
    await broken.history.sweep(broken.timers.now());
    assert.equal(broken.store._map.size, 0);
    assert.equal(loadReceiptImageMeta(broken.storage).length, 0);
    assert.equal(loadReceiptImagePending(broken.storage).length, 0);
    assert.equal(broken.toasts.length, 1);
    assert.equal(broken.toasts[0].message, 'receipt_img_failed_toast');
  } finally {
    console.warn = origWarn;
  }
  assert.ok(warnings.some((msg) => msg.includes('pay-1')), 'sweep logs the failed payment id');
});

test('api surface: every receiptImageHistory call in app.js names a method the factory returns; refreshImage gets an object', () => {
  // 2026-12-01: app.js called getImage / setNote (do not exist — the
  // factory returns getImageBlob / updateNote) and passed a bare
  // payment-id string to refreshImage (it needs a ref object). Guard
  // the whole class: the call sites and the factory's returned
  // surface must agree, or this test fails at authoring time.
  const factory = read('receipt-image-history.js');
  // The store's own Object.freeze return comes first in the file;
  // the history factory's return is the LAST one.
  const frozenBlocks = [...factory.matchAll(/return Object\.freeze\(\{([\s\S]*?)\}\);/g)];
  assert.ok(frozenBlocks.length > 0, 'factory return block found');
  const frozen = frozenBlocks[frozenBlocks.length - 1][1];
  assert.ok(frozen.includes('loadPending'), 'last frozen block is the history factory return');
  const returned = new Set(frozen.split(',').map((part) => part.trim()).filter(Boolean));
  const app = read('app.js');
  const calls = [...app.matchAll(/receiptImageHistory\.([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]);
  assert.ok(calls.length > 0, 'app.js calls receiptImageHistory');
  for (const name of calls) assert.ok(returned.has(name), `app.js calls receiptImageHistory.${name} but the factory does not return it`);
  // refreshImage: every call site passes an object literal, never a bare string.
  const refreshCalls = [...app.matchAll(/receiptImageHistory\.refreshImage\(([\s\S]{0,40})/g)].map((m) => m[1]);
  assert.ok(refreshCalls.length > 0, 'refreshImage call sites exist');
  for (const args of refreshCalls) assert.ok(args.trimStart().startsWith('{'), `refreshImage must receive a ref object, got: ${args.trim().slice(0, 40)}`);
});

test('refreshImage: a bare string returns false, a full ref re-renders, a render failure returns false instead of throwing', async () => {
  const { history, storage, store, timers } = makeHistory();
  history.schedule({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1', source: 'qc' });
  await timers.advance(RECEIPT_IMAGE_SAVE_DELAY_MS);
  assert.equal(store._map.size, 1);
  // A bare payment-id string (the old app.js call shape) is refused.
  assert.equal(await history.refreshImage('pay-1'), false);
  // An object without customer/month cannot resolve the payment.
  assert.equal(await history.refreshImage({ paymentId: 'pay-1' }), false);
  // A full ref re-renders and returns true.
  assert.equal(await history.refreshImage({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1' }), true);
  // A render failure returns false instead of throwing to the caller,
  // and the old blob + metadata row survive the failed refresh.
  const failing = makeHistory({ storage, store, timers, renderReceiptPng: async () => { throw new Error('Canvas 2D is not available.'); } });
  assert.equal(await failing.history.refreshImage({ customerId: 'cust-1', month: '2026-10', paymentId: 'pay-1' }), false);
  assert.equal(store._map.size, 1);
  assert.equal(loadReceiptImageMeta(storage).length, 1);
});
