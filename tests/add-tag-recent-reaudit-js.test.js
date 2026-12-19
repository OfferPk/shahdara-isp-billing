import test from 'node:test';
import assert from 'node:assert/strict';
import { firstMonthWaiverOf, monthLabel, taggedCustomersForMonth, applyTagBatch, FIRST_MONTH_WAIVER_REASON_DEFAULT } from '../new-customer-tag.js';
import { tagRowHtml } from '../new-customer-tag-sheet.js';
import { normalizeRecentlyViewed, recentlyViewedRows, recentlyViewedEntry } from '../recently-viewed-customers.js';

const tagged = (extra = {}) => ({ customers: [{ id: 'c1', name: 'Pattern A', phone: '03001112223', mohalla: 'Pattern Area', bills: [{ month: '2026-11', firstMonthWaivedAmount: 1500 }], ...extra }] });

test('1 fullwidth waiver amount folds', () => assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: '１５００' }).amount, 1500));
test('2 currency waiver amount parses', () => assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: 'Rs 1,500' }).amount, 1500));
test('3 grouped-space waiver amount parses', () => assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: '1 500' }).amount, 1500));
test('4 placeholder waiver reason reads as default', () => assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: 1500, firstMonthWaivedReason: 'unknown' }).reason, FIRST_MONTH_WAIVER_REASON_DEFAULT));
test('5 fullwidth month label folds', () => assert.equal(monthLabel('２０２６-１１'), 'Nov 2026'));
test('6 year 0000 month label is null', () => assert.equal(monthLabel('0000-01'), null));
test('7 archived/deleted string spellings leave tagged view', () => {
  assert.equal(taggedCustomersForMonth(tagged({ archived: 'true' }), '2026-11').length, 0);
  assert.equal(taggedCustomersForMonth(tagged({ deleted: 'yes' }), '2026-11').length, 0);
});
test('8 placeholder identity blanks in tagged view', () => {
  const row = taggedCustomersForMonth({ customers: [{ id: 'c1', name: 'unknown', phone: '0300-0000000', mohalla: 'unknown', bills: [{ month: '2026-11', firstMonthWaivedAmount: 1500 }] }] }, '2026-11')[0];
  assert.deepEqual([row.name, row.phone, row.area], ['', '', '']);
});
test('9 non-array customers gives a clean tag error', () => assert.throws(() => applyTagBatch({ customers: {} }, ['c1']), /Customer list is not available/));
test('10 fullwidth tagged month folds', () => assert.equal(taggedCustomersForMonth(tagged(), '２０２６-１１').length, 1));
test('11 sheet currency amount displays', () => assert.match(tagRowHtml({ customerId: 'c1', name: 'Pattern A', canTag: true, waivedAmount: 'Rs 1,500', targetMonth: '2026-11' }), /PKR 1,500/));
test('12 sheet canTag string false is untaggable', () => {
  const html = tagRowHtml({ customerId: 'c1', name: 'Pattern A', canTag: 'false', waivedAmount: 1500, targetMonth: '2026-11' });
  assert.match(html, /disabled/); assert.match(html, /PKR 0/); assert.doesNotMatch(html, /PKR 1,500/);
});
test('13 sheet selected/isNew string false stay off', () => {
  const html = tagRowHtml({ customerId: 'c1', name: 'Pattern A', canTag: true, selected: 'false', isNewThisMonth: 'false', waivedAmount: 1500, targetMonth: '2026-11' });
  assert.doesNotMatch(html, /checked/); assert.doesNotMatch(html, /New this month/);
});
test('14 sheet unsafe huge amount displays PKR 0', () => assert.match(tagRowHtml({ customerId: 'c1', name: 'Pattern A', canTag: true, waivedAmount: '99999999999999999999', targetMonth: '2026-11' }), /PKR 0 → PKR 0/));
test('15 sheet placeholder phone drops from meta', () => assert.doesNotMatch(tagRowHtml({ customerId: 'c1', name: 'Pattern A', phone: '0300-0000000', area: 'Pattern Area', canTag: true, waivedAmount: 1500, targetMonth: '2026-11' }), /0300-0000000/));
test('16 recently-viewed placeholder name/mohalla blank', () => {
  const e = normalizeRecentlyViewed({ id: 'c1', name: 'unknown', mohalla: 'unknown', duesCents: 100 });
  assert.deepEqual([e.name, e.mohalla], ['', 'Unassigned']);
});
test('17 recently-viewed placeholder mohalla falls back to area', () => assert.equal(normalizeRecentlyViewed({ id: 'c1', name: 'Pattern A', mohalla: 'unknown', area: 'Pattern Area' }).mohalla, 'Pattern Area'));
test('18 recently-viewed Feb 30 viewedAt blanks', () => assert.equal(normalizeRecentlyViewed({ id: 'c1', name: 'Pattern A', viewedAt: '2026-02-30T00:00:00Z' }).viewedAt, ''));
test('19 recently-viewed zero/negative id is null', () => {
  assert.equal(normalizeRecentlyViewed({ id: 0, name: 'A' }), null);
  assert.equal(normalizeRecentlyViewed({ id: -5, name: 'B' }), null);
});
test('20 deleted/archived string spellings excluded', () => {
  assert.equal(recentlyViewedRows([{ id: 'c1', name: 'Pattern A' }], [{ id: 'c1', name: 'Pattern A', deleted: 'true' }], {}).length, 0);
  assert.equal(recentlyViewedEntry({ id: 'c1', name: 'Pattern A', archived: 'true' }, 100, '2026-11-01T00:00:00Z'), null);
});
