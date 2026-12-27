/* profile-profit.js — Polish #28 Phase D: profile calculations.
 *
 * Pure module — no DOM, no state writes — so it is unit-testable in
 * node and shared by the profile view and the form profit preview
 * (one implementation, so the two can never drift apart again).
 *
 * Formulas (all amounts PKR, all fields optional, never invented):
 *   gross = monthlySellingAmount − monthlyPurchaseCost
 *           (the existing customerPackageProfit cents formula — this
 *           module only adds the missing-data guard around it: an
 *           empty string is missing, NOT zero, so selling '' + cost
 *           1,000 no longer reads as a −1,000 loss)
 *   net   = gross − concession this month − payment discounts this
 *           month. Sales tax is a pass-through collected on top of
 *           the package price: it is shown on its own line and is
 *           NEVER subtracted from the net.
 *   concession this month = the current month bill's concessionAmount
 *           (PKR 0 when a bill exists with no concession). Payment
 *           discounts this month = the allocation engine's
 *           discountAppliedCents for this month's bill (the engine is
 *           the single source — a prepay discount converts to credit,
 *           it is never a discount on this bill).
 *   With no bill this month, concession / discounts / net are all
 *           null with 'bill' named as missing — never assumed zero,
 *           because advance payments or credits can exist without a
 *           bill.
 *
 * Investment breakdown (reuses calculateInstallationCost, never a
 * second formula): router + media converter + lineman labor + fiber
 * (meters × rate) + otherInstallCost. Every component whose value is
 * missing is named in `missing` — a partial total is never silent.
 * Fiber costs nothing when zero meters were used, whatever the rate.
 *
 * Recovery period: ceil(investment ÷ monthly gross profit), in whole
 * months, only when investment > 0 AND gross profit > 0. Otherwise
 * the honest kind: 'no-investment', 'nothing-to-recover',
 * 'gross-missing' or 'gross-not-positive' — never a guessed number.
 * 'recovered' when cumulative gross profit since the connection date
 * (gross × full calendar months since connectionDate) has covered the
 * investment; without a connection date the forward period stands and
 * connectionDateMissing is flagged. This is a DIFFERENT figure from
 * the existing install line's "break-even in N monthly bills", which
 * divides the subsidy by the SELLING amount — the new row divides the
 * whole investment by GROSS profit and is labelled so the two can
 * never be confused.
 */

import { customerPackageProfit, calculatePaymentAllocations } from './core.js';
import { customerSalesTaxCents } from './package-sales-tax.js';
import { calculateInstallationCost } from './installation-cost.js';

const VALID_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A money figure, or null when it is missing — never zero. An empty
 *  string, a boolean, null, undefined and anything non-numeric are all
 *  "not recorded", because Number('') is 0 and Number(true) is 1 and
 *  both would invent a figure out of nothing. */
// Urdu, Arabic-Indic and fullwidth digits fold to ASCII so a figure
// typed on an Urdu keyboard reads the same amount.
function foldDigits(value) {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

function moneyFigureOrNull(value) {
  let number;
  if (typeof value === 'number') {
    number = value;
  } else if (typeof value === 'string') {
    // A plain decimal only, after folding Urdu digits and grouping
    // commas. Whitespace is missing (Number(' ') is 0 — an invented
    // free package), and '0x10' / '1e3' / sub-cent '10.005' were
    // never entered as amounts.
    // A currency word around the figure ('PKR 3,000', 'Rs. 100',
    // '3000/-') names the same amount; it is not part of it.
    const folded = value.trim().replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
    const plain = foldDigits(folded)
      .replace(/^pkr\s*/i, '').replace(/^rs\.?\s*/i, '')
      .replace(/\s*\/-$/, '').replace(/\s*pkr$/i, '')
      .replace(/[\u066C\uff0c]/g, ',').replace(/[\u066B\uff0e]/g, '.');
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(plain)) return null;
    number = Number(plain.replace(/,/g, ''));
  } else {
    return null;
  }
  if (!Number.isFinite(number) || number < 0) return null;
  if (Math.abs(number * 100 - Math.round(number * 100)) > 1e-6) return null;
  if (!Number.isSafeInteger(Math.round(number * 100))) return null;
  return number;
}

// The customer with both gross inputs replaced by their parsed
// figures, so the shared cents formula and the sales-tax helper
// read '۳٬۰۰۰' / '3,000' as the amount that was entered instead of
// NaN. The caller's record is never mutated.
function safeGet(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}
function withParsedGrossInputs(customer) {
  const parsed = {
    monthlySellingAmount: moneyFigureOrNull(safeGet(customer, 'monthlySellingAmount')),
    monthlyPurchaseCost: moneyFigureOrNull(safeGet(customer, 'monthlyPurchaseCost')),
  };
  try { return { ...customer, ...parsed }; } catch { return parsed; }
}

/** Which gross-profit inputs are missing, as stable identifiers the
 *  view maps to translated labels: 'providerCost' (monthlyPurchaseCost)
 *  and 'sellingAmount' (monthlySellingAmount). */
function grossMissingIdentifiers(customer) {
  const missing = [];
  if (moneyFigureOrNull(safeGet(customer, 'monthlyPurchaseCost')) === null) missing.push('providerCost');
  if (moneyFigureOrNull(safeGet(customer, 'monthlySellingAmount')) === null) missing.push('sellingAmount');
  return missing;
}

/** Monthly gross profit in rupees, or null when either input is
 *  missing. The arithmetic is customerPackageProfit's (the single
 *  cents formula the view used before); this only guards its inputs. */
export function profileGrossProfit(customer = {}) {
  if (grossMissingIdentifiers(customer).length > 0) return null;
  return customerPackageProfit(withParsedGrossInputs(customer));
}

/**
 * This month's profit picture for one customer:
 * { gross, tax, concession, discounts, net, missing, hasBill, month }.
 * `tax` is the 19.5% sales tax in rupees (null when there is no
 * package price to tax). `concession` / `discounts` are PKR 0 when a
 * bill exists with none, and null when no bill exists for `month`.
 * `net` is gross − concession − discounts, or null when the gross is
 * missing or there is no bill. `missing` names why: 'providerCost' /
 * 'sellingAmount' for the gross inputs, 'bill' when no bill exists
 * for the month.
 */
export function profileMonthlyProfit(customer = {}, state = {}, month) {
  const grossMissing = grossMissingIdentifiers(customer);
  const parsed = withParsedGrossInputs(customer);
  const gross = grossMissing.length > 0 ? null : customerPackageProfit(parsed);
  const taxCents = customerSalesTaxCents(parsed);
  const tax = taxCents === null ? null : taxCents / 100;
  // The month folds Urdu digits and trims like every other figure,
  // and year 0000 is not a month.
  const canonicalMonth = (value) => {
    if (typeof value !== 'string') return '';
    const folded = foldDigits(value
      .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u0640\u00ad\u061c\u180e\u034f\ufe00-\ufe0f]/g, '')
      .replace(/[\uff0d\uff0f\uff0e]/g, (ch) => (ch === '\uff0d' ? '-' : ch === '\uff0f' ? '/' : '.'))
      .trim());
    // A dot/slash month names the same month as the dashed form.
    const dotted = /^(\d{4})[./](\d{2})$/.exec(folded);
    return dotted ? `${dotted[1]}-${dotted[2]}` : folded;
  };
  const foldedMonth = canonicalMonth(month);
  const monthYear = Number(foldedMonth.slice(0, 4));
  const validMonth = VALID_MONTH_RE.test(foldedMonth) && monthYear >= 1900 && monthYear <= 2199
    ? foldedMonth : null;
  const bills = safeGet(customer, 'bills');
  // A voided/cancelled bill is not this month's bill; the next
  // real bill for the month speaks instead.
  const isGoneBill = (entry) => {
    const status = safeGet(entry, 'status');
    if (typeof status === 'string'
      && ['voided', 'cancelled', 'canceled', 'removed', 'deleted', 'reversed']
        .includes(status.trim().toLowerCase())) return true;
    return ['voided', 'cancelled', 'deleted', 'isDeleted', 'archived'].some((key) => {
      const flag = safeGet(entry, key);
      return flag === true || flag === 1
        || (typeof flag === 'string' && ['true', 'yes', '1', '01', '001'].includes(flag.trim().toLowerCase()));
    });
  };
  const bill = validMonth
    ? (Array.isArray(bills)
      ? bills.find((entry) => canonicalMonth(safeGet(entry, 'month')) === validMonth && !isGoneBill(entry))
      : undefined) ?? null
    : null;
  const hasBill = bill !== null;
  // A concession is a plain figure or zero: true is not PKR 1, a
  // negative is not a concession, '۵۰۰' is PKR 500.
  const concession = hasBill ? (moneyFigureOrNull(safeGet(bill, 'concessionAmount')) ?? 0) : null;
  let discounts = null;
  if (hasBill) {
    let cents;
    try {
      const summary = calculatePaymentAllocations(state)?.forMonth(safeGet(customer, 'id'), validMonth);
      cents = safeGet(summary, 'discountAppliedCents');
    } catch { cents = undefined; }
    discounts = Number.isSafeInteger(cents) && cents >= 0 ? cents / 100 : null;
  }
  const missing = [...grossMissing];
  if (!hasBill) missing.push('bill');
  const net = gross !== null && hasBill && discounts !== null
    ? Math.round((gross - concession - discounts) * 100) / 100 : null;
  return { gross, tax, concession, discounts, net, missing, hasBill, month: validMonth };
}

/**
 * The installation investment as an itemised breakdown:
 * { router, mediaConverter, lineman, fiber, fiberMeters,
 *   fiberPerMeterRate, other, total, hasAnyCost, missing }.
 * Each component is its recorded figure or null; `missing` names
 * every null component (routerPrice, mediaConverterCost,
 * linemanInstallFee, fiber, otherInstallCost) so a partial total is
 * never silent. `total` is the recorded part only, or null when
 * nothing at all is recorded. Fiber is PKR 0 — not missing — when
 * zero meters were used.
 */
export function profileInvestmentBreakdown(customer = {}) {
  const cost = calculateInstallationCost(customer);
  const missing = [];
  const router = cost.routerPrice;
  if (router === null) missing.push('routerPrice');
  const mediaConverter = cost.mediaConverterCost;
  if (mediaConverter === null) missing.push('mediaConverterCost');
  const lineman = cost.linemanInstallFee;
  if (lineman === null) missing.push('linemanInstallFee');
  // Fiber costs nothing when zero meters were used, whatever the
  // rate — calculateInstallationCost leaves fiberCost null there
  // because the rate is unknown, but a zero length is a known zero.
  let fiber = cost.fiberCost;
  if (fiber === null && cost.fiberMeters === 0) fiber = 0;
  if (fiber === null) missing.push('fiber');
  const other = cost.otherInstallCost;
  const wire = cost.wireCost ?? null;
  if (other === null) missing.push('otherInstallCost');
  // Zero meters with nothing else recorded is a known PKR 0
  // investment, not an unrecorded one.
  const total = cost.hasAnyCost ? cost.totalCost : (fiber === 0 ? 0 : null);
  return {
    router,
    mediaConverter,
    lineman,
    fiber,
    fiberMeters: cost.fiberMeters,
    fiberPerMeterRate: cost.fiberPerMeterRate,
    other,
    wire,
    total,
    hasAnyCost: cost.hasAnyCost,
    missing,
  };
}

/**
 * Completed calendar months between two 'YYYY-MM-DD' dates: the
 * calendar-month difference minus one when today's day-of-month is
 * before the connection day-of-month, clamped at zero. Null when
 * either date is missing or malformed.
 */
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function fullMonthsSinceConnection(connectionDate, today) {
  const parse = (value) => {
    if (typeof value !== 'string') return null;
    // Urdu digits fold, a datetime contributes its date part, and
    // the day must exist in its month: 2026-02-30 and year 0000
    // are not connection dates.
    const folded = foldDigits(value.trim())
      .replace(/[\uff0d\uff0f\uff0e]/g, (ch) => (ch === '\uff0d' ? '-' : ch === '\uff0f' ? '/' : '.'));
    const match = /^(\d{4})([-/.])(\d{2})\2(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/.exec(folded);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[3]);
    const day = Number(match[4]);
    if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
    if (match[5] !== undefined
      && (Number(match[5]) > 23 || Number(match[6]) > 59
        || (match[7] !== undefined && Number(match[7]) > 59))) return null;
    if (match[9] !== undefined && (Number(match[9]) > 14 || Number(match[10]) > 59)) return null;
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const maxDay = month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1];
    if (day > maxDay) return null;
    return { year, month, day };
  };
  const from = parse(connectionDate);
  const to = parse(today);
  if (!from || !to) return null;
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  if (to.day < from.day) months -= 1;
  return Math.max(0, months);
}

/**
 * The investment recovery picture for one customer:
 * { kind, months, investment, gross, cumulativeGross,
 *   connectionDateMissing, missing }.
 * kind is one of:
 *  - 'no-investment' — nothing recorded at all;
 *  - 'nothing-to-recover' — the recorded investment is PKR 0;
 *  - 'gross-missing' — the gross profit cannot be computed;
 *  - 'gross-not-positive' — gross profit is zero or a loss;
 *  - 'recovered' — cumulative gross profit since the connection
 *    date (gross × full months) has covered the investment;
 *    `months` is the full months since connection;
 *  - 'forward' — months is ceil(investment ÷ gross profit), the
 *    whole months of gross profit still needed.
 * `cumulativeGross` is gross × full months since connection, or null
 * when the connection date is missing. `connectionDateMissing` flags
 * that the Recovered check could not run.
 */
export function profileInvestmentRecovery(customer = {}, options = {}) {
  const breakdown = profileInvestmentBreakdown(customer);
  const grossMissing = grossMissingIdentifiers(customer);
  const gross = grossMissing.length > 0 ? null : customerPackageProfit(withParsedGrossInputs(customer));
  const investment = breakdown.total;
  // A whitespace or impossible connection date is a missing date:
  // the flag says the Recovered check could not run, so it keys to
  // whether a usable month count exists at all.
  const fullMonths = fullMonthsSinceConnection(safeGet(customer, 'connectionDate'), safeGet(options, 'today'));
  const hasConnectionDate = fullMonths !== null;
  const cumulativeGross = fullMonths === null || gross === null
    ? null : Math.round(fullMonths * gross * 100) / 100;
  if (investment === null) {
    return { kind: 'no-investment', months: null, investment: null, gross, cumulativeGross, connectionDateMissing: !hasConnectionDate, missing: grossMissing };
  }
  if (investment === 0) {
    return { kind: 'nothing-to-recover', months: null, investment: 0, gross, cumulativeGross, connectionDateMissing: !hasConnectionDate, missing: grossMissing };
  }
  if (gross === null) {
    return { kind: 'gross-missing', months: null, investment, gross: null, cumulativeGross, connectionDateMissing: !hasConnectionDate, missing: grossMissing };
  }
  if (!(gross > 0)) {
    return { kind: 'gross-not-positive', months: null, investment, gross, cumulativeGross, connectionDateMissing: !hasConnectionDate, missing: [] };
  }
  if (cumulativeGross !== null && cumulativeGross >= investment) {
    return { kind: 'recovered', months: fullMonths, investment, gross, cumulativeGross, connectionDateMissing: false, missing: [] };
  }
  return { kind: 'forward', months: Math.ceil(investment / gross), investment, gross, cumulativeGross, connectionDateMissing: !hasConnectionDate, missing: [] };
}
