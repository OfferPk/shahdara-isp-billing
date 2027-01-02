/**
 * Bulk Collect Cash (Quick Collect batch mode).
 *
 * A collector coming back from a round enters many cash payments in one go:
 * batch date (today by default), a fast entry row (customer, amount, method, collected-by /
 * location note), a picker over customers with a pending balance (search by name, mobile or
 * area; multi-select), a running total, a review list with remove + undo, and one Save that
 * records every payment through the existing Quick Collect payment path
 * (executeQuickCollection → core addPayment), then saves once via the app's onSaveState.
 *
 * Method, per line (QC-10): the batch Method is the DEFAULT for lines added afterwards;
 * each review line carries its own method select, and changing a line's
 * own method overrides it for that line only (lineMethod / applyBatchMethod). The batch
 * total still sums every line; batchTotals already splits it byMethod. The picker rows
 * carry no method select (Bulk Collect Modal Fix item 2): the compact row is amount +
 * Add only, and the line takes the batch default until the operator picks otherwise
 * on the review line.
 *
 * Duplicates (same customer twice in the batch, or a payment already recorded for that
 * customer on the batch date) are blocked with an "Already added" popup unless confirmed.
 *
 * Isolated module: builds its own dialogs, opens from the Quick Collect picker, the
 * #/bulk-collect hash, and never replaces existing handlers.
 */
import {
  filterQuickCollectByMohalla,
  quickCollectMohallaPendingCounts
} from './quick-collect-mohalla-filter.js';
import { DEFAULT_MOHALLAS, canonicalMohalla, sortMohallaNamesByNumberedOrder } from './phase3.js';
import { PAYMENT_METHODS } from './core.js';
import { dsIcon } from './ds-icons.js';
import {
  getPendingCollectionCustomers,
  getCustomerPaymentDefaults,
  executeQuickCollection,
  getPakistanLocalDate,
  countCustomersWithoutFee,
  renderQuickCollectNeedsSetupHtml
} from './nav-quick-collect.js';
import { computePaymentDateChip, paymentDateChipForDate } from './backdated-payment-helper.js';
import { recordDuplicateGuardDecision } from './duplicate-payment-guard.js';
import { confirmNotBackdated } from './backdated-entry-guard.js';

export const BULK_COLLECT_HASH = '#/bulk-collect';
/** #/bulk-collect, plus the #collect/bulk and #/collect/bulk aliases (#263). */
export const isBulkCollectHash = (hash = '') => {
  const raw = String(hash).trim().toLowerCase().replace(/^#\/?/, '').replace(/\/$/, '');
  return raw === 'bulk-collect' || raw === 'collect/bulk';
};
export const BULK_ALL_COLLECTED_TEXT = 'Sab ka bill wusool ho gaya';

const cents = value => {
  const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
let entrySeq = 0;

/** Largest plausible single cash collection (PKR); beyond this is a typo, not a payment. */
export const BULK_MAX_AMOUNT = 100000000;

/**
 * Parse a typed bulk amount. Only a plain decimal number counts: booleans,
 * arrays, hex (0x10), scientific (1e3) and Infinity spellings are refused,
 * while Urdu/Arabic-Indic digits (۵۰۰), thousands commas (1,500) and the
 * Urdu decimal mark (٫) are read as the operator typed them.
 * Returns the amount in PKR, or NaN when it is not a plain decimal.
 */
export function parseBulkAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  // NFKC folds fullwidth digits/comma/dot; tatweel/bidi marks never
  // split a figure. Western (1,000,000) and lakh (10,00,000) grouping
  // read as typed; malformed grouping (1,00,0) is not a figure.
  const ascii = value.normalize('NFKC').trim()
    .replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(ascii)) return NaN;
  const n = Number(ascii.replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

/** A real YYYY-MM-DD calendar date (2026-02-30 is not one), else ''.
 *  Fullwidth/Urdu-digit spellings fold to the same key; a year-0000 or
 *  otherwise absurd year is damaged data, never a collection date. */
export function validBulkDateKey(value) {
  const d = typeof value === 'string' ? foldDigitsText(value) : '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return '';
  const [y, mo, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return '';
  const dt = new Date(Date.UTC(y, mo - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === day ? d : '';
}

// Name identity guards (QC re-audit): tatweel, soft hyphen, zero-width
// and bidi controls never split or spoof a customer/collector name or
// an id, fullwidth spellings fold via NFKC, and a placeholder word
// (N/A, unknown, —) is never a name, an id, or a collector.
const PLACEHOLDER_RE = /^(?:[-\u2013\u2014_.?]+|n\/?a|na|unknown|none|null|nil|tbd)$/i;
const cleanText = value => (typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '')
  .normalize('NFKC')
  .replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '')
  .replace(/[\u0000-\u001F\u007F]/g, ' ')
  .replace(/\s+/g, ' ').trim();
const cleanName = value => { const text = cleanText(value); return PLACEHOLDER_RE.test(text) ? '' : text; };
function foldDigitsText(value) {
  return cleanText(value)
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}
// Canonical customer id: fullwidth/Urdu-digit/bidi respellings are one
// customer (a respelled duplicate must never double-collect), and a
// placeholder id names nobody. Case is kept: ids are case-sensitive.
const foldCustomerId = value => {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  const id = foldDigitsText(value);
  return PLACEHOLDER_RE.test(id) ? '' : id;
};
const sameCustomerId = (a, b) => { const x = foldCustomerId(a); return x !== '' && x === foldCustomerId(b); };
const flagOn = value => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'on', '1'].includes(cleanText(value).toLowerCase()));
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
/** The PAYMENT_METHODS spelling for `method` (trimmed, case-insensitive), else null. */
export const canonicalBulkMethod = method => {
  const wanted = cleanText(method).toLowerCase();
  // Chief 2027-01-01: Hassan aur Balla ek hi shop hai, sirf
  // "Hassan Shop" show hoga — purani Balla shaklein bhi usi par.
  if (['cash at balla shop', 'cash at hassan balla shop'].includes(wanted)) return 'Cash at Hassan shop';
  return PAYMENT_METHODS.find(m => m.toLowerCase() === wanted) ?? null;
};
// Show list mein Balla wali purani shaklein nahi aati (ek hi naam);
// PAYMENT_METHODS mein woh sirf puranay record ki jaanch ke liye hain.
const displayBulkMethods = (methods) => (Array.isArray(methods) ? methods : [])
  .filter(m => !['cash at balla shop', 'cash at hassan balla shop'].includes(String(m).trim().toLowerCase()));
const nextEntryId = () => `bulk-${Date.now().toString(36)}-${(entrySeq++).toString(36)}`;

/** A new, empty batch for `date` (YYYY-MM-DD, defaults to today in Pakistan time). */
export function createBatch(date = getPakistanLocalDate()) {
  const today = getPakistanLocalDate();
  const key = validBulkDateKey(date);
  // An invalid or future batch date would record payments on a day that
  // has not happened; fall back to today (the date sheet caps at today).
  return { date: key && key <= today ? key : today, entries: [], history: [] };
}

/**
 * Is `customerId` already in this batch, or does it already have a payment on `date`?
 * @returns {null | { kind: 'batch', entry } | { kind: 'recorded', payment, month }}
 */
export function findDuplicate(batch, state, customerId, date = batch?.date) {
  const entries = Array.isArray(batch?.entries) ? batch.entries : [];
  const entry = entries.find(e => e && sameCustomerId(e.customerId, customerId));
  if (entry) return { kind: 'batch', entry };
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const customer = customers.find(c => c && sameCustomerId(c.id, customerId));
  for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
    const payments = Array.isArray(bill?.payments) ? bill.payments : [];
    // A zero/negative (reversal) or voided line on the date is not a
    // collection; a digit-folded date spelling is the same day.
    const payment = payments.find(p => p && validBulkDateKey(safeGet(p, 'date')) === validBulkDateKey(date)
      && !flagOn(safeGet(p, 'voided')) && !flagOn(safeGet(p, 'deleted')) && !flagOn(safeGet(p, 'archived'))
      && parseBulkAmount(safeGet(p, 'amount')) > 0);
    if (payment) return { kind: 'recorded', payment, month: bill.month };
  }
  return null;
}

/**
 * Add an entry. Returns { batch, added, duplicate }. A duplicate is NOT added unless
 * `allowDuplicate` is true (the user confirmed the "Already added" popup).
 */
export function addEntry(batch, state, fields, { allowDuplicate = false } = {}) {
  if (!batch || !Array.isArray(batch.entries) || !Array.isArray(batch.history)) throw new Error('Batch is not ready — reopen Bulk Collect.');
  const customerId = foldCustomerId(safeGet(fields, 'customerId'));
  if (!customerId) throw new Error('Choose a customer first.');
  // Duplicate check first, so the "Already added" popup shows even before an amount is typed.
  const duplicate = findDuplicate(batch, state, customerId, batch.date);
  if (duplicate && !allowDuplicate) return { batch, added: null, duplicate };
  const amount = parseBulkAmount(safeGet(fields, 'amount'));
  // A sub-paisa amount (0.004) rounds to a zero payment; refuse it here.
  if (!Number.isFinite(amount) || amount <= 0 || cents(amount) <= 0) throw new Error('Enter an amount greater than zero.');
  if (amount > BULK_MAX_AMOUNT) throw new Error(`Amount is too large — check the figure (max PKR ${BULK_MAX_AMOUNT.toLocaleString('en-PK')}).`);
  const method = canonicalBulkMethod(safeGet(fields, 'method') || 'Cash');
  if (!method) throw new Error(`Choose a valid payment method from: ${PAYMENT_METHODS.join(', ')}`);
  const entry = {
    id: nextEntryId(),
    customerId,
    customerNumber: /^\d+$/.test(foldDigitsText(safeGet(fields, 'customerNumber'))) ? Number(foldDigitsText(safeGet(fields, 'customerNumber'))) : null,
    name: cleanName(safeGet(fields, 'name')),
    phone: foldDigitsText(safeGet(fields, 'phone')),
    area: cleanName(safeGet(fields, 'area')),
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(foldDigitsText(safeGet(fields, 'month'))) ? foldDigitsText(safeGet(fields, 'month')) : null,
    amount: cents(amount) / 100,
    method,
    note: cleanName(safeGet(fields, 'note')),
    confirmedDuplicate: Boolean(duplicate)
  };
  return {
    batch: { ...batch, entries: [...batch.entries, entry], history: [...batch.history, { type: 'add', entryId: entry.id }] },
    added: entry,
    duplicate
  };
}

/** Remove one entry (undoable). */
export function removeEntry(batch, entryId) {
  if (!batch || !Array.isArray(batch.entries) || !Array.isArray(batch.history)) return batch;
  const index = batch.entries.findIndex(e => e && e.id === entryId);
  if (index < 0) return batch;
  const entry = batch.entries[index];
  return {
    ...batch,
    entries: batch.entries.filter(e => e.id !== entryId),
    history: [...batch.history, { type: 'remove', entry, index }]
  };
}

/** Undo the last add or remove. */
export function undoLast(batch) {
  if (!batch || !Array.isArray(batch.entries) || !Array.isArray(batch.history)) return batch;
  const last = batch.history[batch.history.length - 1];
  if (!last || typeof last !== 'object') return batch;
  const history = batch.history.slice(0, -1);
  if (last.type === 'add') return { ...batch, history, entries: batch.entries.filter(e => e?.id !== last.entryId) };
  if (last.type !== 'remove' || !last.entry || typeof last.entry !== 'object') return { ...batch, history };
  // Restoring an entry that is already back must not duplicate the line.
  if (batch.entries.some(e => e && e.id === last.entry.id)) return { ...batch, history };
  const entries = [...batch.entries];
  const at = Number.isInteger(last.index) ? Math.min(Math.max(last.index, 0), entries.length) : entries.length;
  entries.splice(at, 0, last.entry);
  return { ...batch, history, entries };
}

export const canUndo = batch => Array.isArray(batch?.history) && batch.history.length > 0;

/** Running totals: { count, total, byMethod: { [method]: amount } } (exact to the paisa). */
export function batchTotals(batch) {
  const entries = Array.isArray(batch?.entries) ? batch.entries : [];
  let totalCents = 0;
  // A Map, so a corrupt method name ('__proto__', 'constructor') can
  // neither vanish from nor pollute the split; corrupt amounts add 0
  // instead of turning the whole batch total into NaN.
  const byMethodCents = new Map();
  for (const e of entries) {
    if (!e || typeof e !== 'object') continue;
    // A damaged (throwing-getter), negative or absurd line adds
    // nothing instead of shrinking or exploding the batch total; a
    // respelled method (fullwidth/tatweel) is the same method split.
    const amount = parseBulkAmount(safeGet(e, 'amount'));
    if (!Number.isFinite(amount) || amount <= 0 || amount > BULK_MAX_AMOUNT) continue;
    const c = cents(amount);
    totalCents += c;
    const method = canonicalBulkMethod(safeGet(e, 'method')) || cleanName(safeGet(e, 'method')) || 'Cash';
    byMethodCents.set(method, (byMethodCents.get(method) || 0) + c);
  }
  return {
    count: entries.length,
    total: totalCents / 100,
    byMethod: Object.fromEntries([...byMethodCents].map(([m, c]) => [m, c / 100]))
  };
}

/**
 * Per-line method resolution (QC-10): the method the operator picked on this line wins;
 * otherwise the line follows the batch default; otherwise Cash.
 */
export const lineMethod = (pickedMethod, batchMethod) => canonicalBulkMethod(pickedMethod) || canonicalBulkMethod(batchMethod) || 'Cash';

/**
 * Apply the batch default method to a batch (QC-10): every entry the operator has NOT
 * picked individually takes `method`; touched entries keep theirs (same object reference).
 * History and order are untouched.
 */
export function applyBatchMethod(batch, method, touchedEntryIds = new Set()) {
  const canonical = canonicalBulkMethod(method);
  if (!canonical) throw new Error(`Choose a valid payment method from: ${PAYMENT_METHODS.join(', ')}`);
  if (!batch || !Array.isArray(batch.entries)) return batch;
  const touched = touchedEntryIds instanceof Set ? touchedEntryIds : new Set(Array.isArray(touchedEntryIds) ? touchedEntryIds : []);
  return { ...batch, entries: batch.entries.map(e => (!e || touched.has(e.id) ? e : { ...e, method: canonical })) };
}

/**
 * Picker rows: customers with a pending balance (fully paid excluded, partial stays with the
 * remaining amount), minus customers already in the batch. When a search is typed, matching
 * customers already in the batch are listed too, flagged `inBatch`, so tapping them shows
 * the "Already added" popup instead of silently missing.
 */
export function pendingForBatch(state, batch, query = '') {
  const inBatch = new Set((Array.isArray(batch?.entries) ? batch.entries : []).map(e => foldCustomerId(safeGet(e, 'customerId'))).filter(Boolean));
  const pending = getPendingCollectionCustomers(state, cleanText(query), 'all-dues');
  const rows = pending.filter(c => !inBatch.has(foldCustomerId(c.id))).map(c => ({ ...c, inBatch: false }));
  if (cleanText(query)) {
    const added = getPendingCollectionCustomers(state, cleanText(query), 'all').filter(c => inBatch.has(foldCustomerId(c.id)));
    return [...added.map(c => ({ ...c, inBatch: true })), ...rows];
  }
  return rows;
}

/** Nobody has a pending balance (and nothing is being searched): show the empty state. */
export function isAllCollected(state) {
  return getPendingCollectionCustomers(state, '', 'all-dues').length === 0;
}

/** Default entry fields for a customer: the pending amount still unbatched, target month, method. */
export function entryDefaults(state, batch, customerId) {
  const d = getCustomerPaymentDefaults(state, customerId);
  const batched = (Array.isArray(batch?.entries) ? batch.entries : []).filter(e => e && sameCustomerId(e.customerId, customerId)).reduce((s, e) => s + cents(parseBulkAmount(e.amount)), 0);
  const pendingCents = Math.max(0, cents(d.totalDues) - batched);
  return {
    customerId,
    customerNumber: d.customerNumber,
    name: d.name,
    phone: d.phone,
    area: d.area,
    month: d.targetMonth,
    amount: pendingCents / 100,
    totalDues: d.totalDues
  };
}

/**
 * Record every entry with the existing Quick Collect payment logic. All-or-nothing: if any
 * entry fails, nothing is returned for saving and the error names the customer.
 * @returns {{ nextState, receipts }}
 */
export function commitBatch(state, batch, execute = executeQuickCollection) {
  const entries = Array.isArray(batch?.entries) ? batch.entries : [];
  if (!entries.length) throw new Error('Add at least one payment to the batch.');
  const date = validBulkDateKey(batch.date);
  if (!date || date > getPakistanLocalDate()) throw new Error('Batch date is not valid — nothing was saved.');
  // Validate EVERY line before recording any: a corrupt later line must
  // not leave earlier lines half-recorded, and an unconfirmed second
  // line for one customer (double submit / restored batch) must never
  // double-allocate — only an operator-confirmed duplicate may repeat.
  const seenCustomers = new Set();
  const seenEntryIds = new Set();
  for (const e of entries) {
    const who = cleanName(safeGet(e, 'name')) || foldCustomerId(safeGet(e, 'customerId')) || 'A payment';
    if (!e || typeof e !== 'object' || !foldCustomerId(safeGet(e, 'customerId'))) throw new Error(`${who}: choose a customer first — nothing was saved.`);
    const amount = parseBulkAmount(safeGet(e, 'amount'));
    if (!Number.isFinite(amount) || cents(amount) <= 0 || amount > BULK_MAX_AMOUNT) throw new Error(`${who}: enter an amount greater than zero — nothing was saved.`);
    if (!canonicalBulkMethod(safeGet(e, 'method') || 'Cash')) throw new Error(`${who}: choose a valid payment method — nothing was saved.`);
    const entryKey = foldCustomerId(safeGet(e, 'id'));
    if (entryKey && seenEntryIds.has(entryKey)) throw new Error(`${who}: this line is duplicated in the batch — nothing was saved.`);
    if (entryKey) seenEntryIds.add(entryKey);
    // A respelled customer id is the same customer, and only a real
    // confirmation flag (never the string 'false') may repeat a line.
    const key = foldCustomerId(safeGet(e, 'customerId'));
    if (seenCustomers.has(key) && !flagOn(safeGet(e, 'confirmedDuplicate'))) throw new Error(`${who}: already in this batch — nothing was saved.`);
    seenCustomers.add(key);
  }
  let next = state;
  const receipts = [];
  for (const e of entries) {
    try {
      const { nextState, receipt } = execute(next, {
        customerId: foldCustomerId(safeGet(e, 'customerId')),
        month: /^\d{4}-(0[1-9]|1[0-2])$/.test(foldDigitsText(safeGet(e, 'month'))) ? foldDigitsText(safeGet(e, 'month')) : undefined,
        amount: cents(parseBulkAmount(safeGet(e, 'amount'))) / 100,
        date,
        method: canonicalBulkMethod(safeGet(e, 'method') || 'Cash'),
        paidBy: cleanName(safeGet(e, 'note')),
        // Settlement, not a fee decision: the bill keeps its price, so
        // a partial remainder stays due and an overpay stays advance
        // credit. A direct single collection reprices the bill only when the
        // payment covers the priced amount in full (user decision
        // 2026-12-04).
        repriceBill: false
      });
      next = nextState;
      receipts.push(receipt);
    } catch (err) {
      throw new Error(`${cleanName(safeGet(e, 'name')) || foldCustomerId(safeGet(e, 'customerId'))}: ${err instanceof Error ? err.message : String(err ?? 'payment failed')} — nothing was saved.`);
    }
  }
  return { nextState: next, receipts };
}

/**
 * Bulk picker rows (v2). Search ALWAYS covers every active customer (name, mobile, area,
 * mohalla, address, customer #; partial, case-insensitive), so a customer is found even when
 * no package/fee or bill exists yet. Pending customers sort first with their due; others are
 * marked 'no-bill' ("No bill set") or 'paid' and can still get a manually entered amount.
 * Empty search: the pending list, or every customer when nobody is pending (never empty).
 * Customers already in the batch are hidden, except while searching, where they are flagged
 * `inBatch` so adding them again shows the "Already added" popup.
 *
 * @returns {{ rows: Array<Object>, mode: 'pending'|'all'|'search', total: number }}
 */
export function searchCustomersForBatch(state, batch, query = '', { limit = 60 } = {}) {
  const q = cleanText(query);
  const safeLimit = Number.isInteger(limit) && limit >= 0 ? limit : 60;
  const inBatch = new Set((Array.isArray(batch?.entries) ? batch.entries : []).map(e => foldCustomerId(safeGet(e, 'customerId'))).filter(Boolean));
  const all = getPendingCollectionCustomers(state, q, 'all');
  const status = c => (c.totalDues > 0 ? 'due' : c.billsCount === 0 ? 'no-bill' : 'paid');
  let rows = all.map(c => ({ ...c, status: status(c), inBatch: inBatch.has(foldCustomerId(c.id)) }));
  let mode = 'search';
  if (!q) {
    rows = rows.filter(r => !r.inBatch);
    const pending = rows.filter(r => r.status === 'due');
    mode = pending.length ? 'pending' : 'all';
    if (pending.length) rows = pending;
  }
  // Pending first (largest due first, as Quick Collect), then everyone else by customer #.
  const rank = r => (r.inBatch ? 3 : r.status === 'due' ? 0 : 1);
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  rows.sort((a, b) => rank(a) - rank(b) || (num(b.totalDues) - num(a.totalDues)) || (num(a.customerNumber) - num(b.customerNumber)));
  return { rows: rows.slice(0, safeLimit), mode, total: rows.length };
}

/* ------------------------------------------------------------------ UI ------------------ */

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pkr = n => `PKR ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;

function buildDialogs(doc) {
  const wrap = doc.createElement('div');
  wrap.innerHTML = `
  <dialog id="bulkCollectModal" class="modal bulk-collect-modal" aria-labelledby="bulkCollectTitle">
    <section class="bulk-collect-card">
      <div class="modal-heading">
        <div>
          <p class="eyebrow">FIELD RECOVERY · BATCH</p>
          <h2 id="bulkCollectTitle">Bulk Collect Cash</h2>
        </div>
        <button id="closeBulkCollectBtn" class="close-button bc-close-btn" type="button" aria-label="Close bulk collect">${dsIcon('X', 16)}</button>
      </div>

      <button id="bulkCollectSettingsToggle" class="bc-settings-summary" type="button" aria-expanded="false" aria-controls="bulkCollectSettings">
        <span id="bulkCollectSettingsText" class="bc-settings-text">📅 — · 💵 Cash · 👤 Collector</span><span class="bc-summary-caret" aria-hidden="true">▾</span>
      </button>
      <div class="bc-settings" id="bulkCollectSettings" role="group" aria-label="Batch settings (method is the default for new lines)">
        <label class="bc-field bc-date">Date
          <button id="bulkCollectDateBtn" class="bc-date-btn" type="button" aria-haspopup="dialog" aria-controls="bulkCollectDateSheet"><span id="bulkCollectDateText">—</span><span class="bc-field-caret" aria-hidden="true">▾</span></button>
          <input id="bulkCollectDate" type="date" hidden required>
        </label>
        <label class="bc-field">Method (default)
          <button id="bulkCollectMethodBtn" class="bc-batch-method-btn" type="button" aria-haspopup="dialog" aria-controls="bulkCollectMethodSheet"><span id="bulkCollectMethodText">Cash</span><span class="bc-field-caret" aria-hidden="true">▾</span></button>
          <select id="bulkCollectMethod" hidden aria-hidden="true" tabindex="-1"></select>
        </label>
        <label class="bc-field bc-note"><span>Collected by / location <span class="bc-optional">(optional)</span></span>
          <input id="bulkCollectNote" type="text" maxlength="120" placeholder="e.g. Saad · Shahdara round">
        </label>
      </div>

      <div class="bc-search">
        <label class="bc-search-label" for="bulkCollectSearch">Find customer</label>
        <div class="bc-search-box">
          <span class="bc-search-icon" aria-hidden="true">🔍</span>
          <input id="bulkCollectSearch" type="search" class="bc-search-input" enterkeyhint="next" autocomplete="off" spellcheck="false"
                 placeholder="Name, mobile, area or #" aria-describedby="bulkCollectHint" aria-controls="bulkCollectPickList">
        </div>
        <p id="bulkCollectHint" class="bc-hint">Type to search all customers · Enter jumps to the amount · Enter again adds.</p>
      </div>

      <div id="bulkCollectMohallaPills"></div>

      <div id="bulkCollectPickList" class="bc-pick-list" role="list" aria-label="Customers" aria-live="polite"></div>

      <div class="bc-review" id="bulkCollectReview">
        <div class="bc-review-head">
          <h3>In this batch <span id="bulkCollectCount" class="bc-count">0 customers</span></h3>
          <button id="bulkCollectUndoBtn" class="secondary-button" type="button" disabled>↶ Undo</button>
        </div>
        <ol id="bulkCollectReviewList" class="bc-review-list" aria-label="Payments in this batch"></ol>
      </div>

      <p id="bulkCollectStatus" class="bc-status" role="status" aria-live="polite" hidden></p>
      <div class="bc-footer">
        <div class="bc-total-line"><span>Batch total</span><strong id="bulkCollectTotal">PKR 0</strong></div>
        <button id="bulkCollectSaveBtn" class="primary-button" type="button" disabled>Save payments</button>
      </div>
    </section>

    <!-- Bulk Collect 6 upgrades: the method + date pickers are light custom
         bottom sheets, not the dark native OS dialogs. They live INSIDE this
         dialog so they render above the modal content (a top-layer dialog
         paints over anything in the body); the fixed .mobile-action-sheet
         classes (nav.css) position them against the viewport. The hidden
         select / date input stay the single value stores — the sheets only
         write through their change listeners. -->
    <div id="bulkCollectMethodSheetBackdrop" class="mobile-action-sheet-backdrop" aria-hidden="true" hidden></div>
    <aside id="bulkCollectMethodSheet" class="mobile-action-sheet bc-method-sheet" role="dialog" aria-modal="true" aria-labelledby="bulkCollectMethodSheetTitle" aria-hidden="true" hidden>
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sheet-header">
        <h3 id="bulkCollectMethodSheetTitle" class="sheet-title">Select Payment Method</h3>
        <button id="bulkCollectMethodSheetClose" class="sheet-close-btn" type="button" aria-label="Close">${dsIcon('X', 16)}</button>
      </div>
      <div id="bulkCollectMethodSheetList" class="bc-sheet-list" role="group" aria-label="Payment methods"></div>
    </aside>
    <div id="bulkCollectDateSheetBackdrop" class="mobile-action-sheet-backdrop" aria-hidden="true" hidden></div>
    <aside id="bulkCollectDateSheet" class="mobile-action-sheet bc-date-sheet" role="dialog" aria-modal="true" aria-labelledby="bulkCollectDateSheetTitle" aria-hidden="true" hidden>
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sheet-header">
        <h3 id="bulkCollectDateSheetTitle" class="sheet-title">Select Date</h3>
        <button id="bulkCollectDateSheetClose" class="sheet-close-btn" type="button" aria-label="Close">${dsIcon('X', 16)}</button>
      </div>
      <div class="bc-date-chips" role="group" aria-label="Quick date">
        <button type="button" class="qc-date-chip" data-bulk-date-chip="today">Today</button>
        <button type="button" class="qc-date-chip" data-bulk-date-chip="yesterday">Yesterday</button>
      </div>
      <div class="bc-cal-head">
        <button type="button" id="bulkCollectCalPrev" class="bc-cal-nav" aria-label="Previous month">‹</button>
        <strong id="bulkCollectCalTitle" class="bc-cal-title">December 2026</strong>
        <button type="button" id="bulkCollectCalNext" class="bc-cal-nav" aria-label="Next month">›</button>
      </div>
      <div class="bc-cal-week" aria-hidden="true"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>
      <div id="bulkCollectCalGrid" class="bc-cal-grid"></div>
    </aside>
  </dialog>

  <dialog id="bulkDuplicateDialog" class="modal bulk-duplicate-modal" aria-labelledby="bulkDuplicateTitle" aria-describedby="bulkDuplicateBody">
    <section class="bulk-duplicate-card">
      <div class="modal-heading bc-dup-heading">
        <h2 id="bulkDuplicateTitle">⚠ Already added</h2>
        <button id="closeBulkDuplicateModalBtn" class="close-button" type="button" aria-label="Close duplicate alert">${dsIcon('X', 16)}</button>
      </div>
      <div id="bulkDuplicateBody" class="bc-dup-body"></div>
      <div class="bc-dup-actions">
        <button id="bulkDuplicateCancelBtn" class="secondary-button" type="button">Cancel · Skip</button>
        <button id="bulkDuplicateConfirmBtn" class="danger-button bc-dup-confirm" type="button">Add again anyway</button>
      </div>
    </section>
  </dialog>`;
  while (wrap.firstElementChild) doc.body.appendChild(wrap.firstElementChild);
}

/** <option> list for PAYMENT_METHODS with `selected` marked (QC-10). */
export function methodOptionsHtml(selected) {
  const wanted = canonicalBulkMethod(selected);
  return displayBulkMethods(PAYMENT_METHODS).map(m => `<option value="${esc(m)}"${m === wanted ? ' selected' : ''}>${esc(m)}</option>`).join('');
}

/** Group PAYMENT_METHODS for the method sheet: Digital / Bank first (the
 *  methods that do NOT start with "Cash at "), then the Shop Cash counters
 *  (the ones that do). Derived from the array by the prefix rule, never
 *  hardcoded — so the sheet can never drift from the select it replaces. */
export function bulkMethodGroups(methods = PAYMENT_METHODS) {
  const list = displayBulkMethods(methods);
  return {
    digital: list.filter(m => !String(m).startsWith('Cash at ')),
    shop: list.filter(m => String(m).startsWith('Cash at '))
  };
}

/** The method sheet's option list: the two groups with headings, every
 *  method exactly once, the current default marked with an emerald ✓.
 *  Rendered from PAYMENT_METHODS at open time, so the sheet and the hidden
 *  select it writes through always agree. */
export function bulkMethodSheetHtml(methods = PAYMENT_METHODS, selected = 'Cash') {
  const { digital, shop } = bulkMethodGroups(methods);
  const wanted = canonicalBulkMethod(selected);
  const option = m => `<button type="button" class="bc-sheet-option${m === wanted ? ' is-selected' : ''}" data-bulk-method-option="${esc(m)}"><span class="bc-sheet-option-label">${esc(m)}</span><span class="bc-sheet-option-check" aria-hidden="true">✓</span></button>`;
  const group = (label, items) => items.length ? `<p class="bc-sheet-group">${esc(label)}</p>${items.map(option).join('')}` : '';
  return `${group('Digital / Bank', digital)}${group('Shop Cash counters', shop)}`;
}

/** "December 2026" for the calendar title. */
export function bulkCalendarTitle(year, month) {
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return '';
  return `${names[month - 1]} ${year}`;
}

/** The date sheet's month grid: one cell per calendar day of `month`
 *  (1–12), with leading blanks so the 1st lands under its weekday
 *  (Sunday first, matching the sheet's S M T W T F S header). A day is
 *  DISABLED when it is after `today` — the max=today guard, shown not
 *  just refused on save; `selected` is the date the batch already holds.
 *  Pure — the sheet only renders what this returns. */
export function bulkCalendarHtml(year, month, { today = getPakistanLocalDate(), selected = '' } = {}) {
  const y = year;
  const m = month;
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12 || y < 1970 || y > 2100) return '';
  const todayKey = validBulkDateKey(today) || getPakistanLocalDate();
  const selectedKey = validBulkDateKey(selected);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday
  const key = d => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="bc-cal-blank" aria-hidden="true"></span>');
  for (let d = 1; d <= daysInMonth; d++) {
    const k = key(d);
    const disabled = k > todayKey;
    const isToday = k === todayKey;
    const isSelected = k === selectedKey;
    cells.push(`<button type="button" class="bc-cal-day${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}" data-bulk-cal-day="${k}"${disabled ? ' disabled' : ''} aria-label="${k}"${isToday ? ' aria-current="date"' : ''}>${d}</button>`);
  }
  return cells.join('');
}

/** The 1-line batch-settings summary: `📅 11/13/2026 · 💵 Cash · 👤 Collector`.
 *  The date is the batch date (YYYY-MM-DD) shown M/D/YYYY; an empty note
 *  reads "Collector". Pure, so the collapsed bar and its tests agree. */
export function bulkSettingsSummaryText({ date = '', method = 'Cash', note = '' } = {}) {
  const who = cleanName(note) || 'Collector';
  return `📅 ${bulkShortDate(date)} · 💵 ${canonicalBulkMethod(method) || 'Cash'} · 👤 ${who}`;
}

/** A YYYY-MM-DD date key as M/D/YYYY (the shape the summary bar and the
 *  date button both show); an empty key reads "—", anything else passes
 *  through untouched. Pure — the single formatting rule for batch dates. */
export function bulkShortDate(date = '') {
  const d = cleanText(date);
  const key = validBulkDateKey(d);
  return key
    ? `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}/${key.slice(0, 4)}`
    : (d || '—');
}

/** Mohalla filter pills for the Bulk picker, from the same counts the
 *  Quick Collect picker uses (quickCollectMohallaPendingCounts): "All"
 *  first with the whole pool's count, then one pill per mohalla that
 *  actually has customers in the pool, in numbered order. A pill with
 *  nothing pending is never rendered — the pool, not a hardcoded list,
 *  decides which streets appear. `selected` is a mohalla key ('' = All).
 *  An empty pool renders no pills at all. */
export function bulkMohallaPillsHtml(counts, selected = '') {
  const safe = counts && typeof counts === 'object' ? counts : {};
  const rows = Array.isArray(safe.rows) ? safe.rows : [];
  const countOf = v => { const n = parseBulkAmount(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
  const totalCount = countOf(safeGet(safe, 'totalCount'));
  if (totalCount === 0 && !rows.some(r => countOf(safeGet(r, 'count')) > 0)) return '';
  const sel = cleanText(selected);
  const pill = (key, label, count, active) =>
    `<button type="button" class="quick-collect-filter-chip bc-mohalla-pill${active ? ' is-active' : ''}" data-bulk-mohalla="${esc(key)}" aria-pressed="${active ? 'true' : 'false'}">${esc(label)} <span class="qc-count-badge">${count}</span></button>`;
  const out = [pill('', 'All', totalCount, sel === '')];
  const seenKeys = new Set(['']);
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const count = countOf(safeGet(row, 'count'));
    if (count === 0) continue;
    // A tatweel/fullwidth respelling of a mohalla key is the same
    // pill, and a placeholder mohalla never renders as a street.
    const key = cleanText(safeGet(row, 'key'));
    if (!key || PLACEHOLDER_RE.test(key) || seenKeys.has(key)) continue;
    const label = canonicalMohalla(safeGet(row, 'mohalla'))?.label ?? cleanName(safeGet(row, 'mohalla'));
    if (!label) continue;
    seenKeys.add(key);
    out.push(pill(key, label, count, sel !== '' && sel === key));
  }
  return `<div class="bc-mohalla-pills" role="group" aria-label="Filter by mohalla">${out.join('')}</div>`;
}

/** The picker's second line: `Mohalla · Due PKR X` for a due row, the
 *  area plus the status words for no-bill / paid rows. The due figure
 *  lives HERE only — the old Due badge is gone, so the due is never
 *  printed twice on one row. */
export function bulkRowMetaHtml(c) {
  const area = cleanName(safeGet(c, 'area')) || 'Unassigned';
  const status = c?.status === 'due' ? `Due ${pkr(c.totalDues)}` : c?.status === 'no-bill' ? 'No bill set' : 'Paid';
  return `${esc(area)} · ${esc(status)}`;
}

/** One picker row: info + amount + Add on ONE line (Bulk Collect Modal
 *  Fix item 2). The per-row method select is gone by design: at phone
 *  widths it left no room for the amount and pushed Add below the fold.
 *  The method for a new line is the batch default (summary bar); a
 *  per-line method can still be picked on the review line before Save
 *  (QC-10, reviewItemHtml) — see the PR body. */
export function pickRowHtml(c, { amountValue = '' } = {}) {
  if (!c || typeof c !== 'object') return '';
  return `<div class="bc-row${c.inBatch ? ' is-in-batch' : ''}" role="listitem" data-bulk-row="${esc(c.id)}">
        <div class="bc-row-info">
          <span class="bc-row-name"><span class="bc-row-num">#${esc(Number.isFinite(Number(c.customerNumber)) && c.customerNumber !== null && c.customerNumber !== undefined && c.customerNumber !== '' ? c.customerNumber : '—')}</span> ${esc(cleanName(safeGet(c, 'name')))}</span>
          <span class="bc-row-meta">${bulkRowMetaHtml(c)}</span>
          ${c.inBatch ? '<span class="bc-row-badges"><span class="bc-badge bc-badge-added">In batch ✓</span></span>' : ''}
        </div>
        <div class="bc-row-entry">
          <input class="bc-amount" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                 value="${esc(amountValue)}" placeholder="${c.status === 'due' ? '0' : 'Enter amount'}"
                 data-bulk-amount="${esc(c.id)}" aria-label="Amount for ${esc(cleanName(safeGet(c, 'name')))} (PKR)">
          <button type="button" class="primary-button bc-row-add" data-bulk-add="${esc(c.id)}" aria-label="Add ${esc(cleanName(safeGet(c, 'name')))} to batch">+ Add</button>
        </div>
      </div>`;
}

/** The review line's meta: #number · method · note · duplicate flag (QC-10). */
export function reviewMetaHtml(e) {
  if (!e || typeof e !== 'object') return '';
  const num = Number.isFinite(Number(e.customerNumber)) && e.customerNumber !== null && e.customerNumber !== undefined && e.customerNumber !== '' ? e.customerNumber : '—';
  return `#${esc(num)} · ${esc(canonicalBulkMethod(e.method) || 'Cash')}${cleanName(safeGet(e, 'note')) ? ' · ' + esc(cleanName(safeGet(e, 'note'))) : ''}${flagOn(safeGet(e, 'confirmedDuplicate')) ? ' · <b class="bc-dup-flag">duplicate confirmed</b>' : ''}`;
}

/** One review line: name/meta + its own method select + amount + Remove (QC-10). */
export function reviewItemHtml(e) {
  if (!e || typeof e !== 'object') return '';
  return `
      <li class="bc-review-item" data-entry-id="${esc(e.id)}">
        <div class="bc-review-main"><strong class="bc-review-name">${esc(cleanName(safeGet(e, 'name')))}</strong>
          <span class="bc-review-meta">${reviewMetaHtml(e)}</span></div>
        <select class="bc-review-method" data-bulk-review-method="${esc(e.id)}" aria-label="Payment method for ${esc(cleanName(safeGet(e, 'name')))}">${methodOptionsHtml(canonicalBulkMethod(e.method) || 'Cash')}</select>
        <strong class="bc-review-amt">${esc(pkr(e.amount))}</strong>
        <button type="button" class="bc-remove-btn" data-bulk-remove="${esc(e.id)}" aria-label="Remove ${esc(cleanName(safeGet(e, 'name')))} from batch">Remove</button>
      </li>`;
}

export function setupBulkCollect({ win = window, doc = document, getController = () => win.quickCollectModalController, toast } = {}) {
  if (doc.getElementById('bulkCollectModal')) return win.bulkCollect;
  buildDialogs(doc);
  const $ = id => doc.getElementById(id);
  const modal = $('bulkCollectModal');
  const dupDialog = $('bulkDuplicateDialog');
  const card = modal.querySelector('.bulk-collect-card');
  const settingsToggle = $('bulkCollectSettingsToggle');
  const settingsText = $('bulkCollectSettingsText');
  const dateInput = $('bulkCollectDate');
  const methodSelect = $('bulkCollectMethod');
  const noteInput = $('bulkCollectNote');
  const searchInput = $('bulkCollectSearch');
  const pillsEl = $('bulkCollectMohallaPills');
  const pickList = $('bulkCollectPickList');
  const reviewBlock = $('bulkCollectReview');
  const reviewList = $('bulkCollectReviewList');
  const undoBtn = $('bulkCollectUndoBtn');
  const saveBtn = $('bulkCollectSaveBtn');
  const statusEl = $('bulkCollectStatus');
  // Bulk Collect 6 upgrades: the visible Date / Method controls are buttons;
  // the hidden date input / method select stay the single value stores.
  const dateBtn = $('bulkCollectDateBtn');
  const dateText = $('bulkCollectDateText');
  const methodBtn = $('bulkCollectMethodBtn');
  const methodText = $('bulkCollectMethodText');
  const methodSheet = $('bulkCollectMethodSheet');
  const methodSheetBackdrop = $('bulkCollectMethodSheetBackdrop');
  const methodSheetList = $('bulkCollectMethodSheetList');
  const dateSheet = $('bulkCollectDateSheet');
  const dateSheetBackdrop = $('bulkCollectDateSheetBackdrop');
  const calGrid = $('bulkCollectCalGrid');
  const calTitle = $('bulkCollectCalTitle');
  const calPrev = $('bulkCollectCalPrev');
  const calNext = $('bulkCollectCalNext');
  let calYear = null;
  let calMonth = null;

  methodSelect.innerHTML = PAYMENT_METHODS.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
  methodSelect.value = 'Cash';

  let batch = createBatch();
  let hashOnOpen = null;
  let resolveDup = null;
  const typed = new Map(); // customerId -> amount typed in its row (kept across re-renders)
  let batchMethod = 'Cash'; // batch Method select: the default for lines added afterwards (QC-10)
  let mohallaFilter = ''; // mohalla key ('') = All; a pill narrows the picker to one street
  const touchedEntries = new Set(); // entry ids whose method the operator picked: never follow the batch default

  // The page toast sits under the top-layer dialog, so messages are shown inside the dialog.
  const say = (msg, kind = 'info') => {
    statusEl.textContent = msg;
    statusEl.dataset.kind = kind;
    statusEl.hidden = !msg;
    if (typeof toast === 'function' && msg) toast(msg);
  };
  const state = () => getController()?.getState?.();

  function allModeCaption(st, total) {
    if (getPendingCollectionCustomers(st, '', 'all-dues').length) return `All pending customers are in the batch — showing everyone else (${total}).`;
    if (countCustomersWithoutFee(st) > 0) return `No pending dues — showing all customers (${total}). Enter the amount received.`;
    return `${esc(BULK_ALL_COLLECTED_TEXT)} — showing all customers (${total}). Enter the amount received.`;
  }

  function renderPicker() {
    const st = state();
    if (!st) { pickList.innerHTML = ''; pillsEl.innerHTML = ''; return; }
    const query = searchInput.value;
    // Counts come from the FULL pool the picker renders (no 60-row cap),
    // so a pill count never disagrees with the list its mohalla produces.
    const { rows: pool, mode } = searchCustomersForBatch(st, batch, query, { limit: 100000 });
    const counts = quickCollectMohallaPendingCounts(pool, sortMohallaNamesByNumberedOrder(DEFAULT_MOHALLAS), mohallaFilter);
    pillsEl.innerHTML = bulkMohallaPillsHtml(counts, mohallaFilter);
    const rows = mohallaFilter ? filterQuickCollectByMohalla(pool, mohallaFilter) : pool;
    const shown = rows.slice(0, 60);
    if (!rows.length) {
      const noFee = countCustomersWithoutFee(st);
      pickList.innerHTML = String(query).trim()
        ? `<div class="qc-empty-state" role="status"><span class="qc-empty-icon" aria-hidden="true">🔍</span><h4>No customer matches “${esc(query.trim())}”</h4><p>Search by name, mobile number, area or customer #.</p></div>`
        : mohallaFilter
          ? `<div class="qc-empty-state" role="status"><span class="qc-empty-icon" aria-hidden="true">📍</span><h4>No pending customers in ${esc(canonicalMohalla(mohallaFilter)?.label ?? mohallaFilter)}</h4><p>Tap All above to see every street.</p></div>`
          : batch.entries.length
            ? `<div class="qc-empty-state qc-all-collected" role="status"><span class="qc-empty-icon" aria-hidden="true">✅</span><h4>Sab customers batch mein add ho gaye</h4><p>Review the batch below and tap Save.</p></div>`
            : noFee ? renderQuickCollectNeedsSetupHtml(noFee, { showAll: false })
              : `<div class="qc-empty-state qc-all-collected" role="status"><span class="qc-empty-icon" aria-hidden="true">✅</span><h4>${esc(BULK_ALL_COLLECTED_TEXT)}</h4></div>`;
      return;
    }
    const head = mode === 'pending'
      ? `<p class="bc-list-caption">Pending customers (${rows.length}) · search to find anyone else</p>`
      : mode === 'all'
        ? `<p class="bc-list-caption">${allModeCaption(st, rows.length)}</p>`
        : `<p class="bc-list-caption">${rows.length} match${rows.length === 1 ? '' : 'es'}${rows.length > shown.length ? ` · showing ${shown.length}, keep typing` : ''}</p>`;
    pickList.innerHTML = head + shown.map(c => {
      const d = entryDefaults(st, batch, c.id);
      const value = typed.has(c.id) ? typed.get(c.id) : (d.amount > 0 ? String(d.amount) : '');
      return pickRowHtml(c, { amountValue: value });
    }).join('');
  }

  function renderReview() {
    const t = batchTotals(batch);
    $('bulkCollectTotal').textContent = pkr(t.total);
    $('bulkCollectCount').textContent = `${t.count} customer${t.count === 1 ? '' : 's'}`;
    // Empty batch: the whole "In this batch" block hides (placeholder
    // box AND the disabled Undo), so the pick list gets the height.
    // The sticky footer (total + Save) stays visible below it.
    if (!batch.entries.length) {
      reviewBlock.classList.add('bc-review--empty');
      reviewList.innerHTML = '';
    } else {
      reviewBlock.classList.remove('bc-review--empty');
      reviewList.innerHTML = batch.entries.slice().reverse().map(reviewItemHtml).join('');
    }
    undoBtn.disabled = !canUndo(batch);
    saveBtn.disabled = t.count === 0;
    saveBtn.textContent = t.count ? `Save ${t.count} payment${t.count === 1 ? '' : 's'} · ${pkr(t.total)}` : 'Save payments';
  }

  const renderAll = () => { renderPicker(); renderReview(); };

  // The collapsed 1-line batch summary (item 1): date · method · collector.
  // The three controls stay in the DOM behind the toggle, so all existing
  // wiring and tests keep working; only their row is hidden.
  function syncSettingsSummary() {
    settingsText.textContent = bulkSettingsSummaryText({ date: dateInput.value || batch.date, method: methodSelect.value || 'Cash', note: noteInput.value });
  }
  // Bulk Collect 6 upgrades: the visible Date / Method buttons mirror the
  // hidden value stores, so the button text can never disagree with the
  // value the save path reads.
  function syncMethodButton() { if (methodText) methodText.textContent = methodSelect.value || 'Cash'; }
  function syncDateButton() { if (dateText) dateText.textContent = bulkShortDate(dateInput.value || batch.date); }
  // The two light bottom sheets (method + date) mirror the profile sheet's
  // open/close wiring (app.js): hidden + aria-hidden off, then .is-open
  // on the next frame so the sheet slides up; backdrop + SVG X close + Esc + a
  // >75px swipe down all close it.
  function showSheet(sheet, backdrop) {
    if (!sheet || !backdrop) return;
    sheet.hidden = false;
    backdrop.hidden = false;
    sheet.setAttribute('aria-hidden', 'false');
    backdrop.setAttribute('aria-hidden', 'false');
    const slideUp = () => { sheet.classList.add('is-open'); backdrop.classList.add('is-open'); };
    if (typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(slideUp); else slideUp();
    const focusable = sheet.querySelector('button:not([hidden])');
    if (focusable) focusable.focus();
  }
  function hideSheet(sheet, backdrop) {
    if (!sheet || !backdrop) return;
    sheet.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    sheet.hidden = true;
    backdrop.hidden = true;
    sheet.setAttribute('aria-hidden', 'true');
    backdrop.setAttribute('aria-hidden', 'true');
  }
  const anySheetOpen = () => (methodSheet && !methodSheet.hidden) || (dateSheet && !dateSheet.hidden);
  function closeOpenSheets() {
    hideSheet(methodSheet, methodSheetBackdrop);
    hideSheet(dateSheet, dateSheetBackdrop);
  }
  function wireSheetClose(sheet, backdrop, onClose) {
    if (!sheet || !backdrop) return;
    backdrop.addEventListener('click', onClose);
    const closeBtn = sheet.querySelector('.sheet-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', onClose);
    let swipeStartY = null;
    sheet.addEventListener('touchstart', (event) => { swipeStartY = event.changedTouches?.[0]?.clientY ?? null; }, { passive: true });
    sheet.addEventListener('touchmove', (event) => {
      if (swipeStartY === null) return;
      const y = event.changedTouches?.[0]?.clientY;
      if (typeof y === 'number' && y - swipeStartY > 75) { swipeStartY = null; onClose(); }
    }, { passive: true });
  }
  settingsToggle.addEventListener('click', () => {
    const open = card.classList.toggle('bc-settings-open');
    settingsToggle.setAttribute('aria-expanded', String(open));
    if (open) dateBtn?.focus({ preventScroll: true });
  });
  noteInput.addEventListener('input', syncSettingsSummary);
  syncSettingsSummary();
  syncMethodButton();
  syncDateButton();

  // Mohalla pills (item 4): tap a street to narrow the picker; tapping
  // the active pill (or All) clears the filter.
  pillsEl.addEventListener('click', e => {
    const pill = e.target.closest('[data-bulk-mohalla]');
    if (!pill) return;
    const key = pill.getAttribute('data-bulk-mohalla') || '';
    mohallaFilter = (key && key !== mohallaFilter) ? key : '';
    renderAll();
  });

  function showDuplicate(fields, duplicate) {
    const amount = duplicate.kind === 'batch' ? duplicate.entry.amount : duplicate.payment.amount;
    const where = duplicate.kind === 'batch'
      ? `is already in this batch for <b>${esc(batch.date)}</b>.`
      : `already has a payment recorded on <b>${esc(batch.date)}</b> (${esc(duplicate.payment.method || 'Cash')}, bill ${esc(duplicate.month)}).`;
    $('bulkDuplicateBody').innerHTML = `
      <p>This customer ${where}</p>
      <dl class="bc-dup-grid">
        <dt>Name</dt><dd id="bulkDuplicateName">${esc(fields.name)}</dd>
        <dt>Mobile</dt><dd id="bulkDuplicateMobile">${esc(fields.phone || 'Not saved')}</dd>
        <dt>Area</dt><dd id="bulkDuplicateArea">${esc(fields.area || 'Unassigned')}</dd>
        <dt>Amount</dt><dd id="bulkDuplicateAmount">${esc(pkr(amount))}</dd>
      </dl>
      <p class="bc-dup-warn">Adding again records a second payment. Only confirm if this really is a separate payment.</p>`;
    return new Promise(resolve => {
      resolveDup = resolve;
      try { dupDialog.showModal(); } catch { dupDialog.setAttribute('open', ''); }
      $('bulkDuplicateCancelBtn').focus();
    });
  }
  const closeDup = result => {
    if (dupDialog.open) dupDialog.close(); else dupDialog.removeAttribute('open');
    const r = resolveDup; resolveDup = null; r?.(result);
  };
  $('closeBulkDuplicateModalBtn')?.addEventListener('click', () => closeDup(false));
  $('bulkDuplicateCancelBtn').addEventListener('click', () => closeDup(false));
  $('bulkDuplicateConfirmBtn').addEventListener('click', () => closeDup(true));
  dupDialog.addEventListener('cancel', e => { e.preventDefault(); closeDup(false); });

  const amountBox = id => pickList.querySelector(`[data-bulk-amount="${CSS.escape(id)}"]`);

  function nextCustomer() {
    searchInput.value = '';
    renderAll();
    searchInput.focus({ preventScroll: true });
  }

  let addingCustomer = false;
  async function addCustomer(id) {
    // A double tap (or Enter + tap) while the duplicate popup is open
    // must not queue a second add for the same line.
    if (addingCustomer) return;
    addingCustomer = true;
    try { await addCustomerOnce(id); } finally { addingCustomer = false; }
  }
  async function addCustomerOnce(id) {
    const st = state();
    if (!st) return;
    const box = amountBox(id);
    // No per-row method any more (compact row, item 2): the line takes
    // the batch default; the operator can still pick per line on the
    // review line before Save (QC-10).
    const fields = { ...entryDefaults(st, batch, id), amount: box?.value ?? '', method: lineMethod(null, methodSelect.value || 'Cash'), note: noteInput.value };
    let res;
    try {
      res = addEntry(batch, st, fields);
      if (!res.added && res.duplicate) {
        const duplicateProceed = await showDuplicate(fields, res.duplicate);
        try {
          recordDuplicateGuardDecision({
            amount: res.duplicate.kind === 'batch' ? res.duplicate.entry.amount : res.duplicate.payment.amount,
            method: res.duplicate.kind === 'batch' ? fields.method : (res.duplicate.payment.method || 'Cash'),
            date: batch.date,
            kind: 'sameday',
          }, duplicateProceed);
        } catch { /* aggregate ginti flow nahi rokti */ }
        if (!duplicateProceed) { say('Skipped — already added.'); box?.focus(); return; }
        res = addEntry(batch, st, fields, { allowDuplicate: true });
      }
    } catch (err) {
      say(err.message, 'error');
      box?.focus();
      box?.select?.();
      return;
    }
    batch = res.batch;
    typed.delete(id);
    say(`✓ ${res.added.name} · ${pkr(res.added.amount)} added · batch ${pkr(batchTotals(batch).total)}`, 'success');
    nextCustomer();
  }

  // Search: live as you type; Enter jumps to the first result's amount; Esc clears.
  searchInput.addEventListener('input', renderPicker);
  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = pickList.querySelector('[data-bulk-amount]');
      if (first) { first.focus(); first.select?.(); }
    } else if (e.key === 'Escape' && searchInput.value) {
      e.preventDefault();
      e.stopPropagation();
      nextCustomer();
    } else if (e.key === 'ArrowDown') {
      const first = pickList.querySelector('[data-bulk-amount]');
      if (first) { e.preventDefault(); first.focus(); first.select?.(); }
    }
  });
  pickList.addEventListener('input', e => {
    const box = e.target.closest('[data-bulk-amount]');
    if (box) typed.set(box.getAttribute('data-bulk-amount'), box.value);
  });
  pickList.addEventListener('keydown', e => {
    const box = e.target.closest('[data-bulk-amount]');
    if (!box) return;
    if (e.key === 'Enter') { e.preventDefault(); addCustomer(box.getAttribute('data-bulk-amount')); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const boxes = [...pickList.querySelectorAll('[data-bulk-amount]')];
      const i = boxes.indexOf(box) + (e.key === 'ArrowDown' ? 1 : -1);
      e.preventDefault();
      if (i < 0) searchInput.focus(); else if (boxes[i]) { boxes[i].focus(); boxes[i].select?.(); }
    } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); nextCustomer(); }
  });
  pickList.addEventListener('click', e => {
    const add = e.target.closest('[data-bulk-add]');
    if (add) { addCustomer(add.getAttribute('data-bulk-add')); return; }
    const row = e.target.closest('[data-bulk-row]');
    if (row && !e.target.closest('input, select')) { const box = row.querySelector('[data-bulk-amount]'); box?.focus(); box?.select?.(); }
  });
  // Per-line method on a review line (QC-10): update the entry in place and mark it
  // touched, so a later batch-default change leaves it alone. The meta line is
  // refreshed without re-rendering, so the select keeps focus.
  reviewList.addEventListener('change', e => {
    const sel = e.target.closest('[data-bulk-review-method]');
    if (!sel) return;
    const entryId = sel.getAttribute('data-bulk-review-method');
    const entry = batch.entries.find(x => x.id === entryId);
    if (!entry || !PAYMENT_METHODS.includes(sel.value)) return;
    batch = { ...batch, entries: batch.entries.map(x => (x.id === entryId ? { ...x, method: sel.value } : x)) };
    touchedEntries.add(entryId);
    const item = reviewList.querySelector(`[data-entry-id="${CSS.escape(entryId)}"]`);
    const meta = item?.querySelector('.bc-review-meta');
    if (meta) meta.innerHTML = reviewMetaHtml({ ...entry, method: sel.value });
  });
  reviewList.addEventListener('click', e => {
    const btn = e.target.closest('[data-bulk-remove]');
    if (!btn) return;
    batch = removeEntry(batch, btn.getAttribute('data-bulk-remove'));
    renderAll();
    say('Removed from batch — Undo to bring it back.');
  });
  undoBtn.addEventListener('click', () => { batch = undoLast(batch); renderAll(); });
  // Batch default (QC-10): changing the batch Method follows only the lines the
  // operator has not picked individually.
  methodSelect.addEventListener('change', () => {
    batchMethod = methodSelect.value || 'Cash';
    batch = applyBatchMethod(batch, batchMethod, touchedEntries);
    syncSettingsSummary();
    renderAll();
  });
  methodSelect.addEventListener('change', syncMethodButton);
  dateInput.addEventListener('change', () => {
    batch = { ...batch, date: dateInput.value || getPakistanLocalDate() };
    syncSettingsSummary();
    renderAll();
  });
  dateInput.addEventListener('change', syncDateButton);

  // Bulk Collect 6 upgrades: the light method sheet. The sheet renders from
  // PAYMENT_METHODS at open time; a tap writes through the hidden select's
  // change listener, so batchMethod / applyBatchMethod / the summary bar /
  // addCustomer all keep working untouched. Batch default ONLY — the
  // per-line review selects stay native (own item if wanted).
  methodBtn?.addEventListener('click', () => {
    if (!methodSheetList) return;
    methodSheetList.innerHTML = bulkMethodSheetHtml(PAYMENT_METHODS, methodSelect.value || 'Cash');
    showSheet(methodSheet, methodSheetBackdrop);
  });
  methodSheetList?.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-bulk-method-option]');
    if (!opt) return;
    methodSelect.value = opt.getAttribute('data-bulk-method-option');
    methodSelect.dispatchEvent(new Event('change', { bubbles: true }));
    hideSheet(methodSheet, methodSheetBackdrop);
    methodBtn?.focus();
  });
  wireSheetClose(methodSheet, methodSheetBackdrop, () => { hideSheet(methodSheet, methodSheetBackdrop); methodBtn?.focus(); });

  // Bulk Collect 6 upgrades: the light date sheet — Today / Yesterday chips
  // on top (the QC chip helpers, PKT via getPakistanLocalDate) + a month
  // grid below. A tap writes YYYY-MM-DD through the hidden date input's
  // change listener, so batch.date / the summary / the save path keep
  // working untouched. Future days are DISABLED in the grid (the
  // max=today guard, shown not just refused on save).
  function syncDateSheetChips() {
    if (!dateSheet) return;
    const active = paymentDateChipForDate(dateInput.value, getPakistanLocalDate());
    dateSheet.querySelectorAll('[data-bulk-date-chip]').forEach(chip => {
      chip.classList.toggle('is-active', chip.getAttribute('data-bulk-date-chip') === active);
    });
  }
  function renderCal() {
    if (!calGrid || !calTitle) return;
    const today = getPakistanLocalDate();
    calTitle.textContent = bulkCalendarTitle(calYear, calMonth);
    calGrid.innerHTML = bulkCalendarHtml(calYear, calMonth, { today, selected: dateInput.value });
    // Next month is capped at the current month — every day past today is
    // disabled anyway, so a future month would only show dead days.
    const [ty, tm] = today.split('-').map(Number);
    if (calNext) calNext.disabled = calYear === ty && calMonth === tm;
    syncDateSheetChips();
  }
  function pickBulkDate(value) {
    if (!value) return;
    dateInput.value = value;
    dateInput.dispatchEvent(new Event('change', { bubbles: true }));
    hideSheet(dateSheet, dateSheetBackdrop);
    dateBtn?.focus();
  }
  function openDateSheet() {
    const key = /^\d{4}-\d{2}-\d{2}$/.test(dateInput.value || '') ? dateInput.value : getPakistanLocalDate();
    [calYear, calMonth] = key.split('-').map(Number);
    renderCal();
    showSheet(dateSheet, dateSheetBackdrop);
  }
  dateBtn?.addEventListener('click', openDateSheet);
  dateSheet?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-bulk-date-chip]');
    if (!chip) return;
    const value = computePaymentDateChip(chip.getAttribute('data-bulk-date-chip'), getPakistanLocalDate(), dateInput.value);
    if (value) pickBulkDate(value);
  });
  calPrev?.addEventListener('click', () => {
    calMonth -= 1;
    if (calMonth < 1) { calMonth = 12; calYear -= 1; }
    renderCal();
  });
  calNext?.addEventListener('click', () => {
    if (calNext.disabled) return;
    calMonth += 1;
    if (calMonth > 12) { calMonth = 1; calYear += 1; }
    renderCal();
  });
  calGrid?.addEventListener('click', (e) => {
    const day = e.target.closest('[data-bulk-cal-day]');
    if (!day || day.disabled) return;
    pickBulkDate(day.getAttribute('data-bulk-cal-day'));
  });
  wireSheetClose(dateSheet, dateSheetBackdrop, () => { hideSheet(dateSheet, dateSheetBackdrop); dateBtn?.focus(); });

  let savingBatch = false;
  saveBtn.addEventListener('click', async () => {
    // One Save tap records the batch once; a second tap while saving
    // (or after a slow commit) must not record it again.
    if (savingBatch) return;
    savingBatch = true;
    saveBtn.disabled = true;
    try {
      // Band-mahina backdated guard: batch tareekh band hadd par ya
      // pehle ho to poora batch save honay se pehle ek warning.
      if (!(await confirmNotBackdated({ entryKind: 'payment', entryDate: batch.date }, state()))) return;
      saveBatchOnce();
    } finally { savingBatch = false; renderReview(); }
  });
  function saveBatchOnce() {
    const controller = getController();
    const st = state();
    if (!controller?.commitState || !st) { say('Payments are not ready yet — reload the app.', 'error'); return; }
    try {
      const totals = batchTotals(batch);
      const { nextState, receipts } = commitBatch(st, batch);
      controller.commitState(nextState);
      batch = createBatch(batch.date);
      typed.clear();
      touchedEntries.clear();
      searchInput.value = '';
      renderAll();
      say(`✓ ${receipts.length} payment${receipts.length === 1 ? '' : 's'} saved · ${pkr(totals.total)}`, 'success');
    } catch (err) {
      say(err instanceof Error ? err.message : String(err ?? 'Save failed.'), 'error');
    }
  }

  function open() {
    const today = getPakistanLocalDate();
    if (!batch.entries.length) batch = createBatch(today);
    dateInput.max = today;
    dateInput.value = batch.date;
    // Bulk Collect 6 upgrades (D2(a)): every open starts with the settings
    // collapsed — the reset the base never had, so opening the settings
    // once kept every later open expanded for the whole session.
    card.classList.remove('bc-settings-open');
    settingsToggle.setAttribute('aria-expanded', 'false');
    syncMethodButton();
    syncDateButton();
    syncSettingsSummary();
    say('');
    const qc = getController();
    if (qc?.isOpen?.()) qc.close();
    searchInput.value = '';
    renderAll();
    if (!isBulkCollectHash(win.location.hash)) {
      // One history entry per sheet: Back closes Bulk and returns to where it was opened
      // (usually Quick Collect at #/collect, which re-opens) — the batch is kept in memory.
      hashOnOpen = win.location.hash || '#/home';
      win.history.pushState({ bulkCollect: true, bulkFrom: hashOnOpen }, '', BULK_COLLECT_HASH);
    } else {
      if (win.location.hash !== BULK_COLLECT_HASH) win.history.replaceState({ ...(win.history.state || {}), bulkCollect: true }, '', BULK_COLLECT_HASH);
      if (hashOnOpen === null) hashOnOpen = '#/home';
    }
    try { if (!modal.open) modal.showModal(); } catch { modal.setAttribute('open', ''); }
    win.setTimeout(() => searchInput.focus({ preventScroll: true }), 50);
  }

  function close() {
    if (modal.open) modal.close(); else modal.removeAttribute('open');
  }
  // Esc inside the search/amount boxes clears the search; it only closes the dialog when the search is empty.
  // Bulk Collect 6 upgrades: Esc dismisses the TOP layer first — with a
  // method/date sheet open it closes the sheet and leaves the modal (and
  // the search) alone. (No separate document keydown handler: the dialog's
  // own cancel event is the Esc path, and a keydown handler would race it
  // and close the modal behind the sheet.)
  modal.addEventListener('cancel', e => {
    if (anySheetOpen()) { e.preventDefault(); closeOpenSheets(); return; }
    if (searchInput.value) { e.preventDefault(); nextCustomer(); }
  });
  modal.addEventListener('close', () => {
    // Closed with × / Esc while still on its own route: step back (Back already moved off it).
    if (isBulkCollectHash(win.location.hash)) {
      const from = win.history.state?.bulkCollect ? win.history.state.bulkFrom : null;
      if (from) {
        // × / Esc closes Bulk and the Quick Collect sheet under it (phone Back steps one sheet at a time).
        if (/^#\/?(collect|quick-collect)\/?$/i.test(from)) win.screenRouter?.collect?.skipNextOpen?.();
        win.history.back();
      }
      else win.history.replaceState({ ...(win.history.state || {}), bulkCollect: false }, '', '#/home');
    }
    hashOnOpen = null;
    getController()?.refresh?.();
  });
  $('closeBulkCollectBtn').addEventListener('click', close);

  // Entry point inside Quick Collect's picker step. QC Cash Modal
  // Overhaul: Bulk Collect + Tag New Customers share one 2-column
  // compact card row (.qc-top-actions) at the top of the picker, so
  // the queue starts without scrolling past two stacked full-width
  // buttons. The row is found or created by class (no new element
  // id); Bulk prepends, Tag appends, so the order is Bulk then Tag
  // whichever module initialises first. The money emoji becomes the
  // HandCoins ds-icon; the label and small print are unchanged.
  const pick = doc.getElementById('quickCollectStepPick');
  if (pick && !doc.getElementById('openBulkCollectBtn')) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.id = 'openBulkCollectBtn';
    btn.className = 'bc-open-btn';
    btn.innerHTML = `<span aria-hidden="true">${dsIcon('HandCoins', 18)}</span> Bulk Collect Cash`;
    btn.addEventListener('click', open);
    let row = pick.querySelector('.qc-top-actions');
    if (!row) {
      row = doc.createElement('div');
      row.className = 'qc-top-actions';
      pick.insertBefore(row, pick.firstElementChild);
    }
    row.insertBefore(btn, row.firstElementChild);
  }

  const onHash = () => { if (isBulkCollectHash(win.location.hash) && !modal.open) open(); };
  win.addEventListener('hashchange', onHash);
  win.addEventListener('popstate', () => {
    if (isBulkCollectHash(win.location.hash)) { if (!modal.open) open(); }
    else if (modal.open) { hashOnOpen = null; close(); }
  });

  const api = { open, close, isOpen: () => modal.open, refresh: () => { if (modal.open) renderAll(); }, get batch() { return batch; } };
  win.bulkCollect = api;
  // Deep link: #/bulk-collect (wait for the app to finish its own startup).
  if (isBulkCollectHash(win.location.hash)) win.setTimeout(onHash, 0);
  return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
  setupBulkCollect();
}
