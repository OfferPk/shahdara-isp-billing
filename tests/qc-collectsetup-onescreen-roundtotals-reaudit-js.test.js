// QC collect-setup / one-screen / round-totals re-audit batch (20 fixes):
// archived/voided spellings, placeholder and bidi text, duplicate ids,
// grouped Urdu/fullwidth money, strict cents, digit-folded dates, and
// forged totals must never be read as real collection figures.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { customersWithoutFee, generateBillsNow, assignPackage } from '../collect-setup.js';
import {
  quickCollectOneScreenCustomerOptions,
  quickCollectOneScreenMethodOptions,
  quickCollectOneScreenAmountCents,
  quickCollectOneScreenFormatAmount,
  quickCollectOneScreenDuesText,
  quickCollectOneScreenIsStrictDate,
  quickCollectOneScreenIsStrictMonth,
  quickCollectOneScreenDraft,
  quickCollectOneScreenComboboxChoices,
  quickCollectOneScreenComboboxFilter,
  quickCollectOneScreenMethodKind,
  quickCollectOneScreenResolveMethod,
} from '../quick-collect-one-screen.js';
import {
  isFiniteRoundInstant,
  roundStampMs,
  formatRoundTotalsAmount,
  quickCollectRoundTotals,
  quickCollectRoundTotalsText,
} from '../quick-collect-round-totals.js';

const cust = (o = {}) => ({ id: 'c1', name: 'Fake One', customerNumber: 1, bills: [], ...o });

// --- collect-setup (fixes 1-7) ---

test('1 collect-setup: archived/status variants out, string-false stays', () => {
  const rows = customersWithoutFee({ customers: [
    cust({ id: 'a', archived: 'true' }), cust({ id: 'b', archived: 1 }),
    cust({ id: 'c', status: 'Archived' }), cust({ id: 'd', archived: 'false' }),
    cust({ id: 'e', archived: 'no' }), cust({ id: 'f' }),
  ] });
  assert.deepEqual(rows.map((r) => r.id), ['d', 'e', 'f']);
});

test('2 collect-setup: duplicate/placeholder id-name once, bidi name clean', () => {
  const rows = customersWithoutFee({ customers: [
    cust({ id: 'c1' }), cust({ id: ' C1 ' }), cust({ id: '—', name: 'Fake Two' }),
    cust({ id: 'c3', name: 'Unknown' }), cust({ id: 'c4', name: 'Fake\u202e Four' }),
  ] });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].name, 'Fake Four');
});

test('3 collect-setup: grouped Urdu/fullwidth fee reads, sub-cent rejected', () => {
  const st = { customers: [cust()] };
  assert.equal(assignPackage(st, ['c1'], { fee: '１，５００' }).nextState.customers[0].monthlySellingAmount, 1500);
  assert.equal(assignPackage(st, ['c1'], { fee: '۱٬۵۰۰' }).nextState.customers[0].monthlySellingAmount, 1500);
  assert.throws(() => assignPackage(st, ['c1'], { fee: 10.999 }));
});

test('4 collect-setup: packageId trim/invisible, placeholder staff defaults', () => {
  const st = { customers: [cust()] };
  const pkg = assignPackage(st, ['c1'], { packageId: ' 3mbps-100gb\u200b ', staffName: '—' });
  assert.equal(pkg.nextState.customers[0].monthlySellingAmount, 1000);
  assert.equal(pkg.nextState.customers[0].packageHistory.at(-1).staffName, 'Quick Collect setup');
});

test('5 collect-setup: ids dedupe canonical, bool/placeholder dropped, staff clean', () => {
  const st = { customers: [cust(), cust({ id: 'c2', name: 'Fake Two' })] };
  const r = assignPackage(st, [' c1 ', 'C1', true, '—', null, 'c2'], { fee: 1000, staffName: 'Fake\nStaff\u202e' });
  assert.equal(r.updated, 2);
  assert.equal(r.nextState.customers[0].packageHistory.at(-1).staffName, 'Fake Staff');
  assert.ok(!JSON.stringify(r.nextState).includes('\u202e'));
});

test('6 collect-setup: generated count never negative', () => {
  const st = { customers: [cust({ monthlySellingAmount: 1000, bills: [{}] })] };
  assert.ok(generateBillsNow(st).generated >= 0);
});

test('7 collect-setup: invalid reference date throws a clear error', () => {
  assert.throws(() => generateBillsNow({ customers: [] }, new Date('garbage')), /valid date/);
});

// --- one-screen (fixes 8-15) ---

test('8 one-screen options: archived/placeholder/duplicate/bidi/number guards', () => {
  const opts = quickCollectOneScreenCustomerOptions([
    cust({ id: 'a', name: 'Fake A', archived: 'true' }), cust({ id: 'b', name: 'Unknown' }),
    cust({ id: 'c', name: 'Fake\u202e C', customerNumber: '—', archived: 'false' }),
    cust({ id: ' C ', name: 'Fake C2' }), cust({ id: 'd', name: 'Fake D', customerNumber: '４' }),
  ]);
  assert.equal(opts.length, 2);
  assert.ok(opts.some((o) => o.label === 'Fake C'));
  assert.ok(opts.some((o) => o.label === 'Fake D (#4)'));
});

test('9 one-screen method options: placeholder/duplicate-case/bidi guards', () => {
  const mo = quickCollectOneScreenMethodOptions(['Cash', ' cash ', '—', 'N/A', 'Jazz\u200bCash', null, 'Easypaisa']);
  assert.deepEqual(mo.map((m) => m.value), ['Cash', 'JazzCash', 'Easypaisa']);
});

test('10 one-screen amount: grouped Urdu/fullwidth reads, bad grouping rejected', () => {
  assert.equal(quickCollectOneScreenAmountCents('１，５００'), 150000);
  assert.equal(quickCollectOneScreenAmountCents('۱٬۵۰۰'), 150000);
  assert.equal(quickCollectOneScreenAmountCents('1,50'), null);
});

test('11 one-screen format/dues: hex/exponent/fractional cents never print', () => {
  assert.equal(quickCollectOneScreenFormatAmount('0x10'), '');
  assert.equal(quickCollectOneScreenFormatAmount('1e3'), '');
  assert.equal(quickCollectOneScreenFormatAmount(100.5), '');
  assert.equal(quickCollectOneScreenDuesText('  '), '');
  assert.equal(quickCollectOneScreenFormatAmount(150000), 'PKR 1,500');
});

test('12 one-screen strict date/month: digit fold, impossible day rejected', () => {
  assert.equal(quickCollectOneScreenIsStrictDate('۲۰۲۶-۱۲-۲۰'), true);
  assert.equal(quickCollectOneScreenIsStrictDate('2026-02-30'), false);
  assert.equal(quickCollectOneScreenIsStrictMonth('２０２６-１２'), true);
  assert.equal(quickCollectOneScreenIsStrictMonth('2026-13'), false);
});

test('13 one-screen draft: method canonical, date/month folded, placeholders rejected', () => {
  const d = quickCollectOneScreenDraft({
    customerId: 'c1', amountText: '1500', method: ' cash ',
    methods: ['Cash', 'JazzCash'], dateText: '۲۰۲۶-۱۲-۲۰', month: '２０２６-１２',
  });
  assert.equal(d.ok, true);
  assert.equal(d.draft.method, 'Cash');
  assert.equal(d.draft.date, '2026-12-20');
  assert.equal(d.draft.month, '2026-12');
  assert.equal(quickCollectOneScreenDraft({ customerId: '—', amountText: '100', method: 'Cash' }).field, 'customer');
  assert.equal(quickCollectOneScreenDraft({ customerId: 'c1', amountText: '100', method: 'N/A' }).field, 'method');
});

test('14 one-screen combobox: dues fold, placeholder mohalla, archived variants', () => {
  const choices = quickCollectOneScreenComboboxChoices([
    cust({ id: 'a', name: 'Fake A', mohalla: 'N/A', totalDues: '１，５００' }),
    cust({ id: 'b', name: 'Unknown', totalDues: 100 }),
    cust({ id: 'c', name: 'Fake C', mohalla: 'Fake Mohalla', totalDues: '0x10', archived: 'yes' }),
    cust({ id: 'd', name: 'Fake D', mohalla: '—', totalDues: 0, archived: 'false' }),
  ]);
  assert.equal(choices.length, 2);
  assert.equal(choices[0].totalDues, 1500);
  assert.equal(choices[0].mohalla, 'Not recorded');
  assert.equal(choices[1].mohalla, 'Not recorded');
});

test('15 one-screen filter/method-kind: fullwidth/bidi query, shop collapse', () => {
  const choices = quickCollectOneScreenComboboxChoices([cust({ id: 'a', name: 'Fake A', totalDues: 10 })]);
  assert.equal(quickCollectOneScreenComboboxFilter(choices, 'fake\u202e a').length, 1);
  assert.equal(quickCollectOneScreenComboboxFilter([{ name: 'Fake', number: '12', mohalla: 'X' }], '１２').length, 1);
  assert.equal(quickCollectOneScreenMethodKind(' cash '), 'cash');
  assert.equal(quickCollectOneScreenMethodKind('Jazz\u200bCash'), 'jazzcash');
  assert.equal(quickCollectOneScreenMethodKind('Cash at  Hassan Balla  shop'), 'shop');
  assert.equal(
    quickCollectOneScreenResolveMethod('Cash at  Hassan  shop', ['Cash', 'Cash at Hassan Balla shop']),
    'Cash at Hassan Balla shop',
  );
});

// --- round-totals (fixes 16-20) ---

const START = Date.parse('2026-12-20T08:00:00.000Z');
const AT = '2026-12-20T08:30:00.000Z';

test('16 round-totals: voided/status/archived variants out, string-false in', () => {
  const t = quickCollectRoundTotals([
    { id: 'p1', amount: 100, recordedAt: AT, voided: 'true' },
    { id: 'p2', amount: 100, recordedAt: AT, status: 'voided' },
    { id: 'p3', amount: 100, recordedAt: AT, archived: 'yes' },
    { id: 'p4', amount: 50, recordedAt: AT, voided: 'false' },
  ], START);
  assert.equal(t.count, 1);
  assert.equal(t.total, 50);
});

test('17 round-totals: duplicate id once, placeholder id never merged', () => {
  const t = quickCollectRoundTotals([
    { id: 'p1', amount: 100, recordedAt: AT }, { id: ' P1 ', amount: 100, recordedAt: AT },
    { id: '—', amount: 10, recordedAt: AT }, { id: '—', amount: 10, recordedAt: AT },
  ], START);
  assert.equal(t.count, 3);
  assert.equal(t.total, 120);
});

test('18 round-totals: grouped Urdu/fullwidth amount, sub-cent never moves total', () => {
  const t = quickCollectRoundTotals([
    { amount: '۱٬۵۰۰', recordedAt: AT }, { amount: '１,０００', recordedAt: AT },
    { amount: 10.999, recordedAt: AT }, { amount: '10.999', recordedAt: AT },
  ], START);
  assert.equal(t.count, 4);
  assert.equal(t.total, 2500);
});

test('19 round-totals: stamp digit fold, impossible day and forged instant rejected', () => {
  assert.equal(roundStampMs('۲۰۲۶-۱۲-۲۰T08:30:00.000Z'), Date.parse(AT));
  assert.equal(roundStampMs('2026-02-30T08:00:00.000Z'), null);
  assert.equal(isFiniteRoundInstant('0x10'), false);
  assert.equal(isFiniteRoundInstant('1e12'), false);
  assert.equal(isFiniteRoundInstant([START]), false);
});

test('20 round-totals: format/text strict against forged totals', () => {
  assert.equal(formatRoundTotalsAmount('0x10'), 'Not set');
  assert.equal(formatRoundTotalsAmount('۱٬۵۰۰'), 'PKR 1,500');
  assert.ok(quickCollectRoundTotalsText({ count: 2, total: 'garbage' }).includes('Not set'));
  assert.equal(quickCollectRoundTotalsText({ count: '2', total: 100 }), 'Round: 0');
});
