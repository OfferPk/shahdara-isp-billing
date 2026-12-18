// Add Customer welcome-pack / welcome-visit / welcome-slip JS batch.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWelcomePack, welcomePackFromCustomer, buildWelcomePackDraft,
  welcomePackSummaryText, welcomePackHtml, logWelcomePackSent,
  findWelcomePackSends, welcomePackSentText, normalizeWelcomePackVariant,
} from '../welcome-pack.js';
import {
  foldWelcomeVisitOutcome, normalizeWelcomeVisitOutcomeList,
  addWelcomeVisitOpenQuestion, answerWelcomeVisitQuestion,
  outcomesForCustomer, welcomeVisitOutcomeCustomers, welcomeVisitOutcomeCsv,
} from '../welcome-visit-outcome.js';
import {
  buildWelcomeSlipModel, buildWelcomeSlipSections,
  buildWelcomeSlipWhatsAppText, buildWelcomeSlipPrintHtml,
} from '../welcome-agreement-slip.js';

const base = { customerId: 'c-fake-1', customerName: 'Fake One', package: '20 Mbps', monthlyAmount: 3000, dueDay: 5, paymentMethods: ['Cash'] };

test('fix1 amount: bool/array/hex/exponent refused, Urdu/comma plain read, absurd/sub-paisa refused', () => {
  for (const bad of [true, [3000], '0xBB8', '3e3', 10000001, '3000.005', 3000.005]) {
    assert.equal(buildWelcomePack({ ...base, monthlyAmount: bad }).monthlyAmount, null, String(bad));
  }
  assert.equal(buildWelcomePack({ ...base, monthlyAmount: '۳۰۰۰' }).monthlyAmount, 3000);
  assert.equal(buildWelcomePack({ ...base, monthlyAmount: '3,000' }).monthlyAmount, 3000);
  assert.equal(buildWelcomePack({ ...base, monthlyAmount: 0 }).monthlyAmount, 0);
});

test('fix2 dueDay: bool/float/hex/array refused, Urdu digits read', () => {
  for (const bad of [true, 5.9, '0x5', [5], 0, 32]) {
    assert.equal(buildWelcomePack({ ...base, dueDay: bad }).dueDay, null, String(bad));
  }
  assert.equal(buildWelcomePack({ ...base, dueDay: '۵' }).dueDay, 5);
});

test('fix3 text: numeric fields read, invisible/newline stripped, methods deduped case-insensitively', () => {
  const pack = buildWelcomePack({ customerId: 123, customerName: 'Fake\u200b One\nForged', package: 20, monthlyAmount: 3000, dueDay: 5, paymentMethods: ['Cash', 'cash', '\u200b'], supportContact: 3001234567 });
  assert.equal(pack.customerId, '123');
  assert.equal(pack.customerName, 'Fake One Forged');
  assert.equal(pack.package, '20');
  assert.deepEqual(pack.paymentMethods, ['Cash']);
  assert.equal(pack.supportContact, '3001234567');
  assert.equal(pack.status, 'ready');
});

test('fix4 latest bill wins regardless of order, deleted/cancelled skipped, invalid override falls back', () => {
  const customer = { id: 'c-fake-2', name: 'Fake Two', packageSpeed: '10 Mbps', monthlySellingAmount: 1500,
    bills: [{ dueDate: '2026-12-05' }, { dueDate: '2026-11-05' }, { dueDate: '2027-01-05', deleted: true }, { dueDate: '2027-02-05', status: 'cancelled' }] };
  assert.equal(welcomePackFromCustomer(customer).dueDate, '2026-12-05');
  assert.equal(welcomePackFromCustomer(customer, { dueDate: 'garbage' }).dueDate, '2026-12-05');
  assert.equal(welcomePackFromCustomer({ ...customer, bills: [{ dueDate: '۲۰۲۶-۱۲-۰۵' }] }).dueDate, '2026-12-05');
});

test('fix5 raw pack to draft/summary/html does not crash, variant case-insensitive', () => {
  assert.match(buildWelcomePackDraft({ customerName: 'Fake' }).text, /Not set/);
  assert.match(welcomePackSummaryText({ status: 'incomplete' }), /missing/);
  assert.match(welcomePackHtml({ customerName: 'Fake' }), /Missing on the profile/);
  assert.equal(normalizeWelcomePackVariant(' URDU '), 'urdu');
  assert.equal(buildWelcomePackDraft(buildWelcomePack(base), 'URDU').variant, 'urdu');
});

test('fix6 send log: real time only, numeric id, exact duplicate not logged twice', () => {
  assert.deepEqual(logWelcomePackSent([], { customerId: 'c1', sentAt: 'hello' }), []);
  assert.deepEqual(logWelcomePackSent([], { customerId: 'c1', sentAt: '2026-02-30T10:00:00Z' }), []);
  const log = logWelcomePackSent([], { customerId: 123, sentAt: '۲۰۲۶-۱۱-۰۴T10:00:00.000Z', channel: '\u200b' });
  assert.equal(log[0].customerId, '123');
  assert.equal(log[0].sentAt, '2026-11-04T10:00:00.000Z');
  assert.equal(log[0].channel, 'whatsapp');
  assert.equal(logWelcomePackSent(log, { customerId: '123', sentAt: '2026-11-04T10:00:00.000Z' }).length, 1);
  assert.equal(findWelcomePackSends(log, 123).length, 1);
});

test('fix7 sent text: earliest valid send shown, invalid entries ignored', () => {
  assert.match(welcomePackSentText([{ sentAt: '2026-12-01' }, { sentAt: '2026-11-01' }]), /1 Nov 2026/);
  assert.match(welcomePackSentText([{ sentAt: 'hello world!' }]), /not sent yet/);
});

test('fix8 outcome fold: extra whitespace and trailing stop tolerated', () => {
  assert.equal(foldWelcomeVisitOutcome('all  settled.'), 'settled');
  assert.equal(foldWelcomeVisitOutcome('questions\topen'), 'questions open');
});

test('fix9 visit entry: numeric id, Urdu date, invisible customer and deleted note refused', () => {
  const list = normalizeWelcomeVisitOutcomeList([
    { id: 1, customer: 'Fake One', date: '۲۰۲۶-۱۱-۱۰', outcome: 'settled' },
    { id: 'WV-2', customer: '\u200b', date: '2026-11-10' },
    { id: 'WV-3', customer: 'Fake Three', date: '2026-11-10', deleted: true },
    { id: 'WV-4', customer: 'Fake Four', date: '2026-11-10', status: 'archived' },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '1');
  assert.equal(list[0].date, '2026-11-10');
});

test('fix10 questions deduped across variants, answered copy wins, invisible dropped', () => {
  const [entry] = normalizeWelcomeVisitOutcomeList([{ id: 'WV-1', customer: 'Fake', date: '2026-11-10',
    openQuestions: ['How to pay?', { question: 'how  to pay?', answered: true }, '\u200b', 'Line1\nForged'] }]);
  assert.deepEqual(entry.openQuestions, [
    { question: 'How to pay?', answered: true },
    { question: 'Line1 Forged', answered: false },
  ]);
});

test('fix11 add duplicate question no-op, answered reopens, answer matches whitespace variant', () => {
  const list = [{ id: 'WV-1', customer: 'Fake', date: '2026-11-10', outcome: 'questions open', openQuestions: ['How to pay?'] }];
  assert.equal(addWelcomeVisitOpenQuestion(list, 'WV-1', 'how  to pay?')[0].openQuestions.length, 1);
  const answered = answerWelcomeVisitQuestion(list, 'WV-1', 'How   to pay?');
  assert.equal(answered[0].openQuestions[0].answered, true);
  const reopened = addWelcomeVisitOpenQuestion(answered, 'WV-1', 'How to pay?');
  assert.equal(reopened[0].openQuestions.length, 1);
  assert.equal(reopened[0].openQuestions[0].answered, false);
});

test('fix12 customer lookup and list match name variants once', () => {
  const list = [
    { id: 'WV-1', customer: 'Fake  One', date: '2026-11-10' },
    { id: 'WV-2', customer: 'fake one', date: '2026-11-11' },
  ];
  assert.equal(outcomesForCustomer(list, 'FAKE   ONE').length, 2);
  assert.deepEqual(welcomeVisitOutcomeCustomers(list), ['Fake One']);
});

test('fix13 csv formula cells neutralised, quoting kept', () => {
  const csv = welcomeVisitOutcomeCsv([{ id: 'WV-1', customer: '=2+2', date: '2026-11-10', note: '@SUM(A1)', openQuestions: ['+cmd'] }]);
  assert.ok(csv.includes('"\'=2+2"'));
  assert.ok(csv.includes('"\'+cmd"'));
  assert.ok(csv.includes('"\'@SUM(A1)"'));
});

const slipCustomer = { id: 'cust-fake-1', customerNumber: 110, name: 'Fake One', mohalla: 'Fake Mohalla', packageSpeed: '15Mbps',
  monthlyPriceSchedule: [{ effectiveMonth: '2026-01', amount: 3000 }], routerOwnership: 'isp-owned',
  mediaConverterOwnership: 'customer-owned', serialNumber: 'SN-FAKE-1', securityDeposit: 2000, bills: [] };
const REF = new Date('2026-10-29T10:00:00+05:00');

test('fix14/15/20 slip model: fields cleaned, non-positive number falls back, Urdu month prices', () => {
  const model = buildWelcomeSlipModel({ ...slipCustomer, name: 'Fake\u200b One\nForged', serialNumber: 'SN\nFORGED', customerNumber: -5 },
    { customers: [] }, { month: '۲۰۲۶-۱۰', referenceDate: REF });
  assert.equal(model.customerName, 'Fake One Forged');
  assert.equal(model.custody.serialNumber, 'SN FORGED');
  assert.equal(model.connectionId, null);
  assert.equal(model.connectionLabel, 'cust-fake-1');
  assert.equal(model.packageRate, 3000);
  assert.equal(buildWelcomeSlipModel({ ...slipCustomer, customerNumber: 0 }, { customers: [] }, { month: '2026-10', referenceDate: REF }).connectionLabel, 'cust-fake-1');
});

test('fix16/17 sections: shops deduped/cleaned, negative rate Not set, garbage due day falls back', () => {
  const section = buildWelcomeSlipSections({ customerName: 'Fake', packageRate: -3000, dueDay: 'garbage',
    shops: ['Fake Shop', 'fake shop', '\u200b', 123], custody: { securityDeposit: '2000', serialNumber: 'SN\u200b-1' } }, 'en');
  assert.deepEqual(section.shops, ['Fake Shop']);
  assert.match(section.fields.at(-1)[1], /Not set/);
  assert.match(section.dueRule, /5th/);
  assert.ok(!section.custodyLines.some((line) => line.includes('2,000')));
  assert.ok(section.custodyLines.some((line) => line.includes('SN-1')));
});

test('fix18/19 print QR and deep link schemes guarded', () => {
  const model = buildWelcomeSlipModel(slipCustomer, { customers: [] }, { month: '2026-10', referenceDate: REF, baseUrl: 'javascript:alert(1)' });
  assert.ok(model.deepLink.startsWith('https://'));
  const bad = buildWelcomeSlipPrintHtml(model, 'javascript:alert(1)');
  assert.ok(!bad.includes('javascript:'));
  const good = buildWelcomeSlipPrintHtml(model, 'data:image/png;base64,iVBORw0KGgo=');
  assert.ok(good.includes('data:image/png'));
  assert.ok(!buildWelcomeSlipWhatsAppText({ ...model, deepLink: 'javascript:alert(1)' }).includes('javascript:'));
});
