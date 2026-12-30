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
//
// Batch28 Dashboard (Chief, 2026-12-30): notebook ek sach se bahar
// tha — apna dash-only regex slash mahina/tareekh ghayab karta,
// 2026-02-30 December safhe par aa jata, voided/archived sirf
// ===true parha jata, copy receipt dugna gintii aur baghair-link
// negative total ghataata tha. Ab har pehchan canonical hai:
// core canonicalBillMonth/canonicalPaymentDate (slash/dot/Urdu
// digits wahi mahina/din, namumkin din bahar), payment-void-audit
// isVoidedPayment (kati satar, total bahar), core
// isArchivedCustomer tag, paymentCopyKey dedupe per customer,
// canonicalMoneyCents rakam ('1,000'/'۱۰۰۰' wahi 1000, na parhi
// jaye to satar bahar, NaN kabhi nahi). Baghair reversal-link
// negative kharab record hai, safhe se bahar; asal reversal
// labelled (isReversal + reversesPaymentId) net gintaa hai.
// Archived satar tag ke saath rehti aur gintii hai — notebook
// ledger ki tareekh hai, archived cash bhi asal wasooli thi.

import {
  canonicalBillMonth, canonicalPaymentDate, paymentCopyKey,
  isArchivedCustomer, canonicalMoneyCents
} from './core.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { reversalLinkOf } from './reversal-link.js';

function cleanText(value, cap = 100) {
  return String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, cap);
}

function moneyCents(value) {
  return canonicalMoneyCents(value);
}

function isAdvanceMark(payment) {
  const kind = cleanText(payment?.kind, 20).toLowerCase();
  const mark = payment?.isAdvance;
  return kind === 'advance' || mark === true || mark === 1
    || (typeof mark === 'string' && ['true', '1', 'yes'].includes(mark.trim().toLowerCase()));
}

// Ek satar notebook mein aati hai ya nahi, aur kis shakal mein:
// canonical tareekh + parhi jaane wali ghair-zero rakam lazmi;
// baghair-link negative bahar; asal reversal labelled net.
function notebookEntryShape(payment) {
  const date = canonicalPaymentDate(payment?.date);
  const cents = moneyCents(payment?.amount);
  if (!date || cents === null || cents === 0) return null;
  const link = cents < 0 ? reversalLinkOf(payment) : null;
  if (cents < 0 && !link) return null;
  return {
    date,
    cents,
    voided: isVoidedPayment(payment),
    isReversal: cents < 0,
    reversesPaymentId: link?.reversesPaymentId ?? ''
  };
}

// The month a payment belongs to in the notebook: the advance target
// month when the payment is an advance with a valid target, else the
// bill month it was recorded on. Damaged months fall back to the
// payment date's month so the entry is never lost.
export function notebookMonthOf(bill, payment) {
  // Advance target canonical hai — '2027/1' bhi January safha hai.
  const target = canonicalBillMonth(payment?.targetMonth);
  if (isAdvanceMark(payment) && target) return target;
  const billMonth = canonicalBillMonth(bill?.month);
  if (billMonth) return billMonth;
  const date = canonicalPaymentDate(payment?.date);
  return date ? date.slice(0, 7) : '';
}

export function isValidNotebookMonth(month) {
  return canonicalBillMonth(month) !== null;
}

// Build one month page. `query` optionally narrows by customer name,
// #ID, package or method (the totals then describe the filtered page
// and `filtered` says so, so a search never masquerades as the month
// total). Returns days newest first; entries inside a day keep
// recorded order with 1-based numbers.
export function buildNotebookPage(state, { month = '', query = '' } = {}) {
  const wantedMonth = canonicalBillMonth(month) ?? '';
  const q = cleanText(query, 80).toLocaleLowerCase();
  const byDate = new Map();
  let entryCount = 0;
  let totalCents = 0;
  let voidedCount = 0;
  let reversalCount = 0;
  let reversalCents = 0;
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  for (const customer of customers) {
    const seenCopyKeys = new Set();
    const bills = Array.isArray(customer?.bills) ? customer.bills : [];
    for (const bill of bills) {
      const payments = Array.isArray(bill?.payments) ? bill.payments : [];
      for (const payment of payments) {
        const shape = notebookEntryShape(payment);
        if (!shape) continue;
        const copyKey = paymentCopyKey(payment);
        if (copyKey) {
          const scopedKey = `${shape.voided ? 'voided' : 'live'}|${copyKey}`;
          if (seenCopyKeys.has(scopedKey)) continue;
          seenCopyKeys.add(scopedKey);
        }
        if (notebookMonthOf(bill, payment) !== wantedMonth) continue;
        const { date, cents } = shape;
        const entry = {
          paymentId: cleanText(payment?.id, 80),
          date,
          customerName: cleanText(customer?.name) || '—',
          customerNumber: Number.isSafeInteger(customer?.customerNumber) ? customer.customerNumber : null,
          archived: isArchivedCustomer(customer),
          packageSpeed: cleanText(customer?.packageSpeed, 40),
          packagePriceCents: moneyCents(customer?.monthlySellingAmount) ?? moneyCents(bill?.dueAmount),
          amountCents: cents,
          method: cleanText(payment?.method, 40),
          billMonth: canonicalBillMonth(bill?.month) ?? cleanText(bill?.month, 7),
          isAdvance: notebookMonthOf(bill, payment) !== (canonicalBillMonth(bill?.month) ?? ''),
          voided: shape.voided,
          isReversal: shape.isReversal,
          reversesPaymentId: shape.reversesPaymentId,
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
        else {
          dayCents += entry.amountCents;
          // Reversal nayi receipt nahi — gintee asal receipts ki,
          // reversal alag labelled gintee mein, total net hai.
          if (entry.isReversal) { reversalCount += 1; reversalCents += entry.amountCents; }
          else entryCount += 1;
        }
      });
      totalCents += dayCents;
      return { date, entries, totalCents: dayCents };
    });
  return {
    month: wantedMonth,
    days,
    entryCount,
    voidedCount,
    reversalCount,
    reversalCents,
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
    const seenCopyKeys = new Set();
    for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
      for (const payment of Array.isArray(bill?.payments) ? bill.payments : []) {
        const month = notebookMonthOf(bill, payment);
        const shape = notebookEntryShape(payment);
        if (!month || !shape) continue;
        const copyKey = paymentCopyKey(payment);
        if (copyKey) {
          const scopedKey = `${shape.voided ? 'voided' : 'live'}|${copyKey}`;
          if (seenCopyKeys.has(scopedKey)) continue;
          seenCopyKeys.add(scopedKey);
        }
        months.add(month);
      }
    }
  }
  return [...months].sort((a, b) => b.localeCompare(a));
}
