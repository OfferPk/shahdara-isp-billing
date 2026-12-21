// Plan Q — Document branding: one header/footer system for every
// customer-facing document.
//
// Before this module, each document generator hardcoded its own header:
// the payment receipt alone had three different titles (thermal-58's
// Urdu-only "انٹرنیٹ ادائیگی رسید (58mm)", thermal-80's "Payment
// Receipt / رسید ادائیگی", A4's "Payment Receipt / رسید بل ادائیگی"),
// two different phone labels ("Tel:" vs "Phone:"), and three different
// receipt-number labels ("No:", "Receipt #:", "Permanent Receipt:").
// The footer was already unified for receipts by SISP-96
// (receipt-footer-studio.js); this module is the header counterpart and
// the single place that also assembles a document footer (thank-you
// line + studio footer block) for documents that previously had no
// studio footer at all (the printed statement, the clearance NOC).
//
// PRESENTATION ONLY. Nothing here touches money, totals, balances, or
// Plan K's VOID rule: it only formats brand identity (business name,
// phone, area), bilingual document titles, and footer lines. Every
// generator that uses it keeps its own body, figures, and layout;
// only the header block and the footer block come from here.
//
// Deliberate non-unifications (documented, not oversights):
// - Standalone documents with their own house print CSS (the
//   letterhead, the voucher book, the lineman payout slip, the expense
//   voucher) keep their own markup and their typographic
//   "SHAHDARA FIBER NET" brand — that brand is the letterhead's
//   registered-style name, not a second spelling of "Shahdara ISP".
//   They are out of scope for the HTML header builder; the payout slip
//   reuses brandMetaLine() for its meta line (same data, own markup).
// - A document's number label stays document-specific ("Permanent
//   Receipt:" on A4, "Clearance Receipt:" on a settlement) because it
//   says what the number IS; only the brand, title, and meta line are
//   canonicalised.
// - The A4 header keeps its "Official Customer Record ·" qualifier via
//   the metaPrefix option — it is part of that document's meaning,
//   not a branding inconsistency.

import { buildReceiptFooterHtml } from './receipt-footer-studio.js';

/** The house brand defaults — the same values receipt.js always used. */
export const BRAND_DEFAULTS = Object.freeze({
  businessName: 'Shahdara ISP',
  businessPhone: '0300-1234567',
  areaName: 'Shahdara, Islamabad'
});

/**
 * The canonical bilingual title of each receipt-family document, taken
 * verbatim from the generator that already used the bilingual form
 * (thermal-80's payment title; the kist / settlement / offset titles
 * as printed). A4's "رسید بل ادائیگی" and thermal-58's width-suffixed
 * Urdu-only title are normalised to the payment-receipt entry — same
 * document, same title, on every width.
 */
export const DOCUMENT_TITLES = Object.freeze({
  'payment-receipt': Object.freeze({ en: 'Payment Receipt', ur: 'رسید ادائیگی' }),
  'down-payment-kist': Object.freeze({ en: 'Down Payment Receipt', ur: 'پیشگی ادائیگی رسید' }),
  'deposit-settlement': Object.freeze({ en: 'Final Disconnection Clearance Receipt', ur: 'حتمی منقطعی کلیئرنس رسید' }),
  'deposit-offset': Object.freeze({ en: 'Security Deposit Offset Receipt', ur: 'سیکیورٹی ڈپازٹ تصفیہ رسید' })
});

const PLACEHOLDERS = new Set(['', '-', '--', '—', '–', 'n/a', 'na', 'not set', 'not recorded', 'not available', 'none', 'null', 'undefined', 'unknown', 'tbd']);
const foldDigits = (value) => String(value).replace(/[٠-٩۰-۹０-９]/g, (ch) => {
  const code = ch.codePointAt(0);
  if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
  if (code >= 0x6f0 && code <= 0x6f9) return String(code - 0x6f0);
  return String(code - 0xff10);
});
const cleanText = (value, fallback) => {
  if (typeof value !== 'string') return fallback;
  const cleaned = stripControls(value).replace(/\s+/g, ' ').trim();
  return isPlaceholderText(cleaned) ? fallback : cleaned;
};
function foldFullwidth(value) {
  return String(value).replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}
function isPlaceholderText(cleaned) {
  const folded = foldFullwidth(cleaned).toLowerCase()
    .replace(/^[\s()\[\]{}<>.,!?:;'"]+|[\s()\[\]{}<>.,!?:;'"]+$/g, '').replace(/[\s_-]+/g, ' ');
  return PLACEHOLDERS.has(folded) || PLACEHOLDERS.has(folded.replace(/ /g, '-'));
}
function stripControls(value) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u0640\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, '');
}
function isDeadRow(raw) {
  try {
    const truthy = (v) => v === true || v === 1
      || (typeof v === 'string' && ['true', 'yes', '1', 'deleted', 'archived'].includes(
        foldFullwidth(v).trim().toLowerCase().replace(/^[\s()\[\].,!]+|[\s()\[\].,!]+$/g, '')));
    if (truthy(raw?.deleted) || truthy(raw?.archived)) return true;
    const status = typeof raw?.status === 'string'
      ? foldFullwidth(raw.status).trim().toLowerCase().replace(/^[\s()\[\].,!]+|[\s()\[\].,!]+$/g, '') : '';
    return status === 'deleted' || status === 'archived';
  } catch { return true; }
}
function canonicalIdKey(value) {
  const folded = foldFullwidth(String(value ?? '')).trim().toLowerCase().replace(/\s+/g, '');
  const m = /^([a-z]+)-?0*(\d+)$/.exec(folded);
  return m ? `${m[1]}-${m[2]}` : folded;
}


function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitises a brand identity object. Blank, whitespace-only, or
 * non-string fields fall back to BRAND_DEFAULTS, so a half-configured
 * identity can never print a blank business name or phone. Pure.
 * @param {Object} [input]
 * @returns {{businessName: string, businessPhone: string, areaName: string}}
 */
export function sanitizeBrand(input = {}) {
  try { return sanitizeBrandInner(input); } catch { return { ...BRAND_DEFAULTS }; }
}
function sanitizeBrandInner(input = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return {
    businessName: cleanText(source.businessName, BRAND_DEFAULTS.businessName),
    businessPhone: foldDigits(cleanText(source.businessPhone, BRAND_DEFAULTS.businessPhone)),
    areaName: cleanText(source.areaName, BRAND_DEFAULTS.areaName)
  };
}

/**
 * The canonical meta line every receipt-family header prints:
 * "Shahdara, Islamabad · Tel: 0300-1234567". The "Tel:" label is the
 * canonical one (thermal-58 already used it); "Phone:" is retired.
 * @param {Object} brandInput - raw brand identity, sanitised here
 * @returns {string}
 */
export function brandMetaLine(brandInput = {}) {
  const brand = sanitizeBrand(brandInput);
  return `${brand.areaName} · Tel: ${brand.businessPhone}`;
}

/**
 * Resolves a document title: explicit titleEn/titleUr win, otherwise
 * the DOCUMENT_TITLES entry for `document`, otherwise empty sides.
 * @param {Object} [options]
 * @returns {{en: string, ur: string}}
 */
export function resolveDocumentTitle(options = {}) {
  try { return resolveDocumentTitleInner(options); } catch { return { en: '', ur: '' }; }
}
function resolveDocumentTitleInner(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const docKey = typeof opts.document === 'string'
    ? foldFullwidth(stripControls(opts.document)).trim().toLowerCase()
      .replace(/^[\s()\[\].,!]+|[\s()\[\].,!]+$/g, '').replace(/[\s_]+/g, '-') : '';
  const fromMap = Object.hasOwn(DOCUMENT_TITLES, docKey) ? DOCUMENT_TITLES[docKey] : null;
  options = opts;
  return {
    en: cleanText(options.titleEn, fromMap ? fromMap.en : ''),
    ur: cleanText(options.titleUr, fromMap ? fromMap.ur : '')
  };
}

/**
 * Renders a bilingual title as "English / اردو", or the single side
 * when the other is empty, or '' when both are empty. Pure.
 * @param {{en: string, ur: string}} title
 * @returns {string}
 */
export function brandTitleLine(title = {}) {
  try { return brandTitleLineInner(title); } catch { return ''; }
}
function brandTitleLineInner(title = {}) {
  const source = title && typeof title === 'object' ? title : {};
  const en = cleanText(source.en, '');
  const ur = cleanText(source.ur, '');
  if (en && ur) return `${en} / ${ur}`;
  return en || ur;
}

/**
 * The header content of a receipt-family document, without the
 * <header> wrapper (A4 headers carry a status-mark sibling inside the
 * header, so they use this plus their own wrapper; thermal headers
 * use brandHeaderHtml). Two variants, one data source:
 * - 'thermal': compact div lines (58mm/80mm print CSS sizes them).
 * - 'a4': the A4 structure (brand span, h1 title, meta paragraph,
 *   number badge) for full-width sheets.
 * The number line is omitted when documentNumber is empty.
 * @param {Object} brandInput - raw brand identity
 * @param {Object} [options]
 * @param {string} [options.document] - DOCUMENT_TITLES key
 * @param {string} [options.titleEn] - explicit title override (EN)
 * @param {string} [options.titleUr] - explicit title override (UR)
 * @param {string} [options.documentNumber]
 * @param {string} [options.documentNumberLabel] - e.g. 'Receipt #:'
 * @param {string} [options.documentNumberSuffix] - e.g. ' · Ref: OFF-1'
 * @param {string} [options.metaPrefix] - e.g. 'Official Customer Record'
 * @param {string} [options.variant='thermal'] - 'thermal' | 'a4'
 * @returns {string}
 */
export function brandHeaderContentHtml(brandInput = {}, options = {}) {
  try { return brandHeaderContentHtmlInner(brandInput, options); } catch { return brandHeaderContentHtmlInner({}, {}); }
}
function brandHeaderContentHtmlInner(brandInput = {}, options = {}) {
  options = options && typeof options === 'object' ? options : {};
  const variant = typeof options.variant === 'string'
    ? foldFullwidth(stripControls(options.variant)).trim().toLowerCase()
      .replace(/^[\s()\[\].,!]+|[\s()\[\].,!]+$/g, '') : '';
  const brand = sanitizeBrand(brandInput);
  const title = brandTitleLine(resolveDocumentTitle(options));
  const metaPrefix = cleanText(options.metaPrefix, '');
  const meta = metaPrefix
    ? `${metaPrefix} · ${brandMetaLine(brand)}`
    : brandMetaLine(brand);
  const number = foldDigits(cleanText(options.documentNumber, ''));
  const numberLabel = cleanText(options.documentNumberLabel, '');
  const rawSuffix = typeof options.documentNumberSuffix === 'string'
    ? stripControls(options.documentNumberSuffix)
    : '';
  const numberSuffix = isPlaceholderText(rawSuffix.trim()) ? '' : rawSuffix;
  const numberLine = number
    ? { thermal: `<div class="receipt-num">${escapeHtml(numberLabel)} <strong>${escapeHtml(number)}</strong>${escapeHtml(numberSuffix)}</div>`,
        a4: `<div class="receipt-num-badge">${escapeHtml(numberLabel)} <strong>${escapeHtml(number)}</strong>${escapeHtml(numberSuffix)}</div>` }[variant === 'a4' ? 'a4' : 'thermal']
    : '';
  if (variant === 'a4') {
    return `<div>
      <span class="receipt-brand">${escapeHtml(brand.businessName)}</span>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(meta)}</p>
      ${numberLine}
    </div>`;
  }
  return `<div class="receipt-brand">${escapeHtml(brand.businessName)}</div>
    <div class="receipt-subbrand">${escapeHtml(title)}</div>
    <div class="receipt-meta-line">${escapeHtml(meta)}</div>
    ${numberLine}`;
}

/**
 * The full header block for a receipt-family document (thermal
 * layouts and any other layout without a header sibling).
 * @param {Object} brandInput
 * @param {Object} [options] - same as brandHeaderContentHtml
 * @returns {string}
 */
export function brandHeaderHtml(brandInput = {}, options = {}) {
  return `<header class="receipt-head">
    ${brandHeaderContentHtml(brandInput, options)}
  </header>`;
}

/**
 * The footer content of a document: the caller's thank-you line (when
 * given — each layout keeps its own wording) followed by the single
 * SISP-96 studio footer block. '' when neither exists, so a document
 * with no configured footer and no thank-you line renders exactly
 * what it rendered before. The caller keeps its own <footer> wrapper.
 * @param {Object} footer - raw or sanitised receipt footer settings
 * @param {Object} [options]
 * @param {string} [options.thankYou]
 * @returns {string}
 */
export function documentFooterHtml(footer, options = {}) {
  try { return documentFooterHtmlInner(footer, options); } catch { return ''; }
}
function documentFooterHtmlInner(footer, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const studio = buildReceiptFooterHtml(footer);
  const thankYou = cleanText(opts.thankYou, '');
  const thankYouLine = thankYou ? `<p class="receipt-footer-text">${escapeHtml(thankYou)}</p>` : '';
  if (!thankYouLine && !studio) return '';
  return `${thankYouLine}${studio ? `\n    ${studio}` : ''}`;
}
