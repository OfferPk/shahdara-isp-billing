/**
 * install-fee-balance.js — Chief Gemini HAAN 19:01: Installation
 * fee baqi-raqam board, mahina/area aggregate.
 *
 * Duplicate audit: installation-dashboard par kul recon pehle se
 * hai (written banam collected kul ginti) aur join-month fee
 * graph bhi — magar mahina/area par wasool banam baqi aggregate
 * board nahi tha, yehi asal gap hai. Installation Pending/Already
 * Added wala hissa exact haan pending hai, woh achhoota hai.
 *
 * Ek sach: customer.connectionFee (likhi fee) +
 * connectionFeeCollected (wasool record) wohi fields jo recon
 * parhta hai. Collected record na ho to unknown alag ginti,
 * ghara zero/wasool kabhi nahi. Mahina = connectionDate ka mahina
 * (na ho to undated alag), area = mohalla. Board sirf aggregate,
 * zaati data kabhi nahi. Record badalta nahi.
 */
import { canonicalBillMonth, canonicalMoneyCents, isArchivedCustomer } from './core.js';

function isRow(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function clean(v, max = 80) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function installFeeMoney(cents) {
  const v = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${v.toLocaleString('en-PK', { maximumFractionDigits: v % 1 ? 2 : 0 })}`;
}
function feeCents(value) {
  if (value === null || value === undefined || value === '') return null;
  const cents = canonicalMoneyCents(value);
  return cents !== null && cents >= 0 ? cents : null;
}
function emptyBucket(label) {
  return {
    label, customers: 0, writtenCents: 0, collectedCents: 0,
    remainingCents: 0, remainingCount: 0, fullyCount: 0,
    partialCount: 0, noneCount: 0, unknownCount: 0, unknownCents: 0,
    notWrittenCount: 0, overCount: 0, overCents: 0,
  };
}
function addTo(bucket, fee, collected) {
  bucket.customers += 1;
  if (fee === null) { bucket.notWrittenCount += 1; return; }
  bucket.writtenCents += fee;
  if (collected === null) {
    bucket.unknownCount += 1; bucket.unknownCents += fee; return;
  }
  bucket.collectedCents += collected;
  if (collected > fee) { bucket.overCount += 1; bucket.overCents += collected - fee; }
  else if (collected === fee) bucket.fullyCount += 1;
  else {
    if (collected > 0) bucket.partialCount += 1; else bucket.noneCount += 1;
    bucket.remainingCount += 1;
    bucket.remainingCents += fee - collected;
  }
}

export function buildInstallFeeBalance(state, month) {
  const canonical = canonicalBillMonth(month);
  const board = {
    month: canonical ?? '',
    total: emptyBucket('total'),
    thisMonth: emptyBucket(canonical ?? ''),
    byMonth: [], byArea: [], undated: emptyBucket('undated'),
    collectionPercent: null,
  };
  if (!isRow(state) || !Array.isArray(state.customers)) return board;
  const monthMap = new Map();
  const areaMap = new Map();
  const seen = new Set();
  for (const customer of state.customers) {
    if (!isRow(customer)) continue;
    const id = clean(String(customer.id ?? ''), 120);
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    if (isArchivedCustomer(customer)) continue;
    const fee = feeCents(customer.connectionFee);
    const collected = feeCents(customer.connectionFeeCollected);
    addTo(board.total, fee, collected);
    const joinMonth = canonicalBillMonth(String(customer.connectionDate ?? '').slice(0, 7))
      ?? canonicalBillMonth(String(customer.addedOn ?? '').slice(0, 7));
    if (!joinMonth) addTo(board.undated, fee, collected);
    else {
      if (!monthMap.has(joinMonth)) monthMap.set(joinMonth, emptyBucket(joinMonth));
      addTo(monthMap.get(joinMonth), fee, collected);
      if (canonical && joinMonth === canonical) addTo(board.thisMonth, fee, collected);
    }
    const area = clean(customer.mohalla) || clean(customer.area) || '—';
    if (!areaMap.has(area)) areaMap.set(area, emptyBucket(area));
    addTo(areaMap.get(area), fee, collected);
  }
  board.byMonth = [...monthMap.values()]
    .sort((a, b) => b.label.localeCompare(a.label)).slice(0, 12);
  board.byArea = [...areaMap.values()]
    .sort((a, b) => b.remainingCents - a.remainingCents || b.customers - a.customers || a.label.localeCompare(b.label))
    .slice(0, 12);
  const knownWritten = board.total.writtenCents - board.total.unknownCents;
  board.collectionPercent = knownWritten > 0
    ? Math.round((Math.min(board.total.collectedCents, knownWritten) / knownWritten) * 1000) / 10
    : null;
  return board;
}

export function installFeeBalanceStyle() {
  return `.inst-fee-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.inst-fee-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.inst-fee-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.inst-fee-rows{display:grid;gap:4px;margin:8px 0}`
    + `.inst-fee-row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;font-size:12px;padding:6px 8px;border:1px solid var(--border,#d7dee6);border-radius:10px}`
    + `.inst-fee-row strong{font-size:13px;overflow-wrap:anywhere}`
    + `.inst-fee-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.inst-fee-actions button{min-height:44px}`;
}
/** Aggregate board — zaati data kabhi nahi. */
export function installFeeBalanceBoardHtml(board, labels = {}) {
  const b = board ?? buildInstallFeeBalance(null, '');
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  const cell = (k, fb, v) => `<div><dt>${esc(label(k, fb))}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`;
  const t = b.total; const m = b.thisMonth;
  let html = `<dl class="inst-fee-grid">`
    + cell('remaining', 'Installation fee still to collect', installFeeMoney(t.remainingCents))
    + cell('remainingCount', 'Customers with fee remaining', String(t.remainingCount))
    + cell('collected', 'Collected so far', installFeeMoney(t.collectedCents))
    + cell('written', 'Written fee total', installFeeMoney(t.writtenCents))
    + cell('collection', 'Collection share (known record)', b.collectionPercent === null ? '—' : `${b.collectionPercent}%`)
    + cell('unknown', 'Collection not recorded (count - fee)', `${t.unknownCount} - ${installFeeMoney(t.unknownCents)}`)
    + cell('notWritten', 'Fee not written yet', String(t.notWrittenCount))
    + cell('fully', 'Fully collected', String(t.fullyCount))
    + cell('partialNone', 'Partial / none collected', `${t.partialCount}/${t.noneCount}`)
    + cell('over', 'Over-collected (count - extra)', `${t.overCount} - ${installFeeMoney(t.overCents)}`)
    + cell('thisMonth', 'This month new connections remaining', `${m.remainingCount} - ${installFeeMoney(m.remainingCents)}`)
    + cell('undated', 'No connection date (remaining)', `${b.undated.remainingCount} - ${installFeeMoney(b.undated.remainingCents)}`)
    + `</dl>`;
  const rows = (list, heading) => {
    if (!list.length) return '';
    return `<p class="ds-note-text">${esc(heading)}</p><div class="inst-fee-rows">`
      + list.map((row) => `<div class="inst-fee-row"><span dir="auto"><strong>${esc(row.label)}</strong> (${row.customers})</span>`
        + `<span><bdi>${esc(installFeeMoney(row.collectedCents))}</bdi> / <bdi>${esc(installFeeMoney(row.remainingCents))}</bdi></span></div>`).join('')
      + `</div>`;
  };
  html += rows(b.byMonth, label('byMonth', 'By connection month: collected / remaining'));
  html += rows(b.byArea, label('byArea', 'By area: collected / remaining'));
  return html;
}
export function installFeeBalanceCsv(board) {
  const b = board ?? buildInstallFeeBalance(null, '');
  const lines = ['section,label,customers,written_pkr,collected_pkr,remaining_pkr,remaining_count,unknown_count,unknown_pkr,not_written_count'];
  const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const push = (section, row) => lines.push([section, csvCell(row.label), row.customers,
    (row.writtenCents / 100).toFixed(2), (row.collectedCents / 100).toFixed(2),
    (row.remainingCents / 100).toFixed(2), row.remainingCount, row.unknownCount,
    (row.unknownCents / 100).toFixed(2), row.notWrittenCount].join(','));
  push('total', b.total);
  for (const row of b.byMonth) push('month', row);
  for (const row of b.byArea) push('area', row);
  push('undated', b.undated);
  return `${lines.join('\n')}\n`;
}
export function installFeeBalanceFilename(month) {
  return `install-fee-balance-${canonicalBillMonth(month) ?? 'month'}.csv`;
}
