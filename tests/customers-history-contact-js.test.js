// Customers history/contact JS batch: pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTimelineEntry, normalizeTimelineEntryList, collectTimelineEntries, timelineCsv, timelineHtml, timelineCustomers } from '../comms-timeline.js';
import { normalizeContactPreference, normalizeContactPreferences, findContactPreference, upsertContactPreference, removeContactPreference, resolveContactRecipient, applyContactPreferencesToDrafts, applyContactPreferencesToAudience, contactPreferenceCsv } from '../contact-preferences.js';
import { normalizeRecentlyViewed, normalizeRecentlyViewedList, recentlyViewedRows, recentlyViewedDuesText, recentlyViewedHtml, recentlyViewedCsv, recentlyViewedSummaryText } from '../recently-viewed-customers.js';
import { normalizeFieldChangeEntry, normalizeFieldChangeDraft, recordFieldChanges, fieldChangesForSave, fieldChangesForCustomer, fieldChangeValueText, fieldChangeSummaryText, fieldChangeHistorySectionHtml } from '../field-change-history.js';

const entry = (over = {}) => ({ customerId: 'CUST-1', type: 'Greeting', title: 'Eid Mubarak', sent: true, sentDate: '2026-11-01', ...over });

test('1 comms: numeric customer id and Urdu-digit sent date are kept, folded to ASCII', () => {
  assert.equal(normalizeTimelineEntry(entry({ customerId: 123 })).customerId, '123');
  assert.equal(normalizeTimelineEntry(entry({ sentDate: '۲۰۲۶-۱۱-۰۱' })).sentDate, '2026-11-01');
  assert.equal(normalizeTimelineEntry(entry({ sentDate: '٢٠٢٦-١١-٠١' })).sentDate, '2026-11-01');
});

test('2 comms: case/whitespace duplicate rows collapse; customers sort case-insensitively', () => {
  const list = normalizeTimelineEntryList([entry({ title: 'Eid  Mubarak' }), entry({ customerId: 'cust-1', type: 'greeting', title: 'eid mubarak' })]);
  assert.equal(list.length, 1);
  assert.deepEqual(timelineCustomers([entry({ customerId: 'beta' }), entry({ customerId: 'Alpha' }), entry({ customerId: 'charlie' })]), ['Alpha', 'beta', 'charlie']);
});

test('3 comms: greeting/share explicitly marked not sent never appear', () => {
  assert.deepEqual(collectTimelineEntries({ greetingDates: [{ customer: 'CUST-1', kind: 'eid', sent: false, sentDate: '2026-11-01' }] }), []);
  assert.deepEqual(collectTimelineEntries({ educationShares: [{ customerId: 'CUST-1', noteId: 'n1', sent: false, sharedDate: '2026-11-01' }] }), []);
});

test('4 comms: CSV formula cells are defused and single quotes escaped in HTML', () => {
  const csv = timelineCsv([entry({ type: '=cmd', title: '+2+2' })]);
  assert.ok(csv.includes("\"'=cmd\"") && csv.includes("\"'+2+2\""));
  assert.ok(timelineHtml(entry({ title: "x'y" })).includes('x&#39;y'));
});

test('5 contact: opt-out spellings TRUE/yes/1 all mean do-not-message', () => {
  for (const v of ['TRUE', 'yes', '1', ' true ']) {
    assert.equal(normalizeContactPreference({ customerId: 'CUST-1', doNotMessage: v }).doNotMessage, true, v);
  }
  assert.equal(normalizeContactPreference({ customerId: 'CUST-1', doNotMessage: 'false' }).doNotMessage, false);
});

test('6 contact: numeric id/number kept; Urdu-digit phone folded to ASCII', () => {
  const pref = normalizeContactPreference({ customerId: 123, whatsappNumber: '۰۳۰۰۱۲۳۴۵۶۷' });
  assert.equal(pref.customerId, '123');
  assert.equal(pref.whatsappNumber, '03001234567');
});

test('7 contact: preference identity is case-insensitive (dedupe/find/upsert/remove)', () => {
  assert.equal(normalizeContactPreferences([{ customerId: 'CUST-1', language: 'urdu' }, { customerId: 'cust-1', language: 'roman' }]).length, 1);
  assert.equal(findContactPreference([{ customerId: 'CUST-1', language: 'urdu' }], 'cust-1').language, 'urdu');
  assert.equal(upsertContactPreference([{ customerId: 'CUST-1' }], { customerId: 'cust-1', language: 'urdu' }).length, 1);
  assert.equal(removeContactPreference([{ customerId: 'CUST-1' }], 'cust-1').length, 0);
});

test('8 contact: a preference belonging to another customer is never applied', () => {
  const r = resolveContactRecipient({ customer: { id: 'CUST-1', phone: '03001111111' }, preference: { customerId: 'CUST-2', whatsappNumber: '03002222222', doNotMessage: true, doNotMessageReason: 'x' } });
  assert.equal(r.whatsappNumber, '03001111111');
  assert.equal(r.doNotMessage, false);
});

test('9 contact: duplicate and archived customers are drafted/audienced once or never', () => {
  const dup = applyContactPreferencesToDrafts({ items: [{ customerId: 'CUST-1' }, { customerId: 'cust-1' }], preferences: [], buildDraft: () => 'hello' });
  assert.deepEqual(dup.counts, { total: 2, drafted: 1, skipped: 0, excludedUndraftable: 1 });
  const arch = applyContactPreferencesToDrafts({ items: [{ customerId: 'CUST-1', archived: true }, { customerId: 'CUST-2', status: 'archived' }], preferences: [], buildDraft: () => 'hello' });
  assert.equal(arch.counts.drafted, 0);
  assert.deepEqual(applyContactPreferencesToAudience({ customers: [{ id: 'CUST-1', archived: 'true' }, { id: 'CUST-1' }, { id: 'cust-1' }], preferences: [] }).audience, []);
});

test('10 contact: blank or non-string draft text is undraftable, never a drafted message', () => {
  const r = applyContactPreferencesToDrafts({ items: [{ customerId: 'CUST-1' }, { customerId: 'CUST-2' }], preferences: [], buildDraft: (i) => (i.customerId === 'CUST-1' ? '   ' : { x: 1 }) });
  assert.deepEqual(r.counts, { total: 2, drafted: 0, skipped: 0, excludedUndraftable: 2 });
});

test('11 contact: CSV formula defused and CR-bearing reason quoted', () => {
  const csv = contactPreferenceCsv([{ customerId: 'CUST-1', customerName: '=2+2', doNotMessage: true, doNotMessageReason: 'a\rb' }]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes('"a\rb"'));
});

test('12 recently: numeric id kept; duplicate ids collapse case-insensitively', () => {
  assert.equal(normalizeRecentlyViewed({ id: 123, name: 'Fake One' }).id, '123');
  assert.equal(normalizeRecentlyViewedList([{ id: 'CUST-1' }, { id: 'cust-1' }]).length, 1);
});

test('13 recently: archived by status, and an archived duplicate record wins over a live one', () => {
  const rows = recentlyViewedRows(
    [{ id: 'CUST-1' }, { id: 'CUST-2' }, { id: 'CUST-3' }],
    [{ id: 'CUST-1', status: 'archived' }, { id: 'CUST-2' }, { id: 'cust-2', archived: true }, { id: 'cust-3', name: 'Fake Three' }],
    { 'cust-3': 150000 },
  );
  assert.deepEqual(rows.map((r) => r.id), ['CUST-3']);
  assert.equal(rows[0].duesCents, 150000);
});

test('14 recently: invalid dues read as not recorded, never as no amount due', () => {
  for (const v of [-500, Number.NaN, true, '1500']) assert.equal(recentlyViewedDuesText({ duesCents: v }), 'Dues not recorded');
  assert.equal(recentlyViewedDuesText({ duesCents: 0 }), 'No amount due');
});

test('15 recently: null rows never crash html/csv/summary; blank name/mohalla fall back', () => {
  assert.equal(recentlyViewedHtml([null]), '<p>No recently viewed customers yet.</p>');
  assert.equal(recentlyViewedCsv([null]), 'id,name,mohalla,dues_pkr');
  assert.equal(recentlyViewedSummaryText([null, null]), 'No recently viewed customers yet.');
  const html = recentlyViewedHtml([{ id: 'CUST-1', name: '', mohalla: '', duesCents: null }]);
  assert.ok(html.includes('Unnamed customer') && html.includes('Unassigned'));
});

test('16 recently: CSV formula cells defused', () => {
  assert.ok(recentlyViewedCsv([{ id: 'CUST-1', name: '=2+2', mohalla: '@x', duesCents: 100 }]).includes("'=2+2,'@x"));
});

const draft = (over = {}) => ({ customerId: 'CUST-1', field: 'phone', oldValue: '03001111111', newValue: '03002222222', changedBy: 'owner', date: '2026-11-01', ...over });

test('17 field history: numeric ids, Urdu-digit date, and spaced field keys', () => {
  assert.equal(normalizeFieldChangeEntry({ id: 5, ...draft({ customerId: 123 }) }).customerId, '123');
  assert.equal(normalizeFieldChangeDraft(draft({ date: '۲۰۲۶-۱۱-۰۱' })).date, '2026-11-01');
  const drafts = fieldChangesForSave({ id: 'CUST-1', phone: '1' }, { id: 'CUST-1', phone: '2' }, { date: '2026-11-01', fieldKeys: [' phone ', 'phone', '__proto__'] });
  assert.deepEqual(drafts.map((d) => d.field), ['phone']);
});

test('18 field history: exact duplicate draft in one batch lands once; same-date newest id first', () => {
  assert.equal(recordFieldChanges([], [draft(), draft()]).length, 1);
  const rows = fieldChangesForCustomer([1, 2, 3, 10].map((n) => ({ id: `fch-${n}`, ...draft({ field: `f${n}` }) })), 'CUST-1');
  assert.deepEqual(rows.map((r) => r.id), ['fch-10', 'fch-3', 'fch-2', 'fch-1']);
});

test('19 field history: prototype label never leaks, cyclic value never crashes, summary ignores nulls', () => {
  const html = fieldChangeHistorySectionHtml({ id: 'CUST-1' }, [{ id: 'fch-1', ...draft({ field: 'constructor' }) }], {}, {});
  assert.ok(html.includes('<strong>constructor</strong>'));
  assert.ok(!html.includes('native code'));
  const cyclic = []; cyclic.push(cyclic);
  assert.equal(fieldChangeValueText(cyclic), '');
  assert.equal(fieldChangeSummaryText([null, null]), 'No field change recorded yet.');
});
