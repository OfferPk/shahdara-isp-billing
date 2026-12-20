// Customers card-style/completion/freshness re-audit pins (20 fixes).
// Dummy/pattern-fake data only; stored IDs are never rewritten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { customerIdPillClass, healthScoreBandClass } from '../customer-card-style.js';
import { isProfileFieldFilled, countProfileCompletion, countProfileCompletionFromControls, profileCompletionBar } from '../profile-completion.js';
import { latestFieldChangeDateForCustomer, profileFreshnessStampHtml } from '../profile-freshness-stamp.js';

test('card: invisible marks inside a copied number fold away', () => {
  assert.equal(customerIdPillClass('1\u06402'), customerIdPillClass(12));
  assert.equal(customerIdPillClass('1\u00AD2'), customerIdPillClass(12));
  assert.equal(customerIdPillClass('\u061C12'), customerIdPillClass(12));
});
test('card: Arabic thousands separator groups like a comma', () => {
  assert.equal(customerIdPillClass('1\u066C234'), customerIdPillClass(1234));
});
test('card: hash-prefixed id names the same customer', () => {
  assert.equal(customerIdPillClass('#102'), customerIdPillClass(102));
});
test('card: trailing-dot id names the same customer', () => {
  assert.equal(customerIdPillClass('102.'), customerIdPillClass(102));
});
test('card: space-grouped number names the same figure', () => {
  assert.equal(customerIdPillClass('1 234'), customerIdPillClass(1234));
});
test('card: fullwidth percent score bands', () => {
  assert.equal(healthScoreBandClass('70\uFF05'), 'health-score-high');
});
test('card: slash-100 score bands', () => {
  assert.equal(healthScoreBandClass('70/100'), 'health-score-high');
});
test('card: Arabic percent prefix score bands', () => {
  assert.equal(healthScoreBandClass('\u066A70'), 'health-score-high');
});
test('completion: punctuated placeholders are unfilled', () => {
  assert.equal(isProfileFieldFilled('unknown!'), false);
  assert.equal(isProfileFieldFilled('???'), false);
  assert.equal(isProfileFieldFilled('نامعلوم\u06D4'), false);
});
test('completion: nil/none/n.a. placeholders are unfilled', () => {
  assert.equal(isProfileFieldFilled('nil'), false);
  assert.equal(isProfileFieldFilled('none'), false);
  assert.equal(isProfileFieldFilled('n.a.'), false);
});
test('completion: throwing record getter never crashes the counter', () => {
  const evil = {}; Object.defineProperty(evil, 'name', { get() { throw new Error('x'); } });
  assert.ok(countProfileCompletion(evil).total > 0);
});
test('completion: throwing control getter never crashes the form counter', () => {
  const ctl = { type: 'text', value: 'x' };
  Object.defineProperty(ctl, 'id', { get() { throw new Error('x'); } });
  assert.ok(countProfileCompletionFromControls([ctl]).total > 0);
});
test('completion: bar plus and trailing-dot counts read as figures', () => {
  assert.equal(profileCompletionBar('+34', '68').percent, 50);
  assert.equal(profileCompletionBar('34.', '68').percent, 50);
});
test('completion: bar Arabic-thousands and tatweel counts read as figures', () => {
  assert.equal(profileCompletionBar('1\u066C000', '2\u066C000').percent, 50);
  assert.equal(profileCompletionBar('3\u06404', '68').percent, 50);
});
test('freshness: slash and dot dates read as the ISO day', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '2026/12/20' }], 5), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '2026.12.20' }], 5), '2026-12-20');
});
test('freshness: tatweel inside a stored date folds away', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '2026-12-2\u06400' }], 5), '2026-12-20');
});
test('freshness: absurd year is no date', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '9999-12-20' }], 5), '');
});
test('freshness: hash and dot-zero ids match the same customer', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: '#102', date: '2026-12-20' }], 102), '2026-12-20');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: '102.0', date: '2026-12-20' }], 102), '2026-12-20');
});
test('freshness: impossible time is no date', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 5, date: '2026-12-20T25:99' }], 5), '');
});
test('freshness: throwing getters never crash the stamp', () => {
  const entry = { date: '2026-12-20' };
  Object.defineProperty(entry, 'customerId', { get() { throw new Error('x'); } });
  assert.equal(latestFieldChangeDateForCustomer([entry, { customerId: 5, date: '2026-12-19' }], 5), '2026-12-19');
  const cust = {}; Object.defineProperty(cust, 'id', { get() { throw new Error('x'); } });
  assert.equal(profileFreshnessStampHtml(cust, [], []), '');
});
