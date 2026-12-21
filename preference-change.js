// Plan 266 (Plan 203-350) — Customer preference change log.
//
// Contact and language preferences are recorded, but changes to
// them leave no history, so nobody can tell when a preference
// changed or what it was before. This module adds only the missing
// piece: one change entry per preference change — customer, the
// preference changed, the old value, the new value, the date, and
// the operator who recorded it — plus dated follow-up notes.
//
// What this module is NOT, stated plainly:
//   - It is not the contact preferences record. That record holds
//     the current choices per customer (channel, language,
//     opt-out) — it is neither read nor rewritten here. This
//     module logs changes only; it never sets a preference.
//   - It is not the language preference per draft type. That
//     record holds one written form per customer per draft type —
//     it is neither read nor rewritten here. A change to it is
//     logged here as a change entry, and nothing more.
//   - It never changes any bill, payment, or other customer
//     record. Logging a change never alters any of those, and
//     this module holds no bill, payment, or customer field
//     beyond the customer name and the two values on the entry
//     itself, so there is nothing here that could rewrite one.
//   - A change entry is never edited, only followed by a later
//     entry. There is no edit function: only record, annotate,
//     and remove. A dated follow-up never rewrites the customer,
//     the preference changed, the old value, the new value, the
//     date, the operator, or the note.
//   - A customer page lists preference changes newest first,
//     each naming the old and the new value, so the owner can
//     show exactly when a preference changed instead of arguing.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A record with no id, no customer, no preference changed,
//     no old value, no new value, no strict date, or no operator
//     is refused outright. Unknown fields are dropped, so a
//     record can never grow a bill, payment, or customer field.
//   - A duplicate id is never rewritten.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const PLACEHOLDERS = new Set(['', '-', '--', '—', '–', 'n/a', 'na', 'n.a.', 'none', 'null', 'undefined', 'not set', 'not-set', 'unknown', 'tbd', 'false', 'نامعلوم', '.', 'not recorded', 'not recorded yet', 'not yet recorded', 'to be confirmed', 'yet to be confirmed', 'pending verification', 'awaiting confirmation', 'not available', 'not applicable', 'not provided', 'not entered', 'not known', 'not given', 'no data', 'no record', 'tbc', 'pending']);

function text(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF\u00AD\u061C\u0640\u2060\u034F\uFE0F\u061D\u180E\u2065]/g, '')
    .replace(/\u200B/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return text(value).replace(/\s+/g, '');
}

function idKey(value) {
  const key = foldDigits(idText(value)).toLowerCase()
    .replace(/^#+/, '').replace(/,/g, '').replace(/\.0+$/, '');
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}

function isPlaceholder(value) {
  if (typeof value === 'number') return false;
  return PLACEHOLDERS.has(placeholderKey(value));
}

function foldDigits(value) {
  const blocks = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xED0, 0x1040, 0x17E0, 0x1810, 0xFF10];
  return text(value).replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u0ED0-\u0ED9\u1040-\u1049\u17E0-\u17E9\u1810-\u1819\uFF10-\uFF19]/g,
    ch => String(ch.charCodeAt(0) - blocks.find(start => ch.charCodeAt(0) >= start && ch.charCodeAt(0) <= start + 9)));
}
function unwrapText(value) {
  let out = value;
  for (let i = 0; i < 2; i++) {
    const match = /^\[(.+)\]$|^\((.+)\)$/.exec(out);
    if (!match) break;
    out = (match[1] ?? match[2]).trim();
  }
  return out;
}
function placeholderKey(value) {
  return unwrapText(text(value)).normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u0640\u00AD\u200C\u200D]/g, '').toLowerCase()
    .replace(/^[\s\[\](){}<>*_\-.!?:;'\u2018\u2019\u201C\u201D]+/, '')
    .replace(/[\s\[\](){}<>*_\-.!?:;'\u2018\u2019\u201C\u201D]+$/, '').trim();
}
function nameKey(value) {
  return placeholderKey(value).replace(/\s+/g, ' ').trim();
}
function valueKey(value) {
  const clean = unwrapText(text(value));
  const numeric = clean.replace(/,/g, '').replace(/\s+/g, '');
  if (/^[+-]?\d+(\.\d+)?$/.test(numeric)) return String(Number(numeric));
  return nameKey(value);
}
function canonicalDate(value) {
  let out = foldDigits(value);
  out = unwrapText(out).replace(/[\u2212\u2010-\u2015]/g, '-').replace(/\s*-\s*/g, '-');
  out = out.replace(/T.*$/, '').replace(/\s+\d{2}:\d{2}(:\d{2})?$/, '');
  return out;
}
function isGoneRecord(raw) {
  try {
    for (const key of ['isDeleted', 'deleted', 'isArchived', 'archived', 'is_deleted', 'is_archived']) {
      const flag = readField(raw, key);
      if (flag === true || flag === 1 || (typeof flag === 'string' && ['true', 'yes'].includes(placeholderKey(flag)))) return true;
    }
    for (const key of ['deletedAt', 'archivedAt', 'deleted_at', 'archived_at']) {
      const when = readField(raw, key);
      if (when && !isPlaceholder(when)) return true;
    }
    for (const key of ['status', 'state', 'lifecycle']) {
      if (['deleted', 'archived', 'removed', 'gone', 'trashed'].includes(placeholderKey(readField(raw, key)))) return true;
    }
  } catch { return true; }
  return false;
}
function pickField(raw, ...keys) {
  for (const key of keys) {
    const value = readField(raw, key);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}
function badId(value) {
  const key = idKey(value);
  return !key || key === '0' || /^-\d+$/.test(key) || isPlaceholder(value);
}


function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validPreferenceChangeDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

function readField(obj, key) { try { return obj?.[key]; } catch { return undefined; } }

function valueText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return text(value);
}

function cleanFollowup(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const date = canonicalDate(pickField(raw, 'date', 'notedDate', 'noted_date', 'addedDate', 'added_date'));
  const note = unwrapText(text(pickField(raw, 'note', 'text', 'followup', 'follow_up')));
  if (!validPreferenceChangeDate(date) || !note || isPlaceholder(note)) return null;
  return { date, note };
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isGoneRecord(raw)) return null;
  const rawId = readField(raw, 'id');
  const id = idText(rawId);
  const customer = unwrapText(text(pickField(raw, 'customer', 'customer_name', 'customerName')));
  const preference = unwrapText(text(pickField(raw, 'preference', 'preference_name', 'field')));
  const rawOld = pickField(raw, 'oldValue', 'old_value', 'previousValue', 'previous_value', 'old');
  const rawNew = pickField(raw, 'newValue', 'new_value', 'new');
  const oldValue = typeof rawOld === 'string' ? unwrapText(valueText(rawOld)) : valueText(rawOld);
  const newValue = typeof rawNew === 'string' ? unwrapText(valueText(rawNew)) : valueText(rawNew);
  const date = canonicalDate(pickField(raw, 'date', 'changeDate', 'change_date', 'notedDate', 'noted_date'));
  const operator = unwrapText(text(pickField(raw, 'operator', 'operator_name', 'recordedBy', 'recorded_by')));
  if (!id || !customer || !preference || !oldValue || !newValue) return null;
  if (badId(rawId)) return null;
  if ([customer, preference, operator].some(isPlaceholder)) return null;
  if (typeof rawOld === 'string' && isPlaceholder(oldValue)) return null;
  if (typeof rawNew === 'string' && isPlaceholder(newValue)) return null;
  if (valueKey(oldValue) === valueKey(newValue)) return null;
  if (!validPreferenceChangeDate(date)) return null;
  if (!operator) return null;
  const noteRaw = unwrapText(text(pickField(raw, 'note', 'notes')));
  const note = isPlaceholder(noteRaw) ? '' : noteRaw;
  const seenFollowups = new Set();
  const rawFollowupsValue = pickField(raw, 'followups', 'followUps', 'follow_ups', 'annotations');
  const rawFollowups = Array.isArray(rawFollowupsValue)
    ? rawFollowupsValue
    : (rawFollowupsValue && typeof rawFollowupsValue === 'object' ? [rawFollowupsValue] : []);
  const cleanedFollowups = [];
  for (let i = 0; i < rawFollowups.length; i++) {
    let item;
    try { item = rawFollowups[i]; } catch { continue; }
    const clean = cleanFollowup(item);
    if (clean) cleanedFollowups.push(clean);
  }
  const followups = cleanedFollowups.filter(f => {
      const key = JSON.stringify([f.date, nameKey(f.note)]);
      if (seenFollowups.has(key)) return false;
      seenFollowups.add(key);
      return true;
    });
  return { id, customer, preference, oldValue, newValue, date, operator, note, followups };
}

export function normalizePreferenceChangeList(list) {
  if (!Array.isArray(list)) list = (list && typeof list === 'object') ? [list] : [];
  const seenIds = new Set();
  const out = [];
  for (let index = 0; index < list.length; index++) {
    let raw;
    try { raw = list[index]; } catch { continue; }
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(idKey(entry.id))) continue;
    seenIds.add(idKey(entry.id));
    out.push(entry);
  }
  return out;
}

export function recordPreferenceChange(list, raw) {
  const clean = normalizePreferenceChangeList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => idKey(item.id) === idKey(entry.id))) return clean;
  return [...clean, entry];
}

export function removePreferenceChange(list, id) {
  const clean = normalizePreferenceChangeList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((item) => idKey(item.id) !== wanted);
}

export function findPreferenceChange(list, id) {
  const clean = normalizePreferenceChangeList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((item) => idKey(item.id) === wanted) || null;
}

export function addPreferenceChangeNote(list, id, date, note) {
  const clean = normalizePreferenceChangeList(list);
  const wanted = idKey(id);
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (idKey(item.id) !== wanted) return item;
    if (item.followups.some(f => f.date === followup.date && nameKey(f.note) === nameKey(followup.note))) return item;
    changed = true;
    return { ...item, followups: [...item.followups, followup] };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (nameKey(a.customer) !== nameKey(b.customer)) return nameKey(a.customer) < nameKey(b.customer) ? -1 : 1;
  if (nameKey(a.preference) !== nameKey(b.preference)) return nameKey(a.preference) < nameKey(b.preference) ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function preferenceChangeSorted(list) {
  return normalizePreferenceChangeList(list).sort(compareEntries);
}

export function preferenceChangesForCustomer(list, customer) {
  const wanted = nameKey(customer);
  if (!wanted) return [];
  return preferenceChangeSorted(list).filter((item) => nameKey(item.customer) === wanted);
}

export function preferenceChangeCustomers(list) {
  const seen = new Set();
  const out = [];
  for (const item of preferenceChangeSorted(list)) {
    const key = nameKey(item.customer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.customer);
  }
  return out;
}

export function preferenceChangeSummaryText(list) {
  const clean = normalizePreferenceChangeList(list);
  if (!clean.length) return 'No preference changes recorded.';
  const customers = preferenceChangeCustomers(list).length;
  return `${clean.length} preference change${clean.length === 1 ? '' : 's'} for ${customers} customer${customers === 1 ? '' : 's'}.`;
}

export function preferenceChangeText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No preference change recorded.';
  const note = clean.note ? ` Note: ${clean.note.replace(/\.+$/, '')}.` : '';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `${clean.customer} — ${clean.preference} changed from ${clean.oldValue} to ${clean.newValue} on ${clean.date}, recorded by ${clean.operator}.${note}${notes}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function preferenceChangeHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No preference change recorded.</p>';
  return `<p>${escapeHtml(preferenceChangeText(clean))}</p>`;
}

export function preferenceChangeAllHtml(list) {
  const sorted = preferenceChangeSorted(list);
  if (!sorted.length) return '<p>No preference changes recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(preferenceChangeText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  const trimmed = cell.trimStart();
  if (/^[=+@]/.test(trimmed) || (/^-/.test(trimmed) && !/^-\d+(\.\d+)?$/.test(trimmed))) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function preferenceChangeCsv(list) {
  const sorted = preferenceChangeSorted(list);
  const header = ['id', 'customer', 'preference', 'old value', 'new value', 'date', 'operator', 'note', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.customer,
    item.preference,
    item.oldValue,
    item.newValue,
    item.date,
    item.operator,
    item.note,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function preferenceChangeFilename() {
  return 'preference-changes.csv';
}
