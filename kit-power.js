// Plan 234 (Plan 203-350) — Field kit power backup log.
//
// Portable batteries and chargers carried for field work run flat or
// go missing, and nobody knows which kit was last charged or which
// visit drained it. This module adds only the missing piece: one log
// entry per charge of a field-kit power item — the item itself
// (a portable battery or charger), the kit it belongs to, the date
// charged, the visit it was carried on, and a condition note.
//
// One log entry: the id, the item, the kit it belongs to, a strict
// calendar date charged, the visit it was carried on, and the
// condition note.
//
// The fences, stated plainly:
//   - This covers field kit only. It is not site power (Plan 53),
//     not site battery runtime (Plan 147), and not tool issue
//     (Plan 148): those modules are neither read nor rewritten
//     here, and this module imports nothing.
//   - A log entry is never edited, only followed by a newer entry.
//     There is no edit function: only record and remove. A newer
//     entry never rewrites an earlier entry.
//   - Each kit item shows its last charge date and the visits it
//     was carried on, and items not charged within the
//     operator-set interval are flagged against a caller-supplied
//     as-of date.
//   - Recording a charge never changes any bill, payment,
//     customer, visit, or staff record by itself: the module takes
//     no bill, payment, customer, visit, or staff object in, edits
//     none, and returns none. It holds kit power entries only.
//   - Urdu/Arabic-Indic digits fold to ASCII in dates, ids, and
//     item names; archived or deleted entries and an exact
//     duplicate charge (same item, kit, date, visit, condition
//     under a new id) are refused, so a retired item or a
//     double-save never counts twice.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function foldDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',')
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

// Fullwidth ASCII, tatweel, zero-width and bidi controls fold/strip
// so one item/kit/id never splits into two records.
function text(value) {
  return typeof value === 'string'
    ? foldDigits(value.normalize('NFC'))
      .replace(/[\u0640\u200b\ufeff\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ').trim()
    : '';
}

// A placeholder ("-", "N/A", "unknown", tatweel variants after the
// strip above) is not an id/item/area/mohalla/ticket: it never
// becomes a record, so no job or dispatch can be built from it.
function isPlaceholder(value) {
  const key = value.toLowerCase();
  return ['n/a', 'na', 'unknown', 'none', 'null', 'nil', 'tbd'].includes(key)
    || /^[-\u2013\u2014._?]+$/.test(key);
}


function scalarText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return text(value);
}

function truthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1', 'on', 'y', 'archived', 'deleted',
    'retired', 'inactive', 'dead', 'removed', 'cancelled', 'canceled'].includes(value.trim().toLowerCase());
}

function archivedEntry(raw) {
  if (truthyFlag(raw.archived) || truthyFlag(raw.isArchived)
    || truthyFlag(raw.deleted) || truthyFlag(raw.isDeleted)) return true;
  const status = text(raw.status).toLowerCase();
  return ['archived', 'deleted', 'retired', 'inactive', 'dead',
    'removed', 'gone', 'cancelled', 'canceled'].includes(status);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Canonical YYYY-MM-DD or null: Urdu digits fold, a single-digit
// month/day canonicalises (2026-3-1 -> 2026-03-01), and years
// outside 1900-2199 are refused.
function canonicalKitPowerDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  if (day > limit) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function validKitPowerDate(value) {
  return canonicalKitPowerDate(value) !== null;
}

// Days from civil date, Howard Hinnant's algorithm: pure integer
// arithmetic, no Date object, so age in days never depends on a clock.
function daysFromCivil(year, month, day) {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = month > 2 ? month - 3 : month + 9;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function daysBetween(from, to) {
  const parse = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  };
  return daysFromCivil(...parse(to)) - daysFromCivil(...parse(from));
}

function cleanEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  if (archivedEntry(entry)) return null;
  const id = scalarText(entry.id);
  const item = text(entry.item);
  const kit = text(entry.kit);
  const dateCharged = canonicalKitPowerDate(entry.dateCharged);
  if (!id || !item || !kit || isPlaceholder(id) || isPlaceholder(item)
    || isPlaceholder(kit) || !dateCharged) return null;
  return {
    id,
    item,
    kit,
    dateCharged,
    visit: typeof entry.visit === 'string' ? entry.visit.trim().replace(/\s+/g, ' ') : scalarText(entry.visit),
    condition: typeof entry.condition === 'string' ? entry.condition.trim().replace(/\s+/g, ' ') : scalarText(entry.condition),
  };
}

function sameCharge(a, b) {
  const key = (value) => text(value).toLowerCase();
  return a.item.toLowerCase() === b.item.toLowerCase()
    && a.kit.toLowerCase() === b.kit.toLowerCase()
    && a.dateCharged === b.dateCharged
    && key(a.visit) === key(b.visit)
    && key(a.condition) === key(b.condition);
}

export function normalizeKitPowerList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    const cleaned = cleanEntry(entry);
    if (!cleaned || seen.has(cleaned.id.toLowerCase())) continue;
    if (out.some((row) => sameCharge(row, cleaned))) continue;
    seen.add(cleaned.id.toLowerCase());
    out.push(cleaned);
  }
  return out;
}

export function recordKitPower(list, entry) {
  const cleaned = cleanEntry(entry);
  if (!cleaned) return null;
  const base = normalizeKitPowerList(list);
  if (base.some((item) => item.id.toLowerCase() === cleaned.id.toLowerCase())) return null;
  if (base.some((item) => sameCharge(item, cleaned))) return null;
  return [...base, cleaned];
}

export function removeKitPower(list, id) {
  const key = scalarText(id).toLowerCase();
  return normalizeKitPowerList(list).filter((item) => item.id.toLowerCase() !== key);
}

export function findKitPower(list, id) {
  const key = scalarText(id).toLowerCase();
  return normalizeKitPowerList(list).find((item) => item.id.toLowerCase() === key) ?? null;
}

export function kitPowerSorted(list) {
  return normalizeKitPowerList(list).sort((a, b) =>
    a.item.localeCompare(b.item) ||
    a.dateCharged.localeCompare(b.dateCharged) ||
    a.id.localeCompare(b.id));
}

export function kitPowerForItem(list, item) {
  const wanted = text(item).toLowerCase();
  if (!wanted) return [];
  return kitPowerSorted(list).filter((entry) => entry.item.toLowerCase().includes(wanted));
}

export function kitPowerItems(list) {
  const seen = new Set();
  const out = [];
  for (const entry of normalizeKitPowerList(list)) {
    const key = entry.item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry.item);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

// Last-charge/visits for a named item use that exact item when it
// exists, so 'Power Bank A' never borrows 'Power Bank A2' charges;
// a partial name still falls back to the search listing.
function entriesForNamedItem(list, item) {
  const wanted = text(item).toLowerCase();
  if (!wanted) return [];
  const exact = kitPowerSorted(list).filter((entry) => entry.item.toLowerCase() === wanted);
  return exact.length ? exact : kitPowerForItem(list, item);
}

export function kitPowerLastCharge(list, item) {
  const entries = entriesForNamedItem(list, item);
  if (!entries.length) return null;
  return entries[entries.length - 1];
}

export function kitPowerVisits(list, item) {
  const visits = [];
  const seenVisits = new Set();
  for (const entry of entriesForNamedItem(list, item)) {
    const key = text(entry.visit).toLowerCase();
    if (entry.visit && !seenVisits.has(key)) { seenVisits.add(key); visits.push(entry.visit); }
  }
  return visits;
}

// Items whose last charge is more than intervalDays before the
// caller-supplied as-of date are flagged stale. Exactly intervalDays
// old is not flagged. A bad as-of date or interval flags nothing,
// never a guessed list.
export function kitPowerStale(list, asOf, intervalDays) {
  const asOfDate = canonicalKitPowerDate(asOf);
  if (!asOfDate) return [];
  // Whole days only: Urdu-digit intervals read, hex/boolean/
  // fractional intervals flag nothing, never a guessed list.
  let interval = null;
  if (typeof intervalDays === 'number' && Number.isSafeInteger(intervalDays)) interval = intervalDays;
  else if (typeof intervalDays === 'string') {
    const folded = foldDigits(intervalDays).trim();
    if (/^\d+$/.test(folded) || /^\d{1,3}(,\d{3})+$/.test(folded)) {
      const parsed = Number(folded.replace(/,/g, ''));
      if (Number.isSafeInteger(parsed)) interval = parsed;
    }
  }
  if (interval === null || interval < 0) return [];
  const stale = [];
  for (const item of kitPowerItems(list)) {
    const last = kitPowerLastCharge(list, item);
    if (!last) continue;
    if (daysBetween(last.dateCharged, asOfDate) > interval) stale.push(item);
  }
  return stale;
}

export function kitPowerSummaryText(list) {
  const entries = normalizeKitPowerList(list);
  const items = kitPowerItems(list);
  if (!entries.length) return 'No kit power entries recorded.';
  return `${entries.length} charge ${entries.length === 1 ? 'entry' : 'entries'} across ${items.length} kit ${items.length === 1 ? 'item' : 'items'}.`;
}

export function kitPowerText(entry) {
  const cleaned = cleanEntry(entry);
  if (!cleaned) return 'No kit power entry.';
  const visit = cleaned.visit || 'No visit noted';
  const condition = cleaned.condition || 'No condition noted';
  return `${cleaned.item} (${cleaned.kit}) charged on ${cleaned.dateCharged}, carried on ${visit}. Condition: ${condition}.`;
}

export function kitPowerItemText(list, item) {
  const last = kitPowerLastCharge(list, item);
  if (!last) return `No charge recorded for ${text(item) || 'that item'}.`;
  const visits = kitPowerVisits(list, item);
  const visitText = visits.length ? visits.join(', ') : 'no visits noted';
  return `${last.item} (${last.kit}) last charged on ${last.dateCharged}. Carried on: ${visitText}.`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function kitPowerHtml(entry) {
  const cleaned = cleanEntry(entry);
  if (!cleaned) return '';
  return `<p>${escapeHtml(kitPowerText(cleaned))}</p>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  const stripped = cell.replace(/^[\s\ufeff\u200b]+/, '');
  if (/^[=+\-@\t\r]/.test(stripped)) cell = `'${stripped}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function kitPowerCsv(list) {
  const rows = [['id', 'item', 'kit', 'date charged', 'visit', 'condition']];
  for (const entry of kitPowerSorted(list)) {
    rows.push([entry.id, entry.item, entry.kit, entry.dateCharged, entry.visit, entry.condition]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function kitPowerFilename() {
  return 'kit-power-log.csv';
}
