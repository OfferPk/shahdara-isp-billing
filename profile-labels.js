import { t } from './nav-language.js';

const SERVICE_STATUS_LABELS = Object.freeze({
  active: 'prof_service_active',
  offline: 'prof_service_offline',
  // Plan 510: the never-chosen manual status is "Not chosen", not
  // "Not set" — "Not set" read as if the service itself were unset, when
  // it only means the operator never chose Active/Offline.
  'not-set': 'prof_service_not_chosen'
});

// Only a real archived flag archives: boolean true, or the stored
// string 'true'. A truthy string like 'false' (or a stray object)
// must never read as archived.
function foldFullwidth(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function cleanLabel(value) {
  if (typeof value !== 'string') return '';
  return foldFullwidth(value)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u0640\u00ad\u061c]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const PLACEHOLDER_KEYS = new Set(['', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'notset', 'notrecorded']);
function isArchivedFlag(value) {
  return value === true
    || (typeof value === 'string' && cleanLabel(value).toLowerCase() === 'true');
}

export function profileArchiveLabel(isArchived, archivedSinceLabel = '') {
  if (!isArchivedFlag(isArchived)) return t('prof_archive_active');
  // A whitespace-only or non-string since-label is no label at all:
  // never print "Archived since    " or "[object Object]".
  const cleanedSince = cleanLabel(archivedSinceLabel);
  const since = PLACEHOLDER_KEYS.has(cleanedSince.toLowerCase().replace(/[^a-z0-9]/g, '')) ? '' : cleanedSince;
  return since ? t('prof_archive_since', null, { date: since }) : t('prof_archive_archived');
}

export function manualServiceStatusBareLabel(serviceStatus) {
  // Stored variants (' Active ', 'OFFLINE', 'not_set') name the same
  // status; canonicalise before lookup so they do not read Not set.
  const canonical = cleanLabel(serviceStatus).toLowerCase()
    .replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '');
  const key = Object.hasOwn(SERVICE_STATUS_LABELS, canonical)
    ? SERVICE_STATUS_LABELS[canonical]
    : 'prof_not_set';
  return t(key);
}

export function manualServiceStatusLabel(serviceStatus) {
  return t('prof_service_status', null, { label: manualServiceStatusBareLabel(serviceStatus) });
}
