// Plan 362 — Customer profile print card for the shop file.
//
// The shop keeps paper files, but the profile can only be read on
// screen, so the operator copies details by hand and the paper copy
// drifts from the app. This module is the missing piece: one
// single-page printable card composed from the profile's own figures
// (name, known-as name, mohalla and zone, package, the current
// month's bill tax, current dues, last payment, contact number,
// handling note), printed from the profile
// with a print date. It is a printout only: it changes no bill, no
// payment, and no customer record, and it holds no store of its own.
//
// The card is composed from figures the caller supplies — the same
// figures the profile already shows — and invents nothing:
//   - dues, package name and price, and the last payment come from
//     the profile's own balance figures;
//   - the known-as name comes from the profile's own known-as
//     derivation, and the handling note from the profile's own
//     handling-note record;
//   - the sales-tax row comes from the current month's bill tax
//     (through the receipt helper), the zone from the profile's own
//     zone, and the footer's human date from the caller's human-date
//     helper — the ISO print date stays the validated field.
// A figure the record does not carry reads "Not set" when it is a
// value the operator never entered (name, known-as name, mohalla,
// package, contact number — the same rule as the profile view's
// info groups, Plan 502) or "Not recorded" when it is a figure or
// event with no record behind it (current dues), or the plain-words
// equivalent for that row ("No payment yet", "No handling note
// recorded") instead of a blank or a guess. Money is integer cents
// throughout, so no float drift.
// Dates are strict YYYY-MM-DD calendar dates. The print date is
// supplied by the caller and is never invented here: a card with
// no usable print date is refused (null), because a shop file
// without a print date cannot be trusted. The caller may also pass
// the same date in human form (printDateDisplay) for the footer;
// the footer shows it when present and falls back to the ISO date,
// and the refusal rule still keys to the ISO date alone. Inputs are never
// mutated, and the module never reads storage, the clock, or the
// network.
//
// What this module is NOT, stated plainly:
//   - It is not the print template register, which records which
//     template version a printout uses and never creates a
//     printout itself.
//   - It is not the print queue log, which logs print jobs and
//     never prints anything by itself.
//   - It is not the QR khata card, which is a wallet card built
//     around a QR code; this card carries the full profile
//     figures and no QR code.
//   - It is not a receipt: a receipt records a payment, while
//     this card records no payment and carries no receipt number.

const DATE_RE = /^(\d{4})([-/.])(\d{2})\2(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/;

// Urdu, Arabic-Indic and fullwidth digits fold to ASCII so a date or
// amount typed on an Urdu keyboard reads the same figure.
function foldDigits(value) {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
export function validProfilePrintCardDay(value) {
  if (typeof value !== 'string') return null;
  const raw = foldDigits(value.trim()).replace(/[\uff0d\uff0f\uff0e]/g, (ch) => (ch === '\uff0d' ? '-' : ch === '\uff0f' ? '/' : '.'));
  if (!raw) return null;
  // Strict shape: a bare date, or a date with a real time after T or
  // a space. Trailing junk ('2026-11-06GARBAGE'), an impossible time
  // ('T99:99') and year 0000 are not dates.
  const match = DATE_RE.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1) return null;
  if (match[5] !== undefined
    && (Number(match[5]) > 23 || Number(match[6]) > 59
      || (match[7] !== undefined && Number(match[7]) > 59))) return null;
  // A timezone offset past +14:00 or with impossible minutes is
  // not a real time, however strict the date part looks.
  if (match[9] !== undefined && (Number(match[9]) > 14 || Number(match[10]) > 59)) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day > maxDay) return null;
  return `${match[1]}-${match[3]}-${match[4]}`;
}

// Placeholder spellings a half-filled record carries are not values:
// 'N/A', '-', 'null' and friends read as the row's own missing words.
const PLACEHOLDERS = new Set(['', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'notset', 'notrecorded', 'notchosen']);
// A compound placeholder ('Unknown / N/A', 'TBD - none') is still
// no value; a real compound ('Not Set Records') is kept whole.
function isCompoundPlaceholder(cleaned) {
  const folded = foldFullwidth(cleaned).toLowerCase()
    .replace(/\bn\s*\/\s*a\b/g, 'na')
    .replace(/\bnot[\s-]+(set|recorded|chosen)\b/g, 'not$1');
  const tokens = folded.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length === 0) return cleaned.trim() !== '' && !/[\p{L}\p{N}]/u.test(cleaned);
  return PLACEHOLDERS.has(tokens.join(''))
    || tokens.every((token) => PLACEHOLDERS.has(token));
}
function foldFullwidth(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks(value) {
  return value
    .replace(/[\u202a-\u202e\u200e\u200f]/g, ' ')
    .replace(/[\u200b-\u200d\u2060-\u2069\ufeff\u0640\u00ad\u061c]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}
function safeGet(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}

// One printed value, cleaned: a finite number prints as itself (a
// numeric customer/contact number is still a number), invisible and
// direction-forging marks are stripped, whitespace collapses to one
// space, and placeholders become empty so the row fallback speaks.
function text(value) {
  const raw = typeof value === 'string'
    ? value
    : (typeof value === 'number' && Number.isFinite(value)
      && (!Number.isInteger(value) || Number.isSafeInteger(value)) ? String(value) : '');
  const cleaned = stripMarks(raw).replace(/\s+/g, ' ').trim();
  const key = foldFullwidth(cleaned).toLowerCase().replace(/[^a-z0-9]/g, '');
  return PLACEHOLDERS.has(key) || isCompoundPlaceholder(cleaned) ? '' : cleaned;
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
  let num;
  if (typeof amount === 'number') {
    num = amount;
  } else if (typeof amount === 'string') {
    // A plain decimal only, after folding Urdu digits and grouping
    // commas: '۳٬۰۰۰' and '3,000.50' are figures, '0x10', '1e3'
    // and '10.005' (sub-cent) are not.
    // A currency word around the figure ('PKR 4,500', 'Rs. 4500',
    // '4500/-') names the same amount; it is not part of it.
    const folded = foldFullwidth(foldDigits(amount.trim()))
      .replace(/^pkr\s*/i, '').replace(/^rs\.?\s*/i, '')
      .replace(/\s*\/-$/, '').replace(/\s*pkr$/i, '')
      .replace(/[\u066C\uff0c]/g, ',').replace(/[\u066B\uff0e]/g, '.');
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(folded)) return null;
    num = Number(folded.replace(/,/g, ''));
  } else {
    return null;
  }
  if (!Number.isFinite(num) || num < 0) return null;
  const cents = Math.round(num * 100);
  // Sub-cent precision and figures too large for exact cents are
  // refused, never silently rounded into a different amount.
  if (Math.abs(num * 100 - cents) > 1e-6) return null;
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

function fromCents(cents) {
  return cents / 100;
}

// The last payment, or null: both a usable positive amount and a
// strict date are required. A payment with no amount or no date
// is not shown as a last payment — the card says plainly that
// no payment is recorded yet, rather than printing half a payment.
const GONE_PAYMENT_STATUSES = new Set(['voided', 'refunded', 'cancelled', 'canceled', 'removed', 'deleted', 'reversed']);
function isGoneFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', '1', '01', '001'].includes(value.trim().toLowerCase()));
}
function normalizeLastPayment(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  // A voided/refunded/deleted payment is not a last payment,
  // however usable its amount and date still look.
  const status = text(safeGet(raw, 'status')).toLowerCase().replace(/[^a-z]+/g, '');
  if (GONE_PAYMENT_STATUSES.has(status)) return null;
  for (const key of ['voided', 'refunded', 'cancelled', 'deleted', 'isDeleted', 'archived']) {
    if (isGoneFlag(safeGet(raw, key))) return null;
  }
  const amountCents = toLedgerCents(safeGet(raw, 'amount'));
  const date = validProfilePrintCardDay(safeGet(raw, 'date'));
  if (amountCents === null || amountCents <= 0 || !date) return null;
  return { amountCents, amount: fromCents(amountCents), date };
}

const defaultFormatAmount = (value) => `PKR ${String(value ?? '')}`;

// Build one single-page printable profile card as a standalone
// printable page, or null when the print date is missing or not a
// strict date. The caller supplies every figure from the profile
// itself (name, known-as name, mohalla, package, current dues,
// last payment, contact number, handling note, print date) plus
// the money formatter; this module composes them and invents
// nothing. All money is PKR, never converted.
export function buildProfilePrintCardHtml(rawInput = {}, formatAmount = defaultFormatAmount) {
  const input = rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput) ? rawInput : {};
  // A formatter that throws or returns a non-string must not lose
  // the whole card: fall back to the plain PKR figure.
  const format = (value) => {
    if (typeof formatAmount !== 'function') return defaultFormatAmount(value);
    try {
      const out = formatAmount(value);
      const cleanedOut = typeof out === 'string' ? stripMarks(out).replace(/\s+/g, ' ').trim() : '';
      // A placeholder formatter answer is no answer: the plain
      // PKR figure speaks instead of printing 'N/A' as money.
      return cleanedOut !== '' && !isCompoundPlaceholder(cleanedOut)
        ? cleanedOut : defaultFormatAmount(value);
    } catch {
      return defaultFormatAmount(value);
    }
  };
  const printDate = validProfilePrintCardDay(safeGet(input, 'printDate'));
  if (!printDate) return null;
  const businessName = text(safeGet(input, 'businessName')) || 'Shahdara ISP';
  const name = text(safeGet(input, 'customerName')) || 'Not set';
  // A leading '#' is the card's own mark, never doubled, and a
  // zero number is no number at all; '036' keeps its written form.
  const rawNumber = text(safeGet(input, 'customerNumber')).replace(/^#+\s*/, '');
  const number = /^0+$/.test(rawNumber) ? '' : rawNumber;
  const knownAs = text(safeGet(input, 'knownAs')) || 'Not set';
  // Plan 592: the Mohalla row carries the zone beside the mohalla,
  // joined with ' · ' — the card's own intra-row separator. Empties
  // are filtered first, exactly like the receipts, so a missing
  // mohalla never prints a stray separator and a missing pair still
  // reads 'Not set'. (The receipts join with ', ' and the view shows
  // Area and Zone as separate rows — neither surface joins with ' · ';
  // the separator is the card's own, chosen by the acceptance.)
  const mohallaText = text(safeGet(input, 'mohalla'));
  const zoneText = text(safeGet(input, 'zone'));
  const placeKey = (value) => foldFullwidth(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
  const mohalla = [mohallaText,
    zoneText && placeKey(zoneText) !== placeKey(mohallaText) ? zoneText : '']
    .filter(Boolean).join(' · ') || 'Not set';
  const packageLabel = text(safeGet(input, 'packageLabel'));
  const packagePriceCents = toLedgerCents(safeGet(input, 'packagePrice'));
  const packageLine = !packageLabel
    ? 'Not set'
    : packagePriceCents === null
      ? packageLabel
      : `${packageLabel} · ${format(fromCents(packagePriceCents))}/month`;
  // Plan 592: one sales-tax row, immediately after Package (receipt
  // order). The figure is the current month's bill tax in integer
  // cents, supplied by the caller through the receipt helper — never
  // the raw bill field, so a waived month carries no row. Cents,
  // never rupees: 19500c is PKR 195. Only a positive integer
  // renders; 0, negative, non-integer and non-numeric values never
  // render a row, and the package row stays the ex-tax price
  // (PKR 1000, never 1195). The label is the receipt label the
  // caller passes; the default below mirrors it so a direct caller
  // renders the same row.
  const salesTaxLabel = text(safeGet(input, 'salesTaxLabel')) || 'Sales tax / سیلز ٹیکس (19.5%)';
  const rawTaxCents = safeGet(input, 'salesTaxCents');
  const salesTaxCents = Number.isSafeInteger(rawTaxCents) && rawTaxCents > 0
    ? rawTaxCents
    : null;
  const duesCents = toLedgerCents(safeGet(input, 'outstanding'));
  const duesLine = duesCents === null
    ? 'Not recorded'
    : duesCents === 0
      ? 'No amount due'
      : format(fromCents(duesCents));
  const lastPayment = normalizeLastPayment(safeGet(input, 'lastPayment'));
  const lastPaymentLine = lastPayment
    ? `${format(lastPayment.amount)} · ${lastPayment.date}`
    : 'No payment yet';
  const rawContact = text(safeGet(input, 'contactNumber'));
  const contactNumber = (/^0+$/.test(rawContact) ? '' : rawContact) || 'Not set';
  const handlingNote = text(safeGet(input, 'handlingNote')) || 'No handling note recorded';
  const rows = [
    ['Known as', knownAs],
    ['Mohalla', mohalla],
    ['Package', packageLine],
    ...(salesTaxCents === null ? [] : [[salesTaxLabel, format(fromCents(salesTaxCents))]]),
    ['Current dues', duesLine],
    ['Last payment', lastPaymentLine],
    ['Contact number', contactNumber],
    ['Handling note', handlingNote],
  ];
  const rowsHtml = rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
  // Plan 592: the footer shows the caller's human print date when
  // one is passed and falls back to the ISO print date; the refusal
  // rule still keys to the ISO date alone.
  const rawDisplay = text(safeGet(input, 'printDateDisplay'));
  const printDateDisplay = validProfilePrintCardDay(rawDisplay) || rawDisplay || printDate;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Profile card — ${escapeHtml(name)}</title>\n<style>body{font-family:system-ui,sans-serif;color:#111;margin:0;padding:8px}@page{size:A4;margin:12mm}.ppc-card{max-width:170mm;margin:0 auto;border:2px solid #111;border-radius:10px;padding:16px}.ppc-card h1{font-size:20px;margin:0 0 2px}.ppc-card .ppc-sub{font-size:12px;color:#444;margin:0 0 12px}.ppc-card h2{font-size:17px;margin:0 0 10px}.ppc-card table{width:100%;border-collapse:collapse;font-size:14px}.ppc-card th{text-align:left;padding:6px 8px 6px 0;color:#444;font-weight:600;width:34%;vertical-align:top}.ppc-card td{padding:6px 0;vertical-align:top}.ppc-card .ppc-foot{font-size:11px;color:#444;margin-top:14px;border-top:1px solid #111;padding-top:8px}</style></head><body>\n<div class="ppc-card"><h1>${escapeHtml(businessName)}</h1><p class="ppc-sub">Customer profile card</p>\n<h2>${escapeHtml(name)}${number ? ` <span>#${escapeHtml(number)}</span>` : ''}</h2>\n<table>${rowsHtml}</table>\n<p class="ppc-foot">Printed on ${escapeHtml(printDateDisplay)} · Shop file copy — figures as recorded on the print date.</p>\n</div>\n</body></html>`;
}
