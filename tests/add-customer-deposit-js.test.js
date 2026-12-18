// Add Customer deposit JS batch pins (pattern-fake data only).
// 20 verified fixes across deposit-notes.js, deposit-slips.js and
// deposit-topup.js: Urdu-digit folding, plain-number money guards,
// duplicate/forge refusal, CSV formula guard, bidi/object text
// hygiene, and balance guards. No CSS, no i18n, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validDepositNoteDate,
  validDepositNotePeriod,
  depositNoteAmountCents,
  normalizeDepositNote,
  normalizeDepositNoteList,
  depositBalance,
  depositBalanceText,
  depositNoteCsv,
} from '../deposit-notes.js';
import {
  validDepositSlipDate,
  validDepositSlipMonth,
  normalizeDepositSlip,
  normalizeDepositSlipList,
  addDepositSlip,
  findDepositSlip,
  depositSlipsForMonth,
  depositSlipCsv,
} from '../deposit-slips.js';
import {
  validDepositTopUpDate,
  normalizeDepositTopUp,
  depositRegisterBalance,
  depositWithTopUpsBalance,
  formatDepositTopUpAmount,
  depositTopUpCsv,
} from '../deposit-topup.js';

const note = (overrides = {}) => ({
  id: 'DN-1', depositId: 'DEP-1', customerId: 'CUST-1',
  customerName: 'Fake Name', kind: 'interest', period: '2026-01',
  basis: 'Yearly interest', amountCents: 5000, noteDate: '2026-01-31',
  ...overrides,
});
const slip = (overrides = {}) => ({
  id: 'DS-1', date: '2026-10-05', amount: 45000, slipNumber: 'SLIP-101',
  collector: 'Fake Collector', coveredDates: ['2026-10-01'],
  ...overrides,
});
const top = (overrides = {}) => ({
  id: 'TU-1', depositRef: 'DEP-1', customer: 'Fake Name',
  amountAdded: 1000, date: '2026-10-05', reason: 'Package upgraded',
  source: 'Cash', ...overrides,
});

// Fix 1: Urdu-digit note date and period fold to canonical ASCII.
test('fix1: deposit note Urdu-digit date/period accepted and canonical', () => {
  assert.equal(validDepositNoteDate('۲۰۲۶-۰۱-۳۱'), true);
  assert.equal(validDepositNotePeriod('۲۰۲۶-۰۱'), true);
  const n = normalizeDepositNote(note({ noteDate: '۲۰۲۶-۰۱-۳۱', period: '۲۰۲۶-۰۱' }));
  assert.equal(n.noteDate, '2026-01-31');
  assert.equal(n.period, '2026-01');
});

// Fix 2: Urdu-digit amounts fold; exponent/hex text is never money.
test('fix2: deposit note amount Urdu digits fold, exponent/hex refused', () => {
  assert.equal(depositNoteAmountCents({ amount: '۵۰۰' }, 'amountCents', 'amount'), 50000);
  assert.equal(depositNoteAmountCents({ amountCents: '۵۰۰۰' }, 'amountCents', 'amount'), 5000);
  assert.equal(depositNoteAmountCents({ amount: '1e3' }, 'amountCents', 'amount'), null);
  assert.equal(depositNoteAmountCents({ amount: '0x10' }, 'amountCents', 'amount'), null);
});

// Fix 3: a duplicated stored note id counts once, never twice.
test('fix3: duplicate deposit note id deduped in list and balance', () => {
  assert.equal(normalizeDepositNoteList([note(), note()]).length, 1);
  assert.equal(depositBalance([note(), note()], 'DEP-1', 100000).notesCents, 5000);
});

// Fix 4: a half or forged superseded mark refuses the note.
test('fix4: forged superseded marks refused', () => {
  assert.equal(normalizeDepositNote(note({ supersededBy: 'DN-1', supersededDate: '2026-02-01' })), null);
  assert.equal(normalizeDepositNote(note({ supersededBy: 'DN-2', supersededDate: 'garbage' })), null);
  assert.equal(normalizeDepositNote(note({ supersededBy: 'DN-2' })), null);
  assert.equal(normalizeDepositNote(note({ supersededDate: '2026-02-01' })), null);
  assert.notEqual(normalizeDepositNote(note({ supersededBy: 'DN-2', supersededDate: '2026-02-01' })), null);
});

// Fix 5: CSV formula cells are neutralised, negative amounts are not.
test('fix5: deposit note CSV formula guard', () => {
  assert.match(depositNoteCsv([note({ basis: '=2+5' })]), /,'=2\+5,/);
  assert.match(depositNoteCsv([note({ customerName: '@SUM(A1)' })]), /,'@SUM\(A1\),/);
  assert.match(depositNoteCsv([note({ amountCents: -20000 })]), /,-200\.00,/);
});

// Fix 6: bidi marks stripped; an object never becomes a fake id.
test('fix6: deposit note text hygiene (bidi stripped, object id refused)', () => {
  assert.equal(normalizeDepositNote(note({ id: 'DN-\u202E1' })).id, 'DN-1');
  assert.equal(normalizeDepositNote(note({ id: {} })), null);
});

// Fix 7: a forged balance object states nothing.
test('fix7: deposit balance text refuses forged figures', () => {
  const forged = { openingCents: 'x', notesCents: NaN, balanceCents: Infinity, activeCount: 1, supersededCount: 0 };
  assert.equal(depositBalanceText(forged), 'Balance not stated: the opening amount held is unusable.');
});

// Fix 8: Urdu-digit slip date, month and covered days fold.
test('fix8: deposit slip Urdu-digit date/month/covered fold', () => {
  assert.equal(validDepositSlipDate('۲۰۲۶-۱۰-۰۵'), '2026-10-05');
  assert.equal(validDepositSlipMonth('۲۰۲۶-۱۰'), '2026-10');
  const s = normalizeDepositSlip(slip({ date: '۲۰۲۶-۱۰-۰۵', coveredDates: ['۲۰۲۶-۱۰-۰۱', '2026-10-01'] }));
  assert.equal(s.date, '2026-10-05');
  assert.deepEqual(s.coveredDates, ['2026-10-01']);
  assert.equal(depositSlipsForMonth([slip()], '۲۰۲۶-۱۰').length, 1);
});

// Fix 9: slip-number reuse is canonical (case/spaces/dashes).
test('fix9: slip number reuse canonical check', () => {
  assert.equal(addDepositSlip([slip()], slip({ id: 'DS-2', slipNumber: 'slip-101' })).length, 1);
  assert.equal(addDepositSlip([slip()], slip({ id: 'DS-2', slipNumber: 'SLIP 101' })).length, 1);
});

// Fix 10: a covered day after the slip date refuses the slip.
test('fix10: future covered day refused', () => {
  assert.equal(normalizeDepositSlip(slip({ coveredDates: ['2026-12-01'] })), null);
});

// Fix 11: CSV formula cells are neutralised.
test('fix11: deposit slip CSV formula guard', () => {
  assert.match(depositSlipCsv([slip({ collector: '=cmd' })]), /,'=cmd,/);
});

// Fix 12: find trims the id; bidi marks stripped from text.
test('fix12: deposit slip find trim and bidi hygiene', () => {
  assert.equal(findDepositSlip([slip()], ' DS-1 ').id, 'DS-1');
  assert.equal(normalizeDepositSlip(slip({ collector: 'Fake\u202EName' })).collector, 'FakeName');
});

// Fix 13: a stored reused slip number without explanation never counts.
test('fix13: duplicate slip number dropped from normalised list', () => {
  assert.equal(normalizeDepositSlipList([slip(), slip({ id: 'DS-2' })]).length, 1);
  assert.equal(normalizeDepositSlipList([
    slip(), slip({ id: 'DS-2', reuseExplanation: 'bank reissued' }),
  ]).length, 2);
});

// Fix 14: Urdu-digit top-up date folds to canonical ASCII.
test('fix14: deposit top-up Urdu-digit date accepted and canonical', () => {
  assert.equal(validDepositTopUpDate('۲۰۲۶-۱۰-۰۵'), true);
  assert.equal(normalizeDepositTopUp(top({ date: '۲۰۲۶-۱۰-۰۵' })).date, '2026-10-05');
});

// Fix 15: Urdu-digit top-up amount and cents text fold.
test('fix15: deposit top-up Urdu-digit amount/cents fold', () => {
  assert.equal(normalizeDepositTopUp(top({ amountAdded: '۱۰۰۰' })).amountAddedCents, 100000);
  assert.equal(normalizeDepositTopUp(top({ amountAdded: undefined, amountAddedCents: '۱۰۰۰۰۰' })).amountAddedCents, 100000);
});

// Fix 16: exponent/hex text is never a top-up amount.
test('fix16: deposit top-up exponent/hex amount refused', () => {
  assert.equal(normalizeDepositTopUp(top({ amountAdded: '1e3' })), null);
  assert.equal(normalizeDepositTopUp(top({ amountAdded: '0x10' })), null);
});

// Fix 17: CSV formula cells are neutralised.
test('fix17: deposit top-up CSV formula guard', () => {
  assert.match(depositTopUpCsv([top({ customer: '=2+5' })]), /,'=2\+5,/);
});

// Fix 18: bidi marks stripped; an object never becomes a fake id.
test('fix18: deposit top-up text hygiene', () => {
  assert.equal(normalizeDepositTopUp(top({ reason: 'ok\u202Ebad' })).reason, 'okbad');
  assert.equal(normalizeDepositTopUp(top({ id: {} })), null);
});

// Fix 19: held/added money cannot be negative in a stated balance.
test('fix19: deposit balance negative original/top-up refused', () => {
  assert.equal(depositRegisterBalance(-100, 0, 0), null);
  assert.equal(depositRegisterBalance(100, -5, 0), null);
  assert.notEqual(depositRegisterBalance(100, 5, -50), null);
});

// Fix 20: no deposit named, no balance; bad amounts never print.
test('fix20: blank-reference balance and bad amount format refused', () => {
  assert.equal(depositWithTopUpsBalance([top()], '', 1000, 0), null);
  assert.equal(formatDepositTopUpAmount(-500), 'not recorded');
  assert.equal(formatDepositTopUpAmount(10.5), 'not recorded');
});
