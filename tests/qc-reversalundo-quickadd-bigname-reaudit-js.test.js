// QC re-audit batch (slot3-qc-0035): reversal-undo, new-customer
// quick-add and big-name-confirm guards. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../quick-collect-reversal-undo.js';
import * as Q from '../quick-collect-new-customer-quick-add.js';
import * as B from '../quick-collect-big-name-confirm.js';
const D = '2026-12-20';
const base = { id: 'p1', amount: 1000, method: 'Cash' };
const inp = { name: 'Fake Name', phone: '03012345678', mohalla: 'Fake Mohalla' };
const getter = (obj, key) => Object.defineProperty(obj, key, { get() { throw new Error('damaged'); } });
const checks = [
['1 R voided/status/archived Urdu+punct', () => R.quickCollectReversalUndoFields({ ...base, voided: 'ہاں' }, { date: D }) === null
  && R.quickCollectReversalUndoFields({ ...base, status: 'منسوخ' }, { date: D }) === null
  && R.quickCollectReversalUndoFields({ ...base, archived: 'yes.' }, { date: D }) === null],
['2 R Urdu placeholder id/method/reason', () => R.quickCollectReversalUndoFields({ ...base, id: 'نامعلوم' }, { date: D }) === null
  && R.quickCollectReversalUndoFields({ ...base, method: 'نامعلوم' }, { date: D }) === null
  && R.quickCollectReversalUndoFields(base, { date: D, reason: 'نامعلوم' }).reversalLink.reason === R.QUICK_COLLECT_REVERSAL_UNDO_REASON],
['3 R amountCents separate, string amount pin', () => R.quickCollectReversalUndoFields({ id: 'p1', amount: 'garbage', amountCents: 150000, method: 'Cash' }, { date: D })?.amount === -1500
  && R.quickCollectReversalUndoFields(getter({ id: 'p1', amountCents: '۱۵۰۰۰۰', method: 'Cash' }, 'amount'), { date: D })?.amount === -1500
  && R.quickCollectReversalUndoFields({ ...base, amount: '3000' }, { date: D }) === null],
['4 R method Urdu/punct canonical, getter safe', () => R.quickCollectReversalUndoFields({ ...base, method: 'نقد' }, { date: D })?.method === 'Cash'
  && R.quickCollectReversalUndoFields({ ...base, method: 'ایزی پیسہ' }, { date: D })?.method === 'Easypaisa'
  && R.quickCollectReversalUndoFields({ ...base, method: 'Cash.' }, { date: D })?.method === 'Cash'
  && R.quickCollectReversalUndoFields(getter({ id: 'p1', amount: 100 }, 'method'), { date: D }) === null],
['5 R plain Urdu no/placeholder charges', () => R.quickCollectReversalUndoIsPlainPayment({ hasWaiver: 'نہیں' }) === true
  && R.quickCollectReversalUndoIsPlainPayment({ ticketCharges: ['نامعلوم', '—'], addonCharges: ['unknown.'] }) === true
  && R.quickCollectReversalUndoIsPlainPayment({ hasWaiver: 'ہاں' }) === false],
['6 R placeholder link allowed, cleared slash blocked', () => R.quickCollectReversalUndoFields({ ...base, reversesPaymentId: 'نامعلوم' }, { date: D }) !== null
  && R.quickCollectReversalUndoFields({ ...base, reversalLink: { reversesPaymentId: 'نامعلوم' } }, { date: D }) !== null
  && R.quickCollectReversalUndoFields({ ...base, clearedWaada: { promiseDate: '2026/12/20' } }, { date: D }) === null],
['7 R date slash/dot normalize, getter/options safe', () => R.quickCollectReversalUndoFields(base, { date: '2026/12/20' })?.date === D
  && R.quickCollectReversalUndoFields(base, { date: '2026.12.20' })?.reversalLink.date === D
  && R.quickCollectReversalUndoFields(base, { date: '2026/02/30' }) === null
  && R.quickCollectReversalUndoFields(getter({ ...base }, 'voided'), { date: D }) === null
  && R.quickCollectReversalUndoFields(base, null) === null],
['8 Q Urdu placeholder name/mohalla refused', () => Boolean(Q.validateQuickAddCustomer({ ...inp, name: 'نامعلوم' }).errors.name)
  && Boolean(Q.validateQuickAddCustomer({ ...inp, mohalla: 'نامعلوم' }).errors.mohalla)],
['9 Q Urdu placeholder package is blank', () => { const a = Q.validateQuickAddCustomer({ ...inp, packageId: 'نامعلوم' });
  const b = Q.validateQuickAddCustomer({ ...inp, packageId: 'کوئی پیکیج نہیں' });
  return !a.errors.package && a.values.package === null && !b.errors.package && b.values.package === null; }],
['10 Q phone invisible/tatweel/fullwidth-parens canonical', () => Q.validateQuickAddCustomer({ ...inp, phone: '0301\u200b2345678' }).values.phone === '03012345678'
  && Q.validateQuickAddCustomer({ ...inp, phone: '۰۳۰۱ـ۲۳۴۵۶۷۸' }).values.phone === '03012345678'
  && Q.validateQuickAddCustomer({ ...inp, phone: '（0301）2345678' }).values.phone === '03012345678'],
['11 Q format currency string, bad grouping refused', () => Q.formatQuickAddAmount('Rs. 1,500/-') === 'PKR 1,500'
  && Q.formatQuickAddAmount('۱۵۰۰ روپے') === 'PKR 1,500'
  && Q.formatQuickAddAmount('1,0,00') === 'Not set' && Q.formatQuickAddAmount('1.5e3') === 'Not set' && Q.formatQuickAddAmount('1500') === 'Not set'],
['12 Q summary hash-Urdu number, Urdu placeholder name/mohalla', () => {
  const t = Q.quickAddCustomerSummaryText({ ok: true, customer: { customerNumber: '#۱۲', name: 'نامعلوم', mohalla: 'نامعلوم' } });
  return t.includes('#12 Customer (Mohalla not recorded)'); }],
['13 Q summary money separate fields, placeholder label', () => {
  const t = Q.quickAddCustomerSummaryText({ ok: true, customer: { customerNumber: 1, name: 'Fake', mohalla: 'Fake Mohalla' },
    package: { label: 'Fake 15', price: 'Rs. 3000/-' }, billed: { dueAmount: 'garbage', dueAmountCents: 300000 } });
  const u = Q.quickAddCustomerSummaryText({ ok: true, customer: { name: 'Fake', mohalla: 'Fake Mohalla' },
    package: { label: 'نامعلوم', price: 3000 }, billed: { dueAmount: 3000 } });
  return t.includes('PKR 3,000/month') && t.includes("This month's bill PKR 3,000") && u.includes('No package yet'); }],
['14 Q name/mohalla invisible cleaned, punct placeholder refused', () => {
  const a = Q.validateQuickAddCustomer({ ...inp, name: 'Fake\u200b Name', mohalla: 'Fake\u0640 Mohalla' });
  return a.values.name === 'Fake Name' && a.values.mohalla === 'Fake Mohalla'
    && Boolean(Q.validateQuickAddCustomer({ ...inp, name: 'unknown.' }).errors.name)
    && Boolean(Q.validateQuickAddCustomer({ ...inp, mohalla: 'unknown.' }).errors.mohalla); }],
['15 B figure currency/lakh/Urdu, bad grouping refused', () => B.bigNameConfirmFigure('Rs. 1,50,000/-') === 150000
  && B.bigNameConfirmFigure('۱۵۰۰ روپے') === 1500 && B.bigNameConfirmFigure('1500/-') === 1500
  && B.bigNameConfirmFigure('1,0,00') === null && B.bigNameConfirmFigure('1.5e3') === null],
['16 B gone Urdu/punct', () => B.bigNameConfirmLine({ id: '1', name: 'Fake', archived: 'ہاں' }, 100) === null
  && B.bigNameConfirmLine({ id: '1', name: 'Fake', status: 'منسوخ' }, 100) === null
  && B.bigNameConfirmLine({ id: '1', name: 'Fake', deleted: 'yes.' }, 100) === null],
['17 B id hash-Urdu canonical, Urdu placeholder id no line', () => B.bigNameConfirmLine({ id: '#۱۲', name: 'Fake' }, 100)?.customerId === '12'
  && B.bigNameConfirmLine({ id: 'نامعلوم', name: 'Fake' }, 100) === null],
['18 B Urdu placeholder name/mohalla fallback', () => { const l = B.bigNameConfirmLine(
  { id: '1', name: 'نامعلوم', customerName: 'Fake Real', mohalla: 'نامعلوم', area: 'Fake Area' }, 100);
  return l?.name === 'Fake Real' && l?.mohalla === 'Fake Area'; }],
['19 B format/line dues currency string, placeholder mohalla dropped', () => B.formatBigNameConfirmAmount('Rs. 1500/-') === '1,500'
  && B.bigNameConfirmLineText({ name: 'Fake', mohalla: 'نامعلوم', dues: 'Rs. 1500/-', duesKnown: true }) === 'Fake — Dues PKR 1,500'],
['20 B duesCents separate field, getter fallback', () => B.bigNameConfirmLine({ id: '1', name: 'Fake', totalDuesCents: 150000 }, 'garbage')?.dues === 1500
  && B.bigNameConfirmLine(getter({ id: '1', name: 'Fake', duesCents: '۱۵۰۰۰۰' }, 'totalDuesCents'), null)?.dues === 1500],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
