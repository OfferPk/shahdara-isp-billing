/**
 * bulk-tariff-updater.js — SISP-81: Bulk Package Tariff Updater &
 * Rate-Lock Protection Wizard.
 *
 * Lets the owner change the monthly fee for EVERY active customer on
 * one catalogue package in a single confirmed pass — e.g. moving all
 * Rs. 2,000 customers to Rs. 2,200 when the upstream tariff rises —
 * and then send each of them a WhatsApp rate-revision notice.
 *
 * RATE LOCK (the whole point of the phase): the update goes through
 * core updateCustomerProfile — the same audited plan path as the
 * profile Edit form and applyCustomerPlan — and NEVER calls
 * saveBillMonth, generateMonthlyBillsThroughCurrentMonth or any bill
 * writer. updateCustomerProfile itself enforces the lock: a price
 * change appends the packageHistory audit entry and records the new
 * rate in monthlyPriceSchedule effective the NEXT month when the
 * current month's bill already exists (the current month only when
 * no bill exists for it yet — an unissued bill is not rate-locked).
 * Every already-priced bill therefore keeps its amount byte for byte;
 * the new rate prices only future cycles, via the schedule rule the
 * billing engine already uses (applicableScheduleAmount).
 *
 * Deliberate contrast with Quick Collect's changeCustomerPackage
 * (PR #507): that single-customer flow REPRICES the current month's
 * bill on purpose. A bulk tariff revision must not — a hundred
 * already-issued bills changing silently is exactly the accident
 * this wizard exists to prevent.
 *
 * Filter honesty:
 *   - Package truth is the catalogue: a customer matches a package
 *     only when billPackageByLabel(customer.packageSpeed) resolves
 *     to it (house precedent — currentPackageInfo in
 *     upsell-optimizer.js, reused here). Free-text labels that match
 *     no catalogue entry never match; speeds are never invented.
 *   - The current fee is monthlySellingAmount when positive, else
 *     the catalogue price (currentPackageInfo's rule). The operator
 *     may pin the filter to one current fee, or leave it open to
 *     catch custom-fee customers on the same package label.
 *   - Only ACTIVE customers (serviceStatus === 'active', not
 *     archived) are updated. FREE connections (isFreeConnection) are
 *     EXCLUDED and counted separately in the preview: a FREE
 *     connection is never billed, so moving its "fee" would be a
 *     fiction (documented choice).
 *
 * Data safety: synthetic data only in tests; the wizard writes
 * nothing but the plan fields above, one customer at a time, and
 * collects per-customer failures instead of aborting the batch.
 */

import { BILL_PACKAGES, billPackageById } from './package-catalog.js';
import { updateCustomerProfile } from './core.js';
import { currentPackageInfo } from './upsell-optimizer.js';
import { formatWhatsAppUrl } from './form-validation.js';
import { pakistanMonthKey } from './billing-cycle.js';
import { t } from './nav-language.js';

/** Staff name stamped on every packageHistory entry this wizard writes. */
export const TARIFF_STAFF_NAME = 'Bulk tariff update';

const cents = (value) => Math.round(Number(value) * 100);

// Operator-typed amounts may carry Urdu/Arabic/fullwidth digits, thousand
// commas, an Arabic decimal mark or an Rs/PKR prefix (pasted from a bill or
// typed on an Urdu keyboard). Only a plain decimal survives: hex, exponent,
// boolean, array and object inputs are never coerced into a fee.
function parseTariffAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = unwrapBracket(value.normalize('NFKC')
    .replace(/[\u034F\uFE0F\u061D]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u066B/g, '.').replace(/[,\u066C]/g, '')
    .trim().replace(/^(?:rs\.?|pkr|\u20A8)\s*/i, '')
    .replace(/\s*(?:\/-|rs\.?|pkr|\u20A8|روپے|rupees|only)\s*$/i, '').trim())
    .replace(/^(?:rs\.?|pkr|\u20A8)\s*/i, '')
    .replace(/\s*(?:\/-|rs\.?|pkr|\u20A8|روپے|rupees|only)\s*$/i, '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}
const unwrapBracket = (value) => {
  let text = String(value ?? '').trim();
  const pairs = { '[': ']', '(': ')', '{': '}' };
  while (text.length >= 2 && pairs[text[0]] && text.endsWith(pairs[text[0]])) {
    text = text.slice(1, -1).trim();
  }
  return text;
};
const cleanNoticeText = (value) => unwrapBracket(
  String(value ?? '').normalize('NFKC')
    .replace(/[\u0640\u00AD\u034F\u200B-\u200D\u2060\uFEFF\uFE0F\u061C\u061D\u202A-\u202E\u2066-\u2069]/g, '')
).replace(/\s+/g, ' ').trim();
const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pkr = (n) => `PKR ${(parseTariffAmount(n) ?? 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;


// Re-audit guards (2026-12-20): stored flags/status/ids arrive in many
// spellings from imports and older saves. A gone or FREE customer must
// never be tariff-updated because the flag was the word 'yes' instead
// of boolean true, an active customer must not be skipped for 'Active.',
// and the same customer under id 9 / '09' must be updated once — the
// stored id itself is never rewritten, only the lookup key folds.
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const foldWord = (value) => String(value ?? '').normalize('NFKC')
  .replace(/[\u0640\u00AD\u034F\u200B-\u200D\u2060\uFEFF\uFE0F\u061C\u061D\u202A-\u202E\u2066-\u2069]/g, '')
  .trim().toLowerCase().replace(/[.!؟?]+$/g, '').replace(/[\s_-]+/g, ' ').trim();
const PLACEHOLDER_WORDS = new Set(['unknown', 'n/a', 'na', 'none', 'null', 'undefined', '-', '--', 'tbd', 'not set', 'نامعلوم']);
// Re-audit 2 (2026-12-21): compound placeholders, bracket paste,
// extended invisible marks, snake_case backup fields, wrapper lists,
// dot/month-name months and an absurd-fee ceiling. n/a folds to na
// before splitting; stored spelling/schema/counters never rewritten.
const isPlaceholderWord = (value) => {
  const folded = foldWord(value);
  if (PLACEHOLDER_WORDS.has(folded) || /^[-\s]+$/.test(String(value ?? '').trim())) return true;
  const tokens = folded.replace(/n\/a/g, 'na').split(/[\s\/|+,;]+/).filter(Boolean);
  return tokens.length >= 2 && tokens.every((token) => PLACEHOLDER_WORDS.has(token));
};
const unwrapList = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    for (const key of ['items', 'data', 'records']) {
      const inner = safeGet(value, key);
      if (Array.isArray(inner)) return inner;
      if (inner && typeof inner === 'object') return [inner];
    }
    return [value];
  }
  return [];
};
const fieldOf = (obj, keys) => {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
};
const flagIsSet = (value, words) => value === true || value === 1
  || (typeof value === 'string' && words.includes(foldWord(value)));
const isArchivedFlag = (value) => flagIsSet(value, ['yes', 'haan', 'han', 'true', 'archived', 'archive']);
const isFreeFlag = (value) => flagIsSet(value, ['yes', 'haan', 'han', 'true', 'free', 'free connection', 'muft', 'مفت']);
const isActiveStatus = (value) => ['active', 'فعال'].includes(foldWord(value));
function tariffIdKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const text = unwrapBracket(String(value ?? '').normalize('NFKC')
    .replace(/[\u034F\uFE0F\u061D]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim());
  return /^\d+$/.test(text) ? (text.replace(/^0+(?=\d)/, '')) : text;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function parseTariffMonth(month) {
  const text = unwrapBracket(String(month ?? '').normalize('NFKC')
    .replace(/[\u034F\uFE0F\u061D]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim());
  const match = /^(\d{4})[-\/.](\d{1,2})(?:[-\/.](\d{1,2}))?(?:[T ].*)?$/.exec(text);
  if (match) {
    const year = Number(match[1]); const mon = Number(match[2]);
    const key = `${match[1]}-${String(mon).padStart(2, '0')}`;
    return year >= 1900 && year <= 2100 && mon >= 1 && mon <= 12 ? { year, mon, key } : null;
  }
  const named = /^(?:([A-Za-z]{3,9})[-\s]+(\d{4})|(\d{4})[-\s]+([A-Za-z]{3,9}))$/.exec(text);
  if (named) {
    const name = (named[1] || named[4]).toLowerCase();
    const year = Number(named[2] || named[3]);
    const mon = MONTH_NAMES.findIndex((monthName) => monthName.toLowerCase().startsWith(name)) + 1;
    if (mon >= 1 && year >= 1900 && year <= 2100) {
      return { year, mon, key: `${year}-${String(mon).padStart(2, '0')}` };
    }
  }
  return null;
}

/** 'YYYY-MM' one month later (pure string math — no Date/timezone drift).
 * An invalid month key yields null, never a fabricated '2026-14'. */
export function nextTariffMonth(month) {
  const parsed = parseTariffMonth(month);
  if (!parsed) return null;
  return parsed.mon === 12
    ? `${parsed.year + 1}-01`
    : `${parsed.year}-${String(parsed.mon + 1).padStart(2, '0')}`;
}

/** 'November 2026' for a 'YYYY-MM' key (notice + preview display). */
export function tariffMonthLabel(month) {
  const parsed = parseTariffMonth(month);
  if (!parsed) return String(month ?? '');
  return `${MONTH_NAMES[parsed.mon - 1]} ${parsed.year}`;
}

/**
 * The month the new rate first prices for this customer — the exact
 * rule updateCustomerProfile applies to its price-schedule entry:
 * the next month when the current month's bill already exists (that
 * bill is rate-locked), otherwise the current (still unissued) month.
 */
export function tariffEffectiveMonth(customer, referenceDate = new Date()) {
  const currentMonth = pakistanMonthKey(referenceDate);
  const bills = unwrapList(fieldOf(customer, ['bills', 'bill_list']));
  const currentBillExists = bills.some(bill => parseTariffMonth(
    fieldOf(bill, ['month', 'bill_month', 'monthKey', 'month_key']))?.key === currentMonth);
  return currentBillExists ? nextTariffMonth(currentMonth) : currentMonth;
}

/**
 * Normalize a rate filter value: a positive finite number, or null
 * when the operator left the current-fee field open (match any fee).
 */
function normalizeRate(value) {
  if (value === null || value === undefined || value === '') return null;
  const amount = parseTariffAmount(value);
  return amount !== null && amount > 0 ? Math.round(amount * 100) / 100 : null;
}

// A current-fee filter the operator actually typed but that does not parse
// (garbage, zero, negative) must never silently widen to "match any fee".
function hasInvalidRateFilter(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  return normalizeRate(value) === null;
}

/** Validate the requested new rate; returns it as a clean number. */
export function validateTariffNewRate(newRate, currentRate = null) {
  const next = normalizeRate(newRate);
  if (next === null) throw new Error('Enter a new monthly fee greater than zero.');
  if (next > 1000000) throw new Error('The new fee is too large. Check the amount and try again.');
  const current = normalizeRate(currentRate);
  if (current !== null && cents(next) === cents(current)) {
    throw new Error('The new fee is the same as the current fee.');
  }
  return next;
}

/**
 * The customers a tariff pass would touch: active, non-archived,
 * catalogue-matched to the package, optionally pinned to one current
 * fee. FREE connections that otherwise match are counted in
 * freeSkipped, never returned as rows.
 *
 * @returns {{ rows: Array, freeSkipped: number, plan: Object|null }}
 */
export function listTariffMatches(state, { packageId = '', currentRate = null } = {}) {
  const plan = billPackageById(packageId);
  if (!plan) return { rows: [], freeSkipped: 0, plan: null };
  if (hasInvalidRateFilter(currentRate)) return { rows: [], freeSkipped: 0, plan };
  const rate = normalizeRate(currentRate);
  const rows = [];
  let freeSkipped = 0;
  const seenIds = new Set();
  const customers = unwrapList(safeGet(state, 'customers'));
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object') continue;
    if (isArchivedFlag(fieldOf(customer, ['archived', 'is_archived', 'isArchived']))) continue;
    // A row without an id cannot be updated safely (an undefined-id lookup
    // could land on the wrong record), and a duplicated id must be
    // updated — and noticed — exactly once. Placeholder ids ('unknown',
    // 'N/A') are no id at all. A throwing getter skips that row only,
    // never the whole batch.
    const rawId = safeGet(customer, 'id');
    if (rawId === null || rawId === undefined || rawId === '' || isPlaceholderWord(rawId)) continue;
    const cleanId = typeof rawId === 'string' ? unwrapBracket(rawId) : rawId;
    const idKey = tariffIdKey(rawId);
    if (!idKey || seenIds.has(idKey)) continue;
    if (!isActiveStatus(fieldOf(customer, ['serviceStatus', 'service_status']))) continue;
    let info;
    try {
      info = currentPackageInfo({
        packageSpeed: fieldOf(customer, ['packageSpeed', 'package_speed', 'packageLabel', 'package_label']),
        monthlySellingAmount: fieldOf(customer, ['monthlySellingAmount', 'monthly_selling_amount', 'monthlyFee', 'monthly_fee'])
      });
    } catch { continue; }
    if (info.packageId !== plan.id || info.fee === null) continue;
    if (rate !== null && cents(info.fee) !== cents(rate)) continue;
    seenIds.add(idKey);
    if (isFreeFlag(fieldOf(customer, ['isFreeConnection', 'is_free_connection', 'isFree']))) { freeSkipped++; continue; }
    rows.push({
      customerId: cleanId,
      customerNumber: fieldOf(customer, ['customerNumber', 'customer_number']),
      name: safeGet(customer, 'name') ?? '',
      phone: safeGet(customer, 'phone') ?? '',
      mohalla: safeGet(customer, 'mohalla') ?? '',
      packageId: plan.id,
      packageLabel: info.label || plan.label,
      speedMbps: info.speedMbps,
      oldRate: info.fee
    });
  }
  const numberKey = (row) => parseTariffAmount(row.customerNumber) ?? Number.POSITIVE_INFINITY;
  rows.sort((a, b) => numberKey(a) - numberKey(b));
  return { rows, freeSkipped, plan };
}

/**
 * Preview of a tariff pass: matched rows with the new rate, the
 * per-customer delta and the month each customer's new rate starts,
 * plus the batch monthly delta. Pure — writes nothing.
 */
export function buildTariffPreview(state, { packageId = '', currentRate = null, newRate = null } = {}, referenceDate = new Date()) {
  const plan = billPackageById(packageId);
  if (!plan) throw new Error('Choose one of the available packages.');
  if (hasInvalidRateFilter(currentRate)) {
    throw new Error('The current-fee filter is not a valid fee. Clear it to match any fee.');
  }
  const next = validateTariffNewRate(newRate, currentRate);
  const { rows, freeSkipped } = listTariffMatches(state, { packageId, currentRate });
  const customers = unwrapList(safeGet(state, 'customers'));
  const byId = new Map();
  for (const c of customers) {
    const cid = safeGet(c, 'id');
    if (c && cid !== null && cid !== undefined && !byId.has(tariffIdKey(cid))) byId.set(tariffIdKey(cid), c);
  }
  const previewRows = rows
    .filter(row => cents(row.oldRate) !== cents(next))
    .map(row => ({
      ...row,
      newRate: next,
      delta: Number((next - row.oldRate).toFixed(2)),
      effectiveMonth: tariffEffectiveMonth(byId.get(tariffIdKey(row.customerId)), referenceDate)
    }));
  return {
    packageId: plan.id,
    packageLabel: plan.label,
    currentRate: normalizeRate(currentRate),
    newRate: next,
    rows: previewRows,
    freeSkipped,
    totalDelta: Number(previewRows.reduce((sum, row) => sum + row.delta, 0).toFixed(2))
  };
}

/**
 * Apply a tariff pass. Matches are re-derived from the passed state
 * (a stale preview can never write), then each customer goes through
 * updateCustomerProfile with only the new monthlySellingAmount — no
 * bill writer is ever called, so issued bills cannot move. A
 * per-customer failure is collected, never fatal to the batch.
 *
 * @returns {{ nextState: Object, applied: Array, failed: Array,
 *   freeSkipped: number, preview: Object }}
 */
export function applyBulkTariffUpdate(state, { packageId = '', currentRate = null, newRate = null } = {}, referenceDate = new Date()) {
  const preview = buildTariffPreview(state, { packageId, currentRate, newRate }, referenceDate);
  let nextState = state;
  const applied = [];
  const failed = [];
  for (const row of preview.rows) {
    try {
      nextState = updateCustomerProfile(nextState, row.customerId, {
        monthlySellingAmount: preview.newRate,
        packageChangeStaffName: TARIFF_STAFF_NAME
      }, referenceDate);
      applied.push({ ...row });
    } catch (error) {
      failed.push({ customerId: row.customerId, customerNumber: row.customerNumber, name: row.name, error: String(error?.message ?? error) });
    }
  }
  return { nextState, applied, failed, freeSkipped: preview.freeSkipped, preview };
}

/**
 * Roman Urdu rate-revision notice for one updated customer. Kept
 * factual: old fee, new fee, the month the new fee starts, and the
 * rate-lock promise (issued bills unchanged).
 */
export function buildTariffNoticeText({ name = '', packageLabel = '', oldRate = 0, newRate = 0, effectiveMonth = '' } = {}) {
  const cleanName = cleanNoticeText(name);
  const firstName = isPlaceholderWord(cleanName) ? '' : cleanName;
  const cleanLabel = cleanNoticeText(packageLabel);
  const label = isPlaceholderWord(cleanLabel) ? '' : cleanLabel;
  const greeting = firstName ? `Assalam o Alaikum ${firstName}! ` : 'Assalam o Alaikum! ';
  const packagePart = label ? `aap ke package (${label}) ki` : 'aap ke package ki';
  return `${greeting}Shahdara Fiber Net ki taraf se ittila hai ke ${packagePart} monthly fee ${pkr(oldRate)} se ${pkr(newRate)} ho gayi hai. Nayi fee ${tariffMonthLabel(effectiveMonth)} ke bill se lagu hogi. Aap ke pehle se jaari bills mein koi tabdeeli nahi hui. Shukriya!`;
}

/**
 * The bulk WhatsApp notice queue for an applied pass: one entry per
 * updated customer with a wa.me URL via the house formatWhatsAppUrl;
 * an invalid phone yields whatsappUrl null — never a fabricated link.
 */
export function buildTariffNoticeQueue(appliedRows = []) {
  const rows = Array.isArray(appliedRows) ? appliedRows : [];
  const seen = new Set();
  return rows.filter(row => {
    if (!row || typeof row !== 'object') return false;
    const cid = safeGet(row, 'customerId');
    if (cid === null || cid === undefined || cid === '' || isPlaceholderWord(cid)) return true;
    const key = tariffIdKey(cid);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(row => {
    const plain = {
      name: safeGet(row, 'name'), packageLabel: safeGet(row, 'packageLabel'),
      oldRate: safeGet(row, 'oldRate'), newRate: safeGet(row, 'newRate'),
      effectiveMonth: safeGet(row, 'effectiveMonth')
    };
    const text = buildTariffNoticeText(plain);
    const phone = safeGet(row, 'phone');
    const result = formatWhatsAppUrl(isPlaceholderWord(phone) ? '' : (phone || ''), text);
    return {
      customerId: safeGet(row, 'customerId'),
      customerNumber: safeGet(row, 'customerNumber'),
      name: plain.name,
      phone: phone ?? '',
      text,
      whatsappUrl: result.validPhone ? result.url : null
    };
  });
}

/** Copy-all text for the notice queue (one block per customer). */
export function tariffNoticeCopyText(queue = []) {
  const entries = Array.isArray(queue) ? queue : [];
  return entries
    .filter(entry => entry && typeof entry === 'object')
    .map(entry => {
      const rawNumber = safeGet(entry, 'customerNumber');
      const number = rawNumber === null || rawNumber === undefined || rawNumber === '' || isPlaceholderWord(rawNumber)
        ? '' : `#${rawNumber} `;
      const rawName = cleanNoticeText(safeGet(entry, 'name'));
      const name = isPlaceholderWord(rawName) ? '' : rawName;
      const text = String(safeGet(entry, 'text') ?? '');
      return name ? `${number}${name}: ${text}` : `${number}${text}`;
    })
    .join('\n\n');
}

/**
 * Controller for the Bulk Tariff Update wizard dialog (opened from
 * the Monthly Billing actions bar). Mirrors setupExpenseVoucherDialog's
 * wiring style: returns null when there is no DOM or no dialog markup.
 * The host owns persistence via onUpdateState.
 *
 * @param {Object|Function} getState - State object or () => state
 * @param {Object} [options]
 * @param {Function} [options.onUpdateState] - (nextState) => void
 * @param {Function} [options.onToast]
 * @returns {Object|null} Controller { open, close, refresh }
 */
export function setupBulkTariffDialog(getState, { onUpdateState = null, onToast = null } = {}) {
  if (typeof document === 'undefined') return null;
  const dialog = document.getElementById('bulkTariffDialog');
  if (!dialog) return null;

  const readState = () => (typeof getState === 'function' ? getState() : getState);
  const $ = (id) => document.getElementById(id);
  const openBtn = $('bulkTariffOpenBtn');
  const closeBtn = $('bulkTariffCloseBtn');
  const doneBtn = $('bulkTariffDoneBtn');
  const packageSelect = $('tariffPackageSelect');
  const currentRateInput = $('tariffCurrentRateInput');
  const newRateInput = $('tariffNewRateInput');
  const previewBtn = $('tariffPreviewBtn');
  const errorEl = $('tariffError');
  const summaryEl = $('tariffPreviewSummary');
  const listEl = $('tariffPreviewList');
  const freeNoteEl = $('tariffFreeSkippedNote');
  const applyBtn = $('tariffApplyBtn');
  const resultSection = $('tariffResultSection');
  const resultSummaryEl = $('tariffResultSummary');
  const noticeListEl = $('tariffNoticeList');
  const copyBtn = $('tariffCopyNoticesBtn');

  let currentPreview = null;
  let currentQueue = [];
  let applying = false;

  const showError = (message) => {
    if (!errorEl) return;
    errorEl.textContent = message || '';
    errorEl.hidden = !message;
  };

  const fillPackages = () => {
    if (!packageSelect || packageSelect.options.length) return;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = t('tariff_package_placeholder');
    packageSelect.appendChild(placeholder);
    for (const plan of BILL_PACKAGES) {
      const opt = document.createElement('option');
      opt.value = plan.id;
      opt.textContent = `${plan.label} · ${pkr(plan.price)}`;
      packageSelect.appendChild(opt);
    }
  };

  const invalidatePreview = () => {
    currentPreview = null;
    if (applyBtn) applyBtn.disabled = true;
    if (summaryEl) summaryEl.textContent = '';
    if (listEl) listEl.innerHTML = '';
    if (freeNoteEl) { freeNoteEl.textContent = ''; freeNoteEl.hidden = true; }
  };

  const renderPreview = () => {
    showError('');
    if (resultSection) resultSection.hidden = true;
    try {
      currentPreview = buildTariffPreview(readState(), {
        packageId: packageSelect?.value ?? '',
        currentRate: currentRateInput?.value ?? '',
        newRate: newRateInput?.value ?? ''
      }, new Date());
    } catch (error) {
      invalidatePreview();
      showError(String(error?.message ?? error));
      return null;
    }
    const preview = currentPreview;
    if (summaryEl) {
      summaryEl.textContent = preview.rows.length === 0
        ? t('tariff_preview_empty')
        : preview.currentRate !== null
          ? t('tariff_preview_summary', null, { count: preview.rows.length, old: pkr(preview.currentRate), new: pkr(preview.newRate), delta: pkr(preview.totalDelta) })
          : t('tariff_preview_summary_all', null, { count: preview.rows.length, new: pkr(preview.newRate), delta: pkr(preview.totalDelta) });
    }
    if (listEl) {
      listEl.innerHTML = preview.rows.map(row => `<li class="bulk-tariff-row"><span class="bulk-tariff-main"><strong dir="auto">${escapeHtml(row.name)}</strong> <span class="bulk-tariff-meta">#${escapeHtml(row.customerNumber)}${row.mohalla ? ` · ${escapeHtml(row.mohalla)}` : ''}</span><span class="bulk-tariff-effective">${escapeHtml(t('tariff_effective_note', null, { month: tariffMonthLabel(row.effectiveMonth) }))}</span></span><strong class="bulk-tariff-rates">${escapeHtml(pkr(row.oldRate))} → ${escapeHtml(pkr(row.newRate))}</strong></li>`).join('');
    }
    if (freeNoteEl) {
      freeNoteEl.hidden = preview.freeSkipped === 0;
      freeNoteEl.textContent = preview.freeSkipped > 0 ? t('tariff_free_skipped', null, { count: preview.freeSkipped }) : '';
    }
    if (applyBtn) {
      applyBtn.disabled = preview.rows.length === 0;
      applyBtn.textContent = t('tariff_apply_btn', null, { count: preview.rows.length });
    }
    return preview;
  };

  const renderResult = (result) => {
    currentQueue = buildTariffNoticeQueue(result.applied);
    if (resultSummaryEl) {
      const parts = [t('tariff_applied_summary', null, { count: result.applied.length, new: pkr(result.preview.newRate) })];
      if (result.failed.length) parts.push(t('tariff_failed_summary', null, { count: result.failed.length }));
      resultSummaryEl.textContent = parts.join(' ');
    }
    if (noticeListEl) {
      noticeListEl.innerHTML = currentQueue.map(entry => `<li class="bulk-tariff-row"><span class="bulk-tariff-main"><strong dir="auto">${escapeHtml(entry.name)}</strong> <span class="bulk-tariff-meta">#${escapeHtml(entry.customerNumber)}</span></span>${entry.whatsappUrl ? `<a class="bulk-tariff-notice-btn" href="${escapeHtml(entry.whatsappUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('tariff_notice_btn'))}</a>` : ''}</li>`).join('');
    }
    if (resultSection) resultSection.hidden = result.applied.length === 0;
    if (copyBtn) copyBtn.disabled = currentQueue.length === 0;
  };

  const apply = () => {
    if (!currentPreview || applying) return;
    applying = true;
    if (applyBtn) applyBtn.disabled = true;
    try {
    const result = applyBulkTariffUpdate(readState(), {
      packageId: currentPreview.packageId,
      currentRate: currentPreview.currentRate,
      newRate: currentPreview.newRate
    }, new Date());
    if (typeof onUpdateState === 'function' && result.applied.length) onUpdateState(result.nextState);
    renderResult(result);
    invalidatePreview();
    if (typeof onToast === 'function') {
      onToast(t('tariff_applied_summary', null, { count: result.applied.length, new: pkr(result.preview.newRate) }));
    }
    } finally {
      applying = false;
    }
  };

  const copyNotices = async () => {
    const text = tariffNoticeCopyText(currentQueue);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (typeof onToast === 'function') onToast(t('tariff_copied'));
    } catch {
      if (typeof onToast === 'function') onToast(text);
    }
  };

  const open = () => {
    fillPackages();
    invalidatePreview();
    showError('');
    currentQueue = [];
    if (copyBtn) copyBtn.disabled = true;
    if (noticeListEl) noticeListEl.innerHTML = '';
    if (resultSummaryEl) resultSummaryEl.textContent = '';
    if (resultSection) resultSection.hidden = true;
    if (dialog.open) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.hidden = false;
  };
  const close = () => { dialog.close?.() || (dialog.hidden = true); };

  if (openBtn) openBtn.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (doneBtn) doneBtn.addEventListener('click', close);
  if (packageSelect) packageSelect.addEventListener('change', () => {
    const plan = billPackageById(packageSelect.value);
    if (plan && currentRateInput) currentRateInput.value = String(plan.price);
    invalidatePreview();
  });
  if (currentRateInput) currentRateInput.addEventListener('input', invalidatePreview);
  if (newRateInput) newRateInput.addEventListener('input', invalidatePreview);
  if (previewBtn) previewBtn.addEventListener('click', renderPreview);
  if (applyBtn) applyBtn.addEventListener('click', apply);
  if (copyBtn) copyBtn.addEventListener('click', copyNotices);

  return { open, close, refresh: renderPreview };
}
