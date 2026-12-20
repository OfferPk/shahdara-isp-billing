// Written installation fee vs cash collected — reconciliation
// (Chief, 2026-12-20 16:58, P5). Writing a fee never proved the cash
// arrived, yet connectionFee was read everywhere as "collected".
// The cash actually received now has its own optional field,
// connectionFeeCollected, on the same customer record: additive
// only, older records and older backups read as "collection not
// recorded" (never guessed), ids never change. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createInstallationFeeQueue,
  installationFeeQueueHtml,
  installationFeeQueueUndo,
  installationFeeReconciliation,
  installationFeeQueueOpenCollect,
  installationFeeQueueCloseCollect,
  installationFeeQueueRecordCollected,
  installationFeeCollectedError,
} from '../installation-dashboard.js';
import {
  createInitialState, addCustomer, updateCustomerProfile, readState,
  createJsonBackup, previewJsonBackupMerge,
} from '../core.js';

const seed = () => ([
  { id: 'cust-a', name: 'Pattern Fake A', mohalla: 'Mohalla One', connectionFee: 8000, connectionFeeCollected: 8000 },
  { id: 'cust-b', name: 'Pattern Fake B', mohalla: 'Mohalla Two', connectionFee: 8000, connectionFeeCollected: 3000 },
  { id: 'cust-c', name: 'Pattern Fake C', mohalla: 'Mohalla One', connectionFee: 5000 },
  { id: 'cust-d', name: 'Pattern Fake D', mohalla: 'Mohalla Three', connectionFee: 0, connectionFeeCollected: 0 },
  { id: 'cust-e', name: 'Pattern Fake E', mohalla: 'Mohalla Two' },
  { id: 'cust-f', name: 'Pattern Fake F', mohalla: 'Mohalla One', connectionFee: 9000, connectionFeeCollected: 9000, archived: true },
]);

test('1 written, zero and not-written counts and total reconcile in one place', () => {
  const r = installationFeeReconciliation(seed());
  assert.deepEqual(
    { total: r.totalCustomers, written: r.writtenCount, zero: r.zeroFeeCount, notWritten: r.notWrittenCount, writtenTotal: r.writtenTotal },
    { total: 5, written: 4, zero: 1, notWritten: 1, writtenTotal: 21000 },
  );
});

test('2 collected total and still-to-collect are separate from the written total', () => {
  const r = installationFeeReconciliation(seed());
  assert.equal(r.collectedTotal, 11000);
  assert.equal(r.remainingTotal, 5000);
});

test('3 written fee with no collection record is unknown, never guessed', () => {
  const r = installationFeeReconciliation(seed());
  assert.equal(r.unknownCount, 1);
  assert.equal(r.unknownTotal, 5000);
  // The unknown Rs 5,000 is in neither collected nor still-to-collect.
  assert.equal(r.collectedTotal + r.remainingTotal + r.unknownTotal, r.writtenTotal);
});

test('4 fully, partial and none-collected counts are exact', () => {
  const r = installationFeeReconciliation(seed());
  assert.equal(r.fullyCollectedCount, 2); // full payer + zero fee
  assert.equal(r.partialCount, 1);
  assert.equal(r.noneCollectedCount, 0);
  const none = installationFeeReconciliation([
    { id: 'x1', name: 'Pattern Fake X', connectionFee: 4000, connectionFeeCollected: 0 },
  ]);
  assert.equal(none.noneCollectedCount, 1);
  assert.equal(none.remainingTotal, 4000);
});

test('5 over-collected cash is named separately, remaining never negative', () => {
  const r = installationFeeReconciliation([
    { id: 'x1', name: 'Pattern Fake X', connectionFee: 5000, connectionFeeCollected: 6500 },
    { id: 'x2', name: 'Pattern Fake Y', connectionFee: 8000, connectionFeeCollected: 3000 },
  ]);
  assert.equal(r.overCollectedCount, 1);
  assert.equal(r.overCollectedTotal, 1500);
  assert.equal(r.remainingTotal, 5000);
});

test('6 archived customers stay out and a duplicated customer counts once', () => {
  const rows = seed();
  rows.push({ id: 'CUST-B', name: 'Pattern Fake B', connectionFee: 8000, connectionFeeCollected: 3000 });
  const r = installationFeeReconciliation(rows);
  assert.equal(r.totalCustomers, 5);
  assert.equal(r.writtenTotal, 21000);
  assert.equal(r.collectedTotal, 11000);
});

test('7 Urdu and fullwidth digits in fee and collected read as the same money', () => {
  const r = installationFeeReconciliation([
    { id: 'x1', name: 'Pattern Fake X', connectionFee: '۸۰۰۰', connectionFeeCollected: '３０００' },
  ]);
  assert.equal(r.writtenTotal, 8000);
  assert.equal(r.collectedTotal, 3000);
  assert.equal(r.remainingTotal, 5000);
});

test('8 recording collected cash refuses junk, negative, absurd and over-fee amounts', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  for (const [raw, code] of [['', 'empty'], ['-5', 'negative'], ['abc', 'invalid'], ['99999999', 'too-large'], ['8001', 'over-fee']]) {
    const result = installationFeeQueueRecordCollected(session, customers, 'cust-b', raw);
    assert.equal(result.ok, false, raw);
    assert.equal(result.code, code, raw);
    assert.equal(result.customers, customers, 'a refused amount changes nothing');
  }
  const noFee = installationFeeQueueRecordCollected(session, customers, 'cust-e', '1000');
  assert.equal(noFee.ok, false);
  assert.equal(noFee.code, 'no-fee');
  assert.match(installationFeeCollectedError('over-fee', 'en'), /more than the written fee/);
  assert.match(installationFeeCollectedError('over-fee', 'ur'), /زیادہ نہیں ہو سکتی/);
});

test('9 queue screen shows the reconciliation in English and Urdu', () => {
  const customers = seed();
  const en = installationFeeQueueHtml({ customers, session: createInstallationFeeQueue(customers), lang: 'en' });
  assert.match(en, /Written fee vs cash collected/);
  assert.match(en, /Collected: <strong>Rs 11,000<\/strong>/);
  assert.match(en, /Still to collect: <strong>Rs 5,000<\/strong>/);
  assert.match(en, /Collection not recorded \(1\): <strong>Rs 5,000<\/strong>/);
  const ur = installationFeeQueueHtml({ customers, session: createInstallationFeeQueue(customers), lang: 'ur' });
  assert.match(ur, /لکھی فیس اور وصول شدہ نقدی کا ملان/);
  assert.match(ur, /وصول شدہ/);
  assert.match(ur, /ابھی وصول کرنی ہے/);
});

test('10 every written row shows its collection status and a record control', () => {
  const customers = seed();
  const html = installationFeeQueueHtml({ customers, session: createInstallationFeeQueue(customers), lang: 'en' });
  assert.match(html, /Fully collected/);
  assert.match(html, /Collected Rs 3,000 of Rs 8,000/);
  assert.match(html, /Collection not recorded/);
  assert.match(html, /data-ifnw-collect="cust-b"/);
  assert.match(html, /Record collected/);
});

test('11 collect editor opens, saves, and undo restores the previous figure', () => {
  const customers = seed();
  let session = createInstallationFeeQueue(customers);
  const opened = installationFeeQueueOpenCollect(session, customers, 'cust-c');
  assert.equal(opened.ok, true);
  session = opened.session;
  const html = installationFeeQueueHtml({ customers, session, lang: 'en' });
  assert.match(html, /data-ifnw-collect-input/);
  assert.match(html, /data-ifnw-action="collect-save"/);
  const saved = installationFeeQueueRecordCollected(session, customers, 'cust-c', '۵۰۰۰');
  assert.equal(saved.ok, true);
  assert.equal(saved.collected, 5000);
  assert.equal(saved.reconciliation.unknownCount, 0);
  assert.equal(saved.reconciliation.collectedTotal, 16000);
  const undone = installationFeeQueueUndo(saved.session, saved.customers);
  assert.equal(undone.ok, true);
  assert.equal(undone.undone.type, 'collect');
  assert.equal(installationFeeReconciliation(undone.customers).unknownCount, 1);
  const closed = installationFeeQueueCloseCollect(opened.session);
  assert.equal(closed.session.collectId, '');
});

test('12 core load sanitizes the field and profile save keeps the id', () => {
  const storage = {
    getItem: () => JSON.stringify({
      version: 1,
      customers: seed().map((c, i) => ({ customerNumber: 900 + i, bills: [], ...c })),
    }),
  };
  const loaded = readState(storage);
  assert.equal(loaded.customers.find((c) => c.id === 'cust-b').connectionFeeCollected, 3000);
  assert.equal(loaded.customers.find((c) => c.id === 'cust-c').connectionFeeCollected, null);
  const updated = updateCustomerProfile(loaded, 'cust-c', { connectionFeeCollected: 2000 });
  const customer = updated.customers.find((c) => c.id === 'cust-c');
  assert.equal(customer.connectionFeeCollected, 2000);
  assert.equal(customer.connectionFee, 5000);
  // A save that never touches the field keeps it.
  const untouched = updateCustomerProfile(updated, 'cust-c', { mohalla: 'Mohalla Nine' });
  assert.equal(untouched.customers.find((c) => c.id === 'cust-c').connectionFeeCollected, 2000);
});

test('13 collected cash survives JSON backup export and merge-import', () => {
  let state = createInitialState();
  state = addCustomer(state, { name: 'Pattern Fake G' }, new Date('2026-12-01T00:00:00Z'));
  const id = state.customers[0].id;
  state = updateCustomerProfile(state, id, { connectionFee: 9500, connectionFeeCollected: 4000 });
  const backup = createJsonBackup(state, new Date('2026-12-20T00:00:00Z'));
  const preview = previewJsonBackupMerge(createInitialState(), backup);
  const merged = preview.state ?? preview.mergedState ?? preview.nextState;
  assert.ok(merged, 'merge preview exposes the merged state');
  const customer = merged.customers.find((c) => c.id === id);
  assert.ok(customer, 'same customer id after import');
  assert.equal(customer.connectionFee, 9500);
  assert.equal(customer.connectionFeeCollected, 4000);
  assert.equal(installationFeeReconciliation(merged.customers).remainingTotal, 5500);
});

test('14 an old backup without the collected field imports as unknown, counts intact', () => {
  let state = createInitialState();
  state = addCustomer(state, { name: 'Pattern Fake H' }, new Date('2026-12-01T00:00:00Z'));
  const id = state.customers[0].id;
  state = updateCustomerProfile(state, id, { connectionFee: 8000, connectionFeeCollected: 8000 });
  const doc = JSON.parse(createJsonBackup(state, new Date('2026-12-20T00:00:00Z')));
  const strip = (value) => {
    if (Array.isArray(value)) value.forEach(strip);
    else if (value && typeof value === 'object') {
      delete value.connectionFeeCollected;
      Object.values(value).forEach(strip);
    }
  };
  strip(doc);
  const preview = previewJsonBackupMerge(createInitialState(), JSON.stringify(doc));
  const merged = preview.state ?? preview.mergedState ?? preview.nextState;
  assert.ok(merged);
  const r = installationFeeReconciliation(merged.customers);
  assert.equal(r.writtenTotal, 8000);
  assert.equal(r.unknownCount, 1);
  assert.equal(r.collectedTotal, 0);
});

test('15 fee edits move the reconciliation, and app.js wires the collect save', () => {
  const customers = seed();
  const raised = customers.map((c) => (c.id === 'cust-b' ? { ...c, connectionFee: 10000 } : c));
  assert.equal(installationFeeReconciliation(raised).remainingTotal, 7000);
  const lowered = customers.map((c) => (c.id === 'cust-a' ? { ...c, connectionFee: 6000 } : c));
  const r = installationFeeReconciliation(lowered);
  assert.equal(r.overCollectedCount, 1);
  assert.equal(r.overCollectedTotal, 2000);
  const here = dirname(fileURLToPath(import.meta.url));
  const app = readFileSync(join(here, '..', 'app.js'), 'utf8');
  assert.match(app, /installationFeeQueueRecordCollected\(/);
  assert.match(app, /updateCustomerProfile\(state, result\.savedId, \{ connectionFeeCollected: result\.collected \}\)/);
  assert.match(app, /data-ifnw-collect/);
  assert.match(app, /min-height:48px/);
});
