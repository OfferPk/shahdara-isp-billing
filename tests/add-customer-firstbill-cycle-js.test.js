// Add Customer first-bill / billing-cycle / known-as JS batch.
// Pattern-fake data only — no real customer name, id, amount or date.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirstBillPreview, previewFromCustomer, normalizeFirstPeriodMode,
  firstBillPreviewSummaryText, firstBillPreviewHtml,
  recordFirstBillPreviewShown, findFirstBillPreviewShown,
  firstBillPreviewShownText,
} from '../first-bill-preview.js';
import {
  normalizeBillingDueDay, normalizeBillingCycleChoice,
  normalizeBillingCycleChoices, findBillingCycleChoice,
  upsertBillingCycleChoice, removeBillingCycleChoice,
  isValidBillingCycleDate, isValidBillingCycleMonth,
  daysInBillingMonth, dueDateForBillMonth, dueDateForBill,
  billingCycleChoiceSummaryText, billingCycleChoiceHtml,
} from '../billing-cycle-choice.js';
import {
  knownAsNameFor, knownAsLabelKeyFor, hasKnownAsName,
  KNOWN_AS_FATHER_LABEL_KEY, KNOWN_AS_ALIAS_LABEL_KEY,
} from '../known-as-name.js';

test('1 first-bill money: Urdu digits, commas and Rs prefix are the same figure', () => {
  const p = buildFirstBillPreview({
    customerName: 'Fake Customer', monthlyAmount: '۱۵۰۰',
    connectionFee: 'Rs 5,000', securityDeposit: '۱٬۰۰۰'.replace('٬', ','),
    startDate: '2026-01-01',
  });
  assert.equal(p.status, 'ready');
  assert.equal(p.monthlyAmount, 1500);
  assert.equal(p.totalDue, 7500);
});

test('2 first-bill money: hex, boolean, array and exponent forms are not money', () => {
  for (const bad of ['0x5dc', true, [1500], '1.5e3', { amount: 1500 }]) {
    const p = buildFirstBillPreview({ monthlyAmount: bad, startDate: '2026-01-01' });
    assert.equal(p.monthlyAmount, null, JSON.stringify(bad));
    assert.equal(p.status, 'incomplete');
  }
});

test('3 first-bill start date: Urdu digits and slash form normalise to ISO', () => {
  const p = buildFirstBillPreview({ monthlyAmount: 1500, startDate: '۲۰۲۶/۰۱/۱۶' });
  assert.equal(p.startDate, '2026-01-16');
  assert.equal(p.firstPeriodMode, 'prorata');
  assert.equal(p.chargedDays, 16);
});

test('4 first-bill start date: year 0000 / pre-2000 is a typing slip, not ready', () => {
  for (const bad of ['0000-01-01', '1999-01-01']) {
    const p = buildFirstBillPreview({ monthlyAmount: 1500, startDate: bad });
    assert.equal(p.startDate, null, bad);
    assert.equal(p.totalDue, null);
  }
});

test('5 first-bill name: numeric name kept, bidi/zero-width stripped, spaces collapsed', () => {
  assert.equal(buildFirstBillPreview({
    customerName: 12345, monthlyAmount: 1500, startDate: '2026-01-01',
  }).customerName, '12345');
  assert.equal(buildFirstBillPreview({
    customerName: 'Fake\u202Eevil\u200B  Name', monthlyAmount: 1500, startDate: '2026-01-01',
  }).customerName, 'Fakeevil Name');
});

test('6 first-bill free connection: imported string flag waives, "false" does not', () => {
  const base = { monthlyAmount: 1500, connectionFee: 5000, startDate: '2026-01-01' };
  assert.equal(buildFirstBillPreview({ ...base, isFreeConnection: 'true' }).installationFee, 0);
  assert.equal(buildFirstBillPreview({ ...base, isFreeConnection: 'ہاں' }).installationFeeWaived, true);
  assert.equal(buildFirstBillPreview({ ...base, isFreeConnection: 'false' }).installationFee, 5000);
});

test('7 first-bill summary/html: partial preview never leaks {placeholders} or throws', () => {
  const summary = firstBillPreviewSummaryText({ status: 'ready', customerName: 'Fake' });
  assert.ok(!summary.includes('{'), summary);
  assert.ok(summary.includes('incomplete'));
  const html = firstBillPreviewHtml({ status: 'ready' });
  assert.ok(html.includes('Total due'));
  assert.ok(!html.includes('undefined'));
});

test('8 preview-shown: numeric id and Urdu date record once, shown text guards', () => {
  let list = recordFirstBillPreviewShown([], 123, '2026-01-02');
  list = recordFirstBillPreviewShown(list, '۱۲۳', '۲۰۲۶-۰۱-۰۳');
  assert.equal(list.length, 1);
  assert.deepEqual(findFirstBillPreviewShown(list, 123),
    { customerId: '123', shownAt: '2026-01-03' });
  assert.equal(firstBillPreviewShownText({}), 'First-bill preview not shown yet');
  assert.equal(firstBillPreviewShownText({ shownAt: '۲۰۲۶-۰۱-۰۳' }),
    'First-bill preview shown on 2026-01-03');
});

test('9 first-period mode aliases: pro-rata / full month resolve, junk stays auto', () => {
  assert.equal(normalizeFirstPeriodMode('pro-rata'), 'prorata');
  assert.equal(normalizeFirstPeriodMode('full month'), 'full');
  assert.equal(normalizeFirstPeriodMode(' FULL '), 'full');
  assert.equal(normalizeFirstPeriodMode('garbage'), 'auto');
});

test('10 previewFromCustomer: blank fields fall back instead of blocking the preview', () => {
  const p = previewFromCustomer({
    name: 'Fake Customer', monthlySellingAmount: '', monthlyAmount: 1500,
    connectionDate: '2026-01-01',
  }, { startDate: '' });
  assert.equal(p.status, 'ready');
  assert.equal(p.totalDue, 1500);
});

test('11 due day: Urdu digits and ordinal suffix accepted, hex/fraction rejected', () => {
  assert.equal(normalizeBillingDueDay('۱۵'), 15);
  assert.equal(normalizeBillingDueDay('15th'), 15);
  assert.equal(normalizeBillingDueDay('0xf'), null);
  assert.equal(normalizeBillingDueDay('15.0'), null);
  assert.equal(normalizeBillingDueDay(true), null);
});

test('12 cycle record: numeric id, Urdu change date and bidi note normalise', () => {
  assert.deepEqual(normalizeBillingCycleChoice({
    customerId: 123, dueDay: '۱۵', changedAt: '۲۰۲۶-۰۱-۰۲', note: 'a\u202Eb  c',
  }), { customerId: '123', dueDay: 15, changedAt: '2026-01-02', note: 'ab c' });
});

test('13 cycle list: re-typed id in another case is one record, find/remove fold', () => {
  const list = normalizeBillingCycleChoices([
    { customerId: 'C-1', dueDay: 5 }, { customerId: ' c-1 ', dueDay: 15 },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].dueDay, 15);
  assert.equal(findBillingCycleChoice(list, 'C-1').dueDay, 15);
  assert.equal(upsertBillingCycleChoice(list, { customerId: 'C-1', dueDay: 10 }).length, 1);
  assert.equal(removeBillingCycleChoice(list, 'C-1').length, 0);
});

test('14 cycle month: Urdu month works, year 0000 month refused, due date ASCII', () => {
  assert.equal(isValidBillingCycleMonth('۲۰۲۶-۰۲'), true);
  assert.equal(isValidBillingCycleMonth('0000-02'), false);
  assert.equal(daysInBillingMonth('0000-02'), null);
  assert.equal(dueDateForBillMonth({ customerId: 'x', dueDay: 31 }, '۲۰۲۶-۰۲'), '2026-02-28');
});

test('15 cycle date: Urdu/trimmed date valid, pre-2000 refused', () => {
  assert.equal(isValidBillingCycleDate('۲۰۲۶-۰۱-۰۲'), true);
  assert.equal(isValidBillingCycleDate(' 2026-01-02 '), true);
  assert.equal(isValidBillingCycleDate('0000-01-01'), false);
  assert.equal(isValidBillingCycleDate('2026-02-30'), false);
});

test('16 dueDateForBill: Urdu month/existing/choice resolve to one ASCII due date', () => {
  assert.equal(dueDateForBill({
    choice: { customerId: 'x', dueDay: '۱۵', changedAt: '2026-01-01' },
    month: '۲۰۲۶-۰۲', existingDueDate: '۲۰۲۶-۰۲-۰۵',
  }), '2026-02-15');
  assert.equal(dueDateForBill(null), null);
});

test('17 labels: null/blank label values fall back to defaults in both modules', () => {
  const summary = billingCycleChoiceSummaryText(
    { customerId: 'x', dueDay: 15 }, { dueOn: null, day: '' });
  assert.ok(summary.includes('Due on the 15th'), summary);
  assert.ok(billingCycleChoiceHtml(null, { noChoice: null }).includes('5th'));
  assert.equal(firstBillPreviewSummaryText(null, { noPreview: null }),
    'No first-bill preview');
});

test('18 known-as father: numeric/zero-width father falls back to nickname, bidi stripped', () => {
  assert.equal(knownAsNameFor({ fatherOrReferenceName: 12345, searchAliases: ['Fake Nick'] }),
    'Fake Nick');
  assert.equal(knownAsNameFor({ fatherOrReferenceName: '\u200B\u202E', searchAliases: ['Fake Nick'] }),
    'Fake Nick');
  assert.equal(knownAsNameFor({ fatherOrReferenceName: 'Fake\u202E  Father' }), 'Fake Father');
});

test('19 known-as aliases: numeric entries skipped, semicolon/Urdu-comma split', () => {
  assert.equal(knownAsNameFor({ searchAliases: [123, '\u200B', 'Fake Nick'] }), 'Fake Nick');
  assert.equal(knownAsNameFor({ searchAliases: ';Fake Nick;Other' }), 'Fake Nick');
  assert.equal(knownAsNameFor({ searchAliases: '،Fake Nick،Other' }), 'Fake Nick');
});

test('20 known-as cap is surrogate-safe and label key matches the shown name', () => {
  const capped = knownAsNameFor({ searchAliases: [`${'x'.repeat(39)}😀y`] });
  assert.ok(capped.endsWith('😀'), capped);
  assert.ok(!/[\uD800-\uDBFF]$/.test(capped));
  const zw = { fatherOrReferenceName: '\u200B', searchAliases: ['Fake Nick'] };
  assert.equal(knownAsNameFor(zw), 'Fake Nick');
  assert.equal(knownAsLabelKeyFor(zw), KNOWN_AS_ALIAS_LABEL_KEY);
  assert.equal(knownAsLabelKeyFor({ fatherOrReferenceName: 'Fake Father' }),
    KNOWN_AS_FATHER_LABEL_KEY);
  assert.equal(hasKnownAsName({ fatherOrReferenceName: 12345 }), false);
});
