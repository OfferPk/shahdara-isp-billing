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
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .trim().toLowerCase();
}

/** A real YYYY-MM month key, or '' — hand-typed Urdu-digit, padded or
 * fullwidth variants fold to the one month; impossible months
 * (2026-13, 0000-01) are not billing months. */
function cleanTabCountMonth(value) {
  if (typeof value !== 'string') return '';
  const folded = foldTabCountDigits(value.normalize('NFKC'))
    .replace(/[\u200B\uFEFF]/g, '').trim();
  const match = /^(\d{4})-(\d{2})$/.exec(folded);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || month < 1 || month > 12) return '';
  return folded;
}

function isTabCountDeadRecord(record) {
  const status = cleanTabCountKey(record.status);
  if (status === 'void' || status === 'cancelled' || status === 'canceled' || status === 'deleted') return true;
  const flag = record.deleted;
  return flag === true || cleanTabCountKey(flag) === 'true';
}

/** Strict whole cents: Urdu-digit and grouped text parses; booleans,
 * objects, hex, fractions and non-finite values never count. */
function cleanTabCountCents(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Number.isInteger(value) ? value : 0;
  }
  if (typeof value !== 'string') return 0;
  const folded = foldTabCountDigits(value.normalize('NFKC')).trim().replace(/,/g, '');
  if (!/^-?\d+$/.test(folded)) return 0;
  const parsed = Number(folded);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function profileTabCounts(customer, complaints, baqayaEntries = []) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return { billingMonths: 0, openComplaints: 0, unpaidBaqaya: 0 };
  const months = new Set();
  for (const bill of Array.isArray(customer.bills) ? customer.bills : []) {
    if (!bill || typeof bill !== 'object' || isTabCountDeadRecord(bill)) continue;
    const month = cleanTabCountMonth(bill.month);
    if (month) months.add(month);
  }
  const idKey = cleanTabCountKey(customer.id);
  let openComplaints = 0;
  const seenComplaints = new Set();
  for (const complaint of Array.isArray(complaints) ? complaints : []) {
    if (!complaint || typeof complaint !== 'object') continue;
    // A profile with no usable id owns no complaints — never count
    // every other customer's register rows on its tab.
    if (!idKey || cleanTabCountKey(complaint.customerId) !== idKey) continue;
    if (cleanTabCountKey(complaint.status) === 'resolved') continue;
    const complaintKey = cleanTabCountKey(complaint.id);
    if (complaintKey) {
      if (seenComplaints.has(complaintKey)) continue;
      seenComplaints.add(complaintKey);
    }
    openComplaints += 1;
  }
  let unpaidBaqaya = 0;
  const seenBaqaya = new Set();
  for (const entry of Array.isArray(baqayaEntries) ? baqayaEntries : []) {
    if (!entry || typeof entry !== 'object' || cleanTabCountCents(entry.remainingCents) <= 0) continue;
    const entryKey = cleanTabCountKey(entry.id);
    if (entryKey) {
      if (seenBaqaya.has(entryKey)) continue;
      seenBaqaya.add(entryKey);
    }
    unpaidBaqaya += 1;
  }
  return { billingMonths: months.size, openComplaints, unpaidBaqaya };
}
