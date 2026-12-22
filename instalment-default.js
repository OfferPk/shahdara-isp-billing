// Plan 220 (Plan 203-350) — Instalment default note.
//
// When an instalment is missed — on an arrears plan (Plan 37) or a
// one-time-charge schedule (Plan 104) — the miss is visible only on
// that bill, with no default note and no recorded next step. This
// module is the note only: one default note per missed instalment
// (schedule reference, instalment due date, amount missed, date
// noted, next step recorded), so a missed instalment stops drifting
// and is not rediscovered at month end.
//
// What this module is NOT, stated plainly:
//   - It is not the schedule. It changes no schedule, charges no
//     penalty by itself, and never writes, edits, or voids a bill
//     or a payment: recording a note never changes any bill,
//     payment, or schedule by itself.
//   - It is not the arrears plan (Plan 37) or the one-time-charge
//     schedule (Plan 104). Those modules were checked first: the
//     Plan 104 module computes which instalments are missed, but
//     it keeps no dated default note and no next step, and this
//     module never reads or rewrites either module. The caller
//     supplies every note.
//   - It is not any SISP/MD module. The corresponding SISP/MD
//     material was checked first: no instalment default note
//     exists there, so this module adds only the missing piece
//     and never reads or rewrites an SISP/MD record.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every note,
//     and the module never reads storage, the clock, or the
//     network, and never mutates an input.
//   - A note with no id, no schedule reference, no strict due
//     date, no strict date noted, no positive amount missed, or
//     no next step is refused outright. Unknown fields are
//     dropped, so a note can never grow a bill, payment, or
//     schedule field.
//   - A duplicate id is never rewritten. There is no edit
//     function; only recording a note, marking it paid late, and
//     removal.
//   - A paid-late instalment leaves the open default list, but
//     its note is kept: the paid date is stored on the note and
//     the note still appears in the full sorted list. Marking a
//     note paid late never rewrites its due date, amount missed,
//     or next step, and a note already paid late keeps its first
//     paid date.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}



// Dues re-audit 2: stored/imported spellings rescue. Slash/dot/
// single-digit months and dates, tatweel/bracket canonical text,
// compound placeholders, fallback fields and Rs/PKR amounts read
// plainly. Canonical exact values win first, ambiguous text
// refuses, pure Urdu is never a placeholder, a stored spelling is
// never rewritten, and strict public validators stay strict.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks2(value) {
  return String(value).replace(/\u0640/g, '');
}
function unwrapText(value) {
  if (!/[\u0640\uff01-\uff5e\[\({]/.test(value) && !/[.\u06d4]\s*$/.test(value)) return String(value).trim();
  const raw = stripMarks2(foldFullwidthAscii(value)).trim();
  const hadLead = /^[\[\({]/.test(raw);
  const noLead = raw.replace(/^[\[\({\s]+/, '');
  return (hadLead ? noLead.replace(/[\]\)\}\s.\u06d4]+$/, '') : noLead.replace(/[.\u06d4]+$/, '')).trim();
}
function isCompoundPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const cleaned = unwrapText(value).toLowerCase();
  if (!cleaned) return true;
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', 'unknown', 'tbd', '__proto__', 'constructor', 'prototype', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
  if (!/[\s\/\-–—|,;:]/.test(cleaned)) return bad.has(cleaned);
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function stripCurrency(value) {
  return String(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '').trim();
}

function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, '');
}
const safeGet = (obj, key) => { try { return obj[key]; } catch { return undefined; } };
// One cleaned line of text: numbers from an import read as the same
// text, Urdu/Arabic digits fold where asked, and control or bidi
// characters can never forge a second line or flip a line around.
function cleanLine(value, fold = false) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  let out = stripMarks2(stripBidi(String(value).normalize('NFKC')));
  if (fold) out = foldDigits(out);
  return out.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}
const PLACEHOLDERS = new Set(['-', '--', '—', '–', 'n/a', 'na', 'null', 'undefined', 'none', 'nil', 'unknown', 'not set', 'not-set', '.']);
function isPlaceholder(value) {
  return PLACEHOLDERS.has(value.toLowerCase()) || isCompoundPlaceholder(value);
}
function idKey(value) {
  return unwrapText(cleanLine(value, true)).toLowerCase();
}

// Plain-decimal money only: Urdu/Arabic digits and grouped commas
// read; boolean, hex, exponent, array and sub-paisa figures never
// become an amount missed.
function plainAmount(value) {
  let n = null;
  if (typeof value === 'number') {
    n = Number.isFinite(value) ? value : null;
  } else if (typeof value === 'string') {
    const text = stripCurrency(foldDigits(foldFullwidthAscii(unwrapText(value.normalize('NFKC'))))).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) || /^-?\d+(\.\d+)?$/.test(text)) {
      n = Number(text.replace(/,/g, ''));
    }
  }
  if (n === null || !Number.isFinite(n) || Math.abs(n) > 1e12) return null;
  return Number.isInteger(Math.round(n * 100)) && Math.abs(n * 100 - Math.round(n * 100)) < 1e-9 ? n : null;
}

function canonicalDate(value) {
  if (typeof value !== 'string') return '';
  const m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(unwrapText(foldDigits(value.normalize('NFKC'))));
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return '';
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > limit) return '';
  return `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function validInstalmentDefaultDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(canonicalDate(value));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day <= limit;
}

function cleanText(value) {
  return cleanLine(value, true);
}

export function normalizeInstalmentDefault(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanText(safeGet(raw, 'id') ?? safeGet(raw, 'noteId'));
  const scheduleRef = cleanText(safeGet(raw, 'scheduleRef') ?? safeGet(raw, 'scheduleId') ?? safeGet(raw, 'schedule_id'));
  const dueDate = canonicalDate(cleanText(safeGet(raw, 'dueDate') ?? safeGet(raw, 'due_date')));
  const dateNoted = canonicalDate(cleanText(safeGet(raw, 'dateNoted') ?? safeGet(raw, 'notedDate')));
  const nextStep = cleanLine(safeGet(raw, 'nextStep') ?? safeGet(raw, 'action'));
  const customer = cleanLine(safeGet(raw, 'customer') ?? safeGet(raw, 'customerName'));
  const amount = plainAmount(safeGet(raw, 'amountMissed') ?? safeGet(raw, 'amount'));
  if (!id || !scheduleRef || !validInstalmentDefaultDate(dueDate)
    || !validInstalmentDefaultDate(dateNoted) || !nextStep
    || amount === null || amount <= 0) return null;
  if (isPlaceholder(id) || isPlaceholder(scheduleRef) || isPlaceholder(nextStep)) return null;
  const paidDate = canonicalDate(cleanText(safeGet(raw, 'paidDate') ?? safeGet(raw, 'paid_date')));
  // A paid date before the instalment was even due never closes the
  // default: the note stays open until a real late payment is noted.
  const status = paidDate && validInstalmentDefaultDate(paidDate) && paidDate >= dueDate ? 'paid late' : 'open';
  return {
    id,
    scheduleRef,
    dueDate,
    amountMissed: amount,
    dateNoted,
    nextStep,
    customer: isPlaceholder(customer) ? '' : customer,
    status,
    paidDate: status === 'paid late' ? paidDate : '',
  };
}

export function normalizeInstalmentDefaultList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const clean = normalizeInstalmentDefault(raw);
    if (!clean || seen.has(idKey(clean.id))) continue;
    seen.add(idKey(clean.id));
    out.push(clean);
  }
  return out;
}

export function findInstalmentDefault(list, id) {
  const clean = normalizeInstalmentDefaultList(list);
  const wanted = idKey(id);
  return clean.find((note) => idKey(note.id) === wanted) ?? null;
}

export function recordInstalmentDefault(list, record) {
  const clean = normalizeInstalmentDefaultList(list);
  const next = normalizeInstalmentDefault(record);
  if (!next) return clean;
  if (clean.some((note) => idKey(note.id) === idKey(next.id))) return clean;
  return [...clean, next];
}

export function removeInstalmentDefault(list, id) {
  const wanted = idKey(id);
  return normalizeInstalmentDefaultList(list).filter((note) => idKey(note.id) !== wanted);
}

export function markInstalmentPaidLate(list, id, paidDate) {
  const date = canonicalDate(cleanText(paidDate));
  if (!validInstalmentDefaultDate(date)) return normalizeInstalmentDefaultList(list);
  const wanted = idKey(id);
  return normalizeInstalmentDefaultList(list).map((note) => {
    if (idKey(note.id) !== wanted || note.status === 'paid late') return note;
    if (date < note.dueDate) return note;
    return { ...note, status: 'paid late', paidDate: date };
  });
}

function compareDefaults(a, b) {
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  const byRef = a.scheduleRef.localeCompare(b.scheduleRef);
  if (byRef !== 0) return byRef;
  return a.id.localeCompare(b.id);
}

export function instalmentDefaultsSorted(list) {
  return normalizeInstalmentDefaultList(list).sort(compareDefaults);
}

export function instalmentDefaultsOpen(list) {
  return instalmentDefaultsSorted(list).filter((note) => note.status === 'open');
}

export function instalmentDefaultsForSchedule(list, scheduleRef) {
  const query = idKey(scheduleRef);
  if (!query || isPlaceholder(query)) return [];
  return instalmentDefaultsSorted(list).filter((note) => idKey(note.scheduleRef) === query);
}

export function instalmentDefaultSummaryText(list) {
  const all = normalizeInstalmentDefaultList(list);
  const open = all.filter((note) => note.status === 'open');
  const paidLate = all.length - open.length;
  return `${open.length} open instalment default(s), ${paidLate} paid late, ${all.length} note(s) in total.`;
}

export function instalmentDefaultText(note) {
  const clean = normalizeInstalmentDefault(note);
  if (!clean) return 'No instalment default note.';
  const customer = clean.customer ? `${clean.customer} — ` : '';
  const paid = clean.status === 'paid late' ? ` Paid late on ${clean.paidDate}.` : '';
  return `${customer}Schedule ${clean.scheduleRef}: instalment due ${clean.dueDate}, ${clean.amountMissed} missed, noted ${clean.dateNoted}. Next step: ${clean.nextStep}.${paid}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function instalmentDefaultHtml(note) {
  if (!normalizeInstalmentDefault(note)) return '<p>No instalment default note.</p>';
  return `<p>${escapeHtml(instalmentDefaultText(note))}</p>`;
}

export function instalmentDefaultAllHtml(notes) {
  const clean = Array.isArray(notes) ? instalmentDefaultsSorted(notes) : [];
  if (!clean.length) return '<p>No instalment default notes yet.</p>';
  const rows = clean.map((note) =>
    `<tr><td>${escapeHtml(note.scheduleRef)}</td><td>${escapeHtml(note.customer || 'No customer noted.')}</td><td>${escapeHtml(note.dueDate)}</td><td>${escapeHtml(note.amountMissed)}</td><td>${escapeHtml(note.dateNoted)}</td><td>${escapeHtml(note.nextStep)}</td><td>${escapeHtml(note.status === 'paid late' ? `Paid late ${note.paidDate}` : 'Open')}</td></tr>`,
  ).join('');
  return `<table><thead><tr><th>Schedule</th><th>Customer</th><th>Due date</th><th>Amount missed</th><th>Date noted</th><th>Next step</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@|%]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function instalmentDefaultCsv(notes) {
  const clean = Array.isArray(notes) ? instalmentDefaultsSorted(notes) : [];
  const header = 'Schedule,Customer,Due date,Amount missed,Date noted,Next step,Status,Paid date';
  const rows = clean.map((note) => [
    note.scheduleRef, note.customer, note.dueDate, note.amountMissed,
    note.dateNoted, note.nextStep, note.status, note.paidDate,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function instalmentDefaultFilename() {
  return 'instalment-defaults.csv';
}
