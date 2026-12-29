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
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u061C]/gu, '');
}

/** Plain-decimal amount parse (Urdu/grouped folded); bool/object/
 *  hex/exponent/absurd values are not money. */
function parseAmount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e9 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    .replace(/^(?:rs\.?|pkr)\s*/iu, '').replace(/\s*\/-$/u, '')
    .replace(/(\d)\s+(?=\d)/gu, '$1');
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return null;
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
  const match = text.match(/^(\d{4})[-\/.](\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1900 && year <= 2199 && month >= 1 && month <= 12
    ? `${match[1]}-${String(month).padStart(2, '0')}` : null;
}

function isMonthKey(value) {
  return canonicalMonthKey(value) !== null;
}

const PLACEHOLDER_TEXT = new Set(['unknown', 'unnamed', 'no name', 'not known',
  'n/a', 'na', 'none', '-', 'null',
  'undefined', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);

/** Placeholder-folded text: trailing punctuation never rescues a
 *  placeholder ('Unknown.' is still unknown). */
function placeholderKey(value) {
  return foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    .toLowerCase().replace(/[.!\u06D4]+$/u, '').trim();
}

function isPlaceholderText(value) {
  const key = placeholderKey(value).replace(/[?()\[\].]+/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (PLACEHOLDER_TEXT.has(key)) return true;
  const tokens = key.split(' ').filter(Boolean);
  const filler = new Set(['unknown', 'unnamed', 'mr', 'mrs', 'ms', 'father',
    'customer', 'name', 'no', 'not', 'known', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '\u0648\u0627\u0644\u062F']);
  return tokens.length > 1 && tokens.every((t) => filler.has(t))
    && tokens.some((t) => ['unknown', 'unnamed', 'no', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645'].includes(t));
}

/** A throwing getter on an imported row never breaks the view. */
function safeGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}

/** Canonical customer-id key: '#007', '007' and 7 are one customer;
 *  a placeholder id names nobody, so it keys as id-less (null). */
function customerIdKey(value) {
  if (value === null || value === undefined) return null;
  const text = foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    .replace(/^[#+]+/u, '').trim().replace(/\.+$/u, '').replace(/\s+/gu, '')
    .toLowerCase();
  if (!text || isPlaceholderText(text)) return null;
  const alnum = text.match(/^([a-z]*)[-_]?(\d+)$/u);
  return alnum ? alnum[1] + alnum[2].replace(/^0+(?=\d)/u, '') : text;
}

/** Canonical 'YYYY-MM-DD' of a REAL calendar date (Urdu digits fold;
 *  2026-02-30 and 2025-13-01 have no date). */
function canonicalDateKey(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(stripInvisible(value)).trim();
  const match = text.match(/^(\d{4})[-\\/.](\d{1,2})[-\\/.](\d{1,2})(?:[T ].*)?$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth
    ? `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null;
}

function yearOfDate(value) {
  return canonicalDateKey(value)?.slice(0, 4) ?? null;
}

/** Voided mark, mirroring payment-void-audit.js isVoidedPayment
 *  (this module stays import-free): true/1 and the string spellings
 *  a backup or import can carry; 'false'/'0' stay unvoided. */
function isVoidedPayment(payment) {
  const mark = safeGet(payment, 'voided');
  return mark === true || mark === 1
    || (typeof mark === 'string'
      && ['true', 'yes', 'y', '1', 'void', 'voided']
        .includes(stripInvisible(mark).trim().toLowerCase()));
}

/** Batch11 Customers: a payment counts only when it is real money —
 *  not voided, and its amount parses as plain money (bool/object/
 *  hex/exponent/absurd/missing amounts are damaged data, never a
 *  receipt). Returns the parsed amount, or null when excluded. */
function countedPaymentAmount(payment) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return null;
  if (isVoidedPayment(payment)) return null;
  return parseAmount(safeGet(payment, 'amount'));
}

/** Archived flag spellings (canonical stored form is boolean true;
 *  unarchiving clears archivedAt, so a stale date alone is not an
 *  archive). */
function isArchivedFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string'
      && ['true', 'yes', 'y', '1', 'on', 'archived']
        .includes(stripInvisible(value).trim().toLowerCase().replace(/\.+$/u, '')));
}

/** One row per customer identity: duplicated rows (same id, numeric
 *  or string form) count once; id-less rows are each their own. */
function dedupeCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const customer of list) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    const key = customerIdKey(safeGet(customer, 'id'));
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
    const customerKey = customerIdKey(safeGet(customer, 'id')) ?? `__noid_${anonymous++}`;
    // Batch21: stale archivedAt on an active (unarchived) customer
    // must not count them archived — the flag decides.
    const archivedYear = safeGet(customer, 'archived') === false ? null : yearOfDate(safeGet(customer, 'archivedAt'));
    if (archivedYear) {
      const row = ensureYear(archivedYear);
      row.customers.add(customerKey);
      row.archivedCustomers += 1;
    }
    const seenMonths = new Set();
    const customerBills = safeGet(customer, 'bills');
    for (const bill of Array.isArray(customerBills) ? customerBills : []) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      const billMonth = canonicalMonthKey(safeGet(bill, 'month'));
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
      const billPayments = safeGet(bill, 'payments');
      for (const payment of Array.isArray(billPayments) ? billPayments : []) {
        // Batch11 Customers: voided and invalid-amount payments are
        // history/damage, not receipts — they count nowhere and do
        // not touch a year (same exclusion as retentionYearCsv).
        if (countedPaymentAmount(payment) === null) continue;
        const paymentYear = yearOfDate(safeGet(payment, 'date')) || billYear;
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
  // = + - @ | % (or tab/CR) must never execute when the CSV is
  // opened — leading spaces or a BOM before the sign do not make
  // it safe. Batch11: every cell is quoted (roster-CSV parity);
  // numeric cells stay numbers, never apostrophed.
  if (typeof value === 'string' && /^\s*[=+\-@|%\t\r]/.test(text)) text = `'${text.trimStart()}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/**
 * Export-before-archive path: one CSV for one year of the ledger.
 * Rows are bill months in that year (payments counted per bill, totalled
 * from the bill's own payments). Nothing is written or deleted here;
 * the caller downloads the returned string.
 *
 * Batch11 Customers: BOM + CRLF + every cell quoted (roster-CSV
 * parity); Archived / Archived Date / Balance Due appended after
 * the original six columns, whose order never moves. Voided and
 * invalid-amount payments are out of both the count and the total
 * (same exclusion as buildRetentionView). No note row is written
 * into this CSV (the csvNote is HTML-only, see retentionViewHtml);
 * passwords and the free-text disconnect note never export.
 *
 * Batch22 Customers: Balance Due is the allocation engine's figure
 * (allocations.forMonth(id, month).balanceDueCents / 100), so a
 * discount, carried advance credit, late/shifting charges and every
 * other engine adjustment read exactly as the rest of the app reads
 * them. The old bill-minus-own-payments arithmetic missed all of
 * those. When no summary is found — allocations not supplied, an
 * unpriced bill (balanceDueCents null), or a lookup that fails —
 * the cell stays EMPTY: a wrong figure is never printed in its
 * place. This module stays import-free; the caller passes the
 * engine result in. Batch23: the summary lookup tries the bill's
 * raw month shape before the canonical month (the engine keys by
 * raw shape), first-duplicate-wins as everywhere else.
 */
export function retentionYearCsv(customers, year, allocations = null) {
  const list = dedupeCustomers(Array.isArray(customers) ? customers : []);
  const wanted = foldDigits(stripInvisible(year)).trim();
  const header = ['Customer number', 'Customer name', 'Month', 'Bill amount',
    'Payments', 'Payments total', 'Archived', 'Archived Date', 'Balance Due']
    .map(csvCell).join(',');
  const rows = [];
  for (const customer of list) {
    const archived = isArchivedFlag(safeGet(customer, 'archived'));
    const archivedDate = archived ? (canonicalDateKey(safeGet(customer, 'archivedAt')) ?? '') : '';
    const seenMonths = new Set();
    const customerBills = safeGet(customer, 'bills');
    for (const bill of Array.isArray(customerBills) ? customerBills : []) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      const billMonth = canonicalMonthKey(safeGet(bill, 'month'));
      if (!billMonth || seenMonths.has(billMonth)) continue;
      seenMonths.add(billMonth);
      if (billMonth.slice(0, 4) !== wanted) continue;
      const rawPayments = safeGet(bill, 'payments');
      const countedAmounts = (Array.isArray(rawPayments) ? rawPayments : [])
        .map(countedPaymentAmount).filter((amount) => amount !== null);
      const paymentsTotal = Math.round(countedAmounts.reduce(
        (sum, amount) => sum + amount, 0) * 100) / 100;
      const dueAmount = parseAmount(safeGet(bill, 'dueAmount'));
      // Batch22: engine balance only (see the header note). A
      // throwing lookup on damaged data reads as "not found" —
      // empty cell, never a crash and never an invented figure.
      // Batch23: the engine keys its summary by the RAW stored
      // bill.month ('2026-1'), so the canonical-only lookup missed
      // raw-shape bills and left Balance Due empty. Try the bill's
      // raw month first (the engine's key; first-duplicate-wins —
      // a later duplicate shape's summary never replaces it), then
      // the canonical month. Only a missing summary falls through.
      let balanceDueCents = null;
      const rawMonth = safeGet(bill, 'month');
      const lookupMonths = [rawMonth, billMonth]
        .filter((candidate, index, all) => typeof candidate === 'string'
          && candidate && all.indexOf(candidate) === index);
      for (const lookupMonth of lookupMonths) {
        let summary = null;
        try {
          summary = allocations?.forMonth?.(safeGet(customer, 'id'), lookupMonth) ?? null;
        } catch { summary = null; }
        if (summary) { balanceDueCents = summary.balanceDueCents ?? null; break; }
      }
      const balanceDue = typeof balanceDueCents === 'number' && Number.isFinite(balanceDueCents)
        ? Math.max(0, balanceDueCents) / 100 : '';
      const customerNumber = safeGet(customer, 'customerNumber');
      const customerName = safeGet(customer, 'name');
      rows.push([
        isPlaceholderText(customerNumber) ? '' : (customerNumber ?? ''),
        isPlaceholderText(customerName) ? '' : (customerName ?? ''),
        billMonth,
        dueAmount === null ? '' : dueAmount,
        countedAmounts.length,
        paymentsTotal,
        archived ? 'Yes' : 'No',
        archivedDate,
        balanceDue,
      ].map(csvCell).join(','));
    }
  }
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

/**
 * Render the retention view as HTML. Plain English copy, same precedent
 * as the Plan R print body and Plan T dialog body (no new i18n keys).
 * Every year row carries its own Export CSV button.
 */
const RETENTION_DEFAULT_LABELS = {
  title: 'Data retention',
  titleByYear: 'Data retention — ledger age by year',
  empty: 'No dated ledger data yet.',
  colYear: 'Year', colCustomers: 'Customers', colBillMonths: 'Bill months',
  colPayments: 'Payments', colArchived: 'Archived', colRange: 'Bill months range',
  colExport: 'Export', exportYear: 'Export {year} CSV',
  // Batch15: the year button states how many bill-month rows its
  // CSV will hold, and a billMonths=0 year (archived-only) is
  // disabled with the reason beside it instead of downloading a
  // header-only file. Callers may inject localized templates via
  // labels.exportYearCount / labels.exportEmptyReason; the English
  // defaults keep every existing caller honest without new wiring.
  exportYearCount: 'Export {year} CSV · {count} bill months',
  exportEmptyReason: 'No bill months in {year} — nothing to export.',
};
export function retentionViewHtml(view, labels = {}) {
  // Batch10 Customers: labels are injected by the caller (app.js
  // passes t('cust_retention_*')); this module stays import-free and
  // the English defaults keep every existing caller byte-identical.
  const L = { ...RETENTION_DEFAULT_LABELS };
  for (const key of Object.keys(L)) {
    if (typeof labels?.[key] === 'string' && labels[key]) L[key] = labels[key];
  }
  const policyLabel = typeof labels?.policy === 'string' && labels.policy ? labels.policy : null;
  // Batch11 Customers: csvNote is gated injection only — there is
  // deliberately no English default, so a caller that passes no
  // csvNote (or a blank/non-string one) gets byte-identical HTML.
  // The note explains the CSV export in the page; it is never
  // written into the CSV itself.
  const csvNote = typeof labels?.csvNote === 'string' && labels.csvNote.trim() !== ''
    ? labels.csvNote : null;
  const csvNoteHtml = csvNote === null ? ''
    : `<p class="retention-csv-note">${escapeHtml(csvNote)}</p>`;
  const seenYears = new Set();
  const years = (Array.isArray(view?.years) ? view.years : []).filter((row) => {
    if (!row || typeof row !== 'object') return false;
    const year = foldDigits(stripInvisible(safeGet(row, 'year'))).trim();
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 2199
      || seenYears.has(year)) return false;
    seenYears.add(year);
    return true;
  });
  const countOf = (value) => {
    const parsed = parseAmount(value);
    return parsed === null ? 0 : Math.max(0, Math.floor(parsed));
  };
  const rawPolicy = safeGet(view, 'policy');
  const customPolicy = typeof rawPolicy === 'string' && rawPolicy.trim() !== ''
    && !isPlaceholderText(rawPolicy) && rawPolicy !== RETENTION_POLICY ? rawPolicy : null;
  const policy = customPolicy ?? policyLabel ?? RETENTION_POLICY;
  if (years.length === 0) {
    return `<div class="retention-view"><h4>${escapeHtml(L.title)}</h4>` +
      `<p>${escapeHtml(L.empty)}</p>` +
      `<p>${escapeHtml(policy)}</p>${csvNoteHtml}</div>`;
  }
  const rows = years.map((row) => {
    const year = foldDigits(stripInvisible(row.year)).trim();
    // Batch15: billMonths IS the retentionYearCsv row count for the
    // year (same dedupe / seen-month / canonical-month rules), so
    // the button preview can never promise rows the CSV lacks.
    const billMonths = countOf(row.billMonths);
    // A legacy caller injecting only exportYear keeps its own
    // language and gains the count; exportYearCount wins when both
    // are injected, and the English default carries the full text.
    const exportTemplate = typeof labels?.exportYearCount === 'string' && labels.exportYearCount
      ? labels.exportYearCount
      : typeof labels?.exportYear === 'string' && labels.exportYear
        ? `${labels.exportYear} · {count}`
        : L.exportYearCount;
    const exportLabel = exportTemplate
      .replaceAll('{year}', year).replaceAll('{count}', String(billMonths));
    const emptyReason = billMonths === 0
      ? `<div id="retentionExportEmpty${escapeHtml(year)}" class="retention-export-empty-reason" style="margin-top:4px;max-width:100%;white-space:normal;overflow-wrap:anywhere;line-height:1.45;font-size:.85em;opacity:.82">${escapeHtml(L.exportEmptyReason.replaceAll('{year}', year))}</div>`
      : '';
    const describedBy = billMonths === 0
      ? ` aria-describedby="retentionExportEmpty${escapeHtml(year)}"` : '';
    return `<tr><td>${escapeHtml(year)}</td>` +
      `<td>${escapeHtml(countOf(row.customers))}</td>` +
      `<td>${escapeHtml(billMonths)}</td>` +
      `<td>${escapeHtml(countOf(row.payments))}</td>` +
      `<td>${escapeHtml(countOf(row.archivedCustomers))}</td>` +
      `<td><bdi dir="ltr">${escapeHtml(canonicalMonthKey(row.oldestMonth) ?? '—')} – ${escapeHtml(canonicalMonthKey(row.newestMonth) ?? '—')}</bdi></td>` +
      `<td><button type="button" class="secondary-button" style="max-width:100%;white-space:normal;overflow-wrap:anywhere" data-retention-export-year="${escapeHtml(year)}" data-retention-bill-months="${billMonths}"${billMonths === 0 ? ' disabled' : ''}${describedBy}>${escapeHtml(exportLabel)}</button>${emptyReason}</td></tr>`;
  }).join('');
  return `<div class="retention-view"><h4>${escapeHtml(L.titleByYear)}</h4>` +
    `<p>${escapeHtml(policy)}</p>${csvNoteHtml}` +
    `<table class="retention-table"><thead><tr><th>${escapeHtml(L.colYear)}</th><th>${escapeHtml(L.colCustomers)}</th>` +
    `<th>${escapeHtml(L.colBillMonths)}</th><th>${escapeHtml(L.colPayments)}</th><th>${escapeHtml(L.colArchived)}</th><th>${escapeHtml(L.colRange)}</th><th>${escapeHtml(L.colExport)}</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></div>`;
}
