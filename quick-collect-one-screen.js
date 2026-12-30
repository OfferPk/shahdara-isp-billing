// Plan 426 — Quick Collect one-screen payment flow:
// one single screen for the whole quick payment (customer, amount,
// method, save) with no navigation in between. The screen only
// collects the four fields and validates them into a draft; the
// payment itself is recorded by the normal Quick Collect submit
// path, so a payment recorded on the one screen appears in the
// ledger exactly as a payment recorded the normal way. Leaving the
// screen without saving records nothing: this module records
// nothing, keeps no store, and never changes any bill, payment
// total, or customer record by itself.
//
// QC Modal Fix: the customer field is a searchable combobox (not a
// native select) and the method field is a row of colour-coded
// 1-tap pills (not a native select) — the dark native selects are
// gone. The combobox choices come from the picker pool entries
// (id, name, number, mohalla, totalDues), pending-dues customers
// first; the pills group the offered methods (Cash, Easypaisa,
// JazzCash, NayaPay/Raast/Bank Transfer, Shop Drop-off) while the
// value each pill submits stays the exact stored method string —
// the shop pill is an alias over the two named shops ('Hassan Balla
// Shop' vs 'Waseem Abbasi Shop', canonicalised from the stored
// list's four spellings), and NayaPay/Raast/Bank stay three distinct
// values. The amount field is a POS-style display with a fixed PKR
// badge, and the save button names the amount it will save.
export const QUICK_COLLECT_ONE_SCREEN_CHOOSE_CUSTOMER_TEXT = 'Choose customer';
export const QUICK_COLLECT_ONE_SCREEN_CHOOSE_METHOD_TEXT = 'Choose method';
export const QUICK_COLLECT_ONE_SCREEN_SAVE_TEXT = '✓ Save Payment';
export const QUICK_COLLECT_ONE_SCREEN_BACK_TEXT = 'Back to picker';
export const QUICK_COLLECT_ONE_SCREEN_NO_CUSTOMER_TEXT = 'Choose a customer first.';
export const QUICK_COLLECT_ONE_SCREEN_NO_AMOUNT_TEXT = 'Enter an amount greater than zero.';
export const QUICK_COLLECT_ONE_SCREEN_NO_METHOD_TEXT = 'Choose a payment method.';
export const QUICK_COLLECT_ONE_SCREEN_BAD_DATE_TEXT = 'The payment date is not a valid date.';
export const QUICK_COLLECT_ONE_SCREEN_BAD_MONTH_TEXT = 'The bill month is not a valid month.';
export const QUICK_COLLECT_ONE_SCREEN_CUSTOMER_SEARCH_PLACEHOLDER = 'Type #ID, name or mohalla…';
export const QUICK_COLLECT_ONE_SCREEN_SHOP_LABEL = 'Shop Drop-off';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Damaged-record guards: invisible/bidi text, placeholder words, and
// archived spellings from imported data must never be read as real.
function cleanText(value) {
  return String(value ?? '')
    .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\u0640]/g, '')
    .replace(/\s+/g, ' ').trim();
}
function foldKey(value) {
  return cleanText(value).toLowerCase()
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/\u0629/g, '\u06c1').replace(/\u0647/g, '\u06c1').replace(/\u0649/g, '\u06cc')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u06cc')
    .replace(/[.!؟۔:]+$/g, '').trim();
}
const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'n.a', 'null', 'undefined', 'unknown', 'not recorded', 'not set', 'none', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholder(value) {
  const key = foldKey(value);
  if (PLACEHOLDERS.has(key)) return true;
  // A compound placeholder ("N/A / نامعلوم") is still no identity:
  // every part must itself be a placeholder word.
  const parts = key.split(/\s+\/\s+|\s*\|\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => PLACEHOLDERS.has(part));
}
function safeGet(record, key) {
  try { return record?.[key]; } catch { return undefined; }
}
function isArchivedVariant(record) {
  const truthy = (v) => v === true || v === 1
    || ['true', 'yes', 'archived', 'deleted', 'cancelled', 'canceled', 'cancel', 'void', 'voided', 'gone', 'inactive', 'ہاں', 'جی ہاں', 'منسوخ', 'حذف', 'ختم', 'بند'].includes(foldKey(v));
  return ['archived', 'isArchived', 'is_archived', 'deleted', 'isDeleted', 'is_deleted',
    'cancelled', 'isCancelled', 'is_canceled', 'canceled', 'voided', 'isVoided', 'is_voided',
    'void', 'gone', 'inactive', 'isInactive'].some((key) => truthy(safeGet(record, key)))
    || ['archived', 'deleted', 'cancelled', 'canceled', 'cancel', 'void', 'voided', 'gone', 'inactive', 'removed', 'closed', 'منسوخ', 'حذف', 'ختم', 'بند'].includes(foldKey(safeGet(record, 'status')))
    || ['archived', 'deleted', 'cancelled', 'canceled', 'cancel', 'void', 'voided', 'gone', 'inactive', 'removed', 'closed', 'منسوخ', 'حذف', 'ختم', 'بند'].includes(foldKey(safeGet(record, 'state')));
}
function foldDigits(value) {
  return String(value ?? '').normalize('NFKC').replace(/\u0640/g, '')
    .replace(/(\d)\ufe0f?\u20e3/g, '$1')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.');
}
function stripCurrency(text) {
  let out = text.trim();
  out = out.replace(/^(?:rs\.?\s*:?|pkr\s*(?:\/-)?\s*:?|rupees?|روپے|روپیہ|روپيہ)\s*:?\s*/i, '');
  out = out.replace(/\s*(?:rs\.?|pkr|rupees?|روپے|روپیہ|روپيہ)(?:\s*[:۔.]|\s*\/-)?$/i, '');
  out = out.replace(/\s*(?:\/-)$/i, '');
  return out.trim();
}
// Strict grouped money text (Urdu/fullwidth digits read as typed);
// bad grouping, hex, or exponent text is never a typed figure.
function strictMoneyText(value) {
  if (typeof value !== 'string') return null;
  const text = stripCurrency(foldDigits(value).trim()).replace(/\s+/g, ' ');
  // A lakh/hazar word figure reads whole; a glued suffix refuses.
  const word = /^(ڈیڑھ|ڈھائی|\d{1,3}(?:[ ,]\d{3})+|\d+(?:\.\d{1,2})?)\s*(lakhs?|lacs?|لاکھ|لاكھ|thousands?|hazar|ہزار|هزار|hundreds?|سو)$/i.exec(text);
  if (word) {
    const baseFigure = word[1] === 'ڈیڑھ' ? 1.5 : word[1] === 'ڈھائی' ? 2.5 : Number(word[1].replace(/[ ,]/g, ''));
    return baseFigure * (/lakh|lac|لاکھ|لاكھ/i.test(word[2]) ? 100000 : /hundred|سو/i.test(word[2]) ? 100 : 1000);
  }
  // Space grouping is validated western/lakh, like comma grouping;
  // a damaged space grouping never merges its digits. A second
  // decimal point is a damaged figure, never a paisa tail dropped.
  if (/^(\d{1,3}( \d{3})+|\d{1,2}( \d{2})* \d{3})(\.\d{1,2})?$/.test(text)) {
    return Number(text.replace(/ /g, ''));
  }
  if (!/^(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(text)) return null;
  return Number(text.replace(/,/g, ''));
}
function strictCents(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim().replace(/\s+/g, ' ');
  if (/^-?(\d{1,3}( \d{3})+|\d{1,2}( \d{2})* \d{3})$/.test(text)) {
    const spaced = Number(text.replace(/ /g, ''));
    return Number.isSafeInteger(spaced) ? spaced : null;
  }
  if (!/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})$/.test(text)) return null;
  const cents = Number(text.replace(/,/g, ''));
  return Number.isSafeInteger(cents) ? cents : null;
}
const METHOD_URDU_KEYS = new Map([
  ['نقد', 'cash'], ['نقدی', 'cash'], ['ایزی پیسہ', 'easypaisa'], ['ایزیپیسہ', 'easypaisa'],
  ['جاز کیش', 'jazzcash'], ['جازکیش', 'jazzcash'], ['نیا پے', 'nayapay'], ['راست', 'raast'],
  ['بینک ٹرانسفر', 'bank transfer'],
]);
const METHOD_CANONICAL = new Map([
  ['cash', 'Cash'], ['easypaisa', 'Easypaisa'], ['jazzcash', 'JazzCash'],
  ['nayapay', 'NayaPay'], ['raast', 'Raast'], ['bank transfer', 'Bank Transfer'],
]);
// A method may ride as a plain name or a { name } record; an empty
// or placeholder primary falls to the alternate key.
function methodTextOf(value) {
  if (typeof value === 'string' || typeof value === 'number') return cleanText(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of ['name', 'method', 'value', 'label', 'payment_method', 'paymentMethod']) {
      const text = methodTextOf(safeGet(value, key));
      if (text && !isPlaceholder(text)) return text;
    }
  }
  return '';
}
const METHOD_COMPACT_KEYS = new Map([
  ['jazzcash', 'jazzcash'], ['easypaisa', 'easypaisa'], ['nayapay', 'nayapay'],
  ['banktransfer', 'bank transfer'], ['نیاپے', 'nayapay'], ['بینک', 'bank transfer'],
  ['جازکیش', 'jazzcash'], ['ایزیپیسہ', 'easypaisa'],
]);
function methodKey(value) {
  const key = foldKey(methodTextOf(value) || value);
  const urdu = METHOD_URDU_KEYS.get(key);
  if (urdu) return urdu;
  return METHOD_COMPACT_KEYS.get(key.replace(/[\s-]+/g, '')) ?? key;
}
function canonicalMethodName(value) {
  const text = methodTextOf(value).replace(/[.!؟۔:]+$/g, '').trim();
  return METHOD_CANONICAL.get(methodKey(text)) ?? text;
}

function customerDisplayName(customer) {
  if (!customer || typeof customer !== 'object') return '';
  for (const key of ['name', 'customerName', 'customer_name', 'fullName', 'full_name']) {
    const name = cleanText(safeGet(customer, key) ?? '');
    if (name && !isPlaceholder(name)) return name;
  }
  return '';
}

function customerDisplayNumber(customer) {
  if (!customer || typeof customer !== 'object') return '';
  for (const key of ['customerNumber', 'number', 'customer_number', 'accountNumber', 'account_number', 'customer_no']) {
    const text = foldDigits(cleanText(safeGet(customer, key) ?? '')).replace(/^#+/, '').trim();
    if (text && !isPlaceholder(text)) return text;
  }
  return '';
}

function customerIdOf(record) {
  for (const key of ['id', 'customer_id', 'customerId']) {
    const id = cleanText(safeGet(record, key) ?? '');
    if (id && !isPlaceholder(id)) return id;
  }
  return cleanText(safeGet(record, 'id') ?? '');
}

// The customer options for the one-screen picker, sorted by name so
// the operator finds the customer without scrolling a long list.
// Entries without a usable id or name are skipped, never guessed.
// Archived customers are skipped too — the same rule as the picker
// (getPendingCollectionCustomers): an archived customer cannot
// receive payments, so the one screen never offers one.
export function quickCollectOneScreenCustomerOptions(customers) {
  const list = Array.isArray(customers) ? customers : [];
  const options = [];
  const seenIds = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const customer = { archived: isArchivedVariant(raw) };
    if (customer.archived) continue;
    const id = customerIdOf(raw);
    const name = customerDisplayName(raw);
    const idKey = foldKey(foldDigits(id).replace(/^#+/, ''));
    if (isPlaceholder(id) || !name || seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    const number = customerDisplayNumber(raw);
    options.push({ value: id, label: number ? `${name} (#${number})` : name });
  }
  options.sort((a, b) => a.label.toLowerCase().localeCompare(b.label.toLowerCase()));
  return options;
}

// The method options for the one-screen picker, in the caller's
// order. Empty entries are skipped, never offered as a choice.
export function quickCollectOneScreenMethodOptions(methods) {
  const list = Array.isArray(methods) ? methods : [];
  const options = [];
  const seenMethods = new Set();
  for (const method of list) {
    const rawValue = methodTextOf(method).replace(/[.!؟۔:]+$/g, '').trim();
    if (isPlaceholder(rawValue)) continue;
    const key = methodKey(rawValue);
    if (seenMethods.has(key)) continue;
    seenMethods.add(key);
    const value = canonicalMethodName(rawValue);
    options.push({ value, label: value });
  }
  return options;
}

// The amount on the one screen, in cents. A null, undefined, empty,
// or boolean figure is "not a number", never zero; a figure that is
// not finite or not greater than zero is not an amount either.
export function quickCollectOneScreenAmountCents(amountText) {
  if (amountText === null || amountText === undefined || typeof amountText === 'boolean') return null;
  // Plain decimal only (Urdu/Arabic digits read as typed): exponent
  // or hex text is never a typed amount, and a sub-cent figure must
  // never round down to a saveable PKR 0 draft.
  // An ASCII comma stays rejected (the typed-amount pin); only the
  // Urdu/fullwidth thousand separators fold into a grouped figure.
  if (typeof amountText === 'string' && amountText.includes(',')) return null;
  const amount = typeof amountText === 'number' ? amountText : strictMoneyText(amountText);
  if (amount === null) return null;
  if (typeof amountText === 'number' && Math.abs(amount * 100 - Math.round(amount * 100)) >= 1e-9) return null;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999) return null;
  const cents = Math.round(amount * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// PKR amounts on the one screen use the app's min-0 decimals: whole
// rupees print without decimals, paisa prints only when present.
export function quickCollectOneScreenFormatAmount(cents) {
  const value = strictCents(cents);
  if (value === null) return '';
  const rupees = value / 100;
  return `PKR ${rupees.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

// The dues line shown once a customer is picked on the one screen.
// Empty when the dues figure is not a usable number. (Plan 525: the
// line names the payable figure — the same figure the amount field
// prefills — so a pending charge never makes the line disagree with
// the amount above it. The caller passes the prefilled figure; this
// function only formats and labels it.)
export function quickCollectOneScreenDuesText(duesCents) {
  const value = strictCents(duesCents);
  if (value === null || value < 0) return '';
  return `Total payable: ${quickCollectOneScreenFormatAmount(value)}`;
}

// The save button's label for the typed amount: the amount inside
// the label once there is one to save ("✓ Save Payment
// (PKR 3,000)"), the plain label while the amount is empty. The
// label only names the figure; it never changes it.
export function quickCollectOneScreenSaveLabel(amountText) {
  const cents = quickCollectOneScreenAmountCents(amountText);
  if (cents === null) return QUICK_COLLECT_ONE_SCREEN_SAVE_TEXT;
  return `${QUICK_COLLECT_ONE_SCREEN_SAVE_TEXT} (${quickCollectOneScreenFormatAmount(cents)})`;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 0;
}

// A strict YYYY-MM-DD date. A month-only value or an impossible day
// (for example 2026-02-30) is not a date, never a guessed one.
export function quickCollectOneScreenIsStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  return true;
}

// A strict YYYY-MM bill month.
export function quickCollectOneScreenIsStrictMonth(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})[-/.](\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return false;
  const month = Number(match[2]);
  return Number(match[1]) >= 1 && month >= 1 && month <= 12;
}

// Validate the four one-screen fields into a payment draft. The date
// and month are optional here: an empty date means today and an empty
// month means the customer's target month, both supplied by the
// caller at save time, exactly as the normal form defaults them. A
// draft that fails validation names the field that needs fixing, so
// the screen can point the operator straight at it.
export function quickCollectOneScreenDraft(input = {}) {
  const firstField = (keys) => {
    for (const key of keys) {
      const value = safeGet(input, key);
      if (value === undefined || value === null || value === '') continue;
      // A placeholder primary is no value: the alternate key counts.
      if (typeof value === 'string' && isPlaceholder(value)) continue;
      return value;
    }
    return safeGet(input, keys[0]);
  };
  const customerId = firstField(['customerId', 'customer_id']);
  const amountText = firstField(['amountText', 'amount']);
  const method = firstField(['method', 'payment_method', 'paymentMethod']);
  const methods = firstField(['methods', 'payment_methods', 'paymentMethods']);
  const dateText = firstField(['dateText', 'payment_date', 'paymentDate', 'date']);
  const month = firstField(['month', 'bill_month', 'billMonth']);
  const customer = cleanText(customerId ?? '');
  if (isPlaceholder(customer)) {
    return { ok: false, field: 'customer', reason: QUICK_COLLECT_ONE_SCREEN_NO_CUSTOMER_TEXT };
  }
  const amountCents = quickCollectOneScreenAmountCents(amountText);
  if (amountCents === null) {
    return { ok: false, field: 'amount', reason: QUICK_COLLECT_ONE_SCREEN_NO_AMOUNT_TEXT };
  }
  let pickedMethod = methodTextOf(method).replace(/[.!؟۔:]+$/g, '').trim();
  if (isPlaceholder(pickedMethod)) {
    return { ok: false, field: 'method', reason: QUICK_COLLECT_ONE_SCREEN_NO_METHOD_TEXT };
  }
  if (Array.isArray(methods) && methods.length > 0) {
    const offered = methods.map((entry) => methodTextOf(entry).replace(/[.!؟۔:]+$/g, '').trim()).filter((entry) => !isPlaceholder(entry));
    const canonical = offered.find((entry) => methodKey(entry) === methodKey(pickedMethod));
    if (!canonical) {
      return { ok: false, field: 'method', reason: QUICK_COLLECT_ONE_SCREEN_NO_METHOD_TEXT };
    }
    pickedMethod = canonicalMethodName(canonical);
  }
  let date = foldDigits(dateText ?? '').trim().replace(/[/.]/g, '-');
  // A date-time stamp canonicalises to its day; an impossible
  // clock time is a damaged date, never a guessed day.
  const dateTime = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/.exec(date);
  if (dateTime) {
    date = Number(dateTime[2]) < 24 && Number(dateTime[3]) < 60 ? dateTime[1] : date;
  }
  if (date !== '' && !quickCollectOneScreenIsStrictDate(date)) {
    return { ok: false, field: 'date', reason: QUICK_COLLECT_ONE_SCREEN_BAD_DATE_TEXT };
  }
  const billMonth = foldDigits(month ?? '').trim().replace(/[/.]/g, '-');
  if (billMonth !== '' && !quickCollectOneScreenIsStrictMonth(billMonth)) {
    return { ok: false, field: 'month', reason: QUICK_COLLECT_ONE_SCREEN_BAD_MONTH_TEXT };
  }
  return {
    ok: true,
    draft: {
      customerId: customer,
      amountCents,
      amount: amountCents / 100,
      method: pickedMethod,
      date,
      month: billMonth,
    },
  };
}

// --- QC Modal Fix: the searchable customer combobox ---
//
// The combobox choices come from the picker pool entries (the same
// entries the picker list renders), not from raw customer records:
// each entry already carries the outstanding figure, so the option
// can show its Mohalla + Outstanding badge without recomputing the
// ledger. Pending-dues customers sort on top (largest dues first,
// then name); settled customers follow by name. An entry without a
// usable id or name is skipped, never guessed; an archived entry is
// skipped too. A dues figure that is missing or unusable is NOT
// shown as Paid — the option carries no badge at all, never a
// guessed figure.
//
// The High-dues tone boundary is the caller's threshold (the shared
// QC2_HIGH_DUES_MIN_RUPEES in production, 2000 by default): at or
// above it the badge is red, below it amber — the same figure the
// "High ≥ 2k" filter uses, so the badge and the filter agree.

function comboboxDues(entry) {
  for (const key of ['totalDues', 'total_dues']) {
    const value = safeGet(entry, key);
    if (typeof value === 'number') {
      if (Number.isFinite(value) && value >= 0
        && Math.abs(value * 100 - Math.round(value * 100)) < 1e-9) return value;
    } else if (typeof value === 'string') {
      const parsed = strictMoneyText(value);
      if (parsed !== null) return parsed;
    }
  }
  for (const key of ['totalDuesCents', 'duesCents', 'total_dues_cents', 'dues_cents']) {
    const cents = strictCents(safeGet(entry, key));
    if (cents !== null && cents >= 0) return cents / 100;
  }
  return null;
}

function textOfValue(value) {
  if (typeof value === 'string' || typeof value === 'number') return cleanText(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of ['name', 'mohalla', 'mohalla_name', 'value', 'label']) {
      const text = textOfValue(safeGet(value, key));
      if (text && !isPlaceholder(text)) return text;
    }
  }
  return '';
}
function comboboxMohalla(entry) {
  for (const key of ['mohalla', 'mohalla_name', 'mohallaName', 'area', 'area_name', 'areaName']) {
    const value = textOfValue(safeGet(entry, key));
    if (value && foldKey(value) !== 'unassigned' && !isPlaceholder(value)) return value;
  }
  return 'Not recorded';
}

export function quickCollectOneScreenComboboxChoices(entries, highDuesMinRupees = 2000) {
  const list = Array.isArray(entries) ? entries : [];
  const threshold = typeof highDuesMinRupees === 'string' ? strictMoneyText(highDuesMinRupees) : Number(highDuesMinRupees);
  const highAt = Number.isFinite(threshold) && threshold > 0 ? threshold : 2000;
  const choices = [];
  const seenChoiceIds = new Set();
  for (const rawEntry of list) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
    if (isArchivedVariant(rawEntry)) continue;
    const id = customerIdOf(rawEntry);
    const name = customerDisplayName(rawEntry);
    const idKey = foldKey(foldDigits(id).replace(/^#+/, ''));
    if (isPlaceholder(id) || !name || seenChoiceIds.has(idKey)) continue;
    seenChoiceIds.add(idKey);
    const number = customerDisplayNumber(rawEntry);
    const totalDues = comboboxDues(rawEntry);
    const dueTone = totalDues === null ? 'unknown' : totalDues <= 0 ? 'paid' : totalDues >= highAt ? 'high' : 'medium';
    choices.push({
      value: id,
      name,
      number,
      // Batch6 combobox: carry match-only fields (never displayed)
      // so phone last-four and the Urdu name find the customer.
      phone: textOfValue(safeGet(rawEntry, 'phone')) || textOfValue(safeGet(rawEntry, 'whatsappPhone')),
      // Batch 9 combobox parity: a separate WhatsApp number and the
      // alias fields are match-only, exactly like the main list.
      whatsappPhone: textOfValue(safeGet(rawEntry, 'whatsappPhone')),
      // Batch21 QC5: alternate + landlord phones, match-only.
      alternatePhone: textOfValue(safeGet(rawEntry, 'alternatePhone')),
      landlordPhone: textOfValue(safeGet(rawEntry, 'landlordPhone')),
      searchAliases: [textOfValue(safeGet(rawEntry, 'fatherOrReferenceName')),
        textOfValue(safeGet(rawEntry, 'landlordOrGuarantorName')),
        ...(Array.isArray(safeGet(rawEntry, 'searchAliases')) ? safeGet(rawEntry, 'searchAliases').filter((a) => typeof a === 'string') : [])].filter(Boolean),
      nameUrdu: textOfValue(safeGet(rawEntry, 'nameUrdu')) || textOfValue(safeGet(rawEntry, 'searchUrdu')),
      mohalla: comboboxMohalla(rawEntry),
      totalDues,
      hasDues: totalDues !== null && totalDues > 0,
      dueTone,
    });
  }
  const byName = (a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  choices.sort((a, b) => {
    const aDue = a.totalDues !== null && a.totalDues > 0;
    const bDue = b.totalDues !== null && b.totalDues > 0;
    if (aDue && bDue) {
      if (a.totalDues !== b.totalDues) return b.totalDues - a.totalDues;
      return byName(a, b);
    }
    if (aDue && !bDue) return -1;
    if (!aDue && bDue) return 1;
    return byName(a, b);
  });
  return choices;
}

// The combobox filter: the typed query matches the name, the
// customer number (with or without #), or the mohalla — the same
// three the search box promises. An empty query matches everything.
export function quickCollectOneScreenComboboxFilter(choices, query = '') {
  const list = Array.isArray(choices) ? choices : [];
  const normalized = foldKey(foldDigits(cleanText(query ?? ''))).replace(/^#\s+/, '#');
  if (!normalized) return [...list];
  // Batch6 combobox: every typed token must match some field, in
  // any order ("raza ali", "ali bani", "#1 ali") — the main Quick
  // Collect list already works this way; the combobox was behind.
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const filtered = list.filter((choice) => {
    if (!choice || typeof choice !== 'object') return false;
    const number = foldDigits(cleanText(safeGet(choice, 'number') ?? safeGet(choice, 'customerNumber') ?? '')).replace(/^#+/, '');
    const value = foldDigits(cleanText(safeGet(choice, 'value') ?? safeGet(choice, 'id') ?? '')).replace(/^#+/, '');
    const aliasFields = Array.isArray(safeGet(choice, 'searchAliases')) ? safeGet(choice, 'searchAliases') : [];
    const textFields = [safeGet(choice, 'name') ?? safeGet(choice, 'fullName') ?? '',
      safeGet(choice, 'nameUrdu') ?? '', textOfValue(safeGet(choice, 'mohalla')), ...aliasFields]
      .map((field) => foldKey(field));
    // Batch 9: both numbers, +92/0092 folded to the local form.
    const localDigits = (value) => {
      let digits = foldDigits(cleanText(value ?? '')).replace(/\D/g, '');
      if (digits.startsWith('0092')) digits = `0${digits.slice(4)}`;
      else if (digits.startsWith('92') && digits.length >= 12) digits = `0${digits.slice(2)}`;
      return digits;
    };
    const phoneDigitsList = [localDigits(safeGet(choice, 'phone')), localDigits(safeGet(choice, 'whatsappPhone')),
      localDigits(safeGet(choice, 'alternatePhone')), localDigits(safeGet(choice, 'landlordPhone'))].filter(Boolean);
    return tokens.every((token) => {
      if (token.startsWith('#')) {
        // Batch10 QC: "#0102" names customer 102 exactly.
        const bare = token.replace(/^#+/, '').replace(/^0+(?=\d)/, '');
        const canon = (v) => v.replace(/^0+(?=\d)/, '');
        return (number !== '' && canon(number) === bare) || (value !== '' && canon(value) === bare);
      }
      if (textFields.some((field) => field.includes(token))) return true;
      if (number !== '' && number.includes(token)) return true;
      if (value !== '' && value === token) return true;
      let digits = token.replace(/\D/g, '');
      if (digits.startsWith('0092')) digits = `0${digits.slice(4)}`;
      else if (digits.startsWith('92') && digits.length >= 12) digits = `0${digits.slice(2)}`;
      return digits.length >= 3 && phoneDigitsList.some((stored) => stored.includes(digits));
    });
  });
  // Batch10 QC: a bare exact number ("102", "0102", "# 102") lifts
  // that customer first — dues order decides the rest, as before.
  const exactQuery = /^#?\s*0*(\d+)$/.exec(normalized);
  if (!exactQuery) return filtered;
  const isExact = (choice) => {
    const n = foldDigits(cleanText(safeGet(choice, 'number') ?? safeGet(choice, 'customerNumber') ?? '')).replace(/^#+/, '').replace(/^0+(?=\d)/, '');
    return n !== '' && n === exactQuery[1];
  };
  return [...filtered].sort((a, b) => (isExact(b) ? 1 : 0) - (isExact(a) ? 1 : 0));
}

function comboboxBadgeHtml(choice) {
  if (!choice || typeof choice !== 'object') return '';
  let rawDues = safeGet(choice, 'totalDues');
  if (rawDues === undefined || rawDues === null || rawDues === '' || (typeof rawDues === 'string' && isPlaceholder(rawDues))) rawDues = safeGet(choice, 'total_dues');
  let dues = typeof rawDues === 'number' ? rawDues : strictMoneyText(rawDues);
  if (typeof dues !== 'number' || !Number.isFinite(dues)) {
    for (const key of ['totalDuesCents', 'duesCents', 'total_dues_cents', 'dues_cents']) {
      const cents = strictCents(safeGet(choice, key));
      if (cents !== null && cents >= 0) { dues = cents / 100; break; }
    }
  }
  if (typeof dues !== 'number' || !Number.isFinite(dues)) return '';
  // A negative, absurd, or sub-paisa figure is damaged: no badge,
  // never a green Paid or a fantasy Due figure.
  if (dues < 0 || dues > 999999999
    || Math.abs(dues * 100 - Math.round(dues * 100)) >= 1e-9) return '';
  if (dues === 0) return '<span class="qos-due-badge qos-due-badge--paid">Paid</span>';
  const amount = `PKR ${Number(dues).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const tone = safeGet(choice, 'dueTone') === 'high' ? 'qos-due-badge--high' : 'qos-due-badge--medium';
  return `<span class="qos-due-badge ${tone}">${escapeHtml(amount)} Due</span>`;
}

// One combobox option: #ID first, then the name, mohalla, and the
// Outstanding badge (red/amber Due, green Paid, none when the figure
// is unknown). QC Modal Overhaul 2 (addendum A2): the account number
// leads the line ('#N · NAME') so a long name can never clip it —
// the name still ellipsises, the #ID never does. All user text is
// escaped.
export function quickCollectOneScreenComboboxOptionHtml(choice, selected = false, active = false) {
  if (!choice || typeof choice !== 'object') return '';
  const number = foldDigits(cleanText(safeGet(choice, 'number') ?? safeGet(choice, 'customerNumber') ?? safeGet(choice, 'customer_number') ?? '')).replace(/^#+/, '');
  const name = customerDisplayName(choice) || cleanText(safeGet(choice, 'name') ?? '');
  if (!name || isPlaceholder(name)) return '';
  const label = number ? `#${number} · ${name}` : name;
  return `<li class="qos-combobox-option${active ? ' is-keyboard-active' : ''}" id="qos-option-${escapeHtml(safeGet(choice, 'value'))}" role="option" aria-selected="${selected ? 'true' : 'false'}" data-qos-customer-id="${escapeHtml(safeGet(choice, 'value'))}"><span class="qos-option-main"><span class="qos-option-name">${escapeHtml(label)}</span><span class="qos-option-mohalla">${escapeHtml(textOfValue(safeGet(choice, 'mohalla')) || safeGet(choice, 'mohalla'))}</span></span>${comboboxBadgeHtml(choice)}</li>`;
}

// The combobox itself: a text input the operator types into, a
// hidden input that carries the picked customer id (the same id the
// old select carried, so the caller's change/submit wiring reads it
// unchanged), and the option list — rendered with every choice up
// front so the list is searchable without a first keystroke, and
// re-rendered by the caller as the operator types.
export function quickCollectOneScreenComboboxHtml(choices, selectedId) {
  const list = Array.isArray(choices) ? choices : [];
  const selected = String(selectedId ?? '').trim();
  const selectedKey = foldKey(foldDigits(selected).replace(/^#+/, ''));
  const isPicked = (choice) => selected !== ''
    && foldKey(foldDigits(cleanText(safeGet(choice, 'value') ?? '')).replace(/^#+/, '')) === selectedKey;
  const picked = list.find(isPicked) || null;
  const pickedNumber = picked ? foldDigits(cleanText(safeGet(picked, 'number') ?? '')).replace(/^#+/, '') : '';
  const searchValue = picked ? (pickedNumber ? `#${pickedNumber} · ${cleanText(safeGet(picked, 'name') ?? '')}` : cleanText(safeGet(picked, 'name') ?? '')) : '';
  const options = list.map((choice) => quickCollectOneScreenComboboxOptionHtml(choice, isPicked(choice))).join('');
  return `<div class="qos-combobox">` +
    `<input id="qosOneScreenCustomerSearch" type="text" class="qc-input qos-combobox-input" role="combobox" aria-expanded="false" aria-controls="qosOneScreenCustomerList" aria-autocomplete="list" placeholder="${escapeHtml(QUICK_COLLECT_ONE_SCREEN_CUSTOMER_SEARCH_PLACEHOLDER)}" autocomplete="off" value="${escapeHtml(searchValue)}">` +
    `<input id="qosOneScreenCustomer" type="hidden" value="${escapeHtml(selected)}">` +
    `<ul id="qosOneScreenCustomerList" class="qos-combobox-list" role="listbox" aria-label="Matching customers" hidden>${options}</ul>` +
    `</div>`;
}

// --- QC Modal Fix: the method pills ---
//
// The pill each offered method becomes. The kind decides the pill's
// colour family; the value is always the exact stored method string
// the draft submits, so a pill never renames a method. The four
// stored shop methods ("Cash at … shop") are NOT pills: they share
// one "Shop Drop-off" group pill, and the shop they name is picked
// from the small sub-row that pill opens. NayaPay, Raast and Bank
// Transfer share the indigo family but stay three distinct values.
// A method the classifier does not know becomes a neutral pill with
// its exact value — an offered method is never dropped.

export function quickCollectOneScreenMethodKind(method) {
  const value = methodKey(method ?? '');
  if (value === 'cash') return 'cash';
  if (value === 'easypaisa') return 'easypaisa';
  if (value === 'jazzcash') return 'jazzcash';
  if (value === 'nayapay' || value === 'raast' || value === 'bank transfer') return 'indigo';
  if (/^cash at .+ shop$/.test(value)) return 'shop';
  return 'neutral';
}

// QC Modal Overhaul 2 (addendum A4): the two legacy shop spellings
// resolve to the one unified shop — the same rule
// shop-settlement.js canonicalShopName applies at read time (Hassan
// + Balla are one shop). Shared by the pill builder and the
// resolver, so a remembered legacy method resolves to the unified
// shop instead of falling back to Cash. The stored values are never
// renamed — a new pick simply submits the canonical method.
function canonicalShopMethod(value) {
  const text = methodTextOf(value).replace(/[.!؟۔:]+$/g, '').trim();
  const lower = text.toLowerCase();
  if (lower === 'cash at hassan shop' || lower === 'cash at balla shop'
    || lower === 'cash at hassan balla shop') return 'Cash at Hassan Balla shop';
  if (lower === 'cash at waseem abbasi shop') return 'Cash at Waseem Abbasi shop';
  return text;
}

// The pill set for the offered methods, in display order: Cash,
// Easypaisa, JazzCash, NayaPay, Raast, Bank Transfer, Shop
// Drop-off, then any unrecognised method in the caller's order.
// shopMethods lists the stored shop values the group pill aliases,
// in the caller's order — canonicalised to the two shops the user
// named ('Hassan Balla Shop' vs 'Waseem Abbasi Shop'): the stored
// list still carries the legacy spellings ('Cash at Hassan shop',
// 'Cash at Balla shop') beside the unified one, and they resolve to
// the same unified method before dedup. Empty entries are skipped,
// never offered.
export function quickCollectOneScreenMethodPills(methods) {
  const list = Array.isArray(methods) ? methods : [];
  const seen = new Set();
  const pills = [];
  const shopMethods = [];
  for (const method of list) {
    if (isPlaceholder(method)) continue;
    const value = canonicalMethodName(canonicalShopMethod(method));
    const key = methodKey(value);
    if (!value || seen.has(key)) continue;
    seen.add(key);
    const kind = quickCollectOneScreenMethodKind(value);
    if (kind === 'shop') {
      shopMethods.push(value);
      continue;
    }
    pills.push({ kind, label: value, value });
  }
  const order = { cash: 0, easypaisa: 1, jazzcash: 2, indigo: 3, neutral: 5 };
  pills.sort((a, b) => (order[a.kind] ?? 5) - (order[b.kind] ?? 5));
  if (shopMethods.length > 0) {
    const shopPill = { kind: 'shop', label: QUICK_COLLECT_ONE_SCREEN_SHOP_LABEL, value: null, group: 'shop' };
    const neutralAt = pills.findIndex((pill) => pill.kind === 'neutral');
    if (neutralAt === -1) pills.push(shopPill);
    else pills.splice(neutralAt, 0, shopPill);
  }
  return { pills, shopMethods };
}

// The short label a shop pill shows in the sub-row: the shop's own
// name ("Hassan Balla", "Waseem Abbasi") — the full stored value
// stays on the pill's data attribute and title, so the short label
// never renames the method. (The legacy "Hassan" / "Balla" shorts
// never reach a pill: the builder canonicalises them first.)
export function quickCollectOneScreenShopShortLabel(method) {
  const value = canonicalShopMethod(method);
  return value.replace(/^Cash at /i, '').replace(/ shop$/i, '') || value;
}

// The method the pills resolve to: the picked method when it is one
// of the offered values (a shop value counts — the group pill shows
// selected for it). Batch27 QC4: nothing usable picked resolves to
// '' — NO silent Cash. A remembered/shop method still pre-selects
// exactly as before; an empty/unknown pick stays empty so Save can
// ask for the method instead of recording Cash nobody chose.
export function quickCollectOneScreenResolveMethod(method, methods) {
  const { pills, shopMethods } = quickCollectOneScreenMethodPills(methods);
  // A remembered legacy shop method resolves to the unified shop
  // (canonicalShopMethod above) — it IS that shop, so it must not
  // fall back to Cash.
  const picked = canonicalMethodName(canonicalShopMethod(method));
  const pickedPill = picked ? pills.find((pill) => pill.value && methodKey(pill.value) === methodKey(picked)) : null;
  if (pickedPill) return pickedPill.value;
  const pickedShop = picked ? shopMethods.find((value) => methodKey(value) === methodKey(picked)) : null;
  if (pickedShop) return pickedShop;
  return '';
}

// The method pills row + shop sub-row + the hidden input that
// carries the picked method (the same id the old select carried, so
// the caller's draft/submit wiring reads it unchanged). Batch27
// QC4: nothing picked = no pill checked + empty hidden value, with
// an inline error host Save fills; a picked shop method selects the
// group pill and opens its sub-row on the shop.
export function quickCollectOneScreenMethodPillsHtml(methods, selectedMethod) {
  const { pills, shopMethods } = quickCollectOneScreenMethodPills(methods);
  const selected = quickCollectOneScreenResolveMethod(selectedMethod, methods);
  const isShopSelected = shopMethods.includes(selected);
  const pillHtml = pills.map((pill) => {
    if (pill.kind === 'shop') {
      return `<button type="button" class="qos-method-pill qos-method--shop" role="radio" aria-checked="${isShopSelected}" data-qos-method-group="shop">${escapeHtml(pill.label)}</button>`;
    }
    return `<button type="button" class="qos-method-pill qos-method--${pill.kind}" role="radio" aria-checked="${selected === pill.value}" data-qos-method="${escapeHtml(pill.value)}">${escapeHtml(pill.label)}</button>`;
  }).join('');
  const shopHtml = shopMethods.map((value) => (
    `<button type="button" class="qos-method-pill qos-shop-pill" role="radio" aria-checked="${selected === value}" data-qos-method="${escapeHtml(value)}" title="${escapeHtml(value)}">${escapeHtml(quickCollectOneScreenShopShortLabel(value))}</button>`
  )).join('');
  return `<div id="qosOneScreenMethodPills" class="qos-method-pills" role="radiogroup" aria-label="Payment method">${pillHtml}</div>` +
    `<div id="qosOneScreenShopRow" class="qos-shop-row" role="radiogroup" aria-label="Shop"${isShopSelected ? '' : ' hidden'}>${shopHtml}</div>` +
    `<input id="qosOneScreenMethod" type="hidden" value="${escapeHtml(selected)}">` +
    `<p id="qosOneScreenMethodError" class="qos-method-error" role="alert" hidden></p>`;
}

// The one-screen panel: customer, amount, method, save — every field
// the quick payment needs, on one screen, with no navigation in
// between. All user text is escaped; the dues line stays empty until
// a customer is picked. (QC-7: the amount field carries the keypad
// host — an empty div the caller populates with the Plan 442 keypad
// component, so the one screen gets the same on-screen keys as the
// form step. The module itself stays pure: it renders no keys and
// wires no clicks.)
// QC Modal Fix: the customer select is a searchable combobox, the
// method select is a row of 1-tap pills, the amount input sits in
// its POS-style display with a fixed PKR badge, and the save button
// is pinned in its own bar at the bottom and names the amount it
// will save. `entries` are the picker pool entries (with dues);
// `customers` is the legacy alias for the same list without dues.
export function quickCollectOneScreenHtml(input = {}) {
  const entries = safeGet(input, 'entries');
  const customers = safeGet(input, 'customers');
  const methods = safeGet(input, 'methods');
  const selectedCustomerId = safeGet(input, 'selectedCustomerId');
  const amountText = safeGet(input, 'amountText');
  const method = safeGet(input, 'method');
  const choices = quickCollectOneScreenComboboxChoices(entries ?? customers ?? []);
  const selectedId = String(selectedCustomerId ?? '').trim();
  const amount = String(amountText ?? '').trim();
  return `
    <div class="qc-one-screen-top-row">
      <button id="qosOneScreenBackBtn" class="secondary-button qc-back-btn" type="button" aria-label="Back to customer list">
        ← ${escapeHtml(QUICK_COLLECT_ONE_SCREEN_BACK_TEXT)}
      </button>
      <span class="qc-step-badge">One screen</span>
    </div>
    <div class="qc-field-group">
      <label for="qosOneScreenCustomerSearch" class="qc-label">Customer <span class="qc-required">*</span></label>
      ${quickCollectOneScreenComboboxHtml(choices, selectedId)}
      <p id="qosOneScreenDues" class="txp-prefill-line" hidden></p>
    </div>
    <div class="qc-field-group">
      <label for="qosOneScreenAmount" class="qc-label">Amount Collected (PKR) <span class="qc-required">*</span></label>
      <div class="qos-amount-display">
        <span class="qos-pkr-badge" aria-hidden="true">PKR</span>
        <input id="qosOneScreenAmount" type="number" step="0.01" min="0.01" max="999999" required inputmode="decimal" placeholder="Enter amount" class="qc-input qc-amount-input qos-amount-value" value="${escapeHtml(amount)}">
        <!-- QC Modal Overhaul 2 (addendum A1): the keypad is hidden
             by default on the one screen too — the same toggle as
             the form step, inside the amount row, reveals it. -->
        <button type="button" id="qosOneScreenKeypadToggle" class="qc-keypad-toggle" aria-expanded="false" aria-controls="qosOneScreenKeypad">⌨️ Keypad</button>
      </div>
      <div id="qosOneScreenKeypad" class="kpd-keypad" role="group" aria-label="Amount keypad" hidden></div>
    </div>
    <div class="qc-field-group">
      <label class="qc-label" id="qosOneScreenMethodLabel">Payment Method <span class="qc-required">*</span></label>
      ${quickCollectOneScreenMethodPillsHtml(methods, method)}
    </div>
    <div class="qos-save-bar">
      <button id="qosOneScreenSaveBtn" class="primary-button qc-one-screen-save" type="button">${escapeHtml(quickCollectOneScreenSaveLabel(amount))}</button>
    </div>`;
}
