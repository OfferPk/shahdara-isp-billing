/**
 * closed-connection-bill-guard.js — Chief Gemini HAAN 2027-01-02
 * (18:01): band-connection par bill guard.
 *
 * Disconnected/archived, paused (us mahina), service offline ya
 * free connection walay customer ka naya priced bill save honay se
 * pehle saaf warning; rokna ya jaan boojh kar bill dono raastay.
 * Mahina aggregate ginti sirf, zaati data board/log mein kabhi nahi.
 *
 * Duplicate audit: auto-generator archived/free/paused mahina pehle
 * hi chhorta hai, magar manual bill save par koi warning nahi thi
 * aur service-offline customer ko generator bhi bill bana deta hai
 * — yehi asal gap hai, wohi bhara gaya hai, generator nahi chhua.
 *
 * Ghalat warning nahi:
 * - Disconnect se pehle ke mahina ka bill (purani islah) khamosh.
 * - Paused sirf usi mahina jab billing paused ho (isBillingPaused,
 *   generator wala wohi sach).
 * - Zero-priced/free bill save par warning nahi.
 * - Mojooda priced bill ki islah (edit) par warning nahi; naya ya
 *   unpriced se priced honay wala bill hi roka jata hai.
 */
import {
  canonicalBillMonth, isArchivedCustomer, isFreeConnectionCustomer,
  isPricedBill, serviceStatusBucket,
} from './core.js';
import { isBillingPaused } from './pause-billing.js';
import { t } from './nav-language.js';
import {
  CLOSED_BILL_LOG_KEY, closedBillBoard, closedBillBoardHtml,
  closedBillCsv, closedBillFilename, closedBillMoney, closedBillStyle,
  loadClosedBillLog, normalizeClosedBillLog, normalizeClosedBillRow,
  recordClosedBillDecision, recordClosedBillOutcome, saveClosedBillLog,
} from './closed-bill-log.js';

export {
  CLOSED_BILL_LOG_KEY, closedBillBoard, closedBillBoardHtml,
  closedBillCsv, closedBillFilename, closedBillMoney, closedBillStyle,
  loadClosedBillLog, normalizeClosedBillLog, normalizeClosedBillRow,
  recordClosedBillDecision, recordClosedBillOutcome, saveClosedBillLog,
};

export function findClosedConnectionBill({ customer, month, dueAmount, isZeroPriced, existingBill } = {}) {
  const billMonth = canonicalBillMonth(month);
  if (!customer || typeof customer !== 'object' || !billMonth) return null;
  if (isZeroPriced === true) return null;
  const amount = Number(dueAmount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  // Mojooda priced bill ki islah naya bill nahi hai.
  const existing = existingBill
    ?? (Array.isArray(customer.bills)
      ? customer.bills.find((bill) => canonicalBillMonth(bill?.month) === billMonth)
      : null);
  if (existing && isPricedBill(existing)) return null;

  let reason = null;
  if (isArchivedCustomer(customer)) {
    const archivedMonth = typeof customer.archivedAt === 'string'
      ? canonicalBillMonth(customer.archivedAt.slice(0, 7))
      : null;
    // Disconnect se pehle ka mahina purani islah ho sakta hai.
    if (!archivedMonth || billMonth >= archivedMonth) reason = 'archived';
  }
  if (!reason && isBillingPaused(customer, billMonth)) reason = 'paused';
  if (!reason && serviceStatusBucket(customer) === 'offline') reason = 'offline';
  if (!reason && isFreeConnectionCustomer(customer)) reason = 'free';
  if (!reason) return null;

  const now = new Date();
  return {
    kind: 'closed-connection-bill',
    reason,
    billMonth,
    month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
  };
}

export function buildClosedBillConfirmOptions(warning, lang) {
  const reason = warning?.reason ?? 'archived';
  return {
    title: t('closedbill_title', lang),
    subject: warning?.billMonth ?? '',
    message: t(`closedbill_message_${reason}`, lang, { month: warning?.billMonth ?? '' }),
    confirmLabel: t('closedbill_save_anyway', lang),
    cancelLabel: t('closedbill_cancel', lang),
    tone: 'warning',
  };
}

export async function askClosedBill(warning, storage) {
  const confirmFn = typeof window !== 'undefined' ? window.appConfirm : null;
  if (typeof confirmFn !== 'function') return true;
  const choice = await confirmFn(buildClosedBillConfirmOptions(warning));
  const proceed = choice === 'confirm' || choice === true;
  try { recordClosedBillDecision(warning, proceed, storage); } catch { /* aggregate ginti flow nahi rokti */ }
  return proceed;
}

export async function confirmNotClosedBill(candidate, storage) {
  const warning = findClosedConnectionBill(candidate);
  if (!warning) return true;
  return askClosedBill(warning, storage);
}
