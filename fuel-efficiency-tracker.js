/**
 * fuel-efficiency-tracker.js — SISP-112 [P1-HIGH]: Lineman Petrol vs.
 * Field Activity Efficiency Calculator.
 *
 * Problem: petrol is burned every day in the field, but nobody could see
 * what one field job actually costs in fuel, or spot days where petrol
 * was spent with no field work recorded at all.
 *
 * COUNTING DEFINITIONS — only fields that really exist in the data
 * model are used (the SISP-39 scorecard precedents are followed):
 * - Petrol: roznamcha.js (SISP-11) day outflows whose category is the
 *   petrol entry of the app's own ROZNAMCHA_CATEGORIES catalogue
 *   (derived live by matching /petrol/i — never a hardcoded category
 *   list of our own). Roznamcha petrol ALSO mirrors into the Expenses
 *   ledger as an 'Other expenses' row (syncRoznamchaExpenses), so the
 *   Expenses ledger is deliberately NOT read here — counting it would
 *   double every roznamcha rupee, and standalone expense rows carry no
 *   petrol category in this app anyway.
 * - Field Collections: bill payments recorded in the month. Payments
 *   carry no field-vs-office flag (SISP-39 finding), so every recorded
 *   collection counts — Field Mode, Quick Collect and shop collections
 *   all land as bill payments. Voided payments (SISP-34,
 *   isVoidedPayment) are not receipts and never count.
 * - Saad Visits: saad-visits.js log entries dated inside the month
 *   (visitsForMonth semantics: the sanitizer + the visit's own date).
 * - Resolved Tickets: the SISP-39 union rule, team-wide — a resolved
 *   SISP-12 ticket keyed by its linked SISP-15 complaint when it has
 *   one, plus resolved register complaints keyed by their own id, so a
 *   ticket + register pair for the same job counts ONCE, never twice.
 *   Resolution month comes from each record's own resolvedAt.
 * - Unmatched Fuel Day: a date inside the month whose petrol total is
 *   > 0 while that date saw zero field activity (no non-voided payment,
 *   no Saad visit, no ticket/complaint resolution).
 *
 * Read-only calculator: no storage key, no writes, nothing cached.
 * Every figure is derived live from the recorded ledgers on each call.
 * All builders are pure; the dashboard card is rendered by app.js from
 * buildFuelEfficiency + fuelEfficiencyCardHtml.
 */

import { ROZNAMCHA_CATEGORIES, formatRoznamchaPKR, loadRoznamchaDays, sanitizeRoznamchaDays } from './roznamcha.js';
import { loadSaadVisits, sanitizeSaadVisits } from './saad-visits.js';
import { loadTickets, sanitizeTickets } from './complaint-tickets.js';
import { loadComplaints, sanitizeComplaints } from './complaint-register.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { t } from './nav-language.js';

const PAKISTAN_TIME_ZONE = 'Asia/Karachi';
const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Urdu/Arabic-Indic digits typed on a phone keyboard fold to ASCII.
function asciiDigits(value) {
  return String(value).normalize('NFKC')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .replace(/\u066c/g, '').replace(/\u066b/g, '.');
}

// Typed/imported variants fold before any guard reads them: fullwidth
// (NFKC), tatweel and bidi/zero-width marks never smuggle a placeholder
// past the check, and whitespace runs collapse to one space.
function foldText(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u0640\u00ad\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()
    : '';
}
const PLACEHOLDER_KEYS = new Set(['unknown', 'na', 'none', 'null', 'undefined', 'tbd', 'notset', 'نامعلوم']);
function isPlaceholder(value) {
  const key = foldText(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
  return key === '' || PLACEHOLDER_KEYS.has(key);
}
function idKey(value) { return foldText(value).toLowerCase(); }


function flagged(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', 'on', 'y'].includes(foldText(value).toLowerCase());
}

// Strict decimal only: hex ('0x10'), boolean and array coercions never
// become money; comma-grouped and Urdu-digit typing is accepted.
function moneyValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const cleaned = asciiDigits(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function round2(value) {
  return Math.round(moneyValue(value) * 100) / 100;
}

function zonedParts(date) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: PAKISTAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value])
  );
}

/** YYYY-MM in Pakistan time. */
export function fuelMonthNow(referenceDate = new Date()) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const parts = zonedParts(date);
  return `${parts.year}-${parts.month}`;
}

/** A valid YYYY-MM month string, or the current PKT month as fallback. */
export function normalizeFuelMonth(month, referenceDate = new Date()) {
  const cleaned = asciiDigits(String(month || '').trim()).replace(/\//g, '-');
  const match = /^(\d{4})-(\d{1,2})$/.exec(cleaned);
  if (!match) return fuelMonthNow(referenceDate);
  const monthNumber = Number(match[2]);
  return Number(match[1]) >= 1 && monthNumber >= 1 && monthNumber <= 12
    ? `${match[1]}-${String(monthNumber).padStart(2, '0')}`
    : fuelMonthNow(referenceDate);
}

/**
 * The petrol category, derived live from the app's own roznamcha
 * category catalogue (the entry matching /petrol/i). Returns null when
 * the catalogue has no petrol entry — petrol then honestly totals 0.
 */
export function fuelPetrolCategory() {
  const categories = Array.isArray(ROZNAMCHA_CATEGORIES) ? ROZNAMCHA_CATEGORIES : [];
  return categories.find((category) => /petrol/i.test(String(category || ''))) || null;
}

/** PKR rendering shared with the roznamcha surfaces. */
export function formatFuelPKR(value) {
  return formatRoznamchaPKR(value);
}

// A real calendar date only: '2026-12-99' and '2026-02-30' never count
// as activity in a month, and Urdu-digit dates fold to ASCII first.
function realDate(value) {
  const text = asciiDigits(String(value || '').trim());
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return '';
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= limit ? text : '';
}

function monthOfDate(value) {
  const date = realDate(value);
  return date ? date.slice(0, 7) : '';
}

function dateOfDateTime(value) {
  return realDate(String(value || '').slice(0, 10));
}

function monthOfDateTime(value) {
  const date = dateOfDateTime(value);
  return date ? date.slice(0, 7) : '';
}

/**
 * The monthly fuel-efficiency bundle.
 *
 * @param {{state?: object, roznamchaDays?: Array, saadVisits?: Array,
 *   tickets?: Array, complaints?: Array}} sources — live ledgers; any
 *   missing source simply contributes zeros.
 * @param {string} month YYYY-MM
 * @returns {{month: string, petrolCategory: string|null,
 *   petrolTotal: number, petrolDays: Array<{date, amount}>,
 *   fieldCollections: number, fieldCollectionAmount: number,
 *   saadVisits: number, resolvedTickets: number, totalJobs: number,
 *   fuelCostPerJob: number|null,
 *   unmatchedFuelDays: Array<{date, amount}>}}
 *   fuelCostPerJob is null when the month has no field jobs (never a
 *   fabricated 0 or Infinity).
 */
export function buildFuelEfficiency(sources = {}, month, referenceDate = new Date()) {
  const targetMonth = normalizeFuelMonth(month, referenceDate);
  const petrolCategory = fuelPetrolCategory();
  const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
  const state = safe(() => (sources?.state && typeof sources.state === 'object' ? sources.state : {}), {});
  const days = safe(() => sanitizeRoznamchaDays(Array.isArray(sources?.roznamchaDays) ? sources.roznamchaDays : []), []);
  const visits = safe(() => sanitizeSaadVisits(Array.isArray(sources?.saadVisits) ? sources.saadVisits : []), []);
  const tickets = safe(() => sanitizeTickets(Array.isArray(sources?.tickets) ? sources.tickets : []), []);
  const complaints = safe(() => sanitizeComplaints(Array.isArray(sources?.complaints) ? sources.complaints : []), []);

  // Per-date activity presence for the unmatched-day flag.
  const activity = new Map();
  const markActivity = (date, kind) => {
    if (!date) return;
    if (!activity.has(date)) activity.set(date, { collections: 0, visits: 0, resolved: 0 });
    activity.get(date)[kind] += 1;
  };

  // Petrol: roznamcha outflows in the petrol category, per day + total.
  const petrolByDate = new Map();
  for (const day of days) {
    const date = realDate(day.date);
    if (!date || date.slice(0, 7) !== targetMonth) continue;
    let dayPetrol = 0;
    for (const outflow of (day.outflows || [])) {
      if (petrolCategory && outflow.category === petrolCategory) {
        dayPetrol = round2(dayPetrol + moneyValue(outflow.amount));
      }
    }
    // Two records for one date sum; the second never overwrites the first.
    if (dayPetrol > 0) petrolByDate.set(date, round2((petrolByDate.get(date) || 0) + dayPetrol));
  }
  const petrolDays = [...petrolByDate.entries()]
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const petrolTotal = round2(petrolDays.reduce((sum, day) => sum + day.amount, 0));

  // Field Collections: non-voided bill payments dated in the month.
  let fieldCollections = 0;
  let fieldCollectionAmount = 0;
  const customers = safe(() => (Array.isArray(state.customers) ? state.customers : []), []);
  const seenPayments = new Set();
  for (const customer of customers) {
   try {
    if (!customer || typeof customer !== 'object') continue;
    if (flagged(customer.archived) || flagged(customer.deleted)) continue;
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      if (!bill || typeof bill !== 'object') continue;
      if (flagged(bill.archived) || flagged(bill.deleted)) continue;
      for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object') continue;
        if (flagged(payment.archived) || flagged(payment.deleted)) continue;
        if (isVoidedPayment(payment)) continue;
        const date = realDate(payment.date);
        if (!date || date.slice(0, 7) !== targetMonth) continue;
        const amount = moneyValue(payment.amount);
        if (amount <= 0) continue;
        const rawPaymentId = typeof payment.id === 'string' ? payment.id : '';
        const paymentId = rawPaymentId && !isPlaceholder(rawPaymentId) ? idKey(rawPaymentId) : '';
        if (paymentId) {
          if (seenPayments.has(paymentId)) continue;
          seenPayments.add(paymentId);
        }
        fieldCollections += 1;
        fieldCollectionAmount = round2(fieldCollectionAmount + amount);
        markActivity(date, 'collections');
      }
    }
   } catch { /* one damaged customer row never crashes the bundle */ }
  }

  // Saad Visits: log entries dated in the month.
  let saadVisits = 0;
  const seenVisits = new Set();
  for (const visit of visits) {
    const date = realDate(visit.date);
    if (!date || date.slice(0, 7) !== targetMonth) continue;
    const visitId = typeof visit.id === 'string' ? visit.id.trim() : '';
    if (visitId) {
      if (seenVisits.has(visitId)) continue;
      seenVisits.add(visitId);
    }
    saadVisits += 1;
    markActivity(date, 'visits');
  }

  // Resolved Tickets: union of resolved tickets + resolved register
  // complaints (linked pair = one job), per the SISP-39 rule.
  const resolvedKeys = new Set();
  for (const ticket of tickets) {
    if (ticket.status !== 'Resolved') continue;
    if (monthOfDateTime(ticket.resolvedAt) !== targetMonth) continue;
    resolvedKeys.add(ticket.complaintId ? `cmp:${ticket.complaintId}` : `tkt:${ticket.id}`);
    markActivity(dateOfDateTime(ticket.resolvedAt), 'resolved');
  }
  for (const complaint of complaints) {
    if (complaint.status !== 'Resolved') continue;
    if (monthOfDateTime(complaint.resolvedAt) !== targetMonth) continue;
    resolvedKeys.add(`cmp:${complaint.id}`);
    markActivity(dateOfDateTime(complaint.resolvedAt), 'resolved');
  }
  const resolvedTickets = resolvedKeys.size;

  const totalJobs = fieldCollections + saadVisits + resolvedTickets;
  const fuelCostPerJob = totalJobs > 0 ? round2(petrolTotal / totalJobs) : null;

  const unmatchedFuelDays = petrolDays.filter(({ date }) => {
    const day = activity.get(date);
    return !day || (day.collections + day.visits + day.resolved) === 0;
  });

  return {
    month: targetMonth,
    petrolCategory,
    petrolTotal,
    petrolDays,
    fieldCollections,
    fieldCollectionAmount,
    saadVisits,
    resolvedTickets,
    totalJobs,
    fuelCostPerJob,
    unmatchedFuelDays
  };
}

/** Live bundle from the real stores (dashboard wiring + tests). */
export function loadFuelEfficiency(getState, month, referenceDate = new Date()) {
  let state = null;
  try { state = typeof getState === 'function' ? getState() : null; } catch { state = null; }
  return buildFuelEfficiency({
    state,
    roznamchaDays: loadRoznamchaDays(),
    saadVisits: loadSaadVisits(),
    tickets: loadTickets(),
    complaints: loadComplaints()
  }, month, referenceDate);
}

/**
 * Dashboard card body HTML for one monthly bundle (pure; app.js sets
 * it as the card's innerHTML). All strings go through t() — the caller
 * renders with the app's current language.
 */
export function fuelEfficiencyCardHtml(summary, lang = null) {
  const s = summary && typeof summary === 'object' ? summary : {};
  // A hand-built or stale summary never renders negative or NaN figures.
  const count = (value) => {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  };
  const petrolTotal = typeof s.petrolTotal === 'number' && Number.isFinite(s.petrolTotal) && s.petrolTotal > 0
    ? s.petrolTotal
    : 0;
  const perJob = typeof s.fuelCostPerJob === 'number' ? s.fuelCostPerJob : NaN;
  const rows = [
    [t('fuel_petrol_total', lang), formatFuelPKR(petrolTotal)],
    [t('fuel_collections', lang), String(count(s.fieldCollections))],
    [t('fuel_visits', lang), String(count(s.saadVisits))],
    [t('fuel_resolved', lang), String(count(s.resolvedTickets))],
    [t('fuel_total_jobs', lang), String(count(s.totalJobs))],
    [t('fuel_per_job', lang), s.fuelCostPerJob === null || s.fuelCostPerJob === undefined
      || !Number.isFinite(perJob) || perJob < 0
      ? t('fuel_no_jobs', lang)
      : formatFuelPKR(perJob)]
  ];
  const statsHtml = rows
    .map(([label, value]) => `<p><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></p>`)
    .join('');
  const unmatched = (Array.isArray(s.unmatchedFuelDays) ? s.unmatchedFuelDays : [])
    .filter((day) => day && typeof day === 'object' && realDate(day.date)
      && typeof day.amount === 'number' && Number.isFinite(day.amount) && day.amount > 0)
    .map((day) => ({ date: realDate(day.date), amount: round2(day.amount) }));
  const unmatchedHtml = unmatched.length === 0
    ? `<p class="fuel-efficiency-ok">${escapeHtml(t('fuel_unmatched_none', lang))}</p>`
    : `<p class="fuel-efficiency-warn-title">${escapeHtml(t('fuel_unmatched_title', lang))}</p>`
      + '<ul class="fuel-efficiency-unmatched">'
      + unmatched.map((day) => `<li>${escapeHtml(t('fuel_unmatched_row', lang, { date: day.date, amount: formatFuelPKR(day.amount) }))}</li>`).join('')
      + '</ul>';
  const emptyNote = petrolTotal <= 0 && count(s.totalJobs) <= 0
    ? `<p class="fuel-efficiency-empty">${escapeHtml(t('fuel_empty', lang))}</p>`
    : '';
  return `<div class="fuel-efficiency-stats">${statsHtml}</div>${emptyNote}${unmatchedHtml}`;
}
