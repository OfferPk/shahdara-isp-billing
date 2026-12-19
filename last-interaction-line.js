// Customer profile last-interaction line (Plan 371): one line on the
// profile naming the most recent of the last payment, the last visit,
// and the last sent message, with its date, composed from existing
// records only. It is a display line only: it creates no history
// list and no timeline, and it never changes any bill, payment,
// visit, or customer record by itself. A customer with no
// interaction yet shows the "no interaction recorded" line.
//
// The three dates are supplied by the caller from the records the
// profile already uses: the last payment from the balance reply,
// the last visit from the field visit log, and the last sent message
// from the sent-draft records. Only strict YYYY-MM-DD dates count;
// a date that is not strict is ignored, never treated as the latest.
// On the same date, a payment outranks a visit, and a visit
// outranks a message, because money moving is the strongest sign
// the customer was reached that day.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const LAST_INTERACTION_TYPES = ['payment', 'visit', 'message'];

const LAST_INTERACTION_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function cleanLastInteractionText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

const LAST_INTERACTION_PLACEHOLDERS = new Set(['-', '--', 'n/a', 'na', 'n.a.', 'unknown', 'not set', 'not-set', 'none', 'null', 'undefined', 'tbd', '?']);
function isLastInteractionPlaceholder(value) {
  return LAST_INTERACTION_PLACEHOLDERS.has(value.trim().toLowerCase());
}
function foldLastInteractionDigits(value) {
  return value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function cleanLastInteractionKey(value) {
  // A numeric id and its string spelling are the same customer;
  // a placeholder id matches nobody, so strangers never share a line.
  const text = typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : cleanLastInteractionText(value);
  if (!text || isLastInteractionPlaceholder(text)) return '';
  return text.toLowerCase();
}

function canonicalLastInteractionDate(value) {
  if (typeof value !== 'string') return null;
  const folded = foldLastInteractionDigits(value.trim());
  return isStrictLastInteractionDate(folded) ? folded : null;
}

function isLastInteractionLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware).
 * Urdu/Arabic digits fold to ASCII first; year 0000 is not a real date. */
export function isStrictLastInteractionDate(value) {
  if (typeof value !== 'string' || value !== value.trim()) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldLastInteractionDigits(value));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = LAST_INTERACTION_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLastInteractionLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeLastInteractionHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * Latest strict visit date for one customer, from the field visit
 * log rows supplied by the caller (each row carries `date` and
 * `customerId`). Customer match is case-insensitive. Returns the
 * date string, or null when the customer has no strictly dated visit.
 */
export function latestVisitDateForCustomer(visits, customerId) {
  const key = cleanLastInteractionKey(customerId);
  if (!key || !Array.isArray(visits)) return null;
  let latest = null;
  for (const visit of visits) {
    if (!visit || typeof visit !== 'object') continue;
    if (cleanLastInteractionKey(visit.customerId) !== key) continue;
    const date = canonicalLastInteractionDate(visit.date);
    if (!date) continue;
    if (latest === null || date > latest) latest = date;
  }
  return latest;
}

/**
 * Latest strict sent-message date for one customer, from the
 * normalized sent-draft rows supplied by the caller (each row
 * carries `sentDate` and `customerId`). Customer match is
 * case-insensitive. Returns the date string, or null when the
 * customer has no strictly dated sent message.
 */
export function latestMessageDateForCustomer(entries, customerId) {
  const key = cleanLastInteractionKey(customerId);
  if (!key || !Array.isArray(entries)) return null;
  let latest = null;
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    if (cleanLastInteractionKey(entry.customerId) !== key) continue;
    // A row explicitly marked unsent is not a sent message, however
    // recent its date; a missing flag keeps the old behaviour.
    if (entry.sent === false || entry.sent === 0
      || (typeof entry.sent === 'string'
        && ['false', 'no', '0', 'not sent', 'unsent'].includes(entry.sent.trim().toLowerCase()))) continue;
    const date = canonicalLastInteractionDate(entry.sentDate);
    if (!date) continue;
    if (latest === null || date > latest) latest = date;
  }
  return latest;
}

/**
 * The most recent interaction from the three caller-supplied dates.
 * Returns `{ type, date }`, or null when no date is a strict date.
 * Ties are broken payment first, then visit, then message.
 */
export function lastInteractionFor(dates) {
  if (!dates || typeof dates !== 'object') return null;
  const candidates = [
    { type: 'payment', date: canonicalLastInteractionDate(dates.paymentDate) },
    { type: 'visit', date: canonicalLastInteractionDate(dates.visitDate) },
    { type: 'message', date: canonicalLastInteractionDate(dates.messageDate) },
  ];
  let best = null;
  for (const candidate of candidates) {
    if (!candidate.date) continue;
    if (best === null || candidate.date > best.date) best = candidate;
  }
  return best ? { type: best.type, date: best.date } : null;
}

const LAST_INTERACTION_DEFAULT_TEXTS = {
  heading: 'Last interaction',
  payment: 'Last payment',
  visit: 'Last visit',
  message: 'Last message',
  none: 'No interaction recorded',
};

/**
 * One line on the profile: the latest interaction type and its date,
 * or the "no interaction recorded" line when there is none. Labels
 * come from the caller; plain defaults apply when a label is missing.
 * All text is escaped.
 */
export function lastInteractionLineHtml(latest, texts) {
  // Damaged labels (missing, blank, placeholder, non-text) fall back
  // to the plain defaults instead of rendering blank or object text.
  const supplied = texts && typeof texts === 'object' && !Array.isArray(texts) ? texts : {};
  const labels = {};
  for (const key of Object.keys(LAST_INTERACTION_DEFAULT_TEXTS)) {
    const value = cleanLastInteractionText(supplied[key]);
    labels[key] = value && !isLastInteractionPlaceholder(value)
      ? value
      : LAST_INTERACTION_DEFAULT_TEXTS[key];
  }
  const heading = escapeLastInteractionHtml(labels.heading);
  const date = latest && typeof latest === 'object'
    ? canonicalLastInteractionDate(latest.date)
    : null;
  // The type folds case/space; an unknown type is no interaction,
  // never silently shown as a message.
  const type = latest && typeof latest === 'object'
    ? cleanLastInteractionText(latest.type).toLowerCase()
    : '';
  if (!date || !LAST_INTERACTION_TYPES.includes(type)) {
    return `<section class="profile-last-interaction" aria-label="${heading}"><h4>${heading}</h4><p class="lil-line lil-none">${escapeLastInteractionHtml(labels.none)}</p></section>`;
  }
  return `<section class="profile-last-interaction" aria-label="${heading}"><h4>${heading}</h4><p class="lil-line">${escapeLastInteractionHtml(labels[type])}: <strong>${escapeLastInteractionHtml(date)}</strong></p></section>`;
}
