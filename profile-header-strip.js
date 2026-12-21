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

function foldFullwidthText(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
const PLACEHOLDER_KEYS = new Set(['', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'nil', 'notset', 'notrecorded', 'نامعلوم']);
function placeholderKeyText(value) {
  return foldFullwidthText(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
}
// A compound placeholder ('N/A - unknown', 'none / tbd') is still a
// missing value; a real compound ('Fiber - 20') never is.
function isCompoundPlaceholderText(cleaned) {
  const parts = cleaned.split(/\s*[-\u2013\u2014|,:;]\s*|\s+\/\s+/)
    .map((part) => placeholderKeyText(part)).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDER_KEYS.has(part));
}
function safeGet(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}

// Invisible/bidi forge characters never reach a name or label: bidi
// controls become a space (words stay apart), zero-width joins vanish.
function cleanText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = foldFullwidthText(value)
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, ' ')
    .replace(/[\u200B-\u200D\u2060\uFE00-\uFE0F\uFEFF\u00AD\u0640]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (PLACEHOLDER_KEYS.has(placeholderKeyText(cleaned)) || isCompoundPlaceholderText(cleaned)) ? '' : cleaned;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
const HEADER_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function headerRealDay(year, month, day) {
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > maxDay) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function validProfileHeaderStripDay(value) {
  const raw = typeof value === 'string'
    ? foldDigits(foldFullwidthText(value).replace(/[\u200B-\u200D\u2060\uFE00-\uFE0F\uFEFF\u00AD\u0640\u061C]/g, '').trim()) : '';
  if (!raw) return null;
  // A hand-typed dot/slash or month-name day reads as the same ISO
  // day; an impossible one is not a date at all.
  const dotted = /^(\d{4})[./](\d{1,2})[./](\d{1,2})$/.exec(raw);
  if (dotted) return headerRealDay(Number(dotted[1]), Number(dotted[2]), Number(dotted[3]));
  const named = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(raw);
  if (named && HEADER_MONTHS[named[2].slice(0, 3).toLowerCase()]) {
    return headerRealDay(Number(named[3]), HEADER_MONTHS[named[2].slice(0, 3).toLowerCase()], Number(named[1]));
  }
  const namedUs = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(raw);
  if (namedUs && HEADER_MONTHS[namedUs[1].slice(0, 3).toLowerCase()]) {
    return headerRealDay(Number(namedUs[3]), HEADER_MONTHS[namedUs[1].slice(0, 3).toLowerCase()], Number(namedUs[2]));
  }
  const datePart = raw.slice(0, 10);
  const rest = raw.slice(10);
  // A datetime contributes its date part only when what follows is a
  // real time (a real timezone offset too); trailing junk after the
  // date is not a date at all.
  if (rest !== '' && !/^[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/.test(rest)) return null;
  const match = DATE_RE.exec(datePart);
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 1900 || year > 2199) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > maxDay) return null;
  return datePart;
}

function text(value) {
  // A numeric id/name/label (imported record) reads as its digits,
  // never as a blank; an unsafe/absurd integer (1e21) is damaged
  // data, never an id. Other non-strings stay empty.
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) return '';
    return cleanText(String(value));
  }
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
    const spaced = foldDigits(foldFullwidthText(amount)
      .replace(/[\u200B-\u200D\u2060\uFE00-\uFE0F\uFEFF\u00AD\u0640\u061C]/g, '').trim())
      .replace(/\u066b/g, '.').replace(/\s+/g, ' ')
      // A currency mark around the same figure ('PKR 1,000',
      // 'Rs. 1000/-') is still that figure; damaged grouping below
      // stays refused.
      .replace(/^(?:pkr|rs\.?)\s*/i, '')
      .replace(/\s*(?:\/-|pkr|rs\.?)\s*$/i, '');
    // Grouping separators only in real thousands or lakh groups:
    // '1,000' / '1,00,000' / '1 000' are figures, '1,2,3' / '12,34' /
    // '1 2 3' is damaged text, never a dues figure.
    if (!/^(?:\d+|\d{1,3}(?:[,\u066C ]\d{3})+|\d{1,2}(?:[,\u066C ]\d{2})*[,\u066C ]\d{3})(?:\.\d{1,2})?$/.test(spaced)) return null;
    const folded = spaced.replace(/[,\u066C ]/g, '');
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
function isGoneLastPayment(raw) {
  const status = cleanText(safeGet(raw, 'status')) || cleanText(safeGet(raw, 'state'));
  return ['voided', 'deleted', 'refunded'].includes(status.toLowerCase().replace(/[^a-z]/g, ''));
}
function normalizeLastPayment(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  // A gone payment (voided/deleted/refunded) is not a last payment;
  // the strip says no payment yet instead of printing a reversed one.
  if (isGoneLastPayment(raw)) return null;
  const amountCents = toLedgerCents(safeGet(raw, 'amount'));
  const date = validProfileHeaderStripDay(safeGet(raw, 'date'));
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
export function buildProfileHeaderStrip(input = {}) {
  const customerId = safeGet(input, 'customerId');
  const customerName = safeGet(input, 'customerName');
  const outstanding = safeGet(input, 'outstanding');
  const packageLabel = safeGet(input, 'packageLabel');
  const packagePrice = safeGet(input, 'packagePrice');
  const lastPayment = safeGet(input, 'lastPayment');
  const nextDueDate = safeGet(input, 'nextDueDate');
  const duesCents = toLedgerCents(outstanding);
  if (duesCents === null) return null;
  const rawLabel = text(packageLabel);
  const label = !rawLabel ? 'Not set' : rawLabel;
  const priceCents = toLedgerCents(packagePrice);
  const idText = text(customerId);
  return {
    // A zero id is damaged/missing, never a customer; 036 stays 036.
    customerId: /^0+$/.test(idText) ? '' : idText,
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
    out[key] = cleanText(safeGet(labels, key)) || DEFAULT_PHS_LABELS[key];
  }
  return out;
}

function usableStrip(strip) {
  if (!strip || typeof strip !== 'object' || Array.isArray(strip)) return false;
  const duesCents = safeGet(strip, 'duesCents');
  const dues = safeGet(strip, 'dues');
  const packageLabel = safeGet(strip, 'packageLabel');
  const packagePriceCents = safeGet(strip, 'packagePriceCents');
  const packagePrice = safeGet(strip, 'packagePrice');
  const lastPayment = safeGet(strip, 'lastPayment');
  const nextDueDate = safeGet(strip, 'nextDueDate');
  if (!Number.isSafeInteger(duesCents) || duesCents < 0) return false;
  if (typeof dues !== 'number' || !Number.isFinite(dues) || dues < 0) return false;
  // A forged strip whose amount disagrees with its cents never
  // renders: the glance would print a figure the ledger never held.
  if (Math.round(dues * 100) !== duesCents) return false;
  if (typeof packageLabel !== 'string' || packageLabel.trim() === '') return false;
  if (packagePriceCents !== null && packagePriceCents !== undefined) {
    if (!Number.isSafeInteger(packagePriceCents) || packagePriceCents < 0) return false;
    if (typeof packagePrice !== 'number' || !Number.isFinite(packagePrice)
      || Math.round(packagePrice * 100) !== packagePriceCents) return false;
  }
  if (lastPayment !== null && lastPayment !== undefined) {
    const lp = lastPayment;
    if (lp && typeof lp === 'object' && isGoneLastPayment(lp)) return false;
    if (!lp || typeof lp !== 'object' || !Number.isSafeInteger(safeGet(lp, 'amountCents')) || safeGet(lp, 'amountCents') <= 0
      || typeof safeGet(lp, 'amount') !== 'number' || !Number.isFinite(safeGet(lp, 'amount'))
      || Math.round(safeGet(lp, 'amount') * 100) !== safeGet(lp, 'amountCents')
      || !validProfileHeaderStripDay(safeGet(lp, 'date'))) return false;
  }
  if (nextDueDate !== null && nextDueDate !== undefined
    && !validProfileHeaderStripDay(nextDueDate)) return false;
  return true;
}

// The label a strip actually prints: forge characters cleaned and a
// placeholder label reads 'Not set', exactly as build composes it —
// a forged strip cannot smuggle 'unknown' or a bidi flip on screen.
function stripPackageLabel(strip, labels) {
  const cleaned = cleanText(safeGet(strip, 'packageLabel'));
  if (!cleaned) return labels.notSet;
  return cleaned;
}

// A caller formatter that throws (or returns a non-string) falls
// back to the plain figure; the glance never crashes the profile.
function safeFormat(format, value) {
  try {
    const out = format(value);
    if (typeof out === 'string' && out !== '') {
      // A formatter can never smuggle a bidi flip or a placeholder
      // word onto the glance; the plain figure prints instead.
      const cleaned = cleanText(out);
      if (cleaned) return cleaned;
    }
    if (typeof out === 'number' && Number.isFinite(out)) return String(out);
  } catch { /* fall through to the plain figure */ }
  return defaultFormatAmount(value);
}

// A throwing/non-string date formatter falls back to the plain ISO
// day (never a money figure); the glance never crashes the profile.
function safeFormatDate(formatDay, day) {
  try {
    const out = formatDay(day);
    if (typeof out === 'string' && out !== '') {
      const cleaned = cleanText(out);
      if (cleaned) return cleaned;
    }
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
  parts.push(safeGet(strip, 'duesCents') === 0 ? L.noAmountDueText : `${L.dues} ${safeFormat(format, safeGet(strip, 'dues'))}${end}`);
  if (safeGet(strip, 'packagePriceCents') === null || safeGet(strip, 'packagePriceCents') === undefined) {
    parts.push(`${L.package} ${packageLabel}${end}`);
  } else {
    parts.push(`${L.package} ${packageLabel} (${safeFormat(format, safeGet(strip, 'packagePrice'))}${L.perMonth})${end}`);
  }
  if (safeGet(strip, 'lastPayment')) {
    parts.push(`${L.lastPayment} ${safeFormat(format, safeGet(safeGet(strip, 'lastPayment'), 'amount'))} on ${validProfileHeaderStripDay(safeGet(safeGet(strip, 'lastPayment'), 'date'))}${end}`);
  } else {
    parts.push(L.noPaymentYetText);
  }
  if (safeGet(strip, 'nextDueDate')) {
    parts.push(`${L.nextDue} ${validProfileHeaderStripDay(safeGet(strip, 'nextDueDate'))}${end}`);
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
  const dues = safeGet(strip, 'duesCents') === 0
    ? escapeHtml(L.noAmountDue)
    : escapeHtml(safeFormat(format, safeGet(strip, 'dues')));
  // Customer information card polish (2026-11-22): the package value
  // splits into a bold speed label and a compact price subtitle, so a
  // long 'label · price/month' string no longer stretches the Package
  // cell to three lines; no subtitle without a price (Plan 351:92).
  const packageValue = safeGet(strip, 'packagePriceCents') === null || safeGet(strip, 'packagePriceCents') === undefined
    ? `<strong class="phs-value">${escapeHtml(packageLabel)}</strong>`
    : `<strong class="phs-value">${escapeHtml(packageLabel)}</strong><span class="phs-value-sub">${escapeHtml(safeFormat(format, safeGet(strip, 'packagePrice')))}${escapeHtml(L.perMonth)}</span>`;
  const lastPayment = safeGet(strip, 'lastPayment')
    ? `${escapeHtml(safeFormat(format, safeGet(safeGet(strip, 'lastPayment'), 'amount')))} · ${escapeHtml(validProfileHeaderStripDay(safeGet(safeGet(strip, 'lastPayment'), 'date')))}`
    : escapeHtml(L.noPaymentYet);
  const nextDue = safeGet(strip, 'nextDueDate') ? escapeHtml(safeFormatDate(formatDay, validProfileHeaderStripDay(safeGet(strip, 'nextDueDate')))) : escapeHtml(L.notRecorded);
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
  return `<section class="profile-header-strip" id="phsStrip" aria-label="${escapeHtml(L.aria)}"><div class="phs-stat phs-pill phs-pill-dues${safeGet(strip, 'duesCents') === 0 ? ' phs-pill-dues-zero' : ''}"><span class="phs-label">${escapeHtml(L.dues)}</span><strong class="phs-value">${dues}</strong></div><div class="phs-stat phs-pill phs-pill-package"><span class="phs-label">${escapeHtml(L.package)}</span>${packageValue}</div><div class="phs-stat phs-pill phs-pill-last-payment"><span class="phs-label">${escapeHtml(L.lastPayment)}</span><strong class="phs-value">${lastPayment}</strong></div><div class="phs-stat phs-pill phs-pill-next-due"><span class="phs-label">${escapeHtml(L.nextDue)}</span><strong class="phs-value">${nextDue}</strong></div></section>`;
}
