// Plan 26 — capacity forecast with a second-unit readiness signal.
//
// A read-only view built from the Plan 17 connection register only.
// It counts, per unit, the ports used, the ports free, and the
// customers per splitter segment, and it raises a visible readiness
// signal when a unit's used share reaches the operator-set threshold
// (default 80%). It never polls live hardware, never changes a
// customer, port or billing record, and never orders or provisions
// anything: the signal is information for the owner to budget and
// order in time, not an action.
//
// Honesty rules, mirroring Plan 17: a unit's free ports and used
// share are unknown (null), never guessed, unless the caller states
// that unit's total port count; a non-numeric used port also makes
// free unknown, because the free list cannot be enumerated. A record
// without a port still counts toward its unit's customer and splitter
// counts, but toward no used port. Changing the threshold changes
// only which units are signalled — never any record.

export const CAPACITY_FORECAST_DEFAULT_THRESHOLD = 80;


const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'not set', 'not-set', 'unknown', 'none', 'null', 'undefined', 'no mohalla', 'no unit', 'no splitter']);
function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const c = ch.codePointAt(0);
    if (c >= 0x06f0 && c <= 0x06f9) return String(c - 0x06f0);
    if (c >= 0x0660 && c <= 0x0669) return String(c - 0x0660);
    return String(c - 0xff10);
  }).replace(/٫/g, '.').replace(/٬/g, ',').replace(/−/g, '-');
}
function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const out = foldDigits(value).normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0000-\u001F\u007F-\u009F\u00AD\u061C\u0640]/g, '')
    .replace(/\s+/gu, ' ').trim();
  const bare = out.toLowerCase().replace(/^[\s()\[\]{}<>"'.,;:!?|\\_-]+|[\s()\[\]{}<>"'.,;:!?|\\_-]+$/g, '');
  return PLACEHOLDERS.has(out.toLowerCase()) || PLACEHOLDERS.has(bare) ? '' : out;
}
function strictNumber(value, { integer = false, min = null, max = 1000000000 } = {}) {
  let n;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    let s = foldDigits(value).trim();
    if (!s || PLACEHOLDERS.has(s.toLowerCase())) return null;
    if (s.includes(',')) {
      if (!/^[+-]?(\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(s)) return null;
      s = s.replaceAll(',', '');
    }
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
    n = Number(s);
  } else return null;
  if (!Number.isFinite(n) || Math.abs(n) > max) return null;
  if (integer && !Number.isInteger(n)) return null;
  if (min !== null && n < min) return null;
  return n;
}
function safeGet(row, key) {
  try { return row?.[key]; } catch { return undefined; }
}
function flagTrue(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return ['true', 'yes', 'y', '1', 'archived', 'deleted'].includes(cleanText(value).toLowerCase());
  return false;
}
function isDeadRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return true;
  if (flagTrue(safeGet(row, 'archived')) || flagTrue(safeGet(row, 'deleted')) || flagTrue(safeGet(row, 'isArchived')) || flagTrue(safeGet(row, 'isDeleted'))) return true;
  const status = cleanText(safeGet(row, 'status') ?? safeGet(row, 'state') ?? '').toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  return ['archived', 'deleted', 'removed', 'dead'].includes(status);
}
function idKey(row) {
  const raw = safeGet(row, 'customerId') ?? safeGet(row, 'id');
  const id = cleanText(raw);
  return id ? id.toLowerCase().replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, '')) : '';
}

function text(value) { return cleanText(value); }
function upper(value) { return cleanText(value).toUpperCase(); }
function safeCount(value) { const n = strictNumber(value, { integer: true, min: 0 }); return n === null ? 0 : n; }
function safeUnits(forecast) {
  return (Array.isArray(forecast?.units) ? forecast.units : []).filter((u) => u && typeof u === 'object' && !Array.isArray(u))
    .map((u) => ({ ...u, label: cleanText(u.label) || 'Unassigned', usedCount: safeCount(u.usedCount),
      freeCount: u.freeCount === null || u.freeCount === undefined ? null : safeCount(u.freeCount),
      totalPorts: strictNumber(u.totalPorts, { integer: true, min: 1, max: 100000 }),
      usedPercent: strictNumber(u.usedPercent, { min: 0 }), customerCount: safeCount(u.customerCount),
      signal: flagTrue(safeGet(u, 'signal')), splitters: (Array.isArray(u.splitters) ? u.splitters : [])
        .filter((x) => x && typeof x === 'object').map((x) => ({ ...x, label: cleanText(x.label) || 'No splitter recorded', customerCount: safeCount(x.customerCount) })) }));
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
  let cell = cleanText(value) || (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
  if (/^[=+\-@|%\t\r]/.test(cell)) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

function compareNames(a, b) {
  const nameA = (a.customerName || a.customerId).toLowerCase();
  const nameB = (b.customerName || b.customerId).toLowerCase();
  if (nameA < nameB) return -1;
  if (nameA > nameB) return 1;
  return a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0;
}

function isNumericPort(port) {
  return /^\d+$/.test(port);
}

function comparePorts(a, b) {
  const numericA = isNumericPort(a);
  const numericB = isNumericPort(b);
  if (numericA && numericB) return Number(a) - Number(b);
  if (numericA) return -1;
  if (numericB) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

// The readiness threshold is a percent in (0, 100]. Anything else —
// zero, negative, over 100, non-numeric — falls back to the default
// as a whole, so an invalid setting can never signal everything or
// signal nothing.
export function normalizeCapacityThreshold(value) {
  const n = strictNumber(value, { min: 0, max: 100 });
  if (n !== null && n > 0) return n;
  return CAPACITY_FORECAST_DEFAULT_THRESHOLD;
}

export function normalizeCapacityRecord(raw) {
  if (isDeadRow(raw)) return null;
  try {
    for (const k of ['customerId', 'id', 'customerName', 'name', 'unitId', 'oltId', 'olt', 'oltName', 'ponPort', 'pon', 'port', 'splitter', 'splitterId', 'splitterBoxId', 'box']) void raw[k];
  } catch { return null; }
  const customerId = text(safeGet(raw, 'customerId') ?? safeGet(raw, 'id'));
  if (!customerId) return null;
  let ponPort = upper(safeGet(raw, 'ponPort') ?? safeGet(raw, 'pon') ?? safeGet(raw, 'port'));
  const portMatch = ponPort.match(/^\+?(\d+)(?:\.0+)?$/);
  if (portMatch) {
    const n = strictNumber(portMatch[1], { integer: true, min: 1, max: 100000 });
    ponPort = n === null ? '' : String(n);
  } else if (/^[+-]?\d/.test(ponPort)) ponPort = '';
  return {
    customerId,
    customerName: text(safeGet(raw, 'customerName') ?? safeGet(raw, 'name')),
    unitId: text(safeGet(raw, 'unitId') ?? safeGet(raw, 'oltId') ?? safeGet(raw, 'olt') ?? safeGet(raw, 'oltName')),
    ponPort,
    splitter: text(safeGet(raw, 'splitter') ?? safeGet(raw, 'splitterId') ?? safeGet(raw, 'splitterBoxId') ?? safeGet(raw, 'box')),
  };
}

// Records normalised, de-duplicated (last row per customer wins),
// sorted by customer name A–Z. Inputs are never mutated.
export function normalizeCapacityRecords(records) {
  const byCustomer = new Map();
  for (const raw of Array.isArray(records) ? records : []) {
    const normalised = normalizeCapacityRecord(raw);
    if (normalised) byCustomer.set(idKey(normalised), normalised);
  }
  return [...byCustomer.values()].sort(compareNames);
}

function normalizePortTotals(portTotals) {
  const totals = new Map();
  if (portTotals && typeof portTotals === 'object' && !Array.isArray(portTotals)) {
    for (const unitId of Object.keys(portTotals)) {
      const total = safeGet(portTotals, unitId);
      const label = text(unitId);
      const n = strictNumber(total, { integer: true, min: 1, max: 100000 });
      if (label && n !== null) totals.set(label.toLowerCase(), { label, total: n });
    }
  }
  return totals;
}

// The forecast. `records` are Plan 17 connection-register rows;
// `portTotals` maps a unit id to its caller-stated total port count;
// `options.threshold` is the readiness threshold percent.
export function buildCapacityForecast(records, portTotals, options = {}) {
  const normalised = normalizeCapacityRecords(records);
  const totals = normalizePortTotals(portTotals);
  const threshold = normalizeCapacityThreshold(safeGet(options, 'threshold') ?? safeGet(options, 'readinessThreshold'));
  const byUnit = new Map();
  const ensure = (unitId) => {
    const key = unitId.toLowerCase();
    if (!byUnit.has(key)) byUnit.set(key, { unitId, rows: [] });
    return byUnit.get(key);
  };
  for (const record of normalised) ensure(record.unitId).rows.push(record);
  for (const entry of totals.values()) ensure(entry.label);
  const units = [...byUnit.values()].map((group) => {
    const holders = group.rows.filter((r) => r.ponPort);
    const usedPorts = [...new Set(holders.map((r) => r.ponPort))].sort(comparePorts);
    const totalPorts = totals.get(group.unitId.toLowerCase())?.total ?? null;
    const allNumeric = usedPorts.every(isNumericPort);
    let freePorts = null;
    if (totalPorts !== null && allNumeric) {
      const usedNumbers = new Set(usedPorts.map(Number));
      freePorts = [];
      for (let port = 1; port <= totalPorts; port += 1) {
        if (!usedNumbers.has(port)) freePorts.push(String(port));
      }
    }
    const usedPercent = totalPorts === null ? null : round1((usedPorts.length / totalPorts) * 100);
    const signal = usedPercent !== null && usedPercent >= threshold;
    const splitterCounts = new Map();
    for (const row of group.rows) {
      const key = (row.splitter || '').toLowerCase();
      const entry = splitterCounts.get(key) ?? { splitter: row.splitter || '', customerCount: 0 };
      entry.customerCount += 1;
      splitterCounts.set(key, entry);
    }
    const splitters = [...splitterCounts.values()].map(({ splitter, customerCount }) => ({
      splitter,
      label: splitter || 'No splitter recorded',
      customerCount,
    })).sort((a, b) => b.customerCount - a.customerCount || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
    return {
      unitId: group.unitId,
      label: group.unitId || 'Unassigned',
      usedPorts,
      usedCount: usedPorts.length,
      totalPorts,
      freePorts,
      freeCount: freePorts === null ? null : freePorts.length,
      usedPercent,
      signal,
      trigger: signal
        ? { usedCount: usedPorts.length, totalPorts, usedPercent, threshold }
        : null,
      customerCount: group.rows.length,
      customersWithoutPort: group.rows.length - holders.length,
      splitters,
    };
  }).sort((a, b) => (a.unitId < b.unitId ? -1 : a.unitId > b.unitId ? 1 : 0));
  const signalled = units.filter((u) => u.signal);
  return {
    units,
    threshold,
    totalRecords: normalised.length,
    totalUsed: new Set(normalised.filter((r) => r.ponPort).map((r) => `${r.unitId.toLowerCase()}\n${r.ponPort}`)).size,
    signalledUnits: signalled.map((u) => u.unitId),
    signalCount: signalled.length,
    overallSignal: signalled.length ? signalled[0].trigger : null,
    overallSignalUnit: signalled.length ? signalled[0].label : null,
  };
}

export function capacityForecastSummaryText(forecast) {
  const units = safeUnits(forecast);
  const signalCount = safeCount(forecast?.signalCount);
  forecast = { ...forecast, threshold: normalizeCapacityThreshold(forecast?.threshold), totalUsed: safeCount(forecast?.totalUsed) };
  const signalNote = signalCount
    ? ` · ${signalCount} readiness signal${signalCount === 1 ? '' : 's'} at ${forecast.threshold}%`
    : ` · no unit at the ${forecast?.threshold ?? CAPACITY_FORECAST_DEFAULT_THRESHOLD}% threshold`;
  return `${units.length} unit${units.length === 1 ? '' : 's'} · ${forecast?.totalUsed ?? 0} port${(forecast?.totalUsed ?? 0) === 1 ? '' : 's'} used${signalNote}`;
}

export function capacityForecastHtml(forecast) {
  const units = safeUnits(forecast);
  const sig = forecast?.overallSignal && typeof forecast.overallSignal === 'object' ? forecast.overallSignal : null;
  forecast = { ...forecast, overallSignalUnit: cleanText(forecast?.overallSignalUnit) || 'Unassigned',
    overallSignal: sig ? { usedCount: safeCount(sig.usedCount), totalPorts: safeCount(sig.totalPorts),
      usedPercent: strictNumber(sig.usedPercent, { min: 0 }) ?? 0, threshold: normalizeCapacityThreshold(sig.threshold) } : null };
  const banner = forecast?.overallSignal
    ? `<p class="capacity-signal">⚠️ Readiness signal: ${escapeHtml(forecast.overallSignalUnit)} is at ${forecast.overallSignal.usedCount} of ${forecast.overallSignal.totalPorts} ports used (${forecast.overallSignal.usedPercent}%, threshold ${forecast.overallSignal.threshold}%) — start planning the second unit now, before new connections cannot be placed.</p>`
    : '<p>No unit has reached the readiness threshold yet.</p>';
  const unitRows = units.map((u) => `<tr><td>${escapeHtml(u.label)}</td><td>${u.usedCount}</td><td>${u.freeCount === null ? 'Unknown (set total ports)' : u.freeCount}</td><td>${u.totalPorts === null ? '—' : u.totalPorts}</td><td>${u.usedPercent === null ? '—' : `${u.usedPercent}%`}</td><td>${u.customerCount}</td><td>${u.signal ? '⚠️ At threshold' : '—'}</td></tr>`).join('');
  const splitterRows = units.flatMap((u) => u.splitters.map((s) => `<tr><td>${escapeHtml(u.label)}</td><td>${escapeHtml(s.label)}</td><td>${s.customerCount}</td></tr>`)).join('');
  // Owner 5-part fix: the seven-column ports table scrolls inside its
  // own card on a phone instead of clipping the right-side columns.
  // (The narrow three-column splitter table fits and keeps no wrapper.)
  return `<div class="capacity-forecast">${banner}<h4>Ports per unit — used versus free</h4><div class="table-scroll"><table><thead><tr><th>Unit</th><th>Used ports</th><th>Free ports</th><th>Total ports</th><th>Used</th><th>Customers</th><th>Signal</th></tr></thead><tbody>${unitRows || '<tr><td colspan="7">No connection records yet</td></tr>'}</tbody></table></div><h4>Customers per splitter segment</h4><table><thead><tr><th>Unit</th><th>Splitter</th><th>Customers</th></tr></thead><tbody>${splitterRows || '<tr><td colspan="3">No connection records yet</td></tr>'}</tbody></table></div>`;
}

export function capacityForecastCsv(forecast) {
  const header = 'Unit,Used ports,Free ports,Total ports,Used %,Customers,Splitters,Signal';
  const rows = safeUnits(forecast).map((u) => [
    u.label,
    u.usedCount,
    u.freeCount === null ? 'Unknown' : u.freeCount,
    u.totalPorts === null ? '' : u.totalPorts,
    u.usedPercent === null ? '' : `${u.usedPercent}%`,
    u.customerCount,
    u.splitters.map((s) => `${s.label}: ${s.customerCount}`).join('; '),
    u.signal ? 'At threshold' : '',
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function capacityForecastFilename() {
  return 'capacity-forecast.csv';
}
