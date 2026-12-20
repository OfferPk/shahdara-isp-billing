// Add Customer check-in/onboarding/collector re-audit JS batch (20 fixes).
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../new-customer-checkin.js';
import * as O from '../onboarding-checklist.js';
import * as K from '../collector-onboarding.js';
const rec = (o={}) => ({ id:'CHK-1', customerId:'CUST-101', connectionDate:'2026-12-01', mohalla:'Mohalla Pattern A', ...o });

// Check-in 1-7
test('1 placeholder customer/mohalla refused', () => assert.ok(
  C.normalizeNewCustomerCheckin(rec({customerId:'unknown'})) === null &&
  C.normalizeNewCustomerCheckin(rec({mohalla:'نامعلوم'})) === null &&
  C.normalizeNewCustomerCheckin(rec({customerId:'test'})) === null));
test('2 fullwidth date normalised', () => assert.ok(
  C.normalizeNewCustomerCheckin(rec({connectionDate:'２０２６-１２-０１'}))?.connectionDate === '2026-12-01' &&
  C.windowEndDate('２０２６-１２-０１') === '2027-01-01'));
test('3 Urdu-digit duplicate customer deduped + lookup folds', () => assert.ok(
  C.normalizeNewCustomerCheckinList([rec(), rec({id:'CHK-2', customerId:'CUST-١٠١'})]).length === 1 &&
  C.findNewCustomerCheckin([rec({id:'CHK-١'})], 'CHK-1') !== null));
test('4 voided/removed status excluded', () => assert.ok(
  C.normalizeNewCustomerCheckin(rec({status:'voided'})) === null &&
  C.normalizeNewCustomerCheckin(rec({status:'removed'})) === null));
test('5 future last-contact not counted checked-in', () => assert.ok(
  C.newCustomerCheckinSummaryText([rec({lastContactDate:'2026-12-20'})], '2026-12-10').includes('0 already')));
test('6 CSV fullwidth formula neutralised', () => assert.ok(
  C.newCustomerCheckinCsv([rec({mohalla:'＝2+2'})]).includes('"\'＝2+2"')));
test('7 natural customer sort C2 before C10', () => assert.ok(
  JSON.stringify(C.newCustomerCheckinCustomers([rec({id:'A',customerId:'C10'}), rec({id:'B',customerId:'C2'})])) === JSON.stringify(['C2','C10'])));

// Onboarding 8-14
test('8 placeholder customer excluded, placeholder by null', () => assert.ok(
  O.onboardingSummaryText([{customerId:'unknown', ticks:[]}]).includes('No onboarding') &&
  O.normalizeOnboardingTick({stepId:'survey', completed:true, by:'unknown'})?.by === null));
test('9 fullwidth tick date + fullwidth underscore step', () => assert.ok(
  O.normalizeOnboardingTick({stepId:'first＿bill', completed:true, date:'２０２６-１２-０１'})?.date === '2026-12-01' &&
  O.normalizeOnboardingTick({stepId:'first＿bill', completed:true})?.stepId === 'first_bill'));
test('10 Urdu-digit duplicate customer deduped in summary', () => assert.ok(
  O.onboardingSummaryText([{customerId:'CUST-101',ticks:[]},{customerId:'CUST-١٠١',ticks:[]}]).includes('of 1 fully')));
test('11 voided/removed checklist excluded', () => assert.ok(
  O.onboardingSummaryText([{customerId:'CUST-9', status:'voided', ticks:[]}]).includes('No onboarding') &&
  O.pendingOnboardingList([{customerId:'CUST-9', status:'removed', ticks:[]}]).length === 0));
test('12 placeholder label falls back to default', () => assert.ok(
  O.onboardingStepLabel('survey', {stepSurvey:'unknown'}) === 'Survey / feasibility'));
test('13 CSV fullwidth formula neutralised', () => assert.ok(
  O.onboardingChecklistCsv([{customerId:'CUST-1', customerName:'＝2+2', ticks:[]}]).includes("'＝2+2")));
test('14 placeholder name/mohalla in entry fall back', () => assert.ok(
  (() => { const e = O.buildOnboardingEntry({id:'CUST-7', name:'test', area:'unknown'}, []);
    return e.customerName === 'CUST-7' && e.mohalla === ''; })()));

// Collector 15-20
const col = (o={}) => ({ id:'COL-1', collector:'Collector Pattern', steps:[{step:'Cash handover rules', done:true, date:'2026-12-01', checkedBy:'Owner Pattern'}], ...o });
test('15 placeholder collector/step refused, placeholder checkedBy blank', () => assert.ok(
  K.normalizeChecklist(col({collector:'unknown'})) === null &&
  K.normalizeChecklist(col({steps:[{step:'test'}]})) === null &&
  K.normalizeChecklist(col({steps:[{step:'Cash handover rules', done:true, date:'2026-12-01', checkedBy:'n/a'}]}))?.steps[0].checkedBy === ''));
test('16 fullwidth date + Urdu-digit duplicate collector deduped', () => assert.ok(
  K.normalizeChecklist(col({steps:[{step:'Cash handover rules', done:true, date:'２０２６-１２-０１'}]}))?.steps[0].date === '2026-12-01' &&
  K.normalizeChecklistList([col({collector:'Collector 101'}), col({id:'COL-2', collector:'Collector ١٠١'})]).length === 1));
test('17 voided/removed checklist excluded', () => assert.ok(
  K.normalizeChecklist(col({status:'voided'})) === null && K.normalizeChecklist(col({status:'removed'})) === null));
test('18 step duplicate hyphen/space variant deduped', () => assert.ok(
  K.normalizeChecklist(col({steps:[{step:'Cash handover rules'},{step:'cash-handover  rules'}]}))?.steps.length === 1));
test('19 CSV fullwidth formula neutralised', () => assert.ok(
  K.checklistCsv([col({collector:'＝2+2'})]).includes('"\'＝2+2"')));
test('20 tick lookup hyphen variant + natural sort', () => assert.ok(
  K.tickChecklistStep([col({steps:[{step:'Cash handover rules'}]})], 'COL-1', 'cash-handover rules', {date:'2026-12-02'})[0].steps[0].done === true &&
  JSON.stringify(K.checklistsForCollector([col({id:'A',collector:'Collector 10'}), col({id:'B',collector:'Collector 2'})], '').map(x=>x.collector)) === JSON.stringify(['Collector 2','Collector 10'])));
