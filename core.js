import { validatePhase3State, buildManualPayrollSummary, monthEnd, PAYROLL_RULES_EFFECTIVE_DATE, SAAD_BASE_MONTHLY_SALARY, SAAD_PER_ELIGIBLE_CUSTOMER_MONTHLY, canonicalMohalla } from './phase3.js';
import { createBillPackageSnapshot, validateBillPackageSnapshot, BILL_PACKAGES } from './package-catalog.js';
import { SALES_TAX_RATE_BPS, salesTaxCentsForPrice } from './package-sales-tax.js';
import { sanitizeDigitalPaymentsSettings, getDefaultDigitalPaymentsSettings } from './digital-payments-settings.js';
import { sanitizeReceiptFooter, getDefaultReceiptFooter } from './receipt-footer-studio.js';
import { nextReceiptSequence, computeReceiptSequenceSeed } from './receipt-sequence.js';
import { sanitizeBranchGuard, sanitizeBranchGuardStamp, classifyBranchGuardRestore, fingerprintState, computeReceiptDelta } from './branch-guard.js';
import { sanitizeShopSettlements } from './shop-settlement.js';
import { normalizeTid } from './wallet-reconciliation.js';
import { sanitizeComplaints } from './complaint-register.js';
import { sanitizeHomeBudget } from './home-budget.js';
import { sanitizeRoznamchaDays } from './roznamcha.js';
import { sanitizeTickets } from './complaint-tickets.js';
import { sanitizeInventory } from './inventory-book.js';
import { sanitizeConverterSideMovements } from './wdm-converter-matcher.js';
import { sanitizeLoanEntries } from './loan-ledger.js';
import { sanitizeSaadPayments, sanitizeSaadVisits } from './saad-visits.js';
import { dueDateForBill, findBillingCycleChoice } from './billing-cycle-choice.js';
import { sanitizeLinemanPayouts } from './lineman-payout-slip.js';
import { sanitizeInstallRequests } from './install-tracker.js';
import { sanitizePendingWorks } from './pending-works.js';
import { sanitizeBillingGroups } from './group-billing.js';
import { sanitizeSuspensePayments } from './suspense-payments.js';
import { normalizeAdvanceAllocationList } from './advance-allocation.js';
import { normalizePartPaymentAllocationList } from './part-payment-rules.js';
import { normalizeSplitReceiptList } from './split-payments.js';
import { normalizeBankCreditList } from './bank-credits.js';
import { normalizeSettlementList } from './collector-settlements.js';
import { normalizeCashReconList } from './cash-reconciliation.js';
import { normalizeDinBandList } from './din-band-snapshot.js';
import { normalizeDuplicateGuardLog } from './duplicate-payment-guard.js';
import { normalizeBillMismatchLog } from './bill-mismatch-log.js';
import { normalizeBackdatedEntryLog } from './backdated-entry-log.js';
import { normalizeClosedBillLog } from './closed-bill-log.js';
import { normalizeBillPrecheckLog } from './bill-precheck-log.js';
import { normalizeExtraChargeStore } from './extra-charges.js';
import { normalizeAdvances, normalizeSpends } from './petty-cash.js';
import { normalizeFieldExpenseList } from './field-expense.js';
import { normalizeWriteOffList } from './arrears-writeoffs.js';
import { buildDenominationCount } from './denomination-count.js';
import { normalizePaymentClaimList } from './payment-claims.js';
import { normalizeCreditEntryList, normalizeCreditApplicationList } from './credit-balance.js';
import { inboxContentHash, normalizeEasypaisaPhone } from './easypaisa-parser.js';
import { normalizeLoanList } from './loan-tracker.js';
import { normalizeConnectionCreditTransferList } from './connection-credit-transfer.js';
import { normalizeRefundList } from './refund-records.js';
import { normalizeRepaymentPlans } from './repayment-plan.js';
import { normalizeCallbackQueueList } from './callback-queue.js';
import { normalizeRecoveryList } from './recovery-queue.js';
import { normalizePromiseList } from './promise-tracker.js';
import { normalizeDepositList } from './deposit-register.js';
import { normalizeDepositNoteList } from './deposit-notes.js';
import { normalizeReceiptBookList } from './receipt-book.js';
import { normalizeDepositSlipList } from './deposit-slips.js';
import { normalizeDepositTopUpList } from './deposit-topup.js';
import { normalizePromiseDeliveryCheckList } from './promise-delivery-check.js';
import { sanitizeDeadPorts } from './splitter-port-swap.js';
import { sanitizeFeederCables } from './dark-fiber-finder.js';
import { sanitizeFieldBagMovements } from './field-bag-stock.js';
import { sanitizePolesRegistry } from './pole-asset-tracker.js';
import { sanitizeFiberDrums } from './fiber-drum-tracker.js';
import { sanitizeStormInspections } from './storm-inspection.js';
import { sanitizeSupplierKhata } from './supplier-khata.js';
import { sanitizeCommissionRules } from './collector-commission.js';
import { sanitizeUpsNodes } from './power-backup-monitor.js';
import { sanitizeReferralCredits } from './referral-credits.js';
import { sanitizeCreditTransfers } from './credit-transfer.js';
import { sanitizeFieldTools } from './tool-custody-register.js';
import { sanitizeSpliceClosures } from './fiber-splice-closure.js';
import { sanitizeBadDebts } from './bad-debt-ledger.js';
import { sanitizeMonthlyClosingNotes } from './monthly-closing-notes.js';import { sanitizeBillKistLines, sanitizeInstallmentPlans } from './installment-plan.js';
import { sanitizeSplitterBoxGps } from './gps-pin-helper.js';
import { sanitizeWaTemplates } from './whatsapp-templates.js';
import { sanitizeBillReminderDesigns, isDefaultBillReminderDesigns } from './bill-reminder-design.js';
import { sanitizeBillReminders } from './bill-reminder.js';
import { sanitizePackageReminders, sanitizePackageReminderMonths } from './package-reminder-counter.js';
import { validateUpstreamLink, normalizeFiberZone } from './outage-impact.js';
import { isFeederHost, sanitizeFeederHostCreditPKR } from './feeder-host-credit.js';
import { isBillingPaused, validatePauseFields, pauseSkippedMonthsOnResume, sanitizePauseFields } from './pause-billing.js';
import { sanitizeSeasonalFields, seasonalPriceFor, validateSeasonalFields } from './seasonal-downgrade.js';
import { sanitizeDoNotSuspendUntil, sanitizeDoNotSuspendReason } from './suspension-shield.js';
import { sanitizePreferredVisitWindow } from './visit-time-window.js';
import { computeBackupChecksum, verifyBackupChecksum, stripBackupBom, classifyBackupFormatVersion } from './backup-health.js';
import { sanitizePartnerLedgerEntries, sanitizePartnerSettlements, sanitizePartnerSettings } from './partner-settlement.js';
import { sanitizeCharityReserveSettings } from './charity-reserve.js';
import { sanitizeOverheads } from './fixed-overheads.js';
import { sanitizeUpstreamProviders } from './upstream-providers.js';
import { sanitizeContactPair } from './contact-cooldown-tracker.js';
import { sanitizeExpenseBudgets } from './expense-budget-caps.js';
import { isVoidedPayment, sanitizeVoidPayments } from './payment-void-audit.js';
import { sanitizeEmergencyRunbook, hasEmergencyRunbookContacts } from './emergency-runbook-card.js';
import { lateFeeWaiverOf, sanitizeWaivedLateFeeStamp } from './late-fee-waiver.js';
import { sanitizeDepositSettlement } from './hardware-custody.js';
import { sanitizeOnuConnectorType, sanitizeSplitterPolishMap } from './connector-polish-guard.js';
import { sanitizeDepositOffsets } from './deposit-to-bill-offset.js';
import { sanitizeFatherOrReferenceName, sanitizeSearchAliases, fuzzyCustomerNameMatches } from './fuzzy-alias-search.js';
import { sanitizeSubContributors, sanitizePaidByContributorStamp } from './shared-router-contributors.js';
import { normalizeOccupancyFields, sanitizeResidenceType, sanitizeLandlordOrGuarantorName, sanitizeLandlordPhone } from './occupancy-guarantor.js';
import { sanitizeRoundingTag } from './bill-rounding-helper.js';
import { sanitizeDisconnectDetails, sanitizeDisconnectHistory, sanitizeDisconnectDateTime, DISCONNECT_HISTORY_LIMIT } from './churn-winback.js';
import { sanitizeSignalReadings } from './signal-history.js';
import { sanitizeReceiptLang, sanitizeReceiptChannel, prefersSmsForChannel } from './receipt-preferences.js';
import { normalizeCollectionPlace } from './collection-place-note.js';
import { normalizeSameDayCorrectionNote, sameDayCorrectionNoteOf } from './same-day-correction-note.js';
import { normalizeReversalLink, reversalLinkOf } from './reversal-link.js';
import { normalizeOverpaymentChoice, overpaymentChoiceOf } from './overpayment-choice.js';
import { normalizeExcessCashNote, excessCashNoteOf } from './excess-cash-note.js';
import { normalizeLargeCashApproval, largeCashApprovalOf, requiresLargeCashApproval } from './large-cash-approval.js';
import { normalizeTransactionCategoryTag, transactionCategoryTagOf } from './transaction-category-tag.js';
import { normalizePromisePaymentLink, promisePaymentLinkOf } from './promise-payment-link.js';
import { normalizeUrduNote, urduNoteOf } from './urdu-note.js';
import { normalizeCrossPaymentNote, crossPaymentNoteOf } from './cross-payment-note.js';
// Polish #28 Phase E — profile validation (Req 8): MAC format reuses
// the strict normalizer from mac-oui-lookup.js (any non-hex character
// makes the value malformed, never silently stripped), and static IP
// uses the strict IPv4 check from ipv4-validation.js. Both modules
// are pure and import-free, so neither can cycle back into core.
import { isFullMacAddress } from './mac-oui-lookup.js';
import { isValidIpv4 } from './ipv4-validation.js';
// Privacy (owner order, 2026-10-29): NO customer names ship with this
// public app. The customer list starts EMPTY; every record is entered
// by the owner locally and lives only in the browser's storage.
export const INITIAL_NAMES = Object.freeze([]);
export const PAYMENT_METHODS = Object.freeze(['Cash','JazzCash','Easypaisa','NayaPay','Bank Transfer','Raast','Cash at Waseem Abbasi shop','Cash at Hassan shop','Cash at Balla shop','Cash at Hassan Balla shop']);

export function isDigitalPaymentMethod(method) {
  if (!method) return false;
  const m = String(method).trim().toLowerCase();
  return m.includes('jazzcash') || m.includes('easypaisa') || m.includes('nayapay') || m.includes('bank') || m.includes('raast') || m.includes('online');
}

export function isCashPaymentMethod(method) {
  return !isDigitalPaymentMethod(method);
}
// Batch26 Dashboard (Chief, 2026-12-30): archived ki EK canonical
// pehchan har Dashboard hisaab ke liye. Haath se badli backup mein
// archived:'false' likha customer ZINDA hai (truthiness usay
// archived samajh kar KPI/breakdown se ghayab kar deti thi, bridge
// 1500 kehta tha card 0); sirf true/1/'true'/'1'/'yes' archived
// hai. Har Dashboard reader yahi istemal karay, apni truthiness nahi.
// Batch31 QC/core: flag ki EK canonical pehchan — archived, free
// connection aur zero-priced teeno yahi parhein. Sirf
// true/1/'true'/'1'/'yes' haan hai; 'false'/'0'/'no' zinda /
// paid / ghair-zero hai, truthiness kabhi faisla nahi karti.
export function isCanonicalFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1', 'yes'].includes(value.trim().toLowerCase()));
}
export function isArchivedCustomer(customer) {
  return isCanonicalFlag(customer?.archived);
}
// Batch31 QC: free connection ki bhi wohi pehchan — 'yes' likhi
// free connection Paid pool / charges / package-bill se bahar
// rehti hai, 'false'/'0' aam paid customer hai.
export function isFreeConnectionCustomer(customer) {
  return isCanonicalFlag(customer?.isFreeConnection);
}
// Batch31 QC/core: service status ki EK canonical pehchan, bilkul
// profile-labels wala qaida (Batch30 Customers). Core profile-
// labels import nahi kar sakta baghair i18n (nav-language) ko core
// mein ghaseetay — cycle to nahi banta magar core leaf rehta hai —
// is liye asal reader yahan hai aur profile-labels isay re-export
// karta hai; doosri naqal kabhi nahi. ' Active ', 'OFFLINE',
// 'not_set', 'Not chosen', placeholder ('unknown'/'N/A') wahi
// status hain; ajnabi lafz ('online') null hai aur har bucket
// (filter/counts/payroll/QC entry) usay not-set mein gintaa hai.
function foldServiceStatusFullwidth(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function cleanServiceStatusLabel(value) {
  if (typeof value !== 'string') return '';
  return foldServiceStatusFullwidth(value)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u0640\u00ad\u061c\u180e\u034f\ufe00-\ufe0f]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const SERVICE_STATUS_PLACEHOLDER_KEYS = new Set(['', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'notset', 'notrecorded', 'notchosen']);
function isServiceStatusPlaceholder(cleaned) {
  const folded = cleaned.toLowerCase()
    .replace(/\bn\s*\/\s*a\b/g, 'na')
    .replace(/\bnot[\s-]+(set|recorded|chosen)\b/g, 'not$1');
  const tokens = folded.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length === 0) return cleaned.trim() !== '' && !/[\p{L}\p{N}]/u.test(cleaned);
  return SERVICE_STATUS_PLACEHOLDER_KEYS.has(tokens.join(''))
    || tokens.every((token) => SERVICE_STATUS_PLACEHOLDER_KEYS.has(token));
}
export function canonicalServiceStatus(serviceStatus) {
  const cleaned = cleanServiceStatusLabel(serviceStatus);
  let canonical = cleaned.toLowerCase()
    .replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '');
  if (isServiceStatusPlaceholder(cleaned)
    || ['not-chosen', 'notset', 'never-chosen'].includes(canonical)) canonical = 'not-set';
  return ['active', 'offline', 'not-set'].includes(canonical) ? canonical : null;
}
// Bucket wali shakal: ajnabi/khaali status not-set gintaa hai,
// taake har customer kisi ek filter/count mein zaroor aaye.
export function serviceStatusBucket(customer) {
  return canonicalServiceStatus(customer?.serviceStatus) ?? 'not-set';
}
export const MONTH_LIMIT = 24;
export const STORAGE_KEY = 'shahdara-isp-billing-v1';
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
// Batch28 Dashboard (Chief, 2026-12-30): rakam ki EK canonical
// pehchan har hisaab ke liye — allocation, KPI Today/Month/rate,
// closing snapshot, Today breakdown, bridge/method/Cash sab yahi
// parhein. Haath se badli backup mein '1,000', '۱۰۰۰' (Urdu),
// '١٠٠٠' (Arabic-Indic) ya '１０００' (fullwidth) wahi 1000 hai jo
// closing/Cash gintay thay; purana Number(value) in par NaN de kar
// Today/Month/rate NaN aur dues poora 2,000 bolta tha. Strict
// shakal: sirf nishan + digits + ek decimal hissa; comma/Arabic
// hazar nishan saaf hota hai, magar 'abc', '12abc', '1e3', '0x10',
// boolean/array/object rakam nahi hain. Na parhi jaye to
// canonicalMoneyCents null hai (wazeh record-nahi raasta) aur
// moneyCents 0 hai — NaN kabhi kisi jama mein nahi ghusta.
// Asal record kabhi badla nahi jata; ye sirf parhna hai.
export function canonicalMoneyCents(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value * 100) : null;
  }
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\uff0d/g, '-')
    .replace(/[\u066b\uff0e]/g, '.')
    .replace(/[,\u066c\uff0c]/g, '');
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(folded)) return null;
  const cents = Math.round(Number(folded) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}
const moneyCents = value => canonicalMoneyCents(value) ?? 0;
const moneyValue = cents => Number((cents / 100).toFixed(2));
export function formatPKR(value) {
  if (value === null || value === undefined || value === '') return 'Not set';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits:Number.isInteger(amount) ? 0 : 2, maximumFractionDigits:2 });
  return `PKR ${formatter.format(amount)}`;
}
export const PAKISTAN_TIME_ZONE = 'Asia/Karachi';
function zonedParts(date, options) {
  return Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...options, timeZone:PAKISTAN_TIME_ZONE }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
}
const monthKey = date => { const p = zonedParts(date, { year:'numeric', month:'2-digit' }); return `${p.year}-${p.month}`; };
function shiftMonth(month, delta) { const [year, number] = month.split('-').map(Number); const index = year * 12 + number - 1 + delta; return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`; }
const nextMonthKey = month => shiftMonth(month, 1);
// Batch23 Dashboard (Chief, 2026-12-29): mahinay ki EK canonical
// shakal har Dashboard hisaab ke liye. Haath se badli backup mein
// '2026-1' ya Urdu/fullwidth digits wala mahina wahi mahina hai jo
// profile (totalOutstandingFigures) gintaa hai — '2026-01'.
// Namumkin mahina (2026-13, 2026-00, saal 0000, kachra) null hai:
// woh kabhi gina nahi jata, andazay se kisi mahinay mein nahi dalta.
export function canonicalBillMonth(value) {
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
  // Slash/dot shaklein bhi wahi mahina hain jo baqi readers maantay
  // hain ('2026/11', '2026.9'); ulta '10-2026' phir bhi reject hai.
  const match = /^(\d{4})[-\/.](\d{1,2})$/.exec(folded);
  if (!match || Number(match[1]) < 1 || Number(match[2]) < 1 || Number(match[2]) > 12) return null;
  return `${match[1]}-${String(Number(match[2])).padStart(2, '0')}`;
}
// Batch27 Dashboard (Chief, 2026-12-30): payment tareekh ki EK
// canonical shakal har Dashboard hisaab ke liye — KPI Month,
// bridge, closing, Today, method breakdown aur Recent sab yahi
// parhein. Haath se badli backup mein '2026/12/30', '2026.12.30',
// '2026-12-30T...' ya Urdu/fullwidth digits wali tareekh wahi din
// hai; namumkin din (2026-02-31) null hai, andazay se kabhi kisi
// din mein nahi dalta. Asal record kabhi badla nahi jata.
export function canonicalPaymentDate(value) {
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
  const match = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(folded);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1
    || probe.getUTCDate() !== day) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
// Batch27: copy receipt ki EK pehchan — id|rakam|canonical
// tareekh, per customer. Duplicate bill satar par copy shuda
// receipt (tareekh '2026/12/30' likhi ho tab bhi) ek dafa gintii
// hai; alag id, ya wahi id alag rakam/tareekh wali asal adaigi
// sab gintii hai. Id na ho to null — baghair id wali satar copy
// nahi maani jati.
export function paymentCopyKey(payment) {
  const rawId = payment?.id;
  const id = typeof rawId === 'string' ? rawId.trim()
    : (typeof rawId === 'number' && Number.isFinite(rawId) ? String(rawId) : '');
  if (!id) return null;
  const date = canonicalPaymentDate(payment?.date)
    ?? (typeof payment?.date === 'string' ? payment.date.trim() : '');
  return `${id}|${moneyCents(payment?.amount)}|${date}`;
}
// Batch23: ek customer ke bill, har canonical mahina SIRF EK dafa.
// Duplicate satar (ek hi mahina do dafa, ya '2026-12' + '2026-12'
// ki do shaklein) allocation engine ki aakhri summary deti hai, is
// liye yahan bhi aakhri satar jeet-ti hai — Dashboard ka jama
// profile ke jama ke barabar rehta hai, dugna kabhi nahi. Namumkin
// mahina bahar. Asal record kabhi badla nahi jata; ye sirf parhna hai.
export function dedupedCustomerMonthBills(customer) {
  const byMonth = new Map();
  for (const bill of (Array.isArray(customer?.bills) ? customer.bills : [])) {
    if (!bill || typeof bill !== 'object') continue;
    const month = canonicalBillMonth(bill.month);
    if (!month) continue;
    const existing = byMonth.get(month);
    // Priced satar ke baad unpriced duplicate aaye to priced satar
    // rehti hai (allocation summary bhi priced wali hai); warna
    // aakhri satar jeet-ti hai.
    if (existing && isPricedBill(existing.bill) && !isPricedBill(bill)) continue;
    byMonth.set(month, { month, bill });
  }
  return [...byMonth.values()];
}
const dateKey = date => { const p = zonedParts(date, { year:'numeric', month:'2-digit', day:'2-digit' }); return `${p.year}-${p.month}-${p.day}`; };
const offsetDateKey = (date, days) => { const shifted = new Date(`${date}T00:00:00.000Z`); shifted.setUTCDate(shifted.getUTCDate() + days); return shifted.toISOString().slice(0, 10); };
export const localDateTimeValue = date => { const p = zonedParts(date, { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
// SISP-146: the instant a payment is LOGGED (not its billing date), as an
// ISO string with full precision — the 5-minute double-tap duplicate
// guard (duplicate-payment-guard.js) compares these stamps. Taken from
// the recording call's reference date, which is "now" at every
// interactive entry point. Stamps ride the JSON backup merge spread
// like every other later payment field (see validateBackupState).
const paymentRecordedAtStamp = (referenceDate) => {
  const parsed = referenceDate instanceof Date ? referenceDate : new Date(referenceDate ?? Date.now());
  return (Number.isNaN(parsed.getTime()) ? new Date() : parsed).toISOString();
};
function parseLocalDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value ?? ''));
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number);
  const wallClock = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (wallClock.getUTCFullYear() !== year || wallClock.getUTCMonth() !== month - 1 || wallClock.getUTCDate() !== day || wallClock.getUTCHours() !== hour || wallClock.getUTCMinutes() !== minute) return null;
  return wallClock.getTime() - 5 * 60 * 60 * 1000;
}

// Uptime tracking: the manual service-status history is an append-only
// log of { status, at } stamps (Pakistan local datetimes), one per
// status flip recorded by updateCustomerProfile/addCustomer. Readers
// tolerate anything malformed by dropping the entry — a corrupt log
// must never break a save/load or a backup. Capped so a pathological
// flip-flop history cannot grow the ledger without bound.
const SERVICE_STATUS_HISTORY_LIMIT = 500;
function sanitizeServiceStatusHistory(value) {
  if (!Array.isArray(value)) return [];
  const entries = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    if (!['active', 'offline', 'not-set'].includes(entry.status)) continue;
    const at = typeof entry.at === 'string' ? entry.at.trim() : '';
    if (parseLocalDateTime(at) === null) continue;
    entries.push({ status: entry.status, at });
  }
  return entries
    .sort((a, b) => a.at.localeCompare(b.at) || a.status.localeCompare(b.status))
    .slice(-SERVICE_STATUS_HISTORY_LIMIT);
}

export function createInitialState(names = INITIAL_NAMES) {
  return { version: 1, nextCustomerNumber: names.length + 1, customers: names.map((name, index) => ({ id: `seed-${String(index + 1).padStart(3, '0')}`, customerNumber: index + 1, name, mohalla: '', zone:'', address: '', phone: '', ispProvider:'', serviceStatus:'not-set', serviceStatusHistory:[], packageSpeed: '', monthlyPurchaseCost: null, monthlySellingAmount: null, monthlyPriceSchedule: [], billingStartMonth:null, connectionDate:null, expiryDate:null, cancellationDate:null, otherInstallCost:null, packageHistory:[], relocationLog:[], archived:false, archivedAt:null, bills: [], incidents: [] })), inventoryItems:[],inventoryMovements:[],expenses:[],saadAttendanceDays:[],umairWorkdays:[],monthlyClosings:[] };
}

// SISP-92: load-time GPS pin sanitize — a stored pin survives only when
// BOTH coordinates are finite in-range numbers; anything missing,
// half-recorded or malformed loads as no pin (null pair), never as
// invented coordinates and never as a load failure.
function sanitizeGpsPair(source) {
  const lat = source?.gpsLat;
  const lng = source?.gpsLng;
  const latOk = lat !== '' && lat !== null && lat !== undefined
    && Number.isFinite(Number(lat)) && Number(lat) >= -90 && Number(lat) <= 90;
  const lngOk = lng !== '' && lng !== null && lng !== undefined
    && Number.isFinite(Number(lng)) && Number(lng) >= -180 && Number(lng) <= 180;
  if (!latOk || !lngOk) return { gpsLat: null, gpsLng: null };
  return {
    gpsLat: Math.round(Number(lat) * 1e6) / 1e6,
    gpsLng: Math.round(Number(lng) * 1e6) / 1e6
  };
}

export function readState(storage, key = STORAGE_KEY) {
  const raw = storage.getItem(key);
  if (raw === null) return createInitialState();
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error('Saved billing data is malformed. It was not changed. Use a JSON backup to recover it.'); }
  if (parsed?.version !== 1 || !Array.isArray(parsed.customers)) throw new Error('Saved billing data has an unsupported version or structure. It was not changed. Use a JSON backup to recover it.');
  if (!parsed.customers.every(customer => customer && typeof customer === 'object' && typeof customer.name === 'string' && customer.name.trim())) throw new Error('Saved billing data contains an invalid customer record. It was not changed. Use a JSON backup to recover it.');
  const numberCounts = new Map();
  for (const customer of parsed.customers) if (Number.isSafeInteger(customer.customerNumber) && customer.customerNumber > 0) numberCounts.set(customer.customerNumber, (numberCounts.get(customer.customerNumber) ?? 0) + 1);
  const reserved = new Set([...numberCounts].filter(([, count]) => count === 1).map(([number]) => number));
  const storedNext = Number.isSafeInteger(parsed.nextCustomerNumber) && parsed.nextCustomerNumber > 0 ? parsed.nextCustomerNumber : INITIAL_NAMES.length + 1;
  let nextAvailable = Math.max(storedNext, ...reserved, 0);
  const migrationDate = new Date();
  const currentMonth = monthKey(migrationDate);
  const used = new Set();
  const customers = parsed.customers.map((customer, index) => {
    let customerNumber = Number.isSafeInteger(customer.customerNumber) && customer.customerNumber > 0 && numberCounts.get(customer.customerNumber) === 1 ? customer.customerNumber : null;
    if (customerNumber === null) {
      const legacyNumber = index + 1;
      if (!reserved.has(legacyNumber) && !used.has(legacyNumber)) customerNumber = legacyNumber;
      else {
        while (reserved.has(nextAvailable) || used.has(nextAvailable)) nextAvailable++;
        customerNumber = nextAvailable++;
      }
    }
    used.add(customerNumber);
    const occupancyFields = normalizeOccupancyFields(customer);
    let bills = (Array.isArray(customer.bills) ? customer.bills : []).map(bill => ({ ...bill, dueDate:checkOptionalDate(bill.dueDate ?? null), amountHistory:Array.isArray(bill.amountHistory) ? bill.amountHistory : [] }));
    // SISP-153: seasonal keep-alive triple — all-or-nothing sanitize,
    // so a partial or corrupt triple loads as no seasonal rate at all.
    const seasonalFields = sanitizeSeasonalFields(customer);
    const monthlySellingAmount = customer.monthlySellingAmount ?? null;
    let monthlyPriceSchedule = Array.isArray(customer.monthlyPriceSchedule) ? customer.monthlyPriceSchedule : [];
    if (monthlySellingAmount !== null && monthlySellingAmount !== undefined && monthlySellingAmount !== '' && monthlyPriceSchedule.length === 0) {
      const currentBillIndex = bills.findIndex(bill => bill.month === currentMonth);
      let effectiveMonth = currentMonth;
      if (currentBillIndex >= 0) {
        effectiveMonth = nextMonthKey(currentMonth);
        const currentBill = bills[currentBillIndex];
        if (currentBill.dueAmount === null || currentBill.dueAmount === undefined || currentBill.dueAmount === '') bills[currentBillIndex] = { ...currentBill, dueAmount:Number(monthlySellingAmount), generated:true, priceSnapshot:Number(monthlySellingAmount), createdAt:currentBill.createdAt ?? localDateTimeValue(migrationDate), amountHistory:currentBill.amountHistory };
      }
      monthlyPriceSchedule = [{ amount:Number(monthlySellingAmount), effectiveMonth, recordedAt:localDateTimeValue(migrationDate) }];
    }
    return {
      ...customer,
      id:customer.id ?? `saved-${index + 1}`,
      customerNumber,
      addedOn:validDateOrNull(customer.addedOn),
      mohalla:customer.mohalla ?? '',
      zone:customer.zone ?? '',
      address:customer.address ?? '',
      phone:customer.phone ?? '',
      cnic:customer.cnic ?? '',
      // SISP-165: father / reference name + search aliases — old saves
      // without them load as empty, never as invented data.
      fatherOrReferenceName:sanitizeFatherOrReferenceName(customer.fatherOrReferenceName),
      searchAliases:sanitizeSearchAliases(customer.searchAliases),
      ispProvider:customer.ispProvider ?? '',
      serviceStatus:['active','offline','not-set'].includes(customer.serviceStatus) ? customer.serviceStatus : 'not-set',
      // SISP-133: preferred collection visit window — stored only when
      // a non-anytime preference exists; 'anytime'/junk/absent all load
      // as undefined (no key once persisted), never as invented data.
      preferredVisitWindow:sanitizePreferredVisitWindow(customer.preferredVisitWindow) ?? undefined,
      serviceStatusHistory:sanitizeServiceStatusHistory(customer.serviceStatusHistory),
      // Due-list block (2026-12-15): a blocked customer carries the
      // block kind + the day it was set; anything else (legacy saves,
      // corrupt values) loads as not blocked, never invented.
      blockState:['temporary','unpaid'].includes(customer.blockState) ? customer.blockState : null,
      blockedAt:['temporary','unpaid'].includes(customer.blockState) ? validDateOrNull(customer.blockedAt) : null,
      packageSpeed:customer.packageSpeed ?? '',
      monthlyPurchaseCost:customer.monthlyPurchaseCost ?? null,
      monthlySellingAmount,
      monthlyPriceSchedule,
      billingStartMonth:validMonthString(customer.billingStartMonth) ? customer.billingStartMonth : null,
      connectionDate:validDateOrNull(customer.connectionDate),
      connectionFee:normalizeMoneyOrNull(customer.connectionFee),
      // Written fee vs cash collected (2026-12-20): the cash actually
      // received against the installation fee. Optional and additive —
      // older records without it load as null (collection not
      // recorded), never as collected and never as zero.
      connectionFeeCollected:normalizeMoneyOrNull(customer.connectionFeeCollected),
      routerModel:typeof customer.routerModel === 'string' ? customer.routerModel.trim().slice(0, 100) : '',
      routerPrice:normalizeMoneyOrNull(customer.routerPrice),
      fiberMeters:normalizeMetersOrNull(customer.fiberMeters),
      // SISP-19: hardware custody fields — safe defaults for legacy records.
      routerOwnership:['isp-owned','customer-owned'].includes(customer.routerOwnership) ? customer.routerOwnership : '',
      mediaConverterOwnership:['isp-owned','customer-owned'].includes(customer.mediaConverterOwnership) ? customer.mediaConverterOwnership : '',
      serialNumber:typeof customer.serialNumber === 'string' ? customer.serialNumber.trim().slice(0, 100) : '',
      securityDeposit:normalizeMoneyOrNull(customer.securityDeposit),
      // SISP-143: occupancy + guarantor fields — legacy records carry
      // none and load with all three absent (never invented data).
      residenceType:occupancyFields.residenceType,
      landlordOrGuarantorName:occupancyFields.landlordOrGuarantorName,
      landlordPhone:occupancyFields.landlordPhone,
      // SISP-50: a stamped deposit settlement survives reloads; a
      // malformed record sanitizes to null instead of posing as settled.
      depositSettlement:sanitizeDepositSettlement(customer.depositSettlement),
      // SISP-166: active deposit-offset log survives reloads; malformed
      // entries sanitize away instead of posing as real offsets.
      depositOffsets:sanitizeDepositOffsets(customer.depositOffsets),
      // SISP-158: shared-router contributors (attribution layer only) —
      // legacy records without the field load as an empty list.
      subContributors:sanitizeSubContributors(customer.subContributors),
      // SISP-138: the last-contact stamp pair survives reloads only as a
      // valid pair; a legacy record (or a damaged one) loads as
      // never-contacted (null / null), never as invented contact data.
      ...sanitizeContactPair(customer),
      hardwareRecovered:{
        router:validDateOrNull(customer.hardwareRecovered?.router ?? null),
        mediaConverter:validDateOrNull(customer.hardwareRecovered?.mediaConverter ?? null)
      },
      // SISP-24: optical splitter assignment + last RX reading — old saves
      // without them load as empty / null, never as invented data.
      splitterBoxId:typeof customer.splitterBoxId === 'string' ? customer.splitterBoxId.trim().slice(0, 100) : '',
      splitterPort:Number.isInteger(Number(customer.splitterPort)) && Number(customer.splitterPort) >= 1 && Number(customer.splitterPort) <= 16 ? Number(customer.splitterPort) : null,
      oltPonPort:typeof customer.oltPonPort === 'string' ? customer.oltPonPort.trim().slice(0, 100) : '',
      lastRxDbm:Number.isFinite(Number(customer.lastRxDbm)) && customer.lastRxDbm !== '' && customer.lastRxDbm !== null && customer.lastRxDbm !== undefined ? Math.round(Number(customer.lastRxDbm) * 10) / 10 : null,
      // SISP-173: installer attribution — old saves without it load as
      // empty (not recorded), never as an invented name.
      installedByLineman:typeof customer.installedByLineman === 'string' ? customer.installedByLineman.trim().slice(0, 100) : '',
      // SISP-167: ONU connector polish ('UPC' | 'APC'); anything else
      // sanitizes to '' (unknown) — a physical fact is never guessed.
      onuConnectorType:sanitizeOnuConnectorType(customer.onuConnectorType),
      // SISP-162: single-fiber WDM converter side — 'A' (1310nm) or 'B'
      // (1550nm); anything else loads as '' (not recorded), never guessed.
      customerConverterSide:['A','B'].includes(customer.customerConverterSide) ? customer.customerConverterSide : '',
      // SISP-92: GPS pin — old saves without it load as a null pair.
      ...sanitizeGpsPair(customer),
      // OWNER-SIGNAL: append-only signal reading history — old saves
      // without it load as an empty history, never invented readings.
      signalReadings:sanitizeSignalReadings(customer.signalReadings),
      // SISP-23: installation cost fields — optional, null when unrecorded.
      mediaConverterCost:normalizeMoneyOrNull(customer.mediaConverterCost),
      linemanInstallFee:normalizeMoneyOrNull(customer.linemanInstallFee),
      fiberPerMeterRate:normalizeMoneyOrNull(customer.fiberPerMeterRate),
      // Polish #28 Phase D: any further install cost — optional, null when unrecorded.
      otherInstallCost:normalizeMoneyOrNull(customer.otherInstallCost), wireCost:normalizeMoneyOrNull(customer.wireCost), expiryDate:validDateOrNull(customer.expiryDate),
      cancellationDate:validDateOrNull(customer.cancellationDate),
      packageHistory:Array.isArray(customer.packageHistory) ? customer.packageHistory : [],
      // Owner default roster (2026-10-29): free connections keep their
      // flag through save/load; legacy records load as not free.
      isFreeConnection:customer.isFreeConnection === true,
      // SISP-84: connection type — legacy records without the field
      // load as 'residential'; only the exact VIP tag survives.
      connectionType:customer.connectionType === 'commercial_vip' ? 'commercial_vip' : 'residential',
      // SISP-76: SMS-first contact preference — legacy records load
      // as WhatsApp-default (false), never as an invented opt-in.
      prefersSms:customer.prefersSms === true,
      // SISP-91: receipt language/channel preferences — legacy records
      // load as unset (null), never as an invented preference. The
      // channel composes with prefersSms at read time through the ONE
      // mapping in receipt-preferences.js (receiptChannelPreference).
      preferredReceiptLang:sanitizeReceiptLang(customer.preferredReceiptLang),
      preferredReceiptChannel:sanitizeReceiptChannel(customer.preferredReceiptChannel),
      // QC success card polish (2026-11-29): a manual next-due-date
      // override survives reloads only while it is still in the
      // future — a lapsed date loads as no override (undefined,
      // dropped by JSON), never as a stale "next" date.
      nextDueDateOverride: (() => { const kept = sanitizeNextDueDateOverride(customer.nextDueDateOverride); return kept && kept > dateKey(migrationDate) ? kept : undefined; })(),
      archived:customer.archived === true,
      archivedAt:customer.archived === true ? customer.archivedAt ?? null : null,
      // SISP-108: disconnect capture — customers archived before this
      // feature load with NO reason (never invented); the disconnect
      // history survives restores because it is the record of past
      // disconnections, not a property of the current archive.
      disconnectReason:['shifted','competitor','affordability','temporary-travel'].includes(customer.disconnectReason) ? customer.disconnectReason : '',
      winBackEligible:customer.winBackEligible === true,
      disconnectNote:typeof customer.disconnectNote === 'string' ? customer.disconnectNote.trim().slice(0, 500) : '',
      disconnectHistory:sanitizeDisconnectHistory(customer.disconnectHistory),
      winBackOfferSentAt:sanitizeDisconnectDateTime(customer.winBackOfferSentAt),
      // SISP-8: vacation hold — corrupt values fall back to "no hold",
      // so old saves load exactly as before.
      paused:customer.paused === true,
      pauseStartDate:validDateOrNull(customer.pauseStartDate),
      autoResumeDate:validDateOrNull(customer.autoResumeDate),
      pauseSkippedMonths:Array.isArray(customer.pauseSkippedMonths) ? [...new Set(customer.pauseSkippedMonths.filter((month) => validMonthString(month)))].sort() : [],
      // SISP-153: seasonal keep-alive triple (nulls when unset/inert).
      seasonalRatePKR:seasonalFields.seasonalRatePKR,
      seasonalUntilMonth:seasonalFields.seasonalUntilMonth,
      restorePackageRatePKR:seasonalFields.restorePackageRatePKR,
      // SISP-148: do-not-suspend shield — corrupt values fall back to
      // "no shield", so old saves load exactly as before.
      doNotSuspendUntil:sanitizeDoNotSuspendUntil(customer.doNotSuspendUntil),
      doNotSuspendReason:sanitizeDoNotSuspendReason(customer.doNotSuspendReason),
      // SISP-106: the speed-boost log rides the customer record; legacy
      // saves without it load with an empty log, never invented boosts.
      speedBoosts: sanitizeSpeedBoosts(customer.speedBoosts),
      bills,
      // Owner feature (2026-10-29): manual baqaya entries ride the
      // customer record; legacy saves without the field load as none.
      manualBaqaya:sanitizeManualBaqayaEntries(customer.manualBaqaya),
      // HD Bill Reminder tracker (2026-12-17): per-month reminder
      // counters ride the customer record; legacy saves load as none.
      billReminders:sanitizeBillReminders(customer.billReminders),
      // Package Reminder counter (2026-12-19): lifetime send count
      // rides the customer record (backup/export included), kept
      // separate from billReminders; legacy saves load as none.
      packageReminders:sanitizePackageReminders(customer.packageReminders),
      packageReminderMonths:sanitizePackageReminderMonths(customer.packageReminderMonths),
      incidents:Array.isArray(customer.incidents) ? customer.incidents.map(incident => ({ ...incident, restoredAt:incident.restoredAt || null, note:incident.note ?? '', corrections:Array.isArray(incident.corrections) ? incident.corrections : [] })) : []
    };
  });
  const phase3 = validatePhase3State(parsed);
  const highestNumber = Math.max(0, ...customers.map(customer => customer.customerNumber));
  const monthlyClosings = validateMonthlyClosingSnapshots(parsed.monthlyClosings ?? []);
  return { ...parsed, ...phase3, nextCustomerNumber:Math.max(storedNext, nextAvailable, highestNumber + 1), customers, monthlyClosings };
}

function validDateOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  try { return checkOptionalDate(value, 'Profile date'); } catch { return null; }
}

// Onboarding economics (connection fee / router / fiber) are optional: an
// unrecorded value stays null (or '' for the router model) and is never
// invented. Normalization only cleans corrupt saved values.
function normalizeMoneyOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 100) / 100;
}
function normalizeMetersOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 10) / 10;
}

// Sharafat 83: the ledger version — the single invalidation signal for
// the memoised derivations below. It is bumped inside persistState, the
// one persistence funnel every mutation path goes through (save(), the
// four direct-persist ledger paths, expense syncs, restore/transfer) —
// a save()-only bump would miss exactly the paths that would then serve
// stale screens (see the prep §2.6). The bump is unconditional
// (try/finally): direct sites swallow persist errors with
// `try { persistState(...) } catch {}` after the in-memory state is
// already mutated, and the next render must recompute. Over-invalidation
// on boot/restore persists is safe (recompute, never stale).
let ledgerVersion = 0;
export function getLedgerVersion() { return ledgerVersion; }
export function persistState(state, storage, key = STORAGE_KEY) {
  try {
    storage.setItem(key, JSON.stringify(state));
  } finally {
    ledgerVersion += 1;
  }
}

// Sharafat 83: single-entry memo slots. One slot per memoised builder;
// each slot holds the last key and its value. A slot hits only when
// state identity, ledger version, reference-date day and the normalised
// extra params all match. Identity is required because derived-state
// callers exist (e.g. nav-quick-collect passes a {...state, customers}
// subset — a version-only key would return the full roster's result for
// it); the version is required because save() often returns the SAME
// state object (generateMonthlyBillsThroughCurrentMonth returns its
// input unchanged when no bill was generated), so identity alone is
// stale by construction; the day is required because "today", the
// current month and recency windows are clock-derived. A single entry
// bounds memory — the render loop only ever needs the latest key.
function memoSlot() {
  return { state: null, version: -1, day: '', extra: '', value: undefined };
}
function memoMatches(slot, state, version, day, extra) {
  return slot.state === state && slot.version === version && slot.day === day && slot.extra === extra;
}
function memoStore(slot, state, version, day, extra, value) {
  slot.state = state; slot.version = version; slot.day = day; slot.extra = extra; slot.value = value;
  return value;
}
// The day component of a memo key. An invalid date yields a stable
// placeholder instead of throwing, so a wrapper never throws before
// the underlying builder's own validation runs.
function memoDay(value) {
  try { return dateKey(value); } catch { return `invalid:${String(value)}`; }
}

export function monthsForHistory(referenceDate = new Date()) {
  const current = monthKey(referenceDate);
  return Array.from({ length:MONTH_LIMIT }, (_, i) => shiftMonth(current, -i));
}

/** Derive the following cycle's fifth from the bill period, never the payment date. */
export function nextCycleDueDateFromBillMonth(month) {
  if (!validMonthString(month)) return null;
  const [year, monthNumber] = month.split('-').map(Number);
  if (year < 1 || (year === 9999 && monthNumber === 12)) return null;
  const nextYear = monthNumber === 12 ? year + 1 : year;
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-05`;
}

/**
 * Generate one immutable bill snapshot for each missing retained month on or after
 * the customer's saved price-effective month. Runs locally when the app opens,
 * resumes, or is active across a month boundary; it never infers earlier months.
 */
/**
 * December-paid bug (2026-12-16): a customer whose previous month is
 * billed and settled but whose CURRENT month bill is missing or
 * unpriced (price schedule gap) read as Paid up in Collect and never
 * reached the due list — no open bill, no due, although the current
 * month was never paid. This seam names that state once: the current
 * month's price (applicable schedule entry, else the saved selling
 * amount) minus any unapplied advance credit already held. Returns
 * null when the current bill is priced (the allocation engine owns
 * it), when there is no established billing continuity (the latest
 * priced bill is not the month before), or when the customer is
 * archived / free / paused / not yet billing. A genuine advance that
 * covers the month returns amountCents 0 — paid, correctly.
 */
export function missingCurrentMonthBillDue(customer, month, allocations = null) {
  // Batch28 Due: archived/free shared flag qaida (true/1/
  // 'true'/'1'/'yes') — 'false' likha customer zinda hai,
  // missing-current due us ke liye bhi banta hai.
  if (!customer || isArchivedCustomer(customer)
    || isFreeConnectionCustomer(customer)) return null;
  // Batch27 Due: har mahina muqabla canonical shakl par hai —
  // '2026/11', '2026.11' aur '2026-11' ek hi mahina hain, jaisay
  // allocation engine aur profile total gintay hain. Pehle raw
  // string muqabla slash wala pichla mahina current se pehle
  // nahi maanta tha ('/' > '-'), is liye slash-Nov paid +
  // Dec missing customer Due List se ghayab ho jata tha, aur
  // slash/dot current bill priced hotay huay bhi missing-current
  // due dugna khara ho sakta tha. Stored shakl kabhi rewrite
  // nahi hoti; namumkin mahina (2026/13) canonical null hai.
  const canonicalMonth = canonicalBillMonth(month);
  if (!canonicalMonth) return null;
  month = canonicalMonth;
  const billingStartMonth = canonicalBillMonth(customer.billingStartMonth);
  if (billingStartMonth && billingStartMonth > month) return null;
  if (isBillingPaused(customer, month)) return null;
  const bills = Array.isArray(customer.bills) ? customer.bills : [];
  const priced = (bill) => isPricedBill(bill);
  if (bills.some((bill) => canonicalBillMonth(bill?.month) === month && priced(bill))) return null;
  const priorPricedMonths = bills
    .filter((bill) => priced(bill))
    .map((bill) => canonicalBillMonth(bill.month))
    .filter((billMonth) => billMonth && billMonth < month)
    .sort();
  if (priorPricedMonths.at(-1) !== shiftMonth(month, -1)) return null;
  const schedule = Array.isArray(customer.monthlyPriceSchedule) ? customer.monthlyPriceSchedule : [];
  const applicable = schedule
    .map((entry) => ({ entry, effectiveMonth: canonicalBillMonth(entry?.effectiveMonth) }))
    .filter(({ effectiveMonth }) => effectiveMonth && effectiveMonth <= month)
    .sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth))
    .at(-1)?.entry;
  const price = [applicable?.amount, customer.monthlySellingAmount].map(Number).find((value) => Number.isFinite(value) && value > 0) ?? null;
  if (price === null) return null;
  let advanceCents = 0;
  if (allocations?.byPaymentId) {
    for (const ledger of allocations.byPaymentId.values()) {
      if (ledger.customerId !== customer.id) continue;
      if (!(ledger.unappliedCreditCents > 0)) continue;
      const targetMonth = canonicalBillMonth(ledger.targetMonth);
      if (targetMonth && targetMonth > month) continue;
      advanceCents += ledger.unappliedCreditCents;
    }
  }
  const amountCents = Math.max(0, moneyCents(price) - advanceCents);
  return { month, price, amountCents, advanceCents };
}

export function generateMonthlyBillsThroughCurrentMonth(state, referenceDate = new Date(), cycleChoices = []) {
  // Plan 36: a bill raised here carries its customer's cycle due date
  // when the bill month is the change month or later; earlier months
  // and customers with no cycle record keep the shared 5th default.
  // Callers that pass no choices get exactly the old behaviour.
  const months = monthsForHistory(referenceDate).reverse();
  let changed = false;
  const customers = state.customers.map(customer => {
    if (isArchivedCustomer(customer)) return customer;
    // Owner rule (2026-10-29): a free connection never gets a bill —
    // no monthly fee, no pending amount, ever. Batch31: archived/
    // free dono canonical flag se — 'false' zinda paid customer ko
    // bill milta hai, 'yes' free ko kabhi nahi.
    if (isFreeConnectionCustomer(customer)) return customer;
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    // Batch31 QC: mojooda mahina canonical shakl par pehchana jata
    // hai — '2026/12' wala bill December hi hai, generator us ke
    // saath doosra '2026-12' bill kabhi nahi banata.
    const existingMonths = new Set(bills.map(bill => canonicalBillMonth(bill?.month)).filter(Boolean));
    // December-paid bug (2026-12-16): established billing (a priced
    // bill already exists) must never silently stop because the price
    // schedule has no applicable entry — the saved selling amount is
    // the price the operator sees, so it prices the missing month.
    const pricedBillMonths = bills.filter(bill => isPricedBill(bill)).map(bill => canonicalBillMonth(bill.month)).filter(Boolean).sort();
    const schedule = Array.isArray(customer.monthlyPriceSchedule) ? customer.monthlyPriceSchedule : [];
    // Bounded to the exact bug shape: the CURRENT month, immediately
    // after a priced month, with a price schedule on record whose
    // entries do not cover it (a future-dated price change). Older
    // gaps and schedule-less records keep the old behaviour — the
    // due surfaces (Collect/due list/history) still name the due.
    const currentMonth = months.at(-1);
    const sellingFallbackFor = (month) => month === currentMonth && schedule.length > 0 && pricedBillMonths.includes(shiftMonth(month, -1)) && Number.isFinite(Number(customer.monthlySellingAmount)) && Number(customer.monthlySellingAmount) > 0 ? Number(customer.monthlySellingAmount) : null;
    const generated = [];
    let skippedMonths = null;
    let pricedExisting = false;
    for (const month of months) {
      const billingStartMonth = canonicalBillMonth(customer.billingStartMonth);
      if (billingStartMonth && month < billingStartMonth) continue;
      if (existingMonths.has(month)) {
        // December-paid bug (2026-12-16): an existing UNPRICED bill for
        // a month at/before the current month, on an established
        // customer with a known price, is priced in place — left
        // unpriced it read as no due at all (Paid up, absent from the
        // due list) although the month was never paid.
        const existingIndex = bills.findIndex(bill => canonicalBillMonth(bill?.month) === month);
        const existing = bills[existingIndex];
        const existingPriced = isPricedBill(existing);
        if (!existingPriced && month === currentMonth && pricedBillMonths.includes(shiftMonth(month, -1)) && !isBillingPaused(customer, month)) {
          const seasonalExisting = seasonalPriceFor(customer, month);
          const applicableExisting = schedule.map(entry => ({ entry, effectiveMonth: canonicalBillMonth(entry?.effectiveMonth) })).filter(({ effectiveMonth }) => effectiveMonth && effectiveMonth <= month).sort((a,b) => a.effectiveMonth.localeCompare(b.effectiveMonth)).at(-1)?.entry;
          const priceExisting = seasonalExisting ?? (Number.isFinite(Number(applicableExisting?.amount)) && Number(applicableExisting?.amount) > 0 ? Number(applicableExisting.amount) : sellingFallbackFor(month));
          if (priceExisting !== null && priceExisting !== undefined) {
            bills[existingIndex] = { ...existing, dueAmount:priceExisting, generated:true, priceSnapshot:priceExisting, createdAt:existing.createdAt ?? localDateTimeValue(referenceDate), amountHistory:Array.isArray(existing.amountHistory) ? existing.amountHistory : [] };
            pricedExisting = true;
          }
        }
        continue;
      }
      // SISP-8: a billing-paused month gets no bill, and the month is
      // recorded as skipped so it is never backfilled after resume —
      // a frozen customer is never double-billed when service resumes.
      if (isBillingPaused(customer, month)) {
        const current = sanitizePauseFields(customer).pauseSkippedMonths;
        if (!current.includes(month)) {
          skippedMonths = skippedMonths ?? [...current];
          if (!skippedMonths.includes(month)) skippedMonths.push(month);
        }
        continue;
      }
      // SISP-153: a valid seasonal keep-alive triple prices a NEW bill
      // directly — the same helper the price seam (applicablePriceForMonth)
      // consults, so a generated bill can never disagree with the cycle
      // planner. Existing bills are skipped above and never repriced.
      const seasonalAmount = seasonalPriceFor(customer, month);
      let snapshot;
      if (seasonalAmount !== null) {
        snapshot = seasonalAmount;
      } else {
        const applicable = schedule.map(entry => ({ entry, effectiveMonth: canonicalBillMonth(entry?.effectiveMonth) })).filter(({ effectiveMonth }) => effectiveMonth && effectiveMonth <= month).sort((a,b) => a.effectiveMonth.localeCompare(b.effectiveMonth)).at(-1)?.entry;
        const amount = applicable?.amount;
        if (amount === null || amount === undefined || amount === '' || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
          const fallback = sellingFallbackFor(month);
          if (fallback === null) continue;
          snapshot = fallback;
        } else {
          snapshot = Number(amount);
        }
      }
      generated.push({ id:makeId(), month, dueAmount:snapshot, dueDate:dueDateForBill({ choice: findBillingCycleChoice(cycleChoices, customer.id), month, existingDueDate: null }), status:'pending', payments:[], generated:true, priceSnapshot:snapshot, createdAt:localDateTimeValue(referenceDate), amountHistory:[] });
      existingMonths.add(month);
    }
    if (!generated.length && !skippedMonths && !pricedExisting) return customer;
    changed = true;
    const next = { ...customer, bills:[...bills, ...generated].sort((a,b) => b.month.localeCompare(a.month)) };
    if (skippedMonths) next.pauseSkippedMonths = [...skippedMonths].sort();
    return next;
  });
  return changed ? { ...state, customers } : state;
}

// SISP-118: digit-shape check mirroring normalizePakistaniWhatsAppPhone
// (form-validation.js) — core.js cannot import that module (it imports
// core), so the acceptance rules are restated here and the SISP-118 test
// cross-checks this helper against the real normalizer on a battery of
// numbers so the two can never silently drift apart.
function usableWhatsAppDigits(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return false;
  if (digits.startsWith('0092')) return digits.length === 14 && digits.slice(2).startsWith('923');
  if (digits.startsWith('92')) return digits.length === 12 && digits.startsWith('923');
  if (digits.startsWith('03')) return digits.length === 11;
  if (digits.startsWith('3')) return digits.length === 10;
  return digits.length >= 10 && digits.length <= 15 && !digits.startsWith('0');
}

/**
 * SISP-118: the ONE WhatsApp-number resolution seam. Every wa.me draft
 * addressed to a customer (receipts, reminders, Waada follow-ups, outage
 * alerts, Quick Collect / Field Mode receipt drafts) resolves its target
 * through here: the customer's dedicated WhatsApp number wins when it is
 * a usable WhatsApp number; an unusable WhatsApp number falls back to
 * the primary phone so a draft is never aimed at a broken number; when
 * neither is usable the preferred raw value is returned and each
 * surface's existing formatter reports it invalid exactly as before.
 * Voice calls never use this — they dial the primary (and alternate)
 * numbers via contactActionTargets.
 * Batch23 Due: the legacy `customerPhone` alias reads AFTER the
 * primary — a record whose only number lives in the alias showed
 * the number on the Due card yet got Add Phone and no WhatsApp
 * draft, because this seam never read the alias. A usable alias
 * now resolves exactly like a usable primary; an unusable alias
 * never shadows a usable primary or WhatsApp number.
 */
export function whatsappPhoneFor(customer) {
  const whatsapp = String(customer?.whatsappPhone ?? '').trim();
  const primary = String(customer?.phone ?? '').trim();
  const alias = String(customer?.customerPhone ?? '').trim();
  if (whatsapp && usableWhatsAppDigits(whatsapp)) return whatsapp;
  if (primary && usableWhatsAppDigits(primary)) return primary;
  if (alias && usableWhatsAppDigits(alias)) return alias;
  return whatsapp || primary || alias;
}

/** Which profile field an inline phone save writes back to (Live Fix 1,
 *  reused by the Dues Recovery card's inline Add Phone): the field
 *  that produced the displayed number — a displayed whatsappPhone
 *  saves back to whatsappPhone, a displayed primary phone saves back
 *  to phone; no number at all writes the primary `phone` (the profile
 *  edit's Phone field). Batch23 Due: a displayed legacy
 *  `customerPhone` alias also saves to the primary `phone` —
 *  updateCustomerProfile then syncs the alias to the same value, so
 *  the edited number is the one number everywhere and no stale
 *  alias survives the edit. Never guesses a number: it only names
 *  the field.
 *
 * @param {Object|null} customer
 * @param {string} displayedPhone — the number the row currently shows
 * @returns {'whatsappPhone'|'phone'}
 */
export function receiptPhoneSaveField(customer, displayedPhone) {
  const shown = String(displayedPhone ?? '').trim();
  const wp = String(customer?.whatsappPhone ?? '').trim();
  if (shown && wp && wp === shown) return 'whatsappPhone';
  return 'phone';
}

// ID/count clarity (Chief bug 2026-12-20: new ID 114, total 104):
// customerNumber is a monotonic issued ID, never a headcount. Deleted
// records leave gaps and archived records leave the active count, so
// next ID > active total is correct — this summary makes the split
// explicit everywhere the ID or a count is shown. IDs are never
// reused: the counter only moves forward.
export function customerCountSummary(stateOrCustomers, nextCustomerNumberHint) {
  const customers = Array.isArray(stateOrCustomers)
    ? stateOrCustomers
    : (Array.isArray(stateOrCustomers?.customers) ? stateOrCustomers.customers : []);
  const hint = nextCustomerNumberHint
    ?? (Array.isArray(stateOrCustomers) ? undefined : stateOrCustomers?.nextCustomerNumber);
  const counter = Number.isSafeInteger(hint) && hint > 0 ? hint : 1;
  let totalRecords = 0, activeCustomers = 0, archivedCustomers = 0;
  let serviceActive = 0, serviceOffline = 0, serviceNotSet = 0;
  let duplicateNumbers = 0, invalidNumbers = 0, highestNumber = 0;
  const seenNumbers = new Set();
  const truthy = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', 'on', 'archived', 'deleted'].includes(v.trim().toLowerCase()));
  for (const customer of customers) {
    totalRecords += 1;
    let archived = false, status = 'not-set', number = null;
    try {
      archived = truthy(customer?.archived) || truthy(customer?.deleted)
        || ['deleted', 'archived'].includes(String(customer?.status ?? '').trim().toLowerCase());
      status = serviceStatusBucket(customer);
      number = customer?.customerNumber;
    } catch { invalidNumbers += 1; continue; }
    if (archived) archivedCustomers += 1;
    else {
      activeCustomers += 1;
      if (status === 'active') serviceActive += 1;
      else if (status === 'offline') serviceOffline += 1;
      else serviceNotSet += 1;
    }
    if (Number.isSafeInteger(number) && number > 0) {
      if (seenNumbers.has(number)) duplicateNumbers += 1;
      seenNumbers.add(number);
      if (number > highestNumber) highestNumber = number;
    } else invalidNumbers += 1;
  }
  let nextNumber = Math.max(counter, highestNumber + 1, 1);
  while (seenNumbers.has(nextNumber)) nextNumber += 1;
  const issuedBelowNext = [...seenNumbers].filter((n) => n < nextNumber).length;
  const gapCount = Math.max(0, (nextNumber - 1) - issuedBelowNext);
  return {
    totalRecords, activeCustomers, archivedCustomers,
    serviceActive, serviceOffline, serviceNotSet,
    highestNumber, nextNumber, gapCount,
    duplicateNumbers, invalidNumbers,
  };
}

export function addCustomer(state, name, referenceDate = new Date(), options = {}) {
  const cleaned = String(name ?? '').trim();
  if (!cleaned) throw new Error('Enter a customer name.');
  if (!options.allowDuplicateName && state.customers.some(c => c.name.localeCompare(cleaned, undefined, { sensitivity: 'accent' }) === 0)) throw new Error('That customer is already in the list.');
  const cleanText = (value, maxLength, label) => {
    const result = String(value ?? '').trim();
    if (result.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
    return result;
  };
  const address = cleanText(options.address, 200, 'Address');
  const phone = cleanText(options.phone, 40, 'Phone number');
  // SISP-118: optional separate WhatsApp + alternate voice numbers.
  const whatsappPhone = cleanText(options.whatsappPhone, 40, 'WhatsApp number');
  const alternatePhone = cleanText(options.alternatePhone, 40, 'Alternate phone number');
  const cnic = cleanText(options.cnic, 30, 'CNIC');
  const mohallaRaw = cleanText(options.mohalla, 100, 'Mohalla');
  const mohalla = canonicalMohalla(mohallaRaw)?.stored ?? mohallaRaw;
  const zone = cleanText(options.zone, 100, 'Zone');
  const connectionFee = checkCost(options.connectionFee);
  const routerModel = cleanText(options.routerModel, 100, 'Router model');
  const routerPrice = checkCost(options.routerPrice);
  const fiberMeters = checkFiberMeters(options.fiberMeters);
  // SISP-19: custody fields — ownership enum validated, deposit is money.
  const routerOwnership = checkCustodyOwnership(options.routerOwnership);
  const mediaConverterOwnership = checkCustodyOwnership(options.mediaConverterOwnership);
  const serialNumber = cleanText(options.serialNumber, 100, 'Serial / MAC number');
  const securityDeposit = checkCost(options.securityDeposit);
  // SISP-148: do-not-suspend shield pair — sanitized (never throws):
  // an invalid date or unknown reason is stored as "no shield".
  const doNotSuspendUntil = sanitizeDoNotSuspendUntil(options.doNotSuspendUntil);
  const doNotSuspendReason = sanitizeDoNotSuspendReason(options.doNotSuspendReason);
  // SISP-143: occupancy + guarantor fields (all optional). A junk
  // residence type coerces to not-recorded instead of blocking the add;
  // the guarantor texts follow the house cleanText caps (name 100,
  // phone 40 — the same cap as the customer's own phone).
  const residenceType = sanitizeResidenceType(options.residenceType);
  const landlordOrGuarantorName = cleanText(String(options.landlordOrGuarantorName ?? '').replace(/[\r\n\u2028\u2029]+/g, ' '), 100, 'Landlord / guarantor name');
  const landlordPhone = cleanText(String(options.landlordPhone ?? '').replace(/[\r\n\u2028\u2029]+/g, ' '), 40, 'Landlord / guarantor phone');
  // SISP-24: optical splitter assignment + last RX reading (all optional).
  const splitterBoxId = cleanText(options.splitterBoxId, 100, 'Splitter box');
  const splitterPort = checkSplitterPort(options.splitterPort);
  const oltPonPort = cleanText(options.oltPonPort, 100, 'PON port');
  const lastRxDbm = checkRxDbm(options.lastRxDbm);
  // SISP-167: ONU connector polish — 'UPC' | 'APC', else '' (unknown).
  const onuConnectorType = sanitizeOnuConnectorType(options.onuConnectorType);
  // SISP-162: WDM converter side — only the two physical sides record.
  const customerConverterSide = ['A','B'].includes(options.customerConverterSide) ? options.customerConverterSide : '';
  // SISP-92: GPS pin (optional pair; absent reads back as nulls).
  const { gpsLat, gpsLng } = checkGpsPair(options.gpsLat, options.gpsLng);
  // SISP-32: pole & landmark directory (all optional).
  const poleNumber = cleanText(options.poleNumber, 100, 'Pole / landmark');
  const boxLocationNote = cleanText(options.boxLocationNote, 200, 'Box location note');
  const dropWireCoreColor = cleanText(options.dropWireCoreColor, 100, 'Drop wire color');
  // SISP-173: who installed this connection (optional free text; the
  // lineman scorecard splits new connections by it — blank = not recorded).
  const installedByLineman = cleanText(options.installedByLineman, 100, 'Installed by lineman');
  const mediaConverterCost = checkCost(options.mediaConverterCost);
  const linemanInstallFee = checkCost(options.linemanInstallFee);
  const fiberPerMeterRate = checkCost(options.fiberPerMeterRate);
  // Polish #28 Phase D: any further install cost — optional, null when unrecorded.
  const otherInstallCost = checkCost(options.otherInstallCost); const wireCost = checkCost(options.wireCost); const nameUrdu = cleanText(options.nameUrdu, 100, 'Urdu name');
  // SISP-165: father / reference name + search aliases — finding aids
  // only (never identity, billing or duplicate detection inputs).
  const fatherOrReferenceName = cleanText(options.fatherOrReferenceName, 100, 'Father / reference name');
  const searchAliases = sanitizeSearchAliases(options.searchAliases);
  const pppoeUsername = cleanText(options.pppoeUsername, 100, 'PPPoE username');
  const pppoePassword = cleanText(options.pppoePassword, 100, 'PPPoE password');
  const staticIp = cleanText(options.staticIp, 45, 'Static IP');
  const macAddress = cleanText(options.macAddress, 20, 'MAC address');
  // SISP-94: router credential vault — the Wi-Fi/admin credentials the
  // ISP itself set on the customer's router (all optional).
  const wifiSsid = cleanText(options.wifiSsid, 64, 'Wi-Fi SSID');
  const wifiPassword = cleanText(options.wifiPassword, 100, 'Wi-Fi password');
  const routerAdminPort = checkAdminPort(options.routerAdminPort);
  const routerAdminPassword = cleanText(options.routerAdminPassword, 100, 'Router admin password');
  // SISP-74: a brand-new record may not take a PPPoE username / static IP
  // that an active customer already holds (see findIdentityConflicts).
  assertNoBlockingIdentityConflicts(state.customers, { pppoeUsername, staticIp, macAddress, serialNumber });
  // SISP-40: hamsaya referral link — the existing customer who brought
  // this one. Validated against the live list so a stored link always
  // points at a real record (a dangling id would queue credit for nobody).
  const referredByRaw = cleanText(options.referredByCustomerId, 100, 'Referrer');
  let referredByCustomerId = null;
  if (referredByRaw) {
    const referrer = state.customers.find(c => c.id === referredByRaw);
    if (!referrer) throw new Error('Referrer not found — pick an existing customer as the referrer.');
    referredByCustomerId = referrer.id;
  }
  // SISP-133: preferred collection visit window (optional; only a
  // non-anytime preference is ever stored on the record).
  const preferredVisitWindow = sanitizePreferredVisitWindow(options.preferredVisitWindow);
  const usedNumbers = new Set(state.customers.map(customer => customer.customerNumber).filter(Number.isSafeInteger));
  // SISP-53: a bulk import may ask for the register's own Connection ID. It
  // is honoured only when free; a taken number throws so the duplicate guard
  // can never silently re-number or overwrite an existing customer.
  const requested = Number.isSafeInteger(options.requestedCustomerNumber) && options.requestedCustomerNumber > 0
    ? options.requestedCustomerNumber : null;
  if (requested !== null && usedNumbers.has(requested)) throw new Error(`Connection ID #${requested} is already in use.`);
  // A free number below the counter was already issued (deleted or
  // skipped): reusing it would collide with old receipts/records.
  const counterFloor = Number.isSafeInteger(state.nextCustomerNumber) && state.nextCustomerNumber > 0
    ? state.nextCustomerNumber : 1;
  if (requested !== null && requested < counterFloor) {
    throw new Error(`Connection ID #${requested} was already issued and cannot be reused. The next safe ID is #${customerCountSummary(state).nextNumber}.`);
  }
  let customerNumber = requested;
  if (customerNumber === null) {
    customerNumber = Math.max(state.nextCustomerNumber ?? 1, ...usedNumbers, 0);
    while (usedNumbers.has(customerNumber)) customerNumber++;
  }
  const nextCustomerNumber = requested !== null
    ? Math.max(state.nextCustomerNumber ?? 1, customerNumber + 1)
    : customerNumber + 1;
  // Uptime tracking: a customer created already Active or Offline gets
  // the first stamp of its service-status history at creation time, so
  // an offline span can accrue from day one.
  // SISP-91: optional receipt language/channel preferences. An explicit
  // channel composes the SISP-76 prefersSms flag through the ONE mapping
  // in receipt-preferences.js (prefersSmsForChannel).
  const preferredReceiptLang = sanitizeReceiptLang(options.preferredReceiptLang);
  const preferredReceiptChannel = sanitizeReceiptChannel(options.preferredReceiptChannel);
  const initialServiceStatus = ['active','offline','not-set'].includes(options.serviceStatus) ? options.serviceStatus : 'not-set';
  const initialStatusHistory = initialServiceStatus === 'not-set' ? [] : [{ status: initialServiceStatus, at: localDateTimeValue(referenceDate) }];
  // SISP-153: a new record starts with no seasonal rate unless the
  // caller passes a complete valid triple (sanitized all-or-nothing).
  const seasonalFields = sanitizeSeasonalFields(options);
  return { ...state, nextCustomerNumber, customers: [...state.customers, { id: makeId(), customerNumber, name: cleaned, addedOn:dateKey(referenceDate), mohalla, zone, address, phone, whatsappPhone, alternatePhone, cnic, ispProvider:'', serviceStatus:initialServiceStatus, serviceStatusHistory:initialStatusHistory, packageSpeed: '', monthlyPurchaseCost: null, monthlySellingAmount: null, monthlyPriceSchedule: [], billingStartMonth:null, connectionDate:null, connectionFee, connectionFeeCollected:null, routerModel, routerPrice, fiberMeters, mediaConverterCost, linemanInstallFee, fiberPerMeterRate, otherInstallCost, wireCost, routerOwnership, mediaConverterOwnership, serialNumber, securityDeposit, residenceType, landlordOrGuarantorName, landlordPhone, depositSettlement:null, depositOffsets:[], hardwareRecovered:{ router:null, mediaConverter:null }, splitterBoxId, splitterPort, oltPonPort, lastRxDbm, onuConnectorType, customerConverterSide, gpsLat, gpsLng, poleNumber, boxLocationNote, dropWireCoreColor, installedByLineman, nameUrdu, fatherOrReferenceName, searchAliases, pppoeUsername, pppoePassword, staticIp, macAddress, wifiSsid, wifiPassword, routerAdminPort, routerAdminPassword, referredByCustomerId, ...(preferredVisitWindow ? { preferredVisitWindow } : {}), expiryDate:null, cancellationDate:null, packageHistory:[], relocationLog:[], isFreeConnection:options.isFreeConnection === true, connectionType:options.connectionType === 'commercial_vip' ? 'commercial_vip' : 'residential', prefersSms:prefersSmsForChannel(preferredReceiptChannel, options.prefersSms === true), preferredReceiptLang, preferredReceiptChannel, archived:false, archivedAt:null, disconnectReason:'', blockState:null, blockedAt:null, winBackEligible:false, disconnectNote:'', disconnectHistory:[], winBackOfferSentAt:null, paused:false, pauseStartDate:null, autoResumeDate:null, pauseSkippedMonths:[], doNotSuspendUntil, doNotSuspendReason, seasonalRatePKR:seasonalFields.seasonalRatePKR, seasonalUntilMonth:seasonalFields.seasonalUntilMonth, restorePackageRatePKR:seasonalFields.restorePackageRatePKR, bills: [], manualBaqaya: [], incidents: [], installmentPlans: [], subContributors: sanitizeSubContributors(options.subContributors) }] };}
// ---------------------------------------------------------------------------
// SISP-74: network-identity conflict guard + identity search.
//
// Four stored identifiers single out a customer's network identity: the
// PPPoE username and static IP feed the MikroTik RouterOS export
// (mikrotik-generator.js — a duplicate PPPoE secret or a duplicate IP /
// ARP / queue target produces a broken router config), and the MAC
// address plus the SISP-19 custody "Serial / MAC number" identify the
// physical router/converter at the customer's house.
//
// Severity is chosen per field risk:
//   - pppoeUsername, staticIp -> BLOCK. A save that newly assigns one of
//     these while another ACTIVE (non-archived) customer holds it throws,
//     naming the holder (assertNoBlockingIdentityConflicts, called by
//     addCustomer and updateCustomerProfile).
//   - macAddress, serialNumber -> WARN. Duplicates can be legitimate
//     record-keeping (a swapped router not yet re-registered, a shared
//     placeholder MAC), so core never throws for them; the profile save
//     flow asks the operator with findIdentityConflicts + an explicit
//     "Save anyway" confirm before writing.
//
// A customer never conflicts with itself, archived customers never block
// or warn (their identifiers are free again), blank values never
// conflict, and — on update — a value the record already had is not a new
// assignment, so pre-guard duplicates never freeze unrelated edits.
// ---------------------------------------------------------------------------
const IDENTITY_FIELD_DEFS = Object.freeze([
  { field: 'pppoeUsername', label: 'PPPoE username', severity: 'block' },
  { field: 'staticIp', label: 'Static IP', severity: 'block' },
  { field: 'macAddress', label: 'MAC address', severity: 'warn' },
  { field: 'serialNumber', label: 'Serial / MAC number', severity: 'warn' }
]);

/**
 * Canonical form of one identity value for duplicate comparison, using the
 * house NFKC + trim normalization (SISP-31 / Feature-1 search): usernames
 * and IPs compare case-insensitively, MACs compare as bare hex (so
 * "AA:BB:CC:DD:EE:FF", "aa-bb-cc-dd-ee-ff" and "aabb.ccdd.eeff" are the
 * same address), and serials compare with spaces/dashes removed and case
 * folded (a serial typed with different separators is the same device).
 */
export function normalizeIdentityValue(field, value) {
  const text = String(value ?? '').normalize('NFKC').trim();
  if (!text) return '';
  if (field === 'macAddress') return text.replace(/[^0-9a-f]/gi, '').toUpperCase();
  if (field === 'serialNumber') return text.replace(/[\s-]+/g, '').toUpperCase();
  return text.toLocaleLowerCase();
}

/**
 * Every identity conflict a candidate assignment would create: one entry
 * per field (the first active holder found), each naming the holder.
 * `excludeCustomerId` is the record being saved (it never conflicts with
 * itself); `previous` (the record's stored values before this save) makes
 * unchanged values skip the check — only NEW assignments are guarded.
 */
export function findIdentityConflicts(customers, candidate = {}, { excludeCustomerId = null, previous = null } = {}) {
  const list = Array.isArray(customers) ? customers : [];
  const conflicts = [];
  for (const def of IDENTITY_FIELD_DEFS) {
    const wanted = normalizeIdentityValue(def.field, candidate?.[def.field]);
    if (!wanted) continue;
    if (previous && normalizeIdentityValue(def.field, previous[def.field]) === wanted) continue;
    for (const other of list) {
      if (!other || other.archived) continue;
      if (excludeCustomerId !== null && excludeCustomerId !== undefined && other.id === excludeCustomerId) continue;
      if (normalizeIdentityValue(def.field, other[def.field]) !== wanted) continue;
      conflicts.push({
        field: def.field,
        label: def.label,
        severity: def.severity,
        value: String(candidate[def.field]).trim(),
        customerId: other.id,
        customerNumber: other.customerNumber ?? null,
        customerName: other.name ?? ''
      });
      break;
    }
  }
  return conflicts;
}

/** Throws (naming the holder) when a candidate assignment hard-conflicts. */
function assertNoBlockingIdentityConflicts(customers, candidate, options = {}) {
  const blocking = findIdentityConflicts(customers, candidate, options).filter(conflict => conflict.severity === 'block');
  if (!blocking.length) return;
  const conflict = blocking[0];
  throw new Error(`${conflict.label} "${conflict.value}" is already assigned to ${conflict.customerName} (#${conflict.customerNumber}). PPPoE usernames and static IPs must be unique among active customers — change the ${conflict.label} before saving.`);
}

// ---------------------------------------------------------------------------
// Plan M — Customer data quality: duplicate-phone warning (warn-only).
//
// The single add/edit flows had no phone check at all in core, and the
// app-level duplicate review only compared digits as typed — so '0300
// 1234567' and '+92 300 1234567' sailed past as two different numbers.
// A phone is warn-only, never a block: family/shared phones are
// legitimate, and the import duplicate-phone rule is untouched (import
// still never imports a duplicate-phone row). Core never throws here;
// the save flows ask the operator with an explicit "Save anyway".
//
// A customer never conflicts with itself, archived holders never warn
// (their numbers are free again), blank phones never warn, and — on
// update — a value the record already had is not a new assignment, so
// pre-existing duplicates never freeze unrelated edits. No existing
// record is changed by this plan: the helpers only read and describe.
// ---------------------------------------------------------------------------

/**
 * Canonical phone key for duplicate comparison: the 10 national digits
 * of a Pakistani mobile, or '' when the value is blank or does not
 * collapse to one. '0300 1234567', '+92 300 1234567', '0092 300 1234567'
 * and '3001234567' are the same number; formatting, separators and
 * Arabic-Indic digits never create a second identity. A shape that does
 * not collapse to a 10-digit number starting with '3' returns '' so the
 * warn path never fires on a number it cannot confidently equate — a
 * missed warning is safer than a false one.
 */
export function normalizePhoneKey(value) {
  const folded = String(value ?? '').normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
  const digits = folded.replace(/\D/g, '');
  if (!digits) return '';
  let national = '';
  if (digits.startsWith('0092') && digits.length === 14) national = digits.slice(4);
  else if (digits.startsWith('92') && digits.length === 12) national = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('03')) national = digits.slice(1);
  else if (digits.length === 10 && digits.startsWith('3')) national = digits;
  return national.length === 10 && national.startsWith('3') ? national : '';
}

/**
 * Every active holder of a candidate phone: one entry per holder, each
 * naming the holder (#number, name). `excludeCustomerId` is the record
 * being saved (it never conflicts with itself); `previous` is the
 * record's stored values before this save (or its previous phone value
 * directly) — an unchanged phone skips the check. Only the holder's
 * primary phone counts (plus the legacy `customerPhone` alias); WhatsApp
 * and alternate numbers are separate contact channels and are not
 * treated as the customer's phone here.
 */
export function findPhoneConflicts(customers, candidatePhone, { excludeCustomerId = null, previous = null } = {}) {
  const wanted = normalizePhoneKey(candidatePhone);
  if (!wanted) return [];
  const previousValue = previous && typeof previous === 'object' ? previous.phone : previous;
  if (previousValue !== null && previousValue !== undefined && normalizePhoneKey(previousValue) === wanted) return [];
  const conflicts = [];
  for (const other of Array.isArray(customers) ? customers : []) {
    if (!other || other.archived) continue;
    if (excludeCustomerId !== null && excludeCustomerId !== undefined && String(other.id) === String(excludeCustomerId)) continue;
    if (![other.phone, other.customerPhone, other.whatsappPhone, other.alternatePhone].some((v) => normalizePhoneKey(v) === wanted)) continue;
    conflicts.push({
      field: 'phone',
      label: 'Phone number',
      severity: 'warn',
      value: String(candidatePhone).trim(),
      normalizedKey: wanted,
      customerId: other.id,
      customerNumber: other.customerNumber ?? null,
      customerName: other.name ?? ''
    });
  }
  return conflicts;
}

/**
 * Search side of SISP-74: does the query match the customer's PPPoE
 * username, static IP, MAC address or router serial? Substring matching
 * (exact + partial, house style) plus a separator-insensitive MAC path —
 * typing "aabbcc" finds a MAC stored as "AA:BB:CC:DD:EE:FF".
 */
export function identitySearchMatches(customer, query) {
  const normalized = String(query ?? '').normalize('NFKC').trim().toLocaleLowerCase();
  if (!normalized || !customer) return false;
  const values = [customer.pppoeUsername, customer.staticIp, customer.macAddress, customer.serialNumber];
  if (values.some(value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().includes(normalized))) return true;
  const hexQuery = normalized.replace(/[^0-9a-f]/g, '');
  if (hexQuery.length < 4) return false;
  return [customer.macAddress, customer.serialNumber].some(value => {
    const hex = String(value ?? '').replace(/[^0-9a-f]/gi, '').toLocaleLowerCase();
    return hex.length >= 4 && hex.includes(hexQuery);
  });
}

function customerMatchesQuery(customer, query, allocations = null) {
  const normalized = String(query ?? '').normalize('NFKC').trim().toLocaleLowerCase();
  if (!normalized) return true;
  // SISP-143: the guarantor's name and phone are searchable too — a
  // tenant is often found through the landlord who vouched for them.
  const phoneValues = [customer.phone, customer.customerPhone, customer.landlordPhone];
  const cnicValues = [customer.cnic, customer.customerCnic];
  // SISP-165: the father's/reference name and every search alias are
  // plain-text searchable here too, and the phonetic matcher below finds
  // Roman-Urdu spelling variants ("Fesal" for "Faisal") plus initials
  // ("M. Aslam" for "Muhammad Aslam") across name + father + aliases.
  const fields = [customer.name, customer.landlordOrGuarantorName, customer.fatherOrReferenceName, ...sanitizeSearchAliases(customer.searchAliases), ...phoneValues, ...cnicValues, customer.address, customer.customerAddress, customer.customerNumber, customer.id]
    .map(value => String(value ?? '').normalize('NFKC').toLocaleLowerCase());
  if (fields.some(value => value.includes(normalized))) return true;
  if (fuzzyCustomerNameMatches(customer, query)) return true;
  // SISP-74: global search also matches the network identifiers (PPPoE
  // username, static IP, MAC, router serial), incl. separator-free MACs.
  if (identitySearchMatches(customer, normalized)) return true;
  const digitsQuery = normalized.replace(/\D/g, '');
  if (/^[+\d\s().-]+$/.test(normalized) && digitsQuery.length >= 3 && phoneValues.some(value => String(value ?? '').replace(/\D/g, '').includes(digitsQuery))) return true;
  if (digitsQuery.length >= 4 && cnicValues.some(value => String(value ?? '').replace(/\D/g, '').includes(digitsQuery))) return true;
  const numberQuery = normalized.replace(/^#\s*/, '').trim();
  if (/^\d+$/.test(numberQuery) && String(customer.customerNumber ?? '').includes(numberQuery)) return true;
  const bills = Array.isArray(customer.bills) ? customer.bills : [];
  if (!bills.length) return false;
  const ledgerAllocations = allocations ?? calculatePaymentAllocations({ customers:[customer] });
  const ledgerFields = [];
  for (const bill of bills) {
    const status = derivedBillStatus(customer, bill, ledgerAllocations);
    const summary = ledgerAllocations.forMonth?.(customer.id, bill.month);
    const billAmount = bill.dueAmount;
    const received = (bill.payments ?? []).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const balance = summary?.balanceDueCents === null || summary?.balanceDueCents === undefined ? null : summary.balanceDueCents / 100;
    ledgerFields.push(bill.month, bill.id, status, billAmount, received, balance);
    for (const amount of [billAmount, received, balance]) if (amount !== null && amount !== undefined && amount !== '') ledgerFields.push(formatPKR(amount));
    for (const payment of bill.payments ?? []) ledgerFields.push(payment.id, payment.date, payment.method, payment.paidBy, payment.amount, formatPKR(payment.amount));
  }
  return ledgerFields.some(value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().includes(normalized));
}

function transactionMatchesQuery(row, query) {
  const normalized = String(query ?? '').normalize('NFKC').trim().toLocaleLowerCase();
  if (!normalized) return true;
  const fields = [row.customerName, row.customerNumber, row.customerPhone, row.customerAddress, row.month, row.date, row.method, row.paidBy, row.status, row.paymentId, row.amount, formatPKR(row.amount), `#${row.customerNumber}`];
  return customerMatchesQuery({ name:row.customerName, customerNumber:row.customerNumber, customerPhone:row.customerPhone, customerAddress:row.customerAddress }, normalized)
    || fields.some(value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().includes(normalized));
}

function searchCustomersCompute(state, query) {
  if (!String(query ?? '').normalize('NFKC').trim()) return state.customers.slice();
  const allocations = calculatePaymentAllocations(state);
  return state.customers.filter(customer => customerMatchesQuery(customer, query, allocations));
}

const searchCustomersCache = memoSlot();
// Sharafat 83: memoised — pure function of (state, query). The key
// normalises the query exactly like the empty check (NFKC + trim);
// a case-only difference misses the cache and recomputes, never
// returns a wrong list.
export function searchCustomers(state, query = '') {
  const extra = String(query ?? '').normalize('NFKC').trim();
  if (memoMatches(searchCustomersCache, state, ledgerVersion, '', extra)) return searchCustomersCache.value;
  return memoStore(searchCustomersCache, state, ledgerVersion, '', extra, searchCustomersCompute(state, query));
}

// Sharafat 18: a bill is "priced at zero" only when the operator
// explicitly flagged it AND its due is exactly Rs 0. The flag alone
// (non-zero amount) is an ordinary priced bill; a zero amount
// without the flag is still unpriced. Every site that treats a bill
// as unpriced exempts exactly this predicate — never a global <= 0
// change.
export function isZeroPricedBill(bill) {
  // Batch31 QC/core: zero-flag ki har canonical shakl
  // (true/1/'true'/'1'/'yes') aur due ki canonical rakam
  // ('0', '۰', '0.00') — 'false'/'0' flag zinda nahi, woh
  // aam unpriced zero hai. Asal record rewrite nahi hota.
  return isCanonicalFlag(bill?.isZeroPriced)
    && canonicalMoneyCents(bill?.dueAmount) === 0;
}

export function derivedBillStatus(customer, bill, allocations = null) {
  if (!bill) return 'not-set';
  // Sharafat 18: a bill explicitly priced at Rs 0 is a priced bill —
  // it reads its allocation summary below (balanceDueCents 0 → 'paid')
  // instead of short-circuiting to 'not-set' like a bill with no price.
  // Batch31: priced pehchan EK hai (isPricedBill) — '2,000'/'۲۰۰۰'
  // priced hai, 'abc'/'12abc'/'1e3'/boolean unpriced.
  if (!isPricedBill(bill)) return 'not-set';
  const result = allocations ?? calculatePaymentAllocations({ customers:[customer] });
  const summary = result.forMonth?.(customer.id, bill.month) ?? result.byCustomerMonth?.get(monthAllocationKey(customer.id, bill.month));
  if (!summary || summary.balanceDueCents === null || summary.balanceDueCents === undefined) return 'not-set';
  if (summary.balanceDueCents <= 0) return 'paid';
  return summary.sameMonthAppliedCents > 0 || summary.creditAppliedCents > 0 || (summary.discountAppliedCents || 0) > 0 ? 'partial' : 'pending';
}

export function buildPayrollSummary(state, month, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const allocations = calculatePaymentAllocations(state);
  const eligibleCustomers = state.customers.filter(customer => {
    if (!customer.addedOn || customer.addedOn <= PAYROLL_RULES_EFFECTIVE_DATE || customer.addedOn > monthEnd(month)) return false;
    if (isArchivedCustomer(customer) || serviceStatusBucket(customer) !== 'active') return false;
    const bill = dedupedCustomerMonthBills(customer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
    return derivedBillStatus(customer, bill, allocations) === 'paid';
  });
  const manual = buildManualPayrollSummary(state, month);
  const saadMonthlyIncrement = eligibleCustomers.length * SAAD_PER_ELIGIBLE_CUSTOMER_MONTHLY;
  return {...manual,eligibleActivePaidCustomerCount:eligibleCustomers.length,eligibleCustomers:eligibleCustomers.map(customer=>({id:customer.id,customerNumber:customer.customerNumber,name:customer.name})),
    saadBaseMonthlySalary:SAAD_BASE_MONTHLY_SALARY,saadMonthlyIncrement,saadMonthlySalary:SAAD_BASE_MONTHLY_SALARY+saadMonthlyIncrement};
}

function filterCustomersByStatusCompute(state, { serviceStatus, billingStatus, month, customerQuery }, referenceDate) {
  checkMonth(month, referenceDate);
  if (!['all','active','offline','not-set'].includes(serviceStatus)) throw new Error('Choose All, Active, Offline, or Not set for service status.');
  if (!['all','paid','pending','partial','not-set'].includes(billingStatus)) throw new Error('Choose All, Paid, Pending, Partial, or Not set for billing status.');
  const allocations = calculatePaymentAllocations(state);
  return state.customers.filter(customer => {
    if (!customerMatchesQuery(customer, customerQuery, allocations)) return false;
    if (serviceStatus !== 'all' && serviceStatusBucket(customer) !== serviceStatus) return false;
    if (billingStatus === 'all') return true;
    // Batch27 Customers: bill talaash canonical mahinay par hai —
    // '2026/12', '2026-1' ya Urdu/fullwidth digit wala bill wahi
    // mahina hai jo card (customerBillForMonth) dikhata hai; purani
    // raw barabari unhein hamesha 'not-set' mein dhakel deti thi.
    // Duplicate sataron mein pehli PRICED satar jeet-ti hai (koi
    // priced na ho to pehli satar) — engine summary aur table/CSV
    // bhi priced satar gintay hain, is liye unpriced pehli satar ke
    // peechay chhupa priced bill pending/paid hi rehta hai, card ke
    // summary jaisa. Aam ek-satar roster bilkul waisa hi hai.
    const monthBills = (Array.isArray(customer.bills) ? customer.bills : [])
      .filter(item => item && canonicalBillMonth(item.month) === month);
    const bill = monthBills.find(item => isPricedBill(item)) ?? monthBills[0];
    return derivedBillStatus(customer, bill, allocations) === billingStatus;
  });
}

const filterCustomersByStatusCache = memoSlot();
// Sharafat 83: memoised — pure function of (state, options,
// referenceDate). The key carries the RESOLVED options (the wrapper's
// destructuring defaults are exactly the original signature's, so the
// default month is still monthsForHistory()[0]) plus the reference
// date's day, because checkMonth validates the month against it.
export function filterCustomersByStatus(state, { serviceStatus = 'all', billingStatus = 'all', month = monthsForHistory()[0], customerQuery = '' } = {}, referenceDate = new Date()) {
  const day = memoDay(referenceDate);
  const extra = JSON.stringify([serviceStatus, billingStatus, month, customerQuery]);
  if (memoMatches(filterCustomersByStatusCache, state, ledgerVersion, day, extra)) return filterCustomersByStatusCache.value;
  return memoStore(filterCustomersByStatusCache, state, ledgerVersion, day, extra, filterCustomersByStatusCompute(state, { serviceStatus, billingStatus, month, customerQuery }, referenceDate));
}

export function deleteCustomer(state, customerId) {
  // Deleting never frees the ID: the counter is pinned past every
  // issued number even when a legacy state carries no counter, so
  // the next add can never reissue the deleted customer's ID.
  const summary = customerCountSummary(state);
  return {
    ...state,
    nextCustomerNumber: Math.max(summary.nextNumber, summary.highestNumber + 1),
    customers: state.customers.filter(c => c.id !== customerId),
  };
}

export function archiveCustomer(state, customerId, referenceDate = new Date(), disconnectDetails = null) {
  customerOrThrow(state, customerId);
  return { ...state, customers:state.customers.map(customer => {
    if (customer.id !== customerId) return customer;
    const archivedAt = localDateTimeValue(referenceDate);
    // SISP-108: without capture details this is exactly the pre-SISP-108
    // behaviour. With details (the archive dialog always passes them),
    // the capture is stamped as the current disconnect record, appended
    // to the disconnect history, and any earlier win-back offer stamp is
    // cleared — the offer for THIS disconnect has not been sent yet.
    if (disconnectDetails === null || disconnectDetails === undefined) return { ...customer, archived:true, archivedAt };
    const details = sanitizeDisconnectDetails(disconnectDetails);
    const disconnectHistory = [...sanitizeDisconnectHistory(customer.disconnectHistory), { archivedAt, ...details }].slice(-DISCONNECT_HISTORY_LIMIT);
    return { ...customer, archived:true, archivedAt, disconnectReason:details.disconnectReason, winBackEligible:details.winBackEligible, disconnectNote:details.disconnectNote, disconnectHistory, winBackOfferSentAt:null };
  }) };
}

// SISP-108: stamp that the win-back reconnection offer was sent (the
// wa.me draft was opened). The customer stays in the Win-Back Queue —
// only an actual restore/reconnect removes them.
export function recordWinBackOfferSent(state, customerId, referenceDate = new Date()) {
  customerOrThrow(state, customerId);
  return { ...state, customers:state.customers.map(customer => customer.id === customerId ? { ...customer, winBackOfferSentAt:localDateTimeValue(referenceDate) } : customer) };
}

export function unarchiveCustomer(state, customerId, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  if (!customer.archived) return state;
  const currentMonth = monthKey(referenceDate);
  let monthlyPriceSchedule = [...(customer.monthlyPriceSchedule ?? [])];
  if (customer.monthlySellingAmount !== null && customer.monthlySellingAmount !== undefined && customer.monthlySellingAmount !== '') {
    const effectiveMonth = (customer.bills ?? []).some(bill => bill.month === currentMonth) ? nextMonthKey(currentMonth) : currentMonth;
    monthlyPriceSchedule = [...monthlyPriceSchedule.filter(entry => entry.effectiveMonth !== effectiveMonth), { amount:Number(customer.monthlySellingAmount), effectiveMonth, recordedAt:localDateTimeValue(referenceDate) }];
  }
  return { ...state, customers:state.customers.map(item => item.id === customerId ? { ...item, archived:false, archivedAt:null, billingStartMonth:currentMonth, monthlyPriceSchedule } : item) };
}

export function updateMohalla(state, customerId, mohalla) {
  return { ...state, customers: state.customers.map(c => c.id === customerId ? { ...c, mohalla: String(mohalla ?? '').trim() } : c) };
}

function checkMonth(month, referenceDate) {
  if (!monthsForHistory(referenceDate).includes(month)) throw new Error(`Choose a month within the last ${MONTH_LIMIT} months.`);
}
// Polish #28 Phase E — a validation error that knows which profile
// control it belongs to (and, for the new Phase E messages, which
// dictionary key translates it). The full-save catch in app.js reads
// both: the banner jumps to the field instead of the top of the form,
// and shows the translated message when the operator uses Urdu.
// Errors without a field id keep the old form-level behaviour.
function fieldError(message, fieldId = null, i18nKey = null) {
  const error = new Error(message);
  if (fieldId) error.fieldId = fieldId;
  if (i18nKey) error.i18nKey = i18nKey;
  return error;
}
function checkPositiveAmount(value, optional = false, fieldId = null) {
  if (optional && (value === '' || value === null || value === undefined)) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw fieldError('Amount must be greater than zero.', fieldId);
  return Math.round(number * 100) / 100;
}
function checkPaymentAmount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error('Amount must be greater than zero.');
  const cents = Math.round(number * 100);
  const normalizedAmount = cents / 100;
  if (!Number.isSafeInteger(cents) || cents < 1 || number !== normalizedAmount) {
    throw new Error('Payment amount must be at least PKR 0.01, use no more than two decimal places, and fit safely in cents.');
  }
  return normalizedAmount;
}
// Plan 384: a reversing entry is a normal negative entry — the
// amount must be below zero, with the same two-decimal / safe-cents
// rules as an ordinary payment, mirrored in sign. Only a payment
// carrying a reversal link may reach this check (validatePayment
// above), so negatives stay fenced to reversals.
function checkReversalPaymentAmount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number >= 0) throw new Error('A reversal entry must be a negative amount.');
  const cents = Math.round(number * 100);
  const normalizedAmount = cents / 100;
  if (!Number.isSafeInteger(cents) || cents > -1 || number !== normalizedAmount) {
    throw new Error('A reversal amount must be at least PKR -0.01, use no more than two decimal places, and fit safely in cents.');
  }
  return normalizedAmount;
}

// Batch 20 (QC reversal core): reversal pair-netting. A reversing
// entry is a negative payment linked to its original; the money it
// returns must net against that original everywhere the original's
// money was counted, or the bill stays Paid, the customer vanishes
// from Due, and the excess mints phantom advance. This pre-pass is
// the one place that decides what a reversal actually reverses:
//   - the original must be on the SAME customer, non-voided and
//     positive, and named unambiguously (one live record with that
//     id — a reused id naming two different receipts is fenced, the
//     reversal nets nothing rather than guessing which receipt);
//   - reversals apply in date/id order and their total is CAPPED at
//     the original amount, so a double/over reversal (legacy data)
//     can never drive the original below zero or mint credit;
//   - a fully reversed original leaves allocation entirely, exactly
//     like a voided receipt, and the reversal itself never allocates
//     (its bill portion was always 0; its discount/charges must not
//     apply either);
//   - a partial reversal reduces the original's effective amount
//     (capped netting — chosen over an exact-full-only fence because
//     a genuine part-refund is real money back and the bill must
//     reopen by exactly that much; the discount and settled-charge
//     stamps stay with the remaining effective amount, and only a
//     FULL reversal removes them with the pair).
// Ghost, cross-customer, voided-original and excess reversals net
// nothing in allocation; the cash surfaces still show the negative
// entry on its own date, where the cash actually moved.
function canonicalPaymentIdKey(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^\d+$/.test(text) ? String(Number(text)) : text;
}
function customerPaymentEntries(customer) {
  const entries = [];
  for (const bill of (Array.isArray(customer?.bills) ? customer.bills : [])) {
    for (const payment of (Array.isArray(bill?.payments) ? bill.payments : [])) {
      if (payment && typeof payment === 'object') entries.push({ bill, payment });
    }
  }
  return entries;
}
// Batch30 QC: voided ki EK sach har jagah canonical isVoidedPayment
// (true/1/'true'/'yes'/'y'/'1'/'void'/'voided'; 'false'/'0' zinda) —
// pehle kai jagah sirf === true tha, is liye 'yes'/'voided' wali
// voided adaigi kahin zinda paisa ban jati thi.
function reversalNettingForCustomer(customer) {
  const netting = new Map();
  const reversalInfo = new Map();
  const originalsById = new Map();
  const reversals = [];
  const seenCopyKeys = new Set();
  const bills = [...(Array.isArray(customer?.bills) ? customer.bills : [])]
    .sort((a, b) => String(a?.month ?? '').localeCompare(String(b?.month ?? '')));
  for (const bill of bills) {
    for (const payment of (Array.isArray(bill?.payments) ? bill.payments : [])) {
      if (!payment || typeof payment !== 'object' || isVoidedPayment(payment)) continue;
      // The engine's exact-copy dedupe, mirrored: one receipt copied
      // onto two bills is one receipt, and its copy is not a second
      // original a reversal could net against. Batch29 Due: copy
      // pehchan core paymentCopyKey hai — slash tareekh wali copy
      // bhi wahi receipt hai, doosri asal adaigi nahi.
      const copyKey = paymentCopyKey(payment);
      if (copyKey) {
        if (seenCopyKeys.has(copyKey)) continue;
        seenCopyKeys.add(copyKey);
      }
      const rawCents = moneyCents(payment.amount);
      const cents = Number.isFinite(rawCents) ? rawCents : 0;
      const link = reversalLinkOf(payment);
      if (link) {
        reversals.push({ payment, link, cents });
        reversalInfo.set(payment, { appliedCents: 0, reversesPaymentId: link.reversesPaymentId });
      } else if (cents > 0) {
        const key = canonicalPaymentIdKey(payment.id);
        if (!key) continue;
        if (!originalsById.has(key)) originalsById.set(key, []);
        originalsById.get(key).push(payment);
        netting.set(payment, { originalCents: cents, reversedCents: 0, effectiveCents: cents, fullyReversed: false });
      }
    }
  }
  reversals.sort((a, b) => String(a.payment.date ?? '').localeCompare(String(b.payment.date ?? ''))
    || String(a.payment.id ?? '').localeCompare(String(b.payment.id ?? '')));
  for (const reversal of reversals) {
    const candidates = originalsById.get(reversal.link.reversesPaymentId) ?? [];
    if (candidates.length !== 1) continue;
    const info = netting.get(candidates[0]);
    if (!info || info.effectiveCents <= 0) continue;
    const appliedCents = Math.min(-reversal.cents, info.effectiveCents);
    if (appliedCents <= 0) continue;
    info.reversedCents += appliedCents;
    info.effectiveCents -= appliedCents;
    info.fullyReversed = info.effectiveCents === 0;
    reversalInfo.get(reversal.payment).appliedCents = appliedCents;
  }
  return { netting, reversalInfo };
}
// Batch 20: a NEW reversal (addPayment / correctPayment) must name a
// real, live, same-customer original and may never reverse more
// than that original still has unreversed. This check deliberately
// does NOT live in validatePayment: backup restore validates each
// stored payment on its own, without customer context, and a legacy
// backup carrying a ghost/over reversal must still restore (the
// engine fences it above) instead of failing the whole restore.
function assertReversalRecordable(state, customer, payment, excludePaymentId = null) {
  if (!payment?.reversalLink) return;
  const link = normalizeReversalLink(payment.reversalLink, payment.date);
  if (!link || !(Number(payment.amount) < 0)) throw new Error('A reversal entry must be a negative amount linked to the original payment.');
  if (moneyCents(payment.discount || 0) > 0
    || ticketChargeLinesOf(payment).length > 0
    || addonChargeLinesOf(payment).length > 0
    || manualBaqayaSettlementLinesOf(payment).length > 0
    || payment.kind === ADVANCE_PAYMENT_KIND
    || lateFeeWaiverOf(payment)) {
    throw new Error('A reversal must be a plain negative entry: it cannot carry a discount, settled charges, baqaya, advance tag, or late-fee waiver.');
  }
  const entries = customerPaymentEntries(customer);
  const originals = entries.filter(({ payment: entry }) => canonicalPaymentIdKey(entry.id) === link.reversesPaymentId
    && canonicalPaymentIdKey(entry.id) !== canonicalPaymentIdKey(excludePaymentId));
  if (originals.length === 0) {
    const elsewhere = (Array.isArray(state?.customers) ? state.customers : [])
      .filter((other) => other && other.id !== customer.id)
      .some((other) => customerPaymentEntries(other).some(({ payment: entry }) => canonicalPaymentIdKey(entry.id) === link.reversesPaymentId));
    throw new Error(elsewhere
      ? 'That original payment belongs to another customer, so this reversal cannot be recorded here.'
      : 'The original payment for this reversal was not found for this customer.');
  }
  if (originals.length > 1) throw new Error('More than one payment carries that original payment id, so the reversal cannot be matched safely.');
  const original = originals[0].payment;
  if (isVoidedPayment(original)) throw new Error('That original payment is voided, so it cannot be reversed.');
  if (!(Number(original.amount) > 0) || reversalLinkOf(original)) throw new Error('That original payment is not a live receipt, so it cannot be reversed.');
  if (typeof original.date === 'string' && typeof payment.date === 'string' && payment.date < original.date) {
    throw new Error('A reversal cannot be dated before the original payment.');
  }
  const alreadyReversedCents = entries.reduce((sum, { payment: entry }) => {
    if (canonicalPaymentIdKey(entry.id) === canonicalPaymentIdKey(excludePaymentId)) return sum;
    if (isVoidedPayment(entry)) return sum;
    return reversalLinkOf(entry)?.reversesPaymentId === link.reversesPaymentId
      ? sum + Math.abs(moneyCents(entry.amount)) : sum;
  }, 0);
  if (alreadyReversedCents + Math.abs(moneyCents(payment.amount)) > moneyCents(original.amount)) {
    throw new Error('This reversal is more than the original payment still has unreversed. It may already be reversed.');
  }
}
// Batch 20: once a reversal stands against an original, the
// original is frozen history for delete/correct/void — changing it
// would silently un-net the pair. (Deleting/voiding the REVERSAL
// itself stays allowed: that is how a mistaken reversal is undone,
// and the engine then lets the original stand again.)
function assertPaymentNotReversed(customer, paymentId, verb) {
  const target = canonicalPaymentIdKey(paymentId);
  if (!target) return;
  const reversed = customerPaymentEntries(customer).some(({ payment: entry }) => !isVoidedPayment(entry)
    && canonicalPaymentIdKey(entry.id) !== target
    && reversalLinkOf(entry)?.reversesPaymentId === target);
  if (reversed) throw new Error(`This payment has a reversal recorded, so it cannot be ${verb}. Undo the reversal first.`);
}
function checkCost(value, fieldId = null) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw fieldError('Monthly purchase cost cannot be negative.', fieldId);
  return Math.round(number * 100) / 100;
}
function checkFiberMeters(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error('Fiber wire used cannot be negative.');
  return Math.round(number * 10) / 10;
}
// SISP-24: splitter port is a 1-based PLC port (1:8 or 1:16 box).
function checkSplitterPort(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 16) throw new Error('Splitter port must be between 1 and 16.');
  return number;
}
// SISP-24: optical RX power in dBm (negative; -26.0 dBm is the weak-signal line).
function checkRxDbm(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < -60 || number > 10) throw new Error('Optical RX signal must be between -60 and 10 dBm.');
  return Math.round(number * 10) / 10;
}
// SISP-94: the customer router's remote-admin port (e.g. 8080) — a TCP
// port number or nothing; anything else is a typo, not user data.
function checkAdminPort(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 65535) throw new Error('Router admin port must be between 1 and 65535.');
  return number;
}
// SISP-92: GPS pin coordinates (WGS84 degrees). A pin is a PAIR: both
// empty clears / omits the pin; a lone latitude or longitude is a caller
// bug, never half a location. Coordinates round to 6 decimals (~0.1 m),
// which is all a phone GPS fix can honestly claim.
function checkGpsPair(latValue, lngValue) {
  const latEmpty = latValue === '' || latValue === null || latValue === undefined;
  const lngEmpty = lngValue === '' || lngValue === null || lngValue === undefined;
  if (latEmpty && lngEmpty) return { gpsLat: null, gpsLng: null };
  if (latEmpty !== lngEmpty) throw new Error('GPS pin needs both latitude and longitude.');
  const lat = Number(latValue);
  const lng = Number(lngValue);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('GPS latitude must be between -90 and 90.');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new Error('GPS longitude must be between -180 and 180.');
  return { gpsLat: Math.round(lat * 1e6) / 1e6, gpsLng: Math.round(lng * 1e6) / 1e6 };
}
function checkServiceStatus(value) {
  if (!['active','offline','not-set'].includes(value)) throw new Error('Choose Active, Offline, or Not set for manual service status.');
  return value;
}
// SISP-84: connection type — 'residential' (default) or 'commercial_vip'
// (commercial / plaza SLA tag, see commercial-sla.js). An unknown value
// coerces to 'residential' rather than blocking an unrelated save, so a
// corrupt or legacy value can never lock the profile form.
function checkConnectionType(value) {
  return value === 'commercial_vip' ? 'commercial_vip' : 'residential';
}
// SISP-19: custody ownership — '' (not recorded), ISP-owned returnable,
// or customer-purchased. Anything else is a caller bug, not user data.
function checkCustodyOwnership(value) {
  if (value === '' || value === null || value === undefined) return '';
  if (value !== 'isp-owned' && value !== 'customer-owned') throw new Error('Choose ISP Owned — Returnable, Customer Purchased, or Not recorded for hardware ownership.');
  return value;
}
function checkOptionalDate(value, label = 'Due date', fieldId = null) {
  if (value === '' || value === null || value === undefined) return null;
  const date = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw fieldError(`Enter a valid ${label.toLowerCase()}.`, fieldId);
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw fieldError(`Enter a valid ${label.toLowerCase()}.`, fieldId);
  return date;
}
// QC success card polish (2026-11-29): the manual next-due-date
// override — a strict YYYY-MM-DD calendar date, or '' (no override).
// Non-throwing by design: a junk stored value sanitizes to '' instead
// of blocking an unrelated profile save; the fallback chain only ever
// honours a date strictly after today.
function sanitizeNextDueDateOverride(value) {
  if (value === '' || value === null || value === undefined) return '';
  const date = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return '';
  return date;
}
// Polish #28 Phase E — profile validation (Req 8). These run only on
// a value the save actually changed (see the block after the fields
// literal); a pre-existing value the operator did not touch is never
// re-checked, so legacy records keep saving. Values are stored as
// entered — a check never rewrites the operator's text.
function checkMacAddress(value) {
  const cleaned = String(value ?? '').trim();
  if (!cleaned) return cleaned;
  if (!isFullMacAddress(cleaned)) throw fieldError('MAC address must be 12 hex digits, e.g. AA:BB:CC:DD:EE:FF.', 'macAddressInput', 'prof_mac_invalid');
  return cleaned;
}
function checkStaticIp(value) {
  const cleaned = String(value ?? '').trim();
  if (!cleaned) return cleaned;
  if (!isValidIpv4(cleaned)) throw fieldError('Enter a valid IPv4 address, e.g. 192.168.1.10.', 'staticIpInput', 'prof_ip_invalid');
  return cleaned;
}
function checkPackageSpeed(value) {
  const cleaned = String(value ?? '').trim();
  if (!cleaned) return cleaned;
  // The field is a package LABEL that may carry a speed, not a speed
  // alone: production code writes the catalog labels ("5Mbps / 200GB",
  // "15Mbps Unlimited") through this same function, and the pinned
  // phase3 custom-label test saves "Gold Plan" as a legitimate label.
  // So a value is valid when it carries a usable speed (the design's
  // derivation pattern, or a bare number read as Mbps) or when it is a
  // digit-free custom label. Only a digit-bearing value with no usable
  // speed — or a bare "Mbps" claim with no number — is a typo.
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) return cleaned;
  if (/(\d+(?:\.\d+)?)\s*Mbps/i.test(cleaned)) return cleaned;
  if (!/\d/.test(cleaned) && !/Mbps/i.test(cleaned)) return cleaned;
  throw fieldError('Enter the speed as a number followed by Mbps, e.g. 15 Mbps.', 'packageSpeedInput', 'prof_speed_invalid');
}
function customerOrThrow(state, customerId) {
  const customer = state.customers.find(c => c.id === customerId);
  if (!customer) throw new Error('Customer not found.');
  return customer;
}

export function updateCustomerProfile(state, customerId, values = {}, referenceDate = new Date()) {
  const current = customerOrThrow(state, customerId);
  const valueOrCurrent = key => Object.hasOwn(values, key) ? values[key] : current[key];
  const cleanText = (value, maxLength, label) => {
    const cleaned = String(value ?? '').trim();
    if (cleaned.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
    return cleaned;
  };
  const mohallaRaw = cleanText(valueOrCurrent('mohalla') ?? '', 100, 'Mohalla');
  // SISP-153: seasonal keep-alive triple. When the caller passes any
  // seasonal field, the merged (form-or-current) values must form a
  // complete valid triple or a clear (both window fields empty) — a
  // half-set rule is a form error, never a silently-dropped save.
  // Saves that never touch the seasonal fields keep the sanitized
  // stored triple as-is.
  const seasonalMerged = {
    seasonalRatePKR: valueOrCurrent('seasonalRatePKR'),
    seasonalUntilMonth: valueOrCurrent('seasonalUntilMonth'),
    restorePackageRatePKR: valueOrCurrent('restorePackageRatePKR')
  };
  if (['seasonalRatePKR', 'seasonalUntilMonth', 'restorePackageRatePKR'].some(key => Object.hasOwn(values, key))) {
    const seasonalError = validateSeasonalFields(seasonalMerged);
    if (seasonalError) throw new Error(seasonalError);
  }
  const seasonalFields = sanitizeSeasonalFields(seasonalMerged);
  const fields = {
    mohalla: canonicalMohalla(mohallaRaw)?.stored ?? mohallaRaw,
    zone: cleanText(valueOrCurrent('zone') ?? '', 100, 'Zone'),
    address: cleanText(valueOrCurrent('address') ?? '', 200, 'Address'),
    notes: cleanText(valueOrCurrent('notes') ?? '', 1000, 'Customer notes'),
    phone: cleanText(valueOrCurrent('phone') ?? '', 40, 'Phone number'),
    // SISP-118: optional separate WhatsApp + alternate voice numbers
    // (absent on older records, which read back as empty).
    whatsappPhone: cleanText(valueOrCurrent('whatsappPhone') ?? '', 40, 'WhatsApp number'),
    alternatePhone: cleanText(valueOrCurrent('alternatePhone') ?? '', 40, 'Alternate phone number'),
    cnic: cleanText(valueOrCurrent('cnic') ?? '', 30, 'CNIC'),
    ispProvider: cleanText(valueOrCurrent('ispProvider') ?? '', 100, 'ISP/provider name'),
    serviceStatus: checkServiceStatus(valueOrCurrent('serviceStatus') ?? 'not-set'),
    // SISP-84: connection type (residential / commercial_vip SLA tag).
    connectionType: checkConnectionType(valueOrCurrent('connectionType')),
    packageSpeed: cleanText(valueOrCurrent('packageSpeed') ?? '', 80, 'Package/speed'),
    monthlyPurchaseCost: checkCost(valueOrCurrent('monthlyPurchaseCost'), 'monthlyPurchaseCostInput'),
    monthlySellingAmount: checkPositiveAmount(valueOrCurrent('monthlySellingAmount'), true, 'monthlySellingAmountInput'),
    connectionDate: checkOptionalDate(valueOrCurrent('connectionDate'), 'Connection date', 'connectionDateInput'),
    connectionFee: checkCost(valueOrCurrent('connectionFee'), 'connectionFeeInput'),
    // Written fee vs cash collected (2026-12-20): saved through the
    // same profile path as the fee itself; absent on older records
    // reads back as null, and a save that never touches it keeps it.
    connectionFeeCollected: checkCost(valueOrCurrent('connectionFeeCollected'), 'connectionFeeCollectedInput'),
    // SISP-24: optical splitter assignment + last RX reading (optional;
    // absent on pre-SISP-24 records, which read back as empty / null).
    splitterBoxId: cleanText(valueOrCurrent('splitterBoxId') ?? '', 100, 'Splitter box'),
    splitterPort: checkSplitterPort(valueOrCurrent('splitterPort')),
    oltPonPort: cleanText(valueOrCurrent('oltPonPort') ?? '', 100, 'OLT PON port'),
    lastRxDbm: checkRxDbm(valueOrCurrent('lastRxDbm')),
    // SISP-167: ONU connector polish — 'UPC' | 'APC', else '' (unknown);
    // absent on pre-SISP-167 records, which read back as unknown.
    onuConnectorType: sanitizeOnuConnectorType(valueOrCurrent('onuConnectorType')),
    // SISP-162: WDM converter side — an unknown value coerces to ''
    // (not recorded) rather than blocking an unrelated profile save.
    customerConverterSide: ['A','B'].includes(valueOrCurrent('customerConverterSide')) ? valueOrCurrent('customerConverterSide') : '',
    // SISP-92: GPS pin (pair-validated; passing both empty clears it,
    // omitting both keeps the saved pin via valueOrCurrent).
    ...checkGpsPair(valueOrCurrent('gpsLat'), valueOrCurrent('gpsLng')),
    // SISP-32: pole & landmark directory (optional; absent on older
    // records, which read back as empty).
    poleNumber: cleanText(valueOrCurrent('poleNumber') ?? '', 100, 'Pole / landmark'),
    boxLocationNote: cleanText(valueOrCurrent('boxLocationNote') ?? '', 200, 'Box location note'),
    dropWireCoreColor: cleanText(valueOrCurrent('dropWireCoreColor') ?? '', 100, 'Drop wire color'),
    // SISP-173: installer attribution (optional; feeds the lineman
    // scorecard's per-installer new-connection split).
    installedByLineman: cleanText(valueOrCurrent('installedByLineman') ?? '', 100, 'Installed by lineman'),
    routerModel: cleanText(valueOrCurrent('routerModel') ?? '', 100, 'Router model'),
    routerPrice: checkCost(valueOrCurrent('routerPrice'), 'routerPriceInput'),
    fiberMeters: checkFiberMeters(valueOrCurrent('fiberMeters')),
    // SISP-19: custody fields edited on the profile form. Recovery dates
    // are NOT edited here — they are set only by the mark-recovered action
    // (hardware-custody.js), so a profile save can never fake a recovery.
    routerOwnership: checkCustodyOwnership(valueOrCurrent('routerOwnership')),
    mediaConverterOwnership: checkCustodyOwnership(valueOrCurrent('mediaConverterOwnership')),
    serialNumber: cleanText(valueOrCurrent('serialNumber') ?? '', 100, 'Serial / MAC number'),
    securityDeposit: checkCost(valueOrCurrent('securityDeposit'), 'securityDepositInput'),
    // SISP-143: occupancy + guarantor fields (optional; a junk residence
    // type coerces to not-recorded so it can never block an unrelated
    // profile save; guarantor texts use the house cleanText caps).
    residenceType: sanitizeResidenceType(valueOrCurrent('residenceType')),
    landlordOrGuarantorName: cleanText(String(valueOrCurrent('landlordOrGuarantorName') ?? '').replace(/[\r\n\u2028\u2029]+/g, ' '), 100, 'Landlord / guarantor name'),
    landlordPhone: cleanText(String(valueOrCurrent('landlordPhone') ?? '').replace(/[\r\n\u2028\u2029]+/g, ' '), 40, 'Landlord / guarantor phone'),
    mediaConverterCost: checkCost(valueOrCurrent('mediaConverterCost'), 'mediaConverterCostInput'),
    linemanInstallFee: checkCost(valueOrCurrent('linemanInstallFee'), 'linemanInstallFeeInput'),
    fiberPerMeterRate: checkCost(valueOrCurrent('fiberPerMeterRate'), 'fiberPerMeterRateInput'),
    // Polish #28 Phase D: any further install cost — optional, blank means not recorded.
    otherInstallCost: checkCost(valueOrCurrent('otherInstallCost'), 'otherInstallCostInput'), wireCost: checkCost(valueOrCurrent('wireCost'), 'wireCostInput'), nameUrdu: cleanText(valueOrCurrent('nameUrdu') ?? '', 100, 'Urdu name'),
    // SISP-165: father / reference name + search aliases (finding aids).
    fatherOrReferenceName: cleanText(valueOrCurrent('fatherOrReferenceName') ?? '', 100, 'Father / reference name'),
    searchAliases: sanitizeSearchAliases(valueOrCurrent('searchAliases')),
    pppoeUsername: cleanText(valueOrCurrent('pppoeUsername') ?? '', 100, 'PPPoE username'),
    pppoePassword: cleanText(valueOrCurrent('pppoePassword') ?? '', 100, 'PPPoE password'),
    staticIp: cleanText(valueOrCurrent('staticIp') ?? '', 45, 'Static IP'),
    macAddress: cleanText(valueOrCurrent('macAddress') ?? '', 20, 'MAC address'),
    // SISP-94: router credential vault fields, edited on the profile form.
    wifiSsid: cleanText(valueOrCurrent('wifiSsid') ?? '', 64, 'Wi-Fi SSID'),
    wifiPassword: cleanText(valueOrCurrent('wifiPassword') ?? '', 100, 'Wi-Fi password'),
    routerAdminPort: checkAdminPort(valueOrCurrent('routerAdminPort')),
    routerAdminPassword: cleanText(valueOrCurrent('routerAdminPassword') ?? '', 100, 'Router admin password'),
    expiryDate: checkOptionalDate(valueOrCurrent('expiryDate'), 'Expiry date', 'expiryDateInput'),
    cancellationDate: checkOptionalDate(valueOrCurrent('cancellationDate'), 'Cancellation date', 'cancellationDateInput'),
    // SISP-7: feeder link — whose converter/switch feeds this customer, and
    // which feeder zone (Side 1 to Side 4c) the drop belongs to. An unknown
    // zone value coerces to '' rather than blocking an unrelated save.
    upstreamCustomerId: cleanText(valueOrCurrent('upstreamCustomerId') ?? '', 100, 'Upstream customer'),
    fiberZone: normalizeFiberZone(valueOrCurrent('fiberZone') ?? ''),
    // SISP-133: preferred collection visit window — a non-anytime enum
    // value is stored; 'anytime'/junk clears the key (undefined, which
    // JSON persistence drops), matching the absent-by-default storage.
    preferredVisitWindow: sanitizePreferredVisitWindow(valueOrCurrent('preferredVisitWindow')) ?? undefined,
    // SISP-97: monthly feeder-host bijli credit (PKR) configured on an
    // upstream host house. Sanitized here; the eligibility guard below
    // zeroes it when the house feeds no active downstream home.
    feederHostCreditPKR: sanitizeFeederHostCreditPKR(valueOrCurrent('feederHostCreditPKR')),
    // SISP-76: contact preference edited on the profile form.
    prefersSms: valueOrCurrent('prefersSms') === true,
    // SISP-91: receipt language/channel preferences edited on the same
    // form (optional; unset/corrupt values store as null).
    preferredReceiptLang: sanitizeReceiptLang(valueOrCurrent('preferredReceiptLang')),
    preferredReceiptChannel: sanitizeReceiptChannel(valueOrCurrent('preferredReceiptChannel')),
    paused: valueOrCurrent('paused') === true,
    pauseStartDate: checkOptionalDate(valueOrCurrent('pauseStartDate'), 'Pause start date', 'pauseStartDateInput'),
    autoResumeDate: checkOptionalDate(valueOrCurrent('autoResumeDate'), 'Auto-resume date', 'autoResumeDateInput'),
    // SISP-148: do-not-suspend shield — sanitized, never throws: an
    // invalid date or an unknown reason saves as "no shield" rather
    // than blocking an unrelated profile save. Clearing the form's
    // date/reason therefore clears the shield.
    doNotSuspendUntil: sanitizeDoNotSuspendUntil(valueOrCurrent('doNotSuspendUntil')),
    doNotSuspendReason: sanitizeDoNotSuspendReason(valueOrCurrent('doNotSuspendReason')),
    // QC success card polish (2026-11-29): manual next-due-date
    // override (strict YYYY-MM-DD; '' clears it). Sanitized, never
    // throwing, so a junk value can never block an unrelated save.
    nextDueDateOverride: sanitizeNextDueDateOverride(valueOrCurrent('nextDueDateOverride')),
    // SISP-153: seasonal keep-alive triple (all-or-nothing, computed
    // above; never a package change — no history entry, no schedule edit).
    seasonalRatePKR: seasonalFields.seasonalRatePKR,
    seasonalUntilMonth: seasonalFields.seasonalUntilMonth,
    restorePackageRatePKR: seasonalFields.restorePackageRatePKR,
    // SISP-158: shared-router contributors — an attribution layer only;
    // the sanitizer drops unusable rows, so a profile save never blocks
    // on a half-typed neighbour row and billing never reads this field.
    subContributors: sanitizeSubContributors(valueOrCurrent('subContributors'))
  };
  // Batch23 Due: legacy `customerPhone` alias — present only on
  // older/hand-edited records, so it joins `fields` only when the
  // record or the save actually carries it (new records keep their
  // exact shape). When the number itself is edited (primary or
  // alias explicitly saved to a new non-empty value) both fields
  // land on that same value: the edit updates the one number and
  // no stale alias keeps dialling the old one. An unrelated save
  // that merely re-sends the unchanged primary leaves a differing
  // alias untouched, and clearing the primary never silently
  // deletes the alias number.
  if (Object.hasOwn(current, 'customerPhone') || Object.hasOwn(values, 'customerPhone')) {
    fields.customerPhone = cleanText(valueOrCurrent('customerPhone') ?? '', 40, 'Phone number');
    const phoneEdited = Object.hasOwn(values, 'phone') && fields.phone
      && fields.phone !== String(current.phone ?? '').trim();
    const aliasEdited = Object.hasOwn(values, 'customerPhone') && fields.customerPhone
      && fields.customerPhone !== String(current.customerPhone ?? '').trim();
    if (phoneEdited) fields.customerPhone = fields.phone;
    else if (aliasEdited && !Object.hasOwn(values, 'phone')) fields.phone = fields.customerPhone;
  }
  // SISP-91: a save that SETS an explicit receipt channel rewrites the
  // SISP-76 prefersSms flag from it ('sms' -> true, any other channel
  // -> false), so the stored boolean and the stored channel can never
  // disagree (the ONE mapping in receipt-preferences.js). A save that
  // does not mention the channel leaves prefersSms exactly as edited,
  // so the legacy SISP-76 checkbox path is untouched.
  if (Object.hasOwn(values, 'preferredReceiptChannel') && fields.preferredReceiptChannel) {
    fields.prefersSms = fields.preferredReceiptChannel === 'sms';
  }
  // SISP-74: hard-block a save that newly assigns a PPPoE username or
  // static IP already held by another active customer. Values the record
  // already had (previous === current) are not re-blocked, so legacy
  // duplicates never freeze unrelated edits; MAC / serial duplicates are
  // warnings surfaced by the caller (findIdentityConflicts), never throws.
  assertNoBlockingIdentityConflicts(state.customers, fields, { excludeCustomerId: customerId, previous: current });
  // SISP-7: a feeder link must point at a real customer, never at itself,
  // and never close a cycle back to this customer.
  const feederLinkError = validateUpstreamLink(state.customers, customerId, fields.upstreamCustomerId);
  if (feederLinkError) throw new Error(feederLinkError);
  // SISP-97: a house that feeds no active downstream home can never
  // hold a feeder-host credit. Zero it instead of refusing the save —
  // a downstream link removed on another record must not freeze this
  // house's unrelated profile edits. (Cycle-time eligibility is derived
  // live regardless; this keeps the stored value honest too.)
  if (fields.feederHostCreditPKR > 0 && !isFeederHost(state.customers, current)) {
    fields.feederHostCreditPKR = 0;
  }
  // Polish #28 Phase E — validate-on-change (Req 8): a format check
  // runs only when the incoming value differs from the stored record.
  // A pre-existing invalid value the operator did NOT touch never
  // blocks an unrelated save — garbage MACs and IPs saved before
  // Phase E exist in real records, and the first full save after
  // Phase E (which passes every key) must not hard-block on a field
  // the operator never touched. Per-field save passes a single key,
  // so it validates only that key.
  if (fields.macAddress !== String(current.macAddress ?? '')) checkMacAddress(fields.macAddress);
  if (fields.staticIp !== String(current.staticIp ?? '')) checkStaticIp(fields.staticIp);
  if (fields.packageSpeed !== String(current.packageSpeed ?? '')) checkPackageSpeed(fields.packageSpeed);
  // Date ordering (Req 8): expiry / cancellation must not precede the
  // connection date (same day is valid; ISO dates compare as strings).
  // Only when the later date changed — a save that only moves the
  // connection date (reconnect, install completion) legitimately sets
  // connectionDate=today against a possibly-past stored expiry date,
  // so that direction never trips this check.
  if (fields.expiryDate !== (current.expiryDate ?? null) && fields.expiryDate !== null && fields.connectionDate !== null && fields.expiryDate < fields.connectionDate) {
    throw fieldError('Expiry date cannot be before the connection date.', 'expiryDateInput', 'prof_expiry_before_connection');
  }
  if (fields.cancellationDate !== (current.cancellationDate ?? null) && fields.cancellationDate !== null && fields.connectionDate !== null && fields.cancellationDate < fields.connectionDate) {
    throw fieldError('Cancellation date cannot be before the connection date.', 'cancellationDateInput', 'prof_cancellation_before_connection');
  }
  const pauseError = validatePauseFields(fields);
  if (pauseError) throw new Error(pauseError);
  // Customer rename: only when the caller explicitly passes a name (the
  // profile form — Plan 494 removed the header's separate inline editor,
  // so the form is the one name-edit path). The name is
  // the one field that may never be blanked — every list, bill and receipt
  // is labelled with it.
  if (Object.hasOwn(values, 'name')) {
    const name = cleanText(values.name ?? '', 100, 'Customer name');
    if (!name) throw new Error('Customer name cannot be empty.');
    fields.name = name;
  }
  const previousPrice = current.monthlySellingAmount ?? null;
  const nextPrice = fields.monthlySellingAmount ?? null;
  const priceChanged = (previousPrice === null) !== (nextPrice === null) || (previousPrice !== null && nextPrice !== null && moneyCents(previousPrice) !== moneyCents(nextPrice));
  const packageChanged = String(current.packageSpeed ?? '') !== fields.packageSpeed;
  let packageHistory = Array.isArray(current.packageHistory) ? [...current.packageHistory] : [];
  if (packageChanged || priceChanged) {
    const staffName = cleanText(values.packageChangeStaffName ?? '', 100, 'Staff name');
    const historyEntry = {
      date:dateKey(referenceDate), recordedAt:localDateTimeValue(referenceDate),
      oldPackage:String(current.packageSpeed ?? ''), newPackage:fields.packageSpeed,
      oldMonthlyRate:previousPrice, newMonthlyRate:nextPrice,
      monthlyRecurringPriceDelta:previousPrice === null || nextPrice === null ? null : Number((nextPrice - previousPrice).toFixed(2)),
      staffName
    };
    if (values.proRataAdjustment !== undefined && values.proRataAdjustment !== null) {
      historyEntry.proRataAdjustment = Number(values.proRataAdjustment);
      // SISP-131: the [Round to Rs. 50] audit tag rides the same history
      // entry when the recorded pro-rata credit was rounded at save time.
      // Absent (toggle off, or nothing actually rounded) the entry keeps
      // its exact pre-SISP-131 shape.
      const proRataRounding = sanitizeRoundingTag(values.proRataRounding);
      if (proRataRounding) historyEntry.rounding = proRataRounding;
    }
    if (values.proRatedBillAmount !== undefined && values.proRatedBillAmount !== null) {
      historyEntry.proRatedBillAmount = Number(values.proRatedBillAmount);
    }
    if (values.voucherId !== undefined && values.voucherId !== null) {
      historyEntry.voucherId = String(values.voucherId);
    }
    packageHistory.push(historyEntry);
  }
  let monthlyPriceSchedule = Array.isArray(current.monthlyPriceSchedule) ? [...current.monthlyPriceSchedule] : [];
  if (priceChanged) {
    const currentMonth = monthKey(referenceDate);
    const currentBillExists = (current.bills ?? []).some(bill => bill.month === currentMonth);
    const effectiveMonth = currentBillExists ? nextMonthKey(currentMonth) : currentMonth;
    monthlyPriceSchedule = [...monthlyPriceSchedule.filter(entry => entry.effectiveMonth !== effectiveMonth), { amount:nextPrice, effectiveMonth, recordedAt:localDateTimeValue(referenceDate) }];
  }
  // SISP-8: manual resume finalizes the hold — months inside the hold
  // that never got a bill are recorded as skipped, so the auto-generator
  // never backfills them after resume.
  let pauseSkippedMonths = Array.isArray(current.pauseSkippedMonths) ? [...current.pauseSkippedMonths] : [];
  if (current.paused === true && fields.paused === false) {
    pauseSkippedMonths = pauseSkippedMonthsOnResume(current, monthKey(referenceDate));
  }
  // Uptime tracking: every manual service-status flip is timestamped
  // into the customer's status history (the choke point — the customer
  // card buttons, the profile form and every other editor all pass
  // through here). A save that does not change the status appends
  // nothing, and legacy records without a history start one on their
  // first recorded flip.
  let serviceStatusHistory = sanitizeServiceStatusHistory(current.serviceStatusHistory);
  if (fields.serviceStatus !== (current.serviceStatus ?? 'not-set')) {
    serviceStatusHistory = [...serviceStatusHistory, { status: fields.serviceStatus, at: localDateTimeValue(referenceDate) }]
      .sort((a, b) => a.at.localeCompare(b.at) || a.status.localeCompare(b.status))
      .slice(-SERVICE_STATUS_HISTORY_LIMIT);
  }
  return { ...state, customers: state.customers.map(c => c.id === customerId ? { ...c, ...fields, monthlyPriceSchedule, packageHistory, pauseSkippedMonths, serviceStatusHistory } : c) };
}

function validateIncident(fields) {
  const reportedAt = String(fields.reportedAt ?? '').trim();
  const offlineAt = String(fields.offlineAt ?? '').trim();
  const restoredAt = String(fields.restoredAt ?? '').trim() || null;
  const reportedTime = parseLocalDateTime(reportedAt);
  const offlineTime = parseLocalDateTime(offlineAt);
  const restoredTime = restoredAt === null ? null : parseLocalDateTime(restoredAt);
  if (reportedTime === null) throw new Error('Enter a valid complaint/report date and time.');
  if (offlineTime === null) throw new Error('Enter a valid offline-start date and time.');
  if (restoredAt !== null && restoredTime === null) throw new Error('Enter a valid restored-online date and time.');
  if (restoredTime !== null && (restoredTime < reportedTime || restoredTime < offlineTime)) throw new Error('Restored-online time cannot be earlier than the report or offline-start time.');
  const note = String(fields.note ?? '').trim();
  if (note.length > 2000) throw new Error('Complaint/resolution note must be 2000 characters or fewer.');
  return { reportedAt, offlineAt, restoredAt, note };
}

export function addIncident(state, customerId, fields, recordedAt = new Date()) {
  const customer = customerOrThrow(state, customerId);
  const incident = { id:makeId(), ...validateIncident(fields), createdAt:localDateTimeValue(recordedAt), corrections:[] };
  return { ...state, customers:state.customers.map(c => c.id === customerId ? { ...c, incidents:[...(c.incidents ?? []), incident].sort((a,b) => b.reportedAt.localeCompare(a.reportedAt) || a.id.localeCompare(b.id)) } : c) };
}

export function updateIncident(state, customerId, incidentId, fields, editedAt = new Date()) {
  const customer = customerOrThrow(state, customerId);
  const incident = (customer.incidents ?? []).find(item => item.id === incidentId);
  if (!incident) throw new Error('Complaint/outage record not found.');
  const correction = {
    recordedAt:localDateTimeValue(editedAt),
    previous:{ reportedAt:incident.reportedAt, offlineAt:incident.offlineAt, restoredAt:incident.restoredAt ?? null, note:incident.note ?? '' }
  };
  const updated = { ...incident, ...validateIncident(fields), corrections:[...(incident.corrections ?? []), correction] };
  return { ...state, customers:state.customers.map(c => c.id !== customerId ? c : { ...c, incidents:c.incidents.map(item => item.id === incidentId ? updated : item).sort((a,b) => b.reportedAt.localeCompare(a.reportedAt) || a.id.localeCompare(b.id)) }) };
}

export function deleteIncident(state, customerId, incidentId) {
  const customer = customerOrThrow(state, customerId);
  if (!(customer.incidents ?? []).some(item => item.id === incidentId)) throw new Error('Complaint/outage record not found.');
  return { ...state, customers:state.customers.map(c => c.id !== customerId ? c : { ...c, incidents:c.incidents.filter(item => item.id !== incidentId) }) };
}

export function countCustomerIncidentsLast30Days(state, customerId, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  const cutoff = referenceDate.getTime() - 30 * 24 * 60 * 60 * 1000;
  return (customer.incidents ?? []).filter(incident => {
    const reportedTime = parseLocalDateTime(incident.reportedAt);
    return reportedTime !== null && reportedTime >= cutoff && reportedTime <= referenceDate.getTime();
  }).length;
}

export function saveBillMonth(state, customerId, { month, dueAmount = null, status, dueDate = undefined, packageId = '', clearPackageSnapshot = false, salesTaxCents = undefined, isZeroPriced = false }, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  if (status !== 'pending') throw new Error('Paid status is derived from actual receipts or valid carry-forward credit. Record an actual payment instead of manually marking a bill paid.');
  const selectedPackage = packageId ? createBillPackageSnapshot(packageId) : null;
  if (packageId && !selectedPackage) throw new Error('Choose one of the available monthly packages.');
  const customer = customerOrThrow(state, customerId);
  const existing = dedupedCustomerMonthBills(customer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
  // Polish #11 — sales tax (19.5%) on the bill's package. The
  // effective package is the newly selected one, else the bill's
  // existing snapshot (a package being cleared leaves no package).
  // The caller passes integer cents, or null to clear the tax;
  // omitting the param leaves any recorded tax untouched, so every
  // other saveBillMonth caller keeps exactly its old behaviour. A
  // bill with no package cannot carry tax, and the cents must equal
  // 19.5% of the package price exactly — a mismatch is rejected,
  // never silently stored.
  const effectivePackage = (clearPackageSnapshot && !selectedPackage) ? null : (selectedPackage ?? validateBillPackageSnapshot(existing?.packageSnapshot));
  let nextSalesTaxCents = Number.isInteger(existing?.salesTaxCents) && existing.salesTaxCents > 0 ? existing.salesTaxCents : null;
  if (salesTaxCents !== undefined) {
    if (salesTaxCents === null) {
      nextSalesTaxCents = null;
    } else {
      if (!effectivePackage) throw new Error('A bill with no package cannot carry sales tax.');
      if (!Number.isInteger(salesTaxCents) || salesTaxCents <= 0) throw new Error('Sales tax must be a positive whole-paisa amount.');
      if (salesTaxCents !== salesTaxCentsForPrice(effectivePackage.nominalPrice)) throw new Error('Sales tax does not match 19.5% of the package price.');
      nextSalesTaxCents = salesTaxCents;
    }
  }
  // Clearing the package clears the tax with it, even when the
  // caller did not pass the tax param — a packageless bill cannot
  // carry tax.
  if (clearPackageSnapshot && !selectedPackage) nextSalesTaxCents = null;
  // Sharafat 18: a bill deliberately priced at Rs 0 (free month) is a
  // priced bill, not an unpriced one — but only with the explicit
  // flag AND an exact 0 due AND no package selected (a package drives
  // the price, so the two never combine). Without the flag, 0 still
  // throws below, exactly as before; a flagged null/'' due is still
  // "no amount entered", not a free bill. A Rs 0 bill carries no tax.
  const zeroPriced = isCanonicalFlag(isZeroPriced) && !selectedPackage && canonicalMoneyCents(dueAmount) === 0;
  if (zeroPriced) nextSalesTaxCents = null;
  // The due is the package price plus its tax when a package is newly
  // selected (the caller-owned dueAmount is ignored there, exactly as
  // before); otherwise the dueAmount the caller passes already carries
  // the tax — the bill form sets it to price + tax live when the box
  // is ticked — so nothing is added twice.
  const baseDue = zeroPriced ? 0 : checkPositiveAmount(selectedPackage?.nominalPrice ?? dueAmount, true);
  const due = selectedPackage && nextSalesTaxCents !== null && baseDue !== null
    ? (moneyCents(baseDue) + nextSalesTaxCents) / 100
    : baseDue;
  if (nextSalesTaxCents !== null && due === null) throw new Error('A bill with sales tax needs a package price.');
  if (isArchivedCustomer(customer) && !existing) throw new Error('Archived customers do not receive new bills. Unarchive the customer first.');
  if (!existing && due === null) throw new Error('Enter a bill amount before creating a bill. Unconfigured customers do not receive bills.');
  const requestedDueDate = dueDate === undefined ? undefined : checkOptionalDate(dueDate);
  const savedDueDate = existing ? (requestedDueDate === undefined ? existing.dueDate ?? null : requestedDueDate) : requestedDueDate ?? `${month}-05`;
  const amountHistory = [...(existing?.amountHistory ?? [])];
  const oldAmount = existing?.dueAmount ?? null;
  const amountChanged = existing && ((oldAmount === null) !== (due === null) || (oldAmount !== null && due !== null && moneyCents(oldAmount) !== moneyCents(due)));
  if (amountChanged) amountHistory.push({ changedAt:localDateTimeValue(referenceDate), previousAmount:oldAmount, newAmount:due, source:'manual correction' });
  const bill = existing
    ? { ...existing, dueAmount:due, dueDate:savedDueDate, status, amountHistory, ...(selectedPackage ? { packageSnapshot:selectedPackage } : {}) }
    : { id:makeId(), month, dueAmount:due, dueDate:savedDueDate, status, payments:[], generated:false, priceSnapshot:null, createdAt:localDateTimeValue(referenceDate), amountHistory:[], ...(selectedPackage ? { packageSnapshot:selectedPackage } : {}) };
  // Sharafat 18: the flag rides the bill only while it is a flagged
  // zero bill — re-saving with a positive amount (or unticking the
  // box) clears it, so a stale flag can never mark a priced bill.
  if (zeroPriced) bill.isZeroPriced = true;
  else delete bill.isZeroPriced;
  if (clearPackageSnapshot && !selectedPackage) delete bill.packageSnapshot;
  // Polish #11: the recorded tax rides the bill, rate alongside so
  // history never recomputes; null clears both fields (clearing the
  // package clears the tax with it, since a packageless bill cannot
  // carry tax).
  if (nextSalesTaxCents !== null) {
    bill.salesTaxCents = nextSalesTaxCents;
    bill.salesTaxRateBps = SALES_TAX_RATE_BPS;
  } else {
    delete bill.salesTaxCents;
    delete bill.salesTaxRateBps;
  }
  // Batch31: sirf wohi satar badalti hai jo canonical mahinay ki
  // numainda thi — slash wali shakl aur baqi duplicate satrein
  // record mein rehti hain, doosra canonical bill nahi banta.
  const bills = [...customer.bills.filter(b => b !== existing), bill]
    .sort((a,b) => (canonicalBillMonth(b?.month) ?? String(b?.month ?? '')).localeCompare(canonicalBillMonth(a?.month) ?? String(a?.month ?? '')));
  return { ...state, customers: state.customers.map(c => c.id !== customerId ? c : { ...c, bills }) };
}

// ---------------------------------------------------------------------------
// Auto package follow (owner feature, 2026-10-29): "jab kisi customer ka
// bill pay ho jata hai to usko automatically uska package patch ho jana
// chahiye — kisi bande ne payment ki 2000, to uska package automatically
// 2000 ho jana chahiye, na ke manual baar baar set karna pare." The package
// follows the FEE DECISION for the customer's latest month, month by
// month: when a collect creates-and-settles a month whose bill was not
// priced yet, the fee actually taken for that month becomes the package
// (2,000 collected as the month's fee -> package 2,000; next month the
// fee is taken at 1,000 -> package 1,000 from that month onward, and the
// following month bills 1,000 with no manual change).
//
// The decision line is the bill's state BEFORE the payment (the
// persisted state the operator was looking at — bills auto-price from
// the schedule on app open and on every save, so a priced bill in that
// state is a charge the operator could see):
//  - Month NOT priced yet (no bill, or a bill with no amount): the
//    entered amount IS the month's fee decision, so the package follows
//    the fee taken for the month — every real receipt on that month,
//    net of the SISP-43 ticket-charge portion the allocation engine
//    keeps out of bill money (advance-tagged receipts never count: a
//    prepay is not a fee decision). The month's bill is then priced at
//    exactly that taken fee through saveBillMonth, so the month stands
//    at the taken fee and its receipts settle it — the bill was
//    unpriced or created inside this very recording, so no earlier
//    charge is ever rewritten.
//  - Month ALREADY priced (generated or manually set): the package
//    follows the fee taken for the month ONLY when the payment covers
//    the priced amount in full. A partial payment (cumulative taken
//    fee below the priced amount) is a partial payment (Sharafat 65),
//    never a package decision — user decision 2026-12-04, superseding
//    the 2026-11-12 rule that repriced a priced bill to the taken fee
//    (a 1,000 payment toward a generated 2,000 bill used to leave the
//    bill at 1,000, nothing still due, and move the package to 1,000;
//    now the bill stays 2,000 with 1,000 still due and the package
//    stays 2,000). "Still owed" appears whenever the taken fee is
//    below the priced amount. Previous months' arrears are never
//    touched — only this month's bill is repriced, when it is repriced
//    at all.
// The assignment goes through updateCustomerProfile — the same plan path
// as the profile Edit form, Quick Collect setup and applyCustomerPlan —
// so the change lands in packageHistory with staff attribution and the
// price schedule moves exactly like a manual plan change; bills are then
// generated through the current month by the core generator, whose
// schedule-effective-month rule keeps earlier months untouched. A
// same-amount month is a strict no-op (no history churn). Free
// connections and archived customers never follow. The helper never
// throws: the recorded payment is the truth, and a failed follow must
// not lose a real collection.
export const AUTO_PACKAGE_STAFF_NAME = 'Auto-set from payment';

export function isPricedBill(bill) {
  // Sharafat 18: a flagged zero bill IS priced (at zero) — the
  // auto-reprice guard and the void-restore both treat it as a bill
  // that already carried a price, so a payment on a free month can
  // never reprice it to the taken fee.
  // Batch31 QC/core: priced ki EK canonical pehchan har jagah —
  // due canonicalMoneyCents se parha jata hai, is liye '2,000',
  // '۲۰۰۰' aur fullwidth rakam priced hai; 'abc', '12abc', '1e3',
  // boolean/array/object unpriced hai. Export hai taake doosray
  // slot apni Number(dueAmount) wali naqal na banayein. Asal
  // record kabhi rewrite nahi hota; ye sirf parhna hai.
  if (isZeroPricedBill(bill)) return true;
  const cents = canonicalMoneyCents(bill?.dueAmount);
  return cents !== null && cents > 0;
}

function applicableScheduleAmount(customer, month) {
  const schedule = Array.isArray(customer?.monthlyPriceSchedule) ? customer.monthlyPriceSchedule : [];
  const applicable = schedule
    .map(entry => ({ entry, effectiveMonth: canonicalBillMonth(entry?.effectiveMonth) }))
    .filter(({ effectiveMonth }) => effectiveMonth && effectiveMonth <= month)
    .sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth))
    .at(-1)?.entry;
  const cents = canonicalMoneyCents(applicable?.amount);
  return cents !== null && cents > 0 ? cents / 100 : null;
}

/**
 * The fee actually taken for one month, in cents: every non-voided,
 * non-advance receipt on the month's bill, minus the SISP-43
 * ticket-charge portion of each receipt (ticket money is consumed by
 * the tickets, never bill money — the allocation engine's own split)
 * and minus the SISP-106 boost-charge portion (boost money is consumed
 * by the boost log, never package-fee money, so collecting a boost can
 * never pose as the month's package fee for the auto-package follow).
 */
export function monthFeeTakenCents(customer, month) {
  // Batch31: canonical mahinay ki tamam satrein (slash + dash
  // duplicate) ek hi mahina hain — allocation engine un ki
  // payments milata hai, taken fee bhi wohi gintii hai; exact
  // copy receipt ek dafa.
  const canonicalMonth = canonicalBillMonth(month);
  if (!canonicalMonth) return 0;
  const bills = (Array.isArray(customer?.bills) ? customer.bills : [])
    .filter(b => b && typeof b === 'object' && canonicalBillMonth(b.month) === canonicalMonth);
  if (!bills.length) return 0;
  let takenCents = 0;
  const seenCopies = new Set();
  for (const payment of bills.flatMap(b => b.payments ?? [])) {
    const copyKey = paymentCopyKey(payment);
    if (copyKey) {
      if (seenCopies.has(copyKey)) continue;
      seenCopies.add(copyKey);
    }
    if (!payment || isVoidedPayment(payment) || isAdvancePayment(payment)) continue;
    takenCents += Math.max(0, moneyCents(payment.amount) - paymentTicketChargeCents(payment) - paymentAddonChargeCents(payment) - paymentManualBaqayaCents(payment));

  }
  return takenCents;
}

/**
 * After a payment has been recorded (beforeState -> afterState via the
 * caller's normal addPayment path), move the customer's package to the
 * fee taken for `month` when that payment was the month's fee decision.
 * Returns { nextState, autoPackage } where autoPackage is null when
 * nothing changed, else { fee, packageLabel } for display.
 *
 * The month's bill is repriced so its NET due equals the taken fee
 * when the follow fires (an unpriced month priced at the taken fee,
 * or a full payment at a new fee) — but a partial payment on a
 * priced month is a partial payment (Sharafat 65), never a package
 * decision: user decision 2026-12-04 supersedes the 2026-11-12 rule
 * that repriced a priced bill to the taken fee (a 2,700 payment on a
 * priced 3,000 bill used to leave nothing still due, erase the 300
 * remainder and silently reprice the next month at 2,700). When the
 * cumulative taken fee is less than the month's priced amount, the
 * follow does not fire at all — no package move, no reprice — and
 * the remainder stays due. Intentional downgrades go through the
 * explicit package-change control. The reprice is deliberately
 * narrow: the gross target is the taken fee PLUS the
 * bill's due-reducing credits (concession, referral credit, deposit
 * offset, credit transfer in, bad-debt write-off, feeder-host credit,
 * first-month waived), because the allocation engine subtracts them
 * from dueAmount and pricing the gross at the bare taken fee would
 * subtract the credit twice. (1) it never RAISES a bill that already
 * carried a price before this payment, so an overpayment leaves the
 * bill alone and the excess stays advance credit (late-fee waiver,
 * split overpay, loose change, settlement cascade); an unpriced month
 * has no price to raise and is priced at the taken fee as always.
 * (2) options.repriceBill === false skips the reprice entirely — the
 * batch, group-waterfall, split-tender and speed-counter settlement
 * flows pass it, because they settle existing dues and their partial
 * remainders must stay due. Only this month's bill moves; previous
 * months' arrears are untouched.
 */
export function autoPackageFromPayment(beforeState, afterState, customerId, month, paymentId, referenceDate = new Date(), options = {}) {
  const noChange = { nextState: afterState, autoPackage: null };
  try {
    const beforeCustomer = beforeState?.customers?.find(c => c.id === customerId);
    const customer = afterState?.customers?.find(c => c.id === customerId);
    if (!beforeCustomer || !customer) return noChange;
    if (isArchivedCustomer(customer) || isFreeConnectionCustomer(customer)) return noChange;
    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    const bill = dedupedCustomerMonthBills(customer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
    if (!bill) return noChange;
    // The triggering receipt must be a real, normal payment on this
    // month (advance-tagged money is prepay, never a fee decision).
    const payment = bills.filter(b => canonicalBillMonth(b?.month) === month).flatMap(b => b.payments ?? []).find(p => p.id === paymentId);
    if (!payment || isVoidedPayment(payment) || isAdvancePayment(payment)) return noChange;
    // Only the customer's latest month can move the package — paying an
    // older month late never rewrites today's plan.
    const latestMonth = bills.reduce((max, b) => { const m = canonicalBillMonth(b?.month); return m && m > max ? m : max; }, '');
    if (month !== latestMonth) return noChange;
    // Whether the month was already priced before this payment is
    // recorded for the generation step below and for the partial
    // guard: a priced month follows only when the payment covers
    // its price in full (see the header). User decision 2026-12-04
    // supersedes the 2026-11-12 rule that repriced a priced bill
    // to the taken fee.
    const beforeBill = dedupedCustomerMonthBills(beforeCustomer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
    const wasPriced = Boolean(beforeBill && isPricedBill(beforeBill));
    const takenCents = monthFeeTakenCents(customer, month);
    if (takenCents <= 0) return noChange;
    // A partial payment on a priced month is a partial payment
    // (Sharafat 65), never a package decision: when the cumulative
    // taken fee is less than the month's priced amount, the
    // remainder stays due — no package move, no reprice. The guard
    // compares against the GROSS dueAmount, so a credit-covered
    // settlement (a concession covering the shortfall) never
    // masquerades as a package change. Intentional downgrades go
    // through the explicit package-change control instead.
    if (wasPriced && takenCents < moneyCents(beforeBill.dueAmount)) return noChange;
    // Batch23 QC1: a KNOWN-price missing current month is priced in
    // substance — the schedule/selling price is the charge the
    // operator saw in the payable — so a partial against it is a
    // partial, never a fee decision. Before this the guard read
    // priced bills only: Nov paid, Dec missing at a 1,000 selling
    // amount, a 500 partial repriced December to 500, moved the
    // package to 500 and erased the 500 remainder (and its waada).
    // The bill is priced at the known price so the remainder stands
    // as a real due; the package does not move. Unknown price
    // (helper null) keeps the old fee-decision behaviour exactly.
    if (!wasPriced) {
      const missing = missingCurrentMonthBillDue(beforeCustomer, month, calculatePaymentAllocations(beforeState));
      if (missing?.amountCents > 0 && takenCents < moneyCents(missing.price)) {
        return {
          nextState: saveBillMonth(afterState, customerId, { month, dueAmount: missing.price, status: 'pending' }, referenceDate),
          autoPackage: null
        };
      }
    }
    const selling = Number(customer.monthlySellingAmount);
    const currentFee = Number.isFinite(selling) && selling > 0 ? selling : applicableScheduleAmount(customer, month);
    if (currentFee !== null && moneyCents(currentFee) === takenCents) return noChange;
    const takenFee = takenCents / 100;
    const plan = BILL_PACKAGES.find(p => moneyCents(p.price) === takenCents) ?? null;
    const values = { monthlySellingAmount: takenFee, packageChangeStaffName: AUTO_PACKAGE_STAFF_NAME };
    if (plan) values.packageSpeed = plan.label;
    let next = updateCustomerProfile(afterState, customerId, values, referenceDate);
    // The month stands at the taken fee: price its bill so the NET due
    // (dueAmount plus late/shifting fees, less the audited credits the
    // allocation engine subtracts) equals the taken fee — the bill is
    // counted against the package now in effect, so a payment that
    // sets the package to the amount paid leaves nothing still owed.
    // The gross target is the taken fee PLUS the bill's due-reducing
    // credits (concession, referral credit, deposit offset, credit
    // transfer in, bad-debt write-off, feeder-host credit, first-month
    // waived): the engine subtracts them from dueAmount, so pricing
    // the gross at the bare taken fee would subtract the credit twice
    // and understate the due by exactly the credit (SISP-131: a 250
    // concession on a 3,000 bill paid at 2,750 would read 2,500).
    // A priced month reprices only when the follow fired — which,
    // since the 2026-12-04 partial guard above, means the payment
    // covered the priced amount in full (taken == priced makes the
    // reprice a no-op at the same amount; an unpriced month is
    // priced at the taken fee as always). Two guards keep the
    // reprice honest: (1) it never raises a bill that already
    // carried a price before this payment — an overpayment leaves the
    // bill alone so the excess stays advance credit; an unpriced month
    // has no price to raise. (2) options.repriceBill === false skips
    // it entirely — the batch, group-waterfall, split-tender and
    // speed-counter settlement flows pass it, because they settle
    // existing dues and their partial remainders must stay due. Only
    // this month's bill moves; previous months' arrears are untouched.
    const monthBillCustomer = next.customers.find(c => c.id === customerId);
    const monthBill = monthBillCustomer ? dedupedCustomerMonthBills(monthBillCustomer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null : null;
    const adjustmentCents = ['depositOffsetAmount', 'creditTransferInAmount', 'badDebtWriteOffAmount', 'referralCreditAmount', 'concessionAmount', 'feederHostCreditAmount', 'firstMonthWaivedAmount'].reduce((sum, key) => sum + moneyCents(monthBill?.[key] || 0), 0);
    const targetDueCents = takenCents + adjustmentCents;
    const wouldRaisePricedBill = wasPriced && targetDueCents > moneyCents(monthBill?.dueAmount);
    if (options.repriceBill !== false && monthBill && moneyCents(monthBill.dueAmount) !== targetDueCents && !wouldRaisePricedBill) {
      next = saveBillMonth(next, customerId, { month, dueAmount: targetDueCents / 100, status: 'pending' }, referenceDate);
    }
    // Polish #11: a priced month's follow must not generate bills as
    // a side effect — the package change takes effect from the next
    // month via the price schedule, and the next billing run
    // generates that bill. Generating here would invent a due (e.g.
    // collecting September in October would create October's bill
    // mid-collection and inflate the receipt's payable-remaining).
    if (!wasPriced) next = generateMonthlyBillsThroughCurrentMonth(next, referenceDate);
    // Polish #11: stamp the triggering payment with the whole
    // pre-follow customer record, so an undo can put the profile back
    // exactly — the follow runs through updateCustomerProfile, which
    // normalises the record (default fields, schedule, history) as
    // well as setting the package. The undo paths
    // (reverseCollectedPayment, Quick Collect's executeUndo) restore
    // this snapshot verbatim, guarded by rollbackAutoPackage. The
    // snapshot's bills are NOT restored wholesale — the live bills
    // survive the restore (the undo's own work lives on them) — but
    // the follow month is stamped so the rollback can put that one
    // bill's amount back to the price it carried before the follow
    // (see rollbackAutoPackage); the triggering payment itself is
    // absent from the snapshot, exactly as the undo leaves it.
    const rollbackStamp = {
      customer: JSON.parse(JSON.stringify(beforeCustomer)),
      fee: takenFee,
      month,
    };
    next = { ...next, customers: next.customers.map(c => c.id !== customerId ? c : { ...c, bills: (c.bills ?? []).map(b => b.month !== month ? b : { ...b, payments: (b.payments ?? []).map(p => p.id !== paymentId ? p : { ...p, autoPackageRollback: rollbackStamp }) }) }) };
    return { nextState: next, autoPackage: { fee: takenFee, packageLabel: plan ? plan.label : String(customer.packageSpeed ?? '') } };
  } catch {
    return noChange;
  }
}

// Polish #11: the rollback stamp a package follow leaves on its
// triggering payment (see autoPackageFromPayment). Validated like the
// waada stamp: a malformed stamp reads as no stamp, never a guess.
export function autoPackageRollbackOf(payment) {
  const stamp = payment?.autoPackageRollback;
  if (!stamp || typeof stamp !== 'object') return null;
  if (!stamp.customer || typeof stamp.customer !== 'object') return null;
  if (!Number.isFinite(Number(stamp.fee)) || Number(stamp.fee) <= 0) return null;
  return stamp;
}

// Polish #11: put the pre-follow customer back, verbatim — or null
// when the live package is no longer the follow's result, so a newer
// package change is never clobbered. The snapshot is the whole
// pre-follow record, so normalised fields, schedule and history
// return exactly as they were. One carve-out: the promise
// is the waada system's, not the follow's — undo never restores a
// cleared promise (void does), so the live promise fields survive
// the snapshot restore untouched. Bills likewise survive, except the
// follow month's amount, which returns to the price it carried
// before the follow (the follow prices an unpriced month's bill at
// the taken fee; a priced month's bill is repriced only when the
// payment covered it in full — user decision 2026-12-04) — see below.
export function rollbackAutoPackage(customer, stamp) {
  if (!customer || typeof customer !== 'object' || !stamp) return null;
  const history = Array.isArray(customer.packageHistory) ? customer.packageHistory : [];
  const last = history[history.length - 1];
  const stillFollowed = Number(customer.monthlySellingAmount) === Number(stamp.fee)
    && last && last.staffName === AUTO_PACKAGE_STAFF_NAME && Number(last.newMonthlyRate) === Number(stamp.fee);
  if (!stillFollowed) return null;
  const restored = JSON.parse(JSON.stringify(stamp.customer));
  // Bills are the undo's own work, not the follow's: deletePayment's
  // inverse, the late-fee waiver restoration (with its amountHistory
  // audit trail) and the addon reopening all live on the bill — so
  // the live bill survives the snapshot restore untouched. One
  // carve-out: the follow prices the follow month's bill at the
  // taken fee (an unpriced month) or leaves a priced month's bill
  // standing at its own price (a full payment), so the undo puts
  // that one bill's amount back to the price it carried before the
  // follow — the package rolls back, and the bill must roll back
  // with it, or the customer would owe the repriced amount on the
  // restored package. Only the amount moves: the live bill's
  // payments, waiver restoration and addon reopening survive
  // untouched, and a bill the follow generated (absent from the
  // snapshot) stands. The reprice's amountHistory entry survives as
  // the record that the bill was repriced; it changes no figure.
  restored.bills = JSON.parse(JSON.stringify(customer.bills ?? []));
  const stampMonth = typeof stamp.month === 'string' ? stamp.month : '';
  if (stampMonth) {
    const stampBill = (stamp.customer.bills ?? []).find(b => b.month === stampMonth);
    if (stampBill && isPricedBill(stampBill)) {
      restored.bills = restored.bills.map(b => b.month !== stampMonth ? b : { ...b, dueAmount: stampBill.dueAmount });
    }
  }
  for (const key of ['promiseDate', 'promiseAmount', 'promiseNote']) {
    if (key in customer) restored[key] = customer[key];
    else delete restored[key];
  }
  return restored;
}

// SISP-43: a payment can settle billed field-ticket charges (SISP-12) as
// part of the same cash receipt. The settled lines ride the payment as
// data — `ticketCharges: [{ ticketId, amount }]` — like the SISP-34
// clearedWaada stamp: the ledger records WHAT the cash settled, while
// the ticket side (complaint-tickets.js) owns the charge flags. The
// ticket portion of a payment is NOT bill money: the allocation engine
// never applies it to a bill and never turns it into advance credit, so
// one combined payment can neither clear a bill twice nor manufacture
// prepaid credit out of a repair charge.
const TICKET_CHARGE_ID_RE = /^TKT-\d+$/;
export function sanitizeTicketChargeLines(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('Ticket charge lines must be a list.');
  if (value.length > 20) throw new Error('Too many ticket charge lines on one payment.');
  const seen = new Set();
  const lines = [];
  for (const entry of value) {
    const ticketId = typeof entry?.ticketId === 'string' ? entry.ticketId.trim() : '';
    if (!TICKET_CHARGE_ID_RE.test(ticketId)) throw new Error('A ticket charge line needs a ticket id like TKT-101.');
    if (seen.has(ticketId)) throw new Error(`Ticket charge ${ticketId} is listed twice on one payment.`);
    seen.add(ticketId);
    const amount = Number(entry?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('A ticket charge amount must be greater than zero.');
    lines.push({ ticketId, amount: Math.round(amount * 100) / 100 });
  }
  return lines;
}
/** Stored stamp lines of a payment ([] when absent or unreadable). */
export function ticketChargeLinesOf(payment) {
  try { return sanitizeTicketChargeLines(payment?.ticketCharges); } catch { return []; }
}
/** The ticket-charge portion of a payment, in cents. */
export function paymentTicketChargeCents(payment) {
  return ticketChargeLinesOf(payment).reduce((sum, line) => sum + moneyCents(line.amount), 0);
}

// SISP-106: temporary speed boosts are logged ON THE CUSTOMER record
// (`speedBoosts: [...]`, owned by speed-addon.js). Each boost's add-on
// fee is a one-time charge settled exactly like a SISP-43 ticket charge:
// the settled lines ride the payment as `addonCharges: [{ boostId,
// amount }]`, the allocation engine keeps that portion out of bill
// money and advance credit, and void/undo reopens exactly the boosts
// its stamp settled. The base package price is never touched by a
// boost. Legacy records carry no speedBoosts and load with none.
const BOOST_ID_RE = /^BST-\d+$/;
function validBoostDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
}
/** Load-safe cleanup of a customer's boost log ([] when absent/corrupt). */
export function sanitizeSpeedBoosts(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const boosts = [];
  for (const entry of value) {
    const boostId = typeof entry?.boostId === 'string' ? entry.boostId.trim() : '';
    if (!BOOST_ID_RE.test(boostId) || seen.has(boostId)) continue;
    const boostMbps = Number(entry?.boostMbps);
    const durationDays = Number(entry?.durationDays);
    const addonFeePKR = Number(entry?.addonFeePKR);
    const startDate = validBoostDate(entry?.startDate);
    const expiryDate = validBoostDate(entry?.expiryDate);
    if (!Number.isFinite(boostMbps) || boostMbps <= 0 || boostMbps > 10000) continue;
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) continue;
    if (!Number.isFinite(addonFeePKR) || addonFeePKR <= 0) continue;
    if (!startDate || !expiryDate || expiryDate < startDate) continue;
    seen.add(boostId);
    boosts.push({
      boostId,
      boostMbps: Math.round(boostMbps * 100) / 100,
      durationDays,
      addonFeePKR: Math.round(addonFeePKR * 100) / 100,
      startDate,
      expiryDate,
      chargePaid: entry?.chargePaid === true,
      chargePaidAt: typeof entry?.chargePaidAt === 'string' ? entry.chargePaidAt.slice(0, 40) : '',
      chargePaymentId: typeof entry?.chargePaymentId === 'string' ? entry.chargePaymentId.slice(0, 100) : ''
    });
  }
  return boosts;
}
export function sanitizeAddonChargeLines(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('Boost charge lines must be a list.');
  if (value.length > 20) throw new Error('Too many boost charge lines on one payment.');
  const seen = new Set();
  const lines = [];
  for (const entry of value) {
    const boostId = typeof entry?.boostId === 'string' ? entry.boostId.trim() : '';
    if (!BOOST_ID_RE.test(boostId)) throw new Error('A boost charge line needs a boost id like BST-101.');
    if (seen.has(boostId)) throw new Error(`Boost charge ${boostId} is listed twice on one payment.`);
    seen.add(boostId);
    const amount = Number(entry?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('A boost charge amount must be greater than zero.');
    lines.push({ boostId, amount: Math.round(amount * 100) / 100 });
  }
  return lines;
}
/** Stored boost-charge stamp lines of a payment ([] when absent/unreadable). */
export function addonChargeLinesOf(payment) {
  try { return sanitizeAddonChargeLines(payment?.addonCharges); } catch { return []; }
}
/** The boost-charge portion of a payment, in cents. */
export function paymentAddonChargeCents(payment) {
  return addonChargeLinesOf(payment).reduce((sum, line) => sum + moneyCents(line.amount), 0);
}

// ---------------------------------------------------------------------------
// OWNER FEATURE (2026-10-29, voice note): Manual Loan / Baqaya on the
// customer profile. A manual baqaya entry is a due the owner writes by
// hand for money that does NOT come from a generated bill — pre-app debt
// or an off-book amount from an earlier month ("customer ne is maah ke
// 3,000 bhej diye, pichhle maah ke abhi baqaya hain"). It is deliberately
// NOT a bill: the allocation engine's bill arrears never see it, so a
// real bill's arrears can never be double-counted through it.
//
// Storage: entries ride the customer record (`manualBaqaya`), so they
// travel in JSON backups with the profile and survive the load/backup
// sanitizers. Settlements are NOT stored on the entry — they ride the
// paying receipt as a stamp, `manualBaqayaSettlements: [{ entryId,
// amount }]`, exactly like the SISP-43 ticket-charge stamp and the
// SISP-34 clearedWaada stamp: the ledger records WHAT the cash settled,
// and each entry's remaining amount is DERIVED (entry amount minus the
// stamps of the customer's non-voided payments). Voiding a payment
// (SISP-34) therefore restores the baqaya exactly, with no second store
// to keep in sync, and deleting an undone payment restores it too. The
// stamped portion of a receipt is not bill money: the allocation engine
// never applies it to a bill and never turns it into advance credit.
const MANUAL_BAQAYA_ID_RE = /^MBQ-\d+$/;
const cleanBaqayaNote = (value) => String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 200);

/**
 * OWNER-ADDPEND (2026-11-01): owner adjustments on a manual baqaya
 * entry. When the owner lowers the Additional Pending total in the
 * quick editor, the reduction is NOT an edit of history: it is stamped
 * on the entry as an adjustment ({ amount, date, note, createdAt },
 * rupees) and the remaining derivation subtracts adjustments exactly
 * like settlement stamps — with ONE difference: adjustments are owner
 * decisions, so voiding a payment never restores them (only the
 * payment's settlement stamps unwind on a void). Sanitized leniently
 * like the entries themselves; the field is stored ONLY when non-empty
 * so a legacy entry stays byte-identical.
 */
export function sanitizeManualBaqayaAdjustments(value) {
  if (!Array.isArray(value)) return [];
  const adjustments = [];
  for (const adjustment of value.slice(0, 50)) {
    const amount = Number(adjustment?.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const date = validDateOrNull(adjustment?.date);
    if (!date) continue;
    adjustments.push({
      amount: Math.round(amount * 100) / 100,
      date,
      note: cleanBaqayaNote(adjustment?.note),
      createdAt: typeof adjustment?.createdAt === 'string' && adjustment.createdAt ? adjustment.createdAt : date
    });
  }
  return adjustments;
}

/**
 * Sanitizes the stored entry list of a customer record. Lenient by
 * design (load/backup path): a malformed entry is dropped, never
 * invented and never fatal — a corrupt manual entry must not brick the
 * whole ledger. Amounts are stored in rupees, rounded to cents.
 */
export function sanitizeManualBaqayaEntries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const entries = [];
  for (const entry of value) {
    const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
    if (!MANUAL_BAQAYA_ID_RE.test(id) || seen.has(id)) continue;
    const amount = Number(entry?.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const date = validDateOrNull(entry?.date);
    if (!date) continue;
    seen.add(id);
    const adjustments = sanitizeManualBaqayaAdjustments(entry?.adjustments);
    entries.push({
      id,
      amount: Math.round(amount * 100) / 100,
      date,
      note: cleanBaqayaNote(entry?.note),
      createdAt: typeof entry?.createdAt === 'string' && entry.createdAt ? entry.createdAt : date,
      ...(adjustments.length > 0 ? { adjustments } : {})
    });
  }
  return entries;
}

/**
 * Strict sanitizer for the settlement lines stamped on a payment (the
 * write path — mirrors sanitizeTicketChargeLines): every line names a
 * manual baqaya entry and a positive amount; an entry settles at most
 * once per payment.
 */
export function sanitizeManualBaqayaSettlementLines(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('Manual baqaya settlement lines must be a list.');
  if (value.length > 20) throw new Error('Too many manual baqaya settlement lines on one payment.');
  const seen = new Set();
  const lines = [];
  for (const entry of value) {
    const entryId = typeof entry?.entryId === 'string' ? entry.entryId.trim() : '';
    if (!MANUAL_BAQAYA_ID_RE.test(entryId)) throw new Error('A manual baqaya settlement line needs an entry id like MBQ-101.');
    if (seen.has(entryId)) throw new Error(`Manual baqaya entry ${entryId} is listed twice on one payment.`);
    seen.add(entryId);
    const amount = Number(entry?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('A manual baqaya settlement amount must be greater than zero.');
    lines.push({ entryId, amount: Math.round(amount * 100) / 100 });
  }
  return lines;
}

/** Stored stamp lines of a payment ([] when absent or unreadable). */
export function manualBaqayaSettlementLinesOf(payment) {
  try { return sanitizeManualBaqayaSettlementLines(payment?.manualBaqayaSettlements); } catch { return []; }
}

/** The manual-baqaya portion of a payment, in cents. */
export function paymentManualBaqayaCents(payment) {
  return manualBaqayaSettlementLinesOf(payment).reduce((sum, line) => sum + moneyCents(line.amount), 0);
}

/** Settled cents per entry id, derived from the customer's non-voided payments. */
export function manualBaqayaSettledCentsByEntry(customer) {
  const settled = new Map();
  // Batch 20: a reversed payment's baqaya stamp settles only what
  // its remaining effective amount still covers. The reversal eats
  // the bill portion first (the engine's effective-amount rule), so
  // the stamp shrinks only once the reversal passes the non-baqaya
  // part; a full reversal reopens the baqaya in full.
  const { netting } = reversalNettingForCustomer(customer);
  for (const bill of customer?.bills ?? []) {
    for (const payment of bill?.payments ?? []) {
      if (!payment || isVoidedPayment(payment)) continue;
      const lines = manualBaqayaSettlementLinesOf(payment);
      if (lines.length === 0) continue;
      const baqayaCents = lines.reduce((sum, line) => sum + moneyCents(line.amount), 0);
      const info = netting.get(payment);
      let reductionCents = 0;
      if (info && info.reversedCents > 0) {
        reductionCents = Math.min(baqayaCents, Math.max(0, info.reversedCents - Math.max(0, info.originalCents - baqayaCents)));
      }
      const lineCents = lines.map((line) => moneyCents(line.amount));
      for (let index = lineCents.length - 1; index >= 0 && reductionCents > 0; index--) {
        const cut = Math.min(lineCents[index], reductionCents);
        lineCents[index] -= cut;
        reductionCents -= cut;
      }
      lines.forEach((line, index) => {
        if (lineCents[index] > 0) settled.set(line.entryId, (settled.get(line.entryId) ?? 0) + lineCents[index]);
      });
    }
  }
  return settled;
}

/**
 * The customer's manual baqaya entries with derived settled/remaining
 * amounts, oldest first (entry date, then creation order) — the FIFO
 * order collections settle in. A stamp naming an entry that no longer
 * exists is ignored here (the entry was removed while unsettled stamps
 * cannot exist for it — removal is blocked once settled — so an orphan
 * stamp can only arrive via a hand-edited backup; it stays harmless).
 */
export function manualBaqayaEntriesWithRemaining(customer) {
  const settled = manualBaqayaSettledCentsByEntry(customer);
  return sanitizeManualBaqayaEntries(customer?.manualBaqaya)
    .map((entry) => {
      const settledCents = Math.min(settled.get(entry.id) ?? 0, moneyCents(entry.amount));
      // OWNER-ADDPEND: owner adjustments subtract exactly like settled
      // stamps in the remaining derivation (but, unlike settlements,
      // they are never restored by a payment void — see the adjustment
      // block above). Legacy entries carry no adjustments → 0.
      const adjustedCents = (entry.adjustments ?? []).reduce((sum, adjustment) => sum + moneyCents(adjustment.amount), 0);
      return { ...entry, settledCents, adjustedCents, remainingCents: Math.max(0, moneyCents(entry.amount) - settledCents - adjustedCents) };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
}

/** Total unpaid manual baqaya of a customer, in cents (0 when none). */
export function manualBaqayaOutstandingCents(customer) {
  return manualBaqayaEntriesWithRemaining(customer).reduce((sum, entry) => sum + entry.remainingCents, 0);
}

/** Total unpaid manual baqaya of a customer, in rupees (0 when none). */
export function manualBaqayaOutstanding(customer) {
  return manualBaqayaOutstandingCents(customer) / 100;
}

/**
 * Plans how much of an available cash remainder settles manual baqaya:
 * oldest entry first (FIFO by entry date), part-settling the last entry
 * the money reaches — a Rs 500 payment against a Rs 1,500 baqaya leaves
 * exactly Rs 1,000. Returns stamp lines in rupees + the total in cents.
 */
export function planManualBaqayaSettlement(customer, availableCents) {
  let budget = Math.max(0, Math.round(Number(availableCents) || 0));
  const lines = [];
  let totalCents = 0;
  if (budget > 0) {
    for (const entry of manualBaqayaEntriesWithRemaining(customer)) {
      if (budget <= 0) break;
      if (entry.remainingCents <= 0) continue;
      const appliedCents = Math.min(entry.remainingCents, budget);
      if (appliedCents <= 0) continue;
      lines.push({ entryId: entry.id, amount: appliedCents / 100 });
      totalCents += appliedCents;
      budget -= appliedCents;
    }
  }
  return { lines, totalCents };
}

function nextManualBaqayaId(customer) {
  let highest = 100;
  for (const entry of sanitizeManualBaqayaEntries(customer?.manualBaqaya)) {
    const suffix = Number(entry.id.slice(4));
    if (Number.isSafeInteger(suffix) && suffix > highest) highest = suffix;
  }
  return `MBQ-${highest + 1}`;
}

function cleanManualBaqayaFields(fields, referenceDate) {
  const amount = Number(fields?.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a baqaya amount greater than zero.');
  const date = checkOptionalDate(fields?.date ?? '', 'Baqaya date');
  if (!date) throw new Error('Enter the date this baqaya belongs to.');
  if (date > dateKey(referenceDate)) throw new Error('Baqaya date cannot be in the future.');
  const note = cleanBaqayaNote(fields?.note);
  return { amount: Math.round(amount * 100) / 100, date, note };
}

function replaceCustomer(state, customerId, nextCustomer) {
  return { ...state, customers: state.customers.map(c => c.id !== customerId ? c : nextCustomer) };
}

/**
 * Adds a manual baqaya entry to a customer. Guards (owner rules): a
 * FREE connection never owes anything, and an archived profile is
 * frozen history — both refuse new entries.
 */
export function addManualBaqayaEntry(state, customerId, fields, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  if (customer.archived) throw new Error('Archived customers cannot take a new manual baqaya entry. Unarchive the customer first.');
  if (customer.isFreeConnection === true) throw new Error('Free connections never owe anything — a manual baqaya entry cannot be added.');
  const clean = cleanManualBaqayaFields(fields, referenceDate);
  const entry = { id: nextManualBaqayaId(customer), ...clean, createdAt: localDateTimeValue(referenceDate) };
  const entries = [...sanitizeManualBaqayaEntries(customer.manualBaqaya), entry];
  return replaceCustomer(state, customerId, { ...customer, manualBaqaya: entries });
}

/**
 * Edits a manual baqaya entry. Audit rule (Sharafat 17): a fully
 * unsettled entry can be edited freely; a PARTIALLY settled entry
 * allows note/date changes only — the amount is locked, and an amount
 * change is refused; a fully settled entry cannot be changed at all.
 * The amount comparison is against the STORED amount (in cents), never
 * trusted from the form — the dialog disables the Amount input, but
 * that is UX only. Voiding the settling payment restores the baqaya
 * and the entry unlocks again. Remove keeps the old
 * fully-unsettled-only rule (see removeManualBaqayaEntry).
 */
export function updateManualBaqayaEntry(state, customerId, entryId, fields, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  const entries = manualBaqayaEntriesWithRemaining(customer);
  const existing = entries.find(entry => entry.id === entryId);
  if (!existing) throw new Error('Manual baqaya entry not found.');
  if (existing.settledCents > 0 && existing.remainingCents <= 0) throw new Error('This baqaya entry already has payments against it and cannot be changed. Void the payment first.');
  const clean = cleanManualBaqayaFields(fields, referenceDate);
  if (existing.settledCents > 0 && moneyCents(clean.amount) !== moneyCents(existing.amount)) throw new Error('This baqaya entry already has payments against it — the amount is locked. Void the payment first to change the amount.');
  const nextEntries = sanitizeManualBaqayaEntries(customer.manualBaqaya)
    .map(entry => entry.id === entryId ? { ...entry, ...clean } : entry);
  return autoUnblockCustomerIfSettled(replaceCustomer(state, customerId, { ...customer, manualBaqaya: nextEntries }), customerId, referenceDate);
}

/**
 * OWNER-ADDPEND (2026-11-01): set the customer's TOTAL outstanding
 * manual baqaya to an exact amount — the write path of the Additional
 * Pending quick editor. The editor manages the total, never a single
 * entry, and history is never rewritten:
 *  - Increase: ONE new entry is created for the difference, through
 *    addManualBaqayaEntry itself (same guards, id and date rules).
 *  - Decrease: the difference is stamped as owner adjustments against
 *    the NEWEST open entries first (LIFO), capped at each entry's
 *    remaining — settled portions stay settled, the total can reach 0
 *    but never below it.
 *  - Equal: the SAME state reference is returned (no write at all).
 * Guards mirror addManualBaqayaEntry (FREE / archived refuse). The
 * amount must be finite and >= 0; anything else throws before any
 * state is produced.
 */
export function setManualBaqayaOutstanding(state, customerId, fields, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  if (customer.archived) throw new Error('Archived customers cannot take a new manual baqaya entry. Unarchive the customer first.');
  if (customer.isFreeConnection === true) throw new Error('Free connections never owe anything — a manual baqaya entry cannot be added.');
  const amount = Number(fields?.amount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter an additional pending amount of zero or more.');
  const targetCents = moneyCents(amount);
  const currentCents = manualBaqayaOutstandingCents(customer);
  if (targetCents === currentCents) return autoUnblockCustomerIfSettled(state, customerId, referenceDate);
  const date = fields?.date ? checkOptionalDate(fields.date, 'Additional pending date') : dateKey(referenceDate);
  if (!date) throw new Error('Enter the date this additional pending belongs to.');
  if (date > dateKey(referenceDate)) throw new Error('Additional pending date cannot be in the future.');
  const note = cleanBaqayaNote(fields?.note);
  if (targetCents > currentCents) {
    return addManualBaqayaEntry(state, customerId, { amount: (targetCents - currentCents) / 100, date, note }, referenceDate);
  }
  let reductionLeftCents = currentCents - targetCents;
  const openNewestFirst = manualBaqayaEntriesWithRemaining(customer)
    .filter(entry => entry.remainingCents > 0)
    .reverse();
  const adjustmentsByEntry = new Map();
  for (const entry of openNewestFirst) {
    if (reductionLeftCents <= 0) break;
    const appliedCents = Math.min(entry.remainingCents, reductionLeftCents);
    if (appliedCents <= 0) continue;
    adjustmentsByEntry.set(entry.id, {
      amount: appliedCents / 100,
      date,
      note,
      createdAt: localDateTimeValue(referenceDate)
    });
    reductionLeftCents -= appliedCents;
  }
  const nextEntries = sanitizeManualBaqayaEntries(customer.manualBaqaya).map((entry) => {
    const adjustment = adjustmentsByEntry.get(entry.id);
    if (!adjustment) return entry;
    return { ...entry, adjustments: [...(entry.adjustments ?? []), adjustment] };
  });
  return autoUnblockCustomerIfSettled(
    replaceCustomer(state, customerId, { ...customer, manualBaqaya: nextEntries }),
    customerId, referenceDate
  );
}

/**
 * Due-list block (2026-12-15, owner request): from the due list the
 * operator can mark a customer Temporary Blocked or Unpaid Blocked.
 * The block kind rides the customer record (blockState + blockedAt)
 * and the service goes 'offline' through the same status + history
 * shape the profile editor writes — no parallel status, so every
 * filter keeps working. The due itself is untouched: the customer
 * stays in the due list, badged. Unblock (blockState null) restores
 * 'active' and clears the stamp. Guards mirror the Add Amount path:
 * FREE connections and archived profiles refuse.
 */
export function sanitizeCustomerBlock(customer) {
  const blockState = ['temporary', 'unpaid'].includes(customer?.blockState) ? customer.blockState : null;
  return { blockState, blockedAt: blockState ? validDateOrNull(customer?.blockedAt) : null };
}

export function setCustomerBlockState(state, customerId, blockState, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  if (customer.archived) throw new Error('Archived customers cannot be blocked. Unarchive the customer first.');
  if (customer.isFreeConnection === true) throw new Error('Free connections never owe anything — they cannot be blocked from the due list.');
  if (blockState !== null && !['temporary', 'unpaid'].includes(blockState)) throw new Error('Choose Temporary Blocked, Unpaid Blocked, or Unblock.');
  const serviceStatus = blockState ? 'offline' : 'active';
  let serviceStatusHistory = sanitizeServiceStatusHistory(customer.serviceStatusHistory);
  if (serviceStatus !== (customer.serviceStatus ?? 'not-set')) {
    serviceStatusHistory = [...serviceStatusHistory, { status: serviceStatus, at: localDateTimeValue(referenceDate) }]
      .slice(-SERVICE_STATUS_HISTORY_LIMIT);
  }
  return replaceCustomer(state, customerId, {
    ...customer,
    blockState,
    blockedAt: blockState ? dateKey(referenceDate) : null,
    serviceStatus,
    serviceStatusHistory
  });
}

/**
 * Due-list "Clear All Due" (2026-12-15): zero the customer's whole
 * collectable due — open bill balances PLUS manual baqaya, the exact
 * figure the due card shows — WITHOUT deleting or rewriting history
 * and WITHOUT pretending a payment happened (no cash is recorded, so
 * collection totals never inflate). Each open bill is cleared through
 * the existing audited concession stamp (applyConcessionToBill: the
 * bill amount itself is never rewritten, an amountHistory entry names
 * the clear), raising any existing concession by exactly the bill's
 * remaining balance; the manual baqaya is zeroed through
 * setManualBaqayaOutstanding, whose owner adjustments carry the same
 * note. The caller confirms first, showing the total.
 */
export const CLEAR_ALL_DUE_NOTE = 'Clear all due — owner cleared from due list';
export function clearAllCustomerDue(state, customerId, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  if (customer.archived) throw new Error('Archived customers cannot clear dues from the due list. Unarchive the customer first.');
  if (customer.isFreeConnection === true) throw new Error('Free connections never owe anything — there is no due to clear.');
  const allocations = calculatePaymentAllocations(state);
  let next = state;
  for (const bill of customer.bills ?? []) {
    const summary = allocations.forMonth?.(customerId, bill.month);
    const balanceCents = summary?.balanceDueCents;
    if (!Number.isFinite(balanceCents) || balanceCents <= 0) continue;
    const existingCents = moneyCents(bill.concessionAmount || 0);
    next = applyConcessionToBill(next, customerId, bill.month, {
      amount: (existingCents + balanceCents) / 100,
      reason: CLEAR_ALL_DUE_NOTE
    }, referenceDate);
  }
  next = setManualBaqayaOutstanding(next, customerId, { amount: 0, note: CLEAR_ALL_DUE_NOTE }, referenceDate);
  return autoUnblockCustomerIfSettled(next, customerId, referenceDate);
}

/**
 * Auto-unblock on settlement (2026-12-17, owner request): when a
 * blocked / temporary-blocked customer's whole collectable due —
 * open bill balances PLUS manual baqaya PLUS a missing current-month
 * bill due, the exact figure the due list shows — reaches zero, the
 * block stamp clears and the service returns to 'active' by itself.
 * Partial payment keeps the block. The status history keeps the
 * offline -> active trail (setCustomerBlockState appends it); no
 * payment or concession history is touched. Archived / FREE records
 * are frozen and never auto-unblocked. Every money-in write path
 * that can zero the due routes its result through here: addPayment
 * (Quick Collect, Field Mode, profile, advance/prepay, suspense,
 * inbox, shop — all land there), correctPayment, concessions,
 * first-month waiver, manual-baqaya edits and Clear All Due.
 */
export function customerCollectableOutstandingCents(state, customerId, referenceDate = new Date()) {
  const customer = (state?.customers ?? []).find((entry) => entry.id === customerId);
  if (!customer) return 0;
  const allocations = calculatePaymentAllocations(state);
  let cents = manualBaqayaOutstandingCents(customer);
  // Batch23: duplicate mahina satar par summary ek dafa — warna
  // collectable dugna ho kar auto-unblock rok deta tha.
  for (const { month } of dedupedCustomerMonthBills(customer)) {
    const balanceCents = allocations.forMonth?.(customerId, month)?.balanceDueCents;
    if (Number.isFinite(balanceCents) && balanceCents > 0) cents += balanceCents;
  }
  const missingCurrent = missingCurrentMonthBillDue(customer, dateKey(referenceDate).slice(0, 7), allocations);
  if (missingCurrent?.amountCents > 0) cents += missingCurrent.amountCents;
  return cents;
}

export function autoUnblockCustomerIfSettled(state, customerId, referenceDate = new Date()) {
  const customer = (state?.customers ?? []).find((entry) => entry.id === customerId);
  if (!customer || customer.archived || customer.isFreeConnection === true) return state;
  if (!sanitizeCustomerBlock(customer).blockState) return state;
  if (customerCollectableOutstandingCents(state, customerId, referenceDate) > 0) return state;
  return setCustomerBlockState(state, customerId, null, referenceDate);
}

/** Removes a manual baqaya entry. Sharafat 17: remove keeps the old
 * fully-unsettled-only rule even though edit now allows note/date
 * changes on partially-settled entries. */
export function removeManualBaqayaEntry(state, customerId, entryId) {
  const customer = customerOrThrow(state, customerId);
  const entries = manualBaqayaEntriesWithRemaining(customer);
  const existing = entries.find(entry => entry.id === entryId);
  if (!existing) throw new Error('Manual baqaya entry not found.');
  if (existing.settledCents > 0) throw new Error('This baqaya entry already has payments against it and cannot be removed. Void the payment first.');
  const nextEntries = sanitizeManualBaqayaEntries(customer.manualBaqaya).filter(entry => entry.id !== entryId);
  return autoUnblockCustomerIfSettled(replaceCustomer(state, customerId, { ...customer, manualBaqaya: nextEntries }), customerId);

}

/**
 * Advance payments: money collected BEFORE the bill it belongs to exists
 * (or after the current bill was already settled in full) — e.g. a customer
 * paying next month early. The tag is the ONLY marker: the amount flows
 * through the ordinary allocation engine, whose excess/pending-credit
 * carry-forward turns it into advance credit for the next generated bill.
 * Legacy payments carry no kind and always read as normal payments.
 */
export const ADVANCE_PAYMENT_KIND = 'advance';
export function isAdvancePayment(payment) {
  return payment?.kind === ADVANCE_PAYMENT_KIND;
}

/**
 * Advance month targeting (owner feature, 2026-10-29 — the SISP-61
 * core): an advance payment may carry a targetMonth ('YYYY-MM') — the
 * month the money is FOR, chosen by the operator at record time ("ye
 * 3,000 November ka hai"). The allocation engine RESERVES a targeted
 * credit for its month: it never settles an earlier bill; the first
 * priced bill at or after the target month releases it, it applies
 * there like any credit, and any remainder then flows onward as
 * ordinary credit. Untargeted advances (every legacy record) keep the
 * long-standing FIFO behaviour exactly. This reader is the single
 * sanitization point: only the exact advance kind plus a strictly
 * valid month string reads as a target; anything else (missing,
 * malformed, riding a normal payment) reads as untargeted, so a
 * corrupt value in a backup can never steer money.
 */
export function advancePaymentTargetMonth(payment) {
  if (!isAdvancePayment(payment)) return null;
  return validMonthString(payment?.targetMonth) ? payment.targetMonth : null;
}

/**
 * SISP-61: the multi-month prepay terms a targeted advance may carry —
 * the operator picked 2, 3, 6 or 12 months of coverage at the
 * customer's package rate, paid the gross minus an optional upfront
 * discount in cash, and the customer is credited the FULL gross. The
 * terms ride the payment record (prepayMonths / prepayGross /
 * prepayRate, sanitized by validatePayment) and this reader is the
 * single sanitization point, mirroring advancePaymentTargetMonth: a
 * partial or corrupt triple reads as a plain targeted advance, never
 * as a prepay, so a damaged record can never mint discount coverage.
 * The start month is the payment's targetMonth.
 */
export const PREPAY_MONTH_OPTIONS = Object.freeze([2, 3, 6, 12]);
const prepayMoneyOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : null;
};
export function prepayTermsOf(payment) {
  const startMonth = advancePaymentTargetMonth(payment);
  if (!startMonth) return null;
  const months = Number(payment?.prepayMonths);
  const gross = prepayMoneyOrNull(payment?.prepayGross);
  const rate = prepayMoneyOrNull(payment?.prepayRate);
  if (!PREPAY_MONTH_OPTIONS.includes(months) || gross === null || gross <= 0 || rate === null || rate <= 0) return null;
  return { months, gross, rate, startMonth };
}

export function validatePayment(fields, referenceDate = new Date(), options = {}) {
  const { date, amount, method, paidBy, collectedBy, collectionPlace, collectionMohalla, connection, sameDayCorrection, reversalLink, overpaymentChoice, overpaymentDuesCents, excessCashNote, excessCashDuesCents, largeCashApproval, largeCashThresholdCents, categoryTag, promiseLink, urduNote, crossPayment, discount, discountReason, transactionId, reference, referenceOverrideReason, screenshot, walletVerified, ticketCharges, addonCharges, manualBaqayaSettlements, kind, note, targetMonth, prepayMonths, prepayGross, prepayRate, paidByContributor, senderTitle, senderDigits, lateFeeWaived, waivedAmount, waivedLateFee } = fields || {};

  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10) !== date) throw new Error('Enter a valid payment date.');
  if (date > dateKey(referenceDate)) throw new Error('Payment date cannot be in the future.');
  // Plan 384: the reversal link — the original transaction this
  // payment reverses, the reason, the date, and the operator. A
  // reversing entry is a normal negative entry linked by reference:
  // the link rides the reversing payment itself (the same field the
  // validator keeps), so it needs no store of its own, and the
  // original is never edited or deleted. A link that carries words
  // but fails to normalize is refused loudly (the Plan 383 rule for
  // a note whose day is wrong); a negative amount without a link
  // still throws the existing "greater than zero" error below, so
  // negatives stay fenced to reversals.
  const reversalHasText = reversalLink && typeof reversalLink === 'object'
    && (String(reversalLink.reversesPaymentId ?? '').trim() || String(reversalLink.reason ?? '').trim() || String(reversalLink.date ?? '').trim() || String(reversalLink.operator ?? '').trim());
  const cleanReversalLink = normalizeReversalLink(reversalLink, date);
  if (reversalHasText && !cleanReversalLink) throw new Error('A reversal link needs the original payment and a valid date.');
  const cents = cleanReversalLink ? checkReversalPaymentAmount(amount) : checkPaymentAmount(amount);
  // Plan 386: the overpayment choice — the operator's explicit
  // advance-or-credit choice for the extra over the dues, recorded
  // with the transaction. The validator is given the dues at entry
  // time and keeps the choice only when the amount strictly exceeds
  // them; a choice on a payment that does not exceed the dues stores
  // nothing, and a missing choice stores nothing too. The dues ride
  // along for that check only and are never stored. The choice
  // applies nothing automatically — choosing "advance" creates no
  // advance record and choosing "credit" touches no credit balance.
  // (cents here is the normalized amount in rupees, despite the
  // name — the choice module works in integer cents throughout.)
  const cleanOverpaymentChoice = normalizeOverpaymentChoice(overpaymentChoice, overpaymentDuesCents, Math.round(cents * 100));
  // Plan 395: the excess cash note — the extra over the dues and
  // what it is for in plain words (advance, credit, or change to
  // return), recorded with the transaction. The validator is given
  // the dues at entry time and keeps the note only when the amount
  // strictly exceeds them, with the extra recomputed as amount
  // minus dues; a note on a payment that does not exceed the dues
  // stores nothing, and a missing purpose stores nothing too. The
  // dues ride along for that check only and are never stored. The
  // note applies nothing by itself — it never creates an advance
  // record and never touches any credit balance.
  const cleanExcessCashNote = normalizeExcessCashNote(excessCashNote, excessCashDuesCents, Math.round(cents * 100));
  // Sharafat 80: a correction may keep the payment's OWN stored method
  // even after that name left PAYMENT_METHODS — correctPayment passes
  // it as options.legacyMethod. The exemption is equality-scoped and
  // only a non-empty string counts, so a missing method (undefined /
  // '') still faces the fresh-recording rule below.
  const legacyMethod = options?.legacyMethod;
  const keepsStoredMethod = typeof legacyMethod === 'string' && legacyMethod !== '' && method === legacyMethod;
  if (!PAYMENT_METHODS.includes(method) && !keepsStoredMethod) throw new Error('Choose a valid payment method.');
  // Plan 397: the large-cash approval — the owner's initials or name
  // that approved a cash payment above the operator-set threshold,
  // recorded with the transaction before it posts. The threshold
  // rides along for that check only and is never stored. The gate
  // runs only when the caller passes a threshold (the entry forms
  // always do); a caller that passes none — a correction carrying
  // the approval the payment already has, or a historical path —
  // keeps its behaviour, and a well-formed carried approval is kept
  // by its shape. A cash payment above the threshold with no
  // approval recorded cannot post.
  const cleanLargeCashApproval = normalizeLargeCashApproval(largeCashApproval, { isCash: isCashPaymentMethod(method), amountCents: Math.round(cents * 100), thresholdCents: largeCashThresholdCents });
  if (largeCashThresholdCents !== undefined && largeCashThresholdCents !== null && requiresLargeCashApproval(isCashPaymentMethod(method), Math.round(cents * 100), largeCashThresholdCents) && !cleanLargeCashApproval) throw new Error('Large cash payments need the owner\'s approval recorded.');
  // Plan 398: the category tag — collection, advance, refund,
  // adjustment, or other, in plain words, set at entry and used
  // only for filtering. It tags only: it never changes any amount,
  // type, bill, payment total, method reconciliation, or customer
  // record by itself. Only the four meaningful tags are stored; a
  // payment without one stores nothing extra and reads as 'other'.
  const cleanCategoryTag = normalizeTransactionCategoryTag(categoryTag);

  // Plan 399: the link to the collection promise this payment
  // fulfils rides the payment record — one link joining a
  // transaction to the promise it fulfils (promise reference,
  // transaction reference, date), recorded when the payment is
  // entered. It links only: it never changes any amount, bill,
  // payment total, promise record, or customer record by itself.
  // The date is the payment's own day when the link carries none.
  const cleanPromiseLink = normalizePromisePaymentLink(promiseLink, date);

  const ref = String(transactionId ?? reference ?? '').trim().slice(0, 64);
  const overrideReason = String(referenceOverrideReason ?? '').trim().slice(0, 100);

  if (options.strictDigitalReference || options.enforceDigitalReference) {
    if (isDigitalPaymentMethod(method) && !ref && !overrideReason) {
      throw new Error('Transaction ID / last 6 digits is required for digital payments (or provide an override reason).');
    }
  }

  const payer = String(paidBy ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  if (payer.length > 100) throw new Error('Paid by must be 100 characters or fewer.');
  // Plan 379: the collection note — who collected the payment, where it
  // was taken, and the mohalla where it was collected. The collector
  // name caps at 100 chars (the same cap as the payer name) and the
  // mohalla at 60 (the same cap as the mohalla-change record); the
  // place folds to exactly 'shop' or 'field' and anything else is
  // dropped, never stored raw, so a damaged record can never claim a
  // third place. A payment without a note stays byte-identical to
  // before — no note fields are written.
  const collector = String(collectedBy ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  if (collector.length > 100) throw new Error('Collected by must be 100 characters or fewer.');
  const place = String(collectionPlace ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().toLowerCase();
  const cleanPlace = normalizeCollectionPlace(place);
  const collectionMohallaClean = String(collectionMohalla ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  if (collectionMohallaClean.length > 60) throw new Error('Collection mohalla must be 60 characters or fewer.');
  // Plan 449: the connection a payment was recorded against — the
  // second connection of a two-connection customer, named on the
  // payment so the payment and its receipt say which connection
  // they belong to. Folded to one line and capped at 60, the same
  // cap as the collection mohalla; a payment without one stores
  // nothing extra, so every existing record stays byte-identical.
  const cleanConnection = String(connection ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 60);
  // Plan 383: the same-day correction note — what was wrong, what it
  // should be, who recorded it, and the date — attached to the payment
  // as a note, never rewriting the original entry. The note is
  // refused (loudly, not silently dropped) when it carries words but
  // its date is not the payment's day: a note dated after the
  // transaction day cannot be recorded, and a payment whose date is
  // being moved away from its note's day must have the note cleared
  // first. An empty note is no note at all and reads as absent.
  const correctionHasText = sameDayCorrection && typeof sameDayCorrection === 'object'
    && (String(sameDayCorrection.wrong ?? '').trim() || String(sameDayCorrection.shouldBe ?? '').trim());
  const cleanCorrection = normalizeSameDayCorrectionNote(sameDayCorrection, date);
  if (correctionHasText && !cleanCorrection) throw new Error('A correction note can only be recorded on the day of the payment. Clear the note to change the payment date.');
  let validDiscount = 0;
  if (discount !== undefined && discount !== null && discount !== '') {
    const dNum = Number(discount);
    if (!Number.isFinite(dNum) || dNum < 0) throw new Error('Discount must be a positive number or zero.');
    validDiscount = Math.round(dNum * 100) / 100;
  }
  const cleanReason = String(discountReason ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  if (cleanReason.length > 100) throw new Error('Discount reason must be 100 characters or fewer.');
  // SISP-43: settled ticket-charge lines ride the payment (see above).
  // The settled total can never exceed the cash actually collected.
  // Plan 384: the cap is the amount's magnitude — a reversing entry
  // is a negative amount, so comparing against the signed amount
  // would refuse even a plain reversal with no settled lines at all.
  // For every positive payment the magnitude is the amount itself,
  // so this changes no existing behaviour.
  const ticketChargeLines = sanitizeTicketChargeLines(ticketCharges);
  const ticketChargeTotalCents = ticketChargeLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  if (ticketChargeTotalCents > Math.round(Math.abs(cents) * 100)) throw new Error('Ticket charges on a payment cannot exceed the amount collected.');
  // SISP-106: settled boost-charge lines ride the payment the same way
  // (see above). Ticket + boost portions together can never exceed the
  // cash actually collected.
  const addonChargeLines = sanitizeAddonChargeLines(addonCharges);
  const addonChargeTotalCents = addonChargeLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  // Owner feature (2026-10-29): settled manual baqaya lines ride the
  // payment the same way (see the manual baqaya block above). Together
  // the two non-bill portions can never exceed the cash collected.
  const manualBaqayaLines = sanitizeManualBaqayaSettlementLines(manualBaqayaSettlements);
  const manualBaqayaTotalCents = manualBaqayaLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  if (ticketChargeTotalCents + addonChargeTotalCents + manualBaqayaTotalCents > Math.round(Math.abs(cents) * 100)) throw new Error('Settled charges and baqaya on a payment cannot exceed the amount collected.');

  // Advance tag: only the exact 'advance' kind is kept — any other value
  // (including a missing one, i.e. every legacy payment) stays untagged,
  // so untagged records remain byte-identical to before.
  const cleanNote = String(note ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  if (cleanNote.length > 200) throw new Error('Payment note must be 200 characters or fewer.');
  // Plan 389: the Urdu-script note — one optional note on the
  // transaction, written in Urdu script and shown exactly as
  // written. It rides the payment record itself (the same field the
  // validator keeps), so it needs no store of its own. It is a note
  // only: it never changes any bill, payment total, or customer
  // record by itself, and it changes no receipt format (the Urdu
  // receipt option is Plan 168's, untouched). Folded to one line
  // and capped at 200, the same cap as the generic payment note;
  // a payment without one stores nothing extra.
  const cleanUrduNote = normalizeUrduNote(urduNote);
  // Plan 393: the cross-payment note rides the payment — who paid
  // for this customer's account, and their relationship in plain
  // words. A note with no usable payer name reads as no note, so a
  // normal payment stores nothing extra; the note moves no dues
  // between customers and never changes any bill, payment total,
  // credit transfer, or customer record by itself.
  const cleanCrossPayment = normalizeCrossPaymentNote(crossPayment);
  // SISP-63: sender proof metadata — WHO sent a digital payment (the
  // sender's wallet/account title) and the last 4 digits of the account
  // or mobile it came from, recorded ALONGSIDE the TID (SISP-21) so a
  // wallet payment can be matched to its sender on statements and
  // receipts without opening the proof screenshot. Digital methods only
  // (the isDigitalPaymentMethod set: Easypaisa / JazzCash / NayaPay /
  // Bank / Raast …); on any other method the fields are dropped, never
  // stored, so cash records stay byte-identical to before. The digits
  // are normalized to digits-only and only the last 4 survive — a full
  // account number typed by mistake is never persisted whole.
  const cleanSenderTitle = String(senderTitle ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  if (cleanSenderTitle.length > 100) throw new Error('Sender name must be 100 characters or fewer.');
  const cleanSenderDigits = String(senderDigits ?? '').replace(/\D/g, '').slice(-4);
  const digitalSender = isDigitalPaymentMethod(method);
  // SISP-61: multi-month prepay terms ride the payment record ONLY on a
  // targeted advance (the recordPrepay path) and only as a complete,
  // sane triple — months from the fixed 2/3/6/12 picker, the gross
  // coverage and the package rate it was quoted from. Anything partial
  // or malformed is dropped whole, never stored raw, so a plain
  // targeted advance stays byte-identical to before. The allocation
  // engine reads these terms (see prepayTermsOf) to convert the
  // payment's upfront discount into reserved advance coverage.
  const prepayTerms = kind === ADVANCE_PAYMENT_KIND && validMonthString(targetMonth)
    && PREPAY_MONTH_OPTIONS.includes(Number(prepayMonths))
    && prepayMoneyOrNull(prepayGross) !== null && prepayMoneyOrNull(prepayGross) > 0
    && prepayMoneyOrNull(prepayRate) !== null && prepayMoneyOrNull(prepayRate) > 0
    ? { prepayMonths: Number(prepayMonths), prepayGross: prepayMoneyOrNull(prepayGross), prepayRate: prepayMoneyOrNull(prepayRate) }
    : null;
  // SISP-158: the shared-router contributor stamp — a { id, name }
  // SNAPSHOT of who actually handed over this payment, written by the
  // recorder at record time. Shape-checked here and dropped whole when
  // malformed (never stored raw, never thrown), so untagged payments
  // stay byte-identical to before and later contributor edits/removals
  // can never rewrite this payment's attribution.
  const contributorStamp = sanitizePaidByContributorStamp(paidByContributor);
  // SISP-101: a late-fee waiver rides the payment that earned it — the
  // audit pair (lateFeeWaived + waivedAmount) plus the reversal stamp of
  // the bill's pre-waiver fee fields (waivedLateFee), sanitized by
  // late-fee-waiver.js. Kept ONLY as a complete, sane triple: anything
  // partial or malformed is dropped whole, never stored raw, so an
  // ordinary payment stays byte-identical to before and a damaged
  // record can never mint a fee restoration. The reader
  // (lateFeeWaiverOf) applies the same rule everywhere else.
  const waiverStamp = lateFeeWaived === true ? sanitizeWaivedLateFeeStamp(waivedLateFee) : null;
  const waiverAmount = lateFeeWaived === true ? prepayMoneyOrNull(waivedAmount) : null;
  const lateFeeWaiverTerms = waiverStamp && waiverAmount !== null && waiverAmount > 0
    ? { lateFeeWaived: true, waivedAmount: waiverAmount, waivedLateFee: waiverStamp }
    : null;
  return {
    date,
    amount: cents,
    method,
    ...(kind === ADVANCE_PAYMENT_KIND ? { kind: ADVANCE_PAYMENT_KIND } : {}),
    // Advance month target: kept only on an advance payment and only
    // as a strictly valid 'YYYY-MM' (the same rule as every other
    // month field) — anything else is dropped, never stored raw, so
    // untargeted records stay byte-identical to before.
    ...(kind === ADVANCE_PAYMENT_KIND && validMonthString(targetMonth) ? { targetMonth } : {}),
    ...(prepayTerms ?? {}),
    ...(lateFeeWaiverTerms ?? {}),
    ...(cleanNote ? { note: cleanNote } : {}),
    ...(cleanUrduNote ? { urduNote: cleanUrduNote } : {}),
    ...(cleanCrossPayment ? { crossPayment: cleanCrossPayment } : {}),
    ...(ticketChargeLines.length > 0 ? { ticketCharges: ticketChargeLines } : {}),
    ...(addonChargeLines.length > 0 ? { addonCharges: addonChargeLines } : {}),
    ...(manualBaqayaLines.length > 0 ? { manualBaqayaSettlements: manualBaqayaLines } : {}),

    ...(payer ? { paidBy:payer } : {}),
    ...(collector ? { collectedBy: collector } : {}),
    ...(cleanPlace ? { collectionPlace: cleanPlace } : {}),
    ...(collectionMohallaClean ? { collectionMohalla: collectionMohallaClean } : {}),
    ...(cleanConnection ? { connection: cleanConnection } : {}),
    ...(cleanCorrection ? { sameDayCorrection: cleanCorrection } : {}),
    ...(cleanReversalLink ? { reversalLink: cleanReversalLink } : {}),
    ...(cleanOverpaymentChoice ? { overpaymentChoice: cleanOverpaymentChoice } : {}),
    ...(cleanExcessCashNote ? { excessCashNote: cleanExcessCashNote } : {}),
    ...(cleanLargeCashApproval ? { largeCashApproval: cleanLargeCashApproval } : {}),
    ...(cleanCategoryTag ? { categoryTag: cleanCategoryTag } : {}),
    ...(cleanPromiseLink ? { promiseLink: cleanPromiseLink } : {}),
    ...(contributorStamp ? { paidByContributor: contributorStamp } : {}),
    ...(validDiscount > 0 ? { discount: validDiscount } : {}),
    ...(cleanReason ? { discountReason: cleanReason } : {}),
    ...(ref ? { transactionId: ref, reference: ref } : {}),
    ...(digitalSender && cleanSenderTitle ? { senderTitle: cleanSenderTitle } : {}),
    ...(digitalSender && cleanSenderDigits ? { senderDigits: cleanSenderDigits } : {}),
    ...(overrideReason ? { referenceOverrideReason: overrideReason } : {}),
    // SISP-21: wallet statement verification rides the payment record. Only
    // an explicit true is kept; anything else reads as "Pending Screenshot
    // Verification" and is never treated as verified.
    ...(walletVerified === true ? { walletVerified: true } : {}),
    ...(screenshot && typeof screenshot === 'string' && screenshot.startsWith('data:image/') ? { screenshot: screenshot.slice(0, 350000) } : {})
  };
}

/**
 * SISP-63: sender proof metadata readers — the single sanitization
 * point for display. validatePayment already cleans these fields on
 * write; the readers re-apply the same rules defensively so a legacy
 * or hand-edited record can never leak a newline, a >100-char title,
 * or more than the last 4 sender digits into a statement or receipt.
 */
export function paymentSenderTitle(payment) {
  return String(payment?.senderTitle ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 100);
}
export function paymentSenderDigits(payment) {
  return String(payment?.senderDigits ?? '').replace(/\D/g, '').slice(-4);
}
/** Display label (Chief 2027-01-01): the last 4 digits are written
 * in plain words — "Hamza · Account last 4 digit: 3310", "Hamza",
 * "Account last 4 digit: 3310", or '' when absent. The old code-like
 * "(…3310)" form confused customers, so it is gone everywhere this
 * label is printed. */
export function paymentSenderLabel(payment) {
  const title = paymentSenderTitle(payment);
  const digits = paymentSenderDigits(payment);
  if (title && digits) return `${title} · Account last 4 digit: ${digits}`;
  return title || (digits ? `Account last 4 digit: ${digits}` : '');
}

export function findDuplicatePaymentReference(state, transactionId, excludePaymentId = null) {
  if (!state || !Array.isArray(state.customers)) return null;
  // SISP-21: one normalization rule, shared with wallet-reconciliation.js —
  // separators, whitespace and case are ignored, so a re-typed screenshot TID still matches.
  const cleanRef = normalizeTid(transactionId);
  if (!cleanRef) return null;

  for (const customer of state.customers) {
    for (const bill of (customer.bills ?? [])) {
      for (const payment of (bill.payments ?? [])) {
        if (excludePaymentId && payment.id === excludePaymentId) continue;
        // CP-01: a voided payment is history, not live money — its TID
        // must not block re-recording the real transfer. This mirrors
        // wallet-reconciliation.js findPaymentsByTid (which already
        // skips voided payments), the allocation engine, and the
        // 5-minute double-tap guard, all of which ignore voided rows.
        if (isVoidedPayment(payment)) continue;
        const pRef = normalizeTid(payment.transactionId ?? payment.reference ?? '');
        if (pRef && pRef === cleanRef) {
          return {
            customerNumber: customer.customerNumber,
            customerName: customer.name,
            customerId: customer.id,
            billMonth: bill.month,
            month: bill.month,
            paymentDate: payment.date,
            date: payment.date,
            amount: payment.amount,
            method: payment.method,
            transactionId: payment.transactionId || payment.reference,
            paymentId: payment.id
          };
        }
      }
    }
  }
  return null;
}

// Sharafat 38: the shared method bucketer. Both method-total helpers feed it
// the payments they own — payment-date-filtered for the month helper,
// bill-based for the rows helper — so the exact-key bucket map exists in
// exactly one place and can never drift apart again.
// SISP-34: voided payments are not receipts anymore — they never count
// toward method/cash/digital collection totals.
function totalsFromPayments(payments) {
  let total = 0;
  let cashTotal = 0;
  let digitalTotal = 0;
  const byMethod = {};

  for (const payment of (payments ?? [])) {
    if (isVoidedPayment(payment)) continue;
    const amt = Number(payment.amount) || 0;
    const method = String(payment.method || 'Cash').trim();
    total += amt;
    if (isDigitalPaymentMethod(method)) {
      digitalTotal += amt;
    } else {
      cashTotal += amt;
    }
    if (!byMethod[method]) {
      byMethod[method] = { amount: 0, count: 0, isDigital: isDigitalPaymentMethod(method) };
    }
    byMethod[method].amount += amt;
    // Batch 20: a reversal nets the method total on its own date
    // but is not a new receipt — counts are positive entries only.
    if (amt > 0) byMethod[method].count += 1;
  }

  return {
    total,
    cashTotal,
    digitalTotal,
    Cash: byMethod['Cash']?.amount ?? 0,
    JazzCash: byMethod['JazzCash']?.amount ?? 0,
    Easypaisa: byMethod['Easypaisa']?.amount ?? 0,
    Raast: byMethod['Raast']?.amount ?? 0,
    Bank: (byMethod['Bank']?.amount ?? 0) + (byMethod['Bank Transfer']?.amount ?? 0),
    other: Object.entries(byMethod)
      .filter(([m]) => !['Cash', 'JazzCash', 'Easypaisa', 'Raast', 'Bank', 'Bank Transfer'].includes(m))
      .reduce((s, [, v]) => s + v.amount, 0),
    byMethod
  };
}

export function calculateMethodCollectionTotals(state, month = null) {
  if (!state || !Array.isArray(state.customers)) return { total: 0, cashTotal: 0, digitalTotal: 0, byMethod: {} };
  const payments = [];
  for (const customer of state.customers) {
    for (const bill of (customer.bills ?? [])) {
      if (month && bill.month !== month) continue;
      for (const payment of (bill.payments ?? [])) {
        if (month && typeof payment.date === 'string' && payment.date.slice(0, 7) !== month) continue;
        payments.push(payment);
      }
    }
  }
  return totalsFromPayments(payments);
}

// Sharafat 38: method totals for the monthly report's FILTERED rows. Each
// row's bill payments are summed by method, bill-based like recordedAmount
// (the summary bar's Collected figure) — so the chips sum to Collected on
// any filter, including cross-month and dateless payments, which the
// payment-date-based month helper would miss. A row with no bill for its
// month sums 0, exactly like recordedAmount(undefined) — never a crash.
// creditApplied is not cash: only raw payments are bucketed.
export function calculateMethodTotalsForRows(rows, state) {
  if (!Array.isArray(rows) || rows.length === 0) return totalsFromPayments([]);
  const byId = new Map((state?.customers ?? []).map((customer) => [customer.id, customer]));
  const payments = [];
  for (const row of rows) {
    const bill = byId.get(row?.customerId)?.bills?.find((item) => item.month === row.month);
    if (bill) payments.push(...(bill.payments ?? []));
  }
  return totalsFromPayments(payments);
}

/**
 * A discount waives part of a bill, so it can never exceed what is still
 * owed on that bill — the rule qa-discounts-late-fee.js already states
 * ("Discount cannot exceed remaining payable amount") but production never
 * enforced: validatePayment has no bill context, so a Rs 5,000 discount
 * could be stored against a Rs 1,000 bill, inflating concession reports
 * while the allocation engine silently applied only part of it.
 * The cap is the bill's allocation balance, which already accounts for
 * earlier receipts, their discounts and credit carried in from prior
 * months. For corrections, the payment being corrected is excluded first.
 */
function assertDiscountWithinRemainingPayable(state, customerId, month, discount, excludePaymentId = null, options = {}) {
  const discountCents = moneyCents(discount || 0);
  if (discountCents <= 0) return;
  // SISP-61: a prepay's upfront discount is never measured against the
  // bill the receipt happens to be attached to — it is not a discount
  // ON that bill at all. The allocation engine converts it into
  // reserved advance coverage (see calculatePaymentAllocations), so
  // the only cap that applies is the recorder's own discount < gross.
  if (options.prepayCoverage === true) return;
  let scopedState = state;
  if (excludePaymentId) {
    scopedState = { ...state, customers: state.customers.map(c => c.id !== customerId ? c : { ...c, bills: c.bills.map(b => b.month !== month ? b : { ...b, payments: (b.payments ?? []).filter(p => p.id !== excludePaymentId) }) }) };
  }
  const summary = calculatePaymentAllocations(scopedState).forMonth(customerId, month);
  if (!summary || summary.balanceDueCents === null || summary.balanceDueCents === undefined) {
    throw new Error(`A discount needs a priced bill: set the bill amount for ${month} before recording a discount.`);
  }
  if (discountCents > summary.balanceDueCents) {
    throw new Error(`Discount cannot exceed remaining payable amount (${formatPKR(moneyValue(summary.balanceDueCents))}).`);
  }
}

export function addPayment(state, customerId, month, fields, referenceDate = new Date(), options = {}) {
  checkMonth(month, referenceDate);
  // Plan 36: a caller may pass its cycle records (options.cycleChoices)
  // so bills raised by this choke point honour them too; without them
  // the shared 5th default applies exactly as before.
  state = generateMonthlyBillsThroughCurrentMonth(state, referenceDate, Array.isArray(options?.cycleChoices) ? options.cycleChoices : []);
  // SISP-146: every payment recorded through this choke point (Quick
  // Collect, Field Mode, profile forms, advance/prepay, suspense claim,
  // inbox — all of them land here) is stamped with the instant it was
  // logged. Payments created before SISP-146 carry no stamp and can
  // never trigger the duplicate guard; the billing `date` is never used
  // as a stand-in for the logged time.
  // SISP-161 (merge-time alias): the backdated-chips phase needs the
  // same honest audit trail — payment.date is the day the money was
  // received, the stamp is the day it was typed in. That stamp already
  // exists as SISP-146's recordedAt, so 161 deliberately adds NO second
  // entry-time field (its own build stamped a separate enteredAt in the
  // same construction): its pins target recordedAt, and the SISP-146
  // carry-over in correctPayment below is what keeps the original entry
  // moment verbatim across corrections.
  // QC receipt numbering: every payment recorded through this choke
  // point (Quick Collect, Field Mode, profile forms, advance/prepay,
  // suspense claim, inbox — all of them land here) gets the next number
  // of the one global receipt sequence (1, 2, 3, ...). The number is a
  // NEW field — the stored RCPT-/REC- numbers are untouched, and a
  // caller-passed receiptSequence is stripped by validatePayment above,
  // so it can never be honoured. The state field is bumped here and
  // rides the returned state (nextState spreads it below); the
  // never-rewind floor (highest assigned + 1) heals a lost bump.
  const receiptSequence = nextReceiptSequence(state);
  const payment = { id: makeId(), ...validatePayment(fields, referenceDate, options), recordedAt: paymentRecordedAtStamp(referenceDate), receiptSequence };
  state = { ...state, receiptSequenceNext: receiptSequence + 1 };
  const customer = customerOrThrow(state, customerId);
  // Batch 20: a reversal must name a live same-customer original
  // and stay within what that original still has unreversed.
  assertReversalRecordable(state, customer, payment);
  const existing = dedupedCustomerMonthBills(customer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
  if (isArchivedCustomer(customer) && !existing) throw new Error('Archived customers cannot receive a new monthly bill. Unarchive the customer first.');
  assertDiscountWithinRemainingPayable(state, customerId, month, payment.discount, null, { prepayCoverage: prepayTermsOf(payment) !== null });
  const bill = existing ? { ...existing, payments: [...(existing.payments ?? []), payment] } : { id: makeId(), month, dueAmount: null, status: 'pending', payments: [payment] };
  // Batch31: adaigi canonical mahinay ki mojooda satar par lagti
  // hai (slash shakl barqarar), doosra canonical bill nahi banta.
  const nextState = { ...state, customers: state.customers.map(c => c.id !== customerId ? c : { ...c, bills: existing ? c.bills.map(b => b === existing ? bill : b) : [...c.bills, bill].sort((a,b) => (canonicalBillMonth(b?.month) ?? String(b?.month ?? '')).localeCompare(canonicalBillMonth(a?.month) ?? String(a?.month ?? ''))) }) };
  // QC success card polish (2026-11-29): recording a payment ends a
  // manual next-due-date override — the override was for one cycle
  // only, so the customer's next payment drops it and the auto
  // fallback applies again. Dropping the key (not '') keeps the
  // stored record exactly as if no override had ever been set.
  const clearNextDueDateOverride = (s) => {
    const target = s.customers.find(c => c.id === customerId);
    if (!target || target.nextDueDateOverride === undefined) return s;
    const { nextDueDateOverride: _dropped, ...rest } = target;
    return { ...s, customers: s.customers.map(c => c.id !== customerId ? c : rest) };
  };
  // SISP-3: recording a FULL payment of the customer's pending balance
  // automatically clears the Waada promise. Outstanding is the allocation
  // balance across all priced bills (unpriced bills carry no due yet, so a
  // customer with no priced bill at all keeps the promise).
  // Batch 20 side-effect fence: recording a REVERSAL is money going
  // back, not a collection — it must never auto-clear/stamp a waada,
  // drop the next-due-date override, or auto-unblock the customer,
  // even when the (now reopened) balance arithmetic would otherwise
  // look settled through other credit. The pair-netting engine
  // reopens the dues; the promise/override/block state is untouched.
  if (payment.reversalLink) return nextState;
  const updated = nextState.customers.find(c => c.id === customerId);
  if (updated && typeof updated.promiseDate === 'string' && updated.promiseDate.trim() !== '') {
    const allocations = calculatePaymentAllocations(nextState);
    let pricedBillSeen = false;
    const outstandingCents = (updated.bills ?? []).reduce((sum, b) => {
      const summary = allocations.forMonth(customerId, b.month);
      if (summary && summary.balanceDueCents !== null && summary.balanceDueCents !== undefined) {
        pricedBillSeen = true;
        return sum + summary.balanceDueCents;
      }
      return sum;
    }, 0);
    if (pricedBillSeen && outstandingCents <= 0) {
      const cleared = { ...updated };
      // SISP-34: stamp the cleared promise onto the payment that cleared
      // it, so voiding that payment later can restore exactly this
      // promise (and nothing else). The stamp is data, not behavior.
      const stamp = {
        promiseDate: updated.promiseDate,
        promiseAmount: updated.promiseAmount ?? null,
        promiseNote: updated.promiseNote ?? ''
      };
      delete cleared.promiseDate;
      delete cleared.promiseAmount;
      delete cleared.promiseNote;
      cleared.bills = (cleared.bills ?? []).map(b => b.month !== month ? b : {
        ...b,
        payments: (b.payments ?? []).map(p => p.id === payment.id ? { ...p, clearedWaada: stamp } : p)
      });
      return autoUnblockCustomerIfSettled(clearNextDueDateOverride({ ...nextState, customers: nextState.customers.map(c => c.id !== customerId ? c : cleared) }), customerId, referenceDate);
    }
  }
  return autoUnblockCustomerIfSettled(clearNextDueDateOverride(nextState), customerId, referenceDate);
}

/**
 * Shop-settled amount on a payment, mirroring shop-settlement.js
 * settledAmountOf (kept local: shop-settlement.js imports nothing from
 * core.js, and this is the same house mirror payment-void-audit.js keeps).
 */
function shopSettledAmountOf(payment) {
  if (!payment || typeof payment !== 'object') return 0;
  const explicit = Number(payment.shopSettledAmount);
  if (Number.isFinite(explicit) && explicit > 0) return Math.min(explicit, Number(payment.amount) || 0);
  if (payment.shopSettled) return Number(payment.amount) || 0;
  return 0;
}

export function correctPayment(state, customerId, month, paymentId, fields, referenceDate = new Date(), options = {}) {
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  const existingPayment = bill?.payments.find(p => p.id === paymentId);
  if (!existingPayment) throw new Error('Payment not found.');
  // SISP-34: a voided receipt is frozen history — correcting it would
  // silently drop the voided flag and un-void it.
  if (isVoidedPayment(existingPayment)) throw new Error('Cannot correct a voided payment. Voided receipts are kept as history.');
  // Batch 20: an original with a standing reversal is frozen.
  assertPaymentNotReversed(customer, paymentId, 'corrected');
  // SISP-156: a receipt whose cash was already handed over from a shop
  // (any settled amount, even partial) cannot change channel — the
  // settlement record's allocations name the old channel's receipts, so
  // moving the receipt would rewrite handed-over cash. Same lock (and
  // remedy) as voidPayment's: reverse the shop handover first. Other
  // corrections (date, amount, ...) on a settled receipt stay allowed.
  const channelChange = fields && fields.method !== undefined && fields.method !== existingPayment.method;
  if (channelChange && shopSettledAmountOf(existingPayment) > 0) {
    throw new Error('This receipt was already handed over from the shop, so its channel cannot be changed. Reverse the shop handover first.');
  }
  const mergedFields = {
    ...fields,
    discount: fields.discount !== undefined ? fields.discount : existingPayment.discount,
    discountReason: fields.discountReason !== undefined ? fields.discountReason : existingPayment.discountReason,
    // Advance month targeting: the correction form carries no kind or
    // target field, so a correction must never silently strip an
    // advance payment's tag or its month target (the walletVerified
    // carry-over rule below, applied to the advance fields).
    kind: fields.kind !== undefined ? fields.kind : existingPayment.kind,
    targetMonth: fields.targetMonth !== undefined ? fields.targetMonth : existingPayment.targetMonth,
    // SISP-61: the correction form carries no prepay fields either —
    // correcting a prepay receipt must never silently strip its terms
    // (same carry-over rule as kind/targetMonth above).
    prepayMonths: fields.prepayMonths !== undefined ? fields.prepayMonths : existingPayment.prepayMonths,
    prepayGross: fields.prepayGross !== undefined ? fields.prepayGross : existingPayment.prepayGross,
    prepayRate: fields.prepayRate !== undefined ? fields.prepayRate : existingPayment.prepayRate,
    // SISP-101: the correction form carries no waiver fields either —
    // correcting a waiver receipt must never silently strip its audit
    // pair or its reversal stamp (same carry-over rule as the prepay
    // terms above); the bill's fee stays waived, so the stamp must stay.
    lateFeeWaived: fields.lateFeeWaived !== undefined ? fields.lateFeeWaived : existingPayment.lateFeeWaived,
    waivedAmount: fields.waivedAmount !== undefined ? fields.waivedAmount : existingPayment.waivedAmount,
    waivedLateFee: fields.waivedLateFee !== undefined ? fields.waivedLateFee : existingPayment.waivedLateFee,
    // SISP-21: a correction form carries no verification toggle, so a
    // correction must never silently drop an existing verification.
    // Plan 379: the collection note rides the correction the same way
    // the payer name does — an explicit new note replaces it, an
    // emptied note clears it, and saying nothing about it keeps the
    // note the payment already carries.
    collectedBy: fields.collectedBy !== undefined ? fields.collectedBy : existingPayment.collectedBy,
    collectionPlace: fields.collectionPlace !== undefined ? fields.collectionPlace : existingPayment.collectionPlace,
    collectionMohalla: fields.collectionMohalla !== undefined ? fields.collectionMohalla : existingPayment.collectionMohalla,
    // Plan 383: the same-day correction note rides the correction the
    // same way the collection note does — an explicit new note
    // replaces it, an emptied note (null) clears it, and saying
    // nothing about it keeps the note the payment already carries,
    // so a correction can never silently strip the note. The
    // validator above still refuses a note whose date is not the
    // (possibly corrected) payment date.
    sameDayCorrection: fields.sameDayCorrection !== undefined ? fields.sameDayCorrection : existingPayment.sameDayCorrection,
    // Plan 384: the reversal link rides the correction the same way
    // the same-day note does — an explicit new link replaces it, an
    // emptied link (null) clears it, and saying nothing about it
    // keeps the link the payment already carries, so a correction
    // can never silently strip the link to the original it reverses.
    reversalLink: fields.reversalLink !== undefined ? fields.reversalLink : existingPayment.reversalLink,
    // Plan 386: the overpayment choice rides the correction the
    // same way the reversal link does — an explicit new choice
    // replaces it, an emptied choice (null) clears it, and saying
    // nothing about it keeps the choice the payment already carries,
    // so a correction can never silently strip the choice the
    // customer agreed at the counter. The validator keeps a carried
    // choice by its shape (no dues are passed on a correction), so
    // the recorded extra stays exactly as it was entered.
    overpaymentChoice: fields.overpaymentChoice !== undefined ? fields.overpaymentChoice : existingPayment.overpaymentChoice,
    // Plan 395: the excess cash note rides the correction the same
    // way the overpayment choice does — an explicit new note
    // replaces it, an emptied note (null) clears it, and saying
    // nothing about it keeps the note the payment already carries,
    // so a correction can never silently strip the note explaining
    // the extra cash. The validator keeps a carried note by its
    // shape (no dues are passed on a correction), so the recorded
    // extra stays exactly as it was entered.
    excessCashNote: fields.excessCashNote !== undefined ? fields.excessCashNote : existingPayment.excessCashNote,
    // Plan 397: the large-cash approval rides the correction the same
    // way the excess cash note does — an explicit new approval
    // replaces it, an emptied approval (null) clears it, and saying
    // nothing about it keeps the approval the payment already
    // carries, so a correction can never silently strip the owner's
    // approval. The validator keeps a carried approval by its shape
    // (no threshold is passed on a correction), so the recorded
    // approval stays exactly as it was entered.
    largeCashApproval: fields.largeCashApproval !== undefined ? fields.largeCashApproval : existingPayment.largeCashApproval,
    // Plan 398: the category tag rides the correction the same way
    // the large-cash approval does — an explicit new tag replaces
    // it, an emptied tag (null) clears it, and saying nothing about
    // it keeps the tag the payment already carries, so a correction
    // can never silently strip the tag. The correction form carries
    // no category field, so in practice the tag is preserved
    // silently, exactly like the Urdu-script note.
    categoryTag: fields.categoryTag !== undefined ? fields.categoryTag : existingPayment.categoryTag,
    // Plan 399: the promise-payment link rides the correction the
    // same way the category tag does — an explicit new link
    // replaces it, an emptied link (null) clears it, and saying
    // nothing about it keeps the link the payment already carries,
    // so a correction can never silently strip which promise the
    // payment fulfilled.
    promiseLink: fields.promiseLink !== undefined ? fields.promiseLink : existingPayment.promiseLink,
    // Plan 389: the Urdu-script note rides the correction the same
    // way the overpayment choice does — an explicit new note
    // replaces it, an emptied note (null) clears it, and saying
    // nothing about it keeps the note the payment already carries,
    // so a correction can never silently strip the note the operator
    // wrote in Urdu script at entry time.
    urduNote: fields.urduNote !== undefined ? fields.urduNote : existingPayment.urduNote,
    // Plan 393: the cross-payment note rides the correction the same
    // way the Urdu-script note does — an explicit new note replaces
    // it, an emptied note (null) clears it, and saying nothing about
    // it keeps the note the payment already carries, so a correction
    // can never silently strip who paid for whose account.
    crossPayment: fields.crossPayment !== undefined ? fields.crossPayment : existingPayment.crossPayment,
    walletVerified: fields.walletVerified !== undefined ? fields.walletVerified : existingPayment.walletVerified,
    // Payment proof screenshot: the correction form carries no proof
    // picker either, so a correction must never silently drop an
    // attached proof (same rule as walletVerified above). Proofs are
    // attached at save time; there is deliberately no replace/remove
    // path short of voiding and re-recording the payment.
    screenshot: fields.screenshot !== undefined ? fields.screenshot : existingPayment.screenshot,
    // Plan 380: the method-detail reference rides the correction the
    // same way the sender proof does — an explicit new reference
    // replaces it, an emptied reference clears it, and saying nothing
    // about it keeps the reference the payment already carries, so a
    // correction can never silently strip the trace for a transfer.
    transactionId: fields.transactionId !== undefined ? fields.transactionId : existingPayment.transactionId,
    reference: fields.reference !== undefined ? fields.reference : existingPayment.reference,
    referenceOverrideReason: fields.referenceOverrideReason !== undefined ? fields.referenceOverrideReason : existingPayment.referenceOverrideReason,
    // SISP-63: sender proof metadata — same carry-over rule: a caller
    // that does not pass the sender fields (e.g. a form without them)
    // must never silently strip who sent the payment.
    senderTitle: fields.senderTitle !== undefined ? fields.senderTitle : existingPayment.senderTitle,
    senderDigits: fields.senderDigits !== undefined ? fields.senderDigits : existingPayment.senderDigits,
    // SISP-158: the correction form carries no contributor picker, so a
    // correction must never silently strip the payment's contributor
    // stamp (same carry-over rule as walletVerified / screenshot above).
    paidByContributor: fields.paidByContributor !== undefined ? fields.paidByContributor : existingPayment.paidByContributor
  };
  // SISP-156: callers that move a payment onto a digital channel (the
  // channel-reassign path) pass strictDigitalReference so the new method
  // is held to exactly the rule a fresh recording faces. The plain
  // correction form passes no options and keeps its historical behaviour.
  // Sharafat 80: the correction also passes the payment's OWN stored
  // method as legacyMethod, so an amount-only correction of a payment
  // recorded under a retired method name saves without rewriting the
  // method. Any OTHER non-listed method still faces the fresh-recording
  // rule — the exemption is equality-scoped to the stored method.
  let payment = { id:paymentId, ...validatePayment(mergedFields, referenceDate, { strictDigitalReference: options?.strictDigitalReference === true, legacyMethod: existingPayment.method }), ...(fields.paidBy === undefined && existingPayment.paidBy ? { paidBy:existingPayment.paidBy } : {}) };
  // SISP-43: a correction restates the receipt, never its ticket-charge
  // settlement — the stamp is carried over verbatim, and the corrected
  // amount must still cover the settled charges. Anything else has to
  // void and re-record, so the ticket side can reopen cleanly.
  const settledTicketCharges = ticketChargeLinesOf(existingPayment);
  if (settledTicketCharges.length > 0) {
    if (moneyCents(payment.amount) <= settledTicketCharges.reduce((sum, line) => sum + moneyCents(line.amount), 0)) {
      throw new Error('This payment settled ticket charges. Void it and record a fresh payment to change the amount.');
    }
    payment = { ...payment, ticketCharges: settledTicketCharges };
  }
  // SISP-146: a correction restates the receipt, not the moment it was
  // first logged — the recordedAt stamp carries over verbatim (the
  // paidBy / ticketCharges rule above). A legacy payment that never
  // carried one stays unstamped; a time is never fabricated for it.
  if (existingPayment.recordedAt) payment = { ...payment, recordedAt: existingPayment.recordedAt };
  // QC receipt numbering: a correction restates the receipt, never its
  // sequence number — the original number carries over verbatim (the
  // SISP-146 recordedAt rule above). A legacy payment that never
  // carried one stays unsequenced; a number is never fabricated for it.
  if (existingPayment.receiptSequence !== undefined) payment = { ...payment, receiptSequence: existingPayment.receiptSequence };
  // SISP-121: a correction restates the receipt, never its split-tender
  // link — the stamp is carried over verbatim (same rule as the ticket
  // charges above), so correcting one leg can never silently unlink it
  // from its sibling leg or from the combined receipt.
  if (typeof existingPayment.splitGroupId === 'string' && existingPayment.splitGroupId
    && (existingPayment.splitLeg === 1 || existingPayment.splitLeg === 2)) {
    payment = { ...payment, splitGroupId: existingPayment.splitGroupId, splitLeg: existingPayment.splitLeg };
  }
  // SISP-106: same carry-over rule for settled boost charges — a
  // correction restates the receipt, never its boost settlement.
  const settledAddonCharges = addonChargeLinesOf(existingPayment);
  if (settledAddonCharges.length > 0) {
    if (moneyCents(payment.amount) <= settledAddonCharges.reduce((sum, line) => sum + moneyCents(line.amount), 0)) {
      throw new Error('This payment settled a speed boost charge. Void it and record a fresh payment to change the amount.');
    }
    payment = { ...payment, addonCharges: settledAddonCharges };
  }
  // Owner feature (2026-10-29): the manual baqaya settlement stamp is
  // carried over verbatim under the same rule — a correction restates
  // the receipt, never what its cash settled; the corrected amount must
  // still cover the settled non-bill portions (baqaya + ticket charges).
  const settledBaqayaLines = manualBaqayaSettlementLinesOf(existingPayment);
  if (settledBaqayaLines.length > 0) {
    const settledNonBillCents = settledTicketCharges.reduce((sum, line) => sum + moneyCents(line.amount), 0)
      + settledBaqayaLines.reduce((sum, line) => sum + moneyCents(line.amount), 0)
      + settledAddonCharges.reduce((sum, line) => sum + moneyCents(line.amount), 0);
    if (moneyCents(payment.amount) <= settledNonBillCents) {
      throw new Error('This payment settled manual baqaya. Void it and record a fresh payment to change the amount.');
    }
    payment = { ...payment, manualBaqayaSettlements: settledBaqayaLines };
  }
  // SISP-126: a correction restates the receipt, never the remainder waada
  // the partial collection set — the stamp is carried over verbatim (same
  // rule as the ticket-charge settlement above), because the promise was
  // made against the original collection and must stay traceable to it.
  if (existingPayment.remainderWaada && typeof existingPayment.remainderWaada === 'object') {
    payment = { ...payment, remainderWaada: existingPayment.remainderWaada };
  }
  // SISP-156: the same carry-over discipline for the shop settlement
  // stamps — validatePayment never emits them, so without this a
  // correction silently un-settled a handed-over receipt while the
  // settlement record kept its allocation. Carried verbatim, always.
  if (existingPayment.shopSettledAmount !== undefined || existingPayment.shopSettled !== undefined || existingPayment.settlementIds !== undefined) {
    payment = {
      ...payment,
      ...(existingPayment.shopSettledAmount !== undefined ? { shopSettledAmount: existingPayment.shopSettledAmount } : {}),
      ...(existingPayment.shopSettled !== undefined ? { shopSettled: existingPayment.shopSettled } : {}),
      ...(existingPayment.settlementIds !== undefined ? { settlementIds: Array.isArray(existingPayment.settlementIds) ? [...existingPayment.settlementIds] : existingPayment.settlementIds } : {})
    };
  }
  // SISP-34: the cleared-Waada stamp is what a later void restores from —
  // a correction must never strip it (same carry-over rule as above).
  if (existingPayment.clearedWaada !== undefined) {
    payment = { ...payment, clearedWaada: existingPayment.clearedWaada };
  }
  // SISP-156: a stored receipt number (stamped by the QA repair flow for
  // duplicate-fixed receipts) is the receipt's permanent identity — the
  // reprint reads payment.receiptNumber first, so dropping it here would
  // silently renumber the receipt on any correction. Carried verbatim.
  if (existingPayment.receiptNumber !== undefined || existingPayment.permanentReceiptNumber !== undefined) {
    payment = {
      ...payment,
      ...(existingPayment.receiptNumber !== undefined ? { receiptNumber: existingPayment.receiptNumber } : {}),
      ...(existingPayment.permanentReceiptNumber !== undefined ? { permanentReceiptNumber: existingPayment.permanentReceiptNumber } : {})
    };
  }
  // SISP-156: a channel change is auditable on the receipt itself. The
  // entry rides the payment (so it travels in backups like every other
  // stamp) and the history is carried across later corrections, never
  // reset. Non-channel corrections add no entry.
  const priorMethodCorrections = Array.isArray(existingPayment.methodCorrections) ? existingPayment.methodCorrections : [];
  if (channelChange || priorMethodCorrections.length > 0) {
    const correctedAt = (() => {
      const parsed = new Date(referenceDate);
      return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
    })();
    payment = {
      ...payment,
      methodCorrections: [
        ...priorMethodCorrections,
        ...(channelChange ? [{ fromMethod: existingPayment.method, toMethod: payment.method, correctedAt }] : [])
      ]
    };
  }
  // Plan K: amount/date corrections leave the same kind of audit trail
  // the channel change already had — previously only the channel was
  // audited, so an amount/date correction overwrote in place with no
  // previous-values record. The entry rides the payment (so it travels
  // in backups like every other stamp), is appended (never rewritten)
  // and is carried across later corrections, including corrections
  // that change nothing auditable here (discount, note, channel — the
  // channel has its own methodCorrections trail). A correction that
  // changes neither amount nor date adds no entry. Voided payments
  // never reach this point: the guard above refuses to correct them,
  // so a void can never gain — or lose — a correction entry.
  const priorCorrectionHistory = Array.isArray(existingPayment.correctionHistory) ? existingPayment.correctionHistory : [];
  const amountChanged = Number(payment.amount) !== Number(existingPayment.amount);
  const dateChanged = payment.date !== existingPayment.date;
  if (amountChanged || dateChanged || priorCorrectionHistory.length > 0) {
    const correctedAt = (() => {
      const parsed = new Date(referenceDate);
      return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
    })();
    payment = {
      ...payment,
      correctionHistory: [
        ...priorCorrectionHistory.map(entry => (entry && typeof entry === 'object' ? { ...entry } : entry)),
        ...((amountChanged || dateChanged) ? [{
          previousAmount: existingPayment.amount,
          previousDate: existingPayment.date,
          newAmount: payment.amount,
          newDate: payment.date,
          correctedAt
        }] : [])
      ]
    };
  }
  // Batch 20: correcting a reversal re-checks it against its
  // original (excluding itself from the already-reversed total).
  assertReversalRecordable(state, customer, payment, paymentId);
  assertDiscountWithinRemainingPayable(state, customerId, month, payment.discount, paymentId, { prepayCoverage: prepayTermsOf(payment) !== null });
  const correctedState = { ...state, customers: state.customers.map(c => c.id !== customerId ? c : { ...c, bills: c.bills.map(b => b.month !== month ? b : { ...b, payments: b.payments.map(p => p.id === paymentId ? payment : p) }) }) };
  // Batch 20: a reversal correction never auto-unblocks either.
  return payment.reversalLink ? correctedState : autoUnblockCustomerIfSettled(correctedState, customerId, referenceDate);
}

export function deletePayment(state, customerId, month, paymentId, referenceDate = new Date(), options = {}) {
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill?.payments.some(payment => payment.id === paymentId)) throw new Error('Payment not found.');
  // SISP-34: deleting a voided row would erase the void audit trail.
  if (isVoidedPayment(bill.payments.find(payment => payment.id === paymentId))) throw new Error('Cannot delete a voided payment. Voided receipts are kept as history.');
  // Batch 20: an original with a standing reversal is frozen.
  assertPaymentNotReversed(customer, paymentId, 'deleted');
  // Sharafat 61: deleting a payment whose cash was already handed over from
  // a shop would leave the shop settlement's allocations pointing at a
  // payment that no longer exists — the same refusal voidPayment enforces
  // (payment-void-audit.js), with the verb fitted to the delete action.
  // Any settled amount, even partial, refuses; settlementIds alone with a
  // zero settled amount does not block (parity with void). There is no
  // bypass option: unlike ticket/addon/waiver there is no handover-reversal
  // step the quick-collect undo could run first.
  if (shopSettledAmountOf(bill.payments.find(payment => payment.id === paymentId)) > 0) {
    throw new Error('This payment was already handed over from the shop and cannot be deleted. Reverse the shop handover first, then delete.');
  }
  // SISP-43: deleting a payment that settled ticket charges would leave
  // the tickets marked paid with no cash behind them. The quick-collect
  // undo reopens the charges first and passes ticketChargesReverted;
  // every other caller must void instead (voiding reopens them too).
  if (ticketChargeLinesOf(bill.payments.find(payment => payment.id === paymentId)).length > 0 && options?.ticketChargesReverted !== true) {
    throw new Error('This payment settled a ticket charge. Void it instead so the ticket charge reopens.');
  }
  // SISP-106: same guard for boost charges — deleting a payment that
  // settled one would leave the boost marked paid with no cash behind
  // it. The quick-collect undo reopens them first (addonChargesReverted).
  if (addonChargeLinesOf(bill.payments.find(payment => payment.id === paymentId)).length > 0 && options?.addonChargesReverted !== true) {
    throw new Error('This payment settled a speed boost charge. Void it instead so the boost charge reopens.');
  }
  // SISP-101: deleting a payment that waived a late fee would leave the
  // fee waived with no payment behind it. The quick-collect undo
  // restores the fee from the payment's stamp first and passes
  // lateFeeWaiverReverted; every other caller must void instead
  // (voiding restores the fee too — see payment-void-audit.js).
  if (lateFeeWaiverOf(bill.payments.find(payment => payment.id === paymentId)) && options?.lateFeeWaiverReverted !== true) {
    throw new Error('This payment waived a late fee. Void it instead so the late fee is restored.');

  }
  return { ...state, customers: state.customers.map(c => c.id !== customerId ? c : {
    ...c,
    bills: c.bills.map(b => b.month !== month ? b : { ...b, payments: b.payments.filter(payment => payment.id !== paymentId) })
  }) };
}

/**
 * Billing history: remove the bill object for one month (2026-11-22).
 * Narrow removal for the 1-tap '✓ Paid' undo — when the tap created the
 * bill, undoing the payment must also remove the bill, or the month
 * comes back Pending instead of empty. Refuses a bill that still has
 * payments (the caller deletes the payment first); a legacy or corrupt
 * unpriced bill with no payments is only ever removed when the caller
 * explicitly asks for this month.
 */
export function deleteBill(state, customerId, month) {
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error('Bill not found.');
  if ((bill.payments ?? []).length > 0) throw new Error('Cannot remove a bill that still has payments.');
  return { ...state, customers: state.customers.map(c => c.id !== customerId ? c : { ...c, bills: c.bills.filter(b => b.month !== month) }) };
}

/**
 * SISP-21: 1-tap wallet verification toggle. Sets walletVerified true, or
 * removes the field entirely when false (absent === pending, never verified).
 * Pure state transform; the caller persists and re-renders.
 */
export function setPaymentWalletVerified(state, customerId, month, paymentId, verified) {
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill?.payments.some(payment => payment.id === paymentId)) throw new Error('Payment not found.');
  return { ...state, customers: state.customers.map(c => c.id !== customerId ? c : {
    ...c,
    bills: c.bills.map(b => b.month !== month ? b : { ...b, payments: b.payments.map(payment => {
      if (payment.id !== paymentId) return payment;
      if (verified === true) return { ...payment, walletVerified: true };
      const next = { ...payment };
      delete next.walletVerified;
      return next;
    }) })
  }) };
}

export function applyLateFeeToBill(state, customerId, month, { amount = 100, reason = 'Late payment surcharge' } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error(`Bill for month ${month} not found on customer #${customer.customerNumber}.`);
  // Polish #23: no late fee accrues on a tagged month — a 0 bill cannot
  // be late. The tag already covered any fee stamped before tagging
  // (it waives the whole gross at apply time).
  if (Number(bill.firstMonthWaivedAmount) > 0) throw new Error('Cannot apply a late fee to a month tagged as the first month free — a 0 bill cannot be late.');
  const lateFeeNum = Number(amount);
  if (!Number.isFinite(lateFeeNum) || lateFeeNum <= 0) throw new Error('Late fee amount must be a positive number.');
  // Sharafat 16: re-application is refused — a live fee is never silently
  // overwritten (applying 100 then 200 used to leave 200 with no notice).
  // A waived fee is lateFee: 0, which is NOT an existing fee, so
  // waive → reapply stays allowed (see late-fee-waiver.test.js).
  const existingFee = Number(bill.lateFee) || 0;
  if (existingFee > 0) throw new Error(`Bill for month ${month} already has a late fee of PKR ${existingFee}.`);
  const cleanFee = Math.round(lateFeeNum * 100) / 100;
  const cleanReason = String(reason || 'Late payment surcharge').trim();
  const amountHistory = [...(bill.amountHistory ?? [])];
  amountHistory.push({
    changedAt: localDateTimeValue(referenceDate),
    type: 'late_fee_applied',
    previousLateFee: bill.lateFee ?? 0,
    lateFee: cleanFee,
    note: cleanReason
  });
  const updatedBill = {
    ...bill,
    lateFee: cleanFee,
    lateFeeAppliedAt: localDateTimeValue(referenceDate),
    lateFeeReason: cleanReason,
    amountHistory
  };
  return {
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      bills: c.bills.map(b => b.month !== month ? b : updatedBill)
    })
  };
}

export function waiveLateFeeFromBill(state, customerId, month, { reason = 'Late fee waived by owner' } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error(`Bill for month ${month} not found on customer #${customer.customerNumber}.`);
  if (!bill.lateFee) return state;
  const cleanReason = String(reason || 'Late fee waived by owner').trim();
  const amountHistory = [...(bill.amountHistory ?? [])];
  amountHistory.push({
    changedAt: localDateTimeValue(referenceDate),
    type: 'late_fee_waived',
    previousLateFee: bill.lateFee,
    lateFee: 0,
    note: cleanReason
  });
  const updatedBill = {
    ...bill,
    lateFee: 0,
    lateFeeAppliedAt: null,
    lateFeeReason: cleanReason,
    amountHistory
  };
  return autoUnblockCustomerIfSettled({
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      bills: c.bills.map(b => b.month !== month ? b : updatedBill)
    })
  }, customerId, referenceDate);
}

/**
 * SISP-28: record a house shift / relocation on the customer record.
 * Updates the customer's ACTIVE zone and address to the new values
 * (mohalla untouched; installed fiberMeters untouched — extra meters
 * are logged on the entry only). When addFeeToBill is true, a positive
 * shifting fee is added to the CURRENT month's bill as a dedicated
 * shiftingFee field (late-fee precedent — calculatePaymentAllocations
 * includes it, so SISP-2 netDue picks it up with no billing-cycle.js
 * change). When no current-month bill exists, the fee stays logged on
 * the entry (feeAppliedToBill: false) and NO bill is invented.
 * Historical bills are never modified. Returns the new state
 * (input untouched). Throws on a blank new address/zone, an invalid
 * shift date, or a negative fiber/fee value.
 */
export function recordCustomerRelocation(state, customerId, input = {}, referenceDate = new Date()) {
  const customer = customerOrThrow(state, customerId);
  const cleanText = (value, maxLength, label) => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text.length > maxLength) throw new Error(`${label} is too long (max ${maxLength} characters).`);
    return text;
  };
  const toAddress = cleanText(input.toAddress ?? '', 200, 'New house address');
  if (!toAddress) throw new Error('Enter the new house address.');
  const toZone = cleanText(input.toZone ?? '', 100, 'New zone');
  if (!toZone) throw new Error('Enter the new zone.');
  const fromAddress = cleanText(input.fromAddress ?? customer.address ?? '', 200, 'Previous house address');
  const fromZone = cleanText(input.fromZone ?? customer.zone ?? '', 100, 'Previous zone');
  const shiftedAt = /^\d{4}-\d{2}-\d{2}$/.test(String(input.shiftedAt ?? '')) ? String(input.shiftedAt) : dateKey(referenceDate);
  let extraFiberMeters = null;
  if (input.extraFiberMeters !== null && input.extraFiberMeters !== undefined && String(input.extraFiberMeters).trim() !== '') {
    const n = Number(input.extraFiberMeters);
    if (!Number.isFinite(n) || n < 0) throw new Error('Extra fiber meters must be zero or more.');
    extraFiberMeters = n;
  }
  let shiftingFee = 0;
  if (input.shiftingFee !== null && input.shiftingFee !== undefined && String(input.shiftingFee).trim() !== '') {
    const n = Number(input.shiftingFee);
    if (!Number.isFinite(n) || n < 0) throw new Error('Shifting fee must be zero or more.');
    shiftingFee = Math.round(n * 100) / 100;
  }
  const log = Array.isArray(customer.relocationLog) ? [...customer.relocationLog] : [];
  let maxId = 0;
  for (const entry of log) {
    const match = /^REL-(\d+)$/.exec(String(entry?.id || ''));
    if (match) maxId = Math.max(maxId, Number(match[1]));
  }
  const entryId = `REL-${maxId + 1}`;
  const currentMonth = monthKey(referenceDate);
  const currentBill = (customer.bills ?? []).find(bill => bill.month === currentMonth);
  let feeAppliedToBill = false;
  let feeBillMonth = null;
  let bills = customer.bills ?? [];
  if (input.addFeeToBill === true && shiftingFee > 0 && currentBill) {
    const previousFee = Number(currentBill.shiftingFee || 0);
    const newFee = Math.round((previousFee + shiftingFee) * 100) / 100;
    const amountHistory = [...(currentBill.amountHistory ?? [])];
    amountHistory.push({
      changedAt: localDateTimeValue(referenceDate),
      type: 'shifting_fee_applied',
      previousShiftingFee: previousFee,
      shiftingFee: newFee,
      note: `House shift ${fromZone || 'zone not recorded'} → ${toZone} (${entryId})`
    });
    bills = bills.map(bill => bill.month !== currentMonth ? bill : {
      ...bill,
      shiftingFee: newFee,
      shiftingFeeAppliedAt: localDateTimeValue(referenceDate),
      amountHistory
    });
    feeAppliedToBill = true;
    feeBillMonth = currentMonth;
  }
  log.push({
    id: entryId,
    fromAddress, toAddress, fromZone, toZone,
    extraFiberMeters, shiftingFee, feeAppliedToBill, feeBillMonth,
    shiftedAt, recordedAt: localDateTimeValue(referenceDate)
  });
  return {
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      zone: toZone,
      address: toAddress,
      relocationLog: log,
      bills
    })
  };
}


// SISP-30: Outage concession (Reaayat). Mirrors the late-fee shape: the bill
// amount itself is never rewritten — the concession rides as audited bill
// fields (concessionAmount + concessionReason + concessionAppliedAt) plus an
// amountHistory entry, and presentation layers subtract it from the net due.
// Dispute Guard: applying SETS the amount (never adds, so re-applying cannot
// stack) and clamps it to the bill's gross amount (dueAmount + lateFee), so
// a concession can never increase a due or drive it below zero.
export function applyConcessionToBill(state, customerId, month, { amount = 0, reason = '', rounding = null } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error(`Bill for month ${month} not found on customer #${customer.customerNumber}.`);
  // Polish #23: a concession cannot be applied to an already-tagged
  // month — the month is already fully waived, so the tag and the
  // concession never stack on one month.
  if (Number(bill.firstMonthWaivedAmount) > 0) throw new Error('Cannot apply an outage concession to a month already tagged as the first month free.');
  const gross = isPricedBill(bill) ? (moneyCents(bill.dueAmount) + moneyCents(bill.lateFee || 0)) / 100 : 0;
  if (!Number.isFinite(gross) || gross <= 0) throw new Error('Cannot apply an outage concession to an unpriced bill.');
  const requested = Number(amount);
  if (!Number.isFinite(requested) || requested <= 0) throw new Error('Concession amount must be a positive number.');
  const cleanAmount = Math.min(Math.round(requested * 100) / 100, Math.round(gross * 100) / 100);
  const cleanReason = String(reason || 'Outage Reaayat').trim() || 'Outage Reaayat';
  // SISP-131: when the operator applied the [Round to Rs. 50] toggle, the
  // caller passes the rounding audit tag and the amount above IS the
  // rounded figure. The tag joins the history entry only when it exactly
  // describes the amount actually stamped (a gross-clamped stamp is
  // neither raw nor rounded, so it carries no tag) — with no rounding
  // passed, the entry is byte-identical to the pre-SISP-131 shape.
  const roundingTag = sanitizeRoundingTag(rounding);
  const amountHistory = [...(bill.amountHistory ?? [])];
  amountHistory.push({
    changedAt: localDateTimeValue(referenceDate),
    type: 'concession_applied',
    previousConcession: bill.concessionAmount ?? 0,
    concession: cleanAmount,
    note: cleanReason,
    ...(roundingTag && roundingTag.roundedAmount === cleanAmount ? { rounding: roundingTag } : {})
  });
  const updatedBill = {
    ...bill,
    concessionAmount: cleanAmount,
    concessionReason: cleanReason,
    concessionAppliedAt: localDateTimeValue(referenceDate),
    amountHistory
  };
  return autoUnblockCustomerIfSettled({
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      bills: c.bills.map(b => b.month !== month ? b : updatedBill)
    })
  }, customerId, referenceDate);
}

export function removeConcessionFromBill(state, customerId, month, { reason = 'Outage concession removed by owner' } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error(`Bill for month ${month} not found on customer #${customer.customerNumber}.`);
  if (!bill.concessionAmount) return state;
  const cleanReason = String(reason || 'Outage concession removed by owner').trim();
  const amountHistory = [...(bill.amountHistory ?? [])];
  amountHistory.push({
    changedAt: localDateTimeValue(referenceDate),
    type: 'concession_removed',
    previousConcession: bill.concessionAmount,
    concession: 0,
    note: cleanReason
  });
  const updatedBill = {
    ...bill,
    concessionAmount: 0,
    concessionReason: cleanReason,
    concessionAppliedAt: null,
    amountHistory
  };
  return {
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      bills: c.bills.map(b => b.month !== month ? b : updatedBill)
    })
  };
}

// Polish #23: First-month tag (🔖). A new connection's install already
// includes the first month's bill in the first-time payment, so the
// operator tags the customer's earliest unpaid month and that month's
// whole gross (dueAmount + lateFee, tax included) is waived. Mirrors
// the SISP-30 concession shape exactly: audited bill fields
// (firstMonthWaivedAmount + firstMonthWaivedReason + firstMonthWaivedAt)
// plus an amountHistory entry, and the bill amount itself is never
// rewritten — so untagging restores the original bill in full. Applying
// SETS the amount to the bill's gross (never adds, so re-applying cannot
// stack). A month that already has any non-voided payment was NOT
// "included" — the tag is refused. The engine subtracts the field in
// the FU1b block, so every dues surface reads 0 for the tagged month.
export const FIRST_MONTH_WAIVER_REASON_DEFAULT = 'First month included in new connection';
export const FIRST_MONTH_WAIVER_HISTORY_TYPE = 'first_month_waived';
export const FIRST_MONTH_TAG_REMOVED_HISTORY_TYPE = 'first_month_tag_removed';

export function applyFirstMonthWaiverToBill(state, customerId, month, { reason = '' } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const customer = customerOrThrow(state, customerId);
  if (customer.archived === true) throw new Error('Cannot tag an archived customer.');
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error(`Bill for month ${month} not found on customer #${customer.customerNumber}.`);
  const gross = isPricedBill(bill) ? (moneyCents(bill.dueAmount) + moneyCents(bill.lateFee || 0)) / 100 : 0;
  if (!Number.isFinite(gross) || gross <= 0) throw new Error('Cannot apply the first-month tag to an unpriced bill.');
  if (Number(bill.firstMonthWaivedAmount) > 0) throw new Error('This month is already tagged as the first month free.');
  const hasPayment = (bill.payments ?? []).some(payment => !isVoidedPayment(payment));
  if (hasPayment) throw new Error(`Cannot tag ${month} for customer #${customer.customerNumber}: the month already has a payment recorded.`);
  const cleanAmount = Math.round(gross * 100) / 100;
  const cleanReason = String(reason || FIRST_MONTH_WAIVER_REASON_DEFAULT).trim() || FIRST_MONTH_WAIVER_REASON_DEFAULT;
  const amountHistory = [...(bill.amountHistory ?? [])];
  amountHistory.push({
    changedAt: localDateTimeValue(referenceDate),
    type: FIRST_MONTH_WAIVER_HISTORY_TYPE,
    previousWaivedAmount: bill.firstMonthWaivedAmount ?? 0,
    waivedAmount: cleanAmount,
    note: cleanReason
  });
  const updatedBill = {
    ...bill,
    firstMonthWaivedAmount: cleanAmount,
    firstMonthWaivedReason: cleanReason,
    firstMonthWaivedAt: localDateTimeValue(referenceDate),
    amountHistory
  };
  return autoUnblockCustomerIfSettled({
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      bills: c.bills.map(b => b.month !== month ? b : updatedBill)
    })
  }, customerId, referenceDate);
}

export function removeFirstMonthWaiverFromBill(state, customerId, month, { reason = 'Tag removed by owner' } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  const customer = customerOrThrow(state, customerId);
  const bill = customer.bills.find(b => b.month === month);
  if (!bill) throw new Error(`Bill for month ${month} not found on customer #${customer.customerNumber}.`);
  if (!bill.firstMonthWaivedAmount) return state;
  const cleanReason = String(reason || 'Tag removed by owner').trim();
  const amountHistory = [...(bill.amountHistory ?? [])];
  amountHistory.push({
    changedAt: localDateTimeValue(referenceDate),
    type: FIRST_MONTH_TAG_REMOVED_HISTORY_TYPE,
    previousWaivedAmount: bill.firstMonthWaivedAmount,
    waivedAmount: 0,
    note: cleanReason
  });
  const updatedBill = {
    ...bill,
    firstMonthWaivedAmount: 0,
    firstMonthWaivedReason: cleanReason,
    firstMonthWaivedAt: null,
    amountHistory
  };
  return {
    ...state,
    customers: state.customers.map(c => c.id !== customerId ? c : {
      ...c,
      bills: c.bills.map(b => b.month !== month ? b : updatedBill)
    })
  };
}

export function recordedAmount(bill) {
  // SISP-34: voided payments are kept as history but are not receipts.
  return (bill?.payments ?? []).filter((p) => !isVoidedPayment(p)).reduce((sum, p) => sum + Number(p.amount || 0), 0);
}

/**
 * Summarize recorded receipt rows only. Bill amounts and derived credit are not
 * cash; stable payment IDs keep an accidentally repeated ledger row from counting twice.
 * Monthly buckets follow the actual payment date, not the bill month.
 */
export function summarizeCustomerReceipts(customer) {
  const seenPaymentIds = new Set();
  const monthlyCents = new Map();
  let totalCents = 0;
  let receiptCount = 0;
  for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
    for (const payment of Array.isArray(bill?.payments) ? bill.payments : []) {
      if (!payment || typeof payment !== 'object') continue;
      // SISP-34: voided receipts are history, not cash — never counted.
      if (isVoidedPayment(payment)) continue;
      const paymentId = typeof payment.id === 'string' ? payment.id.trim() : '';
      if (paymentId && seenPaymentIds.has(paymentId)) continue;
      let date;
      try { date = checkOptionalDate(payment.date, 'Payment date'); } catch { continue; }
      const amount = Number(payment.amount);
      // Batch 20: a genuine reversal nets the receipt total in the
      // month its cash went back, but is not a new receipt. A plain
      // negative (damaged) row still counts for nothing.
      const isReversal = amount < 0 && reversalLinkOf(payment) !== null;
      if (!date || !Number.isFinite(amount) || (amount <= 0 && !isReversal)) continue;
      const amountCents = moneyCents(amount);
      if (!Number.isSafeInteger(amountCents) || amountCents === 0 || (amountCents < 0 && !isReversal)) continue;
      if (paymentId) seenPaymentIds.add(paymentId);
      totalCents += amountCents;
      const month = date.slice(0, 7);
      const bucket = monthlyCents.get(month) ?? { amountCents:0, receiptCount:0 };
      bucket.amountCents += amountCents;
      if (amountCents > 0) bucket.receiptCount++;
      monthlyCents.set(month, bucket);
      if (amountCents > 0) receiptCount++;
    }
  }
  return {
    total:moneyValue(totalCents),
    receiptCount,
    monthly:[...monthlyCents.entries()].sort(([a],[b]) => b.localeCompare(a)).map(([month,bucket]) => ({ month, amount:moneyValue(bucket.amountCents), receiptCount:bucket.receiptCount }))
  };
}

/**
 * Calculate ISP time from an explicit connection date. Profile creation, billing
 * start, manual online status, and missing archive dates are never used as substitutes.
 */
export function summarizeCustomerTenure(customer, referenceDate = new Date()) {
  const safeDate = (value, label) => { try { return checkOptionalDate(value, label); } catch { return null; } };
  const connectionDate = safeDate(customer?.connectionDate, 'Connection date');
  const profileAddedOn = safeDate(customer?.addedOn, 'Customer added date');
  if (!connectionDate) return { status:'not-recorded', connectionDate:null, profileAddedOn, endDate:null, serviceMonths:null };
  const today = dateKey(referenceDate);
  if (connectionDate > today) return { status:'future', connectionDate, profileAddedOn, endDate:null, serviceMonths:null };

  const cancellationDate = safeDate(customer?.cancellationDate, 'Cancellation date');
  const expiryDate = safeDate(customer?.expiryDate, 'Expiry date');
  const archiveDate = customer?.archived === true
    ? safeDate(typeof customer.archivedAt === 'string' ? customer.archivedAt.slice(0, 10) : customer.archivedAt, 'Archive date')
    : null;
  const ended = customer?.archived === true || Boolean(cancellationDate && cancellationDate <= today) || Boolean(expiryDate && expiryDate < today);
  const endDate = [cancellationDate && cancellationDate <= today ? cancellationDate : null, expiryDate && expiryDate < today ? expiryDate : null, archiveDate && archiveDate <= today ? archiveDate : null].filter(Boolean).sort()[0] ?? null;
  if (ended && !endDate) return { status:'end-date-unknown', connectionDate, profileAddedOn, endDate:null, serviceMonths:null };
  const effectiveEndDate = endDate ?? today;
  if (effectiveEndDate < connectionDate) return { status:'date-review', connectionDate, profileAddedOn, endDate:effectiveEndDate, serviceMonths:null };
  const monthIndex = date => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const serviceMonths = monthIndex(effectiveEndDate) - monthIndex(connectionDate) + 1;
  return { status:endDate ? 'ended' : 'current', connectionDate, profileAddedOn, endDate, serviceMonths };
}

const monthAllocationKey = (customerId, month) => JSON.stringify([customerId, month]);

/**
 * New-customers-by-month report (view-only aggregation over saved data).
 *
 * A customer's join month is the month they were added (addedOn), falling
 * back to their connection date, then their billing-start month, then
 * their earliest saved bill month. Customers with none of these are
 * counted separately as undated — never forced into a month. Archived
 * customers are included: they did join in that month, even if they
 * were archived later. Nothing here rewrites balances or billing.
 */
function monthOfDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return `${match[1]}-${match[2]}`;
}
function earliestBillMonth(customer) {
  const months = (Array.isArray(customer.bills) ? customer.bills : [])
    .map(bill => bill?.month)
    .filter(month => validMonthString(month));
  if (!months.length) return null;
  return months.sort()[0];
}
export function customerJoinMonth(customer) {
  if (!customer) return null;
  return monthOfDate(customer.addedOn)
    ?? monthOfDate(customer.connectionDate)
    ?? (validMonthString(customer.billingStartMonth) ? customer.billingStartMonth : null)
    ?? earliestBillMonth(customer);
}
function summarizeOnboarding(customers) {
  let connectionFees = 0, routersIssued = 0, routerTotal = 0, fiberMeters = 0;
  for (const customer of customers) {
    const fee = Number(customer?.connectionFee);
    if (Number.isFinite(fee) && fee > 0) connectionFees += fee;
    if (String(customer?.routerModel ?? '').trim()) routersIssued += 1;
    const price = Number(customer?.routerPrice);
    if (Number.isFinite(price) && price > 0) routerTotal += price;
    const meters = Number(customer?.fiberMeters);
    if (Number.isFinite(meters) && meters > 0) fiberMeters += meters;
  }
  return {
    count: customers.length,
    connectionFees: Math.round(connectionFees * 100) / 100,
    routersIssued,
    routerTotal: Math.round(routerTotal * 100) / 100,
    fiberMeters: Math.round(fiberMeters * 10) / 10
  };
}
export function buildNewCustomerReport(customers, referenceDate = new Date()) {
  const list = Array.isArray(customers) ? customers : [];
  const byMonth = new Map();
  let undatedCount = 0;
  for (const customer of list) {
    const month = customerJoinMonth(customer);
    if (!month) { undatedCount += 1; continue; }
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month).push(customer);
  }
  const months = [...byMonth.keys()].sort().reverse().map(month => {
    const monthCustomers = byMonth.get(month).slice()
      .sort((a, b) => (a.customerNumber ?? 0) - (b.customerNumber ?? 0));
    return { month, customers: monthCustomers, totals: summarizeOnboarding(monthCustomers) };
  });
  return { months, undatedCount, totalCustomers: list.length, currentMonth: monthKey(referenceDate) };
}
export function newCustomerQuickRanges(referenceDate = new Date()) {
  const current = monthKey(referenceDate);
  return {
    thisMonth: { start: current, end: current, label: 'This month' },
    lastMonth: { start: shiftMonth(current, -1), end: shiftMonth(current, -1), label: 'Last month' },
    last3Months: { start: shiftMonth(current, -2), end: current, label: 'Last 3 months' },
    last6Months: { start: shiftMonth(current, -5), end: current, label: 'Last 6 months' }
  };
}
export function filterNewCustomerMonths(months, startMonth, endMonth) {
  return (Array.isArray(months) ? months : [])
    .filter(entry => entry.month >= startMonth && entry.month <= endMonth);
}

/**
 * Recompute same-month receipt use and chronological carry-forward from the saved
 * actual payment entries. Allocations are derived, never duplicated as payments;
 * unused credit remains attached to its original receipt until a later bill exists.
 */
function calculatePaymentAllocationsCompute(state) {
  // Sharafat 11 + Batch28: one corrupt amount ("abc", imported via
  // backup/CSV) must never poison a sum with NaN. moneyCents is now
  // the canonical reader (canonicalMoneyCents): '1,000'/'۱۰۰۰' parse
  // as 1000, unreadable figures read as 0, NaN never enters a total.
  // safeCents stays as a belt-and-braces finite guard. The charge
  // helpers are NOT changed (exported, used outside this function);
  // their line sanitizers already throw on a non-finite amount and
  // the *LinesOf wrappers catch that and return [], so a corrupt
  // charge line reads as a 0 charge without any change here.
  const safeCents = (value) => {
    const cents = moneyCents(value);
    return Number.isFinite(cents) ? cents : 0;
  };
  const byPaymentId = new Map();
  const byCustomerMonth = new Map();
  for (const customer of state.customers) {
    const pendingCredits = [];
    // SISP-111: deduct one bill's credit-transfer-out stamps from the
    // pending-credit entries THIS bill's payments generated. Each
    // stamp names the exact source payment (credit-transfer.js
    // distributed the transfer over the payments holding unapplied
    // credit), so the transferred value leaves the pool at its
    // source and can never be spent twice by a later bill. A stamp
    // whose payment no longer holds credit here (the payment was
    // voided afterwards, or the data was edited) deducts nothing —
    // the pool simply reports what is really left, exactly like the
    // Khata Doctor's clamped deduction. Bills without the field
    // (every legacy bill) skip this entirely.
    const applyCreditTransferOutStamps = (stampedBill, summary) => {
      const stamps = Array.isArray(stampedBill?.creditTransferOut) ? stampedBill.creditTransferOut : [];
      for (const stamp of stamps) {
        const amountCents = safeCents(stamp?.amount || 0);
        if (!(amountCents > 0) || typeof stamp?.paymentId !== 'string' || !stamp.paymentId) continue;
        const entry = pendingCredits.find((credit) => credit.sourceSummary === summary && credit.paymentLedger.paymentId === stamp.paymentId);
        if (!entry || entry.remainingCents <= 0) continue;
        const appliedCents = Math.min(entry.remainingCents, amountCents);
        entry.remainingCents -= appliedCents;
        entry.paymentLedger.creditTransferredOutCents = (entry.paymentLedger.creditTransferredOutCents ?? 0) + appliedCents;
      }
    };
    // Batch23: engine bhi canonical mahina gintaa hai — '2026-1'
    // wahi summary hai jo profile '2026-01' par parhta hai, aur
    // namumkin mahina (2026-13) allocation mein ghusta hi nahi, taake
    // us ka baqaya/credit kisi asal mahinay ko na badlay. Duplicate
    // satar tartib se chalti hai aur aakhri summary map mein rehti
    // hai; Dashboard jama dedupedCustomerMonthBills se ek dafa gintaa hai.
    const bills = (Array.isArray(customer.bills) ? customer.bills : [])
      .map((bill) => ({ bill, month: canonicalBillMonth(bill?.month) }))
      .filter((entry) => entry.month)
      .sort((a, b) => a.month.localeCompare(b.month));
    // Batch23 Due: priced tarjeeh duplicate mahinay mein. Ek hi
    // canonical mahinay ki priced satar ke saath unpriced/zero
    // duplicate ho to unpriced satar summary nahi banati — warna
    // priced ke BAAD zero aane par aakhri summary null ho kar
    // profile ka baqaya ghayb kar deti thi, jabke Due List priced
    // satar gintii hai. Unpriced satar ki payments (aur credit-
    // transfer stamps) aakhri priced satar mein mil jati hain, taake
    // paisa kahin ghayb na ho; sirf-unpriced ya sirf-priced
    // duplicate bilkul pehle jaisay chaltay hain.
    {
      const pricedEntry = (entry) => isPricedBill(entry.bill);
      const byMonth = new Map();
      for (const entry of bills) {
        if (!byMonth.has(entry.month)) byMonth.set(entry.month, []);
        byMonth.get(entry.month).push(entry);
      }
      const dropped = new Set();
      for (const group of byMonth.values()) {
        if (group.length < 2) continue;
        const candidates = group.filter(pricedEntry);
        // Batch24 Dashboard: duplicate priced satar bhi ek summary
        // hai — copy receipt pehli satar par gin kar doosri satar
        // summary overwrite kar deti thi aur adaigi baqaya se
        // ghayab ho jati thi (2000 bill, 500 copy receipt, baqaya
        // 2000). Ab tamam duplicate sataron ki payments aakhri
        // priced satar mein milti hain; copy receipt exact-copy
        // qaiday se ek dafa, alag adaigiyan sab gintii hain.
        const target = candidates.length ? candidates[candidates.length - 1] : group[group.length - 1];
        const mergedPayments = [...(Array.isArray(target.bill.payments) ? target.bill.payments : [])];
        const mergedStamps = [...(Array.isArray(target.bill.creditTransferOut) ? target.bill.creditTransferOut : [])];
        for (const entry of group.filter((row) => row !== target)) {
          dropped.add(entry);
          if (Array.isArray(entry.bill.payments)) mergedPayments.push(...entry.bill.payments);
          if (Array.isArray(entry.bill.creditTransferOut)) mergedStamps.push(...entry.bill.creditTransferOut);
        }
        target.bill = {
          ...target.bill,
          payments: mergedPayments,
          ...(mergedStamps.length ? { creditTransferOut: mergedStamps } : {})
        };
      }
      if (dropped.size) {
        for (let i = bills.length - 1; i >= 0; i--) if (dropped.has(bills[i])) bills.splice(i, 1);
      }
    }
    // Batch 20: reversal pair-netting pre-pass (see
    // reversalNettingForCustomer). A reversal never allocates; a
    // fully reversed original allocates nothing either (voided
    // treatment); a partial reversal allocates only the original's
    // remaining effective amount. actualReceiptsCents is therefore
    // the NET receipt figure for the bill — a fully reversed pair
    // reads exactly like the payment never happened, on whichever
    // bill months the two entries sit. (Cash-by-date surfaces net
    // the negative entry on its own date separately.)
    const { netting: reversalNetting, reversalInfo } = reversalNettingForCustomer(customer);
    const effectiveCentsOf = (payment) => {
      if (reversalInfo.has(payment) || safeCents(payment.amount) < 0) return 0;
      return reversalNetting.get(payment)?.effectiveCents ?? safeCents(payment.amount);
    };
    const allocationExcluded = (payment) => reversalInfo.has(payment)
      || safeCents(payment.amount) < 0
      || reversalNetting.get(payment)?.fullyReversed === true;
    const zeroedLedger = (payment, billMonth, billUnpriced) => {
      const info = reversalNetting.get(payment);
      const rev = reversalInfo.get(payment);
      return { paymentId:payment.id, customerId:customer.id, customerNumber:customer.customerNumber, customerName:customer.name, originMonth:billMonth, date:payment.date, method:payment.method, amount:0, discount:0, discountReason:'', allocations:[], excessCents:0, unappliedCreditCents:0, billUnpriced, ticketChargeCents:0, addonChargeCents:0, manualBaqayaCents:0, targetMonth:null,
        ...(info ? { reversedCents:info.reversedCents, fullyReversed:true } : {}),
        ...(rev ? { isReversal:true, reversalAppliedCents:rev.appliedCents, reversesPaymentId:rev.reversesPaymentId } : {}) };
    };
    // December-paid bug fix: untargeted excess credit settles EARLIER
    // unpaid bills (oldest first) before it may flow forward as advance.
    // A late collection recorded against a later month was minting
    // phantom advance that marked the current month Paid (balance 0,
    // no receipt) while older arrears still stood — the customer then
    // vanished from the current-month due list although the money was
    // arrears money, not advance. Targeted advance credit (targetMonth
    // set) is exempt: the operator reserved it for its month, so it
    // still never reaches backward (SISP-61 pin). Genuine advance —
    // excess with no earlier arrears — flows forward exactly as before.
    const priorSummaries = [];
    const seenPaymentIds = new Set();
    const queueExcessCredit = (entry) => {
      if (!entry.targetMonth) {
        for (const prior of priorSummaries) {
          if (entry.remainingCents <= 0) break;
          if (prior.balanceDueCents === null || prior.balanceDueCents === undefined || prior.balanceDueCents <= 0) continue;
          const appliedCents = Math.min(entry.remainingCents, prior.balanceDueCents);
          entry.remainingCents -= appliedCents;
          prior.balanceDueCents -= appliedCents;
          prior.creditAppliedCents += appliedCents;
          entry.sourceSummary.creditForwardedCents += appliedCents;
          entry.paymentLedger.allocations.push({ month:prior.month, amountCents:appliedCents, kind:'carry-forward' });
          prior.creditSources.push({ paymentId:entry.paymentLedger.paymentId, originMonth:entry.paymentLedger.originMonth, paymentDate:entry.paymentLedger.date, method:entry.paymentLedger.method, receiptAmount:entry.paymentLedger.amount, amountCents:appliedCents });
        }
      }
      if (entry.remainingCents > 0) pendingCredits.push(entry);
    };
    for (const { bill, month: billMonth } of bills) {
      const key = monthAllocationKey(customer.id, billMonth);
      const summary = { customerId:customer.id, month:billMonth, billAmountCents:null, baseAmountCents:null, lateFeeCents:0, shiftingFeeCents:0, actualReceiptsCents:0, discountAppliedCents:0, sameMonthAppliedCents:0, creditAppliedCents:0, creditSources:[], balanceDueCents:null, excessGeneratedCents:0, creditForwardedCents:0, pendingCreditCents:0 };
      byCustomerMonth.set(key, summary);
      // December-paid bug fix (same phantom-credit family): one payment
      // copied onto two bills (same id, amount and date) was counted
      // twice, minting credit from money received once — count an exact
      // copy once. A reused id with different amount/date is a distinct
      // record (legacy fixtures/imports) and still counts.
      const payments = [...(bill.payments ?? [])].filter((p) => {
        // Batch29 integrator (Due residual): voided ki har shakl
        // (true/1/'true'/'yes'/'y'/'1'/'void') engine se bahar —
        // pehle sirf === true rukta tha aur 'yes' wali voided
        // adaigi balance kam kar deti thi, jabke receipts/behavior
        // usay voided gintay thay. Canonical isVoidedPayment wohi
        // hai jo baqi surfaces istemal karti hain; 'false'/'0'
        // zinda rehtay hain.
        if (isVoidedPayment(p)) return false;
        // Batch29 Due: copy pehchan paymentCopyKey (id|rakam|
        // canonical tareekh) — '2026/11/03' wali copy dugni
        // credit nahi banati; alag rakam/tareekh wali asal
        // adaigi phir bhi gintii hai.
        const copyKey = paymentCopyKey(p);
        if (copyKey) {
          if (seenPaymentIds.has(copyKey)) return false;
          seenPaymentIds.add(copyKey);
        }
        return true;
      // Batch27 QC1: same-date ordinary money settles this bill
      // BEFORE a targeted-advance reservation (the excess held back
      // from a future bill). Sorting by random id alone let the
      // reservation eat the origin bill first, freeing the ordinary
      // leg to flow into the future bill — the exact leak the
      // reservation exists to stop, and flaky by id. A lone targeted
      // advance still settles its origin bill as before (PR #488).
      }).sort((a,b) => a.date.localeCompare(b.date)
        || ((advancePaymentTargetMonth(a) ? 1 : 0) - (advancePaymentTargetMonth(b) ? 1 : 0))
        || a.id.localeCompare(b.id));
      summary.actualReceiptsCents = payments.reduce((sum,payment) => sum + effectiveCentsOf(payment), 0);
      const amount = bill.dueAmount;
      // Sharafat 18: a flagged zero bill takes the priced path below
      // (billAmountCents 0, balanceDueCents 0) — its payments still
      // become excess credit, since the bill has no capacity, but the
      // bill itself reads Paid instead of unpriced.
      if (!isPricedBill(bill)) {
        // Unpriced bill: nothing can be applied to this month yet, so the whole
        // receipt is unused credit. Hold it in pendingCredits exactly like a
        // priced bill's overpayment — otherwise an advance collected before
        // the bill was priced vanished from every later bill, the monthly
        // report and the dashboard pending-credit total.
        for (const payment of payments) {
          if (allocationExcluded(payment)) {
            byPaymentId.set(payment.id, zeroedLedger(payment, billMonth, true));
            continue;
          }
          const amountCents = effectiveCentsOf(payment);
          // SISP-43: the ticket-charge portion of the receipt is consumed
          // by the tickets — only the rest is unused credit here.
          const ticketChargeCents = paymentTicketChargeCents(payment);
          // SISP-106: the boost-charge portion is consumed by the boost
          // log the same way — it is never unused credit either.
          const addonChargeCents = paymentAddonChargeCents(payment);
          // Owner feature (2026-10-29): the manual baqaya portion of a
          // receipt is likewise consumed by the baqaya entries — only
          // the rest is unused credit here.
          const manualBaqayaCents = paymentManualBaqayaCents(payment);

          // SISP-61: on an unpriced bill a prepay's upfront discount is
          // pure coverage (nothing has been applied yet) — it joins the
          // credit in full, reserved for its target month below, so the
          // customer is credited cash + discount = the full gross.
          const prepayDiscountCents = prepayTermsOf(payment) ? safeCents(payment.discount || 0) : 0;
          const creditCents = Math.max(0, amountCents - ticketChargeCents - addonChargeCents - manualBaqayaCents) + prepayDiscountCents;
          const paymentLedger = { paymentId:payment.id, customerId:customer.id, customerNumber:customer.customerNumber, customerName:customer.name, originMonth:billMonth, date:payment.date, method:payment.method, amount:amountCents / 100, discount:payment.discount ? Number(payment.discount) : 0, discountReason:payment.discountReason || '', allocations:[], excessCents:creditCents, unappliedCreditCents:0, billUnpriced:true, ticketChargeCents, addonChargeCents, manualBaqayaCents, targetMonth:advancePaymentTargetMonth(payment), ...(prepayDiscountCents > 0 ? { prepayDiscountCreditCents:prepayDiscountCents } : {}), ...(reversalNetting.get(payment)?.reversedCents > 0 ? { reversedCents:reversalNetting.get(payment).reversedCents } : {}) };

          byPaymentId.set(payment.id, paymentLedger);
          if (creditCents > 0) {
            summary.excessGeneratedCents += creditCents;
            queueExcessCredit({ paymentLedger, sourceSummary:summary, remainingCents:creditCents, targetMonth:paymentLedger.targetMonth });
          }
        }
        applyCreditTransferOutStamps(bill, summary);
        priorSummaries.push(summary);
        continue;
      }

      const baseAmountCents = safeCents(amount);
      const lateFeeCents = safeCents(bill.lateFee || 0);
      const shiftingFeeCents = safeCents(bill.shiftingFee || 0);
      const billAmountCents = baseAmountCents + lateFeeCents + shiftingFeeCents;
      summary.billAmountCents = billAmountCents;
      summary.baseAmountCents = baseAmountCents;
      summary.lateFeeCents = lateFeeCents;
      summary.shiftingFeeCents = shiftingFeeCents;
      let dueRemainingCents = billAmountCents;
      // SISP-50: a disconnection security-deposit offset already waived
      // part of this bill (audited bill fields stamped by
      // hardware-custody.js applyDepositSettlement). It reduces the due
      // before advance credit and receipts apply — the same treatment
      // the Khata Doctor formula gives it. The field is absent on every
      // legacy bill, so all existing allocations are unchanged.
      dueRemainingCents -= Math.min(safeCents(bill.depositOffsetAmount || 0), billAmountCents);
      // SISP-111: a cross-customer advance credit transfer stamped on
      // this bill (credit-transfer.js executeCreditTransfer) satisfies
      // part of the due with another customer's advance credit — no
      // cash moved and no payment was recorded, so collection and
      // drawer totals never see it. It reduces the due after the
      // deposit offset and before advance credit and receipts apply —
      // the same treatment the Khata Doctor formula gives it. The
      // field is absent on every legacy bill, so all existing
      // allocations are unchanged.
      dueRemainingCents -= Math.min(safeCents(bill.creditTransferInAmount || 0), Math.max(0, dueRemainingCents));
      // SISP-64: a bad-debt write-off waives what is left of this bill
      // (audited bill fields stamped by bad-debt-ledger.js
      // writeOffBadDebt). It reduces the due after the deposit offset
      // and before advance credit and receipts apply — the same
      // treatment the Khata Doctor formula gives it — so collection
      // targets, the forecaster and defaulter lists stop counting
      // money the operator has declared uncollectible. The field is
      // absent on every legacy bill, so all existing allocations are
      // unchanged.
      dueRemainingCents -= Math.min(safeCents(bill.badDebtWriteOffAmount || 0), Math.max(0, dueRemainingCents));
      // FU1b: the SISP-40 referral credit and the SISP-30 outage
      // concession ride as audited bill fields exactly like the
      // deposit offset — billing-cycle.js withReferralCredit and
      // applyConcessionToBill both stamp the field WITHOUT rewriting
      // dueAmount, and receipts/Doctor subtract them — so the engine
      // must subtract them here too, before advance credit and
      // receipts apply. Without this, a bill settled by credit +
      // cash stayed 'partial' and arrearsAndAdvance carried the
      // waived amount into the next cycle as phantom arrears. Each
      // is clamped to the remaining due (the deposit line's clamp
      // against billAmountCents is the same thing at its position,
      // where the remaining due IS the bill amount), so stacked
      // waivers can never drive the due negative or inflate the
      // excess credit a receipt generates. Both fields are absent
      // on legacy bills, so existing allocations are unchanged.
      dueRemainingCents -= Math.min(safeCents(bill.referralCreditAmount || 0), dueRemainingCents);
      dueRemainingCents -= Math.min(safeCents(bill.concessionAmount || 0), dueRemainingCents);
      // Merge reconciliation (lands with FU1b): the SISP-97 feeder-host
      // bijli credit rides as the same shape of audited bill field —
      // billing-cycle stamps feederHostCreditAmount WITHOUT rewriting
      // dueAmount and the receipt surfaces subtract it — so the engine
      // subtracts it here too, clamped to the remaining due, or the
      // host's next cycle would carry phantom arrears equal to the
      // credit. Absent on legacy bills, so existing allocations are
      // unchanged.
      dueRemainingCents -= Math.min(safeCents(bill.feederHostCreditAmount || 0), dueRemainingCents);
      // Polish #23: the first-month tag rides as the same shape of
      // audited bill field — applyFirstMonthWaiverToBill stamps
      // firstMonthWaivedAmount WITHOUT rewriting dueAmount and the
      // receipt surfaces subtract it — so the engine subtracts it here
      // too, clamped to the remaining due, or the tagged customer would
      // stay in the due list and the next cycle would carry phantom
      // arrears equal to the waived month. Absent on legacy bills, so
      // existing allocations are unchanged.
      dueRemainingCents -= Math.min(safeCents(bill.firstMonthWaivedAmount || 0), dueRemainingCents);
      // Advance month targeting: a targeted credit is RESERVED for its
      // month — the loop below skips it while its target is still in
      // the future, so it can never settle an earlier bill. This bill
      // is the first priced bill at or after the target month, so the
      // reservation ends here (before any application): the credit
      // applies to this bill below like any other, and whatever
      // remains afterwards flows onward as ordinary credit — the
      // money was FOR this month, not locked to it forever.
      for (const credit of pendingCredits) {
        if (credit.targetMonth && credit.targetMonth <= billMonth) credit.targetMonth = null;
      }
      for (const credit of pendingCredits) {
        if (dueRemainingCents <= 0) break;
        if (credit.targetMonth) continue;
        const appliedCents = Math.min(credit.remainingCents, dueRemainingCents);
        if (appliedCents <= 0) continue;
        credit.remainingCents -= appliedCents;
        dueRemainingCents -= appliedCents;
        summary.creditAppliedCents += appliedCents;
        credit.sourceSummary.creditForwardedCents += appliedCents;
        credit.paymentLedger.allocations.push({ month:billMonth, amountCents:appliedCents, kind:'carry-forward' });
        summary.creditSources.push({ paymentId:credit.paymentLedger.paymentId, originMonth:credit.paymentLedger.originMonth, paymentDate:credit.paymentLedger.date, method:credit.paymentLedger.method, receiptAmount:credit.paymentLedger.amount, amountCents:appliedCents });
      }
      for (let index = pendingCredits.length - 1; index >= 0; index--) if (pendingCredits[index].remainingCents <= 0) pendingCredits.splice(index, 1);

      let sameMonthReceiptCapacityCents = dueRemainingCents;
      for (const payment of payments) {
        if (allocationExcluded(payment)) {
          byPaymentId.set(payment.id, zeroedLedger(payment, billMonth, false));
          continue;
        }
        const amountCents = effectiveCentsOf(payment);
        // SISP-43: only the bill portion of the receipt can settle this
        // bill or become credit — the ticket-charge portion is already
        // spent on the tickets named in the payment's stamp.
        // Owner feature (2026-10-29): the manual baqaya portion named in
        // the payment's stamp is likewise already spent on the baqaya
        // entries — it is never bill money and never becomes credit.
        const ticketChargeCents = paymentTicketChargeCents(payment);
        const manualBaqayaCents = paymentManualBaqayaCents(payment);
        // SISP-106: the boost-charge portion is spent on the boosts
        // named in the payment's stamp, exactly like the ticket portion.
        const addonChargeCents = paymentAddonChargeCents(payment);
        const billPortionCents = Math.max(0, amountCents - ticketChargeCents - addonChargeCents - manualBaqayaCents);
        const discountCents = safeCents(payment.discount || 0);
        const paymentLedger = { paymentId:payment.id, customerId:customer.id, customerNumber:customer.customerNumber, customerName:customer.name, originMonth:billMonth, date:payment.date, method:payment.method, amount:amountCents / 100, discount:payment.discount ? Number(payment.discount) : 0, discountReason:payment.discountReason || '', allocations:[], excessCents:0, unappliedCreditCents:0, billUnpriced:false, ticketChargeCents, addonChargeCents, manualBaqayaCents, targetMonth:advancePaymentTargetMonth(payment), ...(reversalNetting.get(payment)?.reversedCents > 0 ? { reversedCents:reversalNetting.get(payment).reversedCents } : {}) };

        byPaymentId.set(payment.id, paymentLedger);

        // SISP-61: a prepay's upfront discount is NOT a discount on
        // this bill — it is part of the multi-month coverage the
        // customer bought. It is therefore never applied against the
        // origin bill's capacity (where any remainder would vanish);
        // instead it converts in full into reserved pending credit
        // below, alongside the cash excess, under the payment's month
        // reservation. That is what credits the FULL gross: cash
        // settles what it settles, and cash remainder + discount ride
        // forward as coverage. Every non-prepay payment keeps the
        // same-month discount rule exactly as before.
        const prepayDiscountCents = prepayTermsOf(payment) ? discountCents : 0;
        if (prepayDiscountCents > 0) paymentLedger.prepayDiscountCreditCents = prepayDiscountCents;
        const appliedDiscountCents = prepayDiscountCents > 0 ? 0 : Math.min(discountCents, sameMonthReceiptCapacityCents);
        if (appliedDiscountCents > 0) {
          paymentLedger.allocations.push({ month:billMonth, amountCents:appliedDiscountCents, kind:'discount' });
          summary.discountAppliedCents += appliedDiscountCents;
          sameMonthReceiptCapacityCents -= appliedDiscountCents;
          dueRemainingCents -= appliedDiscountCents;
        }

        const appliedCents = Math.min(billPortionCents, sameMonthReceiptCapacityCents);
        if (appliedCents > 0) {
          paymentLedger.allocations.push({ month:billMonth, amountCents:appliedCents, kind:'same-month' });
          summary.sameMonthAppliedCents += appliedCents;
          sameMonthReceiptCapacityCents -= appliedCents;
          dueRemainingCents -= appliedCents;
        }
        const excessCents = billPortionCents - appliedCents;
        const forwardedCents = excessCents + prepayDiscountCents;
        if (forwardedCents > 0) {
          paymentLedger.excessCents = excessCents;
          summary.excessGeneratedCents += forwardedCents;
          // A prepay's discount portion is targeted coverage by
          // construction (prepayTermsOf needs a targetMonth), so the
          // arrears-first queue exempts it via the targetMonth check.
          queueExcessCredit({ paymentLedger, sourceSummary:summary, remainingCents:forwardedCents, targetMonth:paymentLedger.targetMonth });
        }
      }
      applyCreditTransferOutStamps(bill, summary);
      summary.balanceDueCents = Math.max(0, dueRemainingCents);
      priorSummaries.push(summary);
    }
    for (const credit of pendingCredits) {
      if (credit.remainingCents <= 0) continue;
      credit.sourceSummary.pendingCreditCents += credit.remainingCents;
      credit.paymentLedger.unappliedCreditCents += credit.remainingCents;
    }
  }
  // Batch23: lookup bhi canonical — '2026-1' poochho ya '2026-01',
  // ek hi summary milti hai; namumkin mahina hamesha khaali.
  return { byPaymentId, byCustomerMonth, forMonth:(customerId, month) => {
    const canonical = canonicalBillMonth(month);
    return canonical ? byCustomerMonth.get(monthAllocationKey(customerId, canonical)) : undefined;
  } };
}

const calculatePaymentAllocationsCache = memoSlot();
// Sharafat 83: memoised — pure function of state, so the key is (state
// identity, ledger version) with no day: allocations have no clock
// input (prep §2.4), and reading the wall clock inside this builder
// would make the cache depend on call time instead of the caller's
// date. Every other memoised builder in this file calls this one, so
// they all reuse the same cached allocations for free.
export function calculatePaymentAllocations(state) {
  if (memoMatches(calculatePaymentAllocationsCache, state, ledgerVersion, '', '')) return calculatePaymentAllocationsCache.value;
  return memoStore(calculatePaymentAllocationsCache, state, ledgerVersion, '', '', calculatePaymentAllocationsCompute(state));
}

function billStatusWithAllocations(customer, bill, allocations) {
  return derivedBillStatus(customer, bill, allocations);
}

export function effectiveBillStatus(customer, bill, referenceDate = new Date()) {
  const status = billStatusWithAllocations(customer, bill, calculatePaymentAllocations({ customers:[customer] }));
  return status === 'paid' ? 'received' : status === 'not-set' ? 'not-recorded' : 'pending';
}

function listTransactionsCompute(state, { customerQuery, date, recencyDays }, referenceDate) {
  const query = String(customerQuery).trim().toLocaleLowerCase();
  const windowDays = recencyDays === null || recencyDays === undefined || recencyDays === '' || recencyDays === 'all' ? null : Number(recencyDays);
  if (windowDays !== null && ![7, 30, 90].includes(windowDays)) throw new Error('Choose All history, Last 7 days, Last 30 days, or Last 90 days.');
  const throughDate = windowDays === null ? null : dateKey(referenceDate);
  const fromDate = windowDays === null ? null : offsetDateKey(throughDate, 1 - windowDays);
  const allocations = calculatePaymentAllocations(state);
  return state.customers.flatMap(customer => (customer.bills ?? []).flatMap(bill => (bill.payments ?? []).map(payment => ({
    id: payment.id,
    paymentId: payment.id,
    // SISP-34: voided rows stay listed as history; totals skip them.
    voided: isVoidedPayment(payment),
    // Advance tag (legacy payments carry no kind and read as normal).
    isAdvance: isAdvancePayment(payment),
    // Advance month target (sanitized; null when untargeted) so the
    // Transactions list can show "Advance · for November 2026".
    targetMonth: advancePaymentTargetMonth(payment),
    customerId: customer.id,
    customerNumber: customer.customerNumber,
    customerName: customer.name,
    customerServiceStatus: serviceStatusBucket(customer),
    // Sharafat 62: the archived flag rides the row (like buildMonthlyReport)
    // so the Transactions list can mark an archived customer's payments
    // without a roster scan per row. No filter: the list MARKS, it does
    // not exclude — the ledger's audit surface keeps every row.
    archived: isArchivedCustomer(customer),
    customerPhone: customer.phone,
    customerAddress: customer.address,
    month: bill.month,
    billAmount: bill.dueAmount ?? null,
    balanceDueCents: allocations.forMonth(customer.id, bill.month)?.balanceDueCents ?? null,
    billDueDate: bill.dueDate ?? null,
    status: billStatusWithAllocations(customer, bill, allocations),
    date: payment.date,
    // Plan 396: the recorded-at stamp rides the transaction row so
    // the on-device queue can show the time a payment was recorded
    // and order today newest first — sanitized the same way as the
    // payer name and capped at the same 64.
    recordedAt: String(payment.recordedAt ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 64),
    amount: Number(payment.amount),
    method: payment.method,
    // Recent collected 4 fixes (2026-12-06, parent decision D2(ii)):
    // the split link rides the transaction row so the Recent list
    // can sum a split collection's two legs into ONE collected
    // amount — a shared group id (trimmed, else null) + leg 1 | 2
    // (else null). Additive only: no other row field changes, and
    // the search matcher reads an explicit field list, so these
    // fields never change a search hit.
    splitGroupId: typeof payment.splitGroupId === 'string' && payment.splitGroupId.trim() ? payment.splitGroupId.trim() : null,
    splitLeg: payment.splitLeg === 1 || payment.splitLeg === 2 ? payment.splitLeg : null,
    paidBy: String(payment.paidBy ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 100),
    // Plan 380: the method-detail note rides the transaction row so the
    // Transactions list can show the wallet/bank reference and the
    // sender's last digits where given — sanitized the same way as the
    // payer name, the reference capped at the 64 the validator keeps.
    transactionId: String(payment.transactionId ?? payment.reference ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 64),
    // Plan 392: the receipt number rides the transaction row so the
    // Transactions list can find a transaction by its receipt number
    // and show the number on the row — the stored number first, then
    // the stored permanent number, sanitized the same way as the
    // payer name and capped at the same 64.
    receiptNumber: String(payment.receiptNumber ?? payment.permanentReceiptNumber ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 64),
    // QC receipt numbering: the global sequence rides the transaction
    // row so the Transactions list can find a transaction by its
    // sequence and the finder can match it (same ride as Plan 392's
    // receipt number above) — a positive integer, else null.
    receiptSequence: Number.isSafeInteger(payment.receiptSequence) && payment.receiptSequence > 0 ? payment.receiptSequence : null,
    senderTitle: String(payment.senderTitle ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 100),
    senderDigits: String(payment.senderDigits ?? '').replace(/\D/g, '').slice(-4),
    // Plan 379: the collection note rides the transaction row so the
    // Transactions list can show who collected the payment, where, and
    // in which mohalla — sanitized the same way as the payer name.
    collectedBy: String(payment.collectedBy ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 100),
    collectionPlace: normalizeCollectionPlace(payment.collectionPlace),
    collectionMohalla: String(payment.collectionMohalla ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 60),
    // Plan 383: the same-day correction note rides the transaction row
    // so the Transactions list can show the note beside the original
    // entry, with its date — sanitized by the same reader the display
    // uses, so a damaged record reads as no note.
    sameDayCorrection: sameDayCorrectionNoteOf(payment),
    // Plan 384: the reversal link rides the transaction row so the
    // Transactions list can show the original its reversal and the
    // reversal its original — sanitized by the same reader the
    // display uses, so a damaged record reads as no link.
    reversalLink: reversalLinkOf(payment),
    // Plan 386: the overpayment choice rides the transaction row so
    // the Transactions list can show the choice and the extra amount
    // beside the entry — sanitized by the same reader the display
    // uses, so a damaged record reads as no choice.
    overpaymentChoice: overpaymentChoiceOf(payment),
    // Plan 395: the excess cash note rides the transaction row so
    // the Transactions list can show the extra amount and its stated
    // purpose beside the entry — sanitized by the same reader the
    // display uses, so a damaged record reads as no note.
    excessCashNote: excessCashNoteOf(payment),
    // Plan 397: the large-cash approval rides the transaction row so
    // the Transactions list can show the owner's approval beside the
    // entry — sanitized by the same reader the display uses, so a
    // damaged record reads as no approval.
    largeCashApproval: largeCashApprovalOf(payment),
    // Plan 398: the category tag rides the transaction row so the
    // Transactions list can filter by it and show it beside the
    // entry — sanitized by the same reader the display uses, so a
    // damaged record reads as 'other'.
    categoryTag: transactionCategoryTagOf(payment),
    // Plan 399: the promise-payment link rides the transaction row
    // so the Transactions list can show which promise the payment
    // fulfilled — sanitized by the same reader the display uses,
    // so a damaged record reads as no link.
    promiseLink: promisePaymentLinkOf(payment),
    // Plan 389: the Urdu-script note rides the transaction row so
    // the Transactions list can show the note exactly as written
    // beside the entry — sanitized by the same reader the display
    // uses, so a damaged record reads as no note.
    urduNote: urduNoteOf(payment),
    // Plan 393: the cross-payment note rides the transaction row so
    // the Transactions list and the payer's own profile can show who
    // paid for whose account — sanitized by the same reader the
    // display uses, so a damaged record reads as no note.
    crossPayment: crossPaymentNoteOf(payment),
    allocation:allocations.byPaymentId.get(payment.id)
  })))).filter(row => transactionMatchesQuery(row, query) && (!date || row.date === date) && (windowDays === null || (row.date >= fromDate && row.date <= throughDate)))
    .sort((a, b) => b.date.localeCompare(a.date) || a.customerName.localeCompare(b.customerName) || b.month.localeCompare(a.month) || a.paymentId.localeCompare(b.paymentId));
}

const listTransactionsCache = memoSlot();
// Sharafat 83: memoised by an options-normalised key: (state identity,
// ledger version, reference-date day, normalised options). The four
// unfiltered calls in renderTransactions share one key and collapse to
// 1 walk; the filtered main call gets its own key when a query/date/
// recency filter is active, and FOLDS to the unfiltered key when all
// its filters are empty (empty query + empty date + null/'all' recency
// are no-ops inside listTransactions) — so the common case is 1 walk
// per render and the filtered case is 2. When no recency window is
// active the result does not depend on referenceDate at all, so the
// day is '' and the unfiltered calls fold regardless of which Date
// object each call constructed.
export function listTransactions(state, { customerQuery = '', date = '', recencyDays = null } = {}, referenceDate = new Date()) {
  const query = String(customerQuery).trim().toLocaleLowerCase();
  const windowDays = recencyDays === null || recencyDays === undefined || recencyDays === '' || recencyDays === 'all' ? null : Number(recencyDays);
  const day = windowDays === null ? '' : memoDay(referenceDate);
  const extra = JSON.stringify([query, date ? String(date) : '', windowDays]);
  if (memoMatches(listTransactionsCache, state, ledgerVersion, day, extra)) return listTransactionsCache.value;
  return memoStore(listTransactionsCache, state, ledgerVersion, day, extra, listTransactionsCompute(state, { customerQuery, date, recencyDays }, referenceDate));
}

export function buildMonthlyReport(state, { month = monthsForHistory()[0], statusFilter = 'all', customerQuery = '', includeArchived = false } = {}, referenceDate = new Date()) {
  checkMonth(month, referenceDate);
  if (statusFilter === 'unpaid') statusFilter = 'pending';
  if (!['all', 'paid', 'pending', 'partial', 'not-set', 'outstanding'].includes(statusFilter)) throw new Error('Choose All, Paid, Pending, Partial, Outstanding, or Not set.');
  const allocations = calculatePaymentAllocations(state);
  return state.customers.filter(customer => customerMatchesQuery(customer, customerQuery, allocations)).map(customer => {
    const bill = dedupedCustomerMonthBills(customer).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
    const configuredAmount = bill?.dueAmount ?? null;
    const amountReceived = recordedAmount(bill);
    const allocation = bill ? allocations.byCustomerMonth.get(monthAllocationKey(customer.id, month)) : null;
    let status = 'not-set';
    let balanceDue = null;
    let billAmount = null;
    let excessAmount = null;
    const creditApplied = moneyValue(allocation?.creditAppliedCents ?? 0);
    const creditForwarded = moneyValue(allocation?.creditForwardedCents ?? 0);
    const pendingCreditSources = [...allocations.byPaymentId.values()]
      .filter(source => source.customerId === customer.id && source.unappliedCreditCents > 0)
      .map(source => ({ paymentId:source.paymentId, originMonth:source.originMonth, paymentDate:source.date, method:source.method, receiptAmount:source.amount, amountCents:source.unappliedCreditCents, targetMonth:source.targetMonth ?? null }));
    const creditPending = moneyValue(pendingCreditSources.reduce((sum, source) => sum + source.amountCents, 0));
    if (isPricedBill(bill)) {
      billAmount = moneyValue(moneyCents(configuredAmount));
      excessAmount = moneyValue(allocation?.excessGeneratedCents ?? 0);
      balanceDue = moneyValue(allocation?.balanceDueCents ?? moneyCents(billAmount));
      status = billStatusWithAllocations(customer, bill, allocations);
    }
    return {
      customerId:customer.id,
      customerNumber:customer.customerNumber,
      customerName:customer.name,
      archived:isArchivedCustomer(customer),
      serviceStatus:serviceStatusBucket(customer),
      packageSpeed:customer.packageSpeed || '',
      ispProvider:customer.ispProvider || '',
      // Raw saved area/mohalla for the Area Analytics drill-down (app.js
      // filters by canonicalMohalla, so spelling variants stay together).
      area:String(customer.area ?? customer.mohalla ?? '').trim(),
      monthlySellingAmount:customer.monthlySellingAmount,
      month,
      dueDate:bill?.dueDate ?? null,
      billAmount,
      amountReceived,
      balanceDue,
      excessAmount,
      creditApplied,
      creditSources:allocation?.creditSources ?? [],
      creditForwarded,
      creditPending,
      pendingCreditSources,
      status
    };
  }).filter(row => {
    // Sharafat 45: the monthly report is the live book by default — an
    // archived customer's bill no longer inflates the rows, the count or
    // the totals. The Archived toggle passes includeArchived: true; the row
    // keeps its `archived` flag so the tag still marks it on that path.
    if (!includeArchived && row.archived) return false;
    return statusFilter === 'all' || (statusFilter === 'outstanding' ? row.status === 'pending' || row.status === 'partial' : row.status === statusFilter);
  });
}

// Batch22 Dashboard (Chief, 2026-12-29): ek mahinay ka pending,
// EK hi definition har jagah — Dashboard live satar, dues breakdown
// aur mehfooz monthly closing snapshot teeno yahi gintay hain, taake
// live figure closing par badal na jaye. Definition: ghair-archived
// customer ke us mahinay ke priced bill ka allocation balanceDueCents
// (sirf > 0). Archived bill bahar hai (Total Dues ki purani definition
// ki tarah); allocation na mile ya balance null ho to 0 — poori due
// andazay se kabhi nahi gharri jati. Manual baqaya is mein nahi hai
// (woh purana/manual satar mein alag gina jata hai). Baqi closing
// metrics (billed/collection/billCount) achhootay hain.
export function monthPendingCents(state, month, allocations = calculatePaymentAllocations(state)) {
  let pendingCents = 0;
  let pendingBillCount = 0;
  // Batch23: canonical mahina + customer-mahina dedupe — duplicate
  // satar par wahi summary do dafa nahi judti, '2026-1' wahi mahina
  // hai, namumkin mahina kabhi pending nahi banta.
  const canonical = canonicalBillMonth(month);
  if (!canonical) return { pendingCents, pendingBillCount };
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object' || isArchivedCustomer(customer)) continue;
    for (const { month: billMonth, bill } of dedupedCustomerMonthBills(customer)) {
      if (billMonth !== canonical) continue;
      if (!isPricedBill(bill)) continue;
      const balance = allocations?.byCustomerMonth?.get(monthAllocationKey(customer.id, canonical))?.balanceDueCents;
      if (typeof balance === 'number' && balance > 0) {
        pendingCents += balance;
        pendingBillCount += 1;
      }
    }
  }
  return { pendingCents, pendingBillCount };
}

function monthlyClosingMetrics(state, month, allocations = calculatePaymentAllocations(state)) {
  // Batch23: billed/billCount bhi deduped canonical mahinay par —
  // duplicate satar billed dugna nahi karti, '2026-1' usi mahinay
  // mein gintaa hai, namumkin mahina bahar hai.
  const bills = state.customers.flatMap(customer => dedupedCustomerMonthBills(customer)
    .filter(({ month: billMonth }) => billMonth === month)
    .map(({ bill }) => ({ customer, bill })));
  // Sharafat 18: flagged zero bills count as priced (billedAmount is
  // unaffected — they add Rs 0 — and their balanceDueCents is 0, so
  // they never count as pending).
  const pricedBills = bills.filter(({ bill }) => isPricedBill(bill));
  // Batch22: pending wahi ek definition jo live Dashboard gintaa hai
  // (monthPendingCents) — archived bahar, allocation na mile to 0.
  const { pendingCents, pendingBillCount } = monthPendingCents(state, month, allocations);
  // Batch23: duplicate bill satar par copy shuda receipt (wahi id,
  // rakam, tareekh) collection dugna nahi karti — engine ka wahi
  // exact-copy qaida. Alag id wali asal adaigiyan sab gintii hain.
  const payments = state.customers.flatMap(customer => {
    const seenCopies = new Set();
    return (customer.bills ?? []).flatMap(bill => (bill.payments ?? []).filter(payment => {
      // Batch27: KPI Month/closing tareekh canonical parhta hai —
      // '2026/12/30' wali receipt is mahinay ki hai, ghayab nahi;
      // copy pehchan bhi canonical tareekh par hai.
      if (isVoidedPayment(payment) || canonicalPaymentDate(payment?.date)?.slice(0, 7) !== month) return false;
      // Batch24: baghair reversal link negative kharab satar hai —
      // collection nahi ghatati; asal reversal apnay mahinay net hai.
      if (moneyCents(payment.amount) < 0 && reversalLinkOf(payment) === null) return false;
      const copyKey = paymentCopyKey(payment);
      if (copyKey) {
        if (seenCopies.has(copyKey)) return false;
        seenCopies.add(copyKey);
      }
      return true;
    }));
  });
  const expenses = (state.expenses ?? []).filter(expense => typeof expense.date === 'string' && expense.date.slice(0, 7) === month);
  const collectionCents = payments.reduce((sum, payment) => sum + moneyCents(payment.amount), 0);
  const expenseCents = expenses.reduce((sum, expense) => sum + moneyCents(expense.amount), 0);
  return {
    totalCustomers:state.customers.filter(customer => !isArchivedCustomer(customer)).length,
    activeCustomerCount:state.customers.filter(customer => !isArchivedCustomer(customer) && serviceStatusBucket(customer) === 'active').length,
    offlineCustomerCount:state.customers.filter(customer => !isArchivedCustomer(customer) && serviceStatusBucket(customer) === 'offline').length,
    notSetCustomerCount:state.customers.filter(customer => !isArchivedCustomer(customer) && serviceStatusBucket(customer) === 'not-set').length,
    archivedCustomerCount:state.customers.filter(customer => isArchivedCustomer(customer)).length,
    billCount:bills.length,
    pricedBillCount:pricedBills.length,
    unpricedBillCount:bills.length - pricedBills.length,
    billedAmount:moneyValue(pricedBills.reduce((sum, row) => sum + moneyCents(row.bill.dueAmount), 0)),
    paymentCount:payments.length,
    collection:moneyValue(collectionCents),
    pendingBillCount,
    pending:moneyValue(pendingCents),
    expenseCount:expenses.length,
    expenses:moneyValue(expenseCents),
    profit:moneyValue(collectionCents - expenseCents)
  };
}

function buildMonthlyClosingSnapshotCompute(state, month, closedAt) {
  if (!validMonthString(month)) throw new Error('Choose a valid month for the closing snapshot.');
  const allocations = calculatePaymentAllocations(state);
  const metrics = monthlyClosingMetrics(state, month, allocations);
  const previousMonth = shiftMonth(month, -1);
  const savedPrevious = (state.monthlyClosings ?? []).find(snapshot => snapshot.month === previousMonth);
  const previous = savedPrevious ?? monthlyClosingMetrics(state, previousMonth, allocations);
  const previousMonthComparison = {
    month:previousMonth,
    source:savedPrevious ? 'saved-snapshot' : 'local-ledger',
    activeCustomerCount:previous.activeCustomerCount,
    offlineCustomerCount:previous.offlineCustomerCount,
    notSetCustomerCount:previous.notSetCustomerCount,
    archivedCustomerCount:previous.archivedCustomerCount,
    billedAmount:previous.billedAmount,
    collection:previous.collection,
    pending:previous.pending,
    expenses:previous.expenses,
    profit:previous.profit
  };
  return { month, savedAt:localDateTimeValue(closedAt), ...metrics, previousMonthComparison };
}

const buildMonthlyClosingSnapshotCache = memoSlot();
// Sharafat 83: memoised — pure function of (state, month, closedAt).
// The key carries the month plus the closedAt day, because savedAt is
// clock-derived (localDateTimeValue(closedAt)); memoising across days
// would freeze the stamp. A closing save changes state, so it bumps
// the version — no separate key is needed for monthlyClosings.
export function buildMonthlyClosingSnapshot(state, month, closedAt = new Date()) {
  const day = memoDay(closedAt);
  if (memoMatches(buildMonthlyClosingSnapshotCache, state, ledgerVersion, day, month)) return buildMonthlyClosingSnapshotCache.value;
  return memoStore(buildMonthlyClosingSnapshotCache, state, ledgerVersion, day, month, buildMonthlyClosingSnapshotCompute(state, month, closedAt));
}

export function saveMonthlyClosing(state, month, closedAt = new Date()) {
  const snapshot = buildMonthlyClosingSnapshot(state, month, closedAt);
  const monthlyClosings = [...(state.monthlyClosings ?? []).filter(row => row.month !== month), snapshot].sort((a, b) => b.month.localeCompare(a.month));
  return { ...state, monthlyClosings };
}

// Offline PWAs cannot run while closed: save the prior calendar month the first time
// the owner opens the app in a new month. Existing closes are immutable.
// Batch23 Dashboard (Chief, 2026-12-29): app kai mahinay band rahi
// ho to sirf pichhla mahina band karne se darmiyan ke mahinay
// hamesha ghayab reh jatay thay (report Sep se seedha Dec par
// koodti thi, cumulative adhoora). Ab mehfooz closingon ke baad ke
// tamam ghayab pichhlay mahinay tartib se (purana pehle) band
// hotay hain — Jan 2027 mein khulay to Oct, Nov, Dec 2026 teeno —
// har ek wahi Batch22 definition (monthPendingCents) par, aur
// previousMonthComparison pichhli mehfooz closing se judta hai.
// Pehli dafa (koi mehfooz closing nahi) purana qaida barqarar hai:
// sirf pichhla mahina, taake qadeem mahinon ka snapshot aaj ke
// ledger se andazay se na gharray — woh report mein record-nahi
// satar ban kar dikhtay hain. Had: ek dafa mein zyada se zyada
// MONTH_LIMIT mahinay; us se puranay khaali mahinay record-nahi
// rehtay hain, khamoshi se nahi bhartay.
export function autoClosePreviousMonth(state, referenceDate = new Date()) {
  const previousMonth = shiftMonth(monthKey(referenceDate), -1);
  const savedMonths = new Set((Array.isArray(state.monthlyClosings) ? state.monthlyClosings : [])
    .map(snapshot => canonicalBillMonth(snapshot?.month))
    .filter(Boolean));
  let startMonth = previousMonth;
  if (savedMonths.size) {
    const earliestSaved = [...savedMonths].sort()[0];
    const capStart = shiftMonth(previousMonth, -(MONTH_LIMIT - 1));
    startMonth = earliestSaved < capStart ? capStart : earliestSaved;
    if (startMonth > previousMonth) startMonth = previousMonth;
  }
  let next = state;
  for (let month = startMonth; month <= previousMonth; month = shiftMonth(month, 1)) {
    if (savedMonths.has(month)) continue;
    next = saveMonthlyClosing(next, month, referenceDate);
    savedMonths.add(month);
  }
  return next;
}

export function customerPackageProfit(customer) {
  if (customer?.monthlyPurchaseCost === null || customer?.monthlyPurchaseCost === undefined || customer?.monthlySellingAmount === null || customer?.monthlySellingAmount === undefined) return null;
  return moneyValue(moneyCents(customer.monthlySellingAmount) - moneyCents(customer.monthlyPurchaseCost));
}

/**
 * Collections count actual payment entries only and are grouped by their payment dates.
 * The 24-month window is based on retained bill months. Total dues is the
 * shared outstanding figure (engine balanceDueCents > 0 over ALL bill
 * months — no 24-month window — plus unpaid manual baqaya, non-archived
 * customers only): the same figure Quick Collect shows, so the two
 * screens agree by construction. Generated bills retain price snapshots;
 * derived credits from excess receipts roll forward to later generated
 * bills and are never counted as new cash. A bill marked received closes its due
 * but never creates a collection entry.
 * Expected monthly package profit is selling amount minus provider purchase cost for complete profiles.
 */
function calculateDashboardCompute(state, referenceDate) {
  const retainedMonths = new Set(monthsForHistory(referenceDate));
  const allocations = calculatePaymentAllocations(state);
  const currentMonth = monthKey(referenceDate);
  const previousMonth = shiftMonth(currentMonth, -1);
  const today = dateKey(referenceDate);
  let totalCollectionCents = 0;
  let todayCollectionCents = 0;
  let previousMonthCollectionCents = 0;
  let totalDueCents = 0;
  let currentMonthDueCents = 0;
  let expectedMonthlyPackageProfitCents = 0;
  let expectedMonthlyProviderCostCents = 0;
  const pendingCreditCents = [...allocations.byPaymentId.values()].reduce((sum, receipt) => sum + (receipt.unappliedCreditCents ?? 0), 0);
  let unpricedBillCount = 0;
  let completeProfitProfiles = 0;
  let customersMissingProviderCost = 0;
  const providerGroups = new Map();

  for (const customer of state.customers) {
    if (!isArchivedCustomer(customer)) {
      const profit = customerPackageProfit(customer);
      if (profit !== null) {
        completeProfitProfiles++;
        expectedMonthlyPackageProfitCents += moneyCents(profit);
      }
      const providerName = String(customer.ispProvider ?? '').trim();
      const cost = customer.monthlyPurchaseCost;
      const hasCost = !(cost === null || cost === undefined || cost === '' || !Number.isFinite(Number(cost)) || Number(cost) < 0);
      if (!hasCost) customersMissingProviderCost++;
      if (providerName || hasCost) {
        const provider = providerName || 'Provider name not set';
        const providerKey = provider.toLocaleLowerCase();
        const group = providerGroups.get(providerKey) ?? { provider, expectedMonthlyCostCents:0, profilesWithCost:0, profilesMissingCost:0 };
        if (!providerName && group.provider !== 'Provider name not set') group.provider = provider;
        if (hasCost) {
          const cents = moneyCents(cost);
          group.expectedMonthlyCostCents += cents;
          group.profilesWithCost++;
          expectedMonthlyProviderCostCents += cents;
        } else {
          group.profilesMissingCost++;
        }
        providerGroups.set(providerKey, group);
      }
    }

    const bills = Array.isArray(customer.bills) ? customer.bills : [];
    // Batch23: retained/current hisaab deduped canonical mahinon par
    // hai; collection asal receipts par rehta hai (har satar ki
    // adaigi tareekh se gintii hai), sirf mahina canonical parha jata
    // hai taake '2026-1' ki receipt retained window se bahar na ho.
    const retainedBills = dedupedCustomerMonthBills(customer)
      .filter(({ month }) => retainedMonths.has(month));
    // Batch24 Dashboard: copy receipt (wahi id, rakam, tareekh)
    // duplicate bill satar par dugna nahi gintii — Today/total/
    // pichhla mahina wahi ek sach jo closing snapshot (Batch23)
    // aur allocation engine gintay hain. Alag id, ya wahi id
    // alag rakam/tareekh wali asal adaigi sab gintii hai.
    const seenCopyReceipts = new Set();
    for (const bill of bills) for (const payment of bill.payments ?? []) {
      // FU4: SISP-34 voided receipts are history, not collected cash.
      if (isVoidedPayment(payment)) continue;
      if (moneyCents(payment?.amount) < 0 && reversalLinkOf(payment) === null) continue;
      const copyKey = paymentCopyKey(payment);
      if (copyKey) {
        if (seenCopyReceipts.has(copyKey)) continue;
        seenCopyReceipts.add(copyKey);
      }
      const paymentCents = moneyCents(payment.amount);
      if (retainedMonths.has(canonicalBillMonth(bill.month))) totalCollectionCents += paymentCents;
      // Batch27: Today/pichhla mahina canonical tareekh par —
      // '2026/12/30' aaj hai, KPI Month/closing wala ek sach.
      const paymentDate = canonicalPaymentDate(payment?.date);
      if (paymentDate === today) todayCollectionCents += paymentCents;
      if (paymentDate?.slice(0, 7) === previousMonth) previousMonthCollectionCents += paymentCents;
    }
    // Dashboard TOTAL DUES uses the app's shared outstanding figure
    // (manual-baqaya.js header rule: every surface reads its dues
    // through totalOutstandingFigures so the baqaya is added exactly
    // once, in exactly the same way, everywhere). The old loop below
    // summed retained-month bills only: it omitted manual baqaya
    // entirely (dashboard 87,300 / 47 vs Quick Collect 92,100 / 49 on
    // the owner's ledger, 2026-12-09) and it counted archived
    // customers' bills while the count subtitle excluded them. Inline
    // here — manual-baqaya.js imports from core.js, so importing
    // totalOutstandingFigures would be circular; these are the same
    // two lines (engine balanceDueCents > 0 over ALL bills, no
    // 24-month window, + manualBaqayaOutstandingCents).
    if (!isArchivedCustomer(customer)) {
      let customerDueCents = 0;
      // Batch23: har canonical mahina ek dafa — duplicate Dec satar
      // KPI ko profile se dugna nahi karti (Dec 2000 do satar:
      // KPI 2000, profile 2000).
      for (const { month } of dedupedCustomerMonthBills(customer)) {
        const summary = allocations.forMonth(customer.id, month);
        if (summary?.balanceDueCents > 0) customerDueCents += summary.balanceDueCents;
      }
      totalDueCents += customerDueCents + manualBaqayaOutstandingCents(customer);
    }
    for (const { month, bill } of retainedBills) {
      const amount = bill.dueAmount;
      if (!isPricedBill(bill)) {
        unpricedBillCount++;
        continue;
      }
      const allocation = allocations.byCustomerMonth.get(monthAllocationKey(customer.id, month));
      const outstandingCents = allocation?.balanceDueCents ?? moneyCents(amount);
      // currentMonthDue stays bill-only current-month ("this month's
      // due") — it is a different figure from total dues and is unchanged.
      if (month === currentMonth) currentMonthDueCents += outstandingCents;
    }

  }

  const activeCustomers = state.customers.filter(customer => !isArchivedCustomer(customer));
  const incompleteProfitProfiles = activeCustomers.length - completeProfitProfiles;
  return {
    totalCustomers: activeCustomers.length,
    archivedCustomers:state.customers.length - activeCustomers.length,
    activeServiceCount:activeCustomers.filter(customer => serviceStatusBucket(customer) === 'active').length,
    offlineServiceCount:activeCustomers.filter(customer => serviceStatusBucket(customer) === 'offline').length,
    unsetServiceCount:activeCustomers.filter(customer => serviceStatusBucket(customer) === 'not-set').length,
    totalCollection: moneyValue(totalCollectionCents),
    totalDue: moneyValue(totalDueCents),
    todayCollection: moneyValue(todayCollectionCents),
    previousMonthCollection: moneyValue(previousMonthCollectionCents),
    currentMonthDue: moneyValue(currentMonthDueCents),
    pendingCredit: moneyValue(pendingCreditCents),
    expectedMonthlyPackageProfit: moneyValue(expectedMonthlyPackageProfitCents),
    expectedMonthlyProviderCost:moneyValue(expectedMonthlyProviderCostCents),
    customersMissingProviderCost,
    providerCostBreakdown:[...providerGroups.values()].sort((a,b) => a.provider.localeCompare(b.provider)).map(group => ({ provider:group.provider, expectedMonthlyCost:moneyValue(group.expectedMonthlyCostCents), profilesWithCost:group.profilesWithCost, profilesMissingCost:group.profilesMissingCost })),
    currentMonth,
    previousMonth,
    today,
    customersMissingSellingAmount: activeCustomers.filter(customer => customer.monthlySellingAmount === null || customer.monthlySellingAmount === undefined || customer.monthlySellingAmount === '').length,
    incompleteProfitProfiles,
    unpricedBillCount
  };
}

const calculateDashboardCache = memoSlot();
// Sharafat 83: memoised — pure function of (state, referenceDate). The
// key carries the reference date's day: the current month, "today" and
// the retained-month list all derive from it, so a version-only key
// would freeze yesterday's figures after midnight until the next save.
export function calculateDashboard(state, referenceDate = new Date()) {
  const day = memoDay(referenceDate);
  if (memoMatches(calculateDashboardCache, state, ledgerVersion, day, '')) return calculateDashboardCache.value;
  return memoStore(calculateDashboardCache, state, ledgerVersion, day, '', calculateDashboardCompute(state, referenceDate));
}

// Batch26 Dashboard: Today headline + sub-line ka EK shared
// builder. Copy receipt (wahi id/rakam/tareekh duplicate satar
// par) ek dafa, voided bahar, baghair reversal-link negative
// bahar, asal reversal net — wahi qaida jo calculateDashboard
// headline gintaa hai. Is liye cash + digital = headline aur
// gintee asal receipts ki hai; sub-line raw allPayments par
// dugna nahi bolti. Archived shamil hai (headline ki tarah).
export function todayCollectionBreakdown(state, today) {
  let count = 0, cashCents = 0, digitalCents = 0;
  // Batch27: aaj ki tareekh bhi canonical — '2026/12/30' wali
  // receipt Today mein gintii hai, headline wala ek sach.
  const todayKey = canonicalPaymentDate(today) ?? today;
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object') continue;
    const seenCopies = new Set();
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      for (const payment of (Array.isArray(bill?.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object' || canonicalPaymentDate(payment.date) !== todayKey) continue;
        if (isVoidedPayment(payment)) continue;
        if (moneyCents(payment.amount) < 0 && reversalLinkOf(payment) === null) continue;
        const copyKey = paymentCopyKey(payment);
        if (copyKey) {
          if (seenCopies.has(copyKey)) continue;
          seenCopies.add(copyKey);
        }
        const cents = moneyCents(payment.amount);
        count++;
        if (isCashPaymentMethod(payment.method)) cashCents += cents;
        else digitalCents += cents;
      }
    }
  }
  return { count, cashCents, digitalCents, totalCents: cashCents + digitalCents };
}

// Sharafat 83: the six roster walks at the head of renderDashboard,
// extracted verbatim so they can be memoised like the other builders
// (they were inline in the render, so no cache could reach them).
// currentBills is computed but unused by the render today — it stays
// in the bundle so the extraction is a verbatim move, not a behaviour
// change. The returned rows wrap the same bill objects (read-only
// consumers: .filter/.length/.has only), and todayPayments is a number.
function deriveDashboardBillRowsCompute(state, referenceDate) {
  const retainedMonths = new Set(monthsForHistory(referenceDate));
  const allBillRows = state.customers.flatMap(customer => (customer.bills ?? []).map(bill => ({ bill })));
  const retainedBills = allBillRows.filter(({bill}) => retainedMonths.has(canonicalBillMonth(bill?.month)));
  const pricedRetainedBills = retainedBills.filter(({bill}) => isPricedBill(bill));
  const currentBills = allBillRows.filter(({bill}) => canonicalBillMonth(bill?.month) === monthKey(referenceDate));
  const allPayments = allBillRows.flatMap(({bill}) => bill.payments ?? []);
  const todayPayments = todayCollectionBreakdown(state, dateKey(referenceDate)).count;
  return { retainedMonths, allBillRows, retainedBills, pricedRetainedBills, currentBills, allPayments, todayPayments };
}

const deriveDashboardBillRowsCache = memoSlot();
export function deriveDashboardBillRows(state, referenceDate = new Date()) {
  const day = memoDay(referenceDate);
  if (memoMatches(deriveDashboardBillRowsCache, state, ledgerVersion, day, '')) return deriveDashboardBillRowsCache.value;
  return memoStore(deriveDashboardBillRowsCache, state, ledgerVersion, day, '', deriveDashboardBillRowsCompute(state, referenceDate));
}

function paymentLines(customer, bill, allocations) {
  return (bill.payments ?? []).map(payment => {
    const allocation = allocations.byPaymentId.get(payment.id);
    const sameMonthCents = (allocation?.allocations ?? []).filter(item => item.kind === 'same-month').reduce((sum,item) => sum + item.amountCents, 0);
    const carried = (allocation?.allocations ?? []).filter(item => item.kind === 'carry-forward');
    const serviceLabel = ({ active:'Active', offline:'Offline', 'not-set':'Not set' })[customer.serviceStatus] ?? 'Not set';
    const billingLabel = ({ paid:'Paid', pending:'Pending', partial:'Partial', 'not-set':'Not set' })[billStatusWithAllocations(customer, bill, allocations)];
    const lines = [`Customer number: ${customer.customerNumber}`, `Customer: ${customer.name}`, `Service status (manual, not billing status): ${serviceLabel}`, `Billing status: ${billingLabel}`, `Selected bill month: ${bill.month}`, `Actual payment date: ${payment.date}`, `Amount: ${formatPKR(payment.amount)} (actual receipt, counted once)`, `Method: ${payment.method}`];
    const paidBy = String(payment.paidBy ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 100);
    if (paidBy) lines.push(`Paid by: ${paidBy}`);
    if (allocation?.billUnpriced) lines.push('Allocation: selected bill has no saved amount; the full receipt is held as credit for later bills.');
    else lines.push(`Applied to selected bill: ${formatPKR(moneyValue(sameMonthCents))}`);
    for (const item of carried) lines.push(`Auto-credit applied to ${item.month}: ${formatPKR(moneyValue(item.amountCents))} (allocation, not a new payment)`);
    if (allocation?.unappliedCreditCents) lines.push(`Credit waiting for a future generated bill: ${formatPKR(moneyValue(allocation.unappliedCreditCents))}`);
    return `${lines.join('\n')}\n`;
  });
}

export function exportAllPayments(state) {
  const lines = ['Shahdara ISP Billing — payment details', 'Exported from this device only', ''];
  const allocations = calculatePaymentAllocations(state);
  let count = 0;
  for (const customer of state.customers) for (const bill of customer.bills) for (const line of paymentLines(customer, bill, allocations)) { lines.push(line); count++; }
  if (!count) lines.push('No payment entries have been recorded.');
  return `${lines.join('\n').trimEnd()}\n`;
}

export function exportCustomerHistory(state, customerId) {
  const customer = customerOrThrow(state, customerId);
  const allocations = calculatePaymentAllocations(state);
  const lines = [
    'Shahdara ISP Billing — customer history',
    `Customer number: ${customer.customerNumber ?? 'Not assigned'}`,
    `Customer: ${customer.name}`,
    `Mohalla: ${customer.mohalla || 'Not recorded'}`,
    `Address: ${customer.address || 'Not recorded'}`,
    `Phone: ${customer.phone || 'Not recorded'}`,
    `ISP/provider: ${customer.ispProvider || 'Not set'}`,
    `Manual service status (not billing status): ${({ active:'Active', offline:'Offline', 'not-set':'Not set' })[customer.serviceStatus] ?? 'Not set'}`,
    `Package / speed: ${customer.packageSpeed || 'Not set'}`,
    `Monthly provider purchase cost: ${formatPKR(customer.monthlyPurchaseCost)}`,
    `Monthly selling amount: ${formatPKR(customer.monthlySellingAmount)}`,
    `Expected monthly package profit: ${formatPKR(customerPackageProfit(customer))}`,
    `Archive status: ${customer.archived ? `Archived since ${customer.archivedAt ?? 'date not recorded'}` : 'Active'}`,
    `Automatic billing resumes from month: ${customer.billingStartMonth ?? 'Not limited by an archive resume date'}`,
    ''
  ];
  if (!customer.bills.length) lines.push('No billing details have been recorded.');
  for (const bill of [...customer.bills].sort((a,b) => a.month.localeCompare(b.month))) {
    const status = ({ paid:'Paid', pending:'Pending', partial:'Partial', 'not-set':'Not set' })[billStatusWithAllocations(customer, bill, allocations)];
    const allocation = allocations.forMonth(customer.id, bill.month);
    lines.push(`Month: ${bill.month}`, `Status: ${status}`, `Bill amount: ${formatPKR(bill.dueAmount)}`, `Optional due date: ${bill.dueDate ?? 'Not set — no due-date rule or penalty applied'}`, `Actual payments received: ${formatPKR(recordedAmount(bill))}`, `Carry-forward credit applied to this bill (not new cash): ${formatPKR(moneyValue(allocation?.creditAppliedCents ?? 0))}`, `Balance due after payments and credits: ${allocation?.balanceDueCents === null || allocation?.balanceDueCents === undefined ? 'Not recorded' : formatPKR(moneyValue(allocation.balanceDueCents))}`);
    for (const source of allocation?.creditSources ?? []) lines.push(`  Credit source: original ${formatPKR(source.receiptAmount)} receipt dated ${source.paymentDate} (${source.method}) from ${source.originMonth}; applied here=${formatPKR(moneyValue(source.amountCents))}`);
    if (bill.generated && bill.priceSnapshot !== null && bill.priceSnapshot !== undefined) lines.push(`Automatic monthly bill price snapshot: ${formatPKR(bill.priceSnapshot)}`);
    if (allocation?.excessGeneratedCents) lines.push(`Excess from this month's receipts: ${formatPKR(moneyValue(allocation.excessGeneratedCents))}`);
    if (allocation?.creditForwardedCents) lines.push(`Credit automatically applied to later generated bills: ${formatPKR(moneyValue(allocation.creditForwardedCents))}`);
    if (allocation?.pendingCreditCents) lines.push(`Credit waiting for a future generated bill: ${formatPKR(moneyValue(allocation.pendingCreditCents))}`);
    for (const correction of bill.amountHistory ?? []) lines.push(`  Bill amount correction at ${correction.changedAt}: previous=${formatPKR(correction.previousAmount)}, new=${formatPKR(correction.newAmount)}`);
    for (const line of paymentLines(customer, bill, allocations)) lines.push(`  ${line.trim().replaceAll('\n',' | ')}`);
    lines.push('');
  }
  if (!(customer.incidents ?? []).length) lines.push('No complaint/outage records have been recorded.');
  else {
    lines.push('Manual complaint/outage records');
    for (const incident of [...customer.incidents].sort((a,b) => a.reportedAt.localeCompare(b.reportedAt))) {
      lines.push(
        `Reported at: ${incident.reportedAt}`,
        `Offline since: ${incident.offlineAt}`,
        `Restored online at: ${incident.restoredAt ?? 'Not restored'}`,
        `Incident state: ${incident.restoredAt ? 'Resolved' : 'Open'}`,
        `Complaint/resolution note: ${incident.note || 'Not recorded'}`
      );
      for (const correction of incident.corrections ?? []) lines.push(`  Correction at ${correction.recordedAt}: previous report=${correction.previous.reportedAt}, offline=${correction.previous.offlineAt}, restored=${correction.previous.restoredAt ?? 'Open'}, note=${correction.previous.note || 'Not recorded'}`);
      lines.push('');
    }
  }
  return `${lines.join('\n').trimEnd()}\n`;
}


export const BACKUP_FORMAT = 'shahdara-isp-billing-backup';
const MAX_BACKUP_CHARACTERS = 25 * 1024 * 1024;
const deepCopy = value => JSON.parse(JSON.stringify(value));
const isBlank = value => value === null || value === undefined || value === '';
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function validMonthString(value) { return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value); }
function validStoredDateTime(value, label) {
  if (value === null || value === undefined || value === '') return;
  if (parseLocalDateTime(value) === null) throw new Error(`Backup contains an invalid ${label}.`);
}
// FU5b: ledgers written before the FU5 writer fix carry referral-credit
// stamps that billing-cycle.js withReferralCredit produced via
// Date#toISOString() ("2026-10-02T12:00:00.000Z") — a shape the strict
// validation above has always rejected, so a backup exported from such
// a ledger could never be restored even though the stamp came from
// this app's own writer. Backup validation converts ONLY that one
// known writer's stamps back to the house local format: the history
// entry's type must be exactly 'referral_credit_applied' and the value
// must be a strict ISO-8601 UTC timestamp naming a real instant (the
// UTC components must survive a round trip, so rollovers like
// "2026-02-30…" and junk like "2026-13-45T99:99:99Z" stay invalid).
// Every other value passes through untouched and keeps failing
// validation exactly as before — a format conversion for one known
// stamp, not a loosening of the validator.
const LEGACY_ISO_UTC_STAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?Z$/;
function legacyIsoUtcToLocalDateTime(value) {
  if (typeof value !== 'string') return null;
  const match = LEGACY_ISO_UTC_STAMP.exec(value);
  if (!match) return null;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  if (instant.getUTCFullYear() !== year || instant.getUTCMonth() !== month - 1 || instant.getUTCDate() !== day
    || instant.getUTCHours() !== hour || instant.getUTCMinutes() !== minute || instant.getUTCSeconds() !== second) return null;
  return localDateTimeValue(instant);
}
// Returns normalized COPIES for one bill: any 'referral_credit_applied'
// amountHistory entry whose changedAt is a legacy ISO stamp is copied
// with the converted local stamp, and — when the bill carries such an
// entry — an ISO-shaped referralCreditAppliedAt (the same stamp, set
// by the same writer) is converted too. Entries that do not qualify
// keep their original object identity, so nothing else about the bill
// changes and strict validation still judges them as-is.
function normalizeLegacyReferralStamps(bill) {
  const sourceHistory = Array.isArray(bill.amountHistory) ? bill.amountHistory : [];
  let sawReferralEntry = false;
  const amountHistory = sourceHistory.map(entry => {
    if (!entry || typeof entry !== 'object' || entry.type !== 'referral_credit_applied') return entry;
    sawReferralEntry = true;
    const converted = legacyIsoUtcToLocalDateTime(entry.changedAt);
    return converted === null ? entry : { ...entry, changedAt: converted };
  });
  let referralCreditAppliedAt = bill.referralCreditAppliedAt;
  let appliedAtChanged = false;
  if (sawReferralEntry) {
    const converted = legacyIsoUtcToLocalDateTime(bill.referralCreditAppliedAt);
    if (converted !== null) { referralCreditAppliedAt = converted; appliedAtChanged = true; }
  }
  return { amountHistory, referralCreditAppliedAt, appliedAtChanged };
}
function validateMonthlyClosingSnapshots(value) {
  if (!Array.isArray(value) || value.length > 1200) throw new Error('Saved monthly closing snapshots have an invalid structure.');
  const months = new Set();
  return value.map(snapshot => {
    if (!snapshot || typeof snapshot !== 'object' || !validMonthString(snapshot.month) || months.has(snapshot.month)) throw new Error('Saved monthly closing snapshots contain an invalid or duplicate month.');
    months.add(snapshot.month);
    if (typeof snapshot.savedAt !== 'string' || parseLocalDateTime(snapshot.savedAt) === null) throw new Error(`Monthly closing ${snapshot.month} has an invalid saved date.`);
    for (const field of ['totalCustomers','activeCustomerCount','offlineCustomerCount','notSetCustomerCount','archivedCustomerCount','billCount','pricedBillCount','unpricedBillCount','paymentCount','pendingBillCount','expenseCount']) if (!Number.isSafeInteger(snapshot[field]) || snapshot[field] < 0) throw new Error(`Monthly closing ${snapshot.month} has an invalid ${field}.`);
    if (snapshot.pricedBillCount + snapshot.unpricedBillCount !== snapshot.billCount) throw new Error(`Monthly closing ${snapshot.month} has inconsistent bill counts.`);
    for (const field of ['billedAmount','collection','pending','expenses','profit']) if (!Number.isFinite(Number(snapshot[field])) || Math.abs(Number(snapshot[field])) > 1e12 || Math.abs(Number(snapshot[field]) * 100 - Math.round(Number(snapshot[field]) * 100)) > 1e-6) throw new Error(`Monthly closing ${snapshot.month} has an invalid ${field}.`);
    const previous = snapshot.previousMonthComparison;
    if (!previous || previous.month !== shiftMonth(snapshot.month, -1) || !['saved-snapshot','local-ledger'].includes(previous.source)) throw new Error(`Monthly closing ${snapshot.month} has an invalid previous-month comparison.`);
    for (const field of ['activeCustomerCount','offlineCustomerCount','notSetCustomerCount','archivedCustomerCount']) if (!Number.isSafeInteger(previous[field]) || previous[field] < 0) throw new Error(`Monthly closing ${snapshot.month} has an invalid previous-month ${field}.`);
    for (const field of ['billedAmount','collection','pending','expenses','profit']) if (!Number.isFinite(Number(previous[field])) || Math.abs(Number(previous[field])) > 1e12 || Math.abs(Number(previous[field]) * 100 - Math.round(Number(previous[field]) * 100)) > 1e-6) throw new Error(`Monthly closing ${snapshot.month} has an invalid previous-month ${field}.`);
    return { month:snapshot.month, savedAt:snapshot.savedAt, totalCustomers:snapshot.totalCustomers, activeCustomerCount:snapshot.activeCustomerCount, offlineCustomerCount:snapshot.offlineCustomerCount, notSetCustomerCount:snapshot.notSetCustomerCount, archivedCustomerCount:snapshot.archivedCustomerCount, billCount:snapshot.billCount, pricedBillCount:snapshot.pricedBillCount, unpricedBillCount:snapshot.unpricedBillCount, billedAmount:Number(snapshot.billedAmount), paymentCount:snapshot.paymentCount, collection:Number(snapshot.collection), pendingBillCount:snapshot.pendingBillCount, pending:Number(snapshot.pending), expenseCount:snapshot.expenseCount, expenses:Number(snapshot.expenses), profit:Number(snapshot.profit), previousMonthComparison:{ month:previous.month, source:previous.source, activeCustomerCount:previous.activeCustomerCount, offlineCustomerCount:previous.offlineCustomerCount, notSetCustomerCount:previous.notSetCustomerCount, archivedCustomerCount:previous.archivedCustomerCount, billedAmount:Number(previous.billedAmount), collection:Number(previous.collection), pending:Number(previous.pending), expenses:Number(previous.expenses), profit:Number(previous.profit) } };
  }).sort((a,b)=>b.month.localeCompare(a.month));
}
function validBackupAmount(value, label, allowZero = false) {
  if (isBlank(value)) return;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || (!allowZero && amount === 0)) throw new Error(`Backup contains an invalid ${label}.`);
}
function validateBackupState(source) {
  if (!source || typeof source !== 'object' || source.version !== 1 || !Array.isArray(source.customers)) throw new Error('Backup has an unsupported or incomplete state version. No local data has changed.');
  if (source.customers.length > 10000) throw new Error('Backup contains too many customer profiles.');
  const customerIds = new Set(); const customerNumbers = new Set(); const customerNames = new Set();
  const billIds = new Set(); const paymentIds = new Set(); const incidentIds = new Set();
  const customers = source.customers.map((customer, customerIndex) => {
    if (!customer || typeof customer !== 'object' || typeof customer.id !== 'string' || !customer.id || customer.id.length > 200) throw new Error(`Backup customer ${customerIndex + 1} has an invalid unique ID.`);
    if (customerIds.has(customer.id)) throw new Error(`Backup has a duplicate customer ID: ${customer.id}.`);
    customerIds.add(customer.id);
    if (!Number.isSafeInteger(customer.customerNumber) || customer.customerNumber < 1 || customerNumbers.has(customer.customerNumber)) throw new Error(`Backup has a missing or duplicate customer number near ${customer.name || customerIndex + 1}.`);
    customerNumbers.add(customer.customerNumber);
    if (typeof customer.name !== 'string' || !customer.name.trim() || customer.name.length > 100) throw new Error(`Backup customer #${customer.customerNumber} has an invalid name.`);
    const normalizedName = customer.name.trim().toLocaleLowerCase();
    if (customerNames.has(normalizedName)) throw new Error(`Backup has duplicate customer names matching “${customer.name.trim()}”.`);
    customerNames.add(normalizedName);
    for (const [field, limit, label] of [['mohalla',100,'mohalla'],['zone',100,'zone'],['address',200,'address'],['notes',1000,'customer notes'],['phone',40,'phone number'],['whatsappPhone',40,'WhatsApp number'],['alternatePhone',40,'alternate phone number'],['cnic',30,'CNIC'],['ispProvider',100,'ISP/provider name'],['packageSpeed',80,'package/speed'],['fatherOrReferenceName',100,'father / reference name'],['wifiSsid',64,'Wi-Fi SSID'],['wifiPassword',100,'Wi-Fi password'],['routerAdminPassword',100,'router admin password']]) {
      if (customer[field] !== undefined && (typeof customer[field] !== 'string' || customer[field].length > limit)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid ${label}.`);
    }
    // SISP-165: search aliases travel with the customer; a malformed
    // list is rejected like any other invalid profile field.
    if (customer.searchAliases !== undefined && (!Array.isArray(customer.searchAliases) || customer.searchAliases.length > 5 || customer.searchAliases.some((alias) => typeof alias !== 'string' || alias.length > 40))) throw new Error(`Backup customer #${customer.customerNumber} has an invalid search alias list.`);
    // SISP-94: a stored router admin port must be a real TCP port.
    if (customer.routerAdminPort !== undefined && customer.routerAdminPort !== null && (!Number.isInteger(customer.routerAdminPort) || customer.routerAdminPort < 1 || customer.routerAdminPort > 65535)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid router admin port.`);
    if (customer.serviceStatus !== undefined && !['active','offline','not-set'].includes(customer.serviceStatus)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid manual service status.`);
    validBackupAmount(customer.monthlySellingAmount, `selling amount for customer #${customer.customerNumber}`);
    validBackupAmount(customer.monthlyPurchaseCost, `provider cost for customer #${customer.customerNumber}`, true);
    if (customer.archived !== undefined && typeof customer.archived !== 'boolean') throw new Error(`Backup customer #${customer.customerNumber} has an invalid archive status.`);
    if (customer.billingStartMonth !== null && customer.billingStartMonth !== undefined && !validMonthString(customer.billingStartMonth)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid billing resume month.`);
    validStoredDateTime(customer.archivedAt, 'archive date');
    if (customer.addedOn !== null && customer.addedOn !== undefined && customer.addedOn !== '') checkOptionalDate(customer.addedOn, 'Customer added date');
    for (const field of ['connectionDate','expiryDate','cancellationDate']) if (customer[field] !== null && customer[field] !== undefined && customer[field] !== '') checkOptionalDate(customer[field], `${field} date`);
    const schedule = customer.monthlyPriceSchedule ?? [];
    // SISP-153: seasonal keep-alive triple — sanitized all-or-nothing
    // on import, so a partial triple in a backup imports as none.
    const seasonalFields = sanitizeSeasonalFields(customer);
    const packageHistory = customer.packageHistory ?? [];
    const sourceBills = customer.bills ?? [];
    const sourceIncidents = customer.incidents ?? [];
    if (!Array.isArray(schedule) || !Array.isArray(packageHistory) || !Array.isArray(sourceBills) || !Array.isArray(sourceIncidents)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid billing/history list.`);
    for (const change of packageHistory) {
      if (!change || typeof change !== 'object') throw new Error(`Backup customer #${customer.customerNumber} has an invalid package change.`);
      checkOptionalDate(change.date ?? null, 'Package change date');
      validStoredDateTime(change.recordedAt, 'package change record date');
      for (const field of ['oldPackage','newPackage','staffName']) if (change[field] !== undefined && (typeof change[field] !== 'string' || change[field].length > 100)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid package history field.`);
      validBackupAmount(change.oldMonthlyRate, 'previous monthly rate');
      validBackupAmount(change.newMonthlyRate, 'new monthly rate');
      if (change.monthlyRecurringPriceDelta !== null && change.monthlyRecurringPriceDelta !== undefined && !Number.isFinite(Number(change.monthlyRecurringPriceDelta))) throw new Error(`Backup customer #${customer.customerNumber} has an invalid package price delta.`);
      if (change.proRataAdjustment !== null && change.proRataAdjustment !== undefined && !Number.isFinite(Number(change.proRataAdjustment))) throw new Error(`Backup customer #${customer.customerNumber} has an invalid pro-rata adjustment.`);
      if (change.proRatedBillAmount !== null && change.proRatedBillAmount !== undefined && !Number.isFinite(Number(change.proRatedBillAmount))) throw new Error(`Backup customer #${customer.customerNumber} has an invalid pro-rated bill amount.`);
    }
    // SISP-28: relocation entries travel with the customer; old backups
    // without the field import as an empty log (backward compatible).
    const relocationLog = customer.relocationLog ?? [];
    if (!Array.isArray(relocationLog)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid relocation log.`);
    for (const entry of relocationLog) {
      if (!entry || typeof entry !== 'object') throw new Error(`Backup customer #${customer.customerNumber} has an invalid relocation entry.`);
      for (const field of ['fromAddress', 'toAddress', 'fromZone', 'toZone']) if (entry[field] !== undefined && (typeof entry[field] !== 'string' || entry[field].length > 200)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid relocation field.`);
      checkOptionalDate(entry.shiftedAt ?? null, 'Relocation date');
      validStoredDateTime(entry.recordedAt, 'relocation record date');
      if (entry.extraFiberMeters !== null && entry.extraFiberMeters !== undefined && !Number.isFinite(Number(entry.extraFiberMeters))) throw new Error(`Backup customer #${customer.customerNumber} has an invalid relocation fiber length.`);
      validBackupAmount(entry.shiftingFee, 'relocation shifting fee', true);
    }
    // OWNER-SIGNAL: signal readings travel with the customer; old backups
    // without the field import as an empty history (backward compatible).
    // Entries are cleaned by sanitizeSignalReadings in the return below —
    // a malformed reading is dropped there, never invented or fatal.
    const backupSignalReadings = customer.signalReadings ?? [];
    if (!Array.isArray(backupSignalReadings)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid signal reading history.`);
    for (const entry of backupSignalReadings) {
      if (!entry || typeof entry !== 'object') throw new Error(`Backup customer #${customer.customerNumber} has an invalid signal reading.`);
    }
    const scheduleMonths = new Set();
    for (const entry of schedule) {
      if (!entry || !validMonthString(entry.effectiveMonth) || scheduleMonths.has(entry.effectiveMonth)) throw new Error(`Backup customer #${customer.customerNumber} has a missing or duplicate price-effective month.`);
      scheduleMonths.add(entry.effectiveMonth);
      validBackupAmount(entry.amount, 'scheduled selling amount');
      validStoredDateTime(entry.recordedAt, 'price schedule date');
    }
    const billMonths = new Set();
    const bills = sourceBills.map(bill => {
      if (!bill || typeof bill.id !== 'string' || !bill.id || billIds.has(bill.id)) throw new Error(`Backup customer #${customer.customerNumber} has a missing or duplicate bill ID.`);
      billIds.add(bill.id);
      if (!validMonthString(bill.month) || billMonths.has(bill.month)) throw new Error(`Backup customer #${customer.customerNumber} has an invalid or duplicate billing month.`);
      billMonths.add(bill.month);
      if (!['pending','received'].includes(bill.status)) throw new Error(`Backup bill ${bill.month} has an invalid status.`);
      validBackupAmount(bill.dueAmount, `bill amount for ${bill.month}`);
      validBackupAmount(bill.priceSnapshot, `price snapshot for ${bill.month}`);
      const dueDate = checkOptionalDate(bill.dueDate ?? null);
      const hasPackageSnapshot = Object.hasOwn(bill, 'packageSnapshot');
      const packageSnapshot = hasPackageSnapshot ? validateBillPackageSnapshot(bill.packageSnapshot) : undefined;
      if (hasPackageSnapshot && !packageSnapshot) throw new Error(`Backup bill ${bill.month} has an invalid package snapshot.`);
      if (!Array.isArray(bill.payments ?? []) || !Array.isArray(bill.amountHistory ?? [])) throw new Error(`Backup bill ${bill.month} has an invalid payment or correction list.`);
      const payments = bill.payments.map(payment => {
        if (!payment || typeof payment.id !== 'string' || !payment.id || paymentIds.has(payment.id)) throw new Error(`Backup has a missing or duplicate payment ID for ${bill.month}.`);
        paymentIds.add(payment.id);
        const validatedPayment = validatePayment(payment);
        const mergedPayment = { ...payment, ...validatedPayment };
        // The raw spread resurrects any field validatePayment chose to
        // OMIT as invalid. For the proof screenshot that must not
        // happen: a wrong-typed proof in a backup is dropped here, not
        // carried into the ledger. (Other omitted fields keep the
        // historical spread behaviour — void stamps and later fields
        // ride this spread on purpose.)
        if (!('screenshot' in validatedPayment)) delete mergedPayment.screenshot;
        // SISP-158: same anti-resurrection rule for the contributor
        // stamp — a malformed stamp in a backup is dropped by
        // validatePayment and must not ride the raw spread back in.
        if (!('paidByContributor' in validatedPayment)) delete mergedPayment.paidByContributor;
        // SISP-63: same rule for sender proof metadata — when
        // validatePayment drops the sender fields (cash method, blank,
        // digits with no digits), the raw backup values must not be
        // resurrected by the spread; when it keeps them, the SANITIZED
        // values in validatedPayment win over the raw backup ones.
        if (!('senderTitle' in validatedPayment)) delete mergedPayment.senderTitle;
        if (!('senderDigits' in validatedPayment)) delete mergedPayment.senderDigits;
        return mergedPayment;
      });
      // FU5b: convert this bill's pre-FU5 ISO referral-credit stamps to
      // the local format BEFORE the strict validation below runs, so a
      // legacy backup restores carrying house-format stamps instead of
      // failing forever (and instead of re-exporting the same broken
      // stamp). Only 'referral_credit_applied' stamps convert; every
      // other entry is validated untouched. The parsed backup object
      // is never mutated — the normalized copies ride the bill built
      // at the end of this map.
      const legacyReferral = normalizeLegacyReferralStamps(bill);
      for (const correction of legacyReferral.amountHistory) {
        if (!correction || typeof correction !== 'object') throw new Error(`Backup bill ${bill.month} has an invalid amount correction.`);
        validStoredDateTime(correction.changedAt, 'bill correction date');
        validBackupAmount(correction.previousAmount, 'previous bill amount');
        validBackupAmount(correction.newAmount, 'corrected bill amount');
      }
      // Zero is a real value here: a waived fee is stored as lateFee: 0
      // (SISP-101 / waiveLateFeeFromBill) and must round-trip like the
      // SISP-28 shifting fee below, which already allows zero.
      const lateFee = bill.lateFee !== undefined && bill.lateFee !== null ? (validBackupAmount(bill.lateFee, `late fee for ${bill.month}`, true), Number(bill.lateFee) || 0) : undefined;
      const lateFeeAppliedAt = bill.lateFeeAppliedAt ? String(bill.lateFeeAppliedAt) : undefined;
      const lateFeeReason = bill.lateFeeReason ? String(bill.lateFeeReason) : undefined;
      // SISP-28: shifting fees ride the bill like late fees; sanitize them
      // on backup import so a malformed fee can never corrupt the ledger.
      const shiftingFee = bill.shiftingFee !== undefined && bill.shiftingFee !== null ? (validBackupAmount(bill.shiftingFee, `shifting fee for ${bill.month}`, true), Number(bill.shiftingFee) || 0) : undefined;
      const shiftingFeeAppliedAt = bill.shiftingFeeAppliedAt ? String(bill.shiftingFeeAppliedAt) : undefined;
      // SISP-4: kist lines ride the bill; sanitize them on backup import so
      // a malformed line can never corrupt the ledger or the cycle.
      const kistLines = sanitizeBillKistLines(bill.kistLines);
      const kistTotal = kistLines.reduce((sum, line) => sum + line.amount, 0);
      return { ...bill, dueDate, payments, amountHistory:legacyReferral.amountHistory, ...(legacyReferral.appliedAtChanged ? { referralCreditAppliedAt:legacyReferral.referralCreditAppliedAt } : {}), ...(hasPackageSnapshot ? { packageSnapshot } : {}), ...(lateFee !== undefined ? { lateFee, lateFeeAppliedAt, lateFeeReason } : {}), ...(shiftingFee !== undefined ? { shiftingFee, shiftingFeeAppliedAt } : {}), kistLines, kistTotal: Math.round(kistTotal * 100) / 100 };
    });
    const incidents = sourceIncidents.map(incident => {
      if (!incident || typeof incident.id !== 'string' || !incident.id || incidentIds.has(incident.id)) throw new Error(`Backup customer #${customer.customerNumber} has a missing or duplicate incident ID.`);
      incidentIds.add(incident.id);
      validateIncident(incident);
      if (!Array.isArray(incident.corrections ?? [])) throw new Error(`Backup incident on customer #${customer.customerNumber} has an invalid correction list.`);
      for (const correction of incident.corrections ?? []) {
        if (!correction || !correction.previous) throw new Error(`Backup incident on customer #${customer.customerNumber} has an invalid correction entry.`);
        validStoredDateTime(correction.recordedAt, 'incident correction date');
        const previous = validateIncident(correction.previous);
        if (previous.reportedAt === '' || previous.offlineAt === '') throw new Error(`Backup incident on customer #${customer.customerNumber} has incomplete prior dates.`);
      }
      return { ...incident, ...validateIncident(incident), corrections:incident.corrections ?? [] };
    });
    return {
      ...customer,
      id:customer.id,
      name:customer.name.trim(),
      addedOn:checkOptionalDate(customer.addedOn ?? null, 'Customer added date'),
      mohalla:customer.mohalla ?? '', zone:customer.zone ?? '', address:customer.address ?? '', phone:customer.phone ?? '', cnic:customer.cnic ?? '', ispProvider:customer.ispProvider ?? '', serviceStatus:customer.serviceStatus ?? 'not-set', serviceStatusHistory:sanitizeServiceStatusHistory(customer.serviceStatusHistory), packageSpeed:customer.packageSpeed ?? '',
      // SISP-165: father / reference name + search aliases travel in backups.
      fatherOrReferenceName:customer.fatherOrReferenceName ?? '', searchAliases:sanitizeSearchAliases(customer.searchAliases),
      // SISP-133: the visit-window preference travels with the customer
      // in JSON backups, sanitized to a stored non-anytime value only.
      preferredVisitWindow:sanitizePreferredVisitWindow(customer.preferredVisitWindow) ?? undefined,
      monthlySellingAmount:customer.monthlySellingAmount ?? null, monthlyPurchaseCost:customer.monthlyPurchaseCost ?? null,
      monthlyPriceSchedule:schedule, billingStartMonth:customer.billingStartMonth ?? null, archived:customer.archived === true, archivedAt:customer.archived === true ? customer.archivedAt ?? null : null,
      // SISP-108: disconnect capture travels with the customer in JSON
      // backups (sanitized — a corrupt reason imports as not recorded).
      disconnectReason:sanitizeDisconnectDetails(customer).disconnectReason, winBackEligible:customer.winBackEligible === true, disconnectNote:sanitizeDisconnectDetails(customer).disconnectNote, disconnectHistory:sanitizeDisconnectHistory(customer.disconnectHistory), winBackOfferSentAt:sanitizeDisconnectDateTime(customer.winBackOfferSentAt),
      connectionDate:customer.connectionDate ?? null, expiryDate:customer.expiryDate ?? null, cancellationDate:customer.cancellationDate ?? null,
      connectionFee:customer.connectionFee ?? null, connectionFeeCollected:normalizeMoneyOrNull(customer.connectionFeeCollected), routerModel:customer.routerModel ?? '', routerPrice:customer.routerPrice ?? null, fiberMeters:customer.fiberMeters ?? null, mediaConverterCost:customer.mediaConverterCost ?? null, linemanInstallFee:customer.linemanInstallFee ?? null, fiberPerMeterRate:customer.fiberPerMeterRate ?? null, otherInstallCost:customer.otherInstallCost ?? null, wireCost:customer.wireCost ?? null,
      // SISP-19: custody fields travel with the customer in JSON backups.
      routerOwnership:customer.routerOwnership ?? '', mediaConverterOwnership:customer.mediaConverterOwnership ?? '', serialNumber:customer.serialNumber ?? '', securityDeposit:customer.securityDeposit ?? null,
      // SISP-143: occupancy + guarantor fields travel in JSON backups;
      // junk values sanitize to absent instead of failing the import.
      residenceType:sanitizeResidenceType(customer.residenceType), landlordOrGuarantorName:sanitizeLandlordOrGuarantorName(customer.landlordOrGuarantorName), landlordPhone:sanitizeLandlordPhone(customer.landlordPhone),
      // SISP-50: the deposit settlement stamp travels in JSON backups.
      depositSettlement:sanitizeDepositSettlement(customer.depositSettlement),
      // SISP-166: the active deposit-offset log travels in JSON backups.
      depositOffsets:sanitizeDepositOffsets(customer.depositOffsets),
      // SISP-148: the do-not-suspend shield travels with the customer
      // in JSON backups; corrupt values sanitize to "no shield".
      doNotSuspendUntil:sanitizeDoNotSuspendUntil(customer.doNotSuspendUntil),
      doNotSuspendReason:sanitizeDoNotSuspendReason(customer.doNotSuspendReason),
      // SISP-138: the last-contact stamp pair travels in JSON backups,
      // sanitized as a pair (an invalid half voids the whole stamp).
      ...sanitizeContactPair(customer),
      hardwareRecovered:{ router:customer.hardwareRecovered?.router ?? null, mediaConverter:customer.hardwareRecovered?.mediaConverter ?? null },
      // SISP-162: WDM converter side travels with the customer in backups.
      customerConverterSide:['A','B'].includes(customer.customerConverterSide) ? customer.customerConverterSide : '',
      // SISP-32: pole & landmark fields travel with the customer in JSON backups.
      poleNumber:customer.poleNumber ?? '', boxLocationNote:customer.boxLocationNote ?? '', dropWireCoreColor:customer.dropWireCoreColor ?? '',
      // SISP-173: installer attribution travels with the customer in JSON backups.
      installedByLineman:customer.installedByLineman ?? '',
      // SISP-118: WhatsApp + alternate contact numbers travel with the
      // customer in JSON backups (old backups import them as empty).
      whatsappPhone:customer.whatsappPhone ?? '', alternatePhone:customer.alternatePhone ?? '',
      // SISP-94: router credential vault fields travel with the customer in JSON backups.
      wifiSsid:customer.wifiSsid ?? '', wifiPassword:customer.wifiPassword ?? '', routerAdminPort:customer.routerAdminPort ?? null, routerAdminPassword:customer.routerAdminPassword ?? '',
      // SISP-167: ONU connector polish travels with the customer in JSON
      // backups; a corrupt value sanitizes to '' (unknown), never a guess.
      onuConnectorType:sanitizeOnuConnectorType(customer.onuConnectorType),
      packageHistory, relocationLog, bills, incidents,
      // SISP-153: the seasonal keep-alive triple travels with the
      // customer in JSON backups (old backups import as no triple).
      seasonalRatePKR: seasonalFields.seasonalRatePKR, seasonalUntilMonth: seasonalFields.seasonalUntilMonth, restorePackageRatePKR: seasonalFields.restorePackageRatePKR,
      // SISP-4: installment plans travel with the customer; old backups
      // OWNER-SIGNAL: the signal reading history travels with the
      // customer, sanitized to the same shape readState produces.
      signalReadings: sanitizeSignalReadings(customer.signalReadings),      // SISP-4: installment plans travel with the customer; old backups
      // without the field import as an empty plan list (backward compatible).
      installmentPlans: sanitizeInstallmentPlans(customer.installmentPlans),
      // Owner feature (2026-10-29): manual baqaya entries travel with
      // the customer in JSON backups; old backups without the field
      // import as no entries (backward compatible).
      manualBaqaya: sanitizeManualBaqayaEntries(customer.manualBaqaya),
      // SISP-158: shared-router contributors travel with the customer;
      // old backups without the field import as an empty list.
      subContributors: sanitizeSubContributors(customer.subContributors),
      ...(customer.billReminders !== undefined ? { billReminders: sanitizeBillReminders(customer.billReminders) } : {}),
      ...(customer.packageReminders !== undefined ? { packageReminders: sanitizePackageReminders(customer.packageReminders) } : {}),
      ...(customer.packageReminderMonths !== undefined ? { packageReminderMonths: sanitizePackageReminderMonths(customer.packageReminderMonths) } : {})
    };
  });
  const highestNumber = Math.max(0, ...customers.map(customer => customer.customerNumber));
  const nextCustomerNumber = Number.isSafeInteger(source.nextCustomerNumber) && source.nextCustomerNumber > 0 ? Math.max(source.nextCustomerNumber, highestNumber + 1) : highestNumber + 1;
  const phase3 = validatePhase3State(source);
  const monthlyClosings = validateMonthlyClosingSnapshots(source.monthlyClosings ?? []);
  return { ...source, ...phase3, version:1, nextCustomerNumber, customers, monthlyClosings };
}

// Backup Tier-1 slice 2: daily cash handovers have no shipped list
// normalizer (dashboard-daily-closing.js imports core.js, so core
// cannot import it back). This sanitizer mirrors recordCashHandover's
// stored shape exactly: variance and status are always recomputed
// from counted vs expected (a stored variance is never trusted),
// corrections keep only their audit fields, and a denomination count
// is rebuilt through its own shipped builder. Half-formed records
// (no id, no real date, unusable money) never travel.
function sanitizeDailyCashHandovers(list) {
  if (!Array.isArray(list)) return [];
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  const money = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  const realDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const id = text(raw.id);
    const date = text(raw.date);
    const expectedCash = money(raw.expectedCash);
    const countedCash = money(raw.countedCash);
    if (!id || seen.has(id) || !realDate(date) || expectedCash === null || countedCash === null) continue;
    seen.add(id);
    const variance = Math.round((countedCash - expectedCash) * 100) / 100;
    const corrections = Array.isArray(raw.corrections)
      ? raw.corrections.filter((c) => c && typeof c === 'object' && !Array.isArray(c)).map((c) => ({
          id: text(c.id),
          timestamp: text(c.timestamp),
          previousCounted: money(c.previousCounted ?? c.previousCountedCash),
          previousCountedCash: money(c.previousCountedCash ?? c.previousCounted),
          previousExpectedCash: money(c.previousExpectedCash),
          previousVariance: Number.isFinite(Number(c.previousVariance)) ? Math.round(Number(c.previousVariance) * 100) / 100 : null,
          previousStatus: text(c.previousStatus),
          newCounted: money(c.newCounted ?? c.newCountedCash),
          newCountedCash: money(c.newCountedCash ?? c.newCounted),
          newExpectedCash: money(c.newExpectedCash),
          newVariance: Number.isFinite(Number(c.newVariance)) ? Math.round(Number(c.newVariance) * 100) / 100 : null,
          newStatus: text(c.newStatus),
          reason: text(c.reason),
          editedBy: text(c.editedBy)
        }))
      : [];
    const record = {
      id,
      date,
      collectorName: text(raw.collectorName) || 'All Physical Cash / General Till',
      expectedCash,
      countedCash,
      variance,
      status: variance < 0 ? 'shortage' : variance > 0 ? 'surplus' : 'balanced',
      handedOverTo: text(raw.handedOverTo) || 'Owner',
      notes: text(raw.notes),
      supervisorSignature: text(raw.supervisorSignature),
      handedOverAt: text(raw.handedOverAt),
      corrections
    };
    if (raw.denominationCount != null) {
      record.denominationCount = buildDenominationCount(raw.denominationCount);
    }
    out.push(record);
  }
  return out;
}

// Backup Tier-1 slice 2: petty cash is one object ({advances,
// spends}), not a record list. Sanitized by the register's own
// shipped normalizers; null when neither side holds a record, so an
// empty petty-cash log emits no section.
function sanitizePettyCash(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const advances = normalizeAdvances(Array.isArray(value.advances) ? value.advances : []);
  const spends = normalizeSpends(Array.isArray(value.spends) ? value.spends : []);
  if (!advances.length && !spends.length) return null;
  return { advances, spends };
}

// Backup Tier-1 slice 3: the Easypaisa inbox has no shipped list
// normalizer and payments-inbox.js imports core.js, so core cannot
// import it back. This sanitizer mirrors the parser row shape plus
// the merge/recorded fields payments-inbox.js stamps on a stored
// row. A TID-less row keeps its content-derived mergeKey (minted
// with the parser's own shared hash, exactly as keyedInboxItem
// mints it) and stays 'Needs review' — it is money evidence, never
// dropped for lacking a transaction id. Duplicate row keys keep
// the last stored copy, same as the inbox merge. A row with no
// id, no merge key and no raw text is half-formed and never
// travels; unknown fields are dropped.
function sanitizeEasypaisaInbox(list) {
  if (!Array.isArray(list)) return [];
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  const money = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  const byKey = new Map();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const txnId = text(raw.txnId);
    const rawText = typeof raw.rawText === 'string' ? raw.rawText : '';
    let mergeKey = text(raw.mergeKey);
    if (!txnId && !mergeKey) {
      if (!rawText.trim()) continue;
      const canonical = [
        text(raw.date) || text(raw.datetimeIso),
        String(raw.amount ?? ''),
        text(raw.senderName),
        text(raw.senderNumber),
        rawText
      ].join('|');
      mergeKey = `INBOX-REVIEW-${inboxContentHash(canonical)}`;
    }
    const amount = money(raw.amount);
    const fee = money(raw.fee);
    const total = money(raw.total);
    const direction = ['Sent', 'Received', 'Unknown'].includes(text(raw.direction))
      ? text(raw.direction) : 'Unknown';
    const record = {
      status: txnId ? (text(raw.status) || 'Parsed') : 'Needs review',
      parsed: raw.parsed === true,
      template: text(raw.template),
      type: text(raw.type),
      txnId,
      mergeKey,
      datetime: text(raw.datetime),
      datetimeIso: text(raw.datetimeIso),
      date: text(raw.date),
      senderName: text(raw.senderName),
      senderNumber: text(raw.senderNumber),
      receiverName: text(raw.receiverName),
      receiverNumber: text(raw.receiverNumber),
      amount,
      fee,
      total,
      totalMismatch: raw.totalMismatch === true,
      senderAccountMasked: text(raw.senderAccountMasked),
      direction,
      rawText,
      reason: text(raw.reason),
      recorded: raw.recorded === true,
      recordedPaymentId: text(raw.recordedPaymentId) || null,
      recordedMonth: text(raw.recordedMonth) || null,
      recordedCustomerId: text(raw.recordedCustomerId) || null,
      importConflict: text(raw.importConflict) || null
    };
    byKey.set(mergeKey || txnId, record);
  }
  return [...byKey.values()];
}

// Backup Tier-1 slice 3: the offline payment queue is a legacy
// list with readers (nav badges, sync-conflict detection, pending
// actions) but no shipped normalizer or writer. An item is not
// always a payment — a queued profile update carries phone/mohalla
// and no amount — so the only hard requirement is a usable id
// (its own, or the receipt id it names). Known reader fields are
// kept in canonical form (billMonth/month, amount/collectedAmount
// and createdAt/timestamp mirror each other, as readers accept
// either spelling); a plain-JSON payload is preserved whole so a
// queued action never loses its body. Duplicate ids keep the
// first copy; unknown fields are dropped.
function sanitizeOfflinePaymentQueue(list) {
  if (!Array.isArray(list)) return [];
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  const money = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const receiptId = text(raw.receiptId);
    const id = text(raw.id) || receiptId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const billMonth = text(raw.billMonth) || text(raw.month);
    const amount = money(raw.amount ?? raw.collectedAmount);
    const createdAt = text(raw.createdAt) || text(raw.timestamp);
    const action = text(raw.action) || text(raw.type);
    let payload = null;
    if (raw.payload !== null && raw.payload !== undefined) {
      try { payload = deepCopy(raw.payload); } catch { payload = null; }
    }
    out.push({
      id,
      receiptId,
      action,
      type: text(raw.type) || action,
      summary: text(raw.summary),
      customerId: text(raw.customerId),
      customerName: text(raw.customerName),
      customerNumber: text(raw.customerNumber),
      phone: text(raw.phone),
      mohalla: text(raw.mohalla),
      area: text(raw.area),
      billMonth,
      month: billMonth,
      amount,
      collectedAmount: amount,
      method: text(raw.method),
      collectorName: text(raw.collectorName),
      status: text(raw.status) || 'pending',
      createdAt,
      timestamp: createdAt,
      date: text(raw.date),
      transactionId: text(raw.transactionId),
      tid: text(raw.tid),
      note: text(raw.note),
      payload
    });
  }
  return out;
}

// Backup Tier-1 slice 4: the generic offline sync queue (nav.js
// addOfflineSyncItem, localStorage key shahdara_offline_sync_queue)
// has readers and writers but no shipped normalizer, and nav.js is
// the app shell — core cannot import it. This sanitizer mirrors the
// stored entry shape: only a usable id is a hard requirement (a
// queued action is not always a payment), type/action mirror each
// other as the writer stamps both, retry bookkeeping is kept, and
// a plain-JSON payload is preserved whole so a queued action never
// loses its body. Duplicate ids keep the first copy; unknown fields
// are dropped.
function sanitizeOfflineSyncQueue(list) {
  if (!Array.isArray(list)) return [];
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const id = text(raw.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const action = text(raw.action) || text(raw.type) || 'generic';
    let payload = null;
    if (raw.payload !== null && raw.payload !== undefined) {
      try { payload = deepCopy(raw.payload); } catch { payload = null; }
    }
    let retryHistory = [];
    if (Array.isArray(raw.retryHistory)) {
      try { retryHistory = deepCopy(raw.retryHistory); } catch { retryHistory = []; }
    }
    out.push({
      id,
      type: text(raw.type) || action,
      action,
      summary: text(raw.summary) || 'Recorded action',
      timestamp: text(raw.timestamp),
      payload,
      status: text(raw.status) || 'pending',
      retryCount: Number.isInteger(raw.retryCount) && raw.retryCount >= 0 ? raw.retryCount : 0,
      nextRetryAt: text(raw.nextRetryAt) || null,
      lastError: text(raw.lastError) || null,
      retryHistory
    });
  }
  return out;
}

// Backup Tier-1 slice 4: Easypaisa inbox settings (localStorage key
// easypaisaInbox.settings) are one small object — sheetUrl,
// ownerNumber, autoMatchPhone. payments-inbox.js imports core.js,
// so core cannot import its getInboxSettings back; this sanitizer
// mirrors that reader exactly (sheetUrl trimmed, ownerNumber run
// through the parser's phone normalizer, autoMatchPhone off only
// when explicitly false). Factory defaults emit no section, same
// rule as the digital-payments settings.
const EASYPAISA_INBOX_SETTINGS_DEFAULTS = { sheetUrl: '', ownerNumber: '', autoMatchPhone: true };
function sanitizeEasypaisaInboxSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return {
    sheetUrl: typeof value.sheetUrl === 'string' ? value.sheetUrl.trim() : '',
    ownerNumber: typeof value.ownerNumber === 'string'
      ? (normalizeEasypaisaPhone(value.ownerNumber) || '') : '',
    autoMatchPhone: value.autoMatchPhone !== false
  };
}

// Backup Tier-1 slice 5: the refund and repayment-plan list
// normalizers keep duplicate ids (their upserts replace by id, so a
// stored list should never hold two), but a hand-edited or merged
// backup could — and a duplicated refund would double-count money
// handed back, a duplicated plan would double-count arrears under
// agreement. These wrappers keep the first copy of each id.
// Id-less repayment plans are kept whole: upsert appends them, so
// they are real records with no cross-device identity to dedupe on.
function sanitizeRefundRecords(list) {
  const seen = new Set();
  return normalizeRefundList(list).filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}
function sanitizeRepaymentPlans(list) {
  const seen = new Set();
  return normalizeRepaymentPlans(list).filter((row) => {
    if (!row.id) return true;
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

// Backup Tier-1 slice 6: the deposit-note list normalizer keeps
// duplicate ids (its upsert refuses a second record under one id,
// so a stored list should never hold two), but a hand-edited or
// merged backup could — and a duplicated note would double-count
// the deposit balance it adjusts. This wrapper keeps the first
// copy of each id, same rule as the slice-5 refund wrapper.
function sanitizeDepositNotes(list) {
  const seen = new Set();
  return normalizeDepositNoteList(list).filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

// Backup Tier-1 slice 6: collection promises (localStorage key
// shahdara_collection_promises_v2) are sanitized by
// collection-promise.js, but that module imports formatPKR from
// core.js, so core cannot import its normalizer back (the
// easypaisa-settings precedent). This sanitizer mirrors
// normalizeCollectionPromiseList exactly: id, customer, a strict
// promised date and a positive promised amount are required, a
// paid date without a strict date reads as unpaid, unknown fields
// are dropped, and duplicate ids keep the first copy.
function sanitizeCollectionPromises(list) {
  if (!Array.isArray(list)) return [];
  const text = (value) => String(value ?? '').trim();
  const strictDate = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12) return false;
    const days = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
      31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day >= 1 && day <= days[month - 1];
  };
  const amount = (value, allowZero) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && (allowZero ? parsed >= 0 : parsed > 0) ? parsed : null;
  };
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const id = text(raw.id);
    const customer = text(raw.customer);
    const promisedDate = text(raw.promisedDate);
    const amountPromised = amount(raw.amountPromised, false);
    if (!id || !customer || !strictDate(promisedDate) || amountPromised === null) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    const paidDateRaw = text(raw.paidDate);
    const paidDate = paidDateRaw && strictDate(paidDateRaw) ? paidDateRaw : '';
    out.push({
      id,
      customer,
      amountPromised,
      promisedDate,
      paidDate,
      amountPaid: paidDate ? amount(raw.amountPaid, true) : null,
      collector: text(raw.collector)
    });
  }
  return out;
}

// Backup Tier-1 slice 6: Waada promise-to-pay records
// (localStorage key shahdara_collection_promises_v1) have no
// shipped normalizer — reminder-queue.js and the nav writers
// store the record shape directly and upsert by id. This
// sanitizer mirrors that writer shape: id, customerId and a
// promised date are required (the writers refuse a record
// without them), the amount floors at zero as the writers stamp
// it, status is one of pending/fulfilled/cancelled, the
// cancel/reschedule stamps the writers add are kept, unknown
// fields are dropped, and duplicate ids keep the first copy.
// The live Waada on the customer record (promiseDate and
// friends) already travels in the ledger state; this register
// is the separate promise history and never rewrites it.
function sanitizeWaadaPromises(list) {
  if (!Array.isArray(list)) return [];
  const text = (value) => String(value ?? '').trim();
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const id = text(raw.id);
    const customerId = text(raw.customerId);
    const promisedDate = text(raw.promisedDate);
    if (!id || !customerId || !promisedDate || seen.has(id)) continue;
    seen.add(id);
    const promisedAmount = Number(raw.promisedAmount ?? raw.amount ?? 0);
    const status = ['pending', 'fulfilled', 'cancelled'].includes(text(raw.status))
      ? text(raw.status) : 'pending';
    const record = {
      id,
      customerId,
      customerNumber: raw.customerNumber != null && Number.isFinite(Number(raw.customerNumber))
        ? Number(raw.customerNumber) : null,
      customerName: text(raw.customerName || raw.name) || 'Customer',
      phone: text(raw.phone),
      area: text(raw.area || raw.mohalla),
      promisedDate,
      promisedAmount: Number.isFinite(promisedAmount) ? Math.max(0, promisedAmount) : 0,
      note: text(raw.note),
      status,
      createdAt: text(raw.createdAt),
      updatedAt: text(raw.updatedAt),
      fulfilledAt: text(raw.fulfilledAt) || null,
      fulfilledPaymentId: text(raw.fulfilledPaymentId) || null
    };
    if (text(raw.cancelledReason)) record.cancelledReason = text(raw.cancelledReason);
    if (text(raw.previousPromisedDate)) record.previousPromisedDate = text(raw.previousPromisedDate);
    out.push(record);
  }
  return out;
}

export function createJsonBackup(state, exportedAt = new Date(), options = {}) {
  const safeState = deepCopy(state);
  const document = { format:BACKUP_FORMAT, formatVersion:1, exportedAt:localDateTimeValue(exportedAt), state:safeState };
  // #359: the owner's digital payment settings (Raast/Till/bank/QR printed on
  // receipts and WhatsApp reminders) live outside the ledger state, so backups
  // used to lose them silently on a device change. They now travel in an
  // optional top-level "settings" section. It is written only when the owner
  // actually changed something (never for factory defaults), and readers that
  // predate it ignore the unknown field — old backups and old app versions
  // keep working in both directions.
  if (options && typeof options === 'object' && options.digitalPaymentsSettings && typeof options.digitalPaymentsSettings === 'object') {
    const cleaned = sanitizeDigitalPaymentsSettings(options.digitalPaymentsSettings);
    const factory = sanitizeDigitalPaymentsSettings(getDefaultDigitalPaymentsSettings());
    if (!sameJson(cleaned, factory)) document.settings = { digitalPayments:cleaned };
  }
  // SISP-1: shop settlement records live outside the ledger state (localStorage
  // key sisp_shop_settlements_v1), so they travel in an optional
  // `settings.shopSettlements` section. Written only when at least one
  // settlement exists; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.shopSettlements) && options.shopSettlements.length) {
    const cleaned = sanitizeShopSettlements(options.shopSettlements);
    if (cleaned.length) document.settings = { ...(document.settings || {}), shopSettlements: cleaned };
  }
  // SISP-15: complaint register records live outside the ledger state
  // (localStorage key sisp_complaints_ledger_v1), so they travel in an
  // optional `settings.complaints` section. Written only when at least one
  // complaint exists; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.complaints) && options.complaints.length) {
    const cleaned = sanitizeComplaints(options.complaints);
    if (cleaned.length) document.settings = { ...(document.settings || {}), complaints: cleaned };
  }
  // Home Budget: personal household records live outside the ledger state
  // (localStorage key sisp_home_budget_v1), so they travel in an optional
  // `settings.homeBudget` section. Written only when at least one home
  // entry exists; readers that predate it ignore the unknown field. Home
  // money never enters the business ledger, even inside a backup.
  if (options && typeof options === 'object' && Array.isArray(options.homeBudget) && options.homeBudget.length) {
    const cleaned = sanitizeHomeBudget(options.homeBudget);
    if (cleaned.length) document.settings = { ...(document.settings || {}), homeBudget: cleaned };
  }
  // SISP-11: roznamcha day records live outside the ledger state
  // (localStorage key sisp_roznamcha_v1), so they travel in an
  // optional `settings.roznamchaDays` section. Written only when at
  // least one day exists; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.roznamchaDays) && options.roznamchaDays.length) {
    const cleaned = sanitizeRoznamchaDays(options.roznamchaDays);
    if (cleaned.length) document.settings = { ...(document.settings || {}), roznamchaDays: cleaned };
  }
  // SISP-12: field ticket records live outside the ledger state
  // (localStorage key sisp_tickets_v1), so they travel in an optional
  // `settings.tickets` section. Written only when at least one ticket
  // exists; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.tickets) && options.tickets.length) {
    const cleaned = sanitizeTickets(options.tickets);
    if (cleaned.length) document.settings = { ...(document.settings || {}), tickets: cleaned };
  }
  // SISP-18: stock book movements live outside the ledger state
  // (localStorage key sisp_inventory_v1), so they travel in an
  // optional `settings.inventory` section. Written only when at least one
  // movement exists; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.inventory) && options.inventory.length) {
    const cleaned = sanitizeInventory(options.inventory);
    if (cleaned.length) document.settings = { ...(document.settings || {}), inventory: cleaned };
  }
  // SISP-162: WDM converter side movements live outside the ledger
  // state (localStorage key sisp_converter_sides_v1), so they travel in
  // an optional `settings.converterSides` section. Written only when at
  // least one movement exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.converterSides) && options.converterSides.length) {
    const cleaned = sanitizeConverterSideMovements(options.converterSides);
    if (cleaned.length) document.settings = { ...(document.settings || {}), converterSides: cleaned };
  }
  // Loan ledger: personal loan entries live outside the ledger state
  // (localStorage key loan_ledger_v1), so they travel in an optional
  // `settings.loans` section. Written only when at least one entry exists;
  // readers that predate it ignore the unknown field. Loan money never
  // mixes with business ledgers, so this section is adopted on its own.
  if (options && typeof options === 'object' && Array.isArray(options.loans) && options.loans.length) {
    const cleaned = sanitizeLoanEntries(options.loans);
    if (cleaned.length) document.settings = { ...(document.settings || {}), loans: cleaned };
  }
  // SISP-25: WhatsApp templates live outside the ledger state
  // (localStorage key sisp_wa_templates_v1), so they travel in an
  // optional `settings.waTemplates` section. Written only when at least
  // one customized template exists; readers that predate it ignore the
  // unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.waTemplates) && options.waTemplates.length) {
    const cleaned = sanitizeWaTemplates(options.waTemplates);
    if (cleaned.length) document.settings = { ...(document.settings || {}), waTemplates: cleaned };
  }
  // Phase 2: Bill Reminder card designs (localStorage key
  // sisp_bill_reminder_designs_v1) travel in an optional
  // `settings.billReminderDesigns` section, written only when a
  // custom template, a non-Classic default or a hidden section
  // exists; older readers ignore the unknown field.
  if (options && typeof options === 'object' && options.billReminderDesigns
      && typeof options.billReminderDesigns === 'object' && !Array.isArray(options.billReminderDesigns)) {
    const cleaned = sanitizeBillReminderDesigns(options.billReminderDesigns);
    if (!isDefaultBillReminderDesigns(cleaned)) {
      document.settings = { ...(document.settings || {}), billReminderDesigns: cleaned };
    }
  }
  // Saad visit log: visits + payments live outside the ledger state
  // (localStorage keys sisp_saad_visits_v1 / sisp_saad_payments_v1), so
  // they travel in optional `settings.saadVisits` / `settings.saadPayments`
  // sections. Written only when at least one record exists; readers that
  // predate them ignore the unknown fields.
  if (options && typeof options === 'object' && Array.isArray(options.saadVisits) && options.saadVisits.length) {
    const cleaned = sanitizeSaadVisits(options.saadVisits);
    if (cleaned.length) document.settings = { ...(document.settings || {}), saadVisits: cleaned };
  }
  if (options && typeof options === 'object' && Array.isArray(options.saadPayments) && options.saadPayments.length) {
    const cleaned = sanitizeSaadPayments(options.saadPayments);
    if (cleaned.length) document.settings = { ...(document.settings || {}), saadPayments: cleaned };
  }
  // SISP-155: lineman monthly settlements live outside the ledger
  // state (localStorage key sisp_lineman_payouts_v1), so they travel
  // in an optional `settings.linemanPayouts` section. Written only
  // when at least one settlement exists; readers that predate it
  // ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.linemanPayouts) && options.linemanPayouts.length) {
    const cleaned = sanitizeLinemanPayouts(options.linemanPayouts);
    if (cleaned.length) document.settings = { ...(document.settings || {}), linemanPayouts: cleaned };
  }
  // Installation tracker: requests live outside the ledger state
  // (localStorage key sisp_install_requests_v1), so they travel in an
  // optional `settings.installRequests` section. Written only when at
  // least one request exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.installRequests) && options.installRequests.length) {
    const cleaned = sanitizeInstallRequests(options.installRequests);
    if (cleaned.length) document.settings = { ...(document.settings || {}), installRequests: cleaned };
  }
  // Pending works: notes live outside the ledger state
  // (localStorage key sisp_pending_works_v1), so they travel in an
  // optional `settings.pendingWorks` section. Written only when at
  // least one note exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.pendingWorks) && options.pendingWorks.length) {
    const cleaned = sanitizePendingWorks(options.pendingWorks);
    if (cleaned.length) document.settings = { ...(document.settings || {}), pendingWorks: cleaned };
  }
  // SISP-35: billing groups live outside the ledger state
  // (localStorage key sisp_billing_groups_v1), so they travel in an
  // optional `settings.billingGroups` section. Written only when at
  // least one group exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.billingGroups) && options.billingGroups.length) {
    const cleaned = sanitizeBillingGroups(options.billingGroups);
    if (cleaned.length) document.settings = { ...(document.settings || {}), billingGroups: cleaned };
  }
  // SISP-37: suspense (unidentified) wallet transfers live outside the
  // ledger state (localStorage key sisp_suspense_payments_v1), so they
  // travel in an optional `settings.suspensePayments` section. Written
  // only when at least one entry exists; readers that predate it ignore
  // the field.
  if (options && typeof options === 'object' && Array.isArray(options.suspensePayments) && options.suspensePayments.length) {
    const cleaned = sanitizeSuspensePayments(options.suspensePayments);
    if (cleaned.length) document.settings = { ...(document.settings || {}), suspensePayments: cleaned };
  }
  // Backup Tier-1: advance allocations (money paid ahead for future months) live outside the ledger state
  // (localStorage key shahdara_advance_allocations_v1), so they travel in an optional
  // `settings.advanceAllocations` section. Written only when at least one record
  // exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.advanceAllocations) && options.advanceAllocations.length) {
    const cleaned = normalizeAdvanceAllocationList(options.advanceAllocations);
    if (cleaned.length) document.settings = { ...(document.settings || {}), advanceAllocations: cleaned };
  }
  // Backup Tier-1: part-payment allocations (how a part payment was spread over bills) live outside the ledger state
  // (localStorage key shahdara_part_payment_allocations_v1), so they travel in an optional
  // `settings.partPaymentAllocations` section. Written only when at least one record
  // exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.partPaymentAllocations) && options.partPaymentAllocations.length) {
    const cleaned = normalizePartPaymentAllocationList(options.partPaymentAllocations);
    if (cleaned.length) document.settings = { ...(document.settings || {}), partPaymentAllocations: cleaned };
  }
  // Backup Tier-1: split receipts (one receipt paid across methods) live outside the ledger state
  // (localStorage key shahdara_split_receipts_v1), so they travel in an optional
  // `settings.splitReceipts` section. Written only when at least one record
  // exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.splitReceipts) && options.splitReceipts.length) {
    const cleaned = normalizeSplitReceiptList(options.splitReceipts);
    if (cleaned.length) document.settings = { ...(document.settings || {}), splitReceipts: cleaned };
  }
  // Backup Tier-1: bank credits (money that arrived in the bank) live outside the ledger state
  // (localStorage key shahdara_bank_credits_v1), so they travel in an optional
  // `settings.bankCredits` section. Written only when at least one record
  // exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.bankCredits) && options.bankCredits.length) {
    const cleaned = normalizeBankCreditList(options.bankCredits);
    if (cleaned.length) document.settings = { ...(document.settings || {}), bankCredits: cleaned };
  }
  // Backup Tier-1: collector settlement statements live outside the ledger state
  // (localStorage key shahdara_collector_settlements_v1), so they travel in an optional
  // `settings.collectorSettlements` section. Written only when at least one record
  // exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.collectorSettlements) && options.collectorSettlements.length) {
    const cleaned = normalizeSettlementList(options.collectorSettlements);
    if (cleaned.length) document.settings = { ...(document.settings || {}), collectorSettlements: cleaned };
  }
  // Backup Tier-1 slice 2: cash reconciliations (month-end cash proof) live outside the ledger
  // state (localStorage key shahdara_cash_reconciliation_v1), so they travel in an
  // optional `settings.cashReconciliations` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.cashReconciliations) && options.cashReconciliations.length) {
    const cleaned = normalizeCashReconList(options.cashReconciliations);
    if (cleaned.length) document.settings = { ...(document.settings || {}), cashReconciliations: cleaned };
  }
  // Backup Tier-1 slice 2: daily cash handovers (collector cash signed over each day) live outside the ledger
  // state (localStorage key shahdara_daily_cash_handovers_v1), so they travel in an
  // optional `settings.dailyCashHandovers` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.dailyCashHandovers) && options.dailyCashHandovers.length) {
    const cleaned = sanitizeDailyCashHandovers(options.dailyCashHandovers);
    if (cleaned.length) document.settings = { ...(document.settings || {}), dailyCashHandovers: cleaned };
  }
  // Din-band snapshots (Chief No.7): roz ki aggregate tasveer ledger
  // state se bahar hai (localStorage shahdara_din_band_snapshots_v1),
  // is liye optional settings.dinBandSnapshots section mein jati hai.
  // Sirf jab record ho; puranay reader field ignore karte hain.
  if (options && typeof options === 'object' && Array.isArray(options.dinBandSnapshots) && options.dinBandSnapshots.length) {
    const cleaned = normalizeDinBandList(options.dinBandSnapshots);
    if (cleaned.length) document.settings = { ...(document.settings || {}), dinBandSnapshots: cleaned };
  }
  // Duplicate guard aggregate ginti (Chief Gemini HAAN 2027-01-02):
  // sirf mahina ginti hai, zaati data is mein hai hi nahi, is liye
  // optional settings.duplicateGuardLog section mein backup ke
  // saath jati hai. Sirf jab record ho; puranay reader ignore.
  if (options && typeof options === 'object' && Array.isArray(options.duplicateGuardLog) && options.duplicateGuardLog.length) {
    const cleaned = normalizeDuplicateGuardLog(options.duplicateGuardLog);
    if (cleaned.length) document.settings = { ...(document.settings || {}), duplicateGuardLog: cleaned };
  }
  // Bill mismatch aggregate ginti (Chief Gemini HAAN 2027-01-02):
  // wohi qaida, optional settings.billMismatchLog section.
  if (options && typeof options === 'object' && Array.isArray(options.billMismatchLog) && options.billMismatchLog.length) {
    const cleaned = normalizeBillMismatchLog(options.billMismatchLog);
    if (cleaned.length) document.settings = { ...(document.settings || {}), billMismatchLog: cleaned };
  }
  // Backdated entry aggregate ginti (Chief Gemini HAAN 2027-01-02):
  // wohi qaida, optional settings.backdatedEntryLog section.
  if (options && typeof options === 'object' && Array.isArray(options.backdatedEntryLog) && options.backdatedEntryLog.length) {
    const cleaned = normalizeBackdatedEntryLog(options.backdatedEntryLog);
    if (cleaned.length) document.settings = { ...(document.settings || {}), backdatedEntryLog: cleaned };
  }
  // Band-connection bill aggregate ginti (Chief Gemini HAAN
  // 2027-01-02): wohi qaida, optional settings.closedBillLog.
  if (options && typeof options === 'object' && Array.isArray(options.closedBillLog) && options.closedBillLog.length) {
    const cleaned = normalizeClosedBillLog(options.closedBillLog);
    if (cleaned.length) document.settings = { ...(document.settings || {}), closedBillLog: cleaned };
  }
  // Bill pre-check tasdeeq ginti (Chief Gemini HAAN No.9): wohi
  // qaida, optional settings.billPrecheckLog section.
  if (options && typeof options === 'object' && Array.isArray(options.billPrecheckLog) && options.billPrecheckLog.length) {
    const cleaned = normalizeBillPrecheckLog(options.billPrecheckLog);
    if (cleaned.length) document.settings = { ...(document.settings || {}), billPrecheckLog: cleaned };
  }
  // Extra Charges / Extra Device (Chief 2027-01-02): entries aur
  // yaad prices ledger state se bahar hain (localStorage
  // shahdara_extra_charges_v1), is liye optional
  // settings.extraCharges section. Sirf jab entry ya price ho.
  if (options && typeof options === 'object' && options.extraCharges && typeof options.extraCharges === 'object') {
    const cleaned = normalizeExtraChargeStore(options.extraCharges);
    if (cleaned.entries.length || Object.keys(cleaned.prices).length) {
      document.settings = { ...(document.settings || {}), extraCharges: cleaned };
    }
  }
  // Backup Tier-1 slice 2: field expense notes (small field spending per visit) live outside the ledger
  // state (localStorage key shahdara_field_expenses_v1), so they travel in an
  // optional `settings.fieldExpenses` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.fieldExpenses) && options.fieldExpenses.length) {
    const cleaned = normalizeFieldExpenseList(options.fieldExpenses);
    if (cleaned.length) document.settings = { ...(document.settings || {}), fieldExpenses: cleaned };
  }
  // Backup Tier-1 slice 2: arrears write-offs (approved written-off bills) live outside the ledger
  // state (localStorage key shahdara_arrears_writeoffs_v1), so they travel in an
  // optional `settings.arrearsWriteoffs` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.arrearsWriteoffs) && options.arrearsWriteoffs.length) {
    const cleaned = normalizeWriteOffList(options.arrearsWriteoffs);
    if (cleaned.length) document.settings = { ...(document.settings || {}), arrearsWriteoffs: cleaned };
  }
  // Backup Tier-1 slice 2: petty cash advances and spends live
  // outside the ledger state (localStorage key
  // shahdara_petty_cash_v1) as one {advances, spends} object, so
  // they travel in an optional `settings.pettyCash` section.
  if (options && typeof options === 'object' && options.pettyCash) {
    const cleanedPettyCash = sanitizePettyCash(options.pettyCash);
    if (cleanedPettyCash) document.settings = { ...(document.settings || {}), pettyCash: cleanedPettyCash };
  }
  // Backup Tier-1 slice 3: Easypaisa inbox rows (wallet transfers awaiting recording) live outside the ledger
  // state (localStorage key easypaisaInbox.items), so they travel in an
  // optional `settings.easypaisaInbox` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.easypaisaInbox) && options.easypaisaInbox.length) {
    const cleaned = sanitizeEasypaisaInbox(options.easypaisaInbox);
    if (cleaned.length) document.settings = { ...(document.settings || {}), easypaisaInbox: cleaned };
  }
  // Backup Tier-1 slice 3: offline payment queue items (field actions not yet synced) live outside the ledger
  // state (localStorage key shahdara_offline_payment_queue), so they travel in an
  // optional `settings.offlinePaymentQueue` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.offlinePaymentQueue) && options.offlinePaymentQueue.length) {
    const cleaned = sanitizeOfflinePaymentQueue(options.offlinePaymentQueue);
    if (cleaned.length) document.settings = { ...(document.settings || {}), offlinePaymentQueue: cleaned };
  }
  // Backup Tier-1 slice 3: payment claims (customer says they already paid) live outside the ledger
  // state (localStorage key shahdara_payment_claims_v1), so they travel in an
  // optional `settings.paymentClaims` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.paymentClaims) && options.paymentClaims.length) {
    const cleaned = normalizePaymentClaimList(options.paymentClaims);
    if (cleaned.length) document.settings = { ...(document.settings || {}), paymentClaims: cleaned };
  }
  // Backup Tier-1 slice 3: credit entries (overpayment credit owed to a customer) live outside the ledger
  // state (localStorage key shahdara_credit_entries_v1), so they travel in an
  // optional `settings.creditEntries` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.creditEntries) && options.creditEntries.length) {
    const cleaned = normalizeCreditEntryList(options.creditEntries);
    if (cleaned.length) document.settings = { ...(document.settings || {}), creditEntries: cleaned };
  }
  // Backup Tier-1 slice 3: credit applications (credit applied to a named bill) live outside the ledger
  // state (localStorage key shahdara_credit_applications_v1), so they travel in an
  // optional `settings.creditApplications` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.creditApplications) && options.creditApplications.length) {
    const cleaned = normalizeCreditApplicationList(options.creditApplications);
    if (cleaned.length) document.settings = { ...(document.settings || {}), creditApplications: cleaned };
  }
  // Backup Tier-1 slice 4: loan equipment tracker records (loan ONU/router units out with customers) live outside the ledger
  // state (localStorage key shahdara_loan_tracker_v1), so they travel in an
  // optional `settings.loanTracker` section. Written only when at
  // least one record exists; older readers ignore the field. This is
  // NOT the money loan ledger (`settings.loans`, already backed up).
  if (options && typeof options === 'object' && Array.isArray(options.loanTracker) && options.loanTracker.length) {
    const cleaned = normalizeLoanList(options.loanTracker);
    if (cleaned.length) document.settings = { ...(document.settings || {}), loanTracker: cleaned };
  }
  // Backup Tier-1 slice 4: connection credit transfers (credit moved between two connections of the same customer) live outside the ledger
  // state (localStorage key shahdara_connection_credit_transfers_v1), so they travel in an
  // optional `settings.connectionCreditTransfers` section. Written only when at
  // least one record exists; older readers ignore the field. This is
  // NOT the cross-customer register (`settings.creditTransfers`).
  if (options && typeof options === 'object' && Array.isArray(options.connectionCreditTransfers) && options.connectionCreditTransfers.length) {
    const cleaned = normalizeConnectionCreditTransferList(options.connectionCreditTransfers);
    if (cleaned.length) document.settings = { ...(document.settings || {}), connectionCreditTransfers: cleaned };
  }
  // Backup Tier-1 slice 4: generic offline sync queue items (field actions awaiting sync) live outside the ledger
  // state (localStorage key shahdara_offline_sync_queue), so they travel in an
  // optional `settings.offlineSyncQueue` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.offlineSyncQueue) && options.offlineSyncQueue.length) {
    const cleaned = sanitizeOfflineSyncQueue(options.offlineSyncQueue);
    if (cleaned.length) document.settings = { ...(document.settings || {}), offlineSyncQueue: cleaned };
  }
  // Backup Tier-1 slice 4: Easypaisa inbox settings (sheet URL, owner
  // number, auto-match) live outside the ledger state (localStorage
  // key easypaisaInbox.settings), so they travel in an optional
  // `settings.easypaisaInboxSettings` section. Written only when the
  // owner changed something from factory defaults; older readers
  // ignore the field.
  if (options && typeof options === 'object' && options.easypaisaInboxSettings && typeof options.easypaisaInboxSettings === 'object') {
    const cleaned = sanitizeEasypaisaInboxSettings(options.easypaisaInboxSettings);
    if (cleaned && !sameJson(cleaned, EASYPAISA_INBOX_SETTINGS_DEFAULTS)) {
      document.settings = { ...(document.settings || {}), easypaisaInboxSettings: cleaned };
    }
  }
  // Backup Tier-1 slice 5: cash refunds handed back to customers live outside the ledger
  // state (localStorage key shahdara_refund_records_v1), so they travel in an
  // optional `settings.refundRecords` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.refundRecords) && options.refundRecords.length) {
    const cleaned = sanitizeRefundRecords(options.refundRecords);
    if (cleaned.length) document.settings = { ...(document.settings || {}), refundRecords: cleaned };
  }
  // Backup Tier-1 slice 5: arrears repayment plans with dated instalments live outside the ledger
  // state (localStorage key shahdara_repayment_plans_v1), so they travel in an
  // optional `settings.repaymentPlans` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.repaymentPlans) && options.repaymentPlans.length) {
    const cleaned = sanitizeRepaymentPlans(options.repaymentPlans);
    if (cleaned.length) document.settings = { ...(document.settings || {}), repaymentPlans: cleaned };
  }
  // Backup Tier-1 slice 5: customer-requested callbacks still to make live outside the ledger
  // state (localStorage key shahdara_callback_queue_v1), so they travel in an
  // optional `settings.callbackQueue` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.callbackQueue) && options.callbackQueue.length) {
    const cleaned = normalizeCallbackQueueList(options.callbackQueue);
    if (cleaned.length) document.settings = { ...(document.settings || {}), callbackQueue: cleaned };
  }
  // Backup Tier-1 slice 5: ISP equipment still to recover from departed customers live outside the ledger
  // state (localStorage key shahdara_recovery_queue_v1), so they travel in an
  // optional `settings.recoveryQueue` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.recoveryQueue) && options.recoveryQueue.length) {
    const cleaned = normalizeRecoveryList(options.recoveryQueue);
    if (cleaned.length) document.settings = { ...(document.settings || {}), recoveryQueue: cleaned };
  }
  // Backup Tier-1 slice 6: Waada promise-to-pay history live outside the ledger
  // state (localStorage key shahdara_collection_promises_v1), so they travel in an
  // optional `settings.waadaPromises` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.waadaPromises) && options.waadaPromises.length) {
    const cleaned = sanitizeWaadaPromises(options.waadaPromises);
    if (cleaned.length) document.settings = { ...(document.settings || {}), waadaPromises: cleaned };
  }
  // Backup Tier-1 slice 6: collection promise-versus-actual records live outside the ledger
  // state (localStorage key shahdara_collection_promises_v2), so they travel in an
  // optional `settings.collectionPromises` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.collectionPromises) && options.collectionPromises.length) {
    const cleaned = sanitizeCollectionPromises(options.collectionPromises);
    if (cleaned.length) document.settings = { ...(document.settings || {}), collectionPromises: cleaned };
  }
  // Backup Tier-1 slice 6: operator service-promise commitments live outside the ledger
  // state (localStorage key shahdara_promise_tracker_v1), so they travel in an
  // optional `settings.promiseTracker` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.promiseTracker) && options.promiseTracker.length) {
    const cleaned = normalizePromiseList(options.promiseTracker);
    if (cleaned.length) document.settings = { ...(document.settings || {}), promiseTracker: cleaned };
  }
  // Backup Tier-1 slice 6: per-device equipment deposit records live outside the ledger
  // state (localStorage key shahdara_deposit_register_v1), so they travel in an
  // optional `settings.depositRegister` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.depositRegister) && options.depositRegister.length) {
    const cleaned = normalizeDepositList(options.depositRegister);
    if (cleaned.length) document.settings = { ...(document.settings || {}), depositRegister: cleaned };
  }
  // Backup Tier-1 slice 6: security-deposit interest and adjustment notes live outside the ledger
  // state (localStorage key shahdara_deposit_notes_v1), so they travel in an
  // optional `settings.depositNotes` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.depositNotes) && options.depositNotes.length) {
    const cleaned = sanitizeDepositNotes(options.depositNotes);
    if (cleaned.length) document.settings = { ...(document.settings || {}), depositNotes: cleaned };
  }
  // Backup Tier-1 slice 6: physical receipt-book custody records live outside the ledger
  // state (localStorage key shahdara_receipt_books_v1), so they travel in an
  // optional `settings.receiptBooks` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.receiptBooks) && options.receiptBooks.length) {
    const cleaned = normalizeReceiptBookList(options.receiptBooks);
    if (cleaned.length) document.settings = { ...(document.settings || {}), receiptBooks: cleaned };
  }
  // Backup Tier-1 slice 7: bank deposit slip records live outside the ledger
  // state (localStorage key shahdara_deposit_slips_v1), so they travel in an
  // optional `settings.depositSlips` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.depositSlips) && options.depositSlips.length) {
    const cleaned = normalizeDepositSlipList(options.depositSlips);
    if (cleaned.length) document.settings = { ...(document.settings || {}), depositSlips: cleaned };
  }
  // Backup Tier-1 slice 7: security-deposit top-up records live outside the ledger
  // state (localStorage key shahdara_deposit_topups_v1), so they travel in an
  // optional `settings.depositTopUps` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.depositTopUps) && options.depositTopUps.length) {
    const cleaned = normalizeDepositTopUpList(options.depositTopUps);
    if (cleaned.length) document.settings = { ...(document.settings || {}), depositTopUps: cleaned };
  }
  // Backup Tier-1 slice 7: service-promise delivery check records live outside the ledger
  // state (localStorage key shahdara_promise_delivery_checks_v1), so they travel in an
  // optional `settings.promiseDeliveryChecks` section. Written only when at
  // least one record exists; older readers ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.promiseDeliveryChecks) && options.promiseDeliveryChecks.length) {
    const cleaned = normalizePromiseDeliveryCheckList(options.promiseDeliveryChecks);
    if (cleaned.length) document.settings = { ...(document.settings || {}), promiseDeliveryChecks: cleaned };
  }
  // SISP-152: dead splitter-port lockouts live outside the ledger state
  // (localStorage key sisp_dead_ports_v1), so they travel in an optional
  // `settings.deadPorts` section. Written only when at least one port is
  // locked; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && Array.isArray(options.deadPorts) && options.deadPorts.length) {
    const cleaned = sanitizeDeadPorts(options.deadPorts);
    if (cleaned.length) document.settings = { ...(document.settings || {}), deadPorts: cleaned };
  }
  // SISP-127: field bag movements live outside the ledger state
  // (localStorage key sisp_field_bag_v1), so they travel in an
  // optional `settings.fieldBagMovements` section. Written only when
  // at least one movement exists; readers that predate it ignore the
  // field.
  if (options && typeof options === 'object' && Array.isArray(options.fieldBagMovements) && options.fieldBagMovements.length) {
    const cleaned = sanitizeFieldBagMovements(options.fieldBagMovements);
    if (cleaned.length) document.settings = { ...(document.settings || {}), fieldBagMovements: cleaned };
  }
  // SISP-122: street pole registry lives outside the ledger state
  // (localStorage key sisp_poles_registry_v1), so it travels in an
  // optional `settings.polesRegistry` section. Written only when at
  // least one pole exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.polesRegistry) && options.polesRegistry.length) {
    const cleaned = sanitizePolesRegistry(options.polesRegistry);
    if (cleaned.length) document.settings = { ...(document.settings || {}), polesRegistry: cleaned };
  }
  // SISP-119: fiber drum records live outside the ledger state
  // (localStorage key sisp_fiber_drums_v1), so they travel in an
  // optional `settings.fiberDrums` section. Written only when at least
  // one drum exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.fiberDrums) && options.fiberDrums.length) {
    const cleaned = sanitizeFiberDrums(options.fiberDrums);
    if (cleaned.length) document.settings = { ...(document.settings || {}), fiberDrums: cleaned };
  }
  // SISP-109: post-storm inspection runs live outside the ledger state
  // (localStorage key sisp_storm_inspections_v1), so they travel in an
  // optional `settings.stormInspections` section. Written only when at
  // least one dated run exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && options.stormInspections) {
    const cleaned = sanitizeStormInspections(options.stormInspections);
    if (cleaned.runs.length) document.settings = { ...(document.settings || {}), stormInspections: cleaned };
  }
  // SISP-107: supplier credit purchases (payable khata) live outside
  // the ledger state (localStorage key sisp_supplier_khata_v1), so they
  // travel in an optional `settings.supplierKhata` section. Written
  // only when at least one purchase exists; readers that predate it
  // ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.supplierKhata) && options.supplierKhata.length) {
    const cleaned = sanitizeSupplierKhata(options.supplierKhata);
    if (cleaned.length) document.settings = { ...(document.settings || {}), supplierKhata: cleaned };
  }
  // SISP-93: collector commission rules live outside the ledger state
  // (localStorage key sisp_commission_rules_v1), so they travel in an
  // optional `settings.commissionRules` section. Written only when at
  // least one rule exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.commissionRules) && options.commissionRules.length) {
    const cleaned = sanitizeCommissionRules(options.commissionRules);
    if (cleaned.length) document.settings = { ...(document.settings || {}), commissionRules: cleaned };
  }
  // SISP-62: power backup nodes (OLT / feeder UPS registry + outage
  // timers) live outside the ledger state (localStorage key
  // sisp_ups_nodes_v1), so they travel in an optional
  // `settings.upsNodes` section — including any running outage, so a
  // restore mid-loadshedding keeps the battery timer honest. Written
  // only when at least one node exists; readers that predate it
  // ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.upsNodes) && options.upsNodes.length) {
    const cleaned = sanitizeUpsNodes(options.upsNodes);
    if (cleaned.length) document.settings = { ...(document.settings || {}), upsNodes: cleaned };
  }
  // SISP-40: referral credit queue entries live outside the ledger state
  // (localStorage key sisp_referral_credits_v1), so they travel in an
  // optional `settings.referralCredits` section. Written only when at
  // least one entry exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.referralCredits) && options.referralCredits.length) {
    const cleaned = sanitizeReferralCredits(options.referralCredits);
    if (cleaned.length) document.settings = { ...(document.settings || {}), referralCredits: cleaned };
  }
  // SISP-147: feeder cables (dark-fiber core registry) live outside the
  // ledger state (localStorage key sisp_feeder_cables_v1), so they travel
  // in an optional `settings.feederCables` section. Written only when at
  // least one cable exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.feederCables) && options.feederCables.length) {
    const cleaned = sanitizeFeederCables(options.feederCables);
    if (cleaned.length) document.settings = { ...(document.settings || {}), feederCables: cleaned };
  }
  // SISP-111: cross-customer credit transfer records live outside the
  // ledger state (localStorage key sisp_credit_transfers_v1), so they
  // travel in an optional `settings.creditTransfers` section. Written
  // only when at least one entry exists; readers that predate it
  // ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.creditTransfers) && options.creditTransfers.length) {
    const cleaned = sanitizeCreditTransfers(options.creditTransfers);
    if (cleaned.length) document.settings = { ...(document.settings || {}), creditTransfers: cleaned };
  }
  // SISP-82: field tool custody records live outside the ledger state
  // (localStorage key sisp_field_tools_v1), so they travel in an
  // optional `settings.fieldTools` section. Written only when at least
  // one tool exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.fieldTools) && options.fieldTools.length) {
    const cleaned = sanitizeFieldTools(options.fieldTools);
    if (cleaned.length) document.settings = { ...(document.settings || {}), fieldTools: cleaned };
  }
  // SISP-78: joint closure (JC box) splice maps live outside the
  // ledger state (localStorage key sisp_splice_closures_v1), so they
  // travel in an optional `settings.spliceClosures` section. Written
  // only when at least one closure exists; readers that predate it
  // ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.spliceClosures) && options.spliceClosures.length) {
    const cleaned = sanitizeSpliceClosures(options.spliceClosures);
    if (cleaned.length) document.settings = { ...(document.settings || {}), spliceClosures: cleaned };
  }
  // SISP-64: bad-debt write-off records live outside the ledger state
  // (localStorage key sisp_bad_debts_v1), so they travel in an optional
  // `settings.badDebts` section. Written only when at least one entry
  // exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && Array.isArray(options.badDebts) && options.badDebts.length) {
    const cleaned = sanitizeBadDebts(options.badDebts);
    if (cleaned.length) document.settings = { ...(document.settings || {}), badDebts: cleaned };
  }
  // SISP-20: monthly closing notes live outside the ledger state
  // (localStorage key sisp_monthly_closing_notes_v1), so they travel in an
  // optional `settings.monthlyClosingNotes` section. Written only when at
  // least one note exists; readers that predate it ignore the unknown field.
  if (options && typeof options === 'object' && options.monthlyClosingNotes && typeof options.monthlyClosingNotes === 'object' && !Array.isArray(options.monthlyClosingNotes)) {
    const cleaned = sanitizeMonthlyClosingNotes(options.monthlyClosingNotes);
    if (Object.keys(cleaned).length) document.settings = { ...(document.settings || {}), monthlyClosingNotes: cleaned };
  }
  // SISP-167: splitter box connector polish lives outside the ledger
  // state (localStorage key sisp_splitter_polish_v1), so it travels in
  // an optional `settings.splitterPolish` section. Written only when at
  // least one box polish is recorded; readers that predate it ignore
  // the field.
  if (options && typeof options === 'object' && options.splitterPolish && typeof options.splitterPolish === 'object' && !Array.isArray(options.splitterPolish)) {
    const cleaned = sanitizeSplitterPolishMap(options.splitterPolish);
    if (Object.keys(cleaned).length) document.settings = { ...(document.settings || {}), splitterPolish: cleaned };
  }
  // SISP-92: splitter-box GPS pins live outside the ledger state
  // (localStorage key sisp_splitter_box_gps_v1), so they travel in an
  // optional `settings.splitterBoxGps` section. Written only when at
  // least one pin exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && options.splitterBoxGps && typeof options.splitterBoxGps === 'object' && !Array.isArray(options.splitterBoxGps)) {
    const cleaned = sanitizeSplitterBoxGps(options.splitterBoxGps);
    if (Object.keys(cleaned).length) document.settings = { ...(document.settings || {}), splitterBoxGps: cleaned };
  }
  // SISP-27: fixed overhead templates + postings live outside the ledger
  // state (localStorage key sisp_overheads_v1), so they travel in an
  // optional `settings.overheads` section. Written only when a default
  // override or a posting exists; readers that predate it ignore the
  // unknown field. Placed before the checksum stamp so the stamp covers it.
  if (options && typeof options === 'object' && options.overheads && typeof options.overheads === 'object' && !Array.isArray(options.overheads)) {
    const cleaned = sanitizeOverheads(options.overheads);
    if (cleaned.templates.length || cleaned.postings.length) document.settings = { ...(document.settings || {}), overheads: cleaned };
  }
  // Hisaab Clearly Visible (H1): upstream provider records live outside
  // the ledger state (localStorage key sisp_upstream_providers_v1), so
  // they travel in an optional `settings.upstreamProviders` section.
  // Written only when at least one provider exists; readers that predate
  // it ignore the unknown field. Placed before the checksum stamp so the
  // stamp covers it.
  if (options && typeof options === 'object' && options.upstreamProviders && typeof options.upstreamProviders === 'object' && !Array.isArray(options.upstreamProviders)) {
    const cleaned = sanitizeUpstreamProviders(options.upstreamProviders);
    if (cleaned.providers.length) document.settings = { ...(document.settings || {}), upstreamProviders: cleaned };
  }
  // SISP-134: monthly expense budget caps live outside the ledger
  // state (localStorage key sisp_expense_budgets_v1), so they travel in
  // an optional `settings.expenseBudgets` section. Written only when at
  // least one cap exists; readers that predate it ignore the field.
  if (options && typeof options === 'object' && options.expenseBudgets && typeof options.expenseBudgets === 'object' && !Array.isArray(options.expenseBudgets)) {
    const cleaned = sanitizeExpenseBudgets(options.expenseBudgets);
    if (Object.keys(cleaned).length) document.settings = { ...(document.settings || {}), expenseBudgets: cleaned };
  }
  // SISP-10: checksum-verified transfer. The stamp covers the canonical
  // (key-sorted) form of the document, so it survives re-formatting, and
  // readers that predate it ignore the unknown field — old backups and old
  // app versions keep working in both directions.
  // SISP-22: partner ledger entries + monthly settlement slips live outside
  // the ledger state (localStorage keys sisp_partner_ledger_v1 /
  // sisp_partner_settlements_v1), so they travel in optional
  // `settings.partnerLedger` / `settings.partnerSettlements` sections.
  // Written only when at least one record exists; readers that predate
  // them ignore the unknown fields.
  if (options && typeof options === 'object' && Array.isArray(options.partnerLedger) && options.partnerLedger.length) {
    const cleaned = sanitizePartnerLedgerEntries(options.partnerLedger);
    if (cleaned.length) document.settings = { ...(document.settings || {}), partnerLedger: cleaned };
  }
  if (options && typeof options === 'object' && Array.isArray(options.partnerSettlements) && options.partnerSettlements.length) {
    const cleaned = sanitizePartnerSettlements(options.partnerSettlements);
    if (cleaned.length) document.settings = { ...(document.settings || {}), partnerSettlements: cleaned };
  }
  // SISP-73: the partner settings object (the Installation CapEx split
  // toggle, localStorage key sisp_partner_settings_v1) travels in an
  // optional `settings.partnerSettings` section. Like the SISP-46
  // branch-guard stamp it is written whenever the caller supplies it —
  // the toggle IS the owner's split choice and must round-trip onto a
  // fresh device. Readers that predate it ignore the unknown field.
  // Placed before the checksum stamp so the checksum covers it.
  if (options && typeof options === 'object' && options.partnerSettings && typeof options.partnerSettings === 'object' && !Array.isArray(options.partnerSettings)) {
    document.settings = { ...(document.settings || {}), partnerSettings: sanitizePartnerSettings(options.partnerSettings) };
  }
  // SISP-114: the optional charity / sadqah reserve percentage (device
  // setting, localStorage key sisp_charity_reserve_v1) travels in an
  // optional `settings.charityReserve` section. Written only when the
  // percentage is above 0 — 0% is the default on every device, so
  // there is nothing to carry — and placed before the checksum stamp
  // so the stamp covers it. Readers that predate it ignore the field.
  if (options && typeof options === 'object' && options.charityReserve && typeof options.charityReserve === 'object' && !Array.isArray(options.charityReserve)) {
    const cleaned = sanitizeCharityReserveSettings(options.charityReserve);
    if (cleaned.charityReservePct > 0) document.settings = { ...(document.settings || {}), charityReserve: cleaned };
  }
  // SISP-34: voided payment records live outside the ledger state
  // (localStorage key sisp_voided_payments_v1), so they travel in an
  // optional `settings.voidPayments` section. Written only when at least
  // one void exists; readers that predate it ignore the unknown field.
  // Placed BEFORE the checksum stamp so the checksum covers it.
  if (options && typeof options === 'object' && Array.isArray(options.voidPayments) && options.voidPayments.length) {
    const cleaned = sanitizeVoidPayments(options.voidPayments);
    if (cleaned.length) document.settings = { ...(document.settings || {}), voidPayments: cleaned };
  }
  // SISP-96: the owner's receipt footer settings (custom footer text,
  // EasyPaisa/NayaPay numbers, helpline, shops list) live outside the
  // ledger state (localStorage key sisp_receipt_footer_v1), so they
  // travel in an optional `settings.receiptFooter` section. Written
  // only when at least one field is configured (never for the empty
  // factory default); readers that predate it ignore the unknown field.
  // Placed BEFORE the checksum stamp so the checksum covers it.
  if (options && typeof options === 'object' && options.receiptFooter && typeof options.receiptFooter === 'object' && !Array.isArray(options.receiptFooter)) {
    const cleaned = sanitizeReceiptFooter(options.receiptFooter);
    if (!sameJson(cleaned, sanitizeReceiptFooter(getDefaultReceiptFooter()))) document.settings = { ...(document.settings || {}), receiptFooter: cleaned };
  }
  // SISP-46: the Multi-Branch Merge Guard stamp travels in an optional
  // `settings.branchGuard` section. Unlike the record sections above it
  // is written whenever the caller supplies a stamp (even for an empty
  // ledger — the stamp IS the lineage identity, and it must round-trip
  // onto a fresh device). Readers that predate it ignore the field.
  // Placed before the checksum stamp so the checksum covers it.
  if (options && typeof options === 'object' && options.branchGuard && typeof options.branchGuard === 'object') {
    const stamp = sanitizeBranchGuardStamp(options.branchGuard);
    if (stamp) document.settings = { ...(document.settings || {}), branchGuard: stamp };
  }
  // SISP-160: emergency runbook contacts live outside the ledger state
  // (localStorage key sisp_emergency_runbook_v1), so they travel in an
  // optional `settings.emergencyRunbook` section. Written only when at
  // least one contact field exists; readers that predate it ignore the
  // unknown field. Placed before the checksum stamp so it covers it.
  if (options && typeof options === 'object' && options.emergencyRunbook && typeof options.emergencyRunbook === 'object' && !Array.isArray(options.emergencyRunbook)) {
    const cleaned = sanitizeEmergencyRunbook(options.emergencyRunbook);
    if (hasEmergencyRunbookContacts(cleaned)) document.settings = { ...(document.settings || {}), emergencyRunbook: cleaned };
  }
  document.checksum = computeBackupChecksum(document);  return JSON.stringify(document, null, 2);}

/**
 * Validate a JSON backup and produce a preview-only, non-destructive merge. Existing
 * nonblank profile fields and conflicting bill values always win; unique receipts,
 * bills, incidents and profiles are added only after the user explicitly applies it.
 */
export function previewJsonBackupMerge(existingState, backupText, options = {}) {
  if (typeof backupText !== 'string' || backupText.length > MAX_BACKUP_CHARACTERS) throw new Error('Backup is too large or is not readable JSON. No local data has changed.');
  let document;
  try { document = JSON.parse(stripBackupBom(backupText)); }
  catch { throw new Error('Backup is not valid JSON. No local data has changed.'); }
  if (!document || typeof document !== 'object') throw new Error('Backup is not valid JSON. No local data has changed.');
  if (document.format !== BACKUP_FORMAT) throw new Error('This is not a supported Shahdara ISP Billing JSON backup. No local data has changed.');
  // A missing formatVersion is a legacy backup (treated as version 1);
  // a present-but-malformed one (0, negative, junk) is corruption no
  // app version wrote and must not silently coerce to version 1. The
  // delta-merge gate classifies with the same helper.
  const formatVersionVerdict = classifyBackupFormatVersion(document);
  if (formatVersionVerdict === 'newer') throw new Error('Backup format version is newer than supported by this app. No local data has changed.');
  if (formatVersionVerdict === 'invalid') throw new Error('Backup format version is invalid. No local data has changed.');
  if (formatVersionVerdict === 'legacy') document.formatVersion = 1;
  // SISP-10: checksum verification runs AFTER deep validation, not before
  // it. A mismatch means the file was corrupted or edited in transit, so
  // the preview is apply-blocked (canApply false) and the UI warns — but
  // validation errors (duplicate IDs, invalid snapshots, bad expenses)
  // still surface with their specific messages instead of being masked.
  // A missing checksum means a legacy backup: it still merges, reported
  // as 'unverified' so the preview can warn.
  const checksum = verifyBackupChecksum(backupText);
  // SISP-46: Multi-Branch Merge Guard. The incoming backup's lineage
  // stamp (settings.branchGuard) is classified against this device's
  // guard record (options.currentBranchGuard). The classification runs
  // only when the caller supplies that option — older callers keep the
  // pre-guard behaviour exactly. A blocked verdict (foreign or diverged
  // lineage) forces canApply false unless the operator armed the
  // explicit override (options.branchGuardOverride === true); the
  // merge computation itself is never altered by the guard, and the
  // existing state is never mutated by a preview.
  const branchGuardStamp = sanitizeBranchGuardStamp(
    (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
      ? document.settings.branchGuard
      : undefined
  );
  const hasLocalGuardOption = Boolean(options && typeof options === 'object' && Object.hasOwn(options, 'currentBranchGuard'));
  const localBranchGuard = hasLocalGuardOption ? sanitizeBranchGuard(options.currentBranchGuard) : null;
  const branchGuardVerdict = !hasLocalGuardOption
    ? { status:'not-checked', blocked:false, requiresOverride:false, silent:true }
    : classifyBranchGuardRestore({ guard: localBranchGuard, stamp: branchGuardStamp, localCustomerCount: Array.isArray(existingState?.customers) ? existingState.customers.length : 0, localFingerprint: fingerprintState(existingState) });
  const branchGuard = { ...branchGuardVerdict, stamp: branchGuardStamp };
  const branchGuardOverrideApplied = branchGuard.blocked && options?.branchGuardOverride === true;
  const incomingState = validateBackupState(document.state);
  // SISP-183: side-by-side receipt delta for the preview UI, computed
  // with the merge's own dedup identity (customer id + bill month +
  // payment id, see branch-guard.js). Display only — it never feeds
  // the guard verdict, the merge, or canApply.
  const receiptDelta = computeReceiptDelta(existingState, incomingState);
  const current = deepCopy(existingState);
  const conflicts = [];
  const counts = { addedCustomers:0, mergedCustomers:0, addedBills:0, addedPayments:0, addedIncidents:0, addedInventoryItems:0, addedInventoryMovements:0, addedExpenses:0, addedSaadAttendanceDays:0, addedUmairWorkdays:0, addedMonthlyClosings:0, filledProfileFields:0, digitalPaymentsSettingsRestored:0, receiptFooterRestored:0, shopSettlementsRestored:0, complaintsRestored:0, roznamchaDaysRestored:0, ticketsRestored:0, monthlyClosingNotesRestored:0, emergencyRunbookRestored:0, splitterBoxGpsRestored:0, partnerLedgerRestored:0, partnerSettlementsRestored:0, charityReserveRestored:0, partnerSettingsRestored:0, voidPaymentsRestored:0, homeBudgetRestored:0, waTemplatesRestored:0, billReminderDesignsRestored:0, splitterPolishRestored:0, commissionRulesRestored:0, changes:0 };  const addConflict = (customer, field) => conflicts.push({ customerNumber:customer.customerNumber, name:customer.name, field });  const nonempty = value => !(value === null || value === undefined || value === '');  const mergeField = (target, source, key, customer) => {

    const oldValue = target[key]; const newValue = source[key];
    if (sameJson(oldValue, newValue) || (!nonempty(oldValue) && !nonempty(newValue))) return;
    if (key === 'serviceStatus' && (!oldValue || oldValue === 'not-set') && newValue !== 'not-set') { target[key] = newValue; counts.filledProfileFields++; counts.changes++; return; }
    if (!nonempty(oldValue) && nonempty(newValue)) { target[key] = deepCopy(newValue); counts.filledProfileFields++; counts.changes++; return; }
    if (nonempty(oldValue) && !nonempty(newValue)) return;
    addConflict(customer, key);
  };
  for (const backupCustomer of incomingState.customers) {
    const byId = current.customers.find(customer => customer.id === backupCustomer.id);
    const byNumber = current.customers.find(customer => customer.customerNumber === backupCustomer.customerNumber);
    const byName = current.customers.find(customer => customer.name.trim().toLocaleLowerCase() === backupCustomer.name.trim().toLocaleLowerCase());
    if (!byId) {
      if (byNumber || byName) {
        addConflict(backupCustomer, byNumber ? 'customer number belongs to a different profile' : 'customer name belongs to a different profile');
        continue;
      }
      current.customers.push(deepCopy(backupCustomer));
      counts.addedCustomers++; counts.addedBills += backupCustomer.bills.length; counts.addedPayments += backupCustomer.bills.reduce((sum,bill)=>sum+bill.payments.length,0); counts.addedIncidents += backupCustomer.incidents.length; counts.changes++;
      continue;
    }
    if (byId.customerNumber !== backupCustomer.customerNumber || byId.name.trim().toLocaleLowerCase() !== backupCustomer.name.trim().toLocaleLowerCase()) {
      addConflict(backupCustomer, 'customer ID, number, or name identity differs');
      continue;
    }
    counts.mergedCustomers++;
    const customer = byId;
    for (const key of ['mohalla','zone','address','phone','whatsappPhone','alternatePhone','cnic','ispProvider','serviceStatus','packageSpeed','monthlySellingAmount','monthlyPurchaseCost','billingStartMonth','connectionDate','expiryDate','cancellationDate','connectionFee','connectionFeeCollected','routerModel','routerPrice','fiberMeters','mediaConverterCost','linemanInstallFee','fiberPerMeterRate','otherInstallCost','wireCost','routerOwnership','mediaConverterOwnership','serialNumber','securityDeposit','depositSettlement','addedOn','archived','archivedAt','promiseDate','promiseAmount','promiseNote','nameUrdu','fatherOrReferenceName','upstreamCustomerId','fiberZone','feederHostCreditPKR','paused','pauseStartDate','autoResumeDate','pppoeUsername','pppoePassword','staticIp','macAddress','wifiSsid','wifiPassword','routerAdminPort','routerAdminPassword','poleNumber','boxLocationNote','dropWireCoreColor','installedByLineman','referredByCustomerId','customerConverterSide','doNotSuspendUntil','doNotSuspendReason','preferredVisitWindow','disconnectReason','disconnectNote','winBackOfferSentAt','residenceType','landlordOrGuarantorName','landlordPhone','seasonalRatePKR','seasonalUntilMonth','restorePackageRatePKR','onuConnectorType']) mergeField(customer, backupCustomer, key, backupCustomer);
    // SISP-138: the last-contact stamp merges by recency, never as a
    // plain field fill and never as a conflict — contact history only
    // moves forward, so the later stamp (fixed-format strings compare
    // chronologically) wins as a pair; a stamp present on only one side
    // is kept.
    {
      const localPair = sanitizeContactPair(customer);
      const incomingPair = sanitizeContactPair(backupCustomer);
      if (incomingPair.lastContactedAt !== null
        && (localPair.lastContactedAt === null || incomingPair.lastContactedAt > localPair.lastContactedAt)) {
        customer.lastContactedAt = incomingPair.lastContactedAt;
        customer.lastContactChannel = incomingPair.lastContactChannel;
        counts.changes++;
      }
    }
    // SISP-84: connection type merges like serviceStatus's default —
    // 'commercial_vip' fills a local 'residential', and a local VIP tag
    // is never stripped by a merge. (The load sanitizer stamps
    // 'residential' on every legacy record, so the plain field merge
    // would report a conflict against that stamped default forever.)
    if (customer.connectionType !== 'commercial_vip' && backupCustomer.connectionType === 'commercial_vip') {
      customer.connectionType = 'commercial_vip'; counts.filledProfileFields++; counts.changes++;
    }
    // SISP-8: skipped months merge by union (a skipped month only ever
    // means "never backfill this month") — never a conflict, never lost.
    {
      const localSkipped = Array.isArray(customer.pauseSkippedMonths) ? customer.pauseSkippedMonths : [];
      const incomingSkipped = Array.isArray(backupCustomer.pauseSkippedMonths) ? backupCustomer.pauseSkippedMonths : [];
      const merged = [...new Set([...localSkipped, ...incomingSkipped].filter((month) => validMonthString(month)))].sort();
      if (!sameJson(localSkipped, merged)) { customer.pauseSkippedMonths = merged; counts.changes++; }
    }
    // SISP-165: search aliases merge by union (like skipped months) —
    // a nickname known on either device stays findable, never a
    // conflict, and two empty lists change nothing.
    {
      const localAliases = sanitizeSearchAliases(customer.searchAliases);
      const incomingAliases = sanitizeSearchAliases(backupCustomer.searchAliases);
      const mergedAliases = sanitizeSearchAliases([...localAliases, ...incomingAliases]);
      if (!sameJson(localAliases, mergedAliases)) { customer.searchAliases = mergedAliases; counts.changes++; }
    }
    // SISP-19: recovery dates merge per item, not as a plain field fill:
    // a recovered item never becomes unrecovered, so when either side
    // holds a recovery date, the dated copy wins (first date kept when
    // both sides hold one — recovery history only moves forward).
    if (backupCustomer.hardwareRecovered && typeof backupCustomer.hardwareRecovered === 'object') {
      customer.hardwareRecovered = customer.hardwareRecovered && typeof customer.hardwareRecovered === 'object' ? customer.hardwareRecovered : { router:null, mediaConverter:null };
      for (const itemKey of ['router','mediaConverter']) {
        const incoming = backupCustomer.hardwareRecovered[itemKey];
        if (incoming && !customer.hardwareRecovered[itemKey]) { customer.hardwareRecovered[itemKey] = incoming; counts.changes++; }
      }
    }
    // SISP-4: installment plans merge by plan id (not a plain field fill):
    // a missing plan is adopted, and when both sides hold the same plan
    // the further-billed copy wins — plan progress only ever moves
    // forward, so taking the max monthsBilled never loses a billed kist.
    customer.installmentPlans = customer.installmentPlans ?? [];
    for (const incomingPlan of backupCustomer.installmentPlans ?? []) {
      const existingPlan = customer.installmentPlans.find((plan) => plan.id === incomingPlan.id);
      if (!existingPlan) { customer.installmentPlans.push(deepCopy(incomingPlan)); counts.changes++; continue; }
      if (sameJson(existingPlan, incomingPlan)) continue;
      const mergedPlan = sanitizeInstallmentPlans([{
        ...existingPlan,
        ...incomingPlan,
        monthsBilled: Math.max(existingPlan.monthsBilled ?? 0, incomingPlan.monthsBilled ?? 0),
        monthsPaid: Math.max(existingPlan.monthsPaid ?? 0, incomingPlan.monthsPaid ?? 0)
      }])[0];
      if (mergedPlan && !sameJson(existingPlan, mergedPlan)) {
        Object.assign(existingPlan, mergedPlan);
        counts.changes++;
      }
    }
    // SISP-158: contributors merge by contributor id (the installment
    // plan / relocation rule, not a plain field fill — a plain merge
    // would conflict-trap an empty local list): a contributor this
    // device does not have is adopted; when both sides hold the same
    // id, the LOCAL copy wins, because contributor shares are profile
    // data a restore must never silently rewrite.
    customer.subContributors = sanitizeSubContributors(customer.subContributors);
    for (const incomingContributor of backupCustomer.subContributors ?? []) {
      if (!customer.subContributors.some((entry) => entry.id === incomingContributor.id)) {
        customer.subContributors.push(deepCopy(incomingContributor));
        counts.changes++;
      }
    }
    customer.packageHistory = customer.packageHistory ?? [];
    for (const change of backupCustomer.packageHistory ?? []) if (!customer.packageHistory.some(existing=>sameJson(existing,change))) { customer.packageHistory.push(deepCopy(change)); counts.changes++; }
    // SISP-108: win-back eligibility merges as an explicit boolean, NOT
    // a mergeField fill: a legacy record without the field reads as
    // false, so adopting an incoming false is shape normalization (no
    // change counted — the hardwareRecovered container precedent);
    // two explicit but different values conflict, local wins (the
    // 'archived' boolean precedent).
    if (customer.winBackEligible === undefined && backupCustomer.winBackEligible !== undefined) {
      customer.winBackEligible = backupCustomer.winBackEligible === true;
    } else if (customer.winBackEligible !== undefined && backupCustomer.winBackEligible !== undefined && (customer.winBackEligible === true) !== (backupCustomer.winBackEligible === true)) {
      addConflict(backupCustomer, 'winBackEligible');
    }
    // SISP-108: disconnect history merges by union — an archive event
    // recorded on either device stays recorded, and the same event is
    // never stored twice.
    {
      const mergedDisconnectHistory = sanitizeDisconnectHistory(customer.disconnectHistory ?? []);
      for (const entry of sanitizeDisconnectHistory(backupCustomer.disconnectHistory ?? [])) if (!mergedDisconnectHistory.some(existing => sameJson(existing, entry))) mergedDisconnectHistory.push(entry);
      const cappedDisconnectHistory = mergedDisconnectHistory.slice(-DISCONNECT_HISTORY_LIMIT);
      if (!sameJson(customer.disconnectHistory ?? [], cappedDisconnectHistory)) { customer.disconnectHistory = cappedDisconnectHistory; counts.changes++; }
    }
    // Uptime tracking: service-status history merges by union on
    // (status, at) — a restore never loses a recorded status flip from
    // either side, and the same flip is never stored twice.
    const mergedStatusHistory = sanitizeServiceStatusHistory([...(customer.serviceStatusHistory ?? []), ...(backupCustomer.serviceStatusHistory ?? [])]);
    const dedupedStatusHistory = [...new Map(mergedStatusHistory.map(entry => [`${entry.status}|${entry.at}`, entry])).values()];
    if (!sameJson(dedupedStatusHistory, sanitizeServiceStatusHistory(customer.serviceStatusHistory ?? []))) { customer.serviceStatusHistory = dedupedStatusHistory; counts.changes++; }
    // SISP-28: relocation entries merge by entry id (never duplicated, and
    // a differing entry with an id already on this device keeps the local
    // copy — relocation history only ever grows).
    customer.relocationLog = customer.relocationLog ?? [];
    for (const incomingEntry of backupCustomer.relocationLog ?? []) {
      if (!customer.relocationLog.some(existing => String(existing.id) === String(incomingEntry.id))) { customer.relocationLog.push(deepCopy(incomingEntry)); counts.changes++; }
    }
    // SISP-166: active deposit-offset entries merge by entry id (the
    // log is append-only and only ever grows). A missing entry is
    // adopted; when both sides hold the same id, a reversal recorded on
    // either side wins (reversal history only moves forward — the
    // SISP-19 hardwareRecovered discipline); otherwise local is kept.
    {
      const localOffsets = sanitizeDepositOffsets(customer.depositOffsets);
      const mergedOffsets = [...localOffsets];
      for (const incomingEntry of sanitizeDepositOffsets(backupCustomer.depositOffsets)) {
        const existing = mergedOffsets.find((entry) => entry.id === incomingEntry.id);
        if (!existing) { mergedOffsets.push(deepCopy(incomingEntry)); counts.changes++; continue; }
        if (!existing.reversedAt && incomingEntry.reversedAt) {
          mergedOffsets[mergedOffsets.indexOf(existing)] = deepCopy(incomingEntry);
          counts.changes++;
        }
      }
      customer.depositOffsets = mergedOffsets;
    }
    // OWNER-SIGNAL: signal readings merge by reading id (never
    // duplicated, and a differing reading with an id already on this
    // device keeps the local copy — measurement history only ever grows).
    customer.signalReadings = customer.signalReadings ?? [];
    for (const incomingReading of backupCustomer.signalReadings ?? []) {
      if (!customer.signalReadings.some(existing => String(existing.id) === String(incomingReading.id))) { customer.signalReadings.push(deepCopy(incomingReading)); counts.changes++; }
    }
    // Owner feature (2026-10-29): manual baqaya entries merge by entry
    // id — an entry only the backup holds is adopted; an entry both
    // sides hold with different amount/date is a money conflict the
    // owner must see (the local copy is kept, like the price schedule).
    customer.manualBaqaya = sanitizeManualBaqayaEntries(customer.manualBaqaya);
    for (const incomingEntry of sanitizeManualBaqayaEntries(backupCustomer.manualBaqaya)) {
      const existingEntry = customer.manualBaqaya.find(entry => entry.id === incomingEntry.id);
      if (!existingEntry) { customer.manualBaqaya.push(deepCopy(incomingEntry)); counts.changes++; continue; }
      if (!sameJson(existingEntry, incomingEntry)) addConflict(backupCustomer, `manual baqaya ${incomingEntry.id}`);
    }
    for (const incomingEntry of backupCustomer.monthlyPriceSchedule) {
      const existingEntry = customer.monthlyPriceSchedule.find(entry => entry.effectiveMonth === incomingEntry.effectiveMonth);
      if (!existingEntry) { customer.monthlyPriceSchedule.push(deepCopy(incomingEntry)); counts.changes++; }
      else if (Number(existingEntry.amount) !== Number(incomingEntry.amount)) addConflict(backupCustomer, `price schedule ${incomingEntry.effectiveMonth}`);
    }
    customer.monthlyPriceSchedule.sort((a,b)=>a.effectiveMonth.localeCompare(b.effectiveMonth));
    for (const incomingBill of backupCustomer.bills) {
      let existingBill = customer.bills.find(bill => bill.month === incomingBill.month);
      if (!existingBill) {
        customer.bills.push(deepCopy(incomingBill)); counts.addedBills++; counts.addedPayments+=incomingBill.payments.length; counts.changes++;
        continue;
      }
      for (const key of ['dueAmount','dueDate','status','generated','priceSnapshot','packageSnapshot','lateFee','lateFeeAppliedAt','lateFeeReason','concessionAmount','concessionReason','concessionAppliedAt','referralCreditAmount','referralCreditReason','referralCreditAppliedAt','depositOffsetAmount','depositOffsetReason','depositOffsetAppliedAt','creditTransferInAmount','creditTransferInReason','creditTransferInAppliedAt','creditTransferOut','badDebtWriteOffAmount','badDebtWriteOffReason','badDebtWriteOffAt','feederHostCreditAmount','feederHostCreditReason','feederHostCreditAppliedAt']) {
        const oldValue = existingBill[key] ?? null; const newValue = incomingBill[key] ?? null;
        if (sameJson(oldValue,newValue)) continue;
        if (!nonempty(oldValue) && nonempty(newValue)) { existingBill[key]=deepCopy(newValue); counts.changes++; }
        else if (nonempty(oldValue) && !nonempty(newValue)) continue;
        else addConflict(backupCustomer, `bill ${incomingBill.month} ${key}`);
      }
      // SISP-4: kist lines merge by plan + installment (a billed kist is
      // never dropped by a restore), and kistTotal is recomputed from the
      // union so it can never drift from its lines.
      existingBill.kistLines = existingBill.kistLines ?? [];
      for (const incomingLine of sanitizeBillKistLines(incomingBill.kistLines)) {
        const key = `${incomingLine.planId}:${incomingLine.installmentNumber}`;
        if (!sanitizeBillKistLines(existingBill.kistLines).some((line) => `${line.planId}:${line.installmentNumber}` === key)) {
          existingBill.kistLines.push(deepCopy(incomingLine));
          counts.changes++;
        }
      }
      existingBill.kistLines = sanitizeBillKistLines(existingBill.kistLines);
      existingBill.kistTotal = Math.round(existingBill.kistLines.reduce((sum, line) => sum + line.amount, 0) * 100) / 100;
      existingBill.amountHistory = existingBill.amountHistory ?? [];
      for (const correction of incomingBill.amountHistory) if (!existingBill.amountHistory.some(item=>sameJson(item,correction))) { existingBill.amountHistory.push(deepCopy(correction)); counts.changes++; }
      existingBill.payments = existingBill.payments ?? [];
      for (const incomingPayment of incomingBill.payments) {
        const existingPayment = existingBill.payments.find(payment=>payment.id===incomingPayment.id);
        if (!existingPayment) { existingBill.payments.push(deepCopy(incomingPayment)); counts.addedPayments++; counts.changes++; }
        else if (!sameJson(existingPayment,incomingPayment)) addConflict(backupCustomer, `payment ${incomingPayment.id}`);
      }
    }
    customer.bills.sort((a,b)=>b.month.localeCompare(a.month));
    for (const incomingIncident of backupCustomer.incidents) {
      const existingIncident = customer.incidents.find(incident=>incident.id===incomingIncident.id);
      if (!existingIncident) { customer.incidents.push(deepCopy(incomingIncident)); counts.addedIncidents++; counts.changes++; }
      else if (!sameJson(existingIncident,incomingIncident)) addConflict(backupCustomer, `incident ${incomingIncident.id}`);
    }
    customer.incidents.sort((a,b)=>b.reportedAt.localeCompare(a.reportedAt)||a.id.localeCompare(b.id));
  }
  for (const [key,countKey,label] of [['inventoryItems','addedInventoryItems','inventory item'],['inventoryMovements','addedInventoryMovements','inventory movement'],['expenses','addedExpenses','expense']]) {
    current[key] = current[key] ?? [];
    for (const incoming of incomingState[key] ?? []) {
      const existing = current[key].find(entry=>entry.id===incoming.id);
      if (!existing) { current[key].push(deepCopy(incoming)); counts[countKey]++; counts.changes++; }
      else if (!sameJson(existing,incoming)) conflicts.push({customerNumber:null,name:'',field:`${label} ${incoming.id}`});
    }
  }
  for (const [key,countKey] of [['saadAttendanceDays','addedSaadAttendanceDays'],['umairWorkdays','addedUmairWorkdays']]) {
    current[key]=current[key]??[];
    const known=new Set(current[key]);
    for(const date of incomingState[key]??[])if(!known.has(date)){known.add(date);counts[countKey]++;counts.changes++;}
    current[key]=[...known].sort();
  }
  current.monthlyClosings=current.monthlyClosings??[];
  for (const snapshot of incomingState.monthlyClosings) {
    const existing=current.monthlyClosings.find(row=>row.month===snapshot.month);
    if (!existing) { current.monthlyClosings.push(deepCopy(snapshot)); counts.addedMonthlyClosings++; counts.changes++; }
    else if (!sameJson(existing,snapshot)) conflicts.push({customerNumber:null,name:'',field:`monthly closing ${snapshot.month}`});
  }
  current.monthlyClosings.sort((a,b)=>b.month.localeCompare(a.month));
  current.customers.sort((a,b)=>a.customerNumber-b.customerNumber);
  const safeCounter = (v) => Number.isSafeInteger(v) && v > 0 ? v : 1;
  current.nextCustomerNumber = Math.max(safeCounter(existingState.nextCustomerNumber), safeCounter(incomingState.nextCustomerNumber), ...current.customers.map(customer=>customer.customerNumber+1));
  // A counter-only advance is a real change: without it a restore
  // whose only difference is deleted-ID history would never apply,
  // and the next add could reissue a deleted customer's ID.
  if (current.nextCustomerNumber !== safeCounter(existingState.nextCustomerNumber)) counts.changes++;
  // QC receipt numbering: the receipt-sequence counter is a top-level
  // state field like nextCustomerNumber — reconcile it the same way:
  // max(existing, incoming, seed-from-merged-payments). Without this
  // line the merged state drops the counter (createInitialState predates
  // it and the merge only carries named top-level fields), so a restored
  // device would re-issue numbers its own backup had already used.
  current.receiptSequenceNext = Math.max(existingState.receiptSequenceNext ?? 1, incomingState.receiptSequenceNext ?? 1, computeReceiptSequenceSeed(current));
  // #359: optional digital-payments settings section (see createJsonBackup).
  // Safe-merge rule, same as the ledger: adopt the backup's settings only when
  // this device has none stored yet (fresh device / never opened the dialog)
  // or still holds the factory defaults; when both sides hold different real
  // settings, the existing ones are kept and the difference is a conflict.
  let digitalPaymentsSettings = null;
  const rawIncomingSettings = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.digitalPayments
    : undefined;
  if (rawIncomingSettings && typeof rawIncomingSettings === 'object' && !Array.isArray(rawIncomingSettings)) {
    const incomingSettings = sanitizeDigitalPaymentsSettings(rawIncomingSettings);
    const currentSettings = (options && typeof options === 'object' && options.currentDigitalPaymentsSettings && typeof options.currentDigitalPaymentsSettings === 'object')
      ? sanitizeDigitalPaymentsSettings(options.currentDigitalPaymentsSettings)
      : null;
    const factorySettings = sanitizeDigitalPaymentsSettings(getDefaultDigitalPaymentsSettings());
    if (currentSettings && sameJson(incomingSettings, currentSettings)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (!options?.currentDigitalPaymentsStored || (currentSettings && sameJson(currentSettings, factorySettings))) {
      digitalPaymentsSettings = incomingSettings;
      counts.digitalPaymentsSettingsRestored = 1;
      counts.changes++;
    } else {
      conflicts.push({ customerNumber:null, name:'', field:'Digital payment settings differ from this device' });
    }
  }
  // SISP-96: optional receipt footer settings section (see
  // createJsonBackup). Safe-merge rule, same as the digital-payments
  // settings: adopt the backup's footer only when this device has none
  // stored yet or still holds the empty default; when both sides hold
  // different real footers, keep existing + conflict (a restore never
  // silently overwrites the device's configured footer). An incoming
  // all-empty section carries nothing and is ignored.
  let receiptFooter = null;
  const rawIncomingReceiptFooter = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.receiptFooter
    : undefined;
  if (rawIncomingReceiptFooter && typeof rawIncomingReceiptFooter === 'object' && !Array.isArray(rawIncomingReceiptFooter)) {
    const incomingReceiptFooter = sanitizeReceiptFooter(rawIncomingReceiptFooter);
    const emptyReceiptFooter = sanitizeReceiptFooter(getDefaultReceiptFooter());
    if (!sameJson(incomingReceiptFooter, emptyReceiptFooter)) {
      const currentReceiptFooter = (options && typeof options === 'object' && options.currentReceiptFooter && typeof options.currentReceiptFooter === 'object')
        ? sanitizeReceiptFooter(options.currentReceiptFooter)
        : null;
      if (currentReceiptFooter && sameJson(incomingReceiptFooter, currentReceiptFooter)) {
        // Identical on both sides — nothing to restore, no conflict.
      } else if (!options?.currentReceiptFooterStored || (currentReceiptFooter && sameJson(currentReceiptFooter, emptyReceiptFooter))) {
        receiptFooter = incomingReceiptFooter;
        counts.receiptFooterRestored = 1;
        counts.changes++;
      } else {
        conflicts.push({ customerNumber:null, name:'', field:'Receipt footer settings differ from this device' });
      }
    }
  }
  // SISP-1: optional shop settlement records section (see createJsonBackup).
  // Safe-merge rule, same as the ledger and the digital-payments settings:
  // adopt the backup's records only when this device has none stored yet;
  // when both sides hold different real records, keep existing + conflict.
  let shopSettlements = null;
  const rawIncomingShop = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.shopSettlements
    : undefined;
  if (Array.isArray(rawIncomingShop) && rawIncomingShop.length) {
    const incomingShop = sanitizeShopSettlements(rawIncomingShop);
    const currentShop = (options && typeof options === 'object' && Array.isArray(options.currentShopSettlements))
      ? sanitizeShopSettlements(options.currentShopSettlements)
      : [];
    if (incomingShop.length && sameJson(incomingShop, currentShop)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingShop.length && (!options?.currentShopSettlementsStored || currentShop.length === 0)) {
      shopSettlements = incomingShop;
      counts.shopSettlementsRestored = 1;
      counts.changes++;
    } else if (incomingShop.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Shop settlement records differ from this device' });
    }
  }
  // SISP-15: optional complaint register records section (see createJsonBackup).
  // Safe-merge rule, same as shop settlements: adopt the backup's records
  // only when this device has none stored yet; when both sides hold
  // different real records, keep existing + conflict.
  let complaints = null;
  const rawIncomingComplaints = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.complaints
    : undefined;
  if (Array.isArray(rawIncomingComplaints) && rawIncomingComplaints.length) {
    const incomingComplaints = sanitizeComplaints(rawIncomingComplaints);
    const currentComplaints = (options && typeof options === 'object' && Array.isArray(options.currentComplaints))
      ? sanitizeComplaints(options.currentComplaints)
      : [];
    if (incomingComplaints.length && sameJson(incomingComplaints, currentComplaints)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingComplaints.length && (!options?.currentComplaintsStored || currentComplaints.length === 0)) {
      complaints = incomingComplaints;
      counts.complaintsRestored = 1;
      counts.changes++;
    } else if (incomingComplaints.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Complaint register records differ from this device' });
    }
  }
  // Home Budget: optional home expense records section (see createJsonBackup).
  // Safe-merge rule, same as complaints: adopt the backup's records only
  // when this device has none stored yet; when both sides hold different
  // real records, keep existing + conflict.
  let homeBudget = null;
  const rawIncomingHomeBudget = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.homeBudget
    : undefined;
  if (Array.isArray(rawIncomingHomeBudget) && rawIncomingHomeBudget.length) {
    const incomingHomeBudget = sanitizeHomeBudget(rawIncomingHomeBudget);
    const currentHomeBudget = (options && typeof options === 'object' && Array.isArray(options.currentHomeBudget))
      ? sanitizeHomeBudget(options.currentHomeBudget)
      : [];
    if (incomingHomeBudget.length && sameJson(incomingHomeBudget, currentHomeBudget)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingHomeBudget.length && (!options?.currentHomeBudgetStored || currentHomeBudget.length === 0)) {
      homeBudget = incomingHomeBudget;
      counts.homeBudgetRestored = 1;
      counts.changes++;
    } else if (incomingHomeBudget.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Home budget records differ from this device' });
    }
  }
  // SISP-11: optional roznamcha day records section (see createJsonBackup).
  // Safe-merge rule, same as shop settlements: adopt the backup's records
  // only when this device has none stored yet; when both sides hold
  // different real records, keep existing + conflict.
  let roznamchaDays = null;
  const rawIncomingRoznamcha = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.roznamchaDays
    : undefined;
  if (Array.isArray(rawIncomingRoznamcha) && rawIncomingRoznamcha.length) {
    const incomingRoznamcha = sanitizeRoznamchaDays(rawIncomingRoznamcha);
    const currentRoznamcha = (options && typeof options === 'object' && Array.isArray(options.currentRoznamchaDays))
      ? sanitizeRoznamchaDays(options.currentRoznamchaDays)
      : [];
    if (incomingRoznamcha.length && sameJson(incomingRoznamcha, currentRoznamcha)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingRoznamcha.length && (!options?.currentRoznamchaDaysStored || currentRoznamcha.length === 0)) {
      roznamchaDays = incomingRoznamcha;
      counts.roznamchaDaysRestored = 1;
      counts.changes++;
    } else if (incomingRoznamcha.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Roznamcha day records differ from this device' });
    }
  }
  // SISP-12: optional field ticket records section (see createJsonBackup).
  // Safe-merge rule, same as the complaint register: adopt the backup's
  // records only when this device has none stored yet; when both sides
  // hold different real records, keep existing + conflict.
  let tickets = null;
  const rawIncomingTickets = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.tickets
    : undefined;
  if (Array.isArray(rawIncomingTickets) && rawIncomingTickets.length) {
    const incomingTickets = sanitizeTickets(rawIncomingTickets);
    const currentTickets = (options && typeof options === 'object' && Array.isArray(options.currentTickets))
      ? sanitizeTickets(options.currentTickets)
      : [];
    if (incomingTickets.length && sameJson(incomingTickets, currentTickets)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingTickets.length && (!options?.currentTicketsStored || currentTickets.length === 0)) {
      tickets = incomingTickets;
      counts.ticketsRestored = 1;
      counts.changes++;
    } else if (incomingTickets.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Field ticket records differ from this device' });
    }
  }
  // SISP-18: optional stock book movements section (see createJsonBackup).
  // Safe-merge rule, same as shop settlements and complaints: adopt the
  // backup's records only when this device has none stored yet; when both
  // sides hold different real records, keep existing + conflict.
  let inventory = null;
  const rawIncomingInventory = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.inventory
    : undefined;
  if (Array.isArray(rawIncomingInventory) && rawIncomingInventory.length) {
    const incomingInventory = sanitizeInventory(rawIncomingInventory);
    const currentInventory = (options && typeof options === 'object' && Array.isArray(options.currentInventory))
      ? sanitizeInventory(options.currentInventory)
      : [];
    if (incomingInventory.length && sameJson(incomingInventory, currentInventory)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingInventory.length && (!options?.currentInventoryStored || currentInventory.length === 0)) {
      inventory = incomingInventory;
      counts.inventoryRestored = 1;
      counts.changes++;
    } else if (incomingInventory.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Stock book records differ from this device' });
    }
  }
  // SISP-162: optional WDM converter side movements section (see
  // createJsonBackup). Safe-merge rule, same as the stock book: adopt
  // the backup's records only when this device has none stored yet;
  // when both sides hold different real records, keep existing +
  // conflict.
  let converterSides = null;
  const rawIncomingConverterSides = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.converterSides
    : undefined;
  if (Array.isArray(rawIncomingConverterSides) && rawIncomingConverterSides.length) {
    const incomingConverterSides = sanitizeConverterSideMovements(rawIncomingConverterSides);
    const currentConverterSides = (options && typeof options === 'object' && Array.isArray(options.currentConverterSides))
      ? sanitizeConverterSideMovements(options.currentConverterSides)
      : [];
    if (incomingConverterSides.length && sameJson(incomingConverterSides, currentConverterSides)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingConverterSides.length && (!options?.currentConverterSidesStored || currentConverterSides.length === 0)) {
      converterSides = incomingConverterSides;
      counts.converterSidesRestored = 1;
      counts.changes++;
    } else if (incomingConverterSides.length) {
      conflicts.push({ customerNumber:null, name:'', field:'WDM converter side records differ from this device' });
    }
  }
  // Loan ledger: optional loan entries section (see createJsonBackup).
  // Safe-merge rule, same as the stock book: adopt the backup's records
  // only when this device has none stored yet; when both sides hold
  // different real records, keep existing + conflict.
  let loans = null;
  const rawIncomingLoans = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.loans
    : undefined;
  if (Array.isArray(rawIncomingLoans) && rawIncomingLoans.length) {
    const incomingLoans = sanitizeLoanEntries(rawIncomingLoans);
    const currentLoans = (options && typeof options === 'object' && Array.isArray(options.currentLoans))
      ? sanitizeLoanEntries(options.currentLoans)
      : [];
    if (incomingLoans.length && sameJson(incomingLoans, currentLoans)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingLoans.length && (!options?.currentLoansStored || currentLoans.length === 0)) {
      loans = incomingLoans;
      counts.loansRestored = 1;
      counts.changes++;
    } else if (incomingLoans.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Loan ledger records differ from this device' });
    }
  }
  // SISP-25: optional WhatsApp template section (see createJsonBackup).
  // Safe-merge rule, same as the stock book: adopt the backup's templates
  // only when this device has none stored yet; when both sides hold
  // different real templates, keep existing + conflict.
  let waTemplates = null;
  const rawIncomingWaTemplates = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.waTemplates
    : undefined;
  if (Array.isArray(rawIncomingWaTemplates) && rawIncomingWaTemplates.length) {
    const incomingWaTemplates = sanitizeWaTemplates(rawIncomingWaTemplates);
    const currentWaTemplates = (options && typeof options === 'object' && Array.isArray(options.currentWaTemplates))
      ? sanitizeWaTemplates(options.currentWaTemplates)
      : [];
    if (incomingWaTemplates.length && sameJson(incomingWaTemplates, currentWaTemplates)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingWaTemplates.length && (!options?.currentWaTemplatesStored || currentWaTemplates.length === 0)) {
      waTemplates = incomingWaTemplates;
      counts.waTemplatesRestored = 1;
      counts.changes++;
    } else if (incomingWaTemplates.length) {
      conflicts.push({ customerNumber:null, name:'', field:'WhatsApp templates differ from this device' });
    }
  }
  // Phase 2: optional Bill Reminder design section. Safe-merge:
  // adopt only when this device has no designs stored; both sides
  // different keeps the device copy + conflict; an old backup
  // without the section leaves device designs untouched.
  let billReminderDesigns = null;
  const rawIncomingDesigns = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.billReminderDesigns : undefined;
  if (rawIncomingDesigns && typeof rawIncomingDesigns === 'object' && !Array.isArray(rawIncomingDesigns)) {
    const incomingDesigns = sanitizeBillReminderDesigns(rawIncomingDesigns);
    const currentDesigns = (options && typeof options === 'object' && options.currentBillReminderDesigns)
      ? sanitizeBillReminderDesigns(options.currentBillReminderDesigns) : sanitizeBillReminderDesigns(null);
    if (!isDefaultBillReminderDesigns(incomingDesigns) && sameJson(incomingDesigns, currentDesigns)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (!isDefaultBillReminderDesigns(incomingDesigns)
        && (!options?.currentBillReminderDesignsStored || isDefaultBillReminderDesigns(currentDesigns))) {
      billReminderDesigns = incomingDesigns;
      counts.billReminderDesignsRestored = 1;
      counts.changes++;
    } else if (!isDefaultBillReminderDesigns(incomingDesigns)) {
      conflicts.push({ customerNumber:null, name:'', field:'Bill Reminder card designs differ from this device' });
    }
  }
  // Saad visit log: optional visit + payment sections (see createJsonBackup).
  // Safe-merge rule, same as the stock book: adopt the backup's records
  // only when this device has none stored yet; when both sides hold
  // different real records, keep existing + conflict.
  let saadVisits = null;
  const rawIncomingSaadVisits = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.saadVisits
    : undefined;
  if (Array.isArray(rawIncomingSaadVisits) && rawIncomingSaadVisits.length) {
    const incomingSaadVisits = sanitizeSaadVisits(rawIncomingSaadVisits);
    const currentSaadVisits = (options && typeof options === 'object' && Array.isArray(options.currentSaadVisits))
      ? sanitizeSaadVisits(options.currentSaadVisits)
      : [];
    if (incomingSaadVisits.length && sameJson(incomingSaadVisits, currentSaadVisits)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSaadVisits.length && (!options?.currentSaadVisitsStored || currentSaadVisits.length === 0)) {
      saadVisits = incomingSaadVisits;
      counts.saadVisitsRestored = 1;
      counts.changes++;
    } else if (incomingSaadVisits.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Saad visit records differ from this device' });
    }
  }
  let saadPayments = null;
  const rawIncomingSaadPayments = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.saadPayments
    : undefined;
  if (Array.isArray(rawIncomingSaadPayments) && rawIncomingSaadPayments.length) {
    const incomingSaadPayments = sanitizeSaadPayments(rawIncomingSaadPayments);
    const currentSaadPayments = (options && typeof options === 'object' && Array.isArray(options.currentSaadPayments))
      ? sanitizeSaadPayments(options.currentSaadPayments)
      : [];
    if (incomingSaadPayments.length && sameJson(incomingSaadPayments, currentSaadPayments)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSaadPayments.length && (!options?.currentSaadPaymentsStored || currentSaadPayments.length === 0)) {
      saadPayments = incomingSaadPayments;
      counts.saadPaymentsRestored = 1;
      counts.changes++;
    } else if (incomingSaadPayments.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Saad payment records differ from this device' });
    }
  }
  // SISP-155: lineman monthly settlements — optional section (see
  // createJsonBackup). Safe-merge rule, same as the Saad visit log:
  // adopt the backup's records only when this device has none stored
  // yet; when both sides hold different real records, keep + conflict.
  let linemanPayouts = null;
  const rawIncomingLinemanPayouts = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.linemanPayouts
    : undefined;
  if (Array.isArray(rawIncomingLinemanPayouts) && rawIncomingLinemanPayouts.length) {
    const incomingLinemanPayouts = sanitizeLinemanPayouts(rawIncomingLinemanPayouts);
    const currentLinemanPayouts = (options && typeof options === 'object' && Array.isArray(options.currentLinemanPayouts))
      ? sanitizeLinemanPayouts(options.currentLinemanPayouts)
      : [];
    if (incomingLinemanPayouts.length && sameJson(incomingLinemanPayouts, currentLinemanPayouts)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingLinemanPayouts.length && (!options?.currentLinemanPayoutsStored || currentLinemanPayouts.length === 0)) {
      linemanPayouts = incomingLinemanPayouts;
      counts.linemanPayoutsRestored = 1;
      counts.changes++;
    } else if (incomingLinemanPayouts.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Lineman payout records differ from this device' });
    }
  }
  // Installation tracker: optional request section (see createJsonBackup).
  // Safe-merge rule, same as the Saad visit log: adopt the backup's
  // records only when this device has none stored yet; when both sides
  // hold different real records, keep existing + conflict.
  let installRequests = null;
  const rawIncomingInstallRequests = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.installRequests
    : undefined;
  if (Array.isArray(rawIncomingInstallRequests) && rawIncomingInstallRequests.length) {
    const incomingInstallRequests = sanitizeInstallRequests(rawIncomingInstallRequests);
    const currentInstallRequests = (options && typeof options === 'object' && Array.isArray(options.currentInstallRequests))
      ? sanitizeInstallRequests(options.currentInstallRequests)
      : [];
    if (incomingInstallRequests.length && sameJson(incomingInstallRequests, currentInstallRequests)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingInstallRequests.length && (!options?.currentInstallRequestsStored || currentInstallRequests.length === 0)) {
      installRequests = incomingInstallRequests;
      counts.installRequestsRestored = 1;
      counts.changes++;
    } else if (incomingInstallRequests.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Installation request records differ from this device' });
    }
  }
  // Pending works: optional note section (see createJsonBackup).
  // Safe-merge rule, same as the Saad visit log: adopt the backup's
  // records only when this device has none stored yet; when both sides
  // hold different real records, keep existing + conflict.
  let pendingWorks = null;
  const rawIncomingPendingWorks = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.pendingWorks
    : undefined;
  if (Array.isArray(rawIncomingPendingWorks) && rawIncomingPendingWorks.length) {
    const incomingPendingWorks = sanitizePendingWorks(rawIncomingPendingWorks);
    const currentPendingWorks = (options && typeof options === 'object' && Array.isArray(options.currentPendingWorks))
      ? sanitizePendingWorks(options.currentPendingWorks)
      : [];
    if (incomingPendingWorks.length && sameJson(incomingPendingWorks, currentPendingWorks)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPendingWorks.length && (!options?.currentPendingWorksStored || currentPendingWorks.length === 0)) {
      pendingWorks = incomingPendingWorks;
      counts.pendingWorksRestored = 1;
      counts.changes++;
    } else if (incomingPendingWorks.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Pending work records differ from this device' });
    }
  }
  // SISP-35 billing groups: optional link section (see createJsonBackup).
  // Safe-merge rule, same as Pending Works: adopt the backup's groups
  // only when this device has none stored yet; when both sides hold
  // different real groups, keep existing + conflict.
  let billingGroups = null;
  const rawIncomingBillingGroups = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.billingGroups
    : undefined;
  if (Array.isArray(rawIncomingBillingGroups) && rawIncomingBillingGroups.length) {
    const incomingBillingGroups = sanitizeBillingGroups(rawIncomingBillingGroups);
    const currentBillingGroups = (options && typeof options === 'object' && Array.isArray(options.currentBillingGroups))
      ? sanitizeBillingGroups(options.currentBillingGroups)
      : [];
    if (incomingBillingGroups.length && sameJson(incomingBillingGroups, currentBillingGroups)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingBillingGroups.length && (!options?.currentBillingGroupsStored || currentBillingGroups.length === 0)) {
      billingGroups = incomingBillingGroups;
      counts.billingGroupsRestored = 1;
      counts.changes++;
    } else if (incomingBillingGroups.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Billing group records differ from this device' });
    }
  }
  // SISP-37 suspense payments: optional register section (see
  // createJsonBackup). Safe-merge rule, same as billing groups: adopt
  // the backup's entries only when this device has none stored yet;
  // when both sides hold different real entries, keep existing +
  // conflict (a claimed entry must never be silently overwritten).
  let suspensePayments = null;
  const rawIncomingSuspensePayments = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.suspensePayments
    : undefined;
  if (Array.isArray(rawIncomingSuspensePayments) && rawIncomingSuspensePayments.length) {
    const incomingSuspensePayments = sanitizeSuspensePayments(rawIncomingSuspensePayments);
    const currentSuspensePayments = (options && typeof options === 'object' && Array.isArray(options.currentSuspensePayments))
      ? sanitizeSuspensePayments(options.currentSuspensePayments)
      : [];
    if (incomingSuspensePayments.length && sameJson(incomingSuspensePayments, currentSuspensePayments)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSuspensePayments.length && (!options?.currentSuspensePaymentsStored || currentSuspensePayments.length === 0)) {
      suspensePayments = incomingSuspensePayments;
      counts.suspensePaymentsRestored = 1;
      counts.changes++;
    } else if (incomingSuspensePayments.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Suspense payment records differ from this device' });
    }
  }
  // Backup Tier-1 advanceAllocations: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none
  // stored yet; when both sides hold different real records, keep
  // existing + conflict (money records are never silently
  // overwritten). A backup that predates the section leaves the
  // device's records untouched.
  let advanceAllocations = null;
  const rawIncomingAdvanceAllocations = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.advanceAllocations
    : undefined;
  if (Array.isArray(rawIncomingAdvanceAllocations) && rawIncomingAdvanceAllocations.length) {
    const incomingAdvanceAllocations = normalizeAdvanceAllocationList(rawIncomingAdvanceAllocations);
    const currentAdvanceAllocations = (options && typeof options === 'object' && Array.isArray(options.currentAdvanceAllocations))
      ? normalizeAdvanceAllocationList(options.currentAdvanceAllocations)
      : [];
    if (incomingAdvanceAllocations.length && sameJson(incomingAdvanceAllocations, currentAdvanceAllocations)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingAdvanceAllocations.length && (!options?.currentAdvanceAllocationsStored || currentAdvanceAllocations.length === 0)) {
      advanceAllocations = incomingAdvanceAllocations;
      counts.advanceAllocationsRestored = 1;
      counts.changes++;
    } else if (incomingAdvanceAllocations.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Advance allocation records differ from this device' });
    }
  }
  // Backup Tier-1 partPaymentAllocations: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none
  // stored yet; when both sides hold different real records, keep
  // existing + conflict (money records are never silently
  // overwritten). A backup that predates the section leaves the
  // device's records untouched.
  let partPaymentAllocations = null;
  const rawIncomingPartPaymentAllocations = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.partPaymentAllocations
    : undefined;
  if (Array.isArray(rawIncomingPartPaymentAllocations) && rawIncomingPartPaymentAllocations.length) {
    const incomingPartPaymentAllocations = normalizePartPaymentAllocationList(rawIncomingPartPaymentAllocations);
    const currentPartPaymentAllocations = (options && typeof options === 'object' && Array.isArray(options.currentPartPaymentAllocations))
      ? normalizePartPaymentAllocationList(options.currentPartPaymentAllocations)
      : [];
    if (incomingPartPaymentAllocations.length && sameJson(incomingPartPaymentAllocations, currentPartPaymentAllocations)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPartPaymentAllocations.length && (!options?.currentPartPaymentAllocationsStored || currentPartPaymentAllocations.length === 0)) {
      partPaymentAllocations = incomingPartPaymentAllocations;
      counts.partPaymentAllocationsRestored = 1;
      counts.changes++;
    } else if (incomingPartPaymentAllocations.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Part-payment allocation records differ from this device' });
    }
  }
  // Backup Tier-1 splitReceipts: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none
  // stored yet; when both sides hold different real records, keep
  // existing + conflict (money records are never silently
  // overwritten). A backup that predates the section leaves the
  // device's records untouched.
  let splitReceipts = null;
  const rawIncomingSplitReceipts = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.splitReceipts
    : undefined;
  if (Array.isArray(rawIncomingSplitReceipts) && rawIncomingSplitReceipts.length) {
    const incomingSplitReceipts = normalizeSplitReceiptList(rawIncomingSplitReceipts);
    const currentSplitReceipts = (options && typeof options === 'object' && Array.isArray(options.currentSplitReceipts))
      ? normalizeSplitReceiptList(options.currentSplitReceipts)
      : [];
    if (incomingSplitReceipts.length && sameJson(incomingSplitReceipts, currentSplitReceipts)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSplitReceipts.length && (!options?.currentSplitReceiptsStored || currentSplitReceipts.length === 0)) {
      splitReceipts = incomingSplitReceipts;
      counts.splitReceiptsRestored = 1;
      counts.changes++;
    } else if (incomingSplitReceipts.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Split receipt records differ from this device' });
    }
  }
  // Backup Tier-1 bankCredits: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none
  // stored yet; when both sides hold different real records, keep
  // existing + conflict (money records are never silently
  // overwritten). A backup that predates the section leaves the
  // device's records untouched.
  let bankCredits = null;
  const rawIncomingBankCredits = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.bankCredits
    : undefined;
  if (Array.isArray(rawIncomingBankCredits) && rawIncomingBankCredits.length) {
    const incomingBankCredits = normalizeBankCreditList(rawIncomingBankCredits);
    const currentBankCredits = (options && typeof options === 'object' && Array.isArray(options.currentBankCredits))
      ? normalizeBankCreditList(options.currentBankCredits)
      : [];
    if (incomingBankCredits.length && sameJson(incomingBankCredits, currentBankCredits)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingBankCredits.length && (!options?.currentBankCreditsStored || currentBankCredits.length === 0)) {
      bankCredits = incomingBankCredits;
      counts.bankCreditsRestored = 1;
      counts.changes++;
    } else if (incomingBankCredits.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Bank credit records differ from this device' });
    }
  }
  // Backup Tier-1 collectorSettlements: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none
  // stored yet; when both sides hold different real records, keep
  // existing + conflict (money records are never silently
  // overwritten). A backup that predates the section leaves the
  // device's records untouched.
  let collectorSettlements = null;
  const rawIncomingCollectorSettlements = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.collectorSettlements
    : undefined;
  if (Array.isArray(rawIncomingCollectorSettlements) && rawIncomingCollectorSettlements.length) {
    const incomingCollectorSettlements = normalizeSettlementList(rawIncomingCollectorSettlements);
    const currentCollectorSettlements = (options && typeof options === 'object' && Array.isArray(options.currentCollectorSettlements))
      ? normalizeSettlementList(options.currentCollectorSettlements)
      : [];
    if (incomingCollectorSettlements.length && sameJson(incomingCollectorSettlements, currentCollectorSettlements)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCollectorSettlements.length && (!options?.currentCollectorSettlementsStored || currentCollectorSettlements.length === 0)) {
      collectorSettlements = incomingCollectorSettlements;
      counts.collectorSettlementsRestored = 1;
      counts.changes++;
    } else if (incomingCollectorSettlements.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Collector settlement records differ from this device' });
    }
  }
  // Backup Tier-1 slice 2 cashReconciliations: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-2 backup leaves records untouched.
  let cashReconciliations = null;
  const rawIncomingCashReconciliations = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.cashReconciliations
    : undefined;
  if (Array.isArray(rawIncomingCashReconciliations) && rawIncomingCashReconciliations.length) {
    const incomingCashReconciliations = normalizeCashReconList(rawIncomingCashReconciliations);
    const currentCashReconciliations = (options && typeof options === 'object' && Array.isArray(options.currentCashReconciliations))
      ? normalizeCashReconList(options.currentCashReconciliations)
      : [];
    if (incomingCashReconciliations.length && sameJson(incomingCashReconciliations, currentCashReconciliations)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCashReconciliations.length && (!options?.currentCashReconciliationsStored || currentCashReconciliations.length === 0)) {
      cashReconciliations = incomingCashReconciliations;
      counts.cashReconciliationsRestored = 1;
      counts.changes++;
    } else if (incomingCashReconciliations.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Cash reconciliation records differ from this device' });
    }
  }
  // Backup Tier-1 slice 2 dailyCashHandovers: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-2 backup leaves records untouched.
  let dailyCashHandovers = null;
  const rawIncomingDailyCashHandovers = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.dailyCashHandovers
    : undefined;
  if (Array.isArray(rawIncomingDailyCashHandovers) && rawIncomingDailyCashHandovers.length) {
    const incomingDailyCashHandovers = sanitizeDailyCashHandovers(rawIncomingDailyCashHandovers);
    const currentDailyCashHandovers = (options && typeof options === 'object' && Array.isArray(options.currentDailyCashHandovers))
      ? sanitizeDailyCashHandovers(options.currentDailyCashHandovers)
      : [];
    if (incomingDailyCashHandovers.length && sameJson(incomingDailyCashHandovers, currentDailyCashHandovers)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDailyCashHandovers.length && (!options?.currentDailyCashHandoversStored || currentDailyCashHandovers.length === 0)) {
      dailyCashHandovers = incomingDailyCashHandovers;
      counts.dailyCashHandoversRestored = 1;
      counts.changes++;
    } else if (incomingDailyCashHandovers.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Daily cash handover records differ from this device' });
    }
  }
  // Din-band snapshots restore: wohi safe-merge qaida — device par
  // kuch na ho to backup ki tasveerein, dono taraf mukhtalif hon to
  // device wali barqarar + conflict, purana backup chhoota nahi.
  let dinBandSnapshots = null;
  const rawIncomingDinBand = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.dinBandSnapshots
    : undefined;
  if (Array.isArray(rawIncomingDinBand) && rawIncomingDinBand.length) {
    const incomingDinBand = normalizeDinBandList(rawIncomingDinBand);
    const currentDinBand = (options && typeof options === 'object' && Array.isArray(options.currentDinBandSnapshots))
      ? normalizeDinBandList(options.currentDinBandSnapshots)
      : [];
    if (incomingDinBand.length && sameJson(incomingDinBand, currentDinBand)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDinBand.length && (!options?.currentDinBandSnapshotsStored || currentDinBand.length === 0)) {
      dinBandSnapshots = incomingDinBand;
      counts.dinBandSnapshotsRestored = 1;
      counts.changes++;
    } else if (incomingDinBand.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Day-close snapshot records differ from this device' });
    }
  }
  // Duplicate guard ginti restore: wohi safe-merge qaida — device
  // par kuch na ho to backup ki ginti, dono taraf mukhtalif hon to
  // device wali barqarar + conflict, purana backup chhoota nahi.
  let duplicateGuardLog = null;
  const rawIncomingDupGuard = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.duplicateGuardLog
    : undefined;
  if (Array.isArray(rawIncomingDupGuard) && rawIncomingDupGuard.length) {
    const incomingDupGuard = normalizeDuplicateGuardLog(rawIncomingDupGuard);
    const currentDupGuard = (options && typeof options === 'object' && Array.isArray(options.currentDuplicateGuardLog))
      ? normalizeDuplicateGuardLog(options.currentDuplicateGuardLog)
      : [];
    if (incomingDupGuard.length && sameJson(incomingDupGuard, currentDupGuard)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDupGuard.length && (!options?.currentDuplicateGuardLogStored || currentDupGuard.length === 0)) {
      duplicateGuardLog = incomingDupGuard;
      counts.duplicateGuardLogRestored = 1;
      counts.changes++;
    } else if (incomingDupGuard.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Duplicate guard count records differ from this device' });
    }
  }
  // Bill mismatch ginti restore: wohi safe-merge qaida.
  let billMismatchLog = null;
  const rawIncomingBillMis = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.billMismatchLog
    : undefined;
  if (Array.isArray(rawIncomingBillMis) && rawIncomingBillMis.length) {
    const incomingBillMis = normalizeBillMismatchLog(rawIncomingBillMis);
    const currentBillMis = (options && typeof options === 'object' && Array.isArray(options.currentBillMismatchLog))
      ? normalizeBillMismatchLog(options.currentBillMismatchLog)
      : [];
    if (incomingBillMis.length && sameJson(incomingBillMis, currentBillMis)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingBillMis.length && (!options?.currentBillMismatchLogStored || currentBillMis.length === 0)) {
      billMismatchLog = incomingBillMis;
      counts.billMismatchLogRestored = 1;
      counts.changes++;
    } else if (incomingBillMis.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Bill mismatch count records differ from this device' });
    }
  }
  // Backdated entry ginti restore: wohi safe-merge qaida.
  let backdatedEntryLog = null;
  const rawIncomingBackdated = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.backdatedEntryLog
    : undefined;
  if (Array.isArray(rawIncomingBackdated) && rawIncomingBackdated.length) {
    const incomingBackdated = normalizeBackdatedEntryLog(rawIncomingBackdated);
    const currentBackdated = (options && typeof options === 'object' && Array.isArray(options.currentBackdatedEntryLog))
      ? normalizeBackdatedEntryLog(options.currentBackdatedEntryLog)
      : [];
    if (incomingBackdated.length && sameJson(incomingBackdated, currentBackdated)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingBackdated.length && (!options?.currentBackdatedEntryLogStored || currentBackdated.length === 0)) {
      backdatedEntryLog = incomingBackdated;
      counts.backdatedEntryLogRestored = 1;
      counts.changes++;
    } else if (incomingBackdated.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Backdated entry count records differ from this device' });
    }
  }
  // Band-connection bill ginti restore: wohi safe-merge qaida.
  let closedBillLog = null;
  const rawIncomingClosedBill = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.closedBillLog
    : undefined;
  if (Array.isArray(rawIncomingClosedBill) && rawIncomingClosedBill.length) {
    const incomingClosedBill = normalizeClosedBillLog(rawIncomingClosedBill);
    const currentClosedBill = (options && typeof options === 'object' && Array.isArray(options.currentClosedBillLog))
      ? normalizeClosedBillLog(options.currentClosedBillLog)
      : [];
    if (incomingClosedBill.length && sameJson(incomingClosedBill, currentClosedBill)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingClosedBill.length && (!options?.currentClosedBillLogStored || currentClosedBill.length === 0)) {
      closedBillLog = incomingClosedBill;
      counts.closedBillLogRestored = 1;
      counts.changes++;
    } else if (incomingClosedBill.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Closed-connection bill count records differ from this device' });
    }
  }
  // Bill pre-check tasdeeq ginti restore: wohi safe-merge qaida.
  let billPrecheckLog = null;
  const rawIncomingPrecheck = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.billPrecheckLog
    : undefined;
  if (Array.isArray(rawIncomingPrecheck) && rawIncomingPrecheck.length) {
    const incomingPrecheck = normalizeBillPrecheckLog(rawIncomingPrecheck);
    const currentPrecheck = (options && typeof options === 'object' && Array.isArray(options.currentBillPrecheckLog))
      ? normalizeBillPrecheckLog(options.currentBillPrecheckLog)
      : [];
    if (incomingPrecheck.length && sameJson(incomingPrecheck, currentPrecheck)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPrecheck.length && (!options?.currentBillPrecheckLogStored || currentPrecheck.length === 0)) {
      billPrecheckLog = incomingPrecheck;
      counts.billPrecheckLogRestored = 1;
      counts.changes++;
    } else if (incomingPrecheck.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Bill pre-check confirmation records differ from this device' });
    }
  }
  // Extra Charges restore: wohi safe-merge qaida — device par kuch
  // na ho to backup ki entries/prices, dono taraf mukhtalif hon to
  // device wali barqarar + conflict, purana backup chhoota nahi.
  let extraCharges = null;
  const rawIncomingExtra = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.extraCharges
    : undefined;
  if (rawIncomingExtra && typeof rawIncomingExtra === 'object' && !Array.isArray(rawIncomingExtra)) {
    const incomingExtra = normalizeExtraChargeStore(rawIncomingExtra);
    const currentExtra = (options && typeof options === 'object' && options.currentExtraCharges && typeof options.currentExtraCharges === 'object')
      ? normalizeExtraChargeStore(options.currentExtraCharges)
      : { prices: {}, entries: [] };
    const incomingHas = incomingExtra.entries.length > 0 || Object.keys(incomingExtra.prices).length > 0;
    const currentHas = currentExtra.entries.length > 0 || Object.keys(currentExtra.prices).length > 0;
    if (incomingHas && sameJson(incomingExtra, currentExtra)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingHas && (!options?.currentExtraChargesStored || !currentHas)) {
      extraCharges = incomingExtra;
      counts.extraChargesRestored = 1;
      counts.changes++;
    } else if (incomingHas) {
      conflicts.push({ customerNumber:null, name:'', field:'Extra charge records differ from this device' });
    }
  }
  // Backup Tier-1 slice 2 fieldExpenses: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-2 backup leaves records untouched.
  let fieldExpenses = null;
  const rawIncomingFieldExpenses = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.fieldExpenses
    : undefined;
  if (Array.isArray(rawIncomingFieldExpenses) && rawIncomingFieldExpenses.length) {
    const incomingFieldExpenses = normalizeFieldExpenseList(rawIncomingFieldExpenses);
    const currentFieldExpenses = (options && typeof options === 'object' && Array.isArray(options.currentFieldExpenses))
      ? normalizeFieldExpenseList(options.currentFieldExpenses)
      : [];
    if (incomingFieldExpenses.length && sameJson(incomingFieldExpenses, currentFieldExpenses)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingFieldExpenses.length && (!options?.currentFieldExpensesStored || currentFieldExpenses.length === 0)) {
      fieldExpenses = incomingFieldExpenses;
      counts.fieldExpensesRestored = 1;
      counts.changes++;
    } else if (incomingFieldExpenses.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Field expense records differ from this device' });
    }
  }
  // Backup Tier-1 slice 2 arrearsWriteoffs: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-2 backup leaves records untouched.
  let arrearsWriteoffs = null;
  const rawIncomingArrearsWriteoffs = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.arrearsWriteoffs
    : undefined;
  if (Array.isArray(rawIncomingArrearsWriteoffs) && rawIncomingArrearsWriteoffs.length) {
    const incomingArrearsWriteoffs = normalizeWriteOffList(rawIncomingArrearsWriteoffs);
    const currentArrearsWriteoffs = (options && typeof options === 'object' && Array.isArray(options.currentArrearsWriteoffs))
      ? normalizeWriteOffList(options.currentArrearsWriteoffs)
      : [];
    if (incomingArrearsWriteoffs.length && sameJson(incomingArrearsWriteoffs, currentArrearsWriteoffs)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingArrearsWriteoffs.length && (!options?.currentArrearsWriteoffsStored || currentArrearsWriteoffs.length === 0)) {
      arrearsWriteoffs = incomingArrearsWriteoffs;
      counts.arrearsWriteoffsRestored = 1;
      counts.changes++;
    } else if (incomingArrearsWriteoffs.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Arrears write-off records differ from this device' });
    }
  }
  // Backup Tier-1 slice 2 pettyCash: one {advances, spends}
  // object section, same safe-merge rule as the list registers.
  let pettyCash = null;
  const rawIncomingPettyCash = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.pettyCash
    : undefined;
  if (rawIncomingPettyCash && typeof rawIncomingPettyCash === 'object' && !Array.isArray(rawIncomingPettyCash)) {
    const incomingPettyCash = sanitizePettyCash(rawIncomingPettyCash);
    const currentPettyCash = (options && typeof options === 'object')
      ? sanitizePettyCash(options.currentPettyCash)
      : null;
    if (incomingPettyCash && sameJson(incomingPettyCash, currentPettyCash)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPettyCash && (!options?.currentPettyCashStored || !currentPettyCash)) {
      pettyCash = incomingPettyCash;
      counts.pettyCashRestored = 1;
      counts.changes++;
    } else if (incomingPettyCash) {
      conflicts.push({ customerNumber:null, name:'', field:'Petty cash records differ from this device' });
    }
  }
  // Backup Tier-1 slice 3 easypaisaInbox: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-3 backup leaves records untouched.
  let easypaisaInbox = null;
  const rawIncomingEasypaisaInbox = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.easypaisaInbox
    : undefined;
  if (Array.isArray(rawIncomingEasypaisaInbox) && rawIncomingEasypaisaInbox.length) {
    const incomingEasypaisaInbox = sanitizeEasypaisaInbox(rawIncomingEasypaisaInbox);
    const currentEasypaisaInbox = (options && typeof options === 'object' && Array.isArray(options.currentEasypaisaInbox))
      ? sanitizeEasypaisaInbox(options.currentEasypaisaInbox)
      : [];
    if (incomingEasypaisaInbox.length && sameJson(incomingEasypaisaInbox, currentEasypaisaInbox)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingEasypaisaInbox.length && (!options?.currentEasypaisaInboxStored || currentEasypaisaInbox.length === 0)) {
      easypaisaInbox = incomingEasypaisaInbox;
      counts.easypaisaInboxRestored = 1;
      counts.changes++;
    } else if (incomingEasypaisaInbox.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Easypaisa inbox records differ from this device' });
    }
  }
  // Backup Tier-1 slice 3 offlinePaymentQueue: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-3 backup leaves records untouched.
  let offlinePaymentQueue = null;
  const rawIncomingOfflinePaymentQueue = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.offlinePaymentQueue
    : undefined;
  if (Array.isArray(rawIncomingOfflinePaymentQueue) && rawIncomingOfflinePaymentQueue.length) {
    const incomingOfflinePaymentQueue = sanitizeOfflinePaymentQueue(rawIncomingOfflinePaymentQueue);
    const currentOfflinePaymentQueue = (options && typeof options === 'object' && Array.isArray(options.currentOfflinePaymentQueue))
      ? sanitizeOfflinePaymentQueue(options.currentOfflinePaymentQueue)
      : [];
    if (incomingOfflinePaymentQueue.length && sameJson(incomingOfflinePaymentQueue, currentOfflinePaymentQueue)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingOfflinePaymentQueue.length && (!options?.currentOfflinePaymentQueueStored || currentOfflinePaymentQueue.length === 0)) {
      offlinePaymentQueue = incomingOfflinePaymentQueue;
      counts.offlinePaymentQueueRestored = 1;
      counts.changes++;
    } else if (incomingOfflinePaymentQueue.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Offline payment queue records differ from this device' });
    }
  }
  // Backup Tier-1 slice 3 paymentClaims: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-3 backup leaves records untouched.
  let paymentClaims = null;
  const rawIncomingPaymentClaims = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.paymentClaims
    : undefined;
  if (Array.isArray(rawIncomingPaymentClaims) && rawIncomingPaymentClaims.length) {
    const incomingPaymentClaims = normalizePaymentClaimList(rawIncomingPaymentClaims);
    const currentPaymentClaims = (options && typeof options === 'object' && Array.isArray(options.currentPaymentClaims))
      ? normalizePaymentClaimList(options.currentPaymentClaims)
      : [];
    if (incomingPaymentClaims.length && sameJson(incomingPaymentClaims, currentPaymentClaims)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPaymentClaims.length && (!options?.currentPaymentClaimsStored || currentPaymentClaims.length === 0)) {
      paymentClaims = incomingPaymentClaims;
      counts.paymentClaimsRestored = 1;
      counts.changes++;
    } else if (incomingPaymentClaims.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Payment claim records differ from this device' });
    }
  }
  // Backup Tier-1 slice 3 creditEntries: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-3 backup leaves records untouched.
  let creditEntries = null;
  const rawIncomingCreditEntries = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.creditEntries
    : undefined;
  if (Array.isArray(rawIncomingCreditEntries) && rawIncomingCreditEntries.length) {
    const incomingCreditEntries = normalizeCreditEntryList(rawIncomingCreditEntries);
    const currentCreditEntries = (options && typeof options === 'object' && Array.isArray(options.currentCreditEntries))
      ? normalizeCreditEntryList(options.currentCreditEntries)
      : [];
    if (incomingCreditEntries.length && sameJson(incomingCreditEntries, currentCreditEntries)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCreditEntries.length && (!options?.currentCreditEntriesStored || currentCreditEntries.length === 0)) {
      creditEntries = incomingCreditEntries;
      counts.creditEntriesRestored = 1;
      counts.changes++;
    } else if (incomingCreditEntries.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Credit entry records differ from this device' });
    }
  }
  // Backup Tier-1 slice 3 creditApplications: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-3 backup leaves records untouched.
  let creditApplications = null;
  const rawIncomingCreditApplications = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.creditApplications
    : undefined;
  if (Array.isArray(rawIncomingCreditApplications) && rawIncomingCreditApplications.length) {
    const incomingCreditApplications = normalizeCreditApplicationList(rawIncomingCreditApplications);
    const currentCreditApplications = (options && typeof options === 'object' && Array.isArray(options.currentCreditApplications))
      ? normalizeCreditApplicationList(options.currentCreditApplications)
      : [];
    if (incomingCreditApplications.length && sameJson(incomingCreditApplications, currentCreditApplications)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCreditApplications.length && (!options?.currentCreditApplicationsStored || currentCreditApplications.length === 0)) {
      creditApplications = incomingCreditApplications;
      counts.creditApplicationsRestored = 1;
      counts.changes++;
    } else if (incomingCreditApplications.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Credit application records differ from this device' });
    }
  }
  // Backup Tier-1 slice 4 loanTracker: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-4 backup leaves records untouched.
  let loanTracker = null;
  const rawIncomingLoanTracker = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.loanTracker
    : undefined;
  if (Array.isArray(rawIncomingLoanTracker) && rawIncomingLoanTracker.length) {
    const incomingLoanTracker = normalizeLoanList(rawIncomingLoanTracker);
    const currentLoanTracker = (options && typeof options === 'object' && Array.isArray(options.currentLoanTracker))
      ? normalizeLoanList(options.currentLoanTracker)
      : [];
    if (incomingLoanTracker.length && sameJson(incomingLoanTracker, currentLoanTracker)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingLoanTracker.length && (!options?.currentLoanTrackerStored || currentLoanTracker.length === 0)) {
      loanTracker = incomingLoanTracker;
      counts.loanTrackerRestored = 1;
      counts.changes++;
    } else if (incomingLoanTracker.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Loan equipment tracker records differ from this device' });
    }
  }
  // Backup Tier-1 slice 4 connectionCreditTransfers: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-4 backup leaves records untouched.
  let connectionCreditTransfers = null;
  const rawIncomingConnectionCreditTransfers = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.connectionCreditTransfers
    : undefined;
  if (Array.isArray(rawIncomingConnectionCreditTransfers) && rawIncomingConnectionCreditTransfers.length) {
    const incomingConnectionCreditTransfers = normalizeConnectionCreditTransferList(rawIncomingConnectionCreditTransfers);
    const currentConnectionCreditTransfers = (options && typeof options === 'object' && Array.isArray(options.currentConnectionCreditTransfers))
      ? normalizeConnectionCreditTransferList(options.currentConnectionCreditTransfers)
      : [];
    if (incomingConnectionCreditTransfers.length && sameJson(incomingConnectionCreditTransfers, currentConnectionCreditTransfers)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingConnectionCreditTransfers.length && (!options?.currentConnectionCreditTransfersStored || currentConnectionCreditTransfers.length === 0)) {
      connectionCreditTransfers = incomingConnectionCreditTransfers;
      counts.connectionCreditTransfersRestored = 1;
      counts.changes++;
    } else if (incomingConnectionCreditTransfers.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Connection credit transfer records differ from this device' });
    }
  }
  // Backup Tier-1 slice 4 offlineSyncQueue: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-4 backup leaves records untouched.
  let offlineSyncQueue = null;
  const rawIncomingOfflineSyncQueue = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.offlineSyncQueue
    : undefined;
  if (Array.isArray(rawIncomingOfflineSyncQueue) && rawIncomingOfflineSyncQueue.length) {
    const incomingOfflineSyncQueue = sanitizeOfflineSyncQueue(rawIncomingOfflineSyncQueue);
    const currentOfflineSyncQueue = (options && typeof options === 'object' && Array.isArray(options.currentOfflineSyncQueue))
      ? sanitizeOfflineSyncQueue(options.currentOfflineSyncQueue)
      : [];
    if (incomingOfflineSyncQueue.length && sameJson(incomingOfflineSyncQueue, currentOfflineSyncQueue)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingOfflineSyncQueue.length && (!options?.currentOfflineSyncQueueStored || currentOfflineSyncQueue.length === 0)) {
      offlineSyncQueue = incomingOfflineSyncQueue;
      counts.offlineSyncQueueRestored = 1;
      counts.changes++;
    } else if (incomingOfflineSyncQueue.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Offline sync queue records differ from this device' });
    }
  }
  // Backup Tier-1 slice 4 easypaisaInboxSettings: optional settings
  // object (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored (or only factory
  // defaults); identical sides silent; different real settings keep
  // the device copy + conflict; a pre-slice-4 backup leaves the
  // device settings untouched.
  let easypaisaInboxSettings = null;
  const rawIncomingEasypaisaInboxSettings = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.easypaisaInboxSettings
    : undefined;
  if (rawIncomingEasypaisaInboxSettings && typeof rawIncomingEasypaisaInboxSettings === 'object' && !Array.isArray(rawIncomingEasypaisaInboxSettings)) {
    const incomingEasypaisaInboxSettings = sanitizeEasypaisaInboxSettings(rawIncomingEasypaisaInboxSettings);
    const currentEasypaisaInboxSettings = (options && typeof options === 'object')
      ? sanitizeEasypaisaInboxSettings(options.currentEasypaisaInboxSettings)
      : null;
    if (incomingEasypaisaInboxSettings && !sameJson(incomingEasypaisaInboxSettings, EASYPAISA_INBOX_SETTINGS_DEFAULTS)) {
      if (sameJson(incomingEasypaisaInboxSettings, currentEasypaisaInboxSettings)) {
        // Identical on both sides — nothing to restore, no conflict.
      } else if (!options?.currentEasypaisaInboxSettingsStored || !currentEasypaisaInboxSettings
        || sameJson(currentEasypaisaInboxSettings, EASYPAISA_INBOX_SETTINGS_DEFAULTS)) {
        easypaisaInboxSettings = incomingEasypaisaInboxSettings;
        counts.easypaisaInboxSettingsRestored = 1;
        counts.changes++;
      } else {
        conflicts.push({ customerNumber:null, name:'', field:'Easypaisa inbox settings differ from this device' });
      }
    }
  }
  // Backup Tier-1 slice 5 refundRecords: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-5 backup leaves records untouched.
  let refundRecords = null;
  const rawIncomingRefundRecords = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.refundRecords
    : undefined;
  if (Array.isArray(rawIncomingRefundRecords) && rawIncomingRefundRecords.length) {
    const incomingRefundRecords = sanitizeRefundRecords(rawIncomingRefundRecords);
    const currentRefundRecords = (options && typeof options === 'object' && Array.isArray(options.currentRefundRecords))
      ? sanitizeRefundRecords(options.currentRefundRecords)
      : [];
    if (incomingRefundRecords.length && sameJson(incomingRefundRecords, currentRefundRecords)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingRefundRecords.length && (!options?.currentRefundRecordsStored || currentRefundRecords.length === 0)) {
      refundRecords = incomingRefundRecords;
      counts.refundRecordsRestored = 1;
      counts.changes++;
    } else if (incomingRefundRecords.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Refund record records differ from this device' });
    }
  }
  // Backup Tier-1 slice 5 repaymentPlans: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-5 backup leaves records untouched.
  let repaymentPlans = null;
  const rawIncomingRepaymentPlans = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.repaymentPlans
    : undefined;
  if (Array.isArray(rawIncomingRepaymentPlans) && rawIncomingRepaymentPlans.length) {
    const incomingRepaymentPlans = sanitizeRepaymentPlans(rawIncomingRepaymentPlans);
    const currentRepaymentPlans = (options && typeof options === 'object' && Array.isArray(options.currentRepaymentPlans))
      ? sanitizeRepaymentPlans(options.currentRepaymentPlans)
      : [];
    if (incomingRepaymentPlans.length && sameJson(incomingRepaymentPlans, currentRepaymentPlans)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingRepaymentPlans.length && (!options?.currentRepaymentPlansStored || currentRepaymentPlans.length === 0)) {
      repaymentPlans = incomingRepaymentPlans;
      counts.repaymentPlansRestored = 1;
      counts.changes++;
    } else if (incomingRepaymentPlans.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Arrears repayment plan records differ from this device' });
    }
  }
  // Backup Tier-1 slice 5 callbackQueue: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-5 backup leaves records untouched.
  let callbackQueue = null;
  const rawIncomingCallbackQueue = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.callbackQueue
    : undefined;
  if (Array.isArray(rawIncomingCallbackQueue) && rawIncomingCallbackQueue.length) {
    const incomingCallbackQueue = normalizeCallbackQueueList(rawIncomingCallbackQueue);
    const currentCallbackQueue = (options && typeof options === 'object' && Array.isArray(options.currentCallbackQueue))
      ? normalizeCallbackQueueList(options.currentCallbackQueue)
      : [];
    if (incomingCallbackQueue.length && sameJson(incomingCallbackQueue, currentCallbackQueue)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCallbackQueue.length && (!options?.currentCallbackQueueStored || currentCallbackQueue.length === 0)) {
      callbackQueue = incomingCallbackQueue;
      counts.callbackQueueRestored = 1;
      counts.changes++;
    } else if (incomingCallbackQueue.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Callback queue records differ from this device' });
    }
  }
  // Backup Tier-1 slice 5 recoveryQueue: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-5 backup leaves records untouched.
  let recoveryQueue = null;
  const rawIncomingRecoveryQueue = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.recoveryQueue
    : undefined;
  if (Array.isArray(rawIncomingRecoveryQueue) && rawIncomingRecoveryQueue.length) {
    const incomingRecoveryQueue = normalizeRecoveryList(rawIncomingRecoveryQueue);
    const currentRecoveryQueue = (options && typeof options === 'object' && Array.isArray(options.currentRecoveryQueue))
      ? normalizeRecoveryList(options.currentRecoveryQueue)
      : [];
    if (incomingRecoveryQueue.length && sameJson(incomingRecoveryQueue, currentRecoveryQueue)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingRecoveryQueue.length && (!options?.currentRecoveryQueueStored || currentRecoveryQueue.length === 0)) {
      recoveryQueue = incomingRecoveryQueue;
      counts.recoveryQueueRestored = 1;
      counts.changes++;
    } else if (incomingRecoveryQueue.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Equipment recovery queue records differ from this device' });
    }
  }
  // Backup Tier-1 slice 6 waadaPromises: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-6 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let waadaPromises = null;
  const rawIncomingWaadaPromises = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.waadaPromises
    : undefined;
  if (Array.isArray(rawIncomingWaadaPromises) && rawIncomingWaadaPromises.length) {
    const incomingWaadaPromises = sanitizeWaadaPromises(rawIncomingWaadaPromises);
    const currentWaadaPromises = (options && typeof options === 'object' && Array.isArray(options.currentWaadaPromises))
      ? sanitizeWaadaPromises(options.currentWaadaPromises)
      : [];
    if (incomingWaadaPromises.length && sameJson(incomingWaadaPromises, currentWaadaPromises)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingWaadaPromises.length && (!options?.currentWaadaPromisesStored || currentWaadaPromises.length === 0)) {
      waadaPromises = incomingWaadaPromises;
      counts.waadaPromisesRestored = 1;
      counts.changes++;
    } else if (incomingWaadaPromises.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Waada promise records differ from this device' });
    }
  }
  // Backup Tier-1 slice 6 collectionPromises: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-6 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let collectionPromises = null;
  const rawIncomingCollectionPromises = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.collectionPromises
    : undefined;
  if (Array.isArray(rawIncomingCollectionPromises) && rawIncomingCollectionPromises.length) {
    const incomingCollectionPromises = sanitizeCollectionPromises(rawIncomingCollectionPromises);
    const currentCollectionPromises = (options && typeof options === 'object' && Array.isArray(options.currentCollectionPromises))
      ? sanitizeCollectionPromises(options.currentCollectionPromises)
      : [];
    if (incomingCollectionPromises.length && sameJson(incomingCollectionPromises, currentCollectionPromises)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCollectionPromises.length && (!options?.currentCollectionPromisesStored || currentCollectionPromises.length === 0)) {
      collectionPromises = incomingCollectionPromises;
      counts.collectionPromisesRestored = 1;
      counts.changes++;
    } else if (incomingCollectionPromises.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Collection promise records differ from this device' });
    }
  }
  // Backup Tier-1 slice 6 promiseTracker: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-6 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let promiseTracker = null;
  const rawIncomingPromiseTracker = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.promiseTracker
    : undefined;
  if (Array.isArray(rawIncomingPromiseTracker) && rawIncomingPromiseTracker.length) {
    const incomingPromiseTracker = normalizePromiseList(rawIncomingPromiseTracker);
    const currentPromiseTracker = (options && typeof options === 'object' && Array.isArray(options.currentPromiseTracker))
      ? normalizePromiseList(options.currentPromiseTracker)
      : [];
    if (incomingPromiseTracker.length && sameJson(incomingPromiseTracker, currentPromiseTracker)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPromiseTracker.length && (!options?.currentPromiseTrackerStored || currentPromiseTracker.length === 0)) {
      promiseTracker = incomingPromiseTracker;
      counts.promiseTrackerRestored = 1;
      counts.changes++;
    } else if (incomingPromiseTracker.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Promise tracker records differ from this device' });
    }
  }
  // Backup Tier-1 slice 6 depositRegister: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-6 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let depositRegister = null;
  const rawIncomingDepositRegister = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.depositRegister
    : undefined;
  if (Array.isArray(rawIncomingDepositRegister) && rawIncomingDepositRegister.length) {
    const incomingDepositRegister = normalizeDepositList(rawIncomingDepositRegister);
    const currentDepositRegister = (options && typeof options === 'object' && Array.isArray(options.currentDepositRegister))
      ? normalizeDepositList(options.currentDepositRegister)
      : [];
    if (incomingDepositRegister.length && sameJson(incomingDepositRegister, currentDepositRegister)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDepositRegister.length && (!options?.currentDepositRegisterStored || currentDepositRegister.length === 0)) {
      depositRegister = incomingDepositRegister;
      counts.depositRegisterRestored = 1;
      counts.changes++;
    } else if (incomingDepositRegister.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Deposit register records differ from this device' });
    }
  }
  // Backup Tier-1 slice 6 depositNotes: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-6 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let depositNotes = null;
  const rawIncomingDepositNotes = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.depositNotes
    : undefined;
  if (Array.isArray(rawIncomingDepositNotes) && rawIncomingDepositNotes.length) {
    const incomingDepositNotes = sanitizeDepositNotes(rawIncomingDepositNotes);
    const currentDepositNotes = (options && typeof options === 'object' && Array.isArray(options.currentDepositNotes))
      ? sanitizeDepositNotes(options.currentDepositNotes)
      : [];
    if (incomingDepositNotes.length && sameJson(incomingDepositNotes, currentDepositNotes)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDepositNotes.length && (!options?.currentDepositNotesStored || currentDepositNotes.length === 0)) {
      depositNotes = incomingDepositNotes;
      counts.depositNotesRestored = 1;
      counts.changes++;
    } else if (incomingDepositNotes.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Deposit note records differ from this device' });
    }
  }
  // Backup Tier-1 slice 6 receiptBooks: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-6 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let receiptBooks = null;
  const rawIncomingReceiptBooks = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.receiptBooks
    : undefined;
  if (Array.isArray(rawIncomingReceiptBooks) && rawIncomingReceiptBooks.length) {
    const incomingReceiptBooks = normalizeReceiptBookList(rawIncomingReceiptBooks);
    const currentReceiptBooks = (options && typeof options === 'object' && Array.isArray(options.currentReceiptBooks))
      ? normalizeReceiptBookList(options.currentReceiptBooks)
      : [];
    if (incomingReceiptBooks.length && sameJson(incomingReceiptBooks, currentReceiptBooks)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingReceiptBooks.length && (!options?.currentReceiptBooksStored || currentReceiptBooks.length === 0)) {
      receiptBooks = incomingReceiptBooks;
      counts.receiptBooksRestored = 1;
      counts.changes++;
    } else if (incomingReceiptBooks.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Receipt book records differ from this device' });
    }
  }
  // Backup Tier-1 slice 7 depositSlips: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-7 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let depositSlips = null;
  const rawIncomingDepositSlips = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.depositSlips
    : undefined;
  if (Array.isArray(rawIncomingDepositSlips) && rawIncomingDepositSlips.length) {
    const incomingDepositSlips = normalizeDepositSlipList(rawIncomingDepositSlips);
    const currentDepositSlips = (options && typeof options === 'object' && Array.isArray(options.currentDepositSlips))
      ? normalizeDepositSlipList(options.currentDepositSlips)
      : [];
    if (incomingDepositSlips.length && sameJson(incomingDepositSlips, currentDepositSlips)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDepositSlips.length && (!options?.currentDepositSlipsStored || currentDepositSlips.length === 0)) {
      depositSlips = incomingDepositSlips;
      counts.depositSlipsRestored = 1;
      counts.changes++;
    } else if (incomingDepositSlips.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Bank deposit slip records differ from this device' });
    }
  }
  // Backup Tier-1 slice 7 depositTopUps: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-7 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let depositTopUps = null;
  const rawIncomingDepositTopUps = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.depositTopUps
    : undefined;
  if (Array.isArray(rawIncomingDepositTopUps) && rawIncomingDepositTopUps.length) {
    const incomingDepositTopUps = normalizeDepositTopUpList(rawIncomingDepositTopUps);
    const currentDepositTopUps = (options && typeof options === 'object' && Array.isArray(options.currentDepositTopUps))
      ? normalizeDepositTopUpList(options.currentDepositTopUps)
      : [];
    if (incomingDepositTopUps.length && sameJson(incomingDepositTopUps, currentDepositTopUps)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDepositTopUps.length && (!options?.currentDepositTopUpsStored || currentDepositTopUps.length === 0)) {
      depositTopUps = incomingDepositTopUps;
      counts.depositTopUpsRestored = 1;
      counts.changes++;
    } else if (incomingDepositTopUps.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Deposit top-up records differ from this device' });
    }
  }
  // Backup Tier-1 slice 7 promiseDeliveryChecks: optional register section
  // (see createJsonBackup). Safe-merge rule, same as slice 1:
  // adopt only when this device has none stored; identical
  // sides silent; different real records keep the device copy
  // + conflict; a pre-slice-7 backup (section absent) and a
  // present-but-malformed section both leave records untouched.
  let promiseDeliveryChecks = null;
  const rawIncomingPromiseDeliveryChecks = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.promiseDeliveryChecks
    : undefined;
  if (Array.isArray(rawIncomingPromiseDeliveryChecks) && rawIncomingPromiseDeliveryChecks.length) {
    const incomingPromiseDeliveryChecks = normalizePromiseDeliveryCheckList(rawIncomingPromiseDeliveryChecks);
    const currentPromiseDeliveryChecks = (options && typeof options === 'object' && Array.isArray(options.currentPromiseDeliveryChecks))
      ? normalizePromiseDeliveryCheckList(options.currentPromiseDeliveryChecks)
      : [];
    if (incomingPromiseDeliveryChecks.length && sameJson(incomingPromiseDeliveryChecks, currentPromiseDeliveryChecks)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPromiseDeliveryChecks.length && (!options?.currentPromiseDeliveryChecksStored || currentPromiseDeliveryChecks.length === 0)) {
      promiseDeliveryChecks = incomingPromiseDeliveryChecks;
      counts.promiseDeliveryChecksRestored = 1;
      counts.changes++;
    } else if (incomingPromiseDeliveryChecks.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Promise delivery check records differ from this device' });
    }
  }
  // SISP-152 dead ports: optional lockout section (see createJsonBackup).
  // Safe-merge rule, same as suspense payments: adopt the backup's
  // lockouts only when this device has none stored yet; when both sides
  // hold different real lockouts, keep existing + conflict (a lock must
  // never be silently overwritten or dropped).
  let deadPorts = null;
  const rawIncomingDeadPorts = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.deadPorts
    : undefined;
  if (Array.isArray(rawIncomingDeadPorts) && rawIncomingDeadPorts.length) {
    const incomingDeadPorts = sanitizeDeadPorts(rawIncomingDeadPorts);
    const currentDeadPorts = (options && typeof options === 'object' && Array.isArray(options.currentDeadPorts))
      ? sanitizeDeadPorts(options.currentDeadPorts)
      : [];
    if (incomingDeadPorts.length && sameJson(incomingDeadPorts, currentDeadPorts)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingDeadPorts.length && (!options?.currentDeadPortsStored || currentDeadPorts.length === 0)) {
      deadPorts = incomingDeadPorts;
      counts.deadPortsRestored = 1;
      counts.changes++;
    } else if (incomingDeadPorts.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Dead port lockout records differ from this device' });
    }
  }
  // SISP-147 feeder cables: optional registry section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments: adopt
  // the backup's cables only when this device has none stored yet; when
  // both sides hold different real cables, keep existing + conflict (a
  // registered cable must never be silently overwritten).
  let feederCables = null;
  const rawIncomingFeederCables = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.feederCables
    : undefined;
  if (Array.isArray(rawIncomingFeederCables) && rawIncomingFeederCables.length) {
    const incomingFeederCables = sanitizeFeederCables(rawIncomingFeederCables);
    const currentFeederCables = (options && typeof options === 'object' && Array.isArray(options.currentFeederCables))
      ? sanitizeFeederCables(options.currentFeederCables)
      : [];
    if (incomingFeederCables.length && sameJson(incomingFeederCables, currentFeederCables)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingFeederCables.length && (!options?.currentFeederCablesStored || currentFeederCables.length === 0)) {
      feederCables = incomingFeederCables;
      counts.feederCablesRestored = 1;
      counts.changes++;
    } else if (incomingFeederCables.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Feeder cable records differ from this device' });
    }
  }
  // SISP-127 field bag movements: optional section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's movements only when this device has none
  // stored yet; when both sides hold different real movements, keep
  // existing + conflict (a bag log must never be silently overwritten
  // or duplicated — quantities are derived from it).
  let fieldBagMovements = null;
  const rawIncomingFieldBagMovements = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.fieldBagMovements
    : undefined;
  if (Array.isArray(rawIncomingFieldBagMovements) && rawIncomingFieldBagMovements.length) {
    const incomingFieldBagMovements = sanitizeFieldBagMovements(rawIncomingFieldBagMovements);
    const currentFieldBagMovements = (options && typeof options === 'object' && Array.isArray(options.currentFieldBagMovements))
      ? sanitizeFieldBagMovements(options.currentFieldBagMovements)
      : [];
    if (incomingFieldBagMovements.length && sameJson(incomingFieldBagMovements, currentFieldBagMovements)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingFieldBagMovements.length && (!options?.currentFieldBagMovementsStored || currentFieldBagMovements.length === 0)) {
      fieldBagMovements = incomingFieldBagMovements;
      counts.fieldBagMovementsRestored = 1;
      counts.changes++;
    } else if (incomingFieldBagMovements.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Field bag movement records differ from this device' });
    }
  }
  // SISP-122 pole registry: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's poles only when this device has none stored
  // yet; when both sides hold different real poles, keep existing +
  // conflict (attachments must never be silently overwritten).
  let polesRegistry = null;
  const rawIncomingPoles = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.polesRegistry
    : undefined;
  if (Array.isArray(rawIncomingPoles) && rawIncomingPoles.length) {
    const incomingPoles = sanitizePolesRegistry(rawIncomingPoles);
    const currentPoles = (options && typeof options === 'object' && Array.isArray(options.currentPolesRegistry))
      ? sanitizePolesRegistry(options.currentPolesRegistry)
      : [];
    if (incomingPoles.length && sameJson(incomingPoles, currentPoles)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingPoles.length && (!options?.currentPolesRegistryStored || currentPoles.length === 0)) {
      polesRegistry = incomingPoles;
      counts.polesRegistryRestored = 1;
      counts.changes++;
    } else if (incomingPoles.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Pole registry records differ from this device' });
    }
  }
  // SISP-119 fiber drums: optional registry section (see
  // createJsonBackup). Safe-merge rule, same as the stock book: adopt
  // the backup's drums only when this device has none stored yet; when
  // both sides hold different real drums, keep existing + conflict (a
  // drum's cut history must never be silently overwritten).
  let fiberDrums = null;
  const rawIncomingFiberDrums = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.fiberDrums
    : undefined;
  if (Array.isArray(rawIncomingFiberDrums) && rawIncomingFiberDrums.length) {
    const incomingFiberDrums = sanitizeFiberDrums(rawIncomingFiberDrums);
    const currentFiberDrums = (options && typeof options === 'object' && Array.isArray(options.currentFiberDrums))
      ? sanitizeFiberDrums(options.currentFiberDrums)
      : [];
    if (incomingFiberDrums.length && sameJson(incomingFiberDrums, currentFiberDrums)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingFiberDrums.length && (!options?.currentFiberDrumsStored || currentFiberDrums.length === 0)) {
      fiberDrums = incomingFiberDrums;
      counts.fiberDrumsRestored = 1;
      counts.changes++;
    } else if (incomingFiberDrums.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Fiber drum records differ from this device' });
    }
  }
  // SISP-109 storm inspections: optional runs section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments: adopt
  // the backup's runs only when this device has none stored yet; when
  // both sides hold different real runs, keep existing + conflict (one
  // device's inspection progress must never silently overwrite the
  // other's).
  let stormInspections = null;
  const rawIncomingStormInspections = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.stormInspections
    : undefined;
  if (rawIncomingStormInspections && typeof rawIncomingStormInspections === 'object') {
    const incomingStormInspections = sanitizeStormInspections(rawIncomingStormInspections);
    const currentStormInspections = (options && typeof options === 'object' && options.currentStormInspections)
      ? sanitizeStormInspections(options.currentStormInspections)
      : { runs: [] };
    if (incomingStormInspections.runs.length && sameJson(incomingStormInspections, currentStormInspections)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingStormInspections.runs.length && (!options?.currentStormInspectionsStored || currentStormInspections.runs.length === 0)) {
      stormInspections = incomingStormInspections;
      counts.stormInspectionsRestored = 1;
      counts.changes++;
    } else if (incomingStormInspections.runs.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Storm inspection records differ from this device' });
    }
  }
  // SISP-107 supplier khata: optional register section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none stored
  // yet; when both sides hold different real records, keep existing +
  // conflict (a recorded supplier payment must never be silently
  // overwritten or duplicated).
  let supplierKhata = null;
  const rawIncomingSupplierKhata = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.supplierKhata
    : undefined;
  if (Array.isArray(rawIncomingSupplierKhata) && rawIncomingSupplierKhata.length) {
    const incomingSupplierKhata = sanitizeSupplierKhata(rawIncomingSupplierKhata);
    const currentSupplierKhata = (options && typeof options === 'object' && Array.isArray(options.currentSupplierKhata))
      ? sanitizeSupplierKhata(options.currentSupplierKhata)
      : [];
    if (incomingSupplierKhata.length && sameJson(incomingSupplierKhata, currentSupplierKhata)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSupplierKhata.length && (!options?.currentSupplierKhataStored || currentSupplierKhata.length === 0)) {
      supplierKhata = incomingSupplierKhata;
      counts.supplierKhataRestored = 1;
      counts.changes++;
    } else if (incomingSupplierKhata.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Supplier khata records differ from this device' });
    }
  }
  // SISP-93 commission rules: optional section (see createJsonBackup).
  // Safe-merge rule, same as suspense payments: adopt the backup's rules
  // only when this device has none stored yet; when both sides hold
  // different real rules, keep existing + conflict (a configured rule
  // must never be silently overwritten).
  let commissionRules = null;
  const rawIncomingCommissionRules = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.commissionRules
    : undefined;
  if (Array.isArray(rawIncomingCommissionRules) && rawIncomingCommissionRules.length) {
    const incomingCommissionRules = sanitizeCommissionRules(rawIncomingCommissionRules);
    const currentCommissionRules = (options && typeof options === 'object' && Array.isArray(options.currentCommissionRules))
      ? sanitizeCommissionRules(options.currentCommissionRules)
      : [];
    if (incomingCommissionRules.length && sameJson(incomingCommissionRules, currentCommissionRules)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCommissionRules.length && (!options?.currentCommissionRulesStored || currentCommissionRules.length === 0)) {
      commissionRules = incomingCommissionRules;
      counts.commissionRulesRestored = 1;
      counts.changes++;
    } else if (incomingCommissionRules.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Commission rule records differ from this device' });
    }
  }
  // SISP-62 power backup nodes: optional registry section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's nodes only when this device has none stored
  // yet; when both sides hold different real nodes, keep existing +
  // conflict (a running outage timer must never be silently replaced).
  let upsNodes = null;
  const rawIncomingUpsNodes = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.upsNodes
    : undefined;
  if (Array.isArray(rawIncomingUpsNodes) && rawIncomingUpsNodes.length) {
    const incomingUpsNodes = sanitizeUpsNodes(rawIncomingUpsNodes);
    const currentUpsNodes = (options && typeof options === 'object' && Array.isArray(options.currentUpsNodes))
      ? sanitizeUpsNodes(options.currentUpsNodes)
      : [];
    if (incomingUpsNodes.length && sameJson(incomingUpsNodes, currentUpsNodes)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingUpsNodes.length && (!options?.currentUpsNodesStored || currentUpsNodes.length === 0)) {
      upsNodes = incomingUpsNodes;
      counts.upsNodesRestored = 1;
      counts.changes++;
    } else if (incomingUpsNodes.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Power backup node records differ from this device' });
    }
  }
  // SISP-40 referral credits: optional queue section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments: adopt
  // the backup's entries only when this device has none stored yet; when
  // both sides hold different real entries, keep existing + conflict (a
  // queued credit must never be silently overwritten or duplicated).
  let referralCredits = null;
  const rawIncomingReferralCredits = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.referralCredits
    : undefined;
  if (Array.isArray(rawIncomingReferralCredits) && rawIncomingReferralCredits.length) {
    const incomingReferralCredits = sanitizeReferralCredits(rawIncomingReferralCredits);
    const currentReferralCredits = (options && typeof options === 'object' && Array.isArray(options.currentReferralCredits))
      ? sanitizeReferralCredits(options.currentReferralCredits)
      : [];
    if (incomingReferralCredits.length && sameJson(incomingReferralCredits, currentReferralCredits)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingReferralCredits.length && (!options?.currentReferralCreditsStored || currentReferralCredits.length === 0)) {
      referralCredits = incomingReferralCredits;
      counts.referralCreditsRestored = 1;
      counts.changes++;
    } else if (incomingReferralCredits.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Referral credit records differ from this device' });
    }
  }
  // SISP-111 credit transfers: optional register section (see
  // createJsonBackup). Safe-merge rule, same as referral credits: adopt
  // the backup's entries only when this device has none stored yet;
  // when both sides hold different real entries, keep existing +
  // conflict (a transfer audit record must never be silently
  // overwritten or duplicated).
  let creditTransfers = null;
  const rawIncomingCreditTransfers = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.creditTransfers
    : undefined;
  if (Array.isArray(rawIncomingCreditTransfers) && rawIncomingCreditTransfers.length) {
    const incomingCreditTransfers = sanitizeCreditTransfers(rawIncomingCreditTransfers);
    const currentCreditTransfers = (options && typeof options === 'object' && Array.isArray(options.currentCreditTransfers))
      ? sanitizeCreditTransfers(options.currentCreditTransfers)
      : [];
    if (incomingCreditTransfers.length && sameJson(incomingCreditTransfers, currentCreditTransfers)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCreditTransfers.length && (!options?.currentCreditTransfersStored || currentCreditTransfers.length === 0)) {
      creditTransfers = incomingCreditTransfers;
      counts.creditTransfersRestored = 1;
      counts.changes++;
    } else if (incomingCreditTransfers.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Credit transfer records differ from this device' });
    }
  }
  // SISP-82 field tools: optional custody section (see
  // createJsonBackup). Safe-merge rule, same as suspense payments:
  // adopt the backup's records only when this device has none stored
  // yet; when both sides hold different real records, keep existing +
  // conflict (a custody history must never be silently overwritten).
  let fieldTools = null;
  const rawIncomingFieldTools = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.fieldTools
    : undefined;
  if (Array.isArray(rawIncomingFieldTools) && rawIncomingFieldTools.length) {
    const incomingFieldTools = sanitizeFieldTools(rawIncomingFieldTools);
    const currentFieldTools = (options && typeof options === 'object' && Array.isArray(options.currentFieldTools))
      ? sanitizeFieldTools(options.currentFieldTools)
      : [];
    if (incomingFieldTools.length && sameJson(incomingFieldTools, currentFieldTools)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingFieldTools.length && (!options?.currentFieldToolsStored || currentFieldTools.length === 0)) {
      fieldTools = incomingFieldTools;
      counts.fieldToolsRestored = 1;
      counts.changes++;
    } else if (incomingFieldTools.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Field tool records differ from this device' });
    }
  }
  // SISP-78 splice closures: optional map section (see
  // createJsonBackup). Safe-merge rule, same as referral credits:
  // adopt the backup's closures only when this device has none stored
  // yet; when both sides hold different real closures, keep existing +
  // conflict (a recorded splice map must never be silently replaced).
  let spliceClosures = null;
  const rawIncomingSpliceClosures = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.spliceClosures
    : undefined;
  if (Array.isArray(rawIncomingSpliceClosures) && rawIncomingSpliceClosures.length) {
    const incomingSpliceClosures = sanitizeSpliceClosures(rawIncomingSpliceClosures);
    const currentSpliceClosures = (options && typeof options === 'object' && Array.isArray(options.currentSpliceClosures))
      ? sanitizeSpliceClosures(options.currentSpliceClosures)
      : [];
    if (incomingSpliceClosures.length && sameJson(incomingSpliceClosures, currentSpliceClosures)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSpliceClosures.length && (!options?.currentSpliceClosuresStored || currentSpliceClosures.length === 0)) {
      spliceClosures = incomingSpliceClosures;
      counts.spliceClosuresRestored = 1;
      counts.changes++;
    } else if (incomingSpliceClosures.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Splice closure records differ from this device' });
    }
  }
  // SISP-64 bad debts: optional register section (see
  // createJsonBackup). Safe-merge rule, same as referral credits: adopt
  // the backup's entries only when this device has none stored yet;
  // when both sides hold different real entries, keep existing +
  // conflict (a write-off must never be silently overwritten).
  let badDebts = null;
  const rawIncomingBadDebts = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.badDebts
    : undefined;
  if (Array.isArray(rawIncomingBadDebts) && rawIncomingBadDebts.length) {
    const incomingBadDebts = sanitizeBadDebts(rawIncomingBadDebts);
    const currentBadDebts = (options && typeof options === 'object' && Array.isArray(options.currentBadDebts))
      ? sanitizeBadDebts(options.currentBadDebts)
      : [];
    if (incomingBadDebts.length && sameJson(incomingBadDebts, currentBadDebts)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingBadDebts.length && (!options?.currentBadDebtsStored || currentBadDebts.length === 0)) {
      badDebts = incomingBadDebts;
      counts.badDebtsRestored = 1;
      counts.changes++;
    } else if (incomingBadDebts.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Bad debt records differ from this device' });
    }
  }
  let monthlyClosingNotes = null;
  const rawIncomingNotes = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.monthlyClosingNotes
    : undefined;
  if (rawIncomingNotes && typeof rawIncomingNotes === 'object' && !Array.isArray(rawIncomingNotes) && Object.keys(rawIncomingNotes).length) {
    const incomingNotes = sanitizeMonthlyClosingNotes(rawIncomingNotes);
    const currentNotes = (options && typeof options === 'object' && options.currentMonthlyClosingNotes && typeof options.currentMonthlyClosingNotes === 'object')
      ? sanitizeMonthlyClosingNotes(options.currentMonthlyClosingNotes)
      : {};
    if (Object.keys(incomingNotes).length && sameJson(incomingNotes, currentNotes)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (Object.keys(incomingNotes).length && (!options?.currentMonthlyClosingNotesStored || Object.keys(currentNotes).length === 0)) {
      monthlyClosingNotes = incomingNotes;
      counts.monthlyClosingNotesRestored = 1;
      counts.changes++;
    } else if (Object.keys(incomingNotes).length) {
      conflicts.push({ customerNumber:null, name:'', field:'Monthly closing notes differ from this device' });
    }
  }
  // SISP-167: optional splitter-polish section (see createJsonBackup).
  // Safe-merge rule, same as the monthly closing notes: adopt the
  // backup's map only when this device has none stored yet; when both
  // sides hold different real records, keep existing + conflict.
  let splitterPolish = null;
  const rawIncomingPolish = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.splitterPolish
    : undefined;
  if (rawIncomingPolish && typeof rawIncomingPolish === 'object' && !Array.isArray(rawIncomingPolish) && Object.keys(rawIncomingPolish).length) {
    const incomingPolish = sanitizeSplitterPolishMap(rawIncomingPolish);
    const currentPolish = (options && typeof options === 'object' && options.currentSplitterPolish && typeof options.currentSplitterPolish === 'object')
      ? sanitizeSplitterPolishMap(options.currentSplitterPolish)
      : {};
    if (Object.keys(incomingPolish).length && sameJson(incomingPolish, currentPolish)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (Object.keys(incomingPolish).length && (!options?.currentSplitterPolishStored || Object.keys(currentPolish).length === 0)) {
      splitterPolish = incomingPolish;
      counts.splitterPolishRestored = 1;
      counts.changes++;
    } else if (Object.keys(incomingPolish).length) {
      conflicts.push({ customerNumber:null, name:'', field:'Splitter box polish records differ from this device' });
    }
  }
  // SISP-160: optional emergency runbook contacts section (see
  // createJsonBackup). Safe-merge rule, same as the monthly closing
  // notes: adopt the backup's contacts only when this device has none
  // stored yet; when both sides hold different real contacts, keep
  // existing + conflict (contacts are never overwritten).
  let emergencyRunbook = null;
  const rawIncomingRunbook = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.emergencyRunbook
    : undefined;
  if (rawIncomingRunbook && typeof rawIncomingRunbook === 'object' && !Array.isArray(rawIncomingRunbook)) {
    const incomingRunbook = sanitizeEmergencyRunbook(rawIncomingRunbook);
    const currentRunbook = (options && typeof options === 'object' && options.currentEmergencyRunbook && typeof options.currentEmergencyRunbook === 'object')
      ? sanitizeEmergencyRunbook(options.currentEmergencyRunbook)
      : sanitizeEmergencyRunbook(null);
    if (hasEmergencyRunbookContacts(incomingRunbook) && sameJson(incomingRunbook, currentRunbook)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (hasEmergencyRunbookContacts(incomingRunbook) && (!options?.currentEmergencyRunbookStored || !hasEmergencyRunbookContacts(currentRunbook))) {
      emergencyRunbook = incomingRunbook;
      counts.emergencyRunbookRestored = 1;
      counts.changes++;
    } else if (hasEmergencyRunbookContacts(incomingRunbook)) {
      conflicts.push({ customerNumber:null, name:'', field:'Emergency runbook contacts differ from this device' });
    }
  }
  // SISP-92 splitter-box GPS pins: optional map section (see
  // createJsonBackup). Safe-merge rule, same as monthly closing notes:
  // adopt the backup's pins only when this device has none stored yet;
  // when both sides hold different real pins, keep existing + conflict
  // (a box pin must never be silently replaced). A backup without the
  // section leaves this device's pins completely untouched.
  let splitterBoxGps = null;
  const rawIncomingSplitterBoxGps = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.splitterBoxGps
    : undefined;
  if (rawIncomingSplitterBoxGps && typeof rawIncomingSplitterBoxGps === 'object' && !Array.isArray(rawIncomingSplitterBoxGps) && Object.keys(rawIncomingSplitterBoxGps).length) {
    const incomingSplitterBoxGps = sanitizeSplitterBoxGps(rawIncomingSplitterBoxGps);
    const currentSplitterBoxGps = (options && typeof options === 'object' && options.currentSplitterBoxGps && typeof options.currentSplitterBoxGps === 'object')
      ? sanitizeSplitterBoxGps(options.currentSplitterBoxGps)
      : {};
    if (Object.keys(incomingSplitterBoxGps).length && sameJson(incomingSplitterBoxGps, currentSplitterBoxGps)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (Object.keys(incomingSplitterBoxGps).length && (!options?.currentSplitterBoxGpsStored || Object.keys(currentSplitterBoxGps).length === 0)) {
      splitterBoxGps = incomingSplitterBoxGps;
      counts.splitterBoxGpsRestored = 1;
      counts.changes++;
    } else if (Object.keys(incomingSplitterBoxGps).length) {
      conflicts.push({ customerNumber:null, name:'', field:'Splitter box GPS pins differ from this device' });
    }
  }
  // SISP-27: optional fixed-overheads section (see createJsonBackup).
  // Safe-merge rule, same as the monthly closing notes: adopt the
  // backup's records only when this device has none stored yet; when
  // both sides hold different real records, keep existing + conflict.
  let overheads = null;
  const rawIncomingOverheads = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.overheads
    : undefined;
  if (rawIncomingOverheads && typeof rawIncomingOverheads === 'object' && !Array.isArray(rawIncomingOverheads)) {
    const incomingOverheads = sanitizeOverheads(rawIncomingOverheads);
    const currentOverheads = (options && typeof options === 'object' && options.currentOverheads && typeof options.currentOverheads === 'object')
      ? sanitizeOverheads(options.currentOverheads)
      : { templates: [], postings: [] };
    const incomingHasRecords = incomingOverheads.templates.length > 0 || incomingOverheads.postings.length > 0;
    const currentHasRecords = currentOverheads.templates.length > 0 || currentOverheads.postings.length > 0;
    if (incomingHasRecords && sameJson(incomingOverheads, currentOverheads)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingHasRecords && (!options?.currentOverheadsStored || !currentHasRecords)) {
      overheads = incomingOverheads;
      counts.overheadsRestored = 1;
      counts.changes++;
    } else if (incomingHasRecords) {
      conflicts.push({ customerNumber:null, name:'', field:'Fixed overhead records differ from this device' });
    }
  }
  // Hisaab Clearly Visible (H1): optional upstream-providers section
  // (see createJsonBackup). Safe-merge rule, same as the fixed
  // overheads: adopt the backup's records only when this device has
  // none stored yet; when both sides hold different real records, keep
  // existing + conflict.
  let upstreamProviders = null;
  const rawIncomingProviders = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.upstreamProviders
    : undefined;
  if (rawIncomingProviders && typeof rawIncomingProviders === 'object' && !Array.isArray(rawIncomingProviders)) {
    const incomingProviders = sanitizeUpstreamProviders(rawIncomingProviders);
    const currentProviders = (options && typeof options === 'object' && options.currentUpstreamProviders && typeof options.currentUpstreamProviders === 'object')
      ? sanitizeUpstreamProviders(options.currentUpstreamProviders)
      : { providers: [] };
    const incomingHasRecords = incomingProviders.providers.length > 0;
    const currentHasRecords = currentProviders.providers.length > 0;
    if (incomingHasRecords && sameJson(incomingProviders, currentProviders)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingHasRecords && (!options?.currentUpstreamProvidersStored || !currentHasRecords)) {
      upstreamProviders = incomingProviders;
      counts.upstreamProvidersRestored = 1;
      counts.changes++;
    } else if (incomingHasRecords) {
      conflicts.push({ customerNumber:null, name:'', field:'Upstream provider records differ from this device' });
    }
  }
  // SISP-134: optional expense budget caps section (see
  // createJsonBackup). Safe-merge rule, same as the fixed overheads:
  // adopt the backup's caps only when this device has none stored yet;
  // when both sides hold different real caps, keep existing + conflict.
  let expenseBudgets = null;
  const rawIncomingBudgets = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.expenseBudgets
    : undefined;
  if (rawIncomingBudgets && typeof rawIncomingBudgets === 'object' && !Array.isArray(rawIncomingBudgets)) {
    const incomingBudgets = sanitizeExpenseBudgets(rawIncomingBudgets);
    const currentBudgets = (options && typeof options === 'object' && options.currentExpenseBudgets && typeof options.currentExpenseBudgets === 'object')
      ? sanitizeExpenseBudgets(options.currentExpenseBudgets)
      : {};
    const incomingHasCaps = Object.keys(incomingBudgets).length > 0;
    const currentHasCaps = Object.keys(currentBudgets).length > 0;
    if (incomingHasCaps && sameJson(incomingBudgets, currentBudgets)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingHasCaps && (!options?.currentExpenseBudgetsStored || !currentHasCaps)) {
      expenseBudgets = incomingBudgets;
      counts.expenseBudgetsRestored = 1;
      counts.changes++;
    } else if (incomingHasCaps) {
      conflicts.push({ customerNumber:null, name:'', field:'Expense budget caps differ from this device' });
    }
  }
  // SISP-22: optional partner ledger + settlement slip sections (see
  // createJsonBackup). Safe-merge rule, same as shop settlements: adopt
  // the backup's records only when this device has none stored yet;
  // when both sides hold different real records, keep existing + conflict.
  let partnerLedger = null;
  const rawIncomingLedger = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.partnerLedger
    : undefined;
  if (Array.isArray(rawIncomingLedger) && rawIncomingLedger.length) {
    const incomingLedger = sanitizePartnerLedgerEntries(rawIncomingLedger);
    const currentLedger = (options && typeof options === 'object' && Array.isArray(options.currentPartnerLedger))
      ? sanitizePartnerLedgerEntries(options.currentPartnerLedger)
      : [];
    if (incomingLedger.length && sameJson(incomingLedger, currentLedger)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingLedger.length && (!options?.currentPartnerLedgerStored || currentLedger.length === 0)) {
      partnerLedger = incomingLedger;
      counts.partnerLedgerRestored = 1;
      counts.changes++;
    } else if (incomingLedger.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Partner ledger records differ from this device' });
    }
  }
  let partnerSettlements = null;
  const rawIncomingSettlements = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.partnerSettlements
    : undefined;
  if (Array.isArray(rawIncomingSettlements) && rawIncomingSettlements.length) {
    const incomingSettlements = sanitizePartnerSettlements(rawIncomingSettlements);
    const currentSettlements = (options && typeof options === 'object' && Array.isArray(options.currentPartnerSettlements))
      ? sanitizePartnerSettlements(options.currentPartnerSettlements)
      : [];
    if (incomingSettlements.length && sameJson(incomingSettlements, currentSettlements)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingSettlements.length && (!options?.currentPartnerSettlementsStored || currentSettlements.length === 0)) {
      partnerSettlements = incomingSettlements;
      counts.partnerSettlementsRestored = 1;
      counts.changes++;
    } else if (incomingSettlements.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Partner settlement records differ from this device' });
    }
  }
  // SISP-73: optional partner settings section (see createJsonBackup).
  // Safe-merge rule, same as the fixed overheads: adopt the backup's
  // settings only when this device has none stored yet; when both sides
  // hold a stored settings object and they differ, keep existing +
  // conflict — a restore must never silently flip how profit is split.
  let partnerSettings = null;
  const rawIncomingPartnerSettings = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.partnerSettings
    : undefined;
  if (rawIncomingPartnerSettings && typeof rawIncomingPartnerSettings === 'object' && !Array.isArray(rawIncomingPartnerSettings)) {
    const incomingSettings = sanitizePartnerSettings(rawIncomingPartnerSettings);
    const currentSettings = (options && typeof options === 'object' && options.currentPartnerSettings && typeof options.currentPartnerSettings === 'object')
      ? sanitizePartnerSettings(options.currentPartnerSettings)
      : sanitizePartnerSettings(null);
    if (sameJson(incomingSettings, currentSettings)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (!options?.currentPartnerSettingsStored) {
      partnerSettings = incomingSettings;
      counts.partnerSettingsRestored = 1;
      counts.changes++;
    } else {
      conflicts.push({ customerNumber:null, name:'', field:'Partner settings differ from this device' });
    }
  }
  // SISP-114: optional charity / sadqah reserve setting (see
  // createJsonBackup). STRICT safe-merge for a device setting: adopt
  // the backup's percentage ONLY when this device has no charity
  // setting stored at all. When a setting is already stored here and
  // the backup's differs, the local value is kept and a conflict is
  // reported — a restore can never silently enable, change or disable
  // the reserve percentage.
  let charityReserve = null;
  const rawIncomingCharity = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.charityReserve
    : undefined;
  if (rawIncomingCharity && typeof rawIncomingCharity === 'object' && !Array.isArray(rawIncomingCharity)) {
    const incomingCharity = sanitizeCharityReserveSettings(rawIncomingCharity);
    const currentCharity = sanitizeCharityReserveSettings(
      options && typeof options === 'object' ? options.currentCharityReserve : null
    );
    if (incomingCharity.charityReservePct > 0 && sameJson(incomingCharity, currentCharity)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingCharity.charityReservePct > 0 && !(options && options.currentCharityReserveStored)) {
      charityReserve = incomingCharity;
      counts.charityReserveRestored = 1;
      counts.changes++;
    } else if (incomingCharity.charityReservePct > 0) {
      conflicts.push({ customerNumber:null, name:'', field:'Charity / Sadqah reserve setting differs from this device' });
    }
  }
  // SISP-34: optional voided payment records section (see
  // createJsonBackup). Safe-merge rule, same as shop settlements: adopt
  // the backup's records only when this device has none stored yet;
  // when both sides hold different real records, keep existing + conflict.
  let voidPayments = null;
  const rawIncomingVoids = (document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings))
    ? document.settings.voidPayments
    : undefined;
  if (Array.isArray(rawIncomingVoids) && rawIncomingVoids.length) {
    const incomingVoids = sanitizeVoidPayments(rawIncomingVoids);
    const currentVoids = (options && typeof options === 'object' && Array.isArray(options.currentVoidPayments))
      ? sanitizeVoidPayments(options.currentVoidPayments)
      : [];
    if (incomingVoids.length && sameJson(incomingVoids, currentVoids)) {
      // Identical on both sides — nothing to restore, no conflict.
    } else if (incomingVoids.length && (!options?.currentVoidPaymentsStored || currentVoids.length === 0)) {
      voidPayments = incomingVoids;
      counts.voidPaymentsRestored = 1;
      counts.changes++;
    } else if (incomingVoids.length) {
      conflicts.push({ customerNumber:null, name:'', field:'Voided payment records differ from this device' });
    }
  }
  const state = counts.changes ? current : existingState;
  return { state, counts, conflicts, canApply: checksum.status === 'mismatch' ? false : (branchGuard.blocked && !branchGuardOverrideApplied) ? false : counts.changes > 0, backupCustomerCount:incomingState.customers.length, exportedAt:document.exportedAt ?? '', digitalPaymentsSettings, receiptFooter, shopSettlements, complaints, roznamchaDays, tickets, inventory, converterSides, loans, saadVisits, saadPayments, linemanPayouts, installRequests, pendingWorks, billingGroups, suspensePayments, deadPorts, feederCables, fieldBagMovements, polesRegistry, fiberDrums, stormInspections, supplierKhata, commissionRules, upsNodes, referralCredits, creditTransfers, fieldTools, badDebts, spliceClosures, monthlyClosingNotes, emergencyRunbook, splitterBoxGps, overheads, upstreamProviders, expenseBudgets, partnerLedger, partnerSettlements, charityReserve, partnerSettings, voidPayments, homeBudget, waTemplates, billReminderDesigns, splitterPolish, advanceAllocations, partPaymentAllocations, splitReceipts, bankCredits, collectorSettlements, cashReconciliations, dailyCashHandovers, dinBandSnapshots, duplicateGuardLog, billMismatchLog, backdatedEntryLog, closedBillLog, billPrecheckLog, extraCharges, pettyCash, fieldExpenses, arrearsWriteoffs, easypaisaInbox, offlinePaymentQueue, paymentClaims, creditEntries, creditApplications, loanTracker, connectionCreditTransfers, offlineSyncQueue, easypaisaInboxSettings, refundRecords, repaymentPlans, callbackQueue, recoveryQueue, waadaPromises, collectionPromises, promiseTracker, depositRegister, depositNotes, receiptBooks, depositSlips, depositTopUps, promiseDeliveryChecks, checksumStatus:checksum.status, branchGuard, branchGuardOverrideApplied, receiptDelta };
}
