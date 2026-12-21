// SISP-110: Printable / WhatsApp Customer Welcome & Hardware Custody
// Agreement Slip.
//
// A 1-page bilingual (English + Urdu) slip handed to a new customer: it
// records the connection identity, the package rate, the monthly
// due-date rule, the shops where the bill can be paid, the SISP-14 QR
// Khata deep link, and the SISP-19 hardware custody / security-deposit
// terms. Pure builders only — generating, printing or sharing the slip
// never writes, stamps or mutates any record.
//
// WHERE EVERY FIGURE COMES FROM (nothing is invented here):
//  * Connection ID — the customer record's customerNumber.
//  * Package rate — applicablePriceForMonth (billing-cycle.js), the
//    same price the billing cycle charges for the month; null renders
//    the house "Not set" label, never a guessed amount.
//  * Router / media-converter ownership, serial and security deposit —
//    the customer's own SISP-19 custody fields, read through
//    hardware-custody.js normalizeCustodyFields. A customer with NO
//    deposit recorded gets the custody terms with NO deposit line —
//    an amount is never fabricated.
//  * Payment shops — enumerated from the app data, never hardcoded:
//    the "Cash at … shop" entries of PAYMENT_METHODS (core.js) first,
//    then any further shop resolved from recorded payments in the
//    ledger (shop-settlement.js resolveShopCollector /
//    collectShopPayments). A device whose data names different shops
//    prints those shops.
//  * Due-date rule — the app's real billing behaviour: the SISP-2
//    cycle stamps every generated bill dueDate `${month}-05`
//    (billing-cycle.js) and core.nextCycleDueDateFromBillMonth derives
//    the following cycle's fifth the same way. WELCOME_SLIP_DUE_DAY
//    mirrors that one rule for the printed policy line.
//  * QR payload — the exact SISP-14 deep link (qr-card.js
//    buildKhataDeepLink, ?customer=<id>&action=pay), unchanged; the
//    shipped parser resolves it back to this customer.

import { PAYMENT_METHODS, formatPKR } from './core.js';
import { applicablePriceForMonth } from './billing-cycle.js';
import { normalizeCustodyFields } from './hardware-custody.js';
import { collectShopPayments, pakistanToday, resolveShopCollector } from './shop-settlement.js';
import { buildKhataDeepLink, KHATA_ISP_NAME } from './qr-card.js';
import { t } from './nav-language.js';

// Mirrors the billing cycle's `${month}-05` due-date stamp — see header.
export const WELCOME_SLIP_DUE_DAY = 5;

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u034F\uFE0F\u061D]/g;
// Re-audit 2: a bracket-wrapped paste ('[Pattern Fake]') unwraps.
function unwrapBracket(value) {
  let clean = value;
  while (/^[[(].*[\])]$/.test(clean) && clean.length > 2) clean = clean.slice(1, -1).trim();
  return clean;
}
function accentKey(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase();
}

function foldDigits(value) {
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Fix 14: printed/WhatsApp slip fields carry no invisible, bidi or
// control characters and no forged extra line; whitespace collapses.
function cleanText(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return unwrapBracket(value
    .replace(INVISIBLE_RE, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim());
}

const PLACEHOLDER_RE = /^(?:unknown|n\/?a|none|null|not set|not recorded|tbd|na|nil|-{1,2}|—|–|\?|\.{2,})$/i;
// Re-audit 1959 fix 16: placeholder variants (fullwidth, tatweel /
// soft-hyphen, trailing punctuation) never print on the slip.
function placeholderKey(value) {
  const clean = cleanText(value).normalize('NFKC').replace(/[\u0640\u00AD]/g, '').trim().toLowerCase();
  const stripped = clean.replace(/[!?.…]+$/, '').trim();
  return stripped || clean;
}
function realText(value) {
  const clean = cleanText(value);
  if (PLACEHOLDER_RE.test(placeholderKey(clean))) return '';
  // Re-audit 2 fix 15: a compound placeholder ('unknown / n/a')
  // never prints; n/a folds before splitting.
  const parts = placeholderKey(clean).replace(/n\/a/g, 'na').split(/[\/|·,;]+|\s[-–—]\s/)
    .map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDER_RE.test(part))) return '';
  return clean;
}
// Re-audit 1959 fix 20: a throwing getter reads as absent.
function safeGet(obj, key) {
  try { return obj == null ? undefined : obj[key]; } catch { return undefined; }
}
function exactMoneyOrNull(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10000000) return null;
  return Math.abs(value * 100 - Math.round(value * 100)) > 1e-6 ? null : value;
}

function cleanShops(value) {
  // Re-audit 1959 fix 18: a comma/semicolon shop string recovers.
  if (typeof value === 'string') value = value.split(/[,;·\/|]/);
  if (!Array.isArray(value)) return [];
  const shops = [];
  const seen = new Set();
  for (const shop of value) {
    const clean = typeof shop === 'string' ? realText(shop) : '';
    const key = accentKey(clean);
    if (clean && !seen.has(key)) { seen.add(key); shops.push(clean); }
  }
  return shops;
}

/**
 * The payment shops this device actually knows, in a stable order:
 * shops behind the app's "Cash at … shop" payment methods first (the
 * methods are the app's own configuration), then any additional shop
 * that appears in recorded payments. Display names come from
 * shop-settlement.js resolveShopCollector ("Cash at <Name> shop" ->
 * "<Name> Shop"), the same derivation the settlement screens use.
 */
export function listWelcomePaymentShops(state) {
  // Fix 16: the same shop under a case/invisible variant prints once.
  const shops = [];
  const seen = new Set();
  const push = (name) => {
    const clean = realText(name);
    const key = accentKey(clean);
    if (clean && !seen.has(key)) { seen.add(key); shops.push(clean); }
  };
  for (const method of PAYMENT_METHODS) push(resolveShopCollector(method));
  for (const payment of collectShopPayments(state)) push(payment.shop);
  return shops;
}

/**
 * The slip model for ONE customer. month is the YYYY-MM the package
 * rate is priced at (the caller passes the current month); referenceDate
 * stamps the issue date. Returns null for a record without an id —
 * never a slip for nobody.
 */
export function buildWelcomeSlipModel(customer, state, { month = '', baseUrl, referenceDate = new Date() } = {}) {
  if (!customer || typeof customer !== 'object') return null;
  const id = cleanText(safeGet(customer, 'id'));
  if (!id) return null;
  const custody = normalizeCustodyFields(customer);
  // Fix 20: a month typed in Urdu digits prices the same month;
  // a negative or absurd rate is Not set, never printed.
  const cleanMonth = foldDigits(cleanText(month)).replace(/^(\d{4})\/(\d{2})$/, '$1-$2');
  const rate = applicablePriceForMonth(customer, /^\d{4}-\d{2}$/.test(cleanMonth) ? cleanMonth : month);
  // Fix 15: only a positive connection number is a connection id;
  // 0 or a negative falls back to the record id, never '#-5'.
  const customerNumber = safeGet(customer, 'customerNumber');
  const numberText = typeof customerNumber === 'string'
    ? foldDigits(cleanText(customerNumber)).replace(/^#/, '') : '';
  const rawNumber = typeof customerNumber === 'string'
    ? (/^\d+$/.test(numberText) ? Number(numberText) : null)
    : customerNumber;
  const connectionId = Number.isSafeInteger(rawNumber) && rawNumber > 0 ? rawNumber : null;
  // Fix 19: the payment deep link is only ever built on an
  // http(s) base; anything else falls back to the shipped base.
  const cleanBaseUrl = typeof baseUrl === 'string' && /^https?:\/\//i.test(baseUrl.trim())
    ? baseUrl.trim() : undefined;
  return {
    ispName: KHATA_ISP_NAME,
    customerName: realText(safeGet(customer, 'name')) || 'Unnamed customer',
    customerId: id,
    connectionId,
    connectionLabel: connectionId !== null ? `#${connectionId}` : id,
    packageSpeed: realText(safeGet(customer, 'packageSpeed')),
    packageRate: exactMoneyOrNull(rate),
    // Re-audit 1959 fix 19: mohalla == zone prints once.
    // Re-audit 2 fix 16 (cont.): mohalla/zone equal under case or
    // accent prints once, first spelling kept.
    areaZone: (() => {
      const seenArea = new Set(); const parts = [];
      for (const part of [realText(safeGet(customer, 'mohalla')), realText(safeGet(customer, 'zone'))]) {
        const key = accentKey(part);
        if (part && !seenArea.has(key)) { seenArea.add(key); parts.push(part); }
      }
      return parts.join(' · ');
    })(),
    dueDay: WELCOME_SLIP_DUE_DAY,
    shops: listWelcomePaymentShops(state),
    custody: {
      routerOwnership: custody.routerOwnership,
      mediaConverterOwnership: custody.mediaConverterOwnership,
      serialNumber: realText(safeGet(custody, 'serialNumber')),
      securityDeposit: custody.securityDeposit
    },
    issuedDate: pakistanToday(referenceDate),
    deepLink: buildKhataDeepLink(id, { baseUrl: cleanBaseUrl, action: 'pay' })
  };
}

function ownershipText(value, lang) {
  // Re-audit 1959: 'ISP owned' / 'isp_owned' / 'customer owned'
  // spellings read as the custody they name.
  const clean = cleanText(value).toLowerCase().replace(/[\s_]+/g, '-');
  // Re-audit 2 fix 17 (cont.): possessive spellings ("ISP's",
  // "customer's own") read as the custody they name.
  if (['isp-owned', 'company-owned', "isp's", 'isp', 'company'].includes(clean)) return t('prof_custody_own_isp', lang);
  if (['customer-owned', "customer's-own", "customer's", 'customer-own'].includes(clean)) return t('prof_custody_own_customer', lang);
  return t('prof_not_recorded', lang);
}
function slipLang(lang) {
  const clean = cleanText(lang).toLowerCase();
  return clean === 'ur' || clean === 'urdu' || clean === 'اردو' || /^ur[-_]/.test(clean) || clean === 'urdu-script' ? 'ur' : 'en';
}
function validIssuedDate(value) {
  // Re-audit 1959 fix 17: an impossible calendar date
  // ('2026-02-30') never prints as the issue date.
  const clean = foldDigits(cleanText(value)).replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, '$1-$2-$3');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1])
    && date.getUTCMonth() === Number(match[2]) - 1
    && date.getUTCDate() === Number(match[3]) ? clean : '';
}

/**
 * The slip's fixed wording for one language, resolved from the model.
 * Every fixed string goes through t() with an explicit language, so the
 * printed slip is bilingual by construction (English block + Urdu
 * block); customer data (name, amounts, shop names) stays verbatim.
 */
export function buildWelcomeSlipSections(model, lang) {
  const m = model || {};
  lang = slipLang(lang);
  const custody = safeGet(m, 'custody') || {};
  // Fix 17: a raw/hand-built model cannot print a negative rate, a
  // garbage due day ('garbageth'), an invisible shop or a forged
  // line — every field is re-cleaned and re-validated here.
  const rate = exactMoneyOrNull(safeGet(m, 'packageRate'));
  const dueDayRaw = safeGet(m, 'dueDay');
  const dueDayNum = typeof dueDayRaw === 'string' && /^\d{1,2}$/.test(foldDigits(cleanText(dueDayRaw)))
    ? Number(foldDigits(cleanText(dueDayRaw))) : dueDayRaw;
  const dueDay = Number.isInteger(dueDayNum) && dueDayNum >= 1 && dueDayNum <= 31
    ? dueDayNum : WELCOME_SLIP_DUE_DAY;
  const depositRaw = exactMoneyOrNull(safeGet(custody, 'securityDeposit'));
  const deposit = depositRaw !== null && depositRaw > 0 ? depositRaw : null;
  const serialNumber = realText(safeGet(custody, 'serialNumber'));
  const fields = [
    [t('welcome_label_customer', lang), realText(safeGet(m, 'customerName')) || 'Unnamed customer'],
    [t('welcome_label_connection', lang), cleanText(safeGet(m, 'connectionLabel'))]
  ];
  if (realText(safeGet(m, 'areaZone'))) fields.push([t('welcome_label_area', lang), realText(safeGet(m, 'areaZone'))]);
  if (realText(safeGet(m, 'packageSpeed'))) fields.push([t('welcome_label_package', lang), realText(safeGet(m, 'packageSpeed'))]);
  fields.push([t('welcome_label_rate', lang), rate === null
    ? t('welcome_rate_not_set', lang)
    : t('welcome_rate_value', lang, { amount: formatPKR(rate) })]);
  const custodyLines = [
    t('welcome_router_line', lang, { label: ownershipText(safeGet(custody, 'routerOwnership'), lang) }),
    t('welcome_media_line', lang, { label: ownershipText(safeGet(custody, 'mediaConverterOwnership'), lang) })
  ];
  if (serialNumber) custodyLines.push(t('welcome_serial_line', lang, { value: serialNumber }));
  // The deposit line exists ONLY when a deposit is actually recorded —
  // the terms below print either way, an amount never does.
  if (deposit !== null) {
    custodyLines.push(`${t('welcome_label_deposit', lang)}: ${formatPKR(deposit)}`);
  }
  return {
    lang,
    title: t('welcome_title', lang),
    greeting: t('welcome_greeting', lang),
    fields,
    dueRule: t('welcome_due_rule', lang, { day: dueDay }),
    shopsHeading: t('welcome_shops_heading', lang),
    shops: cleanShops(safeGet(m, 'shops')),
    custodyHeading: t('welcome_custody_heading', lang),
    custodyLines,
    terms: [
      t('welcome_term_property', lang),
      t('welcome_term_damage', lang),
      t('welcome_term_deposit', lang)
    ],
    scanNote: t('welcome_scan_note', lang),
    dateLine: t('welcome_date_line', lang, { date: validIssuedDate(safeGet(m, 'issuedDate')) }),
    signCustomer: t('welcome_sign_customer', lang),
    signIsp: t('welcome_sign_isp', lang)
  };
}

function sectionTextLines(section) {
  const lines = [
    section.title,
    section.greeting,
    ...section.fields.map(([label, value]) => `${label}: ${value}`),
    section.dueRule,
    `${section.shopsHeading} ${section.shops.join(' · ')}`,
    section.custodyHeading,
    ...section.custodyLines,
    ...section.terms
  ];
  return lines;
}

/**
 * The WhatsApp draft text: the full agreement wording in both
 * languages (the same content as the printed slip), ending with the
 * SISP-14 payment link. The caller wraps it in a wa.me URL — this
 * builder never sends anything.
 */
export function buildWelcomeSlipWhatsAppText(model) {
  const m = model || {};
  const en = buildWelcomeSlipSections(m, 'en');
  const ur = buildWelcomeSlipSections(m, 'ur');
  const lines = [
    `🧾 ${realText(safeGet(m, 'ispName')) || KHATA_ISP_NAME} — ${en.title}`,
    '',
    ...sectionTextLines(en),
    '',
    '━━━━━━━━━━━━━━',
    '',
    ...sectionTextLines(ur),
    '',
    en.scanNote
  ];
  const deepLink = safeGet(m, 'deepLink');
  if (typeof deepLink === 'string' && /^https?:\/\//i.test(cleanText(deepLink))) lines.push(`🔗 ${cleanText(deepLink)}`);
  return lines.join('\n');
}

function sectionPreviewHtml(section, extraClass = '') {
  const fields = section.fields
    .map(([label, value]) => `<p class="welcome-slip-line"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`)
    .join('');
  const custody = section.custodyLines.map((line) => `<p class="welcome-slip-line">${escapeHtml(line)}</p>`).join('');
  const terms = section.terms.map((line) => `<p class="welcome-slip-term">${escapeHtml(line)}</p>`).join('');
  return `<div class="welcome-slip-section ${extraClass}"${section.lang === 'ur' ? ' dir="rtl" lang="ur"' : ''}>
<h4>${escapeHtml(section.title)}</h4>
<p class="welcome-slip-greeting">${escapeHtml(section.greeting)}</p>
${fields}
<p class="welcome-slip-line">${escapeHtml(section.dueRule)}</p>
<p class="welcome-slip-line">${escapeHtml(section.shopsHeading)} <strong>${escapeHtml(section.shops.join(' · '))}</strong></p>
<h5>${escapeHtml(section.custodyHeading)}</h5>
${custody}
${terms}
</div>`;
}

/**
 * On-screen preview markup for the profile modal. Styling lives in
 * components.css (.welcome-slip-*) and uses theme tokens only — the
 * black-on-white paper look belongs to the print document alone.
 */
export function buildWelcomeSlipPreviewHtml(model) {
  const m = model || {};
  const en = buildWelcomeSlipSections(m, 'en');
  const ur = buildWelcomeSlipSections(m, 'ur');
  return `${sectionPreviewHtml(en)}${sectionPreviewHtml(ur, 'welcome-slip-section-ur')}`;
}

/**
 * Standalone printable document: one A4 page, black on white (house
 * print convention), English block then Urdu block, the SISP-14 QR
 * (rendered by the caller to a data URL, exactly like the QR Khata
 * card) and signature lines. Read-only: printing changes nothing.
 */
export function buildWelcomeSlipPrintHtml(model, qrDataUrl) {
  const m = model || {};
  const en = buildWelcomeSlipSections(m, 'en');
  const ur = buildWelcomeSlipSections(m, 'ur');
  const block = (section, rtl) => `
<section class="slip-block"${rtl ? ' dir="rtl" lang="ur"' : ''}>
<h2>${escapeHtml(section.title)}</h2>
<p class="greeting">${escapeHtml(section.greeting)}</p>
${section.fields.map(([label, value]) => `<p class="line"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`).join('\n')}
<p class="line">${escapeHtml(section.dueRule)}</p>
<p class="line">${escapeHtml(section.shopsHeading)} <strong>${escapeHtml(section.shops.join(' · '))}</strong></p>
<h3>${escapeHtml(section.custodyHeading)}</h3>
${section.custodyLines.map((line) => `<p class="line">${escapeHtml(line)}</p>`).join('\n')}
${section.terms.map((line) => `<p class="term">${escapeHtml(line)}</p>`).join('\n')}
</section>`;
  // Fix 18: only a data:image QR is embedded; any other URL
  // (javascript:, remote) falls back to the scan note.
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(en.title)} — ${escapeHtml(cleanText(safeGet(m, 'customerName')))}</title>
<style>@page{size:A4;margin:12mm}body{font-family:system-ui,sans-serif;color:#111;margin:0;font-size:12px;line-height:1.45}h1{font-size:19px;text-align:center;margin:0 0 2px}.date{text-align:center;color:#444;margin:0 0 8px}.slip-block{border-top:2px solid #111;padding-top:8px;margin-top:10px}.slip-block h2{font-size:15px;margin:0 0 4px}.slip-block h3{font-size:13px;margin:8px 0 2px}.greeting{margin:2px 0 6px}.line{margin:2px 0}.term{margin:2px 0;color:#222}.qr{text-align:center;margin:12px 0 4px}.qr img{width:34mm;height:34mm}.qr p{font-size:10px;color:#444;margin:3px 0}.link{font-size:9px;word-break:break-all;color:#444;text-align:center;margin:2px 0}.signs{display:flex;justify-content:space-between;gap:24px;margin-top:26px}.sign{flex:1;border-top:1px solid #111;padding-top:4px;font-size:11px}.sign .ur{display:block;color:#444}</style></head><body>
<h1>${escapeHtml(realText(safeGet(m, 'ispName')) || KHATA_ISP_NAME)}</h1>
<p class="date">${escapeHtml(en.dateLine)} · ${escapeHtml(ur.dateLine)}</p>
${block(en, false)}
${block(ur, true)}
<div class="qr">${typeof qrDataUrl === 'string' && /^data:image\/(png|jpeg|gif|webp|svg\+xml);/i.test(qrDataUrl.trim()) ? `<img src="${escapeHtml(qrDataUrl.trim())}" alt="QR code for shop counter lookup">` : `<p>${escapeHtml(en.scanNote)}</p>`}
<p>${escapeHtml(en.scanNote)}</p><p>${escapeHtml(ur.scanNote)}</p></div>
${typeof safeGet(m, 'deepLink') === 'string' && /^https?:\/\//i.test(safeGet(m, 'deepLink').trim()) ? `<p class="link">${escapeHtml(cleanText(safeGet(m, 'deepLink')))}</p>` : ''}
<div class="signs"><div class="sign">${escapeHtml(en.signCustomer)}<span class="ur">${escapeHtml(ur.signCustomer)}</span></div><div class="sign">${escapeHtml(en.signIsp)}<span class="ur">${escapeHtml(ur.signIsp)}</span></div></div>
</body></html>`;
}
