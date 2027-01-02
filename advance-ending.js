/**
 * advance-ending.js — Chief Gemini HAAN No.15: Advance balance
 * khatam-honay reminder. Jin customer ka advance aglay mahine ke
 * bill ko poora nahi dhakta, woh pehle se nazar aayein taake
 * reminder waqt par jaye aur wasooli na rukay.
 *
 * Ek sach reuse: allocation engine ka unapplied credit +
 * targetMonth qaida, applicablePriceForMonth mutawaqqa raqam.
 * Board sirf aggregate ginti/raqam — zaati data board par kabhi
 * nahi. Bill Reminder rang aur Dues List strip ke liye per-customer
 * haalat (ending/safe) alag function deta hai. Record badalta nahi.
 */
import {
  canonicalBillMonth, canonicalMoneyCents, isArchivedCustomer,
  isFreeConnectionCustomer, calculatePaymentAllocations,
} from './core.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { isBillingPaused } from './pause-billing.js';

function isRow(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function clean(v, max = 80) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function advanceEndingMoney(cents) {
  const v = Math.max(0, Math.round(Number(cents) || 0)) / 100;
  return `PKR ${v.toLocaleString('en-PK', { maximumFractionDigits: v % 1 ? 2 : 0 })}`;
}
export function nextMonthKey(month) {
  const canonical = canonicalBillMonth(month);
  if (!canonical) return null;
  const [y, m] = canonical.split('-').map(Number);
  const total = y * 12 + m;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}
function creditByCustomer(state, throughMonth, allocations) {
  const by = new Map();
  let alloc = allocations;
  if (!alloc?.byPaymentId) { try { alloc = calculatePaymentAllocations(state); } catch { alloc = null; } }
  if (!alloc?.byPaymentId) return by;
  for (const ledger of alloc.byPaymentId.values()) {
    if (!isRow(ledger) || !(ledger.unappliedCreditCents > 0)) continue;
    const target = canonicalBillMonth(ledger.targetMonth);
    if (target && target > throughMonth) continue;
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

/**
 * month = current mahina; jaanch aglay mahine ke bill par hai.
 * ending: advance hai magar agla bill poora nahi dhakta.
 * lastFull: advance agla bill dhakta hai magar us ke baad khatam.
 * safe: do ya zyada mahine dhakta hai.
 */
export function buildAdvanceEnding(state, month, allocations = null) {
  const canonical = canonicalBillMonth(month);
  const board = {
    month: canonical ?? '', nextMonth: canonical ? nextMonthKey(canonical) : '',
    holders: 0, ending: 0, lastFull: 0, safe: 0, unknownPrice: 0,
    endingCreditCents: 0, endingShortfallCents: 0, totalCreditCents: 0,
    byPackage: [], statusByCustomer: {},
  };
  if (!canonical || !isRow(state) || !Array.isArray(state.customers)) return board;
  const credit = creditByCustomer(state, board.nextMonth, allocations);
  const packageMap = new Map();
  const seen = new Set();
  for (const customer of state.customers) {
    if (!isRow(customer)) continue;
    const id = clean(String(customer.id ?? ''), 120);
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    if (isArchivedCustomer(customer) || isFreeConnectionCustomer(customer)) continue;
    if (isBillingPaused(customer, board.nextMonth)) continue;
    const cents = id ? (credit.get(id) ?? 0) : 0;
    if (cents <= 0) continue;
    board.holders += 1;
    board.totalCreditCents += cents;
    const expected = expectedCents(customer, board.nextMonth);
    let status;
    if (expected === null) { status = 'unknown'; board.unknownPrice += 1; }
    else if (cents < expected) {
      status = 'ending'; board.ending += 1;
      board.endingCreditCents += cents;
      board.endingShortfallCents += expected - cents;
      const label = clean(customer.packageSpeed) || '—';
      const row = packageMap.get(label) ?? { label, ending: 0, shortfallCents: 0 };
      row.ending += 1; row.shortfallCents += expected - cents;
      packageMap.set(label, row);
    } else if (cents < expected * 2) { status = 'lastFull'; board.lastFull += 1; }
    else { status = 'safe'; board.safe += 1; }
    if (id) board.statusByCustomer[id] = { status, creditCents: cents, expectedCents: expected };
  }
  board.byPackage = [...packageMap.values()]
    .sort((a, b) => b.ending - a.ending || b.shortfallCents - a.shortfallCents || a.label.localeCompare(b.label))
    .slice(0, 12);
  return board;
}

export function advanceEndingStyle() {
  return `.adv-end-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:8px 0}`
    + `.adv-end-grid dt{font-size:11px;color:var(--muted,#5b6b7a)}`
    + `.adv-end-grid dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}`
    + `.adv-end-rows{display:grid;gap:4px;margin:8px 0}`
    + `.adv-end-row{display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:center;font-size:12px}`
    + `.adv-end-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}`
    + `.adv-end-actions button{min-height:44px}`
    + `.adv-ending-pill{display:inline-flex;align-items:center;min-height:28px;padding:2px 10px;border-radius:999px;font-size:11px;font-weight:700;background:#fef3c7;color:#92400e;border:1px solid #f59e0b}`
    + `.adv-lastfull-pill{display:inline-flex;align-items:center;min-height:28px;padding:2px 10px;border-radius:999px;font-size:11px;font-weight:700;background:#dbeafe;color:#1e40af;border:1px solid #3b82f6}`
    + `.adv-end-strip{margin:8px 0;padding:10px 12px;border-radius:10px;background:#fffbeb;color:#92400e;border:1px solid #f59e0b;font-size:13px;font-weight:600}`;
}
/** Aggregate board — zaati data kabhi nahi. */
export function advanceEndingBoardHtml(board, labels = {}) {
  const b = board ?? buildAdvanceEnding(null, '');
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  const cell = (k, fb, v) => `<div><dt>${esc(label(k, fb))}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`;
  let html = `<dl class="adv-end-grid">`
    + cell('ending', 'Advance ending next bill', String(b.ending))
    + cell('shortfall', 'Amount to collect after advance', advanceEndingMoney(b.endingShortfallCents))
    + cell('lastFull', 'Last full month covered', String(b.lastFull))
    + cell('safe', 'Advance safe 2+ months', String(b.safe))
    + cell('holders', 'Advance holders total', String(b.holders))
    + cell('totalCredit', 'Total advance credit held', advanceEndingMoney(b.totalCreditCents))
    + cell('unknown', 'Price not recorded', String(b.unknownPrice))
    + cell('nextMonth', 'Next bill month', b.nextMonth || '—')
    + cell('endingShare', 'Ending share of holders', b.holders ? `${Math.round((b.ending / b.holders) * 1000) / 10}%` : '—')
    + cell('endingCredit', 'Credit of ending customers', advanceEndingMoney(b.endingCreditCents))
    + `</dl>`;
  if (b.byPackage.length) {
    html += `<p class="ds-note-text">${esc(label('byPackage', 'Ending by package (count · to collect)'))}</p><div class="adv-end-rows">`
      + b.byPackage.map((row) => `<div class="adv-end-row"><span dir="auto">${esc(row.label)}</span><strong>${row.ending}</strong><span><bdi>${esc(advanceEndingMoney(row.shortfallCents))}</bdi></span></div>`).join('')
      + `</div>`;
  }
  return html;
}
/** Bill Reminder rang pill — sirf ending/lastFull par. */
export function advanceEndingPillHtml(status, labels = {}) {
  const label = (k, fb) => (typeof labels?.[k] === 'string' && labels[k].trim() ? labels[k] : fb);
  if (status === 'ending') return `<span class="adv-ending-pill" data-advance-ending="ending">${esc(label('endingPill', 'Advance ending'))}</span>`;
  if (status === 'lastFull') return `<span class="adv-lastfull-pill" data-advance-ending="lastFull">${esc(label('lastFullPill', 'Advance last month'))}</span>`;
  return '';
}
export function advanceEndingCsv(board) {
  const b = board ?? buildAdvanceEnding(null, '');
  const lines = [
    'month,next_month,holders,ending,last_full,safe,unknown_price,total_credit_pkr,ending_shortfall_pkr',
    [b.month, b.nextMonth, b.holders, b.ending, b.lastFull, b.safe, b.unknownPrice,
      (b.totalCreditCents / 100).toFixed(2), (b.endingShortfallCents / 100).toFixed(2)].join(','),
    'package,ending,shortfall_pkr',
  ];
  const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  for (const row of b.byPackage) lines.push([csvCell(row.label), row.ending, (row.shortfallCents / 100).toFixed(2)].join(','));
  return `${lines.join('\n')}\n`;
}
export function advanceEndingFilename(month) {
  return `advance-ending-${canonicalBillMonth(month) ?? 'month'}.csv`;
}
