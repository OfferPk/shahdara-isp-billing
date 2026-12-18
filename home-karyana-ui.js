/**
 * home-karyana-ui.js — Karyana / mehngai tracker card inside Home Budget.
 *
 * Rendered by app.js renderHomeBudget() with helpers injected (load/save,
 * add/delete, formatAmount, escapeHtml, toast, appConfirm, monthName,
 * today, currentMonth, rerender) so this module owns no storage and no
 * business-ledger access. The card is injected into #homeBudgetView from
 * JS — index.html is untouched. Bilingual text follows the document lang
 * (nav-language files are not touched); item names carry Urdu + English.
 * One-hand phone use: 44px tap targets, 16px inputs, logical CSS for RTL.
 */

import {
  KARYANA_GROUPS,
  KARYANA_UNITS,
  copyLastMonthDraft,
  karyanaAmount,
  karyanaItemChoices,
  KARYANA_MARKET_REFERENCE,
  karyanaMarketCity,
  karyanaMonths,
  karyanaPurchases,
  karyanaRateHistory,
  karyanaShopChoices,
  karyanaShopComparison,
  karyanaRateList,
  karyanaQuickRateEntry,
  searchKaryanaRateList,
  summarizeHomeMonth,
} from './home-karyana.js';
import { HOME_INCOME_CATEGORY, KARYANA_CATEGORY } from './home-budget.js';

const state = {
  month: null, // null = current month
  draft: null, // copy-last-month editable rows
  expandedKey: null,
  form: { item: '', customName: '', customGroup: 'food', qty: '', unit: '', rate: '', date: '', shopName: '' },
  cityInput: null,
  incomeInput: null,
  rateSearch: '',
  quickKey: null,
  quickRate: '',
  undoId: null,
  undoName: '',
};
let helpers = null;

function isUrdu() {
  return typeof document !== 'undefined' && document.documentElement.lang === 'ur';
}

function labels() {
  return isUrdu() ? {
    title: 'کریانہ اور مہنگائی', eyebrow: 'گھر کا سودا · فی یونٹ نرخ',
    month: 'مہینہ', karyanaTotal: 'اس مہینے کا کریانہ', food: 'کھانا پینا',
    safai: 'صفائی', deegar: 'دیگر', income: 'ماہانہ آمدنی (اختیاری)',
    incomeSave: 'آمدنی محفوظ کریں', spending: 'کل گھر خرچ', left: 'بچا',
    spentOfIncome: 'آمدنی کا خرچ ہوا', vsPrev: 'پچھلے مہینے سے خرچ',
    more: 'زیادہ', less: 'کم', same: 'برابر', addTitle: 'کریانہ شامل کریں',
    item: 'چیز', customItem: 'اپنی چیز لکھیں…', customName: 'چیز کا نام',
    group: 'قسم', qty: 'مقدار', unit: 'یونٹ', rate: 'فی یونٹ نرخ (روپے)',
    date: 'تاریخ', total: 'کل', save: 'محفوظ کریں',
    copyLast: 'پچھلے مہینے کی فہرست کاپی کریں', saveAll: 'سب محفوظ کریں',
    cancel: 'منسوخ', remove: 'ہٹائیں', history: 'نرخ کی تاریخ',
    cheapest: 'سب سے سستا', dearest: 'سب سے مہنگا', firstTime: 'پہلی دفعہ',
    dearer: 'مہنگی', cheaper: 'سستی', perUnit: 'فی', empty: 'اس مہینے ابھی کوئی کریانہ نہیں لکھا۔ اوپر سے پہلی چیز شامل کریں۔',
    saved: 'کریانہ محفوظ ہو گیا۔', incomeSaved: 'آمدنی محفوظ ہو گئی۔',
    fillAll: 'چیز، مقدار اور فی یونٹ نرخ لکھیں۔',
    deleteTitle: 'یہ کریانہ اندراج حذف کریں؟', deleteLabel: 'حذف کریں',
    copiedSaved: 'اشیاء محفوظ ہو گئیں۔', noLast: 'پچھلے مہینے کا کوئی کریانہ نہیں ملا۔',
    purchases: 'خریداریاں', shop: 'دکان (اختیاری)', cheapestShop: 'سب سے سستی دکان',
    saving: 'بچت', avgRate: 'اوسط نرخ', market: 'مارکیٹ حوالہ', city: 'شہر (خود منتخب کریں)',
    citySave: 'شہر محفوظ کریں', rateList: 'نرخ کی فہرست', rateSearch: 'چیز تلاش کریں…', lastRate: 'آخری نرخ', noRate: 'نرخ نہیں لکھا', tapRate: 'نیا نرخ لکھنے کے لیے نرخ دبائیں', newRate: 'نیا نرخ', undo: 'واپس لیں', undone: 'واپس ہو گیا۔', needsFix: 'ٹھیک کرنے والی چیزیں', duplicate: 'دو دفعہ درج ہے', rateSaved: 'نیا نرخ محفوظ ہو گیا۔', noMatch: 'کوئی چیز نہیں ملی۔', marketNone: 'مارکیٹ ریٹ نہیں ملا۔ پاکستان میں کریانہ کے روزانہ نرخ کا کوئی سرکاری مفت ذریعہ نہیں، اس لیے جھوٹا یا پرانا نرخ نہیں دکھایا جاتا۔ اصل بچت اوپر اپنی دکانوں کے موازنے سے دیکھیں۔',
  } : {
    title: 'Karyana & mehngai', eyebrow: 'GROCERY · PER-UNIT RATE',
    month: 'Month', karyanaTotal: 'Karyana this month', food: 'Khana peena',
    safai: 'Safai', deegar: 'Deegar', income: 'Monthly income (optional)',
    incomeSave: 'Save income', spending: 'Total home spending', left: 'Bacha (left)',
    spentOfIncome: 'of income spent', vsPrev: 'Spending vs last month',
    more: 'more', less: 'less', same: 'same', addTitle: 'Add karyana',
    item: 'Item', customItem: 'Type my own item…', customName: 'Item name',
    group: 'Group', qty: 'Qty', unit: 'Unit', rate: 'Rate per unit (PKR)',
    date: 'Date', total: 'Total', save: 'Save',
    copyLast: 'Copy last month list', saveAll: 'Save all',
    cancel: 'Cancel', remove: 'Remove', history: 'Rate history',
    cheapest: 'Cheapest', dearest: 'Dearest', firstTime: 'First time',
    dearer: 'mehngi', cheaper: 'sasti', perUnit: 'per', empty: 'No karyana recorded this month yet. Add the first item above.',
    saved: 'Karyana saved.', incomeSaved: 'Income saved.',
    fillAll: 'Pick an item and enter qty + rate per unit.',
    deleteTitle: 'Delete this karyana entry?', deleteLabel: 'Delete',
    copiedSaved: 'items saved.', noLast: 'No karyana found last month.',
    purchases: 'purchases', shop: 'Shop (optional)', cheapestShop: 'Cheapest shop',
    saving: 'saving', avgRate: 'Average rate', market: 'Market reference', city: 'City (you choose)',
    citySave: 'Save city', rateList: 'Rate list', rateSearch: 'Search item…', lastRate: 'Last rate', noRate: 'No rate yet', tapRate: 'Tap the rate to write a new one', newRate: 'New rate', undo: 'Undo', undone: 'Undone.', needsFix: 'Items to fix', duplicate: 'Recorded twice', rateSaved: 'New rate saved.', noMatch: 'No item found.', marketNone: 'Market rate not found. Pakistan has no official free daily karyana price source, so no stale or guessed price is shown. See your own shop comparison above for real saving.',
  };
}

function unitLabel(unit) {
  if (!isUrdu()) return unit;
  return { kg: 'کلو', litre: 'لیٹر', packet: 'پیکٹ', dozen: 'درجن', piece: 'عدد' }[unit] || unit;
}

function itemDisplay(choice) {
  if (!choice) return '';
  if (choice.urdu && choice.name) return isUrdu() ? `${choice.urdu} · ${choice.name}` : `${choice.name} · ${choice.urdu}`;
  return choice.name || choice.urdu || '';
}

function badgeHtml(item, L, esc) {
  if (!item.compare || item.compare.percent === null) {
    return `<span class="ds-chip ds-chip--info">${esc(L.firstTime)}</span>`;
  }
  const pct = item.compare.percent;
  if (pct > 0) return `<span class="ds-chip ds-chip--danger">▲ ${pct}% ${esc(L.dearer)}</span>`;
  if (pct < 0) return `<span class="ds-chip ds-chip--success">▼ ${Math.abs(pct)}% ${esc(L.cheaper)}</span>`;
  return `<span class="ds-chip ds-chip--pending">= ${esc(L.same)}</span>`;
}


function ensureRateStyle() {
  if (typeof document === 'undefined' || document.getElementById('hkRateStyle')) return;
  const style = document.createElement('style');
  style.id = 'hkRateStyle';
  style.textContent = '.hk-rate-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}'
    + '.hk-rate-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--line);border-radius:var(--ds-radius,12px);background:var(--surface)}'
    + '.hk-rate-main{flex:1 1 140px;min-width:0;display:grid;gap:2px}'
    + '.hk-rate-name{font-size:17px;font-weight:700;color:var(--ink);overflow-wrap:anywhere}'
    + '.hk-rate-date{color:var(--muted);font-size:12.5px}'
    + '.hk-rate-btn{min-height:48px;min-width:104px;display:grid;place-items:center;gap:0;padding:6px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);cursor:pointer}'
    + '.hk-rate-btn strong{font-size:18px;font-variant-numeric:tabular-nums}'
    + '.hk-rate-btn small{color:var(--muted)}'
    + '.hk-rate-hist{min-height:44px}'
    + '.hk-quick{display:flex;gap:6px;align-items:center}'
    + '.hk-quick input{width:104px;min-height:48px;font-size:16px;padding:6px 10px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink)}'
    + '.hk-quick-ok{min-width:48px;min-height:48px;font-size:18px}'
    + '.hk-fixbox{border:1px dashed var(--line);border-radius:var(--ds-radius,12px);padding:10px;margin:8px 0}'
    + '.hk-rate-history{flex:1 1 100%}'
    + '.hk-undo{align-items:center}';
  document.head.appendChild(style);
}

export function renderHomeKaryana(injected) {
  ensureRateStyle();
  helpers = injected;
  const view = document.getElementById('homeBudgetView');
  if (!view || !helpers) return;
  const { load, formatAmount, escapeHtml: esc, monthName, currentMonth } = helpers;
  const L = labels();
  const entries = load();
  const nowMonth = currentMonth();
  if (!state.month) state.month = nowMonth;
  const months = karyanaMonths(entries, nowMonth);
  if (!months.includes(state.month)) state.month = nowMonth;
  const summary = summarizeHomeMonth(entries, state.month);
  const choices = karyanaItemChoices(entries);
  const choiceByKey = new Map(choices.map(c => [`${c.name}|${c.unit}`, c]));
  if (!state.form.item && choices.length) {
    state.form.item = `${choices[0].name}|${choices[0].unit}`;
    state.form.unit = choices[0].unit;
  }
  const isCustom = state.form.item === '__custom__';
  const selectedChoice = isCustom ? null : choiceByKey.get(state.form.item);
  if (!state.form.unit) state.form.unit = selectedChoice?.unit || 'kg';
  const defaultDate = state.month === nowMonth ? helpers.today() : `${state.month}-01`;
  if (!state.form.date || state.form.date.slice(0, 7) !== state.month) state.form.date = defaultDate;
  const preview = karyanaAmount(state.form.qty, state.form.rate);
  const incomeValue = state.incomeInput !== null ? state.incomeInput : (summary.income ?? '');

  const change = summary.spendingChangePercent;
  const changeHtml = change === null ? '' : `<p class="hk-line"><span>${esc(L.vsPrev)}</span><strong class="${change > 0 ? 'ds-chip ds-chip--danger' : change < 0 ? 'ds-chip ds-chip--success' : ''}">${change > 0 ? '▲' : change < 0 ? '▼' : '='} ${Math.abs(change)}% ${esc(change > 0 ? L.more : change < 0 ? L.less : L.same)}</strong></p>`;
  const incomeHtml = summary.income === null ? '' : `
    <p class="hk-line"><span>${esc(L.left)}</span><strong class="${summary.left < 0 ? 'ds-chip ds-chip--danger' : 'ds-chip ds-chip--success'}">${esc(formatAmount(summary.left))}</strong></p>
    <p class="hk-line"><span>${esc(L.spentOfIncome)}</span><strong>${summary.spentPercent}%</strong></p>`;

  const itemRows = summary.items.map(item => {
    const choice = choiceByKey.get(`${item.name}|${item.unit}`)
      || choices.find(c => c.name.toLowerCase() === item.name.toLowerCase());
    const name = choice ? itemDisplay(choice) : item.name;
    const rateText = item.rate === null ? '' : `${formatAmount(item.rate)} ${L.perUnit} ${unitLabel(item.unit)}`;
    const expanded = state.expandedKey === item.key;
    let historyHtml = '';
    if (expanded) {
      const history = karyanaRateHistory(entries, item.name, item.unit);
      const rows = history.rows.map(h => `<li><div class="hk-line"><span>${esc(monthName(h.month))} · ${h.qty} ${esc(unitLabel(item.unit))}${h.count > 1 ? ` · ${h.count} ${esc(L.purchases)}` : ''}</span><strong>${esc(formatAmount(h.rate))}/${esc(unitLabel(item.unit))}${h.percent === null ? '' : ` <span class="${h.percent > 0 ? 'ds-chip ds-chip--danger' : h.percent < 0 ? 'ds-chip ds-chip--success' : ''}">${h.percent > 0 ? '▲' : h.percent < 0 ? '▼' : '='} ${Math.abs(h.percent)}%</span>`}</strong></div><div class="hk-bar"><span style="width:${h.barPercent}%"></span></div></li>`).join('');
      const extremes = history.cheapest && history.dearest
        ? `<p class="phase3-note">${esc(L.cheapest)}: ${esc(monthName(history.cheapest.month))} ${esc(formatAmount(history.cheapest.rate))} · ${esc(L.dearest)}: ${esc(monthName(history.dearest.month))} ${esc(formatAmount(history.dearest.rate))}</p>` : '';
      const shopCmp = karyanaShopComparison(entries, item.name, item.unit);
      const shopHtml = shopCmp.cheapest
        ? `<p class="phase3-note">${esc(L.cheapestShop)}: ${esc(shopCmp.cheapest.shopName)} · ${esc(formatAmount(shopCmp.cheapest.rate))}/${esc(unitLabel(item.unit))}${shopCmp.savingPercent ? ` · ${shopCmp.savingPercent}% ${esc(L.saving)}` : ''}</p>` : '';
      const purchaseRows = karyanaPurchases(entries, item.name, item.unit).map(pr => `<li class="hk-line"><span>${esc(pr.date)} · ${pr.qty} ${esc(unitLabel(item.unit))}${pr.shopName ? ` · ${esc(pr.shopName)}` : ''}</span><strong>${pr.rate === null ? esc(formatAmount(pr.total)) : `${esc(formatAmount(pr.rate))}/${esc(unitLabel(item.unit))}`}</strong></li>`).join('');
      historyHtml = `<div class="hk-history"><p class="phase3-note">${esc(L.history)} · ${esc(L.avgRate)}</p><ul>${rows}</ul>${extremes}${shopHtml}<ul>${purchaseRows}</ul></div>`;
    }
    return `<li class="home-budget-item">
      <div class="home-budget-item-head"><span>${esc(name)}</span><strong class="home-budget-item-amount">${esc(formatAmount(item.total))}</strong></div>
      <div class="hk-line"><span>${item.qty} ${esc(unitLabel(item.unit))}${item.count > 1 ? ` · ${item.count} ${esc(L.purchases)}` : ''}${rateText ? ` · ${esc(rateText)}` : ''}</span>${badgeHtml(item, L, esc)}</div>
      <div class="form-actions">
        <button type="button" class="secondary-button" data-hk-history="${esc(item.key)}" aria-expanded="${expanded}">${esc(L.history)}</button>
        <button type="button" class="secondary-button" data-hk-delete="${esc(item.key)}" aria-label="${esc(L.deleteLabel)} ${esc(item.name)}">🗑️</button>
      </div>${historyHtml}</li>`;
  }).join('');

  const draftHtml = state.draft === null ? '' : `
    <div>
      ${state.draft.rows.map((row, index) => `<div class="phase3-form">
        <strong>${esc(row.name)} <small>(${esc(unitLabel(row.unit))})</small></strong>
        <label>${esc(L.qty)}<input type="number" min="0" step="any" inputmode="decimal" data-hk-draft-qty="${index}" value="${esc(row.qty)}"></label>
        <label>${esc(L.rate)}<input type="number" min="0" step="any" inputmode="decimal" data-hk-draft-rate="${index}" value="${esc(row.unitRate || '')}"></label>
        <button type="button" class="secondary-button" data-hk-draft-remove="${index}">${esc(L.remove)}</button>
      </div>`).join('')}
      <div class="form-actions">
        <button type="button" class="primary-button" id="hkDraftSaveAll">${esc(L.saveAll)}</button>
        <button type="button" class="secondary-button" id="hkDraftCancel">${esc(L.cancel)}</button>
      </div>
    </div>`;


  const rateRowsAll = karyanaRateList(entries);
  const rateRows = searchKaryanaRateList(rateRowsAll, state.rateSearch);
  const fixRows = rateRowsAll.filter(row => row.needsFix);
  const rateRowHtml = row => {
    const display = row.urdu ? (isUrdu() ? `${row.urdu} · ${row.name}` : `${row.name} · ${row.urdu}`) : row.name;
    const pct = row.percent === null ? '' : ` <span class="${row.percent > 0 ? 'ds-chip ds-chip--danger' : row.percent < 0 ? 'ds-chip ds-chip--success' : ''}">${row.percent > 0 ? '▲' : row.percent < 0 ? '▼' : '='} ${Math.abs(row.percent)}%</span>`;
    const rateBtn = state.quickKey === row.key
      ? `<span class="hk-quick"><input id="hkQuickRate" type="number" min="0" step="any" inputmode="decimal" value="${esc(state.quickRate)}" placeholder="${esc(L.newRate)}" aria-label="${esc(L.newRate)} ${esc(row.name)}"><button type="button" class="primary-button hk-quick-ok" data-hk-quick-save="${esc(row.key)}" aria-label="${esc(L.save)}">✓</button><button type="button" class="secondary-button hk-quick-ok" data-hk-quick-cancel aria-label="${esc(L.cancel)}">✕</button></span>`
      : `<button type="button" class="hk-rate-btn" data-hk-quick="${esc(row.key)}" aria-label="${esc(L.tapRate)}: ${esc(row.name)}"><strong>${row.rate === null ? esc(L.noRate) : esc(formatAmount(row.rate))}</strong><small>${esc(L.perUnit)} ${esc(unitLabel(row.unit))}</small></button>`;
    return `<li class="hk-rate-row">
      <div class="hk-rate-main"><span class="hk-rate-name">${esc(display)}${pct}</span>
      <small class="hk-rate-date">${row.lastDate ? `${esc(L.lastRate)}: ${esc(row.lastDate)}${row.lastShop ? ` · ${esc(row.lastShop)}` : ''}` : esc(L.noRate)}${row.needsFix === 'duplicate' ? ` · ${esc(L.duplicate)}` : ''}</small></div>
      ${rateBtn}
      <button type="button" class="secondary-button hk-rate-hist" data-hk-rate-history="${esc(row.key)}" aria-expanded="${state.expandedKey === row.key}">${esc(L.history)}</button>
      ${state.expandedKey === row.key ? rateHistoryHtml(row) : ''}
    </li>`;
  };
  const rateHistoryHtml = row => {
    const history = karyanaRateHistory(entries, row.name, row.unit);
    const rows = history.rows.map(h => `<li><div class="hk-line"><span>${esc(monthName(h.month))} · ${h.qty} ${esc(unitLabel(row.unit))}</span><strong>${esc(formatAmount(h.rate))}/${esc(unitLabel(row.unit))}</strong></div><div class="hk-bar"><span style="width:${h.barPercent}%"></span></div></li>`).join('');
    const purchases = karyanaPurchases(entries, row.name, row.unit).map(pr => `<li class="hk-line"><span>${esc(pr.date)} · ${pr.qty} ${esc(unitLabel(row.unit))}${pr.shopName ? ` · ${esc(pr.shopName)}` : ''}</span><strong>${pr.rate === null ? esc(formatAmount(pr.total)) : `${esc(formatAmount(pr.rate))}/${esc(unitLabel(row.unit))}`}</strong></li>`).join('');
    return `<div class="hk-history hk-rate-history"><ul>${rows}</ul><ul>${purchases}</ul></div>`;
  };
  const rateListHtml = `
    <h4>${esc(L.rateList)}</h4>
    <div class="phase3-form"><label class="form-wide"><input id="hkRateSearch" type="search" autocomplete="off" value="${esc(state.rateSearch)}" placeholder="${esc(L.rateSearch)}" aria-label="${esc(L.rateSearch)}"></label></div>
    ${state.undoId ? `<p class="hk-line hk-undo"><span>${esc(L.rateSaved)} ${esc(state.undoName)}</span><button type="button" class="secondary-button" id="hkUndo">${esc(L.undo)}</button></p>` : ''}
    ${(() => { const mainRows = state.rateSearch ? rateRows : rateRows.filter(row => !row.needsFix);
      return mainRows.length ? `<ul class="hk-rate-list">${mainRows.map(rateRowHtml).join('')}</ul>` : (state.rateSearch ? `<p class="empty-state">${esc(L.noMatch)}</p>` : ''); })()}
    ${fixRows.length && !state.rateSearch ? `<div class="hk-fixbox"><p class="phase3-note"><strong>${esc(L.needsFix)} (${fixRows.length})</strong></p><ul class="hk-rate-list">${fixRows.map(rateRowHtml).join('')}</ul></div>` : ''}`;

  let card = document.getElementById('homeKaryanaCard');
  if (!card) {
    card = document.createElement('section');
    card.id = 'homeKaryanaCard';
    card.className = 'table-card hk-card';
    const anchor = document.getElementById('homeBudgetMonthsCard');
    if (anchor?.parentNode) anchor.parentNode.insertBefore(card, anchor);
    else view.appendChild(card);
  }
  card.innerHTML = `
    <div class="table-heading"><div><p class="eyebrow">${esc(L.eyebrow)}</p><h3>${esc(L.title)}</h3></div></div>
    ${rateListHtml}
    <div class="phase3-form"><label>${esc(L.month)}
      <select id="hkMonth">${months.map(m => `<option value="${esc(m)}"${m === state.month ? ' selected' : ''}>${esc(monthName(m))}</option>`).join('')}</select>
    </label></div>
    <p class="hk-line hk-big"><span>${esc(L.karyanaTotal)}</span><strong>${esc(formatAmount(summary.karyanaTotal))}</strong></p>
    <p class="hk-line"><span>${esc(L.food)}</span><strong>${esc(formatAmount(summary.groups.food))}</strong></p>
    <p class="hk-line"><span>${esc(L.safai)}</span><strong>${esc(formatAmount(summary.groups.safai))}</strong></p>
    <p class="hk-line"><span>${esc(L.deegar)}</span><strong>${esc(formatAmount(summary.groups.deegar))}</strong></p>
    <p class="hk-line"><span>${esc(L.spending)}</span><strong>${esc(formatAmount(summary.spendingTotal))}</strong></p>
    ${changeHtml}${incomeHtml}
    <div class="phase3-form">
      <label>${esc(L.income)}
        <input id="hkIncome" type="number" min="0" step="any" inputmode="decimal" value="${esc(incomeValue)}" placeholder="0">
      </label>
      <div class="form-actions"><button type="button" class="secondary-button" id="hkIncomeSave">${esc(L.incomeSave)}</button></div>
    </div>
    <h4>${esc(L.addTitle)}</h4>
    <div class="phase3-form">
      <label class="form-wide">${esc(L.item)}
        <select id="hkItem">${choices.map(c => `<option value="${esc(`${c.name}|${c.unit}`)}"${`${c.name}|${c.unit}` === state.form.item ? ' selected' : ''}>${esc(itemDisplay(c))}</option>`).join('')}<option value="__custom__"${isCustom ? ' selected' : ''}>${esc(L.customItem)}</option></select>
      </label>
      ${isCustom ? `<label >${esc(L.customName)}<input id="hkCustomName" type="text" maxlength="80" autocomplete="off" value="${esc(state.form.customName)}"></label>
      <label >${esc(L.group)}<select id="hkCustomGroup">${KARYANA_GROUPS.map(g => `<option value="${g}"${g === state.form.customGroup ? ' selected' : ''}>${esc(L[g])}</option>`).join('')}</select></label>` : ''}
      <label >${esc(L.qty)}<input id="hkQty" type="number" min="0" step="any" inputmode="decimal" value="${esc(state.form.qty)}" placeholder="1"></label>
      <label >${esc(L.unit)}<select id="hkUnit">${KARYANA_UNITS.map(u => `<option value="${u}"${u === state.form.unit ? ' selected' : ''}>${esc(unitLabel(u))}</option>`).join('')}</select></label>
      <label >${esc(L.rate)}<input id="hkRate" type="number" min="0" step="any" inputmode="decimal" value="${esc(state.form.rate)}" placeholder="0"></label>
      <label >${esc(L.date)}<input id="hkDate" type="date" value="${esc(state.form.date)}"></label>
      <label >${esc(L.shop)}<input id="hkShop" type="text" maxlength="80" autocomplete="off" list="hkShops" value="${esc(state.form.shopName)}"><datalist id="hkShops">${karyanaShopChoices(entries).map(shop => `<option value="${esc(shop)}"></option>`).join('')}</datalist></label>
    </div>
    <p class="hk-line"><span>${esc(L.total)}</span><strong id="hkPreview">${preview === null ? '—' : esc(formatAmount(preview))}</strong></p>
    <div class="form-actions">
      <button type="button" class="primary-button" id="hkSave">${esc(L.save)}</button>
      <button type="button" class="secondary-button" id="hkCopyLast">${esc(L.copyLast)}</button>
    </div>
    ${draftHtml}
    <h4>${esc(L.market)}</h4>
    <div class="phase3-form"><label>${esc(L.city)}<input id="hkCity" type="text" maxlength="60" autocomplete="off" value="${esc(state.cityInput !== null ? state.cityInput : karyanaMarketCity(entries))}"></label>
    <div class="form-actions"><button type="button" class="secondary-button" id="hkCitySave">${esc(L.citySave)}</button></div></div>
    <p class="phase3-note">${KARYANA_MARKET_REFERENCE.available ? esc(`${KARYANA_MARKET_REFERENCE.source} · ${KARYANA_MARKET_REFERENCE.date}`) : esc(L.marketNone)}</p>
    ${summary.items.length ? `<ul class="home-budget-list">${itemRows}</ul>` : `<p class="empty-state">${esc(L.empty)}</p>`}`;

  bind(card, summary, choices, choiceByKey, L, rateRowsAll);
}

function bind(card, summary, choices, choiceByKey, L, rateRowsAll) {
  const { load, save, addExpense, deleteExpense, updateExpense, toast, appConfirm, rerender } = helpers;
  const $ = id => card.querySelector(`#${id}`);


  $('hkRateSearch')?.addEventListener('input', e => {
    state.rateSearch = e.currentTarget.value;
    const pos = e.currentTarget.selectionStart;
    rerender();
    const input = document.getElementById('hkRateSearch');
    if (input) { input.focus(); try { input.setSelectionRange(pos, pos); } catch { /* search inputs may refuse */ } }
  });
  card.querySelectorAll('[data-hk-quick]').forEach(button => button.addEventListener('click', e => {
    const row = (rateRowsAll || []).find(r => r.key === e.currentTarget.dataset.hkQuick);
    state.quickKey = e.currentTarget.dataset.hkQuick;
    state.quickRate = row && row.rate !== null ? String(row.rate) : '';
    rerender();
    document.getElementById('hkQuickRate')?.focus();
    document.getElementById('hkQuickRate')?.select?.();
  }));
  card.querySelectorAll('[data-hk-quick-cancel]').forEach(button => button.addEventListener('click', () => {
    state.quickKey = null; state.quickRate = ''; rerender();
  }));
  $('hkQuickRate')?.addEventListener('input', e => { state.quickRate = e.currentTarget.value; });
  $('hkQuickRate')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') card.querySelector('[data-hk-quick-save]')?.click();
    if (e.key === 'Escape') { state.quickKey = null; state.quickRate = ''; rerender(); }
  });
  card.querySelectorAll('[data-hk-quick-save]').forEach(button => button.addEventListener('click', e => {
    const row = (rateRowsAll || []).find(r => r.key === e.currentTarget.dataset.hkQuickSave);
    const entry = karyanaQuickRateEntry(row, state.quickRate, helpers.today());
    if (!entry) { toast(L.fillAll); return; }
    try {
      const before = load();
      const after = addExpense(before, entry);
      const added = after.find(en => !before.some(b => b.id === en.id));
      save(after);
      state.undoId = added ? added.id : null;
      state.undoName = row.name;
      state.quickKey = null; state.quickRate = '';
      toast(L.rateSaved);
      rerender();
    } catch (error) { toast(error.message); }
  }));
  $('hkUndo')?.addEventListener('click', () => {
    if (!state.undoId) return;
    try {
      save(deleteExpense(load(), state.undoId));
      state.undoId = null; state.undoName = '';
      toast(L.undone);
      rerender();
    } catch (error) { toast(error.message); }
  });
  card.querySelectorAll('[data-hk-rate-history]').forEach(button => button.addEventListener('click', e => {
    const key = e.currentTarget.dataset.hkRateHistory;
    state.expandedKey = state.expandedKey === key ? null : key;
    rerender();
  }));
  $('hkMonth')?.addEventListener('change', event => {
    state.month = event.currentTarget.value;
    state.draft = null;
    state.incomeInput = null;
    state.form.date = '';
    rerender();
  });
  $('hkIncome')?.addEventListener('input', event => { state.incomeInput = event.currentTarget.value; });
  $('hkIncomeSave')?.addEventListener('click', () => {
    const amount = Number($('hkIncome')?.value);
    let entries = load();
    const existing = entries.find(e => e.kind === 'income' && String(e.date).slice(0, 7) === state.month);
    try {
      if (!Number.isFinite(amount) || amount <= 0) {
        if (existing) entries = deleteExpense(entries, existing.id);
      } else if (existing) {
        entries = updateExpense(entries, existing.id, {
          date: `${state.month}-01`, amount, category: HOME_INCOME_CATEGORY, notes: '', kind: 'income',
        });
      } else {
        entries = addExpense(entries, {
          date: `${state.month}-01`, amount, category: HOME_INCOME_CATEGORY, notes: '', kind: 'income',
        });
      }
      save(entries);
      state.incomeInput = null;
      toast(L.incomeSaved);
      rerender();
    } catch (error) { toast(error.message); }
  });

  $('hkItem')?.addEventListener('change', event => {
    state.form.item = event.currentTarget.value;
    const choice = choiceByKey.get(state.form.item);
    if (choice) state.form.unit = choice.unit;
    rerender();
  });
  $('hkCustomName')?.addEventListener('input', e => { state.form.customName = e.currentTarget.value; });
  $('hkCustomGroup')?.addEventListener('change', e => { state.form.customGroup = e.currentTarget.value; });
  const previewUpdate = () => {
    const el = $('hkPreview');
    const amount = karyanaAmount(state.form.qty, state.form.rate);
    if (el) el.textContent = amount === null ? '—' : helpers.formatAmount(amount);
  };
  $('hkQty')?.addEventListener('input', e => { state.form.qty = e.currentTarget.value; previewUpdate(); });
  $('hkRate')?.addEventListener('input', e => { state.form.rate = e.currentTarget.value; previewUpdate(); });
  $('hkUnit')?.addEventListener('change', e => { state.form.unit = e.currentTarget.value; });
  $('hkDate')?.addEventListener('input', e => { state.form.date = e.currentTarget.value; });
  $('hkShop')?.addEventListener('input', e => { state.form.shopName = e.currentTarget.value; });
  $('hkCity')?.addEventListener('input', e => { state.cityInput = e.currentTarget.value; });
  $('hkCitySave')?.addEventListener('click', () => {
    const city = ($('hkCity')?.value || '').trim();
    let list = load();
    const existing = list.find(e => e.kind === 'karyana-settings');
    try {
      if (existing) list = updateExpense(list, existing.id, { date: existing.date, amount: 1, category: 'Karyana settings', notes: '', kind: 'karyana-settings', city });
      else if (city) list = addExpense(list, { date: helpers.today(), amount: 1, category: 'Karyana settings', notes: '', kind: 'karyana-settings', city });
      save(list); state.cityInput = null; rerender();
    } catch (error) { toast(error.message); }
  });

  $('hkSave')?.addEventListener('click', () => {
    const isCustom = state.form.item === '__custom__';
    const choice = isCustom ? null : choiceByKey.get(state.form.item);
    const itemName = isCustom ? state.form.customName.trim() : (choice?.name || '');
    const group = isCustom ? state.form.customGroup : (choice?.group || 'deegar');
    const qty = Number(state.form.qty);
    const unitRate = Number(state.form.rate);
    const amount = karyanaAmount(qty, unitRate);
    if (!itemName || amount === null) { toast(L.fillAll); return; }
    try {
      save(addExpense(load(), {
        date: state.form.date, amount, category: KARYANA_CATEGORY, notes: '',
        itemName, qty, unit: state.form.unit, unitRate, itemGroup: group, shopName: state.form.shopName.trim(),
      }));
      state.form.qty = '';
      state.form.rate = '';
      if (isCustom) { state.form.item = `${itemName}|${state.form.unit}`; state.form.customName = ''; }
      toast(L.saved);
      rerender();
    } catch (error) { toast(error.message); }
  });

  $('hkCopyLast')?.addEventListener('click', () => {
    const draft = copyLastMonthDraft(load(), state.month);
    if (!draft.rows.length) { toast(L.noLast); return; }
    state.draft = draft;
    rerender();
  });
  card.querySelectorAll('[data-hk-draft-qty]').forEach(input => input.addEventListener('input', e => {
    state.draft.rows[Number(e.currentTarget.dataset.hkDraftQty)].qty = e.currentTarget.value;
  }));
  card.querySelectorAll('[data-hk-draft-rate]').forEach(input => input.addEventListener('input', e => {
    state.draft.rows[Number(e.currentTarget.dataset.hkDraftRate)].unitRate = e.currentTarget.value;
  }));
  card.querySelectorAll('[data-hk-draft-remove]').forEach(button => button.addEventListener('click', e => {
    state.draft.rows.splice(Number(e.currentTarget.dataset.hkDraftRemove), 1);
    rerender();
  }));
  $('hkDraftCancel')?.addEventListener('click', () => { state.draft = null; rerender(); });
  $('hkDraftSaveAll')?.addEventListener('click', () => {
    let entries = load();
    let savedCount = 0;
    const date = state.form.date || `${state.month}-01`;
    for (const row of state.draft.rows) {
      const qty = Number(row.qty);
      const unitRate = Number(row.unitRate);
      const amount = karyanaAmount(qty, unitRate);
      if (!row.name || amount === null) continue;
      entries = addExpense(entries, {
        date, amount, category: KARYANA_CATEGORY, notes: '',
        itemName: row.name, qty, unit: row.unit, unitRate, itemGroup: row.group,
      });
      savedCount += 1;
    }
    save(entries);
    state.draft = null;
    toast(`${savedCount} ${L.copiedSaved}`);
    rerender();
  });

  card.querySelectorAll('[data-hk-history]').forEach(button => button.addEventListener('click', e => {
    const key = e.currentTarget.dataset.hkHistory;
    state.expandedKey = state.expandedKey === key ? null : key;
    rerender();
  }));
  card.querySelectorAll('[data-hk-delete]').forEach(button => button.addEventListener('click', async e => {
    const item = summary.items.find(row => row.key === e.currentTarget.dataset.hkDelete);
    if (!item) return;
    const ok = await appConfirm({
      tone: 'danger', title: L.deleteTitle,
      subject: `${item.name} · ${helpers.formatAmount(item.total)}`,
      confirmLabel: L.deleteLabel,
    });
    if (!ok) return;
    try {
      let entries = load();
      for (const id of item.ids) entries = deleteExpense(entries, id);
      save(entries);
      rerender();
    } catch (error) { toast(error.message); }
  }));
}
