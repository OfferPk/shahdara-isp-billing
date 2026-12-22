/**
 * collection-forecaster.js — SISP-54 [P1]: Monthly Collection Target
 * Thermometer & Area-Wise Daily Run-Rate Forecaster
 * ("ماہانہ ریکوری ٹارگٹ اور رفتار").
 *
 * Spec (read-latest.txt, SISP-54 block): "Show a live Monthly
 * Collection Thermometer on the dashboard (Collected So Far vs Total
 * Billed + Arrears), required daily collection run-rate for the
 * remaining days of the month, and area-by-area progress bars…"
 * Test criterion: "With Rs. 150,000 collected out of Rs. 210,000
 * billed and 10 days remaining in the month, the forecaster reports
 * 71.4% progress and Rs. 6,000/day required run-rate."
 *
 * This module is a PURE builder in the advance-dashboard.js mould: it
 * reads the ledger and returns figures. It writes nothing, mutates
 * nothing, adds no storage keys, and changes NO money logic. It does
 * NOT use the owner-set target of dashboard-collection-target.js
 * (a separate, manually configured goal stored on the device) — the
 * SISP-54 thermometer's target is derived from the ledger itself, as
 * the spec text states: Total Billed + Arrears.
 *
 * Definitions (pinned by tests/collection-forecaster.test.js):
 *   1. billedCents — the month's billed total: the sum, over every
 *      customer, of the allocation engine's billAmountCents for the
 *      selected month (calculatePaymentAllocations: a priced bill's
 *      dueAmount + lateFee + shiftingFee). Unpriced bills (amount not
 *      set) contribute nothing — there is no priced obligation yet.
 *   2. arrearsCents — arrears carried INTO the month: for every bill
 *      of an earlier month, billAmountCents minus the SISP-50 deposit
 *      offset stamped on that bill minus the SISP-64 bad-debt
 *      write-off stamped on that bill minus everything the engine had
 *      already applied to that bill from payments DATED BEFORE the
 *      selected month (same-month, carry-forward and discount
 *      allocations recorded on each payment's ledger). Measuring
 *      arrears at the START of the month keeps the target fixed while
 *      the month runs: recovering an old due never shrinks the target
 *      mid-month.
 *   3. targetCents = billedCents + arrearsCents — the month's
 *      collection pool: everything the month is expected to recover.
 *      Never hard-coded, never read from a settings field: it is the
 *      month's own ledger truth.
 *   4. outstandingCents — what the pool still owes RIGHT NOW: the
 *      sum of the engine's balanceDueCents over every bill of the
 *      selected and earlier months. The engine excludes voided
 *      payments before allocating, so a voided receipt never reduces
 *      the outstanding figure.
 *   5. collectedCents = targetCents − outstandingCents (floored at
 *      0): the part of the pool already recovered — by this month's
 *      cash receipts, by earlier receipts the engine carries forward
 *      as credit onto this month's bills, or by an applied discount.
 *      Deliberately NOT the same figure as the Home KPI card's
 *      cash-by-date month collection: an advance paid last month and
 *      consumed by this month's generated bill counts HERE (the bill
 *      is recovered), while unapplied advance cash does not (it
 *      belongs to a future month's pool). "Credit is not a second
 *      payment" — it is counted once, in the month whose bill it
 *      settles.
 *   6. progressPercent = collected / target × 100, one decimal
 *      (150000 / 210000 → 71.4). Null when the target is 0 (nothing
 *      billed yet — no honest percentage exists). By construction it
 *      never exceeds 100: the thermometer measures pool recovery.
 *   7. remainingCents = outstandingCents — exactly the money still
 *      owed on the pool (so target − collected = remaining always).
 *   8. requiredDailyRunRateCents — what must be collected per
 *      remaining day: ceil(remaining / daysRemaining) so the rate is
 *      always sufficient. On the month's LAST day (daysRemaining 0)
 *      the whole remainder is due today, so the rate is the remainder
 *      itself; for a PAST month the run is over and the rate is 0.
 *      Spec check: (210000 − 150000) / 10 days = Rs. 6,000/day.
 *   9. Days are Pakistan Time (Asia/Karachi), matching core.js and
 *      dashboard-collection-target.js: daysRemaining =
 *      daysInMonth − currentDay for the current month (today counts
 *      as an elapsed collection day in the pace, not as a remaining
 *      day — the shipped target module's convention). Partial
 *      months: a past month reports daysRemaining 0 and its final
 *      progress; a future month reports the full month ahead.
 *  10. actualDailyPaceCents = collected / daysElapsed (elapsed =
 *      currentDay in the current month, daysInMonth for a past
 *      month, 0 for a future month), and projectedMonthEndCents =
 *      collected + pace × daysRemaining — the run-rate FORECAST.
 *  11. areas — the same billed/arrears/outstanding trio computed per
 *      area, grouped by canonicalMohalla (phase3.js — the Mohalla
 *      Dashboard's grouping, so "Mohalla Bani" and "BANII" are one
 *      area, and a non-canonical stored name keeps its own label).
 *      An area appears only when it has a target or a recovery in
 *      the month (no-activity areas stay hidden, the owner's Mohalla
 *      Dashboard rule); customers with no mohalla set count toward
 *      the totals but have no area bar. Areas sort by remaining
 *      descending (most still to collect first), ties by label.
 *  12. Every customer counts, archived included — the same basis as
 *      core.js monthlyClosingMetrics and the SISP-51 owner khata:
 *      an archived customer's unsettled bill is still money owed
 *      (a SISP-50 deposit offset reduces it through definition 2, and
 *      a SISP-64 bad-debt write-off removes it the same way — money
 *      declared uncollectible is no longer a collection target).
 *      FREE connections simply have no bills and contribute nothing.
 *
 * Tests use synthetic data only.
 */

import { calculatePaymentAllocations } from './core.js';
import { canonicalMohalla } from './phase3.js';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Amount guards (dues-forecast batch): a stored offset/write-off is
// money only when it is a plain decimal — Urdu/Arabic digits and
// grouped commas read as written, while a boolean (Number(true) is
// PKR 1), a hex/exponent string, a negative, Infinity or an absurd
// figure is refused as 0 instead of wiping or inflating arrears
// (Number('۵۰۰۰') is NaN, which used to erase the arrears target).
const MAX_AMOUNT_RUPEES = 99999999;
const foldDigits = text => String(text)
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0)
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660);
const stripBidiControls = text => text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '');
// Placeholder spellings name nobody: a row stamped 'n/a'/'unknown' is
// an id-less row, never the same person/receipt as the next 'n/a'.
const PLACEHOLDER_TEXT = new Set(['', 'n/a', 'na', 'n.a.', 'unknown', 'null',
  'undefined', 'none', '-', '--', '?', 'tbd', 'missing']);
function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return typeof value === 'string'
    ? stripBidiControls(value.normalize('NFKC')).replace(/\s+/g, ' ').trim() : '';
}
function isPlaceholderText(value) {
  const text = cleanText(value).toLowerCase().replace(/\u0640/g, '');
  if (PLACEHOLDER_TEXT.has(text.replace(/\.+$/, ''))) return true;
  // Compound placeholder ('unknown - n/a', 'n/a/unknown') names
  // nobody either; a pure Urdu word or a single 'A'/'N' is a real
  // name and never a placeholder.
  const parts = text.replace(/n\/a/g, 'n_a')
    .split(/[\s\-\u2013\u2014|\\/,;]+/).filter(Boolean);
  return parts.length > 1 && parts.every(part =>
    part === 'n_a' || PLACEHOLDER_TEXT.has(part.replace(/\.+$/, '')));
}
// Canonical identity key: case, Urdu/Arabic/fullwidth digits, bidi and
// spacing variants of one id are one id; a placeholder is no id.
function canonicalKey(value) {
  const text = foldDigits(cleanText(value)).toLowerCase().replace(/\u0640/g, '');
  return isPlaceholderText(value) ? '' : text;
}
function safeGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}
function plainAmountCents(value) {
  if (typeof value === 'number') {
    // A sub-paisa figure is a forged/corrupt stamp, never rounded
    // into real money.
    const cents = value * 100;
    return Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT_RUPEES
      && Math.abs(cents - Math.round(cents)) <= 1e-6
      ? Math.round(cents) : 0;
  }
  if (typeof value !== 'string') return 0;
  // Arabic thousands/decimal separators read as written; lakh
  // grouping (1,50,000) reads beside western grouping (150,000).
  let text = foldDigits(stripBidiControls(value.normalize('NFKC')))
    .replace(/٬/g, ',').replace(/٫/g, '.').replace(/\u0640/g, '').trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '');
  // Space-grouped thousands ('5 000') read as written; a dollar
  // sign is never replaced or guessed at.
  if (/^\d{1,3}(?: \d{3})+(?:\.\d{1,2})?$/.test(text)
    || /^\d{1,2}(?: \d{2})+ \d{3}(?:\.\d{1,2})?$/.test(text)) {
    text = text.replace(/ /g, '');
  }
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d{1,2})?$/.test(text)) return 0;
  const amount = Number(text.replace(/,/g, ''));
  return amount <= MAX_AMOUNT_RUPEES ? Math.round(amount * 100) : 0;
}
// Engine figures are cents already: only a finite, non-negative,
// safe-integer number may move a total.
function safeCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded > 0 && Number.isSafeInteger(rounded) ? rounded : 0;
}
// 'YYYY-MM' as written by a person: surrounding space and Urdu/Arabic
// digits normalise; anything else (2026-00, 2026-13, words) is null.
function normalizeMonth(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(stripBidiControls(value.normalize('NFKC')))
    .replace(/\u0640/g, '').trim();
  // Slash/dot and one-digit months ('2026/9') canonicalise; a
  // reversed or worded month is ambiguous and stays rejected.
  const match = /^(\d{4})([-/.])(\d{1,2})$/.exec(text);
  // Hyphen form stays canonical-exact ('2026-9' is pinned malformed).
  if (!match || (match[2] === '-' && match[3].length !== 2)) return null;
  const year = Number(match[1]);
  const month = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}`;
}
// Stored/imported date as written: slash/dot and one-digit forms
// canonicalise to ISO; impossible days settle nothing.
function normalizeDateText(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(stripBidiControls(value.normalize('NFKC')))
    .replace(/\u0640/g, '').trim();
  const match = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(text);
  if (!match || (match[2] === '-' && (match[3].length !== 2 || match[4].length !== 2))) return '';
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (year < 1 || month < 1 || month > 12 || day < 1
    || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return '';
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
// Fallback field spellings rescue a missing/placeholder primary
// stamp; a readable primary always wins and nothing is rewritten.
function amountField(object, keys) {
  for (const key of keys) {
    const value = safeGet(object, key);
    if (value === undefined || value === null
      || (typeof value === 'string' && isPlaceholderText(value))) continue;
    return plainAmountCents(value);
  }
  return 0;
}
function identityField(object, keys) {
  for (const key of keys) {
    const value = safeGet(object, key);
    if (canonicalKey(value)) return value;
  }
  return undefined;
}
// Duplicate rows never double the pool: the same customer (id as
// string or number, else customerNumber) counts once, first row wins
// — the phase3.js uniqueCustomerRows basis the velocity card uses.
function uniqueCustomers(customers) {
  const seen = new Set();
  return customers.filter((customer, index) => {
    const id = canonicalKey(identityField(customer, ['id', 'customer_id', 'customerId']));
    const number = canonicalKey(identityField(customer, ['customerNumber', 'customer_number']));
    const key = id ? `id:${id}` : number ? `number:${number}` : `row:${index}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
// A revision stamp counts only as a real calendar date/datetime
// string; a forged object/number stamp ('[object Object]' sorts
// after every date) never wins the latest-revision row.
function revisionStamp(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(stripBidiControls(value.normalize('NFKC'))).trim();
  const match = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})((?:[T ].*)?)$/.exec(
    text.replace(/\u0640/g, ''));
  if (!match || (match[2] === '-' && (match[3].length !== 2 || match[4].length !== 2))) return '';
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (year < 1 || month < 1 || month > 12 || day < 1
    || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return '';
  // Canonical form only for comparison; the stored stamp is kept.
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}${match[5].replace(/^ /, 'T')}`;
}
function billRevision(bill) {
  const history = Array.isArray(safeGet(bill, 'amountHistory')) ? safeGet(bill, 'amountHistory') : [];
  const correction = history
    .map(entry => revisionStamp(entry && typeof entry === 'object' ? safeGet(entry, 'changedAt') : ''))
    .sort().at(-1) ?? '';
  return [revisionStamp(safeGet(bill, 'updatedAt')), correction,
    revisionStamp(safeGet(bill, 'createdAt'))].sort().at(-1) ?? '';
}
// One bill per month per customer (phase3.js uniqueBillsForCustomer
// basis): a duplicated month row counts its summary once, and the
// latest revision's row supplies the offset/write-off stamps. Bills
// whose month cannot be read (2026-00) join no pool at all.
function uniqueBills(bills) {
  const byMonth = new Map();
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object') continue;
    const month = normalizeMonth(safeGet(bill, 'month'));
    if (!month) continue;
    const current = byMonth.get(month);
    const revision = billRevision(bill);
    if (!current || revision > current.revision
      || (revision === current.revision
        && cleanText(safeGet(bill, 'id')).localeCompare(
          cleanText(safeGet(current.bill, 'id')), undefined, { numeric: true }) > 0)) {
      byMonth.set(month, { bill, month, revision });
    }
  }
  return [...byMonth.values()];
}

function pktMonthAndDay(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: 'numeric'
  }).formatToParts(date);
  const year = parts.find(p => p.type === 'year')?.value ?? '';
  const month = parts.find(p => p.type === 'month')?.value ?? '';
  const day = Number(parts.find(p => p.type === 'day')?.value || 1);
  return { month: `${year}-${month}`, day };
}

function daysInMonthOf(month) {
  const [year, mon] = month.split('-').map(Number);
  return new Date(Date.UTC(year, mon, 0)).getUTCDate();
}

function blankBucket() {
  return { billedCents: 0, arrearsCents: 0, outstandingCents: 0 };
}

function finishBucket(bucket) {
  const targetCents = bucket.billedCents + bucket.arrearsCents;
  const outstandingCents = bucket.outstandingCents;
  const collectedCents = Math.max(0, targetCents - outstandingCents);
  const progressPercent = targetCents > 0
    ? Number(((collectedCents / targetCents) * 100).toFixed(1))
    : null;
  return {
    billedCents: bucket.billedCents,
    arrearsCents: bucket.arrearsCents,
    targetCents,
    outstandingCents,
    collectedCents,
    remainingCents: outstandingCents,
    progressPercent
  };
}

/**
 * Build the collection thermometer + run-rate forecast for one month.
 *
 * @param {object} state - the app ledger state ({ customers: [...] }).
 * @param {string} month - 'YYYY-MM'; anything else falls back to the
 *   reference date's Pakistan-Time month (never a guessed figure).
 * @param {Date} [referenceDate=new Date()] - "today" for day metrics.
 * @returns {object} Forecast figures (see header definitions), with an
 *   `areas` array of the same per-area figures.
 */
export function buildCollectionForecast(state, month, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const pkt = pktMonthAndDay(ref);
  const selected = normalizeMonth(month) ?? pkt.month;

  const daysInMonth = daysInMonthOf(selected);
  const isCurrentMonth = selected === pkt.month;
  const isPastMonth = selected < pkt.month;
  const isFutureMonth = selected > pkt.month;
  const currentDay = isCurrentMonth ? pkt.day : isPastMonth ? daysInMonth : 0;
  const daysElapsed = currentDay;
  const daysRemaining = Math.max(0, daysInMonth - currentDay);
  const firstOfMonth = `${selected}-01`;

  const stateCustomers = safeGet(state, 'customers');
  const customers = uniqueCustomers(
    (Array.isArray(stateCustomers) ? stateCustomers : [])
      .filter(customer => customer && typeof customer === 'object')
  );
  // A corrupt row (a throwing getter the engine would trip on)
  // never loses the whole forecast: retry once on data-only clones
  // with accessor fields dropped, so the readable ledger still
  // counts and the unreadable stamp settles nothing.
  const dataOnlyClone = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const clone = {};
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
      if ('value' in descriptor) clone[key] = descriptor.value;
    }
    return clone;
  };
  const sanitizeCustomer = customer => {
    const clone = dataOnlyClone(customer);
    if (Array.isArray(clone.bills)) {
      clone.bills = clone.bills.map(bill => {
        const billClone = dataOnlyClone(bill);
        if (billClone && Array.isArray(billClone.payments)) {
          billClone.payments = billClone.payments.map(dataOnlyClone);
        }
        return billClone;
      });
    }
    return clone;
  };
  let activeCustomers = customers;
  let allocations;
  try {
    allocations = calculatePaymentAllocations({ customers: activeCustomers });
  } catch {
    activeCustomers = customers.map(sanitizeCustomer);
    allocations = calculatePaymentAllocations({ customers: activeCustomers });
  }

  // Allocations the engine applied to pre-month bills from payments
  // dated BEFORE the selected month — the "already settled" part of
  // the arrears pool at the month's start (definition 2).
  const appliedBeforeMonth = new Map();
  for (const ledger of allocations.byPaymentId.values()) {
    // A real calendar day only (2026-09-31, 2026-02-30, year 0000
    // never settle arrears), in ISO or slash/dot written form; the
    // engine's own balance basis is otherwise kept.
    const date = normalizeDateText(ledger?.date);
    if (!date || date >= firstOfMonth) continue;
    for (const allocation of (Array.isArray(ledger.allocations) ? ledger.allocations : [])) {
      const allocationMonth = allocation ? normalizeMonth(allocation.month) : null;
      if (!allocationMonth || allocationMonth >= selected) continue;
      const key = `${ledger.customerId}|${allocationMonth}`;
      appliedBeforeMonth.set(key, (appliedBeforeMonth.get(key) ?? 0) + safeCents(allocation.amountCents));
    }
  }

  const totals = blankBucket();
  const areaBuckets = new Map();
  const areaBucketFor = customer => {
    // Only a written name names an area: an object/boolean/array
    // mohalla never becomes a "[object Object]"/"True" bar, a blank
    // mohalla falls back to the area field, and bidi/control marks
    // cannot spoof the label. Totals still count the customer.
    const rawName = [safeGet(customer, 'mohalla'), safeGet(customer, 'area')]
      .find(value => typeof value === 'string' && cleanText(value)
        && !isPlaceholderText(value));
    const canonical = canonicalMohalla(rawName ? cleanText(rawName) : '');
    if (!canonical) return null;
    if (!areaBuckets.has(canonical.key)) {
      areaBuckets.set(canonical.key, { key: canonical.key, label: canonical.label, ...blankBucket() });
    }
    return areaBuckets.get(canonical.key);
  };

  for (const customer of activeCustomers) {
    const area = areaBucketFor(customer);
    const add = (field, amountCents) => {
      const safe = safeCents(amountCents);
      if (!safe) return;
      totals[field] += safe;
      if (area) area[field] += safe;
    };

    const customerBills = safeGet(customer, 'bills');
    const bills = uniqueBills(Array.isArray(customerBills) ? customerBills : []);
    for (const { bill, month: billMonth } of bills) {
      if (billMonth > selected) continue;
      // The engine keys a bill by its stored month spelling, so try
      // that first, then the normalised month.
      const summary = allocations.forMonth(safeGet(customer, 'id'), safeGet(bill, 'month'))
        ?? allocations.forMonth(safeGet(customer, 'id'), billMonth);
      if (!summary || summary.billAmountCents === null || summary.billAmountCents === undefined) continue;
      if (billMonth === selected) {
        // Billed: this month's priced bill total (definition 1).
        add('billedCents', summary.billAmountCents);
      } else {
        // Arrears: earlier bills, net of what was already applied
        // before this month began (definition 2).
        const settledBefore = (appliedBeforeMonth.get(`${safeGet(customer, 'id')}|${billMonth}`) ?? 0)
          + amountField(bill, ['depositOffsetAmount', 'deposit_offset_amount', 'depositOffset'])
          + amountField(bill, ['badDebtWriteOffAmount', 'bad_debt_write_off_amount', 'badDebtWriteOff']);
        add('arrearsCents', Math.max(0, summary.billAmountCents - settledBefore));
      }
      // Outstanding: the engine's live balance on every pool bill
      // (definition 4). Unpriced bills carry a null balance and are
      // skipped — nothing priced is owed on them yet.
      if (summary.balanceDueCents !== null && summary.balanceDueCents !== undefined) {
        add('outstandingCents', summary.balanceDueCents);
      }
    }
  }

  const finished = finishBucket(totals);

  let requiredDailyRunRateCents = 0;
  if (!isPastMonth) {
    if (daysRemaining > 0) {
      requiredDailyRunRateCents = Math.ceil(finished.remainingCents / daysRemaining);
    } else if (isCurrentMonth) {
      requiredDailyRunRateCents = finished.remainingCents;
    }
  }
  const actualDailyPaceCents = daysElapsed > 0 ? Math.round(finished.collectedCents / daysElapsed) : 0;
  const projectedMonthEndCents = finished.collectedCents + actualDailyPaceCents * daysRemaining;

  const areas = [...areaBuckets.values()]
    .map(bucket => {
      const done = finishBucket(bucket);
      return {
        key: bucket.key,
        label: bucket.label,
        billedCents: done.billedCents,
        arrearsCents: done.arrearsCents,
        targetCents: done.targetCents,
        collectedCents: done.collectedCents,
        remainingCents: done.remainingCents,
        progressPercent: done.progressPercent
      };
    })
    .filter(area => area.targetCents > 0 || area.collectedCents > 0)
    .sort((a, b) => b.remainingCents - a.remainingCents
      || a.label.localeCompare(b.label, undefined, { numeric: true }));

  return {
    month: selected,
    billedCents: finished.billedCents,
    arrearsCents: finished.arrearsCents,
    targetCents: finished.targetCents,
    outstandingCents: finished.outstandingCents,
    collectedCents: finished.collectedCents,
    remainingCents: finished.remainingCents,
    progressPercent: finished.progressPercent,
    hasTarget: finished.targetCents > 0,
    daysInMonth,
    currentDay,
    daysElapsed,
    daysRemaining,
    isCurrentMonth,
    isPastMonth,
    isFutureMonth,
    requiredDailyRunRateCents,
    actualDailyPaceCents,
    projectedMonthEndCents,
    areas
  };
}
