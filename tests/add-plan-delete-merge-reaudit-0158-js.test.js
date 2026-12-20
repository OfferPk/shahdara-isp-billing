import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../customer-plan.js';
import * as D from '../customer-delete-clean-check.js';
import * as M from '../customer-record-merge-note.js';
import * as CORE from '../core.js';
const throws = fn => { try { fn(); return false; } catch { return true; } };
const badGetter = (obj, key) => { Object.defineProperty(obj, key, { get() { throw new Error('x'); } }); return obj; };
const freshState = () => CORE.addCustomer({ version: 1, nextCustomerNumber: 1, customers: [] }, 'Dummy Test', new Date(), { phone: '03000000000' });
const cleanFig = { duesCents: 0, baqayaOutstandingCents: 0 };
const merge = { id: 'MN-1', survivingRecord: 'CUST-1', mergedAwayRecord: 'CUST-2', operator: 'Dummy Operator', approver: 'Dummy Approver', mergeDate: '2026-12-21', mergedDues: 3000 };



test('1 malformed grouping fee refused, valid grouping kept', () => { assert.ok(Number.isNaN(P.parsePlanFee('1,50')) && Number.isNaN(P.parsePlanFee('15 00')) && P.parsePlanFee('1,500') === 1500 && P.parsePlanFee('1 500') === 1500); });
test('2 placeholder package is no package, fee still applies', () => { assert.ok(P.normalizePlan({ packageId: 'unknown', fee: '1500' }).fee === 1500 &&
  P.normalizePlan({ packageId: 'unknown', fee: '1500' }).packageLabel === '' &&
  P.normalizePlan({ packageId: 'tbd' }) === null && throws(() => P.normalizePlan({ packageId: 'nope' }))); });
test('3 invisible/tatweel fee parses, tatweel package label matches', () => { assert.ok(P.parsePlanFee('15\u200B00') === 1500 && P.parsePlanFee('15\u064000') === 1500 &&
  P.normalizePlan({ packageId: '5Mbps\u0640 / 150GB' }).fee === 1500); });
test('4 Urdu/fullwidth digit connection date canonical', () => { assert.ok(P.normalizePlan({ connectionDate: '۲۰۲۶-۱۲-۲۱' }).connectionDate === '2026-12-21' &&
  P.normalizePlan({ connectionDate: '２０２６-１２-２１' }).connectionDate === '2026-12-21'); });
test('5 absurd connection years refused', () => { assert.ok(throws(() => P.normalizePlan({ connectionDate: '0000-01-01' })) && throws(() => P.normalizePlan({ connectionDate: '9999-01-01' }))); });
test('6 placeholder packageLabel does not wipe saved package', () => { assert.ok((() => {
  const s = freshState(); const id = s.customers[0].id;
  const s1 = P.applyCustomerPlan(s, id, { packageLabel: '5Mbps / 150GB', fee: 1500 }).nextState;
  const s2 = P.applyCustomerPlan(s1, id, { packageLabel: 'unknown', fee: 1600 }).nextState;
  const s3 = P.applyCustomerPlan(s2, id, { packageLabel: '-', fee: 1700 }).nextState;
  return s3.customers[0].packageSpeed === '5Mbps / 150GB' && s3.customers[0].monthlySellingAmount === 1700;
})()); });
test('7 canonical id variant finds customer, stored id unchanged', () => { assert.ok((() => {
  const s = freshState(); s.customers[0] = { ...s.customers[0], id: 7 };
  const a = P.applyCustomerPlan(s, '007', { packageLabel: '5Mbps / 150GB', fee: 1500 });
  const b = P.applyCustomerPlan(s, '۷', { fee: 1600 });
  return a.nextState.customers[0].id === 7 && a.nextState.customers[0].monthlySellingAmount === 1500 && !!a.billed &&
    b.nextState.customers[0].id === 7 && b.nextState.customers[0].monthlySellingAmount === 1600;
})()); });
test('8 forged plan/state shapes never crash', () => { assert.ok((() => {
  const s = freshState(); const id = s.customers[0].id;
  const badPlan = badGetter({}, 'fee');
  return P.normalizePlan(null) === null && P.normalizePlan('junk') === null &&
    throws(() => P.applyCustomerPlan(s, id, badPlan)) === false &&
    throws(() => P.applyCustomerPlan({ customers: {} }, id, { fee: 1500 })) &&
    throws(() => P.applyCustomerPlan({ customers: [{ id, bills: {} }] }, id, { fee: 1500 }));
})()); });
test('9 placeholder tbd id never clean, tbd bills each count', () => { assert.ok(D.customerDeleteCleanCheck({ id: 'tbd', bills: [], manualBaqaya: [] }, cleanFig).clean === false &&
  D.customerDeleteCleanCheck({ id: 'C1', bills: [{ id: 'tbd' }, { id: 'TBD' }], manualBaqaya: [] }, cleanFig).billCount === 2); });
test('10 fullwidth-letter/tatweel bill id dedupes', () => { assert.ok(D.customerDeleteCleanCheck({ id: 'C1', bills: [{ id: 'B1' }, { id: 'Ｂ1' }, { id: 'B\u06401' }], manualBaqaya: [] }, cleanFig).billCount === 1); });
test('11 throwing getters never crash, never clean', () => { assert.ok((() => {
  const badCust = badGetter({ bills: [], manualBaqaya: [] }, 'id');
  const badBill = badGetter({}, 'id');
  const badFig = badGetter({ baqayaOutstandingCents: 0 }, 'duesCents');
  return D.customerDeleteCleanCheck(badCust, cleanFig).clean === false &&
    D.customerDeleteCleanCheck({ id: 'C1', bills: [badBill], manualBaqaya: [] }, cleanFig).clean === false &&
    D.customerDeleteCleanCheck({ id: 'C1', bills: [], manualBaqaya: [] }, badFig).clean === false;
})()); });
test('12 tiny negative amount never PKR -0', () => { assert.ok(D.formatCustomerDeleteAmount(-0.001) === 'PKR 0' && D.formatCustomerDeleteAmount(0.001) === 'PKR 0'); });
test('13 refusal text forged getter falls back', () => { assert.ok((() => {
  const bad = badGetter({}, 'reasons');
  return /could not be checked/.test(D.customerDeleteRefusalText(bad));
})()); });
test('14 zero id never clean, zero bill ids each count', () => { assert.ok(D.customerDeleteCleanCheck({ id: 0, bills: [], manualBaqaya: [] }, cleanFig).clean === false &&
  D.customerDeleteCleanCheck({ id: '00', bills: [], manualBaqaya: [] }, cleanFig).clean === false &&
  D.customerDeleteCleanCheck({ id: 'C1', bills: [{ id: 0 }, { id: '0' }], manualBaqaya: [] }, cleanFig).billCount === 2); });
test('15 pending/question placeholder refused everywhere', () => { assert.ok(M.normalizeCustomerRecordMerge({ ...merge, operator: 'pending' }) === null &&
  M.normalizeCustomerRecordMerge({ ...merge, approver: '?' }) === null &&
  M.normalizeCustomerRecordMerge({ ...merge, id: 'pending' }) === null &&
  M.normalizeCustomerRecordMerge({ ...merge, survivingRecord: 'not applicable' }) === null); });
test('16 tatweel self-approval and self-merge refused', () => { assert.ok(M.normalizeCustomerRecordMerge({ ...merge, approver: 'Dummy\u0640 Operator' }) === null &&
  M.normalizeCustomerRecordMerge({ ...merge, mergedAwayRecord: 'CUST\u0640-1' }) === null &&
  M.normalizeCustomerRecordMergeList([merge, { ...merge, id: 'MN-2', mergedAwayRecord: 'CUST\u0640-2' }]).length === 1); });
test('17 absurd merge years invalid', () => { assert.ok(M.validCustomerRecordMergeDay('0001-01-01') === false && M.validCustomerRecordMergeDay('9999-01-01') === false &&
  M.validCustomerRecordMergeDay('2026-12-21') === true); });
test('18 throwing getters never crash merge paths', () => { assert.ok((() => {
  const bad = badGetter({ ...merge }, 'id');
  const badHist = badGetter({}, 'text');
  return M.normalizeCustomerRecordMerge(bad) === null &&
    M.normalizeCustomerRecordMergeList([bad, merge]).length === 1 &&
    M.customerRecordMergeMergedHistory(merge, [
      { reference: 'CUST-1', dues: 1000, history: [badHist] },
      { reference: 'CUST-2', dues: 2000, history: [] }]) !== null;
})()); });
test('19 placeholder fields carried over dropped', () => { assert.ok((() => {
  const out = M.normalizeCustomerRecordMerge({ ...merge, fieldsCarriedOver: ['phone', 'unknown', '-', 'tbd', 'area'] });
  return JSON.stringify(out.fieldsCarriedOver) === JSON.stringify(['phone', 'area']);
})()); });
test('20 history tatweel duplicate one entry, absurd date blanked', () => { assert.ok((() => {
  const out = M.customerRecordMergeMergedHistory(merge, [
    { reference: 'CUST-1', dues: 1000, history: [{ date: '9999-01-01', text: 'Dummy note' }, { date: '9999-01-01', text: 'Dummy\u0640 note' }] },
    { reference: 'CUST-2', dues: 2000, history: [] }]);
  return out.history.length === 1 && out.history[0].date === '';
})()); });
