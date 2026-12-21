/**
 * referral-credits.js — SISP-40: Customer Neighbor Referral ("ہمسایہ ریفرل")
 * Credit & Promotional Discount Engine.
 *
 * A happy customer brings a neighbour. The neighbour's customer record
 * carries `referredByCustomerId` (set on the Add Customer form, validated
 * by core.js addCustomer). Once the referred customer makes their FIRST
 * real payment, a referral credit (default Rs. 500, configurable at the
 * engine level and frozen onto the entry) is QUEUED for the referrer.
 * The next SISP-2 billing cycle auto-deducts the queued credit from the
 * referrer's bill for that month: billing-cycle.js writes it onto the
 * bill as audited fields (referralCreditAmount + referralCreditReason +
 * referralCreditAppliedAt + an amountHistory entry), mirroring the
 * SISP-30 outage-concession shape, and receipts subtract it next to the
 * concession so the customer sees exactly why the bill dropped.
 *
 * Money honesty rules (the dispute guard):
 *  - A credit exists ONLY as a queue entry that traces to two real
 *    records: the referred customer's stored referredByCustomerId link
 *    AND that customer's first non-voided payment (its id + bill month
 *    are stamped on the entry). Nothing here invents a balance.
 *  - One credit per referred customer, ever. A second payment never
 *    queues a second credit.
 *  - A QUEUED (not yet applied) entry follows the referred customer's
 *    current first valid payment: if that payment is voided (SISP-34)
 *    and no other valid payment remains, the entry is cancelled with
 *    reason 'trigger-payment-voided'. If the customer later pays again,
 *    a fresh entry may queue. An entry that was already APPLIED to a
 *    bill is final — reversing a settled bill is the operator's manual
 *    call, never an automatic rewrite.
 *  - Self-referral never earns. A deleted referrer or referred customer
 *    cancels a still-queued entry (audit kept, status 'cancelled').
 *  - Application is capped at the bill's gross for the cycle month, so a
 *    credit can never push a bill below Rs. 0; any remainder stays
 *    queued for the following cycle.
 *
 * Storage: entries live in localStorage under REFERRAL_CREDITS_KEY
 * (sisp_referral_credits_v1), a flat array. Backup: entries travel in the
 * JSON backup `settings.referralCredits` section (see core.js), under
 * the same safe-merge rule as suspense payments: adopted only when this
 * device has none stored yet.
 *
 * This module imports nothing: customers, state and storage are passed
 * in by callers, so the pure helpers stay testable without the app and
 * core.js can import the sanitizer without a module cycle.
 */

export const REFERRAL_CREDITS_KEY = 'sisp_referral_credits_v1';

/** Default referral credit (Rs.) queued per referred customer. The amount
 * actually used is frozen onto each entry at queue time, so changing this
 * default never rewrites history. */
export const DEFAULT_REFERRAL_CREDIT_AMOUNT = 500;

/** Audit reason stamped on bills when a referral credit is applied. */
export const REFERRAL_CREDIT_REASON = 'Hamsaya Referral Credit';

const ID_RE = /^REF-(\d+)$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const STATUSES = new Set(['queued', 'applied', 'cancelled']);

const cents = (value) => Math.round(Number(value) * 100);
const rupees = (centsValue) => centsValue / 100;
// A referral credit is a small goodwill amount (default Rs. 500); a
// stored entry claiming more than this is forged/corrupt, not a credit.
const MAX_REFERRAL_CREDIT_AMOUNT = 100000;

const PLACEHOLDERS = new Set(['not set', 'todo', 'tbd', 'n/a', 'na', 'unknown',
  'none', 'null', 'undefined', 'placeholder', '-', '--']);
function cleanText(value) {
  if (typeof value !== 'string') return '';
  // Zero-width/bidi marks must not forge a second identity for the
  // same customer id ('CUST\u200b-A' is CUST-A, not a new customer).
  return value.normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\u00ad\u0640\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim();
}
function isPlaceholder(text) {
  // Punctuated placeholders ('unknown.', '(none)', 'n/a:') are the
  // same non-identity as the bare word, not a real customer id.
  const bare = text.toLowerCase()
    .replace(/^[\s()[\]{}<>"'.,;:!?]+|[\s()[\]{}<>"'.,;:!?]+$/g, '');
  return PLACEHOLDERS.has(bare) || /^[-._]+$/.test(text);
}
// Matching key only (stored spelling untouched): 'CUST-01', 'cust 01'
// and 'CUST-1' are one customer, 'REF-0101' is 'REF-101'.
function canonKey(value) {
  return foldDigits(cleanText(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/([a-z])0+(?=\d)/g, '$1');
}
function flagKey(value) {
  return cleanText(value).toLowerCase()
    .replace(/^[\s()[\]{}<>"'.,;:!?]+|[\s()[\]{}<>"'.,;:!?]+$/g, '');
}
function isTruthyFlag(value) {
  return value === true || value === 1
    || ['true', 'yes', '1'].includes(flagKey(value));
}
// Slash/dot spellings typed on a phone ('2026/12/01', '2026.12')
// fold to ISO at read time; stored shape stays ISO.
function foldDateSep(text) {
  return text.replace(/^(\d{4})[/.](\d{2})[/.](\d{2})/, '$1-$2-$3')
    .replace(/^(\d{4})[/.](\d{2})$/, '$1-$2');
}
function cleanMonthText(value) {
  return foldDateSep(foldDigits(cleanText(value)));
}
function cleanId(value) {
  const text = cleanText(value);
  return text && !isPlaceholder(text) ? text : '';
}
function validMonth(text) {
  if (!MONTH_RE.test(text)) return false;
  const year = Number(text.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

// Urdu/Arabic-Indic digits typed on a phone keypad fold to ASCII so
// '۵۰۰' is the same Rs. 500 as '500' everywhere an amount/date is read.
function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xff10) return String(code - 0xff10);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}
// Plain digits, western grouping (1,000) or lakh grouping (1,00,000)
// only: '5,0,0' or ',500' is a forged amount, not Rs. 500.
const GROUPED = String.raw`(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})`;

// Unambiguous phone spellings of the same money: 'Rs. 500', '500/-',
// '+500', '500.', '.5'. Anything else stays refused as before.
function amountText(value) {
  return foldDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\/-$/, '').replace(/^\+/, '').trim();
}
function cleanAmount(value) {
  // Strict: only a real number or a plain decimal string is money.
  // Booleans, arrays, hex strings and sub-cent amounts are refused
  // outright instead of being coerced/rounded into a credit.
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const folded = amountText(value);
    if (!new RegExp(`^(?:${GROUPED}(?:\\.\\d{1,2})?|${GROUPED}\\.|\\.\\d{1,2})$`).test(folded)) return 0;
    n = Number(folded.replace(/,/g, ''));
  } else {
    return 0;
  }
  if (!Number.isFinite(n) || n <= 0 || n > MAX_REFERRAL_CREDIT_AMOUNT) return 0;
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 0;
  return rupees(cents(n));
}

// Bill capacity for planning: zero is allowed and extra precision is
// floored to whole cents, never rounded up past the bill gross.
function cleanCapacityCents(value) {
  let n;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    const folded = amountText(value);
    if (!new RegExp(`^(?:${GROUPED}(?:\\.\\d+)?|${GROUPED}\\.|\\.\\d+)$`).test(folded)) return 0;
    n = Number(folded.replace(/,/g, ''));
  } else return 0;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n * 100 + 1e-9);
}

function cleanQueuedAt(value) {
  const text = foldDateSep(foldDigits(cleanText(value)));
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  if (!match) return '';
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return '';
  const limit = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day < 1 || day > limit) return '';
  if (match[4] !== undefined
    && (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] || 0) > 59)) return '';
  if (match[8] && match[8] !== 'Z') {
    // A timezone offset past +14:00 ('+99:99', '-24:60') is forged.
    const off = /^[+-](\d{2}):?(\d{2})$/.exec(match[8]);
    if (!off || Number(off[1]) > 14 || Number(off[2]) > 59
      || (Number(off[1]) === 14 && Number(off[2]) !== 0)) return '';
  }
  return text;
}

/** Next entry id: one above the highest REF-N already stored (starts at 101). */
export function nextReferralId(entries) {
  let max = 100;
  for (const entry of Array.isArray(entries) ? entries : []) {
    let raw = '';
    try { raw = entry?.referralId; } catch { continue; }
    // A stored ' ref-999 ' / 'REF-۹۹۹' already owns that number; the
    // next id must not reissue it under a cleaner spelling.
    const match = /^REF-(\d+)$/i.exec(foldDigits(cleanText(raw)));
    if (match && match[1].length <= 12) max = Math.max(max, Number(match[1]));
  }
  return `REF-${max + 1}`;
}

function sanitizeApplications(value, capCents) {
  if (!Array.isArray(value)) return [];
  const out = [];
  let usedCents = 0;
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    let month; let rowAmount;
    try { month = cleanMonthText(row.month); rowAmount = row.amount; } catch { continue; }
    if (!validMonth(month)) continue;
    const amount = cleanAmount(rowAmount);
    if (!(amount > 0)) continue;
    const appliedCents = Math.min(cents(amount), Math.max(0, capCents - usedCents));
    if (appliedCents <= 0) continue;
    usedCents += appliedCents;
    out.push({ month, amount: rupees(appliedCents) });
  }
  return out;
}

/**
 * Drops malformed rows; keeps clean entries in stored order. appliedAmount
 * is recomputed from the applications list (capped at the entry amount)
 * so a stored total can never drift from its parts; status is derived
 * from it unless the entry was cancelled. Duplicate entries for the same
 * referred customer keep the first and drop the rest — the queue is
 * one-credit-per-referred-customer by construction.
 */
export function sanitizeReferralCredits(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seenReferred = new Set();
  const seenReferralIds = new Set();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    let referralId; let referrerCustomerId; let referredCustomerId;
    try {
      referralId = foldDigits(cleanText(entry.referralId)).toUpperCase();
      referrerCustomerId = cleanId(entry.referrerCustomerId);
      referredCustomerId = cleanId(entry.referredCustomerId);
    } catch { continue; }
    if (!ID_RE.test(referralId)) continue;
    if (!referrerCustomerId || !referredCustomerId || canonKey(referrerCustomerId) === canonKey(referredCustomerId)) continue;
    if (seenReferred.has(canonKey(referredCustomerId))) continue;
    // One queue entry per referral id too: a duplicated REF-N would
    // otherwise be planned/applied twice under the same id.
    if (seenReferralIds.has(canonKey(referralId))) continue;
    let amount; let applicationsRaw; let statusRaw; let triggerRaw; let triggerMonthRaw; let queuedRaw; let reasonRaw;
    try {
      amount = cleanAmount(entry.amount); applicationsRaw = entry.applications;
      statusRaw = entry.status; triggerRaw = entry.triggerPaymentId;
      triggerMonthRaw = entry.triggerMonth; queuedRaw = entry.queuedAt;
      reasonRaw = entry.cancelledReason;
    } catch { continue; }
    if (!(amount > 0)) continue;
    const applications = sanitizeApplications(applicationsRaw, cents(amount));
    const appliedAmount = rupees(applications.reduce((sum, row) => sum + cents(row.amount), 0));
    const statusFolded = flagKey(statusRaw) === 'canceled' ? 'cancelled' : flagKey(statusRaw);
    const storedStatus = STATUSES.has(statusFolded) ? statusFolded : null;
    const status = storedStatus === 'cancelled'
      ? 'cancelled'
      : (appliedAmount >= amount ? 'applied' : 'queued');
    seenReferred.add(canonKey(referredCustomerId));
    seenReferralIds.add(canonKey(referralId));
    out.push({
      referralId,
      referrerCustomerId,
      referredCustomerId,
      amount,
      appliedAmount,
      applications,
      status,
      triggerPaymentId: cleanId(triggerRaw),
      triggerMonth: validMonth(cleanMonthText(triggerMonthRaw)) ? cleanMonthText(triggerMonthRaw) : '',
      queuedAt: cleanQueuedAt(queuedRaw),
      cancelledReason: status === 'cancelled' && !isPlaceholder(cleanText(reasonRaw)) ? cleanText(reasonRaw) : ''
    });
  }
  return out;
}

export function loadReferralCredits(storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(REFERRAL_CREDITS_KEY);
    if (!raw) return [];
    return sanitizeReferralCredits(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveReferralCredits(credits, storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return;
  store.setItem(REFERRAL_CREDITS_KEY, JSON.stringify(sanitizeReferralCredits(credits)));
}

// ---------------------------------------------------------------- earning
/**
 * The referred customer's first REAL payment: earliest non-voided payment
 * across their bills (bills by month, payments by date then id — the same
 * deterministic order the allocation engine uses). Voided payments
 * (SISP-34) are not receipts and never trigger a credit.
 */
function isVoidedPayment(payment) {
  if (isTruthyFlag(payment.voided)) return true;
  const flag = flagKey(payment.voided);
  if (['void', 'voided'].includes(flag)) return true;
  const status = flagKey(payment.status);
  return ['void', 'voided', 'cancelled', 'canceled', 'reversed', 'returned',
    'bounced', 'deleted', 'archived', 'rejected'].includes(status);
}
function isDeadRecord(record) {
  if (!record || typeof record !== 'object') return true;
  try {
    if (isTruthyFlag(record.deleted) || isTruthyFlag(record.archived)) return true;
    const status = flagKey(record.status);
    return ['deleted', 'archived', 'cancelled', 'canceled', 'inactive'].includes(status);
  } catch { return true; }
}

function isPositivePaymentAmount(value) {
  // A bill payment is not bounded by the credit cap; it only has to
  // be a plain positive amount in a strict shape.
  // Number and string forms obey one rule: a sub-paisa 0.001 / 500.005
  // is refused in both spellings, never rounded into a first payment.
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0
      && Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6;
  }
  if (typeof value !== 'string') return false;
  const folded = amountText(value);
  return new RegExp(`^(?:${GROUPED}(?:\\.\\d{1,2})?|${GROUPED}\\.|\\.\\d{1,2})$`).test(folded)
    && Number(folded.replace(/,/g, '')) > 0;
}

function validPaymentDate(value) {
  const text = foldDateSep(foldDigits(cleanText(value)));
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const limit = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= limit ? text : '';
}

export function firstValidPayment(customer) {
  let rawBills = [];
  try { rawBills = Array.isArray(customer?.bills) ? customer.bills : []; } catch { rawBills = []; }
  const bills = [];
  for (const bill of rawBills) {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill) || isDeadRecord(bill)) continue;
    try {
      const month = cleanMonthText(bill.month);
      if (!validMonth(month)) continue;
      bills.push({ month, payments: Array.isArray(bill.payments) ? bill.payments : [] });
    } catch { continue; }
  }
  bills.sort((a, b) => a.month.localeCompare(b.month));
  for (const bill of bills) {
    // A real first payment: not voided in any spelling, a strict
    // date, and a positive amount — a Rs. 0 row earns no credit.
    // Fields are read once, inside the guard: a throwing getter on
    // one row must not kill the whole scan or the sort.
    const payments = [];
    for (const payment of bill.payments) {
      if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
      try {
        const id = payment.id;
        const idText = cleanId(typeof id === 'string' || typeof id === 'number' ? String(id) : '');
        const date = validPaymentDate(payment.date);
        if (!isVoidedPayment(payment) && idText && date
          && isPositivePaymentAmount(payment.amount)) {
          payments.push({ paymentId: id, date });
        }
      } catch { continue; }
    }
    payments.sort((a, b) => a.date.localeCompare(b.date)
      || String(a.paymentId).localeCompare(String(b.paymentId)));
    if (payments.length) {
      return { paymentId: payments[0].paymentId, month: bill.month, date: payments[0].date };
    }
  }
  return null;
}

/** A cancelled entry blocks a fresh queue for the same referred customer
 * unless it was cancelled because its trigger payment was voided — in
 * that case a later real payment is a new first payment and may earn. */
function blocksRequeue(entry) {
  if (entry.status === 'queued' || entry.status === 'applied') return true;
  return entry.cancelledReason !== 'trigger-payment-voided';
}

/**
 * Reconcile the queue against the ledger. Pure: returns the next queue
 * plus what changed. Idempotent — reconciling twice changes nothing the
 * second time. Called by app.js on every save and by the billing-cycle
 * modal before it plans a cycle, so the queue is never stale.
 *
 * @param state   ledger state ({ customers: [...] })
 * @param credits stored queue entries (any shape; sanitized first)
 * @param options { amount } credit to queue for newly earned referrals
 *                (defaults to DEFAULT_REFERRAL_CREDIT_AMOUNT), { now }
 *                clock for the queuedAt stamp.
 */
export function reconcileReferralCredits(state, credits, { amount = DEFAULT_REFERRAL_CREDIT_AMOUNT, now = new Date() } = {}) {
  const queueAmount = cleanAmount(amount) || DEFAULT_REFERRAL_CREDIT_AMOUNT;
  let customers = [];
  try { customers = Array.isArray(state?.customers) ? state.customers : []; } catch { customers = []; }
  // A deleted/archived customer record earns nothing and cancels a
  // still-queued entry, exactly like a removed one (header rule).
  // A throwing id getter drops that one record, never the reconcile.
  const liveCustomers = customers.filter((c) => {
    try { return c && cleanId(c.id) && !isDeadRecord(c); } catch { return false; }
  });
  const byId = new Map(liveCustomers.map((c) => [canonKey(c.id), c]));
  const next = sanitizeReferralCredits(credits).map((entry) => ({ ...entry, applications: [...entry.applications] }));
  const created = [];
  const cancelled = [];
  let changed = JSON.stringify(sanitizeReferralCredits(credits)) !== JSON.stringify(next);

  // 1) Still-queued, never-applied entries follow reality: a removed
  //    customer, a changed link or a voided trigger payment cancels them.
  for (const entry of next) {
    if (entry.status !== 'queued' || entry.appliedAmount > 0) continue;
    const referred = byId.get(canonKey(entry.referredCustomerId));
    const referrer = byId.get(canonKey(entry.referrerCustomerId));
    let reason = '';
    if (!referred) reason = 'referred-customer-removed';
    else if (!referrer) reason = 'referrer-removed';
    else if (canonKey(referred.referredByCustomerId) !== canonKey(entry.referrerCustomerId)) reason = 'referral-link-changed';
    else {
      const first = firstValidPayment(referred);
      if (!first) reason = 'trigger-payment-voided';
      else if (canonKey(first.paymentId) !== canonKey(entry.triggerPaymentId) || first.month !== entry.triggerMonth) {
        // The original first payment was voided and a later real payment
        // is now the first one — retarget the audit stamp, keep the queue.
        entry.triggerPaymentId = first.paymentId;
        entry.triggerMonth = first.month;
        changed = true;
      }
    }
    if (reason) {
      entry.status = 'cancelled';
      entry.cancelledReason = reason;
      cancelled.push(entry);
      changed = true;
    }
  }

  // 2) Newly earned credits: a linked referred customer with a first
  //    valid payment and no blocking entry queues exactly one credit.
  const clock = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const queuedAt = clock.toISOString();
  for (const referred of liveCustomers) {
    let referredId; let referrerId;
    try {
      referredId = cleanId(referred.id);
      referrerId = cleanId(referred.referredByCustomerId);
    } catch { continue; }
    if (!referrerId || canonKey(referrerId) === canonKey(referredId)) continue; // no link / self-referral
    if (!byId.has(canonKey(referrerId))) continue; // referrer record is gone
    if (next.some((entry) => canonKey(entry.referredCustomerId) === canonKey(referredId) && blocksRequeue(entry))) continue;
    const first = firstValidPayment(referred);
    if (!first) continue; // has not paid yet — no credit
    const entry = {
      referralId: nextReferralId(next),
      referrerCustomerId: referrerId,
      referredCustomerId: referredId,
      amount: queueAmount,
      appliedAmount: 0,
      applications: [],
      status: 'queued',
      triggerPaymentId: first.paymentId,
      triggerMonth: first.month,
      queuedAt,
      cancelledReason: ''
    };
    next.push(entry);
    created.push(entry);
    changed = true;
  }

  return { credits: next, created, cancelled, changed };
}

// ---------------------------------------------------------------- applying
/** Rupees of one entry not yet applied to any bill. */
export function referralRemaining(entry) {
  try {
  if (!entry || typeof entry !== 'object' || flagKey(entry.status) !== 'queued') return 0;
  const amount = cleanAmount(entry.amount);
  if (!(amount > 0)) return 0;
  // A forged negative/NaN appliedAmount must never inflate the
  // remainder past the entry amount itself.
  const appliedRaw = Number(entry.appliedAmount);
  const declaredCents = Number.isFinite(appliedRaw)
    ? Math.min(cents(amount), Math.max(0, cents(appliedRaw))) : cents(amount);
  // The applications list is the audit trail: a forged appliedAmount
  // of 0 must not resurrect credit already recorded as applied.
  const listedCents = sanitizeApplications(entry.applications, cents(amount))
    .reduce((sum, row) => sum + cents(row.amount), 0);
  const appliedCents = Math.max(declaredCents, Math.min(cents(amount), listedCents));
  return rupees(cents(amount) - appliedCents);
  } catch { return 0; }
}

/** Total queued (unapplied) referral credit waiting for one referrer. */
export function queuedReferralTotalFor(credits, referrerCustomerId) {
  const wanted = canonKey(referrerCustomerId);
  return rupees(sanitizeReferralCredits(credits)
    .filter((entry) => canonKey(entry.referrerCustomerId) === wanted)
    .reduce((sum, entry) => sum + cents(referralRemaining(entry)), 0));
}

/**
 * Plan how a capacity (one bill's gross, in rupees) is filled from a
 * referrer's queue, oldest entry first. Returns [{ referralId, amount }]
 * with positive amounts only; the total never exceeds the capacity, so
 * applying a plan can never push a bill below Rs. 0.
 */
export function planReferralApplications(credits, referrerCustomerId, capacity) {
  let capacityCents = cleanCapacityCents(capacity);
  const wanted = canonKey(referrerCustomerId);
  const plan = [];
  for (const entry of sanitizeReferralCredits(credits)) {
    if (capacityCents <= 0) break;
    if (!entry || canonKey(entry.referrerCustomerId) !== wanted) continue;
    const remainingCents = cents(referralRemaining(entry));
    if (remainingCents <= 0) continue;
    const appliedCents = Math.min(remainingCents, capacityCents);
    capacityCents -= appliedCents;
    plan.push({ referralId: entry.referralId, amount: rupees(appliedCents) });
  }
  return plan;
}

/**
 * Record a plan's applications against a bill month. Pure: returns the
 * next queue. An entry whose amount is fully applied becomes 'applied';
 * a partially applied entry stays 'queued' with its remainder.
 */
export function applyReferralApplications(credits, applications, month) {
  const byId = new Map();
  for (const row of Array.isArray(applications) ? applications : []) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    let id; let rowAmount;
    try { id = foldDigits(cleanText(row.referralId)).toUpperCase(); rowAmount = row.amount; } catch { continue; }
    const amount = cleanAmount(rowAmount);
    if (!id || !(amount > 0)) continue;
    // Duplicate rows for one entry sum (then cap below) instead of
    // silently keeping only the last row.
    byId.set(canonKey(id), rupees(cents(byId.get(canonKey(id)) || 0) + cents(amount)));
  }
  const cleanMonth = foldDateSep(foldDigits(String(month ?? '')).trim());
  if (!byId.size || !validMonth(cleanMonth)) return sanitizeReferralCredits(credits);
  return sanitizeReferralCredits(credits).map((entry) => {
    const requested = byId.get(canonKey(entry.referralId));
    if (!requested || entry.status !== 'queued') return entry;
    // Cap the recorded application at the entry remainder so the
    // applications list itself can never claim more than the credit.
    const applied = Math.min(requested, referralRemaining(entry));
    if (!(applied > 0)) return entry;
    const applicationsNext = [...entry.applications, { month: cleanMonth, amount: applied }];
    const appliedAmount = Math.min(entry.amount, rupees(applicationsNext.reduce((sum, row) => sum + cents(row.amount), 0)));
    return {
      ...entry,
      applications: applicationsNext,
      appliedAmount,
      status: appliedAmount >= entry.amount ? 'applied' : 'queued'
    };
  });
}

// ---------------------------------------------------------------- profile
/** Queue entries earned BY this customer (they are the referrer). */
export function referralEntriesForReferrer(credits, customerId) {
  const wanted = canonKey(customerId);
  return sanitizeReferralCredits(credits).filter((entry) => canonKey(entry.referrerCustomerId) === wanted);
}

/** Totals for one referrer: credit still queued vs already deducted. */
export function referralTotalsForReferrer(credits, customerId) {
  let queuedCents = 0;
  let appliedCents = 0;
  for (const entry of referralEntriesForReferrer(credits, customerId)) {
    if (entry.status === 'cancelled') continue;
    queuedCents += cents(referralRemaining(entry));
    appliedCents += cents(entry.appliedAmount);
  }
  return { queuedTotal: rupees(queuedCents), appliedTotal: rupees(appliedCents) };
}
