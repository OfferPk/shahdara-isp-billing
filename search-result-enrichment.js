/*
 * Plan 463 — dues, status, and last payment on each customer search
 * result row.
 *
 * A search result used to show only a name (with the area, the phone,
 * and the current month's billing tag), so the operator had to open
 * each profile to learn the two things that matter at the counter:
 * does this customer owe anything, and are they overdue — and when
 * did they last pay. This module is the missing piece: one
 * enrichment per result row, read from that customer's own records
 * and nothing else.
 *
 * The enrichment carries three things, and the row shows all three:
 *
 * - dues in cents — the sheet's own figure, the allocation engine's
 *   positive bill balances summed over the customer's bills. A
 *   manual baqaya is a separate record the sheet does not display,
 *   so it is not part of this figure; the enrichment and the sheet
 *   agree exactly, the same rule the status filter uses.
 * - the account status in plain words — the dues state first
 *   (Overdue, Due, or Paid up, from the app's own rules), then
 *   Suspended when the customer holds an open suspension record,
 *   then New when the customer was added in the current month.
 *   The states are not mutually exclusive, and the labels do not
 *   pretend they are.
 * - the last payment date — the latest non-voided payment on any of
 *   the customer's bills, with a strict calendar date and a positive
 *   amount; a voided payment, a payment with no usable date, or a
 *   zero payment is never the last payment. No payment on record
 *   reads as no payment, never a guessed date.
 *
 * The module is pure and reads only: it takes a customer record and
 * the context the sheet already computes (the allocation engine, the
 * open suspension ids, the current month, and the reference date)
 * and returns the enrichment. It never changes any customer, bill,
 * payment, or suspension record, adds no new field, and keeps no
 * store.
 */

import {
  customerStatusDuesCents,
  customerHasOverdueBill,
  customerIsSuspended,
  customerIsNew,
} from './customer-status-filter.js';
import { normalizeLedgerDay, formatLedgerDay } from './ledger-single-day.js';

const ENRICHMENT_PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'notavailable', 'unknown', 'unnamed', 'noname', 'false',
  'undefined', 'nan', 'todo', 'tbd', 'pending', 'xxx']);

/** Escapes HTML characters for safe template string interpolation. */
function escapeSearchResultEnrichmentHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * The dues figure the search row shows for one customer, in cents:
 * the sheet's own figure, the allocation engine's positive bill
 * balances summed over the customer's bills. A manual baqaya is a
 * separate record the sheet does not display, so it is never part
 * of this figure; the enrichment and the sheet agree exactly.
 */
export function searchResultDuesCents(customer, allocations) {
  return customerStatusDuesCents(customer, allocations);
}

/**
 * The last payment date for one customer, as the recorded
 * YYYY-MM-DD string, or null when no payment on record qualifies:
 * the latest non-voided payment on any of the customer's bills with
 * a strict calendar date and a positive amount. A voided payment, a
 * payment with no usable date, or a zero payment is never the last
 * payment, and a missing record reads as no payment, never a guess.
 */
// Urdu and Arabic-Indic digits fold to ASCII and invisible marks
// drop, so a date or amount recorded either way reads the same.
function foldEnrichmentDigits(value) {
  return value
    .replace(/[\t\n\r\f\v]/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) =>
      String(ch.codePointAt(0) - (ch.codePointAt(0) >= 0x06F0 ? 0x06F0 : 0x0660)))
    .replace(/\u066B/g, '.').replace(/\u066C/g, '');
}

// One recorded payment day: the strict day itself, the same day
// with slashes, or a stamp that starts with the day — each folded
// and then held to the strict calendar check, so an impossible
// day never qualifies whatever shape it arrived in.
function enrichmentPaymentDay(value) {
  if (typeof value !== 'string') return null;
  const text = foldEnrichmentDigits(value.normalize('NFKC')).trim();
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/
    .exec(text);
  if (!match) return null;
  // An absurd year is a mistyped record, never a payment day.
  if (Number(match[1]) < 2000 || Number(match[1]) > 2100) return null;
  if (match[4] !== undefined
    && (Number(match[4]) > 23 || Number(match[5]) > 59
      || (match[6] !== undefined && Number(match[6]) > 59))) return null;
  if (match[7] !== undefined
    && (Number(match[8]) > 14 || Number(match[9]) > 59)) return null;
  return normalizeLedgerDay(
    `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`);
}

// A payment that was taken back, however the record spells it:
// the flag as a word or a number, a deleted or cancelled mark, or
// the state word itself. Such a payment is never the last payment.
function enrichmentPaymentTakenBack(payment) {
  const flag = (value) => value === true || value === 1
    || (typeof value === 'string'
      && ['true', 'yes', '1', 'on', 'y'].includes(
        foldEnrichmentDigits(value.normalize('NFKC')).trim().toLowerCase()
          .replace(/^[.!]+|[.!]+$/g, '')));
  const stamped = (value) => value === true
    || (typeof value === 'string' && value.trim()
      && !ENRICHMENT_PLACEHOLDER_KEYS.has(
        value.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')));
  if (flag(payment.voided) || flag(payment.deleted) || flag(payment.cancelled)
    || flag(payment.isVoided) || flag(payment.isDeleted) || flag(payment.isCancelled)
    || stamped(payment.voidedAt) || stamped(payment.deletedAt)
    || stamped(payment.cancelledAt)) return true;
  const state = typeof payment.status === 'string'
    ? foldEnrichmentDigits(payment.status.normalize('NFKC')).trim().toLowerCase()
      .replace(/[\s_\/.-]+/g, '-')
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    : '';
  return ['voided', 'void', 'deleted', 'cancelled', 'canceled', 'reversed',
    'trash', 'trashed', 'refunded', 'refund', 'returned', 'chargeback'].includes(state);
}

// A positive amount as recorded: a plain number, or plain decimal
// words (grouping commas and Urdu digits folded). A flag, a list,
// or a hex or infinity spelling is not money and never qualifies.
function enrichmentPaymentAmount(value) {
  // A sub-paisa figure is not money anyone paid; it never qualifies.
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.round(value * 100) / 100 === value ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldEnrichmentDigits(value.normalize('NFKC'))
    .replace(/[\s,]/g, '')
    .replace(/^(?:rs\.?|pkr|\u20a8)/i, '').replace(/\/-$/, '');
  if (!/^\+?(?:\d+(?:\.\d{1,2})?|\d+\.)$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

export function searchResultLastPaymentDate(customer, referenceDate) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  // A payment dated after the reference day has not happened yet;
  // a mistyped future year must not become the last payment. With
  // no usable reference day, nothing is held back.
  const reference = enrichmentPaymentDay(referenceDate);
  let bills = [];
  try {
    bills = Array.isArray(customer.bills) ? customer.bills : [];
  } catch {
    return null;
  }
  let latest = null;
  for (const bill of bills) {
    let payments = [];
    try {
      payments = Array.isArray(bill?.payments) ? bill.payments : [];
    } catch {
      continue;
    }
    for (const payment of payments) {
      try {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
        if (enrichmentPaymentTakenBack(payment)) continue;
        const date = enrichmentPaymentDay(payment.date);
        if (!date) continue;
        if (reference && date > reference) continue;
        const amount = enrichmentPaymentAmount(payment.amount);
        if (amount === null || amount <= 0) continue;
        if (!latest || date >= latest) latest = date;
      } catch {
        continue;
      }
    }
  }
  return latest;
}

/**
 * The account status in plain words, in display order: the dues
 * state first (Overdue when a bill still owes past its due date,
 * Due when money is owed but nothing is past due, Paid up when
 * nothing is owed), then Suspended when the customer holds an open
 * suspension record, then New when the customer was added in the
 * current month. The context carries what the sheet already
 * computes: the allocation engine, the open suspension ids, the
 * current month, and the reference date. A missing record has no
 * status at all.
 */
export function searchResultAccountStatusLabels(customer, context = {}) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return [];
  try {
    // A damaged row whose own fields throw on read has no status.
    void customer.bills;
    const allocations = context?.allocations ?? null;
    const labels = [];
    if (customerHasOverdueBill(customer, allocations, context?.referenceDate)) {
      labels.push('Overdue');
    } else if (searchResultDuesCents(customer, allocations) > 0) {
      labels.push('Due');
    } else {
      labels.push('Paid up');
    }
    if (customerIsSuspended(customer, context?.suspendedCustomerIds)) labels.push('Suspended');
    if (customerIsNew(customer, context?.currentMonth)) labels.push('New');
    return labels;
  } catch {
    return [];
  }
}

/**
 * The whole enrichment for one search result row: the dues in cents,
 * the account status labels in display order, and the last payment
 * date (or null). One call, one object — the row renders all three
 * from it and nothing else.
 */
export function searchResultEnrichment(customer, context = {}) {
  let allocations = null;
  let duesCents = 0;
  try {
    allocations = context?.allocations ?? null;
    duesCents = searchResultDuesCents(customer, allocations);
  } catch {
    duesCents = 0;
  }
  return {
    duesCents,
    statusLabels: searchResultAccountStatusLabels(customer, context),
    lastPaymentDate: searchResultLastPaymentDate(customer, context?.referenceDate),
  };
}

/**
 * The enrichment line for a search result row, as HTML: the account
 * status in plain words, then the last payment date — "Last payment:
 * 5 Nov 2026" — or "No payment recorded" when no payment on record
 * qualifies. The line reuses the row's own meta-row styling, so no
 * new class is introduced. A row with no status labels renders
 * nothing rather than a half-empty line.
 */
export function searchResultEnrichmentHtml(enrichment) {
  let rawLabels = [];
  try {
    rawLabels = Array.isArray(enrichment?.statusLabels) ? enrichment.statusLabels : [];
  } catch {
    return '';
  }
  // Only plain words reach the row: a blank, invisible, repeated,
  // or non-word label drops out instead of leaving a stray
  // separator or a forged second line on the result.
  const seen = new Set();
  const labels = [];
  for (const raw of rawLabels) {
    if (typeof raw !== 'string') continue;
    const label = foldEnrichmentDigits(raw.normalize('NFKC'))
      .replace(/\s+/g, ' ').trim()
      .replace(/^[\u200C\u200D]+|[\u200C\u200D]+$/g, '');
    // A placeholder label ('N/A', '-') names no state, and the same
    // state spelled with different punctuation ('Paid up' /
    // 'paid-up') is one label, shown once in its first spelling.
    const key = label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    // A compound placeholder label ('Unknown Status') names no state.
    const compound = label.toLowerCase().split(/[^\p{L}\p{N}]+/u)
      .some((token) => token && ENRICHMENT_PLACEHOLDER_KEYS.has(token));
    if (!label || ENRICHMENT_PLACEHOLDER_KEYS.has(key) || compound || seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  if (labels.length === 0) return '';
  const status = labels.map((label) => escapeSearchResultEnrichmentHtml(label)).join(' · ');
  let lastPaymentDate = null;
  try {
    lastPaymentDate = enrichment?.lastPaymentDate;
  } catch {
    lastPaymentDate = null;
  }
  const day = lastPaymentDate
    ? formatLedgerDay(enrichmentPaymentDay(lastPaymentDate) || '')
    : '';
  const last = day
    ? `Last payment: ${escapeSearchResultEnrichmentHtml(day)}`
    : 'No payment recorded';
  return `<div class="fcs-meta-row"><span>${status}</span><span> · ${last}</span></div>`;
}
