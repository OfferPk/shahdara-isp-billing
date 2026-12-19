// Plan 42 (Plan 1-100) — Expense category budgets with a
// budget-versus-actual view.
//
// Expenses are recorded but never compared against a plan, so the
// owner only learns a category has overspent when the month's cash
// is already gone. This module writes the plan down: one budget per
// (expense category, month), and a read-only view that compares that
// month's budget against the month's recorded expenses, category by
// category.
//
// Scope fence, stated plainly:
//   - It is import-free: the caller supplies every budget and every
//     expense row, and the module never reads storage, the clock,
//     or the network, and never mutates an input.
//   - Budgets are targets, never caps: setting a budget never blocks
//     a payment, never changes any total, and never rewrites a past
//     expense. Changing a budget only changes this view.
//   - A category with no budget for the month shows as "Unbudgeted"
//     with a null budget, null remaining, and null variance — never
//     as a zero budget, so an unbudgeted category can never look
//     like a category that planned to spend nothing.
//   - This is NOT the SISP-134 expense-budget-caps system, and it
//     neither reads nor writes that store. SISP-134 keeps one cap
//     per category (a single { category: cap } object) that applies
//     to whichever month its P&L modal shows, and surfaces it only
//     as progress bars for capped categories plus a warn/over
//     callout. What SISP-134 cannot express is a different target
//     for a different month, and it has no standalone view showing
//     budget, actual, remaining, and variance for every category
//     including the unbudgeted ones. Those two gaps are exactly
//     what this module adds; the two stores stay separate so
//     neither system can silently overwrite the other.
//   - Actuals follow the expense ledger's own month rule (a row
//     counts for the month its payment date falls in), with two
//     honesty rules on top: a row with an impossible date
//     (2026-02-30) is excluded, never counted for a month it is
//     not really in, and a row with a non-finite or negative
//     amount is excluded, never counted as zero. Excluded rows
//     are counted in the totals, never hidden. A blank category
//     falls back to "Other expenses", the same fallback the
//     ledger's own category totals use. Money is summed in
//     integer cents, so no float drift.
//   - The module holds no payment, bill, or customer field, and
//     it never writes into the ledger.

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const OTHER_EXPENSES = 'Other expenses';


function foldDigits(value) {
  return String(value)
    .replace(/[۰-۹٠-٩０-９]/g, (ch) => {
      const c = ch.codePointAt(0);
      if (c >= 0x06f0 && c <= 0x06f9) return String(c - 0x06f0);
      if (c >= 0x0660 && c <= 0x0669) return String(c - 0x0660);
      return String(c - 0xff10);
    })
    .replace(/٬/g, ',')
    .replace(/٫/g, '.');
}
function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const s = foldDigits(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function truthyFlag(value) {
  if (value === true) return true;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'y', '1', 'voided', 'archived', 'ہاں'].includes(foldDigits(value).trim().toLowerCase());
}
function isVoidedRow(row) {
  if (truthyFlag(row.voided) || truthyFlag(row.archived) || truthyFlag(row.isVoided) || truthyFlag(row.isArchived)) return true;
  const status = typeof row.status === 'string' ? row.status.trim().toLowerCase() : '';
  return ['void', 'voided', 'archived', 'cancelled', 'canceled'].includes(status);
}

const PLACEHOLDERS = new Set(['—', '–', '-', '...', 'n/a', 'na', 'null', 'undefined', 'none', 'tbd', '__proto__', 'constructor', 'prototype']);
function text(value) {
  return typeof value === 'string'
    ? value.replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim()
    : '';
}
function cleanCategory(value) {
  const category = text(value);
  return PLACEHOLDERS.has(category.toLowerCase()) ? '' : category;
}
function foldMonth(value) {
  return typeof value === 'string' ? foldDigits(value).trim() : '';
}
function strictMoney(value) {
  const n = strictNumber(value);
  if (n === null || n < 0) return null;
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return null;
  return Math.round(n * 100) / 100;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  const plainNegative = /^-\d+(\.\d+)?$/.test(str.trim());
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str) && !plainNegative) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function formatAmount(value) {
  const n = strictNumber(value);
  if (n === null) return 'Not set';
  // Owner 5-part fix: whole rupees without decimals, with thousands
  // grouping (PKR 6,000, not PKR 6,000.00).
  return `PKR ${n.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
function safeCount(value) {
  const n = strictNumber(value);
  return n === null || n < 0 ? 0 : Math.floor(n);
}

// A real calendar month only: 2026-13 is rejected, never repaired.
export function isValidBudgetMonth(value) {
  return MONTH_PATTERN.test(foldMonth(value));
}

// A real calendar date only: 2026-02-30 is rejected, never guessed.
export function isValidBudgetDate(value) {
  const match = DATE_PATTERN.exec(typeof value === 'string' ? foldDigits(value).trim() : '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
}

// One budget: a category, a month, and a target amount. A zero
// amount is a real target ("spend nothing on this category this
// month"); a missing category, a bad month, or a negative or
// non-finite amount is rejected outright, never stored half-formed.
export function normalizeMonthBudget(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const category = cleanCategory(value.category);
  const month = foldMonth(value.month);
  if (!category || !isValidBudgetMonth(month)) return null;
  const amount = strictMoney(value.amount);
  if (amount === null) return null;
  return { category, month, amount };
}

export function normalizeMonthBudgets(list) {
  if (!Array.isArray(list)) return [];
  const byKey = new Map();
  for (const row of list) {
    const clean = normalizeMonthBudget(row);
    if (clean) byKey.set(`${clean.month}\n${clean.category.toLowerCase()}`, clean);
  }
  return [...byKey.values()];
}

export function findMonthBudget(budgets, category, month) {
  const wantedCategory = cleanCategory(category).toLowerCase();
  const wantedMonth = foldMonth(month);
  if (!wantedCategory || !isValidBudgetMonth(wantedMonth)) return null;
  return normalizeMonthBudgets(budgets).find(
    (row) => row.category.toLowerCase() === wantedCategory && row.month === wantedMonth,
  ) ?? null;
}

// Last budget wins per (category, month). An invalid budget leaves
// the list exactly as it was — it is rejected, never stored.
export function upsertMonthBudget(budgets, budget) {
  const clean = normalizeMonthBudget(budget);
  const list = normalizeMonthBudgets(budgets);
  if (!clean) return list;
  const next = list.filter(
    (row) => !(row.category.toLowerCase() === clean.category.toLowerCase() && row.month === clean.month),
  );
  next.push(clean);
  return next;
}

export function removeMonthBudget(budgets, category, month) {
  const wantedCategory = cleanCategory(category).toLowerCase();
  const wantedMonth = foldMonth(month);
  return normalizeMonthBudgets(budgets).filter(
    (row) => !(row.category.toLowerCase() === wantedCategory && row.month === wantedMonth),
  );
}

const STATUS_ORDER = { over: 0, at: 1, within: 2, unbudgeted: 3 };

// The view for one month: every budgeted category for that month,
// plus every category with recorded spend that month. Rows sort
// over-budget first (the creeping costs the owner needs to see),
// then at budget, then within budget, then unbudgeted; category
// A–Z inside each group. Inputs are never mutated.
export function buildBudgetVersusActual(budgets, expenses, month) {
  const cleanMonth = foldMonth(month);
  if (!isValidBudgetMonth(cleanMonth)) {
    return {
      valid: false, month: '', rows: [],
      totals: {
        budgetedCategories: 0, unbudgetedCategories: 0, overCategories: 0,
        totalBudget: null, totalActual: 0, totalRemaining: null,
        totalVariance: null, entries: 0, excluded: 0,
      },
    };
  }
  const cleanBudgets = normalizeMonthBudgets(budgets)
    .filter((row) => row.month === cleanMonth);
  const actualByCategory = new Map();
  let entries = 0;
  let excluded = 0;
  const seenIds = new Set();
  for (const row of Array.isArray(expenses) ? expenses : []) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) { excluded += 1; continue; }
    const foldedDate = typeof row.date === 'string' ? foldDigits(row.date).trim() : '';
    if (!isValidBudgetDate(row.date) || foldedDate.slice(0, 7) !== cleanMonth) {
      // A row dated to another month is simply not this month; only
      // a row that cannot be attributed at all counts as excluded.
      if (!isValidBudgetDate(row.date)) excluded += 1;
      continue;
    }
    if (isVoidedRow(row)) { excluded += 1; continue; }
    const rawId = (typeof row.id === 'string' || typeof row.id === 'number')
      ? foldDigits(row.id).trim() : '';
    if (rawId) {
      if (seenIds.has(rawId)) { excluded += 1; continue; }
      seenIds.add(rawId);
    }
    const amount = strictMoney(row.amount);
    if (amount === null) {
      excluded += 1;
      continue;
    }
    const category = cleanCategory(row.category) || OTHER_EXPENSES;
    const key = category.toLowerCase();
    const cents = toCents(amount);
    const current = actualByCategory.get(key) ?? { category, cents: 0, entries: 0 };
    current.cents += cents;
    current.entries += 1;
    actualByCategory.set(key, current);
    entries += 1;
  }
  const budgetByCategory = new Map(cleanBudgets.map((row) => [row.category.toLowerCase(), row]));
  const categories = new Set([...budgetByCategory.keys(), ...actualByCategory.keys()]);
  const rows = [...categories].map((key) => {
    const budgetRow = budgetByCategory.get(key);
    const category = budgetRow ? budgetRow.category : actualByCategory.get(key).category;
    const budget = budgetRow ? budgetRow.amount : null;
    const actual = fromCents(actualByCategory.get(key)?.cents ?? 0);
    const rowEntries = actualByCategory.get(key)?.entries ?? 0;
    let status;
    let remaining = null;
    let variance = null;
    if (budget === null) {
      status = 'unbudgeted';
    } else {
      remaining = Math.round((budget - actual) * 100) / 100;
      variance = Math.round((actual - budget) * 100) / 100;
      status = actual > budget ? 'over' : actual === budget ? 'at' : 'within';
    }
    return { category, budget, actual, entries: rowEntries, remaining, variance, status };
  });
  rows.sort((a, b) => (STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
    || a.category.localeCompare(b.category));
  const budgetedRows = rows.filter((row) => row.budget !== null);
  const totalBudgetCents = budgetedRows.reduce((sum, row) => sum + toCents(row.budget), 0);
  const totalActualCents = rows.reduce((sum, row) => sum + toCents(row.actual), 0);
  const totals = {
    budgetedCategories: budgetedRows.length,
    unbudgetedCategories: rows.length - budgetedRows.length,
    overCategories: rows.filter((row) => row.status === 'over').length,
    totalBudget: budgetedRows.length ? fromCents(totalBudgetCents) : null,
    totalActual: fromCents(totalActualCents),
    totalRemaining: budgetedRows.length
      ? fromCents(totalBudgetCents - rows.filter((row) => row.budget !== null)
        .reduce((sum, row) => sum + toCents(row.actual), 0))
      : null,
    totalVariance: budgetedRows.length
      ? fromCents(rows.filter((row) => row.budget !== null)
        .reduce((sum, row) => sum + toCents(row.actual), 0) - totalBudgetCents)
      : null,
    entries,
    excluded,
  };
  return { valid: true, month: cleanMonth, rows, totals };
}

export function budgetVersusActualSummaryText(view) {
  if (!view || !view.valid) return 'Budget-versus-actual needs a valid month (YYYY-MM).';
  const totals = view.totals || {};
  if (!Array.isArray(view.rows) || view.rows.length === 0) return `No budgets and no recorded expenses for ${foldMonth(view.month)}.`;
  const overCount = safeCount(totals.overCategories);
  const over = overCount
    ? ` ${overCount} categor${overCount === 1 ? 'y' : 'ies'} over budget.`
    : '';
  const budgetPart = totals.totalBudget === null
    ? 'No category budgeted'
    : `Budget ${formatAmount(totals.totalBudget)}, remaining ${formatAmount(totals.totalRemaining)}`;
  const excludedCount = safeCount(totals.excluded);
  return `${foldMonth(view.month)}: ${budgetPart} · actual ${formatAmount(totals.totalActual)} · ${safeCount(totals.budgetedCategories)} budgeted, ${safeCount(totals.unbudgetedCategories)} unbudgeted.${over}${excludedCount ? ` ${excludedCount} expense row(s) excluded (bad date or amount).` : ''}`;
}

export function budgetVersusActualHtml(view) {
  if (!view || !view.valid) return '<p class="empty-state">Budget-versus-actual needs a valid month (YYYY-MM).</p>';
  if (view.rows.length === 0) return `<p class="empty-state">No budgets and no recorded expenses for ${escapeHtml(view.month)}.</p>`;
  const rows = (Array.isArray(view.rows) ? view.rows : []).map((row) => {
    const budget = strictNumber(row && row.budget);
    const remaining = strictNumber(row && row.remaining);
    const variance = strictNumber(row && row.variance);
    const status = ['over', 'at', 'within', 'unbudgeted'].includes(row && row.status) ? row.status : 'unbudgeted';
    return `<tr><td>${escapeHtml(text(row && row.category))}</td><td>${budget === null ? 'Unbudgeted' : formatAmount(budget)}</td><td>${formatAmount(row && row.actual)}</td><td>${remaining === null ? '—' : formatAmount(remaining)}</td><td>${variance === null ? '—' : formatAmount(variance)}</td><td>${escapeHtml(status)}</td><td>${safeCount(row && row.entries)}</td></tr>`;
  }).join('');
  // Owner 5-part fix: the seven-column table scrolls inside its own
  // card on a phone instead of clipping the right-side columns.
  return `<div class="table-scroll"><table><thead><tr><th scope="col">Category</th><th scope="col">Budget</th><th scope="col">Actual</th><th scope="col">Remaining</th><th scope="col">Variance</th><th scope="col">Status</th><th scope="col">Entries</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function budgetVersusActualCsv(view) {
  if (!view || !view.valid) return 'month,category,budget,actual,remaining,variance,status,entries\n';
  const lines = ['month,category,budget,actual,remaining,variance,status,entries'];
  for (const row of Array.isArray(view.rows) ? view.rows : []) {
    const budget = strictNumber(row && row.budget);
    const remaining = strictNumber(row && row.remaining);
    const variance = strictNumber(row && row.variance);
    const status = ['over', 'at', 'within', 'unbudgeted'].includes(row && row.status) ? row.status : 'unbudgeted';
    lines.push([
      foldMonth(view.month), csvCell(typeof (row && row.category) === 'string' ? row.category.replace(/[\u200b-\u200f\ufeff]/g, '') : ''),
      budget === null ? '' : budget, strictNumber(row && row.actual) ?? 0,
      remaining === null ? '' : remaining,
      variance === null ? '' : variance,
      csvCell(status), safeCount(row && row.entries),
    ].join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function budgetVersusActualFilename(month) {
  return `expense-budgets-${isValidBudgetMonth(month) ? foldMonth(month) : 'month'}.csv`;
}
