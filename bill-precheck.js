/**
 * bill-precheck.js — Chief Gemini HAAN No.9: Bill generation
 * pre-check list. Mahana bill run se pehle teen qism alag tasdeeq
 * gate mein: package change, disconnect (band/paused/offline/free)
 * aur advance walay customer.
 *
 * Duplicate audit: missing-bill board sirf bill-na-bana leak hai,
 * mismatch guard sirf bill raqam, band-connection guard sirf manual
 * save warning — mahana run se pehle teenon ki mushtarika tasdeeq
 * fehrist/gate mojood nahi thi, yehi asal gap hai.
 *
 * Board sirf aggregate ginti/raqam, zaati data board par kabhi
 * nahi. Gate ke andar kaam fehrist billing satah par hai (naam/
 * account/wajah) taake tasdeeq asal mein ho sakay. Hisaab mojooda
 * ek sach se: applicablePriceForMonth, allocation engine ka
 * unapplied credit (targetMonth qaida), isBillingPaused,
 * archived/free/offline canonical pehchan. Record badalta nahi.
 */
import {
  canonicalBillMonth, canonicalMoneyCents, isArchivedCustomer,
  isFreeConnectionCustomer, isPricedBill, serviceStatusBucket,
  calculatePaymentAllocations,
} from './core.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { isBillingPaused } from './pause-billing.js';
export {
  BILL_PRECHECK_LOG_KEY, normalizeBillPrecheckLog, loadBillPrecheckLog,
  saveBillPrecheckLog, confirmBillPrecheck, billPrecheckConfirmedFor,
  billPrecheckCsv, billPrecheckFilename,
} from './bill-precheck-log.js';

function isRow(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function clean(v, max = 80) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function billPrecheckMoney(cents) {
  const v = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${v.toLocaleString('en-PK', { maximumFractionDigits: v % 1 ? 2 : 0 })}`;
}
function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}
function advanceByCustomer(state, month, allocations) {
  const by = new Map();
  let alloc = allocations;
  if (!alloc?.byPaymentId) { try { alloc = calculatePaymentAllocations(state); } catch { alloc = null; } }
  if (!alloc?.byPaymentId) return by;
  for (const ledger of alloc.byPaymentId.values()) {
    if (!isRow(ledger) || !(ledger.unappliedCreditCents > 0)) continue;
    const target = canonicalBillMonth(ledger.targetMonth);
    if (target && target > month) continue;
    const id = clean(String(ledger.customerId ?? ''), 120);
    if (id) by.set(id, (by.get(id) ?? 0) + ledger.unappliedCreditCents);
  }
  return by;
}
function expectedCents(customer, month) {
  let price = null;
  try { price = applicablePriceForMonth(customer, month); } catch { price = null; }
  let cents = canonicalMoneyCents(price);
  if (cents === null || cents <= 0) cents = canonicalMoneyCents(customer.monthlySellingAmount);
  return cents !== null && cents > 0 ? cents : null;
}
/** Package change is mahine ke bill ko chhoota hai? up/down/null. */
function packageChangeDirection(customer, month) {
  const schedule = Array.isArray(customer.monthlyPriceSchedule) ? customer.monthlyPriceSchedule : [];
  const entries = schedule
    .map((e) => ({ month: canonicalBillMonth(e?.effectiveMonth), cents: canonicalMoneyCents(e?.amount) }))
    .filter((e) => e.month && e.cents !== null && e.cents > 0)
    .sort((a, b) => a.month.localeCompare(b.month));
  const current = entries.filter((e) => e.month === month).at(-1);
  if (current) {
    const prev = entries.filter((e) => e.month < month).at(-1);
    if (!prev || prev.cents !== current.cents) return !prev || current.cents > prev.cents ? 'up' : 'down';
  }
  const prevMonth = shiftMonth(month, -1);
  const history = Array.isArray(customer.packageHistory) ? customer.packageHistory : [];
  for (const entry of history) {
    if (!isRow(entry)) continue;
    const entryMonth = canonicalBillMonth(String(entry.date ?? '').slice(0, 7))
      ?? canonicalBillMonth(String(entry.recordedAt ?? '').slice(0, 7));
    if (entryMonth !== month && entryMonth !== prevMonth) continue;
    const oldCents = canonicalMoneyCents(entry.oldMonthlyRate);
    const newCents = canonicalMoneyCents(entry.newMonthlyRate);
    const packageDiff = clean(entry.oldPackage) !== clean(entry.newPackage)
      && (clean(entry.oldPackage) || clean(entry.newPackage));
    if (oldCents !== null && newCents !== null && oldCents !== newCents) {
      return newCents > oldCents ? 'up' : 'down';
    }
    if (packageDiff) return 'up';
  }
  return null;
}
function disconnectReason(customer, month) {
  if (isArchivedCustomer(customer)) {
    const archivedMonth = typeof customer.archivedAt === 'string'
      ? canonicalBillMonth(customer.archivedAt.slice(0, 7)) : null;
    if (!archivedMonth || month >= archivedMonth) return 'archived';
    return null;
  }
  if (isBillingPaused(customer, month)) return 'paused';
  if (serviceStatusBucket(customer) === 'offline') return 'offline';
  if (isFreeConnectionCustomer(customer)) return 'free';
  return null;
}

export function buildBillPrecheck(state, month, allocations = null) {
  const canonical = canonicalBillMonth(month);
  const board = {
    month: canonical ?? '', total: 0, flagged: 0, clean: 0, alreadyBilled: 0,
    packageChange: 0, packageUp: 0, packageDown: 0,
    disconnect: 0, disconnectBy: { archived: 0, paused: 0, offline: 0, free: 0 },
    advance: 0, advanceFull: 0, advancePartial: 0, advanceCents: 0,
    flaggedExpectedCents: 0, unknownPrice: 0, rows: [],
  };
  if (!canonical || !isRow(state) || !Array.isArray(state.customers)) return board;
  month = canonical;
  const advanceMap = advanceByCustomer(state, month, allocations);
  const seen = new Set();
  for (const customer of state.customers) {
    if (!isRow(customer)) continue;
    const id = clean(String(customer.id ?? ''), 120);
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    board.total += 1;
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    const billed = bills.some((b) => isRow(b) && canonicalBillMonth(b.month) === month && isPricedBill(b));
    if (billed) board.alreadyBilled += 1;
    const reasons = [];
    const direction = packageChangeDirection(customer, month);
    if (direction) reasons.push('packageChange');
    const disconnect = disconnectReason(customer, month);
    if (disconnect) reasons.push('disconnect');
    const advanceCents = id ? (advanceMap.get(id) ?? 0) : 0;
    if (advanceCents > 0) reasons.push('advance');
    if (!reasons.length) { board.clean += 1; continue; }
    const expected = expectedCents(customer, month);
    board.flagged += 1;
    if (direction) { board.packageChange += 1; if (direction === 'up') board.packageUp += 1; else board.packageDown += 1; }
    if (disconnect) { board.disconnect += 1; board.disconnectBy[disconnect] += 1; }
    if (advanceCents > 0) {
      board.advance += 1; board.advanceCents += advanceCents;
      if (expected !== null && advanceCents >= expected) board.advanceFull += 1;
      else board.advancePartial += 1;
    }
    if (expected === null) board.unknownPrice += 1; else board.flaggedExpectedCents += expected;
    board.rows.push({
      customerId: id,
      customerNumber: Number.isSafeInteger(customer.customerNumber) ? customer.customerNumber : null,
      name: clean(customer.name, 100), mohalla: clean(customer.mohalla) || clean(customer.area),
      packageSpeed: clean(customer.packageSpeed), reasons,
      disconnectReason: disconnect, direction,
      expectedCents: expected, advanceCents, alreadyBilled: billed,
    });
  }
  board.rows.sort((a, b) => b.reasons.length - a.reasons.length
    || (b.expectedCents ?? 0) - (a.expectedCents ?? 0)
    || a.name.localeCompare(b.name));
  return board;
}

export function billPrecheckStyle() {
  return `.precheck-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.precheck-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.precheck-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.precheck-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.precheck-actions button{min-height:44px}`
    + `.precheck-gate{display:grid;gap:6px;margin:8px 0}`
    + `.precheck-row{display:grid;grid-template-columns:auto 1fr;gap:8px;align-items:start;padding:8px;border:1px solid var(--border,#d7dee6);border-radius:10px}`
    + `.precheck-row input{width:22px;height:22px;margin-top:2px}`
    + `.precheck-row small{display:block;color:var(--muted,#5b6b7a);overflow-wrap:anywhere}`;
}
/** Aggregate board HTML — zaati data kabhi nahi. */
export function billPrecheckBoardHtml(board, labels = {}) {
  const b = board ?? buildBillPrecheck(null, '');
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  const cell = (k, fb, v) => `<div><dt>${esc(label(k, fb))}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`;
  return `<dl class="precheck-grid">`
    + cell('flagged', 'Customers to verify before bill run', String(b.flagged))
    + cell('expected', 'Expected amount of flagged', billPrecheckMoney(b.flaggedExpectedCents))
    + cell('packageChange', 'Package change', `${b.packageChange} (${b.packageUp}/${b.packageDown})`)
    + cell('disconnect', 'Disconnected / paused / offline / free',
      `${b.disconnect} (${b.disconnectBy.archived}/${b.disconnectBy.paused}/${b.disconnectBy.offline}/${b.disconnectBy.free})`)
    + cell('advance', 'Advance balance holders', String(b.advance))
    + cell('advanceAmount', 'Advance credit held', billPrecheckMoney(b.advanceCents))
    + cell('advanceSplit', 'Advance full / partial cover', `${b.advanceFull}/${b.advancePartial}`)
    + cell('alreadyBilled', 'Flagged already billed this month', String(b.rows.filter((r) => r.alreadyBilled).length))
    + cell('clean', 'No check needed', String(b.clean))
    + cell('total', 'Total customers checked', String(b.total))
    + `</dl>`;
}
/** Gate ke andar kaam fehrist — billing satah, tasdeeq ke liye. */
export function billPrecheckGateHtml(board, labels = {}) {
  const b = board ?? buildBillPrecheck(null, '');
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  if (!b.rows.length) return `<p class="ds-note-text">${esc(label('gateEmpty', 'Nothing to verify. The bill run can go ahead.'))}</p>`;
  const reasonLabel = {
    packageChange: label('reasonPackage', 'Package change'),
    disconnect: label('reasonDisconnect', 'Disconnect / paused / offline / free'),
    advance: label('reasonAdvance', 'Advance balance'),
  };
  return `<div class="precheck-gate">` + b.rows.map((row, index) => {
    const title = [row.customerNumber ? `#${row.customerNumber}` : '', row.name || '—'].filter(Boolean).join(' ');
    const detail = [row.mohalla, row.packageSpeed,
      row.expectedCents === null ? label('unknownPrice', 'Price not recorded') : billPrecheckMoney(row.expectedCents),
      row.advanceCents > 0 ? `${label('advanceHeld', 'Advance')}: ${billPrecheckMoney(row.advanceCents)}` : '',
      row.alreadyBilled ? label('alreadyBilledTag', 'Bill already made') : '',
    ].filter(Boolean).join(' · ');
    const reasons = row.reasons.map((r) => reasonLabel[r]).join(' + ');
    return `<label class="precheck-row"><input type="checkbox" data-precheck-row="${index}">`
      + `<span><strong dir="auto">${esc(title)}</strong><small dir="auto">${esc(reasons)}</small>`
      + `<small dir="auto"><bdi>${esc(detail)}</bdi></small></span></label>`;
  }).join('') + `</div>`;
}
