// Customers history/contact/field-change JS batch: placeholder, bidi,
// wrong-customer, throw-isolation guards (20 fixes). Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTimelineEntry, normalizeTimelineEntryList, collectTimelineEntries, timelineForCustomer, timelineCustomerHtml, timelineCsv } from '../comms-timeline.js';
import { normalizeContactPreference, normalizeContactPreferences, findContactPreference, resolveContactRecipient, applyContactPreferencesToDrafts, applyContactPreferencesToAudience } from '../contact-preferences.js';
import { normalizeFieldChangeDraft, normalizeFieldChangeEntry, recordFieldChanges, fieldChangesForSave, fieldChangeSummaryText } from '../field-change-history.js';

const E = (o = {}) => ({ customerId: 'CUST-1', type: 'Greeting', title: 'Eid Mubarak', sent: true, sentDate: '2026-11-01', ...o });
const D = (o = {}) => ({ customerId: 'CUST-1', field: 'phone', oldValue: '03001111111', newValue: '03002222222', changedBy: 'owner', date: '2026-11-01', ...o });
const B = '\u202E'; const Z = '\u200B';

test('1 comms placeholder id/type refused', () => {
  assert.equal(normalizeTimelineEntry(E({ customerId: 'undefined' })), null);
  assert.equal(normalizeTimelineEntry(E({ customerId: '{id}' })), null);
  assert.equal(normalizeTimelineEntry(E({ type: 'n/a' })), null);
  assert.equal(normalizeTimelineEntry(E({ customerId: '__proto__' })), null);
});
test('2 comms bidi/control stripped, whitespace collapsed, spoof dedupe', () => {
  assert.equal(normalizeTimelineEntry(E({ title: `Eid${B}  Mubarak\nFake` })).title, 'Eid Mubarak Fake');
  assert.equal(normalizeTimelineEntryList([E(), E({ title: `Eid${Z} Mubarak` })]).length, 1);
});
test('3 comms numeric customer timeline lookup', () => {
  assert.equal(timelineForCustomer([E({ customerId: 123 })], 123).length, 1);
  assert.ok(timelineCustomerHtml([E({ customerId: 123 })], '123').includes('Eid'));
});
test('4 comms collect sent false spellings never appear', () => {
  assert.equal(collectTimelineEntries({
    educationShares: [{ customerId: 'C1', noteId: 'n1', sent: 'false', sharedDate: '2026-11-01' }],
    greetingDates: [
      { customer: 'C1', kind: 'eid', sent: 0, sentDate: '2026-11-01' },
      { customer: 'C1', kind: 'eid', sent: 'no', sentDate: '2026-11-02' },
    ],
  }).length, 0);
});
test('5 comms collect array-shaped records refused', () => {
  const r = []; r.customerId = 'C1'; r.agreedChange = 'Fake'; r.sent = true; r.sentDate = '2026-11-01';
  const s = []; s.changeConfirmations = [{ customerId: 'C1', agreedChange: 'Fake', sent: true, sentDate: '2026-11-01' }];
  assert.equal(collectTimelineEntries({ changeConfirmations: [r] }).length, 0);
  assert.equal(collectTimelineEntries(s).length, 0);
});
test('6 comms placeholder/zero year sent date refused', () => {
  assert.equal(normalizeTimelineEntry(E({ sentDate: '0000-01-01' })), null);
  assert.equal(normalizeTimelineEntry(E({ sentDate: '1970-01-01' })), null);
  assert.notEqual(normalizeTimelineEntry(E({ sentDate: '2024-02-29' })), null);
});
test('7 comms csv BOM/zero-width formula defused', () => {
  const csv = timelineCsv([E({ title: '\uFEFF=cmd' }), E({ title: `${Z}+cmd`, sentDate: '2026-11-02' })]);
  assert.ok(csv.includes("'"));
  assert.ok(!csv.includes('\uFEFF='));
  assert.ok(!csv.includes(`${Z}+`));
});
test('8 contact placeholder id refused, placeholder name/number blank', () => {
  assert.equal(normalizeContactPreference({ customerId: 'undefined' }), null);
  const p = normalizeContactPreference({ customerId: 'C1', customerName: 'n/a', whatsappNumber: 'undefined' });
  assert.equal(p.customerName, '');
  assert.equal(p.whatsappNumber, '');
});
test('9 contact bidi/control stripped name/reason/number', () => {
  const p = normalizeContactPreference({ customerId: 'C1', customerName: `Fake${B} One`, whatsappNumber: `0300${Z}1234567`, doNotMessage: true, doNotMessageReason: `No${B} calls` });
  assert.equal(p.customerName, 'Fake One');
  assert.equal(p.whatsappNumber, '03001234567');
  assert.equal(p.doNotMessageReason, 'No calls');
});
test('10 contact find last-edit wins like normalize', () => {
  const list = [{ customerId: 'C1', language: 'roman', doNotMessage: true }, { customerId: 'c1', language: 'urdu', doNotMessage: false }];
  assert.equal(findContactPreference(list, 'C1').language, 'urdu');
  assert.equal(findContactPreference(list, 'C1').doNotMessage, false);
  assert.equal(normalizeContactPreferences(list)[0].language, 'urdu');
});
test('11 contact no-id/null never drafted or audienced', () => {
  const r = applyContactPreferencesToDrafts({ items: [null, { name: 'Fake' }], preferences: [], buildDraft: () => 'hello' });
  assert.equal(r.counts.drafted, 0);
  assert.equal(r.counts.excludedUndraftable, 2);
  assert.equal(applyContactPreferencesToAudience({ customers: [null, {}], preferences: [] }).audience.length, 0);
});
test('12 contact buildDraft throw isolated', () => {
  const r = applyContactPreferencesToDrafts({ items: [{ id: 'C1' }, { id: 'C2' }], preferences: [], buildDraft: (i) => { if (i.id === 'C1') throw new Error('boom'); return 'hello'; } });
  assert.equal(r.counts.drafted, 1);
  assert.equal(r.counts.excludedUndraftable, 1);
  assert.equal(r.drafts[0].customerId, 'C2');
});
test('13 contact opt-out spellings + placeholder reason blank', () => {
  assert.equal(normalizeContactPreference({ customerId: 'C1', doNotMessage: 'on' }).doNotMessage, true);
  assert.equal(normalizeContactPreference({ customerId: 'C1', doNotMessage: 'opted-out' }).doNotMessage, true);
  assert.equal(normalizeContactPreference({ customerId: 'C1', doNotMessage: true, doNotMessageReason: 'n/a' }).doNotMessageReason, '');
});
test('14 contact array customer/preference forge refused', () => {
  const cust = []; cust.id = 'C1'; cust.phone = '03001111111';
  const pref = []; pref.customerId = 'C1'; pref.whatsappNumber = '03002222222'; pref.doNotMessage = true;
  const r = resolveContactRecipient({ customer: cust, preference: pref });
  assert.equal(r.customerId, '');
  assert.equal(r.whatsappNumber, '');
  assert.equal(r.doNotMessage, false);
});
test('15 field array/placeholder/proto refused', () => {
  const a = []; Object.assign(a, D());
  assert.equal(normalizeFieldChangeDraft(a), null);
  assert.equal(normalizeFieldChangeDraft(D({ customerId: 'undefined' })), null);
  assert.equal(normalizeFieldChangeDraft(D({ field: '__PROTO__' })), null);
  assert.equal(normalizeFieldChangeEntry({ id: 'undefined', ...D() }), null);
});
test('16 field wrong-customer diff refused', () => {
  assert.equal(fieldChangesForSave({ id: 'C1', phone: '1' }, { id: 'C2', phone: '2' }, { date: '2026-11-01', fieldKeys: ['phone'] }).length, 0);
  assert.equal(fieldChangesForSave({ id: 'c1', phone: '1' }, { id: 'C1', phone: '2' }, { date: '2026-11-01', fieldKeys: ['phone'] }).length, 1);
});
test('17 field save keys case/bidi duplicate once', () => {
  assert.equal(fieldChangesForSave({ id: 'C1', phone: '1', Phone: '1' }, { id: 'C1', phone: '2', Phone: '2' }, { date: '2026-11-01', fieldKeys: ['phone', 'Phone', `phone${B}`] }).length, 1);
});
test('18 field summary counts valid entries only', () => {
  assert.equal(fieldChangeSummaryText([{}, null, { id: 'fch-1', ...D() }, { id: 'FCH-1', ...D({ newValue: 'x' }) }, { id: 'fch-2', ...D({ date: '2026-02-30' }) }]), '1 field change recorded.');
});
test('19 field long differing tail recorded, cap surrogate/bidi safe', () => {
  const base = 'a'.repeat(210);
  const d = normalizeFieldChangeDraft(D({ oldValue: base + 'X', newValue: base + 'Y', changedBy: 'o'.repeat(59) + '\u{1F600}' + B }));
  assert.notEqual(d, null);
  assert.ok(d.oldValue.length <= 200 && d.newValue.length <= 200);
  assert.notEqual(d.oldValue, d.newValue);
  assert.ok(!d.changedBy.includes(B));
  assert.ok(!/[\uD800-\uDBFF]$/.test(d.changedBy));
});
test('20 field next id precision-safe unique', () => {
  const out = recordFieldChanges([{ id: 'fch-9007199254740993', ...D() }], [D({ newValue: '03003333333' })]);
  assert.equal(out.length, 2);
  assert.equal(out[1].id, 'fch-9007199254740994');
});
