// Plan 228 (Plan 203-350) — Bill format version note.
//
// The bill's printed format changes over time, but a bill does not
// record which format version it used, so an old bill cannot be
// explained or faithfully reprinted later. This module adds only the
// missing piece: one format-version record per format change (the
// version number, the date it became effective, and a plain-words
// description of what changed), plus the version stamped on each bill
// issued under it.
//
// The fences, stated plainly:
//   - This describes formats only: it changes no bill amount and no
//     bill content. Stamping a version never changes any bill,
//     payment, or customer record by itself.
//   - The app release-notes log (Plan 195) records app versions, not
//     bill formats, and is neither read nor rewritten here. The bill
//     reissue note (Plan 216) marks a copy as a reissue, not which
//     format it used, and is neither read nor rewritten here. The
//     bill delivery log (Plan 205) records how a bill reached the
//     customer, not its format, and is neither read nor rewritten.
//   - A version record with no id, no version, no strict effective
//     date, or no description is refused outright. A bill stamp with
//     no id, no bill reference, no version, or no strict stamped
//     date is refused outright. Duplicate ids are never rewritten,
//     a version number is recorded only once, and a bill carries
//     only one stamp. There is no edit function: only record and
//     remove.
//   - Inputs are never mutated, and the module never reads storage,
//     the clock, the network, or the page. Urdu digits fold to
//     ASCII, "v2" / "02" / a numeric 2 are one version, a case
//     variant of an id or bill reference is the same record, an
//     archived or cancelled record is retired, and a stamp dated
//     before its format became effective is flagged.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// A string, or a finite number kept as its digits (numeric ids and
// versions are real). A boolean, object, or array is never text.
// Newlines collapse so a description cannot forge a second line,
// bidi/zero-width marks are stripped, Urdu digits fold to ASCII.
function text(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return foldDigits(foldStored(value.replace(INVISIBLE_RE, ''))).replace(/\s+/g, ' ').trim();
}


// Stored-form rescue (re-audit): fullwidth ASCII and tatweel fold
// away, a compound placeholder ("N/A - name") is no value at all
// while a pure Urdu name is real, and one throwing getter must
// never hide the rest of the row or the list.
function foldStored(value) {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/\u0640/g, '');
}
const PLACEHOLDER_RE = /^(?:n\s*\/\s*a|na|none|null|nil|unknown|tbd|نامعلوم)(?:$|[\s\-\/:.,|])/i;
function isPlaceholder(cleaned) {
  if (!cleaned) return true;
  if (/^[-?._]+$/.test(cleaned)) return true;
  return PLACEHOLDER_RE.test(cleaned);
}
function safeGet(obj, key) {
  try { return obj[key]; } catch { return undefined; }
}
// Canonical identity: "#BR-001", "br1", and "BR-1" are one record;
// the stored spelling itself is never rewritten.
function canonicalKey(value) {
  const cleaned = text(value).toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return cleaned.replace(/\d+/g, (run) => String(Number(run)));
}

const foldKey = (value) => text(value).toLowerCase();

function pickText(raw, keys) {
  for (const key of keys) {
    const cleaned = text(safeGet(raw, key));
    if (cleaned && !isPlaceholder(cleaned)) return cleaned;
  }
  return '';
}

function isArchivedRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const flag = safeGet(value, 'archived');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'archived', 'haan', 'ji haan', 'ہاں', 'جی ہاں']
    .includes(foldKey(flag).replace(/[.]+$/, ''))) return true;
  const status = foldKey(safeGet(value, 'status')).replace(/[.]+$/, '');
  return status === 'archived' || status === 'cancelled' || status === 'canceled' || status === 'منسوخ';
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function canonicalDate(value) {
  const cleaned = text(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit ? cleaned : null;
}

// A stored dot/slash/datetime date is read as its calendar date;
// the public validator stays strict ISO only.
function storedDate(value) {
  const cleaned = text(value);
  const m = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(cleaned);
  if (!m) return null;
  return canonicalDate(`${m[1]}-${m[2]}-${m[3]}`);
}
function pickDate(raw, keys) {
  for (const key of keys) {
    const date = storedDate(safeGet(raw, key));
    if (date) return date;
  }
  return '';
}

export function validFormatDate(value) {
  return canonicalDate(value) !== null;
}

// One version, one spelling: "v2", "02", an Urdu-digit 2, and a
// numeric 2 are the same format version and store as "2". A hex,
// exponent, or signed spelling is not a version and is refused;
// a plain-words label is kept as written and matched case-folded.
function canonicalVersion(value) {
  const cleaned = text(value);
  if (!cleaned || isPlaceholder(cleaned)) return '';
  if (/^0[xX][0-9a-fA-F]+$/.test(cleaned)) return '';
  if (/^[+-]?\d+(\.\d+)?[eE][+-]?\d+$/.test(cleaned)) return '';
  if (/^[+-]\d/.test(cleaned)) return '';
  // "Version 2", "ver. 2", "v2.0", and "2" are one version.
  const numeric = /^(?:version|ver\.?|v)?\s*(\d+(?:\.\d+)*)$/i.exec(cleaned);
  if (numeric) {
    const parts = numeric[1].split('.').map((part) => String(Number(part)));
    while (parts.length > 1 && parts[parts.length - 1] === '0') parts.pop();
    return parts.join('.');
  }
  return cleaned;
}
function pickVersion(raw, keys) {
  for (const key of keys) {
    const version = canonicalVersion(safeGet(raw, key));
    if (version) return version;
  }
  return '';
}

const versionKey = (value) => canonicalVersion(value).toLowerCase();

function compareVersions(a, b) {
  const pa = a.split('.');
  const pb = b.split('.');
  if (pa.every((part) => /^\d+$/.test(part)) && pb.every((part) => /^\d+$/.test(part))) {
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
      const diff = Number(pa[i] ?? 0) - Number(pb[i] ?? 0);
      if (diff) return diff;
    }
    return 0;
  }
  return a.localeCompare(b, 'en', { numeric: true });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

// A spreadsheet must never run a stored cell as a formula, and a
// carriage return must never split one record into two rows.
function escapeCsv(value) {
  let cell = String(value);
  if (/^\s*[=+\-@|%]/.test(cell)) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function normalizeFormatVersion(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isArchivedRecord(raw)) return null;
  const id = pickText(raw, ['id', 'versionId']);
  const version = pickVersion(raw, ['version', 'formatVersion', 'ver']);
  const dateEffective = pickDate(raw, ['dateEffective', 'effectiveDate', 'effectiveFrom']);
  const description = pickText(raw, ['description', 'note', 'change']);
  if (!id || !version || !description || !dateEffective) return null;
  return { id, version, dateEffective, description };
}

export function normalizeFormatVersionList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenVersions = new Set();
  const out = [];
  for (const raw of list) {
    let version = null;
    try { version = normalizeFormatVersion(raw); } catch { version = null; }
    if (!version || seenIds.has(canonicalKey(version.id)) || seenVersions.has(versionKey(version.version))) continue;
    seenIds.add(canonicalKey(version.id));
    seenVersions.add(versionKey(version.version));
    out.push(version);
  }
  return out;
}

export function recordFormatVersion(list, raw) {
  const clean = normalizeFormatVersionList(list);
  const version = normalizeFormatVersion(raw);
  if (!version) return null;
  if (clean.some((item) => canonicalKey(item.id) === canonicalKey(version.id))) return null;
  if (clean.some((item) => versionKey(item.version) === versionKey(version.version))) return null;
  return [...clean, version];
}

export function removeFormatVersion(list, id) {
  const clean = normalizeFormatVersionList(list);
  return clean.filter((item) => canonicalKey(item.id) !== canonicalKey(id));
}

export function formatVersionsSorted(list) {
  const clean = normalizeFormatVersionList(list);
  return [...clean].sort((a, b) =>
    a.dateEffective.localeCompare(b.dateEffective) ||
    compareVersions(a.version, b.version) ||
    a.id.localeCompare(b.id, 'en', { numeric: true }));
}

export function findFormatVersion(list, version) {
  const clean = normalizeFormatVersionList(list);
  const wanted = versionKey(version);
  if (!wanted) return null;
  return clean.find((item) => versionKey(item.version) === wanted) ?? null;
}

export function normalizeBillFormatStamp(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isArchivedRecord(raw)) return null;
  const id = pickText(raw, ['id', 'stampId']);
  const billRef = pickText(raw, ['billRef', 'billId', 'bill']);
  const version = pickVersion(raw, ['version', 'formatVersion', 'ver']);
  const dateStamped = pickDate(raw, ['dateStamped', 'stampedDate', 'date']);
  if (!id || !billRef || !version || !dateStamped) return null;
  return { id, billRef, version, dateStamped };
}

export function normalizeBillFormatStampList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenBills = new Set();
  const out = [];
  for (const raw of list) {
    let stamp = null;
    try { stamp = normalizeBillFormatStamp(raw); } catch { stamp = null; }
    if (!stamp || seenIds.has(canonicalKey(stamp.id)) || seenBills.has(canonicalKey(stamp.billRef))) continue;
    seenIds.add(canonicalKey(stamp.id));
    seenBills.add(canonicalKey(stamp.billRef));
    out.push(stamp);
  }
  return out;
}

export function stampBillFormat(list, raw) {
  const clean = normalizeBillFormatStampList(list);
  const stamp = normalizeBillFormatStamp(raw);
  if (!stamp) return null;
  if (clean.some((item) => canonicalKey(item.id) === canonicalKey(stamp.id))) return null;
  if (clean.some((item) => canonicalKey(item.billRef) === canonicalKey(stamp.billRef))) return null;
  return [...clean, stamp];
}

export function removeBillFormatStamp(list, id) {
  const clean = normalizeBillFormatStampList(list);
  return clean.filter((item) => canonicalKey(item.id) !== canonicalKey(id));
}

export function billFormatStampsSorted(list) {
  const clean = normalizeBillFormatStampList(list);
  return [...clean].sort((a, b) =>
    a.dateStamped.localeCompare(b.dateStamped) ||
    a.billRef.localeCompare(b.billRef, 'en', { numeric: true }) ||
    a.id.localeCompare(b.id, 'en', { numeric: true }));
}

export function flaggedBillFormatStamps(stamps, versions) {
  const cleanStamps = normalizeBillFormatStampList(stamps);
  const cleanVersions = normalizeFormatVersionList(versions);
  const known = new Map(cleanVersions.map((item) => [versionKey(item.version), item]));
  // Flagged: no format record at all, or stamped before that
  // format became effective — either way the bill's printed
  // format cannot be explained from the record.
  return cleanStamps.filter((stamp) => {
    const record = known.get(versionKey(stamp.version));
    return !record || stamp.dateStamped < record.dateEffective;
  });
}

export function billFormatStampText(stamp, versions) {
  const clean = normalizeBillFormatStamp(stamp);
  if (!clean) return '';
  const record = findFormatVersion(versions, clean.version);
  if (!record) return `Bill ${clean.billRef} uses format version ${clean.version}, which has no format record — flagged.`;
  if (clean.dateStamped < record.dateEffective) return `Bill ${clean.billRef} uses format version ${clean.version}, stamped ${clean.dateStamped} before that format became effective ${record.dateEffective} — flagged.`;
  return `Bill ${clean.billRef} uses format version ${clean.version} (effective ${record.dateEffective}).`;
}

export function formatVersionEntryText(version) {
  const clean = normalizeFormatVersion(version);
  if (!clean) return '';
  return `Format version ${clean.version} (effective ${clean.dateEffective}): ${clean.description}`;
}

export function buildFormatVersionSummary(versions, stamps) {
  const cleanVersions = normalizeFormatVersionList(versions);
  const cleanStamps = normalizeBillFormatStampList(stamps);
  const flagged = flaggedBillFormatStamps(cleanStamps, cleanVersions);
  return {
    versions: cleanVersions.length,
    billsStamped: cleanStamps.length,
    flaggedBills: flagged.length,
  };
}

export function formatVersionSummaryText(versions, stamps) {
  const summary = buildFormatVersionSummary(versions, stamps);
  return `${summary.versions} format versions, ${summary.billsStamped} bills stamped, ${summary.flaggedBills} bills flagged (version has no record).`;
}

export function formatVersionEntryHtml(version) {
  const clean = normalizeFormatVersion(version);
  if (!clean) return '';
  return `<p>Format version ${escapeHtml(clean.version)} (effective ${escapeHtml(clean.dateEffective)}): ${escapeHtml(clean.description)}</p>`;
}

export function billFormatStampHtml(stamp, versions) {
  const clean = normalizeBillFormatStamp(stamp);
  if (!clean) return '';
  return `<p>${escapeHtml(billFormatStampText(clean, versions))}</p>`;
}

export function formatVersionCsv(versions, stamps) {
  const cleanVersions = formatVersionsSorted(versions);
  const cleanStamps = billFormatStampsSorted(stamps);
  const lines = ['type,id,reference,version,date,description'];
  for (const version of cleanVersions) {
    lines.push(['version', version.id, '', version.version, version.dateEffective, version.description].map(escapeCsv).join(','));
  }
  for (const stamp of cleanStamps) {
    lines.push(['bill-stamp', stamp.id, stamp.billRef, stamp.version, stamp.dateStamped, billFormatStampText(stamp, cleanVersions)].map(escapeCsv).join(','));
  }
  return lines.join('\n');
}

export function formatVersionFilename() {
  return 'bill-format-versions.csv';
}
