import { t } from './nav-language.js';

const SERVICE_STATUS_LABELS = Object.freeze({
  active: 'prof_service_active',
  offline: 'prof_service_offline',
  // Plan 510: the never-chosen manual status is "Not chosen", not
  // "Not set" — "Not set" read as if the service itself were unset, when
  // it only means the operator never chose Active/Offline.
  'not-set': 'prof_service_not_chosen'
});

// Batch30 Customers: ONE archived reader, the core.js
// isArchivedCustomer rule verbatim (true / 1 / 'true' / '1' /
// 'yes'), so the profile badge, the roster partition, the CSV
// and the payment guard can never disagree. A truthy string
// like 'false' / 'no' / '0' (or a stray object) is a live
// customer, never archived.
function foldFullwidth(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function cleanLabel(value) {
  if (typeof value !== 'string') return '';
  return foldFullwidth(value)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u0640\u00ad\u061c\u180e\u034f\ufe00-\ufe0f]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const PLACEHOLDER_KEYS = new Set(['', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'notset', 'notrecorded', 'notchosen']);
// A compound placeholder ('Unknown / N/A', 'TBD - none') is still no
// value; a real compound ('2026-01-02 / checked') is kept whole.
function isCompoundPlaceholder(cleaned) {
  const folded = cleaned.toLowerCase()
    .replace(/\bn\s*\/\s*a\b/g, 'na')
    .replace(/\bnot[\s-]+(set|recorded|chosen)\b/g, 'not$1');
  const tokens = folded.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length === 0) return cleaned.trim() !== '' && !/[\p{L}\p{N}]/u.test(cleaned);
  return PLACEHOLDER_KEYS.has(tokens.join(''))
    || tokens.every((token) => PLACEHOLDER_KEYS.has(token));
}
const LABEL_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// A dot/slash/Urdu-digit since-date prints canonical ISO; an
// impossible date keeps its written form, never a guessed one.
function canonicalSinceDate(cleaned) {
  const folded = cleaned.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
  const match = /^(\d{4})([-/.])(\d{2})\2(\d{2})$/.exec(folded);
  if (!match) return cleaned;
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return cleaned;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDay = month === 2 && leap ? 29 : LABEL_DAYS_IN_MONTH[month - 1];
  if (day > maxDay) return cleaned;
  return `${match[1]}-${match[3]}-${match[4]}`;
}
export function isArchivedFlag(value) {
  // cleanLabel keeps the profile's older fullwidth / zero-width
  // folding ('ｔｒｕｅ' still archives here); the word set itself
  // is exactly core's.
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1', 'yes'].includes(cleanLabel(value).toLowerCase()));
}

export function profileArchiveLabel(isArchived, archivedSinceLabel = '') {
  if (!isArchivedFlag(isArchived)) return t('prof_archive_active');
  // A whitespace-only or non-string since-label is no label at all:
  // never print "Archived since    " or "[object Object]".
  const cleanedSince = cleanLabel(archivedSinceLabel);
  const since = isCompoundPlaceholder(cleanedSince) ? '' : canonicalSinceDate(cleanedSince);
  return since ? t('prof_archive_since', null, { date: since }) : t('prof_archive_archived');
}

/**
 * Batch30 Customers: the ONE canonical service-status reader,
 * shared by the profile label, the customer card, the roster
 * table and the CSV — stored variants (' Active ', 'OFFLINE',
 * 'not_set') name the same status everywhere, so a customer the
 * profile calls Active never reads Not set on the card. Returns
 * 'active' / 'offline' / 'not-set', or null for a truly unknown
 * word ('online' is not a synonym anyone stored on purpose).
 * A placeholder status was never chosen, and the label's own
 * words ('Not chosen', 'notset') name that same never-chosen
 * state.
 */
export function canonicalServiceStatus(serviceStatus) {
  const cleaned = cleanLabel(serviceStatus);
  let canonical = cleaned.toLowerCase()
    .replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '');
  if (isCompoundPlaceholder(cleaned)
    || ['not-chosen', 'notset', 'never-chosen'].includes(canonical)) canonical = 'not-set';
  return Object.hasOwn(SERVICE_STATUS_LABELS, canonical) ? canonical : null;
}

export function manualServiceStatusBareLabel(serviceStatus) {
  const canonical = canonicalServiceStatus(serviceStatus);
  return t(canonical ? SERVICE_STATUS_LABELS[canonical] : 'prof_not_set');
}

export function manualServiceStatusLabel(serviceStatus) {
  return t('prof_service_status', null, { label: manualServiceStatusBareLabel(serviceStatus) });
}
