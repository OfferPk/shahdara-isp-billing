/**
 * dashboard-area-collections.js
 * Area-Wise Collections, Mohalla Billing & Recovery Performance Suite.
 *
 * Implements:
 * - Granular area & mohalla financial tracking for any selected calendar month.
 * - Per area/mohalla/zone metrics: Billed PKR, Cash Collected PKR, Outstanding PKR, Collection Rate %, Collection Gap PKR.
 * - Customer demographics per area: total profiles, active subscriptions, offline count.
 * - Recovery Performance Tiers: Optimal (85%+), Moderate (60-84%), Lagging (<60%), No Activity.
 * - Pure-vector SVG grouped bar chart (renderAreaCollectionsSvg) comparing Billed vs Collected vs Outstanding.
 * - RFC-4180 CSV export with UTF-8 BOM.
 * - Dual printable formats: A4 Executive Area Manifest and 80mm POS field collector slip.
 * - Bilingual Urdu & English executive briefing generator with one-tap clipboard copy.
 * - Accessible modal dialog controller (setupAreaCollectionsModal) with month selector, search, sortable table, and direct customer roster filtering.
 */

import {
  monthsForHistory,
  formatPKR,
  derivedBillStatus,
  calculatePaymentAllocations
} from './core.js';
import {
  canonicalLocation,
  canonicalMohalla,
  pktDate,
  pktMonth,
  monthEnd,
  outstandingAtMonthEnd
} from './phase3.js';

// QC velocity batch: plain-decimal figures only. Urdu/fullwidth digits
// and thousands separators fold in; booleans, arrays, hex/exponent
// spellings and other Number() coercions are refused, never guessed.
function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}
function parsePlainAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(foldFullwidthAscii(value.trim())).replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '').replace(/\u066b/g, '.').replace(/[,\u066c\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? n : null;
}
function csvFormulaSafe(s) {
  return /^[=+@]/.test(s) || /^-[^\d]/.test(s) ? `'${s}` : s;
}

const VALID_MONTH_RE = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/;
function validCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function safeRowAmount(value) {
  const n = parsePlainAmount(value);
  return n === null ? 0 : n;
}
// Dues collection batch: identity/flag/row guards. Urdu/fullwidth
// digits and padding fold before dedupe, placeholder spellings never
// collapse distinct rows into one, and string flags from imports
// ('true'/'false') read as the flag they name.
const PLACEHOLDER_IDS = new Set(['null', 'undefined', 'nan', 'none', '-', '__proto__', 'constructor']);
function normalizedId(value) {
  // Re-audit 2 canonical id: tatweel/bracket/fullwidth fold, compound
  // placeholder refuses so distinct rows never collapse into one.
  return canonicalId(value);
}
function flagOn(value) {
  // Re-audit 2: 'yes.' / fullwidth / Urdu spellings read as the flag.
  return flagOn2(value);
}
function safeCount(value) {
  const n = parsePlainAmount(value);
  return n === null || n <= 0 ? 0 : Math.floor(n);
}
function safeRate(value) {
  return parsePlainAmount(value);
}
function objectRows(value) {
  return (Array.isArray(value) ? value : []).filter(r => r && typeof r === 'object');
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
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
 * Formats a Date object as YYYY-MM-DD using Pakistan Standard Time (Asia/Karachi).
 * @param {Date} date
 * @returns {string}
 */
export function formatDateYmd(date = new Date()) {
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
  return `${String(parts.year).padStart(4, '0')}-${parts.month}-${parts.day}`;
}

/**
 * Normalizes customer location into structured hierarchy.
 * @param {Object} customer
 * @returns {Object} { area, separateMohalla, zone }
 */
export function resolveCustomerLocation(customer) {
  try {
    const row = customer && typeof customer === 'object' ? customer : {};
    const explicitArea = canonicalMohalla(safeLabel(row.area, '') || safeLabel(row.areaName, '') || safeLabel(row.area_name, ''));
    const mohalla = canonicalMohalla(safeLabel(row.mohalla, '') || safeLabel(row.mohallaName, '') || safeLabel(row.mohalla_name, ''));
    const area = explicitArea ?? mohalla;
    const separateMohalla = explicitArea && mohalla && explicitArea.key !== mohalla.key ? mohalla : null;
    const zone = canonicalLocation(safeLabel(row.zone, '') || safeLabel(row.zoneName, ''));
    return { area, separateMohalla, zone };
  } catch {
    return { area: null, separateMohalla: null, zone: null };
  }
}

/**
 * Builds area descriptors for hierarchical or flat rollup.
 * @param {Object} path - output of resolveCustomerLocation
 * @returns {Array<Object>}
 */
export function getAreaDescriptors(path) {
  if (!path || typeof path !== 'object' || !path.area || typeof path.area !== 'object'
      || typeof path.area.key !== 'string' || path.area.key === ''
      || typeof path.area.label !== 'string' || path.area.label === '') {
    return [{
      id: 'unassigned',
      areaName: 'Unassigned',
      key: '__unassigned__',
      rootArea: 'Unassigned',
      level: 'unassigned',
      parentArea: '',
      depth: 0
    }];
  }

  const output = [];
  const areaId = `area:${path.area.key}`;
  const areaLabel = path.area.label;
  output.push({
    id: areaId,
    areaName: areaLabel,
    key: path.area.key,
    rootArea: areaLabel,
    level: 'area',
    parentArea: '',
    depth: 0
  });

  let parentId = areaId;
  let parentLabel = areaLabel;

  if (path.separateMohalla) {
    parentId = `mohalla:${path.area.key}:${path.separateMohalla.key}`;
    parentLabel = path.separateMohalla.label;
    output.push({
      id: parentId,
      areaName: parentLabel,
      key: path.separateMohalla.key,
      rootArea: areaLabel,
      level: 'mohalla',
      parentArea: areaLabel,
      depth: 1
    });
  }

  if (path.zone) {
    const zoneKey = path.zone.key;
    const zoneLabel = path.zone.label;
    output.push({
      id: `zone:${parentId}:${zoneKey}`,
      areaName: zoneLabel,
      key: zoneKey,
      rootArea: areaLabel,
      level: 'zone',
      parentArea: parentLabel,
      depth: path.separateMohalla ? 2 : 1
    });
  }

  return output;
}

/**
 * Evaluates area-wise collections, billings, and outstanding dues for a selected month.
 *
 * @param {Object} state - Full application state
 * @param {Object} [options]
 * @param {string} [options.month] - Calendar month (YYYY-MM). Defaults to current PKT month.
 * @param {string} [options.level='all'] - 'all', 'area', 'mohalla'
 * @param {string} [options.search=''] - Search term for area name
 * @param {Date} [options.referenceDate=new Date()]
 * @returns {Object} Area collections data and summary metrics
 */
export function calculateAreaWiseCollections(state, options = {}) {
  const {
    month = null,
    level: rawLevel = 'all',
    search = '',
    referenceDate = new Date()
  } = options && typeof options === 'object' ? options : {};
  const level = typeof rawLevel === 'string' ? stripMarks(foldFullwidthAscii(rawLevel)).trim().toLowerCase() : 'all';
  const refDate = coerceAreaReferenceDate(referenceDate); const currentPktMonth = pktMonth(refDate);
  const foldedMonth = firstCanonicalMonth(month, options && typeof options === 'object' ? options.selectedMonth : '');
  const selectedMonth = foldedMonth !== '' ? foldedMonth : currentPktMonth;
  const rawCustomers = Array.isArray(state?.customers) ? state.customers : [];
  const seenCustomerKeys = new Set(); const areaKeyByCustomer = new WeakMap();
  const customers = rawCustomers.filter((c, index) => {
    if (!c || typeof c !== 'object') return false;
    let key;
    try {
      const idKey = firstCanonicalId(c.id, c.customer_id, c.customerId);
      const numberKey = firstCanonicalId(c.customerNumber, c.customer_number);
      key = idKey !== '' ? `id:${idKey}` : numberKey !== '' ? `number:${numberKey}` : `row:${index}`;
      areaKeyByCustomer.set(c, key);
    } catch {
      return false;
    }
    if (seenCustomerKeys.has(key)) return false;
    seenCustomerKeys.add(key);
    return true;
  }).map((c) => ({
    ...c, __areaKey: areaKeyByCustomer.get(c) || '',
    bills: (Array.isArray(c.bills) ? c.bills : [])
      .filter((b) => b && typeof b === 'object')
      .map((b) => ({ ...b, payments: (Array.isArray(b.payments) ? b.payments : []).filter((pay) => pay && typeof pay === 'object') }))
  }));
  const todayYmd = pktDate(refDate);

  // Month date range
  const monthStart = `${selectedMonth}-01`;
  const calculatedMonthEnd = monthEnd(selectedMonth);
  const cutoffDate = selectedMonth === currentPktMonth && todayYmd < calculatedMonthEnd
    ? todayYmd
    : calculatedMonthEnd;

  // Outstanding balances through this month end
  const cutoffDateTime = new Date(`${cutoffDate}T23:59:59+05:00`);
  const outstandingResult = outstandingAtMonthEnd({ customers }, selectedMonth, cutoffDateTime);
  const allocations = calculatePaymentAllocations({ ...(state || {}), customers });

  const groupsMap = new Map();

  const ensureGroup = (descriptor) => {
    if (!groupsMap.has(descriptor.id)) {
      groupsMap.set(descriptor.id, {
        ...descriptor,
        customerIds: new Set(),
        activeCustomers: 0,
        offlineCustomers: 0,
        unsetCustomers: 0,
        billedCents: 0,
        billCount: 0,
        collectedCents: 0,
        receiptCount: 0,
        outstandingCents: 0,
        paidBillsCount: 0,
        partialBillsCount: 0,
        unpaidBillsCount: 0
      });
    }
    return groupsMap.get(descriptor.id);
  };

  // Map customers into location groups
  const customerDescriptorsMap = new Map();
  for (const c of customers) {
    if (firstFlag(c.archived, c.isArchived)) continue;
    const path = resolveCustomerLocation(c);
    const descriptors = getAreaDescriptors(path);
    const ids = [];
    for (const d of descriptors) {
      const g = ensureGroup(d);
      g.customerIds.add(c.__areaKey || normalizedId(c.id));
      const status = canonicalStatus(c.serviceStatus ?? c.status);
      if (status === 'active') g.activeCustomers++;
      else if (status === 'offline') g.offlineCustomers++;
      else g.unsetCustomers++;
      ids.push(g.id);
    }
    customerDescriptorsMap.set(c.__areaKey || normalizedId(c.id), ids);
  }

  // Accumulate billed revenue for selected month
  const seenPaymentKeys = new Set();
  for (const c of customers) {
    if (firstFlag(c.archived, c.isArchived)) continue;
    const groupIds = customerDescriptorsMap.get(c.__areaKey || normalizedId(c.id)) || [];
    const bills = Array.isArray(c.bills) ? c.bills : [];

    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      if (firstCanonicalMonth(bill.month, bill.billingMonth, bill.billMonth) === selectedMonth) {
        const amt = firstAmount(bill.dueAmount, bill.amount, bill.totalAmount, bill.billAmount);
        const hasPrice = amt !== null && amt > 0;
        if (hasPrice) {
          const centsVal = Math.round(amt * 100);
          const status = derivedBillStatus(c, bill, allocations);
          for (const gid of groupIds) {
            const g = groupsMap.get(gid);
            if (g) {
              g.billedCents += centsVal;
              g.billCount++;
              if (status === 'PAID' || status === 'paid') g.paidBillsCount++;
              else if (status === 'PARTIAL' || status === 'partial') g.partialBillsCount++;
              else g.unpaidBillsCount++;
            }
          }
        }
      }

      // Cash receipts dated within selected month
      const payments = Array.isArray(bill.payments) ? bill.payments : [];
      for (const p of payments) {
        if (!p || typeof p !== 'object') continue;
        if (firstFlag(p.voided, p.isVoided)) continue; // FU4: SISP-34 voided receipts are not collected cash.
        const payDate = firstCanonicalDate(p.date, p.paidDate, p.paymentDate);
        if (validCalendarDate(payDate) && payDate.startsWith(selectedMonth) && payDate <= cutoffDate) {
          const payIdKey = firstCanonicalId(p.id, p.paymentId, p.receiptId);
          if (payIdKey !== '') {
            const payKey = `${c.__areaKey || normalizedId(c.id)}|${payIdKey}`;
            if (seenPaymentKeys.has(payKey)) continue;
            seenPaymentKeys.add(payKey);
          }
          const pAmt = firstAmount(p.amount, p.paidAmount, p.paymentAmount) || 0;
          if (pAmt > 0) {
            const pCents = Math.round(pAmt * 100);
            for (const gid of groupIds) {
              const g = groupsMap.get(gid);
              if (g) {
                g.collectedCents += pCents;
                g.receiptCount++;
              }
            }
          }
        }
      }
    }

    // Cumulative outstanding through selected month
    const customerOutstanding = outstandingResult.byCustomer?.get(c.id) ?? outstandingResult.byCustomer?.get(c.customer_id) ?? outstandingResult.byCustomer?.get(c.customerId) ?? 0;
    if (customerOutstanding > 0) {
      const outCents = Math.round(customerOutstanding * 100);
      for (const gid of groupIds) {
        const g = groupsMap.get(gid);
        if (g) {
          g.outstandingCents += outCents;
        }
      }
    }
  }

  // Finalize rows and calculate rates
  let rawRows = [...groupsMap.values()].map(g => {
    const totalCustomers = g.customerIds.size;
    const billedAmount = Math.round(g.billedCents / 100);
    const collectedAmount = Math.round(g.collectedCents / 100);
    const outstanding = Math.round(g.outstandingCents / 100);
    const collectionGap = Math.max(0, billedAmount - collectedAmount);

    let collectionRate = null;
    if (billedAmount > 0) {
      collectionRate = Math.round((collectedAmount / billedAmount) * 100);
    } else if (collectedAmount > 0) {
      collectionRate = 100;
    }

    let tier = 'no-billing';
    let tierLabel = 'No Activity';
    let tierColor = '#64748b';

    if (billedAmount > 0 || collectedAmount > 0) {
      if (collectionRate !== null && collectionRate >= 85) {
        tier = 'optimal';
        tierLabel = 'Optimal (85%+)';
        tierColor = '#10b981';
      } else if (collectionRate !== null && collectionRate >= 60) {
        tier = 'moderate';
        tierLabel = 'Moderate (60-84%)';
        tierColor = '#f59e0b';
      } else {
        tier = 'lagging';
        tierLabel = 'Lagging (<60%)';
        tierColor = '#ef4444';
      }
    }

    const arpu = g.activeCustomers > 0 && billedAmount > 0
      ? Math.round(billedAmount / g.activeCustomers)
      : 0;

    return {
      id: g.id,
      areaName: g.areaName,
      key: g.key,
      rootArea: g.rootArea,
      level: g.level,
      parentArea: g.parentArea,
      depth: g.depth,
      totalCustomers,
      activeCustomers: g.activeCustomers,
      offlineCustomers: g.offlineCustomers,
      unsetCustomers: g.unsetCustomers,
      billedAmount,
      billCount: g.billCount,
      collectedAmount,
      receiptCount: g.receiptCount,
      outstanding,
      collectionRate,
      collectionGap,
      tier,
      tierLabel,
      tierColor,
      arpu,
      paidBillsCount: g.paidBillsCount,
      partialBillsCount: g.partialBillsCount,
      unpaidBillsCount: g.unpaidBillsCount
    };
  });

  // Calculate summary statistics across primary areas (level === 'area' or 'unassigned')
  const primaryAreaRows = rawRows.filter(r => r.level === 'area' || r.level === 'unassigned');
  let sumBilled = 0;
  let sumCollected = 0;
  let sumOutstanding = 0;
  let optimalCount = 0;
  let moderateCount = 0;
  let laggingCount = 0;

  for (const r of primaryAreaRows) {
    sumBilled += r.billedAmount;
    sumCollected += r.collectedAmount;
    sumOutstanding += r.outstanding;
    if (r.tier === 'optimal') optimalCount++;
    else if (r.tier === 'moderate') moderateCount++;
    else if (r.tier === 'lagging') laggingCount++;
  }

  const overallCollectionRate = sumBilled > 0
    ? Math.round((sumCollected / sumBilled) * 100)
    : (sumCollected > 0 ? 100 : 0);

  const topPerforming = [...primaryAreaRows]
    .filter(r => r.billedAmount > 0 && r.collectionRate !== null)
    .sort((a, b) => b.collectionRate - a.collectionRate || b.collectedAmount - a.collectedAmount)[0] || null;

  const highestOutstanding = [...primaryAreaRows]
    .sort((a, b) => b.outstanding - a.outstanding)[0] || null;

  const highestBilled = [...primaryAreaRows]
    .sort((a, b) => b.billedAmount - a.billedAmount)[0] || null;

  // Filter rows by level if specified
  let filteredRows = rawRows;
  if (level === 'area') {
    filteredRows = rawRows.filter(r => r.level === 'area' || r.level === 'unassigned');
  } else if (level === 'mohalla') {
    filteredRows = rawRows.filter(r => r.level === 'mohalla' || (r.level === 'area' && !rawRows.some(sub => sub.parentArea === r.areaName)));
  }

  // Filter rows by search term
  const searchText = typeof search === 'string' ? search : (options && typeof options.query === 'string' ? options.query : '');
  if (searchText.trim()) {
    const q = searchFold(searchText); // fullwidth/tatweel search folds in
    filteredRows = filteredRows.filter(r =>
      searchFold(r.areaName).includes(q) ||
      searchFold(r.parentArea).includes(q) ||
      searchFold(r.rootArea).includes(q)
    );
  }

  // Default sorting: primary area alphabetical, depth, then billed volume
  filteredRows.sort((a, b) =>
    (a.rootArea || '').localeCompare(b.rootArea || '') ||
    a.depth - b.depth ||
    b.billedAmount - a.billedAmount
  );

  return {
    selectedMonth,
    cutoffDate,
    rows: filteredRows,
    allRows: rawRows,
    summary: {
      totalAreas: primaryAreaRows.length,
      totalBilled: sumBilled,
      totalCollected: sumCollected,
      totalOutstanding: sumOutstanding,
      overallCollectionRate,
      totalCollectionGap: Math.max(0, sumBilled - sumCollected),
      optimalCount,
      moderateCount,
      laggingCount,
      topPerformingArea: topPerforming ? topPerforming.areaName : 'None',
      topPerformingRate: topPerforming ? topPerforming.collectionRate : 0,
      highestOutstandingArea: highestOutstanding ? highestOutstanding.areaName : 'None',
      highestOutstandingAmount: highestOutstanding ? highestOutstanding.outstanding : 0,
      highestBilledArea: highestBilled ? highestBilled.areaName : 'None',
      highestBilledAmount: highestBilled ? highestBilled.billedAmount : 0
    }
  };
}

/**
 * Renders a pure vector SVG grouped bar chart comparing Billed vs Collected vs Outstanding.
 *
 * @param {Object} collectionsData - Output of calculateAreaWiseCollections
 * @param {Object} [options]
 * @param {number} [options.width=700]
 * @returns {string} SVG markup
 */
export function renderAreaCollectionsSvg(collectionsData, {
  width = 700
} = {}) {
  // Use top areas by billed volume or outstanding (up to 8)
  const allRows = objectRows(collectionsData?.allRows || collectionsData?.rows);
  const primaryRows = allRows
    .filter(r => r.level === 'area' || r.level === 'unassigned')
    .sort((a, b) => b.billedAmount - a.billedAmount || b.outstanding - a.outstanding)
    .slice(0, 8);

  const summary = collectionsData?.summary || {};
  const month = canonicalMonth(collectionsData?.selectedMonth) || safeLabel(collectionsData?.selectedMonth, '');

  const svgWidth = Math.max(500, parsePlainAmount(width) || 700);
  const startY = 82;
  const areaBlockHeight = 44;
  const barGap = 4;
  const singleBarHeight = 8;
  const labelWidth = 140;
  const maxBarWidth = svgWidth - labelWidth - 110;
  const height = Math.max(220, startY + (primaryRows.length * areaBlockHeight) + 40);

  // Maximum value for scale
  let maxVal = 1000;
  for (const r of primaryRows) {
    if (safeRowAmount(r.billedAmount) > maxVal) maxVal = safeRowAmount(r.billedAmount);
    if (safeRowAmount(r.collectedAmount) > maxVal) maxVal = safeRowAmount(r.collectedAmount);
    if (safeRowAmount(r.outstanding) > maxVal) maxVal = safeRowAmount(r.outstanding);
  }

  const areaElements = primaryRows.map((r, index) => {
    const y = startY + index * areaBlockHeight;
    const billedW = Math.max(4, Math.round((safeRowAmount(r.billedAmount) / maxVal) * maxBarWidth));
    const collectedW = Math.max(4, Math.round((safeRowAmount(r.collectedAmount) / maxVal) * maxBarWidth));
    const outstandingW = Math.max(4, Math.round((safeRowAmount(r.outstanding) / maxVal) * maxBarWidth));

    const rateValue = safeRate(r.collectionRate);
    const rateText = rateValue !== null ? `${rateValue}%` : 'N/A';
    const areaLabel = safeLabel(r.areaName, '');
    const tierColor = ['#64748b', '#10b981', '#f59e0b', '#ef4444'].includes(r.tierColor) ? r.tierColor : '#64748b';
    const safeName = escapeXml(areaLabel.length > 17 ? areaLabel.slice(0, 16) + '…' : areaLabel);

    return `
      <g class="area-svg-group" data-area="${escapeXml(areaLabel)}">
        <!-- Area Name & Customer Count -->
        <text x="18" y="${y + 14}" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="var(--text-color, #1e293b)">
          ${safeName}
        </text>
        <text x="18" y="${y + 26}" font-family="system-ui, sans-serif" font-size="9" fill="var(--text-muted, #64748b)">
          ${safeCount(r.totalCustomers)} sub (${safeCount(r.activeCustomers)} act)
        </text>

        <!-- Billed Bar (Indigo/Blue) -->
        <rect x="${labelWidth}" y="${y + 2}" width="${billedW}" height="${singleBarHeight}" rx="2" fill="url(#areaBilledGrad)"/>

        <!-- Collected Bar (Emerald) -->
        <rect x="${labelWidth}" y="${y + 13}" width="${collectedW}" height="${singleBarHeight}" rx="2" fill="url(#areaCollectedGrad)"/>

        <!-- Outstanding Bar (Amber) -->
        <rect x="${labelWidth}" y="${y + 24}" width="${outstandingW}" height="${singleBarHeight}" rx="2" fill="url(#areaOutstandingGrad)"/>

        <!-- Collection Rate Badge -->
        <rect x="${svgWidth - 90}" y="${y + 6}" width="72" height="20" rx="4" fill="${tierColor}" fill-opacity="0.15" stroke="${tierColor}" stroke-width="1"/>
        <text x="${svgWidth - 54}" y="${y + 19}" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${tierColor}" text-anchor="middle">
          ${rateText}
        </text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${svgWidth} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Area-Wise Collections vs Billing Chart">
      <defs>
        <linearGradient id="areaBilledGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#2563eb"/>
        </linearGradient>
        <linearGradient id="areaCollectedGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#10b981"/>
          <stop offset="100%" stop-color="#059669"/>
        </linearGradient>
        <linearGradient id="areaOutstandingGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>

      <!-- Card Background -->
      <rect x="0" y="0" width="${svgWidth}" height="${height}" rx="8" fill="var(--card-bg, #ffffff)" stroke="var(--border-color, #e2e8f0)" stroke-width="1.5"/>

      <!-- Header Title & Legend -->
      <text x="20" y="26" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="var(--text-color, #1e293b)">
        Area Collections Breakdown · ${escapeXml(month)}
      </text>
      <text x="20" y="42" font-family="system-ui, sans-serif" font-size="10" fill="var(--text-muted, #64748b)">
        Grouped revenue comparison: Billed vs Cash Collected vs Outstanding
      </text>

      <!-- Legend items -->
      <g transform="translate(${svgWidth - 275}, 18)">
        <rect x="0" y="3" width="8" height="8" rx="2" fill="#3b82f6"/>
        <text x="12" y="10" font-family="system-ui, sans-serif" font-size="9" fill="var(--text-color, #334155)">Billed</text>

        <rect x="65" y="3" width="8" height="8" rx="2" fill="#10b981"/>
        <text x="77" y="10" font-family="system-ui, sans-serif" font-size="9" fill="var(--text-color, #334155)">Collected</text>

        <rect x="145" y="3" width="8" height="8" rx="2" fill="#f59e0b"/>
        <text x="157" y="10" font-family="system-ui, sans-serif" font-size="9" fill="var(--text-color, #334155)">Outstanding</text>
      </g>

      <!-- Header Divider -->
      <line x1="20" y1="56" x2="${svgWidth - 20}" y2="56" stroke="var(--border-color, #e2e8f0)" stroke-width="1"/>

      <!-- Rows -->
      ${primaryRows.length ? areaElements : `
        <text x="${svgWidth / 2}" y="${height / 2}" font-family="system-ui, sans-serif" font-size="12" fill="var(--text-muted, #64748b)" text-anchor="middle">
          No area billing or customer records available for ${escapeXml(month)}.
        </text>
      `}

      <!-- Bottom Telemetry Ribbon -->
      <line x1="20" y1="${height - 30}" x2="${svgWidth - 20}" y2="${height - 30}" stroke="var(--border-color, #e2e8f0)" stroke-width="1"/>
      <text x="24" y="${height - 12}" font-family="system-ui, sans-serif" font-size="9.5" fill="var(--text-muted, #64748b)">
        Total Billed: <tspan font-weight="700" fill="#2563eb">PKR ${safeRowAmount(summary.totalBilled).toLocaleString()}</tspan> ·
        Collected: <tspan font-weight="700" fill="#059669">PKR ${safeRowAmount(summary.totalCollected).toLocaleString()}</tspan> ·
        Recovery Rate: <tspan font-weight="700" fill="var(--text-color, #0f172a)">${safeRate(summary.overallCollectionRate) ?? 0}%</tspan>
      </text>
    </svg>
  `;
}

/**
 * Generates RFC-4180 CSV export content with UTF-8 BOM.
 * @param {Object} collectionsData - Output of calculateAreaWiseCollections
 * @returns {string} CSV text
 */
export function generateAreaCollectionsCsv(collectionsData) {
  const rows = objectRows(collectionsData?.rows);
  const month = canonicalMonth(collectionsData?.selectedMonth) || safeLabel(collectionsData?.selectedMonth, '');

  const headers = [
    'Month',
    'Area Name',
    'Level',
    'Parent Area',
    'Total Subscribers',
    'Active Subscribers',
    'Offline Subscribers',
    'Billed Revenue (PKR)',
    'Bill Count',
    'Collected Cash (PKR)',
    'Receipt Count',
    'Outstanding Dues (PKR)',
    'Collection Rate (%)',
    'Collection Gap (PKR)',
    'Performance Tier',
    'ARPU (PKR)'
  ];

  const escapeCsv = val => {
    const s = csvFormulaSafe(String(val ?? ''));
    return s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const csvRows = rows.map(r => [
    month,
    r.areaName,
    String(r.level ?? '').toUpperCase(),
    r.parentArea || 'None',
    r.totalCustomers,
    r.activeCustomers,
    r.offlineCustomers,
    r.billedAmount,
    r.billCount,
    r.collectedAmount,
    r.receiptCount,
    r.outstanding,
    safeRate(r.collectionRate) !== null ? `${safeRate(r.collectionRate)}%` : 'N/A',
    r.collectionGap,
    r.tierLabel,
    r.arpu
  ].map(escapeCsv).join(','));

  return '\uFEFF' + [headers.join(','), ...csvRows].join('\r\n');
}

/**
 * Generates printable HTML recovery report (A4 or 80mm thermal receipt slip).
 * @param {Object} params
 * @param {Object} params.data - Output of calculateAreaWiseCollections
 * @param {string} [params.format='a4'] - 'a4' or 'thermal'
 * @param {Date} [params.referenceDate=new Date()]
 * @returns {string} HTML markup string
 */
export function generateAreaCollectionsPrintHtml(params = {}) {
  const { data, format: rawFormat = 'a4', referenceDate = new Date() } =
    params && typeof params === 'object' ? params : {};
  const format = typeof rawFormat === 'string' ? rawFormat.trim().toLowerCase() : 'a4';
  const rows = objectRows(data?.rows);
  const summary = data?.summary || {};
  const month = canonicalMonth(data?.selectedMonth) || safeLabel(data?.selectedMonth, '');
  const dateStr = formatDateYmd(referenceDate);

  if (format === 'thermal') {
    const items = rows.map(r => `
      <div style="border-bottom:1px dashed #444; padding:3px 0; font-size:10px;">
        <div style="display:flex; justify-content:space-between; font-weight:bold;">
          <span>${escapeHtml(r.areaName)}</span>
          <span>${safeRate(r.collectionRate) !== null ? `${safeRate(r.collectionRate)}%` : '—'}</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:9px; color:#333;">
          <span>B: PKR ${safeRowAmount(r.billedAmount).toLocaleString()}</span>
          <span>C: PKR ${safeRowAmount(r.collectedAmount).toLocaleString()}</span>
          <span>Due: PKR ${safeRowAmount(r.outstanding).toLocaleString()}</span>
        </div>
      </div>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Area Collections Slip</title>
        <style>
          @page { size: 80mm auto; margin: 0; }
          body { font-family: monospace; width: 80mm; margin: 0; padding: 6px; font-size: 11px; color:#000; }
          .head { text-align: center; border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px; }
          .kpi { display: flex; justify-content: space-between; font-weight: bold; margin: 2px 0; font-size: 10px; }
        </style>
      </head>
      <body>
        <div class="head">
          <h3 style="margin:0;">SHAHDARA BROADBAND</h3>
          <div style="font-weight:bold;">AREA RECOVERY SLIP · ${escapeHtml(month)}</div>
          <div>Printed: ${dateStr}</div>
        </div>
        <div class="kpi"><span>Total Billed:</span><span>PKR ${safeRowAmount(summary.totalBilled).toLocaleString()}</span></div>
        <div class="kpi"><span>Collected:</span><span>PKR ${safeRowAmount(summary.totalCollected).toLocaleString()}</span></div>
        <div class="kpi"><span>Outstanding:</span><span>PKR ${safeRowAmount(summary.totalOutstanding).toLocaleString()}</span></div>
        <div class="kpi"><span>Overall Rate:</span><span>${safeRate(summary.overallCollectionRate) ?? 0}%</span></div>
        <div style="border-top:1px solid #000; margin:4px 0;"></div>
        <div>
          ${items || '<div style="text-align:center;">No area records</div>'}
        </div>
        <div style="text-align:center; margin-top:8px; font-size:9px; border-top:1px solid #000; padding-top:4px;">
          *** FIELD COLLECTOR RUN SHEET ***
        </div>
      </body>
      </html>
    `;
  }

  // Formal A4 Report
  const tableRows = rows.map(r => {
    const badgeColor = r.tier === 'optimal'
      ? '#10b981'
      : r.tier === 'moderate'
        ? '#f59e0b'
        : r.tier === 'lagging'
          ? '#ef4444'
          : '#64748b';

    return `
      <tr>
        <td style="font-weight:600;">
          ${escapeHtml(r.areaName)}
          ${r.parentArea ? `<br><small style="color:#64748b;">${escapeHtml(r.parentArea)}</small>` : ''}
        </td>
        <td class="text-center">${safeCount(r.totalCustomers)} (${safeCount(r.activeCustomers)})</td>
        <td class="text-right">PKR ${safeRowAmount(r.billedAmount).toLocaleString()}</td>
        <td style="text-align:right; font-weight:bold; color:#059669;">PKR ${safeRowAmount(r.collectedAmount).toLocaleString()}</td>
        <td style="text-align:right; color:#dc2626;">PKR ${safeRowAmount(r.outstanding).toLocaleString()}</td>
        <td class="text-center">
          <span style="font-weight:bold; color:${badgeColor}; font-size:12px;">
            ${safeRate(r.collectionRate) !== null ? `${safeRate(r.collectionRate)}%` : 'N/A'}
          </span>
        </td>
        <td class="text-right">PKR ${safeRowAmount(r.collectionGap).toLocaleString()}</td>
      </tr>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Area-Wise Collections & Recovery Report - ${escapeHtml(month)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 15mm; color: #1e293b; font-size: 11px; line-height: 1.4; }
        .header { display: flex; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 12px; }
        .brand { font-size: 18px; font-weight: 800; color: #2563eb; }
        .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
        .kpi-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 10px; }
        .kpi-card span { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: bold; display: block; }
        .kpi-card strong { font-size: 15px; color: #0f172a; }
        table { width: 100%; border-collapse: collapse; margin-top: 6px; }
        th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
        th { background: #f1f5f9; font-size: 10px; font-weight: 700; }
        .footer { margin-top: 18px; border-top: 1px solid #cbd5e1; padding-top: 6px; font-size: 9px; color: #64748b; display: flex; justify-content: space-between; }
        .signature-block { display: flex; justify-content: space-between; margin-top: 24px; font-size: 10px; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="brand">SHAHDARA BROADBAND ISP</div>
          <div style="font-size:13px; font-weight:600; color:#334155;">Area-Wise Collections & Recovery Performance Manifest</div>
          <div style="font-size:10px; color:#64748b;">Month: ${escapeHtml(month)} · Local ledger accounting</div>
        </div>
        <div style="text-align:right;">
          <div><strong>Printed:</strong> ${dateStr} PKT</div>
          <div><strong>Areas Listed:</strong> ${rows.length}</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><span>Total Billed</span><strong style="color:#2563eb;">PKR ${safeRowAmount(summary.totalBilled).toLocaleString()}</strong></div>
        <div class="kpi-card"><span>Total Collected</span><strong style="color:#059669;">PKR ${safeRowAmount(summary.totalCollected).toLocaleString()}</strong></div>
        <div class="kpi-card"><span>Outstanding</span><strong style="color:#dc2626;">PKR ${safeRowAmount(summary.totalOutstanding).toLocaleString()}</strong></div>
        <div class="kpi-card"><span>Recovery Rate</span><strong style="color:#0f172a;">${safeRate(summary.overallCollectionRate) ?? 0}%</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Area / Mohalla</th>
            <th class="text-center">Subscribers</th>
            <th class="text-right">Billed Revenue</th>
            <th class="text-right">Cash Collected</th>
            <th class="text-right">Outstanding</th>
            <th class="text-center">Recovery %</th>
            <th class="text-right">Collection Gap</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows || '<tr><td colspan="7" style="text-align:center; padding:12px;">No area data available.</td></tr>'}
        </tbody>
      </table>

      <div class="signature-block">
        <div>Prepared by: _______________________ (Billing Desk)</div>
        <div>Field Supervisor: _______________________</div>
        <div>Owner Signature: _______________________</div>
      </div>

      <div class="footer">
        <span>Shahdara ISP Offline Billing & Business Engine · Local Data Only</span>
        <span>Generated offline · No external server telemetry</span>
      </div>
    </body>
    </html>
  `;
}

/**
 * Builds clipboard-ready executive summary text.
 * @param {Object} collectionsData - Output of calculateAreaWiseCollections
 * @param {Date} [referenceDate=new Date()]
 * @returns {string} Text summary
 */
export function generateAreaCollectionsBriefing(collectionsData, referenceDate = new Date()) {
  const summary = collectionsData?.summary || {};
  const month = canonicalMonth(collectionsData?.selectedMonth) || safeLabel(collectionsData?.selectedMonth, '');
  const rows = objectRows(collectionsData?.rows);
  const dateStr = formatDateYmd(referenceDate);

  const lines = [
    `📍 SHAHDARA BROADBAND - AREA-WISE COLLECTIONS BRIEFING (${month})`,
    `Generated: ${dateStr} PKT`,
    `--------------------------------------------------`,
    `• Total Billed Revenue: PKR ${safeRowAmount(summary.totalBilled).toLocaleString()}`,
    `• Cash Collected: PKR ${safeRowAmount(summary.totalCollected).toLocaleString()}`,
    `• Cumulative Outstanding: PKR ${safeRowAmount(summary.totalOutstanding).toLocaleString()}`,
    `• Overall Recovery Rate: ${safeRate(summary.overallCollectionRate) ?? 0}%`,
    `• Collection Gap (Uncollected): PKR ${safeRowAmount(summary.totalCollectionGap).toLocaleString()}`,
    `• Top Performer: ${typeof summary.topPerformingArea === 'string' && summary.topPerformingArea !== '' ? summary.topPerformingArea : 'None'} (${safeRate(summary.topPerformingRate) ?? 0}% recovery)`,
    `• Highest Outstanding: ${typeof summary.highestOutstandingArea === 'string' && summary.highestOutstandingArea !== '' ? summary.highestOutstandingArea : 'None'} (PKR ${safeRowAmount(summary.highestOutstandingAmount).toLocaleString()})`,
    `• Performance Breakdown: ${safeCount(summary.optimalCount)} Optimal (85%+), ${safeCount(summary.moderateCount)} Moderate (60-84%), ${safeCount(summary.laggingCount)} Lagging (<60%)`,
    ``,
    `TOP RECOVERY AREAS:`,
    ...rows.slice(0, 5).map(r =>
      `• ${typeof r.areaName === 'string' ? r.areaName : ''}: Billed PKR ${safeRowAmount(r.billedAmount).toLocaleString()} | Collected PKR ${safeRowAmount(r.collectedAmount).toLocaleString()} (${safeRate(r.collectionRate) !== null ? `${safeRate(r.collectionRate)}%` : 'N/A'})`
    ),
    ``,
    `Action: Field collectors should prioritize lagging collection sectors for recovery visits.`
  ];

  return lines.join('\n');
}

/**
 * Controller to wire and manage the Area Collections modal dialog and UI actions.
 * @param {Function} getState - Returns current application state
 * @param {Object} [options]
 * @param {Function} [options.onFilterCustomerArea] - Callback when user clicks to filter customer list by area
 * @param {Function} [options.onToast] - Toast notification function
 * @returns {Object} Controller object with open() and close()
 */
export function setupAreaCollectionsModal(getState, {
  onFilterCustomerArea = null,
  onToast = () => {}
} = {}) {
  const modal = document.getElementById('areaCollectionsModal');
  if (!modal) return null;

  const monthSelect = document.getElementById('areaCollectionsMonthSelect');
  const levelSelect = document.getElementById('areaCollectionsLevelSelect');
  const searchInput = document.getElementById('areaCollectionsSearchInput');

  const kpiBilled = document.getElementById('areaCollectionsKpiBilled');
  const kpiCollected = document.getElementById('areaCollectionsKpiCollected');
  const kpiOutstanding = document.getElementById('areaCollectionsKpiOutstanding');
  const kpiRate = document.getElementById('areaCollectionsKpiRate');

  const chartContainer = document.getElementById('areaCollectionsChartContainer');
  const tableBody = document.getElementById('areaCollectionsTableBody');
  const emptyState = document.getElementById('areaCollectionsEmptyState');

  const exportCsvBtn = document.getElementById('areaCollectionsExportCsvBtn');
  const copyBriefingBtn = document.getElementById('areaCollectionsCopyBriefingBtn');
  const printA4Btn = document.getElementById('areaCollectionsPrintA4Btn');
  const printThermalBtn = document.getElementById('areaCollectionsPrintThermalBtn');
  const closeBtn = document.getElementById('closeAreaCollectionsModalBtn');
  const closeSecondaryBtn = document.getElementById('closeAreaCollectionsSecondaryBtn');

  const openTriggers = [
    document.getElementById('quickActionAreaCollections'),
    document.getElementById('openAreaCollectionsModalBtn')
  ].filter(Boolean);

  let currentSortKey = 'billedAmount';
  let currentSortAsc = false;
  let cachedData = null;

  const populateMonths = () => {
    if (!monthSelect) return;
    const months = monthsForHistory();
    const currentVal = monthSelect.value;
    monthSelect.replaceChildren();
    months.forEach((m, idx) => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = idx === 0 ? `${m} (Current)` : m;
      if ((!currentVal && idx === 0) || currentVal === m) {
        opt.selected = true;
      }
      monthSelect.appendChild(opt);
    });
  };

  const renderData = () => {
    const state = typeof getState === 'function' ? getState() : getState;
    const selectedMonth = monthSelect?.value || pktMonth();
    const selectedLevel = levelSelect?.value || 'all';
    const query = searchInput?.value || '';

    cachedData = calculateAreaWiseCollections(state, {
      month: selectedMonth,
      level: selectedLevel,
      search: query
    });

    const summary = cachedData.summary;

    // Update KPIs
    if (kpiBilled) kpiBilled.textContent = `PKR ${(summary.totalBilled || 0).toLocaleString()}`;
    if (kpiCollected) kpiCollected.textContent = `PKR ${(summary.totalCollected || 0).toLocaleString()}`;
    if (kpiOutstanding) kpiOutstanding.textContent = `PKR ${(summary.totalOutstanding || 0).toLocaleString()}`;
    if (kpiRate) kpiRate.textContent = `${summary.overallCollectionRate || 0}%`;

    // Render SVG Chart
    if (chartContainer) {
      chartContainer.innerHTML = renderAreaCollectionsSvg(cachedData);
    }

    // Sort rows
    const rows = [...cachedData.rows];
    rows.sort((a, b) => {
      let vA = a[currentSortKey];
      let vB = b[currentSortKey];
      if (typeof vA === 'string') {
        const cmp = vA.localeCompare(vB || '');
        return currentSortAsc ? cmp : -cmp;
      }
      vA = vA === null || vA === undefined ? -1 : vA;
      vB = vB === null || vB === undefined ? -1 : vB;
      return currentSortAsc ? vA - vB : vB - vA;
    });

    // Render Table
    if (tableBody) {
      tableBody.replaceChildren();
      if (rows.length === 0) {
        if (emptyState) emptyState.hidden = false;
      } else {
        if (emptyState) emptyState.hidden = true;
        rows.forEach(r => {
          const tr = document.createElement('tr');
          tr.className = `area-col-row area-col-${r.level}`;

          const rateStr = r.collectionRate !== null ? `${r.collectionRate}%` : 'N/A';
          const badgeClass = r.tier === 'optimal'
            ? 'badge-success'
            : r.tier === 'moderate'
              ? 'badge-warning'
              : r.tier === 'lagging'
                ? 'badge-danger'
                : 'badge-muted';

          tr.innerHTML = `
            <td>
              <div style="font-weight: 600; color: var(--text-color, #0f172a);">
                ${escapeHtml(r.areaName)}
              </div>
              ${r.parentArea ? `<div style="font-size: 11px; color: var(--text-muted, #64748b);">${escapeHtml(r.parentArea)}</div>` : ''}
            </td>
            <td class="text-center">
              ${r.totalCustomers}
              <div style="font-size: 11px; color: var(--text-muted, #64748b);">${r.activeCustomers} active</div>
            </td>
            <td style="text-align: right; font-weight: 500;">
              PKR ${safeRowAmount(r.billedAmount).toLocaleString()}
            </td>
            <td style="text-align: right; font-weight: 600; color: var(--ds-success);">
              PKR ${safeRowAmount(r.collectedAmount).toLocaleString()}
            </td>
            <td style="text-align: right; font-weight: 600; color: var(--ds-danger);">
              PKR ${safeRowAmount(r.outstanding).toLocaleString()}
            </td>
            <td class="text-center">
              <span class="badge ${badgeClass}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: bold;">
                ${rateStr}
              </span>
            </td>
            <td class="text-right">
              <button class="secondary-button btn-sm filter-area-cust-btn" type="button" data-area-name="${escapeHtml(r.areaName)}" style="padding: 2px 8px; font-size: 11px;">
                📍 Subscribers
              </button>
            </td>
          `;

          const filterBtn = tr.querySelector('.filter-area-cust-btn');
          if (filterBtn) {
            filterBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              const aName = filterBtn.getAttribute('data-area-name');
              modal.close();
              if (typeof onFilterCustomerArea === 'function') {
                onFilterCustomerArea(aName);
              }
            });
          }

          tableBody.appendChild(tr);
        });
      }
    }
  };

  // Setup listeners
  openTriggers.forEach(btn => {
    btn.addEventListener('click', () => {
      populateMonths();
      renderData();
      modal.showModal();
    });
  });

  monthSelect?.addEventListener('change', renderData);
  levelSelect?.addEventListener('change', renderData);
  searchInput?.addEventListener('input', renderData);

  // Table header sort handlers
  modal.querySelectorAll('[data-sort-area-col]').forEach(th => {
    th.addEventListener('click', () => {
      const sortKey = th.getAttribute('data-sort-area-col');
      if (currentSortKey === sortKey) {
        currentSortAsc = !currentSortAsc;
      } else {
        currentSortKey = sortKey;
        currentSortAsc = false;
      }
      renderData();
    });
  });

  // Export CSV
  exportCsvBtn?.addEventListener('click', () => {
    if (!cachedData) return;
    const csv = generateAreaCollectionsCsv(cachedData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shahdara-area-collections-${cachedData.selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('📥 Area collections CSV exported.');
  });

  // Copy Briefing
  copyBriefingBtn?.addEventListener('click', async () => {
    if (!cachedData) return;
    const text = generateAreaCollectionsBriefing(cachedData);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        onToast('📋 Area collections briefing copied to clipboard.');
      } else {
        onToast('Clipboard not supported in this browser.');
      }
    } catch {
      onToast('Unable to copy briefing to clipboard.');
    }
  });

  // Print A4
  printA4Btn?.addEventListener('click', () => {
    if (!cachedData) return;
    const html = generateAreaCollectionsPrintHtml({ data: cachedData, format: 'a4' });
    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => printWin.print(), 300);
    }
  });

  // Print Thermal 80mm
  printThermalBtn?.addEventListener('click', () => {
    if (!cachedData) return;
    const html = generateAreaCollectionsPrintHtml({ data: cachedData, format: 'thermal' });
    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => printWin.print(), 300);
    }
  });

  closeBtn?.addEventListener('click', () => modal.close());
  closeSecondaryBtn?.addEventListener('click', () => modal.close());

  // Close on outside backdrop click
  modal.addEventListener('click', (event) => {
    if (event.target === modal) {
      modal.close();
    }
  });

  return {
    open: (initialMonth = null) => {
      populateMonths();
      if (initialMonth && monthSelect) {
        monthSelect.value = initialMonth;
      }
      renderData();
      modal.showModal();
    },
    close: () => modal.close()
  };
}

// Dues collection re-audit 2: stored/imported spellings rescue.
// Slash/dot/single-digit months and dates, tatweel/bracket canonical
// month/id, compound placeholders, fallback fields, Rs/PKR amounts and
// safe flag/status spellings read plainly. Canonical exact values win
// first, ambiguous text refuses, pure Urdu is never a placeholder, a
// stored spelling is never rewritten, and absurd years refuse.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks(value) {
  return String(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\ufeff]/g, '');
}
function isPlaceholderText(value) {
  if (typeof value !== 'string') return false;
  const cleaned = stripMarks(foldFullwidthAscii(value)).trim().toLowerCase()
    .replace(/^[\[\(\{\s]+/, '').replace(/[\]\)\}\s.۔]+$/, '').trim();
  if (!cleaned) return true;
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', '__proto__', 'constructor', 'prototype']);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function canonicalMonth(value) {
  if (typeof value !== 'string') return '';
  const cleaned = stripMarks(foldDigits(foldFullwidthAscii(value))).trim()
    .replace(/^[\[\(\{\s]+/, '').replace(/[\]\)\}\s.۔]+$/, '').trim();
  const m = cleaned.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]);
  if (year < 1 || year > 2100 || month < 1 || month > 12) return '';
  return `${m[1]}-${String(month).padStart(2, '0')}`;
}
function canonicalDate(value) {
  if (typeof value !== 'string') return '';
  const cleaned = stripMarks(foldDigits(foldFullwidthAscii(value))).trim()
    .replace(/^[\[\(\{\s]+/, '').replace(/[\]\)\}\s.۔]+$/, '').trim();
  const m = cleaned.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (year < 1 || year > 2100) return '';
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return '';
  return `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function canonicalId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const cleaned = stripMarks(foldDigits(foldFullwidthAscii(String(value)))).trim()
    .replace(/^[\[\(\{\s]+/, '').replace(/[\]\)\}\s.۔]+$/, '').trim();
  return isPlaceholderText(cleaned) ? '' : cleaned;
}
function firstCanonicalId(...values) {
  for (const v of values) { const id = canonicalId(v); if (id !== '') return id; }
  return '';
}
function firstCanonicalMonth(...values) {
  for (const v of values) { const m = canonicalMonth(v); if (m !== '') return m; }
  return '';
}
function firstCanonicalDate(...values) {
  for (const v of values) { const d = canonicalDate(v); if (d !== '') return d; }
  return '';
}
function firstAmount(...values) {
  for (const v of values) { const n = parsePlainAmount(v); if (n !== null) return n; }
  return null;
}
function flagValue(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value !== 'string') return null;
  const cleaned = stripMarks(foldFullwidthAscii(value)).trim().toLowerCase().replace(/[.۔]+$/, '').trim();
  if (['true', '1', 'yes', 'ہاں', 'جی ہاں'].includes(cleaned)) return true;
  if (['false', '0', 'no', 'نہیں'].includes(cleaned)) return false;
  return null;
}
function flagOn2(value) { return flagValue(value) === true; }
function firstFlag(...values) {
  for (const v of values) { const f = flagValue(v); if (f !== null) return f; }
  return false;
}
function safeLabel(value, fallback = '') {
  return typeof value === 'string' && value.trim() !== '' && !isPlaceholderText(value) ? value : fallback;
}

function canonicalStatus(value) {
  if (typeof value !== 'string') return '';
  const cleaned = stripMarks(foldFullwidthAscii(value)).trim().toLowerCase().replace(/[.۔]+$/, '').trim();
  if (cleaned === 'active' || cleaned === 'فعال') return 'active';
  if (cleaned === 'offline' || cleaned === 'بند') return 'offline';
  return '';
}
function searchFold(value) {
  return stripMarks(foldDigits(foldFullwidthAscii(String(value ?? '')))).trim().toLowerCase();
}
function coerceAreaReferenceDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const canon = canonicalDate(value);
  if (canon) return new Date(`${canon}T12:00:00Z`);
  return new Date();
}
