// Add Customer handover JS batch: info-sheet (plan165) +
// education-session (plan269) + document-branding (plan Q).
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeInfoSheet, infoSheetCsv } from '../info-sheet.js';
import {
  validEducationSessionDate, normalizeEducationSessionList,
  recordEducationSession, addEducationSessionNote, educationSessionCsv,
} from '../education-session.js';
import {
  BRAND_DEFAULTS, sanitizeBrand, brandMetaLine, resolveDocumentTitle,
  brandTitleLine, brandHeaderHtml, documentFooterHtml,
} from '../document-branding.js';

const sheet = (o = {}) => ({ id: 'IS-1', customer: 'Ahmed Test', packageName: '20 Mbps', monthlyRate: 1500, mohalla: 'Mohalla A', contactRoute: 'Shop counter', printedDate: '2026-12-19', ...o });
const sess = (o = {}) => ({ id: 'ES-1', date: '2026-12-10', mohalla: 'Mohalla A', customer: '', topic: 'How to pay', operator: 'Saad Test', note: 'Shown.', ...o });

test('info: placeholder customer/package refused, optional placeholder blank', () => {
  assert.equal(normalizeInfoSheet(sheet({ customer: 'not set' })), null);
  assert.equal(normalizeInfoSheet(sheet({ packageName: 'N/A' })), null);
  const s = normalizeInfoSheet(sheet({ mohalla: 'not recorded', contactRoute: '-' }));
  assert.equal(s.mohalla, ''); assert.equal(s.contactRoute, '');
});
test('info: Urdu/fullwidth/comma rate folds to plain number', () => {
  assert.equal(normalizeInfoSheet(sheet({ monthlyRate: '۱۵۰۰' })).monthlyRate, 1500);
  assert.equal(normalizeInfoSheet(sheet({ monthlyRate: '１,５００' })).monthlyRate, 1500);
});
test('info: hex/exp/unsafe/sub-paisa rate refused', () => {
  assert.equal(normalizeInfoSheet(sheet({ monthlyRate: '0x10' })), null);
  assert.equal(normalizeInfoSheet(sheet({ monthlyRate: '1e3' })), null);
  assert.equal(normalizeInfoSheet(sheet({ monthlyRate: 1e21 })), null);
  assert.equal(normalizeInfoSheet(sheet({ monthlyRate: 1500.555 })), null);
});
test('info: year 0000 refused, Urdu-digit date folds', () => {
  assert.equal(normalizeInfoSheet(sheet({ printedDate: '0000-01-01' })), null);
  assert.equal(normalizeInfoSheet(sheet({ printedDate: '۲۰۲۶-۱۲-۱۹' })).printedDate, '2026-12-19');
});
test('info: invisible/bidi customer refused', () => {
  assert.equal(normalizeInfoSheet(sheet({ customer: '​‮' })), null);
});
test('info: CSV formula cell guarded', () => {
  assert.ok(infoSheetCsv([sheet({ customer: '=2+2' })]).includes("'=2+2"));
});

test('education: placeholder topic/who refused, operator/note blank', () => {
  assert.deepEqual(normalizeEducationSessionList([sess({ topic: 'not set' })]), []);
  assert.deepEqual(normalizeEducationSessionList([sess({ mohalla: 'N/A', customer: '-' })]), []);
  const s = normalizeEducationSessionList([sess({ operator: 'not set', note: 'N/A' })])[0];
  assert.equal(s.operator, ''); assert.equal(s.note, '');
});
test('education: year 0000 refused, Urdu-digit date folds', () => {
  assert.equal(validEducationSessionDate('0000-02-29'), false);
  assert.equal(normalizeEducationSessionList([sess({ date: '۲۰۲۶-۱۲-۱۰' })])[0].date, '2026-12-10');
});
test('education: duplicate session content deduped', () => {
  assert.equal(normalizeEducationSessionList([sess(), sess({ id: 'ES-2' })]).length, 1);
});
test('education: duplicate follow-up deduped in normalize and addNote', () => {
  const s = sess({ followups: [{ date: '2026-12-11', note: 'Ok' }, { date: '2026-12-11', note: 'Ok' }] });
  assert.equal(normalizeEducationSessionList([s])[0].followups.length, 1);
  let list = recordEducationSession([], sess());
  list = addEducationSessionNote(list, 'ES-1', '2026-12-11', 'Ok');
  list = addEducationSessionNote(list, 'ES-1', '2026-12-11', 'Ok');
  assert.equal(list[0].followups.length, 1);
});
test('education: follow-up before session or placeholder note dropped', () => {
  assert.equal(normalizeEducationSessionList([sess({ followups: [{ date: '2026-12-01', note: 'Early' }] })])[0].followups.length, 0);
  assert.equal(normalizeEducationSessionList([sess({ followups: [{ date: '2026-12-11', note: 'not set' }] })])[0].followups.length, 0);
});
test('education: CSV formula guarded, bidi topic refused', () => {
  assert.ok(educationSessionCsv([sess({ topic: '=2+2' })]).includes("'=2+2"));
  assert.deepEqual(normalizeEducationSessionList([sess({ topic: '‮​' })]), []);
});

test('branding: placeholder/invisible brand falls back to defaults', () => {
  assert.deepEqual(sanitizeBrand({ businessName: 'not set', businessPhone: 'N/A', areaName: '-' }), BRAND_DEFAULTS);
  assert.equal(sanitizeBrand({ businessName: '​‮' }).businessName, BRAND_DEFAULTS.businessName);
});
test('branding: Urdu-digit phone folds, newline forge collapsed', () => {
  assert.equal(sanitizeBrand({ businessPhone: '۰۳۰۰-۱۲۳۴۵۶۷' }).businessPhone, '0300-1234567');
  assert.ok(!brandMetaLine({ areaName: 'Area\nTel: 999', businessPhone: '0300-1' }).includes('\n'));
});
test('branding: prototype document key yields empty title, not undefined', () => {
  assert.deepEqual(resolveDocumentTitle({ document: 'constructor' }), { en: '', ur: '' });
  assert.deepEqual(resolveDocumentTitle({ document: '__proto__' }), { en: '', ur: '' });
});
test('branding: null options/title/header/footer never crash', () => {
  assert.deepEqual(resolveDocumentTitle(null), { en: '', ur: '' });
  assert.equal(brandTitleLine(null), '');
  assert.ok(brandHeaderHtml({}, null).includes('Shahdara ISP'));
  assert.equal(documentFooterHtml(null, null), '');
});
test('branding: placeholder title/thank-you/number/metaPrefix dropped', () => {
  assert.equal(resolveDocumentTitle({ document: 'payment-receipt', titleEn: 'not set' }).en, 'Payment Receipt');
  assert.equal(documentFooterHtml(null, { thankYou: 'not set' }), '');
  assert.ok(!brandHeaderHtml({}, { document: 'payment-receipt', documentNumber: 'not set', documentNumberLabel: 'Receipt #:' }).includes('receipt-num'));
  assert.ok(!brandHeaderHtml({}, { document: 'payment-receipt', metaPrefix: 'not set' }).includes('not set'));
});
test('branding: bidi stripped from title line', () => {
  assert.ok(!brandTitleLine({ en: 'Receipt‮', ur: '' }).includes('‮'));
});
