// Quick Collect amount-entry JS batch: the typed-amount words, the
// entry-form quick chips and the one-screen quick row read the same
// rupees whichever keyboard typed them, and never fill a figure the
// input does not plainly name. Pattern-fake figures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amountInWords, amountInWordsLineText } from '../amount-in-words.js';
import {
  packagePriceForCustomer,
  resolveQuickAmount,
  packageChipLabel,
  dedupeQuickAmountChips,
} from '../quick-amount-buttons.js';
import {
  oneScreenQuickAmountFigures,
  oneScreenQuickAmountButtonsHtml,
} from '../one-screen-quick-amounts.js';

const CATALOGUE = [
  { id: '5mbps-200gb', label: '5Mbps / 200GB', price: 2000 },
  { id: '15mbps-unlimited', label: '15Mbps Unlimited', price: 3000 },
];

// ---- amount in words: typed digit shapes ----

test('words: Urdu, Arabic-Indic, full-width and mixed digits read as rupees', () => {
  assert.equal(amountInWords('۱۵۰۰'), 'One thousand five hundred');
  assert.equal(amountInWords('١٥٠٠'), 'One thousand five hundred');
  assert.equal(amountInWords('１５００'), 'One thousand five hundred');
  assert.equal(amountInWords('15۰۰'), 'One thousand five hundred');
  assert.equal(amountInWords('۰'), 'Zero');
  assert.equal(amountInWordsLineText('۱۵۰۰۰'), 'Fifteen thousand');
});

test('words: the Urdu decimal separator and a leading dot read as paisa', () => {
  assert.equal(amountInWords('1500٫50'), 'One thousand five hundred and fifty paisa');
  assert.equal(amountInWords('۱۵۰۰٫۵'), 'One thousand five hundred and fifty paisa');
  assert.equal(amountInWords('.5'), 'Zero and fifty paisa');
  assert.equal(amountInWords('.'), '');
});

test('words: invisible paste characters name nothing and are dropped', () => {
  assert.equal(amountInWords('​1500'), 'One thousand five hundred');
  assert.equal(amountInWords('۱۵‌۰۰'), 'One thousand five hundred');
});

test('words: grouped figures stay rejected exactly as pinned before', () => {
  assert.equal(amountInWords('1,500'), '');
  assert.equal(amountInWords('15 000'), '');
  assert.equal(amountInWords('-5'), '');
});

// ---- quick amount buttons: strict plain figures ----

test('package price: an Urdu-digit selling amount is the price', () => {
  const customer = { monthlySellingAmount: '۲۵۰۰', packageSpeed: '5Mbps / 200GB' };
  assert.equal(packagePriceForCustomer(customer, CATALOGUE), 2500);
  assert.equal(packageChipLabel('۱۵۰۰'), 'Package (Rs 1,500)');
});

test('package price: Urdu digits and separator variants match the catalogue', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: '۵Mbps / ۲۰۰GB' }, CATALOGUE), 2000);
  assert.equal(packagePriceForCustomer({ packageSpeed: '5 Mbps – 200 GB' }, CATALOGUE), 2000);
  assert.equal(packagePriceForCustomer({ packageSpeed: '5 Mbps, 200GB' }, CATALOGUE), 2000);
  assert.equal(packagePriceForCustomer({ packageSpeed: '5 Mbps - 200 GB' }, CATALOGUE), 2000);
  assert.equal(packagePriceForCustomer({ packageSpeed: '9Mbps / 999GB' }, CATALOGUE), null);
});

test('package price: object shapes are never a price and never throw', () => {
  const base = { packageSpeed: '5Mbps / 200GB' };
  assert.equal(packagePriceForCustomer({ ...base, monthlySellingAmount: [2500] }, CATALOGUE), 2000);
  assert.equal(packagePriceForCustomer({ ...base, monthlySellingAmount: Symbol('x') }, CATALOGUE), 2000);
  assert.equal(packagePriceForCustomer({ ...base, monthlySellingAmount: { valueOf: () => 2500 } }, CATALOGUE), 2000);
  assert.equal(
    packagePriceForCustomer(base, [{ label: '5Mbps / 200GB', price: [2000] }]),
    null,
  );
});

test('resolve: only a plain typed figure fills, in any digit shape', () => {
  assert.equal(resolveQuickAmount('۵۰۰', {}), 500);
  assert.equal(resolveQuickAmount(500, {}), 500);
  assert.equal(resolveQuickAmount('FULL', { fullDues: 9000 }), 9000);
  assert.equal(resolveQuickAmount('Package', { packagePrice: 2000 }), 2000);
  assert.equal(resolveQuickAmount('0x10', {}), null);
  assert.equal(resolveQuickAmount('1e3', {}), null);
  assert.equal(resolveQuickAmount('+500', {}), null);
  assert.equal(resolveQuickAmount('500abc', {}), null);
  assert.equal(resolveQuickAmount('full', { fullDues: [9000] }), null);
  assert.equal(resolveQuickAmount('full', { fullDues: Symbol('x') }), null);
  assert.equal(resolveQuickAmount('full', null), null);
});

test('dedupe: a string chip value dedupes against the numeric chip', () => {
  const chips = [
    { label: 'Full dues', value: 1000 },
    { label: 'Package', value: '1000' },
    { label: 'Urdu', value: '۱۰۰۰' },
    { label: '500', value: 500 },
    { label: 'Unknown', value: null },
  ];
  assert.deepEqual(
    dedupeQuickAmountChips(chips).map((chip) => chip.label),
    ['Full dues', '500', 'Unknown'],
  );
  const fractional = [
    { label: 'A', value: 1000.5 },
    { label: 'B', value: '1000.50' },
  ];
  assert.deepEqual(dedupeQuickAmountChips(fractional).map((chip) => chip.label), ['A']);
});

// ---- one-screen quick row ----

test('one-screen figures: Urdu strings read, object shapes never fill', () => {
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: '۳۰۰۰', packagePrice: '۲۰۰۰' }),
    { full: 3000, half: 1500, package: 2000 },
  );
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: [3000], packagePrice: 2000 }),
    { full: null, half: null, package: 2000 },
  );
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: Symbol('x') }),
    { full: null, half: null, package: null },
  );
});

test('one-screen figures: half of one rupee is not the full dues', () => {
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: 1 }),
    { full: 1, half: null, package: null },
  );
  assert.equal(oneScreenQuickAmountFigures({ fullDues: 3 }).half, 2);
  assert.equal(oneScreenQuickAmountFigures({ fullDues: 2 }).half, 1);
});

test('one-screen html: carried amounts are plain digits, never exponent text', () => {
  const html = oneScreenQuickAmountButtonsHtml({ full: 1e21 });
  assert.ok(html.includes('data-qab-amount="1000000000000000000000"'));
  assert.ok(!html.includes('1e+21'));
  const wrapped = oneScreenQuickAmountButtonsHtml({ full: [3000] });
  assert.ok(!wrapped.includes('data-qab-amount'));
  assert.ok(wrapped.includes('>Full dues</button>'));
});
