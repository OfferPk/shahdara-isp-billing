/**
 * missing-bill-leak.js — Chief Gemini HAAN 2027-01-02 (15:01):
 * Missing-bill leak board.
 *
 * Har mahina woh active customer jin ka bill abhi tak nahi bana,
 * sirf aggregate ginti area/package satah par — taake bill na
 * bannay se jo wasooli chhoot rahi hai woh nazar aaye. Zaati data
 * board par kabhi nahi: na naam, na number, na account; sirf
 * ginti, mutawaqqa raqam aur area/package jama.
 *
 * Ek sach, mojooda record se khudkaar:
 * - Bill bana hai = us mahine ka priced bill (core isPricedBill,
 *   canonical mahina shakl). Unpriced bill satar bill nahi hai —
 *   woh leak ki alag qism hai.
 * - Active = archived/deleted nahi, free connection nahi, us
 *   mahine billing paused nahi, billingStartMonth aa chuka hai,
 *   service offline (disconnect) nahi. Har bahar rakhi qism ki
 *   ginti imaandaari se alag dikhti hai, leak mein chhupi nahi.
 * - Mutawaqqa raqam = applicablePriceForMonth (seasonal + price
 *   schedule, auto-generator wala wohi sach), warna saved selling
 *   amount; dono na hon to raqam ghair-maloom ginti alag.
 * - Advance cover: allocation engine ka unapplied credit mutawaqqa
 *   raqam ke barabar ya zyada ho to customer leak nahi, "advance
 *   se dhaka" alag ginti hai (missingCurrentMonthBillDue wala
 *   qaida: aane walay mahine ke liye rakha credit is mahine ka
 *   nahi gina jata). Juzvi advance leak hi rehta hai.
 * - Duplicate hisaab nahi: ek customer ek dafa (id dohri satar
 *   ek), ek mahine ke dohray bill ek bill.
 *
 * Ye module record kabhi nahi badalta; board sirf parhta hai.
 */
import {
  canonicalBillMonth, canonicalMoneyCents, isArchivedCustomer,
  isFreeConnectionCustomer, isPricedBill, serviceStatusBucket,
  calculatePaymentAllocations,
} from './core.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { isBillingPaused } from './pause-billing.js';

function isRow(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function cleanText(value, max = 80) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}
function flagOn(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1', 'yes'].includes(value.trim().toLowerCase()));
}
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function missingBillMoney(cents) {
  const value = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${value.toLocaleString('en-PK', { maximumFractionDigits: value % 1 ? 2 : 0 })}`;
}
function shiftMonthKey(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number);
  const total = year * 12 + (monthNumber - 1) + delta;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}

/** Advance credit (unapplied) har customer ke liye, is mahine tak ka. */
function advanceCreditByCustomer(state, month, allocations) {
  const byCustomer = new Map();
  let alloc = allocations;
  if (!alloc?.byPaymentId) {
    try { alloc = calculatePaymentAllocations(state); } catch { alloc = null; }
  }
  if (!alloc?.byPaymentId) return byCustomer;
  for (const ledger of alloc.byPaymentId.values()) {
    if (!isRow(ledger) || !(ledger.unappliedCreditCents > 0)) continue;
    const targetMonth = canonicalBillMonth(ledger.targetMonth);
    if (targetMonth && targetMonth > month) continue;
    const id = cleanText(String(ledger.customerId ?? ''), 120);
    if (!id) continue;
    byCustomer.set(id, (byCustomer.get(id) ?? 0) + ledger.unappliedCreditCents);
  }
  return byCustomer;
}

function expectedPriceCents(customer, month) {
  let price = null;
  try { price = applicablePriceForMonth(customer, month); } catch { price = null; }
  let cents = canonicalMoneyCents(price);
  if (cents === null || cents <= 0) cents = canonicalMoneyCents(customer.monthlySellingAmount);
  return cents !== null && cents > 0 ? cents : null;
}

/**
 * Ek mahine ka missing-bill board. Pure function, state nahi
 * badalta. allocations de dein to engine dobara nahi chalta.
 */
export function buildMissingBillBoard(state, month, allocations = null) {
  const canonicalMonth = canonicalBillMonth(month);
  const empty = {
    month: canonicalMonth ?? '',
    eligible: 0, billed: 0, leak: 0, noBill: 0, unpricedBill: 0,
    advanceCovered: 0, partialAdvance: 0, unknownPrice: 0,
    leakExpectedCents: 0, leakSharePercent: null,
    excluded: { archived: 0, free: 0, paused: 0, notStarted: 0, offline: 0 },
    byArea: [], byPackage: [],
  };
  if (!canonicalMonth || !isRow(state) || !Array.isArray(state.customers)) return empty;
  month = canonicalMonth;
  const advanceByCustomer = advanceCreditByCustomer(state, month, allocations);
  const board = { ...empty, excluded: { ...empty.excluded } };
  const areaMap = new Map();
  const packageMap = new Map();
  const seenIds = new Set();
  const bump = (map, label, cents) => {
    const key = label || '—';
    const row = map.get(key) ?? { label: key, leak: 0, expectedCents: 0 };
    row.leak += 1;
    row.expectedCents += cents ?? 0;
    map.set(key, row);
  };
  for (const customer of state.customers) {
    if (!isRow(customer)) continue;
    const id = cleanText(String(customer.id ?? ''), 120);
    if (id) {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
    }
    if (isArchivedCustomer(customer) || flagOn(customer.deleted)) { board.excluded.archived += 1; continue; }
    if (isFreeConnectionCustomer(customer)) { board.excluded.free += 1; continue; }
    const billingStartMonth = canonicalBillMonth(customer.billingStartMonth);
    if (billingStartMonth && billingStartMonth > month) { board.excluded.notStarted += 1; continue; }
    if (isBillingPaused(customer, month)) { board.excluded.paused += 1; continue; }
    if (serviceStatusBucket(customer) === 'offline') { board.excluded.offline += 1; continue; }
    board.eligible += 1;
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    const monthBills = bills.filter((bill) => isRow(bill) && canonicalBillMonth(bill.month) === month);
    if (monthBills.some((bill) => isPricedBill(bill))) { board.billed += 1; continue; }
    const expectedCents = expectedPriceCents(customer, month);
    const advanceCents = id ? (advanceByCustomer.get(id) ?? 0) : 0;
    if (expectedCents !== null && advanceCents >= expectedCents) {
      board.advanceCovered += 1;
      continue;
    }
    board.leak += 1;
    if (monthBills.length) board.unpricedBill += 1; else board.noBill += 1;
    if (expectedCents === null) board.unknownPrice += 1;
    else board.leakExpectedCents += expectedCents;
    if (advanceCents > 0) board.partialAdvance += 1;
    bump(areaMap, cleanText(customer.mohalla) || cleanText(customer.area), expectedCents);
    bump(packageMap, cleanText(customer.packageSpeed), expectedCents);
  }
  const sortRows = (map) => [...map.values()]
    .sort((a, b) => b.leak - a.leak || b.expectedCents - a.expectedCents || a.label.localeCompare(b.label))
    .slice(0, 12);
  board.byArea = sortRows(areaMap);
  board.byPackage = sortRows(packageMap);
  board.leakSharePercent = board.eligible > 0
    ? Math.round((board.leak / board.eligible) * 1000) / 10
    : null;
  return board;
}

/** Is mahina + pichla mahina farq, ek hi hisaab se. */
export function missingBillBoardWithPrevious(state, month, allocations = null) {
  const current = buildMissingBillBoard(state, month, allocations);
  const previous = current.month
    ? buildMissingBillBoard(state, shiftMonthKey(current.month, -1), allocations)
    : buildMissingBillBoard(state, '', allocations);
  return { current, previous, leakDelta: current.leak - previous.leak };
}

export function missingBillStyle() {
  return `.miss-bill-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.miss-bill-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.miss-bill-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.miss-bill-rows{display:grid;gap:4px;margin:8px 0}`
    + `.miss-bill-row{display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:center;font-size:12px}`
    + `.miss-bill-row strong{font-size:13px}`
    + `.miss-bill-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.miss-bill-actions button{min-height:44px}`;
}

function rowsHtml(rows, label) {
  if (!rows.length) return '';
  const items = rows.map((row) => `<div class="miss-bill-row"><span dir="auto">${escapeHtml(row.label)}</span>`
    + `<strong>${row.leak}</strong><span><bdi>${escapeHtml(missingBillMoney(row.expectedCents))}</bdi></span></div>`).join('');
  return `<p class="ds-note-text">${escapeHtml(label)}</p><div class="miss-bill-rows">${items}</div>`;
}

export function missingBillBoardHtml(view, labels = {}) {
  const current = view?.current ?? buildMissingBillBoard(null, '');
  const previous = view?.previous ?? buildMissingBillBoard(null, '');
  const label = (key, fallback) => (typeof labels?.[key] === 'string' && labels[key].trim() ? labels[key] : fallback);
  const cell = (key, fallback, value) => `<div><dt>${escapeHtml(label(key, fallback))}</dt><dd><bdi>${escapeHtml(value)}</bdi></dd></div>`;
  const delta = view && Number.isFinite(view.leakDelta)
    ? (view.leakDelta > 0 ? `+${view.leakDelta}` : String(view.leakDelta))
    : '0';
  const share = current.leakSharePercent === null ? '—' : `${current.leakSharePercent}%`;
  return `<dl class="miss-bill-grid">`
    + cell('leak', 'Active customers without this month bill', String(current.leak))
    + cell('expected', 'Expected amount not billed', missingBillMoney(current.leakExpectedCents))
    + cell('eligible', 'Eligible active customers', String(current.eligible))
    + cell('billed', 'Bill already made', String(current.billed))
    + cell('share', 'Leak share of eligible', share)
    + cell('previous', 'Leak last month (change)', `${previous.leak} (${delta})`)
    + cell('noBill', 'No bill row at all', String(current.noBill))
    + cell('unpriced', 'Bill row without price', String(current.unpricedBill))
    + cell('advanceCovered', 'Covered by advance credit', String(current.advanceCovered))
    + cell('partialAdvance', 'Partial advance, still missing', String(current.partialAdvance))
    + cell('unknownPrice', 'Price not recorded', String(current.unknownPrice))
    + cell('excluded', 'Not counted (archived/free/paused/offline/not started)',
      `${current.excluded.archived}/${current.excluded.free}/${current.excluded.paused}/${current.excluded.offline}/${current.excluded.notStarted}`)
    + `</dl>`
    + rowsHtml(current.byArea, label('byArea', 'Leak by area (count · expected)'))
    + rowsHtml(current.byPackage, label('byPackage', 'Leak by package (count · expected)'));
}

export function missingBillCsv(view) {
  const current = view?.current ?? buildMissingBillBoard(null, '');
  const lines = [
    'month,eligible,billed,leak,no_bill,unpriced_bill,advance_covered,partial_advance,unknown_price,leak_expected_pkr,excluded_archived,excluded_free,excluded_paused,excluded_offline,excluded_not_started',
    [current.month, current.eligible, current.billed, current.leak, current.noBill,
      current.unpricedBill, current.advanceCovered, current.partialAdvance, current.unknownPrice,
      (current.leakExpectedCents / 100).toFixed(2), current.excluded.archived, current.excluded.free,
      current.excluded.paused, current.excluded.offline, current.excluded.notStarted].join(','),
    'section,label,leak,expected_pkr',
  ];
  const csvCell = (value) => `"${String(value).replace(/"/g, '""')}"`;
  for (const row of current.byArea) lines.push(['area', csvCell(row.label), row.leak, (row.expectedCents / 100).toFixed(2)].join(','));
  for (const row of current.byPackage) lines.push(['package', csvCell(row.label), row.leak, (row.expectedCents / 100).toFixed(2)].join(','));
  return `${lines.join('\n')}\n`;
}
export function missingBillFilename(month) {
  const safe = canonicalBillMonth(month) ?? 'month';
  return `missing-bill-leak-${safe}.csv`;
}
