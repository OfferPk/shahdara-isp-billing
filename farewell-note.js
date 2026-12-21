// Plan 282 (Plan 203-350) — Customer move-out farewell note.
//
// A customer who leaves the area entirely gets an exit reason logged,
// but no farewell note, so the parting is abrupt and a return is
// never invited. This module adds only the missing piece: one
// farewell note per move-out — the customer, the move-out date, the
// farewell message summary in plain words, and whether a return
// was invited.
//
// What this module is NOT, stated plainly:
//   - It is not the exit reason log. That log records why a
//     customer left, for all exits; this module only records the
//     farewell said to a customer who moved out, and the exit
//     reason log is neither read nor rewritten here. The caller
//     supplies the customer and the date, and this module never
//     touches any exit record.
//   - It is not the move-house transfer record. That record keeps
//     a customer who moves within the area; this module is only
//     for a customer who leaves the area entirely, and the
//     transfer record is neither read nor rewritten here.
//   - It never changes any exit, equipment, bill, or payment
//     record. Recording a farewell note never changes any of
//     those, and this module holds no exit, equipment, bill, or
//     payment field beyond the names on the note itself, so there
//     is nothing here that could rewrite one. A wrong note is
//     removed and recorded again; there is no edit function.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every note,
//     and the module never reads storage, the clock, or the
//     network, and never mutates an input.
//   - A note with no id, no customer, no strict date, or no
//     farewell message is refused outright. Unknown fields are
//     dropped, so a note can never grow an exit, equipment,
//     bill, or payment field.
//   - A duplicate id is never rewritten.
//   - The return-invited answer folds to yes or no; a missing or
//     unclear answer reads as yes, because the farewell itself
//     is the invitation to come back.

const PLACEHOLDERS = new Set(['', 'n/a', 'na', 'n.a.', 'not set', 'not-set',
  'unknown', 'none', 'null', 'undefined', 'tbd', '-', '--']);
function cleanText(value) {
  if (typeof value !== 'string') return '';
  return foldWide(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF]/g, '')
    .replace(/[\u200B-\u200D]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function isPlaceholder(value) {
  const key = foldWide(cleanText(value)).toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  if (PLACEHOLDERS.has(key) || /^[-\u2014\u2013?.\s]+$/.test(key)) return true;
  // Re-audit 2: compound placeholder parts are still placeholders;
  // a real compound name is kept.
  const foldedKey = key.replace(/\bn\/a\b/g, 'na').replace(/\bn\.a\./g, 'na');
  const parts = foldedKey.split(/\s*[/|,;&+]\s*|\s+-\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDERS.has(part) || /^[-\u2014\u2013?.\s]+$/.test(part))) return true;
  const words = foldedKey.split(' ').filter(Boolean);
  const placeholderWords = new Set(['unknown', 'none', 'null', 'undefined', 'tbd', 'missing', 'not', 'set', 'available', 'recorded', 'no', 'name', 'na', 'n/a']);
  return words.length > 1 && words.every((word) => placeholderWords.has(word));
}
function foldDigits(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    : value;
}
function idText(value) {
  if (typeof value === 'number' && (!Number.isInteger(value) || value <= 0)) return '';
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF\u200B-\u200D]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^-?\d+(\.\d+)?$/.test(cleaned) && (!Number.isInteger(Number(cleaned)) || Number(cleaned) <= 0)) return '';
  return isPlaceholder(cleaned) ? '' : cleaned;
}
function idKey(value) { return canonIdKey(value); }
function flagOn(value) {
  if (value === true || value === 1) return true;
  const key = cleanText(value).toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  return key === 'true' || key === 'yes' || key === 'y' || key === '1' || key === '1.0';
}
// Re-audit fold (Slot 7, 2026-12-20): fullwidth forms, tatweel and
// soft-hyphen disguises read as their plain form for matching only;
// stored ids and names are never rewritten.
function foldWide(value) {
  return String(value ?? '')
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u00AD]/g, '');
}
function canonIdKey(value) {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  return foldWide(raw).toLowerCase()
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');
}


const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  return cleanText(value);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validFarewellNoteDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

const RETURN_YES = new Set(['yes', 'y', 'invited', 'true', '1']);
const RETURN_NO = new Set(['no', 'n', 'not invited', 'not-invited', 'false', '0', '0.0', 'do not invite', 'never invite', 'no return']);

export function foldReturnInvited(value) {
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === 'number' && Number.isFinite(value)) return value > 0;
  const folded = foldWide(text(value)).toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  if (RETURN_YES.has(folded)) return true;
  if (RETURN_NO.has(folded)) return false;
  if (/^-?\d+(\.\d+)?$/.test(folded)) return Number(folded) > 0;
  return true;
}

export function normalizeFarewellNote(raw) {
  try { return normalizeFarewellNoteInner(raw); } catch { return null; }
}
function normalizeFarewellNoteInner(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = idText(raw.id);
  const customer = text(raw.customer);
  const dateText = foldDigits(text(raw.date));
  const dateMatch = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(dateText);
  const date = dateMatch ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}` : dateText.replace(/[/.]/g, '-');
  if (flagOn(raw.deleted) || flagOn(raw.archived) || flagOn(raw.cancelled)) return null;
  const statusKey = foldWide(text(raw.status)).toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  if (['archived', 'deleted', 'cancelled', 'canceled', 'void', 'voided', 'removed', 'trashed', 'discarded'].includes(statusKey)) return null;
  const message = text(raw.message);
  if (!id || !customer || isPlaceholder(customer)) return null;
  if (/^-?\d+(\.\d+)?$/.test(customer) && Number(customer) <= 0) return null;
  if (!validFarewellNoteDate(date)) return null;
  if (!message || isPlaceholder(message)) return null;
  return {
    id,
    customer,
    date,
    message,
    returnInvited: foldReturnInvited(raw.returnInvited),
  };
}

export function normalizeFarewellNoteList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const seenMoveOut = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeFarewellNote(raw);
    if (!entry || seen.has(canonIdKey(entry.id))) continue;
    const moveOutKey = `${canonIdKey(entry.customer)}|${entry.date}`;
    if (seenMoveOut.has(moveOutKey)) continue;
    seen.add(canonIdKey(entry.id));
    seenMoveOut.add(moveOutKey);
    out.push(entry);
  }
  return out;
}

export function findFarewellNote(list, id) {
  const clean = normalizeFarewellNoteList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((entry) => canonIdKey(entry.id) === wanted) ?? null;
}

export function recordFarewellNote(list, raw) {
  const clean = normalizeFarewellNoteList(list);
  const entry = normalizeFarewellNote(raw);
  if (!entry) return clean;
  if (clean.some((item) => canonIdKey(item.id) === canonIdKey(entry.id)
    || (canonIdKey(item.customer) === canonIdKey(entry.customer) && item.date === entry.date))) return clean;
  return [...clean, entry];
}

export function removeFarewellNote(list, id) {
  const clean = normalizeFarewellNoteList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((entry) => canonIdKey(entry.id) !== wanted);
}

export function farewellNoteSorted(list) {
  return normalizeFarewellNoteList(list).slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.customer !== b.customer) return a.customer < b.customer ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function farewellNotesForCustomer(list, customer) {
  const wanted = canonIdKey(customer);
  if (!wanted || isPlaceholder(customer)) return [];
  return farewellNoteSorted(list).filter(
    (entry) => canonIdKey(entry.customer) === wanted,
  );
}

export function latestFarewellNote(list, customer) {
  const rows = farewellNotesForCustomer(list, customer);
  return rows.length ? rows[rows.length - 1] : null;
}

export function farewellNoteCustomers(list) {
  const seen = new Map();
  for (const entry of normalizeFarewellNoteList(list)) {
    if (!entry.customer) continue;
    const key = canonIdKey(entry.customer);
    if (!seen.has(key)) seen.set(key, entry.customer);
  }
  return [...seen.values()];
}

export function farewellNoteSummaryText(list) {
  const clean = normalizeFarewellNoteList(list);
  if (clean.length === 0) return 'No move-out farewell notes recorded.';
  const invited = clean.filter((entry) => entry.returnInvited).length;
  const word = clean.length === 1 ? 'note' : 'notes';
  return `${clean.length} move-out farewell ${word} recorded, ${invited} inviting a return.`;
}

export function farewellNoteText(entry) {
  const clean = normalizeFarewellNote(entry);
  if (!clean) return 'No move-out farewell note recorded.';
  const invited = clean.returnInvited ? 'return invited' : 'return not invited';
  return `${clean.customer} — moved out ${clean.date} — ${clean.message} — ${invited}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function farewellNoteHtml(entry) {
  const clean = normalizeFarewellNote(entry);
  if (!clean) return '<p>No move-out farewell note recorded.</p>';
  return `<p>${escapeHtml(farewellNoteText(clean))}</p>`;
}

export function farewellNoteAllHtml(list) {
  const rows = farewellNoteSorted(list);
  if (!rows.length) return '<p>No move-out farewell notes recorded.</p>';
  return `<ul>${rows.map((entry) => `<li>${escapeHtml(farewellNoteText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(cell.trimStart()) && !/^-\d+(\.\d+)?$/.test(cell.trim())) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function farewellNoteCsv(list) {
  const rows = farewellNoteSorted(list);
  const lines = ['"id","customer","move-out date","farewell message","return invited"'];
  for (const entry of rows) {
    lines.push([
      csvCell(entry.id),
      csvCell(entry.customer),
      csvCell(entry.date),
      csvCell(entry.message),
      csvCell(entry.returnInvited ? 'yes' : 'no'),
    ].join(','));
  }
  return lines.join('\n');
}

export function farewellNoteFilename() {
  return 'farewell-notes.csv';
}
