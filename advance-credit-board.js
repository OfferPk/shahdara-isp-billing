/**
 * advance-credit-board.js — Chief Gemini HAAN 20:01: Advance
 * credit balance board, aggregate area/package satah.
 *
 * Duplicate audit: advance-dashboard Home KPI kul held + naam
 * dialog hai, No.15 khatam-honay reminder shortfall hai — area/
 * package aggregate aur targetMonth taqseem (agla bill / aane
 * wala mahina / baghair target) board nahi tha, yehi asal gap.
 *
 * Ek sach: allocation engine unapplied credit + targetMonth.
 * Board sirf aggregate, zaati data kabhi nahi. Record badalta nahi.
 */
import {
  canonicalBillMonth, isArchivedCustomer, isFreeConnectionCustomer,
  calculatePaymentAllocations,
} from './core.js';

function isRow(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function clean(v, max = 80) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function advanceCreditMoney(cents) {
  const v = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${v.toLocaleString('en-PK', { maximumFractionDigits: v % 1 ? 2 : 0 })}`;
}
function nextMonth(month) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + m;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function buildAdvanceCreditBoard(state, month, allocations = null) {
  const canonical = canonicalBillMonth(month);
  const board = {
    month: canonical ?? '', nextMonth: canonical ? nextMonth(canonical) : '',
    holders: 0, totalCreditCents: 0,
    dueNextCents: 0, futureCents: 0, untargetedCents: 0,
    dueNextHolders: 0, futureHolders: 0, untargetedHolders: 0,
    byArea: [], byPackage: [], byTargetMonth: [],
  };
  if (!canonical || !isRow(state) || !Array.isArray(state.customers)) return board;
  let alloc = allocations;
  if (!alloc?.byPaymentId) { try { alloc = calculatePaymentAllocations(state); } catch { alloc = null; } }
  if (!alloc?.byPaymentId) return board;
  const customersById = new Map();
  for (const customer of state.customers) {
    if (!isRow(customer)) continue;
    const id = clean(String(customer.id ?? ''), 120);
    if (id && !customersById.has(id)) customersById.set(id, customer);
  }
  const perCustomer = new Map();
  const targetMap = new Map();
  for (const ledger of alloc.byPaymentId.values()) {
    if (!isRow(ledger) || !(ledger.unappliedCreditCents > 0)) continue;
    const id = clean(String(ledger.customerId ?? ''), 120);
    const customer = customersById.get(id);
    if (!customer || isArchivedCustomer(customer) || isFreeConnectionCustomer(customer)) continue;
    const cents = ledger.unappliedCreditCents;
    const target = canonicalBillMonth(ledger.targetMonth);
    let entry = perCustomer.get(id);
    if (!entry) {
      entry = { customer, total: 0, dueNext: 0, future: 0, untargeted: 0 };
      perCustomer.set(id, entry);
    }
    entry.total += cents;
    if (!target) { entry.untargeted += cents; board.untargetedCents += cents; }
    else if (target <= board.nextMonth) { entry.dueNext += cents; board.dueNextCents += cents; }
    else { entry.future += cents; board.futureCents += cents; }
    const targetLabel = target ?? 'untargeted';
    const tRow = targetMap.get(targetLabel) ?? { label: targetLabel, creditCents: 0, holders: new Set() };
    tRow.creditCents += cents; tRow.holders.add(id);
    targetMap.set(targetLabel, tRow);
  }
  const areaMap = new Map(); const packageMap = new Map();
  const bump = (map, label, cents) => {
    const key = label || '—';
    const row = map.get(key) ?? { label: key, holders: 0, creditCents: 0 };
    row.holders += 1; row.creditCents += cents;
    map.set(key, row);
  };
  for (const entry of perCustomer.values()) {
    board.holders += 1;
    board.totalCreditCents += entry.total;
    if (entry.dueNext > 0) board.dueNextHolders += 1;
    if (entry.future > 0) board.futureHolders += 1;
    if (entry.untargeted > 0) board.untargetedHolders += 1;
    bump(areaMap, clean(entry.customer.mohalla) || clean(entry.customer.area), entry.total);
    bump(packageMap, clean(entry.customer.packageSpeed), entry.total);
  }
  const sortRows = (map) => [...map.values()]
    .sort((a, b) => b.creditCents - a.creditCents || b.holders - a.holders || a.label.localeCompare(b.label))
    .slice(0, 12);
  board.byArea = sortRows(areaMap);
  board.byPackage = sortRows(packageMap);
  board.byTargetMonth = [...targetMap.values()]
    .map((row) => ({ label: row.label, creditCents: row.creditCents, holders: row.holders.size }))
    .sort((a, b) => a.label.localeCompare(b.label)).slice(0, 12);
  return board;
}

export function advanceCreditStyle() {
  return `.adv-credit-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.adv-credit-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.adv-credit-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.adv-credit-rows{display:grid;gap:4px;margin:8px 0}`
    + `.adv-credit-row{display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:center;font-size:12px}`
    + `.adv-credit-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.adv-credit-actions button{min-height:44px}`;
}
export function advanceCreditBoardHtml(board, labels = {}) {
  const b = board ?? buildAdvanceCreditBoard(null, '');
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  const cell = (k, fb, v) => `<div><dt>${esc(label(k, fb))}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`;
  let html = `<dl class="adv-credit-grid">`
    + cell('total', 'Total advance credit held', advanceCreditMoney(b.totalCreditCents))
    + cell('holders', 'Customers with advance credit', String(b.holders))
    + cell('dueNext', 'Adjusts in next bill', `${advanceCreditMoney(b.dueNextCents)} (${b.dueNextHolders})`)
    + cell('future', 'Kept for later months', `${advanceCreditMoney(b.futureCents)} (${b.futureHolders})`)
    + cell('untargeted', 'No target month', `${advanceCreditMoney(b.untargetedCents)} (${b.untargetedHolders})`)
    + cell('nextMonth', 'Next bill month', b.nextMonth || '—')
    + `</dl>`;
  const rows = (list, heading) => {
    if (!list.length) return '';
    return `<p class="ds-note-text">${esc(heading)}</p><div class="adv-credit-rows">`
      + list.map((row) => `<div class="adv-credit-row"><span dir="auto">${esc(row.label === 'untargeted' ? label('untargetedLabel', 'No target month') : row.label)}</span><strong>${row.holders}</strong><span><bdi>${esc(advanceCreditMoney(row.creditCents))}</bdi></span></div>`).join('')
      + `</div>`;
  };
  html += rows(b.byArea, label('byArea', 'Credit by area (holders - amount)'));
  html += rows(b.byPackage, label('byPackage', 'Credit by package (holders - amount)'));
  html += rows(b.byTargetMonth, label('byTarget', 'Credit by target month (holders - amount)'));
  return html;
}
export function advanceCreditCsv(board) {
  const b = board ?? buildAdvanceCreditBoard(null, '');
  const lines = ['section,label,holders,credit_pkr'];
  const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const push = (section, row) => lines.push([section, csvCell(row.label), row.holders, (row.creditCents / 100).toFixed(2)].join(','));
  lines.push(['total', csvCell(b.month), b.holders, (b.totalCreditCents / 100).toFixed(2)].join(','));
  for (const row of b.byArea) push('area', row);
  for (const row of b.byPackage) push('package', row);
  for (const row of b.byTargetMonth) push('target_month', row);
  return `${lines.join('\n')}\n`;
}
export function advanceCreditFilename(month) {
  return `advance-credit-${canonicalBillMonth(month) ?? 'month'}.csv`;
}
