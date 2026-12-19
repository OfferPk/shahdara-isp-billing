// Plan 351 — Customer profile at-a-glance header strip.
//
// Opening a customer profile shows a long page of fields, so the
// operator must scroll to answer the three questions that matter
// at the counter — what does this customer owe, which package are
// they on, and when did they last pay. This module composes the
// one read-only strip that answers them at the top of the profile:
// current dues, package name and price, last payment date and
// amount, next due date.
//
// The strip is composed from the profile's own figures, supplied
// by the caller, and invents nothing:
//   - dues come from the profile's own outstanding figure;
//   - the package name and price come from the customer's own
//     package record (catalogue label, monthly amount);
//   - the last payment and the next due date come from the
//     profile's own balance figures.
// A customer with no payment yet reads "No payment yet" instead
// of a blank; a missing next due date reads "not recorded"; a
// customer with no package reads "Not set" — the package is a value
// the operator never entered, like the view's Service group
// (Plan 502). Money is integer cents throughout, so no float drift.
// Dates are strict YYYY-MM-DD calendar dates (integer days-in-month
// arithmetic; 2026-02-30 is not a date). Inputs are never mutated,
// and the module never reads storage, the clock, or the network.
//
// The strip edits nothing and adds no new field: it never changes
// any bill, payment, or customer record by itself, and it holds no
// store of its own. It is distinct from the balance enquiry reply
// draft (same four figures, different job: that draft is a message
// the operator sends; this strip is a read-only glance at the top
// of the profile) and from the per-field profile completion count.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Urdu (U+06F0-06F9), Arabic-Indic (U+0660-0669) and fullwidth digits
// fold to ASCII, so a date or amount typed on an Urdu keyboard reads
// the same as the ASCII form. Grouping separators fold away too.
function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0);
    const base = code >= 0xFF10 ? 0xFF10 : code >= 0x06F0 ? 0x06F0 : 0x0660;
    return String(code - base);
  });
}

const PLACEHOLDER_RE = /^(?:[-\u2013\u2014_./\\]+|n\/?a|null|undefined|none|nil|unknown)$/i;

// Invisible/bidi forge characters never reach a name or label: bidi
// controls become a space (words stay apart), zero-width joins vanish.
function cleanText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return PLACEHOLDER_RE.test(cleaned) ? '' : cleaned;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
export function validProfileHeaderStripDay(value) {
  const raw = typeof value === 'string' ? foldDigits(value.trim()) : '';
  if (!raw) return null;
  const datePart = raw.slice(0, 10);
  const rest = raw.slice(10);
  // A datetime contributes its date part only when what follows is a
  // real time; trailing junk after the date is not a date at all.
  if (rest !== '' && !/^[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(rest)) return null;
  const match = DATE_RE.exec(datePart);
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 1) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > maxDay) return null;
  return datePart;
}

function text(value) {
  // A numeric id/name/label (imported record) reads as its digits,
  // never as a blank; other non-strings stay empty.
  if (typeof value === 'number' && Number.isFinite(value)) return cleanText(String(value));
  return cleanText(value);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// A ledger figure in integer cents, or null when missing or
// unusable. Zero is a real figure; a blank, a boolean, a
// non-finite value, or a negative amount is not a figure at all.
function toLedgerCents(amount) {
  if (typeof amount === 'boolean' || amount === null || amount === undefined) return null;
  if (Array.isArray(amount) || typeof amount === 'object') return null;
  let num;
  if (typeof amount === 'string') {
    // Plain decimal only, after digit/grouping fold: hex, exponent
    // and sub-cent strings are not ledger figures.
    const spaced = foldDigits(amount.trim()).replace(/\s/g, '');
    // Grouping separators only in real thousands groups: '1,000' is a
    // figure, '1,2,3' / '12,34' is damaged text, never a dues figure.
    if (!/^(?:\d+|\d{1,3}(?:[,\u066C]\d{3})+)(?:\.\d{1,2})?$/.test(spaced)) return null;
    const folded = spaced.replace(/[,\u066C]/g, '');
    num = Number(folded);
  } else {
    num = Number(amount);
    if (!Number.isFinite(num) || num < 0) return null;
    if (Math.abs(num * 100 - Math.round(num * 100)) > 1e-6) return null;
  }
  if (!Number.isFinite(num) || num < 0) return null;
  const cents = Math.round(num * 100);
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

function fromCents(cents) {
  return cents / 100;
}

// The last payment, or null: both a usable positive amount and a
// strict date are required. A payment with no amount or no date
// is not shown as a last payment — the strip says plainly that
// no payment is recorded yet, rather than printing half a payment.
function normalizeLastPayment(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const amountCents = toLedgerCents(raw.amount);
  const date = validProfileHeaderStripDay(raw.date);
  if (amountCents === null || amountCents <= 0 || !date) return null;
  return { amountCents, amount: fromCents(amountCents), date };
}

const defaultFormatAmount = (value) => `PKR ${String(value ?? '')}`;

// Build one header strip from the profile's own figures, or null
// when the outstanding figure itself is missing or unusable.
// The caller supplies the figures (dues, package, last payment,
// next due date); this module composes them and invents nothing.
// A missing package label reads "Not set" (Plan 502: the package is
// a never-entered field, like the view's Service group); a missing
// package price is shown without a price, never guessed.
export function buildProfileHeaderStrip({
  customerId,
  customerName,
  outstanding,
  packageLabel,
  packagePrice,
  lastPayment,
  nextDueDate,
} = {}) {
  const duesCents = toLedgerCents(outstanding);
  if (duesCents === null) return null;
  const rawLabel = text(packageLabel);
  const label = !rawLabel || /^not[-_\s]+set$/i.test(rawLabel) ? 'Not set' : rawLabel;
  const priceCents = toLedgerCents(packagePrice);
  return {
    customerId: text(customerId),
    customerName: text(customerName),
    duesCents,
    dues: fromCents(duesCents),
    packageLabel: label,
    packagePriceCents: priceCents,
    packagePrice: priceCents === null ? null : fromCents(priceCents),
    lastPayment: normalizeLastPayment(lastPayment),
    nextDueDate: validProfileHeaderStripDay(nextDueDate),
  };
}

// Plan 591 (D1(a)/D5(a)/D6(a)) — the translated strings reach this pure
// module as a labels object passed by app.js (the freshness-stamp
// precedent, app.js:8418): the module cannot pull t() in directly
// (plan351 :211 bans module imports here), so app.js passes t('phs_*')
// values and the module defaults to the English strings when no labels
// are passed — which is why plan351/plan502 tests calling with no
// labels arg keep passing unchanged. 'Not set' is a DATA value (buildProfileHeaderStrip
// :119, Plan 502); the render maps that exact sentinel to the
// translated value via labels.notSet (t('prof_not_set')), never by
// re-wording the data. The text sentences get their own keys because
// Urdu sentences end with '۔', not '.' (trap T8).
const DEFAULT_PHS_LABELS = {
  // Plan 614: the strip figure is the ALL-MONTHS total (all bills + manual
  // baqaya), so the label says so — 'Total dues', not the bare 'Dues' that
  // reads like the current month's net due beside it. Fallbacks aligned.
  dues: 'Total dues',
  package: 'Package',
  lastPayment: 'Last payment',
  nextDue: 'Next due',
  noAmountDue: 'No total dues',
  noPaymentYet: 'No payment yet',
  notRecorded: 'Not recorded',
  noAmountDueText: 'No total dues.',
  noPaymentYetText: 'No payment yet.',
  nextDueNotRecorded: 'Next due date not recorded.',
  unavailable: 'Profile header strip unavailable.',
  aria: 'Customer at a glance',
  perMonth: '/mo',
  notSet: 'Not set',
};

function phsLabels(labels) {
  if (!labels || typeof labels !== 'object') return { ...DEFAULT_PHS_LABELS };
  const out = {};
  for (const key of Object.keys(DEFAULT_PHS_LABELS)) {
    out[key] = cleanText(labels[key]) || DEFAULT_PHS_LABELS[key];
  }
  return out;
}

function usableStrip(strip) {
  if (!strip || typeof strip !== 'object' || Array.isArray(strip)) return false;
  if (!Number.isSafeInteger(strip.duesCents) || strip.duesCents < 0) return false;
  if (typeof strip.dues !== 'number' || !Number.isFinite(strip.dues) || strip.dues < 0) return false;
  // A forged strip whose amount disagrees with its cents never
  // renders: the glance would print a figure the ledger never held.
  if (Math.round(strip.dues * 100) !== strip.duesCents) return false;
  if (typeof strip.packageLabel !== 'string' || strip.packageLabel.trim() === '') return false;
  if (strip.packagePriceCents !== null && strip.packagePriceCents !== undefined) {
    if (!Number.isSafeInteger(strip.packagePriceCents) || strip.packagePriceCents < 0) return false;
    if (typeof strip.packagePrice !== 'number' || !Number.isFinite(strip.packagePrice)
      || Math.round(strip.packagePrice * 100) !== strip.packagePriceCents) return false;
  }
  if (strip.lastPayment !== null && strip.lastPayment !== undefined) {
    const lp = strip.lastPayment;
    if (!lp || typeof lp !== 'object' || !Number.isSafeInteger(lp.amountCents) || lp.amountCents <= 0
      || typeof lp.amount !== 'number' || !Number.isFinite(lp.amount)
      || Math.round(lp.amount * 100) !== lp.amountCents
      || !validProfileHeaderStripDay(lp.date)) return false;
  }
  if (strip.nextDueDate !== null && strip.nextDueDate !== undefined
    && !validProfileHeaderStripDay(strip.nextDueDate)) return false;
  return true;
}

// The label a strip actually prints: forge characters cleaned and a
// placeholder label reads 'Not set', exactly as build composes it —
// a forged strip cannot smuggle 'unknown' or a bidi flip on screen.
function stripPackageLabel(strip, labels) {
  const cleaned = cleanText(strip.packageLabel);
  if (!cleaned || /^not[-_\s]+set$/i.test(cleaned)) return labels.notSet;
  return cleaned;
}

// A caller formatter that throws (or returns a non-string) falls
// back to the plain figure; the glance never crashes the profile.
function safeFormat(format, value) {
  try {
    const out = format(value);
    if (typeof out === 'string' && out !== '') return out;
    if (typeof out === 'number' && Number.isFinite(out)) return String(out);
  } catch { /* fall through to the plain figure */ }
  return defaultFormatAmount(value);
}

// A throwing/non-string date formatter falls back to the plain ISO
// day (never a money figure); the glance never crashes the profile.
function safeFormatDate(formatDay, day) {
  try {
    const out = formatDay(day);
    if (typeof out === 'string' && out !== '') return out;
  } catch { /* fall through to the plain day */ }
  return day;
}

export function profileHeaderStripText(strip, formatAmount = defaultFormatAmount, labels = {}) {
  const L = phsLabels(labels);
  if (!usableStrip(strip)) return L.unavailable;
  const format = typeof formatAmount === 'function' ? formatAmount : defaultFormatAmount;
  const packageLabel = stripPackageLabel(strip, L);
  // Plan 591 (D6(a)/T8) — the populated sentences end with the same
  // terminator as the translated fallback sentences: '.' in English,
  // '۔' in Urdu. The terminator is derived from the labels object, so
  // no extra key is needed; the fallback sentences carry their own '۔'.
  const end = L.noAmountDueText.endsWith('۔') ? '۔' : '.';
  const parts = [];
  parts.push(strip.duesCents === 0 ? L.noAmountDueText : `${L.dues} ${safeFormat(format, strip.dues)}${end}`);
  if (strip.packagePriceCents === null || strip.packagePriceCents === undefined) {
    parts.push(`${L.package} ${packageLabel}${end}`);
  } else {
    parts.push(`${L.package} ${packageLabel} (${safeFormat(format, strip.packagePrice)}${L.perMonth})${end}`);
  }
  if (strip.lastPayment) {
    parts.push(`${L.lastPayment} ${safeFormat(format, strip.lastPayment.amount)} on ${validProfileHeaderStripDay(strip.lastPayment.date)}${end}`);
  } else {
    parts.push(L.noPaymentYetText);
  }
  if (strip.nextDueDate) {
    parts.push(`${L.nextDue} ${validProfileHeaderStripDay(strip.nextDueDate)}${end}`);
  } else {
    parts.push(L.nextDueNotRecorded);
  }
  return parts.join(' ');
}

export function profileHeaderStripHtml(strip, formatAmount = defaultFormatAmount, labels = {}, formatDate = (iso) => iso) {
  if (!usableStrip(strip)) return '';
  const L = phsLabels(labels);
  const format = typeof formatAmount === 'function' ? formatAmount : defaultFormatAmount;
  const formatDay = typeof formatDate === 'function' ? formatDate : (iso) => iso;
  const packageLabel = stripPackageLabel(strip, L);
  const dues = strip.duesCents === 0
    ? escapeHtml(L.noAmountDue)
    : escapeHtml(safeFormat(format, strip.dues));
  // Customer information card polish (2026-11-22): the package value
  // splits into a bold speed label and a compact price subtitle, so a
  // long 'label · price/month' string no longer stretches the Package
  // cell to three lines; no subtitle without a price (Plan 351:92).
  const packageValue = strip.packagePriceCents === null || strip.packagePriceCents === undefined
    ? `<strong class="phs-value">${escapeHtml(packageLabel)}</strong>`
    : `<strong class="phs-value">${escapeHtml(packageLabel)}</strong><span class="phs-value-sub">${escapeHtml(safeFormat(format, strip.packagePrice))}${escapeHtml(L.perMonth)}</span>`;
  const lastPayment = strip.lastPayment
    ? `${escapeHtml(safeFormat(format, strip.lastPayment.amount))} · ${escapeHtml(validProfileHeaderStripDay(strip.lastPayment.date))}`
    : escapeHtml(L.noPaymentYet);
  const nextDue = strip.nextDueDate ? escapeHtml(safeFormatDate(formatDay, validProfileHeaderStripDay(strip.nextDueDate))) : escapeHtml(L.notRecorded);
  // Profile View Polish — the strip is a 2-column grid now (Dues |
  // Package on row 1, Last payment | Next due on row 2), and a zero
  // balance reads soft emerald, not alarm red: the dues pill takes the
  // phs-pill-dues-zero modifier while its text stays 'No amount due'.
  // The base pill colours stay literal hex (Polish B (14) test reads
  // them by regex); only the zero modifier uses tokens. Red for every
  // dues > 0 — there is no amber band anywhere today.
  // Plan 591 — the section/label/value styles moved into
  // .profile-header-strip / .phs-label / .phs-value (styles.css); the
  // template carries no inline style attribute and no hex literal.
  return `<section class="profile-header-strip" id="phsStrip" aria-label="${escapeHtml(L.aria)}"><div class="phs-stat phs-pill phs-pill-dues${strip.duesCents === 0 ? ' phs-pill-dues-zero' : ''}"><span class="phs-label">${escapeHtml(L.dues)}</span><strong class="phs-value">${dues}</strong></div><div class="phs-stat phs-pill phs-pill-package"><span class="phs-label">${escapeHtml(L.package)}</span>${packageValue}</div><div class="phs-stat phs-pill phs-pill-last-payment"><span class="phs-label">${escapeHtml(L.lastPayment)}</span><strong class="phs-value">${lastPayment}</strong></div><div class="phs-stat phs-pill phs-pill-next-due"><span class="phs-label">${escapeHtml(L.nextDue)}</span><strong class="phs-value">${nextDue}</strong></div></section>`;
}
