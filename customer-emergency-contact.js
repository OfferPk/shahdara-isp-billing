// Customer emergency contact (Plan 368): one second person to call
// per customer, shown on the profile only — name, relationship in plain
// words, and phone number — for the times the account holder cannot be
// reached and Saad still needs to reach the household through a named
// family member instead of leaving the collection for another day. It
// is a contact record only: it changes no billing contact, and adding
// it never changes any bill, payment, or other customer record. It
// appears on the profile and nowhere else; a profile without one shows
// nothing extra.
//
// This is not the shop's outage contact card (Plan 54), which holds
// the upstream, electrician, and supplier numbers for a fault, and it
// is not the tenancy guarantor fields (SISP-143), which ride the
// customer record for a deposit. It is not the message contact
// preferences (Plan 15), which choose a WhatsApp number and language,
// and it is not the vehicle fault kit checklist (Plan 242), the
// printable NOC runbook card (SISP-160), or the business contact
// directory (Plan 201), which never stores customer contacts. The
// emergency contact is the missing piece: one named family member per
// customer, with a number to call.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const CUSTOMER_EMERGENCY_CONTACT_STORE_KEY = 'shahdara_emc_contacts_v1';
export const CUSTOMER_EMERGENCY_CONTACT_NAME_MAX_LENGTH = 60;
export const CUSTOMER_EMERGENCY_CONTACT_RELATIONSHIP_MAX_LENGTH = 60;
export const CUSTOMER_EMERGENCY_CONTACT_PHONE_MAX_LENGTH = 40;

function cleanCustomerEmergencyContactText(value) {
  // Zero-width and bidi-override characters are stripped: an invisible
  // name must not pass as a named contact, and a bidi override must not
  // reorder how the name or number reads on the profile.
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').trim().replace(/\s+/g, ' ')
    : '';
}

function emergencyContactAsciiDigits(value) {
  return value
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, ch => String(ch.charCodeAt(0) - 0xFF10));
}

function cleanCustomerEmergencyContactId(value) {
  // Imported records can carry a numeric id; it is the same customer as
  // its string spelling, never a missing one. An Urdu-digit spelling
  // of the same id is that same customer too, everywhere it is read.
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  // A fullwidth spelling of the same id (typed on some keyboards) is
  // that same customer, not a second one nobody can look up.
  return emergencyContactAsciiDigits(cleanCustomerEmergencyContactText(value).normalize('NFKC'));
}

function capCustomerEmergencyContactText(value, maxLength) {
  // Cap by whole characters, never by halves: a name cut through a
  // surrogate pair would store a broken character on the profile.
  return [...value].slice(0, maxLength).join('');
}

const EMERGENCY_CONTACT_PLACEHOLDERS = new Set(['', '—', '–', 'na', 'null', 'none', 'nil', 'notset', 'unknown', 'undefined', 'false', 'نامعلوم', 'کوئی نہیں']);

function isEmergencyContactPlaceholder(value) {
  // Fullwidth spellings (ｎ／ａ), tatweel-stretched Urdu (نامعلــوم) and
  // shouted punctuation (UNKNOWN!) are the same placeholder, not a name.
  const folded = value.normalize('NFKC').replace(/[\u00AD\u0640\u064B-\u0652\u0670]/g, '');
  const key = folded.toLowerCase().replace(/[\s./_\-۔،!؟?]+/g, '');
  if (EMERGENCY_CONTACT_PLACEHOLDERS.has(key)
    || EMERGENCY_CONTACT_PLACEHOLDERS.has(folded.trim().replace(/[۔.!]+$/, '').toLowerCase())) return true;
  const parts = folded.replace(/\bn\s*\/\s*a\b/gi, 'na').split(/[\/|,;]+|\s+-\s+/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 && parts.every((part) => isEmergencyContactPlaceholder(part));
}

function emergencyContactFirst(raw, keys) {
  for (const key of keys) {
    const value = emergencyContactField(raw, key);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}
function unwrapEmergencyContactText(value) {
  let text = value;
  while (/^[\[(].*[\])]$/.test(text) && text.length > 2) text = text.slice(1, -1).trim();
  return text;
}
function emergencyContactField(raw, key) {
  // A damaged imported record can carry a throwing getter; reading it
  // must refuse that record, never crash the profile render.
  try { return raw[key]; } catch { return undefined; }
}

function cleanCustomerEmergencyContactPhone(value) {
  // Urdu (Extended Arabic-Indic) and Arabic-Indic digits from an Urdu
  // keyboard become the ASCII digits the rest of the app dials and
  // searches by; separators the operator typed are kept as entered.
  // An imported record can carry the number as a number, and a
  // fullwidth-digit spelling dials as the same ASCII digits.
  const raw = typeof value === 'number' && Number.isFinite(value)
    ? String(value) : cleanCustomerEmergencyContactText(value);
  const pasted = raw.replace(/^https?:\/\/(?:www\.)?wa\.me\//i, '')
    .replace(/^(?:wa\.me\/|tel:|whatsapp:)/i, '');
  const ascii = emergencyContactAsciiDigits(pasted).replace(/\uFF0B/g, '+');
  return capCustomerEmergencyContactText(ascii, CUSTOMER_EMERGENCY_CONTACT_PHONE_MAX_LENGTH);
}

function isUsableCustomerEmergencyContactPhone(phone) {
  // A callable number only: digits with space/dash/dot/bracket
  // separators and at most one leading plus. Letters or a handful of
  // digits saved with a success toast would leave Saad with no one to
  // call, so they are refused at the record layer.
  if (!/^\+?(?:\d|\(\d)[\d\s().\/-]*[\d)]$/.test(phone) && !/^\+?\d+$/.test(phone)) return false;
  // Unbalanced brackets are a mistyped number, not a callable one:
  // "(0300 1234567" and "0300) 1234567" must not save as contacts.
  let depth = 0;
  for (const ch of phone) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (depth < 0) return false;
  }
  if (depth !== 0) return false;
  return phone.replace(/\D/g, '').length >= 7;
}

function cleanCustomerEmergencyContactKey(value) {
  const id = cleanCustomerEmergencyContactId(value);
  return /^\d+$/.test(id) ? id.replace(/^0+(?=\d)/, '') : id.toLowerCase();
}

function escapeCustomerEmergencyContactHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function normalizeCustomerEmergencyContact(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanCustomerEmergencyContactId(emergencyContactField(raw, 'id'));
  const customerId = cleanCustomerEmergencyContactId(emergencyContactFirst(raw, ['customerId', 'customer_id']));
  const name = capCustomerEmergencyContactText(
    unwrapEmergencyContactText(cleanCustomerEmergencyContactText(emergencyContactFirst(raw, ['name', 'contact_name', 'emergency_name']))), CUSTOMER_EMERGENCY_CONTACT_NAME_MAX_LENGTH);
  const relationshipRaw = capCustomerEmergencyContactText(
    cleanCustomerEmergencyContactText(emergencyContactFirst(raw, ['relationship', 'relation'])), CUSTOMER_EMERGENCY_CONTACT_RELATIONSHIP_MAX_LENGTH);
  const relationship = isEmergencyContactPlaceholder(relationshipRaw) ? '' : relationshipRaw;
  const phone = cleanCustomerEmergencyContactPhone(emergencyContactFirst(raw, ['phone', 'phone_number', 'mobile', 'whatsapp_number']));
  // A placeholder id/customer ("unknown", "null") names nobody: a
  // contact saved under it could never be found on a real profile.
  if (!id || !customerId || isEmergencyContactPlaceholder(id) || isEmergencyContactPlaceholder(customerId)) return null;
  // A placeholder is not a named person Saad can ask for.
  if (!name || isEmergencyContactPlaceholder(name)) return null;
  if (!isUsableCustomerEmergencyContactPhone(phone)) return null;
  return { id, customerId, name, relationship, phone };
}

export function normalizeCustomerEmergencyContactList(list) {
  if (list && typeof list === 'object' && !Array.isArray(list)) list = [list];
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (const raw of list) {
    const contact = normalizeCustomerEmergencyContact(raw);
    if (!contact) continue;
    const idKey = cleanCustomerEmergencyContactKey(contact.id);
    const customerKey = cleanCustomerEmergencyContactKey(contact.customerId);
    if (seenIds.has(idKey)) continue;
    if (seenCustomers.has(customerKey)) continue;
    seenIds.add(idKey);
    seenCustomers.add(customerKey);
    out.push(contact);
  }
  return out;
}

/** Read the contact list from a storage-like object (or [] when unreadable). */
export function loadCustomerEmergencyContactList(storage) {
  try {
    const raw = storage?.getItem?.(CUSTOMER_EMERGENCY_CONTACT_STORE_KEY);
    if (typeof raw !== 'string' || !raw.trim()) return [];
    // A BOM/invisible-wrapped stored register, a legacy wrapper
    // object and a single stored contact all still hold the
    // household's number; none of them may drop it silently.
    const parsed = JSON.parse(raw.replace(/^[\s\uFEFF\u200B-\u200F]+/, '').replace(/[\s\uFEFF\u200B-\u200F]+$/, ''));
    if (Array.isArray(parsed)) return normalizeCustomerEmergencyContactList(parsed);
    if (typeof parsed === 'string') return normalizeCustomerEmergencyContactList(JSON.parse(parsed));
    if (parsed && typeof parsed === 'object' && typeof parsed.contacts === 'string') {
      return normalizeCustomerEmergencyContactList(JSON.parse(parsed.contacts));
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.contacts)) {
      return normalizeCustomerEmergencyContactList(parsed.contacts);
    }
    if (parsed && typeof parsed === 'object' && parsed.contacts && typeof parsed.contacts === 'object') {
      return normalizeCustomerEmergencyContactList([parsed.contacts]);
    }
    for (const key of ['items', 'data', 'records']) {
      const wrapped = parsed && typeof parsed === 'object' ? parsed[key] : undefined;
      if (Array.isArray(wrapped)) return normalizeCustomerEmergencyContactList(wrapped);
      if (wrapped && typeof wrapped === 'object') return normalizeCustomerEmergencyContactList([wrapped]);
      if (typeof wrapped === 'string') return normalizeCustomerEmergencyContactList(JSON.parse(wrapped));
    }
    if (parsed && typeof parsed === 'object') return normalizeCustomerEmergencyContactList([parsed]);
    return [];
  } catch {
    return [];
  }
}

/**
 * Record (or replace) the emergency contact for one customer. One
 * contact per customer: recording a new contact for a customer who
 * already has one replaces that contact in place. Returns the list
 * unchanged when the contact is invalid (no id, no customer, no name,
 * or no phone).
 */
export function recordCustomerEmergencyContact(list, contact) {
  const normalized = normalizeCustomerEmergencyContactList(list);
  const fresh = normalizeCustomerEmergencyContact(contact);
  if (!fresh) return normalized;
  const customerKey = cleanCustomerEmergencyContactKey(fresh.customerId);
  // An id already held by a different customer must not be reused: the
  // list would carry duplicate ids and the next load would silently
  // drop one contact. Refuse and keep the existing list.
  const idKey = cleanCustomerEmergencyContactKey(fresh.id);
  if (normalized.some(existing => cleanCustomerEmergencyContactKey(existing.id) === idKey
    && cleanCustomerEmergencyContactKey(existing.customerId) !== customerKey)) return normalized;
  let replaced = false;
  const out = normalized.map(existing => {
    if (cleanCustomerEmergencyContactKey(existing.customerId) !== customerKey) return existing;
    replaced = true;
    return fresh;
  });
  return replaced ? out : [...normalized, fresh];
}

/** Remove the emergency contact for one customer; nothing else changes. */
export function removeCustomerEmergencyContact(list, customerId) {
  const normalized = normalizeCustomerEmergencyContactList(list);
  const customerKey = cleanCustomerEmergencyContactKey(customerId);
  if (!customerKey) return normalized;
  return normalized.filter(contact => cleanCustomerEmergencyContactKey(contact.customerId) !== customerKey);
}

export function customerEmergencyContactForCustomer(list, customerId) {
  const key = cleanCustomerEmergencyContactKey(customerId);
  if (!key) return null;
  return normalizeCustomerEmergencyContactList(list).find(contact => cleanCustomerEmergencyContactKey(contact.customerId) === key) ?? null;
}

export function hasCustomerEmergencyContact(list, customerId) {
  return customerEmergencyContactForCustomer(list, customerId) !== null;
}

export function customerEmergencyContactSummaryText(list) {
  const count = normalizeCustomerEmergencyContactList(list).length;
  if (count === 0) return 'No emergency contact noted.';
  if (count === 1) return '1 customer has an emergency contact noted.';
  return `${count} customers have an emergency contact noted.`;
}

export function customerEmergencyContactSectionHtml(customer, list, labels = {}) {
  // A form for a customer with no usable id could only save a
  // contact nobody can ever look up again; render nothing.
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)
    || !cleanCustomerEmergencyContactId(customer.id)
    || isEmergencyContactPlaceholder(cleanCustomerEmergencyContactId(customer.id))) return '';
  // A null labels argument must not crash the whole profile render.
  if (!labels || typeof labels !== 'object') labels = {};
  const contact = customerEmergencyContactForCustomer(list, customer.id);
  const headingRaw = cleanCustomerEmergencyContactText(labels.heading);
  const heading = headingRaw && !isEmergencyContactPlaceholder(headingRaw) ? headingRaw : 'Emergency contact';
  const nameLabel = cleanCustomerEmergencyContactText(labels.nameLabel) || 'Name';
  const relationshipLabel = cleanCustomerEmergencyContactText(labels.relationshipLabel) || 'Relationship';
  const phoneLabel = cleanCustomerEmergencyContactText(labels.phoneLabel) || 'Phone number';
  const namePlaceholder = cleanCustomerEmergencyContactText(labels.namePlaceholder) || 'Full name';
  const relationshipPlaceholder = cleanCustomerEmergencyContactText(labels.relationshipPlaceholder) || 'e.g. Brother, wife, father';
  const phonePlaceholder = cleanCustomerEmergencyContactText(labels.phonePlaceholder) || 'e.g. 03012345678';
  const saveLabel = cleanCustomerEmergencyContactText(labels.save) || 'Save';
  const removeLabel = cleanCustomerEmergencyContactText(labels.remove) || 'Remove';
  const noneText = cleanCustomerEmergencyContactText(labels.none) || 'No emergency contact noted for this customer.';
  const addLabel = cleanCustomerEmergencyContactText(labels.add) || `Add ${heading}`;
  // Plan 601 — the explainer rides labels.explainer (t('prv_note_emc_explainer'));
  // the English paragraph below is the default when no labels are passed.
  const explainer = cleanCustomerEmergencyContactText(labels.explainer) || 'When the account holder is away, Saad can still reach the household through a named family member instead of leaving the collection for another day. This note changes nothing by itself.';
  const explainerHtml = `<p>${escapeCustomerEmergencyContactHtml(explainer)}</p>`;
  const currentHtml = contact
    ? `<p class="emc-current"><strong>${escapeCustomerEmergencyContactHtml(contact.name)}</strong>${contact.relationship ? ` — ${escapeCustomerEmergencyContactHtml(contact.relationship)}` : ''}<span class="emc-meta" dir="ltr"> · ${escapeCustomerEmergencyContactHtml(contact.phone)}</span></p>`
    : `<p class="emc-none">${escapeCustomerEmergencyContactHtml(noneText)}</p>`;
  const formHtml = `<form class="emc-form" id="emcForm"><label for="emcName">${escapeCustomerEmergencyContactHtml(nameLabel)}<span class="required-star" aria-hidden="true">*</span> <input id="emcName" type="text" autocomplete="name" maxlength="60" placeholder="${escapeCustomerEmergencyContactHtml(namePlaceholder)}" value="${contact ? escapeCustomerEmergencyContactHtml(contact.name) : ''}" required></label><label for="emcRelationship">${escapeCustomerEmergencyContactHtml(relationshipLabel)}<input id="emcRelationship" type="text" maxlength="60" placeholder="${escapeCustomerEmergencyContactHtml(relationshipPlaceholder)}" value="${contact ? escapeCustomerEmergencyContactHtml(contact.relationship) : ''}"></label><label for="emcPhone">${escapeCustomerEmergencyContactHtml(phoneLabel)}<span class="required-star" aria-hidden="true">*</span> <input id="emcPhone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="40" placeholder="${escapeCustomerEmergencyContactHtml(phonePlaceholder)}" value="${contact ? escapeCustomerEmergencyContactHtml(contact.phone) : ''}" required></label><button type="submit" class="primary-button" id="emcSaveBtn">${escapeCustomerEmergencyContactHtml(saveLabel)}</button>${contact ? `<button type="button" class="secondary-button" id="emcRemoveBtn">${escapeCustomerEmergencyContactHtml(removeLabel)}</button>` : ''}</form>`;
  // Plan 596 — when there is no contact, the explainer + form collapse
  // behind a closed <details class="profile-accordion"> (the in-app
  // accordion precedent); heading + none line stay visible, and the
  // summary carries the Add label. With a contact the rendering is
  // byte-identical to the base (explainer + contact line + form, no details).
  if (contact) return `<section class="profile-custody-section profile-customer-emergency-contact" aria-label="${escapeCustomerEmergencyContactHtml(heading)}"><h4>${escapeCustomerEmergencyContactHtml(heading)}</h4>${explainerHtml}${currentHtml}${formHtml}</section>`;
  return `<section class="profile-custody-section profile-customer-emergency-contact" aria-label="${escapeCustomerEmergencyContactHtml(heading)}"><h4>${escapeCustomerEmergencyContactHtml(heading)}</h4>${currentHtml}<details class="profile-accordion"><summary>${escapeCustomerEmergencyContactHtml(addLabel)}</summary><div class="profile-accordion-body">${explainerHtml}${formHtml}</div></details></section>`;
}
