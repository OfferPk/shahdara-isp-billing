// Plan 263 (Plan 203-350) — Referral outcome log per referrer.
//
// Referrals are tracked, but what happened to each referred customer
// afterwards (joined, stayed, left) is not logged per referrer, so
// the best referrers cannot be recognised. This module adds only
// the missing piece: one outcome entry per referred customer after
// activation — the referrer, the referred customer, the outcome
// (joined, stayed, or left), the date, and a note, plus dated
// follow-up notes.
//
// What this module is NOT, stated plainly:
//   - It is not the referral record itself. The Plan 28 referral
//     record stores who referred whom at onboarding; this module
//     only logs what happened afterwards, and it is neither read
//     nor rewritten here. The caller supplies the referral links,
//     and this module never touches them.
//   - It is not the thank-you draft. The Plan 170 draft prepares
//     one thank-you per referring customer per new customer; it is
//     neither read nor rewritten here. This module logs outcomes
//     only and prepares no draft.
//   - It is not the hamsaya credit engine, and it neither reads
//     nor writes it. An outcome entry carries no credit, discount,
//     or offer field at all, and recording an outcome never grants
//     any credit.
//   - It never changes any referral record, any customer record,
//     any bill, or any payment. Recording an outcome never changes
//     any of those, and this module holds no customer, bill, or
//     payment field beyond the names on the entry itself, so there
//     is nothing here that could rewrite one.
//   - A referrer page shows referred customers with their latest
//     outcome, and counts that sum to the referrals recorded: the
//     caller supplies the referred customers for a referrer, and
//     the joined, stayed, left, and no-outcome counts always add
//     up to that supplied list.
//   - An outcome entry is never edited, only annotated. There is
//     no edit function: only record, annotate, and remove. A dated
//     follow-up never rewrites the referrer, the referred
//     customer, the outcome, the date, or the note.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - A record with no id, no referrer, no referred customer, no
//     clear outcome, or no strict date is refused outright. The
//     outcome must be joined, stayed, or left. Unknown fields are
//     dropped, so a record can never grow a credit, bill, or
//     payment field.
//   - A duplicate id is never rewritten, and a second entry for
//     the same referred customer on the same date is refused, so
//     the latest outcome for a referred customer is always the
//     entry with the latest date.


export const REFERRAL_OUTCOMES = Object.freeze([
  Object.freeze({ id: 'joined', label: 'Joined' }),
  Object.freeze({ id: 'stayed', label: 'Stayed' }),
  Object.freeze({ id: 'left', label: 'Left' }),
]);

export const REFERRAL_OUTCOME_IDS = Object.freeze(
  REFERRAL_OUTCOMES.map((outcome) => outcome.id),
);


// Add Customer referral/warranty JS batch (2026-12-18): shared intake
// hardening. Urdu/Arabic digits fold to ASCII, invisible bidi/ZW
// controls are stripped, whitespace/newline forges collapse, and
// identity compares ignore case, separators and leading zeros so
// "C-01", "c 1" and the Urdu-digit spelling are one customer.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}


// Slot4 re-audit 2026-12-21: placeholder spellings (N/A, unknown,
// not-set, tatweel/punctuation variants) and zero ids are not real
// records; fullwidth text folds to ASCII for checks; canonical id
// keys compare 09/9 spellings without ever rewriting a stored id.
function foldFullwidth(value) {
  return String(value).replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
}
function placeholderKey(value) {
  return foldFullwidth(String(value)).toLowerCase().replace(/\u0640/g, '').replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
}
function isPlaceholder(value) {
  const key = placeholderKey(value);
  return key === '' || ['na', 'unknown', 'notset', 'none', 'null', 'tbd', 'نامعلوم'].includes(key);
}
function isZeroId(value) {
  return /^0+$/.test(foldDigits(String(value)).trim());
}
function canonicalIdKey(value) {
  return foldDigits(foldFullwidth(String(value))).toLowerCase().replace(/\u0640/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}
function unusedFlexibleDate(value) {
  const raw = foldDigits(foldFullwidth(String(value))).trim();
  let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(raw);
  let year; let month; let day;
  if (m) { [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]; }
  else if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(raw))) {
    [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else return '';
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > limit) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

function cleanText(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return foldFullwidth(value)
    .replace(INVISIBLE_RE, '')
    .replace(/\u0640/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function identityKey(value) {
  return foldDigits(cleanText(value))
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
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
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(str);
  if (match) {
    if (match[4] !== undefined
      && (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] ?? 0) > 59)) return null;
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,4})[\/.](\d{1,2})[\/.](\d{1,4})$/.exec(str))) {
    if (match[1].length === 4) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else if (match[3].length === 4) [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    else return null;
  } else if ((match = /^(\d{1,2})[\s-]+([A-Za-z\u0600-\u06FF]+)[\s,-]+(\d{4})$/.exec(str))) {
    month = MONTH_NAMES[match[2].toLowerCase()];
    if (!month) return null;
    [day, year] = [Number(match[1]), Number(match[3])];
  } else if ((match = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(str))) {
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
  if (!record || typeof record !== 'object') return false;
  const flag = (v) => v === true || (typeof v === 'string' && /^(true|yes|1)$/i.test(v.trim()));
  if ([record.archived, record.deleted, record.cancelled, record.canceled,
    record.optOut, record.optedOut, record.opt_out].some(flag)) return true;
  return ['archived', 'cancelled', 'canceled', 'deleted', 'optedout', 'optout', 'void']
    .includes(identityKey(record.status ?? record.state ?? ''));
}

function csvFormulaGuard(str) {
  return /^[=+\-@|%]/.test(str) ? `'${str}` : str;
}

function text(value) {
  return cleanText(value);
}

export function validReferralOutcomeDate(value) {
  return parseDate(value) !== null;
}

function cleanOutcome(raw) {
  const key = identityKey(raw ?? '');
  if (['joined', 'join', 'شامل', 'شاملہوا'].includes(key)) return 'joined';
  if (['stayed', 'stay', 'رہا', 'موجود'].includes(key)) return 'stayed';
  if (['left', 'leave', 'چھوڑگیا', 'چلاگیا'].includes(key)) return 'left';
  return null;
}

function cleanFollowup(raw) {
  if (!raw || typeof raw !== 'object' || isDroppedRecord(raw)) return null;
  const date = parseDate(raw.date);
  const note = text(raw.note);
  if (!date || !note || isPlaceholder(note)) return null;
  return { date, note };
}

function cleanFollowups(rawList) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(rawList) ? rawList : []) {
    const followup = cleanFollowup(raw);
    if (!followup) continue;
    const key = `${followup.date}|${identityKey(followup.note)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(followup);
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1
    : identityKey(a.note) < identityKey(b.note) ? -1 : 1));
}

function normalizeEntry(raw) {
  try { return normalizeEntryInner(raw); } catch { return null; }
}
function normalizeEntryInner(raw) {
  if (!raw || typeof raw !== 'object' || isDroppedRecord(raw)) return null;
  const id = text(raw.id);
  const referrer = text(raw.referrer);
  const referredCustomer = text(raw.referredCustomer);
  const date = parseDate(raw.date);
  if (!id || isZeroId(id) || isPlaceholder(id) || isPlaceholder(referrer)
    || isPlaceholder(referredCustomer) || !referrer || !referredCustomer) return null;
  if (identityKey(referrer) === identityKey(referredCustomer)) return null;
  if (!date) return null;
  const outcome = cleanOutcome(raw.outcome);
  if (!outcome) return null;
  const rawNote = text(raw.note);
  const note = isPlaceholder(rawNote) ? '' : rawNote;
  const followups = cleanFollowups(raw.followups);
  return { id, referrer, referredCustomer, outcome, date, note, followups };
}

export function normalizeReferralOutcomeList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomerDates = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (seenIds.has(identityKey(entry.id))) continue;
    const key = `${identityKey(entry.referredCustomer)}|${entry.date}`;
    if (seenCustomerDates.has(key)) continue;
    seenIds.add(identityKey(entry.id));
    seenCustomerDates.add(key);
    out.push(entry);
  }
  return out;
}

export function recordReferralOutcome(list, raw) {
  const clean = normalizeReferralOutcomeList(list);
  const entry = normalizeEntry(raw);
  if (!entry) return clean;
  if (clean.some((item) => identityKey(item.id) === identityKey(entry.id))) return clean;
  if (clean.some((item) => identityKey(item.referredCustomer) === identityKey(entry.referredCustomer) && item.date === entry.date)) return clean;
  return [...clean, entry];
}

export function removeReferralOutcome(list, id) {
  const clean = normalizeReferralOutcomeList(list);
  const wanted = identityKey(id ?? '');
  if (!wanted) return clean;
  return clean.filter((item) => identityKey(item.id) !== wanted);
}

export function findReferralOutcome(list, id) {
  const clean = normalizeReferralOutcomeList(list);
  const wanted = identityKey(id ?? '');
  if (!wanted) return null;
  return clean.find((item) => identityKey(item.id) === wanted) || null;
}

export function addReferralOutcomeNote(list, id, date, note) {
  const clean = normalizeReferralOutcomeList(list);
  const wanted = identityKey(id ?? '');
  const followup = cleanFollowup({ date, note });
  if (!wanted || !followup) return clean;
  let changed = false;
  const out = clean.map((item) => {
    if (identityKey(item.id) !== wanted) return item;
    if (item.followups.some((f) => f.date === followup.date
      && identityKey(f.note) === identityKey(followup.note))) return item;
    changed = true;
    return { ...item, followups: cleanFollowups([...item.followups, followup]) };
  });
  return changed ? out : clean;
}

function compareEntries(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (identityKey(a.referrer) !== identityKey(b.referrer)) return identityKey(a.referrer) < identityKey(b.referrer) ? -1 : 1;
  if (identityKey(a.referredCustomer) !== identityKey(b.referredCustomer)) return identityKey(a.referredCustomer) < identityKey(b.referredCustomer) ? -1 : 1;
  return naturalCompare(a.id, b.id);
}

export function referralOutcomeSorted(list) {
  return normalizeReferralOutcomeList(list).sort(compareEntries);
}

export function latestReferralOutcome(list, referredCustomer) {
  const wanted = identityKey(referredCustomer ?? '');
  if (!wanted) return null;
  const matches = referralOutcomeSorted(list).filter(
    (item) => identityKey(item.referredCustomer) === wanted,
  );
  return matches.length ? matches[matches.length - 1] : null;
}

export function referralOutcomesForReferrer(list, referrer) {
  const wanted = identityKey(referrer ?? '');
  if (!wanted) return [];
  const clean = normalizeReferralOutcomeList(list);
  const seen = new Set();
  const customers = [];
  for (const item of clean) {
    if (identityKey(item.referrer) !== wanted) continue;
    const key = identityKey(item.referredCustomer);
    if (seen.has(key)) continue;
    seen.add(key);
    customers.push(item.referredCustomer);
  }
  customers.sort((a, b) => (identityKey(a) < identityKey(b) ? -1 : identityKey(a) > identityKey(b) ? 1 : naturalCompare(a, b)));
  const own = clean.filter((item) => identityKey(item.referrer) === wanted);
  return customers.map((customer) => {
    const latest = latestReferralOutcome(own, customer);
    return {
      referredCustomer: customer,
      outcome: latest.outcome,
      date: latest.date,
      note: latest.note,
      id: latest.id,
    };
  });
}

export function referralOutcomeCounts(list, referrer, referredCustomers) {
  const wanted = identityKey(referrer ?? '');
  const counts = { joined: 0, stayed: 0, left: 0, noOutcome: 0, total: 0 };
  if (!wanted || !Array.isArray(referredCustomers)) return counts;
  const seen = new Set();
  const customers = [];
  for (const raw of referredCustomers) {
    const name = text(raw);
    if (!name || isPlaceholder(name)) continue;
    const key = identityKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    customers.push(name);
  }
  counts.total = customers.length;
  for (const customer of customers) {
    const latest = latestReferralOutcome(list, customer);
    if (!latest || identityKey(latest.referrer) !== wanted) {
      counts.noOutcome += 1;
    } else {
      counts[latest.outcome] += 1;
    }
  }
  return counts;
}

export function referralOutcomeReferrers(list) {
  const seen = new Set();
  const out = [];
  for (const item of referralOutcomeSorted(list)) {
    const key = identityKey(item.referrer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.referrer);
  }
  return out;
}

export function referralOutcomeSummaryText(list) {
  const clean = normalizeReferralOutcomeList(list);
  if (!clean.length) return 'No referral outcomes recorded.';
  const joined = clean.filter((item) => item.outcome === 'joined').length;
  const stayed = clean.filter((item) => item.outcome === 'stayed').length;
  const left = clean.filter((item) => item.outcome === 'left').length;
  return `${clean.length} referral outcome${clean.length === 1 ? '' : 's'}: ${joined} joined, ${stayed} stayed, ${left} left.`;
}

export function referralOutcomeText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return 'No referral outcome recorded.';
  const note = clean.note ? ` Note: ${clean.note.replace(/\.+$/, '')}.` : '';
  const notes = clean.followups.length
    ? ` Follow-ups: ${clean.followups.map((f) => `${f.date}: ${f.note}`).join('; ')}`
    : '';
  return `${clean.referredCustomer} referred by ${clean.referrer} — ${clean.outcome} on ${clean.date}.${note}${notes}`;
}

function escapeHtml(value) {
  return cleanText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function referralOutcomeHtml(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '<p>No referral outcome recorded.</p>';
  return `<p>${escapeHtml(referralOutcomeText(clean))}</p>`;
}

export function referralOutcomeAllHtml(list) {
  const sorted = referralOutcomeSorted(list);
  if (!sorted.length) return '<p>No referral outcomes recorded.</p>';
  return `<ul>${sorted.map((entry) => `<li>${escapeHtml(referralOutcomeText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  return `"${csvFormulaGuard(cleanText(value)).replace(/"/g, '""')}"`;
}

export function referralOutcomeCsv(list) {
  const sorted = referralOutcomeSorted(list);
  const header = ['id', 'referrer', 'referred customer', 'outcome', 'date', 'note', 'follow-ups'];
  const rows = sorted.map((item) => [
    item.id,
    item.referrer,
    item.referredCustomer,
    item.outcome,
    item.date,
    item.note,
    item.followups.map((f) => `${f.date}: ${f.note}`).join('; '),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function referralOutcomeFilename() {
  return 'referral-outcomes.csv';
}
