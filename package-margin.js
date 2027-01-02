/**
 * package-margin.js — Chief Gemini HAAN (10:01): Package margin
 * board billing roop. Har package aggregate wasooli banam kharcha
 * record. Bandwidth hissa skip (network hisaab nahi, sirf billing).
 *
 * Imaandari qaida: kharcha sirf record se — customer ka saved
 * monthlyPurchaseCost (provider cost) package satah jama, aur
 * mahine ke expenses record kul alag satar (package par ghara
 * taqseem kabhi nahi). Cost record na ho to margin ghair-maloom
 * ginti alag, ghara kharcha kabhi nahi. Zaati data board par nahi.
 *
 * Wasooli: us mahine ki asal payment (voided bahar canonical
 * shaklein), customer ke mojooda package par jama. Bill raqam
 * alag satar taake wasooli feesad saaf rahe.
 */
import {
  canonicalBillMonth, canonicalMoneyCents, isArchivedCustomer,
  isFreeConnectionCustomer, isPricedBill,
} from './core.js';

function isRow(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function clean(v, max = 80) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function packageMarginMoney(cents) {
  const value = Math.round(Number(cents) || 0) / 100;
  const sign = value < 0 ? '-' : '';
  return `${sign}PKR ${Math.abs(value).toLocaleString('en-PK', { maximumFractionDigits: value % 1 ? 2 : 0 })}`;
}
function voidedFlag(v) {
  return v === true || v === 1
    || (typeof v === 'string' && ['true', '1', 'yes', 'y', 'void', 'voided'].includes(v.trim().toLowerCase()));
}

export function buildPackageMargin(state, month) {
  const canonical = canonicalBillMonth(month);
  const board = {
    month: canonical ?? '', rows: [],
    totalCollectedCents: 0, totalBilledCents: 0, totalCostCents: 0,
    totalMarginCents: null, expensesCents: 0, expenseCount: 0,
    customers: 0, costKnown: 0, costUnknown: 0, collectionPercent: null,
  };
  if (!canonical || !isRow(state) || !Array.isArray(state.customers)) return board;
  month = canonical;
  const byPackage = new Map();
  const seen = new Set();
  const rowFor = (label) => {
    const key = label || '—';
    let row = byPackage.get(key);
    if (!row) {
      row = {
        label: key, customers: 0, collectedCents: 0, billedCents: 0,
        costCents: 0, costKnown: 0, costUnknown: 0,
        marginCents: null, marginPercent: null, collectionPercent: null,
      };
      byPackage.set(key, row);
    }
    return row;
  };
  for (const customer of state.customers) {
    if (!isRow(customer)) continue;
    const id = clean(String(customer.id ?? ''), 120);
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    if (isArchivedCustomer(customer) || isFreeConnectionCustomer(customer)) continue;
    const row = rowFor(clean(customer.packageSpeed));
    row.customers += 1;
    board.customers += 1;
    const cost = canonicalMoneyCents(customer.monthlyPurchaseCost);
    if (cost !== null && cost > 0) {
      row.costCents += cost; row.costKnown += 1;
      board.totalCostCents += cost; board.costKnown += 1;
    } else { row.costUnknown += 1; board.costUnknown += 1; }
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    for (const bill of bills) {
      if (!isRow(bill)) continue;
      if (canonicalBillMonth(bill.month) === month && isPricedBill(bill)) {
        const due = canonicalMoneyCents(bill.dueAmount) ?? 0;
        row.billedCents += due; board.totalBilledCents += due;
      }
      const payments = Array.isArray(bill.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (!isRow(payment) || voidedFlag(payment.voided)) continue;
        const payMonth = canonicalBillMonth(String(payment.date ?? '').slice(0, 7))
          ?? canonicalBillMonth(payment.month);
        if (payMonth !== month) continue;
        const amount = canonicalMoneyCents(payment.amount);
        if (amount === null || amount <= 0) continue;
        row.collectedCents += amount; board.totalCollectedCents += amount;
      }
    }
  }
  const expenses = Array.isArray(state.expenses) ? state.expenses : [];
  for (const expense of expenses) {
    if (!isRow(expense)) continue;
    if (canonicalBillMonth(String(expense.date ?? '').slice(0, 7)) !== month) continue;
    const amount = canonicalMoneyCents(expense.amount);
    if (amount === null || amount <= 0) continue;
    board.expensesCents += amount; board.expenseCount += 1;
  }
  for (const row of byPackage.values()) {
    // Margin sirf tab jab har customer ka cost record ho; warna
    // imaandari se ghair-maloom (ghara kharcha nahi).
    if (row.costUnknown === 0 && row.customers > 0) {
      row.marginCents = row.collectedCents - row.costCents;
      row.marginPercent = row.collectedCents > 0
        ? Math.round((row.marginCents / row.collectedCents) * 1000) / 10 : null;
    }
    row.collectionPercent = row.billedCents > 0
      ? Math.round((row.collectedCents / row.billedCents) * 1000) / 10 : null;
  }
  board.rows = [...byPackage.values()]
    .sort((a, b) => b.collectedCents - a.collectedCents || a.label.localeCompare(b.label))
    .slice(0, 16);
  if (board.costUnknown === 0 && board.customers > 0) {
    board.totalMarginCents = board.totalCollectedCents - board.totalCostCents;
  }
  board.collectionPercent = board.totalBilledCents > 0
    ? Math.round((board.totalCollectedCents / board.totalBilledCents) * 1000) / 10 : null;
  return board;
}

export function packageMarginStyle() {
  return `.pkg-margin-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.pkg-margin-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.pkg-margin-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.pkg-margin-rows{display:grid;gap:6px;margin:8px 0}`
    + `.pkg-margin-row{display:grid;gap:2px;padding:8px;border:1px solid var(--border,#d7dee6);border-radius:10px;font-size:12px}`
    + `.pkg-margin-row strong{font-size:13px;overflow-wrap:anywhere}`
    + `.pkg-margin-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.pkg-margin-actions button{min-height:44px}`;
}
/** Aggregate board — zaati data kabhi nahi. */
export function packageMarginBoardHtml(board, labels = {}) {
  const b = board ?? buildPackageMargin(null, '');
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  const cell = (k, fb, v) => `<div><dt>${esc(label(k, fb))}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`;
  const unknown = label('unknown', 'Not recorded');
  let html = `<dl class="pkg-margin-grid">`
    + cell('collected', 'Collected this month', packageMarginMoney(b.totalCollectedCents))
    + cell('billed', 'Billed this month', packageMarginMoney(b.totalBilledCents))
    + cell('collection', 'Collection share', b.collectionPercent === null ? '—' : `${b.collectionPercent}%`)
    + cell('cost', 'Recorded package cost', packageMarginMoney(b.totalCostCents))
    + cell('margin', 'Margin (collected - cost)',
      b.totalMarginCents === null ? unknown : packageMarginMoney(b.totalMarginCents))
    + cell('expenses', 'Month expenses record (not split by package)',
      `${packageMarginMoney(b.expensesCents)} (${b.expenseCount})`)
    + cell('costSplit', 'Cost recorded / missing', `${b.costKnown}/${b.costUnknown}`)
    + cell('customers', 'Active customers', String(b.customers))
    + `</dl>`;
  if (b.rows.length) {
    html += `<p class="ds-note-text">${esc(label('byPackage', 'By package: collected · cost · margin'))}</p><div class="pkg-margin-rows">`
      + b.rows.map((row) => `<div class="pkg-margin-row"><strong dir="auto">${esc(row.label)} (${row.customers})</strong>`
        + `<span><bdi>${esc(packageMarginMoney(row.collectedCents))}</bdi> · <bdi>${esc(packageMarginMoney(row.costCents))}</bdi> · <bdi>${esc(row.marginCents === null ? unknown : packageMarginMoney(row.marginCents))}</bdi>`
        + `${row.marginPercent === null ? '' : ` (<bdi>${row.marginPercent}%</bdi>)`}`
        + `${row.collectionPercent === null ? '' : ` · <bdi>${row.collectionPercent}%</bdi>`}</span></div>`).join('')
      + `</div>`;
  }
  return html;
}
export function packageMarginCsv(board) {
  const b = board ?? buildPackageMargin(null, '');
  const lines = ['month,package,customers,collected_pkr,billed_pkr,cost_pkr,cost_known,cost_unknown,margin_pkr,margin_percent,collection_percent'];
  const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  for (const row of b.rows) {
    lines.push([b.month, csvCell(row.label), row.customers,
      (row.collectedCents / 100).toFixed(2), (row.billedCents / 100).toFixed(2),
      (row.costCents / 100).toFixed(2), row.costKnown, row.costUnknown,
      row.marginCents === null ? '' : (row.marginCents / 100).toFixed(2),
      row.marginPercent ?? '', row.collectionPercent ?? ''].join(','));
  }
  lines.push([b.month, csvCell('TOTAL'), b.customers,
    (b.totalCollectedCents / 100).toFixed(2), (b.totalBilledCents / 100).toFixed(2),
    (b.totalCostCents / 100).toFixed(2), b.costKnown, b.costUnknown,
    b.totalMarginCents === null ? '' : (b.totalMarginCents / 100).toFixed(2),
    '', b.collectionPercent ?? ''].join(','));
  lines.push([b.month, csvCell('EXPENSES_RECORD_NOT_SPLIT'), b.expenseCount,
    (b.expensesCents / 100).toFixed(2), '', '', '', '', '', '', ''].join(','));
  return `${lines.join('\n')}\n`;
}
export function packageMarginFilename(month) {
  return `package-margin-${canonicalBillMonth(month) ?? 'month'}.csv`;
}
