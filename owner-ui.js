import { calculatePaymentAllocations, canonicalMoneyCents, canonicalPaymentDate, updateCustomerProfile, whatsappPhoneFor, receiptPhoneSaveField, findPhoneConflicts, sanitizeCustomerBlock } from './core.js';
import { vacationHoldState, sanitizePauseFields } from './pause-billing.js';
import { isShielded, sanitizeShieldFields } from './suspension-shield.js';
import { canonicalMohalla } from './phase3.js';
import {
  answerOwnerCommand, buildBusinessHealthScore, buildCustomerRankings, buildMonthToMonthComparison,
  buildIspInsights, buildAreaBreakdowns, buildSmartDuesRecovery, buildSmartAlerts, explainBusinessPerformance, describePercentChange, CUSTOMER_RANKING_TYPES, TROUBLESOME_RULE,
  RECOVERY_MOHALLA_ORDER, recoveryMohallaRank, recoveryHealthTag
} from './owner-insights.js';
import { formatHisaabDate, formatSavedAt } from './dashboard-pnl.js';
// Owner 5-part fix: the unified card answers the twelve fixed Pucho
// catalogue questions through the same input, so the Pucho engine is
// imported here too — one input, one answer area, two existing engines.
import { PUCHO_QUESTIONS, matchPuchoQuestions, answerPucho, puchoHtml, puchoCatalogueHtml } from './pucho-box.js';
import { createWhatsAppFollowupDraft, latestReceiptFor as latestReceiptForCustomer } from './profile-ui.js';
import { loadComplaints } from './complaint-register.js';
import { billedTicketChargesPending, loadTickets, pendingTicketChargeTotalsByCustomer } from './complaint-tickets.js';
import { addonChargesPending, pendingAddonChargeTotals } from './speed-addon.js';
import { groupAreasWithCounts, validatePakistanPhone } from './form-validation.js';
import { t, getAppLanguage } from './nav-language.js';
import { billReminderStatusPillHtml, billReminderButtonMarkup } from './bill-reminder.js';
// Batch22 Due: installation wasooli reuses the Dashboard edit —
// connectionFeeCollected moves, a bill payment is never created.
import { applyInstallationPendingEdit } from './dashboard-install-pending.js';
import { searchFieldsMatchQuery, phoneDigitsMatch, parseCanonicalCustomerNumber } from './customer-search-filter.js';
import { displayCustomerName, currentAppLanguage } from './urdu-names.js';
import { fuzzyCustomerNameMatches } from './fuzzy-alias-search.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const $ = (selector, root=document) => root.querySelector(selector);

// Area Analytics 6-tab bar: the active tab + sync live at module top
// level so both the exported sync and setupOwnerCenter's wiring reach
// them — an export cannot nest inside setupOwnerCenter. Default tab is
// 1 · Areas; there is no URL/hash persistence in v1.
let areaNetworkTab = 'areas';

export function syncAreaNetworkTabs() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  document.querySelectorAll('[data-area-network-tab]').forEach((el) => {
    const tabs = String(el.getAttribute('data-area-network-tab') || '').split(/\s+/).filter(Boolean);
    el.hidden = !tabs.includes(areaNetworkTab);
  });
  document.querySelectorAll('[data-area-network-tab-btn]').forEach((btn) => {
    const active = btn.getAttribute('data-area-network-tab-btn') === areaNetworkTab;
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-selected', String(active));
  });
}
const nameInitials = name => String(name ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';

// Reports Tab: compact 'Oct 2026' labels for the narrow compare selects;
// the full month name ('October 2026') truncates to 'October 202' at 360px.
export const shortMonthLabel = month => { const [year, num] = String(month ?? '').split('-'); const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return `${names[Number(num) - 1] ?? ''} ${year}`; };
// Reports Tab: even shorter 'Oct '26' labels for the comparison bar chart,
// whose label column is 75px at <=620px ('November 2026' is 88.7px and clips).
export function shortBarMonthLabel(month) { const [mon, year] = shortMonthLabel(month).split(' '); return `${mon} '${String(year).slice(2)}`; }
// Batch11 Due i18n: language-aware month/date labels for the Due
// List only — shortMonthLabel / formatHisaabDate defaults are
// untouched for every other screen. EN delegates byte-identical
// (shortMonthLabel / formatHisaabDate); UR renders the cust_month_*
// name + year ('دسمبر 2026') and '05 دسمبر 2026'. Invalid input
// keeps the EN helpers' exact fallback ('' for a bad date).
const DUE_MONTH_KEYS = ['cust_month_jan', 'cust_month_feb', 'cust_month_mar', 'cust_month_apr', 'cust_month_may', 'cust_month_jun', 'cust_month_jul', 'cust_month_aug', 'cust_month_sep', 'cust_month_oct', 'cust_month_nov', 'cust_month_dec'];
const dueLang = lang => (lang === 'ur' || lang === 'en' ? lang : getAppLanguage());
export function dueMonthLabel(month, lang = null) {
  if (dueLang(lang) !== 'ur') return shortMonthLabel(month);
  const match = /^(\d{4})-(\d{2})$/.exec(String(month ?? ''));
  const key = match ? DUE_MONTH_KEYS[Number(match[2]) - 1] : null;
  return key ? `${t(key, 'ur')} ${match[1]}` : shortMonthLabel(month);
}
export function dueDateLabel(date, lang = null) {
  if (dueLang(lang) !== 'ur') return formatHisaabDate(date);
  if (!formatHisaabDate(date)) return '';
  const [year, num, day] = String(date).split('-');
  return `${day} ${t(DUE_MONTH_KEYS[Number(num) - 1], 'ur')} ${year}`;
}

// Batch28 Due: card badge pure helper hai — future-only /
// installation-only / upcoming-boost-only row par "Not
// recorded" kabhi nahi, mahina/hisa apnay naam se dikhta
// hai. Naye keys integrator nav-language mein jodta hai;
// tab tak English fallback, key khud kabhi nahi dikhta.
export function recoveryDueBadgeText(row, currentMonth = null) {
  const month = /^\d{4}-\d{2}$/.test(currentMonth ?? '')
    ? currentMonth
    : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).slice(0, 7);
  const label = (key, params, fallback) => {
    const text = t(key, null, params);
    return text === key ? fallback : text;
  };
  if (row?.oldestBillMonth && row.oldestBillMonth < month) {
    return t('due_badge_arrears', null, { month: dueMonthLabel(row.oldestBillMonth) });
  }
  const dueMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row?.oldestDueDate ?? '');
  if (dueMatch) return t('due_badge_due', null, { month: dueMonthLabel(dueMatch[0].slice(0, 7)), day: Number(dueMatch[3]) });
  // Batch14 Due: charges-only badge charge mahina naam leta hai.
  const chargeMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row?.oldestChargeDate ?? '');
  if (chargeMatch) return t('due_badge_due', null, { month: dueMonthLabel(chargeMatch[0].slice(0, 7)), day: Number(chargeMatch[3]) });
  // Batch17 Due: baqaya-only badge entry mahina, "Baqaya" lafz se.
  const baqayaMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row?.oldestManualBaqayaDate ?? '');
  if (baqayaMatch) return t('due_badge_baqaya', null, { month: dueMonthLabel(baqayaMatch[0].slice(0, 7)) });
  const futureMonth = (Array.isArray(row?.futureBills) ? row.futureBills[0]?.month : null) ?? row?.futureMonth ?? null;
  if (/^\d{4}-\d{2}$/.test(futureMonth ?? '') && Number(row?.futureBillCents) > 0) {
    return label('due_badge_next_month', { month: dueMonthLabel(futureMonth) },
      `${dueMonthLabel(futureMonth)} bill`);
  }
  const upcomingStart = (Array.isArray(row?.upcomingBoosts) ? row.upcomingBoosts[0]?.startDate : null)
    ?? row?.upcomingBoostStartDate ?? null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(upcomingStart ?? '') && Number(row?.upcomingBoostCents) > 0) {
    return label('due_badge_upcoming_boost', { date: dueDateLabel(upcomingStart) },
      `Boost starts ${dueDateLabel(upcomingStart)}`);
  }
  if (Number(row?.installationPendingCents) > 0) {
    return label('due_badge_installation', null, 'Installation baqaya');
  }
  return t('prof_not_recorded');
}

// Batch13 Due: pending ticket/boost charges for one recovery row —
// the same figures Quick Collect adds to the payable, so card,
// draft and collect total agree. Damaged records read as zero.
// Batch28 Due: boost sirf due-now (start aaj/past) hai —
// upcoming fee payable mein nahi ghusti.
export function recoveryChargesFor(customer, tickets, referenceDate = null) {
  let ticket = 0, boost = 0;
  try { ticket = Math.max(0, Number(billedTicketChargesPending(tickets, customer?.id)) || 0); } catch {}
  try { boost = Math.max(0, Number(addonChargesPending(customer, referenceDate)) || 0); } catch {}
  return { ticket, boost, total: ticket + boost };
}

// Batch14 Due: charges map for the row model — tickets aggregated
// in one pass (canonical id match), boosts from each customer
// record, keyed by exact customer id. One snapshot feeds row,
// card, draft and summary, so they can never disagree.
export function recoveryChargesByCustomer(state, tickets, referenceDate = new Date()) {
  const currentMonth = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).slice(0, 7)
    : String(referenceDate ?? '').slice(0, 7);
  let ticketTotals = new Map();
  try { ticketTotals = pendingTicketChargeTotalsByCustomer(tickets, currentMonth); } catch {}
  const canon = value => String(value ?? '').replace(/\u0640/g, '').trim().toLowerCase().replace(/\s*-\s*/g, '-').replace(/\s+/g, '-').replace(/(^|-)0+(?=\d)/g, '$1');
  const map = new Map();
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer || typeof customer !== 'object' || customer.id === undefined || customer.id === null) continue;
    const ticket = ticketTotals.get(canon(customer.id)) ?? { ticketCents: 0, arrearsCents: 0, currentCents: 0, oldestChargeDate: '' };
    let boost = { boostCents: 0, arrearsCents: 0, currentCents: 0, oldestChargeDate: '', upcomingBoostCents: 0, upcomingBoosts: [] };
    // Batch28 Due: reference din totals ko jata hai taake
    // upcoming start due-now/current bucket se bahar rahay;
    // upcoming-only customer bhi map mein hai (named hissa),
    // oldestChargeDate sirf due-now charges ki hai.
    try { boost = pendingAddonChargeTotals(customer, currentMonth, referenceDate); } catch {}
    if (ticket.ticketCents + boost.boostCents + (boost.upcomingBoostCents ?? 0) <= 0) continue;
    const dates = [ticket.oldestChargeDate, boost.oldestChargeDate].filter(Boolean).sort();
    map.set(customer.id, {
      ticketCents: ticket.ticketCents, boostCents: boost.boostCents,
      arrearsCents: ticket.arrearsCents + boost.arrearsCents,
      currentCents: ticket.currentCents + boost.currentCents,
      oldestChargeDate: dates[0] ?? null,
      // Upcoming fields sirf jab rakam ho — due-now-only map
      // entry ki shakl QC snapshot jaisi barqarar rehti hai.
      ...(boost.upcomingBoostCents > 0 ? {
        upcomingBoostCents: boost.upcomingBoostCents,
        upcomingBoosts: Array.isArray(boost.upcomingBoosts) ? boost.upcomingBoosts : [],
      } : {}),
    });
  }
  return map;
}

// Batch15 Due: the days sort reads the older of bill overdue and
// charge age, so a bill+charges row never hides its older charge
// behind a fresher bill. Both missing sorts last (-1).
export function recoveryRowDays(row) {
  // Batch17 Due: baqaya age joins the days sort (display/sort
  // only — score/group unchanged).
  return Math.max(row?.longestOverdueDays ?? -1, row?.chargeAgeDays ?? -1, row?.manualBaqayaAgeDays ?? -1);
}

// Batch18 Due: labelled phone lines for the card face. Voice calls
// dial the primary (and alternate) numbers; WhatsApp uses its own
// number when different — one resolved number used to hide the
// primary and send Call to the WhatsApp number. Same digits in
// 03xx / +92xx form are one line. Landlord number never shows.
// Batch26 Due: ek hi number ki har shakl ek canonical shakl —
// 0092… / 92… / +92… / 3… / 03… (Urdu digits samait) sab
// 03xxxxxxxxx bantay hain, taake wohi number do-teen satron
// mein na dikhay. Mobile shakl na ho to digits waisay ke waisay
// (landline dedupe sirf exact digits par). Display value aur
// edit field mapping achhootay hain — sirf pehchan canonical hai.
export function recoveryCanonicalPhoneDigits(value) {
  const digits = String(value ?? '').normalize('NFKC')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) & 0xF))
    .replace(/\D/g, '');
  const mobile = /^(?:0092|92)?0?(3\d{9})$/.exec(digits);
  return mobile ? `0${mobile[1]}` : digits;
}

// Batch27 Due: phone satar ki validity EK shared qaiday se —
// validatePakistanPhone (form-validation, phone editor bhi
// yehi parhta hai) batata hai number qabil-e-istemal hai ya
// nahi, aur WhatsApp-qabil sirf woh hai jo Send draft asal
// mein istemal kar sakta hai: canonical PK mobile
// (03xxxxxxxxx har shakl mein) ya wohi international shakl
// jo whatsappPhoneFor/contactActionTargets maantay hain.
// Landline (051…) valid hai magar WhatsApp-qabil nahi — sirf
// Call satar, WhatsApp label kabhi nahi. Naqabil number
// (chhota/ghalat) warning satar hai: link nahi, edit maujood.
export function recoveryPhoneValidity(value) {
  const text = String(value ?? '').trim();
  if (!text) return { valid: false, whatsappCapable: false };
  let valid = false;
  try { valid = validatePakistanPhone(text).valid === true; } catch { valid = false; }
  if (!valid) return { valid: false, whatsappCapable: false };
  const canonical = recoveryCanonicalPhoneDigits(text);
  const digits = text.normalize('NFKC')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) & 0xF))
    .replace(/\D/g, '');
  const whatsappCapable = /^03\d{9}$/.test(canonical)
    || (digits.length >= 10 && digits.length <= 15 && !digits.startsWith('0')
      && !(digits.startsWith('92') && digits.length === 12 && !digits.startsWith('923')));
  return { valid: true, whatsappCapable };
}

// Batch26 Due: satar ka amal wohi jo label kehta hai — WhatsApp
// satar wa.me kholti hai (voice call nahi), Call/Alternate satar
// tel: dial karti hai. Canonical mobile se +92 shakl banti hai;
// ghair-mobile par purana saaf digits wala raasta barqarar hai.
// Batch27 Due: naqabil satar ka koi href nahi (null) — warning
// satar link baghair dikhti hai, chhota alternate tel: nahi
// banta, aur landline WhatsApp satar wa.me nahi kholti kyunke
// aisi satar ab banti hi nahi (landline = Call).
export function recoveryPhoneHref(line) {
  if (!line || line.kind === 'invalid' || !recoveryPhoneValidity(line.value).valid) return null;
  const canonical = recoveryCanonicalPhoneDigits(line?.value);
  const intl = /^03\d{9}$/.test(canonical) ? `92${canonical.slice(1)}` : null;
  if (line?.kind === 'whatsapp') {
    if (!recoveryPhoneValidity(line.value).whatsappCapable) return null;
    return intl ? `https://wa.me/${intl}` : `https://wa.me/${canonical}`;
  }
  return intl ? `tel:+${intl}` : `tel:${String(line?.value ?? '').replace(/[^+\d]/g, '')}`;
}

export function recoveryPhoneLines(customer) {
  if (!customer) return [];
  const clean = (v) => String(v ?? '').trim();
  const digits = recoveryCanonicalPhoneDigits;
  const phone = clean(customer.phone) || clean(customer.customerPhone); // Batch21 legacy fallback
  // Batch23 Due: the line names the field the number actually
  // came from — an alias-only number edits from `customerPhone`
  // (editor prefilled with the alias, save syncs primary+alias),
  // instead of opening an empty editor over a shown number.
  const phoneField = clean(customer.phone) ? 'phone' : 'customerPhone';
  const whatsapp = clean(customer.whatsappPhone);
  const alternate = clean(customer.alternatePhone);
  const lines = [];
  // Batch27 Due: har satar ka kind us ki validity se banta hai,
  // field ke naam se nahi. WhatsApp/Call-WhatsApp label sirf
  // WhatsApp-qabil number par hai, aur wohi number Send draft
  // ka hai: whatsappPhone naqabil/landline ho aur primary
  // mobile ho to draft primary par jata hai (whatsappPhoneFor
  // fallback), is liye primary Call/WhatsApp satar hai aur
  // whatsappPhone apni asal shakl (Call ya warning) mein alag
  // dikhta hai — do mukhtalif number ek label ke peechay nahi.
  // Batch26 dedupe/field mapping barqarar: ek number har shakl
  // mein ek satar, edit field wohi jahan se number aaya.
  const phoneState = recoveryPhoneValidity(phone);
  const whatsappState = recoveryPhoneValidity(whatsapp);
  const sameNumber = phone && whatsapp && digits(phone) === digits(whatsapp);
  if (phone && whatsapp && !sameNumber) {
    if (!phoneState.valid) lines.push({ kind: 'invalid', field: phoneField, value: phone });
    else if (phoneState.whatsappCapable && !whatsappState.whatsappCapable) {
      lines.push({ kind: 'call-whatsapp', field: phoneField, value: phone });
    } else lines.push({ kind: 'call', field: phoneField, value: phone });
    if (!whatsappState.valid) lines.push({ kind: 'invalid', field: 'whatsappPhone', value: whatsapp });
    else if (whatsappState.whatsappCapable) lines.push({ kind: 'whatsapp', field: 'whatsappPhone', value: whatsapp });
    else lines.push({ kind: 'call', field: 'whatsappPhone', value: whatsapp });
  } else if (phone || whatsapp) {
    const value = phone || whatsapp;
    const field = phone ? phoneField : 'whatsappPhone';
    const state = phone ? phoneState : whatsappState;
    if (!state.valid) lines.push({ kind: 'invalid', field, value });
    else if (state.whatsappCapable) {
      lines.push(phone
        ? { kind: 'call-whatsapp', field, value }
        : { kind: 'whatsapp', field, value });
    } else lines.push({ kind: 'call', field, value });
  }
  if (alternate && digits(alternate) !== digits(phone) && digits(alternate) !== digits(whatsapp)) {
    lines.push(recoveryPhoneValidity(alternate).valid
      ? { kind: 'alternate', field: 'alternatePhone', value: alternate }
      : { kind: 'invalid', field: 'alternatePhone', value: alternate });
  }
  return lines;
}

// Batch26 Due: Collect ka due-now seam — Due card ki apni satar
// se woh hisay jo aaj wasool honay hain (due bills + manual
// baqaya + ticket/boost charges) alag, aur jo aaj ke suggested/
// payable mein kabhi nahi ghustay woh alag named: aglay mahinay
// ka bill (sirf advance tick par wasool hota hai) aur
// installation baqaya (Collect mein bill payment kabhi nahi
// banta — woh Due card ke installation editor se wasool hota
// hai). Collect sirf customerId par khulta tha, is liye January
// ka bill December ki wasooli mein ghus jata tha aur
// installation kul se ghayab tha. Seam openCollect ke saath
// jata hai; QC defaults bhi yehi qanoon rakhtay hain.
export function recoveryCollectSeam(row) {
  const cents = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  };
  const futureBillCents = cents(row?.futureBillCents);
  const installationPendingCents = cents(row?.installationPendingCents);
  // Batch28 Due: upcoming boost bhi seam mein alag named hai
  // (start tareekh samait) magar due-now/suggested/payable
  // se bahar — start ke din se pehle wasooli nahi.
  const upcomingBoostCents = cents(row?.upcomingBoostCents);
  const partsCents = cents(row?.dueBillDuesCents) + cents(row?.manualBaqayaCents) + cents(row?.chargesCents);
  // Row ke hisay na hon to kul se future/installation/upcoming
  // nikaal kar due-now banta hai — andaza kabhi nahi, sirf
  // wohi ghatao jo card par named hai.
  const dueNowCents = partsCents > 0 || row?.dueBillDuesCents !== undefined
    ? partsCents
    : Math.max(0, cents(row?.outstandingCents) - futureBillCents - installationPendingCents - upcomingBoostCents);
  return {
    source: 'due-list',
    customerId: row?.customerId ?? null,
    dueNowCents,
    suggestedCents: dueNowCents,
    payableCents: dueNowCents,
    dueBillDuesCents: cents(row?.dueBillDuesCents),
    manualBaqayaCents: cents(row?.manualBaqayaCents),
    chargesCents: cents(row?.chargesCents),
    futureBillCents,
    futureMonth: row?.futureMonth ?? null,
    futureDueDate: row?.futureDueDate ?? null,
    futureBills: Array.isArray(row?.futureBills) ? row.futureBills : [],
    upcomingBoostCents,
    upcomingBoosts: Array.isArray(row?.upcomingBoosts) ? row.upcomingBoosts : [],
    upcomingBoostStartDate: row?.upcomingBoostStartDate
      ?? (Array.isArray(row?.upcomingBoosts) ? row.upcomingBoosts[0]?.startDate ?? null : null),
    installationPendingCents,
    installationStatus: row?.installationStatus ?? null,
  };
}

// Batch27 Due: card breakdown ke named hisay, har hissa EK
// dafa, jama = kul. Pehle Bill satar mein future bill chhupa
// tha (billDues = due + next month) aur phir next-month satar
// alag bhi aati thi, manual satar Bill ko dobara ginti thi,
// aur "Total payable" kul ko kehta tha jis mein next month +
// installation shamil thay — named satron ka jama kul se
// kabhi nahi milta tha. Ab hisay sirf ye hain: due bill,
// next month, manual baqaya, ticket, boost, installation.
// Due-now alag naam se Collect seam ki rakam hai (aaj wasool
// honay wali), aur kul saaf lafzon mein next month +
// installation samait hai. Pure row -> hisay, taake jama
// test mein exact pin ho.
// Batch28 Due: future kul ek satar pehle mahinay ke naam
// nahi — har mahina apni satar (Jan 1,500 + Feb 2,000,
// jama future kul), aur upcoming boost har ek apni start
// tareekh ke saath alag satar, due-now se bahar. Parts ki
// shakl {kind, cents} barqarar hai; mahina/tareekh
// futureParts/upcomingParts mein tartib se miltay hain.
export function recoveryCardBreakdown(row) {
  const cents = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  };
  const rupeesCents = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
  };
  const futureBillCents = cents(row?.futureBillCents) || rupeesCents(row?.futureBill);
  const dueBillCents = row?.dueBillDuesCents !== undefined || row?.dueBillDues !== undefined
    ? (cents(row?.dueBillDuesCents) || rupeesCents(row?.dueBillDues))
    : Math.max(0, (cents(row?.billDuesCents) || rupeesCents(row?.billDues)) - futureBillCents);
  const manualBaqayaCents = cents(row?.manualBaqayaCents) || rupeesCents(row?.manualBaqaya);
  const ticketCents = cents(row?.ticketChargesCents) || rupeesCents(row?.ticketCharges);
  const boostCents = cents(row?.boostChargesCents) || rupeesCents(row?.boostCharges);
  const installationCents = cents(row?.installationPendingCents) || rupeesCents(row?.installationPending);
  const upcomingBoostCents = cents(row?.upcomingBoostCents) || rupeesCents(row?.upcomingBoost);
  // Har future mahina alag: list ka jama future kul se milay
  // to wohi satrein; na milay (kharab row) to ek satar kul
  // ki — jama kabhi kul se alag nahi hota.
  const futureList = (Array.isArray(row?.futureBills) ? row.futureBills : [])
    .map((entry) => ({
      month: /^\d{4}-\d{2}$/.test(entry?.month ?? '') ? entry.month : null,
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(entry?.dueDate ?? '') ? entry.dueDate : null,
      cents: cents(entry?.balanceCents) || rupeesCents(entry?.balance),
    }))
    .filter((entry) => entry.month && entry.cents > 0)
    .sort((a, b) => a.month.localeCompare(b.month));
  const futureParts = futureBillCents > 0
    ? (futureList.length && futureList.reduce((sum, entry) => sum + entry.cents, 0) === futureBillCents
      ? futureList
      : [{ month: row?.futureMonth ?? null, dueDate: row?.futureDueDate ?? null, cents: futureBillCents }])
    : [];
  const upcomingList = (Array.isArray(row?.upcomingBoosts) ? row.upcomingBoosts : [])
    .map((entry) => ({
      boostId: typeof entry?.boostId === 'string' ? entry.boostId : '',
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(entry?.startDate ?? '') ? entry.startDate : null,
      cents: cents(entry?.amountCents) || rupeesCents(entry?.amount),
    }))
    .filter((entry) => entry.startDate && entry.cents > 0)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const upcomingParts = upcomingBoostCents > 0
    ? (upcomingList.length && upcomingList.reduce((sum, entry) => sum + entry.cents, 0) === upcomingBoostCents
      ? upcomingList
      : [{ boostId: '', startDate: row?.upcomingBoostStartDate ?? null, cents: upcomingBoostCents }])
    : [];
  // Ticket/boost split na ho magar charges kul ho to baqi
  // charges apnay naam se aata hai — jama phir bhi kul hai,
  // koi hissa chhupta ya dugna nahi hota.
  const chargesRemainderCents = Math.max(0, cents(row?.chargesCents) - ticketCents - boostCents);
  const parts = [
    { kind: 'dueBill', cents: dueBillCents },
    ...futureParts.map((entry) => ({ kind: 'nextMonth', cents: entry.cents })),
    { kind: 'manualBaqaya', cents: manualBaqayaCents },
    { kind: 'ticket', cents: ticketCents },
    { kind: 'boost', cents: boostCents },
    { kind: 'charges', cents: chargesRemainderCents },
    ...upcomingParts.map((entry) => ({ kind: 'upcomingBoost', cents: entry.cents })),
    { kind: 'installation', cents: installationCents },
  ].filter((part) => part.cents > 0);
  const partsCents = parts.reduce((sum, part) => sum + part.cents, 0);
  const totalCents = cents(row?.outstandingCents) || rupeesCents(row?.outstanding) || partsCents;
  return {
    parts,
    partsCents,
    totalCents,
    reconciles: partsCents === totalCents,
    dueNowCents: recoveryCollectSeam(row).dueNowCents,
    futureBillCents,
    futureParts,
    upcomingBoostCents,
    upcomingParts,
    installationCents,
  };
}

// Batch29 Due: waada guard EK hai har owner-ui satah par —
// slash/dot/Urdu waada canonicalPaymentDate se wahi waada hai
// jo scorer ne row mein rakha; Feb31 waada kabhi nahi (row par
// waadaDue=true likha ho tab bhi), aur haath ki bani row par
// slash waada baghair waadaDue ke bhi pill/search mein sach hai.
const recoveryWaadaDate = (row) => canonicalPaymentDate(row?.promiseDate);
let waadaTodayCache = { at: 0, day: '' };
const recoveryWaadaToday = () => {
  const now = Date.now();
  if (now - waadaTodayCache.at > 60000) {
    waadaTodayCache = {
      at: now,
      day: new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
    };
  }
  return waadaTodayCache.day;
};
const recoveryWaadaDue = (row, today = recoveryWaadaToday()) => {
  const date = recoveryWaadaDate(row);
  if (date) return date <= today;
  if (typeof row?.promiseDate === 'string' && row.promiseDate.trim()) return false;
  return !!row?.waadaDue;
};

// Batch19 DUE2: the draft details from one scorer row — the real
// split (bill dues / manual baqaya / ticket / boost), old bill
// arrears alone as Previous balance, arrears/current cents and
// each named date. Before this followupFor sent only
// outstanding + previousBalance=outstanding-currentBill, so manual
// baqaya hid unnamed inside Previous balance. Pure row -> details.
export function recoveryDraftDetails(row, latest = null, referenceDate = null) {
  const centsPart = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  // Batch20 Due: the waada promise rides the details so the draft
  // can state it truthfully (overdue / today / future) from the
  // scorer row's own figures. promiseAsOf is the scorer-side day
  // (PKT) the overdue judgement is made against; absent, the draft
  // builder falls back to today in Asia/Karachi.
  // Batch31 Due: waada rakam canonical — '1,500'/'۱۵۰۰' wahi
  // 1500 hai jo scorer row/chip gintay hain; kachra, zero aur
  // negative rakam null hai, draft mein jhooti rakam nahi jati.
  const promiseAmountCents = canonicalMoneyCents(row?.promiseAmount);
  const promiseAmount = promiseAmountCents !== null && promiseAmountCents > 0
    ? promiseAmountCents / 100 : null;
  // Batch26 Due: ghalat calendar waada tareekh (2026-02-31) draft
  // mein nahi jati — scorer bhi yehi sakht jaanch rakhta hai, is
  // liye chip, High floor aur draft satar teeno ek saath ghayab
  // hotay hain, aadha sach kabhi nahi dikhta. Batch29 Due:
  // slash/dot/Urdu waada canonical shakal mein draft mein jata hai.
  const promiseDateText = recoveryWaadaDate(row) ?? '';
  const promiseDateValid = promiseDateText !== '';
  const promiseAsOf = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })
    : (/^\d{4}-\d{2}-\d{2}$/.test(String(referenceDate ?? '').slice(0, 10)) ? String(referenceDate).slice(0, 10) : null);
  return {
    promiseDate: promiseDateValid ? promiseDateText : null,
    promiseAmount: promiseDateValid ? promiseAmount : null,
    promiseAsOf,
    outstanding: row?.outstanding ?? 0,
    // Previous balance is old bill arrears only now.
    previousBalance: centsPart(row?.billArrearsCents) / 100,
    dueDate: canonicalPaymentDate(row?.oldestDueDate),
    packageName: row?.package,
    paymentAmount: latest?.amount,
    paymentDate: latest?.date,
    ticketCharges: row?.ticketCharges ?? 0,
    boostCharges: row?.boostCharges ?? 0,
    // Batch22 Due: installation baqaya + next-month bill ride the
    // draft as their own named lines — the kul still matches the
    // card, but January is never demanded in December.
    // Batch28 Due: upcoming boost bhi named hissa hai (start
    // tareekh samait), due-now boost charges se alag.
    installationPending: row?.installationPending ?? centsPart(row?.installationPendingCents) / 100,
    upcomingBoost: row?.upcomingBoost ?? centsPart(row?.upcomingBoostCents) / 100,
    upcomingBoosts: Array.isArray(row?.upcomingBoosts) ? row.upcomingBoosts : [],
    upcomingBoostStartDate: row?.upcomingBoostStartDate ?? null,
    breakdown: {
      billDues: row?.billDues ?? centsPart(row?.billDuesCents) / 100,
      dueBillDues: row?.dueBillDues ?? centsPart(row?.dueBillDuesCents) / 100,
      futureBill: row?.futureBill ?? centsPart(row?.futureBillCents) / 100,
      futureMonth: row?.futureMonth ?? null,
      futureDueDate: row?.futureDueDate ?? null,
      futureBills: Array.isArray(row?.futureBills) ? row.futureBills : [],
      manualBaqaya: row?.manualBaqaya ?? centsPart(row?.manualBaqayaCents) / 100,
      ticketCharges: row?.ticketCharges ?? 0,
      boostCharges: row?.boostCharges ?? 0,
      upcomingBoost: row?.upcomingBoost ?? centsPart(row?.upcomingBoostCents) / 100,
      upcomingBoosts: Array.isArray(row?.upcomingBoosts) ? row.upcomingBoosts : [],
      upcomingBoostStartDate: row?.upcomingBoostStartDate ?? null,
      installationPending: row?.installationPending ?? centsPart(row?.installationPendingCents) / 100,
      billArrears: centsPart(row?.billArrearsCents) / 100,
      arrearsCents: centsPart(row?.arrearsCents),
      currentMonthCents: centsPart(row?.currentMonthCents),
      oldestChargeDate: row?.oldestChargeDate ?? null,
      oldestManualBaqayaDate: row?.oldestManualBaqayaDate ?? null
    }
  };
}

// Batch22 Due: the Bill Reminder default from the SAME scorer row
// the Due card shows — bill dues (due + next month named apart),
// manual baqaya, ticket/boost charges from the charges map and
// installation baqaya. Card total = draft total = reminder
// default, to the cent, no rounding. A customer the scorer does
// not list (settled / free / archived) owes nothing here.
// Batch28 Due: Package Reminder bhi yehi total parhta hai
// (app.js dueAmount) — charges/installation/upcoming samait,
// paisa exact, rounding kabhi nahi.
export function recoveryReminderBreakdown(state, customerId, tickets, referenceDate = new Date()) {
  const zero = {
    total: 0, billDues: 0, dueBillDues: 0, futureBill: 0,
    futureMonth: null, futureDueDate: null, futureBills: [], manualBaqaya: 0,
    ticketCharges: 0, boostCharges: 0, upcomingBoost: 0, upcomingBoosts: [],
    upcomingBoostStartDate: null, installationPending: 0
  };
  try {
    const result = buildSmartDuesRecovery(state, referenceDate, null,
      recoveryChargesByCustomer(state, tickets, referenceDate));
    const row = result.groups.flatMap((group) => group.customers)
      .find((item) => String(item.customerId) === String(customerId));
    if (!row) return zero;
    return {
      total: row.outstanding,
      billDues: row.billDues,
      dueBillDues: row.dueBillDues,
      futureBill: row.futureBill,
      futureMonth: row.futureMonth,
      futureDueDate: row.futureDueDate,
      futureBills: row.futureBills,
      manualBaqaya: row.manualBaqaya,
      ticketCharges: row.ticketCharges,
      boostCharges: row.boostCharges,
      upcomingBoost: row.upcomingBoost,
      upcomingBoosts: row.upcomingBoosts,
      upcomingBoostStartDate: row.upcomingBoostStartDate,
      installationPending: row.installationPending
    };
  } catch { return zero; }
}

// Batch19 DUE4: status badges for the Due card, display-only from
// the customer record (scorer untouched) — blocked / vacation
// hold / do-not-suspend shield, the same three Top Defaulters
// shows. Returns [{kind, key, params}] for the renderer to
// localise; empty when none apply.
export function recoveryStatusBadges(customer, todayStr) {
  if (!customer || typeof customer !== 'object') return [];
  const badges = [];
  const block = sanitizeCustomerBlock(customer);
  if (block.blockState) {
    badges.push({ kind: 'blocked', key: block.blockState === 'unpaid' ? 'due_block_unpaid' : 'due_block_temporary', params: {} });
  }
  const hold = vacationHoldState(customer, todayStr);
  if (hold === 'active' || hold === 'scheduled') {
    badges.push({ kind: 'vacation-hold', key: 'zsheet_on_hold', params: {} });
  } else if (hold === 'expired') {
    badges.push({ kind: 'vacation-ended', key: 'due_vacation_ended', params: { date: sanitizePauseFields(customer).autoResumeDate || '' } });
  }
  if (isShielded(customer, todayStr)) {
    const shield = sanitizeShieldFields(customer);
    badges.push({
      kind: 'shield',
      key: 'shield_badge',
      params: { reasonKey: `shield_reason_${shield.doNotSuspendReason}`, date: shield.doNotSuspendUntil }
    });
  }
  return badges;
}

// Batch19 DUE4: mohalla filter match, extracted pure. The
// unassigned option (k:unassigned, built when canonicalMohalla
// returns null) never matched before — the match code compared
// the canonical key ('' for unassigned) against 'unassigned', so
// that filter always showed an empty list.
export function recoveryMohallaMatches(area, filter) {
  if (!filter || filter === 'all') return true;
  const rank = recoveryMohallaRank(area);
  if (filter.startsWith('n')) {
    return !!rank && rank.number === Number(filter.slice(1));
  }
  if (filter.startsWith('k:')) {
    const key = filter.slice(2);
    const canonKey = canonicalMohalla(area)?.key ?? null;
    // The unassigned option is built from placeholder areas
    // (canonical null); a literally stored 'Unassigned' area
    // canonicalises to the same key and lands in the same option,
    // so both match it.
    if (key === 'unassigned') return canonKey === null || canonKey === 'unassigned';
    return canonKey === key;
  }
  return true;
}

// Batch24 Due: priority-pill match for the exact-ID-outside-
// filter banner — wohi qanoon jo row match/render inline rakhtay hain.
export function recoveryPriorityMatches(row, priority) {
  if (!priority || priority === 'all') return true;
  if (priority === 'waada') return recoveryWaadaDue(row);
  // Batch16 Due: Charges pill — every row with pending ticket/boost
  // charges (charges-only AND bill+charges), Waada-style cross-cut.
  if (priority === 'charges') return row?.chargesCents > 0;
  // Batch23 Due: Installation pill — every row with installation
  // baqaya pending (install-only AND bill+install), Charges-style
  // cross-cut. Unknown collected (pending 0) never lists here:
  // no guessed pending, the Dashboard rule. Score/group untouched.
  if (priority === 'installation') return row?.installationPendingCents > 0;
  return row?.group === priority;
}

// Batch23 Due: the search word "installation" (or انسٹالیشن /
// install) names the installation-baqaya rows. Batch24: extracted
// so the exact-ID helpers read the same remaining query the row
// match does ("installation #102" is install-pending AND #102).
// Batch26 Due: card par likhay baqi lafz bhi search token hain —
// waada/wada/promise/وعدہ, charges/charge/چارجز/چارج,
// baqaya/bakaya/بقایا aur arrears. Har token ek AND shart hai
// ("ali waada charges" = Ali AND waada AND charges), aur
// exact-ID helpers bhi yehi token nikaal kar baqi query parhtay
// hain ("waada #102" = waada AND #102, exact-ID achhoota).
// Batch28 Due: boost/upcoming/بوسٹ bhi token hai — due-now
// boost aur upcoming boost dono card par naam se hain.
const RECOVERY_CARD_WORDS = new Map([
  ...['installation', 'install', 'انسٹالیشن', 'انسٹال'].map(word => [word, 'installation']),
  ...['waada', 'wada', 'promise', 'وعدہ'].map(word => [word, 'waada']),
  ...['charges', 'charge', 'چارجز', 'چارج'].map(word => [word, 'charges']),
  ...['baqaya', 'bakaya', 'بقایا', 'بقايا'].map(word => [word, 'baqaya']),
  ...['arrears', 'arrear'].map(word => [word, 'arrears']),
  ...['boost', 'upcoming', 'بوسٹ'].map(word => [word, 'boost']),
]);
export function recoveryQueryWithoutCardWords(query) {
  const words = String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const conditions = [...new Set(words.map(word => RECOVERY_CARD_WORDS.get(word)).filter(Boolean))];
  return {
    conditions,
    hasInstallWord: conditions.includes('installation'),
    query: conditions.length ? words.filter(word => !RECOVERY_CARD_WORDS.has(word)).join(' ') : words.join(' ')
  };
}
export function recoveryQueryWithoutInstallWords(query) {
  const split = recoveryQueryWithoutCardWords(query);
  return { hasInstallWord: split.hasInstallWord, query: split.query };
}
// Batch26 Due: ek card-token shart row par sach hai ya nahi.
// Waada card chip wala qanoon hai (promiseDate ho, aaj ka ho ya
// aanay wala — pill ka waadaDue is se tang hai, woh achhoota).
export function recoveryCardWordMatches(row, condition) {
  if (condition === 'installation') return row?.installationPendingCents > 0;
  if (condition === 'waada') return recoveryWaadaDue(row) || !!recoveryWaadaDate(row);
  if (condition === 'charges') return row?.chargesCents > 0;
  if (condition === 'baqaya') return row?.manualBaqayaCents > 0;
  if (condition === 'arrears') return row?.arrearsCents > 0 || row?.billArrearsCents > 0;
  if (condition === 'boost') return row?.boostChargesCents > 0 || row?.upcomingBoostCents > 0;
  return true;
}

// Batch24 Due: the exact customer number a query names, through
// the shared canonical parser (receipt shapes included), or null
// when the query names no exact customer.
export function recoveryExactIdForQuery(query) {
  return parseCanonicalCustomerNumber(recoveryQueryWithoutCardWords(query).query);
}
const isExactRecoveryIdRow = (row, exactId) => exactId !== null
  && parseCanonicalCustomerNumber(row?.customerNumber) === exactId;

// Batch24 Due: mohalla/priority filter exact customer ko khamoshi
// se rokta tha — banner ke liye wohi exact number wapas, jab
// exact row list mein hai magar filter se bahar hai. Filter khud
// kabhi auto-clear nahi hota; banner ka Clear button Chief ke
// tap par sirf mohalla/priority saaf karta hai, query rehti hai.
export function recoveryExactIdOutsideFilter(resultOrGroups, filter = {}) {
  const exactId = recoveryExactIdForQuery(filter?.query ?? '');
  if (!exactId) return null;
  const mohalla = filter?.mohalla ?? 'all';
  const priority = filter?.priority ?? 'all';
  if (mohalla === 'all' && priority === 'all') return null;
  const groups = Array.isArray(resultOrGroups) ? resultOrGroups
    : (Array.isArray(resultOrGroups?.groups) ? resultOrGroups.groups : []);
  for (const group of groups) {
    const rows = Array.isArray(group) ? group : (Array.isArray(group?.customers) ? group.customers : []);
    for (const row of rows) {
      if (!isExactRecoveryIdRow(row, exactId)) continue;
      if (!recoveryMohallaMatches(row.area, mohalla)
        || !recoveryPriorityMatches(row, priority)) return exactId;
    }
  }
  return null;
}

// Batch24 Due: installation rakam ka sakht parser. Urdu/Arabic/
// fullwidth digits fold, hazaar wala comma (٬ bhi) hat-ta hai,
// phir sirf ^\d+(\.\d{1,2})?$ — '1e3' exponent aur '0.004'
// sub-paisa reject, 0 bhi reject, taake jhoota success toast
// kabhi na aaye. Cents BigInt se gintay hain, float rounding nahi.
export function parseRecoveryInstallAmount(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) {
    return { ok: false };
  }
  let text = String(value).normalize('NFKC').trim()
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) & 0xF))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
  if (text.includes(',')) {
    const [intPart, ...rest] = text.split('.');
    if (rest.length > 1 || rest[0]?.includes(',') || !/^\d+(,\d+)+$/.test(intPart)) {
      return { ok: false };
    }
    text = text.replace(/,/g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false };
  const [rupees, paisa = ''] = text.split('.');
  const centsBig = BigInt(rupees) * 100n + BigInt(paisa.padEnd(2, '0'));
  if (centsBig <= 0n || centsBig > BigInt(Number.MAX_SAFE_INTEGER)) return { ok: false };
  const cents = Number(centsBig);
  return { ok: true, cents, amount: cents / 100 };
}

// Batch20 Due: search match, extracted pure (row + customer +
// filter) so parity with Quick Collect is testable without the
// DOM. Fields now include the customer's own area / mohalla /
// zone / address (QC searched them, Due only had the scorer's
// single area label), phonetic name matching rides the QC
// 4-character guard (a shorter fragment is a prefix being typed,
// never a fuzzy guess), a mixed name+digits query is an AND of
// the text part (fields or fuzzy) and every digit part, and the
// legacy customerPhone alias is a searchable phone field.
export function recoveryRowMatches(row, customer, filter = {}) {
  if (!row || typeof row !== 'object') return false;
  const recoveryFilter = { query: '', mohalla: 'all', priority: 'all', ...(filter ?? {}) };
  const priority = recoveryFilter.priority ?? 'all';
  // recoveryPriorityMatches ka wohi qanoon (banner helper), yahan inline.
  if (!recoveryFilter.ignorePriority && priority === 'waada' && !recoveryWaadaDue(row)) return false;
  if (!recoveryFilter.ignorePriority && recoveryFilter.priority==='charges'&&!(row.chargesCents>0)) return false;
  if (!recoveryFilter.ignorePriority && priority==='installation'&&!(row.installationPendingCents>0)) return false;
  if (!recoveryFilter.ignorePriority && priority !== 'all' && priority !== 'waada' && priority !== 'charges' && priority !== 'installation' && row.group !== priority) return false;
  // Batch19 DUE4: one match helper — k:unassigned matches the
  // rows the option was built from (canonicalMohalla null).
  if (!recoveryMohallaMatches(row.area,recoveryFilter.mohalla)) return false;
  let query = String(recoveryFilter.query ?? '').trim().toLowerCase();
  if (!query) return true;
  // Batch23 Due: the search word "installation" (or انسٹالیشن /
  // install) names the installation-baqaya rows — it matched
  // nothing before, so install-only customers were unfindable by
  // the very word on their card. The token is an AND condition:
  // "ali installation" is Ali AND installation pending; the word
  // alone lists every installation-pending row.
  // Batch26 Due: waada/charges/baqaya/arrears (Urdu shaklon
  // samait) bhi yehi AND-token hain. Shart sach ho to baqi query
  // aagay chalti hai; shart jhooti ho to poori asal query naam/
  // area match ke liye barqarar rehti hai — jis customer ke naam
  // mein hi woh lafz ho woh ghayab nahi hota.
  const cardSplit = recoveryQueryWithoutCardWords(query);
  if (cardSplit.conditions.length
    && cardSplit.conditions.every(condition => recoveryCardWordMatches(row, condition))) {
    query = cardSplit.query;
    if (!query) return true;
  }
  // Batch24 Due: exact-ID qanoon, shared canonical parser se —
  // receipt shaklein ('#102.', 'ID 102', 'ID:102', 'No.102',
  // '102.0', fullwidth) aur stored shaklein ('102.0', '#0102')
  // ek hi customer. '#' se shuru ya label wali query SIRF exact
  // ID hai: '#102' par phone mein 102 wala #777 ab nahi aata,
  // '#102a' kisi se match nahi hota. Baghair '#' ke bare digits
  // ('102') ka purana partial qanoon barqarar hai — customer
  // number ka hissa aur phone substring dono chaltay hain.
  const exactId = parseCanonicalCustomerNumber(query);
  const storedId = parseCanonicalCustomerNumber(row?.customerNumber);
  const foldedIdQuery = query.normalize('NFKC')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) & 0xF));
  const isBareDigits = /^\d+$/.test(foldedIdQuery);
  const hashOrLabelShape = /^(?:#|(?:customer\s*(?:id|number)|connection\s*id|id|no\.?|number)(?=$|[\s:#.\d]))/
    .test(foldedIdQuery);
  if (hashOrLabelShape || (exactId !== null && !isBareDigits)) {
    return exactId !== null && storedId === exactId;
  }
  if (exactId !== null && storedId === exactId) return true;
  if (isBareDigits) {
    const partialTarget = storedId ?? String(row?.customerNumber ?? '').normalize('NFKC').toLowerCase();
    if (partialTarget.includes(foldedIdQuery)) return true;
  }
  // Batch4 Due: Urdu-script name + multi-word free text through
  // the shared Customers matcher, same as Quick Collect.
  // Batch20 Due: customer.area/mohalla/zone/address join the
  // fields, so "ali bani" / a zone / a street word find the row
  // exactly as they do in Quick Collect.
  const aliasFields = [customer?.fatherOrReferenceName, customer?.landlordOrGuarantorName,
    ...(Array.isArray(customer?.searchAliases) ? customer.searchAliases : [])];
  const textFields = [row?.name, customer?.name, customer?.nameUrdu, row?.area, row?.package,
    customer?.area, customer?.mohalla, customer?.zone, customer?.address, ...aliasFields];
  const fuzzyCustomer = customer && typeof customer === 'object'
    ? { ...customer, name: customer.name ?? row?.name }
    : { name: row?.name };
  const textMatch = (text) => searchFieldsMatchQuery(textFields, text)
    || (String(text).replace(/\s/g, '').length >= 4 && fuzzyCustomerNameMatches(fuzzyCustomer, text));
  if (textMatch(query)) return true;
  // Batch5 Due: phone match only for a phone-like query — "abc123"
  // is a name being typed, not a phone search. Urdu/fullwidth
  // digits already folded into foldedIdQuery above (Batch24).
  const foldedQuery = foldedIdQuery;
  const digits = foldedQuery.replace(/\D/g, '');
  // Batch 9 Due phone parity with Quick Collect: +92/0092 forms
  // match the stored local number, alternate/landlord numbers are
  // searchable, and a mixed name+digits query is an AND.
  // Batch20 Due: the legacy customerPhone alias joins phoneFields
  // (Customers mobile search already read it).
  const phoneFields=[row?.phone,customer?.phone,customer?.customerPhone,customer?.whatsappPhone,customer?.alternatePhone,customer?.landlordPhone];
  if (digits.length>=3&&/^[+#()\d\s-]+$/.test(foldedQuery)) {
    if (phoneFields.some(value => phoneDigitsMatch(value,digits))) return true;
  }
  const words = foldedQuery.split(/\s+/).filter(Boolean);
  const nameWords = words.filter(word => !/^[+#()\d-]+$/.test(word));
  const digitWords = words.filter(word => /^[+#()\d-]+$/.test(word) && word.replace(/\D/g, '').length >= 3);
  if (nameWords.length && digitWords.length) {
    return textMatch(nameWords.join(' '))
      && digitWords.every(word => phoneFields.some(value => phoneDigitsMatch(value, word.replace(/\D/g, ''))));
  }
  return false;
}

// Batch20 Due: row ordering, extracted pure. Name sort reads the
// DISPLAY name (Urdu mode: displayCustomerName, compared with
// the Urdu locale) instead of the Roman scorer name the card no
// longer shows; every sort ends in a customerNumber tie-break so
// equal rows never shuffle between renders; the exact-#ID lift
// stays first whatever the sort. Callers still sort inside each
// group only — group order is never reordered across groups.
export function compareRecoveryRows(a, b, options = {}) {
  // Batch24 Due: lift bhi shared canonical parser se — receipt
  // shaklein ('ID:102', '#102.', '102.0') aur stored shaklein
  // ('102.0', '#0102') exact row ko group mein sab se pehle
  // rakhti hain, har sort mein.
  const exactIdQuery = recoveryExactIdForQuery(options?.query ?? '');
  if (exactIdQuery !== null) {
    const lift = (isExactRecoveryIdRow(b, exactIdQuery) ? 1 : 0)
      - (isExactRecoveryIdRow(a, exactIdQuery) ? 1 : 0);
    if (lift) return lift;
  }
  const numberTie = () => {
    const ac = parseCanonicalCustomerNumber(a?.customerNumber);
    const bc = parseCanonicalCustomerNumber(b?.customerNumber);
    if (ac !== null && bc !== null && ac !== bc) {
      return (ac.length - bc.length) || ac.localeCompare(bc);
    }
    const an = Number(a?.customerNumber), bn = Number(b?.customerNumber);
    if (Number.isFinite(an) && Number.isFinite(bn) && an !== bn) return an - bn;
    return String(a?.customerNumber ?? '').localeCompare(String(b?.customerNumber ?? ''), 'en', { numeric: true });
  };
  const sort = options?.sort ?? 'priority';
  let primary = 0;
  if (sort === 'due-desc') primary = (b?.outstandingCents ?? 0) - (a?.outstandingCents ?? 0);
  else if (sort === 'due-asc') primary = (a?.outstandingCents ?? 0) - (b?.outstandingCents ?? 0);
  else if (sort === 'days') primary = recoveryRowDays(b)-recoveryRowDays(a);
  else if (sort === 'name') {
    const lang = options?.lang ?? currentAppLanguage();
    const customerOf = (row) => {
      const map = options?.customerById;
      const found = map && typeof map.get === 'function' ? map.get(row?.customerId) : map?.[row?.customerId];
      return found ?? { name: row?.name, nameUrdu: row?.nameUrdu };
    };
    primary = displayCustomerName(customerOf(a), lang)
      .localeCompare(displayCustomerName(customerOf(b), lang), lang === 'ur' ? 'ur' : 'en');
  } else {
    // Priority (default): the scorer's own order — score, then
    // outstanding — with the number tie-break below.
    primary = ((b?.priorityScore ?? 0) - (a?.priorityScore ?? 0))
      || ((b?.outstandingCents ?? 0) - (a?.outstandingCents ?? 0));
  }
  return primary || numberTie();
}
export function sortRecoveryRows(rows, options = {}) {
  return [...(Array.isArray(rows) ? rows : [])].sort((a, b) => compareRecoveryRows(a, b, options));
}

// Batch24 Due: render-cap budget mein exact row ki jagah pehle
// reserve — pehle lift sirf group ke andar tha aur cap budget
// High→Medium→Low kharch hota tha, is liye Low exact customer
// 100 High phone-match ke peeche chhup jata tha aur Show More
// ke baad hi aata tha. Ab ghair-exact rows ko limit minus
// exact-count jagah milti hai (duplicate number par utni hi
// jagah reserve), exact row har haal render hoti hai — exact
// count limit se zyada ho tab bhi — aur renderedCount asal
// render shuda tadaad hai, taake showing hisaab sach rahe.
export function selectRecoveryGroupRows(groupRows, recoveryFilter = {}) {
  const limit = Number.isFinite(recoveryFilter?.limit)
    ? Math.max(0, Math.floor(recoveryFilter.limit)) : 100;
  const exactId = recoveryExactIdForQuery(recoveryFilter?.query ?? '');
  const groups = (Array.isArray(groupRows) ? groupRows : [])
    .map(rows => (Array.isArray(rows) ? rows : []));
  const exactCount = groups.flat()
    .filter(row => isExactRecoveryIdRow(row, exactId)).length;
  let nonExactBudget = Math.max(0, limit - exactCount);
  const visibleByGroup = groups.map(visibleAll => {
    const groupExactCount = visibleAll
      .filter(row => isExactRecoveryIdRow(row, exactId)).length;
    // Batch8 Due speed barqarar: budget khatam aur group mein
    // exact bhi nahi, to sort bhi nahi. Sort har group ke andar
    // hi hota hai — group order kabhi nahi badalta (Batch20).
    if (!visibleAll.length || (nonExactBudget <= 0 && groupExactCount === 0)) return [];
    const visible = [];
    for (const row of sortRecoveryRows(visibleAll,{sort:recoveryFilter.sort,query:recoveryFilter.query,lang:recoveryFilter.lang,customerById:recoveryFilter.customerById})) {
      if (isExactRecoveryIdRow(row, exactId)) visible.push(row);
      else if (nonExactBudget > 0) { visible.push(row); nonExactBudget -= 1; }
    }
    return visible;
  });
  return {
    visibleByGroup,
    renderedCount: visibleByGroup.flat().length,
    exactCount
  };
}

export function setupOwnerCenter({getState, formatAmount, monthName, monthsForHistory, openCustomer, switchView, renderMonthlyReport, renderAnalytics, renderInventory, renderInstallations, renderExpenses, renderLoans, puchoData, openCollect, openWaadaDialog, onSaveState, onToast}) {
  let lastQuery = '';
  const months = () => monthsForHistory();
  const setText = (selector, value) => { const node=$(selector); if (node) node.textContent=String(value ?? ''); };
  const ensureMonthOptions = (selector, preferred, short = false) => {
    const node=$(selector); if (!node) return;
    const before=node.value;
    node.innerHTML=months().map(month=>`<option value="${month}">${escapeHtml(short ? shortMonthLabel(month) : monthName(month))}</option>`).join('');
    node.value=months().includes(before)?before:(months().includes(preferred)?preferred:months()[0]);
  };
  // Percent-change kind per compare metric key: money figures show PKR,
  // the collection rate shows points, everything else shows counts.
  const MONEY_COMPARE_KEYS = ['billedAmount', 'collection', 'outstanding', 'expenses', 'cashProfit'];
  const compareKind = key => key === 'collectionRate' ? 'rate' : MONEY_COMPARE_KEYS.includes(key) ? 'money' : 'count';
  // Reports → Compare polish: delta polarity per compare metric key.
  // 'good' means a rise is good (collections up), 'bad' means a rise is
  // bad (expenses up); zero change and unavailable deltas stay neutral
  // (plain). compareKind above is formatting-only and carries no polarity.
  const GOOD_UP_COMPARE_KEYS = ['billedAmount', 'collection', 'cashProfit', 'collectionRate', 'activeCustomers', 'newCustomers', 'newConnections', 'billCount', 'pricedBillCount'];
  const BAD_UP_COMPARE_KEYS = ['outstanding', 'expenses', 'unpricedBillCount', 'archivedCustomers', 'disconnectedCustomers'];
  const comparePolarity = key => GOOD_UP_COMPARE_KEYS.includes(key) ? 'good' : BAD_UP_COMPARE_KEYS.includes(key) ? 'bad' : 'neutral';
  function renderCommand(query=lastQuery) {
    const output=$('#ownerCommandAnswer'); if(!output)return;
    output.replaceChildren();
    if(!String(query??'').trim()) return;
    // Owner 5-part fix: the unified card answers the twelve fixed
    // Pucho catalogue questions through the same input. A question
    // that is one of the catalogue titles, word for word (the chips
    // fill the input with exactly that title), goes straight to the
    // Pucho engine; any other question is tried on the owner-command
    // engine first, and only when that engine cannot match it
    // (intent 'help') does the Pucho engine get a turn — so a
    // month-specific question such as 'October collection?' keeps
    // the owner engine's answer instead of the Pucho 'this month'
    // answer. Neither engine is a second implementation: both are
    // the existing ask/answer engines, one input, one answer area.
    const trimmed=String(query).trim();
    if(typeof puchoData==='function'&&PUCHO_QUESTIONS.some(entry=>entry.title===trimmed)) {
      try { output.innerHTML=puchoHtml(answerPucho(query,puchoData())); return; }
      catch(error) { output.textContent=error.message; return; }
    }
    let answer;
    try { answer=answerOwnerCommand(getState(),query,new Date()); }
    catch(error) { output.textContent=error.message; return; }
    if(answer?.intent==='help'&&typeof puchoData==='function'&&matchPuchoQuestions(query).length) {
      try { output.innerHTML=puchoHtml(answerPucho(query,puchoData())); return; }
      catch(error) { output.textContent=error.message; return; }
    }
    const summary=document.createElement('p');
    const rows=Array.isArray(answer.rows)?answer.rows:[];
    const monthLabel=answer.month?monthName(answer.month):'';
    const periodLabel=answer.month?monthLabel:(answer.label?answer.label:(answer.from&&answer.to?`${answer.from} to ${answer.to}`:''));
    switch(answer.intent) {
      case 'monthly-collection': summary.textContent=`${monthLabel} Collection: ${rows.length||answer.receiptCount?formatAmount(answer.collection):'No recorded receipts'} · ${answer.receiptCount} receipt(s).`; break;
      case 'daily-collection': summary.textContent=`${answer.label??'Today'}’s collection (${answer.date}): ${answer.receiptCount?formatAmount(answer.collection):'No recorded receipts'}.`; break;
      case 'daily-summary': summary.textContent=`${answer.label??'Today'} (${answer.date}): collection ${answer.receiptCount?formatAmount(answer.collection):'no recorded receipts'}; expenses ${answer.expenseCount?formatAmount(answer.expenses):'no recorded entries'}; net cash ${formatAmount(answer.collection-answer.expenses)}.`; break;
      case 'daily-expenses': summary.textContent=`${answer.label??'Today'}’s recorded expenses: ${answer.expenseCount?formatAmount(answer.expenses):'No expense entries'} (${answer.date}).`; break;
      case 'period-collection': summary.textContent=`${periodLabel} collection: ${answer.receiptCount?formatAmount(answer.collection):'No recorded receipts'} · ${answer.receiptCount} receipt(s).`; break;
      case 'period-expenses': summary.textContent=`${periodLabel} recorded expenses: ${answer.expenseCount?formatAmount(answer.expenses):'No expense entries'}.`; break;
      case 'period-summary': summary.textContent=`${periodLabel}: collection ${answer.receiptCount?formatAmount(answer.collection):'no recorded receipts'}; expenses ${answer.expenseCount?formatAmount(answer.expenses):'no recorded entries'}; net cash ${formatAmount(answer.net??answer.collection-answer.expenses)}.`; break;
      case 'new-customers': summary.textContent=answer.count?`${answer.count} new customer(s) added · ${periodLabel}. Connection date is used when saved, otherwise the profile added-on date.`:`No new customers were added · ${periodLabel}.`; break;
      case 'paid-list': summary.textContent=answer.count?`${answer.count} payment(s) received · ${periodLabel}; total ${formatAmount(answer.total)}.`:`No payments were recorded · ${periodLabel}.`; break;
      case 'method-collection': summary.textContent=answer.focusMethod?`${answer.focusMethod}: ${formatAmount(answer.focusAmount)} of ${formatAmount(answer.total)} collected · ${periodLabel}.`:`Collection by payment method · ${periodLabel}; total ${formatAmount(answer.total)}.`; break;
      case 'area-collection': summary.textContent=answer.areaFilter?`${answer.areaFilter} collection · ${periodLabel}: ${formatAmount(answer.total)}.`:`Collection by area · ${periodLabel}; total ${formatAmount(answer.total)}.`; break;
      case 'month-comparison': { const focusRow=rows.find(row=>row.key===answer.focus); const focusLabel=focusRow?focusRow.label:'Collection'; summary.textContent=focusRow?`${focusLabel} · ${monthName(answer.monthA)} → ${monthName(answer.monthB)}: ${formatAmount(focusRow.from)} → ${formatAmount(focusRow.to)} (${describePercentChange({...focusRow, absoluteChange:focusRow.change}, compareKind(focusRow.key))}) — ${answer.direction==='same'?'no change':answer.direction==='up'?'increased':'decreased'}.`:`No saved comparison is available for ${monthName(answer.monthA)} and ${monthName(answer.monthB)}.`; break; }
      case 'expense-breakdown': summary.textContent=rows.length?`Recorded expenses by category · ${periodLabel}; total ${formatAmount(answer.total)}. Biggest: ${rows[0].category} · ${formatAmount(rows[0].amount)}.`:`No expense entries are recorded · ${periodLabel}.`; break;
      case 'top-defaulters': summary.textContent=rows.length?`Highest saved outstanding balances (top ${answer.limit}); largest is ${rows[0].name} · ${formatAmount(rows[0].outstanding)}.`:`No saved outstanding balances are recorded.`; break;
      case 'customer-candidates': summary.textContent=`More than one saved customer matches that name. Balance details for each · ${monthLabel}:`; break;
      case 'customer-detail': summary.textContent=`${answer.name} — total saved outstanding ${formatAmount(answer.totalOutstanding)}; total paid so far ${formatAmount(answer.totalPaid)} across ${answer.totalPayments} receipt(s).`; break;
      case 'package-customers': summary.textContent=answer.distribution?`${answer.count} customer(s) across ${rows.length} recorded package(s); total saved outstanding ${formatAmount(answer.duesTotal)}.`:`${answer.count} customer(s) on ${answer.package}; saved outstanding on this package ${formatAmount(answer.duesTotal)}.`; break;
      case 'overdue-aging': summary.textContent=answer.minDays!==undefined&&answer.minDays!==null?`${rows.length} customer(s) have dues more than ${answer.minDays} days overdue.`:`Saved overdue dues grouped by age; total ${formatAmount(answer.total)}.`; break;
      case 'counts-overview': summary.textContent=`Saved customers: ${answer.total} total · ${answer.active} active · ${answer.offline} offline · ${answer.notSet} status not set · ${answer.archived} archived. ${answer.withDues} customer(s) have dues (${formatAmount(answer.duesTotal)} outstanding); ${answer.billedThisMonth} customer(s) billed in ${monthLabel}.`; break;
      case 'total-outstanding': summary.textContent=`Total saved outstanding: ${formatAmount(answer.total)} across ${answer.customers} customer(s).`; break;
      case 'monthly-expenses': summary.textContent=`${monthLabel} recorded expenses: ${answer.expenseCount?formatAmount(answer.expenses):'No expense entries'}.`; break;
      case 'monthly-profit': summary.textContent=`${monthLabel} cash profit: ${formatAmount(answer.profit)} · ${formatAmount(answer.collection)} actual receipts − ${formatAmount(answer.expenses)} recorded expenses.`; break;
      case 'customer-balance': summary.textContent=`Saved bill and balance details for ${rows.length} matching customer(s) · ${monthLabel}.`; break;
      case 'pending-list': summary.textContent=rows.length?`${rows.length} customer(s) have saved unpaid balances for ${monthLabel}; total ${formatAmount(answer.pendingTotal)}.`:`No priced unpaid bill balances are recorded for ${monthLabel}.`; break;
      case 'threshold-outstanding': summary.textContent=rows.length?`${rows.length} customer(s) have outstanding balances above ${formatAmount(answer.threshold)}.`:`No saved outstanding balance is above ${formatAmount(answer.threshold)}.`; break;
      case 'area-pending': summary.textContent=rows.length?`Pending-balance roll-up for ${monthLabel}, using saved area/mohalla or zone values.`:`No saved pending bills or area values are available for ${monthLabel}.`; break;
      default: summary.textContent=answer.message||'No matching local command. Try a collection, bill, outstanding, pending, expense or profit question.';
    }
    output.append(summary);
    if(rows.length) {
      const list=document.createElement('ul'); list.className='owner-answer-list';
      for(const row of rows.slice(0,30)) {
        const item=document.createElement('li');
        if(answer.intent==='customer-balance'||answer.intent==='customer-candidates') item.textContent=`${row.name} — ${row.package}; bill ${row.bill===null?'Not set':formatAmount(row.bill)}; paid ${formatAmount(row.paid)}; remaining ${formatAmount(row.remaining)}; total saved outstanding ${formatAmount(row.totalOutstanding)}; unapplied credit ${formatAmount(row.creditApplied)}.`;
        else if(answer.intent==='pending-list') item.textContent=`${row.name} — ${row.package}; remaining ${formatAmount(row.remaining)}${row.dueDate?`; due ${row.dueDate}`:''}.`;
        else if(answer.intent==='area-pending') item.textContent=`${row.area} — ${row.customers} customer(s), ${formatAmount(row.outstanding)} outstanding.`;
        else if(answer.intent==='new-customers') item.textContent=`${row.name} — ${row.package} · ${row.area} · added ${row.date}.`;
        else if(answer.intent==='paid-list') item.textContent=`${row.name} — ${formatAmount(row.amount)} · ${row.method} · ${row.date}.`;
        else if(answer.intent==='method-collection') item.textContent=`${row.method} — ${formatAmount(row.amount)} · ${row.count} receipt(s).`;
        else if(answer.intent==='area-collection') item.textContent=`${row.area} — ${formatAmount(row.amount)} collected · ${row.customers} customer(s) · ${row.receipts} receipt(s).`;
        else if(answer.intent==='month-comparison') item.textContent=`${row.label}: ${formatAmount(row.from)} → ${formatAmount(row.to)} (${describePercentChange({...row, absoluteChange:row.change}, compareKind(row.key))}).`;
        else if(answer.intent==='expense-breakdown') item.textContent=`${row.category} — ${formatAmount(row.amount)} · ${row.count} entr${row.count===1?'y':'ies'}.`;
        else if(answer.intent==='top-defaulters'||answer.intent==='threshold-outstanding') item.textContent=`${row.name} — ${row.package}; outstanding ${formatAmount(row.outstanding)}${row.bills?` · ${row.bills} open bill(s)`:''}${row.oldestDueDate?` · oldest due ${row.oldestDueDate}`:''}.`;
        else if(answer.intent==='package-customers') item.textContent=answer.distribution?`${row.package} — ${row.customers} customer(s) · ${formatAmount(row.duesTotal)} outstanding.`:`${row.name} — ${formatAmount(row.outstanding)} outstanding.`;
        else if(answer.intent==='overdue-aging') item.textContent=answer.minDays!==undefined&&answer.minDays!==null?`${row.name} — ${row.package}; outstanding ${formatAmount(row.outstanding)} · ${row.overdueDays} day(s) overdue (oldest due ${row.oldestDueDate}).`:`${row.label} — ${formatAmount(row.amount)} · ${row.bills} bill(s) · ${row.customers} customer(s).`;
        else item.textContent=`${row.name} — ${row.package}; outstanding ${formatAmount(row.outstanding)}.`;
        list.append(item);
      }
      output.append(list);
      if(rows.length>30){const more=document.createElement('p');more.textContent=`Showing first 30 of ${rows.length} local matches.`;output.append(more);}
    }
    if(answer.intent==='customer-detail'){
      const facts=document.createElement('ul'); facts.className='owner-answer-list';
      const fact=text=>{const item=document.createElement('li');item.textContent=text;facts.append(item);};
      fact(`${answer.name} · ${answer.package} · ${answer.area}${answer.since?` · customer since ${answer.since}`:' · start date not recorded'}.`);
      if(answer.currentBill) fact(`${monthName(answer.currentBill.month)} bill: ${formatAmount(answer.currentBill.dueAmount)} · balance due ${formatAmount(answer.currentBill.balanceDue)} · ${answer.currentBill.status}${answer.currentBill.dueDate?` · due ${answer.currentBill.dueDate}`:''}.`);
      else fact(`No bill is recorded for ${monthLabel||'the current month'}.`);
      fact(answer.lastPayment?`Last payment: ${formatAmount(answer.lastPayment.amount)} on ${answer.lastPayment.date} · ${answer.lastPayment.method}.`:'No payment has been recorded for this customer yet.');
      fact(answer.healthScore===null||answer.healthScore===undefined?`Payment health: ${answer.healthCategory??'Insufficient history'}.`:`Payment health: ${answer.healthScore}/100 · ${answer.healthCategory}.`);
      output.append(facts);
    }
    if(answer.basis){const note=document.createElement('p');note.className='owner-command-note';note.textContent=answer.basis;output.append(note);}
    if(Array.isArray(answer.suggestions)&&answer.suggestions.length){
      const wrap=document.createElement('div'); wrap.className='owner-suggestion-chips';
      for(const suggestion of answer.suggestions){
        const chip=document.createElement('button'); chip.type='button'; chip.className='secondary-button owner-suggestion-chip'; chip.textContent=suggestion;
        chip.addEventListener('click',()=>{const input=$('#ownerCommandInput'); if(input)input.value=suggestion; lastQuery=suggestion; renderCommand(suggestion);});
        wrap.append(chip);
      }
      output.append(wrap);
    }
  }
  function renderClosings() {
    const host=$('#savedMonthlyClosings'); if(!host)return;
    const snapshots=[...(getState().monthlyClosings??[])].sort((a,b)=>b.month.localeCompare(a.month));
    if(!snapshots.length){host.innerHTML='<p class="empty-state">No month has closed in this local ledger yet. The previous month is saved once when the app opens in the next Pakistan calendar month.</p>';return;}
    // Reports Closing polish: one footnote <p> per card — the status
    // sentence plus, when a previous month exists, the comparison
    // sentence. The comparison figures survive even when zero (dropping
    // them would be silent data loss).
    const closingFootnote=(row)=>{
      const previous=row.previousMonthComparison;
      const status=`Manual status captured when saved: Active ${row.activeCustomerCount} · Offline ${row.offlineCustomerCount} · Not set ${row.notSetCustomerCount} · Archived ${row.archivedCustomerCount}. Not historical monitoring.`;
      const compared=previous?` Compared with ${escapeHtml(monthName(previous.month))}${previous.source==='saved-snapshot'?' saved close':' local ledger'}: billing ${escapeHtml(formatAmount(previous.billedAmount))} · collection ${escapeHtml(formatAmount(previous.collection))} · pending ${escapeHtml(formatAmount(previous.pending))} · expenses ${escapeHtml(formatAmount(previous.expenses))} · cash profit ${escapeHtml(formatAmount(previous.profit))}.`:'';
      return `<p class="closing-status-note">${status}${compared}</p>`;
    };
    const closingCard=(row)=>{
      return `<div class="closing-card-head"><h4>${escapeHtml(monthName(row.month))}</h4><span>Saved ${escapeHtml(formatSavedAt(row.savedAt))}</span></div><div class="closing-metrics"><div><span>Total customers</span><strong>${row.totalCustomers}</strong></div><div><span>Total bills</span><strong>${row.billCount} <small>(${row.pricedBillCount} priced)</small></strong></div><div><span>Total billing</span><strong>${escapeHtml(formatAmount(row.billedAmount))}</strong></div><div><span>Collection</span><strong>${escapeHtml(formatAmount(row.collection))}</strong></div><div><span>Pending</span><strong>${escapeHtml(formatAmount(row.pending))}</strong></div><div><span>Expenses</span><strong>${escapeHtml(formatAmount(row.expenses))}</strong></div><div><span>Cash profit</span><strong>${escapeHtml(formatAmount(row.profit))}</strong></div></div>${closingFootnote(row)}`;
    };
    host.innerHTML=snapshots.map((row,index)=>{
      if(index===0)return `<article class="saved-closing-card">${closingCard(row)}</article>`;
      // Older months collapse by default: the summary is the compact
      // row (month · profit); expanding reveals the full card. The ▾
      // stays in the summary text when open — the repo's <details>
      // patterns have no text-swap mechanism.
      return `<details class="saved-closing-card saved-closing-collapsed"><summary class="closing-collapse-summary">${escapeHtml(monthName(row.month))} · Profit ${escapeHtml(formatAmount(row.profit))} ▾</summary>${closingCard(row)}</details>`;
    }).join('');
  }
  const compareLabels={billCount:'Total bills',pricedBillCount:'Priced bills',unpricedBillCount:'Unpriced bills',billedAmount:'Total billing',collection:'Collection',outstanding:'Pending / outstanding',expenses:'Expenses',cashProfit:'Cash profit',activeCustomers:'Active customers',newCustomers:'New customer profiles',newConnections:'New connections',archivedCustomers:'Archived customers',disconnectedCustomers:'Disconnected customers',collectionRate:'Collection rate'};
  function renderComparison() {
    const monthsList=months();
    ensureMonthOptions('#compareMonthA',monthsList[1]??monthsList[0],true); ensureMonthOptions('#compareMonthB',monthsList[0],true);
    const a=$('#compareMonthA')?.value,b=$('#compareMonthB')?.value,metrics=$('#monthComparisonMetrics'),chart=$('#monthComparisonChart'),packages=$('#monthPackageComparison');
    if(!a||!b||!metrics||!chart||!packages)return;
    try {
      const comparison=buildMonthToMonthComparison(getState(),a,b,new Date());
      const monthBasis=facts=>facts.source==='saved-snapshot'?`${monthName(facts.month)} figures are the saved month-close (saved ${facts.snapshotSavedAt} PKT) — they match the Saved Closings card exactly.`:`${monthName(facts.month)} figures are from the live ledger (no saved close for that month; later edits can move them).`;
      setText('#monthComparisonBasis',`${monthBasis(comparison.monthA)} ${monthBasis(comparison.monthB)} ${comparison.basis.collection} ${comparison.basis.billedAmount} ${comparison.basis.profit} Manual service state: ${comparison.monthA.activeCustomerSource} / ${comparison.monthB.activeCustomerSource}`);
      const keys=Object.keys(compareLabels);
      metrics.innerHTML=keys.map(key=>{
        const change=comparison.changes[key];
        // Reports → Compare polish: a metric with no saved figure for
        // EITHER month hides entirely; a partially-available card (one
        // month has data) stays with its 'Not saved for both months'
        // footer below.
        if(change.from===null&&change.to===null)return '';
        const renderValue=value=>value===null||value===undefined?'Not available':key==='collectionRate'?`${value}%`:['billCount','pricedBillCount','unpricedBillCount','activeCustomers','newCustomers','newConnections','archivedCustomers','disconnectedCustomers'].includes(key)?String(value):formatAmount(value);
        const delta=describePercentChange(change,compareKind(key));
        // Delta polarity: emerald on a good-direction move, rose on a
        // bad-direction one; zero change and unavailable deltas stay
        // neutral (plain). The 'New (+…)' case has from=0, to>0, so its
        // absoluteChange is positive and colours by direction.
        const deltaClass=change.absoluteChange===null||change.absoluteChange===0?'':(change.absoluteChange>0)===(comparePolarity(key)==='good')?'comparison-delta--good':'comparison-delta--bad';
        return `<article class="comparison-metric"><span>${compareLabels[key]}</span><strong>${escapeHtml(renderValue(change.from))} <small>→</small> ${escapeHtml(renderValue(change.to))}</strong><small${deltaClass?` class="${deltaClass}"`:''}>${change.absoluteChange===null?'Not saved for both months':escapeHtml(delta)}</small></article>`;
      }).join('');
      const chartKeys=['billedAmount','collection','outstanding','expenses','cashProfit'];
      const max=Math.max(1,...chartKeys.flatMap(key=>[comparison.monthA[key]??0,comparison.monthB[key]??0]));
      chart.innerHTML=chartKeys.map(key=>{const first=comparison.monthA[key]??0,second=comparison.monthB[key]??0;return `<div class="comparison-bar-row"><span>${compareLabels[key]}</span><div class="comparison-bar-pair"><div><small>${escapeHtml(shortBarMonthLabel(a))}</small><span class="comparison-bar comparison-bar-a" style="width:${Math.max(0,Math.min(100,Math.abs(first)/max*100))}%"></span><strong>${escapeHtml(formatAmount(first))}</strong></div><div><small>${escapeHtml(shortBarMonthLabel(b))}</small><span class="comparison-bar comparison-bar-b" style="width:${Math.max(0,Math.min(100,Math.abs(second)/max*100))}%"></span><strong>${escapeHtml(formatAmount(second))}</strong></div></div></div>`;}).join('');
      packages.innerHTML=comparison.packageChanges.length?comparison.packageChanges.map(row=>`<li><span>${escapeHtml(row.name)}</span><strong>${row.from} → ${row.to}</strong><small>${row.change>0?'+':''}${row.change} customers · ${escapeHtml(describePercentChange({...row, absoluteChange:row.change},'count'))}</small></li>`).join(''):'<li>No saved package distribution for these months.</li>';
    } catch(error) { metrics.innerHTML=`<p class="empty-state">${escapeHtml(error.message)}</p>`;chart.replaceChildren();packages.replaceChildren(); }
    setText('#performanceExplanation','Select a measure and choose “Explain this change” to see its recorded contributors.');
  }
  function renderBusinessHealthScore() {
    const host=$('#businessHealthScore');if(!host)return;
    const result=buildBusinessHealthScore(getState(),new Date()),period=`${monthName(result.window.startMonth)}–${monthName(result.window.endMonth)}`;
    const factorValue=factor=>factor.value===null?'Not available':`${factor.value.toFixed(1)}%`;
    const factorCard=factor=>`<article class="business-health-factor business-health-${factor.polarity}"><div class="business-health-factor-head"><h4>${escapeHtml(factor.label)}</h4><span class="business-health-status">${factor.polarity==='positive'?'Positive':factor.polarity==='negative'?'Needs attention':'Neutral'}</span></div><strong class="business-health-value">${escapeHtml(factorValue(factor))}</strong><p>Score quality ${factor.quality.toFixed(1)}/100 · contributes ${factor.contribution.toFixed(1)} of ${factor.effectiveWeight.toFixed(1)} available-weight points (original weight ${factor.weight}%).</p><details><summary>Metric basis and scoring</summary><p>${escapeHtml(factor.basis)}</p></details></article>`;
    const unavailableCard=factor=>`<article class="business-health-factor business-health-unavailable"><div class="business-health-factor-head"><h4>${escapeHtml(factor.label)}</h4><span class="business-health-status">Not available</span></div><p>${escapeHtml(factor.unavailableReason)}</p>${factor.actionRoute?`<div class="business-health-action-row"><a class="secondary-button btn-sm business-health-action-btn" href="${escapeHtml(factor.actionRoute)}">${escapeHtml(factor.actionLabel||'Go to screen')}</a></div>`:''}<details><summary>Metric basis and scoring</summary>${factor.nextStep?`<p class="business-health-next-step">${escapeHtml(factor.nextStep)}</p>`:''}<p>${escapeHtml(factor.basis)}</p></details></article>`;
    const group=(polarity,label)=>{const rows=result.factors.filter(factor=>factor.polarity===polarity);if(!rows.length)return '';return `<section class="business-health-group" aria-label="${label}"><h4>${label}</h4><div class="business-health-factor-grid">${rows.map(factorCard).join('')}</div></section>`;};
    const scoreMarkup=result.score===null?'<strong class="business-health-score-value">Not available</strong>':'<strong class="business-health-score-value">'+Math.round(result.score)+'<span>/100</span></strong>';
    const availability=result.availableFactorCount?`${result.availableFactorCount} of ${result.totalFactorCount} factors available · ${result.availableWeight}% of original weights retained${result.renormalized?' and renormalized to 100%':''}. Contributions shown above sum to the displayed score.`:`0 of ${result.totalFactorCount} factors available; no score is calculated.`;
    const coverage=result.coverage??{totalProfiles:0,datedProfiles:0,undatedProfiles:0,datedSubsetUsed:false,pricedBillCount:0,receiptCount:0,expenseCount:0};
    const coverageText=`Window data: ${coverage.pricedBillCount} priced bill(s) · ${coverage.receiptCount} receipt(s) · ${coverage.expenseCount} expense(s) · ${coverage.datedProfiles} of ${coverage.totalProfiles} profile(s) with a saved added-on date${coverage.undatedProfiles?` · ${coverage.undatedProfiles} without one (excluded from dated growth/churn, not counted as zero)`:''}${coverage.datedSubsetUsed?' · growth/churn use the dated subset only':''}. The current month is not in this window; it joins after it ends.`;
    // Coverage reuses the existing availability styling (light and dark
    // rules already cover it, and the panel already stacks to one column
    // at <=620px), so no new stylesheet rules are needed for this line.
    host.innerHTML=`<div class="business-health-heading"><div><p class="eyebrow">LOCAL-ONLY · ANALYTICAL INDICATOR</p><h3 id="businessHealthHeading">Business Health Score</h3><p>Last three completed Pakistan-local months: ${escapeHtml(period)} · calculated as of ${escapeHtml(result.asOf)}.</p></div><div class="business-health-score" aria-label="Business health score ${result.score===null?'not available':`${Math.round(result.score)} out of 100`}">${scoreMarkup}<span>${escapeHtml(result.category)}</span></div></div><details class="business-health-window"><summary>Window data &amp; coverage</summary><p class="business-health-availability" role="status">${escapeHtml(availability)}</p><p class="business-health-availability" role="status">${escapeHtml(coverageText)}</p><p class="business-health-disclaimer">This is an analytical indicator based on saved records—not a financial guarantee, credit decision, or forecast. Missing or unreliable measures are shown as Not available, not zero.</p></details>${group('positive','Positive factors')}${group('negative','Factors needing attention')}${group('neutral','Neutral factors')}${result.unavailableFactors.length?`<section class="business-health-group" aria-label="Unavailable measures"><h4>Not available · excluded from score</h4><div class="business-health-factor-grid">${result.unavailableFactors.map(unavailableCard).join('')}</div></section>`:''}<details class="business-health-formula"><summary>Weights, thresholds and interpretation</summary><p>Every factor has a quality score from 0 to 100. Available factors are combined using their original weights; when data is missing, the remaining weights are proportionally renormalized to 100%. The individual contributions reconcile to the overall score.</p><ul><li>Collection rate · 25%: 0% maps to 0 points; 90% or more maps to 100.</li><li>Outstanding ratio · 20%: 0% maps to 100 points; 50% or more maps to 0.</li><li>Cash-profit margin · 20%: −20% maps to 0; +30% or more maps to 100.</li><li>Recorded-expense ratio · 15%: 20% or less maps to 100; 70% or more maps to 0. This overlaps mathematically with cash-profit margin.</li><li>Dated customer growth · 10%: 0% maps to 50; 10% or more maps to 100.</li><li>Documented cancellation/archive rate · 10%: 0% maps to 100; 10% or more maps to 0. The rate uses dated profiles only; a window with no dated cancellation/archive event among dated profiles is 0% for that population, and undated profiles are disclosed and excluded, not counted as zero.</li></ul><p>All rates use the period and denominator stated under each factor. Collection is actual receipts by payment date divided by saved priced bill snapshots by service month and may exceed 100%. Profit is actual receipt-date cash minus dated recorded expenses; payroll estimates, bill charges and package-margin projections are excluded. Current manual Active/Offline status is never historical churn. Recorded-expense ratio and cash-profit margin are related measures, not independent evidence.</p></details>`;
  }
  function renderIspInsights() {
    const host=$('#ispInsights');if(!host)return;
    let result;
    try{ result=buildIspInsights(getState(),new Date()); }catch{ host.replaceChildren(); return; }
    const rateText=row=>row.rate===null?'Not available':`${row.rate.toFixed(1)}%`;
    const delta=result.collection.deltaPoints===null?'':` <small class="isp-delta">${result.collection.deltaPoints>0?'▲':result.collection.deltaPoints<0?'▼':'■'} ${Math.abs(result.collection.deltaPoints).toFixed(1)} pts vs ${escapeHtml(monthName(result.lastMonth))}</small>`;
    const maxOutstanding=Math.max(1,...result.overdueTrend.map(row=>row.outstanding));
    const trend=result.overdueTrend.map(row=>`<div class="isp-trend-row"><span>${escapeHtml(shortBarMonthLabel(row.month))}</span><span class="isp-trend-bar" style="width:${Math.max(2,Math.round(row.outstanding/maxOutstanding*100))}%"></span><strong>${escapeHtml(formatAmount(row.outstanding))}</strong></div>`).join('');
    const countText=value=>value===null?'Not available':String(value);
    const lostDetail=result.lostThisMonth===null?'Needs dated cancellation / archive records':`${result.disconnectedThisMonth??0} disconnected · ${result.archivedThisMonth??0} archived`;
    host.innerHTML=`<div class="isp-insights-heading"><div><p class="eyebrow">ISP INSIGHTS · SAVED DATA ONLY</p><h3>Collection, overdue trend &amp; customer movement</h3></div></div><div class="isp-insights-grid"><article class="isp-card"><span>Collection rate · ${escapeHtml(monthName(result.currentMonth))} (so far)</span><strong>${rateText(result.collection.thisMonth)}${delta}</strong><small>Receipts ÷ priced bills, by payment date. Last month: ${rateText(result.collection.lastMonth)}. Revenue by package and by area are in the summary tables below.</small></article><article class="isp-card"><span>New customers · ${escapeHtml(monthName(result.currentMonth))}</span><strong>${countText(result.newThisMonth)}</strong><small>Profiles with a saved added-on date this month${result.newConnectionsThisMonth===null?'':` · ${result.newConnectionsThisMonth} with a connection date`}.</small></article><article class="isp-card"><span>Lost customers · ${escapeHtml(monthName(result.currentMonth))}</span><strong>${countText(result.lostThisMonth)}</strong><small>${escapeHtml(lostDetail)}. Current Active/Offline labels are never counted as lost.</small></article></div><div class="isp-trend"><h4>Outstanding (overdue) trend · last four months</h4>${trend}<small>Past months without a saved close use today's ledger balance for that month, so later payments can lower them.</small></div>`;
  }
  function renderAreaBreakdowns() {
    const host=$('#areaBreakdowns'); if(!host)return;
    let result;
    try{ result=buildAreaBreakdowns(getState(),new Date()); }catch{ host.replaceChildren(); return; }
    const money=value=>formatAmount(value);
    const rate=value=>value===null?'Not available':`${value.toFixed(1)}%`;
    const card=row=>{const badge=row.collectionRate===null?`${row.customers} cust`:`${row.customers} cust · ${rate(row.collectionRate)}`;return `<article class="area-breakdown-card"><div class="area-breakdown-card-head"><h4>${escapeHtml(row.name)}</h4><span class="area-breakdown-badge">${escapeHtml(badge)}</span></div><div class="area-breakdown-metrics"><div><span>Billed</span><strong>${escapeHtml(money(row.billed))}</strong></div><div><span>Collected</span><strong>${escapeHtml(money(row.collected))}</strong></div><div><span>Due</span><strong>${escapeHtml(money(row.outstanding))}</strong></div></div></article>`;};
    const group=(title,rows,note,tab)=>rows.length?`<section class="area-breakdown-group" data-area-network-tab="${tab}" aria-label="${escapeHtml(title)}"><h4>${escapeHtml(title)}</h4><div class="area-breakdown-grid">${rows.map(card).join('')}</div>${note?`<p class="chart-caption">${escapeHtml(note)}</p>`:''}</section>`:'';
    const totals=result.totals;
    host.innerHTML=`<div class="area-breakdown-heading"><div><p class="eyebrow">AREA · ZONE · PACKAGE BREAKDOWNS · SAVED DATA ONLY</p><h3>Area, zone &amp; package breakdowns</h3><p>Every priced bill belongs to exactly one area, one zone and one package group, so the three breakdowns reconcile to the same totals. Sorted by outstanding, highest first.</p></div></div>${result.pricedBillCount?`<div class="area-breakdown-totals" role="status"><div><span>Total billed</span><strong>${escapeHtml(money(totals.billed))}</strong></div><div><span>Total collected</span><strong>${escapeHtml(money(totals.collected))}</strong></div><div><span>Total outstanding</span><strong>${escapeHtml(money(totals.outstanding))}</strong></div><div><span>Overdue bills</span><strong>${totals.overdueBills}</strong></div></div>${group('Areas',result.areas,'Area is the customer\u2019s saved area or mohalla; customers without either appear as “Area not recorded”.', 'areas')}${group('Zones',result.zones,'Zone rows show the parent area, so same-named zones in different areas stay separate. Do not add zone rows to area rows — both cover the same bills.', 'zones')}${group('Packages',result.packages,'Package is the recorded package on each bill (snapshot or dated history); bills without one appear as “Package not recorded”. Customer counts per package do not sum — one customer can hold bills under several packages over time.', 'packages')}<p class="chart-caption">Basis: saved priced bills up to ${escapeHtml(result.currentMonth)}; collected counts receipts recorded on those bills (a rate can exceed 100% where receipts exceed priced bills); outstanding is the allocation balance; overdue means a due date before ${escapeHtml(result.asOf)} with a positive balance. Unpriced bills are excluded (${result.unpricedBillCount} unpriced bill(s) carry no price). Saved bills of archived profiles are included as ledger history.</p>`:'<p class="empty-state">No priced bills are saved yet, so no area, zone or package breakdown is available.</p>'}`;
  }
  function renderRankingOptions() {
    const type=$('#rankingType');
    if(type&&!type.options.length) type.innerHTML=CUSTOMER_RANKING_TYPES.map(row=>`<option value="${escapeHtml(row.id)}">${escapeHtml(row.label)}</option>`).join('');
    ensureMonthOptions('#rankingMonth',months()[0]);
    const state=getState(),areas=groupAreasWithCounts(state.customers,customer=>customer.mohalla?.trim()||customer.zone?.trim()||'Area not recorded',raw=>canonicalMohalla(raw)?.key??raw.toLowerCase(),raw=>raw==='Area not recorded'?raw:(canonicalMohalla(raw)?.label??raw)),packages=[...new Set(state.customers.map(customer=>customer.packageSpeed?.trim()||'Package not set'))].sort();
    for(const [selector,options,allLabel] of [['#rankingArea',areas,'All recorded areas'],['#rankingPackage',packages.map(value=>({value,label:value})),'All recorded packages']]){
      const node=$(selector);if(!node)continue;const old=node.value;node.innerHTML=`<option value="all">${allLabel}</option>${options.map(option=>`<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`).join('')}`;node.value=options.some(option=>option.value===old)?old:'all';
    }
    const monthFilter=$('#rankingMonth')?.closest('label');if(monthFilter)monthFilter.hidden=['lifetime-value','early-payers','late-payers','troublesome'].includes(type?.value);
    // Reports → Compare polish: the Filters chip surfaces how many of the
    // collapsed Area / Package / Manual status filters are non-default,
    // so a collapsed active filter is never invisible.
    const filtersState=$('#rankingFiltersState');
    if(filtersState){
      const active=['#rankingArea','#rankingPackage','#rankingStatus'].filter(selector=>{ const node=$(selector); return node&&node.value&&node.value!=='all'; }).length;
      filtersState.textContent=active>0?`· ${active} active`:'';
    }
  }
  let rankingsShowAll=false;
  function renderRankings() {
    renderRankingOptions();
    const host=$('#customerRankingResults');if(!host)return;
    const args={type:$('#rankingType').value,month:$('#rankingMonth').value,area:$('#rankingArea').value,packageName:$('#rankingPackage').value,status:$('#rankingStatus').value,complaints:loadComplaints()};
    const result=buildCustomerRankings(getState(),args,new Date());
    let basis=$('#customerRankingBasis');if(!basis){basis=document.createElement('p');basis.id='customerRankingBasis';basis.className='chart-caption';basis.setAttribute('role','status');basis.setAttribute('aria-live','polite');host.before(basis);}
    basis.textContent={ 'lifetime-value':'Ranked highest to lowest by actual historical receipts saved on this device (duplicate receipt IDs count once). Future value is a separate 12-month estimate and does not affect the ranking.',
      'early-payers':'Top 10 · ranked by how many saved receipts arrived on the 1st, 2nd or 3rd of a month, across all saved history. Each top customer wears a 👑 on their avatar.',
      'late-payers':'Top 10 · ranked by how many saved receipts arrived after the 5th of a month, across all saved history.',
      'troublesome':TROUBLESOME_RULE }[args.type]??'';
    // #287: rankings used to render every customer (the tallest block on the
    // reports page). Show the top 10 by default with a Show all toggle.
    const visibleRows=rankingsShowAll?result.rows:result.rows.slice(0,10);
    host.innerHTML=result.rows.length?visibleRows.map((row,index)=>{
      const estimate=args.type==='lifetime-value'?`<span class="owner-result-estimate">Estimated future value · next 12 months: ${row.estimatedFutureValue===null?'Insufficient history':escapeHtml(formatAmount(row.estimatedFutureValue))}. ${escapeHtml(row.estimatedFutureValueBasis)}</span>`:'';
      const crownAvatar=args.type==='early-payers'?`<span class="owner-crown-avatar" aria-hidden="true"><span class="owner-crown-avatar-crown">👑</span>${escapeHtml(nameInitials(row.name))}</span>`:'';
      const nameLine=crownAvatar?`<span class="owner-crown-name">${crownAvatar}#${row.customerNumber} ${escapeHtml(row.name)}</span>`:`#${row.customerNumber} ${escapeHtml(row.name)}`;
      // Reports → Compare polish: the whole row is the tap target now
      // (the bulky ledger button is gone); the chevron marks the card as
      // tappable. role="button" + tabindex keep it keyboard reachable —
      // the old button was the only keyboard path.
      return `<article class="owner-result-card" role="button" tabindex="0" data-open-ranking-customer="${escapeHtml(row.customerId)}" aria-label="${escapeHtml('Open ' + row.name + "'s ledger")}"><span class="owner-rank">${index+1}</span><div class="owner-result-main"><strong>${nameLine}</strong><span>${escapeHtml(row.area)} · ${escapeHtml(row.package)} · ${escapeHtml(row.serviceStatus)}</span>${estimate}</div><strong class="owner-result-value">${escapeHtml(row.displayValue)}</strong><span class="owner-result-chevron" aria-hidden="true">›</span></article>`;
    }).join(''):`<p class="empty-state">No customers have enough saved data for this ranking and filter. ${result.excludedCount?`${result.excludedCount} profile(s) were excluded because the ranked value is unavailable.`:''}</p>`;
    host.querySelectorAll('[data-open-ranking-customer]').forEach(card=>{
      card.addEventListener('click',()=>openCustomer(card.dataset.openRankingCustomer));
      card.addEventListener('keydown',event=>{ if(event.key==='Enter'||event.key===' '){ event.preventDefault(); openCustomer(card.dataset.openRankingCustomer); } });
    });
    let toggle=$('#rankingShowAllBtn');
    if(!toggle){toggle=document.createElement('button');toggle.id='rankingShowAllBtn';toggle.type='button';toggle.className='secondary-button ranking-show-all-btn';toggle.addEventListener('click',()=>{rankingsShowAll=!rankingsShowAll;renderRankings();});host.after(toggle);}
    toggle.hidden=result.rows.length<=10;
    toggle.textContent=rankingsShowAll?'Show top 10 only':`Show all ${result.rows.length} rankings`;
  }
  // Batch5 Due: one latest-receipt hisaab per card, shared by the
  // last-paid line and the WhatsApp draft (was flatMap+sort twice).
  // Batch27 Due: woh hisaab ab profile-ui ka shared
  // latestReceiptFor hai — effective receipt (fully reversed
  // skip, partial par effective rakam, ghalat calendar tareekh
  // bahar, voided qaida barqarar). Card, template/WhatsApp
  // toggle aur payment-confirmation draft teeno yehi ek helper
  // parhtay hain, is liye teeno kabhi alag "aakhri adaigi"
  // nahi dikha saktay.
  const latestReceiptFor=customer=>latestReceiptForCustomer(customer);
  function followupFor(customerRow,template,allocations,referenceDate,knownCustomer,knownLatest) {
    const customer=knownCustomer??(Array.isArray(getState()?.customers)?getState().customers:[]).find(item=>item&&item.id===customerRow.customerId);if(!customer)return null;
    // Batch3 Due BUG fix: a voided payment is history, never the
    // confirmation draft's latest receipt; String() keeps a
    // dateless record from throwing the sort.
    const latest=knownLatest!==undefined?knownLatest:latestReceiptFor(customer);
    // Dues Recovery Overhaul: the draft goes to the customer's
    // WhatsApp number (whatsappPhone preferred, primary fallback —
    // the same whatsappPhoneFor the receipt share uses), and the
    // draft builder normalises a saved 03xx number to +92, so a
    // locally-saved number finally produces a working wa.me link.
    // Batch19 DUE2: details carry the scorer row's real breakdown
    // (recoveryDraftDetails) — manual baqaya named, Previous
    // balance old bill arrears only, dates under their own names.
    return createWhatsAppFollowupDraft(whatsappPhoneFor(customer),customer,recoveryDraftDetails(customerRow,latest,referenceDate),template);
  }
  // Dues Recovery Overhaul — the list's filter state lives here, not
  // in the DOM: the search input, mohalla select and priority pills
  // are static markup in index.html (built once, never re-created,
  // so typing never loses focus), and only the summary bar and the
  // groups re-render. The inline Add Phone editor rides in the same
  // closure state, like the receipt card's editor in
  // nav-quick-collect.js: a re-render mid-edit never loses the typed
  // value, because the input handler keeps it here.
  let recoveryFilter={query:'',mohalla:'all',priority:'all',sort:'priority'};
  // Batch4 Due: card render cap across groups, Show More +100.
  let recoveryShownLimit=100;
  let recoveryPhoneEditing=null;
  // Batch20 Due phone editor keyboard/focus: focus lands on the
  // input only when the editor opens or an error/duplicate prompt
  // needs reading (focusInput, consumed by that one render — a
  // later re-render never steals focus back), and save/cancel
  // return focus to the Add/Edit button the editor came from.
  const focusRecoveryPhoneReturn=(customerId,field=null)=>{
    const host=$('#duesRecoveryGroups');if(!host)return false;
    const edit=[...host.querySelectorAll('[data-recovery-edit-phone]')].find(btn=>btn.dataset.recoveryEditPhone===String(customerId)&&(!field||btn.dataset.recoveryEditField===field));
    const add=[...host.querySelectorAll('[data-recovery-add-phone]')].find(btn=>btn.dataset.recoveryAddPhone===String(customerId));
    const card=[...host.querySelectorAll('[data-recovery-customer]')].find(el=>el.dataset.recoveryCustomer===String(customerId));
    const target=field?(edit||add||card):(add||edit||card);
    if(target){target.focus();return true;}
    return false;
  };
  const cancelRecoveryPhone=()=>{
    if(!recoveryPhoneEditing)return;
    const {customerId,field}=recoveryPhoneEditing;
    recoveryPhoneEditing=null;
    if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
    focusRecoveryPhoneReturn(customerId,field);
  };
  // One save path for the Save button and Enter in the input —
  // the duplicate two-tap arm included, so Enter, read the
  // prompt, Enter again saves a shared number exactly like
  // Save, Save does.
  const saveRecoveryPhone=customerId=>{
    // Batch21: save canonical ASCII digits — Urdu-digit input used to
    // validate then save raw, breaking tel:/WhatsApp links.
    const value=String(recoveryPhoneEditing?.value??'').trim().replace(/[\u0660-\u0669\u06f0-\u06f9]/g,ch=>String(ch.charCodeAt(0)&0xf)).replace(/[\s\-()]/g,'');
    if(!value){recoveryPhoneEditing={customerId,field:recoveryPhoneEditing?.field??null,value:'',error:t('due_phone_enter'),focusInput:true};if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);return;}
    const check=validatePakistanPhone(value);
    if(!check.valid){recoveryPhoneEditing={customerId,field:recoveryPhoneEditing?.field??null,value,error:check.message||t('due_phone_check'),focusInput:true};if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);return;}
    // Live Fix 1 phone rule, reused: save back into the field
    // that produced the displayed number (whatsappPhone when it
    // is shown, else the primary phone), through the canonical
    // updateCustomerProfile + onSaveState path, then re-render
    // so the number shows green with a working WhatsApp button.
    const customer=getState().customers.find(item=>item.id===customerId)??null;
    const displayed=customer?whatsappPhoneFor(customer):'';
    const field=recoveryPhoneEditing?.field??receiptPhoneSaveField(customer,displayed);
    // Batch19 DUE3: duplicate confirm BEFORE save, two-tap arm.
    // previous= the field's current value, so re-saving an
    // unchanged shared number never warns. First Save on a
    // conflict keeps the editor open naming who holds the
    // number; second Save (same value+field armed) saves —
    // a shared/family number is asked about, never blocked.
    const conflicts=findPhoneConflicts(getState().customers,value,{excludeCustomerId:customerId,previous:customer?.[field]??null});
    const armKey=`${field}:${value}`;
    if(conflicts.length&&recoveryPhoneEditing?.duplicateArmedFor!==armKey){
      recoveryPhoneEditing={customerId,field,value,duplicateArmedFor:armKey,error:t('due_phone_duplicate_confirm',null,{name:conflicts[0].customerName||'',number:conflicts[0].customerNumber??''}),focusInput:true};
      if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
      return;
    }
    // Batch23 Due: editing the legacy alias writes the primary
    // AND the alias to the same new value — the shown number is
    // the updated number everywhere, no stale alias left behind.
    const next=updateCustomerProfile(getState(),customerId,
      field==='customerPhone'?{phone:value,customerPhone:value}:{[field]:value});
    if(typeof onSaveState==='function')onSaveState(next);
    recoveryPhoneEditing=null;
    renderRecovery();
    focusRecoveryPhoneReturn(customerId,field==='customerPhone'?'phone':field);
    if(typeof onToast==='function')onToast(t('due_phone_saved'),{type:'success'});
  };
  // Reports Status polish: the WhatsApp / Remind <details> open state
  // survives re-renders in this closure set, same pattern as
  // recoveryPhoneEditing above.
  let recoveryWhatsappOpen=new Set();
  let recoveryInstallSaving=false;
  // Batch24 Due: typed installation rakam re-render par mehfooz —
  // phone editor wala qanoon, har customer ki apni draft value;
  // kamyaab wasooli par hi saaf hoti hai.
  let recoveryInstallDraftByCustomer=new Map();
  // Batch8 Due: chosen draft template per customer survives
  // re-renders, like the open state — it used to reset silently.
  let recoveryTemplateByCustomer=new Map();
  let recoveryGroupsWired=false;
  let recoverySearchTimer=null;
  const flushRecoverySearch=()=>{if(recoverySearchTimer){clearTimeout(recoverySearchTimer);recoverySearchTimer=null;const s=$('#recoverySearchInput');recoveryFilter.query=s?.value??recoveryFilter.query;}};
  let lastRecoveryResult=null;
  let lastRecoveryShared=null;
  // Batch28 Due: badge pure recoveryDueBadgeText se hai —
  // future/installation/upcoming-only par mahina/hisa naam
  // se, "Not recorded" kabhi nahi.
  const recoveryDueBadge=row=>recoveryDueBadgeText(row,monthsForHistory(new Date())[0]);
  // Batch11 Due i18n renderer: a sidecar item renders t(key) with
  // its params, falling back to the English-canonical text when the
  // key is absent (t returns the key itself then). Raw month/date
  // params become Urdu-aware labels here — the scorer memo never
  // bakes Urdu. The floor reason's signals are re-joined from the
  // localised signal items (EN '; ' / UR '؛ '), overriding the
  // model's English params.signals fallback.
  const dueItemText=(item,extraParams=null)=>{
    if(!item||typeof item!=='object')return String(item??'');
    if(!item.key)return item.text??'';
    const params={...(item.params??{})};
    if(/^\d{4}-\d{2}$/.test(params.month??''))params.month=dueMonthLabel(params.month);
    if(/^\d{4}-\d{2}-\d{2}$/.test(params.date??''))params.date=dueDateLabel(params.date);
    const translated=t(item.key,null,{...params,...(extraParams??{})});
    return translated===item.key?(item.text??''):translated;
  };
  const recoveryReasonText=(row,item)=>{
    if(item?.key==='due_reason_floor'&&Array.isArray(row.highPrioritySignalItems)&&row.highPrioritySignalItems.length){
      const separator=getAppLanguage()==='ur'?'؛ ':'; ';
      return dueItemText(item,{signals:row.highPrioritySignalItems.map(signal=>dueItemText(signal)).join(separator)});
    }
    return dueItemText(item);
  };
  function renderRecoveryGroups(result) {
    const host=$('#duesRecoveryGroups');if(!host||!result)return;
    const state=getState();
    // Batch5 Due speed: allocations + customer map once per recovery
    // result, reused by search/filter renders (reset in renderRecovery).
    if(!lastRecoveryShared)lastRecoveryShared={customerById:new Map((state.customers??[]).map(customer=>[customer.id,customer])),allocations:calculatePaymentAllocations(state)};
    const customerById=lastRecoveryShared.customerById;
    const sharedAllocations=lastRecoveryShared.allocations;
    const sharedTemplateOptions=[['friendly',t('due_template_friendly')],['overdue',t('due_template_urgent')],['final',t('due_template_final')],['payment-confirmation',t('due_template_confirm')]].map(([value,label])=>`<option value="${value}">${escapeHtml(label)}</option>`).join('');
    // Batch2 Due: sort inside each group only — group/priority order
    // stays the default and is never reordered across groups.
    let recoveryShownCount=0,recoveryShownCents=0,recoveryShownArrearsCents=0,recoveryShownCurrentCents=0;
    // Batch4 Due: cap rendered cards at recoveryShownLimit across
    // groups; counts/totals above stay over the full filtered set,
    // the showing line names rendered vs filtered honestly.
    // Batch24 Due: exact row ki jagah budget mein pehle reserve
    // (selectRecoveryGroupRows) — Low exact ab 100 High ke peeche
    // nahi chhupta, renderedCount asal tadaad hai.
    const waadaToday=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Karachi'});
    // Batch8 Due single-pass: each row is match-checked once;
    // pill counts, group sets and all totals come from that pass.
    // Sort runs only for groups the render budget reaches.
    const pillCounts={all:0,waada:0,charges:0,installation:0};
    let recoveryShownChargesCents=0;
    let recoveryShownFutureCents=0,recoveryShownInstallCents=0,recoveryShownUpcomingCents=0;
    const groupData=result.groups.map(group=>{
      const filtered=[];let cents=0,arrears=0,current=0;
      for(const row of group.customers){
        if(!recoveryRowMatches(row,customerById.get(row.customerId)??null,{...recoveryFilter,ignorePriority:true}))continue;
        pillCounts.all++;if(recoveryWaadaDue(row,waadaToday))pillCounts.waada++;if(row.chargesCents>0)pillCounts.charges++;if(row.installationPendingCents>0)pillCounts.installation++;
        pillCounts[row.group]=(pillCounts[row.group]??0)+1;
        // recoveryPriorityMatches ka wohi qanoon, render pass mein inline.
        const priorityOk=recoveryFilter.priority==='all'||(recoveryFilter.priority==='waada'?recoveryWaadaDue(row,waadaToday):recoveryFilter.priority==='charges'?row.chargesCents>0:recoveryFilter.priority==='installation'?row.installationPendingCents>0:row.group===recoveryFilter.priority);
        if(!priorityOk)continue;
        filtered.push(row);cents+=row.outstandingCents;arrears+=(row.arrearsCents||0);current+=(row.currentMonthCents||0);recoveryShownChargesCents+=(row.chargesCents||0);recoveryShownFutureCents+=(row.futureBillCents||0);recoveryShownInstallCents+=(row.installationPendingCents||0);recoveryShownUpcomingCents+=(row.upcomingBoostCents||0);
      }
      recoveryShownCount+=filtered.length;recoveryShownCents+=cents;
      recoveryShownArrearsCents+=arrears;recoveryShownCurrentCents+=current;
      return {group,filtered,cents};
    });
    const recoverySelection=selectRecoveryGroupRows(groupData.map(({filtered})=>filtered),
      {limit:recoveryShownLimit,query:recoveryFilter.query,sort:recoveryFilter.sort,lang:currentAppLanguage(),customerById});
    const recoveryRenderedCount=recoverySelection.renderedCount;
    const groupsHtml=groupData.map(({group,filtered:visibleAll,cents:groupCents},groupIndex)=>{
      const visible=recoverySelection.visibleByGroup[groupIndex]??[];
      if(!visible.length){
        // Batch8 Due: a filtered group past the cap keeps its
        // heading + count — it must not look vanished.
        return visibleAll.length?`<section class="recovery-group"><div class="recovery-group-heading"><h4>${escapeHtml(t({'High Priority':'due_group_high','Medium Priority':'due_group_medium','Low Priority':'due_group_low'}[group.name]??'due_group_low'))}</h4><span>${escapeHtml(t('due_group_customers',null,{count:visibleAll.length,amount:formatAmount(groupCents/100)}))}</span></div><p class="recovery-list-cap-note">${escapeHtml(t('cust_roster_showing',null,{shown:0,total:visibleAll.length}))}</p></section>`:'';
      }
      return `<section class="recovery-group"><div class="recovery-group-heading"><h4>${escapeHtml(t({'High Priority':'due_group_high','Medium Priority':'due_group_medium','Low Priority':'due_group_low'}[group.name]??'due_group_low'))}</h4><span>${escapeHtml(t('due_group_customers',null,{count:visibleAll.length,amount:formatAmount(groupCents/100)}))}</span></div><div class="recovery-customer-list">${visible.map(row=>{
        const customer=customerById.get(row.customerId)??null;
        const savedPhone=customer?whatsappPhoneFor(customer):'';
        const lastPaid=latestReceiptFor(customer);
        const lastPaidLine=lastPaid?t('due_last_payment',null,{date:dueDateLabel(lastPaid.date),amount:Number(lastPaid.amount||0).toLocaleString('en-PK')}):t('due_never_paid');
        // Batch3 Due: Waada chip inline with the last-paid line —
        // overdue red, today, or a future promise date.
        // Batch29 Due: chip canonical waada parhta hai — slash waada ghayab nahi, Feb31 chip nahi.
        // Batch31 Due: chip rakam bhi canonical hai — haath ki
        // row par '1,500'/'۱۵۰۰' wahi 1500 hai, kachra rakam
        // chip par nahi aati, ab-baqi muqabla bhi usi se hai.
        const waadaDate=canonicalPaymentDate(row.promiseDate);
        const waadaAmountCents=canonicalMoneyCents(row.promiseAmount);
        const waadaAmount=waadaAmountCents!==null&&waadaAmountCents>0?waadaAmountCents/100:null;
        const waadaChip=waadaDate?` <span class="ds-chip ${waadaDate<waadaToday?'ds-chip--overdue':waadaDate===waadaToday?'ds-chip--info':'ds-chip--paid'}">${escapeHtml(waadaDate<waadaToday?t('due_waada_overdue',null,{date:dueDateLabel(waadaDate)}):waadaDate===waadaToday?t('due_waada_today'):t('due_waada_future',null,{date:dueDateLabel(waadaDate)}))}${waadaAmount!==null?` · ${escapeHtml(formatAmount(waadaAmount))}${waadaAmount>row.outstanding?` · ${escapeHtml(t('due_waada_remaining_now',null,{amount:formatAmount(row.outstanding)}))}`:''}`:''}</span>`:'';
        // Batch27 Due: card breakdown ek poori chaudi satar
        // (head ke neechay, tang amount column mein nahi) —
        // named hisay har ek EK dafa (due bill / next month /
        // manual baqaya / ticket / boost / installation), jama
        // = kul. Bill satar mein future chhupa nahi, due-now
        // Collect seam ki rakam apnay naam se, aur kul saaf
        // lafzon mein next month + installation samait —
        // "Total payable" kul ko ab nahi kehta. 360px Urdu RTL
        // par satar kat-ti nahi: width 100%, wrap, text-align
        // start. Naye keys integrator nav-language mein jodta
        // hai; tab tak English fallback, key khud nahi dikhta.
        // Unknown installation collected named hai aur kul
        // mein nahi (Batch22 qaida barqarar).
        const dueLabel=(key,params,fallback)=>{const text=t(key,null,params);return text===key?fallback:text;};
        const breakdown=recoveryCardBreakdown(row);
        // Batch28 Due: har future satar apnay mahinay ki hai
        // (futureParts tartib se), har upcoming boost apni
        // start tareekh ke saath — pehle mahinay ke naam kul
        // kabhi nahi.
        let futurePartIndex=0,upcomingPartIndex=0;
        const breakdownPartText=(part)=>{
          const amount=formatAmount(part.cents/100);
          if(part.kind==='dueBill')return dueLabel('due_breakdown_due_bill',{amount},`Due bill: ${amount}`);
          if(part.kind==='nextMonth'){
            const futurePart=breakdown.futureParts[futurePartIndex++]??null;
            return futurePart?.month
              ?t('due_next_month_line',null,{month:dueMonthLabel(futurePart.month),amount,date:dueDateLabel(futurePart.dueDate)})
              :dueLabel('due_breakdown_next_month',{amount},`Next month bill: ${amount}`);
          }
          if(part.kind==='manualBaqaya')return dueLabel('due_breakdown_manual_baqaya',{amount},`Manual baqaya: ${amount}`);
          if(part.kind==='ticket')return `${t('prof_current_ticket_charges')}: ${amount}`;
          if(part.kind==='boost')return `${t('boost_current_charges')}: ${amount}`;
          if(part.kind==='charges')return dueLabel('due_breakdown_charges',{amount},`Ticket/boost charges: ${amount}`);
          if(part.kind==='upcomingBoost'){
            const upcomingPart=breakdown.upcomingParts[upcomingPartIndex++]??null;
            return upcomingPart?.startDate
              ?dueLabel('due_breakdown_upcoming_boost',{amount,date:dueDateLabel(upcomingPart.startDate)},`Upcoming boost (starts ${dueDateLabel(upcomingPart.startDate)}): ${amount}`)
              :dueLabel('due_breakdown_upcoming_boost_no_date',{amount},`Upcoming boost: ${amount}`);
          }
          return t('due_install_line',null,{amount});
        };
        const breakdownLineStyle='display:block;width:100%;box-sizing:border-box;overflow-wrap:anywhere;white-space:normal;text-align:start';
        const showBreakdown=breakdown.parts.length>1||breakdown.dueNowCents!==breakdown.totalCents;
        const breakdownTotalText=breakdown.upcomingBoostCents>0&&(breakdown.futureBillCents>0||breakdown.installationCents>0)
          ?dueLabel('due_breakdown_total_all_upcoming',{amount:formatAmount(breakdown.totalCents/100)},`Grand total (including next month + installation + upcoming boost): ${formatAmount(breakdown.totalCents/100)}`)
          :breakdown.upcomingBoostCents>0
          ?dueLabel('due_breakdown_total_upcoming',{amount:formatAmount(breakdown.totalCents/100)},`Grand total (including upcoming boost): ${formatAmount(breakdown.totalCents/100)}`)
          :(breakdown.futureBillCents>0||breakdown.installationCents>0)
          ?dueLabel('due_breakdown_total_all',{amount:formatAmount(breakdown.totalCents/100)},`Grand total (including next month + installation): ${formatAmount(breakdown.totalCents/100)}`)
          :dueLabel('due_breakdown_total',{amount:formatAmount(breakdown.totalCents/100)},`Grand total: ${formatAmount(breakdown.totalCents/100)}`);
        const breakdownHtml=(showBreakdown?`<div class="recovery-card-breakdown recovery-charges-line" style="width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:2px;text-align:start;overflow-wrap:anywhere;white-space:normal">${breakdown.parts.map(part=>`<span class="recovery-breakdown-part" data-breakdown-part="${escapeHtml(part.kind)}" style="${breakdownLineStyle}">${escapeHtml(breakdownPartText(part))}</span>`).join('')}<span class="recovery-breakdown-due-now" style="${breakdownLineStyle}">${escapeHtml(dueLabel('due_breakdown_due_now',{amount:formatAmount(breakdown.dueNowCents/100)},`Collect now (due amount): ${formatAmount(breakdown.dueNowCents/100)}`))}</span><span class="recovery-breakdown-total" style="${breakdownLineStyle}">${escapeHtml(breakdownTotalText)}</span></div>`:'')
          +(row.installationStatus==='unknown'?`<span class="recovery-charges-line recovery-install-line" style="${breakdownLineStyle}">${escapeHtml(t('due_install_unknown',null,{amount:formatAmount(row.installationFee??0)}))}</span>`:'');
        // Batch22 Due: installation wasooli on the card — rakam
        // connectionFeeCollected mein jati hai, bill payment
        // kabhi nahi banta. Editor sirf pending par dikhta hai.
        // Batch23 Due: editor amount wale tang column se nikal
        // kar card ki poori chaudi satar par hai (head ke neechay)
        // — 360px par input+button ab sikudte nahi.
        // Batch24 Due: type=text (type=number Urdu ۵۰۰ aur
        // 1,500 reject karta tha, 1e3 qabool) + sakht parser
        // neechay; typed rakam draft map se wapas aati hai.
        const installEditor=row.installationPendingCents>0?`<div class="recovery-install-editor"><input type="text" inputmode="decimal" autocomplete="off" placeholder="${escapeHtml(String(row.installationPending))}" aria-label="${escapeHtml(t('due_install_amount_aria',null,{name:row.name}))}" data-recovery-install-input="${escapeHtml(row.customerId)}" value="${escapeHtml(recoveryInstallDraftByCustomer.get(String(row.customerId))??'')}"><button class="secondary-button" type="button" aria-label="${escapeHtml(t('due_install_collect_aria',null,{name:row.name}))}" data-recovery-install-collect="${escapeHtml(row.customerId)}">${escapeHtml(t('due_install_collect'))}</button></div>`:'';
        // Batch19 DUE4: blocked / vacation-hold / shield badges on
        // the card (display-only, from the customer record — the
        // scorer row and due figure are untouched), same words
        // Top Defaulters shows.
        const statusBadgesHtml=recoveryStatusBadges(customer,waadaToday).map(badge=>{
          const params=badge.params?.reasonKey?{reason:t(badge.params.reasonKey),date:badge.params.date}:badge.params;
          const label=t(badge.key,null,params);
          return `<span class="ds-chip ds-chip--info recovery-status-badge" data-recovery-status-badge="${escapeHtml(badge.kind)}" title="${escapeHtml(label)}">${escapeHtml(label)}</span>`;
        }).join('');
        // Batch22 Due: installation-only card par Collect (bill
        // payment) nahi — wasooli editor hi sahi raasta hai.
        // Batch28 Due: upcoming-boost-only par bhi Collect nahi
        // (due-now 0, advance raasta bhi nahi); future bill ho
        // to Collect advance tick ke liye rehta hai.
        const collectHidden=!(row.dueBillDuesCents>0)&&!(row.manualBaqayaCents>0)
          &&!(row.chargesCents>0)&&!(row.futureBillCents>0)
          &&(row.installationPendingCents>0||row.upcomingBoostCents>0);
        const chosenTemplate=recoveryTemplateByCustomer.get(row.customerId)??'friendly';
        const templateOptions=sharedTemplateOptions.replace(`value="${chosenTemplate}"`,`value="${chosenTemplate}" selected`);
        // Batch8 Due: draft text is built only when the WhatsApp
        // details are open (or were left open) — 100 closed cards
        // no longer each build a message nobody asked for.
        const draft=recoveryWhatsappOpen.has(row.customerId)?followupFor(row,chosenTemplate,sharedAllocations,new Date(),customer,lastPaid):null;
        const tagTone=row.healthTag?.tone==='paid'?'ds-chip--paid':row.healthTag?.tone==='overdue'?'ds-chip--overdue':'ds-chip--info';
        const editing=recoveryPhoneEditing?.customerId===row.customerId;
        // Batch18 Due: labelled Call/WhatsApp/Alternate lines on
        // the face, Add/Edit phone on the face too — nothing
        // phone-related hides inside the WhatsApp toggle any more.
        const cardName=customer?displayCustomerName(customer,currentAppLanguage()):row.name;
        const phoneLineLabels={call:'due_phone_call',whatsapp:'due_phone_whatsapp',alternate:'due_phone_alternate','call-whatsapp':'due_phone_call_whatsapp',invalid:'due_phone_invalid'};
        const phoneLineLabel=(kind)=>kind==='invalid'?dueLabel('due_phone_invalid',null,'Invalid number'):t(phoneLineLabels[kind]);
        // Batch20 Due: the error is wired to the input
        // (aria-describedby always, aria-invalid only for a real
        // validation error — the duplicate prompt is a confirm,
        // not an invalid number).
        const phoneErrorId=`recovery-phone-error-${String(row.customerId).replace(/[^A-Za-z0-9_-]/g,'-')}`;
        const phoneError=editing?recoveryPhoneEditing.error:'';
        const phoneInvalid=!!phoneError&&!recoveryPhoneEditing?.duplicateArmedFor;
        const phoneEditorHtml=`<div class="recovery-phone-editor" style="width:100%"><input type="tel" inputmode="tel" autocomplete="off" placeholder="03XX XXXXXXX" aria-label="${escapeHtml(t('due_mobile_number_aria'))}"${phoneError?` aria-describedby="${phoneErrorId}"`:''}${phoneInvalid?' aria-invalid="true"':''} data-recovery-phone-input="${escapeHtml(row.customerId)}" value="${escapeHtml(recoveryPhoneEditing?.value??'')}"><button class="secondary-button" type="button" data-recovery-phone-save="${escapeHtml(row.customerId)}">${escapeHtml(t('save'))}</button><button class="secondary-button" type="button" data-recovery-phone-cancel="${escapeHtml(row.customerId)}">${escapeHtml(t('cancel'))}</button>${phoneError?`<p class="form-error" id="${phoneErrorId}" role="alert">${escapeHtml(phoneError)}</p>`:''}</div>`;
        const addPhoneBtnHtml=`<button class="secondary-button recovery-add-phone" type="button" style="min-height:44px" aria-label="${escapeHtml(t('due_add_phone_aria',null,{name:cardName}))}" data-recovery-add-phone="${escapeHtml(row.customerId)}">${escapeHtml(t('recovery_add_phone'))}</button>`;
        const phoneLines=recoveryPhoneLines(customer);
        // Batch27 Due: naqabil number warning satar hai — link
        // baghair (tel:/wa.me nahi), warning lafz EN/UR key se
        // (integrator jodega, tab tak English fallback), aur
        // edit button maujood taake number theek ho sakay.
        // Valid satar ka amal wohi jo label kehta hai (Batch26
        // wa.me/tel: pin barqarar); satar 360px RTL par wrap
        // hoti hai, kat-ti nahi.
        const facePhoneHtml=editing?phoneEditorHtml:(phoneLines.map(line=>{
          const editBtn=`<button class="secondary-button" type="button" style="min-width:44px;min-height:44px" aria-label="${escapeHtml(t('due_edit_phone_aria',null,{name:cardName,label:phoneLineLabel(line.kind)}))}" data-recovery-edit-phone="${escapeHtml(row.customerId)}" data-recovery-edit-field="${escapeHtml(line.field)}">✏️</button>`;
          if(line.kind==='invalid')return `<p class="recovery-phone-line recovery-phone-invalid" role="alert" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:44px;margin:0;width:100%;box-sizing:border-box;overflow-wrap:anywhere"><span aria-hidden="true">⚠️</span><span>${escapeHtml(phoneLineLabel(line.kind))}</span><bdi>${escapeHtml(line.value)}</bdi><span>${escapeHtml(dueLabel('due_phone_invalid_warning',null,'This number cannot be called or messaged — please edit it.'))}</span>${editBtn}</p>`;
          return `<p class="recovery-phone-line" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:44px;margin:0;width:100%;box-sizing:border-box;overflow-wrap:anywhere"><span aria-hidden="true">📱</span><span>${escapeHtml(phoneLineLabel(line.kind))}</span><a href="${escapeHtml(recoveryPhoneHref(line))}"${line.kind==='whatsapp'?' target="_blank" rel="noopener noreferrer"':''} aria-label="${escapeHtml(line.kind==='whatsapp'?(t('due_whatsapp_aria',null,{name:cardName,number:line.value})==='due_whatsapp_aria'?`WhatsApp ${cardName} — ${line.value}`:t('due_whatsapp_aria',null,{name:cardName,number:line.value})):t('due_call_aria',null,{name:cardName,number:line.value}))}"><bdi>${escapeHtml(line.value)}</bdi></a>${editBtn}</p>`;
        }).join('')+(!savedPhone.trim()?addPhoneBtnHtml:''));
        // The WhatsApp row: a working draft gets the green Send button
        // (50%) beside the template selector (50%); no saved number
        // gets the inline Add Phone editor instead of a dead link; a
        // saved but unusable number keeps the old honest message.
        // (At ≤620px the row stacks full-width so the template label
        // never clips — the 50/50 split is the desktop shape only.)
        // Batch18 Due: the Send anchor is never destroyed — a
        // null draft (e.g. payment-confirmation with no saved
        // payment) disables it with the honest reason, and
        // switching template back revives it in place.
        let contact;
        if(draft)contact=`<a class="secondary-button whatsapp-button recovery-whatsapp" href="${escapeHtml(draft.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(t('due_send_whatsapp_aria',null,{name:cardName}))}" data-recovery-draft="${escapeHtml(row.customerId)}">${escapeHtml(t('recovery_send_whatsapp'))}</a>`;
        else if(savedPhone.trim()&&!recoveryWhatsappOpen.has(row.customerId))contact=`<a class="secondary-button whatsapp-button recovery-whatsapp" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(t('due_send_whatsapp_aria',null,{name:cardName}))}" data-recovery-draft="${escapeHtml(row.customerId)}">${escapeHtml(t('recovery_send_whatsapp'))}</a>`;
        else if(savedPhone.trim())contact=`<a class="secondary-button whatsapp-button recovery-whatsapp" target="_blank" rel="noopener noreferrer" aria-disabled="true" aria-label="${escapeHtml(t('due_send_whatsapp_aria',null,{name:cardName}))}" data-recovery-draft="${escapeHtml(row.customerId)}">${escapeHtml(t(chosenTemplate==='payment-confirmation'&&!lastPaid?'due_no_saved_payment':'due_no_whatsapp_number'))}</a>`;
        else contact=`<span class="recovery-no-contact">${escapeHtml(t('due_no_whatsapp_number'))}</span>`;
        return `<article class="recovery-customer-card" tabindex="-1" data-recovery-customer="${escapeHtml(row.customerId)}"><div class="recovery-customer-head"><div class="recovery-customer-identity"><strong>#${row.customerNumber} <span dir="auto">${escapeHtml(cardName)}</span>${row.archived?` · ${escapeHtml(t('cust_card_archived'))}`:''}</strong><span>${escapeHtml(row.package)} · ${escapeHtml(row.area)}</span></div><div class="recovery-amount"><strong>${escapeHtml(formatAmount(row.outstanding))}</strong><span class="recovery-age-badge">${escapeHtml(recoveryDueBadge(row))}</span>${row.healthTag?`<span class="ds-chip ${tagTone}">${escapeHtml(row.healthTag.key?dueLabel(row.healthTag.key,row.healthTag.params,row.healthTag.tag):row.healthTag.tag)}</span>`:''}${statusBadgesHtml}${billReminderStatusPillHtml(customerById.get(row.customerId))}</div></div>${breakdownHtml}${installEditor}${facePhoneHtml}<p class="recovery-last-paid-line">${escapeHtml(lastPaidLine)}${waadaChip}</p><div class="recovery-customer-actions">${collectHidden?'':`<button class="primary-button recovery-collect-btn" type="button" aria-label="${escapeHtml(t('due_collect_aria',null,{name:cardName}))}" data-recovery-collect="${escapeHtml(row.customerId)}">${escapeHtml(t('recovery_collect'))}</button>`}${row.archived?'':`<button class="secondary-button" type="button" aria-label="${escapeHtml(t('due_waada_aria',null,{name:cardName}))}" data-recovery-waada="${escapeHtml(row.customerId)}">${escapeHtml(t('recovery_waada'))}</button>`}<button class="secondary-button" type="button" aria-label="${escapeHtml(t('due_history_aria',null,{name:cardName}))}" data-open-recovery-customer="${escapeHtml(row.customerId)}">${escapeHtml(t('recovery_history'))}</button>${billReminderButtonMarkup(customerById.get(row.customerId),undefined,null,`📩 ${t('due_bill_reminder')}`)}</div><details class="recovery-whatsapp-toggle"${recoveryWhatsappOpen.has(row.customerId) ? ' open' : ''}><summary>${escapeHtml(t('due_whatsapp_fallback'))}</summary><div class="recovery-whatsapp-row"><label>${escapeHtml(t('due_draft_template'))}<select data-recovery-template="${escapeHtml(row.customerId)}">${templateOptions}</select></label>${contact}</div></details><details class="recovery-reasons"><summary>${escapeHtml(t('due_why_priority'))}</summary><ul>${(Array.isArray(row.reasonItems)&&row.reasonItems.length?row.reasonItems:row.reasons).map(item=>`<li>${escapeHtml(typeof item==='string'?item:recoveryReasonText(row,item))}</li>`).join('')}</ul></details></article>`;
      }).join('')}</div></section>`;
    }).join('');
    const recoveryCapFooter=recoveryShownCount>recoveryRenderedCount
      ?`<p class="recovery-list-cap-note">${escapeHtml(t('cust_roster_showing',null,{shown:recoveryRenderedCount,total:recoveryShownCount}))}</p><button type="button" class="secondary-button recovery-show-more-btn" data-recovery-show-more>${escapeHtml(t('cust_roster_show_more'))}</button>`:'';
    const emptyHtml=result.totalCustomers===0
      ?`<p class="empty-state">${escapeHtml(t('due_empty_all_clear'))}</p>`
      :recoveryFilter.query.trim()
        ?`<p class="empty-state">${escapeHtml(t((recoveryFilter.mohalla!=='all'||recoveryFilter.priority!=='all')?'due_empty_search_filtered':'due_empty_search',null,{query:recoveryFilter.query.trim()}))}</p>`
        :`<p class="empty-state">${escapeHtml(t('due_empty_no_match'))}</p>`;
    // Batch24 Due: exact customer mohalla/priority filter se
    // bahar ho to khamoshi nahi — banner naam leta hai aur Clear
    // button deta hai; filter khud auto-clear kabhi nahi hota.
    // Key integrator nav-language mein jodta hai; tab tak English
    // fallback (dueItemText wala qanoon), key khud kabhi nahi dikhta.
    const exactOutsideFilter=recoveryExactIdOutsideFilter(result,recoveryFilter);
    const exactBannerTranslated=exactOutsideFilter
      ?t('due_exact_id_outside_filter',null,{number:exactOutsideFilter}):'';
    const exactBannerText=exactBannerTranslated==='due_exact_id_outside_filter'
      ?`Exact customer #${exactOutsideFilter} is outside the mohalla/priority filter.`
      :exactBannerTranslated;
    const exactBannerHtml=exactOutsideFilter
      ?`<div class="recovery-exact-filter-banner" role="status" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><p style="margin:0">${escapeHtml(exactBannerText)}</p><button type="button" class="secondary-button" style="min-height:44px" data-recovery-clear-exact-filters>${escapeHtml(t('ledger_filter_clear'))}</button></div>`:'';
    host.innerHTML=exactBannerHtml+(groupsHtml||emptyHtml)+recoveryCapFooter;
    const showingEl=$('#recoveryShowingLine');
    // Batch3 Due: the showing line splits the FILTERED total into
    // arrears vs current month; the summary grand total above is
    // untouched.
    // Batch16 Due: on the Charges pill the showing total is the full
    // payable, so the charges subtotal is named separately — the
    // payable is never mistaken for charges alone. Other states keep
    // the line byte-identical.
    // Batch23 Due: same rule on the Installation pill — the
    // installation subtotal (due_showing_install) is named beside
    // the full payable whenever installation baqaya is in the
    // filtered set, so the pill total is never read as
    // installation alone.
    // Batch28 Due: upcoming boost subtotal bhi named hai,
    // arrears/current split mein chhupa nahi.
    const showingUpcomingText=recoveryShownUpcomingCents>0
      ?(()=>{const text=t('due_showing_upcoming_boost',null,{amount:formatAmount(recoveryShownUpcomingCents/100)});return ` · ${text==='due_showing_upcoming_boost'?`upcoming boost ${formatAmount(recoveryShownUpcomingCents/100)}`:text}`;})():'';
    if(showingEl)showingEl.textContent=recoveryShownCount===0?'':`${(recoveryFilter.query.trim()||recoveryFilter.mohalla!=='all'||recoveryFilter.priority!=='all')?t('due_filtered_prefix'):''}${t('cust_roster_showing',null,{shown:recoveryRenderedCount,total:recoveryShownCount})} · ${formatAmount(recoveryShownCents/100)} · ${t('due_showing_split',null,{arrears:formatAmount(recoveryShownArrearsCents/100),current:formatAmount(recoveryShownCurrentCents/100),month:dueMonthLabel(result.asOf.slice(0,7))})}${recoveryFilter.priority==='charges'?` · ${t('due_showing_charges',null,{charges:formatAmount(recoveryShownChargesCents/100)})}`:''}${recoveryShownFutureCents>0?` · ${t('due_showing_next',null,{amount:formatAmount(recoveryShownFutureCents/100)})}`:''}${recoveryShownInstallCents>0?` · ${t('due_showing_install',null,{amount:formatAmount(recoveryShownInstallCents/100)})}`:''}${showingUpcomingText}`;
    // Batch3 Due: count badges on the priority pills — counts follow
    // the search/mohalla filter, priority itself ignored so every
    // pill stays honest; data values untouched.
    const pillLabelKeys={all:'recovery_pill_all','High Priority':'recovery_pill_high','Medium Priority':'recovery_pill_medium','Low Priority':'recovery_pill_low',waada:'recovery_pill_waada',charges:'recovery_pill_charges',installation:'recovery_pill_installation'};
    document.querySelectorAll('[data-recovery-priority]').forEach(button=>{
      const key=button.dataset.recoveryPriority;
      button.textContent=`${t(pillLabelKeys[key]??'recovery_pill_all')} (${pillCounts[key]??0})`;
    });
    const clearBtn=$('#recoveryClearFilters');
    if(clearBtn)clearBtn.hidden=!(recoveryFilter.query.trim()||recoveryFilter.mohalla!=='all'||recoveryFilter.priority!=='all'||recoveryFilter.sort!=='priority');
    // Reports Status polish: keep the WhatsApp / Remind toggle open
    // across re-renders (a re-render recreates the <details>, so the
    // open state lives in the recoveryWhatsappOpen closure set).
    host.querySelectorAll('.recovery-whatsapp-toggle').forEach(details => details.addEventListener('toggle', () => {
      const card = details.closest('[data-recovery-customer]');
      if (!card) return;
      if (details.open) {
        recoveryWhatsappOpen.add(card.dataset.recoveryCustomer);
        // Batch8 Due lazy draft: first open builds the message
        // with the remembered template; unusable numbers swap to
        // the same honest message the eager render showed.
        const anchor=card.querySelector('[data-recovery-draft]');
        if(anchor&&!anchor.getAttribute('href')&&lastRecoveryResult){
          const row=lastRecoveryResult.groups.flatMap(group=>group.customers).find(item=>item.customerId===card.dataset.recoveryCustomer);
          const customer=customerById.get(card.dataset.recoveryCustomer)??null;
          const draft=row?followupFor(row,recoveryTemplateByCustomer.get(row.customerId)??'friendly',sharedAllocations,new Date(),customer,latestReceiptFor(customer)):null;
          if(draft){anchor.href=draft.url;anchor.textContent=t('recovery_send_whatsapp');anchor.removeAttribute('aria-disabled');}
          else{anchor.removeAttribute('href');anchor.setAttribute('aria-disabled','true');anchor.textContent=t((recoveryTemplateByCustomer.get(row.customerId)??'friendly')==='payment-confirmation'&&!latestReceiptFor(customer)?'due_no_saved_payment':'due_no_whatsapp_number');}
        }
      }
      else recoveryWhatsappOpen.delete(card.dataset.recoveryCustomer);
    }));
    // Batch20 Due: focus the editor input only on the render
    // that opens it or shows its error — never on every render.
    if(recoveryPhoneEditing?.focusInput){
      recoveryPhoneEditing.focusInput=false;
      const input=[...host.querySelectorAll('[data-recovery-phone-input]')].find(el=>el.dataset.recoveryPhoneInput===String(recoveryPhoneEditing.customerId));
      if(input)input.focus();
    }
  }
  function renderRecoveryMohallaOptions(result) {
    const select=$('#recoveryMohallaFilter');if(!select)return;
    const byNumber=new Map(),unlisted=new Map();
    for(const row of result.groups.flatMap(group=>group.customers)){
      const rank=recoveryMohallaRank(row.area);
      if(rank){const entry=byNumber.get(rank.number)??{count:0,cents:0};entry.count++;entry.cents+=row.outstandingCents;byNumber.set(rank.number,entry);}
      else{const canon=canonicalMohalla(row.area),key=canon?.key??'unassigned',label=canon?.label??t('daisychain_zone_none'),entry=unlisted.get(key)??{label,count:0,cents:0};entry.count++;entry.cents+=row.outstandingCents;unlisted.set(key,entry);}
    }
    const before=select.value;
    const numbered=[...byNumber.entries()].sort((a,b)=>a[0]-b[0]).map(([number,entry])=>{const label=RECOVERY_MOHALLA_ORDER.find(item=>item.number===number)?.label??`#${number}`;return`<option value="n${number}">${number} · ${escapeHtml(label)} — ${escapeHtml(t('due_summary_customers',null,{count:entry.count}))} · ${escapeHtml(formatAmount(entry.cents/100))}</option>`;});
    const rest=[...unlisted.entries()].sort((a,b)=>a[1].label.localeCompare(b[1].label)).map(([key,entry])=>`<option value="k:${escapeHtml(key)}">${escapeHtml(entry.label)} — ${escapeHtml(t('due_summary_customers',null,{count:entry.count}))} · ${escapeHtml(formatAmount(entry.cents/100))}</option>`);
    select.innerHTML=`<option value="all">${escapeHtml(t('bog_mohalla_all'))}</option>${numbered.join('')}${rest.join('')}`;
    select.value=[...select.options].some(option=>option.value===before)?before:'all';
    if(select.value!==recoveryFilter.mohalla)recoveryFilter.mohalla=select.value;
  }
  function wireRecoveryGroupsOnce() {
    const host=$('#duesRecoveryGroups');if(!host||recoveryGroupsWired)return;
    recoveryGroupsWired=true;
    host.addEventListener('input',event=>{
      if(event.target?.closest?.('[data-recovery-phone-input]')&&recoveryPhoneEditing){recoveryPhoneEditing.value=event.target.value??'';recoveryPhoneEditing.duplicateArmedFor=null;}
      // Batch24 Due: typed installation rakam draft map mein —
      // koi bhi re-render use mitata nahi.
      const installDraftInput=event.target?.closest?.('[data-recovery-install-input]');
      if(installDraftInput)recoveryInstallDraftByCustomer.set(String(installDraftInput.dataset.recoveryInstallInput),installDraftInput.value??'');
    });
    // Batch20 Due: Enter in the phone input saves (duplicate
    // two-tap included — Enter does not clear the arm, typing
    // does), Escape anywhere in the editor cancels.
    host.addEventListener('keydown',event=>{
      const installInput=event.target?.closest?.('[data-recovery-install-input]');
      if(event.key==='Enter'&&installInput&&!event.isComposing){
        event.preventDefault();
        installInput.closest('.recovery-customer-card')
          ?.querySelector('[data-recovery-install-collect]')?.click();
        return;
      }
      if(!recoveryPhoneEditing)return;
      const input=event.target?.closest?.('[data-recovery-phone-input]');
      if(event.key==='Enter'&&input&&!event.isComposing){
        event.preventDefault();
        recoveryPhoneEditing.value=input.value??recoveryPhoneEditing.value;
        saveRecoveryPhone(input.dataset.recoveryPhoneInput);
      }else if(event.key==='Escape'&&event.target?.closest?.('.recovery-phone-editor')){
        event.preventDefault();
        cancelRecoveryPhone();
      }
    });
    host.addEventListener('change',event=>{
      const select=event.target?.closest?.('[data-recovery-template]');if(!select||!lastRecoveryResult)return;
      const row=lastRecoveryResult.groups.flatMap(group=>group.customers).find(item=>item.customerId===select.dataset.recoveryTemplate),anchor=select.closest('.recovery-customer-card')?.querySelector('[data-recovery-draft]');
      if(!row)return;
      // Batch 9: remember the template even on cards with no draft
      // anchor (no/unusable number) — it used to reset on re-render.
      recoveryTemplateByCustomer.set(row.customerId,select.value);
      if(!anchor)return;
      const draft=followupFor(row,select.value,lastRecoveryShared?.allocations??calculatePaymentAllocations(getState()),new Date());
      if(draft){anchor.href=draft.url;anchor.textContent=t('recovery_send_whatsapp');anchor.removeAttribute('aria-disabled');}
      else{anchor.removeAttribute('href');anchor.setAttribute('aria-disabled','true');anchor.textContent=select.value==='payment-confirmation'?t('due_no_saved_payment'):t('due_whatsapp_incomplete');}
    });
    host.addEventListener('click',event=>{
      const target=event.target;
      // Batch24 Due: banner Clear — sirf mohalla/priority saaf,
      // query aur sort barqarar, taake exact customer wahin
      // nazar aaye jisay dhoonda tha. Auto-clear kabhi nahi.
      if(target?.closest?.('[data-recovery-clear-exact-filters]')){
        recoveryShownLimit=100;
        recoveryFilter={...recoveryFilter,mohalla:'all',priority:'all'};
        const mohallaSelect=$('#recoveryMohallaFilter');if(mohallaSelect)mohallaSelect.value='all';
        document.querySelectorAll('[data-recovery-priority]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recoveryPriority==='all')));
        if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
        const firstCard=host.querySelector('.recovery-customer-card');
        if(firstCard)firstCard.focus();
        return;
      }
      if(target?.closest?.('[data-recovery-show-more]')){
        // Batch20 Due: focus follows the reveal — the new Show
        // More button while more remain, else the first newly
        // revealed card — instead of dropping to <body> when the
        // clicked button is re-created.
        const beforeCards=host.querySelectorAll('.recovery-customer-card').length;
        recoveryShownLimit+=100;
        if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
        const nextShowMore=host.querySelector('[data-recovery-show-more]');
        if(nextShowMore)nextShowMore.focus();
        else{
          const cards=host.querySelectorAll('.recovery-customer-card');
          const fresh=cards[beforeCards]||cards[cards.length-1];
          if(fresh)fresh.focus();
        }
        return;
      }
      // Batch22 Due: installation wasooli — rakam seedha
      // connectionFeeCollected mein, bill payment kabhi nahi.
      // Double-tap lock; ghalat/zyada rakam par kuch save nahi,
      // typed rakam screen par rehti hai.
      const installBtn=target?.closest?.('[data-recovery-install-collect]');
      if(installBtn){
        if(recoveryInstallSaving)return;
        const customerId=installBtn.dataset.recoveryInstallCollect;
        const card=installBtn.closest('.recovery-customer-card');
        const input=card?.querySelector('[data-recovery-install-input]');
        const row=lastRecoveryResult?.groups.flatMap(group=>group.customers)
          .find(item=>String(item.customerId)===String(customerId));
        // Batch24 Due: sakht parser — Urdu/comma qabool, '1e3'
        // aur '0.004' reject (pehle Number() 1e3 qabool karta
        // tha aur 0.004 round ho kar 0 par jhoota success toast
        // aata tha). Ghalat rakam par kuch save nahi, typed
        // rakam draft mein mehfooz rehti hai.
        const rawAmount=input?.value??'';
        recoveryInstallDraftByCustomer.set(String(customerId),rawAmount);
        const parsedAmount=parseRecoveryInstallAmount(rawAmount);
        if(!row||!parsedAmount.ok){
          if(typeof onToast==='function')onToast(t('due_install_collect_error'));
          input?.focus();
          return;
        }
        if(parsedAmount.cents>row.installationPendingCents){
          if(typeof onToast==='function')onToast(t('due_install_collect_over',null,{amount:formatAmount(row.installationPending)}));
          input?.focus();
          return;
        }
        recoveryInstallSaving=true;
        installBtn.disabled=true;
        try{
          const collected=(Math.round((row.installationCollected??0)*100)+parsedAmount.cents)/100;
          const result=applyInstallationPendingEdit(getState().customers,customerId,{paid:String(collected)});
          if(!result.ok)throw new Error(result.code);
          const next=updateCustomerProfile(getState(),result.savedId,{
            connectionFee:result.fee,connectionFeeCollected:result.collected
          });
          if(typeof onSaveState==='function')onSaveState(next);
          recoveryInstallDraftByCustomer.delete(String(customerId));
          if(typeof onToast==='function')onToast(t('due_install_collected_toast',null,{amount:formatAmount(parsedAmount.amount),pending:formatAmount(result.pending)}),{type:'success'});
          renderRecovery();
        }catch{
          if(typeof onToast==='function')onToast(t('due_install_collect_error'));
          installBtn.disabled=false;
        }finally{recoveryInstallSaving=false;}
        return;
      }
      const collectBtn=target?.closest?.('[data-recovery-collect]');
      if(collectBtn){
        // Batch26 Due: Collect due-now seam ke saath khulta hai —
        // suggested/payable sirf due bills + baqaya + charges;
        // aglay mahinay ka bill alag named satar hai jo sirf
        // advance tick par wasool hota hai, aur installation
        // baqaya Collect mein bill payment kabhi nahi banta.
        // A missing opener toasts instead of silently doing nothing.
        const collectRow=lastRecoveryResult?.groups.flatMap(group=>group.customers)
          .find(item=>String(item.customerId)===String(collectBtn.dataset.recoveryCollect))??null;
        if(typeof openCollect==='function')openCollect(collectBtn.dataset.recoveryCollect,{dueCollectSeam:recoveryCollectSeam(collectRow)});
        else if(typeof onToast==='function')onToast(t('due_collect_unavailable'));
        return;
      }
      const waadaBtn=target?.closest?.('[data-recovery-waada]');
      if(waadaBtn){
        if(typeof openWaadaDialog==='function')openWaadaDialog(waadaBtn.dataset.recoveryWaada);
        else if(typeof onToast==='function')onToast(t('due_waada_unavailable'));
        return;
      }
      const historyBtn=target?.closest?.('[data-open-recovery-customer]');
      if(historyBtn){openCustomer(historyBtn.dataset.openRecoveryCustomer);return;}
      const addPhoneBtn=target?.closest?.('[data-recovery-add-phone]');
      if(addPhoneBtn){
        recoveryPhoneEditing={customerId:addPhoneBtn.dataset.recoveryAddPhone,field:null,value:'',error:'',focusInput:true};
        if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
        return;
      }
      // Batch18 Due: edit a wrong number in place, prefilled —
      // replace only, never clear (empty save stays an error).
      const editPhoneBtn=target?.closest?.('[data-recovery-edit-phone]');
      if(editPhoneBtn){
        const editCustomer=getState().customers.find(item=>item.id===editPhoneBtn.dataset.recoveryEditPhone)??null;
        const editField=editPhoneBtn.dataset.recoveryEditField;
        recoveryPhoneEditing={customerId:editPhoneBtn.dataset.recoveryEditPhone,field:editField,value:String(editCustomer?.[editField]??''),error:'',focusInput:true};
        if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
        return;
      }
      const cancelBtn=target?.closest?.('[data-recovery-phone-cancel]');
      if(cancelBtn){cancelRecoveryPhone();return;}
      const saveBtn=target?.closest?.('[data-recovery-phone-save]');
      if(saveBtn){saveRecoveryPhone(saveBtn.dataset.recoveryPhoneSave);}
    });
  }
  function wireRecoveryFilterOnce() {
    const search=$('#recoverySearchInput');
    if(search&&!search.dataset.wiredRecoveryFilter){
      search.dataset.wiredRecoveryFilter='true';
      // Batch5 Due: 150ms trailing debounce (Sharafat 81 pattern) —
      // har harf par poora filter render nahi, fire-time value parho.
      search.addEventListener('input',()=>{if(recoverySearchTimer)clearTimeout(recoverySearchTimer);recoverySearchTimer=setTimeout(()=>{recoverySearchTimer=null;recoveryShownLimit=100;recoveryFilter.query=search.value??'';if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);},150);});
    }
    const mohalla=$('#recoveryMohallaFilter');
    if(mohalla&&!mohalla.dataset.wiredRecoveryFilter){
      mohalla.dataset.wiredRecoveryFilter='true';
      mohalla.addEventListener('change',()=>{flushRecoverySearch();recoveryShownLimit=100;recoveryFilter.mohalla=mohalla.value;if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);});
    }
    const pills=$('#recoveryPriorityPills');
    if(pills&&!pills.dataset.wiredRecoveryFilter){
      pills.dataset.wiredRecoveryFilter='true';
      pills.addEventListener('click',event=>{
        const pill=event.target?.closest?.('[data-recovery-priority]');if(!pill)return;
        flushRecoverySearch();recoveryShownLimit=100;recoveryFilter.priority=pill.dataset.recoveryPriority;
        pills.querySelectorAll('[data-recovery-priority]').forEach(button=>button.setAttribute('aria-pressed',String(button===pill)));
        if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
      });
    }
  }
  function wireRecoverySortClearOnce() {
    const sort=$('#recoverySortSelect');
    if(sort&&!sort.dataset.wiredRecoveryFilter){
      sort.dataset.wiredRecoveryFilter='true';
      sort.addEventListener('change',()=>{flushRecoverySearch();recoveryShownLimit=100;recoveryFilter.sort=sort.value;if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);});
    }
    const clear=$('#recoveryClearFilters');
    if(clear&&!clear.dataset.wiredRecoveryFilter){
      clear.dataset.wiredRecoveryFilter='true';
      clear.addEventListener('click',()=>{
        if(recoverySearchTimer){clearTimeout(recoverySearchTimer);recoverySearchTimer=null;}
        recoveryShownLimit=100;recoveryFilter={query:'',mohalla:'all',priority:'all',sort:'priority'};
        const search=$('#recoverySearchInput');if(search)search.value='';
        const mohalla=$('#recoveryMohallaFilter');if(mohalla)mohalla.value='all';
        if(sort)sort.value='priority';
        document.querySelectorAll('[data-recovery-priority]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recoveryPriority==='all')));
        if(lastRecoveryResult)renderRecoveryGroups(lastRecoveryResult);
      });
    }
  }
  function renderRecovery() {
    const host=$('#duesRecoveryGroups');if(!host)return;
    // Batch26 Due: re-render (Bill/Package Reminder waada ya
    // phone badalnay ke baad) search/filter closure mein pehle
    // se mehfooz hain; scroll bhi wahin rehta hai jahan Chief
    // thay — card taaza, jagah wahi.
    const recoveryScrollY=typeof window!=='undefined'&&Number.isFinite(window.scrollY)?window.scrollY:null;
    const state=getState(),referenceDate=new Date();
    const result=buildSmartDuesRecovery(state,referenceDate,null,recoveryChargesByCustomer(state,loadTickets(),referenceDate));
    lastRecoveryResult=result;
    lastRecoveryShared=null;
    // Batch11 Due: formula renders via t('due_formula'); the model
    // formula stays English-canonical and is the fallback until the
    // key lands (t returns the key itself when absent).
    // Batch15 Due: the Due screen always passes a charges map, so
    // the formula names charges (due_formula_charges); the model
    // formula is the fallback until the key lands.
    const dueFormula=t('due_formula_charges');
    setText('#recoveryFormula',`${dueFormula==='due_formula_charges'?result.formula:dueFormula} ${t('due_formula_total',null,{amount:formatAmount(result.totalRecoverable),count:result.totalCustomers})}`);
    const summary=$('#recoverySummaryBar');
    // Batch22 Due: summary hisay — arrears + current + next month
    // + installation === pending kul. Next/install stats sirf
    // jab rakam ho (empty hidden); unknown collected ginna jata
    // hai, kul mein kabhi nahi.
    // Batch28 Due: upcoming boost bhi apna summary hissa hai —
    // arrears + current + next + installation + upcoming === kul.
    const summaryUpcomingLabel=(()=>{const text=t('due_summary_upcoming_boost_all');return text==='due_summary_upcoming_boost_all'?'Upcoming boost (all)':text;})();
    if(summary)summary.innerHTML=`<div class="recovery-summary-stat"><span>${escapeHtml(t('due_summary_pending_all'))}</span><strong>${escapeHtml(formatAmount(result.totalRecoverable))}</strong><span class="recovery-summary-customers">${escapeHtml(t('due_summary_customers',null,{count:result.totalCustomers}))}</span></div><div class="recovery-summary-stat"><span>${escapeHtml(t('due_summary_arrears_all'))}</span><strong>${escapeHtml(formatAmount(result.totalArrears))}</strong></div><div class="recovery-summary-stat"><span>${escapeHtml(t('due_summary_current_all',null,{month:dueMonthLabel(result.asOf.slice(0,7))}))}</span><strong>${escapeHtml(formatAmount(result.totalCurrentMonth))}</strong></div>${result.totalNextMonthCents>0?`<div class="recovery-summary-stat"><span>${escapeHtml(t('due_summary_next_all'))}</span><strong>${escapeHtml(formatAmount(result.totalNextMonth))}</strong></div>`:''}${result.totalUpcomingBoostCents>0?`<div class="recovery-summary-stat"><span>${escapeHtml(summaryUpcomingLabel)}</span><strong>${escapeHtml(formatAmount(result.totalUpcomingBoost))}</strong></div>`:''}${result.totalInstallationCents>0||result.totalInstallationUnknownCount>0?`<div class="recovery-summary-stat"><span>${escapeHtml(t('due_summary_install_all'))}</span><strong>${escapeHtml(formatAmount(result.totalInstallation))}</strong>${result.totalInstallationUnknownCount>0?`<span class="recovery-summary-customers">${escapeHtml(t('due_summary_install_unknown',null,{count:result.totalInstallationUnknownCount}))}</span>`:''}</div>`:''}`;
    wireRecoveryFilterOnce();
    wireRecoverySortClearOnce();
    renderRecoveryMohallaOptions(result);
    wireRecoveryGroupsOnce();
    renderRecoveryGroups(result);
    if(recoveryScrollY!==null&&window.scrollY!==recoveryScrollY)window.scrollTo(0,recoveryScrollY);
  }
  function renderSmartAlerts() {
    const host=$('#smartAlertsList');if(!host)return;
    const result=buildSmartAlerts(getState(),new Date());
    setText('#smartAlertsSummary',`${result.alerts.length} alert${result.alerts.length===1?'':'s'} · checked ${formatHisaabDate(result.asOf)}`);
    const alertMarkup=result.alerts.map(row=>`<article class="smart-alert-card smart-alert-${escapeHtml(row.severity)}"><div class="smart-alert-heading"><strong>${escapeHtml(row.title)}</strong><span>${row.severity==='warning'?'Attention':'Trend'}</span></div><p>${row.detailLead?`<strong>${escapeHtml(row.detailLead)}</strong> `:''}${escapeHtml(row.detail)}</p>${row.customerId?`<button class="secondary-button" type="button" data-open-smart-alert-customer="${escapeHtml(row.customerId)}">Open billing history for ${escapeHtml(row.customerName)}</button>`:''}</article>`).join('');
    const unavailableMarkup=result.insufficient.length?`<details class="smart-alert-rule-details" aria-label="Comparisons with insufficient history"><summary>Some comparisons need more local history (${result.insufficient.length})</summary><ul>${result.insufficient.map(row=>`<li>${escapeHtml(row.note)}</li>`).join('')}</ul></details>`:'';
    const clearChecks=result.checks.filter(row=>row.status==='clear'&&row.note);
    const clearChecksMarkup=clearChecks.length?`<details class="smart-alert-rule-details"><summary>Show checks below their alert threshold (${clearChecks.length})</summary><ul>${clearChecks.map(row=>`<li>${escapeHtml(row.note)}</li>`).join('')}</ul></details>`:'';
    const clearMarkup=result.allClear?'<p class="empty-state">No alert threshold is currently met. The checks use only saved local ledger entries.</p>':'';
    host.innerHTML=`${alertMarkup}${unavailableMarkup}${clearChecksMarkup}${clearMarkup}<p class="smart-alert-footnote">${escapeHtml(result.manualStatusNote)}</p>`;
    host.querySelectorAll('[data-open-smart-alert-customer]').forEach(button=>button.addEventListener('click',()=>openCustomer(button.dataset.openSmartAlertCustomer)));
  }
  function refresh() {
    renderCommand();renderClosings();renderComparison();renderBusinessHealthScore();renderIspInsights();renderAreaBreakdowns();renderRankings();renderRecovery();renderSmartAlerts();syncAreaNetworkTabs();
  }

  // Pucho + Profile Header Polish — the panel is collapsed by default into
  // a 1-line bar (markup: #ownerCommandToggle + #ownerCommandBody hidden).
  // The collapsed state lives in the DOM (hidden attribute + aria-expanded);
  // it is in-memory only and never persisted — refresh() must not touch it.
  const ownerPanel = $('#ownerCommandCenter');
  const ownerToggle = $('#ownerCommandToggle');
  const ownerBody = $('#ownerCommandBody');
  const setOwnerExpanded = (expanded) => {
    if (!ownerPanel || !ownerToggle || !ownerBody) return;
    ownerBody.hidden = !expanded;
    ownerToggle.setAttribute('aria-expanded', String(expanded));
    ownerPanel.classList.toggle('is-expanded', expanded);
    // Voice controls hide again when the panel collapses, so the next
    // expand starts disarmed (the dropdown + note only show when armed).
    if (!expanded) ownerPanel.classList.remove('voice-armed');
  };
  ownerToggle?.addEventListener('click', () => setOwnerExpanded(ownerBody?.hidden !== false));
  // The #/assistant route (screen-router.js) expands through this — the
  // panel must never be opened by removing or moving nodes.
  if (typeof window !== 'undefined') window.expandOwnerCommandCenter = () => setOwnerExpanded(true);

  $('#ownerCommandForm')?.addEventListener('submit',event=>{event.preventDefault();lastQuery=$('#ownerCommandInput').value;renderCommand(lastQuery);});
  // Owner 5-part fix: the twelve Pucho catalogue questions are
  // rendered as clickable chips inside the unified card (the catalogue
  // used to be a static bullet list in the analytics Pucho section).
  // A chip fills the one input with the question's full title and
  // runs it — the exact-title rule in renderCommand routes it to the
  // Pucho engine, so tapping never needs typing.
  const catalogueEl=$('#puchoCatalogue');
  if(catalogueEl) catalogueEl.innerHTML=puchoCatalogueHtml();
  // Pucho + Profile Header Polish — the two morning-queue buttons join the
  // 12 catalogue chips in the same 2-row strip (the user's 14 = 12 + 2).
  // They keep their ids, so bindUnifiedCenterPucho (app.js) still finds
  // them; the now-empty queue row is removed.
  const chipsGrid = catalogueEl?.querySelector('.owner-suggestion-chips');
  const queueRow = document.getElementById('puchoQueueBtn')?.parentElement;
  if (chipsGrid && queueRow) {
    for (const button of [...queueRow.querySelectorAll('#puchoQueueBtn, #puchoQueueExportBtn')]) chipsGrid.append(button);
    queueRow.remove();
  }
  // Owner Assistant restore: two pinned chips lead the strip — the spec's
  // other two one-tap questions already exist as catalogue chips
  // (total_dues, collections), so they are not duplicated here. The pinned
  // chips carry data-pucho-question like the catalogue chips, so the same
  // delegated click handler runs them through renderCommand: neither
  // question is a catalogue title, so the owner engine answers both
  // ('This month profit' → monthly-profit, 'Who has the highest
  // outstanding?' → top-defaulters). Plain strings, like the catalogue
  // titles — no i18n keys and no PUCHO_QUESTIONS entries.
  const pinnedChips = [
    { label: 'This month profit', question: 'This month profit' },
    { label: 'Top defaulters', question: 'Who has the highest outstanding?' }
  ];
  if (chipsGrid) {
    const pinnedButtons = pinnedChips.map(chip => {
      const button = document.createElement('button');
      button.className = 'secondary-button owner-suggestion-chip pucho-chip';
      button.type = 'button';
      button.setAttribute('data-pucho-question', chip.question);
      button.textContent = chip.label;
      return button;
    });
    chipsGrid.prepend(...pinnedButtons);
  }
  catalogueEl?.addEventListener('click',event=>{
    const chip=event.target.closest('[data-pucho-question]'); if(!chip)return;
    const question=chip.getAttribute('data-pucho-question');
    const input=$('#ownerCommandInput'); if(input) input.value=question;
    lastQuery=question; renderCommand(question);
  });
  $('#performanceExplainForm')?.addEventListener('submit',event=>{
    event.preventDefault();const host=$('#performanceExplanation');
    try{const a=$('#compareMonthA').value,b=$('#compareMonthB').value,result=explainBusinessPerformance(getState(),$('#performanceMetric').value,a,b,new Date());const drivers=result.drivers.map(row=>`<li>${escapeHtml(row.name)}: ${row.change>0?'+':''}${escapeHtml(formatAmount(row.change))}${row.percentImpact===null?'':` · ${row.percentImpact>0?'+':''}${row.percentImpact}% of net change`}</li>`).join('');host.innerHTML=`<p>${escapeHtml(result.explanation)}</p><p class="chart-caption">${escapeHtml(result.basis??'Only available saved figures are compared; no outside causes are inferred.')}</p>${drivers?`<ul>${drivers}</ul>`:'<p>No measurable contributing rows are available for these months.</p>'}`;}catch(error){host.textContent=error.message;}
  });
  ['#compareMonthA','#compareMonthB'].forEach(selector=>$(selector)?.addEventListener('change',renderComparison));
  ['#rankingType','#rankingMonth','#rankingArea','#rankingPackage','#rankingStatus'].forEach(selector=>$(selector)?.addEventListener('change',()=>{rankingsShowAll=false;renderRankings();}));
  $('#ownerVoiceButton')?.addEventListener('click',async()=>{
    // Pucho + Profile Header Polish — first mic tap arms voice mode: the
    // language dropdown + status note stay hidden until armed, so they
    // never take a row in the panel. Arming happens before the
    // availability check so unsupported-browser messages are visible too.
    ownerPanel?.classList.add('voice-armed');
    const status=$('#ownerVoiceStatus'),Constructor=window.SpeechRecognition??window.webkitSpeechRecognition,language=$('#ownerVoiceLanguage').value;
    if(!Constructor||typeof Constructor.available!=='function'){status.textContent='Local speech recognition is not supported in this browser. Typed English, Roman Urdu and Urdu commands still work.';return;}
    try{
      const availability=await Constructor.available({langs:[language],processLocally:true});
      if(availability!=='available'){status.textContent=`An installed local ${language} speech model is not available (${availability}). No model was downloaded and no online speech fallback was used; type your command instead.`;return;}
      const recognition=new Constructor();
      if(!('processLocally' in recognition)){status.textContent='This browser cannot guarantee on-device speech recognition. Type your command instead.';return;}
      recognition.processLocally=true;recognition.lang=language;recognition.continuous=false;recognition.interimResults=false;
      status.textContent='Listening with the installed local speech model. Review the recognized text, then tap Ask.';
      recognition.onresult=event=>{const transcript=event.results?.[0]?.[0]?.transcript??'';$('#ownerCommandInput').value=transcript;status.textContent='Voice text ready. Review it and tap Ask; it will not run or change data automatically.';};
      recognition.onerror=event=>{status.textContent=`Local voice input stopped (${event.error||'recognition error'}). Typed commands remain available.`;};
      recognition.onend=()=>{if(status.textContent.startsWith('Listening'))status.textContent='No voice text captured. You can type a command instead.';};
      recognition.start();
    }catch{status.textContent='On-device speech could not start. No cloud fallback was used; type your command instead.';}
  });
  $('#mobileMoreButton')?.addEventListener('click',()=>{
    const menu=$('#mobileMoreMenu'),open=menu.hidden;
    menu.hidden=!open;
    $('#mobileMoreButton').setAttribute('aria-expanded',String(open));
    if(open){
      document.querySelectorAll('[data-mobile-nav]').forEach(item=>item.setAttribute('aria-current',item.id==='mobileMoreButton'?'page':'false'));
      try{history.pushState({view:'more'},'','#more');}catch{}
    } else {
      const cur=document.body.dataset.screen||'home';
      const act=cur==='transactions'?'collection':cur==='reports'?'dues':cur==='customers'?'customers':'home';
      document.querySelectorAll('[data-mobile-nav]').forEach(item=>item.setAttribute('aria-current',item.dataset.mobileNav===act?'page':'false'));
    }
  });
  document.querySelectorAll('[data-mobile-nav]').forEach(button=>button.addEventListener('click',()=>{
    const action=button.dataset.mobileNav;
    if(action==='more'){return;}
    $('#mobileMoreMenu').hidden=true;$('#mobileMoreButton').setAttribute('aria-expanded','false');
    document.querySelectorAll('[data-mobile-nav]').forEach(item=>item.setAttribute('aria-current',item===button?'page':'false'));
    if(action==='home'){switchView('customers');document.querySelectorAll('[data-mobile-nav]').forEach(item=>item.setAttribute('aria-current',item===button?'page':'false'));$('#billingDashboard').scrollIntoView({behavior:'smooth',block:'start'});if(window.location.hash!=='#home')try{history.pushState({view:'home'},'','#home');}catch{}}
    else if(action==='customers'){switchView('customers');$('#customersView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='collection'){if(window.quickCollectModalController?.open){window.quickCollectModalController.open();}else{switchView('transactions');$('#transactionsView').scrollIntoView({behavior:'smooth',block:'start'});}}
    else if(action==='dues'){if(window.screenRouter?.go){window.screenRouter.go('recovery');}else{switchView('reports');$('#duesRecoveryPanel').scrollIntoView({behavior:'smooth',block:'start'});}}
    else if(action==='reports'){switchView('reports');$('#billingReportsView').scrollIntoView({behavior:'smooth',block:'start'});}
  }));
  document.querySelectorAll('[data-mobile-more]').forEach(button=>button.addEventListener('click',()=>{
    const action=button.dataset.mobileMore;$('#mobileMoreMenu').hidden=true;$('#mobileMoreButton').setAttribute('aria-expanded','false');
    document.querySelectorAll('[data-mobile-more]').forEach(item=>item.setAttribute('aria-current',item===button?'page':'false'));
    if(action==='customers'){switchView('customers');$('#customersView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='collection'){if(window.quickCollectModalController?.open){window.quickCollectModalController.open();}else{switchView('transactions');$('#transactionsView').scrollIntoView({behavior:'smooth',block:'start'});}}
    else if(action==='bills'||action==='reports'){switchView('reports');if(typeof renderMonthlyReport==='function')renderMonthlyReport();$('#billingReportsView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='backup'){const p=$('#backupControls');if(p){p.hidden=false;$('#backupControlsToggle')?.setAttribute('aria-expanded','true');p.scrollIntoView({behavior:'smooth',block:'center'});}}
    else if(action==='assistant'){switchView('customers');setOwnerExpanded(true);$('#ownerCommandCenter').scrollIntoView({behavior:'smooth',block:'center'});}
    else if(action==='alerts'){switchView('reports');$('#smartAlertsPanel').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='recovery'){switchView('reports');$('#duesRecoveryPanel').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='analytics'){switchView('analytics');renderAnalytics();$('#analyticsView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='inventory'){switchView('inventory');renderInventory();$('#inventoryView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='installations'){switchView('installations');renderInstallations();$('#installationsView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='expenses'){switchView('expenses');renderExpenses();$('#expensesView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='loans'){switchView('loans');renderLoans();$('#loanView').scrollIntoView({behavior:'smooth',block:'start'});}
    else if(action==='daily-closing'){const modal=$('#dailyClosingModal');if(modal?.showModal)modal.showModal();}
    else if(action==='field-tools'){const modal=$('#fieldToolsModal');if(modal?.showModal)modal.showModal();else try{window.location.hash='#/field-tools';}catch{}}
  }));
  // #278: the Operations & Intelligence tiles live inside the More menu now; choosing one closes the menu, like any other menu entry.
  document.querySelectorAll('#mobileMoreMenu .quick-action-tile').forEach(tile=>tile.addEventListener('click',()=>{
    $('#mobileMoreMenu').hidden=true;$('#mobileMoreButton').setAttribute('aria-expanded','false');
  }));
  document.addEventListener('click', (e) => {
    const menu = $('#mobileMoreMenu');
    const btn = $('#mobileMoreButton');
    if (menu && !menu.hidden && !menu.contains(e.target) && !btn?.contains(e.target)) {
      menu.hidden = true;
      btn?.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const menu = $('#mobileMoreMenu');
      if (menu && !menu.hidden) {
        menu.hidden = true;
        $('#mobileMoreButton')?.setAttribute('aria-expanded', 'false');
      }
    }
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
      const menu = $('#mobileMoreMenu');
      if (menu && !menu.hidden) {
        menu.hidden = true;
        $('#mobileMoreButton')?.setAttribute('aria-expanded', 'false');
      }
    });
  }
  // Area Analytics 6-tab bar: one-time wiring, guarded against
  // double-wiring — the dashboard render re-runs often, but the bar is
  // wired once. The sync itself runs on every refresh() + renderAnalytics.
  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    const areaNetworkBar = document.querySelector('.area-network-tabs');
    if (areaNetworkBar && !areaNetworkBar.dataset.areaNetworkWired) {
      areaNetworkBar.dataset.areaNetworkWired = '1';
      areaNetworkBar.querySelectorAll('[data-area-network-tab-btn]').forEach((btn) => btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-area-network-tab-btn');
        if (!tab || tab === areaNetworkTab) return;
        areaNetworkTab = tab;
        syncAreaNetworkTabs();
      }));
    }
  }
  refresh();
  return {refresh};
}
