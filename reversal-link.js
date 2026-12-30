// Transaction reversal link (Plan 384): one reversal link record —
// the original transaction, the reversing entry, the reason, the
// date, and the operator — where the reversing entry is a normal
// negative entry linked by reference. It reverses through the link
// only and it never deletes the original: the original transaction
// stays visible and unchanged, and no other bill, payment, or past
// total changes because a link was recorded.
//
// The link rides the reversing payment itself (the same field the
// payment validator keeps), so it needs no store of its own: the
// record is the link. The original shows its reversal and the
// reversal shows its original, resolved by scanning the customer's
// payments — the original itself is never written to. A transaction
// without a link either way shows the customer only.
//
// This is a link, not an edit and not a void: the payment-correction
// path that rewrites a payment's figures is a different mechanism,
// the quick undo that deletes a just-made payment is a different
// mechanism, the void audit that freezes a settled receipt is a
// different mechanism, and the bill-correction workflow (wrong bill
// to reversing entry plus corrected bill) and its approval trail are
// bill mechanisms, not this transaction link. None of those is
// opened or rewritten here.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Inputs are never mutated.

export const REVERSAL_LINK_REASON_MAX_LENGTH = 200;
export const REVERSAL_LINK_OPERATOR_MAX_LENGTH = 60;

const REVERSAL_LINK_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function cleanReversalLinkText(value) {
  // Bidi override/isolate controls are stripped too: stored words must
  // not reorder the printed line around the receipt reference.
  return typeof value === 'string'
    ? value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/[\u0640\uFE00-\uFE0F\u202A-\u202E\u2066-\u2069]/g, '').trim()
    : '';
}

// Urdu/Arabic-Indic and fullwidth digits fold to ASCII on both sides, and
// grouped figures ('1,500', '1 500', '-۱,۵۰۰', '-１５００ Rs') parse as the
// same amount. Hex and scientific spellings are never money.
function foldReversalDigits(value) {
  return String(value ?? '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return String(code - (code >= 0xFF10 ? 0xFF10 : code >= 0x06F0 ? 0x06F0 : 0x0660));
    })
    .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\uFF0D/g, '-');
}
function parseReversalAmount(value) {
  if (typeof value === 'boolean' || value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = foldReversalDigits(value).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr)$/i, '')
    .replace(/[\s,\u066C]/g, '').replace(/\u066B/g, '.').trim();
  if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  return Number(cleaned);
}
// Compound placeholders ('(unknown)', 'not-set!', 'N/A.') name nothing;
// Urdu-script words are never placeholders.
const REVERSAL_PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'undefined', 'unknown', 'none', 'notset', 'notavailable', 'dash', 'blank', 'empty']);
function isReversalPlaceholder(value) {
  const text = cleanReversalLinkText(value);
  if (/[\u0627-\u064A\u066E-\u06D3]/.test(text)) return false;
  if (['-', '--', '\u2014', '\u2013', '.', '...'].includes(text)) return true;
  return REVERSAL_PLACEHOLDER_KEYS.has(text.toLowerCase().replace(/[^a-z0-9]/g, ''));
}
// Canonical id, kept apart from the stored spelling: numeric 001, 1 and
// ００１ are the same payment; a placeholder id names no payment at all.
function canonicalReversalId(value) {
  const id = foldReversalDigits(String(value ?? '')).trim();
  if (isReversalPlaceholder(id)) return '';
  return /^\d+$/.test(id) ? String(Number(id)) : id;
}
function cleanReversalWords(value) {
  const words = cleanReversalLinkText(value);
  return isReversalPlaceholder(words) ? '' : words;
}
const canonicalReversalWord = (value) => cleanReversalLinkText(value).toLowerCase().replace(/[^a-z]/g, '');
// A voided reversing entry reverses nothing, however the void is spelled
// (voided flag, status/state, deleted stamp); 'false'/'0'/'nahi' stay live.
// Batch30 QC: 'void'/'voided' flag spellings join the canonical set
// (payment-void-audit isVoidedPayment) — a 'voided'-spelled reversal
// used to net its original away; 'haan'/'nahi' qaida barqarar.
function reversalEntryVoided(payment) {
  if (payment.voided === true || payment.voided === 1) return true;
  if (['true', 'yes', 'y', '1', 'void', 'voided', 'haan'].includes(canonicalReversalWord(payment.voided) || String(payment.voided ?? '').trim().toLowerCase())) return true;
  if (['voided', 'deleted', 'archived', 'cancelled', 'canceled'].includes(canonicalReversalWord(payment.status ?? payment.state))) return true;
  const deletedAt = cleanReversalWords(payment.deletedAt ?? payment.voidedAt);
  return Boolean(deletedAt) && !['false', 'nahi', 'no'].includes(canonicalReversalWord(deletedAt));
}
// Stored date spellings (2026.12.19, a datetime stamp) read as the
// canonical day; isStrictReversalLinkDate stays strict.
function storedReversalDate(value) {
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(foldReversalDigits(cleanReversalLinkText(value)));
  if (!match) return '';
  const date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  return isStrictReversalLinkDate(date) ? date : '';
}

function isReversalLinkLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictReversalLinkDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldReversalDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = REVERSAL_LINK_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isReversalLinkLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

/**
 * Normalize one reversal link record. A link needs its two
 * endpoints and a date: the original payment it reverses
 * (reversesPaymentId) and a strict date — the date supplied on the
 * link, else the fallback date (the reversing payment's own day).
 * A link with no original, or with a date that is neither strict
 * on the link nor strict as a fallback, is refused and reads as
 * null, never silently kept. The reason caps at 200 chars and the
 * operator at 60 (the same caps as the same-day correction note's
 * words and recorder); over-long text is cut, never stored raw.
 */
export function normalizeReversalLink(raw, fallbackDate) {
  try { return normalizeReversalLinkInner(raw, fallbackDate); } catch { return null; }
}
function normalizeReversalLinkInner(raw, fallbackDate) {
  if (!raw || typeof raw !== 'object') return null;
  const reversesPaymentId = canonicalReversalId(raw.reversesPaymentId);
  if (!reversesPaymentId) return null;
  const reason = cleanReversalWords(raw.reason).slice(0, REVERSAL_LINK_REASON_MAX_LENGTH);
  const operator = cleanReversalWords(raw.operator).slice(0, REVERSAL_LINK_OPERATOR_MAX_LENGTH);
  const date = storedReversalDate(raw.date) || storedReversalDate(fallbackDate);
  if (!date) return null;
  return {
    reversesPaymentId,
    ...(reason ? { reason } : {}),
    ...(operator ? { operator } : {}),
    date,
  };
}

/**
 * The reversal link on a payment record, or null when the payment
 * carries none. Reads the same field the payment validator keeps.
 * A genuine reversing entry is a negative entry: a payment whose
 * amount is not below zero reads as no link at all, so a damaged
 * or hand-edited record can never claim a reversal it did not
 * make. A link that points at the payment itself is refused the
 * same way — a payment never reverses itself.
 */
export function reversalLinkOf(payment) {
  try { return reversalLinkOfInner(payment); } catch { return null; }
}
function reversalLinkOfInner(payment) {
  if (!payment || typeof payment !== 'object') return null;
  const amount = parseReversalAmount(payment.amount);
  if (amount === null || amount >= 0) return null;
  if (reversalEntryVoided(payment)) return null;
  const link = normalizeReversalLink(payment.reversalLink, payment.date);
  if (!link) return null;
  if (link.reversesPaymentId === canonicalReversalId(payment.id)) return null;
  return link;
}

/** True when the payment is a genuine reversing entry (negative, linked). */
export function isReversalEntry(payment) {
  return reversalLinkOf(payment) !== null;
}

/**
 * The reversing entry for an original payment, found by scanning a
 * flat list of payments (one customer's bills, in any month) for
 * the entry whose link names the original — or null when no entry
 * reverses it. The original itself is never touched by the search.
 */
export function reversalEntryOf(originalPayment, payments) {
  if (!originalPayment || typeof originalPayment !== 'object' || !canonicalReversalId(originalPayment.id)) return null;
  const list = Array.isArray(payments) ? payments : [];
  return list.find((entry) => {
    try {
      return entry && typeof entry === 'object'
        && canonicalReversalId(entry.id) !== canonicalReversalId(originalPayment.id)
        && reversalLinkOf(entry)?.reversesPaymentId === canonicalReversalId(originalPayment.id);
    } catch { return false; }
  }) ?? null;
}

/**
 * The original payment a reversing entry reverses, found by
 * scanning a flat list of payments for the id its link names — or
 * null when the original is not among them (a damaged record
 * still shows its link, just without the original's receipt ref).
 */
export function originalEntryOf(reversalPayment, payments) {
  const link = reversalLinkOf(reversalPayment);
  if (!link) return null;
  const list = Array.isArray(payments) ? payments : [];
  return list.find((entry) => {
    try { return entry && typeof entry === 'object' && canonicalReversalId(entry.id) === link.reversesPaymentId; }
    catch { return false; }
  }) ?? null;
}

/**
 * The receipt reference printed for a payment: the payment's real
 * stored receipt number, else its permanent receipt number (the
 * same read the quick undo toast uses). Never derived or
 * fabricated — a payment carrying neither yields ''.
 */
export function reversalReceiptRef(payment) {
  // A blank or placeholder stored number falls back to the permanent
  // number; neither is ever fabricated.
  try {
    return canonicalReversalId(payment?.receiptNumber)
      || canonicalReversalId(payment?.permanentReceiptNumber);
  } catch { return ''; }
}

const REVERSAL_LINK_DEFAULT_LABELS = {
  reversedBy: 'Reversed by {ref}',
  reversedByUnknown: 'Reversed',
  reverses: 'Reverses {ref}',
  reversesUnknown: 'Reverses an earlier payment',
  by: 'by',
};

function reversalLinkLabels(labels = {}) {
  const merged = { ...REVERSAL_LINK_DEFAULT_LABELS };
  if (!labels || typeof labels !== 'object') return merged;
  for (const key of Object.keys(REVERSAL_LINK_DEFAULT_LABELS)) {
    if (typeof labels[key] === 'string' && cleanReversalWords(labels[key])) merged[key] = cleanReversalLinkText(labels[key]);
  }
  return merged;
}

/**
 * The link in plain words. Direction 'reversedBy' names the
 * reversal on the original's row ("Reversed by RCPT-… · {reason}
 * — by {operator}, {date}"); direction 'reverses' names the
 * original on the reversal's row ("Reverses RCPT-… · {reason} —
 * by {operator}, {date}"). When the counterpart's receipt ref is
 * unknown the head falls back to "Reversed" / "Reverses an
 * earlier payment" rather than printing a blank ref. Empty when
 * the link has nothing to say. The caller supplies labels (the
 * profile passes translated ones); the plain defaults are used
 * otherwise. The returned text is unescaped: callers that put it
 * in HTML must escape it, as the markup helper below does.
 */
export function reversalLinkLineText(link, counterpartRef = '', direction = 'reversedBy', labels = {}) {
  const normalized = normalizeReversalLink(link, link?.date);
  if (!normalized) return '';
  const merged = reversalLinkLabels(labels);
  const ref = isReversalPlaceholder(counterpartRef) ? '' : foldReversalDigits(String(counterpartRef ?? '')).trim();
  let head;
  if (canonicalReversalWord(direction) === 'reverses') {
    head = ref ? merged.reverses.replace('{ref}', ref) : merged.reversesUnknown;
  } else {
    head = ref ? merged.reversedBy.replace('{ref}', ref) : merged.reversedByUnknown;
  }
  let text = head;
  if (normalized.reason) text += ` · ${normalized.reason}`;
  const byDate = [normalized.operator ? `${merged.by} ${normalized.operator}` : '', normalized.date]
    .filter(Boolean).join(', ');
  if (byDate) text += ` — ${byDate}`;
  return text;
}

function escapeReversalLinkHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/**
 * The link as it appears beside a transaction: a ' · …' suffix
 * for the payment-meta line, or '' when the payment has no link
 * either way, so a transaction without one shows the customer
 * only. A reversing entry shows its original; any other payment
 * shows the entry that reverses it, when one exists. Every
 * user-entered word is always escaped.
 */
export function reversalLinkMarkup(payment, payments = [], labels = {}) {
  if (!payment || typeof payment !== 'object') return '';
  if (isReversalEntry(payment)) {
    const link = reversalLinkOf(payment);
    const original = originalEntryOf(payment, payments);
    const text = reversalLinkLineText(link, original ? reversalReceiptRef(original) : '', 'reverses', labels);
    return text ? ` · ${escapeReversalLinkHtml(text)}` : '';
  }
  const entry = reversalEntryOf(payment, payments);
  if (!entry) return '';
  const text = reversalLinkLineText(reversalLinkOf(entry), reversalReceiptRef(entry), 'reversedBy', labels);
  return text ? ` · ${escapeReversalLinkHtml(text)}` : '';
}

/**
 * The two entries' amounts together, in cents — the original plus
 * its reversing entry — or null when the pair is not a genuine
 * reversal pair (the second entry's link does not name the first).
 * A pair that nets to zero sums to exactly 0.
 */
export function reversalPairNetCents(originalPayment, reversalPayment) {
  if (!originalPayment || typeof originalPayment !== 'object') return null;
  const link = reversalLinkOf(reversalPayment);
  if (!link || link.reversesPaymentId !== canonicalReversalId(originalPayment.id)) return null;
  const original = parseReversalAmount(originalPayment.amount);
  const reversal = parseReversalAmount(reversalPayment.amount);
  if (original === null || reversal === null) return null;
  return Math.round(original * 100) + Math.round(reversal * 100);
}

/** True when the original and its reversing entry together net to exactly zero. */
export function reversalNetsToZero(originalPayment, reversalPayment) {
  return reversalPairNetCents(originalPayment, reversalPayment) === 0;
}
