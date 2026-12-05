// TID prefix auto-fill (2026-12-05, user spec) — the Quick Collect
// form pre-fills the first 7 digits of the most recent saved TID
// for the same wallet method (Easypaisa / JazzCash), so the operator
// types only the last 4. The TID sequence belongs to the WALLET, not
// the customer, so the lookup is GLOBAL per method across all
// customers — back-to-back receipts for different customers share
// one wallet sequence.
//
// Rules, stated plainly:
//   - The latest TID for the method wins — a single latest payment,
//     never a scan back for a "better" one (same discipline as the
//     sender autofill, which reads the SINGLE last payment).
//   - Voided payments are excluded (CP-01 mirror: a voided payment's
//     TID may be exactly what was wrong about it).
//   - Order by receiptSequence desc (insertion order — the date is
//     the business date and can be backdated, so it must never order
//     recency); payments without a sequence (pre-sequence legacy)
//     fall back to recordedAt desc.
//   - Exactly 11 digits in (after normalizeTid), first 7 out. A
//     shorter, longer or non-numeric latest TID seeds NO prefix —
//     the field stays empty rather than guessing.
//   - No store, no clock, no network: the prefix is derived from the
//     payment records the app already keeps. Nothing here writes.
//   - normalizeTid is imported from wallet-reconciliation.js (not
//     re-implemented) so the lookup matches
//     findDuplicatePaymentReference's normalization exactly — a prefix
//     that duplicate-detects as the same TID must normalize the same
//     way.

import { normalizeTid } from './wallet-reconciliation.js';

/**
 * The recency order for two payments: receiptSequence desc first
 * (insertion order); payments without a sequence (pre-sequence
 * legacy) fall back to recordedAt desc. Returns negative when `a`
 * is more recent than `b`, like Array.sort.
 */
function comparePaymentsByRecency(a, b) {
  const sequenceOf = (payment) => {
    const n = Number(payment?.receiptSequence);
    return Number.isFinite(n) ? n : null;
  };
  const seqA = sequenceOf(a);
  const seqB = sequenceOf(b);
  if (seqA !== null && seqB !== null && seqA !== seqB) return seqB - seqA;
  if (seqA !== null) return -1;
  if (seqB !== null) return 1;
  const atA = String(a?.recordedAt ?? '');
  const atB = String(b?.recordedAt ?? '');
  if (atA !== atB) return atB.localeCompare(atA);
  return 0;
}

/**
 * The most recent saved TID for one method across ALL customers, or
 * ''. Exact method-string match ('Easypaisa' / 'JazzCash'); voided
 * payments and TID-less payments (override-recorded) are skipped.
 * A payment with no transactionId falls back to its reference, the
 * same field choice findDuplicatePaymentReference makes.
 *
 * @param {Object} state - the app state ({ customers: [{ bills: [{ payments }] }] })
 * @param {string} method - the wallet method ('Easypaisa' / 'JazzCash')
 * @returns {string} the latest TID, or ''
 */
export function lastTidForMethod(state, method) {
  const wanted = String(method ?? '').trim();
  if (!wanted || !state || !Array.isArray(state.customers)) return '';
  let best = null;
  for (const customer of state.customers) {
    if (!customer || typeof customer !== 'object') continue;
    for (const bill of (customer.bills ?? [])) {
      if (!bill || typeof bill !== 'object') continue;
      for (const payment of (bill.payments ?? [])) {
        if (!payment || typeof payment !== 'object') continue;
        if (String(payment.method ?? '') !== wanted) continue;
        if (payment.voided === true) continue;
        const tid = String(payment.transactionId ?? payment.reference ?? '').trim();
        if (!tid) continue;
        if (!best || comparePaymentsByRecency(payment, best) < 0) best = payment;
      }
    }
  }
  if (!best) return '';
  return String(best.transactionId ?? best.reference ?? '').trim();
}

/**
 * The first 7 digits of the most recent saved TID for one method,
 * or ''. Strict: the latest TID must normalize to exactly 11 digits
 * (normalizeTid strips separators, whitespace and case); anything
 * else seeds no prefix.
 *
 * @param {Object} state - the app state
 * @param {string} method - the wallet method ('Easypaisa' / 'JazzCash')
 * @returns {string} the 7-digit prefix, or ''
 */
export function tidPrefixForMethod(state, method) {
  const last = lastTidForMethod(state, method);
  if (!last) return '';
  const clean = normalizeTid(last);
  return /^\d{11}$/.test(clean) ? clean.slice(0, 7) : '';
}
