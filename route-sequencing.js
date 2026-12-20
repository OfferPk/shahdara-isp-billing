// Plan 1 (Plan 1-100) — Field route sequencing by mohalla and dues priority.
//
// ORDERING ONLY. This module computes no money of its own, changes no
// billing, Waada, or handover rule, and never mutates its inputs: it
// takes the route stops another builder already computed (see
// calculateFieldCollectionRoutes in nav-collection-rounds.js) and
// returns them in one day's walking order, plus a per-mohalla summary.
//
// Why a new ordering exists when the route sheet already offers
// 'priority', 'due-high' and 'area' sorts: none of those does what
// Plan 1 asks for together —
//   * 'priority' orders by urgency score across the whole list, so a
//     collector criss-crosses mohallas;
//   * 'due-high' orders by balance across the whole list, same problem;
//   * 'area' groups by raw sector string, so "MOHALLA BANI", "Bani"
//     and "BANII" can land in different groups, and it never surfaces
//     Waada-broken customers first.
// This module does all three at once, and nothing else.
//
// The order, in full (documented here so the collector can audit it):
//   1. Group by canonical mohalla (Plan T rule, mirrored below — see
//      routeMohallaKey). A stop with no mohalla and no area lands in
//      the "Unassigned" group, never dropped.
//   2. Groups are ordered by their total pending due, largest first,
//      ties broken by mohalla label A-Z. The collector therefore works
//      the money-heaviest mohalla first while still walking one
//      mohalla at a time, instead of zig-zagging between mohallas.
//   3. Inside a group, uncollected stops come before collected ones
//      (collected = isCollected, or outcome 'paid'/'partial' — the
//      same collected definition the route builder counts with), so a
//      group stays together if the collector revisits it.
//   4. Inside a group, Waada-broken stops come first: a stop whose
//      promise date is before the route date and which is not
//      collected. A promised stop whose date is still in the future
//      is NOT broken and is not surfaced. Broken detection reads the
//      stop's own promise fields (promiseDate, promiseStatus, or an
//      explicit waadaBroken flag) — the same promise source the route
//      sheet already carries on each stop; it does not re-derive
//      promises from bills or payments.
//   5. Then largest total due first, then oldest unpaid month first
//      (earliestUnpaidMonth ascending; stops with no unpaid month
//      sort after dated ones), then customer name A-Z, then the
//      stop's original position — so the order is fully deterministic.
//
// The original list order is never lost: every returned copy carries
// its originalIndex, and restoreRouteOrder returns the copies in
// that order. Switching the route sheet's sort dropdown back to any
// other option is the other fallback — sequencing is one more sort
// option, not a replacement for the existing ones.
//
// The module is import-free by design (like nav-collection-rounds.js),
// so the route sheet can import it without pulling in the app graph.

export const ROUTE_SEQUENCE_SORT_ID = 'sequenced';

// Alias spellings that Plan T's canonicalMohalla maps onto one entry
// (phase3.js MOHALLA_ALIASES, verified against main): 'bani' is
// 'BANII', 'kishti' is 'KISHTII', 'chamyaa' is 'CHAMYAAA'. The key
// rule below mirrors that function for grouping purposes only; labels
// are the owner's standard spelling where one is known, otherwise the
// first-seen trimmed name for the group.
const MOHALLA_ALIASES = Object.freeze({
  bani: 'banii',
  kishti: 'kishtii',
  chamyaa: 'chamyaaa',
  // Owner-confirmed 2026-11-11: JABBIYAAA is the same mohalla as
  // JABBIYAA. Charyaa is NOT an alias — it is its own mohalla.
  jabbiyaaa: 'jabbiyaa',
});

const CANONICAL_MOHALLAS = Object.freeze([
  'CHARYAA', 'GANGALL', 'KISHTII', 'BARRIAN', 'THALII', 'CHAMYAAA',
  'PALALIYAA', 'MALLA', 'NAKAR', 'BANII', 'SODAA', 'PULL SIDE',
  'JABBIYAA', 'MOHALLA CHUDRIYAA', 'MOHALLA end side farm house',
  // Sharafat 76 (owner decision 2026-11-12): END POINT is the 16th
  // mohalla — Haweli and End Point are one mohalla (#12 in the
  // numbered display order). "end side farm house" stays separate.
  'END POINT',
]);

// Urdu/Arabic-Indic digits fold to ASCII so a due, promise date or
// unpaid month typed on an Urdu keyboard reads the same as ASCII.
function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660);
  });
}

// A due is money owed: only a finite non-negative number, or a plain
// decimal string (Urdu digits and thousands commas allowed), counts.
// Booleans, arrays, hex strings and negatives are not dues and read
// as 0, so they can never inflate or drag down a mohalla total.
const MAX_ROUTE_DUE = 100000000;
function num(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 && value <= MAX_ROUTE_DUE ? value : 0;
  if (typeof value !== 'string') return 0;
  const text = foldDigits(value).trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return 0;
  const n = Number(text);
  return Number.isFinite(n) && n <= MAX_ROUTE_DUE ? n : 0;
}

function str(value) {
  return typeof value === 'string' ? value : '';
}

function asStop(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normaliseText(value) {
  return str(value)
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

// The mohalla field wins over area, but a blank or non-string mohalla
// must not hide a usable area: fall through to area, then unassigned.
function safeGet(obj, key) {
  try { return obj ? obj[key] : undefined; } catch { return undefined; }
}
function safeCopy(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  let keys = [];
  try { keys = Object.keys(value); } catch { return out; }
  for (const key of keys) {
    try { out[key] = value[key]; } catch { /* throwing getter field dropped */ }
  }
  return out;
}

const PLACEHOLDERS = new Set(['null', 'undefined', 'n/a', 'na', 'n.a.', 'none', 'unknown', 'tbd', 'not set', 'not-set', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isPlaceholderText(text) {
  const key = String(text || '').trim().toLowerCase();
  return !key || PLACEHOLDERS.has(key) || /^[-\u2013\u2014._?]+$/.test(key);
}

function mohallaRaw(stop) {
  const s = asStop(stop);
  const mohalla = normaliseText(safeGet(s, 'mohalla'));
  if (!isPlaceholderText(mohalla)) return mohalla;
  const area = normaliseText(safeGet(s, 'area'));
  return isPlaceholderText(area) ? '' : area;
}
function flagOn(value) {
  return value === true || value === 1 || (typeof value === 'string' && ['true', 'yes'].includes(normaliseText(value).toLowerCase()));
}
function isGoneStop(stop) {
  const s = asStop(stop);
  if (flagOn(safeGet(s, 'archived')) || flagOn(safeGet(s, 'deleted'))) return true;
  const state = normaliseText(safeGet(s, 'status')).toLowerCase().replace(/[\s_]+/g, '-');
  return ['archived', 'deleted', 'removed', 'gone', 'inactive'].includes(state);
}
function customerKey(stop) {
  const raw = safeGet(asStop(stop), 'customerId');
  const text = typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : normaliseText(raw);
  if (isPlaceholderText(text)) return '';
  return foldDigits(text).toLowerCase().replace(/[-_\s]+/g, '').replace(/([a-z])0+(\d)/g, '$1$2').replace(/^0+(\d)/, '$1');
}

function stripMohallaPrefix(text) {
  const stripped = normaliseText(text).replace(/^(?:mohalla|mohalaa)\s+/iu, '');
  return stripped || normaliseText(text);
}

function comparisonKey(value) {
  return normaliseText(value).toLowerCase().normalize('NFKC');
}

/**
 * Canonical grouping key for a route stop, mirroring Plan T's
 * canonicalMohalla key: the mohalla field wins over area (same
 * precedence as customerAreaKey in area-operations.js), the leading
 * generic "Mohalla" word is not part of the identity, and alias
 * spellings collapse onto one key. Blank input gives the
 * 'unassigned' key, never null, so no stop is dropped.
 */
export function routeMohallaKey(stop = {}) {
  const raw = mohallaRaw(stop);
  if (!raw) return 'unassigned';
  const stripped = stripMohallaPrefix(raw);
  const key = comparisonKey(stripped);
  if (MOHALLA_ALIASES[key]) return MOHALLA_ALIASES[key];
  const canonical = CANONICAL_MOHALLAS.find(
    (name) => comparisonKey(stripMohallaPrefix(name)) === key,
  );
  return canonical ? comparisonKey(stripMohallaPrefix(canonical)) : key;
}

/** Readable label for a mohalla group: the owner's standard spelling where known. */
export function routeMohallaLabel(stop = {}) {
  const raw = mohallaRaw(stop);
  if (!raw) return 'Unassigned';
  const key = routeMohallaKey(stop);
  const canonical = CANONICAL_MOHALLAS.find(
    (name) => comparisonKey(stripMohallaPrefix(name)) === key,
  );
  if (canonical) {
    const label = stripMohallaPrefix(canonical);
    return label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
  }
  const stripped = stripMohallaPrefix(raw);
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

/** The route builder's collected definition, shared here so the two agree. */
export function isRouteStopCollected(stop = {}) {
  const s = asStop(stop);
  const outcome = normaliseText(safeGet(s, 'outcome')).toLowerCase();
  return safeGet(s, 'isCollected') === true || outcome === 'paid' || outcome === 'partial';
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// A real calendar date only: 2026-02-31 is not a promise date, and an
// Urdu-digit date folds to the same ASCII date. Returns '' if invalid.
function validDateStr(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return '';
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return '';
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) limit = 29;
  return day <= limit ? text : '';
}

// A real unpaid month (YYYY-MM, month 01-12); anything else is undated.
function validMonthStr(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(value).trim();
  const m = /^(\d{4})-(\d{2})$/.exec(text);
  if (!m) return '';
  const month = Number(m[2]);
  return Number(m[1]) >= 1900 && Number(m[1]) <= 2100 && month >= 1 && month <= 12 ? text : '';
}

/**
 * True when the stop's promise is broken on the route date: an
 * explicit waadaBroken flag, a promiseStatus of 'broken', or a
 * promiseDate before todayStr. A collected stop is never broken —
 * its promise is already settled. An invalid or missing promise
 * date is not broken; it is simply not a promise.
 */
export function isWaadaBroken(stop = {}, todayStr = '') {
  const s = asStop(stop);
  if (isRouteStopCollected(s) || isGoneStop(s)) return false;
  if (safeGet(s, 'waadaBroken') === true) return true;
  if (normaliseText(safeGet(s, 'promiseStatus')).toLowerCase() === 'broken') return true;
  const promiseDate = validDateStr(safeGet(s, 'promiseDate')) || validDateStr(safeGet(s, 'waadaDate'));
  const today = validDateStr(todayStr);
  if (!promiseDate || !today) return false;
  return promiseDate < today;
}

/**
 * Pure: sequences one day's route stops. Never mutates its input or
 * any stop object; every returned stop is a shallow copy carrying
 * sequenceIndex (1-based, in sequenced order), originalIndex,
 * mohallaKey, mohallaLabel and waadaBroken.
 *
 * @param {Array} stops route stops (any objects with mohalla/area,
 *   totalDue, earliestUnpaidMonth, outcome/isCollected, promise fields)
 * @param {object} [options]
 * @param {string} [options.todayStr] route date YYYY-MM-DD; Waada
 *   brokenness is judged against it. Defaults to today's UTC date,
 *   which callers should override with the route's own date string.
 * @returns {{stops: Array, groups: Array}} sequenced stops and one
 *   summary per mohalla group, in walking order. Group totals sum
 *   exactly over that group's stops; pending figures cover
 *   uncollected stops only.
 */
export function sequenceRouteStops(stops = [], options = {}) {
  const list = Array.isArray(stops) ? stops : [];
  const opts = asStop(options);
  const todayStr = validDateStr(safeGet(opts, 'todayStr')) || new Date().toISOString().slice(0, 10);

  const seenCustomers = new Set();
  const deduped = list.filter((stop) => {
    const key = customerKey(stop);
    if (!key) return true;
    if (seenCustomers.has(key)) return false;
    seenCustomers.add(key);
    return true;
  });
  const copies = deduped.map((stop, index) => {
    const copy = safeCopy(stop);
    copy.originalIndex = index;
    copy.mohallaKey = routeMohallaKey(copy);
    copy.mohallaLabel = routeMohallaLabel(copy);
    copy.waadaBroken = isWaadaBroken(copy, todayStr);
    return copy;
  });

  const groupMap = new Map();
  for (const stop of copies) {
    if (!groupMap.has(stop.mohallaKey)) {
      groupMap.set(stop.mohallaKey, {
        key: stop.mohallaKey,
        label: stop.mohallaLabel,
        stops: [],
        totalStops: 0,
        pendingStops: 0,
        totalDue: 0,
        pendingDue: 0,
      });
    }
    const group = groupMap.get(stop.mohallaKey);
    group.stops.push(stop);
    group.totalStops += 1;
    group.totalDue += num(stop.totalDue);
    if (!isRouteStopCollected(stop) && !isGoneStop(stop)) {
      group.pendingStops += 1;
      group.pendingDue += num(stop.totalDue);
    }
  }

  const groups = Array.from(groupMap.values()).sort((a, b) => {
    if (b.pendingDue !== a.pendingDue) return b.pendingDue - a.pendingDue;
    // Mohalla Numbering: the pending amount stays the primary rank;
    // ties break by the caller's mohalla order when given (the app
    // passes the numbered order), otherwise by label — the module
    // stays import-free, so the order is supplied, never copied here.
    const compareAreas = safeGet(opts, 'compareAreas');
    if (typeof compareAreas === 'function') {
      let compared;
      try { compared = compareAreas(a.label, b.label); } catch { compared = NaN; }
      if (typeof compared === 'number' && Number.isFinite(compared) && compared !== 0) return compared;
    }
    return a.label.localeCompare(b.label);
  });
  const groupRank = new Map(groups.map((group, index) => [group.key, index]));

  const sequenced = [...copies].sort((a, b) => {
    const rankA = groupRank.get(a.mohallaKey);
    const rankB = groupRank.get(b.mohallaKey);
    if (rankA !== rankB) return rankA - rankB;
    const collectedA = isRouteStopCollected(a) || isGoneStop(a);
    const collectedB = isRouteStopCollected(b) || isGoneStop(b);
    if (collectedA !== collectedB) return collectedA ? 1 : -1;
    if (a.waadaBroken !== b.waadaBroken) return a.waadaBroken ? -1 : 1;
    if (num(b.totalDue) !== num(a.totalDue)) return num(b.totalDue) - num(a.totalDue);
    const monthA = validMonthStr(a.earliestUnpaidMonth);
    const monthB = validMonthStr(b.earliestUnpaidMonth);
    if (monthA !== monthB) {
      if (!monthA) return 1;
      if (!monthB) return -1;
      return monthA < monthB ? -1 : 1;
    }
    const nameCmp = normaliseText(a.name).localeCompare(normaliseText(b.name));
    if (nameCmp !== 0) return nameCmp;
    return a.originalIndex - b.originalIndex;
  });

  sequenced.forEach((stop, index) => {
    stop.sequenceIndex = index + 1;
  });

  return {
    stops: sequenced,
    groups: groups.map((group) => ({
      key: group.key,
      label: group.label,
      totalStops: group.totalStops,
      pendingStops: group.pendingStops,
      totalDue: group.totalDue,
      pendingDue: group.pendingDue,
    })),
  };
}

/**
 * Pure: returns sequenced copies in their original list order — the
 * fallback the plan requires. Copies are not mutated; the returned
 * array is a new array.
 */
export function restoreRouteOrder(sequencedStops = []) {
  const list = Array.isArray(sequencedStops) ? sequencedStops : [];
  // Only a real non-negative integer index restores a position; a
  // boolean/string/negative index sorts after indexed stops, keeping
  // its relative order (Array sort is stable), never jumping first.
  const indexOf = (entry) => {
    const value = entry && typeof entry === 'object' ? entry.originalIndex : undefined;
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : Infinity;
  };
  return [...list].sort((a, b) => {
    const aIdx = indexOf(a);
    const bIdx = indexOf(b);
    if (aIdx === bIdx) return 0;
    return aIdx < bIdx ? -1 : 1;
  });
}
