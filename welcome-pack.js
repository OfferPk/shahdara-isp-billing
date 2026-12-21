// Plan 19 (Plan 1-100) — New-customer welcome pack draft.
//
// A new customer is connected and then left to guess how to pay, whom
// to call, and when the bill falls due, so the first month starts with
// avoidable questions. This module is the ready-made bilingual draft
// that answers those questions once, at activation: package, monthly
// amount, due date, payment methods, support contact, and the
// receipt/Waada basics. It is a DRAFT only, plus a send log. It sends
// nothing by itself: the operator taps Send on the customer profile,
// the existing WhatsApp route opens with the draft prefilled, and only
// then is the send logged (time, channel) in a log that lives apart
// from every payment, bill, Waada, and lifecycle record. Sending it
// never alters any record, and an incomplete draft (package, amount,
// or due date not recorded on the profile) is never filled with an
// invented figure: the missing field is listed, and the draft shows
// "Not set" for it, so the operator fixes the profile first.
//
// What is new here, stated plainly against the existing welcome
// material (welcome-agreement-slip.js, SISP-110): that slip is a
// 1-page printable/WhatsApp agreement — custody terms, hardware
// deposit, QR Khata deep link, payment shops. This pack is the short
// activation MESSAGE instead: no custody terms, no QR, no deposit
// line, no printable agreement. It is offered once at activation
// (the profile shows "not sent yet" until the first send) and can be
// re-sent from the profile any time after that. The two documents
// share only the profile's own package/amount figures; neither
// rewrites the other.
//
// How the profile-matching fields are resolved (welcomePackFromCustomer):
//   - package ....... customer.packageSpeed, verbatim
//   - monthly amount  customer.monthlySellingAmount, verbatim
//   - due date ...... the latest valid dueDate on the customer's
//     bills, if any bill exists; otherwise the caller supplies
//     dueDay (the app's billing cycle stamps every generated bill
//     due `${month}-05`, billing-cycle.js, so the profile wiring
//     passes 5) and the draft states the rule — "5th of every
//     month" — instead of a specific date that does not exist yet.
//     When neither a bill due date nor a due day is supplied, the
//     due date is missing, never guessed.
//   - payment methods / support contact are caller-supplied (the
//     app's payment-method list and the owner's saved support phone);
//     an absent support contact omits that line, it is never invented.
//
// Plan 15 contact preferences are respected by the CALLER, not here:
// this module never reads a preference. The profile wiring picks the
// draft variant from the customer's preferred language (Urdu script
// or Roman Urdu, default Roman), sends to the preferred WhatsApp
// number first, and refuses to send at all for a do-not-message
// customer — exactly as Plans 11–13 do.
//
// The module is import-free by design (like pre-due-reminders.js and
// first-bill-preview.js): the caller supplies every figure, and the
// module never reads storage, the clock, or the network. Every
// timestamp in the send log is caller-supplied, so a logged send
// always carries a real send time.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const WELCOME_PACK_VARIANTS = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

export const WELCOME_PACK_NOT_SET = 'Not set';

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

// Urdu (U+06F0-06F9) and Arabic-Indic (U+0660-0669) digits fold to
// ASCII so a figure typed on an Urdu keyboard is read, not dropped.
function foldDigits(value) {
  // Re-audit: fullwidth digits (typed on some keyboards) fold too.
  return String(value).normalize('NFKC').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Fix 3: numeric ids/names/packages are read as text, and invisible,
// bidi and control characters (including newlines that could forge
// an extra draft line) are stripped, whitespace collapsed.
function text(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return unwrapBracket(value
    .replace(INVISIBLE_RE, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim());
}

const PLACEHOLDER_RE = /^(?:unknown|n\/?a|none|null|not set|not recorded|tbd|na|nil|-{1,2}|—|–|\?|\.{2,})$/i;
// Re-audit 1959 fix 1: a placeholder typed fullwidth, with tatweel /
// soft-hyphen padding or trailing punctuation ('UNKNOWN!', 'Ｎ／Ａ')
// is still a placeholder, never a package/name/support line.
function placeholderKey(value) {
  const clean = text(value).normalize('NFKC').replace(/[\u0640\u00AD]/g, '').trim().toLowerCase();
  const stripped = clean.replace(/[!?.…]+$/, '').trim();
  return stripped || clean;
}
function realText(value) {
  const clean = text(value);
  if (PLACEHOLDER_RE.test(placeholderKey(clean))) return '';
  // Re-audit 2 fix 1: a compound placeholder ('unknown / n/a',
  // 'none - tbd') is still a placeholder; n/a is folded before
  // splitting so its slash is not read as a separator.
  const parts = placeholderKey(clean).replace(/n\/a/g, 'na').split(/[\/|·,;]+|\s[-–—]\s/)
    .map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => PLACEHOLDER_RE.test(part))) return '';
  return clean;
}
// Re-audit 2 fix 5 (cont.): a wa.me / tel: support paste reads as
// the plain local number; any other support text stays verbatim.
function canonicalSupport(value) {
  const clean = realText(value);
  const match = /^(?:https?:\/\/)?(?:wa\.me\/|tel:)(\+?\d[\d\s-]*)$/i.exec(clean);
  if (!match) return clean;
  let digits = foldDigits(match[1]).replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) digits = `0${digits.slice(2)}`;
  return digits || clean;
}
// Re-audit 1959 fix 6: a throwing getter on a damaged record reads
// as absent, never crashes the welcome draft.
function safeGet(obj, key) {
  try { return obj == null ? undefined : obj[key]; } catch { return undefined; }
}
// Re-audit 1959 fix 8: send-log identity folds case, fullwidth /
// Urdu digits and leading zeros ('001' == '1'); the stored id is
// never rewritten.
function idKey(value) {
  const key = foldDigits(text(value)).toLowerCase();
  return /^0+(\d+)$/.test(key) ? key.replace(/^0+/, '') : key;
}
function strictFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && /^(?:true|yes|1)$/i.test(text(value)));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

// A real calendar date in YYYY-MM-DD form, or null. 2026-02-30 is
// rejected: the Date round-trip must reproduce the same string.
export function isValidWelcomePackDate(value) {
  if (typeof value !== 'string') return false;
  const folded = foldDigits(value.trim());
  if (!DATE_RE.test(folded)) return false;
  const [y, m, d] = folded.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function validDateOrNull(value) {
  const clean = foldDigits(text(value));
  return isValidWelcomePackDate(clean) ? clean : null;
}

// Fix 1: only a plain decimal figure is money. A boolean, an array,
// hex ('0xBB8') or exponent ('3e3') string must not silently become
// a monthly amount; Urdu-digit and comma-grouped plain decimals are
// read. Sub-paisa precision and absurd magnitudes are refused
// instead of rounded or printed.
function moneyOrNull(value) {
  let number;
  if (typeof value === 'number') {
    number = value;
  } else if (typeof value === 'string') {
    // Re-audit: 'Rs 1,500' / 'PKR 1500' and grouped-space '1 500'
    // are the amount meant, like the comma-grouped form.
    const clean = unwrapBracket(foldDigits(value.trim()).replace(/\s*(?:rupees?|rupay)$/i, '').trim())
      // Re-audit 1959 fix 3: Pakistani suffix forms '1500/-',
      // '1500 Rs', 'Rs. 1,500/-' are the amount meant.
      .replace(/\s*(?:\/-|rs\.?|pkr)$/i, '')
      .replace(/^(?:rs\.?|pkr)\s*/i, '')
      .replace(/\s*(?:\/-)$/, '')
      .replace(/,/g, '')
      .replace(/^(\d[\d ]*\d|\d)(\.\d{1,2})?$/, (m, whole, frac) => whole.replace(/ /g, '') + (frac || ''));
    if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
    number = Number(clean);
  } else {
    return null;
  }
  if (!Number.isFinite(number) || number < 0 || number > 10000000) return null;
  const cents = Math.round(number * 100);
  if (Math.abs(number * 100 - cents) > 1e-6) return null;
  return cents / 100;
}

// Fix 2: a due day is a whole day 1-31, plain or Urdu digits. A
// boolean, 5.9, hex or an array must not be floored/coerced to a day
// the operator never set.
function validDueDayOrNull(value) {
  let day;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) return null;
    day = value;
  } else if (typeof value === 'string') {
    // Re-audit 1959 fix 4: an ordinal due day ('5th', '۱st') is day 5.
    const clean = unwrapBracket(foldDigits(value.trim())).replace(/(\d)(?:st|nd|rd|th)$/i, '$1');
    if (!/^\d{1,2}$/.test(clean)) return null;
    day = Number(clean);
  } else {
    return null;
  }
  return day >= 1 && day <= 31 ? day : null;
}

function cleanMethodList(value) {
  // Re-audit 1959 fix 2: a comma/semicolon string of methods
  // ('Cash, Easypaisa') is recovered, placeholder entries dropped.
  if (typeof value === 'string') value = value.split(/[,;\/|·]/);
  if (!Array.isArray(value)) return [];
  const methods = [];
  const seen = new Set();
  for (const method of value) {
    const clean = realText(method);
    const key = accentKey(clean);
    if (clean && !seen.has(key)) { seen.add(key); methods.push(clean); }
  }
  return methods;
}

export function normalizeWelcomePackVariant(value) {
  // Re-audit 1959 fix 5: the language code 'ur' and the Urdu word
  // for Urdu pick the Urdu draft, like 'urdu' itself.
  const clean = text(value).toLowerCase();
  return clean === WELCOME_PACK_VARIANTS.URDU || clean === 'ur' || clean === 'اردو'
    ? WELCOME_PACK_VARIANTS.URDU
    : WELCOME_PACK_VARIANTS.ROMAN;
}

export function formatWelcomePackAmount(value) {
  const amount = moneyOrNull(value);
  if (amount === null) return '';
  const formatter = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `PKR ${formatter.format(amount)}`;
}

export function formatWelcomePackDate(value) {
  if (!isValidWelcomePackDate(value)) return '';
  const [y, m, d] = foldDigits(value.trim()).split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function ordinalDay(day) {
  if (day === 1 || day === 21 || day === 31) return `${day}st`;
  if (day === 2 || day === 22) return `${day}nd`;
  if (day === 3 || day === 23) return `${day}rd`;
  return `${day}th`;
}

// The welcome pack model for ONE customer. status is 'ready' only
// when package, monthly amount, and a due date (specific date, or a
// due-day rule) are all recorded; otherwise status is 'incomplete'
// and `missing` names exactly what is absent. Nothing is invented:
// a missing field stays null in the model.
export function buildWelcomePack(input = {}) {
  const source = input ?? {};
  // Re-audit 2 fix 4: snake_case backup/import aliases read like
  // the camelCase fields; stored spelling is never rewritten.
  const customerId = text(safeGet(source, 'customerId') ?? safeGet(source, 'customer_id') ?? safeGet(source, 'id'));
  const customerName = realText(safeGet(source, 'customerName') ?? safeGet(source, 'customer_name') ?? safeGet(source, 'name'));
  const packageName = realText(safeGet(source, 'package') ?? safeGet(source, 'package_name') ?? safeGet(source, 'packageSpeed') ?? safeGet(source, 'package_speed'));
  const monthlyAmount = moneyOrNull(safeGet(source, 'monthlyAmount') ?? safeGet(source, 'monthly_amount') ?? safeGet(source, 'monthlySellingAmount') ?? safeGet(source, 'monthly_selling_amount'));
  const dueDate = validDateOrNull(safeGet(source, 'dueDate') ?? safeGet(source, 'due_date'));
  const dueDay = validDueDayOrNull(safeGet(source, 'dueDay') ?? safeGet(source, 'due_day'));
  const paymentMethods = cleanMethodList(safeGet(source, 'paymentMethods') ?? safeGet(source, 'payment_methods'));
  const supportContact = canonicalSupport(safeGet(source, 'supportContact') ?? safeGet(source, 'support_contact') ?? safeGet(source, 'supportPhone') ?? safeGet(source, 'support_phone'));

  const missing = [];
  if (!packageName) missing.push('package');
  if (monthlyAmount === null) missing.push('monthly-amount');
  if (!dueDate && dueDay === null) missing.push('due-date');

  return {
    customerId,
    customerName,
    package: packageName,
    monthlyAmount,
    dueDate,
    dueDay,
    paymentMethods,
    supportContact,
    status: missing.length === 0 ? 'ready' : 'incomplete',
    missing,
  };
}

// Map a customer record to a welcome pack, the way
// previewFromCustomer maps one to a first-bill preview: package and
// monthly amount come from the profile's own fields, and the due date
// comes from the customer's latest bill that carries a valid due
// date, if any. Caller options override: dueDate, dueDay,
// paymentMethods, supportContact.
export function welcomePackFromCustomer(customer = {}, options = {}) {
  const source = customer ?? {};
  const opts = options ?? {};
  // Fix 4: the LATEST valid due date wins (bills are not guaranteed
  // sorted), and a deleted/archived/cancelled/void bill never sets
  // the welcome due date.
  let latestDueDate = null;
  const bills = safeGet(source, 'bills');
  for (const bill of Array.isArray(bills) ? bills : []) {
    if (!bill || typeof bill !== 'object') continue;
    // Re-audit 1959 fix 7: gone-bill variants ('Deleted!', 'voided',
    // 'trashed', isDeleted/isArchived flags) never set the due date.
    const status = placeholderKey(safeGet(bill, 'status'));
    if (strictFlag(safeGet(bill, 'deleted')) || strictFlag(safeGet(bill, 'archived')) || strictFlag(safeGet(bill, 'cancelled'))
      || strictFlag(safeGet(bill, 'isDeleted')) || strictFlag(safeGet(bill, 'isArchived'))
      || ['deleted', 'archived', 'cancelled', 'canceled', 'void', 'voided', 'trashed'].includes(status)) continue;
    const due = validDateOrNull(safeGet(bill, 'dueDate'));
    if (due && (latestDueDate === null || due > latestDueDate)) latestDueDate = due;
  }
  return buildWelcomePack({
    customerId: safeGet(source, 'id') ?? safeGet(source, 'customerId'),
    customerName: safeGet(source, 'name') ?? safeGet(source, 'customerName'),
    package: safeGet(source, 'packageSpeed') ?? safeGet(source, 'package'),
    monthlyAmount: safeGet(source, 'monthlySellingAmount') ?? safeGet(source, 'monthlyAmount'),
    dueDate: validDateOrNull(safeGet(opts, 'dueDate')) ?? latestDueDate,
    dueDay: safeGet(opts, 'dueDay') ?? null,
    paymentMethods: safeGet(opts, 'paymentMethods') ?? [],
    supportContact: safeGet(opts, 'supportContact') ?? safeGet(opts, 'supportPhone') ?? '',
  });
}

function dueLineRoman(pack) {
  if (pack.dueDate) return `Aap ka bill ${formatWelcomePackDate(pack.dueDate)} tak ada karna hai.`;
  if (pack.dueDay !== null) return `Bill har mahine ki ${ordinalDay(pack.dueDay)} tareekh tak ada karna hai.`;
  return `Due date: ${WELCOME_PACK_NOT_SET} — please confirm before sending.`;
}

function dueLineUrdu(pack) {
  if (pack.dueDate) return `آپ کا بل ${formatWelcomePackDate(pack.dueDate)} تک ادا کرنا ہے۔`;
  if (pack.dueDay !== null) return `بل ہر مہینے کی ${pack.dueDay} تاریخ تک ادا کرنا ہے۔`;
  return `آخری تاریخ: درج نہیں — بھیجنے سے پہلے تصدیق کر لیں۔`;
}

// The draft text itself, in the requested variant. A missing field
// renders as "Not set" in the preview text — the operator sees the
// gap before sending instead of the customer receiving a guessed
// figure. The receipt/Waada lines are fixed guidance, never a record:
// they promise nothing and change no promise.
export function buildWelcomePackDraft(pack, variant = WELCOME_PACK_VARIANTS.ROMAN) {
  // Fix 5: a raw/partial pack object is normalised through
  // buildWelcomePack instead of crashing on a missing field list.
  const model = buildWelcomePack(pack && typeof pack === 'object' ? pack : {});
  variant = normalizeWelcomePackVariant(variant);
  const name = model.customerName || '—';
  const packageLine = model.package || WELCOME_PACK_NOT_SET;
  const amountLine = model.monthlyAmount === null
    ? WELCOME_PACK_NOT_SET
    : formatWelcomePackAmount(model.monthlyAmount);
  const methodsLine = model.paymentMethods.length > 0
    ? model.paymentMethods.join(', ')
    : WELCOME_PACK_NOT_SET;
  if (variant === WELCOME_PACK_VARIANTS.URDU) {
    const lines = [
      `السلام علیکم ${name}، شاہدرہ فائبر نیٹ میں خوش آمدید!`,
      `آپ کا پیکیج: ${packageLine}۔ ماہانہ رقم: ${amountLine}۔`,
      dueLineUrdu(model),
      `ادائیگی کے طریقے: ${methodsLine}۔`,
      'رسید ضرور سنبھال کر رکھیں — یہی آپ کی ادائیگی کا ثبوت ہے۔ اگر وقت پر ادا نہ کر سکیں تو آخری تاریخ سے پہلے ہمیں بتا دیں، ہم وعدہ (Waada) کی تاریخ طے کر سکتے ہیں۔',
    ];
    if (model.supportContact) lines.push(`رابطہ: ${model.supportContact}۔`);
    lines.push('شکریہ!');
    return { variant: WELCOME_PACK_VARIANTS.URDU, text: lines.join(' ') };
  }
  const lines = [
    `Assalam-o-Alaikum ${name}, Shahdara Fiber Net mein khush aamdeed!`,
    `Aap ka package: ${packageLine}. Monthly amount: ${amountLine}.`,
    dueLineRoman(model),
    `Payment methods: ${methodsLine}.`,
    'Receipt zaroor sambhal kar rakhein — yehi aap ki adaigi ka saboot hai. Agar waqt par ada na kar sakein to due date se pehle humein batayein, hum Waada (promise) date tay kar sakte hain.',
  ];
  if (model.supportContact) lines.push(`Support ke liye rabta karein: ${model.supportContact}.`);
  lines.push('Shukriya!');
  return { variant: WELCOME_PACK_VARIANTS.ROMAN, text: lines.join(' ') };
}

// Plan 600 — the preview chrome renders through a caller-supplied
// labels object (the 591 header-strip pattern), so this module stays
// import-free. Defaults are the English strings, so old callers (and
// old tests) keep byte-identical output.
const DEFAULT_WELCOME_PACK_LABELS = {
  unavailable: 'Welcome pack unavailable.',
  ready: 'Welcome pack ready for {name} — {package}, {amount}.',
  incomplete: 'Welcome pack incomplete — missing: {list}.',
  notSent: 'Welcome pack not sent yet — send it once at activation.',
  sent1: 'Welcome pack sent on {date}.',
  sentN1: 'Welcome pack sent on {date} and 1 more time — re-send anytime from here.',
  sentN: 'Welcome pack sent on {date} and {count} more times — re-send anytime from here.',
  package: 'Package:',
  monthlyAmount: 'Monthly amount:',
  due: 'Due:',
  paymentMethods: 'Payment methods:',
  support: 'Support:',
  missing: 'Missing on the profile: {list} — set it on the profile before sending, so the customer never receives a guessed figure.',
  dueEveryMonth: '{day} of every month',
  notSet: 'Not set',
};
function wpLabel(labels, key) {
  const value = safeGet(labels, key);
  return (typeof value === 'string' && value !== '') ? value : DEFAULT_WELCOME_PACK_LABELS[key];
}
function wpFill(template, params) {
  let out = String(template);
  for (const [k, v] of Object.entries(params || {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export function welcomePackSummaryText(pack, labels = DEFAULT_WELCOME_PACK_LABELS) {
  if (!pack || typeof pack !== 'object') return wpLabel(labels, 'unavailable');
  pack = buildWelcomePack(pack);
  if (pack.status === 'ready') {
    return wpFill(wpLabel(labels, 'ready'), { name: pack.customerName || 'this customer', package: pack.package, amount: formatWelcomePackAmount(pack.monthlyAmount) });
  }
  return wpFill(wpLabel(labels, 'incomplete'), { list: pack.missing.join(', ') });
}

// Append a send to the log (time, channel), returning a new list.
// Entries without a customer id or a send time are ignored: a logged
// send always carries a real send time. The log never touches a
// payment, bill, Waada, or lifecycle record.
// Fix 6: a logged send carries a REAL send time — a valid date or
// datetime (Urdu digits folded), never free text — a numeric
// customer id is read, an invisible-only channel falls back to
// whatsapp, and an exact duplicate send is not logged twice.
function validSentAtOrNull(value) {
  const clean = foldDigits(text(value));
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(clean);
  if (!match || !isValidWelcomePackDate(match[1])) return null;
  if (match[2] !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59)) return null;
  const offset = /([+-])(\d{2}):?(\d{2})$/.exec(clean);
  if (offset && (Number(offset[2]) > 14 || Number(offset[3]) > 59)) return null;
  return clean;
}

export function logWelcomePackSent(log, { customerId, sentAt, channel, variant } = {}) {
  const list = Array.isArray(log) ? [...log] : [];
  const id = text(customerId);
  const time = validSentAtOrNull(sentAt);
  if (!id || !time) return list;
  const entry = {
    customerId: id,
    sentAt: time,
    // Re-audit 1959 fix 8 (cont.): channel folds case and a
    // placeholder channel falls back to whatsapp.
    channel: realText(channel).toLowerCase().replace(/[!?.]+$/, '') || 'whatsapp',
    variant: normalizeWelcomePackVariant(variant),
  };
  // Re-audit 2 fix 7: a snake_case stored send (customer_id /
  // sent_at) is the same send; channel punctuation folds too.
  const duplicate = list.some((item) => item && typeof item === 'object'
    && idKey(safeGet(item, 'customerId') ?? safeGet(item, 'customer_id')) === idKey(entry.customerId)
    && validSentAtOrNull(safeGet(item, 'sentAt') ?? safeGet(item, 'sent_at')) === entry.sentAt
    && (realText(safeGet(item, 'channel')).toLowerCase().replace(/[!?.]+$/, '') || 'whatsapp') === entry.channel
    && normalizeWelcomePackVariant(safeGet(item, 'variant')) === entry.variant);
  if (!duplicate) list.push(entry);
  return list;
}

export function findWelcomePackSends(log, customerId) {
  const id = idKey(customerId);
  if (!id || !Array.isArray(log)) return [];
  return log.filter((entry) => entry && typeof entry === 'object' && idKey(safeGet(entry, 'customerId') ?? safeGet(entry, 'customer_id')) === id);
}

export function welcomePackSentText(sends, labels = DEFAULT_WELCOME_PACK_LABELS) {
  // Fix 7: only sends with a real send time count, and the FIRST
  // send shown is the earliest, not whatever order the log is in.
  const list = (Array.isArray(sends) ? sends : [])
    .map((entry) => validSentAtOrNull(entry && typeof entry === 'object' ? safeGet(entry, 'sentAt') : undefined))
    .filter(Boolean)
    .sort();
  if (list.length === 0) return wpLabel(labels, 'notSent');
  const shown = formatWelcomePackDate(list[0].slice(0, 10));
  if (list.length === 1) return wpFill(wpLabel(labels, 'sent1'), { date: shown });
  if (list.length - 1 === 1) return wpFill(wpLabel(labels, 'sentN1'), { date: shown });
  return wpFill(wpLabel(labels, 'sentN'), { date: shown, count: list.length - 1 });
}

export function welcomePackHtml(pack, { draftText = '', sends = [], labels = DEFAULT_WELCOME_PACK_LABELS } = {}) {
  if (!pack || typeof pack !== 'object') return `<p class="empty-state">${escapeHtml(wpLabel(labels, 'unavailable'))}</p>`;
  pack = buildWelcomePack(pack);
  const notSet = wpLabel(labels, 'notSet');
  const fields = [
    `${wpLabel(labels, 'package')} ${pack.package ? escapeHtml(pack.package) : notSet}`,
    `${wpLabel(labels, 'monthlyAmount')} ${pack.monthlyAmount === null ? notSet : escapeHtml(formatWelcomePackAmount(pack.monthlyAmount))}`,
    `${wpLabel(labels, 'due')} ${pack.dueDate ? escapeHtml(formatWelcomePackDate(pack.dueDate)) : pack.dueDay !== null ? escapeHtml(wpFill(wpLabel(labels, 'dueEveryMonth'), { day: ordinalDay(pack.dueDay) })) : notSet}`,
    `${wpLabel(labels, 'paymentMethods')} ${pack.paymentMethods.length > 0 ? escapeHtml(pack.paymentMethods.join(', ')) : notSet}`,
  ];
  if (pack.supportContact) fields.push(`${wpLabel(labels, 'support')} ${escapeHtml(pack.supportContact)}`);
  const missingNote = pack.missing.length > 0
    ? `<p class="welcome-pack-missing">${escapeHtml(wpFill(wpLabel(labels, 'missing'), { list: pack.missing.join(', ') }))}</p>`
    : '';
  return `<p>${escapeHtml(welcomePackSummaryText(pack, labels))}</p>`
    + `<ul class="welcome-pack-fields">${fields.map((field) => `<li>${field}</li>`).join('')}</ul>`
    + missingNote
    + (draftText ? `<p class="welcome-pack-draft">${escapeHtml(draftText)}</p>` : '')
    + `<p id="welcomePackSent">${escapeHtml(welcomePackSentText(sends, labels))}</p>`;
}
