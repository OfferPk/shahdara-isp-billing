/**
 * closed-bill-log.js — Backdated entry aggregate ginti (leaf module,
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
export function closedBillMoney(cents) {
  const value = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${value.toLocaleString('en-PK', { maximumFractionDigits: value % 1 ? 2 : 0 })}`;
}

/* Aggregate roki-gayi ginti: sirf mahina ginti, zaati data kabhi nahi */
export const CLOSED_BILL_LOG_KEY = 'shahdara_closed_bill_log_v1';
const guardCount = (value) => (Number.isSafeInteger(value) && value >= 0 && value <= 1000000 ? value : null);

export function normalizeClosedBillRow(raw) {
  if (!isRow(raw)) return null;
  const month = typeof raw.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.month) ? raw.month : null;
  if (!month) return null;
  const row = { month };
  for (const field of ['stopped', 'confirmed', 'archived', 'paused', 'offline', 'free']) {
    const value = guardCount(raw[field] ?? 0);
    if (value === null) return null;
    row[field] = value;
  }
  return row;
}
export function normalizeClosedBillLog(list) {
  if (!Array.isArray(list)) return [];
  const byMonth = new Map();
  for (const raw of list) {
    const row = normalizeClosedBillRow(raw);
    if (!row) continue;
    const prev = byMonth.get(row.month);
    if (prev) { for (const f of Object.keys(row)) if (f !== 'month') prev[f] += row[f]; }
    else byMonth.set(row.month, { ...row });
  }
  return [...byMonth.values()]
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .slice(0, 60);
}
export function recordClosedBillOutcome(list, { outcome, mismatch } = {}) {
  const base = normalizeClosedBillLog(list);
  if (outcome !== 'stopped' && outcome !== 'confirmed') return base;
  const rowMonth = typeof mismatch?.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(mismatch.month) ? mismatch.month : null;
  if (!rowMonth) return base;
  const rows = base.map((row) => ({ ...row }));
  let row = rows.find((entry) => entry.month === rowMonth);
  if (!row) {
    row = { month: rowMonth, stopped: 0, confirmed: 0, archived: 0, paused: 0, offline: 0, free: 0 };
    rows.push(row);
  }
  row[outcome] += 1;
  if (['archived', 'paused', 'offline', 'free'].includes(mismatch?.reason)) row[mismatch.reason] += 1;
  return normalizeClosedBillLog(rows);
}
function logStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}
export function loadClosedBillLog(storage) {
  const store = logStorage(storage);
  if (!store) return [];
  try { return normalizeClosedBillLog(JSON.parse(store.getItem(CLOSED_BILL_LOG_KEY) || '[]')); }
  catch { return []; }
}
export function saveClosedBillLog(list, storage) {
  const store = logStorage(storage);
  if (!store) return false;
  try { store.setItem(CLOSED_BILL_LOG_KEY, JSON.stringify(normalizeClosedBillLog(list))); return true; }
  catch { return false; }
}
export function recordClosedBillDecision(mismatch, proceed, storage) {
  return saveClosedBillLog(
    recordClosedBillOutcome(loadClosedBillLog(storage), {
      outcome: proceed ? 'confirmed' : 'stopped', mismatch,
    }), storage);
}

function shiftMonthKey(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number);
  const total = year * 12 + (monthNumber - 1) + delta;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}
export function closedBillBoard(list, month) {
  const rows = normalizeClosedBillLog(list);
  const currentMonth = (typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null) ?? rows[0]?.month ?? '';
  const blank = (m) => ({ month: m, stopped: 0, confirmed: 0, archived: 0, paused: 0, offline: 0, free: 0 });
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
export function closedBillStyle() {
  return `.closedbill-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.closedbill-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.closedbill-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.closedbill-months{display:grid;gap:4px;margin:8px 0}`
    + `.closedbill-month{display:grid;grid-template-columns:64px 1fr 28px;gap:8px;align-items:center;font-size:12px}`
    + `.closedbill-bar{height:10px;border-radius:5px;background:var(--surface-muted,#e8edf2);overflow:hidden}`
    + `.closedbill-bar i{display:block;height:100%;background:var(--accent,#0a7d4f)}`
    + `.closedbill-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.closedbill-actions button{min-height:44px}`;
}
export function closedBillBoardHtml(board, labels = {}) {
  const view = board && typeof board === 'object' ? board : closedBillBoard([], '');
  const label = (key, fallback) => (typeof labels?.[key] === 'string' && labels[key].trim() ? labels[key] : fallback);
  const cell = (key, fallback, value) => `<div><dt>${escapeHtml(label(key, fallback))}</dt><dd><bdi>${escapeHtml(value)}</bdi></dd></div>`;
  const maxStopped = Math.max(1, ...view.last6.map((row) => row.stopped));
  const months = view.last6.map((row) => `<div class="closedbill-month"><span><bdi>${escapeHtml(row.month)}</bdi></span>`
    + `<span class="closedbill-bar" aria-hidden="true"><i style="width:${Math.round((row.stopped / maxStopped) * 100)}%"></i></span>`
    + `<strong>${row.stopped}</strong></div>`).join('');
  const share = view.stoppedSharePercent === null ? '—' : `${view.stoppedSharePercent}%`;
  const delta = view.stoppedDelta > 0 ? `+${view.stoppedDelta}` : String(view.stoppedDelta);
  return `<dl class="closedbill-grid">`
    + cell('stopped', 'Closed-connection bills stopped this month', String(view.current.stopped))
    + cell('confirmed', 'Saved anyway after warning', String(view.current.confirmed))
    + cell('share', 'Stopped share of warnings', share)
    + cell('previous', 'Stopped last month (change)', `${view.previous.stopped} (${delta})`)
    + cell('totalStopped', 'Stopped in all recorded months', String(view.totals.stopped))
    + cell('archived', 'Disconnected / archived', String(view.current.archived))
    + cell('paused', 'Paused', String(view.current.paused))
    + cell('offline', 'Service offline', String(view.current.offline))
    + cell('free', 'Free connection', String(view.current.free))
    + `</dl><div class="closedbill-months" aria-label="${escapeHtml(label('last6', 'Last 6 months'))}">${months}</div>`;
}
export function closedBillCsv(list) {
  const lines = ['month,stopped,confirmed,archived,paused,offline,free'];
  for (const row of normalizeClosedBillLog(list)) {
    lines.push([row.month, row.stopped, row.confirmed, row.archived, row.paused, row.offline, row.free].join(','));
  }
  return `${lines.join('\n')}\n`;
}
export function closedBillFilename() {
  return 'closed-bill-monthly.csv';
}
