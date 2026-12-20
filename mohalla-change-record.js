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

const MOHALLA_CHANGE_PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'n/a', 'na', '-', '--', 'unknown', 'none', 'null', 'undefined']);

function foldMohallaChangeDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function cleanMohallaChangeText(value) {
  return typeof value === 'string'
    ? foldMohallaChangeDigits(value.normalize('NFKC').replace(/\u200B/g, ' ').replace(/[\u200D-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u0640]/g, '')).replace(/\s+/g, ' ').trim()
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
  return MOHALLA_CHANGE_PLACEHOLDERS.has(cleanMohallaChangeNameKey(value));
}

function cleanMohallaChangeKey(value) {
  const key = cleanMohallaChangeId(value).replace(/\s+/g, '').toLowerCase();
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}

function cleanMohallaChangeNameKey(value) {
  return cleanMohallaChangeText(value).replace(/[\u200C\u200D]/g, '').toLowerCase();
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
  const text = capMohallaChangeText(cleanMohallaChangeText(raw.text), MOHALLA_CHANGE_ANNOTATION_MAX_LENGTH);
  const date = cleanMohallaChangeText(raw.date);
  if (!text || isMohallaChangePlaceholder(text)) return null;
  if (!isStrictMohallaChangeDate(date)) return null;
  return { text, date };
  } catch { return null; }
}

export function normalizeMohallaChangeEntry(raw) {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanMohallaChangeId(raw.id);
  const customerId = cleanMohallaChangeId(raw.customerId);
  const oldMohalla = capMohallaChangeText(cleanMohallaChangeText(raw.oldMohalla), MOHALLA_CHANGE_MOHALLA_MAX_LENGTH);
  const newMohalla = capMohallaChangeText(cleanMohallaChangeText(raw.newMohalla), MOHALLA_CHANGE_MOHALLA_MAX_LENGTH);
  const changeDate = cleanMohallaChangeText(raw.changeDate);
  const recordedRaw = cleanMohallaChangeText(raw.recordedBy);
  const recordedBy = isMohallaChangePlaceholder(recordedRaw) ? '' : capMohallaChangeText(recordedRaw, MOHALLA_CHANGE_RECORDED_BY_MAX_LENGTH);
  if (!id || !customerId || isMohallaChangePlaceholder(id) || isMohallaChangePlaceholder(customerId)) return null;
  if (!oldMohalla || !newMohalla || isMohallaChangePlaceholder(oldMohalla) || isMohallaChangePlaceholder(newMohalla)) return null;
  if (cleanMohallaChangeNameKey(oldMohalla) === cleanMohallaChangeNameKey(newMohalla)) return null;
  if (!isStrictMohallaChangeDate(changeDate)) return null;
  const annotations = [];
  if (Array.isArray(raw.annotations)) {
    const seenNotes = new Set();
    for (const rawNote of raw.annotations) {
      const note = normalizeMohallaChangeAnnotation(rawNote);
      if (!note) continue;
      const noteKey = note.text.toLowerCase() + '|' + note.date;
      if (seenNotes.has(noteKey)) continue;
      seenNotes.add(noteKey);
      annotations.push(note);
    }
  }
  return { id, customerId, oldMohalla, newMohalla, changeDate, recordedBy, annotations };
  } catch { return null; }
}

export function normalizeMohallaChangeList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of list) {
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
    existing.text.toLowerCase() === note.text.toLowerCase() && existing.date === note.date)) return list;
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
      const labelValue = cleanMohallaChangeText(labels[labelKey]);
      if (labelValue) text[labelKey] = labelValue;
    }
  }
  const changes = mohallaChangesForCustomer(entries, customer.id);
  const current = currentMohallaForCustomer(entries, customer.id);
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
