// Customers list saved/recent search JS batch — 16 verified fixes.
// Fixtures are pattern-fake only: invented names, seed ids, and
// round amounts; never a real customer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSavedSearchFilter,
  savedSearchFilterKey,
  removeSavedSearchFilter,
  savedSearchFilterHtml,
} from '../saved-search-filters.js';
import {
  normalizeRecentSearch,
  normalizeRecentSearchList,
  recentSearchKey,
  recentSearchHtml,
} from '../recent-searches.js';
import {
  searchResultLastPaymentDate,
  searchResultEnrichment,
  searchResultEnrichmentHtml,
} from '../search-result-enrichment.js';

const cust = (payments) => ({ id: 'seed-1', bills: [{ month: '2026-11', payments }] });

// 1. An invisible-only saved name, or invisible text behind a name,
//    is not a filter worth a button.
test('1 saved: invisible-only name or backing drops out', () => {
  assert.equal(normalizeSavedSearchFilter({ name: '\u200b\u202e\u2060', text: 'raja' }), null);
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake Round', mohalla: '\u200b\u202e' }), null);
});

// 2. Whitespace runs, newlines, and direction marks inside a saved
//    name collapse to one plain name, so one filter is one button.
test('2 saved: name whitespace and bidi marks collapse', () => {
  assert.equal(
    savedSearchFilterKey({ name: 'Overdue  Shahdara', text: 'x' }),
    savedSearchFilterKey({ name: 'Overdue Shahdara', text: 'x' }));
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake\u202eForged', text: 'x' }).name, 'FakeForged');
  assert.ok(!savedSearchFilterHtml([{ name: 'Fake', mohalla: 'A\nB' }]).includes('A\nB'));
});

// 3. Urdu digits in saved search text fold to ASCII.
test('3 saved: Urdu-digit text folds to ASCII', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: '۰۳۰۰' }).text, '0300');
});

// 4. A stored spelling of a known saved filter folds to that
//    filter instead of silently widening to the full list.
test('4 saved: filter spellings fold, unknown stays all', () => {
  for (const v of ['paid_up', 'paid up', 'ｐａｉｄ-ｕｐ', 'paidup']) {
    assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: v }).customerStatus, 'paid-up');
  }
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: 'over due' }).customerStatus, 'overdue');
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x', customerStatus: 'bogus' }).customerStatus, 'all');
});

// 5. The sixty-character name cap never splits a character in half
//    or leaves a dangling space.
test('5 saved: name cap is character-safe', () => {
  const capped = normalizeSavedSearchFilter({ name: 'a'.repeat(59) + '\u{1F600}tail', text: 'x' }).name;
  assert.equal(capped, 'a'.repeat(59));
  assert.equal(normalizeSavedSearchFilter({ name: 'a'.repeat(59) + ' bcdef', text: 'x' }).name, 'a'.repeat(59));
});

// 6. Saved text and mohalla are capped, so a corrupt store cannot
//    bloat the list or the chip.
test('6 saved: text and mohalla caps', () => {
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', text: 'x'.repeat(5000) }).text.length, 120);
  assert.equal(normalizeSavedSearchFilter({ name: 'Fake', mohalla: 'm'.repeat(5000) }).mohalla.length, 80);
});

// 7. Removing by name uses the same cleaning, so spacing the
//    operator typed still finds the button.
test('7 saved: remove by loosely-spaced name', () => {
  assert.equal(removeSavedSearchFilter([{ name: 'Overdue Shahdara', text: 'x' }], 'Overdue  Shahdara').length, 0);
});

// 8. An invisible-only recent search is not remembered, and a
//    newline in the text cannot forge a second line.
test('8 recent: invisible-only drops, newline collapses', () => {
  assert.equal(normalizeRecentSearch({ text: '\u200b\ufeff' }), null);
  assert.equal(normalizeRecentSearch({ text: 'Fake\nForged' }).text, 'Fake Forged');
  assert.equal(normalizeRecentSearch({ text: 'x', mohalla: 'Fake\u00a0Mohalla' }).mohalla, 'Fake Mohalla');
  assert.ok(!recentSearchHtml([{ text: 'A\nB' }]).includes('A\nB'));
});

// 9. Urdu digits in a recent search fold to ASCII, so the same
//    phone search typed either way is one entry.
test('9 recent: Urdu-digit text folds and dedupes', () => {
  assert.equal(normalizeRecentSearch({ text: '۰۳۰۰۱۲۳' }).text, '0300123');
  assert.equal(recentSearchKey({ text: '۰۳۰۰' }), recentSearchKey({ text: '0300' }));
});

// 10. A stored spelling of a known recent filter folds to that
//     filter instead of silently widening to the full list.
test('10 recent: filter spellings fold, unknown stays all', () => {
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'pending-dues' }).statusFilter, 'pending');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'partial-paid' }).statusFilter, 'partial');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'settled' }).statusFilter, 'paid');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'ｐａｉｄ' }).statusFilter, 'paid');
  assert.equal(normalizeRecentSearch({ text: 'x', statusFilter: 'bogus' }).statusFilter, 'all');
});

// 11. The recent-search key is a tuple: text or a mohalla carrying
//     the old separator cannot spell another search's key.
test('11 recent: key cannot collide across fields', () => {
  const a = { text: 'a|pending|all|x', statusFilter: 'all', customerStatus: 'all', mohalla: '' };
  const b = { text: 'a', statusFilter: 'pending', customerStatus: 'all', mohalla: 'x|all|all|' };
  assert.notEqual(recentSearchKey(a), recentSearchKey(b));
  assert.equal(normalizeRecentSearchList([a, b]).length, 2);
});

// 12. Recent text and mohalla are capped like the saved list.
test('12 recent: text and mohalla caps', () => {
  assert.equal(normalizeRecentSearch({ text: 'x'.repeat(5000) }).text.length, 120);
  assert.equal(normalizeRecentSearch({ text: 'x', mohalla: 'm'.repeat(5000) }).mohalla.length, 80);
});

// 13. A taken-back payment is never the last payment, however the
//     record spells it.
test('13 enrichment: voided/deleted spellings skip', () => {
  for (const p of [
    { date: '2026-11-05', amount: 500, voided: 'true' },
    { date: '2026-11-05', amount: 500, voided: 1 },
    { date: '2026-11-05', amount: 500, status: 'voided' },
    { date: '2026-11-05', amount: 500, deleted: true },
  ]) assert.equal(searchResultLastPaymentDate(cust([p])), null);
});

// 14. Only plain money qualifies: a flag, a list, or a hex spelling
//     is not an amount; grouped and Urdu-digit amounts are.
test('14 enrichment: amount shapes', () => {
  for (const amount of [true, [500], '0x10', 'Infinity']) {
    assert.equal(searchResultLastPaymentDate(cust([{ date: '2026-11-05', amount }])), null);
  }
  assert.equal(searchResultLastPaymentDate(cust([{ date: '2026-11-05', amount: '۵۰۰' }])), '2026-11-05');
  assert.equal(searchResultLastPaymentDate(cust([{ date: '2026-11-05', amount: '1,000' }])), '2026-11-05');
});

// 15. The payment day folds from Urdu digits, slashes, or a stamp,
//     still held to the strict calendar; a future-dated payment
//     is not the last payment yet.
test('15 enrichment: date shapes and future guard', () => {
  assert.equal(searchResultLastPaymentDate(cust([{ date: '۲۰۲۶-۱۱-۰۵', amount: 500 }])), '2026-11-05');
  assert.equal(searchResultLastPaymentDate(cust([{ date: '2026/11/05', amount: 500 }])), '2026-11-05');
  assert.equal(searchResultLastPaymentDate(cust([{ date: '2026-11-05T10:00:00', amount: 500 }])), '2026-11-05');
  assert.equal(searchResultLastPaymentDate(cust([{ date: '2026-02-30', amount: 500 }])), null);
  const enriched = searchResultEnrichment(
    cust([{ date: '2027-01-05', amount: 500 }, { date: '2026-11-05', amount: 500 }]),
    { referenceDate: '2026-12-19' });
  assert.equal(enriched.lastPaymentDate, '2026-11-05');
});

// 16. Only plain, distinct words reach the enrichment line; junk
//     labels leave no stray separator or forged line.
test('16 enrichment: label line cleans junk', () => {
  const html = searchResultEnrichmentHtml({
    statusLabels: ['Due', 'Due', 'Fake\nForged', 42, null, ''],
    lastPaymentDate: '2026-11-05',
  });
  assert.ok(html.includes('Due · Fake Forged'));
  assert.ok(!html.includes('42'));
  assert.equal(searchResultEnrichmentHtml({ statusLabels: [null, '  ', '\u200b'], lastPaymentDate: null }), '');
});
