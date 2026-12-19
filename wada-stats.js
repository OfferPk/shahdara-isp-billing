// Standalone Wada section — pure stats over the Collection Promises store
// (reminder-queue.js). Import-free: no storage, no clock, no network.
//
// Buckets (prep D3, user spec 2026-12-07):
//   - On-time kept: fulfilled AND date(fulfilledAt) <= promisedDate.
//   - Late-kept: fulfilled AND date(fulfilledAt) > promisedDate — the
//     "due date guzarny k baad somehow pory hovy" bucket.
//   - Broken: pending AND promisedDate < today — never kept, date passed.
//   - Due today / Upcoming: pending with promisedDate == / > today.
//   - Cancelled: status cancelled, shown separately, excluded everywhere.
// % complete = fulfilled / (fulfilled + broken) * 100 — of the promises
// whose date has passed, what % were kept. Upcoming + due-today are NOT
// in the base (they haven't had their chance yet); cancelled is excluded.
// When nothing has decided yet the % is null (the UI shows "no promises
// due yet" instead of a misleading 0% or 100%).
//
// Honesty note (SISP-98 limits, carried): a fulfilled record with no
// fulfilledAt (legacy rows) cannot prove lateness, so it counts as
// on-time — late-kept needs evidence (fulfilledAt after promisedDate).
// Promises recorded before the store existed leave no trace here.

const foldDigits = (value) => String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
  const code = ch.charCodeAt(0);
  return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
});
const cleanDate = (value) => {
  const text = foldDigits(value).trim().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return '';
  const month = Number(m[2]); const day = Number(m[3]);
  const leap = Number(m[1]) % 4 === 0 && (Number(m[1]) % 100 !== 0 || Number(m[1]) % 400 === 0);
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return month >= 1 && month <= 12 && day >= 1 && day <= limit ? text : '';
};
const cleanStatus = (value) => foldDigits(value).trim().toLowerCase().replace(/[\s_-]+/g, '');

export function wadaPromiseBucket(promise, todayStr) {
  const status = cleanStatus(promise?.status) || 'pending';
  if (status === 'cancelled' || status === 'canceled') return 'cancelled';
  if (status === 'kept') return 'onTime';
  if (status === 'keptlate') return 'late';
  if (status === 'broken') return 'broken';
  const promisedDate = cleanDate(promise?.promisedDate);
  if (status === 'fulfilled') {
    const fulfilledDate = cleanDate(promise?.fulfilledAt);
    if (!fulfilledDate || !promisedDate) return 'onTime';
    return fulfilledDate <= promisedDate ? 'onTime' : 'late';
  }
  const today = cleanDate(todayStr);
  if (!promisedDate || !today) return 'upcoming';
  if (promisedDate < today) return 'broken';
  if (promisedDate === today) return 'today';
  return 'upcoming';
}

/**
 * Buckets a list of collection-promises into the six detail lists the
 * Wada section shows, plus the kept % and its base. Pure: the input list
 * is never mutated and no record is written.
 */
export function summarizeWadaPromises(promises, todayStr) {
  const seen = new Set();
  const list = (Array.isArray(promises) ? promises : []).filter((promise) => {
    if (!promise || typeof promise !== 'object' || Array.isArray(promise)) return false;
    const id = String(promise.id ?? '').trim();
    if (!id) return true;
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
    percentKept
  };
}
