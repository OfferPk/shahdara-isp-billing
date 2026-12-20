// Customers list recent/saved search re-audit JS batch — 20 counted fixes.
// Fixtures are pattern-fake only: invented names and seed numbers;
// never a real customer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRecentSearch,
  normalizeRecentSearchList,
  recentSearchKey,
  recentSearchFilterLabel,
} from '../recent-searches.js';
import {
  normalizeSavedSearchFilter,
  normalizeSavedSearchFilterList,
  savedSearchFilterKey,
  removeSavedSearchFilter,
  savedSearchFilterLabel,
  savedSearchFilterHtml,
} from '../saved-search-filters.js';

// 1. A placeholder word is no recent search text or mohalla; a real
//    word like pending stays a search.
test('1 recent: placeholder text/mohalla drops, real word stays', () => {
  assert.equal(normalizeRecentSearch({ text: 'unknown' }), null);
  assert.equal(normalizeRecentSearch({ text: 'TBD.' }), null);
  assert.equal(normalizeRecentSearch({ text: 'raja', mohalla: '---' }).mohalla, '');
  assert.equal(normalizeRecentSearch({ text: 'pending' }).text, 'pending');
});

// 2. A stored filter wearing punctuation or brackets still names it.
test('2 recent: filter punct/bracket variants fold', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'paid.' }).statusFilter, 'paid');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: '(pending)' }).statusFilter, 'pending');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: '[overdue]' }).customerStatus, 'overdue');
});

// 3. A known filter stored in the other field names its own list,
//    the same reading the saved list already gives.
test('3 recent: cross-field filters fold', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'due' }).statusFilter, 'pending');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'pending' }).customerStatus, 'due');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'partial' }).customerStatus, 'due');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'paid' }).customerStatus, 'paid-up');
});

// 4. The recent list reads the same plain aliases as the saved list;
//    a negated spelling still names nothing.
test('4 recent: alias parity, negation stays all', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'partially-paid' }).statusFilter, 'partial');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'part-paid' }).statusFilter, 'partial');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'defaulter' }).customerStatus, 'overdue');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'unpaid' }).statusFilter, 'pending');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'inactive' }).customerStatus, 'suspended');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'not-paid' }).statusFilter, 'all');
});

// 5. A throwing field falls back; the rest of the search survives,
//    and one throwing row does not take the whole list down.
test('5 recent: getter-throw fields and rows fall back', () => {
  const entry = normalizeRecentSearch({
    get text() { throw new Error('boom'); },
    statusFilter: 'pending',
  });
  assert.equal(entry.text, '');
  assert.equal(entry.statusFilter, 'pending');
  const list = [{ text: 'raja' }];
  Object.defineProperty(list, '1', { get() { throw new Error('boom'); } });
  list.length = 2;
  assert.equal(normalizeRecentSearchList(list).length, 1);
});

// 6. The filter label never repeats itself when the mohalla spells
//    the same word as the chip.
test('6 recent: label dedupes mohalla twin', () => {
  assert.equal(recentSearchFilterLabel({ text: 'x', customerStatus: 'due', mohalla: 'Due' }), 'Due');
  assert.equal(recentSearchFilterLabel({ text: 'x', customerStatus: 'due', mohalla: 'due.' }), 'Due');
});

// 7. Trailing punctuation does not split one search into two chips;
//    a dot inside an id still keeps ids apart.
test('7 recent: key punct-twin dedupes, inner dot stays', () => {
  assert.equal(recentSearchKey({ text: 'raja.' }), recentSearchKey({ text: 'raja' }));
  assert.equal(normalizeRecentSearchList([{ text: 'raja.' }, { text: 'raja' }]).length, 1);
  assert.notEqual(recentSearchKey({ text: 'seed.001' }), recentSearchKey({ text: 'seed001' }));
});

// 8. A customer number stored as a plain integer is still that
//    search; a flag or a list is not text.
test('8 recent: numeric text reads, flag/list does not', () => {
  assert.equal(normalizeRecentSearch({ text: 102 }).text, '102');
  assert.equal(normalizeRecentSearch({ text: true }), null);
  assert.equal(normalizeRecentSearch({ text: [102] }), null);
});

// 9. A zero-width mark inside a stored filter does not widen it to
//    the full list.
test('9 recent: zero-width inside filter folds', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'pa\u200bid' }).statusFilter, 'paid');
  assert.equal(normalizeRecentSearch({ text: 'x', customerStatus: 'over\u200cdue' }).customerStatus, 'overdue');
});

// 10. Tatweel stretching does not split one Urdu search into two.
test('10 recent: tatweel strips and dedupes', () => {
  assert.equal(normalizeRecentSearch({ text: 'راجـا' }).text, 'راجا');
  assert.equal(recentSearchKey({ text: 'راجـا' }), recentSearchKey({ text: 'راجا' }));
});

// 11. The saved placeholder band covers unknown/tbd/dash spellings
//     for name, text, and mohalla alike.
test('11 saved: placeholder band expands', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'unknown', text: 'x' }), null);
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'tbd' }), null);
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', mohalla: '---' }), null);
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'pending' }).text, 'pending');
});

// 12. A throwing saved field falls back; a throwing name drops only
//     that row, never the whole list.
test('12 saved: getter-throw fields and rows fall back', () => {
  const entry = normalizeSavedSearchFilter({
    name: 'Fake',
    get text() { throw new Error('boom'); },
    customerStatus: 'overdue',
  });
  assert.equal(entry.text, '');
  assert.equal(entry.customerStatus, 'overdue');
  const list = normalizeSavedSearchFilterList([
    { get name() { throw new Error('boom'); }, text: 'x' },
    { name: 'Fake', text: 'raja' },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Fake');
});

// 13. Comma or bracket dress does not make a second button with the
//     same name, and removal finds it either way.
test('13 saved: key comma/bracket twin dedupes and removes', () => {
  assert.equal(savedSearchFilterKey({ name: 'Fake,', text: 'x' }), savedSearchFilterKey({ name: 'Fake', text: 'x' }));
  assert.equal(savedSearchFilterKey({ name: '(Fake)', text: 'x' }), savedSearchFilterKey({ name: 'Fake', text: 'x' }));
  assert.equal(removeSavedSearchFilter([{ name: 'Fake', text: 'x' }], '(Fake)').length, 0);
});

// 14. The saved label never repeats a part the mohalla respells with
//     trailing punctuation.
test('14 saved: label punct-twin dedupes', () => {
  assert.equal(
    savedSearchFilterLabel({ name: 'Fake', statusFilter: 'pending', mohalla: 'Pending Dues.' }),
    'Pending Dues');
});

// 15. A saved customer-number search stored as an integer survives.
test('15 saved: numeric text reads, flag does not', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 102 }).text, '102');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: true }), null);
});

// 16. A zero-width mark inside a saved filter does not widen it.
test('16 saved: zero-width inside filter folds', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', statusFilter: 'pa\u200bid' }).statusFilter, 'paid');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: 'sus\u200cpended' }).customerStatus, 'suspended');
});

// 17. Tatweel stretching does not split one saved Urdu name in two.
test('17 saved: tatweel strips and dedupes', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'راجـا', text: 'x' }).name, 'راجا');
  assert.equal(
    savedSearchFilterKey({ name: 'راجـا', text: 'x' }),
    savedSearchFilterKey({ name: 'راجا', text: 'x' }));
});

// 18. A saved filter wearing brackets still names its list.
test('18 saved: filter bracket variants fold', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', statusFilter: '(paid)' }).statusFilter, 'paid');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: '[overdue]' }).customerStatus, 'overdue');
});

// 19. Plain stored aliases for arrears, cut-off, and a new connection
//     name their lists; a negated spelling names nothing.
test('19 saved: arrears/cut-off/new-connection aliases', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: 'arrears' }).customerStatus, 'due');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', statusFilter: 'arrears' }).statusFilter, 'pending');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: 'cut-off' }).customerStatus, 'suspended');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: 'new-connection' }).customerStatus, 'new');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', statusFilter: 'not-paid' }).statusFilter, 'all');
});

// 20. The saved button itself is labelled for a screen reader with
//     its name and what it runs, escaped like the title.
test('20 saved: main button carries an aria label', () => {
  const html = savedSearchFilterHtml([{ name: 'Fake <Round>', text: 'raja' }]);
  assert.ok(html.includes('aria-label="Run saved filter Fake &lt;Round&gt;: &quot;raja&quot;"'));
});
