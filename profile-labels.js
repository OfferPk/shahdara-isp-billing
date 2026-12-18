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
function isArchivedFlag(value) {
  return value === true
    || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
}

export function profileArchiveLabel(isArchived, archivedSinceLabel = '') {
  if (!isArchivedFlag(isArchived)) return t('prof_archive_active');
  // A whitespace-only or non-string since-label is no label at all:
  // never print "Archived since    " or "[object Object]".
  const since = typeof archivedSinceLabel === 'string' ? archivedSinceLabel.trim() : '';
  return since ? t('prof_archive_since', null, { date: since }) : t('prof_archive_archived');
}

export function manualServiceStatusBareLabel(serviceStatus) {
  // Stored variants (' Active ', 'OFFLINE', 'not_set') name the same
  // status; canonicalise before lookup so they do not read Not set.
  const canonical = typeof serviceStatus === 'string'
    ? serviceStatus.trim().toLowerCase().replace(/[\s_]+/g, '-')
    : '';
  const key = Object.hasOwn(SERVICE_STATUS_LABELS, canonical)
    ? SERVICE_STATUS_LABELS[canonical]
    : 'prof_not_set';
  return t(key);
}

export function manualServiceStatusLabel(serviceStatus) {
  return t('prof_service_status', null, { label: manualServiceStatusBareLabel(serviceStatus) });
}
