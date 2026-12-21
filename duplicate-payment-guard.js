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
  .replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
  .replace(/[\u0000-\u001f\u007f]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
// Accent/tatweel-folded form for identity matching only (display text
// keeps its own cleaning above).
const foldMarks = (value) => cleanText(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PLACEHOLDER_WORDS = new Set(['na', 'null', 'undefined', 'none', 'unknown', 'nil', 'missing']);
const isPlaceholder = (value) => {
  const squashed = foldMarks(value).toLowerCase().replace(/[\s\-\u2013\u2014_./?]+/g, '');
  return squashed === '' || PLACEHOLDER_WORDS.has(squashed);
};
const isRow = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const safeGet = (row, key) => { try { return isRow(row) ? row[key] : undefined; } catch { return undefined; } };
const canonId = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const id = foldMarks(value);
  return isPlaceholder(id) ? '' : id;
};
const canonMethod = (value) => {
  if (typeof value !== 'string') return '';
  const method = foldMarks(value).toLowerCase().replace(/[\s_\-./]+/g, '');
  return isPlaceholder(method) ? '' : method;
};
const keyPart = (value) => encodeURIComponent(String(value ?? ''));
const keyPartOrNone = (value) => (value ? keyPart(value) : 'none');
const goneMark = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'y'].includes(value.trim().toLowerCase()));
const canonMonth = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const m = foldDigits(value).trim().match(/^(\d{4})[-/.](\d{1,2})$/);
  if (!m) return '';
  const year = Number(m[1]), month = Number(m[2]);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12
    ? `${m[1]}-${String(month).padStart(2, '0')}` : '';
};
const canonDate = (value) => {
  if (typeof value !== 'string') return '';
  const m = foldDigits(value).trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) return '';
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day
    ? `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : '';
};

const centsOf = (value) => {
  let amount = null;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string') {
    let text = foldDigits(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
    text = text.replace(/^(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*/i, '')
      .replace(/\s*(?:\/-|rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '')
      .replace(/[,\s\u00a0]+/g, '');
    const m = text.match(/^([+-]?)(\d+(?:\.(\d*))?|\.(\d+))$/);
    if (!m) return null;
    const frac = m[3] ?? m[4] ?? '';
    if (frac.length > 2 && !/^0*$/.test(frac.slice(2))) return null; // sub-cent
    amount = Number(text);
  } else return null;
  if (!Number.isFinite(amount) || Math.abs(amount) > 1e12) return null;
  const cents = Math.round(amount * 100);
  return Math.abs(amount * 100 - cents) > 1e-6 ? null : cents;
};

// Epoch seconds (2000-2100) and epoch milliseconds are both accepted;
// a tiny number is not a plausible logged instant and reads as null.
const epochMsOf = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value >= 946684800000 && value <= 4102444800000) return value;
  if (value >= 946684800 && value <= 4102444800) return value * 1000;
  return null;
};
const nowMsOf = (now) => {
  if (now instanceof Date) {
    const ms = now.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof now === 'number') return epochMsOf(now);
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
  const text = foldDigits(raw)
    .replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
  if (/^\d+$/.test(text)) return epochMsOf(Number(text));
  const m = text.match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*([Zz]|[+-]\d{2}:?\d{2})?)?$/);
  if (!m) return null;
  const [, y, mo, d, hh = '0', mm = '0', ss = '0', frac = '', tz = ''] = m;
  const year = Number(y), month = Number(mo), day = Number(d);
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31
    || Number(hh) > 23 || Number(mm) > 59 || Number(ss) > 59) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  const iso = `${y}-${mo}-${d}T${hh}:${mm}:${ss}${frac}${tz.toUpperCase()}`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

export function paymentRecordedAtMs(payment) {
  if (!isRow(payment)) return null;
  const raw = safeGet(payment, 'recordedAt');
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date) {
    const ms = raw.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof raw === 'number') return epochMsOf(raw);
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
  if (!isRow(state) || !isRow(candidate)) return null;
  const customers = safeGet(state, 'customers');
  if (!Array.isArray(customers)) return null;
  const customerId = canonId(safeGet(candidate, 'customerId'));
  if (!customerId) return null;
  const candidateCents = centsOf(safeGet(candidate, 'amount'));
  if (candidateCents === null || candidateCents <= 0) return null;
  const method = canonMethod(safeGet(candidate, 'method'));
  if (!method) return null;
  const nowMs = nowMsOf(now) ?? Date.now();
  const excludeId = canonId(safeGet(candidate, 'excludePaymentId'));

  let best = null;
  // Every record carrying this customer id is scanned (a duplicate or
  // archived first record must not hide a live second one); gone
  // records and damaged/getter-throwing rows are skipped, never fatal.
  for (const customer of customers) {
    if (!isRow(customer) || canonId(safeGet(customer, 'id')) !== customerId) continue;
    if (goneMark(safeGet(customer, 'deleted')) || goneMark(safeGet(customer, 'archived'))) continue;
    const bills = safeGet(customer, 'bills');
    for (const bill of (Array.isArray(bills) ? bills : [])) {
      if (!isRow(bill)) continue;
      const payments = safeGet(bill, 'payments');
      for (const payment of (Array.isArray(payments) ? payments : [])) {
        if (!isRow(payment)) continue;
        const paymentId = safeGet(payment, 'id');
        if (excludeId && canonId(paymentId) === excludeId) continue;
        if (goneMark(safeGet(payment, 'deleted')) || goneMark(safeGet(payment, 'archived'))
          || goneMark(safeGet(payment, 'reversed')) || goneMark(safeGet(payment, 'voided'))) continue;
        // SISP-34: a voided twin never triggers — re-recording after a
        // void is the legitimate correction path, not a double-tap.
        try { if (isVoidedPayment(payment)) continue; } catch { continue; }
        const paymentMethod = safeGet(payment, 'method');
        if (canonMethod(paymentMethod) !== method) continue;
        const paymentCents = centsOf(safeGet(payment, 'amount'));
        if (paymentCents !== candidateCents) continue;
        const recordedMs = paymentRecordedAtMs(payment);
        if (recordedMs === null) continue; // unstamped legacy/imported row
        const elapsedMs = nowMs - recordedMs;
        // Window is [0, 5min): exactly 5:00 ago is OUT; a future stamp
        // (clock moved backwards) can never be proven recent — no match.
        if (elapsedMs < 0 || elapsedMs >= DUPLICATE_PAYMENT_WINDOW_MS) continue;
        if (!best || recordedMs > best.recordedMs) {
          const recordedAt = safeGet(payment, 'recordedAt');
          best = {
            paymentId: canonId(paymentId) ? paymentId : null,
            billMonth: canonMonth(safeGet(bill, 'month')),
            amount: paymentCents / 100,
            method: typeof paymentMethod === 'string' ? cleanText(paymentMethod) : '',
            date: canonDate(safeGet(payment, 'date')),
            recordedAt: (typeof recordedAt === 'string' || typeof recordedAt === 'number') ? recordedAt : null,
            recordedMs,
            elapsedMs
          };
        }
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
  if (!isRow(duplicate)) return '';
  const cents = centsOf(amount);
  return [keyPartOrNone(canonId(customerId)), cents === null ? 'none' : String(cents),
    keyPartOrNone(canonMethod(method)), keyPartOrNone(canonId(safeGet(duplicate, 'paymentId')))].join('|');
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
  const tid = (typeof txnId === 'string' || typeof txnId === 'number')
    ? foldMarks(txnId).toUpperCase() : '';
  const cents = centsOf(amount);
  return [keyPartOrNone(canonId(customerId)), keyPartOrNone(isPlaceholder(tid) ? '' : tid),
    cents === null ? 'none' : String(cents), keyPartOrNone(canonMethod(method))].join('|');
}

/** "just now" / "3 min ago" for the prompt, via the dupguard_* keys. */
export function duplicatePaymentAgoText(elapsedMs, lang = null) {
  const rawMs = typeof elapsedMs === 'string'
    ? Number(foldDigits(elapsedMs).replace(/[,\s]+/g, ''))
    : (typeof elapsedMs === 'number' ? elapsedMs : NaN);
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
  const row = isRow(duplicate) ? duplicate : {};
  const rawAmount = safeGet(row, 'amount');
  const amount = (typeof rawAmount === 'number' || typeof rawAmount === 'string') ? rawAmount : '';
  let formatted = '';
  try {
    const out = typeof formatAmount === 'function' ? formatAmount(amount) : String(amount ?? '');
    formatted = (typeof out === 'string' || typeof out === 'number') ? cleanText(out) : '';
  } catch { formatted = ''; }
  if (!formatted || isPlaceholder(formatted)) formatted = cleanText(amount);
  const cleanField = (key) => {
    const value = safeGet(row, key);
    if (typeof value !== 'string' && typeof value !== 'number') return '';
    const text = cleanText(value);
    return isPlaceholder(text) ? '' : text;
  };
  const method = cleanField('method');
  return {
    tone: 'warning',
    title: t('dupguard_title', lang),
    subject: method ? `${formatted} \u00b7 ${method}` : formatted,
    message: t('dupguard_message', lang, {
      amount: formatted,
      method,
      month: cleanField('billMonth'),
      date: cleanField('date'),
      ago: duplicatePaymentAgoText(safeGet(row, 'elapsedMs'), lang)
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
    .then(result => result === true || (typeof result === 'string' && result.trim().toLowerCase() === 'confirm'))
    .catch(() => false);
}

