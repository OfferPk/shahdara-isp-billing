import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWelcomePack, welcomePackFromCustomer, logWelcomePackSent, findWelcomePackSends, normalizeWelcomePackVariant } from '../welcome-pack.js';
import { normalizeWelcomeVisitOutcomeList, foldWelcomeVisitOutcome, findWelcomeVisitOutcome, removeWelcomeVisitOutcome, recordWelcomeVisitOutcome, addWelcomeVisitOpenQuestion } from '../welcome-visit-outcome.js';
import { buildWelcomeSlipModel, buildWelcomeSlipSections, buildWelcomeSlipWhatsAppText } from '../welcome-agreement-slip.js';

const pack = (over = {}) => buildWelcomePack({ customerId: 'c1', customerName: 'Pattern A', package: 'Pattern 10Mbps', monthlyAmount: 1500, dueDay: 5, paymentMethods: ['Cash'], ...over });
const visit = (over = {}) => ({ id: 'v1', customer: 'Pattern A', date: '2026-11-10', outcome: 'settled', openQuestions: [], ...over });
const slipCustomer = (over = {}) => ({ id: 'c1', name: 'Pattern A', customerNumber: 42, packageSpeed: 'Pattern 10Mbps', mohalla: 'Pattern Mohalla', zone: 'Pattern Zone', monthlyPriceSchedule: [{ effectiveMonth: '2026-01', amount: 1500 }], ...over });
const throwing = (obj, key) => { Object.defineProperty(obj, key, { get() { throw new Error('boom'); } }); return obj; };

test('1 pack placeholder variants blank', () => {
  const p = pack({ package: 'UNKNOWN!', customerName: 'ｕｎｋｎｏｗｎ', supportContact: '—' });
  assert.equal(p.package, ''); assert.equal(p.customerName, ''); assert.equal(p.supportContact, '');
  assert.equal(pack({ package: 'unkـnown' }).package, '');
  assert.equal(pack({ package: 'unk­nown' }).package, '');
});
test('2 pack payment methods string recovered, placeholders dropped', () => {
  assert.deepEqual(pack({ paymentMethods: 'Cash, Easypaisa; unknown!' }).paymentMethods, ['Cash', 'Easypaisa']);
});
test('3 pack amount Pakistani suffix forms parse', () => {
  assert.equal(pack({ monthlyAmount: '1500/-' }).monthlyAmount, 1500);
  assert.equal(pack({ monthlyAmount: '1500 Rs' }).monthlyAmount, 1500);
  assert.equal(pack({ monthlyAmount: 'Rs. 1,500/-' }).monthlyAmount, 1500);
});
test('4 pack ordinal due day reads', () => {
  assert.equal(pack({ dueDay: '5th' }).dueDay, 5);
  assert.equal(pack({ dueDay: undefined, dueDate: undefined }).status, 'incomplete');
});
test('5 pack variant ur / Urdu word picks Urdu draft', () => {
  assert.equal(normalizeWelcomePackVariant('ur'), 'urdu');
  assert.equal(normalizeWelcomePackVariant('اردو'), 'urdu');
  assert.equal(normalizeWelcomePackVariant('french'), 'roman');
});
test('6 pack throwing getter reads as absent', () => {
  assert.equal(buildWelcomePack(throwing({ customerId: 'c1' }, 'package')).status, 'incomplete');
  const customer = throwing({ id: 'c1', name: 'Pattern A', packageSpeed: 'Pattern 10Mbps', monthlySellingAmount: 1500 }, 'bills');
  assert.equal(welcomePackFromCustomer(customer, { dueDay: 5 }).status, 'ready');
});
test('7 pack gone-bill variants never set due date', () => {
  const p = welcomePackFromCustomer({ id: 'c1', name: 'Pattern A', packageSpeed: 'Pattern 10Mbps', monthlySellingAmount: 1500, bills: [
    { dueDate: '2026-12-05', status: 'Deleted!' }, { dueDate: '2026-11-05', status: 'voided' },
    { dueDate: '2026-11-05', isDeleted: true }, { dueDate: '2026-10-05' },
  ] }, { dueDay: 5 });
  assert.equal(p.dueDate, '2026-10-05');
});
test('8 pack send-log identity folds case/fullwidth/leading-zero, channel canonical', () => {
  let log = logWelcomePackSent([], { customerId: '001', sentAt: '2026-11-10', channel: 'WhatsApp' });
  log = logWelcomePackSent(log, { customerId: '1', sentAt: '2026-11-10', channel: 'whatsapp' });
  assert.equal(log.length, 1);
  assert.equal(log[0].customerId, '001');
  assert.equal(findWelcomePackSends([{ customerId: 'C1', sentAt: '2026-11-10' }], 'ｃ１').length, 1);
  assert.equal(logWelcomePackSent([], { customerId: 'c1', sentAt: '2026-11-10', channel: 'unknown' })[0].channel, 'whatsapp');
});
test('9 visit placeholder customer variants refused', () => {
  assert.equal(normalizeWelcomeVisitOutcomeList([visit({ customer: 'UNKNOWN!' }), visit({ id: 'v2', customer: 'ｕｎｋｎｏｗｎ' })]).length, 0);
});
test('10 visit placeholder note/question dropped', () => {
  const [e] = normalizeWelcomeVisitOutcomeList([visit({ note: 'unknown', openQuestions: ['unknown', '?', 'Pattern q?'] })]);
  assert.equal(e.note, '');
  assert.deepEqual(e.openQuestions.map((q) => q.question), ['Pattern q?']);
});
test('11 visit id identity folds case/leading-zero, stored id unchanged', () => {
  assert.equal(findWelcomeVisitOutcome([visit({ id: 'V1' })], 'v1').id, 'V1');
  assert.equal(removeWelcomeVisitOutcome([visit({ id: 'V1' })], 'v1').length, 0);
  assert.equal(recordWelcomeVisitOutcome([visit({ id: 'V1' })], visit({ id: 'v1' })).length, 1);
  assert.equal(findWelcomeVisitOutcome([visit({ id: '001' })], '1').id, '001');
  assert.equal(addWelcomeVisitOpenQuestion([visit({ id: 'V1' })], 'v1', 'Pattern q?')[0].openQuestions.length, 1);
});
test('12 visit outcome punctuation and Urdu/Roman words fold', () => {
  assert.equal(foldWelcomeVisitOutcome('settled,'), 'settled');
  assert.equal(foldWelcomeVisitOutcome('(settled)'), 'settled');
  assert.equal(foldWelcomeVisitOutcome('mukammal'), 'settled');
  assert.equal(foldWelcomeVisitOutcome('سوال باقی'), 'questions open');
});
test('13 visit answered done/haan flags count', () => {
  const [e] = normalizeWelcomeVisitOutcomeList([visit({ openQuestions: [{ question: 'Q?', answered: 'done' }, { question: 'R?', answered: 'haan' }] })]);
  assert.deepEqual(e.openQuestions.map((q) => q.answered), [true, true]);
});
test('14 visit semicolon question string splits', () => {
  const [e] = normalizeWelcomeVisitOutcomeList([visit({ openQuestions: 'Q1?; Q2?' })]);
  assert.deepEqual(e.openQuestions.map((q) => q.question), ['Q1?', 'Q2?']);
});
test('15 visit throwing getter and gone variants excluded safely', () => {
  assert.equal(normalizeWelcomeVisitOutcomeList([throwing(visit(), 'customer')]).length, 0);
  assert.equal(normalizeWelcomeVisitOutcomeList([visit({ status: 'voided' }), visit({ id: 'v2', status: 'trashed' }), visit({ id: 'v3', isDeleted: true })]).length, 0);
});
test('16 slip placeholder variants never print', () => {
  const m = buildWelcomeSlipModel(slipCustomer({ name: 'UNKNOWN!', mohalla: 'ｕｎｋｎｏｗｎ', zone: '—', packageSpeed: 'unknown.' }), {}, { month: '2026-11' });
  assert.equal(m.customerName, 'Unnamed customer'); assert.equal(m.areaZone, ''); assert.equal(m.packageSpeed, '');
  const s = buildWelcomeSlipSections({ customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500, shops: ['UNKNOWN!', 'Pattern Shop'], custody: { serialNumber: 'UNKNOWN!' } }, 'en');
  assert.deepEqual(s.shops, ['Pattern Shop']);
  assert.doesNotMatch(s.custodyLines.join(' '), /UNKNOWN/);
  assert.doesNotMatch(buildWelcomeSlipWhatsAppText({ ispName: 'unknown', customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500, shops: [], custody: {} }).split('\n')[0], /unknown/);
});
test('17 slip impossible issued date blanks', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500, shops: [], custody: {}, issuedDate: '2026-02-30' }, 'en');
  assert.doesNotMatch(s.dateLine, /2026-02-30/);
});
test('18 slip shops string recovered', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern A', connectionLabel: '#42', packageRate: 1500, shops: 'Pattern Shop, Pattern Counter', custody: {} }, 'en');
  assert.deepEqual(s.shops, ['Pattern Shop', 'Pattern Counter']);
});
test('19 slip mohalla equals zone prints once', () => {
  assert.equal(buildWelcomeSlipModel(slipCustomer({ mohalla: 'Pattern Zone' }), {}, { month: '2026-11' }).areaZone, 'Pattern Zone');
});
test('20 slip throwing getter safe, ownership/lang spellings read', () => {
  assert.equal(buildWelcomeSlipModel(throwing(slipCustomer(), 'name'), {}, { month: '2026-11' }).customerName, 'Unnamed customer');
  const s = buildWelcomeSlipSections(throwing({ connectionLabel: '#42', packageRate: 1500, shops: [], custody: { routerOwnership: 'ISP owned' } }, 'customerName'), 'UR');
  assert.equal(s.lang, 'ur');
  assert.doesNotMatch(s.custodyLines[0], /درج نہیں|Not recorded/);
});
