// Dues arrears/bad-debt/balance re-audit 3 JS batch — 20 counted fixes.
// Pattern-fake data only; no real customer data. CSS untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '../arrears-writeoffs.js';
import * as B from '../bad-debt-ledger.js';
import * as C from '../balance-confirmations.js';
const wo = (o = {}) => ({ id: 'W1', customerId: 'C1', customerName: 'Fake', bills: [{ billId: 'B1', amount: 100 }], reason: 'gone', approver: 'Owner', approvalId: 'A1', writeOffDate: '2026-12-01', ...o });
const bd = (o = {}) => ({ badDebtId: 'BD-101', customerId: 'C1', amount: 100, bills: [{ month: '2026-11', amount: 100 }], writeOffDate: '2026-12-01', status: 'written-off', ...o });
const cf = (o = {}) => ({ id: 'CF1', customer: 'C1', customerName: 'Fake', balance: 100, date: '2026-12-01', method: 'message', recordedBy: 'Owner', note: 'ok', ...o });
const checks = [
  ['1 arrears bracket/tatweel id customer bill canonical dedupe', () => {
    assert.equal(A.normalizeWriteOff(wo({ customerId: '[C1].' })).customerId, 'C1');
    assert.equal(A.normalizeWriteOffList([wo({ customerId: '[C1]' }),
      wo({ id: 'W2', customerId: 'C1', bills: [{ billId: '[B1]', amount: 50 }] })]).length, 1);
    assert.equal(A.writeOffsForCustomer([wo({ customerId: 'Cـ1' })], 'C1').length, 1);
    assert.equal(A.isBillWrittenOff([wo()], '[B1].'), true);
  }],
  ['2 arrears compound placeholder refused/cleared pure Urdu kept', () => {
    for (const s of ['null/unknown', 'n/a - none', 'unknown / tbd', 'نامعلوم / معلوم نہیں']) {
      assert.equal(A.normalizeWriteOff(wo({ reason: s })), null, s);
    }
    assert.equal(A.normalizeWriteOff(wo({ customerName: 'null/unknown' })).customerName, '');
    assert.equal(A.normalizeWriteOff(wo({ reason: 'کسٹمر چلا گیا' })).reason, 'کسٹمر چلا گیا');
  }],
  ['3 arrears colon slash-dash Urdu-colon amount bracket refused', () => {
    assert.equal(A.writeOffAmountCents({ amount: 'PKR: 1,500' }, 'amountCents', 'amount'), 150000);
    assert.equal(A.writeOffAmountCents({ amount: 'Rs. 1500/-' }, 'amountCents', 'amount'), 150000);
    assert.equal(A.writeOffAmountCents({ amount: '1500/-' }, 'amountCents', 'amount'), 150000);
    assert.equal(A.writeOffAmountCents({ amount: 'روپے: ۵۰۰' }, 'amountCents', 'amount'), 50000);
    assert.equal(A.writeOffAmountCents({ amount: '(1500)' }, 'amountCents', 'amount'), null);
    assert.equal(A.writeOffAmountCents({ amount: 'PKR: 1,0,000' }, 'amountCents', 'amount'), null);
  }],
  ['4 arrears single-digit bracket date canonical day-first refused', () => {
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026-12-1' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '2026/1/5' })).writeOffDate, '2026-01-05');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '[2026-12-01].' })).writeOffDate, '2026-12-01');
    assert.equal(A.normalizeWriteOff(wo({ writeOffDate: '31-10-2026' })), null);
    assert.equal(A.validWriteOffDate('31-10-2026'), false);
  }],
  ['5 arrears fallback customer bill approval date fields', () => {
    const r = A.normalizeWriteOff({ id: 'W1', customer: 'C9', bills: [{ id: 'B9', balanceDue: 100 }],
      reason: 'gone', approver: 'Owner', approval_id: 'A9', date: '2026-12-01' });
    assert.equal(r.customerId, 'C9'); assert.equal(r.bills[0].billId, 'B9');
    assert.equal(r.amountCents, 10000); assert.equal(r.approvalId, 'A9');
    const rec = A.reconcileDues([{ billId: 'B1', customer: 'C1', balanceDue: 100 }], [wo()]);
    assert.equal(rec.reconciles, true);
  }],
  ['6 arrears gone bracket flag compound Urdu status refused', () => {
    for (const o of [{ status: 'حذف شدہ۔' }, { status: 'deleted/archived' }, { deleted: '(yes)' }, { status: 'منسوخ' }]) {
      assert.equal(A.normalizeWriteOff(wo(o)), null, JSON.stringify(o));
    }
    const r = A.reconcileDues([{ id: 'B1', amount: 100 }, { id: 'B2', amount: 50, status: 'حذف شدہ' }], [wo()]);
    assert.equal(r.totalCents, 10000); assert.equal(r.reconciles, true);
  }],
  ['7 arrears HTML CSV bracket label view stored kept', () => {
    const rec = wo({ customerName: '[Fake House].', reason: '[gone].' });
    assert.match(A.writeOffHtml(rec), /Fake House/);
    assert.doesNotMatch(A.writeOffHtml(rec), /\[Fake/);
    assert.match(A.writeOffCsv([wo({ customerName: '[Fake].' })]), /,Fake,/);
    assert.equal(A.normalizeWriteOff(rec).customerName, '[Fake House].');
  }],
  ['8 bad-debt bracket customer register month canonical lookup', () => {
    assert.equal(B.activeBadDebtFor([bd({ customerId: '[C1].' })], 'C1').customerId, 'C1');
    assert.equal(B.sanitizeBadDebts([bd({ badDebtId: '[BD-101].', bills: [{ month: '[2026-11].', amount: 100 }] })])[0].badDebtId, 'BD-101');
    assert.equal(B.sanitizeBadDebts([bd({ badDebtId: '[BD-101].', bills: [{ month: '[2026-11].', amount: 100 }] })])[0].bills[0].month, '2026-11');
    assert.equal(B.nextBadDebtId([{ badDebtId: '[BD-101].' }]), 'BD-102');
  }],
  ['9 bad-debt compound placeholder cleared pure Urdu kept', () => {
    assert.equal(B.sanitizeBadDebts([bd({ writeOffReason: 'null/unknown' })])[0].writeOffReason, '');
    assert.equal(B.sanitizeBadDebts([bd({ customerId: 'n/a - none' })]).length, 0);
    assert.equal(B.sanitizeBadDebts([bd({ writeOffReason: 'کسٹمر چلا گیا' })])[0].writeOffReason, 'کسٹمر چلا گیا');
  }],
  ['10 bad-debt colon slash-dash amount bracket refused', () => {
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: 'PKR: 1,500' })])[0].amount, 1500);
    assert.equal(B.sanitizeBadDebts([bd({ bills: [], amount: '1500/-' })])[0].amount, 1500);
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true }, [], '(1500)').eligible, false);
  }],
  ['11 bad-debt single-digit month date canonical', () => {
    const r = B.sanitizeBadDebts([bd({ bills: [{ month: '2026-9', amount: 100 }], writeOffDate: '2026-12-1' })])[0];
    assert.equal(r.bills[0].month, '2026-09'); assert.equal(r.writeOffDate, '2026-12-01');
    assert.equal(B.sanitizeBadDebts([bd({ bills: [{ month: '2026/9/5', amount: 100 }] })])[0].bills[0].month, '2026-09');
  }],
  ['12 bad-debt fallback id customer billMonth balanceDue reason date', () => {
    const r = B.sanitizeBadDebts([{ id: 'BD-102', customer: 'C9', bills: [{ billMonth: '2026-11', balanceDue: 100 }],
      reason: 'gone', date: '2026-12-01', status: 'written-off' }])[0];
    assert.equal(r.badDebtId, 'BD-102'); assert.equal(r.customerId, 'C9');
    assert.equal(r.amount, 100); assert.equal(r.writeOffReason, 'gone'); assert.equal(r.writeOffDate, '2026-12-01');
  }],
  ['13 bad-debt Urdu bracket compound status and flag', () => {
    assert.equal(B.sanitizeBadDebts([bd({ status: 'معاف' })])[0].status, 'written-off');
    assert.equal(B.sanitizeBadDebts([bd({ status: 'بحال شدہ', restoredAt: '2026-12-05' })])[0].status, 'restored');
    assert.equal(B.sanitizeBadDebts([bd({ status: 'حذف شدہ' })]).length, 0);
    assert.equal(B.sanitizeBadDebts([bd({ status: 'deleted/archived' })]).length, 0);
    for (const v of ['(yes)', 'ہاں۔', 'جی']) {
      assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: v }, [], 100).eligible, true, v);
    }
    assert.equal(B.badDebtWriteOffQuote({ id: 'C1', archived: true, status: 'حذف شدہ' }, [], 100).reason, 'deleted');
  }],
  ['14 balance bracket customer id canonical dedupe find', () => {
    assert.equal(C.confirmationsForCustomer([cf({ customer: '[C1].' })], 'C1').length, 1);
    assert.equal(C.normalizeBalanceConfirmationList([cf({ customer: '[C1]' }),
      cf({ id: 'CF2', customer: 'C1', balance: 200 })]).length, 1);
    assert.equal(C.findBalanceConfirmation([cf()], '[CF1].').id, 'CF1');
  }],
  ['15 balance compound placeholder cleared pure Urdu kept', () => {
    const r = C.normalizeBalanceConfirmation(cf({ customerName: 'null/unknown', note: 'n/a - none', recordedBy: 'unknown / tbd' }));
    assert.equal(r.customerName, ''); assert.equal(r.note, ''); assert.equal(r.recordedBy, '');
    assert.equal(C.normalizeBalanceConfirmation(cf({ customer: 'null/unknown' })), null);
    assert.equal(C.normalizeBalanceConfirmation(cf({ note: 'کسٹمر نے تصدیق کی' })).note, 'کسٹمر نے تصدیق کی');
  }],
  ['16 balance colon slash-dash amount bracket refused', () => {
    assert.equal(C.balanceConfirmationAmountCents({ balance: 'PKR: 1,500' }), 150000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '1500/-' }), 150000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: 'روپے: ۵۰۰' }), 50000);
    assert.equal(C.balanceConfirmationAmountCents({ balance: '(1500)' }), null);
  }],
  ['17 balance single-digit bracket date canonical day-first refused', () => {
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '2026-12-1' })).date, '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '[2026-12-01].' })).date, '2026-12-01');
    assert.equal(C.normalizeBalanceConfirmation(cf({ date: '05-10-2026' })), null);
    assert.equal(C.validBalanceConfirmationDate('05-10-2026'), null);
  }],
  ['18 balance fallback customerId amount confirmedAt channel by', () => {
    const r = C.normalizeBalanceConfirmation({ id: 'CF1', customerId: 'C9', amount: 100,
      confirmedAt: '2026-12-01', channel: 'whatsapp', by: 'Owner' });
    assert.equal(r.customer, 'C9'); assert.equal(r.balanceCents, 10000);
    assert.equal(r.date, '2026-12-01'); assert.equal(r.method, 'message'); assert.equal(r.recordedBy, 'Owner');
  }],
  ['19 balance Urdu bracket method label follows', () => {
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'روبرو' })).method, 'in-person');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'فون کال' })).method, 'message');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: 'تحریری' })).method, 'paper');
    assert.equal(C.normalizeBalanceConfirmation(cf({ method: '[whatsapp].' })).method, 'message');
    assert.equal(C.balanceConfirmationMethodLabel('روبرو'), 'In person');
  }],
  ['20 balance gone compound Urdu and HTML CSV bracket label view', () => {
    for (const o of [{ status: 'deleted/archived' }, { deleted: '(yes)' }, { status: 'حذف شدہ' }]) {
      assert.equal(C.normalizeBalanceConfirmation(cf(o)), null, JSON.stringify(o));
    }
    assert.match(C.balanceConfirmationHtml([cf({ customerName: '[Fake].', note: '[ok].' })]), /<td>Fake<\/td>/);
    assert.match(C.balanceConfirmationCsv([cf({ customerName: '[Fake].' })]), /,Fake,/);
    assert.equal(C.normalizeBalanceConfirmation(cf({ customerName: '[Fake].' })).customerName, '[Fake].');
  }],
];
for (const [name, fn] of checks) test(name, fn);
