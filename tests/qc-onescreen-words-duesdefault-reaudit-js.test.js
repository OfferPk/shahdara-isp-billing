// QC one-screen quick amounts / amount-in-words / dues amount default
// re-audit pins (20 fixes). Pattern-fake figures only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  oneScreenQuickAmountFigures,
  oneScreenQuickAmountButtonsHtml,
} from '../one-screen-quick-amounts.js';
import { amountInWords } from '../amount-in-words.js';
import {
  duesAmountDefaultCents,
  formatDuesAmountDefault,
  isStrictDuesAmountDefaultMonth,
} from '../dues-amount-default.js';

const alloc = (map) => ({ forMonth: (id, month) => map[`${id}|${month}`] });

test('one-screen: absurd figure fills nothing, package still stands', () => {
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: 1e12, packagePrice: 2000 }),
    { full: null, half: null, package: 2000 },
  );
  assert.ok(!oneScreenQuickAmountButtonsHtml({ full: 1e21 }).includes('data-qab-amount'));
});

test('one-screen: sub-paisa figure fills nothing, paisa-exact kept', () => {
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: 100.999, packagePrice: 50.001 }),
    { full: null, half: null, package: null },
  );
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: 1500.5, packagePrice: 0.4 }),
    { full: 1500.5, half: 750, package: 0.4 },
  );
});

test('one-screen: throwing field getter is a missing figure, never a crash', () => {
  const input = Object.defineProperty({ packagePrice: 2000 }, 'fullDues', {
    get() { throw new Error('damaged'); },
  });
  assert.deepEqual(oneScreenQuickAmountFigures(input), { full: null, half: null, package: 2000 });
  const figures = Object.defineProperty({ half: 1500 }, 'full', {
    get() { throw new Error('damaged'); },
  });
  assert.ok(oneScreenQuickAmountButtonsHtml(figures).includes('data-qab-amount="1500"'));
});

test('one-screen: bidi-wrapped typed figure reads', () => {
  assert.deepEqual(
    oneScreenQuickAmountFigures({ fullDues: '\u202a1500\u202c', packagePrice: '\u200f2000' }),
    { full: 1500, half: 750, package: 2000 },
  );
});

test('one-screen: Arabic thousands separator folds, ASCII comma stays rejected', () => {
  assert.equal(oneScreenQuickAmountFigures({ fullDues: '1\u066c500' }).full, 1500);
  assert.equal(oneScreenQuickAmountFigures({ fullDues: '1,500' }).full, null);
});

test('one-screen: tatweel in a pasted figure names nothing', () => {
  assert.equal(oneScreenQuickAmountFigures({ fullDues: '15\u064000' }).full, 1500);
});

test('words: bidi-wrapped typed figure reads', () => {
  assert.equal(amountInWords('\u202a1500\u202c'), 'One thousand five hundred');
});

test('words: Arabic thousands separator folds, ASCII comma stays rejected', () => {
  assert.equal(amountInWords('1\u066c500'), 'One thousand five hundred');
  assert.equal(amountInWords('1,500'), '');
});

test('words: tatweel in a pasted figure names nothing', () => {
  assert.equal(amountInWords('15\u064000'), 'One thousand five hundred');
});

test('dues default: Urdu-digit customer id finds the allocation', () => {
  assert.equal(
    duesAmountDefaultCents(
      { id: '\u06f0\u06f0\u06f1', bills: [{ month: '2026-11' }] },
      alloc({ '001|2026-11': { balanceDueCents: 150000 } }),
      0,
    ),
    150000,
  );
});

test('dues default: fullwidth id folds, fullwidth placeholder is no id', () => {
  assert.equal(
    duesAmountDefaultCents(
      { id: '\uff23\uff11', bills: [{ month: '2026-11' }] },
      alloc({ 'C1|2026-11': { balanceDueCents: 150000 } }),
      0,
    ),
    150000,
  );
  assert.equal(
    duesAmountDefaultCents(
      { id: '\uff55\uff4e\uff44\uff45\uff46\uff49\uff4e\uff45\uff44', bills: [{ month: '2026-11' }] },
      alloc({}),
      0,
    ),
    0,
  );
});

test('dues default: inner space in customer id does not lose the dues', () => {
  assert.equal(
    duesAmountDefaultCents(
      { id: 'C 1', bills: [{ month: '2026-11' }] },
      alloc({ 'C1|2026-11': { balanceDueCents: 150000 } }),
      0,
    ),
    150000,
  );
});

test('dues default: archived/deleted bill never counts, negated status kept', () => {
  const map = alloc({ 'C1|2026-11': { balanceDueCents: 150000 } });
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [{ month: '2026-11', archived: true }] }, map, 0), 0);
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [{ month: '2026-11', status: 'deleted.' }] }, map, 0), 0);
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [{ month: '2026-11', status: 'not deleted' }] }, map, 0), 150000);
});

test('dues default: archived duplicate does not shadow the valid same-month bill', () => {
  assert.equal(
    duesAmountDefaultCents(
      { id: 'C1', bills: [{ month: '2026-11', archived: 'true' }, { month: '2026-11' }] },
      alloc({ 'C1|2026-11': { balanceDueCents: 150000 } }),
      0,
    ),
    150000,
  );
});

test('dues default: lakh grouping stored figure reads', () => {
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [] }, alloc({}), '1,50,000'), 150000);
  assert.equal(formatDuesAmountDefault('1,00,000'), '100,000');
});

test('dues default: Arabic separator and Urdu decimal stored figure reads', () => {
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [] }, alloc({}), '1\u066c500'), 1500);
  assert.equal(formatDuesAmountDefault('1500\u066b50'), '1,500.5');
});

test('dues default: formatter truncates sub-paisa, never rounds up', () => {
  assert.equal(formatDuesAmountDefault(100.999), '100.99');
  assert.equal(formatDuesAmountDefault(0.29), '0.29');
});

test('dues default: absurd balance/baqaya/format figure is no figure', () => {
  assert.equal(
    duesAmountDefaultCents(
      { id: 'C1', bills: [{ month: '2026-11' }] },
      alloc({ 'C1|2026-11': { balanceDueCents: 1e14 } }),
      0,
    ),
    0,
  );
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [] }, alloc({}), 1e14), 0);
  assert.equal(formatDuesAmountDefault(1e21), '0');
});

test('dues default: bidi-wrapped stored figure reads', () => {
  assert.equal(duesAmountDefaultCents({ id: 'C1', bills: [] }, alloc({}), '\u202a150000\u202c'), 150000);
  assert.equal(formatDuesAmountDefault('\u202a1500\u202c'), '1,500');
});

test('dues default: absurd month year refused, archived customer defaults to nothing', () => {
  assert.equal(isStrictDuesAmountDefaultMonth('9999-12'), false);
  assert.equal(isStrictDuesAmountDefaultMonth('2026-11'), true);
  assert.equal(
    duesAmountDefaultCents(
      { id: 'C1', archived: 'yes', bills: [{ month: '2026-11' }] },
      alloc({ 'C1|2026-11': { balanceDueCents: 150000 } }),
      0,
    ),
    0,
  );
});
