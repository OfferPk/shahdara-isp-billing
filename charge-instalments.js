// Plan 104 (Plan 101-202) — One-time charge instalment schedule.
//
// This module is the SCHEDULE and the SCHEDULE VIEW only, and
// nothing else:
//
//   - One schedule per one-time charge (for example an
//     installation-related fee): a label, a total, a number of
//     instalments, and the months covered, in order. The
//     instalment amounts are computed from the total in integer
//     cents and always sum exactly to the original charge.
//   - Each bill carries its instalment as a separate line: which
//     instalment it is, how much, and how many remain after it.
//     A missed instalment (its month passed, still unpaid) stays
//     visible as outstanding — it is never dropped, forgiven,
//     or moved to another month by this module.
//   - The original charge record is never deleted or rewritten:
//     once a schedule exists, its label, total, instalment count,
//     and first month cannot be changed through upsert, and there
//     is no remove function at all. Only the paid marks move,
//     and only forward (an instalment once marked paid stays
//     paid). Recording a paid mark changes no bill, no payment,
//     and no total — the operator still records the real payment
//     through the normal payment flow.
//
// This is NOT an arrears repayment schedule: arrears are existing
// dues already owed, while this schedule splits one new one-time
// charge across future months. The two schedules are separate
// records and this module never touches the other one.
//
// Pure and import-free: every helper takes plain data and returns
// new data. The caller owns storage (the app keeps schedules in
// their own store); nothing here reads stored data, a bill, a
// payment, or the network, and no input is ever mutated.


// Dues re-audit 2: stored/imported spellings rescue. Slash/dot/
// single-digit months and dates, tatweel/bracket canonical text,
// compound placeholders, fallback fields and Rs/PKR amounts read
// plainly. Canonical exact values win first, ambiguous text
// refuses, pure Urdu is never a placeholder, a stored spelling is
// never rewritten, and strict public validators stay strict.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks2(value) {
  return String(value).replace(/\u0640/g, '');
}
function unwrapText(value) {
  if (!/[\u0640\uff01-\uff5e\[\({]/.test(value) && !/[.\u06d4]\s*$/.test(value)) return String(value).trim();
  const raw = stripMarks2(foldFullwidthAscii(value)).trim();
  const hadLead = /^[\[\({]/.test(raw);
  const noLead = raw.replace(/^[\[\({\s]+/, '');
  return (hadLead ? noLead.replace(/[\]\)\}\s.\u06d4]+$/, '') : noLead.replace(/[.\u06d4]+$/, '')).trim();
}
function isCompoundPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const cleaned = unwrapText(value).toLowerCase();
  if (!cleaned) return true;
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', 'unknown', 'tbd', '__proto__', 'constructor', 'prototype', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
  if (!/[\s\/\-–—|,;:]/.test(cleaned)) return bad.has(cleaned);
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function stripCurrency(value) {
  return String(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '').trim();
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const foldDigits = (value) => String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g,
  (d) => String(d.charCodeAt(0) % 16));
// Collapse newlines/bidi/control so a label cannot forge a bill line;
// numeric ids typed as numbers survive as strings. NFKC folds
// fullwidth spellings (a fullwidth placeholder is still a placeholder).
const text = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string'
    ? stripMarks2(value.normalize('NFKC')).replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
};
const PLACEHOLDERS = new Set(['n/a', 'na', 'null', 'undefined', '-', '--', 'none', 'nil', 'unknown', 'not set', 'not-set']);
const isPlaceholder = (value) => PLACEHOLDERS.has(value.toLowerCase()) || isCompoundPlaceholder(value);
const idKey = (value) => unwrapText(foldDigits(text(value))).toLowerCase();
// A damaged record (throwing getter) reads as absent, never crashes
// the whole restore list.
const safeGet = (obj, key) => { try { return obj[key]; } catch { return undefined; } };
// Plain grouped decimal only: Urdu/fullwidth digits and the Arabic
// thousands separator read; exponent, hex and malformed grouping
// never become a count or an amount.
const plainNumberText = (value) => {
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded) || /^-?\d+(\.\d+)?$/.test(folded)) {
    return Number(folded.replace(/,/g, ''));
  }
  return null;
};
// Integer from a number or an Urdu/comma digit string; booleans refused.
// A bracket/tatweel-wrapped index from an import reads as the same index.
const intOf = (value) => {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  const parsed = plainNumberText(typeof value === 'string' ? unwrapText(value) : value);
  return parsed !== null && Number.isInteger(parsed) ? parsed : null;
};
const moneyNumberText = (value) => (typeof value === 'string'
  ? plainNumberText(stripCurrency(foldFullwidthAscii(unwrapText(value)))) : plainNumberText(value));

/** True only for a real YYYY-MM month (2026-13 and year 0000 are rejected, never guessed). */
export function validChargeMonth(value) {
  if (typeof value !== 'string') return false;
  const folded = foldDigits(value.trim());
  return MONTH_RE.test(folded) && Number(folded.slice(0, 4)) >= 1;
}
const monthKeyOf = (value) => {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})[-\/.](\d{1,2})$/.exec(unwrapText(foldDigits(value)));
  if (!m) return null;
  const year = Number(m[1]); const month = Number(m[2]);
  if (year < 1 || month < 1 || month > 12) return null;
  return `${m[1]}-${String(month).padStart(2, '0')}`;
};

function monthIndex(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  return year * 12 + (monthNumber - 1);
}

function monthFromIndex(index) {
  const year = Math.floor(index / 12);
  const monthNumber = (index % 12) + 1;
  return `${year}-${String(monthNumber).padStart(2, '0')}`;
}

/**
 * Integer cents for a money figure: an integer `amountCents` is used
 * as-is, while a plain rupees `amount` converts to cents exactly
 * once (x100, rounded). Zero, negative, non-finite and non-numeric
 * values are null, never stored as zero.
 */
const MAX_CHARGE_CENTS = 1e14;
const centsField = (raw) => {
  const parsed = typeof raw === 'number' ? raw : moneyNumberText(raw);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= MAX_CHARGE_CENTS ? parsed : null;
};
export function chargeAmountCents(value) {
  if (value !== null && typeof value === 'object') {
    // A stored schedule carries totalCents already: accept it as-is so
    // normalising an already-normalised schedule is a no-op. A cents
    // field that is present but damaged/absurd refuses outright —
    // a stale plain `amount` beside it is never resurrected.
    const totalCents = safeGet(value, 'totalCents');
    if (totalCents !== undefined && totalCents !== null) return centsField(totalCents);
    const amountCents = safeGet(value, 'amountCents');
    if (amountCents !== undefined && amountCents !== null) return centsField(amountCents);
    const amount = safeGet(value, 'amount');
    if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
      const cents = Math.round(amount * 100);
      return cents > 0 && cents <= MAX_CHARGE_CENTS ? cents : null;
    }
    const parsed = moneyNumberText(amount);
    if (parsed !== null && parsed > 0) { const cents = Math.round(parsed * 100); return cents > 0 && cents <= MAX_CHARGE_CENTS ? cents : null; }
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) { const cents = Math.round(value * 100); return cents > 0 && cents <= MAX_CHARGE_CENTS ? cents : null; }
  const parsed = moneyNumberText(value);
  if (parsed !== null && parsed > 0) { const cents = Math.round(parsed * 100); return cents > 0 && cents <= MAX_CHARGE_CENTS ? cents : null; }
  return null;
}

function normalizePaidIndexes(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const index = intOf(item);
    if (index !== null && index >= 1 && !seen.has(index)) {
      seen.add(index);
      out.push(index);
    }
  }
  return out.sort((a, b) => a - b);
}

/**
 * Normalise one schedule, or null when half-formed: no id, no
 * customer, blank label, unusable total, instalment count outside
 * 1..60, or an invalid first month. Unknown fields are dropped, so
 * the record can never grow a bill, payment, or discount field.
 * Paid marks beyond the instalment count are dropped, never kept.
 */
export function normalizeChargeSchedule(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = text(safeGet(value, 'id') ?? safeGet(value, 'scheduleId'));
  const customerId = text(safeGet(value, 'customerId') ?? safeGet(value, 'customer_id') ?? safeGet(value, 'customerID'));
  const label = text(safeGet(value, 'label') ?? safeGet(value, 'name') ?? safeGet(value, 'title'));
  if (!id || !customerId || !label) return null;
  if (isPlaceholder(id) || isPlaceholder(customerId) || isPlaceholder(label)) return null;
  const totalCents = chargeAmountCents(value);
  if (totalCents === null || totalCents <= 0) return null;
  const count = intOf(safeGet(value, 'instalmentCount') ?? safeGet(value, 'count') ?? safeGet(value, 'instalments'));
  if (count === null || count < 1 || count > 60) return null;
  const firstMonth = monthKeyOf(text(safeGet(value, 'firstMonth') ?? safeGet(value, 'startMonth')));
  if (!firstMonth) return null;
  // A schedule may not run past 9999-12 into five-digit years.
  if (monthIndex(firstMonth) + count - 1 > monthIndex('9999-12')) return null;
  const paid = normalizePaidIndexes(safeGet(value, 'paidInstalments') ?? safeGet(value, 'paidIndexes')).filter((index) => index <= count);
  const customerName = text(safeGet(value, 'customerName') ?? safeGet(value, 'customer_name'));
  return {
    id,
    customerId,
    customerName: isPlaceholder(customerName) ? '' : customerName,
    label,
    totalCents,
    instalmentCount: count,
    firstMonth,
    paidInstalments: paid,
  };
}

export function normalizeChargeScheduleList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const schedule = normalizeChargeSchedule(item);
    if (schedule && !seen.has(idKey(schedule.id))) {
      seen.add(idKey(schedule.id));
      out.push(schedule);
    }
  }
  return out;
}

/**
 * Insert a new schedule, or update only its paid marks. An upsert
 * that tries to change an existing schedule's label, total,
 * instalment count, first month, or customer is refused outright
 * (null, list left exactly unchanged) — the original charge is
 * never rewritten. A half-formed schedule is refused the same way.
 */
export function upsertChargeSchedule(list, schedule) {
  const clean = normalizeChargeSchedule(schedule);
  if (!clean) return null;
  const base = normalizeChargeScheduleList(list);
  const existing = base.find((item) => idKey(item.id) === idKey(clean.id));
  if (existing) {
    const termsChanged = existing.label !== clean.label
      || existing.totalCents !== clean.totalCents
      || existing.instalmentCount !== clean.instalmentCount
      || existing.firstMonth !== clean.firstMonth
      || idKey(existing.customerId) !== idKey(clean.customerId);
    if (termsChanged) return null;
    const merged = { ...clean, id: existing.id, customerId: existing.customerId, paidInstalments: [...new Set([...existing.paidInstalments, ...clean.paidInstalments])].sort((a, b) => a - b) };
    return base.map((item) => (idKey(item.id) === idKey(clean.id) ? merged : item));
  }
  return [...base, clean];
}

/**
 * Mark one instalment paid. Returns the updated schedule, or null
 * when the instalment is out of range or already paid — a paid mark
 * never moves backwards and never changes the charge terms.
 */
export function markInstalmentPaid(schedule, index) {
  const clean = normalizeChargeSchedule(schedule);
  if (!clean) return null;
  index = intOf(index);
  if (index === null || index < 1 || index > clean.instalmentCount) return null;
  if (clean.paidInstalments.includes(index)) return null;
  return { ...clean, paidInstalments: [...clean.paidInstalments, index].sort((a, b) => a - b) };
}

/** The months a schedule covers, in order, from its first month. */
export function scheduleMonths(schedule) {
  const clean = normalizeChargeSchedule(schedule);
  if (!clean) return [];
  const start = monthIndex(clean.firstMonth);
  const months = [];
  for (let i = 0; i < clean.instalmentCount; i += 1) months.push(monthFromIndex(start + i));
  return months;
}

/**
 * The instalment amounts in integer cents: the total split as
 * evenly as possible, with each leftover cent going to the
 * earliest instalments. The amounts always sum exactly to the
 * total — never rounded away, never estimated.
 */
export function instalmentAmounts(totalCents, count) {
  if (!Number.isInteger(totalCents) || totalCents <= 0 || totalCents > MAX_CHARGE_CENTS) return [];
  if (!Number.isInteger(count) || count < 1 || count > 60) return [];
  const base = Math.floor(totalCents / count);
  const leftover = totalCents - base * count;
  const amounts = [];
  for (let i = 0; i < count; i += 1) amounts.push(base + (i < leftover ? 1 : 0));
  return amounts;
}

function statusFor(month, currentMonth, paid) {
  if (paid) return 'paid';
  const current = monthKeyOf(text(currentMonth));
  if (!current) return 'scheduled';
  if (month < current) return 'missed';
  if (month === current) return 'due';
  return 'upcoming';
}

/**
 * The full view of one schedule on a caller-supplied current
 * month: every instalment with its month, amount, and status
 * (paid / due / missed / upcoming / scheduled), plus totals.
 * A missed instalment is listed as missed with its amount still
 * outstanding — it is never hidden or moved.
 */
export function scheduleView(schedule, currentMonth) {
  const clean = normalizeChargeSchedule(schedule);
  if (!clean) return null;
  const months = scheduleMonths(clean);
  const amounts = instalmentAmounts(clean.totalCents, clean.instalmentCount);
  const instalments = months.map((month, i) => {
    const index = i + 1;
    return {
      index,
      month,
      amountCents: amounts[i],
      status: statusFor(month, currentMonth, clean.paidInstalments.includes(index)),
    };
  });
  const paidCents = instalments.filter((item) => item.status === 'paid')
    .reduce((sum, item) => sum + item.amountCents, 0);
  const paidCount = instalments.filter((item) => item.status === 'paid').length;
  const missed = instalments.filter((item) => item.status === 'missed');
  const nextDue = instalments.find((item) => item.status === 'due' || item.status === 'missed') ?? null;
  return {
    ...clean,
    months,
    instalments,
    paidCents,
    paidCount,
    remainingCents: clean.totalCents - paidCents,
    remainingCount: clean.instalmentCount - paidCount,
    missedCount: missed.length,
    missedCents: missed.reduce((sum, item) => sum + item.amountCents, 0),
    nextDue,
  };
}

/** Every missed instalment across schedules on the current month, oldest month first. */
export function missedInstalments(schedules, currentMonth) {
  const views = normalizeChargeScheduleList(schedules)
    .map((schedule) => scheduleView(schedule, currentMonth))
    .filter(Boolean);
  const missed = [];
  for (const view of views) {
    for (const item of view.instalments) {
      if (item.status === 'missed') {
        missed.push({
          scheduleId: view.id,
          customerId: view.customerId,
          customerName: view.customerName,
          label: view.label,
          index: item.index,
          month: item.month,
          amountCents: item.amountCents,
          remainingAfter: view.instalmentCount - item.index,
        });
      }
    }
  }
  return missed.sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
}

/**
 * The bill line a schedule contributes to one month's bill: the
 * instalment number, how many remain after it, and its amount —
 * or null when the schedule covers no instalment that month.
 * The line is a view: it never changes the bill.
 */
export function billLineForSchedule(schedule, billMonth) {
  const month = monthKeyOf(text(billMonth));
  if (!month) return null;
  const view = scheduleView(schedule, month);
  if (!view) return null;
  const item = view.instalments.find((entry) => entry.month === month);
  if (!item) return null;
  return {
    scheduleId: view.id,
    customerId: view.customerId,
    label: view.label,
    index: item.index,
    ofCount: view.instalmentCount,
    month: item.month,
    amountCents: item.amountCents,
    status: item.status,
    remainingAfter: view.instalmentCount - item.index,
    text: `Instalment ${item.index} of ${view.instalmentCount} — ${view.label} — Rs. ${(item.amountCents / 100).toFixed(2)} — ${view.instalmentCount - item.index} remaining after this.`,
  };
}

/** All bill lines for one month across schedules. */
export function billLinesForMonth(schedules, billMonth) {
  return normalizeChargeScheduleList(schedules)
    .map((schedule) => billLineForSchedule(schedule, billMonth))
    .filter(Boolean);
}

const rs = (cents) => (Number.isFinite(Number(cents)) && typeof cents !== 'boolean'
  ? (Number(cents) / 100).toFixed(2) : '0.00');
const countOf = (value) => (Number.isFinite(Number(value)) && typeof value !== 'boolean'
  ? Math.max(0, Math.trunc(Number(value))) : 0);
export function chargeScheduleSummaryText(view) {
  if (!view || typeof view !== 'object') return 'No charge schedule.';
  return `${text(view.label) || 'Charge'}: Rs. ${rs(view.totalCents)} in ${countOf(view.instalmentCount)} instalments, `
    + `${countOf(view.paidCount)} paid (Rs. ${rs(view.paidCents)}), `
    + `${countOf(view.remainingCount)} remaining (Rs. ${rs(view.remainingCents)})`
    + (countOf(view.missedCount) > 0 ? `, ${countOf(view.missedCount)} missed (Rs. ${rs(view.missedCents)} outstanding).` : '.');
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function chargeScheduleHtml(view) {
  if (!view || typeof view !== 'object' || !Array.isArray(view.instalments)) return '<p>No charge schedule.</p>';
  const rows = view.instalments.filter((item) => item && typeof item === 'object')
    .map((item) => `<tr><td>${countOf(item.index)} of ${countOf(view.instalmentCount)}</td>`
    + `<td>${esc(item.month)}</td><td>Rs. ${rs(item.amountCents)}</td>`
    + `<td>${esc(item.status)}</td></tr>`).join('');
  return `<h4>${esc(view.customerName || view.customerId)} — ${esc(view.label)}</h4>`
    + `<p>${esc(chargeScheduleSummaryText(view))}</p>`
    + `<table><thead><tr><th>Instalment</th><th>Month</th><th>Amount</th><th>Status</th></tr></thead>`
    + `<tbody>${rows}</tbody></table>`;
}

export function chargeScheduleCsv(schedules, currentMonth) {
  const lines = ['schedule_id,customer_id,label,total_cents,instalment_count,first_month,paid_count,remaining_cents,missed_count'];
  for (const schedule of normalizeChargeScheduleList(schedules)) {
    const view = scheduleView(schedule, currentMonth);
    const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
    const cell = (value) => {
      let cellText = String(value ?? '');
      if (/^[=+@-]/.test(cellText) && !/^-?\d/.test(cellText)) cellText = `'${cellText}`;
      return /[",\n\r]/.test(cellText) ? quote(cellText) : cellText;
    };
    lines.push([cell(view.id), cell(view.customerId), quote(/^[=+@-]/.test(view.label) && !/^-?\d/.test(view.label) ? `'${view.label}` : view.label), view.totalCents,
      view.instalmentCount, view.firstMonth, view.paidCount,
      view.remainingCents, view.missedCount].join(','));
  }
  return lines.join('\n');
}

export function chargeScheduleFilename() {
  return 'charge-instalment-schedules.csv';
}
