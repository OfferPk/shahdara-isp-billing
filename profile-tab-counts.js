/* Plan 519 — profile tab counts. Pure rule only: which figures the
 * four profile tab buttons carry. No DOM, no storage, no dates — the
 * caller (app.js updateProfileTabCounts) renders the result, so the
 * rule is testable without a DOM and can never invent a figure:
 * - billingMonths: distinct months with a recorded bill on this
 *   customer (one bill per month; duplicate month entries count
 *   once). This is the per-customer figure — the design's example
 *   "(24 months)" is the MONTH_LIMIT history window, the same for
 *   every customer, so it would say nothing about this profile.
 * - openComplaints: this customer's register complaints not yet
 *   resolved — status Open or In Progress. "Open" here means what
 *   the SISP-188 upstream-chain check means by it (openUpstreamIssues
 *   in outage-impact.js): a Resolved record never counts. The manual
 *   service-log incidents are NOT in this figure: they carry no
 *   status, only a restoredAt timestamp, and their own 30-day count
 *   is already shown inside the Complaints panel
 *   (#incidentCount30Days). The Customer Info tab carries no count:
 *   the completion counter (Plan 512/513) already lives inside that
 *   panel, and duplicating it on the tab would say nothing new. The
 *   Manual Baqaya tab carries a count of its unpaid entries (Sharafat
 *   79): its panel heading shows the total unpaid amount, but the tab
 *   shows how many entries are unpaid — two entries of PKR 500 read
 *   the same as one of PKR 1,000 in the heading, so only the count
 *   answers "is there anything here?" for the tab.
 */
function foldTabCountDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, ch => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

function cleanTabCountKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return foldTabCountDigits(value.normalize('NFKC'))
    .replace(/[\u0640\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .trim().toLowerCase();
}
const TAB_COUNT_PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil', 'unknown', 'notset', 'notrecorded', 'undefined', 'unassigned', 'نامعلوم']);
function tabCountIdentityKey(value) {
  const clean = cleanTabCountKey(value);
  const key = clean.replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/\d+/g, run => run.replace(/^0+(?=\d)/, ''));
  if (TAB_COUNT_PLACEHOLDERS.has(key) || key === '0') return '';
  // Compound placeholder: every word is placeholder filler, so it
  // owns nothing and dedupes nothing. Real ids keep a real word.
  const tokens = clean.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const filler = new Set(['n', 'a', 'na', 'null', 'none', 'nil', 'not', 'set', 'recorded', 'undefined', 'unassigned', 'unknown', 'نامعلوم']);
  if (tokens.length > 1 && tokens.every(token => filler.has(token))) return '';
  return key;
}

/** A real YYYY-MM month key, or '' — hand-typed Urdu-digit, padded or
 * fullwidth variants fold to the one month; impossible months
 * (2026-13, 0000-01) are not billing months. */
function cleanTabCountMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = foldTabCountDigits(value.normalize('NFKC'))
    .replace(/[\u200B\uFEFF]/g, '').trim();
  // Slash/dot separators, a single-digit month, and a full date all
  // name the same billing month; the stored shape is never rewritten.
  const match = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2})(?:[T ].*)?)?$/.exec(folded);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = match[3] === undefined ? 1 : Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${match[1]}-${String(month).padStart(2, '0')}`;
}

function isTabCountDeadRecord(record) {
  const status = tabCountIdentityKey(record.status);
  if (['void', 'cancelled', 'canceled', 'deleted', 'merged', 'removed', 'trashed'].includes(status)) return true;
  const flag = record.deleted;
  return flag === true || flag === 1 || ['true', 'yes', 'deleted', 'removed', 'trashed'].includes(tabCountIdentityKey(flag));
}

/** Strict whole cents: Urdu-digit and grouped text parses; booleans,
 * objects, hex, fractions and non-finite values never count. */
function cleanTabCountCents(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Number.isInteger(value) ? value : 0;
  }
  if (typeof value !== 'string') return 0;
  const folded = foldTabCountDigits(value.normalize('NFKC')).trim().replace(/,/g, '');
  if (!/^[+-]?\d+$/.test(folded)) return 0;
  const parsed = Number(folded);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function profileTabCounts(customer, complaints, baqayaEntries = []) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return { billingMonths: 0, openComplaints: 0, unpaidBaqaya: 0 };
  const months = new Set();
  let bills;
  try { bills = customer.bills; } catch { bills = null; }
  for (const bill of Array.isArray(bills) ? bills : []) {
    if (!bill || typeof bill !== 'object') continue;
    try {
      if (isTabCountDeadRecord(bill)) continue;
      const month = cleanTabCountMonth(bill.month);
      if (month) months.add(month);
    } catch { continue; }
  }
  let idKey = '';
  try { idKey = tabCountIdentityKey(customer.id); } catch { idKey = ''; }
  let openComplaints = 0;
  const seenComplaints = new Set();
  for (const complaint of Array.isArray(complaints) ? complaints : []) {
    if (!complaint || typeof complaint !== 'object') continue;
    try {
      // A profile with no usable id owns no complaints — never count
      // every other customer's register rows on its tab.
      if (!idKey || tabCountIdentityKey(complaint.customerId) !== idKey) continue;
      if (isTabCountDeadRecord(complaint)) continue;
      // Missing status still counts as open (pinned); an explicitly
      // closed register row never does.
      if (['resolved', 'closed', 'rejected', 'duplicate', 'done', 'completed', 'complete', 'solved', 'fixed', 'withdrawn', 'invalid', 'spam'].includes(tabCountIdentityKey(complaint.status))) continue;
      const complaintKey = tabCountIdentityKey(complaint.id);
      if (complaintKey) {
        if (seenComplaints.has(complaintKey)) continue;
        seenComplaints.add(complaintKey);
      }
    } catch { continue; }
    openComplaints += 1;
  }
  let unpaidBaqaya = 0;
  const seenBaqaya = new Set();
  for (const entry of Array.isArray(baqayaEntries) ? baqayaEntries : []) {
    if (!entry || typeof entry !== 'object') continue;
    try {
      if (cleanTabCountCents(entry.remainingCents) <= 0) continue;
      if (isTabCountDeadRecord(entry)) continue;
      if (['paid', 'settled', 'closed', 'cleared', 'writtenoff', 'completed', 'done'].includes(tabCountIdentityKey(entry.status))) continue;
      // A placeholder/zero owner is an unrecorded owner (counts like a
      // missing one); a real other owner never counts on this tab.
      const ownerKey = tabCountIdentityKey(entry.customerId);
      if (ownerKey && ownerKey !== idKey) continue;
      const entryKey = tabCountIdentityKey(entry.id);
      if (entryKey) {
        if (seenBaqaya.has(entryKey)) continue;
        seenBaqaya.add(entryKey);
      }
    } catch { continue; }
    unpaidBaqaya += 1;
  }
  return { billingMonths: months.size, openComplaints, unpaidBaqaya };
}
