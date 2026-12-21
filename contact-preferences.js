// Plan 15 (Plan 1-100) — Customer contact preferences (channel, language, opt-out).
//
// Reminders used to go to whatever number was on file, in whatever
// language the operator happened to write, so some customers got
// messages they could not read and others got messages they never
// asked for. This module writes those choices down, per customer:
// a preferred WhatsApp number (which may differ from the billing
// phone), a preferred message language (Urdu script or Roman Urdu),
// and a do-not-message flag with a reason.
//
// Scope fence, stated plainly: preferences affect ONLY drafts in
// Plans 11–14 (pre-due reminders, escalation ladder, payment
// confirmations, mohalla broadcast audience). They never touch a
// payment, a Waada promise, a balance, a bill, a collection rule, or
// a lifecycle rule — changing a preference changes no money and no
// record other than the preference itself, which lives in its own
// store apart from every payment and promise record.
//
// How the fence is kept in this module:
//   - It is import-free (like pre-due-reminders.js and
//     escalation-ladder.js): the caller supplies every customer and
//     every preference, and the module never reads storage, the
//     clock, or the network, and never mutates an input.
//   - A do-not-message customer is never drafted: apply functions
//     put them in a `skipped` list carrying the reason, so the
//     operator still sees WHO was skipped and WHY, instead of the
//     customer silently vanishing from a queue.
//   - A preferred number is used as typed, except Urdu/Arabic
//     digits are folded to ASCII so the send-time check can read
//     them; the module invents no number. Whether the number
//     is usable is decided at send time by the app's existing
//     formatWhatsAppUrl check, exactly as Plans 11–13 already do.
//   - An unset language (null) means "no preference": the caller
//     keeps its existing default (Roman Urdu drafts in Plans
//     11–13). An unknown language value is normalised to unset,
//     never coerced into a language the customer did not pick.
//   - For mohalla broadcasts (Plan 14) there is no per-customer
//     draft: one announcement text goes to a mohalla, and the
//     operator picks recipients manually from the WhatsApp draft.
//     So the broadcast helper only filters the audience: opted-out
//     customers are excluded from the audience and listed as
//     skipped with the reason, so the operator knows whom NOT to
//     add by hand. A broadcast draft is never split by language;
//     the operator picks one variant for the whole mohalla.

export const CONTACT_PREFERENCE_LANGUAGES = Object.freeze({
  ROMAN: 'roman',
  URDU: 'urdu',
});

export const CONTACT_PREFERENCE_NO_REASON = 'No reason recorded';

function text(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, ' ').replace(/[ \t]+/g, ' ').trim()
    : '';
}

const PLACEHOLDERS = new Set(['undefined', 'null', 'n/a', 'na', '-', '—', '–', '__proto__', 'constructor', 'prototype', '[object object]', 'unknown', 'none', 'nil', 'notset', 'false', 'نامعلوم', 'کوئی نہیں']);
function isPlaceholder(value) {
  // Tatweel-stretched / fullwidth / punctuated spellings are the same
  // placeholder: an "unknown" WhatsApp number must never replace the
  // real billing number at send time.
  const folded = text(value).replace(/[\u0640\u064B-\u0652\u0670]/g, '');
  const key = folded.toLowerCase();
  const squashed = key.replace(/[\s./_\-۔،!؟?]+/g, '');
  if (PLACEHOLDERS.has(key) || PLACEHOLDERS.has(squashed)
    || PLACEHOLDERS.has(folded.trim().replace(/[۔.!]+$/, ''))
    || /^\{.*\}$/.test(key)) return true;
  const parts = folded.replace(/\bn\s*\/\s*a\b/gi, 'na').split(/[\/|,;]+|\s+-\s+/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 && parts.every((part) => isPlaceholder(part));
}
function preferenceField(raw, key) {
  try { return raw[key]; } catch { return undefined; }
}
function preferenceFirst(raw, keys) {
  for (const key of keys) {
    const value = preferenceField(raw, key);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}
function cleanName(value) {
  const name = text(value);
  return isPlaceholder(name) ? '' : name;
}

function isOptedOut(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', '1', 'on', 'y', 'opted-out', 'opted out', 'opt-out', 'opt out', 'stop', 'do-not-message', 'do not message', 'dnd', 'ہاں'].includes(value.normalize('NFKC').trim().toLowerCase().replace(/[۔.!]+$/, ''));
}

function textId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const id = text(value);
  return isPlaceholder(id) ? '' : id;
}

function phoneText(value) {
  if (isPlaceholder(value)) return '';
  return textId(value)
    .replace(/^https?:\/\/(?:www\.)?wa\.me\//i, '')
    .replace(/^(?:wa\.me\/|tel:|whatsapp:)/i, '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\s\-().\[\]\/]+/g, '');
}

function idKey(value) {
  // Matching key only (stored id never changes): Urdu/fullwidth digits
  // and leading zeros are the same customer, not a second preference.
  const folded = textId(value).replace(/^[#\(\[]+/, '').replace(/[\.\)\]]+$/, '')
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .toLowerCase();
  return /^\d+$/.test(folded) ? folded.replace(/^0+(?=\d)/, '') : folded;
}

function isArchivedCustomer(item) {
  if (!item || typeof item !== 'object') return false;
  if (isOptedOut(preferenceField(item, 'archived'))) return true;
  const status = text(preferenceField(item, 'status') ?? preferenceField(item, 'serviceStatus')).toLowerCase();
  return status === 'archived';
}

// Queue rows carry customerId; customer records carry id. Both
// spellings mean the same customer, so lookups accept either.
function itemCustomerId(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return '';
  return textId(preferenceFirst(item, ['customerId', 'customer_id', 'id']));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  const raw = String(value ?? '');
  const str = /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// One normalised preference, or null when the row carries no
// customer to attach it to. A reason stored without the opt-out
// flag is cleared: a reason only means something while the flag
// is on, and keeping a stale reason would skip nobody yet imply
// a restriction that is not in force.
export function normalizeContactPreference(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const customerId = textId(preferenceFirst(raw, ['customerId', 'customer_id', 'id']));
  if (!customerId) return null;
  const doNotMessage = isOptedOut(preferenceFirst(raw, ['doNotMessage', 'do_not_message']));
  const languageRaw = preferenceField(raw, 'language');
  const language = languageRaw === CONTACT_PREFERENCE_LANGUAGES.URDU
    ? CONTACT_PREFERENCE_LANGUAGES.URDU
    : languageRaw === CONTACT_PREFERENCE_LANGUAGES.ROMAN
      ? CONTACT_PREFERENCE_LANGUAGES.ROMAN
      : null;
  return {
    customerId,
    customerName: cleanName(preferenceFirst(raw, ['customerName', 'customer_name', 'name'])),
    whatsappNumber: phoneText(preferenceFirst(raw, ['whatsappNumber', 'whatsapp_number', 'preferredNumber', 'preferred_number', 'whatsappPhone', 'whatsapp_phone'])),
    language,
    doNotMessage,
    doNotMessageReason: doNotMessage ? cleanName(preferenceFirst(raw, ['doNotMessageReason', 'do_not_message_reason', 'reason'])) : '',
  };
}

export function normalizeContactPreferences(list) {
  if (list && typeof list === 'object' && !Array.isArray(list)) list = [list];
  const byCustomer = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const pref = normalizeContactPreference(raw);
    if (pref) byCustomer.set(idKey(pref.customerId), pref);
  }
  return [...byCustomer.values()];
}

export function findContactPreference(list, customerId) {
  const id = idKey(customerId);
  if (!id || !Array.isArray(list)) return null;
  let found = null;
  for (const raw of list) {
    const pref = normalizeContactPreference(raw);
    if (pref && idKey(pref.customerId) === id) found = pref;
  }
  return found;
}

// Insert or replace one customer's preference. Returns a NEW
// array; an invalid row leaves the list unchanged (as a copy).
export function upsertContactPreference(list, raw) {
  const current = normalizeContactPreferences(list);
  const pref = normalizeContactPreference(raw);
  if (!pref) return current;
  const index = current.findIndex((p) => idKey(p.customerId) === idKey(pref.customerId));
  if (index >= 0) current[index] = pref;
  else current.push(pref);
  return current;
}

export function removeContactPreference(list, customerId) {
  const id = idKey(customerId);
  return normalizeContactPreferences(list).filter((p) => idKey(p.customerId) !== id);
}

// Resolve one customer's send target: preferred number first,
// otherwise the number already on the customer record (WhatsApp
// number, then billing phone — the same order whatsappPhoneFor
// uses). Language is null when unset, so the caller keeps its
// default draft variant. Nothing here validates digits; the
// existing send-time check does that.
export function resolveContactRecipient({ customer, preference } = {}) {
  const rawPref = normalizeContactPreference(preference) ?? null;
  const cust = customer && typeof customer === 'object' && !Array.isArray(customer) ? customer : null;
  const customerId = cust ? textId(preferenceFirst(cust, ['id', 'customerId', 'customer_id'])) : '';
  const pref = rawPref && (!customerId || idKey(rawPref.customerId) === idKey(customerId)) ? rawPref : null;
  const billingPhone = cust ? phoneText(preferenceFirst(cust, ['whatsappPhone', 'whatsapp_phone'])) || phoneText(preferenceField(cust, 'phone')) : '';
  return {
    customerId,
    customerName: (cust ? cleanName(preferenceFirst(cust, ['name', 'customerName', 'customer_name'])) : '') || (pref ? pref.customerName : ''),
    whatsappNumber: (pref && pref.whatsappNumber) || billingPhone,
    language: pref ? pref.language : null,
    doNotMessage: pref ? pref.doNotMessage : false,
    doNotMessageReason: pref ? pref.doNotMessageReason : '',
  };
}

// Apply preferences to one customer's draft, or null when the
// customer must not be messaged. The caller supplies the draft
// text builder; this function only decides number, language and
// skip — it never writes a draft itself, so Plans 11–13 keep
// their own draft wording untouched.
export function applyContactPreferenceToDraft(item, preferences) {
  if (!itemCustomerId(item) || isArchivedCustomer(item)) return null;
  const pref = findContactPreference(preferences, itemCustomerId(item));
  if (pref && pref.doNotMessage) return null;
  const recipient = resolveContactRecipient({ customer: item, preference: pref });
  return { ...recipient, variant: recipient.language ?? CONTACT_PREFERENCE_LANGUAGES.ROMAN };
}

// Apply preferences across a per-customer draft list (Plans
// 11–13 shape): each item carries customerId, customerName and
// billing fields, and buildDraft(item, variant) returns the draft
// text for that variant, or null when no draft may be made.
// Opted-out customers land in `skipped` with their reason (or the
// no-reason fallback, so a skipped row always explains itself);
// undraftable items are counted, never silently dropped from the
// counts. Inputs are never mutated.
export function applyContactPreferencesToDrafts({ items, preferences, buildDraft } = {}) {
  const counts = { total: 0, drafted: 0, skipped: 0, excludedUndraftable: 0 };
  const drafts = [];
  const skipped = [];
  const seenCustomers = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    counts.total += 1;
    const itemKey = idKey(itemCustomerId(item));
    if (!itemKey) { counts.excludedUndraftable += 1; continue; }
    if (seenCustomers.has(itemKey)) { counts.excludedUndraftable += 1; continue; }
    if (itemKey) seenCustomers.add(itemKey);
    if (isArchivedCustomer(item)) { counts.excludedUndraftable += 1; continue; }
    const pref = findContactPreference(preferences, itemCustomerId(item));
    if (pref && pref.doNotMessage) {
      counts.skipped += 1;
      skipped.push({
        customerId: pref.customerId,
        customerName: cleanName(preferenceFirst(item, ['customerName', 'customer_name', 'name'])) || pref.customerName || '—',
        reason: pref.doNotMessageReason || CONTACT_PREFERENCE_NO_REASON,
      });
      continue;
    }
    const recipient = resolveContactRecipient({ customer: item, preference: pref });
    const variant = recipient.language ?? CONTACT_PREFERENCE_LANGUAGES.ROMAN;
    let built = null;
    try { built = typeof buildDraft === 'function' ? buildDraft(item, variant) : null; } catch { built = null; }
    const draftText = typeof built === 'string' ? built.trim() : '';
    if (!draftText) { counts.excludedUndraftable += 1; continue; }
    counts.drafted += 1;
    drafts.push({ ...recipient, variant, draftText });
  }
  return { drafts, skipped, counts };
}

// Broadcast audience (Plan 14 shape): customers are audience
// members, not draft rows. Opted-out customers are excluded from
// the audience and listed as skipped with the reason; everyone
// else keeps their resolved recipient (preferred number first)
// so the operator can see who is actually reachable.
export function applyContactPreferencesToAudience({ customers, preferences } = {}) {
  const audience = [];
  const skipped = [];
  const seenCustomers = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    const customerKey = idKey(itemCustomerId(customer));
    if (!customerKey) continue;
    if (seenCustomers.has(customerKey)) continue;
    if (customerKey) seenCustomers.add(customerKey);
    if (isArchivedCustomer(customer)) continue;
    const pref = findContactPreference(preferences, itemCustomerId(customer));
    if (pref && pref.doNotMessage) {
      skipped.push({
        customerId: pref.customerId,
        customerName: cleanName(preferenceFirst(customer, ['name', 'customerName', 'customer_name'])) || pref.customerName || '—',
        reason: pref.doNotMessageReason || CONTACT_PREFERENCE_NO_REASON,
      });
      continue;
    }
    audience.push(resolveContactRecipient({ customer, preference: pref }));
  }
  return { audience, skipped };
}

export function contactPreferencesSummaryText(list) {
  const prefs = normalizeContactPreferences(list);
  if (prefs.length === 0) return 'No contact preferences saved yet.';
  const optedOut = prefs.filter((p) => p.doNotMessage).length;
  const withNumber = prefs.filter((p) => p.whatsappNumber).length;
  const withLanguage = prefs.filter((p) => p.language).length;
  return `${prefs.length} contact preference${prefs.length === 1 ? '' : 's'} saved`
    + ` (${withNumber} with a preferred number, ${withLanguage} with a preferred language, ${optedOut} do-not-message).`;
}

export function contactPreferenceHtml(list) {
  const prefs = normalizeContactPreferences(list);
  if (prefs.length === 0) return '<p class="empty-state">No contact preferences saved yet.</p>';
  const rows = prefs.map((p) => {
    const languageLabel = p.language === CONTACT_PREFERENCE_LANGUAGES.URDU
      ? 'Urdu script'
      : p.language === CONTACT_PREFERENCE_LANGUAGES.ROMAN ? 'Roman Urdu' : 'No preference';
    const name = escapeHtml(p.customerName || p.customerId);
    return `<tr><td><strong>${name}</strong><br><small>${escapeHtml(p.customerId)}</small></td>`
      + `<td>${p.whatsappNumber ? escapeHtml(p.whatsappNumber) : '<small>Uses number on file</small>'}</td>`
      + `<td>${languageLabel}</td>`
      + `<td>${p.doNotMessage
        ? `<strong>Do not message</strong><br><small>${escapeHtml(p.doNotMessageReason || CONTACT_PREFERENCE_NO_REASON)}</small>`
        : '<small>OK to message</small>'}</td></tr>`;
  }).join('');
  return `<table class="contact-preferences-table"><thead><tr><th>Customer</th><th>Preferred WhatsApp number</th><th>Preferred language</th><th>Messaging</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function contactPreferenceCsv(list) {
  const lines = ['Customer ID, Customer name, Preferred WhatsApp number, Preferred language, Do not message, Do not message reason'];
  for (const p of normalizeContactPreferences(list)) {
    lines.push([
      csvCell(p.customerId), csvCell(p.customerName), csvCell(p.whatsappNumber),
      csvCell(p.language ?? ''), p.doNotMessage ? 'yes' : 'no', csvCell(p.doNotMessageReason),
    ].join(','));
  }
  return lines.join('\n');
}
