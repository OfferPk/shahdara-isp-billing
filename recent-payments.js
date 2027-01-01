/**
 * recent-payments.js — Owner feature (2026-10-29): Dashboard "Recent
 * Payments" card.
 *
 * The owner asked for a Recent Payments option on the Dashboard showing
 * the LAST 5 users who paid: receipt reference (bold), customer name ·
 * payment method underneath, and the amount right-aligned, with an
 * "All →" link to the Transactions view.
 *
 * This module is a PURE builder: it reads the ledger and returns row
 * models. It writes nothing, mutates nothing, and adds no storage keys.
 *
 * Rules (pinned by tests/recent-payments.test.js):
 *   1. Payments are collected across ALL customers and bills, including
 *      archived customers — a payment received is received, and the
 *      Transactions view counts it too.
 *   2. Voided payments (SISP-34, payment.voided === true) are EXCLUDED —
 *      the app-wide rule is that voided payments are skipped everywhere.
 *   3. Ordering is by the payment record's own `date` (YYYY-MM-DD),
 *      newest first.
 *   4. Payments with a missing or malformed date cannot be ranked and
 *      are skipped (never guessed).
 *   5. `receiptRef` is the reference the record itself carries —
 *      payment.receiptNumber, else payment.permanentReceiptNumber, else
 *      ''. NO reference is ever generated here: inventing an RCP/REC
 *      number for a payment that has none would fabricate ledger data.
 *      The renderer falls back to the payment's readable date instead.
 *   6. SISP-174 — same-date tie-break by ENTRY time when the record
 *      carries one: SISP-146 stamps `recordedAt` (ISO string) in
 *      core.addPayment at the moment a payment is entered; payments
 *      recorded before that carry no stamp. Within one date, stamped
 *      payments rank by recordedAt, newest entry first; a payment with
 *      no stamp ranks below the stamped ones of the same date (its
 *      entry time is unknown, and stamps only exist for payments
 *      entered after the stamp shipped). Unstamped payments keep the
 *      traversal rule among themselves: the payment recorded later in
 *      the ledger (later customer / bill / payments array position) is
 *      treated as the more recent one. When NO payment carries a stamp
 *      (the whole pre-SISP-146 ledger) the ordering is exactly the old
 *      date + traversal rule — the default list is unchanged.
 *   7. SISP-174 — filter pills DERIVE from the payments themselves,
 *      never from a hardcoded shop or method list: a payment collected
 *      at a shop (resolveShopCollector over method/paidBy — the same
 *      derivation shop-settlement uses) belongs to that shop's pill;
 *      any other payment belongs to its recorded method's pill. A pill
 *      exists only when at least one ledger payment matches it.
 *   8. SISP-174 — pool: the card builds a wider pool
 *      (RECENT_PAYMENTS_FILTER_POOL) so a selected filter can reach
 *      matching payments beyond the global top 5, then shows the
 *      newest RECENT_PAYMENTS_LIMIT matches. With no filter selected,
 *      the visible rows are the pool's first RECENT_PAYMENTS_LIMIT —
 *      identical to buildRecentPayments(state) with the default limit.
 *   9. Batch20 Dashboard — pill counts, the All count, and the
 *      "Showing 3 of N" denominator count the WHOLE ledger (every
 *      eligible payment, same voided/date/amount/dedup rules), not
 *      the 25-row pool: "All 25" beside a ledger of hundreds read as
 *      the ledger size. Only the ROWS stay capped at the 25 pool —
 *      a pill whose newest match sits outside the pool shows its
 *      true ledger count with zero recent rows, and the showing
 *      note states that plainly (0 of N).
 *
 * Tests use synthetic data only.
 */

import { isVoidedPayment } from './payment-void-audit.js';
import { resolveShopCollector } from './shop-settlement.js';

export const RECENT_PAYMENTS_LIMIT = 5;
export const RECENT_PAYMENTS_FILTER_POOL = 25;
export const RECENT_PAYMENTS_ALL_FILTER = 'all';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function foldDigits(value) {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669]/g,
    (ch) => String(ch.charCodeAt(0) % 16));
}

function text(value) {
  if (typeof value !== 'string') return '';
  return foldDigits(value.normalize('NFKC'))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE0E\uFE0F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// A placeholder copied from a chat or a sheet ('null', '(n/a)', '-')
// is nobody and nothing: it must never open a form, name a row, or
// stand as a receipt, a method, or a behaviour note.
function isPlaceholder(clean) {
  return /^[\[(]?\s*(null|undefined|n\/a|na|none|nil|-+|—)\s*[\])]?$/i.test(clean);
}

function cleanField(value) {
  const clean = text(value);
  return isPlaceholder(clean) ? '' : clean;
}

// One damaged getter must never take the whole card down, and money
// fields are read separately from the rest (lesson of the channel
// batch): a throwing amount skips only its own row, a throwing name
// leaves only that name empty.
function safeRead(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}

// A payment date pasted as 2026/10/05 or as an ISO datetime still
// names its day; a calendar-impossible day is still refused.
function paymentDateOf(value) {
  const clean = text(value).replace(/\//g, '-');
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(clean);
  return match && validDate(match[1]) ? match[1] : '';
}

// Shape alone is not a date: 2026-02-31 must not rank as newest.
function validDate(value) {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

// A received payment is a positive figure. Booleans, blanks, arrays,
// negatives and zero are damaged records, never a Rs 0/1 row; an
// Urdu-digit string amount is read as the figure it names.
function strictAmount(value) {
  let amount = Number.NaN;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string' && text(value)) {
    // A figure copied from a sheet or a chat: grouped thousands, a
    // currency word, and the Arabic decimal separator all name the
    // same rupees. Exponent, hex, and Infinity spellings name no
    // received payment and stay refused.
    const clean = text(value)
      .replace(/\u066B/g, '.')
      .replace(/\u066C/g, '')
      .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '')
      .replace(/\s*(?:rs\.?|pkr|روپے)$/i, '')
      .replace(/^(\d[\d,]*)(\.\d+)?$/, (whole, wholePart, fraction) =>
        wholePart.replace(/,/g, '') + (fraction ?? ''));
    amount = /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : Number.NaN;
  }
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100) / 100;
}

const CANONICAL_METHODS = new Map([
  ['cash', 'Cash'], ['jazzcash', 'JazzCash'], ['jazz cash', 'JazzCash'],
  ['easypaisa', 'Easypaisa'], ['easy paisa', 'Easypaisa'],
  ['nayapay', 'NayaPay'], ['naya pay', 'NayaPay'],
  ['bank transfer', 'Bank Transfer'], ['raast', 'Raast'],
  ['نقد', 'Cash'], ['کیش', 'Cash'],
  ['ایزی پیسہ', 'Easypaisa'], ['ایزی پیسا', 'Easypaisa'],
  ['جاز کیش', 'JazzCash'], ['جازکیش', 'JazzCash'],
  ['بینک ٹرانسفر', 'Bank Transfer'], ['راست', 'Raast'],
  ['نیا پے', 'NayaPay'],
]);

function canonicalMethod(value) {
  const clean = cleanField(value);
  // Separator and trailing-punctuation spellings (EASY-PAISA.) are
  // the same wallet; an unknown method keeps its recorded words
  // untouched, so a shop method string still derives its shop.
  const key = clean.toLowerCase().replace(/[-_.]+/g, ' ').replace(/\s+/g, ' ').trim();
  return CANONICAL_METHODS.get(key) ?? CANONICAL_METHODS.get(clean.toLowerCase()) ?? clean;
}

function idText(value) {
  if (typeof value === 'string') return text(value);
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  return '';
}

function customerNumberOf(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  const clean = text(value);
  if (!/^\d+$/.test(clean)) return null;
  const number = Number(clean);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

// A stored receipt reference may be a plain legacy number; a
// placeholder reference is no reference and falls through.
function receiptText(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  return cleanField(value);
}

/**
 * Entry-time of a payment in epoch ms, from the SISP-146 `recordedAt`
 * stamp (ISO string; a finite number is also accepted). Returns null
 * when the record carries no usable stamp — nothing is ever invented.
 */
function recordedAtMsOf(payment) {
  const raw = safeRead(payment, 'recordedAt');
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    // A legacy epoch-seconds stamp names the same entry moment as
    // the millisecond stamp core writes today.
    return raw < 1e11 ? raw * 1000 : raw;
  }
  // Only the ISO stamp core writes (a space for the T still names
  // the same stamp); a loose date string is no stamp.
  if (typeof raw === 'string') {
    const clean = foldDigits(raw.trim());
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(clean)) {
      const ms = Date.parse(clean.replace(' ', 'T'));
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
  }
  return null;
}

/**
 * Filter-pill key for one row: shop payments group under their derived
 * shop, everything else under its recorded method. A row with neither
 * a shop nor a method gets 'method:' and simply never grows a pill
 * (it still shows under "All").
 */
function filterKeyOf(shop, method) {
  return shop ? `shop:${shop}` : `method:${method}`;
}

/**
 * Build the most recent payment rows for the Dashboard card.
 *
 * @param {object} state - the app ledger state ({ customers: [...] }).
 * @param {number} [limit] - max rows to return (default 5).
 * @returns {Array<{customerId, customerNumber, customerName, paymentId,
 *   month, date, amount, method, paidBy, receiptRef, recordedAtMs,
 *   shop, filterKey}>} newest first.
 */
export function buildRecentPayments(state, limit = RECENT_PAYMENTS_LIMIT) {
  const rawCustomers = safeRead(state, 'customers');
  const customers = Array.isArray(rawCustomers) ? rawCustomers : [];
  const cap = Number.isSafeInteger(limit) && limit > 0 ? limit : RECENT_PAYMENTS_LIMIT;
  const ranked = [];
  let sequence = 0;
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
    const rawBills = safeRead(customer, 'bills');
    for (const bill of (Array.isArray(rawBills) ? rawBills : [])) {
      if (!bill || typeof bill !== 'object') continue;
      const rawPayments = safeRead(bill, 'payments');
      for (const payment of (Array.isArray(rawPayments) ? rawPayments : [])) {
        sequence += 1;
        if (!payment || typeof payment !== 'object') continue;
        let voided = true;
        try { voided = isVoidedPayment(payment); } catch { voided = true; }
        if (voided) continue;
        const date = paymentDateOf(safeRead(payment, 'date'));
        if (!date) continue;
        const amount = strictAmount(safeRead(payment, 'amount'));
        if (amount === null) continue;
        const method = canonicalMethod(safeRead(payment, 'method'));
        const paidBy = cleanField(safeRead(payment, 'paidBy'));
        const shop = resolveShopCollector(method, paidBy);
        const month = text(safeRead(bill, 'month'));
        ranked.push({
          customerId: idText(safeRead(customer, 'id')),
          customerNumber: customerNumberOf(safeRead(customer, 'customerNumber')),
          customerName: cleanField(safeRead(customer, 'name')),
          paymentId: idText(safeRead(payment, 'id')),
          month: MONTH_RE.test(month) && Number(month.slice(0, 4)) >= 1 ? month : '',
          date,
          amount,
          method,
          paidBy,
          receiptRef: receiptText(safeRead(payment, 'receiptNumber'))
            || receiptText(safeRead(payment, 'permanentReceiptNumber')),
          recordedAtMs: recordedAtMsOf(payment),
          shop,
          filterKey: filterKeyOf(shop, method),
          sequence
        });
      }
    }
  }
  // The same payment record copied twice is one received payment;
  // the later ledger position is the surviving copy.
  const byPaymentId = new Map();
  const deduped = [];
  for (const row of ranked) {
    if (!row.paymentId) { deduped.push(row); continue; }
    const prior = byPaymentId.get(row.paymentId);
    if (prior) deduped[deduped.indexOf(prior)] = row;
    else deduped.push(row);
    byPaymentId.set(row.paymentId, row);
  }
  ranked.length = 0;
  ranked.push(...deduped);
  ranked.sort((a, b) =>
    b.date.localeCompare(a.date) ||
    (b.recordedAtMs ?? -1) - (a.recordedAtMs ?? -1) ||
    b.sequence - a.sequence);
  return ranked.slice(0, cap).map(({ sequence: _sequence, ...row }) => row);
}

/**
 * Derive the filter pills for a pool of recent-payment rows (rule 7).
 * Pills come back in first-appearance order (newest match first), each
 * with the count of matching rows in the SAME pool the pills were
 * derived from. The "All" pill is the renderer's own — it is not part
 * of this list.
 *
 * @param {Array} rows - rows from buildRecentPayments (any limit).
 * @returns {Array<{key, label, count}>}
 */
// One pill per shop or method however the key was capitalised; a
// key with nothing after its colon grows no pill at all.
function canonicalFilterKey(value) {
  const match = /^(shop|method):\s*(.*)$/i.exec(text(value));
  if (!match) return '';
  const rest = match[1].toLowerCase() === 'method'
    ? canonicalMethod(match[2]) : cleanField(match[2]);
  return rest ? `${match[1].toLowerCase()}:${rest}` : '';
}

export function buildRecentPaymentPills(rows) {
  const pills = [];
  const byKey = new Map();
  for (const row of (Array.isArray(rows) ? rows : [])) {
    if (!row || typeof row !== 'object') continue;
    const key = canonicalFilterKey(safeRead(row, 'filterKey'));
    if (!key) continue;
    let pill = byKey.get(key);
    if (!pill) {
      pill = {
        key,
        label: cleanField(safeRead(row, 'shop')) || canonicalMethod(safeRead(row, 'method'))
          || key.slice(key.indexOf(':') + 1),
        count: 0,
      };
      byKey.set(key, pill);
      pills.push(pill);
    }
    pill.count += 1;
  }
  return pills;
}

/**
 * Apply a filter-pill selection to a pool of recent-payment rows.
 * 'all' (or an empty/unknown selection shape) returns the pool's first
 * `limit` rows untouched — the card's default view. Any other key
 * keeps only the rows whose filterKey matches, newest first, capped
 * at `limit`. Figures are never recomputed: rows pass through as-is.
 *
 * @param {Array} rows - rows from buildRecentPayments (the pool).
 * @param {string} filterKey - RECENT_PAYMENTS_ALL_FILTER or a pill key.
 * @param {number} [limit] - max rows to return (default 5).
 */
/**
 * Batch20 Dashboard: everything the card renders, in one ledger pass.
 * `pool` is the newest RECENT_PAYMENTS_FILTER_POOL rows (the row cap,
 * unchanged); `total` and `pills` count the whole ledger (rule 9).
 * buildRecentPayments already ranks every eligible payment before
 * slicing, so the full count costs no extra traversal.
 *
 * @returns {{pool: Array, total: number, pills: Array<{key,label,count}>}}
 */
export function buildRecentPaymentsCard(state) {
  const ledgerRows = buildRecentPayments(state, Number.MAX_SAFE_INTEGER);
  return {
    pool: ledgerRows.slice(0, RECENT_PAYMENTS_FILTER_POOL),
    total: ledgerRows.length,
    pills: buildRecentPaymentPills(ledgerRows)
  };
}

export function filterRecentPayments(rows, filterKey, limit = RECENT_PAYMENTS_LIMIT) {
  const list = Array.isArray(rows) ? rows : [];
  const cap = Number.isSafeInteger(limit) && limit > 0 ? limit : RECENT_PAYMENTS_LIMIT;
  const rawKey = text(filterKey);
  if (!rawKey || rawKey.toLowerCase() === RECENT_PAYMENTS_ALL_FILTER) {
    return list.slice(0, cap);
  }
  const key = canonicalFilterKey(rawKey);
  if (!key) return list.slice(0, cap);
  return list.filter(row => row
    && canonicalFilterKey(safeRead(row, 'filterKey')) === key).slice(0, cap);
}

/**
 * Chief 2027-01-01: Haaliya Adaigiyan insights — month filter
 * (pichlay 3 saal), channel (shop / JazzCash / Easypaisa / Cash...)
 * ki mahina kul raqam, kitnay bandon ne wahan bill jama karaya,
 * kul collection mein percentage (raqam + banday dono), pichlay
 * mahine se muqabla, aur candles jaisi 6-mahina bar satar.
 * Mahina payment ki tareekh ka mahina hai (collection mahina),
 * bill mahina nahi. Voided/dedup wohi buildRecentPayments qaiday.
 * Hassan/Balla ek hi shop hai — resolveShopCollector dono purani
 * shaklon ko "Hassan Shop" par lata hai, koi payment ghayab nahi.
 */
const monthShift = (month, delta) => {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
};
const pctOf = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const customerKeyOf = (row) => row.customerId || (row.customerNumber ? `#${row.customerNumber}` : row.customerName);

export function buildRecentPaymentsInsights(state, { month = '', filterKey = RECENT_PAYMENTS_ALL_FILTER, currentMonth = '' } = {}) {
  const rows = buildRecentPayments(state, Number.MAX_SAFE_INTEGER);
  const latestMonth = rows.length ? rows[0].date.slice(0, 7) : '';
  const anchor = MONTH_RE.test(currentMonth) ? currentMonth : (latestMonth || '2000-01');
  // Pichlay 3 saal: 36 mahinay anchor se peechay, naye se purana.
  const monthOptions = Array.from({ length: 36 }, (_, i) => monthShift(anchor, -i));
  const selectedMonth = MONTH_RE.test(month) ? month : anchor;
  const key = !filterKey || String(filterKey).toLowerCase() === RECENT_PAYMENTS_ALL_FILTER
    ? RECENT_PAYMENTS_ALL_FILTER : canonicalFilterKey(filterKey);
  const inMonth = (row, m) => row.date.slice(0, 7) === m;
  const matches = (row) => key === RECENT_PAYMENTS_ALL_FILTER
    || canonicalFilterKey(row.filterKey) === key;
  const summarise = (list) => ({
    amount: Math.round(list.reduce((sum, row) => sum + row.amount, 0) * 100) / 100,
    count: list.length,
    customers: new Set(list.map(customerKeyOf).filter(Boolean)).size
  });
  const monthRows = rows.filter((row) => inMonth(row, selectedMonth));
  const selectedRows = monthRows.filter(matches);
  const monthTotal = summarise(monthRows);
  const selected = summarise(selectedRows);
  const prevMonth = monthShift(selectedMonth, -1);
  const prev = summarise(rows.filter((row) => inMonth(row, prevMonth) && matches(row)));
  // Channel share: is mahine har shop/method ki raqam + banday %.
  const byChannel = new Map();
  for (const row of monthRows) {
    const rowKey = canonicalFilterKey(row.filterKey);
    if (!rowKey) continue;
    if (!byChannel.has(rowKey)) {
      byChannel.set(rowKey, { key: rowKey, label: row.shop || row.method, rows: [] });
    }
    byChannel.get(rowKey).rows.push(row);
  }
  const channels = [...byChannel.values()].map((channel) => {
    const sum = summarise(channel.rows);
    return {
      key: channel.key, label: channel.label, ...sum,
      amountPct: pctOf(sum.amount, monthTotal.amount),
      customerPct: pctOf(sum.customers, monthTotal.customers)
    };
  }).sort((a, b) => b.amount - a.amount || b.count - a.count);
  // Candles: muntakhib channel ke pichlay 6 mahinay, selected aakhir mein.
  const candleMonths = Array.from({ length: 6 }, (_, i) => monthShift(selectedMonth, i - 5));
  const candleSums = candleMonths.map((m) => ({
    month: m, ...summarise(rows.filter((row) => inMonth(row, m) && matches(row)))
  }));
  const candleMax = Math.max(0, ...candleSums.map((c) => c.amount));
  const candles = candleSums.map((c) => ({
    ...c, heightPct: candleMax > 0 ? Math.max(c.amount > 0 ? 6 : 0, Math.round((c.amount / candleMax) * 100)) : 0
  }));
  return {
    monthOptions,
    selectedMonth,
    prevMonth,
    filterKey: key,
    label: key === RECENT_PAYMENTS_ALL_FILTER ? '' : (channels.find((c) => c.key === key)?.label
      || rows.find((row) => canonicalFilterKey(row.filterKey) === key)?.shop
      || rows.find((row) => canonicalFilterKey(row.filterKey) === key)?.method || ''),
    selectedRows,
    selected: {
      ...selected,
      amountPct: pctOf(selected.amount, monthTotal.amount),
      customerPct: pctOf(selected.customers, monthTotal.customers)
    },
    monthTotal,
    prev: {
      ...prev,
      deltaPct: prev.amount > 0 ? Math.round(((selected.amount - prev.amount) / prev.amount) * 1000) / 10 : null
    },
    channels,
    candles
  };
}
