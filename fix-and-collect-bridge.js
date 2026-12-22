/**
 * fix-and-collect-bridge.js — SISP-163: [🔧💰 Fix & Collect] badge on open
 * complaints for unpaid customers, a combined Resolve + Collect flow, and
 * automated-reminder suppression while a service fault is open.
 *
 * The field reality: a lineman is at the customer's door fixing their line
 * while the same customer still owes the month's bill. This module connects
 * the two facts the app already records — the complaint ledgers
 * (complaint-register.js CMP-* entries and complaint-tickets.js TKT-*
 * field tickets) and the billing engine's outstanding figure — without
 * inventing any new money math:
 *
 * - DUE FIGURE: fixCollectDuePkr derives a customer's total outstanding
 *   exactly the way dashboard-top-defaulters.js (the defaulter surface)
 *   does: Σ over the customer's bills of calculatePaymentAllocations'
 *   per-month balanceDueCents (with that surface's unpriced-bill fallback).
 *   FREE connections owe 0 by the owner's rule (they are never billed).
 *   Archived customers are derived like everyone else — an archived
 *   customer's open complaint with real dues still shows the truth.
 * - FAULT SET: a complaint suppresses reminders / counts as a "fix" only
 *   when it is a concrete SERVICE fault. From COMPLAINT_CATEGORIES, every
 *   category except the catch-all 'Other' names a real fault (fiber cut,
 *   charger off, splice loss, router config, CAT6, WAPDA power, main
 *   uplink) — there is no billing-dispute category in the register, and
 *   'Other' is deliberately unclassifiable, so it never suppresses.
 *   From TICKET_PRESETS, every preset is a service fault; a ticket with
 *   only a free-text customFault has no preset and is likewise
 *   unclassifiable, so it never suppresses.
 * - SUPPRESSION IS DERIVED, NEVER STORED: buildFaultSuppressedCustomerIds
 *   is rebuilt from the live ledgers on every call, so closing a ticket
 *   returns the customer to the Reminders Today queue on the next build
 *   with no flag to clear.
 * - THE FLOW: runResolveAndCollect sequences resolve → collect. The two
 *   acts are independent: the collect step's outcome (opened, skipped,
 *   unavailable, even throwing) can never un-resolve the complaint —
 *   there is deliberately no undo path in this helper.
 *
 * Pure helpers only (no storage, no DOM except the badge HTML string).
 * Imported by app.js and reminder-queue.js; NOT a build entry (the #219
 * dist budget stays at 25 bundled files).
 */

import { calculatePaymentAllocations, formatPKR } from './core.js';
import { AREA_OUTAGE_CUSTOMER_ID, COMPLAINT_CATEGORIES } from './complaint-register.js';
import { TICKET_PRESETS } from './complaint-tickets.js';
import { t } from './nav-language.js';


// QC bridge batch: stored spellings canonicalise (status/category/id),
// and money figures plain-parse — Urdu/fullwidth digits fold in while
// booleans, hex/exponent spellings and other Number() coercions refuse.
function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\uFE0F\u20E3]/g, '').replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x09e6 && code <= 0x09ef) return String(code - 0x09e6);
    return String(code - 0xff10);
  });
}
const stripMarks = text => text.replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '');
// A placeholder is an exact word, never a substring: Urdu/compound
// spellings (نامعلوم۔, معلوم نہیں, unknown:) are nobody, while a
// single-letter id like "a" is a real customer.
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a', 'unknown', 'none', 'null', 'nil', 'tbd', 'undefined', '?', 'نامعلوم', 'معلوم نہیں', 'not recorded', 'not available']);
const arabicFold = text => text.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ہ');
function placeholderKey(value) {
  return arabicFold(stripMarks(String(value).normalize('NFKC'))).trim().toLowerCase()
    .replace(/\s+/g, ' ').replace(/[\s.:۔!]+$/g, '');
}
const isPlaceholderText = value => typeof value === 'string' && PLACEHOLDERS.has(placeholderKey(value));
// Typed money reads whole or not at all: Rs:/PKR, valid comma or space
// grouping, lakh/hazar words and keycap/Indic digits read; malformed
// grouping (1,00,0 / 3 00) is ambiguous and refuses, never stripped.
function parsePlainAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let folded = stripMarks(foldDigits(value.trim())).replace(/٫/g, '.').replace(/٬/g, ',').trim();
  folded = folded.replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '').replace(/\s*(?:\/-|روپے)$/i, '').trim();
  let multiplier = 1;
  const word = folded.match(/\s*(lakh|lac|لاکھ|crore|کروڑ|hazar|hazaar|ہزار)$/i);
  if (word) {
    multiplier = /lakh|lac|لاکھ/i.test(word[1]) ? 100000 : /crore|کروڑ/i.test(word[1]) ? 10000000 : 1000;
    folded = folded.slice(0, word.index).trim();
  }
  const sign = folded.startsWith('-') ? -1 : 1;
  if (sign < 0) folded = folded.slice(1).trim();
  const plain = /^\d+(?:\.\d+)?$|^\.\d+$/.test(folded);
  const comma = /^\d{1,3}(?:,\d{2,3})+(?:\.\d+)?$/.test(folded);
  const space = /^(?:\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d+)?$/.test(folded);
  if (!plain && !comma && !space) return null;
  const n = sign * multiplier * Number(folded.replace(/[, ]/g, ''));
  return Number.isFinite(n) ? n : null;
}
// Name/label identity guards (QC re-audit): tatweel, zero-width and
// bidi controls never split or spoof a customer id, a status, or a
// fault category; fullwidth/Urdu-digit respellings fold to one id;
// and a placeholder word is never a customer.
function canonicalId(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  const id = foldDigits(stripMarks(String(value).normalize('NFKC'))).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return isPlaceholderText(id) ? '' : id;
}
function canonicalLabel(value) {
  if (typeof value !== 'string') return '';
  const label = arabicFold(stripMarks(value.normalize('NFKC'))).replace(/[\u064B-\u0652\u0670]/g, '')
    .trim().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')
    .replace(/[\s.:۔!]+$/g, '');
  if (label === 'کھلا' || label === 'کھلی') return 'open';
  if (label === 'جاری ہے' || label === 'جاری' || label === 'زیر کار') return 'in progress';
  if (label === 'حل ہو گیا' || label === 'حل شدہ') return 'resolved';
  if (label === 'بند' || label === 'مکمل') return 'closed';
  if (label === 'منسوخ') return 'cancelled';
  return label;
}
const flagOn = value => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'on', '1', 'ہاں', 'جی ہاں', '✓'].includes(canonicalLabel(value)));
const flagOff = value => value === false || value === 0
  || (typeof value === 'string' && ['false', 'no', 'off', '0', 'نہیں', 'نہ'].includes(canonicalLabel(value)));
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
// Alternate stored keys are read separately: a throwing, blank or
// placeholder primary field never hides the value underneath.
function pickField(obj, keys) {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value === undefined || value === null || value === '') continue;
    if (isPlaceholderText(value)) continue;
    return value;
  }
  return undefined;
}
const GONE_STATUS = new Set(['deleted', 'archived', 'voided', 'void', 'inactive', 'cancelled', 'canceled', 'removed', 'resolved', 'closed']);
function isGoneRecord(record) {
  for (const key of ['deleted', 'isDeleted', 'archived', 'isArchived', 'voided', 'isVoided']) {
    if (flagOn(safeGet(record, key))) return true;
  }
  return GONE_STATUS.has(canonicalLabel(pickField(record, ['state', 'status'])))
    || GONE_STATUS.has(canonicalLabel(safeGet(record, 'status')));
}
// A single customer's due above PKR 100,000,000 is damaged data, not
// a bill: it never badges or suppresses on a false figure.
const MAX_DUE_PKR = 100000000;

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Register categories that are concrete service faults (all but 'Other'). */
export const FAULT_COMPLAINT_CATEGORIES = Object.freeze(
  COMPLAINT_CATEGORIES.filter((category) => category !== 'Other')
);

/** Ticket presets that are service faults (every shipped preset is one). */
export const FAULT_TICKET_PRESETS = Object.freeze([...TICKET_PRESETS]);

/** A complaint/ticket is "open" while Open or In Progress. */
export function isOpenComplaintStatus(status) {
  const label = canonicalLabel(status);
  return label === 'open' || label === 'in progress';
}

/**
 * True when a register complaint is an OPEN service fault for a real
 * customer. Zone-wide AREA_OUTAGE entries have no single customer, so
 * they can never badge or suppress one customer's reminders.
 */
export function isFaultComplaint(complaint) {
  if (!complaint || typeof complaint !== 'object' || isGoneRecord(complaint)) return false;
  if (!isOpenComplaintStatus(pickField(complaint, ['status', 'state']))) return false;
  const customerId = canonicalId(pickField(complaint, ['customerId', 'customer_id', 'customerID']));
  if (!customerId || customerId.toUpperCase() === AREA_OUTAGE_CUSTOMER_ID) return false;
  const category = canonicalLabel(pickField(complaint, ['issueCategory', 'issue_category', 'category']));
  return FAULT_COMPLAINT_CATEGORIES.some((c) => canonicalLabel(c) === category);
}

/**
 * True when a field ticket is an OPEN service fault. Tickets whose fault
 * is only free text (customFault, no preset) are unclassifiable and
 * never count — the same honesty rule as the register's 'Other'.
 */
export function isFaultTicket(ticket) {
  if (!ticket || typeof ticket !== 'object' || isGoneRecord(ticket)) return false;
  if (!isOpenComplaintStatus(pickField(ticket, ['status', 'state']))) return false;
  const customerId = canonicalId(pickField(ticket, ['customerId', 'customer_id', 'customerID']));
  if (!customerId || customerId.toUpperCase() === AREA_OUTAGE_CUSTOMER_ID) return false;
  const preset = canonicalLabel(pickField(ticket, ['faultPreset', 'fault_preset', 'preset']));
  return FAULT_TICKET_PRESETS.some((p) => canonicalLabel(p) === preset);
}

/**
 * The set of customer ids (as strings) with at least one open service
 * fault in either ledger. Derived fresh from the inputs; never stored.
 */
export function buildFaultSuppressedCustomerIds(complaints, tickets) {
  const ids = new Set();
  for (const complaint of Array.isArray(complaints) ? complaints : []) {
    if (isFaultComplaint(complaint)) ids.add(canonicalId(pickField(complaint, ['customerId', 'customer_id', 'customerID'])));
  }
  for (const ticket of Array.isArray(tickets) ? tickets : []) {
    if (isFaultTicket(ticket)) ids.add(canonicalId(pickField(ticket, ['customerId', 'customer_id', 'customerID'])));
  }
  return ids;
}

/** Convenience single-customer check over the same derived set. */
export function customerHasOpenFault(complaints, tickets, customerId) {
  const wanted = canonicalId(customerId);
  if (!wanted) return false;
  return buildFaultSuppressedCustomerIds(complaints, tickets).has(wanted);
}

/**
 * Total outstanding (PKR, whole rupees) for one customer, derived from
 * the payment-allocation engine exactly like the Top Defaulters surface:
 * per bill, the engine's balanceDueCents when priced, else the bill's
 * recorded due amount. FREE connections owe 0 (owner rule). Unknown
 * customers owe 0. Read-only: never mutates state.
 *
 * @param {Object} state - application state ({ customers: [...] })
 * @param {string|number} customerId
 * @param {Object} [allocations] - a precomputed calculatePaymentAllocations
 *   result, when the caller already has one (list renders).
 * @returns {number} PKR owed, >= 0
 */
export function fixCollectDuePkr(state, customerId, allocations = null) {
  const wanted = canonicalId(customerId);
  if (!wanted) return 0;
  const customers = Array.isArray(safeGet(state, 'customers')) ? safeGet(state, 'customers') : [];
  const customer = customers.find((c) => c && canonicalId(pickField(c, ['id', 'customerId', 'customer_id'])) === wanted);
  if (!customer) return 0;
  if (flagOn(pickField(customer, ['isFreeConnection', 'freeConnection', 'is_free_connection']))) return 0;
  const alloc = allocations || calculatePaymentAllocations(state);
  let dueCents = 0;
  const seenMonths = new Set();
  for (const bill of Array.isArray(safeGet(customer, 'bills')) ? safeGet(customer, 'bills') : []) {
    if (!bill || typeof bill !== 'object' || isGoneRecord(bill)) continue;
    // A digit-folded month respelling is the same bill month, never
    // a second due; a placeholder month names no bill.
    const rawMonth = foldDigits(stripMarks(String(pickField(bill, ['month', 'billMonth', 'bill_month']) ?? '').normalize('NFKC'))).trim().replace(/\//g, '-');
    const monthMatch = /^(\d{4})-(\d{1,2})$/.exec(rawMonth);
    const monthKey = monthMatch && monthMatch[1] !== '0000' && Number(monthMatch[2]) >= 1 && Number(monthMatch[2]) <= 12
      ? `${monthMatch[1]}-${monthMatch[2].padStart(2, '0')}` : null;
    if (monthKey !== null) {
      if (seenMonths.has(monthKey)) continue;
      seenMonths.add(monthKey);
    }
    let summary = null;
    try { summary = alloc?.forMonth?.(pickField(customer, ['id', 'customerId', 'customer_id']), monthKey ?? pickField(bill, ['month', 'billMonth', 'bill_month'])); } catch { summary = null; }
    // Allocation cents are engine-written numbers only: a string
    // figure is a damaged allocation and falls back to the bill
    // (pinned), while the alternate key is read separately.
    const allocRaw = summary ? pickField(summary, ['balanceDueCents', 'balance_due_cents']) : undefined;
    const allocCents = typeof allocRaw === 'number' && Number.isFinite(allocRaw) ? allocRaw : null;
    // A damaged/placeholder written figure falls through to the next
    // written field; a written negative verdict never does.
    let billAmount = null;
    for (const key of ['dueAmount', 'amount', 'amountPkr', 'balanceDue']) {
      const parsed = parsePlainAmount(safeGet(bill, key));
      if (parsed !== null) { billAmount = parsed; break; }
    }
    const balanceDueCents = allocCents !== null
      ? allocCents
      : Math.round((billAmount ?? 0) * 100);
    if (balanceDueCents > 0 && balanceDueCents <= MAX_DUE_PKR * 100) dueCents += balanceDueCents;
  }
  return Math.min(Math.round(dueCents / 100), MAX_DUE_PKR);
}

/** The badge HTML for a due amount (empty string when nothing is owed). */
export function fixCollectBadgeHtml(duePkr) {
  const parsed = parsePlainAmount(duePkr);
  const due = parsed === null ? 0 : Math.round(parsed);
  if (due <= 0 || due > MAX_DUE_PKR) return '';
  return `<span class="fix-collect-badge">${escapeHtml(t('fcx_badge', null, { amount: formatPKR(due) }))}</span>`;
}

/**
 * Everything a complaint surface needs for one customer: null when no
 * badge should render (nothing owed), else { customerId, duePkr,
 * badgeHtml, collectLabel }. Hosts (app.js) compute this and hand it to
 * the complaint modals via callback, so the modals never import the
 * engine — complaint-tickets.js in particular imports nothing at all.
 * collectLabel is the resolve-form checkbox text (amount included), so
 * even that string is produced here, fully translated.
 */
export function fixCollectInfo(state, customerId, allocations = null) {
  const duePkr = fixCollectDuePkr(state, customerId, allocations);
  if (!(duePkr > 0)) return null;
  return {
    customerId: canonicalId(customerId),
    duePkr,
    badgeHtml: fixCollectBadgeHtml(duePkr),
    collectLabel: t('fcx_collect_checkbox', null, { amount: formatPKR(duePkr) })
  };
}

/**
 * Sequence a resolve and an optional bill collection as one operator
 * action, keeping the two acts independent:
 *
 * - resolve() runs first. If it throws, the error propagates and the
 *   collect step NEVER runs. If it returns false/null/undefined, the
 *   resolve counts as not done and the collect step never runs.
 * - launchCollect(entry) runs only after a successful resolve. Its
 *   outcome — returning false (operator skipped / collector
 *   unavailable) or even throwing — is reported as collectLaunched, and
 *   can NEVER un-resolve: this helper has no undo path by design.
 *
 * @param {Object} steps
 * @param {Function} steps.resolve - performs the resolve; returns the
 *   resolved entry (truthy) on success.
 * @param {Function} [steps.launchCollect] - opens collection for the
 *   resolved entry; return false when the collector did not open.
 * @returns {Promise<{resolved: boolean, collectLaunched: boolean, entry: *}>}
 */
export async function runResolveAndCollect(steps = {}) {
  const resolve = safeGet(steps, 'resolve');
  const launchCollect = safeGet(steps, 'launchCollect');
  if (typeof resolve !== 'function') {
    throw new TypeError('runResolveAndCollect needs a resolve function.');
  }
  const entry = await resolve();
  if (entry === null || entry === undefined || flagOff(entry)) {
    return { resolved: false, collectLaunched: false, entry: null };
  }
  let collectLaunched = false;
  if (typeof launchCollect === 'function') {
    try {
      collectLaunched = !flagOff(await launchCollect(entry));
    } catch {
      collectLaunched = false;
    }
  }
  return { resolved: true, collectLaunched, entry };
}
