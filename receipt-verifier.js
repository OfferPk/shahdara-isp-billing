/**
 * receipt-verifier.js — SISP-83: Tamper-Evident Receipt Verification
 * Code (VER: XXXX-XX) & Lookup.
 *
 * Every printed/shared payment receipt (A4 HTML, 80mm + 58mm thermal
 * HTML, and the SISP-6 PNG image) carries a short verification code:
 *
 *     VER: AB3F-9K
 *
 * The code is a deterministic 6-character checksum (FNV-1a 32-bit over
 * a canonical string, rendered in Crockford base32 — no I/L/O/U, so a
 * hand-typed code is never ambiguous) computed from the receipt's own
 * facts: receipt number + customer number + amount paid (in cents) +
 * payment date. It is computed AT RENDER TIME from the saved ledger —
 * never stored on the payment — so the same saved payment produces the
 * same code on every device, forever, with no random salt and no
 * secret. Re-printing an old receipt re-derives the identical code.
 *
 * HONEST SCOPE: this is tamper-EVIDENT, not cryptographic proof. The
 * algorithm is public and offline by design (the app has no server and
 * no shared secret), so it cannot stop someone who re-implements it —
 * it catches the realistic fraud/accident cases: a receipt whose amount
 * or date was edited after printing no longer matches the code, and a
 * code typed into the in-app lookup resolves against THIS device's
 * ledger, which shows the true amount/date and the SISP-34 void state.
 * A receipt from another shop's ledger matches nothing here.
 *
 * Lookup workflow (setupReceiptVerifyModal): the operator types the
 * VER code (or the full receipt number) from the paper receipt; the
 * app recomputes the code of every saved payment until one matches,
 * then reports:
 *   - 'verified'  — the code matches a saved, non-voided payment; the
 *                   result carries the LEDGER's amount/date, so an
 *                   edited paper amount is visible at a glance;
 *   - 'void'      — the code matches, but the payment was voided
 *                   (SISP-34): the receipt is not valid;
 *   - 'not_found' — no saved payment produces this code.
 *
 * receipt.js imports the pure code functions from here (they are
 * attached to the buildPaymentReceipt snapshot as `verificationCode`),
 * so this module must NOT import receipt.js — the receipt-number
 * fallback for payments that carry none is injected by callers as
 * `deriveReceiptNumber` (app.js passes generateReceiptNumber), which
 * keeps the module cycle-free exactly like payment-void-audit.js.
 */
import { isVoidedPayment } from './payment-void-audit.js';
import { t } from './nav-language.js';

/** Crockford base32: digits + letters without I, L, O or U. */
export const VERIFICATION_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const VERIFICATION_CODE_LENGTH = 6;

// Only a plain string / finite number / bigint is text; a damaged
// object/array/boolean/symbol shape is '' and never throws.
const text = (value) => (typeof value === 'string' ? value.trim()
  : typeof value === 'number' && Number.isFinite(value) ? String(value)
  : typeof value === 'bigint' ? String(value) : '');
const field = (row, key) => { try { return row?.[key]; } catch { return undefined; } };
// Urdu/Arabic-Indic digits fold to ASCII everywhere a fact is read, so
// stamp and lookup agree however the figure was typed or stored.
const foldDigits = (value) => value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));
// One display line, capped: a crafted name/reason cannot forge a
// second line under the ledger facts.
const cleanLine = (value, cap = 80) => [...foldDigits(text(value).normalize('NFKC'))
  .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g, ' ')
  .replace(/\s+/g, ' ').trim()].slice(0, cap).join('');
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'none', 'unknown', 'unknown customer', 'unknown person', 'not recorded', 'not available', 'no method', 'tbd', '\u2014', '\u2013', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const isPlaceholder = (value) => PLACEHOLDERS.has(
  text(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().toLowerCase().replace(/\s+/g, ' '),
);
// A placeholder stored ref is no ref: the permanent/derived ref
// underneath stands, so stamp and lookup keep agreeing.
const cleanRef = (value, cap = 256) => (isPlaceholder(value) ? '' : cleanLine(value, cap));
const cleanFact = (value, cap = 80) => (isPlaceholder(value) ? '' : cleanLine(value, cap));


/** Real YYYY-MM-DD date (Urdu digits / a stored time suffix read as the day). */
function validDate(value) {
  const match = foldDigits(text(value)).match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ].*)?$/);
  if (!match) return '';
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso ? '' : iso;
}

/** A plain non-negative figure only (grouped / Urdu digits read). */
function strictAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const amount = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

/** Amount → integer cents string ('' when not a plain figure). */
function amountCentsString(value) {
  const amount = strictAmount(value);
  if (amount === null) return '';
  // A sub-cent figure (10.001) is damaged storage: rounding it would
  // let different amounts share one code, so it reads as no amount,
  // exactly like a negative or non-figure amount already does.
  if (typeof value === 'string') {
    const fraction = foldDigits(value.normalize('NFKC')).trim().split('.')[1] ?? '';
    if (/[1-9]/.test(fraction.slice(2))) return '';
  }
  const exact = amount * 100;
  const cents = Math.round(exact);
  if (Math.abs(exact - cents) > 1e-6) return '';
  return Number.isSafeInteger(cents) ? String(cents) : '';
}

/** The receipt.js customerId rule, shared so stamp and lookup agree. */
function customerIdString(customerOrId) {
  const raw = customerOrId && typeof customerOrId === 'object' ? field(customerOrId, 'customerNumber') : customerOrId;
  const shape = foldDigits(text(raw)).match(/^\+?\(?(\d{1,15})\)?$/);
  if (!shape) return '';
  const digits = shape[1];
  const canonical = digits.replace(/^0+(?=\d)/, '');
  return canonical === '0' ? '' : canonical;
}

/** Receipt ref as one identity: case, spacing and digit script fold. */
function canonicalRef(value) {
  // No truncation: two long refs differing only past character 64
  // are two receipts and must not share one identity/code. Every
  // real ref is far shorter, so existing codes are unchanged.
  return foldDigits(text(value).normalize('NFKC'))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad\s]+/g, '')
    .toUpperCase();
}

/** FNV-1a 32-bit — tiny, stable across engines, no dependencies. */
function fnv1a32(str, seed = 0x811c9dc5) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Canonical checksum inputs for a receipt. Every producer (the receipt
 * snapshot, the PNG model, the lookup) funnels through here so the
 * same payment always yields the same code.
 */
export function receiptVerificationInputs(inputs = {}) {
  const src = inputs && typeof inputs === 'object' ? inputs : {};
  const customerRaw = field(src, 'customerId');
  return {
    receiptId: canonicalRef(field(src, 'receiptId')),
    // A numeric customer id canonicalises ('042' / 42 / '۴۲' are one
    // customer); a non-numeric id keeps its plain text.
    // A numeric zero / placeholder id is no id in every shape
    // ('0', 0 and {customerNumber: 0} agree); a non-numeric id
    // keeps its plain text, bidi/invisible marks dropped.
    customerId: isPlaceholder(customerRaw) ? ''
      : customerIdString(customerRaw)
        || (/^\+?\(?\d+\)?$/.test(foldDigits(text(customerRaw))) ? ''
          : text(customerRaw).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g, '')),
    amountCents: amountCentsString(field(src, 'amountPaid')),
    date: validDate(field(src, 'date'))
  };
}

/**
 * The deterministic 6-character verification code for a receipt,
 * formatted XXXX-XX. Pure: same inputs → same code on any device.
 */
export function receiptVerificationCode(inputs = {}) {
  const c = receiptVerificationInputs(inputs);
  const canonical = `SISP83-RECEIPT|${c.receiptId}|${c.customerId}|${c.amountCents}|${c.date}`;
  const h1 = fnv1a32(canonical);
  const h2 = fnv1a32(`${canonical}#2`);
  let raw = '';
  for (let i = 0; i < 3; i++) raw += VERIFICATION_ALPHABET[(h1 >>> (i * 5)) & 31];
  for (let i = 0; i < 3; i++) raw += VERIFICATION_ALPHABET[(h2 >>> (i * 5)) & 31];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/**
 * Normalizes an operator-typed code: uppercase, separators stripped,
 * confusables folded (O→0, I/L→1, per Crockford decoding). Returns
 * the 6 significant characters, or '' when the input cannot be a code.
 */
export function normalizeVerificationCode(value) {
  // The whole printed stamp ('VER: AB3F-9K') typed or pasted back in
  // is the same code; full-width and Urdu-digit forms fold too.
  let folded = foldDigits(text(value).normalize('NFKC')).toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
  if (folded.length === VERIFICATION_CODE_LENGTH + 3 && folded.startsWith('VER')) folded = folded.slice(3);
  folded = folded
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    // Crockford decoding also folds U to V: a hand-copied V read
    // back as U is the same code, never a dead end.
    .replace(/U/g, 'V');
  if (folded.length !== VERIFICATION_CODE_LENGTH) return '';
  return [...folded].every((ch) => VERIFICATION_ALPHABET.includes(ch)) ? folded : '';
}

/** 'ab3f9k' / 'AB3F9K' / 'ab3f-9k' → 'AB3F-9K'; '' when not a code. */
export function formatVerificationCode(value) {
  const raw = normalizeVerificationCode(value);
  return raw ? `${raw.slice(0, 4)}-${raw.slice(4)}` : '';
}

/** The on-receipt stamp: 'VER: AB3F-9K' ('' when there is no code). */
export function verificationStampText(code) {
  const formatted = formatVerificationCode(code);
  return formatted ? `VER: ${formatted}` : '';
}

/** True when `code` is exactly the code these receipt inputs produce. */
export function verifyReceiptCode(code, inputs = {}) {
  const given = normalizeVerificationCode(code);
  if (!given) return false;
  return given === normalizeVerificationCode(receiptVerificationCode(inputs));
}

/** Code for a buildPaymentReceipt() snapshot ('' for non-receipts). */
export function receiptCodeForReceipt(receipt) {
  if (!receipt || typeof receipt !== 'object') return '';
  const receiptId = cleanRef(field(receipt, 'receiptNumber')) || cleanRef(field(receipt, 'permanentReceiptNumber'));
  if (!receiptId) return '';
  return receiptVerificationCode({
    receiptId,
    customerId: field(receipt, 'customerId'),
    amountPaid: field(receipt, 'paidAmount'),
    date: field(receipt, 'paymentDate')
  });
}

/**
 * The permanent receipt reference of a saved payment: the stored
 * receiptNumber / permanentReceiptNumber when present, else the
 * caller's deterministic derivation (generateReceiptNumber — the same
 * fallback buildPaymentReceipt uses, so stamp and lookup agree).
 */
export function receiptRefForPayment(customer, bill, payment, deriveReceiptNumber) {
  const stored = cleanRef(field(payment, 'receiptNumber')) || cleanRef(field(payment, 'permanentReceiptNumber'));
  if (stored) return stored;
  if (typeof deriveReceiptNumber === 'function') {
    try {
      return cleanRef(deriveReceiptNumber({
        customerNumber: field(customer, 'customerNumber'),
        paymentDate: validDate(field(payment, 'date')),
        paymentId: field(payment, 'id'),
        billMonth: field(bill, 'month')
      }));
    } catch {
      return '';
    }
  }
  return '';
}

/** Code for one saved ledger payment ('' when it has no receipt ref). */
export function receiptCodeForPayment(customer, bill, payment, { deriveReceiptNumber } = {}) {
  const receiptId = receiptRefForPayment(customer, bill, payment, deriveReceiptNumber);
  if (!receiptId) return '';
  return receiptVerificationCode({
    receiptId,
    customerId: customerIdString(customer),
    amountPaid: field(payment, 'amount'),
    date: field(payment, 'date')
  });
}

/**
 * Resolves an operator-typed VER code OR full receipt number against
 * the saved ledger. Pure and read-only. Returns one of:
 *   { status: 'verified', ... } — matches a saved, non-voided payment
 *   { status: 'void', ... }     — matches, but the payment is voided
 *   { status: 'not_found' }      — nothing in this ledger matches
 *   { status: 'invalid' }        — empty query
 * A match carries the LEDGER's facts (customer, amount, date, method,
 * bill month, void reason) — never the paper's claims.
 */
export function lookupReceiptVerification(customers, query, options = {}) {
  const { deriveReceiptNumber } = options && typeof options === 'object' ? options : {};
  const raw = [...text(query)].slice(0, 256).join('');
  if (!raw) return { status: 'invalid', code: '', receiptRef: '' };
  const queryCode = normalizeVerificationCode(raw);
  const queryRef = canonicalRef(raw);
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') continue;
    for (const bill of Array.isArray(field(customer, 'bills')) ? field(customer, 'bills') : []) {
      if (!bill || typeof bill !== 'object') continue;
      for (const payment of Array.isArray(field(bill, 'payments')) ? field(bill, 'payments') : []) {
        if (!payment || typeof payment !== 'object') continue;
        const receiptRef = receiptRefForPayment(customer, bill, payment, deriveReceiptNumber);
        if (!receiptRef) continue;
        const code = receiptVerificationCode({
          receiptId: receiptRef,
          customerId: customerIdString(customer),
          amountPaid: field(payment, 'amount'),
          date: field(payment, 'date')
        });
        const codeMatch = !!queryCode && queryCode === normalizeVerificationCode(code);
        const refMatch = !!queryRef && queryRef === canonicalRef(receiptRef);
        if (!codeMatch && !refMatch) continue;
        let voided = false;
        try { voided = isVoidedPayment(payment) === true; } catch { voided = false; }
        const customerId = field(customer, 'id');
        const paymentId = field(payment, 'id');
        return {
          status: voided ? 'void' : 'verified',
          matchedBy: codeMatch ? 'code' : 'receipt',
          code,
          receiptRef,
          customerId: typeof customerId === 'string' || (typeof customerId === 'number' && Number.isFinite(customerId)) ? customerId : null,
          customerNumber: customerIdString(customer),
          customerName: cleanFact(field(customer, 'name')),
          billMonth: /^\d{4}-(?:0[1-9]|1[0-2])$/.test(foldDigits(text(field(bill, 'month')))) ? foldDigits(text(field(bill, 'month'))) : '',
          paymentId: typeof paymentId === 'string' || (typeof paymentId === 'number' && Number.isFinite(paymentId)) ? paymentId : null,
          paymentDate: validDate(field(payment, 'date')),
          amountPaid: strictAmount(field(payment, 'amount')),
          method: cleanFact(field(payment, 'method'), 40),
          voided,
          voidReason: voided ? cleanFact(field(payment, 'voidReason')) : ''
        };
      }
    }
  }
  return { status: 'not_found', code: queryCode ? formatVerificationCode(queryCode) : '', receiptRef: '' };
}

// ---------------------------------------------------------------------
// Browser glue: the "Verify Receipt Code" dialog (markup in index.html,
// dialog surface from the shared .billing-modal rule → var(--modal-
// surface) in both themes). Follows the setupQrScannerModal pattern:
// thin DOM wiring over the pure lookup above; idempotent open/close.
// ---------------------------------------------------------------------

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const formatPkr = (value) => {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `PKR ${num.toLocaleString('en-PK')}`;
};

export function setupReceiptVerifyModal(getState, { onToast, deriveReceiptNumber } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('receiptVerifyModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  const form = $('receiptVerifyForm');
  const input = $('receiptVerifyInput');
  const resultEl = $('receiptVerifyResult');
  const closeBtn = $('receiptVerifyCloseBtn');

  const toast = (msg, opts) => {
    if (typeof onToast === 'function') onToast(msg, opts);
  };

  const getCustomers = () => {
    try {
      const state = typeof getState === 'function' ? getState() : null;
      return Array.isArray(state?.customers) ? state.customers : [];
    } catch {
      return [];
    }
  };

  const renderResult = (result) => {
    if (!resultEl) return;
    if (!result) {
      resultEl.hidden = true;
      resultEl.innerHTML = '';
      resultEl.className = 'receipt-verify-result';
      return;
    }
    const lines = [];
    if (result.status === 'verified') lines.push(`<p class="receipt-verify-headline">${escapeHtml(t('rverify_genuine'))}</p>`);
    else if (result.status === 'void') lines.push(`<p class="receipt-verify-headline">${escapeHtml(t('rverify_void'))}</p>`);
    else if (result.status === 'not_found') lines.push(`<p class="receipt-verify-headline">${escapeHtml(t('rverify_not_found'))}</p>`);
    else lines.push(`<p class="receipt-verify-headline">${escapeHtml(t('rverify_invalid'))}</p>`);
    if (result.status === 'verified' || result.status === 'void') {
      const who = result.customerName
        ? `${escapeHtml(result.customerName)}${result.customerNumber ? ` (#${escapeHtml(result.customerNumber)})` : ''}`
        : '—';
      lines.push(`<dl class="receipt-verify-facts">`
        + `<div><dt>${escapeHtml(t('rverify_customer'))}</dt><dd>${who}</dd></div>`
        + `<div><dt>${escapeHtml(t('rverify_amount'))}</dt><dd>${escapeHtml(result.amountPaid === null ? '—' : formatPkr(result.amountPaid))}</dd></div>`
        + `<div><dt>${escapeHtml(t('rverify_date'))}</dt><dd>${escapeHtml(result.paymentDate || '—')}</dd></div>`
        + `<div><dt>${escapeHtml(t('rverify_receipt_no'))}</dt><dd>${escapeHtml(result.receiptRef)}</dd></div>`
        + `<div><dt>${escapeHtml(t('rverify_code_label'))}</dt><dd>${escapeHtml(verificationStampText(result.code))}</dd></div>`
        + (result.voidReason ? `<div><dt>${escapeHtml(t('rverify_void_reason'))}</dt><dd>${escapeHtml(result.voidReason)}</dd></div>` : '')
        + `</dl>`);
    }
    resultEl.className = `receipt-verify-result receipt-verify-result--${result.status}`;
    resultEl.innerHTML = lines.join('');
    resultEl.hidden = false;
  };

  const runLookup = () => {
    const result = lookupReceiptVerification(getCustomers(), input?.value ?? '', { deriveReceiptNumber });
    renderResult(result);
    return result;
  };

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    runLookup();
  });
  closeBtn?.addEventListener('click', () => {
    if (typeof dialog.close === 'function') dialog.close();
  });
  dialog.addEventListener('close', () => renderResult(null));

  return {
    open() {
      renderResult(null);
      if (input) input.value = '';
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      if (input && typeof input.focus === 'function') input.focus();
    },
    close() {
      if (typeof dialog.close === 'function') dialog.close();
    },
    // Exposed for tests / other surfaces: run the lookup for a query
    // string without simulating the form.
    verify(query) {
      if (input) input.value = String(query ?? '');
      return runLookup();
    },
    toast
  };
}
