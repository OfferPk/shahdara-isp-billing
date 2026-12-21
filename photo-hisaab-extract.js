/**
 * photo-hisaab-extract.js - Photo se Hisaab: pure OCR-text analysis.
 *
 * Takes the raw text Tesseract reads from a photo and turns it into a
 * typed, confidence-marked extraction the review screen can show and
 * the user can correct before anything is written. No DOM, no storage,
 * no OCR engine here — the scanner module owns the camera and the
 * Tesseract worker; this module owns the text.
 *
 * Pipeline: OCR text -> classifyPhotoText -> type-specific extractor ->
 * buildReviewModel (warnings + write summary, needs state) -> user edits
 * every field on the review screen (ALL fields are editable inputs) ->
 * applyReviewEdits -> photo-hisaab-apply.js writes through the existing
 * write paths (addExpense / addProviderBillMirror / recordInboxPayment).
 *
 * HARD RULES (H1-H5, standing): the Nayatel extractor deliberately
 * NEVER extracts an account no. / bill ID / consumer no. — amount +
 * date + period only. Customer identification is by phone match first,
 * then sender-name match (app receipts mask the sender account, so
 * the phone is structurally absent); a shared / missing / archived
 * phone or an ambiguous name never guesses a customer.
 *
 * Fake data only in tests — never a real customer name, phone, amount
 * or TID from a user screenshot.
 */

import { t } from './nav-language.js';
import { pktDate, EXPENSE_CATEGORIES, INVENTORY_CATEGORIES } from './phase3.js';
import {
  parseEasypaisaEmail,
  parseEasypaisaAmount,
  parsePakistanDateTime,
  normalizeEasypaisaPhone
} from './easypaisa-parser.js';
import { parseJazzCashText } from './jazzcash-parser.js';
import {
  matchCustomerByPhone,
  matchCustomerByName,
  findCandidateBillMonth
} from './payments-inbox.js';
import { findDuplicatePaymentReference, formatPKR } from './core.js';
import { UPSTREAM_PROVIDER_NAMES } from './upstream-providers.js';

export const PHOTO_HISAAB_TYPES = Object.freeze(['nayatel', 'electricity', 'shop', 'payment', 'unknown']);
export const OPERATOR_RECEIVER_CHECK_SKIP = 'unchecked';

/** Urdu / Arabic-Indic digits -> Latin, NFKC, collapse horizontal space. Newlines are kept: shop-bill lines matter. */
export function normalizeOcrText(text) {
  if (!text || typeof text !== 'string') return '';
  return String(text)
    .normalize('NFKC')
    // Zero-width and bidi controls never carry meaning in a bill or
    // receipt; left in, they split labels and figures OCR read fine.
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\ufe00-\ufe0f]/g, '')
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    })
    // Urdu thousands / decimal separators read as , and .
    .replace(/٬/g, ',')
    .replace(/٫/g, '.')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

/** Urdu / Arabic-Indic / fullwidth digits -> Latin, for edited values. */
function foldDigits(value) {
  if (value === null || value === undefined || typeof value === 'object') return '';
  return String(value).normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.codePointAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  }).replace(/٬/g, ',').replace(/٫/g, '.');
}

/** Clean display text: NFKC, tatweel / variation-selector / bidi
 *  controls out, spaces collapsed. Urdu text itself always stays. */
function cleanText(value) {
  if (value === null || value === undefined || typeof value === 'object') return '';
  return String(value).normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\ufe00-\ufe0f]/g, '')
    .replace(/\s+/g, ' ').trim();
}

/** Compound placeholder spellings read blank, never as a name / TID /
 *  value. Urdu text is never a placeholder: its letters never fold
 *  into the placeholder key set below. */
function blankPlaceholder(value) {
  const text = cleanText(value);
  // Non-Latin (Urdu) letters are real text, never a placeholder.
  if (/[^\x00-\x7f]/.test(text)) return text;
  const key = text.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return ['', 'na', 'none', 'null', 'nil', 'unknown', 'notset',
    'notavailable', 'missing', 'blank', 'tbd'].includes(key) ? '' : text;
}

/** A real YYYY-MM month (Urdu/fullwidth digits, dot/slash and
 *  month-name spellings fold), else ''. */
function validMonth(value) {
  const text = foldDigits(value).trim();
  let match = text.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])(?:[-/.]\d{1,2})?$/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}`;
  match = text.match(/^(0?[1-9]|1[0-2])[-/.](\d{4})$/);
  if (match) return `${match[2]}-${match[1].padStart(2, '0')}`;
  match = text.match(/^([A-Za-z]{3,9})[-/ ](\d{4})$/);
  if (match) {
    const parsed = parsePakistanDateTime(`01-${match[1]}-${match[2]}`);
    if (parsed.date) return parsed.date.slice(0, 7);
  }
  return '';
}

/** Canonical ISO date from dot/slash/dash or month-name spellings;
 *  an impossible calendar date reads ''. */
function canonicalDate(value) {
  const text = foldDigits(value).trim().replace(/[T ].*$/, '');
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  let y, m, d;
  if (match) { [, y, m, d] = match; }
  else if ((match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) { [, d, m, y] = match; }
  else {
    const parsed = parsePakistanDateTime(text);
    return parsed.date || '';
  }
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === iso ? iso : '';
}

/** Canonical record id: fullwidth folds, a pure numeric id drops
 *  leading zeros, letter ids compare case-insensitively. */
function canonicalId(value) {
  const text = foldDigits(value).trim();
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text.toLowerCase();
}

/** Getter-safe field read: a damaged row drops, never crashes. */
function safeField(row, key) {
  try { return row && typeof row === 'object' ? row[key] : undefined; } catch { return undefined; }
}


function moneyToken(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  // Strict reading: Urdu digits and commas count; a boolean, array,
  // object, hex, negative or junk-suffixed figure is not money.
  if (typeof value !== 'string') return null;
  const cleaned = foldDigits(value).trim()
    .replace(/^(?:rs\.?|pkr|rupees?)\s*/i, '').replace(/\s*(?:rs\.?|pkr|rupees?)$/i, '')
    .replace(/,/g, '').replace(/(\d)\s+(?=\d)/g, '$1').replace(/\/-$/, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/** First Rs figure on a line, or null. */
function rsFigureOnLine(line) {
  if (!line) return null;
  const match = line.match(/(?:rs\.?|pkr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  return match ? moneyToken(match[1]) : null;
}

/** Largest Rs figure anywhere in the text, or null. */
function largestRsFigure(text) {
  let best = null;
  for (const match of String(text).matchAll(/(?:rs\.?|pkr)\s*([\d,]+(?:\.\d{1,2})?)/gi)) {
    const value = moneyToken(match[1]);
    if (value !== null && (best === null || value > best)) best = value;
  }
  return best;
}

/**
 * Finds a calendar date in free text. Labelled dates win ("Bill Date",
 * "Issue Date", "Date"), then any DD-MMM-YYYY / DD/MM/YYYY /
 * YYYY-MM-DD occurrence. Returns { date, confidence } or null.
 */
export function parseBillDate(text, referenceDate = new Date()) {
  const clean = normalizeOcrText(text);
  if (!clean) return null;
  // A bill / issue / invoice date is the document date; a due or
  // payment date printed above it must not win by position alone.
  const labelled = clean.match(/(?:bill|issue|billing|invoice)\s*date\s*[:\-]?\s*([^\n]{1,40})/i)
    || clean.match(/(?:payment|due|transaction|txn)\s*date\s*[:\-]?\s*([^\n]{1,40})/i);
  const candidates = [];
  if (labelled) candidates.push(labelled[1]);
  const datePattern = /(\d{1,2}[-/. ][A-Za-z]{3,9}[-/. ]\d{4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g;
  for (const match of clean.matchAll(datePattern)) candidates.push(match[0]);
  for (let i = 0; i < candidates.length; i++) {
    const parsed = parsePakistanDateTime(candidates[i]);
    const date = parsed.date || canonicalDate(candidates[i].match(datePattern)?.[0] || candidates[i]);
    if (date) return { date, confidence: i === 0 && labelled ? 'high' : 'low' };
  }
  return null;
}

function billMonthFromPeriod(text) {
  const clean = normalizeOcrText(text);
  const period = clean.match(/(?:billing|bill)\s*period\s*[:\-]?\s*([^\n]{1,50})/i);
  if (!period) return '';
  const monthName = period[1].match(/([A-Za-z]{3,9})[-/ ](\d{4})/);
  if (monthName) {
    const parsed = parsePakistanDateTime(`01-${monthName[1]}-${monthName[2]}`);
    if (parsed.date) return parsed.date.slice(0, 7);
  }
  const iso = period[1].match(/(\d{4})[-/.](0?[1-9]|1[0-2])/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}`;
  const slash = period[1].match(/(0?[1-9]|1[0-2])[-/.](\d{4})/);
  if (slash) return `${slash[2]}-${slash[1].padStart(2, '0')}`;
  const firstDate = parseBillDate(period[1]);
  if (firstDate) return firstDate.date.slice(0, 7);
  return '';
}

// ---------------------------------------------------------------------------
// Classifier
// ---------------------------------------------------------------------------

/**
 * Scores OCR text for each document type; highest wins. Below threshold
 * (or a tie the rules cannot break) the photo is 'unknown' and the
 * review screen offers a manual type pick. A payment-receipt signal
 * wins only when a TID is present; otherwise a shop bill wins.
 */
export function classifyPhotoText(ocrText) {
  const text = normalizeOcrText(ocrText);
  const lower = text.toLowerCase();
  const signals = [];
  const hasTid = /(?:trx\s*id|transaction\s*id|txn\s*id|\btid\b)\s*[:#]?\s*[A-Za-z0-9][A-Za-z0-9\-]{5,31}/i.test(text);
  const hasRs = /(?:rs\.?|pkr)\s*[\d,]+/i.test(text);
  const hasPhone = /(?<!\d)(?:\+?92|0)?3\d{9}(?!\d)/.test(text);
  const hasTotal = /(?:grand\s+total|net\s+payable|net\s+total|^total\b|total\s+amount)/im.test(text);

  let nayatel = 0;
  let electricity = 0;
  let shop = 0;
  let payment = 0;
  if (lower.includes('nayatel')) { nayatel += 3; signals.push('nayatel'); }
  // Electricity (bijli) bill — disco name / utility word is the strong
  // signal (+3); a bare "Consumer No." / "Reference No." is weak (+1),
  // because Nayatel bills carry a consumer number too and must keep
  // winning on their own keyword. 'units' is deliberately NOT a signal
  // — shop bills sell items by units.
  if (/(bijli|electricity|iesco|lesco|mepco|fesco|gepco|hesco|sepco|qesco|pesco|tesco|wapda|k-electric|kelectric|\bkwh\b)/i.test(text)) { electricity += 3; signals.push('electricity'); }
  if (/(consumer|reference\s*no)/i.test(text)) { electricity += 1; signals.push('consumer-ref'); }
  if (/(bill|invoice|amount due|billing period)/i.test(text)) { nayatel += 2; electricity += 2; signals.push('bill-words'); }
  if (hasRs) { nayatel += 1; electricity += 1; shop += 1; payment += 1; signals.push('rs-amount'); }
  if (lower.includes('easypaisa') || lower.includes('jazzcash')) { payment += 3; signals.push('wallet-app'); }
  if (hasTid) { payment += 2; signals.push('tid'); }
  if (hasPhone) { payment += 1; signals.push('phone'); }
  if (hasTotal) { shop += 2; signals.push('total'); }
  const lineMatches = text.split('\n').filter(line => shopLineParts(line)).length;
  if (lineMatches >= 1) { shop += 1; signals.push('item-lines'); }

  const scores = { nayatel, electricity, shop, payment };
  const best = Math.max(nayatel, electricity, shop, payment);
  if (best < 2) return { type: 'unknown', score: best, scores, signals };
  if (payment === best && hasTid) return { type: 'payment', score: best, scores, signals };
  if (nayatel === best && nayatel > shop) return { type: 'nayatel', score: best, scores, signals };
  if (electricity === best && electricity > shop) return { type: 'electricity', score: best, scores, signals };
  if (shop === best) return { type: 'shop', score: best, scores, signals };
  if (electricity === best) return { type: 'electricity', score: best, scores, signals };
  if (nayatel === best) return { type: 'nayatel', score: best, scores, signals };
  return { type: 'unknown', score: best, scores, signals };
}

// ---------------------------------------------------------------------------
// Nayatel bill (type 1)
// ---------------------------------------------------------------------------

/**
 * Amount + date + period only. Account no. / bill ID / consumer no.
 * are deliberately never read, even though they are printed on the bill.
 */
export function extractNayatelBill(ocrText, referenceDate = new Date()) {
  const text = normalizeOcrText(ocrText);
  const lines = text.split('\n');
  let amount = null;
  let amountConfidence = 'missing';
  for (const line of lines) {
    if (/(amount due|total payable|amount payable|bill amount|total amount|net payable)/i.test(line)) {
      const value = rsFigureOnLine(line);
      // A printed Rs 0 is a missing figure, not a high-confidence
      // zero bill: it must not block the largest-figure fallback.
      if (value !== null && value > 0) { amount = value; amountConfidence = 'high'; break; }
    }
  }
  if (amount === null) {
    amount = largestRsFigure(text);
    if (amount !== null && amount > 0) amountConfidence = 'low';
    else amount = null;
  }
  const foundDate = parseBillDate(text, referenceDate);
  const date = foundDate ? foundDate.date : pktDate(referenceDate);
  const dateConfidence = foundDate ? foundDate.confidence : 'missing';
  const periodMonth = billMonthFromPeriod(text);
  const billMonth = periodMonth || date.slice(0, 7);
  const paidVia = text.match(/paid\s+via\s*[:\-]?\s*([^\n]{1,40})/i);
  return {
    type: 'nayatel',
    provider: 'Nayatel',
    amount,
    date,
    billMonth,
    method: paidVia ? blankPlaceholder(paidVia[1]).slice(0, 50) : '',
    note: '',
    confidence: {
      amount: amountConfidence,
      date: dateConfidence,
      billMonth: periodMonth ? 'high' : 'low'
    }
  };
}

export function buildNayatelBillFields(extraction) {
  const safe = extraction && typeof extraction === 'object' ? extraction : {};
  const date = canonicalDate(safeField(safe, 'date')) || cleanText(safeField(safe, 'date'));
  return {
    provider: blankPlaceholder(safeField(safe, 'provider')) || 'Nayatel',
    amount: moneyToken(safeField(safe, 'amount')),
    date,
    billMonth: validMonth(safeField(safe, 'billMonth')) || validMonth(date),
    method: blankPlaceholder(safeField(safe, 'method')),
    note: blankPlaceholder(safeField(safe, 'note'))
  };
}

/** Same provider + same date + same amount already in the register. */
export function findExistingProviderBill(providersData, providerId, date, amount) {
  const providers = Array.isArray(providersData?.providers) ? providersData.providers : [];
  const wantedId = canonicalId(providerId);
  const provider = providers.find(row => row && typeof row === 'object'
    && wantedId !== '' && canonicalId(safeField(row, 'id')) === wantedId);
  if (!provider || !Array.isArray(safeField(provider, 'bills'))) return null;
  // A blank / junk amount is no amount: it never matches a zero bill.
  const wanted = moneyToken(amount);
  const wantedDate = canonicalDate(date);
  if (wanted === null || !wantedDate) return null;
  return provider.bills.find(bill => bill && typeof bill === 'object'
    && canonicalDate(safeField(bill, 'date')) === wantedDate
    && moneyToken(safeField(bill, 'amount')) === wanted) ?? null;
}

// ---------------------------------------------------------------------------
// Shop bill (types 2 + 3)
// ---------------------------------------------------------------------------

export function mapShopLineToExpenseCategory(itemName) {
  const name = String(itemName ?? '').toLowerCase();
  if (/\bonu\b/.test(name)) return 'ONU';
  if (/\bolt\b/.test(name)) return 'OLT';
  if (/router|xpon|\bont\b/i.test(name)) return 'Routers';
  if (/fib(er|re)\s*cable|fiber|fibre|cable|drop\s*wire|wire/i.test(name)) return 'Cable';
  if (/charger|adapter|power\s*supply/i.test(name)) return 'Charger';
  if (/tool/i.test(name)) return 'Tools';
  if (/repair/i.test(name)) return 'Repairs';
  return 'Other expenses';
}

export function mapShopLineToInventoryCategory(itemName) {
  const name = String(itemName ?? '').toLowerCase();
  if (/\bonu\b/.test(name)) return 'ONU';
  if (/router|xpon|\bont\b/i.test(name)) return 'Router';
  // Connector first: "fiber connector" is a connector, not a cable.
  if (/connector/i.test(name)) return 'Connector';
  // Patch cord / jumper is a fiber-cable assembly; no 'Patch cord'
  // inventory category exists, so it rides 'Fiber cable'.
  if (/patch\s*cord|patch\s*lead|jumper/i.test(name)) return 'Fiber cable';
  // Splitter has no dedicated category either — it still stocks, under
  // 'Other', so the receive movement is recorded instead of dropped.
  if (/splitter/i.test(name)) return 'Other';
  if (/fib(er|re)|taar|\bcable\b|\bwire\b/i.test(name)) return 'Fiber cable';
  return null;
}

const TOTAL_LINE_RE = /(grand\s+total|net\s+payable|net\s+total|sub\s*total|^total\b|total\s+amount|balance\s+due|amount\s+payable)/i;

/** Splits one shop-bill row into { name, qty, unitPrice, lineTotal } or null when it is not an item row. */
export function shopLineParts(line) {
  const clean = foldDigits(line).trim();
  if (!clean || TOTAL_LINE_RE.test(clean)) return null;
  // A calendar date is a header, never an item ("Bill Date: 01 Dec 2026").
  if (/\d{1,2}[-/ ][A-Za-z]{3,9}[-/ ]\d{4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(clean)) return null;
  // Header words are never item names — even when the line also carries
  // digits (a phone or a shop name). Word-boundary match: "Traders"
  // must not trip on the "rs" inside it.
  if (/\b(bill|invoice|date|phone|address|thank you|shop|trader|store)\b/i.test(clean)) return null;
  const numbers = [...clean.matchAll(/([\d,]+(?:\.\d{1,2})?)/g)].map(m => moneyToken(m[1]));
  if (!numbers.length) return null;
  const lineTotal = numbers[numbers.length - 1];
  if (lineTotal === null || lineTotal <= 0) return null;

  let qty = 1;
  let qtyConfidence = 'low';
  const qtyMatch = clean.match(/(?:x|qty|quantity|pcs|pieces?)\s*[:\-]?\s*(\d{1,4})\b/i)
    || clean.match(/\b(\d{1,4})\s*(?:x|pcs|pieces?)\b/i);
  if (qtyMatch) { qty = Math.max(1, Number(qtyMatch[1]) || 1); qtyConfidence = 'high'; }

  let name = clean;
  if (qtyMatch) name = clean.slice(0, qtyMatch.index).trim();
  else name = clean.replace(/[\d,]+(?:\.\d{1,2})?\s*$/, '').trim();
  name = blankPlaceholder(name.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/[-–—:;,.]+$/, '').trim());
  if (!name || name.length < 2) return null;
  const unitPrice = qty > 0 ? Number((lineTotal / qty).toFixed(2)) : lineTotal;
  return { name: name.slice(0, 100), qty, unitPrice, lineTotal, confidence: qtyConfidence };
}

export function extractShopBill(ocrText, referenceDate = new Date()) {
  const text = normalizeOcrText(ocrText);
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  let shopName = '';
  for (const line of lines.slice(0, 4)) {
    if (!/\d/.test(line) && line.length >= 3 && line.length <= 60
      && !/\b(bill|invoice|receipt|date|total|amount|rs|pkr)\b/i.test(line)
      && blankPlaceholder(line)) {
      shopName = blankPlaceholder(line);
      break;
    }
  }
  const items = [];
  for (const line of lines) {
    const parts = shopLineParts(line);
    if (parts) items.push(parts);
  }
  let total = null;
  let totalConfidence = 'missing';
  // A grand / net total is the bill total; a subtotal printed above
  // it is only a fallback when no grand total line exists.
  const totalOf = line => rsFigureOnLine(line) ?? moneyToken(line.match(/([\d,]+(?:\.\d{1,2})?)\s*$/)?.[1]);
  for (const line of lines) {
    if (/(grand\s+total|net\s+payable|net\s+total|^total\b|total\s+amount|balance\s+due|amount\s+payable)/i.test(line)) {
      const value = totalOf(line);
      // A printed Rs 0 total is a missing figure, not a zero bill:
      // it must not block the subtotal / line-sum fallback.
      if (value !== null && value > 0) { total = value; totalConfidence = 'high'; break; }
    }
  }
  if (total === null) {
    for (const line of lines) {
      if (/sub\s*total/i.test(line)) {
        const value = totalOf(line);
        if (value !== null && value > 0) { total = value; totalConfidence = 'high'; break; }
      }
    }
  }
  const sumOfLines = items.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
  if (total === null && items.length) { total = Number(sumOfLines.toFixed(2)); totalConfidence = 'low'; }
  const totalMismatch = total !== null && items.length > 0
    && Math.abs(Number(total) - Number(sumOfLines.toFixed(2))) > 0.01;
  const foundDate = parseBillDate(text, referenceDate);
  const date = foundDate ? foundDate.date : pktDate(referenceDate);
  const largest = [...items].sort((a, b) => Number(b.lineTotal) - Number(a.lineTotal))[0] ?? null;
  const category = largest ? mapShopLineToExpenseCategory(largest.name) : 'Other expenses';
  return {
    type: 'shop',
    shopName,
    date,
    lines: items,
    total,
    sumOfLines: Number(sumOfLines.toFixed(2)),
    totalMismatch,
    category,
    confidence: {
      shopName: shopName ? 'low' : 'missing',
      date: foundDate ? foundDate.confidence : 'missing',
      total: totalConfidence,
      category: largest ? 'high' : 'missing'
    }
  };
}

export function buildShopNotes(extraction) {
  const bits = [];
  const shopName = blankPlaceholder(extraction?.shopName);
  if (shopName) bits.push(`Shop: ${shopName}`);
  for (const line of (Array.isArray(extraction?.lines) ? extraction.lines : [])) {
    if (!line || typeof line !== 'object') continue;
    const name = blankPlaceholder(safeField(line, 'name'));
    if (!name) continue;
    const qty = Math.max(1, Math.round(moneyToken(safeField(line, 'qty')) ?? 1));
    bits.push(`${name} x${qty} @ ${moneyToken(safeField(line, 'unitPrice')) ?? 0}`);
  }
  return bits.join('; ').slice(0, 1000);
}

/**
 * Extracts an electricity (bijli) bill — e.g. IESCO — into an expense
 * the ledger form can take. Amount prefers the total / current-bill
 * line; bill month from the period, else the bill date's month. The
 * consumer / reference number goes into the NOTE text only — it is
 * never a stored bill ID (the H2 providerBillId guard: a scanned
 * electricity bill must NOT carry providerBillId).
 *
 * @param {string} ocrText
 * @param {Date} [referenceDate]
 * @returns {{ type: 'electricity', provider: string, amount: number|null, date: string, billMonth: string, method: string, note: string, reference: string, confidence: { amount: string, date: string, billMonth: string } }}
 */
export function extractElectricityBill(ocrText, referenceDate = new Date()) {
  const text = normalizeOcrText(ocrText);
  const lines = text.split('\n');

  let amount = null;
  let amountConfidence = 'missing';
  for (const line of lines) {
    if (/(total\s+amount|amount\s+due|current\s+bill|bill\s+amount|net\s+payable|total\s+payable|amount\s+payable|payable\s+amount)/i.test(line)) {
      const value = rsFigureOnLine(line);
      if (value !== null && value > 0) { amount = value; amountConfidence = 'high'; break; }
    }
  }
  if (amount === null) {
    amount = largestRsFigure(text);
    if (amount !== null && amount > 0) amountConfidence = 'low';
    else amount = null;
  }

  const foundDate = parseBillDate(text, referenceDate);
  const date = foundDate ? foundDate.date : pktDate(referenceDate);
  const dateConfidence = foundDate ? foundDate.confidence : 'missing';
  const periodMonth = billMonthFromPeriod(text);
  const billMonth = periodMonth || date.slice(0, 7);

  const refMatch = text.match(/(?:consumer|reference|ref)\s*(?:no\.?|number|#)?\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9\-]{5,19})/i);
  const reference = refMatch ? blankPlaceholder(refMatch[1].replace(/-+$/, '')) : '';

  return {
    type: 'electricity',
    provider: 'Electricity',
    amount,
    date,
    billMonth,
    method: '',
    note: reference ? `Ref: ${reference}` : '',
    reference,
    confidence: { amount: amountConfidence, date: dateConfidence, billMonth: periodMonth ? 'high' : 'low' }
  };
}

/**
 * Maps an electricity-bill extraction to the expense-form fields the
 * Expenses ledger prefill takes (category is the existing 'Electricity'
 * entry — no new category was needed).
 */
export function buildElectricityExpenseFields(extraction) {
  const safe = extraction && typeof extraction === 'object' ? extraction : {};
  return {
    date: canonicalDate(safeField(safe, 'date')) || cleanText(safeField(safe, 'date')),
    amount: moneyToken(safeField(safe, 'amount')),
    category: 'Electricity',
    notes: blankPlaceholder(safeField(safe, 'note'))
  };
}

export function buildShopExpenseFields(extraction) {
  const safe = extraction && typeof extraction === 'object' ? extraction : {};
  return {
    date: canonicalDate(safeField(safe, 'date')) || cleanText(safeField(safe, 'date')),
    amount: moneyToken(safeField(safe, 'total')),
    category: EXPENSE_CATEGORIES.includes(safeField(safe, 'category')) ? safe.category : 'Other expenses',
    notes: buildShopNotes(safe)
  };
}

// ---------------------------------------------------------------------------
// Payment receipt (type 4)
// ---------------------------------------------------------------------------

/**
 * Tries the Easypaisa and JazzCash text parsers and returns the first
 * one that yields a txnId + amount. { app, txn } — txn is the parser
 * result shape (parseEasypaisaEmail / parseJazzCashText).
 */
export function parseReceiptText(ocrText, options = {}) {
  const text = normalizeOcrText(ocrText);
  const lower = text.toLowerCase();
  const attempts = [];
  if (lower.includes('easypaisa')) attempts.push('Easypaisa');
  if (lower.includes('jazzcash')) attempts.push('JazzCash');
  if (!attempts.length) attempts.push('Easypaisa', 'JazzCash');
  for (const app of attempts) {
    const txn = app === 'Easypaisa'
      ? parseEasypaisaEmail(text, options)
      : parseJazzCashText(text, options);
    if (txn && txn.parsed && txn.txnId && txn.amount !== null) return { app, txn };
  }
  return { app: attempts[0] ?? null, txn: null };
}

// ---------------------------------------------------------------------------
// Review model (pure: what the review screen shows + warns about)
// ---------------------------------------------------------------------------

/**
 * Builds the review-screen model for one photo. `state` is the live
 * ledger state (customers + expenses), `providersData` the upstream
 * register, `operatorNumbers` the operator's own normalized numbers
 * (from Digital Payments settings) for the receiver check.
 *
 * Every field the model carries is editable on the review screen —
 * high-confidence fields are shown normally but remain inputs, missing
 * fields show as empty inputs. Nothing here writes anything.
 */
export function buildReviewModel(ocrText, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const state = opts.state && typeof opts.state === 'object' ? opts.state : {};
  const providersData = opts.providersData && typeof opts.providersData === 'object' ? opts.providersData : { providers: [] };
  const operatorNumbers = opts.operatorNumbers ?? [];
  const referenceDate = opts.referenceDate ?? new Date();
  const forcedRaw = safeField(opts, 'type');
  const forcedType = cleanText(forcedRaw).toLowerCase().replace(/[^a-z]+/g, '');
  const text = normalizeOcrText(ocrText);
  // Only a real document type may be forced (case/punctuation
  // variants of it count); a junk pick reads as unknown (manual
  // pick again), never as a payment by fall-through.
  const classification = PHOTO_HISAAB_TYPES.includes(forcedType) && forcedType !== 'unknown'
    ? { type: forcedType, score: 0, scores: {}, signals: ['manual-pick'] }
    : forcedRaw && forcedType !== 'unknown'
      ? { type: 'unknown', score: 0, scores: {}, signals: ['manual-pick'] }
      : classifyPhotoText(text);
  const model = {
    type: classification.type,
    classification,
    ocrText: text,
    fields: [],
    lines: [],
    customer: { status: 'not-applicable', match: null, matches: [], ambiguous: false },
    targetMonth: '',
    warnings: [],
    stockLines: [],
    writeSummary: null
  };
  if (classification.type === 'unknown' || !text) {
    model.warnings.push({ code: 'no-text', message: 'no-text' });
    return model;
  }

  if (classification.type === 'nayatel') {
    const extraction = extractNayatelBill(text, referenceDate);
    model.extraction = extraction;
    model.fields = [
      { key: 'provider', label: 'photo_hisaab_provider', value: 'Nayatel', input: 'select', options: [...UPSTREAM_PROVIDER_NAMES], confidence: 'high' },
      { key: 'amount', label: 'amount', value: extraction.amount ?? '', input: 'number', confidence: extraction.confidence.amount },
      { key: 'date', label: 'date', value: extraction.date, input: 'date', confidence: extraction.confidence.date },
      { key: 'billMonth', label: 'photo_hisaab_bill_month', value: extraction.billMonth, input: 'month', confidence: extraction.confidence.billMonth },
      { key: 'method', label: 'photo_hisaab_method', value: extraction.method || '', input: 'text', confidence: extraction.method ? 'low' : 'missing' },
      { key: 'note', label: 'notes', value: extraction.note || '', input: 'text', confidence: 'missing' }
    ];
    const nayatelProvider = (Array.isArray(providersData?.providers) ? providersData.providers : []).find(p => p && typeof p === 'object' && blankPlaceholder(safeField(p, 'name')).toLowerCase() === 'nayatel');
    const existing = extraction.amount !== null
      ? findExistingProviderBill(providersData, nayatelProvider?.id ?? 'prov-nayatel', extraction.date, extraction.amount)
      : null;
    if (existing) model.warnings.push({ code: 'dup-bill', message: 'dup-bill' });
    model.writeSummary = buildWriteSummary(model);
    return model;
  }

  if (classification.type === 'electricity') {
    const extraction = extractElectricityBill(text, referenceDate);
    model.extraction = extraction;
    model.fields = [
      { key: 'provider', label: 'photo_hisaab_provider', value: 'Electricity', input: 'text', confidence: 'high' },
      { key: 'amount', label: 'amount', value: extraction.amount ?? '', input: 'number', confidence: extraction.confidence.amount },
      { key: 'date', label: 'date', value: extraction.date, input: 'date', confidence: extraction.confidence.date },
      { key: 'billMonth', label: 'photo_hisaab_bill_month', value: extraction.billMonth, input: 'month', confidence: extraction.confidence.billMonth },
      { key: 'method', label: 'photo_hisaab_method', value: extraction.method || '', input: 'text', confidence: extraction.method ? 'low' : 'missing' },
      { key: 'note', label: 'notes', value: extraction.note || '', input: 'text', confidence: extraction.note ? 'low' : 'missing' }
    ];
    model.writeSummary = buildWriteSummary(model);
    return model;
  }

  if (classification.type === 'shop') {
    const extraction = extractShopBill(text, referenceDate);
    model.extraction = extraction;
    model.fields = [
      { key: 'shopName', label: 'photo_hisaab_shop', value: extraction.shopName || '', input: 'text', confidence: extraction.confidence.shopName },
      { key: 'date', label: 'date', value: extraction.date, input: 'date', confidence: extraction.confidence.date },
      { key: 'total', label: 'amount', value: extraction.total ?? '', input: 'number', confidence: extraction.confidence.total },
      { key: 'category', label: 'photo_hisaab_category', value: extraction.category, input: 'select', options: [...EXPENSE_CATEGORIES], confidence: extraction.confidence.category }
    ];
    model.lines = extraction.lines.map(line => ({
      name: line.name,
      qty: line.qty,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
      confidence: line.confidence,
      inventoryCategory: mapShopLineToInventoryCategory(line.name)
    }));
    model.stockLines = model.lines.filter(line => line.inventoryCategory);
    if (extraction.totalMismatch) model.warnings.push({ code: 'total-mismatch', message: 'total-mismatch' });
    if (!extraction.lines.length) model.warnings.push({ code: 'no-lines', message: 'no-lines' });
    model.writeSummary = buildWriteSummary(model);
    return model;
  }

  // payment
  const { app, txn } = parseReceiptText(text);
  model.extraction = { app, txn };
  if (!txn) {
    model.fields = [
      { key: 'app', label: 'photo_hisaab_app', value: app || 'Easypaisa', input: 'select', options: ['Easypaisa', 'JazzCash'], confidence: 'missing' },
      { key: 'amount', label: 'amount', value: '', input: 'number', confidence: 'missing' },
      { key: 'date', label: 'date', value: pktDate(referenceDate), input: 'date', confidence: 'missing' },
      { key: 'senderNumber', label: 'photo_hisaab_sender', value: '', input: 'tel', confidence: 'missing' },
      { key: 'senderName', label: 'photo_hisaab_sender_name', value: '', input: 'text', confidence: 'missing' },
      { key: 'tid', label: 'photo_hisaab_tid', value: '', input: 'text', confidence: 'missing' }
    ];
    model.warnings.push({ code: 'unparsed', message: 'unparsed' });
    return model;
  }
  const senderNumber = normalizeEasypaisaPhone(txn.senderNumber || '');
  // Phone match first; app receipts mask the sender account, so the
  // phone is structurally absent there — the sender NAME is the only
  // identifier. An ambiguous name never auto-picks.
  const customers = Array.isArray(state.customers) ? state.customers : [];
  let match = matchCustomerByPhone(senderNumber, customers);
  let matchBy = match.match ? 'phone' : null;
  if (!matchBy && txn.senderName) {
    const nameMatch = matchCustomerByName(blankPlaceholder(txn.senderName), customers);
    if (nameMatch.match) { match = nameMatch; matchBy = 'name'; }
    else if (nameMatch.ambiguous && !match.ambiguous) { match = nameMatch; }
  }
  model.customer = {
    status: match.match ? 'matched' : (match.ambiguous ? 'ambiguous' : 'not-found'),
    match: match.match,
    matches: match.matches,
    ambiguous: match.ambiguous,
    matchBy
  };
  const targetDate = txn.date || pktDate(referenceDate);
  model.targetMonth = match.match
    ? findCandidateBillMonth(match.match, targetDate, referenceDate)
    : targetDate.slice(0, 7);
  model.fields = [
    { key: 'app', label: 'photo_hisaab_app', value: app, input: 'select', options: ['Easypaisa', 'JazzCash'], confidence: 'high' },
    { key: 'amount', label: 'amount', value: txn.amount ?? '', input: 'number', confidence: txn.amount !== null ? 'high' : 'missing' },
    { key: 'date', label: 'date', value: targetDate, input: 'date', confidence: txn.date ? 'high' : 'missing' },
    { key: 'senderNumber', label: 'photo_hisaab_sender', value: senderNumber, input: 'tel', confidence: senderNumber ? 'high' : 'missing' },
    { key: 'senderName', label: 'photo_hisaab_sender_name', value: blankPlaceholder(txn.senderName), input: 'text', confidence: blankPlaceholder(txn.senderName) ? 'high' : 'missing' },
    { key: 'receiverNumber', label: 'photo_hisaab_receiver', value: normalizeEasypaisaPhone(txn.receiverNumber || ''), input: 'tel', confidence: txn.receiverNumber ? 'high' : 'missing' },
    { key: 'tid', label: 'photo_hisaab_tid', value: blankPlaceholder(txn.txnId), input: 'text', confidence: blankPlaceholder(txn.txnId) ? 'high' : 'missing' },
    { key: 'month', label: 'photo_hisaab_bill_month', value: model.targetMonth, input: 'month', confidence: 'low' }
  ];
  const receiverNumber = normalizeEasypaisaPhone(txn.receiverNumber || '');
  const operatorSet = new Set((Array.isArray(operatorNumbers) ? operatorNumbers : [operatorNumbers]).map(n => normalizeEasypaisaPhone(n)).filter(Boolean));
  if (txn.direction === 'Sent') {
    model.warnings.push({ code: 'sent-direction', message: 'sent-direction' });
  }
  if (operatorSet.size > 0 && receiverNumber && !operatorSet.has(receiverNumber)) {
    model.warnings.push({ code: 'wrong-receiver', message: 'wrong-receiver' });
  }
  // Total Amount must equal Amount + Fee; a mismatch means the OCR
  // read one of the figures wrong — the operator checks it.
  if (txn.total !== null && txn.total !== undefined
    && txn.amount !== null && txn.amount !== undefined
    && txn.fee !== null && txn.fee !== undefined
    && Math.abs(Number(txn.total) - (Number(txn.amount) + Number(txn.fee))) > 0.01) {
    model.warnings.push({ code: 'payment-total-mismatch', message: 'payment-total-mismatch' });
  }
  if (txn.txnId) {
    const dup = findDuplicatePaymentReference(state, txn.txnId);
    if (dup) model.warnings.push({ code: 'dup-tid', message: 'dup-tid', dup });
  }
  if (model.customer.status !== 'matched') {
    model.warnings.push({ code: model.customer.status === 'ambiguous' ? 'customer-shared' : 'customer-not-found', message: model.customer.status === 'ambiguous' ? 'customer-shared' : 'customer-not-found' });
  }
  model.writeSummary = buildWriteSummary(model);
  return model;
}

/**
 * The exact write the Confirm tap will perform, in plain words.
 * Recomputed from the (possibly edited) model, so the user always
 * sees what Confirm will do.
 */
export function buildWriteSummary(model) {
  if (!model || model.type === 'unknown') return null;
  const field = key => safeField((Array.isArray(model.fields) ? model.fields : [])
    .find(f => f && typeof f === 'object' && safeField(f, 'key') === key), 'value');
  // Sharafat 85: Rs amounts format through core.js formatPKR ONLY — the
  // dict carries no Rs token, so the amount arrives here pre-formatted
  // ('PKR 12,000') and a missing amount stays the '—' placeholder.
  const money = value => { const amount = moneyToken(value); return amount === null ? '—' : formatPKR(amount); };
  if (model.type === 'nayatel') {
    return {
      kind: 'nayatel',
      text: t('photo_hisaab_write_nayatel', null, { provider: blankPlaceholder(field('provider')) || 'Nayatel', amount: money(field('amount')), month: validMonth(field('billMonth')) || '—' })
    };
  }
  if (model.type === 'shop') {
    return {
      kind: 'shop',
      text: t('photo_hisaab_write_expense', null, { category: blankPlaceholder(field('category')) || '—', amount: money(field('total')), shop: blankPlaceholder(field('shopName')) || '—' })
    };
  }
  if (model.type === 'electricity') {
    return {
      kind: 'electricity',
      text: t('photo_hisaab_write_expense', null, { category: 'Electricity', amount: money(field('amount')), shop: 'Electricity bill' })
    };
  }
  const customer = model.customer?.match;
  return {
    kind: 'payment',
    text: t('photo_hisaab_write_payment', null, { amount: money(field('amount')), number: blankPlaceholder(safeField(customer, 'customerNumber')) || '—', name: blankPlaceholder(safeField(customer, 'name')) || '—', month: validMonth(field('month')) || '—', tid: blankPlaceholder(field('tid')) || '—' })
  };
}

/**
 * Merges the review screen's edited field values back into the
 * extraction shape the apply functions take. Every field is merged —
 * the user may correct any value, including high-confidence ones.
 * `edits` is { fieldKey: value }; shop `lines` come as an array of
 * { name, qty, unitPrice } and recompute the notes + category, while
 * an explicitly edited total wins over the recomputed sum.
 */
export function applyReviewEdits(model, edits = {}, lines = null) {
  if (!model || !model.extraction) return null;
  const safeEdits = edits && typeof edits === 'object' && !Array.isArray(edits) ? edits : {};
  const fields = Array.isArray(model.fields) ? model.fields : [];
  const value = key => {
    const edited = safeField(safeEdits, key);
    return edited !== undefined ? edited
      : safeField(fields.find(f => f && typeof f === 'object' && safeField(f, 'key') === key), 'value');
  };
  if (model.type === 'nayatel') {
    return {
      ...model.extraction,
      provider: blankPlaceholder(value('provider')) || 'Nayatel',
      amount: moneyToken(value('amount')),
      date: canonicalDate(value('date')) || foldDigits(value('date') || '').trim(),
      billMonth: validMonth(value('billMonth')) || validMonth(canonicalDate(value('date'))),
      method: blankPlaceholder(value('method')),
      note: blankPlaceholder(value('note'))
    };
  }
  if (model.type === 'electricity') {
    return {
      ...model.extraction,
      provider: 'Electricity',
      amount: moneyToken(value('amount')),
      date: canonicalDate(value('date')) || foldDigits(value('date') || '').trim(),
      billMonth: validMonth(value('billMonth')) || validMonth(canonicalDate(value('date'))),
      method: blankPlaceholder(value('method')),
      note: blankPlaceholder(value('note'))
    };
  }
  if (model.type === 'shop') {
    const sourceLines = Array.isArray(lines) ? lines : (Array.isArray(model.lines) ? model.lines : []);
    const nextLines = sourceLines
      .filter(line => line && typeof line === 'object' && blankPlaceholder(safeField(line, 'name')))
      .map(line => {
        const qty = Math.max(1, Math.round(moneyToken(safeField(line, 'qty')) ?? 1));
        const unitPrice = moneyToken(safeField(line, 'unitPrice')) ?? 0;
        return {
          name: blankPlaceholder(safeField(line, 'name')).slice(0, 100),
          qty,
          unitPrice,
          lineTotal: Number((qty * unitPrice).toFixed(2)),
          confidence: safeField(line, 'confidence') || 'low'
        };
      });
    const sumOfLines = nextLines.reduce((sum, line) => sum + Number(line.lineTotal || 0), 0);
    // The total follows the lines when the user corrected a line; an
    // explicitly typed total wins; otherwise the printed total stands
    // (even when it mismatches the lines — that mismatch is a warning,
    // not a silent correction).
    const modelLines = Array.isArray(model.lines) ? model.lines : [];
    const linesChanged = nextLines.length !== modelLines.length
      || nextLines.some((line, index) => {
        const orig = modelLines[index];
        return !orig || line.name !== orig.name || Number(line.qty) !== Number(orig.qty) || Number(line.unitPrice) !== Number(orig.unitPrice);
      });
    const explicitTotal = safeField(safeEdits, 'total') !== undefined && safeField(safeEdits, 'total') !== '' && safeField(safeEdits, 'total') !== null;
    const total = explicitTotal
      ? moneyToken(safeField(safeEdits, 'total'))
      : linesChanged
        ? Number(sumOfLines.toFixed(2))
        : (moneyToken(value('total')) ?? Number(sumOfLines.toFixed(2)));
    const largest = [...nextLines].sort((a, b) => Number(b.lineTotal) - Number(a.lineTotal))[0] ?? null;
    const next = {
      ...model.extraction,
      shopName: blankPlaceholder(value('shopName')),
      date: canonicalDate(value('date')) || foldDigits(value('date') || '').trim(),
      lines: nextLines,
      total,
      sumOfLines: Number(sumOfLines.toFixed(2)),
      totalMismatch: Math.abs(Number(total) - Number(sumOfLines.toFixed(2))) > 0.01,
      category: EXPENSE_CATEGORIES.includes(safeField(safeEdits, 'category'))
        ? safeEdits.category
        : (largest ? mapShopLineToExpenseCategory(largest.name) : 'Other expenses')
    };
    return next;
  }
  const txn = { ...(model.extraction.txn || {}) };
  txn.amount = moneyToken(value('amount'));
  txn.date = canonicalDate(value('date')) || foldDigits(value('date') || '').trim();
  txn.senderNumber = normalizeEasypaisaPhone(value('senderNumber') || '');
  txn.senderName = blankPlaceholder(value('senderName'));
  txn.receiverNumber = normalizeEasypaisaPhone(value('receiverNumber') || '');
  txn.txnId = blankPlaceholder(value('tid'));
  const appKey = cleanText(value('app')).toLowerCase().replace(/[^a-z]+/g, '');
  return {
    app: appKey === 'jazzcash' ? 'JazzCash' : appKey === 'easypaisa' ? 'Easypaisa'
      : (model.extraction.app || 'Easypaisa'),
    txn,
    month: validMonth(value('month')) || validMonth(model.targetMonth),
    customerId: model.customer?.match?.id ?? null
  };
}
