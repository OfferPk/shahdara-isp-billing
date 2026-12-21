import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAND_DEFAULTS, sanitizeBrand, resolveDocumentTitle, brandHeaderContentHtml, documentFooterHtml } from '../document-branding.js';
import { validEducationSessionDate, normalizeEducationSessionList, findEducationSession, addEducationSessionNote, educationSessionCsv } from '../education-session.js';
import { normalizeInfoSheet, normalizeInfoSheetList, findInfoSheet, infoSheetCsv } from '../info-sheet.js';
const sess = (o = {}) => ({ id: 'ES-1', date: '2026-12-10', mohalla: 'Mohalla A', customer: '', topic: 'How to pay', operator: 'Pattern Fake', note: 'Shown.', ...o });
const sheet = (o = {}) => ({ id: 'IS-1', customer: 'Pattern Fake', packageName: '20 Mbps', monthlyRate: 1500, mohalla: 'Mohalla A', contactRoute: 'Shop counter', printedDate: '2026-12-19', ...o });
const getter = (obj, key) => { Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } }); return obj; };
// 1
test('branding punctuated/fullwidth placeholder brand, thank-you and meta prefix fall back or drop', () => {
  assert.equal(sanitizeBrand({ businessName: '(none)' }).businessName, BRAND_DEFAULTS.businessName);
  assert.equal(sanitizeBrand({ businessName: 'ｎｏｎｅ' }).businessName, BRAND_DEFAULTS.businessName);
  assert.equal(sanitizeBrand({ businessPhone: 'N/A.' }).businessPhone, BRAND_DEFAULTS.businessPhone);
  assert.equal(documentFooterHtml(null, { thankYou: '(tbd)' }), '');
  assert.ok(!brandHeaderContentHtml({}, { metaPrefix: '(none)' }).includes('(none)'));
});
// 2
test('branding control/SHY/tatweel stripped from brand text', () => {
  assert.equal(sanitizeBrand({ businessName: 'Shah\u0001dara' }).businessName, 'Shahdara');
  assert.equal(sanitizeBrand({ businessName: 'Shah\u00addara\u0640 ISP' }).businessName, 'Shahdara ISP');
});
// 3
test('branding throwing-getter brand/title/footer never crash', () => {
  assert.deepEqual(sanitizeBrand(getter({}, 'businessName')), { ...BRAND_DEFAULTS });
  assert.deepEqual(resolveDocumentTitle(getter({ document: 'payment-receipt' }, 'titleEn')), { en: '', ur: '' });
  assert.equal(documentFooterHtml(null, getter({}, 'thankYou')), '');
});
// 4
test('branding document key spacing/underscore/punct/fullwidth folds to canonical title', () => {
  assert.equal(resolveDocumentTitle({ document: 'Payment Receipt' }).en, 'Payment Receipt');
  assert.equal(resolveDocumentTitle({ document: 'payment_receipt.' }).en, 'Payment Receipt');
  assert.equal(resolveDocumentTitle({ document: 'ｐａｙｍｅｎｔ－ｒｅｃｅｉｐｔ' }).en, 'Payment Receipt');
  assert.deepEqual(resolveDocumentTitle({ document: 'no such doc' }), { en: '', ur: '' });
});
// 5
test('branding variant punct/fullwidth folds to a4 badge', () => {
  assert.ok(brandHeaderContentHtml({}, { variant: 'A4.', documentNumber: 'R-1' }).includes('receipt-num-badge'));
  assert.ok(brandHeaderContentHtml({}, { variant: 'ａ４', documentNumber: 'R-1' }).includes('receipt-num-badge'));
  assert.ok(brandHeaderContentHtml({}, { variant: 'thermal', documentNumber: 'R-1' }).includes('receipt-num"'));
});
// 6
test('branding punctuated placeholder number/suffix dropped, suffix control stripped', () => {
  assert.ok(!brandHeaderContentHtml({}, { documentNumber: '(none)' }).includes('(none)'));
  assert.ok(!brandHeaderContentHtml({}, { documentNumber: 'R-1', documentNumberSuffix: ' (none)' }).includes('(none)'));
  assert.ok(brandHeaderContentHtml({}, { documentNumber: 'R-1', documentNumberSuffix: ' Ref\u0001: X' }).includes('Ref: X'));
});
// 7
test('education punctuated/fullwidth placeholder topic/who refused', () => {
  assert.equal(normalizeEducationSessionList([sess({ topic: 'N/A.' })]).length, 0);
  assert.equal(normalizeEducationSessionList([sess({ mohalla: '(none)' })]).length, 0);
  assert.equal(normalizeEducationSessionList([sess({ topic: 'ｔｂｄ' })]).length, 0);
});
// 8
test('education slash/dot date normalised incl follow-up, absurd year refused', () => {
  assert.equal(normalizeEducationSessionList([sess({ date: '2026/12/10' })])[0].date, '2026-12-10');
  assert.equal(validEducationSessionDate('2026.12.10'), true);
  assert.equal(normalizeEducationSessionList([sess({ date: '9999-12-10' })]).length, 0);
  assert.equal(addEducationSessionNote([sess()], 'ES-1', '2026/12/12', 'Again')[0].followups[0].date, '2026-12-12');
});
// 9
test('education control stripped from topic', () => {
  assert.equal(normalizeEducationSessionList([sess({ topic: 'How\u0007 to pay' })])[0].topic, 'How to pay');
  assert.equal(normalizeEducationSessionList([sess({ operator: 'Pat\u061ctern Fake' })])[0].operator, 'Pattern Fake');
});
// 10
test('education throwing-getter refused, never crash', () => {
  assert.equal(normalizeEducationSessionList([getter(sess(), 'topic'), sess({ id: 'ES-2', topic: 'Other' })]).length, 1);
});
// 11
test('education deleted/archived dropped, false-string stays', () => {
  assert.equal(normalizeEducationSessionList([sess({ deleted: true })]).length, 0);
  assert.equal(normalizeEducationSessionList([sess({ status: '(archived)' })]).length, 0);
  assert.equal(normalizeEducationSessionList([sess({ deleted: 'false' })]).length, 1);
});
// 12
test('education canonical duplicate id first spelling kept, find matches canonically', () => {
  const list = normalizeEducationSessionList([sess(), sess({ id: 'es-01', topic: 'Forged' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'ES-1');
  assert.equal(findEducationSession([sess()], 'es-01').id, 'ES-1');
});
// 13
test('education CSV pipe/percent formula guard', () => {
  const csv = educationSessionCsv([sess({ topic: '|cmd', note: '%cmd' })]);
  assert.ok(csv.includes('"\'|cmd"') && csv.includes('"\'%cmd"'), csv);
});
// 14
test('info punctuated/fullwidth placeholder refused or emptied', () => {
  assert.equal(normalizeInfoSheet(sheet({ customer: '(none)' })), null);
  assert.equal(normalizeInfoSheet(sheet({ packageName: 'ｎｏｎｅ' })), null);
  assert.equal(normalizeInfoSheet(sheet({ mohalla: '(tbd)' })).mohalla, '');
});
// 15
test('info slash/dot printed date normalised, absurd year refused', () => {
  assert.equal(normalizeInfoSheet(sheet({ printedDate: '2026/12/19' })).printedDate, '2026-12-19');
  assert.equal(normalizeInfoSheet(sheet({ printedDate: '2026.12.19' })).printedDate, '2026-12-19');
  assert.equal(normalizeInfoSheet(sheet({ printedDate: '9999-12-19' })), null);
});
// 16
test('info control stripped from customer', () => {
  assert.equal(normalizeInfoSheet(sheet({ customer: 'Pattern\u0001 Fake' })).customer, 'Pattern Fake');
  assert.equal(normalizeInfoSheet(sheet({ contactRoute: 'Shop\u00ad counter' })).contactRoute, 'Shop counter');
});
// 17
test('info throwing-getter refused, never crash', () => {
  assert.equal(normalizeInfoSheetList([getter(sheet(), 'customer'), sheet({ id: 'IS-2', customer: 'Other Fake' })]).length, 1);
});
// 18
test('info deleted/archived dropped, false-string stays', () => {
  assert.equal(normalizeInfoSheetList([sheet({ deleted: true })]).length, 0);
  assert.equal(normalizeInfoSheetList([sheet({ status: 'archived.' })]).length, 0);
  assert.equal(normalizeInfoSheetList([sheet({ deleted: 'false' })]).length, 1);
});
// 19
test('info canonical duplicate id first spelling kept, find matches canonically', () => {
  const list = normalizeInfoSheetList([sheet(), sheet({ id: 'is-01', customer: 'Forged Fake' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'IS-1');
  assert.equal(findInfoSheet([sheet()], 'is-01').id, 'IS-1');
});
// 20
test('info CSV pipe/percent formula guard', () => {
  const csv = infoSheetCsv([sheet({ customer: '|cmd', mohalla: '%cmd' })]);
  assert.ok(csv.includes(",'|cmd,") && csv.includes(",'%cmd,"), csv);
});
