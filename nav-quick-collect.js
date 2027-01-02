/**
 * nav-quick-collect.js - 2-Tap Quick Collect Mobile Field Flow (agent2 - shahdara-mobile-nav)
 *
 * Designed for field collection rounds and on-the-spot subscriber billing in Shahdara:
 * 1. Tap 1: Open collection from bottom nav -> fast searchable customer picker prioritizing accounts with dues.
 * 2. Tap 2: Tap customer -> opens sheet prefilled with remaining balance, today's PKT date, and last-used payment method.
 * 3. Confirm: Creates immutable payment receipt via addPayment() from core.js.
 * 4. Success: Displays receipt card with instant 1-tap WhatsApp receipt dispatch, print slip, and next-customer collection loop.
 */

import {
  addPayment,
  correctPayment,
  applyConcessionToBill,
  deletePayment,
  calculatePaymentAllocations,
  derivedBillStatus,
  monthsForHistory,
  formatPKR,
  PAYMENT_METHODS,
  isDigitalPaymentMethod,
  isCashPaymentMethod,
  findDuplicatePaymentReference,
  removeConcessionFromBill,
  waiveLateFeeFromBill,
  updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth,
  missingCurrentMonthBillDue,
  saveBillMonth,
  autoPackageFromPayment,
  autoPackageRollbackOf,
  rollbackAutoPackage,
  manualBaqayaEntriesWithRemaining,
  manualBaqayaOutstandingCents,
  planManualBaqayaSettlement,
  paymentSenderLabel,
  paymentSenderTitle,
  paymentSenderDigits,
  prepayTermsOf,
  whatsappPhoneFor,
  receiptPhoneSaveField,
  listTransactions,
  getLedgerVersion,
  canonicalBillMonth,
  canonicalMoneyCents,
  dedupedCustomerMonthBills,
  isArchivedCustomer,
  isFreeConnectionCustomer,
  serviceStatusBucket
} from './core.js';
import { looseChangeChipsMarkup, looseChangeCreditCents } from './loose-change-credit.js';
import { billReminderStatusPillHtml, billReminderButtonMarkup } from './bill-reminder.js';
import { packageReminderButtonMarkup } from './package-reminder.js';
import { BILL_PACKAGES, billPackageById, billPackageByLabel, effectiveBillPackage, validateBillPackageSnapshot } from './package-catalog.js';
import { resolvePackageSpeedMbps } from './mikrotik-generator.js';
import { salesTaxCentsForPrice, salesTaxCentsOfBill, salesTaxReceiptLine, SALES_TAX_RECEIPT_LABEL } from './package-sales-tax.js';
import { firstFiniteRemainingPayable, formatReceiptMoney, formatReceiptMoneyFigure } from './receipt-money.js';
// Plan 575: the VER stamp the slip prints — the derivation the HTML
// receipt uses (receipt.js:724), so the slip's code equals the profile
// reprint's code for the same payment.
import { receiptCodeForReceipt, verificationStampText } from './receipt-verifier.js';
import { packageSuccessMessageForPackage } from './package-success-message.js';
import { handlingNoteAlertHtml, handlingNoteForCustomer } from './handling-note.js';
// Quick Collect polish (2026-11-17, D6): the known-as name for the
// Step 2 header — '(Darbar)' beside the customer's name.
import { knownAsNameFor } from './known-as-name.js';
import { openPromisesForCustomer, promisePaymentLinkSelectOptions } from './promise-payment-link.js';
import { dailyEntrySummary } from './daily-entry-summary.js';
import { quickCollectRoundTotals, quickCollectRoundTotalsText } from './quick-collect-round-totals.js';
import { dailyTargetProgress, dailyTargetProgressHtml } from './daily-target-progress.js';
import { quickCollectEndOfDaySummary, quickCollectEndOfDaySummaryHtml } from './quick-collect-end-of-day-summary.js';
import {
  quickAddCustomer,
  quickAddFormFieldsHtml,
  quickAddCustomerSummaryText,
} from './quick-collect-new-customer-quick-add.js';
import { getDayTarget } from './day-target.js';
import { standingInstructionLineHtml, standingInstructionForCustomer } from './standing-instruction-note.js';
import { packagePriceForCustomer, dedupeQuickAmountChips } from './quick-amount-buttons.js';
import {
  quickCollectOneScreenComboboxChoices,
  quickCollectOneScreenComboboxFilter,
  quickCollectOneScreenComboboxOptionHtml,
  quickCollectOneScreenDraft,
  quickCollectOneScreenHtml,
  quickCollectOneScreenDuesText,
  quickCollectOneScreenMethodPills,
  quickCollectOneScreenResolveMethod,
  quickCollectOneScreenSaveLabel,
  quickCollectOneScreenShopShortLabel,
} from './quick-collect-one-screen.js';
import { oneScreenQuickAmountFigures, oneScreenQuickAmountButtonsHtml } from './one-screen-quick-amounts.js';
import { addPaymentDuesFigures } from './add-payment-dues-buttons.js';
import {
  NAME_PREFIX_LOOKUP_MIN_LETTERS,
  namePrefixLookupHtml,
  namePrefixLookupMatches
} from './name-prefix-lookup.js';
import { pickerDuesTextForMatches, pickerRowStatusForMatches } from './picker-dues.js';
import {
  LAST_FOUR_DIGITS_COUNT,
  findCustomersByLastFourDigits,
  lastFourDigitsHtml,
  lastFourDigitsOf
} from './last-four-digits-search.js';
import {
  filterQuickCollectByMohalla,
  quickCollectMohallaFilterKey,
  quickCollectMohallaFilterCountOptionsHtml,
  quickCollectMohallaFilterSummaryText,
  quickCollectMohallaPendingCounts,
  resolveQuickCollectMohallaFilter
} from './quick-collect-mohalla-filter.js';
import { amountKeypadApplyKey, amountKeypadHtml } from './quick-collect-amount-keypad.js';
import {
  recentQuickPickEntries,
  recentQuickPickHtml
} from './recent-quick-pick.js';
import { rememberedPaymentMethod } from './remembered-method.js';
import { tidPrefixForMethod } from './tid-prefix.js';
import { cashChangeLineText, cashChangeShortfallCents, formatCashChangeAmount } from './cash-change-calculator.js';
import { splitTotalLineText } from './split-total.js';
import {
  createDoubleTapSaveGuard,
  doubleTapSaveGuardKey,
  doubleTapSaveGuardTryStart,
  doubleTapSaveGuardFinish,
  doubleTapSaveGuardIsSaving,
  doubleTapSaveGuardSetDisabled
} from './double-tap-save-guard.js';
import { bigWalletMethodIsOtherMethod } from './big-wallet-method-buttons.js';
import { pendingClearanceFlagForMethod, pendingClearanceFlagForReceipt, pendingClearanceEntryFlagForMethod } from './pending-clearance-flag.js';
import { DEFAULT_MOHALLAS, canonicalMohalla } from './phase3.js';
import { monthLabel, monthName, shortMonthLabel } from './monthly-complaint-report.js';
import { billKistTotal } from './installment-plan.js';
import { buildSameNameIndex, sameNameBadgeHtml } from './name-disambiguator.js';
import { isBillingPaused } from './pause-billing.js';
import { loadComplaints } from './complaint-register.js';
import {
  billedTicketChargesPending,
  loadTickets,
  pendingTicketChargeLines,
  pendingTicketChargeTotalsByCustomer,
  planTicketChargeSettlement,
  saveTickets,
  settleTicketCharges,
  unsettleTicketChargesForPayment
} from './complaint-tickets.js';
import {
  addonChargesPending,
  pendingAddonChargeLines,
  pendingAddonChargeTotals,
  planAddonChargeSettlement,
  settleAddonCharges,
  unsettleAddonChargesForPayment
} from './speed-addon.js';
import { buildConcessionSuggestion, buildUptimeConcessionSuggestion, concessionBadgeText, roundedConcessionSuggestion } from './concession-helper.js?v=1.11.0';
import { planLateFeeWaiver, lateFeeWaiverRefusal, waivedLateFeeStampFor, lateFeeWaiverOf, restoreWaivedLateFee } from './late-fee-waiver.js';
import { normalPaymentBlockReason, advanceTargetMonthOptions, defaultAdvanceTargetMonth, detectBillingMonth } from './advance-payment.js';
import { findDuplicatePayment, duplicatePaymentBypassKey, duplicateTidBypassKey, askDuplicatePayment, recordDuplicateTidDecision } from './duplicate-payment-guard.js';
import { findBackdatedEntry, askBackdatedEntry } from './backdated-entry-guard.js';
import { buildMonthlyUptime, splitMinutes } from './uptime-tracking.js';
import { computePaymentDateChip, isFuturePaymentDate, paymentDateChipForDate } from './backdated-payment-helper.js';
import {
  setCustomerWaada,
  clearCustomerWaada,
  isValidWaadaDate,
  computeRemainderWaada,
  remainderWaadaChipDates,
  remainderWaadaOf,
  remainderWaadaPreviousOf,
  isRemainderWaadaCurrent,
  clearedWaadaOf,
  restoreClearedWaada,
  REMAINDER_WAADA_NOTE
} from './waada-queue.js';
import { setLiveWaada } from './waada-write.js';
import { sanitizeReceiptLang, receiptLangPreference } from './receipt-preferences.js';
import { ensureUrduFont, t, formatHumanDateTime } from './nav-language.js';
import { buildReceiptPaymentHistory, generateReceiptNumber, historyRowLabel } from './receipt.js';
import {
  getDigitalPaymentsSettings,
  hasConfiguredDigitalPayments,
  formatDigitalPaymentReceiptNote,
  formatDigitalPaymentWhatsAppText
} from './digital-payments-settings.js';
import { getReceiptFooter, buildReceiptFooterLines, buildReceiptFooterText } from './receipt-footer-studio.js';
import { RECEIPT_SUPPORT_LINE, RECEIPT_SUPPORT_LABEL, SAAD_SUPPORT_NUMBERS, receiptTermsNoteText } from './receipt-terms.js';
import { oldestOpenBillPrefill } from './transaction-prefill.js';
import { duesAmountDefault } from './dues-amount-default.js';
import { amountInWords, amountInWordsLineText } from './amount-in-words.js';
import { formatReceiptDisplayNumber, nextReceiptSequence } from './receipt-sequence.js';
import { normalizeCollectionNote, normalizeCollectionPlace } from './collection-place-note.js';
import { normalizeSaveConfirmationSummary, saveConfirmationSummaryHtml, saveConfirmationSummaryKey } from './save-confirmation-summary.js';
import { receiptPreviewFor, receiptPreviewHtml } from './receipt-preview.js';
import { dsIcon } from './ds-icons.js';
import {
  successNextStepsNextDueDate,
  successNextStepsChargesPending,
  SUCCESS_NEXT_STEPS_STILL_OWED_TEXT,
  SUCCESS_NEXT_STEPS_STILL_OWED_CHARGES_TEXT,
  SUCCESS_NEXT_STEPS_NO_DUE_DATE_TEXT,
} from './success-next-steps.js';
import { receiptShareDraftFor, receiptShareDraftHtml } from './receipt-share-draft.js';
import { stillOwesCents, stillOwesLine, stillOwesLineHtml } from './quick-collect-still-owes.js';
import {
  secondConnectionStep,
  secondConnectionStepHtml,
  secondConnectionSummaryText,
  secondConnectionTotalCents,
  secondConnectionValidAmountCents,
} from './quick-collect-second-connection.js';
import { QUICK_COLLECT_REVERSAL_UNDO_WINDOW_MS, QUICK_COLLECT_REVERSAL_UNDO_REASON, quickCollectReversalUndoAllowed, quickCollectReversalUndoSecondsLeft, quickCollectReversalUndoButtonText, quickCollectReversalUndoIsPlainPayment, quickCollectReversalUndoFields } from './quick-collect-reversal-undo.js';
import { offlineSavedBadge, offlineSavedBadgeHtml, offlineSavedBadgeLatestTime } from './offline-saved-badge.js';
import { settlementPreview, settlementPreviewMarkup } from './partial-settlement-preview.js';
import { overpaymentExtraCents } from './overpayment-choice.js';
import { requiresLargeCashApproval, normalizeLargeCashApproval, LARGE_CASH_DEFAULT_THRESHOLD_CENTS } from './large-cash-approval.js';
import { underpaymentWarning, underpaymentWarningLineText, underpaymentRemainingCents } from './underpayment-warning.js';
import { openSuspensionFor, suspendedWarningLineText } from './suspended-warning.js';
import { formatWhatsAppUrl, normalizePakistaniWhatsAppPhone, paymentSaveErrorMessage, validatePakistanPhone, wirePaymentFieldGuidance } from './form-validation.js';
import { searchFieldsMatchQuery, normalizePhoneDigits, phoneDigitsMatch } from './customer-search-filter.js';
import { fuzzyCustomerNameMatches } from './fuzzy-alias-search.js';
import { contributorSnapshotFor, subContributorsOf } from './shared-router-contributors.js';
import { thermalPrinter, buildEscPosReceipt, isWebBluetoothAvailable } from './thermal-printer.js?v=1.11.0';
import {
  isReceiptShared,
  markReceiptShared
} from './nav-quick-profile.js';
// Plan 5 (Plan 1-100): every field receipt created here starts with a
// delivery entry in status 'generated'; dispatch still goes through
// markReceiptShared, and receipt-delivery.js bridges that record to
// a 'sent' entry, so delivery tracking never touches receipt money.
import { createReceiptDelivery } from './receipt-delivery.js';
import {
  executeSplitTenderCollection,
  formatSplitTenderWhatsAppText,
  renderSplitReceiptCardHtml
} from './split-tender-collect.js';
import {
  announcePaymentSuccess,
  trapModalFocus
} from './nav-accessibility.js';
import { resolveShopCollector, shopCollectorMethods } from './shop-settlement.js';
// QC-2: the existing dues-recovery score (owner-insights.js) surfaced
// on the collection cards, plus the shared priority/sort helpers.
import { buildSmartDuesRecovery, sortMohallaNamesByNumberedOrder } from './owner-insights.js';
import {
  QC2_HIGH_BALANCE_TIER_LABEL_KEYS,
  QC2_HIGH_DUES_MIN_RUPEES,
  QC2_SORT_AMOUNT,
  qc2CardPriority,
  qc2HasHighBalance,
  qc2PriorityByCustomerId,
  qc2SortCollectionEntries,
  qc2SortOrderFromValue,
} from './qc2-priority.js';
// QC-3: the proposed customer card fields (monthly package, Call,
// Location) — one shared read-only layer for the picker and Field
// Mode cards.
import { qc3CardActions } from './qc3-customer-card.js';
// Batch30 QC: voided ki EK sach — canonical isVoidedPayment har jagah.
import { isVoidedPayment } from './payment-void-audit.js';

export const QUICK_COLLECT_STORAGE_KEY = 'shahdara_quick_collect_last_used_v1';
export const QUICK_COLLECT_AUDIT_KEY = 'shahdara_quick_collect_audits_v1';

// Batch22 QC3: the receipt's stable identity is its paymentId — the
// receipt object carries no `id`, so every `activeReceipt.id` read was
// undefined (editors never reset between receipts, shared-marking was
// dead). A split receipt keys on BOTH leg paymentIds joined, so it
// can never collide with either leg alone. Null when no payment id
// is present (shared-marking then no-ops, exactly as before).
export function quickCollectReceiptKey(receipt) {
  const legs = receipt?.splitTender?.legs;
  if (Array.isArray(legs) && legs.length > 0) {
    const ids = legs.map((leg) => leg?.paymentId).filter(Boolean);
    if (ids.length > 0) return ids.join('+');
  }
  return receipt?.paymentId || receipt?.id || null;
}

// Batch22 QC4: a waiver tick, an armed remainder waada, or a manual
// next-due date each make the collection non-standard — the direct
// save must not skip the confirm summary for any of them.
export function directSaveBlockedByExtras({ waiverTicked, waadaDate, manualDue } = {}) {
  return waiverTicked === true || Boolean(waadaDate) || manualDue === true;
}

// Batch27 QC1: the month after a strict YYYY-MM month ('' when the
// input is not one) — the reservation month that holds excess credit
// past every already-generated future bill until the operator's
// overpayment/advance choice sends it there.
export function quickCollectNextMonthKey(month) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month ?? ''));
  if (!match) return '';
  const year = Number(match[1]) + (match[2] === '12' ? 1 : 0);
  const next = match[2] === '12' ? 1 : Number(match[2]) + 1;
  return `${year}-${String(next).padStart(2, '0')}`;
}

// Batch27 QC2: waiver/concession amount snap. Ticking a waiver or
// applying a concession forgives ONLY that rakam: Nov 2,000 + Dec
// 2,000 + fee 200 + baqaya 500 = payable 4,700 snaps to 4,500 on the
// Dec waiver tick, never to the Dec principal alone (2,000). The
// snap never drops the tender below what is still payable after
// the forgiveness, and never below a partial tender the operator
// typed on purpose — a principal-only tender (3,000 against a
// 3,300 payable with a 300 fee) stands at 3,000 on the tick, it is
// not forgiven twice. Unticking/removing adds the rakam back only
// when the tender covers the net payable (payableCents is then the
// NET payable standing before removal); a partial tender stands.
// A single bill keeps its old behaviour exactly (tender = balance,
// tick = principal, untick = balance).
export function quickCollectSnapAmountCents({ tenderCents, payableCents, forgivenCents, applied } = {}) {
  const cents = (v) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const tender = cents(tenderCents);
  const payable = cents(payableCents);
  const forgiven = cents(forgivenCents);
  if (applied) {
    const base = tender > 0 ? tender : payable;
    const netPayable = Math.max(0, payable - forgiven);
    return Math.max(0, base - forgiven, Math.min(base, netPayable));
  }
  if (tender <= 0) return payable + forgiven;
  return tender < payable ? tender : tender + forgiven;
}

// Batch27 QC3: the receipt editor's duplicate-TID lookup — the same
// finder the submit guard uses, excluding the payment being edited
// so its own stored TID never warns against itself.
export function receiptEditorDuplicateTid(state, transactionId, paymentId) {
  const txn = String(transactionId ?? '').trim();
  if (!txn) return null;
  return findDuplicatePaymentReference(state, txn, paymentId || null);
}

// Batch27 QC3: the receipt editor's save guard, one rule for every
// channel: a digital method always needs a TID or an override
// reason (same-method edits and legacy TID-less records included —
// the inline error asks for the override, it never strands the
// operator), and a TID already recorded on ANOTHER payment needs
// the duplicate card's confirm + reason bypass first. Returns
// 'tid-required', 'duplicate' or null.
// Batch28 QC4: a cash-family method over the large-cash threshold
// needs the approver recorded too — the editor used to move a
// 15,000 Easypaisa receipt to Cash with no approver at all, while
// a fresh recording of the same money demands one. The approver
// is read through the same normalizer core stamps with, so a
// placeholder name never passes here only to fail there. Callers
// that pass no amount keep the Batch27 behaviour exactly.
export function receiptEditorSaveGuard({ method, amount, approver, thresholdCents = LARGE_CASH_DEFAULT_THRESHOLD_CENTS, transactionId, overrideReason, duplicate, duplicateBypassed } = {}) {
  const methodText = String(method ?? '').trim();
  if (methodText && isCashPaymentMethod(methodText)) {
    const amountCents = Math.round(Number(amount) * 100);
    if (requiresLargeCashApproval(true, amountCents, thresholdCents)
      && !normalizeLargeCashApproval(approver, { isCash: true, amountCents, thresholdCents })) {
      return 'large-cash';
    }
    return null;
  }
  if (!isDigitalPaymentMethod(methodText)) return null;
  const txn = String(transactionId ?? '').trim();
  const override = String(overrideReason ?? '').trim();
  if (!txn && !override) return 'tid-required';
  if (txn && duplicate && duplicateBypassed !== true) return 'duplicate';
  return null;
}

// Batch28 QC3: a failed re-pick never erases the proof already
// attached — the toast says plainly which of the two happened:
// the old proof is still there, or (no old proof) the pick simply
// could not be stored. One key decision for both legs.
export function quickCollectProofPickFailureKey(existingProof) {
  return String(existingProof ?? '').trim()
    ? 'qc_proof_pick_failed_kept_old'
    : 'proof_too_large';
}

// Batch23 QC4: the tendered amount is ONE figure — leg 1 plus leg 2
// while the split is on, leg 1 alone otherwise. The remainder waada
// and the settlement preview read this, exactly like the remaining
// line, the overpayment choice and the submit already do; before
// this both read leg 1 alone, so a split that covered the dues in
// full still offered a waada for leg 2's share and previewed only
// leg 1's settlement. Non-positive / invalid legs count as zero.
export function quickCollectCombinedTenderCents(leg1Value, leg2Value, splitOn) {
  const leg = (v) => {
    const cents = Math.round(Number(v || 0) * 100);
    return Number.isFinite(cents) && cents > 0 ? cents : 0;
  };
  return leg(leg1Value) + (splitOn ? leg(leg2Value) : 0);
}

// Batch23 QC2: one extra, one disposition. The excess-cash purpose
// records ONLY when it is the sole disposition of a real extra:
// the select enabled (the overpayment radios do not own the extra),
// no radio picked, and the combined tender strictly above the ONE
// payable total (bills + missing-current + ticket/addon/baqaya —
// activeDefaults.payableTotal, the figure every other line reads).
// Before this the dues base summed existing bills only, so charges
// and a missing current month inflated the recorded extra, and a
// purpose picked before the radios appeared rode along disabled —
// two dispositions for the same extra. The returned duesCents is
// that same payable total, so core's extra = tender - dues agrees
// with the extra the operator saw.
export function excessCashDisposition({ purpose, purposeDisabled, overpaymentChoice, tenderCents, payableCents } = {}) {
  const cleanPurpose = typeof purpose === 'string' ? purpose.trim() : '';
  const tender = Number(tenderCents);
  const payable = Number(payableCents);
  if (!cleanPurpose || purposeDisabled === true || overpaymentChoice) return { purpose: '', duesCents: 0 };
  if (!Number.isFinite(tender) || !Number.isFinite(payable) || tender <= payable) return { purpose: '', duesCents: 0 };
  return { purpose: cleanPurpose, duesCents: Math.round(payable) };
}

// Plan 632: the last operator who collected — stored once on the
// device, reused across customers ("Collected by" remembers the
// operator, not the last customer). Written at a QC save only, read
// at a fresh open only. A device key, like the last-used method
// above: it is NOT part of the ledger backup, so after a restore, or
// on a new device, the operator re-types once.
export const QUICK_COLLECT_LAST_COLLECTOR_KEY = 'shahdara_quick_collect_last_collector_v1';
// Batch2 QC: device-local payment-form draft (24h). Device key only —
// never in the ledger backup, cleared on save/discard/expiry.
// Batch24 QC4: drafts are a per-customer map (max 5) under the same
// device key — typing for one customer no longer wipes another
// customer's unsaved draft; past the cap the oldest draft falls.
// The pre-Batch24 single-draft object still parses (migration).
// Batch24 QC1: proof screenshots live under a SEPARATE device key,
// never inside the draft record and never in backup/export — the
// draft only carries proofAttached booleans for the banner line.
export const QUICK_COLLECT_DRAFT_KEY = 'shahdara_quick_collect_draft_v1';
export const QUICK_COLLECT_DRAFT_PROOF_KEY = 'shahdara_quick_collect_draft_proof_v1';
export const QUICK_COLLECT_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
export const QUICK_COLLECT_DRAFT_MAX = 5;
export function parseQuickCollectDraft(raw, now = Date.now()) {
  try {
    const draft = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!draft || typeof draft !== 'object' || !draft.customerId) return null;
    if (!Number.isFinite(draft.savedAt) || now - draft.savedAt > QUICK_COLLECT_DRAFT_TTL_MS || draft.savedAt > now) return null;
    return draft;
  } catch { return null; }
}

/** Batch24 QC4 pure: stored value -> { customerId: draft } map.
 * Accepts the legacy single draft and the map shape; expired,
 * future-dated and corrupt entries drop one by one, never whole. */
export function parseQuickCollectDraftMap(raw, now = Date.now()) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const legacy = parseQuickCollectDraft(parsed, now);
    if (legacy) return { [legacy.customerId]: legacy };
    const map = {};
    for (const value of Object.values(parsed)) {
      const draft = parseQuickCollectDraft(value, now);
      if (draft) map[draft.customerId] = draft;
    }
    return map;
  } catch { return {}; }
}

/** Batch24 QC4 pure: insert/replace one draft, evict oldest past cap.
 * Batch30 QC: the evicted customer id(s) ride back on the returned
 * map as NON-enumerable evictedCustomerId / evictedCustomerIds, so
 * the caller can toast the eviction — the signature and the stored
 * shape are unchanged (JSON/spread/Object.keys never see them). */
export function upsertQuickCollectDraft(map, draft, max = QUICK_COLLECT_DRAFT_MAX) {
  const next = { ...(map && typeof map === 'object' ? map : {}) };
  if (!draft || !draft.customerId) return next;
  next[draft.customerId] = draft;
  const entries = Object.values(next)
    .sort((a, b) => (Number(a?.savedAt) || 0) - (Number(b?.savedAt) || 0));
  const evictedCustomerIds = [];
  while (entries.length > Math.max(1, max)) {
    const oldest = entries.shift();
    if (oldest.customerId !== draft.customerId) {
      delete next[oldest.customerId];
      evictedCustomerIds.push(oldest.customerId);
    } else break;
  }
  if (evictedCustomerIds.length) {
    Object.defineProperty(next, 'evictedCustomerIds', { value: evictedCustomerIds, enumerable: false });
    Object.defineProperty(next, 'evictedCustomerId', { value: evictedCustomerIds[0], enumerable: false });
  }
  return next;
}

/** Batch30 QC pure: ids of customers holding a live (unexpired)
 * draft, from the stored draft-map value — the picker card and the
 * one-screen combobox Draft chip read this one list. */
export function quickCollectDraftCustomerIds(raw, now = Date.now()) {
  return Object.keys(parseQuickCollectDraftMap(raw, now));
}

/** Batch30 QC: the Draft chip shown on a picker card / combobox
 * option for a customer with an unsaved draft. Existing tier-label
 * styling only — no new CSS. */
export function quickCollectDraftChipHtml() {
  return `<span class="qc2-tier-label" data-qc-draft-chip>${escapeHtml(qcText('qc_draft_chip', 'Draft'))}</span>`;
}

/** Batch24 QC1 pure: stored value -> { customerId: {leg1, leg2, savedAt} }.
 * Only storable proof data URLs survive; same 24h TTL as the draft.
 * Batch30 QC: proof expiry follows its DRAFT — editing a draft
 * refreshes the draft savedAt, so a proof attached yesterday must
 * not vanish at +25h while its draft is still live. When the
 * caller hands the parsed draft map, an entry whose own stamp is
 * stale survives while that customer's draft is fresh, and reads
 * back with the draft's savedAt. No data URL is re-serialised on
 * typing to achieve this; a draft that expires or is cleared lets
 * the proof expire with it. Without a draft map the old rule is
 * byte-identical. */
export function parseQuickCollectDraftProofMap(raw, now = Date.now(), draftMap = null) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const map = {};
    for (const [customerId, entry] of Object.entries(parsed)) {
      if (!customerId || !entry || typeof entry !== 'object') continue;
      const ownFresh = Number.isFinite(entry.savedAt)
        && now - entry.savedAt <= QUICK_COLLECT_DRAFT_TTL_MS && entry.savedAt <= now;
      const draft = draftMap && typeof draftMap === 'object' ? draftMap[customerId] : null;
      const draftFresh = !!draft && Number.isFinite(draft.savedAt)
        && now - draft.savedAt <= QUICK_COLLECT_DRAFT_TTL_MS && draft.savedAt <= now;
      if (!ownFresh && !draftFresh) continue;
      const leg1 = isPaymentProofDataUrl(entry.leg1) ? entry.leg1 : '';
      const leg2 = isPaymentProofDataUrl(entry.leg2) ? entry.leg2 : '';
      if (leg1 || leg2) {
        map[customerId] = {
          leg1, leg2,
          savedAt: draftFresh ? Math.max(entry.savedAt || 0, draft.savedAt) : entry.savedAt,
        };
      }
    }
    return map;
  } catch { return {}; }
}

/** Batch24 QC1/QC4 pure: insert/replace/remove one customer's proof
 * entry, evict oldest past the same cap as the draft map. */
export function upsertQuickCollectDraftProof(map, customerId, entry, max = QUICK_COLLECT_DRAFT_MAX) {
  const next = { ...(map && typeof map === 'object' ? map : {}) };
  if (!customerId) return next;
  const leg1 = isPaymentProofDataUrl(entry?.leg1) ? entry.leg1 : '';
  const leg2 = isPaymentProofDataUrl(entry?.leg2) ? entry.leg2 : '';
  if (!leg1 && !leg2) { delete next[customerId]; return next; }
  next[customerId] = { leg1, leg2, savedAt: Number.isFinite(entry?.savedAt) ? entry.savedAt : Date.now() };
  const entries = Object.entries(next)
    .sort((a, b) => (Number(a[1]?.savedAt) || 0) - (Number(b[1]?.savedAt) || 0));
  while (entries.length > Math.max(1, max)) {
    const [oldestId] = entries.shift();
    if (oldestId !== customerId) delete next[oldestId];
    else break;
  }
  return next;
}

/** Batch24 QC2 pure: async proof-compression race guard. Every new
 * pick (or remove/reset) takes a fresh token; a compression that
 * finishes late only lands while its token is still current, so a
 * slow first pick can never overwrite a newer proof. */
export function createQuickCollectProofRaceGuard() {
  let current = 0;
  return {
    next() { current += 1; return current; },
    invalidate() { current += 1; },
    isCurrent(token) { return token === current; }
  };
}

// Batch29 QC1/QC2 pure: a draft is "rich" when it carries anything
// the one screen cannot show — a form-step draft (source 'form', or
// a pre-Batch29 draft with no source at all) or any rich field
// (TID, proof, split, waada, note, sender, override, promise,
// cross-payer, contributor, waiver, cash-received). A plain
// one-screen draft (amount/method/month only) is not rich.
const QUICK_COLLECT_DRAFT_RICH_FIELDS = [
  'transactionId', 'splitTransactionId', 'note', 'senderName',
  'senderDigits', 'splitSenderName', 'splitSenderDigits',
  'overrideReason', 'splitOverrideReason', 'remainderWaadaDate',
  'promiseLink', 'crossPayer', 'crossPayerName', 'contributor',
  'excessPurpose', 'largeCashApprover', 'overpaymentChoice',
  'cashReceived'
];
export function quickCollectDraftIsRich(draft) {
  if (!draft || typeof draft !== 'object' || !draft.customerId) return false;
  const fields = draft.fields ?? {};
  if (fields.split || fields.proofAttached || fields.splitProofAttached
    || fields.waiverTicked) return true;
  if (QUICK_COLLECT_DRAFT_RICH_FIELDS.some(
    (key) => String(fields[key] ?? '').trim() !== '')) return true;
  return draft.source !== 'one-screen';
}

// Batch29 QC1 pure: the draft's money total — leg 1 plus the split
// leg when split is on. 0 when no usable amount rides the draft.
export function quickCollectDraftTotalAmount(draft) {
  const fields = draft?.fields ?? {};
  const amount = Number(fields.amount);
  const splitAmount = fields.split ? Number(fields.splitAmount) : 0;
  const leg1 = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const leg2 = Number.isFinite(splitAmount) && splitAmount > 0 ? splitAmount : 0;
  return leg1 + leg2;
}

// Batch29 QC1 pure: a one-screen edit (amount/keypad/chip/method)
// merges INTO the customer's existing draft — only amount/method
// change, so a rich draft's TID/proof/split/waada/note survive
// untouched and its source stays 'form'. With no existing draft a
// plain one-screen draft is born, stamped with the month it was
// typed for. Picking/prefill never calls this — only a real edit.
export function mergeQuickCollectOneScreenDraft(existing, edit = {}) {
  const customerId = edit?.customerId;
  if (!customerId) return null;
  const same = existing && existing.customerId === customerId ? existing : null;
  const fields = { ...(same?.fields ?? {}) };
  if (edit.amount !== undefined) fields.amount = edit.amount;
  if (edit.method !== undefined) fields.method = edit.method;
  if (!fields.month && edit.month) fields.month = edit.month;
  return {
    customerId,
    savedAt: Number.isFinite(edit.savedAt) ? edit.savedAt : Date.now(),
    source: same && quickCollectDraftIsRich(same) ? (same.source || 'form') : 'one-screen',
    fields
  };
}

// Batch29 QC4 pure: the stale-draft warnings against TODAY's
// figures — draft above today's payable, no dues payable today at
// all, or a draft typed for a different month than today's target.
// Warning only: the draft amount itself is never auto-changed.
// Batch30 QC: a draft carrying an earlier payment DATE (typed
// yesterday, restored today) warns 'stale-date' against
// context.todayDate — the date itself is never auto-changed, the
// operator decides. A future or malformed date is not this warning
// (the submit guards own those).
export function quickCollectDraftPayableWarnings(draft, context = {}) {
  const warnings = [];
  const payable = Number(context?.payableTotal);
  const total = quickCollectDraftTotalAmount(draft);
  if (Number.isFinite(payable) && payable >= 0 && total > 0) {
    if (payable === 0) warnings.push('no-dues');
    else if (total > payable) warnings.push('over-payable');
  }
  const draftMonth = String(draft?.fields?.month ?? '');
  const targetMonth = String(context?.targetMonth ?? '');
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(draftMonth)
    && /^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)
    && draftMonth !== targetMonth) warnings.push('other-month');
  const draftDate = String(draft?.fields?.date ?? '');
  const todayDate = String(context?.todayDate ?? '');
  const strictDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v)
    && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
    && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  if (strictDay(draftDate) && strictDay(todayDate) && draftDate < todayDate) {
    warnings.push('stale-date');
  }
  return warnings;
}

// Batch13 QC: draft banner detail — amount (split total included)
// and last-edited time from the saved draft itself. Pure: empty /
// zero / invalid amount hides the amount part (never "Not set"),
// invalid savedAt hides the time part. Batch29 QC4: with a context
// ({ payableTotal, targetMonth } — today's figures) the detail also
// states "Draft PKR X · Payable today PKR Y" plus a plain warning
// when the draft no longer matches today's dues/month; without a
// context the line is exactly as before.
export function quickCollectDraftDetail(draft, context = null) {
  const fields = draft?.fields ?? {};
  const amount = Number(fields.amount);
  const splitAmount = fields.split ? Number(fields.splitAmount) : 0;
  const validAmount = Number.isFinite(amount) && amount > 0;
  const validSplit = Number.isFinite(splitAmount) && splitAmount > 0;
  const time = Number.isFinite(draft?.savedAt) ? formatHumanDateTime(draft.savedAt) : '';
  // Batch24 QC1: the banner says when a proof screenshot rides the
  // draft (boolean flag only — the image itself is in the separate
  // device proof key, never in this record).
  const proofText = (fields.proofAttached || fields.splitProofAttached)
    ? t('qc_draft_proof_attached') : '';
  let detail = '';
  if (validAmount) {
    const total = amount + (validSplit ? splitAmount : 0);
    const amountText = validSplit
      ? `${formatPKR(total)} (${formatPKR(amount)} + ${formatPKR(splitAmount)})`
      : formatPKR(total);
    detail = time ? t('qc_draft_detail', null, { amount: amountText, time }) : amountText;
  } else {
    detail = time ? t('qc_draft_detail_time', null, { time }) : '';
  }
  if (proofText) detail = detail ? `${detail} · ${proofText}` : proofText;
  if (!context) return detail;
  const payable = Number(context.payableTotal);
  const total = quickCollectDraftTotalAmount(draft);
  const parts = detail ? [detail] : [];
  if (Number.isFinite(payable) && payable >= 0 && total > 0) {
    parts.push(qcText('qc_draft_payable_line',
      'Draft {draft} · Payable today {payable}',
      { draft: formatPKR(total), payable: formatPKR(payable) }));
  }
  for (const warning of quickCollectDraftPayableWarnings(draft, context)) {
    if (warning === 'over-payable') {
      parts.push(qcText('qc_draft_warn_over_payable',
        "Warning: the draft is more than today's payable — check before saving."));
    } else if (warning === 'no-dues') {
      parts.push(qcText('qc_draft_warn_no_dues',
        'Warning: no dues are payable today — check before saving.'));
    } else if (warning === 'other-month') {
      parts.push(qcText('qc_draft_warn_other_month',
        'Warning: the draft is for {month}, today is for {todayMonth} — check before saving.',
        { month: String(fields.month ?? ''), todayMonth: String(context.targetMonth ?? '') }));
    } else if (warning === 'stale-date') {
      parts.push(qcText('qc_draft_warn_stale_date',
        'Warning: the draft date is {date}, today is {today} — check the date before saving.',
        { date: String(fields.date ?? ''), today: String(context.todayDate ?? '') }));
    }
  }
  return parts.join(' · ');
}

// Batch29 QC1/QC2 pure: the one-screen draft banner line — rich
// drafts say Save opens the full form for review, plain one-screen
// drafts say the draft is on this device; both name amount, method,
// last-edited time and proof (via the detail line) and carry the
// Batch29 QC4 payable comparison when today's figures are given.
export function quickCollectOneScreenDraftBannerText(draft, context = null) {
  if (!draft || !draft.customerId) return '';
  const head = quickCollectDraftIsRich(draft)
    ? qcText('qc_draft_rich_banner',
      'Unsaved detailed draft found — Save will open it in the full form for review.')
    : qcText('qc_draft_one_screen_banner',
      'Unsaved one-screen draft on this device.');
  const method = String(draft.fields?.method ?? '').trim();
  const detail = quickCollectDraftDetail(draft, context);
  return [head, method, detail].filter(Boolean).join(' · ');
}

// Plan 632: read the remembered operator — '' when nothing was ever
// saved, or when the operator cleared the field and saved (a cleared
// save is a deliberate clear). Storage issues read as no operator.
export function readLastCollector() {
  try {
    const raw = localStorage.getItem(QUICK_COLLECT_LAST_COLLECTOR_KEY);
    return typeof raw === 'string' ? raw : '';
  } catch {
    return '';
  }
}

// Plan 632: remember the operator from a QC save — the CLEANED name
// (trimmed, newlines stripped, ≤100 chars, via normalizeCollectionNote
// — the same cleaning the payment validator applies), never raw
// input, and EMPTY included, so clearing the field and saving clears
// the memory. Called from the QC submits only: executeQuickCollection
// is also called from the profile form and Field Mode, which carry no
// collector field, so a write there would wipe the memory on every
// field-mode collect. Storage issues are ignored, like the method key.
export function rememberLastCollector(value) {
  const cleaned = normalizeCollectionNote({ collectedBy: value })?.collectedBy ?? '';
  try {
    localStorage.setItem(QUICK_COLLECT_LAST_COLLECTOR_KEY, cleaned);
  } catch {
    // Ignore storage issues
  }
}

// ------------------------------------------------------ Payment proof image --
// Owner feature (2026-10-29): a payment can carry ONE proof screenshot —
// the wallet receipt image the customer sent, attached by the operator at
// save time and kept on the payment record (payment.screenshot). The
// ledger lives in localStorage under the storage-safety quota guard
// (SAVE_SIZE_WARN_BYTES = 4 MB), so a raw 1-4 MB phone screenshot must
// NEVER be stored as picked: every proof is downscaled + recompressed
// here first, and the stored data URL is capped at
// PAYMENT_PROOF_MAX_DATA_URL_LENGTH characters (~200 KB — small enough
// that many proofs fit before the guard warns, and comfortably inside
// the 350,000-char outer sanitize ceiling validatePayment applies to
// records that arrived by any path). The ladder tries the full 1024 px
// size first, steps JPEG quality down, then the dimension down, until
// the data URL fits; if nothing fits it refuses with a 'proof-too-large'
// coded error and nothing is stored. Receipt PNGs are generated, never
// stored — this is the only image the ledger keeps.
export const PAYMENT_PROOF_MAX_DIMENSION = 1024;
export const PAYMENT_PROOF_MAX_DATA_URL_LENGTH = 200_000;
export const PAYMENT_PROOF_DIMENSION_STEPS = [1024, 832, 640, 512];
export const PAYMENT_PROOF_QUALITY_STEPS = [0.82, 0.7, 0.58, 0.46, 0.34];

/** Pure: fit (width, height) inside maxDimension on the longest side; never upscales. */
export function planPaymentProofSize(width, height, maxDimension = PAYMENT_PROOF_MAX_DIMENSION) {
  const w = Number(width);
  const h = Number(height);
  const max = Number(maxDimension);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || !Number.isFinite(max) || max <= 0) return null;
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** Pure: the stored-proof shape rule — an image data URL within the storage cap. */
export function isPaymentProofDataUrl(value, maxLength = PAYMENT_PROOF_MAX_DATA_URL_LENGTH) {
  return typeof value === 'string' && value.startsWith('data:image/') && value.length <= maxLength;
}

function proofTooLargeError() {
  const error = new Error('Payment proof image could not be shrunk enough to store safely.');
  error.code = 'proof-too-large';
  return error;
}

// Browser defaults for the compression pipeline, behind injectable deps
// so the ladder itself is unit-testable in Node with fakes (no DOM).
async function decodeProofImageDefault(source) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(source); } catch { /* fall through to <img> decode */ }
  }
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    return img;
  } finally { URL.revokeObjectURL(url); }
}
function drawProofCanvasDefault(image, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(image, 0, 0, width, height);
  return canvas;
}
function encodeProofJpegDefault(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error('Could not encode payment proof image.')); return; }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read payment proof image.'));
      reader.readAsDataURL(blob);
    }, 'image/jpeg', quality);
  });
}

/**
 * Downscale + recompress a picked image into a storable proof data URL
 * (the cap ladder above). Resolves with a string accepted by
 * isPaymentProofDataUrl; rejects with a 'proof-too-large' coded error
 * when even the smallest ladder step cannot fit the cap.
 */
export async function compressPaymentProofImage(source, deps = {}) {
  const decodeImage = deps.decodeImage ?? decodeProofImageDefault;
  const drawCanvas = deps.drawCanvas ?? drawProofCanvasDefault;
  const encodeJpeg = deps.encodeJpeg ?? encodeProofJpegDefault;
  const image = await decodeImage(source);
  const srcWidth = Number(image?.width ?? image?.naturalWidth);
  const srcHeight = Number(image?.height ?? image?.naturalHeight);
  try {
    for (const maxDimension of PAYMENT_PROOF_DIMENSION_STEPS) {
      const plan = planPaymentProofSize(srcWidth, srcHeight, maxDimension);
      if (!plan) break;
      const canvas = drawCanvas(image, plan.width, plan.height);
      for (const quality of PAYMENT_PROOF_QUALITY_STEPS) {
        const dataUrl = await encodeJpeg(canvas, quality);
        if (isPaymentProofDataUrl(dataUrl)) return dataUrl;
      }
    }
  } finally {
    if (typeof image?.close === 'function') { try { image.close(); } catch { /* already released */ } }
  }
  throw proofTooLargeError();
}

/**
 * Returns current date formatted as YYYY-MM-DD in Pakistan Standard Time (PKT).
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getPakistanLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * Formats a stored YYYY-MM-DD receipt date as DD/MM/YYYY for the
 * Quick Collect surfaces (success card, WhatsApp draft + history,
 * PNG receipt, Bluetooth slip) — the operator reads day-first.
 * A value that is not a valid calendar date is returned unchanged
 * ('' stays '', '2026-02-30' stays '2026-02-30'), never reformatted
 * or blanked; the validation is the same UTC round-trip
 * validCalendarDate (profile-ui.js) and validStoredDate (receipt.js)
 * use. Display only: the stored date itself stays YYYY-MM-DD.
 * @param {string} value
 * @returns {string}
 */
export function formatQcReceiptDate(value) {
  const date = String(value ?? '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const [, year, month, day] = match.map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return date;
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/**
 * Helper to escape HTML characters in strings for safe rendering.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

/**
 * Sharafat 10: a customer record is damaged when the picker cannot
 * trust it — no usable name, no usable customer number, or a payment
 * with no date / no id. Any of those throws inside the picker loop
 * (`name.toLowerCase`, the payment date/id sort) or silently
 * scrambles the order (a missing number makes the number sort `NaN`).
 * A record without an `id` is NOT damaged: the engine only reads it
 * as a lookup key, never as a sort key. A bill with no month is NOT
 * covered here — the bill-month sort (:421 in the pool loop, :617 in
 * getCustomerPaymentDefaults) is the same crash class but out of
 * scope for this PR, flagged in the PR body, not silently fixed.
 * Parent decision (2026-11-13): damaged records are SKIPPED from the
 * picker pool, never sorted last, never thrown.
 *
 * @param {Object} customer
 * @returns {boolean}
 */
function isDamagedPickerCustomer(customer) {
  if (!customer || typeof customer !== 'object') return true;
  if (typeof customer.name !== 'string' || !customer.name.trim()) return true;
  const n = customer.customerNumber;
  if (n === null || n === undefined || String(n).trim() === '' || !Number.isFinite(Number(n))) return true;
  // Only the payments are inspected: a payment without a date or id
  // throws the payment sort in the loop and in the allocation engine.
  // Bills are deliberately NOT inspected for a missing month — that
  // sort (:421) is out of scope for this PR (see the PR body).
  const bills = Array.isArray(customer.bills) ? customer.bills : [];
  for (const bill of bills) {
    // Batch17 QC: a bill with a missing/malformed month crashed
    // the allocation sort despite the damaged guard — it is
    // damaged too, skipped with the counted note like the rest.
    // Batch31 QC: slash/dot/Urdu-digit mahina ('2026/12',
    // '2026.12', '۲۰۲۶-۱۲') wahi December hai jo allocation
    // gintaa hai — damaged nahi. Namumkin mahina (2026/13,
    // 2026-00, kachra) canonical null hai, damaged barqarar.
    if (bill && typeof bill === 'object' && !canonicalBillMonth(bill.month)) return true;
    for (const payment of bill?.payments ?? []) {
      if (!payment || typeof payment !== 'object') return true;
      if (typeof payment.date !== 'string' || !payment.date.trim()) return true;
      if (payment.id === null || payment.id === undefined || String(payment.id).trim() === '') return true;
    }
  }
  return false;
}


// Batch7 QC speed: stable healthy-state identity. A fresh
// {...state, customers} subset every render defeated both the
// scorer memo (owner-insights WeakMap by state identity) and the
// allocations single-slot memo, so every keystroke recomputed
// both. Cache by state identity + ledger version + customers
// reference; when nobody is damaged the healthy state IS the
// state itself, sharing memos with Due/Field/Owner renders.
const healthyPickerCache = new WeakMap();
export function healthyPickerState(state) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.customers)) {
    return { healthyState: state, skippedDamaged: 0 };
  }
  const version = getLedgerVersion();
  // Cheap mutation fingerprint: in-place edits (a payment pushed
  // without persist) must not serve a stale memo — the old fresh
  // subset identity recomputed allocations every render.
  let fingerprint = state.customers.length;
  for (const customer of state.customers) {
    const bills = Array.isArray(customer?.bills) ? customer.bills : [];
    fingerprint += bills.length * 1000003;
    for (const bill of bills) {
      fingerprint += (Number(bill?.dueAmount) || 0);
      const payments = Array.isArray(bill?.payments) ? bill.payments : [];
      fingerprint += payments.length * 1009;
      for (const payment of payments) fingerprint += Number(payment?.amount) || 0;
    }
  }
  const hit = healthyPickerCache.get(state);
  if (hit && hit.version === version && hit.customersRef === state.customers && hit.fingerprint === fingerprint) return hit.entry;
  const healthyCustomers = state.customers.filter((c) => !isDamagedPickerCustomer(c));
  const skippedDamaged = state.customers.filter((c) => !isArchivedCustomer(c) && isDamagedPickerCustomer(c)).length;
  // Fingerprint moved since the cached entry (in-place edit): a
  // fresh wrapper identity evicts the allocations/scorer memos.
  const mutated = Boolean(hit && hit.fingerprint !== fingerprint);
  const healthyState = healthyCustomers.length === state.customers.length && !mutated
    ? state
    : { ...state, customers: healthyCustomers };
  const entry = { healthyState, skippedDamaged };
  healthyPickerCache.set(state, { version, customersRef: state.customers, fingerprint, entry });
  return entry;
}


// Batch15 QC: one charges snapshot for the picker pool — pending
// ticket charges aggregated in one pass (canonical id match) plus
// each customer's pending boost charges, keyed by exact customer
// id: Map id -> {ticketCents, boostCents, arrearsCents,
// currentCents, oldestChargeDate}. Parity note: this mirrors
// owner-ui.js recoveryChargesByCustomer (Batch14 Due) exactly —
// same canon-id folding, same current-month split — because
// importing owner-ui here would risk a module cycle (owner-ui
// reaches profile-ui / pucho-box); the leaf totals helpers
// (complaint-tickets / speed-addon) are already imported above.
// Damaged records read as zero, never throw.
export function quickCollectChargesByCustomer(state, tickets = null, referenceDate = new Date()) {
  const currentMonth = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).slice(0, 7)
    : String(referenceDate ?? '').slice(0, 7);
  let ticketTotals = new Map();
  try { ticketTotals = pendingTicketChargeTotalsByCustomer(tickets ?? loadTickets(), currentMonth); } catch {}
  const canon = value => String(value ?? '').replace(/\u0640/g, '').trim().toLowerCase().replace(/\s*-\s*/g, '-').replace(/\s+/g, '-').replace(/(^|-)0+(?=\d)/g, '$1');
  const map = new Map();
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object' || customer.id === undefined || customer.id === null) continue;
    const ticket = ticketTotals.get(canon(customer.id)) ?? { ticketCents: 0, arrearsCents: 0, currentCents: 0, oldestChargeDate: '' };
    let boost = { boostCents: 0, arrearsCents: 0, currentCents: 0, oldestChargeDate: '' };
    try { boost = pendingAddonChargeTotals(customer, currentMonth); } catch {}
    if (ticket.ticketCents + boost.boostCents <= 0) continue;
    const dates = [ticket.oldestChargeDate, boost.oldestChargeDate].filter(Boolean).sort();
    map.set(customer.id, {
      ticketCents: ticket.ticketCents, boostCents: boost.boostCents,
      arrearsCents: ticket.arrearsCents + boost.arrearsCents,
      currentCents: ticket.currentCents + boost.currentCents,
      oldestChargeDate: dates[0] ?? null,
    });
  }
  return map;
}

// Batch15 QC: a charges-map entry normalized defensively — damaged
// values (NaN/string/negative) read as zero, never throw. Mirrors
// owner-insights normalizeChargesEntry.
function normalizePoolChargesEntry(entry) {
  const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
  if (!entry || typeof entry !== 'object') return { ticketCents: 0, boostCents: 0, chargesCents: 0 };
  const ticketCents = num(entry.ticketCents), boostCents = num(entry.boostCents);
  return { ticketCents, boostCents, chargesCents: ticketCents + boostCents };
}

/**
 * Retrieves unarchived customers formatted for quick field collection.
 * Sorted with largest dues first for fast field recovery.
 *
 * @param {Object} state - Billing state
 * @param {string} [query=''] - Search term (matches name, number, phone, area, mohalla)
 * @param {('all-dues'|'high-dues'|'all'|'paid')} [filterType='all-dues']
 * @param {Date} [referenceDate=new Date()]
 * @returns {Array<Object>}
 */
export function getPendingCollectionCustomers(state, query = '', filterType = 'all-dues', referenceDate = new Date(), chargesByCustomerId = null) {
  if (!state || !Array.isArray(state.customers)) return [];
  // Sharafat 10: damaged records are skipped BEFORE the allocation
  // engine runs — the engine sorts payments by date/id with no guard,
  // so a dateless payment throws inside calculatePaymentAllocations
  // before this loop ever runs. Allocations are per-customer (keyed
  // by customer id, with a per-customer credit pool), so excluding
  // damaged customers cannot change a healthy customer's figures.
  // The loop below iterates the same healthy list, so its own
  // payment date/id sort and the name search can never see a damaged
  // record either. (A bill with no month still throws in the engine
  // and in the loop's month sort — that sort is out of scope for
  // this PR, flagged in the PR body, not silently fixed.)
  const { healthyState } = healthyPickerState(state);
  const healthyCustomers = healthyState.customers;
  const allocations = calculatePaymentAllocations(healthyState);
  const currentMonth = monthsForHistory(referenceDate)[0];
  const normalizedQuery = String(query ?? '').normalize('NFKC').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xF)).trim().toLowerCase();

  const list = [];
  // Batch3 QC: exact-match rank per customer for a typed query —
  // exact #ID first, exact phone next, name-prefix next, the rest
  // after; dues order inside each group (sort below). Empty query
  // never ranks, so the old order is untouched.
  const qcRankById = new Map();
  for (const customer of healthyCustomers) {
    if (isArchivedCustomer(customer)) continue;

    let totalDuesCents = 0;
    // QC DUE-badge emoji (user, 2026-11-21): the gross billed amount of
    // the OPEN bills only — the denominator the DUE badge ratios
    // totalDues against. A settled month never dilutes it.
    let totalBilledCents = 0;
    let earliestUnpaidMonth = null;
    let currentMonthBalanceCents = 0;
    // Batch27 QC1: due-now ek qaida har satah — a future bill (next
    // month already generated) is NOT today's collection: it stays
    // out of the picker total, the earliest month, the DUE-badge
    // denominator and the Paid pool, exactly as the form defaults
    // already kept it out of payable/suggested. It rides the entry
    // as its own named figure, collectable only on the advance tick.
    // Dec 2,000 + Jan 2,000 + baqaya 500 lists as 2,500, like the form.
    let futureBillCents = 0;
    const futureBills = [];
    // Batch31 QC: pool canonical mahinon par hai, har mahina
    // ek dafa — slash+canonical duplicate ek hi due gintaa hai,
    // bilkul allocation summary jaisa.
    const monthBills = dedupedCustomerMonthBills(customer)
      .sort((a, b) => a.month.localeCompare(b.month));
    const bills = monthBills.map(({ bill }) => bill);

    for (const { bill, month: billMonth } of monthBills) {
      const summary = allocations.forMonth(customer.id, billMonth);
      const balance = summary?.balanceDueCents;
      if (typeof balance === 'number' && balance > 0) {
        if (billMonth > currentMonth) {
          futureBillCents += balance;
          futureBills.push({ month: billMonth, balanceCents: balance, balance: balance / 100 });
        } else {
          totalDuesCents += balance;
          totalBilledCents += summary?.billAmountCents ?? 0;
          if (!earliestUnpaidMonth) {
            earliestUnpaidMonth = billMonth;
          }
        }
      }
      if (billMonth === currentMonth && typeof balance === 'number') {
        currentMonthBalanceCents = balance;
      }
    }

    // December-paid bug (2026-12-16): the current month bill missing
    // or unpriced (price-schedule gap) is a real due at the known
    // price, not a settled month — it joins totalDues so the customer
    // leaves the Paid pool and enters the dues pool until the bill is
    // generated/priced and paid. Genuine advance covering it nets to
    // 0 in the helper and stays Paid.
    const missingCurrent = missingCurrentMonthBillDue(customer, currentMonth, allocations);
    const missingCurrentCents = missingCurrent?.amountCents ?? 0;
    if (missingCurrentCents > 0) {
      totalDuesCents += missingCurrentCents;
      totalBilledCents += Math.round(missingCurrent.price * 100);
      if (!earliestUnpaidMonth) earliestUnpaidMonth = currentMonth;
      currentMonthBalanceCents = missingCurrentCents;
    }
    const targetMonth = earliestUnpaidMonth || currentMonth;
    const targetSummary = allocations.forMonth(customer.id, targetMonth);
    const targetDueCents = targetSummary?.balanceDueCents ?? 0;

    let lastMethod = 'Cash';
    let lastPaidBy = '';
    // Batch17 QC: voided / bad-date / zero-amount rows never
    // choose the remembered method or payer (method-memory rule).
    const allPayments = (Array.isArray(customer.bills) ? customer.bills : [])
      .filter(b => b && typeof b === 'object' && canonicalBillMonth(b.month))
      .flatMap(b => b.payments ?? [])
      .filter(p => p && !isVoidedPayment(p) && /^\d{4}-\d{2}-\d{2}$/.test(p.date ?? '') && Number(p.amount) > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    if (allPayments.length > 0) {
      const lastP = allPayments[allPayments.length - 1];
      if (lastP.method && PAYMENT_METHODS.includes(lastP.method)) {
        lastMethod = lastP.method;
      }
      if (lastP.paidBy) {
        lastPaidBy = lastP.paidBy;
      }
    }

    // Owner feature (2026-10-29): the entry's total dues are the SHARED
    // total — engine bill dues plus unpaid manual baqaya — so the
    // picker, Field Mode and Bulk Collect all show (and collect) the
    // baqaya with the bills. The bill-only figure stays on the entry
    // for surfaces that split the two.
    const manualBaqayaDueCents = manualBaqayaOutstandingCents(customer);
    // Batch15 QC: when the caller hands a charges map, pending
    // ticket/boost charges join the shared total — the same figure
    // the collect form's payable already adds — so a charges-only
    // customer lists in all-dues/high, leaves Paid, and counts in
    // mohalla/allCollected. No map (Field/Bulk/badge callers) keeps
    // the old bill+baqaya total byte-identical. A FREE connection
    // never owes, so charges never bring it back into the pool;
    // archived customers already left above.
    const poolCharges = chargesByCustomerId && typeof chargesByCustomerId.get === 'function' && !isFreeConnectionCustomer(customer)
      ? normalizePoolChargesEntry(chargesByCustomerId.get(customer.id))
      : { ticketCents: 0, boostCents: 0, chargesCents: 0 };
    const totalDues = Math.max(0, (totalDuesCents + manualBaqayaDueCents + poolCharges.chargesCents) / 100);
    const targetDue = Math.max(0, targetDueCents / 100);

    // Apply filter criteria
    if (filterType === 'all-dues' && totalDues <= 0) continue;
    // QC Modal Fix: the High filter threshold is the shared
    // QC2_HIGH_DUES_MIN_RUPEES — the card's "High balance" tag
    // reads the same constant, so the two can never drift apart.
    if (filterType === 'high-dues' && totalDues < QC2_HIGH_DUES_MIN_RUPEES) continue;
    // Sharafat 9: the Paid view is only customers with at least one
    // bill who are settled in full. A never-billed customer (no bill
    // at all) was never "paid up" — listing them as paid hid the fact
    // that they were never billed. A free connection is excluded too:
    // it never owes anything, so it is never paid up either, even if
    // it carries settled bills from before it went free. (QC-12 made
    // Paid the complement of the pending pool, so Paid and Unpaid
    // partitioned the whole list; that no longer holds — a
    // never-billed customer is in neither pool, and stays visible
    // under All.)
    if (filterType === 'paid' && totalDues > 0) continue;
    if (filterType === 'paid' && bills.length === 0) continue;
    if (filterType === 'paid' && isFreeConnectionCustomer(customer)) continue;

    // Apply search query
    if (normalizedQuery) {
      const numStr = String(customer.customerNumber ?? '');
      // Chief 2026-12-26: Quick Collect search parity with Customers —
      // father/reference, guarantor and search aliases match too, and a
      // phone typed with dashes/spaces/+92 matches by digits alone.
      const queryDigits = normalizePhoneDigits(normalizedQuery);
      const aliasFields = [customer.fatherOrReferenceName, customer.landlordOrGuarantorName,
        ...(Array.isArray(customer.searchAliases) ? customer.searchAliases : [])];
      // Batch4 QC: Urdu-script name + multi-word free text through
      // the shared Customers matcher (word order free, Urdu variant
      // folding) — "ali bani" and the Urdu name find the customer.
      // Batch5 QC: Urdu digits fold to ASCII, +92/0092 phone forms
      // match the stored local number, phonetic spelling (Wasim for
      // Waseem) matches, and a mixed name+digits query needs BOTH
      // parts — "ali 7081" no longer lists every 7081 phone.
      const qcFields = [customer.name, customer.nameUrdu, ...aliasFields,
        customer.area, customer.mohalla, customer.address];
      const qcTokens = normalizedQuery.split(/\s+/).filter(Boolean);
      const qcDigitTokens = qcTokens.filter((tok) => /^[+#()\d-]+$/.test(tok) && normalizePhoneDigits(tok).length >= 1);
      const qcLetterTokens = qcTokens.filter((tok) => !qcDigitTokens.includes(tok));
      // Batch21 QC5: alternate + landlord/guarantor phones match
      // too (match-only, never displayed) — the number the family
      // actually calls from finds the customer.
      const qcPhoneFields = [customer.phone, customer.whatsappPhone,
        customer.alternatePhone, customer.landlordPhone];
      const qcPhoneMatch = (digits) => digits.length >= 3
        && qcPhoneFields.some((v) => phoneDigitsMatch(v, digits));
      const qcTextMatch = (text) => searchFieldsMatchQuery(qcFields, text)
        || (text.replace(/\s/g, '').length >= 4 && fuzzyCustomerNameMatches(customer, text));
      // Batch10 QC: canonical #ID — "#0102" and "# 102" name
      // customer 102 exactly, same as "#102" (Urdu digits already
      // fold into normalizedQuery above).
      const canonicalIdQuery = /^#?\s*0*(\d+)$/.exec(normalizedQuery);
      const canonicalExactId = !!canonicalIdQuery && numStr === canonicalIdQuery[1];
      const match = canonicalExactId || ((qcDigitTokens.length && qcLetterTokens.length && qcDigitTokens.map((tok) => normalizePhoneDigits(tok)).join('').length >= 3)
        ? qcTextMatch(qcLetterTokens.join(' ')) && qcPhoneMatch(qcDigitTokens.map((tok) => normalizePhoneDigits(tok)).join(''))
        : qcTextMatch(normalizedQuery) ||
          numStr.includes(normalizedQuery) ||
          `#${numStr}`.includes(normalizedQuery) ||
          qcPhoneMatch(queryDigits));
      if (!match) continue;
      const queryDigitsExact = queryDigits;
      const exactId = canonicalExactId;
      const exactPhone = queryDigitsExact.length >= 3 && qcPhoneFields
        .some(v => normalizePhoneDigits(v) === queryDigitsExact || phoneDigitsMatch(v, queryDigitsExact) && normalizePhoneDigits(v).length === queryDigitsExact.length);
      const namePrefix = customer.name.toLowerCase().startsWith(normalizedQuery)
        || String(customer.nameUrdu ?? '').startsWith(normalizedQuery);
      qcRankById.set(customer.id, exactId ? 0 : exactPhone ? 1 : namePrefix ? 2 : 3);
    }

    list.push({
      id: customer.id,
      customerNumber: customer.customerNumber,
      name: customer.name,
      nameUrdu: customer.nameUrdu || '',
      phone: customer.phone || customer.whatsappPhone || '',
      // Batch 9 combobox parity (match-only, never displayed):
      whatsappPhone: customer.whatsappPhone || '',
      // Batch21 QC5: match-only for the combobox, never displayed.
      alternatePhone: customer.alternatePhone || '',
      landlordPhone: customer.landlordPhone || '',
      fatherOrReferenceName: customer.fatherOrReferenceName || '',
      landlordOrGuarantorName: customer.landlordOrGuarantorName || '',
      searchAliases: Array.isArray(customer.searchAliases) ? customer.searchAliases : [],
      area: customer.mohalla || customer.area || 'Unassigned',
      mohalla: customer.mohalla || '',
      address: customer.address || '',
      serviceStatus: serviceStatusBucket(customer),
      totalDues,
      billReminders: customer.billReminders,
      packageReminders: customer.packageReminders,
      packageReminderMonths: customer.packageReminderMonths,
      // QC DUE-badge emoji: the open-bills total, in rupees like the
      // other entry figures — the badge's denominator. Missing on
      // hand-built fixtures; the renderer falls back to ⏰ then.
      totalBilled: totalBilledCents / 100,
      billDues: Math.max(0, totalDuesCents / 100),
      manualBaqayaDue: manualBaqayaDueCents / 100,
      // Batch27 QC1: the future bill as its own named figure — never
      // inside totalDues above; the advance tick is its only route.
      dueNowCents: Math.round(totalDues * 100),
      futureBillCents,
      futureBill: futureBillCents / 100,
      futureBills,
      futureMonth: futureBills[0]?.month ?? null,
      // Batch15 QC: charges split in rupees, present only when the
      // caller supplied a charges map (no-map entries unchanged).
      ...(chargesByCustomerId && typeof chargesByCustomerId.get === 'function'
        ? { ticketChargesDue: poolCharges.ticketCents / 100, boostChargesDue: poolCharges.boostCents / 100, chargesDue: poolCharges.chargesCents / 100 }
        : {}),
      targetMonth,
      targetDue,
      currentMonthBalance: Math.max(0, currentMonthBalanceCents / 100),
      lastPaymentMethod: lastMethod,
      lastPaidBy,
      billsCount: bills.length,
      // QC-2: the oldest unpaid bill month, for the oldest-first sort
      // toggle. Null when no bill has a balance (e.g. baqaya-only) —
      // those entries sort last under the oldest-first order.
      earliestUnpaidMonth,
      // QC-3: the proposed customer card fields — the monthly package
      // figure, the tel: link for the recorded phone, and the maps URL
      // for the recorded GPS pin. Nulls stay null: the renderers show
      // the em dash / disabled state, never a guessed value.
      ...qc3CardActions(customer, BILL_PACKAGES),
    });
  }

  // Sort: highest total dues first, then customer number ascending.
  // Batch3 QC: with a typed query the exact-match rank leads and
  // dues order decides inside each rank group; an empty query keeps
  // the old order exactly.
  list.sort((a, b) => {
    if (normalizedQuery) {
      const rankDiff = (qcRankById.get(a.id) ?? 3) - (qcRankById.get(b.id) ?? 3);
      if (rankDiff !== 0) return rankDiff;
    }
    if (b.totalDues !== a.totalDues) {
      return b.totalDues - a.totalDues;
    }
    return a.customerNumber - b.customerNumber;
  });

  return list;
}

/** Sharafat 9: non-archived customers with no bill at all — the
 * customers the Paid view now excludes, counted so the view can say
 * how many it is hiding instead of silently dropping them. A free
 * connection counts here too: it is never billed, so it has no bill.
 *
 * @param {Object} state
 * @returns {number}
 */
export function countNeverBilledCustomers(state) {
  return (state?.customers ?? []).filter((c) => !isArchivedCustomer(c) && (c.bills ?? []).length === 0).length;
}

/** Sharafat 9: the sentence the Paid view shows about the
 * never-billed customers it excludes — empty when there are none,
 * so the view renders exactly as before.
 *
 * @param {number} count
 * @returns {string}
 */
function neverBilledNoteText(count) {
  const n = Number(count) || 0;
  if (n <= 0) return '';
  return n === 1
    ? '1 customer has never been billed — not shown as paid-up.'
    : `${n} customers have never been billed — they are not shown as paid-up.`;
}

/** Sharafat 10: non-archived customers the picker skips as damaged
 * (see isDamagedPickerCustomer) — counted so the picker can say how
 * many it is hiding instead of silently dropping them. An archived
 * damaged record is not counted: archiving already hides it, and the
 * count is about records the operator would otherwise expect to see.
 *
 * @param {Object} state
 * @returns {number}
 */
export function countSkippedDamagedCustomers(state) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.customers)) return 0;
  return healthyPickerState(state).skippedDamaged;
}

/** Sharafat 10: the sentence the picker shows about the damaged
 * records it skips — empty when there are none, so the picker renders
 * exactly as before.
 *
 * @param {number} count
 * @returns {string}
 */
function skippedDamagedNoteText(count) {
  const n = Number(count) || 0;
  if (n <= 0) return '';
  return n === 1
    ? '1 damaged customer record was skipped — it is not shown in this list.'
    : `${n} damaged customer records were skipped — they are not shown in this list.`;
}

// QC True 1-Row Tightening (item A): the QC-12 bill-status
// dropdown is deleted (the filter chips are the only status control
// now, with a 4th pill 'Paid' reaching the paid pool), so its two
// mapping helpers and the three QC_STATUS_FILTER_* constants are
// deleted with it. The picker pool itself is unchanged — setFilter
// already accepts 'paid', and the pool branches below still serve
// all four filter types.

/**
 * Computes default prefilled values for a 2-tap payment collection sheet.
 *
 * @param {Object} state
 * @param {string} customerId
 * @param {Date} [referenceDate=new Date()]
 * @returns {Object}
 */
export function getCustomerPaymentDefaults(state, customerId, referenceDate = new Date(), tickets = null) {
  if (!state || !Array.isArray(state.customers)) {
    throw new Error('State must contain customers list.');
  }
  const customer = state.customers.find(c => c.id === customerId);
  if (!customer) {
    throw new Error(`Customer ${customerId} not found.`);
  }
  if (isArchivedCustomer(customer)) {
    throw new Error('Archived customers cannot receive payments. Unarchive the customer first.');
  }

  // Batch17 QC: defaults read the healthy subset — another
  // customer's damaged record can no longer crash this form.
  const allocations = calculatePaymentAllocations(healthyPickerState(state).healthyState);
  const currentMonth = monthsForHistory(referenceDate)[0];
  // Batch31 QC: defaults bhi canonical mahinon par, har mahina
  // ek dafa — slash/dot/Urdu bill payable mein gintaa hai,
  // duplicate slash+canonical dugna nahi.
  const monthBills = dedupedCustomerMonthBills(customer)
    .sort((a, b) => a.month.localeCompare(b.month));
  const bills = monthBills.map(({ bill }) => bill);

  // Plan 376: the transaction entry pre-fill — the customer's oldest
  // open bill, its amount and its month — names the oldest bill under
  // the field. It comes from the allocation engine's own figures, so
  // the named amount is the amount still open on that bill.
  // (Plan 429 / Plan 522: the offered starting amount itself is the
  // customer's full dues, read below — the pre-fill is the reference,
  // not the amount.)
  let prefill = oldestOpenBillPrefill(customer, allocations);
  let earliestUnpaidMonth = prefill ? prefill.month : null;
  let targetDue = prefill ? prefill.amount : 0;

  let totalDuesCents = 0;
  let currentMonthBalanceCents = 0;
  // Batch26 Due (QC file mein chhoti tabdeeli, integrator nishan):
  // aglay mahinay ka bill aaj ki wasooli nahi hai — future bills
  // totalDues/suggested/payable se bahar, alag named hisa jo
  // sirf advance tick par wasool hota hai. Due card ka seam
  // (owner-ui recoveryCollectSeam) yehi qanoon rakhta hai.
  let futureBillCents = 0;
  const futureBills = [];
  for (const { bill, month: billMonth } of monthBills) {
    const summary = allocations.forMonth(customer.id, billMonth);
    const balance = summary?.balanceDueCents;
    if (typeof balance === 'number' && balance > 0) {
      if (billMonth > currentMonth) {
        futureBillCents += balance;
        futureBills.push({ month: billMonth, balanceCents: balance, balance: balance / 100 });
      } else {
        totalDuesCents += balance;
      }
    }
    if (billMonth === currentMonth && typeof balance === 'number') {
      currentMonthBalanceCents = balance;
    }
  }

  // Batch19 QC1: missing-current-month parity with the picker
  // (line ~684). The picker already adds missingCurrentMonthBillDue
  // to its total, but the form defaults read existing bills only —
  // so the same customer opened with Payable 0, a January-advance
  // detection and the Advance box pre-ticked for a month that was
  // simply never billed/priced. The helper is the one seam: priced
  // current bill -> null (no double count), genuine advance covering
  // the month -> amountCents 0 (stays settled/advance), paused/free/
  // archived -> null. Only a positive remainder joins the defaults.
  const missingCurrent = missingCurrentMonthBillDue(customer, currentMonth, allocations);
  const missingCurrentCents = missingCurrent?.amountCents > 0 ? missingCurrent.amountCents : 0;
  if (missingCurrentCents > 0) {
    totalDuesCents += missingCurrentCents;
    currentMonthBalanceCents = missingCurrentCents;
    if (!earliestUnpaidMonth || currentMonth < earliestUnpaidMonth) {
      earliestUnpaidMonth = currentMonth;
      targetDue = missingCurrentCents / 100;
    }
  }

  // Batch27 QC1: a future-only customer has NO due-now earliest
  // month — the prefill/earliest/target read due-now only, so the
  // form opens on the current month with the Advance box ticked
  // (totalDues 0) and the future bill named on its own line, never
  // as today's oldest due.
  if (earliestUnpaidMonth && earliestUnpaidMonth > currentMonth) {
    earliestUnpaidMonth = null;
    prefill = null;
    targetDue = 0;
  }
  const targetMonth = earliestUnpaidMonth || currentMonth;
  const totalDues = Math.max(0, totalDuesCents / 100);
  // Polish #11: the target bill's package + tax, read-only — the
  // collection screen shows the bill's own figures, so it can never
  // disagree with the bill. Null when the target bill carries no
  // package snapshot / no tax.
  const targetBill = monthBills.find(({ month }) => month === targetMonth)?.bill ?? null;
  const targetBillSalesTaxCents = salesTaxCentsOfBill(targetBill);
  const targetBillSnapshot = validateBillPackageSnapshot(targetBill?.packageSnapshot);
  const targetBillPackage = targetBillSnapshot ? { label: targetBillSnapshot.label, price: targetBillSnapshot.nominalPrice } : null;

  // Plan 429: the amount defaults to the customer's FULL current dues
  // — every open bill plus unpaid manual baqaya, the same shared total
  // the picker shows — filled in as soon as the customer is chosen.
  // The oldest-bill pre-fill still names its bill under the field; it
  // is no longer the amount. A customer with no dues defaults to
  // nothing: the default is null and the field starts blank.
  // (The baqaya figure is read here, before the charge lines below,
  // because the default needs it; the payable total still adds it in
  // below, exactly as before.)
  const manualBaqayaPendingCents = manualBaqayaOutstandingCents(customer);
  // Batch31 QC: suggested canonical payable se banta hai neechay
  // (duesAmountDefault sirf dash mahina parhta hai, slash bill
  // par suggested 0 reh jata tha jabke payable 2,000 tha).
  const duesDefault = duesAmountDefault(customer, allocations, manualBaqayaPendingCents);
  // Batch19 QC1: the suggested amount carries the missing-current
  // remainder too (duesAmountDefault reads existing bills only), so
  // the prefill equals the picker total / payable below. Advance
  // pre-tick reads totalDues, which now includes it — a missing
  // current month is a due, never an advance.
  // Batch26 Due: duesAmountDefault har open bill gintaa hai —
  // future hisa nikaal kar suggested sirf due bills + baqaya
  // rehta hai (charges neechay payable par judtay hain).
  let suggestedAmount = Math.max(0, (duesDefault !== null ? duesDefault : 0) - futureBillCents / 100) + missingCurrentCents / 100;
  // Plan 376: a customer with no open bill offers nothing — the
  // package price is never offered as a bill figure. (The monthly
  // selling amount used to be the last fallback here; an advance for
  // a fully-paid customer is typed by the operator instead, with the
  // Advance tag still pre-ticked below.)

  // Plan 431: the remembered method — the method of the customer's last
  // payment, pre-selected on the Quick Collect screen. A customer with
  // no past payment remembers nothing: defaultMethod is null and the
  // form pre-selects nothing (Batch26 QC: the operator must pick —
  // direct-save stays hidden and submit refuses inline instead of
  // silently recording Cash). The
  // device-wide last-used fallback is gone from here — it was not
  // per-customer memory. (The save path still writes the device's
  // last-used method; the split-tender snapshot still reads it.)
  const lastMethod = rememberedPaymentMethod(customer, PAYMENT_METHODS);
  let lastPaidBy = '';
  // Sender autofill: the last payment's sender name + last 4 digits,
  // remembered exactly like the method and the payer above. SINGLE
  // last payment, no scan-back — a deliberately cleared sender saves
  // as no sender fields on that payment, and the next open must show
  // empty rather than refilling an older sender. A Cash last payment
  // likewise remembers nothing (core.js stores no sender fields for
  // cash), so the fields start blank and the operator re-types once.
  let lastSenderTitle = '';
  let lastSenderDigits = '';
  // Batch17 QC: sender/paid-by prefill reads the last USABLE
  // payment only — a voided wrong-sender row no longer refills
  // itself; a cash/cleared last usable row still blanks (no
  // scan-back past it).
  const allPayments = (Array.isArray(customer.bills) ? customer.bills : [])
    .filter(b => b && typeof b === 'object' && canonicalBillMonth(b.month))
    .flatMap(b => b.payments ?? [])
    .filter(p => p && !isVoidedPayment(p) && /^\d{4}-\d{2}-\d{2}$/.test(p.date ?? '') && Number(p.amount) > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
  if (allPayments.length > 0) {
    const lastP = allPayments[allPayments.length - 1];
    if (lastP.paidBy) {
      lastPaidBy = lastP.paidBy;
    }
    lastSenderTitle = paymentSenderTitle(lastP);
    lastSenderDigits = paymentSenderDigits(lastP);
  }

  // SISP-43: pending billed ticket charges (SISP-12) join the payable.
  // Tickets live outside the ledger state, so the caller passes the
  // current ticket list; without one the defaults stay bill-only,
  // exactly as before. When charges are pending, the 1-tap suggested
  // amount is the FULL payable (bill dues + charges) so one collection
  // settles both — the spec scenario: 3,000 bill + 500 charge = 3,500.
  const ticketChargeLines = Array.isArray(tickets) ? pendingTicketChargeLines(tickets, customerId) : [];
  const ticketChargesPendingCents = ticketChargeLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const ticketChargesPending = ticketChargesPendingCents / 100;
  // SISP-106: pending speed-boost add-on fees (logged on the customer
  // record) join the payable the same way — but only on this surface,
  // which is the charge-settling one (the caller passes the ticket
  // list); without it the defaults stay bill + ticket only, exactly as
  // before, so Field Mode / bulk collect never see boost charges.
  const addonChargeLines = Array.isArray(tickets) ? pendingAddonChargeLines(customer) : [];
  const addonChargesPendingCents = addonChargeLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const addonChargesPendingTotal = addonChargesPendingCents / 100;
  // Owner feature (2026-10-29): unpaid manual baqaya joins the payable
  // the same way — it lives on the customer record, so no caller list
  // is needed. The suggested amount covers it too, so one collection
  // settles bills + baqaya (executeQuickCollection stamps the split).
  // (The cents figure itself is read above, where the Plan 429
  // default needs it.)
  const manualBaqayaPending = manualBaqayaPendingCents / 100;
  const payableTotal = (totalDuesCents + ticketChargesPendingCents + addonChargesPendingCents + manualBaqayaPendingCents) / 100;
  if (payableTotal > 0) {
    // Due-now bills + baqaya + charges = payable hi suggested hai
    // (future bahar, missing-current andar) — picker total ke
    // barabar, slash/comma shaklon par bhi.
    suggestedAmount = payableTotal;
  }
  // Batch26 Due: sirf future bill ho to aaj kuch due nahi —
  // Advance box pehle se tick hota hai (totalDues 0 wala qanoon),
  // is liye suggested future rakam hai jo advance ke tor par
  // wasool hoti hai, aaj ke bill ke tor par kabhi nahi.
  if (payableTotal <= 0 && futureBillCents > 0) suggestedAmount = futureBillCents / 100;
  // Batch26 Due: installation baqaya Collect ke kul se ghayab
  // tha — ab alag named hisa hai, magar payable/suggested mein
  // kabhi nahi ghusta: woh bill payment nahi banta, Due card ke
  // installation editor se wasool hota hai. Collected record na
  // ho to pending andazay se nahi banta (unknown, kul se bahar).
  const installFee = Number(customer.connectionFee);
  const installCollectedRaw = customer.connectionFeeCollected;
  const installCollected = installCollectedRaw === null || installCollectedRaw === undefined || installCollectedRaw === ''
    ? null : Number(installCollectedRaw);
  const installationPendingCents = Number.isFinite(installFee) && installFee > 0
    && installCollected !== null && Number.isFinite(installCollected)
    ? Math.round(Math.max(0, installFee - installCollected) * 100) : 0;
  const installationStatus = !(Number.isFinite(installFee) && installFee > 0) ? 'not-written'
    : installCollected === null || !Number.isFinite(installCollected) ? 'unknown'
    : installationPendingCents > 0 ? 'pending' : 'clear';

  return {
    customer,
    customerId: customer.id,
    customerNumber: customer.customerNumber,
    name: customer.name,
    phone: customer.phone || '',
    // Plan 556: the receipt convention 'Not recorded' (polish #12) —
    // the sheet header and the save confirmation show the same words
    // as the printed receipt and the WhatsApp draft.
    area: customer.mohalla || customer.area || 'Not recorded',
    targetMonth,
    suggestedAmount,
    balanceDue: targetDue,
    prefill,
    targetBillSalesTaxCents,
    targetBillPackage,
    currentMonthBalance: Math.max(0, currentMonthBalanceCents / 100),
    // Batch19 QC1: additive — the missing-current remainder already
    // inside totalDues/payableTotal/suggestedAmount (0 when the
    // current bill is priced, advance-covered, paused or free).
    missingCurrentMonthCents: missingCurrentCents,
    totalDues,
    ticketChargeLines,
    ticketChargesPending,
    addonChargeLines,
    addonChargesPending: addonChargesPendingTotal,
    manualBaqayaPending,
    // Batch26 Due: due-now hisay alag named — future sirf
    // advance tick par, installation bill payment kabhi nahi.
    dueNowCents: Math.round(payableTotal * 100),
    futureBillCents,
    futureBill: futureBillCents / 100,
    futureBills,
    futureMonth: futureBills[0]?.month ?? null,
    installationPendingCents,
    installationPending: installationPendingCents / 100,
    installationStatus,

    payableTotal,
    // Chief 2026-12-28: billing-month auto-detect starting point for
    // the visible Quick Collect section. targetMonth above stays the
    // settlement month exactly as before; this only names the month
    // the money is FOR (advance target when settled, oldest due
    // otherwise) and why, so the form can show and pre-select it.
    earliestUnpaidMonth,
    detectedBillingMonth: detectBillingMonth({
      paymentDate: getPakistanLocalDate(referenceDate),
      earliestUnpaidMonth,
      hasNonBillDues: ticketChargesPending > 0 || addonChargesPendingTotal > 0 || manualBaqayaPending > 0
    }, referenceDate),
    todayDate: getPakistanLocalDate(referenceDate),
    defaultMethod: lastMethod,
    lastPaidBy,
    lastSenderTitle,
    lastSenderDigits
  };
}

// Batch19 QC4: the one amount cap every Quick Collect record path
// shares — single, split leg 1, split leg 2 and the second
// connection. Leg 2 / second connection used to bypass it (HTML max
// only, form novalidate), so a typed extra zero posted there.
export const QUICK_COLLECT_AMOUNT_CAP = 999999;

/**
 * Batch19 QC4: guard parity for one payment record — the amount cap
 * plus the large-cash approval gate (threshold PKR 10,000 standing
 * default), exactly as the single-payment submit has always applied
 * them to leg 1. Returns 'cap', 'large-cash' or null. Accounting is
 * untouched: this only refuses, it never adjusts a figure.
 */
export function quickCollectGuardError({ amount, method, approver = '', thresholdCents = LARGE_CASH_DEFAULT_THRESHOLD_CENTS } = {}) {
  const value = Number(amount);
  if (Number.isFinite(value) && value > QUICK_COLLECT_AMOUNT_CAP) return 'cap';
  if (requiresLargeCashApproval(isCashPaymentMethod(method || 'Cash'), Math.round(value * 100), thresholdCents)
    && !String(approver ?? '').trim()) return 'large-cash';
  return null;
}

// Batch30 QC pure: a one-screen Cash tender over the large-cash
// threshold with no approver recorded must land on the FORM step
// (approver field inside More Options), exactly like the digital
// TID switch — before this the submit guard toasted and focused a
// hidden approver while the operator stayed stranded on the one
// screen with no field to fill.
export function oneScreenLargeCashNeedsForm({ amount, method, approver = '', thresholdCents = LARGE_CASH_DEFAULT_THRESHOLD_CENTS } = {}) {
  return quickCollectGuardError({ amount, method, approver, thresholdCents }) === 'large-cash';
}

const strictQcDate = (value) => {
  const text = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text ? text : '';
};

/**
 * Batch19 QC2: a manually chosen next due date must be a real
 * calendar date strictly after today — the UI promises "saved with
 * this payment", so an unusable date is an inline error at submit,
 * never a silent ignore. Returns 'future' or null (not manual, or
 * a valid future date).
 */
export function manualNextDueDateError({ manual, value, today } = {}) {
  if (!manual) return null;
  const date = strictQcDate(value);
  const todayText = strictQcDate(today);
  if (!date || (todayText && date <= todayText)) return 'future';
  return null;
}

/**
 * Batch21 QC6: the remainder-waada chip base — a backdated payment
 * date must never offer waada chips in the past, so the chips count
 * from max(paymentDate, today). An unusable payment date falls back
 * to today; an unusable today keeps the payment date.
 */
export function remainderWaadaChipBaseDate(paymentDate, today) {
  const pay = strictQcDate(paymentDate);
  const now = strictQcDate(today);
  if (!pay) return now;
  if (!now) return pay;
  return pay > now ? pay : now;
}

/**
 * Batch21 QC4: the confirm-summary lines the base summary does not
 * carry — the remainder waada (date + rakam), the waived late fee
 * and the manual next due date — each line ONLY when that thing is
 * actually part of this collection, so an ordinary payment's
 * summary is byte-identical to before. Pure: figures are the
 * caller's own form reads, nothing is priced here.
 */
export function quickCollectConfirmExtraLines({ waadaDate, waadaAmount, waivedAmount, manualDueDate, proofAttached, splitProofAttached } = {}) {
  const lines = [];
  const waada = strictQcDate(waadaDate);
  const waadaAmt = Number(waadaAmount);
  if (waada && Number.isFinite(waadaAmt) && waadaAmt > 0) {
    lines.push({ label: 'Waada (baqi)', value: `PKR ${waadaAmt.toLocaleString('en-PK', { maximumFractionDigits: 2 })} by ${waada}` });
  }
  const waived = Number(waivedAmount);
  if (Number.isFinite(waived) && waived > 0) {
    lines.push({ label: 'Late fee waived', value: `PKR ${waived.toLocaleString('en-PK', { maximumFractionDigits: 2 })}` });
  }
  const due = strictQcDate(manualDueDate);
  if (due) lines.push({ label: 'Next due date (manual)', value: due });
  // Batch24 QC1/QC3: the confirm step states the attached proof —
  // leg 1 and split leg 2 separately, only while actually attached,
  // so the armed confirm key changes when a proof is added/removed.
  if (proofAttached) lines.push({ label: t('qc_confirm_proof_label'), value: t('qc_confirm_proof_attached') });
  if (splitProofAttached) lines.push({ label: t('qc_confirm_split_proof_label'), value: t('qc_confirm_proof_attached') });
  return lines;
}

/** Batch24 QC3 pure: confirm-card proof thumbnails — one thumb per
 * attached leg proof, validated data URLs only, escaped. Empty
 * string when no proof is attached (ordinary confirm unchanged). */
export function quickCollectConfirmProofHtml({ leg1Proof, leg2Proof } = {}) {
  const thumb = (proof, labelKey) => isPaymentProofDataUrl(proof)
    ? `<figure class="qc-confirm-proof-thumb"><img src="${escapeHtml(proof)}" alt="${escapeHtml(t(labelKey))}" class="qc-screenshot-thumb"><figcaption class="field-help">${escapeHtml(t(labelKey))}</figcaption></figure>`
    : '';
  const html = thumb(leg1Proof, 'qc_confirm_proof_label') + thumb(leg2Proof, 'qc_confirm_split_proof_label');
  return html ? `<div class="qc-confirm-proof-thumbs">${html}</div>` : '';
}

export function quickCollectConfirmExtraLinesHtml(lines) {
  const rows = (Array.isArray(lines) ? lines : [])
    .filter((line) => line && typeof line.label === 'string' && typeof line.value === 'string')
    .map((line) => `<dt>${escapeHtml(line.label)}</dt><dd>${escapeHtml(line.value)}</dd>`)
    .join('');
  return rows ? `<dl class="scs-summary">${rows}</dl>` : '';
}

/**
 * Batch19 QC2: apply the manual next-due override to the RESULT
 * state of a payment (single or split), so the state the caller
 * saves is the state carrying the override. Applied after
 * addPayment, which clears any older override — one cycle, the
 * same override the success-card editor writes. Not manual (or an
 * invalid date the submit already refused inline) returns the
 * state untouched.
 */
export function applyManualNextDueOverride(state, customerId, { manual, value, today } = {}) {
  if (!manual || manualNextDueDateError({ manual, value, today })) return state;
  return updateCustomerProfile(state, customerId, { nextDueDateOverride: strictQcDate(value) });
}

/**
 * Polish #13: after a package change (or its Undo) reopens the form,
 * the amount field must end up at the operator's figure, not silently
 * back at the new prefill. The reopen always re-prefills from the new
 * dues, so the caller captures the field's value and the suggested
 * amount it was holding BEFORE the reopen and asks this helper what
 * to pass to openCustomerCollectionForm:
 *  - the captured figure differs from the old suggested amount, so
 *    the operator had entered/selected it — carry it over verbatim
 *    (the operator's explicit entry always wins over a re-prefill);
 *  - it equals the old suggested amount, so the field still held the
 *    old prefill — follow the new bill instead: the current month's
 *    balance after the change (balanceDue). A typed figure that
 *    happens to equal the old prefill exactly is treated as untouched
 *    here — the package change implies the new bill, and the operator
 *    can re-type;
 *  - balanceDue is null (bill skipped — free connection or a
 *    billing-paused month, where the new price applies from the next
 *    billed month) — no override, the fresh prefill stands.
 * Pure: decides only, writes nothing. The Undo path passes balanceDue
 * null: on the restored state the fresh prefill IS the old prefill, so
 * an untouched field needs no override there.
 *
 * @param {string} capturedValue - amount field's value before the reopen
 * @param {number|null} oldSuggestedAmount - suggestedAmount before the reopen
 * @param {number|null} balanceDue - current month's balance after the change
 * @returns {{ amountOverride?: string|number }} options for openCustomerCollectionForm
 */
export function packageChangeAmountOptions(capturedValue, oldSuggestedAmount, balanceDue) {
  const capturedNumber = Number(capturedValue);
  const wasTouched = !(Number.isFinite(capturedNumber) && capturedNumber === oldSuggestedAmount);
  if (wasTouched) return { amountOverride: capturedValue };
  if (typeof balanceDue === 'number') return { amountOverride: balanceDue };
  return {};
}

/**
 * Owner feature (2026-10-29): change a customer's package from inside the
 * Quick Collect payment step — e.g. the customer was on the PKR 1,000
 * package last month and takes the PKR 2,000 package this month. The plan
 * changes from the CURRENT month onward and that month's bill is (re)made
 * at the new package in the same action, so the collector never leaves
 * the sheet and never retypes anything.
 *
 * This invents no parallel machinery — every step is an existing path:
 *  - the plan change itself goes through core updateCustomerProfile, the
 *    exact profile path: packageSpeed + monthlySellingAmount are updated,
 *    a packageHistory audit entry is appended (old/new package + rates,
 *    staff "Quick Collect") and the price schedule is written with the
 *    profile's own effective-month rule (current month when no bill
 *    exists yet, next month when one does);
 *  - a MISSING current-month bill is then created by
 *    generateMonthlyBillsThroughCurrentMonth, which prices it from that
 *    schedule — the new package;
 *  - an EXISTING current-month bill is repriced to the new package
 *    through core saveBillMonth, the profile bill editor's own write
 *    (its amountHistory records previous → new amount). Only the package
 *    portion moves: any kist already riding the bill (SISP-4) is
 *    preserved on top of the new fee. Payments already recorded stay
 *    recorded — calculatePaymentAllocations remains the single source of
 *    truth for what is now due (paid 1,000 toward a bill that becomes
 *    2,000 leaves 1,000 due; a downgrade past what was paid leaves the
 *    excess as pending credit, exactly as the engine already rules).
 *
 * Standing rules hold: a FREE connection (isFreeConnection) records the
 * plan change but NEVER gets a bill or dues from it, and a billing-paused
 * current month (SISP-8) is never billed — the new package applies from
 * the next billed month instead.
 *
 * Returns { nextState, changed, reason?, customerId, package, month,
 * bill, billRepriced, billCreated, billSkipped, balanceDue } where
 * balanceDue is the current month's balance after the change, read from
 * the allocation engine (null when the month has no priced bill).
 * Picking the package the customer is already on (same label AND same
 * fee) is a no-op: changed=false, reason 'same-package', state returned
 * untouched (same reference).
 */
export function changeCustomerPackage(state, customerId, packageId, referenceDate = new Date()) {
  const plan = billPackageById(packageId);
  if (!plan) throw new Error('Choose one of the available packages.');
  const customer = state?.customers?.find(c => c.id === customerId);
  if (!customer) throw new Error('Customer not found.');
  if (isArchivedCustomer(customer)) throw new Error('Archived customers cannot change package. Unarchive the customer first.');

  const centsOf = (value) => canonicalMoneyCents(value) ?? 0;
  const month = getPakistanLocalDate(referenceDate).slice(0, 7);
  const currentFee = customer.monthlySellingAmount;
  const currentFeeCents = currentFee === null || currentFee === undefined || currentFee === ''
    ? null
    : centsOf(currentFee);
  if ((customer.packageSpeed ?? '') === plan.label && currentFeeCents === centsOf(plan.price)) {
    return { nextState: state, changed: false, reason: 'same-package', customerId, package: plan, month };
  }

  let next = updateCustomerProfile(state, customerId, {
    packageSpeed: plan.label,
    monthlySellingAmount: plan.price,
    packageChangeStaffName: 'Quick Collect'
  }, referenceDate);

  let updated = next.customers.find(c => c.id === customerId);
  let bill = dedupedCustomerMonthBills(updated).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
  let billRepriced = false;
  let billCreated = false;
  let billSkipped = null;
  if (isFreeConnectionCustomer(updated)) {
    billSkipped = 'free-connection';
  } else if (isBillingPaused(updated, month)) {
    billSkipped = 'paused';
  }

  if (!billSkipped) {
    if (bill) {
      // Reprice the package portion only — kist already billed into this
      // month (SISP-4) is an installment obligation, not package price,
      // so it rides on top of the new fee unchanged. With no kist, the
      // package id goes along so the bill gains the package snapshot,
      // exactly as the profile bill editor records it; with kist,
      // saveBillMonth must take the explicit total (a package id would
      // make it prefer the catalogue price and drop the kist).
      const kistCents = centsOf(billKistTotal(bill));
      const targetCents = centsOf(plan.price) + kistCents;
      const alreadyPriced = bill.dueAmount !== null && bill.dueAmount !== undefined && bill.dueAmount !== ''
        && centsOf(bill.dueAmount) === targetCents;
      if (!alreadyPriced) {
        // Polish #11: a bill that already carries sales tax keeps its
        // tax on the new package — recomputed at 19.5% of the new
        // price — so the recorded tax always matches the price
        // actually billed. A bill with no tax gains none here. With
        // kist the explicit total must carry the recorded tax too,
        // because the kist branch cannot pass a package id (see above)
        // and the recorded tax is the old package's — the snapshot
        // itself stays stale in that branch, exactly as before.
        const hadTaxCents = salesTaxCentsOfBill(bill);
        const newTaxCents = hadTaxCents !== null ? salesTaxCentsForPrice(plan.price) : null;
        next = kistCents > 0
          ? saveBillMonth(next, customerId, { month, dueAmount: (targetCents + (hadTaxCents ?? 0)) / 100, status: 'pending' }, referenceDate)
          : saveBillMonth(next, customerId, { month, dueAmount: plan.price, status: 'pending', packageId: plan.id, ...(newTaxCents !== null ? { salesTaxCents: newTaxCents } : {}) }, referenceDate);
        billRepriced = true;
      }
    } else {
      next = generateMonthlyBillsThroughCurrentMonth(next, referenceDate);
      billCreated = true;
    }
    updated = next.customers.find(c => c.id === customerId);
    bill = dedupedCustomerMonthBills(updated).find(({ month: billMonth }) => billMonth === month)?.bill ?? null;
    if (billCreated && !bill) billCreated = false;
  }

  const allocations = calculatePaymentAllocations(next);
  const summary = allocations.forMonth(customerId, month);
  return {
    nextState: next,
    changed: true,
    customerId,
    package: plan,
    month,
    bill,
    billRepriced,
    billCreated,
    billSkipped,
    balanceDue: summary && typeof summary.balanceDueCents === 'number' ? summary.balanceDueCents / 100 : null
  };
}

/**
 * Executes confirmed quick collection and creates the immutable receipt record.
 *
 * @param {Object} state
 * @param {Object} fields - { customerId, month, amount, date, method, paidBy }
 * @param {Date} [referenceDate=new Date()]
 * @returns {{ nextState: Object, receipt: Object }}
 */
export function executeQuickCollection(state, {
  customerId,
  month,
  amount,
  date,
  method,
  paidBy,
  collectedBy,
  collectionPlace,
  collectionMohalla,
  urduNote,
  crossPayment,
  overpaymentChoice,
  overpaymentDuesCents,
  excessCashNote,
  excessCashDuesCents,
  largeCashApproval,
  largeCashThresholdCents,
  categoryTag,
  promiseLink,
  transactionId,
  senderTitle,
  senderDigits,
  referenceOverrideReason,
  screenshot,
  strictDigitalReference,
  enforceDigitalReference,
  tickets,
  kind,
  advanceTargetMonth,
  paidByContributorId,
  remainderWaadaDate,
  // Sharafat 64: the wada-record list the remainder waada mirrors
  // into (undefined = no mirror requested). The mirrored list travels
  // back in the result for the caller to save — never written to
  // localStorage inside this function.
  wadaRecords,
  waiveLateFee,
  // Plan 449: the connection this payment is recorded against — the
  // second connection of a two-connection customer, named on the
  // payment and its receipt so the pair of payments in one visit
  // says which connection each belongs to.
  connection,
  // Package-due fix: false skips the auto-package bill reprice —
  // the batch, group-waterfall and split-tender settlement flows
  // pass false so their partial remainders stay due. A direct
  // single collection omits it; the reprice itself is gated inside
  // autoPackageFromPayment (user decision 2026-12-04): a partial
  // payment on a priced month never moves the package or reprices
  // the bill, so its remainder stays due.
  repriceBill
}, referenceDate = new Date()) {
  if (!customerId) throw new Error('Customer ID is required.');
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    throw new Error('Enter a valid collected amount greater than zero.');
  }

  const customer = state?.customers?.find(c => c.id === customerId);
  if (!customer) {
    throw new Error(`Customer ${customerId} not found.`);
  }
  if (isArchivedCustomer(customer)) {
    throw new Error('Archived customers cannot receive payments. Unarchive the customer first.');
  }

  const pDate = date || getPakistanLocalDate(referenceDate);
  const targetMonth = month || monthsForHistory(referenceDate)[0];
  const pMethod = method || 'Cash';
  if (!PAYMENT_METHODS.includes(pMethod)) {
    throw new Error(`Choose a valid payment method from: ${PAYMENT_METHODS.join(', ')}`);
  }

  const isDigital = isDigitalPaymentMethod(pMethod);
  const cleanTxnId = String(transactionId ?? '').trim().slice(0, 64);
  const cleanReason = String(referenceOverrideReason ?? '').trim().slice(0, 100);

  if ((strictDigitalReference || enforceDigitalReference) && isDigital && !cleanTxnId && !cleanReason) {
    throw new Error('Transaction ID / last 6 digits is required for digital payments (or provide an override reason).');
  }

  // Save last used method preference to device storage
  try {
    localStorage.setItem(QUICK_COLLECT_STORAGE_KEY, pMethod);
  } catch {
    // Ignore storage issues
  }

  // SISP-43: when the caller supplies the ticket list, the part of the
  // collection that exceeds the customer's total bill dues settles
  // pending billed ticket charges — whole charges, oldest first. The
  // settled lines are stamped onto the payment itself (core keeps that
  // portion out of bill allocation), so the cash has exactly one ledger
  // record and the tickets are marked paid against it below.
  // Owner feature (2026-10-29): unpaid manual baqaya settles from the
  // SAME remainder, BEFORE ticket charges take from it — the owner's
  // model is oldest dues first, and a baqaya entry is by definition an
  // old due. FIFO date order, partial settlement of the last entry
  // reached allowed; the settled lines are stamped onto the payment
  // (payment.manualBaqayaSettlements), core keeps that portion out of
  // bill allocation, the remaining baqaya is always derived from the
  // stamps, and a void therefore restores it exactly. Advance-tagged
  // collections never settle baqaya (advance money is pre-payment
  // credit by definition).
  let preDuesCentsTotal = 0;
  let settledTicketLines = [];
  let settledBaqayaLines = [];
  let settledAddonLines = [];
  // Batch27 QC1/QC2: the waiver plan and the future-bill list are
  // settled BEFORE the baqaya/charge remainder is planned — the
  // remainder must read due-now only (future out) minus the fee the
  // waiver is about to forgive, or baqaya/charges settle short and
  // the future bill eats money that was never offered to it.
  let waiverPlan = null;
  let waiverStamp = null;
  let futureBillsPre = [];
  let excessReserveTargetMonth = '';
  // Batch23 QC1: a known-price missing current month is a priced due
  // in every figure this collection computes. The defaults already
  // add it to the payable (Batch19 QC1), but the save read existing
  // bills only: a partial 500 against a missing December priced at
  // the 1,000 selling amount settled nothing, repriced the month to
  // 500, moved the package to 500 and dropped the waada — and the
  // same 500 could settle a ticket charge as if no bill stood open.
  // Now the missing remainder joins preDues (so baqaya/ticket/addon
  // settle only from money beyond the WHOLE payable), and a
  // collection against that month first prices its bill at the
  // known price, so the partial guard, the remainder and the waada
  // all read a real priced bill. Unknown price (helper null: no
  // schedule/selling price, or no billing continuity) keeps the old
  // behaviour exactly — the entered fee is the month's fee decision.
  const currentMonthKey = monthsForHistory(referenceDate)[0];
  let missingCurrent = null;
  let pricedBaseState = state;
  {

    const preAllocations = calculatePaymentAllocations(state);
    let preDuesCents = 0;
    for (const b of (customer.bills ?? [])) {
      const s = preAllocations.forMonth(customerId, b.month);
      if (s?.balanceDueCents && s.balanceDueCents > 0) {
        // Batch27 QC1: future bills never join preDues — baqaya and
        // charges settle from the remainder exactly as if January
        // did not exist (differential: Jan ho ya na ho, baqaya
        // settlement ek jaisa), and without the advance tick the
        // future bill is never part-paid by this collection.
        if (typeof b.month === 'string' && b.month > currentMonthKey) {
          futureBillsPre.push({ month: b.month, balanceCents: s.balanceDueCents, balance: s.balanceDueCents / 100 });
        } else {
          preDuesCents += s.balanceDueCents;
        }
      }
    }
    futureBillsPre.sort((a, b) => a.month.localeCompare(b.month));
    missingCurrent = missingCurrentMonthBillDue(customer, currentMonthKey, preAllocations);
    if (missingCurrent?.amountCents > 0) preDuesCents += missingCurrent.amountCents;
    // SISP-101 + Batch27 QC2: plan the waiver HERE, before the
    // remainder — a ticked waiver forgives the outstanding fee, so
    // the baqaya/charge remainder is amount minus (due-now minus
    // forgiven fee). Nov 2,000 + Dec 2,000 + fee 200 + baqaya 500,
    // amount 4,500 with the waiver: baqaya settles its full 500,
    // never 300 with 200 stranded as credit. The gate/refusal and
    // the stamp are exactly as before; only the planning point moved.
    if (waiveLateFee) {
      if (kind === 'advance') {
        throw new Error('A late fee cannot be waived on an advance collection. Collect against the bill it settles instead.');
      }
      const waiverBill = customer.bills?.find(b => b.month === targetMonth);
      const waiverSummary = preAllocations.forMonth(customerId, targetMonth);
      waiverPlan = planLateFeeWaiver({
        bill: waiverBill,
        balanceDueCents: waiverSummary?.balanceDueCents,
        lateFeeCents: waiverSummary?.lateFeeCents,
        paymentAmountCents: Math.round(numAmount * 100)
      });
      if (!waiverPlan.eligible) throw new Error(lateFeeWaiverRefusal(waiverPlan));
      waiverStamp = waivedLateFeeStampFor(waiverBill);
      if (!waiverStamp) throw new Error('This bill has no late fee to waive.');
      preDuesCents = Math.max(0, preDuesCents - (waiverPlan.outstandingFeeCents ?? 0));
    }
    preDuesCentsTotal = preDuesCents;
    if (missingCurrent?.amountCents > 0 && kind !== 'advance' && targetMonth === currentMonthKey) {
      pricedBaseState = saveBillMonth(state, customerId, { month: currentMonthKey, dueAmount: missingCurrent.price, status: 'pending' }, referenceDate);
    }
    let remainderCents = Math.max(0, Math.round(numAmount * 100) - preDuesCents);
    if (kind !== 'advance') {
      const baqayaPlan = planManualBaqayaSettlement(customer, remainderCents);
      settledBaqayaLines = baqayaPlan.lines;
      remainderCents -= baqayaPlan.totalCents;
    }
    // Batch22 QC2: advance money is pre-payment credit by definition
    // — it never settles ticket or boost charges either (the baqaya
    // rule above). The full amount stays advance credit; the pending
    // charges still show on the receipt as pending, and an ordinary
    // collection settles them exactly as before.
    if (kind !== 'advance' && Array.isArray(tickets)) {
      settledTicketLines = planTicketChargeSettlement(tickets, customerId, remainderCents).lines;
      // SISP-106: pending boost fees settle from what the ticket plan
      // left of the remainder — whole fees, oldest first, same rule.
      const ticketSettledCents = settledTicketLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
      settledAddonLines = planAddonChargeSettlement(customer, Math.max(0, remainderCents - ticketSettledCents)).lines;
    }
    // Batch27 QC1: excess beyond due-now + baqaya + charges reaches
    // a future bill ONLY through the operator's overpayment
    // 'advance' choice (the advance tick is kind:'advance' above).
    // Without that choice the excess stays held credit: the payment
    // carries a reservation past the last generated future bill, so
    // the allocation engine holds it as unapplied credit instead of
    // part-paying January. Choosing 'advance' lets it flow forward
    // exactly as before, after baqaya/charges have taken theirs.
    if (kind !== 'advance' && futureBillsPre.length > 0) {
      const settledCents = settledBaqayaLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0)
        + settledTicketLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0)
        + settledAddonLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
      const excessCents = Math.round(numAmount * 100) - preDuesCents - settledCents;
      const choiceWord = String(
        (overpaymentChoice && typeof overpaymentChoice === 'object' ? overpaymentChoice.choice : overpaymentChoice) ?? ''
      ).trim().toLowerCase();
      if (excessCents > 0 && choiceWord !== 'advance') {
        excessReserveTargetMonth = quickCollectNextMonthKey(futureBillsPre[futureBillsPre.length - 1].month);
      }
    }

  }

  // SISP-158: the "Paid by / kis ne diya" pick resolves HERE, at record
  // time, into the { id, name } snapshot that rides the payment — so a
  // later contributor edit or removal never rewrites who paid. An id
  // that names no current contributor (or no pick at all) leaves the
  // payment untagged, attributing it to the main customer.
  const contributorStamp = contributorSnapshotFor(customer, paidByContributorId);
  // SISP-101: the 1-click late-fee waiver. The gate is planned from the
  // PRE-payment allocation summary of the target bill (the full-
  // principal rule lives in late-fee-waiver.js); a waiver that fails
  // the gate refuses the whole collection, so a ticked box can never
  // silently record an ordinary payment. The deduction lands on the
  // BILL via core's waiveLateFeeFromBill BEFORE the payment is
  // recorded: the allocation engine reads bill.lateFee, so it settles
  // this payment against the fee-free bill exactly once (and a full
  // settlement still clears the Waada promise inside addPayment, as
  // before). The payment itself carries the audit pair
  // (lateFeeWaived + waivedAmount) and the reversal stamp of the bill's
  // pre-waiver fee fields — voiding or undoing the payment restores
  // exactly that fee. An advance collection can never carry a waiver:
  // its money is tagged for a future month, not for this bill.
  // (Batch27 QC2: the plan itself is made above, before the
  // baqaya/charge remainder — see the preDues block.)
  const collectBaseState = waiverPlan
    ? waiveLateFeeFromBill(pricedBaseState, customerId, targetMonth, { reason: 'Late fee waived on full payment (Quick Collect)' }, referenceDate)
    : pricedBaseState;

  // Create immutable payment entry through core function. An explicit
  // kind:'advance' tags the collection as advance credit (the only way
  // core accepts money against an already-paid bill); anything else
  // stays an ordinary untagged payment, exactly as before.
  const beforePaymentIds = new Set((customer.bills?.find(b => b.month === targetMonth)?.payments ?? []).map(p => p.id));
  let nextState = addPayment(collectBaseState, customerId, targetMonth, {
    date: pDate,
    amount: numAmount,
    method: pMethod,
    // Batch27 QC1: an excess held back from a future bill (no
    // overpayment 'advance' choice) rides the same advance
    // reservation, targeted past the last future bill — the due-now
    // part still settles its bills first in the engine, and only
    // the excess waits as credit.
    kind: (kind === 'advance' || excessReserveTargetMonth) ? 'advance' : undefined,
    // Advance month targeting: the month the money is FOR, chosen on
    // the sheet. Only an advance collection carries it; core's
    // validatePayment sanitizes it (strict 'YYYY-MM', advance-only).
    targetMonth: kind === 'advance' ? advanceTargetMonth : (excessReserveTargetMonth || undefined),
    paidBy: paidBy ? String(paidBy).trim() : undefined,
    // Plan 379: the collection note rides the payment — who collected
    // it, where it was taken, and in which mohalla. Core's
    // validatePayment sanitizes the three fields (caps, place fold),
    // so a collection without a note stores nothing extra.
    collectedBy: collectedBy ? String(collectedBy).trim() : undefined,
    collectionPlace: normalizeCollectionPlace(collectionPlace) || undefined,
    collectionMohalla: collectionMohalla ? String(collectionMohalla).trim() : undefined,
    // Plan 449: the connection rides the payment — core's
    // validatePayment sanitizes it (one line, capped at 60), so a
    // collection without one stores nothing extra.
    connection: connection ? String(connection).trim() : undefined,
    // Plan 389: the Urdu-script note rides the payment — one optional
    // note, written in Urdu script and shown exactly as written.
    // Core's validatePayment sanitizes it (one line, capped at 200),
    // so a collection without a note stores nothing extra.
    urduNote: urduNote ? String(urduNote).trim() : undefined,
    // Plan 393: the cross-payment note rides the payment — who paid
    // for this customer's account, and their relationship in plain
    // words. Core's validatePayment sanitizes it (payer name and
    // relationship capped, payer link kept only as an id), so a
    // normal payment stores nothing extra.
    crossPayment: crossPayment ?? undefined,
    // Plan 386: the overpayment choice rides the payment — the
    // operator's explicit advance-or-credit choice for the extra
    // over the dues, recorded with the transaction. Core's
    // validatePayment enforces the amount-above-dues rule (the dues
    // ride along for that check only and are never stored), so a
    // choice on a payment that does not exceed the dues stores
    // nothing; the choice applies nothing automatically.
    overpaymentChoice: overpaymentChoice || undefined,
    overpaymentDuesCents: Number.isFinite(Number(overpaymentDuesCents)) ? Math.round(Number(overpaymentDuesCents)) : undefined,
    // Plan 395: the excess cash note rides the payment — the extra
    // over the dues and its stated purpose in plain words. Core's
    // validatePayment enforces the amount-above-dues rule (the dues
    // ride along for that check only and are never stored), so a note
    // on a payment that does not exceed the dues stores nothing; the
    // note applies nothing automatically.
    excessCashNote: excessCashNote || undefined,
    excessCashDuesCents: Number.isFinite(Number(excessCashDuesCents)) ? Math.round(Number(excessCashDuesCents)) : undefined,
    // Plan 397: the large-cash approval rides the payment — the
    // owner's initials or name that approved a cash payment above
    // the operator-set threshold. Core's validatePayment enforces
    // the threshold rule (the threshold rides along for that check
    // only and is never stored), so a payment below the threshold
    // stores nothing; the approval applies nothing by itself.
    largeCashApproval: largeCashApproval || undefined,
    largeCashThresholdCents: Number.isFinite(Number(largeCashThresholdCents)) ? Math.round(Number(largeCashThresholdCents)) : undefined,
    // Plan 398: the category tag rides the payment — the kind of
    // transaction in plain words, set at entry and used only for
    // filtering. Core's validatePayment sanitizes it (only the four
    // meaningful tags are stored), so a collection without a tag
    // stores nothing extra.
    categoryTag: categoryTag || undefined,
    // Plan 399: the promise-payment link rides the payment — the
    // promise this payment fulfils. Core's validatePayment
    // sanitizes it (a link needs a promise id and a strict date,
    // dated by the payment day), so a collection without a link
    // stores nothing extra.
    promiseLink: promiseLink || undefined,
    paidByContributor: contributorStamp ?? undefined,
    transactionId: cleanTxnId || undefined,
    // SISP-63: sender proof metadata rides alongside the TID; core's
    // validatePayment sanitizes it and keeps it for digital methods
    // only, so a cash collection never stores sender fields.
    senderTitle: senderTitle ? String(senderTitle).trim() : undefined,
    senderDigits: senderDigits ? String(senderDigits).trim() : undefined,
    referenceOverrideReason: cleanReason || undefined,
    screenshot: (typeof screenshot === 'string' && screenshot.startsWith('data:image/')) ? screenshot : undefined,
    // SISP-101: the waiver audit pair + reversal stamp (core's
    // validatePayment keeps them only as a complete, sane triple).
    ...(waiverPlan ? { lateFeeWaived: true, waivedAmount: waiverPlan.waivedAmountCents / 100, waivedLateFee: waiverStamp } : {}),
    ticketCharges: settledTicketLines.length > 0 ? settledTicketLines : undefined,
    addonCharges: settledAddonLines.length > 0 ? settledAddonLines : undefined,
    manualBaqayaSettlements: settledBaqayaLines.length > 0 ? settledBaqayaLines : undefined

  }, referenceDate);

  // Auto package follow (owner feature, 2026-10-29): when this collect
  // created-and-settled a month that was not priced yet, the fee taken
  // for the month becomes the customer's package (core decides from the
  // pre-payment state; an advance-tagged collection never moves the
  // package). A payment toward an already-priced bill moves the
  // package only when it covers the priced amount in full (user
  // decision 2026-12-04, superseding the 2026-11-12 rule) — a
  // partial payment is a partial payment: no package move, no
  // reprice, the remainder stays due. The repriceBill: false option
  // (the batch, group-waterfall and split-tender settlement flows)
  // still skips the reprice entirely.
  let autoPackage = null;
  if (kind !== 'advance') {
    const addedPayment = nextState.customers.find(c => c.id === customerId)?.bills?.find(b => b.month === targetMonth)?.payments?.find(p => !beforePaymentIds.has(p.id));
    if (addedPayment) {
      const followed = autoPackageFromPayment(pricedBaseState, nextState, customerId, targetMonth, addedPayment.id, referenceDate, { repriceBill });
      nextState = followed.nextState;
      autoPackage = followed.autoPackage;
    }
  }

  // Compute updated balance & allocations
  const newAllocations = calculatePaymentAllocations(nextState);
  const updatedCustomer = nextState.customers.find(c => c.id === customerId);
  const updatedMonthSummary = newAllocations.forMonth(customerId, targetMonth);
  const newBalanceDue = updatedMonthSummary?.balanceDueCents ? Math.max(0, updatedMonthSummary.balanceDueCents / 100) : 0;

  // Batch27 QC1: the receipt's remaining dues are due-now only —
  // a future bill still standing after this collection is its own
  // named line (futureBillCents below), never inside newTotalDues /
  // payableRemaining / isSettled / the remainder waada.
  let newTotalDuesCents = 0;
  let futureBillCentsAfter = 0;
  const futureBillsAfter = [];
  for (const b of (updatedCustomer?.bills ?? [])) {
    const s = newAllocations.forMonth(customerId, b.month);
    if (s?.balanceDueCents && s.balanceDueCents > 0) {
      if (typeof b.month === 'string' && b.month > currentMonthKey) {
        futureBillCentsAfter += s.balanceDueCents;
        futureBillsAfter.push({ month: b.month, balanceCents: s.balanceDueCents, balance: s.balanceDueCents / 100 });
      } else {
        newTotalDuesCents += s.balanceDueCents;
      }
    }
  }
  futureBillsAfter.sort((a, b) => a.month.localeCompare(b.month));
  // Batch23 QC1: a missing current month that still stands after
  // this collection (collected against another month, or an advance
  // that only partly covers it) is still owed — it joins the total
  // dues so payableRemaining, the waada amount and isSettled never
  // read settled while December is unpaid. A materialized priced
  // bill makes the helper return null, so nothing double-counts.
  // Sirf woh missing mahina jo collection se PEHLE maloom qeemat par
  // payable mein khara tha. Package-follow is collection mein nayi
  // qeemat set kar de to October ka bill receipt par invent nahi
  // hota (polish11 pin: operator ne woh bill dekha hi nahi tha);
  // maloom qeemat barh jaye to bhi pehle wali had rehti hai.
  const missingAfterCents = missingCurrent?.amountCents > 0
    ? Math.min(missingCurrent.amountCents,
        missingCurrentMonthBillDue(updatedCustomer, currentMonthKey, newAllocations)?.amountCents ?? 0)
    : 0;
  const newTotalDues = Math.max(0, (newTotalDuesCents + missingAfterCents) / 100);

  // Resolve receipt identifier
  const targetBill = updatedCustomer?.bills?.find(b => b.month === targetMonth);
  const newPayment = targetBill?.payments?.[targetBill.payments.length - 1];
  const paymentId = newPayment?.id || `qc-${Date.now()}`;
  const receiptNumber = `RCPT-${customer.customerNumber}-${targetMonth.replace('-', '')}-${String(targetBill?.payments?.length || 1).padStart(2, '0')}`;

  // SISP-43: mark the settled tickets paid against this payment (the
  // caller persists nextTickets) and recompute the overall payable —
  // bill dues plus any ticket charges still pending afterwards.
  let nextTickets;
  let ticketChargesPendingAfter = 0;
  if (Array.isArray(tickets)) {
    if (settledTicketLines.length > 0) {
      nextTickets = settleTicketCharges(tickets, settledTicketLines, paymentId, referenceDate);
    }
    ticketChargesPendingAfter = billedTicketChargesPending(nextTickets ?? tickets, customerId);
  }
  const ticketChargesTotal = settledTicketLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0) / 100;

  // SISP-106: mark the settled boosts paid against this payment. The
  // boost log rides the customer record, so the settlement lands in
  // nextState itself (no side store to persist) and the pending-after
  // figure is read back off the settled customer.
  let addonChargesPendingAfter = 0;
  if (Array.isArray(tickets)) {
    if (settledAddonLines.length > 0) {
      const settledCustomer = settleAddonCharges(updatedCustomer, settledAddonLines, paymentId, pDate);
      nextState = { ...nextState, customers: nextState.customers.map(c => (c.id === customerId ? settledCustomer : c)) };
    }
    const pendingCustomer = nextState.customers.find(c => c.id === customerId) ?? updatedCustomer;
    addonChargesPendingAfter = pendingCustomer ? addonChargesPending(pendingCustomer) : 0;
  }
  const addonChargesTotal = settledAddonLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0) / 100;
  const manualBaqayaSettledTotal = settledBaqayaLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0) / 100;
  const manualBaqayaPendingAfter = manualBaqayaOutstandingCents(updatedCustomer) / 100;
  const payableRemaining = Math.round((newTotalDues + ticketChargesPendingAfter + addonChargesPendingAfter + manualBaqayaPendingAfter) * 100) / 100;


  // SISP-116: the derived advance credit THIS collection generated —
  // the "khula paisa" kept when the tendered notes exceeded the dues.
  // Read from the allocation engine's own ledger row for this payment
  // (unappliedCreditCents — the exact figure advanceBalanceCents sums
  // and Field Mode shows as waiting credit). It is never stamped on
  // the payment record, so a manually typed overpayment reports the
  // identical figure, the Khata Doctor agrees by construction, and
  // voiding the payment removes the credit exactly. Advance-tagged
  // collections and SISP-61 prepays report 0: their credit is already
  // labelled by their own flows (a prepay's leftover also carries its
  // discount coverage, printed by its own receipt lines).
  let advanceCreditGenerated = 0;
  if (kind !== 'advance' && newPayment && !prepayTermsOf(newPayment)) {
    const ledger = newAllocations.byPaymentId.get(paymentId);
    if (ledger && !ledger.billUnpriced) {
      advanceCreditGenerated = looseChangeCreditCents(ledger) / 100;
    }
  }

  // SISP-126: Remainder Waada. When the caller passes a chip date AND this
  // collection still leaves a payable remainder, the promise for the rest
  // is written HERE — inside the same nextState the caller persists with
  // the payment — through the real SISP-3 setter (setCustomerWaada), with
  // promiseAmount = the engine's own payable remainder. The payment
  // carries a remainderWaada stamp (plus the promise it replaced, for the
  // void/undo restore paths), mirroring SISP-34's clearedWaada stamp. If
  // anything above threw, no state was saved at all, so a waada can never
  // exist without its payment; with no chip date (or nothing left due)
  // nothing is written — the promise is strictly opt-in per chip tap.
  let remainderWaada = null;
  // Sharafat 64: the mirrored wada-record list travels back in the
  // result for the caller to save (never written to localStorage
  // here). null when no remainder waada was stamped.
  let wadaRecordsOut = null;
  let wadaMirrorStatus = null;
  // Batch21 QC6: a waada date in the past (backdated payment, stale
  // draft chip) is never written as a live promise — the payment
  // records, the waada is ignored, and the receipt carries the
  // reason so the operator is told, never left guessing. Same for
  // a malformed date the caller actually supplied.
  const waadaToday = getPakistanLocalDate(referenceDate);
  const rawWaadaDate = typeof remainderWaadaDate === 'string' ? remainderWaadaDate.trim() : '';
  const cleanRemainderWaadaDate = rawWaadaDate && isValidWaadaDate(rawWaadaDate) && rawWaadaDate >= waadaToday
    ? rawWaadaDate
    : null;
  const remainderWaadaIgnored = rawWaadaDate && !cleanRemainderWaadaDate
    ? {
      promiseDate: rawWaadaDate,
      reason: isValidWaadaDate(rawWaadaDate) ? 'past-date' : 'invalid-date',
      message: isValidWaadaDate(rawWaadaDate)
        ? `Waada date ${rawWaadaDate} is in the past, so no waada was set.`
        : `Waada date ${rawWaadaDate} is not a valid date, so no waada was set.`
    }
    : null;
  if (cleanRemainderWaadaDate && payableRemaining > 0 && newPayment) {
    const custNow = nextState.customers.find(c => c.id === customerId);
    if (custNow) {
      const previousWaada = (typeof custNow.promiseDate === 'string' && custNow.promiseDate.trim() !== '')
        ? {
          promiseDate: custNow.promiseDate,
          promiseAmount: custNow.promiseAmount ?? null,
          promiseNote: custNow.promiseNote ?? ''
        }
        : null;
      const stamp = {
        promiseDate: cleanRemainderWaadaDate,
        promiseAmount: payableRemaining,
        ...(previousWaada ? { previousWaada } : {})
      };
      let waadaed = setCustomerWaada(custNow, {
        promiseDate: cleanRemainderWaadaDate,
        promiseAmount: payableRemaining,
        promiseNote: REMAINDER_WAADA_NOTE
      });
      waadaed = {
        ...waadaed,
        bills: (waadaed.bills ?? []).map(b => b.month !== targetMonth ? b : {
          ...b,
          payments: (b.payments ?? []).map(p => p.id === paymentId ? { ...p, remainderWaada: stamp } : p)
        })
      };
      nextState = { ...nextState, customers: nextState.customers.map(c => c.id === customerId ? waadaed : c) };
      remainderWaada = { promiseDate: cleanRemainderWaadaDate, promiseAmount: payableRemaining };
      // Sharafat 64: mirror the remainder waada into the wada-record
      // store through the single writer — but only when the caller
      // supplied the list; without it there is nothing to mirror into
      // and the live promise above is all that is written.
      if (wadaRecords !== undefined) {
        const written = setLiveWaada(waadaed, wadaRecords, { promiseDate: cleanRemainderWaadaDate, promiseAmount: payableRemaining, promiseNote: REMAINDER_WAADA_NOTE });
        wadaRecordsOut = written.records;
        wadaMirrorStatus = written.mirrorStatus;
      }
    }
  }

  // SISP-128: "Last 3 Payments" mini-history for the WhatsApp draft —
  // derived from the PRE-payment customer record, so every payment on it
  // is by construction before the one just recorded (the new payment is
  // never inside its own history block). Derived display data only.
  const previousPayments = buildReceiptPaymentHistory(customer);

  const receipt = {
    success: true,
    paymentId,
    receiptNumber,
    // QC receipt numbering: the payment's global sequence number —
    // the number the card, the WhatsApp draft and the finder show.
    // Null for legacy receipts recorded before the feature (the card
    // falls back to the stored number in that case, never blank).
    receiptSequence: newPayment?.receiptSequence ?? null,
    previousPayments,
    customerId: customer.id,
    customerNumber: customer.customerNumber,
    customerName: customer.name,
    phone: customer.phone || '',
    // Polish 4: the receipt shows the profile area — the mohalla first,
    // the legacy area field only as a fallback — so an area saved from
    // the success screen shows here on the next collection too.
    // Plan 556: the fallback is the receipt convention 'Not recorded'
    // (polish #12), so the QC WhatsApp draft agrees with the printed
    // receipt instead of printing 'Unassigned'.
    area: customer.mohalla || customer.area || 'Not recorded',
    month: targetMonth,
    // Chief 2026-12-28: display billing month — advance with zero
    // baqaya is the target month's bill; month above stays the
    // origin bill month for correction/lookup.
    billingMonth: (kind === 'advance' && advanceTargetMonth && preDuesCentsTotal === 0) ? advanceTargetMonth : targetMonth,
    advanceTargetMonth: kind === 'advance' ? (advanceTargetMonth || '') : '',
    date: pDate,
    amount: numAmount,
    method: pMethod,
    paidBy: paidBy ? String(paidBy).trim() : '',
    paidByContributor: contributorStamp,
    // Batch28 QC4: the approver stamp read back off the STORED
    // payment, so the receipt editor pre-fills exactly what core
    // kept (null on a payment that needed no approval).
    largeCashApproval: newPayment?.largeCashApproval ?? null,
    transactionId: cleanTxnId,
    // SISP-63: read back from the STORED payment so the receipt shows
    // exactly what validatePayment kept (sanitized, digital-only).
    senderTitle: newPayment?.senderTitle || '',
    // Plan 449: read back from the STORED payment the same way, so
    // the second connection's receipt names its connection — the
    // pair of receipts in one visit says which connection each
    // belongs to. An ordinary payment carries none and reads ''.
    connection: newPayment?.connection || '',
    senderDigits: newPayment?.senderDigits || '',
    senderLabel: paymentSenderLabel(newPayment),
    referenceOverrideReason: cleanReason,
    screenshot: (typeof screenshot === 'string' && screenshot.startsWith('data:image/')) ? screenshot : '',
    isDigital,
    newBalanceDue,
    newTotalDues,
    // Batch27 QC1: the future bill still standing, named on its own
    // — outside every remaining/settled figure above and below.
    futureBillCents: futureBillCentsAfter,
    futureBill: futureBillCentsAfter / 100,
    futureBills: futureBillsAfter,
    futureMonth: futureBillsAfter[0]?.month ?? null,
    // Polish #11: the sales tax recorded on the target month's bill,
    // in integer cents (null when untaxed) — the WhatsApp draft and
    // the share-draft match check read it from here.
    salesTaxCents: salesTaxCentsOfBill(targetBill),
    // Plan 575 (D6(a)): the bill-level figures the Bluetooth slip
    // prints — read off the target bill / stored payment, the same
    // sources buildPaymentReceipt uses (receipt.js:203, :219, :227,
    // :424–432). Positive-or-zero, so a damaged bill reads as no row
    // instead of a wrong figure; prepay mirrors receipt.js exactly
    // (null when the payment carries no prepay terms).
    lateFee: Number(targetBill?.lateFee) > 0 ? Number(targetBill.lateFee) : 0,
    depositOffsetAmount: Number(targetBill?.depositOffsetAmount) > 0 ? Number(targetBill.depositOffsetAmount) : 0,
    creditTransferInAmount: Number(targetBill?.creditTransferInAmount) > 0 ? Number(targetBill.creditTransferInAmount) : 0,
    prepay: (() => {
      const terms = prepayTermsOf(newPayment);
      if (!terms) return null;
      return {
        months: terms.months,
        gross: terms.gross,
        rate: terms.rate,
        startMonth: terms.startMonth,
        discount: Number(newPayment?.discount) > 0 ? Number(newPayment.discount) : 0,
        cashPaid: Number(newPayment?.amount) > 0 ? Number(newPayment.amount) : 0
      };
    })(),
    ticketCharges: settledTicketLines,
    ticketChargesTotal,
    ticketChargesPending: ticketChargesPendingAfter,
    addonCharges: settledAddonLines,
    addonChargesTotal,
    addonChargesPending: addonChargesPendingAfter,
    payableRemaining,
    remainderWaada,
    remainderWaadaIgnored,
    advanceCreditGenerated,
    isSettled: newTotalDues <= 0 && ticketChargesPendingAfter <= 0 && addonChargesPendingAfter <= 0,
    // SISP-101: the late fee this collection waived (false / 0 on every
    // ordinary collection, so its receipts render exactly as before).
    lateFeeWaived: waiverPlan !== null,
    waivedAmount: waiverPlan ? waiverPlan.waivedAmountCents / 100 : 0,
    manualBaqayaSettlements: settledBaqayaLines,
    manualBaqayaSettledTotal,
    manualBaqayaPending: manualBaqayaPendingAfter,
    payableRemaining,
    isSettled: newTotalDues <= 0 && ticketChargesPendingAfter <= 0 && addonChargesPendingAfter <= 0 && manualBaqayaPendingAfter <= 0,

    packageAutoSet: autoPackage,
    // Plan 5 (Plan 1-100): delivery tracking only — the receipt's
    // money fields above are untouched by this entry.
    delivery: createReceiptDelivery({ receiptRef: receiptNumber, paymentId, channel: 'whatsapp' }),
    collectedAt: new Date().toISOString()
  };

  // Persist quick collection audit log. Batch22 QC1: the proof
  // screenshot (a data URL up to ~200 KB) never rides the audit copy
  // — 100 receipts with screenshots bloated the very storage whose
  // quota failure this batch guards against. Nothing reads the
  // screenshot back from the audit log; the payment record keeps it.
  try {
    const audits = JSON.parse(localStorage.getItem(QUICK_COLLECT_AUDIT_KEY) || '[]');
    audits.unshift({ ...receipt, screenshot: '' });
    localStorage.setItem(QUICK_COLLECT_AUDIT_KEY, JSON.stringify(audits.slice(0, 100)));
  } catch {
    // Ignore storage issues
  }

  return { nextState, receipt, nextTickets, wadaRecords: wadaRecordsOut, wadaMirrorStatus };
}

/**
 * SISP-126: the one-line remainder-waada receipt text —
 * "Baqi Rs. X • Waada: YYYY-MM-DD" — or null when the receipt carries no
 * remainder waada. Accepts either an executeQuickCollection receipt
 * (receipt.remainderWaada) or a stored payment (payment.remainderWaada
 * stamp); the stamp is always read through the validating reader, so a
 * receipt without a real waada stays byte-identical (null here).
 */
export function formatRemainderWaadaLine(source) {
  const stamp = remainderWaadaOf({ remainderWaada: source?.remainderWaada });
  if (!stamp) return null;
  return `Baqi Rs. ${formatReceiptMoneyFigure(stamp.promiseAmount)} • Waada: ${stamp.promiseDate}`;
}

/**
/**
 * Builds the WhatsApp payment receipt draft. Default (no saved
 * preference) is the bilingual (Urdu & English) draft, byte-identical
 * to the pre-SISP-91 text. SISP-91: when the customer carries a saved
 * receipt language (preferredReceiptLang — callers pass it via
 * options.lang or receipt.receiptLang), the draft renders in that one
 * language instead: Urdu script, Roman Urdu, or English only. The
 * saved preference wins over the UI language.
 *
 * @param {Object} receipt
 * @param {Object} [options]
 * @param {string} [options.lang] - 'urdu' | 'roman' | 'english'
 * @returns {{ text: string, url: string }}
 */
const QC_RECEIPT_TEXT = Object.freeze({
  bilingual: {
    title: 'PAYMENT RECEIPT / ادائیگی کی رسید',
    receiptNo: 'Receipt No', date: 'Date', customer: 'Customer', phone: 'Phone', area: 'Area',
    billingMonth: 'Billing Month', amountReceived: 'Amount Received',
    ticketCharge: (ticketId) => `Murammat / Material Charge (${ticketId})`,
    baqaya: (entryId) => `Manual Baqaya / دستی بقایا (${entryId})`,
    // Plan 563: the tax, boost and package-updated lines respect the
    // receipt language like the ticket/baqaya lines beside them — the
    // bilingual entries keep the exact literals the drafts printed
    // before, so the no-preference draft is byte-identical.
    salesTax: 'Sales tax / سیلز ٹیکس (19.5%)',
    boost: (boostId) => `Speed Boost / سپیڈ بوسٹ (${boostId})`,
    packageUpdated: 'Package updated / پیکیج اپڈیٹ',
    method: 'Payment Method', txnId: 'Transaction ID / Ref', sender: 'Sender / بھیجنے والا',
    refNote: 'Ref Note', paidBy: 'Paid By', remaining: 'Remaining Balance', status: 'Status',
    statusPaid: 'مکمل ادا شدہ (PAID IN FULL)', statusPartial: 'جزوی ادائیگی (PARTIAL)',
    nextDue: 'Next due date / اگلی آخری تاریخ',
    thanks: 'Shukriya! ❤ Thank you for your prompt payment.',
    ops: 'Shahdara NOC & Field Billing Operations'
  },
  urdu: {
    title: 'ادائیگی کی رسید',
    receiptNo: 'رسید نمبر', date: 'تاریخ', customer: 'صارف', phone: 'فون', area: 'علاقہ',
    billingMonth: 'بل کا مہینہ', amountReceived: 'موصولہ رقم',
    ticketCharge: (ticketId) => `مرمت / سامان چارج (${ticketId})`,
    baqaya: (entryId) => `دستی بقایا (${entryId})`,
    // Plan 563: Urdu-script forms of the tax, boost and
    // package-updated lines (the app's own Urdu words, as on the
    // bilingual literals and the PNG advance pair).
    salesTax: 'سیلز ٹیکس (19.5%)',
    boost: (boostId) => `سپیڈ بوسٹ (${boostId})`,
    packageUpdated: 'پیکیج اپڈیٹ',
    method: 'طریقہ ادائیگی', txnId: 'ٹرانزیکشن نمبر', sender: 'بھیجنے والا',
    refNote: 'حوالہ نوٹ', paidBy: 'ادا کنندہ', remaining: 'باقی بقایا', status: 'کیفیت',
    statusPaid: 'مکمل ادا شدہ', statusPartial: 'جزوی ادائیگی',
    nextDue: 'اگلی آخری تاریخ',
    thanks: 'شکریہ! ❤ بروقت ادائیگی کا شکریہ۔',
    ops: 'شاہدرہ این او سی و فیلڈ بلنگ آپریشنز'
  },
  roman: {
    title: 'ADAIGI KI RASEED',
    receiptNo: 'Raseed No', date: 'Tareekh', customer: 'Customer', phone: 'Phone', area: 'Ilaqa',
    billingMonth: 'Bill ka maheena', amountReceived: 'Wasool shuda raqam',
    ticketCharge: (ticketId) => `Murammat / Material Charge (${ticketId})`,
    baqaya: (entryId) => `Manual Baqaya (${entryId})`,
    // Plan 563: Roman-Urdu forms of the tax, boost and
    // package-updated lines — the loanwords the Roman entries already
    // use for these concepts (cf. 'Manual Baqaya').
    salesTax: 'Sales tax (19.5%)',
    boost: (boostId) => `Speed Boost (${boostId})`,
    packageUpdated: 'Package updated',
    method: 'Adaigi ka tareeqa', txnId: 'Transaction ID / Ref', sender: 'Sender',
    refNote: 'Ref Note', paidBy: 'Ada karne wala', remaining: 'Baqi baqaya', status: 'Status',
    statusPaid: 'Mukammal ada shuda (PAID IN FULL)', statusPartial: 'Juzwi adaigi (PARTIAL)',
    nextDue: 'Next due date',
    thanks: 'Shukriya! ❤ Waqt par adaigi ka shukriya.',
    ops: 'Shahdara NOC & Field Billing Operations'
  },
  english: {
    title: 'PAYMENT RECEIPT',
    receiptNo: 'Receipt No', date: 'Date', customer: 'Customer', phone: 'Phone', area: 'Area',
    billingMonth: 'Billing Month', amountReceived: 'Amount Received',
    ticketCharge: (ticketId) => `Repair / Material Charge (${ticketId})`,
    baqaya: (entryId) => `Manual Balance (${entryId})`,
    // Plan 563: English forms of the tax, boost and package-updated
    // lines — the bilingual literal with its Urdu half dropped.
    salesTax: 'Sales tax (19.5%)',
    boost: (boostId) => `Speed Boost (${boostId})`,
    packageUpdated: 'Package updated',
    method: 'Payment Method', txnId: 'Transaction ID / Ref', sender: 'Sender',
    refNote: 'Ref Note', paidBy: 'Paid By', remaining: 'Remaining Balance', status: 'Status',
    statusPaid: 'PAID IN FULL', statusPartial: 'PARTIAL',
    nextDue: 'Next due date',
    thanks: 'Shukriya! ❤ Thank you for your prompt payment.',
    ops: 'Shahdara NOC & Field Billing Operations'
  }
});

// Plan 564: the history-row date check, mirroring the profile draft's
// validCalendarDate (profile-ui.js) — a YYYY-MM-DD shape whose day
// really exists (2026-02-30 fails the UTC round-trip). The QC history
// block applies the profile draft's validation, not a looser one.
const validQcHistoryDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export function formatQuickCollectWhatsAppReceipt(receipt, options = {}) {
  const { whatsappPhone = '' } = options;
  const amountStr = formatReceiptMoneyFigure(receipt.amount);
  const remainingPayable = firstFiniteRemainingPayable(receipt);
  const balanceStr = formatReceiptMoneyFigure(remainingPayable);
  const L = QC_RECEIPT_TEXT[sanitizeReceiptLang(options.lang ?? receipt?.receiptLang)] ?? QC_RECEIPT_TEXT.bilingual;
  const statusText = (remainingPayable <= 0) ? L.statusPaid : L.statusPartial;
  // SISP-43: settled ticket charges print as their own receipt lines.
  const ticketChargeLines = (Array.isArray(receipt.ticketCharges) ? receipt.ticketCharges : [])
    .map(line => `🔧 *${L.ticketCharge(line.ticketId)}:* PKR ${formatReceiptMoneyFigure(line.amount)}`);
  // SISP-106: settled boost fees print as their own receipt lines too.
  // Plan 563: the label comes from the dictionary, like the ticket and
  // baqaya lines beside it — the bilingual entry is the exact literal
  // this line printed before.
  const addonChargeLines = (Array.isArray(receipt.addonCharges) ? receipt.addonCharges : [])
    .map(line => `⚡ *${L.boost(line.boostId)}:* PKR ${formatReceiptMoneyFigure(line.amount)}`);
  // Owner feature (2026-10-29): manual baqaya settled by this payment
  // prints as its own receipt lines too (bilingual, like the charges).
  const baqayaLines = (Array.isArray(receipt.manualBaqayaSettlements) ? receipt.manualBaqayaSettlements : [])
    .map(line => `🧾 *${L.baqaya(line.entryId)}:* PKR ${formatReceiptMoneyFigure(line.amount)}`);
  // Polish #11: the sales tax recorded on the bill, printed as its
  // own line like the ticket / boost / baqaya lines. An untaxed
  // receipt shows no line, never PKR 0. Plan 563: the label comes
  // from the dictionary — the bilingual entry is the exact literal
  // this line printed before.
  const salesTaxLines = (Number(receipt.salesTaxCents) > 0)
    ? [`🧾 *${L.salesTax}:* PKR ${formatReceiptMoneyFigure(receipt.salesTaxCents / 100)}`]
    : [];
  // Polish #11: the package this payment just moved the profile to
  // (the follow note), when it fired. Plan 563: the label comes from
  // the dictionary, like the tax line above.
  const autoPackage = receipt?.packageAutoSet;
  const autoPackageLines = (autoPackage && typeof autoPackage === 'object' && Number.isFinite(Number(autoPackage.fee)) && Number(autoPackage.fee) > 0)
    ? [`📦 *${L.packageUpdated}:* ${typeof autoPackage.packageLabel === 'string' && autoPackage.packageLabel.trim() !== '' ? `${autoPackage.packageLabel.trim()} — ` : ''}PKR ${formatReceiptMoneyFigure(autoPackage.fee)}`]
    : [];

  // SISP-126: the remainder waada line, only when one was set with this payment.
  const remainderWaadaLine = formatRemainderWaadaLine(receipt);
  // SISP-128: "Last 3 Payments" mini-history — body content above the
  // thank-you lines; absent/empty = the draft is exactly as before.
  // Plan 564: rows are validated exactly like the profile draft's
  // (profile-ui.js) — a valid calendar date and a finite amount — and
  // capped at 3, so a malformed row never reaches the customer.
  const historyLines = (Array.isArray(receipt.previousPayments) ? receipt.previousPayments : [])
    .filter((row) => row && typeof row === 'object' && validQcHistoryDate(row.date) && Number.isFinite(Number(row.amount)))
    .slice(0, 3)
    .map((row) => `• ${[formatQcReceiptDate(row.date), `PKR ${formatReceiptMoneyFigure(row.amount)}`, row.method, historyRowLabel(row)].filter(Boolean).join(' · ')}`);
  const historyBlock = historyLines.length
    ? [`📜 *${t('rcpt_hist_heading', 'en')} / ${t('rcpt_hist_heading', 'ur')}:*`, ...historyLines, ``]
    : [];

  const lines = [
    `*SHAHDARA FIBER NETWORK & ISP BILLING*`,
    `━━━━━━━━━━━━━━━━━━━━━━━━`,
    `*${L.title}*`,
    ``,
    `🧾 *${L.receiptNo}:* ${formatReceiptDisplayNumber(receipt)}`,
    `📅 *${L.date}:* ${formatQcReceiptDate(receipt.date)}`,
    // Chief 2027-01-01 tartib: next due date directly under today's
    // date, Sender directly under the customer name. The next-due
    // line prints only when a real valid date is threaded on the
    // receipt — never a guessed date.
    validQcHistoryDate(receipt.nextDueDate) ? `⏳ *${L.nextDue}:* ${formatQcReceiptDate(receipt.nextDueDate)}` : null,
    `👤 *${L.customer}:* ${receipt.customerName} (#${receipt.customerNumber})`,
    receipt.senderLabel ? `👤 *${L.sender}:* ${receipt.senderLabel}` : null,
    receipt.phone ? `📱 *${L.phone}:* ${receipt.phone}` : null,
    `📍 *${L.area}:* ${receipt.area}`,
    `🗓️ *${L.billingMonth}:* ${receipt.billingMonth || receipt.month}`,
    ``,
    `💵 *${L.amountReceived}:* PKR ${amountStr}`,
    ...(Number(receipt.advanceCreditGenerated) > 0 ? [`🪙 *Change Kept as Advance Credit / بقایا ایڈوانس کریڈٹ:* PKR ${formatReceiptMoneyFigure(receipt.advanceCreditGenerated)}`] : []),
    ...(Number(receipt.waivedAmount) > 0 ? [`🎟️ *${t('lfw_whatsapp', null, { amount: `PKR ${formatReceiptMoneyFigure(receipt.waivedAmount)}` })}*`] : []),
    ...ticketChargeLines,
    ...addonChargeLines,
    ...baqayaLines,
    ...salesTaxLines,
    ...autoPackageLines,
    `💳 *${L.method}:* ${receipt.method}`,
    receipt.transactionId ? `🔢 *${L.txnId}:* ${receipt.transactionId}` : null,
    receipt.referenceOverrideReason ? `📝 *${L.refNote}:* ${receipt.referenceOverrideReason}` : null,
    receipt.paidBy ? `✍️ *${L.paidBy}:* ${receipt.paidBy}` : null,

    ``,
    // Receipt final polish (2026-12-09, user decision): the Remaining
    // Balance line prints ONLY when a balance is due — a settled
    // receipt shows no 'PKR 0' line (the ✓ Bill Settled status above
    // already states zero balance). Same rule as the sales-tax line
    // above and the success card — never PKR 0.
    remainingPayable > 0 ? `⚖️ *${L.remaining}:* PKR ${balanceStr}` : null,
    // Batch27 QC1: the future bill is named on its own line, never
    // folded into the remaining balance above.
    Number(receipt.futureBill) > 0 ? `📅 *${t('qc_head_future_bill', null, { month: receipt.futureMonth ? monthLabel(receipt.futureMonth) : '', amount: `PKR ${formatReceiptMoneyFigure(receipt.futureBill)}` })}*` : null,
    remainderWaadaLine ? `🤝 *${remainderWaadaLine}*` : null,
    `📌 *${L.status}:* ${statusText}`,
    ``,
    ...historyBlock,
    L.thanks,
    L.ops,
    formatDigitalPaymentReceiptNote(getDigitalPaymentsSettings()) ? `ℹ️ ${formatDigitalPaymentReceiptNote(getDigitalPaymentsSettings())}` : null,
    // Receipt polish 7: the terms phrase + support line ride every
    // WhatsApp receipt draft, ahead of the owner-configured footer
    // so the footer still closes the draft verbatim.
    '',
    receiptTermsNoteText(),
    // SISP-96: owner-configured receipt footer (ONE builder in
    // receipt-footer-studio.js), verbatim above the closing divider.
    // Empty string when unconfigured -> filtered out, draft unchanged.
    buildReceiptFooterText(getReceiptFooter()) || null,
    `━━━━━━━━━━━━━━━━━━━━━━━━`
  ];

  const text = lines.filter(Boolean).join('\n');
  // SISP-118: the draft URL targets the customer's WhatsApp number when
  // the caller resolved one; the receipt's recorded phone stays the
  // display/record number (the printed "Phone:" line above is unchanged).
  const wa = formatWhatsAppUrl(whatsappPhone || receipt.phone, text);
  return { text, url: wa.url || '', validPhone: wa.validPhone, formattedPhone: wa.formattedPhone };
}

/**
 * Generates an image Blob for the payment receipt using offscreen canvas.
 * Falls back to null if Canvas is not supported.
 *
 * @param {Object} receipt
 * @returns {Promise<Blob|null>}
 */
// Plan 576 (D5(a)): truncate a canvas string to a pixel budget with an
// ellipsis — one line, existing y-coords kept (wrapping the name has no
// free slot: a second line at y≈197 collides with the account line at
// y=202). The measure is guarded: the 565/566 fake canvas has no
// measureText, so an unguarded call crashes the existing image tests
// (T8); the fallback estimates from the font size in force (the
// png-receipt.js:332 precedent). Binary search on the prefix length —
// measureText is monotonic in the prefix, so the longest fitting prefix
// is found exactly. A string truncated without '…' would be a silent
// cut, not a clamp.
function clampCanvasText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (maxWidth <= 0) return '';
  const fontSize = (() => {
    const m = /(\d+(?:\.\d+)?)px/.exec(ctx && typeof ctx.font === 'string' ? ctx.font : '');
    return m ? Number(m[1]) : 14;
  })();
  const widthOf = (t) => (ctx && typeof ctx.measureText === 'function')
    ? ctx.measureText(t).width
    : t.length * fontSize * 0.55;
  if (widthOf(str) <= maxWidth) return str;
  const ellipsis = '…';
  if (widthOf(ellipsis) >= maxWidth) return ellipsis;
  let lo = 0;
  let hi = str.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (widthOf(str.slice(0, mid) + ellipsis) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return str.slice(0, lo) + ellipsis;
}

// Width of a string in the font in force, with the clampCanvasText
// fallback when measureText is absent (the 565/566 fakes have none).
function measureCanvasText(ctx, text) {
  const str = String(text ?? '');
  if (ctx && typeof ctx.measureText === 'function') return ctx.measureText(str).width;
  const m = /(\d+(?:\.\d+)?)px/.exec(ctx && typeof ctx.font === 'string' ? ctx.font : '');
  const size = m ? Number(m[1]) : 14;
  return str.length * size * 0.55;
}

// Draw one wrapped Urdu box line, right-aligned at rightX. A trailing
// Latin digit run (the support line's international number) is drawn as
// a separate LTR fillText at the line's left edge — canvas fillText in
// an RTL line reverses the digit run (the visual probe showed the
// digits in reverse order with the + at the end), so the number must
// never ride inside the RTL fill. The Urdu fills draw with direction
// 'rtl' + textAlign 'left' (colon fix, 2026-12-06): the offscreen canvas
// inherits LTR, so a trailing neutral ':' after RTL text jumped to the
// line's start. textAlign MUST be 'left' alongside 'rtl' — with the
// default 'start', an RTL direction extends the text LEFT from x and
// every line would shift by its own width. Both are restored after the
// line (manual save/restore, the same pattern as the number's 'ltr' —
// this file never uses ctx.save()/ctx.restore()). Lines without a digit
// run draw as a single fill, exactly as before; a line that IS only
// digits draws as a single fill too (digits alone render LTR either
// way). The number keeps the box font stack (Bold Nastaliq-first since
// 2026-12-10; its digits fall back within the stack, as they already
// did). (The digits themselves are never typed here — the
// support number lives only in receipt-terms.js.)

function drawUrduBoxLine(ctx, line, rightX, y) {
  const match = /[+\d][\d ]*$/.exec(line);
  const prevDirection = ctx.direction;
  const prevTextAlign = ctx.textAlign;
  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  if (!match || match.index === 0) {
    ctx.fillText(line, rightX - measureCanvasText(ctx, line), y);
    ctx.direction = prevDirection;
    ctx.textAlign = prevTextAlign;
    return;
  }
  const urduPart = line.slice(0, match.index).trimEnd();
  const numPart = match[0];
  const totalW = measureCanvasText(ctx, line);
  ctx.direction = 'ltr';
  ctx.fillText(numPart, rightX - totalW, y);
  ctx.direction = 'rtl';
  if (urduPart) ctx.fillText(urduPart, rightX - measureCanvasText(ctx, urduPart), y);
  ctx.direction = prevDirection;
  ctx.textAlign = prevTextAlign;
}

// Greedy word-wrap on spaces, measured with the font in force —
// never splits mid-word, never truncates: the wrapped text is the
// customer's package confirmation and must be complete. A single word
// wider than maxWidth goes on its own line (no hyphenation, no cut).
function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (measureCanvasText(ctx, trial) <= maxWidth || !line) {
      line = trial;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The Share Image filename + share-sheet title for a receipt, from
 * its sequential display number (formatReceiptDisplayNumber — the
 * same number the modal, the image and the WhatsApp draft already
 * show). The filename strips the leading '#' (a '#' in a download
 * name is confusing); the title keeps it ('Receipt #NNNN'). No
 * sequence → the formatter returns the stored RCPT-… string, so the
 * name degrades to the stored form, never blank; neither → 'slip' /
 * the generic title. Extracted (2026-12-05) so the share name is
 * unit-testable: the Share Image handler is a closure inside
 * setupQuickCollectModal over module-level activeReceipt, and no
 * existing test drives a full save to reach it — the handler's
 * payload shape is pinned by a source assertion instead (the
 * plan443 pattern).
 *
 * @param {Object} receipt
 * @returns {{ filename: string, title: string }}
 */
export function qcImageShareName(receipt) {
  const displayNumber = formatReceiptDisplayNumber(receipt) || receipt?.receiptNumber || '';
  const namePart = displayNumber.replace(/^#/, '') || 'slip';
  return {
    filename: `Shahdara-Receipt-${namePart}.png`,
    title: displayNumber ? `Receipt ${displayNumber}` : 'Payment Receipt',
  };
}

export async function generateReceiptImageBlob(receipt) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // WhatsApp receipt design (user decision 2026-12-02): a clean
  // mobile-friendly vertical card, 500px logical wide, rendered at
  // 2.5x (1250px output, HD sharpness 2026-12-08, item 39) — the old
  // 600px canvas left the receipt small and washed-out after WhatsApp
  // compression, and the old 500px 1x output washed out further.
  // Layout (margin 30, right edge 470, content width 440):
  //   bar 0..4 · header 4..94 · receipt/date 129 · divider 144 ·
  //   name 179 · account 206 · amount box 229..319 · tax 340 ·
  //   grid labels 354 / values 379 · verification strip 394..432 ·
  //   paid-by 454 · footer divider 466 · footer 496.
  //   Chief 2027-01-01 tartib: the next-due date sits directly
  //   under today's Date (top right, baseline 153) and the Sender
  //   row directly under the customer name (baseline name+24).
  //   Each present row still grows the canvas by its 24px and
  //   pushes everything below it down by the same amount, so the
  //   paid-by / boxes / footer keep their exact old y and a
  //   receipt with neither row is byte-identical to before.
  //   Gap tighten 2026-12-09 (user decision, receipt final polish):
  //   the box-top base moved 478 → 466, so the gap from the last
  //   row's baseline (454) to the first box top is 12px, not 24px.
  //   Package box (2026-12-05): when the customer's package is a
  //   catalogue package, the Urdu package confirmation
  //   renders in a lavender RTL box at 466+senderShift+dueShift, and
  //   the divider / footer shift down by its height
  //   (packageShift); the canvas grows by the same amount
  //   (522+senderShift+dueShift+packageShift).
  //   No package match → packageShift 0 for that box. Terms box
  //   (2026-12-05, receipt-instructions move): the terms + support
  //   lines (receiptTermsNoteText) render in a second lavender box
  //   10px below the package box — or at 466+senderShift+dueShift+10
  //   when there is no package box — and the divider / footer
  //   shift down by 10+termsShift more; the canvas grows by the
  //   same amount
  //   (522+senderShift+dueShift+packageShift+10+termsShift). The
  //   terms box is ALWAYS drawn, so no receipt is ever byte-identical
  //   to the old layout below the paid-by line.
  //   Footer helpline line REMOVED 2026-12-06 (user decision): the
  //   footer used to carry a second line ('Support / Helpline: ... ·
  //   Shukriya!') at 530, duplicating the support number the terms
  //   box above already shows; the canvas base is 522 now (footer
  //   496 + 26 bottom padding), and the 'Shukriya!' sign-off went
  //   with the line — until the 2026-12-09 final polish brought it
  //   back onto the single footer line ('... · Shukriya!').
  // Next due date (threaded at the Share Image call site as
  // `nextDueDate`, raw YYYY-MM-DD or null): when present it draws
  // directly under today's Date at the top right (Chief
  // 2027-01-01) and everything from the divider down shifts by
  // its 24px; when absent every existing row keeps its exact y.
  // The formatted text must be a real DD/MM/YYYY date — anything
  // else means no row, never a guessed date.
  const nextDueRaw = receipt.nextDueDate ? formatQcReceiptDate(receipt.nextDueDate) : '';
  const nextDueText = /^\d{2}\/\d{2}\/\d{4}$/.test(nextDueRaw) ? nextDueRaw : null;
  const dueShift = nextDueText ? 24 : 0;

  // Sender row (receipt sender name): when the receipt carries a
  // sender label (buildPaymentReceipt's senderLabel, read back from
  // the stored payment's senderTitle/senderDigits — plain words,
  // "Name · Account last 4 digit: 3310"), it draws directly under
  // the customer name (Chief 2027-01-01) and the account line /
  // amount box / grid / strip shift down by its 24px; when absent
  // every existing row keeps its exact y, so receipts without
  // sender metadata stay byte-identical (the receipt.js
  // senderLabel invariant).
  const senderText = receipt.senderLabel || '';
  const senderShift = senderText ? 24 : 0;
  // Everything from the account line down rides both shifts; the
  // name rides only the due shift (the sender row sits between
  // the name and the account line).
  const bodyShift = dueShift + senderShift;

  // Package message box (WhatsApp receipt, 2026-12-05): the Urdu
  // package confirmation — selected by package identity
  // (packageSuccessMessageForPackage), never by the amount paid.
  // Catalogue package only; anything else → no box (packageShift = 0).
  // The Nastaliq face is self-hosted (urdu-font.css) and is now the
  // DRAW face too, not just the fallback: the embedded woff2 is a
  // variable font with a genuine wght 400–700 axis, so 700 is real
  // Bold Nastaliq, not faux-bold — and the device Naskh face stays
  // second in the stack, so a device without the face still renders,
  // never blank. The modal no longer loads the face on open, so this
  // call is the loader for the package box — and the terms block
  // below loads it for the terms text (the image is also rendered
  // from Transactions > Recent receipts, where the modal never
  // opened). The ensureUrduFont await is REQUIRED: it resolves on
  // the stylesheet's load event, so the @font-face is parsed BEFORE
  // the fonts.load calls below — without it, the first share after
  // a fresh install races the stylesheet and draws the Naskh
  // fallback permanently (the canvas is raster). The fonts.load
  // await is REQUIRED too: a box drawn before Nastaliq loads is
  // permanently Naskh. Guarded: the unit-test fake document has no
  // fonts object — an unguarded call crashes every existing image
  // test. A failed load falls through to the fallback stack below —
  // the text never blanks.
  // Selected by the customer's actual package identity
  // (receipt.packageLabel, threaded at the Share Image call site),
  // never by receipt.amount: a partial payment equal to another
  // package's price must not print that package's line.
  const packageMessage = packageSuccessMessageForPackage(receipt.packageLabel);
  let packageLines = [];
  let packageShift = 0;
  if (packageMessage) {
    await ensureUrduFont();
    try {
      if (document.fonts && typeof document.fonts.load === 'function') {
        await document.fonts.load('700 18px "Noto Nastaliq Urdu"', packageMessage);
      }
    } catch { /* fall through to the fallback stack below */ }
    // Bold Nastaliq (2026-12-10, receipt bold Nastaliq): 700 18px
    // Nastaliq-first for the Urdu boxes — bold strokes + the larger
    // size survive WhatsApp JPEG compression where the old Naskh
    // 16px/600 (HD sharpness, 2026-12-08, item 39, D1) went thin.
    // This reverses that D1 decision; the 14px regular Nastaliq of
    // the 5th item stays superseded (too small, too thin).
    ctx.font = '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif';
    packageLines = wrapCanvasText(ctx, packageMessage, 404);
    // 40px line box (18px × 2.2), 16px top + bottom padding.
    // Nastaliq's natural line height is 2.5× (45px at 18px: ascent
    // 34.3px, descent 10.7px, measured from the embedded font), so
    // 2.2× overlaps ~5px of inter-line ink by design — the diagonal
    // strokes tolerate it, and the rendered probe checks the dots
    // (nuqtay) never collide; 41px is the pre-agreed fallback.
    packageShift = 32 + packageLines.length * 40;
  }
  // Terms box (2026-12-05, receipt-instructions move): BOTH Urdu
  // instruction blocks left the success modal — the terms + support
  // lines now render on the image too, in a second lavender box
  // below the package box (10px gap). Block 2 is ALWAYS drawn
  // (standing terms; partial payers need the 5th-date warning most)
  // — it is NOT package-gated. The text is receiptTermsNoteText()
  // (the same two paragraphs the printed receipt + WhatsApp draft
  // carry), wrapped paragraph-by-paragraph so the support line never
  // merges into the terms phrase. The face load runs for the terms
  // text even with no package match — the package block above only
  // loads when a package matches, and the modal no longer loads the
  // face on open (the generator is now the sole loader for this
  // surface; Urdu-UI mode loads it separately). Guarded the same
  // way: the unit-test fake document has no fonts object.
  const termsText = receiptTermsNoteText();
  let termsLines = [];
  let termsShift = 0;
  if (!packageMessage) await ensureUrduFont();
  try {
    if (document.fonts && typeof document.fonts.load === 'function') {
      await document.fonts.load('700 18px "Noto Nastaliq Urdu"', termsText);
    }
  } catch { /* fall through to the fallback stack below */ }
  ctx.font = '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif';
  // Receipt final polish (2026-12-09): the support paragraph splits
  // into its label and its number BEFORE wrapping — the label wraps
  // alone and the number rides its OWN line (one fillText, never
  // wrapped), so the digit run can never split across two lines and
  // the colon stays attached to the label. The number is derived from
  // RECEIPT_SUPPORT_LINE with the same regex receiptTermsNoteHtml uses
  // — never re-typed here (the privacy ratchet scans literals,
  // comments included). The emoji prefix (phone + chat — the closest
  // Noto Color Emoji glyphs; no official WhatsApp brand glyph exists)
  // is composed at draw time, so RECEIPT_SUPPORT_LINE still feeds the
  // draft + printed receipt bare.
  // Chief 2027-01-02: Saad ke dono number, har number apni satar.
  const supportNumberLines = SAAD_SUPPORT_NUMBERS.map((number) => `📞 💬 ${number}`);
  termsLines = termsText.split('\n').flatMap((paragraph) => {
    if (paragraph.startsWith(RECEIPT_SUPPORT_LABEL)) {
      return [...wrapCanvasText(ctx, RECEIPT_SUPPORT_LABEL, 404), ...supportNumberLines];
    }
    if (SAAD_SUPPORT_NUMBERS.includes(paragraph.trim())) return [];
    return wrapCanvasText(ctx, paragraph, 404);
  });
  // Same 40px line box as the package box (18px × 2.2), 16px top +
  // bottom padding.
  termsShift = 32 + termsLines.length * 40;
  // HD sharpness (2026-12-08, item 39, D2): 2.5x over the 500px
  // logical width → 1250px output (the user's explicit scale; 50px
  // over his 1080–1200 band, disclosed in the PR body). Math.round
  // is REQUIRED — 2.5 × an odd logical height is X.5 and a bare
  // assignment would truncate it.
  canvas.width = 1250;
  canvas.height = Math.round(2.5 * (522 + senderShift + dueShift + packageShift + 10 + termsShift));
  // One guarded scale call: the stub canvas in the unit tests has no
  // scale method, so the guard keeps the generator resolving there.
  // All drawing below stays in LOGICAL coordinates — only the output
  // pixels multiply. No imageSmoothingEnabled / imageSmoothingQuality
  // here: smoothing affects only drawImage scaling and this
  // generator calls drawImage nowhere (text + rects + gradients
  // only) — adding them would be dead code.
  if (typeof ctx.scale === 'function') ctx.scale(2.5, 2.5);

  // Plan 565: the image receipt reads the same canonical remaining
  // figure as the WhatsApp draft (firstFiniteRemainingPayable — Plan
  // 566's finite guard on the canonical chain) — for the figure, the
  // colour AND the settled/partial pills, so all three agree with the
  // draft. Before, newTotalDues alone understated the remaining
  // whenever ticket / baqaya charges were still pending after the
  // payment. Computed up here because the header pill (drawn first)
  // already needs the settled state.
  const remainingPayable = firstFiniteRemainingPayable(receipt);
  const settled = remainingPayable <= 0;

  // Background — fills the full canvas height (522, or 546 when a
  // next-due row is threaded, or 546 with a sender row, 570 with
  // both); the old hardcoded 556 left the bottom 24px transparent
  // on a 580 canvas (fix-while-here, 2026-12-05).
  // 24px transparent on a 580 canvas (fix-while-here, 2026-12-05).
  // The height is divided by the 2.5x scale: fillRect draws in
  // LOGICAL coordinates after ctx.scale, so canvas.height (physical)
  // would overshoot the card by 1.5x.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 500, canvas.height / 2.5);

  // 4px emerald top accent bar, above the purple header.
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 500, 4);

  // Top header banner — Royal Purple gradient. 135deg in CSS is the
  // canvas diagonal from the header's top-left corner (0,4) to its
  // bottom-right corner (500,94) — NOT a vertical gradient.
  const headerGrad = ctx.createLinearGradient(0, 4, 500, 94);
  headerGrad.addColorStop(0, '#2e1065');
  headerGrad.addColorStop(1, '#4c1d95');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 4, 500, 90);

  // Brand title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('SHAHDARA FIBER NETWORK', 30, 44);

  // Subtitle — #cbd5e1: #94a3b8 drops to 4.27:1 on the purple
  // gradient's light end (#4c1d95); #cbd5e1 holds 7.38:1 there
  // (10.26:1 at the dark end). #475569 on the header would be
  // unreadable (dark-on-dark).
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL PAYMENT RECEIPT / ادائیگی کی رسید', 30, 72);

  // Receipt Number & Date — the number is the global sequence as
  // #NNNN (bold monospace, the user spec), else the stored number.
  // Deep purple #4c1d95 for both (one fillStyle).
  ctx.fillStyle = '#4c1d95';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`Receipt: ${formatReceiptDisplayNumber(receipt) || 'RCPT'}`, 30, 129);
  const dateText = `Date: ${formatQcReceiptDate(receipt.date)}`;
  ctx.fillText(dateText, 470 - measureCanvasText(ctx, dateText), 129);

  // Next due date — directly under today's Date, right-aligned to
  // the same 470 edge (Chief 2027-01-01). The yellow pill behind
  // the date value is kept (literal yellow text on white is
  // unreadable; pill bg #FEF3C7 with dark text #92400E is 6.37:1),
  // and the waiting emoji sits after the date, outside the pill.
  if (nextDueText) {
    const dueLabel = 'Next due date:';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    const dueLabelW = measureCanvasText(ctx, dueLabel);
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    const dueDateW = measureCanvasText(ctx, nextDueText);
    const dueEmojiW = measureCanvasText(ctx, '⏳');
    const dueStartX = 470 - (dueLabelW + 8 + dueDateW + 6 + dueEmojiW);
    ctx.fillStyle = '#5b5270';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.fillText(dueLabel, dueStartX, 153);
    const dueDateX = dueStartX + dueLabelW + 8;
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(dueDateX - 6, 142, dueDateW + 12, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(nextDueText, dueDateX, 153);
    ctx.fillText('⏳', dueDateX + dueDateW + 6, 153);
  }

  // Divider (below the date / next-due column)
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(30, 144 + dueShift);
  ctx.lineTo(470, 144 + dueShift);
  ctx.stroke();

  // PAID / PARTIAL pill, beside the customer name (user decision
  // 2026-12-06 — it sat top-right of the header; the name row is where
  // the eye lands). The partial state is amber #b7791f — the formal
  // slip's PARTIAL seal colour (png-receipt.js), never the red
  // remaining-balance colour. The pill width is measured first: the
  // name clamp below leaves exactly pillW + 10 for it, so a long name
  // can never run into the pill.
  const headerPillText = settled ? '✓ PAID' : '⏳ PARTIAL';
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  const headerPillW = measureCanvasText(ctx, headerPillText) + 20;

  // Customer info — name in the darkest purple #3b0764 (15:1 on white).
  ctx.fillStyle = '#3b0764';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  // Plan 576 (D5(a)): the name is clamped to the canvas (x=30..470) —
  // a long name ran past the edge (repro C1). The clamp leaves room
  // for the pill beside the name (pillW + 10 gap) — receipt-paid-pill
  // move, user decision 2026-12-06.
  const nameShown = clampCanvasText(ctx, receipt.customerName || 'Subscriber', 440 - headerPillW - 10);
  ctx.fillText(nameShown, 30, 179 + dueShift);
  // The pill sits snug after the name text — the account line's own
  // package-badge precedent (badgeX = 30 + measure + 10). Pill top
  // 159 puts the 13px text baseline at 176, 3px above the name
  // baseline (179) — optically aligned for 13px beside 18px.
  const headerPillX = 30 + measureCanvasText(ctx, nameShown) + 10;
  ctx.fillStyle = settled ? '#10b981' : '#b7791f';
  ctx.beginPath();
  ctx.roundRect(headerPillX, 159 + dueShift, headerPillW, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(headerPillText, headerPillX + 10, 176 + dueShift);

  // Sender — directly under the customer name (Chief 2027-01-01):
  // the receipt language's Sender label (bilingual when no
  // preference is threaded) and the sender label verbatim, in
  // plain words ("Name · Account last 4 digit: 3310"). The label
  // is measured in its own 13px font before the font switches to
  // the bold 15px value, and the value is clamped to the
  // remaining width so a long sender name can never run past the
  // right edge. No sender label → no row, no gap.
  if (senderText) {
    const senderLabelText = `${(QC_RECEIPT_TEXT[sanitizeReceiptLang(receipt?.receiptLang)] ?? QC_RECEIPT_TEXT.bilingual).sender}:`;
    ctx.fillStyle = '#5b5270';
    // 12px label / bold 13px value: the plain-words account line
    // is longer than the old code form, and label + value must
    // fit one 440px row without clamping the digits away.
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    const senderLabelW = measureCanvasText(ctx, senderLabelText);
    ctx.fillText(senderLabelText, 30, 203 + dueShift);
    ctx.fillStyle = '#4c1d95';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    // The account digits are the point of the row (Chief
    // 2027-01-01) — a long sender name is clamped, the
    // "Account last 4 digit: XXXX" suffix never is.
    const senderValueMaxW = 440 - senderLabelW - 8;
    let senderShown = senderText;
    if (measureCanvasText(ctx, senderShown) > senderValueMaxW) {
      const suffixMatch = /^(.*)( · Account last 4 digit: \d{4})$/.exec(senderText);
      senderShown = suffixMatch
        ? `${clampCanvasText(ctx, suffixMatch[1], senderValueMaxW - measureCanvasText(ctx, suffixMatch[2]))}${suffixMatch[2]}`
        : clampCanvasText(ctx, senderText, senderValueMaxW);
    }
    ctx.fillText(senderShown, 30 + senderLabelW + 8, 203 + dueShift);
  }

  // Account line + package badge (user decision 2026-12-02 — this
  // CLOSES Plan 576's named D7(a) follow-up, "package line is OUT").
  // The badge's bg/text still mirror the directory card's package pill
  // (#f5f3ff / #6d28d9) — but the border is #ddd6fe since the Royal
  // Purple redesign (2026-12-05), not the card's #cbd5e1, so the two
  // pills no longer match exactly. It shows ONLY when the call site
  // threaded a package label — no badge, no gap otherwise. The
  // account text is clamped first so text + badge together never pass
  // the right edge.
  ctx.fillStyle = '#5b5270';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  // The customer phone prints spaced (+92 301 2345678) — formatted at
  // draw time so the shared receipt object is untouched (the billing
  // month just below is formatted the same way). An invalid phone
  // falls back to the raw string, so the line can never blank.
  const phoneShown = receipt.phone ? normalizePakistaniWhatsAppPhone(receipt.phone).formattedPhone : '';
  const accountText = `Account #${receipt.customerNumber || ''} · ${receipt.area || 'Shahdara'}${phoneShown ? ' · ' + phoneShown : ''}`;
  const packageLabel = String(receipt.packageLabel || '');
  let packageBadgeW = 0;
  if (packageLabel) {
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    packageBadgeW = measureCanvasText(ctx, packageLabel) + 16;
    ctx.font = '14px system-ui, -apple-system, sans-serif';
  }
  const accountShown = clampCanvasText(ctx, accountText, 440 - (packageBadgeW ? packageBadgeW + 10 : 0));
  ctx.fillText(accountShown, 30, 206 + bodyShift);
  if (packageLabel) {
    const badgeX = 30 + measureCanvasText(ctx, accountShown) + 10;
    ctx.fillStyle = '#f5f3ff';
    ctx.strokeStyle = '#ddd6fe';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(badgeX, 190 + bodyShift, packageBadgeW, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6d28d9';
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(packageLabel, badgeX + 8, 205 + bodyShift);
  }

  // Amount box — soft green tint (user decision 2026-12-02).
  ctx.fillStyle = '#f0fdf4';
  ctx.strokeStyle = '#bbf7d0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(30, 229 + bodyShift, 440, 90, 10);
  ctx.fill();
  ctx.stroke();

  // Amount label — #5b5270 at 600 weight: the Urdu half must stay
  // sharp after WhatsApp compression (whole-label weight — canvas
  // cannot bold only the Urdu segment of one fillText).
  ctx.fillStyle = '#5b5270';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('AMOUNT RECEIVED / وصول شدہ رقم', 50, 259 + bodyShift);

  ctx.fillStyle = '#059669';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  const amountText = `PKR ${formatReceiptMoneyFigure(receipt.amount)}`;
  ctx.fillText(amountText, 50, 299 + bodyShift);

  // Status pill on the right of the box, opposite the amount
  // (user decision 2026-12-02) — this REPLACES the old status line
  // below VER, no duplication. Settled: #bbf7d0 fill / #059669 text;
  // partial: amber #b7791f fill / white text (same amber as the
  // header pill). The pill steps 13px → 12px → 11px until a 12px gap
  // from the amount's end fits — a 12-month advance (PKR 47,988) is
  // the widest amount the flow can produce, and it fits at 11px.
  const statusText = settled ? '✓ Bill Settled / مکمل ادا شدہ' : '⏳ Partial payment / جزوی ادائیگی';
  const amountEnd = 50 + measureCanvasText(ctx, amountText);
  let statusFontSize = 11;
  let statusW = 0;
  for (const size of [13, 12, 11]) {
    ctx.font = `${size}px system-ui, -apple-system, sans-serif`;
    statusW = measureCanvasText(ctx, statusText) + 20;
    statusFontSize = size;
    if (450 - statusW - amountEnd >= 12) break;
  }
  ctx.font = `${statusFontSize}px system-ui, -apple-system, sans-serif`;
  const statusX = 450 - statusW;
  ctx.fillStyle = settled ? '#bbf7d0' : '#b7791f';
  ctx.beginPath();
  ctx.roundRect(statusX, 280 + bodyShift, statusW, 28, 14);
  ctx.fill();
  ctx.fillStyle = settled ? '#059669' : '#ffffff';
  ctx.fillText(statusText, statusX + 10, 299 + bodyShift);

  // Plan 576 (D1(a) + D3(a)): the sales-tax row in the whitespace between
  // the amount box (bottom 319) and the grid labels (y354) — y=340
  // (not 342): the bilingual label's Urdu descenders hang ~4px below
  // the baseline, and the grid labels' ascenders rise to ~y345, so
  // 340 keeps 1px clear where 342 would touch. The label is the
  // bilingual SALES_TAX_RECEIPT_LABEL the card and draft already use;
  // the figure formats through formatReceiptMoneyFigure like the
  // amount. A split reads the combined distinct-bill sum (Plan 557),
  // never one leg's figure. Only when Number(salesTaxCents) > 0 (the
  // Plan 552 gate).
  const imageTaxCents = receipt.splitTender ? receipt.splitTender.salesTaxCents : receipt.salesTaxCents;
  if (Number(imageTaxCents) > 0) {
    ctx.fillStyle = '#5b5270';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(SALES_TAX_RECEIPT_LABEL, 30, 340 + bodyShift);
    ctx.fillStyle = '#4c1d95';
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(`PKR ${formatReceiptMoneyFigure(imageTaxCents / 100)}`, 330, 340 + bodyShift);
  }

  // Grid details — columns re-spaced for the 500px card (30 / 185 / 330).
  // Receipt final polish (2026-12-09, user decision): when the balance
  // is settled (remainingPayable <= 0) the Remaining Balance column is
  // hidden entirely — the ✓ Bill Settled pill above already states zero
  // balance — and Billing Month moves right-aligned to the 470 edge for
  // a balanced 2-column row. With a balance due, all 3 columns draw as
  // before (Remaining Balance bold red #dc2626). Same rule as the
  // success card below and the WhatsApp draft — no 'PKR 0' anywhere on
  // a settled receipt.
  const monthText = shortMonthLabel(receipt.billingMonth || receipt.month) || '-';
  ctx.fillStyle = '#5b5270';
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  ctx.fillText('Payment Method', 30, 354 + bodyShift);
  // The 3rd column is right-aligned to the 470 edge (measure-based,
  // the file's own convention — never ctx.textAlign), flush with the
  // Date line and the VER strip's right edge.
  if (remainingPayable > 0) {
    ctx.fillText('Billing Month', 185, 354 + bodyShift);
    ctx.fillText('Remaining Balance', 470 - measureCanvasText(ctx, 'Remaining Balance'), 354 + bodyShift);
  } else {
    ctx.fillText('Billing Month', 470 - measureCanvasText(ctx, 'Billing Month'), 354 + bodyShift);
  }

  ctx.fillStyle = '#4c1d95';
  ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
  // Plan 576 (D5(a)): the method is clamped to its column (x=30..185) —
  // a joined split method ran into the Month column (repro C2). That
  // bound only holds for the 3-column layout (balance due): on a settled
  // receipt Billing Month moves right-aligned to the 470 edge (receipt
  // final polish 2026-12-09), so the method column is wide — the clamp
  // is the real gap to the month value (470 − month width − 10 − 30),
  // and a long method name renders in full whenever it fits. If it
  // still does not fit even the wide column, the ellipsis stays — a
  // second line would collide with the VER strip at y=394.
  const methodMaxWidth = settled
    ? 470 - measureCanvasText(ctx, monthText) - 10 - 30
    : 155;
  ctx.fillText(clampCanvasText(ctx, receipt.method || 'Cash', methodMaxWidth), 30, 379 + bodyShift);
  // Billing month prints short ("Dec 2026", user decision 2026-12-02),
  // formatted at draw time so the shared receipt object is untouched.
  if (remainingPayable > 0) {
    ctx.fillText(monthText, 185, 379 + bodyShift);
    ctx.fillStyle = '#dc2626';
    const balanceText = `PKR ${formatReceiptMoneyFigure(remainingPayable)}`;
    ctx.fillText(balanceText, 470 - measureCanvasText(ctx, balanceText), 379 + bodyShift);
  } else {
    ctx.fillText(monthText, 470 - measureCanvasText(ctx, monthText), 379 + bodyShift);
  }

  // Plan 576 (D1(a) + D4(a)): the VER stamp, now inside the
  // full-width verification strip below the grid (user decision
  // 2026-12-02). VER is derived INSIDE the function — the
  // receipt.js:724 pattern — from the GENERATED REC-… receipt number,
  // NOT the QC receipt's RCPT-… display number: deriving from RCPT-…
  // prints a code that does NOT match the profile reprint's code for
  // the same payment (proven by probe in Plan 575's D7 correction —
  // the reprint derives its number via generateReceiptNumber,
  // receipt.js:329). customerId is the CUSTOMER NUMBER (T7 — the QC
  // receipt's customerId is the internal id). A split image carries NO
  // combined VER row — VER is per-leg (the Bluetooth slip carries the
  // per-leg stamps, Plan 575 D6); the split's amount is the combined
  // total, so no single leg's code verifies the receipt as shown.
  let verStamp = '';
  if (!receipt.splitTender) {
    verStamp = verificationStampText(receipt.verificationCode || receiptCodeForReceipt({
      receiptNumber: generateReceiptNumber({
        customerNumber: receipt.customerNumber,
        paymentDate: receipt.date,
        paymentId: receipt.paymentId,
        billMonth: receipt.month
      }),
      customerId: String(receipt.customerNumber),
      paidAmount: receipt.amount,
      paymentDate: receipt.date
    }));
  }
  const txnText = receipt.transactionId ? `Txn ID: ${receipt.transactionId}` : '';
  const verText = verStamp || '';
  if (txnText || verText) {
    // Lavender strip (Royal Purple redesign 2026-12-05): #faf5ff fill
    // + a 1px #f3e8ff border stroked on the same roundRect path.
    ctx.fillStyle = '#faf5ff';
    ctx.strokeStyle = '#f3e8ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(30, 394 + bodyShift, 440, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4c1d95';
    ctx.font = '13px monospace';
    if (txnText) {
      ctx.fillText(clampCanvasText(ctx, txnText, 192), 44, 417 + bodyShift);
    }
    if (verText) {
      const verShown = clampCanvasText(ctx, verText, 192);
      ctx.fillText(verShown, 456 - measureCanvasText(ctx, verShown), 417 + bodyShift);
    }
    if (txnText && verText) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(250, 402 + bodyShift);
      ctx.lineTo(250, 424 + bodyShift);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // (Sender and next-due rows moved up by Chief's 2027-01-01
  // tartib: sender under the customer name, next due under
  // today's Date — drawn above; paid-by keeps its old y.)

  // Paid by — its own line below the strip (user decision 2026-12-02):
  // the old seat beside Txn ID (x=320) no longer exists now that Txn
  // ID lives in the strip, so the alone seat at x=30 is the only seat.
  // (Colour is #5b5270 in both cases now — the old with-TID seat drew
  // it in #475569.)
  if (receipt.paidBy) {
    ctx.fillStyle = '#5b5270';
    ctx.font = 'italic 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(clampCanvasText(ctx, `Paid by: ${receipt.paidBy}`, 440), 30, 454 + senderShift + dueShift);
  }

  // Package message box — the Urdu package confirmation in a white
  // RTL callout (HD sharpness, 2026-12-08, item 39, D3: white
  // #ffffff fill + near-black #111827 text replace the lavender
  // #faf5ff / deep purple #4c1d95 — WhatsApp compression keeps
  // black-on-white sharp and eats colour detail; border #ddd6fe and
  // accent #6d28d9 are kept). Bold Nastaliq 700 18px (2026-12-10)
  // replaces Naskh 16px/600 here.
  // Box top is fixed at 466+senderShift+dueShift (immediately below
  // paid-by's line, above the footer divider — the same top whether
  // or not paid-by drew, because the divider was already there). Right
  // edge: the accent bar is the RTL "border-right" — flush with the
  // box's right edge, inset by the corner radius so it never pokes
  // out of the rounded corners. Text is right-aligned by measure
  // (the file's convention — never ctx.textAlign), right edge at
  // x=452 (18px inset from the box edge, 15px clear of the accent
  // bar). Baselines: first line at boxTop + 40, then +40 per line —
  // the 18px Nastaliq ascent is 34.3px, so the ink sits ~5.7px clear
  // of the box top (16px padding + 24px into the 40px line box −
  // 34.3px ascent) and ~21px clear of the bottom.
  if (packageMessage) {
    const boxTop = 466 + senderShift + dueShift;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ddd6fe';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(30, boxTop, 440, packageShift, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6d28d9';
    ctx.fillRect(467, boxTop + 8, 3, packageShift - 16);
    ctx.fillStyle = '#111827';
    ctx.font = '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif';
    packageLines.forEach((line, i) => {
      drawUrduBoxLine(ctx, line, 452, boxTop + 40 + i * 40);
    });
  }

  // Terms box — the second white RTL callout (same style as the
  // package box: fill #ffffff, border #ddd6fe, 3px #6d28d9 accent,
  // 18px Bold Nastaliq 700, 40px line box, right edge x=452).
  // ALWAYS drawn, 10px below the package box (or 10px below paid-by
  // when there is no package box). The text is the two
  // receiptTermsNoteText() paragraphs, wrapped independently — except
  // the support paragraph, whose label wraps alone and whose number
  // rides its OWN line (see the terms-block split above): the number
  // line draws as one LTR fillText in bold purple, never through
  // drawUrduBoxLine (its digit-run split would put the digits left
  // of the emoji) — and in Naskh 600 16px, set explicitly before the
  // fill, so the digits + emoji never render in Nastaliq. The label
  // lines still draw through drawUrduBoxLine with direction 'rtl' +
  // textAlign 'left' (colon fix, 2026-12-06). (The
  // number itself lives only in receipt-terms.js / the receipt footer
  // — never re-typed here, not even in a comment: the privacy
  // ratchet scans comments.)

  {
    const boxTop = 466 + senderShift + dueShift + packageShift + 10;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ddd6fe';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(30, boxTop, 440, termsShift, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6d28d9';
    ctx.fillRect(467, boxTop + 8, 3, termsShift - 16);
    ctx.fillStyle = '#111827';
    ctx.font = '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif';
    termsLines.forEach((line, i) => {
      if (SAAD_SUPPORT_NUMBERS.some((number) => line === `📞 💬 ${number}`)) {
        // Dedicated number line: one LTR fillText, right-aligned at
        // x=452, bold purple #4c1d95, in Naskh 600 16px set
        // explicitly (it inherits nothing — the box font above is
        // Bold Nastaliq now, and the digits + emoji must NOT render
        // in Nastaliq). The fill counts stay Naskh-coupled — see
        // plan576 G11.
        const prevDirection = ctx.direction;
        ctx.direction = 'ltr';
        ctx.fillStyle = '#4c1d95';
        ctx.font = '600 16px "Noto Naskh Arabic", "Noto Nastaliq Urdu", serif';
        ctx.fillText(line, 452 - measureCanvasText(ctx, line), boxTop + 40 + i * 40);
        ctx.direction = prevDirection;
        ctx.fillStyle = '#111827';
        ctx.font = '700 18px "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif';
        return;
      }
      drawUrduBoxLine(ctx, line, 452, boxTop + 40 + i * 40);
    });
  }

  // Footer divider — 1px dashed #e9d5ff lavender (Royal Purple
  // redesign 2026-12-05; was #cbd5e1): the solid #e2e8f0 hairline
  // washed out under WhatsApp compression. Same pattern as the VER
  // strip's divider above: dash, stroke, reset (the reset is NOT
  // optional — setLineDash persists on the context).
  ctx.strokeStyle = '#e9d5ff';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(30, 466 + senderShift + dueShift + packageShift + 10 + termsShift);
  ctx.lineTo(470, 466 + senderShift + dueShift + packageShift + 10 + termsShift);
  ctx.stroke();
  ctx.setLineDash([]);

  // Footer — #334155 at 500 weight for contrast after WhatsApp
  // compression (HD sharpness, 2026-12-08, item 39, D4). D4's
  // measure-first gate DECIDED 12px, not 13px: line 1 measures
  // ~447px under the stub measure at 13px (ends x≈477), past the G5
  // overflow cap (every fill ends inside x=470). The D9
  // render records the real 13px width for the record. Single line
  // now: the second line ('Support / Helpline: ... · Shukriya!') was
  // removed 2026-12-06 (user decision — it duplicated the support
  // number the Urdu terms box above already carries). The 'Shukriya!'
  // sign-off returns on this line in the 2026-12-09 final polish
  // (user decision) — and the line steps down to 500 10px to keep it
  // inside the G5 cap: with ' · Shukriya!' appended it measures
  // 489px at 12px (ends x≈519, OVER) and 448px at 11px (ends x≈478,
  // still OVER), but 408px at 10px (ends x≈438, OK) — so the line
  // ships at 500 10px, not the D4 12px.
  ctx.fillStyle = '#334155';
  ctx.font = '500 10px system-ui, -apple-system, sans-serif';
  ctx.fillText('Shahdara ISP Billing & NOC Operations · Computer generated receipt · Shukriya! ❤', 30, 496 + senderShift + dueShift + packageShift + 10 + termsShift);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    } catch {
      resolve(null);
    }
  });
}


/**
 * Generates customer picker list markup.
 *
 * @param {Array<Object>} customers
 * @param {string|null} [activeCustomerId=null]
 * @returns {string}
 */
/**
 * Empty state shown when nobody has a pending balance: never an empty, broken-looking list.
 * The button switches the picker to the "All" filter (paid customers included).
 *
 * @returns {string}
 */
export function customerHasMonthlyFee(customer) {
  const positive = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) > 0;
  if (positive(customer?.monthlySellingAmount)) return true;
  return (customer?.monthlyPriceSchedule ?? []).some(entry => positive(entry?.amount));
}

/** Active customers with no package / monthly fee, so no bill can be generated for them (#248). */
export function countCustomersWithoutFee(state) {
  return (state?.customers ?? []).filter(c => !isArchivedCustomer(c) && !customerHasMonthlyFee(c)).length;
}

/**
 * Empty state when nobody owes anything AND customers have no package/fee yet (#248): explain why
 * the list is empty and offer to set packages / generate this month's bills.
 */
export function renderQuickCollectNeedsSetupHtml(withoutFee, { showAll = true } = {}) {
  return `
      <div class="qc-empty-state qc-needs-setup" role="status">
        <span class="qc-empty-icon" aria-hidden="true">🧾</span>
        <h4>${escapeHtml(t('qc_empty_no_pending'))}</h4>
        <p><strong data-qc-no-fee-count>${Number(withoutFee)}</strong> customer${withoutFee === 1 ? ' has' : 's have'} no package / monthly fee yet, so no bill is due. Set a package to generate bills.</p>
        <div class="qc-setup-actions">
          <button type="button" class="primary-button" data-qc-setup-packages>Set packages &amp; monthly fee</button>
          <button type="button" class="secondary-button" data-qc-generate-bills>Generate this month's bills</button>
          ${showAll ? '<button type="button" class="secondary-button qc-show-all-btn" data-qc-show-all>Sab customers dikhayein · Show all</button>' : ''}
        </div>
      </div>
    `;
}

export function renderQuickCollectAllCollectedHtml() {
  return `
      <div class="qc-empty-state qc-all-collected" role="status">
        <span class="qc-empty-icon" aria-hidden="true">✅</span>
        <h4>${escapeHtml(t('qc_empty_all_collected_title'))}</h4>
        <p>${escapeHtml(t('qc_empty_all_collected'))}</p>
        <button type="button" class="secondary-button qc-show-all-btn" data-qc-show-all>Sab customers dikhayein · Show all</button>
      </div>
    `;
}

// Plan 542: the search-guidance hint for the two live lookups.
// The name-prefix lookup needs 2+ letters and the last-four lookup
// needs exactly 4 digits; a shorter query runs no lookup at all,
// so the lists under the search box sit blank and the operator
// cannot tell whether there are no customers or the lookup simply
// has not started. These are the one short line that says what to
// type next — or '' when a lookup runs (or nothing is typed yet:
// the recent-customers list owns the empty query, never this hint).
// The thresholds are the lookups' own constants, never copied
// numbers, so a rule change moves the hint with it.
export const QUICK_COLLECT_SEARCH_HINT_LETTERS = 'Type 2+ letters to match names.';
export const QUICK_COLLECT_SEARCH_HINT_DIGITS = 'Type 4 digits to match phone endings.';
export function quickCollectSearchHintText(query) {
  const trimmed = String(query ?? '').trim();
  if (!trimmed) return '';
  const digits = lastFourDigitsOf(trimmed);
  const nameChars = trimmed.replace(/[\d٠-٩۰-۹\s+\-().]/gu, '');
  if (!nameChars) {
    if (digits.length >= 1 && digits.length < LAST_FOUR_DIGITS_COUNT) return QUICK_COLLECT_SEARCH_HINT_DIGITS;
    return '';
  }
  const needle = trimmed.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
  if (needle.length < NAME_PREFIX_LOOKUP_MIN_LETTERS) return QUICK_COLLECT_SEARCH_HINT_LETTERS;
  return '';
}
export function quickCollectSearchHintHtml(query) {
  const text = quickCollectSearchHintText(query);
  if (!text) return '';
  // Batch10 QC: the hint renders in the app language; the exported
  // English constants stay the identity the thresholds pin.
  const shown = text === QUICK_COLLECT_SEARCH_HINT_DIGITS ? t('qc_hint_digits') : t('qc_hint_letters');
  return `<p class="field-help qc-lookup-hint" role="status">${escapeHtml(shown)}</p>`;
}

/**
 * Picker contents for a filter: pending (default) lists only customers with an unpaid balance
 * (partially paid customers stay, with their remaining amount); "all" also shows paid ones.
 *
 * @param {Object} state
 * @param {string} query
 * @param {('all-dues'|'high-dues'|'all'|'paid')} filterType
 * @param {string|null} [activeCustomerId]
 * @param {string} [mohallaFilter=''] - Plan 446: chosen mohalla;
 *   blank means the full list, a mohalla lists exactly its
 *   customers, in name order, with dues shown.
 * @returns {{ html: string, customers: Array<Object>, allCollected: boolean, needsSetup: boolean, withoutFee: number, mohallaCounts: { rows: Array<{mohalla: string, key: string, count: number, pendingPkr: number}>, totalCount: number, totalPendingPkr: number } }}
 */
export function renderQuickCollectPickerHtml(state, query = '', filterType = 'all-dues', activeCustomerId = null, mohallaFilter = '', options = {}) {
  // QC-2: the sort order is a render-time option — the default
  // (highest dues first) is the pool's own order, untouched unless
  // the picker passes { sortOrder: 'oldest' }.
  const sortOrder = qc2SortOrderFromValue(options?.sortOrder);
  // QC-4: the pool before the mohalla narrows it — the per-mohalla
  // counts come from this same pool, so a count and the list it
  // promises can never drift apart.
  // Batch15 QC: one charges snapshot feeds pool, priority scorer
  // and the all-collected check, so a charges-only customer can
  // never hide from one and show in another. A caller may pass
  // options.chargesByCustomerId (setup shares its snapshot; an
  // explicit null keeps the old bill+baqaya pool).
  const chargesMap = options && 'chargesByCustomerId' in options
    ? options.chargesByCustomerId
    : quickCollectChargesByCustomer(state, loadTickets(), new Date());
  // Batch34: caller referenceDate de sakta hai (test clock), default asal aaj.
  const pool = getPendingCollectionCustomers(state, query, filterType, options?.referenceDate ?? new Date(), chargesMap);
  // Mohalla Numbering: the filter counts read in the numbered order
  // (1 CHARYAA … 12 HAWELI OR END POINT), then the mohallas outside
  // the list in their existing relative order — the spellings are
  // kept, so the rows still match the pool.
  const mohallaCounts = quickCollectMohallaPendingCounts(pool, sortMohallaNamesByNumberedOrder(DEFAULT_MOHALLAS), mohallaFilter);
  // Batch3 QC: a typed query keeps the pool's exact-match ranking
  // (Enter picks the first visible card); the oldest-first sort
  // still orders the unsearched list exactly as before.
  const customers = String(query ?? '').trim()
    ? filterQuickCollectByMohalla(pool, mohallaFilter)
    : qc2SortCollectionEntries(
      filterQuickCollectByMohalla(pool, mohallaFilter),
      sortOrder,
    );
  // QC-2: the existing dues-recovery score, flattened by customer id
  // so each card can surface its tier + reason. The caller owns the
  // clock (today); a customer with no scorer row gets no badge.
  // Sharafat 10: the priority scorer runs the allocation engine over
  // the roster it is handed, which throws on a damaged record — so it
  // scores the damaged-free roster. Damaged customers are out of the
  // pool anyway, so no card ever misses a badge.
  const { healthyState } = healthyPickerState(state);
  const priorityById = customers.length && state ? qc2PriorityByCustomerId(buildSmartDuesRecovery(healthyState, new Date(), null, chargesMap)) : new Map();
  const allCollected = customers.length === 0
    && (filterType === 'all-dues' || filterType === 'high-dues')
    && !String(query ?? '').trim()
    && !quickCollectMohallaFilterKey(mohallaFilter)
    && getPendingCollectionCustomers(state, '', 'all-dues', new Date(), chargesMap).length === 0;
  const withoutFee = allCollected ? countCustomersWithoutFee(state) : 0;
  const needsSetup = allCollected && withoutFee > 0;
  // QC-12: the Paid view has its own empty state — nobody paid up
  // yet is not "all collected", it is the opposite. Only when no
  // query and no mohalla narrow the list, so a searched or
  // mohalla-filtered empty list keeps its own honest message.
  const paidEmpty = customers.length === 0
    && filterType === 'paid'
    && !String(query ?? '').trim()
    && !quickCollectMohallaFilterKey(mohallaFilter);
  // Sharafat 9: the Paid view excludes never-billed customers, with
  // a count — the count is ledger-wide, so it only renders when no
  // query and no mohalla narrow the list (the same conditions as
  // the paid-empty state), never as a count of a narrowed list.
  const neverBilled = filterType === 'paid' ? countNeverBilledCustomers(state) : 0;
  const paidNote = filterType === 'paid'
    && !String(query ?? '').trim()
    && !quickCollectMohallaFilterKey(mohallaFilter)
    ? neverBilledNoteText(neverBilled) : '';
  const paidListNote = paidNote
    ? `<p class="qc-paid-note">${escapeHtml(paidNote)}</p>`
    : '';
  // Sharafat 10: the count of damaged records the pool skipped, shown
  // ledger-wide like the Sharafat 9 never-billed note — only when no
  // query and no mohalla narrow the list, never as a count of a
  // narrowed list.
  const skippedDamaged = countSkippedDamagedCustomers(state);
  const damagedNote = !String(query ?? '').trim()
    && !quickCollectMohallaFilterKey(mohallaFilter)
    ? skippedDamagedNoteText(skippedDamaged) : '';
  const damagedListNote = damagedNote
    ? `<p class="qc-paid-note">${escapeHtml(damagedNote)}</p>`
    : '';
  // SISP-77: same-name badges are computed against the FULL ledger (a
  // namesake with no dues still makes this pick ambiguous), then handed
  // to the list renderer keyed by customer id.
  const cap = Math.max(1, Math.floor(Number(options?.shownLimit) || 100));
  const nameIndex = customers.length ? buildSameNameIndex(state?.customers) : new Map();
  const byId = customers.length ? new Map((state?.customers ?? []).map((customer) => [customer.id, customer])) : new Map();
  const sameNameBadges = new Map(customers.slice(0, cap).map((entry) => [entry.id, sameNameBadgeHtml(state, byId.get(entry.id), new Date(), nameIndex)]));
  return {
    customers,
    allCollected,
    needsSetup,
    withoutFee,
    mohallaCounts,
    html: needsSetup
      ? damagedListNote + renderQuickCollectNeedsSetupHtml(withoutFee)
      : allCollected ? damagedListNote + renderQuickCollectAllCollectedHtml() : paidEmpty ? damagedListNote + renderQuickCollectPaidEmptyHtml(neverBilled) : paidListNote + damagedListNote + renderQuickCollectCustomerListHtml(customers, activeCustomerId, sameNameBadges, mohallaFilter, priorityById, options?.shownLimit, options?.draftCustomerIds ?? null)
  };
}

/**
 * QC-12: empty state for the Paid view when nobody is paid up yet.
 * The one-tap button returns to the Unpaid pool (same pattern as
 * the all-collected state's Show-all button).
 *
 * Sharafat 9: the old line claimed "Everyone still has a bill to
 * collect", which is false whenever a never-billed customer exists
 * — and the Paid view now excludes them, so the pool can be empty
 * while they exist. The line now says only what is true, and the
 * never-billed count rides along when there is one.
 *
 * @param {number} [neverBilled=0]
 * @returns {string}
 */
export function renderQuickCollectPaidEmptyHtml(neverBilled = 0) {
  const note = neverBilledNoteText(neverBilled);
  return `
      <div class="qc-empty-state qc-paid-empty" role="status">
        <span class="qc-empty-icon" aria-hidden="true">🧾</span>
        <h4>${escapeHtml(t('qc_empty_no_paid'))}</h4>
        <p>Nobody has a bill settled in full yet — switch the filter above to Unpaid to see who owes.</p>
        ${note ? `<p>${escapeHtml(note)}</p>` : ''}
        <button type="button" class="secondary-button qc-show-all-btn" data-qc-show-unpaid>Show unpaid customers</button>
      </div>
    `;
}

/**
 * Plan 556: the picker card's area line. A mohalla-less entry carries
 * 'Unassigned' (the QC-4 mohalla filter's key input — entryMohalla
 * reads mohalla || area — and the Field Mode zone grouping's input),
 * so the builder value stays and the card translates it at render,
 * the polish #14 pattern (splitAreaDisplay): the receipt convention
 * 'Not recorded' (polish #12), never a blank, never a guessed mohalla.
 */
function qcCardAreaDisplay(area) {
  const value = String(area ?? '').trim();
  return value && value !== 'Unassigned' ? value : t('qc_area_not_recorded');
}

// Batch11 QC: labels for the pure lookup/recent/mohalla modules,
// built from t() at render time so a language switch re-renders in
// the new language; the modules stay import-free with EN defaults.
function qcLookupLabels() {
  return {
    unassigned: t('qc_lookup_unassigned'),
    moreLetters: t('qc_lookup_more_letters'),
    moreMohalla: t('qc_lookup_more_mohalla'),
    pickAria: t('qc_lookup_pick_aria'),
    type: t('qc_lfd_type'),
    none: t('qc_lfd_none'),
    one: t('qc_lfd_one'),
    many: t('qc_lfd_many'),
    summary: t('qc_recent_summary'),
    duesNotRecorded: t('qc_recent_dues_not_recorded'),
    settled: t('qc_recent_settled'),
    due: t('qc_status_due'),
    summaryNone: t('qc_mohalla_summary_none'),
    summaryNonePlace: t('qc_mohalla_summary_none_place'),
    summaryOne: t('qc_mohalla_summary_one'),
    summaryOnePlace: t('qc_mohalla_summary_one_place'),
    summaryMany: t('qc_mohalla_summary_many'),
    summaryManyPlace: t('qc_mohalla_summary_many_place'),
    allCount: t('qc_mohalla_all_count'),
    allMohallas: t('qc_mohalla_all'),
    billDues: t('qc_bill_dues_line'),
    chargesDues: t('qc_charges_dues_line'),
    status: {
      Overdue: t('qc_status_overdue'),
      Due: t('qc_status_due'),
      'Paid up': t('qc_status_paid_up'),
      Suspended: t('prof_status_suspended'),
      New: t('qc_status_new'),
    },
  };
}

// QC DUE-badge emoji (user, 2026-11-21): the DUE pill picks its emoji
// from how much of the bill is still remaining — ⏰ at 100% (or when no
// total is known), ⏳ while more than a fifth is left, 🤏 once 80%+ is
// paid. Integer cents, per the Plan 543 money rule, so float dust can
// never flip the 20% boundary (remainingCents * 5 <= totalCents).
function dueBadgeEmoji(remainingRupees, totalBilledRupees) {
  const remainingCents = Math.round((remainingRupees ?? 0) * 100);
  const totalCents = Math.round((totalBilledRupees ?? 0) * 100);
  if (totalCents <= 0 || remainingCents >= totalCents) return '⏰';
  if (remainingCents * 5 <= totalCents) return '🤏';
  return '⏳';
}

// QC speed-pill emoji (user, 2026-11-22): the area + speed line on a
// picker card is a pill with the speed's own emoji before the speed —
// 🚲 3, 🏍 5, 🚁 10, 🚀 15, 🛸 29 Mbps (the flagship, faster than 15's
// rocket, so it takes the UFO, not the slower ✈️). Exact map first,
// then the speed bands (≤3 → 🚲, ≤5 → 🏍, ≤10 → 🚁, ≤15 → 🚀,
// >15 → 🛸) so a free-form custom speed is never emoji-less. The
// speed comes from resolvePackageSpeedMbps (catalogue lookup, then
// the Mbps regex), so 10 Mbps works even though it has no catalogue
// entry. Unparseable or missing package -> '' (no emoji, no pill —
// the plain area-only line stays).
const SPEED_EMOJI_BY_MBPS = { 3: '🚲', 5: '🏍', 10: '🚁', 15: '🚀', 29: '🛸' };

function speedEmojiForPackage(packageName) {
  const mbps = resolvePackageSpeedMbps({ packageSpeed: packageName });
  if (mbps === null) return '';
  if (SPEED_EMOJI_BY_MBPS[mbps]) return SPEED_EMOJI_BY_MBPS[mbps];
  if (mbps <= 3) return '🚲';
  if (mbps <= 5) return '🏍';
  if (mbps <= 10) return '🚁';
  if (mbps <= 15) return '🚀';
  return '🛸';
}

export function renderQuickCollectCustomerListHtml(customers, activeCustomerId = null, sameNameBadges = null, mohallaFilter = '', priorityById = null, shownLimit = 100, draftCustomerIds = null) {
  if (!customers || customers.length === 0) {
    // Plan 542: when a mohalla filter is what emptied the list, name
    // the mohalla and offer a one-tap clear — the generic message
    // never says so, so the operator does not know the filter is
    // what emptied it. The clear action itself lives on the list
    // container's click handler and clears only the mohalla filter.
    if (quickCollectMohallaFilterKey(mohallaFilter)) {
      const place = String(mohallaFilter).normalize('NFKC').replace(/\s+/gu, ' ').trim();
      return `
      <div class="qc-empty-state" role="status">
        <span class="qc-empty-icon" aria-hidden="true">🔍</span>
        <h4>${escapeHtml(t('qc_mohalla_summary_none_place', null, { place: quickCollectMohallaFilterKey(place) === 'unassigned' ? t('qc_lookup_unassigned') : place }))}</h4>
        <p>${escapeHtml(t('qc_mohalla_empty_hint'))}</p>
        <button type="button" class="secondary-button qc-clear-mohalla-btn" data-qc-clear-mohalla>${escapeHtml(t('qc_mohalla_clear'))}</button>
      </div>
    `;
    }
    // Plan 542: the old line promised a "3-digit phone" search that
    // does not exist — name-prefix needs 2+ letters, last-four
    // needs exactly 4 digits, and the main search matches a phone
    // substring. The guidance now names the real search rules:
    // name, #ID, phone number, area — the same four the search
    // box's own placeholder promises.
    return `
      <div class="qc-empty-state" role="status">
        <span class="qc-empty-icon" aria-hidden="true">🔍</span>
        <h4>${escapeHtml(t('qc_empty_no_match'))}</h4>
        <p>${escapeHtml(t('qc_empty_no_match_hint'))}</p>
      </div>
    `;
  }

  // Batch4 QC: render cap — first 100 cards, Show More adds 100.
  // The pool/order/search are untouched; only DOM cards are capped
  // so a long list stays fast on the phone. Enter still picks the
  // first visible card, exactly as before.
  const cap = Math.max(1, Math.floor(Number(shownLimit) || 100));
  const visibleCustomers = customers.slice(0, cap);
  const capFooter = customers.length > visibleCustomers.length
    ? `<p class="qc-list-cap-note">${escapeHtml(t('cust_roster_showing', null, { shown: visibleCustomers.length, total: customers.length }))}</p><button type="button" class="secondary-button qc-show-more-btn" data-qc-show-more>${escapeHtml(t('cust_roster_show_more'))}</button>`
    : '';
  return visibleCustomers.map(c => {
    const isSelected = c.id === activeCustomerId;
    const hasDues = c.totalDues > 0;
    const dueClass = hasDues ? 'qc-has-dues' : 'qc-settled';
    // QC-2: the existing dues-recovery score for this card — tier
    // badge + high-balance tier labels. Null when the scorer has no
    // row for the customer, and then nothing renders: missing data
    // is never shown as a value. The scorer's own first reason is
    // NOT rendered any more (QC Modal Fix): it printed the
    // truncated "Outstanding PKR X (+X amount…)" line under the
    // name, so the subtitle is "Mohalla • Package Name" instead.
    const cardPriority = qc2CardPriority(priorityById?.get(c.id));
    // QC True 1-Row Tightening (item A): the modal shows the SHORT
    // multi-month label ('2+ mos arrears') so the chips row fits one
    // line — the shared qc2_tier_multi_month value ('2+ months
    // arrears') stays for Field Mode, which renders the same map.
    const tierLabels = cardPriority
      ? cardPriority.tierKeys.map((key) => `<span class="qc2-tier-label">${escapeHtml(t(key === 'multi-month' ? 'qc2_tier_multi_month_short' : QC2_HIGH_BALANCE_TIER_LABEL_KEYS[key]))}</span>`).join('')
      : '';
    // Quick Collect CSS tightening (user instruction 2026-11-13):
    // the priority badge, the High-balance tag and the tier labels
    // sit in the .qc-card-chips row BELOW the identity + figures
    // row — this REVERSES the QC Modal Fix item 5 top-right seat
    // (.qc-card-right, deleted from this render) so the header and
    // the Outstanding figure share one row and two cards fit on
    // screen. The badge itself is still the scorer's tier, never
    // re-scored here; the High-balance tag beside it is the OTHER
    // half of item (5) — a card whose dues reach the "High ≥ 2k"
    // filter threshold shows why it sits in that filter even when
    // its scorer tier is Medium.
    const priorityTierClass = cardPriority ? `qc2-priority--${cardPriority.tier}` : '';
    // QC modal pills polish (2026-11-22): High + ≥2k renders ONE
    // unified pill ("🔥 High priority · ≥2k"), skipping the separate
    // tag. Medium + ≥2k keeps separate chips (D5); the label composes
    // from the existing keys (D6), no new i18n key.
    const isHighAndHighBalance = Boolean(cardPriority)
      && cardPriority.tier === 'high'
      && qc2HasHighBalance(c.totalDues);
    const priorityBadge = cardPriority
      ? isHighAndHighBalance
        ? `<span class="ds-chip ds-chip--danger qc2-badge--high qc-unified-priority">🔥 ${escapeHtml(t('qc2_priority_high'))} · ${escapeHtml(t('qc2_high_balance'))}</span>`
        : `<span class="${cardPriority.badgeClass} qc2-badge--${cardPriority.tier}">${escapeHtml(t(cardPriority.labelKey))}</span>`
      : '';
    const highBalanceTag = !isHighAndHighBalance && qc2HasHighBalance(c.totalDues)
      ? `<span class="qc2-high-balance-tag">${escapeHtml(t('qc2_high_balance'))}</span>`
      : '';
    // QC Modal Fix: the subtitle under the name is "Mohalla •
    // Package Name" — the mohalla from the pool entry's area and the
    // package name from its once-computed qc3 fields. The phone
    // leaves the subtitle: the Call button beside it already dials
    // the recorded number. A missing package name leaves just the
    // mohalla, never a guessed package.
    const packageName = typeof c.packageName === 'string' ? c.packageName.trim() : '';
    const speedEmoji = speedEmojiForPackage(packageName);
    // QC speed pill colour (user, 2026-12-02): the area + speed line is
    // two-tone — mohalla blue, package purple, mirroring the directory
    // card's area/package pills — so the subtitle is split into inner
    // spans (each part escaped). The outer span keeps its block
    // display: its nowrap + overflow + ellipsis is load-bearing, and
    // inner inline spans keep it. Area-only (no package) stays a plain
    // escaped string, no inner spans, no pill.
    const cardSubtitle = packageName
      ? `<span class="qc-speed-area">${escapeHtml(qcCardAreaDisplay(c.area))}</span> • <span class="qc-speed-package">${speedEmoji ? `${speedEmoji} ` : ''}${escapeHtml(packageName)}</span>` // speed pill: 🚲 3 · 🏍 5 · 🚁 10 · 🚀 15 · 🛸 29
      : escapeHtml(qcCardAreaDisplay(c.area));
    const dueLabel = hasDues
      ? `<strong class="qc-due-val">PKR ${c.totalDues.toLocaleString('en-PK')}</strong><span class="qc-due-tag">${dueBadgeEmoji(c.totalDues, c.totalBilled)} ${escapeHtml(t('qc3_due_tag'))}</span>`
      : `<strong class="qc-due-val qc-val-settled">PKR 0</strong><span class="qc-settled-tag">${escapeHtml(t('qc3_settled_tag'))}</span>`;
    // QC-3: the proposed customer card — the dues figure once, as
    // the bold "PKR X DUE" badge, and Call / Location / Collect
    // below. The fields come from the pool entry (qc3CardActions);
    // plain fixtures without them fall back honestly: no phone / no
    // pin disables that action — never a guessed figure or a fake
    // location.
    // QC Modal Overhaul 2: the Monthly package column is GONE from
    // the modal card — the dues badge already names the figure, and
    // the column cost a full KPI row per card. Field Mode keeps its
    // monthly figure (its own card render reads the pool's
    // monthlyPackage field, which stays), and the pool builder is
    // untouched.
    // QC Modal Fix: ONE compact action row — compact Call and
    // Location icon buttons on the left, the primary Collect button
    // on the right.
    // QC Modal Overhaul 2: Collect is plain "Collect" now — the dues
    // badge above it already names the figure, so naming it again
    // on the button was the second copy. Quick Collect polish
    // (2026-11-17, D3): a SETTLED customer gets '➕ Advance' instead —
    // it opens the form with the Advance tag + target month ticked
    // (the Advance guard in the submit handler refuses an untagged
    // save against a paid bill, so a plain Collect would bounce).
    // Both keep data-qc3-action="collect" — the handler opens the
    // form either way.
    // QC True 1-Row Tightening (item A): the modal's Location button
    // reads 'Map' (modal-only key qc3_location_short) so the action
    // row fits one line — the shared qc3_location value ('Location')
    // stays for Field Mode, which renders the same key.
    const callHref = c.callHref ?? null;
    const mapsUrl = c.mapsUrl ?? null;
    const collectLabel = hasDues ? t('qc3_collect') : t('qc3_collect_advance');
    const collectClass = hasDues ? 'qc3-collect' : 'qc3-advance';
    const actionsRow = `
      <div class="qc3-card-actions" role="group" aria-label="${escapeHtml(t('qc3_card_actions'))}">
        ${callHref
          ? `<a class="qc3-action-btn qc3-action-btn--icon qc3-action-btn--call" href="${escapeHtml(callHref)}" data-qc3-action="call" data-customer-id="${escapeHtml(c.id)}">${dsIcon('Phone', 18)} ${escapeHtml(t('qc3_call'))}</a>`
          : `<button type="button" class="qc3-action-btn qc3-action-btn--icon qc3-action-btn--call" data-qc3-action="call" data-customer-id="${escapeHtml(c.id)}" disabled aria-disabled="true" title="${escapeHtml(t('qc3_no_phone'))}">${dsIcon('Phone', 18)} ${escapeHtml(t('qc3_call'))}</button>`}
        ${mapsUrl
          ? `<a class="qc3-action-btn qc3-action-btn--icon qc3-action-btn--location" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener" data-qc3-action="location" data-customer-id="${escapeHtml(c.id)}">${dsIcon('MapPin', 18)} ${escapeHtml(t('qc3_location_short'))}</a>`
          : `<button type="button" class="qc3-action-btn qc3-action-btn--icon qc3-action-btn--location" data-qc3-action="location" data-customer-id="${escapeHtml(c.id)}" disabled aria-disabled="true" title="${escapeHtml(t('qc3_no_location'))}">${dsIcon('MapPin', 18)} ${escapeHtml(t('qc3_location_short'))}</button>`}
        ${hasDues ? billReminderButtonMarkup(c, 'qc3-action-btn qc3-action-btn--icon', null, `📩 ${t('qc3_bill_reminder')}`) : ''}
        <button type="button" class="qc3-action-btn ${collectClass}" data-qc3-action="collect" data-customer-id="${escapeHtml(c.id)}">${dsIcon('CreditCard', 18)} ${escapeHtml(collectLabel)}</button>
      </div>`;

    // QC Cash Modal Overhaul: the card is now a wrapper div so the Call / Location /
    // Collect row can sit beside the tap target — a button cannot
    // contain links or buttons. The wrapper keeps the .qc-customer-card
    // class, the data-customer-id and the selected / tier classes, so
    // the existing selectors, dark-theme rules and QC-2 accent still
    // apply; the inner main button is the tap-to-collect target.
    // Row 1 is one line: the identity ([ #N ] name) on the left and
    // the Outstanding figure on the right. Row 2 is the subtitle
    // (.qc-cust-meta, "Mohalla • Package Name") at full width — it
    // used to sit inside the narrow .qc-card-left and truncated on
    // every dues card; the full-width row fixes the subtitle. Row 3
    // is the chips row (.qc-card-chips) — priority badge,
    // High-balance tag and tier labels at 24px/11px — rendered only
    // when at least one chip exists.
    // Quick Collect polish (2026-11-17): Row 1/Row 2 does NOT fix
    // name truncation — the name is still capped by the figures on
    // Row 1 (SIKANDAR ABBASI needs 135px, gets 107px at 360px), so
    // long names still ellipsize; only the subtitle is fixed. The
    // name wraps to 2 lines (D8) to use the Row 1 height better.
    // Quick Collect CSS tightening (user instruction 2026-11-13):
    // this REVERSES three deliberate measured fixes — the badge's
    // top-right seat (QC Modal Fix item 5), the figures' own KPI row
    // (QC Cash Modal Overhaul: the row-1 squeeze used to clip
    // "Outstanding P..." above 360px and in RTL), and the wrap valve
    // (QC Modal Overhaul 2 fit-test C5) — so the harness must prove
    // the card at 360px AND 320px; see
    // tests/qc-customer-list-no-crush.test.js.
    // QC Modal Fix: the card also carries its priority tier class
    // (qc2-priority--high/medium/low) for the tier accent + tier
    // amount colour, and the subtitle is "Mohalla • Package Name".
    const reminderPill = hasDues ? billReminderStatusPillHtml(c) : '';
    // Batch15 QC: the charges part of the total, named on the card
    // (existing tier-label chip styling, no new class) so a
    // charges-only DUE figure never reads as a bill. Absent/zero
    // charges render exactly as before. The DUE badge emoji ratio
    // already falls back to ⏰ when totalBilled is 0 (charges-only).
    const chargesChip = Number(c.chargesDue) > 0
      ? `<span class="qc2-tier-label">${escapeHtml(t('qc_card_charges_line', null, { amount: `PKR ${Number(c.chargesDue).toLocaleString('en-PK')}` }))}</span>`
      : '';
    // Batch30 QC: an unsaved draft for this customer shows a Draft
    // chip on the picker card, so the operator sees it before
    // opening — the id list is the live draft map's keys.
    const draftChip = (Array.isArray(draftCustomerIds)
      ? draftCustomerIds.includes(c.id)
      : draftCustomerIds && typeof draftCustomerIds.has === 'function'
        ? draftCustomerIds.has(c.id) : false)
      ? quickCollectDraftChipHtml() : '';
    const chipsHtml = (priorityBadge || highBalanceTag || tierLabels || reminderPill || chargesChip || draftChip)
      ? `<div class="qc-card-chips">${priorityBadge}${highBalanceTag}${tierLabels}${chargesChip}${draftChip}${reminderPill}</div>`
      : '';
    return `
      <div class="qc-customer-card qc3-card ${dueClass} ${isSelected ? 'is-selected' : ''}${cardPriority && cardPriority.tierKeys.length > 0 ? ' qc2-tier-high' : ''}${priorityTierClass ? ` ${priorityTierClass}` : ''}"
           data-customer-id="${escapeHtml(c.id)}">
        <button type="button"
                class="qc3-card-main"
                data-customer-id="${escapeHtml(c.id)}"
                aria-label="${escapeHtml(t('qc_pick_aria', null, { number: c.customerNumber, name: c.name, area: qcCardAreaDisplay(c.area), amount: c.totalDues }))}">
          <div class="qc-card-left">
            <span class="qc-cust-num">#${escapeHtml(String(c.customerNumber))}</span>
            <div class="qc-cust-info">
              <span class="qc-cust-name">${escapeHtml(c.name)}</span>
              ${sameNameBadges?.get(c.id) ?? ''}
            </div>
          </div>
          <div class="qc3-figures">
            <span class="qc3-figure">
              <span class="qc3-figure-value">${dueLabel}</span>
            </span>
          </div>
          <span class="qc-cust-meta${speedEmoji ? ' qc-speed-pill' : ''}">${cardSubtitle}</span>
          ${chipsHtml}
        </button>
        ${actionsRow}
        <div class="package-reminder-row">${packageReminderButtonMarkup(c, 'qc3-action-btn package-reminder-btn')}</div>
      </div>
    `;
  }).join('') + capFooter;
}

/**
 * Polish 4: the Area / Location select for the success screen receipt.
 * Options are the app's own mohalla list (owner-provided standard
 * spellings), shown with their readable labels; the receipt's current
 * area is kept as an option when it is not one of them, so the current
 * value is never lost, and 'Unassigned' is the placeholder option.
 *
 * @param {string} currentArea
 * @param {string[]} [areaOptions]
 * @returns {string}
 */
export function quickCollectAreaSelectHtml(currentArea, areaOptions = sortMohallaNamesByNumberedOrder(DEFAULT_MOHALLAS)) {
  const seen = new Set();
  const options = [{ value: '', label: 'Unassigned' }];
  const push = (value, label) => {
    const key = String(value ?? '').trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    options.push({ value: String(value).trim(), label });
  };
  const current = String(currentArea ?? '').trim();
  // Plan 556: 'Not recorded' is the receipt convention for no area
  // (polish #12) — like 'Unassigned' it is not a place, so it is
  // never added as a saveable option; the placeholder stays selected.
  const currentCanon = current && current.toLowerCase() !== 'unassigned' && current.toLowerCase() !== 'not recorded' ? canonicalMohalla(current) : null;
  if (currentCanon) push(currentCanon.stored, currentCanon.label);
  for (const name of (Array.isArray(areaOptions) ? areaOptions : [])) {
    const canon = canonicalMohalla(name);
    if (canon) push(canon.stored, canon.label);
  }
  const selectedValue = currentCanon ? currentCanon.stored : '';
  const selectedKey = selectedValue.toLowerCase();
  return `<span class="qc-area-pill"><select id="quickCollectAreaSelect" class="qc-input qc-area-select" data-qc-area-select aria-label="Area / Location">${options.map((o) => `<option value="${escapeHtml(o.value)}"${o.value.toLowerCase() === selectedKey ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select><span class="qc-area-chevron" aria-hidden="true">${dsIcon('ChevronDown', 14)}</span></span>`;
}

/**
 * Generates receipt confirmation card markup for the success screen.
 *
 * @param {Object} receipt
 * @returns {string}
 */
/** LIVE FIX 3: which profile field the receipt's inline phone editor
 *  writes to — now defined in core.js beside whatsappPhoneFor so the
 *  Dues Recovery card's inline Add Phone reuses the same rule; this
 *  module re-exports it so the Live Fix 1 test import keeps working. */
export { receiptPhoneSaveField };

// QC success modal redesign (2026-12-03): the Date & Method row carries
// a logo mark + a colour-coded method badge (item 16), and the Mobile
// Number row is a tel: link with a WhatsApp icon (D-29). These helpers
// are pure and exported for the tests. The mark colours are LITERALS
// (#047857 / #dc2626), never the vars — the vars flip to pale in dark
// mode. The badge colours come verbatim from the existing .method-chip
// palettes (styles.css:12420-12456), so no new hex is added.
export function qcMethodMarkHtml(method) {
  const canonical = String(method || '').trim().toLowerCase();
  if (canonical === 'easypaisa') return '<span class="qc-method-mark qc-method-mark--easypaisa" aria-hidden="true">E</span>';
  if (canonical === 'jazzcash') return '<span class="qc-method-mark qc-method-mark--jazzcash" aria-hidden="true">J</span>';
  return '';
}

export function qcMethodBadgeClass(method) {
  const canonical = String(method || '').trim().toLowerCase();
  if (canonical === 'easypaisa') return 'qc-method-badge--easypaisa';
  if (canonical === 'jazzcash') return 'qc-method-badge--jazzcash';
  if (canonical === 'cash' || canonical.startsWith('cash ')) return 'qc-method-badge--cash';
  if (canonical === 'raast') return 'qc-method-badge--raast';
  if (canonical.includes('bank')) return 'qc-method-badge--bank';
  return 'qc-method-badge--other';
}

// Batch26 QC: one text seam for this batch's new i18n keys — the
// integrator adds the keys to nav-language.js (EN + UR, parity pin
// theirs); until a key lands, t() returns the key itself, so the
// English fallback (with the same {placeholders}) shows instead of a
// raw key. Once the key exists the translated string wins in both
// languages, exactly like every other t() call.
export function qcText(key, fallbackEn, params = {}) {
  const translated = t(key, null, params);
  if (translated !== key) return translated;
  return String(fallbackEn ?? '').replace(/\{(\w+)\}/g, (whole, name) => String(params?.[name] ?? ''));
}

// Batch26 QC: core.js throws plain English; the receipt editor and
// the submit catch map the known messages to i18n keys so Urdu mode
// never shows raw core English. An unmapped message returns null and
// the caller keeps its own fallback (never a raw engine error).
const QC_CORE_ERROR_KEYS = new Map([
  ['Transaction ID / last 6 digits is required for digital payments (or provide an override reason).', ['qc_err_digital_tid_required', 'Transaction ID / last 6 digits is required for digital payments (or provide an override reason).']],
  ['Choose a valid payment method.', ['qc_err_method_invalid', 'Choose a valid payment method.']],
  ['Enter a valid payment date.', ['qc_receipt_date_invalid', 'Enter a valid payment date.']],
  ['Payment date cannot be in the future.', ['bdate_future_error', 'Payment date cannot be in the future.']],
  ['Amount must be greater than zero.', ['qc_err_amount_positive', 'Amount must be greater than zero.']],
  ['Payment not found.', ['qc_err_payment_not_found', 'Payment not found.']],
  ['Customer not found.', ['qc_err_customer_not_found', 'Customer not found.']],
  ['Cannot correct a voided payment. Voided receipts are kept as history.', ['qc_receipt_split_voided', 'Cannot correct a voided payment. Voided receipts are kept as history.']],
  ['This receipt was already handed over from the shop, so its channel cannot be changed. Reverse the shop handover first.', ['qc_err_shop_settled_channel', 'This receipt was already handed over from the shop, so its channel cannot be changed. Reverse the shop handover first.']],
  ["Large cash payments need the owner's approval recorded.", ['qc_err_large_cash', "Large cash payments need the owner's approval recorded."]],
  ['A correction note can only be recorded on the day of the payment. Clear the note to change the payment date.', ['qc_err_correction_note_date', 'A correction note can only be recorded on the day of the payment. Clear the note to change the payment date.']],
  ['This payment settled ticket charges. Void it and record a fresh payment to change the amount.', ['qc_err_settled_ticket', 'This payment settled ticket charges. Void it and record a fresh payment to change the amount.']],
  ['This payment settled a speed boost charge. Void it and record a fresh payment to change the amount.', ['qc_err_settled_boost', 'This payment settled a speed boost charge. Void it and record a fresh payment to change the amount.']],
  ['This payment settled manual baqaya. Void it and record a fresh payment to change the amount.', ['qc_err_settled_baqaya', 'This payment settled manual baqaya. Void it and record a fresh payment to change the amount.']],
]);
export function quickCollectCoreErrorText(error) {
  const message = String(error?.message ?? error ?? '').trim();
  const hit = QC_CORE_ERROR_KEYS.get(message);
  if (hit) return qcText(hit[0], hit[1]);
  // assertPaymentNotReversed names the verb: "…so it cannot be
  // corrected. Undo the reversal first."
  if (/^This payment has a reversal recorded, so it cannot be \w+\. Undo the reversal first\.$/.test(message)) {
    return qcText('qc_err_reversed_payment', 'This payment has a reversal recorded, so it cannot be corrected. Undo the reversal first.');
  }
  return null;
}

// QC success modal redesign (2026-12-03, D-29): the mobile number is a
// tel: link (the number itself dials) with a WhatsApp icon beside it
// (wa.me/<digits>).
// Batch26 QC: the international form is the ONE canonical normalizer
// (form-validation.js normalizePakistaniWhatsAppPhone — the same rule
// core's usableWhatsAppDigits mirrors): 0092… canonicalises to 92…,
// 03… to 923…, and a landline or short number is NOT a WhatsApp
// number, so it returns '' and the card shows no wa.me link for it
// (before this, 0092300… became 92092300… and every saved string,
// landline or 5 digits, got a green wa.me link).
export function qcPhoneIntlDigits(phone) {
  const normalized = normalizePakistaniWhatsAppPhone(String(phone || ''));
  return normalized.valid ? normalized.intlDigits : '';
}

export function qcPhoneWhatsAppUsable(phone) {
  return qcPhoneIntlDigits(phone) !== '';
}

// Batch26 QC: validatePakistanPhone's specific English guidance,
// mapped to EN/UR lines so Urdu mode keeps the exact reason (bad
// characters vs incomplete vs wrong length), never raw English.
export function qcPhoneInvalidText(message) {
  const text = String(message ?? '').trim();
  if (text.startsWith('Only numbers, spaces, dashes')) {
    return qcText('qc_phone_chars_only', 'Only numbers, spaces, dashes, or a leading + are allowed.');
  }
  const incompletePk = text.match(/^Incomplete Pakistani number \((\d+)\/10 national digits\)\.$/);
  if (incompletePk) {
    return qcText('qc_phone_incomplete_pk', 'Incomplete Pakistani number ({count}/10 national digits).', { count: incompletePk[1] });
  }
  const incompleteLocal = text.match(/^Incomplete local number \((\d+)\/11 digits/);
  if (incompleteLocal) {
    return qcText('qc_phone_incomplete_local', 'Incomplete local number ({count}/11 digits, expected 03xx-xxxxxxx).', { count: incompleteLocal[1] });
  }
  if (text.startsWith('Invalid phone length')) {
    return qcText('qc_phone_invalid_length', 'Invalid phone length (expected 10 to 15 digits).');
  }
  return qcText('qc_receipt_phone_invalid', 'That number does not look right — check it and try again.');
}

// Batch26 QC: a number can be callable without being a WhatsApp
// number — a Pakistani landline (051…/021…/042…, 10–11 digits, or
// its 0092 form) dials fine, and an explicit +<country> number
// dials as written. Anything else (short, malformed) gets no tel:
// link at all, never a guessed one.
export function qcPhoneCallableDigits(phone) {
  const intl = qcPhoneIntlDigits(phone);
  if (intl) return intl;
  const raw = String(phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0092') && /^0092[2-9]\d{8,9}$/.test(digits)) return digits.slice(2);
  if (/^0[2-9]\d{8,9}$/.test(digits)) return `92${digits.slice(1)}`;
  if (raw.startsWith('+') && digits.length >= 7 && digits.length <= 15) return digits;
  return '';
}

export function qcPhoneTelHref(phone) {
  const callable = qcPhoneCallableDigits(phone);
  return callable ? `tel:+${callable}` : '';
}

export function renderQuickCollectReceiptCardHtml(receipt, { whatsappPhone, nextDueDateText, editingPhone = false, phoneEditValue = '', phoneEditError = '', editingDateMethod = false, dateMethodDateValue = '', dateMethodMethodValue = '', dateMethodTxnValue = '', dateMethodOverrideValue = '', dateMethodApproverValue = '', dateMethodError = '', dateMethodDupMessage = '', dateMethodDupReasonValue = '', editingNextDue = false, nextDueDateValue = '', nextDueError = '', editingCustomerName = false, customerNameEditValue = '', customerNameEditError = '' } = {}) {
  // Plan 565: the card reads the same canonical remaining figure as
  // the WhatsApp draft (payableRemaining ?? newTotalDues ??
  // newBalanceDue ?? 0) — payableRemaining is the most complete
  // (bills + pending ticket/addon/baqaya charges), the later fields
  // are the draft's own fallbacks. Plan 566: the figure is read
  // through firstFiniteRemainingPayable — a non-finite field falls
  // through to the next finite field, defaulting to 0.
  const remainingPayable = firstFiniteRemainingPayable(receipt);
  // QC receipt-modal overhaul (§4.3.2, decision (j)): the merged
  // Still-owed row below REPLACES the Remaining Balance row (PR #1332).
  // QC Success Card Polish (2026-11-13): the row is shown ONLY when the
  // Plan 565 figure is > 0 ("PKR X", amber, .has-balance) and HIDDEN
  // entirely when the customer is fully paid — the settled state is
  // stated by the still-owes pill, so no "Fully paid" row and no
  // "PKR 0" text ever appear on the card. When ticket/boost charges
  // are pending, the label reads the Plan 526 charged label — the same
  // label logic as successNextStepsHtml. (Plan 566 guards the figure
  // upstream via firstFiniteRemainingPayable, so it is finite here.)
  const chargesPending = successNextStepsChargesPending(receipt);
  const mergedOwedLabel = remainingPayable > 0 && chargesPending
    ? SUCCESS_NEXT_STEPS_STILL_OWED_CHARGES_TEXT
    : SUCCESS_NEXT_STEPS_STILL_OWED_TEXT;
  // QC Success Card Polish (2026-11-13) + Chief 2027-01-01: the
  // account's last 4 digits are their own small pill beside the
  // sender name, in plain words ("Account last 4 digit: 3310") —
  // never the code-like "…3310". The receipt already carries
  // senderTitle / senderDigits (stamped on the save path from the
  // stored payment); a receipt that only carries the combined
  // label falls back to it, pill-less, so the digits are never
  // printed twice. Title wins over the combined label so the
  // name is never printed twice either.
  const senderTitle = receipt.senderTitle ?? paymentSenderTitle(receipt);
  const senderDigits = receipt.senderDigits ?? paymentSenderDigits(receipt);
  const senderDisplay = senderTitle || receipt.senderLabel || '';
  const senderPillDigits = senderTitle ? senderDigits : (senderDisplay ? '' : senderDigits);
  // Chief 2027-01-01 tartib: this row sits directly under the
  // Customer row (built here, placed there in the return below).
  const senderRow = senderDisplay || senderPillDigits ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row" data-qc-receipt-sender>
          <span class="qc-receipt-label">${escapeHtml(isDigitalPaymentMethod(receipt.method) ? t('spay_sender_name_label') : qcText('qc_receipt_prev_sender_label', 'Previous sender name'))}</span>
          <strong class="qc-meta-val">${senderDisplay ? escapeHtml(senderDisplay) : ''}${senderPillDigits ? `<span class="qc-sender-digits-pill" dir="ltr"><bdi>Account last 4 digit: ${escapeHtml(senderPillDigits)}</bdi></span>` : ''}</strong>
        </div>` : '';
  // BUT HOUSE fix: the card shows the customer's mobile number — the
  // live-state resolution (whatsappPhone first, else the primary
  // phone) passed in by the caller, falling back to the receipt's
  // stamped primary phone, never the stamp alone: a whatsappPhone-only
  // customer would otherwise read "Not saved".
  // LIVE FIX 3: the row is SMART now — a saved number shows GREEN
  // (qc-phone-saved, the card's success-green token) with a Change
  // button; no number reads "Not saved" with an "Add number" button
  // (only when the receipt carries a customerId — without one there is
  // nobody to edit). Either button opens an INLINE editor on the card
  // itself (input + Save / Cancel, no jump to the profile edit); the
  // editor is wired by delegation on the card container.
  const displayPhone = String(whatsappPhone || '').trim() || String(receipt.phone || '').trim();
  // QC success rows pill (user, 2026-11-21): the Mobile Number row
  // leaves the two-column grid and becomes a full-width pill row in
  // the Amount Collected style — the Change / Add number action sits
  // INLINE inside the value (right after the number), not on its own
  // line; the editor state (input + Save/Cancel + error) still lives
  // in the same value slot and expands the pill row while editing.
  // QC success modal redesign (2026-12-03, item 1 + D-29 + D-Add-number):
  // the Mobile Number row is a compact container row (no pill border);
  // a saved number is a tel: link (the number itself dials) with a copy
  // button and a WhatsApp icon beside it, plus a Change pill; no number
  // reads "Not saved" with an "Add number" pill (the only way to add a
  // number). The editor keeps the input + Save/Cancel inside the value.
  // Batch26 QC: green + wa.me ONLY for a usable WhatsApp number. A
  // callable landline keeps its tel: link but reads as a warning
  // with the Change pill; a short/malformed number gets neither
  // link, only the warning + Change — never green "saved".
  const phoneWhatsAppDigits = displayPhone ? qcPhoneIntlDigits(displayPhone) : '';
  const phoneTelHref = displayPhone ? qcPhoneTelHref(displayPhone) : '';
  const phoneWarning = displayPhone && !phoneWhatsAppDigits
    ? `<span class="qc-phone-error" data-qc-phone-warning role="alert">${escapeHtml(qcText(phoneTelHref ? 'qc_phone_not_whatsapp' : 'qc_phone_not_usable', phoneTelHref ? 'Not a WhatsApp number — check it' : 'This number does not look usable — check it'))}</span>`
    : '';
  const phoneValueHtml = displayPhone
    ? `<strong class="qc-meta-val${phoneWhatsAppDigits ? ' qc-phone-saved' : ''}">${phoneTelHref ? `<a class="qc-phone-link" href="${escapeHtml(phoneTelHref)}" dir="ltr">${escapeHtml(displayPhone)}</a>` : `<span dir="ltr">${escapeHtml(displayPhone)}</span>`} <button type="button" class="qc-copy-btn copy-btn" data-qc-copy="${escapeHtml(displayPhone)}" aria-label="Copy mobile number">⧉</button>${phoneWhatsAppDigits ? ` <a class="qc-wa-icon" href="https://wa.me/${escapeHtml(phoneWhatsAppDigits)}" target="_blank" rel="noopener" aria-label="WhatsApp customer">${dsIcon('MessageCircle', 15)}</a>` : ''}${receipt.customerId ? ` <button type="button" class="qc-change-pill change-btn" data-qc-edit-phone>Change</button>` : ''}${phoneWarning}</strong>`
    : `<strong class="qc-meta-val">Not saved${receipt.customerId ? ` <button type="button" class="qc-change-pill change-btn" data-qc-add-phone>Add number</button>` : ''}</strong>`;
  const phoneRow = editingPhone ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row" data-qc-receipt-phone>
          <span class="qc-receipt-label">Mobile Number</span>
          <span class="qc-meta-val">
            <input class="qc-input qc-phone-input" data-qc-phone-input type="tel" inputmode="tel" maxlength="40" value="${escapeHtml(phoneEditValue)}" placeholder="03012345678" aria-label="Mobile number" />
            ${phoneEditError ? `<span class="qc-phone-error" data-qc-phone-error role="alert">${escapeHtml(phoneEditError)}</span>` : ''}
            <span class="qc-phone-actions">
              <button type="button" class="secondary-button" data-qc-phone-save>Save</button>
              <button type="button" class="text-button" data-qc-phone-cancel>Cancel</button>
            </span>
          </span>
        </div>` : `
        <div class="qc-receipt-amount-row qc-receipt-detail-row" data-qc-receipt-phone>
          <span class="qc-receipt-label">Mobile Number</span>
          ${phoneValueHtml}
        </div>`;
  // QC success card polish (2026-11-29): the Date & Method row and
  // the Next due date row each carry a Change button exactly like the
  // Mobile Number row's (only when the receipt carries a customerId
  // — without one there is nobody to edit). Change opens an INLINE
  // editor on the card itself (date + method / date + Save / Cancel,
  // no jump anywhere); the editor state rides in the closure next to
  // the phone editor's, and Save writes through the canonical paths
  // (correctPayment for date/method, updateCustomerProfile for the
  // next-due override) — the card is never a display-only override.
  // The date input caps at today (a payment cannot be dated in the
  // future); the next-due input floors at tomorrow (an override must
  // be strictly after today). The method select lists PAYMENT_METHODS
  // plus the Sharafat-80 legacy option when the stored method left
  // the list, so a save never silently rewrites it to Cash.
  // QC success modal redesign (2026-12-03, items 1, 4, 16): the Date &
  // Method row is a compact container row; the method is a colour-coded
  // badge CONTAINING the logo mark (Easypaisa "E", JazzCash "J"), which
  // replaces the " · " separator — no orphaned dot after the date. The
  // Change button is the subtle pill. The editor keeps date + method +
  // Save/Cancel inside the value.
  const todayStr = getPakistanLocalDate();
  const tomorrowStr = getPakistanLocalDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const dateMethodRow = editingDateMethod ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Date &amp; Method</span>
          <span class="qc-meta-val">
            <input class="qc-input" data-qc-datemethod-date type="date" max="${todayStr}" value="${escapeHtml(dateMethodDateValue)}" aria-label="Payment date" />
            <select class="qc-input" data-qc-datemethod-method aria-label="Payment method">${PAYMENT_METHODS.map(method => `<option value="${escapeHtml(method)}" ${method === dateMethodMethodValue ? 'selected' : ''}>${escapeHtml(method)}</option>`).join('')}${receipt.method && !PAYMENT_METHODS.includes(receipt.method) ? `<option value="${escapeHtml(receipt.method)}" ${receipt.method === dateMethodMethodValue ? 'selected' : ''}>${escapeHtml(receipt.method)}</option>` : ''}</select>
            ${isDigitalPaymentMethod(dateMethodMethodValue) ? `<input class="qc-input" data-qc-datemethod-txn type="text" maxlength="64" value="${escapeHtml(dateMethodTxnValue)}" placeholder="${escapeHtml(t('qc_tid_placeholder'))}" aria-label="${escapeHtml(t('reassign_tid_label'))}" />
            <input class="qc-input" data-qc-datemethod-override type="text" maxlength="100" value="${escapeHtml(dateMethodOverrideValue)}" placeholder="${escapeHtml(t('reassign_override_label'))}" aria-label="${escapeHtml(t('reassign_override_label'))}" />` : ''}
            ${dateMethodMethodValue && requiresLargeCashApproval(isCashPaymentMethod(dateMethodMethodValue), Math.round(Number(receipt.amount) * 100), LARGE_CASH_DEFAULT_THRESHOLD_CENTS) ? `<input class="qc-input" data-qc-datemethod-approver type="text" maxlength="100" value="${escapeHtml(dateMethodApproverValue)}" placeholder="${escapeHtml(qcText('qc_receipt_large_cash_approver_label', 'Approved by (owner)'))}" aria-label="${escapeHtml(qcText('qc_receipt_large_cash_approver_label', 'Approved by (owner)'))}" />` : ''}
            ${dateMethodError ? `<span class="qc-phone-error" data-qc-datemethod-error role="alert">${escapeHtml(dateMethodError)}</span>` : ''}
            ${dateMethodDupMessage ? `<span class="qc-dup-warning" data-qc-datemethod-dup role="alert">
              <strong>${escapeHtml(t('qc_dup_confirm_title'))}</strong>
              <span data-qc-datemethod-dup-message>${escapeHtml(dateMethodDupMessage)}</span>
              <input class="qc-input" data-qc-datemethod-dup-reason type="text" maxlength="100" value="${escapeHtml(dateMethodDupReasonValue)}" placeholder="${escapeHtml(t('qc_dup_reason_title'))}" aria-label="${escapeHtml(t('qc_dup_reason_title'))}" />
              <span class="qc-phone-actions">
                <button type="button" class="secondary-button" data-qc-datemethod-dup-proceed${dateMethodDupReasonValue.trim() ? '' : ' disabled'}>${escapeHtml(t('qc_dup_save_anyway'))}</button>
                <button type="button" class="text-button" data-qc-datemethod-dup-cancel>Cancel</button>
              </span>
            </span>` : ''}
            <span class="qc-phone-actions">
              <button type="button" class="secondary-button" data-qc-datemethod-save>Save</button>
              <button type="button" class="text-button" data-qc-datemethod-cancel>Cancel</button>
            </span>
          </span>
        </div>` : `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Date &amp; Method</span>
          <strong class="qc-meta-val">${escapeHtml(formatQcReceiptDate(receipt.date))} <span class="qc-method-badge ${qcMethodBadgeClass(receipt.method)}${qcMethodMarkHtml(receipt.method) ? '' : ' qc-method-badge--nomark'}">${qcMethodMarkHtml(receipt.method)}${escapeHtml(receipt.method)}</span>${receipt.customerId ? ` <button type="button" class="qc-change-pill change-btn" data-qc-edit-datemethod>Change</button>` : ''}</strong>
        </div>`;
  // QC success modal redesign (2026-12-03, items 1 + 26): the Next due
  // date row is a compact container row; a real date renders inside the
  // subtle blue date pill (2px 6px — D-26, measured: the value is 150px
  // in a 147px slot, so the spec's 2px 8px would wrap it), while the
  // no-due fallback text renders plain, pill-less. The Change button is
  // the subtle pill. The editor keeps date + Save/Cancel/Reset inside
  // the value.
  const nextDueRow = editingNextDue ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Next due date</span>
          <span class="qc-meta-val">
            <input class="qc-input" data-qc-nextdue-input type="date" min="${tomorrowStr}" value="${escapeHtml(nextDueDateValue)}" aria-label="Next due date" />
            ${nextDueError ? `<span class="qc-phone-error" data-qc-nextdue-error role="alert">${escapeHtml(nextDueError)}</span>` : ''}
            <span class="qc-phone-actions">
              <button type="button" class="secondary-button" data-qc-nextdue-save>Save</button>
              <button type="button" class="text-button" data-qc-nextdue-cancel>Cancel</button>
              <button type="button" class="text-button" data-qc-nextdue-reset>Reset to auto</button>
            </span>
          </span>
        </div>` : `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Next due date</span>
          <strong class="qc-meta-val">${nextDueDateText ? `<span class="qc-nextdue-pill">${escapeHtml(nextDueDateText)}</span>` : escapeHtml(SUCCESS_NEXT_STEPS_NO_DUE_DATE_TEXT)}${receipt.customerId ? ` <button type="button" class="qc-change-pill change-btn" data-qc-edit-nextdue>Change</button>` : ''}</strong>
        </div>`;
  // Month name: the BILL month being paid ("2026-11" → "November"),
  // never the device clock — an October payment recorded in November
  // reads October. monthName returns '' for a missing/invalid month,
  // so the row renders only for a valid bill month.
  const billMonthName = monthName(receipt.billingMonth || receipt.month);
  // SISP-43: ticket charges settled by this receipt, one row per ticket.
  // QC success modal redesign (2026-12-03): the grid leftovers render
  // as container rows now (the .qc-receipt-grid div is gone) — same
  // label/value, same order.
  const ticketChargeRows = (Array.isArray(receipt.ticketCharges) ? receipt.ticketCharges : []).map(line => `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Murammat / Material Charge (${escapeHtml(line.ticketId)})</span>
          <strong class="qc-meta-val">PKR ${formatReceiptMoneyFigure(line.amount)}</strong>
        </div>`).join('');
  // SISP-106: boost fees settled by this receipt, one row per boost.
  const addonChargeRows = (Array.isArray(receipt.addonCharges) ? receipt.addonCharges : []).map(line => `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Speed Boost / سپیڈ بوسٹ (${escapeHtml(line.boostId)})</span>
          <strong class="qc-meta-val">PKR ${formatReceiptMoneyFigure(line.amount)}</strong>
        </div>`).join('');
  // Owner feature (2026-10-29): manual baqaya settled by this receipt,
  // one row per entry.
  const baqayaRows = (Array.isArray(receipt.manualBaqayaSettlements) ? receipt.manualBaqayaSettlements : []).map(line => `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">${escapeHtml(t('baqaya_receipt_line', null, { id: line.entryId }))}</span>

          <strong class="qc-meta-val">PKR ${formatReceiptMoneyFigure(line.amount)}</strong>
        </div>`).join('');
  return `
    <div class="qc-receipt-card" role="region" aria-label="Payment Receipt Slip">
      <!-- QC success modal redesign (2026-12-03, D-hero (b)): the hero
           REPLACES the two top pill rows — the amount is a 1.75rem hero
           figure and the receipt number is a compact secondary badge
           carrying the copy button. No duplication: the two pill rows
           are gone, their values live here. -->
      <div class="qc-hero">
        <strong class="qc-hero-amount">PKR ${formatReceiptMoneyFigure(receipt.amount)}</strong>
        <span class="qc-receipt-badge">Receipt ${escapeHtml(formatReceiptDisplayNumber(receipt))} <button type="button" class="qc-copy-btn copy-btn" data-qc-copy="${escapeHtml(formatReceiptDisplayNumber(receipt))}" aria-label="Copy receipt number">⧉</button></span>
      </div>

      <!-- QC success modal redesign (2026-12-03, item 1): ONE clean card
           container replaces the individual 999px pill borders — each
           row is a compact flex item with a hairline divider. Row order
           (D-hero (b)): hero first, then the six detail rows in the
           order the prep fixes, then the grid leftovers in their old
           order. (No row labels, dates, or amounts in this comment: the
           tests find rows by their label text, and a literal here would
           shadow the real row.) -->
      <div class="qc-summary-container">
        <!-- QC success modal redesign (2026-12-03, items 3, 23, 33):
             the customer row keeps ONE row (label left; the orange
             number badge + name + crown grouped right). The name is
             charcoal now — the golden class is dropped on the single
             card (the split card keeps it, D-split). The crown emoji is
             a gold crown badge with a crown SVG (D-23: SVG alone, no
             extra word — the crown is unconditional, so an extra word
             would be false; a deliberate change to the blessed #1623/#1635
             crown detail). The number badge is digits-only, restyled
             as an Account ID pill by CSS (D-33). -->
        <!-- QC success modal 6 fixes, item 6: the Customer row
             carries a pencil (✎) beside the name, before the crown
             badge — the same Change pattern as the phone / date /
             next-due rows. The pencil shows only when the receipt
             carries a customerId (without one there is nobody to
             edit). Clicking it swaps the value for an inline name
             editor (input + Save / Cancel); Save writes the CUSTOMER
             RECORD via updateCustomerProfile (like the phone edit), so
             the corrected name sticks everywhere — directory, future
             receipts, profile — never a receipt-only display override.
             The aria-label reuses the existing prof_edit_name_title
             key (no new i18n key). -->
        ${editingCustomerName ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row qc-cust-two-line">
          <div class="qc-cust-top">
            <span class="qc-receipt-label">Customer</span>
            <span class="qc-cust-right">${receipt.customerNumber !== undefined && receipt.customerNumber !== null && String(receipt.customerNumber) !== '' ? `<span class="qc-num-badge">${escapeHtml(String(receipt.customerNumber))}</span>` : ''}<span class="qc-vip-badge" aria-hidden="true">${dsIcon('Crown', 12)}</span></span>
          </div>
          <div class="qc-cust-fullname">
            <input class="qc-input" data-qc-customer-name-input type="text" maxlength="100" value="${escapeHtml(customerNameEditValue)}" aria-label="Customer name" />
            ${customerNameEditError ? `<span class="qc-phone-error" data-qc-customer-name-error role="alert">${escapeHtml(customerNameEditError)}</span>` : ''}
            <span class="qc-phone-actions">
              <button type="button" class="secondary-button" data-qc-customer-name-save>Save</button>
              <button type="button" class="text-button" data-qc-customer-name-cancel>Cancel</button>
            </span>
          </div>
        </div>` : `
        <div class="qc-receipt-amount-row qc-receipt-detail-row qc-cust-two-line">
          <div class="qc-cust-top">
            <span class="qc-receipt-label">Customer</span>
            <span class="qc-cust-right">${receipt.customerNumber !== undefined && receipt.customerNumber !== null && String(receipt.customerNumber) !== '' ? `<span class="qc-num-badge">${escapeHtml(String(receipt.customerNumber))}</span>` : ''}${receipt.customerId ? `<button type="button" class="qc-change-pill change-btn qc-name-edit-btn" data-qc-edit-customer-name aria-label="${escapeHtml(t('prof_edit_name_title'))}">${dsIcon('Pencil', 12)}</button>` : ''}<span class="qc-vip-badge" aria-hidden="true">${dsIcon('Crown', 12)}</span></span>
          </div>
          <div class="qc-cust-fullname">${escapeHtml(receipt.customerName)}</div>
        </div>`}
        ${senderRow}
        ${dateMethodRow}
        ${nextDueRow}
        ${phoneRow}
        ${billMonthName ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Month</span>
          <strong class="qc-meta-val">${escapeHtml(billMonthName)}</strong>
        </div>` : ''}
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Area / Location</span>
          ${quickCollectAreaSelectHtml(receipt.area)}
        </div>
        ${receipt.connection ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Connection</span>
          <strong class="qc-meta-val">${escapeHtml(receipt.connection)}</strong>
        </div>` : ''}
        ${ticketChargeRows}
        ${formatRemainderWaadaLine(receipt) ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">${escapeHtml(t('remwaada_receipt_label'))}</span>
          <strong class="qc-meta-val">🤝 ${escapeHtml(formatRemainderWaadaLine(receipt))}</strong>
        </div>` : ''}
        ${Number(receipt.advanceCreditGenerated) > 0 ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">🪙 ${escapeHtml(t('khula_credit_row'))}</span>
          <strong class="qc-meta-val">PKR ${formatReceiptMoneyFigure(receipt.advanceCreditGenerated)}</strong>
        </div>` : ''}
        ${addonChargeRows}
        ${Number(receipt.waivedAmount) > 0 ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Late Fee</span>
          <strong class="qc-meta-val">🎟️ ${escapeHtml(t('lfw_card', null, { amount: `PKR ${formatReceiptMoneyFigure(receipt.waivedAmount)}` }))}</strong>
        </div>` : ''}
        ${Number(receipt.salesTaxCents) > 0 ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">🧾 ${escapeHtml(SALES_TAX_RECEIPT_LABEL)}</span>
          <strong class="qc-meta-val">PKR ${formatReceiptMoneyFigure(receipt.salesTaxCents / 100)}</strong>
        </div>` : ''}
        ${baqayaRows}

        ${receipt.packageAutoSet ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Package</span>
          <strong class="qc-meta-val">📦 ${escapeHtml(t('pkg_auto_set_note', null, { amount: formatReceiptMoneyFigure(receipt.packageAutoSet.fee) }))}</strong>
        </div>` : ''}
        ${remainingPayable > 0 ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">${escapeHtml(mergedOwedLabel)}</span>
          <strong class="qc-meta-val has-balance">PKR ${formatReceiptMoneyFigure(remainingPayable)}</strong>
        </div>` : ''}
        ${Number(receipt.futureBill) > 0 ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row" data-qc-receipt-future-bill>
          <span class="qc-receipt-label">📅 ${escapeHtml(t('qc_head_future_bill', null, { month: receipt.futureMonth ? monthLabel(receipt.futureMonth) : '', amount: `PKR ${formatReceiptMoneyFigure(receipt.futureBill)}` }))}</span>
        </div>` : ''}
        ${receipt.referenceOverrideReason ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">${escapeHtml(isDigitalPaymentMethod(receipt.method) ? 'Ref Note / Override' : qcText('qc_receipt_prev_ref_note_label', 'Previous Ref Note / Override'))}</span>
          <strong class="qc-meta-val">${escapeHtml(receipt.referenceOverrideReason)}</strong>
        </div>` : ''}
        ${receipt.screenshot ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Attached Screenshot</span>
          <img src="${escapeHtml(receipt.screenshot)}" alt="Payment proof" class="qc-proof-img">
        </div>` : ''}
        ${receipt.paidBy ? `
        <div class="qc-receipt-amount-row qc-receipt-detail-row">
          <span class="qc-receipt-label">Paid By / Note</span>
          <strong class="qc-meta-val">${escapeHtml(receipt.paidBy)}</strong>
        </div>` : ''}
      </div>
      <!-- QC success modal redesign (2026-12-03, item 6 + D-32): the
           transaction-id section is its own clean rounded monospace
           container, SEPARATE from the summary container. EXACTLY ONE
           block renders — the filled block when a TID exists, the dashed
           empty state (with the translated placeholder) on a Cash
           payment with no TID. The filled block keeps the txnid hook.
           Batch26 QC: a digital-to-Cash correction keeps the old TID
           on the record as arrival history (SISP-156, never silently
           deleted) — on a non-digital receipt its label now says
           "Previous …" (same for the sender / override rows above),
           so the stamp never reads as this cash payment's own TID. -->
      ${receipt.transactionId ? `
      <div class="qc-tid-block" data-qc-receipt-txnid>
        <span class="qc-tid-label">${escapeHtml(isDigitalPaymentMethod(receipt.method) ? 'Transaction ID / Ref' : qcText('qc_receipt_prev_tid_label', 'Previous Transaction ID / Ref'))}</span>
        <!-- QC success modal 6 fixes, bug 5: the TID block carries
             the same compact one-tap copy button as the Receipt badge,
             the Mobile row and the Urdu box — the delegated
             [data-qc-copy] handler serves it, no new handler. The
             empty block gets no button (nothing to copy). -->
        <span class="qc-tid-value-row"><code class="qc-tid-value">${escapeHtml(receipt.transactionId)}</code> <button type="button" class="qc-copy-btn copy-btn" data-qc-copy="${escapeHtml(receipt.transactionId)}" aria-label="Copy transaction ID">⧉</button></span>
      </div>` : `
      <div class="qc-tid-block qc-tid-block--empty">
        <span class="qc-tid-label">Transaction ID / Ref</span>
        <span class="qc-tid-empty">${escapeHtml(t('qc_tid_placeholder'))}</span>
      </div>`}
    </div>
  `;
}

/**
 * OWNER-CASH-SHOP (2026-10-31): the Quick Collect "Cash received at"
 * choices. First is Owner Office — cash handed over at the owner's own
 * office, recorded as plain 'Cash' and selected by default whenever the
 * form opens or Cash is (re)selected. Then one choice per DISTINCT
 * canonical shop collector derived from PAYMENT_METHODS through
 * shop-settlement's shopCollectorMethods — never a hardcoded list, so a
 * future "Cash at X shop" method surfaces as its own chip automatically.
 * Each shop choice carries the exact method string the save records.
 */
export function quickCollectShopChoices() {
  return [
    { key: 'office', shop: null, method: 'Cash', labelKey: 'cashshop_owner_office', label: null },
    ...shopCollectorMethods(PAYMENT_METHODS).map(({ shop, method }) => ({
      key: `shop:${shop}`,
      shop,
      method,
      labelKey: null,
      label: shop
    }))
  ];
}

/**
 * Sets up and manages the Quick Collect Modal Dialog controller.
 *
 * @param {Object} options
 * @param {Function} options.getState
 * @param {Function} options.onSaveState
 * @param {Function} options.onToast
 * @param {Function} [options.onSelectCustomer]
 * @param {Function} [options.onCollected] - SISP-187: called exactly once after a payment is actually saved in the submit flow (never on cancel, dismiss or undo).
 * @param {Function} [options.onPaymentRecorded] - Receipt screenshot history: called with { customerId, month, paymentId, source: 'qc' } for each payment actually saved (single + both split legs), so its receipt PNG re-renders 15s later. Optional: without it no image is scheduled.
 * @param {Function} [options.onPaymentRemoved] - Receipt screenshot history: called with the payment id whenever an undo or reversal removes a payment, so its saved image drops with it (D5 cascade). Optional.
 * @returns {Object} Controller with { open, close, selectAndOpen, openOneScreen, isOpen, getState, commitState, refresh }
 */
export function setupQuickCollectModal({
  getState,
  onSaveState,
  onToast,
  onSelectCustomer,
  onEditCustomer,
  onCollected,
  onPaymentRecorded,
  onPaymentRemoved,
  // Batch 20: retire the host's floating Undo offer for a payment
  // that was just reversed (or followed by a second-connection
  // payment) — the host toast must never delete it afterwards.
  // Optional: without it the in-dialog undos still clear each other.
  onUndoOfferRetire,
  loadHandlingNotes,
  loadCollectionPromises,
  // Plan 449: the host's billing-link loader, read fresh whenever
  // the second-connection step renders — a customer with an active
  // link offers the other connection after the first payment. The
  // option is optional: without it the step simply never shows.
  loadBillingLinks,
  // Polish #22: the host's next-due-date fallback loader — the
  // next bill month's due date under the customer's own billing
  // cycle, read fresh when the success screen renders. The
  // option is optional: without it the success screen keeps its
  // old "not recorded" line when nothing is owed.
  nextDueDateFallback,
  // Sharafat 64: the remainder-waada mirror goes through the single
  // writer — the host reads the record store and saves the mirrored
  // list; the modal never writes localStorage for it itself.
  getWadaRecords,
  onWadaRecords,
  // Photo se Hisaab advanced: the host opens the payment-receipt
  // scanner from the form step; the scanner's onPrefill fills the
  // form through prefillFromScan. Optional: without it the scan
  // button simply does nothing.
  onScanReceipt
}) {
  const modal = document.getElementById('quickCollectModal');
  if (!modal) {
    return {
      open: () => {},
      close: () => {},
      selectAndOpen: () => {},
      openOneScreen: () => {},
      prefillFromScan: () => {},
      isOpen: () => false,
      getState: () => getState(),
      commitState: (nextState) => (typeof onSaveState === 'function' ? onSaveState(nextState) !== false : true),
      refresh: () => {}
    };
  }

  // Elements
  const closeBtn = document.getElementById('closeQuickCollectModalBtn');
  const stepPick = document.getElementById('quickCollectStepPick');
  const stepForm = document.getElementById('quickCollectStepForm');
  const stepSuccess = document.getElementById('quickCollectStepSuccess');
  // Plan 382: the save confirmation step between the form and the
  // success screen (null when the host page predates it).
  const stepConfirm = document.getElementById('quickCollectStepConfirm');
  // Plan 426: the one-screen payment step — customer, amount, method,
  // save on one screen (null when the host page predates it).
  const stepOneScreen = document.getElementById('quickCollectStepOneScreen');
  const openOneScreenBtn = document.getElementById('quickCollectOpenOneScreenBtn');

  const searchInput = document.getElementById('quickCollectSearchInput');
  const searchClearBtn = document.getElementById('quickCollectSearchClearBtn');
  // Voice payment (Option 1): mic button beside the search input (null
  // when the host page predates it).
  const voiceMicBtn = document.getElementById('quickCollectVoiceMicBtn');
  // Plan 427: the live name-prefix lookup list (null when the host
  // page predates it) — matching customers appear after two or more
  // letters, in name order, with name and mohalla.
  const namePrefixList = document.getElementById('nplNamePrefixList');
  // Plan 441: the last-four-digits lookup list (null when the host
  // page predates it) — four typed digits list every customer
  // whose number ends with them, in name order, with name and mohalla.
  const lastFourList = document.getElementById('lfdLastFourList');
  // Plan 446: the mohalla filter select and its plain-words count
  // line on the picker step (null when the host page predates
  // them) — one mohalla narrows the list to its customers with
  // dues, in name order; clearing it returns the full list.
  const mohallaFilterSelect = document.getElementById('mhfMohallaFilter');
  const mohallaFilterSummary = document.getElementById('mhfMohallaFilterSummary');
  // QC-2: the sort-order dropdown above the picker search (null
  // when the host page predates it) — Highest dues first / Oldest
  // due first; it re-orders the same pool, never the pool itself.
  // Class-found, no new element id.
  const sortOrderSelect = modal.querySelector('[data-qc-sort-order]');
  // Plan 428: the recent-customers quick-pick row (null when the
  // host page predates it) — the last ten customers collected from,
  // latest first, with name, mohalla and dues.
  const recentQuickPickList = document.getElementById('rqpRecentQuickPick');
  const customerListContainer = document.getElementById('quickCollectCustomerList');
  const filterChips = modal.querySelectorAll('.quick-collect-filter-chip');
  const duesCountEl = document.getElementById('quickCollectDuesCount');
  const highDuesCountEl = document.getElementById('quickCollectHighDuesCount');
  const allCountEl = document.getElementById('quickCollectAllCount');
  // QC True 1-Row Tightening (item A): the 4th pill 'Paid' shows its
  // pool count like its three siblings (the deleted dropdown never
  // showed one — the pill does, so the operator can see the pool).
  const paidCountEl = document.getElementById('quickCollectPaidCount');

  // Form Elements
  const backToPickBtn = document.getElementById('quickCollectBackToPickBtn');
  const customerHeader = document.getElementById('quickCollectCustomerHeader');
  const paymentForm = document.getElementById('quickCollectPaymentForm');
  const amountInput = document.getElementById('quickCollectAmountInput');
  const dateInput = document.getElementById('quickCollectDateInput');
  // Plan 631: the date label's text span (null when the host page
  // predates it) — the label reads "Payment date (today)" when the
  // field holds today, "Payment Date (PKT)" otherwise.
  const dateLabel = typeof document !== 'undefined' ? document.getElementById('quickCollectDateLabel') : null;
  const methodSelect = document.getElementById('quickCollectMethodSelect');
  // Plan 438: the Other button — reveals the full method list for
  // anything the three big buttons do not cover (null when the host
  // page predates it).
  const bigWalletOtherBtn = document.getElementById('bwbOtherMethodBtn');
  const monthSelect = document.getElementById('quickCollectMonthSelect');
  const paidByInput = document.getElementById('quickCollectPaidByInput');
  // Plan 379: the collection note field (null when the host page
  // predates it) — who collected the payment. Quick Collect polish
  // (2026-11-17, D13): the 'Collected at' + 'Collected in mohalla'
  // fields were removed from this form, so entry-time place/mohalla
  // recording goes; the profile twin still carries them.
  const collectedByInput = document.getElementById('quickCollectCollectedByInput');
  // Plan 389: the Urdu-script note field (null when the host page
  // predates it) — one optional note on the transaction, written in
  // Urdu script and shown exactly as written.
  const urduNoteInput = document.getElementById('quickCollectUrduNoteInput');
  // Plan 393: the cross-payment note fields (null when the host page
  // predates them) — who paid for another customer's account, and
  // their relationship in plain words.
  const crossPayerSelect = document.getElementById('quickCollectCrossPayerSelect');
  const crossPayerNameInput = document.getElementById('quickCollectCrossPayerNameInput');
  const crossRelationshipInput = document.getElementById('quickCollectCrossRelationshipInput');
  // Plan 395: the excess cash purpose select (null when the host page
  // predates it) — what the extra over the dues is for, in plain
  // words: advance, credit, or change to return.
  const excessCashPurposeSelect = document.getElementById('quickCollectExcessCashPurposeSelect');
  // Plan 529: the note beside the excess-purpose select (null when the
  // host page predates it) — shown while the select is disabled, so
  // the operator is told the overpayment choice above owns the
  // question. The note carries no id: it is found through the
  // select's own field group, never through the bare document, and
  // the lookup is guarded for stub documents without querySelector
  // (polish #13 harness).
  const excessPurposeNote = excessCashPurposeSelect?.parentElement && typeof excessCashPurposeSelect.parentElement.querySelector === 'function'
    ? excessCashPurposeSelect.parentElement.querySelector('.qc-excess-purpose-note')
    : null;
  // Plan 397: the large-cash approver field (null when the host page
  // predates it) — the owner's initials or name for a cash payment
  // above the standing threshold. QC month-note: the threshold itself
  // is the module default now — the per-payment threshold input is
  // gone, so there is no threshold lookup here.
  const largeCashApproverInput = document.getElementById('quickCollectLargeCashApprover');
  // QC month-note: the conditional field groups (null when the host
  // page predates them) — payer name + relationship show only for
  // another payer; the advance target only while Advance is ticked;
  // the approver only while a cash payment above the threshold needs
  // one; the excess purpose only while it can apply (see
  // renderMonthNoteConditionals).
  const crossPayerNameField = document.getElementById('quickCollectCrossPayerNameField');
  const crossRelationshipField = document.getElementById('quickCollectCrossRelationshipField');
  const advanceTargetField = document.getElementById('quickCollectAdvanceTargetField');
  const largeCashApproverField = document.getElementById('quickCollectLargeCashApproverField');
  const excessCashField = document.getElementById('quickCollectExcessCashField');
  // Plan 547: the More Options <details> (null when the host page
  // predates it) — the approver field lives inside it, so a focus on
  // the approver must open the details first.
  const moreOptionsDetails = document.getElementById('quickCollectMoreOptions');
  // Plan 398: the category tag select (null when the host page
  // predates it) — the kind of transaction in plain words, set at
  // entry and used only for filtering.
  const categoryTagSelect = document.getElementById('quickCollectCategoryTagSelect');
  // Plan 399: the promise picker (null when the host page
  // predates it) — the customer's still-unpaid promises, listed
  // on every open so the payment can be linked to the promise it
  // fulfils at entry time.
  const promiseLinkSelect = document.getElementById('quickCollectPromiseLinkSelect');
  // Plan 400: the live daily entry summary line is REMOVED by the QC
  // Modal Overhaul 2 (the stray "Today payments" line on the form
  // step) — the daily-entry-summary module stays: its figures still
  // feed the target progress (refreshDailyTargetProgress) and the
  // end-of-day summary, and its pure tests are untouched.
  // Plan 439: the live round-total line (null when the host page
  // predates it) — the payments taken this round: count and total
  // amount on this device, refreshed on every open and after each
  // save. A round starts when the sheet opens; the start instant
  // lives in roundStartMs below and is never stored anywhere.
  const roundTotalsEl = typeof document !== 'undefined' ? document.getElementById('rttRoundTotals') : null;
  let roundStartMs = null;
  // Plan 445: the live daily target progress bar (null when the host
  // page predates it) — today's collected total against today's
  // target, refreshed on every open and after each save. It shows
  // progress only and sets no target.
  const dailyTargetProgressEl = typeof document !== 'undefined' ? document.getElementById('dtpDailyTargetProgress') : null;
  // Plan 448: the end-of-day summary panel and its button (null when
  // the host page predates them) — today's payments count and total,
  // by method, with the cash total shown separately. The panel opens
  // from its button and refreshes on every open and after each save
  // while open. It summarises only and settles nothing.
  const endOfDaySummaryEl = typeof document !== 'undefined' ? document.getElementById('edsEndOfDaySummary') : null;
  const endOfDaySummaryBtn = typeof document !== 'undefined' ? document.getElementById('edsEndOfDaySummaryButton') : null;
  // Plan 450: the new-customer quick-add button and form host on the
  // picker step (null when the host page predates them). QC Modal Fix:
  // the button was REMOVED from the picker — the modal is strictly
  // for fast cash collection, and a new customer is added from the
  // Customers screen instead. The lookups stay null-tolerant and
  // the form host stays in the document, hidden, so the wiring that
  // looks them up by id still finds what it expects and simply
  // never opens the form.
  const newCustomerBtn = typeof document !== 'undefined' ? document.getElementById('ncaNewCustomerButton') : null;
  const newCustomerForm = typeof document !== 'undefined' ? document.getElementById('ncaQuickAddForm') : null;
  // SISP-158: contributor picker hosts (null when the host page predates them).
  const contributorField = document.getElementById('quickCollectContributorField');
  const contributorSelect = document.getElementById('quickCollectContributorSelect');
  const advanceCheckbox = document.getElementById('quickCollectAdvanceCheckbox');
  const advanceTargetSelect = document.getElementById('quickCollectAdvanceTargetMonth');
  // Chief 2026-12-28: visible billing-month auto-detect section
  // (null when the host page predates it).
  const autoMonthSelect = typeof document !== 'undefined' ? document.getElementById('quickCollectAutoMonthSelect') : null;
  const autoMonthLine = typeof document !== 'undefined' ? document.getElementById('quickCollectAutoMonthLine') : null;
  const autoDueDateInput = typeof document !== 'undefined' ? document.getElementById('quickCollectAutoDueDate') : null;
  const autoDueLine = typeof document !== 'undefined' ? document.getElementById('quickCollectAutoDueLine') : null;
  const dueAmountVal = document.getElementById('quickCollectDueAmountVal');
  // Plan 376: the offered pre-fill line under the amount field (null
  // when the host page predates it).
  const prefillLine = typeof document !== 'undefined' ? document.getElementById('quickCollectPrefillLine') : null;
  // Plan 628: the always-visible bill-month line under the amount
  // field (null when the host page predates it).
  const billMonthLine = typeof document !== 'undefined' ? document.getElementById('quickCollectBillMonthLine') : null;
  // Plan 629: the always-visible bill + remaining line under the amount
  // field (null when the host page predates it).
  const remainingLine = typeof document !== 'undefined' ? document.getElementById('quickCollectRemainingLine') : null;
  // Plan 630: the overpayment warning line beside the amount field
  // (null when the host page predates it).
  const overpaymentWarningLine = typeof document !== 'undefined' ? document.getElementById('quickCollectOverpaymentWarningLine') : null;
  // Plan 377: the live amount-in-words line beside the amount field
  // (null when the host page predates it).
  const wordsLine = typeof document !== 'undefined' ? document.getElementById('quickCollectAmountWordsLine') : null;
  // Plan 385: the live settlement preview under the amount field
  // (null when the host page predates it).
  const settlementPreviewBox = typeof document !== 'undefined' ? document.getElementById('quickCollectSettlementPreview') : null;
  // Plan 386: the overpayment choice box under the amount field
  // (null when the host page predates it) — the radio pair the
  // operator uses to say what the extra over the dues should be,
  // and the span that names the extra in plain words.
  const overpaymentChoiceBox = typeof document !== 'undefined' ? document.getElementById('quickCollectOverpaymentChoice') : null;
  const overpaymentExtraLine = typeof document !== 'undefined' ? document.getElementById('quickCollectOverpaymentExtra') : null;
  // Plan 387: the underpayment warning line under the amount field
  // (null when the host page predates it).
  const underpaymentWarningLine = typeof document !== 'undefined' ? document.getElementById('quickCollectUnderpaymentWarning') : null;
  // Plan 388: the suspended-customer warning line under the amount field
  // (null when the host page predates it).
  const suspendedWarningLine = typeof document !== 'undefined' ? document.getElementById('quickCollectSuspendedWarning') : null;
  // Plan 444: the pending-clearance flag line under the method picker
  // (null when the host page predates it) — shown while the chosen
  // method is a Bank Transfer, so the customer knows at the counter
  // that the bill settles only when the money clears.
  const pendingClearanceFlagEl = typeof document !== 'undefined' ? document.getElementById('pcfPendingClearanceFlag') : null;
  // Plan 382: the save confirmation summary hosts (null when the
  // host page predates them) — the summary panel and its Confirm /
  // Back buttons, shown before the payment posts.
  const confirmSummaryBox = typeof document !== 'undefined' ? document.getElementById('quickCollectConfirmSummary') : null;
  // Plan 433: the receipt preview host on the confirm step (null when
  // the host page predates it) — the receipt exactly as it will print.
  const receiptPreviewBox = typeof document !== 'undefined' ? document.getElementById('rpvReceiptPreview') : null;
  // QC receipt-modal overhaul (§4.3.1, §4.5.3): the Plan 434
  // next-steps panel and the Plan 490 repeat-payment host are gone —
  // the merged Still-owed + Next-due row in the receipt card carries
  // the figures, and the next-action row carries the three handlers.
  // Plan 436: the offline saved badge host on the success step (null when
  // the host page predates it) — "saved on this device" with the save time.
  const savedBadgeBox = typeof document !== 'undefined' ? document.getElementById('osbOfflineSavedBadge') : null;
  // Plan 440: the still-owes line host on the success step (null when
  // the host page predates it) — the customer's bill dues after this
  // payment, in plain words, or "Bill dues fully paid", shown
  // immediately at the top of the success screen.
  const stillOwesBox = typeof document !== 'undefined' ? document.getElementById('sowStillOwesLine') : null;
  // QC receipt-modal overhaul (§4.3.2): the Polish 21 settle/partial
  // badge host is gone — the badge was a third still-owed signal and
  // could disagree with the pill; the merged row + pill carry it now.
  // Plan 443: the receipt share draft host on the success step (null
  // when the host page predates it) — the receipt's share text as a
  // collapsible accordion (QC receipt-modal overhaul §4.4.2), prepared
  // right after a save. Collapsed is the hidden state now, reversible.
  const shareDraftBox = typeof document !== 'undefined' ? document.getElementById('rsdReceiptShareDraft') : null;
  // Plan 444: the pending-clearance flag host on the success step
  // (null when the host page predates it) — shown again after the
  // save while the saved payment's method is a bank transfer or a
  // cheque.
  const successPendingClearanceFlagEl = typeof document !== 'undefined' ? document.getElementById('pcfSuccessPendingClearanceFlag') : null;
  // Plan 449: the second-connection step host on the success step
  // (null when the host page predates it) — the customer's other
  // connection with its dues, recordable in the same pass after the
  // first payment, shown only while the pass still owes it.
  const secondConnectionBox = typeof document !== 'undefined' ? document.getElementById('sccSecondConnectionStep') : null;
  const confirmSaveBtn = typeof document !== 'undefined' ? document.getElementById('quickCollectConfirmSaveBtn') : null;
  // Plan 437: the form's own Save button (null when the host page
  // predates it) — disabled while a save is in progress, so a second
  // tap cannot start a second save.
  const quickCollectConfirmBtn = typeof document !== 'undefined' ? document.getElementById('quickCollectConfirmBtn') : null;
  // Quick Collect polish (2026-11-17, D2): the direct-save CTA (null
  // when the host page predates it) — '✓ Save Payment (PKR {amount})'
  // for a STANDARD collection only; it posts through the same submit
  // handler, skipping only the Plan 382 confirm step.
  const directSaveBtn = typeof document !== 'undefined' ? document.getElementById('quickCollectDirectSaveBtn') : null;
  const confirmBackBtn = typeof document !== 'undefined' ? document.getElementById('quickCollectConfirmBackBtn') : null;
  // Plan 432: the cash change calculator (null when the host page
  // predates it) — the box, the cash-received input, and the
  // change-due line.
  const cashChangeBox = typeof document !== 'undefined' ? document.getElementById('quickCollectCashChangeBox') : null;
  const cashReceivedInput = typeof document !== 'undefined' ? document.getElementById('quickCollectCashReceivedInput') : null;
  const cashChangeLine = typeof document !== 'undefined' ? document.getElementById('quickCollectCashChangeLine') : null;

  // Plan 627: mirror Polish #16's smart field guidance onto this
  // form — the same live hints the profile payment form shows when a
  // value looks wrong for its field (digits-only name, digits-only
  // sender name, letters in the last-4-digits). The four inputs carry
  // the helper's field names in the markup; the helper binds by
  // [name="..."], inserts one `.field-help` line under each field,
  // and refreshes on input + blur. A hint never blocks a save.
  wirePaymentFieldGuidance(paymentForm);

  // Plan 377: the words always match the digits currently typed —
  // typing, a chip tap, a concession, or a pre-fill — so an extra
  // zero is caught before the receipt is printed. Clearing the field
  // clears the words; the display never changes any amount.
  // Quick Collect polish (2026-11-17): whole-number amounts print
  // without decimals ('1500', not '1500.00') — a non-whole amount
  // keeps its two decimals ('1500.50'). Only the Step 2 amount
  // prefill uses it; the one-screen and chip-fill sites keep their
  // own form, and the one-screen totals are a separate surface.
  function wholeNumberAmountText(value) {
    const v = Number(value);
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
  }

  function renderAmountWordsLine() {
    if (!wordsLine) return;
    const text = amountInput ? amountInWordsLineText(amountInput.value) : '';
    wordsLine.textContent = text;
    // Quick Collect polish (2026-11-17, D5): the words line appears
    // only when the amount carries a non-zero decimal part — a
    // whole-number amount (1500) needs no words line. The Plan 377
    // guard (empty or invalid amount) still hides it.
    const amount = amountInput ? Number(amountInput.value) : NaN;
    wordsLine.hidden = text === '' || (Number.isInteger(amount) && amount < 10000);
  }
  // Plan 432: the change calculator shows only while a cash-family
  // method is selected — change only exists for cash — and only
  // while both figures are typed. Cash below the amount never shows
  // a negative change: the line says plainly how much more is
  // needed. It hides on a split payment (each leg is an ordinary
  // payment of its own, so the amount field is only the first leg).
  // Calculates only: rendering posts nothing and changes no record.
  // Plan 537: when the box hides, the cash-received field is
  // cleared with it, so a stale figure never re-computes change.
  function renderCashChange() {
    if (!cashChangeBox) return;
    // Batch26 QC: no method chosen is not Cash — the calculator
    // stays hidden until a cash-family method is actually picked.
    const method = methodSelect ? String(methodSelect.value || '') : '';
    const show = method !== '' && isCashPaymentMethod(method) && !splitToggle?.checked;
    cashChangeBox.hidden = !show;
    // Plan 537: the cash figure belongs to this payment only — clear
    // it with the box, before the line guard, so a host page that
    // predates the change line still clears it.
    if (!show && cashReceivedInput) cashReceivedInput.value = '';
    if (!cashChangeLine) return;
    const line = show ? cashChangeLineText(cashReceivedInput?.value, amountInput?.value) : '';
    cashChangeLine.textContent = line;
    cashChangeLine.hidden = line === '';
    // QC Modal Overhaul 2: the change box lives inside the optional
    // details now — when change is owed, open the details so the box
    // is visible instead of hidden inside a closed section. Setting
    // .open when already open is a no-op, so this is safe on every
    // keystroke. No new split listener: the Plan 527 five-listener
    // pin stays exactly five.
    if (line !== '' && moreOptionsDetails) moreOptionsDetails.open = true;
  }
  // QC Modal Overhaul 2: the one muted subtitle under the amount
  // field — the prefill line (Plan 376) and the next-receipt preview
  // (Plan 381) folded into a single line: "Bill {month} (PKR
  // {dues}) · Next: RCPT-{N}-{YYYYMM}-01". It renders into the
  // prefill host (quickCollectPrefillLine), so the host and its
  // muted style stay. The words line (Plan 377) and the settlement
  // preview (Plan 385) stay as separate live lines — they depend on
  // the typed amount, not the bill. The subtitle hides when no bill
  // is open (the prefill's rule), when the sheet opens with an empty
  // amount (Plan 490) or a carried-over amount (Polish #13) — the
  // same hides the prefill line had — and drops the receipt part
  // while a split is on (Plan 527: a split issues two numbers, so
  // no single number can be quoted).
  function renderFormSubtitle(openOptions) {
    if (!prefillLine) return;
    const hideForOpen = openOptions && (openOptions.emptyAmount === true || (openOptions.amountOverride !== undefined && openOptions.amountOverride !== null));
    const prefill = activeDefaults?.prefill ?? null;
    const month = monthSelect?.value || activeDefaults?.targetMonth;
    const customer = activeDefaults?.customer ?? null;
    const dues = activeDefaults?.totalDues;
    if (hideForOpen || !prefill || !customer || !month || !Number.isFinite(dues)) {
      prefillLine.textContent = '';
      prefillLine.hidden = true;
      return;
    }
    const receipt = !splitToggle?.checked ? formatReceiptDisplayNumber({ receiptSequence: nextReceiptSequence(getState()) }) : '';
    const billPart = `Bill ${month} (PKR ${dues.toLocaleString('en-PK')})`;
    prefillLine.textContent = receipt ? `${billPart} · Next: ${receipt}` : billPart;
    prefillLine.hidden = false;
  }
  // Plan 628: the form always states the bill month next to the
  // amount — "Bill month: October 2026" — reading the save's own
  // month expression (monthSelect value, else the defaults' target
  // month), so shown == recorded by construction. When Advance is
  // ticked the money is FOR the advance target month, so the line
  // names it the way the Plan 382 confirm summary does ("Advance
  // credit for December 2026"). Display only: it never hides and
  // never touches the month logic or the save.
  function renderBillMonthLine() {
    if (!billMonthLine) return;
    const month = monthSelect?.value || activeDefaults?.targetMonth;
    if (!month) {
      billMonthLine.textContent = '';
      billMonthLine.hidden = true;
      return;
    }
    if (advanceCheckbox?.checked) {
      const target = advanceTargetSelect?.value || defaultAdvanceTargetMonth();
      billMonthLine.textContent = t('qc_advance_credit_for', null, { month: monthLabel(target) });
    } else {
      billMonthLine.textContent = `${t('qc_bill_month_label')}: ${monthLabel(month)}`;
    }
    billMonthLine.hidden = false;
  }
  // Chief 2026-12-28: visible billing-month auto-detect section.
  // The unified select names the month the money counts in; it
  // drives the existing settlement month + advance target fields,
  // so the save path, allocation engine and receipt stay exactly
  // as they were. A future month means advance for that month
  // (attach current bill, kind advance, targetMonth future); a
  // current/past month means ordinary settlement of that month.
  function autoMonthOptionMonths() {
    const future = advanceTargetMonthOptions().slice(1).reverse();
    return [...future, ...monthsForHistory()];
  }
  function ensureSelectOption(select, month) {
    if (!select || !month) return;
    if (![...select.options].some((o) => o.value === month)) {
      const opt = document.createElement('option');
      opt.value = month;
      opt.textContent = monthLabel(month);
      select.appendChild(opt);
    }
  }
  function renderAutoMonthLine() {
    if (!autoMonthLine) return;
    const month = autoMonthSelect?.value || autoMonthDetected?.month || '';
    if (!month || !activeDefaults) {
      autoMonthLine.textContent = '';
      autoMonthLine.hidden = true;
      return;
    }
    const key = autoMonthManual ? 'qc_auto_month_manual'
      : autoMonthDetected?.reason === 'oldest-due' ? 'qc_auto_month_due'
      : autoMonthDetected?.reason === 'current-due' || autoMonthDetected?.reason === 'charges-only' ? 'qc_auto_month_current'
      : autoMonthDetected?.reason === 'month-end' ? 'qc_auto_month_month_end'
      : 'qc_auto_month_advance';
    autoMonthLine.textContent = t(key, null, { month: monthLabel(month) });
    autoMonthLine.hidden = false;
  }
  function defaultDueDateForBillingMonth(month) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month ?? ''))) return '';
    const [y, m] = month.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    return `${next}-05`;
  }
  function applyAutoMonth(month) {
    if (!month) return;
    const currentMonth = monthsForHistory()[0];
    if (autoMonthSelect) {
      ensureSelectOption(autoMonthSelect, month);
      autoMonthSelect.value = month;
    }
    if (month > currentMonth) {
      if (advanceCheckbox) advanceCheckbox.checked = true;
      if (advanceTargetSelect) {
        ensureSelectOption(advanceTargetSelect, month);
        advanceTargetSelect.value = month;
      }
      if (monthSelect && activeDefaults?.targetMonth) {
        ensureSelectOption(monthSelect, activeDefaults.targetMonth);
        monthSelect.value = activeDefaults.targetMonth;
      }
    } else {
      if (advanceCheckbox) advanceCheckbox.checked = false;
      if (monthSelect) {
        ensureSelectOption(monthSelect, month);
        monthSelect.value = month;
      }
    }
    if (autoDueDateInput && !autoDueManual) autoDueDateInput.value = defaultDueDateForBillingMonth(month);
    if (autoDueLine) { autoDueLine.hidden = !autoDueManual; autoDueLine.textContent = autoDueManual ? t('qc_auto_due_manual') : ''; }
    renderMonthNoteConditionals();
    refreshMonthDependentBoxes();
    renderAutoMonthLine();
  }
  function renderAutoBillingMonth() {
    if (!autoMonthSelect || !activeDefaults) { renderAutoMonthLine(); return; }
    const months = autoMonthOptionMonths();
    const keep = autoMonthManual ? autoMonthSelect.value : '';
    autoMonthSelect.innerHTML = months.map(m =>
      `<option value="${m}">${monthLabel(m)}</option>`
    ).join('');
    autoMonthDetected = detectBillingMonth({
      paymentDate: dateInput?.value || activeDefaults.todayDate || '',
      earliestUnpaidMonth: activeDefaults.earliestUnpaidMonth ?? null,
      hasNonBillDues: (activeDefaults.ticketChargesPending ?? 0) > 0
        || (activeDefaults.addonChargesPending ?? 0) > 0
        || (activeDefaults.manualBaqayaPending ?? 0) > 0
    });
    applyAutoMonth(keep || autoMonthDetected.month);
  }
  // Plan 629: the amount field always shows the bill it pays against
  // and the remaining due after the typed amount — "Bill {month}
  // (PKR {payable}) · PKR {remaining} remaining" — so the operator
  // sees what the payment covers before confirming, not from the
  // receipt after. Display only: it never touches the amount logic,
  // defaults, validation, or save. The figure is payableTotal (D1:
  // the figure the amount defaults to, the header shows, and the
  // warning/overpayment use); the subtitle keeps totalDues (pinned,
  // Plan 376) and the two figures differ by the charge amount when
  // charges exist — recorded, not fixed here. The line hides when no
  // amount is typed, when the customer has no dues, and while Advance
  // is ticked (D2). Sharafat 1: on a split the tender is both legs
  // together (D3). It reads "PKR 0 remaining" ONLY when the combined
  // tender covers the payable total exactly — a partial payment still
  // shows its remainder, never "settled in full" (R1, #1653).
  // Batch27 QC2: the payable every amount-derived line reads — the
  // form's payableTotal minus the fee a ticked waiver forgives.
  // Concession needs no adjustment here: applying one stamps the
  // bill and reopens the form, so payableTotal itself is already net.
  function effectivePayableCents() {
    const payable = Math.round(Number(activeDefaults?.payableTotal ?? 0) * 100);
    return waiverTicked && !advanceCheckbox?.checked
      ? Math.max(0, payable - waiverForgivenCents)
      : payable;
  }
  // Batch27 QC2: one refresh for every line a programmatic amount
  // snap (waiver tick/untick, concession apply/remove) can stale —
  // remaining, under/over warnings, overpayment choice, waada,
  // settlement preview, direct-save, words, cash change, loose
  // change and the excess-purpose visibility all re-read the new
  // amount + effective payable together, never one by one.
  function refreshAmountDerivedLines() {
    renderAmountWordsLine();
    renderCashChange();
    renderRemainingLine();
    renderUnderpaymentWarning();
    renderOverpaymentWarningLine();
    renderOverpaymentChoice();
    renderSplitLeg2Remaining();
    renderSettlementPreview();
    renderRemainderWaadaRow();
    renderLooseChangeChips();
    renderMonthNoteConditionals();
    syncDirectSaveButton();
  }
  function renderRemainingLine() {
    if (!remainingLine) return;
    let line = '';
    const month = monthSelect?.value || activeDefaults?.targetMonth;
    const payableCents = effectivePayableCents();
    const tenderCents = Math.round((Number(amountInput?.value || 0) + (splitToggle?.checked ? Number(splitAmountInput?.value || 0) : 0)) * 100);
    if (activeCustomerId && activeDefaults && month && payableCents > 0 && tenderCents > 0 && !advanceCheckbox?.checked) {
      const remainingCents = underpaymentRemainingCents(payableCents, tenderCents);
      line = `Bill ${month} (${formatPKR(payableCents / 100)}) · ${formatPKR(remainingCents / 100)} remaining`;
    }
    remainingLine.textContent = line;
    remainingLine.hidden = line === '';
  }
  // Plan 630: the operator is warned before recording a payment
  // larger than the bill — "More than the bill — the extra becomes
  // credit" plus the exact extra — so an accidental overpayment is
  // flagged before it becomes credit, not after. Display only: it
  // never touches the amount logic, defaults, validation, or save.
  // The figure is payableTotal (D1: the figure the 386 box, the 629
  // line, the amount default and the header all use; Plan 523
  // precedent). The boundary is strict — extra > 0 only (R1, #1653):
  // at or below the dues there is no warning, and a partial or full
  // payment is never blocked. Sharafat 1: on a split the tender is
  // both legs together (D4), the same figure the 386 box reads. The
  // line hides while Advance is ticked (R10: the money is already
  // advance, not a dues payment). Unlike the 629 line it does NOT
  // hide when the customer has no dues (R11): a fully-paid customer
  // has no bill, so any typed amount is all extra and the warning
  // must show.
  function renderOverpaymentWarningLine() {
    if (!overpaymentWarningLine) return;
    let line = '';
    const payableCents = effectivePayableCents();
    const tenderCents = Math.round((Number(amountInput?.value || 0) + (splitToggle?.checked ? Number(splitAmountInput?.value || 0) : 0)) * 100);
    if (activeCustomerId && activeDefaults && tenderCents > 0 && !advanceCheckbox?.checked) {
      const extraCents = overpaymentExtraCents(payableCents, tenderCents);
      if (extraCents > 0) {
        line = `More than the bill — the extra becomes credit · Extra ${formatPKR(extraCents / 100)}`;
      }
    }
    overpaymentWarningLine.textContent = line;
    overpaymentWarningLine.hidden = line === '';
  }
  // Plan 533: the live split total — leg 1 + leg 2 as typed, so the
  // operator checks the split against what the customer handed over
  // before saving instead of discovering a shortfall after. It shows
  // only while the split is on and at least one leg has a positive
  // figure; a split with nothing typed yet shows no "PKR 0" line.
  // Read-only: rendering posts nothing and changes no record.
  function renderSplitTotal() {
    if (!splitTotalLine) return;
    const line = splitToggle?.checked ? splitTotalLineText(amountInput?.value, splitAmountInput?.value) : '';
    splitTotalLine.textContent = line;
    splitTotalLine.hidden = line === '';
  }
  // Plan 633: the second leg shows its own remaining due — the amount
  // leg 2 still has to cover after leg 1 — so the operator sees the
  // target before typing leg 2. Display only: it never touches the
  // amount logic, defaults, validation, or save. The figure is
  // payableTotal (D1: the figure the 629 line, the 630 warning, the
  // amount default and the header all use; Plan 523 precedent) minus
  // LEG 1 only (D1(a) — the parent's accepted reading): the 629 line
  // already reads the COMBINED tender, so a combined-tender figure
  // here would duplicate it and add nothing. The two "remaining"
  // numbers differ by design: the 629 line reads leg 1 + leg 2, this
  // line reads leg 1 alone. A leg-1 overshoot clamps to 0 via
  // underpaymentRemainingCents; a blank (or negative) leg 1 reads as
  // the full bill — the helper returns 0 for a non-positive amount
  // (its warning semantics: nothing typed, nothing to warn about),
  // but this line states a target, not a warning, so a missing leg 1
  // still owes the whole bill. It shows whenever the
  // split is on + the customer has dues + Advance is not ticked —
  // regardless of leg 1 typed. Typing leg 2 re-renders it (so it can
  // never go stale) but does not change its value: the value is
  // leg-1-determined. The design's acceptance clauses 2–3 ("typing
  // leg 2 updates the remainder", "exact cover reads PKR 0
  // remaining") assumed a single remaining readout and predate Plan
  // 629 — they do not hold literally under this reading; the PR body
  // corrects them.
  function renderSplitLeg2Remaining() {
    if (!splitLeg2RemainingLine) return;
    let line = '';
    const payableCents = effectivePayableCents();
    const leg1Cents = Math.round(Number(amountInput?.value || 0) * 100);
    if (activeCustomerId && activeDefaults && splitToggle?.checked && payableCents > 0 && !advanceCheckbox?.checked) {
      const remainingCents = leg1Cents > 0
        ? underpaymentRemainingCents(payableCents, leg1Cents)
        : payableCents;
      line = `${formatPKR(remainingCents / 100)} remaining`;
    }
    splitLeg2RemainingLine.textContent = line;
    splitLeg2RemainingLine.hidden = line === '';
  }
  // Plan 385: the settlement preview always shows which bills the
  // amount currently typed will settle — the target bill first, then
  // later bills in month order, exactly as the allocation engine
  // settles them on save — so the operator tells the customer the
  // right months before anything is saved. Read-only: rendering
  // settles nothing and changes no record. The balances come from
  // the live allocation state, so a concession applied to a bill is
  // already in the figures. Plan 626: the pending charges and a
  // ticked late-fee waiver are in the figures too — the charges are
  // planned with the save's own planners against the save's
  // remainder, and the waiver drops the fee from the target bill's
  // preview balance, exactly as the save waives it before recording.
  function renderSettlementPreview() {
    if (!settlementPreviewBox) return;
    let html = '';
    // Batch23 QC4: the preview walks the COMBINED tender — leg 2 is
    // half the payment, so previewing leg 1 alone told the customer
    // a split that covers the dues still leaves a remainder.
    const amountCents = quickCollectCombinedTenderCents(amountInput?.value, splitAmountInput?.value, splitToggle?.checked);
    const month = monthSelect?.value || activeDefaults?.targetMonth;
    if (activeCustomerId && month && amountCents > 0) {
      const state = getState();
      const customer = state?.customers?.find((c) => c.id === activeCustomerId) ?? null;
      if (customer) {
        const allocations = calculatePaymentAllocations(state);
        const bills = [...(customer.bills ?? [])]
          .sort((a, b) => a.month.localeCompare(b.month))
          .map((bill) => ({
            month: bill.month,
            balanceDueCents: allocations.forMonth(customer.id, bill.month)?.balanceDueCents ?? 0,
          }));
        // Plan 626 + Batch27: the save's charge remainder — the
        // typed amount minus the DUE-NOW open bill balances, with a
        // ticked waiver's forgiven fee already out (the save plans
        // charges against exactly that base). Never the walk's
        // leftover: the two differ when unpaid bills pre-date the
        // target month, and the walk's leftover would preview
        // charge settlement the record will not have.
        // Batch23 QC1: the known-price missing current month stands
        // in the preview exactly as the save prices it — its row
        // walks like a priced bill and its remainder joins preDues,
        // so charge settlement is previewed only beyond the whole
        // payable (the save's own remainder).
        const currentMonth = monthsForHistory(new Date())[0];
        const missingPreview = missingCurrentMonthBillDue(customer, currentMonth, allocations);
        if (missingPreview?.amountCents > 0 && !bills.some((bill) => bill.month === missingPreview.month && bill.balanceDueCents > 0)) {
          bills.push({ month: missingPreview.month, balanceDueCents: missingPreview.amountCents });
          bills.sort((a, b) => a.month.localeCompare(b.month));
        }
        const isAdvance = advanceCheckbox?.checked === true;
        // Batch27 QC2: a ticked waiver drops the outstanding fee
        // from the target bill BEFORE the charge remainder is
        // planned — the save plans baqaya/charges against
        // due-now-minus-forgiven-fee, so the preview must too, or
        // baqaya previews part-settled with the fee stranded.
        if (waiverTicked && !isAdvance) {
          const targetBill = customer.bills?.find((b) => b.month === month);
          const summary = allocations.forMonth(customer.id, month);
          const waiverPlan = planLateFeeWaiver({
            bill: targetBill,
            balanceDueCents: summary?.balanceDueCents,
            lateFeeCents: summary?.lateFeeCents,
            paymentAmountCents: amountCents,
          });
          if (waiverPlan.eligible) {
            const target = bills.find((b) => b.month === month);
            if (target) target.balanceDueCents = Math.max(0, waiverPlan.principalDueCents);
          }
        }
        // Batch27 QC1: the walk reads due-now only. A future bill
        // joins the walk on the advance tick; on an overpayment
        // 'advance' choice it joins AFTER baqaya/charges (below, as
        // a planned line); otherwise it never appears as settled by
        // money that was not offered to it.
        const futureBills = bills.filter((bill) => bill.month > currentMonth && bill.balanceDueCents > 0);
        const walkBills = isAdvance ? bills : bills.filter((bill) => bill.month <= currentMonth);
        const preDuesCents = walkBills.reduce((sum, bill) => sum + Math.max(0, bill.balanceDueCents), 0);
        let chargeBudgetCents = Math.max(0, amountCents - preDuesCents);
        const charges = [];
        if (!isAdvance) {
          const baqayaPlan = planManualBaqayaSettlement(customer, chargeBudgetCents);
          const baqayaEntries = manualBaqayaEntriesWithRemaining(customer)
            .filter((entry) => entry.remainingCents > 0);
          baqayaPlan.lines.forEach((line, index) => {
            const entry = baqayaEntries[index];
            charges.push({
              label: `Manual baqaya (${line.entryId})`,
              amountCents: Math.round(line.amount * 100),
              balanceCents: entry ? entry.remainingCents : Math.round(line.amount * 100),
            });
          });
          chargeBudgetCents -= baqayaPlan.totalCents;
        }
        const tickets = loadTickets();
        if (!isAdvance && Array.isArray(tickets)) {
          const ticketPlan = planTicketChargeSettlement(tickets, customer.id, chargeBudgetCents);
          for (const line of ticketPlan.lines) {
            const cents = Math.round(line.amount * 100);
            charges.push({ label: `Ticket charge (${line.ticketId})`, amountCents: cents, balanceCents: cents });
          }
          const ticketSettledCents = ticketPlan.lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
          const addonPlan = planAddonChargeSettlement(customer, Math.max(0, chargeBudgetCents - ticketSettledCents));
          for (const line of addonPlan.lines) {
            const cents = Math.round(line.amount * 100);
            charges.push({ label: `Speed boost (${line.boostId})`, amountCents: cents, balanceCents: cents });
          }
        }
        // Batch27 QC1: overpayment 'advance' choice — the excess
        // after due-now + baqaya + charges reaches the future bill,
        // planned here in that order so the walk can never show
        // January eating baqaya money.
        if (!isAdvance && futureBills.length > 0) {
          const pickedChoice = overpaymentChoiceBox?.querySelector?.('input[name="quickCollectOverpaymentChoice"]:checked')?.value || '';
          if (pickedChoice === 'advance') {
            const chargesSettledCents = charges.reduce((sum, line) => sum + line.amountCents, 0);
            let excessCents = amountCents - preDuesCents - chargesSettledCents;
            for (const future of futureBills) {
              if (excessCents <= 0) break;
              const appliedCents = Math.min(excessCents, future.balanceDueCents);
              charges.push({
                label: `${monthLabel(future.month)} bill (advance)`,
                amountCents: appliedCents,
                balanceCents: future.balanceDueCents,
              });
              excessCents -= appliedCents;
            }
          }
        }
        const advanceTarget = advanceCheckbox?.checked ? (advanceTargetSelect?.value || '') : '';
        const preview = settlementPreview({ bills: walkBills, targetMonth: month, amountCents, advanceTargetMonth: advanceTarget, charges });
        html = settlementPreviewMarkup(preview, advanceTarget);
      }
    }
    settlementPreviewBox.innerHTML = html;
    settlementPreviewBox.hidden = html === '';
  }
  // Plan 386: the overpayment choice is offered only when the amount
  // currently typed strictly exceeds the customer's shared payable
  // figure — open bills plus pending ticket, addon and manual-baqaya
  // charges (activeDefaults.payableTotal, the same figure the amount
  // field defaults to and the header shows) — the extra over that
  // figure, in plain words — so the operator records the customer's
  // own decision at the counter instead of guessing later. Offered,
  // never forced: no radio is pre-ticked, and an unticked choice
  // records nothing. The box hides while Advance is ticked (the
  // money is already advance). Sharafat 1: the box NO LONGER hides
  // on a split payment — the combined tender is the payment, so the
  // choice is offered over the combined total (both legs) and rides
  // the last leg; the old rule ("each leg is an ordinary payment of
  // its own") is exactly what dropped the operator's choice.
  // Read-only: rendering chooses nothing and changes no record.
  // Plan 523: the base is the payable figure, never bill dues alone —
  // a payment exactly equal to the payable total used to be offered
  // a choice for a phantom extra. Plan 537: when the box hides, the
  // checked radio is cleared with it — a choice made for one amount
  // never rides along with a different amount.
  function renderOverpaymentChoice() {
    if (!overpaymentChoiceBox) return;
    let extraCents = 0;
    // Sharafat 1: on a split the tendered amount is both legs
    // together — the choice is offered over the combined total, the
    // same figure the submit handler reads the choice over.
    const amountCents = Math.round((Number(amountInput?.value || 0) + (splitToggle?.checked ? Number(splitAmountInput?.value || 0) : 0)) * 100);
    if (activeCustomerId && activeDefaults && amountCents > 0 && !advanceCheckbox?.checked) {
      const payableCents = effectivePayableCents();
      extraCents = overpaymentExtraCents(payableCents, amountCents);
    }
    if (overpaymentExtraLine) overpaymentExtraLine.textContent = formatPKR(extraCents / 100);
    overpaymentChoiceBox.hidden = extraCents <= 0;
    // Plan 537: a choice belongs to the amount it was offered for —
    // when the box hides, the checked radio clears with it, so the
    // submit handler never reads a stale choice for a different
    // amount. Only the checked radio is cleared, through the same
    // box-scoped read the submit handler uses; the guard keeps stub
    // hosts without querySelector working.
    if (overpaymentChoiceBox.hidden && typeof overpaymentChoiceBox.querySelector === 'function') {
      const picked = overpaymentChoiceBox.querySelector('input[name="quickCollectOverpaymentChoice"]:checked');
      if (picked) picked.checked = false;
    }
    // Plan 529: while the choice box is shown the radios own the
    // extra-cash question, so the excess-purpose select is disabled
    // (with its note) and cannot record a second, contradicting
    // disposition; when the box hides the select works exactly as
    // before. Batch23 QC2: disabling now also CLEARS the value —
    // a purpose picked before the radios appeared used to ride
    // along disabled and the submit read it anyway, recording two
    // dispositions for one extra. One extra, one disposition: the
    // radios own it while shown; a purpose can be picked afresh
    // when the box hides and the select works again.
    if (excessCashPurposeSelect) excessCashPurposeSelect.disabled = !overpaymentChoiceBox.hidden;
    if (excessCashPurposeSelect && !overpaymentChoiceBox.hidden) excessCashPurposeSelect.value = '';
    if (excessPurposeNote) excessPurposeNote.hidden = overpaymentChoiceBox.hidden;
  }
  // QC month-note: the optional section shows only the fields that
  // apply right now. Hidden groups keep their DOM values (nothing is
  // cleared on hide — the profile form's §3.3 pattern); the submit
  // and core's validator drop the values that do not apply, except
  // the cross-payment note, which the submit gates on the payer pick
  // itself (see the crossPaymentVal line below). The excess purpose
  // hides only while a positive amount within the dues is typed and
  // nothing is picked yet — an empty amount keeps the pre-pick
  // window Plan 529 preserves, and a picked purpose always stays
  // visible, so 'Change to return' stays reachable.
  function renderMonthNoteConditionals() {
    const payerOther = (crossPayerSelect?.value || '') !== '';
    if (crossPayerNameField) crossPayerNameField.hidden = !payerOther;
    if (crossRelationshipField) crossRelationshipField.hidden = !payerOther;
    if (advanceTargetField) advanceTargetField.hidden = !advanceCheckbox?.checked;
    const leg1Cents = Math.round(Number(amountInput?.value || 0) * 100);
    const tenderCents = leg1Cents + (splitToggle?.checked ? Math.round(Number(splitAmountInput?.value || 0) * 100) : 0);
    const methodVal = methodSelect?.value || '';
    // Batch19 QC4: a large cash leg 2 shows the approver field too
    // — the gate now reads both legs, so the field must be
    // reachable for either.
    const leg2Cents = splitToggle?.checked ? Math.round(Number(splitAmountInput?.value || 0) * 100) : 0;
    const leg2MethodVal = splitMethodSelect?.value || 'Easypaisa';
    const needsApproval = requiresLargeCashApproval(methodVal !== '' && isCashPaymentMethod(methodVal), leg1Cents, LARGE_CASH_DEFAULT_THRESHOLD_CENTS)
      || (splitToggle?.checked && requiresLargeCashApproval(isCashPaymentMethod(leg2MethodVal), leg2Cents, LARGE_CASH_DEFAULT_THRESHOLD_CENTS));
    if (largeCashApproverField) largeCashApproverField.hidden = !needsApproval;
    const payableCents = effectivePayableCents();
    const excessPurposePicked = (excessCashPurposeSelect?.value || '') !== '';
    if (excessCashField) excessCashField.hidden = tenderCents > 0 && tenderCents <= payableCents && !excessPurposePicked;
  }
  // Plan 387: the underpayment warning is shown only while the
  // amount currently typed is a positive number strictly below the
  // customer's shared payable figure — open bills plus pending
  // ticket, addon and manual-baqaya charges (activeDefaults.
  // payableTotal, the same figure the amount field defaults to and
  // the header shows) — the amount entered, the payable total, and
  // what remains after this payment, in plain words — so the
  // customer leaves knowing what is still due instead of believing
  // they are fully paid. Warns only, blocks nothing: the form saves
  // exactly as before. The line hides while Advance is ticked (the
  // money is already advance, not a dues payment) and on a split
  // payment (each leg is an ordinary payment of its own). Read-only:
  // rendering warns nothing into any record. Plan 523: the base is
  // the payable figure, never bill dues alone — a part-payment used
  // to warn the customer they owed Rs 0 while a charge still stood
  // open.
  function renderUnderpaymentWarning() {
    if (!underpaymentWarningLine) return;
    let line = '';
    const amountCents = Math.round(Number(amountInput?.value || 0) * 100);
    if (activeCustomerId && activeDefaults && amountCents > 0 && !advanceCheckbox?.checked && !splitToggle?.checked) {
      const payableCents = effectivePayableCents();
      const warning = underpaymentWarning(payableCents, amountCents);
      if (warning) line = underpaymentWarningLineText(warning);
    }
    underpaymentWarningLine.textContent = line;
    underpaymentWarningLine.hidden = line === '';
  }
  // Plan 388: the suspended-customer warning — shown on the entry form
  // while the picked customer holds an open suspension record (Plan 83),
  // so the operator can tell a returning customer at the moment of
  // payment that reconnection is a separate step, before they walk home
  // expecting the net to work. Warns only: the payment still records
  // normally, and the warning never changes any suspension,
  // reconnection, bill, or payment record by itself. The records come
  // from the same loader the app itself uses (the Plan 361 handling-note
  // idiom); when it is unavailable — for example in a test host without
  // the app script — no warning is invented. Read-only: rendering warns
  // nothing into any record. The warning depends on the customer only,
  // so it renders once when the form opens for that customer.
  function renderSuspendedWarning() {
    if (!suspendedWarningLine) return;
    let line = '';
    if (activeCustomerId) {
      const records = typeof loadSuspensions === 'function' ? loadSuspensions() : [];
      const record = openSuspensionFor(records, activeCustomerId);
      if (record) line = suspendedWarningLineText(record);
    }
    suspendedWarningLine.textContent = line;
    suspendedWarningLine.hidden = line === '';
  }
  // Plan 444: the pending-clearance flag — shown on the entry form
  // while either leg's method is a Bank Transfer, so the customer
  // knows before saving that the bill settles only when the money
  // clears. It flags only: the payment still records normally as
  // pending, and the flag never changes any bill, payment,
  // clearance status, or customer record by itself. Plan 535: the
  // entry form flags a Bank Transfer only — the only clearable
  // method the app offers. It reads both legs' selects, so every
  // method change refreshes it through the same sync below
  // (leg 1) or updateSplitVisibility (leg 2 / split toggle).
  function renderPendingClearanceFlag() {
    if (!pendingClearanceFlagEl) return;
    const method = methodSelect ? String(methodSelect.value || '') : '';
    // Plan 535: the split's second leg can be the transfer — the
    // split select holds nothing while the split is off, so it can
    // never flag on its own.
    const splitMethod = splitToggle?.checked && splitMethodSelect ? String(splitMethodSelect.value || '') : '';
    const flag = pendingClearanceEntryFlagForMethod(method) || pendingClearanceEntryFlagForMethod(splitMethod);
    pendingClearanceFlagEl.textContent = flag;
    pendingClearanceFlagEl.hidden = flag === '';
  }

  // QC Modal Overhaul 2: the Plan 447 big-name confirmation line is
  // REMOVED — the form step's customer header box already names the
  // customer, and the duplicate large heading cost a full screen row
  // on the one-screen target. The pure module
  // (quick-collect-big-name-confirm.js) stays unreferenced: its
  // figures are still the shared dues total, and deleting a pure
  // module would orphan its tests for no benefit.
  // Plan 382: the save confirmation summary — built from the same
  // reads the submit handler posts with, so the figures the operator
  // confirms are exactly the figures the save will record. Returns
  // null when the entry has nothing worth confirming; the submit
  // flow then proceeds exactly as before. A split payment carries
  // its second leg beside the main payment.
  function buildSaveConfirmationSummary() {
    if (!activeDefaults || !activeCustomerId) return null;
    const amountVal = Number(amountInput?.value);
    const legs = [];
    if (splitToggle?.checked) {
      legs.push({
        amount: Number(splitAmountInput?.value),
        amountWords: amountInWords(Number(splitAmountInput?.value)),
        method: splitMethodSelect?.value || 'Easypaisa',
      });
    }
    // Plan 630: the excess over the dues rides the summary so the
    // operator confirms the exact figures including the extra — never
    // blocking a deliberate overpayment, only showing it. Combined
    // tender (Sharafat 1); no extra while Advance is ticked (the money
    // is already advance, not a dues payment). The choice is the
    // checked radio through the box itself, the same read the submit
    // handler uses; '' when no radio is picked yet.
    const tenderCents = Math.round((amountVal + (splitToggle?.checked ? Number(splitAmountInput?.value || 0) : 0)) * 100);
    const payableCents = effectivePayableCents();
    const extraCents = advanceCheckbox?.checked ? 0 : overpaymentExtraCents(payableCents, tenderCents);
    let overpaymentChoice = '';
    if (extraCents > 0) {
      const picked = overpaymentChoiceBox?.querySelector('input[name="quickCollectOverpaymentChoice"]:checked') ?? null;
      overpaymentChoice = picked?.value || '';
    }
    const summary = normalizeSaveConfirmationSummary({
      customerId: activeCustomerId,
      customerName: activeDefaults.name,
      mohalla: activeDefaults.area,
      amount: amountVal,
      amountWords: amountInWords(amountVal),
      // Batch26 QC: no method chosen = no summary (never Cash).
      method: methodSelect?.value || '',
      billMonth: monthSelect?.value || activeDefaults.targetMonth,
      advance: !!advanceCheckbox?.checked,
      advanceTargetMonth: advanceTargetSelect?.value || '',
      legs,
      paymentDate: dateInput?.value || '',
      overpaymentExtraCents: extraCents,
      overpaymentChoice,
    });
    if (!summary) return null;
    // Batch21 QC4: waada / waiver / manual-due lines ride the
    // summary object itself, so the armed key covers them — any
    // change re-shows the confirm step with the new figures.
    const tender = amountVal + (splitToggle?.checked ? Number(splitAmountInput?.value || 0) : 0);
    const waadaRemainder = advanceCheckbox?.checked
      ? 0
      : Math.max(0, Math.round(effectivePayableCents() - tender * 100) / 100);
    let waivedAmount = 0;
    if (waiverTicked && !advanceCheckbox?.checked) {
      try {
        const state = getState();
        const month = monthSelect?.value || activeDefaults.targetMonth;
        const customer = state?.customers?.find((c) => c.id === activeCustomerId);
        const bill = customer?.bills?.find((b) => b.month === month);
        const monthSummary = state ? calculatePaymentAllocations(state).forMonth(activeCustomerId, month) : null;
        const plan = planLateFeeWaiver({
          bill,
          balanceDueCents: monthSummary?.balanceDueCents,
          lateFeeCents: monthSummary?.lateFeeCents,
          paymentAmountCents: Math.round(tender * 100)
        });
        if (plan.eligible) waivedAmount = plan.waivedAmountCents / 100;
      } catch { waivedAmount = 0; }
    }
    summary.confirmExtraLines = quickCollectConfirmExtraLines({
      waadaDate: advanceCheckbox?.checked ? '' : (selectedRemainderWaadaDate || ''),
      waadaAmount: waadaRemainder,
      waivedAmount,
      manualDueDate: autoDueManual && !manualNextDueDateError({ manual: true, value: autoDueDateInput?.value ?? '', today: getPakistanLocalDate() })
        ? (autoDueDateInput?.value ?? '')
        : '',
      // Batch24 QC1/QC3: attached proof stated on the confirm step.
      proofAttached: isPaymentProofDataUrl(currentScreenshotDataUrl),
      splitProofAttached: !!splitToggle?.checked && isPaymentProofDataUrl(splitScreenshotDataUrl)
    });
    return summary;
  }

  // Plan 433: the receipt preview — built from the same reads the
  // submit handler posts with, so the previewed receipt is the receipt
  // the save will issue. The receipt number is the next-number preview
  // for this customer and bill month, counted from the pre-save ledger
  // (existing payments plus one), which is the number the save stamps
  // on the payment. Returns null when there is nothing worth
  // previewing; a split entry previews nothing (no single receipt).
  // Plan 580: the preview also carries the area and the sales tax.
  // The area is the receipt's own derivation from the customer
  // record — mohalla plus zone, 'Not recorded' when neither is set —
  // never the mohalla-only short form the card shows. The tax is the
  // selected month's bill through the same helper the receipt uses
  // (null when the bill carries no tax, so an untaxed or waived bill
  // previews no tax row). Both are derived above the call, and the
  // two new arguments ride after `split:` in the call object, so the
  // 1,200-char wiring slice still contains the split assertion.
  function buildReceiptPreview() {
    if (!activeDefaults || !activeCustomerId) return null;
    const amountVal = Number(amountInput?.value);
    const month = monthSelect?.value || activeDefaults.targetMonth;
    const customer = activeDefaults.customer ?? null;
    // The caller's overall remaining after this payment (open bills
    // plus pending charges, minus this amount, never below zero) —
    // computed above the call so the wiring slice stays green.
    const remainingBalanceCents = Math.max(0, effectivePayableCents() - Math.round(amountVal * 100));
    const area = [customer?.mohalla, customer?.zone].filter(Boolean).join(', ') || 'Not recorded';
    const taxCents = salesTaxReceiptLine(customer?.bills?.find(b => b.month === month))?.taxCents ?? null;
    return receiptPreviewFor({
      customer,
      amount: amountVal,
      amountWords: amountInWords(amountVal),
      method: methodSelect?.value || '',
      receiptNumber: customer && month ? formatReceiptDisplayNumber({ receiptSequence: nextReceiptSequence(getState()) }) : '',
      date: dateInput?.value || getPakistanLocalDate(),
      billMonth: month,
      remainingBalanceCents,
      split: !!splitToggle?.checked,
      area,
      salesTaxCents: taxCents,
    });
  }

  const quickAmountChips = modal.querySelectorAll('.quick-amount-chip');
  const quickMethodChips = modal.querySelectorAll('.quick-method-chip');

  // SISP-116: loose-change chip host (null when the host page predates it).
  // Quick Collect polish (2026-11-17, D10): the host is nested inside
  // the merged quick-amounts row (Full + Half + loose chip on one row);
  // the 'Round-note tender' group label above it was removed, so the
  // Plan 528 label hook below is gone with it.
  const looseChangeBox = typeof document !== 'undefined' ? document.getElementById('quickCollectLooseChangeChips') : null;

  // SISP-116: renders the round-note tender chips for the amount owed.
  // The chips only ever FILL the amount input with the tendered figure —
  // recording still goes through the ordinary form submit, exactly like
  // typing the amount, so the engine derives the kept change as advance
  // credit. Hidden while the Advance tag is ticked (an advance has its
  // own flow) and whenever no round-up exists. The chip label is the
  // short '🪙 Keep {change}' form (D10) — the long khula_chip wording
  // stays untouched for Field Mode, which pins its exact text.
  function renderLooseChangeChips() {
    if (!looseChangeBox) return;
    const owed = advanceCheckbox?.checked ? 0 : effectivePayableCents() / 100;
    const markup = looseChangeChipsMarkup(owed, (tendered, change) => t('qc_loose_keep_chip', null, {
      change: formatPKR(change)
    }));
    looseChangeBox.innerHTML = markup;
    looseChangeBox.hidden = markup === '';
  }

  // SISP-30: outage concession badge host (null when the host page predates it).
  const concessionBox = typeof document !== 'undefined' ? document.getElementById('quickCollectConcessionBox') : null;

  // SISP-101: late-fee waiver toggle host (null when the host page predates it).
  const waiverBox = typeof document !== 'undefined' ? document.getElementById('quickCollectLateFeeWaiverBox') : null;

  // Owner feature: Change Package host in the payment step (null when
  // the host page predates it).
  const packageBox = typeof document !== 'undefined' ? document.getElementById('quickCollectPackageBox') : null;

  // Plan 361: handling-note alert host (null when the host page
  // predates it). The note is shown on the payment entry screen
  // before saving; a customer without one shows nothing extra.
  const handlingNoteBox = typeof document !== 'undefined' ? document.getElementById('quickCollectHandlingNoteBox') : null;
  function renderHandlingNoteBox(customerId) {
    if (!handlingNoteBox) return;
    const notes = typeof loadHandlingNotes === 'function' ? loadHandlingNotes() : [];
    handlingNoteBox.innerHTML = handlingNoteAlertHtml(handlingNoteForCustomer(notes, customerId)?.text ?? '', t('prof_handling_heading'));
  }

  // Plan 390: standing-instruction line host (null when the host page
  // predates it). The note is shown on the transaction entry screen
  // for that customer; a customer without one shows nothing extra.
  const standingInstructionLine = typeof document !== 'undefined' ? document.getElementById('quickCollectStandingInstructionLine') : null;
  function renderStandingInstructionLine(customerId) {
    if (!standingInstructionLine) return;
    const notes = typeof loadStandingInstructionNotes === 'function' ? loadStandingInstructionNotes() : [];
    const markup = standingInstructionLineHtml(standingInstructionForCustomer(notes, customerId), { heading: t('prof_sin_heading') });
    standingInstructionLine.innerHTML = markup;
    standingInstructionLine.hidden = markup === '';
  }

  // OWNER-CASH-SHOP: "Cash received at" sub-row hosts (null when the
  // host page predates them — every use below is guarded).
  const shopRowEl = typeof document !== 'undefined' ? document.getElementById('quickCollectShopRow') : null;
  const shopChipsEl = typeof document !== 'undefined' ? document.getElementById('quickCollectShopChips') : null;
  const shopLabelEl = typeof document !== 'undefined' ? document.getElementById('quickCollectShopLabel') : null;
  let shopChipButtons = [];

  // Uptime tracking: one-line online/offline summary host for the
  // selected bill month (null when the host page predates it).
  const uptimeLine = typeof document !== 'undefined' ? document.getElementById('quickCollectUptimeLine') : null;

  // SISP-126: Remainder Waada row host inside the payment form (null when
  // the host page predates it). The chosen chip date is controller state:
  // null until a date chip is tapped — revealing the row never writes a
  // promise by itself, and "Skip" leaves it null.
  const remainderWaadaRow = typeof document !== 'undefined' ? document.getElementById('quickCollectRemainderWaadaRow') : null;
  let selectedRemainderWaadaDate = null;
  let remainderWaadaSkipped = false;

  // Digital Payment Elements
  const digitalFieldsContainer = document.getElementById('quickCollectDigitalFields');
  const transactionIdInput = document.getElementById('quickCollectTransactionIdInput');
  // SISP-63: sender proof metadata inputs (null on host pages that
  // predate them — every use below is optional-chained).
  const senderNameInput = document.getElementById('quickCollectSenderNameInput');
  const senderDigitsInput = document.getElementById('quickCollectSenderDigitsInput');
  const overrideDetails = document.getElementById('quickCollectOverrideDetails');
  const overrideReasonInput = document.getElementById('quickCollectOverrideReasonInput');
  const screenshotInput = document.getElementById('quickCollectScreenshotInput');
  const screenshotPreviewWrap = document.getElementById('quickCollectScreenshotPreviewWrap');
  const screenshotPreview = document.getElementById('quickCollectScreenshotPreview');
  const removeScreenshotBtn = document.getElementById('quickCollectRemoveScreenshotBtn');
  const ownerPaymentInfo = document.getElementById('quickCollectOwnerPaymentInfo');

  // SISP-121: split-tender leg-2 elements (all null-safe — markup that
  // predates the split block simply keeps the single-payment flow).
  const splitToggle = document.getElementById('quickCollectSplitToggle');
  const splitFields = document.getElementById('quickCollectSplitFields');
  const splitAmountInput = document.getElementById('quickCollectSplitAmountInput');
  const splitMethodSelect = document.getElementById('quickCollectSplitMethodSelect');
  const splitDigitalFields = document.getElementById('quickCollectSplitDigitalFields');
  // Batch24 QC3: split leg-2 proof picker, built here inside the
  // leg-2 digital fields (shown only while leg 2 is digital, exactly
  // like its TID/sender fields) — leg 1 cash + leg 2 wallet finally
  // has somewhere to attach the wallet screenshot. Same classes as
  // the leg-1 picker; null-safe on stub documents.
  let splitScreenshotInput = null;
  let splitScreenshotPreviewWrap = null;
  let splitScreenshotPreview = null;
  let splitRemoveScreenshotBtn = null;
  try {
    if (splitDigitalFields && typeof document.createElement === 'function'
      && !document.getElementById('quickCollectSplitScreenshotInput')) {
      const group = document.createElement('div');
      group.className = 'qc-field-group qc-screenshot-group';
      group.innerHTML = `<label id="quickCollectSplitScreenshotLabel" for="quickCollectSplitScreenshotInput" class="qc-label">${escapeHtml(t('qc_split_proof_label'))}</label>`
        + '<input id="quickCollectSplitScreenshotInput" type="file" accept="image/*" class="qc-file-input">'
        + '<div id="quickCollectSplitScreenshotPreviewWrap" class="qc-screenshot-preview-wrap" hidden>'
        + `<img id="quickCollectSplitScreenshotPreview" alt="${escapeHtml(t('qc_split_proof_label'))}" class="qc-screenshot-thumb">`
        + `<button type="button" id="quickCollectSplitRemoveScreenshotBtn" class="qc-remove-img-btn">${escapeHtml(t('qc_proof_remove'))}</button></div>`;
      splitDigitalFields.appendChild(group);
    }
    splitScreenshotInput = document.getElementById('quickCollectSplitScreenshotInput');
    splitScreenshotPreviewWrap = document.getElementById('quickCollectSplitScreenshotPreviewWrap');
    splitScreenshotPreview = document.getElementById('quickCollectSplitScreenshotPreview');
    splitRemoveScreenshotBtn = document.getElementById('quickCollectSplitRemoveScreenshotBtn');
  } catch { /* split proof picker unavailable — leg-1 flow unchanged */ }
  // Plan 533: the live split-total line (null when the host page
  // predates it) — "Split total: PKR X (leg 1 + leg 2)" under the
  // leg-2 fields, refreshed as either leg is typed. The line carries
  // no id: it is found through the split fields block, never through
  // the bare document, and the lookup is guarded for stub documents
  // without querySelector (polish #13 harness).
  const splitTotalLine = splitFields && typeof splitFields.querySelector === 'function'
    ? splitFields.querySelector('.qc-split-total-line')
    : null;
  // Plan 633: the leg-2 remaining line (null when the host page
  // predates it) — "PKR X remaining" after leg 1, so the operator
  // sees what leg 2 still has to cover before typing it. The line
  // carries no id: it is found through the split fields block, never
  // through the bare document, and the lookup is guarded for stub
  // documents without querySelector (polish #13 harness).
  const splitLeg2RemainingLine = splitFields && typeof splitFields.querySelector === 'function'
    ? splitFields.querySelector('.qc-split-leg2-remaining-line')
    : null;
  // Plan 534: the leg-2 duplicate card (null when the host page
  // predates it) — the same treatment as the leg-1 duplicate card,
  // beside the leg-2 TID field. The card carries no id: it and its
  // message, reason input and buttons are found by class through
  // the split fields block, never through the bare document, and
  // the lookups are guarded for stub documents without
  // querySelector (polish #13 harness).
  const leg2DupCard = splitFields && typeof splitFields.querySelector === 'function'
    ? splitFields.querySelector('.qc-split-duplicate-card')
    : null;
  const leg2DupEl = (cls) => (leg2DupCard && typeof leg2DupCard.querySelector === 'function'
    ? leg2DupCard.querySelector(cls)
    : null);
  const leg2DupMsg = leg2DupEl('.qc-split-duplicate-msg');
  const leg2DupReasonInput = leg2DupEl('.qc-split-duplicate-reason');
  const leg2DupProceedBtn = leg2DupEl('.qc-split-duplicate-proceed');
  const leg2DupCancelBtn = leg2DupEl('.qc-split-duplicate-cancel');
  const splitTransactionIdInput = document.getElementById('quickCollectSplitTransactionIdInput');
  const splitOverrideReasonInput = document.getElementById('quickCollectSplitOverrideReasonInput');
  // FU-SISP121-SENDER: leg-2 sender proof inputs (SISP-63 mirror) —
  // they live inside the split digital block, so updateSplitVisibility
  // shows/hides them with leg 2's TID field; null-safe like the rest.
  const splitSenderNameInput = document.getElementById('quickCollectSplitSenderNameInput');
  const splitSenderDigitsInput = document.getElementById('quickCollectSplitSenderDigitsInput');

  // Duplicate Warning In-App Card (#279)
  const dupWarningCard = document.getElementById('quickCollectDuplicateWarning');
  const dupMsg = document.getElementById('quickCollectDuplicateMsg');
  const dupReasonInput = document.getElementById('quickCollectDuplicateReasonInput');
  const dupProceedBtn = document.getElementById('quickCollectDuplicateProceedBtn');
  const dupCancelBtn = document.getElementById('quickCollectDuplicateCancelBtn');
  // Sharafat 8: the leg-1 duplicate's one confirmed bypass — the
  // duplicateTidBypassKey (customer + TID + amount + method) the
  // operator chose to save anyway, never the raw TID alone: a raw
  // TID stayed armed across customers in a session, so the same
  // TID for another customer sailed through with no warning.
  let duplicateBypassedForTxnKey = null;
  // Plan 534: the leg-2 duplicate's one confirmed bypass — the
  // leg-2 key, exactly like duplicateBypassedForTxnKey for leg 1.
  let duplicateBypassedForLeg2TxnKey = null;

  // TID prefix auto-fill (2026-12-05, D1–D3): the pre-filled prefix
  // per leg, tracked so the D4 save guard and the method-change
  // replacement can tell an UNTOUCHED prefix from a value the
  // operator typed. A tracked prefix is cleared whenever the field
  // is cleared or overwritten by anything else (open reset, Plan 625
  // clear, draft / concession / package-change restore, scanner
  // prefill) and whenever the operator types a different value
  // (the input listeners below). The tracked value is the prefix
  // itself — never the method it came from: on a method change, an
  // untouched prefix is replaced by the new method's prefix whatever
  // it is, and a typed value is left alone.
  let trackedTidPrefixLeg1 = '';
  let trackedTidPrefixLeg2 = '';

  // Whether a TID value is still the untouched pre-filled prefix for
  // its leg — the D4 save guard's definition of "not a TID yet".
  function isUntouchedTidPrefix(leg, value) {
    const tracked = leg === 2 ? trackedTidPrefixLeg2 : trackedTidPrefixLeg1;
    return tracked !== '' && (value || '').trim() === tracked;
  }

  // Live 11-digit indicator (D6): red while incomplete, green at
  // exactly 11 — Easypaisa / JazzCash only. Empty is NEUTRAL (the
  // field starts empty on every open); other digital methods are
  // NEUTRAL always (their TIDs are not 11-digit numeric). Border
  // colour only, via tokens — never the -border tokens, which
  // collapse to one colour in dark mode. No aria-invalid set live:
  // the save-time code owns that. The #quickCollectModal
  // :focus-visible rule wins while the field is focused, so the
  // indicator shows on blur / typing (recorded, R8). The classes
  // themselves carry !important in styles.css — the pre-existing
  // dark `[data-theme="dark"] input` rule flattens every dark input
  // border with !important, so without it the indicator would be
  // invisible in dark mode (verified live).
  function syncTidIndicator(input, method) {
    if (!input || !input.classList) return;
    const isEJ = method === 'Easypaisa' || method === 'JazzCash';
    const value = (input.value || '').trim();
    input.classList.remove('qc-tid-incomplete', 'qc-tid-complete');
    if (!isEJ || value === '') return;
    input.classList.add(/^\d{11}$/.test(value) ? 'qc-tid-complete' : 'qc-tid-incomplete');
  }

  // Both legs at once, after a programmatic set that touches both
  // (open reset, concession restore).
  function syncTidIndicators() {
    syncTidIndicator(transactionIdInput, methodSelect?.value || '');
    syncTidIndicator(splitTransactionIdInput, splitMethodSelect?.value || '');
  }

  // After a programmatic set that restores the operator's own value
  // (draft / concession / package-change restore), the tracked
  // prefix survives only when the restored value IS the prefix (a
  // Back-to-pick draft that captured the pre-filled prefix itself) —
  // otherwise the restored value is the operator's and the tracking
  // clears. The indicator syncs to the restored value either way.
  function syncTrackedTidPrefixAfterRestore(leg) {
    const input = leg === 2 ? splitTransactionIdInput : transactionIdInput;
    if (!input) return;
    const tracked = leg === 2 ? trackedTidPrefixLeg2 : trackedTidPrefixLeg1;
    if ((input.value || '').trim() !== tracked) {
      if (leg === 2) trackedTidPrefixLeg2 = ''; else trackedTidPrefixLeg1 = '';
    }
    syncTidIndicator(input, leg === 2 ? (splitMethodSelect?.value || '') : (methodSelect?.value || ''));
  }

  // TID prefix pre-fill (D1–D3) for one leg: fill the leg's field
  // with the first 7 digits of the most recent saved TID for its
  // method — but only when the field is empty or still holds the
  // UNTOUCHED prefix (a user-typed value is left alone). When the
  // method is not Easypaisa / JazzCash, an untouched prefix must
  // not ride onto it — it is cleared. The caret lands after the
  // prefix so the operator types the last 4 straight away.
  function refreshTidPrefixForLeg(leg) {
    const input = leg === 2 ? splitTransactionIdInput : transactionIdInput;
    if (!input) return;
    const method = leg === 2 ? (splitMethodSelect?.value || '') : (methodSelect?.value || '');
    const current = (input.value || '').trim();
    if (current !== '' && !isUntouchedTidPrefix(leg, current)) {
      // A typed value is left alone — but the indicator still follows
      // the CURRENT method: a typed 11-digit TID under Raast is
      // neutral, not green (D6).
      syncTidIndicator(input, method);
      return;
    }
    if (method !== 'Easypaisa' && method !== 'JazzCash') {
      if (current !== '') {
        input.value = '';
        if (leg === 2) trackedTidPrefixLeg2 = ''; else trackedTidPrefixLeg1 = '';
      }
      syncTidIndicator(input, method);
      return;
    }
    const prefix = tidPrefixForMethod(getState(), method);
    input.value = prefix;
    if (leg === 2) trackedTidPrefixLeg2 = prefix; else trackedTidPrefixLeg1 = prefix;
    if (prefix && typeof input.setSelectionRange === 'function') input.setSelectionRange(prefix.length, prefix.length);
    syncTidIndicator(input, method);
  }
  // SISP-146: the double-tap guard's one confirmed bypass (key of
  // customer|amount|method|earlier payment id) — see the submit handler.
  let duplicatePaymentBypassedKey = null;
  let duplicateLeg2BypassedKey = null;
  let backdatedBypassedKey = null;
  // Plan 382: the save confirmation's one confirmed arming — the key
  // of the summary the operator just confirmed. The save flow posts
  // only while the form's current summary still carries this key;
  // any edit after the summary was shown re-shows it instead.
  let saveConfirmationArmedKey = null;
  // Quick Collect polish (2026-11-17, D2): one-shot — the direct-save
  // CTA sets it, the submit handler consumes it at the top (so a
  // refused submit can never arm a later Review), and the Plan 382
  // block skips the confirm step only while the collection is still
  // standard (re-checked there, never trusted from the button).
  let requestDirectSave = false;
  // Quick Collect polish (2026-11-17, D2): the standard-collection
  // gate — a single leg, no Advance tag, no split, no duplicate-TID
  // warning, and an amount within the dues (the full payable total,
  // bills + charges + baqaya — the figure the form prefills). The
  // duplicate check mirrors the submit handler's exactly, including
  // the Sharafat 8 bypass key.
  function isDirectSaveStandard() {
    // Batch26 QC: no method chosen is never standard — the 1-tap
    // direct-save CTA stays hidden until the operator picks one
    // (a remembered method still pre-selects and flows as before).
    if (!String(methodSelect?.value || '').trim()) return false;
    const amountVal = Number(amountInput?.value);
    const dues = effectivePayableCents() / 100;
    if (!Number.isFinite(amountVal) || amountVal <= 0 || amountVal > dues) return false;
    if (buildSameNameIndex(getState()?.customers).has(activeCustomerId)) return false;
    if (dateInput?.value && dateInput.value !== getPakistanLocalDate()) return false;
    if (advanceCheckbox?.checked) return false;
    if (splitToggle?.checked) return false;
    // Batch22 QC4: waiver / armed waada / manual next-due are never
    // standard — the confirm summary must show their lines first.
    if (directSaveBlockedByExtras({
      waiverTicked,
      waadaDate: selectedRemainderWaadaDate,
      manualDue: autoDueManual
    })) return false;
    const txnIdVal = (transactionIdInput?.value || '').trim();
    if (txnIdVal) {
      const dup = findDuplicatePaymentReference(getState(), txnIdVal);
      if (dup && duplicateBypassedForTxnKey !== duplicateTidBypassKey(activeCustomerId, txnIdVal, amountVal, methodSelect?.value || '')) return false;
    }
    return true;
  }
  // Quick Collect polish (2026-11-17, D2): shows the direct-save CTA
  // with the current amount while the collection is standard, hides
  // it otherwise (Review stays the only CTA then). The label reuses
  // the one-screen save label ('✓ Save Payment (PKR 3,000)').
  function syncDirectSaveButton() {
    if (!directSaveBtn) return;
    directSaveBtn.textContent = quickCollectOneScreenSaveLabel(amountInput?.value ?? '');
    directSaveBtn.hidden = !isDirectSaveStandard();
  }
  // Batch22 QC1: the host save result decides committed-or-not. The
  // host returns false when the ledger write failed (quota / blocked
  // storage); only an explicit false is a failure, so hosts that
  // return nothing keep the old behaviour. Side stores (ticket
  // settlement, waada mirror, remembered collector) are written by
  // the callers ONLY after this returns true, and the recorder's
  // device-local writes (audit log + last method) roll back from the
  // snapshot on false — a failed save never looks saved anywhere.
  function commitSaveState(nextState) {
    if (typeof onSaveState !== 'function') return true;
    return onSaveState(nextState) !== false;
  }
  function snapshotRecorderSideStores() {
    try {
      return {
        audit: localStorage.getItem(QUICK_COLLECT_AUDIT_KEY),
        method: localStorage.getItem(QUICK_COLLECT_STORAGE_KEY)
      };
    } catch { return null; }
  }
  function restoreRecorderSideStores(snapshot) {
    if (!snapshot) return;
    try {
      if (snapshot.audit === null || snapshot.audit === undefined) localStorage.removeItem(QUICK_COLLECT_AUDIT_KEY);
      else localStorage.setItem(QUICK_COLLECT_AUDIT_KEY, snapshot.audit);
      if (snapshot.method === null || snapshot.method === undefined) localStorage.removeItem(QUICK_COLLECT_STORAGE_KEY);
      else localStorage.setItem(QUICK_COLLECT_STORAGE_KEY, snapshot.method);
    } catch { /* ignore storage issues */ }
  }
  // Batch22 QC1: one clear refusal for a failed ledger write — the
  // form (and its draft) stay exactly as typed for a retry.
  function toastSaveFailedRetry() {
    if (typeof onToast === 'function') {
      onToast(t('qc_toast_save_failed_retry'), { type: 'error', title: qcText('qc_toast_payment_not_saved_title', 'Payment not saved') });
    }
  }
  // Plan 437: the double-tap save guard — one in-flight save at a
  // time. tryStart arms it at the top of the submit handler and the
  // finally below clears it when the save settles, so a second tap for
  // the same payment is ignored while the first is still running and
  // a separate payment after this one still works. saveGuardHeldForDialog
  // stays true only while a duplicate prompt is waiting for the
  // operator's answer (the two async confirm branches below); the
  // finally leaves the guard armed in that case, and the prompt's
  // answer clears it before resubmitting.
  const saveGuard = createDoubleTapSaveGuard();
  let saveGuardHeldForDialog = false;

  let currentScreenshotDataUrl = '';
  // Batch24 QC3: split leg-2's own proof ('' = none attached).
  let splitScreenshotDataUrl = '';
  // Batch24 QC2: one race guard per leg — see the pick handlers.
  const proofRaceGuardLeg1 = createQuickCollectProofRaceGuard();
  const proofRaceGuardLeg2 = createQuickCollectProofRaceGuard();
  // Batch24 QC2: every proof reset invalidates in-flight
  // compressions, so a late finish can never resurrect a cleared
  // proof onto this or the next customer's form.
  function clearProofPreviews() {
    proofRaceGuardLeg1.invalidate();
    proofRaceGuardLeg2.invalidate();
    currentScreenshotDataUrl = '';
    splitScreenshotDataUrl = '';
    if (screenshotInput) screenshotInput.value = '';
    if (screenshotPreviewWrap) screenshotPreviewWrap.hidden = true;
    if (screenshotPreview) screenshotPreview.src = '';
    if (splitScreenshotInput) splitScreenshotInput.value = '';
    if (splitScreenshotPreviewWrap) splitScreenshotPreviewWrap.hidden = true;
    if (splitScreenshotPreview) splitScreenshotPreview.src = '';
  }
  function showProofPreview(leg, dataUrl) {
    if (leg === 2) {
      splitScreenshotDataUrl = dataUrl || '';
      if (splitScreenshotPreview) splitScreenshotPreview.src = splitScreenshotDataUrl;
      if (splitScreenshotPreviewWrap) splitScreenshotPreviewWrap.hidden = !splitScreenshotDataUrl;
    } else {
      currentScreenshotDataUrl = dataUrl || '';
      if (screenshotPreview) screenshotPreview.src = currentScreenshotDataUrl;
      if (screenshotPreviewWrap) screenshotPreviewWrap.hidden = !currentScreenshotDataUrl;
    }
  }

  // Success Elements
  const receiptCardContainer = document.getElementById('quickCollectReceiptCard');
  const whatsAppBtn = document.getElementById('quickCollectWhatsAppBtn');
  const shareImageBtn = document.getElementById('quickCollectShareImageBtn');
  const undoBtn = document.getElementById('quickCollectUndoBtn');
  // Plan 435: the sixty-second reversal undo button on the success
  // screen (null when the host page predates it).
  const reversalUndoBtn = document.getElementById('quickCollectReversalUndoBtn');
  // Plan 532: the one-line note shown when only the five-second undo
  // is available — found by class through the undo button's own
  // parent, never through a new id (null when the host page
  // predates it, or its document has no querySelector).
  const reversalUndoNote = typeof undoBtn?.parentElement?.querySelector === 'function'
    ? undoBtn.parentElement.querySelector('.qc-undo-note')
    : null;
  const printReceiptBtn = document.getElementById('quickCollectPrintReceiptBtn');
  const doneCloseBtn = document.getElementById('quickCollectDoneCloseBtn');
  const goToTransactionsBtn = document.getElementById('quickCollectGoToTransactionsBtn');

  // SISP-181: set when the operator taps "⚡ Apply Uptime Concession" — the
  // concession box then renders (and its Apply button recomputes) the
  // uptime-tracking-based suggestion for this exact customer + month
  // instead of the SISP-16 complaint-register one. The fill alone stamps
  // nothing; the bill changes only through the box's normal Apply path.
  let uptimeConcessionFill = null;

  let activeFilter = 'all-dues';
  // QC-2: the picker's sort order — 'amount' (highest dues first,
  // the default) or 'oldest' (oldest unpaid bill month first). It
  // lives through saves and round loops like the filter; only
  // picking the other option changes it.
  let activeSortOrder = QC2_SORT_AMOUNT;
  // Plan 446: the mohalla the picker list is narrowed to — blank
  // means every mohalla. It lives through saves and round loops,
  // because a round is worked in one mohalla; only picking "All
  // mohallas" clears it.
  let activeMohallaFilter = '';
  // Batch4 QC: list render cap, reset whenever the list narrows.
  let qcShownLimit = 100;
  // SISP-101: the operator's waiver tick for the currently open form.
  // Kept outside the waiver box's DOM because the box re-renders on
  // every amount keystroke; reset per customer and per month change.
  // executeQuickCollection re-plans the gate from live state at submit,
  // so this flag alone can never force a waiver through.
  let waiverTicked = false;
  // Batch27 QC2: the outstanding fee the ticked waiver forgives, in
  // cents — every payable-derived line (remaining, under/over
  // warning, overpayment choice, waada, preview, direct-save) reads
  // the payable MINUS this while the tick stands, so a snapped
  // 4,500 against a 4,700 payable never reads 200 still owed.
  let waiverForgivenCents = 0;
  // Owner feature: a package change applies synchronously; this flag only
  // guards against a double-tap while the click is being handled, so a
  // change can never be applied twice or land mid payment-save.
  let packageChangeBusy = false;
  let activeCustomerId = null;
  let activeDefaults = null;
  // Chief 2026-12-28: auto-detected billing month state. Manual
  // once the operator picks a month themselves (visible select or
  // the More Options fields); date changes then stop re-detecting.
  let autoMonthManual = false;
  let autoMonthDetected = null;
  let autoDueManual = false;
  let activeReceipt = null;
  // Plan 539: the Back-to-picker draft — what the operator had typed
  // (amount, method, date, TID, month) when leaving the form via Back,
  // kept in memory for this modal opening only. Restored when the same
  // customer is re-picked; cleared on save, on picking a different
  // customer, and on modal close. Never persisted, no store key.
  let backToPickDraft = null;
  // Polish 4: true once the success card's area-select change listener
  // has been wired (setup runs once, but the flag keeps a re-run safe).
  let areaSelectWired = false;
  // BUT HOUSE fix: true once the success card's "Add number" click
  // listener has been wired (same once-only guard as the area select).
  let addPhoneWired = false;
  // QC success modal redesign (2026-12-03): the (i) popover wiring
  // (D-25) has been attached (same once-only guard as the area
  // select). The Urdu-message copy listener (item 18) left with the
  // message itself (receipt-instructions move, 2026-12-05) — the
  // urduCopyWired flag went with it.
  let helpPopoverWired = false;
  // LIVE FIX 3: the receipt's inline phone editor — true while the
  // Mobile Number row shows its input + Save / Cancel instead of the
  // saved value; editingPhoneValue tracks what the operator typed
  // (via the delegated input listener, so a re-render never loses
  // it); phoneEditError carries the validation message, if any.
  // lastPhoneEditReceiptId drops the editor whenever a different
  // receipt lands on the card, so a stale editor never rides onto
  // another receipt.
  let editingPhone = false;
  let editingPhoneValue = '';
  let phoneEditError = '';
  let lastPhoneEditReceiptId = null;
  // QC success card polish (2026-11-29): the receipt's inline
  // Date & Method editor — same shape as the phone editor above:
  // editingDateMethod shows the date input + method select instead
  // of the stamped value; the two values track what the operator
  // typed/ picked (delegated input/change listeners, so a re-render
  // never loses them); dateMethodError carries the correctPayment
  // message, if any. The Next due date editor is the same shape
  // again (editingNextDue / nextDueDateValue / nextDueError), and
  // the split card's date-only editor is the third (editingSplitDate
  // / splitDateValue / splitDateError). lastNextDueDate is the
  // next-due date the card currently shows (YYYY-MM-DD or null) —
  // the Next due editor pre-fills from it. All four editors drop
  // with the phone editor whenever a different receipt lands.
  let editingDateMethod = false;
  let dateMethodDateValue = '';
  let dateMethodMethodValue = '';
  // Batch26 QC: the editor's TID / override values, shown while the
  // picked method is digital — a Cash-to-digital correction must
  // name its TID (or override reason) before it can save.
  let dateMethodTxnValue = '';
  let dateMethodOverrideValue = '';
  // Batch28 QC4: the editor's large-cash approver value, shown
  // while the picked method is cash-family over the threshold —
  // a digital-to-Cash correction of a large receipt must name its
  // approver before it can save, exactly like a fresh recording.
  let dateMethodApproverValue = '';
  let dateMethodError = '';
  // Batch27 QC3: the editor's duplicate-TID card state — message,
  // bypass reason and the bypass key armed for THIS payment only.
  let dateMethodDupMessage = '';
  let dateMethodDupReasonValue = '';
  let dateMethodDupBypassKey = '';
  let editingNextDue = false;
  let nextDueDateValue = '';
  let nextDueError = '';
  let editingSplitDate = false;
  let splitDateValue = '';
  let splitDateError = '';
  let lastNextDueDate = null;
  // QC success modal 6 fixes (2026-12-05, item 6): the receipt's
  // inline Customer name editor — same shape as the phone editor
  // above: editingCustomerName shows the name input + Save / Cancel
  // instead of the stamped name; customerNameEditValue tracks what
  // the operator typed (delegated input listener, so a re-render
  // never loses it); customerNameEditError carries the validation
  // message, if any. It drops with the other editors whenever a
  // different receipt lands.
  let editingCustomerName = false;
  let customerNameEditValue = '';
  let customerNameEditError = '';
  let activeUndoContext = null;
  const UNDO_WINDOW_MS = 5000;
  let undoTimeoutId = null;
  let undoCountdownId = null;
  let undoDeadline = 0;
  // Plan 435: the sixty-second reversal undo — one plain single
  // payment, its save instant, and the arming timers. Cleared
  // whenever the five-second undo runs, a split saves, Collect
  // Another loops, or the dialog closes, so a stale context can
  // never reverse a payment from an earlier save.
  let activeReversalUndo = null;
  let reversalUndoTimeoutId = null;
  let reversalUndoCountdownId = null;
  // True once the current opening's close-cleanup has run. The dialog 'close'
  // event and closeModal() can both fire for one close; cleanup must run
  // exactly once per opening (openModal resets this to false).
  let closeCleanupHandled = true;

  function updateDigitalVisibility(methodVal) {
    const isDig = isDigitalPaymentMethod(methodVal);
    if (digitalFieldsContainer) {
      digitalFieldsContainer.hidden = !isDig;
    }
    // Plan 625: leaving digital clears the reference, sender and
    // override — the fields only hid before, so a stale wallet TID
    // survived the switch and the submit read it unconditionally
    // (core.js stores the reference whenever one is present). The
    // screenshot is NOT cleared: it sits in the same container but
    // is a separate proof with its own lifecycle.
    if (!isDig) {
      if (transactionIdInput) transactionIdInput.value = '';
      // TID prefix auto-fill (D3): leaving digital clears the field
      // (Plan 625) — the tracked prefix and the live indicator clear
      // with it, so a stale prefix can never ride onto a Cash payment.
      trackedTidPrefixLeg1 = '';
      syncTidIndicator(transactionIdInput, methodVal);
      if (senderNameInput) senderNameInput.value = '';
      if (senderDigitsInput) senderDigitsInput.value = '';
      if (overrideReasonInput) overrideReasonInput.value = '';
    }
    if (isDig && ownerPaymentInfo) {
      const settings = getDigitalPaymentsSettings();
      if (hasConfiguredDigitalPayments(settings)) {
        ownerPaymentInfo.hidden = false;
        ownerPaymentInfo.innerHTML = `
          <div class="qc-owner-info-box">
            <span class="qc-owner-info-title">💡 Customer direct pay / اکاؤنٹ تفصیلات:</span>
            <div class="qc-owner-details-grid">
              ${settings.ownerAccountTitle ? `<div><small>Title:</small> <strong>${escapeHtml(settings.ownerAccountTitle)}</strong></div>` : ''}
              ${settings.ownerRaastId ? `<div><small>⚡ Raast:</small> <strong class="qc-copyable-code">${escapeHtml(settings.ownerRaastId)}</strong></div>` : ''}
              ${settings.ownerTillId ? `<div><small>📱 Till ID:</small> <strong class="qc-copyable-code">${escapeHtml(settings.ownerTillId)}</strong></div>` : ''}
              ${(settings.ownerBankName && settings.ownerAccountNumber) ? `<div><small>🏦 ${escapeHtml(settings.ownerBankName)}:</small> <strong>${escapeHtml(settings.ownerAccountNumber)}</strong></div>` : ''}
            </div>
            ${settings.ownerQrDataUrl ? `<div class="qc-owner-qr-thumb-wrap"><img src="${escapeHtml(settings.ownerQrDataUrl)}" alt="Owner Payment QR" class="qc-owner-qr-thumb"></div>` : ''}
          </div>
        `;
      } else {
        ownerPaymentInfo.hidden = true;
        ownerPaymentInfo.innerHTML = '';
      }
    } else if (ownerPaymentInfo) {
      ownerPaymentInfo.hidden = true;
      ownerPaymentInfo.innerHTML = '';
    }
  }

  // Handle screenshot upload & preview: the picked image is downscaled +
  // recompressed to the storable proof cap BEFORE it is kept — a raw
  // phone screenshot would blow the ledger's storage quota. A pick that
  // cannot be shrunk enough is refused with a message and nothing is
  // stored (the old flat 1 MB pick rejection is gone: big originals
  // are welcome, only the stored copy is small).
  // Batch24 QC2/QC3: one pick handler per leg, each behind its race
  // guard — pick A (slow) then pick B (fast) and A's late finish is
  // dropped, never overwriting B; Remove/reset/customer-switch
  // invalidate the token the same way. A landed proof saves the
  // draft at once (Batch24 QC1: proof rides the separate device
  // proof key), so closing the sheet keeps it with the draft.
  function wireProofPicker(leg, input, removeBtn, guard) {
    input?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const token = guard.next();
      const customerAtPick = activeCustomerId;
      try {
        const compressed = await compressPaymentProofImage(file);
        if (!guard.isCurrent(token) || activeCustomerId !== customerAtPick) return;
        showProofPreview(leg, compressed);
        saveQuickCollectDraft();
      } catch {
        if (!guard.isCurrent(token) || activeCustomerId !== customerAtPick) return;
        // Batch28 QC3: a failed re-pick keeps the proof already
        // attached (preview, record-to-be and draft all untouched)
        // — only the file input clears, so the same file can be
        // picked again. The toast says the old proof is still
        // there; with no old proof it is the plain refusal.
        if (input) input.value = '';
        if (typeof onToast === 'function') {
          const existingProof = leg === 2 ? splitScreenshotDataUrl : currentScreenshotDataUrl;
          const failureKey = quickCollectProofPickFailureKey(existingProof);
          onToast(failureKey === 'proof_too_large'
            ? t('proof_too_large')
            : qcText(failureKey, 'That image could not be stored as proof. Your previous proof is still attached.'));
        }
      }
    });
    removeBtn?.addEventListener('click', () => {
      guard.invalidate();
      showProofPreview(leg, '');
      if (input) input.value = '';
      saveQuickCollectDraft();
    });
  }
  wireProofPicker(1, screenshotInput, removeScreenshotBtn, proofRaceGuardLeg1);
  wireProofPicker(2, splitScreenshotInput, splitRemoveScreenshotBtn, proofRaceGuardLeg2);

  function syncMethodChips(val) {
    quickMethodChips.forEach(chip => {
      const isMatch = chip.getAttribute('data-method') === val;
      chip.classList.toggle('is-active', isMatch);
      chip.setAttribute('aria-pressed', String(isMatch));
    });
    // Plan 438: the Other button lights exactly while the select holds
    // a valid method that is none of the three big buttons and not a
    // cash-family method (a shop method keeps Cash lit, per the
    // shop-chip rule below); the full method list shows exactly while
    // Other is lit, so the list is reachable for anything else and
    // hides again the moment a big button is picked.
    const isOther = bigWalletMethodIsOtherMethod(val, PAYMENT_METHODS, isCashPaymentMethod(val));
    bigWalletOtherBtn?.classList.toggle('is-active', isOther);
    if (methodSelect) methodSelect.style.display = isOther ? '' : 'none';
    // Plan 444: every method change refreshes the pending-clearance
    // flag too — a chip tap, a shop pick, a list pick, or the form
    // opening with a remembered method all land here, so the flag
    // can never sit stale beside a method it does not belong to.
    renderPendingClearanceFlag();
    bigWalletOtherBtn?.setAttribute('aria-pressed', String(isOther));
    syncShopChips();
  }

  // OWNER-CASH-SHOP: render the "Cash received at" chips from
  // quickCollectShopChoices(). The hidden method select stays the single
  // source of truth — a chip click writes that choice's method string
  // into it, so the form submit (executeQuickCollection) records it with
  // no new save branch. Shop names are brand strings (untranslated, the
  // SISP-86 precedent); only the prompt and the Owner Office label
  // localise.
  function renderShopChips() {
    if (!shopChipsEl) return;
    if (shopLabelEl) shopLabelEl.textContent = t('cashshop_where_label');
    shopChipsEl.setAttribute('aria-label', t('cashshop_where_label'));
    shopChipsEl.innerHTML = '';
    shopChipButtons = quickCollectShopChoices().map((choice) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qc-shop-chip';
      btn.setAttribute('data-shop-method', choice.method);
      btn.setAttribute('role', 'radio');
      btn.textContent = choice.labelKey ? t(choice.labelKey) : choice.label;
      btn.addEventListener('click', () => {
        if (methodSelect) methodSelect.value = choice.method;
        // Plan 438: route through syncMethodChips (which ends in
        // syncShopChips) so a shop pick also clears the Other button
        // and hides the full list — a shop method is cash-family,
        // so Cash stays lit and the list has nothing to offer.
        syncMethodChips(choice.method);
        // Batch26 QC: same clear + direct-save re-check as a chip pick.
        clearQuickCollectMethodError();
        syncDirectSaveButton();
        // Batch17 QC: a shop-only change saves the draft too.
        saveQuickCollectDraft();
      });
      shopChipsEl.appendChild(btn);
      return btn;
    });
    syncShopChips();
  }

  // Shows the sub-row only while a cash-family method is selected and
  // marks the chip matching the select's current value: the shop whose
  // canonical collector it resolves to (a legacy shop method lights the
  // unified shop's chip), or Owner Office for plain 'Cash'.
  function syncShopChips() {
    if (!shopRowEl) return;
    // Batch26 QC: no method chosen lights NO chip (Cash used to
    // light itself) and the shop row stays hidden until a
    // cash-family method is actually picked.
    const current = methodSelect ? String(methodSelect.value || '') : '';
    const cashFamily = current !== '' && isCashPaymentMethod(current);
    shopRowEl.hidden = !cashFamily;
    // Plan 432: the calculator follows the same cash-family rule —
    // a method change re-shows it or hides it. This runs before the
    // early return so switching away from cash hides it too.
    renderCashChange();
    if (!cashFamily) return;
    const activeShop = resolveShopCollector(current);
    // A shop method has no method chip of its own — keep Cash lit.
    quickMethodChips.forEach(chip => {
      if (chip.getAttribute('data-method') === 'Cash') chip.classList.toggle('is-active', true);
    });
    shopChipButtons.forEach(btn => {
      const shop = resolveShopCollector(btn.getAttribute('data-shop-method'));
      const isActive = shop ? shop === activeShop : activeShop === null;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-checked', String(isActive));
    });
  }

  // Wire 1-tap method chips
  quickMethodChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const chosenMethod = chip.getAttribute('data-method');
      if (methodSelect && chosenMethod) {
        methodSelect.value = chosenMethod;
      }
      syncMethodChips(chosenMethod);
      updateDigitalVisibility(chosenMethod);
      // TID prefix auto-fill (D3): a chip pick is a method change —
      // an untouched prefix is replaced by the new method's, an
      // empty field is filled, a typed value is left alone.
      refreshTidPrefixForLeg(1);
      // Batch26 QC: a pick clears the no-method error and the
      // direct-save CTA re-checks at once (it was hidden while no
      // method was chosen).
      clearQuickCollectMethodError();
      syncDirectSaveButton();
      saveQuickCollectDraft();
    });
  });

  methodSelect?.addEventListener('change', () => {
    // Batch26 QC: picking from the Other list clears the error too.
    if (methodSelect.value) clearQuickCollectMethodError();
    syncMethodChips(methodSelect.value);
    updateDigitalVisibility(methodSelect.value);
    // TID prefix auto-fill (D3): a select change is a method change —
    // an untouched prefix is replaced by the new method's, an empty
    // field is filled, a typed value is left alone. Runs before the
    // direct-save sync below, so the CTA re-check sees the prefix.
    refreshTidPrefixForLeg(1);
    // Quick Collect polish (2026-11-17, D2): a method change re-checks
    // the direct-save CTA (the duplicate-TID gate reads the method).
    syncDirectSaveButton();
    // QC month-note: a method change re-plans the approver row (cash
    // only) and the cash-change box beside it.
    renderMonthNoteConditionals();
  });

  // Plan 438: the Other button reveals the full method list for
  // anything the big buttons do not cover. It selects nothing by
  // itself — the operator's pick from the revealed list writes the
  // select, and syncMethodChips lights Other while a non-big method
  // holds. If the operator closes the list without picking, nothing
  // changes: the big button that was lit stays lit.
  bigWalletOtherBtn?.addEventListener('click', () => {
    if (methodSelect) {
      methodSelect.style.display = '';
      methodSelect.focus();
      try { methodSelect.showPicker?.(); } catch { /* picker unsupported — the revealed list is enough */ }
    }
  });

  // SISP-161: wire the 1-tap payment-date chips (Today / Yesterday /
  // Prev Month End / Custom). A chip only sets the existing date input's
  // value — computed fresh at tap time on the PKT calendar — so the
  // chosen date flows through the normal submit -> executeQuickCollection
  // recorder path unchanged, and its month attribution follows
  // payment.date everywhere the app attributes by payment date.
  // 'custom' never invents a date: it hands focus to the date input so
  // the operator types/picks their own.
  const dateChips = modal.querySelectorAll('[data-qc-date-chip]');
  dateChips.forEach(chip => {
    chip.addEventListener('click', () => {
      if (!dateInput) return;
      const chipKind = chip.getAttribute('data-qc-date-chip');
      if (chipKind === 'custom') {
        // QC Modal Overhaul 2: the picker shows only on Custom — unhide
        // the input BEFORE focusing it, or focus + showPicker are
        // no-ops on a hidden field (showPicker throws on one).
        dateInput.hidden = false;
        dateInput.focus();
        try { dateInput.showPicker?.(); } catch { /* picker unsupported — focus alone is enough */ }
        return;
      }
      const value = computePaymentDateChip(chipKind, getPakistanLocalDate(), dateInput.value);
      if (value) {
        dateInput.value = value;
        dateInput.dispatchEvent(new Event('input', { bubbles: true }));
        dateInput.dispatchEvent(new Event('change', { bubbles: true }));
        // Plan 544: light the tapped chip at once (the dispatched
        // events land in the listeners below too — both paths agree).
        syncDateChips();
        // QC Modal Overhaul 2: a preset chip hides the picker again.
        syncDateInputVisibility();
      }
    });
  });

  // Plan 544: the chips show which shortcut the date input holds —
  // the lit chip follows the date however it was set (a chip tap, a
  // hand edit, or a reopen that pre-fills a date), so it can never
  // sit stale beside a date it does not describe. The chip kind
  // comes from the same targets the taps use, so a lit chip always
  // agrees with what tapping it would set. Toggling classes only —
  // no focus moves, so Plan 540's focus restores are untouched.
  // Plan 631: the date label says when the field holds today —
  // "Payment date (today)" — so the operator can tell at a glance
  // whether the payment is dated today or a leftover from a previous
  // payment. The label follows the VALUE, never the open: a draft
  // restore or a scanned prefill of a non-today date reads plain
  // "Payment Date (PKT)". It never claims "(today)" when the input
  // is empty. "Today" is always getPakistanLocalDate() (PKT), never
  // a UTC date, and recomputed at sync time, as the chips do.
  function syncDateLabel() {
    if (!dateLabel) return;
    const value = dateInput?.value || '';
    dateLabel.textContent = value !== '' && value === getPakistanLocalDate()
      ? 'Payment date (today)'
      : 'Payment Date (PKT)';
  }

  function syncDateChips() {
    if (!dateInput) return;
    const active = paymentDateChipForDate(dateInput.value, getPakistanLocalDate());
    dateChips.forEach(chip => {
      chip.classList.toggle('is-active', chip.getAttribute('data-qc-date-chip') === active);
      chip.setAttribute('aria-pressed', String(chip.getAttribute('data-qc-date-chip') === active));
    });
    // Plan 631: the label follows the same date the chips just lit.
    syncDateLabel();
  }

  // QC Modal Overhaul 2: the date picker shows only on Custom — the
  // four shortcut chips cover every ordinary date, so the input stays
  // hidden until the operator taps Custom. Visibility follows the
  // chip, never a hand edit: the input/change listeners re-light the
  // chips only, so typing a date by hand never hides the field
  // mid-edit (a hand-typed date keeps the input visible until the
  // next chip tap or reopen). Callers: the chip taps, every
  // programmatic date set (open, draft/entry restore, one-screen
  // re-date), and the future-date refusal, which focuses the input.
  function syncDateInputVisibility() {
    if (!dateInput) return;
    dateInput.hidden = paymentDateChipForDate(dateInput.value, getPakistanLocalDate()) !== 'custom';
  }

  // Plan 544: a hand edit of the date re-lights the chips (a chip tap
  // dispatches input/change too, so taps land here as well).
  dateInput?.addEventListener('input', syncDateChips);
  dateInput?.addEventListener('change', syncDateChips);

  // SISP-30 / SISP-181 / SISP-101 / Plans 381, 385, 386, 387: the
  // month-dependent boxes follow the picked month — concession,
  // uptime, waiver, next receipt, settlement, over/underpayment.
  // One function so the month picker's change handler and the Plan
  // 539 draft restore refresh exactly the same boxes.
  function refreshMonthDependentBoxes() {
    // SISP-181: an uptime fill belongs to the month it was made for.
    uptimeConcessionFill = null;
    if (activeCustomerId) renderConcessionBox(activeCustomerId, monthSelect.value);
    if (activeCustomerId) renderUptimeLine(activeCustomerId, monthSelect.value);
    // SISP-101: the waiver tick belongs to one bill's fee — a month
    // switch resets it and re-plans against the newly picked bill.
    waiverTicked = false;
    waiverForgivenCents = 0;
    if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect.value);
    // QC Modal Overhaul 2: the subtitle belongs to the picked month
    // too — a month switch re-numbers it before anything is saved.
    renderFormSubtitle();
    // Plan 628: the bill-month line belongs to the picked month too —
    // a month switch, and the Plan 539 draft restore that runs this
    // same refresh, re-state it before anything is saved.
    renderBillMonthLine();
    // Plan 629: the bill + remaining line belongs to the picked month
    // too — a month switch re-states it before anything is saved.
    renderRemainingLine();
    // Plan 630: the overpayment warning belongs to the picked month
    // too — a month switch re-states it before anything is saved.
    renderOverpaymentWarningLine();
    // Plan 633: the leg-2 remaining line belongs to the picked month
    // too — a month switch re-states what leg 2 still has to cover.
    renderSplitLeg2Remaining();
    // Plan 385: the settlement preview belongs to the picked month
    // too — a month switch re-settles it before anything is saved.
    renderSettlementPreview();
    // Plan 386: a month switch moves the dues too, so the choice is
    // re-offered for the new total before anything is saved.
    renderOverpaymentChoice();
    // Plan 387: a month switch moves the dues too, so the warning is
    // re-shown for the new remaining figure before anything is saved.
    renderUnderpaymentWarning();
    // Batch22 QC4: the waiver reset above can restore standardness.
    syncDirectSaveButton();
  }

  // SISP-30: refresh the concession badge when the operator picks another month.
  monthSelect?.addEventListener('change', refreshMonthDependentBoxes);
  // Chief 2026-12-28: manual billing-month override in the visible
  // section; the More Options fields stay in sync both ways, and a
  // payment-date change re-detects only until the operator chooses.
  autoMonthSelect?.addEventListener('change', () => {
    autoMonthManual = true;
    applyAutoMonth(autoMonthSelect.value);
    saveQuickCollectDraft();
  });
  monthSelect?.addEventListener('change', () => {
    if (!advanceCheckbox?.checked && monthSelect.value) {
      autoMonthManual = true;
      if (autoMonthSelect) { ensureSelectOption(autoMonthSelect, monthSelect.value); autoMonthSelect.value = monthSelect.value; }
      renderAutoMonthLine();
    }
  });
  advanceCheckbox?.addEventListener('change', () => {
    const month = advanceCheckbox.checked
      ? (advanceTargetSelect?.value || defaultAdvanceTargetMonth())
      : (monthSelect?.value || activeDefaults?.targetMonth || '');
    if (month && autoMonthSelect) {
      autoMonthManual = true;
      ensureSelectOption(autoMonthSelect, month);
      autoMonthSelect.value = month;
      renderAutoMonthLine();
    }
  });
  advanceTargetSelect?.addEventListener('change', () => {
    if (advanceCheckbox?.checked && advanceTargetSelect.value && autoMonthSelect) {
      autoMonthManual = true;
      ensureSelectOption(autoMonthSelect, advanceTargetSelect.value);
      autoMonthSelect.value = advanceTargetSelect.value;
      renderAutoMonthLine();
    }
  });
  dateInput?.addEventListener('change', () => {
    if (!autoMonthManual && activeDefaults) renderAutoBillingMonth();
  });
  autoDueDateInput?.addEventListener('change', () => {
    autoDueManual = true;
    if (autoDueLine) { autoDueLine.hidden = false; autoDueLine.textContent = t('qc_auto_due_manual'); }
    // Batch22 QC4: a manual next-due date is never direct-save standard.
    syncDirectSaveButton();
    saveQuickCollectDraft();
  });

  // SISP-101: the waiver gate depends on the amount being collected, so
  // the box re-plans on every amount edit (chips re-render explicitly —
  // they set the value programmatically and fire no input event).
  amountInput?.addEventListener('input', () => {
    if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect?.value || activeDefaults?.targetMonth);
  });
  // Plan 377: the words follow every keystroke in the amount field.
  amountInput?.addEventListener('input', () => renderAmountWordsLine());
  // Quick Collect polish (2026-11-17, D2): the direct-save CTA follows
  // every keystroke too — it shows only while the collection is standard.
  amountInput?.addEventListener('input', () => syncDirectSaveButton());
  // Plan 385: the settlement preview follows every keystroke too —
  // changing the amount re-settles it before anything is saved.
  amountInput?.addEventListener('input', () => renderSettlementPreview());
  // Plan 386: the choice follows every keystroke too — changing the
  // amount re-offers (or withdraws) it before anything is saved.
  amountInput?.addEventListener('input', () => renderOverpaymentChoice());
  // Plan 387: the warning follows every keystroke too — changing the
  // amount re-shows (or withdraws) it before anything is saved.
  amountInput?.addEventListener('input', () => renderUnderpaymentWarning());
  // Plan 629: the bill + remaining line follows every keystroke too —
  // changing the amount re-states the remaining figure before
  // anything is saved.
  amountInput?.addEventListener('input', () => renderRemainingLine());
  // Plan 630: the overpayment warning follows every keystroke too —
  // changing the amount re-states the extra before anything is saved.
  amountInput?.addEventListener('input', () => renderOverpaymentWarningLine());
  // Plan 633: the leg-2 line follows every keystroke too — changing
  // leg 1 re-states what leg 2 still has to cover before anything is
  // saved. No new listener type: this rides the existing amount
  // input listener.
  amountInput?.addEventListener('input', () => renderSplitLeg2Remaining());
  // Plan 432: the change follows every keystroke too — changing the
  // amount re-computes it before anything is saved.
  amountInput?.addEventListener('input', () => renderCashChange());
  // Plan 432: the change follows every keystroke in the cash field —
  // the line updates as the cash figure is typed.
  cashReceivedInput?.addEventListener('input', () => renderCashChange());
  advanceCheckbox?.addEventListener('change', () => {
    // An advance collection can never carry a waiver (see
    // executeQuickCollection) — the box hides while Advance is ticked.
    if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect?.value || activeDefaults?.targetMonth);
  });
  // Plan 385: the Advance tag changes which bills the typed amount
  // can reach — the reservation holds the leftover back — so the
  // preview re-settles when it is ticked or cleared, and when its
  // target month moves.
  advanceCheckbox?.addEventListener('change', () => renderSettlementPreview());
  // Batch27 QC1: picking the overpayment 'advance' choice is what
  // sends the excess to a future bill — the preview re-walks at once.
  overpaymentChoiceBox?.addEventListener?.('change', () => renderSettlementPreview());
  advanceTargetSelect?.addEventListener('change', () => renderSettlementPreview());
  // Plan 628: the bill-month line follows the Advance tag too —
  // ticking it names the advance target month instead of the bill
  // month, and moving the target re-names it.
  advanceCheckbox?.addEventListener('change', () => renderBillMonthLine());
  advanceTargetSelect?.addEventListener('change', () => renderBillMonthLine());
  // Plan 386: ticking Advance hides the choice (the money is already
  // advance), and clearing it re-offers the choice when the amount
  // exceeds the dues.
  advanceCheckbox?.addEventListener('change', () => renderOverpaymentChoice());
  // Plan 387: ticking Advance hides the warning (the money is already
  // advance, not a dues payment), and clearing it re-shows it.
  advanceCheckbox?.addEventListener('change', () => renderUnderpaymentWarning());
  // Plan 629: ticking Advance hides the line (the money is already
  // advance, not a dues payment), and clearing it re-shows it.
  advanceCheckbox?.addEventListener('change', () => renderRemainingLine());
  // Plan 630: ticking Advance hides the warning too (the money is
  // already advance, not a dues payment), and clearing it re-shows it.
  advanceCheckbox?.addEventListener('change', () => renderOverpaymentWarningLine());
  // Plan 633: ticking Advance hides the leg-2 line too (the money is
  // already advance, not a dues payment), and clearing it re-shows it.
  advanceCheckbox?.addEventListener('change', () => renderSplitLeg2Remaining());
  // Quick Collect polish (2026-11-17, D2): ticking Advance hides the
  // direct-save CTA (an advance is not a standard collection).
  advanceCheckbox?.addEventListener('change', () => syncDirectSaveButton());
  // QC month-note: the optional section re-plans whenever anything its
  // conditions read changes — payer pick, Advance tick, amount,
  // method, or split. No splitToggle listener is added here: the
  // Plan 527 pin keeps exactly five split change listeners, and the
  // split leg is covered through updateSplitVisibility below.
  crossPayerSelect?.addEventListener('change', () => renderMonthNoteConditionals());
  advanceCheckbox?.addEventListener('change', () => renderMonthNoteConditionals());
  amountInput?.addEventListener('input', () => renderMonthNoteConditionals());
  splitAmountInput?.addEventListener('input', () => renderMonthNoteConditionals());

  // SISP-126: the Remainder Waada row tracks the amount live (typing, and
  // the payment date / Advance toggle, which move the chip dates and the
  // flow the row belongs to).
  amountInput?.addEventListener('input', () => renderRemainderWaadaRow());
  dateInput?.addEventListener('change', () => renderRemainderWaadaRow());
  advanceCheckbox?.addEventListener('change', () => renderRemainderWaadaRow());
  // Batch23 QC4: leg 2 and the split toggle move the combined
  // tender, so both re-render the waada row and the settlement
  // preview — before this neither did, and both kept leg 1's
  // remainder on screen (and an armed waada chip) after leg 2
  // covered the dues.
  splitAmountInput?.addEventListener('input', () => renderRemainderWaadaRow());
  splitAmountInput?.addEventListener('input', () => renderSettlementPreview());
  // Plan 533: the split total follows every keystroke in either leg —
  // the amount field is leg 1, the split amount field is leg 2.
  amountInput?.addEventListener('input', () => renderSplitTotal());
  splitAmountInput?.addEventListener('input', () => renderSplitTotal());
  // Sharafat 1: leg 2 is half the tender — typing it re-offers the
  // overpayment choice and re-plans the waiver box over the combined
  // total, exactly like typing leg 1 does (the amount-input handler
  // above already re-renders both for leg 1). No new listener type:
  // these ride the existing leg-2 input listener.
  splitAmountInput?.addEventListener('input', () => renderOverpaymentChoice());
  // Plan 629: leg 2 is half the tender — typing it re-states the
  // remaining line over the combined total, exactly like typing leg 1
  // does. No new listener type: this rides the existing leg-2 input
  // listener.
  splitAmountInput?.addEventListener('input', () => renderRemainingLine());
  // Plan 630: leg 2 is half the tender — typing it re-states the
  // warning over the combined total, exactly like typing leg 1 does.
  // No new listener type: this rides the existing leg-2 input
  // listener.
  splitAmountInput?.addEventListener('input', () => renderOverpaymentWarningLine());
  // Plan 633: typing leg 2 re-renders the leg-2 line too, so it can
  // never go stale — but the value is leg-1-determined, so typing
  // leg 2 does not change it. No new listener type: this rides the
  // existing leg-2 input listener.
  splitAmountInput?.addEventListener('input', () => renderSplitLeg2Remaining());
  splitAmountInput?.addEventListener('input', () => {
    if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect?.value || activeDefaults?.targetMonth);
  });

  // Populate payment methods select once
  if (methodSelect && methodSelect.options.length <= 1) {
    methodSelect.innerHTML = PAYMENT_METHODS.map(m =>
      `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`
    ).join('');
  }

  // SISP-121: leg-2 method select (every real method, shop methods
  // included) + split visibility. Leg 2 defaults to Easypaisa so the
  // common cash + wallet split needs no method hunting; the module
  // still refuses a same-method "split" at save time.
  if (splitMethodSelect && splitMethodSelect.options.length === 0) {
    splitMethodSelect.innerHTML = PAYMENT_METHODS.map(m =>
      `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`
    ).join('');
    if (PAYMENT_METHODS.includes('Easypaisa')) splitMethodSelect.value = 'Easypaisa';
  }
  function updateSplitVisibility() {
    const on = !!splitToggle?.checked;
    if (splitFields) splitFields.hidden = !on;
    const leg2Digital = on && isDigitalPaymentMethod(splitMethodSelect?.value || '');
    if (splitDigitalFields) splitDigitalFields.hidden = !leg2Digital;
    // Plan 533: toggling the split — or reopening the sheet, which
    // resets it off without a change event — re-renders the total
    // with the current leg figures. No new split change listener is
    // added here: the five-listener pin (Plan 527) stays exactly 5.
    renderSplitTotal();
    // Plan 629: toggling the split re-states the remaining line over
    // the combined tender (on) or leg 1 alone (off). No new split
    // change listener is added here either: the five-listener pin
    // stays exactly 5.
    renderRemainingLine();
    // Plan 630: toggling the split re-states the warning over the
    // combined tender (on) or leg 1 alone (off). No new split change
    // listener is added here either: the five-listener pin stays
    // exactly 5.
    renderOverpaymentWarningLine();
    // Plan 633: toggling the split shows the leg-2 line (on) or hides
    // it (off) with what leg 2 still has to cover. No new split
    // change listener is added here either: the five-listener pin
    // stays exactly 5.
    renderSplitLeg2Remaining();
    // QC month-note: the split moves the tendered total, so the
    // excess-purpose row re-plans with it.
    renderMonthNoteConditionals();
    // Batch23 QC4: toggling the split moves the combined tender, so
    // the waada row and settlement preview re-render here — inside
    // the existing split change listener, five-listener pin intact.
    renderRemainderWaadaRow();
    renderSettlementPreview();
    // Sharafat 1: toggling the split re-plans the waiver box — the
    // gate is the combined total while split is on, leg 1 alone
    // when it is off. Same rule as the total above: no new split
    // change listener, the five-listener pin stays exactly 5.
    if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect?.value || activeDefaults?.targetMonth);
    // Plan 535: toggling the split, or picking the second leg's
    // method, re-renders the pending-clearance flag with both
    // legs' methods — a Bank Transfer leg 2 flags while entering,
    // exactly like leg 1. No new split change listener is added
    // here either: the five-listener pin (Plan 527) stays exactly 5.
    renderPendingClearanceFlag();
    // Quick Collect polish (2026-11-17, D2): toggling the split hides
    // the direct-save CTA (a split is not a standard collection).
    // Piggybacked here — no new split change listener is added.
    syncDirectSaveButton();
    // Plan 625: a leg-2 method switch away from digital clears the
    // leg-2 reference, sender and override — the fields only hid
    // before, so a stale wallet TID survived the switch and the
    // split submit read it unconditionally. Narrow trigger: the
    // leg-2 METHOD switch only — toggling the split off keeps the
    // same-session leg-2 values (the split submit never runs while
    // off). Placed at the end of the function, after
    // renderSplitTotal(), so the Plan 533 wiring slice (first 600
    // chars) still contains that call.
    if (on && !leg2Digital) {
      if (splitTransactionIdInput) splitTransactionIdInput.value = '';
      // TID prefix auto-fill (D3/D6): the Plan 625 leg-2 clear, with
      // the tracked prefix and the indicator clearing with the field.
      trackedTidPrefixLeg2 = '';
      syncTidIndicator(splitTransactionIdInput, splitMethodSelect?.value || '');
      if (splitSenderNameInput) splitSenderNameInput.value = '';
      if (splitSenderDigitsInput) splitSenderDigitsInput.value = '';
      if (splitOverrideReasonInput) splitOverrideReasonInput.value = '';
      // Batch24 QC3: leg-2 proof follows the same Plan 625 clear —
      // a wallet screenshot never rides a cash leg 2 invisibly.
      proofRaceGuardLeg2.invalidate();
      showProofPreview(2, '');
      if (splitScreenshotInput) splitScreenshotInput.value = '';
    }
    // TID prefix auto-fill (D1–D3, leg 2): the split block is on and
    // leg 2 is digital — fill the leg-2 prefix when the field is
    // empty or still holds an untouched prefix. No new listener is
    // added (Plan 527's five-listener pin): this runs inside the
    // existing updateSplitVisibility, which the split toggle and the
    // leg-2 method select already call.
    if (on && leg2Digital) refreshTidPrefixForLeg(2);
  }
  splitToggle?.addEventListener('change', updateSplitVisibility);
  // Sharafat 1: splitting the payment no longer hides the choice —
  // the combined tender is the payment, so the choice is offered
  // over both legs together; un-splitting re-offers it over leg 1
  // alone. (The old "each leg is an ordinary payment of its own"
  // rule is exactly what dropped the operator's choice.)
  splitToggle?.addEventListener('change', () => renderOverpaymentChoice());
  // Plan 387: splitting the payment hides the warning (each leg is an
  // ordinary payment of its own), and un-splitting re-shows it.
  splitToggle?.addEventListener('change', () => renderUnderpaymentWarning());
  // Plan 432: splitting the payment hides the calculator (each leg is
  // an ordinary payment of its own), and un-splitting re-shows it.
  splitToggle?.addEventListener('change', () => renderCashChange());
  // Plan 527: splitting the payment hides the next-receipt line (a
  // split issues two receipt numbers, so no single number can be
  // quoted), and un-splitting shows it again.
  splitToggle?.addEventListener('change', () => renderFormSubtitle());
  splitMethodSelect?.addEventListener('change', updateSplitVisibility);

  function updateCounts() {
    const state = getState();
    if (!state) return;
    // Batch15 QC: chip counts read the charges-aware pool — one
    // snapshot for all four counts.
    const chargesMap = quickCollectChargesByCustomer(state, loadTickets(), new Date());
    const allDues = getPendingCollectionCustomers(state, '', 'all-dues', new Date(), chargesMap);
    const highDues = getPendingCollectionCustomers(state, '', 'high-dues', new Date(), chargesMap);
    const all = getPendingCollectionCustomers(state, '', 'all', new Date(), chargesMap);
    const paid = getPendingCollectionCustomers(state, '', 'paid', new Date(), chargesMap);

    if (duesCountEl) duesCountEl.textContent = allDues.length;
    if (highDuesCountEl) highDuesCountEl.textContent = highDues.length;
    if (allCountEl) allCountEl.textContent = all.length;
    if (paidCountEl) paidCountEl.textContent = paid.length;
    refreshRoundTotals();
    refreshDailyTargetProgress();
    refreshEndOfDaySummary();
  }

  // Plan 439: refresh the live round total on the picker screen from
  // the transactions recorded on this device since this round
  // started. It runs inside updateCounts, so it refreshes on every
  // open and after each save, from the fresh state. The round start
  // is set when the sheet opens; the backstop below covers the
  // select-and-open path, which reaches the sheet without the open
  // call. It totals only — it settles nothing and changes no record.
  function refreshRoundTotals() {
    if (!roundTotalsEl) return;
    if (roundStartMs === null) roundStartMs = Date.now();
    const state = getState();
    if (!state || !Array.isArray(state.customers)) return;
    const totals = quickCollectRoundTotals(listTransactions(state), roundStartMs);
    roundTotalsEl.textContent = quickCollectRoundTotalsText(totals);
  }

  // Plan 445: refresh the live daily target progress bar on the
  // picker screen from the transactions recorded on this device
  // today and the day target already stored for today. It runs
  // inside updateCounts, so it refreshes on every open and after
  // each save, from the fresh state. The collected figure is the
  // same today total the entry summary shows, so the bar can never
  // drift from it on the same fixture; the target is read, never
  // set or changed, here. With no target stored the bar is hidden
  // and only the collected total shows. It shows progress only —
  // it settles nothing and changes no record.
  function refreshDailyTargetProgress() {
    if (!dailyTargetProgressEl) return;
    const state = getState();
    if (!state || !Array.isArray(state.customers)) return;
    const today = getPakistanLocalDate();
    const collected = dailyEntrySummary(listTransactions(state), today).total;
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    const target = getDayTarget(storage, today).amount;
    dailyTargetProgressEl.innerHTML = dailyTargetProgressHtml(dailyTargetProgress(collected, target));
  }

  // Plan 448: refresh the end-of-day summary panel from the
  // transactions recorded on this device today, while it is open.
  // It runs inside updateCounts, so it refreshes on every open and
  // after each save, from the fresh state. It summarises only — it
  // settles nothing and changes no record.
  function refreshEndOfDaySummary() {
    if (!endOfDaySummaryEl || endOfDaySummaryEl.hidden) return;
    const state = getState();
    if (!state || !Array.isArray(state.customers)) return;
    endOfDaySummaryEl.innerHTML = quickCollectEndOfDaySummaryHtml(
      quickCollectEndOfDaySummary(listTransactions(state), getPakistanLocalDate())
    );
  }

  // Plan 448: open or close the end-of-day summary panel from its
  // button. Opening renders the summary from the fresh state first,
  // so the panel can never show a stale day; closing only hides it.
  function toggleEndOfDaySummary() {
    if (!endOfDaySummaryEl) return;
    if (endOfDaySummaryEl.hidden) {
      const state = getState();
      if (!state || !Array.isArray(state.customers)) return;
      endOfDaySummaryEl.innerHTML = quickCollectEndOfDaySummaryHtml(
        quickCollectEndOfDaySummary(listTransactions(state), getPakistanLocalDate())
      );
      endOfDaySummaryEl.hidden = false;
      endOfDaySummaryBtn?.setAttribute('aria-expanded', 'true');
    } else {
      endOfDaySummaryEl.hidden = true;
      endOfDaySummaryBtn?.setAttribute('aria-expanded', 'false');
    }
  }

  // Plan 450: open or close the new-customer quick-add form on the
  // picker step. Opening renders the fields fresh from the module,
  // so a half-typed add never survives a close; closing only hides
  // it. It creates the customer only — the full onboarding
  // checklist is never opened or changed here.
  function toggleNewCustomerForm() {
    if (!newCustomerForm) return;
    if (newCustomerForm.hidden) {
      newCustomerForm.innerHTML = quickAddFormFieldsHtml();
      newCustomerForm.hidden = false;
      newCustomerBtn?.setAttribute('aria-expanded', 'true');
      newCustomerForm.querySelector('#ncaName')?.focus();
    } else {
      newCustomerForm.hidden = true;
      newCustomerBtn?.setAttribute('aria-expanded', 'false');
      newCustomerBtn?.focus();
    }
  }

  // Plan 450: submit the quick-add from the picker step. The four
  // fields are read through the form element, never bare
  // document.querySelector; a refused add shows the first error in
  // the form's own error line and focuses that field; a created
  // customer is committed, the picker refreshes, and the payment
  // form opens for them straight away. The Add button disables
  // while the submit runs, so a double tap cannot create the
  // customer twice.
  function submitNewCustomerQuickAdd() {
    if (!newCustomerForm) return;
    const addBtn = newCustomerForm.querySelector('#ncaAddButton');
    if (addBtn) addBtn.disabled = true;
    const input = {
      name: newCustomerForm.querySelector('#ncaName')?.value ?? '',
      phone: newCustomerForm.querySelector('#ncaPhone')?.value ?? '',
      mohalla: newCustomerForm.querySelector('#ncaMohalla')?.value ?? '',
      packageId: newCustomerForm.querySelector('#ncaPackage')?.value ?? '',
    };
    const result = quickAddCustomer(getState(), input, new Date());
    const errorEl = newCustomerForm.querySelector('#ncaError');
    if (!result.ok) {
      const firstField = ['name', 'phone', 'mohalla', 'package', 'form'].find((key) => result.errors?.[key]);
      const message = firstField ? result.errors[firstField] : 'Could not add this customer.';
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
      if (addBtn) addBtn.disabled = false;
      const focusId = { name: '#ncaName', phone: '#ncaPhone', mohalla: '#ncaMohalla', package: '#ncaPackage' }[firstField];
      if (focusId) newCustomerForm.querySelector(focusId)?.focus();
      return;
    }
    // Batch23 QC3: a failed ledger write is not a saved customer —
    // the form stays open with its entries for a retry.
    if (!commitSaveState(result.nextState)) {
      if (addBtn) addBtn.disabled = false;
      toastSaveFailedRetry();
      return;
    }
    updateCounts();
    renderList();
    newCustomerForm.hidden = true;
    newCustomerBtn?.setAttribute('aria-expanded', 'false');
    if (typeof onToast === 'function') onToast(quickAddCustomerSummaryText(result));
    openCustomerCollectionForm(result.customer.id);
  }

  function renderList() {
    const state = getState();
    if (!state || !customerListContainer) return;
    const query = searchInput?.value ?? '';
    // Batch15 QC: one charges snapshot shared by the picker pool
    // and the lookup rows below.
    const chargesMap = quickCollectChargesByCustomer(state, loadTickets(), new Date());
    let draftCustomerIds = [];
    try { draftCustomerIds = quickCollectDraftCustomerIds(localStorage.getItem(QUICK_COLLECT_DRAFT_KEY)); } catch { draftCustomerIds = []; }
    const picked = renderQuickCollectPickerHtml(state, query, activeFilter, activeCustomerId, activeMohallaFilter, { sortOrder: activeSortOrder, shownLimit: qcShownLimit, chargesByCustomerId: chargesMap, draftCustomerIds });
    customerListContainer.innerHTML = picked.html;
    // QC-4: the mohalla select carries the live per-mohalla counts
    // from the same pool the list above was built from — a count
    // and the list it promises always agree, through search, chips,
    // bill-status and sort alike.
    if (mohallaFilterSelect) {
      mohallaFilterSelect.innerHTML = quickCollectMohallaFilterCountOptionsHtml(picked.mohallaCounts, activeMohallaFilter, qcLookupLabels());
    }
    if (mohallaFilterSummary) {
      // QC picker overflow item 2 (2026-11-19): the pool pending PKR
      // lives on this line now that the option labels are count-only.
      // When no mohalla is active the line reads the pool total
      // ("8 customers · PKR 13,500."); when one is active it reads
      // that mohalla's total. Previously the line was empty with no
      // filter, and the PKR lived only in the clipped option label.
      const counts = picked.mohallaCounts || {};
      if (activeMohallaFilter) {
        const row = (Array.isArray(counts.rows) ? counts.rows : []).find(
          (r) => r && quickCollectMohallaFilterKey(r.mohalla) === quickCollectMohallaFilterKey(activeMohallaFilter),
        );
        // QC list polish (2026-12-05, item 6): innerHTML, not
        // textContent — the summary is HTML now (the PKR rides bold
        // in a <strong>; the mohalla is escaped inside the builder).
        mohallaFilterSummary.innerHTML = quickCollectMohallaFilterSummaryText(
          picked.customers, activeMohallaFilter, row ? row.pendingPkr : 0, qcLookupLabels(),
        );
      } else {
        mohallaFilterSummary.innerHTML = quickCollectMohallaFilterSummaryText(
          picked.customers, '', counts.totalPendingPkr, qcLookupLabels(),
        );
      }
    }
    const sharedPickerContext = pickerLookupDuesContext(getState(), chargesMap);
    // Batch8 QC: lookup rows follow the active chip too — on the
    // Paid chip the dues lookup rows above the paid list were a
    // contradiction. The pool ids are the filter's own set.
    const poolIds = new Set((picked.customers ?? []).map((entry) => entry.id));
    renderNamePrefixList(sharedPickerContext, poolIds);
    renderLastFourList(sharedPickerContext, poolIds);
    // Batch8 QC: while searching, Recent is noise and a second
    // full pool walk — skip it until the query clears.
    if (query.trim()) { if (recentQuickPickList) recentQuickPickList.innerHTML = ''; }
    else renderRecentQuickPick();
  }

  // Plan 488: the dues-and-status context for the picker lookup
  // rows — the allocation engine for this state, the ids of
  // customers with an open suspension, the current month, and today.
  // The pure picker-dues module takes this context and returns one
  // line per listed customer; nothing here changes any record.
  function pickerLookupDuesContext(state, chargesMap = null) {
    const referenceDate = new Date();
    return {
      // Batch15 QC: lookup rows read the same charges snapshot as
      // the pool, so a charges-only customer shows the charges
      // figure and Due status, never PKR 0 / Paid up.
      chargesByCustomerId: chargesMap ?? quickCollectChargesByCustomer(state, loadTickets(), referenceDate),
      allocations: calculatePaymentAllocations(healthyPickerState(state).healthyState),
      suspendedCustomerIds: typeof loadSuspensions === 'function'
        ? loadSuspensions().filter((record) => record?.status === 'open').map((record) => record.customerId)
        : [],
      currentMonth: monthsForHistory(referenceDate)[0],
      referenceDate,
    };
  }

  // Plan 427: the live name-prefix lookup — two or more typed letters
  // list every customer whose name starts with them, in name order.
  // Clearing the field clears the list: fewer than two letters
  // renders nothing at all. Plan 446: a chosen mohalla narrows it
  // too, so the lookup never surfaces a customer outside the round.
  // Plan 488: each row also shows that customer's dues in PKR and
  // status in plain words beside the name and mohalla.
  function renderNamePrefixList(sharedContext, poolIds) {
    if (!namePrefixList) return;
    const state = getState();
    const query = searchInput?.value ?? '';
    // Plan 542: while the query is too short for a lookup, say what
    // to type next instead of leaving the list blank — the hint sits
    // directly under the search box, in this first list container.
    const hint = quickCollectSearchHintHtml(query);
    if (hint) {
      namePrefixList.innerHTML = hint;
      return;
    }
    const matches = filterQuickCollectByMohalla(namePrefixLookupMatches(state?.customers ?? [], query), activeMohallaFilter).filter((c) => !poolIds || poolIds.has(c.id));
    // Batch5 QC speed: one shared dues context per render (was four
    // full allocation runs), and none at all when nothing matches.
    const context = matches.length ? (sharedContext ?? pickerLookupDuesContext(state)) : null;
    namePrefixList.innerHTML = namePrefixLookupHtml(matches, context ? pickerDuesTextForMatches(state?.customers ?? [], matches.slice(0, 20), context, qcLookupLabels()) : undefined, context ? pickerRowStatusForMatches(state?.customers ?? [], matches.slice(0, 20), context) : undefined, 20, qcLookupLabels());
  }

  // Plan 441: the last-four-digits lookup — four typed digits list
  // every customer whose number ends with them, in name order.
  // Anything other than exactly four digits renders nothing at all.
  // Plan 446: a chosen mohalla narrows it too, like the picker list.
  // Plan 488: each row also shows that customer's dues in PKR and
  // status in plain words beside the name and mohalla.
  function renderLastFourList(sharedContext, poolIds) {
    if (!lastFourList) return;
    const state = getState();
    const query = searchInput?.value ?? '';
    const matches = filterQuickCollectByMohalla(findCustomersByLastFourDigits(state?.customers ?? [], query), activeMohallaFilter).filter((c) => !poolIds || poolIds.has(c.id));
    const context = matches.length ? (sharedContext ?? pickerLookupDuesContext(state)) : null;
    lastFourList.innerHTML = lastFourDigitsHtml(matches, query, context ? pickerDuesTextForMatches(state?.customers ?? [], matches.slice(0, 20), context, qcLookupLabels()) : undefined, context ? pickerRowStatusForMatches(state?.customers ?? [], matches.slice(0, 20), context) : undefined, 20, qcLookupLabels());
  }

  // Plan 428: the recent-customers quick-pick — the last ten
  // customers collected from, latest first, with name, mohalla and
  // dues. It picks only and records nothing. The dues come from the
  // picker's own shared total (bills plus unpaid manual baqaya), so
  // the row never shows a different dues figure than the picker
  // below it; a customer with no figure reads as not recorded,
  // never as zero. It refreshes on every list render, so the
  // customer just collected from moves to the top of the row at once.
  function renderRecentQuickPick() {
    if (!recentQuickPickList) return;
    const state = getState();
    if (!state || !Array.isArray(state.customers)) {
      recentQuickPickList.innerHTML = '';
      return;
    }
    const duesCentsById = {};
    // Batch15 QC: Recent dues are the charges-aware shared total.
    for (const entry of getPendingCollectionCustomers(state, '', 'all', new Date(), quickCollectChargesByCustomer(state, loadTickets(), new Date()))) {
      duesCentsById[entry.id] = Math.round(entry.totalDues * 100);
    }
    recentQuickPickList.innerHTML = recentQuickPickHtml(
      recentQuickPickEntries(state.customers, listTransactions(state), duesCentsById), qcLookupLabels()
    );
  }

  // Batch11 QC: language switch while the modal is open on the pick
  // step re-renders picker/lookup/recent/mohalla in the new language;
  // query/filter state vars and the search input are untouched. The
  // Recent accordion expanded state is restored after the render.
  document.addEventListener('shahdara:language-change', () => {
    if (!(modal.hasAttribute('open') || modal.open)) return;
    if (stepPick && stepPick.hidden) return;
    const recentWasOpen = recentQuickPickList?.querySelector('.rqp-toggle')?.getAttribute('aria-expanded') === 'true';
    updateCounts();
    renderList();
    if (recentWasOpen) {
      const toggle = recentQuickPickList?.querySelector('.rqp-toggle');
      const rows = recentQuickPickList?.querySelector('.rqp-rows');
      if (toggle && rows) { toggle.setAttribute('aria-expanded', 'true'); rows.hidden = false; }
    }
  });

  function setFilter(filter) {
    qcShownLimit = 100;
    activeFilter = filter || 'all-dues';
    filterChips.forEach(c => {
      const isActive = c.getAttribute('data-filter') === activeFilter;
      c.classList.toggle('is-active', isActive);
      c.setAttribute('aria-selected', String(isActive));
    });
    // QC True 1-Row Tightening (item A): the chips ARE the status
    // control now (the Bill-status dropdown is deleted) — setFilter
    // only toggles chip state; there is no dropdown to sync.
  }

  function showStep(stepName) {
    if (stepPick) stepPick.hidden = (stepName !== 'pick');
    if (stepForm) stepForm.hidden = (stepName !== 'form');
    if (stepConfirm) stepConfirm.hidden = (stepName !== 'confirm');
    if (stepSuccess) stepSuccess.hidden = (stepName !== 'success');
    if (stepOneScreen) stepOneScreen.hidden = (stepName !== 'one-screen');
    // Polish 17: the success-only compact + eyebrow rules hang off this
    // class on the modal (the header sits outside the step div).
    if (modal) modal.classList.toggle('qc-success-open', stepName === 'success');
    // QC receipt micro-polish (user instruction 2026-11-20): the header
    // button is the SVG X on EVERY step (global close-button sweep,
    // 2026-12-06 — was a bare ✕ text glyph), and on success it is a
    // true close —
    // a NAMED REVERSAL of PR #1365 and of the QC-top D7(a) KEEP
    // decision. The one-tap back-to-picker from the header is gone;
    // the "Next Customer" button still offers it. The close-button
    // audit carries this button as a conforming SVG X close (no exceptions remain).
    if (closeBtn && typeof closeBtn.setAttribute === 'function') {
      closeBtn.setAttribute('aria-label', 'Close quick collect modal');
    }
    if (closeBtn && typeof closeBtn.innerHTML !== 'undefined') {
      closeBtn.innerHTML = dsIcon('X', 16);
    }
    // Polish 21 (Req 7): the tick animation must visibly play on EVERY
    // showing. The base rules carry no animation (it would run once at
    // page load while the step is hidden), so re-trigger it here: drop
    // the trigger class, force a reflow, re-add it. A DOM change the
    // engine must honour on every WebView — unlike display toggling,
    // it cannot be optimised away. Guarded for stub hosts (no modal /
    // no querySelector / no tick): the screen works exactly as before
    // with a static tick, no toast, no throw.
    if (stepName === 'success' && modal && typeof modal.querySelector === 'function') {
      const tick = modal.querySelector('.qc-success-check');
      if (tick && tick.classList) {
        tick.classList.remove('qc-tick-play');
        void tick.offsetWidth;
        tick.classList.add('qc-tick-play');
      }
    }
  }

  // SISP-30: outage concession badge + 1-click apply/remove for one bill
  // month. The suggested amount is recomputed at click time from fresh
  // complaints, never trusted from markup. After an apply, the amount field
  // is pointed at the net due so the collector collects the conceded amount.
  // Uptime tracking: compact duration text ("28 days 18 hours") from
  // the shared upt_dur_* strings.
  function qcDurationText(totalMinutes) {
    const parts = splitMinutes(totalMinutes);
    const pieces = [];
    if (parts.days) pieces.push(parts.days === 1 ? t('upt_dur_day_1') : t('upt_dur_days', null, { n: parts.days }));
    if (parts.hours) pieces.push(parts.hours === 1 ? t('upt_dur_hour_1') : t('upt_dur_hours', null, { n: parts.hours }));
    if (parts.minutes) pieces.push(parts.minutes === 1 ? t('upt_dur_min_1') : t('upt_dur_mins', null, { n: parts.minutes }));
    return pieces.length ? pieces.join(' ') : t('upt_dur_zero');
  }

  // Uptime tracking: the month-end online/offline summary the owner
  // wants in front of the collector while the month's bill is being
  // paid. Unlike the concession box it needs no bill — it renders for
  // any customer (including free connections) from their recorded
  // offline periods and status history alone.
  function renderUptimeLine(customerId, month) {
    if (!uptimeLine) return;
    uptimeLine.textContent = '';
    try {
      const state = getState();
      if (!state || !customerId || !month) return;
      const customer = state.customers.find(c => c.id === customerId);
      if (!customer) return;
      const summary = buildMonthlyUptime(customer, month, new Date());
      uptimeLine.textContent = t('upt_qc_line', null, {
        month,
        online: qcDurationText(summary.onlineMinutes),
        offline: qcDurationText(summary.offlineMinutes),
        days: summary.daysInMonth
      });
      // SISP-181: 1-tap bridge from this uptime summary to the SISP-30
      // concession box. The button acts on the month's bill, so — exactly
      // like the concession box itself — it renders only when a bill
      // exists for the month and no concession is stamped on it yet.
      // Free connections never get a bill, so for them the button is
      // absent just like the manual concession control is.
      // QC Modal Overhaul 2: no offline minutes, no concession to
      // fill — the button hides when the month was fully online, so
      // a tap can never open the concession box for a zero-minute
      // outage. summary.offlineMinutes is the same figure the
      // concession suggestion reads (buildMonthlyUptime), so the
      // gate and the fill can never disagree.
      const bill = customer.bills?.find(b => b.month === month);
      if (bill && !(Number(bill.concessionAmount) > 0) && summary.offlineMinutes > 0) {
        const fillBtn = document.createElement('button');
        fillBtn.type = 'button';
        fillBtn.className = 'apply-late-fee-btn';
        fillBtn.setAttribute('data-qc-uptime-concession', '');
        fillBtn.textContent = t('upt_qc_apply_concession');
        fillBtn.addEventListener('click', () => fillUptimeConcession(customerId, month));
        uptimeLine.appendChild(document.createTextNode(' '));
        uptimeLine.appendChild(fillBtn);
      }
    } catch {
      uptimeLine.textContent = '';
    }
  }

  // SISP-181: the ⚡ button's whole job is to FILL the concession box with
  // the uptime-based suggestion. It stamps nothing itself — the operator
  // still taps the box's normal Apply button, which runs the existing
  // applyConcessionToBill path, so an auto-filled concession lands on the
  // bill exactly like a manually applied one. Below the SISP-30 threshold
  // the button invents nothing: a toast reports the recorded hours.
  function fillUptimeConcession(customerId, month) {
    try {
      const state = getState();
      if (!state || !customerId || !month) return;
      const customer = state.customers.find(c => c.id === customerId);
      const bill = customer?.bills?.find(b => b.month === month);
      if (!customer || !bill) return;
      const suggestion = buildUptimeConcessionSuggestion(customer, bill, { referenceDate: new Date() });
      if (!suggestion.eligible) {
        if (typeof onToast === 'function') onToast(t('upt_qc_concession_below_threshold', null, { hours: suggestion.downtimeHours, threshold: suggestion.thresholdHours }));
        return;
      }
      uptimeConcessionFill = { customerId, month };
      renderConcessionBox(customerId, month);
      if (typeof onToast === 'function') onToast(t('upt_qc_concession_filled', null, { amount: suggestion.suggestedAmount }));
    } catch {
      // Leave the concession box exactly as it was.
    }
  }

  // SISP-126: the Remainder Waada row. It appears ONLY while the typed
  // amount is a true partial of the payable figure this modal itself
  // displays (activeDefaults.payableTotal — open bills plus pending
  // ticket, addon and manual-baqaya charges) — the remainder is that
  // figure minus the typed amount via the shared computeRemainderWaada,
  // never a second hand-summed total. Plan 523: the figure is the
  // payable total unconditionally — addon and manual-baqaya charges
  // used to count only when a ticket charge happened to be pending,
  // so the "Baqi Rs …" line could understate the remainder. Full /
  // over / zero / invalid amounts (and the Advance-tagged flow, whose
  // money is early credit rather than a partial settlement) hide the
  // row and clear any chip selection, so a stale waada can never ride
  // along with a payment it no longer matches.
  function renderRemainderWaadaRow() {
    if (!remainderWaadaRow) return;
    const hide = () => {
      remainderWaadaRow.hidden = true;
      remainderWaadaRow.innerHTML = '';
      selectedRemainderWaadaDate = null;
      remainderWaadaSkipped = false;
      // Batch22 QC4: clearing an armed waada can restore
      // direct-save standardness (amount typing reaches here after
      // the amount listener's own sync).
      syncDirectSaveButton();
    };
    try {
      if (!activeCustomerId || !activeDefaults || advanceCheckbox?.checked) { hide(); return; }
      const payable = effectivePayableCents() / 100;
      const partial = computeRemainderWaada(payable, quickCollectCombinedTenderCents(amountInput?.value, splitAmountInput?.value, splitToggle?.checked) / 100);
      if (!partial) { hide(); return; }
      // Batch21 QC6: chips count from max(paymentDate, today) — a
      // backdated payment never offers a waada date already past.
      const baseDate = remainderWaadaChipBaseDate(dateInput?.value ?? '', getPakistanLocalDate());
      const dates = remainderWaadaChipDates(baseDate);
      if (!dates) { hide(); return; }
      // A payment-date change can strand a previously tapped chip date —
      // the selection survives only while it is still one of the chips.
      if (selectedRemainderWaadaDate
        && ![dates.plus3, dates.plus7, dates.tenth, dates.fifteenth].includes(selectedRemainderWaadaDate)) {
        selectedRemainderWaadaDate = null;
        remainderWaadaSkipped = false;
      }
      const chipBtn = (key, label, date) => {
        const active = selectedRemainderWaadaDate === date;
        return `<button type="button" class="qc-remwaada-chip${active ? ' is-active' : ''}" data-remwaada-chip="${key}" aria-pressed="${active}">${escapeHtml(label)}${date ? ` · ${escapeHtml(date.slice(5))}` : ''}</button>`;
      };
      remainderWaadaRow.innerHTML = `
        <p class="qc-remwaada-label">🤝 ${escapeHtml(t('remwaada_row_label', null, { amount: `Rs. ${partial.remainder.toLocaleString('en-PK')}` }))}</p>
        <div class="qc-remwaada-chips" role="group" aria-label="${escapeHtml(t('remwaada_chips_aria'))}">
          ${chipBtn('plus3', t('remwaada_chip_plus3'), dates.plus3)}
          ${chipBtn('plus7', t('remwaada_chip_plus7'), dates.plus7)}
          ${chipBtn('tenth', t('remwaada_chip_10th'), dates.tenth)}
          ${chipBtn('fifteenth', t('remwaada_chip_15th'), dates.fifteenth)}
          <button type="button" class="qc-remwaada-chip${remainderWaadaSkipped ? ' is-active' : ''}" data-remwaada-chip="skip" aria-pressed="${remainderWaadaSkipped}">${escapeHtml(t('remwaada_chip_skip'))}</button>
        </div>
        ${selectedRemainderWaadaDate ? `<p class="qc-remwaada-set">${escapeHtml(t('remwaada_set_line', null, { date: selectedRemainderWaadaDate }))}</p>` : ''}`;
      remainderWaadaRow.hidden = false;
    } catch {
      hide();
    }
  }

  // Chip taps are the ONLY way a remainder waada gets chosen: a date chip
  // arms it (re-rendered as the active chip), Skip disarms it. Nothing is
  // persisted here — the armed date rides the submit into
  // executeQuickCollection, which writes the promise only when the
  // payment itself records.
  remainderWaadaRow?.addEventListener('click', (event) => {
    const chip = event.target.closest?.('[data-remwaada-chip]');
    if (!chip) return;
    const key = chip.getAttribute('data-remwaada-chip');
    if (key === 'skip') {
      selectedRemainderWaadaDate = null;
      remainderWaadaSkipped = true;
      renderRemainderWaadaRow();
      // Batch22 QC4: clearing the waada can make the collection
      // standard again — re-check the direct-save CTA.
      syncDirectSaveButton();
      saveQuickCollectDraft();
      focusRemainderWaadaChip(key);
      return;
    }
    const baseDate = remainderWaadaChipBaseDate(dateInput?.value ?? '', getPakistanLocalDate());
    const dates = remainderWaadaChipDates(baseDate);
    const picked = dates?.[key];
    if (!picked) return;
    selectedRemainderWaadaDate = picked;
    remainderWaadaSkipped = false;
    renderRemainderWaadaRow();
    // Batch22 QC4: an armed waada is never direct-save standard.
    syncDirectSaveButton();
    saveQuickCollectDraft();
    focusRemainderWaadaChip(key);
  });

  // Plan 540: after a re-render, focus the replacement of the chip
  // just tapped — the re-render replaces the node the operator was
  // on, and without this focus falls back to the document body.
  function focusRemainderWaadaChip(key) {
    remainderWaadaRow?.querySelector(`[data-remwaada-chip="${key}"]`)?.focus();
  }

  // Plan 538: capture the operator's entries before a concession
  // reopen, and restore them after it — the same capture/restore
  // pattern as polish #13's package-change reopen, which restores
  // only the amount. The concession reopen (openCustomerCollectionForm)
  // resets method, date, digital fields, split leg 2 and the
  // screenshot to defaults, so without this the operator re-types
  // the whole payment at the counter. The amount is NOT carried
  // here: the Apply handler sets it to the post-concession net
  // balance after the reopen, and the Remove handler leaves the
  // fresh prefill (full dues, concession gone).
  function captureConcessionFormEntries() {
    return {
      // Batch27 QC2: the tender + payable standing in the form, so
      // Apply/Remove can snap by ONLY the concession rakam.
      amountText: amountInput ? String(amountInput.value || '') : '',
      payableCents: Math.round(Number(activeDefaults?.payableTotal ?? 0) * 100),
      method: methodSelect ? String(methodSelect.value || '') : '',
      date: dateInput ? String(dateInput.value || '') : '',
      transactionId: transactionIdInput ? String(transactionIdInput.value || '') : '',
      senderName: senderNameInput ? String(senderNameInput.value || '') : '',
      senderDigits: senderDigitsInput ? String(senderDigitsInput.value || '') : '',
      overrideReason: overrideReasonInput ? String(overrideReasonInput.value || '') : '',
      paidBy: paidByInput ? String(paidByInput.value || '') : '',
      // Plan 621: the collector rides the concession capture with the
      // payer and the note — the reopen below resets the form, so
      // without this a collector typed before Apply/Remove would be
      // wiped while the note survives.
      collectedBy: collectedByInput ? String(collectedByInput.value || '') : '',
      urduNote: urduNoteInput ? String(urduNoteInput.value || '') : '',
      splitOn: !!splitToggle?.checked,
      splitAmount: splitAmountInput ? String(splitAmountInput.value || '') : '',
      splitMethod: splitMethodSelect ? String(splitMethodSelect.value || '') : '',
      splitTransactionId: splitTransactionIdInput ? String(splitTransactionIdInput.value || '') : '',
      splitOverrideReason: splitOverrideReasonInput ? String(splitOverrideReasonInput.value || '') : '',
      splitSenderName: splitSenderNameInput ? String(splitSenderNameInput.value || '') : '',
      splitSenderDigits: splitSenderDigitsInput ? String(splitSenderDigitsInput.value || '') : '',
      screenshotDataUrl: currentScreenshotDataUrl || '',
      // Batch24 QC3: leg-2 proof rides the capture too.
      splitScreenshotDataUrl: splitScreenshotDataUrl || ''
    };
  }

  function restoreConcessionFormEntries(entries) {
    if (!entries || typeof entries !== 'object') return;
    // Method first: the chips, the digital-field visibility and the
    // clearance flag all follow the method. An empty method means
    // the operator never picked one — the reopen's remembered
    // default stands.
    if (methodSelect && entries.method) {
      methodSelect.value = entries.method;
      syncMethodChips(entries.method);
      updateDigitalVisibility(entries.method);
    }
    if (dateInput && entries.date) {
      dateInput.value = entries.date;
      // Plan 544: the restored date re-lights its chip.
      syncDateChips();
      // QC Modal Overhaul 2: the restored date decides whether the
      // picker shows (a custom date keeps it visible).
      syncDateInputVisibility();
    }
    if (transactionIdInput) transactionIdInput.value = entries.transactionId || '';
    if (senderNameInput) senderNameInput.value = entries.senderName || '';
    if (senderDigitsInput) senderDigitsInput.value = entries.senderDigits || '';
    if (overrideReasonInput) overrideReasonInput.value = entries.overrideReason || '';
    if (paidByInput) paidByInput.value = entries.paidBy || '';
    if (collectedByInput) collectedByInput.value = entries.collectedBy || '';
    if (urduNoteInput) urduNoteInput.value = entries.urduNote || '';
    // Split second: values in first, then one visibility pass, so
    // the total and the flag render with the restored leg in place.
    if (splitToggle) splitToggle.checked = entries.splitOn === true;
    if (splitAmountInput) splitAmountInput.value = entries.splitAmount || '';
    if (splitMethodSelect) splitMethodSelect.value = entries.splitMethod || '';
    if (splitTransactionIdInput) splitTransactionIdInput.value = entries.splitTransactionId || '';
    if (splitOverrideReasonInput) splitOverrideReasonInput.value = entries.splitOverrideReason || '';
    if (splitSenderNameInput) splitSenderNameInput.value = entries.splitSenderName || '';
    if (splitSenderDigitsInput) splitSenderDigitsInput.value = entries.splitSenderDigits || '';
    if (entries.splitOn === true) updateSplitVisibility();
    // TID prefix auto-fill (D3/D6): the restored values are the
    // operator's own — they win over any pre-filled prefix (the
    // tracked prefix clears unless a restored value IS the prefix),
    // and the indicators sync to the restored values.
    syncTrackedTidPrefixAfterRestore(1);
    syncTrackedTidPrefixAfterRestore(2);
    // Screenshot: the file input itself cannot be re-filled, but the
    // data URL is what the submit records — restore it and the
    // preview, so the proof survives the reopen.
    if (entries.screenshotDataUrl) {
      currentScreenshotDataUrl = entries.screenshotDataUrl;
      if (screenshotPreview) screenshotPreview.src = entries.screenshotDataUrl;
      if (screenshotPreviewWrap) screenshotPreviewWrap.hidden = false;
    }
    // Batch24 QC3: leg-2 proof restores the same way. (No draft
    // re-save here: the caller sets the amount after this restore,
    // and the proof already sits in the device proof key.)
    if (entries.splitScreenshotDataUrl) showProofPreview(2, entries.splitScreenshotDataUrl);
  }

  // Photo se Hisaab advanced (2026-12-01): fills the payment form
  // from a scanned receipt. The QC Save is the ONLY write — this
  // never calls recordInboxPayment / applyScannedPayment. Mirrors
  // restoreConcessionFormEntries: method first (chips, digital-field
  // visibility and the clearance flag all follow the method), then
  // amount (with an 'input' dispatch, so the words line and the
  // over/underpayment warnings refresh), date, month (only when the
  // scanned month is one of the select's options, with a 'change'
  // dispatch, so the month-dependent boxes refresh), and the
  // digital fields. senderDigits is the last 4 of the sender number
  // when present, else ''; paidBy is the sender name; the override
  // reason starts empty. The scanned photo rides as the screenshot
  // proof, with its preview.
  function applyScannedPaymentPrefill(prefill) {
    if (!prefill || typeof prefill !== 'object') return;
    const method = prefill.app || prefill.method || '';
    if (methodSelect && method) {
      methodSelect.value = method;
      syncMethodChips(method);
      updateDigitalVisibility(method);
    }
    if (amountInput && prefill.amount !== undefined && prefill.amount !== null && prefill.amount !== '') {
      amountInput.value = wholeNumberAmountText(Number(prefill.amount));
      amountInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (dateInput && prefill.date) {
      dateInput.value = prefill.date;
      // Plan 544: the filled date re-lights its chip.
      syncDateChips();
      // QC Modal Overhaul 2: the filled date decides whether the
      // picker shows (a custom date keeps it visible).
      syncDateInputVisibility();
    }
    if (monthSelect && prefill.month) {
      const hasOption = [...monthSelect.options].some(opt => opt.value === prefill.month);
      if (hasOption) {
        monthSelect.value = prefill.month;
        monthSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    if (transactionIdInput) transactionIdInput.value = prefill.tid || '';
    // TID prefix auto-fill (D3/D6): the scanner sets the FULL scanned
    // TID — it wins over any pre-filled prefix, so the tracked prefix
    // is cleared and the indicator syncs to the scanned value (green
    // for a scanned 11-digit TID).
    trackedTidPrefixLeg1 = '';
    syncTidIndicator(transactionIdInput, method);
    if (senderNameInput) senderNameInput.value = prefill.senderName || '';
    if (senderDigitsInput) senderDigitsInput.value = prefill.senderDigits || '';
    if (paidByInput) paidByInput.value = prefill.senderName || '';
    if (overrideReasonInput) overrideReasonInput.value = '';
    if (prefill.screenshot) {
      proofRaceGuardLeg1.invalidate();
      currentScreenshotDataUrl = prefill.screenshot;
      if (screenshotPreview) screenshotPreview.src = prefill.screenshot;
      if (screenshotPreviewWrap) screenshotPreviewWrap.hidden = false;
      // Batch24 QC1: scanned proof joins the draft at once.
      saveQuickCollectDraft();
    }
    if (prefillLine) {
      prefillLine.textContent = 'Scanned from photo — check and Save.';
      prefillLine.hidden = false;
    }
  }

  // Photo se Hisaab advanced: the scanner's onPrefill. Re-opens the
  // form for the scanned receipt's customer (even when a different
  // customer is open — the receipt names the payer), then fills the
  // form. The scanner dialog closes first; this runs on the QC modal
  // underneath.
  function prefillFromScan(prefill) {
    if (!prefill || typeof prefill !== 'object') return;
    if (prefill.customerId) openCustomerCollectionForm(prefill.customerId);
    applyScannedPaymentPrefill(prefill);
    if (typeof onToast === 'function') onToast('Scanned receipt filled in — check and Save.');
  }

  function renderConcessionBox(customerId, month) {
    if (!concessionBox) return;
    concessionBox.innerHTML = '';
    try {
      const state = getState();
      if (!state || !customerId || !month) return;
      const customer = state.customers.find(c => c.id === customerId);
      const bill = customer?.bills?.find(b => b.month === month);
      if (!customer || !bill) return;
      // SISP-181: while an uptime fill is active for this customer + month,
      // the box renders the uptime-tracking suggestion; otherwise the
      // SISP-16 complaint-register suggestion, exactly as before.
      const useUptimeFill = Boolean(uptimeConcessionFill && uptimeConcessionFill.customerId === customerId && uptimeConcessionFill.month === month);
      const suggestion = useUptimeFill
        ? buildUptimeConcessionSuggestion(customer, bill, { referenceDate: new Date() })
        : buildConcessionSuggestion(customer, bill, loadComplaints());
      const allocations = calculatePaymentAllocations(state);
      const balanceCents = allocations.forMonth(customerId, month)?.balanceDueCents;
      const balance = typeof balanceCents === 'number' ? balanceCents / 100 : null;
      if (suggestion.alreadyApplied) {
        // Plan 538: balance is the engine's figure, already net of
        // the concession (core.js subtracts bill.concessionAmount
        // before receipts apply) — netDueAfterConcession would
        // subtract it a second time (900 − 100 = 800 on a 1,000
        // bill with a 100 concession). The helper's contract is a
        // GROSS due minus the concession (pinned by
        // tests/concession.test.js); the balance here is already net.
        const net = balance;
        concessionBox.innerHTML = `<span class="discount-badge-applied">Outage concession (Reaayat): −PKR ${suggestion.existingAmount}</span> <small>(${escapeHtml(suggestion.existingReason || 'Outage Reaayat')})</small>${net !== null ? ` <span>Net due: PKR ${net}</span>` : ''} <button type="button" class="waive-late-fee-btn" data-qc-remove-concession>Remove</button>`;
      } else if (suggestion.eligible) {
        // SISP-131: [Round to Rs. 50] toggle + mode beside the apply
        // button. Default off — the raw suggestion is stamped, exactly
        // as before SISP-131.
        const roundControls = balance !== null && balance > 0 ? ` <label class="round50-toggle-label"><input type="checkbox" data-qc-round50-toggle> ${escapeHtml(t('round50_toggle'))}</label> <select data-qc-round50-mode aria-label="${escapeHtml(t('round50_toggle'))}"><option value="nearest">${escapeHtml(t('round50_mode_nearest'))}</option><option value="down">${escapeHtml(t('round50_mode_down'))}</option><option value="exact">${escapeHtml(t('round50_mode_exact'))}</option></select> <small data-qc-round50-hint hidden></small>` : '';
        concessionBox.innerHTML = `<span class="discount-badge-applied">${escapeHtml(concessionBadgeText(suggestion))}</span>${balance !== null && balance > 0 ? ` <button type="button" class="apply-late-fee-btn" data-qc-apply-concession>Apply ${formatPKR(suggestion.suggestedAmount)} Outage Concession</button>${roundControls}` : ''}`;
      } else {
        return;
      }
      concessionBox.querySelector('[data-qc-apply-concession]')?.addEventListener('click', () => {
        try {
          // Plan 538: capture the operator's entries before the
          // reopen below — the reopen resets method, date, digital
          // fields, split leg 2 and the screenshot to defaults.
          const entriesBeforeConcession = captureConcessionFormEntries();
          const freshState = getState();
          const freshCustomer = freshState.customers.find(c => c.id === customerId);
          const freshBill = freshCustomer?.bills?.find(b => b.month === month);
          if (!freshCustomer || !freshBill) throw new Error('Bill not found for this concession.');
          // SISP-181: recompute from the SAME source that filled the box —
          // an uptime fill must stamp the uptime figure, never silently
          // swap in the complaint-register one.
          const fresh = useUptimeFill
            ? buildUptimeConcessionSuggestion(freshCustomer, freshBill, { referenceDate: new Date() })
            : buildConcessionSuggestion(freshCustomer, freshBill, loadComplaints());
          if (!fresh.eligible) throw new Error('No outage concession is due for this bill month.');
          // SISP-131: read the toggle rendered beside this button; off
          // (or absent) the raw suggestion is stamped unchanged.
          const effective = roundedConcessionSuggestion(fresh, {
            enabled: concessionBox.querySelector('[data-qc-round50-toggle]')?.checked === true,
            mode: concessionBox.querySelector('[data-qc-round50-mode]')?.value || 'nearest'
          });
          const next = applyConcessionToBill(freshState, customerId, month, { amount: effective.suggestedAmount, reason: fresh.reason, rounding: effective.rounding });
          // Batch23 QC3: on save-fail nothing reopened, nothing
          // re-priced — the form stands exactly as typed.
          if (!commitSaveState(next)) { toastSaveFailedRetry(); return; }
          uptimeConcessionFill = null;
          openCustomerCollectionForm(customerId);
          // Plan 538: restore the captured entries — the reopen
          // above reset them; the amount is set separately below
          // to the post-concession net balance, not the old figure.
          restoreConcessionFormEntries(entriesBeforeConcession);
          // Batch27 QC2: the snap moves the amount by ONLY the
          // concession rakam from the tender/payable that stood in
          // the form (4,700 -> 4,500) — never to the target bill's
          // net balance alone, which dropped every other bill and
          // the baqaya. Single-bill old behaviour is the same figure
          // (tender = gross balance, minus concession = net). Split
          // legs stand achhootay: the captured leg-1 amount returns
          // verbatim. Nothing due reads blank, as before.
          if (amountInput) {
            if (entriesBeforeConcession.splitOn) {
              amountInput.value = entriesBeforeConcession.amountText || '';
            } else {
              const snappedCents = quickCollectSnapAmountCents({
                tenderCents: Math.round(Number(entriesBeforeConcession.amountText || 0) * 100),
                payableCents: entriesBeforeConcession.payableCents,
                forgivenCents: Math.round(Number(effective.suggestedAmount || 0) * 100),
                applied: true,
              });
              amountInput.value = snappedCents > 0 ? wholeNumberAmountText(snappedCents / 100) : '';
            }
          }
          // Batch27 QC2: remaining, under/over, choice, waada,
          // preview and direct-save refresh with the snapped amount.
          refreshAmountDerivedLines();
          if (typeof onToast === 'function') onToast(t('qc_toast_concession_applied', null, { amount: effective.suggestedAmount, month }));
        } catch (err) {
          if (typeof onToast === 'function') onToast(err.message);
        }
      });
      // SISP-131: keep the apply button's amount + rounded-from hint in
      // step with the toggle/mode; a rounded figure of Rs. 0 cannot be
      // stamped (concessions must be positive), so the button disables.
      concessionBox.querySelectorAll('[data-qc-round50-toggle], [data-qc-round50-mode]').forEach(control => control.addEventListener('change', () => {
        const button = concessionBox.querySelector('[data-qc-apply-concession]');
        if (!button) return;
        const effective = roundedConcessionSuggestion(suggestion, {
          enabled: concessionBox.querySelector('[data-qc-round50-toggle]')?.checked === true,
          mode: concessionBox.querySelector('[data-qc-round50-mode]')?.value || 'nearest'
        });
        button.textContent = `Apply ${formatPKR(effective.suggestedAmount)} Outage Concession`;
        button.disabled = effective.suggestedAmount <= 0;
        const hint = concessionBox.querySelector('[data-qc-round50-hint]');
        if (hint) {
          hint.hidden = !effective.rounding;
          hint.textContent = effective.rounding ? `(${t('round50_rounded_from', null, { amount: formatPKR(effective.rawSuggestedAmount) })})` : '';
        }
      }));
      concessionBox.querySelector('[data-qc-remove-concession]')?.addEventListener('click', () => {
        try {
          // Plan 538: capture first — the reopen below resets the
          // form, exactly like the Apply path above.
          const entriesBeforeConcession = captureConcessionFormEntries();
          const removedCents = Math.round(Number(suggestion.existingAmount || 0) * 100);
          const next = removeConcessionFromBill(getState(), customerId, month, { reason: 'Outage concession removed by owner' });
          if (!commitSaveState(next)) { toastSaveFailedRetry(); return; }
          uptimeConcessionFill = null;
          openCustomerCollectionForm(customerId);
          restoreConcessionFormEntries(entriesBeforeConcession);
          // Batch27 QC2: removing adds ONLY the concession rakam
          // back to the tender that stood in the form (4,500 ->
          // 4,700); a blank tender reads the fresh full payable.
          // Split legs stand achhootay, verbatim.
          if (amountInput) {
            if (entriesBeforeConcession.splitOn) {
              amountInput.value = entriesBeforeConcession.amountText || '';
            } else {
              const snappedCents = quickCollectSnapAmountCents({
                tenderCents: Math.round(Number(entriesBeforeConcession.amountText || 0) * 100),
                // The net payable that stood before removal.
                payableCents: entriesBeforeConcession.payableCents,
                forgivenCents: removedCents,
                applied: false,
              });
              amountInput.value = snappedCents > 0 ? wholeNumberAmountText(snappedCents / 100) : '';
            }
          }
          refreshAmountDerivedLines();
          if (typeof onToast === 'function') onToast(t('qc_toast_concession_removed', null, { month }));
        } catch (err) {
          if (typeof onToast === 'function') onToast(err.message);
        }
      });
    } catch {
      concessionBox.innerHTML = '';
    }
  }

  // SISP-101: 1-click late-fee waiver toggle for the selected bill.
  // Renders only when that bill still carries an unpaid late fee: an
  // enabled checkbox when the amount in the form covers the full
  // principal (ticking snaps the amount to the principal still due —
  // the concession Apply precedent), a disabled checkbox with the
  // principal figure when it does not. Hidden for advance collections
  // and while SISP-43 ticket charges are pending (that combined-
  // payable flow owns the sheet). The submit re-plans the gate inside
  // executeQuickCollection, so this box is presentation + intent only.
  function renderWaiverBox(customerId, month) {
    if (!waiverBox) return;
    waiverBox.innerHTML = '';
    try {
      if (advanceCheckbox?.checked) return;
      const state = getState();
      if (!state || !customerId || !month) return;
      const customer = state.customers.find(c => c.id === customerId);
      const bill = customer?.bills?.find(b => b.month === month);
      if (!customer || !bill) return;
      if (activeDefaults && activeDefaults.customerId === customerId && activeDefaults.ticketChargesPending > 0) return;
      const summary = calculatePaymentAllocations(state).forMonth(customerId, month);
      // Sharafat 1: on a split the tendered amount is both legs
      // together — the gate is the combined payment against the
      // full principal, the same figure the recorder will judge the
      // split's waiver on.
      const paymentAmountCents = quickCollectCombinedTenderCents(amountInput?.value, splitAmountInput?.value, splitToggle?.checked);
      const plan = planLateFeeWaiver({
        bill,
        balanceDueCents: summary?.balanceDueCents,
        lateFeeCents: summary?.lateFeeCents,
        paymentAmountCents
      });
      if (!plan.eligible && plan.reason !== 'partial-principal') { waiverForgivenCents = 0; return; }
      // Batch27 QC2: the outstanding fee is the rakam every
      // payable-derived line subtracts while the tick stands.
      waiverForgivenCents = plan.outstandingFeeCents ?? 0;
      const feeStr = `PKR ${(plan.waivedAmountCents / 100).toLocaleString('en-PK')}`;
      if (plan.eligible) {
        waiverBox.innerHTML = `
          <label class="qc-late-fee-waiver-row">
            <input type="checkbox" data-qc-waive-late-fee${waiverTicked ? ' checked' : ''}>
            <span>${escapeHtml(t('lfw_toggle', null, { amount: feeStr }))}</span>
          </label>
          <p class="qc-late-fee-waiver-note">${escapeHtml(t('lfw_note_full'))}</p>`;
        const checkbox = waiverBox.querySelector('[data-qc-waive-late-fee]');
        checkbox?.addEventListener('change', () => {
          waiverTicked = checkbox.checked === true;
          waiverForgivenCents = plan.outstandingFeeCents ?? 0;
          if (!amountInput) return;
          // Sharafat 1: on a split the two leg amounts ARE the
          // tender — rewriting a leg would corrupt the split the
          // operator typed. The waiver only forgives the fee; the
          // leg amounts stand achhootay.
          // Batch27 QC2: otherwise the snap moves the amount by
          // ONLY the forgiven fee from the tender/payable standing
          // in the field (4,700 payable -> 4,500 on tick, back to
          // 4,700 on untick) — never to the target bill's principal
          // alone, which dropped every other bill and the baqaya.
          if (!splitToggle?.checked) {
            const grossPayableCents = Math.round(Number(activeDefaults?.payableTotal ?? 0) * 100);
            const targetCents = quickCollectSnapAmountCents({
              tenderCents: Math.round(Number(amountInput.value || 0) * 100),
              // Tick reads the gross payable; untick reads the net
              // payable that stood while ticked.
              payableCents: waiverTicked ? grossPayableCents : Math.max(0, grossPayableCents - (plan.outstandingFeeCents ?? 0)),
              forgivenCents: plan.outstandingFeeCents ?? 0,
              applied: waiverTicked,
            });
            amountInput.value = targetCents > 0 ? (targetCents / 100).toFixed(2) : '';
          }
          renderWaiverBox(customerId, month);
          // Plan 540: the re-render replaces the checkbox just
          // ticked — without this, focus falls back to the document
          // body and a keyboard operator loses their place in the
          // form. The replacement is the same control, re-created.
          const replacement = waiverBox.querySelector('[data-qc-waive-late-fee]');
          if (replacement && !replacement.disabled) replacement.focus();
          // Batch27 QC2: the snap is programmatic (no input event) —
          // remaining, under/over warnings, overpayment choice,
          // waada, preview and direct-save all refresh together.
          refreshAmountDerivedLines();
          // Batch17 QC: waiver box sits outside the form, so its
          // tick saves the draft explicitly.
          saveQuickCollectDraft();
        });
      } else {
        waiverBox.innerHTML = `
          <label class="qc-late-fee-waiver-row is-disabled">
            <input type="checkbox" data-qc-waive-late-fee disabled${waiverTicked ? ' checked' : ''}>
            <span>${escapeHtml(t('lfw_toggle', null, { amount: feeStr }))}</span>
          </label>
          <p class="qc-late-fee-waiver-note">${escapeHtml(t('lfw_note_partial', null, { amount: `PKR ${(plan.principalDueCents / 100).toLocaleString('en-PK')}` }))}</p>`;
      }
    } catch {
      waiverBox.innerHTML = '';
    }
  }

  // Owner feature: Change Package row in the payment step. Shows the
  // customer's CURRENT package (label + monthly fee) and a picker of the
  // real package catalogue; one tap on "Change package" applies
  // changeCustomerPackage, saves through the host, and reopens this same
  // form so the amount field, quick chips and dues header immediately
  // reflect the new package's bill — the collector never leaves the
  // sheet. The success toast carries an Undo that restores the exact
  // pre-change state (the inline bill editor's established pattern).
  function renderPackageBox(customerId) {
    if (!packageBox) return;
    packageBox.innerHTML = '';
    try {
      const state = getState();
      if (!state || !customerId) return;
      const customer = state.customers.find(c => c.id === customerId);
      if (!customer) return;
      const month = getPakistanLocalDate().slice(0, 7);
      const currentPkg = effectiveBillPackage(customer);
      const fee = Number(customer.monthlySellingAmount);
      const currentText = (customer.packageSpeed ?? '').trim()
        ? t('qcpkg_current', null, {
          label: currentPkg?.label ?? customer.packageSpeed,
          amount: Number.isFinite(fee) && fee > 0 ? formatPKR(fee) : t('qcpkg_fee_not_set')
        })
        : t('qcpkg_none');
      const isFree = isFreeConnectionCustomer(customer);
      const isPaused = !isFree && isBillingPaused(customer, month);
      const freeNote = isFree
        ? `<p class="qc-package-note">${escapeHtml(t('qcpkg_free_note'))}</p>`
        : '';
      const pausedNote = isPaused
        ? `<p class="qc-package-note">${escapeHtml(t('qcpkg_paused_note'))}</p>`
        : '';
      // Plan 541: name the month the change reprices. The change
      // always touches the CURRENT month's bill, while the form's
      // payment targets the earliest unpaid month — often an older
      // one — so the box states the month and flags the difference.
      // When billing is paused or the connection is free, no bill is
      // repriced at all, so the line is omitted: naming the current
      // month would contradict the paused note, and a free connection
      // has no bill to name. The existing paused/free note speaks.
      const formTargetMonth = monthSelect?.value || activeDefaults?.targetMonth || null;
      const appliesFromLine = (!isFree && !isPaused)
        ? `<p class="qc-package-note">${escapeHtml(t('qcpkg_applies_from', null, { month: monthLabel(month) }))}</p>`
        : '';
      const differsNote = (!isFree && !isPaused && formTargetMonth && formTargetMonth !== month)
        ? `<p class="qc-package-note">${escapeHtml(t('qcpkg_applies_differs', null, { month: monthLabel(formTargetMonth) }))}</p>`
        : '';
      // QC Modal Overhaul 2: the catalogue order is NOT the price
      // order (package-catalog.js lists 1000, 1600, 1500, 2500, 2000,
      // 3000) — the dropdown sorts a render-local copy ascending by
      // price, so the catalogue's source order is untouched.
      packageBox.innerHTML = `
        <div class="qc-package-row">
          <span class="qc-package-current">📦 ${escapeHtml(currentText)}</span>
        </div>
        <div class="qc-package-row">
          <select id="quickCollectPackageSelect" class="qc-input" aria-label="${escapeHtml(t('qcpkg_label'))}">
            <option value="">${escapeHtml(t('qcpkg_pick'))}</option>
            ${[...BILL_PACKAGES].sort((a, b) => a.price - b.price).map(p => `<option value="${escapeHtml(p.id)}" ${currentPkg && p.id === currentPkg.id ? 'disabled' : ''}>${escapeHtml(p.label)} · ${escapeHtml(formatPKR(p.price))}</option>`).join('')}
          </select>
          <button type="button" class="secondary-button qc-package-apply" data-qc-change-package disabled>${escapeHtml(t('qcpkg_change_btn'))}</button>
        </div>
        ${appliesFromLine}${differsNote}${freeNote}${pausedNote}`;
      const select = packageBox.querySelector('#quickCollectPackageSelect');
      const applyBtn = packageBox.querySelector('[data-qc-change-package]');
      select?.addEventListener('change', () => {
        if (applyBtn) applyBtn.disabled = !select.value || packageChangeBusy;
      });
      applyBtn?.addEventListener('click', () => {
        if (packageChangeBusy || !select?.value) return;
        packageChangeBusy = true;
        applyBtn.disabled = true;
        try {
          const beforeState = getState();
          const result = changeCustomerPackage(beforeState, customerId, select.value, new Date());
          if (!result.changed) {
            if (typeof onToast === 'function') onToast(t('qcpkg_same'));
            return;
          }
          // Polish #13: the reopen below re-prefills the amount from
          // the new dues — capture what the operator had first, so a
          // typed 2,500 is never silently replaced by the new prefill.
          const amountBeforeChange = amountInput ? amountInput.value : '';
          const suggestedBeforeChange = activeDefaults ? activeDefaults.suggestedAmount : null;
          // Plan 623: the reopen below also resets the method, date,
          // reference, sender, notes, split leg 2 and screenshot —
          // capture them the same way Plan 538 does for the
          // concession Apply/Remove reopen, so the whole form
          // survives the package change, not just the amount.
          const entriesBeforePackageChange = captureConcessionFormEntries();
          // Batch23 QC3: a failed write never reopens as if the
          // package changed, and never offers an undo for a change
          // that did not save.
          if (!commitSaveState(result.nextState)) { toastSaveFailedRetry(); return; }
          openCustomerCollectionForm(customerId, packageChangeAmountOptions(amountBeforeChange, suggestedBeforeChange, result.balanceDue));
          // Plan 623: restore the captured entries — the reopen above
          // reset them. The amount is NOT in the captured entries, so
          // polish #13's amount rule is untouched by construction.
          restoreConcessionFormEntries(entriesBeforePackageChange);
          // Plan 377/432: the reopen sets the amount programmatically
          // (no input event), so the words and the change refresh
          // explicitly — same as the concession Apply path.
          renderAmountWordsLine();
          renderCashChange();
          if (typeof onToast === 'function') {
            const message = !result.billSkipped && result.bill
              ? t('qcpkg_done', null, {
                label: result.package.label,
                month: result.month,
                amount: formatPKR(Number(result.bill.dueAmount)),
                due: formatPKR(result.balanceDue ?? 0)
              })
              : t('qcpkg_done_nobill', null, { label: result.package.label, month: result.month });
            onToast(message, {
              type: 'success',
              title: t('qcpkg_change_btn'),
              actionLabel: t('qcpkg_undo'),
              duration: 8000,
              onAction: () => {
                if (!commitSaveState(beforeState)) { toastSaveFailedRetry(); return; }
                // Polish #13: Undo restores the exact pre-change
                // amount — the typed figure when the operator had
                // entered one, otherwise the fresh prefill, which on
                // the restored state IS the old prefill. The undo-time
                // field cannot tell a typed figure from the figure the
                // reopen itself wrote, so the pre-change capture from
                // the apply tap is what decides — not a fresh capture.
                openCustomerCollectionForm(customerId, packageChangeAmountOptions(amountBeforeChange, suggestedBeforeChange, null));
                // Plan 623: Undo restores the same entries the Apply
                // tap captured — the reopen above reset them, exactly
                // like the Apply path. The captured entries live in
                // the Apply closure, same as amountBeforeChange.
                restoreConcessionFormEntries(entriesBeforePackageChange);
                renderAmountWordsLine();
                renderCashChange();
              }
            });
          }
        } catch (err) {
          if (typeof onToast === 'function') onToast(err.message, { type: 'error' });
        } finally {
          packageChangeBusy = false;
        }
      });
    } catch {
      packageBox.innerHTML = '';
    }
  }

  // Plan 539: capture the form's entries when the operator leaves
  // via Back to the picker, and restore them when the same customer
  // is re-picked in the same modal opening. A different customer, a
  // save, or a modal close drops the draft — see the clear sites in
  // restoreBackToPickDraft, the success paths and handleDialogClosed.
  // The restore is a plain re-pick only: it never runs for a
  // package-change reopen (amountOverride) or a repeat payment
  // (emptyAmount), where those callers own the amount.
  function captureBackToPickDraft() {
    if (!activeCustomerId) return;
    backToPickDraft = {
      customerId: activeCustomerId,
      amount: amountInput ? String(amountInput.value || '') : '',
      method: methodSelect ? String(methodSelect.value || '') : '',
      date: dateInput ? String(dateInput.value || '') : '',
      transactionId: transactionIdInput ? String(transactionIdInput.value || '') : '',
      senderName: senderNameInput ? String(senderNameInput.value || '') : '',
      senderDigits: senderDigitsInput ? String(senderDigitsInput.value || '') : '',
      month: monthSelect ? String(monthSelect.value || '') : ''
    };
  }

  function restoreBackToPickDraft(customerId, options = {}) {
    if (!backToPickDraft) return;
    // Picking a different customer drops the draft — it belongs to
    // the customer it was typed for.
    if (backToPickDraft.customerId !== customerId) {
      backToPickDraft = null;
      return;
    }
    // A package-change reopen (amountOverride) and a repeat payment
    // (emptyAmount) own the amount; the draft never overrides them.
    // Polish #13's rule still decides a package-change amount — the
    // restored typed figure survives it exactly like any typed
    // figure, because the package-change caller captures the field
    // after this restore.
    if (options && (options.emptyAmount === true || (options.amountOverride !== undefined && options.amountOverride !== null))) return;
    const draft = backToPickDraft;
    backToPickDraft = null;
    if (amountInput) amountInput.value = draft.amount;
    if (dateInput) dateInput.value = draft.date;
    // Plan 544: the restored date re-lights its chip.
    syncDateChips();
    // QC Modal Overhaul 2: the restored date decides whether the
    // picker shows (a custom date keeps it visible).
    syncDateInputVisibility();
    if (methodSelect) {
      methodSelect.value = draft.method;
      syncMethodChips(draft.method);
      updateDigitalVisibility(draft.method);
    }
    if (transactionIdInput) transactionIdInput.value = draft.transactionId;
    // TID prefix auto-fill (D3/D6): the draft is the operator's typed
    // value — it wins over any pre-filled prefix (the tracked prefix
    // clears unless the restored value IS the prefix, e.g. a
    // Back-to-pick draft that captured the pre-filled prefix itself),
    // and the indicator syncs to the restored value.
    syncTrackedTidPrefixAfterRestore(1);
    // Sender autofill follow-up: the typed sender rides the draft
    // like the TID — restored AFTER the method block above, whose
    // updateDigitalVisibility would otherwise wipe it on a
    // non-digital method. Without this, a typed-new sender lost on
    // Back would silently revert to the autofilled old one.
    if (senderNameInput) senderNameInput.value = draft.senderName || '';
    if (senderDigitsInput) senderDigitsInput.value = draft.senderDigits || '';
    if (monthSelect && draft.month) {
      monthSelect.value = draft.month;
      // The draft month always came from this same select in this
      // same opening, so it is one of the rebuilt options; refresh
      // the month-dependent boxes exactly as a manual month pick
      // would — but only when the month actually moved.
      if (draft.month !== activeDefaults?.targetMonth) refreshMonthDependentBoxes();
    }
    // The amount-dependent lines follow the restored amount, exactly
    // as a typed amount refreshes them. (No next-receipt re-render
    // here: the receipt number follows the month, not the amount —
    // the month refresh above already re-numbers it when the month
    // moved, and the open already rendered it when it did not.)
    renderAmountWordsLine();
    renderCashChange();
    renderSettlementPreview();
    renderOverpaymentChoice();
    renderUnderpaymentWarning();
    // Plan 629: the restored amount re-states the bill + remaining
    // line the same way.
    renderRemainingLine();
    // Plan 630: the restored amount re-states the warning the same way.
    renderOverpaymentWarningLine();
    // Plan 633: the restored amount re-states the leg-2 line the same way.
    renderSplitLeg2Remaining();
    renderRemainderWaadaRow();
    renderSplitTotal();
    // Batch22 QC4: restored amount — direct-save label follows.
    syncDirectSaveButton();
    // The prefill line names the oldest open bill as the amount's
    // source — hide it when the restored amount is the operator's
    // own figure rather than the suggested one (the polish #13
    // precedent: the amount no longer "came from" that bill).
    if (prefillLine && Number(draft.amount) !== activeDefaults?.suggestedAmount) {
      prefillLine.innerHTML = '';
      prefillLine.hidden = true;
    }
  }

  // Batch2 QC draft persist/restore.
  const qcDraftBanner = document.getElementById('quickCollectDraftBanner');
  const qcDraftFields = () => ({
    amount: amountInput?.value ?? '', method: methodSelect?.value ?? '',
    date: dateInput?.value ?? '', month: monthSelect?.value ?? '',
    note: urduNoteInput?.value ?? '', paidBy: paidByInput?.value ?? '',
    collectedBy: collectedByInput?.value ?? '',
    transactionId: transactionIdInput?.value ?? '',
    senderName: senderNameInput?.value ?? '', senderDigits: senderDigitsInput?.value ?? '',
    advance: !!advanceCheckbox?.checked, advanceTarget: advanceTargetSelect?.value ?? '',
    autoMonth: autoMonthSelect?.value ?? '', autoMonthManual: !!autoMonthManual,
    autoDueDate: autoDueDateInput?.value ?? '', autoDueManual: !!autoDueManual,
    split: !!splitToggle?.checked, splitAmount: splitAmountInput?.value ?? '',
    splitMethod: splitMethodSelect?.value ?? '',
    splitTransactionId: splitTransactionIdInput?.value ?? '',
    // Batch8 QC: the whole form rides the draft — cross-payer,
    // excess purpose, approver, tag, promise, contributor and the
    // split sender/override fields used to fall off on restore
    // while the banner still said the draft was restored.
    crossPayer: crossPayerSelect?.value ?? '',
    crossPayerName: crossPayerNameInput?.value ?? '',
    crossRelationship: crossRelationshipInput?.value ?? '',
    excessPurpose: excessCashPurposeSelect?.value ?? '',
    largeCashApprover: largeCashApproverInput?.value ?? '',
    categoryTag: categoryTagSelect?.value ?? '',
    promiseLink: promiseLinkSelect?.value ?? '',
    contributor: contributorSelect?.value ?? '',
    overrideReason: overrideReasonInput?.value ?? '',
    splitSenderName: splitSenderNameInput?.value ?? '',
    splitSenderDigits: splitSenderDigitsInput?.value ?? '',
    splitOverrideReason: splitOverrideReasonInput?.value ?? '',
    // Batch17 QC: payment-affecting decisions ride the draft too
    // — overpayment choice, remainder waada, waiver tick and
    // cash-received used to reset silently on restore.
    overpaymentChoice: overpaymentChoiceBox?.querySelector?.('input[name="quickCollectOverpaymentChoice"]:checked')?.value ?? '',
    remainderWaadaDate: selectedRemainderWaadaDate ?? '',
    remainderWaadaSkipped: !!remainderWaadaSkipped,
    waiverTicked: !!waiverTicked,
    cashReceived: cashReceivedInput?.value ?? '',
    // Batch24 QC1: proof presence flags only — the images live in
    // the separate device proof key, never in this record, so the
    // banner can say "proof attached" without the draft (or any
    // backup/export of it) ever carrying a screenshot.
    proofAttached: isPaymentProofDataUrl(currentScreenshotDataUrl),
    splitProofAttached: isPaymentProofDataUrl(splitScreenshotDataUrl)
  });
  const qcDraftDetailEl = qcDraftBanner?.querySelector('.qc-draft-detail') ?? null;
  // Batch24 QC4/QC1: read/write the per-customer draft map and the
  // separate proof map. Both device keys only — neither is part of
  // the ledger state, so backup/export never carries a draft or a
  // proof screenshot.
  const readQuickCollectDraftMap = () => {
    try { return parseQuickCollectDraftMap(localStorage.getItem(QUICK_COLLECT_DRAFT_KEY)); } catch { return {}; }
  };
  const readQuickCollectDraftProofMap = () => {
    // Batch30 QC: proof expiry follows its draft (see
    // parseQuickCollectDraftProofMap) — an edited draft keeps its
    // proof alive past the proof stamp's own 24h.
    try {
      return parseQuickCollectDraftProofMap(
        localStorage.getItem(QUICK_COLLECT_DRAFT_PROOF_KEY),
        Date.now(), readQuickCollectDraftMap());
    } catch { return {}; }
  };
  const writeQuickCollectDraftMaps = (draftMap, proofMap) => {
    try {
      if (Object.keys(draftMap).length) localStorage.setItem(QUICK_COLLECT_DRAFT_KEY, JSON.stringify(draftMap));
      else localStorage.removeItem(QUICK_COLLECT_DRAFT_KEY);
    } catch {}
    // Batch30 QC: a null proofMap leaves the proof key untouched —
    // ordinary typing/merging never re-serialises proof data URLs.
    if (proofMap === null || proofMap === undefined) return;
    try {
      if (Object.keys(proofMap).length) localStorage.setItem(QUICK_COLLECT_DRAFT_PROOF_KEY, JSON.stringify(proofMap));
      else localStorage.removeItem(QUICK_COLLECT_DRAFT_PROOF_KEY);
    } catch {}
  };
  // Batch30 QC: the 5-draft cap eviction is never silent — the
  // operator is told the oldest unsaved draft was removed.
  const toastDraftEviction = (draftMap) => {
    if (draftMap?.evictedCustomerId && typeof onToast === 'function') {
      onToast(qcText('qc_draft_evicted',
        'Draft limit reached — the oldest unsaved draft was removed.'));
    }
  };
  // Batch18 QC: a saved payment only drops ITS OWN draft — another
  // customer's unsaved draft must survive a save here. Batch24 QC4:
  // with the per-customer map that is now structural — clearing one
  // customer removes only their entry (and their proof entry).
  const clearQuickCollectDraft = (expectedCustomerId = null) => {
    // Batch30 QC: no customer named = no-op. Clearing with a null
    // id used to wipe EVERY customer's draft and proof; a draft
    // only falls to its own save or its own explicit Discard.
    if (!expectedCustomerId) return;
    const draft = readQuickCollectDraftMap()[expectedCustomerId] ?? null;
    if (draft && draft.customerId !== expectedCustomerId) return;
    const draftMap = readQuickCollectDraftMap();
    const proofMap = readQuickCollectDraftProofMap();
    delete draftMap[expectedCustomerId];
    delete proofMap[expectedCustomerId];
    writeQuickCollectDraftMaps(draftMap, proofMap);
    if (qcDraftDetailEl) qcDraftDetailEl.textContent = '';
    if (qcDraftBanner) qcDraftBanner.hidden = true;
  };
  // Batch29 QC4: today's figures for the draft banner comparison —
  // only while the defaults on screen are this customer's own.
  const qcDraftPayableContext = () => (
    activeDefaults && activeDefaults.customerId === activeCustomerId
      ? { payableTotal: activeDefaults.payableTotal, targetMonth: activeDefaults.targetMonth, todayDate: getPakistanLocalDate() }
      : null);
  const saveQuickCollectDraft = () => {
    if (!activeCustomerId) return;
    try {
      const fields = qcDraftFields();
      // Batch29 QC2: a form-step edit stamps source 'form' — the
      // one screen then treats it as a rich draft (banner + review),
      // never a silent overwrite. A restored one-screen draft the
      // operator edits here becomes rich the same way.
      const draftRecord = {
        customerId: activeCustomerId, savedAt: Date.now(), source: 'form', fields
      };
      const draftMap = upsertQuickCollectDraft(readQuickCollectDraftMap(), draftRecord);
      // Batch24 QC1: proof images go to the separate proof key,
      // pruned to customers who still hold a draft (cap eviction
      // drops the evicted customer's proof with their draft). The
      // proof map is only rewritten when a proof actually changed,
      // so ordinary typing never re-serialises screenshots.
      // Batch30 QC: an unchanged proof needs no rewrite to stay
      // alive — its expiry follows this draft's fresh savedAt on
      // read; the quota-fail flag clearing below is unchanged.
      const proofMap = readQuickCollectDraftProofMap();
      const storedProof = proofMap[activeCustomerId] ?? { leg1: '', leg2: '' };
      const leg1Proof = fields.proofAttached ? currentScreenshotDataUrl : '';
      const leg2Proof = fields.splitProofAttached ? splitScreenshotDataUrl : '';
      let nextProofMap = proofMap;
      const proofOrphaned = Object.keys(proofMap).some((id) => !draftMap[id]);
      if (storedProof.leg1 !== leg1Proof || storedProof.leg2 !== leg2Proof || proofOrphaned) {
        nextProofMap = upsertQuickCollectDraftProof(proofMap, activeCustomerId, {
          leg1: leg1Proof, leg2: leg2Proof, savedAt: draftRecord.savedAt
        });
        for (const id of Object.keys(nextProofMap)) {
          if (!draftMap[id]) delete nextProofMap[id];
        }
        try {
          if (Object.keys(nextProofMap).length) localStorage.setItem(QUICK_COLLECT_DRAFT_PROOF_KEY, JSON.stringify(nextProofMap));
          else localStorage.removeItem(QUICK_COLLECT_DRAFT_PROOF_KEY);
        } catch {
          // Proof could not be stored (quota) — the flags must not
          // claim an attached proof the restore cannot bring back.
          fields.proofAttached = false;
          fields.splitProofAttached = false;
        }
      }
      localStorage.setItem(QUICK_COLLECT_DRAFT_KEY, JSON.stringify(draftMap));
      toastDraftEviction(draftMap);
      // Batch13 QC: banner detail never goes stale — an edit after
      // restore refreshes amount/time in place.
      if (qcDraftBanner && !qcDraftBanner.hidden && qcDraftDetailEl) {
        qcDraftDetailEl.textContent = quickCollectDraftDetail(draftRecord, qcDraftPayableContext());
      }
    } catch {}
  };
  // Batch14 QC: language toggle re-renders every dynamic form-step
  // line — draft banner detail (rakam/waqt), auto-month reason,
  // bill-month line and manual due line. Static data-i18n parts
  // already flip via updateDocumentTranslations; these did not.
  const refreshQcLanguageLines = () => {
    if (qcDraftBanner && !qcDraftBanner.hidden && qcDraftDetailEl) {
      // Batch24 QC4: this customer's own draft from the map — a
      // missing/expired entry hides the banner, other customers'
      // drafts are never touched by a language toggle.
      const draft = activeCustomerId ? (readQuickCollectDraftMap()[activeCustomerId] ?? null) : null;
      if (!draft) qcDraftBanner.hidden = true;
      else qcDraftDetailEl.textContent = quickCollectDraftDetail(draft, qcDraftPayableContext());
    }
    // Batch24 QC3: split proof picker label/remove follow language.
    const splitProofLabel = document.getElementById('quickCollectSplitScreenshotLabel');
    if (splitProofLabel) splitProofLabel.textContent = t('qc_split_proof_label');
    if (splitRemoveScreenshotBtn) splitRemoveScreenshotBtn.textContent = t('qc_proof_remove');
    renderAutoMonthLine();
    renderBillMonthLine();
    if (autoDueLine) { autoDueLine.hidden = !autoDueManual; autoDueLine.textContent = autoDueManual ? t('qc_auto_due_manual') : ''; }
  };
  document.addEventListener('shahdara:language-change', refreshQcLanguageLines);
  const restoreQuickCollectDraft = (customerId, options = {}) => {
    // Batch3 QC: a package-change reopen (amountOverride) and a
    // repeat payment (emptyAmount) own the amount — the saved draft
    // never overrides them, same carve-out as the Back-to-pick draft.
    if (options && (options.emptyAmount === true || (options.amountOverride !== undefined && options.amountOverride !== null))) return;
    // Batch24 QC4: only THIS customer's draft restores; another
    // customer's draft stays saved for their own reopen.
    const draft = readQuickCollectDraftMap()[customerId] ?? null;
    if (!draft) { if (qcDraftBanner) qcDraftBanner.hidden = true; return; }
    const f = draft.fields ?? {};
    // Batch24 QC1: the proof screenshots restore from the separate
    // device proof key, previews included. Flags reconcile with
    // what actually came back — an evicted/expired proof never
    // leaves the banner claiming an attachment that is gone.
    const proofEntry = readQuickCollectDraftProofMap()[customerId] ?? null;
    proofRaceGuardLeg1.invalidate();
    proofRaceGuardLeg2.invalidate();
    showProofPreview(1, proofEntry?.leg1 ?? '');
    showProofPreview(2, proofEntry?.leg2 ?? '');
    f.proofAttached = isPaymentProofDataUrl(currentScreenshotDataUrl);
    f.splitProofAttached = isPaymentProofDataUrl(splitScreenshotDataUrl);
    // Batch3 QC: an empty saved value restores as empty — the draft
    // is what the operator left, blank fields included.
    const setVal = (el, v) => { if (el && v !== undefined && v !== null) el.value = v; };
    setVal(amountInput, f.amount); setVal(methodSelect, f.method);
    setVal(dateInput, f.date); setVal(monthSelect, f.month);
    setVal(urduNoteInput, f.note); setVal(paidByInput, f.paidBy);
    setVal(collectedByInput, f.collectedBy);
    setVal(transactionIdInput, f.transactionId);
    setVal(senderNameInput, f.senderName); setVal(senderDigitsInput, f.senderDigits);
    // Batch29 QC1: a one-screen draft carries no advance/split
    // choice — absent keys leave the form's own defaults (the
    // settled-customer Advance pre-tick included) exactly as
    // opened; a form draft's explicit booleans restore as before.
    if (advanceCheckbox && 'advance' in f) advanceCheckbox.checked = !!f.advance;
    setVal(advanceTargetSelect, f.advanceTarget);
    if (splitToggle && 'split' in f) splitToggle.checked = !!f.split;
    setVal(splitAmountInput, f.splitAmount); setVal(splitMethodSelect, f.splitMethod);
    setVal(splitTransactionIdInput, f.splitTransactionId);
    // Batch8 QC: restore the fields above too; an old draft without
    // them leaves the form defaults exactly as they were.
    setVal(crossPayerSelect, f.crossPayer);
    setVal(crossPayerNameInput, f.crossPayerName);
    setVal(crossRelationshipInput, f.crossRelationship);
    setVal(excessCashPurposeSelect, f.excessPurpose);
    setVal(largeCashApproverInput, f.largeCashApprover);
    setVal(categoryTagSelect, f.categoryTag);
    setVal(promiseLinkSelect, f.promiseLink);
    setVal(contributorSelect, f.contributor);
    setVal(overrideReasonInput, f.overrideReason);
    setVal(splitSenderNameInput, f.splitSenderName);
    setVal(splitSenderDigitsInput, f.splitSenderDigits);
    setVal(splitOverrideReasonInput, f.splitOverrideReason);
    // Chief 2026-12-28: restored manual billing-month choice wins
    // over fresh detection; an old draft without it re-detects.
    if (f.autoDueDate) { autoDueManual = !!f.autoDueManual; if (autoDueDateInput) autoDueDateInput.value = f.autoDueDate; }
    if (f.autoMonth && f.autoMonthManual) {
      autoMonthManual = true;
      applyAutoMonth(f.autoMonth);
    } else {
      // Batch14 QC: a non-manual restored draft re-detects against
      // the restored date/dues — the reason line can no longer
      // describe a different month than the one selected.
      autoMonthManual = false;
      renderAutoBillingMonth();
    }
    renderMonthNoteConditionals();
    if (typeof updateDigitalVisibility === 'function') updateDigitalVisibility(methodSelect?.value ?? '');
    if (typeof updateSplitVisibility === 'function') updateSplitVisibility();
    // Batch3 QC: the restored draft re-runs the whole amount-listener
    // render set plus method/date chip sync and the bill-month line,
    // exactly as typing those values would — never words alone.
    syncMethodChips(methodSelect?.value ?? '');
    syncDateChips();
    if (typeof syncDateInputVisibility === 'function') syncDateInputVisibility();
    renderAmountWordsLine();
    syncDirectSaveButton();
    renderSettlementPreview();
    renderOverpaymentChoice();
    // Batch17 QC: restored decisions land after their renders —
    // overpayment radio only while extra still shows, waada only
    // while still a valid chip (renderRemainderWaadaRow guards),
    // waiver tick re-planned by its box, cash-received verbatim.
    if (f.overpaymentChoice && overpaymentChoiceBox && !overpaymentChoiceBox.hidden) {
      const radio = overpaymentChoiceBox.querySelector?.(`input[name="quickCollectOverpaymentChoice"][value="${f.overpaymentChoice}"]`);
      if (radio) radio.checked = true;
    }
    if (f.remainderWaadaDate) selectedRemainderWaadaDate = f.remainderWaadaDate;
    remainderWaadaSkipped = !!f.remainderWaadaSkipped;
    waiverTicked = !!f.waiverTicked;
    if (activeCustomerId && monthSelect?.value) renderWaiverBox(activeCustomerId, monthSelect.value);
    setVal(cashReceivedInput, f.cashReceived);
    renderUnderpaymentWarning();
    renderRemainingLine();
    renderOverpaymentWarningLine();
    renderRemainderWaadaRow();
    renderSplitLeg2Remaining();
    renderSplitTotal();
    renderCashChange();
    renderBillMonthLine();
    // Batch29 QC4: restored verbatim (amount never auto-changed),
    // but the banner now compares it with today's payable/month.
    if (qcDraftDetailEl) qcDraftDetailEl.textContent = quickCollectDraftDetail(draft, qcDraftPayableContext());
    if (qcDraftBanner) qcDraftBanner.hidden = false;
  };
  paymentForm?.addEventListener('input', saveQuickCollectDraft);
  paymentForm?.addEventListener('change', saveQuickCollectDraft);
  document.getElementById('quickCollectDraftDiscardBtn')?.addEventListener('click', () => {
    clearQuickCollectDraft(activeCustomerId);
    if (activeCustomerId) openCustomerCollectionForm(activeCustomerId);
  });

  function openCustomerCollectionForm(customerId, options = {}) {
    const state = getState();
    if (!state) return;
    try {
      activeCustomerId = customerId;
      activeDefaults = getCustomerPaymentDefaults(state, customerId, new Date(), loadTickets());

      // Populate form header
      if (customerHeader) {
        // SISP-43: with billed ticket charges pending, the header shows
        // the full payable (bills + charges) with the split spelled out,
        // so the collector sees exactly what the 1-tap amount covers.
        // SISP-106: pending boost fees join the same breakdown.
        const hasTicketCharges = activeDefaults.ticketChargesPending > 0;
        const hasAddonCharges = activeDefaults.addonChargesPending > 0;
        // Owner feature (2026-10-29): pending manual baqaya joins the
        // header payable the same way, with its own split line, so the
        // collector sees the old dues inside the 1-tap amount.
        const hasBaqaya = activeDefaults.manualBaqayaPending > 0;
        // Batch26 Due (QC chhoti tabdeeli): future/installation
        // named satrein — Due card seam ho to usi ke figures,
        // warna defaults ke. Dono payable se bahar hain.
        const dueSeam = options?.dueCollectSeam ?? null;
        const futureBillShown = dueSeam ? (dueSeam.futureBillCents ?? 0) / 100 : (activeDefaults.futureBill ?? 0);
        const futureMonthShown = dueSeam?.futureMonth ?? activeDefaults.futureMonth ?? null;
        const installShown = dueSeam ? (dueSeam.installationPendingCents ?? 0) / 100 : (activeDefaults.installationPending ?? 0);
        const hasFutureBill = futureBillShown > 0;
        const hasInstallPending = installShown > 0;
        const hasExtras = hasTicketCharges || hasAddonCharges || hasBaqaya || hasFutureBill || hasInstallPending;
        const futureLineText = hasFutureBill
          ? (t('qc_head_future_bill', null, { month: futureMonthShown ? monthLabel(futureMonthShown) : '', amount: `PKR ${futureBillShown.toLocaleString('en-PK')}` }) === 'qc_head_future_bill'
            ? `Next month bill${futureMonthShown ? ` (${monthLabel(futureMonthShown)})` : ''}: PKR ${futureBillShown.toLocaleString('en-PK')} — advance tick par hi wasool hoga, aaj ke payable mein nahi`
            : t('qc_head_future_bill', null, { month: futureMonthShown ? monthLabel(futureMonthShown) : '', amount: `PKR ${futureBillShown.toLocaleString('en-PK')}` }))
          : '';
        const installLineText = hasInstallPending
          ? (t('qc_head_installation_not_bill', null, { amount: `PKR ${installShown.toLocaleString('en-PK')}` }) === 'qc_head_installation_not_bill'
            ? `Installation baqaya: PKR ${installShown.toLocaleString('en-PK')} — Collect mein bill payment nahi banta, Due card ke installation editor se wasool karein`
            : t('qc_head_installation_not_bill', null, { amount: `PKR ${installShown.toLocaleString('en-PK')}` }))
          : '';
        // Quick Collect polish (2026-11-17, D11): the footer is ONE
        // line — bill dues + ticket/add-on lines + baqaya joined with
        // ' • ' — hidden when there are no extras. The parts are plain
        // text (no per-part spans), so the line wraps as one line.
        const chargeParts = [
          `🧾 ${escapeHtml(t('qc_head_bill_dues', null, { amount: `PKR ${activeDefaults.totalDues.toLocaleString('en-PK')}` }))}`,
          ...activeDefaults.ticketChargeLines.map(line => `🔧 Murammat / Material Charge (${escapeHtml(line.ticketId)}): PKR ${Number(line.amount).toLocaleString('en-PK')}`),
          ...activeDefaults.addonChargeLines.map(line => `⚡ Speed Boost (${escapeHtml(line.boostId)}): PKR ${Number(line.amount).toLocaleString('en-PK')}`),
          ...(hasBaqaya ? [`🧾 ${escapeHtml(t('baqaya_qc_line', null, { amount: `PKR ${Number(activeDefaults.manualBaqayaPending).toLocaleString('en-PK')}` }))}`] : []),
          ...(hasFutureBill ? [`📅 ${escapeHtml(futureLineText)}`] : []),
          ...(hasInstallPending ? [`🔌 ${escapeHtml(installLineText)}`] : [])
        ];
        // Polish #11: the target bill's package + tax breakdown,
        // read-only — the bill's own figures, so the collection screen
        // can never disagree with the bill. Shown whenever the target
        // bill carries a package snapshot or a tax; an untaxed bill
        // with no package shows nothing extra.
        const targetBillTax = activeDefaults.targetBillSalesTaxCents;
        const targetBillPackage = activeDefaults.targetBillPackage;
        const packageTaxLine = (targetBillPackage || (typeof targetBillTax === 'number' && targetBillTax > 0))
          ? `<div class="qc-head-charges"><span class="qc-head-charge-line">📦 ${targetBillPackage ? `${escapeHtml(targetBillPackage.label)}: PKR ${Number(targetBillPackage.price).toLocaleString('en-PK')}` : 'Package'}${typeof targetBillTax === 'number' && targetBillTax > 0 ? ` · 🧾 Sales tax (19.5%): PKR ${Number(targetBillTax / 100).toLocaleString('en-PK')}` : ''}</span></div>`
          : '';

        // Quick Collect polish (2026-11-17, D6 + D11): the identity is
        // one line — '#N NAME (known-as)' truncating with ellipsis
        // (the full name in the title attr) — and the due box reads
        // just 'Payable'. The area·phone line is gone. The footer
        // merges bill dues + charges + baqaya into one ' • ' line,
        // hidden when there are no extras.
        const knownAs = knownAsNameFor(activeDefaults.customer);
        const displayName = knownAs ? `${activeDefaults.name} (${knownAs})` : activeDefaults.name;
        customerHeader.innerHTML = `
          <div class="qc-active-cust-bar">
            <div class="qc-cust-identity">
              <span class="qc-tag-num">#${escapeHtml(String(activeDefaults.customerNumber))}</span>
              <strong class="qc-head-name" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</strong>
            </div>
            <div class="qc-head-due-box">
              <span class="qc-box-label">${escapeHtml(t('qc_head_payable'))}</span>
              <strong class="qc-box-amt">PKR ${(hasExtras ? activeDefaults.payableTotal : activeDefaults.totalDues).toLocaleString('en-PK')}</strong>
            </div>
          </div>
          ${hasExtras ? `<div class="qc-head-charges"><span class="qc-head-charge-line">${chargeParts.join(' • ')}</span></div>` : ''}
          ${packageTaxLine}
        `;
      }

      if (dueAmountVal) {
        dueAmountVal.textContent = activeDefaults.balanceDue.toLocaleString('en-PK');
      }

      // Prefill fields
      if (amountInput) {
        amountInput.value = activeDefaults.suggestedAmount > 0 ? wholeNumberAmountText(activeDefaults.suggestedAmount) : '';
        amountInput.max = '999999';
      }
      // QC Modal Overhaul 2: the Plan 376 prefill line is gone — the
      // subtitle (renderFormSubtitle, below) renders the bill +
      // next-receipt facts into the same host. The Plan 490 and
      // Polish #13 hides below stay: they clear the host on a repeat
      // or carried-over open, and the subtitle honours the same
      // conditions when it renders.
      // Plan 490: a repeat open carries nothing over — same customer,
      // empty amount. The prefill line is hidden too: with no amount
      // prefilled there is no bill the amount "came from". Every
      // other fresh-open default is untouched: today's date, the
      // customer's remembered method, and the empty cash field. The
      // amount-dependent lines below read the emptied field, so they
      // render the empty state. (Kept as a separate step after the
      // ordinary prefill, so the ordinary prefill line above stays
      // exactly as the dues-default wiring expects it.)
      if (options && options.emptyAmount === true) {
        if (amountInput) amountInput.value = '';
        if (prefillLine) {
          prefillLine.innerHTML = '';
          prefillLine.hidden = true;
        }
      }
      // Polish #13: a package-change reopen carries the amount over —
      // either the operator's typed figure, or the new package's
      // current-month balance (see packageChangeAmountOptions). It
      // runs after the ordinary prefill so the prefill line above
      // stays exactly as the dues-default wiring expects it — and the
      // line is hidden here, because the amount no longer "came from"
      // the oldest bill, so naming that bill would mislead (the Plan
      // 490 empty-amount step's precedent). Every amount-dependent
      // line below reads the overridden field, so words, settlement
      // preview, over/underpayment, cash change and the waada row all
      // follow the carried-over figure.
      if (options && options.amountOverride !== undefined && options.amountOverride !== null) {
        if (amountInput) {
          amountInput.value = typeof options.amountOverride === 'number'
            ? (options.amountOverride > 0 ? wholeNumberAmountText(options.amountOverride) : '')
            : String(options.amountOverride);
        }
        if (prefillLine) {
          prefillLine.innerHTML = '';
          prefillLine.hidden = true;
        }
      }
      // Plan 377: the form opens with the suggested amount already
      // typed, so the words start shown, not blank.
      renderAmountWordsLine();
      // Quick Collect polish (2026-11-17, D2): the direct-save button
      // is decided on open too — a prefilled standard amount shows it
      // at once, not only after the first keystroke.
      syncDirectSaveButton();
      // QC Modal Overhaul 2: the form opens with the subtitle already
      // shown for the picked customer, so the operator can tell the
      // customer which bill it settles and which number it will get.
      renderFormSubtitle(options);
      // Plan 628: the form opens with the bill month already stated
      // next to the amount, so the operator sees which bill the
      // payment is for before anything is saved.
      renderBillMonthLine();
      // Plan 385: the form opens with the settlement preview already
      // shown for the suggested amount, so the operator can tell the
      // customer which months it settles before anything is saved.
      renderSettlementPreview();
      // Plan 386: the form opens with the choice already offered for
      // the suggested amount when it exceeds the dues.
      renderOverpaymentChoice();
      // QC month-note: the form opens with only the fields that apply
      // for the suggested amount and the default payer pick.
      renderMonthNoteConditionals();
      // Plan 387: the form opens with the warning already shown for
      // the suggested amount when it falls short of the dues.
      renderUnderpaymentWarning();
      // Plan 629: the form opens with the bill + remaining line
      // already shown for the suggested amount, so the operator sees
      // which bill the payment covers and what remains after it.
      renderRemainingLine();
      // Plan 630: the form opens with the warning already shown when
      // the suggested amount exceeds the dues, so the operator sees
      // the excess before confirming.
      renderOverpaymentWarningLine();
      // Plan 633: the form opens with the leg-2 line already shown
      // when the split is on, so the operator sees what leg 2 still
      // has to cover before typing it.
      renderSplitLeg2Remaining();
      // Plan 388: the form opens with the warning already shown when
      // the picked customer holds an open suspension record.
      renderSuspendedWarning();
      if (dateInput) {
        dateInput.value = activeDefaults.todayDate;
        dateInput.max = activeDefaults.todayDate;
      }
      // Plan 431: the remembered method is pre-selected; a customer
      // with no past payment pre-selects nothing (''), and the
      // operator picks. Batch26 QC: nothing chosen records nothing —
      // direct-save stays hidden and submit refuses inline; a fresh
      // open also drops any stale no-method error.
      if (methodSelect) {
        methodSelect.value = activeDefaults.defaultMethod ?? '';
      }
      syncMethodChips(activeDefaults.defaultMethod ?? '');
      clearQuickCollectMethodError();
      syncDirectSaveButton();
      // Plan 544: the prefilled date (today) lights the Today chip.
      syncDateChips();
      // QC Modal Overhaul 2: the prefilled date is today, so the
      // picker starts hidden — it shows only on Custom.
      syncDateInputVisibility();
      // Plan 432: the cash field starts empty for the new customer,
      // and the calculator refreshes for the pre-selected method.
      if (cashReceivedInput) cashReceivedInput.value = '';
      renderCashChange();
      if (paidByInput) {
        paidByInput.value = activeDefaults.lastPaidBy || '';
      }

      // SISP-158: the "Paid by / kis ne diya" contributor picker exists
      // ONLY for a customer who actually has contributors — everyone
      // else's sheet is pixel-identical to before. The main customer is
      // the default (empty value = untagged payment).
      if (contributorField && contributorSelect) {
        const pickedCustomer = state.customers.find(c => c.id === customerId);
        const contributors = subContributorsOf(pickedCustomer);
        if (contributors.length > 0) {
          contributorSelect.innerHTML = `<option value="">${escapeHtml(t('contrib_qc_main'))}</option>` + contributors.map((entry) => `<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.name)}</option>`).join('');
          contributorSelect.value = '';
          contributorField.hidden = false;
        } else {
          contributorSelect.innerHTML = '';
          contributorSelect.value = '';
          contributorField.hidden = true;
        }
      }

      // Plan 393: the cross-payment payer picker lists the other
      // customers (the account holder is never their own cross-payer).
      // The blank option means the account holder paid; a picked payer
      // plus the name and relationship fields record the note. The name
      // and relationship start empty on every open, like the payer field.
      if (crossPayerSelect) {
        const others = (state.customers || []).filter((entry) => entry && entry.id && entry.id !== customerId);
        crossPayerSelect.innerHTML = `<option value="">Account holder paid</option>` + others.map((entry) => `<option value="${escapeHtml(entry.id)}">#${escapeHtml(entry.customerNumber ?? '?')} ${escapeHtml(entry.name || entry.customerName || '')}</option>`).join('');
        crossPayerSelect.value = '';
      }
      if (crossPayerNameInput) crossPayerNameInput.value = '';
      if (crossRelationshipInput) crossRelationshipInput.value = '';
      // Plan 399: the promise picker lists this customer's
      // still-unpaid promises, earliest promised first — the
      // promises this payment can fulfil. The picker starts blank
      // on every open, like the payer fields — a promise picked
      // for one customer never carries over to the next.
      if (promiseLinkSelect) {
        const pickedCustomer = state.customers.find(c => c.id === customerId);
        promiseLinkSelect.innerHTML = promisePaymentLinkSelectOptions(openPromisesForCustomer(typeof loadCollectionPromises === 'function' ? loadCollectionPromises() : [], pickedCustomer));
        promiseLinkSelect.value = '';
      }
      // Plan 395: the excess cash purpose starts blank on every open,
      // like the payer fields — a purpose picked for one customer
      // never carries over to the next.
      if (excessCashPurposeSelect) excessCashPurposeSelect.value = '';
      // Plan 397: the approver starts blank on every open, like the
      // payer fields — an approval given for one customer never
      // carries over to the next. (QC month-note: the threshold input
      // is gone — the threshold is the module default, reset nowhere.)
      if (largeCashApproverInput) largeCashApproverInput.value = '';
      // Plan 398: the category tag starts at the default (collection)
      // on every open, like the payer fields — a tag picked for one
      // customer never carries over to the next.
      if (categoryTagSelect) categoryTagSelect.value = 'collection';
      // Plan 621: the collection-note fields start empty on every
      // fresh open, like the payer fields — a note typed for one
      // customer never carries over to the next. A package-change
      // reopen (amountOverride) is a mid-payment re-render, not a
      // fresh open: its notes stay until Plan 623 formalizes the
      // capture, exactly like the concession reopen's capture/restore
      // below. (Collected-at is auto-stamped at save, and Collected
      // in mohalla has no field on this form since the D13 polish —
      // only Collected-by and the Urdu note exist here to reset.)
      if (!options || options.amountOverride === undefined || options.amountOverride === null) {
        if (collectedByInput) collectedByInput.value = '';
        if (urduNoteInput) urduNoteInput.value = '';
        // Plan 632: the operator is remembered, not the last customer —
        // the last collector who saved a QC payment prefills here, so
        // the operator does not re-type their own name on every
        // payment. The Urdu note still resets to empty. An empty
        // memory reads as no operator (first payment ever, or a
        // cleared save) — the reset invents nothing. Never on a
        // package-change reopen (same guard as the reset): the typed
        // collector mid-payment must survive. The concession restore
        // runs after this reopen and wins over the prefill.
        if (collectedByInput) collectedByInput.value = readLastCollector();
      }

      // Populate billing month select — the visible label is the
      // human month ("November 2026", via monthLabel, already used
      // by the package box); the value stays YYYY-MM, which is what
      // the submit path, the month-change handler and the package
      // box all read.
      if (monthSelect) {
        const historyMonths = monthsForHistory();
        monthSelect.innerHTML = historyMonths.map(m =>
          `<option value="${m}" ${m === activeDefaults.targetMonth ? 'selected' : ''}>${monthLabel(m)}</option>`
        ).join('');
      }

      // Advance tag: reset per customer. When nothing is due at all (no
      // bill balance, no ticket charges), money can only be recorded as
      // advance credit — pre-tick the box so the 2-tap flow keeps working
      // for early payers instead of hitting core's fully-paid guard.
      if (advanceCheckbox) {
        advanceCheckbox.checked = activeDefaults.totalDues <= 0 && activeDefaults.ticketChargesPending <= 0 && activeDefaults.addonChargesPending <= 0 && activeDefaults.manualBaqayaPending <= 0;

      }

      // Advance month target: current month onward, next month
      // pre-selected. The label is the human month, like the billing
      // month select above; the value stays YYYY-MM. Only read when
      // the Advance box is ticked.
      if (advanceTargetSelect) {
        const targetDefault = defaultAdvanceTargetMonth();
        advanceTargetSelect.innerHTML = advanceTargetMonthOptions().map(m =>
          `<option value="${m}" ${m === targetDefault ? 'selected' : ''}>${monthLabel(m)}</option>`
        ).join('');
      }

      // Chief 2026-12-28: fresh open re-detects the billing month
      // (manual choice from a previous customer never carries over;
      // a restored draft below re-applies its own manual choice).
      autoMonthManual = false;
      autoDueManual = false;
      renderAutoBillingMonth();

      // SISP-30: concession badge for the target month (refreshes on month change).
      renderConcessionBox(customerId, activeDefaults.targetMonth);

      // SISP-101: late-fee waiver toggle for the target month — the
      // tick never carries over between customers.
      waiverTicked = false;
      waiverForgivenCents = 0;
      renderWaiverBox(customerId, activeDefaults.targetMonth);

      // Uptime tracking: month-end online/offline one-liner for the
      // same target month (refreshes on month change too).
      renderUptimeLine(customerId, activeDefaults.targetMonth);

      // Owner feature: Change Package row (current package + picker).
      renderPackageBox(customerId);

      // Plan 361: handling note for this customer, shown before saving.
      renderHandlingNoteBox(customerId);

      // Plan 390: standing instruction for this customer, shown before saving.
      renderStandingInstructionLine(customerId);

      // SISP-126: Remainder Waada starts un-chosen for every customer;
      // the row itself appears only if the prefilled amount is a partial.
      selectedRemainderWaadaDate = null;
      remainderWaadaSkipped = false;
      renderRemainderWaadaRow();

      // Reset digital fields
      if (transactionIdInput) transactionIdInput.value = '';
      if (senderNameInput) senderNameInput.value = '';
      if (senderDigitsInput) senderDigitsInput.value = '';
      if (overrideReasonInput) overrideReasonInput.value = '';
      // Sharafat 8: the duplicate-TID bypasses are cleared with the
      // fields — the programmatic clear above fires no `input`
      // event, so the TID listeners below never run for a fresh
      // customer form, and a bypass armed for the previous customer
      // would otherwise stay armed into this one. The keying alone
      // stops a cross-customer silence; clearing also stops a
      // same-customer, same-figures re-entry from sailing through
      // on a bypass armed for an earlier opening.
      duplicateBypassedForTxnKey = null;
      duplicateBypassedForLeg2TxnKey = null;
      if (overrideDetails) overrideDetails.open = false;
      // SISP-121: split always starts OFF for a fresh customer sheet.
      if (splitToggle) splitToggle.checked = false;
      if (splitAmountInput) splitAmountInput.value = '';
      if (splitTransactionIdInput) splitTransactionIdInput.value = '';
      if (splitOverrideReasonInput) splitOverrideReasonInput.value = '';
      if (splitSenderNameInput) splitSenderNameInput.value = '';
      if (splitSenderDigitsInput) splitSenderDigitsInput.value = '';
      // TID prefix auto-fill (D3/D6): the reset above clears both TID
      // fields programmatically (no `input` event), so the tracked
      // prefixes and the live indicator reset here too — the classes
      // would otherwise linger from the previous opening.
      trackedTidPrefixLeg1 = '';
      trackedTidPrefixLeg2 = '';
      syncTidIndicators();
      updateSplitVisibility();
      // Plan 527: the reset above turns the split off WITHOUT a
      // change event, and the render at the top of this open ran
      // while the toggle could still hold the previous opening's
      // checked state (closing never resets it) — re-render so the
      // subtitle is visible again for the fresh sheet.
      renderFormSubtitle(options);
      // Plan 628: re-state the bill month for the fresh sheet too.
      renderBillMonthLine();
      // Batch24 QC2/QC3: fresh sheet, no proof on either leg, and
      // any in-flight compression from the last sheet is invalidated.
      clearProofPreviews();
      updateDigitalVisibility(activeDefaults.defaultMethod ?? '');

      // Sender autofill: the last payment's sender name + last 4
      // digits, filled AFTER the reset above and the visibility
      // switch — both clear the sender inputs, so filling before
      // either would be wiped. Unconditional: the fields hide for
      // non-digital methods and core.js drops the values on save for
      // non-digital anyway, so a hidden prefill can never leak into
      // a Cash payment; switching to a digital method mid-form then
      // shows the remembered sender instead of a blank. A later
      // draft restore (Back-to-pick, concession, package change)
      // overwrites this with the operator's typed values.
      if (senderNameInput) senderNameInput.value = activeDefaults.lastSenderTitle || '';
      if (senderDigitsInput) senderDigitsInput.value = activeDefaults.lastSenderDigits || '';

      // TID prefix auto-fill (D1–D3): the first 7 digits of the most
      // recent saved TID for the current method, filled AFTER the
      // reset and the visibility switch above (both clear the TID
      // input) — and BEFORE the draft restore below, so a restored
      // draft wins over the prefix. The field holds the prefix only
      // when the method is Easypaisa / JazzCash and a previous TID
      // exists; it stays editable, and the D4 guard blocks a save
      // while only the prefix is in it.
      refreshTidPrefixForLeg(1);

      // OWNER-CASH-SHOP: fresh "Cash received at" chips per open — the
      // default method above decides the row's visibility and which chip
      // starts active (Owner Office unless the default is a shop method).
      renderShopChips();

      // Update quick amount chips dynamic amounts (#281)
      if (quickAmountChips && activeDefaults) {
        // Plan 521: the "Full" and "Half" chips use the Plan 489
        // figures — the Plan 429 full-dues default
        // (activeDefaults.suggestedAmount), half of it rounded to
        // whole rupees, nothing when it works out to nothing — so
        // "Full" and "Half" mean one thing on every surface: the
        // chip row and the one screen all fill from the same figure.
        // QC Modal Overhaul 2: the Plan 489 dues buttons are gone —
        // they ARE this chip row now. Addendum A2 brings the Package
        // chip back (the base spec had dropped it): the pills show
        // their exact figures — 'Full dues (Rs X)', 'Half dues
        // (Rs X)', 'Package (Rs X)' — the same labels the one
        // screen's preset chips already use, so the two steps agree.
        // The Current Month chip stays dropped (its figure was the
        // oldest-bill balance the Full chip already offers).
        // suggestedAmount already lifts to the whole payable when
        // ticket (SISP-43), boost (SISP-106) or manual baqaya
        // charges are pending (see getCustomerPaymentDefaults), so no
        // separate branch is needed here; the oldest-bill-only
        // balanceDue is never the chip's base.
        const chipFigures = addPaymentDuesFigures({ fullDues: activeDefaults.suggestedAmount });
        const fullBal = chipFigures.full ?? 0;
        const halfBal = chipFigures.half ?? 0;
        const packageBal = packagePriceForCustomer(activeDefaults.customer, BILL_PACKAGES);
        quickAmountChips.forEach(chip => {
          const type = chip.getAttribute('data-quick-amount');
          if (type === 'full') {
            chip.textContent = `Full dues (Rs ${fullBal > 0 ? fullBal.toLocaleString('en-PK') : '0'})`;
          } else if (type === 'half') {
            chip.textContent = `Half dues (Rs ${halfBal > 0 ? halfBal.toLocaleString('en-PK') : '0'})`;
          } else if (type === 'package') {
            chip.textContent = `Package (Rs ${packageBal !== null && packageBal > 0 ? packageBal.toLocaleString('en-PK') : '0'})`;
          }
        });
        // QC Step 2 polish (2026-11-19): deduplicate the row by fill value —
        // Full dues, Package and the bare number can all be the same
        // rupees. The first label in row order wins; the losers hide
        // (never removed — Plan 391 pins all six chips in the page).
        // Recomputed on every open, so a chip hidden for one customer
        // shows again for the next. The loose-change host is a div,
        // not a chip, so it is never in this list.
        const quickAmountFillValue = (type) => {
          if (type === 'full') return chipFigures.full;
          if (type === 'half') return chipFigures.half;
          if (type === 'package') return packageBal !== null && packageBal > 0 ? packageBal : null;
          const n = Number(type);
          return Number.isFinite(n) && n > 0 ? n : null;
        };
        const keptQuickAmounts = new Set(dedupeQuickAmountChips(
          [...quickAmountChips].map((chip) => ({
            type: chip.getAttribute('data-quick-amount'),
            value: quickAmountFillValue(chip.getAttribute('data-quick-amount')),
          })),
        ).map((entry) => entry.type));
        quickAmountChips.forEach((chip) => {
          chip.hidden = !keptQuickAmounts.has(chip.getAttribute('data-quick-amount'));
        });
      }

      // SISP-116: loose-change chips for the payable just computed.
      renderLooseChangeChips();

      // Plan 539: re-picking the same customer after Back restores
      // the typed draft (plain re-picks only — see
      // restoreBackToPickDraft for the package-change and repeat
      // carve-outs, and for dropping the draft on a different
      // customer).
      restoreBackToPickDraft(customerId, options);
      restoreQuickCollectDraft(customerId, options);

      showStep('form');
      setTimeout(() => {
        amountInput?.focus();
        amountInput?.select();
      }, 50);

      // Collect button (user, 2026-11-21): the direct-customer entry
      // points (card Collect, global-search Add Payment, profile quick
      // action, …) reach this function with the dialog closed — only
      // openModal() shows it, and only the picker path goes through
      // openModal. Show the dialog here so selectAndOpen actually opens
      // the sheet; the guard keeps in-modal reopens (picker pick,
      // concession/package-change reopen) exactly as they are.
      if (modal && !modal.open) {
        if (typeof modal.showModal === 'function') {
          try { modal.showModal(); } catch { modal.setAttribute('open', ''); }
        } else {
          modal.setAttribute('open', '');
        }
      }

    } catch (err) {
      if (typeof onToast === 'function') onToast(err.message);
    }
  }

  // Voice payment (Option 1) — the QC context for startVoicePayment
  // (voice-payment.js). The roster is the 'all' pool (archived excluded
  // by getPendingCollectionCustomers); dues are the shared total
  // (open-bill balances + unpaid manual baqaya + pending ticket/boost
  // charges, in cents, like the entry's totalDues in rupees — Batch16:
  // the voice gate reads the same payable the collect form charges, so
  // a charges-only customer never reads PKR 0 / no-dues). Each call
  // builds a FRESH charges snapshot (roster at mic tap, dues after the
  // transcript) so charges settled while recording are honoured.
  // prefill opens the existing form with the parsed values and submit()
  // fires the existing submit handler — every gate (waiver,
  // overpayment, large-cash, digital TID) applies unchanged, and the
  // success step / share / 10 s Undo run verbatim.
  function qcVoiceRoster() {
    const state = getState();
    if (!state) return [];
    return getPendingCollectionCustomers(state, '', 'all', new Date(), quickCollectChargesByCustomer(state, loadTickets(), new Date())).map((entry) => ({
      id: entry.id,
      name: entry.name,
      mohalla: entry.mohalla || '',
      archived: false,
      totalDuesCents: Math.round((entry.totalDues || 0) * 100),
      chargesCents: Math.round((entry.chargesDue || 0) * 100),
    }));
  }

  function qcVoiceDues(customerId) {
    const state = getState();
    if (!state) return null;
    const entry = getPendingCollectionCustomers(state, '', 'all', new Date(), quickCollectChargesByCustomer(state, loadTickets(), new Date()))
      .find((e) => e.id === customerId);
    if (!entry) return null;
    const customer = state.customers.find((c) => c.id === customerId);
    const allocations = calculatePaymentAllocations(state);
    const openMonths = (customer?.bills ?? [])
      .filter((b) => (allocations.forMonth(customerId, b.month)?.balanceDueCents ?? 0) > 0)
      .map((b) => b.month)
      .sort();
    return {
      totalDuesCents: Math.round((entry.totalDues || 0) * 100),
      chargesCents: Math.round((entry.chargesDue || 0) * 100),
      openMonths,
      currentMonth: monthsForHistory()[0],
      targetMonth: entry.targetMonth,
      largeCashThresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS,
    };
  }

  function qcVoicePrefill(values) {
    if (!values || !values.customerId) return false;
    openCustomerCollectionForm(values.customerId, { amountOverride: values.amount });
    if (methodSelect && values.method) {
      methodSelect.value = values.method;
      methodSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (monthSelect && values.month) {
      const hasMonth = [...monthSelect.options].some((o) => o.value === values.month);
      if (hasMonth) {
        monthSelect.value = values.month;
        monthSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    if (values.transactionId && transactionIdInput) {
      transactionIdInput.value = values.transactionId;
      transactionIdInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  }

  // Plan 426: one single screen for the whole quick payment —
  // customer, amount, method, save — with no navigation in between.
  // The screen only collects and validates the four fields. Saving
  // drives the normal payment form submit, so the payment records
  // exactly as the normal flow records it, with every guard and the
  // Plan 382 confirmation still in front of it. Closing the screen
  // without saving records nothing.
  function renderOneScreen() {
    if (!stepOneScreen) return;
    const state = getState();
    // QC Modal Fix: the combobox choices come from the picker pool
    // entries (id, name, number, mohalla, totalDues) — the same
    // entries the picker list renders — so each option can show its
    // Mohalla + Outstanding badge without recomputing the ledger.
    // The 'all' pool is every non-archived customer, settled
    // included, exactly the set the old select offered.
    // Batch 9: the pool walk runs once per opening, shared by the
    // HTML render and the combobox choices.
    const oneScreenEntries = getPendingCollectionCustomers(state ?? null, '', 'all', new Date(), quickCollectChargesByCustomer(state, loadTickets(), new Date()));
    stepOneScreen.innerHTML = quickCollectOneScreenHtml({
      entries: oneScreenEntries,
      methods: PAYMENT_METHODS
    });
    bindOneScreenControls(oneScreenEntries);
  }

  // Plan 430: refresh the one screen's quick amount buttons for the
  // picked customer. The full dues are the amount default the one
  // screen already fills the field with; the package price follows
  // the same rule the entry form's package chip already uses. With
  // no customer picked the buttons show plain words and fill
  // nothing.
  function renderOneScreenQuickAmounts() {
    const row = stepOneScreen.querySelector('.qab-row');
    if (!row) return;
    // Batch29 QC3: figures only for THIS screen's pick — a previous
    // customer's defaults never fill the chips before a pick.
    const pickedId = stepOneScreen.querySelector('#qosOneScreenCustomer')?.value || '';
    const defaults = pickedId && activeDefaults?.customerId === pickedId ? activeDefaults : null;
    const figures = oneScreenQuickAmountFigures({
      fullDues: defaults?.suggestedAmount ?? null,
      packagePrice: defaults ? packagePriceForCustomer(defaults.customer, BILL_PACKAGES) : null,
    });
    row.innerHTML = oneScreenQuickAmountButtonsHtml(figures);
  }

  // QC Modal Overhaul 2: Plan 528's ensureAmountGroupLabel and Plan
  // 489's renderAddPaymentDuesButtons are BOTH deleted — the merged
  // chip row carries its one static "Quick amounts" label in the
  // page, and the dues buttons ARE the Full/Half chips now. The
  // loose-change label stays in the page (it hides with its row),
  // and the .qc-amount-group-label rule stays for both static
  // labels. The figures module (add-payment-dues-buttons.js) stays:
  // its figures still drive the chip row and the one screen — only
  // its Html export goes, with the row it rendered.
  function bindOneScreenControls(oneScreenEntries = null) {
    if (!stepOneScreen) return;
    // QC Modal Fix: the customer "select" is now the combobox's
    // hidden input — it carries the picked customer id, exactly as
    // the old select did, so the change handler and the submit read
    // it unchanged. The visible search box is a separate input.
    const customerSelect = stepOneScreen.querySelector('#qosOneScreenCustomer');
    const customerSearchInput = stepOneScreen.querySelector('#qosOneScreenCustomerSearch');
    const customerList = stepOneScreen.querySelector('#qosOneScreenCustomerList');
    const amountInputOne = stepOneScreen.querySelector('#qosOneScreenAmount');
    const methodSelectOne = stepOneScreen.querySelector('#qosOneScreenMethod');
    const methodPills = stepOneScreen.querySelector('#qosOneScreenMethodPills');
    const shopRow = stepOneScreen.querySelector('#qosOneScreenShopRow');
    const duesLine = stepOneScreen.querySelector('#qosOneScreenDues');
    const saveBtn = stepOneScreen.querySelector('#qosOneScreenSaveBtn');
    const backBtn = stepOneScreen.querySelector('#qosOneScreenBackBtn');
    // The combobox choices for this opening, from the picker pool
    // entries — pending-dues customers first, each with its Mohalla
    // + Outstanding badge. Rebuilt from the same pool the HTML was
    // rendered from, so the list and the options can never disagree.
    const comboboxChoices = quickCollectOneScreenComboboxChoices(
      oneScreenEntries ?? getPendingCollectionCustomers(getState(), '', 'all', new Date(), quickCollectChargesByCustomer(getState(), loadTickets(), new Date())),
      QC2_HIGH_DUES_MIN_RUPEES,
    );
    const shopMethods = quickCollectOneScreenMethodPills(PAYMENT_METHODS).shopMethods;
    let shopRowOpen = shopMethods.includes(methodSelectOne?.value || '');
    // The save button names the amount it will save; every path
    // that changes the amount refreshes the label with it.
    const syncOneScreenSaveLabel = () => {
      if (!saveBtn) return;
      saveBtn.textContent = quickCollectOneScreenSaveLabel(amountInputOne?.value ?? '');
    };
    // The method pills' visual state, from a raw method value: the
    // matching pill is checked, the Shop group pill is checked when
    // the value is a shop method (or the shop row is open with no
    // shop picked yet), and the shop sub-row shows exactly then. An
    // empty value checks nothing — a cleared method reads cleared.
    const syncOneScreenMethodPills = (value) => {
      const current = String(value ?? '');
      const isShop = shopMethods.includes(current);
      methodPills?.querySelectorAll('.qos-method-pill').forEach((pill) => {
        if (typeof pill.getAttribute !== 'function') return;
        const pillValue = pill.getAttribute('data-qos-method');
        const pillGroup = pill.getAttribute('data-qos-method-group');
        if (pillGroup === 'shop') {
          if (typeof pill.setAttribute === 'function') pill.setAttribute('aria-checked', String(isShop || shopRowOpen));
        } else if (pillValue !== null) {
          if (typeof pill.setAttribute === 'function') pill.setAttribute('aria-checked', String(current === pillValue));
        }
      });
      shopRow?.querySelectorAll('.qos-shop-pill').forEach((pill) => {
        if (typeof pill.getAttribute !== 'function' || typeof pill.setAttribute !== 'function') return;
        pill.setAttribute('aria-checked', String(current === pill.getAttribute('data-qos-method')));
      });
      if (shopRow) shopRow.hidden = !(isShop || shopRowOpen);
    };
    // Pick a method (Batch27 QC4: resolved — an empty or unknown
    // pick stays EMPTY, no silent Cash; a remembered/shop method
    // pre-selects exactly as before). Used when a customer is
    // picked and for the pill taps below.
    const setOneScreenMethod = (value) => {
      const resolved = quickCollectOneScreenResolveMethod(value, PAYMENT_METHODS);
      shopRowOpen = shopMethods.includes(resolved);
      if (methodSelectOne) methodSelectOne.value = resolved;
      syncOneScreenMethodPills(resolved);
      if (resolved) {
        const methodError = stepOneScreen.querySelector('#qosOneScreenMethodError');
        if (methodError) { methodError.textContent = ''; methodError.hidden = true; }
      }
    };
    // Batch29 QC1/QC2: the one-screen draft banner + persist. A real
    // edit (amount typed, keypad, quick chip, method pill) merges
    // into the customer's per-customer draft map at once — Back,
    // close and re-render can no longer lose it, and a rich form
    // draft keeps its TID/proof/split/waada/note (only amount/method
    // merge). Pick/prefill alone never writes a draft: the baseline
    // below is what the pick filled, and only an edit past it (or
    // the Back safety check) persists.
    const draftBanner = document.createElement('div');
    draftBanner.id = 'qosOneScreenDraftBanner';
    draftBanner.className = 'qc-draft-banner';
    draftBanner.setAttribute?.('role', 'status');
    draftBanner.hidden = true;
    const saveBar = stepOneScreen.querySelector('.qos-save-bar');
    if (saveBar && typeof saveBar.before === 'function') saveBar.before(draftBanner);
    else stepOneScreen.appendChild?.(draftBanner);
    let oneScreenBaseline = null;
    const oneScreenDraftContext = () => (
      activeDefaults && activeDefaults.customerId === (customerSelect?.value || '')
        ? { payableTotal: activeDefaults.payableTotal, targetMonth: activeDefaults.targetMonth, todayDate: getPakistanLocalDate() }
        : null);
    const renderOneScreenDraftBanner = (draft) => {
      if (!draft) { draftBanner.hidden = true; draftBanner.innerHTML = ''; return; }
      const rich = quickCollectDraftIsRich(draft);
      const buttons = rich
        ? `<button type="button" class="secondary-button btn-sm" data-qos-draft-action="review">${escapeHtml(qcText('qc_draft_review', 'Review draft'))}</button>`
          + `<button type="button" class="secondary-button btn-sm" data-qos-draft-action="discard">${escapeHtml(qcText('qc_draft_discard_new', 'Discard draft & start new'))}</button>`
        : `<button type="button" class="secondary-button btn-sm" data-qos-draft-action="discard">${escapeHtml(t('qc_draft_discard'))}</button>`;
      draftBanner.innerHTML = `<span class="qc-draft-detail">${escapeHtml(quickCollectOneScreenDraftBannerText(draft, oneScreenDraftContext()))}</span>${buttons}`;
      draftBanner.hidden = false;
    };
    const persistOneScreenDraft = () => {
      const customerId = customerSelect?.value || '';
      if (!customerId || activeCustomerId !== customerId) return;
      const merged = mergeQuickCollectOneScreenDraft(
        readQuickCollectDraftMap()[customerId] ?? null,
        {
          customerId,
          amount: amountInputOne?.value ?? '',
          method: methodSelectOne?.value ?? '',
          month: activeDefaults?.targetMonth ?? ''
        });
      if (!merged) return;
      const draftMap = upsertQuickCollectDraft(readQuickCollectDraftMap(), merged);
      const proofMap = readQuickCollectDraftProofMap();
      let proofPruned = false;
      for (const id of Object.keys(proofMap)) {
        if (!draftMap[id]) { delete proofMap[id]; proofPruned = true; }
      }
      // Batch30 QC: the merge refreshes the draft savedAt and the
      // proof follows it on read — the proof key (data URLs) is
      // only rewritten when an orphan actually fell, never on
      // every one-screen edit. Cap eviction toasts, never silent.
      if (proofPruned) writeQuickCollectDraftMaps(draftMap, proofMap);
      else writeQuickCollectDraftMaps(draftMap, null);
      toastDraftEviction(draftMap);
      oneScreenBaseline = {
        customerId, amount: amountInputOne?.value ?? '', method: methodSelectOne?.value ?? ''
      };
      renderOneScreenDraftBanner(merged);
    };
    draftBanner.addEventListener?.('click', (event) => {
      const action = event.target?.closest?.('[data-qos-draft-action]')
        ?.getAttribute?.('data-qos-draft-action');
      const customerId = customerSelect?.value || '';
      if (!action || !customerId) return;
      if (action === 'review') {
        // Batch29 QC2: review = the full form with the draft
        // restored (banner + payable comparison there too).
        openCustomerCollectionForm(customerId);
        return;
      }
      if (action !== 'discard') return;
      // Batch29 QC1/QC2: the ONLY one-screen path that drops a
      // draft without saving — the operator's explicit tap. Fields
      // return to the suggested amount + remembered method.
      clearQuickCollectDraft(customerId);
      if (amountInputOne) {
        amountInputOne.value = activeDefaults?.suggestedAmount > 0
          ? activeDefaults.suggestedAmount.toFixed(2) : '';
      }
      setOneScreenMethod(activeDefaults?.defaultMethod ?? '');
      oneScreenBaseline = {
        customerId, amount: amountInputOne?.value ?? '', method: methodSelectOne?.value ?? ''
      };
      renderOneScreenDraftBanner(null);
      syncOneScreenSaveLabel();
      renderOneScreenQuickAmounts();
    });
    // QC Modal Fix: the combobox list, re-rendered from the typed
    // query — name, #ID or mohalla. The list stays hidden until the
    // operator types or focuses the search box.
    // Batch 9 combobox keyboard: ArrowUp/Down move a highlight
    // (wrap-around), Enter picks it, any filter change resets it so
    // a stale highlight can never pick the wrong customer.
    let comboboxActiveIndex = -1;
    let comboboxMatches = [];
    const renderComboboxList = (query, keepActive = false) => {
      if (!customerList) return;
      comboboxMatches = quickCollectOneScreenComboboxFilter(comboboxChoices, query);
      if (!keepActive) comboboxActiveIndex = -1;
      // Batch30 QC: a customer holding an unsaved draft carries
      // the Draft chip on their combobox option too (the option
      // builder lives in quick-collect-one-screen.js; the chip is
      // appended inside the option here).
      let comboboxDraftIds = [];
      try { comboboxDraftIds = quickCollectDraftCustomerIds(localStorage.getItem(QUICK_COLLECT_DRAFT_KEY)); } catch { comboboxDraftIds = []; }
      customerList.innerHTML = comboboxMatches.length
        ? comboboxMatches.map((choice, index) => {
          const optionHtml = quickCollectOneScreenComboboxOptionHtml(choice, choice.value === (customerSelect?.value || ''), index === comboboxActiveIndex);
          return comboboxDraftIds.includes(choice.value)
            ? optionHtml.replace(/<\/li>$/, `${quickCollectDraftChipHtml()}</li>`)
            : optionHtml;
        }).join('')
        : `<li class="qos-combobox-empty" role="option" aria-disabled="true">${escapeHtml(t('cust_no_matching'))}</li>`;
      customerList.hidden = false;
      if (customerSearchInput && typeof customerSearchInput.setAttribute === 'function') {
        customerSearchInput.setAttribute('aria-expanded', 'true');
        if (comboboxActiveIndex >= 0 && comboboxMatches[comboboxActiveIndex]) {
          customerSearchInput.setAttribute('aria-activedescendant', `qos-option-${comboboxMatches[comboboxActiveIndex].value}`);
        } else if (typeof customerSearchInput.removeAttribute === 'function') {
          customerSearchInput.removeAttribute('aria-activedescendant');
        }
      }
      if (comboboxActiveIndex >= 0) {
        customerList.querySelector?.('.is-keyboard-active')?.scrollIntoView?.({ block: 'nearest' });
      }
    };
    const hideComboboxList = () => {
      if (!customerList) return;
      comboboxActiveIndex = -1;
      customerList.hidden = true;
      if (customerSearchInput && typeof customerSearchInput.setAttribute === 'function') {
        customerSearchInput.setAttribute('aria-expanded', 'false');
        customerSearchInput.removeAttribute?.('aria-activedescendant');
      }
    };
    // Pick a combobox option: the hidden input takes the id, the
    // search box shows the picked name, the list closes, and the
    // change below runs — the same handler the old select drove.
    // Batch18 QC: remember the picked label so typing over it can
    // invalidate the pick instead of silently saving the old one.
    let pickedComboboxLabel = '';
    const pickComboboxCustomer = (customerId, label) => {
      pickedComboboxLabel = label || '';
      if (customerSelect) {
        customerSelect.value = customerId;
        if (typeof customerSelect.dispatchEvent === 'function') {
          customerSelect.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (typeof customerSelect.dispatch === 'function') {
          customerSelect.dispatch('change');
        }
      }
      if (customerSearchInput) customerSearchInput.value = label;
      hideComboboxList();
    };
    customerSearchInput?.addEventListener('input', () => {
      const query = customerSearchInput.value || '';
      if (query.trim() === '') {
        // Clearing the search clears the pick too, so the dues line
        // and amount cannot keep showing a customer the box no
        // longer names — the same clearing the change handler does.
        if (customerSelect && customerSelect.value !== '') {
          customerSelect.value = '';
          if (typeof customerSelect.dispatchEvent === 'function') {
            customerSelect.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        pickedComboboxLabel = '';
        renderComboboxList('');
        return;
      }
      // Batch18 QC: typing a different name over a pick invalidates
      // that pick — Save must never record the previous customer
      // while the box names someone else. The typed query stays so
      // the operator can pick from the filtered list.
      if (customerSelect && customerSelect.value !== '' && query !== pickedComboboxLabel) {
        customerSelect.value = '';
        pickedComboboxLabel = '';
        if (typeof customerSelect.dispatchEvent === 'function') {
          customerSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      renderComboboxList(query);
    });
    customerSearchInput?.addEventListener('focus', () => {
      renderComboboxList(customerSearchInput.value || '');
    });
    customerSearchInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        hideComboboxList();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (customerList?.hidden) renderComboboxList(customerSearchInput.value || '');
        if (!comboboxMatches.length) return;
        const step = event.key === 'ArrowDown' ? 1 : -1;
        comboboxActiveIndex = comboboxActiveIndex < 0
          ? (step > 0 ? 0 : comboboxMatches.length - 1)
          : (comboboxActiveIndex + step + comboboxMatches.length) % comboboxMatches.length;
        renderComboboxList(customerSearchInput.value || '', true);
        return;
      }
      if (event.key !== 'Enter' || event.isComposing) return;
      // Enter picks the highlighted option, else the first visible.
      const options = customerList?.querySelectorAll?.('.qos-combobox-option');
      const target = (comboboxActiveIndex >= 0 && options?.[comboboxActiveIndex])
        || customerList?.querySelector('.qos-combobox-option');
      if (!target) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      const id = typeof target.getAttribute === 'function' ? target.getAttribute('data-qos-customer-id') : '';
      const label = target.querySelector?.('.qos-option-name')?.textContent || '';
      if (id) pickComboboxCustomer(id, label);
    });
    // The list closes a beat after the search box loses focus, so a
    // tap on an option still lands before the list disappears.
    customerSearchInput?.addEventListener('blur', () => {
      setTimeout(hideComboboxList, 120);
    });
    customerList?.addEventListener('click', (event) => {
      const option = event.target?.closest?.('.qos-combobox-option');
      if (!option || typeof option.getAttribute !== 'function') return;
      const id = option.getAttribute('data-qos-customer-id') || '';
      if (!id) return;
      const label = option.querySelector?.('.qos-option-name')?.textContent || '';
      pickComboboxCustomer(id, label);
    });
    // QC Modal Fix: the method pills — one tap picks the method.
    // The Shop Drop-off pill opens its sub-row instead of picking a
    // value: the operator then picks the shop, and only the exact
    // stored shop method is ever submitted. Tapping Shop with no
    // shop picked yet clears the method, so Save cannot silently
    // submit the previous method under a Shop label.
    methodPills?.addEventListener('click', (event) => {
      const pill = event.target?.closest?.('.qos-method-pill');
      if (!pill || typeof pill.getAttribute !== 'function') return;
      if (pill.getAttribute('data-qos-method-group') === 'shop') {
        shopRowOpen = true;
        if (!shopMethods.includes(methodSelectOne?.value || '')) {
          if (methodSelectOne) methodSelectOne.value = '';
          syncOneScreenMethodPills('');
        } else {
          syncOneScreenMethodPills(methodSelectOne?.value || '');
        }
        return;
      }
      const value = pill.getAttribute('data-qos-method') || '';
      if (!value) return;
      setOneScreenMethod(value);
      persistOneScreenDraft();
    });
    shopRow?.addEventListener('click', (event) => {
      const pill = event.target?.closest?.('.qos-shop-pill');
      if (!pill || typeof pill.getAttribute !== 'function') return;
      const value = pill.getAttribute('data-qos-method') || '';
      if (!value) return;
      setOneScreenMethod(value);
      persistOneScreenDraft();
    });
    syncOneScreenMethodPills(methodSelectOne?.value || '');
    // Plan 430: the one screen's quick amount buttons — full dues,
    // half dues, package price — one row under the amount field. The
    // row is rendered by the module and refreshed whenever the
    // customer changes; tapping a button only fills the amount
    // field, exactly as if the figure had been typed.
    const amountGroup = amountInputOne?.closest('.qc-field-group');
    let quickAmountRow = stepOneScreen.querySelector('.qab-row');
    if (!quickAmountRow && amountGroup) {
      quickAmountRow = document.createElement('div');
      quickAmountRow.className = 'qc-quick-amount-chips qab-row';
      amountGroup.after(quickAmountRow);
      quickAmountRow.addEventListener('click', (event) => {
        const button = event.target?.closest?.('[data-qab-amount]');
        if (!button || !amountInputOne) return;
        const amount = Number(button.getAttribute('data-qab-amount'));
        if (!Number.isFinite(amount) || amount <= 0) return;
        amountInputOne.value = amount.toFixed(2);
        syncOneScreenSaveLabel();
        persistOneScreenDraft();
        amountInputOne.focus();
      });
    }
    renderOneScreenQuickAmounts();
    // QC-7: the one screen's on-screen numeric keypad — the same
    // Plan 442 component as the form step, so the fastest flow no
    // longer needs the phone's own keyboard for its amount. The host
    // lives in the module HTML (qosOneScreenKeypad) and is populated
    // here on every render, exactly like the form step's
    // #kpdAmountKeypad; a tap enters its digit into the one-screen
    // amount field, identical to typing it, and the normal save
    // records it. The keypad posts nothing.
    const oneScreenKeypadBox = stepOneScreen.querySelector('#qosOneScreenKeypad');
    if (oneScreenKeypadBox) oneScreenKeypadBox.innerHTML = amountKeypadHtml();
    oneScreenKeypadBox?.addEventListener('click', (event) => {
      const key = event.target?.closest?.('[data-kpd-key]');
      if (!key || !amountInputOne) return;
      amountInputOne.value = amountKeypadApplyKey(amountInputOne.value, key.getAttribute('data-kpd-key'));
      syncOneScreenSaveLabel();
      persistOneScreenDraft();
      amountInputOne.focus();
    });
    // QC Modal Overhaul 2 (addendum A1): the one-screen keypad is
    // hidden by default too — its toggle sits inside the amount row
    // (see quick-collect-one-screen.js). The host is re-created on
    // every render, so the toggle is wired here with the rest of the
    // one-screen controls, and the keypad returns to hidden on a
    // re-render.
    const oneScreenKeypadToggle = stepOneScreen.querySelector('#qosOneScreenKeypadToggle');
    oneScreenKeypadToggle?.addEventListener('click', () => {
      if (!oneScreenKeypadBox) return;
      const willShow = oneScreenKeypadBox.hidden;
      oneScreenKeypadBox.hidden = !willShow;
      oneScreenKeypadToggle.setAttribute('aria-expanded', String(willShow));
      if (willShow) amountInputOne?.focus();
    });
    amountInputOne?.addEventListener('input', () => {
      syncOneScreenSaveLabel();
      persistOneScreenDraft();
    });
    syncOneScreenSaveLabel();
    customerSelect?.addEventListener('change', () => {
      const customerId = customerSelect.value || '';
      if (!customerId) {
        activeCustomerId = null;
        activeDefaults = null;
        oneScreenBaseline = null;
        renderOneScreenDraftBanner(null);
        if (amountInputOne) amountInputOne.value = '';
        if (duesLine) { duesLine.textContent = ''; duesLine.hidden = true; }
        syncOneScreenSaveLabel();
        renderOneScreenQuickAmounts();
        return;
      }
      activeCustomerId = customerId;
      // Plan 543: the defaults lookup can throw (an archived customer
      // cannot receive payments) — with no guard the dues line, amount
      // and remembered method kept showing the PREVIOUS customer's
      // figures while the pick named the new one. A failed lookup
      // clears the figures instead; the pick itself is untouched, so
      // the operator still sees which customer they picked.
      let defaults = null;
      try {
        defaults = getCustomerPaymentDefaults(getState(), customerId, new Date(), loadTickets());
      } catch {
        defaults = null;
      }
      if (!defaults) {
        activeCustomerId = null;
        activeDefaults = null;
        oneScreenBaseline = null;
        renderOneScreenDraftBanner(null);
        if (amountInputOne) amountInputOne.value = '';
        if (duesLine) { duesLine.textContent = ''; duesLine.hidden = true; }
        if (methodSelectOne) methodSelectOne.value = '';
        shopRowOpen = false;
        syncOneScreenMethodPills('');
        syncOneScreenSaveLabel();
        renderOneScreenQuickAmounts();
        return;
      }
      activeDefaults = defaults;
      // Batch29 QC1/QC2/QC4: the pick reads this customer's draft
      // map FIRST — an existing draft (rich form or one-screen)
      // fills amount/method and shows its banner with today's
      // payable comparison, instead of suggested+remembered hiding
      // it. The pick itself writes nothing: savedAt stays as left
      // until a real edit merges. No draft = suggested+remembered,
      // exactly as before.
      const existingDraft = readQuickCollectDraftMap()[customerId] ?? null;
      if (amountInputOne) {
        amountInputOne.value = existingDraft
          ? String(existingDraft.fields?.amount ?? '')
          : (activeDefaults.suggestedAmount > 0 ? activeDefaults.suggestedAmount.toFixed(2) : '');
      }
      if (duesLine) {
        // Plan 525: the line shows the payable figure the amount field
        // prefills (suggestedAmount — full dues plus any pending
        // charges), never bill dues alone, so the two agree.
        // Batch18 QC: suggestedAmount is rupees, the dues-text
        // helper takes cents — without conversion PKR 1,000 of
        // dues read as "PKR 10" beside a 1000.00 amount field.
        duesLine.textContent = quickCollectOneScreenDuesText(Math.round(activeDefaults.suggestedAmount * 100));
        duesLine.hidden = duesLine.textContent === '';
      }
      // Plan 431: the one screen pre-selects the remembered method too;
      // a customer with no past payment pre-selects Cash (QC Modal
      // Fix: Cash is the pre-selected method on the one screen), and
      // the operator picks before saving.
      if (existingDraft?.fields?.method) setOneScreenMethod(existingDraft.fields.method);
      else setOneScreenMethod(activeDefaults.defaultMethod ?? '');
      oneScreenBaseline = {
        customerId, amount: amountInputOne?.value ?? '', method: methodSelectOne?.value ?? ''
      };
      renderOneScreenDraftBanner(existingDraft);
      syncOneScreenSaveLabel();
      renderOneScreenQuickAmounts();
    });
    saveBtn?.addEventListener('click', () => { submitOneScreenPayment(); });
    backBtn?.addEventListener('click', () => {
      // Batch29 QC1: Back safety — edits already persisted on the
      // edit itself; anything that still differs from the pick
      // baseline (a missed path) is merged before leaving, so
      // Back never loses typed money. An untouched prefill differs
      // in nothing and creates no draft.
      const customerId = customerSelect?.value || '';
      if (customerId && oneScreenBaseline?.customerId === customerId
        && ((amountInputOne?.value ?? '') !== oneScreenBaseline.amount
          || (methodSelectOne?.value ?? '') !== oneScreenBaseline.method)) {
        persistOneScreenDraft();
      }
      showStep('pick');
    });
  }

  // Batch18 QC (paisa risk): the one-screen save never opens the
  // main form, so hidden state typed for a PREVIOUS customer —
  // split leg 2, waiver tick, remainder waada, cash-received, TID /
  // override, screenshot, Urdu note, payer picks — could ride onto
  // this payment invisibly (confirm summary shows none of it).
  // Clear-only reset to this customer's fresh-open defaults;
  // amount/method/date/month are the caller's and stay untouched.
  // Programmatic clears fire no input event, so a saved draft for
  // the previous customer is preserved exactly as left.
  function clearStaleHiddenFormState() {
    if (splitToggle) splitToggle.checked = false;
    if (splitAmountInput) splitAmountInput.value = '';
    if (splitTransactionIdInput) splitTransactionIdInput.value = '';
    if (splitOverrideReasonInput) splitOverrideReasonInput.value = '';
    if (splitSenderNameInput) splitSenderNameInput.value = '';
    if (splitSenderDigitsInput) splitSenderDigitsInput.value = '';
    waiverTicked = false;
    waiverForgivenCents = 0;
    selectedRemainderWaadaDate = null;
    remainderWaadaSkipped = false;
    if (cashReceivedInput) cashReceivedInput.value = '';
    if (transactionIdInput) transactionIdInput.value = '';
    if (senderNameInput) senderNameInput.value = '';
    if (senderDigitsInput) senderDigitsInput.value = '';
    if (overrideReasonInput) overrideReasonInput.value = '';
    if (overrideDetails) overrideDetails.open = false;
    duplicateBypassedForTxnKey = null;
    duplicateBypassedForLeg2TxnKey = null;
    trackedTidPrefixLeg1 = '';
    trackedTidPrefixLeg2 = '';
    currentScreenshotDataUrl = '';
    if (screenshotInput) screenshotInput.value = '';
    if (screenshotPreviewWrap) screenshotPreviewWrap.hidden = true;
    if (screenshotPreview) screenshotPreview.src = '';
    // Batch24 QC2/QC3: leg-2 proof clears with leg 1, in-flight
    // compressions on both legs are invalidated.
    proofRaceGuardLeg1.invalidate();
    proofRaceGuardLeg2.invalidate();
    splitScreenshotDataUrl = '';
    if (splitScreenshotInput) splitScreenshotInput.value = '';
    if (splitScreenshotPreviewWrap) splitScreenshotPreviewWrap.hidden = true;
    if (splitScreenshotPreview) splitScreenshotPreview.src = '';
    if (urduNoteInput) urduNoteInput.value = '';
    if (paidByInput) paidByInput.value = activeDefaults?.lastPaidBy || '';
    if (collectedByInput) collectedByInput.value = readLastCollector();
    if (crossPayerSelect) crossPayerSelect.value = '';
    if (crossPayerNameInput) crossPayerNameInput.value = '';
    if (crossRelationshipInput) crossRelationshipInput.value = '';
    if (promiseLinkSelect) promiseLinkSelect.value = '';
    if (contributorSelect) contributorSelect.value = '';
    if (excessCashPurposeSelect) excessCashPurposeSelect.value = '';
    if (largeCashApproverInput) largeCashApproverInput.value = '';
    if (categoryTagSelect) categoryTagSelect.value = 'collection';
    if (advanceCheckbox && activeDefaults) {
      advanceCheckbox.checked = activeDefaults.totalDues <= 0 && activeDefaults.ticketChargesPending <= 0 && activeDefaults.addonChargesPending <= 0 && activeDefaults.manualBaqayaPending <= 0;
    }
    if (overpaymentChoiceBox) {
      overpaymentChoiceBox.querySelectorAll?.('input[name="quickCollectOverpaymentChoice"]:checked')
        .forEach((radio) => { radio.checked = false; });
    }
    if (advanceTargetSelect) advanceTargetSelect.value = defaultAdvanceTargetMonth();
    autoMonthManual = false;
    autoDueManual = false;
    syncTidIndicators();
    updateSplitVisibility();
    renderCashChange();
  }

  function submitOneScreenPayment() {
    if (!stepOneScreen) return;
    const customerSelect = stepOneScreen.querySelector('#qosOneScreenCustomer');
    const amountInputOne = stepOneScreen.querySelector('#qosOneScreenAmount');
    const methodSelectOne = stepOneScreen.querySelector('#qosOneScreenMethod');
    // Batch29 QC2: a rich form draft is never silently erased by a
    // one-screen save (clearStaleHiddenFormState + the save's draft
    // clear used to drop its TID/proof/split/waada unseen). Save
    // opens the full form with the draft restored for review; the
    // draft only falls to an explicit Discard tap or a real save
    // from that form. A plain one-screen draft saves as before and
    // the existing save clear drops it.
    const pickedCustomerId = customerSelect?.value || '';
    const existingDraft = pickedCustomerId
      ? (readQuickCollectDraftMap()[pickedCustomerId] ?? null) : null;
    if (existingDraft && quickCollectDraftIsRich(existingDraft)) {
      openCustomerCollectionForm(pickedCustomerId);
      return;
    }
    const result = quickCollectOneScreenDraft({
      customerId: customerSelect?.value || '',
      amountText: amountInputOne?.value ?? '',
      method: methodSelectOne?.value || '',
      methods: PAYMENT_METHODS
    });
    if (!result.ok) {
      // Batch27 QC4: no method chosen reads INLINE in the current
      // language (EN/UR) beside the pills — never a silent Cash
      // save, never only a vanishing toast.
      if (result.field === 'method') {
        const methodError = stepOneScreen.querySelector('#qosOneScreenMethodError');
        if (methodError) {
          methodError.textContent = t('qc_err_method_required');
          methodError.hidden = false;
        }
      } else if (typeof onToast === 'function') onToast(result.reason, { type: 'error' });
      // QC Modal Fix: the customer and method fields are hidden
      // inputs now — a failed field focuses its VISIBLE control
      // (the search box, the amount field, the first method pill),
      // never a hidden input the operator cannot see.
      if (result.field === 'customer') stepOneScreen.querySelector('#qosOneScreenCustomerSearch')?.focus();
      else if (result.field === 'amount') amountInputOne?.focus();
      else if (result.field === 'method') stepOneScreen.querySelector('.qos-method-pill')?.focus();
      return;
    }
    const draft = result.draft;
    activeCustomerId = draft.customerId;
    // Plan 543: the same defaults lookup can throw here too — the
    // select can still name an archived customer (the change handler
    // clears the figures but never the select), and a typed amount
    // plus Save would otherwise throw out of the click handler with
    // nothing recorded and no explanation. Fail safely instead: toast
    // the guard's own message and stay on the one screen.
    try {
      activeDefaults = getCustomerPaymentDefaults(getState(), activeCustomerId, new Date(), loadTickets());
    } catch (error) {
      if (typeof onToast === 'function') onToast(error instanceof Error ? error.message : String(error), { type: 'error' });
      return;
    }
    if (amountInput) amountInput.value = wholeNumberAmountText(draft.amount);
    if (methodSelect) methodSelect.value = draft.method;
    if (dateInput) dateInput.value = getPakistanLocalDate();
    // Plan 544: the one-screen submit re-dates the hidden form to
    // today — if the TID switch then shows the form step, its chips
    // must already agree with the date (Plan 543).
    syncDateChips();
    // Batch18 QC: stale hidden-form state from a previous customer
    // is cleared before visibility/sender/month handling below, so
    // nothing invisible rides onto this payment.
    clearStaleHiddenFormState();
    // Plan 625: the one-screen submit is a programmatic method
    // switch — without this the digital fields keep a stale TID
    // from the form step and it rides onto the Cash payment. Placed
    // after syncDateChips() so the Plan 544 wiring slice (first
    // 2500 chars of this function) still contains that call.
    updateDigitalVisibility(draft.method);
    // Sender autofill (one-screen path): the form step is where the
    // sender is typed for a digital payment, and this path never goes
    // through openCustomerCollectionForm — fill the same remembered
    // sender so the 2-tap flow benefits too. Digital only, and the
    // remembered value itself ('' when the last payment had none)
    // so a stale sender left in the hidden inputs from an earlier
    // opening can never ride onto this payment. For Cash the
    // visibility switch above already cleared the fields.
    if (isDigitalPaymentMethod(draft.method)) {
      if (senderNameInput) senderNameInput.value = activeDefaults.lastSenderTitle || '';
      if (senderDigitsInput) senderDigitsInput.value = activeDefaults.lastSenderDigits || '';
    }
    // QC Modal Overhaul 2: the re-date is today, so the picker stays
    // hidden on the form step too.
    syncDateInputVisibility();
    if (monthSelect) monthSelect.value = activeDefaults.targetMonth;
    // Plan 543: the one screen does not collect a Transaction ID or an
    // override reason, so a digital payment with neither would fail
    // the main submit's TID guard on a hidden step — its inline error
    // would sit under an invisible field and (per the Plan 296 rule)
    // no toast would explain it. Switch to the form step first, so the
    // guard's inline error is visible and the field is focused. The
    // switch runs before requestSubmit, so before the submit handler's
    // confirm-summary check (Plan 536) — and to the form step, never
    // the success step, so polish #21's tick re-trigger is untouched.
    // Cash flows as before: no switch, the submit runs from the one
    // screen.
    // TID prefix auto-fill (D4/R9): an untouched prefix counts as
    // "no TID" here too — otherwise the submit handler's guard
    // would block on a hidden step with no visible error. Switching
    // to the form step shows the prefix (red) and the guard's
    // inline error where the operator can see it.
    if (isDigitalPaymentMethod(draft.method)
      && (!(transactionIdInput?.value || '').trim() || isUntouchedTidPrefix(1, transactionIdInput?.value || ''))
      && !(overrideReasonInput?.value || '').trim()) {
      showStep('form');
    }
    // Batch30 QC: the same switch for a large Cash tender — the
    // approver lives in the form's More Options, so show the form,
    // unhide the approver field, open More Options and focus it
    // before the submit guard runs (its toast then lands on a
    // visible field, never a hidden one on the one screen).
    if (oneScreenLargeCashNeedsForm({
      amount: draft.amount, method: draft.method,
      approver: largeCashApproverInput?.value || '',
      thresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS,
    })) {
      showStep('form');
      renderMonthNoteConditionals();
      if (moreOptionsDetails) {
        moreOptionsDetails.open = true;
        moreOptionsDetails.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }
      largeCashApproverInput?.focus();
    }
    // Batch22 QC4: programmatic amount — direct-save label follows.
    syncDirectSaveButton();
    if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
  }

  function openOneScreen() {
    // Batch29 QC3: a fresh one-screen opening starts with NO
    // customer — the previous customer's active defaults used to
    // fill the quick-amount chips before any pick. Clear first,
    // then render (bind re-renders the chips plain).
    activeCustomerId = null;
    activeDefaults = null;
    renderOneScreen();
    showStep('one-screen');
    setTimeout(() => {
      // QC Modal Fix: the combobox search box takes the focus — the
      // customer id lives in a hidden input now, and focusing it
      // would focus nothing the operator can see.
      stepOneScreen?.querySelector('#qosOneScreenCustomerSearch')?.focus();
    }, 50);
  }

  let releaseFocusTrap = null;

  function openModal(defaultCustomerId = null, options = {}) {
    closeCleanupHandled = false;
    // Plan 439: opening the sheet starts a new round — the round
    // total counts only the payments recorded from this instant on.
    roundStartMs = Date.now();
    updateCounts();
    if (defaultCustomerId) {
      // Batch26 Due: due-now seam form tak jata hai (named satrein).
      openCustomerCollectionForm(defaultCustomerId, options);
    } else {
      // Batch3 QC: a fresh picker open starts clean — last round's
      // search and mohalla never hide this round's customers. The
      // sort order and Next Customer behaviour stay as they were.
      if (searchInput) searchInput.value = '';
      if (searchClearBtn) searchClearBtn.hidden = true;
      activeMohallaFilter = '';
      if (mohallaFilterSelect) mohallaFilterSelect.value = '';
      showStep('pick');
      // Default to pending customers only (fully paid ones are hidden; "All" shows them).
      // When nothing is pending the picker shows "Sab ka bill wusool ho gaya" instead of
      // an empty list (replaces the #241 fallback to "All").
      setFilter('all-dues');
      renderList();
      setTimeout(() => {
        searchInput?.focus();
      }, 50);
    }

    if (typeof modal.showModal === 'function') {
      try {
        if (!modal.open) modal.showModal();
      } catch {
        modal.setAttribute('open', '');
      }
    } else {
      modal.setAttribute('open', '');
    }

    releaseFocusTrap = trapModalFocus(modal, {
      onEscape: closeModal
    });
  }

  function stopUndoCountdown() {
    if (undoCountdownId) {
      clearInterval(undoCountdownId);
      undoCountdownId = null;
    }
  }

  // Live countdown on the in-dialog Undo button ("Undo — deletes this
  // payment (4s)" ... 1s), so the 5-second window is visible instead
  // of a static "(5s)" label.
  // (Was 10s until 2026-10-21 — the user asked for 5s: 10 felt uselessly long.)
  function startUndoCountdown() {
    stopUndoCountdown();
    undoDeadline = Date.now() + UNDO_WINDOW_MS;
    const render = () => {
      if (!undoBtn || undoBtn.hidden) return;
      const left = Math.max(0, Math.ceil((undoDeadline - Date.now()) / 1000));
      undoBtn.textContent = `↩ Undo — deletes this payment (${left}s)`;
    };
    render();
    undoCountdownId = setInterval(render, 250);
  }

  function stopReversalUndoCountdown() {
    if (reversalUndoCountdownId) {
      clearInterval(reversalUndoCountdownId);
      reversalUndoCountdownId = null;
    }
  }

  // Plan 435: clears the sixty-second reversal undo — its timer, its
  // countdown and its context — and hides the button. Called when the
  // window lapses, when the undo runs, when the five-second undo runs
  // (a deleted payment has nothing left to reverse), when a split
  // collection saves (two legs of its own), when Collect Another
  // loops back to the picker, and when the dialog closes.
  function disarmReversalUndo() {
    if (reversalUndoTimeoutId) {
      clearTimeout(reversalUndoTimeoutId);
      reversalUndoTimeoutId = null;
    }
    stopReversalUndoCountdown();
    activeReversalUndo = null;
    if (reversalUndoBtn) reversalUndoBtn.hidden = true;
    // Plan 532: the note only explains a missing reversal undo — it
    // never outlives the arming it describes.
    if (reversalUndoNote) reversalUndoNote.hidden = true;
  }

  // Live countdown on the reversal Undo button ("↩ Undo by reversal
  // — original stays visible (59s)" ... 1s), so the sixty-second
  // window is visible instead of a static "(60s)" label. The seconds
  // come from the pure window check against the saved instant, so the
  // label can never drift from the rule that decides whether the
  // undo runs.
  function startReversalUndoCountdown() {
    stopReversalUndoCountdown();
    const render = () => {
      if (!reversalUndoBtn || reversalUndoBtn.hidden || !activeReversalUndo) return;
      reversalUndoBtn.textContent = quickCollectReversalUndoButtonText(
        quickCollectReversalUndoSecondsLeft(activeReversalUndo.savedAtMs, Date.now())
      );
    };
    render();
    reversalUndoCountdownId = setInterval(render, 250);
  }

  // Plan 435: arms the sixty-second reversal undo for one plain
  // single payment. The saved payment record and the receipt's
  // settled lines decide eligibility here, at save time — a payment
  // that settled ticket or boost charges, waived a late fee, or
  // touched a promise keeps the five-second undo, which restores
  // those, and is never offered the reversal. Nothing is recorded
  // by arming; the button only asks.
  function armReversalUndo({ customerId, month, paymentId, amount, customerName, savedPayment, ticketCharges, addonCharges, manualBaqayaSettlements }) {
    disarmReversalUndo();
    if (!reversalUndoBtn) return;
    const plain = quickCollectReversalUndoIsPlainPayment({
      ticketCharges,
      addonCharges,
      // Batch 20: manual-baqaya settlement and a package follow are
      // side effects a money-only reversal cannot restore — those
      // payments keep the five-second undo only.
      manualBaqayaSettlements: manualBaqayaSettlements ?? savedPayment?.manualBaqayaSettlements,
      hasPackageRollback: !!autoPackageRollbackOf(savedPayment),
      hasWaiver: !!lateFeeWaiverOf(savedPayment),
      // Sharafat 3: a cleared waada counts as a touched promise
      // too — reversing the money alone would leave it cleared
      // with no payment behind it. The five-second undo restores
      // it; the reversal is never offered (Plan 532 note says why).
      hasWaadaStamp: !!remainderWaadaOf(savedPayment) || !!clearedWaadaOf(savedPayment),
    });
    // Plan 532: when the reversal is not offered, the note says why
    // only the five-second undo is available.
    if (!plain) {
      if (reversalUndoNote) reversalUndoNote.hidden = false;
      return;
    }
    activeReversalUndo = { customerId, month, paymentId, amount, customerName, savedAtMs: Date.now() };
    reversalUndoBtn.hidden = false;
    reversalUndoBtn.disabled = false;
    reversalUndoBtn.textContent = quickCollectReversalUndoButtonText(60);
    reversalUndoTimeoutId = setTimeout(() => {
      disarmReversalUndo();
    }, QUICK_COLLECT_REVERSAL_UNDO_WINDOW_MS);
    startReversalUndoCountdown();
  }

  // Close-cleanup runs exactly once per opening, whichever way the dialog was
  // closed: the × / Done buttons (closeModal below), Escape, a backdrop tap,
  // the universal dialog controller, Bulk Collect taking over, or route sync.
  // Previously only closeModal() cleaned up, so a close that bypassed it left
  // the 5s undo timer armed, the undo context set and the success step
  // mounted — stale timer/context state then leaked into the next opening.
  function handleDialogClosed() {
    if (closeCleanupHandled) return;
    closeCleanupHandled = true;
    const pendingUndo = activeUndoContext;
    if (undoTimeoutId) {
      clearTimeout(undoTimeoutId);
      undoTimeoutId = null;
    }
    stopUndoCountdown();
    activeUndoContext = null;
    if (undoBtn) undoBtn.hidden = true;
    // Plan 435: closing drops the reversal undo with the rest of the
    // save — a payment from a closed sheet is never reversed later.
    disarmReversalUndo();
    showStep('pick');
    activeCustomerId = null;
    activeDefaults = null;
    activeReceipt = null;
    // Batch22 QC3: closing drops any open receipt editor with the
    // receipt — never onto the next opening's card.
    resetReceiptEditors(null);
    // Plan 539: closing drops the Back draft with the rest of the
    // form — the next opening starts fresh.
    backToPickDraft = null;
    // Batch24 QC2: closing invalidates in-flight proof compressions
    // — a late finish never lands on the next opening. (The saved
    // draft + proof stay in their device keys for the reopen.)
    proofRaceGuardLeg1.invalidate();
    proofRaceGuardLeg2.invalidate();
    // Plan 449: closing drops the second-connection step with the
    // rest of the save — the next opening offers it afresh.
    secondConnectionRecorded = false;
    hideSecondConnectionStep();
    duplicateBypassedForTxnKey = null;
    duplicateBypassedForLeg2TxnKey = null;
    duplicatePaymentBypassedKey = null;
    duplicateLeg2BypassedKey = null;
    backdatedBypassedKey = null;
    // Plan 622: closing disarms the confirm key with the rest of the
    // save — every dismiss path (x, Done, go-to-transactions, add-phone
    // shortcut, focus-trap Escape, native close incl. backdrop/Bulk
    // Collect takeover/route sync) funnels through here, so an armed
    // confirm can never stay lit into the next opening.
    saveConfirmationArmedKey = null;
    // Plan 437: closing abandons any in-flight save — the guard can
    // never stay armed into the next opening.
    saveGuardHeldForDialog = false;
    doubleTapSaveGuardFinish(saveGuard);
    doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, false);
    doubleTapSaveGuardSetDisabled(confirmSaveBtn, false);
    doubleTapSaveGuardSetDisabled(directSaveBtn, false);
    if (dupWarningCard) dupWarningCard.hidden = true;
    if (leg2DupCard) leg2DupCard.hidden = true;
    // Closing during the undo window keeps the payment (it is NOT undone).
    // Say so briefly, with no Undo of its own, so there is no doubt it saved.
    // SISP-141: with a host onCollected, the floating 10s undo toast is
    // already on screen and stays undoable after this close — posting
    // "saved" here would contradict it, so it is skipped in that case.
    if (pendingUndo && typeof onToast === 'function' && typeof onCollected !== 'function') {
      onToast(t('qc_toast_payment_saved', null, { amount: pendingUndo.amount.toLocaleString(), name: pendingUndo.customerName }), {
        type: 'success',
        title: t('qc_toast_payment_saved_title'),
        duration: 3000
      });
    }
  }

  function closeModal() {
    if (releaseFocusTrap) {
      releaseFocusTrap();
      releaseFocusTrap = null;
    }

    if (typeof modal.close === 'function') {
      try {
        if (modal.open) modal.close();
      } catch {
        modal.removeAttribute('open');
      }
    } else {
      modal.removeAttribute('open');
    }
    // If the native 'close' event did not already run the cleanup (it can be
    // queued after close() returns, and removing the attribute fires none),
    // run it now; the guard inside makes the second call a no-op.
    handleDialogClosed();
  }

  modal.addEventListener('close', handleDialogClosed);

  
  // Wire duplicate warning card buttons (#279)
  // "Save anyway" needs a reason (#279); it is stored as the payment's reference override reason.
  function syncDupProceed() {
    if (!dupProceedBtn) return;
    const ok = Boolean((dupReasonInput?.value || '').trim()) || !dupReasonInput;
    dupProceedBtn.disabled = !ok;
    dupProceedBtn.title = ok ? '' : qcText('qc_dup_reason_title', 'Write why this reference is used again');
  }
  dupReasonInput?.addEventListener('input', syncDupProceed);
  dupProceedBtn?.addEventListener('click', () => {
    if (dupProceedBtn.disabled) { dupReasonInput?.focus(); return; }
    // Sharafat 8: arm the bypass as the key of THIS payment
    // (customer + TID + amount + method, read live from the form;
    // Batch26 QC: the same chosen method the submit guard reads,
    // no Cash fallback) — never the raw TID, which used to silence
    // the warning for any later customer re-using the TID.
    duplicateBypassedForTxnKey = duplicateTidBypassKey(activeCustomerId, transactionIdInput?.value, amountInput?.value, methodSelect?.value || '');
    try { recordDuplicateTidDecision({ amount: amountInput?.value, method: methodSelect?.value || '', date: dateInput?.value || getPakistanLocalDate() }, true); } catch { /* aggregate ginti flow nahi rokti */ }
    if (dupWarningCard) dupWarningCard.hidden = true;
    if (paymentForm) {
      if (typeof paymentForm.requestSubmit === 'function') {
        paymentForm.requestSubmit();
      } else {
        paymentForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    }
  });

  dupCancelBtn?.addEventListener('click', () => {
    try { recordDuplicateTidDecision({ amount: amountInput?.value, method: methodSelect?.value || '', date: dateInput?.value || getPakistanLocalDate() }, false); } catch { /* aggregate ginti flow nahi rokti */ }
    duplicateBypassedForTxnKey = null;
    if (dupWarningCard) dupWarningCard.hidden = true;
    transactionIdInput?.focus();
  });

  transactionIdInput?.addEventListener('input', () => {
    duplicateBypassedForTxnKey = null;
    if (dupWarningCard) dupWarningCard.hidden = true;
    // TID prefix auto-fill (D3/D6): typing anything other than the
    // tracked prefix marks it touched, and the live indicator syncs
    // to the typed value.
    if ((transactionIdInput?.value || '').trim() !== trackedTidPrefixLeg1) trackedTidPrefixLeg1 = '';
    syncTidIndicator(transactionIdInput, methodSelect?.value || '');
    // Quick Collect polish (2026-11-17, D2): typing a TID re-checks
    // the direct-save CTA (a duplicate TID hides it).
    syncDirectSaveButton();
  });

  // Plan 534: wire the leg-2 duplicate card buttons — the same
  // reason-and-proceed path as leg 1 (#279). "Save anyway" needs a
  // reason; it is stored as leg 2's reference override reason.
  function syncLeg2DupProceed() {
    if (!leg2DupProceedBtn) return;
    const ok = Boolean((leg2DupReasonInput?.value || '').trim()) || !leg2DupReasonInput;
    leg2DupProceedBtn.disabled = !ok;
    leg2DupProceedBtn.title = ok ? '' : qcText('qc_dup_reason_title', 'Write why this reference is used again');
  }
  leg2DupReasonInput?.addEventListener('input', syncLeg2DupProceed);
  leg2DupProceedBtn?.addEventListener('click', () => {
    if (leg2DupProceedBtn.disabled) { leg2DupReasonInput?.focus(); return; }
    // Sharafat 8: arm the leg-2 bypass as the key of THIS leg
    // (customer + TID + amount + method, with the same
    // 'Easypaisa' fallback the submit handler uses) — exactly
    // like leg 1, never the raw TID.
    duplicateBypassedForLeg2TxnKey = duplicateTidBypassKey(activeCustomerId, splitTransactionIdInput?.value, splitAmountInput?.value, splitMethodSelect?.value || 'Easypaisa');
    try { recordDuplicateTidDecision({ amount: splitAmountInput?.value, method: splitMethodSelect?.value || 'Easypaisa', date: dateInput?.value || getPakistanLocalDate() }, true); } catch { /* aggregate ginti flow nahi rokti */ }
    if (leg2DupCard) leg2DupCard.hidden = true;
    if (paymentForm) {
      if (typeof paymentForm.requestSubmit === 'function') {
        paymentForm.requestSubmit();
      } else {
        paymentForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    }
  });

  leg2DupCancelBtn?.addEventListener('click', () => {
    try { recordDuplicateTidDecision({ amount: splitAmountInput?.value, method: splitMethodSelect?.value || 'Easypaisa', date: dateInput?.value || getPakistanLocalDate() }, false); } catch { /* aggregate ginti flow nahi rokti */ }
    duplicateBypassedForLeg2TxnKey = null;
    if (leg2DupCard) leg2DupCard.hidden = true;
    splitTransactionIdInput?.focus();
  });

  splitTransactionIdInput?.addEventListener('input', () => {
    duplicateBypassedForLeg2TxnKey = null;
    if (leg2DupCard) leg2DupCard.hidden = true;
    // TID prefix auto-fill (D3/D6, leg 2): same as leg 1 — typing
    // anything other than the tracked prefix marks it touched, and
    // the live indicator syncs to the typed value.
    if ((splitTransactionIdInput?.value || '').trim() !== trackedTidPrefixLeg2) trackedTidPrefixLeg2 = '';
    syncTidIndicator(splitTransactionIdInput, splitMethodSelect?.value || '');
  });

  // Plan 446: fill the mohalla filter from the app's own mohalla
  // list — the list itself is never copied here — and re-render
  // the list whenever the operator picks a mohalla or clears it
  // back to all. The stored value is the list's own spelling, so
  // the filter always matches on the standard form. QC-4: the
  // options carry the live per-mohalla counts, seeded empty here
  // and refreshed with the pool on every render.
  if (mohallaFilterSelect) {
    mohallaFilterSelect.innerHTML = quickCollectMohallaFilterCountOptionsHtml(quickCollectMohallaPendingCounts([], sortMohallaNamesByNumberedOrder(DEFAULT_MOHALLAS)), '', qcLookupLabels());
  }

  mohallaFilterSelect?.addEventListener('change', () => {
    // QC-4: the counted options also carry Unassigned and any
    // non-canonical pool mohalla — neither resolves in the
    // canonical list, so a non-blank value is taken as-is; the
    // filter matches by key either way.
    qcShownLimit = 100;
    activeMohallaFilter = resolveQuickCollectMohallaFilter(mohallaFilterSelect.value, DEFAULT_MOHALLAS)
      ?? (quickCollectMohallaFilterKey(mohallaFilterSelect.value) ? mohallaFilterSelect.value : '');
    renderList();
  });

  // Wire search input. Batch8 QC: 150ms debounce like Due List —
  // every keystroke used to run the whole pool/scorer/render set.
  // Enter and clear flush first, so Enter never picks a stale card.
  let qcSearchTimer = null;
  const flushQcSearch = () => {
    if (qcSearchTimer === null) return false;
    clearTimeout(qcSearchTimer); qcSearchTimer = null; renderList(); return true;
  };
  searchInput?.addEventListener('input', () => {
    qcShownLimit = 100;
    if (searchClearBtn) searchClearBtn.hidden = !searchInput.value;
    if (qcSearchTimer !== null) clearTimeout(qcSearchTimer);
    qcSearchTimer = setTimeout(() => { qcSearchTimer = null; renderList(); }, 150);
  });
  // Batch2 QC: Enter picks the first visible result (never saves).
  searchInput?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    if (!searchInput.value.trim()) return;
    flushQcSearch();
    const first = customerListContainer?.querySelector('.qc-customer-card');
    if (!first) return;
    event.preventDefault();
    first.click();
  });

  searchClearBtn?.addEventListener('click', () => {
    if (qcSearchTimer !== null) { clearTimeout(qcSearchTimer); qcSearchTimer = null; }
    if (searchInput) searchInput.value = '';
    searchClearBtn.hidden = true;
    searchInput?.focus();
    renderList();
  });

  // Voice payment (Option 1): mic button beside the search input. The
  // module is lazy-loaded on the first tap — a VARIABLE dynamic import,
  // so the static walker never follows it and the first load stays at
  // 25 requests. Hidden when this device has no mic / no Worker.
  if (voiceMicBtn) {
    const voiceSupported = typeof navigator !== 'undefined'
      && !!navigator.mediaDevices
      && typeof navigator.mediaDevices.getUserMedia === 'function'
      && typeof Worker !== 'undefined';
    voiceMicBtn.hidden = !voiceSupported;
    voiceMicBtn.addEventListener('click', async () => {
      const voiceModule = './voice-payment.js';
      const { startVoicePayment } = await import(voiceModule);
      startVoicePayment({
        surface: 'qc',
        micButton: voiceMicBtn,
        roster: qcVoiceRoster(),
        getDues: qcVoiceDues,
        prefill: qcVoicePrefill,
        submit: () => {
          // Auto-save must skip the Review confirm step: a plain
          // requestSubmit lands on 'confirm' and waits for the user.
          // The direct-save button sets requestDirectSave, and the
          // submit handler skips confirm only while the collection is
          // standard (single leg, no Advance/split, amount <= dues) —
          // exactly what the voice auto-save decision already guarantees.
          // If it is not standard, the handler falls back to confirm.
          if (directSaveBtn) { directSaveBtn.click(); return true; }
          paymentForm?.requestSubmit(); return true;
        },
      });
    });
  }

  // Wire filter tabs
  filterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      setFilter(chip.getAttribute('data-filter') || 'all-dues');
      renderList();
    });
  });

  // QC-2: the sort-order dropdown above the search re-orders the
  // same pool — oldest unpaid bill month first, or back to highest
  // dues first. The pool itself is never rebuilt by the sort.
  sortOrderSelect?.addEventListener('change', () => {
    qcShownLimit = 100;
    activeSortOrder = qc2SortOrderFromValue(sortOrderSelect.value);
    renderList();
  });

  // Wire list card selection
  customerListContainer?.addEventListener('click', (e) => {
    if (e.target.closest('[data-qc-show-more]')) {
      qcShownLimit += 100;
      renderList();
      return;
    }
    if (e.target.closest('[data-qc-clear-mohalla]')) {
      // Plan 542: clear ONLY the mohalla filter — the search query
      // and the recent list are untouched — and re-render, so the
      // full (query-filtered) list returns at once.
      if (mohallaFilterSelect) mohallaFilterSelect.value = '';
      activeMohallaFilter = '';
      renderList();
      return;
    }
    if (e.target.closest('[data-qc-show-all]')) {
      setFilter('all');
      renderList();
      return;
    }
    // QC-12: the paid-empty state's one-tap return to the Unpaid pool.
    if (e.target.closest('[data-qc-show-unpaid]')) {
      setFilter('all-dues');
      renderList();
      return;
    }
    // QC-3: the card's Call / Location / Collect row is checked
    // FIRST. Call and Location are plain links — the browser follows
    // them, so they need no handler here. Collect does exactly what
    // tapping the card does, so it falls through to the card path
    // below instead of opening a second payment flow.
    const qc3Action = e.target.closest('[data-qc3-action]');
    if (qc3Action && qc3Action.dataset.qc3Action !== 'collect') return;
    const card = e.target.closest('.qc-customer-card');
    if (!card) return;
    const cid = card.getAttribute('data-customer-id');
    if (cid) {
      if (typeof onSelectCustomer === 'function') {
        onSelectCustomer(cid);
      }
      openCustomerCollectionForm(cid);
    }
  });

  // Plan 427: tapping a lookup row picks that customer exactly the
  // way tapping a picker card does.
  namePrefixList?.addEventListener('click', (e) => {
    const row = e.target.closest('.npl-row');
    if (!row) return;
    const cid = row.getAttribute('data-customer-id');
    if (cid) {
      if (typeof onSelectCustomer === 'function') {
        onSelectCustomer(cid);
      }
      openCustomerCollectionForm(cid);
    }
  });

  // Plan 441: tapping a last-four row picks that customer exactly
  // the way tapping a picker card does.
  lastFourList?.addEventListener('click', (e) => {
    const row = e.target.closest('.lfd-row');
    if (!row) return;
    const cid = row.getAttribute('data-customer-id');
    if (cid) {
      if (typeof onSelectCustomer === 'function') {
        onSelectCustomer(cid);
      }
      openCustomerCollectionForm(cid);
    }
  });

  // Plan 428: tapping a quick-pick row picks that customer exactly
  // the way tapping a picker card does.
  // QC Cash Modal Overhaul: the Recent accordion toggle lives on the
  // same list — it flips aria-expanded and the rows' hidden flag and
  // never picks a customer (it carries no .rqp-row, so the row branch
  // below cannot mistake it for a pick).
  recentQuickPickList?.addEventListener('click', (e) => {
    const toggle = e.target.closest('.rqp-toggle');
    if (toggle) {
      const rows = recentQuickPickList.querySelector('.rqp-rows');
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      if (rows) rows.hidden = expanded;
      toggle.setAttribute('aria-expanded', String(!expanded));
      return;
    }
    const row = e.target.closest('.rqp-row');
    if (!row) return;
    const cid = row.getAttribute('data-customer-id');
    if (cid) {
      if (typeof onSelectCustomer === 'function') {
        onSelectCustomer(cid);
      }
      openCustomerCollectionForm(cid);
    }
  });

  // Wire quick amount helper chips
  quickAmountChips.forEach(chip => {
    chip.addEventListener('click', () => {
      if (!amountInput || !activeDefaults) return;
      const type = chip.getAttribute('data-quick-amount');
      // Plan 521: the "Full dues" and "Half dues" chips fill from the
      // Plan 489 figures — the Plan 429 full-dues default
      // (activeDefaults.suggestedAmount), half of it rounded to
      // whole rupees, nothing when it works out to nothing — the
      // same shared rule the one screen follows. QC Modal Overhaul
      // 2: the Plan 489 dues buttons are gone — they ARE this chip
      // row now. Addendum A2 brings the Package chip back: it fills
      // the customer's package price (the same rule the one screen's
      // Package chip uses); the Current Month chip stays dropped.
      // suggestedAmount already lifts to the whole payable when
      // ticket, boost or manual baqaya charges are pending, so no
      // separate branch is needed here; the old Rs 500 fallback was
      // an invented figure and is gone.
      const chipFigures = addPaymentDuesFigures({ fullDues: activeDefaults.suggestedAmount });

      if (type === 'full') {
        if (chipFigures.full !== null) amountInput.value = wholeNumberAmountText(chipFigures.full);
      } else if (type === 'half') {
        if (chipFigures.half !== null) amountInput.value = wholeNumberAmountText(chipFigures.half);
      } else if (type === 'package') {
        const packagePrice = packagePriceForCustomer(activeDefaults.customer, BILL_PACKAGES);
        if (packagePrice !== null && packagePrice > 0) amountInput.value = wholeNumberAmountText(packagePrice);
      } else {
        const val = Number(type);
        if (Number.isFinite(val)) {
          amountInput.value = wholeNumberAmountText(val);
        }
      }
      // SISP-101: chips set the amount programmatically (no input
      // event), so the waiver gate re-plans explicitly.
      if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect?.value || activeDefaults?.targetMonth);
      // Plan 377: a chip-set amount refreshes the words the same way.
      renderAmountWordsLine();
      // Plan 432: a chip-set amount re-computes the change the same way.
      renderCashChange();
      // Plan 385: a chip-set amount re-settles the preview the same way.
      renderSettlementPreview();
      // Plan 386: a chip-set amount re-offers the choice the same way.
      renderOverpaymentChoice();
      // Plan 387: a chip-set amount re-shows the warning the same way.
      renderUnderpaymentWarning();
      // Plan 629: a chip-set amount re-states the bill + remaining line the same way.
      renderRemainingLine();
      // Plan 630: a chip-set amount re-states the warning the same way.
      renderOverpaymentWarningLine();
      // Plan 633: a chip-set amount re-states the leg-2 line the same way.
      renderSplitLeg2Remaining();
      amountInput.focus();
      // SISP-126: a chip-set amount can reveal/clear the remainder row.
      renderRemainderWaadaRow();
      // Plan 533: a chip-set amount re-computes the split total the same way.
      renderSplitTotal();
      // Quick Collect polish (2026-11-17, D2): a chip-set amount
      // re-checks the direct-save CTA the same way.
      syncDirectSaveButton();
      saveQuickCollectDraft();
    });
  });

  // QC Modal Overhaul 2 (addendum A1): the form-step keypad is
  // HIDDEN BY DEFAULT — the user refined the base spec's "remove
  // it" to "collapse it, with a toggle". The 12-button keypad
  // stretched the form step to ~4 mobile screens when always
  // visible; hidden, the form fits on one screen, and the '⌨️
  // Keypad' toggle inside the amount input reveals it in one tap.
  // The keypad module (quick-collect-amount-keypad.js) is shared
  // with the one-screen step (#qosOneScreenKeypad), which hides
  // the same way. A keypad tap sets the amount, so the change
  // re-computes (and every other live line refreshes) the same way
  // a typed amount does; the keypad posts nothing.
  function renderAmountKeypad() {
    const amountKeypadBox = modal.querySelector('#kpdAmountKeypad');
    if (amountKeypadBox) amountKeypadBox.innerHTML = amountKeypadHtml();
  }

  const amountKeypadBox = modal.querySelector('#kpdAmountKeypad');
  amountKeypadBox?.addEventListener('click', (event) => {
    const key = event.target?.closest?.('[data-kpd-key]');
    if (!key || !amountInput) return;
    amountInput.value = amountKeypadApplyKey(amountInput.value, key.getAttribute('data-kpd-key'));
    renderAmountWordsLine();
    renderCashChange();
    renderSettlementPreview();
    renderOverpaymentChoice();
    renderUnderpaymentWarning();
    // Plan 629: a keypad-set amount re-states the bill + remaining line the same way.
    renderRemainingLine();
    // Plan 630: a keypad-set amount re-states the warning the same way.
    renderOverpaymentWarningLine();
    // Plan 633: a keypad-set amount re-states the leg-2 line the same way.
    renderSplitLeg2Remaining();
    // Plan 533: a keypad-set amount re-computes the split total the same way.
    renderSplitTotal();
    renderRemainderWaadaRow();
    // SISP-101: the waiver gate re-plans explicitly, with the same
    // guard the chip handler uses — a bare renderWaiverBox() would
    // clear the box without re-rendering it (its guard returns
    // before the plan when the customer or month is missing).
    if (activeCustomerId) renderWaiverBox(activeCustomerId, monthSelect?.value || activeDefaults?.targetMonth);
    // Batch22 QC4: keypad-set amount — direct-save label follows.
    syncDirectSaveButton();
    saveQuickCollectDraft();
    amountInput.focus();
  });

  // The keypad toggle: one tap reveals the hidden keypad, a second
  // hides it again. It never submits (type="button") and never
  // touches the amount — it only flips the host's hidden state and
  // its own aria-expanded, so a screen reader announces the state.
  const keypadToggleBtn = modal.querySelector('#quickCollectKeypadToggle');
  keypadToggleBtn?.addEventListener('click', () => {
    if (!amountKeypadBox) return;
    const willShow = amountKeypadBox.hidden;
    amountKeypadBox.hidden = !willShow;
    keypadToggleBtn.setAttribute('aria-expanded', String(willShow));
    if (willShow) amountInput?.focus();
  });
  renderAmountKeypad();

  // SISP-116: a loose-change chip tap fills the tendered round amount
  // into the amount input — identical to typing it (the form's normal
  // submit records it through executeQuickCollection).
  looseChangeBox?.addEventListener('click', (event) => {
    const chip = event.target?.closest?.('[data-loose-tender]');
    if (!chip || !amountInput) return;
    const tendered = Number(chip.getAttribute('data-loose-tender'));
    if (!Number.isFinite(tendered) || tendered <= 0) return;
    amountInput.value = tendered.toFixed(2);
    // Plan 377: a loose-change tap fills the amount, so the words
    // refresh explicitly.
    renderAmountWordsLine();
    // Plan 432: a loose-change tap fills the amount, so the change
    // refreshes explicitly too.
    renderCashChange();
    // Plan 385: a loose-change tap fills the amount, so the preview
    // refreshes explicitly too.
    renderSettlementPreview();
    // Plan 386: a loose-change tap fills the amount, so the choice
    // refreshes explicitly too.
    renderOverpaymentChoice();
    // Plan 387: a loose-change tap fills the amount, so the warning
    // refreshes explicitly too.
    renderUnderpaymentWarning();
    // Plan 629: a loose-change tap re-states the bill + remaining line the same way.
    renderRemainingLine();
    // Plan 630: a loose-change tap re-states the warning the same way.
    renderOverpaymentWarningLine();
    // Plan 633: a loose-change tap re-states the leg-2 line the same way.
    renderSplitLeg2Remaining();
    // Plan 533: a loose-change tap fills the amount, so the split
    // total refreshes explicitly too.
    renderSplitTotal();
    // Batch22 QC4: loose-change amount — direct-save label follows.
    syncDirectSaveButton();
    saveQuickCollectDraft();
    amountInput.focus();
  });
  // The chips belong to the dues flow only; the Advance tag hides them.
  advanceCheckbox?.addEventListener('change', renderLooseChangeChips);

  // Back to pick
  backToPickBtn?.addEventListener('click', () => {
    // Plan 539: keep what the operator typed, so re-picking the same
    // customer restores the form instead of a blank one.
    captureBackToPickDraft();
    showStep('pick');
    renderList();
    searchInput?.focus();
  });

  // Photo se Hisaab advanced: scan a payment receipt into this form.
  // The scanner's onPrefill (prefillFromScan, via app.js) fills the
  // form; the QC Save is the only write.
  const scanReceiptBtn = document.getElementById('quickCollectScanReceiptBtn');
  scanReceiptBtn?.addEventListener('click', () => {
    if (typeof onScanReceipt === 'function') onScanReceipt();
  });

  // Plan 382: the confirm step's buttons. Confirm arms the summary's
  // key for the current form values and resubmits — the save flow
  // posts only when the armed key still matches. Back returns to the
  // form with every entry intact; nothing is posted.
  confirmSaveBtn?.addEventListener('click', () => {
    // Plan 437: a second tap on Confirm while a save is in progress
    // is ignored — the first tap's save is already running.
    if (doubleTapSaveGuardIsSaving(saveGuard)) return;
    const summary = buildSaveConfirmationSummary();
    if (!summary) { showStep('form'); return; }
    saveConfirmationArmedKey = saveConfirmationSummaryKey(summary);
    if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
  });
  // Quick Collect polish (2026-11-17, D2): the direct-save CTA sets
  // the one-shot flag and submits through the ordinary handler — the
  // validations still run, and the Plan 382 block skips the confirm
  // step only while the collection is still standard.
  directSaveBtn?.addEventListener('click', () => {
    requestDirectSave = true;
    if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
  });
  confirmBackBtn?.addEventListener('click', () => {
    saveConfirmationArmedKey = null;
    showStep('form');
    amountInput?.focus();
  });

  // SISP-121: the success card shows the COMBINED receipt after a split
  // collection (activeReceipt.splitTender), the ordinary card otherwise.
  // Polish 6 (B): the combined card gets the same on-screen Area select
  // as the ordinary card, so an unassigned area can be picked right here.
  // Batch22 QC3: drop every inline receipt editor. Keyed on the
  // receipt's paymentId (quickCollectReceiptKey) — the old
  // activeReceipt.id read was always undefined, so an open phone
  // editor (with the previous customer's typed number) rode onto
  // the next receipt and could save onto the wrong customer.
  function resetReceiptEditors(receiptKey = null) {
    lastPhoneEditReceiptId = receiptKey;
    editingPhone = false;
    editingPhoneValue = '';
    phoneEditError = '';
    editingDateMethod = false;
    dateMethodDateValue = '';
    dateMethodMethodValue = '';
    dateMethodTxnValue = '';
    dateMethodOverrideValue = '';
    dateMethodApproverValue = '';
    dateMethodError = '';
    dateMethodDupMessage = '';
    dateMethodDupReasonValue = '';
    dateMethodDupBypassKey = '';
    editingNextDue = false;
    nextDueDateValue = '';
    nextDueError = '';
    editingSplitDate = false;
    splitDateValue = '';
    splitDateError = '';
    editingCustomerName = false;
    customerNameEditValue = '';
    customerNameEditError = '';
  }
  function renderActiveReceiptCard() {
    if (!receiptCardContainer || !activeReceipt) return;
    // LIVE FIX 3: a new receipt (a fresh save, Collect Another, a
    // reopened modal) drops the inline phone editor — a stale editor
    // must never ride onto another receipt's card. The Date & Method,
    // Next due date and split Date editors drop with it (same reset).
    if (quickCollectReceiptKey(activeReceipt) !== lastPhoneEditReceiptId) {
      resetReceiptEditors(quickCollectReceiptKey(activeReceipt));
    }
    // BUT HOUSE fix: resolve the receipt owner's WhatsApp number from
    // live state (whatsappPhone first, else the primary phone) — the
    // same resolution the WhatsApp draft uses — so the card shows the
    // number even when the receipt's stamped primary phone is empty.
    const receiptCustomer = getState()?.customers?.find(c => c.id === activeReceipt.customerId);
    const receiptWhatsappPhone = receiptCustomer ? whatsappPhoneFor(receiptCustomer) : '';
    // QC receipt-modal overhaul (§4.3.1): the merged Still-owed /
    // Next-due row needs the next due date — the host-supplied
    // fallback (the next bill month's due date under the customer's
    // own cycle, Polish #22), always (user decision 2026-11-12):
    // the next due date is the 5th of the next month after the bill
    // month just paid, never the earliest overdue date — the amount
    // still owed is the Still-owed figure. Rendered with
    // formatQcReceiptDate (DD/MM/YYYY, PR #1330) so it matches the
    // card's Date & Method row.
    const postSaveState = getState();
    const postSaveCustomer = postSaveState?.customers?.find((c) => c.id === activeReceipt.customerId) ?? null;
    const fallbackDueDate = typeof nextDueDateFallback === 'function' && postSaveCustomer
      ? nextDueDateFallback(postSaveCustomer.id)
      : null;
    const nextDueDate = postSaveState
      ? successNextStepsNextDueDate(postSaveCustomer, calculatePaymentAllocations(postSaveState), fallbackDueDate)
      : null;
    const nextDueDateText = nextDueDate ? formatQcReceiptDate(nextDueDate) : null;
    // QC success card polish (2026-11-29): the next-due date the card
    // currently shows, for the Next due editor's pre-fill.
    lastNextDueDate = nextDueDate;
    // The split card's combined sub-object carries no pending-charges
    // fields, so the Plan 526 charged label for its merged row
    // is computed here from the full receipt and passed in; the
    // single-tender builder computes the same flag from its receipt.
    const chargesPending = successNextStepsChargesPending(activeReceipt);
    const todayStr = getPakistanLocalDate();
    const tomorrowStr = getPakistanLocalDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
    receiptCardContainer.innerHTML = activeReceipt.splitTender
      ? renderSplitReceiptCardHtml(activeReceipt.splitTender, quickCollectAreaSelectHtml(activeReceipt.splitTender.area), { nextDueDateText, chargesPending, canEdit: !!activeReceipt.customerId, today: todayStr, tomorrow: tomorrowStr, editingSplitDate, splitDateValue, splitDateError, editingNextDue, nextDueDateValue, nextDueError, editingCustomerName, customerNameEditValue, customerNameEditError })
      : renderQuickCollectReceiptCardHtml(activeReceipt, { whatsappPhone: receiptWhatsappPhone, nextDueDateText, editingPhone, phoneEditValue: editingPhoneValue, phoneEditError, editingDateMethod, dateMethodDateValue, dateMethodMethodValue, dateMethodTxnValue, dateMethodOverrideValue, dateMethodApproverValue, dateMethodError, dateMethodDupMessage, dateMethodDupReasonValue, editingNextDue, nextDueDateValue, nextDueError, editingCustomerName, customerNameEditValue, customerNameEditError });
    // Plan 443: the card re-render refreshes the share draft too, so
    // an area change or a share never leaves a stale draft on screen.
    renderReceiptShareDraft();
    // Plan 444: the card re-render refreshes the pending-clearance
    // flag too, so the flag on the success screen always matches
    // the receipt on the card.
    renderSuccessPendingClearanceFlag();
  }

  // Plan 444: the pending-clearance flag on the success screen —
  // shown again after the save while the saved payment's method is
  // a bank transfer or a cheque (any one leg, for a split
  // collection). It flags only: the payment already recorded
  // normally as pending, and the flag never changes any bill,
  // payment, clearance status, or customer record by itself. With
  // no receipt saved yet the host is cleared and hidden.
  function renderSuccessPendingClearanceFlag() {
    if (!successPendingClearanceFlagEl) return;
    if (!activeReceipt) {
      successPendingClearanceFlagEl.textContent = '';
      successPendingClearanceFlagEl.hidden = true;
      return;
    }
    const flag = pendingClearanceFlagForReceipt(activeReceipt);
    successPendingClearanceFlagEl.textContent = flag;
    successPendingClearanceFlagEl.hidden = flag === '';
  }

  // Plan 449: the second-connection step — after the first
  // connection's payment, the customer's other connection (from
  // the active link record) with the dues still owed, recordable
  // in the same pass. The step shows only while the pass still
  // owes it: no active link, a split first receipt, nothing still
  // owed, or a second payment already recorded in this pass all
  // hide it. The amount is the operator's to change — the
  // suggestion is the customer's remaining dues, because the app
  // stores no per-connection bills to read the second connection's
  // dues from. Recording reuses the existing save path with the
  // first payment's method and date and the second connection's
  // name, so the second payment is a separate record with its own
  // receipt; the step itself changes no bill, payment total,
  // connection, or link record.
  let secondConnectionRecorded = false;
  let secondConnectionWired = false;
  let currentSecondConnectionStep = null;
  function hideSecondConnectionStep() {
    if (!secondConnectionBox) return;
    currentSecondConnectionStep = null;
    secondConnectionBox.innerHTML = '';
    secondConnectionBox.hidden = true;
  }
  function renderSecondConnectionStep() {
    if (!secondConnectionBox) return;
    if (!activeReceipt || secondConnectionRecorded || activeReceipt.splitTender) {
      hideSecondConnectionStep();
      return;
    }
    const postSaveState = getState();
    const postSaveCustomer = postSaveState?.customers?.find((c) => c.id === activeCustomerId) ?? null;
    if (!postSaveCustomer) {
      hideSecondConnectionStep();
      return;
    }
    const links = typeof loadBillingLinks === 'function' ? loadBillingLinks() : [];
    const baqayaCents = manualBaqayaOutstandingCents(postSaveCustomer);
    const remainingCents = stillOwesCents(postSaveCustomer, calculatePaymentAllocations(postSaveState), baqayaCents, monthsForHistory()[0]);
    const step = secondConnectionStep({
      links,
      customerId: activeCustomerId,
      firstPayment: {
        connection: activeReceipt.connection || '',
        amountCents: Math.round(Number(activeReceipt.amount || 0) * 100),
        method: activeReceipt.method || '',
      },
      remainingDuesCents: remainingCents,
    });
    if (!step) {
      hideSecondConnectionStep();
      return;
    }
    currentSecondConnectionStep = step;
    secondConnectionBox.innerHTML = secondConnectionStepHtml(step);
    secondConnectionBox.hidden = false;
    if (!secondConnectionWired) {
      secondConnectionWired = true;
      secondConnectionBox.addEventListener('input', (event) => {
        if (event?.target?.id !== 'sccSecondConnectionAmount') return;
        const totalEl = document.getElementById('sccSecondConnectionTotal');
        if (!totalEl || !currentSecondConnectionStep) return;
        const typedCents = secondConnectionValidAmountCents({ amount: event.target.value });
        totalEl.textContent = secondConnectionSummaryText(currentSecondConnectionStep, typedCents);
      });
      secondConnectionBox.addEventListener('click', (event) => {
        if (event?.target?.id === 'sccSecondConnectionDismiss') {
          hideSecondConnectionStep();
          return;
        }
        if (event?.target?.id !== 'sccSecondConnectionRecord') return;
        recordSecondConnectionPayment();
      });
    }
  }
  function recordSecondConnectionPayment() {
    if (!activeReceipt || secondConnectionRecorded) return;
    const recordBtn = document.getElementById('sccSecondConnectionRecord');
    const amountInput = document.getElementById('sccSecondConnectionAmount');
    const amountVal = Number(amountInput?.value);
    if (!Number.isFinite(amountVal) || amountVal <= 0) {
      if (typeof onToast === 'function') onToast(t('qc_toast_second_invalid_amount'), { type: 'error' });
      amountInput?.focus();
      return;
    }
    // Batch19 QC4: the second connection carries the same guards
    // as every other record — amount cap + large-cash approval
    // (approver read from the form field the first payment used;
    // a large cash second payment with no approver recorded is
    // refused, never posted unchecked).
    const secondApprover = (largeCashApproverInput?.value || '').trim();
    const secondGuard = quickCollectGuardError({
      amount: amountVal,
      method: activeReceipt.method || 'Cash',
      approver: secondApprover,
      thresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS
    });
    if (secondGuard) {
      if (typeof onToast === 'function') onToast(t(secondGuard === 'cap' ? 'qc_amount_too_large' : 'qc_toast_large_cash_approval'), { type: 'error' });
      amountInput?.focus();
      return;
    }
    const firstReceipt = activeReceipt;
    const postSaveState = getState();
    const postSaveCustomer = postSaveState?.customers?.find((c) => c.id === activeCustomerId) ?? null;
    if (!postSaveCustomer) {
      if (typeof onToast === 'function') onToast(t('qc_toast_second_customer_missing'), { type: 'error' });
      return;
    }
    // The first payment must still exist: undoing or reversing it
    // after the step was offered leaves nothing to follow, so the
    // step refuses instead of recording a lone second payment.
    const firstStillThere = (postSaveCustomer.bills ?? []).some((bill) =>
      (bill?.payments ?? []).some((p) => p?.id === firstReceipt.paymentId));
    // Batch 20: a first payment that was reversed (or voided) after
    // the step was offered leaves nothing to follow either — the
    // second payment is refused, never recorded alone.
    const firstReversedOrVoided = (postSaveCustomer.bills ?? []).some((bill) =>
      (bill?.payments ?? []).some((p) => !isVoidedPayment(p) && Number(p?.amount) < 0
        && p?.reversalLink && String(p.reversalLink.reversesPaymentId ?? '') === String(firstReceipt.paymentId ?? '')))
      || (postSaveCustomer.bills ?? []).some((bill) =>
        (bill?.payments ?? []).some((p) => p?.id === firstReceipt.paymentId && isVoidedPayment(p)));
    if (!firstStillThere || firstReversedOrVoided) {
      hideSecondConnectionStep();
      if (typeof onToast === 'function') onToast(t('qc_toast_second_first_gone'), { type: 'error' });
      return;
    }
    const links = typeof loadBillingLinks === 'function' ? loadBillingLinks() : [];
    const baqayaCents = manualBaqayaOutstandingCents(postSaveCustomer);
    const remainingCents = stillOwesCents(postSaveCustomer, calculatePaymentAllocations(postSaveState), baqayaCents, monthsForHistory()[0]);
    const step = secondConnectionStep({
      links,
      customerId: activeCustomerId,
      firstPayment: {
        connection: firstReceipt.connection || '',
        amountCents: Math.round(Number(firstReceipt.amount || 0) * 100),
        method: firstReceipt.method || '',
      },
      remainingDuesCents: remainingCents,
    });
    if (!step) {
      hideSecondConnectionStep();
      return;
    }
    if (recordBtn) recordBtn.disabled = true;
    // Batch22 QC1: snapshot the recorder's device-local writes so a
    // failed ledger save rolls them back too.
    const recorderSnapshot = snapshotRecorderSideStores();
    let secondCommitted = false;
    try {
      // The second payment reuses the first payment's method and
      // date and the same target month — one visit, one method, one
      // day — and carries the second connection's name, so the
      // payment and its receipt say which connection they belong
      // to. Plan 624: it also carries the first payment's
      // transaction reference — one visit, one transfer — so the
      // second payment's own record shows the TID (or the override
      // reason) and the sender, and the strict digital rule refuses
      // a digital second payment with neither. The refusal message
      // is the engine one, not the first-connection form message;
      // through the current modal it cannot fire (the single submit
      // already passed the form check, so a digital first payment
      // always carries a TID or an override reason).
      const { nextState, receipt, nextTickets } = executeQuickCollection(postSaveState, {
        customerId: activeCustomerId,
        month: firstReceipt.month,
        amount: amountVal,
        date: firstReceipt.date,
        method: firstReceipt.method,
        connection: step.secondConnection,
        transactionId: firstReceipt.transactionId || undefined,
        referenceOverrideReason: firstReceipt.referenceOverrideReason || undefined,
        senderTitle: firstReceipt.senderTitle || undefined,
        senderDigits: firstReceipt.senderDigits || undefined,
        // Batch19 QC4: approver rides the record (core keeps it
        // only when this payment actually needs approval).
        largeCashApproval: secondApprover || undefined,
        largeCashThresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS,
        strictDigitalReference: true,
        tickets: loadTickets(),
      });
      // Batch22 QC1: the ledger write decides. On false nothing is
      // committed — no ticket settlement, no recorded flag, the
      // first receipt and the typed second amount stay for a retry.
      if (!commitSaveState(nextState)) {
        restoreRecorderSideStores(recorderSnapshot);
        toastSaveFailedRetry();
        if (recordBtn) recordBtn.disabled = false;
        return;
      }
      secondCommitted = true;
      // Batch21 QC1: settled ticket charges persist with the second
      // payment — before this the second payment's nextTickets was
      // dropped, so the tickets it settled stayed pending and could
      // be charged again. (Batch22: after the ledger save succeeds.)
      if (nextTickets) {
        saveTickets(nextTickets);
      }
      secondConnectionRecorded = true;
      // Batch 20: once the second connection is recorded, the first
      // payment's undos retire — reversing/deleting the first alone
      // would strand the second. Both in-dialog undos and the host
      // floating toast for the first payment are disarmed.
      disarmReversalUndo();
      if (undoTimeoutId) {
        clearTimeout(undoTimeoutId);
        undoTimeoutId = null;
      }
      stopUndoCountdown();
      activeUndoContext = null;
      if (undoBtn) undoBtn.hidden = true;
      if (typeof onUndoOfferRetire === 'function') onUndoOfferRetire(firstReceipt.paymentId);
      activeReceipt = receipt;
      // Batch22 QC3: the second receipt drops the first receipt's
      // open editors before its card renders.
      resetReceiptEditors(quickCollectReceiptKey(receipt));
      renderActiveReceiptCard();
      renderStillOwesLine();
      renderOfflineSavedBadge();
      renderReceiptShareDraft();
      renderSuccessPendingClearanceFlag();
      hideSecondConnectionStep();
      updateCounts();
      // Batch21 QC1: the same host hooks the single save fires —
      // receipt screenshot history and the success announcement —
      // so the second payment is not invisible to the host. (No
      // onCollected: that arms the host undo for this payment
      // alone, which Batch 20 deliberately retired.)
      announcePaymentSuccess(receipt);
      if (typeof onPaymentRecorded === 'function') onPaymentRecorded({ customerId: activeCustomerId, month: firstReceipt.month, paymentId: receipt.paymentId, source: 'qc' });
      const totalCents = secondConnectionTotalCents(
        Math.round(Number(firstReceipt.amount || 0) * 100),
        Math.round(amountVal * 100)
      );
      if (typeof onToast === 'function') {
        onToast(
          t('qc_toast_second_recorded', null, {
            amount: amountVal.toLocaleString('en-PK'),
            name: step.secondConnection,
            total: totalCents !== null ? t('qc_toast_second_recorded_total', null, { total: (totalCents / 100).toLocaleString('en-PK') }) : ''
          }),
          { type: 'success', title: t('qc_toast_second_recorded_title') }
        );
      }
    } catch (err) {
      // Batch22 QC1: a throw before commit rolls recorder writes back.
      if (!secondCommitted) restoreRecorderSideStores(recorderSnapshot);
      if (typeof onToast === 'function') onToast(err?.message || err, { type: 'error' });
      if (recordBtn) recordBtn.disabled = false;
    }
  }

  // Plan 434: the success next-steps panel — amount paid, still owed
  // after this payment, next due date, and a collect-again action —
  // rendered beside the package success message from the receipt the
  // save just issued and the customer's own post-save record. It
  // shows only: rendering posts nothing and changes no record. The
  // still-owed figure is the receipt's own payable remainder; the
  // next due date is the host-supplied fallback, always — the next
  // bill month's due date under the customer's own cycle (Polish #22),
  // so a payment shows Dec 5, never a hardcoded 5th and never an
  // invented bill (user decision 2026-11-12: never the earliest
  // overdue date). The collect-again
  // tap reopens the payment form for the same customer; it records
  // nothing by itself.
  let nextStepsWired = false;
  // Plan 440: the still-owes line — the customer's bill dues after this
  // payment, in plain words, or "Bill dues fully paid" — shown immediately at
  // the top of the success screen. It shows only: rendering posts
  // nothing and changes no record. The figure is the customer's
  // dues from the post-save record (open bill balances from the
  // allocation engine plus unpaid manual baqaya) — NOT the receipt's
  // payable remainder, which also folds in pending ticket and boost
  // charges. A figure that cannot be worked out shows no line,
  // never a guessed one.
  function renderStillOwesLine() {
    if (!stillOwesBox) return;
    if (!activeReceipt) {
      stillOwesBox.innerHTML = '';
      stillOwesBox.hidden = true;
      return;
    }
    const postSaveState = getState();
    const postSaveCustomer = postSaveState?.customers?.find((c) => c.id === activeCustomerId) ?? null;
    const baqayaCents = postSaveCustomer ? manualBaqayaOutstandingCents(postSaveCustomer) : 0;
    const line = postSaveState
      ? stillOwesLine(postSaveCustomer, calculatePaymentAllocations(postSaveState), baqayaCents, monthsForHistory()[0])
      : null;
    const html = line ? stillOwesLineHtml(line) : '';
    stillOwesBox.innerHTML = html;
    stillOwesBox.hidden = html === '';
  }

  // Plan 436: the offline saved badge — "saved on this device" with the
  // save time, from the saved payment's own recorded-at stamp. It badges
  // only: rendering posts nothing, syncs nothing, and changes no record.
  // A payment not yet saved shows no badge: with no active receipt the
  // host is cleared and hidden. A split collection records two legs of
  // its own in one save, so the badge takes the later of the two stamps.
  function renderOfflineSavedBadge() {
    if (!savedBadgeBox) return;
    if (!activeReceipt) {
      savedBadgeBox.innerHTML = '';
      savedBadgeBox.hidden = true;
      return;
    }
    const postSaveState = getState();
    const postSaveCustomer = postSaveState?.customers?.find((c) => c.id === activeCustomerId) ?? null;
    const bills = Array.isArray(postSaveCustomer?.bills) ? postSaveCustomer.bills : [];
    const stamps = [];
    const collectStamp = (paymentId) => {
      if (!paymentId) return;
      for (const bill of bills) {
        const payments = Array.isArray(bill?.payments) ? bill.payments : [];
        const found = payments.find((p) => p?.id === paymentId);
        if (found?.recordedAt) stamps.push(found.recordedAt);
      }
    };
    collectStamp(activeReceipt.paymentId);
    const splitLegs = Array.isArray(activeUndoContext?.splitLegs) ? activeUndoContext.splitLegs : [];
    for (const leg of splitLegs) collectStamp(leg?.paymentId);
    const badge = offlineSavedBadge(offlineSavedBadgeLatestTime(stamps));
    // Polish 17 (Req 2 S1): the merged status row shows the badge as a
    // compact "✓ Saved 20:29" pill next to the still-owes pill.
    const html = badge ? offlineSavedBadgeHtml(badge, { compact: true }) : '';
    savedBadgeBox.innerHTML = html;
    savedBadgeBox.hidden = html === '';
  }

  let shareDraftWired = false;
  // QC receipt-modal overhaul (§4.4.2): the share draft is a
  // collapsible accordion, collapsed by default. The old Send button
  // (which forwarded a click to the primary WhatsApp button) and the
  // Dismiss button (which hid the draft until the next save) are gone:
  // the primary Send WhatsApp Receipt button sits directly above the
  // accordion, and the collapsed state IS the dismiss — reversible by
  // tapping the header again. The Copy Text button copies the draft
  // WITHOUT expanding it, reading the live text from the DOM so the
  // copy can never go stale; the chevron + Copy icons are filled by
  // dsIcon after render (receipt-share-draft.js stays import-free).
  function renderReceiptShareDraft() {
    if (!shareDraftBox) return;
    if (!activeReceipt) {
      shareDraftBox.innerHTML = '';
      shareDraftBox.hidden = true;
      return;
    }
    if (isReceiptShared(quickCollectReceiptKey(activeReceipt))) {
      shareDraftBox.innerHTML = '';
      shareDraftBox.hidden = true;
      return;
    }
    const receiptCustomer = getState()?.customers?.find((c) => c.id === activeReceipt.customerId) ?? null;
    const shareText = activeReceipt.splitTender
      ? formatSplitTenderWhatsAppText(activeReceipt.splitTender, lastNextDueDate)
      : formatQuickCollectWhatsAppReceipt({ ...activeReceipt, nextDueDate: lastNextDueDate }, { whatsappPhone: receiptCustomer ? whatsappPhoneFor(receiptCustomer) : '', lang: receiptLangPreference(receiptCustomer) }).text;
    const draft = receiptShareDraftFor(activeReceipt, shareText);
    const html = draft ? receiptShareDraftHtml(draft) : '';
    shareDraftBox.innerHTML = html;
    shareDraftBox.hidden = html === '';
    const copyIcon = shareDraftBox.querySelector('[data-ds-icon="Copy"]');
    if (copyIcon) copyIcon.innerHTML = dsIcon('Copy', 16);
    if (!shareDraftWired && shareDraftBox) {
      shareDraftWired = true;
      shareDraftBox.addEventListener('click', async (event) => {
        if (!activeReceipt) return;
        const toggleBtn = event.target?.closest?.('[data-rsd-toggle]');
        if (toggleBtn) {
          const body = shareDraftBox.querySelector('[data-rsd-body]');
          const chevron = toggleBtn.querySelector('[data-rsd-chevron]');
          const expanded = body ? body.hidden : false;
          if (body) body.hidden = !expanded;
          toggleBtn.setAttribute('aria-expanded', String(expanded));
          if (chevron) chevron.textContent = expanded ? '\u25bc' : '\u25b6';
          return;
        }
        const copyBtn = event.target?.closest?.('[data-rsd-copy]');
        if (!copyBtn) return;
        const textEl = shareDraftBox.querySelector('.rsd-share-draft-text');
        const textToCopy = textEl ? textEl.textContent : '';
        if (!textToCopy) return;
        let copied = false;
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(textToCopy);
            copied = true;
          } else if (typeof document !== 'undefined') {
            const ta = document.createElement('textarea');
            ta.value = textToCopy;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            shareDraftBox.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            copied = true;
          }
        } catch {
          copied = false;
        }
        toast(t(copied ? 'qc_toast_draft_copied' : 'qc_toast_draft_copy_failed'));
      });
    }
  }

  // QC success modal redesign (2026-12-03, D-copy-helper): ONE shared
  // copy helper for the two copy buttons (Receipt No., Mobile Number)
  // — the Pending Actions guard (clipboard when present,
  // never throws) + a 'Copied ✓' toast via the injected onToast (the
  // modal's other toasts use onToast, not the global toast). The toast
  // text is hardcoded, matching the Pending Actions precedent (no new
  // i18n key for the feedback). The Urdu-message button left with the
  // message itself (receipt-instructions move, 2026-12-05).
  async function copyQcSuccessText(text) {
    const value = String(text ?? '');
    if (!value) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      // Copy is best-effort — a failed copy must never break the card.
    }
    if (typeof onToast === 'function') onToast('Copied ✓', { type: 'success' });
  }

  // QC success modal redesign (2026-12-03, D-30): focus an editor
  // input and scroll it into view (block: 'nearest') so opening the
  // virtual keyboard while editing never clips the active input.
  // Both calls are ?.-guarded for stub DOMs.
  function focusEditorInput(selector) {
    const input = receiptCardContainer?.querySelector?.(selector);
    input?.focus?.();
    input?.scrollIntoView?.({ block: 'nearest' });
  }

  // Polish 4: the success screen's Area / Location is a select. Choosing
  // an area saves it to the customer's profile (mohalla, canonical
  // spelling) through updateCustomerProfile and shows it on this receipt.
  // Picking 'Unassigned' changes nothing — the profile area is never
  // wiped from here.
  //
  // Sharafat 6: the select used to write the profile the moment it
  // changed — a mis-tap while fixing the receipt silently rewrote the
  // customer's recorded mohalla, with only a toast and no undo.
  // Nothing is written now until the operator confirms (the shared
  // in-app confirm, same as the duplicate-TID fallback); a confirmed
  // change updates the receipt and the profile together, and its toast
  // carries an Undo that puts the old mohalla back on both. Picking the
  // area already shown, or 'Unassigned', changes nothing. (A closure
  // flag, not a dataset marker, so mock-DOM elements without dataset
  // still set up cleanly.)
  //
  // The confirmed write — and the undo that reverses it. previousMohalla
  // is the profile's mohalla as it stood when the change was picked, so
  // the undo restores exactly that ('' when the profile had none).
  function applyAreaChange(stored, previousMohalla) {
    try {
      const nextState = updateCustomerProfile(getState(), activeCustomerId, { mohalla: stored });
      // Batch23 QC3: receipt snapshot moves only after the ledger
      // write succeeds; on failure the card re-renders the old area.
      if (!commitSaveState(nextState)) { toastSaveFailedRetry(); renderActiveReceiptCard(); return; }
      activeReceipt = { ...activeReceipt, area: stored };
      // Polish 6 (B): the combined split card reads its area from the
      // split receipt, not from the top-level receipt, so sync it too —
      // otherwise the re-render would show the old area on that card.
      if (activeReceipt.splitTender) {
        activeReceipt = { ...activeReceipt, splitTender: { ...activeReceipt.splitTender, area: stored } };
      }
      renderActiveReceiptCard();
      if (typeof onToast === 'function') onToast(t('qc_toast_area_updated', null, { area: stored }), {
        type: 'success',
        title: t('qc_toast_area_updated_title'),
        actionLabel: t('qcpkg_undo'),
        duration: 8000,
        onAction: () => {
          try {
            const restoredState = updateCustomerProfile(getState(), activeCustomerId, { mohalla: previousMohalla });
            if (!commitSaveState(restoredState)) { toastSaveFailedRetry(); renderActiveReceiptCard(); return; }
            const restoredCustomer = restoredState?.customers?.find((c) => c.id === activeCustomerId) ?? null;
            const restoredArea = restoredCustomer?.mohalla || restoredCustomer?.area || 'Unassigned';
            activeReceipt = { ...activeReceipt, area: restoredArea };
            if (activeReceipt.splitTender) {
              activeReceipt = { ...activeReceipt, splitTender: { ...activeReceipt.splitTender, area: restoredArea } };
            }
            renderActiveReceiptCard();
            if (typeof onToast === 'function') onToast(t('qc_toast_area_updated', null, { area: restoredArea }), { type: 'success', title: t('qc_toast_area_updated_title') });
          } catch (err) {
            if (typeof onToast === 'function') onToast(err.message || t('qc_toast_area_update_failed'), { type: 'error' });
            renderActiveReceiptCard();
          }
        },
      });
    } catch (err) {
      if (typeof onToast === 'function') onToast(err.message || t('qc_toast_area_update_failed'), { type: 'error' });
      renderActiveReceiptCard();
    }
  }

  if (receiptCardContainer && !areaSelectWired) {
    areaSelectWired = true;
    receiptCardContainer.addEventListener('change', (event) => {
      const select = event.target?.closest?.('[data-qc-area-select]');
      if (!select || !activeReceipt || !activeCustomerId) return;
      const raw = String(select.value ?? '').trim();
      if (!raw) { renderActiveReceiptCard(); return; }
      const stored = canonicalMohalla(raw)?.stored ?? raw;
      // The select shows the receipt's area: picking it again is a
      // no-op, compared canonically (the receipt may carry 'Sodaa'
      // where the option value is the canonical 'SODAA').
      const currentArea = canonicalMohalla(activeReceipt.area)?.stored ?? String(activeReceipt.area ?? '').trim();
      if (stored === currentArea) { renderActiveReceiptCard(); return; }
      const receiptAtChange = activeReceipt;
      const customer = getState()?.customers?.find((c) => c.id === activeCustomerId) ?? null;
      const previousMohalla = String(customer?.mohalla ?? '');
      const ask = (typeof window !== 'undefined' && typeof window.appConfirm === 'function')
        ? window.appConfirm({ tone: 'warning', title: t('qc_area_confirm_title'), message: t('qc_area_confirm_message', null, { area: stored }), confirmLabel: t('qc_area_confirm_btn') })
        : Promise.resolve(false);
      ask.then((ok) => {
        // A declined (or unavailable) confirm writes nothing and puts
        // the select back on the receipt's area. The operator may have
        // moved on to another receipt while the dialog was open — a
        // stale answer must not rewrite that receipt's area.
        if (!ok || activeReceipt !== receiptAtChange) { renderActiveReceiptCard(); return; }
        applyAreaChange(stored, previousMohalla);
      });
    });
  }

  // LIVE FIX 3: the success card's Mobile Number row edits INLINE —
  // "Add number" / "Change" opens an input + Save / Cancel on the
  // card itself (no jump to the profile edit any more); Save validates
  // with validatePakistanPhone and writes through the canonical
  // updateCustomerProfile + onSaveState path, then re-renders the card
  // so the number shows green. Delegated on the card container like
  // the area select above, so re-renders keep working. The typed value
  // rides in closure state via the delegated input listener, so a
  // re-render mid-edit never loses it.
  if (receiptCardContainer && !addPhoneWired) {
    addPhoneWired = true;
    // QC success card polish (2026-11-29): strict YYYY-MM-DD
    // calendar-date check for the card's date editors (the same UTC
    // round-trip the receipt date formatter uses).
    const isStrictDate = (v) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''))) return false;
      const parsed = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === v;
    };
    receiptCardContainer.addEventListener('input', (event) => {
      if (event.target?.closest?.('[data-qc-phone-input]')) {
        editingPhoneValue = event.target.value ?? '';
      }
      // QC success card polish (2026-11-29): the typed values ride
      // in closure state, exactly like the phone editor above, so a
      // re-render mid-edit never loses them.
      if (event.target?.closest?.('[data-qc-datemethod-date]')) {
        dateMethodDateValue = event.target.value ?? '';
      }
      // Batch26 QC: the TID / override values ride in closure state
      // the same way, so the method-change re-render below (which
      // shows/hides those fields) never loses what was typed.
      if (event.target?.closest?.('[data-qc-datemethod-txn]')) {
        dateMethodTxnValue = event.target.value ?? '';
        // Batch27 QC3: a changed TID is a new reference — any
        // duplicate card/bypass armed for the old one drops.
        dateMethodDupMessage = '';
        dateMethodDupReasonValue = '';
        dateMethodDupBypassKey = '';
      }
      if (event.target?.closest?.('[data-qc-datemethod-dup-reason]')) {
        dateMethodDupReasonValue = event.target.value ?? '';
        const proceedBtn = receiptCardContainer.querySelector?.('[data-qc-datemethod-dup-proceed]');
        if (proceedBtn) proceedBtn.disabled = !String(dateMethodDupReasonValue).trim();
      }
      if (event.target?.closest?.('[data-qc-datemethod-override]')) {
        dateMethodOverrideValue = event.target.value ?? '';
      }
      // Batch28 QC4: the approver value rides in closure state
      // the same way, so the method-change re-render below (which
      // shows/hides that field) never loses what was typed.
      if (event.target?.closest?.('[data-qc-datemethod-approver]')) {
        dateMethodApproverValue = event.target.value ?? '';
      }
      if (event.target?.closest?.('[data-qc-split-date-input]')) {
        splitDateValue = event.target.value ?? '';
      }
      if (event.target?.closest?.('[data-qc-nextdue-input]')) {
        nextDueDateValue = event.target.value ?? '';
      }
      // QC success modal 6 fixes (2026-12-05, item 6): the typed
      // customer name rides in closure state, exactly like the phone
      // editor above, so a re-render mid-edit never loses it.
      if (event.target?.closest?.('[data-qc-customer-name-input]')) {
        customerNameEditValue = event.target.value ?? '';
      }
    });
    receiptCardContainer.addEventListener('change', (event) => {
      if (event.target?.closest?.('[data-qc-datemethod-method]')) {
        dateMethodMethodValue = event.target.value ?? '';
        dateMethodDupMessage = '';
        dateMethodDupReasonValue = '';
        dateMethodDupBypassKey = '';
        // Batch26 QC: picking a digital method reveals the TID /
        // override fields at once (and picking Cash hides them) —
        // the save must never be the first place the operator
        // learns a TID is required. Batch28 QC4: picking a
        // cash-family method on a large receipt reveals the
        // approver field the same way, focused at once.
        if (editingDateMethod) {
          renderActiveReceiptCard();
          const needsApprover = dateMethodMethodValue
            && requiresLargeCashApproval(isCashPaymentMethod(dateMethodMethodValue), Math.round(Number(activeReceipt?.amount) * 100), LARGE_CASH_DEFAULT_THRESHOLD_CENTS);
          focusEditorInput(isDigitalPaymentMethod(dateMethodMethodValue) ? '[data-qc-datemethod-txn]' : needsApprover ? '[data-qc-datemethod-approver]' : '[data-qc-datemethod-method]');
        }
      }
    });
    receiptCardContainer.addEventListener('click', (event) => {
      // QC success modal redesign (2026-12-03, D-copy-helper): the copy
      // buttons (Receipt No. + Mobile Number) copy their data-qc-copy
      // value. This branch runs BEFORE the customerId guard below —
      // the receipt copy works even without a customerId.
      const copyBtn = event.target?.closest?.('[data-qc-copy]');
      if (copyBtn) {
        copyQcSuccessText(copyBtn.getAttribute('data-qc-copy'));
        return;
      }
      if (!activeReceipt?.customerId) return;
      const openBtn = event.target?.closest?.('[data-qc-add-phone], [data-qc-edit-phone]');
      if (openBtn) {
        const customer = getState()?.customers?.find((c) => c.id === activeReceipt.customerId) ?? null;
        editingPhone = true;
        editingPhoneValue = customer ? String(whatsappPhoneFor(customer) || '').trim() : '';
        phoneEditError = '';
        renderActiveReceiptCard();
        focusEditorInput('[data-qc-phone-input]');
        return;
      }
      if (event.target?.closest?.('[data-qc-phone-cancel]')) {
        editingPhone = false;
        editingPhoneValue = '';
        phoneEditError = '';
        renderActiveReceiptCard();
        return;
      }
      if (event.target?.closest?.('[data-qc-phone-save]')) {
        const value = String(editingPhoneValue ?? '').trim();
        if (!value) {
          phoneEditError = qcText('qc_receipt_phone_enter', 'Enter a mobile number to save.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-phone-input]');
          return;
        }
        const check = validatePakistanPhone(value);
        if (!check.valid) {
          // Batch26 QC: the validator's English message never shows
          // in Urdu mode — one mapped line instead.
          phoneEditError = qcPhoneInvalidText(check.message);
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-phone-input]');
          return;
        }
        const customer = getState()?.customers?.find((c) => c.id === activeReceipt.customerId) ?? null;
        const displayed = customer ? whatsappPhoneFor(customer) : (activeReceipt.phone || '');
        const field = receiptPhoneSaveField(customer, displayed);
        // Batch26 QC: a landline/short number must never land in the
        // WhatsApp field (it would aim every draft at a dead wa.me);
        // the primary phone field still accepts a callable landline.
        if (field === 'whatsappPhone' && !qcPhoneWhatsAppUsable(value)) {
          phoneEditError = qcText('qc_phone_whatsapp_required', 'Enter a WhatsApp mobile number (03xx-xxxxxxx) for this field.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-phone-input]');
          return;
        }
        const next = updateCustomerProfile(getState(), activeReceipt.customerId, { [field]: value });
        // Batch23 QC3: editor stays open with the typed number on
        // save-fail — never a success toast for an unsaved write.
        if (!commitSaveState(next)) {
          phoneEditError = t('qc_toast_save_failed_retry');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-phone-input]');
          return;
        }
        editingPhone = false;
        editingPhoneValue = '';
        phoneEditError = '';
        renderActiveReceiptCard();
        onToast(qcText('qc_receipt_phone_saved', 'Mobile number saved to the profile.'), { type: 'success' });
        return;
      }
      // QC success modal 6 fixes (2026-12-05, item 6): the Customer
      // name row edits INLINE — the pencil opens a name input + Save
      // / Cancel on the card itself. Save writes the CUSTOMER RECORD
      // through updateCustomerProfile (the same canonical path as the
      // phone edit; the name is the one field that may never be
      // blanked, and the input caps at the 100-char profile cap) and
      // spread-updates the receipt snapshot (single + split combined),
      // so the card, the WhatsApp draft (rebuilt on every card
      // re-render) and the receipt image (generated fresh per click)
      // all carry the new name — never a card-display-only override.
      // An empty name is refused inline (the draft builder returns
      // null for an empty customerName).
      if (event.target?.closest?.('[data-qc-edit-customer-name]')) {
        editingPhone = false;
        editingDateMethod = false;
        editingNextDue = false;
        editingSplitDate = false;
        editingCustomerName = true;
        customerNameEditValue = String(activeReceipt.customerName ?? '');
        customerNameEditError = '';
        renderActiveReceiptCard();
        focusEditorInput('[data-qc-customer-name-input]');
        return;
      }
      if (event.target?.closest?.('[data-qc-customer-name-cancel]')) {
        editingCustomerName = false;
        customerNameEditValue = '';
        customerNameEditError = '';
        renderActiveReceiptCard();
        return;
      }
      if (event.target?.closest?.('[data-qc-customer-name-save]')) {
        const value = String(customerNameEditValue ?? '').trim();
        if (!value) {
          customerNameEditError = qcText('qc_receipt_name_enter', 'Enter a customer name to save.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-customer-name-input]');
          return;
        }
        try {
          const next = updateCustomerProfile(getState(), activeReceipt.customerId, { name: value });
          if (!commitSaveState(next)) {
            customerNameEditError = t('qc_toast_save_failed_retry');
            renderActiveReceiptCard();
            focusEditorInput('[data-qc-customer-name-input]');
            return;
          }
          activeReceipt = { ...activeReceipt, customerName: value };
          if (activeReceipt.splitTender) {
            activeReceipt = { ...activeReceipt, splitTender: { ...activeReceipt.splitTender, customerName: value } };
          }
          editingCustomerName = false;
          customerNameEditValue = '';
          customerNameEditError = '';
          renderActiveReceiptCard();
          onToast(qcText('qc_receipt_name_updated', 'Customer name updated.'), { type: 'success' });
        } catch (err) {
          customerNameEditError = quickCollectCoreErrorText(err) || qcText('qc_receipt_name_failed', 'Could not update the customer name.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-customer-name-input]');
        }
        return;
      }
      // QC success card polish (2026-11-29): the Date & Method row
      // edits INLINE — "Change" opens a date input + method select
      // on the card itself. Save rewrites the STORED payment through
      // correctPayment (the same guards as the history correction
      // form: voided is frozen, a shop-settled receipt cannot change
      // channel, the date cannot be in the future, a same-day
      // correction note blocks a date change until cleared) — never
      // a card-display-only override, so the card, the registers and
      // the balance reply keep agreeing. Date and method are the only
      // fields that CHANGE; the stored amount rides along verbatim —
      // correctPayment carries discount/kind/prepay/etc. over but
      // NOT amount, so a {date, method}-only call fails validation
      // ("Amount must be greater than zero") — the amount itself is
      // never edited here. The snapshot is spread-updated like the
      // Area row's, so the card and the WhatsApp/share draft stay fresh.
      if (event.target?.closest?.('[data-qc-edit-datemethod]')) {
        editingPhone = false;
        editingNextDue = false;
        editingSplitDate = false;
        editingDateMethod = true;
        dateMethodDateValue = String(activeReceipt.date ?? '');
        dateMethodMethodValue = String(activeReceipt.method ?? '');
        // Batch26 QC: prefill the stored TID / override so a digital
        // receipt's editor shows exactly what will save; a Cash
        // receipt starts blank and must name one to go digital.
        dateMethodTxnValue = String(activeReceipt.transactionId ?? '');
        dateMethodOverrideValue = String(activeReceipt.referenceOverrideReason ?? '');
        // Batch28 QC4: prefill the stored approver (live record
        // first, receipt stamp as fallback) so a large-cash
        // receipt's editor shows exactly what will save; a digital
        // receipt starts blank and must name one to go Cash.
        const storedPayment = getState()?.customers?.find((c) => c.id === activeReceipt.customerId)?.bills?.find((b) => b.month === activeReceipt.month)?.payments?.find((pay) => pay.id === activeReceipt.paymentId) ?? null;
        dateMethodApproverValue = String(storedPayment?.largeCashApproval?.by ?? activeReceipt.largeCashApproval?.by ?? '');
        dateMethodError = '';
        dateMethodDupMessage = '';
        dateMethodDupReasonValue = '';
        dateMethodDupBypassKey = '';
        renderActiveReceiptCard();
        focusEditorInput('[data-qc-datemethod-date]');
        return;
      }
      if (event.target?.closest?.('[data-qc-datemethod-cancel]')) {
        editingDateMethod = false;
        dateMethodDateValue = '';
        dateMethodMethodValue = '';
        dateMethodTxnValue = '';
        dateMethodOverrideValue = '';
        dateMethodApproverValue = '';
        dateMethodError = '';
        dateMethodDupMessage = '';
        dateMethodDupReasonValue = '';
        dateMethodDupBypassKey = '';
        renderActiveReceiptCard();
        return;
      }
      // Batch27 QC3: the duplicate card's own Cancel drops the card
      // and the bypass; the editor stays open on the TID field.
      if (event.target?.closest?.('[data-qc-datemethod-dup-cancel]')) {
        dateMethodDupMessage = '';
        dateMethodDupReasonValue = '';
        dateMethodDupBypassKey = '';
        renderActiveReceiptCard();
        focusEditorInput('[data-qc-datemethod-txn]');
        return;
      }
      // Batch27 QC3: Save anyway arms the bypass for THIS payment
      // (customer + TID + amount + method) and records the reason
      // as the reference override, exactly like the submit card,
      // then re-runs the editor save.
      if (event.target?.closest?.('[data-qc-datemethod-dup-proceed]')) {
        const dupReason = String(dateMethodDupReasonValue ?? '').trim();
        if (!dupReason) {
          focusEditorInput('[data-qc-datemethod-dup-reason]');
          return;
        }
        const liveAmount = getState()?.customers?.find((c) => c.id === activeReceipt.customerId)?.bills?.find((b) => b.month === activeReceipt.month)?.payments?.find((pay) => pay.id === activeReceipt.paymentId)?.amount;
        dateMethodDupBypassKey = duplicateTidBypassKey(activeReceipt.customerId, String(dateMethodTxnValue ?? '').trim(), liveAmount, String(dateMethodMethodValue ?? '').trim());
        const typedOverride = String(dateMethodOverrideValue ?? '').trim();
        dateMethodOverrideValue = dupReason + (typedOverride ? ` · ${typedOverride}` : '');
        dateMethodDupMessage = '';
        dateMethodDupReasonValue = '';
        renderActiveReceiptCard();
        receiptCardContainer.querySelector?.('[data-qc-datemethod-save]')?.click?.();
        return;
      }
      if (event.target?.closest?.('[data-qc-datemethod-save]')) {
        const date = String(dateMethodDateValue ?? '').trim();
        const method = String(dateMethodMethodValue ?? '').trim();
        if (!isStrictDate(date)) {
          dateMethodError = qcText('qc_receipt_date_invalid', 'Enter a valid payment date.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-datemethod-date]');
          return;
        }
        const storedMethod = String(activeReceipt.method ?? '');
        if (!method || (!PAYMENT_METHODS.includes(method) && method !== storedMethod)) {
          dateMethodError = qcText('qc_err_method_invalid', 'Choose a valid payment method.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-datemethod-method]');
          return;
        }
        // Batch26+27 QC: a digital method faces the fresh-recording
        // TID rule on EVERY editor save — same-method included, so
        // a legacy TID-less digital record edited only for its date
        // asks inline for the TID (or an override reason) instead
        // of saving TID-less or trapping the operator. Cash-to-
        // digital is the same rule. Moving to Cash keeps the old
        // stamp on the record as arrival history (SISP-156); the
        // card labels it "Previous".
        const txnValue = String(dateMethodTxnValue ?? '').trim();
        const overrideValue = String(dateMethodOverrideValue ?? '').trim();
        const approverValue = String(dateMethodApproverValue ?? '').trim();
        const livePayment = getState()?.customers?.find((c) => c.id === activeReceipt.customerId)?.bills?.find((b) => b.month === activeReceipt.month)?.payments?.find((pay) => pay.id === activeReceipt.paymentId) ?? null;
        // Batch27 QC3: duplicate TID guard, own payment excluded —
        // the submit card's rule inside the editor: confirm card +
        // reason bypass, armed for this payment only.
        const duplicate = receiptEditorDuplicateTid(getState(), txnValue, activeReceipt.paymentId);
        const duplicateBypassed = !!dateMethodDupBypassKey
          && dateMethodDupBypassKey === duplicateTidBypassKey(activeReceipt.customerId, txnValue, livePayment?.amount, method);
        // Batch28 QC4: a cash-family method over the threshold
        // faces the fresh-recording approver rule on EVERY editor
        // save — same-method included, so a legacy approver-less
        // large Cash record edited only for its date asks inline
        // instead of saving approver-less. The amount is the LIVE
        // stored figure, never the card snapshot alone.
        const guard = receiptEditorSaveGuard({ method, amount: livePayment?.amount, approver: approverValue, thresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS, transactionId: txnValue, overrideReason: overrideValue, duplicate, duplicateBypassed });
        if (guard === 'large-cash') {
          dateMethodError = qcText('qc_receipt_large_cash_approver_required', "Enter the approver's name for this large cash payment before saving.");
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-datemethod-approver]');
          return;
        }
        if (guard === 'tid-required') {
          dateMethodError = qcText('qc_receipt_tid_required', 'Enter the Transaction ID (or an override reason) for this digital method before saving.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-datemethod-txn]');
          return;
        }
        if (guard === 'duplicate') {
          const dupDate = duplicate.date || duplicate.paymentDate || qcText('qc_dup_date_fallback', 'recently');
          const dupMonth = duplicate.month || duplicate.billMonth || qcText('qc_dup_month_fallback', 'unknown');
          const dupAmt = Number(duplicate.amount || 0).toLocaleString('en-PK');
          dateMethodError = '';
          dateMethodDupMessage = qcText('qc_err_duplicate_tid', 'Transaction ID "{txn}" was already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}).', { txn: txnValue, date: dupDate, name: duplicate.customerName || qcText('qc_dup_name_fallback', 'customer'), number: duplicate.customerNumber || '?', month: dupMonth, amount: dupAmt });
          dateMethodDupReasonValue = '';
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-datemethod-dup-reason]');
          return;
        }
        try {
          const digitalFields = isDigitalPaymentMethod(method)
            ? { transactionId: txnValue, reference: txnValue, referenceOverrideReason: overrideValue }
            : {};
          // Batch28 QC4: the approver + threshold thread into the
          // correction exactly as a fresh recording hands them to
          // core — but ONLY while the picked method actually needs
          // approval. Any other save omits both, so correctPayment
          // carries a stored approval over verbatim as before
          // (moving to digital keeps it as arrival history).
          const needsApproval = requiresLargeCashApproval(isCashPaymentMethod(method), Math.round(Number(livePayment?.amount) * 100), LARGE_CASH_DEFAULT_THRESHOLD_CENTS);
          const largeCashFields = needsApproval
            ? { largeCashApproval: approverValue, largeCashThresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS }
            : {};
          const corrected = correctPayment(getState(), activeReceipt.customerId, activeReceipt.month, activeReceipt.paymentId, { date, method, amount: livePayment?.amount, ...digitalFields, ...largeCashFields }, undefined, { strictDigitalReference: isDigitalPaymentMethod(method) });
          if (!commitSaveState(corrected)) {
            dateMethodError = t('qc_toast_save_failed_retry');
            renderActiveReceiptCard();
            focusEditorInput('[data-qc-datemethod-date]');
            return;
          }
          activeReceipt = isDigitalPaymentMethod(method)
            ? { ...activeReceipt, date, method, transactionId: txnValue, referenceOverrideReason: overrideValue }
            : { ...activeReceipt, date, method, ...(needsApproval ? { largeCashApproval: { by: approverValue } } : {}) };
          editingDateMethod = false;
          dateMethodDateValue = '';
          dateMethodMethodValue = '';
          dateMethodTxnValue = '';
          dateMethodOverrideValue = '';
          dateMethodApproverValue = '';
          dateMethodError = '';
          dateMethodDupMessage = '';
          dateMethodDupReasonValue = '';
          dateMethodDupBypassKey = '';
          renderActiveReceiptCard();
          onToast(qcText('qc_receipt_datemethod_updated', 'Payment date and method updated.'), { type: 'success' });
        } catch (err) {
          dateMethodError = quickCollectCoreErrorText(err) || qcText('qc_receipt_datemethod_failed', 'Could not update the payment date and method.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-datemethod-date]');
        }
        return;
      }
      // QC success card polish (2026-11-29): the Next due date row
      // edits INLINE too — "Change" opens a date input on the card.
      // Save writes a customer-level override (strict date, strictly
      // after today) through updateCustomerProfile; the shared
      // fallback chain consults it first, so the card and the balance
      // reply agree. "Reset to auto" clears the override. The
      // override is one cycle only: it clears on the customer's next
      // payment (addPayment) and lapses at load once its date passes.
      if (event.target?.closest?.('[data-qc-edit-nextdue]')) {
        editingPhone = false;
        editingDateMethod = false;
        editingSplitDate = false;
        editingNextDue = true;
        nextDueDateValue = lastNextDueDate ?? '';
        nextDueError = '';
        renderActiveReceiptCard();
        focusEditorInput('[data-qc-nextdue-input]');
        return;
      }
      if (event.target?.closest?.('[data-qc-nextdue-cancel]')) {
        editingNextDue = false;
        nextDueDateValue = '';
        nextDueError = '';
        renderActiveReceiptCard();
        return;
      }
      if (event.target?.closest?.('[data-qc-nextdue-reset]')) {
        try {
          const cleared = updateCustomerProfile(getState(), activeReceipt.customerId, { nextDueDateOverride: '' });
          if (!commitSaveState(cleared)) {
            nextDueError = t('qc_toast_save_failed_retry');
            renderActiveReceiptCard();
            return;
          }
          editingNextDue = false;
          nextDueDateValue = '';
          nextDueError = '';
          renderActiveReceiptCard();
          onToast(qcText('qc_receipt_nextdue_reset', 'Next due date reset to automatic.'), { type: 'success' });
        } catch (err) {
          nextDueError = quickCollectCoreErrorText(err) || qcText('qc_receipt_nextdue_reset_failed', 'Could not reset the next due date.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-nextdue-input]');
        }
        return;
      }
      if (event.target?.closest?.('[data-qc-nextdue-save]')) {
        const value = String(nextDueDateValue ?? '').trim();
        if (!isStrictDate(value)) {
          nextDueError = qcText('qc_receipt_date_enter', 'Enter a valid date.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-nextdue-input]');
          return;
        }
        if (value <= getPakistanLocalDate()) {
          nextDueError = qcText('qc_receipt_nextdue_future', 'Choose a date after today.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-nextdue-input]');
          return;
        }
        try {
          const saved = updateCustomerProfile(getState(), activeReceipt.customerId, { nextDueDateOverride: value });
          if (!commitSaveState(saved)) {
            nextDueError = t('qc_toast_save_failed_retry');
            renderActiveReceiptCard();
            focusEditorInput('[data-qc-nextdue-input]');
            return;
          }
          editingNextDue = false;
          nextDueDateValue = '';
          nextDueError = '';
          renderActiveReceiptCard();
          onToast(qcText('qc_receipt_nextdue_updated', 'Next due date updated.'), { type: 'success' });
        } catch (err) {
          nextDueError = quickCollectCoreErrorText(err) || qcText('qc_receipt_nextdue_failed', 'Could not update the next due date.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-nextdue-input]');
        }
        return;
      }
      // QC success card polish (2026-11-29): the split card's Date
      // row edits INLINE as well — date-only (the split has no single
      // method). Save applies correctPayment per leg, with the same
      // guards per leg; the first error surfaces inline. A voided leg
      // is frozen history and is skipped, never rewritten — when every
      // leg is voided there is nothing to change.
      if (event.target?.closest?.('[data-qc-edit-split-date]')) {
        editingPhone = false;
        editingDateMethod = false;
        editingNextDue = false;
        editingSplitDate = true;
        splitDateValue = String(activeReceipt.splitTender?.date ?? '');
        splitDateError = '';
        renderActiveReceiptCard();
        focusEditorInput('[data-qc-split-date-input]');
        return;
      }
      if (event.target?.closest?.('[data-qc-split-date-cancel]')) {
        editingSplitDate = false;
        splitDateValue = '';
        splitDateError = '';
        renderActiveReceiptCard();
        return;
      }
      if (event.target?.closest?.('[data-qc-split-date-save]')) {
        const date = String(splitDateValue ?? '').trim();
        if (!isStrictDate(date)) {
          splitDateError = qcText('qc_receipt_date_invalid', 'Enter a valid payment date.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-split-date-input]');
          return;
        }
        const combined = activeReceipt.splitTender;
        const legs = Array.isArray(combined?.legs) ? combined.legs : [];
        const liveCustomer = getState()?.customers?.find((c) => c.id === activeReceipt.customerId) ?? null;
        let threaded = getState();
        const correctedIds = new Set();
        let firstError = null;
        for (const leg of legs) {
          const legMonth = leg.month ?? combined.month ?? activeReceipt.month;
          const stored = liveCustomer?.bills?.find((b) => b.month === legMonth)?.payments?.find((p) => p.id === leg.paymentId) ?? null;
          if (isVoidedPayment(stored)) continue;
          try {
            // The stored amount AND method ride along verbatim
            // (correctPayment carries neither over — a {date}-only
            // call fails validation; see the single-card save).
            threaded = correctPayment(threaded, activeReceipt.customerId, legMonth, leg.paymentId, { date, method: leg.method, amount: stored?.amount });
            correctedIds.add(leg.paymentId);
          } catch (err) {
            firstError = err;
            break;
          }
        }
        if (correctedIds.size === 0) {
          splitDateError = quickCollectCoreErrorText(firstError) || (legs.length ? qcText('qc_receipt_split_voided', 'Cannot correct a voided payment. Voided receipts are kept as history.') : qcText('qc_receipt_split_no_legs', 'No split legs to update.'));
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-split-date-input]');
          return;
        }
        if (!commitSaveState(threaded)) {
          splitDateError = t('qc_toast_save_failed_retry');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-split-date-input]');
          return;
        }
        const nextCombined = { ...combined, date, legs: legs.map((leg) => (correctedIds.has(leg.paymentId) ? { ...leg, date } : leg)) };
        activeReceipt = { ...(correctedIds.has(activeReceipt.paymentId) ? { ...activeReceipt, date } : activeReceipt), splitTender: nextCombined };
        if (firstError) {
          splitDateError = quickCollectCoreErrorText(firstError) || qcText('qc_receipt_split_partial_failed', 'Could not update every leg.');
          renderActiveReceiptCard();
          focusEditorInput('[data-qc-split-date-input]');
          return;
        }
        editingSplitDate = false;
        splitDateValue = '';
        splitDateError = '';
        renderActiveReceiptCard();
        onToast(qcText('qc_receipt_split_date_updated', 'Split payment date updated.'), { type: 'success' });
      }
    });
  }

  // QC success modal redesign (2026-12-03, D-25): the (i) popover
  // opens on the success step only: its button-level listener runs at
  // target phase, before the document-level help-guide delegation, so
  // stopPropagation() there keeps the shared help dialog from opening;
  // on every other step the click bubbles through and the shared
  // dialog opens as before. The popover closes on any outside tap (a
  // document-level bubble listener, removed on close). The Urdu copy
  // button (item 18) left with the message itself
  // (receipt-instructions move, 2026-12-05).
  const helpPopover = document.getElementById('qcSuccessHelpPopover');
  const helpInfoBtn = modal.querySelector('.help-info-btn');
  if (helpInfoBtn && helpPopover && !helpPopoverWired) {
    helpPopoverWired = true;
    let popoverOutsideCloser = null;
    const closeHelpPopover = () => {
      helpPopover.hidden = true;
      if (popoverOutsideCloser && typeof document.removeEventListener === 'function') {
        document.removeEventListener('click', popoverOutsideCloser);
        popoverOutsideCloser = null;
      }
    };
    helpInfoBtn.addEventListener('click', (event) => {
      if (!modal.classList?.contains?.('qc-success-open')) return;
      event.stopPropagation();
      if (!helpPopover.hidden) { closeHelpPopover(); return; }
      helpPopover.innerHTML = `<strong>${escapeHtml(t('help_collect_payment_title'))}</strong><br>${escapeHtml(t('qc_success_help_summary'))}`;
      helpPopover.hidden = false;
      popoverOutsideCloser = (docEvent) => {
        if (docEvent.target?.closest?.('#qcSuccessHelpPopover') || docEvent.target?.closest?.('.help-info-btn')) return;
        closeHelpPopover();
      };
      if (typeof document.addEventListener === 'function') document.addEventListener('click', popoverOutsideCloser);
    });
  }

  // Batch23 QC3: a save-failed undo hands the offer back — context,
  // button and a fresh window — so the operator can retry once
  // storage is freed, instead of a false "undone" with the payment
  // (and reopened tickets) stranded half-applied.
  function restoreUndoOffer(context) {
    activeUndoContext = context;
    if (undoBtn) {
      undoBtn.hidden = false;
      undoBtn.disabled = false;
    }
    if (undoTimeoutId) clearTimeout(undoTimeoutId);
    undoTimeoutId = setTimeout(() => {
      undoTimeoutId = null;
      activeUndoContext = null;
      stopUndoCountdown();
      if (undoBtn) undoBtn.hidden = true;
      if (reversalUndoNote) reversalUndoNote.hidden = true;
    }, UNDO_WINDOW_MS);
    startUndoCountdown();
  }

  function executeUndo() {
    if (!activeUndoContext) return;
    const undoContextSnapshot = activeUndoContext;
    const { customerId, month, paymentId, amount, customerName, ticketCharges, addonCharges, splitLegs: undoSplitLegs } = activeUndoContext;
    activeUndoContext = null;
    if (undoTimeoutId) {
      clearTimeout(undoTimeoutId);
      undoTimeoutId = null;
    }
    stopUndoCountdown();
    if (undoBtn) undoBtn.hidden = true;
    // Plan 435: the payment is being deleted, not reversed — clear
    // the sixty-second reversal undo too, so it can never reverse a
    // payment that no longer exists.
    disarmReversalUndo();
    try {
      const state = getState();
      // SISP-126: capture the doomed payment's remainder-waada stamp
      // BEFORE the delete — undoing the collection must also undo the
      // promise it set (or restore the promise it replaced).
      const doomedPayment = state?.customers?.find(c => c.id === customerId)
        ?.bills?.find(b => b.month === month)?.payments?.find(p => p.id === paymentId);
      const undoWaadaStamp = remainderWaadaOf(doomedPayment);
      const undoWaadaPrevious = remainderWaadaPreviousOf(doomedPayment);
      // Sharafat 3: capture the doomed payment's cleared-waada stamp
      // BEFORE the delete too — a full payment auto-clears the
      // customer's promise (SISP-3) and stamps it on the payment
      // (SISP-34); undoing the collection must put that promise
      // back, exactly as voiding the payment does.
      const undoClearedWaada = clearedWaadaOf(doomedPayment);
      // Polish #11: the package-rollback stamp this payment's follow
      // left on it — captured here for the same reason, before the
      // delete takes it.
      const undoPackageRollback = autoPackageRollbackOf(doomedPayment);
      // SISP-121: undoing a split collection removes BOTH legs, newest
      // first, each with its own SISP-43 ticket-charge reopen — exactly
      // reversing the order they were recorded in.
      const splitLegs = Array.isArray(undoSplitLegs) ? undoSplitLegs : null;
      if (splitLegs && splitLegs.length > 0) {
        let workingTickets = loadTickets();
        let workingState = state;
        // Sharafat 3: a split that fully paid also auto-clears the
        // promise — the stamp rides the leg that completed the
        // payment. Capture it BEFORE either leg is deleted.
        const splitClearedWaada = splitLegs
          .map((leg) => clearedWaadaOf(state?.customers?.find((c) => c.id === customerId)
            ?.bills?.find((b) => b.month === month)?.payments?.find((p) => p.id === leg.paymentId)))
          .find((stamp) => stamp !== null) ?? null;
        // Batch21 QC2: the waiver leg and the package-follow stamp,
        // captured BEFORE either leg is deleted — the single undo
        // restores both; the split undo restored neither, so a
        // split+waiver undo was refused by core (fee left waived
        // with no payment behind it) and a package follow stayed.
        const splitLegPayment = (leg) => state?.customers?.find((c) => c.id === customerId)
          ?.bills?.find((b) => b.month === month)?.payments?.find((p) => p.id === leg.paymentId);
        const splitWaiverPayment = splitLegs.map(splitLegPayment)
          .find((p) => lateFeeWaiverOf(p)) ?? null;
        const splitPackageRollback = splitLegs.map((leg) => autoPackageRollbackOf(splitLegPayment(leg)))
          .find((stamp) => stamp) ?? null;
        for (const leg of [...splitLegs].reverse()) {
          const legLines = Array.isArray(leg.ticketCharges) ? leg.ticketCharges : [];
          // Sharafat 4: same for boost charges — they live on the
          // customer in the working state, so they reopen there
          // before the delete, mirroring the single-payment undo
          // below (core refuses to delete a boost-settling payment
          // otherwise, exactly as it refuses a ticket-settling one).
          const legAddonLines = Array.isArray(leg.addonCharges) ? leg.addonCharges : [];
          if (legLines.length > 0) {
            const reverted = unsettleTicketChargesForPayment(workingTickets, { id: leg.paymentId, ticketCharges: legLines });
            workingTickets = reverted.tickets;
          }
          if (legAddonLines.length > 0) {
            const cust = workingState.customers.find((c) => c.id === customerId);
            if (cust) {
              const { customer: reopenedCustomer } = unsettleAddonChargesForPayment(cust, { id: leg.paymentId, addonCharges: legAddonLines });
              workingState = { ...workingState, customers: workingState.customers.map((c) => (c.id === customerId ? reopenedCustomer : c)) };
            }
          }
          // Batch21 QC2: the waiver fee restores on the working
          // state before its leg is deleted, with the reverted
          // flag core demands — exactly the single undo's order.
          const legHasWaiver = !!splitWaiverPayment && splitWaiverPayment.id === leg.paymentId;
          if (legHasWaiver) {
            workingState = restoreWaivedLateFee(workingState, customerId, splitWaiverPayment, { note: 'Late fee restored (payment undone)' }).state;
          }
          if (legLines.length > 0 || legAddonLines.length > 0 || legHasWaiver) {
            workingState = deletePayment(workingState, customerId, month, leg.paymentId, new Date(), {
              ...(legLines.length > 0 ? { ticketChargesReverted: true } : {}),
              ...(legAddonLines.length > 0 ? { addonChargesReverted: true } : {}),
              ...(legHasWaiver ? { lateFeeWaiverReverted: true } : {})
            });
          } else {
            workingState = deletePayment(workingState, customerId, month, leg.paymentId);
          }
        }
        // Batch23 QC3: reopened tickets persist only AFTER the
        // ledger write below succeeds — saving them first stranded
        // reopened charges against a payment that still stood.
        // Batch19 QC3: the remainder waada the split stamped on its
        // last leg is undone with the split — restore the promise
        // it replaced, or clear it — but only while the live
        // promise is still exactly that waada (a newer promise is
        // never clobbered). Same rule as the single-payment undo
        // below; before this the remainder waada stayed live at the
        // split's (now wrong) amount after Undo.
        const splitRemainderWaada = splitLegs
          .map((leg) => {
            const legPayment = state?.customers?.find((c) => c.id === customerId)
              ?.bills?.find((b) => b.month === month)?.payments?.find((p) => p.id === leg.paymentId);
            const stamp = remainderWaadaOf(legPayment);
            return stamp ? { stamp, previous: remainderWaadaPreviousOf(legPayment) } : null;
          })
          .find((entry) => entry !== null) ?? null;
        if (splitRemainderWaada) {
          const custAfterSplit = workingState.customers.find((c) => c.id === customerId);
          if (custAfterSplit && isRemainderWaadaCurrent(custAfterSplit, splitRemainderWaada.stamp)) {
            const restored = splitRemainderWaada.previous
              ? setCustomerWaada(custAfterSplit, splitRemainderWaada.previous)
              : clearCustomerWaada(custAfterSplit);
            workingState = { ...workingState, customers: workingState.customers.map((c) => (c.id === customerId ? restored : c)) };
          }
        }
        // Sharafat 3: both legs are gone — put the cleared promise
        // back, only while no newer promise exists (a promise set
        // after the split is never clobbered).
        if (splitClearedWaada) {
          const custAfterSplit = workingState.customers.find((c) => c.id === customerId);
          const restoredSplit = custAfterSplit ? restoreClearedWaada(custAfterSplit, splitClearedWaada) : null;
          if (restoredSplit) {
            workingState = { ...workingState, customers: workingState.customers.map((c) => (c.id === customerId ? restoredSplit : c)) };
          }
        }
        // Batch21 QC2: roll back the package follow the split
        // caused — only while the live package is still exactly
        // the follow's result (the single undo's rule).
        if (splitPackageRollback) {
          const custAfterSplit = workingState.customers.find((c) => c.id === customerId);
          if (custAfterSplit) {
            const restored = rollbackAutoPackage(custAfterSplit, splitPackageRollback);
            if (restored) workingState = { ...workingState, customers: workingState.customers.map((c) => (c.id === customerId ? restored : c)) };
          }
        }
        if (!commitSaveState(workingState)) {
          toastSaveFailedRetry();
          restoreUndoOffer(undoContextSnapshot);
          return;
        }
        saveTickets(workingTickets);
        // Receipt screenshot history (D5 cascade): both legs are gone,
        // so their saved images drop with them.
        if (typeof onPaymentRemoved === 'function') {
          for (const leg of splitLegs) if (leg?.paymentId) onPaymentRemoved(leg.paymentId);
        }
        updateCounts();
        renderList();
        showStep('pick');
        if (typeof onToast === 'function') {
          onToast(t('qundo_undone', null, { amount: 'PKR ' + amount.toLocaleString(), name: customerName }), { type: 'success', title: t('qundo_undone_title') });
        }
        return;
      }
      // SISP-43: an undone collection reopens the ticket charges it
      // settled, first — only then may the payment itself be deleted
      // (core refuses to delete a charge-settling payment otherwise).
      const settledLines = Array.isArray(ticketCharges) ? ticketCharges : [];
      // SISP-101: an undone waiver collection first restores the late
      // fee from the payment's reversal stamp — only then may the
      // payment be deleted (core refuses to delete a waiver payment
      // otherwise), so the fee can never stay waived with no payment
      // behind it. Both restorations compose on the same working
      // state; nothing persists unless the delete itself succeeds.
      const undoPayment = state.customers.find(c => c.id === customerId)
        ?.bills.find(b => b.month === month)
        ?.payments.find(p => p.id === paymentId);
      const hasWaiver = !!lateFeeWaiverOf(undoPayment);
      let workingState = hasWaiver
        ? restoreWaivedLateFee(state, customerId, undoPayment, { note: 'Late fee restored (payment undone)' }).state
        : state;
      // SISP-106: the same for boost charges — they live on the
      // customer in state, so they reopen in the working state before
      // the delete, under the same guard contract.
      const settledAddonLines = Array.isArray(addonCharges) ? addonCharges : [];
      let nextState;
      // Batch23 QC3: reopened tickets are HELD, not saved, until
      // the ledger delete below commits.
      let revertedTicketsHeld = null;
      if (settledLines.length > 0 || settledAddonLines.length > 0) {
        if (settledLines.length > 0) {
          const { tickets: revertedTickets } = unsettleTicketChargesForPayment(loadTickets(), { id: paymentId, ticketCharges: settledLines });
          revertedTicketsHeld = revertedTickets;
        }
        if (settledAddonLines.length > 0) {
          const cust = workingState.customers.find(c => c.id === customerId);
          if (cust) {
            const { customer: reopenedCustomer } = unsettleAddonChargesForPayment(cust, { id: paymentId, addonCharges: settledAddonLines });
            workingState = { ...workingState, customers: workingState.customers.map(c => (c.id === customerId ? reopenedCustomer : c)) };
          }
        }
        nextState = deletePayment(workingState, customerId, month, paymentId, new Date(), {
          ...(settledLines.length > 0 ? { ticketChargesReverted: true } : {}),
          ...(settledAddonLines.length > 0 ? { addonChargesReverted: true } : {}),
          ...(hasWaiver ? { lateFeeWaiverReverted: true } : {})
        });
      } else if (hasWaiver) {
        nextState = deletePayment(workingState, customerId, month, paymentId, new Date(), { lateFeeWaiverReverted: true });
      } else {
        nextState = deletePayment(state, customerId, month, paymentId);
      }
      // SISP-126: if the customer's live promise is still exactly this
      // payment's remainder waada, undo it too — restore the promise the
      // waada replaced when the stamp kept one, otherwise clear it. A
      // promise changed since (a newer waada) is never clobbered.
      if (undoWaadaStamp) {
        const custAfter = nextState.customers.find(c => c.id === customerId);
        if (custAfter && isRemainderWaadaCurrent(custAfter, undoWaadaStamp)) {
          const restored = undoWaadaPrevious
            ? setCustomerWaada(custAfter, undoWaadaPrevious)
            : clearCustomerWaada(custAfter);
          nextState = { ...nextState, customers: nextState.customers.map(c => c.id === customerId ? restored : c) };
        }
      }
      // Sharafat 3: if this payment cleared the customer's promise
      // when it was recorded (SISP-3), undoing it puts that promise
      // back — exactly as voiding the payment does, and only while
      // no newer promise exists (restoreClearedWaada refuses when
      // the customer already carries one, so a promise set after
      // the payment is never clobbered).
      if (undoClearedWaada) {
        const custAfter = nextState.customers.find(c => c.id === customerId);
        const restored = custAfter ? restoreClearedWaada(custAfter, undoClearedWaada) : null;
        if (restored) nextState = { ...nextState, customers: nextState.customers.map(c => c.id === customerId ? restored : c) };
      }
      // Polish #11: roll back the package follow this payment caused —
      // only while the live package is still exactly the follow's
      // result, so a newer package change is never clobbered.
      if (undoPackageRollback) {
        const custAfter = nextState.customers.find(c => c.id === customerId);
        if (custAfter) {
          const restored = rollbackAutoPackage(custAfter, undoPackageRollback);
          if (restored) nextState = { ...nextState, customers: nextState.customers.map(c => (c.id === customerId ? restored : c)) };
        }
      }
      if (!commitSaveState(nextState)) {
        toastSaveFailedRetry();
        restoreUndoOffer(undoContextSnapshot);
        return;
      }
      if (revertedTicketsHeld) saveTickets(revertedTicketsHeld);
      // Receipt screenshot history (D5 cascade): the undone payment's
      // saved image drops with it (a pending save is cancelled).
      if (typeof onPaymentRemoved === 'function') onPaymentRemoved(paymentId);
      updateCounts();
      renderList();
      showStep('pick');
      if (typeof onToast === 'function') {
        onToast(t('qundo_undone', null, { amount: 'PKR ' + amount.toLocaleString(), name: customerName }), { type: 'success', title: t('qundo_undone_title') });
      }
    } catch (err) {
      if (typeof onToast === 'function') {
        onToast(t('qundo_failed', null, { error: err.message }), { type: 'error' });
      }
    }
  }

  undoBtn?.addEventListener('click', () => {
    executeUndo();
  });

  // Plan 435: the sixty-second reversal undo. Records a normal
  // negative entry linked to the original through the reversal
  // link — the original stays visible with its reversal, the pair
  // nets to zero, and nothing is deleted. Refused once the window
  // has passed; returns to the entry form for the same customer
  // so the correct amount can be entered straight away.
  function executeReversalUndo() {
    const ctx = activeReversalUndo;
    if (!ctx) return;
    disarmReversalUndo();
    // The payment is being reversed, not deleted: clear the
    // five-second delete-undo too, so it can never delete a
    // payment that already has a reversal.
    if (undoTimeoutId) {
      clearTimeout(undoTimeoutId);
      undoTimeoutId = null;
    }
    stopUndoCountdown();
    activeUndoContext = null;
    if (undoBtn) undoBtn.hidden = true;
    try {
      if (!quickCollectReversalUndoAllowed(ctx.savedAtMs, Date.now())) {
        if (typeof onToast === 'function') onToast(t('qc_toast_reversal_window_passed'), { type: 'error' });
        return;
      }
      const state = getState();
      const original = state?.customers?.find((c) => c.id === ctx.customerId)?.bills?.find((b) => b.month === ctx.month)?.payments?.find((p) => p.id === ctx.paymentId) ?? null;
      if (!original) {
        if (typeof onToast === 'function') onToast(t('qc_toast_reversal_original_missing'), { type: 'error' });
        return;
      }
      const fields = quickCollectReversalUndoFields(original, { date: getPakistanLocalDate(), reason: QUICK_COLLECT_REVERSAL_UNDO_REASON });
      if (!fields) {
        if (typeof onToast === 'function') onToast(t('qc_toast_reversal_not_reversible'), { type: 'error' });
        return;
      }
      const nextState = addPayment(state, ctx.customerId, ctx.month, fields, new Date());
      // Batch23 QC3: a failed write is not a reversal — side
      // effects below wait, and the offer re-arms for the rest of
      // its original window so the operator can retry.
      if (!commitSaveState(nextState)) {
        toastSaveFailedRetry();
        if (quickCollectReversalUndoAllowed(ctx.savedAtMs, Date.now())) {
          activeReversalUndo = ctx;
          if (reversalUndoBtn) {
            reversalUndoBtn.hidden = false;
            reversalUndoBtn.disabled = false;
          }
          const remainingMs = Math.max(0, QUICK_COLLECT_REVERSAL_UNDO_WINDOW_MS - (Date.now() - ctx.savedAtMs));
          reversalUndoTimeoutId = setTimeout(() => { disarmReversalUndo(); }, remainingMs);
          startReversalUndoCountdown();
        }
        return;
      }
      // Batch 20: the host floating Undo toast for this payment is
      // retired — it must never delete a reversed original. The
      // second-connection step likewise dies with the reversal.
      if (typeof onUndoOfferRetire === 'function') onUndoOfferRetire(ctx.paymentId);
      secondConnectionRecorded = false;
      hideSecondConnectionStep();
      // Receipt screenshot history (D5 cascade): the reversal posts a
      // negative entry while the original stays — the original's saved
      // image still drops, so the pair nets to zero with no image left.
      if (typeof onPaymentRemoved === 'function') onPaymentRemoved(ctx.paymentId);
      updateCounts();
      renderList();
      openCustomerCollectionForm(ctx.customerId);
      if (typeof onToast === 'function') {
        onToast(t('qc_toast_undone_by_reversal', null, { amount: Number(ctx.amount).toLocaleString(), name: ctx.customerName }), { type: 'success', title: t('qundo_undone_title') });
      }
    } catch (err) {
      if (typeof onToast === 'function') {
        onToast(t('qundo_failed', null, { error: err.message }), { type: 'error' });
      }
    }
  }

  reversalUndoBtn?.addEventListener('click', () => {
    executeReversalUndo();
  });

  // Plan 547: the TID pattern (Plans 292/296) as a shared helper —
  // an inline <p role="alert"> under the field, aria-invalid on the
  // field, focus on the field; the toast is only the fallback when
  // the field is missing. The error element is created once and
  // reused; typing in the field clears it. Returns true when the
  // inline error was shown, false when there was no field to show
  // it under. The companion clear hides a stale error once the
  // value is valid again — the amount chips set the field
  // programmatically with no input event (SISP-101), so the typed
  // clear alone would leave a fixed amount's error showing.
  function showQuickCollectFieldError(input, errorId, message) {
    if (!input) return false;
    let err = document.getElementById(errorId);
    if (!err) {
      err = document.createElement('p');
      err.id = errorId;
      err.className = 'qc-field-error';
      err.setAttribute('role', 'alert');
      input.insertAdjacentElement('afterend', err);
      const clear = () => { err.hidden = true; input.removeAttribute('aria-invalid'); };
      input.addEventListener('input', clear);
    }
    err.textContent = message;
    err.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', errorId);
    input.focus();
    return true;
  }
  function clearQuickCollectFieldError(input, errorId) {
    const err = document.getElementById(errorId);
    if (err) err.hidden = true;
    if (input) input.removeAttribute('aria-invalid');
  }

  // Batch26 QC: the no-method refusal — an inline error under the
  // method pills with focus on the first pill (the select itself is
  // hidden behind the pills), EN/UR through qcText. Picking any
  // method (chip, shop chip, or the Other list) clears it.
  function showQuickCollectMethodError() {
    const message = qcText('qc_err_method_required', 'Choose a payment method first.');
    const chipsRow = modal.querySelector('.qc-method-chips');
    if (!chipsRow) {
      if (typeof onToast === 'function') onToast(message, { type: 'error' });
      return;
    }
    let err = document.getElementById('quickCollectMethodError');
    if (!err) {
      err = document.createElement('p');
      err.id = 'quickCollectMethodError';
      err.className = 'qc-field-error';
      err.setAttribute('role', 'alert');
      chipsRow.insertAdjacentElement('afterend', err);
    }
    err.textContent = message;
    err.hidden = false;
    chipsRow.setAttribute('aria-describedby', 'quickCollectMethodError');
    chipsRow.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    (quickMethodChips[0] || chipsRow.querySelector?.('.quick-method-chip'))?.focus();
  }
  function clearQuickCollectMethodError() {
    const err = typeof document !== 'undefined' ? document.getElementById('quickCollectMethodError') : null;
    if (err) err.hidden = true;
  }

  // Form submit
  paymentForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeCustomerId) return;
    // Quick Collect polish (2026-11-17, D2): consume the one-shot
    // direct-save flag up front, so a refused submit can never arm
    // a later Review — the flag is read once, here, and cleared.
    const directSaveRequested = requestDirectSave;
    requestDirectSave = false;

    // Plan 437: double-tap save guard — a second tap for the same
    // payment while a save is in progress is ignored outright, before
    // any guard runs or any figure is read. The buttons disable with
    // the arming and re-enable in the finally below.
    const saveGuardKey = doubleTapSaveGuardKey({
      customerId: activeCustomerId,
      amount: amountInput?.value,
      method: methodSelect?.value,
      month: monthSelect?.value,
      date: dateInput?.value
    });
    if (!doubleTapSaveGuardTryStart(saveGuard, saveGuardKey)) return;
    saveGuardHeldForDialog = false;
    doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, true);
    doubleTapSaveGuardSetDisabled(confirmSaveBtn, true);
    doubleTapSaveGuardSetDisabled(directSaveBtn, true);
    // Batch21 QC3: true once the host has the saved state — a
    // failure after that point must never read "Payment not saved"
    // (the operator would collect/record it again).
    let paymentCommitted = false;
    let singleRecorderSnapshot = null;
    let committedAmount = 0;
    let committedName = '';

    try {
      const state = getState();
      const amountVal = Number(amountInput?.value);
      const dateVal = dateInput?.value || getPakistanLocalDate();
      // SISP-161: month-attribution guard, surfaced in the operator's
      // language before submit — a payment date after today (PKT) is
      // refused. Core validatePayment enforces the identical rule at
      // record time, so Field Mode and every other entry path stay
      // covered even where this pre-check does not run.
      if (isFuturePaymentDate(dateVal, getPakistanLocalDate())) {
        // Plan 547: the future-date refusal gets the TID treatment
        // (Plans 292/296) — an inline error under the date field with
        // focus, not a toast alone; the toast is only the fallback
        // when the field is missing.
        // QC Modal Overhaul 2: the picker hides unless Custom — unhide
        // it before the error focuses it, or the focus (and the inline
        // error under it) lands on a hidden field the operator cannot
        // see. A future date is a custom date, so the picker shows.
        if (dateInput) dateInput.hidden = false;
        const dateMsg = t('bdate_future_error');
        if (!showQuickCollectFieldError(dateInput, 'quickCollectDateError', dateMsg)
          && typeof onToast === 'function') {
          onToast(dateMsg, { type: 'error' });
        }
        return;
      }
      clearQuickCollectFieldError(dateInput, 'quickCollectDateError');
      // Plan 547: an invalid amount is refused the same way — an
      // inline error under the amount field with focus, not a toast
      // alone. The throw in executeQuickCollection stays as the
      // backstop for every other entry path.
      if (!Number.isFinite(amountVal) || amountVal <= 0) {
        const amountMsg = qcText('qc_err_amount_invalid', 'Enter a valid collected amount greater than zero.');
        if (!showQuickCollectFieldError(amountInput, 'quickCollectAmountError', amountMsg)
          && typeof onToast === 'function') {
          onToast(amountMsg, { type: 'error' });
        }
        return;
      }
      if (amountVal > QUICK_COLLECT_AMOUNT_CAP) {
        const capMsg = t('qc_amount_too_large');
        if (!showQuickCollectFieldError(amountInput, 'quickCollectAmountError', capMsg)
          && typeof onToast === 'function') onToast(capMsg, { type: 'error' });
        return;
      }
      clearQuickCollectFieldError(amountInput, 'quickCollectAmountError');
      // Batch19 QC2: the manual next due date the UI promises to
      // save with this payment is validated here, before the
      // confirm summary — a date not after today is an inline
      // error under the date field, never silently dropped at
      // save time. The captured choice rides both save paths.
      const manualNextDue = { manual: !!autoDueManual, value: autoDueDateInput?.value ?? '', today: getPakistanLocalDate() };
      if (manualNextDueDateError(manualNextDue)) {
        const dueMsg = t('qc_auto_due_future_error');
        if (!showQuickCollectFieldError(autoDueDateInput, 'quickCollectAutoDueError', dueMsg)
          && typeof onToast === 'function') onToast(dueMsg, { type: 'error' });
        return;
      }
      clearQuickCollectFieldError(autoDueDateInput, 'quickCollectAutoDueError');
      // Batch26 QC: no method chosen refuses here, inline under the
      // pills with focus — it never silently records Cash. A
      // remembered method pre-selects and passes exactly as before.
      const methodVal = String(methodSelect?.value || '').trim();
      if (!methodVal) {
        showQuickCollectMethodError();
        return;
      }
      clearQuickCollectMethodError();
      const monthVal = monthSelect?.value || activeDefaults.targetMonth;
      const paidByVal = paidByInput?.value || '';
      // Plan 379: the collection note value, read beside the payer
      // name — empty reads as no note, exactly like the payer field.
      // Quick Collect polish (2026-11-17, D13): the place/mohalla
      // reads are gone with their fields — entry-time place/mohalla
      // recording goes; the profile twin still carries them.
      const collectedByVal = collectedByInput?.value || '';
      // Plan 389: the Urdu-script note value, read beside the payer
      // name — empty reads as no note, exactly like the payer field.
      const urduNoteVal = urduNoteInput?.value || '';
      // Plan 398: the category tag value, read beside the payer
      // name — the kind of transaction in plain words; empty reads
      // as no tag (the payment reads as 'other'), exactly like the
      // payer field.
      const categoryTagVal = categoryTagSelect?.value || '';
      // Plan 399: the picked promise id, read beside the category
      // tag — the promise this payment fulfils. Empty reads as no
      // link, exactly like the payer field.
      const promiseLinkVal = promiseLinkSelect?.value || '';
      // Plan 393: the cross-payment note values, read beside the payer
      // name — a picked payer customer, a typed payer name, and the
      // relationship in plain words. The typed name wins; else the
      // picked payer customer's name is used. A note with no payer
      // name is no note at all, even when a relationship was typed.
      // QC month-note: the note records only while another payer is
      // picked — the name and relationship fields hide under 'Account
      // holder paid', so a stale typed name left in a hidden field
      // must never record a cross-payment on its own.
      const crossPayerIdVal = crossPayerSelect?.value || '';
      const crossPayerNameVal = crossPayerNameInput?.value || '';
      const crossRelationshipVal = crossRelationshipInput?.value || '';
      const crossPayerCustomer = crossPayerIdVal ? (state.customers || []).find((entry) => entry && entry.id === crossPayerIdVal) : null;
      const crossPayerName = (crossPayerNameVal || '').trim() || (crossPayerCustomer ? (crossPayerCustomer.name || crossPayerCustomer.customerName || '') : '');
      const crossPaymentVal = crossPayerIdVal && crossPayerName ? { payerName: crossPayerName, payerCustomerId: crossPayerIdVal || undefined, relationship: (crossRelationshipVal || '').trim() || undefined } : undefined;

      const isDig = isDigitalPaymentMethod(methodVal);
      const txnIdVal = (transactionIdInput?.value || '').trim();
      const overrideReasonVal = (overrideReasonInput?.value || '').trim();

      if (isDig) {
        // TID prefix auto-fill (D4): an untouched 7-digit prefix is
        // NOT a TID — validation today is presence-only, so without
        // this a prefix alone would save. The guard reuses the
        // existing missing-TID error (same message, element and
        // aria-invalid handling); an override reason still allows
        // the save, exactly as for a missing TID.
        if ((!txnIdVal || isUntouchedTidPrefix(1, txnIdVal)) && !overrideReasonVal) {
          const txnMsg = qcText('qc_err_tid_required', 'Please enter a Transaction ID or an override reason for digital payments.');
          // #292: show it next to the field too (a toast alone was hidden behind the sheet).
          if (transactionIdInput) {
            let err = document.getElementById('quickCollectTxnError');
            if (!err) {
              err = document.createElement('p');
              err.id = 'quickCollectTxnError';
              err.className = 'qc-field-error';
              err.setAttribute('role', 'alert');
              transactionIdInput.insertAdjacentElement('afterend', err);
              const clear = () => { err.hidden = true; transactionIdInput.removeAttribute('aria-invalid'); };
              transactionIdInput.addEventListener('input', clear);
              overrideReasonInput?.addEventListener('input', clear);
            }
            err.textContent = txnMsg;
            err.hidden = false;
            transactionIdInput.setAttribute('aria-invalid', 'true');
            transactionIdInput.setAttribute('aria-describedby', 'quickCollectTxnError');
          }
          // #296: the message is already shown inline under the field (role="alert"), so no toast
          // on top of the sheet; only fall back to a toast when the field is missing.
          if (!transactionIdInput && typeof onToast === 'function') {
            onToast(txnMsg, { type: 'error' });
          }
          transactionIdInput?.focus();
          return;
        }
        if (txnIdVal) {
          const dup = findDuplicatePaymentReference(state, txnIdVal);
          // Sharafat 8: the warning is silenced only while the
          // bypass key still matches THIS payment (same customer,
          // TID, amount and method) — a bypass armed for another
          // customer, amount or method warns again.
          if (dup && duplicateBypassedForTxnKey !== duplicateTidBypassKey(activeCustomerId, txnIdVal, amountVal, methodVal)) {
            const dupDate = dup.date || dup.paymentDate || qcText('qc_dup_date_fallback', 'recently');
            const dupMonth = dup.month || dup.billMonth || qcText('qc_dup_month_fallback', 'unknown');
            const dupAmt = Number(dup.amount || 0).toLocaleString('en-PK');
            if (dupWarningCard) {
              if (dupMsg) {
                dupMsg.textContent = qcText('qc_err_duplicate_tid', 'Transaction ID "{txn}" was already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}).', { txn: txnIdVal, date: dupDate, name: dup.customerName || qcText('qc_dup_name_fallback', 'customer'), number: dup.customerNumber || '?', month: dupMonth, amount: dupAmt });
              }
              if (dupReasonInput) dupReasonInput.value = '';
              syncDupProceed();
              dupWarningCard.hidden = false;
              dupWarningCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              (dupCancelBtn || dupProceedBtn)?.focus(); // Cancel is the safe default (#279)
              return; // in-app card only: no browser confirm() (#279)
            }
            // No card in the page (older markup): fall back to the shared in-app confirm.
            const ask = typeof window.appConfirm === 'function'
              ? window.appConfirm({ tone: 'warning', title: qcText('qc_dup_confirm_title', 'Duplicate Transaction ID'), subject: qcText('qc_dup_subject', 'Transaction ID "{txn}"', { txn: txnIdVal }), message: qcText('qc_dup_confirm_message', 'Already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}). Save anyway?', { date: dupDate, name: dup.customerName || qcText('qc_dup_name_fallback', 'customer'), number: dup.customerNumber || '?', month: dupMonth, amount: dupAmt }), confirmLabel: qcText('qc_dup_save_anyway', 'Save anyway') })
              : Promise.resolve(false);
            ask.then(ok => {
              // Plan 437: the prompt's answer settles this save — clear
              // the guard first, so the resubmit below re-arms it fresh
              // and a cancelled prompt leaves the form usable.
              saveGuardHeldForDialog = false;
              doubleTapSaveGuardFinish(saveGuard);
              doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, false);
              doubleTapSaveGuardSetDisabled(confirmSaveBtn, false);
              doubleTapSaveGuardSetDisabled(directSaveBtn, false);
              try { recordDuplicateTidDecision({ amount: amountVal, method: methodVal, date: dateInput?.value || getPakistanLocalDate() }, ok === 'confirm' || ok === true); } catch { /* aggregate ginti flow nahi rokti */ }
              if (!ok) { transactionIdInput?.focus(); return; }
              // Sharafat 8: arm the bypass as the key of THIS payment, never the raw TID.
              duplicateBypassedForTxnKey = duplicateTidBypassKey(activeCustomerId, txnIdVal, amountVal, methodVal);
              if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
            });
            saveGuardHeldForDialog = true;
            return;
            if (dupWarningCard) {
              dupWarningCard.hidden = true;
            }
          }
        }
      }

      // Advance guard (owner rule): an untagged collection against an
      // already-paid bill is refused — the collector ticks the Advance
      // box instead, so money received early stays tagged as advance
      // credit. Collections settling billed ticket charges are exempt
      // (SISP-43: their money belongs to the tickets, and that pinned
      // flow records after a bill is paid).
      if (!advanceCheckbox?.checked
        && normalPaymentBlockReason(state, activeCustomerId, monthVal) === 'fully-paid'
        && billedTicketChargesPending(loadTickets(), activeCustomerId) <= 0
        && addonChargesPending(state.customers.find(c => c.id === activeCustomerId)) <= 0
        && manualBaqayaOutstandingCents(state.customers.find(c => c.id === activeCustomerId)) <= 0) {

        if (typeof onToast === 'function') onToast(t('adv_blocked_paid'), { type: 'error' });
        return;
      }

      // SISP-146: 5-minute double-tap guard — the same customer, amount
      // and method were already logged moments ago. Never a silent
      // block: the operator is asked through the shared themed confirm
      // (Cancel focused by default); confirming sets a one-shot bypass
      // keyed to THIS earlier payment and resubmits, exactly like the
      // duplicate-TID flow above. Cancelling records nothing.
      // Band-mahina backdated guard: tareekh band hadd par ya pehle
      // ho to save se pehle ek warning (split samet, ek hi dafa).
      const backdatedEntry = findBackdatedEntry({ entryKind: 'payment', entryDate: dateVal }, state);
      if (backdatedEntry) {
        const backdatedKey = `${activeCustomerId}|${dateVal}|${backdatedEntry.lastDinBandDate ?? ''}|${backdatedEntry.lastClosedMonth ?? ''}`;
        if (backdatedBypassedKey !== backdatedKey) {
          askBackdatedEntry(backdatedEntry).then((proceed) => {
            saveGuardHeldForDialog = false;
            doubleTapSaveGuardFinish(saveGuard);
            doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, false);
            doubleTapSaveGuardSetDisabled(confirmSaveBtn, false);
            doubleTapSaveGuardSetDisabled(directSaveBtn, false);
            if (!proceed) { amountInput?.focus(); return; }
            backdatedBypassedKey = backdatedKey;
            if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
          });
          saveGuardHeldForDialog = true;
          return;
        }
        backdatedBypassedKey = null;
      }
      const recentDuplicate = findDuplicatePayment(state, {
        customerId: activeCustomerId,
        amount: amountVal,
        method: methodVal,
        date: dateVal
      });
      if (recentDuplicate) {
        const bypassKey = duplicatePaymentBypassKey(activeCustomerId, amountVal, methodVal, recentDuplicate);
        if (duplicatePaymentBypassedKey !== bypassKey) {
          askDuplicatePayment(recentDuplicate, formatPKR).then((proceed) => {
            // Plan 437: the prompt's answer settles this save — clear
            // the guard first, so the resubmit below re-arms it fresh
            // and a cancelled prompt leaves the form usable.
            saveGuardHeldForDialog = false;
            doubleTapSaveGuardFinish(saveGuard);
            doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, false);
            doubleTapSaveGuardSetDisabled(confirmSaveBtn, false);
            doubleTapSaveGuardSetDisabled(directSaveBtn, false);
            if (!proceed) { amountInput?.focus(); return; }
            duplicatePaymentBypassedKey = bypassKey;
            if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
          });
          saveGuardHeldForDialog = true;
          return;
        }
        duplicatePaymentBypassedKey = null;
      }
      // Plan 397: large cash needs the owner's approval — a cash
      // payment above the operator-set threshold cannot post without
      // the approver's name recorded. Checked here, before the
      // confirm summary, so the operator is sent back to the
      // approver field instead of confirming figures that cannot
      // post; core's validator re-checks it before anything records.
      // QC month-note: the threshold is the standing module default
      // now — the per-payment threshold input is gone, so the submit
      // reads the default instead of a form value.
      const largeCashThresholdCents = LARGE_CASH_DEFAULT_THRESHOLD_CENTS;
      const largeCashApprover = (largeCashApproverInput?.value || '').trim();
      // Batch19 QC4: the gate reads EVERY leg — a large cash leg 2
      // needs the same approver leg 1 does (it used to bypass: the
      // check read the main amount/method only, and the approver
      // never threaded into the split spec).
      const leg2GuardAmount = splitToggle?.checked ? Number(splitAmountInput?.value) : 0;
      const leg2GuardMethod = splitMethodSelect?.value || 'Easypaisa';
      if ((quickCollectGuardError({ amount: amountVal, method: methodVal, approver: largeCashApprover, thresholdCents: largeCashThresholdCents }) === 'large-cash'
        || (splitToggle?.checked && quickCollectGuardError({ amount: leg2GuardAmount, method: leg2GuardMethod, approver: largeCashApprover, thresholdCents: largeCashThresholdCents }) === 'large-cash'))) {
        if (typeof onToast === 'function') onToast(t('qc_toast_large_cash_approval'), { type: 'error' });
        // Plan 547: the approver field lives inside the collapsed
        // More Options — focus on a hidden element is invisible, so
        // open the details and scroll it into view before focusing.
        // It is the only submit-time focus target inside the section.
        if (moreOptionsDetails) {
          moreOptionsDetails.open = true;
          moreOptionsDetails.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }
        largeCashApproverInput?.focus();
        return;
      }
      // Sharafat 7: the cash change calculator is display-only — the
      // cash-received figure it shows was never checked at submit, so
      // a PKR 3,000 collection could post while the box said PKR
      // 2,000. A cash payment with a typed cash-received figure below
      // the amount is refused here, before the confirm summary, in
      // the same position as the large-cash check above: the operator
      // fixes the amount or the cash figure and resubmits. No figure
      // typed means no check — the box is optional — and non-cash
      // methods are unaffected. A split never reaches this check:
      // the box hides (and the field clears, Plan 537) while the
      // split toggle is checked.
      const cashShortfallCents = isCashPaymentMethod(methodVal)
        ? cashChangeShortfallCents(cashReceivedInput?.value, amountInput?.value)
        : null;
      if (cashShortfallCents !== null) {
        const cashShortfallMsg = qcText('qc_err_cash_shortfall', 'Cash received is {amount} less than the amount — collect the full amount or correct the cash-received figure.', { amount: formatCashChangeAmount(cashShortfallCents) });
        if (!showQuickCollectFieldError(cashReceivedInput, 'quickCollectCashReceivedError', cashShortfallMsg)
          && typeof onToast === 'function') {
          onToast(cashShortfallMsg, { type: 'error' });
        }
        return;
      }
      clearQuickCollectFieldError(cashReceivedInput, 'quickCollectCashReceivedError');
      // Plan 536: the split validations run here, before the confirm
      // summary — in the same position as the large-cash check
      // above. A bad split is refused on the form step instead of
      // after the operator confirms figures that cannot post. What
      // is validated is unchanged; only the position moves. The
      // recording stays below the confirm check, so a split still
      // posts only once the figures are confirmed. The leg-2 fields
      // are read here (not inside the split block below), so the
      // validations and the recording read the same values.
      const leg2Method = splitMethodSelect?.value || 'Easypaisa';
      const leg2Amount = Number(splitAmountInput?.value);
      const leg2Txn = (splitTransactionIdInput?.value || '').trim();
      const leg2Override = (splitOverrideReasonInput?.value || '').trim();
      // Plan 386: the overpayment choice for this payment — the radio
      // picked for the extra over the customer's shared payable
      // figure, read live at submit from the same figure the render
      // offered the choice over (activeDefaults.payableTotal), so a
      // figure typed after the last render still counts and the
      // validator's extra matches the extra the operator saw. Plan
      // 523: the recorded dues are the payable figure, never bill
      // dues alone. The validator re-checks it before anything
      // records. Sharafat 1: the choice is read here, BEFORE the
      // split branch — a split reads it too, over the COMBINED
      // tender, and it rides the last leg; the old rule ("only the
      // single-payment path carries it") is exactly what dropped
      // the operator's choice on every split.
      let selectedOverpaymentChoice = '';
      let overpaymentDuesCents = 0;
      {
        // The radios live inside the choice box, so the checked one
        // is read through the box itself (null on hosts that predate
        // the box, and null in the test stub whose elements answer
        // no checked radio) — never through a page-wide lookup.
        const picked = overpaymentChoiceBox?.querySelector('input[name="quickCollectOverpaymentChoice"]:checked') ?? null;
        selectedOverpaymentChoice = picked?.value || '';
        if (selectedOverpaymentChoice) {
          overpaymentDuesCents = effectivePayableCents();
        }
      }
      // Plan 395: the excess cash note for this payment — the purpose
      // picked for the extra over the customer's total dues, read live
      // at submit from the same allocation state the preview reads,
      // so a figure typed after the last render still counts. The
      // validator re-checks it before anything records. Sharafat 1:
      // read here, BEFORE the split branch, for the same reason as
      // the choice above — it rides the last leg, over the combined
      // tender's extra.
      let selectedExcessCashPurpose = '';
      let excessCashDuesCents = 0;
      {
        // Batch23 QC2: one extra, one disposition, one payable sach.
        // The dues base is activeDefaults.payableTotal — bills plus
        // missing-current plus ticket/addon/baqaya — the same figure
        // the overpayment choice, the warning and the header read;
        // before this it summed existing bills only, so a pending
        // charge or a missing month inflated the recorded extra. A
        // disabled select (radios own the extra), a picked radio, or
        // a tender that no longer exceeds the payable records no
        // purpose at all.
        const disposition = excessCashDisposition({
          purpose: excessCashPurposeSelect?.value || '',
          purposeDisabled: excessCashPurposeSelect?.disabled === true,
          overpaymentChoice: selectedOverpaymentChoice,
          tenderCents: quickCollectCombinedTenderCents(amountVal, splitToggle?.checked ? leg2Amount : 0, splitToggle?.checked),
          payableCents: effectivePayableCents(),
        });
        selectedExcessCashPurpose = disposition.purpose;
        excessCashDuesCents = disposition.duesCents;
      }

      if (splitToggle?.checked) {
        // Duplicate guard leg 2: split ki doosri leg bhi wohi
        // account/raqam/tareekh/tareeqa ho to save se pehle warning.
        // Bypass key leg 1 se alag hai taake dono legs duplicate
        // hon to prompt ping-pong na karay.
        const leg2Duplicate = findDuplicatePayment(state, {
          customerId: activeCustomerId,
          amount: leg2Amount,
          method: leg2Method,
          date: dateVal
        });
        if (leg2Duplicate) {
          const leg2BypassKey = duplicatePaymentBypassKey(activeCustomerId, leg2Amount, leg2Method, leg2Duplicate);
          if (duplicateLeg2BypassedKey !== leg2BypassKey) {
            askDuplicatePayment(leg2Duplicate, formatPKR).then((proceed) => {
              saveGuardHeldForDialog = false;
              doubleTapSaveGuardFinish(saveGuard);
              doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, false);
              doubleTapSaveGuardSetDisabled(confirmSaveBtn, false);
              doubleTapSaveGuardSetDisabled(directSaveBtn, false);
              if (!proceed) { splitAmountInput?.focus(); return; }
              duplicateLeg2BypassedKey = leg2BypassKey;
              if (typeof paymentForm?.requestSubmit === 'function') paymentForm.requestSubmit();
            });
            saveGuardHeldForDialog = true;
            return;
          }
          duplicateLeg2BypassedKey = null;
        }
        if (advanceCheckbox?.checked) {
          if (typeof onToast === 'function') onToast(t('split_advance_conflict'), { type: 'error' });
          return;
        }
        // Batch19 QC4: leg 2 carries the same amount cap as leg 1 —
        // before this only the HTML max stood there, and the form is
        // novalidate, so an extra zero on leg 2 posted unchecked.
        if (quickCollectGuardError({ amount: leg2Amount, method: leg2Method, approver: largeCashApprover, thresholdCents: largeCashThresholdCents }) === 'cap') {
          const capMsg = t('qc_amount_too_large');
          if (!showQuickCollectFieldError(splitAmountInput, 'quickCollectSplitAmountError', capMsg)
            && typeof onToast === 'function') onToast(capMsg, { type: 'error' });
          return;
        }
        clearQuickCollectFieldError(splitAmountInput, 'quickCollectSplitAmountError');
        // The fully-paid guard applies to a split exactly as to a normal
        // collection (a split is two ordinary payments, never advance).
        // Sharafat 5: the split guard carries the same three exemptions
        // as the single-payment guard above — billed tickets, addon
        // charges and manual baqaya. Before this, a split against a
        // fully-paid bill with a pending boost charge or baqaya was
        // refused while the same money as a single payment was
        // accepted.
        if (normalPaymentBlockReason(state, activeCustomerId, monthVal) === 'fully-paid'
          && billedTicketChargesPending(loadTickets(), activeCustomerId) <= 0
          && addonChargesPending(state.customers.find(c => c.id === activeCustomerId)) <= 0
          && manualBaqayaOutstandingCents(state.customers.find(c => c.id === activeCustomerId)) <= 0) {
          if (typeof onToast === 'function') onToast(t('adv_blocked_paid'), { type: 'error' });
          return;
        }
        // TID prefix auto-fill (D4, leg 2): same rule as leg 1 — an
        // untouched prefix is not a TID. The existing leg-2
        // missing-TID toast is reused.
        if (isDigitalPaymentMethod(leg2Method) && (!leg2Txn || isUntouchedTidPrefix(2, leg2Txn)) && !leg2Override) {
          if (typeof onToast === 'function') onToast(t('split_leg2_tid_required'), { type: 'error' });
          splitTransactionIdInput?.focus();
          return;
        }
        if (leg2Txn) {
          const dup2 = findDuplicatePaymentReference(state, leg2Txn);
          // Sharafat 8: the warning is silenced only while the
          // leg-2 bypass key still matches THIS leg (same customer,
          // TID, amount and method) — exactly like leg 1.
          if (dup2 && duplicateBypassedForLeg2TxnKey !== duplicateTidBypassKey(activeCustomerId, leg2Txn, leg2Amount, leg2Method)) {
            const dup2Date = dup2.date || dup2.paymentDate || qcText('qc_dup_date_fallback', 'recently');
            const dup2Month = dup2.month || dup2.billMonth || qcText('qc_dup_month_fallback', 'unknown');
            const dup2Amt = Number(dup2.amount || 0).toLocaleString('en-PK');
            if (leg2DupCard) {
              // Plan 534: the leg-2 duplicate gets the same in-app
              // card as leg 1, beside the leg-2 TID field — a toast
              // alone hides behind the sheet (Plan 296). Plan 536:
              // this check now runs before the confirm step, so the
              // form step is already showing; the call below stays
              // as a guard, so the card lands on the form step even
              // if the handler is ever entered from another step.
              if (leg2DupMsg) {
                leg2DupMsg.textContent = qcText('qc_err_duplicate_tid', 'Transaction ID "{txn}" was already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}).', { txn: leg2Txn, date: dup2Date, name: dup2.customerName || qcText('qc_dup_name_fallback', 'customer'), number: dup2.customerNumber || '?', month: dup2Month, amount: dup2Amt });
              }
              if (leg2DupReasonInput) leg2DupReasonInput.value = '';
              syncLeg2DupProceed();
              showStep('form');
              leg2DupCard.hidden = false;
              leg2DupCard.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
              (leg2DupCancelBtn || leg2DupProceedBtn)?.focus(); // Cancel is the safe default (#279)
              return;
            }
            // No card in the page (older markup): the toast is all
            // there is, exactly as before this plan.
            try { recordDuplicateTidDecision({ amount: leg2Amount, method: leg2Method, date: dateInput?.value || getPakistanLocalDate() }, false); } catch { /* aggregate ginti flow nahi rokti */ }
            if (typeof onToast === 'function') onToast(t('qc_toast_leg2_duplicate', null, { txn: leg2Txn, date: dup2.date || dup2.paymentDate || 'recently', name: dup2.customerName || 'a customer', number: dup2.customerNumber || '?' }), { type: 'error' });
            splitTransactionIdInput?.focus();
            return;
          }
        }
      }
      // Plan 382: confirm-before-posting — every guard above has
      // passed, so show the summary of the exact figures about to
      // post. The payment posts only after the operator confirms the
      // same figures; any edit after the summary was shown re-shows
      // it with the new figures. A null summary (nothing worth
      // confirming) proceeds exactly as before.
      const pendingSummary = buildSaveConfirmationSummary();
      // Quick Collect polish (2026-11-17, D2): a direct-save tap skips
      // the confirm step ONLY while the collection is still standard
      // (single leg, no Advance, no split, no duplicate-TID warning,
      // amount ≤ dues) — re-checked here, not trusted from the button
      // state. Anything else shows the confirm step as before.
      const skipConfirm = directSaveRequested && isDirectSaveStandard();
      if (pendingSummary && saveConfirmationSummaryKey(pendingSummary) !== saveConfirmationArmedKey && !skipConfirm) {
        if (confirmSummaryBox) confirmSummaryBox.innerHTML = saveConfirmationSummaryHtml(pendingSummary)
          + quickCollectConfirmExtraLinesHtml(pendingSummary.confirmExtraLines)
          // Batch24 QC3: proof thumbnail(s) on the confirm card —
          // the operator sees the exact screenshot(s) about to save.
          + quickCollectConfirmProofHtml({
            leg1Proof: currentScreenshotDataUrl,
            leg2Proof: splitToggle?.checked ? splitScreenshotDataUrl : ''
          });
        // Plan 433: the receipt preview beside the summary, on the
        // same confirm step — the receipt exactly as it will print.
        // Hidden when there is nothing to preview (a split entry has
        // no single receipt).
        if (receiptPreviewBox) {
          const previewHtml = receiptPreviewHtml(buildReceiptPreview());
          receiptPreviewBox.innerHTML = previewHtml;
          receiptPreviewBox.hidden = previewHtml === '';
        }
        showStep('confirm');
        confirmSaveBtn?.focus();
        return;
      }
      saveConfirmationArmedKey = null;
      // SISP-121: split tender — leg 1 is the main form above (its TID
      // checks and duplicate card already ran), leg 2 is the split
      // block. The split validations (Advance conflict, leg-2
      // TID/override, leg-2 duplicate, fully-paid guard) already ran
      // above, before the confirm step (Plan 536), and the leg-2
      // fields were read there. Recording happens ONLY through
      // executeSplitTenderCollection: both legs are validated before
      // either is recorded and the chain is discarded whole on failure.
      if (splitToggle?.checked) {
        // Snapshot the recorder's device-local side effects (audit trail
        // + last-method preference) so a failed split restores them too:
        // the split is all-or-nothing, display log included.
        let auditSnapshot;
        let methodSnapshot;
        // Batch21 QC3: true once the host has the saved state — a
        // failure after that point must never read "not saved".
        let splitCommitted = false;
        let splitCommittedTotal = 0;
        try {
          auditSnapshot = localStorage.getItem(QUICK_COLLECT_AUDIT_KEY);
          methodSnapshot = localStorage.getItem(QUICK_COLLECT_STORAGE_KEY);
        } catch { /* storage unavailable — nothing to snapshot */ }
        try {
          // Sharafat 8: the reason rides only while the bypass key
          // still matches THIS payment — a stale key from another
          // customer, amount or method never attaches its reason.
          const leg1Reference = (duplicateBypassedForTxnKey && duplicateBypassedForTxnKey === duplicateTidBypassKey(activeCustomerId, txnIdVal, amountVal, methodVal) && (dupReasonInput?.value || '').trim())
            ? (dupReasonInput.value.trim() + (overrideReasonVal ? ` · ${overrideReasonVal}` : ''))
            : overrideReasonVal;
          // Plan 534: leg 2's duplicate reason, exactly like leg 1's
          // above — the card's reason is recorded as leg 2's
          // reference override reason, joined with any override
          // reason the operator typed for leg 2.
          const leg2Reference = (duplicateBypassedForLeg2TxnKey && duplicateBypassedForLeg2TxnKey === duplicateTidBypassKey(activeCustomerId, leg2Txn, leg2Amount, leg2Method) && (leg2DupReasonInput?.value || '').trim())
            ? (leg2DupReasonInput.value.trim() + (leg2Override ? ` · ${leg2Override}` : ''))
            : leg2Override;
          const splitResult = executeSplitTenderCollection(state, {
            customerId: activeCustomerId,
            month: monthVal,
            date: dateVal,
            paidBy: paidByVal,
            // Sharafat 1: the form-level fields a split used to drop
            // — the collection note, the category tag, the promise
            // link, the waiver tick, the overpayment choice, the
            // excess-cash note and the remainder-waada date — read
            // exactly as the single-payment submit below reads them,
            // and carried into the spec the same way. The split
            // module decides which leg each one rides.
            collectedBy: collectedByVal || undefined,
            urduNote: urduNoteVal || undefined,
            categoryTag: categoryTagVal || undefined,
            promiseLink: promiseLinkVal ? { promiseId: promiseLinkVal } : undefined,
            // Batch28 QC2: who paid the whole tender — the
            // cross-payer note and the contributor pick read
            // exactly as the single submit below reads them; the
            // split module stamps both legs.
            crossPayment: crossPaymentVal || undefined,
            paidByContributorId: contributorSelect && contributorField && !contributorField.hidden ? (contributorSelect.value || undefined) : undefined,
            waiveLateFee: waiverTicked && !advanceCheckbox?.checked,
            overpaymentChoice: selectedOverpaymentChoice || undefined,
            overpaymentDuesCents: selectedOverpaymentChoice ? overpaymentDuesCents : undefined,
            excessCashNote: selectedExcessCashPurpose || undefined,
            excessCashDuesCents: selectedExcessCashPurpose ? excessCashDuesCents : undefined,
            remainderWaadaDate: selectedRemainderWaadaDate || undefined,
            // Batch19 QC4: the large-cash approver threads into the
            // split spec — each leg that needs it records it, core
            // drops it on legs below the threshold / non-cash.
            largeCashApproval: largeCashApprover || undefined,
            largeCashThresholdCents: largeCashThresholdCents,
            // Batch19 QC3: the wada-record mirror list threads the
            // same way the single submit sends it — the remainder
            // waada on the last leg mirrors, and the mirrored list
            // travels back for the host to save below.
            wadaRecords: typeof getWadaRecords === 'function' ? getWadaRecords() : undefined,
            legs: [
              // FU-SISP121-SENDER: leg 1 is the main form, so its sender
              // values are the main SISP-63 inputs (visible when leg 1's
              // method is digital); core keeps them for digital methods
              // only, exactly as in the single-payment submit below.
              { amount: amountVal, method: methodVal, transactionId: txnIdVal, senderTitle: (senderNameInput?.value || '').trim(), senderDigits: (senderDigitsInput?.value || '').trim(), referenceOverrideReason: leg1Reference, screenshot: currentScreenshotDataUrl },
              // Batch24 QC3: leg 2's own proof rides leg 2 — the
              // digital leg's screenshot records on that leg.
              { amount: leg2Amount, method: leg2Method, transactionId: leg2Txn, senderTitle: (splitSenderNameInput?.value || '').trim(), senderDigits: (splitSenderDigitsInput?.value || '').trim(), referenceOverrideReason: leg2Reference, screenshot: splitScreenshotDataUrl }
            ],
            tickets: loadTickets()
          }, { execute: executeQuickCollection });

          // Batch19 QC2: manual next-due override applied to the
          // split RESULT state — the old code assigned to the
          // single path's `nextState` (TDZ ReferenceError, swallowed
          // by try/catch) and saved splitResult.nextState without
          // the override, so the promised date never saved.
          const splitNextState = applyManualNextDueOverride(splitResult.nextState, activeCustomerId, manualNextDue);
          const [legReceipt1, legReceipt2] = splitResult.receipts;
          const totalCollected = Math.round((Number(legReceipt1.amount) + Number(legReceipt2.amount)) * 100) / 100;
          // Batch22 QC1: the ledger write decides. On false nothing
          // is committed — side stores untouched, recorder writes
          // rolled back, form and draft kept for a retry.
          if (!commitSaveState(splitNextState)) {
            restoreRecorderSideStores({ audit: auditSnapshot, method: methodSnapshot });
            toastSaveFailedRetry();
            saveQuickCollectDraft();
            showStep('form');
            return;
          }
          splitCommitted = true;
          splitCommittedTotal = totalCollected;
          // Plan 632: the split recorded — remember the operator who
          // collected, so the next customer's form prefills them.
          // After the save succeeds only: a collector that never
          // saved must not be remembered.
          rememberLastCollector(collectedByVal);
          // Batch19 QC3: host saves the mirrored wada-record list,
          // exactly as the single path does.
          if (splitResult.wadaMirrorStatus === 'written' && typeof onWadaRecords === 'function') onWadaRecords(splitResult.wadaRecords);
          if (splitResult.nextTickets) {
            saveTickets(splitResult.nextTickets);
          }
          activeReceipt = { ...legReceipt2, splitTender: splitResult.combinedReceipt };
          activeUndoContext = {
            customerId: activeCustomerId,
            month: monthVal,
            paymentId: legReceipt2.paymentId,
            amount: totalCollected,
            customerName: legReceipt2.customerName,
            ticketCharges: [],
            splitLegs: [
              // Sharafat 4: each leg's settled boost lines ride along
              // too — the undo branch reopens them before deleting
              // the leg, mirroring the ticket lines above (without
              // them a split that settled a boost could never undo:
              // core refuses the delete).
              { paymentId: legReceipt1.paymentId, ticketCharges: legReceipt1.ticketCharges ?? [], addonCharges: legReceipt1.addonCharges ?? [] },
              { paymentId: legReceipt2.paymentId, ticketCharges: legReceipt2.ticketCharges ?? [], addonCharges: legReceipt2.addonCharges ?? [] }
            ]
          };
          if (undoBtn) {
            undoBtn.hidden = false;
            undoBtn.disabled = false;
            undoBtn.textContent = '↩ Undo — deletes this payment (5s)';
          }
          if (undoTimeoutId) clearTimeout(undoTimeoutId);
          undoTimeoutId = setTimeout(() => {
            undoTimeoutId = null;
            activeUndoContext = null;
            stopUndoCountdown();
            if (undoBtn) undoBtn.hidden = true;
            // Plan 532: the note's premise stops being true when the
            // five-second window lapses, so it hides with the button.
            if (reversalUndoNote) reversalUndoNote.hidden = true;
          }, UNDO_WINDOW_MS);
          startUndoCountdown();
          // Plan 435: a split collection records two legs of its own,
          // so it never arms the sixty-second reversal undo — and a
          // stale arming from an earlier single save is dropped here.
          disarmReversalUndo();
          if (typeof onToast === 'function') {
            onToast(t('split_saved_msg', null, { amount: totalCollected.toLocaleString('en-PK') }), {
              type: 'success',
              title: t('qundo_title'),
              actionLabel: t('qcpkg_undo'),
              onAction: () => {
                executeUndo();
              },
              duration: UNDO_WINDOW_MS
            });
          }
          // Batch21 QC6: an ignored past/invalid waada date is
          // told to the operator with its reason, never silent.
          if (splitResult.remainderWaadaIgnored && typeof onToast === 'function') {
            onToast(splitResult.remainderWaadaIgnored.message, { type: 'warning' });
          }
          renderActiveReceiptCard();
          renderStillOwesLine();
          renderOfflineSavedBadge();
          renderReceiptShareDraft();
          renderSuccessPendingClearanceFlag();
          // Plan 539: a saved payment drops the Back draft — a later
          // "Collect again" opens a fresh form, not the just-saved one.
          backToPickDraft = null;
          clearQuickCollectDraft(activeCustomerId);
          showStep('success');
          updateCounts();
          announcePaymentSuccess(activeReceipt);
          // Receipt screenshot history: both legs get their receipt PNG
          // re-rendered 15s after the record (same month, two methods).
          if (typeof onPaymentRecorded === 'function') {
            for (const legReceipt of [legReceipt1, legReceipt2]) {
              if (legReceipt?.paymentId) onPaymentRecorded({ customerId: activeCustomerId, month: monthVal, paymentId: legReceipt.paymentId, source: 'qc' });
            }
          }
          setTimeout(() => {
            const successHeading = document.getElementById('quickCollectSuccessHeading') || whatsAppBtn;
            successHeading?.focus();
          }, 60);
        } catch (splitErr) {
          // Batch21 QC3: the split IS saved and only a follow-up
          // step failed — say so plainly, clear the draft so the
          // form cannot be resubmitted into a double collection,
          // and never restore the pre-save audit/method snapshots
          // over a recorded payment.
          if (splitCommitted) {
            backToPickDraft = null;
            clearQuickCollectDraft(activeCustomerId);
            try { showStep('success'); } catch { /* success step unavailable */ }
            if (typeof onToast === 'function') {
              onToast(t('qc_toast_payment_saved', null, { amount: splitCommittedTotal.toLocaleString('en-PK'), name: activeReceipt?.customerName || '' }), { type: 'warning', title: t('qc_toast_payment_saved_title') });
            }
            return;
          }
          // Plan 619: mirror Polish #16 Req 1b — a TypeError (e.g. in a
          // post-save render step, after the split IS recorded) must not
          // surface as a raw engine error, so route it through
          // paymentSaveErrorMessage. Other errors keep their precise
          // message, or the split fallback below.
          try {
            if (auditSnapshot === null || auditSnapshot === undefined) localStorage.removeItem(QUICK_COLLECT_AUDIT_KEY);
            else localStorage.setItem(QUICK_COLLECT_AUDIT_KEY, auditSnapshot);
            if (methodSnapshot === null || methodSnapshot === undefined) localStorage.removeItem(QUICK_COLLECT_STORAGE_KEY);
            else localStorage.setItem(QUICK_COLLECT_STORAGE_KEY, methodSnapshot);
          } catch { /* ignore storage issues */ }
          if (typeof onToast === 'function') onToast(paymentSaveErrorMessage(splitErr) || t('split_not_saved_toast'), { type: 'error' });
        }
        return;
      }

      // Sharafat 1: the overpayment choice and the excess-cash note
      // are read BEFORE the split branch above (both paths share
      // them) — the single submit below reads the same variables.
      // Batch22 QC1: snapshot the recorder's device-local writes so
      // a failed ledger save rolls them back too.
      const recorderSnapshot = snapshotRecorderSideStores();
      singleRecorderSnapshot = recorderSnapshot;
      let { nextState, receipt, nextTickets, wadaRecords, wadaMirrorStatus } = executeQuickCollection(state, {
        customerId: activeCustomerId,
        month: monthVal,
        amount: amountVal,
        date: dateVal,
        method: methodVal,
        // SISP-101: the waiver tick (never on an advance collection —
        // executeQuickCollection refuses that combination outright).
        waiveLateFee: waiverTicked && !advanceCheckbox?.checked,
        kind: advanceCheckbox?.checked ? 'advance' : undefined,
        advanceTargetMonth: advanceCheckbox?.checked ? (advanceTargetSelect?.value || undefined) : undefined,
        paidBy: paidByVal,
        collectedBy: collectedByVal || undefined,
        urduNote: urduNoteVal || undefined,
        crossPayment: crossPaymentVal || undefined,
        overpaymentChoice: selectedOverpaymentChoice || undefined,
        overpaymentDuesCents: selectedOverpaymentChoice ? overpaymentDuesCents : undefined,
        excessCashNote: selectedExcessCashPurpose || undefined,
        excessCashDuesCents: selectedExcessCashPurpose ? excessCashDuesCents : undefined,
        largeCashApproval: largeCashApprover || undefined,
        largeCashThresholdCents: largeCashThresholdCents,
        categoryTag: categoryTagVal || undefined,
        promiseLink: promiseLinkVal ? { promiseId: promiseLinkVal } : undefined,
        paidByContributorId: contributorSelect && contributorField && !contributorField.hidden ? (contributorSelect.value || undefined) : undefined,
        transactionId: txnIdVal,
        senderTitle: (senderNameInput?.value || '').trim(),
        senderDigits: (senderDigitsInput?.value || '').trim(),
        // Sharafat 8: the reason rides only while the bypass key
        // still matches THIS payment — a stale key from another
        // customer, amount or method never attaches its reason.
        referenceOverrideReason: (duplicateBypassedForTxnKey && duplicateBypassedForTxnKey === duplicateTidBypassKey(activeCustomerId, txnIdVal, amountVal, methodVal) && (dupReasonInput?.value || '').trim()) ? (dupReasonInput.value.trim() + (overrideReasonVal ? ` · ${overrideReasonVal}` : '')) : overrideReasonVal,
        screenshot: currentScreenshotDataUrl,
        // SISP-126: the armed remainder-waada chip date (null unless the
        // collector tapped a date chip — Skip / untouched writes nothing).
        remainderWaadaDate: selectedRemainderWaadaDate || undefined,
        // Sharafat 64: the remainder waada mirrors into the wada-record
        // store through the single writer — the list travels in, the
        // mirrored list travels back for the host to save.
        wadaRecords: typeof getWadaRecords === 'function' ? getWadaRecords() : undefined,
        // SISP-43: the live ticket list, so billed ticket charges can
        // settle inside this same collection (see executeQuickCollection).
        tickets: loadTickets()
      });

      // Batch19 QC2: manual next-due override on the RESULT state
      // (after addPayment cleared any older override) — the single
      // path never applied it, so the promised date never saved.
      // This nextState is the one onSaveState receives below.
      nextState = applyManualNextDueOverride(nextState, activeCustomerId, manualNextDue);

      // Batch22 QC1: the ledger write decides. On false nothing is
      // committed — side stores untouched, recorder writes rolled
      // back, form and draft kept exactly as typed for a retry, and
      // no success receipt/undo is armed.
      if (!commitSaveState(nextState)) {
        restoreRecorderSideStores(recorderSnapshot);
        toastSaveFailedRetry();
        saveQuickCollectDraft();
        showStep('form');
        return;
      }
      paymentCommitted = true;
      committedAmount = amountVal;
      committedName = receipt.customerName || '';

      // Plan 632: the payment recorded — remember the operator who
      // collected, so the next customer's form prefills them. After
      // the save succeeds only, so a collector that never saved is
      // never remembered.
      rememberLastCollector(collectedByVal);

      // Sharafat 64: a remainder waada stamped by this collection is
      // mirrored into the wada-record store — the host saves the
      // returned list; this modal never writes it itself.
      if (wadaMirrorStatus === 'written' && typeof onWadaRecords === 'function') onWadaRecords(wadaRecords);

      // SISP-43: persist the settled tickets with the payment
      // (Batch22: after the ledger save succeeds, never before it).
      if (nextTickets) {
        saveTickets(nextTickets);
      }

      activeReceipt = receipt;
      activeUndoContext = {
        customerId: activeCustomerId,
        month: monthVal,
        paymentId: receipt.paymentId,
        amount: amountVal,
        customerName: receipt.customerName,
        ticketCharges: receipt.ticketCharges ?? [],
        addonCharges: receipt.addonCharges ?? []
      };

      if (undoBtn) {
        undoBtn.hidden = false;
        undoBtn.disabled = false;
        undoBtn.textContent = '↩ Undo — deletes this payment (5s)';
      }

      if (undoTimeoutId) clearTimeout(undoTimeoutId);
      undoTimeoutId = setTimeout(() => {
        undoTimeoutId = null;
        activeUndoContext = null;
        stopUndoCountdown();
        if (undoBtn) undoBtn.hidden = true;
        // Plan 532: the note's premise stops being true when the
        // five-second window lapses, so it hides with the button.
        if (reversalUndoNote) reversalUndoNote.hidden = true;
      }, UNDO_WINDOW_MS);
      startUndoCountdown();

      // Plan 435: arm the sixty-second reversal undo for this one
      // plain single payment. The saved payment record comes from
      // the just-computed next state, because the host state is not
      // updated until onSaveState runs below.
      {
        const savedPayment = nextState?.customers?.find((c) => c.id === activeCustomerId)?.bills?.find((b) => b.month === monthVal)?.payments?.find((p) => p.id === receipt.paymentId) ?? null;
        armReversalUndo({
          customerId: activeCustomerId,
          month: monthVal,
          paymentId: receipt.paymentId,
          amount: amountVal,
          customerName: receipt.customerName,
          savedPayment,
          ticketCharges: receipt.ticketCharges ?? [],
          addonCharges: receipt.addonCharges ?? [],
          manualBaqayaSettlements: receipt.manualBaqayaSettlements ?? [],
        });
      }

      // SISP-141: when the host provides onCollected, the floating
      // 10-second undo toast is owned by the host-level presenter —
      // it survives this dialog closing, which this sheet's own toast
      // cannot promise (its undo context is cleared on close). The
      // in-dialog Undo button above keeps working either way, through
      // the same deletePayment seam. Without a host hook, the legacy
      // 5-second in-toast Undo below is exactly as before.
      if (typeof onCollected === 'function') {
        onCollected({
          customerId: activeCustomerId,
          month: monthVal,
          paymentId: receipt.paymentId,
          amount: amountVal,
          customerName: receipt.customerName
        });
      } else if (typeof onToast === 'function') {
        onToast(t('qc_toast_payment_recorded', null, { amount: amountVal.toLocaleString() }), {
          type: 'success',
          title: t('qundo_title'),
          actionLabel: t('qcpkg_undo'),
          onAction: () => {
            executeUndo();
          },
          duration: UNDO_WINDOW_MS
        });
      }

      // Batch21 QC6: an ignored past/invalid waada date is told
      // to the operator with its reason, never silent.
      if (receipt.remainderWaadaIgnored && typeof onToast === 'function') {
        onToast(receipt.remainderWaadaIgnored.message, { type: 'warning' });
      }
      // Render success screen
      renderActiveReceiptCard();
      renderStillOwesLine();
      renderOfflineSavedBadge();
      renderReceiptShareDraft();
      renderSuccessPendingClearanceFlag();
      // Plan 449: a fresh pass offers the second connection again —
      // the flag from any earlier pass in this opening never carries
      // over into the new receipt's step.
      secondConnectionRecorded = false;
      renderSecondConnectionStep();

      // Plan 539: a saved payment drops the Back draft — a later
      // "Collect again" opens a fresh form, not the just-saved one.
      backToPickDraft = null;
      clearQuickCollectDraft(activeCustomerId);
      showStep('success');
      updateCounts();

      // Accessible screen reader announcement and programmatic focus
      announcePaymentSuccess(receipt);
      // Receipt screenshot history: the receipt PNG re-renders from
      // the stored payment 15s after the record (background timer +
      // durable pending queue in the history module).
      if (typeof onPaymentRecorded === 'function') onPaymentRecorded({ customerId: activeCustomerId, month: monthVal, paymentId: receipt.paymentId, source: 'qc' });
      setTimeout(() => {
        const successHeading = document.getElementById('quickCollectSuccessHeading') || whatsAppBtn;
        successHeading?.focus();
      }, 60);

    } catch (err) {
      // Batch21 QC3: the payment IS saved and only a follow-up
      // step failed — say saved, clear the draft so the form
      // cannot be resubmitted into a double collection, and land
      // on the success step. Never the false "Payment not saved".
      if (paymentCommitted) {
        backToPickDraft = null;
        clearQuickCollectDraft(activeCustomerId);
        try { showStep('success'); } catch { /* success step unavailable */ }
        if (typeof onToast === 'function') {
          onToast(t('qc_toast_payment_saved', null, { amount: committedAmount.toLocaleString('en-PK'), name: committedName }), { type: 'warning', title: t('qc_toast_payment_saved_title') });
        }
      } else {
        // Batch22 QC1: a throw before commit (incl. the host save
        // itself) rolls the recorder writes back too.
        restoreRecorderSideStores(singleRecorderSnapshot);
        if (typeof onToast === 'function') {
        // Plan 618: mirror Polish #16 Req 1b — a TypeError thrown
        // before the save must not surface as a raw engine error
        // ("Cannot read properties…"), so route it through
        // paymentSaveErrorMessage and title the toast 'Payment not
        // saved', exactly as the profile payment form does
        // (app.js:13836/:13956). Other errors keep their own
        // message, as the guard passes them through.
        // Batch26 QC: a known core throw shows its mapped EN/UR
        // line; anything else keeps the Plan 618 guard.
        onToast(quickCollectCoreErrorText(err) || paymentSaveErrorMessage(err), { type: 'error', title: qcText('qc_toast_payment_not_saved_title', 'Payment not saved') });
        }
      }
    } finally {
      // Plan 437: the save has settled (posted, refused, or thrown) —
      // clear the guard and re-enable the save buttons, unless a
      // duplicate prompt is still waiting for the operator's answer.
      if (!saveGuardHeldForDialog) {
        doubleTapSaveGuardFinish(saveGuard);
        doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, false);
        doubleTapSaveGuardSetDisabled(confirmSaveBtn, false);
        doubleTapSaveGuardSetDisabled(directSaveBtn, false);
      }
    }
  });

  // #297: a missing phone is a warning, with a shortcut to add the number to the customer's profile.
  function warnNoPhone(message) {
    if (typeof onToast !== 'function') return;
    const customerId = activeReceipt?.customerId;
    const opts = { type: 'warning', title: t('qc_toast_no_phone_title') };
    if (customerId && typeof onEditCustomer === 'function') {
      opts.actionLabel = t('qc_toast_add_phone');
      opts.onAction = () => {
        closeModal();
        // Let the dialog's own history entry go back first, then open the profile editor.
        setTimeout(() => onEditCustomer(customerId, { focus: 'phone' }), 350);
      };
    }
    onToast(message, opts);
  }

  // WhatsApp receipt dispatch
  whatsAppBtn?.addEventListener('click', async () => {
    if (!activeReceipt) return;
    // SISP-118: resolve the receipt owner's WhatsApp number from live state.
    // SISP-91: render the draft in the customer's saved receipt
    // language when set (the preference wins over the default draft).
    const receiptCustomer = getState()?.customers?.find(c => c.id === activeReceipt.customerId);
    // Batch22 QC3: the live WhatsApp number wins for BOTH shapes —
    // a split used to send to the receipt's stamped (possibly stale
    // or empty) phone while the single path resolved live.
    const liveWhatsappPhone = receiptCustomer ? whatsappPhoneFor(receiptCustomer) : (activeReceipt.phone || '');
    // SISP-121: a split collection shares the COMBINED receipt text
    // (both legs, both real receipt numbers, one total).
    const { url, text } = activeReceipt.splitTender
      ? (() => {
          const splitText = formatSplitTenderWhatsAppText(activeReceipt.splitTender, lastNextDueDate);
          const wa = formatWhatsAppUrl(liveWhatsappPhone, splitText);
          return { url: wa.url || '', text: splitText };
        })()
      : formatQuickCollectWhatsAppReceipt({ ...activeReceipt, nextDueDate: lastNextDueDate }, { whatsappPhone: liveWhatsappPhone, lang: receiptLangPreference(receiptCustomer) });
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      markReceiptShared(quickCollectReceiptKey(activeReceipt), {
        method: 'whatsapp',
        phone: liveWhatsappPhone,
        customerId: activeReceipt.customerId,
        amount: activeReceipt.amount
      });
      if (typeof onToast === 'function') {
        onToast(t('qc_toast_whatsapp_draft_opened'), { type: 'info' });
      }
    } else {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          markReceiptShared(quickCollectReceiptKey(activeReceipt), {
            method: 'clipboard',
            phone: '',
            customerId: activeReceipt.customerId,
            amount: activeReceipt.amount
          });
          warnNoPhone(t('qc_toast_no_phone_clipboard'));
        } catch {
          warnNoPhone(t('qc_toast_no_phone'));
        }
      } else {
        warnNoPhone(t('qc_toast_no_phone'));
      }
    }

    renderActiveReceiptCard();
  });

  // Share Receipt as Image / PNG download
  shareImageBtn?.addEventListener('click', async () => {
    if (!activeReceipt) return;
    try {
      // SISP-121: the canvas slip shows the split TOTAL and both leg
      // methods (the combined card/HTML carries the full per-leg detail).
      // WhatsApp receipt design (2026-12-02): the image also carries
      // the package badge, threaded here as an image-only field
      // — the shared receipt object is untouched. The next-due
      // date (2026-12-05) is threaded the same way (raw YYYY-MM-DD
      // or null; the generator formats it and draws no row when null).
      const imageCustomer = getState()?.customers?.find(c => c.id === activeReceipt.customerId);
      // Actual package identity first (the stored label); the
      // fee-derived effective package is only the fallback for a
      // record whose label matches no catalogue package.
      const imagePackageLabel = billPackageByLabel(imageCustomer?.packageSpeed)?.label
        || effectiveBillPackage(imageCustomer)?.label || '';
      const imageReceipt = activeReceipt.splitTender
        ? {
            ...activeReceipt,
            amount: activeReceipt.splitTender.totalReceived,
            method: activeReceipt.splitTender.legs.map(leg => leg.method).join(' + '),
            transactionId: activeReceipt.splitTender.legs.find(leg => leg.transactionId)?.transactionId || '',
            packageLabel: imagePackageLabel,
            nextDueDate: lastNextDueDate
          }
        : {
            ...activeReceipt,
            packageLabel: imagePackageLabel,
            nextDueDate: lastNextDueDate
          };
      const blob = await generateReceiptImageBlob(imageReceipt);
      if (!blob) {
        if (typeof onToast === 'function') onToast(t('qc_toast_receipt_image_unsupported'), { type: 'warning' });
        return;
      }
      // Share filename + title from the sequential display number
      // (qcImageShareName — the same number the modal, the image and
      // the WhatsApp draft already show). The old filename/title read
      // the raw stored RCPT-… number, so the share sheet showed the
      // legacy "Payment Receipt RCPT-…" title. The PNG fallback below
      // reuses this variable, so the download name is fixed free.
      const { filename, title } = qcImageShareName(activeReceipt);
      const file = (typeof File === 'function') ? new File([blob], filename, { type: 'image/png' }) : null;

      let shared = false;
      if (file && typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          // The payload is { files, title } ONLY — the old `text`
          // field rode along with the files and made Android treat
          // the share as a mixed text+file share, which hides
          // image-only targets (WhatsApp) from the sheet. There was
          // never a `url` field here (the spec's wording was
          // inaccurate); `text` was the real extra payload.
          await navigator.share({ title, files: [file] });
          shared = true;
        } catch (shareErr) {
          if (shareErr.name === 'AbortError') return;
        }
      }

      if (!shared) {
        if (typeof URL !== 'undefined' && typeof document !== 'undefined') {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      }

      markReceiptShared(quickCollectReceiptKey(activeReceipt), {
        method: 'image',
        phone: activeReceipt.phone,
        customerId: activeReceipt.customerId,
        amount: activeReceipt.amount
      });

      renderActiveReceiptCard();

      if (typeof onToast === 'function') {
        onToast(t('qc_toast_receipt_image_ready'));
      }
    } catch (err) {
      if (typeof onToast === 'function') onToast(t('qc_toast_share_failed', null, { error: err.message }), { type: 'error' });
    }
  });

  // Print slip
  printReceiptBtn?.addEventListener('click', () => {
    window.print?.();
  });

  // #226: Bluetooth thermal print of the just-collected receipt. The button
  // stays hidden when Web Bluetooth is unavailable (system print remains).
  const bluetoothPrintBtn = document.getElementById('quickCollectBluetoothPrintBtn');
  if (bluetoothPrintBtn) {
    bluetoothPrintBtn.hidden = !isWebBluetoothAvailable();
    bluetoothPrintBtn.addEventListener('click', async () => {
      if (!activeReceipt) {
        if (typeof onToast === 'function') onToast(t('qc_toast_no_receipt_to_print'), { type: 'error' });
        return;
      }
      try {
        if (!thermalPrinter.isConnected()) await thermalPrinter.connect();
        const money = (v) => formatReceiptMoney(v);
        // SISP-121: a split collection prints the combined total with
        // one line per leg (the leg lines ride the slip's extra-lines
        // slot, the same channel SISP-43 ticket charges use).
        const split = activeReceipt.splitTender || null;
        // Plan 575: the eight parity rows. A split reads them off the
        // combined object (D6(a) — the tax is the distinct-bill sum,
        // Plan 557, never a per-leg sum, T14); a single receipt reads
        // them off itself. The split slip carries NO combined VER row
        // and NO loose-change row: VER is a per-leg stamp beside its
        // leg (D6(a)), and the loose-change credit lives per leg, not
        // on the combined object — the single-receipt path prints it.
        const slipTaxCents = split ? split.salesTaxCents : activeReceipt.salesTaxCents;
        const slipArea = split ? qcCardAreaDisplay(split.area) : (activeReceipt.area || '');
        const slipLateFee = split ? split.lateFee : activeReceipt.lateFee;
        const slipDepositOffset = split ? split.depositOffsetAmount : activeReceipt.depositOffsetAmount;
        const slipCreditTransfer = split ? split.creditTransferInAmount : activeReceipt.creditTransferInAmount;
        const slipPrepay = split ? split.prepay : activeReceipt.prepay;
        // Plan 575 (D7(a)): the VER stamp, `receipt.js:724` pattern
        // with `customerId: String(customerNumber)` (T7 — the QC
        // receipt's customerId is the internal id, never the number).
        // The receiptId is the PROFILE REPRINT's receipt number, NOT
        // the QC receipt's RCPT-… display number: the reprint derives
        // its number via generateReceiptNumber (receipt.js:329,
        // REC-…), so deriving from the RCPT-… number prints a code
        // that does NOT match the reprint for the same payment
        // (proven by probe: the two derivations differ). The
        // generated number here reproduces the reprint's number
        // exactly (same customerNumber + paymentDate + paymentId +
        // billMonth), so the printed code EQUALS the profile
        // reprint's code — the D7(a) acceptance, tested in G2.
        const slipVerificationCode = split ? '' : verificationStampText(receiptCodeForReceipt({
          receiptNumber: generateReceiptNumber({
            customerNumber: activeReceipt.customerNumber,
            paymentDate: activeReceipt.date,
            paymentId: activeReceipt.paymentId,
            billMonth: activeReceipt.month
          }),
          customerId: String(activeReceipt.customerNumber),
          paidAmount: activeReceipt.amount,
          paymentDate: activeReceipt.date
        }));
        const { bytes } = buildEscPosReceipt({
          businessName: 'Shahdara ISP',
          receiptNumber: formatReceiptDisplayNumber(activeReceipt) || '',
          customerName: activeReceipt.customerName || '',
          customerNumber: activeReceipt.customerNumber ? String(activeReceipt.customerNumber) : '',
          monthLabel: activeReceipt.billingMonth || activeReceipt.month || '',
          dateTimeLabel: formatQcReceiptDate(activeReceipt.date),
          amount: money(split ? split.totalReceived : activeReceipt.amount),
          // Plan 575 (D9(a)): the method row is the legs' methods
          // joined with ' + ' — the exact expression the image-share
          // path already uses — never the literal 'Split'.
          method: split ? split.legs.map(leg => leg.method).join(' + ') : (activeReceipt.method || ''),
          reference: split ? '' : (activeReceipt.transactionId || ''),
          area: slipArea,
          salesTax: typeof slipTaxCents === 'number' && slipTaxCents > 0 ? money(slipTaxCents / 100) : '',
          verificationCode: slipVerificationCode,
          lateFee: typeof slipLateFee === 'number' && slipLateFee > 0 ? money(slipLateFee) : '',
          depositOffset: typeof slipDepositOffset === 'number' && slipDepositOffset > 0 ? money(slipDepositOffset) : '',
          creditTransfer: typeof slipCreditTransfer === 'number' && slipCreditTransfer > 0 ? money(slipCreditTransfer) : '',
          prepayCoverage: slipPrepay && typeof slipPrepay.gross === 'number' && slipPrepay.gross > 0 ? money(slipPrepay.gross) : '',
          prepayDiscount: slipPrepay && typeof slipPrepay.discount === 'number' && slipPrepay.discount > 0 ? money(slipPrepay.discount) : '',
          looseChange: !split && typeof activeReceipt.advanceCreditGenerated === 'number' && activeReceipt.advanceCreditGenerated > 0 ? money(activeReceipt.advanceCreditGenerated) : '',
          // SISP-43: settled ticket charges print on the slip too.
          // Owner feature (2026-10-29): settled manual baqaya rides the
          // same slip rows with its own short label.
          // Plan 575 (D5(a)): a split leg rides the slot as THREE
          // rows — the leg row, then its TID row, then its VER stamp
          // row — one TID per leg, never both TIDs joined into one
          // Ref row (the probe proves the join eats the label to 'R'
          // and emits a 51-char line). The leg VER stamp is derived
          // from the leg's own receipt facts (D7(a)); the leg's
          // receiptNumber IS its permanent REC-… number (the combined
          // object carries receipt.permanentReceiptNumber), so the
          // stamp equals the leg receipt's own code.
          ticketCharges: split
            ? split.legs.flatMap(leg => {
                const legLabel = t('split_leg_label', null, { leg: leg.leg });
                const rows = [{
                  label: `${legLabel} · ${leg.method}`,
                  value: money(leg.amount)
                }];
                if (leg.transactionId) rows.push({ label: `Ref (${legLabel})`, value: leg.transactionId });
                const legStamp = verificationStampText(receiptCodeForReceipt({
                  receiptNumber: leg.receiptNumber,
                  customerId: String(activeReceipt.customerNumber),
                  paidAmount: leg.amount,
                  paymentDate: leg.date
                }));
                if (legStamp) rows.push({ label: `Verify (${legLabel})`, value: legStamp });
                return rows;
              })
            : [
            ...(activeReceipt.ticketCharges ?? []).map(line => ({
              label: `Murammat (${line.ticketId})`,
              value: money(line.amount)
            })),
            ...(activeReceipt.manualBaqayaSettlements ?? []).map(line => ({
              label: `Baqaya (${line.entryId})`,
              value: money(line.amount)
            }))
          ],
          // SISP-106: settled boost fees print on the slip too.
          addonCharges: (activeReceipt.addonCharges ?? []).map(line => ({
            label: `Boost (${line.boostId})`,
            value: money(line.amount)
          })),
          // SISP-126: the remainder waada line prints on the slip too.
          remainderWaadaLine: formatRemainderWaadaLine(activeReceipt) ?? '',
          // SISP-96: owner-configured footer lines on the slip too.
          footerLines: buildReceiptFooterLines(getReceiptFooter()),

          // Plan 565: the slip's balance due is the same canonical
          // remaining figure as the WhatsApp draft (payableRemaining
          // ?? newTotalDues ?? newBalanceDue ?? 0) — before, it read
          // payableRemaining ?? newBalanceDue, so a receipt without
          // payableRemaining fell back to the month-only figure
          // instead of the bills-only one the draft uses.
          balanceDue: money(split ? split.balanceDueCents / 100 : (activeReceipt.payableRemaining ?? activeReceipt.newTotalDues ?? activeReceipt.newBalanceDue ?? 0)),
          statusLabel: split ? split.status : (activeReceipt.isSettled ? 'PAID' : 'PARTIAL')
        });
        await thermalPrinter.print(bytes);
        if (typeof onToast === 'function') onToast(t('qc_toast_bluetooth_sent'));
      } catch (err) {
        if (typeof onToast === 'function') onToast(t('qc_toast_bluetooth_failed', null, { error: err?.message || err }), { type: 'error' });
      }
    });
  }

  // Collect Another loop — full reset to the picker (the next
  // customer). Extracted so the QC receipt-modal overhaul's Next
  // Customer button (§4.5.3) can call the same reset the old Collect
  // Another button did.
  function collectAnotherCustomer() {
    if (undoTimeoutId) {
      clearTimeout(undoTimeoutId);
      undoTimeoutId = null;
    }
    stopUndoCountdown();
    activeUndoContext = null;
    if (undoBtn) undoBtn.hidden = true;
    // Plan 435: looping back to the picker drops the reversal undo
    // with the rest of the save — the next save arms its own.
    disarmReversalUndo();
    showStep('pick');
    if (searchInput) searchInput.value = '';
    activeCustomerId = null;
    activeDefaults = null;
    activeReceipt = null;
    // Batch22 QC3: looping to the next customer drops any open
    // receipt editor with the receipt — never onto the next card.
    resetReceiptEditors(null);
    // Plan 449: looping back to the picker drops the second-connection
    // step with the rest of the save — the next save offers it afresh.
    secondConnectionRecorded = false;
    hideSecondConnectionStep();
    renderList();
    // Collect-next-after-success: the next pending customer must be
    // unmissable on the pick list. The modal itself barely scrolls
    // (its scrollHeight is ~its clientHeight) — the LIST container
    // is the scroller — so reset both to the top and bring the first
    // pending card into view. Guarded: with no pending customer left
    // the empty state is the answer and there is no card to scroll
    // to. The search focus below is kept; with the input already
    // visible it scrolls nothing.
    if (modal) modal.scrollTop = 0;
    if (customerListContainer) customerListContainer.scrollTop = 0;
    customerListContainer?.querySelector('.qc-customer-card')?.scrollIntoView?.({ block: 'nearest' });
    searchInput?.focus();
  }

  // QC receipt-modal overhaul (§4.5.3): the next-action row — Same
  // Customer (full-dues prefill, the old collect-again handler),
  // Next Customer (the full reset above), and the small Empty amount
  // text button (the old repeat-payment handler, empty amount). The
  // three handlers genuinely differ; the data hooks carry no new
  // element ids (fence §7.4). Null-guarded: the mock DOM returns null
  // for non-class selectors, so a missing button skips its wiring.
  modal.querySelector('[data-qc-same-customer]')?.addEventListener('click', () => {
    if (!activeCustomerId) return;
    openCustomerCollectionForm(activeCustomerId);
  });
  modal.querySelector('[data-qc-next-customer]')?.addEventListener('click', collectAnotherCustomer);
  modal.querySelector('[data-qc-empty-amount]')?.addEventListener('click', () => {
    if (!activeCustomerId) return;
    openCustomerCollectionForm(activeCustomerId, { emptyAmount: true });
  });

  // Done button
  doneCloseBtn?.addEventListener('click', closeModal);
  // QC receipt micro-polish (user instruction 2026-11-20): the header
  // ✕ is a true CLOSE on every step including success — a NAMED
  // REVERSAL of PR #1365 (the header ↩ used to run the same full reset
  // as the "Next Customer" button). The one-tap back-to-picker from
  // the header is gone; "Next Customer" still offers it. Done,
  // Escape, backdrop and phone Back are untouched.
  closeBtn?.addEventListener('click', closeModal);

  // Link to full transactions view
  goToTransactionsBtn?.addEventListener('click', () => {
    closeModal();
    const navCollectionBtn = document.querySelector('[data-mobile-nav="collection"]');
    const txView = document.getElementById('transactionsView');
    if (txView) {
      // Switch view and scroll
      const custView = document.getElementById('customersView');
      if (custView) custView.hidden = true;
      txView.hidden = false;
      txView.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  // Plan 426: the one-screen payment entry on the picker step — the
  // modal is already open, so this only switches steps.
  openOneScreenBtn?.addEventListener('click', () => { openOneScreen(); });

  // Plan 448: the end-of-day summary button on the picker step —
  // opening renders the summary from the fresh state, and the Close
  // button inside the panel hides it again. The Close listener is
  // delegated on the panel itself, so it survives every re-render.
  endOfDaySummaryBtn?.addEventListener('click', () => { toggleEndOfDaySummary(); });
  endOfDaySummaryEl?.addEventListener('click', (event) => {
    if (event?.target?.id === 'edsEndOfDaySummaryClose') {
      endOfDaySummaryEl.hidden = true;
      endOfDaySummaryBtn?.setAttribute('aria-expanded', 'false');
    }
  });

  // Plan 450: the new-customer quick-add on the picker step — the
  // button toggles the form; submit and cancel are delegated on the
  // form itself, so they survive every re-render of the fields.
  newCustomerBtn?.addEventListener('click', () => { toggleNewCustomerForm(); });
  newCustomerForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    submitNewCustomerQuickAdd();
  });
  newCustomerForm?.addEventListener('click', (event) => {
    if (event?.target?.id === 'ncaCancelButton') {
      newCustomerForm.hidden = true;
      newCustomerBtn?.setAttribute('aria-expanded', 'false');
      newCustomerBtn?.focus();
    }
  });

  // Wire bottom nav & More menu Collection tab triggers
  document.querySelectorAll('[data-mobile-nav="collection"], [data-mobile-more="collection"]').forEach(btn => {
    if (btn.dataset.wiredQuickCollect) return;
    btn.dataset.wiredQuickCollect = 'true';
    btn.addEventListener('click', (e) => {
      // Intercept on mobile/touch, open Quick Collect
      e.preventDefault();
      openModal();
    });
  });

  // Wire Quick Actions button if present
  document.querySelectorAll('[data-open-quick-collect]').forEach(btn => {
    if (btn.dataset.wiredQuickCollect) return;
    btn.dataset.wiredQuickCollect = 'true';
    btn.addEventListener('click', () => openModal());
  });

  return {
    open: openModal,
    close: closeModal,
    selectAndOpen: openCustomerCollectionForm,
    openOneScreen,
    prefillFromScan,
    isOpen: () => modal.hasAttribute('open') || modal.open,
    // Used by bulk-collect.js: read the live state and save through the same path as a single collection.
    getState: () => getState(),
    commitState: (nextState) => {
      const saved = commitSaveState(nextState);
      updateCounts();
      renderList();
      return saved;
    },
    refresh: () => { updateCounts(); renderList(); }
  };
}
