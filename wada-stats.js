// Standalone Wada section — pure stats over the Collection Promises store
// (reminder-queue.js). Import-free: no storage, no clock, no network.
//
// Batch29 Dashboard: this module is the ONE canonical bucket for every
// wada surface (Home card, Wada section stats strip + bucket lists,
// follow-up modal). The follow-up list in reminder-queue.js buckets
// through wadaPromiseBucket too, so a status synonym (void / done /
// broken / keptLate …) or a date-less row can never count one way in
// the stats strip and another way in the lists below it.
//
// Buckets (prep D3, user spec 2026-12-07):
//   - On-time kept: fulfilled AND PKT date(fulfilledAt) <= first
//     promised date (see reschedule note below).
//   - Late-kept: fulfilled AND PKT date(fulfilledAt) > first promised
//     date — the "due date guzarny k baad somehow pory hovy" bucket.
//   - Broken: pending AND promisedDate < today — never kept, date
//     passed; an explicitly broken status is broken whatever its date.
//   - Due today / Upcoming: pending with promisedDate == / > today.
//     A date-less pending row is Upcoming (never silently dropped).
//   - Cancelled: cancelled-family status, shown separately, excluded
//     from the percent everywhere, never actionable.
// % complete = fulfilled / (fulfilled + broken) * 100 — of the promises
// whose date has passed, what % were kept. Upcoming + due-today are NOT
// in the base (they haven't had their chance yet); cancelled is excluded.
// When nothing has decided yet the % is null (the UI shows "no promises
// due yet" instead of a misleading 0% or 100%). The summary also carries
// the promised amounts per bucket, so the card can show the money next
// to the percent (nine Rs 100 kept + one Rs 20,000 broken is 90% by
// count and must never read as 90% of the money).
//
// PKT dates (Batch29 fix 1): fulfilledAt is stored as a UTC ISO instant
// (markPromiseFulfilled) or as a plain PKT payment date (payment-save
// reconcile). Slicing the first ten characters of a UTC instant reads
// the UTC day, so a payment at 01:30 PKT read as the previous day and a
// late-kept wada showed on-time. An instant with a zone is converted to
// Asia/Karachi (UTC+5, no DST) before comparison; a plain date or a
// naive local datetime reads as its own PKT day. `today` is already a
// PKT date string from getTodayDateString.
//
// Reschedule (Batch29 fix 3): rescheduling a broken wada to a future
// date used to erase the broken past — the percent improved and the
// row showed no trace. The first promised date is preserved
// (originalPromisedDate; legacy rows fall back to previousPromisedDate)
// and lateness is judged against the earliest known promised date, so
// paying after the first date is late-kept however often the date was
// moved. A still-pending rescheduled wada buckets by its current date
// (the operator gave a new chance) and carries a reschedule count for
// the card line.
//
// Honesty note (SISP-98 limits, carried): a fulfilled record with no
// fulfilledAt (legacy rows) cannot prove lateness, so it counts as
// on-time — late-kept needs evidence (fulfilledAt after promisedDate).
// Promises recorded before the store existed leave no trace here.

const foldDigits = (value) => String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9\uff10-\uff19]/g, (ch) => {
  const code = ch.charCodeAt(0);
  return String(code >= 0xff10 ? code - 0xff10 : code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
});
const foldFullwidth = (value) => String(value ?? '').replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const canonId = (value) => foldFullwidth(foldDigits(value)).replace(/[\u00ad\u0640\u200b-\u200d\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const PLACEHOLDER_IDS = new Set(['-', '--', '\u2014', '\u2013', 'null', 'undefined', 'n/a', 'na', 'none', 'nil']);

const isRealDate = (year, month, day) => {
  if (year < 1900 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= limit;
};
const pad2 = (n) => String(n).padStart(2, '0');

/**
 * The PKT calendar day of a stored date/datetime, or '' when the value
 * is not a real date. Plain dates and naive datetimes read as their
 * own day; a zoned instant (Z or ±HH:MM) is shifted to Asia/Karachi
 * first. Trailing junk is not evidence and reads as no date.
 */
export function wadaPktDate(value) {
  const raw = foldFullwidth(foldDigits(value)).trim();
  const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(raw);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (!isRealDate(year, month, day)) return '';
  if (m[4] === undefined) return `${m[1]}-${m[2]}-${m[3]}`;
  const hour = Number(m[4]); const minute = Number(m[5]); const second = Number(m[6] ?? 0);
  if (hour > 23 || minute > 59 || second > 59) return '';
  const zone = m[7];
  if (!zone) return `${m[1]}-${m[2]}-${m[3]}`; // naive local (PKT) datetime
  let offsetMinutes = 0;
  if (zone.toUpperCase() !== 'Z') {
    const sign = zone.startsWith('-') ? -1 : 1;
    const digits = zone.slice(1).replace(':', '');
    const zh = Number(digits.slice(0, 2)); const zm = Number(digits.slice(2, 4));
    if (zh > 14 || zm > 59) return '';
    offsetMinutes = sign * (zh * 60 + zm);
  }
  // Instant in UTC, then +5h for PKT; read the day back in UTC fields.
  const pkt = new Date(Date.UTC(year, month - 1, day, hour, minute, second)
    - offsetMinutes * 60000 + 5 * 60 * 60000);
  return `${pkt.getUTCFullYear()}-${pad2(pkt.getUTCMonth() + 1)}-${pad2(pkt.getUTCDate())}`;
}
const cleanDate = wadaPktDate;
const cleanStatus = (value) => foldFullwidth(foldDigits(value)).trim().toLowerCase().replace(/[\s_-]+/g, '').replace(/[.!]+$/, '');

const CANCELLED_STATUSES = new Set(['cancelled', 'canceled', 'cancel', 'void', 'voided', 'deleted', 'dismissed']);
const FULFILLED_STATUSES = new Set(['fulfilled', 'done', 'paid', 'complete', 'completed', 'closed', 'kept', 'keptontime', 'fulfilledontime']);
const LATE_STATUSES = new Set(['keptlate', 'late', 'fulfilledlate']);
const BROKEN_STATUSES = new Set(['broken', 'missed', 'failed']);

/**
 * Canonical outcome family of a promise row, reading both `status` and
 * `state` so a cancelled/fulfilled state can never hide behind a stale
 * pending status (and the reverse). One of 'cancelled' | 'fulfilled' |
 * 'late' | 'broken' | 'pending'. 'late' is the explicit kept-late label;
 * the bucket still reconciles it against the fulfilled date evidence.
 */
export function wadaPromiseOutcome(promise) {
  const statuses = [safeGet(promise, 'status'), safeGet(promise, 'state')]
    .map(cleanStatus).filter(Boolean);
  if (statuses.some((s) => CANCELLED_STATUSES.has(s))) return 'cancelled';
  if (statuses.some((s) => LATE_STATUSES.has(s))) return 'late';
  if (statuses.some((s) => FULFILLED_STATUSES.has(s))) return 'fulfilled';
  if (statuses.some((s) => BROKEN_STATUSES.has(s))) return 'broken';
  return 'pending';
}

/**
 * The first date this wada was ever promised for: the preserved
 * originalPromisedDate, else the legacy previousPromisedDate, else the
 * current promisedDate. '' when no real date is stored.
 */
export function wadaOriginalPromisedDate(promise) {
  return cleanDate(safeGet(promise, 'originalPromisedDate'))
    || cleanDate(safeGet(promise, 'previousPromisedDate'))
    || cleanDate(safeGet(promise, 'promisedDate'));
}

/**
 * How often the promised date was moved. The stored count field wins
 * when present; a legacy row with only previousPromisedDate proves at
 * least one move, so the count is a floor and `exact` says whether the
 * stored field proved it.
 */
export function wadaRescheduleInfo(promise) {
  const raw = safeGet(promise, 'rescheduleCount') ?? safeGet(promise, 'rescheduledCount')
    ?? safeGet(promise, 'rescheduleTimes');
  let stored = 0;
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) stored = raw;
  else if (typeof raw === 'string' && /^\d+$/.test(foldDigits(raw).trim())) stored = Number(foldDigits(raw).trim());
  const moved = Boolean(cleanDate(safeGet(promise, 'previousPromisedDate'))
    || (cleanDate(safeGet(promise, 'originalPromisedDate'))
      && cleanDate(safeGet(promise, 'originalPromisedDate')) !== cleanDate(safeGet(promise, 'promisedDate'))));
  return {
    count: Math.max(stored, moved ? 1 : 0),
    exact: stored > 0 && safeGet(promise, 'rescheduleCountExact') !== false
  };
}

/** Promised amount in rupees (>= 0); grouped/Urdu-digit strings fold. */
export function wadaPromisedAmount(promise) {
  const raw = safeGet(promise, 'promisedAmount') ?? safeGet(promise, 'amountPromised')
    ?? safeGet(promise, 'amount');
  if (typeof raw === 'boolean' || raw === null || raw === undefined) return 0;
  let n = null;
  if (typeof raw === 'number' && Number.isFinite(raw)) n = raw;
  else if (typeof raw === 'string') {
    const text = foldFullwidth(foldDigits(raw)).replace(/٬/g, ',').trim()
      .replace(/^(?:rs\.?|pkr)\s*/i, '');
    if (/^\d+$|^\d{1,3}(,\d{3})+$|^\d{1,2}(,\d{2})*,\d{3}$/.test(text)) n = Number(text.replace(/,/g, ''));
    else if (/^\d+\.\d{1,2}$/.test(text)) n = Number(text);
  }
  if (n === null || !(n > 0)) return 0;
  return Math.round(n * 100) / 100;
}

export function wadaPromiseBucket(promise, todayStr) {
  const outcome = wadaPromiseOutcome(promise);
  if (outcome === 'cancelled') return 'cancelled';
  const promisedDate = cleanDate(safeGet(promise, 'promisedDate'));
  if (outcome === 'fulfilled' || outcome === 'late') {
    const fulfilledDate = cleanDate(safeGet(promise, 'fulfilledAt'))
      || cleanDate(safeGet(promise, 'closedDate'));
    // Lateness is judged against the earliest date ever promised, so a
    // reschedule can never turn a late payment on-time.
    const firstDate = [wadaOriginalPromisedDate(promise), promisedDate]
      .filter(Boolean).sort()[0] || '';
    if (!fulfilledDate || !firstDate) return outcome === 'late' ? 'late' : 'onTime';
    return fulfilledDate <= firstDate ? 'onTime' : 'late';
  }
  if (outcome === 'broken') return 'broken';
  const today = cleanDate(todayStr);
  if (!promisedDate || !today) return 'upcoming';
  if (promisedDate < today) return 'broken';
  if (promisedDate === today) return 'today';
  return 'upcoming';
}

/**
 * Buckets a list of collection-promises into the six detail lists the
 * Wada section shows, plus the kept % and its base. Pure: the input list
 * is never mutated and no record is written. Amounts are the promised
 * rupees per bucket, so a percent can always be read with its money.
 */
export function summarizeWadaPromises(promises, todayStr) {
  const seen = new Set();
  const list = (Array.isArray(promises) ? promises : []).filter((promise) => {
    if (!promise || typeof promise !== 'object' || Array.isArray(promise)) return false;
    // A row whose fields throw on read is skipped, never crashes the
    // whole summary and never silently counts.
    try { void promise.id; void promise.status; void promise.promisedDate; void promise.fulfilledAt; } catch { return false; }
    const id = canonId(promise.id);
    // Placeholder/no id: keep the row, never merge distinct promises.
    if (!id || PLACEHOLDER_IDS.has(id)) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const onTime = [];
  const late = [];
  const broken = [];
  const today = [];
  const upcoming = [];
  const cancelled = [];
  for (const promise of list) {
    const bucket = wadaPromiseBucket(promise, todayStr);
    if (bucket === 'onTime') onTime.push(promise);
    else if (bucket === 'late') late.push(promise);
    else if (bucket === 'broken') broken.push(promise);
    else if (bucket === 'today') today.push(promise);
    else if (bucket === 'upcoming') upcoming.push(promise);
    else cancelled.push(promise);
  }
  const fulfilled = [...onTime, ...late];
  const pending = [...broken, ...today, ...upcoming];
  const decidedTotal = fulfilled.length + broken.length;
  const percentKept = decidedTotal === 0
    ? null
    : Math.round((fulfilled.length / decidedTotal) * 100);
  const amountOf = (rows) => Math.round(rows.reduce((sum, p) => sum + wadaPromisedAmount(p), 0) * 100) / 100;
  const amounts = {
    onTime: amountOf(onTime),
    late: amountOf(late),
    fulfilled: amountOf(fulfilled),
    broken: amountOf(broken),
    today: amountOf(today),
    upcoming: amountOf(upcoming),
    cancelled: amountOf(cancelled)
  };
  return {
    onTime,
    late,
    broken,
    today,
    upcoming,
    cancelled,
    fulfilled,
    pending,
    total: list.length,
    decidedTotal,
    percentKept,
    amounts,
    todayAmount: amounts.today,
    brokenAmount: amounts.broken,
    fulfilledAmount: amounts.fulfilled
  };
}
