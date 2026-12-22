// Plan 450 — Quick Collect new-customer quick add: a brand-new
// customer who walks in ready to pay is added from the picker
// itself — name, phone number, mohalla, package — and the payment
// form opens for them straight away, so the operator never leaves
// Quick Collect for a first payment. The full onboarding details
// can follow later instead of blocking the first payment.
//
// What already exists, and what this plan does NOT rebuild: the
// customer record itself (core addCustomer — name, phone, mohalla,
// automatic connection number), the package catalogue
// (BILL_PACKAGES), the billing path that turns a chosen package
// into a package label + monthly fee + this month's bill (core
// updateCustomerProfile + generateMonthlyBillsThroughCurrentMonth —
// the same path the Add Customer plan path uses), the name and
// phone validators (form-validation.js), and the picker + payment
// form (nav-quick-collect.js). The full onboarding checklist
// (Plan 16) is the one thing this plan never opens, reads, or
// changes: the quick-add creates the customer only and replaces
// no onboarding step. This module adds only the missing piece:
// the four-field validation, the creation through those existing
// paths, and the form markup.
//
// The module is standalone: it reads no storage, no clock, and no
// page, takes no other module's state, and never mutates an input.
// Every figure comes from the caller: the state, the four fields,
// and the reference date. A figure that is not a number is "not a
// number", never zero. A package is optional: with one, this
// month's bill is generated so the payment form opens with the
// full dues already suggested; without one, the customer is saved
// with no bill and the operator types the amount.

import { addCustomer, updateCustomerProfile, generateMonthlyBillsThroughCurrentMonth } from './core.js';
import { BILL_PACKAGES } from './package-catalog.js';
import { canonicalMohalla } from './phase3.js';
import { validateCustomerName, validatePakistanPhone } from './form-validation.js';

const QUICK_ADD_PHONE_CAP = 40;
// QC quick-add batch: Urdu/Arabic/fullwidth digits fold to Latin so the
// stored phone is the same number however it was typed; control and
// invisible characters never reach a stored name/mohalla or a summary.
function foldDigits(value) {
  return String(value).replace(/[٠-٩۰-۹０-９\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x09e6 && code <= 0x09ef) return String(code - 0x09e6);
    return String(code - 0xff10);
  }).replace(/[\u20E3\uFE0F]/g, '');
}
function cleanLineText(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u00ad\u061c\u0640\u180e\u2066-\u2069]/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
// A typed money figure: currency spellings and real western/lakh
// grouping read, damaged grouping and exponent spellings refuse.
function quickAddFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value.normalize('NFKC')
    .replace(/[\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, ''))
    .trim().replace(/^(?:pkr(?:\s*\/-)?|rs\.?|rupees?|روپے|روپیہ|روپيہ)\s*:?\s*/i, '')
    .replace(/[\s]*(?:(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ)(?:\s*\/-)?|\/-)\s*[:۔.]?\s*$/i, '')
    .replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/\s/g, '');
  // A سو/ہزار/لاکھ word figure is the same fee/bill in words.
  const wordFigure = /^(ڈیڑھ|ڈھائی|[-+]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?)(lakhs?|لاکھ|لاكھ|thousands?|ہزار|هزار|سو)$/i.exec(folded);
  if (wordFigure) {
    const multiplier = /lakhs?|لاکھ|لاكھ/i.test(wordFigure[2]) ? 100000
      : wordFigure[2] === 'سو' ? 100 : 1000;
    const base = wordFigure[1] === 'ڈیڑھ' ? 1.5 : wordFigure[1] === 'ڈھائی' ? 2.5
      : Number(wordFigure[1].replace(/,/g, ''));
    const n = base * multiplier;
    return Number.isFinite(n) ? n : null;
  }
  if (!/^[-+]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(folded)) return null;
  const n = Number(folded.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}
function quickAddCentsFigure(value) {
  const text = typeof value === 'string' ? foldDigits(value.trim()) : '';
  const n = typeof value === 'number' ? value : /^\d+$/.test(text) ? Number(text) : null;
  return n !== null && Number.isSafeInteger(n) && n >= 0 ? n / 100 : null;
}

const QUICK_ADD_MOHALLA_CAP = 100;

/** The quick-add form's element ids, in one place so the wiring and the tests agree. */
export const QUICK_ADD_FIELD_IDS = Object.freeze({
  form: 'ncaQuickAddForm',
  button: 'ncaNewCustomerButton',
  name: 'ncaName',
  phone: 'ncaPhone',
  mohalla: 'ncaMohalla',
  package: 'ncaPackage',
  error: 'ncaError',
  add: 'ncaAddButton',
  cancel: 'ncaCancelButton',
});

/** Format an amount the way the app shows money (min-0 decimals). */
export function formatQuickAddAmount(amount) {
  // Money moves in whole paisa and nine rupee digits is the largest
  // figure the app carries: a negative, sub-paisa or absurd amount
  // is a damaged figure, never a fee or bill to announce. A typed
  // currency spelling of the same figure reads as that figure.
  // A plain numeric string is not a figure here (pinned); only a
  // currency spelling of the figure reads.
  if (typeof amount === 'string' && !/(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|ہزار|هزار|لاکھ|لاكھ|سو|ڈھائی|ڈیڑھ|lakh|thousand|\/-)/i.test(amount)) return 'Not set';
  amount = quickAddFigure(amount);
  if (amount === null) return 'Not set';
  if (amount < 0 || amount > 999999999) return 'Not set';
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) return 'Not set';
  const shown = amount === 0 ? 0 : amount;
  return `PKR ${shown.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

// A damaged record may throw on a plain field read; a throwing read
// is a missing field, never a crash on the quick-add form.
function safeField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}

// Placeholder spellings name nothing recorded: a dash, N/A, unknown
// and friends are empty, never a name, a mohalla, or a package.
const QUICK_ADD_PLACEHOLDERS = new Set([
  '', '-', '--', '---', '...', '?', '\u2013', '\u2014', 'n/a', 'na', 'n.a.',
  'null', 'undefined', 'none', 'not set', 'not-set', 'unknown', 'tbd',
  'unassigned', 'customer', 'mohalla', 'no package', 'no package yet',
  'نامعلوم', 'کوئی نہیں', 'کوئی پیکیج نہیں', 'درج نہیں', 'خالی', 'گاہک', 'محلہ',
  'معلوم نہیں', 'not recorded',
]);
function isQuickAddPlaceholder(value) {
  if (typeof value !== 'string') return true;
  const key = cleanLineText(foldDigits(value))
    .replace(/\u0643/g, '\u06A9').replace(/\u064A/g, '\u06CC').replace(/\u0647/g, '\u06C1')
    .toLowerCase().replace(/[.!؟?،,؛;:۔]+$/u, '').trim();
  if (QUICK_ADD_PLACEHOLDERS.has(key)) return true;
  const parts = key.split(/\s+\/\s+|\s*\|\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => QUICK_ADD_PLACEHOLDERS.has(part));
}
// The first recorded spelling wins: an empty or placeholder primary
// never hides a usable alternate key, and an object {name} reading
// is the same name/mohalla written as a record.
function firstQuickAddText(record, keys) {
  for (const key of keys) {
    let value = safeField(record, key);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      value = safeField(value, 'name') ?? safeField(value, 'label');
    }
    if (typeof value === 'string' && !isQuickAddPlaceholder(value)) return value;
    if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  }
  return undefined;
}

function cleanQuickAddText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Escapes HTML characters for safe template string interpolation. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * Validate the four quick-add fields, or return the errors. Name,
 * phone number and mohalla are all required: a quick-add with no
 * name, no number, or no mohalla is refused. The phone must be a
 * usable number, not just typed characters — an incomplete number
 * (the validator's tip-only result) is refused too, because a
 * half-typed number can never receive a receipt or a follow-up.
 * The package is optional: blank means no package yet, and a
 * non-blank value must name one of the catalogue packages.
 *
 * @param {Object} input - { name, phone, mohalla, packageId }.
 * @returns {{ values: { name: string, phone: string, mohalla: string, packageId: string, package: Object|null }, errors: Object }}
 */
export function validateQuickAddCustomer(input = {}) {
  const errors = {};
  const values = { name: '', phone: '', mohalla: '', packageId: '', package: null };

  const rawName = firstQuickAddText(input, ['name', 'customer_name', 'customerName', 'fullName', 'full_name']);
  const nameCheck = isQuickAddPlaceholder(rawName)
    ? { valid: false, message: 'Customer name is required.' }
    : validateCustomerName(cleanLineText(rawName));
  if (!nameCheck.valid) {
    errors.name = nameCheck.message || 'Customer name is required.';
  } else {
    values.name = nameCheck.cleanName;
  }

  const rawPhone = firstQuickAddText(input, ['phone', 'phone_number', 'phoneNumber', 'mobile', 'mobile_number']);
  const phone = foldDigits(cleanLineText(
    typeof rawPhone === 'number' && Number.isSafeInteger(rawPhone) ? String(rawPhone) : rawPhone,
  )).replace(/[\uFF08\uFF09]/g, (ch) => (ch === '\uFF08' ? '(' : ')'));
  if (!phone) {
    errors.phone = 'Phone number is required.';
  } else if (phone.length > QUICK_ADD_PHONE_CAP) {
    errors.phone = 'Phone number must be 40 characters or fewer.';
  } else {
    const phoneCheck = validatePakistanPhone(phone);
    if (!phoneCheck.valid) {
      errors.phone = phoneCheck.message || 'Please enter a valid phone number.';
    } else if (/^(\d)\1+$/.test(phone.replace(/\D/g, ''))
      || /^(\d)\1+$/.test(phone.replace(/\D/g, '').replace(/^(?:923|03|92|0)/, ''))) {
      // A placeholder number dials nobody and can never receive the
      // receipt this quick-add exists to send.
      errors.phone = 'Please enter a valid phone number.';
    } else {
      values.phone = phone.replace(/[\s\-()]/g, '');
    }
  }

  const mohallaRaw = cleanLineText(firstQuickAddText(input,
    ['mohalla', 'mohalla_name', 'mohallaName', 'area_name', 'area']) ?? '');
  if (!mohallaRaw || isQuickAddPlaceholder(mohallaRaw) || /^[\-\u2013\u2014_./\\|]+$/.test(mohallaRaw)) {
    errors.mohalla = 'Mohalla is required.';
  } else if (mohallaRaw.length > QUICK_ADD_MOHALLA_CAP) {
    errors.mohalla = 'Mohalla must be 100 characters or fewer.';
  } else {
    values.mohalla = cleanLineText(canonicalMohalla(mohallaRaw)?.stored ?? mohallaRaw) || mohallaRaw;
  }

  let packageRaw = firstQuickAddText(input, ['packageId', 'package_id', 'package']);
  if (packageRaw === undefined) {
    const packageObject = safeField(input, 'package');
    packageRaw = packageObject && typeof packageObject === 'object'
      && (safeField(packageObject, 'id') ?? safeField(packageObject, 'label')) !== undefined
      ? (safeField(packageObject, 'id') ?? safeField(packageObject, 'label'))
      : ['packageId', 'package_id', 'package'].map((key) => safeField(input, key))
        .find((value) => value !== undefined && value !== null
          && typeof value !== 'string');
  }
  const packageId = cleanQuickAddText(packageRaw);
  if (packageRaw !== undefined && packageRaw !== null && typeof packageRaw !== 'string') {
    errors.package = 'Choose one of the available packages.';
  } else if (packageId !== '' && !isQuickAddPlaceholder(packageId)) {
    // The catalogue id, its label, and either spelling typed with
    // Urdu digits name the same package; a placeholder spelling is
    // the blank no-package choice, never an unknown package.
    const wanted = foldDigits(packageId).toLowerCase().replace(/[^a-z0-9]/g, '');
    const plan = BILL_PACKAGES.find((p) => p.id.toLowerCase().replace(/[^a-z0-9]/g, '') === wanted
      || foldDigits(p.label).toLowerCase().replace(/[^a-z0-9]/g, '') === wanted) ?? null;
    if (!plan) {
      errors.package = 'Choose one of the available packages.';
    } else {
      values.packageId = plan.id;
      values.package = plan;
    }
  }

  return { values, errors };
}

/**
 * Create the quick-added customer through the existing paths and
 * return the new state with them in it, or return the errors and
 * create nothing. The record is built by core addCustomer (name,
 * phone, mohalla, automatic connection number); a chosen package
 * then goes through the same billing path as the Add Customer plan
 * path — package label + monthly fee on the profile, then this
 * month's bill generated — so the new customer shows dues in the
 * picker straight away. Without a package there is no bill and no
 * fee, and the operator types the amount. A name that already
 * exists is refused (addCustomer's own duplicate guard) so the
 * operator picks the existing customer instead of making a second
 * record. Nothing else is touched: no bill, payment, or other
 * customer record ever changes, and no onboarding step is opened
 * or recorded.
 *
 * @param {Object} state - the app state.
 * @param {Object} input - { name, phone, mohalla, packageId }.
 * @param {Date} [referenceDate] - passed through to the core paths.
 * @returns {{ ok: true, nextState: Object, customer: Object, billed: Object|null, package: Object|null } | { ok: false, errors: Object }}
 */
export function quickAddCustomer(state, input, referenceDate) {
  const { values, errors } = validateQuickAddCustomer(input);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  let added;
  try {
    added = addCustomer(state, values.name, referenceDate, {
      phone: values.phone,
      mohalla: values.mohalla,
    });
  } catch (err) {
    const message = err?.message ? String(err.message) : 'Could not add this customer.';
    return { ok: false, errors: { name: message } };
  }
  const addedCustomers = safeField(added, 'customers');
  const createdId = Array.isArray(addedCustomers)
    ? safeField(addedCustomers.at(-1), 'id') ?? null
    : null;
  if (!createdId) return { ok: false, errors: { form: 'Could not add this customer.' } };
  let next = added;
  let billed = null;
  if (values.package) {
    try {
      next = updateCustomerProfile(next, createdId, {
        packageSpeed: values.package.label,
        monthlySellingAmount: values.package.price,
        packageChangeStaffName: 'Quick Collect',
      }, referenceDate);
      next = generateMonthlyBillsThroughCurrentMonth(next, referenceDate);
    } catch (err) {
      const message = err?.message ? String(err.message) : 'Could not set the package for this customer.';
      return { ok: false, errors: { form: message } };
    }
    const nextCustomers = safeField(next, 'customers');
    const created = Array.isArray(nextCustomers)
      ? nextCustomers.find((c) => safeField(c, 'id') === createdId)
      : null;
    const createdBills = safeField(created, 'bills');
    const bills = [...(Array.isArray(createdBills) ? createdBills : [])]
      .sort((a, b) => String(safeField(b, 'month') ?? '').localeCompare(String(safeField(a, 'month') ?? '')));
    billed = bills[0] ?? null;
  }
  const finalCustomers = safeField(next, 'customers');
  const customer = Array.isArray(finalCustomers)
    ? finalCustomers.find((c) => safeField(c, 'id') === createdId) ?? null
    : null;
  if (!customer) return { ok: false, errors: { form: 'Could not add this customer.' } };
  return { ok: true, nextState: next, customer, billed, package: values.package };
}

/**
 * The quick-added customer as one plain-text line, for the
 * screen-reader announcement and for tests: connection number,
 * name, mohalla, and — when a package was picked — the package
 * with its monthly fee and this month's bill. Without a package
 * the line says so plainly, so the operator knows to type the
 * amount instead of expecting dues.
 */
export function quickAddCustomerSummaryText(result) {
  if (!result || safeField(result, 'ok') !== true || !safeField(result, 'customer')) return '';
  const customer = safeField(result, 'customer');
  const rawNumber = safeField(customer, 'customerNumber') ?? safeField(customer, 'customer_number');
  const numberText = typeof rawNumber === 'string'
    ? foldDigits(cleanLineText(rawNumber)).replace(/^#/, '').trim() : '';
  const numberFigure = typeof rawNumber === 'number' ? rawNumber
    : /^\d+$/.test(numberText) ? Number(numberText) : null;
  const number = numberFigure !== null && Number.isSafeInteger(numberFigure) && numberFigure > 0
    ? `#${numberFigure} ` : '';
  const rawName = firstQuickAddText(customer, ['name', 'customer_name', 'customerName', 'fullName', 'full_name']);
  const name = isQuickAddPlaceholder(rawName) ? 'Customer' : cleanLineText(rawName);
  const rawMohalla = firstQuickAddText(customer, ['mohalla', 'mohalla_name', 'mohallaName', 'area_name', 'area']);
  const mohalla = isQuickAddPlaceholder(rawMohalla) ? 'Mohalla not recorded' : cleanLineText(rawMohalla);
  const base = `New customer ${number}${name} (${mohalla}) added`;
  const plan = safeField(result, 'package');
  const billed = safeField(result, 'billed');
  const rawPlanLabel = plan ? firstQuickAddText(plan, ['label', 'name', 'packageLabel']) : undefined;
  const planLabel = plan && !isQuickAddPlaceholder(rawPlanLabel)
    ? cleanLineText(rawPlanLabel) : '';
  const planPrice = plan
    ? [safeField(plan, 'price'), safeField(plan, 'monthlyFee'),
      safeField(plan, 'monthly_fee'), safeField(plan, 'fee')]
      .find((value) => quickAddFigure(value) !== null) : undefined;
  if (plan && planLabel && billed) {
    // Money fields are read separately: a damaged dueAmount falls
    // back to the stored dueAmountCents, never to a guessed figure.
    const dueFigure = [safeField(billed, 'dueAmount'), safeField(billed, 'due_amount')]
      .map((value) => quickAddFigure(value)).find((value) => value !== null) ?? null;
    const billAmount = dueFigure !== null ? dueFigure
      : [safeField(billed, 'dueAmountCents'), safeField(billed, 'due_amount_cents')]
        .map((value) => quickAddCentsFigure(value)).find((value) => value !== null) ?? null;
    return `${base} · ${planLabel} — ${formatQuickAddAmount(planPrice)}/month · This month's bill ${formatQuickAddAmount(billAmount)}`;
  }
  if (plan && planLabel) {
    return `${base} · ${planLabel} — ${formatQuickAddAmount(planPrice)}/month · No bill yet`;
  }
  return `${base} · No package yet — type the amount`;
}

/**
 * The quick-add form's fields, rendered into the picker step's
 * form host by the wiring. Name, phone and mohalla are required;
 * the mohalla input reuses the app's mohalla list; the package
 * select lists the catalogue with each monthly fee, blank for no
 * package yet. No user value is ever rendered here, so nothing
 * needs escaping.
 */
export function quickAddFormFieldsHtml() {
  const packageOptions = `<option value="">No package yet</option>${BILL_PACKAGES.map((p) =>
    `<option value="${escapeHtml(p.id)}">${escapeHtml(p.label)} · ${escapeHtml(formatQuickAddAmount(p.price))}/month</option>`).join('')}`;
  return `<p>New customer — name, phone, mohalla, package. The full onboarding details can follow later.</p>`
    + `<div class="qc-field-group"><label class="field-label" for="ncaName">Name <span class="qc-required">*</span></label>`
    + `<input id="ncaName" class="qc-input" type="text" maxlength="100" autocomplete="off" placeholder="Customer name"></div>`
    + `<div class="qc-field-group"><label class="field-label" for="ncaPhone">Phone number <span class="qc-required">*</span></label>`
    + `<input id="ncaPhone" class="qc-input" type="tel" inputmode="tel" maxlength="40" autocomplete="off" placeholder="03012345678"></div>`
    + `<div class="qc-field-group"><label class="field-label" for="ncaMohalla">Mohalla <span class="qc-required">*</span></label>`
    + `<input id="ncaMohalla" class="qc-input" type="text" list="mohallaOptions" maxlength="100" autocomplete="off" placeholder="Pick a mohalla or type a new one"></div>`
    + `<div class="qc-field-group"><label class="field-label" for="ncaPackage">Package <span class="optional-label">Optional</span></label>`
    + `<select id="ncaPackage" class="qc-input">${packageOptions}</select></div>`
    + `<p id="ncaError" class="field-error" role="alert" hidden></p>`
    + `<div><button id="ncaAddButton" type="submit" class="primary-button">Add &amp; continue to payment</button> `
    + `<button id="ncaCancelButton" type="button" class="secondary-button">Cancel</button></div>`;
}
