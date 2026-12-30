import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateCashInHand } from '../dashboard-cash-in-hand.js';
import { getDailyCashHandovers, formatDateYmd, isPhysicalCashMethod, resolveCollectorName, resolveShopLocation } from '../dashboard-daily-closing.js';
import { quickCollectOneScreenComboboxChoices, quickCollectOneScreenComboboxFilter } from '../quick-collect-one-screen.js';
import { recoveryHealthTag } from '../owner-insights.js';
import { escalationBadgeLabel, escalationBadgeLabelKey } from '../reminder-queue.js';
import { retentionViewHtml } from '../roster-scale.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const ownerUi = read('owner-ui.js');
const topDef = read('dashboard-top-defaulters.js');

// Chief 2026-12-26 batch 10: Quick Collect, Due List, Customers,
// Dashboard. Pattern-fake data only.

// ---- Dashboard cash-in-hand differential oracle ----
// Batch23 (Chief, 2026-12-29): oracle nayi definition par freeze
// hai, pin kamzor nahi — wahi seeded differential, ab collector +
// rakam handover, paidBy match, All Till hi poori tareekh, aur
// archived cash handover tak shamil. Oracle module ke andar ka
// code nahi parhta; wohi qaiday doosri shakal mein likhay hain.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const foldDigits = (value) => value.replace(/[٠-٩۰-۹]/g, (ch) => {
  const code = ch.charCodeAt(0);
  return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
});
function validDateYmd(value) {
  if (typeof value !== 'string') return '';
  const date = foldDigits(value.trim()).slice(0, 10);
  if (!DATE_RE.test(date)) return '';
  const [year, month, day] = date.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? date : '';
}
function receiptCents(amount) {
  let text;
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return null;
    text = String(amount);
  } else if (typeof amount === 'string') text = foldDigits(amount.trim());
  else return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const frac = match[2] ?? '';
  let cents = BigInt(match[1]) * 100n + BigInt((frac + '00').slice(0, 2));
  if (frac.length > 2 && frac[2] >= '5') cents += 1n;
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}
const asArray = (value) => (Array.isArray(value) ? value : []);
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
// Batch28: voided flag shared set (true/1/'true'/'1'/'yes').
const trueMark = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', '1', 'yes'].includes(value.trim().toLowerCase()));
function foldAllDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10));
}
function strictMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  if (typeof value !== 'string') return null;
  const folded = foldAllDigits(value.trim()).replace(/[,٬]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
function cleanLabel(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  return ['', 'n/a', 'na', 'not set', 'not-set', 'notset', '-', '--', 'none', 'null', 'undefined']
    .includes(cleaned.toLowerCase()) ? '' : cleaned;
}
function recordKey(value) {
  if (typeof value === 'string' && cleanLabel(value)) return `s:${value.trim()}`;
  if (typeof value === 'number' && Number.isFinite(value)) return `n:${value}`;
  return '';
}
function normalizedState(state) {
  const fixPayment = (payment) => (payment && typeof payment === 'object'
    ? { ...payment, date: validDateYmd(payment.date) } : payment);
  return {
    ...(state && typeof state === 'object' ? state : {}),
    customers: asArray(state?.customers).map((customer) => (customer && typeof customer === 'object'
      ? { ...customer, bills: asArray(customer.bills).map((bill) => (bill && typeof bill === 'object'
        ? { ...bill, payments: asArray(bill.payments).map(fixPayment) } : bill)) }
      : customer)),
    billing: asArray(state?.billing).map((entry) => (entry && typeof entry === 'object'
      ? { ...entry, date: validDateYmd(entry.date),
        payments: Array.isArray(entry.payments) ? entry.payments.map(fixPayment) : entry.payments }
      : entry)),
  };
}
function oracleCashInHand(state, referenceDate, storage = null) {
  const today = formatDateYmd(referenceDate);
  const summary = {
    today, amountCents: 0, count: 0, oldestDate: null, oldestAgeDays: 0,
    todayUnhandedCents: 0, olderUnhandedCents: 0, todayHandedCents: 0,
    handedReversalRecoverCents: 0,
  };
  if (!today) return summary;
  const safe = normalizedState(state);
  const byDate = new Map();
  const add = (date, key, amount, method, paidBy) => {
    let bucket = byDate.get(date);
    if (!bucket) { bucket = { seen: new Set(), receipts: [] }; byDate.set(date, bucket); }
    if (key && bucket.seen.has(key)) return;
    if (key) bucket.seen.add(key);
    bucket.receipts.push({
      amount, isCash: isPhysicalCashMethod(method),
      paidBy: cleanLabel(paidBy),
      collectorName: resolveCollectorName(method, paidBy),
      shopName: resolveShopLocation(method, paidBy),
    });
  };
  // Batch28: copy dedupe paymentCopyKey (id|rakam|tareekh) per
  // customer satar — wahi id alag rakam/doosra customer asal hai.
  const copyKeyOf = (payment, idOverride) => {
    const rawId = idOverride ?? payment.id;
    const id = typeof rawId === 'string' ? rawId.trim()
      : (typeof rawId === 'number' && Number.isFinite(rawId) ? String(rawId) : '');
    if (!id) return '';
    const cents = strictMoney(payment.amount);
    return `${id}|${cents === null ? 0 : Math.round(cents * 100)}|${payment.date}`;
  };
  asArray(safe.customers).forEach((customer, customerIndex) => {
    if (!isRecord(customer)) return; // archived cash bhi shamil
    for (const bill of asArray(customer.bills)) {
      if (!isRecord(bill)) continue;
      for (const payment of asArray(bill.payments)) {
        if (!isRecord(payment) || trueMark(payment.voided) || !payment.date) continue;
        const amount = strictMoney(payment.amount);
        if (amount === null || amount <= 0) continue;
        const key = copyKeyOf(payment);
        add(payment.date, key ? `row:${customerIndex}|${key}` : '', amount, cleanLabel(payment.method) || 'Cash', payment.paidBy);
      }
    }
  });
  const customerDates = new Set([...byDate.entries()].filter(([, b]) => b.receipts.length).map(([d]) => d));
  for (const entry of asArray(safe.billing)) {
    if (!isRecord(entry)) continue;
    const payments = Array.isArray(entry.payments) ? entry.payments : (entry.amount && entry.date ? [entry] : []);
    for (const payment of payments) {
      if (!isRecord(payment) || trueMark(payment.voided) || !payment.date) continue;
      if (customerDates.has(payment.date)) continue;
      const amount = strictMoney(payment.amount);
      if (amount === null || amount <= 0) continue;
      const method = cleanLabel(payment.method) || cleanLabel(payment.paymentMethod)
        || cleanLabel(entry.paymentMethod) || 'Cash';
      const paidBy = cleanLabel(payment.paidBy) || cleanLabel(payment.collector)
        || cleanLabel(payment.collectorName) || cleanLabel(entry.collectorName);
      add(payment.date, copyKeyOf(payment, payment.id || entry.id), amount, method, paidBy);
    }
  }
  const allNames = new Set(['', 'all', 'all physical cash / general till', 'all physical cash', 'general till']);
  const creditOf = (handover) => {
    const absent = (v) => v === null || v === undefined || (typeof v === 'string' && !v.trim());
    if (!absent(handover?.countedCash)) {
      const counted = strictMoney(handover.countedCash);
      return counted === null ? 0 : Math.round(counted * 100);
    }
    if (!absent(handover?.expectedCash)) {
      const expected = strictMoney(handover.expectedCash);
      return expected === null ? 0 : Math.round(expected * 100);
    }
    return Infinity;
  };
  const handoversByDate = new Map();
  for (const handover of getDailyCashHandovers(storage)) {
    const date = validDateYmd(handover?.date);
    if (!date || date > today) continue;
    const key = cleanLabel(handover?.collectorName).toLowerCase();
    const isAll = allNames.has(key);
    if (!handoversByDate.has(date)) handoversByDate.set(date, new Map());
    handoversByDate.get(date).set(isAll ? '__all__' : key, { isAll, key, credit: creditOf(handover) });
  }
  for (const date of [...byDate.keys()].sort()) {
    if (date > today) continue;
    const receipts = [];
    for (const receipt of byDate.get(date).receipts) {
      if (!receipt.isCash) continue;
      const cents = receiptCents(receipt.amount);
      if (cents === null) continue;
      receipts.push({ ...receipt, remaining: cents });
    }
    const records = [...(handoversByDate.get(date)?.values() ?? [])]
      .sort((a, b) => Number(a.isAll) - Number(b.isAll));
    for (const record of records) {
      let left = record.credit;
      for (const receipt of receipts) {
        if (left <= 0 || receipt.remaining <= 0) continue;
        const matches = record.isAll
          || cleanLabel(receipt.paidBy).toLowerCase() === record.key
          || cleanLabel(receipt.collectorName).toLowerCase() === record.key
          || cleanLabel(receipt.shopName).toLowerCase() === record.key;
        if (!matches) continue;
        const applied = Math.min(receipt.remaining, left);
        receipt.remaining -= applied;
        left -= applied;
        if (date === today && Number.isSafeInteger(summary.todayHandedCents + applied)) {
          summary.todayHandedCents += applied;
        }
      }
    }
    for (const receipt of receipts) {
      if (receipt.remaining <= 0) continue;
      if (!Number.isSafeInteger(summary.amountCents + receipt.remaining)) continue;
      summary.amountCents += receipt.remaining;
      if (date === today) summary.todayUnhandedCents += receipt.remaining;
      else summary.olderUnhandedCents += receipt.remaining;
      summary.count += 1;
      if (!summary.oldestDate) summary.oldestDate = date;
    }
  }
  if (summary.oldestDate) {
    summary.oldestAgeDays = Math.max(0, Math.round(
      (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${summary.oldestDate}T00:00:00Z`)) / 86400000));
  }
  return summary;
}

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('Dashboard cash matches the Batch23 collector+amount oracle on seeded ledgers', () => {
  const dates = ['2026-12-20', '2026-12-24', '2026-12-26', '2026-12-27', '2027-01-05',
    '۲۰۲۶-۱۲-۲۴', '2026-02-29', '2024-02-29', '2026-12-24T10:00', ' 2026-12-25 ', '0000-01-01', 'bad', ''];
  const methods = ['Cash', 'cash', 'JazzCash', 'Easypaisa', 'Bank Transfer', 'Cash via Bank', 'Cashier',
    'Nayapay', '', 'n/a', undefined, 42, 'Cash at Hassan shop', 'Raast'];
  const amounts = [1000, '1500', '1,500.50', 0.004, 0.005, 1.005, '1500.505', -5, 0, 'Rs 100',
    '۱۵۰۰', '１５００', true, null, 1e21, 2500.75, '0x10'];
  const ids = [undefined, '', 'p1', ' p1 ', 1, '1', 'n/a', 0];
  const marks = [undefined, true, 1, 'true', 'yes', '1', 2, false];
  const paidBys = ['Saad', 'Nasir', 'Hassan', 'Waseem Abbasi', '', undefined, 'saad',
    'Direct / Counter Till', 'Hassan Balla Shop', 'n/a'];
  const collectors = ['All Physical Cash / General Till', 'Saad', 'Nasir', 'Hassan',
    'Hassan Balla Shop', 'Direct / Counter Till', '', 'saad'];
  const countedValues = [0, 500, 1000, 1500.5, '1000', undefined, -5, 'bad', 3000];
  const expectedValues = [0, 800, 1000, 2000, undefined, '1500'];
  let billingFallbackSeen = 0;
  let handoverSeen = 0;
  let namedHandoverSeen = 0;
  let allTillSeen = 0;
  let archivedSeen = 0;
  for (let seed = 1; seed <= 400; seed += 1) {
    const rnd = mulberry32(seed * 7919);
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const payment = () => ({
      id: pick(ids), date: pick(dates), amount: pick(amounts),
      method: pick(methods), paymentMethod: pick(methods), voided: pick(marks),
      paidBy: pick(paidBys), collector: pick(paidBys), collectorName: pick(paidBys),
    });
    const customers = Array.from({ length: Math.floor(rnd() * 5) }, (_, i) => ({
      id: `c${i}`, name: `Fake ${i}`, archived: pick(marks),
      bills: Array.from({ length: Math.floor(rnd() * 3) }, () => ({
        month: '2026-12', dueAmount: 1000,
        payments: Array.from({ length: Math.floor(rnd() * 4) }, payment),
      })),
    }));
    const billing = Array.from({ length: Math.floor(rnd() * 4) }, (_, i) => (rnd() < 0.5
      ? { id: `b${i}`, ...payment(), payments: Array.from({ length: Math.floor(rnd() * 3) }, payment) }
      : { id: `b${i}`, ...payment() }));
    if (billing.length) billingFallbackSeen += 1;
    if (customers.some((c) => c.archived === true || c.archived === 1 || c.archived === 'true')) archivedSeen += 1;
    const handovers = rnd() < 0.7
      ? Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => ({
        date: pick(dates), collectorName: pick(collectors),
        countedCash: pick(countedValues), expectedCash: pick(expectedValues),
      }))
      : (rnd() < 0.5 ? [{ date: pick(dates) }, { date: '۲۰۲۶-۱۲-۲۰' }] : []);
    if (handovers.length) handoverSeen += 1;
    if (handovers.some((h) => h.collectorName && h.collectorName !== 'All Physical Cash / General Till')) namedHandoverSeen += 1;
    if (handovers.some((h) => h.collectorName === 'All Physical Cash / General Till')) allTillSeen += 1;
    const storage = { getItem: () => JSON.stringify(handovers) };
    const state = { customers, billing };
    const before = JSON.stringify(state);
    const reference = new Date('2026-12-26T12:00:00Z');
    const actual = calculateCashInHand(state, reference, storage);
    assert.deepEqual(actual, oracleCashInHand(state, reference, storage), `seed ${seed}`);
    assert.equal(actual.todayUnhandedCents + actual.olderUnhandedCents, actual.amountCents, `bridge partition seed ${seed}`);
    assert.ok(actual.todayHandedCents >= 0, `handed non-negative seed ${seed}`);
    assert.equal(JSON.stringify(state), before, 'state never mutated');
  }
  assert.ok(billingFallbackSeen > 100 && handoverSeen > 100, 'generator reached fallback + handover paths');
  assert.ok(namedHandoverSeen > 100 && allTillSeen > 50 && archivedSeen > 100,
    `generator reached named/all/archived paths ${namedHandoverSeen}/${allTillSeen}/${archivedSeen}`);
});

test('Dashboard cash pairwise traps: billing fallback, dedup, overflow order', () => {
  const reference = new Date('2026-12-26T12:00:00Z');
  const pay = (over) => ({ date: '2026-12-24', amount: 1000, method: 'Cash', ...over });
  const cust = (payments, over = {}) => ({ customers: [{ id: 'c1', name: 'Fake', bills: [{ month: '2026-12', payments }], ...over }], billing: [] });
  // Digital-only date blocks billing fallback; voided-only opens it.
  const digital = { ...cust([pay({ method: 'JazzCash' })]), billing: [{ id: 'b1', ...pay({}) }] };
  assert.equal(calculateCashInHand(digital, reference).amountCents, 0);
  const voided = { ...cust([pay({ voided: true })]), billing: [{ id: 'b1', ...pay({}) }] };
  assert.equal(calculateCashInHand(voided, reference).amountCents, 100000);
  // Duplicate id: digital first blocks later cash same id, same date.
  assert.equal(calculateCashInHand(cust([pay({ id: 'p1', method: 'JazzCash' }), pay({ id: 'p1' })]), reference).count, 0);
  // Same id on two dates counts twice.
  assert.equal(calculateCashInHand(cust([pay({ id: 'p1' }), pay({ id: 'p1', date: '2026-12-25' })]), reference).count, 2);
  // Future + handover dates excluded.
  const storage = { getItem: () => JSON.stringify([{ date: '2026-12-24' }]) };
  assert.equal(calculateCashInHand(cust([pay({}), pay({ date: '2027-01-01' })]), reference, storage).count, 0);
});

test('QC combobox bare exact number first, #0102 canonical', () => {
  const choices = quickCollectOneScreenComboboxChoices([
    { id: 'c102', customerNumber: 102, name: 'Fake A', mohalla: 'Bani', totalDues: 100 },
    { id: 'c1020', customerNumber: 1020, name: 'Fake B', mohalla: 'Bani', totalDues: 9000 },
    { id: 'c2102', customerNumber: 2102, name: 'Fake C', mohalla: 'Bani', totalDues: 5000 },
  ]);
  assert.equal(quickCollectOneScreenComboboxFilter(choices, '102')[0].value, 'c102');
  assert.equal(quickCollectOneScreenComboboxFilter(choices, '#0102')[0].value, 'c102');
  assert.equal(quickCollectOneScreenComboboxFilter(choices, '# 102')[0].value, 'c102');
  assert.deepEqual(quickCollectOneScreenComboboxFilter(choices, '#102').map(c => c.value), ['c102']);
});

test('QC picker canonical #ID and empty/hint i18n wiring', () => {
  assert.match(qc, /canonicalIdQuery/);
  assert.match(qc, /qc_empty_no_pending/);
  assert.match(qc, /qc_empty_all_collected_title/);
  assert.match(qc, /qc_hint_digits/);
  assert.match(qc, /qc_empty_no_match_hint/);
});

test('Due health tag carries i18n key, English tag unchanged', () => {
  assert.deepEqual(recoveryHealthTag({ openBillCount: 0 }), { tag: 'Manual Bakaya', tone: 'info', key: 'due_health_manual' });
  assert.equal(recoveryHealthTag({ openBillCount: 3 }).key, 'due_health_months_unpaid');
  assert.deepEqual(recoveryHealthTag({ openBillCount: 3 }).params, { count: 3 });
  assert.equal(recoveryHealthTag({ openBillCount: 1, longestOverdueDays: 45 }).key, 'due_health_overdue_arrears');
  assert.equal(recoveryHealthTag({ openBillCount: 1, longestOverdueDays: 5, health: { score: 90 }, latePaymentCount: 0 }).key, 'due_health_regular');
  assert.equal(recoveryHealthTag({ openBillCount: 1 }).key, 'due_health_first_month');
  assert.match(ownerUi, /row\.healthTag\.key\?dueLabel\(row\.healthTag\.key,row\.healthTag\.params,row\.healthTag\.tag\)/); // Batch28 upcoming-boost fallback label
});

test('Due escalation badge i18n key, print label stays English', () => {
  assert.equal(escalationBadgeLabelKey('grace'), 'due_esc_grace');
  assert.equal(escalationBadgeLabelKey('final-notice'), 'due_esc_final');
  assert.equal(escalationBadgeLabelKey('lock-due'), 'due_esc_lock');
  assert.equal(escalationBadgeLabelKey('nope'), null);
  assert.equal(escalationBadgeLabel('lock-due'), '🔴 Lock Due');
  assert.match(topDef, /t\(escalationBadgeLabelKey\(acc\.escalationStage\)\)/);
});

test('Due #ID exact lift + Urdu-digit canonical wiring', () => {
  assert.match(ownerUi, /exactIdQuery/);
  // Batch20 Due: the lift lives in the pure compareRecoveryRows
  // comparator (exact-ID first on every sort), not exactFirst.
  assert.match(ownerUi, /export function compareRecoveryRows/);
  assert.match(ownerUi, /foldedIdQuery/);
});

test('Customers retention labels injected, English default byte-stable', () => {
  const view = { years: [{ year: '2026', customers: 2, billMonths: 3, payments: 4, archivedCustomers: 1, oldestMonth: '2026-01', newestMonth: '2026-02' }] };
  const en = retentionViewHtml(view);
  assert.match(en, /Data retention — ledger age by year/);
  assert.match(en, /Export 2026 CSV/);
  assert.match(en, /<bdi dir="ltr">2026-01 – 2026-02<\/bdi>/);
  const ur = retentionViewHtml(view, {
    titleByYear: 'ریکارڈ کی حفاظت', colYear: 'سال', exportYear: '{year} کی CSV برآمد کریں',
    policy: 'کوئی ڈیٹا حذف نہیں ہوتا۔',
  });
  assert.match(ur, /ریکارڈ کی حفاظت/);
  assert.match(ur, /2026 کی CSV برآمد کریں/);
  assert.match(ur, /کوئی ڈیٹا حذف نہیں ہوتا۔/);
  // Custom policy in the view always wins over the injected label.
  const custom = retentionViewHtml({ ...view, policy: 'Custom policy text.' }, { policy: 'اردو پالیسی' });
  assert.match(custom, /Custom policy text\./);
  assert.match(app, /cust_retention_title_by_year/);
  assert.match(app, /cust_retention_export_year/);
});

test('Batch10 i18n keys EN+UR parity, Urdu script present', () => {
  const keys = [
    'cust_retention_title', 'cust_retention_title_by_year', 'cust_retention_empty', 'cust_retention_policy',
    'cust_retention_col_year', 'cust_retention_col_customers', 'cust_retention_col_bill_months',
    'cust_retention_col_payments', 'cust_retention_col_archived', 'cust_retention_col_range',
    'cust_retention_col_export', 'cust_retention_export_year',
    'due_health_manual', 'due_health_months_unpaid', 'due_health_overdue_arrears',
    'due_health_regular', 'due_health_first_month',
    'due_esc_grace', 'due_esc_final', 'due_esc_lock',
    'qc_empty_no_pending', 'qc_empty_all_collected_title', 'qc_empty_all_collected',
    'qc_hint_letters', 'qc_hint_digits', 'qc_empty_no_paid', 'qc_empty_no_match', 'qc_empty_no_match_hint',
  ];
  assert.equal(keys.length, 28);
  for (const key of keys) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
    assert.match(TRANSLATIONS.ur[key], /[؀-ۿ]/, `ur script ${key}`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
