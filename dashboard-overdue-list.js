/*
 * Dashboard overdue list — the customers who have waited longest,
 * oldest due date first, with the days each one is overdue and the
 * amount still owed in PKR, plus the total overdue in PKR.
 *
 * The view is composed from the bills the app already keeps —
 * nothing here edits a bill, a payment, or a customer, and nobody
 * is suspended or disconnected from this list. Each customer
 * contributes the positive remaining balances of the bills whose
 * due date is already past, read through the allocation engine, so
 * a bill paid in full counts for nothing and a partly paid bill
 * counts only its remainder. Archived customers never appear, and
 * neither do free connections, which never owe anything. A bill
 * with no usable due date never appears — no due date is ever
 * invented — and a bill with no usable amount never appears. The
 * oldest due date decides the order: the longest-waiting dues sit
 * at the top, so the owner deals with the oldest money first
 * instead of the loudest customer first. All money is PKR only,
 * never converted to any other currency, and a list with no
 * overdue dues reads zero, never a blank.
 */

import { calculatePaymentAllocations, formatPKR } from './core.js';
import { formatDateYmd, escapeHtml } from './dashboard-daily-closing.js';
import { formatDayLabel } from './dashboard-upcoming-dues.js';
import { diffCalendarDays } from './dashboard-top-defaulters.js';
import { t } from './nav-language.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const foldDigits=(s)=>String(s).replace(/[۰-۹]/g,(d)=>d.charCodeAt(0)-0x6f0).replace(/[٠-٩]/g,(d)=>d.charCodeAt(0)-0x660).replace(/[０-９]/g,(d)=>d.charCodeAt(0)-0xff10);
const flagOn=(v)=>v===true||v===1||(typeof v==='string'&&/^(true|0*1|on|yes|y|enabled)$/i.test(v.trim()));
const foldFw=(s)=>String(s).replace(/[\uff01-\uff5e]/g,(c)=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/\u3000/g,' ');
const stripBracket=(s)=>/^[\[\(\{]/.test(s)?s.replace(/^[\[\(\{]+/,'').replace(/[\]\)\}]+[.,;:]*$/,'').trim():s.trim();
const idKey=(v)=>{const s=stripBracket(foldFw(cleanText(v)).normalize('NFC').trim().toLowerCase());return /^\d+$/.test(s)?(s.replace(/^0+(?=\d)/,'')||'0'):s;};
const safeList=(fn)=>{try{const v=fn();return Array.isArray(v)?v:[];}catch{return[];}};
const safeCustomersOf=(state)=>safeList(()=>state?.customers).filter((c)=>c&&typeof c==='object').map((c)=>{try{return {...c,bills:safeList(()=>c.bills).filter((b)=>b&&typeof b==='object')};}catch{return null;}}).filter(Boolean);
const textVal=(v)=>(typeof v==='string'||(typeof v==='number'&&Number.isFinite(v)))?String(v):'';
const amountCents=(v)=>{let n=null;if(typeof v==='number'&&Number.isFinite(v))n=v;else if(typeof v==='string'){const s=foldFw(foldDigits(v)).trim().replace(/^(?:rs\.?|pkr|₨|rupees?|روپے)\s*:?\s*/i,'').replace(/\s*:?\s*(?:rs\.?|pkr|₨|rupees?|روپے|\/-)$/i,'').replace(/[,،٬，\s]/g,'').replace('٫','.');if(/^\d+(\.\d{1,2})?$/.test(s))n=Number(s);}if(n===null)return null;const c=Math.round(n*100);return c>0&&Number.isSafeInteger(c)?c:null;};
const balanceCents=(v)=>{if(typeof v!=='number'||!Number.isFinite(v))return null;const c=Math.round(v);return c>0&&Number.isSafeInteger(c)?c:null;};
const safeCents=(v)=>(typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.round(v)):0);
const cleanText=(v)=>textVal(v).replace(/[\u0640\u00ad\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'');
const isPlaceholder=(v)=>{if(typeof v!=='string')return !textVal(v).trim();const s=stripBracket(cleanText(v).trim().toLowerCase());if(!s)return true;const tok=/^(?:[-—–_.?]+|n\/?a|na|null|none|nil|unknown|missing|blank|tbd)$/;return s.replace(/n\/a/g,'na').split(/[\s]*[-\/|,]+[\s]*/).filter(Boolean).every((p)=>tok.test(p));};
const displayText=(v)=>isPlaceholder(v)?'':stripBracket(cleanText(v).trim());
const normDateText=(v)=>{const s=typeof v==='string'?foldDigits(v).trim():'';const m=/^(\d{4})[-/.／](\d{1,2})[-/.／](\d{1,2})$/.exec(s);return m?`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`:s;};
const normMonthText=(v)=>{const s=typeof v==='string'?foldDigits(v).trim():'';const m=/^(\d{4})[-/.／](\d{1,2})$/.exec(s);return m?`${m[1]}-${m[2].padStart(2,'0')}`:s;};
const safeVal=(fn,fb)=>{try{return fn();}catch{return fb;}};
const allocFor=(allocations,id,monthKey,rawMonth)=>safeVal(()=>allocations.forMonth?.(id,monthKey),undefined)??safeVal(()=>allocations.forMonth?.(id,rawMonth),undefined);



/**
 * Calculates the overdue list for the reference day: one row per
 * customer with a positive remaining balance on a bill whose due
 * date is already past, oldest due date first.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The day "today" is (required; the
 *   caller owns the clock, this module never reads it)
 * @returns {Object} { referenceDate, rows, totalCents, totalCount }
 *   — money in integer cents; rows carry customerId, customerName,
 *   mohalla, oldestDueDate, oldestDueLabel, daysOverdue,
 *   amountCents, and billCount, in oldest-first order
 */
export function calculateOverdueList(state, referenceDate) {
  const today = formatDateYmd(referenceDate);
  const summary = {
    referenceDate: today,
    rows: [],
    totalCents: 0,
    totalCount: 0
  };
  if (!today) return summary;

  const safeCustomers = safeCustomersOf(state);
  const allocations = calculatePaymentAllocations({ customers: safeCustomers });
  const rows = [];
  const seenCustomers = new Set();
  for (const customer of safeCustomers) {
    if (!customer || typeof customer !== 'object' || flagOn(customer.archived)) continue;
    // Owner rule: free connections never owe anything — they are
    // excluded from defaulter lists, and this list is one. The free
    // check runs before the duplicate registry so a free first row
    // can never hide a paying row with the same id.
    if (flagOn(customer.isFreeConnection)) continue;
    const custId = customer.id ?? customer.customerId ?? customer.customer_id;
    const customerKey = idKey(custId);
    if (customerKey) { if (seenCustomers.has(customerKey)) continue; seenCustomers.add(customerKey); }
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    const seenMonths = new Set();
    let rowCents = 0;
    let billCount = 0;
    let oldestDueDate = '';
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      const rawMonth = bill.month ?? bill.billMonth ?? bill.monthKey;
      const monthKey = normMonthText(rawMonth);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey) || seenMonths.has(monthKey)) continue;
      const dueDate = normDateText(bill.dueDate ?? bill.due_date ?? bill.due);
      // A strict calendar day only, already past — a bill due today
      // is not yet late, and a bill with no usable due date is never
      // given an invented one.
      if (!DATE_RE.test(dueDate) || !formatDayLabel(dueDate)) continue;
      if (dueDate >= today) continue;
      const allocation = allocFor(allocations, custId, monthKey, rawMonth);
      const cents = balanceCents(allocation?.balanceDueCents) ?? (typeof allocation?.balanceDueCents === 'number' ? null : (amountCents(bill.dueAmount) ?? amountCents(bill.amountDue) ?? amountCents(bill.amount)));
      if (!cents) continue;
      seenMonths.add(monthKey);
      rowCents += cents;
      billCount += 1;
      if (!oldestDueDate || dueDate < oldestDueDate) oldestDueDate = dueDate;
    }
    if (rowCents <= 0 || !oldestDueDate) continue;
    rows.push({
      customerId: custId,
      customerNumber: customer.customerNumber,
      customerName: displayText(customer.name) || displayText(customer.customerName),
      mohalla: displayText(customer.mohalla) || displayText(customer.area),
      oldestDueDate,
      oldestDueLabel: formatDayLabel(oldestDueDate),
      daysOverdue: diffCalendarDays(today, oldestDueDate),
      amountCents: rowCents,
      billCount
    });
  }
  // Oldest due date first; a tie on the oldest date is broken by
  // the larger amount, then by the customer number.
  const naturalNumber = (v) => stripBracket(foldFw(foldDigits(cleanText(v))).normalize('NFC').trim().toLowerCase())
    .split(/(\d+)/).map((part) => (/^\d+$/.test(part) ? part.padStart(12, '0') : part)).join('');
  rows.sort((a, b) =>
    a.oldestDueDate.localeCompare(b.oldestDueDate) ||
    b.amountCents - a.amountCents ||
    naturalNumber(a.customerNumber).localeCompare(naturalNumber(b.customerNumber)) ||
    displayText(a.customerName).localeCompare(displayText(b.customerName))
  );
  summary.rows = rows;
  summary.totalCents = rows.reduce((sum, row) => sum + row.amountCents, 0);
  summary.totalCount = rows.length;
  return summary;
}

/**
 * Builds the list rows HTML for the overdue view: one row per
 * customer, in oldest-first order, with name, PKR amount, mohalla,
 * days overdue, and the oldest due date.
 *
 * @param {Object} summary - Output of calculateOverdueList
 * @returns {string} The row items HTML (empty when the summary
 *   carries no rows)
 */
export function overdueListSectionHtml(summary) {
  const rows = safeList(() => summary?.rows).filter((row) => row && typeof row === 'object')
    .map((row) => ({ customerName: safeVal(() => row.customerName, ''), mohalla: safeVal(() => row.mohalla, ''), daysOverdue: safeVal(() => row.daysOverdue, 0), oldestDueLabel: safeVal(() => row.oldestDueLabel, ''), amountCents: safeVal(() => row.amountCents, 0) }));
  return rows.map((row) => {
    const days = typeof row.daysOverdue === 'number' && Number.isFinite(row.daysOverdue) ? Math.max(0, Math.trunc(row.daysOverdue)) : 0;
    const daysText = t(days === 1 ? 'dash_overdue_days_sing' : 'dash_overdue_days_plur', null, { count: days });
    const meta = [displayText(row.mohalla), daysText, displayText(row.oldestDueLabel)].filter(Boolean).join(' · ');
    return `<li><span class="provider-breakdown-name">${escapeHtml(displayText(row.customerName) || t('dash_fallback_unnamed'))}</span><strong>${escapeHtml(formatPKR(safeCents(row.amountCents) / 100))}</strong>${meta ? `<span class="provider-breakdown-meta">${escapeHtml(meta)}</span>` : ''}</li>`;
  }).join('');
}

/**
 * Renders the overdue list into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateOverdueList
 */
export function renderOverdueList(doc, summary) {
  if (!doc || typeof doc.getElementById !== 'function' || !summary || typeof summary !== 'object') return;
  const el = (id) => { try { return doc.getElementById(id); } catch { return null; } };
  const rowsRaw = safeVal(() => summary.rows, null);
  const rowList = (Array.isArray(rowsRaw) ? rowsRaw : []).filter((row) => row && typeof row === 'object');
  const totalCents = Array.isArray(rowsRaw)
    ? rowList.reduce((sum, row) => sum + safeCents(safeVal(() => row.amountCents, 0)), 0)
    : safeCents(safeVal(() => summary.totalCents, 0));
  const totalEl = el('dolOverdueTotal');
  if (totalEl) safeVal(() => { totalEl.textContent = formatPKR(totalCents / 100); }, null);
  const lineEl = el('dolOverdueLine');
  if (lineEl) {
    const count = rowList.length;
    safeVal(() => { lineEl.textContent = t(count === 1 ? 'dash_overdue_customers_sing' : 'dash_overdue_customers_plur', null, { count }); }, null);
  }
  const hasRows = rowList.length > 0;
  const rowsEl = el('dolOverdueRows');
  if (rowsEl) safeVal(() => { rowsEl.innerHTML = hasRows ? overdueListSectionHtml(summary) : ''; }, null);
  const emptyEl = el('dolOverdueEmpty');
  if (emptyEl) safeVal(() => { emptyEl.hidden = hasRows; }, null);
}
