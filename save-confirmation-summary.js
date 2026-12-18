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

const STRIP_RE = /[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;
function readField(obj, key) { try { return obj?.[key]; } catch { return undefined; } }

// Free text only: a damaged object/array/boolean is no text at all,
// never "[object Object]"; newline/bidi forge marks are stripped.
function cappedText(value, cap) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(STRIP_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, cap).trim();
}

// Strict amount: a plain or grouped decimal (Urdu digits folded),
// never boolean/hex/exponent/array/object coercion, never unsafe.
function strictAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.normalize('NFKC').replace(STRIP_RE, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim();
  if (!/^[+-]?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(text)) return null;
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
  const text = month.normalize('NFKC').replace(STRIP_RE, '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .trim();
  return STRICT_MONTH.test(text) ? text : '';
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
  const amount = strictAmount(readField(leg, 'amount'));
  if (amount === null || amount <= 0) return null;
  const method = cappedText(readField(leg, 'method'), 60);
  if (method === '') return null;
  return {
    amount,
    amountWords: cappedText(readField(leg, 'amountWords'), 400),
    method,
  };
}

// Plan 630: the disposition picked for the excess over the dues —
// 'advance' or 'credit', '' when none is picked yet (or the value is
// not one of the two words). Kept local so this module stays pure
// and import-free, like the rest of its normalization.
function foldOverpaymentChoice(value) {
  const choice = typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '').trim().toLowerCase()
    : '';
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
  if (!input || typeof input !== 'object') return null;
  const customerName = cappedText(readField(input, 'customerName'), 100);
  if (customerName === '') return null;
  const amount = strictAmount(readField(input, 'amount'));
  if (amount === null || amount <= 0) return null;
  const method = cappedText(readField(input, 'method'), 60);
  if (method === '') return null;
  const advance = readField(input, 'advance') === true;
  let billLabel = '';
  let advanceTargetMonth = '';
  if (advance) {
    advanceTargetMonth = canonicalMonth(readField(input, 'advanceTargetMonth'));
    const label = saveConfirmationMonthLabel(advanceTargetMonth);
    if (label === '') return null;
    billLabel = `Advance credit for ${label}`;
  } else {
    const label = saveConfirmationMonthLabel(readField(input, 'billMonth'));
    if (label === '') return null;
    billLabel = `${label} bill`;
  }
  const legs = [];
  const rawLegs = readField(input, 'legs');
  if (rawLegs !== undefined && !Array.isArray(rawLegs)) return null;
  if (Array.isArray(rawLegs)) {
    for (const leg of rawLegs) {
      const normalized = normalizeLeg(leg);
      if (!normalized) return null;
      legs.push(normalized);
    }
  }
  // Plan 630: the excess over the dues, in integer cents, and the
  // disposition picked for it. A choice on a payment that does not
  // exceed the dues stores nothing — the choice is offered, never
  // invented — so a zero extra forces the choice to ''. A non-number
  // extra counts as no extra.
  const rawExtra = strictAmount(readField(input, 'overpaymentExtraCents'));
  const overpaymentExtraCents = rawExtra === null ? 0 : Math.max(0, Math.round(rawExtra));
  const overpaymentChoice = overpaymentExtraCents > 0
    ? foldOverpaymentChoice(readField(input, 'overpaymentChoice'))
    : '';
  return {
    customerId: cappedText(readField(input, 'customerId'), 100),
    customerName,
    mohalla: cappedText(readField(input, 'mohalla'), 60) || 'Unassigned',
    amount,
    amountWords: cappedText(readField(input, 'amountWords'), 400),
    method,
    billMonth: advance ? '' : canonicalMonth(readField(input, 'billMonth')),
    billLabel,
    advance,
    advanceTargetMonth,
    legs,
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
  const customerName = cappedText(readField(summary, 'customerName'), 100);
  const amount = strictAmount(readField(summary, 'amount'));
  const method = cappedText(readField(summary, 'method'), 60);
  const billLabel = cappedText(readField(summary, 'billLabel'), 120);
  if (customerName === '' || amount === null || amount <= 0 || method === '' || billLabel === '') return [];
  const amountWords = cappedText(readField(summary, 'amountWords'), 400);
  const lines = [
    { label: 'Customer', value: customerName },
    { label: 'Mohalla', value: cappedText(readField(summary, 'mohalla'), 60) || 'Unassigned' },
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
  const rawExtra = strictAmount(readField(summary, 'overpaymentExtraCents'));
  if (rawExtra !== null && rawExtra > 0) {
    const picked = foldOverpaymentChoice(readField(summary, 'overpaymentChoice'));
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
  lines.push({ label: 'Method', value: method });
  const rawLegs = readField(summary, 'legs');
  const legs = Array.isArray(rawLegs)
    ? rawLegs.map((leg) => normalizeLeg(leg)).filter((leg) => leg !== null)
    : [];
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
    lines.push({ label: 'Split total', value: amountDigits(splitTotal) });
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
export function saveConfirmationSummaryKey(summary) {
  if (!summary || typeof summary !== 'object') return '';
  try { return JSON.stringify(summary) || ''; } catch { return ''; }
}
