import { addonChargeLinesOf, calculatePaymentAllocations, isAdvancePayment, manualBaqayaSettlementLinesOf, paymentAddonChargeCents, paymentManualBaqayaCents, paymentSenderLabel, paymentTicketChargeCents, prepayTermsOf, ticketChargeLinesOf } from './core.js';
import { advanceCreditForReceipt, advancePaymentTargetMonth } from './advance-payment.js';
import { lateFeeWaiverOf } from './late-fee-waiver.js';
import { looseChangeCreditCents } from './loose-change-credit.js';

import { classifyPackagePrice, validateBillPackageSnapshot } from './package-catalog.js';
import { SALES_TAX_RECEIPT_LABEL, salesTaxReceiptLine } from './package-sales-tax.js';
import { buildArrearsBreakdown, fifoAllocationForPayment } from './billing-cycle.js';
import { kistLineLabel, kistSchedule, sanitizeInstallmentPlan } from './installment-plan.js';
import { urduNameFor } from './urdu-names.js';
import { sanitizeDepositSettlement } from './hardware-custody.js';
import { depositOffsetEntryOf } from './deposit-to-bill-offset.js';
import { contributorSplitStatus, subContributorsOf } from './shared-router-contributors.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { t } from './nav-language.js';
import { remainderWaadaOf } from './waada-queue.js';
import { evaluateStarTimelyPayer, starReceiptThankYouNote } from './star-subscribers.js';
import { brandHeaderContentHtml, brandHeaderHtml, documentFooterHtml } from './document-branding.js';
import { receiptCodeForReceipt, receiptVerificationCode, verificationStampText } from './receipt-verifier.js';
import { formatReceiptDisplayNumber } from './receipt-sequence.js';
import { applyReceiptScript } from './receipt-script.js';
import { transactionPayerNameOf, transactionPayerReceiptField, transactionPayerReceiptFieldHtml } from './transaction-payer-name.js';
import { renderCustomWaTemplate } from './whatsapp-templates.js';
import { receiptTermsNoteHtml } from './receipt-terms.js';
import { formatReceiptMoney, formatReceiptMoneyFigure, netArrearsBalanceRupees } from './receipt-money.js';

export const PACKAGE_TERMS_NOTE = '📌 پیکیج کی اہم شرط:\nPKR 3,000 سے کم قیمت والے تمام پیکیجز محدود (Limited) پیکیجز ہیں۔ ان میں ڈیٹا کی ایک مقررہ حد ہوتی ہے، مثلاً 5 Mbps / 300 GB۔ مقررہ ڈیٹا حد مکمل ہونے پر انٹرنیٹ سروس بند ہو جائے گی۔ ان پیکیجز میں مکمل یا مستقل رفتار کی ضمانت بھی نہیں ہے۔\nPKR 3,000 اور اس سے زیادہ قیمت والے پیکیجز Unlimited ہیں اور ان میں مقررہ ڈیٹا حد لاگو نہیں ہوتی۔';
export const RECEIPT_URDU_NOTE = 'رسید برائے انٹرنیٹ بل ادائیگی - ادائیگی موصول ہوئی۔ شکریہ! بروقت سروس کے لیے ہر ماہ کی 5 تاریخ تک بل ادا فرمائیں۔';

export function generateReceiptNumber({ customerNumber, paymentDate, paymentId, billMonth } = {}) {
  // Only a strict calendar date / strict bill month may stamp the
  // number — an invalid date never invents a month like 2613.
  const strictDate = validStoredDate(paymentDate);
  const strictMonth = typeof billMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(billMonth.trim()) ? billMonth.trim() : '';
  const dateStr = (strictDate || (strictMonth ? `${strictMonth}-01` : '2026-01-01')).replace(/-/g, '').slice(2, 6);
  const custDigits = Number.isSafeInteger(customerNumber) && customerNumber > 0
    ? String(customerNumber)
    : (typeof customerNumber === 'string'
      ? customerNumber.trim().replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0)).replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
      : '');
  const custStr = (/^\d+$/.test(custDigits) && /[1-9]/.test(custDigits) ? custDigits : '0').padStart(4, '0');
  const idRaw = (typeof paymentId === 'string' || typeof paymentId === 'number') ? String(paymentId) : '';
  const idStr = idRaw ? idRaw.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '1001' : '1001';
  return `REC-${dateStr}-${custStr}-${idStr}`;
}

// QC Success Card Polish (2026-11-13): the card shows the SHORT form of a
// stored receipt number — the per-customer-per-month sequence only
// (RCPT-12-202611-03 -> RCPT-3) — because the user asked for simple
// sequential numbers on the card. DISPLAY-ONLY: the stored number is the
// payment's identity for receipt search, jump-to-receipt, reversal links,
// gap audit, reprints, the offline queue and WhatsApp drafts, so the full
// number is never rewritten — it stays in the card header's title and
// data-full-receipt-number attributes. Numbers outside the RCPT pattern
// (the REC- fallback, plain book integers) are returned as-is.
export function shortReceiptNumber(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  const match = raw.match(/^RCPT-\d+-\d{6}-(\d+)$/);
  if (!match) return raw;
  const seq = Number(match[1]);
  return Number.isSafeInteger(seq) && seq > 0 ? `RCPT-${seq}` : raw;
}

const text = value => typeof value === 'string' ? value.trim() : '';
const positiveAmount = value => {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
};
const cents = value => Math.round(Number(value) * 100);
const paymentOrder = (left, right) => String(left?.date ?? '').localeCompare(String(right?.date ?? ''));

// SISP-128: "Last 3 Payments" mini-history. A payment with no stored
// receipt number carries NO label at all (2026-11-12 fix): the old
// readable-date fallback (Intl medium date, the Recent Payments card's
// PR #471 precedent) printed the row's date twice in two formats on
// every surface, because history rows already print the date first.
// No number is ever invented here.
//
// historyRowLabel is the guard for rows built before that fix (their
// stored receiptLabel is the medium date): a label that IS the row's
// own date — day-first shape, or a medium date that parses back to it
// in local time — is dropped; any other label (a real receipt number)
// passes through unchanged.
export function historyRowLabel(row) {
  const label = typeof row?.receiptLabel === 'string' ? row.receiptLabel.trim() : '';
  if (!label) return '';
  const date = String(row?.date ?? '');
  const dayFirst = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (dayFirst && label === `${dayFirst[3]}/${dayFirst[2]}/${dayFirst[1]}`) return '';
  const parsed = Date.parse(label);
  if (!Number.isNaN(parsed)) {
    const parsedDate = new Date(parsed);
    const ymd = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`;
    if (ymd === date) return '';
  }
  return label;
}

/** Bilingual block heading, from the dictionary in both languages. */
export function receiptHistoryHeading() {
  return `${t('rcpt_hist_heading', 'en')} / ${t('rcpt_hist_heading', 'ur')}`;
}

/**
 * SISP-128: the customer's most recent recorded payments BEFORE the
 * payment a receipt is being built for (the current payment is the
 * receipt's subject and never appears inside its own history block).
 *
 * Selection rules (pinned by tests/receipt-mini-history.test.js):
 *  - Source is the customer's real ledger — every payment on every bill,
 *    the same records the profile history shows. Nothing is stored: the
 *    rows are derived at render, like the SISP-83-style receipt facts.
 *  - Voided payments (SISP-34 isVoidedPayment) are ALWAYS excluded, and
 *    the next older valid payment takes the freed slot.
 *  - Payments with a missing/malformed date cannot be ranked and are
 *    skipped (Recent Payments rule — never guessed).
 *  - Ranking is (date, ledger sequence): payments carry no time-of-day,
 *    so same-date ties keep bill-array / payment-array order, matching
 *    recent-payments.js. "Before" means ranking strictly before the
 *    current payment; with currentPayment = null (Quick Collect, where
 *    the caller passes the PRE-payment customer) every recorded payment
 *    ranks before the new one by construction.
 *  - All recorded payment kinds count (regular, advance, prepay,
 *    kist-carrying) — they are all payments in the ledger. The amount
 *    shown is the payment's own recorded `amount` (for a SISP-61 prepay
 *    that is the net cash, exactly what the profile history shows).
 *  - receiptRef is the display number — the global sequence as
 *    #NNNN when the record carries one, else the stored
 *    receiptNumber, else permanentReceiptNumber, else ''.
 *    receiptLabel is the same reference, or '' when the record
 *    stored none — never a date, never a generated number.
 *
 * @returns {Array<{date, amount, method, receiptRef, receiptLabel}>}
 *   newest first, at most 3 rows.
 */
export function buildReceiptPaymentHistory(customer, currentPayment = null, currentBillMonth = '') {
  const bills = Array.isArray(customer?.bills) ? customer.bills : [];
  const entries = [];
  let sequence = 0;
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object') continue;
    for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
      sequence += 1;
      if (!payment || typeof payment !== 'object') continue;
      entries.push({ payment, month: text(bill.month), sequence });
    }
  }
  const rankOf = (entry) => {
    const date = validStoredDate(entry.payment.date);
    return { date, sequence: entry.sequence };
  };
  const isCurrent = (entry) => entry.payment === currentPayment
    || (!!currentPayment?.id && entry.month === text(currentBillMonth) && entry.payment.id === currentPayment.id);
  let currentRank = null;
  if (currentPayment) {
    const found = entries.find(isCurrent);
    if (found) currentRank = rankOf(found);
  }
  const rows = [];
  const seenPayments = new Set();
  const seenPaymentIds = new Set();
  for (const entry of entries) {
    if (isCurrent(entry)) continue;
    if (isVoidedPayment(entry.payment)) continue;
    const date = validStoredDate(entry.payment.date);
    if (!date) continue;
    if (currentRank) {
      const before = date < currentRank.date
        || (date === currentRank.date && entry.sequence < currentRank.sequence);
      if (!before) continue;
    }
    // The same payment recorded twice (same object, or same id in the
    // same bill month) is one history row, never two.
    if (seenPayments.has(entry.payment)) continue;
    const paymentIdKey = (typeof entry.payment.id === 'string' || typeof entry.payment.id === 'number') && String(entry.payment.id) !== ''
      ? `${entry.month}\u0000${String(entry.payment.id)}` : '';
    if (paymentIdKey && seenPaymentIds.has(paymentIdKey)) continue;
    seenPayments.add(entry.payment);
    if (paymentIdKey) seenPaymentIds.add(paymentIdKey);
    const amountRaw = entry.payment.amount;
    const amountText = typeof amountRaw === 'string'
      ? amountRaw.trim().replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0)).replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
      : '';
    const amount = typeof amountRaw === 'number' && Number.isFinite(amountRaw) && amountRaw >= 0
      ? amountRaw
      : (/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(amountText) ? Number(amountText.replace(/,/g, '')) : 0);
    const receiptRef = formatReceiptDisplayNumber(entry.payment);
    rows.push({
      date,
      amount,
      method: text(entry.payment.method),
      receiptRef,
      receiptLabel: receiptRef,
      sequence: entry.sequence
    });
  }
  rows.sort((a, b) => b.date.localeCompare(a.date) || b.sequence - a.sequence);
  return rows.slice(0, 3).map(({ sequence: _sequence, ...row }) => row);
}

function packageAtServiceStart(customer, month) {
  const start = `${month}-01`;
  const history = (Array.isArray(customer?.packageHistory) ? customer.packageHistory : [])
    .filter(change => /^\d{4}-\d{2}-\d{2}$/.test(String(change?.date ?? '')))
    .sort((left, right) => left.date.localeCompare(right.date)
      || String(left.recordedAt ?? '').localeCompare(String(right.recordedAt ?? '')));
  if (!history.length) return text(customer?.packageSpeed);
  const changesByStart = history.filter(change => change.date <= start);
  if (changesByStart.length) return text(changesByStart.at(-1).newPackage);
  return text(history[0].oldPackage);
}

function validStoredDate(value) {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ? '' : date;
}

/**
 * Create a read-only receipt snapshot from a saved customer, bill month and payment.
 * Missing transaction references, package duration, data caps and period ends stay blank.
 * Payment status/balance are calculated only through this payment, not from later receipts.
 */
export function buildPaymentReceipt(customer, bill, payment) {
  if (!customer || !bill || !payment) throw new Error('A saved customer, bill and payment are required.');

  const packageSnapshot = validateBillPackageSnapshot(bill.packageSnapshot);
  const packageLabel = packageSnapshot?.label ?? packageAtServiceStart(customer, bill.month);
  const speedMatch = packageLabel.match(/\b(\d+(?:\.\d+)?)\s*Mbps\b/i);
  const billDue = positiveAmount(bill.dueAmount);
  const lateFee = positiveAmount(bill.lateFee) || 0;
  // SISP-30: an applied outage concession reduces what this receipt settles.
  // The bill amount itself is untouched; the concession is subtracted here so
  // the balance (and the PAID / PARTIAL seal) reflect the net due.
  const concessionAmount = positiveAmount(bill.concessionAmount) || 0;
  const concessionReason = text(bill.concessionReason);
  // SISP-40: an applied hamsaya referral credit reduces what this receipt
  // settles, exactly like the outage concession — the bill amount itself
  // is untouched; the credit is subtracted here so the balance (and the
  // PAID / PARTIAL seal) reflect the net due.
  const referralCreditAmount = positiveAmount(bill.referralCreditAmount) || 0;
  const referralCreditReason = text(bill.referralCreditReason);
  // SISP-50: a disconnection security-deposit offset waived part of this
  // bill — subtracted here exactly like the concession and the referral
  // credit, so the balance (and the PAID / PARTIAL seal) reflect the
  // amount the customer actually still owed.
  const depositOffsetAmount = positiveAmount(bill.depositOffsetAmount) || 0;
  const depositOffsetReason = text(bill.depositOffsetReason);
  // SISP-111: a cross-customer advance credit transfer satisfied part
  // of this bill with another customer's advance credit — subtracted
  // here exactly like the deposit offset, so the balance (and the
  // PAID / PARTIAL seal) reflect what the customer actually still
  // owed. It is printed as its own line below, never as a payment:
  // no cash moved when it was applied.
  const creditTransferInAmount = positiveAmount(bill.creditTransferInAmount) || 0;
  const creditTransferInReason = text(bill.creditTransferInReason);
  // SISP-101: a payment that waived the bill's late fee at collect time
  // carries the waiver on its own record (the bill's lateFee is already
  // zeroed, so the balance above needs no further subtraction — the
  // waived line is the audit trail, printed from the payment's stamp).
  const lateFeeWaiver = lateFeeWaiverOf(payment);
  const waivedAmount = lateFeeWaiver ? lateFeeWaiver.waivedAmount : 0;
  // SISP-97: a feeder-host bijli credit stamped by the billing cycle
  // waived part of this bill — subtracted here exactly like the
  // concession, the referral credit and the deposit offset, so the
  // balance (and the PAID / PARTIAL seal) reflect the net due.
  const feederHostCreditAmount = positiveAmount(bill.feederHostCreditAmount) || 0;
  const feederHostCreditReason = text(bill.feederHostCreditReason);
  // Polish #23: a first-month tag (🔖) waived this bill's whole gross —
  // subtracted here exactly like the concession, the referral credit and
  // the feeder-host credit, so the balance (and the PAID / PARTIAL seal)
  // reflect the net due. The bill amount itself is untouched.
  const firstMonthWaivedAmount = positiveAmount(bill.firstMonthWaivedAmount) || 0;
  const firstMonthWaivedReason = text(bill.firstMonthWaivedReason);
  const nominalPrice = packageSnapshot?.nominalPrice ?? billDue ?? positiveAmount(bill.priceSnapshot);
  // Polish #11: the sales tax recorded on this bill (integer cents),
  // read from the bill itself — never recomputed — so the receipt
  // shows exactly what was charged. Null on an untaxed bill.
  const salesTax = salesTaxReceiptLine(bill);
  const packageType = packageSnapshot?.packageType ?? classifyPackagePrice(nominalPrice);
  const customerBills = Array.isArray(customer.bills) ? customer.bills : [];
  const matchingBill = customerBills.find(row => row === bill || (row?.id && bill.id && row.id === bill.id)) ?? bill;
  const orderedPayments = [...(Array.isArray(matchingBill.payments) ? matchingBill.payments : [])].sort(paymentOrder);
  const selectedIndex = orderedPayments.findIndex(row => row === payment
    || (row?.id && payment.id && row.id === payment.id));

  let status = 'RECEIVED';
  // Chief 2026-12-28: was this bill already settled before this
  // payment? Then an advance payment is wholly the target month's
  // bill and the receipt billing month is that target month.
  let billCoveredBeforePayment = false;
  let balanceDueCents = null;
  // SISP-116: the derived advance credit THIS payment generated — the
  // "khula paisa" left over after every generated bill was settled,
  // read from the allocation engine's ledger row for this payment
  // (unappliedCreditCents, the figure advanceBalanceCents sums). It is
  // derived on every build, never stored: a manually typed overpayment
  // reports the same figure, and voiding the payment (the engine drops
  // voided rows) zeroes it exactly. Advance-tagged payments and
  // SISP-61 prepays stay 0 — their credit is already explained by
  // their own receipt treatment (a prepay's leftover also carries its
  // discount coverage, printed as Prepay Coverage above).
  let looseChangeCreditValue = 0;
  if (billDue !== null && selectedIndex >= 0) {
    const dueCents = Math.max(0, cents(billDue) + cents(lateFee) - cents(concessionAmount) - cents(referralCreditAmount) - cents(depositOffsetAmount) - cents(creditTransferInAmount) - cents(feederHostCreditAmount) - cents(firstMonthWaivedAmount));
    const allocations = calculatePaymentAllocations({ customers:[customer] });
    if (!isAdvancePayment(payment) && !prepayTermsOf(payment)) {
      const ledger = allocations.byPaymentId.get(payment.id);
      if (ledger && !ledger.billUnpriced) looseChangeCreditValue = looseChangeCreditCents(ledger) / 100;
    }
    const summary = allocations.forMonth(customer.id, matchingBill.month);
    const carryInCents = Math.min(dueCents, Math.max(0, Number(summary?.creditAppliedCents) || 0));
    // SISP-43: a receipt's balance math counts only the BILL portion of
    // each payment — the ticket-charge portion settled field work, not
    // this bill (the total cash received still prints as paidAmount).
    // SISP-106: the boost-charge portion is excluded identically.
    const billPortionCents = (row) => Math.max(0, cents(positiveAmount(row.amount) ?? 0) - paymentTicketChargeCents(row) - paymentAddonChargeCents(row) - paymentManualBaqayaCents(row));
    // FU4: SISP-34 voided payments settle nothing — a voided sibling
    // receipt (amount, discount and ticket-charge portions alike) never
    // counts toward what was received before this payment, and a voided
    // payment's own receipt contributes nothing itself, so the printed
    // balance/status agree with the allocation engine and Khata Doctor.

    const paidBeforeCents = orderedPayments.slice(0, selectedIndex)
      .filter(row => !isVoidedPayment(row))
      .reduce((sum, row) => sum + billPortionCents(row) + cents(positiveAmount(row.discount) ?? 0), 0);
    const thisEffectiveCents = isVoidedPayment(payment) ? 0 : billPortionCents(payment) + cents(positiveAmount(payment.discount) ?? 0);
    const receivedThroughCents = paidBeforeCents + thisEffectiveCents;
    // Polish #23: a zero due was never owed, so it cannot have been
    // "covered before this receipt" — the old `>=` was vacuously true
    // at dueCents 0 and stamped CREDIT RECEIVED on a bill that was
    // waived in full (tag, or a concession equalling the gross). A
    // zero-due receipt reads PAID, exactly like its PKR 0 balance label.
    const coveredBeforeReceipt = dueCents > 0 && carryInCents + paidBeforeCents >= dueCents;
    billCoveredBeforePayment = coveredBeforeReceipt || dueCents === 0;
    balanceDueCents = Math.max(0, dueCents - carryInCents - receivedThroughCents);
    if (coveredBeforeReceipt) status = 'CREDIT RECEIVED';
    else if (balanceDueCents === 0) status = 'PAID';
    else if (carryInCents + receivedThroughCents > 0) status = 'PARTIAL';
  }
  // Plan K: a voided payment's receipt is VOID, full stop. Before this
  // the voided row contributed 0 to the balance math (correct for
  // totals), but the status was still driven by sibling payments — a
  // reprint could show PAID (or CREDIT RECEIVED) for a payment that
  // was voided. The balance math above is untouched: only the status
  // is overridden, so totals never drift from the ledger.
  if (isVoidedPayment(payment)) status = 'VOID';

  const transactionId = text(payment.transactionId);
  // SISP-63: sender proof metadata display label
  // ("Hamza · Account last 4 digit: 3310", Chief 2027-01-01) —
  // '' on every payment without sender metadata, so receipts for those
  // payments stay byte-identical.
  const senderLabel = paymentSenderLabel(payment);
  const packageDuration = text(bill.packageDuration) || text(customer.packageDuration);
  const dataLimit = packageType === 'Limited'
    ? packageSnapshot?.dataLimit || text(bill.packageDataLimit) || text(customer.packageDataLimit)
    : '';
  const servicePeriodStart = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(bill.month ?? '')) ? `${bill.month}-01` : '';
  const packageDate = servicePeriodStart;
  const servicePeriodEnd = validStoredDate(bill.servicePeriodEnd);

  const permanentReceiptNumber = text(payment.receiptNumber) || generateReceiptNumber({
    customerNumber: customer.customerNumber,
    paymentDate: validStoredDate(payment.date),
    paymentId: payment.id,
    billMonth: bill.month
  });

  // SISP-120: evaluated once from the live ledger; never stored.
  const starTimelyPayer = evaluateStarTimelyPayer({ customers:[customer] }, customer).starred;

  const receiptCustomerId = Number.isSafeInteger(customer.customerNumber) && customer.customerNumber > 0 ? String(customer.customerNumber) : '';
  // SISP-83: tamper-evident verification code (VER: XXXX-XX), computed
  // at render from this receipt's own facts — never stored on the
  // payment, so a re-print on any device re-derives the identical code.
  const verificationCode = receiptVerificationCode({
    receiptId: permanentReceiptNumber,
    customerId: receiptCustomerId,
    amountPaid: positiveAmount(payment.amount),
    date: validStoredDate(payment.date)
  });

  return {
    customerName:text(customer.name),
    // SISP-26: Urdu-script name for the bilingual receipt header ('' when
    // no override/transliteration exists — the header then shows Roman only).
    customerNameUrdu:urduNameFor(customer),
    customerId: receiptCustomerId,
    // Receipt customer number (user ask 2026-12-02): the customer's own
    // phone, carried on the receipt object so every printed layout can
    // show it. '' when the customer has no phone — the layouts hide the
    // field entirely (no blank row, no 'Not recorded').
    customerPhone: text(customer.phone),
    // Polish #12: the customer's own area — mohalla first, zone after —
    // exactly the PNG receipt's derivation (png-receipt.js areaZone).
    // 'Not recorded' when neither is set, never a blank or a guess.
    // Every receipt surface reads it from here.
    area: [text(customer?.mohalla), text(customer?.zone)].filter(Boolean).join(', ') || 'Not recorded',
    paymentDate:validStoredDate(payment.date),
    transactionId,
    senderLabel,
    // Plan 378: the payer name, carried on the receipt object so every
    // printed layout can show who actually paid. '' when the payment
    // records no payer name — those receipts show only the customer.
    paidBy: transactionPayerNameOf(payment),
    receiptNumber: permanentReceiptNumber,
    permanentReceiptNumber,
    // QC receipt numbering: the payment's global sequence rides the
    // built receipt (null for legacy payments) so the preview/receipt
    // match and any consumer holding the built receipt can quote it.
    // The printed layouts keep reading receiptNumber above.
    receiptSequence: payment.receiptSequence ?? null,
    // SISP-83: 'XXXX-XX' — stamped on every layout as "VER: XXXX-XX".
    verificationCode,
    urduNote: RECEIPT_URDU_NOTE,
    package:packageLabel,
    speedMbps:packageSnapshot ? String(packageSnapshot.speedMbps) : speedMatch?.[1] ?? '',
    packageDuration,
    packageType,
    dataLimit,
    nominalPrice,
    // Polish #11: the tax recorded on the bill, in integer cents
    // (null when untaxed — the receipt prints no tax line then, never
    // PKR 0). Every receipt surface reads it from here.
    salesTaxCents: salesTax?.taxCents ?? null,
    lateFee,
    lateFeeReason: text(bill.lateFeeReason),
    concessionAmount,
    concessionReason,
    referralCreditAmount,
    referralCreditReason,
    depositOffsetAmount,
    depositOffsetReason,
    creditTransferInAmount,
    creditTransferInReason,
    // SISP-101: the late fee this payment waived (false / 0 on every
    // other receipt, so non-waiver receipts render exactly as before).
    lateFeeWaived: lateFeeWaiver !== null,
    waivedAmount,
    feederHostCreditAmount,
    feederHostCreditReason,
    // Polish #23: the first-month waiver on this bill (0 on every
    // untagged receipt, so non-tagged layouts stay byte-identical).
    firstMonthWaivedAmount,
    firstMonthWaivedReason,
    // SISP-43: billed ticket charges this payment settled (from the
    // payment's stamp), printed as their own lines on every receipt.
    ticketCharges: ticketChargeLinesOf(payment),
    ticketChargesTotal: ticketChargeLinesOf(payment).reduce((sum, line) => sum + line.amount, 0),
    // SISP-106: speed-boost add-on fees this payment settled (from the
    // payment's stamp), printed as their own lines the same way.
    addonCharges: addonChargeLinesOf(payment),
    addonChargesTotal: addonChargeLinesOf(payment).reduce((sum, line) => sum + line.amount, 0),
    // Owner feature (2026-10-29): manual baqaya this payment settled
    // (from the payment's stamp), printed as its own lines alongside
    // the ticket charges — the cash total (paidAmount) already includes
    // it; these lines only say what part of the cash cleared old dues.
    manualBaqayaSettlements: manualBaqayaSettlementLinesOf(payment),
    manualBaqayaTotal: manualBaqayaSettlementLinesOf(payment).reduce((sum, line) => sum + line.amount, 0),

    totalBilled: (nominalPrice !== null ? nominalPrice : 0) + lateFee + (salesTax?.taxCents ?? 0) / 100,
    // SISP-61: a multi-month prepay prints its three money lines
    // separately — gross coverage, the upfront discount, and the cash
    // actually paid (paidAmount above, which stays NET cash: the gross
    // is coverage, never cash collected). Null on every other receipt,
    // so non-prepay receipts stay byte-identical.
    prepay: (() => {
      const terms = prepayTermsOf(payment);
      if (!terms) return null;
      return { months: terms.months, gross: terms.gross, rate: terms.rate, startMonth: terms.startMonth, discount: positiveAmount(payment.discount) || 0, cashPaid: positiveAmount(payment.amount) };
    })(),
    // SISP-194: advance credit involved in this receipt — credit this
    // bill consumed, or credit this advance-tagged payment recorded,
    // plus the advance balance still held right after this payment.
    // Derived from the allocation engine by advance-payment.js; null
    // whenever no advance money is involved (and on prepay + voided
    // receipts), so those receipts render exactly as before.
    advanceCredit: advanceCreditForReceipt(customer, matchingBill, payment),
    // Chief 2026-12-28: the month an advance payment counts in,
    // printed on the receipt so a 28 December payment counting in
    // January says so. Null on ordinary payments (byte-identical).
    advanceTargetMonth: advancePaymentTargetMonth(payment),
    // Chief 2026-12-28: receipt billing month — an advance paid when
    // nothing was due IS the target month's bill (28 Dec, December
    // clear, advance for January -> Billing Month January). When the
    // origin bill still had a balance, the money settled that bill
    // first, so the billing month stays the origin month and only
    // the Advance For Month line names the target.
    billingMonth: (advancePaymentTargetMonth(payment) && billCoveredBeforePayment)
      ? advancePaymentTargetMonth(payment)
      : (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(bill.month ?? '')) ? String(bill.month) : ''),
    // SISP-126: the remainder waada set with this partial payment (from
    // the payment's stamp, read through the validating reader). Null on
    // every other receipt, so receipts without one render byte-identical.
    remainderWaada: remainderWaadaOf(payment),
    // SISP-116: khula-paisa change kept as advance credit (0 on every
    // ordinary receipt, so non-overpayment receipts stay byte-identical).
    looseChangeCredit: looseChangeCreditValue,
    discount: positiveAmount(payment.discount) || 0,
    discountReason: text(payment.discountReason),
    paidAmount:positiveAmount(payment.amount),
    paymentMethod:text(payment.method),
    packageDate,
    servicePeriodStart,
    servicePeriodEnd,
    status,
    balanceDueCents,
    // SISP-120: the Star Timely Payer thank-you line, derived live from
    // the customer's ledger by star-subscribers.js. Empty for everyone
    // else, so non-starred receipts render byte-identically.
    starTimelyPayer,
    starThankYouNote: starTimelyPayer ? starReceiptThankYouNote() : '',
    // SISP-2: itemized arrears breakdown for this bill month (package,
    // previous arrears, total due, paid applied, balance). Null when the
    // bill has no price — the breakdown needs a priced bill month.
    arrearsBreakdown: buildArrearsBreakdown(customer, bill),
    // SISP-33: FIFO split of this payment (arrears / package / kist) and
    // the remaining split right after it, derived from the bill's saved
    // payments — never stored on the receipt, so re-printing a receipt
    // always shows the split for the ledger as saved. fifoShow is false
    // for a plain package-only bill, where the split would be trivial.
    ...(() => {
      const fifo = fifoAllocationForPayment(customer, matchingBill, payment.id);
      if (!fifo) return { fifoAllocation: null, fifoRemaining: null, fifoShow: false };
      return { fifoAllocation: fifo.allocation, fifoRemaining: fifo.remaining, fifoShow: fifo.show };
    })(),
    // SISP-158: shared-router contributor split for THIS bill month,
    // computed with the receipt's through-this-payment discipline: only
    // payments up to and including this one (in the builder's date
    // order) count toward each neighbour's paid figure, exactly like
    // the status/balance math above. Null when the customer has no
    // contributors, so ordinary receipts stay byte-identical.
    contributorSplit: (() => {
      if (subContributorsOf(customer).length === 0) return null;
      const through = selectedIndex >= 0 ? orderedPayments.slice(0, selectedIndex + 1) : [];
      return contributorSplitStatus(customer, matchingBill, { price: nominalPrice ?? billDue, payments: through });
    })(),
    // SISP-128: "Last 3 Payments" mini-history — the customer's latest
    // recorded payments before this one (voided excluded), derived at
    // build time from the ledger and never stored. Empty array for a
    // first payment, so every receipt surface can omit the block and
    // render byte-identically to before.
    previousPayments: buildReceiptPaymentHistory(customer, payment, bill.month)
  };
}

// SISP-43: billed ticket charge rows for the HTML receipt layouts.
// Empty when the payment settled no ticket charge, so ordinary receipts
// render exactly as before.
// SISP-61: a prepay receipt shows its coverage as its own lines — the
// gross coverage bought and the upfront discount — alongside the PAID
// row (the cash actually received). The generic discount row is
// suppressed for prepay receipts so the discount prints exactly once.
const prepayReceiptRows = (receipt, formatAmount) => {
  if (!receipt.prepay) return '';
  const rows = [`<div class="receipt-field"><dt>Prepay Coverage / پیشگی کوریج (${receipt.prepay.months} months · from ${escapeHtml(receipt.prepay.startMonth)}):</dt><dd>${formatAmount(receipt.prepay.gross)}</dd></div>`];
  if (receipt.prepay.discount > 0) rows.push(`<div class="receipt-field"><dt>Prepay Discount / پیشگی رعایت:</dt><dd>-${formatAmount(receipt.prepay.discount)}</dd></div>`);
  return rows.join('');
};

// SISP-116: the khula-paisa line for the HTML receipt layouts — the
// change the customer left as next-month advance credit, printed next
// to the PAID row (which already shows the full cash received). Empty
// unless the payment generated credit, so ordinary receipts render
// exactly as before.
const looseChangeReceiptRows = (receipt, formatAmount) => {
  if (!(receipt?.looseChangeCredit > 0)) return '';
  return `<div class="receipt-field"><dt>Change Kept as Advance Credit / بقایا ایڈوانس کریڈٹ:</dt><dd>+${formatAmount(receipt.looseChangeCredit)}</dd></div>`;
};

const ticketChargeReceiptRows = (receipt, formatAmount) => {
  const lines = Array.isArray(receipt?.ticketCharges) ? receipt.ticketCharges : [];
  return lines.map((line) => `<div class="receipt-field"><dt>Murammat / Material Charge (${escapeHtml(line.ticketId)}):</dt><dd>${formatAmount(line.amount)}</dd></div>`).join('');
};

// Polish #11: the sales-tax line for the HTML receipt layouts — the
// tax recorded on the bill, printed beside the package price. Empty
// when the bill carries no tax, so untaxed receipts render exactly
// as before.
const salesTaxReceiptRows = (receipt, formatAmount) => {
  const taxCents = receipt?.salesTaxCents;
  if (taxCents === null || taxCents === undefined || typeof taxCents === 'boolean') return '';
  const value = Number(taxCents);
  if (!Number.isFinite(value) || value <= 0) return '';
  return `<div class="receipt-field"><dt>${escapeHtml(SALES_TAX_RECEIPT_LABEL)}:</dt><dd>+${formatAmount(value / 100)}</dd></div>`;
};

// SISP-194: the advance-credit pair — advance credit applied (to this
// bill, or recorded by this advance payment) and the advance balance
// still held after it. Empty when the receipt involves no advance
// money, so ordinary receipts render exactly as before.
const advanceCreditReceiptRows = (receipt, formatAmount) => {
  const credit = receipt?.advanceCredit;
  const targetRow = receipt?.advanceTargetMonth
    ? `<div class="receipt-field"><dt>Advance For Month / پیشگی کس مہینے کے لیے:</dt><dd>${escapeHtml(receipt.advanceTargetMonth)}</dd></div>` : '';
  if (!credit) return targetRow;
  return targetRow
    + `<div class="receipt-field"><dt>Advance Credit Applied / لاگو شدہ پیشگی کریڈٹ:</dt><dd>${formatAmount(credit.applied)}</dd></div>`
    + `<div class="receipt-field"><dt>Remaining Advance Balance / باقی پیشگی بیلنس:</dt><dd>${formatAmount(credit.remaining)}</dd></div>`;
};

// SISP-126: the remainder waada row for the HTML receipt layouts —
// "Baqi Rs. X • Waada: DATE" under the Baqi label. Empty when the payment
// set no remainder waada, so ordinary receipts render exactly as before.
const remainderWaadaReceiptRows = (receipt, formatAmount) => {
  if (!receipt?.remainderWaada) return '';
  return `<div class="receipt-field"><dt>Baqi / باقی رقم:</dt><dd>Rs. ${escapeHtml(formatReceiptMoneyFigure(receipt.remainderWaada.promiseAmount))} • Waada: ${escapeHtml(receipt.remainderWaada.promiseDate)}</dd></div>`;
};

// SISP-106: speed-boost add-on lines, beside the ticket-charge rows in
// every HTML layout. Empty for payments that settled no boost.
const addonChargeReceiptRows = (receipt, formatAmount) => {
  const lines = Array.isArray(receipt?.addonCharges) ? receipt.addonCharges : [];
  return lines.map((line) => `<div class="receipt-field"><dt>Speed Boost / سپیڈ بوسٹ (${escapeHtml(line.boostId)}):</dt><dd>${formatAmount(line.amount)}</dd></div>`).join('');
};
// Owner feature (2026-10-29): manual baqaya rows for the HTML receipt
// layouts. Empty when the payment settled no manual baqaya, so ordinary
// receipts render exactly as before.
const manualBaqayaReceiptRows = (receipt, formatAmount) => {
  const lines = Array.isArray(receipt?.manualBaqayaSettlements) ? receipt.manualBaqayaSettlements : [];
  return lines.map((line) => `<div class="receipt-field"><dt>Manual Baqaya / دستی بقایا (${escapeHtml(line.entryId)}):</dt><dd>${formatAmount(line.amount)}</dd></div>`).join('');

};

// SISP-4: kist breakdown rows for the HTML receipt layouts. Empty when the
// bill month carries no kist, so non-kist receipts render exactly as before.
const kistBreakdownRows = (breakdown, formatAmount, label) => {
  if (!breakdown || !(breakdown.kistAmount > 0)) return '';
  const detail = (Array.isArray(breakdown.kistLines) ? breakdown.kistLines : [])
    .map((line) => `<div class="receipt-field"><dt>${escapeHtml(kistLineLabel(line))}:</dt><dd>${formatAmount(line.amount)}</dd></div>`).join('');
  return `<div class="receipt-field"><dt>${label}:</dt><dd>${formatAmount(breakdown.kistAmount)}</dd></div>${detail}`;
};

// SISP-128: "Last 3 Payments" mini-history rows for the HTML receipt
// layouts. Empty when the customer has no earlier recorded payment, so
// first-payment receipts render byte-identically to before. This block
// is receipt BODY content: on every layout it sits above the Urdu note /
// terms footer (and above any future custom footer), never inside it.
const historyRowsOf = (receipt) => (Array.isArray(receipt?.previousPayments) ? receipt.previousPayments : [])
  .filter((row) => row && typeof row === 'object');
const paymentHistoryRowsHtml = (receipt, formatAmount) => historyRowsOf(receipt)
  .map((row) => `<div class="receipt-field"><dt>${escapeHtml(row.date)}:</dt><dd>${[formatAmount(row.amount), escapeHtml(row.method), escapeHtml(row.receiptLabel)].filter(Boolean).join(' · ')}</dd></div>`).join('');
const paymentHistoryBlockHtml = (receipt, formatAmount, divider) => {
  if (!historyRowsOf(receipt).length) return '';
  return `\n    <div class="receipt-divider">${divider}</div>`
    + `\n    <div class="receipt-field"><dt><strong>${escapeHtml(receiptHistoryHeading())}</strong></dt><dd></dd></div>`
    + `\n    ${paymentHistoryRowsHtml(receipt, formatAmount)}`;
};
// A4 carries a column header row (Date | Amount · Method · Receipt #)
// from the dictionary labels; the narrow thermal layouts keep the
// heading + rows only.
const paymentHistorySectionHtml = (receipt, formatAmount) => {
  if (!historyRowsOf(receipt).length) return '';
  const head = `<div class="receipt-field receipt-history-head"><dt>${escapeHtml(t('rcpt_hist_date', 'en'))} / ${escapeHtml(t('rcpt_hist_date', 'ur'))}</dt><dd>${escapeHtml(t('rcpt_hist_amount', 'en'))} · ${escapeHtml(t('rcpt_hist_method', 'en'))} · ${escapeHtml(t('rcpt_hist_receipt_no', 'en'))} / ${escapeHtml(t('rcpt_hist_amount', 'ur'))} · ${escapeHtml(t('rcpt_hist_method', 'ur'))} · ${escapeHtml(t('rcpt_hist_receipt_no', 'ur'))}</dd></div>`;
  return `\n  <div class="receipt-history"><h2>${escapeHtml(receiptHistoryHeading())}</h2><dl class="receipt-fields">${head}${paymentHistoryRowsHtml(receipt, formatAmount)}</dl></div>`;
};

// SISP-33: FIFO split rows for the HTML receipt layouts. Empty when the
// bill is package-only (fifoShow false) or the receipt carries no split,
// so non-FIFO receipts render exactly as before.
const fifoReceiptRows = (receipt, formatAmount) => {
  if (!receipt?.fifoShow || !receipt.fifoAllocation || !receipt.fifoRemaining) return '';
  const a = receipt.fifoAllocation;
  const r = receipt.fifoRemaining;
  return `<div class="receipt-field"><dt>FIFO taqseem / payment split:</dt><dd>Sabiqa Baqaya ${formatAmount(a.toArrears)} · Mahana Bill ${formatAmount(a.toPackage)} · Kist ${formatAmount(a.toKist)}</dd></div>`
    + `<div class="receipt-field"><dt>Baqi Sabiqa Baqaya:</dt><dd>${formatAmount(r.arrears)}</dd></div>`
    + `<div class="receipt-field"><dt>Baqi Mahana Bill:</dt><dd>${formatAmount(r.package)}</dd></div>`
    + `<div class="receipt-field"><dt>Baqi Kist:</dt><dd>${formatAmount(r.kist)}</dd></div>`;
};

// SISP-158: shared-router split rows for the HTML receipt layouts — who
// owes which part of this shared bill, how much of each part has been
// paid through this receipt, and what remains. Empty when the receipt
// carries no split (ordinary customers), so their receipts render
// exactly as before.
const contributorSplitReceiptRows = (receipt, formatAmount) => {
  const split = receipt?.contributorSplit;
  if (!split) return '';
  const line = (row, label) => `<div class="receipt-field"><dt>${escapeHtml(label)}:</dt><dd>Hissa ${formatAmount(row.share)} · Ada ${formatAmount(row.paid)} · Baqi ${formatAmount(row.remaining)}</dd></div>`;
  const rows = [`<div class="receipt-field"><dt><strong>Hamsaya Hissa Taqseem / حصہ تقسیم:</strong></dt><dd></dd></div>`];
  for (const row of split.rows) rows.push(line(row, `Hamsaya — ${row.name}`));
  rows.push(line(split.main, `Asal Customer — ${split.main.name}`));
  return rows.join('');
};

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// SISP-120: one thank-you paragraph shared by all three HTML layouts.
// Empty unless buildPaymentReceipt derived the star for this customer.
const starThankYouReceiptHtml = (receipt) => receipt?.starThankYouNote
  ? `<p class="receipt-reminder receipt-star-thanks">${escapeHtml(receipt.starThankYouNote)}</p>`
  : '';

/**
 * SISP-71 bridge — the operator-customized Template Studio "Payment
 * Received" text for a payment ({totalDue} = the amount just received),
 * or null when the studio template is untouched so callers keep the
 * built-in receipt wording. Pass the list from getWaTemplates().
 */
export function buildReceiptPaymentReceivedMessage(customer, payment, templates = null) {
  return renderCustomWaTemplate(templates, 'paymentReceived', customer, {
    totalDue: payment?.amount ?? payment?.totalDue ?? null
  }, 'roman');
}

/**
 * SISP-71 bridge — the operator-customized Template Studio "Bill
 * Generated" text used as the bill notice for a customer, or null when
 * the studio template is untouched so callers keep the built-in wording.
 * extras may carry { totalDue, zone, package } overrides.
 */
export function buildReceiptBillNoticeMessage(customer, extras = {}, templates = null) {
  return renderCustomWaTemplate(templates, 'billGenerated', customer, extras, 'roman');
}

/**
 * Generate formatted, printable receipt markup supporting A4, 80mm thermal, and 58mm thermal layouts.
 * @param {Object} receipt - Output of buildPaymentReceipt
 * @param {Object} [options]
 * @param {string} [options.format='a4'] - 'a4' | 'thermal-80' | 'thermal-58'
 * @param {string} [options.businessName='Shahdara ISP']
 * @param {string} [options.businessPhone='0300-1234567']
 * @param {string} [options.areaName='Shahdara, Islamabad']
 * @returns {string} HTML markup
 */
export function generatePaymentReceiptHtml(receipt, {
  format = 'a4',
  businessName = 'Shahdara ISP',
  businessPhone = '0300-1234567',
  areaName = 'Shahdara, Islamabad',
  receiptFooter = null,
  // Plan 168: print-time script choice. Anything other than 'urdu'
  // renders exactly as before; 'urdu' re-labels the fields in Urdu
  // script without touching any stored value.
  script = 'roman',
  // Plan 571: reprint count for this sheet, as recorded by the print
  // path. 0 or absent means the original sheet; the stamp renders
  // only when the count is above 0, so non-reprint layouts stay
  // byte-identical.
  reprintCount = 0
} = {}) {
  if (!receipt) return '';

  // Plan Q: one brand header/footer system. The header data (brand,
  // canonical bilingual title, meta line) comes from
  // document-branding.js, and the footer is that module's thank-you
  // line + the SISP-96 studio footer block. Each layout keeps its own
  // thank-you wording; only the structure is shared. The brand object
  // below is passed to every header/footer builder in this function.
  const brand = { businessName, businessPhone, areaName };
  const headerFor = (documentNumberLabel, variant, extra = {}) => brandHeaderContentHtml(brand, {
    document: 'payment-receipt', documentNumber: formatReceiptDisplayNumber(receipt) || receipt.receiptNumber,
    documentNumberLabel, variant, ...extra
  });
  const footerFor = (thankYou) => documentFooterHtml(receiptFooter, { thankYou });

  // SISP-26 bilingual receipt name header: "Urdu name (Roman name)" when an
  // Urdu rendering exists and differs from the Roman name, else Roman only.
  // Receipts built before this field existed (no customerNameUrdu key) render
  // Roman only — the header never drops the saved Roman name.
  const displayName = receipt.customerNameUrdu && receipt.customerNameUrdu !== receipt.customerName
    ? `${receipt.customerNameUrdu} (${receipt.customerName})`
    : receipt.customerName;

  // Plan 555: the ONE shared receipt money format (receipt-money.js,
  // modelled on formatPKR in core.js) — en-PK min-0/max-2, so 292.5
  // prints as PKR 292.50 everywhere, and a missing figure renders as
  // "—", never an invented PKR 0.
  const formatAmount = (val) => formatReceiptMoney(val);

  const status = receipt.status || 'RECEIVED';
  // SISP-83: the VER stamp. Receipts from buildPaymentReceipt carry the
  // code; for a hand-built receipt object the code is re-derived from
  // its own fields, so every printed layout is stamped.
  const verStamp = verificationStampText(receipt.verificationCode || receiptCodeForReceipt(receipt));
  const statusClass = status === 'PAID' ? 'receipt-status-paid' : status === 'PARTIAL' ? 'receipt-status-partial' : status === 'VOID' ? 'receipt-status-void' : '';
  // Plan K: the VOID stamp, printed in every layout's header (plus the
  // Status row and, on A4, the circular mark) so a voided reprint can
  // never be mistaken for a live receipt. '' on every other receipt,
  // so non-void layouts stay byte-identical.
  const voidStampHtml = status === 'VOID' ? '<div class="receipt-void-stamp">VOID — This payment was voided and counts as no payment</div>' : '';
  // Plan 571: the REPRINT stamp, mirroring the Plan K VOID stamp
  // above. The count is the number of reprint-log entries for this
  // receipt AFTER the current print was recorded (D7(a)) — 0 means
  // the original sheet, so the stamp is '' there and non-reprint
  // layouts stay byte-identical. It carries the original receipt
  // number and the count (REPRINT ×1 on the second sheet, D3(a)).
  const reprintStampHtml = reprintCount > 0 ? `<div class="receipt-reprint-stamp">REPRINT ×${reprintCount} — Receipt #: ${escapeHtml(formatReceiptDisplayNumber(receipt) || receipt.receiptNumber)}</div>` : '';
  // Plan 555: an unknown balance is a dash, never an invented PKR 0.
  const balanceStr = receipt.balanceDueCents === null ? '—' : formatAmount(receipt.balanceDueCents / 100);
  const balanceLabel = receipt.balanceDueCents === 0 ? 'PKR 0 (مکمل ادا شدہ / Paid)' : `${balanceStr} (بقایا جات / Due)`;
  // Balance 0 hide (Chief 2026-12-20): zero balance ki line kisi
  // layout mein nahi; baqi ho to red/status rang mein saaf dikhti hai.
  const showBalance = receipt.balanceDueCents !== 0;
  const netBalance = netArrearsBalanceRupees(receipt);
  // Duplicate speed: package naam mein speed ho to dobara nahi.
  const packageHasSpeed = /\b\d+(?:\.\d+)? ?Mbps\b/i.test(String(receipt.package || ''));
  const speedSuffix = receipt.speedMbps && !packageHasSpeed ? ` (${receipt.speedMbps} Mbps)` : '';

  // Plan 553: the honest totals. totalBilled is the GROSS (nominal price
  // + late fee + tax) — it never subtracts the printed deductions — so
  // the net payable is the gross minus every printed deduction. The
  // late-fee waiver is NOT one of them: SISP-101 zeroes the bill's
  // lateFee when a waiver exists, so the waived late fee was never
  // inside the gross — subtracting it would double-count it. The
  // total rows appear whenever ANY adjustment exists (tax, late fee,
  // waiver, discount, concession, referral, deposit offset, credit
  // transfer, feeder-host credit); a plain receipt shows no total row,
  // because the Billed figure already is the total. A hand-built
  // receipt without totalBilled reads as PKR 0, never PKR NaN.
  const receiptDeductions = (receipt.discount > 0 ? receipt.discount : 0)
    + (receipt.concessionAmount > 0 ? receipt.concessionAmount : 0)
    + (receipt.referralCreditAmount > 0 ? receipt.referralCreditAmount : 0)
    + (receipt.depositOffsetAmount > 0 ? receipt.depositOffsetAmount : 0)
    + (receipt.creditTransferInAmount > 0 ? receipt.creditTransferInAmount : 0)
    + (receipt.feederHostCreditAmount > 0 ? receipt.feederHostCreditAmount : 0)
    + (receipt.firstMonthWaivedAmount > 0 ? receipt.firstMonthWaivedAmount : 0);
  const hasReceiptTotalAdjustments = (receipt.salesTaxCents > 0) || receipt.lateFee > 0
    || receipt.waivedAmount > 0 || receiptDeductions > 0;
  const grossBilled = Number(receipt.totalBilled) || 0;
  const netPayable = grossBilled - receiptDeductions;

  if (format === 'thermal-58') {
    // Plan Q: the shared thermal header — the canonical bilingual
    // title replaces the old Urdu-only "(58mm)" title, and the number
    // label is the same "Receipt #:" as thermal-80 (the width already
    // lives in data-receipt-format and the article class).
    return applyReceiptScript(`<article class="receipt-sheet thermal-receipt thermal-58" data-receipt-format="thermal-58">
  <header class="receipt-head">
    ${headerFor('Receipt #:', 'thermal')}
    ${voidStampHtml}
    ${reprintStampHtml}
  </header>
  <div class="receipt-divider">--------------------------------</div>
  <dl class="receipt-fields">
    <div class="receipt-field"><dt>Date / تاریخ:</dt><dd>${escapeHtml(receipt.paymentDate)}</dd></div>
    ${receipt.nextDueDate ? `<div class="receipt-field"><dt>Next due date / اگلی آخری تاریخ:</dt><dd>${escapeHtml(receipt.nextDueDate)}</dd></div>` : ''}
    <div class="receipt-field"><dt>Cust ID / کھاتہ:</dt><dd>#${escapeHtml(receipt.customerId)}</dd></div>
    <div class="receipt-field"><dt>Name / صارف:</dt><dd>${escapeHtml(displayName)}</dd></div>
    ${receipt.senderLabel ? `<div class="receipt-field"><dt>Sender:</dt><dd>${escapeHtml(receipt.senderLabel)}</dd></div>` : ''}
    ${receipt.customerPhone ? `<div class="receipt-field"><dt>Number / نمبر:</dt><dd dir="ltr"><bdi>${escapeHtml(receipt.customerPhone)}</bdi></dd></div>` : ''}
    <div class="receipt-field"><dt>Area / علاقہ:</dt><dd>${escapeHtml(receipt.area || 'Not recorded')}</dd></div>
    <div class="receipt-field"><dt>Package / پیکیج:</dt><dd>${escapeHtml(receipt.package)}</dd></div>
    <div class="receipt-field"><dt>Month / بل ماہ:</dt><dd>${escapeHtml(receipt.billingMonth || (receipt.servicePeriodStart ? receipt.servicePeriodStart.slice(0, 7) : ''))}</dd></div>
    <div class="receipt-field"><dt>Method / طریقہ:</dt><dd>${escapeHtml(receipt.paymentMethod)}</dd></div>
    ${receipt.transactionId ? `<div class="receipt-field"><dt>Txn ID:</dt><dd dir="ltr"><bdi>${escapeHtml(receipt.transactionId)}</bdi></dd></div>` : ''}
    ${transactionPayerReceiptFieldHtml(receipt, 'Paid by')}
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt>Billed / بل رقم:</dt><dd>${formatAmount(receipt.nominalPrice)}</dd></div>
    ${salesTaxReceiptRows(receipt, formatAmount)}
    ${receipt.lateFee > 0 ? `<div class="receipt-field"><dt>Late Surcharge:</dt><dd>+${formatAmount(receipt.lateFee)}</dd></div>` : ''}
    ${receipt.waivedAmount > 0 ? `<div class="receipt-field"><dt>Late Fee Waived:</dt><dd>-${formatAmount(receipt.waivedAmount)}</dd></div>` : ''}
    ${prepayReceiptRows(receipt, formatAmount)}
    ${receipt.discount > 0 && !receipt.prepay ? `<div class="receipt-field"><dt>Discount / رعایت:</dt><dd>-${formatAmount(receipt.discount)}</dd></div>` : ''}
    ${receipt.concessionAmount > 0 ? `<div class="receipt-field"><dt>Outage Concession / رعایت:</dt><dd>-${formatAmount(receipt.concessionAmount)}${receipt.concessionReason ? ` (${escapeHtml(receipt.concessionReason)})` : ''}</dd></div>` : ''}
    ${receipt.referralCreditAmount > 0 ? `<div class="receipt-field"><dt>Referral Credit / ہمسایہ ریفرل:</dt><dd>-${formatAmount(receipt.referralCreditAmount)}${receipt.referralCreditReason ? ` (${escapeHtml(receipt.referralCreditReason)})` : ''}</dd></div>` : ''}
    ${receipt.depositOffsetAmount > 0 ? `<div class="receipt-field"><dt>Security Deposit Offset / سیکیورٹی ڈپازٹ تصفیہ:</dt><dd>-${formatAmount(receipt.depositOffsetAmount)}</dd></div>` : ''}
    ${receipt.creditTransferInAmount > 0 ? `<div class="receipt-field"><dt>Advance Credit Transfer / ایڈوانس کریڈٹ ٹرانسفر:</dt><dd>-${formatAmount(receipt.creditTransferInAmount)}</dd></div>` : ''}
    ${receipt.feederHostCreditAmount > 0 ? `<div class="receipt-field"><dt>Feeder Host Credit / فیڈر ہوسٹ کریڈٹ:</dt><dd>-${formatAmount(receipt.feederHostCreditAmount)}${receipt.feederHostCreditReason ? ` (${escapeHtml(receipt.feederHostCreditReason)})` : ''}</dd></div>` : ''}
    ${receipt.firstMonthWaivedAmount > 0 ? `<div class="receipt-field"><dt>First month included / پہلا مہینہ شامل ہے:</dt><dd>-${formatAmount(receipt.firstMonthWaivedAmount)}${receipt.firstMonthWaivedReason ? ` (${escapeHtml(receipt.firstMonthWaivedReason)})` : ''}</dd></div>` : ''}
    ${ticketChargeReceiptRows(receipt, formatAmount)}
    ${addonChargeReceiptRows(receipt, formatAmount)}
    ${manualBaqayaReceiptRows(receipt, formatAmount)}
    ${hasReceiptTotalAdjustments ? `<div class="receipt-field"><dt>Total Gross Payable / کل واجب الادا (gross):</dt><dd>${formatAmount(grossBilled)}</dd></div>` : ''}
    ${receiptDeductions > 0 ? `<div class="receipt-field"><dt>Total Payable / کل واجب الادا:</dt><dd>${formatAmount(netPayable)}</dd></div>` : ''}

    ${receipt.arrearsBreakdown ? `<div class="receipt-field"><dt>Mahana Package:</dt><dd>${formatAmount(receipt.arrearsBreakdown.packageAmount)}</dd></div>${kistBreakdownRows(receipt.arrearsBreakdown, formatAmount, 'Kist')}<div class="receipt-field"><dt>Sabiqa Baqaya:</dt><dd>${formatAmount(receipt.arrearsBreakdown.previousArrears)}</dd></div><div class="receipt-field"><dt>Kul Qabil-e-Ada:</dt><dd>${formatAmount(receipt.arrearsBreakdown.totalDue)}</dd></div><div class="receipt-field"><dt>Wusool Paya:</dt><dd>${formatAmount(receipt.arrearsBreakdown.paidAmount)}</dd></div>${netBalance > 0 ? `<div class="receipt-field"><dt>Baqi Rehta:</dt><dd>${formatAmount(netBalance)}</dd></div>` : ''}` : ''}
    ${fifoReceiptRows(receipt, formatAmount)}
    ${advanceCreditReceiptRows(receipt, formatAmount)}
    ${contributorSplitReceiptRows(receipt, formatAmount)}
    <div class="receipt-field receipt-paid-field"><dt><strong>PAID / موصولہ:</strong></dt><dd><strong>${formatAmount(receipt.paidAmount)}</strong></dd></div>
    ${looseChangeReceiptRows(receipt, formatAmount)}
    ${showBalance ? `<div class="receipt-field receipt-balance-field"><dt><strong>Balance / بقایا:</strong></dt><dd class="${statusClass}"><strong>${balanceLabel}</strong></dd></div>` : ''}
    <div class="receipt-field"><dt>Status / کیفیت:</dt><dd class="${statusClass}">${escapeHtml(status)}</dd></div>${paymentHistoryBlockHtml(receipt, formatAmount, '--------------------------------')}
    ${remainderWaadaReceiptRows(receipt, formatAmount)}
    ${verStamp ? `<div class="receipt-field"><dt>Verify / تصدیق:</dt><dd><strong>${escapeHtml(verStamp)}</strong></dd></div>` : ''}
  </dl>
  <div class="receipt-divider">--------------------------------</div>
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">${escapeHtml(RECEIPT_URDU_NOTE)}</div>
  ${receiptTermsNoteHtml()}
  ${starThankYouReceiptHtml(receipt)}
  ${(status === 'PAID' || status === 'PARTIAL') ? '<p class="receipt-reminder">⚠️ Please pay by the 5th of each calendar month to avoid service interruption. Thanks 🥰</p>' : ''}
  <footer class="receipt-terms">
    <p dir="rtl" lang="ur">${escapeHtml(PACKAGE_TERMS_NOTE).replaceAll('\n', '<br>')}</p>
    ${footerFor('* شکریہ! ❤ Shahdara ISP *')}
  </footer>
</article>`, script);
  }

  if (format === 'thermal-80' || format === 'thermal') {
    return applyReceiptScript(`<article class="receipt-sheet thermal-receipt thermal-80" data-receipt-format="thermal-80">
  <header class="receipt-head">
    ${headerFor('Receipt #:', 'thermal')}
    ${voidStampHtml}
    ${reprintStampHtml}
  </header>
  <div class="receipt-divider">================================</div>
  <dl class="receipt-fields">
    <div class="receipt-field"><dt>Payment Date / تاریخ ادائیگی:</dt><dd>${escapeHtml(receipt.paymentDate)}</dd></div>
    ${receipt.nextDueDate ? `<div class="receipt-field"><dt>Next due date / اگلی آخری تاریخ:</dt><dd>${escapeHtml(receipt.nextDueDate)}</dd></div>` : ''}
    <div class="receipt-field"><dt>Customer ID / کھاتہ نمبر:</dt><dd>#${escapeHtml(receipt.customerId)}</dd></div>
    <div class="receipt-field"><dt>Customer Name / صارف کا نام:</dt><dd>${escapeHtml(displayName)}</dd></div>
    ${receipt.senderLabel ? `<div class="receipt-field"><dt>Sender / بھیجنے والا:</dt><dd>${escapeHtml(receipt.senderLabel)}</dd></div>` : ''}
    ${receipt.customerPhone ? `<div class="receipt-field"><dt>Customer Number / کسٹمر نمبر:</dt><dd dir="ltr"><bdi>${escapeHtml(receipt.customerPhone)}</bdi></dd></div>` : ''}
    <div class="receipt-field"><dt>Area / علاقہ:</dt><dd>${escapeHtml(receipt.area || 'Not recorded')}</dd></div>
    <div class="receipt-field"><dt>Package / پیکیج پلان:</dt><dd>${escapeHtml(receipt.package)}${speedSuffix}</dd></div>
    <div class="receipt-field"><dt>Billing Month / بل کا مہینہ:</dt><dd>${escapeHtml(receipt.billingMonth || (receipt.servicePeriodStart ? receipt.servicePeriodStart.slice(0, 7) : ''))}</dd></div>
    <div class="receipt-field"><dt>Payment Method / طریقہ کار:</dt><dd>${escapeHtml(receipt.paymentMethod)}</dd></div>
    ${receipt.transactionId ? `<div class="receipt-field"><dt>Transaction ID / ٹرانزیکشن نمبر:</dt><dd dir="ltr"><bdi>${escapeHtml(receipt.transactionId)}</bdi></dd></div>` : ''}
    ${transactionPayerReceiptFieldHtml(receipt, 'Paid by / ادا کنندہ')}
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt>Monthly Fee / ماہانہ واجبات:</dt><dd>${formatAmount(receipt.nominalPrice)}</dd></div>
    ${salesTaxReceiptRows(receipt, formatAmount)}
    ${receipt.lateFee > 0 ? `<div class="receipt-field"><dt>Late Surcharge / تاخیری فیس:</dt><dd>+${formatAmount(receipt.lateFee)}</dd></div>` : ''}
    ${receipt.waivedAmount > 0 ? `<div class="receipt-field"><dt>Late Fee Waived / تاخیری فیس معاف:</dt><dd>-${formatAmount(receipt.waivedAmount)}</dd></div>` : ''}
    ${prepayReceiptRows(receipt, formatAmount)}
    ${receipt.discount > 0 && !receipt.prepay ? `<div class="receipt-field"><dt>Concession / رعایت بل:</dt><dd>-${formatAmount(receipt.discount)}${receipt.discountReason ? ` (${escapeHtml(receipt.discountReason)})` : ''}</dd></div>` : ''}
    ${receipt.concessionAmount > 0 ? `<div class="receipt-field"><dt>Outage Concession / رعایت:</dt><dd>-${formatAmount(receipt.concessionAmount)}${receipt.concessionReason ? ` (${escapeHtml(receipt.concessionReason)})` : ''}</dd></div>` : ''}
    ${receipt.referralCreditAmount > 0 ? `<div class="receipt-field"><dt>Referral Credit / ہمسایہ ریفرل:</dt><dd>-${formatAmount(receipt.referralCreditAmount)}${receipt.referralCreditReason ? ` (${escapeHtml(receipt.referralCreditReason)})` : ''}</dd></div>` : ''}
    ${receipt.depositOffsetAmount > 0 ? `<div class="receipt-field"><dt>Security Deposit Offset / سیکیورٹی ڈپازٹ تصفیہ:</dt><dd>-${formatAmount(receipt.depositOffsetAmount)}</dd></div>` : ''}
    ${receipt.creditTransferInAmount > 0 ? `<div class="receipt-field"><dt>Advance Credit Transfer / ایڈوانس کریڈٹ ٹرانسفر:</dt><dd>-${formatAmount(receipt.creditTransferInAmount)}</dd></div>` : ''}
    ${receipt.feederHostCreditAmount > 0 ? `<div class="receipt-field"><dt>Feeder Host Credit / فیڈر ہوسٹ کریڈٹ:</dt><dd>-${formatAmount(receipt.feederHostCreditAmount)}${receipt.feederHostCreditReason ? ` (${escapeHtml(receipt.feederHostCreditReason)})` : ''}</dd></div>` : ''}
    ${receipt.firstMonthWaivedAmount > 0 ? `<div class="receipt-field"><dt>First month included / پہلا مہینہ شامل ہے:</dt><dd>-${formatAmount(receipt.firstMonthWaivedAmount)}${receipt.firstMonthWaivedReason ? ` (${escapeHtml(receipt.firstMonthWaivedReason)})` : ''}</dd></div>` : ''}
    ${ticketChargeReceiptRows(receipt, formatAmount)}
    ${addonChargeReceiptRows(receipt, formatAmount)}
    ${manualBaqayaReceiptRows(receipt, formatAmount)}
    ${hasReceiptTotalAdjustments ? `<div class="receipt-field"><dt>Total Gross Payable / کل واجب الادا (gross):</dt><dd>${formatAmount(grossBilled)}</dd></div>` : ''}
    ${receiptDeductions > 0 ? `<div class="receipt-field"><dt>Total Payable / کل واجب الادا:</dt><dd>${formatAmount(netPayable)}</dd></div>` : ''}

    ${receipt.arrearsBreakdown ? `<div class="receipt-field"><dt>Mahana Package / ماہانہ پیکیج:</dt><dd>${formatAmount(receipt.arrearsBreakdown.packageAmount)}</dd></div>${kistBreakdownRows(receipt.arrearsBreakdown, formatAmount, 'Kist / قسط')}<div class="receipt-field"><dt>Sabiqa Baqaya / سابقہ بقایا:</dt><dd>${formatAmount(receipt.arrearsBreakdown.previousArrears)}</dd></div><div class="receipt-field"><dt>Kul Qabil-e-Ada / کل قابل ادا:</dt><dd>${formatAmount(receipt.arrearsBreakdown.totalDue)}</dd></div><div class="receipt-field"><dt>Wusool Paya / وصول پایا:</dt><dd>${formatAmount(receipt.arrearsBreakdown.paidAmount)}</dd></div>${netBalance > 0 ? `<div class="receipt-field"><dt>Baqi Rehta / باقی رہتا:</dt><dd>${formatAmount(netBalance)}</dd></div>` : ''}` : ''}
    ${fifoReceiptRows(receipt, formatAmount)}
    ${advanceCreditReceiptRows(receipt, formatAmount)}
    ${contributorSplitReceiptRows(receipt, formatAmount)}
    <div class="receipt-field receipt-paid-field"><dt><strong>Amount Received / رقم موصول:</strong></dt><dd><strong>${formatAmount(receipt.paidAmount)}</strong></dd></div>
    ${looseChangeReceiptRows(receipt, formatAmount)}
    ${showBalance ? `<div class="receipt-field receipt-balance-field"><dt><strong>Balance Due / باقی واجبات:</strong></dt><dd class="${statusClass}"><strong>${balanceLabel}</strong></dd>` : ''}
    <div class="receipt-field"><dt>Receipt Status / بل کی حالت:</dt><dd class="${statusClass}"><strong>${escapeHtml(status)}</strong></dd></div>${paymentHistoryBlockHtml(receipt, formatAmount, '--------------------------------')}
    ${remainderWaadaReceiptRows(receipt, formatAmount)}
    ${verStamp ? `<div class="receipt-field"><dt>Verify / تصدیق:</dt><dd><strong>${escapeHtml(verStamp)}</strong></dd></div>` : ''}
  </dl>
  <div class="receipt-divider">================================</div>
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">
    <p><strong>نوٹ:</strong> ${escapeHtml(RECEIPT_URDU_NOTE)}</p>
  </div>
  ${receiptTermsNoteHtml()}
  ${starThankYouReceiptHtml(receipt)}
  ${(status === 'PAID' || status === 'PARTIAL') ? '<p class="receipt-reminder">⚠️ Please pay by the 5th of each calendar month to avoid service interruption. Thanks 🥰</p>' : ''}
  <footer class="receipt-terms">
    <p dir="rtl" lang="ur">${escapeHtml(PACKAGE_TERMS_NOTE).replaceAll('\n', '<br>')}</p>
    ${footerFor('*** برائے مہربانی رسید سنبھال کر رکھیں۔ شکریہ! ❤ ***')}
  </footer>
</article>`, script);
  }

  // Default: A4 Layout
  // Plan 554: A4 prints a field only when it has a value — a missing
  // value prints nothing, not a blank underlined row (thermal already
  // hides empty Txn ID / sender rows this way). A field tuple is
  // [label, value, class?, keep?]; only the contributor header row
  // carries keep, because its empty value is a section heading.
  const hasA4FieldValue = ([, val, , keep]) => keep || (val !== null && val !== undefined && val !== '');
  // Plan 554: the arrears block already prints the package price as
  // "Mahana Package" — on a no-kist bill that figure IS the nominal
  // price (packageAmount = dueAmount − 0), so the standalone row would
  // print the same figure twice under two labels. It stays only when a
  // kist genuinely splits the bill (nominal = package + kist), with the
  // kist row below explaining the split.
  const arrearsPrintsPackagePriceAlone = receipt.arrearsBreakdown && !(receipt.arrearsBreakdown.kistAmount > 0);
  const fields = [
    ['Receipt Number / رسید نمبر', formatReceiptDisplayNumber(receipt) || receipt.receiptNumber],
    ['Customer Name / صارف کا نام', displayName],
    ...(receipt.senderLabel ? [['Sender / بھیجنے والا', receipt.senderLabel]] : []),
    // User ask 2026-12-02: the customer number prints only when the
    // customer has one — the Plan 554 hasA4FieldValue filter below hides
    // this row when the value is ''. Deliberate contrast with Area, which
    // keeps its 'Not recorded' convention; only this new field hides.
    ['Customer Number / کسٹمر نمبر', receipt.customerPhone || ''],
    ['Area / علاقہ', receipt.area || 'Not recorded'],
    ['Account / Customer ID', receipt.customerId ? `#${receipt.customerId}` : ''],
    ['Payment Date / تاریخ ادائیگی', receipt.paymentDate],
    ...(receipt.nextDueDate ? [['Next due date / اگلی آخری تاریخ', receipt.nextDueDate]] : []),
    ['Transaction ID', receipt.transactionId],
    ...transactionPayerReceiptField(receipt),
    ['Package / پیکیج', receipt.package],
    ['Internet Speed', receipt.speedMbps && !packageHasSpeed ? `${receipt.speedMbps} Mbps` : ''],
    ['Package Duration', receipt.packageDuration],
    ['Package Type', receipt.packageType],
    ['Data Limit', receipt.dataLimit],
    ...(!arrearsPrintsPackagePriceAlone ? [['Nominal Package Price', receipt.nominalPrice === null ? '' : formatAmount(receipt.nominalPrice)]] : []),
    ...(receipt.salesTaxCents > 0 ? [[SALES_TAX_RECEIPT_LABEL, `+${formatAmount(receipt.salesTaxCents / 100)}`]] : []),
    ...(receipt.lateFee > 0 ? [['Late Fee Surcharge', `+${formatAmount(receipt.lateFee)}`]] : []),
    ...(receipt.waivedAmount > 0 ? [['Late Fee Waived', `-${formatAmount(receipt.waivedAmount)}`]] : []),
    ...(hasReceiptTotalAdjustments ? [['Total Gross Payable', formatAmount(grossBilled)]] : []),
    ...(receiptDeductions > 0 ? [['Total Payable / کل واجب الادا', formatAmount(netPayable)]] : []),
    ...(receipt.concessionAmount > 0 ? [['Outage Concession (Reaayat)', `-${formatAmount(receipt.concessionAmount)}${receipt.concessionReason ? ` (${receipt.concessionReason})` : ''}`]] : []),
    ...(receipt.referralCreditAmount > 0 ? [['Hamsaya Referral Credit', `-${formatAmount(receipt.referralCreditAmount)}${receipt.referralCreditReason ? ` (${receipt.referralCreditReason})` : ''}`]] : []),
    ...(receipt.depositOffsetAmount > 0 ? [['Security Deposit Offset', `-${formatAmount(receipt.depositOffsetAmount)}`]] : []),
    ...(receipt.creditTransferInAmount > 0 ? [['Advance Credit Transfer / ایڈوانس کریڈٹ ٹرانسفر', `-${formatAmount(receipt.creditTransferInAmount)}`]] : []),
    ...(receipt.feederHostCreditAmount > 0 ? [['Feeder Host Bijli Credit', `-${formatAmount(receipt.feederHostCreditAmount)}${receipt.feederHostCreditReason ? ` (${receipt.feederHostCreditReason})` : ''}`]] : []),
    ...(receipt.firstMonthWaivedAmount > 0 ? [['First month included / پہلا مہینہ شامل ہے', `-${formatAmount(receipt.firstMonthWaivedAmount)}${receipt.firstMonthWaivedReason ? ` (${receipt.firstMonthWaivedReason})` : ''}`]] : []),
    ...(Array.isArray(receipt.ticketCharges) ? receipt.ticketCharges.map((line) => [`Murammat / Material Charge (${line.ticketId})`, formatAmount(line.amount)]) : []),
    ...(Array.isArray(receipt.addonCharges) ? receipt.addonCharges.map((line) => [`Speed Boost / سپیڈ بوسٹ (${line.boostId})`, formatAmount(line.amount)]) : []),
    ...(Array.isArray(receipt.manualBaqayaSettlements) ? receipt.manualBaqayaSettlements.map((line) => [`Manual Baqaya / دستی بقایا (${line.entryId})`, formatAmount(line.amount)]) : []),

    ...(receipt.prepay ? [['Prepay Coverage', `${formatAmount(receipt.prepay.gross)} (${receipt.prepay.months} months from ${receipt.prepay.startMonth})`], ...(receipt.prepay.discount > 0 ? [['Prepay Discount', `-${formatAmount(receipt.prepay.discount)}`]] : []), ['Prepay Cash Paid', formatAmount(receipt.prepay.cashPaid)]] : []),
    ...(receipt.discount > 0 && !receipt.prepay ? [['Concession / Discount', `-${formatAmount(receipt.discount)}${receipt.discountReason ? ` (${receipt.discountReason})` : ''}`]] : []),
    ...(receipt.arrearsBreakdown ? [
      ['Mahana Package / ماہانہ پیکیج', formatAmount(receipt.arrearsBreakdown.packageAmount)],
      ...(receipt.arrearsBreakdown.kistAmount > 0 ? [
        ['Kist / قسط', `${formatAmount(receipt.arrearsBreakdown.kistAmount)} (included in Nominal Package Price)`],
        ...(Array.isArray(receipt.arrearsBreakdown.kistLines) ? receipt.arrearsBreakdown.kistLines.map((line) => [kistLineLabel(line), formatAmount(line.amount)]) : [])
      ] : []),
      ['Sabiqa Baqaya / سابقہ بقایا', formatAmount(receipt.arrearsBreakdown.previousArrears)],
      ['Kul Qabil-e-Ada / کل قابل ادا', formatAmount(receipt.arrearsBreakdown.totalDue)],
      ['Wusool Paya / وصول پایا', formatAmount(receipt.arrearsBreakdown.paidAmount)],
      ...(netBalance > 0 ? [['Baqi Rehta / باقی رہتا', formatAmount(netBalance)]] : [])
    ] : []),
    ...(receipt.fifoShow && receipt.fifoAllocation && receipt.fifoRemaining ? [
      ['FIFO taqseem / payment split', `Sabiqa Baqaya ${formatAmount(receipt.fifoAllocation.toArrears)} · Mahana Bill ${formatAmount(receipt.fifoAllocation.toPackage)} · Kist ${formatAmount(receipt.fifoAllocation.toKist)}`],
      ['Baqi Sabiqa Baqaya', formatAmount(receipt.fifoRemaining.arrears)],
      ['Baqi Mahana Bill', formatAmount(receipt.fifoRemaining.package)],
      ['Baqi Kist', formatAmount(receipt.fifoRemaining.kist)]
    ] : []),
    ...(receipt.advanceTargetMonth ? [
      ['Advance For Month / پیشگی کس مہینے کے لیے', receipt.advanceTargetMonth]
    ] : []),
    ...(receipt.advanceCredit ? [
      ['Advance Credit Applied / لاگو شدہ پیشگی کریڈٹ', formatAmount(receipt.advanceCredit.applied)],
      ['Remaining Advance Balance / باقی پیشگی بیلنس', formatAmount(receipt.advanceCredit.remaining)]
    ] : []),
    ...(receipt.contributorSplit ? [
      // Plan 554: the header row's empty value is a section heading, not
      // a missing datum — the keep flag exempts it from the empty-row
      // filter below, so the contributor rows keep their heading.
      ['Hamsaya Hissa Taqseem / حصہ تقسیم', '', undefined, true],
      ...receipt.contributorSplit.rows.map((row) => [`Hamsaya — ${row.name}`, `Hissa ${formatAmount(row.share)} · Ada ${formatAmount(row.paid)} · Baqi ${formatAmount(row.remaining)}`]),
      [`Asal Customer — ${receipt.contributorSplit.main.name}`, `Hissa ${formatAmount(receipt.contributorSplit.main.share)} · Ada ${formatAmount(receipt.contributorSplit.main.paid)} · Baqi ${formatAmount(receipt.contributorSplit.main.remaining)}`]
    ] : []),
    // Plan 554: packageDate IS the billing-month start
    // (`${bill.month}-01`), not a date anything happened on — label it
    // what it is, with the YYYY-MM value thermal-80 already prints.
    ['Billing Month / بل کا مہینہ', receipt.billingMonth || (receipt.packageDate ? receipt.packageDate.slice(0, 7) : '')],
    ...(receipt.remainderWaada ? [['Baqi / باقی رقم', `Rs. ${formatReceiptMoneyFigure(receipt.remainderWaada.promiseAmount)} • Waada: ${receipt.remainderWaada.promiseDate}`]] : []),
    ['Amount Received / رقم موصول', receipt.paidAmount === null ? '' : formatAmount(receipt.paidAmount), 'receipt-amount'],
    ...(receipt.looseChangeCredit > 0 ? [['Change Kept as Advance Credit / بقایا ایڈوانس کریڈٹ', `+${formatAmount(receipt.looseChangeCredit)}`]] : []),
    ['Payment Method / ذریعہ ادائیگی', receipt.paymentMethod],
    ['Service Period Start', receipt.servicePeriodStart],
    ['Service Period End', receipt.servicePeriodEnd],
    // Plan 554: read the defaulted const (thermal does too) — a
    // hand-built receipt without a status field keeps its status row
    // instead of losing it to the empty-row filter below.
    ['Receipt Status / کیفیت', status, statusClass],
    ...(verStamp ? [['Verification Code / تصدیقی کوڈ', verStamp]] : []),
    ...(showBalance ? [['Balance Due After Payment / باقی واجبات', balanceLabel, statusClass]] : [])
  ];

  return applyReceiptScript(`<article class="receipt-sheet a4-receipt" data-receipt-format="a4">
  <header class="receipt-head">
    ${headerFor('Permanent Receipt:', 'a4', { metaPrefix: 'Official Customer Record' })}
    <span class="receipt-mark ${statusClass}">${escapeHtml(status)}</span>
  </header>
  ${voidStampHtml}
  ${reprintStampHtml}
  <dl class="receipt-fields">
    ${fields.filter(hasA4FieldValue).map(([label, val, cls]) => `<div class="receipt-field"><dt>${escapeHtml(label)}</dt><dd class="${cls || ''}">${val ? escapeHtml(val) : '&nbsp;'}</dd></div>`).join('')}
  </dl>${paymentHistorySectionHtml(receipt, formatAmount)}
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">
    <strong>اہم معلوماتی نوٹ:</strong> ${escapeHtml(RECEIPT_URDU_NOTE)}
  </div>
  ${receiptTermsNoteHtml()}
  ${starThankYouReceiptHtml(receipt)}
  ${(status === 'PAID' || status === 'PARTIAL') ? '<p class="receipt-reminder">⚠️ Please pay by the 5th of each calendar month to avoid service interruption. Thanks 🥰</p>' : ''}
  <footer class="receipt-terms">
    <h2>Package Terms &amp; Conditions / شرائط پیکیج</h2>
    <p dir="rtl" lang="ur">${escapeHtml(PACKAGE_TERMS_NOTE).replaceAll('\n', '<br>')}</p>
    <div class="receipt-signatures">
      <div class="receipt-sig-box"><span>دستخط وصول کنندہ / Collector</span></div>
      <div class="receipt-sig-box"><span>مہر و دستخط ادارہ / Shahdara ISP</span></div>
    </div>${footerFor('* شکریہ! ❤ Shahdara ISP *')}
  </footer>
</article>`, script);
}

// SISP-29: Down-Payment + Kist Schedule Receipt. The down payment itself
// is recorded as an ordinary payment entry (via core.addPayment) on the
// current month's bill, so this snapshot only describes that payment plus
// the plan it belongs to — it never creates a second ledger entry. The
// schedule mirrors cycle billing (monthlyKist per installment); the
// remaining figure is total minus the down payment ACTUALLY received
// (total - paid, clamped at zero — not the planned down payment), and
// each schedule row names the month it falls due (plan start month +
// offset; no month when the plan has no startDate).
export function buildDownPaymentKistReceipt(customer, plan, payment) {
  if (!customer || !plan || !payment) throw new Error('A saved customer, installment plan and down payment are required.');
  const sane = sanitizeInstallmentPlan(plan);
  if (!sane) throw new Error('A valid installment plan is required.');
  const paid = positiveAmount(payment.amount);
  if (paid === null) throw new Error('A valid down payment amount is required.');
  const downPaymentCustomerId = Number.isSafeInteger(customer.customerNumber) && customer.customerNumber > 0 ? String(customer.customerNumber) : '';
  const downPaymentReceiptNumber = generateReceiptNumber({
    customerNumber: customer.customerNumber,
    paymentDate: validStoredDate(payment.date),
    paymentId: payment.id
  });
  return {
    customerName: text(customer.name),
    customerId: downPaymentCustomerId,
    // Plan 577: the customer's own area — polish #12's exact derivation
    // (mohalla first, zone after). 'Not recorded' when neither is set.
    area: [text(customer?.mohalla), text(customer?.zone)].filter(Boolean).join(', ') || 'Not recorded',
    receiptNumber: downPaymentReceiptNumber,
    // SISP-83: same VER checksum as payment receipts, over this
    // receipt's number + customer + down payment actually received.
    verificationCode: receiptVerificationCode({
      receiptId: downPaymentReceiptNumber,
      customerId: downPaymentCustomerId,
      amountPaid: paid,
      date: validStoredDate(payment.date)
    }),
    paymentDate: validStoredDate(payment.date),
    paymentMethod: text(payment.method),
    itemTitle: sane.itemTitle,
    totalAmount: sane.totalAmount,
    downPayment: sane.downPayment,
    paidDownPayment: paid,
    monthlyKist: sane.monthlyKist,
    totalMonths: sane.totalMonths,
    // Sharafat 47: the remaining is total minus the amount ACTUALLY paid,
    // not the planned down payment — an overpaid down payment lowers the
    // remainder (and an underpaid one raises it). Clamped at zero.
    remainingAfterDownPayment: Math.max(0, Number((sane.totalAmount - paid).toFixed(2))),
    schedule: kistSchedule(sane),
    urduNote: RECEIPT_URDU_NOTE
  };
}

// SISP-29: printable down-payment receipt. Single A4-style layout reusing
// the standard receipt classes, so the existing print CSS applies. Paper
// styling is deliberate (like the SISP-6 slip), not an app UI surface.
export function buildDownPaymentKistReceiptHtml(receipt, {
  businessName = 'Shahdara ISP',
  businessPhone = '0300-1234567',
  areaName = 'Shahdara, Islamabad',
  receiptFooter = null,
  // Plan 569: print-time script choice, mirroring the main receipt
  // (Plan 168). Anything other than 'urdu' renders exactly as before;
  // 'urdu' re-labels the fields in Urdu script without touching any
  // stored value. No caller passes 'urdu' yet (D1(a) wiring-only).
  script = 'roman'
} = {}) {
  if (!receipt) return '';
  // Plan 555: the ONE shared receipt money format (receipt-money.js).
  const formatAmount = (val) => formatReceiptMoney(val);
  const rows = (Array.isArray(receipt.schedule) ? receipt.schedule : [])
    .map((row) => `<div class="receipt-field"><dt>Kist ${row.installmentNumber}/${row.totalMonths}${row.month ? ` · ${escapeHtml(row.month)}` : ''}:</dt><dd>${formatAmount(row.amount)} (${row.status === 'billed' ? 'billed' : 'remaining'})</dd></div>`).join('');
  // Sharafat 47: when the amount actually paid differs from the planned
  // down payment, say so next to the paid row — otherwise the remaining
  // looks wrong. Shown only when they differ; on a fresh print paid
  // always equals planned, so the common receipt is unchanged. Hand-built
  // receipts without a planned figure (downPayment) render no line.
  const plannedPaidDiff = Number.isFinite(receipt.downPayment) && Number.isFinite(receipt.paidDownPayment)
    ? Number((receipt.paidDownPayment - receipt.downPayment).toFixed(2))
    : 0;
  const plannedVsPaid = plannedPaidDiff !== 0
    ? `<div class="receipt-field"><dt>Planned Down Payment / منصوبہ شدہ پیشگی:</dt><dd>${formatAmount(receipt.downPayment)} · Paid / ادا شدہ ${formatAmount(receipt.paidDownPayment)} (${formatAmount(Math.abs(plannedPaidDiff))} ${plannedPaidDiff > 0 ? 'extra / اضافی' : 'short / کم'})</dd></div>`
    : '';
  // Plan Q: shared A4 header (same title/meta data source as every
  // other receipt) and shared footer (thank-you + studio footer, so a
  // configured owner footer now also prints on this receipt).
  const kistHeader = brandHeaderHtml({ businessName, businessPhone, areaName }, {
    document: 'down-payment-kist', documentNumber: receipt.receiptNumber,
    documentNumberLabel: 'Receipt #:', variant: 'a4'
  });
  const kistFooter = documentFooterHtml(receiptFooter, { thankYou: '* شکریہ! Shahdara ISP *' });
  return applyReceiptScript(`<article class="receipt-sheet" data-receipt-format="down-payment-kist">
  ${kistHeader}
  <div class="receipt-divider">================================</div>
  <dl class="receipt-fields">
    <div class="receipt-field"><dt>Payment Date / تاریخ ادائیگی:</dt><dd>${escapeHtml(receipt.paymentDate)}</dd></div>
    <div class="receipt-field"><dt>Customer ID / کھاتہ نمبر:</dt><dd>#${escapeHtml(receipt.customerId)}</dd></div>
    <div class="receipt-field"><dt>Customer Name / صارف کا نام:</dt><dd>${escapeHtml(receipt.customerName)}</dd></div>
    <div class="receipt-field"><dt>Area / علاقہ:</dt><dd>${escapeHtml(receipt.area || 'Not recorded')}</dd></div>
    <div class="receipt-field"><dt>Item / چیز:</dt><dd>${escapeHtml(receipt.itemTitle)}</dd></div>
    <div class="receipt-field"><dt>Payment Method / طریقہ کار:</dt><dd>${escapeHtml(receipt.paymentMethod)}</dd></div>
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt>Total Amount / کل رقم:</dt><dd>${formatAmount(receipt.totalAmount)}</dd></div>
    <div class="receipt-field receipt-paid-field"><dt><strong>Down Payment Received / موصولہ پیشگی:</strong></dt><dd><strong>${formatAmount(receipt.paidDownPayment)}</strong></dd></div>
    ${plannedVsPaid}
    <div class="receipt-field"><dt>Monthly Kist / ماہانہ قسط:</dt><dd>${formatAmount(receipt.monthlyKist)} × ${receipt.totalMonths} months</dd></div>
    <div class="receipt-field"><dt>Remaining After Down Payment / بقایا:</dt><dd>${formatAmount(receipt.remainingAfterDownPayment)}</dd></div>
    ${receipt.verificationCode ? `<div class="receipt-field"><dt>Verify / تصدیق:</dt><dd><strong>VER: ${escapeHtml(receipt.verificationCode)}</strong></dd></div>` : ''}
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt>Kist Schedule / قسطوں کی تفصیل:</dt><dd></dd></div>
    ${rows}
  </dl>
  <div class="receipt-divider">--------------------------------</div>
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">${escapeHtml(receipt.urduNote)}</div>
  ${receiptTermsNoteHtml()}
  <footer class="receipt-terms">
    ${kistFooter}
  </footer>
</article>`, script);
}

// SISP-50: Final Disconnection Clearance Receipt. The settlement itself
// is recorded by hardware-custody.js applyDepositSettlement (deposit
// consumed, arrears offset as audited discount records, settlement
// stamped on the customer); this snapshot only READS that stamp — it
// never creates a second ledger entry. Null when the customer has no
// settlement, so an unsettled profile can never print a clearance.
export function buildDepositSettlementReceipt(customer) {
  const settlement = sanitizeDepositSettlement(customer?.depositSettlement);
  if (!customer || !settlement) return null;
  const receiptNumber = settlement.receiptNumber || generateReceiptNumber({
    customerNumber: customer.customerNumber,
    paymentDate: settlement.settledAt,
    paymentId: 'DSET'
  });
  const fullyCleared = settlement.arrearsRemaining <= 0 && settlement.hardwareOutstanding <= 0;
  const settlementCustomerId = Number.isSafeInteger(customer.customerNumber) && customer.customerNumber > 0 ? String(customer.customerNumber) : '';
  return {
    customerName: text(customer.name),
    customerNameUrdu: urduNameFor(customer),
    customerId: settlementCustomerId,
    // Plan 577: the customer's own area — polish #12's exact derivation
    // (mohalla first, zone after). 'Not recorded' when neither is set.
    area: [text(customer?.mohalla), text(customer?.zone)].filter(Boolean).join(', ') || 'Not recorded',
    settlementDate: settlement.settledAt,
    receiptNumber,
    // Plan 578: same VER checksum as the kist receipt, over this
    // receipt's number + customer + refund actually paid out (D1(a)).
    verificationCode: receiptVerificationCode({
      receiptId: receiptNumber,
      customerId: settlementCustomerId,
      amountPaid: settlement.refundAmount,
      date: settlement.settledAt
    }),
    securityDeposit: settlement.securityDeposit,
    arrearsOffset: settlement.arrearsOffset,
    unrecoveredHardwareCharge: settlement.unrecoveredHardwareCharge,
    hardwareCovered: settlement.hardwareCovered,
    refundAmount: settlement.refundAmount,
    arrearsRemaining: settlement.arrearsRemaining,
    hardwareOutstanding: settlement.hardwareOutstanding,
    offsets: settlement.offsets,
    hardwareCharges: settlement.hardwareCharges,
    status: fullyCleared ? 'CLEARED' : 'PARTIALLY CLEARED',
    urduNote: 'یہ رسید اس بات کی تصدیق ہے کہ کسٹمر کا سیکیورٹی ڈپازٹ حتمی بقایا جات اور سامان کی کٹوتی کے بعد تصفیہ کر دیا گیا ہے۔ شکریہ!'
  };
}

// SISP-50: printable clearance receipt. Single A4-style layout reusing
// the standard receipt classes (the SISP-29 down-payment pattern), so
// the existing print CSS applies. Paper styling is deliberate, not an
// app UI surface.
export function generateDepositSettlementReceiptHtml(receipt, {
  businessName = 'Shahdara ISP',
  businessPhone = '0300-1234567',
  areaName = 'Shahdara, Islamabad',
  receiptFooter = null,
  // Plan 569: print-time script choice, mirroring the main receipt
  // (Plan 168). Anything other than 'urdu' renders exactly as before;
  // 'urdu' re-labels the fields in Urdu script without touching any
  // stored value. No caller passes 'urdu' yet (D1(a) wiring-only).
  script = 'roman'
} = {}) {
  if (!receipt) return '';
  const displayName = receipt.customerNameUrdu && receipt.customerNameUrdu !== receipt.customerName
    ? `${receipt.customerNameUrdu} (${receipt.customerName})`
    : receipt.customerName;
  // Plan 555: the ONE shared receipt money format (receipt-money.js).
  const formatAmount = (val) => formatReceiptMoney(val);
  const offsetRows = (Array.isArray(receipt.offsets) ? receipt.offsets : [])
    .map((row) => `<div class="receipt-field"><dt>Arrears offset — ${escapeHtml(row.month)}:</dt><dd>-${formatAmount(row.amount)}</dd></div>`).join('');
  const hardwareRows = (Array.isArray(receipt.hardwareCharges) ? receipt.hardwareCharges : [])
    .map((row) => `<div class="receipt-field"><dt>Unrecovered ${escapeHtml(row.label)}:</dt><dd>${row.amount > 0 ? `-${formatAmount(row.amount)}` : 'No recorded price — PKR 0'}</dd></div>`).join('');
  const statusClass = receipt.status === 'CLEARED' ? 'receipt-status-paid' : 'receipt-status-partial';
  return applyReceiptScript(`<article class="receipt-sheet a4-receipt" data-receipt-format="deposit-settlement">
  <header class="receipt-head">
    ${brandHeaderContentHtml({ businessName, businessPhone, areaName }, {
      document: 'deposit-settlement', documentNumber: receipt.receiptNumber,
      documentNumberLabel: 'Clearance Receipt:', variant: 'a4'
    })}
    <span class="receipt-mark ${statusClass}">${escapeHtml(receipt.status)}</span>
  </header>
  <dl class="receipt-fields">
    <div class="receipt-field"><dt>Settlement Date / تاریخ تصفیہ:</dt><dd>${escapeHtml(receipt.settlementDate)}</dd></div>
    <div class="receipt-field"><dt>Customer ID / کھاتہ نمبر:</dt><dd>#${escapeHtml(receipt.customerId)}</dd></div>
    <div class="receipt-field"><dt>Customer Name / صارف کا نام:</dt><dd>${escapeHtml(displayName)}</dd></div>
    <div class="receipt-field"><dt>Area / علاقہ:</dt><dd>${escapeHtml(receipt.area || 'Not recorded')}</dd></div>
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt>Security Deposit Held / سیکیورٹی ڈپازٹ:</dt><dd>${formatAmount(receipt.securityDeposit)}</dd></div>
    <div class="receipt-field"><dt>Arrears Cleared by Deposit Offset / بقایا تصفیہ:</dt><dd>-${formatAmount(receipt.arrearsOffset)}</dd></div>
    ${offsetRows}
    ${receipt.unrecoveredHardwareCharge > 0 || (Array.isArray(receipt.hardwareCharges) && receipt.hardwareCharges.length > 0) ? hardwareRows : `<div class="receipt-field"><dt>Hardware / سامان:</dt><dd>All recovered — no charge</dd></div>`}
    ${receipt.hardwareCovered > 0 ? `<div class="receipt-field"><dt>Hardware Charge Deducted / سامان کٹوتی:</dt><dd>-${formatAmount(receipt.hardwareCovered)}</dd></div>` : ''}
    <div class="receipt-field receipt-paid-field"><dt><strong>Net Refund to Customer / قابل واپسی رقم:</strong></dt><dd><strong>${formatAmount(receipt.refundAmount)}</strong></dd></div>
    ${receipt.arrearsRemaining > 0 ? `<div class="receipt-field"><dt>Arrears Still Outstanding / بقایا باقی:</dt><dd>${formatAmount(receipt.arrearsRemaining)}</dd></div>` : ''}
    ${receipt.hardwareOutstanding > 0 ? `<div class="receipt-field"><dt>Hardware Charge Still Outstanding:</dt><dd>${formatAmount(receipt.hardwareOutstanding)}</dd></div>` : ''}
    <div class="receipt-field"><dt>Status / کیفیت:</dt><dd class="${statusClass}"><strong>${escapeHtml(receipt.status)}</strong></dd></div>
    ${receipt.verificationCode ? `<div class="receipt-field"><dt>Verify / تصدیق:</dt><dd><strong>VER: ${escapeHtml(receipt.verificationCode)}</strong></dd></div>` : ''}
  </dl>
  <div class="receipt-divider">================================</div>
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">${escapeHtml(receipt.urduNote)}</div>
  ${receiptTermsNoteHtml()}
  <footer class="receipt-terms">
    <div class="receipt-signatures">
      <div class="receipt-sig-box"><span>دستخط وصول کنندہ / Collector</span></div>
      <div class="receipt-sig-box"><span>مہر و دستخط ادارہ / Shahdara ISP</span></div>
    </div>
    ${documentFooterHtml(receiptFooter, { thankYou: '* شکریہ! Shahdara ISP *' })}
  </footer>
</article>`, script);
}

// SISP-166: Security Deposit Offset Receipt for an ACTIVE customer.
// The offset itself is recorded by deposit-to-bill-offset.js
// applyActiveDepositOffset (bill stamps + a depositOffsets log entry);
// this snapshot only READS that entry — it never creates a second
// ledger record. Null when the entry does not exist, so a receipt can
// never be produced for an offset that never happened. The receipt is
// explicit on its face that it is a NON-CASH adjustment: no cash, shop
// or wallet money moved — the same money truth as the SISP-50
// clearance receipt, whose layout this mirrors.
export function buildDepositOffsetReceipt(customer, offsetId) {
  const entry = customer ? depositOffsetEntryOf(customer, offsetId) : null;
  if (!customer || !entry) return null;
  const receiptNumber = generateReceiptNumber({
    customerNumber: customer.customerNumber,
    paymentDate: entry.date,
    paymentId: entry.id
  });
  const offsetCustomerId = Number.isSafeInteger(customer.customerNumber) && customer.customerNumber > 0 ? String(customer.customerNumber) : '';
  return {
    customerName: text(customer.name),
    customerNameUrdu: urduNameFor(customer),
    customerId: offsetCustomerId,
    // Plan 577: the customer's own area — polish #12's exact derivation
    // (mohalla first, zone after). 'Not recorded' when neither is set.
    area: [text(customer?.mohalla), text(customer?.zone)].filter(Boolean).join(', ') || 'Not recorded',
    offsetId: entry.id,
    offsetDate: entry.date,
    receiptNumber,
    // Plan 578: same VER checksum as the kist receipt, over this
    // receipt's number + customer + offset applied.
    verificationCode: receiptVerificationCode({
      receiptId: receiptNumber,
      customerId: offsetCustomerId,
      amountPaid: entry.amount,
      date: entry.date
    }),
    method: 'Security Deposit Offset',
    nonCash: true,
    amount: entry.amount,
    bills: entry.bills,
    depositBefore: entry.depositBefore,
    depositAfter: entry.depositAfter,
    reversed: entry.reversedAt !== null,
    reversedAt: entry.reversedAt,
    status: entry.reversedAt ? 'REVERSED' : 'OFFSET APPLIED',
    urduNote: 'یہ رسید سیکیورٹی ڈپازٹ سے بل کی غیر نقد ایڈجسٹمنٹ کی تصدیق ہے — کوئی نقد رقم وصول نہیں ہوئی۔ شکریہ!'
  };
}

// SISP-166: printable offset receipt. Single A4-style layout reusing
// the clearance receipt's classes, so the existing print CSS applies.
// Paper styling is deliberate, not an app UI surface.
export function generateDepositOffsetReceiptHtml(receipt, {
  businessName = 'Shahdara ISP',
  businessPhone = '0300-1234567',
  areaName = 'Shahdara, Islamabad',
  receiptFooter = null,
  // Plan 569: print-time script choice, mirroring the main receipt
  // (Plan 168). Anything other than 'urdu' renders exactly as before;
  // 'urdu' re-labels the fields in Urdu script without touching any
  // stored value. No caller passes 'urdu' yet (D1(a) wiring-only).
  script = 'roman'
} = {}) {
  if (!receipt) return '';
  const displayName = receipt.customerNameUrdu && receipt.customerNameUrdu !== receipt.customerName
    ? `${receipt.customerNameUrdu} (${receipt.customerName})`
    : receipt.customerName;
  // Plan 555: the ONE shared receipt money format (receipt-money.js).
  const formatAmount = (val) => formatReceiptMoney(val);
  const escapeHtml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const offsetRows = (Array.isArray(receipt.bills) ? receipt.bills : [])
    .map((row) => `<div class="receipt-field"><dt>Bill offset — ${escapeHtml(row.month)}:</dt><dd>-${formatAmount(row.amount)}</dd></div>`).join('');
  // Plan 578: a reversed (cancelled) offset reads as void, not as a
  // genuine partial payment (D7(a), class only — the void rules already
  // exist in styles.css; no VOID banner, no CSS change).
  const statusClass = receipt.reversed ? 'receipt-status-void' : 'receipt-status-paid';
  return applyReceiptScript(`<article class="receipt-sheet a4-receipt" data-receipt-format="deposit-offset">
  <header class="receipt-head">
    ${brandHeaderContentHtml({ businessName, businessPhone, areaName }, {
      document: 'deposit-offset', documentNumber: receipt.receiptNumber,
      documentNumberLabel: 'Offset Receipt:',
      documentNumberSuffix: receipt.offsetId ? ` · Ref: ${receipt.offsetId}` : '',
      variant: 'a4'
    })}
    <span class="receipt-mark ${statusClass}">${escapeHtml(receipt.status)}</span>
  </header>
  <dl class="receipt-fields">
    <div class="receipt-field"><dt>Offset Date / تاریخ:</dt><dd>${escapeHtml(receipt.offsetDate)}</dd></div>
    <div class="receipt-field"><dt>Customer ID / کھاتہ نمبر:</dt><dd>#${escapeHtml(receipt.customerId)}</dd></div>
    <div class="receipt-field"><dt>Customer Name / صارف کا نام:</dt><dd>${escapeHtml(displayName)}</dd></div>
    <div class="receipt-field"><dt>Area / علاقہ:</dt><dd>${escapeHtml(receipt.area || 'Not recorded')}</dd></div>
    <div class="receipt-field"><dt>Method / طریقہ:</dt><dd>Security Deposit Offset / سیکیورٹی ڈپازٹ تصفیہ</dd></div>
    <div class="receipt-field"><dt><strong>NON-CASH ADJUSTMENT — no cash received / غیر نقد ایڈجسٹمنٹ — کوئی نقد رقم وصول نہیں ہوئی</strong></dt><dd></dd></div>
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt>Security Deposit Before / پہلے ڈپازٹ:</dt><dd>${formatAmount(receipt.depositBefore)}</dd></div>
    <div class="receipt-field receipt-paid-field"><dt><strong>Offset Applied to Bill / بل میں تصفیہ:</strong></dt><dd><strong>-${formatAmount(receipt.amount)}</strong></dd></div>
    ${offsetRows}
    <div class="receipt-field"><dt>Security Deposit Remaining / باقی ڈپازٹ:</dt><dd>${formatAmount(receipt.depositAfter)}</dd></div>
    ${receipt.reversed ? `<div class="receipt-field"><dt>Reversed On / واپسی کی تاریخ:</dt><dd>${escapeHtml(receipt.reversedAt)}</dd></div>` : ''}
    <div class="receipt-field"><dt>Status / کیفیت:</dt><dd class="${statusClass}"><strong>${escapeHtml(receipt.status)}</strong></dd></div>
    ${receipt.verificationCode ? `<div class="receipt-field"><dt>Verify / تصدیق:</dt><dd><strong>VER: ${escapeHtml(receipt.verificationCode)}</strong></dd></div>` : ''}
  </dl>
  <div class="receipt-divider">================================</div>
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">${escapeHtml(receipt.urduNote)}</div>
  ${receiptTermsNoteHtml()}
  <footer class="receipt-terms">
    ${documentFooterHtml(receiptFooter, { thankYou: '* شکریہ! Shahdara ISP *' })}
  </footer>
</article>`, script);
}
