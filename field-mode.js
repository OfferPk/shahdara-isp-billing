/**
 * field-mode.js — SISP-5: 1-Thumb Mobile "Field Collection Mode".
 *
 * Problem: collecting cash on a motorcycle or at a shop in Shahdara/Barrian
 * requires ultra-fast single-handed operation without scrolling past charts
 * and engineering tabs.
 *
 * What this module is:
 * - A full-screen, high-contrast, distraction-free overlay opened from the
 *   header 🏍️ toggle (and the #/field-mode deep link): live search over
 *   customers with dues, an Area / Zone filter with a live remaining-cash
 *   target, and large 1-tap action cards per customer (min-height 48px).
 *
 * REUSE, DO NOT FORK (the critical integration rule):
 * - Cash Full / shop buttons record through the EXISTING Quick Collect path
 *   (executeQuickCollection -> core addPayment). That keeps SISP-2 bill-cycle
 *   arrears/advance allocation, SISP-4 kist lines and the SISP-3 full-payment
 *   Waada auto-clear exactly as the Collect screen behaves. Shop methods
 *   ('Cash at Waseem Abbasi shop', 'Cash at Hassan shop', 'Cash at Balla
 *   shop' — SISP-86 full parity) are picked up by the SISP-1 shop-settlement
 *   ledger automatically, because it derives collectors from recorded
 *   payment methods.
 * - Waada chips reuse the SISP-3 pure flow (computeWaadaChipDate +
 *   setCustomerWaada on the customer record, same fields, same auto-clear).
 * - The WA Receipt link reuses the Quick Collect Urdu/English WhatsApp draft
 *   (formatQuickCollectWhatsAppReceipt -> wa.me URL). It only OPENS the
 *   draft; nothing is sent automatically.
 *
 * The 2-tap workflow (spec criterion): tap 1 selects a customer card from
 * the (searched/filtered) list, tap 2 hits Cash Full — the receipt card with
 * the WA Receipt link appears immediately. No confirmation dialog sits in
 * between: that is what "1-tap" means here.
 *
 * SISP-31 (Field Collection Mode 2.0) adds, without touching the SISP-5
 * collection path above: (1) bilingual instant search — the pending list
 * is filtered locally by filterFieldModeEntries(), matching Roman fields
 * plus customer.nameUrdu and the urdu-names.js transliteration, so an Urdu
 * query and its Roman equivalent return the same card; (2) a 1-tap
 * 58mm Slip button on the receipt card that calls the host's onPrint58mm
 * callback (the app wires it to the EXISTING printPaymentReceipt
 * format 'thermal-58' path — no second printer); (3) a live
 * "Collected Today in <zone>" pill (houses + cash, derived from today's
 * recorded payments) rendered under the zone target line on every render,
 * so it updates immediately after a collection.
 *
 * SISP-41 adds, on the same receipt card and the same no-dead-button rule:
 * a 1-tap 🖼️ PNG Receipt button that calls the host's onPngReceipt
 * callback (the app wires it to the EXISTING downloadPngReceipt path —
 * the SISP-6 stamped PNG via generateReceiptPNG + shareOrDownloadPng).
 * The button renders only when the host supplies onPngReceipt.
 *
 * SISP-79 adds a 🎯 "Likely to Pay Today" toggle chip beside the zone
 * chips: payment-day-advisor.js derives each customer's habitual pay
 * window (median payment day-of-month ± 1, from non-voided receipts
 * only) and, while the toggle is on, the list shows only customers
 * whose window contains today's day-of-month — the collector's round
 * starts with the people most likely to hand over money today. Cards
 * whose window contains today carry a 🎯 marker even when the toggle
 * is off, and the collect sheet prints the customer's usual window.
 * Read-only: the advisor never writes to any record, and a customer
 * with fewer than 2 qualifying payments has no habit and is never
 * surfaced by the filter.
 *
 * SISP-65 adds a 1-tap [🔊 Speak Due] button on the collection sheet
 * (dues + advance): it speaks the customer's name and net due aloud
 * through the device's OFFLINE window.speechSynthesis — no network, no
 * service. The spoken string is a pure formatter (formatSpeakDueText)
 * fed by fieldModeCustomerStatus, i.e. the SAME allocation-engine
 * figures the cards print — never a second balance computation. The
 * speaker (speakTextAloud) is a safe no-op when speech is unavailable:
 * it returns false and never throws, and the sheet then toasts the
 * exact text instead, so the button is never a dead end. The profile
 * heading carries the same button (profile-ui.js speakDueButtonMarkup,
 * bound in app.js to speakCustomerDue).
 *
 * SEARCH FIX (owner report 2026-10-29, "name search kro tu ni ataa"):
 * the list used to be built ONLY from the 'all-dues' pending list, so a
 * fully-paid customer could never be found by search — when the whole
 * ledger was paid up, Field Mode showed "0 customers" for any name. The
 * SISP-31 matcher itself was never the problem (on the full list it
 * finds the same customer). Locked behaviour now: with NO query the
 * default view stays dues-only exactly as designed; WITH a query,
 * searchFieldModeEntries() matches against ALL unarchived customers, so
 * a paid customer shows up (green/paid card), and his sheet offers the
 * Advance path in this same flow (collectFieldModeAdvance — the PR #488
 * machinery: executeQuickCollection with kind 'advance', the exact call
 * the Quick Collect sheet's Advance checkbox makes, so the stored
 * record, receipt card and advance balance are identical). Result cards
 * are colour-coded from the engine's real figures
 * (fieldModeCustomerStatus): RED strip = dues pending, YELLOW = unused
 * advance credit waiting, GREEN = fully paid; precedence dues >
 * advance > paid, because a customer can genuinely hold both (a later
 * month overpaid while an earlier month is unpaid — the allocation
 * engine never flows credit backward), and money owed is the truth the
 * collector must act on; the waiting credit still prints on the card.
 *
 * SISP-133 adds, again display-only: a 1-tap shift filter over the
 * customers' preferred collection visit window (preferredVisitWindow,
 * visit-time-window.js) — chips for All times / Morning / Afternoon /
 * Evening / Weekend, where 'anytime' customers appear under every
 * shift — plus a "Now match first" toggle that floats customers whose
 * window matches the current moment to the top, and a 🕐 window label
 * on cards that recorded a preference. Filtering and sorting are pure
 * (visit-time-window.js) and never write a record.
 * SISP-92 adds, on the same list and the same no-dead-button rule: a
 * "📍 Nearest first" toggle that captures the rider's live position
 * (gps-pin-helper.js captureCurrentPosition — fail-safe: denial or an
 * unsupported device just toasts and keeps the normal order) and sorts
 * the visible entries by their customer's stored GPS pin via
 * sortEntriesByNearest (Haversine meters). Customers without a pin sort
 * last with NO distance label — a distance prints only when it was
 * really computed. The sort layers on top of the existing search + zone
 * filter; it never changes which customers are visible.
 * SISP-168 (Nearby Unpaid Neighbor Prompt): after a successful
 * collect() the controller asks nearby-unpaid-hint.js — on the
 * POST-payment state — for up to 3 OTHER unpaid active subscribers on
 * the same pole, the same upstreamCustomerId chain, or the same
 * splitter box, and renders them as a dismissible card above the
 * customer list (never over the receipt panel). Tapping a hint row is
 * the ordinary selectCustomer() seam, so the neighbour's collect sheet
 * opens exactly as if his list card had been tapped. The hints are
 * session display state only: recomputed fresh by every collection,
 * cleared by selection / dismiss / close, and never persisted.
 * FU2 (Field Mode Change Package, follow-up to PR #507): the collect
 * sheet AND the advance sheet carry the same Change Package row the
 * Quick Collect payment step has — current package + the real catalogue
 * picker — and applying it rides the EXACT same pure path,
 * changeCustomerPackage from nav-quick-collect.js (updateCustomerProfile
 * audit + current-month bill create/reprice via the core writers; FREE
 * never billed, paused month never billed, same package = no-op, kist
 * preserved, payments untouched). There is deliberately NO second
 * repricing implementation here: changeFieldModePackage() only adapts
 * the sheet's entry shape to that one function, the picker markup only
 * mirrors the QC row (same qcpkg_* strings, both languages), and after
 * the host saves, the sheet simply re-renders — the dues line and the
 * Cash Full / shop amounts are recomputed from the engine as always, so
 * the operator collects at the new fee without leaving Field Mode. The
 * success toast carries the same Undo (restores the exact pre-change
 * state), via the host's onToast(msg, opts) contract.
 *
 * Pure helpers are DOM-free and unit-tested; setupFieldMode() is the DOM
 * controller (returns a no-op controller outside a browser, mirroring
 * setupQuickCollectModal's fallback).
 */

import {
  getPendingCollectionCustomers,
  executeQuickCollection,
  formatQuickCollectWhatsAppReceipt,
  formatRemainderWaadaLine,
  getPakistanLocalDate,
  changeCustomerPackage
} from './nav-quick-collect.js';
import { PAYMENT_METHODS, formatPKR, calculatePaymentAllocations, manualBaqayaOutstandingCents, whatsappPhoneFor, findDuplicatePaymentReference, isDigitalPaymentMethod } from './core.js';
import { BILL_PACKAGES, effectiveBillPackage } from './package-catalog.js';
import { isBillingPaused } from './pause-billing.js';
import { findDuplicatePayment, askDuplicatePayment, recordDuplicateTidDecision } from './duplicate-payment-guard.js';
import { confirmNotBackdated } from './backdated-entry-guard.js';
import { LARGE_CASH_DEFAULT_THRESHOLD_CENTS } from './large-cash-approval.js';
import { receiptChannelPreference, receiptLangPreference } from './receipt-preferences.js';
import { looseChangeSuggestions, isLooseChangeTender } from './loose-change-credit.js';
import { t } from './nav-language.js';
import { dsIcon } from './ds-icons.js';
import { advanceBalanceCents, advanceTargetMonthOptions, defaultAdvanceTargetMonth, advancePaymentTargetMonth } from './advance-payment.js';
import { canonicalMohalla } from './phase3.js';
import { paymentDayHabit, habitCoversDay, filterLikelyToPayEntries } from './payment-day-advisor.js';
import { buildSameNameIndex, sameNameBadgeHtml } from './name-disambiguator.js';
import { transliterateRomanToUrdu } from './urdu-names.js';
// QC-2: the existing dues-recovery score surfaced on the Field Mode
// cards, via the shared priority helpers.
import { buildSmartDuesRecovery } from './owner-insights.js';
import {
  QC2_HIGH_BALANCE_TIER_LABEL_KEYS,
  qc2CardPriority,
  qc2PriorityByCustomerId,
} from './qc2-priority.js';
import { buildNearbyUnpaidHints } from './nearby-unpaid-hint.js';
import { fuzzyCustomerNameMatches, sanitizeSearchAliases } from './fuzzy-alias-search.js';
import {
  computeWaadaChipDate,
  computeRemainderWaada,
  remainderWaadaChipDates,
  getWaadaTodayString,
  isWaadaDateInPast,
  setCustomerWaada,
  clearCustomerWaada,
  waadaBadgeLabel
} from './waada-queue.js';
import { setLiveWaada } from './waada-write.js';
import {
  CONTACT_CHANNELS,
  contactBadgeHtml,
  contactChannelLabel,
  contactMarkedMessage,
  contactedToday,
  markContactedLabel,
  stampContact
} from './contact-cooldown-tracker.js';
import {
  VISIT_SHIFT_FILTERS,
  VISIT_WINDOW_LABEL_KEYS,
  customerVisitWindow,
  filterByVisitShift,
  sortByVisitWindowNowMatch
} from './visit-time-window.js';
import { captureCurrentPosition, formatGpsDistance, sortEntriesByNearest } from './gps-pin-helper.js';
import { shopCollectorMethods } from './shop-settlement.js';
import {
  getFieldRouteOutcomes,
  getFieldRouteNotes,
  saveFieldRouteOutcome,
  saveFieldRouteNote,
} from './nav-collection-rounds.js';

// Lower-half 7 fixes: compact shift labels for the one-row strip —
// the long i18n values stay for the profile form select, the reminder
// line and the card visit-note, so the chips use short keys instead.
const VISIT_SHIFT_SHORT_LABEL_KEYS = Object.freeze({
  all: 'visitwin_all_shifts_short',
  morning_9_1: 'visitwin_morning_short',
  afternoon_1_5: 'visitwin_afternoon_short',
  evening_after_5: 'visitwin_evening_short',
  weekend_only: 'visitwin_weekend_short',
});

// Lower-half 7 fixes: the Waada date as the card shows it — day +
// short month ("13 Nov"), in both languages (the ISO date it
// replaces was language-neutral too). The shared waadaBadgeLabel
// keeps returning the ISO string; only this render formats it.
const WAADA_DAY_MONTHS = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

// Damaged-shape guards: strict money (bool/hex never money, Urdu digits
// and commas are), invisible/bidi text stripped, placeholder places and
// duplicate rows never inflate a target or a collected counter.
const fmFoldDigits = value => String(value ?? '').replace(/[\u06F0-\u06F9\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) % 16));
const fmCleanText = value => (typeof value === 'string' || typeof value === 'number'
  ? String(value).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/\s+/g, ' ').trim()
  : '');
const fmStrictAmount = value => {
  if (typeof value === 'boolean' || value === null || value === undefined) return null;
  const text = typeof value === 'string' ? fmFoldDigits(value).trim().replace(/,/g, '') : value;
  if (typeof text === 'string' && !/^-?\d+(\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
};
const fmDueAmount = value => {
  const number = fmStrictAmount(value);
  return number !== null && number > 0 ? Math.round(number * 100) / 100 : 0;
};
const fmFoldBool = value => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', '1'].includes(value.trim().toLowerCase()));
const fmDedupeEntries = entries => {
  const seen = new Set();
  return (Array.isArray(entries) ? entries : []).filter(entry => {
    const id = fmCleanText(entry?.id);
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};
const fmCollectedCash = (customer, todayStr) => {
  let cash = 0;
  let paidToday = false;
  const seenPayments = new Set();
  for (const bill of customer?.bills ?? []) {
    for (const payment of bill?.payments ?? []) {
      if (fmFoldDigits(payment?.date).trim() !== todayStr || fmFoldBool(payment?.voided)) continue;
      const paymentId = fmCleanText(payment?.id);
      if (paymentId && seenPayments.has(paymentId)) continue;
      if (paymentId) seenPayments.add(paymentId);
      paidToday = true;
      cash += fmDueAmount(payment?.amount);
    }
  }
  return { paidToday, cash };
};
function formatWaadaDayMonth(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof isoDate === 'string' ? isoDate : '');
  if (!m) return isoDate;
  return `${Number(m[3])} ${WAADA_DAY_MONTHS[Number(m[2]) - 1]}`;
}

/** Deep link that opens field mode, mirroring #/bulk-collect. */
export const FIELD_MODE_HASH = '#/field-mode';
// QC-1: Not Available marking in Field Mode — the four reasons the
// collector picks at the door. The outcome values reuse the route
// sheet's vocabulary (not_home / promised / refused) plus the new
// call_later; the labels are the user's own words. `label` is the
// stable English string (used by the mark record and the tests);
// the sheet renders t(labelKey) so the operator sees his language.
export const FIELD_NOT_AVAILABLE_REASONS = Object.freeze([
  { outcome: 'not_home', icon: '🚪', labelKey: 'fmna_reason_not_home', label: 'Home Closed' },
  { outcome: 'promised', icon: '🤝', labelKey: 'fmna_reason_promised', label: 'Payment Promised' },
  { outcome: 'refused', icon: '✕', labelKey: 'fmna_reason_refused', label: 'Refused to Pay' },
  { outcome: 'call_later', icon: '📞', labelKey: 'fmna_reason_call_later', label: 'Call Later' },
]);

export function fieldNotAvailableReason(outcome) {
  if (typeof outcome !== 'string') return null;
  const folded = outcome.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return FIELD_NOT_AVAILABLE_REASONS.find((r) => r.outcome === folded) ?? null;
}

// The visible mark for one customer today, or null:
// { outcome, icon, label, labelKey, note }. The note falls back to
// the notes map exactly like the route sheet (outcome note first,
// then the per-day note).
export function fieldNotAvailableMark(outcomesMap, notesMap, customerId) {
  const id = fmCleanText(customerId);
  const record = outcomesMap?.[customerId] ?? outcomesMap?.[id]
    ?? Object.entries(outcomesMap ?? {}).find(([key]) => fmCleanText(key) === id)?.[1];
  if (!record || typeof record !== 'object') return null;
  const reason = fieldNotAvailableReason(record.outcome);
  if (!reason) return null;
  const note = fmCleanText(record.note ?? record.visitNote)
    || fmCleanText(notesMap?.[customerId] ?? notesMap?.[id]);
  return { outcome: reason.outcome, icon: reason.icon, label: reason.label, labelKey: reason.labelKey, note };
}

// Skip-this-round: marked stops sort to the bottom of the working
// list (stable — unmarked order and marked relative order are both
// kept), so the round works top-down past them. They stay visible
// with their badge and stay findable by search; the round resets at
// midnight because the outcome/note stores are date-scoped (QC-8
// owns history). Returns a new array; the input is untouched.
export function sortFieldModeEntriesWithNotAvailableLast(entries, outcomesMap) {
  const list = Array.isArray(entries) ? [...entries] : [];
  const isMarked = (entry) => fieldNotAvailableReason(outcomesMap?.[entry?.id]?.outcome) !== null;
  const unmarked = list.filter((entry) => !isMarked(entry));
  const marked = list.filter((entry) => isMarked(entry));
  return [...unmarked, ...marked];
}

// Records a Not Available mark: the outcome AND the short note, in
// the two existing date-scoped route stores (the route sheet writes
// the same pair). Writes no payment, touches no bill, dues or
// customer record, adds no store key. Unknown reasons and blank ids
// write nothing and return null.
export function saveFieldNotAvailableMark(customerId, outcome, note, storage, dateStr) {
  const reason = fieldNotAvailableReason(outcome);
  if (!reason || customerId == null || String(customerId).trim() === '') return null;
  const trimmedNote = String(note ?? '').trim();
  const record = saveFieldRouteOutcome(customerId, { outcome: reason.outcome, note: trimmedNote }, storage, dateStr);
  saveFieldRouteNote(customerId, trimmedNote, storage, dateStr);
  return record;
}

export function clearFieldNotAvailableMark(customerId, storage, dateStr) {
  if (customerId == null || String(customerId).trim() === '') return null;
  saveFieldRouteOutcome(customerId, 'pending', storage, dateStr);
  saveFieldRouteNote(customerId, '', storage, dateStr);
  return { outcome: 'pending' };
}

// A real payment supersedes a stale not-available mark: the visit
// DID end in money, so the stop must read 'paid' (the route sheet
// derives the same from its collected stops). The note is kept —
// it is the collector's record of the visit, not of the outcome.
// No mark, or an already-paid outcome: no write, returns the
// current record (null when there is none). Dispute / no-answer
// outcomes are left alone — they are not QC-1 marks.
export function markFieldVisitPaid(customerId, storage, dateStr) {
  const outcomes = getFieldRouteOutcomes(storage, dateStr);
  const record = outcomes?.[customerId];
  if (!record || typeof record !== 'object') return null;
  if (record.outcome === 'paid' || record.outcome === 'partial') return record;
  if (!fieldNotAvailableReason(record.outcome)) return record;
  const note = String(record.note ?? record.visitNote ?? '').trim();
  return saveFieldRouteOutcome(customerId, { outcome: 'paid', note }, storage, dateStr);
}

/** Zone-filter value meaning "every area/zone". */
export const FIELD_MODE_ALL_ZONES = 'all';

/** True for the field-mode route: #/field-mode (also #field-mode). */
export function isFieldModeHash(hash = '') {
  const raw = String(hash ?? '').trim().toLowerCase().replace(/^#\/?/, '').replace(/[?].*$/, '').replace(/\/+$/, '');
  return raw === 'field-mode';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Location text that is NOT a real place (the pending-list entries carry
 * area: 'Unassigned' as a placeholder). Treated as empty so the mohalla
 * fallback below can apply.
 */
function realLocationText(value) {
  const text = fmCleanText(value);
  return text && !['unassigned', 'unknown', 'null', 'undefined', 'n/a', 'none', '-'].includes(text.toLowerCase()) ? text : '';
}

/**
 * Area / Zone label for one customer, following the app's own Area
 * Analytics rule: explicit area, else mohalla. Returns { key, label };
 * customers with neither fall back to 'Unassigned'.
 */
export function fieldModeZoneOf(customer) {
  const area = canonicalMohalla(realLocationText(customer?.area))
    ?? canonicalMohalla(realLocationText(customer?.mohalla));
  if (area) return { key: area.key, label: area.label };
  return { key: '__unassigned__', label: 'Unassigned' };
}

/**
 * Groups pending-collection entries by area/zone (derived from the live
 * customer records when available, else from the entry's own area/mohalla
 * fields — never from a hardcoded list, so new areas appear on their own).
 * Returns [{ key, label, count, totalDues, entries }], biggest target first.
 */
export function groupFieldModeZones(state, pendingEntries) {
  const customers = new Map((state?.customers ?? []).map(c => [c.id, c]));
  const groups = new Map();
  for (const entry of fmDedupeEntries(pendingEntries)) {
    const zone = fieldModeZoneOf(customers.get(entry.id) ?? entry);
    let group = groups.get(zone.key);
    if (!group) {
      group = { key: zone.key, label: zone.label, count: 0, totalDues: 0, entries: [] };
      groups.set(zone.key, group);
    }
    group.count += 1;
    group.totalDues = Math.round((group.totalDues + fmDueAmount(entry.totalDues)) * 100) / 100;
    group.entries.push(entry);
  }
  return [...groups.values()].sort((a, b) => b.totalDues - a.totalDues || a.label.localeCompare(b.label));
}

/** Live remaining-cash target for a list of pending entries. */
export function fieldModeZoneSummary(entries) {
  const list = fmDedupeEntries(entries);
  return {
    count: list.length,
    totalDues: Math.round(list.reduce((sum, e) => sum + fmDueAmount(e?.totalDues), 0) * 100) / 100
  };
}

// ============================================================================
// SISP-31: bilingual search + zone "Collected Today" counter
// ============================================================================

/**
 * Normalizes Urdu-script text for substring matching: NFKC, then folds the
 * Arabic-script variants a phone keyboard may produce into the forms the
 * urdu-names.js transliterator emits (Arabic Yeh ي -> Urdu Yeh ی, Arabic
 * Kaf ك -> Urdu Kaf ک), and strips harakat, tatweel and zero-width joiners
 * so "راجہ" matches whether or not the user typed diacritics. Whitespace
 * is collapsed but kept: multi-word names still match word by word.
 */
export function normalizeUrduText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[\u064A\u06CC]/g, '\u06CC')
    .replace(/[\u0643\u06A9]/g, '\u06A9')
    .replace(/[\u064B-\u0652\u0670\u0640\u200C\u200D]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasUrduScript(text) {
  return /[\u0600-\u06FF]/.test(String(text ?? ''));
}

/**
 * SISP-31 bilingual match for one pending entry. The Roman path is EXACTLY
 * the Quick Collect matcher's fields (name, customer number with/without
 * '#', phone, area, mohalla, address) so no Roman search regresses. The
 * Urdu path additionally matches:
 *   - the customer's saved nameUrdu override, and
 *   - the urdu-names.js transliteration of the Roman name, area and
 *     mohalla — so typing علی finds a customer whose Roman name
 *     contains "Ali" even when no nameUrdu was ever saved, and typing
 *     بریاں finds a Barrian customer.
 * A Roman query can never match Urdu-only text (there is no Urdu->Roman
 * transliterator), but the Roman name field covers the same customer, so
 * typing "Raja" and typing "راجہ" return the same card.
 */
export function fieldModeSearchMatches(entry, customer, query) {
  const raw = fmCleanText(query);
  if (!raw) return true;
  const romanQuery = fmFoldDigits(raw).normalize('NFKC').toLowerCase();
  const digitQuery = romanQuery.replace(/[^0-9]/g, '');
  const record = customer ?? entry ?? {};
  const romanFields = [
    entry?.name, record?.name,
    // SISP-165: father / reference name + aliases join the plain
    // substring fields exactly like the name itself.
    record?.fatherOrReferenceName,
    ...sanitizeSearchAliases(record?.searchAliases),
    entry?.customerNumber, record?.customerNumber,
    entry?.phone, record?.phone,
    entry?.area, record?.area,
    entry?.mohalla, record?.mohalla,
    entry?.address, record?.address
  ];
  const numStr = fmFoldDigits(entry?.customerNumber ?? record?.customerNumber ?? '');
  if (numStr && (`#${numStr}`.toLowerCase().includes(romanQuery))) return true;
  if (digitQuery.length >= 3) {
    const phoneDigits = fmFoldDigits(entry?.phone ?? record?.phone ?? '').replace(/[^0-9]/g, '');
    if ((phoneDigits && phoneDigits.includes(digitQuery)) || numStr.replace(/[^0-9]/g, '') === digitQuery) return true;
  }
  for (const field of romanFields) {
    if (field != null && fmFoldDigits(field).toLowerCase().includes(romanQuery)) return true;
  }
  // SISP-165: the father's/reference name and the search aliases are
  // findable in the field too, and Roman-Urdu spelling variants match
  // phonetically ("Fesal" finds "Faisal", "M. Aslam" finds
  // "Muhammad Aslam") — one matcher, shared with the Customers list.
  if (fuzzyCustomerNameMatches(record, raw)) return true;
  if (!hasUrduScript(raw)) return false;
  const urduQuery = normalizeUrduText(raw);
  if (!urduQuery) return false;
  const urduCandidates = [
    record?.nameUrdu,
    // SISP-165: Urdu-script father names / aliases match by the same
    // plain contains path (the phonetic canonicalizer is Latin-only).
    record?.fatherOrReferenceName,
    ...sanitizeSearchAliases(record?.searchAliases),
    transliterateRomanToUrdu(record?.name ?? entry?.name),
    transliterateRomanToUrdu(record?.area ?? entry?.area),
    transliterateRomanToUrdu(record?.mohalla ?? entry?.mohalla)
  ];
  return urduCandidates.some(text => text && normalizeUrduText(text).includes(urduQuery));
}

/**
 * Applies the SISP-31 bilingual filter to a pending-entries list. `customers`
 * is the live customer array (or a Map keyed by id) used for nameUrdu and
 * transliteration lookups. An empty query returns the list unchanged.
 */
export function filterFieldModeEntries(entries, customers, query) {
  const list = Array.isArray(entries) ? entries : [];
  if (!String(query ?? '').trim()) return [...list];
  const byId = customers instanceof Map
    ? customers
    : new Map((Array.isArray(customers) ? customers : []).map(c => [c.id, c]));
  return list.filter(entry => fieldModeSearchMatches(entry, byId.get(entry.id) ?? entry, query));
}

/**
 * SISP-31 zone "Collected Today" counter, computed LIVE from recorded
 * payments (never from a stored summary, so it can never go stale): for
 * the given zone key ('all' = every zone), houses = distinct customers
 * with at least one payment dated todayStr (Pakistan-local YYYY-MM-DD),
 * cash = the sum of those payments in PKR. Archived customers are
 * included: a payment recorded today is collected today even if the
 * profile was archived afterwards.
 */
export function fieldModeCollectedToday(state, zoneKey, todayStr) {
  const houses = new Set();
  let cash = 0;
  const seenCustomers = new Set();
  for (const customer of state?.customers ?? []) {
    const customerId = fmCleanText(customer?.id);
    if (customerId && seenCustomers.has(customerId)) continue;
    if (customerId) seenCustomers.add(customerId);
    if (zoneKey !== FIELD_MODE_ALL_ZONES && fieldModeZoneOf(customer).key !== zoneKey) continue;
    const collected = fmCollectedCash(customer, todayStr);
    cash += collected.cash;
    if (collected.paidToday) houses.add(customer.id);
  }
  return { houses: houses.size, cash: Math.round(cash * 100) / 100 };
}

/**
 * SISP-175: the Mohalla-card grouping rule, shared verbatim with the
 * dashboard cards (customer-search-filter.js buildMohallaUserCounts):
 * canonicalMohalla over (mohalla || area), so spelling variants such as
 * "Bani", "BANII" and "MOHALLA BANI" are ONE mohalla. Field Mode 6
 * fixes (user decision 2026-12-06) folds the zone rule the same way:
 * fieldModeZoneOf above now also canonicalizes with canonicalMohalla
 * (alias folding, so "Kishti"/"Kishtii" and "Chamyaa"/"Chamyaaa" are
 * ONE zone chip each) — the deliberate design this comment used to
 * state (one mohalla spanning several zone chips) is superseded. The
 * two rules still differ in preference: the zone rule prefers `area`
 * over `mohalla`, this one prefers `mohalla` over `area`. The mohalla
 * filter below is the dashboard card's own scope — it answers "show me
 * exactly this card's customers" without redefining zones. The live
 * customer record wins over the entry's snapshot fields, exactly like
 * groupFieldModeZones resolves zones. Stored customer values are
 * untouched: the fold happens at render time only, never on write.
 */
export function fieldModeEntryMohalla(entry, customer) {
  const source = customer ?? entry ?? {};
  return canonicalMohalla(source.mohalla || source.area || '');
}

/**
 * SISP-175: entries belonging to one mohalla under the card rule.
 * `mohalla` is any spelling of the mohalla (the card's stored value is
 * the normal input); a blank/unresolvable mohalla matches nothing.
 * `customers` may be an array or an id->customer Map.
 */
export function filterFieldModeEntriesByMohalla(entries, customers, mohalla) {
  const target = canonicalMohalla(mohalla ?? '');
  const list = Array.isArray(entries) ? entries : [];
  if (!target) return [];
  const byId = customers instanceof Map
    ? customers
    : new Map((Array.isArray(customers) ? customers : []).map(c => [c.id, c]));
  return list.filter(entry => fieldModeEntryMohalla(entry, byId.get(entry.id))?.key === target.key);
}

/**
 * SISP-175: fieldModeCollectedToday under the mohalla-card scope — same
 * live derivation (payments dated todayStr, archived included: money
 * collected today was collected today), but the customer set is the
 * card's population (canonicalMohalla over mohalla || area) instead of
 * a field-mode zone.
 */
export function fieldModeCollectedTodayForMohalla(state, mohalla, todayStr) {
  const target = canonicalMohalla(mohalla ?? '');
  const houses = new Set();
  let cash = 0;
  if (!target) return { houses: 0, cash: 0 };
  const seenCustomers = new Set();
  for (const customer of state?.customers ?? []) {
    const customerId = fmCleanText(customer?.id);
    if (customerId && seenCustomers.has(customerId)) continue;
    if (customerId) seenCustomers.add(customerId);
    if (fieldModeEntryMohalla(null, customer)?.key !== target.key) continue;
    const collected = fmCollectedCash(customer, todayStr);
    cash += collected.cash;
    if (collected.paidToday) houses.add(customer.id);
  }
  return { houses: houses.size, cash: Math.round(cash * 100) / 100 };
}

/**
 * Shop payment methods from the app's own PAYMENT_METHODS, one entry per
 * DISTINCT canonical shop collector via shop-settlement's
 * shopCollectorMethods (Waseem Abbasi and Hassan today — the old
 * Hassan/Balla split is ONE shop since OWNER-CASH-SHOP — and any future
 * "Cash at X shop" method automatically). Each entry is { method, short }
 * where short is the collector name for the button label and method is
 * the canonical method string recorded for that shop.
 */
export function fieldModeShopMethods() {
  return shopCollectorMethods(PAYMENT_METHODS)
    .map(({ shop, method }) => ({ method, short: shop.replace(/\s+Shop$/, '') || method }));
}

/**
 * Arguments for a full-pending collection through the existing Quick Collect
 * path: ONE payment of the customer's total dues on the earliest unpaid
 * month. The allocation engine forwards any excess month by month, so all
 * priced bills settle (same as paying each month in turn).
 */
export function fieldModeFullPaymentArgs(entry, method, todayStr) {
  return {
    customerId: entry.id,
    month: entry.targetMonth,
    amount: entry.totalDues,
    date: todayStr,
    method
  };
}

/**
 * Records a full-pending payment through executeQuickCollection and builds
 * the WhatsApp receipt draft. Returns { nextState, receipt, whatsapp }.
 * Throws when the entry has no pending balance or the method is invalid
 * (executeQuickCollection validates both).
 */
export function collectFieldModePayment(state, entry, method, referenceDate = new Date()) {
  if (!entry || !(Number(entry.totalDues) > 0)) {
    throw new Error('No pending balance for this customer.');
  }
  const today = getPakistanLocalDate(referenceDate);
  const { nextState, receipt } = executeQuickCollection(
    state,
    fieldModeFullPaymentArgs(entry, method, today),
    referenceDate
  );
  // SISP-118: the WA Receipt draft targets the customer's WhatsApp
  // number when one is recorded (the seam falls back to primary phone).
  // SISP-91: the WhatsApp draft renders in the customer's saved receipt
  // language when one is set (the preference wins over the default).
  const customer = nextState.customers.find(c => c.id === entry.id);
  return { nextState, receipt, whatsapp: formatQuickCollectWhatsAppReceipt(receipt, { whatsappPhone: customer ? whatsappPhoneFor(customer) : '', lang: receiptLangPreference(customer) }) };
}

/**
 * SISP-116: records a "khula paisa" loose-change collection — the
 * customer tendered round notes above his total dues, and the change
 * stays as his advance credit. The tender MUST be one of the chip's
 * own round-up suggestions for the dues (looseChangeSuggestions), so
 * this path can never become a back-door arbitrary-amount recorder.
 * The payment itself is an ordinary untagged collection through the
 * EXISTING executeQuickCollection: the allocation engine derives the
 * excess as unapplied credit (advanceBalanceCents) — nothing is
 * stamped, so the receipt, the Doctor and a later void all treat it
 * exactly like a typed overpayment. Returns { nextState, receipt,
 * whatsapp } like collectFieldModePayment.
 */
export function collectFieldModeLooseChange(state, entry, method, tenderedAmount, referenceDate = new Date()) {
  if (!entry || !(Number(entry.totalDues) > 0)) {
    throw new Error('No pending balance for this customer.');
  }
  const tendered = Number(tenderedAmount);
  if (!isLooseChangeTender(entry.totalDues, tendered)) {
    throw new Error('Choose one of the round-note amounts offered for this balance.');
  }
  const today = getPakistanLocalDate(referenceDate);
  const { nextState, receipt } = executeQuickCollection(
    state,
    { ...fieldModeFullPaymentArgs(entry, method, today), amount: tendered },
    referenceDate
  );
  return { nextState, receipt, whatsapp: formatQuickCollectWhatsAppReceipt(receipt) };
}

/**
 * Voice payment (Option 1): records a SPOKEN amount through the same
 * executeQuickCollection path as the loose-change tender — the
 * loose-change pattern, but the amount is the parsed voice amount
 * (any whole rupees up to the dues, not a round-note chip) and the
 * month is the spoken month when one was given (else the earliest
 * unpaid month). The voice gate already checked amount <= dues and
 * the month is open; this function re-checks both, so a direct caller
 * can never record an overpayment or a closed month through it.
 * Returns { nextState, receipt, whatsapp } like collectFieldModePayment.
 */
export function collectFieldModeVoicePayment(state, entry, method, amount, month, transactionId, referenceDate = new Date()) {
  if (!entry || !(Number(entry.totalDues) > 0)) {
    throw new Error('No pending balance for this customer.');
  }
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > Number(entry.totalDues)) {
    throw new Error('Spoken amount is not within this customer’s dues.');
  }
  const targetMonth = month || entry.targetMonth;
  const today = getPakistanLocalDate(referenceDate);
  const { nextState, receipt } = executeQuickCollection(
    state,
    {
      ...fieldModeFullPaymentArgs(entry, method, today),
      amount: parsedAmount,
      month: targetMonth,
      transactionId: transactionId || undefined,
    },
    referenceDate
  );
  return { nextState, receipt, whatsapp: formatQuickCollectWhatsAppReceipt(receipt) };
}

/**
 * SEARCH FIX: name search across ALL unarchived customers (the 'all'
 * pending-list shape, which carries zero-dues customers too), filtered
 * by the SAME SISP-31 bilingual matcher the dues list uses — no second
 * matcher is forked. An empty/blank query returns [] on purpose: the
 * no-query default view is the dues list, never this one.
 */
export function searchFieldModeEntries(state, query, referenceDate = new Date()) {
  if (!state || !String(query ?? '').trim()) return [];
  return filterFieldModeEntries(
    getPendingCollectionCustomers(state, '', 'all', referenceDate),
    state.customers ?? [],
    query
  );
}

/**
 * SEARCH FIX: the money truth for one customer, from the allocation
 * engine's real figures — total dues (sum of positive per-month
 * balances, the same math the pending list uses) and unused advance
 * credit (advanceBalanceCents: unapplied credit waiting for a future
 * bill). Colour precedence for the result cards:
 *   totalDues > 0      -> 'due'     (RED: money is owed)
 *   advanceCredit > 0  -> 'advance' (YELLOW: credit waiting)
 *   otherwise          -> 'paid'    (GREEN: fully paid)
 * Both figures are always returned: dues and waiting credit CAN coexist
 * (a later month overpaid while an earlier month is unpaid — credit
 * never flows backward), and the card prints the credit even when the
 * strip is red. `allocations` may be passed to share one engine pass
 * across a whole rendered list.
 */
export function fieldModeCustomerStatus(state, customerId, allocations = null) {
  const customer = (state?.customers ?? []).find(c => c.id === customerId);
  const allocs = allocations ?? calculatePaymentAllocations(state);
  let duesCents = 0;
  for (const bill of customer?.bills ?? []) {
    const summary = allocs.forMonth(customerId, bill.month);
    if (summary?.balanceDueCents > 0) duesCents += summary.balanceDueCents;
  }
  // Owner feature (2026-10-29): unpaid manual baqaya is part of what
  // the round still has to collect — a customer whose bills are paid
  // but who carries hand-written dues shows the RED due strip, not
  // the GREEN paid one.
  duesCents += manualBaqayaOutstandingCents(customer);
  const totalDues = Math.round(Math.max(0, duesCents)) / 100;
  const advanceCredit = Math.round(advanceBalanceCents(state, customerId, allocs)) / 100;
  const key = totalDues > 0 ? 'due' : advanceCredit > 0 ? 'advance' : 'paid';
  return { key, totalDues, advanceCredit };
}

/**
 * SISP-65: the spoken form of a due figure — grouped digits with NO
 * currency symbol or "PKR" prefix, so a speech engine reads "6,000"
 * as "six thousand" (the speak_due_text template itself supplies the
 * word "Rupees" / "rupay"). Non-finite or negative input reads as 0.
 */
function speakableAmount(value) {
  const amount = fmStrictAmount(value) ?? 0;
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  const rounded = Math.round(amount * 100) / 100;
  return new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2
  }).format(rounded);
}

/**
 * SISP-65: the EXACT string the [🔊 Speak Due] button speaks for one
 * customer — pure and exported so the wording is unit-pinned. The
 * template follows the app language setting via t() (the house
 * pattern). The Urdu template is deliberately Roman Urdu with Latin
 * digits — the same register as the WhatsApp receipts — because the
 * device's default speech voice reads Latin script reliably, while an
 * Urdu-script sentence would be spelled out letter by letter. A zero
 * (or invalid) due speaks the "fully paid" line instead of "Rupees 0".
 */
export function formatSpeakDueText(name, netDue, lang = null) {
  const who = fmCleanText(name);
  const due = fmStrictAmount(netDue) ?? 0;
  if (!Number.isFinite(due) || due <= 0) {
    return t('speak_due_paid_text', lang, { name: who });
  }
  return t('speak_due_text', lang, { name: who, amount: speakableAmount(due) });
}

/**
 * SISP-65: builds the spoken string for a customer from the SAME
 * allocation-engine figures Field Mode's cards already show
 * (fieldModeCustomerStatus — one shared engine pass, never a second
 * balance computation). Returns '' for an unknown customer id.
 */
export function speakDueTextForCustomer(state, customerId, allocations = null, lang = null) {
  const customer = (state?.customers ?? []).find(c => c.id === customerId);
  if (!customer) return '';
  const status = fieldModeCustomerStatus(state, customerId, allocations);
  return formatSpeakDueText(customer.name, status.totalDues, lang);
}

/**
 * SISP-65: speaks a string through the device's OFFLINE speech
 * synthesis (window.speechSynthesis — on-device, no network, no
 * service). Safe no-op by contract: returns false and NEVER throws
 * when the API is missing (headless tests, unsupported browsers) or
 * fails mid-call. `synth` is injectable for tests; a real
 * SpeechSynthesisUtterance is constructed when the platform provides
 * one, otherwise a plain { text } object is passed through.
 */
export function speakTextAloud(text, synth = null) {
  try {
    const api = synth ?? (typeof globalThis !== 'undefined' ? globalThis.speechSynthesis : undefined);
    if (!api || typeof api.speak !== 'function') return false;
    const spoken = String(text ?? '').trim();
    if (!spoken) return false;
    const utterance = typeof SpeechSynthesisUtterance !== 'undefined'
      ? new SpeechSynthesisUtterance(spoken)
      : { text: spoken };
    if (typeof api.cancel === 'function') api.cancel();
    api.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/**
 * SISP-65: the [🔊 Speak Due] click seam — builds the customer's
 * spoken string from the engine figures and speaks it. Returns
 * { text, spoken } so the caller can fall back to showing the text
 * (a toast) when no speech engine exists. Never throws.
 */
export function speakCustomerDue(state, customerId, { allocations = null, lang = null, synth = null } = {}) {
  const text = speakDueTextForCustomer(state, customerId, allocations, lang);
  if (!text) return { text: '', spoken: false };
  return { text, spoken: speakTextAloud(text, synth) };
}

/**
 * SEARCH FIX: records an ADVANCE collection for a customer found by
 * search (typically zero-dues) through Field Mode's own existing path —
 * executeQuickCollection with kind 'advance', the exact call the Quick
 * Collect sheet makes when its Advance checkbox is ticked (PR #488), so
 * the payment lands tagged kind:'advance', the receipt card / WhatsApp
 * draft / 58mm / PNG flow works unchanged, and the amount first settles
 * any balance on the target month with the remainder held as advance
 * credit (the engine's real FIFO semantics). Throws on a bad amount or
 * an invalid method (executeQuickCollection validates both).
 */
export function collectFieldModeAdvance(state, entry, { amount, method, targetMonth, remainderWaadaDate, wadaRecords } = {}, referenceDate = new Date()) {
  const numAmount = fmStrictAmount(amount);
  if (!entry || numAmount === null || numAmount <= 0) {
    throw new Error('Enter a valid advance amount greater than zero.');
  }
  const today = getPakistanLocalDate(referenceDate);
  // Sharafat 64: the wada-record list travels in and the mirrored list
  // travels back (the caller saves it) — the recorder itself never
  // writes localStorage for the mirror.
  const { nextState, receipt, wadaRecords: nextWadaRecords, wadaMirrorStatus } = executeQuickCollection(
    state,
    {
      customerId: entry.id,
      month: entry.targetMonth,
      amount: numAmount,
      date: today,
      method: method || 'Cash',
      kind: 'advance',
      // Month targeting: the month this money is FOR (the sheet's
      // picker; next month by default). Sanitized by core on record.
      advanceTargetMonth: targetMonth,
      // SISP-126: an armed remainder-waada chip date from the sheet's
      // Baqi row (the sheet's only custom-amount path — a partial
      // collection against dues). Forwarded untouched: the recorder
      // writes the promise only when money remains due after recording.
      remainderWaadaDate,
      wadaRecords
    },
    referenceDate
  );
  // SISP-118: same WhatsApp-number preference as the full-payment path.
  // SISP-91: same saved-language rule as the full-payment path above.
  const customer = nextState.customers.find(c => c.id === entry.id);
  return { nextState, receipt, whatsapp: formatQuickCollectWhatsAppReceipt(receipt, { whatsappPhone: customer ? whatsappPhoneFor(customer) : '', lang: receiptLangPreference(customer) }), wadaRecords: nextWadaRecords, wadaMirrorStatus };
}

/**
 * FU2: Field Mode Change Package — the sheet-side seam over the Quick
 * Collect pure function. It adds NO rules of its own: every guard and
 * every write is changeCustomerPackage's (PR #507) — plan change via
 * updateCustomerProfile with the packageHistory audit, a missing
 * current-month bill created at the new fee, an existing one repriced
 * via saveBillMonth with any billed kist preserved on top, payments
 * never rewritten, FREE connections and billing-paused months never
 * billed, same package (label AND fee) a strict no-op, archived
 * customers and unknown package ids throwing. `entry` is the sheet's
 * pending-list entry (only its id is read). Returns the
 * changeCustomerPackage result verbatim: { nextState, changed, reason?,
 * package, month, bill, billRepriced, billCreated, billSkipped,
 * balanceDue } — balanceDue is the current month's balance after the
 * change, from the allocation engine.
 */
export function changeFieldModePackage(state, entry, packageId, referenceDate = new Date()) {
  if (!entry?.id) throw new Error('Customer not found.');
  return changeCustomerPackage(state, entry.id, packageId, referenceDate);
}

/**
 * FU2: the Change Package row markup, mirroring the Quick Collect
 * payment step's package box (PR #507) in Field Mode's own classes:
 * the CURRENT package (label + monthly fee from the live record), a
 * picker of the real BILL_PACKAGES catalogue (the current package's
 * option disabled — picking it would be the no-op anyway), and the
 * apply button, rendered disabled until the controller arms it on a
 * selection. All strings are the shared qcpkg_* keys, so both
 * languages and the FREE / paused notes read exactly as in Quick
 * Collect. Pure string builder — DOM-free and unit-tested.
 */
export function fieldModePackageBoxMarkup(customer) {
  if (!customer) return '';
  const month = getPakistanLocalDate().slice(0, 7);
  const currentPkg = effectiveBillPackage(customer);
  const fee = fmStrictAmount(customer.monthlySellingAmount) ?? 0;
  const currentText = fmCleanText(customer.packageSpeed)
    ? t('qcpkg_current', null, {
      label: currentPkg?.label ?? fmCleanText(customer.packageSpeed),
      amount: Number.isFinite(fee) && fee > 0 ? formatPKR(fee) : t('qcpkg_fee_not_set')
    })
    : t('qcpkg_none');
  const freeNote = customer.isFreeConnection === true
    ? `<p class="field-mode-note">${escapeHtml(t('qcpkg_free_note'))}</p>`
    : '';
  const pausedNote = customer.isFreeConnection !== true && isBillingPaused(customer, month)
    ? `<p class="field-mode-note">${escapeHtml(t('qcpkg_paused_note'))}</p>`
    : '';
  return `<div class="field-mode-package">
      <p class="field-mode-package-current">📦 ${escapeHtml(currentText)}</p>
      <select id="fieldModePackageSelect" class="field-mode-package-select" aria-label="${escapeHtml(t('qcpkg_label'))}">
        <option value="">${escapeHtml(t('qcpkg_pick'))}</option>
        ${BILL_PACKAGES.map(p => `<option value="${escapeHtml(p.id)}" ${currentPkg && p.id === currentPkg.id ? 'disabled' : ''}>${escapeHtml(p.label)} · ${escapeHtml(formatPKR(p.price))}</option>`).join('')}
      </select>
      <button type="button" class="field-mode-action-btn field-mode-back-btn" data-field-action="change-package" disabled>${escapeHtml(t('qcpkg_change_btn'))}</button>
      ${freeNote}${pausedNote}
    </div>`;
}

/** 'November 2026'-style label for a 'YYYY-MM' key (sheet convention). */
const fieldModeMonthLabel = month => new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));

/**
 * Applies one Waada chip to a customer record (pure, SISP-3 flow).
 * chip: 'plus2' | 'plus5' | 'tenth' | 'custom'. Throws on an invalid date.
 */
export function applyFieldModeWaadaChip(customer, chip, todayStr, customDate = null) {
  const date = computeWaadaChipDate(chip, todayStr, customDate);
  if (!date) throw new Error('Pick a valid date first.');
  // Sharafat 69: a stored non-positive amount (legacy Rs 0) is re-stamped
  // as amount-less — a date-only change must never throw.
  const storedAmount = customer.promiseAmount ?? null;
  const amountToKeep = storedAmount !== null && storedAmount !== '' && Number.isFinite(Number(storedAmount)) && Number(storedAmount) <= 0
    ? null
    : storedAmount;
  return setCustomerWaada(customer, {
    promiseDate: date,
    promiseAmount: amountToKeep,
    promiseNote: customer.promiseNote ?? ''
  });
}

/** Clears the Waada promise from a customer record (pure, SISP-3 flow). */
export function clearFieldModeWaada(customer) {
  return clearCustomerWaada(customer);
}

// ============================================================================
// DOM CONTROLLER
// ============================================================================

function nullFieldModeController() {
  return {
    open: () => {},
    openForMohalla: () => {},
    close: () => {},
    toggle: () => {},
    isOpen: () => false,
    refresh: () => {}
  };
}

/**
 * Wires the field-mode overlay. Host contract (mirrors setupQuickCollectModal):
 *   getState() -> live app state object
 *   onSaveState(nextState) -> host persists + refreshes its views
 *   onToast(msg) -> optional toast
 *   onCollected(info) -> optional (SISP-141): called after a successful
 *     1-tap COLLECT (never for advance collections) with { customerId,
 *     month, paymentId, amount, customerName }; when present it replaces
 *     the plain collected toast — the host shows the floating 10-second
 *     undo toast instead.
 *   onPrint58mm(receipt) -> optional: host prints the 58mm thermal slip for
 *     a just-collected receipt via the EXISTING thermal path
 *     (printPaymentReceipt with format 'thermal-58'). When absent, the
 *     58mm Slip button is not rendered at all (never a dead button).
 *   onPngReceipt(receipt) -> optional (SISP-41): host generates the stamped
 *     PNG receipt for a just-collected receipt via the EXISTING SISP-6
 *     path (downloadPngReceipt). When absent, the PNG Receipt button is
 *     not rendered at all (never a dead button).
 * Returns { open, openForMohalla, close, toggle, isOpen, refresh }.
 * openForMohalla(mohalla) is the SISP-175 dashboard-card seam: it opens
 * field mode scoped to exactly one Mohalla card's population (the card
 * rule — canonicalMohalla over mohalla || area), so the 🏍️ Field Collect
 * button on a card lands on that mohalla's dues list.
 */

/** SISP-41: receipt-card action buttons, in card order. Pure and DOM-free: a
 *  button renders only when its host callback exists, so neither button can
 *  ever be dead. Uses the existing field-mode-action-btn class (theme
 *  tokens only, dark-mode safe, <=480px safe) — no new CSS. */
export function fieldModeReceiptActionMarkup({ hasPrint58 = false, hasPngReceipt = false, preferredChannel = null } = {}) {
  const print58Button = hasPrint58
    ? `<button type="button" class="field-mode-action-btn" data-field-action="print58">🖨️ 58mm Slip</button>`
    : '';
  const pngReceiptButton = hasPngReceipt
    ? `<button type="button" class="field-mode-action-btn" data-field-action="pngReceipt">🖼️ PNG Receipt</button>`
    : '';
  // SISP-91: the customer's saved channel leads the card — 'wa_png'
  // puts the PNG receipt first; 'thermal_58' (and every other case)
  // keeps the 58mm slip first, the pre-SISP-91 order.
  return fmCleanText(preferredChannel).toLowerCase() === 'wa_png'
    ? `${pngReceiptButton}${print58Button}`
    : `${print58Button}${pngReceiptButton}`;
}

export function setupFieldMode({ getState, onSaveState, onToast, onPrint58mm, onPngReceipt, onSmsSlipUrl, onCollected,
  // Sharafat 64: Field Mode waadas mirror through the single writer —
  // the host reads the record store and saves the mirrored list.
  getWadaRecords = null, onWadaRecords = null } = {}) {
  if (typeof document === 'undefined') return nullFieldModeController();
  const view = document.getElementById('fieldModeView');
  const toggleBtn = document.getElementById('fieldModeToggleBtn');
  if (!view || !toggleBtn) return nullFieldModeController();

  const closeBtn = document.getElementById('fieldModeCloseBtn');
  const hideContactedToggle = document.getElementById('fieldModeHideContactedToggle');
  const searchInput = document.getElementById('fieldModeSearchInput');
  const searchClearBtn = document.getElementById('fieldModeSearchClearBtn');
  // Voice payment (Option 1): mic button beside the search input (null
  // when the host page predates it).
  const voiceMicBtn = document.getElementById('fieldModeVoiceMicBtn');
  const zoneFiltersEl = document.getElementById('fieldModeZoneFilters');
  const shiftFiltersEl = document.getElementById('fieldModeShiftFilters');
  const zoneTargetEl = document.getElementById('fieldModeZoneTarget');
  const hintsEl = document.getElementById('fieldModeNearbyHints');
  const listEl = document.getElementById('fieldModeCustomerList');
  const panelEl = document.getElementById('fieldModeActionPanel');
  const nearestBtn = document.getElementById('fieldModeNearestBtn');
  const nearestStatusEl = document.getElementById('fieldModeNearestStatus');

  let isOpen = false;
  let openedViaHash = false;
  let query = '';
  let zoneKey = FIELD_MODE_ALL_ZONES;
  // SISP-175: dashboard-card scope (a canonicalMohalla result) set only
  // by openForMohalla. Manual control always wins: typing a search (the
  // SEARCH FIX made search global) or tapping a zone chip clears it, as
  // do close() and a plain toggle-open — a stale card scope must never
  // silently hide customers on the next visit.
  let mohallaFilter = null;
  // SISP-133: preferred-visit-window shift filter + "Now match" sort.
  // Display state only — filtering/sorting never writes a record.
  let shiftKey = 'all';
  let nowMatchFirst = false;
  // SISP-92: the rider's captured position while "Nearest first" is on
  // (null = normal order). Held only in memory — never persisted.
  let nearestOrigin = null;
  let nearestBusy = false;
  let likelyOnly = false;
  let selectedId = null;
  // SISP-138: "Hide contacted today" view filter (session-only).
  let hideContacted = false;
  let lastReceipt = null;
  let lastReceiptAdvance = false;
  let lastReceiptAdvanceTarget = null;
  let panelMode = 'collect';
  let busy = false;
  let packageChangeBusy = false;

  const toast = (msg) => { if (typeof onToast === 'function') onToast(msg); };
  // FU2: the host's onToast accepts (msg, opts) — the Quick Collect
  // contract — which is what carries the package-change Undo action.
  const toastAction = (msg, opts) => { if (typeof onToast === 'function') onToast(msg, opts); };
  // SISP-168: nearby unpaid neighbours of the last collection — pure
  // session display state, recomputed by every collect(), never saved.
  let nearbyHints = [];
  // SISP-126: the armed remainder-waada chip date on the custom-amount
  // sheet (null until a date chip is tapped — Skip / untouched arms
  // nothing, and the row appearing never writes a promise by itself).
  let fieldRemainderWaadaDate = null;
  let fieldRemainderSkipped = false;
  // QC-1: the armed Not Available reason on the collect sheet (null
  // until a reason chip is tapped — arming writes nothing; only the
  // Save tap records the mark, with the typed note).
  let notAvailableReason = null;

  // SISP-65: the [🔊 Speak Due] button shared by both collection
  // sheets (existing field-mode-action-btn class — theme tokens only).
  const speakDueBtn = () =>
    `<button type="button" class="field-mode-action-btn" data-field-action="speakDue" ${busy ? 'disabled' : ''}>${escapeHtml(t('speak_due_btn'))}</button>`;
  const todayStr = () => getWaadaTodayString();
  const searching = () => String(query ?? '').trim().length > 0;

  // The dues-only pending list — the DEFAULT view, unchanged by design:
  // a customer with nothing due stays hidden until he is searched for.
  const duesEntries = () => {
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return [];
    return getPendingCollectionCustomers(state, '', 'all-dues');
  };

  // SEARCH FIX: with a query active, the list base switches to the
  // search results across ALL customers (paid ones included); with no
  // query it is exactly the dues list above.
  // SISP-175: a dashboard-card scope (mohallaFilter) narrows whichever
  // base is active to that card's population, under the card rule.
  const activeEntries = () => {
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return [];
    const base = searching() ? searchFieldModeEntries(state, query) : duesEntries();
    return mohallaFilter
      ? filterFieldModeEntriesByMohalla(base, state.customers ?? [], mohallaFilter.stored)
      : base;
  };

  const liveCustomer = (id) => {
    const state = typeof getState === 'function' ? getState() : null;
    return (state?.customers ?? []).find(c => c.id === id) ?? null;
  };

  function renderZoneFilters(groups, baseEntries) {
    if (!zoneFiltersEl) return;
    // Counts describe the ACTIVE list base: dues-only by default, the
    // search matches while searching — so the chips/target line never
    // claim "0 customers" when a search has in fact found the customer.
    const allSummary = fieldModeZoneSummary(baseEntries);
    // SISP-175: under a dashboard-card scope the "all" chip means the
    // whole mohalla, not the whole map — label it honestly.
    const allChipLabel = mohallaFilter ? `All of ${escapeHtml(mohallaFilter.label)}` : 'All areas';
    const chips = [
      `<button type="button" class="field-mode-zone-chip${zoneKey === FIELD_MODE_ALL_ZONES ? ' is-active' : ''}" data-field-zone="${FIELD_MODE_ALL_ZONES}" aria-pressed="${zoneKey === FIELD_MODE_ALL_ZONES}">${allChipLabel} · ${allSummary.count}</button>`
    ];
    for (const group of groups) {
      const active = zoneKey === group.key;
      chips.push(`<button type="button" class="field-mode-zone-chip${active ? ' is-active' : ''}" data-field-zone="${escapeHtml(group.key)}" aria-pressed="${active}">${escapeHtml(group.label)} · ${group.count}</button>`);
    }
    // SISP-79: the 🎯 Likely-to-Pay-Today toggle — a view filter, not a
    // zone, so it rides the same chip row (same token CSS) with its own
    // data attribute and handler branch.
    chips.push(`<button type="button" class="field-mode-zone-chip${likelyOnly ? ' is-active' : ''}" data-field-likely="toggle" aria-pressed="${likelyOnly}">🎯 Likely to Pay Today</button>`);
    zoneFiltersEl.innerHTML = chips.join('');
    if (zoneTargetEl) {
      const state = typeof getState === 'function' ? getState() : null;
      // Lower-half 7 fixes (D6): the two stacked summary lines become
      // one 2-column Field Summary HUD — Remaining (dynamic area label,
      // uppercased by CSS) + Collected Today (zone-scoped figure, static
      // label). A missing group renders the HUD with 0s; the list empty
      // state below covers the "no customers" message.
      const collectedLabel = zoneKey !== FIELD_MODE_ALL_ZONES
        ? (groups.find(g => g.key === zoneKey)?.label ?? 'This area')
        : 'All areas';
      let hudLabel = collectedLabel;
      let summary = allSummary;
      let collected = fieldModeCollectedToday(state, zoneKey, todayStr());
      if (mohallaFilter && zoneKey === FIELD_MODE_ALL_ZONES) {
        // SISP-175: under a dashboard-card scope the HUD names the
        // card's mohalla and its collected-today figure is scoped to
        // the same population.
        hudLabel = mohallaFilter.label;
        collected = fieldModeCollectedTodayForMohalla(state, mohallaFilter.stored, todayStr());
      } else if (zoneKey !== FIELD_MODE_ALL_ZONES) {
        const group = groups.find(g => g.key === zoneKey);
        summary = group ? fieldModeZoneSummary(group.entries) : { count: 0, totalDues: 0 };
        if (group) hudLabel = group.label;
      }
      const housesWord = collected.houses === 1 ? 'house visited' : 'houses visited';
      const customersWord = summary.count === 1 ? 'customer left' : 'customers left';
      zoneTargetEl.innerHTML = `<div class="field-mode-hud-tile field-mode-hud-tile--remaining"><span class="field-mode-hud-label">Remaining · ${escapeHtml(hudLabel)}</span><span class="field-mode-hud-kpi">${escapeHtml(formatPKR(summary.totalDues))}</span><span class="field-mode-hud-sub">${summary.count} ${customersWord}</span></div><div class="field-mode-hud-tile field-mode-hud-tile--collected"><span class="field-mode-hud-label">Collected Today</span><span class="field-mode-hud-kpi">${escapeHtml(formatPKR(collected.cash))}</span><span class="field-mode-hud-sub">${collected.houses} ${housesWord}</span></div>`;
    }
  }

  // SISP-168: the nearby-unpaid card lives ABOVE the customer list —
  // it never replaces or overlays the receipt panel below. No
  // neighbours -> nothing renders at all (no empty card).
  function renderNearbyHints() {
    if (!hintsEl) return;
    if (!nearbyHints.length) {
      hintsEl.innerHTML = '';
      return;
    }
    const rows = nearbyHints.map((hint) => {
      const chipKey = hint.relation === 'pole'
        ? 'fmnear_pole'
        : hint.relation === 'chain' ? 'fmnear_chain' : 'fmnear_splitter';
      const chip = hint.relationLabel
        ? `${t(chipKey)} · ${escapeHtml(hint.relationLabel)}`
        : t(chipKey);
      return `<button type="button" class="field-mode-nearby-row" data-field-nearby-id="${escapeHtml(hint.customerId)}">
        <span class="field-mode-customer-main">
          <strong>${escapeHtml(hint.name)}</strong>
          <small>#${escapeHtml(hint.customerNumber)} · ${chip}</small>
        </span>
        <span class="field-mode-customer-due">${escapeHtml(formatPKR(hint.duesCents / 100))}</span>
      </button>`;
    }).join('');
    hintsEl.innerHTML = `<section class="field-mode-nearby" aria-label="${escapeHtml(t('fmnear_title'))}">
      <div class="field-mode-nearby-head">
        <h3>📍 ${escapeHtml(t('fmnear_title'))}</h3>
        <button type="button" class="field-mode-nearby-dismiss" data-field-nearby-dismiss aria-label="${escapeHtml(t('fmnear_dismiss'))}">✕</button>
      </div>
      ${rows}
    </section>`;
  }
  // SISP-133: 1-tap shift chips (All times / Morning / Afternoon /
  // Evening / Weekend) + the "Now match first" sort toggle. Counts
  // describe the zone-filtered list, so a chip never claims customers
  // the area filter already hid. 'anytime' customers count under every
  // shift — the same rule filterByVisitShift applies.
  function renderShiftFilters(zoneVisible, windowOf) {
    if (!shiftFiltersEl) return;
    const chips = VISIT_SHIFT_FILTERS.map((shift) => {
      const count = filterByVisitShift(zoneVisible, windowOf, shift).length;
      const label = t(VISIT_SHIFT_SHORT_LABEL_KEYS[shift]);
      return `<button type="button" class="field-mode-zone-chip${shiftKey === shift ? ' is-active' : ''}" data-field-shift="${shift}" aria-pressed="${shiftKey === shift}">${escapeHtml(label)} · ${count}</button>`;
    });
    chips.push(`<button type="button" class="field-mode-zone-chip${nowMatchFirst ? ' is-active' : ''}" data-field-now-match="1" aria-pressed="${nowMatchFirst}">${escapeHtml(t('visitwin_now_match'))}</button>`);
    shiftFiltersEl.innerHTML = chips.join('');
  }

  function renderList(visible, statusById, priorityById = null) {
    if (!listEl) return;
    if (!visible.length) {
      listEl.innerHTML = likelyOnly
        ? '<p class="field-mode-empty">No customer is in their usual pay window today. Turn off 🎯 Likely to Pay Today to see everyone.</p>'
        : searching()
          ? '<p class="field-mode-empty">No customer matches your search. Try another name, phone or area.</p>'
          : '<p class="field-mode-empty">No customers with dues here. Try another area or search.</p>';
      return;
    }
    const todayDay = Number(todayStr().slice(8, 10));
    const nameState = typeof getState === 'function' ? getState() : null;
    const nameIndex = buildSameNameIndex(nameState?.customers);
    // QC-1: today's Not Available marks, read once per list render —
    // the same date-scoped stores the route sheet reads.
    const routeOutcomes = getFieldRouteOutcomes();
    const routeNotes = getFieldRouteNotes();
    listEl.innerHTML = visible.map(entry => {
      const badge = waadaBadgeLabel(liveCustomer(entry.id), todayStr());
      // SISP-138: "✓ Reminded Today HH:MM" badge on the card when the
      // customer was already contacted today (empty otherwise).
      const contactBadge = contactBadgeHtml(liveCustomer(entry.id), new Date());
      // QC-1: the Not Available mark for this stop today (reason +
      // note, when any) — the note is capped for the card; the full
      // note shows on the collect sheet.
      const notAvailableMark = fieldNotAvailableMark(routeOutcomes, routeNotes, entry.id);
      const shortNote = notAvailableMark && notAvailableMark.note.length > 80
        ? `${notAvailableMark.note.slice(0, 80)}…`
        : (notAvailableMark?.note ?? '');
      const notAvailableBadge = notAvailableMark
        ? `<span class="field-mode-contact-row">${escapeHtml(notAvailableMark.icon)} ${escapeHtml(t(notAvailableMark.labelKey))}${shortNote ? ` · ${escapeHtml(shortNote)}` : ''}</span>`
        : '';
      const sameNameBadge = sameNameBadgeHtml(nameState, liveCustomer(entry.id), new Date(), nameIndex);
      // SISP-79: 🎯 marker when the customer's usual pay window
      // contains today (derived from his receipts; no habit, no marker).
      const habit = paymentDayHabit(liveCustomer(entry.id));
      const likelyChip = habitCoversDay(habit, todayDay)
        ? '<span class="ds-chip ds-chip--paid">🎯 Likely today</span>'
        : '';
      // QC-2: the existing dues-recovery score for this card — tier
      // badge + the scorer's own first reason, plus high-balance tier
      // labels. Null when the scorer has no row for the customer, and
      // then nothing renders: missing data is never shown as a value.
      const cardPriority = qc2CardPriority(priorityById?.get(entry.id));
      // Lower-half 7 fixes (D8): Due + priority badge + tier labels
      // share ONE horizontal row. The scorer's first reason (a
      // points-breakdown debug string that repeats the big amount
      // below) is NOT rendered on Field Mode cards — render-only
      // removal; the scorer, qc2TopReason and its pins are untouched.
      const priorityBadge = cardPriority
        ? `<span class="${cardPriority.badgeClass}">${escapeHtml(t(cardPriority.labelKey))}</span>`
        : '';
      const tierLabels = cardPriority && cardPriority.tierKeys.length > 0
        ? cardPriority.tierKeys.map((key) => `<span class="qc2-tier-label">${escapeHtml(t(QC2_HIGH_BALANCE_TIER_LABEL_KEYS[key]))}</span>`).join('')
        : '';
      const zone = fieldModeZoneOf(liveCustomer(entry.id) ?? entry);
      // SISP-133: the customer's preferred visit window, shown only
      // when they recorded one (an 'anytime' customer needs no label).
      const visitWindow = customerVisitWindow(liveCustomer(entry.id) ?? entry);
      const visitNote = visitWindow !== 'anytime' ? `🕐 ${escapeHtml(t(VISIT_WINDOW_LABEL_KEYS[visitWindow]))}` : '';
      // SEARCH FIX colour coding: strip + word chip from the engine
      // figures — RED due, YELLOW advance credit waiting, GREEN paid.
      const status = statusById?.get(entry.id)
        ?? { key: entry.totalDues > 0 ? 'due' : 'paid', totalDues: entry.totalDues, advanceCredit: 0 };
      // Lower-half 7 fixes (D11): the status mark is a flat 7px CSS
      // dot, not an emoji — the dot's colour follows the chip variant
      // in components.css, so Due / Advance / Paid stay one system.
      const chip = status.key === 'due'
        ? '<span class="ds-chip ds-chip--overdue"><span class="field-mode-status-dot" aria-hidden="true"></span>Due</span>'
        : status.key === 'advance'
          ? '<span class="ds-chip ds-chip--pending"><span class="field-mode-status-dot" aria-hidden="true"></span>Advance</span>'
          : '<span class="ds-chip ds-chip--paid"><span class="field-mode-status-dot" aria-hidden="true"></span>Paid</span>';
      const badgeRow = `<span class="field-mode-badge-row">${chip}${priorityBadge}${tierLabels}</span>`;
      const figure = status.key === 'advance'
        ? formatPKR(status.advanceCredit)
        : formatPKR(entry.totalDues);
      const creditNote = status.key === 'due' && status.advanceCredit > 0
        ? `Advance ${formatPKR(status.advanceCredit)}`
        : '';
      // SISP-92: a distance label prints ONLY when the nearest sort
      // computed a real Haversine distance for this card — customers
      // without a pin (distanceMeters null) never show one.
      const distanceNote = Number.isFinite(entry.distanceMeters)
        ? `📍 ${escapeHtml(t('gpspin_distance_away', null, { distance: formatGpsDistance(entry.distanceMeters) }))}`
        : '';
      // QC-3: the same Call / Location / Collect row as the picker
      // card, from the same pool fields (getPendingCollectionCustomers
      // computes them once). A missing phone / pin disables that
      // action — never a fake location or a dead link.
      // Lower-half 7 fixes (D9): crisp SVG icons (the modal's pattern)
      // and the modal's SOLID --call / --location fills — the 2026-12-02
      // user decision ("the pale tint read as a ghost next to the
      // solid Collect button") stands; "tinted" in the new spec is
      // shorthand for "coloured", not a reversal. The --icon class is
      // NOT ported (it would shrink the 44px buttons to 36px).
      const callHref = entry.callHref ?? null;
      const mapsUrl = entry.mapsUrl ?? null;
      const actionsRow = `
        <div class="qc3-card-actions" role="group" aria-label="${escapeHtml(t('qc3_card_actions'))}">
          ${callHref
            ? `<a class="qc3-action-btn qc3-action-btn--call" href="${escapeHtml(callHref)}" data-qc3-action="call" data-field-customer-id="${escapeHtml(entry.id)}">${dsIcon('Phone', 18)} ${escapeHtml(t('qc3_call'))}</a>`
            : `<button type="button" class="qc3-action-btn qc3-action-btn--call" data-qc3-action="call" data-field-customer-id="${escapeHtml(entry.id)}" disabled aria-disabled="true" title="${escapeHtml(t('qc3_no_phone'))}">${dsIcon('Phone', 18)} ${escapeHtml(t('qc3_call'))}</button>`}
          ${mapsUrl
            ? `<a class="qc3-action-btn qc3-action-btn--location" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener" data-qc3-action="location" data-field-customer-id="${escapeHtml(entry.id)}">${dsIcon('MapPin', 18)} ${escapeHtml(t('qc3_location'))}</a>`
            : `<button type="button" class="qc3-action-btn qc3-action-btn--location" data-qc3-action="location" data-field-customer-id="${escapeHtml(entry.id)}" disabled aria-disabled="true" title="${escapeHtml(t('qc3_no_location'))}">${dsIcon('MapPin', 18)} ${escapeHtml(t('qc3_location'))}</button>`}
          <button type="button" class="qc3-action-btn qc3-collect" data-qc3-action="collect" data-field-customer-id="${escapeHtml(entry.id)}">${dsIcon('CreditCard', 18)} ${escapeHtml(t('qc3_collect'))}</button>
        </div>`;
      // Lower-half 7 fixes (D8/D10): the subtitle is rebuilt as two
      // lines — the #ID chip + area pill (+ the Waada pill when the
      // promise expired), then the remaining notes joined with ' · '.
      // An expired Waada is an amber pill with a readable date; an
      // active Waada stays plain text, same date format. The mohalla
      // suffix stays when it differs from the area label.
      const waadaDate = badge ? badge.replace(/^Waada Expired: /, '').replace(/^Waada: /, '') : '';
      const waadaExpiredPill = badge && badge.startsWith('Waada Expired: ')
        ? `<span class="ds-chip ds-chip--warning">Waada Expired: ${escapeHtml(formatWaadaDayMonth(waadaDate))}</span>`
        : '';
      const subtitleNotes = [];
      if (entry.mohalla && zone.label.toLowerCase() !== String(entry.mohalla).trim().toLowerCase()) subtitleNotes.push(escapeHtml(entry.mohalla));
      if (badge && !badge.startsWith('Waada Expired: ')) subtitleNotes.push(`Waada: ${escapeHtml(formatWaadaDayMonth(waadaDate))}`);
      if (creditNote) subtitleNotes.push(creditNote);
      if (distanceNote) subtitleNotes.push(distanceNote);
      if (visitNote) subtitleNotes.push(visitNote);
      const notesSmall = subtitleNotes.length ? `<small>${subtitleNotes.join(' · ')}</small>` : '';
      // QC-3: the card is now a wrapper div so the Call / Location /
      // Collect row can sit beside the tap target — a button cannot
      // contain links or buttons. The wrapper keeps the
      // .field-mode-customer-btn class, the data-field-customer-id and
      // the selected / status / tier classes, so the existing selectors
      // and styles still apply; the inner main button is the tap target.
      return `<div class="field-mode-customer-btn qc3-card field-mode-status--${status.key}${selectedId === entry.id ? ' is-selected' : ''}${cardPriority && cardPriority.tierKeys.length > 0 ? ' qc2-tier-high' : ''}" data-field-customer-id="${escapeHtml(entry.id)}">
        <button type="button" class="qc3-card-main" data-field-customer-id="${escapeHtml(entry.id)}" aria-pressed="${selectedId === entry.id}">
        <span class="field-mode-status-strip" aria-hidden="true"></span>
        <span class="field-mode-customer-main">
          <strong>${escapeHtml(entry.name)}</strong>
          <span class="field-mode-id-area"><span class="field-mode-id-chip">#${escapeHtml(entry.customerNumber)}</span><span class="field-mode-area-pill">${escapeHtml(zone.label)}</span>${waadaExpiredPill}</span>
          ${notesSmall}
          ${contactBadge ? `<span class="field-mode-contact-row">${contactBadge}</span>` : ''}
          ${notAvailableBadge}
          ${sameNameBadge}
          ${badgeRow}
          ${likelyChip}
        </span>
        <span class="field-mode-customer-due">${escapeHtml(figure)}</span>
        </button>
        ${actionsRow}
      </div>`;
    }).join('');
  }

  function renderPanel() {
    if (!panelEl) return;
    if (lastReceipt) {
      const { receipt, whatsapp } = lastReceipt;
      const settled = Number(receipt.newTotalDues) <= 0;
      // SISP-76: native SMS slip for keypad / non-WhatsApp customers.
      // The host supplies the sms: URL ('' when the phone cannot take
      // an SMS), so the button never renders as a dead link.
      const smsSlipUrl = typeof onSmsSlipUrl === 'function' ? (onSmsSlipUrl(receipt) || '') : '';
      // SISP-91: the customer's saved channel leads the receipt card —
      // 'sms' offers the SMS slip before the WhatsApp draft, and the
      // saved channel orders the slip/PNG buttons (see the markup fn).
      const receiptChannel = receiptChannelPreference(liveCustomer(receipt.customerId));
      const receiptActionButtons = fieldModeReceiptActionMarkup({
        hasPrint58: typeof onPrint58mm === 'function',
        hasPngReceipt: typeof onPngReceipt === 'function',
        preferredChannel: receiptChannel
      });
      const waReceiptMarkup = whatsapp.url
        ? `<a class="field-mode-action-btn field-mode-whatsapp-btn" href="${escapeHtml(whatsapp.url)}" target="_blank" rel="noopener noreferrer">📲 WA Receipt</a>`
        : '<p class="field-mode-note">Save the customer\'s full phone number (with country code) to enable the WhatsApp receipt.</p>';
      const smsSlipMarkup = smsSlipUrl
        ? `<a class="field-mode-action-btn field-mode-sms-btn" href="${escapeHtml(smsSlipUrl)}">💬 SMS Slip</a>`
        : '';
      panelEl.innerHTML = `<section class="field-mode-receipt" aria-label="Collection receipt">
        <h3>✅ Collected — ${escapeHtml(receipt.customerName)}</h3>
        ${lastReceiptAdvance ? `<p><span class="ds-chip ds-chip--pending">🟡 Advance</span> Tagged as advance credit${lastReceiptAdvanceTarget ? ` for ${escapeHtml(fieldModeMonthLabel(lastReceiptAdvanceTarget))}` : ' for the next bill'}.</p>` : ''}
        <p><strong>${escapeHtml(formatPKR(receipt.amount))}</strong> via ${escapeHtml(receipt.method)} · Receipt ${escapeHtml(receipt.receiptNumber)}</p>
        ${Number(receipt.advanceCreditGenerated) > 0 ? `<p>🪙 ${escapeHtml(t('khula_credit_row'))}: <strong>${escapeHtml(formatPKR(receipt.advanceCreditGenerated))}</strong></p>` : ''}
        <p>Remaining balance: <strong>${escapeHtml(formatPKR(receipt.newTotalDues))}</strong> · ${settled ? 'PAID IN FULL' : 'PARTIAL'}</p>
        ${receipt.remainderWaada ? `<p>🤝 ${escapeHtml(formatRemainderWaadaLine(receipt) ?? '')}</p>` : ''}
        ${receiptChannel === 'sms' ? `${smsSlipMarkup}${waReceiptMarkup}` : `${waReceiptMarkup}${smsSlipMarkup}`}
        ${receiptActionButtons}
        <button type="button" class="field-mode-action-btn" data-field-action="next">Next customer →</button>
      </section>`;
      return;
    }
    if (!selectedId) {
      panelEl.innerHTML = '<p class="field-mode-empty">Tap a customer above to collect in 1 tap.</p>';
      return;
    }
    const state = typeof getState === 'function' ? getState() : null;
    // SEARCH FIX: the sheet resolves the customer on the FULL list, so a
    // zero-dues customer found by search opens his sheet too (previously
    // the dues-only lookup dead-ended him). Zero dues — or the operator
    // choosing Advance — routes to the advance sheet below.
    const entry = getPendingCollectionCustomers(state, '', 'all').find(e => e.id === selectedId);
    if (!entry) {
      panelEl.innerHTML = '<p class="field-mode-empty">This customer is not available for collection.</p>';
      return;
    }
    if (panelMode === 'advance' || entry.totalDues <= 0) {
      renderAdvancePanel(entry, state);
      return;
    }
    const customer = liveCustomer(selectedId);
    const badge = waadaBadgeLabel(customer, todayStr());
    // SISP-138: cooldown badge for the sheet header (empty unless the
    // customer was already contacted today).
    const contactBadge = contactBadgeHtml(customer, new Date());
    // SISP-79: the customer's usual pay window, when he has a proven
    // habit — printed on the dues line so the collector knows whether
    // today is this customer's normal paying day.
    const habit = paymentDayHabit(customer);
    const habitNote = habit ? ` · Usually pays around ${habit.windowStart}–${habit.windowEnd} of the month` : '';
    // QC-1: today's Not Available mark for this stop, if any — the
    // sheet shows it with a Clear action; the reason chips + note
    // below record a new one (or replace it).
    const existingNotAvailable = fieldNotAvailableMark(getFieldRouteOutcomes(), getFieldRouteNotes(), selectedId);
    const shops = fieldModeShopMethods();
    const shopButtons = shops.map(shop =>
      `<button type="button" class="field-mode-action-btn" data-field-action="shop" data-field-method="${escapeHtml(shop.method)}" ${busy ? 'disabled' : ''}>🏪 ${escapeHtml(shop.short)} Full — ${escapeHtml(formatPKR(entry.totalDues))}</button>`
    ).join('');
    // SISP-116: khula-paisa chips — tender round notes, the change
    // stays as advance credit (derived by the engine, never stamped).
    const looseChips = looseChangeSuggestions(entry.totalDues).map(s =>
      `<button type="button" class="field-mode-loose-chip" data-field-action="loose-change" data-field-tender="${s.tendered}" ${busy ? 'disabled' : ''}>🪙 ${escapeHtml(t('khula_chip', null, { tendered: formatPKR(s.tendered), change: formatPKR(s.change) }))}</button>`
    ).join('');
    panelEl.innerHTML = `<section class="field-mode-actions" aria-label="Collection actions">
      <h3>${escapeHtml(entry.name)} <small>#${escapeHtml(entry.customerNumber)}</small></h3>
      <p class="field-mode-due-line">Full pending: <strong>${escapeHtml(formatPKR(entry.totalDues))}</strong>${entry.targetMonth ? ` · oldest unpaid: ${escapeHtml(entry.targetMonth)}` : ''}${badge ? ` · ${escapeHtml(badge)}` : ''}${contactBadge ? ` · ${contactBadge}` : ''}${escapeHtml(habitNote)}</p>
      <div class="field-mode-action-grid">
        <button type="button" class="field-mode-action-btn field-mode-cash-btn" data-field-action="cash" ${busy ? 'disabled' : ''}>💵 Cash Full — ${escapeHtml(formatPKR(entry.totalDues))}</button>
        ${shopButtons}
        ${speakDueBtn()}
        <button type="button" class="field-mode-action-btn field-mode-back-btn" data-field-action="advance" ${busy ? 'disabled' : ''}>💰 Advance payment</button>
      </div>
      ${fieldModePackageBoxMarkup(customer)}
      ${looseChips ? `<div class="field-mode-loose-change">${looseChips}</div>` : ''}
      <div class="field-mode-waada">
        <p class="field-mode-waada-label">🤝 Waada (promise-to-pay)</p>
        <div class="field-mode-waada-chips">
          <button type="button" class="field-mode-waada-chip" data-field-waada="plus2" ${busy ? 'disabled' : ''}>+2 days</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="plus5" ${busy ? 'disabled' : ''}>+5 days</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="fifth" ${busy ? 'disabled' : ''}>5th</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="tenth" ${busy ? 'disabled' : ''}>10th</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="29th" ${busy ? 'disabled' : ''}>29th</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="30th" ${busy ? 'disabled' : ''}>30th</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="31st" ${busy ? 'disabled' : ''}>31st</button>
          <input id="fieldModeWaadaCustomDate" class="field-mode-waada-date" type="date" min="${todayStr()}" aria-label="Custom promise date">
          <button type="button" class="field-mode-waada-chip" data-field-waada="custom" ${busy ? 'disabled' : ''}>Set date</button>
          <button type="button" class="field-mode-waada-chip" data-field-waada="clear" ${busy ? 'disabled' : ''}>Clear</button>
        </div>
        <p class="field-mode-note">${customer?.promiseDate ? `Current: ${escapeHtml(customer.promiseDate)}${customer.promiseAmount ? ` · ${escapeHtml(formatPKR(customer.promiseAmount))}` : ''}${customer.promiseNote ? ` · ${escapeHtml(customer.promiseNote)}` : ''}` : 'No promise set.'}</p>
      </div>
      <div class="field-mode-contact">
        <p class="field-mode-contact-label">✓ ${escapeHtml(markContactedLabel())}</p>
        <div class="field-mode-contact-chips">
          ${CONTACT_CHANNELS.map(ch => `<button type="button" class="field-mode-contact-chip" data-field-contact="${ch}" ${busy ? 'disabled' : ''}>${escapeHtml(contactChannelLabel(ch))}</button>`).join('')}
        </div>
        <p class="field-mode-note">${escapeHtml(t('cct_field_note'))}</p>
      </div>
      <div class="field-mode-notavail">
        <p class="field-mode-waada-label">🚪 ${escapeHtml(t('fmna_title'))}</p>
        ${existingNotAvailable ? `<p class="field-mode-note">${escapeHtml(t('fmna_marked_today'))}: ${escapeHtml(existingNotAvailable.icon)} ${escapeHtml(t(existingNotAvailable.labelKey))}${existingNotAvailable.note ? ` · ${escapeHtml(existingNotAvailable.note)}` : ''}</p>` : ''}
        <div class="field-mode-waada-chips">
          ${FIELD_NOT_AVAILABLE_REASONS.map((reason) => `<button type="button" class="field-mode-waada-chip${notAvailableReason === reason.outcome ? ' is-active' : ''}" data-field-notavail="${escapeHtml(reason.outcome)}" ${busy ? 'disabled' : ''}>${escapeHtml(reason.icon)} ${escapeHtml(t(reason.labelKey))}</button>`).join('')}
        </div>
        <input class="field-mode-notavail-note" type="text" maxlength="120" placeholder="${escapeHtml(t('fmna_note_placeholder'))}" aria-label="${escapeHtml(t('fmna_note_placeholder'))}">
        <div class="field-mode-action-grid">
          <button type="button" class="field-mode-action-btn" data-field-action="notavail-save" ${notAvailableReason && !busy ? '' : 'disabled'}>${escapeHtml(t('fmna_save'))}</button>
          ${existingNotAvailable ? `<button type="button" class="field-mode-action-btn field-mode-back-btn" data-field-action="notavail-clear" ${busy ? 'disabled' : ''}>${escapeHtml(t('fmna_clear'))}</button>` : ''}
        </div>
      </div>
      <button type="button" class="field-mode-action-btn field-mode-back-btn" data-field-action="back">← Back to list</button>
    </section>`;
  }

  /**
   * SEARCH FIX: the Advance sheet — shown for a zero-dues customer found
   * by search (the owner's November flow: he is standing with the
   * customer, the bill is paid, the money is for the NEXT bill) and for
   * any customer when the operator taps "Advance payment" on the dues
   * sheet. The Advance checkbox is pre-ticked (the PR #488 pattern);
   * with zero dues it cannot be unticked — an untagged payment against
   * a fully-paid bill is exactly what the owner ruled out — while with
   * dues present, unticking returns to the normal collect sheet.
   */
  // SISP-126: the Remainder Waada row on the custom-amount sheet — the
  // sheet's only place a partial amount against dues can be typed (the
  // dues sheet itself is full-amount 1-tap buttons by design). The
  // remainder comes from the shared computeRemainderWaada over the
  // sheet's own engine figure (entry.totalDues, from
  // getPendingCollectionCustomers) minus the typed amount — the same
  // helper the Quick Collect modal uses, so both surfaces agree. Only
  // the row div is re-rendered here; the amount input is never rebuilt
  // while typing.
  function updateFieldRemainderRow() {
    const row = panelEl?.querySelector('#fieldModeRemainderWaadaRow');
    if (!row) return;
    const state = typeof getState === 'function' ? getState() : null;
    const entry = state && selectedId
      ? getPendingCollectionCustomers(state, '', 'all').find(e => e.id === selectedId)
      : null;
    const amount = Number(panelEl?.querySelector('#fieldModeAdvanceAmount')?.value);
    const partial = entry ? computeRemainderWaada(entry.totalDues, amount) : null;
    if (!partial) {
      row.hidden = true;
      row.innerHTML = '';
      fieldRemainderWaadaDate = null;
      fieldRemainderSkipped = false;
      return;
    }
    const dates = remainderWaadaChipDates(todayStr());
    if (!dates) { row.hidden = true; row.innerHTML = ''; return; }
    if (fieldRemainderWaadaDate
      && ![dates.plus3, dates.plus7, dates.tenth, dates.fifteenth].includes(fieldRemainderWaadaDate)) {
      fieldRemainderWaadaDate = null;
      fieldRemainderSkipped = false;
    }
    const chip = (key, label, date) =>
      `<button type="button" class="field-mode-waada-chip${fieldRemainderWaadaDate === date ? ' is-active' : ''}" data-field-remwaada="${key}" ${busy ? 'disabled' : ''}>${label} · ${escapeHtml(date.slice(5))}</button>`;
    row.innerHTML = `
      <p class="field-mode-waada-label">🤝 Baqi: ${escapeHtml(formatPKR(partial.remainder))} — Remainder Waada Date</p>
      <div class="field-mode-waada-chips">
        ${chip('plus3', '+3 days', dates.plus3)}
        ${chip('plus7', '+7 days', dates.plus7)}
        ${chip('tenth', '10th', dates.tenth)}
        ${chip('fifteenth', '15th', dates.fifteenth)}
        <button type="button" class="field-mode-waada-chip${fieldRemainderSkipped ? ' is-active' : ''}" data-field-remwaada="skip" ${busy ? 'disabled' : ''}>Skip</button>
      </div>
      ${fieldRemainderWaadaDate ? `<p class="field-mode-note">✓ Waada set for ${escapeHtml(fieldRemainderWaadaDate)}</p>` : ''}`;
    row.hidden = false;
  }

  function renderAdvancePanel(entry, state) {
    // SISP-126: a freshly rendered sheet starts with no waada armed
    // (the amount input is rebuilt empty at the same moment).
    fieldRemainderWaadaDate = null;
    fieldRemainderSkipped = false;
    const status = fieldModeCustomerStatus(state, entry.id);
    const zeroDues = entry.totalDues <= 0;
    const shops = fieldModeShopMethods();
    const methodButtons = [
      `<button type="button" class="field-mode-action-btn field-mode-cash-btn" data-field-advance-method="Cash" ${busy ? 'disabled' : ''}>💵 Cash Advance</button>`,
      ...shops.map(shop =>
        `<button type="button" class="field-mode-action-btn" data-field-advance-method="${escapeHtml(shop.method)}" ${busy ? 'disabled' : ''}>🏪 ${escapeHtml(shop.short)} Advance</button>`)
    ].join('');
    panelEl.innerHTML = `<section class="field-mode-actions" aria-label="Advance payment">
      <h3>${escapeHtml(entry.name)} <small>#${escapeHtml(entry.customerNumber)}</small></h3>
      <p class="field-mode-due-line">${zeroDues
        ? `✅ <strong>Paid in full — no dues.</strong>`
        : `Full pending: <strong>${escapeHtml(formatPKR(entry.totalDues))}</strong> · advance settles this first, the rest stays as credit.`}${status.advanceCredit > 0 ? ` Advance credit waiting: <strong>${escapeHtml(formatPKR(status.advanceCredit))}</strong>.` : ''}</p>
      <label class="field-mode-advance-toggle">
        <input type="checkbox" id="fieldModeAdvanceCheckbox" checked>
        <span>Advance payment (next bill credit)</span>
      </label>
      <input id="fieldModeAdvanceAmount" class="field-mode-advance-amount" type="number" inputmode="decimal" min="1" step="any" placeholder="Advance amount (PKR)" aria-label="Advance amount (PKR)">
      ${zeroDues ? '' : '<div class="field-mode-remainder-waada" id="fieldModeRemainderWaadaRow" hidden></div>'}
      <label class="field-mode-advance-target-label" for="fieldModeAdvanceTargetMonth">Advance for month</label>
      <select id="fieldModeAdvanceTargetMonth" class="field-mode-advance-target" aria-label="Advance for month">
        ${advanceTargetMonthOptions().map(m => `<option value="${escapeHtml(m)}" ${m === defaultAdvanceTargetMonth() ? 'selected' : ''}>${escapeHtml(fieldModeMonthLabel(m))}</option>`).join('')}
      </select>
      <div class="field-mode-action-grid">
        ${methodButtons}
      </div>
      ${fieldModePackageBoxMarkup(liveCustomer(entry.id))}
      ${speakDueBtn()}
      <p class="field-mode-note">Money received before its bill — it stays tagged as advance for the selected month and adjusts against that month's bill automatically.</p>
      ${zeroDues ? '' : '<button type="button" class="field-mode-action-btn field-mode-back-btn" data-field-action="advance-back">← Back to collection</button>'}
      <button type="button" class="field-mode-action-btn field-mode-back-btn" data-field-action="back">← Back to list</button>
    </section>`;
  }

  if (hideContactedToggle) {
    hideContactedToggle.addEventListener('change', () => {
      hideContacted = hideContactedToggle.checked === true;
      render();
    });
  }

  function syncNearestButton() {
    if (!nearestBtn) return;
    // Field Mode 6 fixes: the button carries a MapPin SVG beside the
    // label, so the label text goes in its own span — setting
    // textContent on the button would wipe the icon on every render.
    const labelEl = nearestBtn.querySelector('.field-mode-nearest-label');
    if (labelEl) labelEl.textContent = t('gpspin_nearest');
    else nearestBtn.textContent = t('gpspin_nearest');
    nearestBtn.classList.toggle('is-active', Boolean(nearestOrigin));
    nearestBtn.setAttribute('aria-pressed', nearestOrigin ? 'true' : 'false');
    if (nearestStatusEl && !nearestBusy) nearestStatusEl.textContent = '';
  }

  /**
   * SISP-92: toggles the nearest-first sort. Turning it on captures ONE
   * live fix; any failure (denied / unsupported / timeout) toasts and
   * leaves the normal order untouched — never a dead end. Turning it
   * off simply restores the normal order.
   */
  async function toggleNearest() {
    if (nearestBusy) return;
    if (nearestOrigin) {
      nearestOrigin = null;
      render();
      return;
    }
    nearestBusy = true;
    if (nearestStatusEl) nearestStatusEl.textContent = t('gpspin_locating');
    const result = await captureCurrentPosition();
    nearestBusy = false;
    if (result.ok) {
      nearestOrigin = { lat: result.lat, lng: result.lng };
    } else {
      toast(t('gpspin_location_failed'));
    }
    render();
  }

  function render() {
    if (!isOpen) return;
    const state = typeof getState === 'function' ? getState() : null;
    let base = activeEntries();
    // SISP-138: with the toggle on, customers already contacted today
    // leave the working list (zone counts below describe the filtered
    // base, so the chips stay honest). Default off = the list is
    // exactly as before.
    if (hideContacted) {
      const byId = new Map((state?.customers ?? []).map(c => [c.id, c]));
      base = base.filter(entry => !contactedToday(byId.get(entry.id), new Date()));
    }
    const groups = groupFieldModeZones(state, base);
    const zoneVisible = zoneKey === FIELD_MODE_ALL_ZONES
      ? base
      : (groups.find(g => g.key === zoneKey)?.entries ?? []);
    // SISP-133: shift filter, then the optional Now-match sort — both
    // pure re-orderings/filters of the visible list (visit-time-window.js);
    // search and zone behaviour above are untouched.
    const customerById = new Map((state?.customers ?? []).map(c => [String(c.id), c]));
    const windowOf = entry => customerVisitWindow(customerById.get(String(entry.id)) ?? entry);
    renderShiftFilters(zoneVisible, windowOf);
    const shiftFiltered = filterByVisitShift(zoneVisible, windowOf, shiftKey);
    // SISP-79: with the 🎯 toggle on, only customers whose habitual
    // pay window contains today stay in the list (zone filter first,
    // then the habit filter — the two compose).
    const habitFiltered = likelyOnly
      ? filterLikelyToPayEntries(shiftFiltered, state?.customers ?? [], Number(todayStr().slice(8, 10)))
      : shiftFiltered;
    // SISP-92: nearest-first layers on top of search + zone filtering —
    // it reorders the SAME visible set, it never adds or hides anyone.
    let visible = nearestOrigin
      ? sortEntriesByNearest(habitFiltered, state?.customers ?? [], nearestOrigin)
      : habitFiltered;
    if (nowMatchFirst) visible = sortByVisitWindowNowMatch(visible, windowOf, new Date());
    // QC-1: stops marked Not Available today sort to the bottom of
    // the working list (skip-this-round) — they stay visible with
    // their badge and stay findable by search; the mark itself is
    // what decides, never the payment state.
    visible = sortFieldModeEntriesWithNotAvailableLast(visible, getFieldRouteOutcomes());
    syncNearestButton();
    // Field Mode 6 fixes: the in-input Clear shows only while the
    // search box holds text — render() already runs on every keystroke,
    // so no new listener. The input's own value is the source of truth.
    if (searchClearBtn) searchClearBtn.hidden = !(searchInput?.value ?? '').trim();
    // One engine pass shared by every card's colour status.
    const allocations = state ? calculatePaymentAllocations(state) : null;
    const statusById = new Map(visible.map(entry => [
      entry.id,
      state ? fieldModeCustomerStatus(state, entry.id, allocations) : null
    ]));
    // QC-2: one scorer pass shared by every card's priority badge —
    // the same map the picker builds, so both surfaces agree.
    const priorityById = qc2PriorityByCustomerId(state ? buildSmartDuesRecovery(state, new Date()) : null);
    renderZoneFilters(groups, base);
    renderNearbyHints();
    renderList(visible, statusById, priorityById);
    renderPanel();
  }

  function selectCustomer(id) {
    selectedId = id;
    lastReceipt = null;
    lastReceiptAdvance = false;
    lastReceiptAdvanceTarget = null;
    panelMode = 'collect';
    // SISP-168: moving on to any customer (incl. a tapped hint row)
    // ends the previous stop's hint card.
    nearbyHints = [];
    fieldRemainderWaadaDate = null;
    fieldRemainderSkipped = false;
    // QC-1: a fresh sheet starts with no reason armed.
    notAvailableReason = null;
    render();
  }

  // SISP-65: speaks the selected customer's name + net due through
  // speakCustomerDue (the engine figures, never a second computation).
  // With no speech engine on the device the exact text is toasted
  // instead — the operator still gets the figures, never a dead end.
  function speakDue() {
    if (!selectedId) return;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return;
    const { text, spoken } = speakCustomerDue(state, selectedId);
    if (!spoken && text) toast(text);
  }

  async function collect(method) {
    if (busy || !selectedId) return;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return;
    const fresh = getPendingCollectionCustomers(state, '', 'all-dues').find(e => e.id === selectedId);
    if (!fresh) {
      toast('No pending balance for this customer.');
      selectedId = null;
      render();
      return;
    }
    // SISP-146: 5-minute double-tap guard — the same amount + method
    // was already collected from this customer moments ago. Ask through
    // the shared themed confirm; cancelling records nothing.
    const recentDuplicate = findDuplicatePayment(state, {
      customerId: selectedId,
      amount: fresh.totalDues,
      method,
      date: getPakistanLocalDate()
    });
    if (recentDuplicate && !(await askDuplicatePayment(recentDuplicate, formatPKR))) {
      render();
      return;
    }
    if (!(await confirmNotBackdated({ entryKind: 'payment', entryDate: getPakistanLocalDate() }, state))) {
      render();
      return;
    }
    busy = true;
    renderPanel();
    try {
      const { nextState, receipt, whatsapp } = collectFieldModePayment(state, fresh, method);
      if (typeof onSaveState === 'function') onSaveState(nextState);
      // QC-1: a real collection supersedes a stale not-available
      // mark for this stop (the visit DID end in money).
      markFieldVisitPaid(receipt.customerId);
      lastReceipt = { receipt, whatsapp };
      lastReceiptAdvance = false;
      lastReceiptAdvanceTarget = null;
      // SISP-141: with a host onCollected, the floating 10-second undo
      // toast replaces the plain confirmation (it carries the same
      // amount + name, plus the Undo action). Advance collections use
      // a different path (collectAdvance) and never offer this toast.
      if (typeof onCollected === 'function') {
        onCollected({
          customerId: receipt.customerId,
          month: receipt.month,
          paymentId: receipt.paymentId,
          amount: receipt.amount,
          customerName: receipt.customerName
        });
      } else {
        toast(`${formatPKR(receipt.amount)} collected from ${receipt.customerName}.`);
      }
    } catch (err) {
      toast(err?.message || 'Could not record payment.');
    } finally {
      busy = false;
    }
    render();
  }

  // SISP-116: 1-tap loose-change collection (Cash, round-note tender).
  function collectLooseChange(tendered) {
    if (busy || !selectedId) return;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return;
    const fresh = getPendingCollectionCustomers(state, '', 'all-dues').find(e => e.id === selectedId);
    if (!fresh) {
      toast('No pending balance for this customer.');
      selectedId = null;
      render();
      return;
    }
    busy = true;
    renderPanel();
    try {
      const { nextState, receipt, whatsapp } = collectFieldModeLooseChange(state, fresh, 'Cash', tendered);
      if (typeof onSaveState === 'function') onSaveState(nextState);
      // QC-1: a real collection supersedes a stale not-available
      // mark for this stop (the visit DID end in money).
      markFieldVisitPaid(receipt.customerId);
      // SISP-168: neighbours are derived from the POST-payment state
      // (nextState already carries the recorded collection), fresh on
      // every collection — a stale card can never survive a new stop.
      nearbyHints = buildNearbyUnpaidHints(nextState, fresh.id, calculatePaymentAllocations(nextState));
      lastReceipt = { receipt, whatsapp };
      lastReceiptAdvance = false;
      lastReceiptAdvanceTarget = null;
      toast(`${formatPKR(receipt.amount)} collected from ${receipt.customerName}.`);
    } catch (err) {
      toast(err?.message || 'Could not record payment.');
    } finally {
      busy = false;
    }
    render();
  }

  // Voice payment (Option 1) — the Field Mode context for
  // startVoicePayment (voice-payment.js). Field Mode has no payment form
  // to prefill: prefill selects the customer (the panel opens on them)
  // and stores the parsed values; submit() records them through
  // collectVoiceAmount — the collect() shape (duplicate guard, busy
  // guard, onSaveState, markFieldVisitPaid, receipt panel, host 10 s
  // Undo toast) with the spoken amount instead of the full dues.
  let voicePendingValues = null;

  function fmVoiceRoster() {
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return [];
    return getPendingCollectionCustomers(state, '', 'all').map((entry) => ({
      id: entry.id,
      name: entry.name,
      mohalla: entry.mohalla || '',
      archived: false,
      totalDuesCents: Math.round((entry.totalDues || 0) * 100),
    }));
  }

  function fmVoiceDues(customerId) {
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return null;
    const entry = getPendingCollectionCustomers(state, '', 'all')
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
      openMonths,
      currentMonth: getPakistanLocalDate().slice(0, 7),
      targetMonth: entry.targetMonth,
      largeCashThresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS,
    };
  }

  function fmVoicePrefill(values) {
    if (!values || !values.customerId) return false;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return false;
    const entry = getPendingCollectionCustomers(state, '', 'all-dues')
      .find((e) => e.id === values.customerId);
    if (!entry) return false;
    voicePendingValues = values;
    selectCustomer(values.customerId);
    return true;
  }

  function fmVoiceSubmit() {
    const values = voicePendingValues;
    voicePendingValues = null;
    if (!values) return false;
    void collectVoiceAmount(values);
    return true;
  }

  async function collectVoiceAmount(values) {
    if (busy) return;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return;
    const fresh = getPendingCollectionCustomers(state, '', 'all-dues')
      .find((e) => e.id === values.customerId);
    if (!fresh) {
      toast('No pending balance for this customer.');
      return;
    }
    const recentDuplicate = findDuplicatePayment(state, {
      customerId: values.customerId,
      amount: values.amount,
      method: values.method,
      date: getPakistanLocalDate(),
    });
    if (recentDuplicate && !(await askDuplicatePayment(recentDuplicate, formatPKR))) {
      render();
      return;
    }
    // Duplicate TID guard: voice payment par ye jaanch pehle thi
    // hi nahi — wohi TID do accounton par lag sakti thi. Warning
    // ke baghair save nahi; faisla aggregate ginti mein jata hai.
    const voiceTxnId = String(values.transactionId ?? '').trim();
    if (voiceTxnId && isDigitalPaymentMethod(values.method)) {
      const tidDup = findDuplicatePaymentReference(state, voiceTxnId);
      if (tidDup) {
        const ask = typeof window !== 'undefined' && typeof window.appConfirm === 'function'
          ? window.appConfirm({ tone: 'warning', title: t('qc_dup_confirm_title'), subject: t('qc_dup_subject', null, { txn: voiceTxnId }), message: t('qc_dup_confirm_message', null, { date: tidDup.date || tidDup.paymentDate || '', name: tidDup.customerName || '', number: tidDup.customerNumber || '?', month: tidDup.month || tidDup.billMonth || '', amount: Number(tidDup.amount || 0).toLocaleString('en-PK') }), confirmLabel: t('qc_dup_save_anyway') })
          : Promise.resolve(false);
        const answer = await Promise.resolve(ask).catch(() => false);
        try { recordDuplicateTidDecision({ amount: values.amount, method: values.method, date: getPakistanLocalDate() }, answer === 'confirm' || answer === true); } catch { /* aggregate ginti flow nahi rokti */ }
        if (!(answer === 'confirm' || answer === true)) { render(); return; }
      }
    }
    if (!(await confirmNotBackdated({ entryKind: 'payment', entryDate: getPakistanLocalDate() }, state))) {
      render();
      return;
    }
    busy = true;
    renderPanel();
    try {
      const { nextState, receipt, whatsapp } = collectFieldModeVoicePayment(
        state, fresh, values.method, values.amount, values.month, values.transactionId,
      );
      if (typeof onSaveState === 'function') onSaveState(nextState);
      markFieldVisitPaid(receipt.customerId);
      nearbyHints = buildNearbyUnpaidHints(nextState, fresh.id, calculatePaymentAllocations(nextState));
      lastReceipt = { receipt, whatsapp };
      lastReceiptAdvance = false;
      lastReceiptAdvanceTarget = null;
      if (typeof onCollected === 'function') {
        onCollected({
          customerId: receipt.customerId,
          month: receipt.month,
          paymentId: receipt.paymentId,
          amount: receipt.amount,
          customerName: receipt.customerName,
        });
      } else {
        toast(`${formatPKR(receipt.amount)} collected from ${receipt.customerName}.`);
      }
    } catch (err) {
      toast(err?.message || 'Could not record payment.');
    } finally {
      busy = false;
    }
    render();
  }

  /**
   * SEARCH FIX: records an Advance from the advance sheet. The amount is
   * read from the sheet's input at tap time (the Waada custom-date
   * pattern); the record goes through collectFieldModeAdvance so it is
   * stored tagged kind 'advance' and the receipt card (WA / 58mm / PNG)
   * renders exactly like a normal collection.
   */
  async function collectAdvance(method) {
    if (busy || !selectedId) return;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return;
    const entry = getPendingCollectionCustomers(state, '', 'all').find(e => e.id === selectedId);
    if (!entry) {
      toast('This customer is not available for collection.');
      selectedId = null;
      render();
      return;
    }
    const amountInput = panelEl?.querySelector('#fieldModeAdvanceAmount');
    const amount = amountInput ? Number(amountInput.value) : NaN;
    const targetInput = panelEl?.querySelector('#fieldModeAdvanceTargetMonth');
    const targetMonth = targetInput ? targetInput.value : undefined;
    // SISP-126: capture the armed remainder-waada date BEFORE the busy
    // re-render below rebuilds the sheet (which resets the choice).
    const remainderWaadaDate = fieldRemainderWaadaDate || undefined;
    // SISP-146: the same 5-minute double-tap guard covers advance
    // collections — an advance is a payment too (see the module header).
    const recentDuplicate = Number.isFinite(amount) && amount > 0
      ? findDuplicatePayment(state, { customerId: selectedId, amount, method, date: getPakistanLocalDate() })
      : null;
    if (recentDuplicate && !(await askDuplicatePayment(recentDuplicate, formatPKR))) {
      render();
      return;
    }
    if (!(await confirmNotBackdated({ entryKind: 'payment', entryDate: getPakistanLocalDate() }, state))) {
      render();
      return;
    }
    busy = true;
    renderPanel();
    try {
      const { nextState, receipt, whatsapp, wadaRecords: nextWadaRecords, wadaMirrorStatus } = collectFieldModeAdvance(state, entry, { amount, method, targetMonth, remainderWaadaDate, wadaRecords: typeof getWadaRecords === 'function' ? getWadaRecords() : undefined });
      if (typeof onSaveState === 'function') onSaveState(nextState);
      // Sharafat 64: a remainder waada stamped by this advance is
      // mirrored into the wada-record store — the caller saves the
      // returned list; the recorder never writes it itself.
      if (wadaMirrorStatus === 'written' && typeof onWadaRecords === 'function') onWadaRecords(nextWadaRecords);
      // QC-1: a real collection supersedes a stale not-available
      // mark for this stop (the visit DID end in money).
      markFieldVisitPaid(receipt.customerId);
      lastReceipt = { receipt, whatsapp };
      lastReceiptAdvance = true;
      // The receipt card names the month from the RECORDED payment
      // (sanitized by core), never from the raw select value.
      const recordedCustomer = nextState.customers.find(c => c.id === entry.id);
      const recordedPayment = (recordedCustomer?.bills ?? []).flatMap(b => b.payments ?? []).find(p => p.id === receipt.paymentId);
      lastReceiptAdvanceTarget = advancePaymentTargetMonth(recordedPayment);
      panelMode = 'collect';
      toast(`Advance ${formatPKR(receipt.amount)} recorded for ${receipt.customerName}.`);
    } catch (err) {
      toast(err?.message || 'Could not record advance payment.');
    } finally {
      busy = false;
    }
    render();
  }

  /**
   * FU2: applies the Change Package pick from either sheet. Mirrors the
   * Quick Collect handler exactly: the pure change runs on the CURRENT
   * host state, a no-op pick only toasts, a real change saves through
   * the host and the success toast's Undo restores the exact pre-change
   * state. The sheet is NOT re-rendered mid-flight (that would lose the
   * pick) — the button/select are disabled in place, and the closing
   * render() re-derives the entry from the saved state, so the dues
   * line and the Cash Full / shop amounts immediately show the new fee.
   * panelMode resets to 'collect': when the change itself creates dues
   * (the paid-in-full upgrade), the operator lands on the collect sheet
   * facing the recomputed amount; a still-zero-dues customer (FREE /
   * paused) stays on the advance sheet by the totalDues rule.
   */
  // Plan 620: restore the advance sheet's typed amount after a
  // package-change re-render (polish #13's rule, advance-sheet shape).
  // The advance input has no prefill by design, so any non-empty
  // figure is the operator's own and survives; an empty field stays
  // empty. The captured value is written back only when the advance
  // sheet is showing again — when the change routes to the collect
  // sheet there is no advance input to restore.
  function restoreAdvanceAmount(captured) {
    if (!captured) return;
    const input = panelEl?.querySelector('#fieldModeAdvanceAmount');
    if (input) input.value = captured;
  }

  function changePackage() {
    if (busy || packageChangeBusy || !selectedId) return;
    // Plan 620: capture the advance sheet's typed amount BEFORE the
    // closing render() rebuilds the sheet and its input empty.
    const advanceAmountBeforeChange = panelEl?.querySelector('#fieldModeAdvanceAmount')?.value ?? '';
    const select = panelEl?.querySelector('#fieldModePackageSelect');
    if (!select?.value) return;
    const state = typeof getState === 'function' ? getState() : null;
    if (!state) return;
    const entry = getPendingCollectionCustomers(state, '', 'all').find(e => e.id === selectedId);
    if (!entry) {
      toast('This customer is not available for collection.');
      selectedId = null;
      render();
      return;
    }
    const applyBtn = panelEl?.querySelector('[data-field-action="change-package"]');
    packageChangeBusy = true;
    if (applyBtn) applyBtn.disabled = true;
    select.disabled = true;
    try {
      const beforeState = state;
      const result = changeFieldModePackage(beforeState, entry, select.value, new Date());
      if (!result.changed) {
        toast(t('qcpkg_same'));
        return;
      }
      if (typeof onSaveState === 'function') onSaveState(result.nextState);
      panelMode = 'collect';
      const message = !result.billSkipped && result.bill
        ? t('qcpkg_done', null, {
          label: result.package.label,
          month: result.month,
          amount: formatPKR(Number(result.bill.dueAmount)),
          due: formatPKR(result.balanceDue ?? 0)
        })
        : t('qcpkg_done_nobill', null, { label: result.package.label, month: result.month });
      toastAction(message, {
        type: 'success',
        title: t('qcpkg_change_btn'),
        actionLabel: t('qcpkg_undo'),
        duration: 8000,
        onAction: () => {
          if (typeof onSaveState === 'function') onSaveState(beforeState);
          panelMode = 'collect';
          render();
          // Plan 620: the Undo re-render rebuilds the sheet too —
          // restore the same pre-change figure.
          restoreAdvanceAmount(advanceAmountBeforeChange);
        }
      });
    } catch (err) {
      toast(err?.message || 'Could not change package.');
    } finally {
      packageChangeBusy = false;
    }
    render();
    restoreAdvanceAmount(advanceAmountBeforeChange);
  }

  // SISP-138: Mark-contacted — the lineman records that he already
  // reached this customer today (a call from his own phone, an SMS, a
  // WhatsApp, or standing at the door). Same state path as applyWaada:
  // pure customer transform -> mapped into a new state -> onSaveState.
  function applyContact(channel) {
    if (busy || !selectedId) return;
    const state = typeof getState === 'function' ? getState() : null;
    const customer = liveCustomer(selectedId);
    if (!state || !customer) return;
    try {
      const updated = stampContact(customer, channel, new Date());
      const nextState = {
        ...state,
        customers: state.customers.map(c => (c.id === customer.id ? updated : c))
      };
      if (typeof onSaveState === 'function') onSaveState(nextState);
      toast(contactMarkedMessage(channel));
    } catch (err) {
      toast(err?.message || 'Could not mark the contact.');
    }
    render();
  }

  // QC-1: records the armed reason + the typed note as today's
  // visit mark for the selected stop. No payment, no bill change —
  // the two route stores only. The Save button is disabled until a
  // reason is armed, so a tap here always has one; the guard is
  // belt-and-braces for a programmatic call.
  function saveNotAvailableMark() {
    if (busy || !selectedId || !notAvailableReason) return;
    const noteInput = panelEl?.querySelector('.field-mode-notavail-note');
    const record = saveFieldNotAvailableMark(selectedId, notAvailableReason, noteInput ? noteInput.value : '');
    if (!record) return;
    notAvailableReason = null;
    toast(t('fmna_saved'));
    render();
  }

  // QC-1: clears today's mark (outcome + note) for the selected stop.
  function clearNotAvailableMark() {
    if (busy || !selectedId) return;
    clearFieldNotAvailableMark(selectedId);
    notAvailableReason = null;
    toast(t('fmna_cleared'));
    render();
  }

  function applyWaada(chip) {
    if (busy || !selectedId) return;
    const state = typeof getState === 'function' ? getState() : null;
    const customer = liveCustomer(selectedId);
    if (!state || !customer) return;
    try {
      const customInput = panelEl?.querySelector('#fieldModeWaadaCustomDate');
      // Plan 608: a typed past date is refused with the keyed message
      // before it reaches the writer (chips can never be past, so this
      // fires only for a typed custom date).
      if (chip === 'custom' && isWaadaDateInPast(customInput ? customInput.value : null, todayStr())) {
        toast(t('prv_wr_toast_past_date'));
        return;
      }
      const updated = chip === 'clear'
        ? clearFieldModeWaada(customer)
        : applyFieldModeWaadaChip(customer, chip, todayStr(), customInput ? customInput.value : null);
      // Sharafat 64: a chip-set waada goes through the single writer,
      // so it is mirrored into the wada-record store (the
      // dashboard/history) as well as the live promise. Clearing writes
      // no record — a cleared promise is not a new promise.
      let waadaed = updated;
      if (chip !== 'clear') {
        const written = setLiveWaada(updated, typeof getWadaRecords === 'function' ? getWadaRecords() : [], { promiseDate: updated.promiseDate, promiseAmount: updated.promiseAmount, promiseNote: updated.promiseNote });
        waadaed = written.customer;
        if (written.mirrorWritten && typeof onWadaRecords === 'function') onWadaRecords(written.records);
      }
      const nextState = {
        ...state,
        customers: state.customers.map(c => (c.id === customer.id ? waadaed : c))
      };
      if (typeof onSaveState === 'function') onSaveState(nextState);
      toast(chip === 'clear' ? 'Waada promise cleared.' : `Waada set: ${waadaed.promiseDate}.`);
    } catch (err) {
      toast(err?.message || 'Could not set promise.');
    }
    render();
  }

  function open(fromHash = false) {
    if (isOpen) return;
    isOpen = true;
    openedViaHash = fromHash;
    view.hidden = false;
    document.body.classList.add('field-mode-open');
    toggleBtn.setAttribute('aria-pressed', 'true');
    toggleBtn.classList.add('is-active');
    render();
    if (searchInput) searchInput.focus();
  }

  /**
   * SISP-175: the dashboard Mohalla card's 🏍️ Field Collect entry point.
   * Scopes the list to the card's population (canonicalMohalla over
   * mohalla || area — the card rule) and opens. Any spelling of the
   * mohalla resolves; a blank/unresolvable value degrades to a plain
   * open rather than an empty scope. The scope is session-only state —
   * nothing is persisted.
   */
  function openForMohalla(mohalla) {
    const target = canonicalMohalla(mohalla ?? '');
    if (!target) {
      open(false);
      return;
    }
    mohallaFilter = target;
    zoneKey = FIELD_MODE_ALL_ZONES;
    query = '';
    if (searchInput) searchInput.value = '';
    resetSelection();
    if (isOpen) render();
    else open(false);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    mohallaFilter = null;
    nearbyHints = [];
    view.hidden = true;
    document.body.classList.remove('field-mode-open');
    toggleBtn.setAttribute('aria-pressed', 'false');
    toggleBtn.classList.remove('is-active');
    if (openedViaHash && typeof window !== 'undefined' && isFieldModeHash(window.location.hash)) {
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch { /* ignore */ }
    }
    openedViaHash = false;
  }

  function toggle() {
    if (isOpen) close();
    else {
      mohallaFilter = null;
      open(false);
    }
  }

  toggleBtn.addEventListener('click', toggle);
  if (closeBtn) closeBtn.addEventListener('click', close);
  // Plan 97 (Plan 1-100): sunlight-readable field view toggle. Display
  // only: it adds or removes the .field-view-big class on the overlay
  // (default ON — the collector is outdoors by definition) and never
  // touches a payment, visit, or route record. Session-only: reopening
  // Field Mode always starts in the sunlight view.
  const bigViewToggleBtn = document.getElementById('fieldModeBigViewToggleBtn');
  if (view && bigViewToggleBtn) {
    view.classList.add('field-view-big');
    bigViewToggleBtn.classList.add('is-active');
    bigViewToggleBtn.setAttribute('aria-pressed', 'true');
    bigViewToggleBtn.addEventListener('click', () => {
      const enabled = view.classList.toggle('field-view-big');
      bigViewToggleBtn.classList.toggle('is-active', enabled);
      bigViewToggleBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    });
  }
  const resetSelection = () => {
    selectedId = null;
    lastReceipt = null;
    lastReceiptAdvance = false;
    lastReceiptAdvanceTarget = null;
    panelMode = 'collect';
    nearbyHints = [];
    // QC-1: leaving the sheet disarms the reason, like the
    // remainder-waada chip above.
    notAvailableReason = null;
  };
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      query = searchInput.value;
      // SISP-175: search is global (SEARCH FIX) — typing ends the
      // dashboard-card scope rather than searching inside it.
      mohallaFilter = null;
      resetSelection();
      render();
    });
  }
  if (searchClearBtn) {
    searchClearBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      query = '';
      resetSelection();
      render();
      if (searchInput) searchInput.focus();
    });
  }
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
        surface: 'field',
        micButton: voiceMicBtn,
        roster: fmVoiceRoster(),
        getDues: fmVoiceDues,
        prefill: fmVoicePrefill,
        submit: fmVoiceSubmit,
      });
    });
  }
  if (nearestBtn) {
    nearestBtn.addEventListener('click', () => { void toggleNearest(); });
  }
  if (zoneFiltersEl) {
    zoneFiltersEl.addEventListener('click', (event) => {
      // SISP-79: the 🎯 toggle is a view filter, not a zone — handle it
      // before the zone branch so it never touches zoneKey.
      const likelyChipBtn = event.target.closest?.('[data-field-likely]');
      if (likelyChipBtn) {
        likelyOnly = !likelyOnly;
        resetSelection();
        render();
        return;
      }
      const chip = event.target.closest?.('[data-field-zone]');
      if (!chip) return;
      zoneKey = chip.getAttribute('data-field-zone') || FIELD_MODE_ALL_ZONES;
      // SISP-175: a manual zone choice replaces the dashboard-card
      // scope — except the scope's own "all" chip, which is zone 'all'
      // already and simply re-renders the mohalla view.
      if (zoneKey !== FIELD_MODE_ALL_ZONES) mohallaFilter = null;
      resetSelection();
      render();
    });
  }
  if (shiftFiltersEl) {
    shiftFiltersEl.addEventListener('click', (event) => {
      const nowChip = event.target.closest?.('[data-field-now-match]');
      if (nowChip) {
        nowMatchFirst = !nowMatchFirst;
        render();
        return;
      }
      const chip = event.target.closest?.('[data-field-shift]');
      if (!chip) return;
      shiftKey = chip.getAttribute('data-field-shift') || 'all';
      resetSelection();
      render();
    });
  }
  if (listEl) {
    listEl.addEventListener('click', (event) => {
      // QC-3: the card's Call / Location / Collect row is checked
      // FIRST. Call and Location are plain links — the browser follows
      // them, so they need no handler here. Collect does exactly what
      // tapping the card does, so it falls through to the card path
      // below instead of opening a second payment flow.
      const qc3Action = event.target.closest?.('[data-qc3-action]');
      if (qc3Action && qc3Action.dataset.qc3Action !== 'collect') return;
      const card = event.target.closest?.('[data-field-customer-id]');
      if (!card) return;
      selectCustomer(card.getAttribute('data-field-customer-id'));
    });
  }
  if (hintsEl) {
    // SISP-168: a hint-row tap is the ordinary selectCustomer() seam
    // (the neighbour's collect sheet opens); the ✕ only dismisses.
    hintsEl.addEventListener('click', (event) => {
      if (event.target.closest?.('[data-field-nearby-dismiss]')) {
        nearbyHints = [];
        renderNearbyHints();
        return;
      }
      const row = event.target.closest?.('[data-field-nearby-id]');
      if (!row) return;
      selectCustomer(row.getAttribute('data-field-nearby-id'));
    });
  }
  if (panelEl) {
    // SEARCH FIX: the Advance checkbox lives on the advance sheet. With
    // dues present, unticking returns to the normal collect sheet; with
    // zero dues it stays ticked (an untagged payment on a paid bill is
    // the owner's ruled-out double-record) and explains itself.
    panelEl.addEventListener('change', (event) => {
      // FU2: picking a package in the Change Package row arms the apply
      // button (the Quick Collect pattern); the current package's own
      // option is disabled in the markup, so any pick is a real change.
      if (event.target?.id === 'fieldModePackageSelect') {
        const applyBtn = panelEl.querySelector('[data-field-action="change-package"]');
        if (applyBtn) applyBtn.disabled = !event.target.value || packageChangeBusy;
        return;
      }
      if (event.target?.id !== 'fieldModeAdvanceCheckbox') return;
      const state = typeof getState === 'function' ? getState() : null;
      const entry = state
        ? getPendingCollectionCustomers(state, '', 'all').find(e => e.id === selectedId)
        : null;
      if (!entry || entry.totalDues > 0) {
        panelMode = 'collect';
        render();
      } else {
        event.target.checked = true;
        toast('This bill is already fully paid. Record money received early as an Advance payment instead — it stays tagged as advance credit for the next bill.');
      }
    });
    // SISP-126: typing a partial amount on the custom-amount sheet
    // reveals/updates the Remainder Waada row live.
    panelEl.addEventListener('input', (event) => {
      if (event.target?.id === 'fieldModeAdvanceAmount') updateFieldRemainderRow();
    });
    panelEl.addEventListener('click', (event) => {
      // SISP-126: remainder-waada chips arm/disarm the date that rides
      // the next collect tap; nothing persists on the tap itself.
      const remBtn = event.target.closest?.('[data-field-remwaada]');
      if (remBtn) {
        const key = remBtn.getAttribute('data-field-remwaada');
        if (key === 'skip') {
          fieldRemainderWaadaDate = null;
          fieldRemainderSkipped = true;
        } else {
          const dates = remainderWaadaChipDates(todayStr());
          if (dates?.[key]) {
            fieldRemainderWaadaDate = dates[key];
            fieldRemainderSkipped = false;
          }
        }
        updateFieldRemainderRow();
        return;
      }
      const advanceBtn = event.target.closest?.('[data-field-advance-method]');
      if (advanceBtn) {
        collectAdvance(advanceBtn.getAttribute('data-field-advance-method') || 'Cash');
        return;
      }
      // QC-1: arming a Not Available reason toggles the chips in
      // place — a re-render here would drop the typed note (the
      // change-package pattern). Nothing is recorded on the tap.
      const notAvailBtn = event.target.closest?.('[data-field-notavail]');
      if (notAvailBtn) {
        notAvailableReason = notAvailBtn.getAttribute('data-field-notavail');
        panelEl.querySelectorAll('[data-field-notavail]').forEach((btn) => {
          btn.classList.toggle('is-active', btn.getAttribute('data-field-notavail') === notAvailableReason);
        });
        const saveBtn = panelEl.querySelector('[data-field-action="notavail-save"]');
        if (saveBtn) saveBtn.disabled = false;
        return;
      }
      const actionBtn = event.target.closest?.('[data-field-action]');
      if (actionBtn) {
        const action = actionBtn.getAttribute('data-field-action');
        if (action === 'cash') collect('Cash');
        else if (action === 'notavail-save') saveNotAvailableMark();
        else if (action === 'notavail-clear') clearNotAvailableMark();
        else if (action === 'change-package') changePackage();
        else if (action === 'loose-change') collectLooseChange(Number(actionBtn.getAttribute('data-field-tender')));
        else if (action === 'shop') collect(actionBtn.getAttribute('data-field-method') || 'Cash');
        else if (action === 'advance') {
          panelMode = 'advance';
          render();
        }
        else if (action === 'advance-back') {
          panelMode = 'collect';
          render();
        }
        else if (action === 'speakDue') speakDue();
        else if (action === 'print58') {
          // SISP-31: 1-tap 58mm slip through the host's EXISTING thermal
          // path (same printPaymentReceipt format 'thermal-58' the profile
          // history buttons use). No second printer is built here.
          if (lastReceipt && typeof onPrint58mm === 'function') {
            try {
              onPrint58mm(lastReceipt.receipt);
            } catch (err) {
              toast(err?.message || 'Could not print the 58mm slip.');
            }
          }
        }
        else if (action === 'pngReceipt') {
          // SISP-41: 1-tap stamped PNG receipt through the host's EXISTING
          // SISP-6 path (same downloadPngReceipt the profile history
          // buttons use). No second generator is built here.
          if (lastReceipt && typeof onPngReceipt === 'function') {
            try {
              onPngReceipt(lastReceipt.receipt);
            } catch (err) {
              toast(err?.message || 'Could not generate the PNG receipt.');
            }
          }
        }
        else if (action === 'next' || action === 'back') {
          resetSelection();
          render();
          // Collect-next-after-success: 'next' only — the next
          // pending customer must be unmissable. The Field Mode
          // view has no own scroller (the document scrolls), and
          // the first card sits below the fold even at the top, so
          // scroll the window to the top AND bring the first
          // pending card into view. Guarded: with no pending
          // customer left the empty state is the answer and there
          // is no card to scroll to. 'back' keeps the old
          // behaviour (no scroll).
          if (action === 'next') {
            if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
            listEl?.querySelector('.field-mode-customer-btn')?.scrollIntoView?.({ block: 'nearest' });
          }
        }
        return;
      }
      const contactBtn = event.target.closest?.('[data-field-contact]');
      if (contactBtn) {
        applyContact(contactBtn.getAttribute('data-field-contact'));
        return;
      }
      const waadaBtn = event.target.closest?.('[data-field-waada]');
      if (waadaBtn) applyWaada(waadaBtn.getAttribute('data-field-waada'));
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen) close();
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => {
      if (isFieldModeHash(window.location.hash)) open(true);
      else if (isOpen && openedViaHash) close();
    });
    if (isFieldModeHash(window.location.hash)) open(true);
  }

  return { open, openForMohalla, close, toggle, isOpen: () => isOpen, refresh: render };
}
