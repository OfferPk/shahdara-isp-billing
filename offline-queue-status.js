// Plan 396 — Transaction offline queue status on this device: at the
// end of a round the operator cannot tell which transactions were
// recorded today on this phone, so the same payment risks being
// recorded twice on a second device. One view lists exactly today's
// recorded transactions on this device — customer, amount, time,
// receipt number — newest first, each marked "recorded on this
// device"; an empty day says so plainly. It lists only: it syncs
// nothing and never changes any bill, payment, or customer record.
//
// What already exists, and what this plan does NOT rebuild: the app
// already has a pending-actions queue for actions still waiting to
// sync, and the Transactions list already finds one transaction by
// its receipt number. Neither lists today's recorded transactions,
// so this module adds only that view, derived from the transaction
// rows the app already projects — no store of its own, because the
// payments already recorded on this device ARE the queue. The view
// reads the payment date for "today" (the same day the Transactions
// list groups by) and the recorded-at stamp for the time and the
// newest-first order; a payment recorded before stamps existed
// still lists, with no time instead of a guessed one.

const STRICT_QUEUE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const STRICT_QUEUE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

function escapeQueueHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * Whether the value is a strict YYYY-MM-DD calendar date (month
 * 01-12, a real day for that month, leap-aware). A blank, a typo, a
 * month outside 01-12, or a day that month never has — 30 February,
 * 31 April, 29 February in a common year — is never a queue date.
 */
export function isStrictQueueDate(value) {
  if (typeof value !== 'string') return false;
  const match = STRICT_QUEUE_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day >= 1 && day <= daysInMonth;
}

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing amount must never
// be printed as PKR 0.
const foldQueueDigits = (value) => String(value).replace(/[\u0660-\u0669\u06F0-\u06F9]/g,
  (ch) => String(ch.charCodeAt(0) % 16));

// Strict money: bool/hex/array/exponent/blank never become a fake
// figure; an Urdu/Arabic digit string still counts.
function strictQueueAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = foldQueueDigits(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) return null;
  return Number(raw);
}

const QUEUE_PLACEHOLDERS = new Set(['-', '--', 'unknown', 'n/a', 'na', 'none', 'null', 'undefined']);
function isQueuePlaceholder(value) {
  return typeof value !== 'string' || QUEUE_PLACEHOLDERS.has(value.trim().toLowerCase());
}
function isQueueVoided(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', '1'].includes(value.trim().toLowerCase()));
}

export function formatQueueAmount(value) {
  const amount = strictQueueAmount(value);
  if (amount === null) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

/**
 * The time a payment was recorded, as HH:MM Pakistan time, from the
 * UTC ISO stamp the recorder stores. '' when the stamp is missing
 * or unusable, so an older payment with no stamp shows no time
 * instead of a guessed one. Pure string arithmetic: Pakistan is
 * UTC+5, so only the hour shifts (past midnight wraps to the next
 * day's early hours, which is the time the stamp itself means).
 */
export function queueEntryTime(recordedAt) {
  if (typeof recordedAt !== 'string') return '';
  const match = STRICT_QUEUE_TIME.exec(recordedAt.trim());
  if (!match) return '';
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (!isStrictQueueDate(`${match[1]}-${match[2]}-${match[3]}`) || hour > 23 || minute > 59) return '';
  const seconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:(\d{2})/.exec(recordedAt.trim());
  if (seconds && Number(seconds[1]) > 59) return '';
  return `${String((hour + 5) % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// The receipt number a queue entry carries: the stored number
// first, then — only when the caller supplies one — the caller's
// deterministic derivation (same shape the receipt verification
// lookup uses). '' when the row carries no number at all. A throwing
// deriver never breaks the queue; it just means no derived number.
function queueReceiptNumber(row, deriveReceiptNumber) {
  if (!row || typeof row !== 'object') return '';
  const stored = String(row.receiptNumber ?? '').trim() || String(row.permanentReceiptNumber ?? '').trim();
  if (stored) return stored.slice(0, 64);
  if (typeof deriveReceiptNumber === 'function') {
    try {
      const derived = String(deriveReceiptNumber({
        customerNumber: row.customerNumber,
        paymentDate: row.date,
        paymentId: row.paymentId ?? row.id,
        billMonth: row.month,
      }) ?? '').trim();
      if (derived) return derived.slice(0, 64);
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * Today's recorded transactions on this device, newest first: the
 * rows whose payment date is the caller's today key, each normalised
 * to customer, amount, time, receipt number, and method. A row with
 * no strict date never matches, and a non-strict today key matches
 * nothing, so a damaged value can never invent a day. A voided row
 * stays listed as history, marked VOID. Ordered by the recorded-at
 * stamp, newest first; rows with no stamp sort last, then by payment
 * id so the order is stable. The input list is never changed.
 */
export function todayQueueEntries(rows, todayKey, { deriveReceiptNumber } = {}) {
  if (!isStrictQueueDate(todayKey)) return [];
  if (!Array.isArray(rows)) return [];
  const entries = [];
  const seenIds = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    if (!isStrictQueueDate(row.date) || row.date !== todayKey) continue;
    const paymentId = String(row.paymentId ?? row.id ?? '').trim();
    const idKey = paymentId.toLowerCase();
    if (idKey && seenIds.has(idKey)) continue;
    if (idKey) seenIds.add(idKey);
    const rawStamp = typeof row.recordedAt === 'string' ? row.recordedAt.trim() : '';
    const recordedAt = queueEntryTime(rawStamp) ? rawStamp : '';
    entries.push({
      paymentId,
      customerNumber: row.customerNumber ?? null,
      customerName: isQueuePlaceholder(row.customerName) ? '' : row.customerName.trim(),
      amount: row.amount ?? null,
      time: queueEntryTime(recordedAt),
      recordedAt,
      receiptNumber: queueReceiptNumber(row, deriveReceiptNumber),
      method: typeof row.method === 'string' ? row.method.trim() : '',
      date: row.date,
      voided: isQueueVoided(row.voided),
    });
  }
  entries.sort((a, b) => {
    if (a.recordedAt && b.recordedAt) {
      if (a.recordedAt !== b.recordedAt) return b.recordedAt.localeCompare(a.recordedAt);
    } else if (a.recordedAt) {
      return -1;
    } else if (b.recordedAt) {
      return 1;
    }
    return String(a.paymentId).localeCompare(String(b.paymentId));
  });
  return entries;
}

/**
 * "3 payments · PKR 9,000" for the queue heading, or '' for an empty
 * queue. Only finite amounts count toward the total, so a missing
 * amount never counts as zero.
 */
export function offlineQueueSummaryText(entries) {
  const list = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && typeof entry === 'object' && !isQueueVoided(entry.voided));
  if (list.length === 0) return '';
  let total = 0;
  for (const entry of list) {
    const amount = strictQueueAmount(entry.amount);
    if (amount !== null) total += amount;
  }
  const count = list.length === 1 ? '1 payment' : `${list.length} payments`;
  return `${count} · ${formatQueueAmount(total)}`;
}

/**
 * One queue row: "#36 Customer Name · PKR 3,000 · 14:32 ·
 * RCPT-41-202611-01 · Cash · recorded on this device". Always
 * escaped; a row with no receipt number says so plainly; a row with
 * no time says so plainly; a voided row carries a VOID mark.
 */
export function offlineQueueRowMarkup(entry) {
  if (!entry || typeof entry !== 'object') return '';
  const name = escapeQueueHtml(isQueuePlaceholder(entry.customerName) ? 'Unknown customer' : entry.customerName.trim());
  const rawNumber = entry.customerNumber;
  const number = rawNumber === null || rawNumber === undefined || rawNumber === '' || rawNumber === 0
    || (typeof rawNumber === 'string' && QUEUE_PLACEHOLDERS.has(rawNumber.trim().toLowerCase()))
    ? '' : `#${escapeQueueHtml(rawNumber)} `;
  const amount = escapeQueueHtml(formatQueueAmount(entry.amount));
  const time = typeof entry.time === 'string' && entry.time ? escapeQueueHtml(entry.time) : 'No time recorded';
  const receipt = typeof entry.receiptNumber === 'string' && entry.receiptNumber ? escapeQueueHtml(entry.receiptNumber) : 'No receipt number';
  const method = typeof entry.method === 'string' && entry.method ? escapeQueueHtml(entry.method) : 'No method';
  const voided = isQueueVoided(entry.voided) ? ' <span class="oqs-void">VOID</span>' : '';
  return `<li class="oqs-row"><span class="oqs-customer">${number}${name}</span><span class="oqs-amount">${amount}</span><span class="oqs-meta">${time} · ${receipt} · ${method}</span>${voided}<span class="oqs-mark">recorded on this device</span></li>`;
}

/**
 * The whole queue section: heading, summary, and one row per entry
 * — or the plain empty-day message when nothing was recorded today.
 * Lists only: no buttons, no sync, no record changes.
 */
export function offlineQueueSectionHtml(entries) {
  const list = Array.isArray(entries) ? entries.filter((entry) => entry && typeof entry === 'object') : [];
  if (list.length === 0) {
    return '<h3 class="oqs-heading">Today on this device</h3><p class="oqs-empty">No payments recorded on this device today.</p>';
  }
  const summary = offlineQueueSummaryText(list);
  const rows = list.map((entry) => offlineQueueRowMarkup(entry)).join('');
  return `<h3 class="oqs-heading">Today on this device</h3><p class="oqs-summary">${escapeQueueHtml(summary)}</p><ul class="oqs-list">${rows}</ul>`;
}
