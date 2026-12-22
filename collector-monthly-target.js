// Plan 299 (Plan 203-350) — Monthly target record per collector.
//
// A collector's month has no written target, so "a good month" is
// judged by feeling instead of against a figure agreed in advance.
// This module adds only the missing piece: one dated target record
// per collector per month — the collector, the month, the target in
// plain words and figures, and the month-end achieved figure entered
// by the operator from existing settlement figures — so the target
// and the achieved figure sit side by side for the month.
//
// What this module is NOT, stated plainly:
//   - It is not the field day target. A daily target for one field
//     day already exists and is neither read nor rewritten here;
//     this module only covers a whole month's target per collector.
//   - It is not the collector performance view. That view shows
//     measured visits, promises kept, and cash; this module only
//     records the agreed target and the entered achieved figure.
//   - It is not the monthly collection target per mohalla. That
//     record already exists and is neither read nor rewritten here;
//     this module only covers a target per collector.
//   - It is not a live figure. Achieved figures are entered by the
//     operator, never recomputed from live data, and recording a
//     target never changes any bill, payment, or collection figure
//     by itself.
//   - It is not an editable record. A target record, once written,
//     is never silently edited: there is no edit function, only
//     record, find, and remove, so a wrong record is removed and
//     recorded again.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     and never mutates an input.
//   - A record with no id, no collector, no strict month, no target
//     in plain words, or no whole-rupee target amount is refused
//     outright. Unknown fields are dropped, so a record can never
//     grow a bill, payment, or collection field.
//   - One record per collector per month: a second record for a
//     collector and month already recorded is refused, so the agreed
//     figure for a month can never be quietly replaced.
//   - A duplicate id is never rewritten: the first record stays.

const MONTHS_IN_YEAR = 12;


function foldDigits(value) {
  // NFKC first: fullwidth digits/hyphen/dot/comma read as typed.
  // Keycap/Indic digits read as the same figure.
  return String(value).normalize('NFKC').replace(/\uFE0F?\u20E3/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
      const code = ch.codePointAt(0);
      if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
      if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
      if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
      return String(code - 0x09e6);
    })
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
}
const stripMarks = text => text.replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
const arabicFold = text => text.replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9').replace(/[\u0629\u0647]/g, '\u06c1');
// A placeholder is an exact word, never a substring: Urdu/compound
// spellings (نامعلوم۔, معلوم نہیں, unknown:) are nobody, while a
// single-letter collector like "A" is a real collector.
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a', 'unknown', 'none', 'null', 'nil', 'tbd', 'undefined', '?', 'نامعلوم', 'معلوم نہیں', 'not recorded', 'not available']);
function placeholderKey(value) {
  return arabicFold(stripMarks(String(value).normalize('NFKC'))).trim().toLowerCase()
    .replace(/\s+/g, ' ').replace(/[\s.:۔!]+$/g, '');
}
const isPlaceholderText = value => typeof value === 'string' && PLACEHOLDERS.has(placeholderKey(value));
const canonicalStatus = value => typeof value === 'string'
  ? arabicFold(stripMarks(value.normalize('NFKC'))).trim().toLowerCase().replace(/[\s.:۔!]+$/g, '') : '';
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
// Alternate stored keys are read separately: a throwing, blank or
// placeholder primary field never hides the value underneath.
function pickField(obj, keys) {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value === undefined || value === null || value === '') continue;
    if (isPlaceholderText(value)) continue;
    return value;
  }
  return undefined;
}
// Typed money reads whole or not at all: Rs:/PKR, valid comma or space
// grouping, lakh/hazar words and keycap/Indic digits read; malformed
// grouping (1,00,0 / 3 00) is ambiguous and refuses, never stripped.
function parseTypedAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let folded = stripMarks(foldDigits(value.trim())).trim();
  folded = folded.replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '').replace(/\s*(?:\/-|روپے)$/i, '').trim();
  let multiplier = 1;
  const word = folded.match(/\s*(lakh|lac|لاکھ|crore|کروڑ|hazar|hazaar|ہزار)$/i);
  if (word) {
    multiplier = /lakh|lac|لاکھ/i.test(word[1]) ? 100000 : /crore|کروڑ/i.test(word[1]) ? 10000000 : 1000;
    folded = folded.slice(0, word.index).trim();
  }
  const sign = folded.startsWith('-') ? -1 : 1;
  if (sign < 0) folded = folded.slice(1).trim();
  const plain = /^\d+(?:\.\d+)?$|^\.\d+$/.test(folded);
  const comma = /^\d{1,3}(?:,\d{2,3})+(?:\.\d+)?$/.test(folded);
  const space = /^(?:\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d+)?$/.test(folded);
  if (!plain && !comma && !space) return null;
  const n = sign * multiplier * Number(folded.replace(/[, ]/g, ''));
  return Number.isFinite(n) ? n : null;
}
// Stored slash/single-digit month spellings canonicalise on reading;
// the strict month validator stays strict.
function canonicalMonth(value) {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})[-\/](\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match || match[1] === '0000') return '';
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? `${match[1]}-${String(month).padStart(2, '0')}` : '';
}

// Western (1,000,000) and lakh (10,00,000) grouping both read as typed;
// malformed grouping (1,00,0) is still not a figure.
const PLAIN_NUMBER_RE = /^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/;
const PLACEHOLDER_RE = /^(?:[-\u2013\u2014_.?]+|n\/?a|na|unknown|none|null|nil|tbd)$/i;
const GONE_STATUS = new Set(['deleted', 'archived', 'voided', 'void', 'refunded', 'bounced', 'failed', 'inactive', 'cancelled', 'canceled', 'removed', 'منسوخ', 'حذف شدہ', 'محفوظ شدہ']);
function flagOn(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', 'on', '1', 'ہاں', 'جی ہاں', '✓'].includes(canonicalStatus(value));
}
function isGoneRecord(record) {
  for (const key of ['deleted', 'isDeleted', 'archived', 'isArchived', 'voided', 'isVoided']) {
    if (flagOn(safeGet(record, key))) return true;
  }
  return GONE_STATUS.has(canonicalStatus(pickField(record, ['status', 'state'])));
}

function text(value) {
  // NFKC folds fullwidth spellings; tatweel, soft hyphen, zero-width
  // and bidi controls never split or spoof an identity.
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}

function isPlaceholder(value) {
  return isPlaceholderText(text(value));
}

/** Canonical id: case, underscore/space and fullwidth variants are one id. */
function foldId(value) {
  return foldDigits(text(value)).toLowerCase().replace(/[\s_]+/g, '-').replace(/-{2,}/g, '-');
}

// A monthly target above PKR 100,000,000 is damaged data, not a target.
const MAX_TARGET_RUPEES = 100_000_000;

function lower(value) {
  return arabicFold(text(value)).toLowerCase();
}

/** Strict month: YYYY-MM with a real month, or false. */
export function validCollectorMonthlyTargetMonth(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const month = Number(match[2]);
  return Number(match[1]) >= 1 && month >= 1 && month <= MONTHS_IN_YEAR;
}

function foldedMonth(value) {
  return canonicalMonth(value);
}

/** Whole rupees only: an integer number, or a string of digits, or null. */
function wholeRupees(value) {
  const n = parseTypedAmount(value);
  return n !== null && Number.isSafeInteger(n) ? n : null;
}

/** Whole rupees or nothing: an empty value reads as no achieved figure yet. */
function optionalWholeRupees(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return wholeRupees(value);
}

/**
 * One monthly target record, or null when half-formed. A record needs
 * an id, a collector, a strict month, a target in plain words, and a
 * whole-rupee target amount of at least one rupee. The achieved
 * figure is optional — it is entered by the operator from existing
 * settlement figures — and when given must be whole rupees of zero
 * or more. Unknown fields are dropped; the input is never mutated.
 */
export function normalizeCollectorMonthlyTarget(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  try {
    return normalizeCollectorMonthlyTargetInner(raw);
  } catch {
    return null; // a throwing getter is damaged input, never a crash
  }
}

function normalizeCollectorMonthlyTargetInner(raw) {
  if (isGoneRecord(raw)) return null; // archived/deleted never re-enters
  const id = text(pickField(raw, ['id', 'targetId', 'target_id']));
  const collector = text(pickField(raw, ['collector', 'collectorName', 'collector_name']));
  const month = foldedMonth(pickField(raw, ['month', 'targetMonth', 'target_month']));
  const target = text(pickField(raw, ['target', 'targetText', 'target_text']));
  const targetAmount = wholeRupees(pickField(raw, ['targetAmount', 'target_amount']));
  const achievedRaw = pickField(raw, ['achievedAmount', 'achieved_amount']);
  const achievedAmount = optionalWholeRupees(achievedRaw);
  if (!id || isPlaceholder(id)) return null;
  if (!collector || isPlaceholder(collector)) return null;
  if (!validCollectorMonthlyTargetMonth(month)) return null;
  if (!target || isPlaceholder(target)) return null;
  if (targetAmount === null || targetAmount < 1 || targetAmount > MAX_TARGET_RUPEES) return null;
  if (achievedRaw !== null && achievedRaw !== undefined
    && !(typeof achievedRaw === 'string' && achievedRaw.trim() === '')
    && achievedAmount === null) return null;
  if (achievedAmount !== null && (achievedAmount < 0 || achievedAmount > MAX_TARGET_RUPEES)) return null;
  return {
    id,
    collector,
    month,
    target,
    targetAmount,
    achievedAmount,
  };
}

/**
 * Normalised records only. A duplicate id is never rewritten, and
 * only the first record for one collector in one month stays — the
 * first record for an id or a collector-month always stays.
 */
export function normalizeCollectorMonthlyTargetList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCollectorMonths = new Set();
  const out = [];
  for (const raw of list) {
    const record = normalizeCollectorMonthlyTarget(raw);
    if (!record) continue;
    if (seenIds.has(foldId(record.id))) continue;
    const key = `${lower(record.collector)}|${record.month}`;
    if (seenCollectorMonths.has(key)) continue;
    seenIds.add(foldId(record.id));
    seenCollectorMonths.add(key);
    out.push(record);
  }
  return out;
}

export function findCollectorMonthlyTarget(list, id) {
  const clean = normalizeCollectorMonthlyTargetList(list);
  const wanted = text(id);
  if (!wanted) return null;
  return clean.find((record) => foldId(record.id) === foldId(wanted)) ?? null;
}

/**
 * Record a target. Refused when half-formed, when its id is already
 * recorded, or when that collector already has a target for that
 * month — the first record for an id or a collector-month always
 * stays.
 */
export function recordCollectorMonthlyTarget(list, raw) {
  const clean = normalizeCollectorMonthlyTargetList(list);
  const record = normalizeCollectorMonthlyTarget(raw);
  if (!record) return clean;
  if (clean.some((item) => foldId(item.id) === foldId(record.id))) return clean;
  if (clean.some((item) => lower(item.collector) === lower(record.collector) && item.month === record.month)) return clean;
  return [...clean, record];
}

export function removeCollectorMonthlyTarget(list, id) {
  const clean = normalizeCollectorMonthlyTargetList(list);
  const wanted = text(id);
  if (!wanted) return clean;
  return clean.filter((record) => foldId(record.id) !== foldId(wanted));
}

/** Records by month, then collector A-Z, then id, so the same list always reads the same way. */
export function collectorMonthlyTargetsSorted(list) {
  const clean = normalizeCollectorMonthlyTargetList(list);
  return [...clean].sort((a, b) => {
    if (a.month !== b.month) return a.month < b.month ? -1 : 1;
    if (lower(a.collector) !== lower(b.collector)) return lower(a.collector) < lower(b.collector) ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Targets for one collector, in month order; the collector match is case-insensitive. */
export function collectorMonthlyTargetsForCollector(list, collector) {
  const wanted = lower(collector);
  if (!wanted) return [];
  return collectorMonthlyTargetsSorted(list).filter((record) => lower(record.collector) === wanted);
}

/** Targets for one month, collector A-Z. */
export function collectorMonthlyTargetsForMonth(list, month) {
  const wanted = foldedMonth(month);
  if (!validCollectorMonthlyTargetMonth(wanted)) return [];
  return collectorMonthlyTargetsSorted(list).filter((record) => record.month === wanted);
}

/** Collectors with a target, first spelling kept, A-Z. */
export function collectorMonthlyTargetCollectors(list) {
  const clean = normalizeCollectorMonthlyTargetList(list);
  const seen = new Map();
  for (const record of clean) {
    const key = lower(record.collector);
    if (!seen.has(key)) seen.set(key, record.collector);
  }
  return [...seen.values()].sort((a, b) => (lower(a) < lower(b) ? -1 : lower(a) > lower(b) ? 1 : 0));
}

/** Plain-words comparison of achieved against target, or that no achieved figure is entered yet. */
export function collectorMonthlyTargetComparisonText(record) {
  const clean = normalizeCollectorMonthlyTarget(record);
  if (!clean) return '';
  if (clean.achievedAmount === null) return `target Rs ${clean.targetAmount}, achieved not yet entered`;
  if (clean.achievedAmount === clean.targetAmount) return `target Rs ${clean.targetAmount} met, achieved Rs ${clean.achievedAmount}`;
  if (clean.achievedAmount < clean.targetAmount) return `target Rs ${clean.targetAmount}, achieved Rs ${clean.achievedAmount}, short by Rs ${clean.targetAmount - clean.achievedAmount}`;
  return `target Rs ${clean.targetAmount}, achieved Rs ${clean.achievedAmount}, over by Rs ${clean.achievedAmount - clean.targetAmount}`;
}

export function collectorMonthlyTargetSummaryText(list) {
  const clean = normalizeCollectorMonthlyTargetList(list);
  if (clean.length === 0) return 'No monthly collector targets recorded.';
  const word = clean.length === 1 ? 'target' : 'targets';
  const sorted = collectorMonthlyTargetsSorted(clean);
  const latest = sorted[sorted.length - 1];
  return `${clean.length} monthly collector ${word} recorded. Latest: ${latest.collector}, ${latest.month}, ${collectorMonthlyTargetComparisonText(latest)}.`;
}

/** Plain-words text for one record: target and achieved side by side for the month. */
export function collectorMonthlyTargetEntryText(record) {
  const clean = normalizeCollectorMonthlyTarget(record);
  if (!clean) return 'No monthly collector target recorded.';
  return `${clean.collector} — ${clean.month}: ${clean.target} (${collectorMonthlyTargetComparisonText(clean)}).`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function collectorMonthlyTargetEntryHtml(record) {
  const clean = normalizeCollectorMonthlyTarget(record);
  if (!clean) return '<p>No monthly collector target recorded.</p>';
  return `<p>${escapeHtml(collectorMonthlyTargetEntryText(clean))}</p>`;
}

export function collectorMonthlyTargetAllHtml(list) {
  const rows = collectorMonthlyTargetsSorted(list);
  if (!rows.length) return '<p>No monthly collector targets recorded.</p>';
  return `<ul>${rows.map((record) => `<li>${escapeHtml(collectorMonthlyTargetEntryText(record))}</li>`).join('')}</ul>`;
}

export function collectorMonthlyTargetsForCollectorHtml(list, collector) {
  const rows = collectorMonthlyTargetsForCollector(list, collector);
  if (!rows.length) return '<p>No monthly collector targets recorded for this collector.</p>';
  return `<ul>${rows.map((record) => `<li>${escapeHtml(collectorMonthlyTargetEntryText(record))}</li>`).join('')}</ul>`;
}

export function collectorMonthlyTargetsForMonthHtml(list, month) {
  const rows = collectorMonthlyTargetsForMonth(list, month);
  if (!rows.length) return '<p>No monthly collector targets recorded for this month.</p>';
  return `<ul>${rows.map((record) => `<li>${escapeHtml(collectorMonthlyTargetEntryText(record))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text.trimStart())) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function collectorMonthlyTargetCsv(list) {
  const rows = collectorMonthlyTargetsSorted(list);
  const lines = ['"id","collector","month","target","target amount","achieved amount"'];
  for (const record of rows) {
    lines.push([
      csvCell(record.id),
      csvCell(record.collector),
      csvCell(record.month),
      csvCell(record.target),
      csvCell(record.targetAmount),
      csvCell(record.achievedAmount === null ? '' : record.achievedAmount),
    ].join(','));
  }
  return lines.join('\n');
}

export function collectorMonthlyTargetFilename() {
  return 'collector-monthly-targets.csv';
}
