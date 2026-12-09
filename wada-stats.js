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
export function wadaPromiseBucket(promise, todayStr) {
  const status = String(promise?.status || 'pending');
  if (status === 'cancelled') return 'cancelled';
  const promisedDate = String(promise?.promisedDate || '');
  if (status === 'fulfilled') {
    const fulfilledDate = String(promise?.fulfilledAt || '').slice(0, 10);
    if (!fulfilledDate || !promisedDate) return 'onTime';
    return fulfilledDate <= promisedDate ? 'onTime' : 'late';
  }
  if (!promisedDate) return 'upcoming';
  if (promisedDate < todayStr) return 'broken';
  if (promisedDate === todayStr) return 'today';
  return 'upcoming';
}

/**
 * Buckets a list of collection-promises into the six detail lists the
 * Wada section shows, plus the kept % and its base. Pure: the input list
 * is never mutated and no record is written.
 */
export function summarizeWadaPromises(promises, todayStr) {
  const list = Array.isArray(promises) ? promises : [];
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
