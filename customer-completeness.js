// Plan 327 (Plan 203-350) — Customer data completeness score per record.
//
// Some customer records are missing phone numbers,
// addresses, or package details, but nobody knows
// which records are incomplete or how bad the gap is
// shop-wide. This module adds only the missing piece:
// a completeness score for each customer record —
// fields present versus fields expected, with the
// missing fields listed per record — plus a shop-wide
// summary, so the shop can work through incomplete
// records a few at a time.
//
// What this module is NOT, stated plainly:
//   - It is not the profile-only field counter from
//     the profile polishes. That counter counts the
//     fields filled on one open profile; this score
//     is a record-only view across all customers,
//     computed from the record's own fields.
//   - It is not a record duplication check. That
//     check looks for the same record twice under
//     slightly different spellings; this score looks
//     at one record at a time and never compares
//     two records.
//   - It is not a monthly report pack assembly
//     checklist. That checklist tracks which reports
//     are in a month's pack; this score tracks which
//     fields are in a customer record.
//   - It is not a customer change. Scoring never
//     changes any customer record by itself: the
//     score is recomputed exactly from the record's
//     fields on the same fixture, and the record
//     itself is never written back.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies
//     every record, and the module never reads
//     storage, the clock, or the network, and never
//     mutates an input.
//   - The expected fields are fixed: name, phone,
//     mohalla, address, package. A field counts as
//     present only when it holds a real value, never
//     when it is blank, missing, or only spaces.
//   - The score is whole-number arithmetic: present
//     fields times one hundred over expected fields.
//     With five expected fields every score is an
//     exact whole percent, so no rounding is ever
//     invented.
//   - A record with no id cannot be scored, so it
//     returns null instead of a guessed score.

const EXPECTED_FIELDS = ['name', 'phone', 'mohalla', 'address', 'package'];

const FIELD_LABELS = {
  name: 'Name',
  phone: 'Phone',
  mohalla: 'Mohalla',
  address: 'Address',
  package: 'Package',
};

const INVISIBLE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

function text(value) {
  // Invisible/bidi characters never make a field or a name real, and
  // a newline inside a name must not forge a second line anywhere
  // the scored row is shown, so text reads as one clean line.
  return typeof value === 'string'
    ? value.replace(INVISIBLE_RE, '').trim().replace(/\s+/g, ' ')
    : '';
}

function asciiDigits(value) {
  return value
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
}

function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const id = asciiDigits(foldWide(text(value)));
  // '#007', '+007', '7.', '0 7' and 7 are the same customer, never
  // several records; an alphanumeric id keeps its displayed shape.
  const compact = id.replace(/\s+/g, '');
  return /^#?\+?\d+\.?$/.test(compact)
    ? compact.replace(/^#?\+?0+(?=\d)/, '').replace(/\.$/, '') : id;
}
// Matching key only (display id above is never rewritten): separator
// and leading-zero spellings of one id match, 'CUST-007' with 'cust 7'.
function idMatchKey(id) {
  return String(id).toLowerCase().replace(/[-_\s]+/g, '')
    .replace(/^(\D*?)0+(?=\d)/, '$1').replace(/^#?\+/, '').replace(/\.$/, '');
}

/** The fixed list of fields every customer record is expected to carry. */
export function customerCompletenessFields() {
  return [...EXPECTED_FIELDS];
}

/** Plain-words label for one expected field. */
export function customerCompletenessFieldLabel(field) {
  const key = foldWide(text(field)).toLowerCase().replace(/[.!]+$/, '');
  return Object.hasOwn(FIELD_LABELS, key) ? FIELD_LABELS[key] : text(field);
}

/** A field counts as present only when it holds a real value, never blank. */
const PLACEHOLDER_VALUES = new Set(['', '—', '–', 'na', 'null', 'none', 'nil', 'notset', 'notavailable', 'unknown', 'unnamed', 'noname', 'false', 'undefined', 'nan', 'todo', 'tbd', 'pending', '?', 'xxx',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);

// Fullwidth spellings (ｕｎｋｎｏｗｎ, ｄｅｌｅｔｅｄ) fold to plain ASCII
// before any placeholder/status read, like Urdu digits already do.
function foldWide(value) {
  return value.replace(/[\uFF01-\uFF5E\u3000]/g, (ch) =>
    ch === '\u3000' ? ' ' : String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}

export function customerCompletenessFieldPresent(value) {
  if (typeof value === 'string') {
    // Placeholder spellings an import leaves behind ('N/A.', 'not-set',
    // 'N / A', '--', an invisible-wrapped 'unknown') are still missing.
    const key = asciiDigits(foldWide(text(value))).toLowerCase()
      .replace(/[\s./_()!\u060C\u061B\u061F\u06D4-]+/g, '');
    // A zero-only string ('0', '+0', '۰', '０', '0.0'), also with a
    // currency label ('Rs 0', '0 PKR'), records no phone, package or
    // address, exactly like the number zero below.
    const bare = key.replace(/^(?:rs|pkr)/, '').replace(/(?:rs|pkr)$/, '');
    if (/^[+-]?0+$/.test(bare.replace(/,/g, ''))) return false;
    if (/^\?+$/.test(key)) return false;
    // A placeholder phone (0300-0000000 in any prefix spelling) is
    // no recorded phone, however it is punctuated.
    const digits = asciiDigits(foldWide(text(value))).replace(/[-\s().]/g, '');
    if (/^(?:0092|\+?92|0)?3\d{2}0{7}$/.test(digits)) return false;
    // Compound placeholders an import leaves ('Unknown Father',
    // 'Mr. Unknown', 'نامعلوم شخص') are still missing, not a name.
    if (/^(?:(?:mr|mrs|ms|miss)?unknown(?:father|mother|customer|person|name|mohalla|area|address|phone|package)?|(?:father|mother|customer|person)unknown|(?:mr|mrs|ms|miss)(?:unnamed|noname)|\u0646\u0627\u0645\u0639\u0644\u0648\u0645(?:\u0634\u062e\u0635|\u0646\u0627\u0645|\u0645\u062d\u0644\u06c1)?|\u0634\u062e\u0635\u0646\u0627\u0645\u0639\u0644\u0648\u0645)$/.test(key)) return false;
    return !PLACEHOLDER_VALUES.has(key);
  }
  // A boolean, zero or negative number records no name, phone,
  // mohalla, address or package; only a positive figure is a value.
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  return false;
}

/**
 * One customer record scored, or null when the record
 * is not an object or has no id. The score is the
 * present fields times one hundred over the expected
 * fields, an exact whole percent. Missing fields are
 * listed in expected-field order. The input is never
 * mutated.
 */
// A damaged record whose field getter throws must not crash the
// shop-wide list; the throwing field reads as not recorded.
function safeField(record, key) {
  try { return record[key]; } catch { return undefined; }
}

export function scoreCustomerCompleteness(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const rawId = safeField(record, 'id');
  const id = idText(rawId);
  // A placeholder, zero or negative id is no customer to score.
  if (!id || !customerCompletenessFieldPresent(id)) return null;
  // A negative id spelling ('-7') is no customer, like number -7.
  if (/^-\d/.test(id)) return null;
  if (typeof rawId === 'number' && (!Number.isInteger(rawId) || rawId <= 0)) return null;
  // The same fallbacks the rest of the app reads: a name kept in
  // customerName, a phone kept in the legacy customerPhone alias, a
  // mohalla kept only in area and a package kept in packageName all
  // count as recorded, not missing.
  const fieldCandidates = {
    name: [safeField(record, 'name'), safeField(record, 'customerName')],
    phone: [safeField(record, 'phone'), safeField(record, 'customerPhone')],
    mohalla: [safeField(record, 'mohalla'), safeField(record, 'area')],
    address: [safeField(record, 'address'), safeField(record, 'customerAddress')],
    package: [safeField(record, 'package'), safeField(record, 'packageName')],
  };
  const missingFields = EXPECTED_FIELDS.filter((field) => {
    const candidates = fieldCandidates[field];
    // A numeric name is not a name, even though a positive number
    // can be a recorded phone or package figure.
    if (field === 'name') {
      return !candidates.some((value) => typeof value === 'string'
        && customerCompletenessFieldPresent(value));
    }
    return !candidates.some((value) => customerCompletenessFieldPresent(value));
  });
  const present = EXPECTED_FIELDS.length - missingFields.length;
  return {
    id,
    // A placeholder name ('unknown.') never shadows the real alias.
    name: [safeField(record, 'name'), safeField(record, 'customerName')]
      .map((value) => text(value))
      .find((value) => value && customerCompletenessFieldPresent(value)) || '',
    present,
    expected: EXPECTED_FIELDS.length,
    missingFields,
    score: (present * 100) / EXPECTED_FIELDS.length,
    complete: missingFields.length === 0,
  };
}

/**
 * Every scorable record in a list, most incomplete
 * first, then name A-Z, then id. Records with no id
 * are skipped, never scored with a guessed id.
 */
export function scoreCustomerCompletenessList(records) {
  if (!Array.isArray(records)) return [];
  // The same customer imported twice (case, padding, Urdu-digit or
  // numeric id spelling) is one record in the shop-wide picture;
  // the most complete copy speaks for it, ties keep the first.
  const byId = new Map();
  for (const record of records) {
    // Archived/deleted records are out of the live customers list;
    // scoring them inflates the shop-wide gap with dead records.
    if (record && typeof record === 'object') {
      const flag = (v) => v === true || v === 1
        || (typeof v === 'string'
          && /^(?:true|yes|on|1|archived|deleted|removed)[.!]?$/i.test(foldWide(text(v))));
      const status = foldWide(text(safeField(record, 'status')))
        .toLowerCase().replace(/[.!]+$/, '');
      const goneStamp = ['archivedAt', 'deletedAt', 'removedAt']
        .some((k) => customerCompletenessFieldPresent(safeField(record, k)));
      // A record merged into another is gone from the live list; a
      // placeholder mergedInto ('(unknown)') merges into nobody.
      const mergedInto = safeField(record, 'mergedInto');
      if (flag(safeField(record, 'archived')) || flag(safeField(record, 'deleted'))
        || flag(safeField(record, 'isDeleted')) || flag(safeField(record, 'isArchived'))
        || flag(safeField(record, 'optOut')) || goneStamp
        || ['archived', 'deleted', 'removed', 'inactive', 'disabled', 'suspended'].includes(status)
        || customerCompletenessFieldPresent(mergedInto)) continue;
    }
    const scored = scoreCustomerCompleteness(record);
    if (scored === null) continue;
    const key = idMatchKey(scored.id);
    const held = byId.get(key);
    if (!held || scored.score > held.score) byId.set(key, scored);
  }
  return [...byId.values()].sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    const nameA = a.name.toLowerCase();
    const nameB = b.name.toLowerCase();
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    if (/^\d+$/.test(a.id) && /^\d+$/.test(b.id) && a.id.length !== b.id.length) {
      return a.id.length - b.id.length;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

const finiteCount = (value) => (Number.isFinite(value) ? value : 0);
const missingOf = (scored) => {
  if (Array.isArray(scored?.missingFields)) return scored.missingFields;
  // A forged row naming its missing field as one string ('phone')
  // still names it; it never reads complete by hiding the list.
  return typeof scored?.missingFields === 'string'
    ? scored.missingFields.split(/[,;\s]+/) : [];
};

/**
 * A scored row read defensively: counts clamped to what five
 * expected fields can hold, missing fields known and named once,
 * and complete only when the row says so without contradicting
 * itself. A malformed row from an import can never average over
 * 100 percent or read complete while a field is missing.
 */
function saneScored(scored) {
  if (!scored || typeof scored !== 'object' || Array.isArray(scored)) return null;
  // A damaged row whose getter throws is skipped, never a crash
  // that takes the whole shop-wide summary down with it.
  try { return saneScoredRow(scored); } catch { return null; }
}

function saneScoredRow(scored) {
  const expected = Math.max(0, Math.floor(finiteCount(scored.expected)));
  const missingSet = new Set(missingOf(scored)
    .map((field) => foldWide(text(field)).toLowerCase().replace(/[.!]+$/, ''))
    .filter((field) => EXPECTED_FIELDS.includes(field)));
  // Missing fields always read in expected-field order, and a row
  // cannot claim every field present while naming one missing:
  // present is reconciled down so score and missing list agree.
  const missingFields = EXPECTED_FIELDS.filter((field) => missingSet.has(field));
  let present = Math.min(expected, Math.max(0, Math.floor(finiteCount(scored.present))));
  if (missingFields.length > 0) {
    present = Math.min(present, Math.max(0, expected - missingFields.length));
  }
  return {
    id: idText(scored.id),
    // A placeholder name on a forged row names nobody in CSV/HTML.
    name: customerCompletenessFieldPresent(scored.name) ? text(scored.name) : '',
    present,
    expected,
    missingFields,
    score: expected === 0 ? 0 : Math.round((present * 100) / expected),
    // Complete only on the real five-field shape; a forged
    // expected count can total, but never read complete.
    complete: scored.complete === true && missingFields.length === 0
      && expected === EXPECTED_FIELDS.length && present >= expected,
  };
}

// Scored rows read once per customer: the same id imported twice
// (case/padding/Urdu-digit spelling) must not double-count in the
// summary, CSV or HTML; the most complete copy speaks for it.
// Rows with no id keep their existing read (summary pins use them).
function cleanScores(scores) {
  if (!Array.isArray(scores)) return [];
  const out = [];
  const atById = new Map();
  for (const raw of scores) {
    const sane = saneScored(raw);
    if (sane === null) continue;
    if (!sane.id) { out.push(sane); continue; }
    const key = idMatchKey(sane.id);
    const at = atById.get(key);
    if (at === undefined) { atById.set(key, out.length); out.push(sane); }
    else if (sane.score > out[at].score) out[at] = sane;
  }
  return out;
}

/** Only the incomplete records in a scored list. */
export function customerCompletenessIncomplete(scores) {
  return cleanScores(scores).filter((scored) => !scored.complete);
}

/**
 * The shop-wide summary for a scored list: how many
 * records, how many complete, how many incomplete,
 * fields present out of fields expected, the average
 * score as a whole percent rounded down, and for each
 * expected field how many records are missing it.
 * An empty list reads zero everywhere, never a
 * guessed average.
 */
export function customerCompletenessSummary(scores) {
  const clean = cleanScores(scores);
  const totalPresent = clean.reduce((sum, scored) => sum + scored.present, 0);
  const totalExpected = clean.reduce((sum, scored) => sum + scored.expected, 0);
  const missingFieldCounts = {};
  for (const field of EXPECTED_FIELDS) {
    missingFieldCounts[field] = clean.filter((scored) =>
      scored.missingFields.includes(field),
    ).length;
  }
  return {
    totalRecords: clean.length,
    completeRecords: clean.filter((scored) => scored.complete).length,
    incompleteRecords: clean.filter((scored) => !scored.complete).length,
    totalPresent,
    totalExpected,
    averageScore: totalExpected === 0 ? 0 : Math.floor((totalPresent * 100) / totalExpected),
    missingFieldCounts,
  };
}

/** One scored record as plain words. */
export function customerCompletenessScoreText(rawScored) {
  const scored = saneScored(rawScored);
  if (!scored || scored.expected === 0) return 'No completeness score.';
  const name = scored.name ? ` (${scored.name})` : '';
  if (scored.complete) {
    return `${scored.id}${name}: ${scored.score}% complete — ${scored.present} of ${scored.expected} fields present.`;
  }
  const missing = scored.missingFields
    .map((field) => customerCompletenessFieldLabel(field))
    .join(', ');
  const missingText = missing ? `; missing ${missing}` : '';
  return `${scored.id}${name}: ${scored.score}% complete — ${scored.present} of ${scored.expected} fields present${missingText}.`;
}

/** The shop-wide summary as plain words. */
export function customerCompletenessSummaryText(scores) {
  const summary = customerCompletenessSummary(scores);
  if (summary.totalRecords === 0) return 'No customer records scored.';
  const missingBits = EXPECTED_FIELDS.filter(
    (field) => summary.missingFieldCounts[field] > 0,
  )
    .map(
      (field) =>
        `${summary.missingFieldCounts[field]} missing ${customerCompletenessFieldLabel(field)}`,
    )
    .join(', ');
  const missingText = missingBits ? ` Most missing: ${missingBits}.` : '';
  return (
    `${summary.totalRecords} customer records scored, ` +
    `${summary.completeRecords} complete, ${summary.incompleteRecords} incomplete, ` +
    `${summary.totalPresent} of ${summary.totalExpected} fields present, ` +
    `average ${summary.averageScore}%.${missingText}`
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** One scored record as one HTML list item, with user text escaped. */
export function customerCompletenessScoreHtml(scored) {
  const sane = saneScored(scored);
  if (!sane || sane.expected === 0) return '';
  return `<li>${escapeHtml(customerCompletenessScoreText(sane))}</li>`;
}

/** The scored list as HTML: summary plus each record, most incomplete first. */
export function customerCompletenessAllHtml(scores) {
  const clean = cleanScores(scores).filter((scored) => scored.expected > 0);
  if (!clean.length) return '<p>No customer records scored.</p>';
  return (
    `<p>${escapeHtml(customerCompletenessSummaryText(clean))}</p>` +
    `<ul>${clean.map((scored) => customerCompletenessScoreHtml(scored)).join('')}</ul>`
  );
}

function csvCell(value) {
  let clean = String(value ?? '');
  // A cell starting with =, +, - or @ runs as a formula when the CSV
  // is opened in a spreadsheet; the leading apostrophe keeps it text.
  if (/^[=+\-@\t\r]/.test(clean.trimStart())) clean = `'${clean}`;
  return /[",\n\r]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
}

/** The scored list as CSV text, one row per customer record. */
export function customerCompletenessCsv(scores) {
  const clean = cleanScores(scores);
  const header = 'customer id,customer name,fields present,fields expected,score percent,complete,missing fields';
  const rows = clean.map((scored) =>
    [
      scored.id,
      scored.name,
      scored.present,
      scored.expected,
      scored.score,
      scored.complete ? 'yes' : 'no',
      scored.missingFields.map((field) => customerCompletenessFieldLabel(field)).join('; '),
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...rows].join('\n');
}

/** CSV filename for the scored list. */
export function customerCompletenessFilename() {
  return 'customer-completeness.csv';
}
