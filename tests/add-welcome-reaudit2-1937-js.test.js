// Add Customer welcome re-audit 2 (1937): compound placeholder,
// extended invisible, bracket paste, snake_case/single-object,
// slash/pipe lists, wa.me support, accent identity, CSV guard.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWelcomePack, logWelcomePackSent } from '../welcome-pack.js';
import {
  foldWelcomeVisitOutcome, normalizeWelcomeVisitOutcomeList,
  findWelcomeVisitOutcome, removeWelcomeVisitOutcome,
  outcomesForCustomer, welcomeVisitOutcomeCsv,
} from '../welcome-visit-outcome.js';
import {
  buildWelcomeSlipModel, buildWelcomeSlipSections, buildWelcomeSlipWhatsAppText,
} from '../welcome-agreement-slip.js';

const base = { customerId: 'c1', customerName: 'Pattern Fake', package: '20 Mbps', monthlyAmount: 1500, dueDay: 5, paymentMethods: ['Cash'], supportContact: '03001234567' };
const visit = (o = {}) => ({ id: 'v1', customer: 'Pattern Fake', date: '2026-11-10', outcome: 'settled', openQuestions: [], note: '', ...o });
const slipCustomer = (o = {}) => ({ id: 'cust-1', name: 'Pattern Fake', customerNumber: 42, packageSpeed: '20 Mbps', mohalla: 'Pattern Zone', zone: 'Pattern Zone', monthlyPriceSchedule: [{ effectiveMonth: '2026-01', amount: 3000 }], routerOwnership: 'isp-owned', mediaConverterOwnership: 'customer-owned', serialNumber: 'SN-1', securityDeposit: 500, bills: [], ...o });

test('1 pack compound placeholder blank', () => {
  const p = buildWelcomePack({ ...base, customerName: 'unknown / n/a', package: 'none - tbd', supportContact: 'n/a / unknown' });
  assert.equal(p.customerName, ''); assert.equal(p.package, ''); assert.equal(p.supportContact, '');
});
test('2 pack extended invisible strip', () => {
  const p = buildWelcomePack({ ...base, customerName: 'Pat\u034Ftern\uFE0F Fake\u061D', package: '20\u034F Mbps' });
  assert.equal(p.customerName, 'Pattern Fake'); assert.equal(p.package, '20 Mbps');
});
test('3 pack bracket paste unwrap', () => {
  const p = buildWelcomePack({ ...base, customerName: '[Pattern Fake]', package: '(20 Mbps)', supportContact: '[03001234567]' });
  assert.equal(p.customerName, 'Pattern Fake'); assert.equal(p.package, '20 Mbps'); assert.equal(p.supportContact, '03001234567');
});
test('4 pack snake_case aliases ready', () => {
  const p = buildWelcomePack({ customer_id: 'c9', customer_name: 'Pattern Fake', package_name: '20 Mbps', monthly_amount: '1500', due_day: '5', payment_methods: ['Cash'], support_contact: '03001234567' });
  assert.equal(p.status, 'ready'); assert.equal(p.customerId, 'c9'); assert.equal(p.monthlyAmount, 1500);
});
test('5 pack slash/pipe methods + wa.me support canonical', () => {
  const p = buildWelcomePack({ ...base, paymentMethods: 'Cash/Easypaisa | JazzCash', supportContact: 'https://wa.me/923001234567' });
  assert.deepEqual(p.paymentMethods, ['Cash', 'Easypaisa', 'JazzCash']); assert.equal(p.supportContact, '03001234567');
});
test('6 pack bracket amount rupees + bracket dueDay', () => {
  const p = buildWelcomePack({ ...base, monthlyAmount: '(1,500) rupees', dueDay: '[5]' });
  assert.equal(p.monthlyAmount, 1500); assert.equal(p.dueDay, 5);
});
test('7 pack send-log snake_case dedupe + channel punctuation', () => {
  const log = logWelcomePackSent([{ customer_id: 'c1', sent_at: '2026-11-10', channel: 'WhatsApp.' }], { customerId: 'C1', sentAt: '2026-11-10', channel: 'whatsapp' });
  assert.equal(log.length, 1);
});
test('8 visit compound placeholder refused/blank', () => {
  const l = normalizeWelcomeVisitOutcomeList([visit({ customer: 'unknown / n/a' }), visit({ id: 'v2', note: 'none - tbd', openQuestions: ['unknown / n/a', 'Pattern q?'] })]);
  assert.equal(l.length, 1); assert.equal(l[0].note, ''); assert.equal(l[0].openQuestions.length, 1);
});
test('9 visit single-object+snake+slash date+outcome synonym+single question', () => {
  const l = normalizeWelcomeVisitOutcomeList({ id: 'v1', customer: 'Pattern Fake', date: '2026/11/10', outcome: 'open questions', open_questions: { question: '[Pattern q?]', answered: 'yes.' } });
  assert.equal(l.length, 1); assert.equal(l[0].date, '2026-11-10'); assert.equal(l[0].outcome, 'questions open');
  assert.equal(l[0].openQuestions[0].question, 'Pattern q?'); assert.equal(l[0].openQuestions[0].answered, true);
});
test('10 visit items wrapper + bracket customer', () => {
  const l = normalizeWelcomeVisitOutcomeList({ items: [visit({ customer: '[Pattern Fake]' })] });
  assert.equal(l.length, 1); assert.equal(l[0].customer, 'Pattern Fake');
});
test('11 visit csv fullwidth/pipe formula guard', () => {
  const csv = welcomeVisitOutcomeCsv([visit({ customer: '＝2+2', note: '|cmd' })]);
  assert.ok(csv.includes('"\'=2+2"')); assert.ok(csv.includes('"\'|cmd"'));
});
test('12 visit accent-fold question dedupe + customer lookup', () => {
  const l = normalizeWelcomeVisitOutcomeList([visit({ customer: 'Café Pattern', openQuestions: ['Café q?', 'Cafe q?'] })]);
  assert.equal(l[0].openQuestions.length, 1); assert.equal(outcomesForCustomer(l, 'Cafe Pattern').length, 1);
  assert.equal(l[0].customer, 'Café Pattern');
});
test('13 visit id bracket lookup/remove', () => {
  assert.equal(findWelcomeVisitOutcome([visit()], '[v1]').id, 'v1');
  assert.equal(removeWelcomeVisitOutcome([visit()], '(v1)').length, 0);
});
test('14 visit outcome sab theek / pending questions synonyms', () => {
  assert.equal(foldWelcomeVisitOutcome('sab theek'), 'settled');
  assert.equal(foldWelcomeVisitOutcome('pending questions'), 'questions open');
});
test('15 slip compound placeholder blank', () => {
  const m = buildWelcomeSlipModel(slipCustomer({ name: 'unknown / n/a', mohalla: 'none - tbd', zone: '', packageSpeed: 'n/a / unknown' }), {}, { month: '2026-11' });
  assert.equal(m.customerName, 'Unnamed customer'); assert.equal(m.areaZone, ''); assert.equal(m.packageSpeed, '');
});
test('16 slip bracket unwrap + #number + slash month + area case dedupe', () => {
  const m = buildWelcomeSlipModel(slipCustomer({ name: '[Pattern Fake]', packageSpeed: '(20 Mbps)', serialNumber: '[SN-1]', customerNumber: '#42', mohalla: 'Pattern Zone', zone: 'pattern zone' }), {}, { month: '2026/11' });
  assert.equal(m.customerName, 'Pattern Fake'); assert.equal(m.packageSpeed, '20 Mbps');
  assert.equal(m.custody.serialNumber, 'SN-1'); assert.equal(m.connectionLabel, '#42');
  assert.equal(m.packageRate, 3000); assert.equal(m.areaZone, 'Pattern Zone');
});
test('17 slip shops slash/accent/bracket + ownership possessive + ur-PK lang', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern Fake', connectionLabel: '#42', packageRate: 1500, shops: 'Café Shop/Cafe Shop | [Pattern Counter]', custody: { routerOwnership: "ISP's", mediaConverterOwnership: "customer's own", serialNumber: 'SN-1', securityDeposit: 500 }, issuedDate: '2026-11-10' }, 'ur-PK');
  assert.equal(s.lang, 'ur'); assert.deepEqual(s.shops, ['Café Shop', 'Pattern Counter']);
  assert.doesNotMatch(s.custodyLines.join(' '), /Not recorded/);
});
test('18 slip extended invisible strip', () => {
  const m = buildWelcomeSlipModel(slipCustomer({ name: 'Pat\u034Ftern\uFE0F Fake' }), {}, { month: '2026-11' });
  assert.equal(m.customerName, 'Pattern Fake');
});
test('19 slip whatsapp bracket isp + bracket deep link recovered', () => {
  const wa = buildWelcomeSlipWhatsAppText({ ispName: '[Shahdara Fiber Net]', customerName: 'Pattern Fake', connectionLabel: '#42', packageRate: 1500, shops: [], custody: {}, deepLink: '[https://example.invalid/app?customer=cust-1&action=pay]' });
  assert.ok(wa.startsWith('🧾 Shahdara Fiber Net')); assert.ok(wa.includes('🔗 https://example.invalid'));
});
test('20 slip raw bracket label + string dueDay + slash issued date', () => {
  const s = buildWelcomeSlipSections({ customerName: 'Pattern Fake', connectionLabel: '[#42]', packageRate: 1500, dueDay: '7', shops: [], custody: {}, issuedDate: '2026/11/10' }, 'en');
  assert.equal(s.fields[1][1], '#42'); assert.match(s.dueRule, /7/); assert.ok(s.dateLine.includes('2026-11-10'));
});
