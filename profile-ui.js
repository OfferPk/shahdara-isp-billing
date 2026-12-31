import { PAYMENT_METHODS, calculatePaymentAllocations, canonicalBillMonth, canonicalMoneyCents, canonicalPaymentDate, derivedBillStatus, formatPKR, listTransactions, nextCycleDueDateFromBillMonth, paymentCopyKey, searchCustomers, whatsappPhoneFor } from './core.js';
import { arrearsBreakdownTextLines, fifoRemainingForBill, fifoTextLines } from './billing-cycle.js';
import { billClarityBreakdown } from './billing-clarity.js';
import { sanitizePauseFields, vacationHoldState } from './pause-billing.js';
import { sanitizeSeasonalFields, seasonalStateForMonth } from './seasonal-downgrade.js';
import { sanitizeShieldFields, isShielded } from './suspension-shield.js';
import { normalizeGpsPin, googleMapsUrl, formatGpsCoords } from './gps-pin-helper.js';
import { buildVacationHoldDisableSnippet, buildVacationHoldEnableSnippet } from './mikrotik-generator.js';
import { getAppLanguage, t } from './nav-language.js';
import { paymentDayHabit } from './payment-day-advisor.js';
import { earlyPayoffAmount, sanitizeInstallmentPlan } from './installment-plan.js';
import { prepaidUntilMonth } from './advance-prepay.js';
import { transfersForCustomer } from './credit-transfer.js';
import { addonChargesPending, speedBoostStatus, speedBoostsOf } from './speed-addon.js';
import { loyaltyInfoForCustomer } from './loyalty-retention.js';
import { isCommercialVip } from './commercial-sla.js';

import { referralEntriesForReferrer, referralTotalsForReferrer } from './referral-credits.js';
import { depositSettlementOf, depositSettlementQuote, isDisconnected } from './hardware-custody.js';
import { activeDepositOffsetQuote, depositOffsetsOf } from './deposit-to-bill-offset.js';
import { contributorSplitStatus, subContributorsOf } from './shared-router-contributors.js';
import { normalizeOccupancyFields, hasOccupancyRecord, tenantDepositRisk } from './occupancy-guarantor.js';
import { evaluateStarTimelyPayer } from './star-subscribers.js';
import { isRandomizedMac, macOuiVendor, normalizeMacHex } from './mac-oui-lookup.js';
import { disconnectDetailsOf, disconnectReasonLabel } from './churn-winback.js';
import { computeWaadaScore } from './waada-queue.js';
import { activeDownstreamCount, feederHostCreditOf, isFeederHost } from './feeder-host-credit.js';
import { activeBadDebtFor, badDebtWriteOffQuote } from './bad-debt-ledger.js';
import { receiptLangPreference, sanitizeReceiptLang } from './receipt-preferences.js';
import { historyRowLabel } from './receipt.js';
import { receiptTermsNoteText } from './receipt-terms.js';
import { formatSalesTaxAmount } from './package-sales-tax.js';
import { helpButtonMarkup } from './help-guide.js';
// Batch27 Due: latestReceiptFor ke liye — reversal link aur
// voided qaida wohi shared helpers jo allocation engine /
// baqi surfaces parhtay hain (dono import-free, cycle nahi).
import { reversalLinkOf } from './reversal-link.js';
import { isVoidedPayment } from './payment-void-audit.js';
// Batch28 Customers: profile bhi wohi shared canonical bill finder
// parhta hai jo card/table/CSV parhtay hain (pehli priced satar) —
// raw month barabari '2026/12' bill ko profile par Not set aur
// received 0 dikhati thi jabke table Partial 2,000 kehta tha.
import { customerBillForMonth, customerMonthPayments } from './form-validation.js';

const BILL_STATUS = Object.freeze({
  paid: { label:'Paid', className:'status-received' },
  pending: { label:'Pending', className:'status-pending' },
  partial: { label:'Partial', className:'status-partial' },
  'not-set': { label:'Not set', className:'status-empty' }
});
const normalisePhoneSyntax = phone => String(phone ?? '').trim().replace(/[\s().-]/g, '');
const validCalendarDate = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value ?? ''));
const formatReceiptDate = value => {
  if (!validCalendarDate(value)) return null;
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(12, 0, 0, 0);
  return new Intl.DateTimeFormat('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' }).format(date).replace(',', '');
};
// Polish #28 Phase D: the month label ("Nov 2026") is shared with the
// profile view for the no-bill note, so the view and this module spell
// a month the same way.
// Batch31 Due: mahina canonical parha jata hai — '2026/12',
// '2026.12' aur Urdu digits wala mahina wahi 'Dec 2026' hai jo
// allocation/Due gintay hain; namumkin mahina (2026/13) null
// hai, ISO shakl byte-identical hai, record rewrite nahi hota.
export const formatReceiptMonth = value => {
  const month = canonicalBillMonth(value);
  return validMonth(month)
    ? new Intl.DateTimeFormat('en-US', { month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
    : null;
};
const receiptMonthDate = (month, day) => validMonth(month) ? `${month}-${String(day).padStart(2, '0')}` : null;
const safeLine = (value, limit = 120) => String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, limit);

// Batch27 Due: EK latest-receipt helper har Due surface ke liye —
// card ki last-payment satar, template/WhatsApp toggle aur
// payment-confirmation draft sab yehi parhtay hain (owner-ui
// yahan se import karta hai; draft builder bhi isi file mein
// hai, is liye helper ki jagah yehi hai, cycle nahi banta).
// Effective receipt woh hai jo asal mein khara hai:
//   - voided adaigi kabhi last payment nahi (isVoidedPayment
//     qaida barqarar, har voided shakl samait);
//   - fully reversed adaigi bhi nahi — us ke paisay wapas ja
//     chukay, confirmation draft usay "payment recorded" keh
//     kar jhoota dawa karta tha;
//   - partial reversal par effective rakam dikhti hai
//     (2000 − 500 reversal = 1500), asal rakam nahi;
//   - ghalat calendar tareekh (2026-02-31) wali adaigi bahar
//     hai — woh string-sort mein sab se aagay aa kar asal
//     aakhri adaigi ko chhupa deti thi.
// Batch29 Due: slash/dot/Urdu adaigi bhi wahi adaigi hai —
// tareekh canonicalPaymentDate se, mahina canonicalBillMonth
// se, aur copy pehchan core paymentCopyKey hai (id|rakam|
// canonical tareekh), taake '2026/12/10' wali aakhri adaigi
// last-payment se ghayab na ho aur copy shaklein ek receipt
// rahen. Feb31 phir bhi bahar hai.
// Reversal netting allocation engine (core reversalNetting)
// jaisi hai: reversal sirf tab kat-ta hai jab woh asal
// negative linked entry ho (reversalLinkOf — voided reversal
// kuch nahi kaat-ta), original ek hi ghair-mubham record ho
// (reused id par andaza nahi), aur katauti original rakam par
// capped hai. Exact-copy duplicate (ek receipt do billon par)
// ek hi receipt hai. Tie par recordedAt/receiptSequence stamp
// jeet-ta hai, purana qaida barqarar.
const latestReceiptIdKey = (value) => {
  const folded = String(value ?? '').trim()
    .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return String(code - (code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660));
    });
  if (!folded || ['na', 'null', 'undefined', 'unknown', 'none', 'notset'].includes(folded.toLowerCase().replace(/[^a-z0-9]/g, ''))) return '';
  return /^\d+$/.test(folded) ? String(Number(folded)) : folded;
};
export function latestReceiptFor(customer) {
  const entries = [];
  const seenCopyKeys = new Set();
  for (const bill of (Array.isArray(customer?.bills) ? customer.bills : [])) {
    if (!bill || typeof bill !== 'object') continue;
    for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
      if (!payment || typeof payment !== 'object') continue;
      const copyKey = paymentCopyKey(payment);
      if (copyKey) {
        if (seenCopyKeys.has(copyKey)) continue;
        seenCopyKeys.add(copyKey);
      }
      entries.push({ bill, payment });
    }
  }
  // Pehle reversal katauti har original ke liye, phir latest.
  const originalsById = new Map();
  const reversals = [];
  for (const { payment } of entries) {
    if (isVoidedPayment(payment)) continue;
    const link = reversalLinkOf(payment);
    if (link) { reversals.push({ payment, link }); continue; }
    if (!(Number(payment.amount) > 0) || !Number.isFinite(Number(payment.amount))) continue;
    const key = latestReceiptIdKey(payment.id);
    if (!key) continue;
    if (!originalsById.has(key)) originalsById.set(key, []);
    originalsById.get(key).push(payment);
  }
  const reversedCentsByPayment = new Map();
  for (const { payment, link } of reversals) {
    const candidates = originalsById.get(link.reversesPaymentId) ?? [];
    if (candidates.length !== 1) continue;
    const original = candidates[0];
    const originalCents = Math.round(Number(original.amount) * 100);
    const alreadyCents = reversedCentsByPayment.get(original) ?? 0;
    const appliedCents = Math.min(Math.abs(Math.round(Number(payment.amount) * 100)), originalCents - alreadyCents);
    if (appliedCents > 0) reversedCentsByPayment.set(original, alreadyCents + appliedCents);
  }
  let latest = null;
  const stamp = (p) => String(p.recordedAt || p.receiptSequence || '');
  for (const { bill, payment } of entries) {
    if (isVoidedPayment(payment)) continue;
    if (reversalLinkOf(payment)) continue;
    const amount = Number(payment.amount);
    if (!Number.isFinite(amount) || !(amount > 0)) continue;
    // ISO tareekh validCalendarDate se, slash/dot/Urdu tareekh
    // canonicalPaymentDate se — dono ka matlab ek asal din hai;
    // Feb31 dono se bahar hai.
    if (!validCalendarDate(payment.date) && !canonicalPaymentDate(payment.date)) continue;
    const canonicalDate = canonicalPaymentDate(payment.date);
    if (!canonicalDate) continue;
    const originalCents = Math.round(amount * 100);
    const reversedCents = reversedCentsByPayment.get(payment) ?? 0;
    const effectiveCents = originalCents - reversedCents;
    if (effectiveCents <= 0) continue;
    const candidate = {
      ...payment,
      date: canonicalDate,
      month: canonicalBillMonth(bill.month) ?? bill.month,
      amount: effectiveCents / 100,
      originalAmount: originalCents / 100,
      reversedAmount: reversedCents / 100,
      effectiveAmount: effectiveCents / 100,
    };
    const cmp = latest ? String(candidate.date).localeCompare(String(latest.date)) : 1;
    if (!latest || cmp > 0 || (cmp === 0 && stamp(candidate) >= stamp(latest))) latest = candidate;
  }
  return latest;
}

/** Present only a saved bill and the balance computed from existing payment allocations. */
export function currentBillPresentation(customer, month, allocations) {
  // Batch28: shared canonical finder (pehli priced satar) — card,
  // table, CSV aur filter wala hi bill, raw-shape mahina bhi.
  const bill = customerBillForMonth(customer, month);
  const amount = bill?.dueAmount;
  const hasBillAmount = amount !== null && amount !== undefined && amount !== '' && Number.isFinite(Number(amount)) && Number(amount) > 0;
  const status = derivedBillStatus(customer, bill, allocations);
  const summary = allocations?.forMonth?.(customer?.id, month);
  const balanceDueCents = summary?.balanceDueCents ?? null;
  // Batch28: received duplicate sataron ki merged adaigiyon se hai.
  // Summary ho to engine ka actualReceiptsCents hi sach hai (merged
  // satarayn, copy ek dafa, voided bahar, reversal net — wohi
  // qaida jo balance banata hai); summary na ho to merged list par
  // wohi voided qaida (isVoidedPayment) aur reversal net lagta hai.
  const mergedPayments = bill ? customerMonthPayments(customer, month) : [];
  const receivedAmount = typeof summary?.actualReceiptsCents === 'number'
    && Number.isFinite(summary.actualReceiptsCents)
    ? summary.actualReceiptsCents / 100
    : mergedPayments.filter((payment) => !isVoidedPayment(payment))
      .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  // Receipt count bhi merged hai: voided satar receipt nahi, aur
  // reversal satar nayi receipt nahi (asal adaigi gintii hai).
  const receiptCount = mergedPayments.filter((payment) =>
    !isVoidedPayment(payment) && !reversalLinkOf(payment)
    && Number(payment.amount) > 0).length;
  const statusPresentation = BILL_STATUS[status] ?? BILL_STATUS['not-set'];

  return {
    month,
    billAmount: hasBillAmount ? Number(amount) : null,
    billAmountLabel: hasBillAmount ? formatPKR(Number(amount)) : 'Not set',
    status,
    statusLabel: statusPresentation.label,
    statusClassName: statusPresentation.className,
    receivedAmount,
    receivedAmountLabel: receiptCount ? formatPKR(receivedAmount) : 'No receipts',
    receiptCount,
    balanceDueCents,
    balanceDueLabel: balanceDueCents === null ? 'Not set' : formatPKR(balanceDueCents / 100),
    // SISP-33: remaining FIFO split (arrears / package / kist) for this
    // bill month, derived from saved payments. Null when the bill is
    // unpriced. The profile renderer shows the strip only when the split
    // is meaningful (arrears or kist present).
    fifo: fifoRemainingForBill(customer, bill),
    // Plan P: labelled bill breakdown (arrears / advance consumed /
    // concession / deposit offset) for this bill month. Presentation
    // only — derived from the same allocations, never a new total.
    // Null when the bill is unpriced, exactly like the FIFO split.
    clarity: bill ? billClarityBreakdown(customer, bill, allocations) : null
  };
}

/** Cross-search matching customers and their saved bill/payment detail, irrespective of customer-list filters. */
export function buildGlobalLedgerSearch(state, query, month) {
  const normalized = String(query ?? '').normalize('NFKC').trim();
  if (!normalized) return [];
  const allocations = calculatePaymentAllocations(state);
  const allTransactions = listTransactions(state);
  const matchingTransactions = listTransactions(state, { customerQuery:normalized });
  return searchCustomers(state, normalized).map(customer => {
    const receipts = allTransactions.filter(row => row.customerId === customer.id);
    const matchedReceiptIds = new Set(matchingTransactions.filter(row => row.customerId === customer.id).map(row => row.paymentId));
    const orderedReceipts = [...receipts].sort((a, b) => Number(matchedReceiptIds.has(b.paymentId)) - Number(matchedReceiptIds.has(a.paymentId)) || b.date.localeCompare(a.date) || a.paymentId.localeCompare(b.paymentId));
    return {
      customer,
      billing:currentBillPresentation(customer, month, allocations),
      receipts:orderedReceipts.slice(0, 3),
      receiptCount:receipts.length,
      matchingReceiptCount:receipts.filter(row => matchedReceiptIds.has(row.paymentId)).length
    };
  });
}

/** Dues Recovery Overhaul — normalise a saved Pakistani mobile to its
 *  international form for WhatsApp links: 03XX-XXXXXXX, 03XXXXXXXXX
 *  and 923XXXXXXXXX all become +923XXXXXXXXX. Anything already
 *  international, or not a recognisable Pakistani mobile, is returned
 *  unchanged so callers keep their existing behaviour — this never
 *  invents a number, it only re-formats a saved one. */
export function normalisePakistanWhatsAppNumber(phone) {
  const compact = normalisePhoneSyntax(phone);
  if (!compact) return phone;
  const digits = compact.replace(/^\+/, '');
  if (digits.startsWith('92') && digits.length === 12 && digits[2] === '3') return `+${digits}`;
  if (digits.length === 11 && digits.startsWith('03')) return `+92${digits.slice(1)}`;
  return phone;
}

/** Build call and WhatsApp targets without guessing a country code or accepting extension/URL syntax.
 *  Dues Recovery Overhaul: the WhatsApp target is built from the
 *  normalised Pakistani form, so a saved 03xx mobile gets a working
 *  wa.me link instead of a disabled action (the receipt share in
 *  nav-quick-profile.js already normalises the same way). The tel:
 *  target keeps the saved number verbatim, so calls dial exactly
 *  what the owner saved. A number that is neither international nor
 *  a recognisable Pakistani mobile still gets no WhatsApp link. */
export function contactActionTargets(phone) {
  const compact = normalisePhoneSyntax(phone);
  if (!/^\+?\d{3,20}$/.test(compact)) return null;
  const whatsappCompact = normalisePhoneSyntax(normalisePakistanWhatsAppNumber(phone));
  const whatsapp = /^\+?[1-9]\d{7,14}$/.test(whatsappCompact) ? `https://wa.me/${whatsappCompact.replace(/^\+/, '')}` : null;
  return {
    tel:`tel:${compact}`,
    whatsapp
  };
}

/** Plan 511 — ordered profile contact shortcuts: Call → WhatsApp → SMS →
 * Call Alternate (→ WhatsApp Alternate). The WhatsApp slot is always
 * present when a primary-side number is recorded: a link when it parses
 * as international, a disabled action otherwise (the phone-hint text
 * beside it explains why). The alternate number gets its own WhatsApp
 * action when it parses as international. No new contact data. */
export function contactShortcutActions({ phoneTargets, alternateTargets, smsUrl }) {
  const actions = [];
  if (phoneTargets?.tel) actions.push({ kind: 'call', href: phoneTargets.tel });
  if (phoneTargets) {
    if (phoneTargets.whatsapp) actions.push({ kind: 'whatsapp', href: phoneTargets.whatsapp });
    else actions.push({ kind: 'whatsapp', disabled: true });
  }
  if (smsUrl) actions.push({ kind: 'sms', href: smsUrl });
  if (alternateTargets?.tel) actions.push({ kind: 'call-alternate', href: alternateTargets.tel });
  if (alternateTargets?.whatsapp) actions.push({ kind: 'whatsapp-alternate', href: alternateTargets.whatsapp });
  return actions;
}

/** Build a user-reviewed customer follow-up draft; this helper never opens or sends WhatsApp. */
export function createWhatsAppFollowupDraft(phone, customer, details, template = 'friendly') {
  const target = contactActionTargets(phone)?.whatsapp;
  const name = safeLine(customer?.name);
  const outstanding = Number(details?.outstanding);
  const previousBalance = Number(details?.previousBalance ?? 0);
  const dueDate = validCalendarDate(details?.dueDate) ? formatReceiptDate(details.dueDate) : 'Not recorded';
  const packageName = safeLine(details?.packageName, 80) || 'Not recorded';
  if (!target || !name || !Number.isFinite(outstanding) || outstanding < 0 || !Number.isFinite(previousBalance) || previousBalance < 0) return null;
  const paymentAmount = Number(details?.paymentAmount);
  const paymentDate = String(details?.paymentDate ?? '');
  if (template === 'payment-confirmation' && (!Number.isFinite(paymentAmount) || paymentAmount <= 0 || !validCalendarDate(paymentDate))) return null;
  const linesByTemplate = {
    friendly:[`Assalamu alaikum ${name},`, '', `This is a friendly reminder about your Shahdara ISP bill.`, `Outstanding balance: ${formatPKR(outstanding)}`, `Previous balance: ${formatPKR(previousBalance)}`, `Due date: ${dueDate}`, `Package: ${packageName}`, '', `If you have already paid, please let us know so we can check the local record. Thank you.`],
    overdue:[`Assalamu alaikum ${name},`, '', `Our saved record shows an overdue Shahdara ISP balance of ${formatPKR(outstanding)}.`, `Previous balance: ${formatPKR(previousBalance)}`, `Due date: ${dueDate}`, `Package: ${packageName}`, '', `Please let us know if you have already paid, or contact us to discuss the balance. Thank you.`],
    final:[`Assalamu alaikum ${name},`, '', `Final reminder from Shahdara ISP regarding the saved outstanding balance of ${formatPKR(outstanding)}.`, `Previous balance: ${formatPKR(previousBalance)}`, `Due date: ${dueDate}`, `Package: ${packageName}`, '', `Please contact us to settle the balance or tell us if your payment is missing from our records. Thank you.`],
    'payment-confirmation':[`Assalamu alaikum ${name},`, '', `We confirm that a payment of ${formatPKR(paymentAmount)} was recorded on ${formatReceiptDate(paymentDate)} for your Shahdara ISP account.`, `Remaining balance: ${formatPKR(outstanding)}`, `Previous balance: ${formatPKR(previousBalance)}`, `Due date: ${dueDate}`, `Package: ${packageName}`, '', `Thank you.`]
  };
  const lines = linesByTemplate[template];
  if (!lines) return null;
  // Batch13 Due: ticket/boost breakdown rides every template when
  // pending, right after the outstanding line — draft total then
  // matches the Due card and Quick Collect payable.
  const ticketCharges = Number(details?.ticketCharges);
  const boostCharges = Number(details?.boostCharges);
  // Batch19 DUE2: when the caller passes the real breakdown
  // (Due List scorer row), the draft names each part instead of
  // hiding manual baqaya + charges inside "Previous balance":
  // Bill dues / Manual baqaya / Ticket / Boost / Total payable,
  // Previous balance only for genuine old bill arrears, and each
  // date under its own name (a baqaya/charges-only customer no
  // longer reads "Due date: Not recorded"). Callers without a
  // breakdown keep the exact old text.
  const breakdown = details?.breakdown && typeof details.breakdown === 'object' ? details.breakdown : null;
  if (breakdown) {
    const part = (value) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const billDues = part(breakdown.billDues);
    const manualBaqaya = part(breakdown.manualBaqaya);
    const ticket = part(breakdown.ticketCharges ?? ticketCharges);
    const boost = part(breakdown.boostCharges ?? boostCharges);
    // Batch22 Due: next-month bill + installation baqaya named
    // apart. The kul (Total payable) still matches the Due card,
    // but the amount demanded NOW excludes January's bill.
    const futureBill = part(breakdown.futureBill);
    const installationPending = part(breakdown.installationPending ?? details?.installationPending);
    // Batch32 Due: upcoming boost bhi named hissa hai — pehle
    // draft usay ghayab kar deta tha, Total payable mein rakam
    // thi magar satar nahi, aur Balance due now sirf future
    // bill ghataata tha. Har boost apni start tareekh ke saath
    // alag satar hai (list ka jama kul se milay to wohi
    // satrein; na milay to ek satar kul ki, tareekh andazay se
    // kabhi nahi banti), not due yet EN/Urdu dono mein hai.
    const upcomingBoost = part(breakdown.upcomingBoost ?? details?.upcomingBoost);
    const upcomingBoostCents = Math.round(upcomingBoost * 100);
    const upcomingList = (Array.isArray(breakdown.upcomingBoosts)
      ? breakdown.upcomingBoosts
      : (Array.isArray(details?.upcomingBoosts) ? details.upcomingBoosts : []))
      .map((entry) => ({
        startDate: canonicalPaymentDate(entry?.startDate),
        cents: Math.round(part(entry?.amount) * 100)
          || Math.round(part(entry?.amountCents)),
      }))
      .filter((entry) => entry.cents > 0)
      .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
    const upcomingLine = (centsValue, startDate) => startDate
      ? `Upcoming boost / آنے والا بوسٹ: ${formatPKR(centsValue / 100)} — starts ${formatReceiptDate(startDate)}, not due yet / ابھی واجب نہیں`
      : `Upcoming boost / آنے والا بوسٹ: ${formatPKR(centsValue / 100)} — not due yet / ابھی واجب نہیں`;
    const upcomingLines = upcomingBoostCents > 0
      ? (upcomingList.length
        && upcomingList.reduce((sum, entry) => sum + entry.cents, 0) === upcomingBoostCents
        ? upcomingList.map((entry) => upcomingLine(entry.cents, entry.startDate))
        : [upcomingLine(upcomingBoostCents,
          canonicalPaymentDate(breakdown.upcomingBoostStartDate
            ?? details?.upcomingBoostStartDate))])
      : [];
    const dueBillDues = breakdown.dueBillDues !== undefined
      ? part(breakdown.dueBillDues) : Math.max(0, billDues - futureBill);
    const futureMonthLabel = /^\d{4}-(0[1-9]|1[0-2])$/.test(breakdown.futureMonth ?? '')
      ? new Intl.DateTimeFormat('en-PK', { month: 'long', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(`${breakdown.futureMonth}-01T00:00:00Z`))
      : 'next month';
    const breakdownLines = [
      ...((futureBill > 0 || upcomingBoost > 0)
        ? (dueBillDues > 0 ? [`Bill dues due now: ${formatPKR(dueBillDues)}`] : [])
        : (billDues > 0 ? [`Bill dues: ${formatPKR(billDues)}`] : [])),
      ...(futureBill > 0
        ? (Array.isArray(breakdown.futureBills) && breakdown.futureBills.length > 1
          ? breakdown.futureBills.filter((entry) => part(entry?.balance) > 0).map((entry) => {
            const label = /^\d{4}-(0[1-9]|1[0-2])$/.test(entry.month ?? '')
              ? new Intl.DateTimeFormat('en-PK', { month: 'long', year: 'numeric', timeZone: 'UTC' })
                .format(new Date(`${entry.month}-01T00:00:00Z`)) : 'next month';
            return `Next month bill (${label}): ${formatPKR(part(entry.balance))} — due ${validCalendarDate(entry.dueDate) ? formatReceiptDate(entry.dueDate) : label}, not due yet`;
          })
          : [`Next month bill (${futureMonthLabel}): ${formatPKR(futureBill)} — due ${validCalendarDate(breakdown.futureDueDate) ? formatReceiptDate(breakdown.futureDueDate) : futureMonthLabel}, not due yet`])
        : []),
      ...(manualBaqaya > 0 ? [`Manual baqaya: ${formatPKR(manualBaqaya)}`] : []),
      ...(ticket > 0 ? [`Ticket charges pending: ${formatPKR(ticket)}`] : []),
      ...(boost > 0 ? [`Boost charges pending: ${formatPKR(boost)}`] : []),
      ...upcomingLines,
      ...(installationPending > 0 ? [`Installation baqaya: ${formatPKR(installationPending)}`] : []),
      `Total payable: ${formatPKR(outstanding)}`
    ];
    const at = lines.findIndex(line => line.startsWith('Outstanding') || line.includes('outstanding balance') || line.startsWith('Remaining balance') || line.includes('balance of PKR'));
    // Reminder templates demand the due-now figure when a future
    // bill and/or upcoming boost rides the kul — Balance due
    // now = kul − future − upcoming; payment-confirmation keeps
    // remaining kul. Future-only satar byte-identical hai.
    if ((futureBill > 0 || upcomingBoost > 0)
      && template !== 'payment-confirmation' && at >= 0) {
      const separate = futureBill > 0 && upcomingBoost > 0
        ? "next month's bill and upcoming boost are listed separately below"
        : futureBill > 0
          ? "next month's bill is listed separately below"
          : 'upcoming boost is listed separately below';
      lines[at] = `Balance due now: ${formatPKR(Math.max(0, outstanding - futureBill - upcomingBoost))} (${separate}).`;
    }
    lines.splice(at >= 0 ? at + 1 : 2, 0, ...breakdownLines);
    // Previous balance = old bill arrears only; no arrears, no line.
    const prevAt = lines.findIndex(line => line.startsWith('Previous balance:'));
    if (prevAt >= 0) {
      if (part(breakdown.billArrears) > 0) lines[prevAt] = `Previous balance: ${formatPKR(part(breakdown.billArrears))}`;
      else lines.splice(prevAt, 1);
    }
    // Dates under their own names; an unrecorded bill due date is
    // omitted rather than printed as "Not recorded" beside a
    // baqaya/charge date that is the real date owed from.
    const dueAt = lines.findIndex(line => line.startsWith('Due date:'));
    const namedDateLines = [
      ...(validCalendarDate(breakdown.oldestManualBaqayaDate) ? [`Manual baqaya recorded: ${formatReceiptDate(breakdown.oldestManualBaqayaDate)}`] : []),
      ...(validCalendarDate(breakdown.oldestChargeDate) ? [`Oldest charge date: ${formatReceiptDate(breakdown.oldestChargeDate)}`] : [])
    ];
    if (dueAt >= 0) {
      if (validCalendarDate(details?.dueDate)) lines.splice(dueAt + 1, 0, ...namedDateLines);
      else lines.splice(dueAt, 1, ...namedDateLines);
    }
    // Batch20 Due: the waada promise stated truthfully in the
    // reminder templates — overdue, due today, or still ahead —
    // from the scorer row's own date/amount (details.promise*).
    // Payment-confirmation is untouched, and callers without a
    // breakdown never reach here, so their text stays
    // byte-identical. An invalid promise date or a settled
    // balance prints no promise line at all.
    // Batch31 Due: waada tareekh/rakam canonical — slash/Urdu
    // tareekh wahi waada hai jo scorer/chip gintay hain, aur
    // '1,500'/'۱۵۰۰' rakam wahi 1500 hai; kachra rakam null hai
    // (satar baghair rakam ke, jhooti rakam kabhi nahi), Feb31
    // waada bahar hai. ISO/number shakl byte-identical hai.
    const promiseDate = canonicalPaymentDate(details?.promiseDate);
    if (template !== 'payment-confirmation' && outstanding > 0 && promiseDate) {
      const asOf = canonicalPaymentDate(details?.promiseAsOf)
        ?? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
      const promiseAmountCents = canonicalMoneyCents(details?.promiseAmount);
      const promiseAmount = promiseAmountCents !== null && promiseAmountCents > 0
        ? promiseAmountCents / 100 : null;
      const amountPart = promiseAmount !== null
        ? `${formatPKR(promiseAmount)} ` : '';
      // Batch23 Due: the promise figure is compared with the
      // baqaya actually remaining. A part-payment since the
      // waada (promise above the remaining balance) used to read
      // "PKR 2,000 ... is still outstanding" when only PKR 500
      // remained — the draft now names the original waada AND
      // the now-remaining figure, exactly like the Due card chip
      // (due_waada_remaining_now / اب باقی). Promise at or below
      // the remaining balance keeps the old truthful line
      // byte-identical; the Total payable line already names the
      // full remaining figure there.
      const remainingPart = promiseAmount !== null && promiseAmount > outstanding
        ? `; now remaining ${formatPKR(outstanding)}` : '';
      const waadaLine = promiseDate < asOf
        ? (remainingPart
          ? `Waada promise: ${amountPart}was due on ${formatReceiptDate(promiseDate)}${remainingPart}.`
          : `Waada promise: ${amountPart}was due on ${formatReceiptDate(promiseDate)} and is still outstanding.`)
        : promiseDate === asOf
          ? `Waada promise: ${amountPart}due today (${formatReceiptDate(promiseDate)})${remainingPart}.`
          : `Waada promise: ${amountPart}due on ${formatReceiptDate(promiseDate)}${remainingPart}.`;
      const packageAt = lines.findIndex(line => line.startsWith('Package:'));
      lines.splice(packageAt >= 0 ? packageAt + 1 : lines.length, 0, waadaLine);
    }
  } else {
    const chargeLines = [
      ...(Number.isFinite(ticketCharges) && ticketCharges > 0 ? [`Ticket charges pending: ${formatPKR(ticketCharges)}`] : []),
      ...(Number.isFinite(boostCharges) && boostCharges > 0 ? [`Boost charges pending: ${formatPKR(boostCharges)}`] : [])
    ];
    if (chargeLines.length) {
      const at = lines.findIndex(line => line.startsWith('Outstanding') || line.includes('outstanding balance') || line.startsWith('Remaining balance'));
      lines.splice(at >= 0 ? at + 1 : 2, 0, ...chargeLines);
    }
  }
  const message = lines.join('\n');
  return { url:`${target}?text=${encodeURIComponent(message)}`, message };
}

/** Return a user-reviewed wa.me composer URL for one saved receipt; never sends a message. */
// SISP-91: the draft renders in the customer's saved receipt language
// (preferredReceiptLang) when one is set — the preference wins over the
// UI language and over this builder's English default. With no saved
// preference (or 'english') the English text below is byte-identical to
// the pre-SISP-91 draft. The SISP-2 breakdown and SISP-33 FIFO lines
// come from the shared billing-cycle helpers in every language, exactly
// as before; dates, PKR amounts and method names keep their formats.
const RECEIPT_DRAFT_TEXT = Object.freeze({
  english: {
    header: '🧾 SHAHDARA ISP — PAYMENT RECEIPT',
    customer: '👤 Customer', customerNumber: '🆔 Customer #', paidBy: 'Paid by',
    // Polish #12: the customer's area, same words as the Quick Collect
    // WhatsApp receipt's Area line.
    area: '📍 Area',
    amountReceived: '💰 Amount Received',
    receivedDate: '📅 Received date', method: '💳 Method', billingMonth: '📆 Billing Month',
    packageDate: '📦 Package date', renewalNote: '(renewal day: 1st of every month)',
    breakdownHeading: '📋 Bill breakdown:', fifoHeading: '💠 FIFO taqseem:',
    ticketCharge: (ticketId) => `🔧 Murammat / Material Charge (${ticketId})`,
    statusPaid: '✅ Status: PAID', statusPartial: '🟠 Status: PARTIAL',
    // Plan 561: the status lines for the receipts billStatus cannot
    // express — CREDIT RECEIVED, RECEIVED (balance unknown) and VOID.
    statusCredit: '✅ Status: CREDIT RECEIVED', statusReceived: '✅ Status: RECEIVED', statusVoid: '❌ Status: VOID',
    creditNote: '💡 Bill already covered before this payment — recorded as credit',
    voidNote: '❌ This payment was voided and counts as no payment',
    outstanding: '💵 Outstanding', outstandingZero: '💵 Outstanding: PKR 0',
    nextBillDue: '📅 Next Bill Due', billAmount: '💳 Bill Amount', currentBillDue: '📅 Current Bill Due',
    payBy5: '⚠️ Please pay by the 5th to avoid service interruption. thanks 🥰',
    notAvailable: 'Not available', notRecorded: 'Not recorded',
    // Plan 563: the tax, package-updated and advance-credit lines
    // respect the receipt language — English forms here; the bilingual
    // literals these lines printed before live on in the Quick
    // Collect bilingual dictionary, which is the bilingual default.
    salesTax: 'Sales tax (19.5%)',
    packageUpdated: 'Package updated',
    advanceApplied: 'Advance Credit Applied',
    advanceRemaining: 'Remaining Advance Balance'
  },
  urdu: {
    header: '🧾 شاہدرہ آئی ایس پی — ادائیگی کی رسید',
    customer: '👤 صارف', customerNumber: '🆔 صارف نمبر', paidBy: 'ادا کنندہ',
    area: '📍 علاقہ',
    amountReceived: '💰 رقم موصول',
    receivedDate: '📅 وصولی کی تاریخ', method: '💳 طریقہ ادائیگی', billingMonth: '📆 بل کا مہینہ',
    packageDate: '📦 پیکیج کی تاریخ', renewalNote: '(تجدید ہر مہینے کی 1 تاریخ کو)',
    breakdownHeading: '📋 بل کی تفصیل:', fifoHeading: '💠 فائیفو تقسیم:',
    ticketCharge: (ticketId) => `🔧 مرمت / سامان چارج (${ticketId})`,
    statusPaid: '✅ کیفیت: مکمل ادا شدہ', statusPartial: '🟠 کیفیت: جزوی ادائیگی',
    statusCredit: '✅ کیفیت: کریڈٹ موصول', statusReceived: '✅ کیفیت: موصول', statusVoid: '❌ کیفیت: منسوخ',
    creditNote: '💡 بل اس ادائیگی سے پہلے مکمل ہو چکا تھا — کریڈٹ کے طور پر درج ہے',
    voidNote: '❌ یہ ادائیگی منسوخ کر دی گئی ہے اور اسے کوئی ادائیگی نہیں مانا جائے گا',
    outstanding: '💵 بقایا رقم', outstandingZero: '💵 بقایا رقم: PKR 0',
    nextBillDue: '📅 اگلے بل کی آخری تاریخ', billAmount: '💳 بل کی رقم', currentBillDue: '📅 موجودہ بل کی آخری تاریخ',
    payBy5: '⚠️ سروس کی بندش سے بچنے کے لیے ہر مہینے کی 5 تاریخ تک ادائیگی فرمائیں۔ شکریہ 🥰',
    notAvailable: 'دستیاب نہیں', notRecorded: 'درج نہیں',
    // Plan 563: Urdu-script forms — the app's own Urdu words (the
    // tax/boost words from the bilingual literals; the advance pair
    // from the PNG model's 'پیشگی کریڈٹ' / 'باقی پیشگی بیلنس').
    salesTax: 'سیلز ٹیکس (19.5%)',
    packageUpdated: 'پیکیج اپڈیٹ',
    advanceApplied: 'پیشگی کریڈٹ',
    advanceRemaining: 'باقی پیشگی بیلنس'
  },
  roman: {
    header: '🧾 SHAHDARA ISP — ADAIGI KI RASEED',
    customer: '👤 Customer', customerNumber: '🆔 Customer #', paidBy: 'Ada karne wala',
    area: '📍 Ilaqa',
    amountReceived: '💰 Raqam Wasool',
    receivedDate: '📅 Wasooli ki tareekh', method: '💳 Tareeqa-e-Adaigi', billingMonth: '📆 Bill ka maheena',
    packageDate: '📦 Package ki tareekh', renewalNote: '(tajdeed har maheenay ki 1 tareekh ko)',
    breakdownHeading: '📋 Bill ki tafseel:', fifoHeading: '💠 FIFO taqseem:',
    ticketCharge: (ticketId) => `🔧 Murammat / Material Charge (${ticketId})`,
    statusPaid: '✅ Status: MUKAMMAL ADA SHUDA', statusPartial: '🟠 Status: JUZWI ADAIGI',
    statusCredit: '✅ Status: CREDIT WASOOL', statusReceived: '✅ Status: WASOOL', statusVoid: '❌ Status: MANSUKH',
    creditNote: '💡 Bill is adaigi se pehle mukammal ho chuka tha — credit ke tor par darj hai',
    voidNote: '❌ Ye adaigi mansukh kar di gayi hai aur isay koi adaigi nahi mana jaye ga',
    outstanding: '💵 Baqaya raqam', outstandingZero: '💵 Baqaya raqam: PKR 0',
    nextBillDue: '📅 Aglay bill ki aakhri tareekh', billAmount: '💳 Bill ki raqam', currentBillDue: '📅 Mojooda bill ki aakhri tareekh',
    payBy5: '⚠️ Service bandish se bachne ke liye har maheenay ki 5 tareekh tak adaigi kar dein. Shukriya 🥰',
    notAvailable: 'Dastiyab nahi', notRecorded: 'Darj nahi',
    // Plan 563: Roman-Urdu forms — the loanwords the Roman entries
    // already use for these concepts (cf. 'Manual Baqaya').
    salesTax: 'Sales tax (19.5%)',
    packageUpdated: 'Package updated',
    advanceApplied: 'Advance Credit Istemal Hua',
    advanceRemaining: 'Baqi Advance Balance'
  }
});

export function createReceiptWhatsAppDraft(phone, receipt, options = {}) {
  const target = contactActionTargets(phone)?.whatsapp;
  const amount = Number(receipt?.amount);
  const name = safeLine(receipt?.customerName);
  const method = safeLine(receipt?.method, 40);
  const customerNumber = Number(receipt?.customerNumber);
  // Batch31 Due: tareekh/mahina aaghaz mein canonical — slash,
  // dot aur Urdu-digit shaklein wahi din/mahina hain jo
  // allocation/latest-receipt gintay hain, is liye draft NULL
  // nahi hota; namumkin din/mahina (Feb31, 2026/13) canonical
  // null hai aur gate se bahar hai. Neeche ki har satar
  // (received date, billing month, package date, next bill)
  // canonical shakl parhti hai; ISO draft byte-identical hai
  // aur asal record rewrite nahi hota.
  const date = canonicalPaymentDate(receipt?.date);
  const month = canonicalBillMonth(receipt?.month);
  if (!target || !name || !Number.isSafeInteger(customerNumber) || customerNumber < 1 || !Number.isFinite(amount) || amount <= 0 || !date || !month || !PAYMENT_METHODS.includes(method)) return null;
  // Batch31 Due: voided ki EK pehchan draft bhar ke liye —
  // isVoidedPayment wohi qaida hai jo allocation/receipts
  // parhtay hain (true/1/'true'/'yes'/'void' sab voided,
  // 'false'/'0' zinda). Pehle sakht === true ki wajah se
  // voided 'yes' draft PAID bolta tha.
  const receiptVoided = isVoidedPayment(receipt);

  const lang = sanitizeReceiptLang(options.lang ?? receipt?.receiptLang);
  const L = RECEIPT_DRAFT_TEXT[lang] ?? RECEIPT_DRAFT_TEXT.english;
  // The default/English layout keeps its long-standing literal lines
  // verbatim (tests/deployment.test.js source-pins them); the urdu and
  // roman layouts render the same lines through the dictionary above.
  const englishLayout = lang !== 'urdu' && lang !== 'roman';
  const billAmount = Number(receipt?.billAmount);
  const balanceDueCents = Number(receipt?.balanceDueCents);
  const hasBillContext = Number.isFinite(billAmount) && billAmount > 0 && Number.isSafeInteger(balanceDueCents) && balanceDueCents >= 0;
  const requestedStatus = receipt?.billStatus ?? receipt?.status;
  // Plan 561: buildPaymentReceipt stamps its status uppercase ('PAID',
  // 'PARTIAL', 'CREDIT RECEIVED', 'RECEIVED', 'VOID'); the draft's
  // billStatus mapping reads lowercase ('paid', 'partial'). Normalise
  // the two settled values so a caller passing the receipt status
  // straight through — or the full snapshot (Plan 562) — still lands in
  // the paid/partial branches exactly as the mapped values do.
  const normalizedStatus = requestedStatus === 'PAID' ? 'paid'
    : requestedStatus === 'PARTIAL' ? 'partial'
    : requestedStatus;
  // A voided payment's receipt status is VOID by construction
  // (receipt.js stamps VOID regardless of the figures), so it can never
  // land in the paid/partial branches — the Transactions list spreads the
  // row into the draft, and its bill status ('partial' for the bill the
  // voided payment sits on) would otherwise satisfy the partial branch's
  // own figure check and masquerade as the receipt status.
  const billStatus = hasBillContext && !receiptVoided
    ? normalizedStatus === 'paid' && balanceDueCents === 0 ? 'paid'
      : normalizedStatus === 'partial' && balanceDueCents > 0 ? 'partial'
        : null
    : null;
  // Plan 561: the receipt status for the drafts billStatus cannot
  // express. Every production caller maps only PAID/PARTIAL into
  // billStatus, so CREDIT RECEIVED, RECEIVED and VOID arrive as
  // billStatus null and the draft used to print nothing after the
  // amount — no status, no outstanding, no next-bill date. Resolve them
  // here: the receipt status first when the caller passed it (uppercase,
  // exactly as buildPaymentReceipt stamps it — a lowercase bill status
  // leaking in through a spread row is never one), else the voided flag,
  // else the figures the draft already receives. Only VOID can carry a
  // positive balance with billStatus null (PARTIAL maps to 'partial'),
  // and only a covered bill can read balanceDueCents 0 with billStatus
  // null — so the figure fallback is exact except for a voided payment
  // on an already-covered bill via a caller that passes neither status
  // nor voided, which reads CREDIT RECEIVED with a true PKR 0
  // outstanding; Plan 562 (full snapshot at the call sites) removes
  // even that ambiguity. A caller claiming paid/partial whose figures
  // disagree gets no block at all, exactly as before.
  const settledClaim = ['paid', 'partial'].includes(String(receipt?.billStatus ?? '').toLowerCase())
    || requestedStatus === 'PAID' || requestedStatus === 'PARTIAL';
  let draftReceiptStatus = null;
  if (billStatus === null) {
    if (requestedStatus === 'CREDIT RECEIVED' || requestedStatus === 'RECEIVED' || requestedStatus === 'VOID') {
      draftReceiptStatus = requestedStatus;
    } else if (receiptVoided) {
      draftReceiptStatus = 'VOID';
    } else if (!hasBillContext) {
      draftReceiptStatus = 'RECEIVED';
    } else if (!settledClaim) {
      draftReceiptStatus = balanceDueCents > 0 ? 'VOID' : 'CREDIT RECEIVED';
    }
  }
  const paidBy = safeLine(receipt?.paidBy, 100);
  // Polish #12: the customer's area, passed in from buildPaymentReceipt
  // by the caller (app.js). Never a blank or a guess: without one the
  // line reads the dictionary's 'not recorded', exactly like the
  // printed receipt's fallback.
  const area = safeLine(receipt?.area, 100) || L.notRecorded;
  const packageDate = formatReceiptDate(receiptMonthDate(month, 1)) ?? L.notAvailable;
  const lines = [
    L.header,
    '',
    `${L.customer}: ${name}`,
    `${L.customerNumber}: ${customerNumber}`,
    `${L.area}: ${area}`,
    ...(paidBy ? [`${L.paidBy}: ${paidBy}`] : []),
    '',
    // Plan 561: one amount label on both branches — the Quick Collect
    // draft always says "Amount Received"
    // (formatQuickCollectWhatsAppReceipt), and the paid/partial flip said
    // two different things for the same money.
    `${L.amountReceived}: ${formatPKR(amount)}`,
    englishLayout ? `📅 Received date: ${formatReceiptDate(date)}` : `${L.receivedDate}: ${formatReceiptDate(date)}`,
    `${L.method}: ${method}`,
    `${L.billingMonth}: ${formatReceiptMonth(month)}`,
    englishLayout ? `📦 Package date: ${packageDate} (renewal day: 1st of every month)` : `${L.packageDate}: ${packageDate} ${L.renewalNote}`
  ];

  // SISP-2: itemized arrears breakdown on the WhatsApp receipt, when the
  // caller attached one (app.js computes it per bill month).
  if (receipt?.arrearsBreakdown) {
    lines.push('', L.breakdownHeading, ...arrearsBreakdownTextLines(receipt.arrearsBreakdown));
  }

  // SISP-33: FIFO split of this payment plus the remaining split, when
  // the caller attached them (app.js passes them from buildPaymentReceipt).
  if (receipt?.fifoAllocation && receipt?.fifoRemaining && receipt?.fifoShow) {
    lines.push('', L.fifoHeading, ...fifoTextLines(receipt.fifoAllocation, receipt.fifoRemaining));
  }

  // SISP-43: billed ticket charges this payment settled, when the caller
  // attached them (app.js passes them from buildPaymentReceipt). Only
  // well-formed lines print — a malformed stamp never breaks the draft.
  const ticketChargeLines = (Array.isArray(receipt?.ticketCharges) ? receipt.ticketCharges : [])
    .filter((line) => /^TKT-\d+$/.test(String(line?.ticketId ?? '')) && Number.isFinite(Number(line?.amount)) && Number(line.amount) > 0)
    .map((line) => `${L.ticketCharge(line.ticketId)}: ${formatPKR(Number(line.amount))}`);
  if (ticketChargeLines.length > 0) {
    lines.push('', ...ticketChargeLines);
  }

  // Polish #11: the sales tax recorded on the bill, when the caller
  // attached it (app.js passes it from buildPaymentReceipt). Only a
  // well-formed positive figure prints — an untaxed receipt shows no
  // tax line, never PKR 0. Plan 563: the label comes from the
  // dictionary, so the line follows the receipt language.
  const salesTaxCents = Number(receipt?.salesTaxCents);
  if (Number.isFinite(salesTaxCents) && salesTaxCents > 0) {
    lines.push(`🧾 ${L.salesTax}: ${formatSalesTaxAmount(salesTaxCents)}`);
  }

  // Polish #11: the package this payment just moved the profile to,
  // when the caller attached the follow note (app.js passes it from
  // the follow). Only a well-formed follow prints. Plan 563: the
  // label comes from the dictionary.
  const autoPackage = receipt?.autoPackage;
  if (autoPackage && typeof autoPackage === 'object' && Number.isFinite(Number(autoPackage.fee)) && Number(autoPackage.fee) > 0) {
    const autoLabel = typeof autoPackage.packageLabel === 'string' && autoPackage.packageLabel.trim() !== '' ? `${autoPackage.packageLabel.trim()} — ` : '';
    lines.push(`📦 ${L.packageUpdated}: ${autoLabel}${formatPKR(Number(autoPackage.fee))}`);
  }

  // SISP-194: advance credit involved in this receipt, when the caller
  // attached it (app.js passes it from buildPaymentReceipt). Only a
  // well-formed pair of figures prints — a malformed block never
  // breaks the draft. Plan 563: the labels come from the dictionary —
  // the line was English-only before, in every language.
  const advanceCredit = receipt?.advanceCredit;
  if (advanceCredit
    && Number.isFinite(Number(advanceCredit.applied)) && Number(advanceCredit.applied) >= 0
    && Number.isFinite(Number(advanceCredit.remaining)) && Number(advanceCredit.remaining) >= 0) {
    lines.push('', `💎 ${L.advanceApplied}: ${formatPKR(Number(advanceCredit.applied))} • ${L.advanceRemaining}: ${formatPKR(Number(advanceCredit.remaining))}`);
  }

  // SISP-158: shared-router split lines, when the caller attached the
  // receipt's contributor split (app.js passes buildPaymentReceipt's
  // contributorSplit). Shape-checked like the ticket lines above — a
  // malformed split never breaks the draft.
  const split = receipt?.contributorSplit;
  if (split && Array.isArray(split.rows) && split.main && typeof split.main === 'object') {
    const splitRow = (row) => t('contrib_wa_row', null, { name: safeLine(row?.name), share: formatPKR(Number(row?.share) || 0), paid: formatPKR(Number(row?.paid) || 0), remaining: formatPKR(Number(row?.remaining) || 0) });
    lines.push('', t('contrib_wa_heading'), ...split.rows.map(splitRow), splitRow(split.main));
  }

  // SISP-128: "Last 3 Payments" mini-history, when the caller attached
  // the receipt snapshot's previousPayments (app.js passes them from
  // buildPaymentReceipt, like fifoAllocation above). Rows are validated
  // like the ticket-charge lines: a malformed row never breaks the
  // draft, it is simply skipped.
  // Batch31 Due: history tareekh bhi canonical — slash/Urdu
  // satar girti nahi, namumkin din (Feb31) phir bhi bahar hai.
  const historyLines = (Array.isArray(receipt?.previousPayments) ? receipt.previousPayments : [])
    .map((row) => ({ row, date: canonicalPaymentDate(row?.date) }))
    .filter(({ row, date }) => row && date && Number.isFinite(Number(row.amount)))
    .slice(0, 3)
    .map(({ row, date }) => {
      const label = safeLine(historyRowLabel(row), 60) || safeLine(row.receiptRef, 60) || '';
      return `• ${[formatReceiptDate(date), formatPKR(Number(row.amount)), safeLine(row.method, 40), label].filter(Boolean).join(' · ')}`;
    });
  if (historyLines.length > 0) {
    lines.push('', `📜 ${t('rcpt_hist_heading', 'en')} / ${t('rcpt_hist_heading', 'ur')}:`, ...historyLines);
  }

  // SISP-101: a payment that waived the bill's late fee at collect time
  // says so on the WhatsApp receipt too, when the caller attached the
  // waived amount (app.js passes it from buildPaymentReceipt). Only a
  // well-formed positive amount prints — a malformed value never does.
  const waivedAmount = Number(receipt?.waivedAmount);
  if (Number.isFinite(waivedAmount) && waivedAmount > 0) {
    lines.push(`🎟️ ${t('lfw_whatsapp', null, { amount: formatPKR(waivedAmount) })}`);
  }

  // Batch31 Due: billDueDate canonical — slash/Urdu due tareekh
  // 'Not recorded' nahi, asal tareekh hai; namumkin din phir
  // bhi Not recorded hai, andaza kabhi nahi.
  const currentBillDue = formatReceiptDate(canonicalPaymentDate(receipt?.billDueDate)) ?? L.notRecorded;
  if (billStatus === 'paid') {
    const nextBillDueDate = nextCycleDueDateFromBillMonth(month);
    const nextBillDue = formatReceiptDate(nextBillDueDate) ?? L.notAvailable;
    lines.push(
      '',
      L.statusPaid,
      L.outstandingZero,
      '',
      '━━━━━━━━━━━━━━',
      englishLayout ? `📅 Next Bill Due: ${nextBillDue}` : `${L.nextBillDue}: ${nextBillDue}`,
      '',
      L.payBy5
    );
  } else if (billStatus === 'partial') {
    lines.push(
      '',
      L.statusPartial,
      `${L.outstanding}: ${formatPKR(balanceDueCents / 100)}`,
      `${L.billAmount}: ${formatPKR(billAmount)}`,
      englishLayout ? `📅 Current Bill Due: ${currentBillDue}` : `${L.currentBillDue}: ${currentBillDue}`,
      L.payBy5
    );
  } else if (draftReceiptStatus === 'CREDIT RECEIVED') {
    // Plan 561: the bill was already covered before this payment, so
    // this payment arrived as credit — outstanding PKR 0, credit noted,
    // and the next bill due exactly as on a paid draft.
    const nextBillDueDate = nextCycleDueDateFromBillMonth(month);
    const nextBillDue = formatReceiptDate(nextBillDueDate) ?? L.notAvailable;
    lines.push(
      '',
      L.statusCredit,
      L.outstandingZero,
      L.creditNote,
      '',
      '━━━━━━━━━━━━━━',
      englishLayout ? `📅 Next Bill Due: ${nextBillDue}` : `${L.nextBillDue}: ${nextBillDue}`,
      '',
      L.payBy5
    );
  } else if (draftReceiptStatus === 'VOID') {
    // Plan 561: a voided payment counts as no payment — the draft says
    // so and shows no outstanding figure that could read as owed.
    lines.push(
      '',
      L.statusVoid,
      L.voidNote
    );
  } else if (draftReceiptStatus === 'RECEIVED') {
    // Plan 561: the balance is unknown (unpriced bill, or no bill
    // context at all) — the draft says the payment was received and
    // states the outstanding as not available, never a guessed figure.
    lines.push(
      '',
      L.statusReceived,
      `${L.outstanding}: ${L.notAvailable}`,
      ...(Number.isFinite(billAmount) && billAmount > 0 ? [`${L.billAmount}: ${formatPKR(billAmount)}`] : []),
      englishLayout ? `📅 Current Bill Due: ${currentBillDue}` : `${L.currentBillDue}: ${currentBillDue}`,
      L.payBy5
    );
  }

  // Receipt polish 7: the terms phrase + support line ride every
  // receipt draft (paid, partial, or no bill context), right after
  // the 5th-date reminder they restate.
  lines.push('', receiptTermsNoteText());

  // SISP-120: the fixed thank-you line rides only on a starred
  // customer's draft (the resolver attaches the live-derived flag).
  if (receipt?.starTimelyPayer === true) {
    lines.push('', t('star_receipt_thanks'));
  }

  // SISP-96: the owner-configured receipt footer (built once by
  // receipt-footer-studio.js, passed in by the host as receiptFooterText)
  // closes the draft verbatim. Absent/empty on unconfigured setups, so
  // the draft stays byte-identical to before.
  const footerText = typeof receipt?.receiptFooterText === 'string' ? receipt.receiptFooterText.trim() : '';
  if (footerText) {
    lines.push('', footerText);
  }

  const message = lines.join('\n');
  return { url:`${target}?text=${encodeURIComponent(message)}`, message };
}

const escapeHtml = value => String(value ?? '').replace(/[&<>\"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '\"':'&quot;', "'":'&#39;' }[ch]));

// SISP-41: the 1-tap PNG receipt button for one saved payment in the
// Customer Profile receipt actions. The host binds [data-png-receipt]
// clicks to downloadPngReceipt (the SISP-6 generator: stamped PNG via
// generateReceiptPNG + shareOrDownloadPng); this helper owns the markup so
// the profile history rows and any other profile surface render the exact
// same button (class, data attributes, i18n label) — never a dead button.
// The optional 5th label param lets the Transactions finder show the
// concise '🖼️ PNG' label; every other caller passes nothing and keeps
// the shared 'PNG receipt' text (prof_hist_png_receipt, shared with
// the profile history buttons — never renamed).
export function pngReceiptButtonMarkup(customerId, month, paymentId, customerNumber, label = null) {
  return `<button class="print-receipt-button png-receipt-button" type="button" data-png-receipt data-customer-id="${escapeHtml(customerId)}" data-month="${escapeHtml(month)}" data-payment-id="${escapeHtml(paymentId)}" aria-label="${t('prof_hist_png_receipt_aria', null, { number: customerNumber })}">${label ? escapeHtml(label) : t('prof_hist_png_receipt')}</button>`;
}

// SISP-65: the [🔊 Speak Due] button for the profile heading actions.
// Markup-only helper, the same pattern as pngReceiptButtonMarkup
// above: app.js binds [data-speak-due] clicks to speakCustomerDue
// (field-mode.js), which speaks the customer's name + net due built
// from the SAME allocation-engine figures Field Mode shows
// (fieldModeCustomerStatus) — no second balance computation lives
// here; this helper only owns the markup so the label/i18n stay put.
export function speakDueButtonMarkup(customerNumber) {
  return `<button class="secondary-button speak-due-button profile-info-btn-speak" type="button" data-speak-due aria-label="${t('speak_due_aria', null, { number: customerNumber })}"><span class="ds-action-icon" data-ds-icon="Volume2" aria-hidden="true"></span><span class="profile-info-btn-label">${t('speak_due_btn')}</span></button>`;
}

/** Bind each actual receipt only to its owning profile's saved number and identity. */
export function resolveReceiptWhatsAppAction(customer, receipt) {
  if (!customer?.id || !receipt || receipt.customerId !== customer.id) return { type:'unavailable', reason:'customer-mismatch' };
  // SISP-118: receipt drafts target the customer's WhatsApp number when
  // one is recorded (falling back to the primary phone inside the seam).
  const phone = whatsappPhoneFor(customer);
  if (!contactActionTargets(phone)?.whatsapp) return { type:'phone-required', hasSavedPhone:Boolean(phone) };
  const draft = createReceiptWhatsAppDraft(phone, {
    ...receipt,
    customerName:customer.name,
    customerNumber:customer.customerNumber,
    starTimelyPayer: evaluateStarTimelyPayer({ customers:[customer] }, customer).starred
  }, { lang: receiptLangPreference(customer) });
  return draft ? { type:'draft', draft } : { type:'unavailable', reason:'invalid-receipt' };
}

/**
 * SISP-92: GPS pin presentation for the profile view. Reads only the
 * stored gpsLat / gpsLng pair — a customer without a pin reports
 * hasPin false with no coordinates and no Maps link, never a guessed
 * location. coordsLabel keeps Latin digits (house coordinate rule).
 */
export function gpsPinPresentation(customer) {
  const pin = normalizeGpsPin(customer);
  if (!pin) {
    return { hasPin: false, lat: null, lng: null, coordsLabel: '', mapsUrl: null };
  }
  return {
    hasPin: true,
    lat: pin.lat,
    lng: pin.lng,
    coordsLabel: formatGpsCoords(pin),
    mapsUrl: googleMapsUrl(pin)
  };
}

// Polish #28 Phase B (Req 3) — the profile view renders an empty
// OPTIONAL value as the language-neutral em dash "—" instead of "Not
// set" / "Not recorded" / a blank. The dash is applied at the profile
// render site through these helpers — never by changing the shared
// prof_not_set / prof_not_recorded dictionary values (they are also
// read by router-credentials.js and welcome-agreement-slip.js) and
// never by changing the shared money formatters, whose literal 'Not
// set' fallback stays for callers outside the profile view. A value
// that carries a STATE (service status, vacation hold, shield, usual
// pay day) keeps its label — a state is not an empty value.
export const PROFILE_EMPTY_DASH = '—';

export function profileEmptyText(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ? PROFILE_EMPTY_DASH : value;
}

export function profileEmptyMoney(value) {
  // Rupees: null / undefined / '' / boolean / non-finite is empty; a
  // real 0 is a figure and formats as PKR 0.
  return value === null || value === undefined || value === '' || typeof value === 'boolean' || !Number.isFinite(value) ? PROFILE_EMPTY_DASH : formatPKR(value);
}

export function profileEmptyTax(cents) {
  // Cents: same empty rule as profileEmptyMoney, through the shared
  // sales-tax formatter.
  return cents === null || cents === undefined || cents === '' || typeof cents === 'boolean' || !Number.isFinite(cents) ? PROFILE_EMPTY_DASH : formatSalesTaxAmount(cents);
}

function profileProfitMissingLabels(customer) {
  // The missing-component rule mirrors customerPackageProfit exactly:
  // profit is null ONLY when the provider cost or the selling amount
  // is null / undefined — the '' empty-string edge is Phase D's.
  const labels = [];
  // Polish #28 Phase D: an empty string is missing, not zero — Number('')
  // is 0, so a blank cost used to read as a recorded PKR 0 and the
  // gross silently dropped by the selling amount.
  const isMissing = (value) => value === null || value === undefined || value === '' || !Number.isFinite(Number(value));
  if (isMissing(customer.monthlyPurchaseCost)) labels.push(t('prof_field_purchase_cost'));
  if (isMissing(customer.monthlySellingAmount)) labels.push(t('prof_field_selling'));
  return labels;
}

export function profileProfitDisplay(customer, profit) {
  if (profit !== null) return formatPKR(profit);
  // Req 7's note, in its Phase B form: the dash plus the missing
  // components, never a zero and never a silent gap. The full Req 7
  // machinery (net profit, investment breakdown, recovery) is Phase D.
  return `${PROFILE_EMPTY_DASH} (${t('prof_missing_note', null, { items: profileProfitMissingLabels(customer).join(' / ') })})`;
}

// Polish #28 Phase B (Req 4) — the DERIVED service status. Precedence:
// Suspended > Expired > Vacation > Offline > Active > Not chosen. The
// pill is the derived indicator; the Service-group row keeps the
// STORED status label exactly as today, and the detail-head
// #profileServiceStatusBadge shows the same derived pill (profile
// redesign, Step 2), so header and view agree. Pure: the
// caller passes the open suspension record in — this module never
// reads a store. `today` is the Asia/Karachi local date ('YYYY-MM-DD',
// string compare) passed by the caller.
export function profileServiceState(customer, { today, openSuspension } = {}) {
  const suspensionDate = openSuspension?.suspensionDate;
  if (openSuspension?.status === 'open' && suspensionDate) {
    return {
      state: 'suspended',
      label: t('prof_status_suspended_date', null, { date: formatReceiptDate(suspensionDate) || suspensionDate }),
      modifier: 'offline',
    };
  }
  if (customer.cancellationDate) {
    return { state: 'expired', label: t('prof_status_expired'), modifier: 'not-set' };
  }
  if (customer.expiryDate && validCalendarDate(customer.expiryDate) && customer.expiryDate < today) {
    return { state: 'expired', label: t('prof_status_expired'), modifier: 'not-set' };
  }
  if (pauseBillingSummary(customer).active) {
    const start = customer.pauseStartDate;
    return {
      state: 'vacation',
      label: start
        ? t('prof_status_vacation_since', null, { date: formatReceiptDate(start) || start })
        : t('prof_status_vacation'),
      modifier: 'vacation',
    };
  }
  if (customer.serviceStatus === 'offline') {
    return { state: 'offline', label: t('prof_service_offline'), modifier: 'offline' };
  }
  if (customer.serviceStatus === 'active') {
    return { state: 'active', label: t('prof_service_active'), modifier: 'active' };
  }
  // 'not-set' and any unknown stored value fall to Not chosen — an
  // unknown status is never silently read as Active.
  return { state: 'not-chosen', label: t('prof_service_not_chosen'), modifier: 'not-set' };
}

// Profile Polish C (15) — the bare status word for the section-header
// pill: just the word ("Active", "Vacation", "Suspended", ...), never
// the dated label ("Vacation · since Nov 3 2026") and never a "·"
// separator. The word comes from the same label keys the derived
// state already uses, so the header pill and the header badge agree
// on the word. An unknown state falls back to the full label — a pill
// with the label is better than a pill with nothing.
const SERVICE_STATUS_WORD_KEYS = Object.freeze({
  active: 'prof_service_active',
  offline: 'prof_service_offline',
  vacation: 'prof_status_vacation',
  suspended: 'prof_status_suspended',
  expired: 'prof_status_expired',
  'not-chosen': 'prof_service_not_chosen',
});

export function profileServiceStatusWord(serviceState) {
  const key = SERVICE_STATUS_WORD_KEYS[serviceState?.state];
  return key ? t(key) : (serviceState?.label ?? '');
}

export function profileServiceStatusPillHtml(serviceState, { wordOnly = false } = {}) {
  const text = wordOnly ? profileServiceStatusWord(serviceState) : serviceState.label;
  return `<span class="profile-service-status profile-service-status-${serviceState.modifier}">${escapeHtml(text)}</span>`;
}

export function profileIdentityLine(customer) {
  // Pucho + Profile Header Polish (D3): the identity line under the name
  // is phone-only now — the top row already shows
  // 'CUSTOMER #N · {mohalla}', so a mohalla here would print it twice.
  // A missing phone still returns '' (the line is omitted, never dashed).
  // Pure: reads only the record.
  const phone = typeof customer?.phone === 'string' ? customer.phone.trim() : '';
  return phone;
}

// SISP-8: vacation-hold summary for the profile view (Service group row)
// and the profile header badge. Reads only the stored hold fields — it
// never decides billing; isBillingPaused in pause-billing.js does that.
export function pauseBillingSummary(customer) {
  const { paused, pauseStartDate, autoResumeDate, pauseSkippedMonths } = sanitizePauseFields(customer);
  const active = paused === true && pauseStartDate !== null;
  const skippedNote = pauseSkippedMonths.length > 0
    ? (pauseSkippedMonths.length === 1 ? t('prof_pause_skipped_1') : t('prof_pause_skipped_n', null, { n: pauseSkippedMonths.length }))
    : '';
  const label = (paused !== true || !pauseStartDate)
    ? t('prof_pause_not_paused')
    : (autoResumeDate
      ? t('prof_pause_since_resume', null, { start: pauseStartDate, resume: autoResumeDate })
      : t('prof_pause_since_until', null, { start: pauseStartDate }));
  return {
    active,
    paused,
    pauseStartDate,
    autoResumeDate,
    pauseSkippedMonths,
    label,
    detail: active
      ? t('prof_pause_detail_active', null, { label, skipped: skippedNote })
      : (pauseSkippedMonths.length > 0
        ? t('prof_pause_detail_inactive_skipped', null, { skipped: skippedNote })
        : t('prof_pause_not_paused'))
  };
}

// SISP-153: seasonal keep-alive summary for the profile view (Service
// group row). Presentation only — pricing itself is decided by
// applicablePriceForMonth via seasonal-downgrade.js. The row exists
// only while the current month is inside the seasonal window; once the
// window has passed the triple is history and nothing renders.
export function seasonalBillingSummary(customer, currentMonth) {
  const triple = sanitizeSeasonalFields(customer);
  if (triple.seasonalRatePKR === null) return { hasSeasonal: false, active: false, detail: '' };
  const active = seasonalStateForMonth(customer, currentMonth) === 'active';
  return {
    hasSeasonal: true,
    active,
    ...triple,
    detail: active
      ? t('prof_seasonal_active', null, {
        rate: formatPKR(triple.seasonalRatePKR),
        month: formatReceiptMonth(triple.seasonalUntilMonth) ?? triple.seasonalUntilMonth,
        restore: formatPKR(triple.restorePackageRatePKR)
      })
      : ''
  };
}

// SISP-47: vacation-hold router presentation for the profile view —
// decides WHICH 1-click snippet the operator needs next, so the router
// half of a hold is always an explicit paste, never a silent change:
//   hold scheduled/active -> the DISABLE snippet (secret off + drop
//     the live session);
//   auto-resume date reached ('expired'), or the customer was resumed
//     in the app after a recorded hold -> the ENABLE snippet;
//   no hold and no hold history -> not visible at all.
// Pure presentation: it reads the stored hold fields and builds text;
// it never writes the ledger and never touches the router.
export function vacationHoldRouterPresentation(customer, { todayStr = '' } = {}) {
  const { paused, pauseStartDate, autoResumeDate, pauseSkippedMonths } = sanitizePauseFields(customer);
  const state = vacationHoldState(customer, todayStr);
  if (state === 'active' || state === 'scheduled') {
    return {
      visible: true,
      mode: 'disable',
      state,
      statusText: state === 'scheduled'
        ? t('prof_hold_status_scheduled', null, { start: pauseStartDate })
        : (autoResumeDate
          ? t('prof_hold_status_active_resume', null, { start: pauseStartDate, resume: autoResumeDate })
          : t('prof_hold_status_active', null, { start: pauseStartDate })),
      snippet: buildVacationHoldDisableSnippet(customer, { todayStr }),
      copyLabel: t('prof_hold_copy_disable')
    };
  }
  if (state === 'expired') {
    return {
      visible: true,
      mode: 'enable',
      state,
      statusText: t('prof_hold_status_expired', null, { resume: autoResumeDate }),
      snippet: buildVacationHoldEnableSnippet(customer, { todayStr }),
      copyLabel: t('prof_hold_copy_enable')
    };
  }
  // Not paused now, but a hold happened before (the edit form keeps the
  // start date, and resume/billing recorded the skipped months): the
  // router secret may still be disabled, so keep the ENABLE snippet one
  // tap away instead of letting the resume look automatic.
  const hasHoldHistory = pauseSkippedMonths.length > 0 || (paused !== true && pauseStartDate !== null);
  if (hasHoldHistory) {
    return {
      visible: true,
      mode: 'enable',
      state: 'resumed',
      statusText: t('prof_hold_status_resumed'),
      snippet: buildVacationHoldEnableSnippet(customer, { todayStr }),
      copyLabel: t('prof_hold_copy_enable')
    };
  }
  return { visible: false, mode: null, state, statusText: '', snippet: '', copyLabel: '' };
}

// SISP-40: hamsaya referral summary for the profile view. Reads only the
// stored link (referredByCustomerId) and the referral queue — it never
// decides credit; referral-credits.js reconcile + the SISP-2 cycle do.
export function referralBillingSummary(customer, state, credits) {
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const byId = new Map(customers.filter((row) => row && row.id).map((row) => [row.id, row]));
  const labelFor = (row) => (row ? `${row.name} (#${row.customerNumber ?? ''})` : '');
  const referrer = customer?.referredByCustomerId && customer.referredByCustomerId !== customer.id
    ? byId.get(customer.referredByCustomerId) ?? null
    : null;
  const earned = referralEntriesForReferrer(credits, customer?.id).map((entry) => {
    const referred = byId.get(entry.referredCustomerId);
    const name = referred ? labelFor(referred) : t('prof_ref_customer_gone');
    const amount = formatPKR(entry.amount);
    const label = entry.status === 'applied'
      ? t('prof_ref_line_applied', null, { name, amount })
      : entry.status === 'cancelled'
        ? t('prof_ref_line_cancelled', null, { name, amount })
        : t('prof_ref_line_queued', null, { name, amount });
    return { referralId: entry.referralId, status: entry.status, label };
  });
  const totals = referralTotalsForReferrer(credits, customer?.id);
  return {
    referredByLabel: referrer ? t('prof_ref_referred_by', null, { name: labelFor(referrer) }) : '',
    earned,
    queuedTotal: totals.queuedTotal,
    appliedTotal: totals.appliedTotal,
    queuedLabel: totals.queuedTotal > 0 ? t('prof_ref_queued', null, { amount: formatPKR(totals.queuedTotal) }) : '',
    appliedLabel: totals.appliedTotal > 0 ? t('prof_ref_applied', null, { amount: formatPKR(totals.appliedTotal) }) : '',
    hasContent: Boolean(referrer) || earned.length > 0
  };
}

// SISP-97: feeder-host bijli credit presentation for the profile feeder
// section. Pure: it reads the configured amount and the LIVE topology
// (feeder-host-credit.js) and formats the line — it never decides the
// money; the SISP-2 cycle derives eligibility again at plan time.
// Visible whenever an amount is configured, so a credit whose last
// downstream link was removed stays visible with its ineligible label
// instead of silently vanishing.
export function feederHostCreditPresentation(customer, customers) {
  const list = Array.isArray(customers) ? customers : [];
  const creditPKR = feederHostCreditOf(customer);
  const activeDownstream = customer ? activeDownstreamCount(list, customer.id) : 0;
  const eligible = isFeederHost(list, customer);
  return {
    creditPKR,
    activeDownstream,
    eligible,
    show: creditPKR > 0,
    label: creditPKR > 0
      ? t(eligible ? 'fhost_profile_applied' : 'fhost_profile_ineligible', null, { amount: formatPKR(creditPKR) })
      : ''
  };
}

// SISP-50: security-deposit settlement presentation for the profile
// custody section. Pure: it reads the stored settlement stamp (or the
// live quote from hardware-custody.js) and formats labels — it never
// decides the money; depositSettlementQuote does that, and app.js
// supplies the engine arrears total. Visible only on disconnected
// (archived) customers who hold — or already settled — a deposit.
export function depositSettlementPresentation(customer, unpaidArrears = 0) {
  if (!isDisconnected(customer)) return { visible: false, settled: false, canSettle: false };
  const settled = depositSettlementOf(customer);
  if (settled) {
    const stillDue = settled.arrearsRemaining + settled.hardwareOutstanding;
    return {
      visible: true,
      settled: true,
      canSettle: false,
      settledLabel: t('prof_dep_settled', null, { date: settled.settledAt, arrears: formatPKR(settled.arrearsOffset), refund: formatPKR(settled.refundAmount) }),
      stillDueLabel: stillDue > 0 ? t('prof_dep_still_due', null, { amount: formatPKR(stillDue) }) : '',
      receiptLabel: t('prof_dep_receipt_btn')
    };
  }
  const quote = depositSettlementQuote(customer, unpaidArrears);
  if (!(quote.securityDeposit > 0)) return { visible: false, settled: false, canSettle: false };
  return {
    visible: true,
    settled: false,
    canSettle: quote.eligible,
    depositLabel: t('prof_dep_deposit', null, { amount: formatPKR(quote.securityDeposit) }),
    arrearsLabel: t('prof_dep_arrears', null, { amount: formatPKR(quote.unpaidArrears) }),
    hardwareLabel: quote.unrecoveredItems.length > 0
      ? t('prof_dep_hardware', null, { amount: formatPKR(quote.unrecoveredHardwareCharge) })
      : t('prof_dep_hardware_none'),
    refundLabel: t('prof_dep_refund', null, { amount: formatPKR(quote.netDepositRefund) }),
    // SISP-195: the optional Roznamcha refund checkbox exists only
    // when cash will actually be handed back — a refund of 0 means
    // no drawer movement, so there is nothing to record.
    roznamchaRefundLabel: quote.netDepositRefund > 0
      ? t('prof_dep_roznamcha_refund', null, { amount: formatPKR(quote.netDepositRefund) })
      : '',
    noteLabel: t('prof_dep_note'),
    settleLabel: t('prof_dep_settle_btn')
  };
}

// SISP-166: active-customer deposit-offset presentation for the
// profile custody area. Pure: it reads the live quote + stored offset
// log from deposit-to-bill-offset.js and formats labels — it never
// decides the money; activeDepositOffsetQuote does that, and app.js
// supplies the engine pending balance. Visible only on ACTIVE
// (non-archived) customers who hold a deposit or have offset history —
// archived customers belong to the SISP-50 clearance block above.
export function activeDepositOffsetPresentation(customer, pendingBalance = 0) {
  if (isDisconnected(customer)) return { visible: false, canOffset: false, entries: [] };
  const quote = activeDepositOffsetQuote(customer, pendingBalance);
  const entries = depositOffsetsOf(customer).map((entry) => ({
    id: entry.id,
    date: entry.date,
    amount: entry.amount,
    reversed: entry.reversedAt !== null,
    lineLabel: entry.reversedAt
      ? t('depoff_entry_reversed', null, { date: entry.date, amount: formatPKR(entry.amount), rdate: entry.reversedAt })
      : t('depoff_entry', null, { date: entry.date, amount: formatPKR(entry.amount) }),
    receiptLabel: t('depoff_receipt_btn'),
    reverseLabel: t('depoff_reverse_btn')
  }));
  if (!(quote.securityDeposit > 0) && entries.length === 0) return { visible: false, canOffset: false, entries: [] };
  return {
    visible: true,
    canOffset: quote.eligible,
    reason: quote.reason,
    maxOffset: quote.maxOffset,
    headingLabel: t('depoff_heading'),
    depositLabel: t('depoff_deposit', null, { amount: formatPKR(quote.securityDeposit) }),
    dueLabel: t('depoff_due', null, { amount: formatPKR(quote.pendingBalance) }),
    noteLabel: t('depoff_note'),
    actionLabel: t('depoff_action'),
    historyLabel: t('depoff_history'),
    entries
  };
}
/**
 * SISP-111: profile presentation for cross-customer advance credit
 * transfers. Pure formatting over the register: every transfer that
 * touched this customer becomes one labelled row (transfer-in rows
 * name the source, transfer-out rows name the target — the transfer
 * is never disguised as a cash payment), and `canTransfer` mirrors
 * the executor's guards that a profile can know without allocations
 * (not archived, not a FREE connection, and the caller-supplied live
 * available credit — computed by app.js from the allocation engine
 * for the current month — is positive).
 */
export function creditTransferPresentation(customer, transfers = [], availableCredit = 0) {
  const rows = transfersForCustomer(transfers, customer?.id).map((entry) => {
    const outgoing = entry.fromCustomerId === String(customer?.id);
    return {
      transferId: entry.transferId,
      outgoing,
      status: entry.status,
      date: entry.date,
      amount: entry.amount,
      label: outgoing
        ? t('trf_out_label', null, { name: entry.toCustomerName, number: entry.toCustomerNumber ?? '' })
        : t('trf_in_label', null, { name: entry.fromCustomerName, number: entry.fromCustomerNumber ?? '' }),
      amountLabel: formatPKR(entry.amount),
      reversedLabel: entry.status === 'reversed' ? t('trf_reversed_badge') : ''
    };
  });
  const canTransfer = !!customer && !customer.archived && !customer.isFreeConnection && Number(availableCredit) > 0;
  return {
    visible: rows.length > 0 || canTransfer,
    canTransfer,
    rows,
    headingLabel: t('trf_section_heading'),
    availableLabel: t('trf_available', null, { amount: formatPKR(Number(availableCredit) || 0) }),
    transferLabel: t('trf_transfer_btn')
  };
}

// SISP-64: bad-debt write-off presentation for the profile. Pure: it
// reads the register's active entry (or the live quote from
// bad-debt-ledger.js) and formats labels — it never decides the money;
// badDebtWriteOffQuote does that, and app.js supplies the engine
// arrears total. Visible only on archived (churned) customers who
// still owe money, or who already carry a write-off.
export function badDebtPresentation(customer, entries, unpaidArrears = 0) {
  const active = customer ? activeBadDebtFor(entries, customer.id) : null;
  if (active) {
    return {
      visible: true,
      writtenOff: true,
      canWriteOff: false,
      amount: active.amount,
      writtenOffLabel: t('bd_written_off', null, { amount: formatPKR(active.amount), date: active.writeOffDate }),
      reasonLabel: active.writeOffReason ? t('bd_reason_line', null, { reason: active.writeOffReason }) : '',
      noteLabel: t('bd_written_off_note')
    };
  }
  const quote = badDebtWriteOffQuote(customer, entries, unpaidArrears);
  if (!quote.eligible) return { visible: false, writtenOff: false, canWriteOff: false };
  return {
    visible: true,
    writtenOff: false,
    canWriteOff: true,
    amount: quote.amount,
    arrearsLabel: t('bd_arrears', null, { amount: formatPKR(quote.amount) }),
    noteLabel: t('bd_note'),
    reasonLabel: t('bd_reason_label'),
    reasonPlaceholder: t('bd_reason_ph'),
    writeOffLabel: t('bd_write_off_btn')
  };
}

// SISP-29: payoff presentation for one kist plan card. Pure: the payoff
// amount is exactly totalAmount - downPayment - monthlyKist * monthsBilled
// (0 for completed plans), and a settled-early plan reports its recorded
// payoff amount/date. app.js renders the button/label from this object.
export function kistSettlementPresentation(plan) {
  const sane = sanitizeInstallmentPlan(plan);
  if (!sane) return { canPayoff: false, payoffAmount: 0, payoffLabel: '', settledEarly: false, settledLabel: '', settledMethod: null, settledReason: null };
  const settledEarly = sane.payoffAmount !== null || sane.payoffDate !== null;
  const payoffAmount = earlyPayoffAmount(sane);
  // Plan N: a waived settlement says so, with its stored reason, so a
  // closed plan never looks like a paid one. Payment and legacy (no
  // method) settlements keep the existing settled label.
  const settledLabel = !settledEarly ? ''
    : sane.payoffMethod === 'waiver'
      ? (sane.payoffDate
        ? t('prof_kist_settled_waived', null, { amount: formatPKR(sane.payoffAmount ?? 0), date: sane.payoffDate, reason: sane.payoffReason ?? '' })
        : t('prof_kist_settled_waived_nodate', null, { amount: formatPKR(sane.payoffAmount ?? 0), reason: sane.payoffReason ?? '' }))
      : (sane.payoffDate
        ? t('prof_kist_settled', null, { amount: formatPKR(sane.payoffAmount ?? 0), date: sane.payoffDate })
        : t('prof_kist_settled_nodate', null, { amount: formatPKR(sane.payoffAmount ?? 0) }));
  return {
    canPayoff: sane.status === 'active',
    payoffAmount,
    payoffLabel: sane.status === 'active' ? t('prof_kist_payoff', null, { amount: formatPKR(payoffAmount) }) : '',
    settledEarly,
    settledLabel,
    settledMethod: settledEarly ? sane.payoffMethod : null,
    settledReason: settledEarly ? sane.payoffReason : null
  };
}

/**
 * SISP-143: profile occupancy presentation — the residence type and
 * landlord/guarantor recorded on the customer, plus the tenant deposit
 * guard warning. Pure: reads through occupancy-guarantor.js's
 * normalizers, so a legacy record with nothing recorded reports
 * visible:false and app.js renders nothing extra for it.
 */
export function occupancyPresentation(customer) {
  const fields = normalizeOccupancyFields(customer);
  const risk = tenantDepositRisk(customer);
  if (!hasOccupancyRecord(customer) && !risk) {
    return { visible: false, residenceType: '', residenceLabel: '', guarantorName: '', guarantorPhone: '', risk: false, riskLabel: '' };
  }
  const typeKey = fields.residenceType === 'owner' ? 'occ_type_owner'
    : fields.residenceType === 'tenant' ? 'occ_type_tenant'
    : fields.residenceType === 'commercial_shop' ? 'occ_type_commercial' : '';
  return {
    visible: true,
    residenceType: fields.residenceType,
    residenceLabel: typeKey ? t('occ_residence_line', null, { label: t(typeKey) }) : '',
    guarantorName: fields.landlordOrGuarantorName,
    guarantorPhone: fields.landlordPhone,
    risk,
    riskLabel: risk ? t('occ_risk_warning') : ''
  };
}

/**
 * SISP-59: profile upgrade-suggestion hint. Renders ONLY for a customer
 * who is an upsell candidate (computed read-only by
 * upsell-optimizer.js — this helper just formats it); returns '' for
 * everyone else. The offer anchor is the same 1-tap wa.me link the
 * dashboard card uses; nothing here changes a package.
 */
/**
 * SISP-61: the "🟢 Prepaid Until <Month YYYY>" badge. The month comes
 * from advance-prepay.js's live derivation (engine balances + unapplied
 * credit vs the price schedule) — never from the promised month count —
 * and this helper returns '' the moment coverage no longer reaches the
 * current month, so the badge can never outlive the money.
 */
/**
 * SISP-113: plain-text suffix for the read-only profile MAC row, e.g.
 * " · Tenda router" or " · ⚠ Randomized MAC — likely a phone, not a
 * router". A randomized MAC's OUI is meaningless (locally administered
 * addresses are not IEEE assignments), so the warning wins over the
 * vendor. Unknown OUIs and missing/malformed MACs add nothing.
 */
export function macAddressDisplaySuffix(mac) {
  if (isRandomizedMac(mac)) return ` · ⚠ ${t('macoui_random_short')}`;
  const vendor = macOuiVendor(mac);
  return vendor ? ` · ${t('macoui_vendor_suffix', null, { vendor })}` : '';
}

/**
 * SISP-113: live hint under the profile form's MAC field — a vendor
 * badge span, or the randomized-MAC warning span, or '' (hint hidden).
 * Display only: saving is never blocked and the value is never changed.
 *
 * Polish #28 Phase E (Req 8): a non-empty value that is not a full
 * MAC also shows an invalid-format warning live. A partial address
 * (all hex/separators, fewer than 12 digits) is still being typed,
 * so it reads as the amber tip; anything else (a non-hex character,
 * or more than 12 digits) cannot become valid by typing more, so it
 * reads as the red invalid note. Both still never block and never
 * rewrite the value — only the save-time check refuses it.
 */
export function macOuiHintHtml(mac) {
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const raw = String(mac ?? '').trim();
  if (!raw) return '';
  const hex = normalizeMacHex(raw);
  // A malformed value (a non-hex character, or more than 12 digits)
  // cannot become valid by typing more — and it cannot save — so the
  // red invalid note outranks the randomized/vendor notes, which
  // describe a value that can save.
  if (hex === null || hex.length > 12) return `<span class="mac-oui-invalid">${esc(t('prof_mac_invalid'))}</span>`;
  if (isRandomizedMac(mac)) return `<span class="mac-oui-warning">${esc(t('macoui_random_warn'))}</span>`;
  const vendor = macOuiVendor(mac);
  if (vendor) return `<span class="mac-oui-badge">${esc(t('macoui_vendor_label', null, { vendor }))}</span>`;
  // A partial address (all hex/separators, fewer than 12 digits) is
  // still being typed, so it reads as the amber tip.
  if (hex.length < 12) return `<span class="mac-oui-warning">${esc(t('prof_mac_invalid'))}</span>`;
  return '';
}

export function prepaidUntilBadgeHtml(state, customer, referenceDate = new Date()) {
  const until = prepaidUntilMonth(state, customer?.id, referenceDate);
  if (!until) return '';
  const label = t('prepaid_badge', null, { month: formatReceiptMonth(until) ?? until });
  return `<span class="prepaid-until-badge">${label}</span>`;
}

// SISP-158: shared-router contributor presentation. Pure formatting over
// shared-router-contributors.js — the split status is derived there from
// the bill's saved payments; nothing here writes the ledger, and the
// shares-sum warning is a soft note only (it never blocks a save).

/** The shares-sum soft warning text, or '' when the shares describe the
 * price exactly (or no positive price is known to compare against). */
export function contributorSharesWarningText(sharesSum, price) {
  const sum = Number(sharesSum);
  const priceNum = Number(price);
  if (!Number.isFinite(sum) || !Number.isFinite(priceNum) || priceNum <= 0) return '';
  if (Math.round(sum * 100) === Math.round(priceNum * 100)) return '';
  return t('contrib_warn_sum', null, {
    sum: formatPKR(sum),
    price: formatPKR(priceNum),
    remainder: formatPKR(Math.max(0, priceNum - sum))
  });
}

/** Read-view split-status card for one bill month: each contributor plus
 * the main customer's implicit row (share / paid / remaining). Returns ''
 * when the customer has no contributors, so ordinary profiles render
 * exactly as before. Callers pass the month + the applicable price. */
export function contributorSplitSectionHtml(customer, { month = '', price = null } = {}) {
  if (subContributorsOf(customer).length === 0) return '';
  const bill = (Array.isArray(customer?.bills) ? customer.bills : []).find((row) => row?.month === month) ?? null;
  const split = contributorSplitStatus(customer, bill, { price });
  if (!split) return '';
  const rowLine = (row) => t('contrib_row', null, { name: row.name, share: formatPKR(row.share), paid: formatPKR(row.paid), remaining: formatPKR(row.remaining) });
  const mainLine = t('contrib_main_row', null, { name: split.main.name || String(customer?.name ?? ''), share: formatPKR(split.main.share), paid: formatPKR(split.main.paid), remaining: formatPKR(split.main.remaining) });
  const warning = contributorSharesWarningText(split.sharesSum, split.price);
  return `<section class="profile-contributors-section" aria-label="${escapeHtml(t('contrib_aria'))}"><h4>${escapeHtml(t('contrib_heading'))}</h4><ul class="profile-referral-list">${split.rows.map((row) => `<li>${escapeHtml(rowLine(row))}</li>`).join('')}<li><strong>${escapeHtml(mainLine)}</strong></li></ul>${warning ? `<p class="contrib-warn">${escapeHtml(warning)}</p>` : ''}</section>`;
}

/** One editor row (name / share / phone + remove). app.js also uses this
 * to append a blank row when the operator taps "add neighbour". */
export function contributorEditorRowHtml(contributor = {}) {
  return `<div class="contrib-row" data-contrib-id="${escapeHtml(contributor.id ?? '')}"><label class="contrib-field"><span>${escapeHtml(t('contrib_name_label'))}</span><input type="text" data-contrib-name maxlength="100" autocomplete="off" value="${escapeHtml(contributor.name ?? '')}"></label><label class="contrib-field"><span>${escapeHtml(t('contrib_share_label'))}</span><input type="number" data-contrib-share min="0.01" step="0.01" inputmode="decimal" value="${contributor.sharePKR ?? ''}"></label><label class="contrib-field"><span>${escapeHtml(t('contrib_phone_label'))}</span><input type="tel" data-contrib-phone maxlength="40" autocomplete="tel" value="${escapeHtml(contributor.phone ?? '')}"></label><button type="button" class="secondary-button contrib-remove-btn" data-contrib-remove>${escapeHtml(t('contrib_remove'))}</button></div>`;
}

/** The profile-form contributor editor: existing rows, an add button and
 * the soft shares-sum warning (recomputed live by app.js on input). */
export function contributorEditorHtml(customer, price = null) {
  const contributors = subContributorsOf(customer);
  const sharesSum = contributors.reduce((sum, entry) => sum + entry.sharePKR, 0);
  const warning = contributorSharesWarningText(sharesSum, price);
  return `<section class="profile-contributors-editor" aria-label="${escapeHtml(t('contrib_aria'))}"><h4>${escapeHtml(t('contrib_heading'))}</h4><p class="contrib-note">${escapeHtml(t('contrib_note'))}</p><p class="contrib-save-note">${escapeHtml(t('contrib_save_note', null, { save: t('prof_form_save') }))}</p><div class="contrib-rows">${contributors.length > 0 ? contributors.map((entry) => contributorEditorRowHtml(entry)).join('') : `<p class="contrib-empty">${escapeHtml(t('contrib_empty'))}</p>`}</div><button type="button" class="secondary-button" data-contrib-add>${escapeHtml(t('contrib_add'))}</button><p class="contrib-warn contrib-warn-error" id="contribEditorWarning" role="button" tabindex="0" data-error-jump="contributors" title="Tap to go to the share amount that needs changing"${warning ? '' : ' hidden'}>${escapeHtml(warning)}</p></section>`;
}

/**
 * SISP-151: profile "Next Month Bill (Projected)" section — renders a
 * projectNextMonthInvoice result (next-bill-projector.js) as itemized
 * lines. Pure presentation: every figure comes from the projection,
 * nothing is computed here. Returns '' for a null projection (archived,
 * billing not started, no price — nothing honest to show).
 */
export function nextBillProjectionSectionHtml(projection, formatAmountFn = (n) => String(n ?? '')) {
  if (!projection) return '';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const monthLabel = formatReceiptMonth(projection.targetMonth) ?? projection.targetMonth;
  const row = (labelKey, amount, credit = false) => `<div class="next-bill-row"><span>${esc(t(labelKey))}</span><span>${credit ? '−' : ''}${esc(formatAmountFn(amount))}</span></div>`;
  let body = '';
  if (projection.status === 'paused') {
    body = `<p class="profile-next-bill-note">${esc(t('nbp_paused'))}</p>`;
  } else if (projection.status === 'free') {
    body = `<p class="profile-next-bill-note">${esc(t('nbp_free'))}</p>`;
  } else if (projection.status === 'already-billed') {
    body = `<div class="next-bill-lines">`
      + row('nbp_base', projection.basePackage)
      + (projection.kist > 0 ? row('nbp_kist', projection.kist) : '')
      + (projection.previousArrears > 0 ? row('nbp_arrears', projection.previousArrears) : '')
      + row('nbp_bill_balance', projection.billBalanceDue)
      + `<div class="next-bill-row next-bill-total"><span>${esc(t('nbp_total'))}</span><span>${esc(formatAmountFn(projection.projectedDue))}</span></div></div>`
      + (projection.stampedCredits > 0 ? `<p class="profile-next-bill-note">${esc(t('nbp_stamped', null, { amount: formatAmountFn(projection.stampedCredits) }))}</p>` : '')
      + `<p class="profile-next-bill-note">${esc(t('nbp_billed_note'))}</p>`;
  } else {
    body = `<div class="next-bill-lines">`
      + row('nbp_base', projection.basePackage)
      + (projection.kist > 0 ? row('nbp_kist', projection.kist) : '')
      + (projection.previousArrears > 0 ? row('nbp_arrears', projection.previousArrears) : '')
      + (projection.advanceWallet > 0 ? row('nbp_wallet', projection.advanceWallet, true) : '')
      + (projection.referralCredit > 0 ? row('nbp_referral', projection.referralCredit, true) : '')
      + (projection.prepayCoverage > 0 ? row('nbp_prepay', projection.prepayCoverage, true) : '')
      + `<div class="next-bill-row next-bill-total"><span>${esc(t('nbp_total'))}</span><span>${esc(formatAmountFn(projection.projectedDue))}</span></div></div>`
      + (projection.remainingAdvance > 0 ? `<p class="profile-next-bill-note">${esc(t('nbp_remaining', null, { amount: formatAmountFn(projection.remainingAdvance) }))}</p>` : '')
      + `<p class="profile-next-bill-note">${esc(t('nbp_note'))}</p>`;
  }
  return `<section class="profile-next-bill-section" aria-label="${esc(t('nbp_aria'))}"><h4>${esc(t('nbp_heading'))}</h4><p class="profile-next-bill-month">${esc(monthLabel)}</p>${body}</section>`;
}

/**
 * SISP-148: do-not-suspend shield summary for the profile view
 * (Service group row), the profile header badge and the Customers
 * card badge. Reads only the stored shield fields — it never decides
 * billing or suspension; mikrotik-generator.js applies the exclusion
 * when a lock script is generated, using the same isShielded rule.
 * An expired or half-recorded shield (date without a valid reason, or
 * a reason without a valid date) is inert and reports "No shield".
 */
export function suspensionShieldSummary(customer, todayStr = '') {
  const { doNotSuspendUntil, doNotSuspendReason } = sanitizeShieldFields(customer);
  const active = isShielded(customer, todayStr);
  const reasonLabel = doNotSuspendReason ? t(`shield_reason_${doNotSuspendReason}`) : '';
  return {
    active,
    until: doNotSuspendUntil,
    reason: doNotSuspendReason,
    reasonLabel,
    label: active ? t('shield_badge', null, { reason: reasonLabel, date: doNotSuspendUntil }) : '',
    detail: active
      ? t('shield_detail_active', null, { reason: reasonLabel, date: doNotSuspendUntil })
      : t('shield_detail_none')
  };
}

/**
 * SISP-148: the 🛡️ shield badge markup (Customers card + profile view
 * heading). Returns '' unless the shield is active for `todayStr`, so
 * unshielded and expired-shield customers render exactly as before.
 */
export function suspensionShieldBadgeHtml(customer, todayStr = '') {
  const summary = suspensionShieldSummary(customer, todayStr);
  if (!summary.active) return '';
  return `<span class="suspension-shield-badge">${escapeHtml(summary.label)}</span>`;
}

/**
 * SISP-120: the Star Timely Payer badge for the profile heading. The
 * star itself is derived live by star-subscribers.js from the last three
 * completed billed months and the recorded Waada history — this helper
 * only formats the result and returns '' for everyone else.
 */
export function starTimelyPayerBadgeHtml(state, customer, referenceDate = new Date()) {
  if (!evaluateStarTimelyPayer(state, customer, referenceDate).starred) return '';
  return `<span class="star-timely-payer-badge">${escapeHtml(t('star_badge'))}</span>`;
}

/**
 * SISP-98: Waada reliability badge for the profile Waada section —
 * "🤝 Waada Score: Kept X / Broken Y", derived live by
 * waada-queue.computeWaadaScore from the customer's recorded promise
 * resolutions (SISP-34 clearedWaada stamps + the live promise's tier).
 * Outstanding is the allocation sum over priced bills — the same recipe
 * core.addPayment uses to decide the promise auto-clear. Returns '' while
 * the customer has no resolved waada on record (the house empty-stat
 * pattern, like the prepaid badge above), so the section stays clean for
 * customers who never promised. todayStr is a YYYY-MM-DD string; '' or a
 * non-string falls back to the score module's own PKT today.
 * OWNER-HELP follow-up: the badge carries the waada_score ℹ️ mount — the
 * score gets its own guide topic because the waada topic's text explains
 * recording promises, not the Kept/Broken derivation.
 */
export function waadaScoreBadgeHtml(state, customer, todayStr = '') {
  if (!state || !customer || typeof customer !== 'object') return '';
  const allocations = calculatePaymentAllocations(state);
  let outstandingCents = 0;
  for (const bill of Array.isArray(customer.bills) ? customer.bills : []) {
    const summary = allocations.forMonth(customer.id, bill?.month);
    if (summary && summary.balanceDueCents !== null && summary.balanceDueCents !== undefined) {
      outstandingCents += summary.balanceDueCents;
    }
  }
  const today = typeof todayStr === 'string' && todayStr.trim() !== '' ? todayStr.trim() : undefined;
  const score = computeWaadaScore(customer, outstandingCents / 100, today);
  if (score.total === 0) return '';
  const label = t('wscore_badge', null, { kept: score.kept, broken: score.broken });
  return `<p class="profile-waada-score"><span class="wada-badge waada-score-badge">${label}</span> ${helpButtonMarkup('waada_score')}</p>`;
}
/**
 * SISP-90: the "👑 1+ Yr Loyal" badge. Tenure comes from
 * loyalty-retention.js's live derivation over the recorded start
 * (connectionDate, else the profile-added date — never invented), and
 * this helper returns '' the moment tenure is under 12 whole months
 * or no honest start date exists, so the badge can never appear for a
 * customer whose record does not prove a year of service.
 */
export function loyaltyBadgeHtml(customer, referenceDate = new Date()) {
  const info = loyaltyInfoForCustomer(customer, referenceDate);
  if (!info.isLoyal) return '';
  return `<span class="loyalty-badge">${t('loyalty_badge')}</span>`;
}
/**
 * SISP-84: the "🏢 Commercial VIP" tag for a commercial_vip customer's
 * profile (their open complaints/tickets get SLA queue priority — see
 * commercial-sla.js). Returns '' for residential customers, whose
 * profiles render exactly as before.
 */
export function commercialVipBadgeHtml(customer) {
  if (!isCommercialVip(customer)) return '';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  return `<span class="sla-vip-badge">${esc(t('sla_vip_badge'))}</span>`;
}
const ordinalDay = (day) => {
  const n = Number(day);
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th'
    : n % 10 === 1 ? 'st'
      : n % 10 === 2 ? 'nd'
        : n % 10 === 3 ? 'rd'
          : 'th';
  return `${n}${suffix}`;
};

/**
 * SISP-79: the profile's "Usual pay day" line. Pure presentation over
 * payment-day-advisor.js's derived habit — it reads the customer's
 * live receipts and formats the usual window (e.g. "Usually pays
 * around 10th–12th"); with fewer than 2 qualifying payments it reports
 * that there is not enough history yet instead of guessing a day.
 * Urdu keeps plain Latin digits (house rule); English gets ordinals.
 */
export function paymentHabitPresentation(customer) {
  const habit = paymentDayHabit(customer);
  if (!habit) {
    return { visible: false, medianDay: null, windowStart: null, windowEnd: null, paymentCount: 0, label: t('prof_payday_none') };
  }
  const range = getAppLanguage() === 'ur'
    ? `${habit.windowStart}–${habit.windowEnd}`
    : `${ordinalDay(habit.windowStart)}–${ordinalDay(habit.windowEnd)}`;
  return {
    visible: true,
    medianDay: habit.medianDay,
    windowStart: habit.windowStart,
    windowEnd: habit.windowEnd,
    paymentCount: habit.paymentCount,
    label: t('prof_payday_usually', null, { range })
  };
}

export function upsellProfileHintHtml(candidate, formatAmountFn = (n) => String(n ?? '')) {
  if (!candidate) return '';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const textLine = t('prof_upsell_text', null, { target: candidate.targetLabel, price: formatAmountFn(candidate.targetPrice), gain: formatAmountFn(candidate.gainPerMonth) });
  return `<section class="profile-referral-section" aria-label="${esc(t('prof_upsell_heading'))}"><h4>${esc(t('prof_upsell_heading'))}</h4><p>${esc(textLine)}</p>${candidate.whatsappUrl ? `<p><a class="secondary-button" href="${esc(candidate.whatsappUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('upsell_offer'))}</a></p>` : ''}</section>`;
}

// SISP-110: the Welcome & Custody Slip button in the profile heading
// actions. This helper owns the markup (the SISP-41 pngReceiptButtonMarkup
// pattern) so the profile renders the exact same button everywhere; the
// host binds #profileWelcomeSlipButton clicks to the welcome-slip modal
// (welcome-agreement-slip.js builders, wired in app.js).
export function welcomeSlipButtonMarkup() {
  return `<button id="profileWelcomeSlipButton" class="secondary-button profile-info-btn-welcome" type="button"><span class="ds-action-icon" data-ds-icon="FileText" aria-hidden="true"></span><span class="profile-info-btn-label">${t('welcome_btn')}</span></button>`;
}

/**
 * SISP-108: profile disconnect section. For an archived customer it
 * shows the CURRENT disconnect record (reason, note, win-back
 * eligibility, offer stamp); earlier archive events are listed from
 * disconnectHistory so a re-archive never rewrites the past. Returns ''
 * for a customer who is active and has never been archived — nothing
 * is invented for legacy or active records.
 */
export function disconnectProfileHtml(customer) {
  if (!customer || typeof customer !== 'object') return '';
  const details = disconnectDetailsOf(customer);
  const archived = customer.archived === true;
  const history = details.disconnectHistory;
  if (!archived && history.length === 0) return '';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const lines = [];
  if (archived) {
    lines.push(`<p>${esc(t('winback_prof_reason', null, { reason: disconnectReasonLabel(details.disconnectReason) }))}</p>`);
    lines.push(`<p>${esc(t(details.winBackEligible ? 'winback_prof_eligible' : 'winback_prof_not_eligible'))}</p>`);
    if (details.disconnectNote) lines.push(`<p>${esc(t('winback_prof_note', null, { note: details.disconnectNote }))}</p>`);
    if (details.winBackEligible) lines.push(`<p>${esc(details.winBackOfferSentAt ? t('winback_prof_offer_sent', null, { date: details.winBackOfferSentAt.slice(0, 10) }) : t('winback_prof_offer_not_sent'))}</p>`);
  }
  // The latest history entry duplicates the current block above when
  // archived, so the history list shows the earlier events only then.
  const earlier = archived ? history.slice(0, -1) : history;
  if (earlier.length > 0) {
    lines.push(`<p><strong>${esc(t('winback_prof_history'))}</strong></p><ul>${earlier.map(entry => `<li>${esc(t('winback_prof_history_line', null, { date: entry.archivedAt.slice(0, 10), reason: disconnectReasonLabel(entry.disconnectReason) }))}</li>`).join('')}</ul>`);
  }
  if (lines.length === 0) return '';
  return `<section class="profile-disconnect-section" aria-label="${esc(t('winback_prof_heading'))}"><h4>${esc(t('winback_prof_heading'))}</h4>${lines.join('')}</section>`;
}

// SISP-106: the profile Speed Boost section — the customer's boost log
// (newest first) with its derived status (active / upcoming / expired,
// never a stored flag) and charge state, the MikroTik snippet buttons
// (wired in app.js via data attributes; the snippet text is generated
// on click by mikrotik-generator.js), and the add-boost form. The base
// package is never shown as changed here — a boost is an add-on only.
// FREE customers get the explanatory note instead of the form (they
// are never billed); archived customers get the log without the form.
export function speedBoostProfileSectionHtml(customer, { todayStr = '', formatAmountFn = (n) => String(n ?? '') } = {}) {
  if (!customer) return '';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const boosts = [...speedBoostsOf(customer)].sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)) || (Number(String(b.boostId).slice(4)) - Number(String(a.boostId).slice(4))));
  const pending = addonChargesPending(customer);
  const statusLabel = (status) => t(status === 'expired' ? 'boost_status_expired' : status === 'upcoming' ? 'boost_status_upcoming' : 'boost_status_active');
  const rows = boosts.map((boost) => {
    const status = speedBoostStatus(boost, todayStr);
    const line = t('boost_line', null, { mbps: boost.boostMbps, days: boost.durationDays, fee: formatAmountFn(boost.addonFeePKR), start: boost.startDate, expiry: boost.expiryDate });
    return `<li><span><strong>${esc(boost.boostId)}</strong> · ${esc(line)} · ${esc(statusLabel(status))}</span><span>${boost.chargePaid ? esc(t('boost_paid')) : esc(t('boost_unpaid'))}</span> <button type="button" class="secondary-button" data-boost-snippet="${esc(boost.boostId)}">${esc(t('boost_copy_snippet'))}</button>${status === 'expired' ? ` <button type="button" class="secondary-button" data-boost-restore="1">${esc(t('boost_copy_restore'))}</button>` : ''}</li>`;
  }).join('');
  const canAdd = customer.isFreeConnection !== true && customer.archived !== true;
  // Profile Inner Tabs Overhaul (§6) — the add form collapses into an
  // accordion, default closed; the boosts list above it stays visible.
  const form = canAdd
    ? `<details class="profile-accordion"><summary>${esc(t('boost_add'))}</summary><div class="profile-accordion-body"><div class="boost-add-form"><label for="profileBoostMbps">${esc(t('boost_form_mbps'))}</label><input id="profileBoostMbps" type="number" min="1" step="any" inputmode="decimal"><label for="profileBoostDays">${esc(t('boost_form_days'))}</label><input id="profileBoostDays" type="number" min="1" max="365" step="1" inputmode="numeric"><label for="profileBoostFee">${esc(t('boost_form_fee'))}</label><input id="profileBoostFee" type="number" min="1" step="any" inputmode="decimal"><label for="profileBoostStart">${esc(t('boost_form_start'))}</label><input id="profileBoostStart" type="date" value="${esc(todayStr)}"><button type="button" class="primary-button" id="profileBoostAddBtn">${esc(t('boost_add'))}</button></div></div></details>`
    : (customer.isFreeConnection === true ? `<p class="profile-boost-note">${esc(t('boost_free_note'))}</p>` : '');
  return `<section class="profile-boost-section" aria-label="${esc(t('boost_heading'))}"><h4>${esc(t('boost_heading'))}</h4>${pending > 0 ? `<p class="profile-boost-charges">${esc(t('boost_pending', null, { amount: formatAmountFn(pending) }))}</p>` : ''}${boosts.length === 0 ? `<p class="profile-boost-empty">${esc(t('boost_empty'))}</p>` : `<ul class="profile-boost-list">${rows}</ul>`}${form}</section>`;
}
/**
 * SISP-69: profile bottleneck hint. Renders ONLY for a customer flagged
 * by hardware-speed-audit.js (catalogue speed >= 15 Mbps AND last RX
 * below the -26.0 dBm weak-signal line — computed read-only there; this
 * helper just formats the row); returns '' for everyone else. The RX
 * figure is formatted by the caller with splitter-map.js's own
 * formatRxDbm so the profile optical section and this hint can never
 * disagree on the reading.
 */
export function bottleneckProfileHintHtml(suspect, formatRxFn = (v) => String(v ?? '')) {
  if (!suspect) return '';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const textLine = t('prof_hwaudit_text', null, { label: suspect.packageLabel, rx: formatRxFn(suspect.lastRxDbm) });
  const complaintsLine = suspect.slowSpeedComplaints > 0
    ? t('hwaudit_complaints', null, { count: suspect.slowSpeedComplaints })
    : t('hwaudit_no_complaints');
  return `<section class="profile-referral-section" aria-label="${esc(t('prof_hwaudit_heading'))}"><h4>${esc(t('prof_hwaudit_heading'))}</h4><p>${esc(textLine)}</p><p>${esc(complaintsLine)}</p></section>`;

}
