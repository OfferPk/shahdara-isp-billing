/**
 * nearby-unpaid-hint.js — SISP-168: Same-Pole / Same-Splitter Nearby
 * Unpaid Neighbor Prompt in Field Mode.
 *
 * The moment a field collection is recorded, the collector is usually
 * still standing on the same stop: the same pole, the same splitter box
 * (DB-XX), or the same daisy chain often feeds two or three more houses.
 * This module answers ONE question, purely from recorded data: which
 * OTHER active subscribers near the just-paid customer still owe money,
 * so the collector can knock on those doors before moving on?
 *
 * Pure builder, DOM-free, read-only: buildNearbyUnpaidHints() derives
 * everything from the state it is given (the caller passes the
 * POST-payment state) and mutates nothing — the hints are session
 * display state in Field Mode, never persisted anywhere.
 *
 * Money truth: a candidate's dues are the allocation engine's own
 * figures — the sum of positive per-month balanceDueCents from
 * calculatePaymentAllocations(), exactly the math Field Mode's pending
 * list (getPendingCollectionCustomers) and fieldModeCustomerStatus()
 * use. No parallel dues math exists here. FREE connections carry no
 * priced bills, so their engine dues are 0 and they fall out naturally.
 *
 * Relations (compared against the JUST-PAID customer's recorded
 * fields):
 *   pole     — same non-empty poleNumber (the SISP-32 free-text pole /
 *              landmark field; trimmed, exact match after trim, the
 *              same discipline splitter-map.js applies to box ids).
 *   chain    — the candidate shares the paid customer's
 *              upstreamCustomerId chain: same upstream (siblings), the
 *              candidate is upstream or downstream of the paid
 *              customer, or both share an ancestor (incl. the same
 *              root). Downstream is walked with outage-impact.js's own
 *              traceDownstreamImpact() — never a forked traversal;
 *              outage-impact.js exports no upward walker, so ancestors
 *              are collected here with the same visited-set cycle
 *              guard traceDownstreamImpact / validateUpstreamLink use:
 *              a pre-existing upstream cycle stops the walk, never
 *              loops.
 *   splitter — same non-empty splitterBoxId.
 *
 * Ranking (spec): tier pole > chain > splitter; within a tier, dues
 * descending, then customerNumber ascending. A candidate matching
 * several tiers appears ONCE, at its best tier. At most 3 hints.
 *
 * Eligibility: active (not archived), engine dues > 0, and not
 * billing-paused for the current month per pause-billing.js's
 * isBillingPaused() — the SISP-8 month-pause helper, which covers the
 * paused window [pauseStartDate month, autoResumeDate month) AND any
 * month listed in pauseSkippedMonths (the resume flow stamps skipped
 * months there), so a house on a vacation hold is never hinted. The
 * just-paid customer is always excluded, even with a remainder due —
 * he was just served.
 */

import { calculatePaymentAllocations, monthsForHistory } from './core.js';
import { isBillingPaused } from './pause-billing.js';
import { traceDownstreamImpact } from './outage-impact.js';

/** Spec cap: at most 3 neighbour hints after one collection. */
export const NEARBY_HINT_LIMIT = 3;

const TIER_ORDER = { pole: 0, chain: 1, splitter: 2 };

// Recorded text can arrive damaged or in another digit script: only
// string/number values are text (an object never renders as
// "[object Object]"), bidi controls are stripped, and Urdu/Arabic/
// fullwidth digits fold to ASCII so 'P-٧' and 'P-7' are one pole.
const foldDigits = (text) => text.replace(/[٠-٩۰-۹０-９]/g, (ch) => {
  const code = ch.charCodeAt(0);
  if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
  if (code >= 0x6f0 && code <= 0x6f9) return String(code - 0x6f0);
  return String(code - 0xff10);
});
const cleanText = (value) => (typeof value === 'string' || typeof value === 'number'
  ? foldDigits(String(value).replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\ufeff]/g, '')).trim()
  : '');
// A placeholder ('—', 'N/A', 'unknown') records nothing: two houses
// sharing a placeholder share no pole, box, or upstream.
const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'null', 'undefined', 'unknown', 'none']);
const cleanKey = (value) => {
  const text = cleanText(value);
  return PLACEHOLDERS.has(text.toLowerCase()) ? '' : text;
};
// Written flag spellings: 'false' is live, 'true'/'yes'/1 are set.
const flagSet = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'y', '1'].includes(value.trim().toLowerCase()));

/**
 * Every ancestor id above `customer` (its upstream, that house's
 * upstream, …), cycle-safe: the walk stops at an empty/dangling link
 * or when an id repeats (a pre-existing feeder cycle in recorded
 * data). The dangling id itself is included — two siblings whose
 * shared upstream record is missing still share that id.
 */
function ancestorIdsOf(byId, customer) {
  const ancestors = new Set();
  const visited = new Set([cleanText(customer.id)]);
  let current = customer;
  while (current) {
    const upstreamId = cleanKey(current.upstreamCustomerId);
    if (upstreamId === '') break;
    if (visited.has(upstreamId)) break;
    visited.add(upstreamId);
    ancestors.add(upstreamId);
    current = byId.get(upstreamId) ?? null;
  }
  return ancestors;
}

/**
 * The Field Mode lists' own dues figure for one customer: the sum of
 * the allocation engine's positive per-month balances (unpriced bills
 * carry a null balance and contribute nothing — the same rule
 * getPendingCollectionCustomers applies).
 */
function totalOutstandingCents(customer, allocations) {
  let total = 0;
  for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
    if (!bill || typeof bill !== 'object') continue;
    const balance = allocations.forMonth(customer.id, bill.month)?.balanceDueCents;
    if (typeof balance === 'number' && Number.isFinite(balance) && balance > 0) total += balance;
  }
  return total;
}

/**
 * Up to NEARBY_HINT_LIMIT unpaid neighbours of the just-paid customer.
 *
 * @param {object} state - ledger state AFTER the collection was
 *   recorded, so dues already reflect the payment.
 * @param {string} paidCustomerId - the customer who just paid.
 * @param {object} [allocations] - a calculatePaymentAllocations(state)
 *   result to share; computed here when omitted.
 * @param {Date} [referenceDate] - "today" for the current-month pause
 *   check (injectable for tests, the house pattern).
 * @returns {Array<{customerId, name, customerNumber, duesCents,
 *   relation: 'pole'|'chain'|'splitter', relationLabel: string}>}
 *   relationLabel is the shared key as recorded: the pole text for
 *   'pole', the box id for 'splitter', and the shared ancestor's
 *   customerNumber for 'chain' when that record exists ('' otherwise).
 */
export function buildNearbyUnpaidHints(state, paidCustomerId, allocations = null, referenceDate = new Date()) {
  const customers = (Array.isArray(state?.customers) ? state.customers : [])
    .filter((c) => c && typeof c === 'object');
  const paidId = cleanText(paidCustomerId);
  const paid = paidId === '' ? undefined : customers.find((c) => cleanText(c.id) === paidId);
  if (!paid) return [];
  // The allocation engine reads every row, so hand it a sanitised
  // copy: damaged rows dropped, damaged bill lists emptied. The
  // caller's state is never mutated.
  const allocs = allocations ?? calculatePaymentAllocations({
    ...(state && typeof state === 'object' ? state : {}),
    customers: customers.map((c) => ({
      ...c,
      bills: (Array.isArray(c.bills) ? c.bills : []).filter((b) => b && typeof b === 'object')
    }))
  });
  const currentMonth = monthsForHistory(referenceDate)[0];
  const byId = new Map();
  for (const c of customers) {
    const key = cleanText(c.id);
    if (key !== '' && !byId.has(key)) byId.set(key, c);
  }

  const paidPole = cleanKey(paid.poleNumber);
  const paidBox = cleanKey(paid.splitterBoxId);
  const paidUpstream = cleanKey(paid.upstreamCustomerId);
  const paidAncestors = ancestorIdsOf(byId, paid);
  const paidDownstreamIds = new Set(
    traceDownstreamImpact(customers, paid.id).map((c) => cleanText(c?.id))
  );

  const hints = [];
  const seenCandidateIds = new Set();
  for (const candidate of customers) {
    const candidateKey = cleanText(candidate.id);
    if (candidateKey !== '' && candidateKey === cleanText(paid.id)) continue;
    // A duplicated record is one house, hinted once.
    if (candidateKey !== '') {
      if (seenCandidateIds.has(candidateKey)) continue;
      seenCandidateIds.add(candidateKey);
    }
    if (flagSet(candidate.archived)) continue;

    let relation = null;
    let relationLabel = '';
    if (paidPole !== '' && cleanKey(candidate.poleNumber) === paidPole) {
      relation = 'pole';
      relationLabel = paidPole;
    } else if (paidBox !== '' && cleanKey(candidate.splitterBoxId) === paidBox) {
      relation = 'splitter';
      relationLabel = paidBox;
    }
    // A candidate can match several tiers; it is reported ONCE at its
    // BEST tier (pole > chain > splitter), so the chain check below
    // may still upgrade a splitter match — never the reverse.
    // Chain relation: sibling (same upstream id), candidate upstream
    // of the paid house, candidate downstream of it (walked by
    // traceDownstreamImpact), or a shared ancestor (incl. same root).
    const candidateId = cleanText(candidate.id);
    const candidateUpstream = cleanKey(candidate.upstreamCustomerId);
    let chainLabel = '';
    let chainRelated = false;
    if (paidUpstream !== '' && candidateUpstream === paidUpstream) {
      chainRelated = true;
      chainLabel = cleanText(byId.get(paidUpstream)?.customerNumber);
    } else if (paidAncestors.has(candidateId)) {
      chainRelated = true;
      chainLabel = cleanText(candidate.customerNumber);
    } else if (paidDownstreamIds.has(candidateId)) {
      chainRelated = true;
      chainLabel = cleanText(paid.customerNumber);
    } else {
      const candidateAncestors = ancestorIdsOf(byId, candidate);
      for (const ancestorId of candidateAncestors) {
        if (paidAncestors.has(ancestorId)) {
          chainRelated = true;
          chainLabel = cleanText(byId.get(ancestorId)?.customerNumber);
          break;
        }
      }
    }
    if (chainRelated && (relation === null || TIER_ORDER.chain < TIER_ORDER[relation])) {
      relation = 'chain';
      relationLabel = chainLabel;
    }
    if (relation === null) continue;

    const duesCents = totalOutstandingCents(candidate, allocs);
    if (!(duesCents > 0)) continue;
    if (isBillingPaused(candidate, currentMonth)) continue;

    hints.push({
      customerId: candidate.id,
      name: cleanText(candidate.name),
      customerNumber: (typeof candidate.customerNumber === 'string'
        || typeof candidate.customerNumber === 'number') ? candidate.customerNumber : '',
      duesCents,
      relation,
      relationLabel: cleanText(relationLabel)
    });
  }

  hints.sort((a, b) => {
    const tierDiff = TIER_ORDER[a.relation] - TIER_ORDER[b.relation];
    if (tierDiff !== 0) return tierDiff;
    if (b.duesCents !== a.duesCents) return b.duesCents - a.duesCents;
    // Urdu-digit numbers fold before comparing; a blank number is
    // missing, never a fake 0 that jumps the queue.
    const parseNumber = (value) => {
      const text = cleanText(value);
      return text !== '' && Number.isFinite(Number(text)) ? Number(text) : null;
    };
    const numA = parseNumber(a.customerNumber);
    const numB = parseNumber(b.customerNumber);
    if (numA !== null && numB !== null) return numA - numB;
    if (numA !== null) return -1;
    if (numB !== null) return 1;
    return cleanText(a.customerNumber).localeCompare(cleanText(b.customerNumber));
  });
  return hints.slice(0, NEARBY_HINT_LIMIT);
}
