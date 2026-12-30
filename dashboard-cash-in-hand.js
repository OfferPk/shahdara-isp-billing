/*
 * Dashboard cash in hand now — one plain figure on the billing
 * dashboard, so the owner sees at any moment, in rupees, how
 * much cash collected is still sitting with the collector until
 * handover, and how many payments that cash came from.
 *
 * The figure is composed from the records the app already keeps
 * — nothing here edits a bill, a payment, or a customer. Cash
 * receipts are read in one pass over the ledger, applying the
 * daily closing summary's own cash rule verbatim: a voided receipt is history, never collected
 * cash; a payment counts on
 * its recorded date, in full, and only with a positive amount;
 * a payment with no method recorded reads as cash, exactly as
 * the closing register reads it. Batch23 (Chief, 2026-12-29):
 * archived customer ki cash bhi handover tak haath mein rehti hai
 * (Today collection usay gintaa hai, ye figure ghayab nahi karega),
 * aur handover sirf tareekh nahi band karta — collector aur rakam
 * ghata hai: named collector ka countedCash sirf usi ke paidBy/
 * collector/shop match wali receipts se ghata hai, expected se
 * zyada wasooli (handover ke baad ki receipt) baqaya rehti hai,
 * kami (counted < expected) bhi baqaya rehti hai, aur sirf
 * All Physical Cash / General Till poori tareekh ki cash se
 * ghata sakta hai. Cash collected after the dashboard's
 * own day is not in hand yet, so dates after that day never
 * count. A day with no cash in hand shows zero, never a blank.
 * All money is PKR only, never converted to any other currency.
 * The caller owns the clock — the reference date is a required
 * parameter — and passes the record store the handovers were
 * saved in, so this module reads no store, clock, or page
 * itself.
 */

import { getDailyCashHandovers, formatDateYmd, isPhysicalCashMethod, resolveCollectorName, resolveShopLocation, ARCHIVED_CASH_POLICY } from './dashboard-daily-closing.js';
import { formatPKR, canonicalPaymentDate, paymentCopyKey, isArchivedCustomer } from './core.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { t, getAppLanguage } from './nav-language.js';
import { reversalLinkOf } from './reversal-link.js';

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0xFF10 ? code - 0xFF10 : code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Batch28: tareekh core canonicalPaymentDate se — '2026/12/30'
// wali cash pehle khaali parh kar haath ki rakam se ghayab ho
// jaati thi jabke KPI usay gintaa tha. Namumkin din '' hai.
function validDateYmd(value) {
  return canonicalPaymentDate(value) ?? '';
}

// Receipt amount (PKR) -> integer cents, or null when the figure
// is not a plain positive amount (boolean/hex/array/negative/
// overflow never subtract from or inflate the cash in hand).
function receiptCents(amount) {
  let text;
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return null;
    text = String(amount);
  } else if (typeof amount === 'string') {
    text = foldDigits(amount.trim());
  } else return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const frac = match[2] ?? '';
  let cents = BigInt(match[1]) * 100n + BigInt((frac + '00').slice(0, 2));
  if (frac.length > 2 && frac[2] >= '5') cents += 1n;
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}


// Batch10 Dashboard: single-pass cash buckets. The helpers below
// copy the daily closing register's guards exactly (strict money,
// true-mark spelling, placeholder labels, record-id key) so the
// figure never drifts from the register it mirrors; the oracle
// test freezes the old per-date composition and compares whole
// summaries on seeded pattern-fake ledgers.
function foldDigitText(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10));
}
function strictMoneyValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigitText(value.trim()).replace(/[,٬]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
// Batch24: asal reversal ki negative rakam (link ke saath) —
// baghair link negative kharab record hai, pool se kuch nahi ghatata.
function signedMoneyValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigitText(value.trim()).replace(/[,٬]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
function receiptSignedAmount(payment) {
  const link = reversalLinkOf(payment);
  const amount = link ? signedMoneyValue(payment?.amount) : strictMoneyValue(payment?.amount);
  if (amount === null || amount === 0) return null;
  if (amount < 0 && !link) return null;
  return { amount, isReversal: amount < 0, reversesPaymentId: link?.reversesPaymentId ?? '' };
}
// Batch28: purani isTrueMarkValue (sirf true/1/'true') khatam —
// voided:'yes' wali cash haath mein gin jaati thi (3500 banam
// KPI 3000). Ab isVoidedPayment tamam shaklein bahar rakhta hai.
function cleanLabelValue(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const key = cleaned.toLowerCase();
  if (['', 'n/a', 'na', 'not set', 'not-set', 'notset', '-', '--', 'none', 'null', 'undefined'].includes(key)) return '';
  return cleaned;
}
function recordIdKey(value) {
  if (typeof value === 'string' && cleanLabelValue(value)) return `s:${value.trim()}`;
  if (typeof value === 'number' && Number.isFinite(value)) return `n:${value}`;
  return '';
}
function isRecordValue(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// One bucket per payment date, receipts in ledger order. Customer
// receipts first; the legacy billing list fills only a date with
// no valid customer receipt at all (the register's fallback).
// Batch28: copy dedupe core paymentCopyKey par hai (id|rakam|
// canonical tareekh, per customer) — sirf-id dedupe wahi id alag
// rakam wali asal adaigi (1000+500) aur doosray customer ki wahi
// id wali receipt kha jata tha; copy receipt ek dafa, asal
// adaigiyan sab gintii hain, KPI wala ek sach.
function cashBucketsByDate(safeState) {
  const buckets = new Map();
  const bucketFor = (date) => {
    let bucket = buckets.get(date);
    if (!bucket) { bucket = { seen: new Set(), receipts: [] }; buckets.set(date, bucket); }
    return bucket;
  };
  const addReceipt = (date, payKey, amount, method, paidBy, extra = {}) => {
    const bucket = bucketFor(date);
    if (payKey && bucket.seen.has(payKey)) return;
    if (payKey) bucket.seen.add(payKey);
    // Batch23: receipt ki collector pehchan saath rehti hai —
    // paidBy, us se bana collector naam, aur shop naam — wahi
    // teen match jo calculateCollectorCashExpected istemal karta hai.
    bucket.receipts.push({
      amount,
      archived: extra.archived === true,
      paymentId: extra.paymentId ?? '',
      isReversal: extra.isReversal === true,
      reversesPaymentId: extra.reversesPaymentId ?? '',
      isCash: isPhysicalCashMethod(method),
      paidBy: cleanLabelValue(paidBy),
      collectorName: resolveCollectorName(method, paidBy),
      shopName: resolveShopLocation(method, paidBy),
    });
  };
  asArray(safeState.customers).forEach((customer, customerIndex) => {
    // ARCHIVED_CASH_POLICY.cashInHand = 'included': archived
    // customer ki cash ghayab nahi hoti — woh handover tak
    // collector ke haath mein hai (receipt par archived tag hai).
    if (!isRecordValue(customer)) return;
    const archived = ARCHIVED_CASH_POLICY.cashInHand === 'included'
      && isArchivedCustomer(customer);
    // Scope customer satar hai (KPI ki tarah per customer row):
    // doosray customer ki wahi id/rakam/tareekh wali receipt
    // asal adaigi hai, copy nahi.
    const customerScope = `row:${customerIndex}`;
    for (const bill of asArray(customer.bills)) {
      if (!isRecordValue(bill)) continue;
      for (const payment of asArray(bill.payments)) {
        if (!isRecordValue(payment) || isVoidedPayment(payment)) continue;
        const date = validDateYmd(payment.date);
        if (!date) continue;
        const signed = receiptSignedAmount(payment);
        if (!signed) continue;
        const copyKey = paymentCopyKey(payment);
        addReceipt(date, copyKey ? `${customerScope}|${copyKey}` : '', signed.amount,
          cleanLabelValue(payment.method) || 'Cash', payment.paidBy,
          { archived, paymentId: String(payment.id ?? ''), isReversal: signed.isReversal, reversesPaymentId: signed.reversesPaymentId });
      }
    }
  });
  const customerReceiptDates = new Set(
    [...buckets.entries()].filter(([, bucket]) => bucket.receipts.some((r) => r.amount > 0)).map(([date]) => date),
  );
  for (const entry of asArray(safeState.billing)) {
    if (!isRecordValue(entry)) continue;
    const payments = Array.isArray(entry.payments)
      ? entry.payments
      : (entry.amount && entry.date ? [entry] : []);
    for (const payment of payments) {
      if (!isRecordValue(payment) || isVoidedPayment(payment)) continue;
      const date = validDateYmd(payment.date);
      if (!date) continue;
      // The register reads billing only on a date with no valid
      // customer receipt; a digital receipt blocks it too.
      if (customerReceiptDates.has(date)) continue;
      const signed = receiptSignedAmount(payment);
      if (!signed) continue;
      const amount = signed.amount;
      const method = cleanLabelValue(payment.method) || cleanLabelValue(payment.paymentMethod)
        || cleanLabelValue(entry.paymentMethod) || 'Cash';
      const paidBy = cleanLabelValue(payment.paidBy) || cleanLabelValue(payment.collector)
        || cleanLabelValue(payment.collectorName) || cleanLabelValue(entry.collectorName);
      const copyKey = paymentCopyKey({ ...payment, id: payment.id || entry.id });
      addReceipt(date, copyKey ? `${entry.customerId || entry.id || ''}|${copyKey}` : '', amount, method, paidBy,
        { paymentId: String(payment.id || entry.id || ''), isReversal: signed.isReversal, reversesPaymentId: signed.reversesPaymentId });
    }
  }
  return buckets;
}

function safeCount(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function safeAmountCents(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

// Every distinct payment date in the state, in order — the
// customer bills first, then the legacy billing list the daily
// closing summary itself falls back to, so no date the summary
// would count is ever missed.
const asArray = (value) => (Array.isArray(value) ? value : []);

// A shallow copy with every payment date folded to a valid
// YYYY-MM-DD (or ''), so the closing summary — which matches the
// recorded date string exactly — sees Urdu-digit dates too, and
// damaged non-array containers read as empty instead of throwing.
// The caller's state is never mutated.
function normalizedState(state) {
  const fixPayment = (payment) => (payment && typeof payment === 'object'
    ? { ...payment, date: validDateYmd(payment.date) }
    : payment);
  return {
    ...(state && typeof state === 'object' ? state : {}),
    customers: asArray(state?.customers).map((customer) => (customer && typeof customer === 'object'
      ? {
        ...customer,
        bills: asArray(customer.bills).map((bill) => (bill && typeof bill === 'object'
          ? { ...bill, payments: asArray(bill.payments).map(fixPayment) }
          : bill)),
      }
      : customer)),
    billing: asArray(state?.billing).map((entry) => (entry && typeof entry === 'object'
      ? {
        ...entry,
        date: validDateYmd(entry.date),
        payments: Array.isArray(entry.payments) ? entry.payments.map(fixPayment) : entry.payments,
      }
      : entry)),
  };
}


const ALL_TILL_NAMES = new Set([
  '', 'all', 'all physical cash / general till', 'all physical cash', 'general till',
]);
const collectorKeyOf = (value) => cleanLabelValue(value).toLowerCase();
// Ek handover kitni cash ghata sakta hai, cents mein. countedCash
// asal di hui rakam hai; woh na likha ho to expectedCash; dono na
// hon to purana date-only record apnay dairay ki poori cash band
// karta hai (Infinity, receipt par had lagti hai). Likha hua magar
// kharab counted (negative/kachra) kuch nahi ghata — kharab record
// cash ghayab nahi kar sakta.
function handoverCreditCents(handover) {
  const absent = (value) => value === null || value === undefined
    || (typeof value === 'string' && !value.trim());
  if (!absent(handover?.countedCash)) {
    const counted = strictMoneyValue(handover.countedCash);
    return counted === null ? 0 : Math.round(counted * 100);
  }
  if (!absent(handover?.expectedCash)) {
    const expected = strictMoneyValue(handover.expectedCash);
    return expected === null ? 0 : Math.round(expected * 100);
  }
  return Infinity;
}

/**
 * Reads the cash in hand now, in integer cents: physical cash
 * receipts up to the dashboard's own day, minus what handover
 * records actually handed over, plus the count of payments with
 * cash still in hand behind it.
 *
 * Batch23 definition (Chief, 2026-12-29): handover tareekh nahi
 * band karta, collector + rakam ghata hai. Named collector ka
 * countedCash sirf usi tareekh ki un receipts se ghata hai jin ka
 * paidBy, collector naam ya shop naam us se milta hai; All
 * Physical Cash / General Till hi poori tareekh ki cash se ghata
 * sakta hai. Expected se zyada wasooli aur kami dono baqaya
 * rehti hain (baqaya = receipts − counted, har receipt par had);
 * zyada counted (surplus) doosray collector/tareekh ko nahi
 * ghata. Ek tareekh+collector ke duplicate record mein aakhri
 * jeet-ta hai (correction wahi shakal hai). Archived customer ki
 * cash handover tak shamil hai.
 *
 * @param {Object} state - The app state
 * @param {Date} referenceDate - The day "now" is (required; the
 *   caller owns the clock, this module never reads it)
 * @param {Object|null} [storage=null] - The record store the
 *   handovers were saved in; null means no handover record is
 *   read, so every cash receipt counts as still in hand
 * @returns {Object} { today, amountCents, count, oldestDate,
 *   oldestAgeDays, todayUnhandedCents, olderUnhandedCents,
 *   todayHandedCents, handedReversalRecoverCents } — money in integer cents; count is the
 *   number of cash payments with cash still in hand. Batch11
 *   bridge fields: todayUnhandedCents + olderUnhandedCents always
 *   equals amountCents, and todayHandedCents is today's cash
 *   actually credited to a handover (receipt par had ke saath),
 *   so it never sits inside amountCents. Expenses are never
 *   deducted here.
 */
export function calculateCashInHand(state, referenceDate, storage = null) {
  const today = formatDateYmd(referenceDate);
  const summary = {
    today, amountCents: 0, count: 0, oldestDate: null, oldestAgeDays: 0,
    todayUnhandedCents: 0, olderUnhandedCents: 0, todayHandedCents: 0,
    handedReversalRecoverCents: 0,
  };
  if (!today) return summary;
  const safeState = normalizedState(state);
  // Handover record tareekh ke hisaab se; ek collector ka aakhri
  // record jeet-ta hai, taake correction do dafa na ghatay.
  const handoversByDate = new Map();
  for (const handover of getDailyCashHandovers(storage)) {
    const date = validDateYmd(handover?.date);
    if (!date || date > today) continue;
    const collectorKey = collectorKeyOf(handover?.collectorName);
    const isAll = ALL_TILL_NAMES.has(collectorKey);
    let byCollector = handoversByDate.get(date);
    if (!byCollector) { byCollector = new Map(); handoversByDate.set(date, byCollector); }
    byCollector.set(isAll ? '__all__' : collectorKey, {
      isAll, collectorKey, creditCents: handoverCreditCents(handover),
    });
  }
  const buckets = cashBucketsByDate(safeState);
  // Batch24: reversal + archived ek pool — archived cash pehle se
  // shamil hai; asal cash reversal usi collector/shop pool se net
  // hota hai (asal receipt id pehle, warna collector pehchan),
  // tareekh jo bhi ho, had asal baqaya rakam tak. Digital reversal
  // cash pool ko nahi chhoota; baghair link negative bahar hai.
  const receiptsByDate = new Map();
  const allPositive = [];
  const reversals = [];
  for (const date of [...buckets.keys()].sort()) {
    if (date > today) continue;
    const receipts = [];
    for (const receipt of buckets.get(date).receipts) {
      if (!receipt?.isCash) continue;
      const cents = receiptCents(Math.abs(receipt.amount));
      if (cents === null) continue;
      const row = { ...receipt, date, remainingCents: receipt.isReversal ? 0 : cents, reversalCents: receipt.isReversal ? cents : 0, handedCents: 0, recoverCents: 0 };
      if (receipt.isReversal) reversals.push(row);
      else { receipts.push(row); allPositive.push(row); }
    }
    receiptsByDate.set(date, receipts);
  }
  const identityKeys = (row) => [row.paidBy, row.collectorName, row.shopName]
    .map((value) => collectorKeyOf(value)).filter(Boolean);
  // Batch26 Dashboard: handover credit PEHLE usi tareekh ke pool
  // ko band karta hai (named pehle, All Till baad mein), phir
  // reversal lagta hai. Pehle reversal lagne se handover credit
  // baqi pool par migrate ho kar doosray collector ki cash kha
  // jata tha. Ab reversal sirf asal receipt ke ghair-handed
  // hissay ko ghatata hai; handed hissa wapas-lena alag
  // handedReversalRecoverCents hai — doosray ki cash kabhi nahi
  // ghatti, Named aur All-Till dono par.
  for (const date of [...receiptsByDate.keys()].sort()) {
    const receipts = receiptsByDate.get(date);
    const records = [...(handoversByDate.get(date)?.values() ?? [])]
      .sort((a, b) => Number(a.isAll) - Number(b.isAll));
    for (const record of records) {
      let creditLeft = record.creditCents;
      if (!(creditLeft > 0)) continue;
      for (const receipt of receipts) {
        if (creditLeft <= 0) break;
        if (receipt.remainingCents <= 0) continue;
        const matches = record.isAll
          || collectorKeyOf(receipt.paidBy) === record.collectorKey
          || collectorKeyOf(receipt.collectorName) === record.collectorKey
          || collectorKeyOf(receipt.shopName) === record.collectorKey;
        if (!matches) continue;
        const applied = Math.min(receipt.remainingCents, creditLeft);
        receipt.remainingCents -= applied;
        receipt.handedCents += applied;
        creditLeft -= applied;
        if (date === today && Number.isSafeInteger(summary.todayHandedCents + applied)) {
          summary.todayHandedCents += applied;
        }
      }
    }
  }
  for (const reversal of reversals) {
    let left = reversal.reversalCents;
    const reversalKeys = new Set(identityKeys(reversal));
    const originals = reversal.reversesPaymentId
      ? allPositive.filter((row) => String(row.paymentId) === String(reversal.reversesPaymentId))
      : [];
    const candidates = originals.length ? originals
      : allPositive.filter((row) => identityKeys(row).some((key) => reversalKeys.has(key)));
    for (const row of candidates) {
      if (left <= 0) break;
      if (row.remainingCents <= 0) continue;
      const applied = Math.min(row.remainingCents, left);
      row.remainingCents -= applied;
      left -= applied;
    }
    // Handed hissa: cash ja chuki hai, reversal usay wapas-lena
    // banata hai — alag gintee, kisi aur ki cash se nahi kat-ti.
    for (const row of candidates) {
      if (left <= 0) break;
      const recoverable = row.handedCents - row.recoverCents;
      if (recoverable <= 0) continue;
      const applied = Math.min(recoverable, left);
      row.recoverCents += applied;
      left -= applied;
      if (Number.isSafeInteger(summary.handedReversalRecoverCents + applied)) {
        summary.handedReversalRecoverCents += applied;
      }
    }
  }
  for (const date of [...receiptsByDate.keys()].sort()) {
    for (const receipt of receiptsByDate.get(date)) {
      const cents = receipt.remainingCents;
      if (cents <= 0) continue;
      const total = summary.amountCents + cents;
      if (!Number.isSafeInteger(total)) continue;
      summary.amountCents = total;
      if (date === today) summary.todayUnhandedCents += cents;
      else summary.olderUnhandedCents += cents;
      summary.count += 1;
      if (!summary.oldestDate) summary.oldestDate = date;
    }
  }
  if (summary.oldestDate) {
    summary.oldestAgeDays = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${summary.oldestDate}T00:00:00Z`)) / 86400000));
  }
  return summary;
}


// Batch26 naye i18n keys (integrator nav-language EN+UR joday ga;
// tab tak fallback wahi jumla hai, khaali key kabhi nahi):
// b26_cash_oldest — Urdu "دن باقی" ghalat matlab tha (baqi din),
// asal matlab "دن سے ہاتھ میں باقی" hai.
// b26_cash_reversal_recover — handed reversal wapas-lena alag.
const B26_FALLBACK = {
  b26_cash_oldest: {
    en: 'Oldest {date} · {days}d in hand',
    ur: 'سب سے پرانی {date} · {days} دن سے ہاتھ میں باقی'
  },
  b26_cash_reversal_recover: {
    en: 'Reversed after handover — recover {amount}',
    ur: 'حوالگی کے بعد واپسی — {amount} واپس لینا ہے'
  }
};
function b26Text(key, params = {}) {
  const translated = t(key, null, params);
  if (translated !== key) return translated;
  let text = B26_FALLBACK[key]?.[getAppLanguage() === 'ur' ? 'ur' : 'en'] ?? key;
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, String(value ?? ''));
  }
  return text;
}

/**
 * Reads the count line in plain words: how many payments the
 * cash in hand came from.
 *
 * @param {Object} summary - Output of calculateCashInHand
 * @returns {string} The plain-word count line
 */
export function cashInHandCountText(summary) {
  const count = safeCount(summary?.count);
  return t(count === 1 ? 'dash_cashinhand_count_sing' : 'dash_cashinhand_count_plur', null, { count });
}

/**
 * Renders the cash-in-hand figure into the billing dashboard.
 *
 * @param {Document} doc - The host page for the view
 * @param {Object} summary - Output of calculateCashInHand
 */
let cashValueAnimator = null;
export function setCashInHandValueAnimator(fn) {
  cashValueAnimator = typeof fn === 'function' ? fn : null;
}
export function renderDashboardCashInHand(doc, summary) {
  if (!doc || !summary) return;
  const totalEl = doc.getElementById('cihCashTotal');
  // Chief 2026-12-28 KPI animation: app.js count-up adapter deta hai;
  // baghair adapter ke purana foran-write behaviour byte-identical hai.
  if (totalEl && cashValueAnimator) cashValueAnimator(totalEl, safeAmountCents(summary.amountCents) / 100);
  else if (totalEl) { totalEl.textContent = formatPKR(safeAmountCents(summary.amountCents) / 100); totalEl._kpiTargetText = totalEl.textContent; }
  // Batch25 Dashboard (Chief 2026-12-30): card chhota, dohra
  // detail khatam — gintee + sab se purani cash ek hi satar mein,
  // bridge doosri satar. Oldest element id barqarar magar hamesha
  // chhupa, taake wiring/ids na tootein.
  const showOldest = safeCount(summary.count) > 0 && summary.oldestDate && summary.oldestAgeDays > 0;
  const lineEl = doc.getElementById('cihCashLine');
  if (lineEl) {
    const recoverCents = safeAmountCents(summary.handedReversalRecoverCents);
    lineEl.textContent = cashInHandCountText(summary)
      + (showOldest ? ` · ${b26Text('b26_cash_oldest', { date: summary.oldestDate, days: summary.oldestAgeDays })}` : '')
      + (recoverCents > 0 ? ` · ${b26Text('b26_cash_reversal_recover', { amount: formatPKR(recoverCents / 100) })}` : '');
  }
  const emptyEl = doc.getElementById('cihCashEmpty');
  if (emptyEl) emptyEl.hidden = safeCount(summary.count) > 0;
  const oldestEl = doc.getElementById('cihCashOldest');
  if (oldestEl) { oldestEl.hidden = true; oldestEl.textContent = ''; }
}
