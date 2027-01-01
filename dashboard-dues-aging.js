/**
 * dashboard-dues-aging.js
 * Outstanding Dues Aging Analytics & Receivables Report Suite.
 *
 * Implements:
 * - Dues aging bucketed into 0-30 / 31-60 / 61-90 / 90+ days past due date from saved bills.
 * - Integration with real cash allocations via calculatePaymentAllocations.
 * - Customer counts + PKR volume per bucket + % share of total receivables.
 * - Multi-bill per-customer bucket distribution (0-30, 31-60, 61-90, 90+).
 * - Pure-vector SVG visualizer (renderDuesAgingSvg) with responsive bars and KPI telemetry.
 * - Customer drill-down list with dynamic filtering (by bucket, area, search query) and direct profile navigation.
 * - RFC-4180 compliant CSV export with UTF-8 BOM.
 * - Formal clipboard briefing summary for management and WhatsApp recovery dispatch.
 * - Accessible dialog modal (setupDuesAgingModal) with keyboard and print support.
 */

import {
  calculatePaymentAllocations,
  formatPKR,
  manualBaqayaEntriesWithRemaining,
  monthsForHistory
} from './core.js';
import { DEFAULT_BILL_DUE_DAY } from './billing-cycle-choice.js';
import { canonicalMohalla } from './phase3.js';

const foldDigits=(s)=>String(s).replace(/[۰-۹]/g,(d)=>d.charCodeAt(0)-0x6f0).replace(/[٠-٩]/g,(d)=>d.charCodeAt(0)-0x660).replace(/[０-９]/g,(d)=>d.charCodeAt(0)-0xff10);
const flagOn=(v)=>v===true||v===1||(typeof v==='string'&&/^(true|0*1|on|yes|y|enabled)$/i.test(v.trim()));
const foldFw=(s)=>String(s).replace(/[\uff01-\uff5e]/g,(c)=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/\u3000/g,' ');
const stripBracket=(s)=>/^[\[\(\{]/.test(s)?s.replace(/^[\[\(\{]+/,'').replace(/[\]\)\}]+[.,;:]*$/,'').trim():s.trim();
const idKey=(v)=>{const s=stripBracket(foldFw(cleanText(v)).normalize('NFC').trim().toLowerCase());return /^\d+$/.test(s)?(s.replace(/^0+(?=\d)/,'')||'0'):s;};
const safeList=(fn)=>{try{const v=fn();return Array.isArray(v)?v:[];}catch{return[];}};
const safeCustomersOf=(state)=>safeList(()=>state?.customers).filter((c)=>c&&typeof c==='object').map((c)=>{try{return {...c,bills:safeList(()=>c.bills).filter((b)=>b&&typeof b==='object')};}catch{return null;}}).filter(Boolean);
const pctVal=(v)=>(typeof v==='number'&&Number.isFinite(v)?Math.min(100,Math.max(0,v)):0);
const oneLine=(v)=>cleanText(v).replace(/[\r\n\v\f\u0085\u2028\u2029]+/g,' ').trim();
const textVal=(v)=>(typeof v==='string'||(typeof v==='number'&&Number.isFinite(v)))?String(v):'';
const amountCents=(v)=>{let n=null;if(typeof v==='number'&&Number.isFinite(v))n=v;else if(typeof v==='string'){const s=foldFw(foldDigits(v)).trim().replace(/^(?:rs\.?|pkr|₨|rupees?|روپے)\s*:?\s*/i,'').replace(/\s*:?\s*(?:rs\.?|pkr|₨|rupees?|روپے|\/-)$/i,'').replace(/[,،٬，\s]/g,'').replace('٫','.');if(/^\d+(\.\d{1,2})?$/.test(s))n=Number(s);}if(n===null)return null;const c=Math.round(n*100);return c>0&&Number.isSafeInteger(c)?c:null;};
const balanceCents=(v)=>{if(typeof v!=='number'||!Number.isFinite(v))return null;const c=Math.round(v);return c>0&&Number.isSafeInteger(c)?c:null;};
const safeCount=(v)=>{const n=typeof v==='number'&&Number.isFinite(v)?Math.trunc(v):0;return Math.max(0,n);};
const safeMoney=(v)=>{const n=typeof v==='number'&&Number.isFinite(v)?Math.round(v):0;return Math.max(0,n);};
const cleanText=(v)=>textVal(v).replace(/[\u0640\u00ad\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'');
const isPlaceholder=(v)=>{if(typeof v!=='string')return !textVal(v).trim();const s=stripBracket(cleanText(v).trim().toLowerCase());if(!s)return true;const tok=/^(?:[-—–_.?]+|n\/?a|na|null|none|nil|unknown|missing|blank|tbd)$/;return s.replace(/n\/a/g,'na').split(/[\s]*[-\/|,]+[\s]*/).filter(Boolean).every((p)=>tok.test(p));};
const displayText=(v)=>isPlaceholder(v)?'':stripBracket(cleanText(v).trim());
const normDateText=(v)=>{const s=typeof v==='string'?foldDigits(v).trim():'';const m=/^(\d{4})[-/.／](\d{1,2})[-/.／](\d{1,2})$/.exec(s);return m?`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`:s;};
const normMonthText=(v)=>{const s=typeof v==='string'?foldDigits(v).trim():'';const m=/^(\d{4})[-/.／](\d{1,2})$/.exec(s);return m?`${m[1]}-${m[2].padStart(2,'0')}`:s;};
const safeVal=(fn,fb)=>{try{return fn();}catch{return fb;}};
const allocFor=(allocations,id,monthKey,rawMonth)=>safeVal(()=>allocations.forMonth?.(id,monthKey),undefined)??safeVal(()=>allocations.forMonth?.(id,rawMonth),undefined);


export const DUES_AGING_BUCKETS = [
  {
    key: 'b0_30',
    label: '0–30 Days',
    shortLabel: '0–30d',
    rangeLabel: '0 to 30 days overdue',
    minDays: 0,
    maxDays: 30,
    color: '#10b981', // Emerald green
    statusLabel: 'Current / Mild',
    badgeClass: 'aging-badge-mild'
  },
  {
    key: 'b31_60',
    label: '31–60 Days',
    shortLabel: '31–60d',
    rangeLabel: '31 to 60 days overdue',
    minDays: 31,
    maxDays: 60,
    color: '#f59e0b', // Amber
    statusLabel: 'Moderate Overdue',
    badgeClass: 'aging-badge-moderate'
  },
  {
    key: 'b61_90',
    label: '61–90 Days',
    shortLabel: '61–90d',
    rangeLabel: '61 to 90 days overdue',
    minDays: 61,
    maxDays: 90,
    color: '#f97316', // Orange
    statusLabel: 'Severe Overdue',
    badgeClass: 'aging-badge-severe'
  },
  {
    key: 'b90_plus',
    label: '90+ Days',
    shortLabel: '90+d',
    rangeLabel: 'Over 90 days overdue',
    minDays: 91,
    maxDays: Infinity,
    color: '#ef4444', // Red
    statusLabel: 'Critical Delinquency',
    badgeClass: 'aging-badge-critical'
  }
];

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  let text;
  try { text = String(str); } catch { return ''; }
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str) {
  return escapeHtml(str);
}

/**
 * Formats a Date object as YYYY-MM-DD using Pakistan Standard Time (Asia/Karachi) calendar date.
 * @param {Date} date
 * @returns {string}
 */
export function formatDateYmd(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Resolves bill due date.
 * If bill has explicit dueDate string, uses that.
 * If bill only has month (YYYY-MM), defaults to the 5th of that month
 * (the shared house rule: DEFAULT_BILL_DUE_DAY in billing-cycle-choice.js).
 * @param {object} bill
 * @returns {Date|null}
 */
export function parseBillDueDate(bill) {
  if (!bill || typeof bill !== 'object') return null;
  const dueText = normDateText(safeVal(() => bill.dueDate ?? bill.due_date ?? bill.due, ''));
  const dueMatch = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(dueText);
  if (dueMatch) {
    const y = Number(dueMatch[1]); const m = Number(dueMatch[2]) - 1; const d = Number(dueMatch[3]);
    const date = new Date(Date.UTC(y, m, d, 7, 0, 0));
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m && date.getUTCDate() === d) return date;
  }
  const monthText = normMonthText(safeVal(() => bill.month ?? bill.billMonth ?? bill.monthKey, ''));
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(monthText)) {
    const [y, m] = monthText.split('-');
    // Sharafat 37: house rule is the 5th (DEFAULT_BILL_DUE_DAY), not the 10th.
    // The 07:00 UTC construction stays: it is 12:00 PKT on the due day, so
    // formatDateYmd (Asia/Karachi) returns the due day itself.
    return new Date(Date.UTC(Number(y), Number(m) - 1, DEFAULT_BILL_DUE_DAY, 7, 0, 0));
  }
  return null;
}

/**
 * Calculates days overdue from bill due date relative to reference date.
 * If due date is in the future, returns 0.
 * Invariant across all execution environments by comparing calendar days in Pakistan time.
 * @param {Date} dueDate
 * @param {Date} referenceDate
 * @returns {number}
 */
export function calculateDaysOverdue(dueDate, referenceDate = new Date()) {
  const toDate = (v) => {
    if (v instanceof Date) return v;
    const text = normDateText(typeof v === 'string' ? v : '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return new Date(`${text}T12:00:00+05:00`);
    return new Date(v);
  };
  if (!(dueDate instanceof Date) || isNaN(dueDate.getTime())) return 0;
  const ref = toDate(referenceDate);
  if (isNaN(ref.getTime())) return 0;

  const dueYmd = formatDateYmd(dueDate);
  const refYmd = formatDateYmd(ref);
  if (!dueYmd || !refYmd) return 0;

  const [dy, dm, dd] = dueYmd.split('-').map(Number);
  const [ry, rm, rd] = refYmd.split('-').map(Number);

  const dueUtc = Date.UTC(dy, dm - 1, dd);
  const refUtc = Date.UTC(ry, rm - 1, rd);

  const diffDays = Math.floor((refUtc - dueUtc) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

/**
 * Determines which aging bucket key a given overdue day count belongs to.
 * @param {number} daysOverdue
 * @returns {string} 'b0_30' | 'b31_60' | 'b61_90' | 'b90_plus'
 */
export function resolveAgingBucketKey(daysOverdue) {
  const rawDays = typeof daysOverdue === 'string' ? Number(foldDigits(daysOverdue).trim()) : daysOverdue;
  const days = typeof rawDays === 'number' && Number.isFinite(rawDays) ? Math.max(0, Math.trunc(rawDays)) : 0;
  if (days <= 30) return 'b0_30';
  if (days <= 60) return 'b31_60';
  if (days <= 90) return 'b61_90';
  return 'b90_plus';
}

/**
 * Calculates comprehensive Dues Aging breakdown across all customer bills.
 *
 * @param {object} state - App state with customers, areas, packages, etc.
 * @param {Date} [referenceDate=new Date()] - Reference calculation date
 * @returns {object} Dues aging breakdown data
 */
export function calculateDuesAgingBreakdown(state, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const refTime = ref.getTime();
  const safeCustomers = safeCustomersOf(state);
  const allocations = calculatePaymentAllocations({ customers: safeCustomers });
  const retainedMonths = new Set(monthsForHistory(ref));

  const buckets = DUES_AGING_BUCKETS.map(def => ({
    ...def,
    customerCount: 0,
    totalOverdue: 0,
    percentOfTotal: 0,
    customerIds: new Set(),
    unpaidBillsCount: 0
  }));

  const bucketMap = new Map();
  for (const b of buckets) {
    bucketMap.set(b.key, b);
  }

  const customers = [];
  const areaAggregationMap = new Map();

  let totalOutstanding = 0;
  let totalWeightedDayAmount = 0;

  // Sharafat 42: bills the 24-month retention window drops are counted here
  // (count + remaining balance) so the modal/CSV/briefing can list them
  // instead of vanishing them silently. Totals and buckets are unchanged.
  let excludedBillsCount = 0;
  let excludedAmountCents = 0;
  // Chief aging spec 2027-01-01: future month bill aging mein NAHI
  // (aur puranay excluded mein bhi nahi — alag gintee), manual baqaya
  // aging kul mein shamil taake rakam Due/Dashboard se exact milay.
  let futureBillsCount = 0;
  let futureAmountCents = 0;
  let manualBaqayaCentsTotal = 0;
  const currentMonthKey = formatDateYmd(ref).slice(0, 7);

  const seenCustomers = new Set();
  for (const c of safeCustomers) {
    if (!c || typeof c !== 'object' || flagOn(c.archived) || flagOn(c.isFreeConnection)) continue;
    const custId = c.id ?? c.customerId ?? c.customer_id;
    const customerKey = idKey(custId);
    if (customerKey) { if (seenCustomers.has(customerKey)) continue; seenCustomers.add(customerKey); }

    let customerDueCents = 0;
    let customerOldestDueDate = null;
    let customerMaxOverdueDays = 0;
    const unpaidBills = [];

    const customerBucketCents = {
      b0_30: 0,
      b31_60: 0,
      b61_90: 0,
      b90_plus: 0
    };

    const seenMonths = new Set();
    for (const bill of (Array.isArray(c.bills) ? c.bills : [])) {
      if (!bill || typeof bill !== 'object') continue;
      const rawMonth = bill.month ?? bill.billMonth ?? bill.monthKey;
      const monthKey = normMonthText(rawMonth);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey) || seenMonths.has(monthKey)) continue;
      seenMonths.add(monthKey);
      if (monthKey > currentMonthKey) {
        const futureAlloc = allocFor(allocations, custId, monthKey, rawMonth);
        const futureBalanceCents = balanceCents(futureAlloc?.balanceDueCents) ?? (typeof futureAlloc?.balanceDueCents === 'number' ? null : (amountCents(bill.dueAmount) ?? amountCents(bill.amountDue) ?? amountCents(bill.amount)));
        if (futureBalanceCents) {
          futureBillsCount++;
          futureAmountCents += futureBalanceCents;
        }
        continue;
      }
      if (!retainedMonths.has(monthKey)) {
        // Sharafat 42: the retention window is [current−23, current] — a bill
        // exactly 24 months back is OUT. Accumulate its remaining balance
        // (the allocation when present, else the house fallback below) so the
        // exclusion line can name it; a fully-paid old bill is not dues.
        const oldAlloc = allocFor(allocations, custId, monthKey, rawMonth);
        const oldBalanceCents = balanceCents(oldAlloc?.balanceDueCents) ?? (typeof oldAlloc?.balanceDueCents === 'number' ? null : (amountCents(bill.dueAmount) ?? amountCents(bill.amountDue) ?? amountCents(bill.amount)));
        if (oldBalanceCents) {
          excludedBillsCount++;
          excludedAmountCents += oldBalanceCents;
        }
        continue;
      }
      const alloc = allocFor(allocations, custId, monthKey, rawMonth);
      // Sharafat 42: house pattern — dueAmount first, legacy amount kept. A
      // bare bill.dueAmount swap would make a legacy amount-only bill age at
      // 0; the fallback fires only for unpriced bills, where dueAmount is
      // definitionally absent, so the swap would change nothing for them.
      const balanceDueCents = balanceCents(alloc?.balanceDueCents) ?? (typeof alloc?.balanceDueCents === 'number' ? null : (amountCents(bill.dueAmount) ?? amountCents(bill.amountDue) ?? amountCents(bill.amount)));

      if (balanceDueCents) {
        customerDueCents += balanceDueCents;
        const bDueDate = parseBillDueDate(bill);
        const daysOverdue = bDueDate ? calculateDaysOverdue(bDueDate, ref) : 0;

        if (daysOverdue > customerMaxOverdueDays) {
          customerMaxOverdueDays = daysOverdue;
        }
        if (bDueDate && (!customerOldestDueDate || bDueDate < customerOldestDueDate)) {
          customerOldestDueDate = bDueDate;
        }

        const bucketKey = resolveAgingBucketKey(daysOverdue);
        customerBucketCents[bucketKey] += balanceDueCents;

        unpaidBills.push({
          month: monthKey,
          dueAmount: ((amountCents(bill.dueAmount) ?? amountCents(bill.amountDue) ?? amountCents(bill.amount) ?? 0) / 100),
          balanceDue: Math.round(balanceDueCents / 100),
          // Sharafat 37: derive the row's due date from parseBillDueDate so it
          // can never drift from the helper again (was a hardcoded `${month}-10`).
          dueDate: formatDateYmd(bDueDate),
          daysOverdue,
          bucketKey
        });

        const bRef = bucketMap.get(bucketKey);
        if (bRef) {
          bRef.unpaidBillsCount++;
        }
      }
    }

    // Manual baqaya: entry tareekh ki umar se bucket, kul mein shamil
    // (Due/Dashboard kul = bill + baqaya, exact ek sach).
    let customerBaqayaCents = 0;
    let baqayaEntriesCount = 0;
    try {
      for (const entry of manualBaqayaEntriesWithRemaining(c)) {
        const remaining = balanceCents(entry?.remainingCents);
        if (!remaining) continue;
        customerBaqayaCents += remaining;
        baqayaEntriesCount++;
        const entryDate = parseBillDueDate({ dueDate: entry.date });
        const days = entryDate ? calculateDaysOverdue(entryDate, ref) : 0;
        if (days > customerMaxOverdueDays) customerMaxOverdueDays = days;
        customerBucketCents[resolveAgingBucketKey(days)] += remaining;
      }
    } catch { customerBaqayaCents = 0; baqayaEntriesCount = 0; }
    if (customerBaqayaCents > 0) {
      customerDueCents += customerBaqayaCents;
      manualBaqayaCentsTotal += customerBaqayaCents;
    }

    const totalDue = Math.round(customerDueCents / 100);
    if (totalDue <= 0) continue;

    // Largest-remainder rounding: the four bucket PKR figures must
    // always add up to totalDue (50c + 50c in two buckets is PKR 1
    // total, never PKR 1 + PKR 1). Remainder ties go to the oldest
    // bucket first.
    const bucketKeys = ['b90_plus', 'b61_90', 'b31_60', 'b0_30'];
    const bucketPkr = {};
    let floorSum = 0;
    for (const key of bucketKeys) {
      bucketPkr[key] = Math.floor(customerBucketCents[key] / 100);
      floorSum += bucketPkr[key];
    }
    let remainderUnits = totalDue - floorSum;
    const byRemainder = [...bucketKeys].sort((a, b) =>
      (customerBucketCents[b] % 100) - (customerBucketCents[a] % 100) ||
      bucketKeys.indexOf(a) - bucketKeys.indexOf(b));
    for (const key of byRemainder) {
      if (remainderUnits <= 0) break;
      if (customerBucketCents[key] > 0) { bucketPkr[key] += 1; remainderUnits -= 1; }
    }
    const b0_30 = bucketPkr.b0_30;
    const b31_60 = bucketPkr.b31_60;
    const b61_90 = bucketPkr.b61_90;
    const b90_plus = bucketPkr.b90_plus;

    // Primary bucket is determined by the oldest bucket containing an unpaid balance
    let primaryBucket = 'b0_30';
    if (b90_plus > 0) primaryBucket = 'b90_plus';
    else if (b61_90 > 0) primaryBucket = 'b61_90';
    else if (b31_60 > 0) primaryBucket = 'b31_60';

    const customerSummary = {
      id: custId,
      customerNumber: displayText(c.customerNumber),
      name: displayText(c.name) || displayText(c.customerName) || 'Unnamed',
      // Sharafat 41: group ageing areas through canonicalMohalla (label-only,
      // area-first) so spelling variants of one mohalla fold to one row —
      // 'Charyaa' / 'Mohalla Charyaa' / 'CHARYAA' all become 'Charyaa'. Every
      // consumer (CSV ledger, briefing, drill-down filter, table, area select)
      // reads customerSummary.area, so this one line fixes them all. THALI /
      // THALII and HAWELI / END POINT still split (no alias; documented by
      // test, follow-up candidate) — see the Sharafat 41 PR body.
      area: displayText(canonicalMohalla(displayText(c.area) || displayText(c.mohalla))?.label) || 'Unassigned',
      mohalla: displayText(c.mohalla),
      phone: displayText(c.phone),
      package: displayText(c.packageSpeed) || 'Unassigned',
      serviceStatus: displayText(c.serviceStatus) || 'active',
      totalDue,
      manualBaqayaPkr: Math.round(customerBaqayaCents / 100),
      baqayaEntriesCount,
      oldestOverdueDays: customerMaxOverdueDays,
      oldestDueDate: customerOldestDueDate ? formatDateYmd(customerOldestDueDate) : '',
      primaryBucket,
      b0_30,
      b31_60,
      b61_90,
      b90_plus,
      unpaidBills
    };

    customers.push(customerSummary);
    totalOutstanding += totalDue;
    totalWeightedDayAmount += (totalDue * customerMaxOverdueDays);

    // Update bucket counts
    if (b0_30 > 0) {
      const b = bucketMap.get('b0_30');
      b.totalOverdue += b0_30;
      b.customerIds.add(custId);
    }
    if (b31_60 > 0) {
      const b = bucketMap.get('b31_60');
      b.totalOverdue += b31_60;
      b.customerIds.add(custId);
    }
    if (b61_90 > 0) {
      const b = bucketMap.get('b61_90');
      b.totalOverdue += b61_90;
      b.customerIds.add(custId);
    }
    if (b90_plus > 0) {
      const b = bucketMap.get('b90_plus');
      b.totalOverdue += b90_plus;
      b.customerIds.add(custId);
    }

    // Area aggregation
    const areaKey = customerSummary.area;
    if (!areaAggregationMap.has(areaKey)) {
      areaAggregationMap.set(areaKey, {
        areaName: areaKey,
        totalDue: 0,
        customerCount: 0,
        b0_30: 0,
        b31_60: 0,
        b61_90: 0,
        b90_plus: 0
      });
    }
    const areaStats = areaAggregationMap.get(areaKey);
    areaStats.totalDue += totalDue;
    areaStats.customerCount++;
    areaStats.b0_30 += b0_30;
    areaStats.b31_60 += b31_60;
    areaStats.b61_90 += b61_90;
    areaStats.b90_plus += b90_plus;
  }

  // Finalize bucket metrics
  for (const b of buckets) {
    b.customerCount = b.customerIds.size;
    b.percentOfTotal = totalOutstanding > 0
      ? Number(((b.totalOverdue / totalOutstanding) * 100).toFixed(1))
      : 0;
  }

  const criticalOverduePkr = (bucketMap.get('b61_90')?.totalOverdue || 0) + (bucketMap.get('b90_plus')?.totalOverdue || 0);
  const criticalOverduePercent = totalOutstanding > 0
    ? Number(((criticalOverduePkr / totalOutstanding) * 100).toFixed(1))
    : 0;

  const weightedAverageDays = totalOutstanding > 0
    ? Math.round(totalWeightedDayAmount / totalOutstanding)
    : 0;

  let portfolioRiskStatus = 'Low Risk (Healthy Ledger)';
  let portfolioRiskBadgeClass = 'badge-expansion';
  if (totalOutstanding === 0) {
    portfolioRiskStatus = 'Clean Ledger (Zero Receivables)';
    portfolioRiskBadgeClass = 'badge-expansion';
  } else if (criticalOverduePercent >= 40) {
    portfolioRiskStatus = 'High Risk (Severe Aging)';
    portfolioRiskBadgeClass = 'badge-contraction';
  } else if (criticalOverduePercent >= 20) {
    portfolioRiskStatus = 'Moderate Risk (Aging Attention)';
    portfolioRiskBadgeClass = 'badge-stable';
  }

  // Sort customers descending by totalDue, then oldestOverdueDays
  customers.sort((a, b) => b.totalDue - a.totalDue || b.oldestOverdueDays - a.oldestOverdueDays || a.name.localeCompare(b.name) || textVal(a.id).localeCompare(textVal(b.id)));

  const areas = Array.from(areaAggregationMap.values())
    .sort((a, b) => b.totalDue - a.totalDue || b.customerCount - a.customerCount || a.areaName.localeCompare(b.areaName));

  // Sharafat 43: the as-of date is a PKT date, not a UTC one — formatDateYmd
  // (Asia/Karachi) instead of toISOString().slice(0, 10), which lags a day
  // behind in 00:00–04:59 PKT. The doc's "after ~05:00 PKT" window is
  // backwards: at 05:00 PKT UTC catches up, and an evening export was
  // always correct. The same swap is made at the CSV, briefing and
  // filename sites below.
  return {
    referenceDateStr: formatDateYmd(ref),
    totalOutstanding,
    totalAccounts: customers.length,
    criticalOverduePkr,
    criticalOverduePercent,
    weightedAverageDays,
    excludedBillsCount,
    excludedAmountPkr: Math.round(excludedAmountCents / 100),
    futureBillsCount,
    futureAmountPkr: Math.round(futureAmountCents / 100),
    manualBaqayaPkr: Math.round(manualBaqayaCentsTotal / 100),
    portfolioRiskStatus,
    portfolioRiskBadgeClass,
    buckets,
    customers,
    areas
  };
}

/**
 * Renders pure vector SVG aging breakdown chart.
 * Accessible, responsive, and light/dark theme compatible.
 *
 * @param {object} agingData - Data from calculateDuesAgingBreakdown
 * @param {object} [options={}]
 * @returns {string} SVG markup
 */
export function renderDuesAgingSvg(agingData, options = {}) {
  const dim = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) && v >= 200 && v <= 2000 ? Math.round(v) : fallback);
  const width = dim(safeVal(() => options?.width, undefined), 640);
  const height = dim(safeVal(() => options?.height, undefined), 260);
  const bucketsRaw = safeVal(() => agingData?.buckets, null);
  const bucketsIn = (Array.isArray(bucketsRaw) ? bucketsRaw : []).filter((b) => b && typeof b === 'object').map((b) => ({
    key: displayText(safeVal(() => b.key, '')), label: displayText(safeVal(() => b.label, '')),
    color: /^#[0-9a-fA-F]{3,8}$/.test(textVal(safeVal(() => b.color, ''))) ? textVal(safeVal(() => b.color, '')) : 'currentColor',
    totalOverdue: safeMoney(safeVal(() => b.totalOverdue, 0)), customerCount: safeCount(safeVal(() => b.customerCount, 0)),
    percentOfTotal: pctVal(typeof safeVal(() => b.percentOfTotal, 0) === 'string' ? Number(foldDigits(safeVal(() => b.percentOfTotal, '')).trim()) : safeVal(() => b.percentOfTotal, 0)),
  }));
  const padding = { top: 30, right: 30, bottom: 50, left: 60 };

  if (!agingData || safeMoney(safeVal(() => agingData.totalOutstanding, 0)) === 0 || bucketsIn.length === 0) {
    return `<svg class="chart-svg dues-aging-svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Dues Aging Report: Clean Ledger">
      <rect width="100%" height="100%" rx="8" fill="var(--surface, #1e2624)" fill-opacity="0.2"/>
      <g transform="translate(${width / 2}, ${height / 2})">
        <circle r="26" fill="#10b981" fill-opacity="0.15" stroke="#10b981" stroke-width="2"/>
        <path d="M-8 0 L-2 6 L8 -6" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <text y="42" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="14" font-weight="700" fill="var(--text, #f0f4f2)">Clean Ledger — Zero Overdue Receivables</text>
        <text y="60" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="11" fill="var(--muted, #71817c)">All subscriber accounts are fully settled with zero aging debt</text>
      </g>
    </svg>`;
  }

  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const maxOverdue = Math.max(...bucketsIn.map(b => b.totalOverdue), 1);
  const numBuckets = bucketsIn.length;
  const colWidth = plotW / numBuckets;
  const barWidth = Math.min(colWidth * 0.58, 64);

  // Y axis ticks (3 ticks)
  const yTicks = [0, Math.round(maxOverdue * 0.5), maxOverdue];

  let gridMarkup = '';
  yTicks.forEach(tick => {
    const y = padding.top + plotH - (tick / maxOverdue) * plotH;
    gridMarkup += `
      <line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="var(--border, #2a3834)" stroke-width="1" stroke-dasharray="3,3" opacity="0.6"/>
      <text x="${padding.left - 8}" y="${y + 4}" text-anchor="end" font-family="'DM Sans', monospace" font-size="10" fill="var(--muted, #71817c)">${formatPKR(tick).replace('PKR ', '')}</text>
    `;
  });

  let barsMarkup = '';
  bucketsIn.forEach((b, idx) => {
    const cx = padding.left + (idx + 0.5) * colWidth;
    const barX = cx - barWidth / 2;
    const barH = Math.max(4, (b.totalOverdue / maxOverdue) * plotH);
    const barY = padding.top + plotH - barH;

    barsMarkup += `
      <g class="aging-bar-group" data-bucket-key="${escapeXml(b.key)}">
        <!-- Bar shadow / track -->
        <rect x="${barX}" y="${padding.top}" width="${barWidth}" height="${plotH}" rx="4" fill="var(--border, #2a3834)" fill-opacity="0.12"/>
        <!-- Value Bar -->
        <rect class="aging-bar" x="${barX}" y="${barY}" width="${barWidth}" height="${barH}" rx="4" fill="${b.color}">
          <title>${escapeXml(b.label)}: ${formatPKR(b.totalOverdue)} (${b.customerCount} accounts, ${b.percentOfTotal}%)</title>
        </rect>
        <!-- Amount Label above bar -->
        <text x="${cx}" y="${barY - 8}" text-anchor="middle" font-family="'DM Sans', monospace" font-size="11" font-weight="700" fill="var(--text, #f0f4f2)">${formatPKR(b.totalOverdue)}</text>
        <!-- Percent badge -->
        <text x="${cx}" y="${barY - 22}" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="9.5" font-weight="600" fill="${b.color}">${b.percentOfTotal}%</text>
        <!-- X Axis Label -->
        <text x="${cx}" y="${height - padding.bottom + 18}" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="11" font-weight="700" fill="var(--text, #f0f4f2)">${escapeXml(b.label)}</text>
        <!-- Account count label -->
        <text x="${cx}" y="${height - padding.bottom + 32}" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #71817c)">${b.customerCount} accounts</text>
      </g>
    `;
  });

  return `<svg class="chart-svg dues-aging-svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Dues Aging Breakdown Chart: Total Outstanding ${escapeXml(formatPKR(safeMoney(safeVal(() => agingData.totalOutstanding, 0))))} across ${safeCount(safeVal(() => agingData.totalAccounts, 0))} accounts">
    <rect width="100%" height="100%" rx="8" fill="var(--surface, #1e2624)" fill-opacity="0.1"/>
    ${gridMarkup}
    <!-- Base axis line -->
    <line x1="${padding.left}" y1="${padding.top + plotH}" x2="${width - padding.right}" y2="${padding.top + plotH}" stroke="var(--border, #2a3834)" stroke-width="1.5"/>
    ${barsMarkup}
  </svg>`;
}

/**
 * One shared exclusion line for the CSV, the briefing and the modal note, so
 * the three surfaces can never word the same exclusion differently. English
 * only (register note + Sharafat 39's monthlyReportCsvNote precedent); no
 * i18n key. The window is [current−23, current] — a bill exactly 24 months
 * back is outside it, so the line says "outside the 24-month window", never
 * "older than 24 months".
 *
 * @param {object} agingData - Data from calculateDuesAgingBreakdown
 * @returns {string} '' when the retention window dropped nothing
 */
function excludedBillsNote(agingData) {
  if (!agingData) return '';
  const lines = [];
  const count = safeCount(safeVal(() => agingData.excludedBillsCount, 0));
  if (count > 0) lines.push(`Excluded: ${count} bill${count === 1 ? '' : 's'} outside the 24-month window (${formatPKR(safeMoney(safeVal(() => agingData.excludedAmountPkr, 0)))})`);
  const futureCount = safeCount(safeVal(() => agingData.futureBillsCount, 0));
  if (futureCount > 0) lines.push(`Future bills not aged: ${futureCount} bill${futureCount === 1 ? '' : 's'} (${formatPKR(safeMoney(safeVal(() => agingData.futureAmountPkr, 0)))})`);
  const baqayaPkr = safeMoney(safeVal(() => agingData.manualBaqayaPkr, 0));
  if (baqayaPkr > 0) lines.push(`Manual baqaya included in aging total: ${formatPKR(baqayaPkr)}`);
  return lines.join(' · ');
}

/**
 * Generates RFC-4180 compliant CSV export for Dues Aging report.
 * Includes UTF-8 BOM, executive bucket summary, and customer drill-down rows.
 *
 * @param {object} agingData - Data from calculateDuesAgingBreakdown
 * @param {Date} [referenceDate=new Date()]
 * @returns {string} CSV content
 */
export function generateDuesAgingCsv(agingData, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  // Sharafat 43: PKT date (see the breakdown return above) — the header
  // literally says "As of … PKT", so a UTC slice dated it yesterday
  // in 00:00–04:59 PKT.
  const dateStr = formatDateYmd(ref);

  const data = agingData && typeof agingData === 'object' ? agingData : {};
  const bucketsRawCsv = safeVal(() => data.buckets, null);
  const customersRawCsv = safeVal(() => data.customers, null);
  const bucketsCsv = (Array.isArray(bucketsRawCsv) ? bucketsRawCsv : []).filter((b) => b && typeof b === 'object')
    .map((b) => ({ label: safeVal(() => b.label, ''), rangeLabel: safeVal(() => b.rangeLabel, ''), customerCount: safeVal(() => b.customerCount, 0), unpaidBillsCount: safeVal(() => b.unpaidBillsCount, 0), totalOverdue: safeVal(() => b.totalOverdue, 0), percentOfTotal: safeVal(() => b.percentOfTotal, 0) }));
  const customersCsv = (Array.isArray(customersRawCsv) ? customersRawCsv : []).filter((c) => c && typeof c === 'object')
    .map((c) => ({ id: safeVal(() => c.id, ''), customerNumber: safeVal(() => c.customerNumber, ''), name: safeVal(() => c.name, ''), area: safeVal(() => c.area, ''), mohalla: safeVal(() => c.mohalla, ''), phone: safeVal(() => c.phone, ''), package: safeVal(() => c.package, ''), serviceStatus: safeVal(() => c.serviceStatus, ''), b0_30: safeVal(() => c.b0_30, 0), b31_60: safeVal(() => c.b31_60, 0), b61_90: safeVal(() => c.b61_90, 0), b90_plus: safeVal(() => c.b90_plus, 0), totalDue: safeVal(() => c.totalDue, 0), oldestOverdueDays: safeVal(() => c.oldestOverdueDays, 0), oldestDueDate: safeVal(() => c.oldestDueDate, ''), unpaidBills: safeVal(() => c.unpaidBills, null) }));
  function csvEscape(val) {
    if (val === null || val === undefined) return '""';
    let s = typeof val === 'string' ? stripBracket(cleanText(val).trim()) : cleanText(val);
    if (typeof val === 'string' && /^\s*[=+\-@\t\r＝＋－＠]/.test(s)) s = `'${s}`;
    if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return `"${s}"`;
  }

  const rows = [];
  rows.push(['SHAHDARA ISP - DUES AGING & RECEIVABLES REPORT', `As of ${dateStr} PKT`].map(csvEscape).join(','));
  rows.push(['Portfolio Status', textVal(safeVal(() => safeVal(() => data.portfolioRiskStatus, ''), '')), 'Total Accounts', safeCount(safeVal(() => safeVal(() => data.totalAccounts, ''), '')), 'Total Receivables (PKR)', safeMoney(safeVal(() => safeVal(() => data.totalOutstanding, ''), ''))].map(csvEscape).join(','));
  rows.push(['Critical Overdue 61+ Days (PKR)', safeMoney(safeVal(() => safeVal(() => data.criticalOverduePkr, ''), '')), 'Critical Overdue %', `${pctVal(safeVal(() => safeVal(() => data.criticalOverduePercent, ''), ''))}%`, 'Weighted Avg Overdue Days', safeCount(safeVal(() => safeVal(() => data.weightedAverageDays, ''), ''))].map(csvEscape).join(','));
  rows.push('');

  rows.push(['--- AGING BUCKETS EXECUTIVE SUMMARY ---'].map(csvEscape).join(','));
  rows.push(['Aging Bucket', 'Days Window', 'Subscriber Accounts', 'Unpaid Bills Count', 'Overdue Balance (PKR)', 'Portfolio Share (%)'].map(csvEscape).join(','));

  for (const b of bucketsCsv) {
    rows.push([
      textVal(b.label),
      textVal(b.rangeLabel),
      safeCount(b.customerCount),
      safeCount(b.unpaidBillsCount),
      safeMoney(b.totalOverdue),
      `${pctVal(b.percentOfTotal)}%`
    ].map(csvEscape).join(','));
  }

  rows.push([
    'TOTAL OVERDUE',
    'All Aging Periods',
    safeCount(safeVal(() => safeVal(() => data.totalAccounts, ''), '')),
    bucketsCsv.reduce((acc, b) => acc + safeCount(b.unpaidBillsCount), 0),
    safeMoney(safeVal(() => safeVal(() => data.totalOutstanding, ''), '')),
    '100.0%'
  ].map(csvEscape).join(','));
  // Sharafat 42: the retention window's excluded bills, listed right under the
  // totals they were left out of — a single-cell row, like the section
  // headers above. Omitted entirely when nothing was excluded.
  const excludedNote = excludedBillsNote(data);
  if (excludedNote) {
    rows.push([excludedNote].map(csvEscape).join(','));
  }
  rows.push('');

  rows.push(['--- SUBSCRIBER RECEIVABLES DRILL-DOWN LEDGER ---'].map(csvEscape).join(','));
  rows.push([
    'Customer ID',
    'Account Number',
    'Customer Name',
    'Area / Sector',
    'Mohalla',
    'Phone',
    'Package Speed',
    'Service Status',
    '0-30 Days (PKR)',
    '31-60 Days (PKR)',
    '61-90 Days (PKR)',
    '90+ Days (PKR)',
    'Total Outstanding (PKR)',
    'Max Overdue Days',
    'Oldest Due Date',
    'Unpaid Bills Count'
  ].map(csvEscape).join(','));

  for (const c of customersCsv) {
    rows.push([
      textVal(c.id),
      textVal(c.customerNumber),
      textVal(c.name),
      textVal(c.area),
      textVal(c.mohalla),
      textVal(c.phone),
      textVal(c.package),
      textVal(c.serviceStatus),
      safeMoney(c.b0_30),
      safeMoney(c.b31_60),
      safeMoney(c.b61_90),
      safeMoney(c.b90_plus),
      safeMoney(c.totalDue),
      safeCount(c.oldestOverdueDays),
      textVal(c.oldestDueDate),
      Array.isArray(c.unpaidBills) ? c.unpaidBills.length : 0
    ].map(csvEscape).join(','));
  }

  return '\uFEFF' + rows.join('\r\n');
}

/**
 * Formats a clean briefing text summary for clipboard copying or WhatsApp dispatch.
 *
 * @param {object} agingData
 * @param {Date} [referenceDate=new Date()]
 * @returns {string} Formatted plain text briefing
 */
export function generateDuesAgingBriefing(agingData, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  // Sharafat 43: PKT date (see the breakdown return above) — the line
  // literally says "As of: … PKT".
  const dateStr = formatDateYmd(ref);
  // Sharafat 42: the exclusion line sits after the overview block, before the
  // buckets — the same count + PKR the CSV and the modal note carry.
  const data = agingData && typeof agingData === 'object' ? agingData : {};
  const bucketsRawB = safeVal(() => data.buckets, null);
  const customersRawB = safeVal(() => data.customers, null);
  const areasRawB = safeVal(() => data.areas, null);
  const bucketsB = (Array.isArray(bucketsRawB) ? bucketsRawB : []).filter((b) => b && typeof b === 'object')
    .map((b) => ({ label: safeVal(() => b.label, ''), rangeLabel: safeVal(() => b.rangeLabel, ''), customerCount: safeVal(() => b.customerCount, 0), totalOverdue: safeVal(() => b.totalOverdue, 0), percentOfTotal: safeVal(() => b.percentOfTotal, 0) }));
  const customersB = (Array.isArray(customersRawB) ? customersRawB : []).filter((c) => c && typeof c === 'object')
    .map((c) => ({ name: safeVal(() => c.name, ''), area: safeVal(() => c.area, ''), totalDue: safeVal(() => c.totalDue, 0), oldestOverdueDays: safeVal(() => c.oldestOverdueDays, 0), phone: safeVal(() => c.phone, '') }));
  const areasB = (Array.isArray(areasRawB) ? areasRawB : []).filter((a) => a && typeof a === 'object')
    .map((a) => ({ areaName: safeVal(() => a.areaName, ''), totalDue: safeVal(() => a.totalDue, 0), customerCount: safeVal(() => a.customerCount, 0) }));
  const excludedNote = excludedBillsNote(data);

  const lines = [
    `📊 SHAHDARA ISP - DUES AGING & RECEIVABLES BRIEFING`,
    `As of: ${dateStr} PKT`,
    `--------------------------------------------------`,
    `[ RECEIVABLES OVERVIEW ]`,
    `  Portfolio Risk Status: ${oneLine(safeVal(() => safeVal(() => data.portfolioRiskStatus, ''), ''))}`,
    `  Total Overdue Receivables: ${formatPKR(safeMoney(safeVal(() => safeVal(() => data.totalOutstanding, ''), '')))}`,
    `  Delinquent Accounts: ${safeCount(safeVal(() => safeVal(() => data.totalAccounts, ''), ''))}`,
    `  Critical Dues (61+ Days): ${formatPKR(safeMoney(safeVal(() => safeVal(() => data.criticalOverduePkr, ''), '')))} (${pctVal(safeVal(() => safeVal(() => data.criticalOverduePercent, ''), ''))}%)`,
    `  Weighted Average Aging: ${safeCount(safeVal(() => safeVal(() => data.weightedAverageDays, ''), ''))} days overdue`,
    ``,
    ...(excludedNote ? [excludedNote, ``] : []),
    `[ AGING BUCKETS BREAKDOWN ]`
  ];

  for (const b of bucketsB) {
    lines.push(`  • ${oneLine(b.label)} (${oneLine(b.rangeLabel)}):`);
    lines.push(`    Accounts: ${safeCount(b.customerCount)} | Total: ${formatPKR(safeMoney(b.totalOverdue))} (${pctVal(b.percentOfTotal)}%)`);
  }

  lines.push(``);
  lines.push(`[ TOP PRIORITY DELINQUENT SUBSCRIBERS ]`);
  if (customersB.length === 0) {
    lines.push(`  No delinquent accounts recorded`);
  } else {
    customersB.slice(0, 10).forEach((c, idx) => {
      lines.push(`  ${idx + 1}. ${oneLine(displayText(c.name))} (${oneLine(displayText(c.area))}) - ${formatPKR(safeMoney(c.totalDue))} [${safeCount(c.oldestOverdueDays)}d overdue, ${oneLine(displayText(c.phone)) || 'No phone'}]`);
    });
  }

  lines.push(``);
  lines.push(`[ AREA AGING CONCENTRATION ]`);
  if (areasB.length === 0) {
    lines.push(`  No area data`);
  } else {
    areasB.slice(0, 5).forEach((a, idx) => {
      lines.push(`  ${idx + 1}. ${oneLine(displayText(a.areaName))}: ${formatPKR(safeMoney(a.totalDue))} across ${safeCount(a.customerCount)} accounts`);
    });
  }

  lines.push(`--------------------------------------------------`);
  lines.push(`Shahdara ISP Business Accounting & Cashflow Protection`);
  return lines.join('\n');
}

/**
 * Controller for Dues Aging Dialog Modal.
 * Wires events, live filtering, SVG chart rendering, CSV export, and customer navigation.
 *
 * @param {object} state - App state
 * @param {object} [options={}]
 * @returns {object} Controller interface
 */
export function setupDuesAgingModal(state, options = {}) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') {
    return {
      open: () => {},
      close: () => {},
      refresh: () => {}
    };
  }

  const modal = document.getElementById('duesAgingModal');
  if (!modal) return { open: () => {}, close: () => {}, refresh: () => {} };

  const openBtns = typeof document.querySelectorAll === 'function'
    ? Array.from(document.querySelectorAll('#dashboardOpenDuesAgingBtn, #openDuesAgingBtn, #delinquencyOpenAgingModalBtn'))
    : [document.getElementById('dashboardOpenDuesAgingBtn'), document.getElementById('openDuesAgingBtn'), document.getElementById('delinquencyOpenAgingModalBtn')].filter(Boolean);
  const closeBtn = document.getElementById('closeDuesAgingModalBtn');
  const secondaryCloseBtn = document.getElementById('closeDuesAgingSecondaryBtn');

  const chartEl = document.getElementById('duesAgingSvgChart');
  const tableBody = document.getElementById('duesAgingTableBody');
  const searchInput = document.getElementById('duesAgingSearchInput');
  const areaSelect = document.getElementById('duesAgingAreaSelect');
  const bucketFilterContainer = document.getElementById('duesAgingBucketFilters');
  const exportCsvBtn = document.getElementById('duesAgingExportCsvBtn');
  const copyBriefingBtn = document.getElementById('duesAgingCopyBriefingBtn');
  const printBtn = document.getElementById('duesAgingPrintBtn');

  // KPI elements
  const totalOutstandingEl = document.getElementById('duesAgingTotalOutstandingVal');
  const totalAccountsEl = document.getElementById('duesAgingTotalAccountsVal');
  const criticalDuesEl = document.getElementById('duesAgingCriticalDuesVal');
  const weightedDaysEl = document.getElementById('duesAgingWeightedDaysVal');
  const riskStatusBadge = document.getElementById('duesAgingRiskStatusBadge');

  let activeBucketFilter = 'all';
  let activeSearchQuery = '';
  let activeAreaFilter = 'all';
  let activeSortField = 'totalDue';
  let activeSortDirection = 'desc';

  function getLatestData() {
    return calculateDuesAgingBreakdown(state, options.referenceDate || new Date());
  }

  function renderTable(agingData) {
    if (!tableBody) return;

    let filtered = [...agingData.customers];

    // Filter by bucket
    if (activeBucketFilter !== 'all') {
      filtered = filtered.filter(c => {
        if (activeBucketFilter === 'b0_30') return c.b0_30 > 0;
        if (activeBucketFilter === 'b31_60') return c.b31_60 > 0;
        if (activeBucketFilter === 'b61_90') return c.b61_90 > 0;
        if (activeBucketFilter === 'b90_plus') return c.b90_plus > 0;
        return true;
      });
    }

    // Filter by area
    if (activeAreaFilter !== 'all') {
      filtered = filtered.filter(c => c.area === activeAreaFilter);
    }

    // Filter by search query
    if (activeSearchQuery.trim()) {
      const tokens = foldDigits(activeSearchQuery).trim().toLowerCase().split(/\s+/).filter(Boolean);
      filtered = filtered.filter(c => {
        const hay = foldDigits([c.name, c.customerNumber, c.phone, c.area].map(textVal).join(' ')).toLowerCase();
        return tokens.every((token) => hay.includes(token));
      });
    }

    // Sort
    filtered.sort((a, b) => {
      let valA = a[activeSortField];
      let valB = b[activeSortField];
      if (typeof valA === 'string' || typeof valB === 'string') {
        const cmp = textVal(valA).localeCompare(textVal(valB));
        return activeSortDirection === 'asc' ? cmp : -cmp;
      }
      valA = Number(valA || 0);
      valB = Number(valB || 0);
      return activeSortDirection === 'asc' ? valA - valB : valB - valA;
    });

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="10" class="empty-cell dash-empty-cell dash-empty-cell-pad-lg">
        No subscriber accounts match the selected aging filter.
      </td></tr>`;
      return;
    }

    tableBody.innerHTML = filtered.map(c => {
      const statusPillClass = c.oldestOverdueDays >= 90
        ? 'aging-pill-critical'
        : (c.oldestOverdueDays >= 60
          ? 'aging-pill-severe'
          : (c.oldestOverdueDays >= 30 ? 'aging-pill-moderate' : 'aging-pill-mild'));

      return `
        <tr data-customer-row-id="${escapeHtml(c.id)}">
          <td>
            <strong>${escapeHtml(c.name)}</strong>
            ${c.customerNumber ? `<span class="text-muted dash-meta dash-meta-block">#${escapeHtml(c.customerNumber)}</span>` : ''}
          </td>
          <td>${escapeHtml(c.area)}</td>
          <td>
            ${c.phone ? `<a href="tel:${escapeHtml(textVal(c.phone).replace(/[^+\d]/g, ''))}" class="table-link">${escapeHtml(c.phone)}</a>` : '<span class="text-muted">—</span>'}
          </td>
          <td class="num-cell ${c.b0_30 > 0 ? 'dash-cell-good dash-semibold' : 'dash-cell-muted'}">
            ${c.b0_30 > 0 ? formatPKR(c.b0_30) : '—'}
          </td>
          <td class="num-cell ${c.b31_60 > 0 ? 'dash-cell-warn dash-semibold' : 'dash-cell-muted'}">
            ${c.b31_60 > 0 ? formatPKR(c.b31_60) : '—'}
          </td>
          <td class="num-cell ${c.b61_90 > 0 ? 'dash-cell-pending dash-semibold' : 'dash-cell-muted'}">
            ${c.b61_90 > 0 ? formatPKR(c.b61_90) : '—'}
          </td>
          <td class="num-cell ${c.b90_plus > 0 ? 'dash-cell-alert dash-strong' : 'dash-cell-muted'}">
            ${c.b90_plus > 0 ? formatPKR(c.b90_plus) : '—'}
          </td>
          <td class="num-cell dash-cell-danger dash-strong">
            ${formatPKR(c.totalDue)}
          </td>
          <td>
            <span class="status-pill ${statusPillClass}">${c.oldestOverdueDays}d overdue</span>
          </td>
          <td class="text-right">
            <button class="small-action-btn dues-view-profile-btn" type="button" data-dues-customer-id="${escapeHtml(c.id)}">
              View Profile
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Wire drill-down profile buttons
    const profileBtns = tableBody.querySelectorAll('[data-dues-customer-id]');
    profileBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const customerId = btn.getAttribute('data-dues-customer-id');
        if (typeof options.onFilterCustomer === 'function' && customerId) {
          options.onFilterCustomer(customerId);
          closeModal();
        }
      });
    });
  }

  function populateModal() {
    const data = getLatestData();

    if (totalOutstandingEl) totalOutstandingEl.textContent = formatPKR(safeVal(() => safeVal(() => data.totalOutstanding, ''), ''));
    if (totalAccountsEl) totalAccountsEl.textContent = String(safeVal(() => safeVal(() => data.totalAccounts, ''), ''));
    if (criticalDuesEl) {
      criticalDuesEl.textContent = formatPKR(safeVal(() => safeVal(() => data.criticalOverduePkr, ''), ''));
      const sub = document.getElementById('duesAgingCriticalSub');
      if (sub) sub.textContent = `${safeVal(() => safeVal(() => data.criticalOverduePercent, ''), '')}% of total receivables`;
    }
    if (weightedDaysEl) weightedDaysEl.textContent = `${safeVal(() => safeVal(() => data.weightedAverageDays, ''), '')} days`;

    if (riskStatusBadge) {
      riskStatusBadge.textContent = safeVal(() => safeVal(() => data.portfolioRiskStatus, ''), '');
      riskStatusBadge.className = `sim-delta-badge ${data.portfolioRiskBadgeClass}`;
    }

    // Sharafat 42: the exclusion note — hidden when the retention window
    // dropped nothing, shown with count + PKR otherwise.
    const excludedNoteEl = document.getElementById('duesAgingExcludedNote');
    if (excludedNoteEl) {
      const excludedNote = excludedBillsNote(data);
      excludedNoteEl.textContent = excludedNote;
      excludedNoteEl.hidden = !excludedNote;
    }

    // Populate SVG chart
    if (chartEl) {
      chartEl.innerHTML = renderDuesAgingSvg(data);
    }

    // Rebuild the Area dropdown on every refresh so areas that no
    // longer have dues never linger as stale filter options, while
    // a still-valid selection is preserved.
    if (areaSelect && areaSelect.options && typeof document.createElement === 'function') {
      const existingAreas = data.areas.map(a => a.areaName);
      const previous = safeVal(() => areaSelect.value, 'all');
      if (typeof areaSelect.remove === 'function') {
        while (areaSelect.options.length > 1) areaSelect.remove(1);
      } else if (typeof areaSelect.replaceChildren === 'function' && areaSelect.options[0]) {
        areaSelect.replaceChildren(areaSelect.options[0]);
      }
      existingAreas.forEach(aName => {
        const opt = document.createElement('option');
        opt.value = aName;
        opt.textContent = aName;
        areaSelect.appendChild(opt);
      });
      activeAreaFilter = existingAreas.includes(previous) ? previous : 'all';
      safeVal(() => { areaSelect.value = activeAreaFilter; }, null);
    }

    // Update bucket tabs count badges
    if (bucketFilterContainer) {
      const tabAllBadge = bucketFilterContainer.querySelector('[data-bucket-filter="all"] .bucket-count-badge');
      if (tabAllBadge) tabAllBadge.textContent = String(safeVal(() => safeVal(() => data.totalAccounts, ''), ''));

      data.buckets.forEach(b => {
        const badge = bucketFilterContainer.querySelector(`[data-bucket-filter="${b.key}"] .bucket-count-badge`);
        if (badge) badge.textContent = String(b.customerCount);
      });
    }

    renderTable(data);
  }

  function openModal() {
    populateModal();
    try {
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.setAttribute('open', '');
    } catch { safeVal(() => modal.setAttribute('open', ''), null); }
  }

  function closeModal() {
    try {
      if (typeof modal.close === 'function') modal.close();
      else modal.removeAttribute('open');
    } catch { safeVal(() => modal.removeAttribute('open'), null); }
  }

  // Event wiring for open buttons
  openBtns.forEach(btn => {
    if (!btn.dataset?.wired) {
      if (btn.dataset) btn.dataset.wired = 'true';
      btn.addEventListener('click', openModal);
    }
  });

  // Event wiring for close buttons
  if (closeBtn && !closeBtn.dataset?.wired) {
    if (closeBtn.dataset) closeBtn.dataset.wired = 'true';
    closeBtn.addEventListener('click', closeModal);
  }
  if (secondaryCloseBtn && !secondaryCloseBtn.dataset?.wired) {
    if (secondaryCloseBtn.dataset) secondaryCloseBtn.dataset.wired = 'true';
    secondaryCloseBtn.addEventListener('click', closeModal);
  }

  // Close on backdrop click
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  // Bucket filter tabs
  if (bucketFilterContainer && !bucketFilterContainer.dataset?.wired) {
    if (bucketFilterContainer.dataset) bucketFilterContainer.dataset.wired = 'true';
    bucketFilterContainer.addEventListener('click', (e) => {
      const tab = safeVal(() => e.target.closest?.('[data-bucket-filter]'), null);
      if (!tab) return;
      bucketFilterContainer.querySelectorAll('[data-bucket-filter]').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      activeBucketFilter = tab.getAttribute('data-bucket-filter') || 'all';
      renderTable(getLatestData());
    });
  }

  // Search input
  if (searchInput && !searchInput.dataset?.wired) {
    if (searchInput.dataset) searchInput.dataset.wired = 'true';
    searchInput.addEventListener('input', (e) => {
      activeSearchQuery = e.target.value || '';
      renderTable(getLatestData());
    });
  }

  // Area select
  if (areaSelect && !areaSelect.dataset?.wired) {
    if (areaSelect.dataset) areaSelect.dataset.wired = 'true';
    areaSelect.addEventListener('change', (e) => {
      activeAreaFilter = e.target.value || 'all';
      renderTable(getLatestData());
    });
  }

  // Export CSV
  if (exportCsvBtn && !exportCsvBtn.dataset?.wired) {
    if (exportCsvBtn.dataset) exportCsvBtn.dataset.wired = 'true';
    exportCsvBtn.addEventListener('click', () => {
      const data = getLatestData();
      const csv = generateDuesAgingCsv(data, options.referenceDate || new Date());
      // Sharafat 43: PKT date (see the breakdown return above) — the
      // filename must name the same day its CSV header prints.
      const dateStr = formatDateYmd(options.referenceDate || new Date());
      const filename = `shahdara-dues-aging-${dateStr}.csv`;

      if (typeof window !== 'undefined' && typeof document.createElement === 'function') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      if (typeof options.onToast === 'function') {
        options.onToast(`Exported ${filename}`);
      }
    });
  }

  // Copy Briefing
  if (copyBriefingBtn && !copyBriefingBtn.dataset?.wired) {
    if (copyBriefingBtn.dataset) copyBriefingBtn.dataset.wired = 'true';
    copyBriefingBtn.addEventListener('click', async () => {
      const data = getLatestData();
      const briefing = generateDuesAgingBriefing(data, options.referenceDate || new Date());
      const clip = options.clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(briefing);
          if (typeof options.onToast === 'function') {
            options.onToast('Dues Aging summary copied to clipboard');
          }
        } catch {
          // Fallback
        }
      }
    });
  }

  // Print
  if (printBtn && !printBtn.dataset?.wired) {
    if (printBtn.dataset) printBtn.dataset.wired = 'true';
    printBtn.addEventListener('click', () => {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    });
  }

  return {
    open: openModal,
    close: closeModal,
    refresh: populateModal
  };
}
