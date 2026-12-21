// Plan 38 — One-time bill extension (operator-recorded grace, with reason).
//
// A customer who asks for a few extra days gets an informal yes that
// lives in no record, so the next operator treats them as simply
// overdue and the chase restarts unfairly. This module is the record
// for that yes — and nothing more:
//
//   - one extension record per bill: extended due date, reason, and
//     who granted it, for one bill at a time;
//   - the extension changes no amount, creates no Waada promise
//     (Plan O tracks promises separately), and never alters any
//     other bill;
//   - the reminder ladder (Plan 12) pauses for that bill until the
//     extended date passes: while paused the bill is not on the
//     ladder at all, and once the extended date has passed the bill
//     returns to the ladder with the extended date as its due date
//     (days overdue counted from the extended date, not the
//     original — the grace shifts the date, it does not erase it);
//   - an extension cannot be granted twice on the same bill without
//     an operator note explaining why: a second grant with no note
//     is refused and the stored list is unchanged; a second grant
//     with a note is recorded alongside the first, and the latest
//     grant is the active one.
//
// What this module never holds: no amount field, no payment-ledger
// field, no Waada field, no service-state field. Granting an
// extension writes one extension record and nothing else; the bill
// itself is never rewritten — the wiring only ever reads the bill's
// stored due date as the original.
//
// Pure and self-contained: every helper takes plain data and returns
// new data. The caller owns storage (the app keeps extensions in
// their own store); nothing here touches storage, a bill, a payment,
// or a Waada record. A bill is identified by customer id plus bill
// month (the app's bill key); a bill id is accepted as a fallback
// when no month is supplied, and when both sides carry a bill id
// that id decides the match. Urdu-digit dates and months read and
// store as ASCII; an archived or cancelled extension record is
// retired and never pauses the ladder.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
// Bidi controls and zero-width marks can forge a second line or hide
// a spelling variant of the same id; they never survive cleaning.
const INVISIBLE_RE = /[\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFE0E\uFE0F\uFEFF]/g;

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Text that can be shown or matched: a string, or a finite number
// kept as its digits (numeric ids are real ids). A boolean, object,
// or array is never text — it must not become "true" or
// "[object Object]". Whitespace, newlines included, collapses to
// one space so a reason cannot forge a second record line.
const text = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();
};

const foldKey = (value) => text(value).toLowerCase();

// Stored backup shapes: a compound placeholder ("N/A - unknown") is
// no value at all, while a pure Urdu name or reason never is. The
// n/a token is folded first so its letters cannot escape as a name.
const PLACEHOLDER_TOKENS = new Set(['na', 'unknown', 'none', 'null', 'nil', 'tbd', 'missing', 'blank', 'empty', 'x', 'xx', 'xxx', 'not', 'recorded', 'available', 'given', 'no', 'name', 'customer', 'id', 'bill']);
function isPlaceholderText(value) {
  const cleaned = foldDigits(String(value ?? '').normalize('NFKC')).toLowerCase().replace(/n\s*\/\s*a/g, ' na ');
  const tokens = cleaned.split(/[^a-z0-9\u0600-\u06FF]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token));
}
function safeGet(value, key) {
  try { return value?.[key]; } catch { return undefined; }
}
// Canonical id matching: "#C-001", "c 001" and "c001" are one id;
// the stored spelling itself is never rewritten.
function canonicalIdKey(value) {
  const compact = foldDigits(String(value ?? '').normalize('NFKC')).toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return compact.replace(/^([a-z\u0600-\u06FF]*)0+(\d.*)$/, '$1$2');
}
function isArchivedWord(value) {
  const cleaned = String(value ?? '').normalize('NFKC').toLowerCase().replace(/[.!\s]+$/g, '').trim();
  return ['archived', 'cancelled', 'canceled', 'منسوخ', 'محفوظ'].includes(cleaned);
}
function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'haan', 'archived', 'cancelled', 'canceled', 'منسوخ'].includes(value.normalize('NFKC').trim().toLowerCase().replace(/[.!]+$/g, ''));
}

function firstText(value, keys) {
  for (const key of keys) {
    const cleaned = text(safeGet(value, key));
    if (cleaned && !isPlaceholderText(cleaned)) return cleaned;
  }
  return '';
}
function firstStoredDate(value, keys) {
  for (const key of keys) {
    const raw = safeGet(value, key);
    if (isPlaceholderText(text(raw))) continue;
    const date = storedDate(raw);
    if (date) return date;
  }
  return null;
}


function isArchivedRecord(value) {
  if (!value || typeof value !== 'object') return false;
  if (isTruthyFlag(safeGet(value, 'archived'))) return true;
  return isArchivedWord(text(safeGet(value, 'status'))) || isArchivedWord(text(safeGet(value, 'state')));
}

/** A real calendar date as ASCII YYYY-MM-DD, or null (2026-02-30 is rejected, never guessed). Urdu digits fold to ASCII. */
function canonicalDate(value) {
  const cleaned = foldDigits(text(value));
  if (!DATE_RE.test(cleaned)) return null;
  const parsed = new Date(`${cleaned}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === cleaned
    ? cleaned
    : null;
}

export function isValidBillExtensionDate(value) {
  return canonicalDate(value) !== null;
}

// A stored date may carry dot/slash separators or a time part; it
// reads back as the same calendar day. The strict validator above
// stays ISO-only, and an impossible day is still refused.
function storedDate(value) {
  const cleaned = foldDigits(text(value));
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/.exec(cleaned);
  if (!match) return null;
  return canonicalDate(`${match[1]}-${match[2]}-${match[3]}`);
}
function storedMonth(value) {
  const cleaned = foldDigits(text(value));
  const match = /^(\d{4})[-/.](0[1-9]|1[0-2])$/.exec(cleaned);
  return match ? `${match[1]}-${match[2]}` : null;
}

/** A real bill month as ASCII YYYY-MM, or null. Urdu digits fold to ASCII. */
function canonicalMonth(value) {
  return storedMonth(value);
}

/** Whole days between two valid dates (later − earlier); null when either is invalid. */
export function billExtensionDaysBetween(earlier, later) {
  const a = storedDate(earlier);
  const b = storedDate(later);
  if (!a || !b) return null;
  return Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000);
}

/**
 * The stable key for one bill: customer id plus bill month, or plus
 * bill id when no valid month is supplied. Case and spacing fold,
 * so a case variant of the same customer is the same bill, never a
 * second-grant bypass. An empty key means the record cannot
 * identify a bill and is rejected by normalisation.
 */
export function billExtensionKey(ref) {
  const customerId = canonicalIdKey(firstText(ref, ['customerId', 'customer']));
  const month = canonicalMonth(safeGet(ref, 'billMonth')) || canonicalMonth(safeGet(ref, 'month'));
  const billId = canonicalIdKey(firstText(ref, ['billId', 'bill']));
  if (!customerId) return '';
  if (month) return `${customerId}|${month}`;
  if (billId) return `${customerId}|${billId}`;
  return '';
}

// Same bill? The customer must match folded; when both sides carry
// a bill id the id decides (a record stored by id still matches a
// lookup carrying month plus id, and the other way round); otherwise
// the bill month decides.
function matchesBill(entry, ref) {
  if (!entry || !ref) return false;
  const customerId = canonicalIdKey(firstText(ref, ['customerId', 'customer']));
  if (!customerId || canonicalIdKey(entry.customerId) !== customerId) return false;
  const entryBillId = canonicalIdKey(entry.billId);
  const refBillId = canonicalIdKey(firstText(ref, ['billId', 'bill']));
  if (entryBillId && refBillId) return entryBillId === refBillId;
  const entryMonth = canonicalMonth(entry.billMonth);
  const refMonth = canonicalMonth(safeGet(ref, 'billMonth')) || canonicalMonth(safeGet(ref, 'month'));
  if (entryMonth && refMonth) return entryMonth === refMonth;
  return false;
}

/**
 * One normalised extension record, or null when it cannot be one:
 * a missing customer id, a bill with neither a real month nor an
 * id, an invalid original or extended date, an extended date that
 * is not later than the original (grace only ever moves a date
 * forward), a blank reason, or an archived/cancelled record is
 * rejected outright, never stored half-formed. An unreal month
 * (2026-13, free text) falls back to the bill id when one is
 * present. Who granted it and when are optional: missing values
 * stay null, never an invented name or date; a granted-at that is
 * not a real date (or a datetime starting with one) stays null
 * instead of being stored as free text. A second-grant note, when
 * supplied, is kept.
 */
export function normalizeBillExtension(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (isArchivedRecord(value)) return null;
  const customerId = firstText(value, ['customerId', 'customer']);
  const billMonth = canonicalMonth(safeGet(value, 'billMonth')) || canonicalMonth(safeGet(value, 'month'));
  const billId = firstText(value, ['billId', 'bill']);
  if (!customerId || (!billMonth && !billId)) return null;
  const originalDueDate = firstStoredDate(value, ['originalDueDate', 'originalDue', 'dueDate']);
  const extendedDueDate = firstStoredDate(value, ['extendedDueDate', 'extendedDue', 'newDueDate']);
  if (!originalDueDate || !extendedDueDate) return null;
  if (billExtensionDaysBetween(originalDueDate, extendedDueDate) <= 0) return null;
  const reason = firstText(value, ['reason', 'reasonNote']);
  if (!reason) return null;
  const grantedAtRaw = foldDigits(text(safeGet(value, 'grantedAt')));
  const grantedAt = storedDate(grantedAtRaw)
    || (/^\d{4}-\d{2}-\d{2}[T ]/.test(grantedAtRaw) && canonicalDate(grantedAtRaw.slice(0, 10)) ? grantedAtRaw : null);
  return {
    customerId,
    billMonth: billMonth || null,
    billId: billId || null,
    originalDueDate,
    extendedDueDate,
    reason,
    grantedBy: firstText(value, ['grantedBy', 'by', 'operator']) || null,
    grantedAt,
    secondNote: firstText(value, ['secondNote', 'secondExtensionNote']) || null,
  };
}

/**
 * Normalised copies of a stored list; invalid and archived entries
 * are dropped, an exact duplicate record is counted once, and
 * inputs are never mutated.
 */
export function normalizeBillExtensions(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    const normalized = normalizeBillExtension(entry);
    if (!normalized) continue;
    const fingerprint = JSON.stringify({ ...normalized, customerId: canonicalIdKey(normalized.customerId), billId: canonicalIdKey(normalized.billId) });
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    out.push(normalized);
  }
  return out;
}

/** All extensions granted for one bill, in grant order. */
export function extensionsForBill(extensions, ref) {
  if (!billExtensionKey(ref)) return [];
  return normalizeBillExtensions(extensions).filter((entry) => matchesBill(entry, ref));
}

/** The active extension for one bill: the latest grant, or null when none exists. */
export function activeBillExtension(extensions, ref) {
  const matches = extensionsForBill(extensions, ref);
  return matches.length > 0 ? matches[matches.length - 1] : null;
}

/**
 * Grant an extension. Returns { extensions, granted, refusal }:
 * - an invalid record is refused ('invalid') and the list is unchanged;
 * - an exact replay of a grant already stored is already granted:
 *   the list is unchanged and nothing is counted twice;
 * - a second grant on the same bill without an operator note is
 *   refused ('second-extension-needs-note') and the list is unchanged;
 * - a first grant, or a second grant carrying a note (either in the
 *   record's secondNote or in options.secondExtensionNote), is
 *   appended and granted.
 * The returned list is always a new array; the input is never mutated.
 */
export function grantBillExtension(extensions, record, options = {}) {
  const list = normalizeBillExtensions(extensions);
  const normalized = normalizeBillExtension(record);
  if (!normalized) return { extensions: list, granted: false, refusal: 'invalid' };
  const rawNote = text(safeGet(options, 'secondExtensionNote'));
  const note = (rawNote && !isPlaceholderText(rawNote) ? rawNote : '') || normalized.secondNote;
  if (note) normalized.secondNote = note;
  const fingerprint = (entry) => JSON.stringify({ ...entry, customerId: canonicalIdKey(entry.customerId), billId: canonicalIdKey(entry.billId) });
  if (list.some((entry) => fingerprint(entry) === fingerprint(normalized))) {
    return { extensions: list, granted: true, refusal: null };
  }
  const existing = list.filter((entry) => matchesBill(entry, normalized));
  if (existing.length > 0 && !note) {
    return { extensions: list, granted: false, refusal: 'second-extension-needs-note' };
  }
  return { extensions: [...list, normalized], granted: true, refusal: null };
}

/**
 * The ladder position of one bill under its active extension:
 * - no extension: { paused: false, dueDate: the bill's own due date };
 * - extension active and today on or before the extended date: the
 *   bill is paused — { paused: true, dueDate: extended date };
 * - extended date already passed: the bill is back on the ladder
 *   with the extended date as its due date.
 * An invalid today date pauses nothing and changes nothing. An
 * unreal own due date reads as null, never as a ladder date.
 */
export function ladderPositionForBill(bill, extensions, today) {
  const ownDueDate = storedDate(safeGet(bill, 'dueDate'));
  const extension = activeBillExtension(extensions, bill);
  // An archived or cancelled bill never returns to the ladder,
  // extension or not: paused here means "do not chase".
  if (isArchivedRecord(bill)) {
    return { paused: true, dueDate: extension?.extendedDueDate ?? ownDueDate, extension };
  }
  if (!extension) return { paused: false, dueDate: ownDueDate, extension: null };
  const day = storedDate(today);
  if (!day) return { paused: false, dueDate: ownDueDate, extension };
  if (day <= extension.extendedDueDate) {
    return { paused: true, dueDate: extension.extendedDueDate, extension };
  }
  return { paused: false, dueDate: extension.extendedDueDate, extension };
}

/** True only while the ladder must pause for this bill (extension active, extended date not yet passed). */
export function isLadderPausedForBill(bill, extensions, today) {
  return ladderPositionForBill(bill, extensions, today).paused;
}

/**
 * Apply extensions to a ladder bill list (Plan 12 input shape:
 * { customerId, billMonth, dueDate, ... }):
 * - paused bills are removed from `bills` and listed in `paused`;
 * - bills past their extended date keep their row, with dueDate
 *   replaced by the extended date and the original date preserved
 *   as originalDueDate;
 * - bills with no extension pass through unchanged;
 * - a corrupt row (not a plain object) is skipped, never turned
 *   into a character-spread row, and a duplicate bill row (same
 *   customer and month/id, case folded) is counted once, so one
 *   bill is never chased or paused twice.
 * Returns { bills, paused, counts }; inputs are never mutated.
 * An invalid today date returns the bills unchanged with nothing paused.
 */
export function applyExtensionsToBills(bills, extensions, today) {
  const counts = { total: 0, paused: 0, extended: 0, unaffected: 0 };
  const list = Array.isArray(bills) ? bills : [];
  const out = [];
  const paused = [];
  const seenBills = new Set();
  const day = storedDate(today);
  for (const bill of list) {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
    if (isArchivedRecord(bill)) continue;
    const key = billExtensionKey(bill);
    if (key) {
      if (seenBills.has(key)) continue;
      seenBills.add(key);
    }
    counts.total += 1;
    if (!day) {
      out.push({ ...bill });
      counts.unaffected += 1;
      continue;
    }
    const position = ladderPositionForBill(bill, extensions, day);
    if (!position.extension) {
      out.push({ ...bill });
      counts.unaffected += 1;
    } else if (position.paused) {
      paused.push({ ...bill, extension: position.extension });
      counts.paused += 1;
    } else {
      out.push({
        ...bill,
        dueDate: position.dueDate,
        originalDueDate: position.extension.originalDueDate,
        billExtension: position.extension,
      });
      counts.extended += 1;
    }
  }
  return { bills: out, paused, counts };
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatDate(value) {
  const day = storedDate(value);
  if (!day) return '';
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

// A spreadsheet must never run a stored cell as a formula, and a
// carriage return must never split one record into two rows.
function csvCell(value) {
  let str = String(value ?? '');
  if (/^\s*[=+\-@|%]/.test(str)) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// A name only from the caller's own map: a customer id like
// "toString" must show the id, never an inherited function, and a
// non-text name is ignored rather than printed as an object.
function displayName(names, customerId) {
  if (names && typeof names === 'object' && Object.prototype.hasOwnProperty.call(names, customerId)) {
    const name = text(names[customerId]);
    if (name) return name;
  }
  return customerId;
}

export function billExtensionSummaryText(extensions, today) {
  const list = normalizeBillExtensions(extensions);
  if (list.length === 0) return 'No bill extensions recorded.';
  const day = storedDate(today);
  const paused = day
    ? list.filter((entry) => day <= entry.extendedDueDate).length
    : 0;
  const bills = list.filter(
    (entry, index) => !list.slice(0, index).some((earlier) => matchesBill(earlier, entry)),
  ).length;
  return `${list.length} extension${list.length === 1 ? '' : 's'} on ${bills} bill${bills === 1 ? '' : 's'}${paused > 0 ? ` — ${paused} currently pausing the reminder ladder` : ''}.`;
}

export function billExtensionFilename(today) {
  const day = canonicalDate(today) || 'unknown-date';
  return `bill-extensions-${day}.csv`;
}

export function billExtensionHtml(extensions, { names = {}, today = null } = {}) {
  const list = normalizeBillExtensions(extensions);
  if (list.length === 0) return '<p class="empty-state">No bill extensions recorded.</p>';
  const day = storedDate(today);
  const rows = list.map((entry) => {
    const name = displayName(names, entry.customerId);
    const status = !day
      ? 'Extension recorded'
      : day <= entry.extendedDueDate
        ? 'Ladder paused until extended date'
        : 'Extended date passed — back on the ladder';
    return `<tr><td><strong>${escapeHtml(name)}</strong><br><small>${escapeHtml(entry.billMonth || entry.billId || '')}</small></td><td>${escapeHtml(formatDate(entry.originalDueDate))}</td><td><strong>${escapeHtml(formatDate(entry.extendedDueDate))}</strong></td><td>${escapeHtml(entry.reason)}${entry.secondNote ? `<br><small>Second grant note: ${escapeHtml(entry.secondNote)}</small>` : ''}</td><td>${escapeHtml(entry.grantedBy || 'Not recorded')}${entry.grantedAt ? `<br><small>${escapeHtml(entry.grantedAt)}</small>` : ''}</td><td><small>${escapeHtml(status)}</small></td></tr>`;
  }).join('');
  return `<table class="bill-extension-table"><thead><tr><th>Customer / bill</th><th>Original due date</th><th>Extended due date</th><th>Reason</th><th>Granted by</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function billExtensionCsv(extensions, { names = {} } = {}) {
  const lines = ['Customer, Customer name, Bill month, Bill id, Original due date, Extended due date, Reason, Granted by, Granted at, Second grant note'];
  for (const entry of normalizeBillExtensions(extensions)) {
    const name = displayName(names, entry.customerId);
    lines.push([
      csvCell(entry.customerId),
      csvCell(name === entry.customerId ? '' : name),
      csvCell(entry.billMonth || ''),
      csvCell(entry.billId || ''),
      csvCell(entry.originalDueDate),
      csvCell(entry.extendedDueDate),
      csvCell(entry.reason),
      csvCell(entry.grantedBy || ''),
      csvCell(entry.grantedAt || ''),
      csvCell(entry.secondNote || ''),
    ].join(','));
  }
  return lines.join('\n');
}
