/**
 * quick-undo-toast.js — SISP-141: 10-Second [↩ Undo Payment] Toast
 * After 1-Tap Collection.
 *
 * After a 1-tap collection in Quick Collect or Field Mode, a floating
 * toast offers a 10-second Undo:
 *   "✅ PKR 3,000 collected from <Name> (<receipt ref>)  [↩ Undo (10s)]"
 * The countdown is live; on expiry the toast dismisses and the payment
 * simply stands (the toast is session UI only — nothing is persisted,
 * a page reload kills the offer, never the payment).
 *
 * REVERSAL DISCIPLINE — there is exactly ONE undo machinery in this
 * app: the Quick Collect undo (nav-quick-collect.js executeUndo).
 * reverseCollectedPayment below composes that exact machinery with
 * the exact same call shapes, in executeUndo's own order, deriving
 * every stamp from the payment record itself: a SISP-101 waived late
 * fee is restored first (restoreWaivedLateFee, then the delete is
 * flagged lateFeeWaiverReverted), SISP-106 boost charges reopen in
 * the working state (unsettleAddonChargesForPayment,
 * addonChargesReverted), SISP-43 ticket charges reopen in the ticket
 * store (unsettleTicketChargesForPayment, ticketChargesReverted),
 * the payment is removed via core deletePayment, and a SISP-126
 * remainder waada the payment set is rolled back last (the replaced
 * promise restored, or the promise cleared — never a newer one).
 * Every side effect therefore unwinds identically to the in-dialog
 * undo: engine balances re-derive, Roznamcha + shop-tray figures
 * (derived from payments) restore, and charges/fees/promises reopen.
 * (SISP-141 was built before the SISP-101/106/126 extensions landed;
 * its reversal was composed onto the extended seam at reconciliation
 * so the toast never half-reverses a payment carrying those stamps.
 * SISP-121 split collections never offer this toast — the split path
 * keeps its own in-dialog undo over both legs.) This is a DELETE-style immediate
 * reversal of a just-made mistake — deliberately NOT a SISP-34 void:
 * a void is the audit-preserving path for settled history and keeps
 * the receipt as a frozen record; the 10-second undo exists for the
 * fat-finger moment before the collection becomes history.
 *
 * The controller is DOM-free (clock + timers + presentation are
 * injected) so the window/replacement/idempotency rules are unit
 * tested without a browser; app.js supplies the real toast presenter.
 */

import { addonChargeLinesOf, autoPackageRollbackOf, deletePayment, formatPKR, rollbackAutoPackage, ticketChargeLinesOf } from './core.js';
import { unsettleTicketChargesForPayment } from './complaint-tickets.js';
import { lateFeeWaiverOf, restoreWaivedLateFee } from './late-fee-waiver.js';
import { unsettleAddonChargesForPayment } from './speed-addon.js';
import { clearCustomerWaada, isRemainderWaadaCurrent, remainderWaadaOf, remainderWaadaPreviousOf, setCustomerWaada } from './waada-queue.js';
import { t } from './nav-language.js';


const undoFoldDigits = (value) => String(value).replace(/[۰-۹٠-٩０-９]/g, (ch) => {
  const code = ch.codePointAt(0);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  return String(code - 0xff10);
});
const undoCleanText = (value) => {
  if (value === null || value === undefined || typeof value === 'object' || typeof value === 'boolean') return '';
  return undoFoldDigits(value).normalize('NFKC')
    .replace(/\u0640/g, '')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};
const undoCanonId = (value) => {
  const text = undoCleanText(value).replace(/^#/, '');
  if (!text || undoPlaceholder(text)) return '';
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, '') : text;
};
const undoAmount = (value) => {
  let num = null;
  if (typeof value === 'number') num = value;
  else if (typeof value === 'string') {
    let text = undoFoldDigits(value).replace(/[．٫]/g, '.').replace(/\u0640/g, '').trim()
      .replace(/^(?:pkr|rs\.?|روپے|روپیہ)[\s]*/i, '').replace(/[\s]*(?:pkr|rs\.?|روپے|روپیہ)\s*$/i, '')
      .replace(/\/-\s*$/, '').trim();
    if (/[,\u066C\s]/.test(text.replace(/^[-+]/, ''))) {
      const parts = text.replace(/^[-+]/, '').split('.')[0].split(/[,\u066C\s]+/);
      const western = parts[0].length <= 3 && parts.slice(1).every((x) => x.length === 3);
      const lakh = parts[0].length <= 2 && parts[parts.length - 1].length === 3
        && parts.slice(1, -1).every((x) => x.length === 2);
      if (!/^[+-]?\d[\d,\u066C\s]*\d(\.\d{1,2})?$/.test(text) || !(western || lakh)) return 0;
    }
    text = text.replace(/[,\u066C\s]/g, '');
    if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return 0;
    num = Number(text);
  } else return 0;
  if (!Number.isFinite(num) || num < 0 || num > 999999999) return 0;
  if (Math.abs(num * 100 - Math.round(num * 100)) > 1e-6) return 0;
  return num;
};
const undoPlaceholder = (text) => /^(?:—|–|-|--|---|\.\.\.|null|undefined|n\/a|n\.a\.?|none|unknown|tbd|unassigned|نامعلوم)$/i.test(text);
const undoSafeRead = (entry, field) => { try { return entry?.[field]; } catch { return undefined; } };

/** The undo window: 10 seconds from the collection moment. */
export const QUICK_UNDO_WINDOW_MS = 10000;
/** Countdown refresh cadence (the Quick Collect in-dialog precedent). */
export const QUICK_UNDO_TICK_MS = 250;

/**
 * The receipt reference printed on the toast: the payment's REAL
 * stored receiptNumber, else its permanentReceiptNumber (the
 * Recent Payments / PR #471 precedent). Never derived or fabricated —
 * a payment carrying neither yields '' and the toast omits the ref.
 */
export function quickUndoReceiptRef(payment) {
  const first = undoCleanText(undoSafeRead(payment, 'receiptNumber'));
  if (first && !undoPlaceholder(first)) return first;
  const second = undoCleanText(undoSafeRead(payment, 'permanentReceiptNumber'));
  return second && !undoPlaceholder(second) ? second : '';
}

/** Locate a recorded payment across a customer's bills. */
export function findCollectedPayment(state, customerId, paymentId) {
  const cid = undoCanonId(customerId);
  const pid = undoCanonId(paymentId);
  if (!cid || !pid || !Array.isArray(state?.customers)) return null;
  const undoFlag = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', 'y', '1', 'archived', 'deleted', 'voided', 'ہاں', 'جی ہاں'].includes(undoCleanText(v).toLowerCase().replace(/[.!]+$/, '')));
  // Voided payments stay findable: core refuses their undo with its
  // honest void message (pinned), never a silent gone. Only removed
  // (archived/deleted, any flag spelling) payments are not found.
  const undoDead = (pay) => undoFlag(undoSafeRead(pay, 'deleted')) || undoFlag(undoSafeRead(pay, 'archived'))
    || ['deleted', 'archived', 'منسوخ']
      .includes(undoCleanText(undoSafeRead(pay, 'status')).toLowerCase().replace(/[.!]+$/, ''));
  for (const customer of state.customers) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (undoCanonId(undoSafeRead(customer, 'id')) !== cid) continue;
    const bills = undoSafeRead(customer, 'bills');
    for (const bill of (Array.isArray(bills) ? bills : [])) {
      const payments = undoSafeRead(bill, 'payments');
      const payment = (Array.isArray(payments) ? payments : [])
        .find(pay => pay && typeof pay === 'object' && !Array.isArray(pay)
          && undoCanonId(undoSafeRead(pay, 'id')) === pid && !undoDead(pay));
      if (payment) return { payment, month: undoSafeRead(bill, 'month'), customer };
    }
  }
  return null;
}

/** Toast body: "✅ <amount> collected from <name>" + " (<ref>)" when a ref exists. */
export function buildQuickUndoMessage(entry = {}) {
  const base = t('qundo_collected', null, {
    amount: formatPKR(undoAmount(undoSafeRead(entry, 'amount'))),
    name: undoCleanText(undoSafeRead(entry, 'customerName'))
  });
  const ref = undoCleanText(undoSafeRead(entry, 'receiptRef'));
  return ref && !undoPlaceholder(ref) ? `${base} (${ref})` : base;
}

/** The live countdown action label: "↩ Undo (10s)" … "↩ Undo (1s)". */
export function quickUndoCountdownLabel(secondsLeft) {
  const rawSeconds = typeof secondsLeft === 'string'
    ? Number(undoFoldDigits(secondsLeft).trim()) : Number(secondsLeft);
  const seconds = Number.isFinite(rawSeconds)
    ? Math.min(QUICK_UNDO_WINDOW_MS / 1000, Math.max(0, Math.ceil(rawSeconds))) : 0;
  return t('qundo_undo', null, { seconds });
}

/** Error code marking "the payment is no longer there" (already undone/deleted elsewhere). */
export const QUICK_UNDO_GONE = 'qundo-gone';

function goneError() {
  const err = new Error(t('qundo_gone'));
  err.code = QUICK_UNDO_GONE;
  return err;
}

/**
 * Reverse a just-recorded collection through the SAME composed seam
 * the Quick Collect in-dialog Undo uses (nav-quick-collect
 * executeUndo), in its order, with every stamp read off the payment
 * record itself:
 *   1. a SISP-101 waived late fee is restored from the payment's
 *      reversal stamp (restoreWaivedLateFee), because core refuses
 *      to delete a waiver payment otherwise;
 *   2. SISP-106 boost charges the payment settled reopen in the
 *      working state (unsettleAddonChargesForPayment);
 *   3. SISP-43 ticket charges reopen in the ticket store
 *      (unsettleTicketChargesForPayment);
 *   4. the payment itself is removed with core deletePayment,
 *      flagged with exactly the reversions that ran
 *      (lateFeeWaiverReverted / addonChargesReverted /
 *      ticketChargesReverted);
 *   5. a SISP-126 remainder waada the payment set is rolled back —
 *      the promise it replaced is restored, or the promise cleared —
 *      but only while the live promise is still exactly that stamp.
 * Pure: returns { nextState, nextTickets, payment, month } and never
 * mutates its inputs. Throws a QUICK_UNDO_GONE-coded error when the
 * payment no longer exists; every other refusal (e.g. the payment was
 * voided meanwhile — deletePayment keeps voided receipts as history)
 * propagates core's own error verbatim so the caller can show it
 * honestly. `tickets` may be omitted only for payments without ticket
 * charges; a charged payment without the ticket list surfaces core's
 * guard error instead of half-reversing.
 */
export function reverseCollectedPayment({ state, tickets, customerId, paymentId, referenceDate = new Date() } = {}) {
  const found = findCollectedPayment(state, customerId, paymentId);
  if (!found) throw goneError();
  const { payment, month } = found;
  customerId = found.customer.id;
  paymentId = payment.id;
  // Capture everything the payment carried BEFORE the delete — the
  // delete removes the only record holding the stamps.
  const waadaStamp = remainderWaadaOf(payment);
  const waadaPrevious = remainderWaadaPreviousOf(payment);
  // Polish #11: the package-rollback stamp this payment's follow left
  // on it (see autoPackageFromPayment) — captured here for the same
  // reason, before the delete takes it.
  const rollbackStamp = autoPackageRollbackOf(payment);
  let workingState = state;
  const deleteOptions = {};
  // SISP-101: restore the waived late fee first (core refuses the
  // delete otherwise), exactly as executeUndo does.
  if (lateFeeWaiverOf(payment)) {
    workingState = restoreWaivedLateFee(workingState, customerId, payment, { note: 'Late fee restored (payment undone)' }).state;
    deleteOptions.lateFeeWaiverReverted = true;
  }
  // SISP-106: reopen the boost charges in the working state.
  if (addonChargeLinesOf(payment).length > 0) {
    const cust = workingState.customers.find(c => c.id === customerId);
    if (cust) {
      const { customer: reopenedCustomer } = unsettleAddonChargesForPayment(cust, payment);
      workingState = { ...workingState, customers: workingState.customers.map(c => (c.id === customerId ? reopenedCustomer : c)) };
    }
    deleteOptions.addonChargesReverted = true;
  }
  // SISP-43: reopen the ticket charges in the ticket store.
  const settledLines = ticketChargeLinesOf(payment);
  let nextTickets = null;
  if (settledLines.length > 0 && Array.isArray(tickets)) {
    const { tickets: revertedTickets } = unsettleTicketChargesForPayment(tickets, { id: paymentId, ticketCharges: settledLines });
    nextTickets = revertedTickets;
    deleteOptions.ticketChargesReverted = true;
  }
  let nextState = Object.keys(deleteOptions).length > 0
    ? deletePayment(workingState, customerId, month, paymentId, referenceDate, deleteOptions)
    : deletePayment(workingState, customerId, month, paymentId, referenceDate);
  // SISP-126: roll back the remainder waada this payment set — only
  // while the live promise is still exactly this payment's stamp, so
  // a newer promise is never clobbered.
  if (waadaStamp) {
    const custAfter = nextState.customers.find(c => c.id === customerId);
    if (custAfter && isRemainderWaadaCurrent(custAfter, waadaStamp)) {
      const restored = waadaPrevious
        ? setCustomerWaada(custAfter, waadaPrevious)
        : clearCustomerWaada(custAfter);
      nextState = { ...nextState, customers: nextState.customers.map(c => (c.id === customerId ? restored : c)) };
    }
  }
  // Polish #11: roll back the package follow this payment caused —
  // only while the live package is still exactly the follow's result,
  // so a newer package change is never clobbered. Without the stamp
  // there is nothing to roll back.
  if (rollbackStamp) {
    const custAfter = nextState.customers.find(c => c.id === customerId);
    if (custAfter) {
      const restored = rollbackAutoPackage(custAfter, rollbackStamp);
      if (restored) nextState = { ...nextState, customers: nextState.customers.map(c => (c.id === customerId ? restored : c)) };
    }
  }
  return { nextState, nextTickets, payment, month };
}

/**
 * The 10-second offer state machine. One pending offer at a time: a
 * second collection REPLACES the pending toast (its handle is
 * dismissed first, so the earlier payment's toast-undo is gone — it
 * can still be reversed through the in-dialog / profile paths).
 * Undo is idempotent: a double-tap reverses at most once.
 *
 * Injected deps:
 *   present({ message, undoLabel, onUndo }) -> { dismiss(), setUndoLabel(text) } | null
 *   reverse(entry) -> performs the reversal (may throw; QUICK_UNDO_GONE
 *                     code routes to onGone, anything else to onFailure)
 *   onReversed(entry) / onGone(entry) / onFailure(entry, err)
 *   now() / setInterval / clearInterval — injectable clock + timers.
 */
export function createQuickUndoController(deps = {}) {
  const {
    present,
    reverse,
    onReversed,
    onGone,
    onFailure,
    now = () => Date.now(),
    setIntervalFn = (fn, ms) => setInterval(fn, ms),
    clearIntervalFn = (id) => clearInterval(id),
    tickMs: tickMsRaw = QUICK_UNDO_TICK_MS,
    windowMs: windowMsRaw = QUICK_UNDO_WINDOW_MS
  } = deps;
  const windowNum = typeof windowMsRaw === 'string' ? Number(undoFoldDigits(windowMsRaw).trim()) : windowMsRaw;
  const tickNum = typeof tickMsRaw === 'string' ? Number(undoFoldDigits(tickMsRaw).trim()) : tickMsRaw;
  const windowMs = Number.isFinite(windowNum) && windowNum > 0
    ? Math.min(windowNum, QUICK_UNDO_WINDOW_MS) : QUICK_UNDO_WINDOW_MS;
  const tickMs = Number.isFinite(tickNum) && tickNum > 0
    ? Math.min(tickNum, windowMs) : QUICK_UNDO_TICK_MS;
  const nowSafe = () => {
    try {
      const value = now();
      return Number.isFinite(value) ? value : Date.now();
    } catch { return Date.now(); }
  };

  let pendingEntry = null;
  let handle = null;
  let timerId = null;
  let deadline = 0;
  let lastSecondsShown = null;
  let reversing = false;

  function stopTimer() {
    if (timerId !== null) {
      try { clearIntervalFn(timerId); } catch { /* noop */ }
      timerId = null;
    }
  }

  function dismissHandle() {
    if (handle) {
      try { handle.dismiss(); } catch { /* noop */ }
      handle = null;
    }
  }

  function clearOffer() {
    stopTimer();
    dismissHandle();
    pendingEntry = null;
    lastSecondsShown = null;
  }

  function secondsLeft() {
    return Math.max(0, Math.ceil((deadline - nowSafe()) / 1000));
  }

  function tick() {
    if (!pendingEntry) return;
    if (nowSafe() >= deadline) {
      // Expiry: the offer dies, the payment stands untouched.
      clearOffer();
      return;
    }
    const left = secondsLeft();
    if (left !== lastSecondsShown) {
      lastSecondsShown = left;
      try { handle?.setUndoLabel?.(quickUndoCountdownLabel(left)); } catch { /* noop */ }
    }
  }

  function offer(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
      || !undoCanonId(undoSafeRead(entry, 'customerId')) || !undoCanonId(undoSafeRead(entry, 'paymentId'))) return false;
    // Replacement rule: retire the previous offer before presenting.
    clearOffer();
    pendingEntry = {};
    for (const field of Object.keys(entry)) {
      const v = undoSafeRead(entry, field);
      if (v !== undefined) pendingEntry[field] = v;
    }
    deadline = nowSafe() + windowMs;
    lastSecondsShown = secondsLeft();
    const message = buildQuickUndoMessage(pendingEntry);
    try {
      handle = typeof present === 'function'
        ? present({
          message,
          undoLabel: quickUndoCountdownLabel(lastSecondsShown),
          onUndo: () => { undo(); }
        })
        : null;
    } catch {
      handle = null;
    }
    try {
      timerId = setIntervalFn(tick, tickMs);
    } catch {
      clearOffer();
      return false;
    }
    return true;
  }

  function undo() {
    if (!pendingEntry || reversing) return false;
    if (nowSafe() >= deadline) {
      // The window closed but the tick never fired (throttled timer):
      // the offer is dead and the payment stands.
      clearOffer();
      return false;
    }
    const entry = pendingEntry;
    // Clear first: a re-entrant tap (or the toast system's own action
    // wiring) can never reverse twice.
    clearOffer();
    reversing = true;
    try {
      if (typeof reverse === 'function') reverse(entry);
      try {
        if (typeof onReversed === 'function') onReversed(entry);
      } catch { /* a UI callback failure never turns a done reversal into a failure */ }
    } catch (err) {
      try {
        if (err && err.code === QUICK_UNDO_GONE) {
          if (typeof onGone === 'function') onGone(entry);
        } else if (typeof onFailure === 'function') {
          onFailure(entry, err);
        }
      } catch { /* a UI callback failure never escapes the undo tap */ }
    } finally {
      reversing = false;
    }
    return true;
  }

  return {
    offer,
    undo,
    /**
     * Batch 20: retire the pending offer when it names this payment
     * — e.g. the payment was just reversed through the sixty-second
     * reversal undo, so the host toast must never offer to delete a
     * payment that already has a reversal standing against it.
     * Returns true when an offer was retired.
     */
    cancelFor: (paymentId) => {
      if (!pendingEntry) return false;
      const wanted = undoCanonId(paymentId);
      if (!wanted || undoCanonId(undoSafeRead(pendingEntry, 'paymentId')) !== wanted) return false;
      clearOffer();
      return true;
    },
    /** The currently offered entry (a copy), or null. */
    pending: () => (pendingEntry ? { ...pendingEntry } : null),
    /** Retire any pending offer without reversing (page teardown). */
    dispose: () => { clearOffer(); }
  };
}
