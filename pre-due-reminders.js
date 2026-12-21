// Plan 11 (Plan 1-100) — Pre-due reminder queue with WhatsApp-ready drafts.
//
// READ-ONLY queue, plus a draft, plus a send log. It changes no billing
// figure, no Waada promise, and no disconnection rule, and it sends
// nothing by itself: the operator taps Send, the existing WhatsApp
// route opens with the draft prefilled, and only then is the send
// logged (time, channel) in a log that lives apart from every payment
// and promise record.
//
// What is new here, stated plainly against the existing reminder
// system (reminder-queue.js): the existing "Reminders Today" queue is
// stage-based — it fires on the exact day a stage matches (2 days
// before due, on due, +3/+7/+15 days) and walks customers one at a
// time. This queue is a forward WINDOW list instead: every customer
// whose bill falls due within the next operator-set window (default
// 3 days), all at once, earliest due date first, each with a
// ready-made bilingual draft. It does not replace the stage queue,
// its cooldowns, its shields, or its history; it is the "who is due
// soon" list the owner checks before the due date arrives.
//
// Window rule (inclusive on both ends, calendar days, no clock read):
//   - dueDate == today ............ included (due today, not yet late)
//   - today < dueDate <= today+N .. included
//   - dueDate < today ............. excluded (already overdue — that
//     is Plan 12's escalation ladder, not a pre-due reminder)
//   - dueDate > today+N ........... excluded (outside the window)
//   - no dueDate, or an unparseable dueDate ... excluded, counted,
//     never given an invented due date (a bill month's 5th is NOT
//     assumed when no due date is stored)
//   - balance due <= 0 ............ never appears, counted
//
// One row per customer, not per bill: a customer with several bills
// due inside the window appears once, with the in-window amounts
// summed, the earliest in-window due date as the row's due date, and
// the contributing bills listed. A bill due outside the window never
// contributes to the row's amount, even for a customer who is listed
// for another bill.
//
// The module is import-free by design (like owner-digest.js and
// receivables-ageing.js): the caller supplies every bill, the today
// date, and the window, and the module never reads storage, the
// clock, or the network. Every timestamp in the send log is
// caller-supplied, so a logged send always carries a real send time.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const DEFAULT_PRE_DUE_WINDOW_DAYS = 3;

export const PRE_DUE_DRAFT_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

function foldDigits(s) {
  return String(s).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
}
function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\u00ad]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return foldDigits(String(value));
  return foldDigits(cleanText(value));
}
const PLACEHOLDERS = new Set(['', '—', '-', '–', 'n/a', 'na', 'null', 'undefined', 'unknown', 'none', 'no name', 'نامعلوم']);
function isPlaceholder(value) { return PLACEHOLDERS.has(cleanText(value).toLowerCase().replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim()); }
function canonKey(value) { const key = cleanText(value).toLowerCase().replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim(); return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, '') : key; }
function isGone(value) {
  if (!value || typeof value !== 'object') return false;
  const flag = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', '1', 'on', 'y', '\u06c1\u0627\u06ba'].includes(cleanText(v).toLowerCase().replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim()));
  if (flag(value.deleted) || flag(value.cancelled) || flag(value.canceled) || flag(value.archived) || flag(value.optOut) || flag(value.optedOut) || flag(value.isDeleted) || flag(value.voided) || flag(value.reversed)) return true;
  const status = cleanText(value.status || value.state).toLowerCase().replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '').trim().replace(/[\s_]+/g, '-');
  return ['deleted', 'cancelled', 'canceled', 'archived', 'opt-out', 'optout', 'inactive', 'void', 'voided', 'reversed', 'refunded', 'settled', 'paid', 'closed', 'removed'].includes(status);
}
function datePart(value) {
  const s = foldDigits(cleanText(value)).replace(/^(\d{4})[/.](\d{2})[/.](\d{2})(?=$|[T ])/, '$1-$2-$3');
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-](\d{2}):?(\d{2}))?)?$/.exec(s);
  if (!m) return '';
  if (m[2] !== undefined && (Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4] || 0) > 59)) return '';
  if (m[6] !== undefined && (Number(m[6]) > 14 || Number(m[7]) > 59 || (Number(m[6]) === 14 && Number(m[7]) !== 0))) return '';
  return isValidPreDueDate(m[1]) ? m[1] : '';
}

export function isValidPreDueDate(value) {
  if (typeof value !== 'string') return false;
  value = foldDigits(value).trim();
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 1) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function normalizePreDueWindowDays(value) {
  let n = null;
  if (typeof value === 'number' && Number.isFinite(value)) n = value;
  else if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(foldDigits(value).trim())) n = Number(foldDigits(value).trim());
  if (n === null) return DEFAULT_PRE_DUE_WINDOW_DAYS;
  const days = Math.floor(n);
  return days > 0 ? Math.min(days, 366) : DEFAULT_PRE_DUE_WINDOW_DAYS;
}

function parseDate(value) {
  const part = datePart(value);
  if (!part) return null;
  const [y, m, d] = part.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateKey(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addPreDueDays(dateStr, days) {
  const date = parseDate(dateStr);
  let n = null;
  if (typeof days === 'number' && Number.isInteger(days)) n = days;
  else if (typeof days === 'string' && /^-?\d+$/.test(foldDigits(days).trim())) n = Number(foldDigits(days).trim());
  if (!date || n === null || Math.abs(n) > 36600) return null;
  days = n;
  date.setUTCDate(date.getUTCDate() + days);
  const year = date.getUTCFullYear();
  if (year < 1 || year > 9999) return null;
  return formatDateKey(date);
}

export function preDueDaysBetween(fromStr, toStr) {
  const from = parseDate(fromStr);
  const to = parseDate(toStr);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

export function formatPreDueAmount(value) {
  const amount = money(value);
  if (amount === null) return '';
  const formatter = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `PKR ${formatter.format(amount)}`;
}

export function formatPreDueDate(value) {
  const part = datePart(value);
  if (!part) return '';
  const [y, m, d] = part.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function text(value) {
  return cleanText(value);
}

function moneyText(value) {
  return foldDigits(value).replace(/\u00a0/g, ' ').trim().replace(/[\u066c\u060c\uff0c]/g, ',').replace(/[\u066b\uff0e]/g, '.');
}
const GROUPED = '(\\d+|\\d{1,3}(,\\d{3})+|\\d{1,2}(,\\d{2})*,\\d{3}|\\d{1,3}( \\d{3})+|\\d{1,2}( \\d{2})* \\d{3})';

function money(value) {
  let n = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) return null;
    n = value;
  } else if (typeof value === 'string' && new RegExp('^-?' + GROUPED + '(\\.\\d{1,2})?$').test(moneyText(value))) n = Number(moneyText(value).replace(/[, ]/g, ''));
  return n === null || !Number.isSafeInteger(Math.round(n * 100)) ? null : n;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  if (typeof value === 'string' && /^[\s\ufeff\u200b-\u200f\u202a-\u202e\u2060]*[=+\-@\t\r\uff1d\uff0b\uff0d\uff20]/.test(str)) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function buildPreDueReminderQueue({ today, windowDays, bills } = {}) {
  const window = normalizePreDueWindowDays(windowDays);
  const todayPart = datePart(today);
  const valid = Boolean(todayPart);
  const windowEnd = valid ? addPreDueDays(todayPart, window) : null;
  const counts = {
    totalBills: 0,
    includedBills: 0,
    excludedZeroBalance: 0,
    excludedOverdue: 0,
    excludedOutsideWindow: 0,
    excludedUndated: 0,
    excludedUnparseable: 0,
    excludedInvalid: 0,
  };
  if (!valid) {
    return { valid: false, today: foldDigits(text(today)), windowDays: window, windowEnd: null, rows: [], counts, totalAmount: 0 };
  }
  const byCustomer = new Map();
  const seenBills = new Set();
  const billList = Array.isArray(bills) ? bills : [];
  let billLength = 0;
  try { billLength = billList.length; } catch { billLength = 0; }
  for (let billIndex = 0; billIndex < billLength; billIndex += 1) {
    let bill;
    try { bill = billList[billIndex]; } catch { counts.totalBills += 1; counts.excludedInvalid += 1; continue; }
    counts.totalBills += 1;
    const customerId = idText(bill?.customerId);
    if (!customerId || isPlaceholder(customerId) || isGone(bill)) { counts.excludedInvalid += 1; continue; }
    const balanceDue = money(bill?.balanceDue);
    if (balanceDue === null) { counts.excludedInvalid += 1; continue; }
    if (!(balanceDue > 0)) { counts.excludedZeroBalance += 1; continue; }
    const dueRaw = text(bill?.dueDate);
    if (!dueRaw || isPlaceholder(dueRaw)) { counts.excludedUndated += 1; continue; }
    const dueDate = datePart(dueRaw);
    if (!dueDate) { counts.excludedUnparseable += 1; continue; }
    const customerKey = canonKey(customerId);
    const billKey = [customerKey, canonKey(idText(bill?.id || bill?.billId)), text(bill?.billMonth), dueDate, balanceDue].join('|');
    if (seenBills.has(billKey)) { counts.excludedInvalid += 1; continue; }
    seenBills.add(billKey);
    const daysLeft = preDueDaysBetween(todayPart, dueDate);
    if (daysLeft < 0) { counts.excludedOverdue += 1; continue; }
    if (daysLeft > window) { counts.excludedOutsideWindow += 1; continue; }
    counts.includedBills += 1;
    let row = byCustomer.get(customerKey);
    if (!row) {
      row = {
        customerId,
        customerName: isPlaceholder(bill?.customerName) ? '—' : text(bill?.customerName),
        mohalla: isPlaceholder(bill?.mohalla) ? '' : text(bill?.mohalla),
        amount: 0,
        dueDate,
        daysLeft,
        billCount: 0,
        bills: [],
      };
      byCustomer.set(customerKey, row);
    }
    row.amount += balanceDue;
    row.billCount += 1;
    row.bills.push({ billMonth: text(bill?.billMonth), dueDate, amount: balanceDue });
    if (dueDate < row.dueDate) { row.dueDate = dueDate; row.daysLeft = daysLeft; }
    if (!row.mohalla && !isPlaceholder(bill?.mohalla)) row.mohalla = text(bill?.mohalla);
    if (row.customerName === '—' && !isPlaceholder(bill?.customerName)) row.customerName = text(bill?.customerName);
  }
  const rows = [...byCustomer.values()].sort((a, b) => {
    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    const an = a.customerName.toLowerCase();
    const bn = b.customerName.toLowerCase();
    if (an !== bn) return an < bn ? -1 : 1;
    return a.customerId < b.customerId ? -1 : 1;
  });
  return {
    valid: true,
    today: todayPart,
    windowDays: window,
    windowEnd,
    rows,
    counts,
    totalAmount: rows.reduce((sum, row) => sum + row.amount, 0),
  };
}

export function buildPreDueReminderDraft(row, variant = PRE_DUE_DRAFT_VARIANTS.ROMAN) {
  const name = isPlaceholder(row?.customerName) ? '—' : text(row?.customerName);
  const rawAmount = money(row?.amount);
  const amount = rawAmount !== null && rawAmount < 0 ? '' : formatPreDueAmount(row?.amount);
  const due = formatPreDueDate(row?.dueDate);
  const variantKey = text(variant).toLowerCase().replace(/[\s_-]+/g, '').replace(/^[.!?\u06d4,;:]+|[.!?\u06d4,;:]+$/g, '');
  if (variantKey === PRE_DUE_DRAFT_VARIANTS.URDU || variantKey === 'urduscript' || variantKey === 'اردو') {
    return {
      variant: PRE_DUE_DRAFT_VARIANTS.URDU,
      text: `السلام علیکم ${name}، یاد دہانی: آپ کا بل ${amount} ${due} تک ادا کرنا ہے۔ برائے مہربانی وقت پر ادا فرما دیں۔ شکریہ — شاہدرہ فائبر نیٹ۔`,
    };
  }
  return {
    variant: PRE_DUE_DRAFT_VARIANTS.ROMAN,
    text: `Assalam-o-Alaikum ${name}, yaad dehani: aap ka bill ${amount} ${due} tak ada karna hai. Baraye meherbani waqt par ada farma dein. Shukriya — Shahdara Fiber Net.`,
  };
}

// Send log: a plain array of { customerId, sentAt, channel }. It lives
// apart from payment and promise records by construction — appending
// here touches no payment, no Waada, and no bill. Returns a NEW array;
// a log entry without a customer or a send time is not recorded.
function validSentAt(value) {
  const s = foldDigits(text(value)).replace(/^(\d{4})[/.](\d{2})[/.](\d{2})(?=$|[T ])/, '$1-$2-$3');
  return Boolean(datePart(s)) && (/^\d{4}-\d{2}-\d{2}$/.test(s) || /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) ? s : '';
}
export function logReminderSent(log, { customerId, sentAt, channel } = {}) {
  const list = Array.isArray(log) ? [...log] : [];
  const id = idText(customerId);
  const time = validSentAt(sentAt);
  if (!id || isPlaceholder(id) || !time) return list;
  const chan = isPlaceholder(channel) ? 'whatsapp' : text(channel);
  if (list.some((e) => canonKey(idText(e?.customerId)) === canonKey(id) && validSentAt(e?.sentAt) === time && text(e?.channel).toLowerCase() === chan.toLowerCase())) return list;
  list.push({ customerId: id, sentAt: time, channel: chan });
  return list;
}

function sentAtInstant(value) {
  const s = validSentAt(value);
  if (!s) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z`
    : /(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s.replace(' ', 'T') : `${s.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}
export function reminderSentAt(log, customerId) {
  const id = canonKey(idText(customerId));
  if (!id || !Array.isArray(log)) return null;
  let found = null;
  let foundMs = null;
  for (const entry of log) {
    const time = validSentAt(entry?.sentAt);
    const ms = sentAtInstant(entry?.sentAt);
    if (canonKey(idText(entry?.customerId)) === id && time && ms !== null && (foundMs === null || ms > foundMs)) { found = time; foundMs = ms; }
  }
  return found;
}
function latestChannel(log, customerId) {
  const id = canonKey(idText(customerId));
  let best = null;
  for (const entry of Array.isArray(log) ? log : []) {
    const time = validSentAt(entry?.sentAt);
    const ms = sentAtInstant(entry?.sentAt);
    if (canonKey(idText(entry?.customerId)) === id && time && ms !== null && (!best || ms > best.ms)) best = { time, ms, channel: isPlaceholder(entry?.channel) ? '' : text(entry?.channel) };
  }
  return best ? best.channel : '';
}

export function preDueReminderSummaryText(queue) {
  if (!queue?.valid || !Array.isArray(queue.rows)) return 'Pre-due reminder queue unavailable — the queue needs a valid today date.';
  if (queue.rows.length === 0) {
    return `No bills fall due in the next ${queue.windowDays} day${queue.windowDays === 1 ? '' : 's'} (by ${formatPreDueDate(queue.windowEnd)}).`;
  }
  return `${queue.rows.length} customer${queue.rows.length === 1 ? '' : 's'} due within ${queue.windowDays} day${queue.windowDays === 1 ? '' : 's'} (by ${formatPreDueDate(queue.windowEnd)}), total ${formatPreDueAmount(queue.totalAmount)}.`;
}

export function preDueReminderFilename(queue) {
  const day = datePart(queue?.today) || 'unknown-date';
  return `pre-due-reminders-${day}-${normalizePreDueWindowDays(queue?.windowDays)}d.csv`;
}

function formatSentAt(sentAt) {
  const value = text(sentAt);
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return `${value.slice(0, 10)} ${value.slice(11, 16)} UTC`;
  return value;
}

export function preDueReminderHtml(queue, sentLog = []) {
  if (!queue?.valid || !Array.isArray(queue.rows)) return '<p class="empty-state">Pre-due reminder queue unavailable — the queue needs a valid today date.</p>';
  if (queue.rows.length === 0) return '<p class="empty-state">No bills fall due in this window.</p>';
  const rows = queue.rows.map((row) => { try {
    const sentAt = reminderSentAt(sentLog, row.customerId);
    const draft = buildPreDueReminderDraft(row);
    const draftUrdu = buildPreDueReminderDraft(row, PRE_DUE_DRAFT_VARIANTS.URDU);
    const daysLeft = typeof row.daysLeft === 'number' && Number.isFinite(row.daysLeft) ? row.daysLeft : text(row.daysLeft);
    return `<tr><td><strong>${escapeHtml(row.customerName)}</strong>${row.mohalla ? `<br><small>${escapeHtml(row.mohalla)}</small>` : ''}</td><td>${formatPreDueAmount(row.amount)}</td><td>${escapeHtml(formatPreDueDate(row.dueDate))}<br><small>${daysLeft === 0 ? 'Due today' : `in ${escapeHtml(String(daysLeft))} day${daysLeft === 1 ? '' : 's'}`}</small></td><td><small>${escapeHtml(draft.text)}</small><details><summary>Urdu draft</summary><small>${escapeHtml(draftUrdu.text)}</small></details></td><td>${sentAt ? `<small>Sent ${escapeHtml(formatSentAt(sentAt))}</small>` : '<small>Not sent</small>'}<br><button class="secondary-button btn-sm pre-due-send-btn" type="button" data-customer-id="${escapeHtml(row.customerId)}">📲 Send via WhatsApp</button></td></tr>`;
  } catch { return ''; } }).join('');
  return `<table class="pre-due-reminders-table"><thead><tr><th>Customer</th><th>Amount due</th><th>Due date</th><th>Reminder draft</th><th>Send</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function preDueReminderCsv(queue, sentLog = []) {
  const lines = ['Customer, Mohalla, Amount due (PKR), Due date, Days left, Bills, Sent at, Channel'];
  for (const row of Array.isArray(queue?.rows) ? queue.rows : []) {
    try {
    const sentAt = reminderSentAt(sentLog, row.customerId);
    const channel = latestChannel(sentLog, row.customerId);
    const numCell = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : csvCell(text(v)));
    lines.push([
      csvCell(row.customerName), csvCell(row.mohalla), numCell(row.amount),
      csvCell(row.dueDate), numCell(row.daysLeft), numCell(row.billCount),
      csvCell(sentAt ?? ''), csvCell(channel),
    ].join(','));
    } catch { /* damaged row skipped, export survives */ }
  }
  return lines.join('\n');
}
