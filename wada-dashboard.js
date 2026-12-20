// Profile polish #8 — Wada dashboard: every wada, counted.
//
// The polish #5 wada record store already holds each promise with
// an explicit outcome (kept on time, kept late, broken, still open)
// and counts a customer's health in plain words with no scores and
// no percentages. This module is the one place where points and
// percentages live: it reads that store only and adds the dashboard
// on top — totals, a pie chart, per-customer points, and a search.
//
// Points (the user's own rules, 2026-11-06): every completed wada
// is +5 points, whether kept on time or kept late, and every broken
// wada is −5 points. A customer whose points reach 100 or more is
// Trusted and shows green. Below 100 the customer shows red, with
// the chance of keeping a wada written out from history: kept
// wadas divided by all closed wadas, as a whole percent. A customer
// with no closed wada yet has no history to rate, so no chance is
// shown for them. Twenty net kept wadas reach the 100-point mark.
//
// The pie chart slices are kept on time, kept late, broken, and
// still open, in that fixed order, and their whole-percent shares
// always add to 100 (largest-remainder rounding). The chart itself
// is a plain CSS conic gradient — this app is offline with no chart
// library, so nothing is fetched and nothing is drawn by script.
//
// This module never reads or writes the single live promise on the
// customer record, the amount-required promise history, or the
// service-promise trackers, and it never changes any wada, bill,
// payment, or customer record by itself: it only reads the wada
// list the caller supplies. It is pure and import-free: the caller
// supplies every record, and the module never reads storage, the
// clock, or the network, and never mutates an input. Dates are
// strict YYYY-MM-DD strings checked against the real calendar by
// integer arithmetic, so no clock object is ever used.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Points for one completed wada (kept on time or kept late). */
export const WADA_DASHBOARD_POINTS_KEPT = 5;
/** Points for one broken wada. */
export const WADA_DASHBOARD_POINTS_BROKEN = -5;
/** Points at or above which a customer reads as Trusted. */
export const WADA_DASHBOARD_TRUSTED_POINTS = 100;

/** Pie slices in fixed order: key, label, and chart colour. */
export const WADA_DASHBOARD_SLICES = Object.freeze([
  { key: 'kept', label: 'Kept on time', color: '#16a34a' },
  { key: 'keptLate', label: 'Kept late', color: '#d97706' },
  { key: 'broken', label: 'Broken', color: '#dc2626' },
  { key: 'pending', label: 'Still open', color: '#94a3b8' }
]);

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
function isStrictWadaDashboardDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || month < 1 || month > 12) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function foldDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

function safeGet(obj, key) { try { return obj ? obj[key] : undefined; } catch { return undefined; } }
function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return foldDigits(value.normalize('NFKC'))
    .replace(/[\u0000-\u001f\u007f\u00ad\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim();
}
function canonicalKey(value) {
  return cleanText(value).toLowerCase().replace(/\s+/g, '').replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}

const PLACEHOLDERS = new Set(['', '-', '--', '\u2014', '\u2013', 'null', 'undefined', 'n/a', 'na', 'none', 'unknown', 'tbd', 'nil', '?', 'not recorded', 'not available', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function cleanCount(value) {
  if (typeof value === 'boolean') return 0;
  let n = value;
  if (typeof value === 'string') {
    const text = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').trim();
    n = (/^\d{1,3}(,\d{3})+$/.test(text) || /^\d{1,2}(,\d{2})*,\d{3}$/.test(text) || /^\d+$/.test(text))
      ? Number(text.replace(/,/g, '')) : NaN;
  }
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function cleanKey(value) {
  return cleanText(value).toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = cleanText(value) || String(value ?? '');
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function cleanWadaDashboardStatus(value) {
  const status = cleanKey(value).replace(/[\s_-]+/g, '');
  if (['kept', 'keptontime', 'ontime', 'fulfilledontime'].includes(status)) return 'kept';
  if (['keptlate', 'late', 'fulfilledlate'].includes(status)) return 'keptLate';
  if (['broken', 'missed', 'failed'].includes(status)) return 'broken';
  if (['pending', 'open', 'stillopen', 'awaiting'].includes(status)) return 'pending';
  return null;
}

/**
 * The dashboard counts only well-formed wadas: an id, a customer,
 * a strict promised date, and one of the four known outcomes. A
 * record with an unknown outcome is not a counted wada — it is
 * left out rather than guessed as open.
 */
function normalizeWadaDashboardRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const id = cleanText(safeGet(record, 'id'));
  const customer = cleanText(safeGet(record, 'customer'));
  const promisedDate = cleanText(safeGet(record, 'promisedDate'));
  if (!id || !customer || PLACEHOLDERS.has(cleanKey(id)) || PLACEHOLDERS.has(cleanKey(customer)) || !isStrictWadaDashboardDate(promisedDate)) return null;
  let status = cleanWadaDashboardStatus(safeGet(record, 'status'));
  if (!status) return null;
  const closedDate = cleanText(safeGet(record, 'closedDate'));
  if ((status === 'kept' || status === 'keptLate') && isStrictWadaDashboardDate(closedDate)) {
    status = closedDate <= promisedDate ? 'kept' : 'keptLate';
  }
  return { id, customer, promisedDate, status };
}

export function normalizeWadaDashboardList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const record = normalizeWadaDashboardRecord(item);
    if (!record || seen.has(canonicalKey(record.id))) continue;
    seen.add(canonicalKey(record.id));
    out.push(record);
  }
  return out;
}

/**
 * Whole-percent shares that always add to 100 (largest-remainder
 * rounding, ties broken by slice order). All zeros when nothing
 * is counted.
 */
function reconciledShares(counts, total) {
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((count) => (count * 100) / total);
  const shares = exact.map((share) => Math.floor(share));
  let remainder = 100 - shares.reduce((sum, share) => sum + share, 0);
  const order = exact
    .map((share, index) => ({ index, frac: share - Math.floor(share) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (let k = 0; k < remainder; k += 1) {
    shares[order[k % order.length].index] += 1;
  }
  return shares;
}

/** Counts of one customer's wadas, by outcome. */
function countsForCustomer(records) {
  const counts = { kept: 0, keptLate: 0, broken: 0, pending: 0, total: records.length };
  for (const record of records) {
    if (record.status === 'kept') counts.kept += 1;
    else if (record.status === 'keptLate') counts.keptLate += 1;
    else if (record.status === 'broken') counts.broken += 1;
    else counts.pending += 1;
  }
  return counts;
}

/**
 * Points for one customer's counts: +5 per completed wada (kept
 * on time or kept late), −5 per broken wada, nothing for a wada
 * that is still open.
 */
export function wadaDashboardPointsForCounts(counts) {
  const base = counts && typeof counts === 'object' ? counts : {};
  const kept = cleanCount(safeGet(base, 'kept')) + cleanCount(safeGet(base, 'keptLate'));
  const broken = cleanCount(safeGet(base, 'broken'));
  return WADA_DASHBOARD_POINTS_KEPT * kept + WADA_DASHBOARD_POINTS_BROKEN * broken;
}

/**
 * Chance of keeping a wada, from history: completed wadas over
 * all closed wadas, as a whole percent. Null when the customer
 * has no closed wada yet — no history, no chance to show.
 */
export function wadaDashboardChanceForCounts(counts) {
  const base = counts && typeof counts === 'object' ? counts : {};
  const kept = cleanCount(safeGet(base, 'kept')) + cleanCount(safeGet(base, 'keptLate'));
  const closed = kept + cleanCount(safeGet(base, 'broken'));
  if (closed === 0) return null;
  return Math.round((100 * kept) / closed);
}

/** Totals across every counted wada, with reconciled shares. */
export function wadaDashboardTotals(list) {
  const records = normalizeWadaDashboardList(list);
  const counts = countsForCustomer(records);
  const customers = new Set(records.map((record) => canonicalKey(record.customer))).size;
  const shares = reconciledShares(
    [counts.kept, counts.keptLate, counts.broken, counts.pending],
    counts.total
  );
  return {
    customers,
    total: counts.total,
    kept: counts.kept,
    keptLate: counts.keptLate,
    broken: counts.broken,
    pending: counts.pending,
    keptShare: shares[0],
    keptLateShare: shares[1],
    brokenShare: shares[2],
    pendingShare: shares[3],
    keptPercent: shares[0] + shares[1],
    brokenPercent: shares[2]
  };
}

/** Pie slices in fixed order, with counts and reconciled shares. */
export function wadaDashboardPie(list) {
  const totals = wadaDashboardTotals(list);
  const shares = [totals.keptShare, totals.keptLateShare, totals.brokenShare, totals.pendingShare];
  const counts = [totals.kept, totals.keptLate, totals.broken, totals.pending];
  return WADA_DASHBOARD_SLICES.map((slice, index) => ({
    key: slice.key,
    label: slice.label,
    color: slice.color,
    count: counts[index],
    share: shares[index]
  }));
}

/** One customer's dashboard figures: counts, points, trust, chance. */
export function wadaDashboardCustomerStats(list, customerId) {
  const wanted = cleanKey(customerId);
  const records = wanted
    ? normalizeWadaDashboardList(list).filter((record) => canonicalKey(record.customer) === canonicalKey(customerId))
    : [];
  const counts = countsForCustomer(records);
  const points = wadaDashboardPointsForCounts(counts);
  return {
    customer: cleanText(customerId),
    kept: counts.kept,
    keptLate: counts.keptLate,
    broken: counts.broken,
    pending: counts.pending,
    total: counts.total,
    points,
    trusted: points >= WADA_DASHBOARD_TRUSTED_POINTS,
    chancePercent: wadaDashboardChanceForCounts(counts)
  };
}

function displayNameFor(customers, customerKey) {
  const wanted = cleanKey(customerKey);
  if (!wanted || !Array.isArray(customers)) return cleanText(customerKey);
  const found = customers.find((entry) => entry && canonicalKey(safeGet(entry, 'id')) === canonicalKey(customerKey));
  const rawName = found ? cleanText(safeGet(found, 'name')) : '';
  const name = PLACEHOLDERS.has(cleanKey(rawName)) ? '' : rawName;
  return name || cleanText(customerKey);
}

/**
 * One row per customer who made a wada, best points first, then
 * name order. The display name comes from the caller-supplied
 * customer list; a customer with no display record is shown by
 * their recorded key, never dropped.
 */
export function wadaDashboardCustomers(list, customers) {
  const records = normalizeWadaDashboardList(list);
  const keyByLower = new Map();
  for (const record of records) {
    const lower = canonicalKey(record.customer);
    if (!keyByLower.has(lower)) keyByLower.set(lower, cleanText(record.customer));
  }
  const rows = [...keyByLower.values()].map((key) => {
    const stats = wadaDashboardCustomerStats(records, key);
    return { ...stats, name: displayNameFor(customers, key) };
  });
  rows.sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    const nameA = cleanKey(a.name);
    const nameB = cleanKey(b.name);
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    return cleanKey(a.customer) < cleanKey(b.customer) ? -1 : 1;
  });
  return rows;
}

/**
 * Search dashboard rows by customer name (or recorded key):
 * case-insensitive substring. A blank search returns every row.
 */
export function wadaDashboardSearchRows(rows, query) {
  const wanted = cleanKey(query);
  const base = Array.isArray(rows) ? rows : [];
  if (!wanted) return [...base];
  return base.filter((row) => row && typeof row === 'object' && (cleanKey(safeGet(row, 'name')).includes(wanted)
    || cleanKey(safeGet(row, 'customer')).includes(wanted)));
}

/** Plain-words summary of the dashboard totals. */
export function wadaDashboardSummaryText(totals) {
  const raw = totals && typeof totals === 'object' ? totals : wadaDashboardTotals([]);
  const counts = [cleanCount(raw.kept), cleanCount(raw.keptLate), cleanCount(raw.broken), cleanCount(raw.pending)];
  const total = counts.reduce((sum, n) => sum + n, 0);
  const shares = reconciledShares(counts, total);
  const base = { customers: cleanCount(raw.customers), total, kept: counts[0], keptLate: counts[1], broken: counts[2], pending: counts[3], keptPercent: shares[0] + shares[1], brokenPercent: shares[2] };
  if (!base.total) return 'No wadas recorded yet.';
  const customerWord = base.customers === 1 ? 'customer' : 'customers';
  const wadaWord = base.total === 1 ? 'wada' : 'wadas';
  return `${base.customers} ${customerWord} made ${base.total} ${wadaWord}: `
    + `${base.kept} kept on time, ${base.keptLate} kept late, `
    + `${base.broken} broken, ${base.pending} still open. `
    + `Kept: ${base.keptPercent}% · Broken: ${base.brokenPercent}%.`;
}

/** Plain-words line for one customer's row. */
export function wadaDashboardCustomerText(row) {
  if (!row || typeof row !== 'object') return '';
  const name = cleanText(row.name) || cleanText(row.customer) || 'Customer';
  const kept = cleanCount(row.kept); const keptLate = cleanCount(row.keptLate);
  const broken = cleanCount(row.broken); const pending = cleanCount(row.pending);
  const total = kept + keptLate + broken + pending;
  if (!total) return `${name} — no wadas recorded.`;
  const points = wadaDashboardPointsForCounts({ kept, keptLate, broken });
  const counts = `${kept} kept on time · ${keptLate} kept late · ${broken} broken · ${pending} still open`;
  if (points >= WADA_DASHBOARD_TRUSTED_POINTS) return `${name} — ${counts}. Points: ${points}. Trusted — keeps wadas.`;
  const chance = wadaDashboardChanceForCounts({ kept, keptLate, broken });
  if (chance === null) {
    return `${name} — ${counts}. Points: ${points}. No closed wadas yet — no history to rate.`;
  }
  return `${name} — ${counts}. Points: ${points}. ${chance}% chance to keep a wada, from history.`;
}

function wadaDashboardPieHtml(slices, total) {
  if (!total) return '<p>No wadas recorded yet — the pie chart appears once a wada is recorded.</p>';
  let at = 0;
  const stops = slices.map((slice) => {
    const from = at;
    at += slice.share;
    return `${slice.color} ${from}% ${at}%`;
  }).join(', ');
  const legend = slices.map((slice) => `<li><span class="ds-legend-swatch" style="background:${slice.color};"></span> ${escapeHtml(slice.label)} — ${slice.count} (${slice.share}%)</li>`).join('');
  return `<div class="ds-pie-wrap"><div role="img" aria-label="Wada pie chart: ${escapeHtml(slices.map((slice) => `${slice.label} ${slice.share}%`).join(', '))}" class="ds-pie" style="background:conic-gradient(${stops});"></div><ul class="ds-pie-legend">${legend}</ul></div>`;
}

/**
 * The dashboard: totals, pie chart, and the per-customer list.
 * Trusted customers show green; below 100 points the row shows
 * red with the history chance. Rows are already filtered by the
 * caller; the pie always covers every counted wada.
 */
export function wadaDashboardHtml(totals, rows) {
  const raw = totals && typeof totals === 'object' ? totals : wadaDashboardTotals([]);
  const cleanCounts = [cleanCount(raw.kept), cleanCount(raw.keptLate), cleanCount(raw.broken), cleanCount(raw.pending)];
  const cleanTotal = cleanCounts.reduce((sum, n) => sum + n, 0);
  const base = { ...raw, kept: cleanCounts[0], keptLate: cleanCounts[1], broken: cleanCounts[2], pending: cleanCounts[3], total: cleanTotal };
  const shares = reconciledShares(cleanCounts, cleanTotal);
  const pieSlices = [
    { key: 'kept', label: 'Kept on time', color: '#16a34a', count: base.kept, share: shares[0] },
    { key: 'keptLate', label: 'Kept late', color: '#d97706', count: base.keptLate, share: shares[1] },
    { key: 'broken', label: 'Broken', color: '#dc2626', count: base.broken, share: shares[2] },
    { key: 'pending', label: 'Still open', color: '#94a3b8', count: base.pending, share: shares[3] }
  ];
  const list = (Array.isArray(rows) ? rows : []).filter((row) => row && typeof row === 'object');
  const rowsHtml = list.length
    ? `<ul class="ds-plain-list">${list.map((row) => {
      const points = wadaDashboardPointsForCounts(row);
      const chance = wadaDashboardChanceForCounts(row);
      const counts = `${cleanCount(row.kept)} kept on time · ${cleanCount(row.keptLate)} kept late · ${cleanCount(row.broken)} broken · ${cleanCount(row.pending)} still open. Points: ${points}.`;
      const status = points >= WADA_DASHBOARD_TRUSTED_POINTS
        ? '<span class="ds-status-good">Trusted</span>'
        : chance === null
          ? '<span class="ds-status-bad">No history yet</span>'
          : `<span class="ds-status-bad">${chance}% chance to keep a wada</span>`;
      return `<li class="ds-list-row"><strong>${escapeHtml(row.name || row.customer)}</strong> — ${escapeHtml(counts)} ${status}</li>`;
    }).join('')}</ul>`
    : '<p>No customers match this search.</p>';
  return `<p>${escapeHtml(wadaDashboardSummaryText(base))}</p>`
    + `<h4>Wada pie chart</h4>${wadaDashboardPieHtml(pieSlices, base.total)}`
    + `<h4>Customers by wada points</h4>${rowsHtml}`;
}

export function wadaDashboardCsv(rows) {
  const header = ['customer', 'name', 'kept_on_time', 'kept_late', 'broken', 'still_open', 'total', 'points', 'trusted', 'chance_percent'];
  const lines = [header.join(',')];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') continue;
    const kept = cleanCount(row.kept); const keptLate = cleanCount(row.keptLate);
    const broken = cleanCount(row.broken); const pending = cleanCount(row.pending);
    const points = wadaDashboardPointsForCounts({ kept, keptLate, broken });
    const chance = wadaDashboardChanceForCounts({ kept, keptLate, broken });
    lines.push([
      row.customer,
      row.name,
      kept,
      keptLate,
      broken,
      pending,
      kept + keptLate + broken + pending,
      points,
      points >= WADA_DASHBOARD_TRUSTED_POINTS ? 'yes' : 'no',
      chance === null ? '' : String(chance)
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function wadaDashboardFilename() {
  return 'wada-dashboard.csv';
}
