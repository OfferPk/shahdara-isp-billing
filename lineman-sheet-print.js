/**
 * lineman-sheet-print.js — SISP-55 [P2]: Printable Monthly Zone
 * Defaulter Sheet for Field Linemen
 * ("فیلڈ لائن مین بقایا فہرست پرنٹ").
 *
 * Spec (read-latest.txt, SISP-55 block): "1-Click compact A4 / Thermal
 * printable 'Zone Collection Sheet' grouped by Mohalla/Zone with
 * checkboxes, Bilingual Name (Urdu + Roman), Phone, Pole/Landmark
 * (SISP-32), Package, Arrears, Total Due, and blank signature/
 * cash-received column for offline paper tick-marking on the bike."
 * Test criterion: "Generating the Zone Collection Sheet for 'Barrian'
 * lists only unpaid active Barrian subscribers (excluding active
 * future Waada snoozed customers by default) with accurate totals."
 *
 * This module is a builder + print renderer + dialog controller in the
 * dashboard-top-defaulters.js mould. It writes nothing, mutates
 * nothing, adds no storage keys, and changes NO money logic.
 *
 * Who lands on the sheet (definitions, pinned by
 * tests/lineman-sheet-print.test.js):
 *   1. The defaulter set is exactly calculateTopDefaulters' set
 *      (dashboard-top-defaulters.js): non-archived customers whose
 *      allocation-engine balance (calculatePaymentAllocations — a
 *      voided receipt never counts, SISP-34) is above zero. FREE
 *      connections are excluded there by the owner's rule (they never
 *      owe anything).
 *   2. A customer with a recorded cancellationDate on or before the
 *      reference date is NOT an active subscriber anymore (phase3.js
 *      subscription-exclusion rule) and is excluded.
 *   3. Waada-snoozed customers (SISP-3 tier 'promised': a valid
 *      promiseDate today or in the future) are excluded BY DEFAULT —
 *      the spec's test criterion — and join the sheet only when the
 *      operator ticks "include Waada-snoozed"; their promise date is
 *      then printed on their row. Broken promises (tier 'broken')
 *      stay on the sheet either way.
 *   4. Customers on an active Vacation Hold (SISP-47) stay listed for
 *      their real pre-hold arrears — the Top Defaulters precedent —
 *      badged "On Hold" so the lineman knows the current month is
 *      paused (paused months bill Rs. 0, so no paused amount can
 *      appear in the figures).
 *   5. serviceStatus ('offline' / 'not-set') does NOT exclude a row:
 *      the Field Collection precedent (getPendingCollectionCustomers)
 *      collects from every non-archived debtor, and an offline line
 *      still owes its bill. The status is printed on the row instead.
 *
 * Figures: each row splits the engine's per-month balances into
 * Arrears (unpaid months before the sheet month) and This Month
 * (the sheet month and any later billed month); Total Due is the
 * engine's totalOutstanding. Zone subtotals and the grand total are
 * plain sums of the printed rows, so the paper always adds up.
 *
 * Grouping: canonicalMohalla (phase3.js) — spelling variants and a
 * leading "Mohalla" fold into one zone, exactly like the Mohalla
 * Dashboard and the SISP-54 area bars. Rows inside a zone walk in
 * pole order (numeric-aware, SISP-32's street order), then by name,
 * so the sheet reads like the lineman's route. Zones sort by label,
 * the unassigned group last.
 *
 * Names print bilingual via urdu-names.js bilingualCustomerName
 * (SISP-26: stored Urdu override, else transliteration, Roman always
 * kept). Pole/Landmark prints SISP-32's poleLandmarkDisplay.
 * Grace state prints SISP-38's escalationBadgeLabel (🟢 Grace /
 * 🟠 Final Notice / 🔴 Lock Due; blank before the 5th, when no
 * escalation exists) next to the oldest overdue day count.
 */

import {
  calculateTopDefaulters,
  formatDateYmd,
  escapeHtml
} from './dashboard-top-defaulters.js';
import { canonicalMohalla, pktMonth } from './phase3.js';
import { bilingualCustomerName } from './urdu-names.js';
import { normalizePoleFields, poleLandmarkDisplay } from './pole-landmark-book.js';
import { escalationBadgeLabel } from './reminder-queue.js';
import { WAADA_TIERS } from './waada-queue.js';
import { formatPKR } from './core.js';
import { t } from './nav-language.js';

const MONTH_RE = /^\d{4}-\d{2}$/;
export const ZONE_SHEET_UNASSIGNED_KEY = 'unassigned';
export const ZONE_SHEET_UNASSIGNED_LABEL = 'Unassigned';

// Invisible format / bidi-control characters: never meaningful in a
// zone name, a month, a date or an amount, and a classic way to make
// two visually identical strings compare unequal (or to smuggle a
// filter past a placeholder check).
const INVISIBLE_RE = /[\u0000-\u0008\u000E-\u001F\u007F\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g;
const ZONE_PLACEHOLDERS = new Set([
  '', 'all', 'all zones', 'null', '-', '—', '–', 'unknown', 'unknown zone',
  'unknown mohalla', 'unknown area', 'n/a', 'na', 'not set', 'none',
  'unnamed', 'unassigned', 'no zone', 'not recorded', 'undefined'
]);

/** Placeholder identity for zone/phone/package text: brackets, trailing
 *  dots and hyphen/underscore spellings are still that placeholder. */
function placeholderKey(value) {
  return String(value).normalize('NFKC').toLowerCase().replace(/\u0640/g, '')
    .replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^\((.*)\)$/, '$1').replace(/^\[(.*)\]$/, '$1')
    .replace(/\.+$/, '').trim();
}

/** Real display text, or '' for blank/placeholder values. */
function realText(value) {
  const text = safeText(value).replace(/\s+/g, ' ').trim();
  return text && !ZONE_PLACEHOLDERS.has(placeholderKey(text)) ? text : '';
}

function stripInvisible(value) {
  return value.replace(INVISIBLE_RE, '');
}

/** Urdu (۰-۹), Arabic-Indic (٠-٩) and fullwidth (０-９) digits fold to
 *  ASCII; fullwidth/minus hyphens fold to '-'. Nothing else is touched,
 *  so junk stays junk for the strict parsers below. */
function normalizeDigits(value) {
  return value
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, d => String(d.charCodeAt(0) - 0xFF10))
    .replace(/[\uFF0D\uFE63\u2212]/g, '-');
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Display text for a possibly-hostile field: strings pass, finite
 *  numbers stringify, everything else (bool/object/array/null) falls back. */
function safeText(value, fallback = '') {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'bigint') return String(value);
  return fallback;
}

/** Paise-exact rounding (2dp, half-up for the magnitudes money uses). */
function round2(value) {
  if (!Number.isFinite(value)) return 0;
  if (Math.abs(value) > 9e13) return value;
  return Math.round((value + (value >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
}

/**
 * Strict money parse, or null when the value is not money at all.
 * Numbers must be finite and >= 0. Strings must be a plain or grouped
 * decimal (Western 1,500,000 or lakh 15,00,000 grouping; Urdu /
 * Arabic-Indic / fullwidth digits and separators fold first).
 * Booleans, hex, exponents, 'NaN'/'Infinity', currency words, signed
 * negatives and any other string junk are refused, never coerced.
 */
const MAX_SHEET_AMOUNT = 1_000_000_000_000;

function parseMoneyValue(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > MAX_SHEET_AMOUNT) return null;
    const cents = value * 100;
    const tolerance = Math.max(1e-6, Math.abs(cents) * Number.EPSILON * 4);
    if (Math.abs(cents - Math.round(cents)) > tolerance) return null;
    return round2(value);
  }
  if (typeof value !== 'string') return null;
  const cleaned = normalizeDigits(stripInvisible(value).trim())
    .replace(/\u066C/g, ',')
    .replace(/\u066B/g, '.')
    .replace(/\uFF0C/g, ',')
    .replace(/\uFF0E/g, '.');
  const grouped = /^\+?(?:(?:\d{1,3}(?:,\d{3})+)|(?:\d{1,2}(?:,\d{2})*,\d{3})|\d+)(?:\.(\d+))?$/;
  const match = grouped.exec(cleaned);
  if (!match && !/^\+?\.(\d+)$/.test(cleaned)) return null;
  const fraction = match?.[1] ?? /^\+?\.(\d+)$/.exec(cleaned)?.[1] ?? '';
  if (fraction.length > 2 && /[1-9]/.test(fraction.slice(2))) return null;
  const parsed = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= MAX_SHEET_AMOUNT
    ? round2(parsed) : null;
}

function moneyOrZero(value) {
  return parseMoneyValue(value) ?? 0;
}

/**
 * Strict sheet-month parse: string only, trimmed, Urdu/fullwidth
 * digits folded, exactly YYYY-MM with month 01-12 and year >= 1.
 * Returns the normalized 'YYYY-MM' or null (caller falls back).
 */
function normalizeMonthValue(value) {
  if (typeof value !== 'string') return null;
  const cleaned = normalizeDigits(stripInvisible(value).trim())
    .replace(/^(\d{4})\/(\d{2})$/, '$1-$2');
  if (!MONTH_RE.test(cleaned)) return null;
  const year = Number(cleaned.slice(0, 4));
  const month = Number(cleaned.slice(5, 7));
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return cleaned;
}

/**
 * Strict real-date parse for cancellationDate. String only (booleans,
 * arrays, numbers and objects are refused outright, so a toString
 * trick cannot cancel a subscriber). Accepts 'YYYY-MM-DD' and a
 * datetime whose date part is taken ('YYYY-MM-DD[T ]HH:MM[:SS[.fff]]
 * [Z|±HH:MM]'), with Urdu/fullwidth digits folded. Impossible dates
 * (2026-02-30, month 13), year 0000 and trailing junk are refused.
 * Returns normalized 'YYYY-MM-DD' or null; null means NOT cancelled,
 * so a garbage cancellationDate never drops a defaulter off the sheet.
 */
function parseStrictDateYmd(value) {
  if (typeof value !== 'string') return null;
  const cleaned = normalizeDigits(stripInvisible(value).trim())
    .replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3');
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:(?:[Tt]|\s+)(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:\s*(?:[Zz]|([+-])(\d{2}):?(\d{2})))?)?$/.exec(cleaned);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return null;
  if (match[4] !== undefined) {
    if (Number(match[4]) > 23 || Number(match[5]) > 59) return null;
    if (match[6] !== undefined && Number(match[6]) > 59) return null;
    if (match[8] !== undefined && (Number(match[8]) > 14 || Number(match[9]) > 59)) return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Canonical identity for customer/engine ids: numeric 1 and ' 1 '
 *  are the same customer; bool/object/array/blank ids have none. */
function canonicalId(id) {
  let text = '';
  if (typeof id === 'string') text = id;
  else if (typeof id === 'number' && Number.isSafeInteger(id)) text = String(id);
  else if (typeof id === 'bigint') text = String(id);
  else return null;
  text = normalizeDigits(stripInvisible(text.normalize('NFKC'))).replace(/\u0640/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
  if (!text || ZONE_PLACEHOLDERS.has(placeholderKey(text))) return null;
  const numeric = /^([+-]?)(\d+)(?:\.0+)?$/.exec(text);
  if (numeric) {
    const digits = numeric[2].replace(/^0+(?=\d)/, '');
    if (digits === '0') return '0';
    return `${numeric[1] === '-' ? '-' : ''}${digits}`;
  }
  return text;
}

/** Zone text cleanup: string-only, fullwidth folded (NFKC), invisible
 *  / bidi characters stripped, whitespace collapsed. Null otherwise. */
function cleanZoneText(value) {
  if (typeof value !== 'string') return null;
  return stripInvisible(value.normalize('NFKC')).replace(/\u0640/g, '')
    .replace(/\s+/g, ' ').trim();
}

function isZonePlaceholder(cleaned) {
  return cleaned === null || ZONE_PLACEHOLDERS.has(placeholderKey(cleaned));
}

function canonicalZone(cleaned) {
  try {
    const canon = canonicalMohalla(cleaned);
    if (canon && typeof canon.key === 'string' && canon.key) {
      return {
        key: canon.key,
        label: typeof canon.label === 'string' && canon.label ? canon.label : cleaned
      };
    }
  } catch {
    // A hostile zone string must never break the sheet; fall through.
  }
  return null;
}

/** Canonical zone identity for a raw mohalla/area value. */
function zoneIdentity(rawValue) {
  const cleaned = cleanZoneText(rawValue);
  if (!isZonePlaceholder(cleaned)) {
    const canon = canonicalZone(cleaned);
    if (canon) return canon;
  }
  return { key: ZONE_SHEET_UNASSIGNED_KEY, label: ZONE_SHEET_UNASSIGNED_LABEL };
}

/** First usable zone text on a customer: a placeholder mohalla
 *  ('unknown', '-', ...) does not shadow a real area, and vice versa. */
function customerZoneText(customer) {
  for (const raw of [customer.mohalla, customer.area]) {
    const cleaned = cleanZoneText(raw);
    if (!isZonePlaceholder(cleaned)) return cleaned;
  }
  return '';
}

/** Normalizes the caller's zone argument ('all', a label, or a key).
 *  String-only: numbers, booleans, arrays and objects mean 'all',
 *  as do the placeholders null / '-' / '—' / 'unknown'. */
function normalizeZoneFilter(zone) {
  const cleaned = cleanZoneText(zone);
  if (isZonePlaceholder(cleaned)) return 'all';
  const canon = canonicalZone(cleaned);
  return canon ? canon.key : cleaned;
}

/** Street order inside a zone: pole number (numeric-aware), then name —
 *  the SISP-32 cheat-sheet order, so the sheet follows the route. */
function compareSheetRows(a, b) {
  const poleA = safeText(a.poleNumber);
  const poleB = safeText(b.poleNumber);
  if (poleA && !poleB) return -1;
  if (!poleA && poleB) return 1;
  if (poleA && poleB) {
    const byPole = poleA.localeCompare(poleB, undefined, { numeric: true, sensitivity: 'accent' });
    if (byPole !== 0) return byPole;
  }
  return safeText(a.name).localeCompare(safeText(b.name), undefined, { sensitivity: 'accent' });
}

function emptyTotals() {
  return { count: 0, arrears: 0, currentMonthDue: 0, totalDue: 0 };
}

function addToTotals(totals, row) {
  totals.count += 1;
  totals.arrears = round2(totals.arrears + moneyOrZero(row.arrears));
  totals.currentMonthDue = round2(totals.currentMonthDue + moneyOrZero(row.currentMonthDue));
  totals.totalDue = round2(totals.totalDue + moneyOrZero(row.totalDue));
}

/** A record whose fields can actually be read: one throwing-getter
 *  customer drops alone instead of emptying the whole sheet. */
function recordReadable(record) {
  try {
    for (const key of Object.keys(record)) void record[key];
    const bills = Array.isArray(record.bills) ? record.bills : [];
    for (const bill of bills) {
      if (!isRecord(bill)) continue;
      for (const key of Object.keys(bill)) void bill[key];
      const payments = Array.isArray(bill.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (!isRecord(payment)) continue;
        for (const key of Object.keys(payment)) void payment[key];
      }
    }
    return true;
  } catch { return false; }
}

/**
 * Builds the Zone Collection Sheet model.
 *
 * @param {Object} state - Full application state
 * @param {Object} [options]
 * @param {string} [options.zone='all'] - Canonical mohalla label/key
 *   (e.g. 'Barrian') or 'all' for every zone.
 * @param {string} [options.month] - Sheet month 'YYYY-MM'; defaults to
 *   the reference date's PKT month. Splits Arrears vs This Month.
 * @param {Date} [options.referenceDate=new Date()]
 * @param {boolean} [options.includeWaadaSnoozed=false] - Include
 *   customers with an active future Waada promise (excluded by default).
 * @returns {Object} Sheet model: zones[] with rows + totals, grand
 *   totals, and the exclusion counts for transparency.
 */
export function buildZoneDefaulterSheet(state, options = {}) {
  const opts = isRecord(options) ? options : {};
  const {
    zone = 'all',
    month = null,
    referenceDate = new Date(),
    includeWaadaSnoozed = false
  } = opts;
  // Only the boolean true opts snoozed customers in: 'true', 1 and
  // other truthy junk keep the spec default (excluded).
  const includeWaada = includeWaadaSnoozed === true;
  const ref = referenceDate instanceof Date && !isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  let refYmd = null;
  try {
    refYmd = parseStrictDateYmd(safeText(formatDateYmd(ref)));
  } catch {
    refYmd = null;
  }
  if (!refYmd) refYmd = ref.toISOString().slice(0, 10);
  let pkt = null;
  try {
    pkt = normalizeMonthValue(pktMonth(ref));
  } catch {
    pkt = null;
  }
  const sheetMonth = normalizeMonthValue(month) || pkt || refYmd.slice(0, 7);
  const zoneFilter = normalizeZoneFilter(zone);

  // Never-throw convention (collection-forecaster.js): a malformed
  // customers field is normalized before the engine sees the state,
  // and null / non-object entries never reach it either.
  let rawCustomers = [];
  try { rawCustomers = Array.isArray(state?.customers) ? state.customers : []; }
  catch { rawCustomers = []; }
  const safeCustomers = rawCustomers.filter((customer) => isRecord(customer) && recordReadable(customer));
  const safeState = {
    ...(isRecord(state) ? state : {}),
    customers: safeCustomers
  };
  let data = null;
  try {
    data = calculateTopDefaulters(safeState, {
      referenceDate: ref,
      limit: 0,
      minOutstanding: 1
    });
  } catch {
    data = null;
  }
  const accounts = Array.isArray(data?.accounts) ? data.accounts : [];

  // Canonical ids (numeric 1 === '1' === ' 1 '); duplicate customers
  // are first-wins so a later copy cannot move or cancel the row.
  const customersById = new Map();
  for (const customer of safeCustomers) {
    const key = canonicalId(customer.id);
    if (key !== null && !customersById.has(key)) customersById.set(key, customer);
  }

  let excludedWaadaCount = 0;
  let excludedCancelledCount = 0;
  const groups = new Map();
  const seenAccountIds = new Set();

  for (const row of accounts) {
    if (!isRecord(row)) continue;
    // Duplicate engine accounts dedupe by canonical id, first wins,
    // before any counting so exclusions are never double-counted.
    const accountKey = canonicalId(row.id);
    if (accountKey === null || seenAccountIds.has(accountKey)) continue;
    seenAccountIds.add(accountKey);
    const customer = customersById.get(accountKey);
    if (!customer) continue;

    // Zone first: exclusion counts describe the sheet being built,
    // so another zone's cancelled / snoozed customers never inflate them.
    const identity = zoneIdentity(customerZoneText(customer));
    if (zoneFilter !== 'all' && identity.key !== zoneFilter) continue;

    // Definition 2: a cancelled subscription is no longer active.
    // Only a strict real date on/before the reference date cancels;
    // garbage (bool, array, impossible date, year 0000) is kept.
    const cancellationYmd = parseStrictDateYmd(customer.cancellationDate);
    if (cancellationYmd && cancellationYmd <= refYmd) {
      excludedCancelledCount += 1;
      continue;
    }
    // Definition 3: future-Waada (snoozed) customers rest by default.
    if (!includeWaada && row.waadaTier === WAADA_TIERS.PROMISED) {
      excludedWaadaCount += 1;
      continue;
    }

    let arrears = 0;
    let currentMonthDue = 0;
    const unpaidMonthLabels = [];
    const unpaidEntries = Array.isArray(row.unpaidMonths) ? row.unpaidMonths : [];
    for (const unpaid of unpaidEntries) {
      if (!isRecord(unpaid)) continue;
      const amount = moneyOrZero(unpaid.balanceDue);
      const entryMonth = normalizeMonthValue(unpaid.month);
      if (entryMonth) unpaidMonthLabels.push(entryMonth);
      // A valid month before the sheet month is arrears. An invalid
      // month counts as current (the pre-existing lexicographic
      // behaviour), so its money is never dropped from the totals;
      // only its label is omitted from the strict month list.
      if (entryMonth && entryMonth < sheetMonth) arrears = round2(arrears + amount);
      else currentMonthDue = round2(currentMonthDue + amount);
    }
    // Engine total when it is real money; otherwise the row's own
    // split, so the paper still adds up.
    const totalDue = parseMoneyValue(row.totalOutstanding) ?? round2(arrears + currentMonthDue);

    let poleNumber = '';
    try {
      const pole = normalizePoleFields(customer);
      poleNumber = safeText(isRecord(pole) ? pole.poleNumber : '');
    } catch {
      poleNumber = '';
    }
    const name = safeText(row.name) || safeText(customer.name);
    let bilingualName = name;
    try {
      bilingualName = safeText(bilingualCustomerName(customer), name) || name;
    } catch {
      bilingualName = name;
    }
    let poleLandmark = '';
    try {
      poleLandmark = safeText(poleLandmarkDisplay(customer));
    } catch {
      poleLandmark = '';
    }
    let escalationLabel = '';
    try {
      escalationLabel = safeText(escalationBadgeLabel(row.escalationStage));
    } catch {
      escalationLabel = '';
    }
    const customerNumber = [row.customerNumber, customer.customerNumber]
      .find(v => (typeof v === 'string' && v.trim()) || (typeof v === 'number' && Number.isFinite(v)))
      ?? null;
    const sheetRow = {
      id: row.id,
      customerNumber,
      name,
      bilingualName,
      phone: realText(row.phone) || realText(customer.phone) || realText(customer.alternatePhone),
      poleNumber,
      poleLandmark,
      packageName: realText(row.package) || realText(customer.packageName)
        || realText(customer.package) || realText(customer.packageSpeed),
      arrears,
      currentMonthDue,
      totalDue,
      unpaidMonths: unpaidMonthLabels,
      oldestOverdueDays: typeof row.oldestOverdueDays === 'number'
        && Number.isFinite(row.oldestOverdueDays) && row.oldestOverdueDays > 0
        ? Math.trunc(row.oldestOverdueDays)
        : 0,
      escalationStage: row.escalationStage,
      escalationLabel,
      waadaTier: row.waadaTier,
      promiseDate: safeText(row.promiseDate),
      vacationHold: row.vacationHold,
      serviceStatus: row.serviceStatus
    };

    if (!groups.has(identity.key)) {
      groups.set(identity.key, { key: identity.key, label: identity.label, rows: [], totals: emptyTotals() });
    }
    const group = groups.get(identity.key);
    group.rows.push(sheetRow);
    addToTotals(group.totals, sheetRow);
  }

  const zones = [...groups.values()]
    .map(group => ({ ...group, rows: [...group.rows].sort(compareSheetRows) }))
    .sort((a, b) => {
      if (a.key === ZONE_SHEET_UNASSIGNED_KEY) return 1;
      if (b.key === ZONE_SHEET_UNASSIGNED_KEY) return -1;
      return safeText(a.label).localeCompare(safeText(b.label), undefined, { sensitivity: 'accent' });
    });

  const totals = emptyTotals();
  for (const group of zones) {
    totals.count += group.totals.count;
    totals.arrears = round2(totals.arrears + group.totals.arrears);
    totals.currentMonthDue = round2(totals.currentMonthDue + group.totals.currentMonthDue);
    totals.totalDue = round2(totals.totalDue + group.totals.totalDue);
  }

  return {
    month: sheetMonth,
    referenceDateYmd: refYmd,
    zoneFilter,
    includeWaadaSnoozed: includeWaada,
    zones,
    totals,
    excludedWaadaCount,
    excludedCancelledCount
  };
}

/**
 * Zone picker options: every zone that currently has sheet rows under
 * the same exclusion rules, with counts — used by the dialog's select.
 */
export function listZoneSheetZones(state, options = {}) {
  const { referenceDate = new Date(), includeWaadaSnoozed = false } = isRecord(options) ? options : {};
  const sheet = buildZoneDefaulterSheet(state, {
    zone: 'all',
    referenceDate,
    includeWaadaSnoozed: includeWaadaSnoozed === true
  });
  return sheet.zones.map(group => ({
    key: group.key,
    label: group.label,
    count: group.totals.count,
    totalDue: group.totals.totalDue
  }));
}

/**
 * Print guards. A hand-built or corrupted sheet must never inject
 * markup or print NaN/Infinity/undefined: counts and amounts accept
 * only real finite numbers (strings — hex included — booleans, NaN
 * and Infinity all become 0, shown as '—' exactly where a genuine
 * zero already prints '—'), and every interpolated value is escaped.
 */
function safeCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.trunc(value)
    : 0;
}

function safePrintAmount(value) {
  return typeof value === 'number' && Number.isFinite(value)
    && Math.abs(value) <= MAX_SHEET_AMOUNT ? round2(value) : 0;
}

function formatPrintAmount(value) {
  return escapeHtml(safePrintAmount(value).toLocaleString('en-US'));
}

function formatPrintAmountOrDash(value) {
  const amount = safePrintAmount(value);
  return amount === 0 ? '—' : escapeHtml(amount.toLocaleString('en-US'));
}

function formatPrintCount(value) {
  return escapeHtml(String(safeCount(value)));
}

/** '#42' text for a row; a missing/hostile number prints '#—',
 *  never '#undefined'. Caller escapes. */
function customerNumberText(row) {
  const value = isRecord(row) ? row.customerNumber : null;
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '—';
}

function printTotals(totals) {
  return isRecord(totals) ? totals : emptyTotals();
}

function printZones(sheet) {
  let zones = [];
  try { zones = Array.isArray(sheet?.zones) ? sheet.zones : []; } catch { zones = []; }
  const out = [];
  for (const group of zones) {
    try {
      if (!isRecord(group)) continue;
      out.push({
        label: safeText(group.label),
        rows: Array.isArray(group.rows)
          ? group.rows.filter((row) => isRecord(row) && recordReadable(row)) : [],
        totals: printTotals(group.totals)
      });
    } catch { /* damaged zone only */ }
  }
  return out;
}

function statusCellText(row, lang) {
  const safeRow = isRecord(row) ? row : {};
  const parts = [];
  const escalationLabel = safeText(safeRow.escalationLabel);
  if (escalationLabel) parts.push(escalationLabel);
  const days = safeCount(safeRow.oldestOverdueDays);
  if (days > 0) {
    parts.push(t('zsheet_days_overdue', lang, { days }));
  }
  const promiseDate = safeText(safeRow.promiseDate);
  if (safeRow.waadaTier === WAADA_TIERS.PROMISED && promiseDate) {
    parts.push(t('zsheet_waada_on', lang, { date: promiseDate }));
  }
  if (safeRow.vacationHold === 'active') parts.push(t('zsheet_on_hold', lang));
  return parts.join(' · ');
}

/**
 * Generates the printable Zone Collection Sheet document (A4 or 80mm
 * thermal). Paper output follows the app's print conventions (the
 * Top Defaulters print): a standalone HTML document, black on white.
 * Labels follow the requested language via t(); customer names always
 * print bilingual (Urdu + Roman) per the spec.
 *
 * @param {Object} params
 * @param {Object} params.sheet - Output of buildZoneDefaulterSheet
 * @param {string} [params.format='a4'] - 'a4' or 'thermal'
 * @param {string} [params.lang] - 'en' or 'ur' (defaults to app language)
 * @returns {string} HTML document string
 */
export function generateZoneSheetPrintHtml(params = {}) {
  const { sheet, format: rawFormat = 'a4', lang: rawLang = null } = isRecord(params) ? params : {};
  const format = typeof rawFormat === 'string'
    && rawFormat.normalize('NFKC').trim().toLowerCase() === 'thermal' ? 'thermal' : 'a4';
  const langKey = typeof rawLang === 'string'
    ? rawLang.normalize('NFKC').trim().toLowerCase().split(/[-_]/)[0] : '';
  const lang = langKey === 'ur' || langKey === 'en' ? langKey : null;
  const safeSheet = isRecord(sheet) ? sheet : {};
  const zones = printZones(safeSheet);
  const totals = printTotals(safeSheet.totals);
  const month = safeText(safeSheet.month);
  // Escaped before t() interpolates it, so a hostile date string
  // cannot ride the translation template into the document.
  const dateStr = escapeHtml(safeText(safeSheet.referenceDateYmd));
  const zoneScope = typeof safeSheet.zoneFilter === 'string' && safeSheet.zoneFilter && safeSheet.zoneFilter !== 'all'
    ? (zones[0]?.label || '')
    : t('zsheet_all_zones', lang);

  if (format === 'thermal') {
    const zoneBlocks = zones.map(group => {
      const items = group.rows.map(row => `
      <div style="border-bottom:1px dashed #444; padding:4px 0; font-size:11px;">
        <div style="font-weight:bold;">☐ #${escapeHtml(customerNumberText(row))} ${escapeHtml(safeText(row.bilingualName) || safeText(row.name))}</div>
        <div style="font-size:10px;">${escapeHtml(safeText(row.phone) || '—')} · ${escapeHtml(safeText(row.poleLandmark))}</div>
        <div style="font-size:10px;">${t('zsheet_col_arrears', lang)} ${formatPrintAmount(row.arrears)} · ${t('zsheet_col_this_month', lang)} ${formatPrintAmount(row.currentMonthDue)}</div>
        <div style="display:flex; justify-content:space-between; font-weight:bold;">
          <span>${t('zsheet_col_total', lang)}</span><span>PKR ${formatPrintAmount(row.totalDue)}</span>
        </div>
        ${statusCellText(row, lang) ? `<div style="font-size:9px; color:#333;">${escapeHtml(statusCellText(row, lang))}</div>` : ''}
        <div style="font-size:10px; margin-top:2px;">${t('zsheet_col_cash', lang)}: ____________ ${t('zsheet_col_sign', lang)}: ________</div>
      </div>`).join('');
      return `
      <div style="border-top:2px solid #000; margin-top:6px; padding-top:4px;">
        <div style="font-weight:bold; font-size:12px;">${escapeHtml(group.label)} (${formatPrintCount(group.totals.count)})</div>
        ${items}
        <div class="kpi"><span>${t('zsheet_zone_total', lang)}:</span><span>PKR ${formatPrintAmount(group.totals.totalDue)}</span></div>
      </div>`;
    }).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Zone Collection Sheet — Thermal</title>
        <style>
          @page { size: 80mm auto; margin: 0; }
          body { font-family: monospace; width: 80mm; margin: 0; padding: 6px; font-size: 11px; color:#000; }
          .head { text-align: center; border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 6px; }
          .kpi { display: flex; justify-content: space-between; font-weight: bold; margin: 2px 0; }
        </style>
      </head>
      <body>
        <div class="head">
          <h3 style="margin:0;">SHAHDARA FIBER NET</h3>
          <div style="font-weight:bold;">ZONE COLLECTION SHEET · زون کلیکشن شیٹ</div>
          <div>${escapeHtml(zoneScope)} · ${escapeHtml(month)}</div>
          <div>${t('zsheet_generated_on', lang, { date: dateStr })}</div>
        </div>
        <div class="kpi"><span>${t('zsheet_col_customer', lang)}:</span><span>${formatPrintCount(totals.count)}</span></div>
        <div class="kpi"><span>${t('zsheet_grand_total', lang)}:</span><span>PKR ${formatPrintAmount(totals.totalDue)}</span></div>
        ${zoneBlocks || `<div style="text-align:center; padding:8px;">${t('zsheet_empty', lang)}</div>`}
        <div style="text-align:center; margin-top:8px; font-size:9px; border-top:1px solid #000; padding-top:4px;">
          *** FIELD COLLECTION SHEET · ${escapeHtml(month)} ***
        </div>
      </body>
      </html>
    `;
  }

  // A4 — one section per zone, compact rows with big names/amounts and
  // blank cash-received + signature columns for paper tick-marking.
  const zoneSections = zones.map(group => {
    const rows = group.rows.map((row, index) => `
      <tr>
        <td class="cb"><span class="box"></span></td>
        <td class="num">${index + 1}</td>
        <td class="cust"><strong>#${escapeHtml(customerNumberText(row))} ${escapeHtml(safeText(row.bilingualName) || safeText(row.name))}</strong><br><small>${escapeHtml(safeText(row.packageName))}</small></td>
        <td>${escapeHtml(safeText(row.phone) || '—')}</td>
        <td>${escapeHtml(safeText(row.poleLandmark))}</td>
        <td class="amt">${formatPrintAmountOrDash(row.arrears)}</td>
        <td class="amt">${formatPrintAmountOrDash(row.currentMonthDue)}</td>
        <td class="amt total">PKR ${formatPrintAmount(row.totalDue)}</td>
        <td class="status">${escapeHtml(statusCellText(row, lang))}</td>
        <td class="blank"></td>
        <td class="blank"></td>
      </tr>`).join('');
    return `
    <section class="zone">
      <h2>${escapeHtml(group.label)} <span class="zone-meta">· ${formatPrintCount(group.totals.count)} ${t('zsheet_col_customer', lang)} · ${t('zsheet_zone_total', lang)}: PKR ${formatPrintAmount(group.totals.totalDue)}</span></h2>
      <table>
        <thead>
          <tr>
            <th class="cb">✓</th>
            <th class="num">#</th>
            <th>${t('zsheet_col_customer', lang)}</th>
            <th>${t('zsheet_col_phone', lang)}</th>
            <th>${t('zsheet_col_pole', lang)}</th>
            <th class="amt">${t('zsheet_col_arrears', lang)}</th>
            <th class="amt">${t('zsheet_col_this_month', lang)}</th>
            <th class="amt">${t('zsheet_col_total', lang)}</th>
            <th>${t('zsheet_col_status', lang)}</th>
            <th>${t('zsheet_col_cash', lang)}</th>
            <th>${t('zsheet_col_sign', lang)}</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr class="subtotal">
            <td colspan="5">${t('zsheet_zone_total', lang)} — ${escapeHtml(group.label)}</td>
            <td class="amt">${formatPrintAmount(group.totals.arrears)}</td>
            <td class="amt">${formatPrintAmount(group.totals.currentMonthDue)}</td>
            <td class="amt total">PKR ${formatPrintAmount(group.totals.totalDue)}</td>
            <td colspan="3"></td>
          </tr>
        </tbody>
      </table>
    </section>`;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Zone Collection Sheet — ${escapeHtml(month)}</title>
      <style>
        @page { size: A4; margin: 10mm; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; color: #111; font-size: 11px; line-height: 1.35; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 10px; }
        .brand { font-size: 18px; font-weight: 800; }
        .title { font-size: 14px; font-weight: 700; }
        .meta { font-size: 11px; text-align: right; }
        .zone { margin-bottom: 14px; }
        .zone h2 { font-size: 14px; margin: 0 0 4px; border-bottom: 1px solid #000; padding-bottom: 2px; }
        .zone-meta { font-weight: 600; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #999; padding: 4px 5px; text-align: left; vertical-align: top; }
        th { background: #eee; font-size: 10px; }
        td.cust strong { font-size: 12.5px; }
        td.amt, th.amt { text-align: right; white-space: nowrap; }
        td.total { font-weight: 800; font-size: 12px; }
        td.status { font-size: 10px; }
        td.cb, th.cb { text-align: center; width: 18px; }
        td.num, th.num { text-align: center; width: 20px; }
        td.blank { min-width: 62px; }
        .box { display: inline-block; width: 12px; height: 12px; border: 1.5px solid #000; border-radius: 2px; }
        tr.subtotal td { background: #f3f3f3; font-weight: 700; }
        .grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; border-top: 2px solid #000; padding-top: 6px; margin-top: 4px; }
        .signatures { display: flex; justify-content: space-between; margin-top: 26px; font-size: 11px; gap: 18px; }
        .empty { text-align: center; padding: 22px; font-size: 12px; }
        @media print { .zone { break-inside: avoid-page; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="brand">SHAHDARA FIBER NET</div>
          <div class="title">Zone Collection Sheet · زون کلیکشن شیٹ · فیلڈ لائن مین بقایا فہرست</div>
          <div>${escapeHtml(zoneScope)} · ${escapeHtml(month)}</div>
        </div>
        <div class="meta">
          <div>${t('zsheet_generated_on', lang, { date: dateStr })}</div>
          <div>${formatPrintCount(totals.count)} ${t('zsheet_col_customer', lang)}</div>
        </div>
      </div>
      ${zoneSections || `<div class="empty">${t('zsheet_empty', lang)}</div>`}
      <div class="grand">
        <span>${t('zsheet_grand_total', lang)}</span>
        <span>${t('zsheet_col_arrears', lang)} PKR ${formatPrintAmount(totals.arrears)} · ${t('zsheet_col_this_month', lang)} PKR ${formatPrintAmount(totals.currentMonthDue)} · ${t('zsheet_col_total', lang)} PKR ${formatPrintAmount(totals.totalDue)}</span>
      </div>
      <div class="signatures">
        <div>${t('zsheet_sign_lineman', lang)}: _______________________</div>
        <div>${t('zsheet_sign_cash', lang)}: _______________________</div>
        <div>${t('zsheet_sign_owner', lang)}: _______________________</div>
      </div>
    </body>
    </html>
  `;
}

/**
 * Controller for the Zone Collection Sheet dialog (opened from the
 * Top Defaulters modal). Mirrors setupTopDefaultersModal's wiring
 * style: returns null when there is no DOM or no dialog markup.
 *
 * @param {Object|Function} getState - State object or () => state
 * @param {Object} [options]
 * @param {Function} [options.onToast]
 * @returns {Object|null} Controller { open, close, refresh, getSheet }
 */
export function setupZoneSheetDialog(getState, options = {}) {
  const { onToast = null } = isRecord(options) ? options : {};
  if (typeof document === 'undefined') return null;
  const dialog = document.getElementById('zoneSheetDialog');
  if (!dialog) return null;

  const readState = () => (typeof getState === 'function' ? getState() : getState);
  const openBtn = document.getElementById('topDefaultersZoneSheetBtn');
  const closeBtn = document.getElementById('zoneSheetCloseBtn');
  const closeSecondaryBtn = document.getElementById('zoneSheetCloseBtn2');
  const zoneSelect = document.getElementById('zoneSheetZoneSelect');
  const waadaToggle = document.getElementById('zoneSheetWaadaToggle');
  const monthText = document.getElementById('zoneSheetMonthText');
  const preview = document.getElementById('zoneSheetPreview');
  const printA4Btn = document.getElementById('zoneSheetPrintA4Btn');
  const printThermalBtn = document.getElementById('zoneSheetPrintThermalBtn');

  let currentSheet = null;

  const render = () => {
    const includeWaadaSnoozed = waadaToggle?.checked === true;
    // Repopulate the picker from the zones that currently have rows so
    // it can never offer an empty zone; keep the operator's selection.
    if (zoneSelect) {
      const previous = zoneSelect.value || 'all';
      const zones = listZoneSheetZones(readState(), { includeWaadaSnoozed });
      zoneSelect.innerHTML = '';
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = t('zsheet_all_zones');
      zoneSelect.appendChild(allOpt);
      zones.forEach(z => {
        const opt = document.createElement('option');
        opt.value = z.key;
        opt.textContent = `${z.label} (${z.count})`;
        zoneSelect.appendChild(opt);
      });
      zoneSelect.value = [...zoneSelect.options].some(o => o.value === previous) ? previous : 'all';
    }

    currentSheet = buildZoneDefaulterSheet(readState(), {
      zone: zoneSelect ? zoneSelect.value : 'all',
      includeWaadaSnoozed
    });

    if (monthText) monthText.textContent = currentSheet.month;
    if (preview) {
      preview.textContent = currentSheet.totals.count
        ? t('zsheet_preview', null, {
          count: currentSheet.totals.count,
          total: formatPKR(currentSheet.totals.totalDue)
        })
        : t('zsheet_preview_empty');
    }
    return currentSheet;
  };

  const print = (format) => {
    if (!currentSheet) render();
    const html = generateZoneSheetPrintHtml({ sheet: currentSheet, format });
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      win.print();
    } else if (typeof onToast === 'function') {
      onToast(t('zsheet_popup_blocked'));
    }
  };

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      if (dialog.showModal) dialog.showModal();
      else dialog.hidden = false;
      render();
    });
  }
  if (closeBtn) closeBtn.addEventListener('click', () => { dialog.close?.() || (dialog.hidden = true); });
  if (closeSecondaryBtn) closeSecondaryBtn.addEventListener('click', () => { dialog.close?.() || (dialog.hidden = true); });
  if (zoneSelect) zoneSelect.addEventListener('change', render);
  if (waadaToggle) waadaToggle.addEventListener('change', render);
  if (printA4Btn) printA4Btn.addEventListener('click', () => print('a4'));
  if (printThermalBtn) printThermalBtn.addEventListener('click', () => print('thermal'));

  return {
    open: () => {
      if (dialog.showModal) dialog.showModal();
      else dialog.hidden = false;
      render();
    },
    close: () => { dialog.close?.() || (dialog.hidden = true); },
    refresh: render,
    getSheet: () => currentSheet
  };
}
