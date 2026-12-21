/**
 * loyalty-retention.js — SISP-90: Customer Tenure (12+ Months) Loyalty
 * Badge & At-Risk Churn Alert.
 *
 * Two read-only views over the recorded ledger:
 *   1. A loyalty badge ("👑 1+ Yr Loyal") for every customer whose
 *      tenure reaches 12 whole months — shown on the profile heading
 *      and the customer card (via profile-ui.js's loyaltyBadgeHtml).
 *   2. An "At-Risk Loyal Customer" dashboard panel: a loyal (12+
 *      month) subscriber who is having a bad month — 2+ complaints
 *      logged this month, or 12+ hours of downtime this month — is
 *      exactly the long-term customer a personal check-in can save.
 *
 * STRICTLY READ-ONLY: nothing here writes a record, changes a status
 * or sends a message; the panel rows only open the profile.
 *
 * Data honesty — every figure comes from real recorded fields:
 *   - Tenure: whole calendar months from the recorded connectionDate,
 *     computed by uptime-tracking.js's summarizeProfileAge (the PR
 *     #480 precedent). When no connection date is recorded, the
 *     profile-added date (addedOn) is used and the basis is reported
 *     honestly as 'profile' — a start date is never invented, and a
 *     customer with neither date has NO tenure (never badged, never
 *     flagged). A connection that has ended reports the months it
 *     actually ran (status 'ended').
 *   - Complaints this month: records in the two real ledgers whose
 *     customerId matches — SISP-15 register complaints (month from
 *     reportedAt, the operator-entered Pakistan wall-clock datetime;
 *     falling back to the createdAt instant read in Pakistan time)
 *     and SISP-12 field tickets (createdAt, Pakistan wall clock).
 *     ALL statuses count: the spec says "has >= 2 complaints in the
 *     current month" — a complaint resolved yesterday was still
 *     logged this month. Area-outage register entries carry the
 *     AREA_OUTAGE sentinel id and never match a customer.
 *   - Downtime this month: uptime-tracking.js's buildMonthlyUptime
 *     offline minutes for the current Pakistan month — the union of
 *     the customer's recorded profile incidents and service-status
 *     history (the same stored sources the profile uptime summary
 *     uses), clamped to the connection's lifetime and to "now". The
 *     threshold is 12 hours = 720 unioned minutes.
 *   - Eligibility for the panel: not archived, and serviceStatus
 *     'active' or 'offline' (a manually-offline loyal customer is
 *     precisely a churn risk; 'not-set' customers never really
 *     connected). FREE connections are NOT excluded: loyalty here is
 *     tenure, not fees (unlike SISP-59's ARPU rule) — a free 2-year
 *     connection is still a loyal relationship worth saving.
 *
 * Months are Pakistan calendar months ('YYYY-MM'), matching the app's
 * own month keys. Tests use synthetic data only.
 *
 * Customers loyalty batch guards: Urdu/Arabic digits and padded or
 * datetime-shaped stored dates read honestly instead of dropping the
 * badge; impossible calendar days/times never count as a complaint
 * month; duplicate customer/complaint/ticket rows count once;
 * archived spellings and ended connections stay out of the panel;
 * row text carries no control/bidi forge marks.
 */

import { summarizeProfileAge, buildMonthlyUptime } from './uptime-tracking.js';
import { pakistanMonthOf } from './upsell-optimizer.js';

export const LOYALTY_MIN_TENURE_MONTHS = 12;
export const AT_RISK_MIN_COMPLAINTS_THIS_MONTH = 2;
export const AT_RISK_MIN_DOWNTIME_MINUTES = 12 * 60;

const INVISIBLE_RE = /[\u034f\u061c\u0640\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\u3164\ufe00-\ufe0f\ufeff\uffa0]/g;
const CONTROL_RE = /[\u0000-\u001f\u007f]+/g;

function normalizeDigits(value) {
  return String(value ?? '')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}
function isPlaceholderText(value) {
  const key = cleanText(value).toLowerCase()
    .replace(/^[\s(\[{<"'.,:;!?-]+|[\s)\]}>"'.,:;!?-]+$/g, '').trim();
  return ['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'customer'].includes(key)
    || /^-+$/.test(key) || isCompoundPlaceholder(key);
}
// Compound placeholders ('Unknown Customer', 'No name', 'Untitled',
// 'No note') are placeholders too — but only when EVERY word is a
// placeholder word, so 'Noor Ahmed' or 'Unknown Road Mohalla' (a
// real name/place) is never dropped.
const PLACEHOLDER_TOKENS = new Set(['unknown', 'no', 'not', 'none', 'untitled', 'n/a', 'na', 'null',
  'undefined', 'customer', 'person', 'name', 'place', 'ref', 'record', 'note', 'reason', 'recorded', 'mohalla']);
function isCompoundPlaceholder(key) {
  const tokens = key.split(/[\s\-_/]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => PLACEHOLDER_TOKENS.has(t));
}
// Stored boolean spellings incl. Urdu haan; negations stay false.
function boolSpelling(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const key = cleanText(value).toLowerCase().replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ['true', 'yes', 'on', '1', 'archived', 'disconnected', 'eligible', 'opted out',
    'do not contact', 'deleted', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(key);
}
// Gone variants (isDeleted / deletedAt / merged-into) are not live
// customers; a placeholder deletedAt or a negation keeps the row.
function isGoneRecord(raw) {
  if (boolSpelling(safeGet(raw, 'isDeleted')) || boolSpelling(safeGet(raw, 'deleted'))) return true;
  for (const key of ['deletedAt', 'mergedInto', 'merged-into', 'merged_into']) {
    const v = safeGet(raw, key);
    if (typeof v === 'string' && cleanText(v) && !isPlaceholderText(v)
        && !/^(not|no)\b/i.test(cleanText(v))) return true;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return true;
  }
  return false;
}

function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}

function cleanText(value) {
  const raw = typeof value === 'string' ? value
    : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  return raw.replace(INVISIBLE_RE, '').replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
}

function text(value) {
  const cleaned = cleanText(value);
  return isPlaceholderText(cleaned) ? '' : cleaned;
}

/** Comparable id: padding/invisible/case variants match; bool/object/blank never do. */
function normalizeId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  }
  if (typeof value === 'bigint') {
    return value > 0n && value <= BigInt(Number.MAX_SAFE_INTEGER) ? String(value) : '';
  }
  if (typeof value !== 'string') return '';
  const raw = normalizeDigits(value).replace(INVISIBLE_RE, '').trim();
  // Placeholder identity never matches a complaint or a summary row.
  const placeholder = raw.toLowerCase().replace(/^#+/, '')
    .replace(/^[\s(\[{<"'.,:;!?-]+|[\s)\]}>"'.,:;!?-]+$/g, '').trim();
  if (['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'customer'].includes(placeholder)
      || /^-+$/.test(placeholder) || /^0+$/.test(placeholder)
      || isCompoundPlaceholder(placeholder)) return '';
  // Canonical identity only (display shape never changes): '#C-01',
  // 'c_1', '(7)', '+007', '[C-008]' and 'c.8' are one customer.
  return raw.toLowerCase()
    .replace(/^[\s#+([\{<]+/, '')
    .replace(/[\s)\]}>]+$/, '')
    .replace(/[\s\-_/.+()\[\]{}]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');
}

function normalizeReferenceDate(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return date;
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(normalizeDigits(value).trim())) {
    const date = new Date(normalizeDigits(value).trim().replace(' ', 'T'));
    if (Number.isFinite(date.getTime())) return date;
  }
  return new Date();
}

function daysInMonth(year, month) {
  return [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

function validCalendarDay(year, month, day) {
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/**
 * Stored date field -> strict 'YYYY-MM-DD' when it honestly is one:
 * Urdu digits, padding, a datetime suffix or YYYY/MM/DD all read as the
 * same recorded day. Anything else passes through untouched so the core
 * tenure reader still rejects it.
 */
function normalizeDateField(value) {
  if (typeof value !== 'string') return value;
  const cleaned = normalizeDigits(value).replace(INVISIBLE_RE, '').trim();
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(cleaned);
  if (!match) return value;
  const [, y, m, d, hh, mm, ss, tz] = match;
  if (!validCalendarDay(Number(y), Number(m), Number(d))) return value;
  // An impossible clock/offset suffix is not a recorded start date.
  if (hh !== undefined && (Number(hh) > 23 || Number(mm) > 59 || Number(ss ?? 0) > 59)) return '';
  if (tz && tz !== 'Z') {
    const digits = tz.slice(1).replace(':', '');
    if (Number(digits.slice(0, 2)) > 14 || Number(digits.slice(2)) > 59) return '';
  }
  return `${y}-${m}-${d}`;
}

function isArchivedSpelling(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'archived', '1', 'on', 'disconnected', 'deleted', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(value.replace(INVISIBLE_RE, '').trim().toLowerCase());
}

/** Shallow copy with the date/archived fields the tenure reader consumes normalized. */
function normalizedCustomer(customer) {
  const copy = { ...customer };
  for (const field of ['connectionDate', 'addedOn', 'cancellationDate', 'expiryDate', 'archivedAt']) {
    if (field in copy) copy[field] = normalizeDateField(copy[field]);
  }
  if (isArchivedSpelling(copy.archived)) copy.archived = true;
  return copy;
}

/** 'YYYY-MM' from a month key, a full date, Urdu digits or padding; else ''. */
function normalizeMonthKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const cleaned = normalizeDigits(value).replace(INVISIBLE_RE, '').trim();
  const match = /^(\d{4})[-/.](\d{2})(?:[-/.](\d{2}))?$/.exec(cleaned);
  if (!match) return '';
  const [, y, m, d] = match;
  if (Number(y) < 1 || Number(m) < 1 || Number(m) > 12) return '';
  if (d !== undefined && !validCalendarDay(Number(y), Number(m), Number(d))) return '';
  return `${y}-${m}`;
}

/**
 * Pakistan wall-clock month of a stored datetime string. Impossible
 * days (Feb 30, Dec 32) and times (99:99) are not a month at all.
 */
function wallMonthOf(value) {
  if (typeof value !== 'string') return null;
  const cleaned = normalizeDigits(value).replace(INVISIBLE_RE, '').trim();
  const monthOnly = /^(\d{4})[-/.](\d{2})$/.exec(cleaned);
  if (monthOnly) {
    return Number(monthOnly[1]) >= 1 && Number(monthOnly[2]) >= 1 && Number(monthOnly[2]) <= 12
      ? `${monthOnly[1]}-${monthOnly[2]}` : null;
  }
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(cleaned);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss, tz] = match;
  if (!validCalendarDay(Number(y), Number(m), Number(d))) return null;
  if (hh !== undefined && (Number(hh) > 23 || Number(mm) > 59 || (ss !== undefined && Number(ss) > 59))) return null;
  // Anchored: a garbage suffix or impossible offset (+99:99) is
  // not a complaint month at all.
  if (tz && tz !== 'Z') {
    const digits = tz.slice(1).replace(':', '');
    if (Number(digits.slice(0, 2)) > 14 || Number(digits.slice(2)) > 59) return null;
  }
  return `${y}-${m}`;
}

function instantMonthOf(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return pakistanMonthOf(value);
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? pakistanMonthOf(date) : null;
  }
  if (typeof value !== 'string') return null;
  const cleaned = normalizeDigits(value).replace(INVISIBLE_RE, '').trim();
  // Only an ISO-shaped instant counts: a bare year or free text must not
  // be guessed into a month by Date.parse.
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(cleaned)) return null;
  if (!wallMonthOf(cleaned)) return null;
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(cleaned)) return wallMonthOf(cleaned);
  const parsed = Date.parse(cleaned.replace(' ', 'T'));
  return Number.isFinite(parsed) ? pakistanMonthOf(new Date(parsed)) : null;
}

/**
 * The customer's tenure: whole calendar months + remaining days from
 * the recorded start (connectionDate, else the profile-added date —
 * the basis is always reported). Returns months: null when no honest
 * start exists or the start lies in the future.
 */
export function customerTenure(customer, referenceDate = new Date()) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    return { months: null, days: null, totalDays: null, basis: null, startDate: null, status: 'not-recorded' };
  }
  let age;
  try { age = summarizeProfileAge(normalizedCustomer(customer), normalizeReferenceDate(referenceDate)); }
  catch { return { months: null, days: null, totalDays: null, basis: null, startDate: null, status: 'not-recorded' }; }
  const months = age && typeof age.months === 'number' && Number.isFinite(age.months) && age.months >= 0
    ? Math.floor(age.months) : null;
  if (!age || months === null) {
    return { months: null, days: null, totalDays: null, basis: age?.basis ?? null, startDate: age?.startDate ?? null, status: age?.status ?? 'not-recorded' };
  }
  const guard = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  return { months, days: guard(age.days), totalDays: guard(age.totalDays), basis: age.basis, startDate: age.startDate, status: age.status };
}

/** Tenure + the loyalty verdict for one customer (no ledgers needed). */
export function loyaltyInfoForCustomer(customer, referenceDate = new Date()) {
  const tenure = customerTenure(customer, referenceDate);
  return {
    tenureMonths: tenure.months,
    tenureDays: tenure.days,
    tenureBasis: tenure.basis,
    tenureStartDate: tenure.startDate,
    isLoyal: tenure.months !== null && tenure.months >= LOYALTY_MIN_TENURE_MONTHS
  };
}

/** 'YYYY-MM' a register complaint belongs to (see the header rule). */
export function complaintMonthOf(complaint) {
  if (!complaint || typeof complaint !== 'object') return null;
  const reportedAt = safeGet(complaint, 'reportedAt');
  const reported = wallMonthOf(reportedAt) ?? instantMonthOf(reportedAt);
  if (reported) return reported;
  return instantMonthOf(safeGet(complaint, 'createdAt'));
}

/** 'YYYY-MM' a field ticket belongs to (createdAt is PKT wall clock). */
export function ticketMonthOf(ticket) {
  if (!ticket || typeof ticket !== 'object') return null;
  const createdAt = safeGet(ticket, 'createdAt');
  return wallMonthOf(createdAt) ?? instantMonthOf(createdAt);
}

/**
 * One customer's complaints logged inside one Pakistan month, across
 * the SISP-15 register and the SISP-12 ticket ledger, with the
 * per-source breakdown. A duplicated ledger row (same record id)
 * counts once, so a double-submit never manufactures a bad month.
 */
export function countComplaintsInMonth(customer, { complaints = [], tickets = [] } = {}, month = '') {
  const empty = { total: 0, register: 0, tickets: 0 };
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return empty;
  const monthKey = normalizeMonthKey(month);
  const id = normalizeId(safeGet(customer, 'id'));
  if (!id || !monthKey) return empty;
  const countSource = (rows, monthOf) => {
    const seen = new Set();
    let count = 0;
    for (const row of (Array.isArray(rows) ? rows : [])) {
      if (!row || typeof row !== 'object' || normalizeId(safeGet(row, 'customerId')) !== id) continue;
      if (monthOf(row) !== monthKey) continue;
      const recordId = normalizeId(safeGet(row, 'id'));
      if (recordId) {
        if (seen.has(recordId)) continue;
        seen.add(recordId);
      }
      count += 1;
    }
    return count;
  };
  const register = countSource(complaints, complaintMonthOf);
  const ticketCount = countSource(tickets, ticketMonthOf);
  return { total: register + ticketCount, register, tickets: ticketCount };
}

/**
 * One customer's downtime in one Pakistan month, in whole unioned
 * minutes, from the recorded incidents + service-status history via
 * uptime-tracking's month summary. 0 when the month is malformed.
 */
export function downtimeMinutesInMonth(customer, month, referenceDate = new Date()) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return 0;
  const monthKey = normalizeMonthKey(month);
  if (!monthKey) return 0;
  try {
    const minutes = buildMonthlyUptime(normalizedCustomer(customer), monthKey, normalizeReferenceDate(referenceDate)).offlineMinutes;
    return typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0 ? Math.floor(minutes) : 0;
  } catch {
    return 0;
  }
}

function customerNumberValue(value) {
  if (typeof value === 'bigint') return value > 0n ? Number(value) : 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = normalizeDigits(value).replace(INVISIBLE_RE, '').trim();
    if (/^-?\d+(\.\d+)?$/.test(cleaned)) return Number(cleaned);
  }
  return 0;
}

function evaluateCustomer(customer, { complaints, tickets, month, referenceDate }) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  if (isArchivedSpelling(customer.archived)) return null;
  if (isGoneRecord(customer)) return null;
  const status = typeof customer.serviceStatus === 'string'
    ? customer.serviceStatus.replace(INVISIBLE_RE, '').trim().toLowerCase()
        .replace(/^[\s(\[{<"'.,:;!?-]+|[\s)\]}>"'.,:;!?-]+$/g, '').trim() : 'not-set';
  if (status !== 'active' && status !== 'offline') return null;
  const tenure = customerTenure(customer, referenceDate);
  // A connection that has ended is history, not a churn risk to save.
  if (tenure.status === 'ended' || tenure.months === null || tenure.months < LOYALTY_MIN_TENURE_MONTHS) return null;
  const complaintCounts = countComplaintsInMonth(customer, { complaints, tickets }, month);
  const downtimeMinutes = downtimeMinutesInMonth(customer, month, referenceDate);
  const reasons = [];
  if (complaintCounts.total >= AT_RISK_MIN_COMPLAINTS_THIS_MONTH) reasons.push('complaints');
  if (downtimeMinutes >= AT_RISK_MIN_DOWNTIME_MINUTES) reasons.push('downtime');
  if (reasons.length === 0) return null;
  return {
    customerId: typeof customer.id === 'string' ? cleanText(customer.id)
      : typeof customer.id === 'bigint' ? String(customer.id) : customer.id,
    // Strict customer number like the win-back queue: bracket/plus/
    // Urdu-digit/BigInt spellings read as the number, hex is forged.
    customerNumber: (() => {
      const raw = customer.customerNumber;
      if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) return raw;
      if (typeof raw === 'bigint' && raw > 0n && raw <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(raw);
      if (typeof raw === 'string') {
        const m = /^[\s#+([\{<]*(\d+)[\s)\]}>.]*$/.exec(normalizeDigits(raw).replace(INVISIBLE_RE, '').trim());
        if (m) {
          const n = Number(m[1]);
          if (Number.isSafeInteger(n) && n > 0) return n;
        }
      }
      return null;
    })(),
    customerName: text(customer.name),
    mohalla: text(customer.mohalla),
    tenureMonths: tenure.months,
    tenureBasis: tenure.basis,
    complaintsThisMonth: complaintCounts.total,
    complaintBreakdown: complaintCounts,
    downtimeMinutes,
    downtimeHours: Math.round((downtimeMinutes / 60) * 10) / 10,
    reasons
  };
}

/**
 * All at-risk loyal customers in the ledger for the reference month,
 * worst month first: most complaints, then most downtime, then the
 * longest tenure, then the lowest customer number. Pure, read-only.
 * A duplicated customer row appears once.
 */
export function buildAtRiskLoyalCustomers(state, { complaints = [], tickets = [] } = {}, referenceDate = new Date()) {
  const customers = state && Array.isArray(state.customers) ? state.customers : [];
  if (customers.length === 0) return [];
  const reference = normalizeReferenceDate(referenceDate);
  const ledgers = {
    complaints: Array.isArray(complaints) ? complaints : [],
    tickets: Array.isArray(tickets) ? tickets : [],
    month: pakistanMonthOf(reference),
    referenceDate: reference
  };
  const seen = new Set();
  const out = [];
  for (const customer of customers) {
    const key = customer && typeof customer === 'object' ? normalizeId(safeGet(customer, 'id')) : '';
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    let row;
    try { row = evaluateCustomer(customer, ledgers); } catch { continue; }
    if (row) out.push(row);
  }
  out.sort((a, b) => (b.complaintsThisMonth - a.complaintsThisMonth)
    || (b.downtimeMinutes - a.downtimeMinutes)
    || (b.tenureMonths - a.tenureMonths)
    || (customerNumberValue(a.customerNumber) - customerNumberValue(b.customerNumber)));
  return out;
}

/** One customer's at-risk row, or null when they are not at risk. */
export function atRiskRowForCustomer(state, customer, { complaints = [], tickets = [] } = {}, referenceDate = new Date()) {
  if (!customer) return null;
  const reference = normalizeReferenceDate(referenceDate);
  try {
    return evaluateCustomer(customer, {
      complaints: Array.isArray(complaints) ? complaints : [],
      tickets: Array.isArray(tickets) ? tickets : [],
      month: pakistanMonthOf(reference),
      referenceDate: reference
    });
  } catch { return null; }
}

/** Headline figures for the dashboard panel header. */
export function buildLoyaltySummary(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const seen = new Set();
  let count = 0;
  for (const row of list) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const rawId = safeGet(row, 'customerId');
    // A placeholder id is not a loyal customer; a missing id row
    // still counts once (legacy summary behaviour).
    if (typeof rawId === 'string' && rawId.trim() && !normalizeId(rawId)) continue;
    if (typeof rawId === 'number' && !normalizeId(rawId)) continue;
    const key = normalizeId(rawId);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    count += 1;
  }
  return { count };
}
