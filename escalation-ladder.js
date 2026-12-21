// Plan 12 (Plan 1-100) — Overdue reminder escalation ladder.
//
// OVERDUE-ONLY, drafts-only. This is the counterpart of Plan 11, not a
// second copy of it: Plan 11 lists bills that fall due in a FORWARD
// window (due today up to today+N, never overdue). This ladder lists
// bills that are already PAST their due date, and puts each customer
// on exactly one of three steps by days overdue:
//
//   gentle reminder .. daysOverdue >= gentleDays (default 1)
//   firm reminder .... daysOverdue >= firmDays   (default 8)
//   final notice ..... daysOverdue >= finalDays  (default 21)
//
// A 2-day slip and a 30-day silence are therefore never the same
// case: the step, the wording, and the sort order all say so.
//
// What the ladder NEVER does, stated plainly:
//   - it never disconnects, suspends, or otherwise changes a service;
//   - it never changes a balance, a bill, or a payment record;
//   - it never creates, changes, or closes a Waada promise (Plan O
//     tracks promises separately — a Waada is not a ladder step, and
//     a ladder step is not a Waada);
//   - it sends nothing by itself. The operator taps Send, the
//     existing WhatsApp route opens with the draft prefilled, and
//     only then is the send logged (customer, step, time, channel)
//     in a log that lives apart from every payment, Waada, and
//     lifecycle record. Sending a step advances that log and nothing
//     else.
//
// One row per customer, not per bill: a customer with several
// overdue bills appears once, with the overdue amounts summed, the
// earliest due date as the row's due date, and the largest days
// overdue as the row's days overdue — so the step always follows
// the customer's most overdue bill. A bill that is due today or in
// the future never contributes here (that is Plan 11's window), a
// bill with no stored due date is never given an invented one, and
// a zero-balance customer never appears.
//
// The module is import-free by design (like pre-due-reminders.js):
// the caller supplies every bill, the today date, and the
// thresholds, and the module never reads storage, the clock, or
// the network. Every timestamp in the send log is caller-supplied,
// so a logged send always carries a real send time.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const ESCALATION_STEPS = Object.freeze({
  GENTLE: 'gentle',
  FIRM: 'firm',
  FINAL: 'final',
});

export const ESCALATION_STEP_LABELS = Object.freeze({
  gentle: 'Gentle reminder',
  firm: 'Firm reminder',
  final: 'Final notice',
});

export const DEFAULT_ESCALATION_THRESHOLDS = Object.freeze({
  gentleDays: 1,
  firmDays: 8,
  finalDays: 21,
});

export const ESCALATION_DRAFT_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

export function isValidEscalationDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Thresholds must be strictly increasing positive whole days:
// gentle < firm < final, gentle >= 1 (0 days overdue is not overdue
// at all — that bill belongs to Plan 11, not to this ladder). Any
// triple that fails that rule falls back to the defaults as a
// whole, so a mistyped threshold can never silently collapse two
// steps into one or make every record final.
export function normalizeEscalationThresholds(value) {
  const defaults = { ...DEFAULT_ESCALATION_THRESHOLDS };
  if (!value || typeof value !== 'object') return defaults;
  const field = (raw, fallback) => {
    if (typeof raw !== 'number' && typeof raw !== 'string') return fallback;
    const n = Number(typeof raw === 'string' ? foldDigits(raw).trim().replace(/\s*(din|days?)$/i, '') : raw);
    if (!Number.isFinite(n)) return fallback;
    const days = Math.floor(n);
    return days >= 1 ? days : fallback;
  };
  const gentleDays = field(value.gentleDays, defaults.gentleDays);
  const firmDays = field(value.firmDays, defaults.firmDays);
  const finalDays = field(value.finalDays, defaults.finalDays);
  if (!(gentleDays < firmDays && firmDays < finalDays)) return defaults;
  return { gentleDays, firmDays, finalDays };
}

function parseDate(value) {
  if (!isValidEscalationDate(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function escalationDaysBetween(fromStr, toStr) {
  const from = parseDate(fromStr);
  const to = parseDate(toStr);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

export function formatEscalationAmount(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '';
  const amount = value;
  const formatter = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `PKR ${formatter.format(amount)}`;
}

export function formatEscalationDate(value) {
  if (!isValidEscalationDate(value)) return '';
  const [y, m, d] = value.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function text(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function foldDigits(value) {
  return value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

// Stored-shape helpers (re-audit): exported strict validators stay
// pinned; records already stored with dot/slash/datetime dates,
// placeholder names, punctuated steps or canonical-id variants are
// read canonically here instead of being dropped or double-counted.
function isPlaceholder(value) {
  const v = text(value).toLowerCase().replace(/[.!]+$/g, '');
  return ['', '-', '—', 'n/a', 'na', 'null', 'none', 'unknown', 'کوئی نہیں'].includes(v);
}
function realText(...values) {
  for (const v of values) if (!isPlaceholder(v)) return text(v);
  return '';
}
function canonId(value) {
  return text(value).toLowerCase().replace(/\.+$/g, '');
}
function storedDate(value) {
  const v = foldDigits(text(value));
  const m = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/.exec(v);
  if (!m) return '';
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  return isValidEscalationDate(iso) ? iso : '';
}
function canonMonth(value) {
  const v = foldDigits(text(value));
  const m = /^(\d{4})[-/.](\d{2})(?:[-/.]\d{2})?(?:[T ].*)?$/.exec(v);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return text(value);
  return `${m[1]}-${m[2]}`;
}
function truthyFlag(value) {
  if (value === true || value === 1) return true;
  return ['true', 'yes', 'haan', '1'].includes(text(value).toLowerCase().replace(/[.!]+$/g, ''));
}
function goneBill(bill) {
  const gone = ['voided', 'void', 'deleted', 'cancelled', 'canceled', 'trashed', 'archived', 'removed'];
  for (const field of [bill?.status, bill?.state]) {
    if (gone.includes(text(field).toLowerCase().replace(/[.!]+$/g, ''))) return true;
  }
  return ['voided', 'deleted', 'archived', 'trashed'].some((k) => truthyFlag(bill?.[k]));
}
function canonStep(value) {
  const v = text(value).toLowerCase().replace(/[.!]+$/g, '').replace(/[\s-]+/g, '_');
  if (v === 'final_notice') return ESCALATION_STEPS.FINAL;
  return Object.values(ESCALATION_STEPS).includes(v) ? v : '';
}

// Strict money: a finite number or a digit string (Urdu digits and
// thousands commas folded) with at most two decimal places. Booleans,
// objects, garbage, and finer fractions are refused (null), never
// silently rounded into a dues figure.
function money(value) {
  if (typeof value === 'string') {
    const folded = foldDigits(value).replace(/\u2212/g, '-').trim()
      .replace(/^(?:pkr|rs\.?|₨)\s*/i, '').replace(/\s*(?:\/-|rupees?|pkr|rs\.?)\s*$/i, '')
      .replace(/,/g, '').trim();
    if (!/^[+-]?\d+(\.\d{1,2})?$/.test(folded)) return null;
    value = Number(folded);
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) return null;
  return Math.round(value);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r|%]/.test(str) || str.includes('|')) str = `'${str}`;
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// Exactly one step per days-overdue figure, or null when the figure
// is below the gentle threshold (not yet on the ladder at all).
export function stepForDaysOverdue(daysOverdue, thresholds) {
  if (typeof daysOverdue !== 'number' || !Number.isInteger(daysOverdue) || daysOverdue < 0) return null;
  const days = daysOverdue;
  const t = normalizeEscalationThresholds(thresholds);
  if (days < t.gentleDays) return null;
  if (days < t.firmDays) return ESCALATION_STEPS.GENTLE;
  if (days < t.finalDays) return ESCALATION_STEPS.FIRM;
  return ESCALATION_STEPS.FINAL;
}

export function buildEscalationLadder({ today, thresholds, bills } = {}) {
  const t = normalizeEscalationThresholds(thresholds);
  const todayIso = storedDate(today);
  const valid = Boolean(todayIso);
  const counts = {
    totalBills: 0,
    includedBills: 0,
    excludedZeroBalance: 0,
    excludedNotOverdue: 0,
    excludedUndated: 0,
    excludedUnparseable: 0,
    excludedInvalid: 0,
  };
  if (!valid) {
    return {
      valid: false, today: text(today), thresholds: t, rows: [], counts,
      stepCounts: { gentle: 0, firm: 0, final: 0 }, totalAmount: 0,
    };
  }
  const byCustomer = new Map();
  const seenBills = new Set();
  for (const bill of Array.isArray(bills) ? bills : []) {
    counts.totalBills += 1;
    const customerId = realText(bill?.customerId, bill?.customer_id);
    if (!customerId) { counts.excludedInvalid += 1; continue; }
    if (goneBill(bill)) { counts.excludedInvalid += 1; continue; }
    const balanceDue = money(bill?.balanceDue);
    if (balanceDue === null) { counts.excludedInvalid += 1; continue; }
    if (!(balanceDue > 0)) { counts.excludedZeroBalance += 1; continue; }
    const billMonthKey = canonMonth(realText(bill?.billMonth, bill?.billingMonth, bill?.month));
    if (billMonthKey) {
      const dupKey = `${canonId(customerId)}|${billMonthKey}`;
      if (seenBills.has(dupKey)) { counts.excludedInvalid += 1; continue; }
      seenBills.add(dupKey);
    }
    const dueRaw = realText(bill?.dueDate, bill?.due_date);
    if (!dueRaw) { counts.excludedUndated += 1; continue; }
    const dueDate = storedDate(dueRaw);
    if (!dueDate) { counts.excludedUnparseable += 1; continue; }
    const daysOverdue = escalationDaysBetween(dueDate, todayIso);
    if (daysOverdue === null || daysOverdue <= 0) { counts.excludedNotOverdue += 1; continue; }
    const step = stepForDaysOverdue(daysOverdue, t);
    if (!step) { counts.excludedNotOverdue += 1; continue; }
    counts.includedBills += 1;
    let row = byCustomer.get(canonId(customerId));
    if (!row) {
      row = {
        customerId,
        customerName: realText(bill?.customerName, bill?.name) || '—',
        mohalla: realText(bill?.mohalla, bill?.area),
        amount: 0,
        dueDate,
        daysOverdue,
        billCount: 0,
        bills: [],
        step,
      };
      byCustomer.set(canonId(customerId), row);
    }
    row.amount += balanceDue;
    row.billCount += 1;
    row.bills.push({ billMonth: billMonthKey, dueDate, amount: balanceDue });
    // Earliest due date = most overdue bill = the row's step.
    if (dueDate < row.dueDate) {
      row.dueDate = dueDate;
      row.daysOverdue = daysOverdue;
      row.step = step;
    }
    if (!row.mohalla && realText(bill?.mohalla, bill?.area)) row.mohalla = realText(bill?.mohalla, bill?.area);
    if (row.customerName === '—' && realText(bill?.customerName, bill?.name)) row.customerName = realText(bill?.customerName, bill?.name);
  }
  const rows = [...byCustomer.values()].sort((a, b) => {
    if (a.daysOverdue !== b.daysOverdue) return b.daysOverdue - a.daysOverdue;
    if (a.amount !== b.amount) return b.amount - a.amount;
    const an = a.customerName.toLowerCase();
    const bn = b.customerName.toLowerCase();
    if (an !== bn) return an < bn ? -1 : 1;
    return a.customerId < b.customerId ? -1 : 1;
  });
  const stepCounts = { gentle: 0, firm: 0, final: 0 };
  for (const row of rows) stepCounts[row.step] += 1;
  return {
    valid: true,
    today: todayIso,
    thresholds: t,
    rows,
    counts,
    stepCounts,
    totalAmount: rows.reduce((sum, row) => sum + row.amount, 0),
  };
}

// Each step's wording differs on purpose — a gentle nudge must not
// read like a final notice. The final notice asks for payment or a
// conversation with the owner; it never promises a disconnection,
// because this ladder cannot disconnect anything.
export function buildEscalationDraft(row, variant = ESCALATION_DRAFT_VARIANTS.ROMAN) {
  const name = realText(row?.customerName, row?.name) || '—';
  const amount = formatEscalationAmount(row?.amount);
  const due = formatEscalationDate(storedDate(row?.dueDate) || row?.dueDate);
  const days = typeof row?.daysOverdue === 'number' && Number.isInteger(row.daysOverdue) && row.daysOverdue >= 0
    ? row.daysOverdue : NaN;
  const step = canonStep(row?.step)
    ? canonStep(row?.step)
    : stepForDaysOverdue(days, DEFAULT_ESCALATION_THRESHOLDS) || ESCALATION_STEPS.GENTLE;
  const dayWord = Number.isFinite(days) ? `${days} din` : '';
  if (variant === ESCALATION_DRAFT_VARIANTS.URDU) {
    if (step === ESCALATION_STEPS.FINAL) {
      return {
        variant: ESCALATION_DRAFT_VARIANTS.URDU, step,
        text: `السلام علیکم ${name}، آخری نوٹس: آپ کا بل ${amount} ${dayWord} سے واجب الادا ہے (واجب الادا تاریخ ${due})۔ برائے مہربانی فوراً ادا کریں یا مالک سے رابطہ کریں تاکہ معاملہ حل ہو سکے۔ شکریہ — شاہدرہ فائبر نیٹ۔`,
      };
    }
    if (step === ESCALATION_STEPS.FIRM) {
      return {
        variant: ESCALATION_DRAFT_VARIANTS.URDU, step,
        text: `السلام علیکم ${name}، یاد دہانی: آپ کا بل ${amount} ${dayWord} سے واجب الادا ہے (واجب الادا تاریخ ${due})۔ برائے مہربانی فوراً ادا کریں تاکہ سروس میں کوئی رکاوٹ نہ آئے۔ شکریہ — شاہدرہ فائبر نیٹ۔`,
      };
    }
    return {
      variant: ESCALATION_DRAFT_VARIANTS.URDU, step,
      text: `السلام علیکم ${name}، یاد دہانی: آپ کا بل ${amount} ${dayWord} سے واجب الادا ہے (واجب الادا تاریخ ${due})۔ برائے مہربانی جلد ادا فرما دیں۔ شکریہ — شاہدرہ فائبر نیٹ۔`,
    };
  }
  if (step === ESCALATION_STEPS.FINAL) {
    return {
      variant: ESCALATION_DRAFT_VARIANTS.ROMAN, step,
      text: `Assalam-o-Alaikum ${name}, FINAL NOTICE: aap ka bill ${amount} ${dayWord} se overdue hai (due date ${due}). Baraye meherbani foran ada karein ya owner se rabta karein taake mamla hal ho sake. Shukriya — Shahdara Fiber Net.`,
    };
  }
  if (step === ESCALATION_STEPS.FIRM) {
    return {
      variant: ESCALATION_DRAFT_VARIANTS.ROMAN, step,
      text: `Assalam-o-Alaikum ${name}, yaad dehani: aap ka bill ${amount} ${dayWord} se overdue hai (due date ${due}). Baraye meherbani foran ada karein taake service mein koi rukawat na aaye. Shukriya — Shahdara Fiber Net.`,
    };
  }
  return {
    variant: ESCALATION_DRAFT_VARIANTS.ROMAN, step,
    text: `Assalam-o-Alaikum ${name}, yaad dehani: aap ka bill ${amount} ${dayWord} se overdue hai (due date ${due}). Baraye meherbani jald ada farma dein. Shukriya — Shahdara Fiber Net.`,
  };
}

// Send log: a plain array of { customerId, step, sentAt, channel }.
// It lives apart from payment, Waada, and lifecycle records by
// construction — appending here touches none of them. Returns a NEW
// array; an entry without a customer, a valid step, or a send time
// is not recorded.
function canonSentAt(value) {
  const v = text(value);
  if (storedDate(v) && !v.includes('T')) return storedDate(v);
  return v;
}
function validSentAt(value) {
  if (isValidEscalationDate(value) || storedDate(value)) return true;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(value);
  if (!m || !isValidEscalationDate(m[1])) return false;
  return Number(m[2]) <= 23 && Number(m[3]) <= 59 && (m[4] === undefined || Number(m[4]) <= 59);
}

export function logEscalationSent(log, { customerId, step, sentAt, channel } = {}) {
  const list = Array.isArray(log) ? [...log] : [];
  const id = realText(customerId);
  const time = canonSentAt(sentAt);
  const cleanStep = canonStep(step);
  if (!id || !validSentAt(time) || !cleanStep) return list;
  const duplicate = list.some((entry) => canonId(entry?.customerId) === canonId(id)
    && canonStep(entry?.step) === cleanStep && canonSentAt(entry?.sentAt) === time);
  if (duplicate) return list;
  list.push({ customerId: id, step: cleanStep, sentAt: time, channel: realText(channel) || 'whatsapp' });
  return list;
}

export function lastEscalationSent(log, customerId) {
  const id = realText(customerId);
  if (!id || !Array.isArray(log)) return null;
  let found = null;
  for (const entry of log) {
    if (canonId(entry?.customerId) !== canonId(id)) continue;
    const cleanStep = canonStep(entry?.step);
    if (!cleanStep) continue;
    const time = canonSentAt(entry?.sentAt);
    if (!validSentAt(time)) continue;
    if (!found || time > found.sentAt) found = { ...entry, step: cleanStep, sentAt: time };
  }
  return found;
}

export function escalationSummaryText(ladder) {
  if (!ladder?.valid) return 'Overdue escalation ladder unavailable — the ladder needs a valid today date.';
  if (ladder.rows.length === 0) return 'No overdue bills on the ladder.';
  const { gentle, firm, final } = ladder.stepCounts;
  return `${ladder.rows.length} overdue customer${ladder.rows.length === 1 ? '' : 's'}, total ${formatEscalationAmount(ladder.totalAmount)} — ${gentle} gentle, ${firm} firm, ${final} final notice${final === 1 ? '' : 's'}.`;
}

export function escalationFilename(ladder) {
  const day = storedDate(ladder?.today) || 'unknown-date';
  return `escalation-ladder-${day}.csv`;
}

function formatSentAt(sentAt) {
  const value = text(sentAt);
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return `${value.slice(0, 10)} ${value.slice(11, 16)} UTC`;
  return value;
}

export function escalationHtml(ladder, sentLog = []) {
  if (!ladder?.valid) return '<p class="empty-state">Overdue escalation ladder unavailable — the ladder needs a valid today date.</p>';
  if (ladder.rows.length === 0) return '<p class="empty-state">No overdue bills on the ladder.</p>';
  const rows = ladder.rows.map((row) => {
    const sent = lastEscalationSent(sentLog, row.customerId);
    const draft = buildEscalationDraft(row);
    const draftUrdu = buildEscalationDraft(row, ESCALATION_DRAFT_VARIANTS.URDU);
    // Plan 62: when the caller adjusted this row to its undisputed
    // portion, the preview says so — the amount shown is the
    // undisputed portion only, never the disputed amount. Rows
    // without a note render exactly as before.
    const disputeNote = text(row?.disputeNote)
      ? `<br><small>⚖️ ${escapeHtml(row.disputeNote)}</small>` : '';
    return `<tr><td><strong>${escapeHtml(row.customerName)}</strong>${row.mohalla ? `<br><small>${escapeHtml(row.mohalla)}</small>` : ''}</td><td><strong>${escapeHtml(ESCALATION_STEP_LABELS[row.step])}</strong></td><td>${formatEscalationAmount(row.amount)}</td><td>${escapeHtml(formatEscalationDate(row.dueDate))}<br><small>${row.daysOverdue} day${row.daysOverdue === 1 ? '' : 's'} overdue</small></td><td><small>${escapeHtml(draft.text)}</small>${disputeNote}<details><summary>Urdu draft</summary><small>${escapeHtml(draftUrdu.text)}</small></details></td><td>${sent ? `<small>Last sent: ${escapeHtml(ESCALATION_STEP_LABELS[sent.step] ?? sent.step)} ${escapeHtml(formatSentAt(sent.sentAt))}</small>` : '<small>Not sent</small>'}<br><button class="secondary-button btn-sm escalation-send-btn" type="button" data-customer-id="${escapeHtml(row.customerId)}">📲 Send via WhatsApp</button></td></tr>`;
  }).join('');
  return `<table class="escalation-ladder-table"><thead><tr><th>Customer</th><th>Step</th><th>Amount due</th><th>Due date</th><th>Step draft</th><th>Send</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function escalationCsv(ladder, sentLog = []) {
  const lines = ['Customer, Mohalla, Step, Amount due (PKR), Due date, Days overdue, Bills, Last sent step, Last sent at, Channel'];
  for (const row of ladder?.rows ?? []) {
    const sent = lastEscalationSent(sentLog, row.customerId);
    lines.push([
      csvCell(row.customerName), csvCell(row.mohalla), csvCell(row.step), row.amount,
      csvCell(row.dueDate), row.daysOverdue, row.billCount,
      csvCell(sent?.step ?? ''), csvCell(sent?.sentAt ?? ''), csvCell(sent?.channel ?? ''),
    ].join(','));
  }
  return lines.join('\n');
}
