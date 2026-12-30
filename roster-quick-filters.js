/**
 * roster-quick-filters.js — SISP-136: 1-tap financial & status filter
 * pills for the main customer roster.
 *
 * A horizontal pill bar above the roster (All Active, Unpaid This
 * Month with a designed red dot, 2+ Months Arrears, Active Waada,
 * Paid with a designed green dot, Advance Credit, Paused, Active
 * Kist). Customers Directory Polish (Nov 2026): the 3D emoji are gone
 * — every pill carries a 16px ds-icon (or a status dot for the two
 * money-state pills) instead. Every pill's membership, count and
 * PKR total is derived in ONE pass from the app's real sources — never a
 * second balance computation:
 *
 *   - core.js calculatePaymentAllocations summaries (the caller passes
 *     the SAME allocations object the roster render already computed):
 *     per-bill billAmountCents / balanceDueCents / applied cents, and the
 *     byPaymentId ledgers' unappliedCreditCents.
 *   - SISP-3 waada state via waada-queue.js getWaadaTier (the tier
 *     helper's own semantics decide what a "live promise" is).
 *   - SISP-8 pause state via pause-billing.js isBillingPaused.
 *   - SISP-4 kist state via installment-plan.js buildKistProgress (the
 *     profile progress-bar helper, fed the same allocations).
 *
 * Pill definitions (month = the roster's selected billing month):
 *   all     — every non-archived customer. Count only.
 *   unpaid  — the month's bill is priced and balanceDue > 0 while the
 *             engine applied NOTHING toward it (same-month receipts +
 *             carried credit + discounts == 0). A partial payer is NOT
 *             unpaid. Total = Σ the month's balanceDue.
 *   paid    — the month's bill is priced (flagged zero-priced too)
 *             and balanceDue == 0 (settled by cash, credit, discounts
 *             or bill waiver/offset stamps, exactly as the engine
 *             derives). Batch28: Total = Σ asal applied rakam —
 *             same-month cash + carried credit hi, waiver /
 *             concession / deposit / discount stamp kabhi paid rakam
 *             nahi (3,000 maafi cash 0 + 500 concession cash 2,500
 *             ka total 2,500 hai, 6,000 nahi).
 *   arrears — balanceDue > 0 on bills from ≥ 2 distinct billed months
 *             (manual baqaya alone never makes a member). Total = Σ
 *             bill outstanding + unpaid manual baqaya, the same kul
 *             figure the card/profile show.
 *   waada   — getWaadaTier(...) === 'promised': a promise is recorded,
 *             the customer still owes money (bill dues + manual
 *             baqaya), and the promise date has not passed. Broken
 *             promises and promises on a settled ledger (tier null)
 *             are NOT active waada. Total = Σ the recorded
 *             promiseAmount (0 when none was recorded).
 *   credit  — the engine still holds unapplied credit for the customer
 *             (Σ byPaymentId unappliedCreditCents > 0). Total = that Σ.
 *   paused  — isBillingPaused(customer, month). Count only.
 *   kist    — an active installment plan with remaining due > 0 per
 *             buildKistProgress. Total = Σ remaining kist due.
 *
 * FREE customers carry no bills, so they fall out of every money pill
 * naturally and count only in All Active.
 *
 * This module is PURE: it reads records and returns models. It writes
 * nothing, mutates nothing, and adds no storage keys. The summary is
 * rebuilt on every roster render, so a payment recorded in Quick
 * Collect moves the pills on the next render — no cached counters.
 */
import { getWaadaTier, getWaadaTodayString, WAADA_TIERS } from './waada-queue.js';
import { isBillingPaused } from './pause-billing.js';
import { buildKistProgress } from './installment-plan.js';
import { manualBaqayaOutstandingCents } from './core.js';

export const ROSTER_PILL_IDS = Object.freeze(['all', 'unpaid', 'arrears', 'waada', 'paid', 'credit', 'paused', 'kist']);

/** Rendering metadata for the bar: label keys live in nav-language.js.
 * dsIcon names a ds-icons.js icon rendered at 16px by the caller ('' =
 * no icon: the pill carries a status dot instead — red for unpaid,
 * green for paid). No emoji anywhere in the bar. */
export const ROSTER_PILL_DEFS = Object.freeze([
  { id: 'all', dsIcon: 'Users', labelKey: 'cust_pill_all', hasTotal: false },
  { id: 'unpaid', dsIcon: '', labelKey: 'cust_pill_unpaid', hasTotal: true },
  { id: 'arrears', dsIcon: 'AlertTriangle', labelKey: 'cust_pill_arrears', hasTotal: true },
  { id: 'waada', dsIcon: 'Handshake', labelKey: 'cust_pill_waada', hasTotal: true },
  { id: 'paid', dsIcon: '', labelKey: 'cust_pill_paid', hasTotal: true },
  { id: 'credit', dsIcon: 'Wallet', labelKey: 'cust_pill_credit', hasTotal: true },
  { id: 'paused', dsIcon: 'Pause', labelKey: 'cust_pill_paused', hasTotal: false },
  { id: 'kist', dsIcon: 'Package', labelKey: 'cust_pill_kist', hasTotal: true }
]);

/** Unknown or blank pill ids fall back to the unfiltered roster: 'all'. */
export function normalizeRosterPill(pillId) {
  const id = stripInvisible(pillId).normalize('NFKC').trim().toLowerCase()
    .replace(/^[([\s]+/, '').replace(/[)\]\s]+$/, '');
  return ROSTER_PILL_IDS.includes(id) ? id : 'all';
}

/** Fold Urdu/Arabic/fullwidth digits + grouping separators so a
 *  hand-typed amount ('۱٬۵۰۰', '1,500') parses like its ASCII form. */
const foldDigits = (value) => (typeof value === 'string' || typeof value === 'number'
  ? String(value) : '')
  .replace(/[\u06F0-\u06F9]/gu, (d) => String(d.codePointAt(0) - 0x06F0))
  .replace(/[\u0660-\u0669]/gu, (d) => String(d.codePointAt(0) - 0x0660))
  .replace(/[\uFF10-\uFF19]/gu, (d) => String(d.codePointAt(0) - 0xFF10))
  .replace(/[\u066C,]/gu, '');

const stripInvisible = (value) => (typeof value === 'string' || typeof value === 'number'
  ? String(value) : '')
  // Bidi isolates / arabic letter mark too: an imported pill id,
  // status or amount carrying direction controls still folds.
  .replace(/[\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF\u00AD]/gu, '');
const safeGet = (record, key) => { try { return record[key]; } catch { return undefined; } };

/** Parse a PKR amount: plain decimal only (Urdu/grouped/fullwidth
 *  folded); bool/object/hex/exponent/absurd values are not money. */
const parseAmount = (value) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e9 ? value : null;
  }
  if (typeof value !== 'string') return null;
  let text = foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    .replace(/\u066B/g, '.').replace(/^\+/, '')
    // Hand-typed promise amounts carry a currency label / "/-" tail.
    .replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '').replace(/\/-$/, '').trim();
  // Space-grouped thousands ("1 500") parse like comma grouping.
  if (/^-?\d{1,3}( \d{3})+(\.\d{1,2})?$/.test(text)) text = text.replace(/ /g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && Math.abs(parsed) <= 1e9 ? parsed : null;
};

const centsOf = (value) => {
  const amount = parseAmount(value);
  return amount === null ? 0 : Math.round(amount * 100);
};

/** Engine cents guard: numeric (or numeric-string) finite cents,
 *  rounded; bool/NaN/Infinity/garbage read as null (unpriced). */
const validCents = (value) => {
  if (typeof value === 'boolean' || value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : parseAmount(value);
  if (parsed === null || !Number.isFinite(parsed) || Math.abs(parsed) > 1e11) return null;
  return Math.round(parsed);
};

/** Canonical member id: numeric and string forms are one customer. */
const PLACEHOLDER_IDS = new Set(['na', 'unknown', 'none', 'null',
  'undefined', 'notavailable', 'false', 'no']);
const canonicalId = (value) => {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  // Placeholder ids are not a customer; "#005", "# 5", "+5", "005"
  // and 5 are one; leading zeros on "005A" fold to "5A" the same way.
  const text = foldDigits(stripInvisible(value)).normalize('NFKC').trim()
    // A label prefix ("ID: 5", "Customer No. 5") is not part of the id.
    .replace(/^(?:customer\s*)?(?:id|no\.?|number)\s*[:#\-]?\s*/i, '')
    .replace(/^[#+\s]+/, '');
  const idKey = text.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (text === '' || idKey === '' || PLACEHOLDER_IDS.has(idKey)) return null;
  // A zero id is an imported blank, never a counted customer.
  if (/^0+(\.0+)?$/.test(text)) return null;
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text.replace(/^0+([1-9]\d*[a-zA-Z].*)$/, '$1');
};

const truthyFlag = (value) => value === true || value === 1
  || (typeof value === 'string'
    && ['true', 'yes', '1', 'archived', 'deleted', 'on'].includes(
      foldDigits(stripInvisible(value)).normalize('NFKC').trim()
        .replace(/[.!]+$/g, '').toLowerCase()));

/** Archived-variant/deleted/merged/cancelled/opted-out rows are not
 *  on the active roster; archived:'false' still is. */
const isInactiveCustomer = (customer) => {
  if (truthyFlag(safeGet(customer, 'archived')) || truthyFlag(safeGet(customer, 'deleted'))
    || truthyFlag(safeGet(customer, 'isDeleted'))
    || truthyFlag(safeGet(customer, 'merged')) || truthyFlag(safeGet(customer, 'optedOut'))
    || truthyFlag(safeGet(customer, 'optOut'))) return true;
  // A recorded archive/delete timestamp is the same gone state.
  for (const key of ['archivedAt', 'deletedAt']) {
    const stamp = safeGet(customer, key);
    if ((typeof stamp === 'string' && stamp.trim() !== ''
      && canonicalId(stamp) !== null
      // Compound placeholder stamp ("unknown / n/a") is no stamp.
      && !stamp.replace(/\bn\s*\/\s*a\b/gi, 'na').split(/[/|\\,;]+/).map((part) => part.trim().toLowerCase().replace(/[^a-z0-9]+/g, ''))
        .filter(Boolean).every((part) => PLACEHOLDER_IDS.has(part))
      ) || (typeof stamp === 'number' && stamp > 0)) return true;
  }
  // Only a real merged-into target hides the row; a placeholder
  // ("N/A", "false", 0, "0") is an imported blank, not a merge.
  const mergedInto = safeGet(customer, 'mergedInto');
  if (mergedInto && canonicalId(mergedInto) !== null
    && !/^0+(\.0+)?$/.test(stripInvisible(mergedInto).trim())) return true;
  const status = foldDigits(stripInvisible(safeGet(customer, 'status'))).normalize('NFKC')
    .trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  return ['deleted', 'merged', 'cancelled', 'canceled', 'archived', 'optedout',
    'inactive', 'disabled', 'suspended', 'closed', 'deactivated'].includes(status);
};

/** Canonical billing month 'YYYY-MM' — Batch26 Customers: the same
 *  rule core's canonicalBillMonth applies everywhere else. A 1- or
 *  2-digit month, hyphen/slash/dot separator and Urdu/Arabic/fullwidth
 *  digits all name the same month ('2026-9' = '2026/09' = '۲۰۲۶.۹');
 *  an impossible month (2026-13, 2026-00, year 0000) is not a bill
 *  month. The stored shape is never rewritten — this only reads. */
const canonicalMonth = (value) => {
  const text = foldDigits(stripInvisible(value)).trim();
  const match = text.match(/^(\d{4})[-\/.](\d{1,2})$/);
  if (!match || Number(match[1]) < 1) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12
    ? `${match[1]}-${String(month).padStart(2, '0')}` : null;
};

/** Unpaid manual baqaya in cents (core's derived figure; a damaged
 *  record reads 0, never crashes the pill pass). */
const manualBaqayaCentsOf = (customer) => {
  try {
    const cents = validCents(manualBaqayaOutstandingCents(customer));
    return cents !== null && cents > 0 ? cents : 0;
  } catch {
    return 0;
  }
};

const safeForMonth = (allocations, id, month) => {
  try {
    const summary = allocations.forMonth(id, month);
    return summary && typeof summary === 'object' ? summary : null;
  } catch {
    return null;
  }
};

/**
 * One engine pass over a customer list (the roster's currently filtered
 * ACTIVE pool — archived records are skipped even if handed in, because
 * every pill describes the active roster).
 *
 * @param {Array} customers candidate customers (archived are ignored)
 * @param {object} allocations result of core.calculatePaymentAllocations
 * @param {{month?: string, todayStr?: string}} options month = the
 *   roster's selected billing month ('YYYY-MM'); todayStr = PKT today
 *   ('YYYY-MM-DD') for the waada tier, injectable for tests.
 * @returns {{month: string|null, pills: Object<string, {count: number,
 *   totalCents: number|null, memberIds: Set<string>}>}}
 */
export function buildRosterPillSummary(customers, allocations, options = {}) {
  // A null/damaged options bag is the unfiltered summary, not a crash.
  const opts = options && typeof options === 'object' ? options : {};
  const month = safeGet(opts, 'month') ?? null;
  const todayStr = safeGet(opts, 'todayStr') ?? null;
  const pills = {};
  for (const def of ROSTER_PILL_DEFS) {
    pills[def.id] = { count: 0, totalCents: def.hasTotal ? 0 : null, memberIds: new Set() };
  }
  const monthKey = canonicalMonth(month);
  const summary = { month: monthKey, pills };
  const list = Array.isArray(customers) ? customers : [];
  if (!allocations || typeof safeGet(allocations, 'forMonth') !== 'function') return summary;
  const todayText = foldDigits(stripInvisible(todayStr)).trim();
  const today = /^\d{4}-\d{2}-\d{2}$/.test(todayText) ? todayText : getWaadaTodayString();

  const add = (pillId, customerId, totalCents = 0) => {
    const pill = pills[pillId];
    if (pill.memberIds.has(customerId)) return;
    pill.memberIds.add(customerId);
    pill.count += 1;
    if (pill.totalCents !== null) pill.totalCents += totalCents;
  };

  // Unapplied credit per customer, from the engine's own payment
  // ledgers — the same source buildMonthlyReport reads for creditPending.
  const creditByCustomer = new Map();
  const byPaymentId = safeGet(allocations, 'byPaymentId');
  if (byPaymentId instanceof Map) {
    for (const ledger of byPaymentId.values()) {
      const credit = ledger && typeof ledger === 'object'
        ? validCents(safeGet(ledger, 'unappliedCreditCents')) : null;
      const owner = ledger && typeof ledger === 'object'
        ? canonicalId(safeGet(ledger, 'customerId')) : null;
      if (owner && credit !== null && credit > 0) {
        creditByCustomer.set(owner, (creditByCustomer.get(owner) ?? 0) + credit);
      }
    }
  }

  const seenIds = new Set();
  for (const customer of list) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)
      || isInactiveCustomer(customer)) continue;
    const rawId = safeGet(customer, 'id');
    const id = canonicalId(rawId);
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    add('all', id);

    // Distinct due months only: duplicate bill rows for one month
    // (incl. Urdu-digit spellings) are one month, never arrears.
    const dueByMonth = new Map();
    const bills = safeGet(customer, 'bills');
    for (const bill of Array.isArray(bills) ? bills : []) {
      const billMonth = bill && typeof bill === 'object'
        ? canonicalMonth(safeGet(bill, 'month')) : null;
      if (!billMonth) continue;
      const billSummary = safeForMonth(allocations, rawId, billMonth);
      const balance = billSummary ? validCents(safeGet(billSummary, 'balanceDueCents')) : null;
      if (balance === null) continue;
      if (balance > 0 && balance > (dueByMonth.get(billMonth) ?? 0)) {
        dueByMonth.set(billMonth, balance);
      }
    }
    const billOutstandingCents = [...dueByMonth.values()].reduce((sum, cents) => sum + cents, 0);
    const dueMonthCount = dueByMonth.size;
    // Batch26 Customers: manual baqaya rides the kul outstanding the
    // arrears total and the waada tier read — the same figure the
    // card/profile show. Membership stays bill-month based below.
    const totalOutstandingCents = billOutstandingCents + manualBaqayaCentsOf(customer);

    const monthSummary = monthKey ? safeForMonth(allocations, rawId, monthKey) : null;
    const billAmountCents = monthSummary ? validCents(safeGet(monthSummary, 'billAmountCents')) : null;
    const balanceDueCents = monthSummary ? validCents(safeGet(monthSummary, 'balanceDueCents')) : null;
    // Batch28 Customers: membership balance-zero hai, flagged
    // zero-priced bill samet (billAmountCents 0, balance 0) — pehle
    // billAmountCents > 0 ki shart usay pill se bahar rakhti thi
    // jabke billing filter usay Paid gintaa tha. Unpriced summary
    // (billAmount/balance null) phir bhi bahar hai.
    if (billAmountCents !== null && billAmountCents >= 0 && balanceDueCents !== null) {
      const cashAppliedCents = Math.max(0, validCents(safeGet(monthSummary, 'sameMonthAppliedCents')) ?? 0)
        + Math.max(0, validCents(safeGet(monthSummary, 'creditAppliedCents')) ?? 0);
      const appliedCents = cashAppliedCents
        + Math.max(0, validCents(safeGet(monthSummary, 'discountAppliedCents')) ?? 0);
      if (billAmountCents > 0 && balanceDueCents > 0 && appliedCents === 0) {
        add('unpaid', id, balanceDueCents);
      }
      // Overpaid months (negative balance due) are settled too.
      // Batch28: total asal applied hai (cash + carried credit);
      // waiver/concession/deposit/discount stamp bill band kar
      // saktay hain magar paid rakam kabhi nahi bantay. Applied
      // bill rakam par capped hai — excess credit pill ka hai,
      // paid total ka nahi (engine bhi capacity par rokta hai).
      if (balanceDueCents <= 0) {
        add('paid', id, Math.min(cashAppliedCents, billAmountCents));
      }
    }

    // Arrears membership is 2+ BILL months only — a manual-only
    // baqaya never creates arrears; the pill total is bill + manual.
    if (dueMonthCount >= 2) add('arrears', id, totalOutstandingCents);

    let tier = null;
    try {
      tier = getWaadaTier(customer, totalOutstandingCents / 100, today);
    } catch {
      tier = null;
    }
    if (tier === WAADA_TIERS.PROMISED) {
      const promised = parseAmount(safeGet(customer, 'promiseAmount'));
      add('waada', id, promised !== null && promised > 0 ? centsOf(promised) : 0);
    }

    const creditCents = creditByCustomer.get(id) ?? 0;
    if (creditCents > 0) add('credit', id, creditCents);

    if (monthKey) {
      let paused = false;
      try {
        paused = isBillingPaused(customer, monthKey);
      } catch {
        paused = false;
      }
      if (paused) add('paused', id);
    }

    let kistRemainingCents = 0;
    try {
      const progress = buildKistProgress(customer, allocations);
      const plans = progress && Array.isArray(progress.plans) ? progress.plans : [];
      kistRemainingCents = plans
        .filter((plan) => plan && typeof plan === 'object'
          // "Active." / fullwidth ACTIVE are the same live plan.
          && stripInvisible(safeGet(plan, 'status')).normalize('NFKC')
            .trim().toLowerCase().replace(/[^a-z0-9]+/g, '') === 'active'
          && (parseAmount(safeGet(plan, 'remainingAmount')) ?? 0) > 0)
        .reduce((sum, plan) => sum + centsOf(safeGet(plan, 'remainingAmount')), 0);
    } catch {
      kistRemainingCents = 0;
    }
    if (kistRemainingCents > 0) add('kist', id, kistRemainingCents);
  }
  return summary;
}

/** Member id set for one pill (empty set for an unknown pill/summary). */
export function rosterPillMemberIds(summary, pillId) {
  const pills = summary && typeof summary === 'object' ? safeGet(summary, 'pills') : null;
  const pill = pills && typeof pills === 'object'
    ? safeGet(pills, normalizeRosterPill(pillId)) : null;
  const memberIds = pill && typeof pill === 'object' ? safeGet(pill, 'memberIds') : null;
  return memberIds instanceof Set ? memberIds : new Set();
}

/**
 * Narrow a customer list to one pill's members. 'all' returns the list
 * unchanged (a copy). Order is preserved; the input is never mutated.
 */
export function applyRosterPillFilter(customers, summary, pillId) {
  const list = Array.isArray(customers) ? customers : [];
  if (normalizeRosterPill(pillId) === 'all') return list.slice();
  const memberIds = rosterPillMemberIds(summary, pillId);
  const seen = new Set();
  return list.filter((customer) => {
    const id = customer && typeof customer === 'object' && !Array.isArray(customer)
      ? canonicalId(safeGet(customer, 'id')) : null;
    // A duplicated row lists once, exactly as the summary counted it.
    if (id === null || seen.has(id)) return false;
    seen.add(id);
    return memberIds.has(id);
  });
}
