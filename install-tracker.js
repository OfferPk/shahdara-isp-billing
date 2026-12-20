/**
 * install-tracker.js — New Customer Installation Tracker (user-ordered).
 *
 * Owner's problem (his words): a person asks for a new connection and
 * often PAYS FIRST — e.g. a customer sent Rs. 10,000 via EasyPaisa —
 * but the connection is NOT installed for days. The app must record the
 * request AND the reason for any delay (his examples: "Nasir did not send
 * fiber/ONU on time", "Saad did not come to install"), and at month end
 * show which customer got connected in how many days, and for delayed
 * ones WHY it was delayed.
 *
 * Delay math — exactly the owner's logic, no invented SLA, no grace days:
 * delayDays for an installed request = whole days from request date to
 * installation date (same-day install = 0). Total delay = SUM of all
 * installed customers' delay days in the month. Pending requests NEVER
 * enter the total: their days-so-far (today minus request date) is shown
 * separately, clearly marked "still pending".
 *
 * Data model — one record per installation request:
 * requesterName (free text, required — the person may NOT be a customer
 * record yet, so an existing customer is never required), customerId
 * (OPTIONAL link to a real customer record; a reference only — this
 * module never mutates the customer record), phone (optional),
 * requestDate (required), amountPaid PKR (required, >= 0), payMethod
 * (EasyPaisa / JazzCash / Cash / Bank Transfer / Other), payReference /
 * TID (optional), installDate (empty = still pending), delayReason
 * (free text; the form PROMPTS for it whenever installDate is later
 * than requestDate, but an empty reason never blocks a save and never
 * crashes the summary — it renders as "Reason not recorded").
 * Delay-reason presets are UI convenience only; the stored value is
 * always the final string, and custom-typed text wins over a preset.
 * Status is DERIVED, never stored: Pending (no installDate) / Installed
 * (installDate set). There is no Cancelled state — out of scope.
 *
 * Grouping: the month view groups by REQUEST month (the month the
 * payment/request came), so a request paid in October but installed in
 * November still counts in October's summary.
 *
 * Storage: requests live in localStorage under INSTALL_REQUESTS_KEY
 * (sisp_install_requests_v1), a flat array. Backup: requests travel in
 * the JSON backup `settings.installRequests` section (see core.js),
 * under the same safe-merge rule as the SISP-15 register and the Saad
 * visit log: adopted only when this device has none stored yet.
 *
 * This module originally imported nothing: customers are passed in by
 * callers, so the pure helpers stay testable without the app. Tests use
 * synthetic data only.
 *
 * SISP-57 — completion pipeline: marking a request installed now runs a
 * 1-click completion (see buildInstallCompletionPlan /
 * applyInstallCompletion below). The plan either LINKs the request's
 * already-linked customer or CREATEs a new active customer from the
 * request (name + phone), records the operator-entered connection
 * fields (connectionFee, routerModel, routerPrice, fiberMeters) on that
 * customer, and stages Stock Out deductions for the SISP-18 inventory
 * book (router / media converter / 2-core fiber meters actually used).
 * The customer write and the stock write themselves are performed by
 * the app.js handler injected into the modal (this module never imports
 * core.js or inventory-book.js — the inventory book's addMovement stays
 * the ONLY stock write path, and available quantities are computed with
 * the book's own computeStock semantics passed in as movements).
 * Durable guard: a completed request carries completedCustomerId +
 * completion.stockDeductedAt; completing it again is a no-op for both
 * the customer record and the stock book, so a re-mark, an edit that
 * cleared the install date, or a backup restore can never deduct the
 * same stock twice. Insufficient or missing stock never blocks the
 * completion (the field work already happened): that line is skipped
 * and surfaced as a visible warning, mirroring the SISP-42 bridge,
 * where a refused deduction never undoes the underlying work.
 */
import { t, getAppLanguage, translateVisibleText } from './nav-language.js';

export const INSTALL_REQUESTS_KEY = 'sisp_install_requests_v1';

// SISP-137: check-key → label-key map for the recorded gate override
// line on request cards. Mirrors INSTALL_GATE_CHECK_LABEL_KEYS in
// installation-completion-gate.js — duplicated as data (not imported)
// so this module keeps its single nav-language import.
const GATE_REVIEW_LABEL_KEYS = {
  splitter: 'instgate_check_splitter',
  signal: 'instgate_check_signal',
  custody: 'instgate_check_custody',
  dropCable: 'instgate_check_drop',
  feeKist: 'instgate_check_fee'
};

/** Payment methods: id + display label. */
export const PAY_METHODS = [
  { id: 'easypaisa', label: 'EasyPaisa' },
  { id: 'jazzcash', label: 'JazzCash' },
  { id: 'cash', label: 'Cash' },
  { id: 'bank', label: 'Bank Transfer' },
  { id: 'other', label: 'Other' }
];

export const PAY_METHOD_IDS = PAY_METHODS.map((m) => m.id);

/** Quick-pick delay reasons (UI only — the stored value is free text). */
export const DELAY_REASON_PRESETS = [
  'Fiber/ONU late — Nasir',
  'Saad did not come',
  'Customer not available',
  'Weather / area issue',
  'Other'
];

export const REASON_NOT_RECORDED = 'Reason not recorded';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REQUEST_ID_RE = /^IR-(\d+)$/;

const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function foldDigits(text) {
  return text.replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[۰-۹٠-٩]/g, (ch) => {
      const u = URDU_DIGITS.indexOf(ch);
      return String(u >= 0 ? u : ARABIC_DIGITS.indexOf(ch));
    });
}
function canonicalId(value) {
  return cleanText(value).normalize('NFC')
    .replace(/[！-～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase();
}
function truthyFlag(value) {
  return value === true || value === 1 || (typeof value === 'string'
    && ['true', 'yes', 'y', '1', 'archived', 'deleted', 'voided', 'cancelled']
      .includes(cleanText(value).toLowerCase().replace(/[.!]+$/, '')));
}
function isGone(entry) {
  return truthyFlag(entry.archived) || truthyFlag(entry.deleted) || truthyFlag(entry.voided)
    || ['archived', 'deleted', 'voided', 'cancelled']
      .includes(cleanText(entry.status).toLowerCase().replace(/[.!]+$/, ''));
}
const BIDI_RE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
function cleanText(value) {
  return typeof value === 'string' ? value.replace(BIDI_RE, '').replace(/\s+/g, ' ').trim() : '';
}
function isPlaceholder(text) {
  return /^(n\/?a|null|undefined|none|-+)$/i.test(text.replace(/[.!]+$/, ''));
}
function cleanName(value) {
  const name = cleanText(value);
  return name && !isPlaceholder(name) ? name : '';
}
// Strict decimal: real number or plain digit string (Urdu/Arabic
// digits and thousand commas folded). true->[1], '0x10'->[16],
// [500]->[500] inventions are refused, never recorded as money/qty.
function strictDecimal(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = foldDigits(value.trim()).replace(/٬/g, '').replace(/٫/g, '.').replace(/[,\s\u00a0]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}
function validDate(value) {
  if (typeof value !== 'string') return '';
  const text = foldDigits(value.trim());
  if (!DATE_RE.test(text)) return '';
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text ? text : '';
}
function validStamp(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  const match = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (!match || !validDate(match[1])) return '';
  return Number.isNaN(Date.parse(text)) ? '' : text;
}
function strictCustomerNumber(value) {
  const n = strictDecimal(value);
  return n !== null && Number.isInteger(n) && n > 0 ? n : null;
}
function foldPayMethod(value) {
  const key = cleanText(value).toLowerCase().replace(/[^a-z]/g, '');
  return PAY_METHOD_IDS.find((id) => id.replace(/[\s_-]+/g, '') === key) || '';
}

// Card labels that live in plain spans never reach the visible-text
// translation pass (it scans buttons/headings/labels only), so a label
// with no dictionary key is translated here through the same phrase
// map the pass uses. English stays byte-identical.
function phraseLabel(english) {
  return getAppLanguage() === 'ur' ? (translateVisibleText(english) || english) : english;
}
// Dates, phone numbers, amounts and references are LTR runs: isolate
// them so Urdu RTL card text cannot flip their punctuation order.
const bdi = (value) => `<bdi>${escapeHtml(value)}</bdi>`;
const isolate = (value) => `\u2066${value}\u2069`;

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** YYYY-MM-DD in Pakistan time (mirrors roznamcha.js pakistanToday). */
export function installTrackerToday(referenceDate = new Date()) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** YYYY-MM month of a YYYY-MM-DD date. */
export function monthOf(date) {
  const valid = validDate(date);
  return valid ? valid.slice(0, 7) : '';
}

/** Whole days from dateA to dateB (UTC, timezone-safe); null when unusable. */
export function wholeDaysBetween(dateA, dateB) {
  const a = validDate(dateA);
  const b = validDate(dateB);
  if (!a || !b) return null;
  const toUtc = (d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

export function payMethodLabel(methodId) {
  const id = foldPayMethod(methodId);
  return PAY_METHODS.find((m) => m.id === id)?.label || '—';
}

/** Display name: snapshot name, or linked customer name, or '—'. */
export function requestNameLabel(request) {
  if (!request) return '—';
  return cleanName(request.requesterName) || cleanName(request.customerName) || '—';
}

/** Derived status: 'Installed' when installDate is set, else 'Pending'. */
export function requestStatus(request) {
  return request && validDate(request.installDate) ? 'Installed' : 'Pending';
}

/**
 * Delay days for one request, owner's exact logic: whole days from
 * request date to installation date (same-day install = 0). Pending
 * requests return null — they have no delay yet, only days-so-far.
 */
export function delayDays(request) {
  if (!request || !validDate(request.installDate)) return null;
  const days = wholeDaysBetween(request.requestDate, request.installDate);
  return days === null || days < 0 ? null : days;
}

/**
 * Days-so-far for a PENDING request: today minus request date, clamped
 * at 0 (a future-dated request never shows negative days). Installed
 * requests return null — use delayDays for them.
 */
export function daysSoFar(request, today) {
  if (!request || validDate(request.installDate)) return null;
  const days = wholeDaysBetween(request.requestDate, today || installTrackerToday());
  return days === null || days < 0 ? 0 : days;
}

/** Reason to display: stored text, or the "not recorded" fallback. */
export function delayReasonLabel(request) {
  const reason = cleanName(request?.delayReason);
  return reason || REASON_NOT_RECORDED;
}

/**
 * SISP-57: the stock lines a completion can deduct, keyed by the
 * operator-facing quantity field. itemId values are the SISP-18
 * inventory book's OWN catalog ids (inventory-book.js INVENTORY_ITEMS)
 * — the pipeline never invents an item; a line whose id is absent from
 * the live catalog is skipped with a warning instead of deducted.
 */
export const INSTALL_COMPLETION_STOCK = [
  { key: 'router', itemId: 'router', label: 'Router' },
  { key: 'mediaConverter', itemId: 'media-converter', label: 'Media Converter Pair' },
  { key: 'fiber', itemId: 'fiber-2core', label: '2-Core Fiber Cable' }
];

const INSTALL_STOCK_ITEM_IDS = INSTALL_COMPLETION_STOCK.map((line) => line.itemId);

function moneyOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = strictDecimal(value);
  return n !== null && n >= 0 ? Math.round(n * 100) / 100 : null;
}

// SISP-137: the quality-gate review record stamped when the operator
// proceeded past failed / warned gate checks (see
// installation-completion-gate.js). Kept only when it carries a real
// timestamp AND at least one acknowledged check key — a clean gate
// stamps nothing, so pre-SISP-137 completion records stay byte-identical.
const INSTALL_GATE_CHECK_KEYS = ['splitter', 'signal', 'custody', 'dropCable', 'feeKist'];

export function sanitizeGateReview(value) {
  if (!value || typeof value !== 'object') return null;
  const at = validStamp(value.at);
  if (!at) return null;
  const keys = (list) => [...new Set((Array.isArray(list) ? list : [])
    .map((key) => INSTALL_GATE_CHECK_KEYS.find(
      (known) => known.toLowerCase() === cleanText(key).toLowerCase().replace(/[\s_-]+/g, '')))
    .filter(Boolean))];
  const failedChecks = keys(value.failedChecks);
  const warnedChecks = keys(value.warnedChecks);
  if (failedChecks.length === 0 && warnedChecks.length === 0) return null;
  return { at, failedChecks, warnedChecks };
}

function qtyOrZero(value) {
  const n = strictDecimal(value);
  return n !== null && Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * SISP-57 completion stamp, sanitized: the connection fields the
 * operator recorded, the quantities used, exactly which stock lines
 * were deducted, which were skipped (with the stock available at the
 * time), and when the deduction happened. Returns null when the stored
 * value carries no completion (a legacy / plain mark-installed record).
 */
export function sanitizeInstallCompletion(value) {
  if (!value || typeof value !== 'object') return null;
  const stockDeductedAt = validStamp(value.stockDeductedAt);
  if (!stockDeductedAt) return null;
  const gateReview = sanitizeGateReview(value.gateReview);
  const lines = (list) => {
    // Duplicate lines for one item are one deduction: quantities add.
    const byItem = new Map();
    for (const line of Array.isArray(list) ? list : []) {
      if (!line || typeof line !== 'object') continue;
      const itemId = INSTALL_STOCK_ITEM_IDS.find(
        (id) => id === cleanText(line.itemId).toLowerCase().replace(/[\s_]+/g, '-'));
      const qty = strictDecimal(line.qty);
      if (!itemId || qty === null || qty <= 0) continue;
      byItem.set(itemId, Math.round(((byItem.get(itemId) || 0) + qty) * 100) / 100);
    }
    return [...byItem.entries()].map(([itemId, qty]) => ({ itemId, qty }));
  };
  return {
    connectionFee: moneyOrNull(value.connectionFee),
    routerModel: cleanText(value.routerModel).slice(0, 100),
    routerPrice: moneyOrNull(value.routerPrice),
    fiberMeters: (() => {
      const n = strictDecimal(value.fiberMeters);
      return n === null || n < 0 ? null : Math.round(n * 10) / 10;
    })(),
    routerQty: qtyOrZero(value.routerQty),
    mediaConverterQty: qtyOrZero(value.mediaConverterQty),
    stockDeductions: lines(value.stockDeductions),
    stockWarnings: lines(value.stockWarnings).map((line) => {
      const raw = (Array.isArray(value.stockWarnings) ? value.stockWarnings : [])
        .find((w) => w && cleanText(w.itemId) === line.itemId);
      const available = strictDecimal(raw?.available);
      return { ...line, available: available !== null && available >= 0 ? available : 0, reason: cleanName(raw?.reason) || 'insufficient' };
    }),
    stockDeductedAt,
    // SISP-137: present only when the completion proceeded past a
    // non-clean quality gate (absent key otherwise — old records and
    // clean completions keep their exact previous shape).
    ...(gateReview ? { gateReview } : {})
  };
}

/** Drops malformed rows; keeps clean requests in stored order. */
export function sanitizeInstallRequests(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const indexById = new Map();
  for (const entry of value) {
    try {
    if (!entry || typeof entry !== 'object') continue;
    if (isGone(entry)) continue;
    const requesterName = cleanName(entry.requesterName) || cleanName(entry.customerName);
    if (!requesterName) continue;
    const requestDate = validDate(entry.requestDate);
    if (!requestDate) continue;
    const amount = strictDecimal(entry.amountPaid);
    if (amount === null || amount < 0) continue;
    const payMethod = foldPayMethod(entry.payMethod) || 'other';
    // A bad install date never kills the request: it stays pending.
    let installDate = validDate(entry.installDate);
    if (installDate && wholeDaysBetween(requestDate, installDate) < 0) installDate = '';
    const record = {
      id: cleanText(entry.id),
      requesterName,
      customerId: cleanText(entry.customerId),
      customerName: cleanName(entry.customerName),
      customerNumber: strictCustomerNumber(entry.customerNumber),
      phone: cleanText(entry.phone),
      requestDate,
      amountPaid: Math.round(amount * 100) / 100,
      payMethod,
      payReference: cleanText(entry.payReference),
      installDate,
      delayReason: cleanName(entry.delayReason),
      // SISP-57 completion stamp (null until the pipeline completes the
      // request): survives sanitize + backup round-trips so the stock
      // deduction can never run twice for one request.
      completedCustomerId: cleanText(entry.completedCustomerId),
      completion: sanitizeInstallCompletion(entry.completion),
      createdAt: validStamp(entry.createdAt)
    };
    // Same request id twice (merged backup) is one request: last wins.
    const key = record.id && !isPlaceholder(record.id) ? canonicalId(record.id) : '';
    if (key && indexById.has(key)) out[indexById.get(key)] = record;
    else {
      if (key) indexById.set(key, out.length);
      out.push(record);
    }
    } catch { continue; }
  }
  return out;
}

/** Reads request records; [] on missing/corrupt storage. */
export function loadInstallRequests(storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return [];
    const raw = store.getItem(INSTALL_REQUESTS_KEY);
    if (!raw) return [];
    return sanitizeInstallRequests(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Persists request records; never throws. */
export function saveInstallRequests(requests, storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return false;
    store.setItem(INSTALL_REQUESTS_KEY, JSON.stringify(sanitizeInstallRequests(requests)));
    return true;
  } catch {
    return false;
  }
}

function nextRequestId(requests) {
  let max = 0;
  for (const r of requests) {
    const match = REQUEST_ID_RE.exec(canonicalId(r.id).toUpperCase());
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `IR-${max + 1}`;
}

/** Resolves the stored delay reason: custom text wins over a preset. */
export function resolveDelayReason(preset, custom) {
  const typed = cleanName(custom);
  if (typed) return typed;
  const picked = cleanName(preset);
  if (picked && picked.toLowerCase().replace(/[.!]+$/, '') !== 'other') return picked;
  return '';
}

/**
 * Validates one request's form input and returns the stored fields (no
 * id, no createdAt). Shared by create and edit so both enforce the SAME
 * rules and messages: requester name + request date required, amount
 * 0 or more, a known payment method, install date never before the
 * request date, and a linked customer only from the live list. When
 * `existing` is given (edit) and its customer id is unchanged but that
 * customer left the list, the stored name/number snapshot is kept
 * instead of throwing — the entry stays readable; changing to a
 * different id still requires a live customer from the list. An empty
 * delay reason is ALLOWED (prompted, never blocking). Linking a
 * customer only snapshots name/number — the customer record is never
 * mutated.
 */
export function buildRequestFields(input, { customers = [], existing = null } = {}) {
  const fields = input && typeof input === 'object' ? input : {};
  const requesterName = cleanName(fields.requesterName);
  if (!requesterName) throw new Error('Requester name is required — who asked for the connection?');
  const requestDate = validDate(fields.requestDate);
  if (!requestDate) throw new Error('A valid request date is required.');
  if (fields.amountPaid === null || fields.amountPaid === undefined || fields.amountPaid === '') {
    throw new Error('Amount paid (PKR) is required — enter 0 if nothing was paid yet.');
  }
  const amountPaid = strictDecimal(fields.amountPaid);
  if (amountPaid === null || amountPaid < 0) throw new Error('Amount paid must be a PKR number of 0 or more.');
  const payMethod = foldPayMethod(fields.payMethod) || null;
  if (!payMethod) throw new Error('A valid payment method is required.');
  const installDate = validDate(fields.installDate);
  if (fields.installDate && !installDate) throw new Error('A valid install date is required.');
  if (installDate && wholeDaysBetween(requestDate, installDate) < 0) {
    throw new Error('Install date cannot be before the request date.');
  }
  const customerId = cleanText(fields.customerId);
  let customerName = '';
  let customerNumber = null;
  if (customerId) {
    const customer = customers.find((c) => String(c.id) === customerId);
    if (customer) {
      customerName = cleanName(customer.name);
      customerNumber = strictCustomerNumber(customer.customerNumber);
    } else if (existing && String(existing.customerId) === customerId) {
      customerName = cleanName(existing.customerName);
      customerNumber = strictCustomerNumber(existing.customerNumber);
    } else {
      throw new Error('Pick a customer from the list — or leave it blank for a not-yet-customer.');
    }
  }
  return {
    requesterName,
    customerId,
    customerName,
    customerNumber,
    phone: cleanText(fields.phone),
    requestDate,
    amountPaid: Math.round(amountPaid * 100) / 100,
    payMethod,
    payReference: cleanText(fields.payReference),
    installDate,
    delayReason: cleanName(fields.delayReason)
  };
}

/**
 * Appends one request. Same validation as edit via buildRequestFields.
 * Returns the new request list (input untouched).
 */
export function addInstallRequest(requests, input, { customers = [] } = {}) {
  const clean = sanitizeInstallRequests(requests);
  const fields = buildRequestFields(input, { customers });
  const record = {
    id: nextRequestId(clean),
    ...fields,
    createdAt: new Date().toISOString()
  };
  return [...clean, record];
}

/**
 * Edits one request IN PLACE (same id, same list position, same
 * createdAt). Same validation as create via buildRequestFields; the
 * stored record is merged, never replaced wholesale, so id/createdAt
 * and any field the form does not show survive the edit. Throws on an
 * unknown id. Returns the new request list (input untouched). Delay
 * days and month totals are computed from the list, so they reflect
 * the edit at once — clearing the install date returns the request to
 * Pending and drops it from the delay total.
 */
export function updateInstallRequest(requests, id, input, { customers = [] } = {}) {
  const clean = sanitizeInstallRequests(requests);
  const index = clean.findIndex((r) => canonicalId(r.id) === canonicalId(id));
  if (index === -1) throw new Error('That request was not found.');
  const fields = buildRequestFields(input, { customers, existing: clean[index] });
  const out = [...clean];
  out[index] = { ...clean[index], ...fields };
  return out;
}

/**
 * Deletes one request. Throws on an unknown id. Returns the new request
 * list (input untouched). Computed month summaries drop the request at
 * once; a later backup export no longer contains it, so a fresh-state
 * restore cannot resurrect it.
 */
export function deleteInstallRequest(requests, id) {
  const clean = sanitizeInstallRequests(requests);
  if (!clean.some((r) => canonicalId(r.id) === canonicalId(id))) throw new Error('That request was not found.');
  return clean.filter((r) => canonicalId(r.id) !== canonicalId(id));
}

/**
 * Marks a pending request installed. Throws on an unknown id, an
 * already-installed request, a bad install date, or an install date
 * before the request date. A supplied delay reason replaces the stored
 * one; an omitted reason keeps whatever was recorded. Returns the new
 * request list (input untouched).
 */
export function markInstallRequestInstalled(requests, id, { installDate, delayReason } = {}) {
  const clean = sanitizeInstallRequests(requests);
  const index = clean.findIndex((r) => canonicalId(r.id) === canonicalId(id));
  if (index === -1) throw new Error(t('insttrk_not_found'));
  const request = clean[index];
  if (validDate(request.installDate)) throw new Error('This connection is already marked installed.');
  const date = validDate(installDate);
  if (!date) throw new Error('A valid install date is required.');
  if (wholeDaysBetween(request.requestDate, date) < 0) {
    throw new Error('Install date cannot be before the request date.');
  }
  const updated = { ...request, installDate: date };
  if (delayReason !== undefined && delayReason !== null) updated.delayReason = cleanText(delayReason);
  const out = [...clean];
  out[index] = updated;
  return out;
}

function completionMoney(value, label) {
  if (value === '' || value === null || value === undefined) return null;
  const n = strictDecimal(value);
  if (n === null || n < 0) throw new Error(`${label} must be a PKR number of 0 or more.`);
  return Math.round(n * 100) / 100;
}

function completionQty(value, label) {
  if (value === '' || value === null || value === undefined) return 0;
  const n = strictDecimal(value);
  if (n === null || !Number.isInteger(n) || n < 0) throw new Error(`${label} must be a whole number of 0 or more.`);
  return n;
}

/** Available qty for one item from a movement list (inventory-book semantics: in − out). */
function completionAvailable(movements, itemId) {
  let available = 0;
  for (const m of Array.isArray(movements) ? movements : []) {
    if (!m || cleanText(m.itemId).toLowerCase() !== itemId) continue;
    const qty = strictDecimal(m.qty);
    if (qty === null || qty < 0) continue;
    const kind = cleanText(m.kind).toLowerCase();
    if (kind === 'in') available += qty;
    else if (kind === 'out') available -= qty;
  }
  return Math.round(available * 100) / 100;
}

/**
 * SISP-57: builds the completion plan for marking one request installed
 * — PURE, performs no writes. The caller (app.js) executes the plan:
 * create-or-link the customer, then log the plan's Stock Out movements
 * through inventory-book addMovement, then stamp the request via
 * applyInstallCompletion.
 *
 * Create-vs-link: a request that already carries a customerId LINKS to
 * that customer (it must still exist in `customers` — a vanished link
 * throws so the operator can fix it, never silently duplicates); any
 * other request CREATEs a new active customer from requesterName +
 * phone. On a link, only the connection fields the operator actually
 * entered are returned in customerFields (blanks never overwrite the
 * existing record); on a create, all four fields travel in newCustomer.
 *
 * Stock: quantities come ONLY from the operator's completion input
 * (routerQty, mediaConverterQty, and fiberMeters doubling as the fiber
 * drop length). A line is staged as a deduction only when its catalog
 * item exists in `inventoryItemIds` (when given) AND the available
 * stock in `movements` covers it; otherwise the line lands in warnings
 * ({ itemId, qty, available, reason: 'unavailable' | 'insufficient' })
 * and the completion still proceeds — warn-and-allow, per SISP-42.
 * When `movements` is not supplied, availability is unchecked and every
 * line is staged (the executing addMovement still refuses an
 * over-draw, which the caller surfaces).
 *
 * Double completion: a request already carrying completedCustomerId
 * returns { alreadyCompleted: true } with NO customer fields and NO
 * deductions — re-completing is a no-op for customer and stock alike.
 * A request already marked installed WITHOUT a completion stamp throws,
 * exactly like markInstallRequestInstalled.
 */
export function buildInstallCompletionPlan(request, input = {}, { customers = [], movements = null, inventoryItemIds = null } = {}) {
  if (!request || typeof request !== 'object') throw new Error(t('insttrk_not_found'));
  const installDate = validDate(input.installDate);
  if (!installDate) throw new Error('A valid install date is required.');
  if (wholeDaysBetween(request.requestDate, installDate) < 0) {
    throw new Error('Install date cannot be before the request date.');
  }
  const delayReason = input.delayReason === undefined || input.delayReason === null ? undefined : cleanText(input.delayReason);
  if (cleanText(request.completedCustomerId)) {
    return {
      requestId: cleanText(request.id),
      alreadyCompleted: true,
      installDate,
      delayReason,
      mode: 'link',
      customerId: cleanText(request.completedCustomerId),
      customerName: cleanText(request.customerName) || cleanText(request.requesterName),
      customerFields: {},
      newCustomer: null,
      completion: sanitizeInstallCompletion(request.completion),
      deductions: [],
      warnings: []
    };
  }
  if (validDate(request.installDate)) throw new Error('This connection is already marked installed.');

  const connectionFee = completionMoney(input.connectionFee, 'Connection fee');
  const routerPrice = completionMoney(input.routerPrice, 'Router price');
  const routerModel = cleanText(input.routerModel).slice(0, 100);
  let fiberMeters = null;
  if (input.fiberMeters !== '' && input.fiberMeters !== null && input.fiberMeters !== undefined) {
    const n = strictDecimal(input.fiberMeters);
    if (n === null || n < 0) throw new Error('Fiber meters must be a number of 0 or more.');
    fiberMeters = Math.round(n * 10) / 10;
  }
  const routerQty = completionQty(input.routerQty, 'Routers used');
  const mediaConverterQty = completionQty(input.mediaConverterQty, 'Media converters used');

  const linkedId = cleanText(request.customerId);
  let mode;
  let customerId = '';
  let customerName = '';
  let customerFields = {};
  let newCustomer = null;
  if (linkedId) {
    const customer = (Array.isArray(customers) ? customers : []).find((c) => String(c.id) === linkedId);
    if (!customer) throw new Error('The linked customer is no longer in the list — edit the request to fix the link before completing it.');
    mode = 'link';
    customerId = String(customer.id);
    customerName = cleanText(customer.name);
    if (connectionFee !== null) customerFields.connectionFee = connectionFee;
    if (routerModel) customerFields.routerModel = routerModel;
    if (routerPrice !== null) customerFields.routerPrice = routerPrice;
    if (fiberMeters !== null) customerFields.fiberMeters = fiberMeters;
  } else {
    mode = 'create';
    customerName = cleanText(request.requesterName) || cleanText(request.customerName);
    newCustomer = {
      name: customerName,
      phone: cleanText(request.phone),
      connectionFee,
      routerModel,
      routerPrice,
      fiberMeters
    };
  }

  const wanted = [
    { itemId: 'router', qty: routerQty },
    { itemId: 'media-converter', qty: mediaConverterQty },
    { itemId: 'fiber-2core', qty: fiberMeters || 0 }
  ];
  const deductions = [];
  const warnings = [];
  for (const line of wanted) {
    if (!(line.qty > 0)) continue;
    if (Array.isArray(inventoryItemIds) && !inventoryItemIds.includes(line.itemId)) {
      warnings.push({ itemId: line.itemId, qty: line.qty, available: 0, reason: 'unavailable' });
      continue;
    }
    if (movements !== null && movements !== undefined) {
      const available = completionAvailable(movements, line.itemId);
      if (line.qty > available) {
        warnings.push({ itemId: line.itemId, qty: line.qty, available, reason: 'insufficient' });
        continue;
      }
    }
    deductions.push({
      itemId: line.itemId,
      kind: 'out',
      qty: line.qty,
      date: installDate,
      customerName,
      note: `Installation ${cleanText(request.id)} — ${INSTALL_COMPLETION_STOCK.find((s) => s.itemId === line.itemId)?.label || line.itemId}`
    });
  }

  return {
    requestId: cleanText(request.id),
    alreadyCompleted: false,
    installDate,
    delayReason,
    mode,
    customerId,
    customerName,
    customerFields,
    newCustomer,
    completion: {
      connectionFee,
      routerModel,
      routerPrice,
      fiberMeters,
      routerQty,
      mediaConverterQty,
      stockDeductions: deductions.map((d) => ({ itemId: d.itemId, qty: d.qty })),
      stockWarnings: warnings
    },
    deductions,
    warnings
  };
}

/**
 * SISP-57: stamps a completed request — install date, the (possibly
 * newly created) customer link, completedCustomerId, and the completion
 * record with its stockDeductedAt timestamp. Pure: returns the new
 * request list. Throws on an unknown id. Stamping an already-completed
 * request only refreshes its install date / delay reason — the stored
 * completion record and customer link are kept, never re-stamped, so
 * the stock deduction stays exactly-once.
 */
export function applyInstallCompletion(requests, plan, customer, stockDeductedAt) {
  const clean = sanitizeInstallRequests(requests);
  const index = clean.findIndex((r) => canonicalId(r.id) === canonicalId(plan?.requestId));
  if (index === -1) throw new Error(t('insttrk_not_found'));
  const request = clean[index];
  const updated = { ...request, installDate: plan.installDate };
  if (plan.delayReason !== undefined) updated.delayReason = plan.delayReason;
  if (!cleanText(request.completedCustomerId)) {
    const done = customer && typeof customer === 'object' ? customer : {};
    updated.customerId = cleanText(done.id) || updated.customerId;
    updated.customerName = cleanText(done.name) || updated.customerName;
    updated.customerNumber = done.customerNumber === null || done.customerNumber === undefined || done.customerNumber === ''
      ? updated.customerNumber
      : done.customerNumber;
    updated.completedCustomerId = cleanText(done.id);
    updated.completion = sanitizeInstallCompletion({
      ...(plan.completion || {}),
      // SISP-137: the gate verdict travels on the plan (never inside
      // plan.completion, whose shape the plan builder owns) and is
      // stamped here, exactly once, alongside the stock record.
      ...(plan.gateReview ? { gateReview: plan.gateReview } : {}),
      stockDeductedAt: typeof stockDeductedAt === 'string' && stockDeductedAt ? stockDeductedAt : new Date().toISOString()
    });
  }
  const out = [...clean];
  out[index] = updated;
  return out;
}

/** Requests in one YYYY-MM month (by REQUEST month), oldest first. */
export function requestsForMonth(requests, month) {
  return sanitizeInstallRequests(requests)
    .filter((r) => monthOf(r.requestDate) === month)
    .sort((a, b) => {
      if (a.requestDate !== b.requestDate) return a.requestDate < b.requestDate ? -1 : 1;
      return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
    });
}

/** Request log, latest first (request date desc, then created order desc). */
export function sortedRequestLog(requests) {
  const clean = sanitizeInstallRequests(requests);
  return [...clean].sort((a, b) => {
    if (a.requestDate !== b.requestDate) return a.requestDate < b.requestDate ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
  });
}

/** Filtered log: by request month; newest first. */
export function filterInstallRequests(requests, { month = '' } = {}) {
  return sortedRequestLog(requests).filter((r) => {
    if (month && monthOf(r.requestDate) !== month) return false;
    return true;
  });
}

/**
 * The open installation queue, all months: every request with no
 * valid install date, oldest first, each with its days-so-far.
 * The Zone Field Dispatch Board and the Installation Tracker card
 * both read this one queue, so the board's "2 pending" and the
 * card's headline can never disagree (the card used to count only
 * this month's requests, so October requests read "No requests
 * yet" in November while the board showed them pending).
 */
export function openInstallRequests(requests, today) {
  const day = today || installTrackerToday();
  const open = [];
  // The shared log sorts newest first; the open queue reads oldest
  // first — the longest-waiting request is the most urgent, and the
  // Installation Tracker headline and the Zone Field Dispatch Board
  // must agree on one queue.
  for (const r of [...sortedRequestLog(requests)].reverse()) {
    if (validDate(r?.installDate)) continue;
    open.push({ id: r.id, name: requestNameLabel(r), requestDate: r.requestDate, daysSoFar: daysSoFar(r, day) || 0 });
  }
  return open;
}

/**
 * Month-end summary, fully COMPUTED from stored requests (grouped by
 * REQUEST month):
 * - installed: [{ name, requestDate, installDate, days, reason, delayed }]
 * - pending: [{ name, requestDate, daysSoFar }] (days-so-far only)
 * - totalDelayDays: SUM of installed delay days ONLY (pending never counts)
 * - averageDays: totalDelayDays / installedCount, display only (0 when none)
 * - counts: requests, installed, pending
 * A month with no requests yields all zeros, never blank or a crash.
 */
export function buildMonthlyInstallSummary(requests, month, today) {
  const monthRequests = requestsForMonth(requests, month);
  const day = today || installTrackerToday();
  const installed = [];
  const pending = [];
  for (const r of monthRequests) {
    const name = requestNameLabel(r);
    if (validDate(r.installDate)) {
      const days = delayDays(r);
      installed.push({
        id: r.id,
        name,
        requestDate: r.requestDate,
        installDate: r.installDate,
        days: days === null ? 0 : days,
        reason: delayReasonLabel(r),
        delayed: (days || 0) > 0
      });
    } else {
      pending.push({ id: r.id, name, requestDate: r.requestDate, daysSoFar: daysSoFar(r, day) || 0 });
    }
  }
  const totalDelayDays = installed.reduce((sum, row) => sum + row.days, 0);
  const averageDays = installed.length === 0
    ? 0
    : Math.round((totalDelayDays / installed.length) * 10) / 10;
  return {
    month,
    requests: monthRequests,
    installed,
    pending,
    requestCount: monthRequests.length,
    installedCount: installed.length,
    pendingCount: pending.length,
    totalDelayDays,
    averageDays
  };
}

/**
 * Dashboard + modal controller, following the Saad visits pattern:
 * open() / refresh(), open button wired by id, close button, form submits.
 * getState supplies the live customer list (injected so this module stays
 * import-free). The mark-installed section lists only pending requests.
 */
export function setupInstallTrackerModal(getState, { onRequestsChanged, onToast, onConfirm, onCompleteInstall, getInstallStockContext, onReviewInstallGate, onShowInstallGate } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('installTrackerModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  // Edit state: null while the form adds a new request; an id while it edits one.
  let editingRequestId = null;
  const getCustomers = () => {
    try {
      const state = typeof getState === 'function' ? getState() : null;
      return Array.isArray(state?.customers) ? state.customers : [];
    } catch {
      return [];
    }
  };

  // Delete confirmation via the app's own in-app dialog (injected as
  // onConfirm by app.js); never a silent delete. Falls back to the
  // browser confirm only where the app dialog is unavailable, and
  // refuses when neither exists.
  async function confirmDelete(title, subject) {
    if (typeof onConfirm === 'function') {
      return !!(await onConfirm({ tone: 'danger', title, subject, message: t('insttrk_delete_undo'), confirmLabel: t('prof_hist_delete_pay') }));
    }
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return window.confirm(`${title}\n\n${subject}`);
    }
    if (typeof onToast === 'function') onToast(t('insttrk_confirm_needs'));
    return false;
  }

  function customerOptions(customers, query, keepId = '') {
    // Search the way the operator types it: a leading # on the customer
    // number, Urdu digits, phone digits, and several words at once
    // (name + number) all match; every word must match somewhere.
    const norm = (value) => String(value ?? '')
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .toLowerCase();
    const words = norm(query).split(/\s+/).map((w) => w.replace(/^#/, '')).filter(Boolean);
    const rows = customers.filter((c) => {
      if (keepId && String(c.id) === String(keepId)) return true;
      if (!words.length) return true;
      const haystack = norm(`${c.name || ''} ${c.customerNumber ?? ''} #${c.customerNumber ?? ''} ${c.mohalla || ''} ${c.phone || ''}`);
      return words.every((w) => haystack.includes(w));
    });
    return rows.map((c) => {
      const label = `${c.name || t('dash_fallback_unnamed')} ${isolate(`(#${c.customerNumber ?? '—'})`)}${c.mohalla ? ` · ${c.mohalla}` : ''}`;
      return `<option value="${escapeHtml(String(c.id))}">${escapeHtml(label)}</option>`;
    }).join('');
  }

  // SISP-57: "Router ×1 · 2-Core Fiber Cable 120 m" style summary of a
  // completion's stock lines (deducted or skipped-with-warning alike).
  function stockSummaryText(lines) {
    return (Array.isArray(lines) ? lines : []).map((line) => {
      const meta = INSTALL_COMPLETION_STOCK.find((s) => s.itemId === line.itemId);
      const label = meta ? meta.label : line.itemId;
      return line.itemId === 'fiber-2core' ? `${label} ${line.qty} m` : `${label} ×${line.qty}`;
    }).join(' · ');
  }

  const daysText = (days) => t(days === 1 ? 'insttrk_day_one' : 'insttrk_day_many', null, { days });

  function refreshCustomerSelect() {
    const select = $('installRequestCustomer');
    if (!select) return;
    const prev = select.value;
    const placeholder = `<option value="">${escapeHtml(t('insttrk_no_customer_yet'))}</option>`;
    let options = customerOptions(getCustomers(), $('installRequestCustomerSearch')?.value, prev);
    // While editing an entry whose customer left the list, keep its
    // stored customer selectable so the edit does not silently unlink it.
    if (editingRequestId) {
      const editing = loadInstallRequests().find((r) => String(r.id) === String(editingRequestId));
      if (editing && editing.customerId && !getCustomers().some((c) => String(c.id) === String(editing.customerId))) {
        const label = `${editing.customerName || t('dash_fallback_unnamed')}${editing.customerNumber !== null && editing.customerNumber !== undefined ? ` ${isolate(`(#${editing.customerNumber})`)}` : ''} · ${t('insttrk_not_in_list')}`;
        options += `<option value="${escapeHtml(String(editing.customerId))}">${escapeHtml(label)}</option>`;
      }
    }
    select.innerHTML = placeholder + options;
    if ([...select.options].some((o) => o.value === prev)) select.value = prev;
  }

  function refreshPendingSelect() {
    const select = $('installMarkRequest');
    if (!select) return;
    const pending = sortedRequestLog(loadInstallRequests()).filter((r) => !DATE_RE.test(String(r.installDate || '')));
    const prev = select.value;
    select.innerHTML = pending.length === 0
      ? `<option value="">${escapeHtml(t('insttrk_no_pending'))}</option>`
      : `<option value="">${escapeHtml(t('insttrk_pick_pending'))}</option>` + pending.map((r) =>
        `<option value="${escapeHtml(String(r.id))}">${escapeHtml(requestNameLabel(r))} · ${escapeHtml(isolate(r.requestDate))}</option>`).join('');
    if ([...select.options].some((o) => o.value === prev)) select.value = prev;
  }

  function render() {
    const month = $('installTrackerMonth')?.value || monthOf(installTrackerToday());
    if ($('installTrackerMonth') && !$('installTrackerMonth').value) $('installTrackerMonth').value = month;
    const requests = loadInstallRequests();
    const summary = buildMonthlyInstallSummary(requests, month, installTrackerToday());
    const summaryEl = $('installTrackerMonthSummary');
    if (summaryEl) {
      const installedLines = summary.installed.length === 0
        ? `<p class="install-tracker-empty">${escapeHtml(t('insttrk_empty_installed'))}</p>`
        : summary.installed.map((row) => `
          <article class="install-tracker-card">
            <p><span>${escapeHtml(row.name)}</span><strong>${escapeHtml(daysText(row.days))}</strong></p>
            <p><span>${escapeHtml(t('insttrk_requested'))}</span><strong>${bdi(row.requestDate)}</strong></p>
            <p><span>${escapeHtml(t('insttrk_installed'))}</span><strong>${bdi(row.installDate)}</strong></p>
            ${row.delayed ? `<p><span>${escapeHtml(phraseLabel('Delay reason'))}</span><strong>${escapeHtml(row.reason)}</strong></p>` : `<p><span>${escapeHtml(phraseLabel('Delay reason'))}</span><strong>${escapeHtml(t('insttrk_same_day'))}</strong></p>`}
          </article>`).join('');
      const pendingLines = summary.pending.length === 0
        ? `<p class="install-tracker-empty">${escapeHtml(t('insttrk_empty_pending'))}</p>`
        : summary.pending.map((row) => `
          <article class="install-tracker-card install-tracker-pending">
            <p><span>${escapeHtml(row.name)}</span><strong>${escapeHtml(t('insttrk_still_pending'))} · ${escapeHtml(daysText(row.daysSoFar))} ${escapeHtml(t('insttrk_so_far'))}</strong></p>
            <p><span>${escapeHtml(t('insttrk_requested'))}</span><strong>${bdi(row.requestDate)}</strong></p>
          </article>`).join('');
      summaryEl.innerHTML = `
        <div class="install-tracker-summary-cards">
          <p><span>${escapeHtml(t('insttrk_requests'))}</span><strong dir="ltr">${summary.requestCount}</strong></p>
          <p><span>${escapeHtml(t('insttrk_installed'))}</span><strong dir="ltr">${summary.installedCount}</strong></p>
          <p><span>${escapeHtml(t('cust_bill_pending'))}</span><strong dir="ltr">${summary.pendingCount}</strong></p>
          <p><span>${escapeHtml(t('insttrk_total_delay'))}</span><strong dir="ltr">${summary.totalDelayDays}</strong></p>
          <p><span>${escapeHtml(t('insttrk_avg_delay'))}</span><strong dir="ltr">${summary.averageDays}</strong></p>
        </div>
        <p class="install-tracker-note">${escapeHtml(t('insttrk_delay_note'))}</p>
        <h3>${escapeHtml(t('insttrk_installed_month', null, { month: isolate(month) }))}</h3>
        <div class="install-tracker-list">${installedLines}</div>
        <h3>${escapeHtml(t('insttrk_still_pending_month', null, { month: isolate(month) }))}</h3>
        <div class="install-tracker-list">${pendingLines}</div>`;
    }
    const listEl = $('installTrackerList');
    if (listEl) {
      const rows = filterInstallRequests(requests, { month });
      listEl.innerHTML = rows.length === 0
        ? `<p class="install-tracker-empty">${escapeHtml(t('insttrk_empty_month'))}</p>`
        : rows.map((r) => {
          const installed = DATE_RE.test(String(r.installDate || ''));
          const days = installed ? delayDays(r) : daysSoFar(r, installTrackerToday());
          return `
          <article class="install-tracker-card${installed ? '' : ' install-tracker-pending'}">
            <p><span>${escapeHtml(requestNameLabel(r))}</span><strong>${installed ? `${daysText(days)} · ${t('insttrk_installed')}` : `${t('insttrk_still_pending')} · ${daysText(days)} ${t('insttrk_so_far')}`}</strong></p>
            <p><span>${escapeHtml(t('insttrk_requested'))}</span><strong>${bdi(r.requestDate)}</strong></p>
            ${installed ? `<p><span>${escapeHtml(t('insttrk_installed'))}</span><strong>${bdi(r.installDate)}</strong></p>` : ''}
            <p><span>${escapeHtml(t('cust_bill_paid'))}</span><strong>${bdi(`${Number(r.amountPaid).toLocaleString('en-PK')} PKR`)} · ${escapeHtml(payMethodLabel(r.payMethod))}${r.payReference ? ` · ${bdi(r.payReference)}` : ''}</strong></p>
            ${r.phone ? `<p><span>${escapeHtml(t('phone'))}</span><strong>${bdi(r.phone)}</strong></p>` : ''}
            ${r.customerName ? `<p><span>${escapeHtml(t('insttrk_linked_customer'))}</span><strong>${escapeHtml(r.customerName)}${r.customerNumber !== null ? ` ${bdi(`(#${r.customerNumber})`)}` : ''}</strong></p>` : ''}
            ${r.completion ? `<p><span>${escapeHtml(t('instpipe_card_stock'))}</span><strong>${r.completion.stockDeductions.length ? bdi(stockSummaryText(r.completion.stockDeductions)) : escapeHtml(t('instpipe_card_stock_none'))}</strong></p>` : ''}
            ${r.completion && r.completion.stockWarnings.length ? `<p><span>${escapeHtml(t('instpipe_card_warn'))}</span><strong>${bdi(stockSummaryText(r.completion.stockWarnings))}</strong></p>` : ''}
            ${r.completion && r.completion.gateReview ? `<p><span>${escapeHtml(t('instgate_card_override'))}</span><strong>${escapeHtml([...r.completion.gateReview.failedChecks, ...r.completion.gateReview.warnedChecks].map((key) => t(GATE_REVIEW_LABEL_KEYS[key] || '')).filter(Boolean).join(' · '))} · ${bdi(String(r.completion.gateReview.at).slice(0, 10))}</strong></p>` : ''}
            ${installed && (days || 0) > 0 ? `<p><span>${escapeHtml(phraseLabel('Delay reason'))}</span><strong>${escapeHtml(delayReasonLabel(r))}</strong></p>` : ''}
            <div class="install-tracker-card-actions"><button type="button" class="secondary-button" data-edit-request="${escapeHtml(String(r.id))}">${escapeHtml(t('pwr_btn_edit'))}</button><button type="button" class="secondary-button danger" data-delete-request="${escapeHtml(String(r.id))}"><span class="del-emoji" aria-hidden="true">🗑️</span>${escapeHtml(t('pwr_btn_delete'))}</button>${r.completion && r.completedCustomerId && typeof onShowInstallGate === 'function' ? `<button type="button" class="secondary-button" data-gate-request="${escapeHtml(String(r.id))}">${escapeHtml(t('instgate_card_btn'))}</button>` : ''}</div>
          </article>`;
        }).join('');
      listEl.querySelectorAll('[data-edit-request]').forEach((btn) => btn.addEventListener('click', () => {
        const request = loadInstallRequests().find((r) => String(r.id) === btn.dataset.editRequest);
        if (request) startRequestEdit(request);
      }));
      listEl.querySelectorAll('[data-delete-request]').forEach((btn) => btn.addEventListener('click', async () => {
        const request = loadInstallRequests().find((r) => String(r.id) === btn.dataset.deleteRequest);
        if (!request) return;
        const confirmed = await confirmDelete(t('insttrk_delete_title'), `${requestNameLabel(request)} · ${request.requestDate}`);
        if (!confirmed) return;
        try {
          saveInstallRequests(deleteInstallRequest(loadInstallRequests(), request.id));
          if (editingRequestId === request.id) cancelRequestEdit();
          render();
          if (typeof onRequestsChanged === 'function') onRequestsChanged();
          if (typeof onToast === 'function') onToast(t('insttrk_deleted_toast'));
        } catch (error) {
          if (typeof onToast === 'function') onToast(error.message || t('insttrk_delete_failed'));
        }
      }));
      // SISP-137: read-only quality-gate view for a completed request
      // (the host builds the gate from the live customer + this request).
      listEl.querySelectorAll('[data-gate-request]').forEach((btn) => btn.addEventListener('click', () => {
        const request = loadInstallRequests().find((r) => String(r.id) === btn.dataset.gateRequest);
        if (request && typeof onShowInstallGate === 'function') onShowInstallGate(request);
      }));
    }
    refreshCustomerSelect();
    refreshPendingSelect();
    const dateInput = $('installRequestDate');
    if (dateInput && !dateInput.value) dateInput.value = installTrackerToday();
    const markDateInput = $('installMarkDate');
    if (markDateInput && !markDateInput.value) markDateInput.value = installTrackerToday();
  }

  // Edit helpers: pre-fill the SAME form, swap the submit label, and
  // show a Cancel button that restores the add-new state. The stored
  // record is never touched until the edited form saves successfully.
  function setRequestSubmitMode() {
    const submit = $('installRequestForm')?.querySelector('button[type="submit"]');
    if (submit) submit.textContent = editingRequestId ? t('insttrk_submit_save') : t('insttrk_submit_add');
    const cancel = $('installRequestCancelEditBtn');
    if (cancel) cancel.hidden = !editingRequestId;
  }
  function startRequestEdit(request) {
    editingRequestId = request.id;
    const set = (id, value) => { const el = $(id); if (el) el.value = value ?? ''; };
    set('installRequestName', request.requesterName);
    refreshCustomerSelect();
    set('installRequestCustomer', request.customerId);
    set('installRequestPhone', request.phone);
    set('installRequestDate', request.requestDate);
    set('installRequestAmount', String(request.amountPaid));
    set('installRequestPayMethod', request.payMethod);
    set('installRequestPayReference', request.payReference);
    set('installRequestInstallDate', request.installDate);
    // Stored reason back into preset + custom: a preset stays a preset,
    // custom text returns under "Other", empty stays "No reason yet".
    const stored = request.delayReason || '';
    const preset = DELAY_REASON_PRESETS.includes(stored) && stored !== 'Other' ? stored : (stored ? 'Other' : '');
    set('installRequestReasonPreset', preset);
    set('installRequestReasonCustom', preset === 'Other' ? stored : '');
    setRequestSubmitMode();
    try { $('installRequestForm')?.scrollIntoView({ block: 'start' }); } catch { /* scroll is a nicety, never a failure */ }
  }
  function cancelRequestEdit() {
    editingRequestId = null;
    const requestForm = $('installRequestForm');
    if (requestForm) requestForm.reset();
    const dateInput = $('installRequestDate');
    if (dateInput) dateInput.value = installTrackerToday();
    refreshCustomerSelect();
    setRequestSubmitMode();
  }
  // Closing the modal abandons any in-progress edit, so reopening
  // always starts from a clean add-new form.
  dialog.addEventListener('close', () => {
    if (editingRequestId) cancelRequestEdit();
  });

  const searchInput = $('installRequestCustomerSearch');
  if (searchInput) searchInput.addEventListener('input', refreshCustomerSelect);
  const monthInput = $('installTrackerMonth');
  if (monthInput) monthInput.addEventListener('change', render);

  const form = $('installRequestForm');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const input = {
          requesterName: $('installRequestName')?.value,
          customerId: $('installRequestCustomer')?.value,
          phone: $('installRequestPhone')?.value,
          requestDate: $('installRequestDate')?.value,
          amountPaid: $('installRequestAmount')?.value,
          payMethod: $('installRequestPayMethod')?.value,
          payReference: $('installRequestPayReference')?.value,
          installDate: $('installRequestInstallDate')?.value,
          delayReason: resolveDelayReason($('installRequestReasonPreset')?.value, $('installRequestReasonCustom')?.value)
        };
        const wasEditing = editingRequestId;
        const updated = wasEditing
          ? updateInstallRequest(loadInstallRequests(), wasEditing, input, { customers: getCustomers() })
          : addInstallRequest(loadInstallRequests(), input, { customers: getCustomers() });
        saveInstallRequests(updated);
        if (wasEditing) {
          cancelRequestEdit();
        } else {
          form.reset();
          const dateInput = $('installRequestDate');
          if (dateInput) dateInput.value = installTrackerToday();
        }
        render();
        if (typeof onRequestsChanged === 'function') onRequestsChanged();
        if (typeof onToast === 'function') onToast(wasEditing ? t('insttrk_updated_toast') : t('insttrk_recorded_toast'));
      } catch (error) {
        if (typeof onToast === 'function') onToast(error.message || t('insttrk_record_failed'));
      }
    });
  }
  const requestCancelBtn = $('installRequestCancelEditBtn');
  if (requestCancelBtn) requestCancelBtn.addEventListener('click', cancelRequestEdit);
  const markForm = $('installMarkForm');
  if (markForm) {
    markForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const reason = resolveDelayReason($('installMarkReasonPreset')?.value, $('installMarkReasonCustom')?.value);
        const requests = loadInstallRequests();
        const request = requests.find((r) => String(r.id) === String($('installMarkRequest')?.value));
        if (!request) throw new Error(t('insttrk_not_found'));
        // SISP-57: the mark-installed action IS the completion pipeline.
        // The plan is built against the LIVE customer list plus the
        // stock context (movements + catalog ids) the app injects via
        // getInstallStockContext, then executed by onCompleteInstall
        // (customer create/link + stock-out through addMovement). The
        // request is stamped only after the handler succeeds, so a
        // failed completion leaves the request pending. Without the
        // handler the modal falls back to the plain mark-installed
        // behaviour (no customer, no stock writes).
        let updated;
        let toastMessage = t('insttrk_marked_toast');
        if (typeof onCompleteInstall === 'function') {
          const stockContext = typeof getInstallStockContext === 'function'
            ? (getInstallStockContext() || {})
            : {};
          const plan = buildInstallCompletionPlan(request, {
            installDate: $('installMarkDate')?.value,
            ...(reason ? { delayReason: reason } : {}),
            connectionFee: $('installMarkConnectionFee')?.value,
            routerModel: $('installMarkRouterModel')?.value,
            routerPrice: $('installMarkRouterPrice')?.value,
            fiberMeters: $('installMarkFiberMeters')?.value,
            routerQty: $('installMarkRouterQty')?.value,
            mediaConverterQty: $('installMarkMediaQty')?.value
          }, {
            customers: getCustomers(),
            movements: stockContext.movements ?? null,
            inventoryItemIds: stockContext.inventoryItemIds ?? null
          });
          // SISP-137: the 5-point quality gate reviews the completion
          // BEFORE any customer / stock write runs. Holding the gate
          // leaves the request pending and the form untouched; an
          // override verdict travels on the plan and is stamped into
          // the completion record by applyInstallCompletion.
          if (!plan.alreadyCompleted && typeof onReviewInstallGate === 'function') {
            const verdict = await onReviewInstallGate(plan, request);
            if (!verdict || verdict.proceed !== true) {
              if (typeof onToast === 'function') onToast(t('instgate_held_toast'));
              return;
            }
            if (verdict.gateReview) plan.gateReview = verdict.gateReview;
          }
          const result = await onCompleteInstall(plan);
          const customer = result && typeof result === 'object' ? result.customer : null;
          if (!customer || !cleanText(customer.id)) throw new Error('Completion did not return a customer.');
          updated = applyInstallCompletion(requests, plan, customer);
          toastMessage = plan.alreadyCompleted
            ? t('instpipe_already_toast')
            : t('instpipe_done_toast', null, { name: customer.name || plan.customerName });
          if (!plan.alreadyCompleted && plan.warnings.length) {
            toastMessage += ` ⚠ ${t('instpipe_stock_warn_toast', null, { items: stockSummaryText(plan.warnings) })}`;
          }
        } else {
          updated = markInstallRequestInstalled(requests, request.id, {
            installDate: $('installMarkDate')?.value,
            ...(reason ? { delayReason: reason } : {})
          });
        }
        saveInstallRequests(updated);
        markForm.reset();
        const markDateInput = $('installMarkDate');
        if (markDateInput) markDateInput.value = installTrackerToday();
        render();
        if (typeof onRequestsChanged === 'function') onRequestsChanged();
        if (typeof onToast === 'function') onToast(toastMessage);
      } catch (error) {
        if (typeof onToast === 'function') onToast(error.message || t('insttrk_mark_failed'));
      }
    });
  }
  const closeBtn = $('installTrackerCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  const openBtn = typeof document !== 'undefined' ? document.getElementById('openInstallTrackerModalBtn') : null;
  if (openBtn) openBtn.addEventListener('click', () => {
    render();
    dialog.showModal();
  });

  return {
    open() {
      render();
      dialog.showModal();
    },
    refresh: render
  };
}
