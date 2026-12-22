/*
 * Dashboard upcoming dues — the bills falling due in the next seven
 * days, split per day, with the seven-day total in PKR.
 *
 * The view is composed from the bills the app already keeps —
 * nothing here edits a bill, a payment, or a customer. Each bill
 * contributes the positive remaining balance of its own month, read
 * through the allocation engine, so a bill already paid in full
 * counts for nothing and a partly paid bill counts only its
 * remainder. Archived customers never appear, and a bill with no
 * usable amount never appears; no due date is ever invented.
 *
 * Window rule (seven calendar days, inclusive on both ends, no
 * clock read — the caller supplies the reference day):
 *   - dueDate == today ............ included (due today, not yet late)
 *   - today < dueDate <= today+6 .. included
 *   - dueDate < today ............. excluded (already overdue — that
 *     is the overdue list's job, not this view's)
 *   - dueDate > today+6 ........... excluded (outside the week)
 *   - no dueDate, or a due date that is not a strict calendar day
 *     ............................ excluded, never given an invented
 *     due date (a bill month's 5th is NOT assumed when no due date
 *     is stored)
 *   - remaining balance <= 0 ...... never appears
 *
 * This is the forward window the pre-due reminder queue already
 * uses, stretched to the full week and split per day instead of one
 * row per customer: Saad knows on Monday which doors to knock on
 * by Sunday. All money is PKR only, never converted to any other
 * currency, and a day with no dues reads zero, never a blank.
 */

import { calculatePaymentAllocations, formatPKR } from './core.js';
import { formatDateYmd, escapeHtml } from './dashboard-daily-closing.js';
import { t } from './nav-language.js';

export const UPCOMING_DUES_WINDOW_DAYS = 7;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return DAYS_IN_MONTH[month - 1];
}

/**
 * Adds whole calendar days to a strict YYYY-MM-DD date, using pure
 * calendar arithmetic — no clock is ever read here.
 *
 * @param {string} ymd - A strict YYYY-MM-DD date
 * @param {number} offset - Whole days to add (may be negative)
 * @returns {string} The resulting YYYY-MM-DD date, or '' when the
 *   input is not a strict calendar date
 */
export function addDaysYmd(ymd, offset) {
  if (typeof offset !== 'number' || !Number.isFinite(offset) || Math.abs(offset) > 3660) return '';
  const cleanYmd = normDateText(ymd);
  if (!DATE_RE.test(cleanYmd)) return '';
  ymd = cleanYmd;
  let year = Number(ymd.slice(0, 4));
  let month = Number(ymd.slice(5, 7));
  let day = Number(ymd.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return '';
  let remaining = Math.trunc(offset) || 0;
  if (remaining >= 0) {
    while (remaining > 0) {
      const room = daysInMonth(year, month) - day;
      if (remaining <= room) {
        day += remaining;
        remaining = 0;
      } else {
        remaining -= (room + 1);
        day = 1;
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
    }
  } else {
    while (remaining < 0) {
      if (day + remaining >= 1) {
        day += remaining;
        remaining = 0;
      } else {
        remaining += day;
        month -= 1;
        if (month < 1) {
          month = 12;
          year -= 1;
        }
        day = daysInMonth(year, month);
      }
    }
  }
  const pad = (value) => String(value).padStart(2, '0');
  if (year < 0 || year > 9999) return '';
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;
}

/**
 * Reads a strict YYYY-MM-DD date the way the ledger reads it:
 * "5 Nov 2026".
 *
 * @param {string} ymd - A strict YYYY-MM-DD date
 * @returns {string} The day label, or '' for anything else
 */
export function formatDayLabel(ymd) {
  ymd = normDateText(ymd);
  if (!DATE_RE.test(ymd)) return '';
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(5, 7));
  const day = Number(ymd.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return '';
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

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
 * Calculates the upcoming-dues view for the seven days starting on
 * the reference day.
 *
 * @param {Object} state - Application state
 * @param {Date} referenceDate - The first day of the window
 *   (required; the caller owns the clock, this module never reads it)
 * @returns {Object} { startDate, endDate, days, totalCents,
 *   totalCount } — money in integer cents; days always holds all
 *   seven days in order, each with its own bills, day total, and
 *   count, even when a day has no dues
 */
export function calculateUpcomingDues(state, referenceDate) {
  const startDate = formatDateYmd(referenceDate);
  const summary = {
    startDate,
    endDate: '',
    days: [],
    totalCents: 0,
    totalCount: 0
  };
  if (!startDate) return summary;

  const days = [];
  for (let offset = 0; offset < UPCOMING_DUES_WINDOW_DAYS; offset += 1) {
    const date = addDaysYmd(startDate, offset);
    days.push({
      date,
      label: formatDayLabel(date),
      bills: [],
      dayTotalCents: 0,
      dayCount: 0
    });
  }
  summary.endDate = days[days.length - 1].date;
  summary.days = days;
  const byDate = new Map(days.map((day) => [day.date, day]));

  const safeCustomers = safeCustomersOf(state);
  const allocations = calculatePaymentAllocations({ customers: safeCustomers });
  const seenCustomers = new Set();
  for (const customer of safeCustomers) {
    if (!customer || typeof customer !== 'object' || flagOn(customer.archived) || flagOn(customer.isFreeConnection)) continue;
    const custId = customer.id ?? customer.customerId ?? customer.customer_id;
    const customerKey = idKey(custId);
    if (customerKey) { if (seenCustomers.has(customerKey)) continue; seenCustomers.add(customerKey); }
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    const seenMonths = new Set();
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      const rawMonth = bill.month ?? bill.billMonth ?? bill.monthKey;
      const monthKey = normMonthText(rawMonth);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey) || seenMonths.has(monthKey)) continue;
      const slot = byDate.get(normDateText(bill.dueDate ?? bill.due_date ?? bill.due));
      if (!slot) continue;
      const allocation = allocFor(allocations, custId, monthKey, rawMonth);
      const cents = balanceCents(allocation?.balanceDueCents) ?? (typeof allocation?.balanceDueCents === 'number' ? null : (amountCents(bill.dueAmount) ?? amountCents(bill.amountDue) ?? amountCents(bill.amount)));
      if (!cents) continue;
      seenMonths.add(monthKey);
      slot.bills.push({
        customerId: custId,
        customerName: displayText(customer.name) || displayText(customer.customerName),
        mohalla: displayText(customer.mohalla) || displayText(customer.area),
        month: monthKey,
        amountCents: cents
      });
      slot.dayTotalCents += cents;
      slot.dayCount += 1;
      summary.totalCents += cents;
      summary.totalCount += 1;
    }
  }
  return summary;
}

/**
 * Builds the per-day list HTML for the upcoming-dues view: one
 * group per day, in window order, each with its bills (name, PKR
 * amount, mohalla and bill month) and its day total. A day with no
 * dues reads plainly, never a blank.
 *
 * @param {Object} summary - Output of calculateUpcomingDues
 * @returns {string} The day groups HTML (empty when the summary
 *   carries no days)
 */
export function upcomingDuesSectionHtml(summary) {
  const days = safeList(() => summary?.days).filter((day) => day && typeof day === 'object')
    .map((day) => ({ label: safeVal(() => day.label, ''), dayTotalCents: safeVal(() => day.dayTotalCents, 0), bills: safeVal(() => day.bills, null) }));
  return days.map((day) => {
    const dayBills = (Array.isArray(day.bills) ? day.bills : []).filter((bill) => bill && typeof bill === 'object')
      .map((bill) => ({ customerName: safeVal(() => bill.customerName, ''), mohalla: safeVal(() => bill.mohalla, ''), month: safeVal(() => bill.month, ''), amountCents: safeVal(() => bill.amountCents, 0) }));
    const dayCount = dayBills.length;
    const dayTotalCents = Array.isArray(day.bills)
      ? dayBills.reduce((sum, bill) => sum + safeCents(bill.amountCents), 0)
      : safeCents(day.dayTotalCents);
    const billsHtml = dayBills.length === 0
      ? `<p class="fcst-area-sub">${escapeHtml(t('dash_upcoming_day_empty'))}</p>`
      : `<ul class="provider-cost-list">${dayBills.map((bill) => {
        const meta = [displayText(bill.mohalla), displayText(bill.month)].filter(Boolean).join(' · ');
        return `<li><span class="provider-breakdown-name">${escapeHtml(displayText(bill.customerName) || t('dash_fallback_unnamed'))}</span><strong>${escapeHtml(formatPKR(safeCents(bill.amountCents) / 100))}</strong>${meta ? `<span class="provider-breakdown-meta">${escapeHtml(meta)}</span>` : ''}</li>`;
      }).join('')}</ul>`;
    const countText = t(dayCount === 1 ? 'dash_upcoming_bills_sing' : 'dash_upcoming_bills_plur', null, { count: dayCount });
    return `<div class="fcst-area-row"><div class="fcst-area-head"><span class="fcst-area-label">${escapeHtml(displayText(day.label))}</span><span class="fcst-area-figures">${escapeHtml(formatPKR(dayTotalCents / 100))}</span></div><p class="fcst-area-sub">${escapeHtml(countText)}</p>${billsHtml}</div>`;
  }).join('');
}

/**
 * Renders the upcoming-dues view into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateUpcomingDues
 */
export function renderUpcomingDues(doc, summary) {
  if (!doc || typeof doc.getElementById !== 'function' || !summary || typeof summary !== 'object') return;
  const el = (id) => { try { return doc.getElementById(id); } catch { return null; } };
  const daysRaw = safeVal(() => summary.days, null);
  const dayList = (Array.isArray(daysRaw) ? daysRaw : []).filter((day) => day && typeof day === 'object');
  const billsOf = (day) => { const bills = safeVal(() => day.bills, null); return (Array.isArray(bills) ? bills : []).filter((bill) => bill && typeof bill === 'object'); };
  const totalCents = Array.isArray(daysRaw)
    ? dayList.reduce((sum, day) => sum + billsOf(day).reduce((inner, bill) => inner + safeCents(safeVal(() => bill.amountCents, 0)), 0), 0)
    : safeCents(safeVal(() => summary.totalCents, 0));
  const totalEl = el('dudSevenDayTotal');
  if (totalEl) safeVal(() => { totalEl.textContent = formatPKR(totalCents / 100); }, null);
  const lineEl = el('dudSevenDayLine');
  if (lineEl) {
    const startLabel = formatDayLabel(safeVal(() => summary.startDate, ''));
    const endLabel = formatDayLabel(safeVal(() => summary.endDate, ''));
    safeVal(() => {
      lineEl.textContent = startLabel && endLabel
        ? t('dash_upcoming_period', null, { start: startLabel, end: endLabel })
        : '';
    }, null);
  }
  const hasBills = dayList.some((day) => billsOf(day).length > 0);
  // Collect Tab polish: a PKR 0 week collapses to one compact row
  // (title + PKR 0 badge) instead of a ~220px tall card. The total,
  // line and empty elements keep their textContent, so the plan472
  // pins stay green.
  const card = safeVal(() => totalEl?.closest?.('.collection-forecast-card'), null);
  safeVal(() => { if (card?.classList) card.classList.toggle('collection-forecast-card--compact-zero', !hasBills); }, null);
  const daysEl = el('dudUpcomingDays');
  if (daysEl) safeVal(() => { daysEl.innerHTML = hasBills ? upcomingDuesSectionHtml(summary) : ''; }, null);
  const emptyEl = el('dudUpcomingEmpty');
  if (emptyEl) safeVal(() => { emptyEl.hidden = hasBills; }, null);
}
