/**
 * bill-amount-mismatch.js — Chief Gemini HAAN 2027-01-02 (16:01):
 * Bill raqam-package mismatch guard.
 *
 * Bill save/bhejne se pehle agar bill raqam customer ke package
 * (aur record shuda adjustment) se mail na khaye to saaf warning,
 * aur mahina aggregate ginti kitne mismatch roke gaye — sirf
 * aggregate board, zaati customer data board par kabhi nahi.
 * Ghalat raqam ka bill wasooli behes aur aamdani leak banata hai.
 *
 * Ek sach: package raqam applicablePriceForMonth (seasonal +
 * price schedule, auto-generator wala), warna saved selling
 * amount, warna bill form par chuna gaya package price. Bill
 * raqam dueAmount exact cents.
 *
 * Ghalat warning nahi:
 * - zero-priced/free bill (jaaan boojh kar Rs 0),
 * - record shuda adjustment: concession, referral credit, deposit
 *   offset, credit transfer in, bad-debt write-off, feeder-host
 *   credit, first-month waiver — bill raqam package minus
 *   adjustment ho to mail khata hai,
 * - sales tax aur late fee alag satar hain, dueAmount mein nahi,
 * - billing shuru honay wala mahina (prorata/partial) aur package
 *   change wala mahina: raqam package se kam ho sakti hai,
 * - advance adjustment bill raqam nahi badalta.
 *
 * Warning par rokna ya wajah ke saath jaan boojh kar save dono
 * raastay; aggregate ginti mein sirf qism (kam/zyada) aur farq
 * band jata hai, naam/number/account kabhi nahi.
 */
import { canonicalBillMonth, canonicalMoneyCents, isFreeConnectionCustomer } from './core.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { t } from './nav-language.js';
import { recordBillMismatchDecision } from './bill-mismatch-log.js';
export * from './bill-mismatch-log.js';

const ADJUSTMENT_FIELDS = [
  'concessionAmount', 'referralCreditAmount', 'depositOffsetAmount',
  'creditTransferInAmount', 'badDebtWriteOffAmount',
  'feederHostCreditAmount', 'firstMonthWaivedAmount',
];

function isRow(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Package raqam ek sach, cents mein, ya null. */
export function expectedPackageCents(customer, month, selectedPackagePrice = null) {
  const selected = canonicalMoneyCents(selectedPackagePrice);
  if (selected !== null && selected > 0) return selected;
  let price = null;
  try { price = applicablePriceForMonth(customer, month); } catch { price = null; }
  let cents = canonicalMoneyCents(price);
  if (cents === null || cents <= 0) cents = canonicalMoneyCents(customer?.monthlySellingAmount);
  return cents !== null && cents > 0 ? cents : null;
}

/**
 * Mismatch jaanch. Candidate { customer, month, dueAmount,
 * existingBill?, selectedPackagePrice?, isZeroPriced? }.
 * Wapas null agar mail khata hai ya jaanch mumkin nahi; warna
 * { kind:'mismatch', direction:'less'|'more', billCents,
 *   expectedCents, adjustmentCents, diffCents, month }.
 */
export function findBillAmountMismatch(candidate) {
  if (!isRow(candidate) || !isRow(candidate.customer)) return null;
  const customer = candidate.customer;
  const month = canonicalBillMonth(candidate.month);
  if (!month) return null;
  if (candidate.isZeroPriced === true || isFreeConnectionCustomer(customer)) return null;
  const billCents = canonicalMoneyCents(candidate.dueAmount);
  if (billCents === null || billCents <= 0) return null;
  const expectedCents = expectedPackageCents(customer, month, candidate.selectedPackagePrice);
  if (expectedCents === null) return null;
  const existing = isRow(candidate.existingBill) ? candidate.existingBill : null;
  let adjustmentCents = 0;
  if (existing) {
    for (const field of ADJUSTMENT_FIELDS) {
      const cents = canonicalMoneyCents(existing[field]);
      if (cents !== null && cents > 0) adjustmentCents += cents;
    }
  }
  const netExpectedCents = Math.max(0, expectedCents - adjustmentCents);
  if (billCents === expectedCents || billCents === netExpectedCents) return null;
  // Billing shuru wala mahina prorata ho sakta hai: kam raqam par
  // warning nahi, zyada par hai.
  const billingStartMonth = canonicalBillMonth(customer.billingStartMonth);
  if (billingStartMonth === month && billCents < netExpectedCents) return null;
  // Package change wala mahina: purani ya nayi qeemat dono jaiz.
  const schedule = Array.isArray(customer.monthlyPriceSchedule) ? customer.monthlyPriceSchedule : [];
  const changedThisMonth = schedule.some((entry) => canonicalBillMonth(entry?.effectiveMonth) === month);
  if (changedThisMonth && billCents < expectedCents) return null;
  return {
    kind: 'mismatch',
    direction: billCents < netExpectedCents ? 'less' : 'more',
    billCents,
    expectedCents,
    adjustmentCents,
    netExpectedCents,
    diffCents: Math.abs(billCents - netExpectedCents),
    month,
  };
}

export function buildBillMismatchConfirmOptions(mismatch, formatAmount, lang) {
  const fmt = typeof formatAmount === 'function' ? formatAmount : (v) => billMismatchMoney(Math.round(v * 100));
  const row = isRow(mismatch) ? mismatch : {};
  return {
    tone: 'warning',
    title: t('billmis_title', lang),
    subject: `${fmt((row.billCents ?? 0) / 100)} · ${row.month ?? ''}`,
    message: t(row.direction === 'more' ? 'billmis_message_more' : 'billmis_message_less', lang, {
      bill: fmt((row.billCents ?? 0) / 100),
      expected: fmt((row.netExpectedCents ?? row.expectedCents ?? 0) / 100),
      diff: fmt((row.diffCents ?? 0) / 100),
      month: row.month ?? '',
    }),
    confirmLabel: t('billmis_save_anyway', lang),
    cancelLabel: t('billmis_cancel', lang),
  };
}

/** Warning poochhein; faisla aggregate ginti mein jata hai. */
export function askBillMismatch(mismatch, formatAmount) {
  let ask;
  try {
    ask = (typeof window !== 'undefined' && typeof window.appConfirm === 'function')
      ? window.appConfirm(buildBillMismatchConfirmOptions(mismatch, formatAmount))
      : Promise.resolve(false);
  } catch {
    return Promise.resolve(false);
  }
  return Promise.resolve(ask)
    .then((result) => result === true || (typeof result === 'string' && result.trim().toLowerCase() === 'confirm'))
    .catch(() => false)
    .then((proceed) => {
      try { recordBillMismatchDecision(mismatch, proceed); } catch { /* ginti fail ho to flow nahi rukta */ }
      return proceed;
    });
}

