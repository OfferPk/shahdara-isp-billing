import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validCustodyDate, normalizeCustodyEntry, normalizeCustodyList, findCustodyExport,
  confirmCustodyExport, removeCustodyExport, custodyByKind, custodyHtml, custodyCsv, custodyText,
} from '../export-custody.js';
import {
  isReviewMonth, normalizeReviewTemplate, composeReview, reviewTemplateHtml, reviewTemplateCsv,
} from '../review-template.js';
import {
  buildMorningBriefing, buildMorningBriefingText, renderMorningBriefing, morningBriefingDateStr,
} from '../morning-briefing.js';

const E = (over = {}) => ({ id: 'EC-1', date: '2026-11-01', exportKind: 'Accountant pack', takenBy: 'Saad', purpose: 'Tax filing', confirmation: 'unconfirmed', note: '', ...over });
const T = (over = {}) => ({ id: 'RT-1', name: 'Monthly review', sections: [{ key: 'collections', heading: 'Collections', source: 'Khata report' }], ...over });
const TODAY = '2026-10-30';
const NOW = new Date('2026-10-30T03:00:00.000Z');
const cust = (over = {}) => ({ id: 'c1', customerNumber: 101, name: 'Test One', promiseDate: TODAY, promiseAmount: 1500, bills: [{ id: 'b1', month: '2026-10', dueAmount: 3000, payments: [] }], ...over });
const brief = (customers, extras = {}) => buildMorningBriefing({ customers }, TODAY, { complaints: [], settlements: [], installRequests: [], backupRecord: null, now: NOW, ...extras });

test('1 custody CSV formula cell is neutralized', () => {
  assert.ok(!/(^|,)=2\+2/.test(custodyCsv([E({ purpose: '=2+2' })])));
});
test('2 custody CSV carries no bare CR row break', () => {
  assert.ok(!custodyCsv([E({ note: 'a\rb' })]).includes('\r'));
});
test('3 custody HTML escapes single quotes', () => {
  assert.ok(!custodyHtml(E({ purpose: "x' onmouseover='y" })).includes("'"));
});
test('4 custody text cannot be spoofed by newline or bidi marks', () => {
  const entry = normalizeCustodyEntry(E({ takenBy: 'Sa\u200bad\u202e', purpose: 'Tax\nfake line' }));
  assert.equal(entry.takenBy, 'Saad');
  assert.ok(!custodyText(entry).includes('\n'));
  assert.equal(custodyByKind([E()], 'accountant   pack').length, 1);
});
test('5 custody case-variant duplicate id counts once, lookup folds case', () => {
  assert.equal(normalizeCustodyList([E(), E({ id: 'ec-1', purpose: 'Other' })]).length, 1);
  assert.equal(findCustodyExport([E()], 'ec-1').id, 'EC-1');
  assert.equal(confirmCustodyExport([E()], 'ec-1')[0].confirmation, 'confirmed');
  assert.equal(removeCustodyExport([E()], 'ec-1').length, 0);
});
test('6 custody placeholder fields are refused as not real', () => {
  assert.equal(normalizeCustodyEntry(E({ takenBy: '—' })), null);
  assert.equal(normalizeCustodyEntry(E({ purpose: 'N/A' })), null);
});
test('7 custody garbage-year dates are refused', () => {
  assert.equal(validCustodyDate('9999-12-31'), false);
  assert.equal(validCustodyDate('0001-01-01'), false);
  assert.equal(validCustodyDate('2026-11-01'), true);
});
test('8 review CSV formula cell is neutralized', () => {
  assert.ok(!reviewTemplateCsv([T({ sections: [{ heading: '=2+2', source: 'x' }] })]).includes('"=2+2"'));
});
test('9 review Urdu heading without a key keeps its section', () => {
  const entry = normalizeReviewTemplate(T({ sections: [{ heading: 'وصولی', source: 'Khata' }] }));
  assert.equal(entry.sections.length, 1);
  assert.ok(entry.sections[0].key.length > 0);
});
test('10 review duplicate heading under another key counts once', () => {
  const entry = normalizeReviewTemplate(T({ sections: [
    { key: 'a', heading: 'Collections', source: 'x' },
    { key: 'b', heading: ' collections ', source: 'y' },
  ] }));
  assert.equal(entry.sections.length, 1);
});
test('11 review placeholder source states no source, placeholder heading refused', () => {
  const review = composeReview(T({ sections: [{ heading: 'Notes', source: 'N/A' }] }), '2026-11');
  assert.match(review.sections[0].sourceNote, /No source/);
  assert.equal(normalizeReviewTemplate(T({ sections: [{ key: 'x', heading: '—', source: 'x' }] })), null);
  assert.ok(!reviewTemplateHtml(T({ name: "x'y" })).includes("'"));
});
test('12 review garbage month years are refused, key variants dedupe', () => {
  assert.equal(isReviewMonth('9999-12'), false);
  assert.equal(isReviewMonth('2026-11'), true);
  const entry = normalizeReviewTemplate(T({ sections: [
    { key: 'my key', heading: 'A', source: 'x' },
    { key: 'my-key', heading: 'B', source: 'y' },
  ] }));
  assert.equal(entry.sections.length, 1);
});
test('13 briefing duplicate customer waada counts once', () => {
  const b = brief([cust(), cust()]);
  assert.equal(b.waadas.count, 1);
  assert.equal(b.waadas.totalPromised, 1500);
});
test('14 briefing archived spellings are read honestly', () => {
  assert.equal(brief([cust({ archived: 'false' })]).waadas.count, 1);
  assert.equal(brief([cust({ archived: 'true' })]).waadas.count, 0);
  assert.equal(brief([cust({ archived: 0 })]).waadas.count, 1);
});
test('15 briefing promise amount is type-strict, comma and Urdu digits parse', () => {
  assert.equal(brief([cust({ promiseAmount: true })]).waadas.entries[0].promiseAmount, null);
  assert.equal(brief([cust({ promiseAmount: '1,500' })]).waadas.entries[0].promiseAmount, 1500);
  assert.equal(brief([cust({ promiseAmount: '۱۵۰۰' })]).waadas.entries[0].promiseAmount, 1500);
});
test('16 briefing Urdu-digit promise and briefing dates count', () => {
  assert.equal(brief([cust({ promiseDate: '۲۰۲۶-۱۰-۳۰' })]).waadas.count, 1);
  assert.equal(morningBriefingDateStr('۲۰۲۶-۱۰-۳۰'), TODAY);
});
test('17 briefing damaged shape never crashes text or render', () => {
  assert.equal(typeof buildMorningBriefingText({}), 'string');
  const els = new Map();
  const doc = { getElementById: (id) => { if (!els.has(id)) els.set(id, { textContent: '', classList: { add() {}, remove() {} } }); return els.get(id); } };
  assert.equal(renderMorningBriefing(doc, { backup: { stateKey: 'x y z' } }), true);
});
test('18 briefing garbage backup stamp reads never, negative count ignored', () => {
  const bad = brief([cust()], { backupRecord: { lastExportAt: 'not-a-date', paymentCountAtExport: null } });
  assert.equal(bad.backup.stateKey, 'never');
  assert.equal(bad.backup.lastExportAt, null);
  const neg = brief([cust()], { backupRecord: { lastExportAt: '2026-10-30T01:00:00.000Z', paymentCountAtExport: -50 } });
  assert.ok(neg.backup.paymentsSinceExport === null || neg.backup.paymentsSinceExport < 10);
});
test('19 briefing duplicate and garbage install requests count once or never', () => {
  const b = brief([], { installRequests: [{ id: 'I1', installDate: '' }, { id: 'I1', installDate: '' }, null, 'junk', { id: 'I2', installDate: '2026-10-01' }] });
  assert.equal(b.work.pendingInstalls, 1);
});
test('20 briefing outstanding guards: comma due amount, duplicate bill month, shop variants', () => {
  assert.equal(brief([cust({ bills: [{ id: 'b1', month: '2026-10', dueAmount: '3,000', payments: [] }] })]).waadas.count, 1);
  const settled = { id: 'b1', month: '2026-10', dueAmount: 1000, payments: [{ id: 'p1', date: '2026-10-05', amount: 1000, method: 'Cash' }] };
  assert.equal(brief([cust({ bills: [settled, { ...settled }] })]).waadas.count, 0);
  const shops = brief([{ id: 'c9', customerNumber: 109, name: 'S', bills: [{ id: 'b9', month: '2026-10', dueAmount: 9000, payments: [
    { id: 'p1', date: '2026-10-01', amount: 1000, method: 'Cash at Alpha shop' },
    { id: 'p2', date: '2026-10-02', amount: 2000, method: 'Cash at alpha  shop' },
  ] }] }]);
  assert.equal(shops.shops.lines.length, 1);
  assert.equal(shops.shops.totalUnsettled, 3000);
});
