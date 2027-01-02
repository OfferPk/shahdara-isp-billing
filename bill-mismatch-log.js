/**
 * bill-mismatch-log.js — Bill mismatch aggregate ginti (leaf module,
 * core backup isay import karta hai is liye core se koi import nahi).
 * Sirf mahina ginti: roki gayi, warning ke baad save, kam/zyada,
 * roka gaya farq. Zaati customer data kabhi nahi.
 */
function isRow(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function billMismatchMoney(cents) {
  const value = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${value.toLocaleString('en-PK', { maximumFractionDigits: value % 1 ? 2 : 0 })}`;
}

/* Aggregate roki-gayi ginti: sirf mahina ginti, zaati data kabhi nahi */
export const BILL_MISMATCH_LOG_KEY = 'shahdara_bill_mismatch_log_v1';
const guardCount = (value) => (Number.isSafeInteger(value) && value >= 0 && value <= 1000000 ? value : null);

export function normalizeBillMismatchRow(raw) {
  if (!isRow(raw)) return null;
  const month = typeof raw.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.month) ? raw.month : null;
  if (!month) return null;
  const row = { month };
  for (const field of ['stopped', 'confirmed', 'less', 'more', 'stoppedDiffCents']) {
    const value = guardCount(raw[field] ?? 0);
    if (value === null) return null;
    row[field] = value;
  }
  if (row.stoppedDiffCents > 100000000000) return null;
  return row;
}
export function normalizeBillMismatchLog(list) {
  if (!Array.isArray(list)) return [];
  const byMonth = new Map();
  for (const raw of list) {
    const row = normalizeBillMismatchRow(raw);
    if (!row) continue;
    const prev = byMonth.get(row.month);
    if (prev) { for (const f of Object.keys(row)) if (f !== 'month') prev[f] += row[f]; }
    else byMonth.set(row.month, { ...row });
  }
  return [...byMonth.values()]
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .slice(0, 60);
}
export function recordBillMismatchOutcome(list, { outcome, mismatch } = {}) {
  const base = normalizeBillMismatchLog(list);
  if (outcome !== 'stopped' && outcome !== 'confirmed') return base;
  const rowMonth = typeof mismatch?.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(mismatch.month) ? mismatch.month : null;
  if (!rowMonth) return base;
  const rows = base.map((row) => ({ ...row }));
  let row = rows.find((entry) => entry.month === rowMonth);
  if (!row) {
    row = { month: rowMonth, stopped: 0, confirmed: 0, less: 0, more: 0, stoppedDiffCents: 0 };
    rows.push(row);
  }
  row[outcome] += 1;
  row[mismatch?.direction === 'more' ? 'more' : 'less'] += 1;
  if (outcome === 'stopped' && Number.isSafeInteger(mismatch?.diffCents) && mismatch.diffCents > 0) {
    row.stoppedDiffCents += mismatch.diffCents;
  }
  return normalizeBillMismatchLog(rows);
}
function logStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}
export function loadBillMismatchLog(storage) {
  const store = logStorage(storage);
  if (!store) return [];
  try { return normalizeBillMismatchLog(JSON.parse(store.getItem(BILL_MISMATCH_LOG_KEY) || '[]')); }
  catch { return []; }
}
export function saveBillMismatchLog(list, storage) {
  const store = logStorage(storage);
  if (!store) return false;
  try { store.setItem(BILL_MISMATCH_LOG_KEY, JSON.stringify(normalizeBillMismatchLog(list))); return true; }
  catch { return false; }
}
export function recordBillMismatchDecision(mismatch, proceed, storage) {
  return saveBillMismatchLog(
    recordBillMismatchOutcome(loadBillMismatchLog(storage), {
      outcome: proceed ? 'confirmed' : 'stopped', mismatch,
    }), storage);
}

function shiftMonthKey(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number);
  const total = year * 12 + (monthNumber - 1) + delta;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}
export function billMismatchBoard(list, month) {
  const rows = normalizeBillMismatchLog(list);
  const currentMonth = (typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null) ?? rows[0]?.month ?? '';
  const blank = (m) => ({ month: m, stopped: 0, confirmed: 0, less: 0, more: 0, stoppedDiffCents: 0 });
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  const current = byMonth.get(currentMonth) ?? blank(currentMonth);
  const previous = currentMonth ? (byMonth.get(shiftMonthKey(currentMonth, -1)) ?? blank(shiftMonthKey(currentMonth, -1))) : blank('');
  const last6 = [];
  if (currentMonth) {
    for (let i = 5; i >= 0; i -= 1) {
      const m = shiftMonthKey(currentMonth, -i);
      last6.push(byMonth.get(m) ?? blank(m));
    }
  }
  const warnings = current.stopped + current.confirmed;
  return {
    month: currentMonth, current, previous, last6,
    stoppedDelta: current.stopped - previous.stopped,
    stoppedSharePercent: warnings > 0 ? Math.round((current.stopped / warnings) * 100) : null,
    totals: rows.reduce((acc, row) => ({
      stopped: acc.stopped + row.stopped, confirmed: acc.confirmed + row.confirmed,
    }), { stopped: 0, confirmed: 0 }),
  };
}
export function billMismatchStyle() {
  return `.bill-mis-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.bill-mis-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.bill-mis-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.bill-mis-months{display:grid;gap:4px;margin:8px 0}`
    + `.bill-mis-month{display:grid;grid-template-columns:64px 1fr 28px;gap:8px;align-items:center;font-size:12px}`
    + `.bill-mis-bar{height:10px;border-radius:5px;background:var(--surface-muted,#e8edf2);overflow:hidden}`
    + `.bill-mis-bar i{display:block;height:100%;background:var(--accent,#0a7d4f)}`
    + `.bill-mis-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.bill-mis-actions button{min-height:44px}`;
}
export function billMismatchBoardHtml(board, labels = {}) {
  const view = board && typeof board === 'object' ? board : billMismatchBoard([], '');
  const label = (key, fallback) => (typeof labels?.[key] === 'string' && labels[key].trim() ? labels[key] : fallback);
  const cell = (key, fallback, value) => `<div><dt>${escapeHtml(label(key, fallback))}</dt><dd><bdi>${escapeHtml(value)}</bdi></dd></div>`;
  const maxStopped = Math.max(1, ...view.last6.map((row) => row.stopped));
  const months = view.last6.map((row) => `<div class="bill-mis-month"><span><bdi>${escapeHtml(row.month)}</bdi></span>`
    + `<span class="bill-mis-bar" aria-hidden="true"><i style="width:${Math.round((row.stopped / maxStopped) * 100)}%"></i></span>`
    + `<strong>${row.stopped}</strong></div>`).join('');
  const share = view.stoppedSharePercent === null ? '—' : `${view.stoppedSharePercent}%`;
  const delta = view.stoppedDelta > 0 ? `+${view.stoppedDelta}` : String(view.stoppedDelta);
  return `<dl class="bill-mis-grid">`
    + cell('stopped', 'Mismatched bills stopped this month', String(view.current.stopped))
    + cell('confirmed', 'Saved anyway after warning', String(view.current.confirmed))
    + cell('stoppedDiff', 'Difference amount protected', billMismatchMoney(view.current.stoppedDiffCents))
    + cell('share', 'Stopped share of warnings', share)
    + cell('previous', 'Stopped last month (change)', `${view.previous.stopped} (${delta})`)
    + cell('totalStopped', 'Stopped in all recorded months', String(view.totals.stopped))
    + cell('less', 'Bill less than package', String(view.current.less))
    + cell('more', 'Bill more than package', String(view.current.more))
    + `</dl><div class="bill-mis-months" aria-label="${escapeHtml(label('last6', 'Last 6 months'))}">${months}</div>`;
}
export function billMismatchCsv(list) {
  const lines = ['month,stopped,confirmed,less,more,stopped_diff_pkr'];
  for (const row of normalizeBillMismatchLog(list)) {
    lines.push([row.month, row.stopped, row.confirmed, row.less, row.more, (row.stoppedDiffCents / 100).toFixed(2)].join(','));
  }
  return `${lines.join('\n')}\n`;
}
export function billMismatchFilename() {
  return 'bill-amount-mismatch-monthly.csv';
}
