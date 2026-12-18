import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';
import {
  addHomeBudgetExpense,
  sanitizeHomeBudget,
  summarizeHomeBudget,
  updateHomeBudgetExpense,
} from '../home-budget.js';
import {
  KARYANA_DEFAULT_ITEMS,
  copyLastMonthDraft,
  karyanaAmount,
  karyanaItemChoices,
  KARYANA_MARKET_REFERENCE,
  karyanaMarketCity,
  karyanaPurchases,
  karyanaRateHistory,
  karyanaShopChoices,
  karyanaShopComparison,
  percentChange,
  previousMonth,
  summarizeHomeMonth,
  summarizeKaryanaMonth,
  karyanaRateList,
  karyanaNeedsFix,
  karyanaQuickRateEntry,
  karyanaSearchFold,
  searchKaryanaRateList,
} from '../home-karyana.js';
import { readFileSync } from 'node:fs';

// Karyana/mehngai tracker over the personal Home Budget ledger. Pattern-fake
// data only; the business ledger is never involved.

function karyana(overrides = {}) {
  return {
    id: 'HB-1', date: '2026-11-05', category: 'Karyana', amount: 600, notes: '',
    itemName: 'Dahi', qty: 2, unit: 'kg', unitRate: 300, itemGroup: 'food',
    ...overrides,
  };
}

test('default items carry English + Urdu name, unit and group', () => {
  assert.equal(KARYANA_DEFAULT_ITEMS.length, 33);
  for (const item of KARYANA_DEFAULT_ITEMS) {
    assert.ok(item.name && item.urdu && item.unit && item.group, JSON.stringify(item));
  }
  assert.deepEqual(
    KARYANA_DEFAULT_ITEMS.find(i => i.name === 'Dahi'),
    { name: 'Dahi', urdu: 'دہی', unit: 'kg', group: 'food' },
  );
  assert.equal(KARYANA_DEFAULT_ITEMS.find(i => i.name === 'Surf').group, 'safai');
  assert.equal(KARYANA_DEFAULT_ITEMS.find(i => i.name === 'Tissue').group, 'deegar');
});

test('amount is qty x per-unit rate, cents-rounded', () => {
  assert.equal(karyanaAmount(2, 300), 600);
  assert.equal(karyanaAmount(1.5, 333.33), 500);
  assert.equal(karyanaAmount(0, 300), null);
  assert.equal(karyanaAmount(2, 0), null);
  assert.equal(karyanaAmount('x', 300), null);
});

test('percent change is one-decimal and null without a base', () => {
  assert.equal(percentChange(300, 330), 10);
  assert.equal(percentChange(330, 300), -9.1);
  assert.equal(percentChange(0, 300), null);
  assert.equal(previousMonth('2026-01'), '2025-12');
  assert.equal(previousMonth('2026-12'), '2026-11');
});

test('sanitize keeps karyana + income fields, old entries byte-identical', () => {
  const old = { id: 'HB-1', date: '2026-10-05', category: 'Milk expense', amount: 1200, notes: 'daily' };
  const [cleanOld] = sanitizeHomeBudget([old]);
  assert.deepEqual(cleanOld, old);
  const [cleanKaryana] = sanitizeHomeBudget([karyana()]);
  assert.equal(cleanKaryana.itemName, 'Dahi');
  assert.equal(cleanKaryana.qty, 2);
  assert.equal(cleanKaryana.unit, 'kg');
  assert.equal(cleanKaryana.unitRate, 300);
  assert.equal(cleanKaryana.itemGroup, 'food');
  const [income] = sanitizeHomeBudget([{
    id: 'HB-2', date: '2026-11-01', category: 'Monthly income', amount: 50000, notes: '', kind: 'income',
  }]);
  assert.equal(income.kind, 'income');
  // Invalid optional fields drop field-by-field, never the entry.
  const [messy] = sanitizeHomeBudget([karyana({ qty: -1, unit: 'sack', unitRate: 'x', itemGroup: 'zzz', kind: 'gift' })]);
  assert.equal(messy.itemName, 'Dahi');
  assert.equal('qty' in messy, false);
  assert.equal('unit' in messy, false);
  assert.equal('unitRate' in messy, false);
  assert.equal('itemGroup' in messy, false);
  assert.equal('kind' in messy, false);
});

test('ordinary edit preserves karyana fields it does not mention', () => {
  const entries = [karyana()];
  const edited = updateHomeBudgetExpense(entries, 'HB-1', {
    date: '2026-11-06', amount: 650, category: 'Karyana', notes: 'corrected',
  });
  assert.equal(edited[0].amount, 650);
  assert.equal(edited[0].itemName, 'Dahi');
  assert.equal(edited[0].qty, 2);
  assert.equal(edited[0].unitRate, 300);
});

test('income never enters expense totals, months or categories', () => {
  const entries = [
    karyana(),
    { id: 'HB-2', date: '2026-11-01', category: 'Monthly income', amount: 50000, notes: '', kind: 'income' },
    { id: 'HB-3', date: '2026-11-10', category: 'Electricity bill', amount: 4000, notes: '' },
  ];
  const summary = summarizeHomeBudget(entries);
  assert.equal(summary.count, 2);
  assert.equal(summary.allTimeTotal, 4600);
  assert.deepEqual(summary.months, [{ month: '2026-11', total: 4600, count: 2 }]);
  assert.equal(summary.categories.some(row => row.category === 'Monthly income'), false);
});

test('month summary: group totals and weighted-average mehngai percent', () => {
  const entries = [
    // November Dahi: 2kg @300 + 1kg @330 -> weighted 310/kg
    karyana({ id: 'HB-1', date: '2026-11-05', amount: 600, qty: 2, unitRate: 300 }),
    karyana({ id: 'HB-2', date: '2026-11-20', amount: 330, qty: 1, unitRate: 330 }),
    // December Dahi: 3kg @341 -> +10% vs weighted November
    karyana({ id: 'HB-3', date: '2026-12-03', amount: 1023, qty: 3, unitRate: 341 }),
    karyana({ id: 'HB-4', date: '2026-12-04', amount: 500, itemName: 'Surf', qty: 1, unit: 'packet', unitRate: 500, itemGroup: 'safai' }),
    karyana({ id: 'HB-5', date: '2026-12-04', amount: 200, itemName: 'Tissue', qty: 2, unit: 'packet', unitRate: 100, itemGroup: 'deegar' }),
  ];
  const dec = summarizeKaryanaMonth(entries, '2026-12');
  assert.equal(dec.total, 1723);
  assert.deepEqual(dec.groups, { food: 1023, safai: 500, deegar: 200 });
  const dahi = dec.items.find(i => i.name === 'Dahi');
  assert.equal(dahi.qty, 3);
  assert.equal(dahi.rate, 341);
  assert.equal(dahi.compare.month, '2026-11');
  assert.equal(dahi.compare.rate, 310);
  assert.equal(dahi.compare.percent, 10);
  const surf = dec.items.find(i => i.name === 'Surf');
  assert.equal(surf.compare, null);
});

test('per-unit compare only matches same item + same unit', () => {
  const entries = [
    karyana({ id: 'HB-1', date: '2026-11-05', amount: 600, qty: 2, unit: 'kg', unitRate: 300 }),
    karyana({ id: 'HB-2', date: '2026-12-05', amount: 350, qty: 1, unit: 'packet', unitRate: 350 }),
  ];
  const dec = summarizeKaryanaMonth(entries, '2026-12');
  assert.equal(dec.items[0].compare, null);
});

test('rate history lists months with cheapest and dearest', () => {
  const entries = [
    karyana({ id: 'HB-1', date: '2026-10-05', amount: 560, qty: 2, unitRate: 280 }),
    karyana({ id: 'HB-2', date: '2026-11-05', amount: 620, qty: 2, unitRate: 310 }),
    karyana({ id: 'HB-3', date: '2026-12-05', amount: 600, qty: 2, unitRate: 300 }),
  ];
  const history = karyanaRateHistory(entries, 'dahi', 'kg');
  assert.deepEqual(history.rows.map(r => r.month), ['2026-10', '2026-11', '2026-12']);
  assert.equal(history.cheapest.month, '2026-10');
  assert.equal(history.cheapest.rate, 280);
  assert.equal(history.dearest.month, '2026-11');
  assert.equal(history.dearest.rate, 310);
});

test('home month: income, bacha, spent percent, vs last month', () => {
  const entries = [
    { id: 'HB-1', date: '2026-11-01', category: 'Monthly income', amount: 50000, notes: '', kind: 'income' },
    karyana({ id: 'HB-2', date: '2026-11-05', amount: 10000, qty: 10, unitRate: 1000 }),
    { id: 'HB-3', date: '2026-11-10', category: 'Electricity bill', amount: 5000, notes: '' },
    karyana({ id: 'HB-4', date: '2026-10-05', amount: 12000, qty: 10, unitRate: 1200 }),
  ];
  const nov = summarizeHomeMonth(entries, '2026-11');
  assert.equal(nov.karyanaTotal, 10000);
  assert.equal(nov.spendingTotal, 15000);
  assert.equal(nov.income, 50000);
  assert.equal(nov.left, 35000);
  assert.equal(nov.spentPercent, 30);
  assert.equal(nov.prevSpendingTotal, 12000);
  assert.equal(nov.spendingChangePercent, 25);
  const noIncome = summarizeHomeMonth(entries, '2026-10');
  assert.equal(noIncome.income, null);
  assert.equal(noIncome.left, null);
  assert.equal(noIncome.spentPercent, null);
});

test('copy last month draft prefills qty and weighted rate, saves nothing', () => {
  const entries = [
    karyana({ id: 'HB-1', date: '2026-11-05', amount: 600, qty: 2, unitRate: 300 }),
    karyana({ id: 'HB-2', date: '2026-11-20', amount: 330, qty: 1, unitRate: 330 }),
    karyana({ id: 'HB-3', date: '2026-11-21', amount: 500, itemName: 'Surf', qty: 1, unit: 'packet', unitRate: 500, itemGroup: 'safai' }),
  ];
  const draft = copyLastMonthDraft(entries, '2026-12');
  assert.equal(draft.fromMonth, '2026-11');
  assert.equal(draft.rows.length, 2);
  const dahi = draft.rows.find(r => r.name === 'Dahi');
  assert.equal(dahi.qty, 3);
  assert.equal(dahi.unitRate, 310);
  assert.equal(entries.length, 3);
});

test('custom item joins the choices after its first purchase', () => {
  const before = karyanaItemChoices([]);
  assert.equal(before.length, 33);
  const after = karyanaItemChoices([
    karyana({ itemName: 'Chai patti special', unit: 'packet', itemGroup: 'food' }),
    karyana({ id: 'HB-2', itemName: 'Dahi' }),
  ]);
  assert.equal(after.length, 34);
  const custom = after.find(i => i.name === 'Chai patti special');
  assert.equal(custom.custom, true);
  assert.equal(custom.unit, 'packet');
});

test('adding through the ledger keeps karyana fields end to end', () => {
  const entries = addHomeBudgetExpense([], {
    date: '2026-12-05', amount: karyanaAmount(2, 300), category: 'Karyana', notes: '',
    itemName: 'Dahi', qty: 2, unit: 'kg', unitRate: 300, itemGroup: 'food',
  });
  assert.equal(entries[0].amount, 600);
  assert.deepEqual(sanitizeHomeBudget(entries), entries);
});

test('backup round-trip carries karyana + income via settings.homeBudget', () => {
  const homeBudget = [
    karyana(),
    { id: 'HB-2', date: '2026-11-01', category: 'Monthly income', amount: 50000, notes: '', kind: 'income' },
  ];
  const state = createInitialState();
  const backup = createJsonBackup(state, new Date('2026-12-18T12:00:00'), { homeBudget });
  const document = JSON.parse(backup);
  assert.equal(document.settings.homeBudget.length, 2);
  assert.equal(document.settings.homeBudget[0].itemName, 'Dahi');
  assert.equal(document.settings.homeBudget[1].kind, 'income');
  const preview = previewJsonBackupMerge(state, backup, {
    currentHomeBudget: [], currentHomeBudgetStored: false,
  });
  assert.equal(preview.homeBudget.length, 2);
  assert.equal(preview.homeBudget[0].unitRate, 300);
  assert.equal(preview.homeBudget[1].kind, 'income');
});

test('tafseel: kai purchase ek mahinay, dukaan muqabla, 2 saal history, market sach', () => {
  const entries = [
    karyana({ id: 'HB-1', date: '2024-12-05', itemName: 'Aata', qty: 20, amount: 2800, unitRate: 140, shopName: 'Dukaan A' }),
    karyana({ id: 'HB-2', date: '2026-12-03', itemName: 'Aata', qty: 20, amount: 3400, unitRate: 170, shopName: 'Dukaan A' }),
    karyana({ id: 'HB-3', date: '2026-12-13', itemName: 'Aata', qty: 20, amount: 3200, unitRate: 160, shopName: 'Dukaan B' }),
    karyana({ id: 'HB-4', date: '2026-12-23', itemName: 'Aata', qty: 20, amount: 3300, unitRate: 165, shopName: 'Dukaan B' }),
  ];
  const purchases = karyanaPurchases(entries, 'Aata', 'kg');
  assert.equal(purchases.length, 4);
  assert.equal(purchases[0].date, '2026-12-23');
  assert.equal(purchases[0].rate, 165);
  assert.equal(purchases[0].shopName, 'Dukaan B');
  const history = karyanaRateHistory(entries, 'Aata', 'kg');
  assert.equal(history.rows.length, 2); // 2024-12 aur 2026-12, pruning nahi
  assert.equal(history.rows[1].count, 3);
  assert.equal(history.rows[1].rate, 165); // weighted ausat (3400+3200+3300)/60
  assert.equal(history.rows[1].percent, 17.9);
  assert.equal(history.rows[1].barPercent, 100);
  const shops = karyanaShopComparison(entries, 'Aata', 'kg');
  assert.equal(shops.cheapest.shopName, 'Dukaan A'); // (2800+3400)/40=155
  assert.equal(shops.cheapest.rate, 155);
  assert.equal(shops.dearest.rate, 162.5);
  assert.ok(shops.savingPercent > 0);
  assert.deepEqual(karyanaShopChoices(entries), ['Dukaan A', 'Dukaan B']);
  const [clean] = sanitizeHomeBudget([karyana({ shopName: '  Dukaan A  ' })]);
  assert.equal(clean.shopName, 'Dukaan A');
  const settings = { id: 'HB-9', date: '2026-12-01', category: 'Karyana settings', amount: 1, notes: '', kind: 'karyana-settings', city: 'Islamabad' };
  assert.equal(karyanaMarketCity([settings]), 'Islamabad');
  assert.equal(sanitizeHomeBudget([settings])[0].city, 'Islamabad');
  assert.equal(summarizeHomeBudget([settings, karyana()]).count, 1);
  assert.equal(KARYANA_MARKET_REFERENCE.available, false);
  assert.deepEqual(KARYANA_MARKET_REFERENCE.prices, []);
});


// --- Dukaan-rate shakal (babar 2026-12-18 22:11 PKT) ---

test('rate list: last rate, date, shop and mehngai vs previous purchase', () => {
  const entries = [
    karyana({ id: 'a', date: '2026-11-05', qty: 2, amount: 600, shopName: 'Fake Shop A' }),
    karyana({ id: 'b', date: '2026-12-10', qty: 1, amount: 330, shopName: 'Fake Shop B' }),
  ];
  const dahi = karyanaRateList(entries).find(r => r.name === 'Dahi');
  assert.equal(dahi.rate, 330);
  assert.equal(dahi.lastDate, '2026-12-10');
  assert.equal(dahi.lastShop, 'Fake Shop B');
  assert.equal(dahi.percent, 10);
  assert.equal(dahi.needsFix, '');
  // Bought items sort before never-bought items.
  assert.equal(karyanaRateList(entries)[0].name, 'Dahi');
});

test('search works in Roman and Urdu as spoken: ilaichi = الائچی', () => {
  const rows = karyanaRateList([]);
  for (const q of ['ilaichi', 'elaichi', 'ILAAICHI', 'الائچی', 'الائچي']) {
    assert.deepEqual(searchKaryanaRateList(rows, q).map(r => r.name), ['Ilaichi'], q);
  }
  assert.equal(karyanaSearchFold('آٹا'), karyanaSearchFold('آٹا'));
  assert.deepEqual(searchKaryanaRateList(rows, 'aata').map(r => r.name), ['Aata']);
  assert.deepEqual(searchKaryanaRateList(rows, 'آٹا').map(r => r.name), ['Aata']);
  assert.equal(searchKaryanaRateList(rows, '').length, rows.length);
});

test('needs-fix: no-rate and duplicate items, empty when all fixed', () => {
  const dup = [
    karyana({ id: 'a', itemName: 'Dahi', unit: 'kg' }),
    karyana({ id: 'b', itemName: 'Dahi', unit: 'packet', qty: 1, amount: 100 }),
  ];
  const fix = karyanaNeedsFix(dup);
  assert.ok(fix.some(r => r.name === 'Dahi' && r.needsFix === 'duplicate'));
  assert.ok(fix.some(r => r.name === 'Ilaichi' && r.needsFix === 'no-rate'));
  // Every default bought once with a rate -> nothing to fix, section hides.
  const all = KARYANA_DEFAULT_ITEMS.map((item, i) => karyana({
    id: `x${i}`, itemName: item.name, unit: item.unit, qty: 1, amount: 100,
  }));
  assert.deepEqual(karyanaNeedsFix(all), []);
});

test('quick rate entry: one unit today, group and last shop kept, undoable shape', () => {
  const row = karyanaRateList([
    karyana({ id: 'a', date: '2026-12-01', qty: 2, amount: 600, shopName: 'Fake Shop' }),
  ]).find(r => r.name === 'Dahi');
  const entry = karyanaQuickRateEntry(row, 350, '2026-12-18');
  assert.equal(entry.qty, 1);
  assert.equal(entry.amount, 350);
  assert.equal(entry.unitRate, 350);
  assert.equal(entry.date, '2026-12-18');
  assert.equal(entry.shopName, 'Fake Shop');
  assert.equal(entry.category, 'Karyana');
  assert.equal(karyanaQuickRateEntry(row, 0, '2026-12-18'), null);
  assert.equal(karyanaQuickRateEntry(row, 'abc', '2026-12-18'), null);
  // Quick entry joins history/mehngai like any purchase; old data untouched.
  const withQuick = [...[karyana({ id: 'a', date: '2026-12-01', qty: 2, amount: 600 })],
    { ...entry, id: 'q' }];
  assert.equal(karyanaRateList(withQuick).find(r => r.name === 'Dahi').rate, 350);
});

test('side menu: Home Budget sits above Payments Inbox', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const home = html.indexOf('data-nav-target="homeBudget"');
  const inbox = html.indexOf('data-nav-target="easypaisa"');
  assert.ok(home > 0 && inbox > 0 && home < inbox);
  assert.equal(html.split('data-nav-target="homeBudget"').length - 1, 1);
});

test('rate list UI: search, two-tap rate, undo, fix section wired', () => {
  const ui = readFileSync(new URL('../home-karyana-ui.js', import.meta.url), 'utf8');
  for (const needle of ['hkRateSearch', 'data-hk-quick', 'data-hk-quick-save', 'hkUndo',
    'karyanaRateList', 'searchKaryanaRateList', 'karyanaQuickRateEntry', 'needsFix']) {
    assert.ok(ui.includes(needle), needle);
  }
});
