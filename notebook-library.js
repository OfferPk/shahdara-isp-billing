// Notebook Library (Chief order 2026-12-28): a read-only, month-wise
// notebook page derived from the existing payment ledger. No new
// storage: every recorded payment (old and new) appears automatically
// and the page refreshes with each render. The notebook month is the
// month stamped on the payment — an advance payment targeted at
// January sits on the January page even when the cash arrived in
// December; a normal payment sits on its bill month. Entries are
// grouped by the actual payment date, numbered 1, 2, 3… within the
// day in recorded order, with a day total and a month total. Voided
// entries stay visible struck through (like a crossed-out notebook
// line) but never count in any total.

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function cleanText(value, cap = 100) {
  return String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, cap);
}

function moneyCents(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

// The month a payment belongs to in the notebook: the advance target
// month when the payment is an advance with a valid target, else the
// bill month it was recorded on. Damaged months fall back to the
// payment date's month so the entry is never lost.
export function notebookMonthOf(bill, payment) {
  const target = cleanText(payment?.targetMonth, 7);
  const kind = cleanText(payment?.kind, 20).toLowerCase();
  if ((kind === 'advance' || payment?.isAdvance === true) && MONTH_RE.test(target)) return target;
  const billMonth = cleanText(bill?.month, 7);
  if (MONTH_RE.test(billMonth)) return billMonth;
  const date = cleanText(payment?.date, 10);
  return DATE_RE.test(date) ? date.slice(0, 7) : '';
}

export function isValidNotebookMonth(month) {
  return MONTH_RE.test(String(month ?? ''));
}

// Build one month page. `query` optionally narrows by customer name,
// #ID, package or method (the totals then describe the filtered page
// and `filtered` says so, so a search never masquerades as the month
// total). Returns days newest first; entries inside a day keep
// recorded order with 1-based numbers.
export function buildNotebookPage(state, { month = '', query = '' } = {}) {
  const wantedMonth = isValidNotebookMonth(month) ? month : '';
  const q = cleanText(query, 80).toLocaleLowerCase();
  const byDate = new Map();
  let entryCount = 0;
  let totalCents = 0;
  let voidedCount = 0;
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  for (const customer of customers) {
    const bills = Array.isArray(customer?.bills) ? customer.bills : [];
    for (const bill of bills) {
      const payments = Array.isArray(bill?.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (notebookMonthOf(bill, payment) !== wantedMonth) continue;
        const date = cleanText(payment?.date, 10);
        const cents = moneyCents(payment?.amount);
        if (!DATE_RE.test(date) || cents === null || cents === 0) continue;
        const entry = {
          paymentId: cleanText(payment?.id, 80),
          date,
          customerName: cleanText(customer?.name) || '—',
          customerNumber: Number.isSafeInteger(customer?.customerNumber) ? customer.customerNumber : null,
          archived: customer?.archived === true,
          packageSpeed: cleanText(customer?.packageSpeed, 40),
          packagePriceCents: moneyCents(customer?.monthlySellingAmount) ?? moneyCents(bill?.dueAmount),
          amountCents: cents,
          method: cleanText(payment?.method, 40),
          billMonth: cleanText(bill?.month, 7),
          isAdvance: notebookMonthOf(bill, payment) !== cleanText(bill?.month, 7),
          voided: payment?.voided === true,
          recordedAt: cleanText(payment?.recordedAt, 64),
        };
        if (q) {
          const haystack = `${entry.customerName} #${entry.customerNumber ?? ''} ${entry.packageSpeed} ${entry.method}`.toLocaleLowerCase();
          if (!haystack.includes(q)) continue;
        }
        if (!byDate.has(date)) byDate.set(date, []);
        byDate.get(date).push(entry);
      }
    }
  }
  const days = [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, entries]) => {
      entries.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.paymentId.localeCompare(b.paymentId));
      let dayCents = 0;
      entries.forEach((entry, index) => {
        entry.number = index + 1;
        if (entry.voided) voidedCount += 1;
        else { dayCents += entry.amountCents; entryCount += 1; }
      });
      totalCents += dayCents;
      return { date, entries, totalCents: dayCents };
    });
  return {
    month: wantedMonth,
    days,
    entryCount,
    voidedCount,
    totalCents,
    filtered: q.length > 0,
  };
}

// Every month that has at least one notebook entry, newest first —
// the month picker options, so December/January/February pages are
// one tap apart and empty months never clutter the list.
export function notebookMonths(state) {
  const months = new Set();
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  for (const customer of customers) {
    for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
      for (const payment of Array.isArray(bill?.payments) ? bill.payments : []) {
        const month = notebookMonthOf(bill, payment);
        const cents = moneyCents(payment?.amount);
        if (month && DATE_RE.test(cleanText(payment?.date, 10)) && cents !== null && cents !== 0) months.add(month);
      }
    }
  }
  return [...months].sort((a, b) => b.localeCompare(a));
}
