// Transaction overpayment choice (Plan 386): when the amount typed
// at entry exceeds the customer's dues, the operator is offered one
// explicit choice for the extra — keep it as an advance toward
// future bills, or hold it as a credit balance — and the choice is
// recorded with the transaction. It offers the choice only and it
// applies nothing automatically: choosing "advance" creates no
// advance record of its own and choosing "credit" touches no
// credit-balance record; the advance and credit-balance mechanisms
// (Plans 101 and 103) stay exactly as they are, and no bill,
// payment, or past total changes because a choice was recorded.
//
// The choice rides the payment itself (the same field the payment
// validator keeps), so it needs no store of its own: the record is
// the choice. A payment that does not exceed the dues records no
// choice — the validator is given the dues at entry time and keeps
// the choice only when the amount strictly exceeds them, and a
// choice offered on a payment that does not exceed the dues stores
// nothing. The extra amount is the amount over the dues, in integer
// cents, PKR only, never converted.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Inputs are never mutated.

export const OVERPAYMENT_CHOICES = Object.freeze(['advance', 'credit']);

function foldOverpaymentChoice(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim().toLowerCase()
    : '';
}
const STRIP_RE = /[\u0000-\u001f\u007f\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
function readField(obj, key) { try { return obj?.[key]; } catch { return undefined; } }
function cleanText(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const s = value.replace(STRIP_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  return s || fallback;
}
function safeFormat(formatAmount, fallback, cents) {
  try {
    if (typeof formatAmount !== 'function') return fallback(cents);
    const out = formatAmount(cents);
    if (typeof out !== 'string' && typeof out !== 'number') return fallback(cents);
    return cleanText(String(out), fallback(cents));
  } catch { return fallback(cents); }
}


/** True only for the two words the choice can ever be. */
export function isOverpaymentChoice(value) {
  return OVERPAYMENT_CHOICES.includes(foldOverpaymentChoice(value));
}

// Strict integer cents: a plain or grouped decimal (Urdu digits
// folded), never hex/exponent/array/object coercion, never unsafe.
function finiteCents(value, exact = false) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || (exact && !Number.isInteger(value))) return null;
    const cents = Math.round(value);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  if (typeof value !== 'string') return null;
  const s = value.normalize('NFKC').replace(STRIP_RE, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (!/^[+-]?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return null;
  if (exact && s.includes('.')) return null;
  const cents = Math.round(Number(s.replace(/,/g, '')));
  return Number.isSafeInteger(cents) ? cents : null;
}


/**
 * The extra over the dues, in integer cents, or 0 when the amount
 * does not exceed the dues. Dues and amount are both integer cents;
 * anything that is not a number counts as no extra.
 */
export function overpaymentExtraCents(duesCents, amountCents) {
  const dues = finiteCents(duesCents, true);
  const amount = finiteCents(amountCents, true);
  if (dues === null || amount === null || dues < 0) return 0;
  return Math.max(0, amount - dues);
}

/**
 * Defensive reader: the choice a payment carries, or null. Only a
 * well-formed record counts — a valid choice word and a positive
 * integer extra — so a damaged record reads as no choice.
 */
export function overpaymentChoiceOf(payment) {
  const raw = readField(payment, 'overpaymentChoice');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const choice = foldOverpaymentChoice(readField(raw, 'choice'));
  if (!OVERPAYMENT_CHOICES.includes(choice)) return null;
  const extraCents = finiteCents(readField(raw, 'extraCents'), true);
  if (extraCents === null || extraCents <= 0) return null;
  return { choice, extraCents };
}

/**
 * Normalize one overpayment choice. With the dues known (the entry
 * form passes them), the choice is kept only when the amount
 * strictly exceeds the dues, and the recorded extra is the amount
 * over the dues — a choice on a payment that does not exceed the
 * dues stores nothing, and a missing or unknown choice stores
 * nothing too (the choice is offered, never invented). Without the
 * dues (a correction carrying the choice the payment already has),
 * a choice that is already a well-formed record is kept as-is, so
 * a correction never silently strips it; a bare word with no dues
 * to check against stores nothing.
 */
export function normalizeOverpaymentChoice(raw, duesCents, amountCents) {
  const dues = finiteCents(duesCents, true);
  if (duesCents !== undefined && duesCents !== null && dues === null) return null;
  if (dues !== null) {
    const extraCents = overpaymentExtraCents(dues, amountCents);
    if (extraCents <= 0) return null;
    const choice = foldOverpaymentChoice(raw && typeof raw === 'object' ? readField(raw, 'choice') : raw);
    if (!OVERPAYMENT_CHOICES.includes(choice)) return null;
    return { choice, extraCents };
  }
  return overpaymentChoiceOf({ overpaymentChoice: raw });
}

const OVERPAYMENT_CHOICE_LABELS_DEFAULT = {
  extra: 'Extra',
  advance: 'as advance',
  credit: 'held as credit',
};

function overpaymentChoiceLabels(labels) {
  return {
    extra: cleanText(readField(labels, 'extra'), OVERPAYMENT_CHOICE_LABELS_DEFAULT.extra),
    advance: cleanText(readField(labels, 'advance'), OVERPAYMENT_CHOICE_LABELS_DEFAULT.advance),
    credit: cleanText(readField(labels, 'credit'), OVERPAYMENT_CHOICE_LABELS_DEFAULT.credit),
  };
}

function formatOverpaymentAmountDefault(cents) {
  const rupees = cents / 100;
  return `PKR ${rupees.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/**
 * The choice in plain words: "Extra PKR 500 as advance" or
 * "Extra PKR 500 held as credit", or '' when the payment carries
 * no choice. Unescaped — callers must escape before inserting
 * into HTML.
 */
export function overpaymentChoiceLineText(choice, labels = {}, formatAmount = formatOverpaymentAmountDefault) {
  const normalized = overpaymentChoiceOf({ overpaymentChoice: choice });
  if (!normalized) return '';
  const merged = overpaymentChoiceLabels(labels);
  const how = normalized.choice === 'advance' ? merged.advance : merged.credit;
  return `${merged.extra} ${safeFormat(formatAmount, formatOverpaymentAmountDefault, normalized.extraCents)} ${how}`;
}

function escapeOverpaymentChoiceHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The choice as it appears beside a transaction: a ' · …' suffix
 * for the payment-meta line, or '' when the payment carries no
 * choice, so a transaction without one shows the customer only.
 * The choice words themselves are folded to two fixed values, and
 * the caller-supplied labels are always escaped.
 */
export function overpaymentChoiceMarkup(payment, labels = {}, formatAmount = formatOverpaymentAmountDefault) {
  const text = overpaymentChoiceLineText(readField(payment, 'overpaymentChoice'), labels, formatAmount);
  return text ? ` · ${escapeOverpaymentChoiceHtml(text)}` : '';
}
