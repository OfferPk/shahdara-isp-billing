// Plan 163 (Plan 101-202) — Birthday and Anniversary Greeting Draft.
//
// Customers are only contacted about money, so the relationship feels
// purely transactional. This module is the RECORD for the small
// personal exception: one optional date per customer for a birthday
// or a connection anniversary, plus a short greeting draft in Roman
// Urdu or Urdu script that the operator reviews and sends by hand.
// A list shows whose date falls in the next seven days.
//
// What this module is NOT, stated plainly:
//   - It is not a second copy of Plan 100's loyalty recognition.
//     Plan 100 lists long-standing customers by tenure milestone and
//     drafts a thank-you for full years of service; it is neither
//     read nor written here. This module stores an optional
//     birthday or anniversary DATE per customer and a greeting
//     draft for that date — nothing about tenure, milestones, or
//     payment standing.
//   - It never sends anything. A greeting is a draft the operator
//     must confirm before sending; marking it sent only records
//     the sent date so the same occurrence is not repeated.
//   - It attaches no offer or discount, and it never changes any
//     bill, payment, package, or customer status. It reads and
//     writes no other record type at all.
//   - It is not proof that a date is real. The record says what
//     the operator recorded; the module verifies format and
//     ordering, not truth.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record
//     and every reference date, and the module never reads storage,
//     the clock, or the network, and never touches another record.
//   - A record with no customer, no kind from the fixed two, no
//     date, or no id is refused outright, as is any impossible
//     date. Unknown fields are dropped, so a record can never
//     grow a bill, payment, package, or status field.
//   - One date per customer per kind: a second record for the
//     same customer (case-insensitive) and the same kind with a
//     different id is refused outright. A customer may still hold
//     both a birthday and an anniversary.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures is refused outright. There is no edit function;
//     the only later changes are removal, and marking a greeting
//     sent for its current occurrence.
//   - Upcoming means the next occurrence of the stored month-day
//     falls within the next seven days (today included) of the
//     caller-supplied reference date, wrapping the year boundary.
//     A Feb 29 date falls back to Feb 28 in a non-leap year, so
//     the customer is never silently skipped. A greeting already
//     marked sent for that occurrence year is left off the list,
//     so it is not repeated.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const GREETING_KINDS = ['birthday', 'anniversary'];

export const GREETING_KIND_LABELS = {
  birthday: 'Birthday',
  anniversary: 'Connection anniversary',
};

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function cleanText(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC')
      .replace(/\u001b\[[0-9;]*m/g, ' ')
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u0640\u061C]/g, '')
      .replace(/\s+/g, ' ').trim()
    : '';
}

function stripWrap(value) {
  let out = value.trim();
  while (/^[([{<"']/.test(out) && /[)\]}>"']$/.test(out) && out.length > 1) out = out.slice(1, -1).trim();
  return out;
}

function foldWord(value) {
  return stripWrap(cleanText(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .replace(/[.\u06d4!\u061f?]+$/g, '').trim();
}

function idText(value) {
  if (typeof value === 'number' && Number.isInteger(value)) return String(value);
  return cleanText(value);
}

function listItems(list) {
  if (Array.isArray(list)) {
    const out = [];
    for (let i = 0; i < list.length; i += 1) {
      try { out.push(list[i]); } catch { /* getter element skipped */ }
    }
    return out;
  }
  return list && typeof list === 'object' ? [list] : [];
}

function foldKind(value) {
  const clean = foldWord(value).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean === 'birth day') return 'birthday';
  if (clean === 'connection anniversary') return 'anniversary';
  return clean;
}

function isGoneFields(record) {
  const flagGone = (flag) => flag === true || flag === 1
    || (typeof flag === 'string' && ['true', 'yes', 'on', 'archived', 'deleted'].includes(foldWord(flag)));
  if ([record.archived, record.deleted, record.isDeleted, record.isArchived].some(flagGone)) return true;
  if (['archived', 'deleted'].includes(foldWord(record.status))
    || ['archived', 'deleted'].includes(foldWord(record.state))) return true;
  return [record.deletedAt, record.archivedAt].some((value) =>
    value !== undefined && value !== null && value !== false && value !== 0
    && !(typeof value === 'string' && (!cleanText(value) || isPlaceholder(value))));
}

function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

const PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'notset', 'not set yet', 'n/a', 'na', 'n.a', 'tbd', '-', '--', 'unknown', 'unknown value', 'none', 'null', 'undefined', 'no data', 'no record', 'no name', 'no value', 'not available', 'not recorded', 'not entered', 'blank', 'empty', 'نامعلوم', 'معلوم نہیں']);

function isPlaceholder(value) {
  const folded = stripWrap(cleanText(value).toLowerCase())
    .replace(/_/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[.\u06d4!\u061f?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return PLACEHOLDERS.has(folded) || PLACEHOLDERS.has(folded.replace(/-/g, ' '))
    || /^[.*_-]+$/.test(folded);
}

function idKey(value) {
  const folded = foldDigits(idText(value)).toLowerCase()
    .replace(/#/g, '').replace(/,/g, '').replace(/\.0+$/g, '').trim();
  const match = /^\+?([a-z]+)?[-_ .]*0*(\d+)$/.exec(folded);
  return match ? `${match[1] || ''}${match[2]}` : folded;
}

function isZeroId(value) {
  return idKey(value) === '0';
}

function customerKey(value) {
  return foldDigits(cleanText(value)).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalDay(value) {
  if (typeof value !== 'string') return '';
  const folded = stripWrap(foldDigits(cleanText(value)).replace(/[\u2212\u2013\u2014]/g, '-'))
    .replace(/\.+$/g, '');
  const match = /^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})$/.exec(folded);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12) return '';
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > limit) return '';
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isStrictDate(value) {
  return canonicalDay(value) !== '';
}

function parseDateParts(value) {
  const [year, month, day] = value.split('-').map(Number);
  return { year, month, day };
}

// Day count for a UTC calendar date, so differences never depend on
// the local timezone.
function dayNumber(year, month, day) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function occurrenceFor(record, referenceYear) {
  const { month, day } = parseDateParts(record.date);
  let useDay = day;
  if (month === 2 && day === 29 && !isLeapYear(referenceYear)) useDay = 28;
  return { year: referenceYear, month, day: useDay };
}

// Next occurrence of the stored month-day on or after the reference
// date, plus how many days away it is.
function nextOccurrence(record, referenceDate) {
  const ref = parseDateParts(referenceDate);
  const refDay = dayNumber(ref.year, ref.month, ref.day);
  let occ = occurrenceFor(record, ref.year);
  let occDay = dayNumber(occ.year, occ.month, occ.day);
  if (occDay < refDay) {
    occ = occurrenceFor(record, ref.year + 1);
    occDay = dayNumber(occ.year, occ.month, occ.day);
  }
  return { occurrence: occ, daysUntil: occDay - refDay };
}

export function normalizeGreetingDate(entry) {
  try { return normalizeGreetingDateInner(entry); } catch { return null; }
}

function normalizeGreetingDateInner(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  if (isGoneFields(entry)) return null;
  const id = idText(entry.id);
  const customer = cleanText(entry.customer);
  const kind = foldKind(entry.kind);
  const date = canonicalDay(entry.date);
  if (!id || isPlaceholder(id) || isZeroId(id) || !customer || isPlaceholder(customer) || !GREETING_KINDS.includes(kind)) return null;
  if (!date) return null;
  const draft = isPlaceholder(entry.draft) ? '' : cleanText(entry.draft);
  const sentDate = entry.sentDate === undefined || entry.sentDate === null || cleanText(entry.sentDate) === '' || isPlaceholder(entry.sentDate)
    ? ''
    : canonicalDay(entry.sentDate);
  if (cleanText(entry.sentDate) && !isPlaceholder(entry.sentDate) && !sentDate) return null;
  let sentYear = null;
  if (entry.sentYear !== undefined && entry.sentYear !== null && entry.sentYear !== '' && !(typeof entry.sentYear === 'string' && isPlaceholder(entry.sentYear))) {
    if (typeof entry.sentYear === 'number' && Number.isInteger(entry.sentYear)) sentYear = entry.sentYear;
    else if (typeof entry.sentYear === 'string'
      && /^(\d{4})(?:\.0+)?$/.test(stripWrap(foldDigits(cleanText(entry.sentYear))).replace(/,/g, ''))) {
      sentYear = Number(stripWrap(foldDigits(cleanText(entry.sentYear))).replace(/,/g, '').replace(/\.0+$/g, ''));
    }
    else return null;
    if (sentYear < 1900 || sentYear > 9999) return null;
  }
  return {
    id,
    customer,
    kind,
    date,
    draft: draft || '',
    sentDate: sentDate || '',
    sentYear,
  };
}

export function normalizeGreetingDateList(list) {
  const out = [];
  const seenIds = new Set();
  const seenCustomerKind = new Set();
  for (const entry of listItems(list)) {
    const record = normalizeGreetingDate(entry);
    if (!record) continue;
    if (seenIds.has(idKey(record.id))) continue;
    const key = `${customerKey(record.customer)}|${record.kind}`;
    if (seenCustomerKind.has(key)) continue;
    seenIds.add(idKey(record.id));
    seenCustomerKind.add(key);
    out.push(record);
  }
  return out;
}

export function findGreetingDate(list, id) {
  const records = normalizeGreetingDateList(list);
  return records.find((record) => idKey(record.id) === idKey(id)) || null;
}

export function upsertGreetingDate(list, raw) {
  const records = normalizeGreetingDateList(list);
  const record = normalizeGreetingDate(raw);
  if (!record) return records;
  const existing = records.find((item) => idKey(item.id) === idKey(record.id));
  // A duplicate id is never rewritten: an identical re-save leaves
  // the list unchanged, and different figures are refused outright.
  if (existing) return records;
  const clash = records.some((item) => customerKey(item.customer) === customerKey(record.customer)
    && item.kind === record.kind);
  if (clash) return records;
  return [...records, record];
}

export function removeGreetingDate(list, id) {
  return normalizeGreetingDateList(list).filter((record) => idKey(record.id) !== idKey(id));
}

// Marks the greeting sent for its current occurrence, so the same
// occurrence is not repeated. Only the sent date and sent year
// change; nothing else about the record moves.
export function markGreetingSent(list, id, referenceDate) {
  const records = normalizeGreetingDateList(list);
  const reference = canonicalDay(referenceDate);
  if (!reference) return records;
  return records.map((record) => {
    if (idKey(record.id) !== idKey(id)) return record;
    const { occurrence } = nextOccurrence(record, reference);
    return { ...record, sentDate: reference, sentYear: occurrence.year };
  });
}

export function greetingForCustomer(list, customer) {
  const wanted = customerKey(customer);
  if (!wanted || isPlaceholder(customer)) return [];
  return normalizeGreetingDateList(list)
    .filter((record) => customerKey(record.customer) === wanted)
    .sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function greetingCustomers(list) {
  const firstSpelling = new Map();
  for (const record of normalizeGreetingDateList(list)) {
    const key = customerKey(record.customer);
    if (!firstSpelling.has(key)) firstSpelling.set(key, record.customer);
  }
  return [...firstSpelling.values()].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
}

// Dates whose next occurrence falls within the next seven days
// (today included) of the reference date, nearest first, then
// customer A-Z. Already sent for that occurrence year: left off.
export function upcomingGreetings(list, referenceDate) {
  const reference = canonicalDay(referenceDate);
  if (!reference) return [];
  const out = [];
  for (const record of normalizeGreetingDateList(list)) {
    const { occurrence, daysUntil } = nextOccurrence(record, reference);
    if (daysUntil < 0 || daysUntil > 7) continue;
    if (record.sentYear === occurrence.year) continue;
    out.push({ ...record, occurrenceYear: occurrence.year, daysUntil });
  }
  out.sort((a, b) => (a.daysUntil - b.daysUntil)
    || (a.customer.toLowerCase() < b.customer.toLowerCase() ? -1 : 1)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

export function greetingSummaryText(list) {
  const records = normalizeGreetingDateList(list);
  const customers = greetingCustomers(list).length;
  return `${records.length} greeting date${records.length === 1 ? '' : 's'} for ${customers} customer${customers === 1 ? '' : 's'} (birthday or connection anniversary; drafts only, nothing sent automatically).`;
}

export function greetingDraft(record, language) {
  const clean = normalizeGreetingDate(record);
  if (!clean) return '';
  if (clean.draft) return clean.draft;
  const name = clean.customer;
  const lang = foldWord(language).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (lang === 'urdu' || lang === 'ur' || lang === 'urdu script') {
    return clean.kind === 'birthday'
      ? `سالگرہ مبارک ہو، ${name}! — شاہدرہ فائبر نیٹ`
      : `کنکشن کی سالگرہ مبارک ہو، ${name}! — شاہدرہ فائبر نیٹ`;
  }
  return clean.kind === 'birthday'
    ? `Janam din mubarak ho, ${name}! — Shahdara Fiber Net`
    : `Connection anniversary mubarak ho, ${name}! — Shahdara Fiber Net`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function greetingRow(record, extra) {
  return `<tr><td>${escapeHtml(record.customer)}</td>`
    + `<td>${escapeHtml(GREETING_KIND_LABELS[record.kind])}</td>`
    + `<td>${escapeHtml(record.date)}</td>`
    + `<td>${escapeHtml(record.draft || greetingDraft(record, 'roman'))}</td>`
    + `<td>${escapeHtml(record.sentDate ? `Sent ${record.sentDate}` : 'Draft — not sent')}</td>`
    + (extra || '')
    + '</tr>';
}

function greetingTable(rows, emptyText) {
  if (rows.length === 0) return `<p>${escapeHtml(emptyText)}</p>`;
  return '<table><thead><tr><th>Customer</th><th>Kind</th><th>Date</th><th>Greeting draft</th><th>Status</th></tr></thead>'
    + `<tbody>${rows.join('')}</tbody></table>`;
}

export function greetingAllHtml(list) {
  const records = normalizeGreetingDateList(list)
    .sort((a, b) => (a.customer.toLowerCase() < b.customer.toLowerCase() ? -1 : 1)
      || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return greetingTable(records.map((record) => greetingRow(record)), 'No greeting dates stored yet.');
}

export function greetingCustomerHtml(list, customer) {
  const records = greetingForCustomer(list, customer);
  if (!records.length) return '<p>No greeting date stored for this customer.</p>';
  return greetingTable(records.map((record) => greetingRow(record)), '');
}

export function greetingUpcomingHtml(list, referenceDate) {
  const records = upcomingGreetings(list, referenceDate);
  if (!records.length) return '<p>No greeting dates in the next seven days.</p>';
  const rows = records.map((record) => greetingRow(record,
    `<td>${record.daysUntil === 0 ? 'Today' : `In ${record.daysUntil} day${record.daysUntil === 1 ? '' : 's'}`}</td>`));
  return '<table><thead><tr><th>Customer</th><th>Kind</th><th>Date</th><th>Greeting draft</th><th>Status</th><th>When</th></tr></thead>'
    + `<tbody>${rows.join('')}</tbody></table>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@|%\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function greetingCsv(list) {
  const records = normalizeGreetingDateList(list);
  const lines = ['id,customer,kind,date,draft,sentDate,sentYear'];
  for (const record of records) {
    lines.push([record.id, record.customer, record.kind, record.date, record.draft, record.sentDate, record.sentYear ?? '']
      .map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function greetingFilename() {
  return 'greeting-dates.csv';
}
