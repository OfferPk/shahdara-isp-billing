// Plan Y — Scale: large rosters, pagination, and retention.
//
// SCOPE, STATED PLAINLY. This module changes NO record, NO calculation,
// and deletes NOTHING. It does two things only:
//
// 1. Archived-roster paging. app.js renderCustomers() already paginates
//    the active roster with paginateRows (form-validation.js) but rendered
//    the whole archived list in one archived.map(...) pass, so the page
//    grew without bound as archives grew. archivedRosterPage gives the
//    archived panel the SAME page size and the SAME clamping semantics
//    as the active roster, paged independently: the active page and the
//    archived page are separate numbers and never move each other.
//    Its output is pinned to agree with paginateRows on the same inputs
//    (see tests/plan-y-roster-scale.test.js); it is a separate function
//    only so the archived panel can be tested without importing app.js.
//
// 2. Retention view. There is no stated rhythm for old months, so a
//    multi-year ledger keeps growing in every list. buildRetentionView
//    only DESCRIBES data age, by year: how many customers, bill months,
//    payments and archives each year holds, and the oldest/newest bill
//    month in it. It never deletes, archives, or rewrites anything.
//    The export-before-archive path is retentionYearCsv: a year can be
//    downloaded as CSV first, and only then may an operator take an
//    explicit archive/delete action elsewhere in the app (which already
//    prompts for a backup first). Nothing here is ever silent.
//
// The module is import-free (like nav-collection-rounds.js and
// field-day-flow.js) so it can be unit-tested in isolation.


/** Fold Urdu/Arabic/fullwidth digits + grouping separators. */
function foldDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/gu, (d) => String(d.codePointAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/gu, (d) => String(d.codePointAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/gu, (d) => String(d.codePointAt(0) - 0xFF10))
    .replace(/[\u066C,]/gu, '');
}

function stripInvisible(value) {
  return String(value ?? '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/gu, '');
}

/** Plain-decimal amount parse (Urdu/grouped folded); bool/object/
 *  hex/exponent/absurd values are not money. */
function parseAmount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e9 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(stripInvisible(value)).normalize('NFKC').trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && Math.abs(parsed) <= 1e9 ? parsed : null;
}

/** Whole-number paging input: Urdu digits fold, fractions floor,
 *  bool/garbage fall back. */
function pageNumber(value, fallback) {
  if (typeof value === 'boolean') return fallback;
  const parsed = parseAmount(typeof value === 'string' ? foldDigits(value).trim() : value);
  if (parsed === null) return fallback;
  return Math.floor(parsed);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Canonical bill month 'YYYY-MM': Urdu digits fold, month must be
 *  real (01-12) and the year inside the ledger era — '2026-13' and
 *  '0000-01' are not bill months. */
function canonicalMonthKey(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(stripInvisible(value)).trim();
  const match = text.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1900 && year <= 2199 && month >= 1 && month <= 12 ? text : null;
}

function isMonthKey(value) {
  return canonicalMonthKey(value) !== null;
}

const PLACEHOLDER_TEXT = new Set(['unknown', 'n/a', 'na', 'none', '-', 'null',
  'undefined', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);

/** Placeholder-folded text: trailing punctuation never rescues a
 *  placeholder ('Unknown.' is still unknown). */
function placeholderKey(value) {
  return foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    .toLowerCase().replace(/[.!\u06D4]+$/u, '').trim();
}

function isPlaceholderText(value) {
  return PLACEHOLDER_TEXT.has(placeholderKey(value));
}

/** Canonical customer-id key: '#007', '007' and 7 are one customer;
 *  a placeholder id names nobody, so it keys as id-less (null). */
function customerIdKey(value) {
  if (value === null || value === undefined) return null;
  const text = foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    .replace(/^#+/u, '').trim().toLowerCase();
  if (!text || isPlaceholderText(text)) return null;
  return /^\d+$/u.test(text) ? text.replace(/^0+(?=\d)/u, '') : text;
}

/** Year of a REAL calendar date (Urdu digits fold; 2026-02-30 and
 *  2025-13-01 have no year). */
function yearOfDate(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(stripInvisible(value)).trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? match[1] : null;
}

/** One row per customer identity: duplicated rows (same id, numeric
 *  or string form) count once; id-less rows are each their own. */
function dedupeCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const customer of list) {
    if (!customer || typeof customer !== 'object') continue;
    const key = customerIdKey(customer.id);
    if (key !== null) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(customer);
  }
  return out;
}

/**
 * Page one slice of the archived roster with the active roster's rules.
 * @param {Array} archived - already filtered + sorted archived customers
 * @param {number} page - requested page (1-based)
 * @param {number|string} pageSize - same page size as the active roster
 * @returns {{ items: Array, page: number, pageSize: number, totalPages: number, totalItems: number, startIndex: number, endIndex: number }}
 */
export function archivedRosterPage(archived, page = 1, pageSize = 15) {
  // A duplicated archived row (same id, '#007' or 7) is one customer:
  // it must not inflate the page count or appear twice.
  const list = dedupeCustomers(Array.isArray(archived) ? archived : []);
  const sizeText = typeof pageSize === 'string'
    ? stripInvisible(pageSize).normalize('NFKC').trim().toLowerCase() : '';
  if (sizeText === 'all' || pageSize === Infinity
    || (typeof pageSize !== 'boolean' && pageNumber(pageSize, 15) <= 0 && pageSize !== undefined && pageSize !== null && String(pageSize).trim() !== '')) {
    return {
      items: list,
      page: 1,
      pageSize: list.length || 1,
      totalPages: 1,
      totalItems: list.length,
      startIndex: 0,
      endIndex: list.length,
    };
  }
  const size = Math.max(1, pageNumber(pageSize, 15));
  const totalPages = Math.max(1, Math.ceil(list.length / size));
  const currentPage = Math.max(1, Math.min(pageNumber(page, 1), totalPages));
  const startIndex = (currentPage - 1) * size;
  const endIndex = Math.min(startIndex + size, list.length);
  return {
    items: list.slice(startIndex, endIndex),
    page: currentPage,
    pageSize: size,
    totalPages,
    totalItems: list.length,
    startIndex,
    endIndex,
  };
}

const RETENTION_POLICY =
  'No data is deleted automatically. Archiving a customer keeps its full ' +
  'history readable; deleting a record is always an explicit operator ' +
  'action, and the operator is prompted to back up first. Export a year ' +
  'below before archiving or deleting anything from it.';

/**
 * Describe ledger age by year, from the records the app already stores.
 * A bill month counts in its own year. A payment counts in its payment
 * date's year when it has one, otherwise in its bill month's year (the
 * payment lives inside that bill; no date is invented for it). An
 * archive counts in its archivedAt year. A customer touched in a year
 * counts once for that year, however many bills it has there.
 * @param {Array} customers - state.customers (whole ledger, not filtered)
 * @returns {{ years: Array, totalCustomers: number, totalBillMonths: number, totalPayments: number, oldestMonth: string|null, newestMonth: string|null, policy: string }}
 */
export function buildRetentionView(customers) {
  const list = dedupeCustomers(Array.isArray(customers) ? customers : []);
  const byYear = new Map();
  const ensureYear = (year) => {
    if (!byYear.has(year)) {
      byYear.set(year, {
        year,
        customers: new Set(),
        billMonths: 0,
        payments: 0,
        archivedCustomers: 0,
        oldestMonth: null,
        newestMonth: null,
      });
    }
    return byYear.get(year);
  };
  let totalBillMonths = 0;
  let totalPayments = 0;
  let oldestMonth = null;
  let newestMonth = null;

  let anonymous = 0;
  for (const customer of list) {
    const customerKey = customerIdKey(customer.id) ?? `__noid_${anonymous++}`;
    const archivedYear = yearOfDate(customer.archivedAt);
    if (archivedYear) {
      const row = ensureYear(archivedYear);
      row.customers.add(customerKey);
      row.archivedCustomers += 1;
    }
    const seenMonths = new Set();
    for (const bill of Array.isArray(customer.bills) ? customer.bills : []) {
      if (!bill || typeof bill !== 'object') continue;
      const billMonth = canonicalMonthKey(bill.month);
      if (!billMonth || seenMonths.has(billMonth)) continue;
      seenMonths.add(billMonth);
      const billYear = billMonth.slice(0, 4);
      const row = ensureYear(billYear);
      row.customers.add(customerKey);
      row.billMonths += 1;
      totalBillMonths += 1;
      if (oldestMonth === null || billMonth < oldestMonth) oldestMonth = billMonth;
      if (newestMonth === null || billMonth > newestMonth) newestMonth = billMonth;
      if (row.oldestMonth === null || billMonth < row.oldestMonth) row.oldestMonth = billMonth;
      if (row.newestMonth === null || billMonth > row.newestMonth) row.newestMonth = billMonth;
      for (const payment of Array.isArray(bill.payments) ? bill.payments : []) {
        if (!payment || typeof payment !== 'object') continue;
        const paymentYear = yearOfDate(payment.date) || billYear;
        const paymentRow = ensureYear(paymentYear);
        paymentRow.customers.add(customerKey);
        paymentRow.payments += 1;
        totalPayments += 1;
      }
    }
  }

  const years = [...byYear.values()]
    .sort((a, b) => (a.year < b.year ? 1 : -1))
    .map((row) => ({
      year: row.year,
      customers: row.customers.size,
      billMonths: row.billMonths,
      payments: row.payments,
      archivedCustomers: row.archivedCustomers,
      oldestMonth: row.oldestMonth,
      newestMonth: row.newestMonth,
    }));

  return {
    years,
    totalCustomers: list.length,
    totalBillMonths,
    totalPayments,
    oldestMonth,
    newestMonth,
    policy: RETENTION_POLICY,
  };
}

function csvCell(value) {
  let text = value === null || value === undefined ? '' : stripInvisible(value);
  // Spreadsheet formula injection: a name/number starting with
  // = + - @ (or tab/CR) must never execute when the CSV is opened —
  // leading spaces or a BOM before the sign do not make it safe.
  if (/^\s*[=+\-@\t\r]/.test(text)) text = `'${text.trimStart()}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Export-before-archive path: one CSV for one year of the ledger.
 * Rows are bill months in that year (payments counted per bill, totalled
 * from the bill's own payments). Nothing is written or deleted here;
 * the caller downloads the returned string.
 */
export function retentionYearCsv(customers, year) {
  const list = dedupeCustomers(Array.isArray(customers) ? customers : []);
  const wanted = foldDigits(stripInvisible(year)).trim();
  const header = 'Customer number,Customer name,Month,Bill amount,Payments,Payments total';
  const rows = [];
  for (const customer of list) {
    const seenMonths = new Set();
    for (const bill of Array.isArray(customer.bills) ? customer.bills : []) {
      if (!bill || typeof bill !== 'object') continue;
      const billMonth = canonicalMonthKey(bill.month);
      if (!billMonth || seenMonths.has(billMonth)) continue;
      seenMonths.add(billMonth);
      if (billMonth.slice(0, 4) !== wanted) continue;
      const payments = Array.isArray(bill.payments)
        ? bill.payments.filter((p) => p && typeof p === 'object') : [];
      const paymentsTotal = Math.round(payments.reduce(
        (sum, p) => sum + (parseAmount(p.amount) ?? 0), 0) * 100) / 100;
      const dueAmount = parseAmount(bill.dueAmount);
      rows.push([
        isPlaceholderText(customer.customerNumber) ? '' : (customer.customerNumber ?? ''),
        isPlaceholderText(customer.name) ? '' : (customer.name ?? ''),
        billMonth,
        dueAmount === null ? '' : dueAmount,
        payments.length,
        paymentsTotal,
      ].map(csvCell).join(','));
    }
  }
  return [header, ...rows].join('\n');
}

/**
 * Render the retention view as HTML. Plain English copy, same precedent
 * as the Plan R print body and Plan T dialog body (no new i18n keys).
 * Every year row carries its own Export CSV button.
 */
export function retentionViewHtml(view) {
  const seenYears = new Set();
  const years = (Array.isArray(view?.years) ? view.years : []).filter((row) => {
    if (!row || typeof row !== 'object') return false;
    const year = foldDigits(stripInvisible(row.year)).trim();
    if (!/^\d{4}$/.test(year) || seenYears.has(year)) return false;
    seenYears.add(year);
    return true;
  });
  const countOf = (value) => {
    const parsed = parseAmount(value);
    return parsed === null ? 0 : Math.max(0, Math.floor(parsed));
  };
  const policy = typeof view?.policy === 'string' && view.policy.trim() !== ''
    ? view.policy : RETENTION_POLICY;
  if (years.length === 0) {
    return '<div class="retention-view"><h4>Data retention</h4>' +
      '<p>No dated ledger data yet.</p>' +
      `<p>${escapeHtml(policy)}</p></div>`;
  }
  const rows = years.map((row) => `<tr><td>${escapeHtml(foldDigits(stripInvisible(row.year)).trim())}</td>` +
    `<td>${escapeHtml(countOf(row.customers))}</td>` +
    `<td>${escapeHtml(countOf(row.billMonths))}</td>` +
    `<td>${escapeHtml(countOf(row.payments))}</td>` +
    `<td>${escapeHtml(countOf(row.archivedCustomers))}</td>` +
    `<td>${escapeHtml(canonicalMonthKey(row.oldestMonth) ?? '—')} – ${escapeHtml(canonicalMonthKey(row.newestMonth) ?? '—')}</td>` +
    `<td><button type="button" class="secondary-button" data-retention-export-year="${escapeHtml(foldDigits(stripInvisible(row.year)).trim())}">Export ${escapeHtml(foldDigits(stripInvisible(row.year)).trim())} CSV</button></td></tr>`).join('');
  return '<div class="retention-view"><h4>Data retention — ledger age by year</h4>' +
    `<p>${escapeHtml(policy)}</p>` +
    '<table class="retention-table"><thead><tr><th>Year</th><th>Customers</th>' +
    '<th>Bill months</th><th>Payments</th><th>Archived</th><th>Bill months range</th><th>Export</th></tr></thead>' +
    `<tbody>${rows}</tbody></table></div>`;
}
