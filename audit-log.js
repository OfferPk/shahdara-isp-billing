// Plan 31 (Plan 1-100) — Operator action audit log (who did what, when).
//
// When a record changes, nobody can answer who changed it and when, so
// a correction, void, or archive is argued from memory. This module is
// the cross-cutting who-did-it log: a read-only, append-only list of
// operator actions that already exist — payment recorded, voided,
// corrected, customer archived/unarchived, Waada set, concession
// applied — each with date, time, action, and the record affected.
//
// Scope fence, stated plainly:
//   - This is the log only. It never changes any money total, never
//     writes, edits, or voids a payment, bill, Waada, or customer
//     record, and never re-derives a balance. The caller supplies
//     every entry; the module only validates, appends, and filters.
//   - It is NOT Plan K's per-payment correctionHistory (the detailed
//     record of what changed on one payment) and NOT Plan H's markup
//     audit. A void or correction entry here points at its detailed
//     record (payment id + month) instead of replacing it: the detail
//     still lives where it always lived, and this entry says when
//     the action happened and which record it touched.
//   - It is import-free (like campaign-planner.js and
//     coverage-register.js): the caller supplies every entry and the
//     module never reads storage, the clock, or the network, and
//     never mutates an input.
//   - Entries are append-only by construction: there is no remove,
//     no edit, and no rewrite helper in this module. The wiring
//     exposes no edit or delete control either, so a logged action
//     cannot be edited or deleted from the app.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed). A timestamp is an ISO-style
//     YYYY-MM-DDTHH:MM string, optionally with seconds, fractional
//     seconds, and a Z suffix (as produced by Date.toISOString()).
//     The entry's date and time are derived from that timestamp,
//     never from a second, possibly disagreeing, date field.
//   - An entry with an unknown action, a blank record reference, or
//     an invalid timestamp is rejected (null / list unchanged),
//     never silently repaired or stored half-formed. The operator
//     who acted is caller-supplied: when the app has no operator
//     identity to supply, it stays null and renders as
//     "Not recorded", never as an invented name.

export const AUDIT_LOG_STORAGE_KEY = 'shahdara_operator_audit_log_v1';

export const AUDIT_ACTIONS = Object.freeze([
  { value: 'payment_recorded', label: 'Payment recorded' },
  { value: 'payment_voided', label: 'Payment voided' },
  { value: 'payment_corrected', label: 'Payment corrected' },
  { value: 'customer_archived', label: 'Customer archived' },
  { value: 'customer_unarchived', label: 'Customer unarchived' },
  { value: 'waada_set', label: 'Waada set' },
  { value: 'concession_applied', label: 'Concession applied' },
  // Plan 33 adds the eighth action: an operator-mode switch is an
  // operator action worth auditing, recorded by the mode wiring.
  { value: 'mode_switched', label: 'Operator mode switched' },
  // Plan 54 adds the ninth action: Plan 54 acceptance requires
  // every emergency-contact edit to be logged here, recorded by
  // the emergency-card wiring. No other Plan 31 behaviour changes.
  { value: 'emergency_contact_edited', label: 'Emergency contact edited' },
  // Plan 67 adds the tenth action: Plan 67 acceptance requires
  // a closed month to be reopened only by an owner-recorded
  // reason in this log, recorded by the month-close wiring.
  // No other Plan 31 behaviour changes.
  { value: 'month_close_reopened', label: 'Month close reopened' },
  // QC-8 adds the eleventh action: every field visit outcome
  // (route-sheet marks and QC-1 Field Mode marks alike, payments
  // included) leaves an audit trace, recorded by the route outcome
  // writer. A cleared mark writes nothing — a clear is not a visit.
  { value: 'field_visit', label: 'Field visit recorded' },
  // Mohalla Seed adds the twelfth action: the Clear All Record wipe
  // (payments + payment-derived only, Option A) writes one entry
  // AFTER it runs, so the wipe itself stays traceable — the audit
  // trail is the one record the wipe does not delete.
  { value: 'payment_records_cleared', label: 'Payment records cleared' },
  // Due manual-add (2026-12-16) adds the thirteenth action: a bakaya
  // added by hand from the due list leaves an audit trace, recorded
  // by the due-list manual-add wiring. No other Plan 31 behaviour
  // changes.
  { value: 'manual_baqaya_added', label: 'Manual bakaya added' },
]);

const ACTION_LABELS = new Map(AUDIT_ACTIONS.map((a) => [a.value, a.label]));

// Urdu/Arabic-Indic digits fold to ASCII everywhere a date, time,
// phone, id or amount-like reference can arrive typed on an Urdu
// keyboard, so the same entry never splits into two spellings.
function foldDigits(value) {
  return String(value).replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

// Strip forge characters (ZWSP, bidi controls, BOM, Arabic letter
// mark) and collapse whitespace including newlines, so one stored
// entry can never render or export as two rows. ZWNJ/ZWJ stay:
// Urdu spelling needs them.
function cleanText(value) {
  return foldDigits(value)
    .replace(/[\u200b\u200e\u200f\ufeff\u061c\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// One text field: strings and finite numbers (0 is a real id) are
// kept; null/undefined mean "not supplied" (''); booleans, objects
// and arrays are garbage and refuse the entry (null sentinel),
// never silently dropped into a half-formed log row.
function cleanField(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? cleanText(String(value)) : null;
  if (typeof value !== 'string') return null;
  return cleanText(value);
}

const PLACEHOLDERS = new Set(['null', 'undefined', 'n/a', 'na', 'none', '-', '—', 'not recorded']);
function cleanOptional(value) {
  const cleaned = cleanField(value);
  if (cleaned === null) return null;
  return PLACEHOLDERS.has(cleaned.toLowerCase()) ? '' : cleaned;
}

function canonicalActionKey(value) {
  return cleanText(value).toLowerCase().replace(/[\s-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}
const ACTION_ALIASES = new Map();
for (const a of AUDIT_ACTIONS) {
  ACTION_ALIASES.set(canonicalActionKey(a.value), a.value);
  ACTION_ALIASES.set(canonicalActionKey(a.label), a.value);
}
function canonicalAction(value) {
  if (typeof value !== 'string') return null;
  return ACTION_ALIASES.get(canonicalActionKey(value)) ?? null;
}

export function auditActionLabel(action) {
  const canonical = canonicalAction(action);
  return canonical ? ACTION_LABELS.get(canonical) : null;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validAuditDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanText(value));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth;
}

const TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2})[Tt](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?([Zz]|[+-]\d{2}:?\d{2})?$/;

export function validAuditTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match = TIMESTAMP_PATTERN.exec(cleanText(value));
  if (!match) return false;
  if (!validAuditDate(match[1])) return false;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = match[4] === undefined ? 0 : Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) return false;
  const zone = match[5];
  if (zone && zone.toLowerCase() !== 'z') {
    const digits = zone.slice(1).replace(':', '');
    const offHour = Number(digits.slice(0, 2));
    const offMinute = Number(digits.slice(2, 4));
    if (offHour > 14 || offMinute > 59 || (offHour === 14 && offMinute > 0)) return false;
  }
  return true;
}

function normalizeTimestamp(value) {
  const cleaned = cleanText(value);
  return cleaned.slice(0, 10) + 'T' + cleaned.slice(11).replace(/z$/, 'Z');
}

// Normalise one raw entry. Returns a fresh entry object, or null when
// the entry cannot honestly be logged (unknown action, blank record
// reference, invalid timestamp, garbage field types). Archived /
// opt-out / deleted flags on the customer never erase the trail:
// a customer_archived entry is exactly what this log exists for.
// Inputs are never mutated.
export function normalizeAuditEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const action = canonicalAction(raw.action);
  if (!action) return null;
  const recordRef = cleanField(raw.recordRef);
  if (!recordRef) return null;
  if (!validAuditTimestamp(raw.timestamp)) return null;
  const timestamp = normalizeTimestamp(raw.timestamp);
  const id = cleanField(raw.id);
  const customerId = cleanField(raw.customerId);
  const customerName = cleanOptional(raw.customerName);
  const detail = cleanOptional(raw.detail);
  const by = cleanOptional(raw.by);
  if (id === null || customerId === null || customerName === null || detail === null || by === null) return null;
  return {
    id,
    timestamp,
    date: timestamp.slice(0, 10),
    time: timestamp.slice(11, 16),
    action,
    recordRef,
    customerId,
    customerName,
    detail,
    by,
  };
}

function foldKey(value) {
  return cleanText(value).toLowerCase().replace(/\s+/g, ' ');
}
function idKey(row) {
  return row.id ? foldKey(row.id).replace(/\s/g, '') : '';
}
function contentKey(row) {
  const instant = Date.parse(row.timestamp);
  return JSON.stringify([Number.isNaN(instant) ? row.timestamp : instant, row.action,
    foldKey(row.recordRef), foldKey(row.customerId), foldKey(row.customerName),
    foldKey(row.detail), foldKey(row.by)]);
}
function naturalCompare(a, b) {
  const ax = String(a).split(/(\d+)/); const bx = String(b).split(/(\d+)/);
  for (let i = 0; i < Math.max(ax.length, bx.length); i += 1) {
    if (ax[i] === undefined) return -1;
    if (bx[i] === undefined) return 1;
    if (/^\d+$/.test(ax[i]) && /^\d+$/.test(bx[i])) {
      const diff = Number(ax[i]) - Number(bx[i]);
      if (diff) return diff;
    } else if (ax[i] !== bx[i]) return ax[i] < bx[i] ? -1 : 1;
  }
  return 0;
}

// A stored log is deduplicated (same id, or same exact content under
// a different id, counted once — first wins, history is never
// rewritten) and read back in chronological order, same-instant
// rows in natural id order.
export function normalizeAuditLog(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenContent = new Set();
  const rows = [];
  for (const raw of list) {
    const row = normalizeAuditEntry(raw);
    if (!row) continue;
    const ik = idKey(row);
    const ck = contentKey(row);
    if ((ik && seenIds.has(ik)) || seenContent.has(ck)) continue;
    if (ik) seenIds.add(ik);
    seenContent.add(ck);
    rows.push(row);
  }
  return rows
    .map((row, index) => ({ row, index, instant: Date.parse(row.timestamp) }))
    .sort((a, b) => {
      const ai = Number.isNaN(a.instant) ? 0 : a.instant;
      const bi = Number.isNaN(b.instant) ? 0 : b.instant;
      if (ai !== bi) return ai - bi;
      const byId = naturalCompare(foldKey(a.row.id), foldKey(b.row.id));
      return byId || a.index - b.index;
    })
    .map(({ row }) => row);
}

// Append one entry. A rejected entry leaves the list unchanged (the
// same array is returned); a valid entry returns the normalised,
// deduplicated log with the entry in chronological place, so raw or
// duplicate stored rows are never carried forward. A duplicate id or
// exact duplicate content adds nothing: append-only means the first
// record of an action stands.
export function appendAuditEntry(list, entry) {
  const base = Array.isArray(list) ? list : [];
  const normalised = normalizeAuditEntry(entry);
  if (!normalised) return base;
  return normalizeAuditLog([...base, normalised]);
}

function cleanFilterDate(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const cleaned = cleanText(String(value));
  if (validAuditDate(cleaned)) return cleaned;
  if (validAuditTimestamp(cleaned)) return cleaned.slice(0, 10);
  return '';
}

// Filter by action, date / inclusive range, customer, or record. An
// empty filter means all; an invalid date filter is ignored rather
// than matching nothing, so a mistyped filter never hides the whole
// log; a reversed range is read in the order the owner meant. An
// unknown action matches nothing. Returns a new array.
export function filterAuditEntries(list, { action = '', date = '', fromDate = '', toDate = '', customerId = '', recordRef = '' } = {}) {
  const rows = normalizeAuditLog(list);
  const wantedAction = cleanText(typeof action === 'string' ? action : '') ? canonicalAction(action) : '';
  const wantedDate = cleanFilterDate(date);
  let from = cleanFilterDate(fromDate);
  let to = cleanFilterDate(toDate);
  if (from && to && from > to) [from, to] = [to, from];
  const wantedCustomer = cleanField(customerId);
  const wantedRecord = cleanField(recordRef);
  return rows.filter((row) => {
    if (wantedAction === null) return false;
    if (wantedAction && row.action !== wantedAction) return false;
    if (wantedDate && row.date !== wantedDate) return false;
    if (from && row.date < from) return false;
    if (to && row.date > to) return false;
    if (wantedCustomer && foldKey(row.customerId) !== foldKey(wantedCustomer)) return false;
    if (wantedRecord && foldKey(row.recordRef) !== foldKey(wantedRecord)) return false;
    return true;
  });
}

export function auditSummary(list) {
  const rows = normalizeAuditLog(list);
  const byAction = {};
  for (const action of ACTION_LABELS.keys()) byAction[action] = 0;
  for (const row of rows) byAction[row.action] += 1;
  return { total: rows.length, byAction };
}

function cleanCount(value) {
  const n = typeof value === 'string' ? Number(cleanText(value)) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function auditSummaryText(summary) {
  if (!summary || typeof summary !== 'object') return 'No operator actions logged yet.';
  const byAction = summary.byAction && typeof summary.byAction === 'object' ? summary.byAction : null;
  const parts = byAction
    ? AUDIT_ACTIONS.filter((a) => cleanCount(byAction[a.value]) > 0)
      .map((a) => `${a.label}: ${cleanCount(byAction[a.value])}`)
    : [];
  const counted = byAction
    ? AUDIT_ACTIONS.reduce((sum, a) => sum + cleanCount(byAction[a.value]), 0)
    : 0;
  const total = counted > 0 ? counted : cleanCount(summary.total);
  if (total === 0) return 'No operator actions logged yet.';
  const head = `${total} action${total === 1 ? '' : 's'} logged`;
  return parts.length ? `${head} — ${parts.join(' · ')}` : head;
}

function escapeAuditHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function recordCell(row) {
  const identity = [row.customerName, row.customerId ? `(${row.customerId})` : '']
    .filter(Boolean).join(' ');
  return identity ? `${row.recordRef} · ${identity}` : row.recordRef;
}

export function auditHtml(entries) {
  const rows = normalizeAuditLog(entries);
  if (rows.length === 0) return '<p class="empty-state">No operator actions match these filters.</p>';
  return `<table class="audit-log-table"><thead><tr><th>Date</th><th>Time</th><th>Action</th><th>Record</th><th>Detail</th><th>By</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeAuditHtml(row.date)}</td><td>${escapeAuditHtml(row.time)}</td><td>${escapeAuditHtml(auditActionLabel(row.action))}</td><td>${escapeAuditHtml(recordCell(row))}</td><td>${escapeAuditHtml(row.detail || '—')}</td><td>${escapeAuditHtml(row.by || 'Not recorded')}</td></tr>`).join('')}</tbody></table>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  const formula = /^[=+\-@\t\r]/.test(text);
  if (formula) text = `'${text}`;
  return formula || /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function auditCsv(entries) {
  const rows = normalizeAuditLog(entries);
  const header = 'date,time,action,record,detail,by';
  const lines = rows.map((row) => [
    row.date,
    row.time,
    auditActionLabel(row.action),
    recordCell(row),
    row.detail,
    row.by,
  ].map(csvCell).join(','));
  return [header, ...lines].join('\n');
}

export function auditFilename(date = '') {
  const day = cleanFilterDate(date);
  return day ? `operator-audit-log-${day}.csv` : 'operator-audit-log.csv';
}
