// Plan 135 (Plan 101-202) — Generator/fuel log for sites.
//
// A site generator runs out of fuel during a power cut because
// nobody logged the last fill or the level. This module is that
// log: one fuel record per site with a site name, a date, fuel
// added, the level after the fill, and running hours noted.
//
// What this module is NOT, stated plainly:
//   - It is not the Plan 53 site power-status log (power-status-log.js),
//     which records a site's power state (mains, backup, generator,
//     out) at a noted time. That log holds no fuel amount and no
//     level, and it is neither read nor written here: a fuel record
//     here never changes a power-status entry, and a power-status
//     entry never becomes a fuel record.
//   - It is not the SISP-62 UPS backup monitor
//     (power-backup-monitor.js), which registers UPS nodes and times
//     outages on battery runtime. No UPS node is read or written
//     here, and no battery runtime is computed by this module.
//   - It is not the SISP-112 lineman petrol tracker
//     (fuel-efficiency-tracker.js), which derives petrol cost per
//     field job from roznamcha petrol outflows. No roznamcha day,
//     no field job, and no petrol cost is read or written here:
//     site generator fuel and lineman petrol are different fuel.
//   - It is not an expense, a vendor bill, or a payment. Recording
//     a fill here creates no expense row, no vendor bill, and no
//     payment figure of any kind, and it never changes one: fuel
//     bought on credit, if that ever happens, is recorded through
//     the normal expense/vendor path, not through this log.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the
//     network, never imports another module, and never mutates an
//     input. Every function returns a new list or new rows.
//   - Half-formed entries are refused outright, never stored
//     half-formed: an entry needs an id, a site, and a real
//     calendar date, plus fuel added above zero and a level after
//     the fill of zero or more. An entry with no site or no date
//     is refused, and so is one with an impossible date, no fuel
//     added, a negative level, or negative running hours. Unknown
//     fields are dropped, so an entry can never grow an expense,
//     vendor-bill, or payment field.
//   - A duplicate id is never rewritten: an identical re-save
//     leaves the list unchanged, and a re-save with different
//     figures is refused outright. There is no edit function; the
//     only later change is removal.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed; 2026-08-31, 2026-10-31 and
//     2026-12-31 are real and pass).
//   - Urdu/Arabic-Indic digits fold to ASCII in dates, amounts,
//     ids, and site names; hex/exponent amount strings, archived
//     or deleted fills, and an exact duplicate fill (same site,
//     date, and figures under a new id) are refused, so a retired
//     site or a double-save never counts twice.
//   - A site page shows the site's latest level (from its newest
//     fill) and its fill history newest first. A site with no
//     fills says so plainly, never pretends a level.

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function foldDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',')
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\uff0d/g, '-')
    .replace(/\uff0e/g, '.')
    .replace(/\uff0c/g, ',');
}

/**
 * Strict calendar date: YYYY-MM-DD that really exists, or null.
 * Urdu digits fold and a single-digit month/day canonicalises
 * (2026-1-5 -> 2026-01-05); years outside 1900-2199 are refused.
 */
export function validGeneratorFuelDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function cleanText(value) {
  return typeof value === 'string'
    ? foldDigits(value.normalize('NFC'))
      .replace(/[\u0640\u200b\ufeff\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ').trim()
    : '';
}

// A placeholder ("-", "N/A", "unknown", tatweel variants after the
// strip above) is not a unit/site/id: it never becomes a record,
// so a half-filled form row can never count as a real test/fill.
function isPlaceholder(text) {
  const key = text.toLowerCase();
  return ['n/a', 'na', 'unknown', 'none', 'null', 'nil', 'tbd'].includes(key)
    || /^[-\u2013\u2014._?]+$/.test(key);
}

// Stored note keeps its own digits and inner line breaks (an Urdu
// note reads as typed, a CR cell stays quoted in CSV); only trim
// and invisible tatweel/ZW/bidi marks go. The duplicate key folds
// digits/whitespace/case, so the same test/fill typed two ways
// still counts once without rewriting the stored note.
function cleanNote(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return typeof value === 'string'
    ? value.normalize('NFC')
      .replace(/[\u0640\u200b\ufeff\u202a-\u202e\u2066-\u2069]/g, '').trim()
    : '';
}
function noteKey(note) {
  return foldDigits(note).replace(/\s+/g, ' ').trim().toLowerCase();
}

function cleanScalarText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return cleanText(value);
}

function truthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1', 'on', 'y', 'archived', 'deleted',
    'retired', 'inactive', 'dead', 'removed'].includes(value.trim().toLowerCase());
}

function archivedRecord(raw) {
  if (truthyFlag(raw.archived) || truthyFlag(raw.isArchived)
    || truthyFlag(raw.deleted) || truthyFlag(raw.isDeleted)) return true;
  const status = cleanText(raw.status).toLowerCase();
  return ['archived', 'deleted', 'retired', 'inactive', 'dead',
    'removed', 'gone'].includes(status);
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Plain-decimal amounts only: hex/exponent/plus-signed strings are
// refused, never silently read as a figure (Number('0x10') is 16).
// Urdu-digit and comma-grouped figures read as the same number,
// and an unsafe huge figure is refused instead of stored.
function cleanAmount(value) {
  let parsed = null;
  if (typeof value === 'number') {
    parsed = Number.isFinite(value) ? value : null;
  } else if (typeof value === 'string' && value.trim() !== '') {
    const folded = foldDigits(value).trim();
    if (/^\d+(\.\d+)?$/.test(folded)
      || /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)) {
      parsed = Number(folded.replace(/,/g, ''));
    }
  }
  if (parsed === null || !Number.isFinite(parsed)) return null;
  return Number.isSafeInteger(Math.round(parsed)) ? parsed : null;
}

/** Normalise one entry, or null when it is half-formed. */
export function normalizeGeneratorFuel(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  if (archivedRecord(record)) return null;
  const id = cleanScalarText(record.id);
  const site = cleanText(record.site);
  const date = validGeneratorFuelDate(record.date);
  const fuelAdded = cleanAmount(record.fuelAdded);
  const levelAfterFill = cleanAmount(record.levelAfterFill);
  if (!id || !site || isPlaceholder(id) || isPlaceholder(site) || !date) return null;
  // Absurd figures are typos, never a site fill: 100,000 litres
  // of tank/fill and 200,000 running hours are generous ceilings.
  if (fuelAdded === null || fuelAdded <= 0 || fuelAdded > 100000) return null;
  if (levelAfterFill === null || levelAfterFill < 0 || levelAfterFill > 100000) return null;
  let runningHours = null;
  if (record.runningHours !== undefined && record.runningHours !== null && !(typeof record.runningHours === 'string' && record.runningHours.trim() === '')) {
    runningHours = cleanAmount(record.runningHours);
    if (runningHours === null || runningHours < 0 || runningHours > 200000) return null;
  }
  return {
    id,
    site,
    date,
    fuelAdded,
    levelAfterFill,
    runningHours,
    note: cleanNote(record.note),
  };
}

/** Normalise a list, dropping half-formed entries. */
function sameFill(a, b) {
  return a.site.toLowerCase() === b.site.toLowerCase()
    && a.date === b.date
    && a.fuelAdded === b.fuelAdded
    && a.levelAfterFill === b.levelAfterFill
    && a.runningHours === b.runningHours
    && noteKey(a.note) === noteKey(b.note);
}

export function normalizeGeneratorFuelList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const record of list) {
    const item = normalizeGeneratorFuel(record);
    if (!item) continue;
    if (out.some((row) => row.id.toLowerCase() === item.id.toLowerCase())) continue;
    if (out.some((row) => sameFill(row, item))) continue;
    out.push(item);
  }
  return out;
}

/** Find one entry by id, or null. */
export function findGeneratorFuel(list, id) {
  const base = normalizeGeneratorFuelList(list);
  const key = cleanScalarText(id).toLowerCase();
  return base.find((item) => item.id.toLowerCase() === key) ?? null;
}

/**
 * Save one entry. An identical re-save leaves the list unchanged;
 * a re-save of the same id with different figures is refused.
 * A half-formed entry is refused. Returns a new list.
 */
export function upsertGeneratorFuel(list, record) {
  const base = normalizeGeneratorFuelList(list);
  const item = normalizeGeneratorFuel(record);
  if (!item) return base;
  const at = base.findIndex((row) => row.id.toLowerCase() === item.id.toLowerCase());
  if (at === -1) {
    if (base.some((row) => sameFill(row, item))) return base;
    return [...base, item];
  }
  const existing = base[at];
  const same = existing.site === item.site
    && existing.date === item.date
    && existing.fuelAdded === item.fuelAdded
    && existing.levelAfterFill === item.levelAfterFill
    && existing.runningHours === item.runningHours
    && existing.note === item.note;
  if (same) return base;
  return base;
}

/** Remove one entry by id. Returns a new list. */
export function removeGeneratorFuel(list, id) {
  const base = normalizeGeneratorFuelList(list);
  const key = cleanScalarText(id).toLowerCase();
  return base.filter((item) => item.id.toLowerCase() !== key);
}

function sortNewestFirst(rows) {
  return [...rows].sort((a, b) => compareText(b.date, a.date) || compareText(a.id, b.id));
}

/** All fills, newest first. */
export function generatorFuelsNewestFirst(list) {
  return sortNewestFirst(normalizeGeneratorFuelList(list));
}

/** Fills for one site (case-insensitive), newest first. */
export function generatorFuelsForSite(list, site) {
  const base = normalizeGeneratorFuelList(list);
  const key = cleanText(site).toLowerCase();
  if (!key) return [];
  return sortNewestFirst(base.filter((item) => item.site.toLowerCase() === key));
}

/** A site's latest level after fill, or null when it has no fills. */
export function latestGeneratorFuelLevel(list, site) {
  const rows = generatorFuelsForSite(list, site);
  return rows.length === 0 ? null : rows[0].levelAfterFill;
}

/** A site's latest fill record, or null when it has no fills. */
export function latestGeneratorFuel(list, site) {
  const rows = generatorFuelsForSite(list, site);
  return rows.length === 0 ? null : rows[0];
}

/** Counts: fills and distinct sites. */
export function generatorFuelCounts(list) {
  const base = normalizeGeneratorFuelList(list);
  const sites = new Set(base.map((item) => item.site.toLowerCase()));
  return { fills: base.length, sites: sites.size };
}

/** One-line summary of the whole log. */
export function generatorFuelSummaryText(list) {
  const base = normalizeGeneratorFuelList(list);
  if (base.length === 0) return 'No fuel fill recorded yet.';
  const counts = generatorFuelCounts(base);
  const newest = generatorFuelsNewestFirst(base)[0];
  return `${counts.fills} fuel fill${counts.fills === 1 ? '' : 's'} across ${counts.sites} site${counts.sites === 1 ? '' : 's'}; latest fill ${newest.date} at ${newest.site}.`;
}

/** A site page: latest level plus fill history newest first. */
export function generatorFuelHtml(list, site) {
  const key = cleanText(site);
  if (!key) return '<p>Pick a site to see its fuel log.</p>';
  const rows = generatorFuelsForSite(list, key);
  if (rows.length === 0) return `<p>No fuel fill recorded yet for ${escapeHtml(key)}.</p>`;
  const latest = rows[0];
  const heading = `<p>Latest level at ${escapeHtml(key)}: ${latest.levelAfterFill} litres (filled ${escapeHtml(latest.date)}).</p>`;
  const body = rows
    .map((item) => `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.date)}</td><td>${item.fuelAdded}</td><td>${item.levelAfterFill}</td><td>${item.runningHours === null ? '—' : item.runningHours}</td><td>${escapeHtml(item.note)}</td></tr>`)
    .join('');
  return `${heading}<table><thead><tr><th>Id</th><th>Date</th><th>Fuel added (litres)</th><th>Level after fill (litres)</th><th>Running hours</th><th>Note</th></tr></thead><tbody>${body}</tbody></table>`;
}

function csvCell(value) {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text.replace(/^[\s\ufeff\u200b]+/, ''))) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV for a list of entries. */
export function generatorFuelCsv(list) {
  const base = normalizeGeneratorFuelList(list);
  const header = 'id,site,date,fuel_added_litres,level_after_fill_litres,running_hours,note';
  const rows = base.map((item) => [item.id, item.site, item.date, item.fuelAdded, item.levelAfterFill, item.runningHours === null ? '' : item.runningHours, item.note].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

/** CSV filename for the log. */
export function generatorFuelFilename() {
  return 'generator-fuel-log.csv';
}
