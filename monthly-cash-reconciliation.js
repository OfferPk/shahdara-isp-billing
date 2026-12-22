// Phase 4 (Chief, 2026-12-22) — Monthly Cash Reconciliation, one screen.
//
// For any YYYY-MM month: what was collected in Cash, Easypaisa,
// JazzCash and Bank/Other digital, the installation fees of the
// customers who joined that month, the month's Expenses & Payroll
// (Saad's monthly total included), Net Cash in Hand and Net Digital
// Balance, plus a one-tap WhatsApp-format monthly summary to copy.
//
// Money fences, stated plainly (mojooda paisa logic na toote):
//   - Read-only and derived: no new store, no new field, nothing is
//     written. Payments are read exactly as the ledger reads them —
//     customer.bills[].payments[], voided payments never count, the
//     month is the payment date's YYYY-MM (the monthlyClosingMetrics
//     rule), and a missing method reads as Cash (totalsFromPayments).
//   - Saad's salary/commission already mirrors into state.expenses
//     (category 'Salary — Saad', saadPaymentId dedup —
//     syncSaadPaymentLedgers), so his total is shown INSIDE expenses
//     and never added a second time. Only if the mirror row is
//     missing for a recorded Saad payment is the shortfall added,
//     once, so Saad is always included exactly once.
//   - Installation fees: the written connectionFee of customers who
//     joined in the month (connectionDate, else addedOn). Cash in
//     hand counts only connectionFeeCollected where it is recorded —
//     a written fee whose collection is not recorded is named as
//     such, never guessed as received and never guessed as zero.
//   - Expenses carry no paid-via field in the ledger, so they are
//     deducted from cash in hand and that is labelled on screen;
//     the digital balance is the digital collection untouched.
//   - Damaged rows (bad date, non-numeric amount, throwing getter)
//     are skipped and counted, never guessed and never a crash.
//   - Money is integer cents inside; inputs are never mutated; the
//     module reads no storage, clock, network or page.

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

const TEXT = {
  en: {
    title: 'Monthly Cash Reconciliation',
    monthLabel: 'Month',
    collected: 'Total Collected',
    cash: 'Cash',
    shopCash: 'Cash at shops',
    easypaisa: 'Easypaisa',
    jazzcash: 'JazzCash',
    bankOther: 'Bank / Other digital',
    payments: (n) => `${n} payment${n === 1 ? '' : 's'}`,
    installFees: 'Installation Fees (written)',
    installCollected: 'Installation cash collected (recorded)',
    installUnknown: (n) => `${n} fee${n === 1 ? '' : 's'} collection not recorded`,
    installNotWritten: (n) => `${n} joined, fee not written yet`,
    expenses: 'Expenses & Payroll',
    saad: 'of which Saad (salary + commission)',
    netCash: 'Net Cash in Hand',
    netDigital: 'Net Digital Balance',
    netTotal: 'Net Total',
    expenseNote: 'Expenses are deducted from cash (the ledger does not record cash/digital per expense).',
    copy: 'Copy Monthly Summary',
    copied: 'Monthly summary copied.',
    copyFailed: 'Could not copy — please try again.',
    invalidMonth: 'Choose a valid month.',
    empty: 'No collection, installation fee or expense recorded in this month.',
    summaryTitle: (month) => `*Monthly Summary — ${month}*`
  },
  ur: {
    title: 'ماہانہ نقدی کا ملان',
    monthLabel: 'مہینہ',
    collected: 'کل وصولی',
    cash: 'نقدی (Cash)',
    shopCash: 'دکانوں پر نقدی',
    easypaisa: 'ایزی پیسہ (Easypaisa)',
    jazzcash: 'جاز کیش (JazzCash)',
    bankOther: 'بینک / دیگر ڈیجیٹل',
    payments: (n) => `${n} ادائیگیاں`,
    installFees: 'انسٹالیشن فیس (لکھی ہوئی)',
    installCollected: 'انسٹالیشن نقدی وصول (ریکارڈ شدہ)',
    installUnknown: (n) => `${n} فیس کی وصولی ریکارڈ نہیں`,
    installNotWritten: (n) => `${n} نئے گاہک، فیس ابھی نہیں لکھی`,
    expenses: 'اخراجات اور تنخواہیں',
    saad: 'جس میں سعد (تنخواہ + کمیشن)',
    netCash: 'ہاتھ میں خالص نقدی',
    netDigital: 'خالص ڈیجیٹل بیلنس',
    netTotal: 'خالص کل',
    expenseNote: 'اخراجات نقدی سے منہا ہیں (کھاتے میں ہر خرچ کا نقدی/ڈیجیٹل الگ نہیں لکھا)۔',
    copy: 'ماہانہ خلاصہ کاپی کریں',
    copied: 'ماہانہ خلاصہ کاپی ہو گیا۔',
    copyFailed: 'کاپی نہیں ہو سکا — دوبارہ کوشش کریں۔',
    invalidMonth: 'درست مہینہ منتخب کریں۔',
    empty: 'اس مہینے کوئی وصولی، انسٹالیشن فیس یا خرچ ریکارڈ نہیں۔',
    summaryTitle: (month) => `*ماہانہ خلاصہ — ${month}*`
  }
};

function text(lang) {
  return lang === 'ur' ? TEXT.ur : TEXT.en;
}

function safeGet(object, key) {
  try { return object == null ? undefined : object[key]; } catch { return undefined; }
}

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string'
    ? value.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()
    : '';
}

/** Fold Urdu/Arabic/fullwidth digits so a typed month reads plainly. */
function foldDigits(value) {
  return String(value)
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/** A valid YYYY-MM month string, or '' — never a guessed month. */
export function validReconMonth(value) {
  if (typeof value !== 'string') return '';
  const month = foldDigits(value.trim());
  return MONTH_RE.test(month) ? month : '';
}

/** The YYYY-MM of a YYYY-MM-DD date string, or '' when unusable. */
function monthOfDate(value) {
  if (typeof value !== 'string') return '';
  const m = DATE_RE.exec(foldDigits(value.trim()));
  if (!m) return '';
  const month = `${m[1]}-${m[2]}`;
  const day = Number(m[3]);
  return MONTH_RE.test(month) && day >= 1 && day <= 31 ? month : '';
}

/** Exact cents for a plain money figure, or null when damaged. */
function moneyCents(value) {
  let n = null;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    const body = foldDigits(value.trim()).replace(/٬/g, '').replace(/٫/g, '.').replace(/[, ]/g, '');
    if (/^-?\d+(\.\d+)?$/.test(body)) n = Number(body);
  }
  if (n === null || !Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  return Number.isSafeInteger(cents) && Math.abs(cents) <= 10000000000 ? cents : null;
}

function rupees(cents) {
  return Math.round(cents) / 100;
}

/** "Rs 20,000" — PKR only, decimals only when the amount has them. */
export function formatReconRupees(value) {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const whole = Math.floor(abs);
  const fraction = Math.round((abs - whole) * 100);
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction
    ? `Rs ${sign}${grouped}.${String(fraction).padStart(2, '0')}`
    : `Rs ${sign}${grouped}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Which bucket a payment method lands in — the ledger's own rule
 * (isDigitalPaymentMethod): jazzcash/easypaisa/nayapay/bank/raast/
 * online are digital, everything else is cash; shop cash is named
 * separately inside cash, and a missing method reads as Cash.
 */
export function reconMethodBucket(method) {
  const m = cleanText(method).toLowerCase().replace(/[\s_-]+/g, '');
  if (!m) return 'cash';
  if (m.includes('easypaisa')) return 'easypaisa';
  if (m.includes('jazzcash')) return 'jazzcash';
  if (m.includes('nayapay') || m.includes('bank') || m.includes('raast') || m.includes('online')) {
    return 'bankOther';
  }
  if (m.includes('shop')) return 'shopCash';
  return 'cash';
}

function isGoneCustomer(entry) {
  const flag = (v) => v === true || v === 1
    || (typeof v === 'string'
      && ['true', 'yes', 'y', '1', 'archived', 'deleted', 'voided', 'cancelled']
        .includes(cleanText(v).toLowerCase().replace(/[.!]+$/, '')));
  return flag(safeGet(entry, 'archived')) || flag(safeGet(entry, 'deleted'))
    || flag(safeGet(entry, 'voided'));
}

/**
 * The one-screen monthly reconciliation, derived from the records
 * every time. `customers` and `expenses` are the ledger's own lists;
 * `saadPayments` is Saad's payment register (used only to prove his
 * total is inside expenses exactly once). An invalid month returns
 * { valid: false } with zeroed figures — never a guessed month.
 */
export function buildMonthlyCashReconciliation({ customers, expenses, saadPayments, month } = {}) {
  const cleanMonth = validReconMonth(month);
  const buckets = {
    cash: { cents: 0, count: 0 },
    shopCash: { cents: 0, count: 0 },
    easypaisa: { cents: 0, count: 0 },
    jazzcash: { cents: 0, count: 0 },
    bankOther: { cents: 0, count: 0 }
  };
  let damagedPayments = 0;
  let installWrittenCents = 0;
  let installCollectedCents = 0;
  let installWrittenCount = 0;
  let installUnknownCount = 0;
  let installNotWrittenCount = 0;
  let expenseCents = 0;
  let expenseCount = 0;
  let saadMirrorCents = 0;
  let damagedExpenses = 0;
  let saadRegisterCents = 0;

  if (cleanMonth) {
    const seenCustomers = new Set();
    for (const customer of Array.isArray(customers) ? customers : []) {
      if (!customer || typeof customer !== 'object') continue;
      // One customer once: a roster merged twice is one set of bills
      // and one installation fee, never double money.
      const idKey = cleanText(safeGet(customer, 'id')).toLowerCase();
      if (idKey) {
        if (seenCustomers.has(idKey)) continue;
        seenCustomers.add(idKey);
      }
      for (const bill of Array.isArray(safeGet(customer, 'bills')) ? customer.bills : []) {
        for (const payment of Array.isArray(safeGet(bill, 'payments')) ? bill.payments : []) {
          if (!payment || typeof payment !== 'object') continue;
          if (safeGet(payment, 'voided') === true) continue;
          if (monthOfDate(safeGet(payment, 'date')) !== cleanMonth) continue;
          const cents = moneyCents(safeGet(payment, 'amount'));
          if (cents === null) { damagedPayments += 1; continue; }
          const bucket = buckets[reconMethodBucket(safeGet(payment, 'method'))];
          bucket.cents += cents;
          bucket.count += 1;
        }
      }
      if (isGoneCustomer(customer)) continue;
      const joinMonth = monthOfDate(safeGet(customer, 'connectionDate'))
        || monthOfDate(safeGet(customer, 'addedOn'));
      if (joinMonth !== cleanMonth) continue;
      const feeCents = moneyCents(safeGet(customer, 'connectionFee'));
      if (feeCents === null || feeCents < 0) { installNotWrittenCount += 1; continue; }
      installWrittenCents += feeCents;
      installWrittenCount += 1;
      const collectedCents = moneyCents(safeGet(customer, 'connectionFeeCollected'));
      if (collectedCents === null || collectedCents < 0) installUnknownCount += 1;
      else installCollectedCents += collectedCents;
    }

    for (const expense of Array.isArray(expenses) ? expenses : []) {
      if (!expense || typeof expense !== 'object') continue;
      if (monthOfDate(safeGet(expense, 'date')) !== cleanMonth) continue;
      const cents = moneyCents(safeGet(expense, 'amount'));
      if (cents === null) { damagedExpenses += 1; continue; }
      expenseCents += cents;
      expenseCount += 1;
      if (cleanText(safeGet(expense, 'saadPaymentId'))
        || cleanText(safeGet(expense, 'category')) === 'Salary — Saad') {
        saadMirrorCents += cents;
      }
    }

    const seenSaad = new Set();
    for (const payment of Array.isArray(saadPayments) ? saadPayments : []) {
      if (!payment || typeof payment !== 'object') continue;
      const idKey = cleanText(safeGet(payment, 'id')).toLowerCase();
      if (idKey) {
        if (seenSaad.has(idKey)) continue;
        seenSaad.add(idKey);
      }
      if (monthOfDate(safeGet(payment, 'date')) !== cleanMonth) continue;
      const cents = moneyCents(safeGet(payment, 'amount'));
      if (cents !== null && cents > 0) saadRegisterCents += cents;
    }
  }

  // Saad exactly once: his register total is the truth; whatever part
  // of it is not already mirrored inside expenses is added once.
  const saadTotalCents = Math.max(saadMirrorCents, saadRegisterCents);
  const expensesTotalCents = expenseCents + Math.max(0, saadRegisterCents - saadMirrorCents);

  const cashCents = buckets.cash.cents + buckets.shopCash.cents;
  const digitalCents = buckets.easypaisa.cents + buckets.jazzcash.cents + buckets.bankOther.cents;
  const collectedCents = cashCents + digitalCents;
  const paymentCount = Object.values(buckets).reduce((sum, b) => sum + b.count, 0);
  const netCashCents = cashCents + installCollectedCents - expensesTotalCents;
  const netDigitalCents = digitalCents;

  return {
    valid: Boolean(cleanMonth),
    month: cleanMonth,
    cash: rupees(buckets.cash.cents),
    shopCash: rupees(buckets.shopCash.cents),
    easypaisa: rupees(buckets.easypaisa.cents),
    jazzcash: rupees(buckets.jazzcash.cents),
    bankOther: rupees(buckets.bankOther.cents),
    cashTotal: rupees(cashCents),
    digitalTotal: rupees(digitalCents),
    totalCollected: rupees(collectedCents),
    paymentCount,
    damagedPayments,
    installationFees: rupees(installWrittenCents),
    installationCollected: rupees(installCollectedCents),
    installationWrittenCount: installWrittenCount,
    installationUnknownCount: installUnknownCount,
    installationNotWrittenCount: installNotWrittenCount,
    expenses: rupees(expensesTotalCents),
    expenseCount,
    saadTotal: rupees(saadTotalCents),
    damagedExpenses,
    netCashInHand: rupees(netCashCents),
    netDigitalBalance: rupees(netDigitalCents),
    netTotal: rupees(netCashCents + netDigitalCents),
    isEmpty: paymentCount === 0 && installWrittenCount === 0
      && installNotWrittenCount === 0 && expenseCount === 0 && saadTotalCents === 0
  };
}

/** The one-tap WhatsApp-format monthly summary (plain text, *bold*). */
export function monthlyCashSummaryText(summary, lang) {
  const t = text(lang);
  if (!summary || !summary.valid) return t.invalidMonth;
  const line = (label, value) => `${label}: *${formatReconRupees(value)}*`;
  const lines = [
    t.summaryTitle(summary.month),
    line(t.collected, summary.totalCollected),
    `• ${line(t.cash, summary.cashTotal)}`,
    `• ${line(t.easypaisa, summary.easypaisa)}`,
    `• ${line(t.jazzcash, summary.jazzcash)}`,
    `• ${line(t.bankOther, summary.bankOther)}`,
    line(t.installFees, summary.installationFees),
    line(t.installCollected, summary.installationCollected),
    line(t.expenses, summary.expenses),
    `• ${line(t.saad, summary.saadTotal)}`,
    line(t.netCash, summary.netCashInHand),
    line(t.netDigital, summary.netDigitalBalance),
    line(t.netTotal, summary.netTotal)
  ];
  return lines.join('\n');
}

/**
 * The one-screen markup: month picker, every figure on its own line,
 * copy button. Scoped mcr- classes only, no inline styles (the
 * caller sizes tap targets on mount, the ifnw pattern).
 */
export function monthlyCashReconciliationHtml({ summary, month, lang } = {}) {
  const t = text(lang);
  const dir = lang === 'ur' ? ' dir="rtl" lang="ur"' : '';
  const shownMonth = validReconMonth(month) || (summary && summary.month) || '';
  const head = `<div class="mcr-head"${dir}><strong>${escapeHtml(t.title)}</strong></div>`
    + `<label${dir} class="mcr-month-label">${escapeHtml(t.monthLabel)}`
    + `<input class="mcr-month-input" data-mcr-month type="month" value="${escapeHtml(shownMonth)}"></label>`;
  if (!summary || !summary.valid) {
    return `<div class="mcr">${head}<p class="mcr-note"${dir} role="status">${escapeHtml(t.invalidMonth)}</p></div>`;
  }
  const row = (label, value, strong) => `<div class="mcr-row${strong ? ' mcr-row-strong' : ''}"${dir}>`
    + `<span>${escapeHtml(label)}</span><strong>${escapeHtml(formatReconRupees(value))}</strong></div>`;
  const sub = (label) => `<p class="mcr-note"${dir}>${escapeHtml(label)}</p>`;
  return `<div class="mcr">${head}`
    + row(`${t.collected} (${t.payments(summary.paymentCount)})`, summary.totalCollected, true)
    + row(t.cash, summary.cash)
    + (summary.shopCash ? row(t.shopCash, summary.shopCash) : '')
    + row(t.easypaisa, summary.easypaisa)
    + row(t.jazzcash, summary.jazzcash)
    + row(t.bankOther, summary.bankOther)
    + row(t.installFees, summary.installationFees)
    + row(t.installCollected, summary.installationCollected)
    + (summary.installationUnknownCount ? sub(t.installUnknown(summary.installationUnknownCount)) : '')
    + (summary.installationNotWrittenCount ? sub(t.installNotWritten(summary.installationNotWrittenCount)) : '')
    + row(t.expenses, summary.expenses)
    + row(t.saad, summary.saadTotal)
    + row(t.netCash, summary.netCashInHand, true)
    + row(t.netDigital, summary.netDigitalBalance, true)
    + row(t.netTotal, summary.netTotal, true)
    + sub(t.expenseNote)
    + (summary.isEmpty ? sub(t.empty) : '')
    + `<button type="button" class="primary-button mcr-copy" data-mcr-action="copy">${escapeHtml(t.copy)}</button>`
    + '</div>';
}

/** Copy feedback words for the caller (toast text). */
export function monthlyCashCopyText(ok, lang) {
  const t = text(lang);
  return ok ? t.copied : t.copyFailed;
}
