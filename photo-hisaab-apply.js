/**
 * photo-hisaab-apply.js - Photo se Hisaab: confirmed writes.
 *
 * The review screen's Confirm tap lands here. Every function takes a
 * user-confirmed extraction (all fields already editable-corrected on
 * the review screen) and pushes it through the EXISTING write paths —
 * nothing here invents a write of its own:
 *  - Nayatel bill  -> addProviderBillMirror (register + mirror expense)
 *  - Shop bill     -> addExpense (one row per bill) + optional stock
 *                     'receive' movements via addStockMovement
 *  - Payment       -> recordInboxPayment (TID-deduped, receipt-sequenced)
 *
 * All functions are pure over their arguments (no DOM, no storage
 * reads except through the arguments). The scanner module owns
 * persistence (save() / saveUpstreamProviders / thumbnail store).
 */

import {
  addExpense,
  addInventoryItem,
  addStockMovement
} from './phase3.js';
import {
  addUpstreamProvider,
  addProviderBillMirror
} from './upstream-providers.js';
import { recordInboxPayment } from './payments-inbox.js';
import { normalizeEasypaisaPhone } from './easypaisa-parser.js';
import {
  buildShopExpenseFields,
  buildNayatelBillFields,
  findExistingProviderBill,
  mapShopLineToInventoryCategory
} from './photo-hisaab-extract.js';

/** Urdu / Arabic-Indic / fullwidth digits -> Latin, for edited values. */
function foldDigits(value) {
  if (value === null || value === undefined || typeof value === 'object') return '';
  return String(value).normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  }).replace(/٬/g, ',').replace(/٫/g, '.');
}

/** Clean display text: NFKC, tatweel / variation-selector / bidi
 *  controls out, spaces collapsed. Urdu text itself always stays. */
function cleanText(value) {
  if (value === null || value === undefined || typeof value === 'object') return '';
  return String(value).normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\ufe00-\ufe0f]/g, '')
    .replace(/\s+/g, ' ').trim();
}

/** A real YYYY-MM month (dot/slash and month-name spellings fold). */
function validMonth(value) {
  const text = foldDigits(value).trim();
  let match = text.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])(?:[-/.]\d{1,2})?$/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}`;
  match = text.match(/^(0?[1-9]|1[0-2])[-/.](\d{4})$/);
  if (match) return `${match[2]}-${match[1].padStart(2, '0')}`;
  return '';
}

/** Canonical ISO date from dot/slash/dash spellings, else ''. */
function canonicalDate(value) {
  const text = foldDigits(value).trim().replace(/[T ].*$/, '');
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  let y, m, d;
  if (match) { [, y, m, d] = match; }
  else if ((match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) { [, d, m, y] = match; }
  else return '';
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === iso ? iso : '';
}

/** Getter-safe field read: a damaged row drops, never crashes. */
function safeField(row, key) {
  try { return row && typeof row === 'object' ? row[key] : undefined; } catch { return undefined; }
}


/** Strict money/qty reading: Urdu digits and commas count; a boolean,
 *  array, hex, negative or junk figure reads null. */
function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value).trim()
    .replace(/^(?:rs\.?|pkr|rupees?)\s*/i, '').replace(/\s*(?:rs\.?|pkr|rupees?)$/i, '')
    .replace(/,/g, '').replace(/(\d)\s+(?=\d)/g, '$1').replace(/\/-$/, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/** Compound placeholder spellings read blank, never as a name.
 *  Urdu text is never a placeholder. */
function blankPlaceholder(value) {
  const text = cleanText(value);
  // Non-Latin (Urdu) letters are real text, never a placeholder.
  if (/[^\x00-\x7f]/.test(text)) return text;
  const key = text.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return ['', 'na', 'none', 'null', 'nil', 'unknown', 'notset',
    'notavailable', 'missing', 'blank', 'tbd'].includes(key) ? '' : text;
}

/** Operator's own normalized numbers (Digital Payments settings). */
export function resolveOperatorNumbers(settings = {}) {
  const numbers = [];
  const safe = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  for (const raw of [safeField(safe, 'ownerPhone'), safeField(safe, 'ownerRaastId')]) {
    const norm = normalizeEasypaisaPhone(raw || '');
    if (norm && !numbers.includes(norm)) numbers.push(norm);
  }
  return numbers;
}

/**
 * Receiver check for a payment receipt. Returns { ok, unchecked }.
 * ok:false means the money went to someone else's account — the
 * payment must NOT be recorded. unchecked:true means the check could
 * not run (no operator number saved in settings, or no receiver on
 * the receipt) — the review screen says so instead of pretending.
 */
export function checkPaymentReceiver(txn, operatorNumbers = []) {
  const receiverNumber = normalizeEasypaisaPhone(safeField(txn, 'receiverNumber') || '');
  const operatorSet = new Set(
    (Array.isArray(operatorNumbers) ? operatorNumbers : [operatorNumbers])
      .map(n => normalizeEasypaisaPhone(n)).filter(Boolean));
  if (!operatorSet.size || !receiverNumber) return { ok: true, unchecked: true };
  if (operatorSet.has(receiverNumber)) return { ok: true, unchecked: false };
  return { ok: false, unchecked: false };
}

/**
 * Nayatel bill -> register + mirror expense in one call. Refuses a
 * bill already in the register (same provider + date + amount) and
 * refuses a missing/invalid amount or date (addProviderBillMirror
 * throws on both). The Nayatel provider is created from the fixed
 * list when the register does not have it yet.
 */
export function applyScannedNayatelBill({ providersData, expenses, extraction, referenceDate = new Date() }) {
  const fields = buildNayatelBillFields(extraction);
  // Damaged register rows never reach the write path, and a name
  // variant (' nayatel ') reuses its provider under the canonical
  // fixed-list name instead of creating a duplicate.
  let providers = providersData && typeof providersData === 'object'
    ? { ...providersData, providers: (Array.isArray(providersData.providers) ? providersData.providers : [])
        .filter(row => row && typeof row === 'object' && safeField(row, 'name') !== undefined) }
    : { providers: [] };
  const wantedName = (blankPlaceholder(fields.provider) || 'Nayatel').toLowerCase();
  let provider = (Array.isArray(providers?.providers) ? providers.providers : [])
    .find(row => blankPlaceholder(safeField(row, 'name')).toLowerCase() === wantedName) ?? null;
  if (provider && provider.name !== fields.provider) {
    providers = { ...providers, providers: providers.providers.map(row => row === provider ? { ...row, name: fields.provider } : row) };
    provider = providers.providers.find(row => row.id === provider.id);
  }
  if (!provider) {
    const added = addUpstreamProvider(providers, fields.provider);
    providers = added.providers;
    provider = added.provider;
  }
  const existing = findExistingProviderBill(providers, provider.id, fields.date, fields.amount);
  if (existing) throw new Error('This bill is already recorded.');
  const result = addProviderBillMirror(providers, expenses, { ...fields, providerId: provider.id }, referenceDate);
  return {
    providers: result.providers,
    expenses: result.expenses,
    bill: result.bill,
    expense: result.expense,
    added: result.added
  };
}

function normalizedItemName(name) {
  return cleanText(name).toLowerCase();
}

function findOrCreateStockItem(state, line, billDate, referenceDate) {
  const name = blankPlaceholder(line?.name);
  if (!name) return null;
  const category = mapShopLineToInventoryCategory(name);
  if (!category) return null;
  const wanted = normalizedItemName(name);
  const existing = (Array.isArray(state?.inventoryItems) ? state.inventoryItems : []).find(item =>
    item && typeof item === 'object'
    && cleanText(safeField(item, 'category')).toLowerCase() === category.toLowerCase()
    && normalizedItemName(safeField(item, 'name')) === wanted);
  if (existing) return { state, item: existing, created: false };
  const next = addInventoryItem(state, {
    name,
    category,
    unit: 'pcs',
    // A junk / negative scanned price never becomes a stored cost.
    unitCost: strictNumber(safeField(line, 'unitPrice')) ?? 0,
    minimumStock: 0,
    createdDate: billDate
  }, referenceDate);
  const item = next.inventoryItems[next.inventoryItems.length - 1];
  return { state: next, item, created: true };
}

/**
 * Shop bill -> one expense row (total, category of the largest line,
 * itemised notes) + one stock 'receive' movement per Router / ONU /
 * Fiber-cable line (find-or-create the inventory item by name +
 * category first — addStockMovement needs an existing item).
 * The expense row never carries providerBillId (it stays editable).
 */
export function applyScannedShopBill({ state, extraction, referenceDate = new Date() }) {
  const fields = buildShopExpenseFields(extraction);
  let next = addExpense(state, fields, referenceDate);
  const expense = next.expenses[next.expenses.length - 1];
  const stockResult = applyScannedShopStockLines(next, extraction, referenceDate);
  return { state: stockResult.state, expense, stock: stockResult.stock };
}

/**
 * The stock half of a scanned shop bill, on its own: one stock
 * 'receive' movement per Router / ONU / Fiber-cable line. Shared by
 * applyScannedShopBill (old Hisaab write path) and the scanner's
 * expense mode (Photo se Hisaab advanced: the scanner still writes
 * the stock on Confirm, while the expense itself is only prefilled
 * into the native form — the stock has no form to prefill).
 */
export function applyScannedShopStockLines(state, extraction, referenceDate = new Date()) {
  // Damaged inventory rows never reach the stock write path.
  let next = state && typeof state === 'object'
    ? { ...state,
        inventoryItems: (Array.isArray(state.inventoryItems) ? state.inventoryItems : []).filter(item => item && typeof item === 'object'),
        inventoryMovements: (Array.isArray(state.inventoryMovements) ? state.inventoryMovements : []).filter(m => m && typeof m === 'object') }
    : state;
  const stock = [];
  const billDate = canonicalDate(safeField(extraction, 'date')) || cleanText(safeField(extraction, 'date'));
  for (const line of (Array.isArray(extraction?.lines) ? extraction.lines : [])) {
    if (!line || typeof line !== 'object') continue;
    const category = mapShopLineToInventoryCategory(blankPlaceholder(safeField(line, 'name')));
    if (!category) continue;
    const found = findOrCreateStockItem(next, line, billDate, referenceDate);
    if (!found) continue;
    next = found.state;
    const before = new Set((Array.isArray(next.inventoryMovements) ? next.inventoryMovements : []).map(m => m?.id));
    next = addStockMovement(next, {
      itemId: found.item.id,
      type: 'receive',
      quantity: Math.max(1, Math.round(strictNumber(safeField(line, 'qty')) ?? 1)),
      date: billDate,
      notes: `Photo se Hisaab — ${blankPlaceholder(safeField(extraction, 'shopName')) || 'shop bill'}`
    }, referenceDate);
    const movement = (Array.isArray(next.inventoryMovements) ? next.inventoryMovements : []).find(m => m && !before.has(m.id));
    stock.push({ item: found.item, movement, createdItem: found.created });
  }
  return { state: next, stock };
}

/**
 * Stock-only write for a scanned shop bill: the scanner's expense
 * mode calls this on Confirm so the fiber stock lands in inventory
 * even though the expense row itself is only prefilled into the
 * native form (and the operator's submit is the only expense write).
 */
export function applyScannedShopStock({ state, extraction, referenceDate = new Date() }) {
  return applyScannedShopStockLines(state, extraction, referenceDate);
}

/**
 * Payment receipt -> the inbox record path. `method` is 'Easypaisa'
 * or 'JazzCash' (parameterised, never forked); `screenshot` is the
 * <=100 KB audit thumbnail and rides the payment's proof field.
 * Throws on a duplicate TID (recordInboxPayment dedupes) or an
 * archived / unknown customer — the review screen blocks those first.
 */
export function applyScannedPayment({ state, txn, customerId, month, referenceDate = new Date(), screenshot, method = 'Easypaisa' }) {
  // The method is one of the two wallets, case-folded; anything else
  // is refused here instead of landing in the ledger as a junk method.
  const foldedMethod = cleanText(method).toLowerCase().replace(/[^a-z]+/g, '');
  const canonicalMethod = foldedMethod === 'easypaisa' ? 'Easypaisa'
    : foldedMethod === 'jazzcash' ? 'JazzCash' : null;
  if (!canonicalMethod) throw new Error('Choose Easypaisa or JazzCash.');
  return recordInboxPayment({
    state,
    txn,
    customerId,
    month: validMonth(month) || foldDigits(month).trim(),
    referenceDate,
    method: canonicalMethod,
    screenshot
  });
}
