/**
 * duplicate-payment-guard.js — SISP-146: 5-Minute Double-Tap Duplicate
 * Payment Guard.
 *
 * Problem: in the field, a collector taps "collect" twice (or re-opens
 * the sheet and records again) and the same cash lands on the ledger
 * twice within moments. Nothing about the second record looks wrong on
 * its own — same customer, same amount, same method — so the duplicate
 * is only obvious RIGHT AFTER the first one was logged.
 *
 * This module is the ONE shared implementation every interactive
 * single-payment surface consults before recording:
 *   - Quick Collect sheet (nav-quick-collect.js submit),
 *   - Field Mode collect + advance sheets (field-mode.js),
 *   - profile add-payment form (app.js onPaymentSubmit),
 *   - profile Advance dialog + prepay save (app.js),
 *   - Suspense claim & link (suspense-payments.js modal).
 * Batch flows are deliberately NOT prompted (see the phase report):
 * group collect records many members in one tap (different customers),
 * and the payments inbox already hard-blocks a duplicate TID.
 *
 * Detection is a pure function over the ledger: a candidate
 * { customerId, amount, method } matches an earlier payment when ALL of
 * these hold:
 *   - same customer,
 *   - same amount, exact to the cent,
 *   - same method,
 *   - the earlier payment is NOT voided (SISP-34: re-recording after a
 *     void is legitimate, never a double-tap),
 *   - the earlier payment carries a `recordedAt` stamp and was logged
 *     strictly less than 5 minutes before `now` (the window is
 *     [0, 5min): a payment logged exactly 5:00 ago is OUT, and a stamp
 *     in the future — device clock moved backwards — never matches).
 *
 * The stamp: core.js addPayment stamps every payment it records with
 * `recordedAt` (an ISO instant taken from the call's reference date,
 * which is "now" at every interactive entry point). Payments recorded
 * before SISP-146 — and rows created by history imports, which never
 * pass through addPayment — carry no stamp and can therefore never
 * trigger the guard. That is an honest limit, never papered over: the
 * payment's billing DATE is never used as a stand-in for its logged
 * time (a backdated entry is not a double-tap, and an old payment
 * merely DATED today was not logged today).
 *
 * A match never silently blocks: the surface asks the operator through
 * the shared themed appConfirm dialog (Cancel focused by default —
 * ui-feedback.js's safe default) and records only on an explicit
 * "Record anyway". No match means zero UI change: existing flows stay
 * byte-identical.
 */
import { isVoidedPayment } from './payment-void-audit.js';
import { t } from './nav-language.js';

/** The double-tap window: 5 minutes, in milliseconds. */
export const DUPLICATE_PAYMENT_WINDOW_MS = 5 * 60 * 1000;


const foldDigits = (value) => String(value).replace(/[۰-۹٠-٩０-９]/g, (ch) => {
  const code = ch.codePointAt(0);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  return String(code - 0xff10);
});
const cleanText = (value) => foldDigits(value)
  .normalize('NFKC')
  .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
  .replace(/[\u0000-\u001f\u007f]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const canonId = (value) => (value === null || value === undefined || typeof value === 'object' || typeof value === 'boolean')
  ? '' : cleanText(value);
const canonMethod = (value) => cleanText(value ?? '').toLowerCase().replace(/[\s_-]+/g, '');
const keyPart = (value) => encodeURIComponent(String(value ?? ''));

const centsOf = (value) => {
  let amount = null;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string') {
    const text = foldDigits(value).trim().replace(/,/g, '');
    if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return null;
    amount = Number(text);
  } else return null;
  if (!Number.isFinite(amount) || Math.abs(amount) > 1e12) return null;
  const cents = Math.round(amount * 100);
  return Math.abs(amount * 100 - cents) > 1e-6 ? null : cents;
};

const nowMsOf = (now) => {
  if (now instanceof Date) return now.getTime();
  if (typeof now === 'number' && Number.isFinite(now)) return now;
  if (typeof now === 'string' && now.trim()) return parseStampMs(now);
  return null;
};

/**
 * The instant a payment was LOGGED, in epoch milliseconds — or null when
 * the payment carries no usable stamp (every pre-SISP-146 record, every
 * imported history row). Accepts the ISO stamp core writes, a plain
 * epoch number, or a Date, so tests and future stamp formats stay
 * comparable. The billing `date` field is NEVER consulted here.
 */
function parseStampMs(raw) {
  const text = foldDigits(raw).trim();
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!m) return null;
  const [, y, mo, d, hh = '0', mm = '0', ss = '0'] = m;
  const year = Number(y), month = Number(mo), day = Number(d);
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31
    || Number(hh) > 23 || Number(mm) > 59 || Number(ss) > 59) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  const parsed = Date.parse(text.replace(' ', 'T'));
  return Number.isNaN(parsed) ? null : parsed;
}

export function paymentRecordedAtMs(payment) {
  if (!payment || typeof payment !== 'object') return null;
  const raw = payment.recordedAt;
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date) {
    const ms = raw.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : null;
  if (typeof raw === 'string') return parseStampMs(raw);
  return null;
}

/**
 * Find the most recent earlier payment that makes `candidate` a likely
 * double-tap, or null. `candidate` is { customerId, amount, method,
 * excludePaymentId? } — the payment ABOUT to be recorded. `now` is
 * injectable for tests (Date | epoch ms | ISO string; defaults to the
 * current instant). Pure: reads state, changes nothing.
 *
 * Returns { paymentId, billMonth, amount, method, date, recordedAt,
 * elapsedMs } describing the EARLIER payment.
 */
export function findRecentDuplicate(state, candidate, now = new Date()) {
  if (!state || !Array.isArray(state.customers) || !candidate) return null;
  const customerId = canonId(candidate.customerId);
  if (!customerId) return null;
  const candidateCents = centsOf(candidate.amount);
  if (candidateCents === null || candidateCents <= 0) return null;
  const method = canonMethod(candidate.method);
  if (!method) return null;
  const nowMs = nowMsOf(now) ?? Date.now();
  const excludeId = canonId(candidate.excludePaymentId);

  const customer = state.customers.find(c => c && typeof c === 'object' && canonId(c.id) === customerId);
  if (!customer) return null;

  let best = null;
  for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
    for (const payment of (Array.isArray(bill?.payments) ? bill.payments : [])) {
      if (!payment || typeof payment !== 'object') continue;
      if (excludeId && canonId(payment.id) === excludeId) continue;
      if (payment.deleted === true || payment.archived === true || payment.reversed === true) continue;
      // SISP-34: a voided twin never triggers — re-recording after a
      // void is the legitimate correction path, not a double-tap.
      if (isVoidedPayment(payment)) continue;
      if (canonMethod(payment.method) !== method) continue;
      if (centsOf(payment.amount) !== candidateCents) continue;
      const recordedMs = paymentRecordedAtMs(payment);
      if (recordedMs === null) continue; // unstamped legacy/imported row
      const elapsedMs = nowMs - recordedMs;
      // Window is [0, 5min): exactly 5:00 ago is OUT; a future stamp
      // (clock moved backwards) can never be proven recent — no match.
      if (elapsedMs < 0 || elapsedMs >= DUPLICATE_PAYMENT_WINDOW_MS) continue;
      if (!best || recordedMs > best.recordedMs) {
        best = {
          paymentId: payment.id ?? null,
          billMonth: bill.month ?? '',
          amount: centsOf(payment.amount) / 100,
          method: payment.method,
          date: typeof payment.date === 'string' ? cleanText(payment.date) : '',
          recordedAt: payment.recordedAt,
          recordedMs,
          elapsedMs
        };
      }
    }
  }
  if (!best) return null;
  const { recordedMs, ...result } = best;
  return result;
}

/**
 * A stable key identifying ONE bypass decision: this operator, having
 * seen the prompt for THIS earlier payment, chose to record anyway.
 * Surfaces store the key after a confirmed prompt and skip re-prompting
 * only while the key still matches (same customer, amount, method and
 * same earlier payment) — a different new duplicate prompts again.
 */
export function duplicatePaymentBypassKey(customerId, amount, method, duplicate) {
  if (!duplicate) return '';
  return [keyPart(canonId(customerId)), String(centsOf(amount) ?? ''), keyPart(canonMethod(method)), keyPart(canonId(duplicate.paymentId))].join('|');
}

/**
 * Sharafat 8: a stable key identifying ONE duplicate-TID bypass
 * decision — this customer, this TID, this amount, this method.
 * Surfaces store the key after a confirmed "Save anyway" and skip
 * the duplicate warning only while the key still matches: the same
 * TID for a different customer, amount or method warns again, and
 * a fresh customer form clears it (nav-quick-collect.js). A raw
 * TID alone used to stay armed across customers in a session.
 */
export function duplicateTidBypassKey(customerId, txnId, amount, method) {
  return [keyPart(canonId(customerId)), keyPart(cleanText(txnId ?? '').toUpperCase()), String(centsOf(amount) ?? ''), keyPart(canonMethod(method))].join('|');
}

/** "just now" / "3 min ago" for the prompt, via the dupguard_* keys. */
export function duplicatePaymentAgoText(elapsedMs, lang = null) {
  const rawMs = typeof elapsedMs === 'string' ? Number(foldDigits(elapsedMs).trim()) : Number(elapsedMs);
  const minutes = Number.isFinite(rawMs) ? Math.min(9999, Math.max(0, Math.floor(rawMs / 60000))) : 0;
  if (minutes <= 0) return t('dupguard_ago_now', lang);
  return t('dupguard_ago_minutes', lang, { minutes });
}

/**
 * The shared appConfirm options for a detected duplicate. `formatAmount`
 * is injected by the caller (every surface already has formatPKR in
 * scope) so this module stays free of a core.js import. The dialog
 * itself (ui-feedback.js) focuses Cancel by default.
 */
export function buildDuplicatePaymentConfirmOptions(duplicate, formatAmount, lang = null) {
  const format = typeof formatAmount === 'function' ? formatAmount : (value) => String(value ?? '');
  return {
    tone: 'warning',
    title: t('dupguard_title', lang),
    subject: `${format(duplicate?.amount)} · ${cleanText(duplicate?.method ?? '')}`,
    message: t('dupguard_message', lang, {
      amount: format(duplicate?.amount),
      method: cleanText(duplicate?.method ?? ''),
      month: cleanText(duplicate?.billMonth ?? ''),
      date: cleanText(duplicate?.date ?? ''),
      ago: duplicatePaymentAgoText(duplicate?.elapsedMs, lang)
    }),
    confirmLabel: t('dupguard_record_anyway', lang),
    cancelLabel: t('dupguard_cancel', lang)
  };
}

/**
 * Ask the operator about a detected duplicate through the app's shared
 * themed confirm (window.appConfirm, installed by ui-feedback.js).
 * Resolves true ONLY on an explicit "Record anyway" ('confirm'); every
 * other outcome — Cancel, close, Esc, or no confirm available in this
 * context — resolves false, so a surface that cannot ask does not
 * record. Callers treat false as "operator stopped the duplicate":
 * nothing is recorded.
 */
export function askDuplicatePayment(duplicate, formatAmount) {
  let ask;
  try {
    ask = (typeof window !== 'undefined' && typeof window.appConfirm === 'function')
      ? window.appConfirm(buildDuplicatePaymentConfirmOptions(duplicate, formatAmount))
      : Promise.resolve(false);
  } catch {
    return Promise.resolve(false);
  }
  return Promise.resolve(ask)
    .then(result => result === 'confirm' || result === true)
    .catch(() => false);
}

