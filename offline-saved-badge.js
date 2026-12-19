// Plan 436 — Quick Collect offline saved badge: after a quick payment
// saves offline, the operator cannot tell at a glance that it is safely
// stored on this device, so they tap save again and risk a duplicate.
// One saved badge on the success screen — "saved on this device", with
// the save time — shown for every offline save. It badges only: it
// syncs nothing, records nothing new, and changes no bill, payment,
// or customer record.
//
// The save time comes from the saved payment's own recorded-at stamp —
// the instant the payment was logged (not its billing date). A payment
// not yet saved has no stamp, so it shows no badge: the badge is null
// and the host stays hidden, never a guessed time. The time is read
// with pure string arithmetic from the UTC stamp, exactly the rule the
// offline queue status view already uses for its entry times: Pakistan
// is UTC+5, so only the hour shifts, and a stamp past 19:00 UTC wraps
// to the next day's early hours, which is the time the stamp itself
// means. The shown time is 12-hour with AM/PM — the +5 hour shift is
// applied first, then the hour folds to 1–12 with its period, so 13:47
// reads "1:47 PM" and midnight reads "12:00 AM". This module never reads
// the clock: the caller supplies the stamp (or stamps), so the badge can
// never drift from the record.
//
// A split collection records two legs of its own in one save; the badge
// takes the later of the two stamps, so the time shown is the time the
// save finished.
// A whole stamp, never a prefix of one: date, T, hour:minute, then
// only optional seconds/fraction and an optional zone (Z or a numeric
// offset). Trailing junk means the stamp is damaged, not guessable.
const OFFLINE_SAVED_BADGE_TIME = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?([Zz]|[+-]\d{2}:?\d{2})?$/;
const OFFLINE_SAVED_BADGE_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function parseOfflineSavedBadgeStamp(recordedAt) {
  if (typeof recordedAt !== 'string') return null;
  const match = OFFLINE_SAVED_BADGE_TIME.exec(recordedAt.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const dayLimit = month === 2 && leap ? 29 : OFFLINE_SAVED_BADGE_DAYS[month - 1];
  if (day < 1 || day > dayLimit) return null;
  // No zone (or Z) is the UTC stamp the recorder writes. A numeric
  // offset is honoured, so a +05:00 stamp is not shifted twice.
  let offsetMinutes = 0;
  const zone = match[7];
  if (zone && zone !== 'Z' && zone !== 'z') {
    const digits = zone.slice(1).replace(':', '');
    const offHour = Number(digits.slice(0, 2));
    const offMinute = Number(digits.slice(2, 4));
    if (offHour > 14 || offMinute > 59) return null;
    offsetMinutes = (zone[0] === '-' ? -1 : 1) * (offHour * 60 + offMinute);
  }
  return { year, month, day, hour, minute, second, offsetMinutes };
}

export function offlineSavedBadgeTime(recordedAt) {
  const stamp = parseOfflineSavedBadgeStamp(recordedAt);
  if (!stamp) return '';
  const pkMinutes = ((stamp.hour * 60 + stamp.minute - stamp.offsetMinutes + 5 * 60) % 1440 + 1440) % 1440;
  const pkHour = Math.floor(pkMinutes / 60);
  const minute = pkMinutes % 60;
  const period = pkHour < 12 ? 'AM' : 'PM';
  const hour12 = pkHour % 12 === 0 ? 12 : pkHour % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function offlineSavedBadge(recordedAt) {
  const time = offlineSavedBadgeTime(recordedAt);
  if (!time) return null;
  return { time };
}

export function offlineSavedBadgeLatestTime(recordedAts) {
  if (!Array.isArray(recordedAts)) return '';
  let latest = '';
  let latestKey = null;
  for (const raw of recordedAts) {
    const stamp = parseOfflineSavedBadgeStamp(raw);
    if (!stamp) continue;
    // Compare the instant each stamp means (offset applied), never
    // the raw string: '13:30+05:00' sorts after '08:36Z' as text
    // but is the earlier save.
    const utcMinutes = ((stamp.year * 372 + stamp.month * 31 + stamp.day) * 1440)
      + stamp.hour * 60 + stamp.minute - stamp.offsetMinutes;
    const key = utcMinutes * 60 + stamp.second;
    if (latestKey === null || key > latestKey) {
      latestKey = key;
      latest = raw.trim();
    }
  }
  return latest;
}

export function offlineSavedBadgeLineText(badge, options = {}) {
  if (!badge || typeof badge !== 'object' || typeof badge.time !== 'string' || badge.time.trim() === '') return '';
  const time = badge.time.trim();
  // Polish 17 (Req 2 S1): the merged status row on the success screen
  // shows the badge as a compact "✓ Saved 8:29 PM" pill. The full line
  // stays the default everywhere else.
  if (options && typeof options === 'object' && options.compact) return `✓ Saved ${time}`;
  return `✓ Saved on this device · ${time}`;
}

function escapeBadgeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function offlineSavedBadgeHtml(badge, options = {}) {
  const text = offlineSavedBadgeLineText(badge, options);
  if (!text) return '';
  return `<p class="osb-saved-badge">${escapeBadgeText(text)}</p>`;
}
