// Customers card-style/completion/freshness re-audit 2 pins (20 fixes).
// Dummy/pattern-fake data only; stored IDs/dates are never rewritten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { customerIdPillClass, healthScoreBandClass } from '../customer-card-style.js';
import { isProfileFieldFilled, countProfileCompletion, profileCompletionBar } from '../profile-completion.js';
import { latestFieldChangeDateForCustomer, profileFreshnessStampText, profileFreshnessStampHtml } from '../profile-freshness-stamp.js';
const VS = '\uFE0F';
test('card: variation-selector and bidi-isolate marks fold away', () => {
  assert.equal(customerIdPillClass(`10${VS}2`), customerIdPillClass(102));
  assert.equal(healthScoreBandClass(`70${VS}%`), 'health-score-high');
  assert.equal(customerIdPillClass('\u2066102\u2069'), customerIdPillClass(102));
});
test('card: ID/No label prefix names the same customer', () => {
  assert.equal(customerIdPillClass('ID: 102'), customerIdPillClass(102));
  assert.equal(customerIdPillClass('No. 102'), customerIdPillClass(102));
});
test('card: fullwidth hash/plus/slash spellings fold', () => {
  assert.equal(customerIdPillClass('\uFF03102'), customerIdPillClass(102));
  assert.equal(customerIdPillClass('\uFF0B102'), customerIdPillClass(102));
  assert.equal(healthScoreBandClass('70\uFF0F100'), 'health-score-high');
});
test('card: NBSP-grouped number names the same figure', () => {
  assert.equal(customerIdPillClass('1\u00A0234'), customerIdPillClass(1234));
  assert.equal(customerIdPillClass('1\u202F234'), customerIdPillClass(1234));
});
test('card: hash-plus id names the same customer', () => {
  assert.equal(customerIdPillClass('#+102'), customerIdPillClass(102));
});
test('card: out-of-100 score bands', () => {
  assert.equal(healthScoreBandClass('70 out of 100'), 'health-score-high');
});
test('completion: compound placeholder is unfilled, real compound filled', () => {
  assert.equal(isProfileFieldFilled('n/a - unknown'), false);
  assert.equal(isProfileFieldFilled('unknown / tbd'), false);
  assert.equal(isProfileFieldFilled('نامعلوم - کوئی نہیں'), false);
  assert.equal(isProfileFieldFilled('not recorded'), false);
  assert.equal(isProfileFieldFilled('Dummy - Staff'), true);
});
test('completion: dashed/bracketed placeholder is unfilled', () => {
  assert.equal(isProfileFieldFilled('---'), false);
  assert.equal(isProfileFieldFilled('[unknown]'), false);
  assert.equal(isProfileFieldFilled('(not set)'), false);
});
test('completion: bar variation-selector/word-joiner counts read', () => {
  assert.equal(profileCompletionBar(`3${VS}4`, '68').percent, 50);
  assert.equal(profileCompletionBar('3\u20604', '68').percent, 50);
});
test('completion: bar leading-zero counts read as figures', () => {
  assert.equal(profileCompletionBar('034', '068').percent, 50);
});
test('completion: bar Arabic-decimal count reads as a figure', () => {
  assert.equal(profileCompletionBar('34\u066B0', '68').percent, 50);
});
test('completion: throwing array entry never crashes the counter', () => {
  const a = ['x']; Object.defineProperty(a, '0', { get() { throw new Error('x'); } });
  assert.ok(countProfileCompletion({ name: a }).total > 0);
});
test('freshness: variation-selector/word-joiner date, id and label clean', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: `2026-12-2${VS}0` }], 5), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '2026-12-\u206020' }], 5), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: `10${VS}2`, date: '2026-12-20' }], 102), '2026-12-20');
  assert.equal(profileFreshnessStampText({ date: '2026-12-20' }, { checkedOn: `Checked${VS} on {date}.` }), 'Checked on 2026-12-20.');
});
test('freshness: month-name dates read as the ISO day, impossible rejected', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '20 Dec 2026' }], 5), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '20.Dec.2026' }], 5), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: 'Dec 20, 2026' }], 5), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '31 Feb 2026' }], 5), '');
});
test('freshness: compound placeholder id never matches', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 'n/a - unknown', date: '2026-12-20' }], 'n/a - unknown'), '');
});
test('freshness: zero id never matches', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 0, date: '2026-12-20' }], 0), '');
});
test('freshness: ID label id matches the same customer', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 'ID: 102', date: '2026-12-20' }], 102), '2026-12-20');
});
test('freshness: impossible seconds is no date', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '2026-12-20T12:00:99' }], 5), '');
});
test('freshness: throwing label/date getters fall back safely', () => {
  const t = {}; Object.defineProperty(t, 'heading', { get() { throw new Error('x'); } });
  assert.equal(profileFreshnessStampText({ date: '2026-12-20' }, t), 'Checked on 2026-12-20.');
  const f = {}; Object.defineProperty(f, 'date', { get() { throw new Error('x'); } });
  assert.equal(profileFreshnessStampText(f), 'Not checked yet.');
});
test('freshness: compound placeholder label/formatter falls back', () => {
  assert.equal(profileFreshnessStampText({ date: '2026-12-20' }, null, () => 'n/a - unknown'), 'Checked on 2026-12-20.');
  assert.ok(profileFreshnessStampHtml({ id: 5 }, [], [], { heading: 'unknown - n/a' }).includes('<h4>Profile freshness</h4>'));
});
