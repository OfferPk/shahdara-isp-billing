// SISP-108: Customer Disconnect Reason Analytics & Win-Back Campaign
// Queue. Pure functions only — no DOM, no storage, no billing changes.
//
// WHAT THIS IS (spec verbatim, in two parts):
//  1. When a customer is archived (= disconnected, see hardware-custody.js
//     for the mapping), the archive flow captures a structured
//     `disconnectReason` (one of the four stable keys below) and an
//     explicit owner-chosen `winBackEligible` boolean, plus an optional
//     free-text `disconnectNote`. core.js `archiveCustomer` stamps them;
//     this module owns the vocabulary, the sanitizers and the reads.
//  2. A Win-Back Queue on the dashboard: archived customers whose owner
//     marked them win-back eligible get a 1-tap WhatsApp free-reconnection
//     offer (a wa.me DRAFT built by app.js — nothing ever auto-sends).
//
// HONESTY RULES (pinned by tests):
//  - Customers archived before this feature have NO reason. Analytics
//    count them under "Not recorded" — a reason is never guessed or
//    backfilled, and the stored key '' means exactly that.
//  - Every archive appends one entry to `disconnectHistory`; the
//    top-level fields always mirror the LATEST archive event. Restoring
//    (unarchive) erases nothing — the history stays as the record of
//    past disconnections, and a later re-archive captures a fresh reason.
//  - Analytics are DERIVED live from the archived records on every call;
//    no aggregate counters are ever stored.
//  - The stored reason keys are language-neutral; only their labels go
//    through nav-language t().

import { t } from './nav-language.js';

// Urdu/Arabic/fullwidth digits fold to ASCII so a date, id, or
// amount typed on an Urdu keyboard reads the same as ASCII.
function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

// One-line clean text: bidi/zero-width/control forge characters are
// stripped and whitespace (including newlines) collapses to one
// space, so a name can never forge a second line or flip direction.
function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldDigits(String(value))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function idText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return cleanText(value);
}

// Identity key: case, Urdu digits, separators, and leading zeros in
// a number run do not make a second customer/review.
function idKey(value) {
  return foldDigits(idText(value))
    .toLowerCase()
    .replace(/[\s\-_/]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');
}


export const DISCONNECT_REASON_SHIFTED = 'shifted';
export const DISCONNECT_REASON_COMPETITOR = 'competitor';
export const DISCONNECT_REASON_AFFORDABILITY = 'affordability';
export const DISCONNECT_REASON_TEMPORARY_TRAVEL = 'temporary-travel';

// The spec's four structured reasons, in capture order. Never rename a
// key: it is stored on customer records and in backups.
export const DISCONNECT_REASONS = Object.freeze([
  DISCONNECT_REASON_SHIFTED,
  DISCONNECT_REASON_COMPETITOR,
  DISCONNECT_REASON_AFFORDABILITY,
  DISCONNECT_REASON_TEMPORARY_TRAVEL
]);

export const DISCONNECT_REASON_LABEL_KEYS = Object.freeze({
  [DISCONNECT_REASON_SHIFTED]: 'winback_reason_shifted',
  [DISCONNECT_REASON_COMPETITOR]: 'winback_reason_competitor',
  [DISCONNECT_REASON_AFFORDABILITY]: 'winback_reason_affordability',
  [DISCONNECT_REASON_TEMPORARY_TRAVEL]: 'winback_reason_temporary_travel'
});

// '' (or anything unrecognized) is the honest "no reason was recorded".
export const DISCONNECT_REASON_NOT_RECORDED_KEY = 'winback_reason_not_recorded';

export const DISCONNECT_NOTE_MAX_LENGTH = 500;
export const DISCONNECT_HISTORY_LIMIT = 50;

export function isValidDisconnectReason(value) {
  return DISCONNECT_REASONS.includes(value);
}

/** Corrupt / legacy values sanitize to '' = not recorded, never guessed. */
export function sanitizeDisconnectReason(value) {
  return isValidDisconnectReason(value) ? value : '';
}

export function disconnectReasonLabelKey(reason) {
  // hasOwn, not ??: 'constructor'/'toString' would otherwise read
  // through the prototype and hand t() a function as the key.
  return Object.hasOwn(DISCONNECT_REASON_LABEL_KEYS, reason)
    ? DISCONNECT_REASON_LABEL_KEYS[reason]
    : DISCONNECT_REASON_NOT_RECORDED_KEY;
}

export function disconnectReasonLabel(reason, lang = null) {
  return t(disconnectReasonLabelKey(reason), lang);
}

function sanitizeDisconnectNote(value) {
  if (typeof value !== 'string') return '';
  // One clean line (no bidi/control/newline forge), capped without
  // splitting a surrogate pair at the limit.
  let note = cleanText(value).slice(0, DISCONNECT_NOTE_MAX_LENGTH);
  const last = note.charCodeAt(note.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) note = note.slice(0, -1);
  return note;
}

// Stored datetimes use core's localDateTimeValue shape
// "YYYY-MM-DDTHH:MM" (seconds tolerated). Anything else is not a
// timestamp this module will vouch for.
const DATE_TIME_PATTERN = /^(\d{4})[-\/](\d{2})[-\/](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

export function sanitizeDisconnectDateTime(value) {
  if (typeof value !== 'string') return null;
  const match = DATE_TIME_PATTERN.exec(foldDigits(value.trim()));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // A real calendar date and a real clock time: 2026-02-30T99:99
  // and year 0000 are not timestamps this module will vouch for.
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return null;
  const [hh, mm, ss] = [match[4] ?? '00', match[5] ?? '00', match[6]];
  if (Number(hh) > 23 || Number(mm) > 59 || Number(ss ?? 0) > 59) return null;
  return `${match[1]}-${match[2]}-${match[3]}T${hh}:${mm}${ss ? `:${ss}` : ''}`;
}

/**
 * One history entry per archive event. An entry without a plausible
 * archive timestamp cannot be placed in time, so it is dropped — the
 * sanitizer never invents a date for it.
 */
export function sanitizeDisconnectHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const archivedAt = sanitizeDisconnectDateTime(raw.archivedAt);
  if (!archivedAt) return null;
  return {
    archivedAt,
    disconnectReason: sanitizeDisconnectReason(raw.disconnectReason),
    winBackEligible: raw.winBackEligible === true,
    disconnectNote: sanitizeDisconnectNote(raw.disconnectNote)
  };
}

export function sanitizeDisconnectHistory(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const entries = [];
  for (const entry of value) {
    const clean = sanitizeDisconnectHistoryEntry(entry);
    if (!clean) continue;
    // The identical archive event twice is one event (backup union
    // merges rely on this), and the cap keeps the NEWEST events:
    // sort by time first, never trust stored order.
    const key = JSON.stringify(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(clean);
  }
  entries.sort((a, b) => (a.archivedAt < b.archivedAt ? -1 : a.archivedAt > b.archivedAt ? 1 : 0));
  return entries.slice(-DISCONNECT_HISTORY_LIMIT);
}

/** The capture triple, sanitized — the shape archiveCustomer stamps. */
export function sanitizeDisconnectDetails(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    disconnectReason: sanitizeDisconnectReason(source.disconnectReason),
    winBackEligible: source.winBackEligible === true,
    disconnectNote: sanitizeDisconnectNote(source.disconnectNote)
  };
}

/**
 * Safe read of a customer's disconnect record: legacy records (archived
 * before SISP-108, or never archived) read as reason '' / not eligible /
 * empty history — absence is reported, never filled in.
 */
export function disconnectDetailsOf(customer) {
  const source = customer && typeof customer === 'object' ? customer : {};
  return {
    ...sanitizeDisconnectDetails(source),
    disconnectHistory: sanitizeDisconnectHistory(source.disconnectHistory),
    winBackOfferSentAt: sanitizeDisconnectDateTime(source.winBackOfferSentAt),
    hasRecordedReason: isValidDisconnectReason(source.disconnectReason)
  };
}

/**
 * The archive dialog's default for the win-back checkbox: a customer who
 * left for temporary travel is the natural win-back candidate, so that
 * reason pre-checks the box. It is only a DEFAULT — the owner can flip
 * the checkbox either way before confirming, and the stored value is
 * exactly what the owner left it as.
 */
export function defaultWinBackEligible(reason) {
  return reason === DISCONNECT_REASON_TEMPORARY_TRAVEL;
}

/** The free-reconnection offer text (the app's wording, via i18n). */
export function buildWinBackOfferText(customer, lang = null) {
  // One clean line: a newline/bidi forge in the stored name must
  // never inject a second line into the WhatsApp offer draft.
  const cleaned = cleanText(customer?.name);
  const name = cleaned && !['-', 'n/a', 'null', 'undefined', 'unknown', 'customer'].includes(cleaned.toLowerCase())
    ? cleaned
    : 'Customer';
  return t('winback_offer_msg', lang, { name });
}

function optedOut(customer) {
  return customer.deleted === true || customer.doNotContact === true ||
    customer.optOut === true || customer.optedOut === true;
}

function cleanPhone(value) {
  const raw = foldDigits(typeof value === 'number' && Number.isFinite(value) ? String(value) : typeof value === 'string' ? value : '');
  const plus = raw.trim().startsWith('+') ? '+' : '';
  return plus + raw.replace(/\D/g, '');
}

function usablePhone(phone) {
  const digits = phone.replace(/\D/g, '');
  // '0000' and friends are placeholders, not a number to message.
  return digits.length >= 7 && !/^(\d)\1+$/.test(digits);
}

/**
 * The Win-Back Queue, derived live: currently-archived customers the
 * owner marked eligible AND who carry a recorded reason. Restoring a
 * customer removes them automatically (they are no longer archived);
 * sending an offer only stamps winBackOfferSentAt — the customer stays
 * listed until they actually reconnect. Newest disconnect first.
 */
export function buildWinBackQueue(state, lang = null) {
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const seen = new Set();
  const rows = [];
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object' || customer.archived !== true) continue;
    // Deleted / do-not-contact / opted-out customers are never
    // queued for a WhatsApp offer, however eligible they once were.
    if (optedOut(customer)) continue;
    const id = idText(customer.id);
    if (!id) continue;
    const key = idKey(id);
    if (seen.has(key)) continue;
    seen.add(key);
    const details = disconnectDetailsOf(customer);
    if (!details.winBackEligible || !details.hasRecordedReason) continue;
    const phone = cleanPhone(customer.phone);
    const numberRaw = typeof customer.customerNumber === 'string'
      ? foldDigits(customer.customerNumber).trim()
      : customer.customerNumber;
    const customerNumber = numberRaw === '' || numberRaw === null || numberRaw === undefined
      ? null
      : Number.isFinite(Number(numberRaw)) ? Number(numberRaw) : null;
    rows.push({
      customerId: customer.id,
      customerNumber,
      customerName: cleanText(customer.name),
      phone,
      hasPhone: usablePhone(phone),
      mohalla: cleanText(customer.mohalla),
      disconnectReason: details.disconnectReason,
      reasonLabel: disconnectReasonLabel(details.disconnectReason, lang),
      disconnectNote: details.disconnectNote,
      archivedAt: sanitizeDisconnectDateTime(customer.archivedAt),
      winBackOfferSentAt: details.winBackOfferSentAt,
      offerText: buildWinBackOfferText(customer, lang)
    });
  }
  return rows.sort((a, b) =>
    String(b.archivedAt ?? '').localeCompare(String(a.archivedAt ?? '')) ||
    (a.customerNumber ?? Number.MAX_SAFE_INTEGER) - (b.customerNumber ?? Number.MAX_SAFE_INTEGER) ||
    a.customerName.localeCompare(b.customerName));
}

function referenceMonthKey(referenceDate) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime()) ? referenceDate : new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Disconnect analytics, derived live from the archived records: counts
 * per reason for all time and for the reference month (by archivedAt),
 * with reason-less legacy archives counted honestly as not recorded.
 * Nothing here is stored — call it fresh on every render.
 */
export function buildDisconnectAnalytics(state, referenceDate = new Date()) {
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const month = referenceMonthKey(referenceDate);
  const byReason = DISCONNECT_REASONS.map(reason => ({ reason, labelKey: DISCONNECT_REASON_LABEL_KEYS[reason], allTime: 0, thisMonth: 0 }));
  const byReasonIndex = new Map(byReason.map((row, index) => [row.reason, index]));
  let totalArchived = 0;
  let recordedCount = 0;
  let notRecordedAllTime = 0;
  let notRecordedThisMonth = 0;
  let winBackEligibleCount = 0;
  let winBackOfferedCount = 0;
  const seen = new Set();
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object' || customer.archived !== true) continue;
    // One archived customer once, however the id is spelled.
    const id = idText(customer.id);
    if (id) {
      const key = idKey(id);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    totalArchived++;
    const details = disconnectDetailsOf(customer);
    // Only a real archivedAt timestamp can place a disconnect in
    // the reference month: '2026-12-99' is not this month.
    const archivedAt = sanitizeDisconnectDateTime(customer.archivedAt);
    const isThisMonth = archivedAt !== null && archivedAt.slice(0, 7) === month;
    if (details.hasRecordedReason) {
      recordedCount++;
      const row = byReason[byReasonIndex.get(details.disconnectReason)];
      row.allTime++;
      if (isThisMonth) row.thisMonth++;
    } else {
      notRecordedAllTime++;
      if (isThisMonth) notRecordedThisMonth++;
    }
    if (details.winBackEligible && details.hasRecordedReason && !optedOut(customer)) {
      winBackEligibleCount++;
      if (details.winBackOfferSentAt) winBackOfferedCount++;
    }
  }
  return {
    month,
    totalArchived,
    recordedCount,
    notRecorded: { allTime: notRecordedAllTime, thisMonth: notRecordedThisMonth },
    winBackEligibleCount,
    winBackOfferedCount,
    byReason
  };
}
