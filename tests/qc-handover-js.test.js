import test from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../handover.js';
import * as s from '../staff-handover.js';

const H = (over = {}) => ({
  id: 'HO-1', date: '2026-12-18', from: 'Fake One', to: 'Fake Two',
  jobs: [{ description: 'Fix drop', status: 'open' }], warnings: 'Dog', ...over,
});
const S = (over = {}) => ({
  id: 'SH-1', fromPerson: 'Fake One', toPerson: 'Fake Two', date: '2026-12-18',
  routine: 'Keys', openTask: 'Count', note: '', received: false, receivedDate: '', ...over,
});

test('1 handover date: Urdu digits read folded, year 0000 refused', () => {
  assert.equal(h.normalizeHandover(H({ date: '۲۰۲۶-۱۲-۱۸' })).date, '2026-12-18');
  assert.equal(h.normalizeHandover(H({ date: '0000-01-01' })), null);
});
test('2 handover text: numeric ids read, control chars collapsed, bool/object refused', () => {
  const n = h.normalizeHandover(H({ id: 7, from: 'Fake\nOne\tX' }));
  assert.equal(n.id, '7');
  assert.equal(n.from, 'Fake One X');
  assert.equal(h.normalizeHandover(H({ from: true })), null);
  assert.equal(h.normalizeHandover(H({ from: {} })), null);
});
test('3 handover duplicate id space/case counted once in list', () => {
  assert.equal(h.normalizeHandoverList([H(), H({ id: ' ho-1 ' })]).length, 1);
});
test('4 handover find/remove/upsert match id space/case', () => {
  assert.equal(h.findHandover([H()], ' ho-1 ').id, 'HO-1');
  assert.equal(h.removeHandover([H()], 'ho-1').length, 0);
  assert.equal(h.upsertHandover([H()], H({ id: 'HO-1 ', warnings: 'Other' })).length, 1);
  assert.equal(h.upsertHandover([H()], H({ id: ' ho-1', warnings: 'Other' }))[0].warnings, 'Dog');
});
test('5 handover person match ignores extra spaces; people deduped', () => {
  assert.equal(h.handoversForPerson([H({ from: 'Fake  One' })], 'Fake One').length, 1);
  assert.deepEqual(
    h.handoverPeople([H({ from: 'Fake  One' }), H({ id: 'HO-2', from: 'Fake One' })]),
    ['Fake One', 'Fake Two'],
  );
});
test('6 handover HTML escapes single quote', () => {
  assert.ok(h.handoverAllHtml([H({ from: "O'Brien" })]).includes('O&#39;Brien'));
});
test('7 handover CSV formula lead neutralized, CR collapsed', () => {
  const csv = h.handoverCsv([H({ warnings: '=2+2', from: 'A\rB' })]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(!csv.includes('\r'));
});
test('8 handover duplicate jobs counted once; status spaces collapsed', () => {
  const n = h.normalizeHandover(H({
    jobs: ['Fix drop', ' fix drop ', { description: 'Fix drop', status: 'done' },
      { description: 'Check pole', status: ' Open ' }],
  }));
  assert.equal(n.jobs.length, 3);
  assert.equal(h.handoverOpenJobs([n], 'HO-1').length, 2);
});
test('9 handover array-shaped record/job refused; person HTML object safe', () => {
  assert.equal(h.normalizeHandover(Object.assign([], H())), null);
  assert.equal(h.normalizeHandoverJob(Object.assign([], { description: 'X' })), null);
  assert.ok(!h.handoverPersonHtml([H()], { x: 1 }).includes('[object'));
});
test('10 handover same-date sort by id case-insensitively', () => {
  const html = h.handoverAllHtml([H({ id: 'B-2' }), H({ id: 'a-1' })]);
  assert.ok(html.indexOf('a-1') < html.indexOf('B-2'));
});
test('11 staff date: Urdu digits read folded, year 0000 refused', () => {
  assert.equal(s.normalizeStaffHandover(S({ date: '۲۰۲۶-۱۲-۱۸' })).date, '2026-12-18');
  assert.equal(s.normalizeStaffHandover(S({ date: '0000-01-01' })), null);
  assert.equal(s.isStrictDate('۲۰۲۶-۱۲-۱۸'), true);
});
test('12 staff received date before handover date refused (normalize + mark)', () => {
  assert.equal(s.normalizeStaffHandover(S({ received: true, receivedDate: '2026-12-01' })), null);
  assert.equal(s.markStaffHandoverReceived([S()], 'SH-1', '2026-12-01')[0].received, false);
  assert.equal(s.markStaffHandoverReceived([S()], 'SH-1', '۲۰۲۶-۱۲-۱۹')[0].receivedDate, '2026-12-19');
});
test('13 staff duplicate/find/remove/mark match id space/case', () => {
  assert.equal(s.normalizeStaffHandoverList([S(), S({ id: ' sh-1 ' })]).length, 1);
  assert.equal(s.findStaffHandover([S()], ' sh-1 ').id, 'SH-1');
  assert.equal(s.removeStaffHandover([S()], 'sh-1').length, 0);
  assert.equal(s.markStaffHandoverReceived([S()], ' sh-1 ', '2026-12-19')[0].received, true);
  assert.equal(s.recordStaffHandover([S()], S({ id: 'SH-1', routine: 'Other' })).length, 1);
});
test('14 staff text: numeric ids read, control chars collapsed', () => {
  const n = s.normalizeStaffHandover(S({ id: 7, fromPerson: 'Fake\nOne' }));
  assert.equal(n.id, '7');
  assert.equal(n.fromPerson, 'Fake One');
});
test('15 staff CSV formula lead neutralized', () => {
  assert.ok(s.staffHandoverCsv([S({ routine: '=2+2' })]).includes('"\'=2+2"'));
});
test('16 staff HTML escapes single quote', () => {
  assert.ok(s.staffHandoverHtml(S({ fromPerson: "O'Brien" })).includes('O&#39;Brien'));
});
test('17 staff person match ignores extra spaces; persons deduped', () => {
  assert.equal(s.staffHandoversForPerson([S({ fromPerson: 'Fake  One' })], 'Fake One').length, 1);
  assert.deepEqual(
    s.staffHandoverPersons([S({ fromPerson: 'Fake  One' }), S({ id: 'SH-2', fromPerson: 'Fake One' })]),
    ['Fake One', 'Fake Two'],
  );
});
test('18 staff summary singular grammar', () => {
  assert.equal(s.staffHandoverSummaryText([S()]), '1 staff handover note, 0 received, 1 not yet received');
});
test('19 staff text never doubles trailing period', () => {
  const t = s.staffHandoverText(S({ routine: 'Keys.', openTask: 'Count.', note: 'Careful.' }));
  assert.ok(!t.includes('..'));
});
test('20 staff re-marking received keeps first received date', () => {
  const list = [S({ received: true, receivedDate: '2026-12-19' })];
  assert.equal(s.markStaffHandoverReceived(list, 'SH-1', '2026-12-20')[0].receivedDate, '2026-12-19');
});
