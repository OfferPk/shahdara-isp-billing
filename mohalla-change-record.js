// Mohalla change record (Plan 374): one mohalla-change entry per
// move (old mohalla, new mohalla, change date, who recorded it), kept
// as a record on the profile. The current mohalla is always the
// latest entry. A change entry is never edited, only annotated.
// Recording a change never changes any bill, payment, or dues by
// itself; it is a record only, not the move-house transfer and not
// the billing address note, which it sits beside.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const MOHALLA_CHANGE_STORE_KEY = 'shahdara_mcr_changes_v1';
export const MOHALLA_CHANGE_MOHALLA_MAX_LENGTH = 60;
export const MOHALLA_CHANGE_RECORDED_BY_MAX_LENGTH = 60;
export const MOHALLA_CHANGE_ANNOTATION_MAX_LENGTH = 200;

const MOHALLA_CHANGE_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const MOHALLA_CHANGE_PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'n/a', 'na', '-', '--', 'unknown', 'none', 'null', 'undefined', '.', 'not recorded', 'not recorded yet', 'not yet recorded', 'to be confirmed', 'yet to be confirmed', 'pending verification', 'awaiting confirmation', 'not available', 'not applicable', 'not provided', 'not entered', 'not known', 'not given', 'no data', 'no record', 'tbc', 'tbd', 'pending']);

function foldMohallaChangeDigits(value) {
  const blocks = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xED0, 0x1040, 0x17E0, 0x1810, 0xFF10];
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u0ED0-\u0ED9\u1040-\u1049\u17E0-\u17E9\u1810-\u1819\uFF10-\uFF19]/g,
    (ch) => String(ch.charCodeAt(0) - blocks.find(start => ch.charCodeAt(0) >= start && ch.charCodeAt(0) <= start + 9)));
}

function cleanMohallaChangeText(value) {
  return typeof value === 'string'
    ? foldMohallaChangeDigits(value.normalize('NFKC').replace(/\u200B/g, ' ').replace(/[\u200D-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u0640\u034F\uFE0F\u061D\u180E\u2065]/g, '')).replace(/\s+/g, ' ').trim()
    : '';
}

function cleanMohallaChangeId(value) {
  if (typeof value === 'number' && Number.isInteger(value)) value = String(value);
  return cleanMohallaChangeText(value);
}

function capMohallaChangeText(value, max) {
  return [...value].slice(0, max).join('');
}

function isMohallaChangePlaceholder(value) {
  if (typeof value === 'number') return false;
  return MOHALLA_CHANGE_PLACEHOLDERS.has(mohallaChangePlaceholderKey(value));
}
function mohallaChangePlaceholderKey(value) {
  return cleanMohallaChangeText(value).replace(/[\u0640\u00AD\u200C\u200D]/g, '').toLowerCase()
    .replace(/^[\s\[\](){}<>*_\-.!?:;'"‘’“”]+/, '').replace(/[\s\[\](){}<>*_\-.!?:;'"‘’“”]+$/, '').trim();
}
function mohallaChangeUnwrapText(value) {
  let out = value;
  for (let i = 0; i < 2; i++) {
    const match = /^\[(.+)\]$|^\((.+)\)$/.exec(out);
    if (!match) break;
    out = (match[1] ?? match[2]).trim();
  }
  return out;
}
function mohallaChangeNameKey(value) {
  return mohallaChangeUnwrapText(cleanMohallaChangeText(value)).normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u200C\u200D]/g, '').toLowerCase().replace(/^[\s\[\](){}<>*_\-.!?:;]+/, '')
    .replace(/[\s\[\](){}<>*_\-.!?:;]+$/, '').replace(/\s+/g, ' ').trim();
}
function mohallaChangeCanonicalDate(value) {
  let text = foldMohallaChangeDigits(cleanMohallaChangeText(value));
  text = mohallaChangeUnwrapText(text).replace(/[\u2212\u2010-\u2015]/g, '-').replace(/\s*-\s*/g, '-');
  text = text.replace(/T.*$/, '').replace(/\s+\d{2}:\d{2}(:\d{2})?$/, '');
  return text;
}
function mohallaChangeIsGone(raw) {
  try {
    for (const key of ['isDeleted', 'deleted', 'isArchived', 'archived', 'is_deleted', 'is_archived']) {
      const flag = raw[key];
      if (flag === true || flag === 1 || (typeof flag === 'string' && ['true', 'yes'].includes(mohallaChangePlaceholderKey(flag)))) return true;
    }
    for (const key of ['deletedAt', 'archivedAt', 'deleted_at', 'archived_at']) {
      const when = raw[key];
      if (when && !isMohallaChangePlaceholder(when)) return true;
    }
    for (const key of ['status', 'state', 'lifecycle']) {
      if (['deleted', 'archived', 'removed', 'gone', 'trashed'].includes(mohallaChangePlaceholderKey(raw[key]))) return true;
    }
  } catch { return true; }
  return false;
}
function mohallaChangePick(raw, ...keys) {
  for (const key of keys) if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') return raw[key];
  return undefined;
}
function mohallaChangeBadId(value) {
  const key = cleanMohallaChangeKey(value);
  return !key || key === '0' || /^-\d+$/.test(key) || isMohallaChangePlaceholder(value);
}
function mohallaChangeFormulaLeading(value) { return /^[=+@]/.test(value); }


function cleanMohallaChangeKey(value) {
  const key = cleanMohallaChangeId(value).replace(/\s+/g, '').toLowerCase()
    .replace(/^#+/, '').replace(/,/g, '').replace(/\.0+$/, '');
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}

function cleanMohallaChangeNameKey(value) {
  return mohallaChangeNameKey(value);
}

function isMohallaChangeLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictMohallaChangeDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldMohallaChangeDigits(cleanMohallaChangeText(value)));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = MOHALLA_CHANGE_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isMohallaChangeLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeMohallaChangeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function normalizeMohallaChangeAnnotation(raw) {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (mohallaChangeIsGone(raw)) return null;
  const textRaw = cleanMohallaChangeText(mohallaChangePick(raw, 'text', 'note', 'annotation'));
  const text = capMohallaChangeText(mohallaChangeUnwrapText(textRaw), MOHALLA_CHANGE_ANNOTATION_MAX_LENGTH);
  const date = mohallaChangeCanonicalDate(mohallaChangePick(raw, 'date', 'notedDate', 'noted_date'));
  if (!text || isMohallaChangePlaceholder(textRaw) || mohallaChangeFormulaLeading(text)) return null;
  if (!isStrictMohallaChangeDate(date)) return null;
  return { text, date };
  } catch { return null; }
}

export function normalizeMohallaChangeEntry(raw) {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (mohallaChangeIsGone(raw)) return null;
  const id = cleanMohallaChangeId(raw.id);
  const customerRaw = mohallaChangePick(raw, 'customerId', 'customer_id', 'customerID');
  const customerId = cleanMohallaChangeId(customerRaw);
  const oldRaw = cleanMohallaChangeText(mohallaChangePick(raw, 'oldMohalla', 'old_mohalla'));
  const newRaw = cleanMohallaChangeText(mohallaChangePick(raw, 'newMohalla', 'new_mohalla'));
  const oldMohalla = capMohallaChangeText(mohallaChangeUnwrapText(oldRaw), MOHALLA_CHANGE_MOHALLA_MAX_LENGTH);
  const newMohalla = capMohallaChangeText(mohallaChangeUnwrapText(newRaw), MOHALLA_CHANGE_MOHALLA_MAX_LENGTH);
  const changeDate = mohallaChangeCanonicalDate(mohallaChangePick(raw, 'changeDate', 'change_date'));
  const recordedRaw = cleanMohallaChangeText(mohallaChangePick(raw, 'recordedBy', 'recorded_by'));
  const recordedBy = isMohallaChangePlaceholder(recordedRaw) ? '' : capMohallaChangeText(mohallaChangeUnwrapText(recordedRaw), MOHALLA_CHANGE_RECORDED_BY_MAX_LENGTH);
  if (!id || !customerId || mohallaChangeBadId(raw.id) || mohallaChangeBadId(customerRaw) || mohallaChangeBadId(customerId)) return null;
  if (!oldMohalla || !newMohalla || isMohallaChangePlaceholder(oldRaw) || isMohallaChangePlaceholder(newRaw)) return null;
  if (mohallaChangeFormulaLeading(oldMohalla) || mohallaChangeFormulaLeading(newMohalla)) return null;
  if (cleanMohallaChangeNameKey(oldMohalla) === cleanMohallaChangeNameKey(newMohalla)) return null;
  if (!isStrictMohallaChangeDate(changeDate)) return null;
  const annotations = [];
  const rawAnnotations = Array.isArray(raw.annotations) ? raw.annotations
    : (raw.annotations && typeof raw.annotations === 'object' ? [raw.annotations] : []);
  if (rawAnnotations.length) {
    const seenNotes = new Set();
    for (let noteIndex = 0; noteIndex < rawAnnotations.length; noteIndex++) {
      let rawNote;
      try { rawNote = rawAnnotations[noteIndex]; } catch { continue; }
      const note = normalizeMohallaChangeAnnotation(rawNote);
      if (!note) continue;
      const noteKey = cleanMohallaChangeNameKey(note.text) + '|' + note.date;
      if (seenNotes.has(noteKey)) continue;
      seenNotes.add(noteKey);
      annotations.push(note);
    }
  }
  return { id, customerId, oldMohalla, newMohalla, changeDate, recordedBy, annotations };
  } catch { return null; }
}

export function normalizeMohallaChangeList(list) {
  if (!Array.isArray(list)) list = (list && typeof list === 'object') ? [list] : [];
  const seenIds = new Set();
  const out = [];
  for (let index = 0; index < list.length; index++) {
    let raw;
    try { raw = list[index]; } catch { continue; }
    const entry = normalizeMohallaChangeEntry(raw);
    if (!entry) continue;
    const idKey = cleanMohallaChangeKey(entry.id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    out.push(entry);
  }
  return out;
}

export function recordMohallaChangeEntry(list, entry) {
  const normalized = normalizeMohallaChangeList(list);
  const fresh = normalizeMohallaChangeEntry(entry);
  if (!fresh) return normalized;
  if (normalized.some(existing => cleanMohallaChangeKey(existing.id) === cleanMohallaChangeKey(fresh.id))) return normalized;
  if (normalized.some(existing => cleanMohallaChangeKey(existing.customerId) === cleanMohallaChangeKey(fresh.customerId)
    && cleanMohallaChangeNameKey(existing.oldMohalla) === cleanMohallaChangeNameKey(fresh.oldMohalla)
    && cleanMohallaChangeNameKey(existing.newMohalla) === cleanMohallaChangeNameKey(fresh.newMohalla)
    && existing.changeDate === fresh.changeDate)) return normalized;
  return [...normalized, fresh];
}

/**
 * Add a note to a mohalla-change entry. The entry itself is never
 * edited: only an annotation is appended, and the old mohalla, new
 * mohalla, change date and recorded-by stay exactly as recorded.
 * Returns the very list passed in when nothing changes, so a caller
 * can tell a refused note from an added one by reference.
 */
export function annotateMohallaChangeEntry(list, id, text, date) {
  const note = normalizeMohallaChangeAnnotation({ text, date });
  if (!note) return list;
  const normalized = normalizeMohallaChangeList(list);
  const idKey = cleanMohallaChangeKey(id);
  const target = normalized.find(entry => cleanMohallaChangeKey(entry.id) === idKey);
  if (target && target.annotations.some(existing =>
    cleanMohallaChangeNameKey(existing.text) === cleanMohallaChangeNameKey(note.text) && existing.date === note.date)) return list;
  let changed = false;
  const out = normalized.map(entry => {
    if (cleanMohallaChangeKey(entry.id) !== idKey) return entry;
    changed = true;
    return { ...entry, annotations: [...entry.annotations, note] };
  });
  return changed ? out : list;
}

function compareMohallaChangeEntries(a, b) {
  if (a.changeDate !== b.changeDate) return a.changeDate < b.changeDate ? 1 : -1;
  return cleanMohallaChangeKey(a.id).localeCompare(cleanMohallaChangeKey(b.id));
}

export function mohallaChangesForCustomer(list, customerId) {
  const key = cleanMohallaChangeKey(customerId);
  if (!key) return [];
  return normalizeMohallaChangeList(list)
    .filter(entry => cleanMohallaChangeKey(entry.customerId) === key)
    .sort(compareMohallaChangeEntries);
}

/**
 * The current mohalla is always the latest entry: the new mohalla of
 * the newest change. Empty when no change is recorded — the mohalla
 * on the profile is then the current one.
 */
export function currentMohallaForCustomer(list, customerId) {
  const changes = mohallaChangesForCustomer(list, customerId);
  if (!changes.length) return '';
  return changes[0].newMohalla;
}

export function mohallaChangeRowText(rawEntry) {
  const entry = normalizeMohallaChangeEntry(rawEntry);
  if (!entry) return '';
  const recorded = entry.recordedBy;
  const base = `${entry.newMohalla} — changed ${entry.changeDate} — from ${entry.oldMohalla}`;
  return recorded ? `${base} — recorded by ${recorded}` : base;
}

export function mohallaChangeSummaryText(entries) {
  const list = normalizeMohallaChangeList(entries);
  if (list.length === 0) return 'No mohalla change recorded yet.';
  if (list.length === 1) return '1 mohalla change recorded.';
  return `${list.length} mohalla changes recorded.`;
}

const MOHALLA_CHANGE_DEFAULT_LABELS = {
  heading: 'Mohalla change record',
  intro: 'When a customer moves from one mohalla to another, the move is kept here with the date, so every customer sits on exactly one mohalla\u2019s list. Recording a change never changes any bill, payment, or dues.',
  oldMohalla: 'Old mohalla',
  newMohalla: 'New mohalla',
  date: 'Change date',
  recordedBy: 'Recorded by',
  recordedByPlaceholder: 'e.g. Saad',
  save: 'Record mohalla change',
  addNote: 'Add note',
  annotatePlaceholder: 'e.g. customer confirmed the move',
  current: 'Current mohalla',
  none: 'No mohalla change recorded yet.',
  noChangeCurrent: 'No mohalla change recorded yet \u2014 the mohalla on the profile is the current one.',
};

export function mohallaChangeRecordSectionHtml(customer, entries, labels = {}) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return '';
  const text = { ...MOHALLA_CHANGE_DEFAULT_LABELS };
  if (labels && typeof labels === 'object' && !Array.isArray(labels)) {
    for (const labelKey of Object.keys(MOHALLA_CHANGE_DEFAULT_LABELS)) {
      let labelValue = '';
      try { labelValue = cleanMohallaChangeText(labels[labelKey]); } catch { labelValue = ''; }
      if (labelValue) text[labelKey] = labelValue;
    }
  }
  let customerKeyValue;
  try { customerKeyValue = mohallaChangePick(customer, 'id', 'customerId', 'customer_id', 'customerID'); } catch { return ''; }
  const changes = mohallaChangesForCustomer(entries, customerKeyValue);
  const current = currentMohallaForCustomer(entries, customerKeyValue);
  const currentLine = changes.length
    ? `<p class="mcr-current">${escapeMohallaChangeHtml(text.current)}: ${escapeMohallaChangeHtml(current)} \u2014 from the latest change on ${escapeMohallaChangeHtml(changes[0].changeDate)}.</p>`
    : `<p class="mcr-current">${escapeMohallaChangeHtml(text.noChangeCurrent)}</p>`;
  const listHtml = changes.length
    ? `<ul class="mcr-list">${changes.map(entry => {
      const annotationsHtml = entry.annotations.length
        ? `<ul class="mcr-annotations">${entry.annotations.map(note => `<li>${escapeMohallaChangeHtml(note.text)}<span class="mcr-annotation-date">noted ${escapeMohallaChangeHtml(note.date)}</span></li>`).join('')}</ul>`
        : '';
      return `<li><span class="mcr-change">${escapeMohallaChangeHtml(mohallaChangeRowText(entry))}</span>${annotationsHtml}<form class="mcr-annotate" data-mohalla-change-annotate="${escapeMohallaChangeHtml(entry.id)}"><label>Add a note to this change<span class="required-star" aria-hidden="true">*</span> <input type="text" maxlength="200" placeholder="${escapeMohallaChangeHtml(text.annotatePlaceholder)}" required></label><label>${escapeMohallaChangeHtml(text.date)}<span class="required-star" aria-hidden="true">*</span> <input type="date" class="mcr-annotate-date" required></label><button type="submit" class="secondary-button">${escapeMohallaChangeHtml(text.addNote)}</button></form></li>`;
    }).join('')}</ul>`
    : `<p class="mcr-none">${escapeMohallaChangeHtml(text.none)}</p>`;
  const formHtml = `<form class="mcr-form" id="mcrForm"><label for="mcrOldMohalla">${escapeMohallaChangeHtml(text.oldMohalla)}<span class="required-star" aria-hidden="true">*</span> <input id="mcrOldMohalla" type="text" maxlength="60" required></label><label for="mcrNewMohalla">${escapeMohallaChangeHtml(text.newMohalla)}<span class="required-star" aria-hidden="true">*</span> <input id="mcrNewMohalla" type="text" maxlength="60" required></label><label for="mcrDate">${escapeMohallaChangeHtml(text.date)}<span class="required-star" aria-hidden="true">*</span> <input id="mcrDate" type="date" required></label><label for="mcrRecordedBy">${escapeMohallaChangeHtml(text.recordedBy)}<input id="mcrRecordedBy" type="text" maxlength="60" placeholder="${escapeMohallaChangeHtml(text.recordedByPlaceholder)}"></label><button type="submit" class="primary-button" id="mcrSaveBtn">${escapeMohallaChangeHtml(text.save)}</button></form>`;
  return `<section class="profile-custody-section profile-mohalla-change-record" aria-label="Mohalla change record"><h4>${escapeMohallaChangeHtml(text.heading)}</h4><p>${escapeMohallaChangeHtml(text.intro)}</p>${currentLine}<p class="mcr-summary">${escapeMohallaChangeHtml(mohallaChangeSummaryText(changes))}</p>${listHtml}${formHtml}</section>`;
}
