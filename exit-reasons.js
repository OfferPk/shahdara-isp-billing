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

const PLACEHOLDERS = new Set(['', '-', '\u2014', '\u2013', 'n/a', 'na', 'none', 'null', 'undefined', 'not recorded', 'not available', 'unknown', 'not set', 'tbd', 'missing', 'no name', '--', '?']);
function foldDigits(value) {
  if (typeof value !== 'string') return value;
  return foldWide(value).replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660);
  });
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

function isPlaceholder(value) {
  const key = foldWide(text(value)).replace(/[\u200b-\u200d]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  if (PLACEHOLDERS.has(key)) return true;
  // Re-audit 2: compound placeholder parts are still placeholders;
  // a real compound name is kept.
  const foldedKey = key.replace(/\bn\/a\b/g, 'na').replace(/\bn\.a\./g, 'na');
  const parts = foldedKey.split(/\s*[/|,;&+]\s*|\s+-\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDERS.has(part))) return true;
  const words = foldedKey.split(' ').filter(Boolean);
  const placeholderWords = new Set(['unknown', 'none', 'null', 'undefined', 'tbd', 'missing', 'not', 'set', 'available', 'recorded', 'no', 'name', 'na', 'n/a']);
  return words.length > 1 && words.every((word) => placeholderWords.has(word));
}
function cleanDisplay(value) {
  const clean = foldWide(text(value))
    .replace(/[\u200b-\u200d]/g, ' ')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return isPlaceholder(clean) ? '' : clean;
}
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  const clean = cleanDisplay(value);
  return /^-?\d+(\.\d+)?$/.test(clean) && Number(clean) <= 0 ? '' : clean;
}
function formulaSafe(cell) {
  return /^[=+\-@]/.test(cell.replace(/^\s+/, '')) ? `'${cell}` : cell;
}

function safeCount(value) {
  return Number.isFinite(Number(value)) && Number(value) > 0 ? Math.floor(Number(value)) : 0;
}
function reasonLabel(reason) {
  return Object.prototype.hasOwnProperty.call(EXIT_REASON_LABELS, reason) ? EXIT_REASON_LABELS[reason] : text(reason);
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
  const cell = formulaSafe(String(value ?? ''));
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function validExitDate(value) {
  const clean = foldDigits(text(value));
  if (!DATE_RE.test(clean)) return null;
  const [year, month, day] = clean.split('-').map(Number);
  if (year < 1900 || year > 2100) return null;
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return clean;
}

export function validExitMonth(value) {
  const clean = foldDigits(text(value));
  if (!MONTH_RE.test(clean)) return null;
  const [year, month] = clean.split('-').map(Number);
  if (month < 1 || month > 12 || year < 1900 || year > 2100) return null;
  return clean;
}

// Canonical mohalla for grouping: leading "Mohalla" stripped,
// case-insensitive, aliases resolved. Unknown areas keep their own
// readable label and are grouped by their lower-cased name, never
// dropped into a guessed mohalla.
function canonDateInput(value) {
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(foldDigits(text(value)));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : value;
}
function canonMonthInput(value) {
  const match = /^(\d{4})[-/.](\d{2})$/.exec(foldDigits(text(value)));
  return match ? `${match[1]}-${match[2]}` : value;
}

export function canonicalExitMohalla(value) {
  const raw = cleanDisplay(value);
  if (!raw) return { key: '__unassigned__', label: 'Unassigned' };
  const stripped = raw.replace(/^mohalla[\s:.-]+/i, '').trim()
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '');
  if (!stripped || isPlaceholder(stripped)) return { key: '__unassigned__', label: 'Unassigned' };
  const lower = stripped.toLowerCase();
  const alias = Object.prototype.hasOwnProperty.call(MOHALLA_ALIASES, lower) ? MOHALLA_ALIASES[lower] : null;
  if (alias) return { key: alias, label: alias };
  return { key: lower, label: stripped };
}

export function normalizeExitRecord(raw) {
  try { return normalizeExitRecordInner(raw); } catch { return null; }
}
function normalizeExitRecordInner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const customerId = idText(raw.customerId);
  if (!customerId) return null;
  const reasonKey = foldWide(text(raw.reason)).toLowerCase().replace(/[\u200b-\u200d]/g, ' ')
    .replace(/^[\s()[\]{}<>.,;:!?'"-]+|[\s()[\]{}<>.,;:!?'"-]+$/g, '').replace(/[\s-]+/g, '_');
  const reasonAliases = { price_too_high: 'price', competitor_offer: 'competitor' };
  const reason = Object.prototype.hasOwnProperty.call(reasonAliases, reasonKey) ? reasonAliases[reasonKey] : reasonKey;
  if (!EXIT_REASONS.includes(reason)) return null;
  let recordedDate = null;
  if (raw.recordedDate !== undefined && raw.recordedDate !== null && !(typeof raw.recordedDate === 'string' && text(raw.recordedDate) === '')) {
    if (typeof raw.recordedDate !== 'string') return null;
    recordedDate = validExitDate(canonDateInput(raw.recordedDate));
    if (!recordedDate) return null;
  }
  return {
    customerId,
    customerName: cleanDisplay(raw.customerName),
    mohalla: cleanDisplay(raw.mohalla),
    reason,
    note: cleanDisplay(raw.note),
    recordedDate,
  };
}

export function normalizeExitRecordList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const raw of list) {
    const record = normalizeExitRecord(raw);
    if (record) byId.set(canonIdKey(record.customerId), record);
  }
  return [...byId.values()];
}

export function findExitRecord(list, customerId) {
  const id = canonIdKey(customerId);
  if (!id) return null;
  return normalizeExitRecordList(list).find((record) => canonIdKey(record.customerId) === id) ?? null;
}

export function upsertExitRecord(list, raw) {
  const record = normalizeExitRecord(raw);
  if (!record) return normalizeExitRecordList(list);
  const clean = normalizeExitRecordList(list).filter((item) => canonIdKey(item.customerId) !== canonIdKey(record.customerId));
  clean.push(record);
  return clean;
}

export function removeExitRecord(list, customerId) {
  const id = canonIdKey(customerId);
  if (!id) return normalizeExitRecordList(list);
  return normalizeExitRecordList(list).filter((record) => canonIdKey(record.customerId) !== id);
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
  const cleanMonth = validExitMonth(canonMonthInput(month));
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
  const recordedIds = new Set(cleanRecords.map((record) => canonIdKey(record.customerId)));
  const seenDeparted = new Set();
  const noReasonCustomers = (Array.isArray(departedCustomers) ? departedCustomers : [])
    .filter((customer) => customer && typeof customer === 'object')
    .filter((customer) => {
      let id;
      try { const rawId = idText(customer.id); if (!rawId) return false; id = canonIdKey(rawId); } catch { return false; }
      if (!id || recordedIds.has(id) || seenDeparted.has(id)) return false;
      seenDeparted.add(id);
      return true;
    })
    .map((customer) => {
      try {
        return {
          customerId: idText(customer.id),
          customerName: cleanDisplay(customer.name),
          mohalla: canonicalExitMohalla(cleanDisplay(customer.mohalla) || cleanDisplay(customer.area)).label,
        };
      } catch { return null; }
    })
    .filter(Boolean);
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

function cappedTotal(view, totals) {
  try {
    const rows = (Array.isArray(view.byReason) ? view.byReason : []).filter((row) => row && typeof row === 'object');
    if (rows.length === 0) return safeCount(totals.total);
    const reasonSum = rows.reduce((sum, row) => { try { return sum + safeCount(row.count); } catch { return sum; } }, 0);
    return Math.min(safeCount(totals.total), reasonSum);
  } catch { return safeCount(totals.total); }
}

export function exitSummaryText(view) {
  try { return exitSummaryTextInner(view); } catch { return 'No exit view.'; }
}
function exitSummaryTextInner(view) {
  if (!view || typeof view !== 'object') return 'No exit view.';
  const t = view.totals && typeof view.totals === 'object' ? view.totals : emptyReasonCounts();
  const top = Array.isArray(view.byReason)
    ? view.byReason.filter((row) => { try { return row && typeof row === 'object' && safeCount(row.count) > 0; } catch { return false; } }).map((row) => `${text(row.name)} ${safeCount(row.count)}`).join(', ')
    : '';
  const noReasonTotal = view.noReason && typeof view.noReason === 'object' ? safeCount(view.noReason.total) : 0;
  return `${text(view.month)}: ${cappedTotal(view, t)} exit(s) recorded${top ? ` (${top})` : ''}; ${noReasonTotal} departed customer(s) with no reason recorded.`;
}

function reasonRowsHtml(rows) {
  const clean = (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  if (clean.length === 0) return '<p class="ds-note-text">No exits recorded.</p>';
  const body = clean.map((row) => `<tr><td>${escapeHtml(row.name)}</td><td>${safeCount(row.count)}</td></tr>`).join('');
  return `<table><thead><tr><th>Reason</th><th>Exits</th></tr></thead><tbody>${body}</tbody></table>`;
}

function mohallaRowsHtml(rows) {
  const clean = (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  if (clean.length === 0) return '<p class="ds-note-text">No exits recorded.</p>';
  const head = `<th>Mohalla</th>${EXIT_REASONS.map((reason) => `<th>${escapeHtml(EXIT_REASON_LABELS[reason])}</th>`).join('')}<th>Total</th>`;
  const body = clean.map((row) => `<tr><td>${escapeHtml(row.name)}</td>${EXIT_REASONS.map((reason) => `<td>${safeCount(row[reason])}</td>`).join('')}<td>${safeCount(row.total)}</td></tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function exitHtml(view) {
  try { return exitHtmlInner(view); } catch { return '<p class="ds-note-text">No exit view for this month.</p>'; }
}
function exitHtmlInner(view) {
  if (!view || typeof view !== 'object') return '<p class="ds-note-text">No exit view for this month.</p>';
  const t = view.totals && typeof view.totals === 'object' ? view.totals : emptyReasonCounts();
  const records = (Array.isArray(view.monthRecords) ? view.monthRecords : []).filter((record) => record && typeof record === 'object');
  const recordsHtml = records.length === 0
    ? '<p class="ds-note-text">No exits recorded this month.</p>'
    : `<table><thead><tr><th>Customer</th><th>Mohalla</th><th>Reason</th><th>Recorded</th><th>Note</th></tr></thead><tbody>${records.map((record) => { try { return `<tr><td>${escapeHtml(record.customerName || record.customerId)}</td><td>${escapeHtml(canonicalExitMohalla(record.mohalla).label)}</td><td>${escapeHtml(reasonLabel(record.reason))}</td><td>${escapeHtml(record.recordedDate || 'Not recorded')}</td><td>${escapeHtml(record.note || '—')}</td></tr>`; } catch { return ''; } }).join('')}</tbody></table>`;
  const noReason = view.noReason && typeof view.noReason === 'object'
    ? { total: safeCount(view.noReason.total), customers: Array.isArray(view.noReason.customers) ? view.noReason.customers : [] }
    : { total: 0, customers: [] };
  const noReasonHtml = noReason.total === 0
    ? '<p class="ds-note-text">Every departed customer has a recorded reason.</p>'
    : `<p class="ds-note-text">${noReason.total} departed customer(s) with no reason recorded (not month-scoped: a departed record carries no exit month of its own, so no month is guessed for them).</p>`;
  return `<p class="ds-note-text">${escapeHtml(view.month)}: ${cappedTotal(view, t)} exit(s) recorded. ${safeCount(view.undatedRecords) ? `${safeCount(view.undatedRecords)} record(s) with no recorded date belong to no month. ` : ''}${escapeHtml(exitSummaryText(view))}</p>`
    + `<h4 class="ds-subhead">By reason</h4>${reasonRowsHtml(view.byReason)}`
    + `<h4 class="ds-subhead">By mohalla</h4>${mohallaRowsHtml(view.byMohalla)}`
    + `<h4 class="ds-subhead">Exits this month</h4>${recordsHtml}`
    + `<h4 class="ds-subhead">Reason not recorded</h4>${noReasonHtml}`;
}

export function exitCsv(view) {
  try { return exitCsvInner(view); } catch { return ''; }
}
function exitCsvInner(view) {
  if (!view || typeof view !== 'object') return '';
  const lines = ['section,name,reason,count'];
  const rowsOf = (value) => (Array.isArray(value) ? value : []).filter((row) => row && typeof row === 'object');
  for (const row of rowsOf(view.byReason)) lines.push(['reason', row.name, row.reason, safeCount(row.count)].map(csvCell).join(','));
  for (const row of rowsOf(view.byMohalla)) {
    lines.push(['mohalla', row.name, 'all', safeCount(row.total)].map(csvCell).join(','));
    for (const reason of EXIT_REASONS) {
      lines.push(['mohalla-reason', row.name, EXIT_REASON_LABELS[reason], safeCount(row[reason])].map(csvCell).join(','));
    }
  }
  for (const record of rowsOf(view.monthRecords)) {
    lines.push(['record', record.customerName || record.customerId, reasonLabel(record.reason), record.recordedDate || ''].map(csvCell).join(','));
  }
  for (const customer of rowsOf(view.noReason && view.noReason.customers)) {
    lines.push(['no-reason', customer.customerName || customer.customerId, 'reason not recorded', customer.mohalla].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function exitFilename(month) {
  const clean = validExitMonth(canonMonthInput(month)) || 'all';
  return `exit-reasons-${clean}.csv`;
}
