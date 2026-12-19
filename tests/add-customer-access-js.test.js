import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDate, normalizeAccessEntry, normalizeAccessList, findAccessEntry,
  isCurrentlyHeld, recordAccessEntry, markAccessReturned, removeAccessEntry,
  accessSorted, accessForHolder, accessForItem, accessSummaryText,
  accessText, accessHtml, accessCsv,
} from '../access-register.js';
import {
  validAccessDifficultyDate, normalizeAccessDifficultyType,
  normalizeAccessDifficultyList, recordAccessDifficulty,
  removeAccessDifficulty, findAccessDifficulty, addAccessDifficultyUpdate,
  accessDifficultySorted, accessDifficultiesForCustomer,
  accessDifficultiesByType, accessDifficultySummaryText,
  accessDifficultyText, accessDifficultyHtml, accessDifficultyCsv,
} from '../access-difficulty.js';

const reg = (o = {}) => ({ id: 'AK-1', item: 'Shop front key', holder: 'Fake Holder', dateIssued: '2026-11-01', dateReturned: '', note: 'Fake note.', ...o });
const dif = (o = {}) => ({ id: 'AD-1', customer: 'Fake Customer', type: 'locked-gate', difficulty: 'Gate locked.', whatToDo: 'Call first.', date: '2026-11-05', notedBy: 'Fake Worker', ...o });

test('1 register Urdu-digit dates, year 0000 refused', () => {
  assert.equal(normalizeDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(normalizeDate('0000-11-01'), null);
  const e = normalizeAccessEntry(reg({ dateIssued: '۲۰۲۶-۱۱-۰۱', dateReturned: '۲۰۲۶-۱۱-۰۵' }));
  assert.equal(e.dateIssued, '2026-11-01'); assert.equal(e.dateReturned, '2026-11-05');
  assert.equal(markAccessReturned([reg()], 'AK-1', '۲۰۲۶-۱۱-۰۵')[0].dateReturned, '2026-11-05');
});
test('2 register numeric id/name kept, bool refused, id case-folded', () => {
  assert.equal(normalizeAccessEntry(reg({ id: 0, holder: 123 })).id, '0');
  assert.equal(normalizeAccessEntry(reg({ id: 0, holder: 123 })).holder, '123');
  assert.equal(normalizeAccessEntry(reg({ id: true })), null);
  assert.equal(normalizeAccessEntry(reg({ holder: true })), null);
  const list = normalizeAccessList([reg(), reg({ holder: 'Other' })].map((x,i)=> i? {...x,id:'ak-1'}:x));
  assert.equal(list.length, 1);
  assert.equal(findAccessEntry([reg()], 'ak-1').id, 'AK-1');
  assert.equal(removeAccessEntry([reg()], 'AK-1'.toLowerCase()).length, 0);
  assert.equal(markAccessReturned([reg()], 'ak-1', '2026-11-05')[0].dateReturned, '2026-11-05');
  assert.equal(recordAccessEntry([reg()], reg({ id: 'ak-1', item: 'Other key' })).length, 1);
});
test('3 register held item spacing/ZWSP variant cannot bypass one-holder', () => {
  const held = [reg()];
  assert.equal(isCurrentlyHeld(held, 'Shop  front\u200b key'), true);
  assert.equal(recordAccessEntry(held, reg({ id: 'AK-2', item: ' shop   FRONT\u200b key ', holder: 'Other' })).length, 1);
  assert.equal(accessForItem(held, 'Shop  front key').length, 1);
  assert.equal(accessForHolder(held, ' fake   HOLDER\u200b ').length, 1);
});
test('4 register archived/cancelled/opt-out rows excluded', () => {
  for (const o of [{archived:true},{archived:'TRUE'},{status:'Archived'},{status:'cancelled'},{optOut:'yes'},{optedOut:1},{customerArchived:'ہاں'}]) {
    assert.equal(normalizeAccessEntry(reg(o)), null, JSON.stringify(o));
  }
  assert.equal(accessSummaryText([reg({archived:true})]), 'No access items recorded.');
});
test('5 register CSV formula cells defused', () => {
  const csv = accessCsv([reg({ item: '=cmd', holder: '  +cmd', note: '@cmd' })]);
  assert.ok(csv.includes('"\'=cmd"')); assert.ok(csv.includes('"\'+cmd"')); assert.ok(csv.includes('"\'@cmd"'));
  assert.equal(csv.split('\n').length, 2);
});
test('6 register HTML single-quote and newline/bidi forge cleaned', () => {
  const e = reg({ item: "O'Brien\nFake row", holder: 'A\u202eB', note: 'x\r\ny\u2066z' });
  const html = accessHtml(e);
  assert.ok(html.includes('O&#39;Brien Fake row')); assert.ok(!html.includes('\u202e'));
  assert.ok(!accessText(e).includes('\n')); assert.ok(!accessText(e).includes('\u2066'));
  assert.equal(accessCsv([e]).split('\n').length, 2);
});
test('7 register garbage returned-date/note types refused, not silently held', () => {
  for (const v of [20261105, true, {}, []]) assert.equal(normalizeAccessEntry(reg({ dateReturned: v })), null);
  assert.equal(normalizeAccessEntry(reg({ note: { x: 1 } })), null);
  assert.equal(normalizeAccessEntry(reg({ dateReturned: null })).dateReturned, '');
});
test('8 register duplicate custody history row counted once', () => {
  const a = reg({ dateReturned: '2026-11-05' });
  const b = reg({ id: 'AK-2', item: 'shop  FRONT key', holder: ' fake holder ', dateReturned: '2026-11-05' });
  assert.equal(normalizeAccessList([a, b]).length, 1);
  assert.equal(recordAccessEntry([a], b).length, 1);
  assert.match(accessSummaryText([a, b]), /^1 access records/);
});
test('9 register stored list keeps one current holder per item', () => {
  const list = normalizeAccessList([reg(), reg({ id: 'AK-2', holder: 'Other' }), reg({ id: 'AK-3', item: 'Back key', holder: 'Other' })]);
  assert.deepEqual(list.map((x) => x.id), ['AK-1', 'AK-3']);
});
test('10 register sort folds spacing/case and natural id order', () => {
  const list = [reg({id:'AK-10',item:'back  key',dateReturned:'2026-11-05'}), reg({id:'AK-2',item:'Back key',dateIssued:'2026-11-01',dateReturned:'2026-11-06'}), reg({id:'AK-1',item:'apple key'})];
  // same item+issued: AK-2 before AK-10; apple first
  assert.deepEqual(accessSorted(list).map((x)=>x.id), ['AK-1','AK-2','AK-10']);
});
test('11 difficulty Urdu-digit dates/updates, year 0000 refused', () => {
  assert.equal(validAccessDifficultyDate('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(validAccessDifficultyDate('0000-11-05'), false);
  const list = recordAccessDifficulty([], dif({ date: '۲۰۲۶-۱۱-۰۵' }));
  assert.equal(list[0].date, '2026-11-05');
  const up = addAccessDifficultyUpdate(list, 'AD-1', { date: '۲۰۲۶-۱۱-۰۶', note: 'Fake update.' });
  assert.equal(up[0].updates[0].date, '2026-11-06');
});
test('12 difficulty numeric id/customer kept, bool refused, id case-folded', () => {
  const list = recordAccessDifficulty([], dif({ id: 0, customer: 123 }));
  assert.equal(list[0].id, '0'); assert.equal(list[0].customer, '123');
  assert.equal(recordAccessDifficulty([], dif({ id: true })), null);
  assert.equal(normalizeAccessDifficultyList([dif(), dif({ id: 'ad-1', difficulty: 'Changed.' })]).length, 1);
  assert.equal(findAccessDifficulty([dif()], 'ad-1').id, 'AD-1');
  assert.equal(removeAccessDifficulty([dif()], 'ad-1').length, 0);
  assert.equal(addAccessDifficultyUpdate([dif()], 'ad-1', { date: '2026-11-06', note: 'Fake.' })[0].updates.length, 1);
});
test('13 difficulty type separator variants canonical, unknown by-type empty', () => {
  assert.equal(normalizeAccessDifficultyType('Locked Gate'), 'locked-gate');
  assert.equal(normalizeAccessDifficultyType('restricted_hours'), 'restricted-hours');
  assert.equal(normalizeAccessDifficultyType(' narrow  lane '), 'narrow-lane');
  const list = [dif({ type: 'other' })];
  assert.deepEqual(accessDifficultiesByType(list, 'flooding'), []);
  assert.equal(accessDifficultiesByType([dif()], 'locked gate').length, 1);
});
test('14 difficulty archived/cancelled/opt-out rows excluded', () => {
  for (const o of [{archived:true},{status:'cancelled'},{optOut:'yes'},{customerArchived:'TRUE'},{optedOut:'ہاں'}]) {
    assert.equal(recordAccessDifficulty([], dif(o)), null, JSON.stringify(o));
  }
});
test('15 difficulty CSV formula cells defused, one row', () => {
  const csv = accessDifficultyCsv([dif({ customer: '=cmd', difficulty: '  @cmd', whatToDo: '-cmd', updates: [{date:'2026-11-06',note:'+cmd'}] })]);
  assert.ok(csv.includes('"\'=cmd"')); assert.ok(csv.includes('"\'@cmd"')); assert.ok(csv.includes('"\'-cmd"'));
  assert.equal(csv.split('\n').length, 2);
});
test('16 difficulty newline/bidi forge cleaned in text/html/csv', () => {
  const n = dif({ customer: 'Fake\nCustomer', difficulty: 'Gate\u202e locked', whatToDo: 'Call\r\nfirst', notedBy: 'A\u2066B' });
  assert.ok(!accessDifficultyText(n).includes('\n')); assert.ok(!accessDifficultyText(n).includes('\u202e'));
  assert.ok(!accessDifficultyHtml([n]).includes('\u2066'));
  assert.equal(accessDifficultyCsv([n]).split('\n').length, 2);
});
test('17 difficulty duplicate note and customer spacing counted once', () => {
  const a = dif(); const b = dif({ id: 'AD-2', customer: ' fake   CUSTOMER\u200b ', difficulty: 'gate  LOCKED.' });
  assert.equal(normalizeAccessDifficultyList([a, b]).length, 1);
  assert.equal(recordAccessDifficulty([a], b).length, 1);
  const two = [dif(), dif({ id: 'AD-3', customer: 'Fake  Customer', type: 'dog', difficulty: 'Dog.' })];
  assert.match(accessDifficultySummaryText(two), /for 1 customer premises/);
  assert.equal(accessDifficultiesForCustomer(two, ' fake customer\u200b ').length, 2);
});
test('18 difficulty updates deduped, pre-note refused, latest is max date', () => {
  const base = dif({ updates: [
    { date: '2026-11-08', note: 'Later fake.' },
    { date: '2026-11-06', note: 'Earlier fake.' },
    { date: '2026-11-08', note: ' later   FAKE. ' },
    { date: '2026-11-01', note: 'Before note.' },
  ]});
  const clean = normalizeAccessDifficultyList([base])[0];
  assert.deepEqual(clean.updates.map((u)=>u.date), ['2026-11-06','2026-11-08']);
  assert.match(accessDifficultyText(base), /latest 2026-11-08/);
  const up = addAccessDifficultyUpdate([dif()], 'AD-1', { date: '2026-11-01', note: 'Too early.' });
  assert.equal(up[0].updates.length, 0);
});
test('19 difficulty bad update returns normalized base, garbage list safe', () => {
  assert.deepEqual(addAccessDifficultyUpdate('junk', 'AD-1', { date: '2026-11-06', note: 'Fake.' }), []);
  const out = addAccessDifficultyUpdate([dif(), dif({id:'ad-1'})], 'AD-1', { date: 'bad', note: 'Fake.' });
  assert.equal(out.length, 1);
  assert.deepEqual(addAccessDifficultyUpdate([dif()], 'AD-1', { date: 20261106, note: 'Fake.' })[0].updates, []);
});
test('20 difficulty sort folds customer spacing and natural id order', () => {
  const list = [dif({id:'AD-10',customer:'fake  customer',difficulty:'One.'}), dif({id:'AD-2',customer:'Fake Customer',difficulty:'Two.'})];
  assert.deepEqual(accessDifficultySorted(list).map((x)=>x.id), ['AD-2','AD-10']);
});
