// Plan 47 (Plan 1-100) — Per-customer speed and service-quality log.
//
// "My internet is slow" is argued from memory on both sides, because no
// record exists of what speed was actually measured at that house and
// when. This module is that record: one operator-entered entry per
// measurement — date, measured download/upload, where it was measured
// (near the router or in a far room), and a short note.
//
// Scope fence, stated plainly:
//   - It is import-free: the caller supplies every entry, and the
//     module never reads storage, the clock, or the network, and
//     never mutates an input.
//   - It is a record only. It is NOT a live speed test, NOT a billing
//     or package input, and it never changes any charge, bill,
//     payment, or ticket. A ticket may link to a log entry (the entry
//     carries an optional linked ticket id); linking never writes
//     into the ticket, and logging never touches a ticket.
//   - It is NOT the optical signal history (signal-history.js): that
//     log records dBm readings from the fibre plant. This log records
//     Mbps measurements at the house. Neither system reads or writes
//     the other, and this module holds no dBm, bill, payment, or
//     ticket-status field.
//   - An entry with no customer, an impossible date (2026-02-30),
//     a missing or non-finite speed, a negative speed, or a blank
//     location is refused outright, never stored half-formed. A
//     blank note or blank ticket link stays null ("not recorded"),
//     never guessed. Speeds are in Mbps, rounded to 2 decimals.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}


// Urdu/Arabic-Indic digits fold to ASCII so a date or figure typed on
// an Urdu keyboard is the same record, not a refused one.
function foldDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Placeholder ids ("unknown", "-", "n/a"...) name nobody: strangers
// must never share one record through them.
const PLACEHOLDER_IDS = new Set(['', '-', '--', '?', 'unknown', 'n/a', 'na', 'null', 'none', 'nil', 'not recorded', 'not set']);
function isPlaceholder(value) {
  return PLACEHOLDER_IDS.has(String(value ?? '').trim().toLowerCase());
}

// An id may arrive as a number from one store and a string from
// another; both spellings are the same id, one group.
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return text(value);
}

function csvCell(value) {
  let s = String(value ?? '');
  if (/^[\s\t]*[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function isRealDate(value) {
  if (typeof value !== 'string') return false;
  const folded = foldDigits(value.trim());
  if (!DATE_PATTERN.test(folded) || folded.startsWith('0000-')) return false;
  const [y, m, d] = folded.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidQualityDate(value) {
  return isRealDate(value);
}

function toSpeed(value) {
  // Strict decimal only: hex ("0x10"), scientific ("1e3") and unit
  // strings are damaged figures, never a measured speed. Urdu digits
  // fold first. A figure past any real package speed is damage too.
  let n = value;
  if (typeof value === 'string') {
    const folded = foldDigits(value.trim());
    if (!/^\+?\d+(\.\d+)?$/.test(folded)) return null;
    n = Number(folded);
  }
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100000) return null;
  const rounded = Math.round(n * 100) / 100;
  return Number.isFinite(rounded) ? rounded : null;
}

// Where the measurement was taken. The two plan-named spots get a
// canonical label; anything else is kept verbatim as the location
// note, so an operator's own wording is never rewritten.
export function normalizeQualityLocation(value) {
  const raw = text(value);
  if (!raw || isPlaceholder(raw)) return null;
  const key = raw.toLowerCase().replace(/[\s_-]+/g, ' ');
  if (key === 'near router' || key === 'near the router' || key === 'router') return 'Near router';
  if (key === 'far room' || key === 'far' || key === 'far end') return 'Far room';
  return raw;
}

export function normalizeQualityEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const customerId = idText(entry.customerId);
  const date = foldDigits(text(entry.date));
  const downloadMbps = toSpeed(entry.downloadMbps);
  const uploadMbps = toSpeed(entry.uploadMbps);
  const location = normalizeQualityLocation(entry.location);
  if (!customerId || isPlaceholder(customerId) || !isRealDate(date) || downloadMbps === null || uploadMbps === null || !location) return null;
  const note = text(entry.note);
  const linkedRaw = idText(entry.linkedTicketId);
  const linkedTicketId = linkedRaw && !isPlaceholder(linkedRaw) ? linkedRaw : '';
  const idRaw = idText(entry.id);
  return {
    id: idRaw && !isPlaceholder(idRaw) ? idRaw : null,
    customerId,
    date,
    downloadMbps,
    uploadMbps,
    location,
    note: note || null,
    linkedTicketId: linkedTicketId || null,
  };
}

function normalizeQualityEntries(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const entry of list) {
    const normalized = normalizeQualityEntry(entry);
    if (!normalized) continue;
    // Duplicate id in a damaged stored list: last recording wins
    // (recordQualityEntry semantics), never counted twice.
    if (normalized.id) {
      const earlier = out.findIndex((row) => row.id === normalized.id);
      if (earlier >= 0) out.splice(earlier, 1);
    }
    out.push(normalized);
  }
  return out;
}

function compareEntries(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return String(a.id ?? '').localeCompare(String(b.id ?? ''));
}

// Records one measurement. An invalid entry leaves the list
// unchanged (same reference, so the caller can tell nothing was
// stored); a valid one returns a new list, never a mutated input.
// A duplicate id replaces the earlier entry, so re-saving a
// corrected measurement never creates a second row for it.
export function recordQualityEntry(list, entry) {
  const normalized = normalizeQualityEntry(entry);
  if (!normalized) return list;
  const current = normalizeQualityEntries(list);
  if (normalized.id) {
    const existing = current.findIndex((item) => item.id === normalized.id);
    if (existing >= 0) {
      const next = current.slice();
      next[existing] = normalized;
      return next;
    }
  }
  return [...current, normalized];
}

export function entriesForCustomer(list, customerId) {
  const id = idText(customerId);
  if (!id || isPlaceholder(id)) return [];
  return normalizeQualityEntries(list)
    .filter((entry) => entry.customerId === id)
    .sort(compareEntries);
}

export function entriesForTicket(list, ticketId) {
  const id = idText(ticketId);
  if (!id || isPlaceholder(id)) return [];
  return normalizeQualityEntries(list)
    .filter((entry) => entry.linkedTicketId === id)
    .sort(compareEntries);
}

// The package speed alongside each entry, for comparison. The caller
// supplies the package speed (Mbps) — the module never reads a
// package record, so it can never re-price or re-derive one.
export function qualityEntriesWithComparison(entries, packageSpeedMbps) {
  const parsedTarget = toSpeed(packageSpeedMbps);
  // A package speed of zero is "not set", never a real target every
  // measurement beats.
  const target = parsedTarget === 0 ? null : parsedTarget;
  return normalizeQualityEntries(entries).sort(compareEntries).map((entry) => {
    let comparison = 'unknown';
    if (target !== null) {
      if (entry.downloadMbps > target) comparison = 'above';
      else if (entry.downloadMbps === target) comparison = 'at';
      else comparison = 'below';
    }
    return { ...entry, packageSpeedMbps: target, comparison };
  });
}

function average(values) {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100;
}

export function qualityLogSummary(entries, packageSpeedMbps) {
  const rows = qualityEntriesWithComparison(entries, packageSpeedMbps);
  if (rows.length === 0) {
    return { count: 0, latestDate: null, averageDownloadMbps: null, averageUploadMbps: null, belowPackageCount: 0, packageSpeedMbps: null };
  }
  return {
    count: rows.length,
    latestDate: rows[rows.length - 1].date,
    averageDownloadMbps: average(rows.map((row) => row.downloadMbps)),
    averageUploadMbps: average(rows.map((row) => row.uploadMbps)),
    belowPackageCount: rows.filter((row) => row.comparison === 'below').length,
    packageSpeedMbps: rows[0].packageSpeedMbps,
  };
}

// Plan 601 — labels object: the app passes t('prv_ql_*') values; every
// entry defaults to the exact English string this module used to
// hardcode, so existing callers are unchanged. The module never
// imports t(). The stored location stays the canonical 'Near router' /
// 'Far room' (data, never translated at record time); the Html maps
// those two canonical values to labels at render time, and any other
// operator wording renders verbatim.
const DEFAULT_LABELS = {
  noMeasurements: 'No speed measurements recorded yet.',
  summary: '{count} measurement{plural}, latest {date}, average {down} Mbps down / {up} Mbps up ({package}{below}).',
  packageNotSet: 'package speed not set',
  packageSpeed: 'package {speed} Mbps',
  below: ', {count} below the package speed',
  above: 'Above package',
  at: 'At package',
  belowPkg: 'Below package',
  noPackage: 'No package speed',
  headerDate: 'Date',
  headerDownload: 'Download',
  headerUpload: 'Upload',
  headerWhere: 'Where measured',
  headerPackage: 'Package',
  headerComparison: 'Comparison',
  headerNote: 'Note',
  headerTicket: 'Ticket',
  locNear: 'Near router',
  farRoom: 'Far room',
  notSet: 'Not set',
  notRecorded: 'Not recorded',
};

const fill = (template, params = {}) =>
  String(template ?? '').replaceAll(
    /\{(\w+)\}/g,
    (match, name) => (params[name] ?? match),
  );

function resolveLabels(labels) {
  return { ...DEFAULT_LABELS, ...(labels ?? {}) };
}

function locationLabel(location, labels) {
  if (location === 'Near router') return labels.locNear;
  if (location === 'Far room') return labels.farRoom;
  return location;
}

export function qualityLogSummaryText(entries, packageSpeedMbps, labels) {
  const L = resolveLabels(labels);
  const summary = qualityLogSummary(entries, packageSpeedMbps);
  if (summary.count === 0) return L.noMeasurements;
  const packagePart = summary.packageSpeedMbps === null
    ? L.packageNotSet
    : fill(L.packageSpeed, { speed: summary.packageSpeedMbps });
  const belowPart = summary.packageSpeedMbps === null
    ? ''
    : fill(L.below, { count: summary.belowPackageCount });
  return fill(L.summary, {
    count: summary.count,
    plural: summary.count === 1 ? '' : 's',
    date: summary.latestDate,
    down: summary.averageDownloadMbps,
    up: summary.averageUploadMbps,
    package: packagePart,
    below: belowPart,
  });
}

export function qualityLogHtml(entries, packageSpeedMbps, labels) {
  const L = resolveLabels(labels);
  const rows = qualityEntriesWithComparison(entries, packageSpeedMbps);
  if (rows.length === 0) return `<p class="empty-state">${escapeHtml(L.noMeasurements)}</p>`;
  const comparisonLabel = { above: L.above, at: L.at, below: L.belowPkg, unknown: L.noPackage };
  return `<table class="quality-log-table"><thead><tr><th>${escapeHtml(L.headerDate)}</th><th>${escapeHtml(L.headerDownload)}</th><th>${escapeHtml(L.headerUpload)}</th><th>${escapeHtml(L.headerWhere)}</th><th>${escapeHtml(L.headerPackage)}</th><th>${escapeHtml(L.headerComparison)}</th><th>${escapeHtml(L.headerNote)}</th><th>${escapeHtml(L.headerTicket)}</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(row.date)}</td><td>${escapeHtml(String(row.downloadMbps))} Mbps</td><td>${escapeHtml(String(row.uploadMbps))} Mbps</td><td>${escapeHtml(locationLabel(row.location, L))}</td><td>${row.packageSpeedMbps === null ? escapeHtml(L.notSet) : `${escapeHtml(String(row.packageSpeedMbps))} Mbps`}</td><td>${escapeHtml(comparisonLabel[row.comparison])}</td><td>${row.note === null ? escapeHtml(L.notRecorded) : escapeHtml(row.note)}</td><td>${row.linkedTicketId === null ? '—' : escapeHtml(row.linkedTicketId)}</td></tr>`).join('')}</tbody></table>`;
}

export function qualityLogCsv(entries, packageSpeedMbps) {
  const rows = qualityEntriesWithComparison(entries, packageSpeedMbps);
  const header = 'date,download_mbps,upload_mbps,location,package_mbps,comparison,note,ticket_id';
  const lines = rows.map((row) => [row.date, row.downloadMbps, row.uploadMbps, row.location, row.packageSpeedMbps ?? '', row.comparison, row.note ?? '', row.linkedTicketId ?? ''].map(csvCell).join(','));
  return [header, ...lines].join('\n');
}

export function qualityLogFilename(customerId) {
  const safe = idText(customerId).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'customer';
  return `quality-log-${safe}.csv`;
}
