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

/** Operator's own normalized numbers (Digital Payments settings). */
export function resolveOperatorNumbers(settings = {}) {
  const numbers = [];
  for (const raw of [settings?.ownerPhone, settings?.ownerRaastId]) {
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
    (operatorNumbers || []).map(n => normalizeEasypaisaPhone(n)).filter(Boolean));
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
  let providers = providersData;
  let provider = (providers?.providers ?? []).find(row => row.name === fields.provider) ?? null;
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
  const category = mapShopLineToInventoryCategory(line.name);
  if (!category) return null;
  const wanted = normalizedItemName(line.name);
  const existing = (state.inventoryItems ?? []).find(item =>
    item.category === category && normalizedItemName(item.name) === wanted);
  if (existing) return { state, item: existing, created: false };
  const next = addInventoryItem(state, {
    name: line.name,
    category,
    unit: 'pcs',
    unitCost: line.unitPrice,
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
  let next = state;
  const stock = [];
  for (const line of (extraction.lines ?? [])) {
    const category = mapShopLineToInventoryCategory(line.name);
    if (!category) continue;
    const found = findOrCreateStockItem(next, line, extraction.date, referenceDate);
    next = found.state;
    const before = new Set((next.inventoryMovements ?? []).map(m => m.id));
    next = addStockMovement(next, {
      itemId: found.item.id,
      type: 'receive',
      quantity: Math.max(1, Math.round(Number(line.qty) || 1)),
      date: extraction.date,
      notes: `Photo se Hisaab — ${extraction.shopName || 'shop bill'}`
    }, referenceDate);
    const movement = (next.inventoryMovements ?? []).find(m => !before.has(m.id));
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
  return recordInboxPayment({
    state,
    txn,
    customerId,
    month,
    referenceDate,
    method,
    screenshot
  });
}
