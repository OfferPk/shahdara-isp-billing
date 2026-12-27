// SISP-23: New Connection Installation Cost & First-Month Profitability
// Tracker. Pure module — no DOM, no state writes — so it is unit-testable
// in node and reusable from the profile view and the New Customers ledger.
//
// The problem: PR #398 records a connection fee, a router price and the
// fiber meters used, but the owner needs the FULL hardware/wire cost of
// each new installation versus the fee actually collected, so he can see
// whether an install made money or was subsidised by the ISP — and, for
// a subsidy, how many monthly bills it takes to break even on it.
//
// Cost model (all amounts PKR, all fields optional, never invented):
//   totalCost = routerPrice + mediaConverterCost
//             + (fiberMeters x fiberPerMeterRate) + linemanInstallFee
//             + otherInstallCost
//   net       = connectionFee - totalCost
//   subsidy   = -net when net < 0, otherwise 0
//   breakEvenMonths = ceil(subsidy / monthlySellingAmount) when the
//     subsidy is positive and a monthly amount is known, else null.
// otherInstallCost (Polish #28 Phase D) is any further install cost
// that fits none of the named components — recorded on its own line so
// it never corrupts the router, converter, labor or fiber figures.
//
// Unknown fiber rate: the per-meter rate has no stored field before this
// phase, so when fiber was used but no rate is recorded the fiber cost
// is UNKNOWN — the total is reported as partial and flagged, never
// silently computed with a 0 rate. A caller may pass an explicit
// perMeterRate override (options.perMeterRate) for what-if checks; the
// stored customer.fiberPerMeterRate is the fallback.
//
// Sanitisation mirrors core.js normalizeMoneyOrNull: blank, non-numeric
// or negative inputs become null (not recorded), never 0, never an
// error — a half-filled install record must still render.

const roundMoney = value => Math.round(value * 100) / 100;

// Only a real number or a plain decimal string is money. Number()
// alone would invent figures from other shapes: true -> 1 (a recorded
// 1-rupee fee), ' ' -> 0 (a recorded free connection), [500] -> 500,
// '0x10' -> 16. None of those was ever entered as an amount.
const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function foldDigits(text) {
  return text.replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/[۰-۹٠-٩]/g, (ch) => {
      const u = URDU_DIGITS.indexOf(ch);
      return String(u >= 0 ? u : ARABIC_DIGITS.indexOf(ch));
    });
}
function decimalOrNull(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Urdu/Arabic digits and thousand commas are how the amount was
  // typed on the phone keypad; fold them, refuse everything else.
  // Arabic thousand/decimal separators, fullwidth comma/period and
  // space-grouped thousands are the same typed amount, not junk.
  const trimmed = foldDigits(value.trim())
    .replace(/[٬,，]/g, '')
    .replace(/[٫．]/g, '.')
    .replace(/(\d)[\s\u00A0]+(?=\d)/g, '$1');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
}
function safeField(source, key) {
  try { return source?.[key]; } catch { return undefined; }
}

function moneyOrNull(value) {
  const number = decimalOrNull(value);
  if (number === null || number < 0) return null;
  const rounded = roundMoney(number);
  return Number.isFinite(rounded) ? rounded : number;
}

function metersOrNull(value) {
  const number = decimalOrNull(value);
  if (number === null || number < 0) return null;
  const rounded = Math.round(number * 10) / 10;
  return Number.isFinite(rounded) ? rounded : number;
}

export function calculateInstallationCost(customer = {}, options = {}) {
  const source = customer && typeof customer === 'object' ? customer : {};
  const opts = options && typeof options === 'object' ? options : {};
  const connectionFee = moneyOrNull(safeField(source, 'connectionFee'));
  const routerPrice = moneyOrNull(safeField(source, 'routerPrice'));
  const mediaConverterCost = moneyOrNull(safeField(source, 'mediaConverterCost'));
  const linemanInstallFee = moneyOrNull(safeField(source, 'linemanInstallFee'));
  const otherInstallCost = moneyOrNull(safeField(source, 'otherInstallCost'));
  const wireCost = moneyOrNull(safeField(source, 'wireCost')); // Chief 2026-12-27 quick taar kharcha, additive
  const fiberMeters = metersOrNull(safeField(source, 'fiberMeters'));
  // A junk override must not erase the stored rate: fall back to it.
  const fiberPerMeterRate = moneyOrNull(safeField(opts, 'perMeterRate'))
    ?? moneyOrNull(safeField(source, 'fiberPerMeterRate'));
  // Fiber cost is known only when both the length and the rate are known.
  // Zero meters cost nothing whatever the rate, so they never flag unknown.
  const fiberProduct = fiberMeters !== null && fiberPerMeterRate !== null
    ? fiberMeters * fiberPerMeterRate : null;
  const fiberCost = fiberProduct !== null && Number.isFinite(fiberProduct)
    ? roundMoney(fiberProduct)
    : null;
  const fiberCostUnknown = fiberMeters !== null && fiberMeters > 0
    && (fiberPerMeterRate === null || fiberCost === null);
  const knownParts = [routerPrice, mediaConverterCost, linemanInstallFee, fiberCost, otherInstallCost, wireCost]
    .filter(part => part !== null);
  const hasAnyCost = knownParts.length > 0;
  const totalRaw = knownParts.reduce((sum, part) => sum + part, 0);
  const totalCost = Number.isFinite(totalRaw) ? roundMoney(totalRaw) : null;
  const netRaw = connectionFee !== null && totalCost !== null
    ? connectionFee - totalCost : null;
  const net = netRaw !== null && Number.isFinite(netRaw) ? roundMoney(netRaw) : null;
  const status = connectionFee === null && !hasAnyCost
    ? 'not-recorded'
    : connectionFee === null || net === null
      ? 'unknown'
      : net > 0
        ? 'surplus'
        : net < 0
          ? 'subsidy'
          : 'break-even';
  const subsidy = net !== null && net < 0 ? -net : 0;
  const monthlyAmount = moneyOrNull(safeField(opts, 'monthlyAmount'))
    ?? moneyOrNull(safeField(source, 'monthlySellingAmount'));
  const breakEvenMonths = subsidy > 0 && monthlyAmount !== null && monthlyAmount > 0
    ? Math.ceil(subsidy / monthlyAmount)
    : null;
  return {
    connectionFee,
    routerPrice,
    mediaConverterCost,
    linemanInstallFee,
    otherInstallCost,
    wireCost,
    fiberMeters,
    fiberPerMeterRate,
    fiberCost,
    fiberCostUnknown,
    totalCost,
    totalIsPartial: fiberCostUnknown,
    hasAnyCost,
    net,
    netIsPartial: fiberCostUnknown,
    status,
    subsidy,
    breakEvenMonths
  };
}

// SISP-73: monthly aggregation over the SAME per-installation computation
// above — never a parallel cost formula. Partner Settlement (SISP-22) and
// Owner Khata (SISP-20) read the month's net installation surplus/subsidy
// from here so the 50/50 CapEx toggle has exactly one source of truth.
//
// The join month mirrors core.js customerJoinMonth's fallback order
// (addedOn, then connectionDate, then billingStartMonth, then the
// earliest bill month). The mirror is deliberate: this module stays
// dependency-free on purpose — core.js imports feature sanitizers, and
// the consumers of this summary (partner-settlement.js, owner-khata.js)
// must not grow a core import path (module-cycle rule).

const SUMMARY_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function summaryMonthOfDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return null;
  // A real calendar date only: 2026-02-99 is not a join date, so it
  // must not claim February — the next fallback source gets its turn.
  const parsed = new Date(`${match[0]}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())
    || parsed.toISOString().slice(0, 10) !== match[0]) return null;
  return `${match[1]}-${match[2]}`;
}

/** The month a customer joined, mirroring core.js customerJoinMonth. */
export function installationJoinMonth(customer) {
  if (!customer || typeof customer !== 'object') return null;
  const bills = safeField(customer, 'bills');
  const billMonths = (Array.isArray(bills) ? bills : [])
    .map(bill => {
      const month = safeField(bill, 'month');
      return typeof month === 'string' ? foldDigits(month.trim()) : '';
    })
    .filter(month => SUMMARY_MONTH_RE.test(month));
  const billingRaw = safeField(customer, 'billingStartMonth');
  const billingMonth = typeof billingRaw === 'string'
    ? foldDigits(billingRaw.trim()) : '';
  return summaryMonthOfDate(safeField(customer, 'addedOn'))
    ?? summaryMonthOfDate(safeField(customer, 'connectionDate'))
    ?? (SUMMARY_MONTH_RE.test(billingMonth) ? billingMonth : null)
    ?? (billMonths.length ? billMonths.sort()[0] : null);
}

/**
 * Pure: the month's installation position. Only customers who joined in
 * `month` count, and only those with a recorded net (a connection fee on
 * record) enter the money sums — a joiner with nothing recorded is
 * counted in installCount but never invents a cost. `net` is the sum of
 * the per-installation nets; `subsidy` is the part of it the ISP bore
 * (net below zero), `surplus` the part above zero. `hasPartial` flags
 * that at least one counted net is a lower bound (fiber used with no
 * recorded per-meter rate, per calculateInstallationCost).
 */
// One row per customer in the money sums: the same id twice (a roster
// merged twice, a double submit) is one installation, last row wins.
// Rows without an id cannot be matched, so each counts as itself.
function dedupeCustomers(customers) {
  const byId = new Map();
  const anonymous = [];
  for (const customer of Array.isArray(customers) ? customers : []) {
    const rawValue = safeField(customer, 'id');
    const rawId = (typeof rawValue === 'string'
      || typeof rawValue === 'number') ? String(rawValue).trim() : '';
    // Case/fullwidth/bidi variants are one customer; a placeholder
    // id matches nobody.
    const foldedId = foldDigits(rawId.replace(/[\uFF01-\uFF5E]/g,
        (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)))
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g, '')
      .normalize('NFC').trim().toLowerCase();
    const id = /^(n\/?a|null|undefined|none|-+)$/i.test(foldedId) ? '' : foldedId;
    if (id) byId.set(id, customer);
    else anonymous.push(customer);
  }
  return [...anonymous, ...byId.values()];
}

// Only a stored boolean true is archived. A stray string 'false'
// (an import that wrote words instead of booleans) must not make a
// paying customer vanish from the installation totals.
function isArchived(customer) {
  const value = safeField(customer, 'archived');
  if (value === true || value === 1) return true;
  // An import that wrote words: 'true'/'yes'/'1' archived, 'false' never.
  return typeof value === 'string' && /^(true|yes|1)$/i.test(value.trim());
}

export function buildMonthlyInstallationSummary(customers, month) {
  const foldedMonth = typeof month === 'string' ? foldDigits(month.trim()) : '';
  const validMonth = SUMMARY_MONTH_RE.test(foldedMonth) ? foldedMonth : '';
  const result = {
    month: validMonth,
    installCount: 0,
    recordedCount: 0,
    connectionFees: 0,
    totalCost: 0,
    net: 0,
    surplus: 0,
    subsidy: 0,
    hasPartial: false
  };
  if (!validMonth || !Array.isArray(customers)) return result;
  let fees = 0;
  let costs = 0;
  let net = 0;
  for (const customer of dedupeCustomers(customers)) {
    if (installationJoinMonth(customer) !== validMonth) continue;
    result.installCount += 1;
    const cost = calculateInstallationCost(customer);
    if (cost.net === null) continue;
    result.recordedCount += 1;
    fees += cost.connectionFee ?? 0;
    costs += cost.totalCost ?? 0;
    net += cost.net ?? 0;
    if (cost.netIsPartial) result.hasPartial = true;
  }
  result.connectionFees = roundMoney(fees);
  result.totalCost = roundMoney(costs);
  result.net = roundMoney(net);
  result.surplus = net > 0 ? roundMoney(net) : 0;
  result.subsidy = net < 0 ? roundMoney(-net) : 0;
  return result;
}

/**
 * Pure: the LIFETIME installation-fee position over the non-archived
 * roster — the Home "Total Installation" section's sibling to the
 * month-scoped buildMonthlyInstallationSummary above. One pass; the
 * function filters `!archived` itself so a caller can never pass the
 * wrong list (the same rule as countActiveCustomers: the 99 the user
 * sees). "Recorded" is the module's own rule (connectionFee !== null,
 * via calculateInstallationCost) — a written 0 (free connection) counts
 * as written; the sum counts fee > 0 only (a 0 fee adds 0 either way).
 * `connectionFees` is rounded to 2dp, as elsewhere.
 */
export function buildTotalInstallationSummary(customers) {
  const result = { totalCustomers: 0, recordedCount: 0, notRecordedCount: 0, connectionFees: 0 };
  if (!Array.isArray(customers)) return result;
  let fees = 0;
  for (const customer of dedupeCustomers(customers)) {
    if (!customer || isArchived(customer)) continue;
    result.totalCustomers += 1;
    const cost = calculateInstallationCost(customer);
    if (cost.connectionFee === null) { result.notRecordedCount += 1; continue; }
    result.recordedCount += 1;
    if (cost.connectionFee > 0) fees += cost.connectionFee;
  }
  result.connectionFees = roundMoney(fees);
  return result;
}

/**
 * Pure: the LIFETIME installation cost/net position over the non-archived
 * roster — the Installations screen's KPI 2/3 source, sibling to the
 * fee-only buildTotalInstallationSummary above (which stays the KPI 1
 * source so the two numbers always agree). One pass over
 * calculateInstallationCost; only customers with a recorded net (a
 * connection fee on record) enter the money sums. `net` is the sum of
 * the per-installation nets; `surplus` the part above zero, `subsidy`
 * the part below zero. `hasPartial` flags that at least one counted net
 * is a lower bound (fiber used with no recorded per-meter rate, per
 * calculateInstallationCost) — the screen shows the partial flag
 * instead of silently presenting the lower bound as final.
 */
export function buildLifetimeInstallationSummary(customers) {
  const result = {
    totalCustomers: 0,
    recordedCount: 0,
    notRecordedCount: 0,
    connectionFees: 0,
    totalCost: 0,
    net: 0,
    surplus: 0,
    subsidy: 0,
    hasPartial: false
  };
  if (!Array.isArray(customers)) return result;
  let fees = 0;
  let costs = 0;
  let net = 0;
  for (const customer of dedupeCustomers(customers)) {
    if (!customer || isArchived(customer)) continue;
    result.totalCustomers += 1;
    const cost = calculateInstallationCost(customer);
    if (cost.connectionFee === null) { result.notRecordedCount += 1; continue; }
    result.recordedCount += 1;
    if (cost.connectionFee > 0) fees += cost.connectionFee;
    costs += cost.totalCost ?? 0;
    net += cost.net ?? 0;
    if (cost.netIsPartial) result.hasPartial = true;
  }
  result.connectionFees = roundMoney(fees);
  result.totalCost = roundMoney(costs);
  result.net = roundMoney(net);
  result.surplus = net > 0 ? roundMoney(net) : 0;
  result.subsidy = net < 0 ? roundMoney(-net) : 0;
  return result;
}

/**
 * Pure: honest KPI extras for the Connection & Installation screen
 * (Chief order 2026-12-27). Coverage counts every non-archived
 * customer: withCost = total install cost > 0, missingCost = the
 * rest (0 / blank / unknown fiber only). Averages never dilute:
 * avgFee over all customers, avgCostTrue over withCost only.
 * marginPct is null when no fees; partialCostData flags that the
 * margin rests on incomplete cost records.
 */
export function buildInstallationKpiExtras(customers) {
  const result = {
    totalCustomers: 0, customersWithCost: 0, customersMissingCost: 0,
    recordedCount: 0, totalFees: 0, totalCostAll: 0, net: 0,
    avgFee: 0, avgCostTrue: null, avgNet: 0, marginPct: null,
    partialCostData: false, hasPartial: false
  };
  if (!Array.isArray(customers)) return result;
  let fees = 0; let costs = 0;
  for (const customer of dedupeCustomers(customers)) {
    if (!customer || isArchived(customer)) continue;
    result.totalCustomers += 1;
    const cost = calculateInstallationCost(customer);
    if (cost.connectionFee !== null || (cost.totalCost ?? 0) > 0) result.recordedCount += 1;
    if (cost.netIsPartial) result.hasPartial = true;
    if (cost.connectionFee !== null && cost.connectionFee > 0) fees += cost.connectionFee;
    const total = cost.totalCost ?? 0;
    if (total > 0) { result.customersWithCost += 1; costs += total; }
  }
  result.customersMissingCost = result.totalCustomers - result.customersWithCost;
  result.totalFees = roundMoney(fees);
  result.totalCostAll = roundMoney(costs);
  result.net = roundMoney(fees - costs);
  result.avgFee = result.totalCustomers ? roundMoney(fees / result.totalCustomers) : 0;
  result.avgCostTrue = result.customersWithCost ? roundMoney(costs / result.customersWithCost) : null;
  result.avgNet = result.totalCustomers ? roundMoney((fees - costs) / result.totalCustomers) : 0;
  result.marginPct = fees > 0 ? Math.round(((fees - costs) / fees) * 1000) / 10 : null;
  result.partialCostData = result.customersWithCost < result.totalCustomers;
  return result;
}

/**
 * Pure: per-area/mohalla installation summary rows (Chief order
 * 2026-12-27): count, avg fee (all in area), avg cost* (cost>0
 * only, null when none), net surplus. Area = mohalla || area ||
 * '' (unassigned). Sorted by count desc, then area name.
 */
export function buildInstallationAreaSummary(customers) {
  const byArea = new Map();
  if (!Array.isArray(customers)) return [];
  for (const customer of dedupeCustomers(customers)) {
    if (!customer || isArchived(customer)) continue;
    const raw = safeField(customer, 'mohalla') || safeField(customer, 'area');
    const area = typeof raw === 'string' ? raw.trim() : '';
    if (!byArea.has(area)) byArea.set(area, { area, count: 0, fees: 0, costs: 0, withCost: 0 });
    const row = byArea.get(area);
    row.count += 1;
    const cost = calculateInstallationCost(customer);
    if (cost.connectionFee !== null && cost.connectionFee > 0) row.fees += cost.connectionFee;
    const total = cost.totalCost ?? 0;
    if (total > 0) { row.costs += total; row.withCost += 1; }
  }
  return [...byArea.values()].map((row) => ({
    area: row.area,
    count: row.count,
    customersWithCost: row.withCost,
    avgFee: row.count ? roundMoney(row.fees / row.count) : 0,
    avgCostTrue: row.withCost ? roundMoney(row.costs / row.withCost) : null,
    net: roundMoney(row.fees - row.costs)
  })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area));
}
