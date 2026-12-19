import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isOpenQueueItem, isSlaPinned, isCommercialVip, queueItemCustomer,
  effectiveQueuePriority, priorityForNewQueueItem, sortQueueBySla,
} from '../commercial-sla.js';
import {
  normalizePartnershipNote, normalizePartnershipNoteList,
  validPartnershipNoteDate, partnershipNotesForPartner, partnershipNoteCsv,
} from '../partnership-note.js';

const vip = { id: 'c-vip', name: 'Plaza Test', connectionType: 'commercial_vip' };
const res = { id: 'c-res', name: 'Home Test', connectionType: 'residential' };
const item = (o = {}) => ({ id: 'CMP-1', customerId: 'c-vip', status: 'Open', priority: 'Normal', ...o });
const note = (o = {}) => ({
  id: 'PN-1', partner: 'Corner Shop', type: 'Referral agent',
  terms: 'Refers new customers', startDate: '2026-10-01',
  contact: '03001234567', recordedBy: 'Owner Test', ...o,
});

test('1 queue status canonical: resolved variants and placeholder/unknown never open', () => {
  for (const s of ['resolved', ' Resolved ', 'RESOLVED', 'not set', 'Closed', 'Done', '-', '']) {
    assert.equal(isOpenQueueItem(item({ status: s })), false, s);
  }
  assert.equal(isOpenQueueItem(item({ status: 'In Progress' })), true);
  assert.equal(isSlaPinned(item({ status: 'resolved' }), [vip]), false);
});

test('2 plain-object customer lookup never returns a prototype function', () => {
  assert.equal(queueItemCustomer({}, item({ customerId: 'constructor' })), null);
  assert.equal(queueItemCustomer({}, item({ customerId: '__proto__' })), null);
  assert.equal(queueItemCustomer({ 'c-vip': vip }, item()), vip);
});

test('3 placeholder customerId never pins a placeholder VIP record', () => {
  const ghost = { id: 'not set', connectionType: 'commercial_vip' };
  assert.equal(isSlaPinned(item({ customerId: 'not set' }), [ghost]), false);
});

test('4 priority spelling folds to Urgent', () => {
  assert.equal(effectiveQueuePriority(item({ customerId: 'c-res', priority: ' urgent ' }), [res]), 'Urgent');
  assert.equal(priorityForNewQueueItem(res, 'URGENT'), 'Urgent');
});

test('5 duplicate queue item id sorted once', () => {
  const out = sortQueueBySla([item(), item(), item({ id: 'CMP-2', customerId: 'c-res' })], [vip, res]);
  assert.equal(out.length, 2);
  assert.equal(out[0].id, 'CMP-1');
});

test('6 damaged customer records never read as VIP', () => {
  const arr = []; arr.connectionType = 'commercial_vip';
  assert.equal(isCommercialVip(arr), false);
  assert.equal(queueItemCustomer(() => 'commercial_vip', item()), null);
  assert.equal(isSlaPinned(item(), () => [vip]), false);
});

test('7 partnership placeholder partner/type/terms/contact/by refused', () => {
  for (const k of ['partner', 'type', 'terms', 'contact', 'recordedBy']) {
    assert.equal(normalizePartnershipNote(note({ [k]: 'not set' })), null, k);
  }
});

test('8 partnership Urdu-digit start date folds and year 0000 refused', () => {
  assert.equal(normalizePartnershipNote(note({ startDate: '۲۰۲۶-۱۰-۰۱' })).startDate, '2026-10-01');
  assert.equal(validPartnershipNoteDate('0000-02-29'), false);
  assert.equal(normalizePartnershipNote(note({ startDate: '0000-10-01' })), null);
});

test('9 partnership bidi/newline and extra whitespace collapsed for lookup', () => {
  const n = normalizePartnershipNote(note({ partner: 'Corner\u202e\nShop', terms: 'Refers\ncustomers\u200b' }));
  assert.ok(n && !n.partner.includes('\u202e') && !n.partner.includes('\n') && !n.terms.includes('\n'));
  assert.equal(partnershipNotesForPartner([note({ partner: 'Corner   Shop' })], 'Corner Shop').length, 1);
});

test('10 duplicate partnership partner+type+startDate deduped', () => {
  assert.equal(normalizePartnershipNoteList([note(), note({ id: 'PN-2' })]).length, 1);
});

test('11 partnership CSV formula guarded', () => {
  assert.ok(partnershipNoteCsv([note({ partner: '=2+2' })]).includes("'=2+2"));
});

test('12 partnership Urdu-digit contact folds', () => {
  assert.equal(normalizePartnershipNote(note({ contact: '۰۳۰۰۱۲۳۴۵۶۷' })).contact, '03001234567');
});

