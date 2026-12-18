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
function listIdKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return foldListDigits(value).trim();
}
function listMonthKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = foldListDigits(value).trim().replace(/\//g, '-');
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(text);
  return match ? `${match[1]}-${match[2]}` : text;
}

export function indexCustomers(customers = []) {
  const index = new Map();
  if (!Array.isArray(customers)) return index;
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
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
  const customer = customerKey ? (customerIndex?.get(customerKey) ?? customerIndex?.get(transaction.customerId) ?? null) : null;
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
