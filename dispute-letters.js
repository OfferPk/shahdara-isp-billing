// Plan 65 (Plan 1-100) — Dispute outcome letter draft and monthly
// dispute-reason view.
//
// A customer told verbally that a dispute is resolved has no written
// explanation, so the same dispute returns next month, and the owner
// never sees which billing errors keep recurring. This module is the
// written answer: a bilingual outcome draft composed from the
// resolved case (Plan 61) and its resolution (Plan 64) — what was
// disputed, the finding, what changed or why the bill stands, and
// the resulting balance — plus a read-only monthly view counting
// resolved disputes by reason and outcome.
//
// The fences, stated plainly:
//   - Drafting, sending, or viewing never changes any bill,
//     payment, case, or Waada record. The module holds no bill
//     total, payment row, or Waada field of its own: the ledger
//     figures it prints are caller-supplied, carried verbatim,
//     and never written back anywhere.
//   - The draft is offered only for a resolved case that has a
//     resolution record. A resolved case with no resolution yet
//     shows as awaiting its letter, never as a letter with an
//     invented finding. An unresolved case is never offered one.
//   - The resulting balance is bill total minus payments
//     received minus the adjustment applied, in integer cents.
//     A correction or concession uses the resolution's recorded
//     adjustment amount; a "none" path adjusts by zero; a matched
//     payment adjusts by zero because the matched payment itself
//     is a payment and belongs in payments received. If the bill
//     total or the payments received are missing or unusable,
//     the balance is null and the draft says so — never
//     zero-filled, never guessed.
//   - Sending is by the operator through the existing WhatsApp
//     route only; nothing here sends anything on its own, and
//     every send is logged with case, time, variant, and channel.
//   - Dates are strict YYYY-MM-DD calendar dates (2026-02-30 is
//     not a date). Inputs are never mutated, and the module never
//     reads storage, the clock, or the network.


export const DISPUTE_LETTER_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

export const DISPUTE_LETTER_REASON_LABELS = {
  wrong_amount: 'Wrong amount',
  double_charge: 'Double charge',
  payment_not_credited: 'Payment not credited',
  package_change_timing: 'Package-change timing',
  fee_not_agreed: 'Fee not agreed',
  other: 'Other',
};

export const DISPUTE_LETTER_REASON_LABELS_URDU = {
  wrong_amount: 'غلط رقم',
  double_charge: 'دوہری چارج',
  payment_not_credited: 'ادائیگی درج نہیں ہوئی',
  package_change_timing: 'پیکیج تبدیلی کا وقت',
  fee_not_agreed: 'فیس پر اتفاق نہیں ہوا',
  other: 'دیگر',
};

export const DISPUTE_LETTER_PATH_LABELS = {
  correction: 'Correction via Plan K',
  concession: 'Concession via the existing concession path',
  matched_payment: 'Matched payment via Plan 63',
  none: 'No adjustment — bill was right',
};

export const DISPUTE_LETTER_PATH_LABELS_URDU = {
  correction: 'اصلاح',
  concession: 'رعایت',
  matched_payment: 'ملنے والی ادائیگی',
  none: 'کوئی تبدیلی نہیں',
};

function text(value) {
  return typeof value === 'string' ? stripMarks(value).trim() : '';
}
// Re-audit 2 stored shapes: marks carry no meaning, a compound
// placeholder is no value (pure Urdu always kept), a throwing
// getter never hides neighbouring fields, canonical matching
// never rewrites the stored spelling.
function stripMarks(value) {
  return value.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\u0640]/g, '');
}
const PLACEHOLDER_WORDS = new Set(['n', 'a', 'na', 'not', 'set', 'none', 'null', 'unknown', 'نامعلوم']);
function isPlaceholder(value) {
  const folded = stripMarks(String(value ?? '')).trim().toLowerCase().replace(/[.۔!؟]+$/, '');
  if (!folded || /^[-–—_.\s]+$/.test(folded)) return true;
  const tokens = folded.split(/[\s\-–—\/|,;:•·]+/).filter(Boolean)
    .map((tok) => tok.replace(/[.۔!؟]+$/, ''));
  return tokens.length > 0 && tokens.every((tok) => PLACEHOLDER_WORDS.has(tok));
}
function usableText(value) {
  const cleaned = typeof value === 'string' ? stripMarks(value).trim() : '';
  return isPlaceholder(cleaned) ? '' : cleaned;
}
function safeField(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
function firstUsable(obj, keys) {
  for (const key of keys) {
    const value = usableText(safeField(obj, key));
    if (value) return value;
  }
  return '';
}
function idTextOf(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return usableText(value);
}
function firstId(obj, keys) {
  for (const key of keys) {
    const value = idTextOf(safeField(obj, key));
    if (value) return value;
  }
  return '';
}
function canonIdKey(value) {
  return idTextOf(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}
function enumKey(value) {
  return (typeof value === 'string' ? stripMarks(value).trim() : '').toLowerCase()
    .replace(/[.۔!؟,;:()]+/g, '').replace(/[\s\-–—]+/g, '_');
}
function enumValue(value, allowed, aliases) {
  const key = enumKey(value);
  if (allowed.includes(key)) return key;
  return aliases[key] ?? null;
}


function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvCell(value) {
  let cell = String(value ?? '');
  // Spreadsheet formula guard: a leading = + - @ (after spaces) is
  // quoted with an apostrophe so a name or note can never run as a
  // formula, and a bare CR can never forge a new row.
  if (/^\s*[=+@-]/.test(cell)) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

// A ledger figure in integer cents, or null when missing or
// unusable. Zero is a real figure; a blank, a boolean, a
// non-finite value, or a negative amount is not a figure at all.

// Urdu/Arabic-Indic digits fold to ASCII so operator-typed figures
// and dates (۵۰۰, ۲۰۲۶-۱۰-۱۲) are honoured instead of refused.
const foldDigits = (value) => (typeof value === 'string'
  ? value.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\uff10-\uff19]/g, (d) => String(d.charCodeAt(0) - 0xff10))
  : value);
const cleanNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    // Currency-marked, plus-signed, fullwidth and '/-' stored
    // spellings read as the figure they carry; a placeholder is
    // no figure at all.
    const cleaned = foldDigits(stripMarks(value)).trim().replace(/\uff0b/g, '+')
      .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '')
      .replace(/\/-$/, '').replace(/\u2212/g, '-').replace(/^\+/, '');
    if (isPlaceholder(cleaned)) return null;
    const parsed = Number(cleaned.replace(/[,\u066c\s]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

function toLedgerCents(amount) {
  // A blank or an array is not a zero figure: Number('') and
  // Number([]) are both 0, which would zero-fill the balance.
  const num = cleanNumber(amount);
  if (num === null || num < 0) return null;
  return Math.round(num * 100);
}

function fromCents(cents) {
  return cents / 100;
}

export function normalizeLetterVariant(value) {
  const raw = enumKey(value);
  return raw === DISPUTE_LETTER_VARIANTS.URDU || raw === 'اردو'
    ? DISPUTE_LETTER_VARIANTS.URDU : DISPUTE_LETTER_VARIANTS.ROMAN;
}
// Punctuated, label-form and Urdu stored spellings read as the
// same reason/path/status; the stored spelling is not rewritten.
const REASON_ALIASES = {
  wrong_amount: 'wrong_amount', 'غلط_رقم': 'wrong_amount',
  double_charge: 'double_charge', 'دوہری_چارج': 'double_charge',
  payment_not_credited: 'payment_not_credited', 'ادائیگی_درج_نہیں_ہوئی': 'payment_not_credited',
  package_change_timing: 'package_change_timing', 'پیکیج_تبدیلی_کا_وقت': 'package_change_timing',
  fee_not_agreed: 'fee_not_agreed', 'فیس_پر_اتفاق_نہیں_ہوا': 'fee_not_agreed',
  other: 'other', 'دیگر': 'other',
};
const PATH_ALIASES = {
  correction: 'correction', correction_via_plan_k: 'correction', 'اصلاح': 'correction',
  concession: 'concession', 'رعایت': 'concession',
  matched_payment: 'matched_payment', 'ملنے_والی_ادائیگی': 'matched_payment',
  none: 'none', no_adjustment: 'none', 'کوئی_تبدیلی_نہیں': 'none', 'کوئی_تبدیلی': 'none',
};
const reasonValue = (value) => REASON_ALIASES[enumKey(value)] ?? null;
const pathValue = (value) => PATH_ALIASES[enumKey(value)] ?? null;
const isResolvedStatus = (value) => ['resolved', 'حل_شدہ'].includes(enumKey(value));

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
export function validLetterDate(value) {
  const raw = foldDigits(text(value));
  if (!raw) return null;
  // Stored shapes: dot/slash separators and a datetime stamp read
  // as the same calendar date; the stored spelling is not rewritten.
  const match = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})(?:[T ][0-2]\d:[0-5]\d(?::[0-5]\d)?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(raw);
  if (!match) return null;
  const datePart = `${match[1]}-${match[2]}-${match[3]}`;
  const [year, month, day] = datePart.split('-').map(Number);
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return datePart;
}

export function validLetterMonth(value) {
  const raw = foldDigits(text(value));
  const ymd = /^(\d{4})[-\/.](0[1-9]|1[0-2])$/.exec(raw);
  if (ymd) return `${ymd[1]}-${ymd[2]}`;
  const my = /^(0[1-9]|1[0-2])[-\/.](\d{4})$/.exec(raw);
  return my ? `${my[2]}-${my[1]}` : null;
}

function reasonLabel(reason, variant) {
  const key = reasonValue(reason) ?? enumKey(reason);
  if (variant === DISPUTE_LETTER_VARIANTS.URDU) return DISPUTE_LETTER_REASON_LABELS_URDU[key] ?? key;
  return DISPUTE_LETTER_REASON_LABELS[key] ?? key;
}

function pathLabel(path, variant) {
  const key = pathValue(path) ?? enumKey(path);
  if (variant === DISPUTE_LETTER_VARIANTS.URDU) return DISPUTE_LETTER_PATH_LABELS_URDU[key] ?? key;
  return DISPUTE_LETTER_PATH_LABELS[key] ?? key;
}

// The adjustment that counts against the balance for this path.
// A correction or concession counts its recorded amount; a
// matched payment counts zero (it is a payment, not an
// adjustment); a "none" path counts zero. A caller-supplied
// adjustmentApplied always wins over the recorded amount.
function appliedAdjustmentCents(resolution, adjustmentApplied) {
  const supplied = toLedgerCents(adjustmentApplied);
  if (supplied !== null) return supplied;
  const path = pathValue(safeField(resolution, 'path'));
  if (path === 'correction' || path === 'concession') {
    const recorded = toLedgerCents(safeField(resolution, 'adjustmentAmount'))
      ?? toLedgerCents(safeField(resolution, 'amount'));
    return recorded === null ? null : recorded;
  }
  if (path === 'matched_payment' || path === 'none') return 0;
  return null;
}

// Ready: resolved case with a resolution record — a letter can be
// composed. Awaiting: resolved case with no resolution yet — the
// case shows as awaiting its letter, never with an invented
// finding. Not resolved: anything else, never offered a letter.
export function letterStatus(caseRecord, resolution) {
  if (!caseRecord || typeof caseRecord !== 'object') return 'not_resolved';
  if (!isResolvedStatus(safeField(caseRecord, 'status'))) return 'not_resolved';
  if (!resolution || typeof resolution !== 'object') return 'awaiting';
  // Another case's resolution is not this case's letter; the
  // canonical id spelling of this case always is.
  const resCase = canonIdKey(safeField(resolution, 'caseId'));
  if (resCase && resCase !== canonIdKey(safeField(caseRecord, 'id'))) return 'awaiting';
  if (!usableText(safeField(resolution, 'finding'))
    || !usableText(safeField(resolution, 'outcome'))) return 'awaiting';
  return 'ready';
}

// Compose the bilingual outcome draft. Returns null unless the
// case is resolved and carries a resolution record with a finding
// and an outcome. The draft's figures are the case's disputed
// amount, the resolution's finding/outcome/path/link, and the
// caller-supplied ledger figures — nothing is invented, and a
// missing ledger figure leaves the balance unrecorded rather
// than zero-filled.
export function buildOutcomeLetter({ caseRecord, resolution, billTotal, paymentsReceived, adjustmentApplied, variant } = {}) {
  if (letterStatus(caseRecord, resolution) !== 'ready') return null;
  const useVariant = normalizeLetterVariant(variant);
  const billTotalCents = toLedgerCents(billTotal);
  const paymentsCents = toLedgerCents(paymentsReceived);
  const adjustmentCents = appliedAdjustmentCents(resolution, adjustmentApplied);
  let resultingCents = null;
  if (billTotalCents !== null && paymentsCents !== null && adjustmentCents !== null) {
    resultingCents = billTotalCents - paymentsCents - adjustmentCents;
  }
  const path = pathValue(safeField(resolution, 'path')) ?? enumKey(safeField(resolution, 'path'));
  const letter = {
    caseId: idTextOf(safeField(caseRecord, 'id')),
    customerId: idTextOf(safeField(caseRecord, 'customerId')),
    customerName: usableText(safeField(caseRecord, 'customerName')),
    billId: idTextOf(safeField(caseRecord, 'billId')),
    billMonth: validLetterMonth(safeField(caseRecord, 'billMonth')) ?? '',
    disputedAmount: (() => {
      const cents = toLedgerCents(safeField(caseRecord, 'disputedAmount'))
        ?? toLedgerCents(safeField(caseRecord, 'amount'));
      return cents === null || cents === 0 ? null : fromCents(cents);
    })(),
    reason: reasonValue(safeField(caseRecord, 'reason')) ?? enumKey(safeField(caseRecord, 'reason')),
    reasonLabel: reasonLabel(safeField(caseRecord, 'reason'), useVariant),
    finding: usableText(safeField(resolution, 'finding')),
    outcome: usableText(safeField(resolution, 'outcome')),
    path,
    pathLabel: pathLabel(safeField(resolution, 'path'), useVariant),
    adjustmentAmount: adjustmentCents === null ? null : fromCents(adjustmentCents),
    linkedId: firstId(resolution, ['linkedId', 'appliedLinkId', 'linkId']),
    billTotal: billTotalCents === null ? null : fromCents(billTotalCents),
    paymentsReceived: paymentsCents === null ? null : fromCents(paymentsCents),
    resultingBalance: resultingCents === null ? null : fromCents(resultingCents),
    variant: useVariant,
  };
  letter.text = buildOutcomeLetterText(letter);
  return letter;
}

function formatAmount(value) {
  return value === null || value === undefined ? null : `Rs. ${value}`;
}

function buildOutcomeLetterText(letter) {
  const name = letter.customerName || letter.customerId;
  if (letter.variant === DISPUTE_LETTER_VARIANTS.URDU) {
    const parts = [
      `السلام علیکم ${name}،`,
      `شاہدرہ فائبر نیٹ — آپ کے بل ${letter.billId} کے بارے میں فیصلہ:`,
      letter.disputedAmount === null ? `آپ نے بل پر اعتراض کیا تھا (${letter.reasonLabel})۔` : `آپ نے ${formatAmount(letter.disputedAmount)} کی رقم پر اعتراض کیا تھا (${letter.reasonLabel})۔`,
      `ہماری تحقیق: ${letter.finding}`,
      `فیصلہ: ${letter.outcome}`,
    ];
    if (letter.path === 'none') {
      parts.push('بل جوں کا توں برقرار ہے، کوئی تبدیلی نہیں کی گئی۔');
    } else if (letter.path === 'matched_payment') {
      parts.push(`آپ کی ادائیگی مل گئی ہے${letter.linkedId ? ` (حوالہ: ${letter.linkedId})` : ''}۔`);
    } else if (letter.adjustmentAmount !== null) {
      parts.push(`${letter.pathLabel} کے ذریعے ${formatAmount(letter.adjustmentAmount)} کی تبدیلی کی گئی ہے${letter.linkedId ? ` (حوالہ: ${letter.linkedId})` : ''}۔`);
    }
    if (letter.resultingBalance !== null) {
      parts.push(`موجودہ بقایا: ${formatAmount(letter.resultingBalance)}۔`);
    } else {
      parts.push('موجودہ بقایا درج نہیں ہے۔');
    }
    parts.push('شکریہ — شاہدرہ فائبر نیٹ۔');
    return parts.join(' ');
  }
  const parts = [
    `Assalam-o-Alaikum ${name},`,
    `Shahdara Fiber Net — decision on your bill ${letter.billId}:`,
    letter.disputedAmount === null ? `You disputed this bill (${letter.reasonLabel}).` : `You disputed ${formatAmount(letter.disputedAmount)} (${letter.reasonLabel}).`,
    `Our finding: ${letter.finding}`,
    `Decision: ${letter.outcome}`,
  ];
  if (letter.path === 'none') {
    parts.push('The bill stands as issued — no change was made.');
  } else if (letter.path === 'matched_payment') {
    parts.push(`Your payment has been found${letter.linkedId ? ` (reference: ${letter.linkedId})` : ''}.`);
  } else if (letter.adjustmentAmount !== null) {
    parts.push(`${formatAmount(letter.adjustmentAmount)} was changed via ${letter.pathLabel}${letter.linkedId ? ` (reference: ${letter.linkedId})` : ''}.`);
  }
  if (letter.resultingBalance !== null) {
    parts.push(`Resulting balance: ${formatAmount(letter.resultingBalance)}.`);
  } else {
    parts.push('Resulting balance not recorded.');
  }
  parts.push('Shukriya — Shahdara Fiber Net.');
  return parts.join(' ');
}

export function letterSummaryText(letter) {
  if (!letter) return 'No outcome letter for this case.';
  const balance = letter.resultingBalance === null || letter.resultingBalance === undefined ? 'balance not recorded' : `resulting balance ${formatAmount(letter.resultingBalance)}`;
  return `Outcome letter for case ${letter.caseId} (bill ${letter.billId}): disputed ${letter.disputedAmount === null || letter.disputedAmount === undefined ? 'amount not recorded' : formatAmount(letter.disputedAmount)}, ${letter.pathLabel}, ${balance}.`;
}

// Read-only monthly view. `month` is YYYY-MM and matches a
// resolution's dateResolved month. Resolved cases whose
// resolution carries no date belong to no month: they are counted
// in undatedResolved, never forced into the month. Resolved cases
// with no resolution at all are listed as awaiting their letter.
export function buildMonthlyDisputeView(cases, resolutions, month) {
  const monthKey = validLetterMonth(month);
  const caseList = Array.isArray(cases) ? cases : [];
  const resolutionList = Array.isArray(resolutions) ? resolutions : [];
  const byId = new Map();
  for (const entry of resolutionList) {
    if (!entry || typeof entry !== 'object') continue;
    const key = canonIdKey(safeField(entry, 'caseId'));
    if (key) byId.set(key, entry);
  }
  const byReason = new Map();
  const byOutcome = new Map();
  let resolvedInMonth = 0;
  let undatedResolved = 0;
  let allResolved = 0;
  const awaiting = [];
  const seenCaseIds = new Set();
  for (const entry of caseList) {
    if (!entry || typeof entry !== 'object') continue;
    if (!isResolvedStatus(safeField(entry, 'status'))) continue;
    // The same case stored twice is one resolved dispute.
    const caseKey = canonIdKey(safeField(entry, 'id'));
    if (caseKey) {
      if (seenCaseIds.has(caseKey)) continue;
      seenCaseIds.add(caseKey);
    }
    allResolved += 1;
    const resolution = byId.get(caseKey);
    if (!resolution || !usableText(safeField(resolution, 'finding'))
      || !usableText(safeField(resolution, 'outcome'))) {
      awaiting.push(entry);
      continue;
    }
    const resolvedDate = validLetterDate(safeField(resolution, 'dateResolved'))
      ?? validLetterDate(safeField(resolution, 'date'));
    if (!resolvedDate) {
      undatedResolved += 1;
      continue;
    }
    if (monthKey && resolvedDate.slice(0, 7) !== monthKey) continue;
    resolvedInMonth += 1;
    const reasonKey = reasonValue(safeField(entry, 'reason'))
      ?? (enumKey(safeField(entry, 'reason')) || 'other');
    byReason.set(reasonKey, (byReason.get(reasonKey) ?? 0) + 1);
    const outcomeKey = usableText(safeField(entry, 'outcome'))
      || usableText(safeField(resolution, 'outcome'));
    byOutcome.set(outcomeKey, (byOutcome.get(outcomeKey) ?? 0) + 1);
  }
  const byReasonRows = [...byReason.entries()]
    .map(([reason, count]) => ({ reason, label: DISPUTE_LETTER_REASON_LABELS[reason] ?? reason, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const byOutcomeRows = [...byOutcome.entries()]
    .map(([outcome, count]) => ({ outcome, count }))
    .sort((a, b) => b.count - a.count || a.outcome.localeCompare(b.outcome));
  return {
    month: monthKey,
    resolvedInMonth,
    allResolved,
    undatedResolved,
    byReason: byReasonRows,
    byOutcome: byOutcomeRows,
    awaiting: awaiting.map((entry) => ({
      id: idTextOf(safeField(entry, 'id')),
      customerId: idTextOf(safeField(entry, 'customerId')),
      customerName: usableText(safeField(entry, 'customerName')),
      billId: idTextOf(safeField(entry, 'billId')),
      reason: reasonValue(safeField(entry, 'reason')) ?? enumKey(safeField(entry, 'reason')),
    })),
  };
}

export function monthlyDisputeViewText(view) {
  if (!view) return 'No dispute view.';
  const monthLabel = view.month || 'all months';
  const parts = [`${view.resolvedInMonth} resolved dispute${view.resolvedInMonth === 1 ? '' : 's'} in ${monthLabel} (${view.allResolved} resolved in total, ${view.undatedResolved} with no resolution date and belonging to no month)`];
  if (view.byReason.length > 0) {
    parts.push(`by reason: ${view.byReason.map((row) => `${row.label} ${row.count}`).join(', ')}`);
  }
  if (view.byOutcome.length > 0) {
    parts.push(`by outcome: ${view.byOutcome.map((row) => `${row.outcome} ${row.count}`).join(', ')}`);
  }
  if (view.awaiting.length > 0) {
    parts.push(`${view.awaiting.length} resolved case${view.awaiting.length === 1 ? '' : 's'} still awaiting ${view.awaiting.length === 1 ? 'its' : 'their'} letter`);
  }
  return parts.join('. ') + '.';
}

export function monthlyDisputeHtml(view) {
  if (!view) return '<p class="ds-note-text">No dispute view.</p>';
  const reasonRows = view.byReason.map((row) => `<tr><td>${escapeHtml(row.label)}</td><td>${row.count}</td></tr>`).join('');
  const outcomeRows = view.byOutcome.map((row) => `<tr><td>${escapeHtml(row.outcome)}</td><td>${row.count}</td></tr>`).join('');
  const awaitingRows = view.awaiting.map((entry) => `<tr><td>${escapeHtml(entry.id)}</td><td>${escapeHtml(entry.customerName || entry.customerId)}</td><td>${escapeHtml(entry.billId)}</td><td>${escapeHtml(DISPUTE_LETTER_REASON_LABELS[entry.reason] ?? entry.reason)}</td></tr>`).join('');
  return `<p class="ds-note-text">${escapeHtml(monthlyDisputeViewText(view))}</p>`
    + `<table class="data-table"><thead><tr><th>Reason</th><th>Resolved in month</th></tr></thead><tbody>${reasonRows || '<tr><td colspan="2">No resolved disputes in this month.</td></tr>'}</tbody></table>`
    + `<table class="data-table"><thead><tr><th>Outcome</th><th>Resolved in month</th></tr></thead><tbody>${outcomeRows || '<tr><td colspan="2">No resolved disputes in this month.</td></tr>'}</tbody></table>`
    + (view.awaiting.length > 0
      ? `<table class="data-table"><thead><tr><th>Awaiting letter</th><th>Customer</th><th>Bill</th><th>Reason</th></tr></thead><tbody>${awaitingRows}</tbody></table>`
      : '<p class="ds-note-text">No resolved case is awaiting its letter.</p>');
}

export function monthlyDisputeCsv(view) {
  if (!view) return '';
  const lines = ['section', 'reason', 'outcome', 'count'].map(csvCell).join(',');
  const rows = [];
  for (const row of view.byReason) rows.push(['reason', row.label, '', row.count].map(csvCell).join(','));
  for (const row of view.byOutcome) rows.push(['outcome', '', row.outcome, row.count].map(csvCell).join(','));
  for (const entry of view.awaiting) rows.push(['awaiting', DISPUTE_LETTER_REASON_LABELS[entry.reason] ?? entry.reason, entry.id, ''].map(csvCell).join(','));
  return [lines, ...rows].join('\n');
}

export function monthlyDisputeFilename(month) {
  const key = validLetterMonth(month);
  return key ? `dispute-reasons-${key}.csv` : 'dispute-reasons.csv';
}

// Append a send to the log (case, customer, time, channel,
// variant), returning a new list. Entries without a case id, a
// customer id, or a send time are ignored: a logged send always
// carries a real send time. The log never touches a bill,
// payment, case, or Waada record.
function canonSentAt(value) {
  const raw = foldDigits(text(value));
  const date = validLetterDate(raw);
  if (!date) return '';
  return date + raw.slice(10);
}

export function logLetterSent(log, { caseId, customerId, sentAt, channel, variant } = {}) {
  const list = Array.isArray(log) ? [...log] : [];
  const id = idTextOf(caseId);
  const customer = idTextOf(customerId);
  const time = canonSentAt(sentAt);
  if (!id || !customer || !time) return list;
  const variantKey = normalizeLetterVariant(variant);
  // A double-tap logs one send, not two — even when the second
  // tap spells the id or the date the other stored way.
  if (list.some((entry) => canonIdKey(safeField(entry, 'caseId')) === canonIdKey(id)
    && canonSentAt(safeField(entry, 'sentAt')) === time
    && normalizeLetterVariant(safeField(entry, 'variant')) === variantKey)) return list;
  list.push({
    caseId: id,
    customerId: customer,
    sentAt: time,
    channel: enumKey(channel) || 'whatsapp',
    variant: variantKey,
  });
  return list;
}

export function findLetterSends(log, caseId) {
  const id = canonIdKey(caseId);
  if (!id || !Array.isArray(log)) return [];
  return log.filter((entry) => canonIdKey(safeField(entry, 'caseId')) === id);
}

export function letterSentText(sends) {
  const list = Array.isArray(sends) ? sends : [];
  if (list.length === 0) return 'Outcome letter not sent yet — send it once for this resolved case.';
  const first = list[0];
  const datePart = text(safeField(first, 'sentAt')).slice(0, 10);
  const shown = validLetterDate(datePart) || datePart;
  if (list.length === 1) return `Outcome letter sent on ${shown}.`;
  return `Outcome letter sent on ${shown} and ${list.length - 1} more time${list.length - 1 === 1 ? '' : 's'} — re-send anytime from here.`;
}

export function letterHtml(letter, { draftText = '', sends = [] } = {}) {
  if (!letter) return '<p class="empty-state">No outcome letter for this case.</p>';
  const fields = [
    `Case: ${escapeHtml(letter.caseId)} — bill ${escapeHtml(letter.billId)}`,
    `Disputed: ${escapeHtml(formatAmount(letter.disputedAmount))} (${escapeHtml(letter.reasonLabel)})`,
    `Finding: ${escapeHtml(letter.finding)}`,
    `Decision: ${escapeHtml(letter.outcome)}`,
    `Path: ${escapeHtml(letter.pathLabel)}${letter.linkedId ? ` (reference: ${escapeHtml(letter.linkedId)})` : ''}`,
    letter.resultingBalance === null
      ? 'Resulting balance: not recorded'
      : `Resulting balance: ${escapeHtml(formatAmount(letter.resultingBalance))}`,
  ];
  return `<p>${escapeHtml(letterSummaryText(letter))}</p><ul class="ds-note-text">${fields.map((field) => `<li>${field}</li>`).join('')}</ul>`
    + (draftText ? `<p class="ds-note-text ds-note-text--prewrap">${escapeHtml(draftText)}</p>` : '')
    + `<p class="ds-note-text">${escapeHtml(letterSentText(sends))}</p>`;
}
