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
    .replace(/[\u034f\u061c\u0640\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\u3164\ufe00-\ufe0f\ufeff\uffa0]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function idText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'bigint') return value >= 0n ? String(value) : '';
  return cleanText(value);
}

// Identity key: case, Urdu digits, separators, and leading zeros in
// a number run do not make a second customer/review.
function idKey(value) {
  // Canonical key only (display shape never changes): bracketed,
    // plus-prefixed and dotted spellings ((7), +007, [C-008], c.8)
    // are the same customer as 7 / C-8.
  return foldDigits(idText(value))
    .toLowerCase()
    .replace(/^[\s#+([\{<]+/, '')
    .replace(/[\s)\]}>]+$/, '')
    .replace(/[\s\-_/.+()\[\]{}]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');
}

// Placeholder identity: '(n/a)', 'unknown', '#0' is never a customer.
function isPlaceholderId(value) {
  const key = cleanText(value).toLowerCase().replace(/^#+/, '')
    .replace(/^[\s(\[{<"'.,:;!?-]+|[\s)\]}>"'.,:;!?-]+$/g, '').trim();
  return ['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'customer'].includes(key)
    || /^-+$/.test(key) || /^0+$/.test(key) || isCompoundPlaceholder(key);
}
function isPlaceholderText(value) {
  const key = cleanText(value).toLowerCase()
    .replace(/^[\s(\[{<"'.,:;!?-]+|[\s)\]}>"'.,:;!?-]+$/g, '').trim();
  return ['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'customer'].includes(key)
    || /^-+$/.test(key) || isCompoundPlaceholder(key);
}
// Compound placeholders ('Unknown Customer', 'No name', 'Untitled',
// 'No note') are placeholders too — but only when EVERY word is a
// placeholder word, so 'Noor Ahmed' or 'Unknown Road Mohalla' (a
// real name/place) is never dropped.
const PLACEHOLDER_TOKENS = new Set(['unknown', 'no', 'not', 'none', 'untitled', 'n/a', 'na', 'null',
  'undefined', 'customer', 'person', 'name', 'place', 'ref', 'record', 'note', 'reason', 'recorded', 'mohalla']);
function isCompoundPlaceholder(key) {
  const tokens = key.split(/[\s\-_/]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => PLACEHOLDER_TOKENS.has(t));
}
// Gone variants (isDeleted / deletedAt / merged-into) are not live
// customers; a placeholder deletedAt or a negation keeps the row.
function isGoneRecord(raw) {
  if (boolSpelling(safeGet(raw, 'isDeleted')) || boolSpelling(safeGet(raw, 'deleted'))) return true;
  for (const key of ['deletedAt', 'mergedInto', 'merged-into', 'merged_into']) {
    const v = safeGet(raw, key);
    if (typeof v === 'string' && cleanText(v) && !isPlaceholderText(v)
        && !/^(not|no)\b/i.test(cleanText(v))) return true;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return true;
  }
  return false;
}

// Stored boolean spellings from backups/imports: 'true'/'yes'/'on'/1
// mean true; 'false'/'no'/'off'/0 and negations stay false.
function boolSpelling(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const key = cleanText(value).toLowerCase().replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ['true', 'yes', 'on', '1', 'archived', 'disconnected', 'eligible', 'opted out',
    'do not contact', 'deleted', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(key);
}
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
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
  if (isPlaceholderText(value)) return '';
  let note = cleanText(value).slice(0, DISCONNECT_NOTE_MAX_LENGTH);
  const last = note.charCodeAt(note.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) note = note.slice(0, -1);
  return note;
}

// Stored datetimes use core's localDateTimeValue shape
// "YYYY-MM-DDTHH:MM" (seconds tolerated). Anything else is not a
// timestamp this module will vouch for.
const DATE_TIME_PATTERN = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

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
  // Dot dates, fractional seconds and a real timezone offset read as
  // the same recorded wall clock; +99:99 is not a timestamp.
  if (match[7] && match[7] !== 'Z') {
    const digits = match[7].slice(1).replace(':', '');
    if (Number(digits.slice(0, 2)) > 14 || Number(digits.slice(2)) > 59) return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}T${hh}:${mm}${ss ? `:${ss}` : ''}`;
}

/**
 * One history entry per archive event. An entry without a plausible
 * archive timestamp cannot be placed in time, so it is dropped — the
 * sanitizer never invents a date for it.
 */
export function sanitizeDisconnectHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const archivedAt = sanitizeDisconnectDateTime(safeGet(raw, 'archivedAt'));
  if (!archivedAt) return null;
  return {
    archivedAt,
    disconnectReason: sanitizeDisconnectReason(safeGet(raw, 'disconnectReason')),
    winBackEligible: safeGet(raw, 'winBackEligible') === true,
    disconnectNote: sanitizeDisconnectNote(safeGet(raw, 'disconnectNote'))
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
    disconnectReason: sanitizeDisconnectReason(safeGet(source, 'disconnectReason')),
    winBackEligible: safeGet(source, 'winBackEligible') === true,
    disconnectNote: sanitizeDisconnectNote(safeGet(source, 'disconnectNote'))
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
    disconnectHistory: sanitizeDisconnectHistory(safeGet(source, 'disconnectHistory')),
    winBackOfferSentAt: sanitizeDisconnectDateTime(safeGet(source, 'winBackOfferSentAt')),
    hasRecordedReason: isValidDisconnectReason(safeGet(source, 'disconnectReason'))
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
  const cleaned = cleanText(safeGet(customer, 'name'));
  const name = cleaned && !isPlaceholderText(cleaned) ? cleaned : 'Customer';
  return t('winback_offer_msg', lang, { name });
}

function optedOut(customer) {
  if (isGoneRecord(customer)) return true;
  if (boolSpelling(safeGet(customer, 'deleted')) || boolSpelling(safeGet(customer, 'doNotContact')) ||
      boolSpelling(safeGet(customer, 'optOut')) || boolSpelling(safeGet(customer, 'optedOut'))) return true;
  const status = cleanText(safeGet(customer, 'status')).toLowerCase().replace(/[._-]+/g, ' ').trim();
  return status === 'deleted' || status === 'opted out' || status === 'do not contact';
}
function isArchivedCustomer(customer) {
  return boolSpelling(safeGet(customer, 'archived'));
}

function cleanPhone(value) {
  const raw = foldDigits(typeof value === 'number' && Number.isFinite(value) ? String(value)
    : typeof value === 'bigint' && value >= 0n ? String(value)
    : typeof value === 'string' ? value : '');
  const plus = raw.trim().startsWith('+') ? '+' : '';
  return plus + raw.replace(/\D/g, '');
}

function usablePhone(phone) {
  const digits = phone.replace(/\D/g, '');
  // '0000' and friends are placeholders, not a number to message:
  // all-same, sequential runs, and an all-zero subscriber part
  // (0300-0000000) never queue a WhatsApp offer.
  if (digits.length < 7 || digits.length > 15) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  if ('0123456789'.includes(digits) || '9876543210'.includes(digits)) return false;
  if (/0{7,}$/.test(digits)) return false;
  // Placeholder subscriber parts (all-same or repeating pair/triple
  // tails) are not a number to message either.
  const tail = digits.slice(-7);
  if (tail.length === 7) {
    if (/^(\d)\1+$/.test(tail)) return false;
    const pair = tail.slice(0, 2);
    if (pair[0] !== pair[1] && tail === pair + pair + pair + pair[0]) return false;
    const triple = tail.slice(0, 3);
    if (!/^(\d)\1+$/.test(triple) && tail === triple + triple + triple[0]) return false;
  }
  return true;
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
    if (!customer || typeof customer !== 'object' || Array.isArray(customer) || !isArchivedCustomer(customer)) continue;
    // Deleted / do-not-contact / opted-out customers are never
    // queued for a WhatsApp offer, however eligible they once were.
    if (optedOut(customer)) continue;
    let id;
    try { id = idText(customer.id); } catch { continue; }
    if (!id || isPlaceholderId(id)) continue;
    const key = idKey(id);
    if (seen.has(key)) continue;
    seen.add(key);
    let row;
    try {
      const details = disconnectDetailsOf(customer);
      if (!details.winBackEligible || !details.hasRecordedReason) continue;
      const phone = cleanPhone(customer.phone);
      // Strict customer number: hex/bool/fraction/negative is forged.
      const numberRaw = customer.customerNumber;
      let customerNumber = null;
      if (typeof numberRaw === 'number' && Number.isSafeInteger(numberRaw) && numberRaw > 0) customerNumber = numberRaw;
      else if (typeof numberRaw === 'bigint' && numberRaw > 0n
          && numberRaw <= BigInt(Number.MAX_SAFE_INTEGER)) customerNumber = Number(numberRaw);
      else if (typeof numberRaw === 'string') {
        // Bracket/plus/trailing-dot spellings ((7), +8, 10.) read as
        // the number; hex/fraction/negative stay forged (null).
        const m = /^[\s#+([\{<]*(\d+)[\s)\]}>.]*$/.exec(foldDigits(numberRaw).trim());
        if (m) {
          const n = Number(m[1]);
          if (Number.isSafeInteger(n) && n > 0) customerNumber = n;
        }
      }
      const name = cleanText(customer.name);
      const mohalla = cleanText(customer.mohalla);
      row = {
        customerId: typeof customer.id === 'bigint' ? String(customer.id) : customer.id,
        customerNumber,
        customerName: isPlaceholderText(name) ? '' : name,
        phone,
        hasPhone: usablePhone(phone),
        mohalla: isPlaceholderText(mohalla) ? '' : mohalla,
        disconnectReason: details.disconnectReason,
        reasonLabel: disconnectReasonLabel(details.disconnectReason, lang),
        disconnectNote: details.disconnectNote,
        archivedAt: sanitizeDisconnectDateTime(customer.archivedAt),
        winBackOfferSentAt: details.winBackOfferSentAt,
        offerText: buildWinBackOfferText(customer, lang)
      };
    } catch { continue; }
    rows.push(row);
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
    if (!customer || typeof customer !== 'object' || Array.isArray(customer) || !isArchivedCustomer(customer)) continue;
    // One archived customer once, however the id is spelled.
    let id;
    try { id = idText(customer.id); } catch { continue; }
    if (id && isPlaceholderId(id)) continue;
    if (id) {
      const key = idKey(id);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    let details;
    try { details = disconnectDetailsOf(customer); } catch { continue; }
    totalArchived++;
    // Only a real archivedAt timestamp can place a disconnect in
    // the reference month: '2026-12-99' is not this month.
    const archivedAt = sanitizeDisconnectDateTime(safeGet(customer, 'archivedAt'));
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
