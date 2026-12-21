// Quick Collect receipt share draft (Plan 443): the receipt's share
// text, prepared right after a Quick Collect save so the operator
// reads it first, then sends it or copies it — never the other way
// round. Today the success screen only offers a button that opens the
// messaging app straight away with the full receipt text, so the
// operator never sees what is about to go out. This plan adds only the
// missing piece: one visible draft of that same text, on the success
// screen.
//
// QC receipt-modal overhaul: the draft is a collapsible accordion,
// collapsed by default, with a Copy Text button in the header that is
// visible without expanding. The old Send / Dismiss mini-row is gone:
// the main Send WhatsApp Receipt button sends, and the accordion being
// collapsed IS the hidden state (reversible, unlike Dismiss, which hid
// the draft for the receipt with no way back). The expanded preview and
// the copied text are the same string — the dispatch's own text.
//
// Where the text comes from, so the draft can never drift from what
// Send will send: the caller supplies the text the dispatch already
// builds for this receipt — the ordinary receipt text for a single
// payment, the combined-receipt text for a split collection (both
// legs, both real receipt numbers, one total; a combined number is
// never fabricated). The draft carries the receipt's own figures
// beside the text, and the match check proves them against the
// receipt on the same fixture before the draft is ever shown.
//
// What this module NEVER does, stated plainly:
//   - it never sends anything: Send is the operator's tap, and the
//     wiring routes it through the success screen's existing
//     messaging dispatch, exactly as the existing button does; Copy
//     is the operator's tap too, and the wiring copies the same
//     string through the clipboard path the no-phone fallback uses;
//   - it never changes a bill, a payment, a receipt, or a customer
//     record, and it never touches the confirmation draft, the
//     monthly statement draft, or the whole-history share text —
//     those are separate drafts for separate messages, and this
//     draft is the receipt's own share text only;
//   - it never invents a figure: a receipt with no usable number,
//     amount, method, date, or month, or with no text to share,
//     yields no draft at all, never a guessed one;
//   - it never reads storage, the clock, or the page, takes one
//     other module — the pure display formatter (receipt-sequence.js)
//     — and never mutates an input.

import { formatReceiptDisplayNumber } from './receipt-sequence.js';

const RECEIPT_SHARE_DRAFT_DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/;
const RECEIPT_SHARE_DRAFT_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const RECEIPT_SHARE_DRAFT_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const RECEIPT_SHARE_DRAFT_HEADING_TEXT = 'Receipt share draft';
export const RECEIPT_SHARE_DRAFT_PREVIEW_TEXT = 'Preview WhatsApp Message Text';
export const RECEIPT_SHARE_DRAFT_COPY_TEXT = 'Copy Text';
export const RECEIPT_SHARE_DRAFT_NO_RECEIPT_TEXT = 'No receipt to share.';

function urduDigitsToAscii(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

// Plain-decimal only: boolean/array/hex/exponent is not money; Urdu
// digits and grouped text read as typed.
function receiptShareDraftNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = urduDigitsToAscii(value.trim())
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\s]/g, '')
    .replace(/\u066c/g, ',').replace(/\uff0c/g, ',').replace(/\uff0e/g, '.').replace(/\u066b/g, '.')
    .replace(/\uff0b/g, '+').replace(/[\uff0d\u2212]/g, '-')
    .replace(/^(?:pkr|rs\.?|روپے)/i, '').replace(/(?:pkr|rs\.?|روپے)$/i, '').replace(/\/-$/, '');
  if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(num) ? num : null;
}

// Re-audit: bidi/invisible marks never ride into the share text,
// and a placeholder ('—', 'N/A', ...) is no value at all.
function text(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u00ad\u0640\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
      .replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
    : '';
}
// Re-audit 1558: a gone receipt/leg never shares, and an absurd
// figure (over PKR 100,000,000) is damaged input.
const SHARE_GONE_KEYS = new Set(['void', 'voided', 'cancelled', 'canceled', 'deleted', 'archived', 'inactive', 'reversed', 'refunded', 'bounced', 'failed', 'returned', 'منسوخ']);
function shareGoneRecord(record) {
  if (!record || typeof record !== 'object') return false;
  for (const field of ['voided', 'cancelled', 'canceled', 'deleted', 'archived', 'inactive', 'reversed']) {
    let v; try { v = record[field]; } catch { return true; }
    if (v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', '1', 'ہاں'].includes(text(v).toLowerCase()))) return true;
  }
  for (const field of ['status', 'state']) {
    let v; try { v = record[field]; } catch { return true; }
    if (typeof v === 'string' && text(v).toLowerCase().split(/[^\p{L}\p{N}]+/u).some((tok) => SHARE_GONE_KEYS.has(tok))) return true;
  }
  return false;
}
const SHARE_ABSURD_CENTS = 10000000000;
const RECEIPT_SHARE_DRAFT_PLACEHOLDERS = new Set(['', '—', '-', '–', 'n/a', 'na', 'n.a.', 'null', 'undefined', 'not set', 'none', '.', 'نامعلوم']);
function realText(value) {
  const cleaned = text(value).replace(/\s+/g, ' ');
  return RECEIPT_SHARE_DRAFT_PLACEHOLDERS.has(cleaned.toLowerCase()) ? '' : cleaned;
}


// Re-audit 1955: Urdu method names and separator spellings are the
// same method; the stored spelling is never rewritten.
function canonicalMethod(value) {
  const cleaned = realText(value);
  if (!cleaned) return '';
  const key = cleaned.toLowerCase().replace(/[-_\s]+/g, '');
  if (key === 'cash' || key === 'نقد') return 'Cash';
  if (key === 'easypaisa' || key === 'ایزیپیسہ') return 'Easypaisa';
  if (key === 'jazzcash' || key === 'جازکیش') return 'JazzCash';
  if (key === 'cheque' || key === 'check' || key === 'چیک') return 'Cheque';
  return cleaned;
}
function safeField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}
function phoneText(value) {
  if (Number.isSafeInteger(value) && value > 0) return String(value);
  return realText(value);
}
function phoneKey(value) {
  let digits = urduDigitsToAscii(phoneText(value)).replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) digits = `0${digits.slice(2)}`;
  return digits;
}
function customerNumberText(value) {
  const raw = Number.isSafeInteger(value) && value > 0 ? String(value)
    : urduDigitsToAscii(text(value)).replace(/^#\s*/, '').replace(/\s+/g, '');
  return /^\d{1,12}$/.test(raw) && /[1-9]/.test(raw) ? raw : '';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function isLeapReceiptShareYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

// A missing, boolean or blank figure is not a number, never zero:
// Number(null) is 0 and Number(true) is 1, and both would invent an
// amount out of nothing. The value is in rupees; the result is in
// integer cents.
export function receiptShareDraftFigureCents(value) {
  const rupees = receiptShareDraftNumber(value);
  if (rupees === null) return null;
  // A sub-cent figure never moves the shared amount.
  if (Math.abs(rupees * 100 - Math.round(rupees * 100)) >= 1e-6) return null;
  const cents = Math.round(rupees * 100);
  return Number.isSafeInteger(cents) && Math.abs(cents) <= SHARE_ABSURD_CENTS ? cents : null;
}

// The value is already in integer cents (a split total, for example).
function receiptShareDraftCentsDirect(value) {
  const cents = typeof value === 'string' && /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})$/.test(urduDigitsToAscii(value.trim()).replace(/\u066c/g, ',').replace(/\uff0c/g, ',').replace(/\s+/g, ''))
    ? Number(urduDigitsToAscii(value.trim()).replace(/[,\s\u066c\uff0c]/g, ''))
    : receiptShareDraftNumber(value);
  if (cents === null) return null;
  const rounded = Math.round(cents);
  return Number.isSafeInteger(rounded) && Math.abs(rounded) <= SHARE_ABSURD_CENTS ? rounded : null;
}

export function receiptShareDraftIsStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = RECEIPT_SHARE_DRAFT_DATE_RE.exec(urduDigitsToAscii(text(value)));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const days = RECEIPT_SHARE_DRAFT_DAYS_IN_MONTH[month - 1] + (month === 2 && isLeapReceiptShareYear(year) ? 1 : 0);
  return day >= 1 && day <= days;
}

export function receiptShareDraftIsStrictMonth(value) {
  if (typeof value !== 'string') return false;
  const month = urduDigitsToAscii(text(value));
  const year = Number(month.slice(0, 4));
  return RECEIPT_SHARE_DRAFT_MONTH_RE.test(month) && year >= 1900 && year <= 2100;
}
function canonicalShareDate(value) {
  const date = urduDigitsToAscii(text(value));
  return receiptShareDraftIsStrictDate(date) ? date : '';
}
function canonicalShareMonth(value) {
  const month = urduDigitsToAscii(text(value));
  return receiptShareDraftIsStrictMonth(month) ? month : '';
}

// Min-0 decimals, grouped like the other live lines: 300000 cents
// reads '3,000', 150050 cents reads '1,500.5'.
export function formatReceiptShareDraftAmount(cents) {
  const direct = receiptShareDraftCentsDirect(cents);
  const safe = direct !== null && direct > 0 ? direct : 0;
  return (safe / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// The amount behind a receipt, in integer cents: a single payment's
// amount in rupees, or a split collection's combined total (already
// in cents, with the rupee total as fallback).
function receiptShareDraftAmountCents(receipt) {
  const split = safeField(receipt, 'splitTender');
  if (split && Array.isArray(safeField(split, 'legs'))) {
    const direct = receiptShareDraftCentsDirect(safeField(split, 'totalReceivedCents'));
    if (direct !== null) return direct;
    return receiptShareDraftFigureCents(safeField(split, 'totalReceived'));
  }
  return receiptShareDraftFigureCents(safeField(receipt, 'amount'));
}

// The method behind a receipt: one method, or the split legs' methods
// in leg order, joined the way the image share already joins them.
function receiptShareDraftMethod(receipt) {
  const split = safeField(receipt, 'splitTender');
  if (split && Array.isArray(safeField(split, 'legs'))) {
    const seen = new Set();
    return safeField(split, 'legs').map((leg) => canonicalMethod(safeField(leg, 'method'))).filter((method) => {
      if (!method) return false;
      const key = method.replace(/\s+/g, ' ').toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).join(' + ');
  }
  return canonicalMethod(safeField(receipt, 'method'));
}

// The receipt number(s) behind a receipt: one number, or the split
// legs' real numbers in leg order. A split has no single number of
// its own, and none is ever fabricated.
function receiptShareDraftNumbers(receipt) {
  const split = safeField(receipt, 'splitTender');
  if (split && Array.isArray(safeField(split, 'legs'))) {
    return {
      receiptNumber: '',
      // QC receipt numbering: each leg shows its own global sequence
      // as #NNNN; a leg without one falls back to its stored number,
      // never blank. (text() takes strings only — the formatter
      // already returns a string.)
      receiptNumbers: safeField(split, 'legs').map((leg) => text(formatReceiptDisplayNumber(leg))).filter(Boolean),
    };
  }
  // QC receipt numbering: the draft carries the global sequence as
  // #NNNN when the receipt has one; the stored number stays the
  // fallback for legacy receipts recorded before the feature.
  return { receiptNumber: text(formatReceiptDisplayNumber(receipt)), receiptNumbers: [] };
}

// The sales tax recorded on the receipt's bill, in integer cents —
// null when the receipt carries no tax. A missing, boolean or blank
// figure is not a number, never zero.
function receiptShareDraftSalesTaxCents(receipt) {
  // Strict integer cents only: hex/exponent/fractional/unsafe or
  // string tax is no tax figure, never an invented one.
  const cents = safeField(receipt, 'salesTaxCents');
  return Number.isSafeInteger(cents) && cents > 0 && cents <= SHARE_ABSURD_CENTS ? cents : null;
}

// Prepare one share draft from the saved payment and its receipt, plus
// the share text the dispatch already builds for it. Returns null
// when there is nothing safe to share — no usable receipt number,
// amount, method, date, or month, no customer name, or no text —
// never a guessed figure.
function receiptShareDraftForInner(receipt, shareText) {
  if (!receipt || typeof receipt !== 'object') return null;
  if (shareGoneRecord(receipt)) return null;
  const draftText = text(shareText);
  if (realText(shareText) === '') return null;
  const numbers = receiptShareDraftNumbers(receipt);
  if (numbers.receiptNumber === '' && numbers.receiptNumbers.length === 0) return null;
  const split = safeField(receipt, 'splitTender');
  const amountCents = receiptShareDraftAmountCents(receipt);
  if (amountCents === null || amountCents <= 0) return null;
  // Duplicate leg receipt numbers, or a split total that disagrees
  // with the legs' own amounts, is never shareable.
  if (split && Array.isArray(safeField(split, 'legs'))) {
    const seenNumbers = new Set();
    for (const number of numbers.receiptNumbers) {
      // '#0001' and '1' are the same receipt, never two legs.
      const key = urduDigitsToAscii(number).toLowerCase().replace(/^#/, '').replace(/^0+(?=\d)/, '');
      if (seenNumbers.has(key)) return null;
      seenNumbers.add(key);
    }
    if (safeField(split, 'legs').length) {
      // Every leg amount must prove the split total; a leg with no
      // usable amount leaves the total unverifiable, never shared.
      let legTotalCents = 0;
      for (const leg of safeField(split, 'legs')) {
        if (shareGoneRecord(leg)) return null;
        const legCents = receiptShareDraftFigureCents(safeField(leg, 'amount')) ?? receiptShareDraftCentsDirect(safeField(leg, 'amountCents'));
        if (legCents === null || legCents <= 0) return null;
        legTotalCents += legCents;
      }
      if (legTotalCents !== amountCents) return null;
    }
  }
  const method = receiptShareDraftMethod(receipt);
  if (method === '') return null;
  const date = canonicalShareDate(safeField(split, 'date')) || canonicalShareDate(safeField(receipt, 'date'));
  if (!date) return null;
  const month = canonicalShareMonth(safeField(split, 'month')) || canonicalShareMonth(safeField(receipt, 'month'));
  if (!month) return null;
  const customerName = realText(safeField(receipt, 'customerName'));
  if (customerName === '') return null;
  // Optional fields are read separately: a damaged phone, tax or
  // customer number never drops an otherwise safe draft.
  const customerNumber = customerNumberText(safeField(receipt, 'customerNumber'));
  return {
    receiptNumber: numbers.receiptNumber,
    receiptNumbers: numbers.receiptNumbers,
    customerName,
    customerNumber,
    amountCents,
    method,
    date,
    month,
    phone: phoneText(safeField(receipt, 'phone')),
    // Polish #11: the sales tax figure, proved against the receipt by
    // the match check below — a draft can never show a tax the receipt
    // does not carry. Null when the receipt carries no tax.
    salesTaxCents: receiptShareDraftSalesTaxCents(receipt),
    text: draftText,
  };
}

// The acceptance, stated as a function: the draft's figures match the
// saved payment and its receipt on the same fixture. Any tampered
// figure — amount, method, date, month, name, or receipt number —
// fails the match.
function receiptShareDraftMatchesReceiptInner(draft, receipt) {
  if (!draft || typeof draft !== 'object') return false;
  if (realText(draft.text) === '') return false;
  const expected = receiptShareDraftFor(receipt, draft.text);
  if (!expected) return false;
  if (draft.receiptNumber !== expected.receiptNumber) return false;
  if (!Array.isArray(draft.receiptNumbers)) return false;
  if (draft.receiptNumbers.length !== expected.receiptNumbers.length) return false;
  for (let i = 0; i < draft.receiptNumbers.length; i += 1) {
    if (draft.receiptNumbers[i] !== expected.receiptNumbers[i]) return false;
  }
  if (draft.amountCents !== expected.amountCents) return false;
  if (canonicalMethod(draft.method) !== expected.method) return false;
  if (canonicalShareDate(draft.date) !== expected.date) return false;
  if (canonicalShareMonth(draft.month) !== expected.month) return false;
  if (realText(draft.customerName) !== expected.customerName) return false;
  if (customerNumberText(draft.customerNumber) !== expected.customerNumber) return false;
  if (phoneKey(draft.phone) !== phoneKey(expected.phone)) return false;
  // Polish #11: the tax figure is part of the match — a draft whose
  // tax disagrees with the receipt's recorded tax never shows. The
  // null-coalescing keeps drafts built before this field existed
  // (no key at all) matching an untaxed receipt.
  if ((draft.salesTaxCents ?? null) !== (expected.salesTaxCents ?? null)) return false;
  return true;
}

function receiptShareDraftTextInner(draft) {
  return draft && typeof draft === 'object' ? text(draft.text) : '';
}

// One plain line naming the draft: number, amount, method, date.
function receiptShareDraftLineTextInner(draft) {
  if (!draft || typeof draft !== 'object') return '';
  if (!realText(draft.customerName) || !realText(draft.method) || !canonicalShareDate(draft.date)
    || !Number.isSafeInteger(draft.amountCents) || draft.amountCents <= 0 || draft.amountCents > SHARE_ABSURD_CENTS) return '';
  const legNumbers = Array.isArray(draft.receiptNumbers)
    ? draft.receiptNumbers.map((number) => urduDigitsToAscii(realText(number)))
    : [];
  if (legNumbers.some((number) => number === '')) return '';
  const numbers = realText(draft.receiptNumber) !== ''
    ? urduDigitsToAscii(realText(draft.receiptNumber))
    : legNumbers.join(', ');
  if (numbers === '') return '';
  const label = realText(draft.receiptNumber) !== '' ? 'Receipt' : 'Receipts';
  const customerNumber = customerNumberText(draft.customerNumber);
  const who = customerNumber !== '' ? `${realText(draft.customerName)} (#${customerNumber})` : realText(draft.customerName);
  return `${label} ${numbers} · ${who} · PKR ${formatReceiptShareDraftAmount(draft.amountCents)} · ${canonicalMethod(draft.method)} · ${canonicalShareDate(draft.date)}`;
}

// The draft as shown: a collapsible accordion, collapsed by default.
// The header carries the preview toggle ("Preview WhatsApp Message
// Text") and a Copy Text button that is visible WITHOUT expanding; the
// one-line summary sits under the header so the operator can see which
// receipt the preview is for. The expanded preview is the share text
// exactly as it will go out, wrapped (pre-wrap) — never clipped. The
// Copy icon is a data-ds-icon hook: the caller fills it (this module
// takes no other module). The buttons only ask; the wiring toggles or
// copies, and nothing here posts anything.
function receiptShareDraftHtmlInner(draft) {
  if (!draft || typeof draft !== 'object') return '';
  const line = receiptShareDraftLineText(draft);
  if (line === '' || text(draft.text) === '') return '';
  return `<div class="rsd-share-draft" role="region" aria-label="${escapeHtml(RECEIPT_SHARE_DRAFT_HEADING_TEXT)}">`
    + '<div class="rsd-share-draft-header">'
    + `<button type="button" class="rsd-share-draft-toggle" data-rsd-toggle aria-expanded="false"><span class="rsd-share-draft-chevron" aria-hidden="true">\u25b6</span><span class="rsd-share-draft-title">${escapeHtml(RECEIPT_SHARE_DRAFT_PREVIEW_TEXT)}</span></button>`
    + `<button type="button" class="rsd-share-draft-copy" data-rsd-copy><span data-ds-icon="Copy"></span><span>${escapeHtml(RECEIPT_SHARE_DRAFT_COPY_TEXT)}</span></button>`
    + '</div>'
    + `<p class="rsd-share-draft-line">${escapeHtml(line)}</p>`
    + '<div class="rsd-share-draft-body" data-rsd-body hidden>'
    + `<pre class="rsd-share-draft-text">${escapeHtml(text(draft.text))}</pre>`
    + '</div></div>';
}

// Re-audit 1558: throwing fields are damaged input, never a crash.
export function receiptShareDraftFor(receipt, shareText) { try { return receiptShareDraftForInner(receipt, shareText); } catch { return null; } }
export function receiptShareDraftMatchesReceipt(draft, receipt) { try { return receiptShareDraftMatchesReceiptInner(draft, receipt); } catch { return false; } }
export function receiptShareDraftText(draft) { try { return receiptShareDraftTextInner(draft); } catch { return ''; } }
export function receiptShareDraftLineText(draft) { try { return receiptShareDraftLineTextInner(draft); } catch { return ''; } }
export function receiptShareDraftHtml(draft) { try { return receiptShareDraftHtmlInner(draft); } catch { return ''; } }
