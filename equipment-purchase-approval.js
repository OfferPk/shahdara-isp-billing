// Plan 304 (Plan 203-350) — Equipment purchase approval note.
//
// Equipment is bought on a verbal yes, so later nobody can say
// who approved the spend, what it was for, or whether it was
// within the plan. This module adds only the missing piece: one
// purchase approval note per purchase — the item, the reason, the
// amount in whole rupees, the approver, the date, and the status
// in plain words — so approvals are listed for review with the
// approved total visible.
//
// What this module is NOT, stated plainly:
//   - It is not the stock register (Plan 51). That register is
//     the record of record for shop stock; it is neither read
//     nor rewritten here. An approval names an item in plain
//     words and never moves stock.
//   - It is not the spare-parts reorder flow (Plan 136). That
//     flow is the record of record for reordering parts; it is
//     neither read nor rewritten here. An approval never orders
//     anything by itself.
//   - It is not the replacement reserve tracker (Plan 197).
//     That tracker is the record of record for equipment
//     ageing and reserves; it is neither read nor rewritten
//     here. An approval never changes a reserve note.
//   - It is not a bill, payment, or stock change. Recording
//     an approval never changes any bill, payment, or stock
//     record by itself, and the purchase itself goes through
//     its own existing flow.
//   - It is not a live record. An approval note, once written,
//     is never silently edited: there is no edit function, only
//     record, find, and remove, so a wrong note is removed and
//     recorded again.
//   - It is not a purchase or a payment. A note records that a
//     purchase was approved; it never buys anything, never pays
//     anyone, and never sends anything.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     note, and the module never reads storage, the clock, or
//     the network, and never mutates an input.
//   - An approval with no id, no item, no reason, no
//     whole-rupee amount of at least one rupee, no approver,
//     or no strict date is refused outright. Unknown fields
//     are dropped, so an approval can never grow a bill,
//     payment, or stock field.
//   - A duplicate id is never rewritten: the first approval
//     stays.
//   - The status folds from plain spellings; a missing or
//     unclear status reads as pending, because an approval
//     nobody has decided yet is still only pending.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function text(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function asciiDigits(value) {
  return value
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

function idValue(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : '';
  return text(value);
}

function idKey(value) {
  const id = idValue(value);
  if (id === '') return '';
  const key = asciiDigits(String(id)).toLowerCase();
  return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, '') : key;
}

function isPlaceholder(value) {
  const word = foldKey(value).replace(/[.\s]+$/, '');
  return ['n/a', 'na', 'unknown', 'tbd', 'none', 'nil', '-', '--', 'not known', 'not applicable'].includes(word);
}

function foldKey(value) {
  return asciiDigits(text(value)).replace(/\u200c/g, '').toLowerCase();
}

function lower(value) {
  return foldKey(value);
}

function compareNatural(a, b) {
  const left = String(a).split(/(\d+)/);
  const right = String(b).split(/(\d+)/);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const x = left[i] ?? '';
    const y = right[i] ?? '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y) || x.length - y.length;
    return x < y ? -1 : 1;
  }
  return 0;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or false. */
export function validPurchaseApprovalDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asciiDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > limit) return false;
  return true;
}

/** Whole rupees: an integer number, or a digit string, or null. */
function wholeRupees(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const plain = asciiDigits(text(value));
  const grouped = /^\d{1,3}(,\d{3})+$/.test(plain) || /^\d{1,2}(,\d{2})+,\d{3}$/.test(plain);
  if (!/^\d+$/.test(plain) && !grouped) return null;
  const amount = Number(plain.replace(/,/g, ''));
  return Number.isSafeInteger(amount) ? amount : null;
}

/**
 * Status folds from plain spellings. A missing or unclear
 * status reads as pending, because an approval nobody has
 * decided yet is still only pending.
 */
export function foldPurchaseApprovalStatus(value) {
  const raw = typeof value === 'number' && Number.isInteger(value) ? String(value) : text(value);
  const word = asciiDigits(raw).toLowerCase().replace(/[\s_-]+/g, ' ').trim().replace(/\s*[.!?,;:]+$/, '').trim();
  if (['cancelled', 'canceled', 'cancel', 'archived', 'archive', 'void', 'voided', 'withdrawn'].includes(word)) return 'cancelled';
  if (['approved', 'approve', 'accepted', 'sanctioned', 'agreed', '1'].includes(word)) return 'approved';
  if (['declined', 'decline', 'rejected', 'reject', 'refused', 'denied', 'not approved', '2'].includes(word)) return 'declined';
  if (['requested', 'request', 'asked', 'proposed', 'submitted', '3'].includes(word)) return 'requested';
  if (['pending', 'waiting', 'awaiting', 'undecided', 'open', '4'].includes(word)) return 'pending';
  return 'pending';
}

/**
 * One equipment purchase approval note, or null when
 * half-formed. An approval needs an id, an item, a reason, a
 * whole-rupee amount of at least one rupee, an approver, and a
 * strict date. The status folds from plain spellings and reads
 * as pending when missing or unclear. Unknown fields are
 * dropped; the input is never mutated.
 */
export function normalizePurchaseApproval(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = idValue(raw.id);
  const item = text(raw.item);
  const reason = text(raw.reason);
  const amount = wholeRupees(raw.amount);
  const approver = text(raw.approver);
  const date = asciiDigits(text(raw.date));
  const status = foldPurchaseApprovalStatus(raw.status);
  if (status === 'cancelled') return null;
  if (id === '' || isPlaceholder(id)) return null;
  if (!item || isPlaceholder(item)) return null;
  if (!reason || isPlaceholder(reason)) return null;
  if (amount === null || amount < 1) return null;
  if (!approver || isPlaceholder(approver)) return null;
  if (!validPurchaseApprovalDay(date)) return null;
  return {
    id,
    item,
    reason,
    amount,
    approver,
    date,
    status,
  };
}

/** Normalised approvals only. A duplicate id is never rewritten: the first approval stays. */
export function normalizePurchaseApprovalList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of list) {
    const approval = normalizePurchaseApproval(raw);
    if (!approval) continue;
    if (seenIds.has(idKey(approval.id))) continue;
    seenIds.add(idKey(approval.id));
    out.push(approval);
  }
  return out;
}

export function findPurchaseApproval(list, id) {
  const clean = normalizePurchaseApprovalList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((approval) => idKey(approval.id) === wanted) ?? null;
}

/**
 * Record a purchase approval. Refused when half-formed or when
 * its id is already recorded — the first approval for an id
 * always stays.
 */
export function recordPurchaseApproval(list, raw) {
  const clean = normalizePurchaseApprovalList(list);
  const approval = normalizePurchaseApproval(raw);
  if (!approval) return clean;
  if (clean.some((item) => idKey(item.id) === idKey(approval.id))) return clean;
  return [...clean, approval];
}

export function removePurchaseApproval(list, id) {
  const clean = normalizePurchaseApprovalList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((approval) => idKey(approval.id) !== wanted);
}

/** Approvals by date, then item A-Z, then id, so the same list always reads the same way. */
export function purchaseApprovalsSorted(list) {
  const clean = normalizePurchaseApprovalList(list);
  return [...clean].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const byItem = compareNatural(lower(a.item), lower(b.item));
    if (byItem !== 0) return byItem;
    return compareNatural(String(a.id), String(b.id));
  });
}

/** Approvals for one item, in date order; the match is case-insensitive. */
export function purchaseApprovalsForItem(list, item) {
  const wanted = lower(item);
  if (!wanted) return [];
  return purchaseApprovalsSorted(list).filter((approval) => lower(approval.item) === wanted);
}

/** Items with an approval, first spelling kept, A-Z. */
export function purchaseApprovalItems(list) {
  const clean = normalizePurchaseApprovalList(list);
  const seen = new Map();
  for (const approval of clean) {
    const key = lower(approval.item);
    if (!seen.has(key)) seen.set(key, approval.item);
  }
  return [...seen.values()].sort((a, b) => compareNatural(lower(a), lower(b)));
}

/** Approvals decided by one approver, in date order; the match is case-insensitive. */
export function purchaseApprovalsForApprover(list, approver) {
  const wanted = lower(approver);
  if (!wanted) return [];
  return purchaseApprovalsSorted(list).filter((approval) => lower(approval.approver) === wanted);
}

/** Approvers with an approval, first spelling kept, A-Z. */
export function purchaseApprovalApprovers(list) {
  const clean = normalizePurchaseApprovalList(list);
  const seen = new Map();
  for (const approval of clean) {
    const key = lower(approval.approver);
    if (!seen.has(key)) seen.set(key, approval.approver);
  }
  return [...seen.values()].sort((a, b) => compareNatural(lower(a), lower(b)));
}

/** Total rupees approved across the list, by integer arithmetic only; only approved approvals count. */
export function purchaseApprovalTotalApproved(list) {
  return normalizePurchaseApprovalList(list).reduce(
    (sum, approval) => sum + (approval.status === 'approved' ? approval.amount : 0),
    0,
  );
}

/** Total rupees requested across the list, by integer arithmetic only. */
export function purchaseApprovalTotalAmount(list) {
  return normalizePurchaseApprovalList(list).reduce((sum, approval) => sum + approval.amount, 0);
}

export function purchaseApprovalSummaryText(list) {
  const clean = normalizePurchaseApprovalList(list);
  if (clean.length === 0) return 'No purchase approvals recorded.';
  const word = clean.length === 1 ? 'approval' : 'approvals';
  const sorted = purchaseApprovalsSorted(clean);
  const latest = sorted[sorted.length - 1];
  const approvedCount = clean.filter((approval) => approval.status === 'approved').length;
  return `${clean.length} purchase ${word} recorded, ${approvedCount} approved. Total requested Rs ${purchaseApprovalTotalAmount(clean)}, total approved Rs ${purchaseApprovalTotalApproved(clean)}. Latest: ${latest.item}, ${latest.date}, ${latest.status}.`;
}

/** Plain-words text for one approval: item, reason, amount, approver, date, and status. */
export function purchaseApprovalEntryText(approval) {
  const clean = normalizePurchaseApproval(approval);
  if (!clean) return 'No purchase approval recorded.';
  return `${clean.date} — ${clean.item}: ${clean.reason}. Amount: Rs ${clean.amount}. Approver: ${clean.approver}. Status: ${clean.status}.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function purchaseApprovalEntryHtml(approval) {
  const clean = normalizePurchaseApproval(approval);
  if (!clean) return '<p>No purchase approval recorded.</p>';
  return `<p>${escapeHtml(purchaseApprovalEntryText(clean))}</p>`;
}

export function purchaseApprovalAllHtml(list) {
  const rows = purchaseApprovalsSorted(list);
  if (!rows.length) return '<p>No purchase approvals recorded.</p>';
  return `<ul>${rows.map((approval) => `<li>${escapeHtml(purchaseApprovalEntryText(approval))}</li>`).join('')}</ul>`;
}

export function purchaseApprovalsForItemHtml(list, item) {
  const rows = purchaseApprovalsForItem(list, item);
  if (!rows.length) return '<p>No purchase approvals recorded for this item.</p>';
  return `<ul>${rows.map((approval) => `<li>${escapeHtml(purchaseApprovalEntryText(approval))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '').replace(/\r/g, ' ');
  if (/^\s*[=+\-@\t]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function purchaseApprovalCsv(list) {
  const rows = purchaseApprovalsSorted(list);
  const lines = ['"id","item","reason","amount (Rs)","approver","date","status"'];
  for (const approval of rows) {
    lines.push([
      csvCell(approval.id),
      csvCell(approval.item),
      csvCell(approval.reason),
      csvCell(approval.amount),
      csvCell(approval.approver),
      csvCell(approval.date),
      csvCell(approval.status),
    ].join(','));
  }
  return lines.join('\n');
}

export function purchaseApprovalFilename() {
  return 'equipment-purchase-approvals.csv';
}
