import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWelcomePack, welcomePackFromCustomer, logWelcomePackSent } from '../welcome-pack.js';
import { normalizeWelcomeVisitOutcomeList, foldWelcomeVisitOutcome, validWelcomeVisitOutcomeDate } from '../welcome-visit-outcome.js';
import { buildWelcomeSlipModel, buildWelcomeSlipSections } from '../welcome-agreement-slip.js';

const pack = (over = {}) => buildWelcomePack({ customerId: 'c1', customerName: 'Pattern A', package: 'Pattern 10Mbps', monthlyAmount: 1500, dueDay: 5, paymentMethods: ['Cash'], ...over });
const visit = (over = {}) => ({ id: 'v1', customer: 'Pattern A', date: '2026-11-10', outcome: 'settled', openQuestions: [], ...over });
const slipCustomer = (over = {}) => ({ id: 'c1', name: 'Pattern A', customerNumber: 42, packageSpeed: 'Pattern 10Mbps', mohalla: 'Pattern Mohalla', zone: 'Pattern Zone', monthlyPriceSchedule: [{ effectiveMonth: '2026-01', amount: 1500 }], ...over });

test('1 fullwidth welcome amount folds', () => assert.equal(pack({ monthlyAmount: '１５００' }).monthlyAmount, 1500));
test('2 currency welcome amount parses', () => assert.equal(pack({ monthlyAmount: 'Rs 1,500' }).monthlyAmount, 1500));
test('3 grouped-space welcome amount parses', () => assert.equal(pack({ monthlyAmount: '1 500' }).monthlyAmount, 1500));
test('4 placeholder package/name/support blank', () => {
  const p = pack({ package: 'unknown', customerName: 'N/A', supportContact: '-' });
  assert.equal(p.package, ''); assert.equal(p.customerName, ''); assert.equal(p.supportContact, '');
  assert.ok(p.missing.includes('package')); assert.equal(p.status, 'incomplete');
});
test('5 string-flag deleted/archived bills do not set due date', () => {
  const p = welcomePackFromCustomer({ id: 'c1', name: 'Pattern A', packageSpeed: 'Pattern 10Mbps', monthlySellingAmount: 1500, bills: [
    { dueDate: '2026-12-05', deleted: 'true' }, { dueDate: '2026-11-05', archived: 'yes' }, { dueDate: '2026-10-05' },
  ] }, { dueDay: 5 });
  assert.equal(p.dueDate, '2026-10-05');
});
test('6 impossible UTC offset send time is not logged', () => {
  assert.equal(logWelcomePackSent([], { customerId: 'c1', sentAt: '2026-11-10T10:00:00+99:99' }).length, 0);
});
test('7 placeholder payment methods dropped', () => assert.deepEqual(pack({ paymentMethods: ['unknown', 'Cash', 'N/A'] }).paymentMethods, ['Cash']));
test('8 answered string true counts as answered', () => {
  const [e] = normalizeWelcomeVisitOutcomeList([visit({ openQuestions: [{ question: 'Pattern question?', answered: 'true' }] })]);
  assert.equal(e.openQuestions[0].answered, true);
});
test('9 string-flag deleted visit note excluded', () => {
  assert.equal(normalizeWelcomeVisitOutcomeList([visit({ deleted: 'true' }), visit({ id: 'v2', archived: 'yes' })]).length, 0);
});
test('10 placeholder visit customer refused', () => {
  assert.equal(normalizeWelcomeVisitOutcomeList([visit({ customer: 'unknown' })]).length, 0);
});
test('11 year-0000 visit date invalid', () => assert.equal(validWelcomeVisitOutcomeDate('0000-02-29'), false));
test('12 fullwidth visit date folds', () => {
  const [e] = normalizeWelcomeVisitOutcomeList([visit({ date: '２０２６-１１-１０' })]);
  assert.equal(e?.date, '2026-11-10');
});
test('13 outcome punctuation/hyphen folds', () => {
  assert.equal(foldWelcomeVisitOutcome('Settled!'), 'settled');
  assert.equal(foldWelcomeVisitOutcome('questions-open'), 'questions open');
});
test('14 duplicate visit id case variant deduped', () => {
  assert.equal(normalizeWelcomeVisitOutcomeList([visit({ id: 'V1' }), visit({ id: 'v1' })]).length, 1);
});
test('15 placeholder slip fields blank', () => {
  const m = buildWelcomeSlipModel(slipCustomer({ name: 'unknown', mohalla: 'unknown', zone: 'N/A', packageSpeed: '-', routerSerial: 'unknown', serialNumber: 'unknown' }), {}, { month: '2026-11' });
  assert.equal(m.customerName, 'Unnamed customer'); assert.equal(m.areaZone, ''); assert.equal(m.packageSpeed, '');
  assert.equal(m.custody.serialNumber, '');
});
test('16 Urdu-digit/string connection number prints', () => {
  assert.equal(buildWelcomeSlipModel(slipCustomer({ customerNumber: '۴۲' }), {}, { month: '2026-11' }).connectionLabel, '#42');
  assert.equal(buildWelcomeSlipModel(slipCustomer({ customerNumber: '42' }), {}, { month: '2026-11' }).connectionLabel, '#42');
});
test('17 fullwidth slip month prices', () => {
  assert.equal(buildWelcomeSlipModel(slipCustomer(), {}, { month: '２０２６-１１' }).packageRate, 1500);
});
test('18 sub-paisa slip rate/deposit not printed', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500.005, dueDay: 5, shops: [], custody: { securityDeposit: 500.005 } }, 'en');
  assert.match(JSON.stringify(s.fields), /Not set/);
  assert.doesNotMatch(s.custodyLines.join(' '), /500/);
});
test('19 placeholder slip shops dropped', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500, shops: ['unknown', 'Pattern Shop', 'N/A'], custody: {} }, 'en');
  assert.deepEqual(s.shops, ['Pattern Shop']);
});
test('20 garbage slip issued date blanks', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500, shops: [], custody: {}, issuedDate: 'not-a-date' }, 'en');
  assert.doesNotMatch(s.dateLine, /not-a-date/);
});
