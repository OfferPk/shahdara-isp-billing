// Plan 80 (Plan 1-100) — Equipment warranty and supplier return (RMA) log.
//
// A faulty ONU sent back to the supplier disappears into an
// untracked wait, so nobody knows its return reference, how long
// it has been away, or whether a replacement ever arrived. This
// module is that record: one return per faulty unit, with exactly
// one serial, one supplier, one reference field, and one status.
//
// The fences, stated plainly:
//   - The log itself creates no purchase, bill, or stock purchase
//     record, and it never changes any bill, payment, or customer
//     record. The stock register (Plan 51) and the connection
//     register (Plan 17) are linked by id only (connectionId,
//     where the operator supplies one). No stock or connection
//     record is read or rewritten here, and no stock count of any
//     kind is held here.
//   - Recording a replacement links the new serial on the same
//     record without deleting the faulty unit's history: the
//     original serial, fault note, supplier, and reference stay
//     on the record, and the record itself is never removed by
//     a status move.
//   - Half-formed records are refused outright, never stored
//     half-formed. Dates are strict YYYY-MM-DD calendar dates
//     (2026-02-30 is not a date). Inputs are never mutated, and
//     the module never reads storage, the clock, or the network.
//     Days-away math always takes today as a caller-supplied date.


export const RMA_DEVICE_TYPES = ['onu', 'router', 'other'];

export const RMA_DEVICE_TYPE_LABELS = {
  onu: 'ONU',
  router: 'Router',
  other: 'Other device',
};

export const RMA_STATUSES = ['sent', 'awaiting', 'replaced', 'repaired', 'rejected'];

export const RMA_STATUS_LABELS = {
  sent: 'Sent to supplier',
  awaiting: 'Awaiting decision',
  replaced: 'Replaced',
  repaired: 'Returned repaired',
  rejected: 'Rejected',
};

// Statuses that still have a unit sitting with the supplier.
export const RMA_AWAITING_STATUSES = ['sent', 'awaiting'];


// Add Customer referral/warranty JS batch (2026-12-18): shared intake
// hardening. Urdu/Arabic digits fold to ASCII, invisible bidi/ZW
// controls are stripped, whitespace/newline forges collapse, and
// identity compares ignore case, separators and leading zeros so
// "C-01", "c 1" and the Urdu-digit spelling are one customer.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

function cleanText(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/\u0640/g, '')
    .replace(INVISIBLE_RE, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function identityKey(value) {
  return foldDigits(cleanText(value))
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}


const PLACEHOLDER_KEYS = new Set(['', '0', 'na', 'unknown', 'notknown', 'notset', 'none', 'null', 'nil', 'tbd', 'notavailable', 'notgiven', 'notrecorded', 'missing', 'placeholder', 'xxx', 'نامعلوم']);
function isPlaceholder(value) {
  const key = identityKey(value ?? '');
  return PLACEHOLDER_KEYS.has(key) || /^0+$/.test(key);
}

function naturalCompare(a, b) {
  const partsA = foldDigits(String(a ?? '')).toLowerCase().split(/(\d+)/);
  const partsB = foldDigits(String(b ?? '')).toLowerCase().split(/(\d+)/);
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i += 1) {
    const x = partsA[i] ?? '';
    const y = partsB[i] ?? '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y);
    return x < y ? -1 : 1;
  }
  return 0;
}

const MONTH_NAMES = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
  april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sep: 9, sept: 9, october: 10,
  oct: 10, november: 11, nov: 11, december: 12, dec: 12,
  'جنوری': 1, 'فروری': 2, 'مارچ': 3, 'اپریل': 4, 'مئی': 5, 'جون': 6,
  'جولائی': 7, 'اگست': 8, 'ستمبر': 9, 'اکتوبر': 10, 'نومبر': 11, 'دسمبر': 12,
};

// One canonical YYYY-MM-DD date or null. Accepts Urdu/Arabic digits,
// slash dates (YYYY/M/D or day-first D/M/YYYY), non-padded ISO, a
// valid ISO time suffix, and English/Urdu month names. Placeholder
// years (0000, before 1900, after 2100), impossible calendar dates
// and garbage suffixes are refused, never guessed.
function parseDate(value) {
  const str = foldDigits(cleanText(value));
  if (!str) return null;
  let year; let month; let day;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(str);
  if (match) {
    if (match[4] !== undefined
      && (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] ?? 0) > 59)) return null;
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,4})\/(\d{1,2})\/(\d{1,4})$/.exec(str))) {
    if (match[1].length === 4) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else if (match[3].length === 4) [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else return null;
  } else if ((match = /^(\d{1,4})\.(\d{1,2})\.(\d{1,4})$/.exec(str))) {
    if (match[1].length === 4) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else if (match[3].length === 4) [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else return null;
  } else if ((match = /^(\d{1,2})[\s-]+([A-Za-z\u0600-\u06FF]+)[\s,-]+(\d{4})$/.exec(str))) {
    month = MONTH_NAMES[match[2].toLowerCase()];
    if (!month) return null;
    [day, year] = [Number(match[1]), Number(match[3])];
  } else if ((match = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(str))) {
    month = MONTH_NAMES[match[1].toLowerCase()];
    if (!month) return null;
    [day, year] = [Number(match[2]), Number(match[3])];
  } else return null;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

// Archived, cancelled, deleted or opted-out records never count:
// the flag spellings and the status spellings both drop the row.
function isDroppedRecord(record) {
  if (!record || typeof record !== 'object') return false;
  const flag = (v) => v === true || (typeof v === 'string' && /^(true|yes|1)$/i.test(v.trim()));
  if ([record.archived, record.deleted, record.cancelled, record.canceled,
    record.optOut, record.optedOut, record.opt_out].some(flag)) return true;
  return ['archived', 'cancelled', 'canceled', 'deleted', 'optedout', 'optout', 'void']
    .includes(identityKey(record.status ?? record.state ?? ''));
}

function csvFormulaGuard(str) {
  return /^["'\s]*[=+\-@|%]/.test(str) ? `'${str}` : str;
}

function text(value) {
  return cleanText(value);
}

function escapeHtml(value) {
  return text(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  const raw = csvFormulaGuard(text(value));
  if (/[",\n\r]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

export function validRmaDate(value) {
  return parseDate(value);
}

function cleanDeviceType(value) {
  const key = identityKey(value ?? '');
  if (key === 'onu') return 'onu';
  if (key === 'router') return 'router';
  if (key === 'other' || key === 'otherdevice') return 'other';
  return null;
}

function cleanRmaStatus(value) {
  const key = identityKey(value ?? '');
  if (key === 'sent' || key === 'senttosupplier') return 'sent';
  if (key === 'awaiting' || key === 'awaitingdecision') return 'awaiting';
  if (key === 'replaced') return 'replaced';
  if (key === 'repaired' || key === 'returnedrepaired') return 'repaired';
  if (key === 'rejected') return 'rejected';
  return null;
}

function daysBetween(earlier, later) {
  const [y1, m1, d1] = earlier.split('-').map(Number);
  const [y2, m2, d2] = later.split('-').map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86400000);
}

// One return record, or null when half-formed. The supplier return
// reference (RMA number) is kept where given and null otherwise —
// never guessed. A rejected return must carry its reason, and a
// replaced return must carry its replacement serial; anything else
// is refused outright rather than stored half-formed.
export function normalizeRma(raw) {
  try { return normalizeRmaInner(raw); } catch { return null; }
}

function normalizeRmaInner(raw) {
  if (!raw || typeof raw !== 'object' || isDroppedRecord(raw)) return null;
  const id = text(raw.id);
  const serial = text(raw.serial);
  const supplier = text(raw.supplier);
  const deviceType = cleanDeviceType(raw.deviceType);
  const status = cleanRmaStatus(raw.status);
  if (!id || !serial || !supplier) return null;
  if (isPlaceholder(id) || isPlaceholder(serial) || isPlaceholder(supplier)) return null;
  if (!deviceType) return null;
  if (!status) return null;
  const dateSent = raw.dateSent === undefined || raw.dateSent === null || raw.dateSent === ''
    ? null
    : validRmaDate(raw.dateSent);
  if (raw.dateSent !== undefined && raw.dateSent !== null && raw.dateSent !== '' && !dateSent) return null;
  const dateReturned = raw.dateReturned === undefined || raw.dateReturned === null || raw.dateReturned === ''
    ? null
    : validRmaDate(raw.dateReturned);
  if (raw.dateReturned !== undefined && raw.dateReturned !== null && raw.dateReturned !== '' && !dateReturned) return null;
  const replacementSerial = text(raw.replacementSerial);
  const rejectionReason = text(raw.rejectionReason);
  if (status === 'replaced' && (!replacementSerial || isPlaceholder(replacementSerial))) return null;
  if (status === 'replaced' && identityKey(replacementSerial) === identityKey(serial)) return null;
  if (status === 'rejected' && (!rejectionReason || isPlaceholder(rejectionReason))) return null;
  if (dateSent && dateReturned && dateReturned < dateSent) return null;
  return {
    id,
    serial,
    deviceType,
    supplier,
    faultNote: isPlaceholder(raw.faultNote) ? '' : text(raw.faultNote),
    rmaReference: isPlaceholder(raw.rmaReference) ? null : (text(raw.rmaReference) || null),
    dateSent,
    status,
    replacementSerial: replacementSerial && !isPlaceholder(replacementSerial) ? replacementSerial : null,
    connectionId: isPlaceholder(raw.connectionId) ? null : (text(raw.connectionId) || null),
    rejectionReason: rejectionReason && !isPlaceholder(rejectionReason) ? rejectionReason : null,
    dateReturned,
  };
}

export function normalizeRmaList(rawList) {
  if (!Array.isArray(rawList)) return [];
  const byId = new Map();
  for (const raw of rawList) {
    const entry = normalizeRma(raw);
    // One record per return id, however it is spelled; the latest
    // spelling of the record wins, at its first position.
    if (entry) byId.set(identityKey(entry.id), entry);
  }
  return [...byId.values()];
}

export function findRma(list, id) {
  const entries = normalizeRmaList(list);
  return entries.find((entry) => identityKey(entry.id) === identityKey(id ?? '')) ?? null;
}

export function upsertRma(list, record) {
  const entries = normalizeRmaList(list);
  const entry = normalizeRma(record);
  if (!entry) return entries;
  const idx = entries.findIndex((row) => identityKey(row.id) === identityKey(entry.id));
  if (idx >= 0) entries[idx] = { ...entry, id: entries[idx].id };
  else entries.push(entry);
  return entries;
}

export function removeRma(list, id) {
  return normalizeRmaList(list).filter((entry) => identityKey(entry.id) !== identityKey(id ?? ''));
}

function moveRma(list, id, patch) {
  const entries = normalizeRmaList(list);
  const entry = entries.find((row) => identityKey(row.id) === identityKey(id ?? ''));
  if (!entry) return entries;
  if (!RMA_AWAITING_STATUSES.includes(entry.status)) return entries;
  const next = normalizeRma({ ...entry, ...patch });
  if (!next) return entries;
  return entries.map((row) => (identityKey(row.id) === identityKey(entry.id) ? next : row));
}

// sent -> awaiting decision. Only a unit still with the supplier
// can move; terminal records stay put.
export function advanceRmaToAwaiting(list, id) {
  const entries = normalizeRmaList(list);
  const entry = entries.find((row) => identityKey(row.id) === identityKey(id ?? ''));
  if (!entry || entry.status !== 'sent') return entries;
  return entries.map((row) => (identityKey(row.id) === identityKey(entry.id) ? { ...row, status: 'awaiting' } : row));
}

// A replacement links the new serial on the same record; the
// faulty unit's serial, fault note, supplier, and reference stay.
export function markRmaReplaced(list, id, replacementSerial, connectionId, dateReturned) {
  return moveRma(list, id, {
    status: 'replaced',
    replacementSerial: text(replacementSerial),
    connectionId: text(connectionId) || null,
    dateReturned,
  });
}

export function markRmaRepaired(list, id, dateReturned) {
  return moveRma(list, id, {
    status: 'repaired',
    dateReturned,
  });
}

// A rejection must carry its reason, or the move is refused.
export function markRmaRejected(list, id, reason) {
  return moveRma(list, id, { status: 'rejected', rejectionReason: text(reason) });
}

// Reopen returns a terminal record to awaiting decision, clearing
// the replacement serial, rejection reason, and return date, so a
// corrected outcome can be recorded fresh. The record itself —
// serial, fault note, supplier, reference — is never deleted.
export function reopenRma(list, id) {
  const entries = normalizeRmaList(list);
  const entry = entries.find((row) => identityKey(row.id) === identityKey(id ?? ''));
  if (!entry) return entries;
  if (RMA_AWAITING_STATUSES.includes(entry.status)) return entries;
  return entries.map((row) => (identityKey(row.id) === identityKey(entry.id)
    ? { ...row, status: 'awaiting', replacementSerial: null, rejectionReason: null, dateReturned: null }
    : row));
}

export function rmasFiltered(list, filters = {}) {
  const entries = normalizeRmaList(list);
  const status = cleanRmaStatus(filters?.status);
  const supplier = identityKey(filters?.supplier ?? '');
  const deviceType = cleanDeviceType(filters?.deviceType);
  return entries.filter((entry) => {
    if (status && entry.status !== status) return false;
    if (supplier && !identityKey(entry.supplier).includes(supplier)) return false;
    if (deviceType && entry.deviceType !== deviceType) return false;
    return true;
  });
}

// The awaiting list: exactly the units still with the supplier,
// oldest sent first, undated last, each with days away from its
// sent date to the caller-supplied today (null when undated).
export function awaitingRmas(list, today) {
  const todayValid = validRmaDate(today);
  const entries = normalizeRmaList(list)
    .filter((entry) => RMA_AWAITING_STATUSES.includes(entry.status));
  entries.sort((a, b) => {
    if (!a.dateSent && !b.dateSent) return naturalCompare(a.id, b.id);
    if (!a.dateSent) return 1;
    if (!b.dateSent) return -1;
    if (a.dateSent !== b.dateSent) return a.dateSent < b.dateSent ? -1 : 1;
    return naturalCompare(a.id, b.id);
  });
  return entries.map((entry) => ({
    ...entry,
    daysAway: entry.dateSent && todayValid ? Math.max(0, daysBetween(entry.dateSent, todayValid)) : null,
  }));
}

export function buildRmaSummary(list) {
  const entries = normalizeRmaList(list);
  const byStatus = {};
  for (const status of RMA_STATUSES) byStatus[status] = 0;
  for (const entry of entries) byStatus[entry.status] += 1;
  return {
    total: entries.length,
    awaiting: entries.filter((entry) => RMA_AWAITING_STATUSES.includes(entry.status)).length,
    byStatus,
  };
}

export function rmaSummaryText(summary) {
  let totalRaw; let awaitingRaw; let byStatusRaw;
  try {
    totalRaw = summary?.total; awaitingRaw = summary?.awaiting;
    byStatusRaw = summary?.byStatus && typeof summary.byStatus === 'object' ? summary.byStatus : {};
  } catch { return 'No warranty returns recorded yet.'; }
  const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
  const total = count(totalRaw);
  if (!total) return 'No warranty returns recorded yet.';
  const byStatus = byStatusRaw;
  const awaiting = Math.min(total, count(awaitingRaw));
  const clamped = (status) => { try { return Math.min(total, count(byStatus[status])); } catch { return 0; } };
  const parts = RMA_STATUSES.filter((status) => clamped(status) > 0)
    .map((status) => `${clamped(status)} ${RMA_STATUS_LABELS[status].toLowerCase()}`);
  return `${total} warranty return${total === 1 ? '' : 's'} — ${awaiting} still with the supplier${parts.length ? ` (${parts.join(', ')})` : ''}.`;
}

export function rmaHtml(entries) {
  const rows = normalizeRmaList(entries);
  // More Tab Operational Registries polish (§2 dedup): the summary
  // line is now the single empty state ("No warranty returns
  // recorded yet."), so the body renders nothing at 0 instead of
  // repeating the same sentence a second time.
  if (rows.length === 0) return '';
  const body = rows.map((entry) => {
    const extra = entry.status === 'replaced' && entry.replacementSerial
      ? ` — replacement ${escapeHtml(entry.replacementSerial)}`
      : entry.status === 'rejected' && entry.rejectionReason
        ? ` — ${escapeHtml(entry.rejectionReason)}`
        : '';
    return `<tr><td>${escapeHtml(entry.id)}</td><td>${escapeHtml(entry.serial)}</td>`
      + `<td>${escapeHtml(RMA_DEVICE_TYPE_LABELS[entry.deviceType])}</td>`
      + `<td>${escapeHtml(entry.supplier)}</td>`
      + `<td>${escapeHtml(entry.rmaReference ?? 'No reference given')}</td>`
      + `<td>${escapeHtml(entry.dateSent ?? 'Not recorded')}</td>`
      + `<td>${escapeHtml(RMA_STATUS_LABELS[entry.status])}${extra}</td>`
      + `<td>${escapeHtml(entry.faultNote || '')}</td></tr>`;
  }).join('');
  // Owner 5-part fix: the eight-column table scrolls inside its own
  // card on a phone instead of clipping the right-side columns.
  return `<div class="table-scroll"><table><thead><tr><th>Return</th><th>Serial</th><th>Device</th><th>Supplier</th><th>Reference</th><th>Date sent</th><th>Status</th><th>Fault note</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

export function rmaCsv(entries) {
  const rows = normalizeRmaList(entries);
  const header = ['id', 'serial', 'device', 'supplier', 'reference', 'date_sent', 'status', 'replacement_serial', 'connection_id', 'rejection_reason', 'date_returned', 'fault_note'];
  const lines = [header.join(',')];
  for (const entry of rows) {
    lines.push([
      entry.id, entry.serial, RMA_DEVICE_TYPE_LABELS[entry.deviceType], entry.supplier,
      entry.rmaReference ?? '', entry.dateSent ?? '', RMA_STATUS_LABELS[entry.status],
      entry.replacementSerial ?? '', entry.connectionId ?? '', entry.rejectionReason ?? '',
      entry.dateReturned ?? '', entry.faultNote,
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function rmaFilename() {
  return 'warranty-returns.csv';
}
