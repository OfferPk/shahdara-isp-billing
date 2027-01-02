/**
 * bill-precheck-log.js — Bill generation pre-check tasdeeq ki
 * aggregate ginti (leaf module, core backup import karta hai).
 * Sirf mahina + ginti; zaati customer data kabhi nahi.
 */
function isRow(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
export const BILL_PRECHECK_LOG_KEY = 'shahdara_bill_precheck_log_v1';
const cnt = (v) => (Number.isSafeInteger(v) && v >= 0 && v <= 1000000 ? v : null);
const FIELDS = ['confirmations', 'flagged', 'packageChange', 'disconnect', 'advance'];
export function normalizeBillPrecheckRow(raw) {
  if (!isRow(raw)) return null;
  const month = typeof raw.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.month) ? raw.month : null;
  if (!month) return null;
  const row = { month };
  for (const f of FIELDS) { const v = cnt(raw[f] ?? 0); if (v === null) return null; row[f] = v; }
  return row;
}
export function normalizeBillPrecheckLog(list) {
  if (!Array.isArray(list)) return [];
  const by = new Map();
  for (const raw of list) {
    const row = normalizeBillPrecheckRow(raw); if (!row) continue;
    const prev = by.get(row.month);
    if (prev) { for (const f of FIELDS) prev[f] = Math.max(prev[f], row[f]); }
    else by.set(row.month, { ...row });
  }
  return [...by.values()].sort((a, b) => b.month.localeCompare(a.month)).slice(0, 60);
}
export function recordBillPrecheckConfirmation(list, board) {
  const rows = normalizeBillPrecheckLog(list).map((r) => ({ ...r }));
  const month = typeof board?.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(board.month) ? board.month : null;
  if (!month) return rows;
  let row = rows.find((r) => r.month === month);
  if (!row) { row = { month, confirmations: 0, flagged: 0, packageChange: 0, disconnect: 0, advance: 0 }; rows.push(row); }
  row.confirmations += 1;
  row.flagged = cnt(board.flagged ?? 0) ?? row.flagged;
  row.packageChange = cnt(board.packageChange ?? 0) ?? row.packageChange;
  row.disconnect = cnt(board.disconnect ?? 0) ?? row.disconnect;
  row.advance = cnt(board.advance ?? 0) ?? row.advance;
  return normalizeBillPrecheckLog(rows);
}
function defaultStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}
export function loadBillPrecheckLog(storage) {
  const store = defaultStorage(storage); if (!store) return [];
  try { return normalizeBillPrecheckLog(JSON.parse(store.getItem(BILL_PRECHECK_LOG_KEY) ?? '[]')); } catch { return []; }
}
export function saveBillPrecheckLog(list, storage) {
  const store = defaultStorage(storage); const rows = normalizeBillPrecheckLog(list);
  if (store) { try { store.setItem(BILL_PRECHECK_LOG_KEY, JSON.stringify(rows)); } catch { /* ginti flow nahi rokti */ } }
  return rows;
}
export function confirmBillPrecheck(board, storage) {
  return saveBillPrecheckLog(recordBillPrecheckConfirmation(loadBillPrecheckLog(storage), board), storage);
}
export function billPrecheckConfirmedFor(list, month) {
  return normalizeBillPrecheckLog(list).some((r) => r.month === month && r.confirmations > 0);
}
export function billPrecheckCsv(list) {
  const lines = ['month,confirmations,flagged,package_change,disconnect,advance'];
  for (const r of normalizeBillPrecheckLog(list)) lines.push([r.month, r.confirmations, r.flagged, r.packageChange, r.disconnect, r.advance].join(','));
  return `${lines.join('\n')}\n`;
}
export function billPrecheckFilename() { return 'bill-precheck-confirmations.csv'; }
