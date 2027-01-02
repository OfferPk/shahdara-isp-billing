/**
 * payment-method-reassign.js — SISP-156: 1-Click Payment Method / Shop
 * Correction Without Void (وصولی چینل کی فوری درستگی).
 *
 * Problem: a receipt is often recorded on the wrong channel — the
 * customer paid cash at a shop counter but it was logged as direct cash,
 * or a wallet transfer was logged under the wrong shop. Voiding and
 * re-recording changes the receipt number and pollutes the audit trail;
 * the plain correction form could change the method, but with no guard
 * it could also move a receipt whose cash was ALREADY handed over from
 * the shop (silently corrupting the settlement record's allocations)
 * and it dropped the settlement / cleared-Waada stamps on the way.
 *
 * This module adds the guarded 1-click path on top of the ONE existing
 * editor, core.js correctPayment:
 *
 *   - reassignPaymentMethod() gathers the payment's current fields
 *     verbatim (amount, date, discount, kind, prepay terms, stamps are
 *     all correctPayment's own carry-overs) and asks correctPayment to
 *     change ONLY the channel, with strictDigitalReference on — so a
 *     move onto a digital channel faces exactly the Transaction-ID rule
 *     a fresh recording faces.
 *   - LOCKS (paymentChannelLock): a voided payment is frozen history;
 *     a payment with any shop-settled amount (> 0, even partial — the
 *     FIFO settlement can cover a receipt halfway) has physically
 *     handed its cash over through the old channel, so its channel is
 *     locked until the handover is reversed. core.js correctPayment
 *     enforces the same lock for every caller. No other lock exists in
 *     the data: partner settlements are derived snapshots that never
 *     stamp payments, and Roznamcha closed days are frozen DAY
 *     snapshots by design (a correction never rewrote them, for any
 *     field — that is a display freeze, not a payment lock).
 *   - TID rules: moving TO a digital channel uses the operator-entered
 *     TID, else keeps the TID already on the record (digital → digital),
 *     else needs an override reason (strict validation refuses
 *     otherwise). Moving AWAY from digital KEEPS the old TID on the
 *     record as history — it documents how the money originally
 *     arrived; wallet reconciliation keys off the method, so a kept
 *     TID on a cash receipt counts nowhere it should not.
 *   - paidBy: shop attribution derives from method OR paidBy
 *     (resolveShopCollector). When the payer text ITSELF names a shop
 *     (legacy "Cash" + paidBy "Hassan" records) and the destination
 *     channel is a different channel, the payer text was channel data,
 *     not a person — it is cleared so the move actually takes effect,
 *     and the audit entry on the payment is flagged paidByCleared.
 *     A payer text that names no shop is never touched.
 *   - AUDIT: correctPayment stamps payment.methodCorrections
 *     ([{ fromMethod, toMethod, correctedAt }]) whenever the method
 *     changes; the entries ride the payment through backups like every
 *     other stamp. The receipt reprint shows the new method because
 *     receipts derive from the record.
 *
 * Every aggregate (shop trays via buildShopSummaries, the Roznamcha
 * drawer via collectDirectCashPayments, wallet reconciliation) derives
 * from payment.method, so the single record edit moves the money
 * everywhere at once — no aggregate is hand-adjusted here.
 *
 * Imported ONLY by app.js (dist stays at the 25-file budget). Tests use
 * synthetic data only.
 */
import { PAYMENT_METHODS, correctPayment, findDuplicatePaymentReference, formatPKR, isDigitalPaymentMethod } from './core.js';
import { resolveShopCollector } from './shop-settlement.js';
import { t } from './nav-language.js';

// Strict rupees: a number, or a digit string (Urdu/Arabic-Indic/fullwidth
// digits and grouping commas read the same). Boolean/hex/exponent/array/
// object amounts are damaged data, never money.
function strictAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/[\u0a66-\u0a6f]/g, (d) => String(d.charCodeAt(0) - 0x0a66))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[\u0ae6-\u0aef]/g, (d) => String(d.charCodeAt(0) - 0x0ae6))
    .replace(/\u066b/g, '.')
    .replace(/[,\u066c]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function cleanText(value) {
  return typeof value === 'string'
    ? value
      .replace(/[\u0640\u00ad\u061c\u180e\ufe00-\ufe0f]/g, '')
      .replace(/[\r\n\u2028\u2029\u202a-\u202e\u2066-\u2069\u200b-\u200f\ufeff]+/g, ' ')
      .replace(/\s+/g, ' ').trim()
    : '';
}

const PLACEHOLDER_TEXT = new Set(['null', 'undefined', 'none', 'n/a', 'na', '-', '--', '.', '?', 'unknown', 'missing']);
function isPlaceholderText(value) {
  return PLACEHOLDER_TEXT.has(cleanText(value).toLowerCase());
}

// Local digit spellings of an id/month/date read as the same value.
function foldDigits(value) {
  return cleanText(value)
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/[\u0a66-\u0a6f]/g, (d) => String(d.charCodeAt(0) - 0x0a66))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[\u0ae6-\u0aef]/g, (d) => String(d.charCodeAt(0) - 0x0ae6));
}

function isVoidedMark(value) {
  // Every spelling a backup or import can carry for the same frozen
  // state locks the same way; 'false'/'0' stay unvoided.
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', 'y', '1', 'void', 'voided'].includes(cleanText(value).toLowerCase()));
}

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Shop-settled amount on a payment, mirroring shop-settlement.js
 * settledAmountOf (the same mirror payment-void-audit.js keeps).
 */
export function paymentShopSettledAmount(payment) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return 0;
  // Each field read alone: one throwing getter must not hide cash
  // that was already handed over through the shop.
  let explicit = null; let amount = null; let settled = false;
  try { explicit = strictAmount(payment.shopSettledAmount); } catch { /* damaged alone */ }
  try { amount = strictAmount(payment.amount); } catch { /* damaged alone */ }
  try { settled = payment.shopSettled === true; } catch { /* damaged alone */ }
  if (explicit !== null && explicit > 0) {
    // Cap at the receipt amount only when that amount is itself readable;
    // a damaged/zero amount must not hide cash already handed over.
    return amount !== null && amount > 0 ? Math.min(explicit, amount) : explicit;
  }
  if (settled) return amount !== null && amount > 0 ? amount : 0;
  return 0;
}

/**
 * Why a payment's channel cannot change, or null when it can.
 * @returns {null | { reason:'voided' } | { reason:'shop-settled', settledAmount:number }}
 */
export function paymentChannelLock(payment) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return { reason: 'voided' };
  try {
    if (isVoidedMark(payment.voided)) return { reason: 'voided' };
  } catch { return { reason: 'voided' }; }
  const settledAmount = paymentShopSettledAmount(payment);
  if (settledAmount > 0) return { reason: 'shop-settled', settledAmount };
  // The handed-over flag alone locks even when the amount is damaged.
  try {
    if (payment.shopSettled === true) return { reason: 'shop-settled', settledAmount: 0 };
  } catch { /* fall through */ }
  return null;
}

/** Owner-facing lock explanation (i18n), for rows and dialogs. */
export function channelLockText(lock) {
  if (!lock || typeof lock !== 'object') return '';
  try {
    if (lock.reason === 'shop-settled') return t('reassign_lock_settled');
    if (lock.reason === 'voided') return t('reassign_lock_voided');
  } catch { /* a damaged lock explains nothing rather than throwing */ }
  return '';
}

function findPayment(state, customerId, month, paymentId) {
  const cid = foldDigits(customerId); const mon = foldDigits(month); const pid = foldDigits(paymentId);
  // A legacy numeric id is the same customer/payment as its typed
  // spelling; the record's own id is what correctPayment receives.
  const same = (a, b) => b !== '' && ((typeof a === 'string' && foldDigits(a) === b)
    || (typeof a === 'number' && Number.isFinite(a) && String(a) === b));
  const customer = (state && Array.isArray(state.customers) ? state.customers : [])
    .find((c) => c && typeof c === 'object' && same(c.id, cid));
  if (!customer) throw new Error('Customer not found.');
  const bill = (Array.isArray(customer.bills) ? customer.bills : [])
    .find((b) => b && typeof b === 'object' && same(b.month, mon));
  const payment = (Array.isArray(bill?.payments) ? bill.payments : [])
    .find((p) => p && typeof p === 'object' && same(p.id, pid));
  if (!payment) throw new Error('Payment not found.');
  return { customer, bill, payment };
}

// A method typed with different case/spacing is the same channel, not a
// new one: resolve to the canonical PAYMENT_METHODS spelling or null.
function canonicalMethod(value) {
  // Separator, fullwidth and trailing-punctuation spellings name the
  // same channel: 'cash-at-hassan-shop' is Cash at Hassan shop.
  const fold = (v) => cleanText(v).normalize('NFKC')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/[.,;:!?]+$/, '').trim();
  const key = fold(value);
  if (!key) return null;
  return PAYMENT_METHODS.find((m) => fold(m) === key) ?? null;
}

/**
 * Reassign one payment's channel. Pure: returns the next state; the
 * input state is never mutated. Only the method (plus the channel-bound
 * fields the new method requires: TID / override reason, and a
 * shop-naming paidBy when it was channel data) changes — every other
 * field is carried by correctPayment verbatim.
 *
 * @param {object} state ledger state
 * @param {string} customerId
 * @param {string} month bill month (YYYY-MM)
 * @param {string} paymentId
 * @param {{ method:string, transactionId?:string, referenceOverrideReason?:string }} change
 * @param {Date} [referenceDate]
 * @returns {object} next state
 */
export function reassignPaymentMethod(state, customerId, month, paymentId, change = {}, referenceDate = new Date()) {
  const safeChange = change && typeof change === 'object' && !Array.isArray(change) ? change : {};
  const { customer, bill, payment } = findPayment(state, customerId, month, paymentId);
  // correctPayment finds by exact id, so hand it the record's own ids.
  const exactCustomerId = customer.id; const exactMonth = bill.month; const exactPaymentId = payment.id;
  const lock = paymentChannelLock(payment);
  if (lock?.reason === 'voided') throw new Error('Cannot change the channel of a voided payment. Voided receipts are kept as history.');
  if (lock?.reason === 'shop-settled') throw new Error('This receipt was already handed over from the shop, so its channel cannot be changed. Reverse the shop handover first.');

  const method = canonicalMethod(safeChange.method);
  if (!method) throw new Error('Choose a valid payment method.');
  if (method === (canonicalMethod(payment.method) ?? payment.method)) throw new Error('This payment is already recorded on that channel.');

  // TID: an operator-entered TID wins; otherwise the record keeps the
  // TID it already carries (digital → digital keeps its reference;
  // digital → cash keeps it as arrival history — see module header).
  // A numeric TID on the record is still its reference; a placeholder
  // ('n/a', '-') is no TID and no override reason at all, so the
  // strict digital rule judges the move exactly as a fresh recording.
  const tidText = (v) => {
    const text = typeof v === 'number' && Number.isFinite(v) ? String(v) : cleanText(v);
    return isPlaceholderText(text) ? '' : text;
  };
  const enteredTid = tidText(safeChange.transactionId);
  const existingTid = tidText(payment.transactionId) || tidText(payment.reference);
  const tid = enteredTid || existingTid;
  const enteredOverride = tidText(safeChange.referenceOverrideReason);
  const existingOverride = tidText(payment.referenceOverrideReason);
  const overrideReason = enteredOverride || existingOverride;

  // paidBy: preserved, except when the payer text itself shop-resolves
  // to a channel other than the destination (it was channel data).
  const paidByText = typeof payment.paidBy === 'string' ? payment.paidBy : '';
  const paidByShop = resolveShopCollector('', paidByText);
  const destinationShop = resolveShopCollector(method, '');
  const clearPaidBy = paidByShop !== null && paidByShop !== destinationShop;

  const fields = {
    date: payment.date,
    amount: payment.amount,
    method,
    discount: payment.discount ?? 0,
    discountReason: payment.discountReason ?? '',
    // correctPayment's carry-over list has no note entry, so the note is
    // passed explicitly — a channel change must never eat the note.
    ...(payment.note !== undefined ? { note: payment.note } : {}),
    ...(clearPaidBy ? { paidBy: '' } : (payment.paidBy !== undefined ? { paidBy: paidByText } : {})),
    ...(tid ? { transactionId: tid } : {}),
    ...(overrideReason ? { referenceOverrideReason: overrideReason } : {})
  };
  const next = correctPayment(state, exactCustomerId, exactMonth, exactPaymentId, fields, referenceDate, { strictDigitalReference: true });

  if (!clearPaidBy) return next;
  // Flag the audit entry correctPayment just appended, so the paidBy
  // clearing is as visible as the channel change itself.
  return {
    ...next,
    customers: next.customers.map((c) => c.id !== exactCustomerId ? c : {
      ...c,
      bills: c.bills.map((b) => b.month !== exactMonth ? b : {
        ...b,
        payments: b.payments.map((p) => {
          if (p.id !== exactPaymentId || !Array.isArray(p.methodCorrections) || p.methodCorrections.length === 0) return p;
          const entries = [...p.methodCorrections];
          entries[entries.length - 1] = { ...entries[entries.length - 1], paidByCleared: true };
          return { ...p, methodCorrections: entries };
        })
      })
    })
  };
}

/**
 * Row action for a payment: the 🔀 Channel button when the channel can
 * change, the lock note when it cannot, and nothing for voided rows
 * (both surfaces already render voided payments as frozen history).
 */
export function channelActionMarkup(payment, { customerId, month } = {}) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return '';
  try {
    if (isVoidedMark(payment.voided)) return '';
  } catch { return ''; }
  const lock = paymentChannelLock(payment);
  if (lock) {
    return `<span class="channel-lock-note" title="${escapeHtml(channelLockText(lock))}">🔒 ${escapeHtml(t('reassign_locked_short'))}</span>`;
  }
  // A damaged id/customer/month must never render as [object Object]
  // into a data attribute the click handler would then look up.
  const pid = cleanText(payment.id) || (typeof payment.id === 'number' && Number.isFinite(payment.id) ? String(payment.id) : '');
  const cid = cleanText(customerId) || (typeof customerId === 'number' && Number.isFinite(customerId) ? String(customerId) : '');
  const mon = foldDigits(month);
  // A button wired to an impossible month can only fail on tap; no
  // button is the honest row for a damaged month.
  if (!pid || !cid || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mon)) return '';
  return `<button class="reassign-channel" type="button" data-reassign-channel="${escapeHtml(pid)}" data-customer-id="${escapeHtml(cid)}" data-month="${escapeHtml(mon)}" aria-label="${escapeHtml(t('reassign_btn_aria', null, { method: cleanText(payment.method) }))}">${escapeHtml(t('reassign_btn'))}</button>`;
}

/**
 * Dialog controller for #paymentMethodReassignDialog (index.html).
 * Follows the setupSuspensePaymentsModal pattern: getState supplies the
 * live ledger; onUpdateState persists + re-renders; onDuplicatePrompt
 * (optional) mirrors the correction form's duplicate-TID confirm.
 * Returns { open(customerId, month, paymentId) } or null without a DOM.
 */
export function setupPaymentMethodReassignModal(getState, { onUpdateState, onToast, onDuplicatePrompt } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('paymentMethodReassignDialog') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  let target = null;

  const getPayment = () => {
    if (!target) return null;
    try {
      const state = typeof getState === 'function' ? getState() : null;
      const customer = (state?.customers ?? []).find((c) => c.id === target.customerId);
      const bill = (customer?.bills ?? []).find((b) => b.month === target.month);
      const payment = (bill?.payments ?? []).find((p) => p.id === target.paymentId);
      return customer && payment ? { customer, payment } : null;
    } catch {
      return null;
    }
  };

  const showError = (message) => {
    const errorEl = $('paymentReassignError');
    if (!errorEl) return;
    errorEl.textContent = message || '';
    errorEl.hidden = !message;
  };

  const syncTidRow = () => {
    const select = $('paymentReassignMethodSelect');
    const row = $('paymentReassignTidRow');
    if (!select || !row) return;
    row.hidden = !isDigitalPaymentMethod(select.value);
  };

  function open(customerId, month, paymentId) {
    target = { customerId, month, paymentId };
    const found = getPayment();
    if (!found) return;
    const { customer, payment } = found;
    const summary = $('paymentReassignSummary');
    if (summary) {
      summary.textContent = t('reassign_summary', null, {
        number: customer.customerNumber ?? '',
        name: customer.name ?? '',
        amount: formatPKR(payment.amount ?? 0),
        date: payment.date ?? '',
        method: payment.method ?? ''
      });
    }
    const select = $('paymentReassignMethodSelect');
    if (select) {
      select.innerHTML = PAYMENT_METHODS
        .filter((method) => method !== payment.method)
        .map((method) => `<option value="${escapeHtml(method)}">${escapeHtml(method)}</option>`)
        .join('');
    }
    const tidInput = $('paymentReassignTidInput');
    if (tidInput) tidInput.value = payment.transactionId || payment.reference || '';
    const overrideInput = $('paymentReassignOverrideInput');
    if (overrideInput) overrideInput.value = payment.referenceOverrideReason || '';
    showError('');
    syncTidRow();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.hidden = false;
  }

  const close = () => {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.hidden = true;
  };

  $('paymentReassignMethodSelect')?.addEventListener('change', syncTidRow);
  $('paymentReassignCloseBtn')?.addEventListener('click', close);
  $('paymentReassignCancelBtn')?.addEventListener('click', close);
  $('paymentReassignConfirmBtn')?.addEventListener('click', async () => {
    if (!target) return;
    const found = getPayment();
    if (!found) { close(); return; }
    const method = $('paymentReassignMethodSelect')?.value || '';
    const transactionId = ($('paymentReassignTidInput')?.value || '').trim();
    const referenceOverrideReason = ($('paymentReassignOverrideInput')?.value || '').trim();
    try {
      const state = typeof getState === 'function' ? getState() : null;
      // Same duplicate-TID courtesy as the correction form: warn before
      // this receipt joins another payment under one reference.
      if (transactionId && isDigitalPaymentMethod(method)) {
        const dup = findDuplicatePaymentReference(state, transactionId, target.paymentId);
        if (dup) {
          if (typeof onDuplicatePrompt === 'function') {
            if (!(await onDuplicatePrompt(transactionId, dup, { amount: found.payment.amount, method, date: found.payment.date }))) return;
          } else {
            showError(t('reassign_dup_tid', null, { number: dup.customerNumber ?? '' }));
            return;
          }
        }
      }
      const next = reassignPaymentMethod(state, target.customerId, target.month, target.paymentId, { method, transactionId, referenceOverrideReason });
      if (typeof onUpdateState === 'function') onUpdateState(next);
      const fromMethod = found.payment.method;
      close();
      if (typeof onToast === 'function') onToast(t('reassign_done', null, { from: fromMethod, to: method }), { type: 'success', title: t('reassign_title') });
    } catch (error) {
      showError(error?.message || String(error));
    }
  });

  return { open };
}
