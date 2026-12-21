// Plan 62 (Plan 1-100) — Disputed amount shown separately, undisputed
// balance still due.
//
// While a bill is disputed, the whole bill looks overdue, so the
// customer stops paying even the part nobody disputes and the chase
// becomes unfair. This module is the presentation split only: for
// one bill it shows total, disputed amount, and undisputed balance
// separately, and it builds the reminder draft the ladder sends
// while a case is open — a draft that chases only the undisputed
// portion and says plainly that a dispute is open.
//
// The fences, stated plainly:
//   - Presentation and reminder handling only. No amount is
//     rewritten, no bill, payment, or Waada record is touched, and
//     the bill-extension rule (Plan 38) is untouched — this module
//     holds no bill total to rewrite, only the split it computed
//     from caller-supplied figures.
//   - Only an OPEN Plan 61 case counts (open, investigating,
//     escalated to owner). A resolved case is history: it is
//     excluded here, so closing a case restores the ordinary
//     full-balance view with no code path to remember.
//   - Any correction or concession still goes through its existing
//     path (Plan K), never through this split or its draft.
//   - Amounts are summed in integer cents, so no float drift.
//     Inputs are never mutated, and the module never reads storage,
//     the clock, or the network. It is import-free by design, like
//     the other pure modules: the caller supplies every bill and
//     every case, already in Plan 61's shape.
//
// Matching a case to a bill: same customer, and the same bill —
// matched by bill id when the caller supplies one, otherwise by
// bill month. A case for another customer or another bill never
// contributes, and a case with no usable amount is counted, never
// zero-filled into a total.
//
// When the disputed amount exceeds the bill total, the undisputed
// balance is 0 — never negative — and the excess is reported
// separately, so the figures still reconcile in plain words:
// total + excess = disputed + undisputed.

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

const PLACEHOLDERS = new Set(['-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', '.', 'nil', '?', 'not recorded', 'not available', 'not set', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholderText(value) {
  const raw = foldDigits(String(value ?? '')).toLowerCase().trim();
  if (PLACEHOLDERS.has(raw)) return true;
  const cleaned = raw.replace(/\u0640/g, '').replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ').trim();
  return PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'));
}

// Fix 2: numeric ids from storage match their string form.
function idText(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  const cleaned = text(value)
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return isPlaceholderText(cleaned) ? '' : cleaned;
}

function idKey(value) {
  return foldDigits(idText(value)).toLowerCase().replace(/\u0640/g, '').replace(/\.+$/, '').trim();
}

// A placeholder in the first field must not hide a real fallback.
function pickId(raw, keys) {
  for (const key of keys) { const v = idText(raw?.[key]); if (v) return v; }
  return '';
}
function pickClean(raw, keys) {
  for (const key of keys) { const v = cleanText(raw?.[key]); if (v) return v; }
  return '';
}

function flagOn(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', '1', 'on', 'haan', 'ہاں', 'جی ہاں'].includes(text(value).toLowerCase().replace(/[.!,]+$/, '')));
}

function isGone(raw) {
  if (flagOn(raw.deleted) || flagOn(raw.archived) || flagOn(raw.cancelled)
    || flagOn(raw.canceled) || flagOn(raw.voided) || flagOn(raw.isDeleted)
    || flagOn(raw.trashed) || flagOn(raw.optOut) || flagOn(raw.optedOut)) return true;
  for (const key of ['status', 'state']) {
    if (text(raw[key]) === 'حذف') return true;
    const status = text(raw[key]).toLowerCase().replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (['deleted', 'archived', 'cancelled', 'canceled', 'voided', 'trashed', 'opt out', 'optout'].includes(status)) return true;
  }
  return false;
}

function naturalCompare(a, b) {
  const ax = foldDigits(String(a ?? '')).toLowerCase().match(/\d+|\D+/g) || [];
  const bx = foldDigits(String(b ?? '')).toLowerCase().match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(ax.length, bx.length); i += 1) {
    if (ax[i] === bx[i]) continue;
    if (/^\d+$/.test(ax[i]) && /^\d+$/.test(bx[i])) return Number(ax[i]) - Number(bx[i]);
    return ax[i] < bx[i] ? -1 : 1;
  }
  return ax.length - bx.length;
}

// Fix 6: names in a draft carry no newline/control/bidi spoofing.
function cleanText(value) {
  const cleaned = text(value)
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return isPlaceholderText(cleaned) ? '' : cleaned;
}

function billMonthText(value) {
  // Dot/slash months and a full date are the same bill month.
  const raw = foldDigits(text(value));
  const match = /^(\d{4})[-/.](0[1-9]|1[0-2])(?:[-/.]\d{2})?$/.exec(raw);
  return match && Number(match[1]) >= 1 ? `${match[1]}-${match[2]}` : '';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvCell(value) {
  let cell = String(value ?? '');
  // Fix 7: spreadsheet formula injection from a stored name.
  if (typeof value === 'string' && /^\s*[=+\-@|%\t\r]/.test(cell)) cell = `'${cell.trimStart()}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

// A usable money amount in integer cents, or null. Booleans, null,
// blank, non-finite, and non-positive values are not amounts — a
// missing amount is never silently read as zero.
function toCents(amount) {
  // Fix 1: strict decimal money only — no hex/scientific/array/boolean
  // coercion, nothing that rounds to zero cents, no unsafe cents.
  let num = null;
  if (typeof amount === 'number' && Number.isFinite(amount)) num = amount;
  else if (typeof amount === 'string') {
    const folded = foldDigits(amount.trim()).replace(/\u066b/g, '.').replace(/\u2212/g, '-')
      .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '')
      .replace(/[,\u066c\s]/g, '');
    if (/^\+?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(folded)) num = Number(folded);
  }
  if (num === null || num <= 0) return null;
  const cents = Math.round(num * 100);
  if (Math.abs(num * 100 - cents) > 1e-6) return null;
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

function fromCents(cents) {
  return cents / 100;
}

export function formatDisputedAmount(value) {
  // Fix 1 (cont.): same strict money guard for display.
  if (value === 0 || value === '0') return 'Rs. 0';
  const cents = toCents(value);
  return cents === null ? 'Rs. 0' : `Rs. ${cents / 100}`;
}

// The Plan 61 open statuses, restated here so this module stays
// import-free: resolved cases are history, never a live dispute.
export const DISPUTED_BALANCE_OPEN_STATUSES = ['open', 'investigating', 'escalated'];

export const DISPUTED_REMINDER_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

// Normalise one caller-supplied case to the fields this module
// needs, or null when it carries nothing usable. A case with a
// disputed amount that cannot be read as money is kept with a null
// amount and counted by the caller-visible count, never summed.
function normalizeCase(raw) {
  try {
  if (!raw || typeof raw !== 'object' || isGone(raw)) return null;
  const customerId = pickId(raw, ['customerId', 'customer']);
  const billId = pickId(raw, ['billId', 'bill']);
  const billMonth = billMonthText(raw.billMonth) || billMonthText(raw.month);
  if (!customerId) return null;
  // Fix 3: 'escalated to owner' is the open status the header promises.
  // Both fields are read: resolved in either closes the case, and an
  // open state behind a blank status still counts as open.
  const canonStatus = (v) => {
    const r = text(v).toLowerCase().replace(/[\s._-]+/g, '_').replace(/^_+|_+$/g, '');
    return r === 'escalated_to_owner' ? 'escalated'
      : ['under_investigation', 'under_review', 'in_review', 'investigating'].includes(r) ? 'investigating' : r;
  };
  const statusA = canonStatus(raw.status);
  const statusB = canonStatus(raw.state);
  const status = ['resolved', 'closed'].includes(statusA) || ['resolved', 'closed'].includes(statusB)
    ? 'resolved'
    : DISPUTED_BALANCE_OPEN_STATUSES.includes(statusA) ? statusA
      : DISPUTED_BALANCE_OPEN_STATUSES.includes(statusB) ? statusB : statusA || statusB;
  let centsRaw; let amountRaw;
  try { centsRaw = raw.disputedAmountCents; } catch { centsRaw = undefined; }
  try {
    amountRaw = raw.disputedAmount;
    // A placeholder amount must not hide a real fallback amount.
    if (toCents(amountRaw) === null && typeof amountRaw === 'string' && isPlaceholderText(amountRaw)) amountRaw = raw.amount;
    else if (amountRaw === undefined || amountRaw === null) amountRaw = raw.amount;
  } catch { amountRaw = undefined; }
  const amountCents = centsRaw !== undefined && centsRaw !== null
    ? ((typeof centsRaw === 'number' && Number.isSafeInteger(centsRaw) && centsRaw > 0)
      || (typeof centsRaw === 'string' && /^\d+$/.test(foldDigits(centsRaw.trim()).replace(/[,\u066c\s]/g, ''))
        && Number.isSafeInteger(Number(foldDigits(centsRaw.trim()).replace(/[,\u066c\s]/g, '')))
        && Number(foldDigits(centsRaw.trim()).replace(/[,\u066c\s]/g, '')) > 0)
      ? Number(typeof centsRaw === 'string' ? foldDigits(centsRaw.trim()).replace(/[,\u066c\s]/g, '') : centsRaw) : null)
    : toCents(amountRaw);
  return {
    id: idText(raw.id),
    customerId,
    customerName: pickClean(raw, ['customerName', 'name']),
    billId,
    billMonth,
    status,
    disputedAmountCents: amountCents,
    disputedAmount: amountCents === null ? null : fromCents(amountCents),
  };
  } catch {
    return null;
  }
}

function normalizeCaseList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  for (const raw of list) {
    const item = normalizeCase(raw);
    if (!item) continue;
    // Fix 4: a duplicated stored case row counts once, never twice.
    if (item.id) {
      if (seenIds.has(idKey(item.id))) continue;
      seenIds.add(idKey(item.id));
    }
    out.push(item);
  }
  return out;
}

function isOpenCase(entry) {
  return DISPUTED_BALANCE_OPEN_STATUSES.includes(entry.status);
}

// Open cases for one bill: same customer, same bill (by id when
// the caller supplies one, otherwise by month). Resolved cases
// never match, so a closed case restores the full-balance view.
export function openCasesForBill(cases, options = {}) {
  let customerId; let billId; let billMonth;
  try {
    ({ customerId, billId, billMonth } = options || {});
    if (!idText(customerId)) customerId = options?.customer;
    if (!idText(billId)) billId = options?.bill;
    if (!billMonthText(billMonth)) billMonth = options?.month;
  } catch {
    return [];
  }
  const customer = idText(customerId);
  const id = idText(billId);
  const month = billMonthText(billMonth);
  if (!customer || (!id && !month)) return [];
  return normalizeCaseList(cases).filter((entry) => {
    if (!isOpenCase(entry)) return false;
    if (idKey(entry.customerId) !== idKey(customer)) return false;
    // Fix 5: a month-only case still matches its bill when the caller
    // also supplies the bill id; a different bill id never matches.
    if (id && entry.billId) return idKey(entry.billId) === idKey(id);
    return month !== '' && entry.billMonth === month;
  });
}

// The split for one bill. Returns null when the bill total is not
// a usable amount — a split is never shown for a figure that was
// never recorded. Disputed sums only the open cases' usable
// amounts; unusable amounts are counted in unusableCaseCount and
// never zero-filled.
export function splitBillBalance(input = {}) {
  let total; let cases; let customerId; let billId; let billMonth;
  try {
    ({ total, cases, customerId, billId, billMonth } = input || {});
    if (toCents(total) === null) total = [input?.balanceDue, input?.amount].find((v) => toCents(v) !== null) ?? total;
    if (!idText(customerId)) customerId = input?.customer;
    if (!idText(billId)) billId = input?.bill;
    if (!billMonthText(billMonth)) billMonth = input?.month;
  } catch {
    return null;
  }
  const totalCents = toCents(total);
  if (totalCents === null) return null;
  const open = openCasesForBill(cases, { customerId, billId, billMonth });
  let disputedCents = 0;
  let unusableCaseCount = 0;
  const caseIds = [];
  for (const entry of open) {
    if (entry.id) caseIds.push(entry.id);
    if (entry.disputedAmountCents === null) unusableCaseCount += 1;
    else disputedCents += entry.disputedAmountCents;
  }
  const undisputedCents = Math.max(totalCents - disputedCents, 0);
  const excessCents = Math.max(disputedCents - totalCents, 0);
  return {
    customerId: idText(customerId),
    billId: idText(billId),
    billMonth: billMonthText(billMonth),
    total: fromCents(totalCents),
    totalCents,
    disputed: fromCents(disputedCents),
    disputedCents,
    undisputed: fromCents(undisputedCents),
    undisputedCents,
    excess: fromCents(excessCents),
    excessCents,
    hasOpenDispute: open.length > 0,
    fullyDisputed: open.length > 0 && undisputedCents === 0,
    caseCount: open.length,
    caseIds,
    unusableCaseCount,
    // total + excess always equals disputed + undisputed.
    reconciles: totalCents + excessCents === disputedCents + undisputedCents,
  };
}

// The split for a list of bills, one row per bill that has an open
// dispute; bills without one keep their ordinary full balance and
// are not listed here. Sorted by customer name, then bill month,
// so the view reads in the same order every time.
export function splitBillList(bills, cases) {
  const list = Array.isArray(bills) ? bills : [];
  const rows = [];
  const seenBills = new Set();
  for (const bill of list) {
    if (!bill || typeof bill !== 'object') continue;
    const split = splitBillBalance({
      total: [bill.total, bill.balanceDue, bill.amount].find((v) => toCents(v) !== null) ?? bill.total,
      cases,
      customerId: pickId(bill, ['customerId', 'customer']),
      billId: pickId(bill, ['billId', 'bill', 'id']),
      billMonth: billMonthText(bill.billMonth) || billMonthText(bill.month),
    });
    if (!split || !split.hasOpenDispute) continue;
    // Fix 4 (cont.): a duplicated bill row is listed/counted once.
    const billKey = `${idKey(split.customerId)}|${idKey(split.billId) || split.billMonth}`;
    if (seenBills.has(billKey)) continue;
    seenBills.add(billKey);
    rows.push({
      ...split,
      customerName: pickClean(bill, ['customerName', 'name']) || split.customerId,
      mohalla: cleanText(bill.mohalla),
    });
  }
  rows.sort((a, b) => {
    const byName = naturalCompare(a.customerName, b.customerName);
    if (byName !== 0) return byName;
    if (a.billMonth !== b.billMonth) return a.billMonth < b.billMonth ? -1 : 1;
    return naturalCompare(a.billId, b.billId);
  });
  let totalCents = 0;
  let disputedCents = 0;
  let undisputedCents = 0;
  for (const row of rows) {
    totalCents += row.totalCents;
    disputedCents += row.disputedCents;
    undisputedCents += row.undisputedCents;
  }
  return {
    rows,
    summary: {
      billCount: rows.length,
      total: fromCents(totalCents),
      totalCents,
      disputed: fromCents(disputedCents),
      disputedCents,
      undisputed: fromCents(undisputedCents),
      undisputedCents,
    },
  };
}

// Reminder-ladder handling: rewrite a ladder bill list so each bill
// chases only its undisputed portion while a case is open. A fully
// disputed bill keeps a 0 balance, which the ladder already
// excludes as a zero-balance bill — it never appears as a chase.
// The bill-extension rule is untouched: this runs on whatever list
// the caller passes (in the app, the post-extension list), and it
// changes only the balance figure, never a due date. Returns a NEW
// list; the caller's bills are never mutated.
export function adjustLadderBills(bills, cases) {
  const list = Array.isArray(bills) ? bills : [];
  let adjustedCount = 0;
  let fullyDisputedCount = 0;
  let totalDisputedCents = 0;
  const seenBills = new Set();
  const out = list.map((bill) => {
    if (!bill || typeof bill !== 'object') return bill;
    const split = splitBillBalance({
      total: [bill.balanceDue, bill.total, bill.amount].find((v) => toCents(v) !== null) ?? bill.balanceDue,
      cases,
      customerId: pickId(bill, ['customerId', 'customer']),
      billId: pickId(bill, ['billId', 'bill', 'id']),
      billMonth: billMonthText(bill.billMonth) || billMonthText(bill.month),
    });
    if (!split || !split.hasOpenDispute) return { ...bill };
    // A duplicated bill row is adjusted on every copy but counted
    // once, so the disputed total never doubles.
    const billKey = `${idKey(split.customerId)}|${idKey(split.billId) || split.billMonth}`;
    if (!seenBills.has(billKey)) {
      seenBills.add(billKey);
      adjustedCount += 1;
      totalDisputedCents += split.disputedCents;
      if (split.fullyDisputed) fullyDisputedCount += 1;
    }
    return {
      ...bill,
      balanceDue: split.undisputed,
      disputeNote: split,
    };
  });
  return { bills: out, adjustedCount, fullyDisputedCount, totalDisputedCents };
}

// Per-customer dispute totals across a bill list, for the ladder
// send path: the draft for a customer chases the customer's total
// undisputed portion and names the total disputed portion.
export function disputeTotalsForCustomer(bills, cases, customerId) {
  const customer = idText(customerId);
  if (!customer) return null;
  const list = Array.isArray(bills) ? bills : [];
  const seenBills = new Set();
  let totalCents = 0;
  let disputedCents = 0;
  let undisputedCents = 0;
  let caseCount = 0;
  for (const bill of list) {
    if (!bill || typeof bill !== 'object') continue;
    if (idKey(pickId(bill, ['customerId', 'customer'])) !== idKey(customer)) continue;
    const split = splitBillBalance({
      total: [bill.balanceDue, bill.total, bill.amount].find((v) => toCents(v) !== null) ?? bill.balanceDue,
      cases,
      customerId: customer,
      billId: pickId(bill, ['billId', 'bill', 'id']),
      billMonth: billMonthText(bill.billMonth) || billMonthText(bill.month),
    });
    if (!split || !split.hasOpenDispute) continue;
    const billKey = `${idKey(split.billId) || split.billMonth}`;
    if (seenBills.has(billKey)) continue;
    seenBills.add(billKey);
    totalCents += split.totalCents;
    disputedCents += split.disputedCents;
    undisputedCents += split.undisputedCents;
    caseCount += split.caseCount;
  }
  if (caseCount === 0) return null;
  return {
    customerId: customer,
    hasOpenDispute: true,
    total: fromCents(totalCents),
    totalCents,
    disputed: fromCents(disputedCents),
    disputedCents,
    undisputed: fromCents(undisputedCents),
    undisputedCents,
    caseCount,
  };
}

function formatDate(value) {
  const folded = foldDigits(text(value));
  const raw = folded.slice(0, 10).replace(/[/.]/g, '-') + folded.slice(10);
  // Fix 6 (cont.): an impossible date never renders '40 undefined'.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.slice(0, 10));
  if (!match) return '—';
  const month = Number(match[2]);
  const day = Number(match[3]);
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const year = Number(match[1]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  if (year < 1 || !daysInMonth || day < 1 || day > daysInMonth + (month === 2 && leap ? 1 : 0)) return '—';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[month - 1]}`;
}

// The reminder draft while a dispute is open. It chases ONLY the
// undisputed portion and says plainly that a dispute is open — it
// never asks for the disputed amount, and it never promises a
// disconnection. Returns null when there is no open dispute to
// note, or when nothing undisputed remains to chase; the caller
// then falls back to the ordinary ladder draft (or, for a fully
// disputed bill, to no chase at all).
export function buildDisputedReminderDraft({ customerName, step, dueDate, daysOverdue, split } = {}, variant = DISPUTED_REMINDER_VARIANTS.ROMAN) {
  // Fix 6 (cont.): amounts come from the split's integer cents, never
  // from a caller-spoofed display figure; bad days are omitted.
  if (!split || !split.hasOpenDispute) return null;
  if (!Number.isSafeInteger(split.undisputedCents) || split.undisputedCents <= 0) return null;
  if (!Number.isSafeInteger(split.disputedCents) || split.disputedCents < 0) return null;
  const name = cleanText(customerName) || '—';
  const undisputed = formatDisputedAmount(split.undisputedCents / 100);
  const disputed = formatDisputedAmount(split.disputedCents / 100);
  const due = formatDate(dueDate);
  const daysNum = typeof daysOverdue === 'string' && /^\d+$/.test(foldDigits(daysOverdue.trim())) ? Number(foldDigits(daysOverdue.trim())) : daysOverdue;
  const days = typeof daysNum === 'number' && Number.isSafeInteger(daysNum) && daysNum >= 0 ? daysNum : null;
  const dayWord = days === null ? '' : `${days} din`;
  const stepKey = text(step).toLowerCase().replace(/[^a-z]+/g, '');
  const stepWord = stepKey === 'final' || stepKey === 'finalnotice' ? 'final notice' : stepKey === 'firm' ? 'firm reminder' : 'gentle reminder';
  if (text(variant).toLowerCase() === DISPUTED_REMINDER_VARIANTS.URDU) {
    return {
      variant: DISPUTED_REMINDER_VARIANTS.URDU,
      step: stepWord,
      text: `السلام علیکم ${name}، یاد دہانی: آپ کے بل پر تنازعہ زیر غور ہے، اس لیے متنازعہ ${disputed} کے علاوہ صرف غیر متنازعہ ${undisputed} ابھی واجب الادا ہے (واجب الادا تاریخ ${due}${dayWord ? `، ${dayWord} سے واجب الادا` : ''})۔ برائے مہربانی غیر متنازعہ رقم جلد ادا فرما دیں، تنازعہ حل ہوتے ہی باقی رقم کا فیصلہ ہو جائے گا۔ شکریہ — شاہدرہ فائبر نیٹ۔`,
    };
  }
  return {
    variant: DISPUTED_REMINDER_VARIANTS.ROMAN,
    step: stepWord,
    text: `Assalam-o-Alaikum ${name}, yaad dehani: aap ke bill par dispute open hai, is liye disputed ${disputed} ke ilawa sirf undisputed ${undisputed} abhi due hai (due date ${due}${dayWord ? `, ${dayWord} se overdue` : ''}). Baraye meherbani undisputed raqam jald ada farma dein; dispute hal hote hi baqi raqam ka faisla ho jaye ga. Shukriya — Shahdara Fiber Net.`,
  };
}

export function disputedBalanceSummaryText(result) {
  let summary;
  try { summary = result?.summary; } catch { summary = null; }
  if (!summary || !Number.isSafeInteger(summary.billCount) || summary.billCount <= 0) return 'No bill currently has an open dispute — every bill shows its ordinary full balance.';
  const safe = (v) => (Number.isFinite(v) && v >= 0 && Number.isSafeInteger(Math.round(v * 100)) && Math.abs(v * 100 - Math.round(v * 100)) <= 1e-6 ? v : 0);
  return `${summary.billCount} bill${summary.billCount === 1 ? '' : 's'} with an open dispute: total Rs. ${safe(summary.total)}, disputed Rs. ${safe(summary.disputed)}, undisputed still due Rs. ${safe(summary.undisputed)}. The reminder ladder chases only the undisputed portion while a case is open; closing a case restores the ordinary full-balance view.`;
}

function splitRowHtml(row) {
  const name = row.customerName ? `${escapeHtml(row.customerName)} (${escapeHtml(row.customerId)})` : escapeHtml(row.customerId);
  const billLabel = row.billMonth ? `${escapeHtml(row.billMonth)}${row.billId ? ` (${escapeHtml(row.billId)})` : ''}` : escapeHtml(row.billId);
  // Fix 7 (cont.): numeric cells are coerced, never raw HTML.
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
  const count = Number.isSafeInteger(row.caseCount) && row.caseCount >= 0 ? row.caseCount : 0;
  const unusable = Number.isSafeInteger(row.unusableCaseCount) && row.unusableCaseCount >= 0 ? row.unusableCaseCount : 0;
  return `<tr><td>${name}</td><td>${billLabel}</td><td>Rs. ${num(row.total)}</td><td>Rs. ${num(row.disputed)}</td><td><strong>Rs. ${num(row.undisputed)}</strong></td><td>${count} open case${count === 1 ? '' : 's'}${row.excessCents > 0 ? ` · Rs. ${num(row.excess)} disputed above the bill total` : ''}${unusable > 0 ? ` · ${unusable} case${unusable === 1 ? '' : 's'} with no usable amount, not counted` : ''}</td></tr>`;
}

export function disputedBalanceHtml(result) {
  let rows;
  try { rows = Array.isArray(result?.rows) ? result.rows : []; } catch { rows = []; }
  if (rows.length === 0) return '<p class="ds-note-text">No bill currently has an open dispute — every bill shows its ordinary full balance.</p>';
  return `<table class="data-table"><thead><tr><th>Customer</th><th>Bill</th><th>Total</th><th>Disputed</th><th>Undisputed still due</th><th>Open cases</th></tr></thead><tbody>${rows.map(splitRowHtml).join('')}</tbody></table>`;
}

export function disputedBalanceCsv(result) {
  let rows;
  try { rows = Array.isArray(result?.rows) ? result.rows : []; } catch { rows = []; }
  const header = ['customerId', 'customerName', 'billId', 'billMonth', 'total', 'disputed', 'undisputed', 'openCaseCount'].map(csvCell).join(',');
  const lines = rows.map((row) => [row.customerId, row.customerName, row.billId, row.billMonth, row.total, row.disputed, row.undisputed, row.caseCount].map(csvCell).join(','));
  return [header, ...lines].join('\n');
}

export function disputedBalanceFilename() {
  return 'disputed-balances.csv';
}
