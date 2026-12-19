// Plan 57 (Plan 1-100) — Exit reason log and monthly churn-reason view.
//
// Customers leave and the reason — price, competitor offer, repeated
// faults, moving house, service quality — is never recorded in a
// countable form, so the same cause keeps costing customers month
// after month without ever being named. This module is the RECORD
// for that answer: one structured exit reason per departed customer
// plus an optional short note, and a read-only monthly view counting
// exits by reason and by mohalla.
//
// Scope fence, stated plainly against the neighbouring systems:
//   - SISP-108 (churn-winback.js) already stamps a disconnect reason
//     onto the customer record at archive time (four keys: shifted,
//     competitor, affordability, temporary-travel), runs a win-back
//     queue, and counts disconnects by reason with an all-time and
//     this-month total. This plan neither reads nor writes that
//     store and never touches a customer record at all. What it
//     adds, and only what it adds, is: (a) a monthly view broken
//     down by mohalla as well as by reason, which SISP-108 does
//     not have; (b) two reasons SISP-108 has no key for — repeated
//     faults and service quality; and (c) a standalone exit record
//     (one per customer, in its own store) so recording a reason
//     here can never reopen, bill, or alter the departed record,
//     and never changes the archive/disconnection rules
//     themselves (Plan U keeps the lifecycle timeline).
//   - This is a record, not a win-back campaign: it sends nothing,
//     offers nothing, and holds no bill, payment, or lifecycle
//     field, so there is nothing here that could rewrite one.
//
// How the fence is kept in this module:
//   - It is import-free: the caller supplies every record, every
//     departed customer, and the month, and the module never reads
//     storage, the clock, or the network, and never mutates an
//     input.
//   - A record without a customer id, or with a reason outside the
//     six in the plan, is not a record: normalisation returns null
//     instead of inventing a customer or a reason. An impossible
//     recorded date (2026-02-30) is refused outright, never stored
//     as a neighbouring date, because the month is derived from it.
//   - One record per customer, enforced by upsert: recording a
//     second reason for the same customer replaces the first, so a
//     departed customer can never carry two exit reasons at once.
//   - A departed customer with no record shows as "reason not
//     recorded" in the view, never as a guessed cause. A record
//     with no recorded date is counted in the all-records total
//     but belongs to no month, never to a guessed month. The
//     no-reason list is deliberately not month-scoped: a departed
//     record carries no exit month of its own, and the view says
//     so rather than guessing one.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

export const EXIT_REASONS = [
  'price',
  'competitor',
  'repeated_faults',
  'moving_house',
  'service_quality',
  'other',
];

export const EXIT_REASON_LABELS = {
  price: 'Price too high',
  competitor: 'Competitor offer',
  repeated_faults: 'Repeated faults',
  moving_house: 'Moving house',
  service_quality: 'Service quality',
  other: 'Other',
};

// Plan T canonical aliases, mirrored here so this module stays
// import-free: "Mohalla Bani", "bani" and "BANII" are one mohalla.
const MOHALLA_ALIASES = {
  bani: 'BANII',
  banii: 'BANII',
  kishti: 'KISHTII',
  kishtii: 'KISHTII',
  chamyaa: 'CHAMYAAA',
  chamyaaa: 'CHAMYAAA',
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA. Charyaa is NOT an alias — it is its own mohalla.
  jabbiyaaa: 'JABBIYAA',
};

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

const PLACEHOLDERS = new Set(['not set','not recorded','n/a','na','none','null','unknown','tbd','missing','no name','-','--','?']);
function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));
}
function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
function isPlaceholder(value) { return PLACEHOLDERS.has(cleanText(value).toLowerCase()); }
function realText(value) { const clean = cleanText(value); return isPlaceholder(clean) ? '' : clean; }
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return realText(value);
}
function safeCount(value) {
  const n = typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}


function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvCell(value) {
  let cell = cleanText(typeof value === 'number' ? String(value) : value) || String(value ?? '');
  if (/^[=+\-@]/.test(cell)) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function validExitDate(value) {
  const clean = foldDigits(cleanText(value));
  if (!DATE_RE.test(clean)) return null;
  const [year, month, day] = clean.split('-').map(Number);
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return clean;
}

export function validExitMonth(value) {
  const clean = foldDigits(cleanText(value));
  if (!MONTH_RE.test(clean)) return null;
  const [year, month] = clean.split('-').map(Number);
  if (month < 1 || month > 12 || year < 1) return null;
  return clean;
}

// Canonical mohalla for grouping: leading "Mohalla" stripped,
// case-insensitive, aliases resolved. Unknown areas keep their own
// readable label and are grouped by their lower-cased name, never
// dropped into a guessed mohalla.
export function canonicalExitMohalla(value) {
  const raw = realText(value);
  if (!raw) return { key: '__unassigned__', label: 'Unassigned' };
  const stripped = raw.replace(/^mohalla[\s:]+/i, '').trim();
  if (!stripped || isPlaceholder(stripped)) return { key: '__unassigned__', label: 'Unassigned' };
  const lower = stripped.toLowerCase();
  const alias = Object.prototype.hasOwnProperty.call(MOHALLA_ALIASES, lower) ? MOHALLA_ALIASES[lower] : null;
  if (alias) return { key: alias, label: alias };
  return { key: lower, label: stripped };
}

export function normalizeExitRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const customerId = idText(raw.customerId);
  if (!customerId) return null;
  const reason = cleanText(raw.reason).toLowerCase().replace(/[\s-]+/g, '_');
  if (!EXIT_REASONS.includes(reason)) return null;
  let recordedDate = null;
  if (raw.recordedDate !== undefined && raw.recordedDate !== null && !(typeof raw.recordedDate === 'string' && cleanText(raw.recordedDate) === '')) {
    if (typeof raw.recordedDate !== 'string') return null;
    recordedDate = validExitDate(raw.recordedDate);
    if (!recordedDate) return null;
  }
  return {
    customerId,
    customerName: realText(raw.customerName),
    mohalla: realText(raw.mohalla),
    reason,
    note: realText(raw.note),
    recordedDate,
  };
}

export function normalizeExitRecordList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const raw of list) {
    const record = normalizeExitRecord(raw);
    if (record) byId.set(record.customerId, record);
  }
  return [...byId.values()];
}

export function findExitRecord(list, customerId) {
  const id = idText(customerId);
  if (!id) return null;
  return normalizeExitRecordList(list).find((record) => record.customerId === id) ?? null;
}

export function upsertExitRecord(list, raw) {
  const record = normalizeExitRecord(raw);
  if (!record) return normalizeExitRecordList(list);
  const clean = normalizeExitRecordList(list).filter((item) => item.customerId !== record.customerId);
  clean.push(record);
  return clean;
}

export function removeExitRecord(list, customerId) {
  const id = idText(customerId);
  if (!id) return normalizeExitRecordList(list);
  return normalizeExitRecordList(list).filter((record) => record.customerId !== id);
}

function emptyReasonCounts() {
  const counts = { total: 0 };
  for (const reason of EXIT_REASONS) counts[reason] = 0;
  return counts;
}

function addReason(counts, reason) {
  counts.total += 1;
  if (EXIT_REASONS.includes(reason)) counts[reason] += 1;
}

export function buildMonthlyExitView(records, departedCustomers, month) {
  const cleanMonth = validExitMonth(month);
  if (!cleanMonth) return null;
  const cleanRecords = normalizeExitRecordList(records);
  const monthRecords = cleanRecords.filter(
    (record) => record.recordedDate && record.recordedDate.slice(0, 7) === cleanMonth,
  );
  const totals = emptyReasonCounts();
  const mohallaGroups = new Map();
  for (const record of monthRecords) {
    addReason(totals, record.reason);
    const mohalla = canonicalExitMohalla(record.mohalla);
    if (!mohallaGroups.has(mohalla.key)) {
      mohallaGroups.set(mohalla.key, { name: mohalla.label, ...emptyReasonCounts() });
    }
    addReason(mohallaGroups.get(mohalla.key), record.reason);
  }
  const byMohalla = [...mohallaGroups.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name),
  );
  const byReason = EXIT_REASONS.map((reason) => ({
    reason,
    name: EXIT_REASON_LABELS[reason],
    count: totals[reason],
  }));
  // Departed customers with no exit record at all: "reason not
  // recorded", never a guessed cause. Not month-scoped, because a
  // departed record carries no exit month of its own.
  const recordedIds = new Set(cleanRecords.map((record) => record.customerId));
  const seenDeparted = new Set();
  const noReasonCustomers = (Array.isArray(departedCustomers) ? departedCustomers : [])
    .filter((customer) => customer && typeof customer === 'object')
    .filter((customer) => {
      const id = idText(customer.id);
      if (!id || recordedIds.has(id) || seenDeparted.has(id)) return false;
      seenDeparted.add(id);
      return true;
    })
    .map((customer) => ({
      customerId: idText(customer.id),
      customerName: realText(customer.name),
      mohalla: canonicalExitMohalla(realText(customer.mohalla) || realText(customer.area)).label,
    }));
  return {
    month: cleanMonth,
    totals,
    byReason,
    byMohalla,
    monthRecords,
    undatedRecords: cleanRecords.filter((record) => !record.recordedDate).length,
    allRecords: cleanRecords.length,
    noReason: {
      total: noReasonCustomers.length,
      customers: noReasonCustomers,
    },
  };
}

export function exitSummaryText(view) {
  if (!view || typeof view !== 'object') return 'No exit view.';
  const month = validExitMonth(view.month) || 'all';
  const total = safeCount(view.totals && view.totals.total);
  const rows = (Array.isArray(view.byReason) ? view.byReason : []).filter((row) => row && typeof row === 'object');
  const top = rows.filter((row) => safeCount(row.count) > 0)
    .map((row) => `${cleanText(row.name) || cleanText(row.reason)} ${safeCount(row.count)}`).join(', ');
  const noReasonTotal = safeCount(view.noReason && view.noReason.total);
  return `${month}: ${total} exit(s) recorded${top ? ` (${top})` : ''}; ${noReasonTotal} departed customer(s) with no reason recorded.`;
}

function reasonRowsHtml(rows) {
  const clean = (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  if (clean.length === 0) return '<p class="ds-note-text">No exits recorded.</p>';
  const body = clean.map((row) => `<tr><td>${escapeHtml(cleanText(row.name) || cleanText(row.reason))}</td><td>${safeCount(row.count)}</td></tr>`).join('');
  return `<table><thead><tr><th>Reason</th><th>Exits</th></tr></thead><tbody>${body}</tbody></table>`;
}

function mohallaRowsHtml(rows) {
  const clean = (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  if (clean.length === 0) return '<p class="ds-note-text">No exits recorded.</p>';
  const head = `<th>Mohalla</th>${EXIT_REASONS.map((reason) => `<th>${escapeHtml(EXIT_REASON_LABELS[reason])}</th>`).join('')}<th>Total</th>`;
  const body = clean.map((row) => `<tr><td>${escapeHtml(cleanText(row.name) || 'Unassigned')}</td>${EXIT_REASONS.map((reason) => `<td>${safeCount(row[reason])}</td>`).join('')}<td>${safeCount(row.total)}</td></tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function exitHtml(view) {
  if (!view || typeof view !== 'object') return '<p class="ds-note-text">No exit view for this month.</p>';
  const t = { total: safeCount(view.totals && view.totals.total) };
  const records = (Array.isArray(view.monthRecords) ? view.monthRecords : [])
    .map((record) => normalizeExitRecord(record)).filter(Boolean);
  const recordsHtml = records.length === 0
    ? '<p class="ds-note-text">No exits recorded this month.</p>'
    : `<table><thead><tr><th>Customer</th><th>Mohalla</th><th>Reason</th><th>Recorded</th><th>Note</th></tr></thead><tbody>${records.map((record) => `<tr><td>${escapeHtml(record.customerName || record.customerId)}</td><td>${escapeHtml(canonicalExitMohalla(record.mohalla).label)}</td><td>${escapeHtml(EXIT_REASON_LABELS[record.reason] || record.reason)}</td><td>${escapeHtml(record.recordedDate || 'Not recorded')}</td><td>${escapeHtml(record.note || '—')}</td></tr>`).join('')}</tbody></table>`;
  const noReason = { total: safeCount(view.noReason && view.noReason.total) };
  const noReasonHtml = noReason.total === 0
    ? '<p class="ds-note-text">Every departed customer has a recorded reason.</p>'
    : `<p class="ds-note-text">${noReason.total} departed customer(s) with no reason recorded (not month-scoped: a departed record carries no exit month of its own, so no month is guessed for them).</p>`;
  return `<p class="ds-note-text">${escapeHtml(validExitMonth(view.month) || 'all')}: ${t.total} exit(s) recorded. ${safeCount(view.undatedRecords) ? `${safeCount(view.undatedRecords)} record(s) with no recorded date belong to no month. ` : ''}${escapeHtml(exitSummaryText(view))}</p>`
    + `<h4 class="ds-subhead">By reason</h4>${reasonRowsHtml(view.byReason)}`
    + `<h4 class="ds-subhead">By mohalla</h4>${mohallaRowsHtml(view.byMohalla)}`
    + `<h4 class="ds-subhead">Exits this month</h4>${recordsHtml}`
    + `<h4 class="ds-subhead">Reason not recorded</h4>${noReasonHtml}`;
}

export function exitCsv(view) {
  if (!view || typeof view !== 'object') return '';
  const lines = ['section,name,reason,count'];
  const objRows = (rows) => (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  for (const row of objRows(view.byReason)) lines.push(['reason', cleanText(row.name), cleanText(row.reason), safeCount(row.count)].map(csvCell).join(','));
  for (const row of objRows(view.byMohalla)) {
    lines.push(['mohalla', cleanText(row.name), 'all', safeCount(row.total)].map(csvCell).join(','));
    for (const reason of EXIT_REASONS) {
      lines.push(['mohalla-reason', cleanText(row.name), EXIT_REASON_LABELS[reason], safeCount(row[reason])].map(csvCell).join(','));
    }
  }
  for (const raw of objRows(view.monthRecords)) {
    const record = normalizeExitRecord(raw);
    if (!record) continue;
    lines.push(['record', record.customerName || record.customerId, EXIT_REASON_LABELS[record.reason], record.recordedDate || ''].map(csvCell).join(','));
  }
  for (const customer of objRows(view.noReason && view.noReason.customers)) {
    const id = idText(customer.customerId);
    if (!id) continue;
    lines.push(['no-reason', realText(customer.customerName) || id, 'reason not recorded', realText(customer.mohalla)].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function exitFilename(month) {
  const clean = validExitMonth(month) || 'all';
  return `exit-reasons-${clean}.csv`;
}
