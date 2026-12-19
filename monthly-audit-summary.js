// Plan 317 (Plan 203-350) — Monthly audit trail summary view.
//
// The operator action audit log (Plan 31) grows long, so the owner
// cannot see at a glance what kind of actions happened in a month.
// This module adds only the missing piece: a monthly summary
// composed from the existing audit log only — counts by action type
// and by operator, for one month. It is a composition, not a second
// log, and it never writes to the log.
//
// What this module is NOT, stated plainly:
//   - It is not the audit log. The log itself already exists and
//     is neither read nor rewritten here in storage terms; the
//     caller supplies every entry, and composing a summary never
//     adds, edits, or removes a log entry.
//   - It is not a monthly KPI record sheet (Plan 318 is a
//     different plan and is not implemented here): a summary
//     counts operator actions only, never collections, customers,
//     faults, or dues.
//   - It is not a device backup schedule record (Plan 316) and
//     not an export verification checklist (Plan 315); those
//     already exist and are neither read nor rewritten here.
//   - It is not a bill, payment, or staff record change.
//     Composing a summary never changes any log entry, bill,
//     payment, or staff record by itself.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every log
//     entry and every month, and the module never reads storage,
//     the clock, or the network, and never mutates an input.
//   - A summary shows no action detail beyond counts and operator
//     names: no record reference, no customer name, no detail
//     text, and no single entry date ever appears in it.
//   - An entry counts only when it has a known-shaped action and
//     a real calendar date in the requested month; anything else
//     is left out of the counts, never repaired or guessed.
//   - The operator is the entry's own recorded name; a blank
//     operator reads as "Not recorded", never as an invented name.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Plain-words labels for the action values the audit log records.
// Unknown action values are shown as written, never relabelled.
const ACTION_LABELS = {
  payment_recorded: 'Payment recorded',
  payment_voided: 'Payment voided',
  payment_corrected: 'Payment corrected',
  customer_archived: 'Customer archived',
  customer_unarchived: 'Customer unarchived',
  waada_set: 'Waada set',
  concession_applied: 'Concession applied',
  mode_switched: 'Operator mode switched',
  emergency_contact_edited: 'Emergency contact edited',
  month_close_reopened: 'Month close reopened',
  // QC-8: every field visit outcome leaves a field_visit audit
  // entry, so the monthly summary must label it too — otherwise
  // the summary would show the raw action value.
  field_visit: 'Field visit recorded',
  // Mohalla Seed: the Clear All Record wipe writes a
  // payment_records_cleared entry, so the summary labels it too.
  payment_records_cleared: 'Payment records cleared',
  // Due manual-add: the due-list manual add writes a
  // manual_baqaya_added entry, so the summary labels it too.
  manual_baqaya_added: 'Manual bakaya added',
};

const KNOWN_ACTION_ORDER = [
  'payment_recorded',
  'payment_voided',
  'payment_corrected',
  'customer_archived',
  'customer_unarchived',
  'waada_set',
  'concession_applied',
  'mode_switched',
  'emergency_contact_edited',
  'month_close_reopened',
  // QC-8: the field_visit action sorts last, after the older
  // actions, in the monthly summary's known-action order.
  'field_visit',
  // Mohalla Seed: the wipe action sorts after field_visit.
  'payment_records_cleared',
  // Due manual-add: the manual-add action sorts after the wipe.
  'manual_baqaya_added',
];

const NOT_RECORDED = 'Not recorded';

// Urdu/Arabic/fullwidth digits fold to ASCII so a date or month typed
// on an Urdu keyboard still counts in its real month.
function foldDigits(value) {
  return String(value ?? '').replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

const PLACEHOLDER_TEXT = new Set(['undefined', 'null', 'nan', '[object object]']);

// Visible text only: zero-width/invisible characters and placeholder
// words ('undefined', 'null') are not an action or an operator name.
function cleanText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '').replace(/\s+/g, ' ').trim();
  return PLACEHOLDER_TEXT.has(cleaned.toLowerCase()) ? '' : cleaned;
}

// A known action written with different case or separators
// ('Payment_Recorded', 'payment-recorded') is the same action;
// unknown actions keep their written form.
function canonicalAction(value) {
  const cleaned = cleanText(value);
  if (!cleaned) return '';
  const folded = cleaned.toLowerCase().replace(/[\s-]+/g, '_');
  return folded in ACTION_LABELS ? folded : cleaned;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar day: YYYY-MM-DD that really exists, or false. */
export function validMonthlyAuditSummaryDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

/** A month in YYYY-MM form with a real month number, or false. */
export function validMonthlyAuditSummaryMonth(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(foldDigits(value.trim()));
  return Boolean(match) && Number(match[1]) >= 1;
}

function canonicalMonth(value) {
  return validMonthlyAuditSummaryMonth(value) ? foldDigits(value.trim()) : '';
}

/** Plain-words label for a month, for example "November 2026"; empty for a bad month. */
export function monthlyAuditSummaryMonthLabel(month) {
  const canonical = canonicalMonth(month);
  if (!canonical) return '';
  const year = Number(canonical.slice(0, 4));
  const monthNumber = Number(canonical.slice(5, 7));
  return `${MONTH_NAMES[monthNumber - 1]} ${year}`;
}

/** Plain-words label for an action value; unknown actions are shown as written. */
export function monthlyAuditSummaryActionLabel(action) {
  const canonical = canonicalAction(action);
  return ACTION_LABELS[canonical] ?? canonical;
}

/**
 * The calendar date of one audit log entry, or an empty string.
 * The entry's own date is used when it is a real day; otherwise
 * the date is taken from the start of its timestamp, when that
 * start is a real day. Nothing is guessed from a bad value.
 */
function entryDate(entry) {
  if (!entry || typeof entry !== 'object') return '';
  if (validMonthlyAuditSummaryDay(entry.date)) return foldDigits(entry.date.trim());
  // A timestamp counts only when it is a real day, optionally followed
  // by a real time — '2026-11-05garbage' or 'T99:99' never counts.
  const stamp = typeof entry.timestamp === 'string' ? foldDigits(entry.timestamp.trim()) : '';
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(stamp);
  if (!match || !validMonthlyAuditSummaryDay(match[1])) return '';
  if (match[2] !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59)) return '';
  return match[1];
}

/**
 * One log entry reduced to the two facts a monthly summary
 * counts — its action and its operator — plus its month, or
 * null when the entry has no action or no real calendar date.
 * Record references, customer names, detail text, and times
 * are dropped here, so they can never reach a summary.
 */
function monthlyAuditSummaryRow(entry) {
  const action = canonicalAction(entry?.action);
  const date = entryDate(entry);
  if (!action || !date) return null;
  const by = cleanText(entry.by) || NOT_RECORDED;
  return { month: date.slice(0, 7), action, by, byKey: by.toLowerCase() };
}

/** Months present in the log, earliest first; months with no valid entry never appear. */
export function monthlyAuditMonths(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  for (const entry of list) {
    const row = monthlyAuditSummaryRow(entry);
    if (row) seen.add(row.month);
  }
  return [...seen].sort();
}

/**
 * The summary for one month: the total, the count per action
 * type, and the count per operator. Entries from other months
 * and entries with no action or no real date are left out, so
 * the counts reconcile exactly to the log entries of that
 * month. Returns null for a month that is not YYYY-MM.
 * The input list is never changed.
 */
export function monthlyAuditSummary(list, month) {
  const canonical = canonicalMonth(month);
  if (!canonical) return null;
  month = canonical;
  const rows = Array.isArray(list) ? list : [];
  const byAction = {};
  const byOperator = {};
  const operatorDisplay = new Map();
  let total = 0;
  for (const entry of rows) {
    const row = monthlyAuditSummaryRow(entry);
    if (!row || row.month !== month) continue;
    total += 1;
    byAction[row.action] = (byAction[row.action] ?? 0) + 1;
    // 'Aqib', 'aqib' and 'AQIB' are one operator, shown as first written.
    if (!operatorDisplay.has(row.byKey)) operatorDisplay.set(row.byKey, row.by);
    const display = operatorDisplay.get(row.byKey);
    byOperator[display] = (byOperator[display] ?? 0) + 1;
  }
  const orderedByAction = {};
  for (const action of KNOWN_ACTION_ORDER) {
    if (byAction[action]) orderedByAction[action] = byAction[action];
  }
  for (const action of Object.keys(byAction).sort()) {
    if (!(action in orderedByAction)) orderedByAction[action] = byAction[action];
  }
  const orderedByOperator = {};
  for (const operator of Object.keys(byOperator).sort()) {
    orderedByOperator[operator] = byOperator[operator];
  }
  return { month, total, byAction: orderedByAction, byOperator: orderedByOperator };
}

/** One summary per month present in the log, earliest month first. */
export function monthlyAuditSummaries(list) {
  return monthlyAuditMonths(list).map((month) => monthlyAuditSummary(list, month));
}

/**
 * Whether a summary reconciles to the log entries of its month:
 * the per-action counts and the per-operator counts each add up
 * to the summary total, which equals the number of valid entries
 * dated in that month. False for a missing summary.
 */
function validSummaryCounts(summary) {
  if (!summary || !validMonthlyAuditSummaryMonth(summary.month)) return false;
  if (!Number.isSafeInteger(summary.total) || summary.total < 0) return false;
  for (const map of [summary.byAction, summary.byOperator]) {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
    let sum = 0;
    for (const count of Object.values(map)) {
      if (!Number.isSafeInteger(count) || count < 0) return false;
      sum += count;
    }
    if (sum !== summary.total) return false;
  }
  return true;
}

export function monthlyAuditSummaryReconciles(list, summary) {
  if (!validSummaryCounts(summary)) return false;
  const rows = Array.isArray(list) ? list : [];
  let inMonth = 0;
  for (const entry of rows) {
    const row = monthlyAuditSummaryRow(entry);
    if (row && row.month === canonicalMonth(summary.month)) inMonth += 1;
  }
  const byActionTotal = Object.values(summary.byAction ?? {}).reduce((sum, count) => sum + count, 0);
  const byOperatorTotal = Object.values(summary.byOperator ?? {}).reduce((sum, count) => sum + count, 0);
  return summary.total === inMonth && byActionTotal === summary.total && byOperatorTotal === summary.total;
}

/** Plain-words summary: the month, the total, and the counts by action type and by operator. */
export function monthlyAuditSummaryText(summary) {
  if (!validSummaryCounts(summary)) return 'Choose a month to see its audit summary.';
  const label = monthlyAuditSummaryMonthLabel(summary.month);
  if (summary.total === 0) return `${label} — no operator actions logged.`;
  const actionParts = Object.entries(summary.byAction)
    .map(([action, count]) => `${monthlyAuditSummaryActionLabel(action)}: ${count}`);
  const operatorParts = Object.entries(summary.byOperator)
    .map(([operator, count]) => `${operator}: ${count}`);
  const actionWord = summary.total === 1 ? 'action' : 'actions';
  return `${label} — ${summary.total} ${actionWord}: ${actionParts.join(' · ')} — By operator: ${operatorParts.join(' · ')}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * A summary as counts only: one table of counts by action type
 * and one list of counts by operator. No record reference, no
 * customer name, no detail text, and no entry date appears.
 */
export function monthlyAuditSummaryHtml(summary) {
  if (!validSummaryCounts(summary)) return '<p>Choose a month to see its audit summary.</p>';
  const label = monthlyAuditSummaryMonthLabel(summary.month);
  if (summary.total === 0) return `<p>${escapeHtml(label)} — no operator actions logged.</p>`;
  const actionRows = Object.entries(summary.byAction)
    .map(([action, count]) => `<tr><td>${escapeHtml(monthlyAuditSummaryActionLabel(action))}</td><td>${count}</td></tr>`)
    .join('');
  const operatorItems = Object.entries(summary.byOperator)
    .map(([operator, count]) => `<li>${escapeHtml(operator)} — ${count} action${count === 1 ? '' : 's'}</li>`)
    .join('');
  return `<h4>${escapeHtml(label)} — ${summary.total} action${summary.total === 1 ? '' : 's'}</h4>`
    + `<table class="audit-log-table"><thead><tr><th>Action</th><th>Count</th></tr></thead><tbody>${actionRows}</tbody></table>`
    + `<h4>By operator</h4><ul>${operatorItems}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  // Spreadsheet formula guard: a name starting with = + - @ (or a tab/CR
  // before one) must never execute; a plain negative number stays plain.
  if (/^[=+@\t\r]/.test(cell) || (/^-/.test(cell) && !/^-\d+(\.\d+)?$/.test(cell))) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

/** A summary as CSV: one count row per action type and per operator, with a fixed header. */
export function monthlyAuditSummaryCsv(summary) {
  const lines = ['month,section,name,count'];
  if (!validSummaryCounts(summary)) return lines.join('\n');
  const month = canonicalMonth(summary.month);
  for (const [action, count] of Object.entries(summary.byAction)) {
    lines.push([month, 'action', monthlyAuditSummaryActionLabel(action), count].map(csvCell).join(','));
  }
  for (const [operator, count] of Object.entries(summary.byOperator)) {
    lines.push([month, 'operator', operator, count].map(csvCell).join(','));
  }
  return lines.join('\n');
}

/** Fixed filename for one month's summary CSV; empty for a bad month. */
export function monthlyAuditSummaryFilename(month) {
  const canonical = canonicalMonth(month);
  if (!canonical) return '';
  return `monthly-audit-summary-${canonical}.csv`;
}
