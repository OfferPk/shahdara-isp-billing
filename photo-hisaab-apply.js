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

/** Urdu / Arabic-Indic digits -> Latin, for edited field values. */
function foldDigits(value) {
  return String(value ?? '').replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  }).replace(/٬/g, ',').replace(/٫/g, '.');
}

/** Strict money/qty reading: Urdu digits and commas count; a boolean,
 *  array, hex, negative or junk figure reads null. */
function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value).replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/** Placeholder spellings read blank, never as a name. */
function blankPlaceholder(value) {
  const text = String(value ?? '').trim();
  return /^(?:-|—|n\/?a|none|null|nil)$/i.test(text) ? '' : text;
}

/** Operator's own normalized numbers (Digital Payments settings). */
export function resolveOperatorNumbers(settings = {}) {
  const numbers = [];
  const safe = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  for (const raw of [safe.ownerPhone, safe.ownerRaastId]) {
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
  const receiverNumber = normalizeEasypaisaPhone(txn?.receiverNumber || '');
  const operatorSet = new Set(
    (Array.isArray(operatorNumbers) ? operatorNumbers : []).map(n => normalizeEasypaisaPhone(n)).filter(Boolean));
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
        .filter(row => row && typeof row === 'object') }
    : { providers: [] };
  const wantedName = blankPlaceholder(fields.provider).replace(/\s+/g, ' ').toLowerCase();
  let provider = (Array.isArray(providers?.providers) ? providers.providers : [])
    .find(row => blankPlaceholder(row.name).replace(/\s+/g, ' ').toLowerCase() === wantedName) ?? null;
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
  return String(name ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function findOrCreateStockItem(state, line, billDate, referenceDate) {
  const name = blankPlaceholder(line?.name);
  if (!name) return null;
  const category = mapShopLineToInventoryCategory(name);
  if (!category) return null;
  const wanted = normalizedItemName(name);
  const existing = (Array.isArray(state?.inventoryItems) ? state.inventoryItems : []).find(item =>
    item && typeof item === 'object' && item.category === category && normalizedItemName(item.name) === wanted);
  if (existing) return { state, item: existing, created: false };
  const next = addInventoryItem(state, {
    name,
    category,
    unit: 'pcs',
    // A junk / negative scanned price never becomes a stored cost.
    unitCost: strictNumber(line.unitPrice) ?? 0,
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
  for (const line of (Array.isArray(extraction?.lines) ? extraction.lines : [])) {
    if (!line || typeof line !== 'object') continue;
    const category = mapShopLineToInventoryCategory(blankPlaceholder(line.name));
    if (!category) continue;
    const found = findOrCreateStockItem(next, line, extraction.date, referenceDate);
    if (!found) continue;
    next = found.state;
    const before = new Set((Array.isArray(next.inventoryMovements) ? next.inventoryMovements : []).map(m => m?.id));
    next = addStockMovement(next, {
      itemId: found.item.id,
      type: 'receive',
      quantity: Math.max(1, Math.round(strictNumber(line.qty) ?? 1)),
      date: extraction.date,
      notes: `Photo se Hisaab — ${extraction.shopName || 'shop bill'}`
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
  const foldedMethod = String(method ?? '').trim().toLowerCase();
  const canonicalMethod = foldedMethod === 'easypaisa' ? 'Easypaisa'
    : foldedMethod === 'jazzcash' ? 'JazzCash' : null;
  if (!canonicalMethod) throw new Error('Choose Easypaisa or JazzCash.');
  return recordInboxPayment({
    state,
    txn,
    customerId,
    month: foldDigits(month).trim(),
    referenceDate,
    method: canonicalMethod,
    screenshot
  });
}
