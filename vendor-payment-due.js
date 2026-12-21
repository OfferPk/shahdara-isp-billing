// Plan 296 (Plan 203-350) — Vendor payment due note.
//
// A vendor payment falls due and is remembered too late, because
// the due date lives only in the vendor's bill or in someone's
// head. This module adds only the missing piece: one dated due
// note per vendor payment — the vendor, the amount in whole
// rupees, the due date, a schedule reference in plain words,
// and the status in plain words — so due notes are listed by
// due date with overdue ones visible, and a missed payment
// stops being a strained relationship.
//
// What this module is NOT, stated plainly:
//   - It is not a bill, payment, or schedule change. Recording
//     a due note never changes any bill, payment, or schedule
//     record by itself, and the payment itself goes through
//     its own existing flow; this note only reminds the owner
//     that a payment is due.
//   - It is not the recurring vendor bill schedule. That
//     schedule already exists and is neither read nor rewritten
//     here; this module only covers the due note itself, and
//     the schedule reference it carries is plain words, never
//     a link into the schedule.
//   - It is not a live record. A due note, once written, is
//     never silently edited: there is no edit function, only
//     record, find, remove, and marking a note seen or
//     settled — and marking a note seen or settled changes
//     only the note's own status, never any bill, payment,
//     or schedule record.
//   - It holds no payment function: a due note is a reminder,
//     not a payment.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     due note, and the module never reads storage, the clock,
//     or the network, and never mutates an input.
//   - A due note with no id, no vendor, no whole-rupee amount,
//     or no strict due date is refused outright. Unknown fields
//     are dropped, so a note can never grow a bill, payment,
//     or schedule field.
//   - A duplicate id is never rewritten: the first note stays.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function safeGet(obj, key) { try { return obj ? obj[key] : undefined; } catch { return undefined; } }
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', 'nil', '?', 'not recorded', 'not available', 'not set', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholder(text) {
  // Punctuated placeholders ((unknown), [n/a], unknown!, نامعلوم۔)
  // are the same placeholder wearing punctuation; strip the wrapping
  // before the set lookup so none slips through as a real identity.
  const raw = String(text).toLowerCase().trim();
  if (PLACEHOLDERS.has(raw)) return true;
  const cleaned = raw.replace(/\u0640/g, '').replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ').trim();
  return PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'));
}
function foldAllDigits(value) {
  return foldDigits(String(value).normalize('NFKC'));
}
function canonicalKey(text) {
  // Tatweel and a trailing dot cannot split one note into two.
  return foldAllDigits(text).toLowerCase().replace(/\u0640/g, '').replace(/\s+/g, '').replace(/\.+$/, '').replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}
function flagOn(value) { return value === true || value === 1 || (typeof value === 'string' && ['true', 'yes', 'on', '1', 'haan', 'ہاں', 'جی ہاں'].includes(value.trim().toLowerCase().replace(/[.!,]+$/, ''))); }
function statusWord(value) {
  return typeof value === 'string' ? foldAllDigits(value).toLowerCase().replace(/[^a-z]+/g, ' ').trim() : '';
}
function isGone(raw) {
  for (const key of ['deleted', 'archived', 'voided', 'cancelled', 'canceled', 'removed']) if (flagOn(safeGet(raw, key))) return true;
  // Both fields are read: a live-looking status must never hide a
  // deleted state behind it (and the other way round).
  for (const key of ['status', 'state']) {
    if (['deleted', 'cancelled', 'canceled', 'void', 'voided', 'archived', 'removed', 'trashed', 'opted out', 'inactive'].includes(statusWord(safeGet(raw, key)))) return true;
    if (text(safeGet(raw, key)) === 'حذف') return true;
  }
  return false;
}
// A placeholder in the first field must not hide a real fallback.
function pickDisplay(raw, keys) {
  const texts = keys.map((key) => displayText(safeGet(raw, key)));
  return texts.find((t) => t !== '' && !isPlaceholder(t)) ?? texts.find((t) => t !== '') ?? '';
}


// Urdu/Arabic-Indic digits read as the same number the owner typed.
function foldDigits(value) {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 1776 ? code - 1776 : code - 1632);
  });
}

// Display words: bidi/control marks stripped, whitespace collapsed,
// so one vendor spelled with double spaces stays one vendor.
function displayText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// An identity never carries whitespace, control or bidi marks, and
// is never so long it truncates into another note's id.
function validIdentity(value, max) {
  return value.length >= 1 && value.length <= max
    && !/[\s\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/.test(value);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Dot/slash dates and a space/lower-t datetime are the same
// calendar date; canonical form is YYYY-MM-DD.
function canonicalVendorDate(value) {
  if (typeof value !== 'string') return '';
  const folded = foldAllDigits(value).trim();
  const raw = folded.slice(0, 10).replace(/[/.]/g, '-') + folded.slice(10);
  if (raw.length > 10) {
    const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(raw.slice(10));
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return '';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.slice(0, 10));
  if (!match) return '';
  const year = Number(match[1]);
  if (year < 1000) return '';
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return '';
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit ? raw.slice(0, 10) : '';
}
/** Strict calendar date that really exists (dot/slash spellings read). */
export function validVendorPaymentDueDate(value) {
  return canonicalVendorDate(value) !== '';
}

/** Whole rupees only: a number that is an integer, or a string of digits, or null. */
function wholeRupees(value) {
  // Absurd figures never become money (same 1e12 cap as the other
  // Dues modules); currency words and a leading + are the same
  // whole rupees, grouped commas stay refused (pinned).
  if (typeof value === 'number') return Number.isSafeInteger(value) && Math.abs(value) <= 1e12 ? value : null;
  if (typeof value === 'string') {
    const folded = foldAllDigits(value).trim()
      .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '').replace(/^\+(?=\d)/, '');
    if (!/^\d+$/.test(folded)) return null;
    const num = Number(folded);
    return Number.isSafeInteger(num) && num <= 1e12 ? num : null;
  }
  return null;
}

/**
 * Status folds from plain spellings. A missing or unclear
 * status reads as due, because a payment nobody has looked
 * at yet is still due.
 */
export function foldVendorPaymentDueStatus(value) {
  const word = statusWord(value);
  if (['seen', 'noted', 'acknowledged', 'acknowledge', 'read', 'reviewed'].includes(word)) return 'seen';
  if (['settled', 'paid', 'done', 'closed', 'cleared', 'paid in full', 'fully paid', 'payment done', 'payment received'].includes(word)) return 'settled';
  return 'due';
}

/**
 * One vendor payment due note, or null when half-formed. A
 * note needs an id, a vendor, a whole-rupee amount of at
 * least one rupee, and a strict due date. The schedule
 * reference is plain words and optional. The status folds
 * from plain spellings and defaults to due. Unknown fields
 * are dropped; the input is never mutated.
 */
export function normalizeVendorPaymentDue(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rawId = safeGet(raw, 'id');
  const id = typeof rawId === 'number' && Number.isSafeInteger(rawId) ? String(rawId) : foldAllDigits(text(rawId));
  const vendor = pickDisplay(raw, ['vendor', 'name']);
  const amount = wholeRupees(safeGet(raw, 'amount'));
  const dueDate = canonicalVendorDate(text(safeGet(raw, 'dueDate')));
  const scheduleRef = pickDisplay(raw, ['scheduleRef', 'ref', 'reference']);
  if (!validIdentity(id, 100) || isPlaceholder(id)) return null;
  if (!vendor || vendor.length > 200 || isPlaceholder(vendor)) return null;
  if (scheduleRef.length > 200 || (scheduleRef !== '' && isPlaceholder(scheduleRef))) return null;
  // A deleted/cancelled note never resurrects as due, and a
  // present non-word status is corrupt, not a plain spelling.
  for (const key of ['status', 'state']) {
    const rawWord = safeGet(raw, key);
    if (rawWord !== undefined && rawWord !== null && rawWord !== '' && typeof rawWord !== 'string') return null;
  }
  if (isGone(raw)) return null;
  if (amount === null || amount < 1) return null;
  if (!validVendorPaymentDueDate(dueDate)) return null;
  // Both fields are read: settled in either field is settled, seen
  // in either is seen; a due-looking status cannot hide the state.
  const folded = [foldVendorPaymentDueStatus(safeGet(raw, 'status')), foldVendorPaymentDueStatus(safeGet(raw, 'state'))];
  return {
    id,
    vendor,
    amount,
    dueDate,
    scheduleRef,
    status: folded.includes('settled') ? 'settled' : folded.includes('seen') ? 'seen' : 'due',
  };
}

/** Normalised due notes only; a duplicate id is never rewritten, the first stays. */
export function normalizeVendorPaymentDueList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    let note = null;
    try { note = normalizeVendorPaymentDue(raw); } catch { note = null; }
    const key = note ? canonicalKey(note.id) : '';
    if (!note || seen.has(key)) continue;
    seen.add(key);
    out.push(note);
  }
  return out;
}

export function findVendorPaymentDue(list, id) {
  const clean = normalizeVendorPaymentDueList(list);
  const wanted = canonicalKey(typeof id === 'number' ? String(id) : text(id));
  if (!wanted) return null;
  return clean.find((note) => canonicalKey(note.id) === wanted) ?? null;
}

/**
 * Record a due note. Refused when half-formed or when its id
 * is already recorded — the first note for an id always stays.
 */
export function recordVendorPaymentDue(list, raw) {
  const clean = normalizeVendorPaymentDueList(list);
  const note = normalizeVendorPaymentDue(raw);
  if (!note) return clean;
  if (clean.some((item) => canonicalKey(item.id) === canonicalKey(note.id))) return clean;
  return [...clean, note];
}

export function removeVendorPaymentDue(list, id) {
  const clean = normalizeVendorPaymentDueList(list);
  const wanted = canonicalKey(typeof id === 'number' ? String(id) : text(id));
  if (!wanted) return clean;
  return clean.filter((note) => canonicalKey(note.id) !== wanted);
}

/**
 * Mark a due note seen. Only the note's own status changes,
 * and only from due to seen — a settled note stays settled,
 * because a payment already made is not unmade by looking
 * at the note again. No bill, payment, or schedule record
 * is touched.
 */
export function markVendorPaymentDueSeen(list, id) {
  const clean = normalizeVendorPaymentDueList(list);
  const wanted = canonicalKey(typeof id === 'number' ? String(id) : text(id));
  if (!wanted) return clean;
  return clean.map((note) => (
    canonicalKey(note.id) === wanted && note.status === 'due' ? { ...note, status: 'seen' } : note
  ));
}

/**
 * Mark a due note settled. Only the note's own status changes
 * to settled. No bill, payment, or schedule record is touched
 * — the payment itself goes through its own existing flow.
 */
export function markVendorPaymentDueSettled(list, id) {
  const clean = normalizeVendorPaymentDueList(list);
  const wanted = canonicalKey(typeof id === 'number' ? String(id) : text(id));
  if (!wanted) return clean;
  return clean.map((note) => (
    canonicalKey(note.id) === wanted ? { ...note, status: 'settled' } : note
  ));
}

/** Due notes by due date, then vendor, then id, so the same list always reads the same way. */
export function vendorPaymentDuesSorted(list) {
  const clean = normalizeVendorPaymentDueList(list);
  return [...clean].sort((a, b) => {
    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    if (canonicalKey(a.vendor) !== canonicalKey(b.vendor)) return canonicalKey(a.vendor) < canonicalKey(b.vendor) ? -1 : 1;
    const ai = a.id.split(/(\d+)/), bi = b.id.split(/(\d+)/);
    for (let i = 0; i < Math.max(ai.length, bi.length); i += 1) {
      const x = ai[i] ?? '', y = bi[i] ?? '';
      if (x === y) continue;
      if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y);
      return x < y ? -1 : 1;
    }
    return 0;
  });
}

/** The next due note that is not settled yet, or null when none is outstanding. */
export function vendorPaymentDueNext(list) {
  const open = vendorPaymentDuesSorted(list).filter((note) => note.status !== 'settled');
  return open.length ? open[0] : null;
}

/** Due notes for one vendor, in due-date order; the vendor match is case-insensitive. */
export function vendorPaymentDuesForVendor(list, vendor) {
  const wanted = canonicalKey(displayText(vendor));
  if (!wanted) return [];
  return vendorPaymentDuesSorted(list).filter(
    (note) => canonicalKey(note.vendor) === wanted,
  );
}

/** Vendor names in first-seen spelling, A-Z, so the vendor view stays tidy. */
export function vendorPaymentDueVendors(list) {
  const clean = normalizeVendorPaymentDueList(list);
  const seen = new Map();
  for (const note of clean) {
    const key = canonicalKey(note.vendor);
    if (!seen.has(key)) seen.set(key, note.vendor);
  }
  return [...seen.values()].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
}

/**
 * Overdue notes: due before the caller-supplied as-of
 * date and not settled yet. The as-of date is supplied by
 * the caller, never read from a clock. An invalid as-of date
 * means no note is overdue.
 */
export function vendorPaymentDuesOverdue(list, asOfDate) {
  if (!validVendorPaymentDueDate(asOfDate)) return [];
  const asOf = canonicalVendorDate(text(asOfDate));
  return vendorPaymentDuesSorted(list).filter(
    (note) => note.status !== 'settled' && note.dueDate < asOf,
  );
}

export function vendorPaymentDueSummaryText(list, asOfDate) {
  const clean = normalizeVendorPaymentDueList(list);
  if (clean.length === 0) return 'No vendor payment due notes recorded.';
  const word = clean.length === 1 ? 'note' : 'notes';
  const due = clean.filter((note) => note.status === 'due').length;
  const seen = clean.filter((note) => note.status === 'seen').length;
  const settled = clean.filter((note) => note.status === 'settled').length;
  const overdue = vendorPaymentDuesOverdue(clean, asOfDate).length;
  const next = vendorPaymentDueNext(clean);
  const nextText = next
    ? ` Next due: ${next.vendor}, Rs ${next.amount}, due ${next.dueDate}.`
    : ' Nothing outstanding.';
  return `${clean.length} vendor payment due ${word} recorded: ${due} due, ${seen} seen, ${settled} settled, ${overdue} overdue.${nextText}`;
}

/** Plain-words text for one due note: vendor, amount, due date, schedule reference, and status. */
export function vendorPaymentDueEntryText(note) {
  const clean = normalizeVendorPaymentDue(note);
  if (!clean) return 'No vendor payment due note recorded.';
  const ref = clean.scheduleRef ? `, schedule ${clean.scheduleRef}` : '';
  return `${clean.dueDate} — ${clean.vendor}, Rs ${clean.amount}${ref}, ${clean.status}.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function vendorPaymentDueEntryHtml(note) {
  const clean = normalizeVendorPaymentDue(note);
  if (!clean) return '<p>No vendor payment due note recorded.</p>';
  return `<p>${escapeHtml(vendorPaymentDueEntryText(clean))}</p>`;
}

export function vendorPaymentDueAllHtml(list) {
  const rows = vendorPaymentDuesSorted(list);
  if (!rows.length) return '<p>No vendor payment due notes recorded.</p>';
  return `<ul>${rows.map((note) => `<li>${escapeHtml(vendorPaymentDueEntryText(note))}</li>`).join('')}</ul>`;
}

export function vendorPaymentDuesOverdueHtml(list, asOfDate) {
  const rows = vendorPaymentDuesOverdue(list, asOfDate);
  if (!rows.length) return '<p>No overdue vendor payments.</p>';
  return `<ul>${rows.map((note) => `<li>${escapeHtml(vendorPaymentDueEntryText(note))}</li>`).join('')}</ul>`;
}

export function vendorPaymentDuesForVendorHtml(list, vendor) {
  const rows = vendorPaymentDuesForVendor(list, vendor);
  if (!rows.length) return '<p>No vendor payment due notes for this vendor.</p>';
  return `<ul>${rows.map((note) => `<li>${escapeHtml(vendorPaymentDueEntryText(note))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  const str = String(value);
  // A cell starting = + - @ | % is a spreadsheet formula, not words.
  const safe = /^[=+\-@|%]/.test(str.trimStart()) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function vendorPaymentDueCsv(list) {
  const rows = vendorPaymentDuesSorted(list);
  const lines = ['"id","vendor","amount","due date","schedule reference","status"'];
  for (const note of rows) {
    lines.push([
      csvCell(note.id),
      csvCell(note.vendor),
      csvCell(note.amount),
      csvCell(note.dueDate),
      csvCell(note.scheduleRef),
      csvCell(note.status),
    ].join(','));
  }
  return lines.join('\n');
}

export function vendorPaymentDueFilename() {
  return 'vendor-payment-dues.csv';
}
