// Plan 5 (Plan 1-100) — Field receipt delivery status.
//
// TRACKING ONLY. This module never changes a receipt's money, a
// payment record, or any VOID rule (Plan Q keeps receipt branding and
// content; the VOID stamp still comes from payment-void-audit.js).
// It answers one question — "did this field receipt actually reach
// the customer, and if not, what is still waiting to be retried?" —
// so Saad does not have to re-issue receipts from memory when a
// message fails.
//
// How it relates to the receipt sharing that already exists
// (nav-quick-profile.js markReceiptShared / isReceiptShared):
//   * That system records a single boolean: the receipt draft was
//     opened (WhatsApp) or copied (clipboard), with a sharedAt time.
//     It has no notion of pending or failed delivery, no retry list,
//     and no per-receipt status a list can be filtered by.
//   * This module supplies exactly those gaps: four statuses, a
//     sent timestamp, attempt/retry counts, a failure note, a
//     retryable list, and a summary. deliveryFromSharedRecord
//     bridges the two: an existing shared record becomes a Plan 5
//     entry with status 'sent' and sentAt = sharedAt, so nothing
//     already recorded is lost or re-derived.
//   * Delivery status lives beside the payment/receipt, never inside
//     it: withReceiptDelivery returns a COPY carrying the entry and
//     leaves the original payment object untouched (amount, method,
//     date and every other field byte-identical).
//
// The module is import-free by design (like route-sequencing.js,
// visit-outcomes.js, day-target.js and denomination-count.js), so
// nav-quick-collect.js can use it without pulling in the app graph.
// It never mutates its inputs, never reads the clock or storage,
// and never touches the network: the caller passes every timestamp
// explicitly, so a "sent" entry always carries a real time supplied
// by the caller, never an invented one.
//
// Statuses (exactly the plan's catalogue):
//   generated — receipt created in the field, delivery not yet
//     attempted or queued. This is the status every new field
//     receipt starts with.
//   pending   — delivery queued or awaiting a retry. A receipt
//     becomes pending when it is first queued (from generated) or
//     when a failed/pending receipt is retried.
//   sent      — delivery confirmed, and sentAt carries the time it
//     was sent. Sent is final: a sent entry cannot go back to
//     pending or failed.
//   failed    — the last delivery attempt failed. The failure note
//     (if any) is kept so the operator can see why, and the entry
//     stays on the retry list until it is retried or sent.
// Transitions that do not make sense (for example, failing a sent
// receipt, or retrying a generated one) return the entry unchanged
// instead of inventing a state.

export const RECEIPT_DELIVERY_STATUSES = Object.freeze([
  'generated',
  'sent',
  'pending',
  'failed',
]);

export const RECEIPT_DELIVERY_STATUS_LABELS = Object.freeze({
  generated: 'Generated',
  sent: 'Sent',
  pending: 'Pending',
  failed: 'Failed',
});

const text = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .trim();
};
const PLACEHOLDER_REFS = new Set(['', 'unknown', 'na', 'null', 'none', 'نامعلوم', 'معلومنہیں']);
const cleanRef = (value) => {
  const cleaned = text(value);
  const key = cleaned.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return PLACEHOLDER_REFS.has(key) ? '' : cleaned;
};
const safeGet = (record, key) => { try { return record[key]; } catch { return undefined; } };
const TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const validTime = (value) => {
  const time = text(value);
  const m = TIME_PATTERN.exec(time);
  if (!m) return null;
  const [, y, mo, d, hh, mm, ss] = m;
  if (Number(y) < 1990 || Number(y) > 2100) return null;
  const offset = /(?:Z|([+-])(\d{2}):?(\d{2}))$/.exec(time);
  if (offset && offset[1] && (Number(offset[2]) > 14 || Number(offset[3]) > 59
    || (Number(offset[2]) === 14 && Number(offset[3]) !== 0))) return null;
  const probe = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (probe.getUTCFullYear() !== Number(y) || probe.getUTCMonth() !== Number(mo) - 1 || probe.getUTCDate() !== Number(d)) return null;
  if (hh !== undefined && (Number(hh) > 23 || Number(mm) > 59 || (ss !== undefined && Number(ss) > 59))) return null;
  return time;
};
const MAX_DELIVERY_COUNT = 1000000;
const strictCount = (value) => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.min(Math.floor(value), MAX_DELIVERY_COUNT);
  if (typeof value === 'string' && /^\d+$/.test(text(value))) return Math.min(Number(text(value)), MAX_DELIVERY_COUNT);
  return 0;
};
const cleanNote = (value) => {
  let note = text(value).slice(0, 200);
  if (note.length && note.charCodeAt(note.length - 1) >= 0xD800 && note.charCodeAt(note.length - 1) <= 0xDBFF) note = note.slice(0, -1);
  return note;
};
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** True when the value is one of the four delivery statuses. */
export function isReceiptDeliveryStatus(value) {
  return RECEIPT_DELIVERY_STATUSES.includes(value);
}

/** Human label for a status; unknown values read as 'Generated'. */
export function receiptDeliveryStatusLabel(status) {
  return RECEIPT_DELIVERY_STATUS_LABELS[status] || RECEIPT_DELIVERY_STATUS_LABELS.generated;
}

/**
 * Normalises any stored delivery entry to exactly one valid status
 * plus the full field set. Unknown or missing statuses become
 * 'generated'; a sentAt time is kept only on a 'sent' entry, so a
 * pending/failed/generated entry can never claim a sent time.
 * Never mutates its input; non-records become a fresh 'generated'
 * entry with empty references.
 */
export function normalizeReceiptDelivery(entry) {
  if (!isRecord(entry)) {
    return {
      receiptRef: '',
      paymentId: '',
      channel: '',
      status: 'generated',
      sentAt: null,
      attempts: 0,
      retries: 0,
      lastFailure: '',
      lastAttemptAt: null,
    };
  }
  const rawStatus = text(safeGet(entry, 'status')).toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  const status = isReceiptDeliveryStatus(rawStatus) ? rawStatus : 'generated';
  const attempts = strictCount(safeGet(entry, 'attempts'));
  const retries = Math.min(strictCount(safeGet(entry, 'retries')), Math.max(attempts, 1));
  return {
    receiptRef: cleanRef(safeGet(entry, 'receiptRef')),
    paymentId: cleanRef(safeGet(entry, 'paymentId')),
    channel: cleanRef(safeGet(entry, 'channel')),
    status,
    sentAt: status === 'sent' ? validTime(safeGet(entry, 'sentAt')) : null,
    attempts,
    retries,
    lastFailure: status === 'failed' ? cleanNote(safeGet(entry, 'lastFailure')) : '',
    lastAttemptAt: validTime(safeGet(entry, 'lastAttemptAt')),
  };
}

/**
 * Creates the delivery entry for a newly generated field receipt.
 * Every field receipt starts as 'generated' with no sent time and
 * no attempts; the receipt's money is untouched because this entry
 * is a separate record, not a payment field.
 */
export function createReceiptDelivery(input = {}) {
  const record = isRecord(input) ? input : {};
  return normalizeReceiptDelivery({
    receiptRef: safeGet(record, 'receiptRef') ?? '',
    paymentId: safeGet(record, 'paymentId') ?? '',
    channel: safeGet(record, 'channel') ?? '',
    status: 'generated',
  });
}

/**
 * Marks a delivery entry as sent. sentAt is the time it was sent,
 * supplied by the caller; a sent entry keeps its sent time even if
 * it is marked sent again with no new time. Returns the entry
 * unchanged for non-records. Attempts count the successful attempt.
 */
export function markDeliverySent(entry, sentAt) {
  if (!isRecord(entry)) return null;
  const current = normalizeReceiptDelivery(entry);
  if (current.status === 'sent') return current;
  const time = validTime(sentAt) || current.sentAt;
  return { ...current, status: 'sent', sentAt: time, lastFailure: '', attempts: current.attempts + 1 };
}

/**
 * Queues a generated receipt for delivery. Only a 'generated'
 * entry moves to 'pending'; a sent entry is final and a failed
 * entry must be retried (markDeliveryRetry) so its retry count is
 * honest. Queuing is not an attempt, so attempts do not change.
 */
export function markDeliveryPending(entry) {
  if (!isRecord(entry)) return null;
  const current = normalizeReceiptDelivery(entry);
  if (current.status !== 'generated') return current;
  return { ...current, status: 'pending' };
}

/**
 * Marks a delivery attempt as failed. Only 'generated' and
 * 'pending' entries can fail; a sent entry is final and is
 * returned unchanged. The attempt is counted and the failure note
 * (if any) is kept for the operator. attemptedAt, when supplied,
 * is the time of the failed attempt.
 */
export function markDeliveryFailed(entry, failureNote, attemptedAt) {
  if (!isRecord(entry)) return null;
  const current = normalizeReceiptDelivery(entry);
  if (current.status === 'sent') return current;
  return {
    ...current,
    status: 'failed',
    attempts: current.attempts + 1,
    lastFailure: cleanNote(failureNote),
    lastAttemptAt: validTime(attemptedAt) || current.lastAttemptAt,
  };
}

/**
 * Retries a pending or failed receipt: it goes back to 'pending'
 * and its retry count rises by one. Generated receipts are not
 * "retried" (they are queued with markDeliveryPending) and sent
 * receipts are final; both are returned unchanged.
 */
export function markDeliveryRetry(entry, retriedAt) {
  if (!isRecord(entry)) return null;
  const current = normalizeReceiptDelivery(entry);
  if (current.status !== 'pending' && current.status !== 'failed') return current;
  return {
    ...current,
    status: 'pending',
    attempts: Math.max(current.attempts, current.retries + 1),
    retries: current.retries + 1,
    lastFailure: '',
    lastAttemptAt: validTime(retriedAt) || current.lastAttemptAt,
  };
}

/**
 * Bridges the existing receipt-sharing record
 * (nav-quick-profile.js markReceiptShared) into a Plan 5 entry: a
 * shared record means the receipt was sent, with sharedAt as its
 * sent time; anything else is a fresh 'generated' entry. The
 * shared system itself is never modified.
 */
export function deliveryFromSharedRecord(receiptRef, sharedRecord) {
  const sharedValue = isRecord(sharedRecord) ? safeGet(sharedRecord, 'shared') : undefined;
  const isShared = sharedValue === true || sharedValue === 1
    || ['true', 'yes'].includes(text(sharedValue).toLowerCase());
  if (isRecord(sharedRecord) && isShared) {
    return normalizeReceiptDelivery({
      receiptRef,
      status: 'sent',
      sentAt: safeGet(sharedRecord, 'sharedAt'),
      attempts: 1,
      channel: safeGet(sharedRecord, 'method') || '',
    });
  }
  return createReceiptDelivery({ receiptRef });
}

/**
 * The retry list: every entry whose status is 'pending' or
 * 'failed', normalised, in the caller's original order. 'sent'
 * and 'generated' receipts are never retryable — generated ones
 * have not been attempted yet, so they belong on the queue, not
 * on the retry list.
 */
function dedupedEntries(entries) {
  const seen = new Set();
  const out = [];
  for (const entry of entries) {
    const current = normalizeReceiptDelivery(entry);
    const key = current.receiptRef || current.paymentId
      ? `${current.receiptRef}|||${current.paymentId}` : null;
    if (key !== null) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(current);
  }
  return out;
}
export function pendingDeliveryList(entries) {
  if (!Array.isArray(entries)) return [];
  return dedupedEntries(entries)
    .filter((entry) => entry.status === 'pending' || entry.status === 'failed');
}

/**
 * Counts for a set of delivery entries. undelivered is
 * generated + pending + failed (everything not yet confirmed
 * sent); retryable is pending + failed. Counts always sum to
 * total; an empty or invalid input counts as zero of everything.
 */
export function deliverySummary(entries) {
  const summary = { total: 0, generated: 0, sent: 0, pending: 0, failed: 0, undelivered: 0, retryable: 0 };
  if (!Array.isArray(entries)) return summary;
  for (const current of dedupedEntries(entries)) {
    summary.total += 1;
    summary[current.status] += 1;
  }
  summary.undelivered = summary.generated + summary.pending + summary.failed;
  summary.retryable = summary.pending + summary.failed;
  return summary;
}

/** Escapes HTML characters for safe template interpolation. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * One-line HTML chip for a delivery entry: the status label, plus
 * the sent time on a sent entry and the failure note on a failed
 * one. Receipt references and notes are escaped; the chip never
 * carries money, so it cannot misstate an amount.
 */
export function receiptDeliveryHtml(entry) {
  const current = normalizeReceiptDelivery(entry);
  const label = receiptDeliveryStatusLabel(current.status);
  let extra = '';
  if (current.status === 'sent' && current.sentAt) extra = ` · ${escapeHtml(current.sentAt)}`;
  if (current.status === 'failed' && current.lastFailure) extra = ` · ${escapeHtml(current.lastFailure)}`;
  return `<span class="receipt-delivery receipt-delivery--${current.status}">${escapeHtml(label)}${extra}</span>`;
}

/**
 * Returns a COPY of a payment (or receipt) object carrying the
 * delivery entry, leaving the original object untouched: its
 * amount, method, date and every other field are identical, and
 * the original gains no receiptDelivery key. Delivery status is
 * tracked beside the payment, never as a change to it.
 */
export function withReceiptDelivery(payment, delivery) {
  if (!isRecord(payment)) return payment;
  const copy = {};
  for (const key of Object.keys(payment)) {
    try { copy[key] = payment[key]; } catch { /* damaged field is skipped, money fields stay */ }
  }
  return { ...copy, receiptDelivery: normalizeReceiptDelivery(delivery) };
}
