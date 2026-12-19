// Sales tax (19.5%) per package — Polish #11.
//
// One rate, one rounding rule, no stored state: every figure here is
// derived from the catalog price or the customer's current package, so
// a rate change can never rewrite history — old bills keep the cents
// recorded on them at the time. All money is PKR only, in integer
// cents; display uses the min-0-decimals formatter, so 292.5 reads
// "PKR 292.5" and 195 reads "PKR 195", never "PKR 292.50" or "PKR 0".
//
// Pinned rounding (user decision 2026-11-22, superseding the old
// paisa rule — the user asked for whole rupees, "1793 instead of
// 1792.5"): tax = Math.round(priceCents x 195 / 1000) to the paisa
// first, then Math.round to the nearest 100 cents (one whole rupee).
// 1500 -> 293, 2500 -> 488; the other five catalog prices are
// already whole rupees, so their tax is unchanged. A 1500 package
// bills 1793, never 1792.5. Old bills keep the cents recorded on
// them — history is never recomputed.
//
// Pure and import-free apart from the package catalog (the single
// source of truth for prices — the price table is never duplicated
// here): no storage, clock, network, or page reads; never mutates an
// input.

import { BILL_PACKAGES, billPackageById, billPackageByLabel } from './package-catalog.js';

// Typed figures may carry Urdu/Arabic/fullwidth digits or thousand
// commas; only a plain decimal survives (hex/boolean/placeholder text
// is not a figure, never a fake zero or one).
function foldDigits(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).replace(/\u066B/g, '.').replace(/[,\u066C]/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
}
const PLACEHOLDER_TEXT = new Set(['', '-', '\u2014', '\u2013', 'n/a', 'na', 'null', 'undefined']);
function flagOn(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', 'y', '1'].includes(value.trim().toLowerCase());
}


// 19.5% expressed as basis points, so the rate is one integer.
export const SALES_TAX_RATE_BPS = 1950;
export const SALES_TAX_RATE_PERCENT = 19.5;

// The receipt / dashboard label for the tax line, bilingual like the
// other receipt charge lines.
export const SALES_TAX_RECEIPT_LABEL = 'Sales tax / سیلز ٹیکس (19.5%)';

// Min-0 decimals, grouped like the other live money lines: 19500
// cents reads 'PKR 195', 29250 cents reads 'PKR 292.5'.
export function formatSalesTaxAmount(cents) {
  const value = plainNumber(cents);
  if (value === null) return 'Not set';
  return `PKR ${(value / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

// A missing, boolean or blank figure is not a number, never zero:
// Number(null) is 0 and Number(true) is 1, and both would invent a
// tax out of nothing. The value is in rupees; the result is in
// integer cents.
function salesTaxPriceCents(value) {
  const rupees = plainNumber(value);
  if (rupees === null || rupees <= 0) return null;
  return Math.round(rupees * 100);
}

// The sales tax on one package price, in integer cents, rounded to
// whole rupees (user decision 2026-11-22): paisa cents first, then
// to the nearest 100 cents. Null for anything that is not
// a positive amount — never zero.
export function salesTaxCentsForPrice(priceRupees) {
  const priceCents = salesTaxPriceCents(priceRupees);
  if (priceCents === null) return null;
  return Math.round(Math.round((priceCents * SALES_TAX_RATE_BPS) / 10000) / 100) * 100;
}

// The sales tax for one catalog package: { packageId, label,
// priceCents, taxCents }, or null for an unknown id.
export function salesTaxForPackage(packageId) {
  const plan = typeof packageId === 'string' && packageId.trim() !== '' ? billPackageById(foldDigits(packageId).trim()) : null;
  if (!plan) return null;
  return {
    packageId: plan.id,
    label: plan.label,
    priceCents: Math.round(Number(plan.price) * 100),
    taxCents: salesTaxCentsForPrice(plan.price),
  };
}

// The seven catalog rows (package, price, tax) for the bill-form
// options and the dashboard.
export function salesTaxTable() {
  return BILL_PACKAGES.map((plan) => salesTaxForPackage(plan.id));
}

// The tax for a customer's CURRENT package, in integer cents:
// catalog match on the package label (or id) first, else 19.5% of
// the monthly selling amount when positive. Null when the customer
// has no package — never a guessed zero.
export function customerSalesTaxCents(customer) {
  if (!customer || typeof customer !== 'object') return null;
  const label = typeof customer.packageSpeed === 'string' ? customer.packageSpeed.trim() : '';
  if (label !== '') {
    const plan = billPackageByLabel(label) ?? billPackageById(label);
    if (plan) return salesTaxCentsForPrice(plan.price);
  }
  return salesTaxCentsForPrice(customer.monthlySellingAmount);
}

// The tax recorded on one bill, in integer cents: the bill's own
// recorded figure, never recomputed from today's rate, so history
// stays exactly as billed. Null when the bill carries no tax.
export function salesTaxCentsOfBill(bill) {
  if (!bill || typeof bill !== 'object') return null;
  const value = plainNumber(bill.salesTaxCents);
  if (value === null || value <= 0) return null;
  return Math.round(value);
}

// The receipt tax line for one bill — { label, taxCents } — or null
// when the bill carries no tax, so untaxed receipts show no line.
// Polish #23: a tagged month (first month free) carries no tax line
// either — the whole gross was waived, so 0 tax was collected.
export function salesTaxReceiptLine(bill) {
  if (bill && (plainNumber(bill.firstMonthWaivedAmount) ?? 0) > 0) return null;
  const taxCents = salesTaxCentsOfBill(bill);
  if (taxCents === null) return null;
  return { label: SALES_TAX_RECEIPT_LABEL, taxCents };
}

function salesTaxRowText(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  const text = String(value).trim();
  return PLACEHOLDER_TEXT.has(text.toLowerCase()) ? '' : text;
}

// Per-customer rows for the sales-tax dashboard, current month only:
// name, mohalla, package label, package price and monthly tax (both
// in integer cents), plus the tax actually charged on this month's
// bill (from the bill's recorded cents — a voided payment never
// changes it, because the tax is charged on the bill, not on a
// payment). Archived customers are excluded; a customer with no
// package is listed with null tax, never a guessed zero. Rows sort
// by name, then customer number, so the table is stable.
export function salesTaxDashboardRows(customers, month) {
  const list = Array.isArray(customers) ? customers : [];
  const monthKey = typeof month === 'string' ? foldDigits(month).trim() : '';
  const rows = [];
  for (const customer of list) {
    if (!customer || typeof customer !== 'object') continue;
    if (flagOn(customer.archived)) continue;
    // A voided/cancelled bill charged no tax; the live bill for the
    // month (month typed in any digit script) is the charged one. A
    // written 'false' voided flag stays live.
    const bill = monthKey !== ''
      ? (Array.isArray(customer.bills) ? customer.bills.find((entry) => entry && typeof entry === 'object'
        && foldDigits(entry.month ?? '').trim() === monthKey
        && !flagOn(entry.voided)
        && !['void', 'voided', 'cancelled', 'canceled'].includes(String(entry.status ?? '').trim().toLowerCase())) : undefined)
      : undefined;
    // Polish #23: a tagged month was waived in full, so 0 tax was
    // charged on it — the dashboard's charged total must exclude it
    // (the recorded cents stay on the bill as the audit trail). The
    // derived total is unchanged: it sums the per-package taxes.
    const firstMonthWaived = Boolean(bill && (plainNumber(bill.firstMonthWaivedAmount) ?? 0) > 0);
    const billTaxCents = firstMonthWaived ? 0 : salesTaxCentsOfBill(bill);
    const label = salesTaxRowText(customer.packageSpeed);
    const plan = label !== '' ? (billPackageByLabel(label) ?? billPackageById(label)) : null;
    const priceCents = plan ? Math.round(Number(plan.price) * 100) : salesTaxPriceCents(customer.monthlySellingAmount);
    const taxCents = customerSalesTaxCents(customer);
    rows.push({
      customerId: customer.id ?? '',
      customerNumber: customer.customerNumber ?? null,
      customerName: salesTaxRowText(customer.name),
      mohalla: salesTaxRowText(customer.mohalla),
      packageLabel: plan ? plan.label : label,
      hasPackage: taxCents !== null,
      priceCents: taxCents === null ? null : priceCents,
      taxCents,
      billTaxCents,
      firstMonthWaived,
    });
  }
  rows.sort((a, b) => (a.customerName.localeCompare(b.customerName))
    || ((plainNumber(a.customerNumber) ?? 0) - (plainNumber(b.customerNumber) ?? 0)));
  return rows;
}

// The dashboard totals from its rows: the derived monthly tax (the
// sum of the per-package taxes — "tax on the books") and the charged
// monthly tax (the sum of the recorded cents on this month's bills —
// "tax actually billed"). The charged total is zero when no bill
// carries tax yet, never a blank.
export function salesTaxDashboardTotals(rows) {
  const list = Array.isArray(rows) ? rows : [];
  let derivedTotalCents = 0;
  let chargedTotalCents = 0;
  let taxedCustomerCount = 0;
  let noPackageCount = 0;
  let customerCount = 0;
  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    customerCount += 1;
    const taxCents = plainNumber(row.taxCents);
    if (taxCents !== null && taxCents > 0) {
      derivedTotalCents += Math.round(taxCents);
      taxedCustomerCount += 1;
    } else {
      noPackageCount += 1;
    }
    const billTaxCents = plainNumber(row.billTaxCents);
    if (billTaxCents !== null && billTaxCents > 0) {
      chargedTotalCents += Math.round(billTaxCents);
    }
  }
  return {
    derivedTotalCents,
    chargedTotalCents,
    customerCount,
    taxedCustomerCount,
    noPackageCount,
  };
}
