// Plan 382 — Save confirmation summary before posting.
//
// A payment posts the moment Save is tapped, so a wrong customer, a
// wrong amount, or a wrong method is discovered only after it is
// already in the ledger. This module builds the one calm review
// summary the operator sees BEFORE the payment posts: customer name
// and mohalla, amount in digits and words, method, and which bill
// the payment settles — plus the second leg when the payment is
// split across two methods, and the excess over the dues (with the
// disposition picked for it) when the payment exceeds them.
//
// This module confirms ONLY. It posts nothing, reserves nothing,
// and changes no bill, payment, or customer record by itself: it is
// a read-only view of the entry form's own figures, built by the
// caller from the values already on the form. The caller shows the
// summary, waits for an explicit confirm step, and only then runs
// the existing save flow; going back returns to the form with the
// entries intact, and cancelling posts nothing.
//
// What this module is NOT, stated plainly:
//   - It is not the post-save confirmation drafts: those are written
//     AFTER a payment is recorded, to tell the customer their money
//     arrived. This summary is shown BEFORE anything is recorded,
//     and it is never sent anywhere.
//   - It is not a service-change draft: it confirms no package, move,
//     or pause — only the payment about to be posted.
//   - It is not a bill preview: it prices nothing and estimates
//     nothing. Every figure comes from the entry form itself, so the
//     summary's figures match the form exactly on the same fixture.
//   - It never reads storage, the clock, or the network, never
//     imports another module, and never mutates an input. A month is
//     always caller-supplied and strictly YYYY-MM; anything else has
//     no summary at all.
//
// An advance payment settles no bill: its "Settles" line names the
// advance target month instead, so the operator sees the money is
// recorded as advance credit, not against the current bill.

export const SAVE_CONFIRMATION_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const STRICT_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

const STRIP_RE = /[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\u034f\ufe0f\u061d\u180e\u2065]/g;
// Re-audit (slot3-qc-1346): tatweel, soft hyphen and the Arabic letter
// mark sit INSIDE a word, so they drop outright — a space would split
// a disguised placeholder into two innocent-looking halves.
const DROP_RE = /[\u00ad\u061c\u0640\u2066-\u2069]/g;
function readField(obj, key) { try { return obj?.[key]; } catch { return undefined; } }

// Free text only: a damaged object/array/boolean is no text at all,
// never "[object Object]"; newline/bidi forge marks are stripped and
// fullwidth spellings fold to plain letters. The cap counts code
// points, so it can never slice a surrogate pair in half.
function cappedText(value, cap) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const clean = String(value).normalize('NFKC').replace(DROP_RE, '')
    .replace(STRIP_RE, ' ').replace(/\s+/g, ' ').trim();
  return [...clean].slice(0, cap).join('').trim();
}

// A placeholder is no customer, no method and no mohalla, however it
// is disguised — fullwidth, tatweel, soft hyphen, isolate or Urdu.
const SCS_PLACEHOLDERS = new Set(['', '-', '--', '—', '–', 'n/a', 'na', 'n.a.', 'unknown', 'not set', 'not-set', 'tbd', 'null', 'undefined', 'none', 'false', 'نامعلوم', 'not recorded', 'not recorded yet', 'not yet recorded', 'to be confirmed', 'yet to be confirmed', 'pending verification', 'awaiting confirmation', 'not available', 'not applicable', 'not provided', 'not entered', 'not known', 'not given', 'no data', 'no record', 'tbc', 'pending']);
function scsUnwrap(value) {
  let out = value;
  for (let i = 0; i < 2; i++) {
    const match = /^\[(.+)\]$|^\((.+)\)$/.exec(out);
    if (!match) break;
    out = (match[1] ?? match[2]).trim();
  }
  return out;
}
function scsPlaceholderKey(value) {
  return scsUnwrap(cappedText(value, 400)).normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u0640\u00AD\u200C\u200D]/g, '').toLowerCase()
    .replace(/^[\s\[\](){}<>*_\-.!?:;'\u2018\u2019\u201C\u201D]+/, '')
    .replace(/[\s\[\](){}<>*_\-.!?:;'\u2018\u2019\u201C\u201D]+$/, '').trim();
}
function scsPick(obj, ...keys) {
  for (const key of keys) {
    const value = readField(obj, key);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}
function scsFoldDigits(value) {
  const blocks = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xED0, 0x1040, 0x17E0, 0x1810, 0xFF10];
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u0ED0-\u0ED9\u1040-\u1049\u17E0-\u17E9\u1810-\u1819\uFF10-\uFF19]/g,
    ch => String(ch.charCodeAt(0) - blocks.find(start => ch.charCodeAt(0) >= start && ch.charCodeAt(0) <= start + 9)));
}
function scsIdKey(value) {
  const key = scsFoldDigits(cappedText(value, 100)).replace(/\s+/g, '').toLowerCase()
    .replace(/^#+/, '').replace(/,/g, '').replace(/\.0+$/, '');
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}
function scsCustomerId(value) {
  const clean = placeholderFree(value, 100);
  const key = scsIdKey(clean);
  if (!key || key === '0' || /^-\d+$/.test(key)) return '';
  return clean;
}
function nameText(value, cap) {
  return typeof value === 'string' ? placeholderFree(value, cap) : '';
}
function placeholderFree(value, cap) {
  const clean = scsUnwrap(cappedText(value, cap)).replace(/[.!?;:,]+$/, '').trim();
  return SCS_PLACEHOLDERS.has(scsPlaceholderKey(clean)) ? '' : clean;
}

// A gone record confirms nothing: a voided, deleted, archived,
// cancelled or inactive payment/customer has no summary to show,
// however the status is spelled.
const SCS_GONE = new Set(['void', 'voided', 'deleted', 'archived', 'cancelled', 'canceled', 'gone', 'inactive', 'removed', 'closed']);
function goneRecord(obj) {
  for (const field of ['status', 'customerStatus', 'paymentStatus', 'state', 'lifecycle']) {
    const key = cappedText(readField(obj, field), 60).toLowerCase().replace(/[^a-z]/g, '');
    if (SCS_GONE.has(key)) return true;
  }
  for (const field of ['voided', 'deleted', 'archived', 'gone', 'inactive', 'isDeleted', 'isArchived', 'is_deleted', 'is_archived']) {
    const value = readField(obj, field);
    if (value === true || value === 1) return true;
    if (typeof value === 'string' && ['true', 'yes', 'y'].includes(scsPlaceholderKey(value))) return true;
  }
  for (const field of ['deletedAt', 'archivedAt', 'deleted_at', 'archived_at']) {
    const when = readField(obj, field);
    if (when && !SCS_PLACEHOLDERS.has(scsPlaceholderKey(when))) return true;
  }
  return false;
}

// No single collection this app confirms exceeds ten crore rupees;
// beyond that the figure is damaged, not a payment.
const SCS_MAX_AMOUNT = 100000000;

// Strict amount: a plain or grouped decimal (Urdu digits folded),
// never boolean/hex/exponent/array/object coercion, never unsafe.
function strictAmount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    // Paisa-exact only: a sub-paisa figure would display rounded, so
    // the operator would confirm a different amount than is recorded.
    const cents = Math.round(value * 100);
    return Number.isSafeInteger(cents) && Math.abs(value * 100 - cents) < 1e-9 ? value : null;
  }
  if (typeof value !== 'string') return null;
  let text = scsFoldDigits(value.normalize('NFKC').replace(DROP_RE, '').replace(STRIP_RE, ''))
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.')
    .replace(/[\u2212\u2010-\u2015]/g, '-').trim();
  text = scsUnwrap(text).replace(/^(?:pkr|rs\.?|rupees)\s*/i, '').trim();
  // Western grouping (1,000,000) and lakh grouping (10,00,000) are
  // both read; a malformed grouping is refused, never guessed, and
  // never more than two decimal places (paisa-exact).
  if (!/^[+-]?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  return Number.isFinite(amount) && Math.abs(amount) <= Number.MAX_SAFE_INTEGER ? amount : null;
}

function amountDigits(amount) {
  const value = strictAmount(amount);
  const safe = value === null ? 0 : value;
  return `PKR ${safe.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function canonicalMonth(month) {
  if (typeof month !== 'string') return '';
  const text = scsUnwrap(scsFoldDigits(month.normalize('NFKC').replace(DROP_RE, '').replace(STRIP_RE, ''))
    .replace(/[\u2212\u2010-\u2015]/g, '-').replace(/\s*-\s*/g, '-').trim());
  if (!STRICT_MONTH.test(text)) return '';
  const year = Number(text.slice(0, 4));
  return year >= 2000 && year <= 2100 ? text : '';
}

/**
 * The bill-month label for a strict YYYY-MM month: "November 2026".
 * Anything that is not a strict YYYY-MM month has no label at all.
 */
export function saveConfirmationMonthLabel(month) {
  const canonical = canonicalMonth(month);
  if (canonical === '') return '';
  const year = Number(canonical.slice(0, 4));
  const index = Number(canonical.slice(5, 7)) - 1;
  return `${SAVE_CONFIRMATION_MONTH_NAMES[index]} ${year}`;
}

function normalizeLeg(leg) {
  if (!leg || typeof leg !== 'object' || Array.isArray(leg)) return null;
  const amount = strictAmount(scsPick(leg, 'amount', 'value', 'legAmount', 'leg_amount'));
  if (amount === null || amount <= 0 || amount > SCS_MAX_AMOUNT) return null;
  const rawMethod = scsPick(leg, 'method', 'paymentMethod', 'payment_method');
  const method = typeof rawMethod === 'string' ? placeholderFree(rawMethod, 60) : '';
  if (method === '') return null;
  return {
    amount,
    amountWords: placeholderFree(scsPick(leg, 'amountWords', 'amount_words', 'words'), 400),
    method,
  };
}

// Plan 630: the disposition picked for the excess over the dues —
// 'advance' or 'credit', '' when none is picked yet (or the value is
// not one of the two words). Kept local so this module stays pure
// and import-free, like the rest of its normalization.
function foldOverpaymentChoice(value) {
  const choice = typeof value === 'string' ? scsPlaceholderKey(value) : '';
  return choice === 'advance' || choice === 'credit' ? choice : '';
}

/**
 * The normalized summary for one about-to-be-posted payment, or null
 * when the entry has nothing worth confirming (no customer, no
 * positive amount, no method, or no strict bill month — an advance
 * needs a strict advance target month instead). Normalization trims
 * and caps the free text, folds the month into its display label,
 * and keeps the caller's amount-in-words exactly as given.
 */
export function normalizeSaveConfirmationSummary(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (goneRecord(input)) return null;
  const customerName = nameText(scsPick(input, 'customerName', 'customer_name', 'customer'), 100);
  if (customerName === '') return null;
  const amount = strictAmount(readField(input, 'amount'));
  if (amount === null || amount <= 0 || amount > SCS_MAX_AMOUNT) return null;
  const method = nameText(scsPick(input, 'method', 'paymentMethod', 'payment_method'), 60);
  if (method === '') return null;
  const rawAdvance = scsPick(input, 'advance', 'isAdvance', 'is_advance');
  const advance = rawAdvance === true || rawAdvance === 1
    || (typeof rawAdvance === 'string' && ['true', 'yes', 'y', '1'].includes(scsPlaceholderKey(rawAdvance)));
  let billLabel = '';
  let advanceTargetMonth = '';
  if (advance) {
    advanceTargetMonth = canonicalMonth(scsPick(input, 'advanceTargetMonth', 'advance_target_month', 'advanceMonth', 'advance_month'));
    const label = saveConfirmationMonthLabel(advanceTargetMonth);
    if (label === '') return null;
    billLabel = `Advance credit for ${label}`;
  } else {
    const label = saveConfirmationMonthLabel(scsPick(input, 'billMonth', 'bill_month', 'month'));
    if (label === '') return null;
    billLabel = `${label} bill`;
  }
  const legs = [];
  const rawLegsValue = scsPick(input, 'legs', 'splitLegs', 'split_legs');
  const rawLegs = (rawLegsValue && typeof rawLegsValue === 'object' && !Array.isArray(rawLegsValue))
    ? [rawLegsValue] : rawLegsValue;
  if (rawLegs !== undefined && !Array.isArray(rawLegs)) return null;
  if (Array.isArray(rawLegs)) {
    // A damaged leg row (a throwing element) is no summary at all,
    // never a crash on the confirm step.
    let legCount = 0;
    try { legCount = rawLegs.length; } catch { return null; }
    for (let i = 0; i < legCount; i += 1) {
      let leg;
      try { leg = rawLegs[i]; } catch { return null; }
      const normalized = normalizeLeg(leg);
      if (!normalized) return null;
      const legKey = JSON.stringify([normalized.amount, scsPlaceholderKey(normalized.method), scsPlaceholderKey(normalized.amountWords)]);
      if (!legs.some((item) => JSON.stringify([item.amount, scsPlaceholderKey(item.method), scsPlaceholderKey(item.amountWords)]) === legKey)) legs.push(normalized);
    }
    if (amount + legs.reduce((sum, leg) => sum + leg.amount, 0) > SCS_MAX_AMOUNT) return null;
  }
  // Plan 630: the excess over the dues, in integer cents, and the
  // disposition picked for it. A choice on a payment that does not
  // exceed the dues stores nothing — the choice is offered, never
  // invented — so a zero extra forces the choice to ''. A non-number
  // extra counts as no extra.
  const rawExtra = strictAmount(scsPick(input, 'overpaymentExtraCents', 'overpayment_extra_cents'));
  // Whole cents only, and never more than the payment itself: a
  // fractional or larger-than-the-payment extra is a forged figure.
  const overpaymentExtraCents = rawExtra !== null && Number.isInteger(rawExtra)
    && rawExtra > 0 && rawExtra <= amount * 100 ? rawExtra : 0;
  const overpaymentChoice = overpaymentExtraCents > 0
    ? foldOverpaymentChoice(scsPick(input, 'overpaymentChoice', 'overpayment_choice'))
    : '';
  return {
    customerId: scsCustomerId(scsPick(input, 'customerId', 'customer_id')),
    customerName,
    mohalla: placeholderFree(scsPick(input, 'mohalla', 'area'), 60) || 'Unassigned',
    amount,
    amountWords: placeholderFree(scsPick(input, 'amountWords', 'amount_words'), 400),
    method,
    billMonth: advance ? '' : canonicalMonth(scsPick(input, 'billMonth', 'bill_month', 'month')),
    billLabel,
    advance,
    advanceTargetMonth,
    legs,
    paymentDate: /^\d{4}-\d{2}-\d{2}$/.test(String(scsPick(input, 'paymentDate', 'payment_date') ?? '')) ? String(scsPick(input, 'paymentDate', 'payment_date')) : '',
    overpaymentExtraCents,
    overpaymentChoice,
  };
}

/**
 * The summary as display lines, in the order the operator reads
 * them: customer, mohalla, amount in digits, amount in words, then
 * the excess over the dues when the payment exceeds them, method,
 * then which bill the payment settles. A split payment
 * adds one block per extra leg after the method line, plus one Split
 * total row (leg 1 + every extra leg), so the summary always shows
 * every figure the save will record and the operator checks the
 * split against the dues without adding in their head.
 */
export function saveConfirmationSummaryLines(summary) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return [];
  if (goneRecord(summary)) return [];
  const customerName = nameText(scsPick(summary, 'customerName', 'customer_name', 'customer'), 100);
  const amount = strictAmount(readField(summary, 'amount'));
  const method = nameText(scsPick(summary, 'method', 'paymentMethod', 'payment_method'), 60);
  const billLabel = placeholderFree(readField(summary, 'billLabel'), 120);
  if (customerName === '' || amount === null || amount <= 0 || amount > SCS_MAX_AMOUNT || method === '' || billLabel === '') return [];
  const amountWords = placeholderFree(scsPick(summary, 'amountWords', 'amount_words'), 400);
  const lines = [
    { label: 'Customer', value: customerName },
    { label: 'Mohalla', value: placeholderFree(scsPick(summary, 'mohalla', 'area'), 60) || 'Unassigned' },
    { label: 'Amount', value: amountDigits(amount) },
  ];
  if (amountWords) {
    lines.push({ label: 'Amount in words', value: amountWords });
  }
  // Plan 630: the excess over the dues — shown only when the payment
  // exceeds the payable total — with the disposition picked for it,
  // so the operator confirms the exact figures including the extra
  // before it becomes credit. The choice reads as the history line
  // does ("as advance" / "held as credit"); no radio picked yet
  // reads "(not chosen)" — the choice is optional, never invented.
  const rawExtra = strictAmount(scsPick(summary, 'overpaymentExtraCents', 'overpayment_extra_cents'));
  if (rawExtra !== null && Number.isInteger(rawExtra) && rawExtra > 0 && rawExtra <= amount * 100) {
    const picked = foldOverpaymentChoice(scsPick(summary, 'overpaymentChoice', 'overpayment_choice'));
    const choice = picked === 'advance'
      ? ' as advance'
      : picked === 'credit'
        ? ' held as credit'
        : ' (not chosen)';
    lines.push({
      label: 'Extra over dues',
      value: `${amountDigits(rawExtra / 100)}${choice}`,
    });
  }
  const paymentDate = String(scsPick(summary, 'paymentDate', 'payment_date') ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) lines.push({ label: 'Payment date', value: paymentDate });
  lines.push({ label: 'Method', value: method });
  const rawLegsValue = scsPick(summary, 'legs', 'splitLegs', 'split_legs');
  const rawLegs = (rawLegsValue && typeof rawLegsValue === 'object' && !Array.isArray(rawLegsValue))
    ? [rawLegsValue] : rawLegsValue;
  const legs = [];
  if (Array.isArray(rawLegs)) {
    let legCount = 0;
    try { legCount = rawLegs.length; } catch { legCount = 0; }
    for (let i = 0; i < legCount; i += 1) {
      let leg;
      try { leg = rawLegs[i]; } catch { continue; }
      const normalized = normalizeLeg(leg);
      if (normalized) {
        const legKey = JSON.stringify([normalized.amount, scsPlaceholderKey(normalized.method), scsPlaceholderKey(normalized.amountWords)]);
        if (!legs.some((item) => JSON.stringify([item.amount, scsPlaceholderKey(item.method), scsPlaceholderKey(item.amountWords)]) === legKey)) legs.push(normalized);
      }
    }
    if (legs.length && amount + legs.reduce((sum, leg) => sum + leg.amount, 0) > SCS_MAX_AMOUNT) return [];
  }
  for (let i = 0; i < legs.length; i += 1) {
    const leg = legs[i];
    const legNo = i + 2;
    lines.push({ label: `Leg ${legNo} amount`, value: amountDigits(leg.amount) });
    if (leg.amountWords) {
      lines.push({ label: `Leg ${legNo} amount in words`, value: leg.amountWords });
    }
    lines.push({ label: `Leg ${legNo} method`, value: leg.method });
  }
  // Plan 533: the split total row — leg 1 (the Amount line above)
  // plus every extra leg — shown only when the payment is split, so
  // a single payment keeps exactly the lines it had. The legs are
  // normalized already (positive finite amounts), so the sum needs
  // no further guarding here.
  if (legs.length > 0) {
    summary = { amount, legs };
    const splitTotal = summary.amount + summary.legs.reduce((sum, leg) => sum + leg.amount, 0);
    if (splitTotal <= SCS_MAX_AMOUNT) {
      lines.push({ label: 'Split total', value: amountDigits(splitTotal) });
    }
  }
  lines.push({ label: 'Settles', value: billLabel });
  return lines;
}

/**
 * The summary as escaped HTML for the confirmation panel, or ''
 * when there is no summary to show. Every value is escaped, so a
 * name typed on the form can never break out of the panel.
 */
export function saveConfirmationSummaryHtml(summary) {
  const lines = saveConfirmationSummaryLines(summary);
  if (lines.length === 0) return '';
  const rows = lines.map((line) => (
    `<dt>${escapeHtml(line.label)}</dt><dd>${escapeHtml(line.value)}</dd>`
  )).join('');
  return `<dl class="scs-summary">${rows}</dl>`;
}

/**
 * The stable key for one summary: the operator's Confirm step arms
 * exactly this key, and the save flow posts only when the form's
 * current summary still carries the same key. Any edit after the
 * summary was shown — a changed amount, method, month, or customer
 * — produces a different key, so the summary is shown again with
 * the new figures instead of posting the old ones.
 */
function canonicalKeyValue(value, keyName) {
  if ((keyName === 'customerId' || keyName === 'customer_id')
    && (typeof value === 'string' || typeof value === 'number')) return scsIdKey(value);
  if (Array.isArray(value)) return value.map((item) => canonicalKeyValue(item));
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      const item = readField(value, key);
      if (item !== undefined) out[key] = canonicalKeyValue(item, key);
    }
    return out;
  }
  return value;
}

export function saveConfirmationSummaryKey(summary) {
  if (!summary || typeof summary !== 'object') return '';
  try { return JSON.stringify(canonicalKeyValue(summary)) || ''; } catch { return ''; }
}
