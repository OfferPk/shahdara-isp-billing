// Total Installation Fee — Not Written Yet queue (Chief, 2026-12-20).
// Pattern-fake customers only. The queue writes customer.connectionFee
// — the same field the profile shows — so profile, Home total and
// JSON backup all follow one save, and ids never change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createInstallationFeeQueue,
  installationFeeNotWrittenRows,
  installationFeeQueueProgress,
  installationFeeQueueCurrent,
  installationFeeQueueSave,
  installationFeeQueueSkip,
  installationFeeQueueBack,
  installationFeeQueueJump,
  installationFeeQueueUndo,
  installationFeeQueueHtml,
  installationFeeQueueToggleText,
  parseInstallationFeeInput,
  installationFeeInputError,
} from '../installation-dashboard.js';
import { buildTotalInstallationSummary } from '../installation-cost.js';
import {
  createInitialState, addCustomer, updateCustomerProfile,
  createJsonBackup, previewJsonBackupMerge,
} from '../core.js';

const seed = () => ([
  { id: 'cust-a', name: 'Pattern Fake A', mohalla: 'Mohalla One', connectionFee: 8000 },
  { id: 'cust-b', name: 'Pattern Fake B', mohalla: 'Mohalla Two', connectionFee: null },
  { id: 'cust-c', name: 'Pattern Fake C', mohalla: 'Mohalla One', connectionFee: '' },
  { id: 'cust-d', name: 'Pattern Fake D', mohalla: 'Mohalla Three', connectionFee: 0 },
  { id: 'cust-e', name: 'Pattern Fake E', mohalla: 'Mohalla Two' },
  { id: 'cust-f', name: 'Pattern Fake F', mohalla: 'Mohalla One', connectionFee: 12000, archived: true },
]);

test('1 not-written list holds only unwritten, non-archived customers', () => {
  assert.deepEqual(installationFeeNotWrittenRows(seed()).map((r) => r.id), ['cust-b', 'cust-c', 'cust-e']);
});

test('2 progress counts agree with the Home Total Installation summary', () => {
  const p = installationFeeQueueProgress(seed());
  const s = buildTotalInstallationSummary(seed());
  assert.deepEqual(
    { total: p.total, written: p.written, remaining: p.remaining, totalFees: p.totalFees },
    { total: s.totalCustomers, written: s.recordedCount, remaining: s.notRecordedCount, totalFees: s.connectionFees },
  );
  assert.equal(p.percent, 40);
});

test('3 written zero counts as written, never queued', () => {
  assert.equal(installationFeeNotWrittenRows(seed()).some((r) => r.id === 'cust-d'), false);
});

test('4 empty, negative, junk and absurd fees are refused', () => {
  assert.equal(parseInstallationFeeInput('').code, 'empty');
  assert.equal(parseInstallationFeeInput('   ').code, 'empty');
  assert.equal(parseInstallationFeeInput('-500').code, 'negative');
  assert.equal(parseInstallationFeeInput('abc').code, 'invalid');
  assert.equal(parseInstallationFeeInput('80.555').code, 'invalid');
  assert.equal(parseInstallationFeeInput('99999999').code, 'too-large');
  assert.equal(parseInstallationFeeInput(null).code, 'empty');
});

test('5 fullwidth, Urdu and Arabic digits fold to a real fee', () => {
  assert.deepEqual(parseInstallationFeeInput('８０００'), { ok: true, fee: 8000 });
  assert.deepEqual(parseInstallationFeeInput('۸۰۰۰'), { ok: true, fee: 8000 });
  assert.deepEqual(parseInstallationFeeInput('٨٠٠٠'), { ok: true, fee: 8000 });
  assert.deepEqual(parseInstallationFeeInput('Rs 8,000'), { ok: true, fee: 8000 });
});

test('6 refused fee errors are clear in Urdu and English', () => {
  assert.match(installationFeeInputError('empty', 'en'), /nothing was saved/);
  assert.match(installationFeeInputError('negative', 'ur'), /محفوظ نہیں ہوا/);
});

test('7 a refused save changes nothing at all', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const result = installationFeeQueueSave(session, customers, '-1');
  assert.equal(result.ok, false);
  assert.equal(result.customers, customers);
  assert.equal(installationFeeQueueProgress(result.customers).remaining, 3);
});

test('8 save writes the fee, keeps the id, and brings the next customer', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  assert.equal(installationFeeQueueCurrent(session, customers).id, 'cust-b');
  const result = installationFeeQueueSave(session, customers, '9000');
  assert.equal(result.ok, true);
  const saved = result.customers.find((c) => c.id === 'cust-b');
  assert.equal(saved.connectionFee, 9000);
  assert.equal(result.current.id, 'cust-c');
  assert.equal(result.progress.remaining, 2);
  assert.equal(result.progress.totalFees, 17000);
  // Input roster untouched.
  assert.equal(customers.find((c) => c.id === 'cust-b').connectionFee, null);
});

test('9 saving the last one reaches the all-done state', () => {
  let customers = seed();
  let session = createInstallationFeeQueue(customers);
  for (const fee of ['9000', '7000', '0']) {
    const result = installationFeeQueueSave(session, customers, fee);
    assert.equal(result.ok, true);
    session = result.session;
    customers = result.customers;
    if (fee === '0') {
      assert.equal(result.done, true);
      assert.equal(result.current, null);
      assert.equal(result.progress.remaining, 0);
      assert.equal(result.progress.percent, 100);
    }
  }
  const html = installationFeeQueueHtml({ customers, session, lang: 'ur' });
  assert.match(html, /سب ہو گیا/);
});

test('10 skip keeps the customer in the remaining list and moves on', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const result = installationFeeQueueSkip(session, customers);
  assert.equal(result.ok, true);
  assert.equal(result.current.id, 'cust-c');
  assert.equal(result.progress.remaining, 3);
  assert.deepEqual(
    installationFeeNotWrittenRows(result.customers).map((r) => r.id),
    ['cust-b', 'cust-c', 'cust-e'],
  );
});

test('11 back returns to the previous customer', () => {
  const customers = seed();
  let session = createInstallationFeeQueue(customers);
  const saved = installationFeeQueueSave(session, customers, '9000');
  session = saved.session;
  const back = installationFeeQueueBack(session, saved.customers);
  assert.equal(back.current.id, 'cust-b');
  assert.equal(back.current.fee, 9000);
});

test('12 undo of a save restores fee, position and counts', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const saved = installationFeeQueueSave(session, customers, '9000');
  const undone = installationFeeQueueUndo(saved.session, saved.customers);
  assert.equal(undone.ok, true);
  assert.equal(undone.customers.find((c) => c.id === 'cust-b').connectionFee, null);
  assert.equal(undone.current.id, 'cust-b');
  assert.equal(undone.progress.remaining, 3);
  assert.equal(undone.progress.totalFees, 8000);
});

test('13 undo of a skip restores the queue order', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const skipped = installationFeeQueueSkip(session, customers);
  const undone = installationFeeQueueUndo(skipped.session, skipped.customers);
  assert.equal(undone.current.id, 'cust-b');
  assert.deepEqual(undone.session.order, session.order);
});

test('14 a name tap jumps straight to that customer', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const jumped = installationFeeQueueJump(session, customers, 'cust-e');
  assert.equal(jumped.ok, true);
  assert.equal(jumped.current.id, 'cust-e');
});

test('15 editing a written fee updates the total, count unchanged', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const jumped = installationFeeQueueJump(session, customers, 'cust-a');
  const edited = installationFeeQueueSave(jumped.session, customers, '10000');
  assert.equal(edited.ok, true);
  assert.equal(edited.customers.find((c) => c.id === 'cust-a').connectionFee, 10000);
  assert.equal(edited.progress.written, 2);
  assert.equal(edited.progress.totalFees, 10000);
  assert.equal(edited.current.id, 'cust-b');
});

test('16 queue html: clickable names, editor, progress, 48px taps, Urdu', () => {
  const customers = seed();
  const session = createInstallationFeeQueue(customers);
  const html = installationFeeQueueHtml({ customers, session, lang: 'ur' });
  assert.match(html, /data-ifnw-jump="cust-c"/);
  assert.match(html, /data-ifnw-profile="cust-b"/);
  assert.match(html, /data-ifnw-input/);
  assert.match(html, /data-ifnw-action="save"/);
  assert.match(html, /data-ifnw-action="skip"/);
  assert.match(html, /data-ifnw-action="back"/);
  assert.match(html, /data-ifnw-action="undo"/);
  assert.match(html, /aria-valuenow="40"/);
  assert.match(html, /min-height:48px/);
  assert.match(html, /انسٹالیشن فیس — ابھی نہیں لکھی/);
  assert.equal(installationFeeQueueToggleText(customers, 'en', false), 'Write fees (3 remaining)');
});

test('17 save through updateCustomerProfile lands on the profile field', () => {
  let state = createInitialState();
  state = addCustomer(state, { name: 'Pattern Fake G' }, new Date('2026-12-01T00:00:00Z'));
  const id = state.customers[0].id;
  const result = installationFeeQueueSave(
    createInstallationFeeQueue(state.customers), state.customers, '8000',
  );
  assert.equal(result.ok, true);
  state = updateCustomerProfile(state, result.savedId, { connectionFee: result.fee });
  assert.equal(state.customers[0].id, id);
  assert.equal(state.customers[0].connectionFee, 8000);
  assert.equal(buildTotalInstallationSummary(state.customers).connectionFees, 8000);
});

test('18 fee survives JSON backup export and merge-import, id intact', () => {
  let state = createInitialState();
  state = addCustomer(state, { name: 'Pattern Fake H' }, new Date('2026-12-01T00:00:00Z'));
  const id = state.customers[0].id;
  state = updateCustomerProfile(state, id, { connectionFee: 9500 });
  const backup = createJsonBackup(state, new Date('2026-12-20T00:00:00Z'));
  assert.match(backup, /9500/);
  const preview = previewJsonBackupMerge(createInitialState(), backup);
  const merged = preview.state ?? preview.mergedState ?? preview.nextState;
  assert.ok(merged, 'merge preview exposes the merged state');
  const customer = merged.customers.find((c) => c.id === id);
  assert.ok(customer, 'same customer id after import');
  assert.equal(customer.connectionFee, 9500);
  assert.equal(installationFeeQueueProgress(merged.customers).remaining, 0);
});

test('19 an old backup without the fee field imports without breaking counts', () => {
  let state = createInitialState();
  state = addCustomer(state, { name: 'Pattern Fake I' }, new Date('2026-12-01T00:00:00Z'));
  const doc = JSON.parse(createJsonBackup(state, new Date('2026-12-20T00:00:00Z')));
  const strip = (value) => {
    if (Array.isArray(value)) value.forEach(strip);
    else if (value && typeof value === 'object') {
      delete value.connectionFee;
      Object.values(value).forEach(strip);
    }
  };
  strip(doc);
  const preview = previewJsonBackupMerge(createInitialState(), JSON.stringify(doc));
  const merged = preview.state ?? preview.mergedState ?? preview.nextState;
  assert.ok(merged);
  assert.equal(installationFeeQueueProgress(merged.customers).remaining, 1);
});

test('20 app.js wires the queue under the Total Installation card', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const app = readFileSync(join(here, '..', 'app.js'), 'utf8');
  assert.match(app, /renderInstallFeeQueue\(sectionEl\)/);
  assert.match(app, /updateCustomerProfile\(state, result\.savedId, \{ connectionFee: result\.fee \}\)/);
  assert.match(app, /data-ifnw-action="toggle"/);
  assert.match(app, /selectCustomer\(profileBtn\.dataset\.ifnwProfile\)/);
});

test('21 amber icon alignment: same icon row, dot centred on value line', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const app = readFileSync(join(here, '..', 'app.js'), 'utf8');
  assert.match(app, /ifnw-amber-icon/);
  assert.match(app, /width:20px;height:20px;line-height:1;color:var\(--ds-warning\)/);
  assert.match(app, /align-items:center;gap:6px;line-height:1/);
  assert.match(app, /align-self:center;width:8px;height:8px/);
});
