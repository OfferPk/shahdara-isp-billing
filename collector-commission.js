/**
 * collector-commission.js — SISP-93: Shop Collector & Field Lineman
 * Recovery Commission Calculator (sisp_commission_rules_v1).
 *
 * Problem: shops (Waseem Abbasi, Hassan, Balla, and any custom "Cash at X
 * shop" collector) and field linemen who recover dues currently get paid
 * informally — nothing computed what each collector earned for a month.
 * This module lets the owner configure ONE optional commission rule per
 * collector (a fixed PKR amount per receipt, or a percentage of what the
 * collector collected), computes the month's earned commission from the
 * RECORDED payments only, and posts it to Monthly Expenses in one click.
 *
 * Rules default to 0 / absent: with no rule configured the feature is
 * completely inert and no commission is ever owed or posted.
 *
 * Collectors are NEVER a hardcoded name list (SISP-75 rule): they are
 * enumerated from the recorded payments themselves —
 *   - shop collectors: the shops resolveShopCollector derives from
 *     payment methods / paidBy strings (shop-settlement.js, SISP-1), and
 *   - field collectors: the distinct non-empty `paidBy` names recorded on
 *     non-shop payments (the app's own collector attribution, see
 *     dashboard-daily-closing.js resolveCollectorName).
 * A collector named only by a stored rule (no payments yet) is listed too,
 * so a rule survives quiet months and stays editable.
 *
 * Money rules:
 *   - Voided payments (SISP-34) never count — they are history, not cash.
 *   - Receipts are counted exactly like shop-settlement counts them: one
 *     recorded payment entry on a bill, grouped by PAYMENT DATE month
 *     (the same basis as buildShopSummaries' collectedThisMonth and the
 *     partner-share revenue basis).
 *   - Percentage commission rounds to the nearest cent, the house money
 *     pattern (Math.round on cents).
 *
 * Expense posting is IDEMPOTENT: the posted expense (built through the
 * existing phase3 addExpense, category 'Other expenses') is stamped with
 * a deterministic `commissionRef` of `commission:<collectorKey>:<month>`.
 * Posting the same collector + month again finds that stamp and reports
 * "already posted" instead of creating a duplicate. The stamp travels
 * with the expense through JSON backups (validatePhase3State keeps the
 * expense spread).
 *
 * Storage: rules live in localStorage under COMMISSION_RULES_KEY
 * (sisp_commission_rules_v1) and travel inside JSON backups via the
 * `settings.commissionRules` section (see core.js createJsonBackup),
 * under the usual safe-merge rule: a restore adopts the backup's rules
 * only when this device has none stored yet, and never silently
 * overwrites differing device rules.
 *
 * This module imports nothing from core.js on purpose: core.js imports
 * sanitizeCommissionRules from here for backup restore, and a core import
 * here would create a module cycle. PKR formatting and PKT dates come
 * from shop-settlement.js, which mirrors core.js the same way.
 *
 * All helpers are pure except load/saveCommissionRules and the modal
 * setup. Tests use synthetic data only.
 */

import { canonicalShopName, collectShopPayments, resolveShopCollector, formatShopPKR, pakistanToday, pakistanMonth } from './shop-settlement.js';
import { addExpense, EXPENSE_CATEGORIES } from './phase3.js';
import { t } from './nav-language.js';

export const COMMISSION_RULES_KEY = 'sisp_commission_rules_v1';

/** Commission expenses post under the existing 'Other expenses' category. */
export const COMMISSION_EXPENSE_CATEGORY = 'Other expenses';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PER_RECEIPT = 1_000_000;


function foldDigits(value) {
  // NFKC first: fullwidth digits/hyphen/dot/comma read as typed.
  // Keycap, Devanagari and Bengali digits are the same digits too.
  return String(value).normalize('NFKC').replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.charCodeAt(0) - 0x09E6))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
}

// Arabic-script letter variants are one collector identity for
// matching; the first spelling seen stays the one shown.
function foldArabic(text) {
  return String(text).replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
    .replace(/\u0629/g, '\u06C1').replace(/\u0649/g, '\u06CC');
}

// Read one field past damaged (throwing) primaries: alternate stored
// keys are read separately, the first usable value wins.
function readField(record, keys) {
  for (const key of keys) {
    try {
      const value = record ? record[key] : undefined;
      if (value !== undefined && value !== null && value !== '') return value;
    } catch { /* damaged field, try the alternate */ }
  }
  return undefined;
}

// Western (1,000,000) and lakh (10,00,000) grouping both read as typed;
// malformed grouping (1,00,0) is still not a figure.
const PLAIN_NUMBER_RE = /^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/;
const PLACEHOLDER_RE = /^(?:[-\u2013\u2014_.?]+|n\/?a|na|unknown|none|null|nil|tbd|\u0646\u0627\u0645\u0639\u0644\u0648\u0645|\u0645\u0639\u0644\u0648\u0645 \u0646\u06C1\u06CC\u06BA|\u0679\u06CC\u0633\u0679)[\s:\u06D4.]*$/i;
const GONE_STATUS = new Set(['deleted', 'archived', 'voided', 'void', 'refunded', 'bounced', 'failed', 'inactive', 'cancelled', 'canceled', 'removed', '\u0645\u0646\u0633\u0648\u062E', '\u062D\u0630\u0641']);
function flagOn(value) {
  if (value === true || value === 1) return true;
  // A written \u0646\u06C1\u06CC\u06BA (no) is never a gone flag.
  return typeof value === 'string'
    && ['true', 'yes', 'on', '1', '\u06C1\u0627\u06BA'].includes(value.normalize('NFKC').trim().toLowerCase().replace(/[\s:\u06D4.]+$/, ''));
}
function isGoneRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (flagOn(readField(record, ['deleted'])) || flagOn(readField(record, ['archived'])) || flagOn(readField(record, ['voided']))) return true;
  const clean = (v) => (typeof v === 'string' ? foldArabic(v.normalize('NFKC')).trim().toLowerCase().replace(/[\s:\u06D4.]+$/, '') : '');
  return GONE_STATUS.has(clean(readField(record, ['status']))) || GONE_STATUS.has(clean(readField(record, ['state'])));
}

/** Plain typed figure only: Urdu/Arabic digits and proper comma
 * grouping read as typed; boolean/hex/exponent/array/object and
 * malformed commas are not amounts. Null when not a figure. */
const SPACE_NUMBER_RE = /^-?(?:\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d+)?$/;
function parsePlainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Typed figures: an Rs:/PKR prefix, valid space grouping and a
  // trailing \u06C1\u0632\u0627\u0631 (thousand) read whole; malformed
  // grouping (1,00,0) is still not a figure.
  let text = foldDigits(value).trim().replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '');
  let multiplier = 1;
  const hazar = /^(.+?)\s*\u06C1\u0632\u0627\u0631$/.exec(text);
  if (hazar) { text = hazar[1].trim(); multiplier = 1000; }
  if (!PLAIN_NUMBER_RE.test(text) && !SPACE_NUMBER_RE.test(text)) return null;
  const n = Number(text.replace(/[, ]/g, '')) * multiplier;
  return Number.isFinite(n) ? n : null;
}

function moneyCents(value) {
  const n = parsePlainNumber(value);
  if (n === null) return 0;
  const cents = Math.round(n * 100);
  return Number.isSafeInteger(cents) ? cents : 0;
}

function cleanLabel(value) {
  // NFKC folds fullwidth spellings; tatweel, soft hyphen, zero-width
  // and bidi controls never split or spoof a collector identity.
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}

function isPlaceholderLabel(value) {
  return PLACEHOLDER_RE.test(cleanLabel(value));
}

/** Canonical id: case, underscore/space and fullwidth variants are one id. */
function foldPaymentId(value) {
  return foldArabic(cleanLabel(foldDigits(String(value)))).toLowerCase().replace(/[\s_]+/g, '-').replace(/-{2,}/g, '-');
}

// One payment above PKR 100,000,000 is damaged data, not a collection:
// it never adds collected cash or commission.
const MAX_PAYMENT_RUPEES = 100_000_000;

function foldKey(key) {
  const text = foldArabic(cleanLabel(foldDigits(typeof key === 'string' ? key : '')));
  const at = text.indexOf(':');
  return at < 0 ? text.toLowerCase() : `${text.slice(0, at).toLowerCase()}:${cleanLabel(text.slice(at + 1)).toLowerCase()}`;
}

function validMonth(value) {
  if (typeof value !== 'string') return null;
  // A stored slash / single-digit month reads canonically; the
  // stored record itself is never rewritten.
  const match = /^(\d{4})[-\/](\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match || match[1] === '0000') return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? `${match[1]}-${String(month).padStart(2, '0')}` : null;
}

function validDate(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim();
  const match = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(text);
  if (!match || match[1] === '0000') return null;
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days ? `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null;
}

function moneyValue(cents) {
  return Math.round(cents) / 100;
}

function roundMoney(value) {
  return moneyValue(moneyCents(value));
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Stable collector keys: `shop:<Shop Name>` / `field:<paidBy name>`. */
export function commissionCollectorKey(kind, label) {
  return `${kind === 'shop' ? 'shop' : 'field'}:${cleanLabel(label)}`;
}

/**
 * Flattens every NON-shop payment in the ledger state, oldest first.
 * Shop payments are shop-settlement's domain (collectShopPayments); this
 * is its field counterpart with the same traversal and the same SISP-34
 * rule: voided receipts are skipped entirely.
 */
export function collectFieldPayments(state) {
  const out = [];
  const seenPaymentIds = new Set();
  let customers = [];
  try { customers = state && Array.isArray(state.customers) ? state.customers : []; } catch { customers = []; }
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
    let bills = [];
    try { bills = Array.isArray(customer.bills) ? customer.bills : []; } catch { continue; }
    // Batch 20: a reversal entry carries no collector of its own
    // (the undo fields are date/amount/method/link only) — it claws
    // back from the ORIGINAL payment's collector, found by the link
    // on the same customer.
    const originalsById = new Map();
    for (const bill of bills) {
      for (const payment of (bill && Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object') continue;
        const id = readField(payment, ['id', 'payment_id', 'paymentId']);
        if (id !== null && id !== undefined && String(id).trim() !== '' && !originalsById.has(String(id).trim())) {
          originalsById.set(String(id).trim(), payment);
        }
      }
    }
    for (const bill of bills) {
      if (!bill || typeof bill !== 'object') continue;
      let payments = [];
      try { payments = Array.isArray(bill.payments) ? bill.payments : []; } catch { continue; }
      for (const payment of payments) {
        if (!payment || typeof payment !== 'object') continue;
        try {
        // Voided variants and gone statuses are history, not cash:
        // they never earn commission.
        if (isGoneRecord(payment)) continue;
        let paidBy = readField(payment, ['paidBy', 'paid_by', 'collector', 'collector_name']);
        const method = readField(payment, ['method', 'payment_method']);
        if (resolveShopCollector(method, paidBy) !== null) continue;
        const reversalLink = payment.reversalLink && typeof payment.reversalLink === 'object' ? payment.reversalLink : null;
        const reversesId = reversalLink ? String(reversalLink.reversesPaymentId ?? '').trim() : '';
        const rawAmountForReversal = parsePlainNumber(readField(payment, ['amount', 'amount_amount', 'collected_amount']));
        const isReversal = rawAmountForReversal !== null && rawAmountForReversal < 0 && reversesId !== '';
        if (isReversal && (paidBy === null || paidBy === undefined || isPlaceholderLabel(paidBy))) {
          const original = originalsById.get(reversesId);
          if (original) paidBy = readField(original, ['paidBy', 'paid_by', 'collector', 'collector_name']);
        }
        // One recorded payment counts once: a duplicated entry with
        // the same payment id never earns commission twice.
        const paymentId = readField(payment, ['id', 'payment_id', 'paymentId']) ?? null;
        // A placeholder id identifies nothing, so it never dedupes two
        // real payments into one; a canonical id dedupes its variants.
        if (paymentId !== null && paymentId !== '' && !isPlaceholderLabel(String(paymentId))) {
          const idKey = foldPaymentId(paymentId);
          if (seenPaymentIds.has(idKey)) continue;
          seenPaymentIds.add(idKey);
        }
        const rawDate = readField(payment, ['date', 'payment_date', 'paymentDate']);
        const parsedAmount = parsePlainNumber(readField(payment, ['amount', 'amount_amount', 'collected_amount']));
        out.push({
          collector: isPlaceholderLabel(paidBy) ? '' : cleanLabel(paidBy),
          customerId: readField(customer, ['id']) ?? null,
          customerNumber: readField(customer, ['customerNumber']) ?? null,
          billMonth: readField(bill, ['month']) ?? '',
          paymentId,
          date: validDate(rawDate) || (typeof rawDate === 'string' ? rawDate : ''),
          // Batch 20: a genuine reversal keeps its negative amount
          // so the month it was recorded in nets; a plain negative
          // row is damaged data and still reads 0.
          amount: parsedAmount === null || Math.abs(parsedAmount) > MAX_PAYMENT_RUPEES ? 0
            : (isReversal ? parsedAmount : Math.max(0, parsedAmount)),
          method: method ?? ''
        });
        } catch { continue; } // a throwing getter is damaged, never a crash
      }
    }
  }
  out.sort((a, b) => {
    const da = DATE_RE.test(a.date) ? a.date : '9999-99-99';
    const db = DATE_RE.test(b.date) ? b.date : '9999-99-99';
    if (da !== db) return da < db ? -1 : 1;
    return String(a.paymentId ?? '') < String(b.paymentId ?? '') ? -1 : 1;
  });
  return out;
}

/**
 * Every collector the calculator knows about, derived from recorded
 * payments plus any stored rules. Shops first, then field collectors,
 * each alphabetical. Returns [{ key, kind, label }].
 */
export function listCommissionCollectors(state, rules = []) {
  const byKey = new Map();
  const add = (kind, label) => {
    const name = cleanLabel(label);
    if (!name || isPlaceholderLabel(name)) return;
    const key = commissionCollectorKey(kind, name);
    // Case/space variants of one collector are one collector; the
    // first spelling seen is the one shown.
    if (!byKey.has(foldKey(key))) byKey.set(foldKey(key), { key, kind, label: name });
  };
  for (const payment of collectShopPayments(state)) add('shop', payment.shop);
  for (const payment of collectFieldPayments(state)) add('field', payment.collector);
  for (const rule of sanitizeCommissionRules(rules)) {
    if (!byKey.has(foldKey(rule.collectorKey))) {
      byKey.set(foldKey(rule.collectorKey), { key: rule.collectorKey, kind: rule.kind, label: rule.label });
    }
  }
  return [...byKey.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'shop' ? -1 : 1;
    return a.label < b.label ? -1 : a.label > b.label ? 1 : 0;
  });
}

/** Drops malformed rule entries; keeps only known fields, clamped. */
export function sanitizeCommissionRules(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    try {
    // Kind/mode read canonically: case and fullwidth variants are the
    // same rule, never a silently different one.
    if (isGoneRecord(entry)) continue;
    const kindText = cleanLabel(readField(entry, ['kind', 'collector_kind', 'collectorKind'])).toLowerCase();
    const kind = kindText === 'shop' ? 'shop' : kindText === 'field' ? 'field' : null;
    if (!kind) continue;
    // OWNER-CASH-SHOP: a shop rule's identity is the CANONICAL collector,
    // so a rule stored for the legacy 'Hassan Shop' / 'Balla Shop' keeps
    // applying to the one unified "Hassan Balla Shop" (first rule wins
    // when both legacy names were configured). Field rules pass through.
    const rawLabel = readField(entry, ['label', 'collector_name', 'collectorName', 'name']);
    const label = kind === 'shop'
      ? canonicalShopName(cleanLabel(rawLabel).slice(0, 120))
      : cleanLabel(rawLabel).slice(0, 120);
    if (!label || isPlaceholderLabel(label)) continue;
    // A rule's key is always derived from its own kind + label: a
    // stored key naming another collector never redirects the rule.
    const collectorKey = commissionCollectorKey(kind, label);
    if (seen.has(foldKey(collectorKey))) continue;
    seen.add(foldKey(collectorKey));
    const perReceiptFixedRaw = parsePlainNumber(readField(entry, ['perReceiptFixed', 'per_receipt_fixed', 'per_receipt_amount', 'perReceiptAmount']));
    const percentageRaw = parsePlainNumber(readField(entry, ['percentageOfCollection', 'percentage_of_collection', 'percent_of_collection', 'percentage']));
    out.push({
      collectorKey,
      kind,
      label,
      mode: ['percent', 'percentage'].includes(cleanLabel(readField(entry, ['mode', 'rule_mode', 'ruleMode'])).toLowerCase()) ? 'percent' : 'perReceipt',
      perReceiptFixed: perReceiptFixedRaw !== null
        ? Math.min(MAX_PER_RECEIPT, Math.max(0, roundMoney(perReceiptFixedRaw)))
        : 0,
      percentageOfCollection: percentageRaw !== null
        ? Math.min(100, Math.max(0, roundMoney(percentageRaw)))
        : 0
    });
    } catch { continue; } // a throwing getter is damaged, never a crash
  }
  return out;
}

/** The rule for one collector, or the inert default (mode perReceipt, 0). */
export function ruleForCollector(rules, collectorKey) {
  const found = sanitizeCommissionRules(rules).find((rule) => foldKey(rule.collectorKey) === foldKey(collectorKey));
  return found || { collectorKey, kind: 'field', label: '', mode: 'perReceipt', perReceiptFixed: 0, percentageOfCollection: 0 };
}

/** Returns a NEW rules array with the collector's rule inserted/replaced. */
export function upsertCommissionRule(rules, rule) {
  const cleaned = sanitizeCommissionRules([rule]);
  if (cleaned.length === 0) return sanitizeCommissionRules(rules);
  const next = sanitizeCommissionRules(rules).filter((r) => foldKey(r.collectorKey) !== foldKey(cleaned[0].collectorKey));
  next.push(cleaned[0]);
  return next;
}

/** Reads commission rules; [] on missing/corrupt storage. */
export function loadCommissionRules(storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return [];
    const raw = store.getItem(COMMISSION_RULES_KEY);
    if (!raw) return [];
    return sanitizeCommissionRules(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Persists commission rules (sanitized); never throws. */
export function saveCommissionRules(rules, storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return false;
    store.setItem(COMMISSION_RULES_KEY, JSON.stringify(sanitizeCommissionRules(rules)));
    return true;
  } catch {
    return false;
  }
}

/** Deterministic idempotency stamp for a collector + month posting. */
export function commissionExpenseRef(collectorKey, month) {
  // Canonical stamp: case/fullwidth/tatweel variants of one collector
  // and month are one posting, so idempotency cannot be dodged by
  // respelling the collector.
  return `commission:${foldKey(collectorKey)}:${validMonth(month) || cleanLabel(month).toLowerCase()}`;
}

function foldExpenseRef(value) {
  if (typeof value !== 'string') return '';
  // The stored stamp only, read canonically: Arabic-variant
  // collector and a slash / single-digit month are the same posting.
  const text = foldArabic(foldDigits(cleanLabel(value))).toLowerCase();
  const at = text.lastIndexOf(':');
  if (at < 0) return text;
  const month = validMonth(text.slice(at + 1).trim());
  return month ? `${text.slice(0, at)}:${month}` : text;
}

/** The expense a previous posting created for this collector + month. */
export function findCommissionExpense(state, collectorKey, month) {
  const ref = commissionExpenseRef(collectorKey, month);
  let expenses = [];
  try { expenses = state && Array.isArray(state.expenses) ? state.expenses : []; } catch { expenses = []; }
  return expenses.find((expense) => {
    try { return expense && foldExpenseRef(readField(expense, ['commissionRef', 'commission_ref'])) === ref; } catch { return false; }
  }) || null;
}

/**
 * Monthly commission report. Activity is grouped by PAYMENT DATE month.
 * Each row: { key, kind, label, receipts, collected, mode, perReceiptFixed,
 * percentageOfCollection, commission, posted, postedExpenseId }.
 * Rows are the union of collectors with activity in the month and
 * collectors known from payments/rules; sorted shops first, then by
 * commission earned (highest first), then label.
 */
export function buildMonthlyCommission(state, rules, month) {
  const cleanRules = sanitizeCommissionRules(rules);
  const targetMonth = validMonth(month) || pakistanMonth();
  const activity = new Map();
  const bump = (key, amount) => {
    const row = activity.get(foldKey(key)) || { receipts: 0, collectedCents: 0 };
    const parsed = parsePlainNumber(amount);
    // Batch 20: reversal rows arrive negative (shop tray / field
    // collector) and net the collected total — and therefore a
    // percentage commission — in the month recorded; receipts count
    // positive entries only, so a per-receipt rule is not paid
    // twice for money that came back. Collected may go negative in
    // a clawback month; the commission figure follows it honestly.
    if (parsed !== null && parsed > 0) row.receipts += 1;
    row.collectedCents += parsed === null || Math.abs(parsed) > MAX_PAYMENT_RUPEES ? 0 : moneyCents(amount);
    activity.set(foldKey(key), row);
  };
  const seenShopPaymentIds = new Set();
  for (const payment of collectShopPayments(state)) {
    const date = validDate(payment.date);
    if (!date || date.slice(0, 7) !== targetMonth) continue;
    if (payment.paymentId !== null && payment.paymentId !== undefined && payment.paymentId !== '' && !isPlaceholderLabel(String(payment.paymentId))) {
      const idKey = foldPaymentId(payment.paymentId);
      if (seenShopPaymentIds.has(idKey)) continue;
      seenShopPaymentIds.add(idKey);
    }
    bump(commissionCollectorKey('shop', payment.shop), payment.amount);
  }
  for (const payment of collectFieldPayments(state)) {
    if (!payment.collector) continue;
    const date = validDate(payment.date);
    if (date && date.slice(0, 7) === targetMonth) {
      bump(commissionCollectorKey('field', payment.collector), payment.amount);
    }
  }
  const rows = listCommissionCollectors(state, cleanRules).map((collector) => {
    const rule = ruleForCollector(cleanRules, collector.key);
    const act = activity.get(foldKey(collector.key)) || { receipts: 0, collectedCents: 0 };
    const collected = moneyValue(act.collectedCents);
    const commissionCents = rule.mode === 'percent'
      ? Math.round(act.collectedCents * rule.percentageOfCollection / 100)
      : act.receipts * moneyCents(rule.perReceiptFixed);
    const postedExpense = findCommissionExpense(state, collector.key, targetMonth);
    return {
      key: collector.key,
      kind: collector.kind,
      label: collector.label,
      receipts: act.receipts,
      collected,
      mode: rule.mode,
      perReceiptFixed: rule.perReceiptFixed,
      percentageOfCollection: rule.percentageOfCollection,
      commission: moneyValue(commissionCents),
      posted: postedExpense !== null,
      postedExpenseId: postedExpense ? (postedExpense.id ?? null) : null
    };
  });
  rows.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'shop' ? -1 : 1;
    if (b.commission !== a.commission) return b.commission - a.commission;
    return a.label < b.label ? -1 : a.label > b.label ? 1 : 0;
  });
  return {
    month: targetMonth,
    rows,
    totalReceipts: rows.reduce((sum, row) => sum + row.receipts, 0),
    totalCollected: moneyValue(rows.reduce((sum, row) => sum + moneyCents(row.collected), 0)),
    totalCommission: moneyValue(rows.reduce((sum, row) => sum + moneyCents(row.commission), 0))
  };
}

/** Expense date for a commission month: month end, never in the future. */
export function commissionExpenseDate(month, referenceDate = new Date()) {
  const targetMonth = validMonth(month) || pakistanMonth(referenceDate);
  const [year, monthNum] = targetMonth.split('-').map((part) => parseInt(part, 10));
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const monthEnd = `${targetMonth}-${String(lastDay).padStart(2, '0')}`;
  const today = pakistanToday(referenceDate);
  return monthEnd <= today ? monthEnd : today;
}

/** Human-readable expense note (record data, like settlement receipts). */
export function commissionExpenseNote(row, month) {
  const safe = row && typeof row === 'object' ? row : {};
  const percentage = parsePlainNumber(safe.percentageOfCollection);
  const perReceipt = parsePlainNumber(safe.perReceiptFixed);
  const collected = parsePlainNumber(safe.collected);
  const receipts = Number.isSafeInteger(safe.receipts) && safe.receipts > 0 ? safe.receipts : 0;
  const ruleText = safe.mode === 'percent'
    ? `${percentage === null ? 0 : Math.min(100, Math.max(0, percentage))}% of collection`
    : `${formatShopPKR(perReceipt === null ? 0 : Math.max(0, perReceipt))} per receipt`;
  const noteLabel = isPlaceholderLabel(safe.label) ? '' : cleanLabel(safe.label);
  return `Collector commission — ${noteLabel} — ${validMonth(month) || cleanLabel(month)} — ${receipts} receipts, collected ${formatShopPKR(collected === null ? 0 : Math.max(0, collected))}, rule ${ruleText}`.slice(0, 1000);
}

/**
 * Posts one report row's commission to Monthly Expenses through the
 * existing phase3 expense store. IDEMPOTENT: when an expense already
 * carries this collector + month's commissionRef stamp, the state is
 * returned untouched with alreadyPosted: true. Throws when there is no
 * commission to post. Returns a NEW state; the input is never mutated.
 */
export function postCommissionExpense(state, row, month, referenceDate = new Date()) {
  const rowKey = row && typeof row === 'object' ? readField(row, ['key', 'collectorKey']) : undefined;
  const keyLabel = typeof rowKey === 'string' && rowKey.includes(':') ? rowKey.slice(rowKey.indexOf(':') + 1) : rowKey;
  if (!row || typeof row !== 'object' || !cleanLabel(rowKey) || isPlaceholderLabel(keyLabel)) throw new Error('Choose a collector to post commission for.');
  const targetMonth = validMonth(month) || pakistanMonth(referenceDate);
  const existing = findCommissionExpense(state, rowKey, targetMonth);
  if (existing) return { state, expense: existing, alreadyPosted: true };
  const parsedCommission = parsePlainNumber(readField(row, ['commission', 'commission_amount']));
  const commission = parsedCommission === null ? 0 : roundMoney(parsedCommission);
  if (!Number.isFinite(commission) || commission <= 0 || commission > MAX_PAYMENT_RUPEES || !Number.isSafeInteger(Math.round(commission * 100))) throw new Error('No commission to post for this collector and month.');
  if (!EXPENSE_CATEGORIES.includes(COMMISSION_EXPENSE_CATEGORY)) throw new Error('Commission expense category is unavailable.');
  const withExpense = addExpense(state, {
    date: commissionExpenseDate(targetMonth, referenceDate),
    amount: commission,
    category: COMMISSION_EXPENSE_CATEGORY,
    notes: commissionExpenseNote(row, targetMonth)
  }, referenceDate);
  const previousIds = new Set((Array.isArray(state?.expenses) ? state.expenses : []).map((expense) => expense && expense.id));
  const expenses = withExpense.expenses.map((expense) => {
    if (!expense || previousIds.has(expense.id)) return expense;
    return {
      ...expense,
      commissionRef: commissionExpenseRef(rowKey, targetMonth),
      commissionCollector: isPlaceholderLabel(row.label) ? '' : String(row.label || ''),
      commissionMonth: targetMonth
    };
  });
  return { state: { ...withExpense, expenses }, expense: expenses.find((expense) => expense && !previousIds.has(expense.id)) || null, alreadyPosted: false };
}

/**
 * Wires the collector commission modal (dialog in index.html). Pure logic
 * lives above; this controller only renders and delegates persistence:
 * rules via load/saveCommissionRules, ledger changes via onUpdateState.
 */
export function setupCommissionModal(getState, { onUpdateState, onToast, onRulesChanged } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('commissionModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  const monthInput = $('commissionMonthInput');
  const rowsBox = $('commissionRows');
  const totalsBox = $('commissionTotals');
  let currentMonth = pakistanMonth();

  function render() {
    if (!rowsBox) return;
    const state = getState() || { customers: [], expenses: [] };
    const rules = loadCommissionRules();
    const report = buildMonthlyCommission(state, rules, currentMonth);
    if (monthInput && monthInput.value !== currentMonth) monthInput.value = currentMonth;
    if (report.rows.length === 0) {
      rowsBox.innerHTML = `<p class="shop-settlement-empty">${escapeHtml(t('comm_empty'))}</p>`;
    } else {
      rowsBox.innerHTML = report.rows.map((row) => `
        <article class="shop-settlement-card commission-card" data-key="${escapeHtml(row.key)}">
          <h3>${escapeHtml(row.label)} <span class="commission-badge">${escapeHtml(row.kind === 'shop' ? t('comm_kind_shop') : t('comm_kind_field'))}</span></h3>
          <p><span>${escapeHtml(t('comm_receipts'))}</span><strong>${escapeHtml(String(row.receipts))}</strong></p>
          <p><span>${escapeHtml(t('comm_collected'))}</span><strong>${escapeHtml(formatShopPKR(row.collected))}</strong></p>
          <div class="commission-rule-row">
            <label>${escapeHtml(t('comm_rule_label'))}
              <select class="form-input commission-mode" data-key="${escapeHtml(row.key)}">
                <option value="perReceipt" ${row.mode === 'perReceipt' ? 'selected' : ''}>${escapeHtml(t('comm_mode_per_receipt'))}</option>
                <option value="percent" ${row.mode === 'percent' ? 'selected' : ''}>${escapeHtml(t('comm_mode_percent'))}</option>
              </select>
            </label>
            <label>${escapeHtml(t('comm_value_label'))}
              <input class="form-input commission-value" data-key="${escapeHtml(row.key)}" type="number" min="0" step="any" inputmode="decimal" value="${escapeHtml(String(row.mode === 'percent' ? row.percentageOfCollection : row.perReceiptFixed))}">
            </label>
          </div>
          <p><span>${escapeHtml(t('comm_commission'))}</span><strong>${escapeHtml(formatShopPKR(row.commission))}</strong></p>
          ${row.posted
            ? `<p class="commission-posted">${escapeHtml(t('comm_posted_label'))}</p>`
            : `<button type="button" class="secondary-button commission-post-btn" data-commission-post="${escapeHtml(row.key)}" ${row.commission <= 0 ? 'disabled' : ''}>${escapeHtml(t('comm_post_btn'))}</button>`}
        </article>`).join('');
    }
    if (totalsBox) {
      totalsBox.textContent = report.rows.length === 0
        ? ''
        : t('comm_totals', null, { receipts: report.totalReceipts, collected: formatShopPKR(report.totalCollected), commission: formatShopPKR(report.totalCommission) });
    }
  }

  function saveRule(key, mode, value) {
    const state = getState() || { customers: [], expenses: [] };
    const current = loadCommissionRules();
    const collector = listCommissionCollectors(state, current).find((c) => c.key === key);
    if (!collector) return;
    const previous = ruleForCollector(current, key);
    const cleanMode = mode === 'percent' ? 'percent' : 'perReceipt';
    const rules = upsertCommissionRule(current, {
      collectorKey: key,
      kind: collector.kind,
      label: collector.label,
      mode: cleanMode,
      perReceiptFixed: cleanMode === 'percent' ? previous.perReceiptFixed : value,
      percentageOfCollection: cleanMode === 'percent' ? value : previous.percentageOfCollection
    });
    saveCommissionRules(rules);
    onRulesChanged && onRulesChanged(rules);
    onToast && onToast(t('comm_rule_saved', null, { collector: collector.label }));
    render();
  }

  if (monthInput) monthInput.addEventListener('change', () => {
    if (MONTH_RE.test(monthInput.value)) currentMonth = monthInput.value;
    render();
  });
  if (rowsBox) {
    rowsBox.addEventListener('change', (event) => {
      const card = event.target.closest('.commission-card');
      if (!card) return;
      const modeSelect = card.querySelector('.commission-mode');
      const valueInput = card.querySelector('.commission-value');
      if (event.target === modeSelect || event.target === valueInput) {
        saveRule(card.getAttribute('data-key'), modeSelect ? modeSelect.value : 'perReceipt', valueInput ? valueInput.value : 0);
      }
    });
    rowsBox.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-commission-post]');
      if (!btn) return;
      const key = btn.getAttribute('data-commission-post');
      const state = getState() || { customers: [], expenses: [] };
      const report = buildMonthlyCommission(state, loadCommissionRules(), currentMonth);
      const row = report.rows.find((r) => r.key === key);
      if (!row) return;
      try {
        const result = postCommissionExpense(state, row, currentMonth);
        if (result.alreadyPosted) {
          onToast && onToast(t('comm_already_posted', null, { collector: row.label, month: currentMonth }));
        } else {
          onUpdateState && onUpdateState(result.state);
          onToast && onToast(t('comm_posted_toast', null, { collector: row.label, amount: formatShopPKR(row.commission), month: currentMonth }));
        }
      } catch (error) {
        onToast && onToast(error && error.message ? error.message : t('comm_nothing_to_post', null, { collector: row.label, month: currentMonth }));
      }
      render();
    });
  }
  const closeBtn = $('commissionCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  const openBtn = typeof document !== 'undefined' ? document.getElementById('openCommissionModalBtn') : null;
  if (openBtn) openBtn.addEventListener('click', () => {
    currentMonth = pakistanMonth();
    render();
    dialog.showModal();
  });

  return {
    open() {
      currentMonth = pakistanMonth();
      render();
      dialog.showModal();
    },
    refresh: render
  };
}
