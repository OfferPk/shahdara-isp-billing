import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../data-anonymisation-note.js';
import * as W from '../warranty-claim-link.js';
import * as T from '../workaround.js';

const note = { id: 'DAN-1', copyRef: 'COPY-1', fields: ['name', 'phone'], method: 'masked', dateMade: '2026-11-05', holder: 'Holder A' };
const link = { id: 'WC-1', jobRef: 'JOB-1', partRef: 'PART-1', claimRef: 'CLM-1', claimDate: '2026-10-14', claimStatus: 'filed' };
const wa = { id: 'W-1', link: 'T-1', fittedDate: '2026-10-01', description: 'jumper bypass', plannedRemovalDate: '2026-10-15', removalDate: '' };

test('1 placeholder holder/id/method never approves a copy', () => {
  assert.equal(A.normalizeAnonymisationNote({ ...note, holder: 'unknown' }), null);
  assert.equal(A.normalizeAnonymisationNote({ ...note, id: 'n/a' }), null);
  assert.equal(A.normalizeAnonymisationNote({ ...note, method: 'not set' }), null);
});
test('2 placeholder fields dropped; double-space field deduped', () => {
  assert.deepEqual(A.normalizeAnonymisationNoteFields(['n/a', 'phone  number', 'phone number', '-']), ['phone number']);
  assert.equal(A.normalizeAnonymisationNote({ ...note, fields: ['none', 'unknown'] }), null);
});
test('3 duplicate and case-variant note id counted once', () => {
  assert.equal(A.anonymisationNoteCounts([note, { ...note, id: 'dan-1' }]).total, 1);
  assert.equal(A.recordAnonymisationNote([note], { ...note, id: 'dan-1', copyRef: 'COPY-2' }).length, 1);
});
test('4 year 0000 refused; Urdu-digit date folds', () => {
  assert.equal(A.validAnonymisationNoteDay('0000-11-05'), false);
  assert.equal(A.normalizeAnonymisationNote({ ...note, dateMade: '۲۰۲۶-۱۱-۰۵' }).dateMade, '2026-11-05');
});
test('5 numeric note id and copy ref fold to plain strings', () => {
  const out = A.normalizeAnonymisationNote({ ...note, id: 101, copyRef: 202 });
  assert.equal(out.id, '101'); assert.equal(out.copyRef, '202');
});
test('6 bidi/newline forge stripped from holder', () => {
  assert.equal(A.normalizeAnonymisationNote({ ...note, holder: 'Holder\u202E A\nB\u200B' }).holder, 'Holder A B');
  assert.equal(A.normalizeAnonymisationNote({ ...note, holder: '\u200B\u202E' }), null);
});
test('7 CSV formula-leading method/holder neutralised', () => {
  assert.ok(A.anonymisationNoteCsv([{ ...note, method: '=cmd' }]).includes("'=cmd"));
  assert.ok(A.anonymisationNoteCsv([{ ...note, holder: '@x' }]).includes("'@x"));
});
test('8 placeholder warranty refs/status refused', () => {
  assert.deepEqual(W.recordWarrantyClaimLink([], { ...link, partRef: 'n/a' }), []);
  assert.deepEqual(W.recordWarrantyClaimLink([], { ...link, claimStatus: 'not set' }), []);
  assert.deepEqual(W.recordWarrantyClaimLink([], { ...link, id: '-' }), []);
});
test('9 year 0000 refused; Urdu-digit claim date folds', () => {
  assert.equal(W.validWarrantyClaimLinkDate('0000-10-14'), false);
  assert.equal(W.recordWarrantyClaimLink([], { ...link, claimDate: '۲۰۲۶-۱۰-۱۴' })[0].claimDate, '2026-10-14');
});
test('10 case-variant warranty id once; find/remove canonical', () => {
  assert.equal(W.normalizeWarrantyClaimLinkList([link, { ...link, id: 'wc-1', partRef: 'PART-2' }]).length, 1);
  assert.equal(W.findWarrantyClaimLink([link], 'wc-1').id, 'WC-1');
  assert.equal(W.removeWarrantyClaimLink([link], 'wc-1').length, 0);
});
test('11 superseded self/placeholder/before-claim refused', () => {
  assert.deepEqual(W.recordWarrantyClaimLink([], { ...link, supersededBy: 'wc-1', supersededDate: '2026-11-01' }), []);
  assert.deepEqual(W.recordWarrantyClaimLink([], { ...link, supersededBy: 'n/a', supersededDate: '2026-11-01' }), []);
  assert.deepEqual(W.recordWarrantyClaimLink([], { ...link, supersededBy: 'WC-9', supersededDate: '2026-10-01' }), []);
});
test('12 double-space part is one current link; placeholder claim exception dropped', () => {
  assert.equal(W.normalizeWarrantyClaimLinkList([{ ...link, partRef: 'PART  1' }, { ...link, id: 'WC-2', partRef: 'PART 1' }]).length, 1);
  assert.equal(W.claimsWithoutLinkedPart([link], ['n/a', 'CLM-9']).length, 1);
});
test('13 numeric warranty refs fold to plain strings', () => {
  assert.equal(W.recordWarrantyClaimLink([], { ...link, id: 7, jobRef: 8, partRef: 9, claimRef: 10 })[0].claimRef, '10');
});
test('14 quoted CSV formula neutralised; bidi stripped from status', () => {
  assert.ok(W.warrantyClaimLinkCsv([{ ...link, claimStatus: '=cmd' }]).includes('"\'=cmd"'));
  assert.equal(W.recordWarrantyClaimLink([], { ...link, claimStatus: 'filed\u202E\nx' })[0].claimStatus, 'filed x');
});
test('15 placeholder workaround id/link/description refused', () => {
  assert.equal(T.normalizeWorkaround({ ...wa, link: 'n/a' }), null);
  assert.equal(T.normalizeWorkaround({ ...wa, description: 'not set' }), null);
  assert.equal(T.normalizeWorkaround({ ...wa, id: 'unknown' }), null);
});
test('16 year 0000 refused; Urdu-digit workaround dates fold', () => {
  assert.equal(T.normalizeWorkaround({ ...wa, fittedDate: '0000-10-01' }), null);
  assert.equal(T.normalizeWorkaround({ ...wa, fittedDate: '۲۰۲۶-۱۰-۰۱', plannedRemovalDate: '۲۰۲۶-۱۰-۱۵' }).plannedRemovalDate, '2026-10-15');
  assert.equal(T.overdueWorkarounds([wa], '۲۰۲۶-۱۰-۱۶').length, 1);
});
test('17 case-variant workaround id counted once', () => {
  assert.equal(T.normalizeWorkaroundList([wa, { ...wa, id: 'w-1', link: 'T-2' }]).length, 1);
  assert.equal(T.upsertWorkaround([wa], { ...wa, id: 'w-1', description: 'other' }).length, 1);
  assert.equal(T.findWorkaround([wa], 'w-1').id, 'W-1');
});
test('18 numeric id lookup folds; Urdu-digit removal date folds', () => {
  assert.equal(T.findWorkaround([{ ...wa, id: '5' }], 5).id, '5');
  assert.equal(T.recordWorkaroundRemoval([wa], 'W-1', '۲۰۲۶-۱۰-۱۰')[0].removalDate, '2026-10-10');
});
test('19 numeric id/link fold; placeholder removal date means still open', () => {
  assert.equal(T.normalizeWorkaround({ ...wa, id: 5, link: 6 }).link, '6');
  assert.equal(T.normalizeWorkaround({ ...wa, removalDate: 'n/a' }).removalDate, '');
});
test('20 CSV formula neutralised; bidi stripped from description', () => {
  assert.ok(T.workaroundCsv([{ ...wa, description: '=cmd' }]).includes("'=cmd"));
  assert.equal(T.normalizeWorkaround({ ...wa, description: 'jumper\u202E bypass\nx' }).description, 'jumper bypass x');
});
