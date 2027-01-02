// HD WhatsApp Bill Reminder Image Generator + Monthly Reminder Tracker
// (owner spec 2026-12-17). Offline-first: the monthly counter lives on
// the customer record in the local ledger
// (customer.billReminders[YYYY-MM]) and resets by key each new billing
// month. The shareable card reuses the HD receipt pipeline shape
// (pure model -> pure layout commands -> canvas render -> PNG blob ->
// navigator.share with a download fallback), styled Royal Purple +
// Emerald with Bold Urdu Nastaliq, escalating purple -> amber -> red.
//
// Count rule (spec): the counter increments ONLY on a completed Share
// or on Done — never on opening the modal, never on Close.
import { RECEIPT_SUPPORT_LINE, SAAD_SUPPORT_NUMBERS } from './receipt-terms.js';
import { getDigitalPaymentsSettings } from './digital-payments-settings.js';
import { BUILTIN_BILL_REMINDER_STYLES, computeStyledBillReminderLayout, loadBillReminderDesigns, saveBillReminderDesigns, resolveBillReminderStyle, sectionPrefsForStyle, upsertBillReminderTemplate, deleteBillReminderTemplate, setDefaultBillReminderStyle, resetBillReminderDesignToClassic, setBillReminderSectionPref, sanitizeBillReminderTemplate, BILL_REMINDER_PILL_COLOURS, billReminderPillWidth } from './bill-reminder-design.js';
export { BUILTIN_BILL_REMINDER_STYLES } from './bill-reminder-design.js';
import { sanitizeBillReminders, billReminderRecord, billReminderCount, nextBillReminderStage, recordBillReminderSent, billReminderMonthKey, billReminderStatusPillHtml, billReminderButtonMarkup, reminderCountBadgeHtml, reminderBadgeTone, escapeReminderHtml, truthyFlag } from './bill-reminder-tracker.js';
export { sanitizeBillReminders, billReminderRecord, billReminderCount, nextBillReminderStage, recordBillReminderSent, billReminderMonthKey, billReminderStatusPillHtml, billReminderButtonMarkup, reminderCountBadgeHtml, reminderBadgeTone, escapeReminderHtml };

export const BILL_REMINDER_WIDTH = 1600; // receipt jaisi HD (PNG_RECEIPT_WIDTH)
const BILL_REMINDER_DESIGN_WIDTH = 1080;
const BILL_REMINDER_SCALE = BILL_REMINDER_WIDTH / BILL_REMINDER_DESIGN_WIDTH;
export const BILL_REMINDER_MIME = 'image/png';
// Published support contact lives only in receipt-terms.js (privacy
// ratchet); derive the number, never re-type it.
export const BILL_REMINDER_HELPLINE = SAAD_SUPPORT_NUMBERS[0] ?? '';
// Chief 2027-01-02: Saad ka doosra number bhi, purana barqarar.
export const BILL_REMINDER_HELPLINE_2 = SAAD_SUPPORT_NUMBERS[1] ?? '';
// Owner tasheeh 2026-12-18: do alag hisay — internet kharab ho to
// Saad (number receipt-terms se), bill ki maloomat/jama karwana ho
// to Aqib Abbasi (number Digital Payments settings se, default wahi
// jo Package Reminder par hai; number yahan dobara nahi likha jata,
// privacy ratchet). Urdu salees aur durust, amla check shuda.
export const BILL_REMINDER_SUPPORT_LINE = 'انٹرنیٹ خراب ہونے کی صورت میں سعد سے رابطہ کریں';
export const BILL_REMINDER_BILLING_LINE = 'بل کی معلومات یا بل جمع کروانے کے لیے عاقب عباسی سے رابطہ کریں';
export const BILL_REMINDER_PAYMENT_LINE = 'ایزی پیسہ یا جیز کیش میں رقم بھیجی جا سکتی ہے';
export function billReminderBillingNumber(settings = null) {
  const resolved = settings && typeof settings === 'object' && !Array.isArray(settings)
    ? settings : getDigitalPaymentsSettings();
  const fallback = getDigitalPaymentsSettings(null);
  return String(resolved.packageReminderAccountNumber ?? '').trim()
    || fallback.packageReminderAccountNumber;
}
const formatPKR = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Not set';
  return `PKR ${new Intl.NumberFormat('en-PK', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount)}`;
};

/**
 * Phone resolution for the reminder flow. Mirrors
 * normalizePakistaniWhatsAppPhone (form-validation.js) acceptance
 * rules exactly — that module imports core.js, which imports this
 * module, so the rules are restated here (same precedent as core's
 * usableWhatsAppDigits) and cross-checked in tests.
 */
export function normalizeBillReminderPhone(value) {
  // Urdu/Arabic-Indic digits pasted from a chat must resolve the
  // same as ASCII digits instead of failing as an invalid number.
  const raw = String(value ?? '').trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const digits = raw.replace(/\D/g, '');
  let intlDigits = '';
  if (digits.startsWith('0092') && digits.length === 14) intlDigits = digits.slice(2);
  else if (digits.startsWith('92') && digits.length === 12) intlDigits = digits;
  else if (digits.startsWith('03') && digits.length === 11) intlDigits = '92' + digits.slice(1);
  else if (digits.startsWith('3') && digits.length === 10) intlDigits = '92' + digits;
  else if (digits.length >= 10 && digits.length <= 15 && !digits.startsWith('0')) intlDigits = digits;
  if (intlDigits.startsWith('92')) {
    if (intlDigits.length !== 12 || !intlDigits.startsWith('923')) {
      return { valid: false, intlDigits: '', formattedPhone: raw, error: 'Pakistani mobile numbers must be 11 digits starting with 03 (e.g. 0300 1234567)' };
    }
  } else if (!intlDigits || intlDigits.length < 10) {
    return { valid: false, intlDigits: '', formattedPhone: raw, error: 'Invalid phone number format' };
  }
  const formattedPhone = intlDigits.startsWith('92') ? `+92 ${intlDigits.slice(2, 5)} ${intlDigits.slice(5)}` : `+${intlDigits}`;
  return { valid: true, intlDigits, formattedPhone, error: '' };
}

/** WhatsApp target for a customer: dedicated WhatsApp number wins,
 *  primary phone is the fallback (whatsappPhoneFor seam semantics). */
export function billReminderPhoneState(customer) {
  for (const field of ['whatsappPhone', 'phone']) {
    const norm = normalizeBillReminderPhone(customer?.[field]);
    if (norm.valid) return { hasPhone: true, field, ...norm };
  }
  return { hasPhone: false, field: 'phone', valid: false, intlDigits: '', formattedPhone: '', error: '' };
}

// Batch22 Due: the reminder breakdown — every hisa behind the
// default amount, named. Parts are sanitized to exact cents;
// damaged/negative parts read as zero, never throw. The lines
// print only when the parts still add up to the amount on the
// card, so a pencil-edited amount never wears a stale breakdown.
const reminderPartCents = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
// Asal calendar tareekh hi satar par aati hai — Feb31
// jhooti tareekh kabhi nahi chhapti.
const reminderDateKey = (value) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value ?? '')) return null;
  const [y, m, d] = value.split('-').map(Number);
  const built = new Date(Date.UTC(y, m - 1, d));
  return built.getUTCFullYear() === y && built.getUTCMonth() === m - 1
    && built.getUTCDate() === d ? value : null;
};
export function sanitizeBillReminderBreakdown(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const futureBillCents = reminderPartCents(raw.futureBill);
  const billDuesCents = reminderPartCents(raw.billDues);
  const dueBillDuesCents = raw.dueBillDues !== undefined
    ? reminderPartCents(raw.dueBillDues)
    : Math.max(0, billDuesCents - futureBillCents);
  // Batch32 Due: upcoming boost bhi named hissa hai — pehle
  // sanitize usay gira deta tha, parts ka jama kul se kam
  // rehta tha aur saari breakdown satrein ghayab ho jati
  // theen. Ab upcoming hissa jama mein hai, har boost apni
  // start tareekh ke saath hai.
  const upcomingBoosts = (Array.isArray(raw.upcomingBoosts) ? raw.upcomingBoosts : [])
    .map((entry) => ({
      boostId: typeof entry?.boostId === 'string' ? entry.boostId : '',
      startDate: reminderDateKey(entry?.startDate),
      amountCents: reminderPartCents(entry?.amount)
        || (Number.isFinite(Number(entry?.amountCents)) && Number(entry.amountCents) > 0
          ? Math.round(Number(entry.amountCents)) : 0)
    }))
    .filter((entry) => entry.amountCents > 0)
    .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  const parts = {
    dueBillDuesCents,
    futureBillCents,
    manualBaqayaCents: reminderPartCents(raw.manualBaqaya),
    ticketChargesCents: reminderPartCents(raw.ticketCharges),
    boostChargesCents: reminderPartCents(raw.boostCharges),
    upcomingBoostCents: reminderPartCents(raw.upcomingBoost),
    installationPendingCents: reminderPartCents(raw.installationPending)
  };
  const partsCents = Object.values(parts).reduce((sum, v) => sum + v, 0);
  const totalCents = raw.total !== undefined && Number.isFinite(Number(raw.total))
    ? Math.max(0, Math.round(Number(raw.total) * 100)) : partsCents;
  return {
    ...parts,
    partsCents,
    totalCents,
    total: totalCents / 100,
    futureMonth: /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.futureMonth ?? '') ? raw.futureMonth : null,
    futureDueDate: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(raw.futureDueDate ?? '') ? raw.futureDueDate : null,
    upcomingBoosts,
    upcomingBoostStartDate: reminderDateKey(raw.upcomingBoostStartDate)
      ?? upcomingBoosts[0]?.startDate ?? null,
    futureBills: (Array.isArray(raw.futureBills) ? raw.futureBills : [])
      .map((entry) => ({
        month: /^\d{4}-(0[1-9]|1[0-2])$/.test(entry?.month ?? '') ? entry.month : null,
        balanceCents: reminderPartCents(entry?.balance),
        dueDate: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(entry?.dueDate ?? '') ? entry.dueDate : null
      }))
      .filter((entry) => entry.month && entry.balanceCents > 0)
  };
}
export function billReminderBreakdownLines(breakdown, amount) {
  const clean = sanitizeBillReminderBreakdown(breakdown);
  if (!clean) return [];
  const amountCents = Math.round(Math.max(0, Number(amount) || 0) * 100);
  if (clean.partsCents !== amountCents || amountCents <= 0) return [];
  const futureNamed = clean.futureBills.length > 1
    && clean.futureBills.reduce((sum, entry) => sum + entry.balanceCents, 0) === clean.futureBillCents
    ? clean.futureBills.map((entry) => [entry.balanceCents,
      `Next month bill (${billReminderMonthLabel(entry.month)}) / اگلے مہینے کا بل${entry.dueDate ? ` — due ${billReminderFormatDateKey(entry.dueDate)}` : ''}`])
    : [[clean.futureBillCents, `Next month bill${clean.futureMonth ? ` (${billReminderMonthLabel(clean.futureMonth)})` : ''} / اگلے مہینے کا بل${clean.futureDueDate ? ` — due ${billReminderFormatDateKey(clean.futureDueDate)}` : ''}`]];
  // Har upcoming boost apni tareekh ke saath (list ka jama
  // kul hisay se milay to wohi satrein; na milay to ek satar
  // kul ki, tareekh andazay se kabhi nahi banti).
  const upcomingNamed = clean.upcomingBoosts.length
    && clean.upcomingBoosts.reduce((sum, entry) => sum + entry.amountCents, 0)
      === clean.upcomingBoostCents
    ? clean.upcomingBoosts.map((entry) => [entry.amountCents,
      `Upcoming boost / آنے والا بوسٹ${entry.startDate ? ` — starts ${billReminderFormatDateKey(entry.startDate)}` : ''} — not due yet / ابھی واجب نہیں`])
    : [[clean.upcomingBoostCents,
      `Upcoming boost / آنے والا بوسٹ${clean.upcomingBoostStartDate ? ` — starts ${billReminderFormatDateKey(clean.upcomingBoostStartDate)}` : ''} — not due yet / ابھی واجب نہیں`]];
  const named = [
    [clean.dueBillDuesCents, 'Bill dues / بل بقایا'],
    ...futureNamed,
    [clean.manualBaqayaCents, 'Manual baqaya / دستی بقایا'],
    [clean.ticketChargesCents, 'Ticket charges / ٹکٹ چارجز'],
    [clean.boostChargesCents, 'Boost charges / بوسٹ چارجز'],
    ...upcomingNamed,
    [clean.installationPendingCents, 'Installation baqaya / انسٹالیشن بقایا']
  ].filter(([cents]) => cents > 0);
  // A lone bill line adds nothing the hero amount does not say.
  if (named.length === 1 && clean.dueBillDuesCents === amountCents) return [];
  return named.map(([cents, label]) => `${label}: ${formatPKR(cents / 100)}`);
}

/** wa.me draft URL (never auto-sent) or '' when no usable number. */
export function billReminderWhatsAppUrl(customer, amount = 0, breakdown = null) {
  if (!customer || truthyFlag(customer.archived)) return '';
  const state = billReminderPhoneState(customer);
  if (!state.hasPhone) return '';
  const due = Number(amount);
  const safeDue = Number.isFinite(due) ? Math.max(0, due) : 0;
  const lines = billReminderBreakdownLines(breakdown, safeDue);
  const msg = `اسلام علیکم جناب، برائے مہربانی اپنا بقایا بل ${formatPKR(safeDue)} ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ`
    + (lines.length ? `\n${lines.join('\n')}` : '');
  return `https://wa.me/${state.intlDigits}?text=${encodeURIComponent(msg)}`;
}

export const BILL_REMINDER_STAGES = Object.freeze({
  1: Object.freeze({
    stage: 1,
    label: '1st Reminder',
    badge: '🔔 1st Reminder / پہلی یاد دہانی',
    headerFrom: '#2e1065',
    headerTo: '#4c1d95',
    accent: '#4c1d95',
    urdu: 'السلام علیکم! آپ کا ماہانہ انٹرنیٹ بل واجب الادا ہے۔ برائے مہربانی یکم سے پانچ تاریخ کے درمیان ادائیگی کر دیں تاکہ سروس بلا تعطل جاری رہے۔ شکریہ'
  }),
  2: Object.freeze({
    stage: 2,
    label: '2nd Reminder',
    badge: '⚠️ 2nd Reminder / دوسری یاد دہانی',
    headerFrom: '#9a3412',
    headerTo: '#c2410c',
    accent: '#c2410c',
    urdu: 'السلام علیکم! یہ دوسری یاد دہانی ہے کہ آپ کا انٹرنیٹ بل ابھی تک واجب الادا ہے۔ برائے مہربانی جلد از جلد ادائیگی کر دیں تاکہ سروس متاثر نہ ہو۔ شکریہ'
  }),
  3: Object.freeze({
    stage: 3,
    label: 'Last Reminder',
    badge: '🚨 Last Reminder / آخری یاد دہانی',
    headerFrom: '#991b1b',
    headerTo: '#dc2626',
    accent: '#dc2626',
    urdu: 'آخری یاد دہانی: آپ کا انٹرنیٹ بل ابھی تک ادا نہیں ہوا۔ ادائیگی نہ ہونے کی صورت میں انٹرنیٹ سروس عارضی طور پر بند کی جا سکتی ہے۔ برائے مہربانی فوری ادائیگی کریں۔ شکریہ'
  })
});

/** Current due balance. The ledger maths is injected by app.js so
 * this module stays out of the core import cycle (SISP-190
 * ratchet). Batch22 Due: the injected breakdown is the Due card's
 * own scorer row (bill + manual + ticket/boost charges map +
 * installation baqaya), so the reminder default equals the card
 * total to the cent — the old whole-rupee rounding is gone. */
export function billReminderDueBreakdown(state, customer, month = billReminderMonthKey(), deps = {}) {
  if (!customer || truthyFlag(customer.archived)) return null;
  if (typeof deps.dueBreakdown === 'function') {
    try { return sanitizeBillReminderBreakdown(deps.dueBreakdown(state, customer, month)); }
    catch { return null; }
  }
  return null;
}
export function billReminderDueAmount(state, customer, month = billReminderMonthKey(), deps = {}) {
  if (!customer || truthyFlag(customer.archived)) return 0;
  const breakdown = billReminderDueBreakdown(state, customer, month, deps);
  if (breakdown) return breakdown.total;
  if (typeof deps.dueAmount === 'function') {
    try {
      const due = Number(deps.dueAmount(state, customer, month));
      return Number.isFinite(due) ? Math.max(0, Math.round(due * 100) / 100) : 0;
    } catch { return 0; }
  }
  return 0;
}

/** Waada date `days` ahead in Pakistan time (not the UTC date,
 *  which is still yesterday in the small hours PKT). */
export function billReminderWaadaPlusDate(days, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t) => Number(parts.find((part) => part.type === t)?.value);
  const base = Date.UTC(get('year'), get('month') - 1, get('day') + (Number.isFinite(Number(days)) ? Math.trunc(Number(days)) : 0));
  return new Date(base).toISOString().slice(0, 10);
}

/** Today in Pakistan time as YYYY-MM-DD (never the UTC date). */
export function billReminderTodayKey(now = new Date()) {
  if (typeof now === 'string' && validDateKey(now.trim())) return now.trim();
  const date = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (t) => parts.find((part) => part.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Whole days from one YYYY-MM-DD key to another (month/year safe). */
export function billReminderDaysBetween(fromKey, toKey) {
  if (!validDateKey(String(fromKey ?? '')) || !validDateKey(String(toKey ?? ''))) return 0;
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

export function billReminderFormatDateKey(key) {
  if (!validDateKey(String(key ?? ''))) return '';
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function billReminderMonthLabel(month) {
  if (!MONTH_KEY.test(month ?? '')) return String(month ?? '');
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** Do mahinay wala label (Chief 2026-12-25): pichla + maujooda
 *  mahina, masalan 'November and December 2026'; saal kinare par
 *  'December 2025 and January 2026'. Ghalat month par ''. */
export function billReminderTwoMonthLabel(month) {
  if (!MONTH_KEY.test(month ?? '')) return '';
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const prevMon = mon === 1 ? 12 : mon - 1;
  const prevYear = mon === 1 ? year - 1 : year;
  return prevYear === year
    ? `${MONTH_NAMES[prevMon - 1]} and ${MONTH_NAMES[mon - 1]} ${year}`
    : `${MONTH_NAMES[prevMon - 1]} ${prevYear} and ${MONTH_NAMES[mon - 1]} ${year}`;
}

/** Pure card model. Amount/waada/note are the modal's live values. */
const validDateKey = (value) => {
  if (!DATE_KEY.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};
const safeFilenamePart = (value, fallback) => String(value ?? '')
  .replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '') || fallback;

export function buildBillReminderModel(customer, { month = billReminderMonthKey(), stage = 1, amount = 0, waada = '', note = '', displayName = '', reminderLabel = '', daysOverdueOverride = null, packageLabelOverride = '', billingMonthOverride = '', today = null, billingNumber = '', breakdown = null } = {}) {
  const theme = BILL_REMINDER_STAGES[[1, 2, 3].includes(Number(stage)) ? Number(stage) : 1];
  const safeMonth = MONTH_KEY.test(String(month ?? '')) ? String(month) : billReminderMonthKey();
  const accountNo = (typeof customer?.customerNumber === 'string' || typeof customer?.customerNumber === 'number')
    ? String(customer.customerNumber).trim() : '';
  const due = Number(amount);
  // Owner edit (2026-12-18): naam aur reminder label is reminder ke
  // liye manually badla ja sakta hai — asal customer record kabhi
  // nahi badalta, edit sirf is tasaveer/share mein aata hai.
  const editedName = [...text(displayName)].slice(0, 60).join('');
  const editedLabel = [...text(reminderLabel)].slice(0, 40).join('');
  const label = editedLabel || theme.label;
  const badge = label === theme.label
    ? theme.badge
    : `${theme.badge.split(' ')[0]} ${label}`;
  const dueDateKey = `${safeMonth}-05`;
  const todayKey = billReminderTodayKey(today ?? new Date());
  const autoDays = Math.max(0, billReminderDaysBetween(dueDateKey, todayKey));
  // Pencil edit (Chief 2026-12-22): din/package sirf is reminder ke
  // liye badlay ja sakte hain (2 mah ke bill par 47 din), asal
  // record achhoota; khaali/ghalat qeemat par auto qeemat wapas.
  const rawDays = typeof daysOverdueOverride === 'string'
    ? daysOverdueOverride.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16)).trim() : daysOverdueOverride;
  const editedDays = rawDays === '' || rawDays === null || rawDays === undefined ? null
    : (Number.isSafeInteger(Number(rawDays)) && Number(rawDays) >= 0 && Number(rawDays) <= 9999 ? Number(rawDays) : null);
  const daysOverdue = editedDays ?? autoDays;
  return {
    stage: theme.stage,
    theme,
    label,
    badge,
    month: safeMonth,
    // Billing Month pencil edit (Chief 2026-12-25): do mahinay ka
    // bill ho to 'November and December 2026' haath se likha ja
    // sakta hai. Sirf is reminder ki tasaveer badalti hai — counter
    // wala month, due date aur asal record achhootay hain; khaali
    // edit par default mahina wapas.
    monthLabel: [...text(billingMonthOverride)].slice(0, 60).join('') || billReminderMonthLabel(safeMonth),
    monthLabelEdited: Boolean(text(billingMonthOverride) && text(billingMonthOverride) !== billReminderMonthLabel(safeMonth)),
    dueDate: `05/${safeMonth.slice(5, 7)}/${safeMonth.slice(0, 4)}`,
    dueDateKey,
    // Chief 2027-01-01: due tareekh guzar jaye to pill laal. Asal
    // tareekh se faisla hai — pencil se din badalne par rang nahi
    // badalta, aur due walay din pill peela hi rehta hai.
    duePassed: todayKey > dueDateKey,
    todayKey,
    todayDate: billReminderFormatDateKey(todayKey),
    daysOverdue,
    overdueLabel: daysOverdue > 0 ? `${daysOverdue} دن گزر گئے` : '',
    name: editedName || text(customer?.name) || 'Subscriber',
    nameEdited: Boolean(editedName && editedName !== text(customer?.name)),
    accountNo,
    area: text(customer?.mohalla) || text(customer?.area) || 'Shahdara',
    phone: billReminderPhoneState(customer).formattedPhone || text(customer?.phone),
    // Duplicate speed strip ek hi dafa: '20 Mbps 20 Mbps' -> '20 Mbps'.
    packageLabel: [...text(packageLabelOverride)].slice(0, 40).join('') || (text(customer?.packageSpeed) || text(customer?.package)).replace(/(\b\d+(?:\.\d+)? ?Mbps\b)(?:\s+\1)+/gi, '$1'),
    amount: Number.isFinite(due) ? Math.max(0, due) : 0,
    // Batch22 Due: named breakdown lines for the picture — empty
    // unless the parts still add up to this exact amount.
    breakdown: sanitizeBillReminderBreakdown(breakdown),
    breakdownLines: billReminderBreakdownLines(breakdown, Number.isFinite(due) ? Math.max(0, due) : 0),
    waada: validDateKey(text(waada)) ? text(waada) : '',
    note: [...text(note)].slice(0, 200).join(''),
    billingNumber: String(billingNumber ?? '').trim().slice(0, 30) || billReminderBillingNumber(),
    filename: `Bill-Reminder-${safeFilenamePart(accountNo, 'customer')}-${safeMonth.replace('-', '')}-R${theme.stage}.png`
  };
}

// Canvas text: collapse newlines/tabs (a raw newline breaks the
// one-line layout) and strip bidi controls that can visually
// reorder a name/number on the shared picture. Numeric names and
// labels coerce instead of silently dropping.
const text = (v) => (typeof v === 'string' || typeof v === 'number')
  ? String(v).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim() : '';
const DATE_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const FONT_LATIN = 'system-ui, sans-serif';
const FONT_URDU = `'Noto Nastaliq Urdu', 'Noto Naskh Arabic', system-ui, sans-serif`;
const INK = '#111827';
const PAPER = '#ffffff';
const MUTED = '#5a6b64';
const HAIRLINE = '#d8dee0';
const EMERALD = '#0e7a5f';
// Bidi isolate: number Urdu RTL mein bhi seedha LTR (Chief 2026-12-20).
const lriIsolate = (value) => `\u2066${value}\u2069`;

/**
 * Pure layout: model -> draw commands with absolute coordinates.
 * Render width is fixed HD 1600 (receipt parity); commands stay in
 * the 1080 design space and render scales them, so no text reflows
 * or clips. Height grows only for the conditional
 * waada/note strips (hidden completely when empty).
 */
export function computeBillReminderLayout(model, opts = {}) {
  const showPackageDetails = opts?.showPackageDetails !== false;
  const showDueAmount = opts?.showDueAmount !== false;
  if (!model || typeof model !== 'object' || !model.theme) model = buildBillReminderModel(null);
  const W = BILL_REMINDER_DESIGN_WIDTH;
  const pad = 64;
  const cmds = [];
  const push = (c) => cmds.push(c);
  let y = 0;
  // Header banner (stage gradient) + emerald rule.
  push({ type: 'gradientRect', x: 0, y: 0, w: W, h: 300, from: model.theme.headerFrom, to: model.theme.headerTo });
  push({ type: 'rect', x: 0, y: 300, w: W, h: 10, fill: EMERALD });
  push({ type: 'text', text: 'SHAHDARA FIBER NETWORK', x: W / 2, y: 92, font: `800 54px ${FONT_LATIN}`, fill: PAPER, align: 'center', maxWidth: W - pad * 2 });
  push({ type: 'text', text: 'BILL REMINDER / ماہانہ بل کی یاد دہانی', x: W / 2, y: 168, font: `700 40px ${FONT_URDU}`, fill: PAPER, align: 'center', rtl: true, maxWidth: W - pad * 2 });
  push({ type: 'pill', text: model.badge || model.theme.badge, cx: W / 2, y: 205, h: 62, fill: PAPER, color: model.theme.accent, font: `700 34px ${FONT_URDU}`, maxWidth: W - pad * 2 });
  y = 310;
  // Meta row. Owner spec 2026-12-18: Due Date peelay rang mein taake
  // foran nazar aaye, us ke neeche Today Date kaale rang mein, aur
  // due guzar chuki ho to guzray din saaf likhay hon.
  // Lamba (do-mahina) label aadhi chauraai mein sikud kar naqabil-e-
  // parhat ho jata tha, is liye woh apni full-width line leta hai
  // aur due/today/din neeche shift ho jate hain. Default ek-mahina
  // label ka layout bilkul purana wala hai.
  const monthText = `Billing Month: ${model.monthLabel}`;
  const monthLong = [...monthText].length > 32;
  const metaShift = monthLong ? 52 : 0;
  const monthW = billReminderPillWidth(monthText, monthLong ? 32 : 34, monthLong ? W - pad * 2 : (W - pad * 2) / 2 - 12);
  push({ type: 'roundRect', x: pad, y: y + 14, w: monthW, h: 60, r: 14, fill: BILL_REMINDER_PILL_COLOURS.month.fill, stroke: BILL_REMINDER_PILL_COLOURS.month.stroke });
  push({ type: 'text', text: monthText, x: pad + 28, y: y + 57, font: `700 ${monthLong ? 32 : 34}px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.month.color, align: 'left', maxWidth: monthW - 48 });
  const dueText = `Due Date: ${model.dueDate}`;
  const dueTone = model.duePassed ? BILL_REMINDER_PILL_COLOURS.duePassed : BILL_REMINDER_PILL_COLOURS.due;
  push({ type: 'roundRect', x: W - pad - 392, y: y + 14 + metaShift, w: 392, h: 60, r: 14, fill: dueTone.fill, stroke: dueTone.stroke });
  push({ type: 'text', text: dueText, x: W - pad - 20, y: y + 57 + metaShift, font: `800 34px ${FONT_LATIN}`, fill: dueTone.color, align: 'right', maxWidth: 356 });
  if (model.todayDate) {
    push({ type: 'roundRect', x: W - pad - 392, y: y + 82 + metaShift, w: 392, h: 60, r: 14, fill: BILL_REMINDER_PILL_COLOURS.green.fill, stroke: BILL_REMINDER_PILL_COLOURS.green.stroke });
    push({ type: 'text', text: `Today Date: ${model.todayDate}`, x: W - pad - 20, y: y + 122 + metaShift, font: `700 34px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.green.color, align: 'right', maxWidth: 356 });
  }
  if (model.overdueLabel) {
    push({ type: 'pill', text: `⚠️ ${model.overdueLabel}`, x: pad, y: y + 82 + metaShift, h: 66, fill: '#fef3c7', color: '#92400e', font: `700 30px ${FONT_URDU}`, align: 'left', maxWidth: (W - pad * 2) / 2 + 40 });
  }
  y += 156 + metaShift;
  push({ type: 'line', x1: pad, x2: W - pad, y, stroke: HAIRLINE });
  // Subscriber block: naam, account, mohalla aur number sabz pill
  // mein (Chief 2027-01-01). Khaali account/phone ka pill nahi
  // banta; lambi satar wrap, card se bahar kabhi nahi.
  const nameW = billReminderPillWidth(model.name, 46, W - pad * 2);
  push({ type: 'roundRect', x: pad, y: y + 16, w: nameW, h: 84, r: 16, fill: BILL_REMINDER_PILL_COLOURS.green.fill, stroke: BILL_REMINDER_PILL_COLOURS.green.stroke });
  push({ type: 'text', text: model.name, x: pad + 28, y: y + 72, font: `800 46px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.green.color, align: 'left', maxWidth: nameW - 48 });
  const metaItems = [model.accountNo ? `Account #${lriIsolate(model.accountNo)}` : '', model.area, model.phone ? lriIsolate(model.phone) : ''].filter(Boolean);
  let metaX = pad;
  let metaY = y + 112;
  for (const item of metaItems) {
    const itemW = billReminderPillWidth(item, 30, W - pad * 2);
    if (metaX > pad && metaX + itemW > W - pad) { metaX = pad; metaY += 68; }
    push({ type: 'roundRect', x: metaX, y: metaY, w: itemW, h: 56, r: 14, fill: BILL_REMINDER_PILL_COLOURS.green.fill, stroke: BILL_REMINDER_PILL_COLOURS.green.stroke });
    push({ type: 'text', text: item, x: metaX + 24, y: metaY + 38, font: `700 30px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.green.color, align: 'left', maxWidth: itemW - 40 });
    metaX += itemW + 16;
  }
  y = metaY + 84;
  if (showPackageDetails && model.packageLabel) {
    push({ type: 'pill', text: model.packageLabel, x: pad, y, h: 56, fill: '#eef6f3', color: EMERALD, font: `700 32px ${FONT_LATIN}`, align: 'left', maxWidth: W - pad * 2 });
    y += 84;
  }
  // Hero due amount box (Phase 2 section toggle: hidden = no
  // commands, no height, everything below shifts up — no gap).
  if (showDueAmount) {
    push({ type: 'roundRect', x: pad, y, w: W - pad * 2, h: 220, r: 28, fill: model.stage === 3 ? '#fef2f2' : '#f7f5ff', stroke: model.theme.accent });
    push({ type: 'text', text: 'DUE AMOUNT / واجب الادا رقم', x: W / 2, y: y + 72, font: `700 38px ${FONT_URDU}`, fill: MUTED, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    push({ type: 'text', text: formatPKR(model.amount), x: W / 2, y: y + 172, font: `800 92px ${FONT_LATIN}`, fill: '#dc2626', align: 'center', maxWidth: W - pad * 2 - 48 });
    y += 252;
    // Batch22 Due: breakdown tasaveer par naam se — har hisa apni
    // satar, kul hero amount ke barabar.
    const breakdownLines = Array.isArray(model.breakdownLines) ? model.breakdownLines : [];
    if (breakdownLines.length) {
      const boxH = 36 + breakdownLines.length * 52;
      push({ type: 'roundRect', x: pad, y, w: W - pad * 2, h: boxH, r: 24, fill: '#fffbeb', stroke: '#f59e0b' });
      breakdownLines.forEach((line, i) => {
        push({ type: 'text', text: line, x: W / 2, y: y + 58 + i * 52, font: `700 34px ${FONT_URDU}`, fill: INK, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
      });
      y += boxH + 28;
    }
  }
  // Conditional strips — only when populated.
  if (model.waada) {
    push({ type: 'roundRect', x: pad, y, w: W - pad * 2, h: 84, r: 42, fill: '#fffbeb', stroke: '#f59e0b' });
    push({ type: 'text', text: `Last Waada / آخری وعدہ: ${model.waada}`, x: W / 2, y: y + 56, font: `700 36px ${FONT_URDU}`, fill: '#92400e', align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    y += 108;
  }
  if (model.note) {
    push({ type: 'roundRect', x: pad, y, w: W - pad * 2, h: 96, r: 20, fill: '#f8fafc', stroke: HAIRLINE });
    push({ type: 'text', text: `Note / نوٹ: ${model.note}`, x: W / 2, y: y + 62, font: `600 36px ${FONT_URDU}`, fill: INK, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    y += 120;
  }
  // Urdu reminder box (Bold Nastaliq, line-height 2.2 at 40px = 88px).
  const urduLines = wrapReminderText(model.theme.urdu, 44);
  const urduH = 64 + urduLines.length * 88 + 76;
  push({ type: 'roundRect', x: pad, y, w: W - pad * 2, h: urduH, r: 24, fill: PAPER, stroke: HAIRLINE });
  urduLines.forEach((line, i) => {
    push({ type: 'text', text: line, x: W - pad - 36, y: y + 92 + i * 88, font: `700 40px ${FONT_URDU}`, fill: INK, align: 'right', rtl: true, maxWidth: W - pad * 2 - 72 });
  });
  push({ type: 'text', text: 'Cash · Easypaisa · JazzCash', x: W / 2, y: y + urduH - 28, font: `700 34px ${FONT_LATIN}`, fill: EMERALD, align: 'center', maxWidth: W - pad * 2 - 72 });
  y += urduH + 28;
  // Support box, do alag hisay (owner tasheeh 2026-12-18):
  // 1) internet kharab -> Saad, 2) bill maloomat/jama -> Aqib
  // Abbasi, 3) Easypaisa/JazzCash. Har number apni unbroken LTR
  // line par, text kata nahi (maxWidth ke andar).
  push({ type: 'roundRect', x: pad, y, w: W - pad * 2, h: 504, r: 24, fill: '#eef6f3', stroke: EMERALD });
  push({ type: 'text', text: BILL_REMINDER_SUPPORT_LINE, x: W / 2, y: y + 72, font: `700 36px ${FONT_URDU}`, fill: INK, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
  push({ type: 'text', text: `📞 💬 ${lriIsolate(BILL_REMINDER_HELPLINE)}`, x: W / 2, y: y + 140, font: `800 44px ${FONT_LATIN}`, fill: INK, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
  push({ type: 'text', text: `📞 💬 ${lriIsolate(BILL_REMINDER_HELPLINE_2)}`, x: W / 2, y: y + 208, font: `800 44px ${FONT_LATIN}`, fill: INK, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
  push({ type: 'line', x1: pad + 36, x2: W - pad - 36, y: y + 240, stroke: HAIRLINE });
  push({ type: 'text', text: BILL_REMINDER_BILLING_LINE, x: W / 2, y: y + 308, font: `700 34px ${FONT_URDU}`, fill: INK, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
  push({ type: 'text', text: `📞 💬 ${lriIsolate(model.billingNumber || billReminderBillingNumber())}`, x: W / 2, y: y + 376, font: `800 44px ${FONT_LATIN}`, fill: INK, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
  push({ type: 'text', text: BILL_REMINDER_PAYMENT_LINE, x: W / 2, y: y + 452, font: `700 36px ${FONT_URDU}`, fill: EMERALD, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
  y += 532;
  push({ type: 'text', text: 'Shahdara ISP Billing & NOC Operations · Automated Bill Reminder · Shukriya!', x: W / 2, y: y + 44, font: `500 27px ${FONT_LATIN}`, fill: MUTED, align: 'center', maxWidth: W - pad * 2 });
  y += 84;
  return { width: BILL_REMINDER_WIDTH, height: Math.round(y * BILL_REMINDER_SCALE), designWidth: W, designHeight: y, scale: BILL_REMINDER_SCALE, commands: cmds };
}

/** Word wrap by character budget (canvas-free, testable). */
export function wrapReminderText(value, maxChars) {
  const limit = Number.isFinite(Number(maxChars)) && Number(maxChars) > 0 ? Math.floor(Number(maxChars)) : 44;
  // A single over-long word must split, or its line overflows the card.
  const words = String(value ?? '').split(/\s+/).filter(Boolean)
    .flatMap((word) => {
      const chars = [...word];
      if (chars.length <= limit) return [word];
      const parts = [];
      for (let i = 0; i < chars.length; i += limit) parts.push(chars.slice(i, i + limit).join(''));
      return parts;
    });
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && [...(line + ' ' + word)].length > limit) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

/** Execute layout commands on any 2D context (real or stubbed). */
export function renderBillReminder(ctx, layout) {
  if (!ctx) throw new Error('canvas 2d context unavailable');
  if (!layout || !Array.isArray(layout.commands)) layout = computeBillReminderLayout(null);
  const scale = Number(layout.scale) > 0 ? Number(layout.scale) : 1;
  const scaled = scale !== 1 && typeof ctx.scale === 'function';
  if (scaled && typeof ctx.save === 'function') ctx.save();
  if (scaled) ctx.scale(scale, scale);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, scaled ? layout.designWidth : layout.width, scaled ? layout.designHeight : layout.height);
  for (const c of layout.commands) {
    if (c.type === 'rect') { ctx.fillStyle = c.fill; ctx.fillRect(c.x, c.y, c.w, c.h); }
    else if (c.type === 'gradientRect') {
      const g = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
      g.addColorStop(0, c.from); g.addColorStop(1, c.to);
      ctx.fillStyle = g; ctx.fillRect(c.x, c.y, c.w, c.h);
    } else if (c.type === 'roundRect') {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(c.x, c.y, c.w, c.h, c.r);
      else ctx.rect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = c.fill; ctx.fill();
      if (c.stroke) { ctx.strokeStyle = c.stroke; ctx.lineWidth = 3; ctx.stroke(); }
    } else if (c.type === 'line') {
      ctx.beginPath(); ctx.moveTo(c.x1, c.y); ctx.lineTo(c.x2, c.y);
      ctx.strokeStyle = c.stroke; ctx.lineWidth = 2; ctx.stroke();
    } else if (c.type === 'pill') {
      // Shrink the pill font until text + padding fits maxWidth,
      // so a long package label can never run off the card edge.
      let font = c.font;
      ctx.font = font;
      const measure = () => (typeof ctx.measureText === 'function' ? ctx.measureText(c.text).width : String(c.text).length * 10);
      let size = Number(font.match(/(\d+(?:\.\d+)?)px/)?.[1] || 0);
      while (c.maxWidth && size > 18 && measure() + 56 > c.maxWidth) {
        size -= 2;
        font = font.replace(/(\d+(?:\.\d+)?)px/, `${size}px`);
        ctx.font = font;
      }
      const w = Math.min(c.maxWidth || Infinity, Math.ceil(measure()) + 56);
      const x = c.align === 'left' ? c.x : c.cx - w / 2;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, c.y, w, c.h, c.h / 2);
      else ctx.rect(x, c.y, w, c.h);
      ctx.fillStyle = c.fill; ctx.fill();
      ctx.fillStyle = c.color; ctx.textAlign = 'center'; ctx.direction = /[\u0600-\u06FF]/.test(c.text) ? 'rtl' : 'ltr';
      ctx.fillText(c.text, x + w / 2, c.y + c.h / 2 + 13, Math.max(0, w - 32));
      ctx.direction = 'ltr';
    } else if (c.type === 'flag') {
      // Pakistan flag (styled cards only; Classic never emits it):
      // green field, white hoist stripe, crescent + star.
      ctx.fillStyle = '#01411c'; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(c.x, c.y, c.w * 0.25, c.h);
      const cx = c.x + c.w * 0.66, cy = c.y + c.h / 2, r = c.h * 0.3;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.38, cy - r * 0.22, r * 0.82, 0, Math.PI * 2); ctx.fillStyle = '#01411c'; ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `${Math.round(c.h * 0.34)}px ${FONT_LATIN}`; ctx.textAlign = 'center';
      ctx.fillText('★', cx + r * 0.95, cy - r * 0.55);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.strokeRect(c.x, c.y, c.w, c.h);
    } else if (c.type === 'text') {
      ctx.font = c.font; ctx.fillStyle = c.fill; ctx.textAlign = c.align;
      ctx.direction = c.rtl ? 'rtl' : 'ltr';
      if (c.maxWidth) ctx.fillText(c.text, c.x, c.y, c.maxWidth);
      else ctx.fillText(c.text, c.x, c.y);
      ctx.direction = 'ltr';
    }
  }
  if (scaled && typeof ctx.restore === 'function') ctx.restore();
}

/** Layout for a chosen style: Classic delegates to the original
 *  renderer path; every other style uses the design module. */
export function computeBillReminderLayoutForStyle(model, style, opts = {}) {
  if (!style || style.id === 'classic') return computeBillReminderLayout(model, opts);
  return computeStyledBillReminderLayout(model, style, {
    ...opts, wrap: wrapReminderText, formatAmount: formatPKR,
    lines: {
      support: BILL_REMINDER_SUPPORT_LINE, helpline: BILL_REMINDER_HELPLINE, helpline2: BILL_REMINDER_HELPLINE_2,
      billing: BILL_REMINDER_BILLING_LINE, billingNumber: model?.billingNumber || billReminderBillingNumber(),
      payment: BILL_REMINDER_PAYMENT_LINE
    }
  });
}

/** Browser entry: model -> HD PNG { blob, dataUrl, width, height, filename }. */
export async function generateBillReminderPNG(model, { documentRef = globalThis.document, fonts = globalThis.document?.fonts, layout: givenLayout = null } = {}) {
  if (!model || typeof model !== 'object' || !model.theme) model = buildBillReminderModel(null);
  const layout = givenLayout && Array.isArray(givenLayout.commands) ? givenLayout : computeBillReminderLayout(model);
  try { await fonts?.load?.(`700 40px 'Noto Nastaliq Urdu'`); await fonts?.ready; } catch { /* fallback stack still renders */ }
  if (!documentRef?.createElement) throw new Error('canvas unavailable');
  const canvas = documentRef.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) throw new Error('canvas 2d context unavailable');
  renderBillReminder(ctx, layout);
  if (typeof canvas.toBlob !== 'function') throw new Error('canvas PNG blob unavailable');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, BILL_REMINDER_MIME));
  if (!blob) throw new Error('canvas PNG blob unavailable');
  let dataUrl = '';
  try { dataUrl = canvas.toDataURL(BILL_REMINDER_MIME); } catch { /* blob is still shareable */ }
  return { blob, dataUrl, width: layout.width, height: layout.height, filename: model.filename || 'Bill-Reminder.png', canvas };
}

/**
 * Share the PNG via the Android share sheet (WhatsApp) — files only,
 * NO url property (spec). Download fallback when share is unavailable.
 * Returns 'shared' | 'downloaded' | 'cancelled'.
 */
function downloadBillReminderPng(blob, filename, documentRef, urlRef) {
  let href = '';
  try {
    href = urlRef.createObjectURL(blob);
    const a = documentRef.createElement('a');
    a.href = href; a.download = filename;
    (documentRef.body || documentRef.documentElement).appendChild(a);
    a.click(); a.remove?.();
  } catch {
    if (href) { try { urlRef.revokeObjectURL(href); } catch { /* already gone */ } }
    return false;
  }
  setTimeout(() => { try { urlRef.revokeObjectURL(href); } catch { /* already gone */ } }, 4000);
  return true;
}

export async function shareOrDownloadBillReminder({ blob, filename } = {}, { navigatorRef = globalThis.navigator, documentRef = globalThis.document, urlRef = globalThis.URL } = {}) {
  if (!blob) return 'error';
  filename = String(filename || 'Bill-Reminder.png').replace(/[\\/:*?"<>|]+/g, '-').replace(/^\.+/, '').slice(0, 120) || 'Bill-Reminder.png';
  if (!/\.png$/i.test(filename)) filename += '.png';
  let file = null;
  try { file = typeof File === 'function' ? new File([blob], filename, { type: BILL_REMINDER_MIME }) : null; } catch { file = null; }
  let canShareFiles = false;
  try { canShareFiles = Boolean(file && navigatorRef?.canShare?.({ files: [file] })); } catch { canShareFiles = false; }
  if (file && canShareFiles && typeof navigatorRef.share === 'function') {
    try {
      await navigatorRef.share({ files: [file], title: 'Bill Reminder' });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      // Share sheet ne tasaveer qabool nahi ki (masalan browser
      // ijazat/activation) — download fallback, lekin caller ko
      // saaf wajah batani hai, khamoshi se text kabhi nahi bhejna.
      return downloadBillReminderPng(blob, filename, documentRef, urlRef)
        ? 'downloaded-share-failed' : 'error';
    }
  }
  // Is phone/browser mein file share dastiyab nahi — tasaveer
  // download hogi taake WhatsApp chat mein attach ho sakay.
  return downloadBillReminderPng(blob, filename, documentRef, urlRef)
    ? 'downloaded' : 'error';
}

const MODAL_CSS = `
.bill-reminder-overlay{position:fixed;inset:0;z-index:1200;background:rgba(10,10,20,.55);display:flex;align-items:flex-end;justify-content:center}
.bill-reminder-modal{background:var(--surface,#fff);color:var(--text-main,#111827);width:min(560px,100%);max-height:94dvh;display:flex;flex-direction:column;overflow:hidden;border-radius:20px 20px 0 0}
@media(min-width:700px){.bill-reminder-overlay{align-items:center}.bill-reminder-modal{border-radius:20px}}
.bill-reminder-head{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--border,#d8dee0)}
.bill-reminder-head h3{margin:0;font-size:18px;flex:1;min-width:0}
.bill-reminder-count{background:var(--surface-muted,#eef6f3);border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;white-space:nowrap}
.bill-reminder-close{flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:1px solid var(--border,#d8dee0);background:var(--surface-muted,#f1f5f9);color:inherit;font-size:16px;cursor:pointer}
.bill-reminder-body{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:14px}
.bill-reminder-preview{width:100%;height:auto;border:1px solid var(--border,#d8dee0);border-radius:14px;background:#fff}
.bill-reminder-stages{display:flex;gap:8px}
.bill-reminder-stage{flex:1;padding:10px 4px;border-radius:999px;border:1px solid var(--border,#d8dee0);background:var(--surface-muted,#f8fafc);color:inherit;font-weight:700;font-size:13px;cursor:pointer;min-height:44px}
.bill-reminder-stage[aria-pressed="true"]{background:#2e1065;color:#fff;border-color:#2e1065}
.bill-reminder-stage[data-stage="2"][aria-pressed="true"]{background:#c2410c;border-color:#c2410c}
.bill-reminder-stage[data-stage="3"][aria-pressed="true"]{background:#dc2626;border-color:#dc2626}
.bill-reminder-field{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600}
.bill-reminder-field input[data-br-amount]{color:var(--ds-danger-strong,#dc2626);font-weight:800}
.bill-reminder-field input{padding:11px 12px;border:1px solid var(--border,#d8dee0);border-radius:12px;background:var(--surface,#fff);color:inherit;font-size:16px;min-height:44px}
.bill-reminder-chips{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.bill-reminder-chip{padding:8px 12px;border-radius:999px;border:1px solid var(--border,#d8dee0);background:var(--surface-muted,#f8fafc);color:inherit;font-weight:700;cursor:pointer;min-height:38px}
.bill-reminder-check{display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600;min-height:44px}
.bill-reminder-check input[type="checkbox"]{width:18px;height:18px;min-height:18px;flex:none;accent-color:var(--green)}
.bill-reminder-actions{flex:0 0 auto;display:flex;gap:10px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--border,#d8dee0);background:var(--surface,#fff)}
.bill-reminder-share{flex:1.4;padding:13px;border:0;border-radius:14px;background:#0e7a5f;color:#fff;font-weight:800;font-size:16px;cursor:pointer;min-height:50px}
.bill-reminder-done{flex:1;padding:13px;border-radius:14px;border:1px solid var(--border,#d8dee0);background:var(--surface-muted,#f8fafc);color:inherit;font-weight:800;cursor:pointer;min-height:50px}
.bill-reminder-cancel{flex:.7;padding:13px;border-radius:14px;border:1px solid var(--border,#d8dee0);background:transparent;color:inherit;font-weight:700;cursor:pointer;min-height:50px}
.reminder-count-badge{flex:0 0 auto;min-width:22px;height:22px;box-sizing:border-box;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;border:1px solid currentColor;font-size:.78rem;font-weight:800;line-height:1;pointer-events:none}
.reminder-count-badge--zero{background:#e2e8f0;color:#475569}.reminder-count-badge--one{background:#ede9fe;color:#6d28d9}.reminder-count-badge--two{background:#fef3c7;color:#92400e}.reminder-count-badge--many{background:#fee2e2;color:#991b1b}
@media(prefers-color-scheme:dark){.reminder-count-badge{border-color:rgba(255,255,255,.65)}}
@media(forced-colors:active){.reminder-count-badge{forced-color-adjust:none;border:1px solid CanvasText}}
@media print{.reminder-count-badge{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media(prefers-reduced-motion:reduce){.reminder-count-badge{transition:none;animation:none}}
.reminder-btn-label{min-width:0;overflow:hidden;text-overflow:ellipsis}
.bill-reminder-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:800;white-space:nowrap}
.bill-reminder-pill--last{background:#fee2e2;color:#991b1b}
dialog.bill-reminder-overlay{border:0;padding:0;margin:0;max-width:none;max-height:none;width:100%;height:100%}
dialog.bill-reminder-overlay::backdrop{background:rgba(10,10,20,.55)}
.bill-reminder-phone{display:flex;flex-direction:column;gap:8px;border:1px solid var(--border,#d8dee0);border-radius:14px;padding:12px}
.bill-reminder-phone-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.bill-reminder-phone-row input{flex:1;min-width:0;padding:11px 12px;border:1px solid var(--border,#d8dee0);border-radius:12px;background:var(--surface,#fff);color:inherit;font-size:16px;min-height:44px}
.bill-reminder-phone-save{padding:11px 16px;border:0;border-radius:12px;background:#0e7a5f;color:#fff;font-weight:800;cursor:pointer;min-height:44px}
.bill-reminder-wa{padding:11px 16px;border-radius:12px;border:1px solid var(--green);background:transparent;color:var(--green);font-weight:800;cursor:pointer;min-height:50px;font-size:15px}
.bill-reminder-wa-image{flex:1;padding:13px 16px;border:0;border-radius:14px;background:#0e7a5f;color:#fff;font-weight:800;cursor:pointer;min-height:54px;font-size:16px}
.bill-reminder-wa-hint{font-size:13px;font-weight:600;line-height:1.5}
.bill-reminder-phone-error{color:var(--ds-danger);font-size:13px;font-weight:600}
.bill-reminder-phone-ok{font-size:13px;font-weight:700}
.bill-reminder-edit-row{display:flex;gap:8px;align-items:center;min-width:0}
.bill-reminder-edit-row .bill-reminder-edit-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px;font-weight:800}
.bill-reminder-pencil{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:1px solid var(--border,#d8dee0);background:var(--surface-muted,#f8fafc);color:inherit;font-size:18px;cursor:pointer}
.bill-reminder-edit-row input{flex:1;min-width:0;padding:11px 12px;border:1px solid var(--border,#d8dee0);border-radius:12px;background:var(--surface,#fff);color:inherit;font-size:16px;min-height:44px}
.bill-reminder-edit-hint{font-size:12px;font-weight:600;opacity:.75}
[dir="rtl"] .bill-reminder-edit-row{flex-direction:row-reverse}
.bill-reminder-styles{display:flex;gap:8px;overflow-x:auto;padding:4px 2px;scrollbar-width:thin;max-width:100%}
.bill-reminder-style{flex:0 0 auto;min-height:48px;padding:10px 14px;border-radius:999px;border:2px solid var(--border,#d8dee0);background:var(--surface-muted,#f8fafc);color:inherit;font-weight:800;font-size:13px;cursor:pointer;white-space:nowrap}
.bill-reminder-style[aria-pressed="true"]{border-color:var(--green,#0e7a5f);box-shadow:inset 0 0 0 2px var(--green,#0e7a5f)}
.bill-reminder-style--new{border-style:dashed}
.bill-reminder-sections{display:flex;flex-direction:column;gap:4px;border:1px solid var(--border,#d8dee0);border-radius:14px;padding:8px 12px}
.bill-reminder-sections .bill-reminder-check{min-height:48px}
.bill-reminder-section-hint{font-size:12px;font-weight:700;color:var(--ds-danger-strong,#dc2626)}
.bill-reminder-design-actions{display:flex;gap:8px;flex-wrap:wrap}
.bill-reminder-design-actions .bill-reminder-chip{min-height:48px}
.bill-reminder-builder{display:flex;flex-direction:column;gap:12px;border:1px solid var(--border,#d8dee0);border-radius:14px;padding:12px}
.bill-reminder-builder[hidden]{display:none}
.bill-reminder-builder input[type="text"],.bill-reminder-builder select,.bill-reminder-builder textarea{padding:11px 12px;border:1px solid var(--border,#d8dee0);border-radius:12px;background:var(--surface,#fff);color:inherit;font-size:16px;min-height:48px;width:100%;box-sizing:border-box}
.bill-reminder-swatches{display:flex;gap:8px;flex-wrap:wrap}
.bill-reminder-swatch{width:48px;height:48px;border-radius:12px;border:2px solid var(--border,#d8dee0);cursor:pointer;padding:0}
.bill-reminder-color-row{display:flex;gap:10px;flex-wrap:wrap}
.bill-reminder-color-row label{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600}
.bill-reminder-color-row input[type="color"]{width:64px;height:48px;border:1px solid var(--border,#d8dee0);border-radius:12px;background:transparent;padding:2px;cursor:pointer}
.bill-reminder-builder .bill-reminder-check{min-height:48px}
`;

/**
 * Wire the modal + document delegation for [data-bill-reminder] entry
 * buttons (Profile / Quick Collect / Dues Recovery / Top Defaulters).
 * Host callbacks: getState, onPersist(customer), onToast(msg),
 * onWaada(customer, date, amount) -> updated customer (optional),
 * onAfterChange() re-render hook (optional).
 */
export function syncBillReminderBadges(customer, month = billReminderMonthKey()) {
  if (typeof document === 'undefined' || !customer) return;
  const count = billReminderCount(customer, month);
  const id = String(customer.id ?? '');
  document.querySelectorAll?.('[data-bill-reminder]').forEach((btn) => {
    if (btn.dataset?.billReminder !== id) return;
    let badge = btn.querySelector?.('.reminder-count-badge');
    if (!badge) { badge = document.createElement('span'); btn.appendChild(badge); }
    badge.className = `reminder-count-badge reminder-count-badge--${reminderBadgeTone(count)}`;
    badge.textContent = String(count);
    badge.setAttribute?.('data-reminder-kind', 'bill');
    badge.setAttribute?.('data-reminder-month', month);
    badge.setAttribute?.('data-reminder-count', String(count));
    badge.setAttribute?.('aria-hidden', 'true');
  });
}
let billReminderSetupResult = null;
export function setupBillReminderModal({ getState, onPersist, onToast, onWaada, onAfterChange, dueAmount, dueBreakdown } = {}) {
  if (typeof document === 'undefined') return null;
  // Wire delegation once: a second setup must not stack a second
  // document listener and open two modals on a single tap.
  if (billReminderSetupResult) return billReminderSetupResult;
  if (!document.getElementById('billReminderStyles')) {
    const style = document.createElement('style');
    style.id = 'billReminderStyles';
    style.textContent = MODAL_CSS;
    document.head.appendChild(style);
  }
  let overlay = null;
  let current = null;

  const close = () => {
    // While a share is in flight, closing (button, backdrop or Esc)
    // must not null `current` under the pending commit — that lost
    // the count and reported a generation error after a good share.
    if (current?.sending) return;
    if (overlay?.open && typeof overlay.close === 'function') { try { overlay.close(); } catch { /* already closed */ } }
    overlay?.remove(); overlay = null; current = null; cachedPng = null;
  };

  const currentModel = () => buildBillReminderModel(current.customer, {
    month: current.month, stage: current.stage,
    amount: current.amount, waada: current.waada, note: current.note,
    displayName: current.displayName, reminderLabel: current.reminderLabel,
    daysOverdueOverride: current.daysOverride, packageLabelOverride: current.packageOverride,
    billingMonthOverride: current.billingMonthOverride,
    breakdown: current.breakdown
  });

  let previewSeq = 0;
  // Preview canvas se tayyar PNG cache: Share dabane par foran
  // navigator.share bulaya ja sakta hai, warna fonts/canvas ka
  // intezaar browser ki tap-ijazat khatam kar deta hai aur share
  // fail ho kar sirf download/text reh jata hai (babar shikayat
  // 2026-12-18: reminder lafzon mein gaya, tasaveer nahi gayi).
  let cachedPng = null;
  const drawPreview = async () => {
    const canvas = overlay?.querySelector('.bill-reminder-preview');
    if (!canvas || !current) return;
    const seq = ++previewSeq;
    const forOverlay = overlay;
    try { await document.fonts?.load?.(`700 40px 'Noto Nastaliq Urdu'`); } catch { /* fallback */ }
    // A newer input/stage (or a reopen) supersedes this draw; the
    // stale model must never paint over the fresh preview.
    if (seq !== previewSeq || overlay !== forOverlay || !current) return;
    const model = currentModel();
    const layout = computeBillReminderLayoutForStyle(model, activeStyle(), { showPackageDetails: current.showPackageDetails, showDueAmount: current.showDueAmount });
    canvas.width = layout.width; canvas.height = layout.height;
    const ctx = canvas.getContext?.('2d');
    if (ctx) {
      renderBillReminder(ctx, layout);
      cachedPng = null;
      canvas.toBlob?.((blob) => {
        if (blob && seq === previewSeq && overlay === forOverlay) {
          cachedPng = { blob, filename: model.filename, width: layout.width, height: layout.height };
        }
      }, BILL_REMINDER_MIME);
    }
  };

  const commitSend = (snap = current) => {
    let customer = recordBillReminderSent(snap.customer, {
      month: snap.month, stage: snap.stage,
      customAmount: undefined,
      note: snap.note, lastWaada: snap.waada
    });
    if (snap.waada && snap.saveWaada && typeof onWaada === 'function') {
      try { customer = onWaada(customer, snap.waada, snap.amount) ?? customer; } catch { /* waada refusal never blocks the reminder log */ }
    }
    if (current) current.customer = customer;
    syncBillReminderBadges(customer, snap.month);
    onPersist?.(customer);
    onAfterChange?.();
    const countEl = overlay?.querySelector('.bill-reminder-count');
    if (countEl) countEl.textContent = `Sent this month: ${billReminderCount(customer, snap.month)}`;
  };

  // Phase 2 design state: saved designs + live style/draft. Style
  // switching never touches customer/amount/note/waada/stage and
  // never counts a reminder — it only changes the picture shape.
  const activeStyle = () => current?.draft
    ?? resolveBillReminderStyle(current.designs, current.styleId);
  const persistDesigns = () => {
    const result = saveBillReminderDesigns(current.designs);
    if (result.ok) current.designs = result.state;
    return result;
  };
  const designFeedback = (msg) => {
    const el = overlay?.querySelector('[data-br-design-live]');
    if (el) el.textContent = msg;
    onToast?.(msg);
  };
  const styleBarHtml = () => {
    const pills = [...BUILTIN_BILL_REMINDER_STYLES, ...current.designs.templates].map((st) => {
      const selected = !current.draft && current.styleId === st.id;
      const isDefault = current.designs.defaultStyleId === st.id;
      return `<button type="button" class="bill-reminder-style" data-br-style="${escapeReminderHtml(st.id)}" aria-pressed="${selected}">${selected ? '✓ ' : ''}${escapeReminderHtml(st.name)}${isDefault ? ' ★' : ''}</button>`;
    }).join('');
    return `${pills}<button type="button" class="bill-reminder-style bill-reminder-style--new" data-br-custom-new aria-pressed="${Boolean(current.draft)}">+ Custom Style</button>`;
  };
  const refreshDesignUi = () => {
    const bar = overlay?.querySelector('[data-br-style-bar]');
    if (bar) bar.innerHTML = styleBarHtml();
    overlay?.querySelectorAll('[data-br-section]').forEach((el) => {
      el.checked = el.dataset.brSection === 'package' ? current.showPackageDetails : current.showDueAmount;
    });
    const pkgHint = overlay?.querySelector('[data-br-pkg-hint]');
    if (pkgHint) pkgHint.hidden = current.showPackageDetails;
    const dueHint = overlay?.querySelector('[data-br-due-hint]');
    if (dueHint) dueHint.hidden = current.showDueAmount;
    overlay?.querySelectorAll('[data-br-undo-delete]').forEach((el) => { el.hidden = !current.lastDeleted; });
  };
  const builderHtml = () => {
    const d = current.draft;
    if (!d) return '';
    const swatches = [
      ['#0f172a', '#1e293b', '#f59e0b', '#f59e0b'], ['#064e3b', '#047857', '#047857', '#047857'],
      ['#2e1065', '#4c1d95', '#4c1d95', '#dc2626'], ['#7f1d1d', '#dc2626', '#dc2626', '#dc2626'],
      ['#0c4a6e', '#0284c7', '#0284c7', '#0369a1'], ['#831843', '#db2777', '#db2777', '#be185d']
    ].map(([f, t, a, amt]) => `<button type="button" class="bill-reminder-swatch" data-brb-swatch="${f},${t},${a},${amt}" style="background:linear-gradient(135deg,${f},${t})" aria-label="Rang ${f} se ${t}"></button>`).join('');
    const check = (key, label) => `<label class="bill-reminder-check"><input type="checkbox" data-brb-toggle="${key}" ${d[key] !== false ? 'checked' : ''}> ${label}</label>`;
    const opts = (values, labels, currentValue) => values.map((v, i) => `<option value="${v}" ${v === currentValue ? 'selected' : ''}>${labels[i]}</option>`).join('');
    return `
      <label class="bill-reminder-field">Template Name / نام
        <input type="text" maxlength="40" data-brb-name value="${escapeReminderHtml(d.name)}"></label>
      <div class="bill-reminder-field">Header Rang (swatch ya picker)
        <div class="bill-reminder-swatches">${swatches}</div>
        <div class="bill-reminder-color-row">
          <label>Header start<input type="color" data-brb-color="headerFrom" value="${d.headerFrom}"></label>
          <label>Header end<input type="color" data-brb-color="headerTo" value="${d.headerTo}"></label>
          <label>Accent<input type="color" data-brb-color="accent" value="${d.accent}"></label>
          <label>Amount<input type="color" data-brb-color="amountColor" value="${d.amountColor}"></label>
        </div></div>
      <label class="bill-reminder-field">Background
        <select data-brb-select="bgMode">${opts(['light', 'tint', 'dark'], ['Light', 'Soft Tint', 'Dark'], d.bgMode)}</select></label>
      <label class="bill-reminder-field">Layout
        <select data-brb-select="layout">${opts(['classic-header', 'framed', 'official-table', 'minimal'], ['Classic Header', 'Framed', 'Official Table', 'Minimal'], d.layout)}</select></label>
      <label class="bill-reminder-field">Corner / Border
        <select data-brb-select="radius">${opts(['rounded', 'sharp', 'shadow'], ['Rounded', 'Sharp', 'Shadow'], d.radius)}</select></label>
      <label class="bill-reminder-field">Urdu Font
        <select data-brb-urdu>${opts(['bold', 'standard'], ['Bold Nastaliq 700', 'Urdu Standard'], d.urduBold === false ? 'standard' : 'bold')}</select></label>
      ${check('showFlag', 'Pakistan flag dikhayein')}
      ${check('showOverdue', 'Overdue badge dikhayein')}
      ${check('showPaymentMethods', 'Payment methods (Cash · Easypaisa · JazzCash)')}
      ${check('showContacts', 'Contact footer (Saad & Aqib Abbasi)')}
      ${check('showPackageDetails', 'Package Details dikhayein')}
      ${check('showDueAmount', 'Due Amount dikhayein')}
      <label class="bill-reminder-field">Subtitle (optional)
        <input type="text" maxlength="60" data-brb-subtitle value="${escapeReminderHtml(d.subtitle ?? '')}"></label>
      <label class="bill-reminder-field">Custom Message (khaali = automatic Urdu)
        <textarea maxlength="400" rows="3" data-brb-message>${escapeReminderHtml(d.messageOverride ?? '')}</textarea></label>
      <div class="bill-reminder-design-actions">
        <button type="button" class="bill-reminder-chip" data-br-builder-save>💾 Save Template</button>
        <button type="button" class="bill-reminder-chip" data-br-builder-delete>🗑 Delete</button>
        ${current.lastDeleted ? '<button type="button" class="bill-reminder-chip" data-br-undo-delete>↩ Undo Delete</button>' : ''}
      </div>`;
  };
  const refreshBuilder = () => {
    const panel = overlay?.querySelector('[data-br-builder]');
    if (!panel) return;
    panel.hidden = !current.draft;
    panel.innerHTML = current.draft ? builderHtml() : '';
  };

  const phoneSectionHtml = () => {
    const phone = billReminderPhoneState(current.customer);
    if (phone.hasPhone) {
      return `<div class="bill-reminder-phone" data-br-phone-section>
          <span class="bill-reminder-phone-ok">WhatsApp: <bdi dir="ltr">${escapeReminderHtml(phone.formattedPhone)}</bdi></span>
          <div class="bill-reminder-phone-row">
            <button type="button" class="bill-reminder-wa-image" data-br-whatsapp-image>📷 WhatsApp par tasaveer bhejein / تصویر بھیجیں</button>
          </div>
          <span class="bill-reminder-wa-hint">Upar wala button HD tasaveer banata hai — share sheet mein WhatsApp aur customer chunein. Tasaveer waisi hi jayegi jaisi upar nazar aa rahi hai.</span>
          <div class="bill-reminder-phone-row">
            <button type="button" class="bill-reminder-wa" data-br-whatsapp-text>💬 Sirf text bhejein (doosra option)</button>
          </div>
        </div>`;
    }
    return `<div class="bill-reminder-phone" data-br-phone-section>
        <label class="bill-reminder-field">Customer WhatsApp number
          <span class="bill-reminder-phone-row">
            <input type="tel" inputmode="tel" autocomplete="tel" data-br-phone-input placeholder="0300 1234567" aria-label="Customer WhatsApp number">
            <button type="button" class="bill-reminder-phone-save" data-br-phone-save>Save number</button>
          </span>
        </label>
        <span class="bill-reminder-phone-error" data-br-phone-error role="alert" hidden></span>
        <span class="bill-reminder-phone-ok">Number profile mein save ho jayega — next time dobara nahi mangna parega.</span>
      </div>`;
  };

  const open = (customerId, stagePreset = null) => {
    if (current?.sending) return;
    const state = typeof getState === 'function' ? getState() : null;
    // Entry buttons carry the id as a dataset string; a numeric-id
    // customer must still be found (same rule as Package Reminder).
    const customer = Array.isArray(state?.customers)
      ? state.customers.find((c) => String(c.id) === String(customerId)) : null;
    // Batch32 Due: archived canonical flag se hai —
    // archived:'false' zinda customer ka modal khulta hai
    // ('Customer not found' nahi), 'yes' bahar hai. Button
    // tracker wala wohi truthyFlag qaida hai, ek helper.
    if (!customer || truthyFlag(customer.archived)) { onToast?.('Customer not found.'); return; }
    close();
    const month = billReminderMonthKey();
    const record = billReminderRecord(customer, month);
    const breakdown = billReminderDueBreakdown(state, customer, month, { dueBreakdown });
    const due = breakdown ? breakdown.total
      : billReminderDueAmount(state, customer, month, { dueAmount });
    current = {
      customer, month, dueAmount: due, breakdown,
      stage: [1, 2, 3].includes(stagePreset) ? stagePreset : nextBillReminderStage(record?.count ?? 0),
      amount: due,
      waada: text(customer.promiseDate) || record?.lastWaada || '',
      note: record?.note ?? '',
      saveWaada: true,
      // Pencil edits live only in this modal/share — the customer
      // record itself is never renamed from here.
      displayName: '',
      reminderLabel: '',
      daysOverride: '',
      packageOverride: '',
      billingMonthOverride: '',
      designs: loadBillReminderDesigns(),
      styleId: 'classic',
      draft: null,
      lastDeleted: null,
      designBusy: false
    };
    current.styleId = current.designs.defaultStyleId;
    const sectionPrefs = sectionPrefsForStyle(current.designs, current.styleId);
    current.showPackageDetails = sectionPrefs.showPackageDetails;
    current.showDueAmount = sectionPrefs.showDueAmount;
    // Native <dialog> + showModal: entry points live inside other
    // native dialogs (Top Defaulters, Quick Collect), whose top
    // layer renders above any z-indexed div — a plain overlay div
    // opened BEHIND them, so the click looked like no action.
    overlay = document.createElement('dialog');
    overlay.className = 'bill-reminder-overlay';
    overlay.innerHTML = `
      <div class="bill-reminder-modal" role="dialog" aria-modal="true" aria-label="Bill Reminder">
        <div class="bill-reminder-head">
          <h3>📩 Bill Reminder</h3>
          <span class="bill-reminder-count">Sent this month: ${record?.count ?? 0}</span>
          <button type="button" class="bill-reminder-close" data-br-close aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
        <div class="bill-reminder-body">
          <div class="bill-reminder-field">Card Style / کارڈ کا انداز
            <div class="bill-reminder-styles" data-br-style-bar role="group" aria-label="Card Style">${styleBarHtml()}</div>
            <div class="bill-reminder-design-actions">
              <button type="button" class="bill-reminder-chip" data-br-set-default>★ Set as Default</button>
              <button type="button" class="bill-reminder-chip" data-br-reset-classic>↩ Reset to Classic</button>
              <button type="button" class="bill-reminder-chip" data-br-builder-edit>✏️ Edit Custom</button>
              <button type="button" class="bill-reminder-chip" data-br-undo-delete hidden>↩ Undo Delete</button>
            </div>
            <span class="bill-reminder-edit-hint" data-br-design-live aria-live="polite"></span>
          </div>
          <canvas class="bill-reminder-preview" aria-label="Bill reminder card preview"></canvas>
          <div class="bill-reminder-sections" aria-label="Card Sections">
            <label class="bill-reminder-check"><input type="checkbox" data-br-section="package" ${current.showPackageDetails ? 'checked' : ''}> Package Details dikhayein / پیکیج کی تفصیل</label>
            <span class="bill-reminder-section-hint" data-br-pkg-hint ${current.showPackageDetails ? 'hidden' : ''}>Package Details tasaveer mein nahi dikhega</span>
            <label class="bill-reminder-check"><input type="checkbox" data-br-section="due" ${current.showDueAmount ? 'checked' : ''}> Due Amount dikhayein / واجب الادا رقم</label>
            <span class="bill-reminder-section-hint" data-br-due-hint ${current.showDueAmount ? 'hidden' : ''}>Due Amount tasaveer mein nahi dikhega</span>
          </div>
          <div class="bill-reminder-builder" data-br-builder hidden></div>
          <div class="bill-reminder-field">Customer Name / گاہک کا نام
            <div class="bill-reminder-edit-row">
              <span class="bill-reminder-edit-value" data-br-name-value>${escapeReminderHtml(text(customer.name) || 'Subscriber')}</span>
              <input type="text" maxlength="60" data-br-name-input value="${escapeReminderHtml(text(customer.name))}" aria-label="Customer name for this reminder" hidden>
              <button type="button" class="bill-reminder-pencil" data-br-name-pencil aria-label="Edit customer name for this reminder">✏️</button>
            </div>
            <span class="bill-reminder-edit-hint">Sirf is reminder ke liye — asal record nahi badlega. / صرف اس یاد دہانی کے لیے</span>
          </div>
          <div class="bill-reminder-field">Reminder Label / یاد دہانی
            <div class="bill-reminder-edit-row">
              <span class="bill-reminder-edit-value" data-br-label-value>${escapeReminderHtml(BILL_REMINDER_STAGES[current.stage].label)}</span>
              <input type="text" maxlength="40" data-br-label-input value="${escapeReminderHtml(BILL_REMINDER_STAGES[current.stage].label)}" aria-label="Reminder label" hidden>
              <button type="button" class="bill-reminder-pencil" data-br-label-pencil aria-label="Edit reminder label">✏️</button>
            </div>
          </div>
          <div class="bill-reminder-field">Billing Month / بل کا مہینہ
            <div class="bill-reminder-edit-row">
              <span class="bill-reminder-edit-value" data-br-month-value>${escapeReminderHtml(billReminderMonthLabel(month))}</span>
              <input type="text" maxlength="60" data-br-month-input value="${escapeReminderHtml(billReminderMonthLabel(month))}" aria-label="Billing month for this reminder" hidden>
              <button type="button" class="bill-reminder-pencil" data-br-month-pencil aria-label="Edit billing month for this reminder">✏️</button>
            </div>
            <div class="bill-reminder-chips">
              <button type="button" class="bill-reminder-chip" data-br-month-two>+ Pichla mahina jodein (2 months)</button>
              <button type="button" class="bill-reminder-chip" data-br-month-reset>↩ Default mahina</button>
            </div>
            <span class="bill-reminder-edit-hint">Do mahinay ka bill ho to dono mahinay likhein, masalan November and December 2026. Sirf is reminder ke liye — asal record nahi badlega. / صرف اس یاد دہانی کے لیے</span>
          </div>
          <div class="bill-reminder-field">Din / دن (Days overdue)
            <div class="bill-reminder-edit-row">
              <span class="bill-reminder-edit-value" data-br-days-value>${buildBillReminderModel(customer, { month }).daysOverdue} دن گزر گئے</span>
              <input type="number" inputmode="numeric" min="0" max="9999" step="1" data-br-days-input value="${buildBillReminderModel(customer, { month }).daysOverdue}" aria-label="Days overdue for this reminder" hidden>
              <button type="button" class="bill-reminder-pencil" data-br-days-pencil aria-label="Edit days for this reminder">✏️</button>
            </div>
            <span class="bill-reminder-edit-hint">Sirf is reminder ke liye — asal record nahi badlega. / صرف اس یاد دہانی کے لیے</span>
          </div>
          <div class="bill-reminder-field">Package / پیکیج
            <div class="bill-reminder-edit-row">
              <span class="bill-reminder-edit-value" data-br-package-value>${escapeReminderHtml(buildBillReminderModel(customer, { month }).packageLabel || '—')}</span>
              <input type="text" maxlength="40" data-br-package-input value="${escapeReminderHtml(buildBillReminderModel(customer, { month }).packageLabel)}" aria-label="Package for this reminder" hidden>
              <button type="button" class="bill-reminder-pencil" data-br-package-pencil aria-label="Edit package for this reminder">✏️</button>
            </div>
          </div>
          ${phoneSectionHtml()}
          <div class="bill-reminder-stages" role="group" aria-label="Reminder stage">
            ${[1, 2, 3].map((s) => `<button type="button" class="bill-reminder-stage" data-br-stage="${s}" data-stage="${s}" aria-pressed="${current.stage === s}">${BILL_REMINDER_STAGES[s].label}</button>`).join('')}
          </div>
          <div class="bill-reminder-field">Raqam / رقم (Amount PKR)
            <div class="bill-reminder-edit-row">
              <span class="bill-reminder-edit-value" data-br-amount-value>${escapeReminderHtml(formatPKR(current.amount))}</span>
              <input type="number" inputmode="decimal" min="0" step="0.01" data-br-amount value="${escapeReminderHtml(String(current.amount))}" aria-label="Amount for this reminder" hidden>
              <button type="button" class="bill-reminder-pencil" data-br-amount-pencil aria-label="Edit amount for this reminder">✏️</button>
            </div>
            <span class="bill-reminder-edit-hint">Sirf is reminder ke liye — asal record nahi badlega. / صرف اس یاد دہانی کے لیے</span>
          </div>
          <div class="bill-reminder-field">Add Last Waada
            <div class="bill-reminder-chips">
              <input type="date" data-br-waada value="${escapeReminderHtml(current.waada)}" aria-label="Last Waada date">
              <button type="button" class="bill-reminder-chip" data-br-waada-plus="2">+2 days</button>
              <button type="button" class="bill-reminder-chip" data-br-waada-plus="5">+5 days</button>
              ${current.waada ? '<button type="button" class="bill-reminder-chip" data-br-waada-clear>Clear</button>' : ''}
            </div>
            <label class="bill-reminder-check"><input type="checkbox" data-br-save-waada checked> Save as customer Waada on Share / Done</label>
          </div>
          <button type="button" class="bill-reminder-chip" data-br-copy-text>📋 Copy short text (fallback)</button>
          <label class="bill-reminder-field">Add Note
            <input type="text" maxlength="200" data-br-note value="${escapeReminderHtml(current.note)}" placeholder="Note / نوٹ (optional)">
          </label>
        </div>
        <div class="bill-reminder-actions">
          <button type="button" class="bill-reminder-share" data-br-share>📤 Tasaveer Share karein</button>
          <button type="button" class="bill-reminder-done" data-br-done>✓ Done</button>
          <button type="button" class="bill-reminder-cancel" data-br-close>Close</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    if (typeof overlay.showModal === 'function') { try { overlay.showModal(); } catch { overlay.setAttribute('open', ''); } }
    else overlay.setAttribute('open', '');
    overlay.addEventListener('cancel', () => close());
    overlay.addEventListener('click', async (event) => {
      // Phase 2 design controls. Sending lock + designBusy guard:
      // double-tap kabhi do dafa save/delete/default nahi karega,
      // aur counter in sab se achhoota hai.
      const styleBtn = event.target.closest('[data-br-style]');
      const designAction = event.target.closest('[data-br-custom-new],[data-br-set-default],[data-br-reset-classic],[data-br-builder-edit],[data-br-builder-save],[data-br-builder-delete],[data-br-undo-delete],[data-brb-swatch]');
      if (styleBtn || designAction) {
        if (current?.sending || current?.designBusy) return;
        if (styleBtn) {
          current.styleId = styleBtn.dataset.brStyle;
          current.draft = null;
          const prefs = sectionPrefsForStyle(current.designs, current.styleId);
          current.showPackageDetails = prefs.showPackageDetails;
          current.showDueAmount = prefs.showDueAmount;
          refreshBuilder(); refreshDesignUi(); drawPreview();
          return;
        }
        current.designBusy = true;
        try {
          if (event.target.closest('[data-br-custom-new]')) {
            const from = activeStyle();
            current.draft = sanitizeBillReminderTemplate({
              ...from, id: `custom-${Date.now().toString(36)}`, name: 'My Style',
              showPackageDetails: current.showPackageDetails, showDueAmount: current.showDueAmount
            }) ?? { ...from, id: `custom-${Date.now().toString(36)}`, name: 'My Style', builtin: false };
            refreshBuilder(); refreshDesignUi(); drawPreview();
          } else if (event.target.closest('[data-br-builder-edit]')) {
            const tpl = current.designs.templates.find((t) => t.id === current.styleId);
            if (!tpl) { designFeedback('Pehle koi custom style chunein, phir Edit karein. Built-in style edit nahi hota.'); return; }
            current.draft = { ...tpl };
            refreshBuilder(); refreshDesignUi(); drawPreview();
          } else if (event.target.closest('[data-br-set-default]')) {
            if (current.draft) { designFeedback('Pehle Save Template karein, phir Set as Default.'); return; }
            const result = setDefaultBillReminderStyle(current.designs, current.styleId);
            if (!result.ok) { designFeedback('Ye style default nahi ban saka.'); return; }
            current.designs = result.state;
            const saved = persistDesigns();
            refreshDesignUi();
            designFeedback(saved.ok ? 'Default style save ho gaya.' : 'Default save nahi ho saka — storage full ho sakti hai.');
          } else if (event.target.closest('[data-br-reset-classic]')) {
            current.designs = resetBillReminderDesignToClassic(current.designs);
            current.styleId = 'classic'; current.draft = null;
            current.showPackageDetails = true; current.showDueAmount = true;
            persistDesigns(); refreshBuilder(); refreshDesignUi(); drawPreview();
            designFeedback('Classic (Default) wapas aa gaya — dono sections ON hain.');
          } else if (event.target.closest('[data-br-builder-save]')) {
            if (!current.draft) return;
            const result = upsertBillReminderTemplate(current.designs, current.draft);
            if (!result.ok) { designFeedback('Template ka naam likhein, phir Save karein.'); return; }
            current.designs = result.state;
            const saved = persistDesigns();
            if (!saved.ok) { designFeedback('Save nahi ho saka — storage full hai. Draft screen par mehfooz hai.'); return; }
            current.styleId = result.template.id;
            current.showPackageDetails = result.template.showPackageDetails;
            current.showDueAmount = result.template.showDueAmount;
            current.draft = { ...result.template };
            refreshBuilder(); refreshDesignUi(); drawPreview();
            designFeedback(`Template "${result.template.name}" save ho gaya.`);
          } else if (event.target.closest('[data-br-builder-delete]')) {
            const targetId = current.draft?.id ?? current.styleId;
            const result = deleteBillReminderTemplate(current.designs, targetId);
            if (!result.ok) {
              designFeedback(result.reason === 'builtin'
                ? 'Built-in style delete nahi ho sakta. Sirf custom template delete hota hai.'
                : 'Ye template pehle save karein, phir delete hoga.');
              return;
            }
            current.lastDeleted = current.designs.templates.find((t) => t.id === targetId) ?? null;
            current.designs = result.state;
            persistDesigns();
            current.draft = null; current.styleId = current.designs.defaultStyleId;
            const prefs = sectionPrefsForStyle(current.designs, current.styleId);
            current.showPackageDetails = prefs.showPackageDetails;
            current.showDueAmount = prefs.showDueAmount;
            refreshBuilder(); refreshDesignUi(); drawPreview();
            designFeedback('Custom template delete ho gaya. Undo button se wapas aa sakta hai.');
          } else if (event.target.closest('[data-br-undo-delete]')) {
            if (!current.lastDeleted) return;
            const result = upsertBillReminderTemplate(current.designs, current.lastDeleted);
            if (result.ok) {
              current.designs = result.state; persistDesigns();
              current.styleId = result.template.id; current.lastDeleted = null;
              refreshBuilder(); refreshDesignUi(); drawPreview();
              designFeedback('Template wapas aa gaya.');
            }
          } else if (event.target.closest('[data-brb-swatch]')) {
            if (!current.draft) return;
            const [headerFrom, headerTo, accent, amountColor] = event.target.closest('[data-brb-swatch]').dataset.brbSwatch.split(',');
            Object.assign(current.draft, { headerFrom, headerTo, accent, amountColor });
            refreshBuilder(); drawPreview();
          }
        } finally { if (current) current.designBusy = false; }
        return;
      }
      const stageBtn = event.target.closest('[data-br-stage]');
      if (stageBtn) {
        current.stage = Number(stageBtn.dataset.brStage);
        // Tayyar choice (1st/2nd/Last) custom label ko reset karti hai.
        current.reminderLabel = '';
        const labelValue = overlay.querySelector('[data-br-label-value]');
        const labelInput = overlay.querySelector('[data-br-label-input]');
        if (labelValue) labelValue.textContent = BILL_REMINDER_STAGES[current.stage].label;
        if (labelInput) labelInput.value = BILL_REMINDER_STAGES[current.stage].label;
        overlay.querySelectorAll('[data-br-stage]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.brStage) === current.stage)));
        drawPreview();
        return;
      }
      if (event.target.closest('[data-br-name-pencil]')) {
        const input = overlay.querySelector('[data-br-name-input]');
        const value = overlay.querySelector('[data-br-name-value]');
        if (input && value) { input.hidden = !input.hidden; value.hidden = !input.hidden; if (!input.hidden) { input.focus(); input.select?.(); } }
        return;
      }
      if (event.target.closest('[data-br-label-pencil]')) {
        const input = overlay.querySelector('[data-br-label-input]');
        const value = overlay.querySelector('[data-br-label-value]');
        if (input && value) { input.hidden = !input.hidden; value.hidden = !input.hidden; if (!input.hidden) { input.focus(); input.select?.(); } }
        return;
      }
      for (const [pencil, inputSel, valueSel] of [['[data-br-month-pencil]', '[data-br-month-input]', '[data-br-month-value]'], ['[data-br-days-pencil]', '[data-br-days-input]', '[data-br-days-value]'], ['[data-br-package-pencil]', '[data-br-package-input]', '[data-br-package-value]'], ['[data-br-amount-pencil]', '[data-br-amount]', '[data-br-amount-value]']]) {
        if (event.target.closest(pencil)) {
          const input = overlay.querySelector(inputSel);
          const value = overlay.querySelector(valueSel);
          if (input && value) { input.hidden = !input.hidden; value.hidden = !input.hidden; if (!input.hidden) { input.focus(); input.select?.(); } }
          return;
        }
      }
      if (event.target.closest('[data-br-month-two],[data-br-month-reset]')) {
        const two = Boolean(event.target.closest('[data-br-month-two]'));
        current.billingMonthOverride = two ? billReminderTwoMonthLabel(current.month) : '';
        const input = overlay.querySelector('[data-br-month-input]');
        const value = overlay.querySelector('[data-br-month-value]');
        if (input) input.value = currentModel().monthLabel;
        if (value) value.textContent = currentModel().monthLabel;
        drawPreview();
        return;
      }
      const plus = event.target.closest('[data-br-waada-plus]');
      if (plus) {
        current.waada = billReminderWaadaPlusDate(Number(plus.dataset.brWaadaPlus));
        overlay.querySelector('[data-br-waada]').value = current.waada;
        drawPreview();
        return;
      }
      if (event.target.closest('[data-br-waada-clear]')) {
        current.waada = '';
        overlay.querySelector('[data-br-waada]').value = '';
        drawPreview();
        return;
      }
      if (event.target.closest('[data-br-copy-text]')) {
        // Text stays only as a fallback/copy option — the HD picture
        // above is the primary share (owner voice note 2026-12-17:
        // long text reminders get ignored, picture format instead).
        const copyLines = billReminderBreakdownLines(current.breakdown, current.amount);
        const msg = `اسلام علیکم جناب، برائے مہربانی اپنا بقایا بل ${formatPKR(current.amount)} ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ`
          + (copyLines.length ? `\n${copyLines.join('\n')}` : '');
        try { await navigator.clipboard.writeText(msg); onToast?.('Short reminder text copied.'); }
        catch { onToast?.('Copy not available on this device.'); }
        return;
      }
      if (event.target.closest('[data-br-whatsapp-text]')) {
        const url = billReminderWhatsAppUrl(current.customer, current.amount, current.breakdown);
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        else onToast?.('Customer ka WhatsApp number save karein pehle.');
        return;
      }
      if (event.target.closest('[data-br-phone-save]')) {
        const input = overlay.querySelector('[data-br-phone-input]');
        const errorEl = overlay.querySelector('[data-br-phone-error]');
        const norm = normalizeBillReminderPhone(input?.value);
        if (!norm.valid) {
          if (errorEl) { errorEl.textContent = norm.error; errorEl.hidden = false; }
          input?.focus();
          return;
        }
        // Permanent profile save through the host write path
        // (onPersist replaces + persists the customer record), so
        // the number is never asked again on any entry point.
        current.customer = { ...current.customer, phone: norm.formattedPhone };
        onPersist?.(current.customer);
        onAfterChange?.();
        const section = overlay.querySelector('[data-br-phone-section]');
        if (section) section.outerHTML = phoneSectionHtml();
        onToast?.('Number profile mein save ho gaya.');
        drawPreview();
        return;
      }
      if (event.target.closest('[data-br-close]') || event.target === overlay) { close(); return; }
      if (event.target.closest('[data-br-done]')) {
        if (current?.sending) return;
        commitSend();
        onToast?.('Bill reminder logged.');
        close();
        return;
      }
      if (event.target.closest('[data-br-share],[data-br-whatsapp-image]')) {
        if (!billReminderPhoneState(current.customer).hasPhone) {
          onToast?.('Pehle customer ka WhatsApp number save karein.');
          overlay.querySelector('[data-br-phone-input]')?.focus();
          overlay.querySelector('[data-br-phone-section]')?.scrollIntoView({ block: 'center' });
          return;
        }
        if (current?.sending) return;
        const btn = event.target.closest('[data-br-share],[data-br-whatsapp-image]');
        // Snapshot what is actually shared: edits during the share
        // sheet must not change the logged amount/stage/waada, and
        // Done/Close during the share must not double-count.
        const snap = { ...current };
        current.sending = true;
        btn.disabled = true;
        overlay.querySelectorAll('[data-br-done],[data-br-close]').forEach((b) => { b.disabled = true; });
        try {
          const snapModel = buildBillReminderModel(snap.customer, {
            month: snap.month, stage: snap.stage, amount: snap.amount, waada: snap.waada, note: snap.note,
            displayName: snap.displayName, reminderLabel: snap.reminderLabel,
            daysOverdueOverride: snap.daysOverride, packageLabelOverride: snap.packageOverride,
            billingMonthOverride: snap.billingMonthOverride
          });
          const png = cachedPng ?? await generateBillReminderPNG(snapModel, {
            layout: computeBillReminderLayoutForStyle(snapModel,
              snap.draft ?? resolveBillReminderStyle(snap.designs, snap.styleId),
              { showPackageDetails: snap.showPackageDetails, showDueAmount: snap.showDueAmount })
          });
          const result = await shareOrDownloadBillReminder(png);
          if (result === 'cancelled') { onToast?.('Share cancelled — reminder not counted.'); return; }
          if (result === 'error') { onToast?.('Could not generate the reminder image.'); return; }
          commitSend(snap);
          onToast?.(result === 'shared'
            ? 'Bill reminder tasaveer share ho gayi.'
            : result === 'downloaded-share-failed'
              ? 'Share sheet ne tasaveer qabool nahi ki, is liye tasaveer download ho gayi hai — WhatsApp chat mein attach kar dein. Text khud nahi bheja gaya.'
              : 'Is phone/browser mein tasaveer share dastiyab nahi, tasaveer download ho gayi hai — WhatsApp chat mein attach kar dein. Text khud nahi bheja gaya.');
        } catch {
          onToast?.('Could not generate the reminder image.');
        } finally {
          if (current) current.sending = false;
          btn.disabled = false;
          overlay?.querySelectorAll('[data-br-done],[data-br-close]').forEach((b) => { b.disabled = false; });
        }
      }
    });
    overlay.addEventListener('input', (event) => {
      cachedPng = null;
      if (event.target.matches('[data-br-section]')) {
        if (current?.sending) { refreshDesignUi(); return; }
        const isPackage = event.target.dataset.brSection === 'package';
        if (isPackage) current.showPackageDetails = event.target.checked;
        else current.showDueAmount = event.target.checked;
        if (current.draft) {
          if (isPackage) current.draft.showPackageDetails = current.showPackageDetails;
          else current.draft.showDueAmount = current.showDueAmount;
          refreshBuilder();
        } else if (current.designs.templates.some((t) => t.id === current.styleId)) {
          // Custom style par toggle foran preview mein; template
          // mein save Edit -> Save se hota hai.
        } else {
          current.designs = setBillReminderSectionPref(current.designs, current.styleId, current);
          persistDesigns();
        }
        cachedPng = null;
        refreshDesignUi(); drawPreview();
        return;
      }
      if (event.target.matches('[data-brb-name],[data-brb-subtitle],[data-brb-message],[data-brb-color],[data-brb-select],[data-brb-urdu],[data-brb-toggle]')) {
        if (!current.draft || current?.sending) return;
        const el = event.target;
        if (el.matches('[data-brb-name]')) current.draft.name = el.value;
        else if (el.matches('[data-brb-subtitle]')) current.draft.subtitle = el.value;
        else if (el.matches('[data-brb-message]')) current.draft.messageOverride = el.value;
        else if (el.matches('[data-brb-color]')) current.draft[el.dataset.brbColor] = el.value;
        else if (el.matches('[data-brb-select]')) current.draft[el.dataset.brbSelect] = el.value;
        else if (el.matches('[data-brb-urdu]')) current.draft.urduBold = el.value !== 'standard';
        else if (el.matches('[data-brb-toggle]')) {
          current.draft[el.dataset.brbToggle] = el.checked;
          if (el.dataset.brbToggle === 'showPackageDetails') current.showPackageDetails = el.checked;
          if (el.dataset.brbToggle === 'showDueAmount') current.showDueAmount = el.checked;
          refreshDesignUi();
        }
        cachedPng = null;
        drawPreview();
        return;
      }
      if (event.target.matches('[data-br-name-input]')) {
        current.displayName = event.target.value;
        const value = overlay.querySelector('[data-br-name-value]');
        if (value) value.textContent = text(event.target.value) || text(current.customer.name) || 'Subscriber';
      }
      else if (event.target.matches('[data-br-label-input]')) {
        current.reminderLabel = event.target.value;
        const value = overlay.querySelector('[data-br-label-value]');
        if (value) value.textContent = text(event.target.value) || BILL_REMINDER_STAGES[current.stage].label;
      }
      else if (event.target.matches('[data-br-month-input]')) {
        current.billingMonthOverride = event.target.value;
        const value = overlay.querySelector('[data-br-month-value]');
        if (value) value.textContent = currentModel().monthLabel;
      }
      else if (event.target.matches('[data-br-days-input]')) {
        current.daysOverride = event.target.value;
        const value = overlay.querySelector('[data-br-days-value]');
        if (value) value.textContent = `${currentModel().daysOverdue} دن گزر گئے`;
      }
      else if (event.target.matches('[data-br-package-input]')) {
        current.packageOverride = event.target.value;
        const value = overlay.querySelector('[data-br-package-value]');
        if (value) value.textContent = currentModel().packageLabel || '—';
      }
      else if (event.target.matches('[data-br-amount]')) {
        const v = Number(event.target.value); current.amount = Number.isFinite(v) ? Math.max(0, v) : 0;
        const value = overlay.querySelector('[data-br-amount-value]');
        if (value) value.textContent = formatPKR(current.amount);
      }
      else if (event.target.matches('[data-br-waada]')) current.waada = event.target.value;
      else if (event.target.matches('[data-br-note]')) current.note = event.target.value;
      else if (event.target.matches('[data-br-save-waada]')) { current.saveWaada = event.target.checked; return; }
      else return;
      drawPreview();
    });
    drawPreview();
  };

  document.addEventListener('click', (event) => {
    const btn = event.target.closest?.('[data-bill-reminder]');
    if (btn && !btn.disabled) { event.preventDefault(); open(btn.dataset.billReminder, Number(btn.dataset.billReminderStage) || null); }
  });
  billReminderSetupResult = { open, close };
  return billReminderSetupResult;
}
