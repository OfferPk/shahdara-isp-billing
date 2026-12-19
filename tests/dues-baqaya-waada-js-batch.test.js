// Dues baqaya/waada/promise JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidWaadaDate, addWaadaDays, dayOfMonthWaadaDate, computeWaadaChipDate,
  setCustomerWaada, computeRemainderWaada, remainderWaadaOf, isRemainderWaadaCurrent,
  clearedWaadaOf, restoreClearedWaada, stampRemainderWaada, getWaadaTier,
  waadaBadgeLabel, waadaOverdueDays, tierWaadaQueue, clearWaadaOnFullPayment,
  computeWaadaScore, REMAINDER_WAADA_NOTE,
} from '../waada-queue.js';
import {
  normalizePromise, normalizePromiseList, findPromise, removePromise,
  markPromiseDone, promiseCsv,
} from '../promise-tracker.js';
import {
  totalOutstandingFigures, manualBaqayaCardBadgeMarkup, manualBaqayaStatMarkup,
  manualBaqayaSectionMarkup, additionalPendingControlsMarkup,
} from '../manual-baqaya.js';

const cust = (over = {}) => ({ id: 'FAKE-1', name: 'Fake One', bills: [], manualBaqaya: [], ...over });

test('waada dates: Urdu digits fold, offsets integer-only, year<100 exact', () => {
  assert.equal(isValidWaadaDate('۲۰۲۶-۱۲-۱۹'), true);
  assert.equal(addWaadaDays('۲۰۲۶-۱۲-۱۹', 2), '2026-12-21');
  assert.equal(addWaadaDays('2026-12-19', 2.9), null);
  assert.equal(addWaadaDays('2026-12-19', true), null);
  assert.equal(addWaadaDays('2026-12-19', '0x2'), null);
  assert.equal(addWaadaDays('2026-12-19', Infinity), null);
  assert.equal(addWaadaDays('0099-12-31', 1), '0100-01-01');
  assert.equal(waadaOverdueDays('0099-12-31', '0100-01-02'), 2);
  assert.equal(dayOfMonthWaadaDate('2026-12-19', true), null);
  assert.equal(dayOfMonthWaadaDate('2026-12-19', '۱۰'), '2027-01-10');
  assert.equal(computeWaadaChipDate(' Plus2 ', '2026-12-19'), '2026-12-21');
  assert.equal(computeWaadaChipDate('custom', '2026-12-19', '۲۰۲۶-۱۲-۲۵'), '2026-12-25');
});

test('waada amounts: plain decimal/Urdu only, bool/hex/comma never money, note object dropped', () => {
  assert.equal(setCustomerWaada(cust(), { promiseDate: '۲۰۲۶-۱۲-۲۵', promiseAmount: '۵۰۰' }).promiseAmount, 500);
  assert.equal(setCustomerWaada(cust(), { promiseDate: '2026-12-25', promiseAmount: true }).promiseAmount, null);
  assert.equal(setCustomerWaada(cust(), { promiseDate: '2026-12-25', promiseAmount: '0x10' }).promiseAmount, null);
  assert.equal(setCustomerWaada(cust(), { promiseDate: '2026-12-25', promiseAmount: '1,000' }).promiseAmount, null);
  assert.equal(setCustomerWaada(cust(), { promiseDate: '2026-12-25', promiseNote: { a: 1 } }).promiseNote, '');
  assert.throws(() => setCustomerWaada([], { promiseDate: '2026-12-25' }), /Customer required/);
  assert.deepEqual(computeRemainderWaada('۱۰۰۰', '۵۰۰'), { remainder: 500 });
  assert.equal(computeRemainderWaada(1000, true), null);
  assert.equal(computeRemainderWaada('0x3e8', 500), null);
});

test('waada stamps: bool/hex amount refused, cleared negative restores amount-less, current trims', () => {
  assert.equal(remainderWaadaOf({ remainderWaada: { promiseDate: '2026-12-25', promiseAmount: true } }), null);
  assert.equal(remainderWaadaOf({ remainderWaada: { promiseDate: '2026-12-25', promiseAmount: '0x10' } }), null);
  assert.equal(isRemainderWaadaCurrent(
    cust({ promiseDate: ' 2026-12-25 ', promiseAmount: '500', promiseNote: `${REMAINDER_WAADA_NOTE} ` }),
    { promiseDate: '2026-12-25', promiseAmount: 500 }), true);
  assert.deepEqual(clearedWaadaOf({ clearedWaada: { promiseDate: '2026-12-25', promiseAmount: -500, promiseNote: ' x ' } }),
    { promiseDate: '2026-12-25', promiseAmount: null, promiseNote: 'x' });
  const restored = restoreClearedWaada(cust(), { promiseDate: '2026-12-25', promiseAmount: -5 });
  assert.equal(restored.promiseDate, '2026-12-25');
  assert.equal('promiseAmount' in restored, false);
});

test('waada stamp: duplicate month/payment stamps once, invalid previous dropped', () => {
  const c = cust({
    promiseDate: 'not-a-date', promiseAmount: -5,
    bills: [{ month: '2026-12', payments: [{ id: 'p1' }, { id: 'p1' }] },
            { month: '2026-12', payments: [{ id: 'p1' }] }],
  });
  const out = stampRemainderWaada(c, '2026-12', 'p1', { promiseDate: '2026-12-25', promiseAmount: '۵۰۰' });
  const stamps = out.bills.flatMap((b) => b.payments).filter((pay) => pay.remainderWaada);
  assert.equal(stamps.length, 1);
  assert.equal('previousWaada' in stamps[0].remainderWaada, false);
});

test('waada tier/queue: excluded customers, plain outstanding, duplicate customer once, badge today guard', () => {
  assert.equal(getWaadaTier(cust({ promiseDate: '2026-12-01' }), '۵۰۰', '2026-12-19'), 'broken');
  assert.equal(getWaadaTier(cust({ promiseDate: '2026-12-01' }), true, '2026-12-19'), null);
  assert.equal(getWaadaTier(cust({ promiseDate: '2026-12-01', archived: true }), 500, '2026-12-19'), null);
  assert.equal(getWaadaTier(cust({ promiseDate: '2026-12-01', isFreeConnection: true }), 500, '2026-12-19'), null);
  assert.equal(waadaBadgeLabel(cust({ promiseDate: '2999-12-25' }), 'garbage'), 'Waada: 2999-12-25');
  const entry = { customer: cust({ promiseDate: '2026-12-01' }), outstanding: 500 };
  const queue = tierWaadaQueue([entry, entry, { customer: cust({ id: 'FAKE-2' }), outstanding: true }], '2026-12-19');
  assert.equal(queue.broken.length, 1);
  assert.equal(queue.active.length, 0);
});

test('waada clear/score: unknown balance never clears, duplicate payment resolves once, voided variants', () => {
  const c = cust({ promiseDate: '2026-12-25' });
  assert.equal(clearWaadaOnFullPayment(c, NaN).cleared, false);
  assert.equal(clearWaadaOnFullPayment(c, '۵۰۰').cleared, false);
  assert.equal(clearWaadaOnFullPayment(c, '۰').cleared, true);
  const scored = cust({ bills: [{ payments: [
    { id: 'p1', date: '2026-12-20', clearedWaada: { promiseDate: '2026-12-25' } },
    { id: 'P1', date: '2026-12-20', clearedWaada: { promiseDate: '2026-12-25' } },
    { id: 'p2', date: '2026-12-20', voided: 'true', clearedWaada: { promiseDate: '2026-12-25' } },
  ] }] });
  assert.deepEqual(computeWaadaScore(scored, 0, '2026-12-19'), { kept: 1, broken: 0, total: 1 });
});

test('promise tracker: Urdu dates, numeric id kept, stray completion dropped, id case-insensitive', () => {
  const base = { id: 'PR-1', customerId: 'FAKE-1', promise: 'Call back', dueDate: '2026-12-25', status: 'open', completionDate: '' };
  assert.equal(normalizePromise({ ...base, dueDate: '۲۰۲۶-۱۲-۲۵' }).dueDate, '2026-12-25');
  assert.equal(normalizePromise({ ...base, id: 123 }).id, '123');
  assert.equal(normalizePromise({ ...base, completionDate: '2026-12-20' }).completionDate, '');
  assert.equal(normalizePromise({ ...base, promise: 'a\nb' }).promise, 'a b');
  assert.equal(normalizePromiseList([base, { ...base, id: 'pr-1' }]).length, 1);
  assert.equal(findPromise([base], 'pr-1').id, 'PR-1');
  assert.equal(removePromise([base], 'PR-1').length, 0);
  assert.equal(markPromiseDone([base], 'pr-1', '۲۰۲۶-۱۲-۲۰')[0].completionDate, '2026-12-20');
});

test('promise csv: formula cells defused', () => {
  const csv = promiseCsv([{ id: 'PR-1', customerId: '+FAKE', promise: '=2+2', dueDate: '2026-12-25', status: 'open', completionDate: '' }]);
  assert.ok(csv.includes("'+FAKE"));
  assert.ok(csv.includes("'=2+2"));
});

test('manual baqaya figures: duplicate month once, null/malformed safe, bool/Infinity balance ignored', () => {
  const allocs = { forMonth: () => ({ balanceDueCents: 100000 }) };
  assert.equal(totalOutstandingFigures(cust({ bills: [{ month: '2026-12' }, { month: '2026-12' }, null] }), allocs).billDuesCents, 100000);
  assert.equal(totalOutstandingFigures(cust({ bills: [{ month: '2026-12' }] }), { forMonth: () => ({ balanceDueCents: Infinity }) }).billDuesCents, 0);
  assert.equal(totalOutstandingFigures(cust({ bills: [{ month: '2026-12' }] }), { forMonth: () => ({ balanceDueCents: true }) }).billDuesCents, 0);
});

test('manual baqaya markup: free/deleted/null get no badge, stat, controls or Add', () => {
  const withEntry = { manualBaqaya: [{ id: 'MBQ-1', amount: 500, date: '2026-12-01', note: '', createdAt: '2026-12-01' }] };
  assert.equal(manualBaqayaCardBadgeMarkup(cust({ ...withEntry, isFreeConnection: true })), '');
  assert.equal(manualBaqayaStatMarkup(cust({ ...withEntry, isFreeConnection: true })), '');
  assert.equal(additionalPendingControlsMarkup(cust({ deleted: true })), '');
  assert.equal(manualBaqayaSectionMarkup(null).includes('data-add-baqaya'), false);
  assert.equal(manualBaqayaSectionMarkup(cust({ deleted: true })).includes('data-add-baqaya'), false);
});
