// Plan F — Runtime performance: list rendering helpers.
//
// Pure, no DOM, no storage, no imports. One customer index per
// render instead of one roster scan per visible transaction row.
//
// See docs/performance.md for the full contract, including what
// is deliberately NOT page-sized (counts, totals, full-day
// headers), what is left for Plan Y (archived panel paging), and
// why no lazy import ships in this plan (the first-load budget
// leaves no dist slot for a new lazy chunk).

/**
 * Build a customer index once per render. Keys are customer ids,
 * values are the customer records. The first record for an id
 * wins, exactly as `state.customers.find(c => c.id === id)` would
 * return it.
 */
// Ids arrive as strings from some stores and numbers from others
// (and Urdu digits from typed/imported rows): one customer must
// resolve under every spelling of the same id, first record wins.
// A blank or boolean id is no id — it must never resolve a ghost row.
function foldListDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, ch => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}
const LIST_PLACEHOLDER_IDS = new Set(['n/a', 'na', 'unknown', '-', '--', 'null', 'undefined', 'none', 'tbd', '?']);
function listIdKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  // Bidi/control marks around a typed id are not part of the id, and a
  // placeholder ("N/A", "unknown", "-") is no id — it must never
  // resolve a ghost customer. Leading zeros are the same numeric id
  // ("0042" is customer 42), folded string-wise so long ids keep
  // every digit.
  const cleaned = foldListDigits(value).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0000-\u001F\u007F]/g, '').trim();
  if (LIST_PLACEHOLDER_IDS.has(cleaned.toLowerCase())) return '';
  const numeric = /^(-?)(\d+)$/.exec(cleaned);
  if (numeric) {
    const digits = numeric[2].replace(/^0+(?=\d)/, '');
    return digits === '0' ? '0' : numeric[1] + digits;
  }
  return cleaned;
}
function listMonthKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = foldListDigits(value).trim().replace(/\//g, '-');
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(text);
  if (!match) return text;
  // An ISO-shaped month must be a real month: "2026-13", "0000-10"
  // and a full date with an impossible day ("2026-02-30") resolve no
  // bill instead of matching a damaged bill month verbatim.
  const year = Number(match[1]); const month = Number(match[2]);
  if (year < 1 || month < 1 || month > 12) return '';
  if (match[3] !== undefined) {
    const day = Number(match[3]);
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const lastDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (day < 1 || day > lastDay) return '';
  }
  return `${match[1]}-${match[2]}`;
}

export function indexCustomers(customers = []) {
  const index = new Map();
  if (!Array.isArray(customers)) return index;
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    const key = listIdKey(customer.id);
    if (!key) continue;
    if (index.has(key)) continue;
    index.set(key, customer);
    // Keep the record's own id spelling working too (numeric ids
    // stay reachable by number, the plan-f pin), still one lookup.
    if (!index.has(customer.id)) index.set(customer.id, customer);
    if (/^-?\d+$/.test(key)) {
      const numeric = Number(key);
      if (Number.isSafeInteger(numeric) && !index.has(numeric)) index.set(numeric, customer);
    }
  }
  return index;
}

/**
 * Resolve one visible transaction row to its customer, bill and
 * payment using an index built by indexCustomers(). Returns
 * nulls for anything missing, mirroring the old `?.` chains in
 * renderTransactions(): a missing customer, bill or payment
 * never throws here, it just renders without receipt data.
 *
 * `customerIndex` may be any Map-like with a `.get(id)` method,
 * so tests can count lookups with a recording map and prove
 * that a page of N rows performs exactly N lookups, regardless
 * of roster size.
 */
export function resolveTransactionCustomer(transaction, customerIndex) {
  const customerKey = listIdKey(transaction?.customerId);
  let customer = null;
  if (customerKey) {
    // A damaged/hostile index whose get() throws resolves nulls,
    // mirroring the old ?. chains — a row never breaks the render.
    try {
      customer = customerIndex?.get(customerKey) ?? customerIndex?.get(transaction.customerId) ?? null;
    } catch { customer = null; }
  }
  const monthKey = listMonthKey(transaction?.month);
  const bills = Array.isArray(customer?.bills) ? customer.bills : [];
  const bill = monthKey ? (bills.find(row => row && listMonthKey(row.month) === monthKey) ?? null) : null;
  const paymentKey = listIdKey(transaction?.paymentId);
  const payments = Array.isArray(bill?.payments) ? bill.payments : [];
  const payment = paymentKey ? (payments.find(row => row && listIdKey(row.id) === paymentKey) ?? null) : null;
  return { customer, bill, payment };
}

/**
 * Resolve a whole visible page with one lookup per row. Returns
 * an array parallel to `visibleTransactions`, each entry the
 * result of resolveTransactionCustomer() for that row.
 */
export function resolveVisibleTransactions(visibleTransactions = [], customerIndex) {
  if (!Array.isArray(visibleTransactions)) return [];
  return visibleTransactions.map(tx => resolveTransactionCustomer(tx, customerIndex));
}
