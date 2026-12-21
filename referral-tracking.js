// Plan 28 (Plan 1-100) — Customer referral tracking (activation-gated,
// no automatic credit).
//
// New customers arrive by word of mouth, but nobody records who
// referred them, so the households doing the recommending are never
// recognised and the channel cannot be measured. This module is the
// referral RECORD only, captured at onboarding (Plan 16): the referring
// customer (if any), the date, and a status of pending, activated, or
// not eligible. A referral counts as successful only once the referred
// customer is activated — the Plan 16 activation step ticked — never
// before.
//
// Scope fence, stated plainly:
//   - This grants nothing automatically and changes no bill, payment,
//     concession, or Waada record by itself. Any thank-you credit is
//     applied separately by the operator through the existing
//     concession/discount path with its own audit note.
//   - This is NOT the SISP-40 hamsaya referral credit engine and it
//     neither reads nor writes it. SISP-40 queues a credit when the
//     referred customer makes their FIRST real payment, and it keys off
//     the customer record's referredByCustomerId link. Plan 28 is a
//     different, activation-gated record: it is keyed off the Plan 16
//     activation step, it carries its own date and status, and it
//     produces a referrer report. Neither system touches the other.
//   - At most one referral record per new customer, ever. Recording a
//     second referrer for the same customer replaces the first record,
//     never piles up two.
//   - The module is import-free (like coverage-register.js): the caller
//     supplies every referral, every customer name, and the set of
//     activated customer ids, and the module never reads storage, the
//     clock, or the network, and never mutates an input.
//   - A date that is not a real YYYY-MM-DD calendar date becomes null,
//     never a guessed date. A missing date is shown as "Not recorded".

export const REFERRAL_STATUSES = Object.freeze([
  Object.freeze({ id: 'pending', label: 'Pending' }),
  Object.freeze({ id: 'activated', label: 'Activated' }),
  Object.freeze({ id: 'not_eligible', label: 'Not eligible' }),
]);

export const REFERRAL_STATUS_IDS = Object.freeze(
  REFERRAL_STATUSES.map((status) => status.id),
);


// Add Customer referral/warranty JS batch (2026-12-18): shared intake
// hardening. Urdu/Arabic digits fold to ASCII, invisible bidi/ZW
// controls are stripped, whitespace/newline forges collapse, and
// identity compares ignore case, separators and leading zeros so
// "C-01", "c 1" and the Urdu-digit spelling are one customer.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

function cleanText(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return value
    .replace(INVISIBLE_RE, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDisguise(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u0640\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}
// Placeholder is checked BEFORE any canonical key is built, so
// "N/A" can never canonicalise into a real-looking identity.
const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'nil', 'unknown', 'notset', 'notrecorded', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isPlaceholderText(value) {
  const key = stripDisguise(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
  if (PLACEHOLDER_KEYS.has(key)) return true;
  // Re-audit 2: a compound placeholder ("Unknown / N/A") is still a
  // placeholder when every part is one; a real compound name is kept.
  // "N/A" is folded first so its slash is not read as a separator.
  const folded = stripDisguise(value).toLowerCase().replace(/\bn\s*[/.]\s*a\b/g, 'na');
  const parts = folded.split(/\s*[/|,;&+]\s*|\s+-\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDER_KEYS.has(
    part.replace(/[^a-z0-9\u0600-\u06ff]+/g, '')))) return true;
  const words = folded.split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean);
  const placeholderWords = new Set(['unknown', 'none', 'null', 'nil', 'missing', 'not', 'set', 'recorded', 'available', 'no', 'name', 'na']);
  return words.length > 1 && words.every((word) => placeholderWords.has(word));
}
function isZeroIdentity(value) {
  return identityKey(value) === '0';
}
function identityKey(value) {
  return foldDigits(stripDisguise(cleanText(value)))
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

function naturalCompare(a, b) {
  const partsA = foldDigits(String(a ?? '')).toLowerCase().split(/(\d+)/);
  const partsB = foldDigits(String(b ?? '')).toLowerCase().split(/(\d+)/);
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i += 1) {
    const x = partsA[i] ?? '';
    const y = partsB[i] ?? '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y);
    return x < y ? -1 : 1;
  }
  return 0;
}

const MONTH_NAMES = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
  april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sep: 9, sept: 9, october: 10,
  oct: 10, november: 11, nov: 11, december: 12, dec: 12,
  'جنوری': 1, 'فروری': 2, 'مارچ': 3, 'اپریل': 4, 'مئی': 5, 'جون': 6,
  'جولائی': 7, 'اگست': 8, 'ستمبر': 9, 'اکتوبر': 10, 'نومبر': 11, 'دسمبر': 12,
};

// One canonical YYYY-MM-DD date or null. Accepts Urdu/Arabic digits,
// slash dates (YYYY/M/D or day-first D/M/YYYY), non-padded ISO, a
// valid ISO time suffix, and English/Urdu month names. Placeholder
// years (0000, before 1900, after 2100), impossible calendar dates
// and garbage suffixes are refused, never guessed.
function parseDate(value) {
  const str = foldDigits(cleanText(value));
  if (!str) return null;
  let year; let month; let day;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(str);
  if (match) {
    if (match[4] !== undefined
      && (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] ?? 0) > 59)) return null;
    const tz = /([+-])(\d{2}):?(\d{2})$/.exec(str);
    if (tz && (Number(tz[2]) > 14 || Number(tz[3]) > 59)) return null;
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,4})[/.](\d{1,2})[/.](\d{1,4})$/.exec(str))) {
    if (match[1].length === 4) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else if (match[3].length === 4) [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else return null;
  } else if ((match = /^(\d{1,2})[\s-]+([A-Za-z\u0600-\u06FF]+)\.?[\s,-]+(\d{4})$/.exec(str))) {
    month = MONTH_NAMES[match[2].toLowerCase()];
    if (!month) return null;
    [day, year] = [Number(match[1]), Number(match[3])];
  } else if ((match = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(str))) {
    month = MONTH_NAMES[match[1].toLowerCase()];
    if (!month) return null;
    [day, year] = [Number(match[2]), Number(match[3])];
  } else return null;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

// Archived, cancelled, deleted or opted-out records never count:
// the flag spellings and the status spellings both drop the row.
function isDroppedRecord(record) {
  try {
  if (!record || typeof record !== 'object') return false;
  const flag = (v) => v === true || (typeof v === 'string' && ['true', 'yes', '1'].includes(identityKey(v)));
  if ([record.archived, record.deleted, record.cancelled, record.canceled,
    record.optOut, record.optedOut, record.opt_out].some(flag)) return true;
  return ['archived', 'cancelled', 'canceled', 'deleted', 'optedout', 'optout', 'void']
    .includes(identityKey(record.status ?? record.state ?? ''));
  } catch { return true; }
}

function csvFormulaGuard(str) {
  return /^[=+\-@|%]/.test(str) ? `'${str}` : str;
}

function text(value) {
  return cleanText(value);
}

function validDate(value) {
  return parseDate(value);
}

function cleanStatus(value) {
  const key = identityKey(value ?? '');
  if (['activated', 'active', 'فعال'].includes(key)) return 'activated';
  if (['noteligible', 'ineligible', 'نااہل'].includes(key)) return 'not_eligible';
  return 'pending';
}

function escapeHtml(value) {
  return cleanText(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  const str = csvFormulaGuard(cleanText(value));
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function statusLabel(statusId) {
  return REFERRAL_STATUSES.find((status) => status.id === statusId)?.label ?? 'Pending';
}

function nameFor(names, id) {
  try {
    if (typeof names === 'function') {
      const supplied = text(names(id));
      return supplied && !isPlaceholderText(supplied) ? supplied : id;
    }
    if (names && typeof names === 'object') {
      const exact = text(names[id]);
      if (exact && !isPlaceholderText(exact)) return exact;
      const wanted = identityKey(id);
      for (const [key, value] of Object.entries(names)) {
        if (identityKey(key) === wanted && text(value) && !isPlaceholderText(text(value))) return text(value);
      }
      return id;
    }
  } catch { return id; }
  return id;
}

// One normalised referral record, or null when the row names no real
// pair: a missing referred customer, a missing referrer, or a
// self-referral is rejected, never invented. An unknown status falls
// back to pending; a bad date becomes null.
export function normalizeReferral(record) {
  try {
  if (isDroppedRecord(record)) return null;
  const referredCustomerId = text(
    record?.referredCustomerId ?? record?.referredId ?? record?.customerId,
  );
  const referrerCustomerId = text(
    record?.referrerCustomerId ?? record?.referrerId ?? record?.referredByCustomerId,
  );
  if (!referredCustomerId || !referrerCustomerId
    || isPlaceholderText(referredCustomerId) || isPlaceholderText(referrerCustomerId)
    || isZeroIdentity(referredCustomerId) || isZeroIdentity(referrerCustomerId)) return null;
  if (identityKey(referredCustomerId) === identityKey(referrerCustomerId)) return null;
  const status = cleanStatus(record?.status);
  return {
    referredCustomerId,
    referrerCustomerId,
    date: validDate(record?.date ?? record?.referredAt ?? record?.at),
    note: isPlaceholderText(text(record?.note)) ? null : (text(record?.note) || null),
    status,
  };
  } catch { return null; }
}

export function normalizeReferrals(records) {
  const byReferred = new Map();
  for (const record of Array.isArray(records) ? records : []) {
    const normalised = normalizeReferral(record);
    if (normalised) byReferred.set(identityKey(normalised.referredCustomerId), normalised);
  }
  return [...byReferred.values()];
}

export function findReferral(referrals, referredCustomerId) {
  const id = text(referredCustomerId);
  if (!id || isPlaceholderText(id) || isZeroIdentity(id)) return null;
  const wanted = identityKey(id);
  return (Array.isArray(referrals) ? referrals : [])
    .map((record) => normalizeReferral(record))
    .find((record) => record && identityKey(record.referredCustomerId) === wanted) ?? null;
}

// At most one record per referred customer: upserting replaces the
// existing record for that customer, never adds a second one. Inputs
// are never mutated.
export function upsertReferral(referrals, record) {
  const normalised = normalizeReferral(record);
  if (!normalised) return normalizeReferrals(referrals);
  const next = normalizeReferrals(referrals)
    .filter((row) => identityKey(row.referredCustomerId) !== identityKey(normalised.referredCustomerId));
  next.push(normalised);
  return next;
}

export function removeReferral(referrals, referredCustomerId) {
  if (isPlaceholderText(text(referredCustomerId)) || isZeroIdentity(text(referredCustomerId))) return normalizeReferrals(referrals);
  const wanted = identityKey(referredCustomerId ?? '');
  return normalizeReferrals(referrals)
    .filter((row) => identityKey(row.referredCustomerId) !== wanted);
}

// The activation gate, derived fresh every time: a record the operator
// marked not eligible stays not eligible (a manual override, never
// silently cleared); a referred customer in the activated set counts
// as activated; every other record is pending. Nothing here writes a
// bill, a payment, a concession, or a Waada record.
export function deriveReferralStatuses(referrals, activatedCustomerIds) {
  const supplied = activatedCustomerIds instanceof Set || Array.isArray(activatedCustomerIds)
    ? [...activatedCustomerIds]
    : (activatedCustomerIds === null || activatedCustomerIds === undefined ? [] : [activatedCustomerIds]);
  const activated = new Set(supplied
    .filter((id) => !isPlaceholderText(text(id)) && !isZeroIdentity(text(id)))
    .map((id) => identityKey(id ?? '')).filter(Boolean));
  return normalizeReferrals(referrals).map((row) => {
    if (row.status === 'not_eligible') return { ...row };
    return { ...row, status: activated.has(identityKey(row.referredCustomerId)) ? 'activated' : 'pending' };
  });
}

// The referral report: one row per referrer, with their referrals and
// counts. Sorted by activated referrals first, then total referrals,
// then referrer name A–Z; referrals inside a row by date (undated
// last), then referred name A–Z. A customer id with no supplied name
// is shown as its id, never as a guessed name.
export function buildReferralReport(referrals, options = {}) {
  let names = {};
  try { names = options?.names ?? options?.customerNames ?? {}; } catch { names = {}; }
  const byReferrer = new Map();
  for (const row of normalizeReferrals(referrals)) {
    const referrerId = row.referrerCustomerId;
    const groupKey = identityKey(referrerId);
    if (!byReferrer.has(groupKey)) {
      byReferrer.set(groupKey, {
        referrerCustomerId: referrerId,
        referrerName: nameFor(names, referrerId),
        referrals: [],
      });
    }
    byReferrer.get(groupKey).referrals.push({
      referredCustomerId: row.referredCustomerId,
      referredName: nameFor(names, row.referredCustomerId),
      date: row.date,
      note: row.note,
      status: row.status,
    });
  }
  const rows = [...byReferrer.values()].map((group) => {
    const referrals = [...group.referrals].sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.date && !b.date) return -1;
      if (!a.date && b.date) return 1;
      return a.referredName.localeCompare(b.referredName)
        || naturalCompare(a.referredCustomerId, b.referredCustomerId);
    });
    return {
      ...group,
      referrals,
      total: referrals.length,
      activated: referrals.filter((r) => r.status === 'activated').length,
      pending: referrals.filter((r) => r.status === 'pending').length,
      notEligible: referrals.filter((r) => r.status === 'not_eligible').length,
    };
  });
  rows.sort((a, b) => (
    b.activated - a.activated
    || b.total - a.total
    || a.referrerName.localeCompare(b.referrerName)
    || naturalCompare(a.referrerCustomerId, b.referrerCustomerId)
  ));
  return rows;
}

export function referralSummaryText(referrals) {
  const rows = normalizeReferrals(referrals);
  const activated = rows.filter((r) => r.status === 'activated').length;
  const pending = rows.filter((r) => r.status === 'pending').length;
  const notEligible = rows.filter((r) => r.status === 'not_eligible').length;
  const referrers = new Set(rows.map((r) => identityKey(r.referrerCustomerId))).size;
  return `${rows.length} referral${rows.length === 1 ? '' : 's'} · ${activated} activated · ${pending} pending · ${notEligible} not eligible · ${referrers} referrer${referrers === 1 ? '' : 's'}`;
}

function cleanReportGroup(group) {
  // Re-audit 2: a throwing-getter group is read as empty, never a crash.
  let rawReferrals = [];
  try { rawReferrals = Array.isArray(group?.referrals) ? group.referrals : []; } catch { rawReferrals = []; }
  const referrals = rawReferrals
    .filter((r) => r && typeof r === 'object' && !isDroppedRecord(r))
    .map((r) => {
      try {
        const referredId = text(r.referredCustomerId);
        const referredName = text(r.referredName);
        return {
          referredCustomerId: referredId,
          referredName: referredName && !isPlaceholderText(referredName) ? referredName : referredId,
          date: parseDate(r.date),
          status: cleanStatus(r.status),
        };
      } catch { return { referredCustomerId: '', referredName: '', date: null, status: 'pending' }; }
    })
    .filter((r) => r.referredCustomerId && !isPlaceholderText(r.referredCustomerId)
      && !isZeroIdentity(r.referredCustomerId));
  let referrerId = '';
  let referrerName = '';
  try {
    referrerId = text(group?.referrerCustomerId);
    referrerName = text(group?.referrerName);
  } catch { referrerId = ''; referrerName = ''; }
  return {
    referrerCustomerId: referrerId,
    referrerName: referrerName && !isPlaceholderText(referrerName) ? referrerName : referrerId,
    referrals,
    total: referrals.length,
    activated: referrals.filter((r) => r.status === 'activated').length,
  };
}

export function referralReportHtml(report) {
  const rows = (Array.isArray(report) ? report : []).map(cleanReportGroup)
    .filter((group) => group.referrals.length);
  if (!rows.length) return '<p class="empty-state">No referral records yet.</p>';
  return rows.map((group) => `<h4>${escapeHtml(group.referrerName)} — ${group.activated} activated of ${group.total}</h4><table class="data-table"><thead><tr><th>Referred customer</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody>${group.referrals.map((r) => `<tr><td>${escapeHtml(r.referredName)}</td><td>${r.date ? escapeHtml(r.date) : 'Not recorded'}</td><td>${escapeHtml(statusLabel(r.status))}</td><td>${r.status === 'not_eligible' ? '' : `<button type="button" class="secondary-button btn-sm" data-referral-not-eligible="${escapeHtml(r.referredCustomerId)}">Mark not eligible</button>`}</td></tr>`).join('')}</tbody></table>`).join('');
}

export function referralReportCsv(report) {
  const rows = (Array.isArray(report) ? report : []).map(cleanReportGroup);
  const lines = ['referrer_id,referrer_name,referred_id,referred_name,date,status'];
  for (const group of rows) {
    for (const r of group.referrals) {
      lines.push([
        group.referrerCustomerId, group.referrerName,
        r.referredCustomerId, r.referredName,
        r.date ?? '', statusLabel(r.status),
      ].map(csvCell).join(','));
    }
  }
  return lines.join('\n');
}

export function referralReportFilename() {
  return 'referral-report.csv';
}
