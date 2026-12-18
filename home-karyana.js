/**
 * home-karyana.js — Karyana (grocery) + mehngai (price-rise) tracker logic.
 *
 * Pure helpers over Home Budget entries (home-budget.js). A karyana purchase
 * is a home entry with category 'Karyana' and optional itemName/qty/unit/
 * unitRate/itemGroup fields; monthly income is an entry with kind 'income'.
 * Nothing here touches storage or the DOM, and nothing reads the business
 * ledger — home money stays fully apart from profit and partner shares.
 *
 * Per-unit comparison is always same item + same unit, weighted average
 * (total amount / total qty) for the month versus the most recent earlier
 * month that has that item, so a bigger pack never looks like mehngai.
 * All money maths is integer cents; percents are rounded to one decimal.
 */

import { KARYANA_CATEGORY, KARYANA_GROUPS, KARYANA_UNITS } from './home-budget.js';

export { KARYANA_CATEGORY, KARYANA_GROUPS, KARYANA_UNITS };

/** Default karyana items: English + Urdu name, usual unit, group.
 *  Groups: food (khana peena), safai (cleaning), deegar (other). */
export const KARYANA_DEFAULT_ITEMS = [
  { name: 'Dahi', urdu: 'دہی', unit: 'kg', group: 'food' },
  { name: 'Doodh', urdu: 'دودھ', unit: 'litre', group: 'food' },
  { name: 'Aata', urdu: 'آٹا', unit: 'kg', group: 'food' },
  { name: 'Chawal', urdu: 'چاول', unit: 'kg', group: 'food' },
  { name: 'Daal', urdu: 'دال', unit: 'kg', group: 'food' },
  { name: 'Ghee', urdu: 'گھی', unit: 'kg', group: 'food' },
  { name: 'Oil', urdu: 'تیل', unit: 'litre', group: 'food' },
  { name: 'Cheeni', urdu: 'چینی', unit: 'kg', group: 'food' },
  { name: 'Patti chai', urdu: 'پتی', unit: 'packet', group: 'food' },
  { name: 'Namak', urdu: 'نمک', unit: 'packet', group: 'food' },
  { name: 'Mirch', urdu: 'مرچ', unit: 'packet', group: 'food' },
  { name: 'Masalay', urdu: 'مصالحے', unit: 'packet', group: 'food' },
  { name: 'Sabzi', urdu: 'سبزی', unit: 'kg', group: 'food' },
  { name: 'Phal', urdu: 'پھل', unit: 'kg', group: 'food' },
  { name: 'Anda', urdu: 'انڈے', unit: 'dozen', group: 'food' },
  { name: 'Biscuits', urdu: 'بسکٹ', unit: 'packet', group: 'food' },
  { name: 'Shampoo', urdu: 'شیمپو', unit: 'piece', group: 'safai' },
  { name: 'Sabun', urdu: 'صابن', unit: 'piece', group: 'safai' },
  { name: 'Surf', urdu: 'سرف', unit: 'packet', group: 'safai' },
  { name: 'Toothpaste', urdu: 'ٹوتھ پیسٹ', unit: 'piece', group: 'safai' },
  { name: 'Tissue', urdu: 'ٹشو', unit: 'packet', group: 'deegar' },
];

const MONTH_RE = /^\d{4}-\d{2}$/;

function centsOf(amount) {
  const number = Number(amount);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.round(number * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Item identity is case/space-insensitive so 'Dahi' and ' dahi ' match. */
export function karyanaItemKey(name, unit) {
  return `${cleanText(name).toLowerCase()}|${cleanText(unit).toLowerCase()}`;
}

export function isKaryanaEntry(entry) {
  return Boolean(entry) && entry.kind !== 'income' && entry.kind !== 'karyana-settings'
    && cleanText(entry.category) === KARYANA_CATEGORY
    && cleanText(entry.itemName) !== '';
}

export function isIncomeEntry(entry) {
  return Boolean(entry) && entry.kind === 'income';
}

function monthOf(entry) {
  const month = String(entry?.date || '').slice(0, 7);
  return MONTH_RE.test(month) ? month : '';
}

/** Total for qty × per-unit rate, cents-rounded. Null when not computable. */
export function karyanaAmount(qty, unitRate) {
  const q = Number(qty);
  const rateCents = centsOf(unitRate);
  if (!Number.isFinite(q) || q <= 0 || rateCents <= 0) return null;
  return fromCents(Math.round(q * rateCents));
}

/** Percent change from `before` to `after`, one decimal; null without base. */
export function percentChange(before, after) {
  const b = Number(before);
  const a = Number(after);
  if (!Number.isFinite(b) || !Number.isFinite(a) || b <= 0) return null;
  return Math.round(((a - b) / b) * 1000) / 10;
}

/** Distinct months that have any home entry, newest first. */
export function karyanaMonths(entries, currentMonth) {
  const months = new Set();
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    const month = monthOf(entry);
    if (month) months.add(month);
  }
  if (MONTH_RE.test(String(currentMonth || ''))) months.add(currentMonth);
  return [...months].sort((a, b) => b.localeCompare(a));
}

/** Previous calendar month of a YYYY-MM month. */
export function previousMonth(month) {
  if (!MONTH_RE.test(String(month || ''))) return '';
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const prev = mon === 1 ? { y: year - 1, m: 12 } : { y: year, m: mon - 1 };
  return `${prev.y}-${String(prev.m).padStart(2, '0')}`;
}

/**
 * Item choices for the add form: defaults first (in list order), then custom
 * items the owner has actually bought (from past entries), so a custom item
 * appears after its first purchase and never needs re-typing.
 */
export function karyanaItemChoices(entries) {
  const choices = KARYANA_DEFAULT_ITEMS.map(item => ({ ...item, custom: false }));
  const seen = new Set(choices.map(item => karyanaItemKey(item.name, item.unit)));
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!isKaryanaEntry(entry)) continue;
    const unit = KARYANA_UNITS.includes(entry.unit) ? entry.unit : 'piece';
    const key = karyanaItemKey(entry.itemName, unit);
    if (seen.has(key)) continue;
    seen.add(key);
    choices.push({
      name: cleanText(entry.itemName),
      urdu: '',
      unit,
      group: KARYANA_GROUPS.includes(entry.itemGroup) ? entry.itemGroup : 'deegar',
      custom: true,
    });
  }
  return choices;
}

/** Weighted-average per-unit rate rows for one item+unit across months. */
export function karyanaRateHistory(entries, itemName, unit) {
  const key = karyanaItemKey(itemName, unit);
  const byMonth = new Map();
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!isKaryanaEntry(entry)) continue;
    if (karyanaItemKey(entry.itemName, entry.unit) !== key) continue;
    const month = monthOf(entry);
    const qty = Number(entry.qty);
    if (!month || !Number.isFinite(qty) || qty <= 0) continue;
    const row = byMonth.get(month) ?? { month, qty: 0, totalCents: 0, count: 0 };
    row.qty += qty;
    row.totalCents += centsOf(entry.amount);
    row.count += 1;
    byMonth.set(month, row);
  }
  const sorted = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  const maxRate = Math.max(0, ...sorted.map(row => (row.qty > 0 ? row.totalCents / row.qty : 0)));
  const rows = sorted.map((row, index) => {
      const rate = row.qty > 0 ? fromCents(row.totalCents / row.qty) : 0;
      const prev = index > 0 && sorted[index - 1].qty > 0
        ? fromCents(sorted[index - 1].totalCents / sorted[index - 1].qty) : null;
      return {
        month: row.month,
        qty: Math.round(row.qty * 1000) / 1000,
        total: fromCents(row.totalCents),
        rate,
        count: row.count,
        // Mehngai vs the previous recorded month, and bar length for the
        // 2-year graph (history is never pruned; every month stays).
        percent: prev ? percentChange(prev, rate) : null,
        barPercent: maxRate > 0 ? Math.round((rate / (maxRate / 100)) * 1000) / 10 : 0,
      };
    });
  let cheapest = null;
  let dearest = null;
  for (const row of rows) {
    if (!cheapest || row.rate < cheapest.rate) cheapest = row;
    if (!dearest || row.rate > dearest.rate) dearest = row;
  }
  return { rows, cheapest, dearest };
}

/**
 * One month's karyana picture: total, group totals, and per-item rows with
 * the mehngai badge data (weighted rate vs the most recent earlier month
 * that has the same item+unit). Items bought without qty still count in
 * totals; their rate/compare stay null instead of guessing.
 */
export function summarizeKaryanaMonth(entries, month) {
  const list = Array.isArray(entries) ? entries : [];
  const groupCents = { food: 0, safai: 0, deegar: 0 };
  const items = new Map();
  let totalCents = 0;
  let count = 0;
  for (const entry of list) {
    if (!isKaryanaEntry(entry) || monthOf(entry) !== month) continue;
    const cents = centsOf(entry.amount);
    totalCents += cents;
    count += 1;
    const group = KARYANA_GROUPS.includes(entry.itemGroup) ? entry.itemGroup : 'deegar';
    groupCents[group] += cents;
    const unit = KARYANA_UNITS.includes(entry.unit) ? entry.unit : 'piece';
    const key = karyanaItemKey(entry.itemName, unit);
    const row = items.get(key) ?? {
      key, name: cleanText(entry.itemName), unit, group,
      qty: 0, totalCents: 0, count: 0, ids: [],
    };
    const qty = Number(entry.qty);
    if (Number.isFinite(qty) && qty > 0) row.qty += qty;
    row.totalCents += cents;
    row.count += 1;
    row.ids.push(entry.id);
    items.set(key, row);
  }
  const itemRows = [...items.values()]
    .sort((a, b) => b.totalCents - a.totalCents || a.name.localeCompare(b.name))
    .map(row => {
      const rate = row.qty > 0 ? fromCents(row.totalCents / row.qty) : null;
      let compare = null;
      if (rate !== null) {
        const history = karyanaRateHistory(list, row.name, row.unit).rows
          .filter(h => h.month < month);
        const prev = history[history.length - 1];
        if (prev) {
          compare = {
            month: prev.month,
            rate: prev.rate,
            percent: percentChange(prev.rate, rate),
          };
        }
      }
      return {
        key: row.key,
        name: row.name,
        unit: row.unit,
        group: row.group,
        qty: Math.round(row.qty * 1000) / 1000,
        total: fromCents(row.totalCents),
        rate,
        count: row.count,
        ids: row.ids,
        compare,
      };
    });
  return {
    month,
    total: fromCents(totalCents),
    count,
    groups: {
      food: fromCents(groupCents.food),
      safai: fromCents(groupCents.safai),
      deegar: fromCents(groupCents.deegar),
    },
    items: itemRows,
  };
}

/** All home spending in a month (every category, income excluded). */
export function homeSpendingForMonth(entries, month) {
  let totalCents = 0;
  let count = 0;
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!entry || isIncomeEntry(entry) || entry.kind === 'karyana-settings' || monthOf(entry) !== month) continue;
    totalCents += centsOf(entry.amount);
    count += 1;
  }
  return { total: fromCents(totalCents), count };
}

/** Income recorded for a month (sum of kind:'income' entries), or null. */
export function incomeForMonth(entries, month) {
  let totalCents = 0;
  let found = false;
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!isIncomeEntry(entry) || monthOf(entry) !== month) continue;
    totalCents += centsOf(entry.amount);
    found = true;
  }
  return found ? fromCents(totalCents) : null;
}

/**
 * Month money picture: karyana total, all home spending, optional income,
 * what is left (bacha) and what percent of income was spent, plus the
 * spending change versus the previous calendar month.
 */
export function summarizeHomeMonth(entries, month) {
  const karyana = summarizeKaryanaMonth(entries, month);
  const spending = homeSpendingForMonth(entries, month);
  const income = incomeForMonth(entries, month);
  const prev = previousMonth(month);
  const prevSpending = prev ? homeSpendingForMonth(entries, prev) : { total: 0, count: 0 };
  return {
    month,
    karyanaTotal: karyana.total,
    karyanaCount: karyana.count,
    groups: karyana.groups,
    items: karyana.items,
    spendingTotal: spending.total,
    spendingCount: spending.count,
    income,
    left: income === null ? null : fromCents(centsOf(income) - Math.round(spending.total * 100)),
    spentPercent: income ? Math.round((spending.total / income) * 1000) / 10 : null,
    prevMonth: prev,
    prevSpendingTotal: prevSpending.total,
    spendingChangePercent: prevSpending.total > 0
      ? percentChange(prevSpending.total, spending.total)
      : null,
  };
}

/**
 * Copy-last-month draft: the previous calendar month's karyana items as
 * editable rows (qty and last weighted rate prefilled). Nothing is saved
 * until the owner taps Save all in the UI.
 */
export function copyLastMonthDraft(entries, month) {
  const prev = previousMonth(month);
  if (!prev) return { fromMonth: '', rows: [] };
  const summary = summarizeKaryanaMonth(entries, prev);
  return {
    fromMonth: prev,
    rows: summary.items.map(item => ({
      name: item.name,
      unit: item.unit,
      group: item.group,
      qty: item.qty > 0 ? item.qty : 1,
      unitRate: item.rate ?? 0,
    })),
  };
}

/** Every individual purchase of one item+unit, newest first: a month can
 *  hold several (aata 20kg three times), each with date, qty, per-unit
 *  rate and optional shop, so "kab kitne ka mila tha" is always answerable. */
export function karyanaPurchases(entries, itemName, unit) {
  const key = karyanaItemKey(itemName, unit);
  return (Array.isArray(entries) ? entries : [])
    .filter(entry => isKaryanaEntry(entry) && karyanaItemKey(entry.itemName, entry.unit) === key)
    .map(entry => {
      const qty = Number(entry.qty);
      const total = fromCents(centsOf(entry.amount));
      return {
        id: entry.id,
        date: String(entry.date || ''),
        month: monthOf(entry),
        qty: Number.isFinite(qty) && qty > 0 ? Math.round(qty * 1000) / 1000 : 0,
        total,
        rate: Number.isFinite(qty) && qty > 0 ? fromCents(centsOf(entry.amount) / qty) : null,
        shopName: cleanText(entry.shopName),
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
}

/** Shop names the owner has used before, for the optional shop datalist. */
export function karyanaShopChoices(entries) {
  const seen = new Map();
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!isKaryanaEntry(entry)) continue;
    const shop = cleanText(entry.shopName);
    if (shop && !seen.has(shop.toLowerCase())) seen.set(shop.toLowerCase(), shop);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Own-data shop comparison for one item+unit: weighted-average per-unit
 * rate per shop, cheapest first, with saving percent versus the dearest
 * shop. This is the real discount signal; no outside price is involved.
 */
export function karyanaShopComparison(entries, itemName, unit) {
  const key = karyanaItemKey(itemName, unit);
  const byShop = new Map();
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!isKaryanaEntry(entry) || karyanaItemKey(entry.itemName, entry.unit) !== key) continue;
    const shop = cleanText(entry.shopName);
    const qty = Number(entry.qty);
    if (!shop || !Number.isFinite(qty) || qty <= 0) continue;
    const row = byShop.get(shop.toLowerCase()) ?? { shopName: shop, qty: 0, totalCents: 0, count: 0, lastDate: '' };
    row.qty += qty;
    row.totalCents += centsOf(entry.amount);
    row.count += 1;
    if (String(entry.date || '') > row.lastDate) row.lastDate = String(entry.date || '');
    byShop.set(shop.toLowerCase(), row);
  }
  const rows = [...byShop.values()]
    .map(row => ({
      shopName: row.shopName,
      qty: Math.round(row.qty * 1000) / 1000,
      total: fromCents(row.totalCents),
      rate: fromCents(row.totalCents / row.qty),
      count: row.count,
      lastDate: row.lastDate,
    }))
    .sort((a, b) => a.rate - b.rate || a.shopName.localeCompare(b.shopName));
  const cheapest = rows[0] ?? null;
  const dearest = rows.length > 1 ? rows[rows.length - 1] : null;
  return {
    rows,
    cheapest,
    dearest,
    savingPercent: cheapest && dearest ? Math.abs(percentChange(dearest.rate, cheapest.rate) ?? 0) : null,
  };
}

/** City the owner chose for market reference (settings entry), or ''. */
export function karyanaMarketCity(entries) {
  let city = '';
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (entry && entry.kind === 'karyana-settings' && cleanText(entry.city)) city = cleanText(entry.city);
  }
  return city;
}

/**
 * Market reference honesty: Pakistan has no official free daily karyana
 * price API. PBS SPI is a weekly release (51 items, 17 cities), not an
 * API, and scraping it or online shops without permission is not done.
 * Until a permitted source exists this stays empty and the UI says so;
 * a price is never shown without source + date + estimate label.
 */
export const KARYANA_MARKET_REFERENCE = Object.freeze({
  available: false,
  source: '',
  date: '',
  prices: Object.freeze([]),
});
