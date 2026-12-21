// Customers list recent/saved search re-audit 2 JS batch — 20 counted fixes.
// Fixtures are pattern-fake only: invented names and seed numbers;
// never a real customer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRecentSearch,
  normalizeRecentSearchList,
  recentSearchFilterLabel,
  recentSearchHtml,
} from '../recent-searches.js';
import {
  normalizeSavedSearchFilter,
  normalizeSavedSearchFilterList,
  saveSavedSearchFilter,
  removeSavedSearchFilter,
  savedSearchFilterLabel,
} from '../saved-search-filters.js';

const sv = (x = {}) => ({ name: 'Overdue Round', text: '', customerStatus: 'overdue', ...x });

// 1. A compound placeholder is no recent search text or mohalla.
test('1 recent: compound placeholder text/mohalla drops', () => {
  assert.equal(normalizeRecentSearch({ text: 'Unknown Name' }), null);
  assert.equal(normalizeRecentSearch({ text: 'No Name' }), null);
  assert.equal(normalizeRecentSearch({ text: 'Not Available' }), null);
  assert.equal(normalizeRecentSearch({ text: 'raja', mohalla: 'Unknown Mohalla' }).mohalla, '');
});

// 2. Untitled and slash-joined placeholders are no search either.
test('2 recent: untitled/slash placeholder drops', () => {
  assert.equal(normalizeRecentSearch({ text: 'Untitled' }), null);
  assert.equal(normalizeRecentSearch({ text: 'unknown/na' }), null);
  assert.equal(normalizeRecentSearch({ text: '- unknown -' }), null);
});

// 3. Extra invisible marks (CGJ, fillers, variation selectors) fold
//    in text, placeholder reading and filter values alike.
test('3 recent: extra invisible marks fold', () => {
  assert.equal(normalizeRecentSearch({ text: 'fai\u034fsal\ufe0f test\u2065' }).text, 'faisal test');
  assert.equal(normalizeRecentSearch({ text: 'raja\u3164test' }).text, 'rajatest');
  assert.equal(normalizeRecentSearch({ text: 'unk\u034fnown' }), null);
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'pend\u034fing' }).statusFilter, 'pending');
});

// 4. The recent list reads the same arrears/cut-off/new-connection
//    aliases the saved list already read.
test('4 recent: alias parity with saved list', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'arrears' }).customerStatus, 'due');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'balance-due' }).customerStatus, 'due');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'cut-off' }).customerStatus, 'suspended');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'new-connection' }).customerStatus, 'new');
});

// 5. A slash-spelled filter names its list, never the full list.
test('5 recent: slash filter variants fold', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'pending/dues' }).statusFilter, 'pending');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'paid/up' }).customerStatus, 'paid-up');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'over/due' }).customerStatus, 'overdue');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'cut/off' }).customerStatus, 'suspended');
});

// 6. A quoted or colon-wrapped filter names its list too.
test('6 recent: quoted/colon filter variants fold', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: '"pending"' }).statusFilter, 'pending');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: "'paid'" }).statusFilter, 'paid');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'overdue:' }).customerStatus, 'overdue');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: '*due*' }).customerStatus, 'due');
});

// 7. A customer number typed +102, 102. or 1 02 is one recent search;
//    the shown text keeps its shape, only the matching key folds.
test('7 recent: canonical id text key dedupes', () => {
  const list = normalizeRecentSearchList([{ text: '+102' }, { text: '102' }, { text: '102.' }, { text: '1 02' }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, '+102');
});

// 8. Diacritic, hyphen and quoted twins are one search, display kept.
test('8 recent: canonical text/mohalla key dedupes', () => {
  const list = normalizeRecentSearchList([{ text: 'Rája Test' }, { text: 'Raja Test' }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, 'Rája Test');
  assert.equal(normalizeRecentSearchList([
    { text: 'x', mohalla: 'Test-Mohalla' }, { text: 'x', mohalla: 'Test Mohalla' },
  ]).length, 1);
  assert.equal(normalizeRecentSearchList([{ text: '"raja"' }, { text: 'raja' }]).length, 1);
});

// 9. A bracketed mohalla is the same search and never repeats a
//    filter label already shown.
test('9 recent: bracket mohalla key/label dedupes', () => {
  assert.equal(normalizeRecentSearchList([
    { text: 'x', mohalla: '(Test Mohalla)' }, { text: 'x', mohalla: 'Test Mohalla' },
  ]).length, 1);
  assert.equal(
    recentSearchFilterLabel({ text: 'x', statusFilter: 'pending', mohalla: '(Pending Dues)' }),
    'Pending Dues');
});

// 10. A customer number stored as a BigInt is still that search,
//     in both lists.
test('10 recent+saved: bigint text reads', () => {
  assert.equal(normalizeRecentSearch({ text: 102n }).text, '102');
  assert.equal(normalizeSavedSearchFilter(sv({ text: 102n })).text, '102');
});

// 11. The recent-search button names itself for a screen reader,
//     like the saved-filter button already did.
test('11 recent: html button carries an aria label', () => {
  const html = recentSearchHtml([{ text: 'raja', statusFilter: 'pending' }]);
  assert.ok(html.includes('aria-label="Run recent search &quot;raja&quot; — Pending Dues"'));
});

// 12. A list whose length getter throws reads as no list, in both
//     modules, instead of crashing the sheet.
test('12 recent+saved: proxy length throw falls back', () => {
  const bad = rows => new Proxy(rows, {
    get(t, k) { if (k === 'length') throw new Error('x'); return t[k]; },
  });
  assert.deepEqual(normalizeRecentSearchList(bad([{ text: 'raja' }])), []);
  assert.deepEqual(normalizeSavedSearchFilterList(bad([sv()])), []);
});

// 13. A compound placeholder is no saved name, text or mohalla.
test('13 saved: compound placeholder drops', () => {
  assert.equal(normalizeSavedSearchFilter(sv({ name: 'Unknown Filter' })), null);
  assert.equal(normalizeSavedSearchFilter(sv({ name: 'Untitled' })), null);
  assert.equal(normalizeSavedSearchFilter(sv({ name: 'No Name' })), null);
  assert.equal(normalizeSavedSearchFilter(sv({ text: 'Unknown Name' })).text, '');
  assert.equal(normalizeSavedSearchFilter(sv({ mohalla: 'Unknown Mohalla' })).mohalla, '');
});

// 14. Extra invisible marks fold in saved name, text and filters.
test('14 saved: extra invisible marks fold', () => {
  assert.equal(normalizeSavedSearchFilter(sv({ name: 'Over\u034fdue\ufe0f Round' })).name, 'Overdue Round');
  assert.equal(normalizeSavedSearchFilter(sv({ text: 'raja\u3164test' })).text, 'rajatest');
  assert.equal(normalizeSavedSearchFilter(sv({ name: 'Unk\u034fnown' })), null);
  assert.equal(normalizeSavedSearchFilter(sv({ statusFilter: 'pend\u034fing' })).statusFilter, 'pending');
});

// 15. A slash-spelled saved filter names its list.
test('15 saved: slash filter variants fold', () => {
  assert.equal(normalizeSavedSearchFilter(sv({ statusFilter: 'pending/dues' })).statusFilter, 'pending');
  assert.equal(normalizeSavedSearchFilter(sv({ customerStatus: 'paid/up' })).customerStatus, 'paid-up');
  assert.equal(normalizeSavedSearchFilter(sv({ customerStatus: 'new/connection' })).customerStatus, 'new');
});

// 16. A quoted or colon-wrapped saved filter names its list too.
test('16 saved: quoted/colon filter variants fold', () => {
  assert.equal(normalizeSavedSearchFilter(sv({ statusFilter: '"pending"' })).statusFilter, 'pending');
  assert.equal(normalizeSavedSearchFilter(sv({ customerStatus: 'overdue:' })).customerStatus, 'overdue');
  assert.equal(normalizeSavedSearchFilter(sv({ customerStatus: '*due*' })).customerStatus, 'due');
});

// 17. Hyphen and diacritic name twins are the same saved filter:
//     one button, saving replaces, removing by the twin works.
test('17 saved: canonical name key dedupes/replaces/removes', () => {
  assert.equal(normalizeSavedSearchFilterList([
    sv({ name: 'Overdue-Round' }), sv({ name: 'Overdue Round' }),
  ]).length, 1);
  assert.equal(saveSavedSearchFilter([sv()], sv({ name: 'overdue-round', customerStatus: 'due' })).length, 1);
  const list = normalizeSavedSearchFilterList([sv({ name: 'Rája Round' }), sv({ name: 'Raja Round' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Rája Round');
  assert.equal(removeSavedSearchFilter([sv()], 'overdue-round').length, 0);
});

// 18. Removing by a bracketed or quoted name removes that filter.
test('18 saved: remove bracket/quoted name', () => {
  const list = [sv(), sv({ name: 'Paid List', customerStatus: 'paid-up' })];
  assert.equal(removeSavedSearchFilter(list, '(Overdue Round)').length, 1);
  assert.equal(removeSavedSearchFilter([sv()], '"Overdue Round"').length, 0);
});

// 19. An index typed +1, 1. or (1) removes that row, like 1 does.
test('19 saved: remove index plus/dot/paren variants', () => {
  const list = [sv(), sv({ name: 'Paid List', customerStatus: 'paid-up' })];
  for (const at of ['+1', '1.', '(1)']) {
    assert.deepEqual(removeSavedSearchFilter(list, at).map(e => e.name), ['Overdue Round']);
  }
});

// 20. A bracketed mohalla never repeats a saved filter label.
test('20 saved: label bracket mohalla dedupes', () => {
  assert.equal(
    savedSearchFilterLabel(sv({ statusFilter: 'pending', customerStatus: 'all', mohalla: '(Pending Dues)' })),
    'Pending Dues');
});
