// Plan 77 (Plan 1-100) — Customer equipment deposit register.
//
// An ONU or router supplied with a refundable deposit is tracked
// nowhere as a deposit, so at disconnection nobody can prove how
// much was held, for which device, or whether it was ever
// returned. This module is that record: one deposit per device,
// with exactly one device, one amount, one date, and one status.
//
// The fences, stated plainly:
//   - This register creates no bill, payment, or charge by
//     itself. Any money movement still goes through the existing
//     payment or concession path; a refunded deposit only stores
//     the id of the payment or concession that returned it — the
//     payment or concession row itself is never read or written
//     here, and the stored id is never a payment row.
//   - It does not duplicate the deposit handling that already
//     exists: the customer's single security-deposit amount, the
//     active deposit offset against bills (Plan P presentation,
//     deposit-to-bill-offset), and the disconnection clearance
//     settlement are money paths of their own. None of those
//     fields is read or written here — this register adds what
//     was missing, the per-device record (which device, which
//     serial, how much was held for it, and what happened to it).
//   - The connection register (Plan 17) is linked by id only
//     (connectionId, where the operator supplies one). No
//     connection record is read or rewritten here.
//   - A deposit amount is held money in integer cents. A
//     refunded deposit needs its returning payment/concession
//     id; an applied deposit needs the operator-recorded reason.
//     Half-formed records are refused outright, never stored
//     half-formed. Dates are strict YYYY-MM-DD calendar dates
//     (2026-02-30 is not a date). Inputs are never mutated, and
//     the module never reads storage, the clock, or the network.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const DEPOSIT_DEVICE_TYPES = ['onu', 'router', 'other'];

export const DEPOSIT_DEVICE_TYPE_LABELS = {
  onu: 'ONU',
  router: 'Router',
  other: 'Other device',
};

export const DEPOSIT_STATUSES = ['held', 'refunded', 'applied'];

export const DEPOSIT_STATUS_LABELS = {
  held: 'Held',
  refunded: 'Refunded',
  applied: 'Applied',
};

const MOHALLA_ALIASES = {
  bani: 'BANII',
  kishti: 'KISHTII',
  chamyaa: 'CHAMYAAA',
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA. Charyaa is NOT an alias — it is its own mohalla.
  jabbiyaaa: 'JABBIYAA',
};

function text(value) {
  // Only a string or a finite number can be an id/name/serial:
  // a boolean, array or object in storage is junk, never "true"
  // or a comma-joined forge of a real identifier.
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function firstText(...values) {
  for (const value of values) {
    const found = text(value);
    if (found) return found;
  }
  return '';
}
// Urdu/Arabic-Indic digits typed on an Urdu keyboard fold to ASCII
// so a date or amount is read as typed, never dropped as junk.
function foldDigits(value) {
  return String(value).replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0xff10) return String(code - 0xff10);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  }).replace(/，/g, ',').replace(/．/g, '.');
}

// Bidi/control marks and fullwidth spellings in a stored id or
// serial are the same identity typed another way, never a
// second deposit: they fold to the plain value.
function cleanDepositId(value) {
  return text(value)
    .replace(/[\u00ad\u0640]/g, '')
    .replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .trim();
}

function cleanDepositText(value) {
  return text(value)
    .replace(/[\u00ad\u0640]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim();
}

// A placeholder spelling is not an id, a customer, a serial, a
// link, a reason, a name or a mohalla; a real fallback field
// behind it still wins.
const DEPOSIT_PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'unknown', 'false', 'undefined', 'nan', 'todo', 'tbd',
  'notrecorded', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isDepositPlaceholder(value) {
  // Punctuated placeholders ('(none)', 'unknown!', 'tbd:') are the
  // same non-identity as the bare word.
  const bare = cleanDepositText(value).toLowerCase()
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '')
    .replace(/[\s./_-]+/g, '');
  return DEPOSIT_PLACEHOLDERS.has(bare);
}

// Canonical matching key, separate from the stored spelling:
// 'DEP-01', 'dep 01', 'DEP_01' and 'DEP-001' are one deposit,
// never two held-money rows. The stored id keeps its spelling.
function depositIdKey(value) {
  return cleanDepositId(value).toLowerCase()
    .replace(/[\s._-]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

function firstRealDepositText(...values) {
  for (const value of values) {
    const found = cleanDepositText(value);
    if (found && !isDepositPlaceholder(found)) return found;
  }
  return '';
}

// Camel, zero-width and fullwidth spellings of a device type or
// status are the same word; 'other device' is the other device.
function normalizeDepositKey(value) {
  const key = cleanDepositId(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return key === 'other_device' || key === 'otherdevice' ? 'other' : key;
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
  const raw = text(value);
  // A leading =, +, -, @, tab or CR is a spreadsheet formula when
  // the CSV is opened; the apostrophe keeps it inert text. A CR
  // inside a cell is quoted like a LF so it cannot split the row.
  const safe = /^[=+\-@|%\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

export function validDepositDate(value) {
  const raw = foldDigits(text(value));
  if (!raw) return null;
  // A plain date, or a real ISO datetime whose date part is kept.
  // Trailing junk after the date is refused, never sliced away.
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/);
  if (!match) return null;
  if (match[2] !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59)) return null;
  // A timezone offset beyond the real +14:00 / -12:00 range is a
  // mistyped stamp, not a held-money date the register can trust.
  if (match[5] !== undefined) {
    const offH = Number(match[6]); const offM = Number(match[7]);
    if (offM > 59 || offH > 14 || (offH === 14 && offM > 0) || (match[5] === '-' && offH > 12)) return null;
  }
  const datePart = match[1];
  if (!DATE_RE.test(datePart)) return null;
  const [year, month, day] = datePart.split('-').map(Number);
  // A deposit date outside 2000-2099 is a mistyped year, not a
  // real held-money date; the record is refused half-formed.
  if (year < 2000 || year > 2099) return null;
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return datePart;
}

// A slash/dot spelling typed at entry ('2026/01/05') folds to
// the ISO date at normalize time only; validDepositDate itself
// stays strict ISO, and an impossible slash date is refused.
function depositDateValue(value) {
  const direct = validDepositDate(value);
  if (direct) return direct;
  const raw = foldDigits(text(value));
  const match = raw.match(/^(\d{4})[/.](\d{2})[/.](\d{2})$/);
  return match ? validDepositDate(`${match[1]}-${match[2]}-${match[3]}`) : null;
}

// A deposit amount must be a positive figure. Blank strings,
// booleans, non-finite values, zero, and negatives are all
// unusable — never silently treated as zero. A field named
// *Cents is already in cents and is used as-is; a plain amount
// field is rupees and converts at x100, so a stored record
// re-read through this normaliser never inflates a hundredfold.
// A typed amount is a plain decimal (Urdu digits fold, thousands
// commas as typed are read), never hex, scientific notation, an
// array or a boolean that Number() would silently coerce.
function amountNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Typed shapes of the same figure: 'Rs. 3,000', '3000/-',
  // '+3000' and '3000.' read as typed, never dropped as junk.
  const raw = foldDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\/-$/, '')
    .replace(/^\+/, '')
    .replace(/(\d)\.$/, '$1');
  if (!/^(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$|^\.\d+$/.test(raw)) return null;
  const num = Number(raw.replace(/,/g, ''));
  return Number.isFinite(num) ? num : null;
}

function centsField(value) {
  const num = amountNumber(value);
  if (num === null || num <= 0 || !Number.isSafeInteger(num)) return null;
  return num;
}

function rupeesToCents(value) {
  const num = amountNumber(value);
  if (num === null || num <= 0) return null;
  const cents = Math.round(num * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

function toCents(raw) {
  if (raw.amountCents !== undefined && raw.amountCents !== null && text(raw.amountCents) !== '') {
    return centsField(raw.amountCents);
  }
  return rupeesToCents(raw.amount);
}

export function formatDepositAmount(cents) {
  // Held money is integer cents: a fractional, unsafe or string
  // figure is not money and never prints as an amount.
  if (!Number.isSafeInteger(cents) || cents < 0) return 'not recorded';
  // Owner 5-part fix: whole rupees without decimals, with thousands
  // grouping (Rs. 6,000, not Rs. 6000.00).
  return `Rs. ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

// Canonical mohalla key for filtering, mirroring the Plan T rule
// as the other pure modules do: a leading "Mohalla" is stripped,
// case and whitespace are folded, and the known aliases apply.
// Anything else keeps its own folded label, never rewritten.
export function depositMohallaKey(value) {
  const raw = cleanDepositText(value);
  if (!raw || isDepositPlaceholder(raw)) return null;
  const stripped = raw.replace(/^mohalla(?:[\s:.-]+|$)/i, '')
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '').trim();
  if (!stripped) return null;
  const folded = stripped.toLowerCase().replace(/\s+/g, ' ');
  const aliased = MOHALLA_ALIASES[folded.replace(/\s+/g, '')] ?? MOHALLA_ALIASES[folded];
  if (aliased) return aliased;
  return stripped.toUpperCase();
}

function depositMohallaLabel(value) {
  const raw = cleanDepositText(value);
  if (!raw || isDepositPlaceholder(raw)) return '';
  return raw.replace(/^mohalla(?:[\s:.-]+|$)/i, '')
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '').trim();
}

export function normalizeDeposit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  try {
  const id = cleanDepositId(raw.id);
  const customerId = cleanDepositId(raw.customerId);
  const deviceType = normalizeDepositKey(raw.deviceType);
  const serial = cleanDepositId(raw.serial);
  const amountCents = toCents(raw);
  const dateTaken = depositDateValue(raw.dateTaken);
  const status = normalizeDepositKey(raw.status);
  if (!id || !customerId || isDepositPlaceholder(id) || isDepositPlaceholder(customerId)) return null;
  if (!DEPOSIT_DEVICE_TYPES.includes(deviceType)) return null;
  if (!serial || isDepositPlaceholder(serial)) return null;
  if (amountCents === null) return null;
  if (!dateTaken) return null;
  if (!DEPOSIT_STATUSES.includes(status)) return null;
  const linkedId = cleanDepositId(firstRealDepositText(raw.linkedId, raw.paymentId, raw.concessionId, raw.refundId));
  const reason = firstRealDepositText(raw.reason, raw.appliedReason);
  // A refunded deposit must name the payment or concession that
  // returned it; an applied deposit must carry the operator's
  // reason. Anything else is half-formed and refused.
  if (status === 'refunded' && !linkedId) return null;
  if (status === 'applied' && !reason) return null;
  const customerName = cleanDepositText(raw.customerName);
  const connectionId = cleanDepositId(raw.connectionId);
  return {
    id,
    customerId,
    customerName: isDepositPlaceholder(customerName) ? '' : customerName,
    connectionId: isDepositPlaceholder(connectionId) ? '' : connectionId,
    deviceType,
    serial,
    amountCents,
    dateTaken,
    status,
    linkedId: status === 'refunded' ? linkedId : '',
    reason: status === 'applied' ? reason : '',
    mohalla: depositMohallaLabel(firstRealDepositText(raw.mohalla, raw.area)),
    mohallaKey: depositMohallaKey(firstRealDepositText(raw.mohalla, raw.area)),
  };
  } catch {
    // A damaged stored row (throwing getter) is refused, never
    // a crash that takes the whole register down with it.
    return null;
  }
}

export function normalizeDepositList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const row of list) {
    const entry = normalizeDeposit(row);
    if (entry) byId.set(depositIdKey(entry.id), entry);
  }
  return [...byId.values()];
}

export function findDeposit(list, id) {
  const entries = normalizeDepositList(list);
  return entries.find((entry) => depositIdKey(entry.id) === depositIdKey(id)) ?? null;
}

export function upsertDeposit(list, record) {
  const entry = normalizeDeposit(record);
  if (!entry) return Array.isArray(list) ? normalizeDepositList(list) : [];
  const entries = normalizeDepositList(list);
  const at = entries.findIndex((row) => depositIdKey(row.id) === depositIdKey(entry.id));
  if (at >= 0) entries[at] = entry;
  else entries.push(entry);
  return entries;
}

export function removeDeposit(list, id) {
  const entries = normalizeDepositList(list);
  return entries.filter((entry) => depositIdKey(entry.id) !== depositIdKey(id));
}

function moveDeposit(list, id, next) {
  const entries = normalizeDepositList(list);
  const at = entries.findIndex((entry) => depositIdKey(entry.id) === depositIdKey(id));
  if (at < 0) return entries;
  const current = entries[at];
  if (current.status !== 'held') return entries;
  const moved = normalizeDeposit({ ...current, ...next });
  if (!moved) return entries;
  entries[at] = moved;
  return entries;
}

// Only a held deposit can be refunded, and only with the id of
// the payment or concession that returned it.
export function markDepositRefunded(list, id, linkedId) {
  const cleanLinkedId = cleanDepositId(linkedId);
  if (!cleanLinkedId || isDepositPlaceholder(cleanLinkedId)) return normalizeDepositList(list);
  return moveDeposit(list, id, { status: 'refunded', linkedId: cleanLinkedId, reason: '' });
}

// Only a held deposit can be applied, and only with the
// operator-recorded reason for applying it.
export function markDepositApplied(list, id, reason) {
  const cleanReason = cleanDepositText(reason);
  if (!cleanReason || isDepositPlaceholder(cleanReason)) return normalizeDepositList(list);
  return moveDeposit(list, id, { status: 'applied', reason: cleanReason, linkedId: '' });
}

// A refunded or applied deposit can be reopened to held when the
// operator recorded the wrong outcome; the link and reason are
// cleared with it, so a reopened deposit carries no stale trail.
export function reopenDeposit(list, id) {
  const entries = normalizeDepositList(list);
  const at = entries.findIndex((entry) => depositIdKey(entry.id) === depositIdKey(id));
  if (at < 0) return entries;
  const current = entries[at];
  if (current.status === 'held') return entries;
  const moved = normalizeDeposit({ ...current, status: 'held', linkedId: '', reason: '' });
  if (!moved) return entries;
  entries[at] = moved;
  return entries;
}

function byDateThenId(a, b) {
  if (a.dateTaken !== b.dateTaken) return a.dateTaken < b.dateTaken ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function depositsFiltered(list, filters = {}) {
  const safeFilters = filters && typeof filters === 'object' ? filters : {};
  // A damaged filter object (throwing getter) reads as no filter,
  // never a crash that takes the register down.
  const readFilter = (key) => { try { return safeFilters[key]; } catch { return undefined; } };
  const entries = normalizeDepositList(list);
  const status = normalizeDepositKey(readFilter('status'));
  const deviceType = normalizeDepositKey(readFilter('deviceType'));
  const mohalla = text(readFilter('mohalla'));
  // Annual Owner Summary cleanup (2026-11-13): the filter
  // placeholder now reads "Filter by mohalla (or Unassigned)", so
  // the folded word must match the same no-mohalla rows as the
  // literal '__unassigned__' sentinel (kept for back-compat).
  const isUnassigned = mohalla === '__unassigned__' || depositMohallaKey(mohalla) === 'UNASSIGNED'
    || (mohalla !== '' && isDepositPlaceholder(mohalla));
  const wantedKey = isUnassigned ? '__unassigned__' : depositMohallaKey(mohalla);
  return entries
    .filter((entry) => (status ? entry.status === status : true))
    .filter((entry) => (deviceType ? entry.deviceType === deviceType : true))
    .filter((entry) => {
      if (!mohalla) return true;
      if (wantedKey === '__unassigned__') return !entry.mohallaKey;
      return entry.mohallaKey === wantedKey;
    })
    .sort(byDateThenId);
}

export function heldDeposits(list, filters = {}) {
  return depositsFiltered(list, { ...filters, status: 'held' });
}

export function buildDepositSummary(list) {
  const entries = normalizeDepositList(list);
  const summary = {
    total: entries.length,
    held: 0,
    refunded: 0,
    applied: 0,
    totalHeldCents: 0,
    totalRefundedCents: 0,
    totalAppliedCents: 0,
    byDeviceType: {},
  };
  for (const entry of entries) {
    summary[entry.status] += 1;
    if (entry.status === 'held') summary.totalHeldCents += entry.amountCents;
    if (entry.status === 'refunded') summary.totalRefundedCents += entry.amountCents;
    if (entry.status === 'applied') summary.totalAppliedCents += entry.amountCents;
    summary.byDeviceType[entry.deviceType] = (summary.byDeviceType[entry.deviceType] ?? 0) + 1;
  }
  return summary;
}

function safeCount(value) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export function depositSummaryText(summary) {
  if (!summary || typeof summary !== 'object') return 'No deposits recorded.';
  const readCount = (key) => { try { return safeCount(summary[key]); } catch { return 0; } };
  const total = readCount('total');
  const held = readCount('held');
  const refunded = readCount('refunded');
  const applied = readCount('applied');
  let totalHeldCents;
  try { totalHeldCents = summary.totalHeldCents; } catch { totalHeldCents = undefined; }
  return `${total} deposit${total === 1 ? '' : 's'} recorded — ${held} held (${formatDepositAmount(totalHeldCents)}), ${refunded} refunded, ${applied} applied.`;
}

export function depositHtml(rows) {
  const entries = normalizeDepositList(rows);
  if (entries.length === 0) return '<p class="empty-state">No deposits recorded.</p>';
  const body = entries
    .sort(byDateThenId)
    .map((entry) => {
      const extra = entry.status === 'refunded'
        ? ` · returned via ${escapeHtml(entry.linkedId)}`
        : entry.status === 'applied'
          ? ` · applied: ${escapeHtml(entry.reason)}`
          : '';
      return `<tr><td>${escapeHtml(entry.id)}</td><td>${escapeHtml(entry.customerName || entry.customerId)}</td><td>${escapeHtml(DEPOSIT_DEVICE_TYPE_LABELS[entry.deviceType])}</td><td>${escapeHtml(entry.serial)}</td><td>${formatDepositAmount(entry.amountCents)}</td><td>${escapeHtml(entry.dateTaken)}</td><td>${escapeHtml(DEPOSIT_STATUS_LABELS[entry.status])}${extra}</td></tr>`;
    })
    .join('');
  // Owner 5-part fix: the seven-column table scrolls inside its own
  // card on a phone instead of clipping the right-side columns.
  return `<div class="table-scroll"><table><thead><tr><th>Deposit</th><th>Customer</th><th>Device</th><th>Serial</th><th>Amount held</th><th>Date taken</th><th>Status</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

export function depositCsv(rows) {
  const entries = normalizeDepositList(rows).sort(byDateThenId);
  const lines = ['Deposit,Customer,Device,Serial,Amount,Date taken,Status,Linked id,Reason,Mohalla'];
  for (const entry of entries) {
    lines.push([
      csvCell(entry.id),
      csvCell(entry.customerName || entry.customerId),
      csvCell(DEPOSIT_DEVICE_TYPE_LABELS[entry.deviceType]),
      csvCell(entry.serial),
      csvCell(formatDepositAmount(entry.amountCents)),
      csvCell(entry.dateTaken),
      csvCell(DEPOSIT_STATUS_LABELS[entry.status]),
      csvCell(entry.linkedId),
      csvCell(entry.reason),
      csvCell(entry.mohalla),
    ].join(','));
  }
  return lines.join('\n');
}

export function depositFilename() {
  return 'deposit-register.csv';
}
