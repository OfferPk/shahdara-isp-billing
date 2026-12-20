// Plan 201 (Plan 101-202) — Business contact directory.
//
// Supplier, service, and authority contacts live in phones and
// notebooks, so when the usual person is away nobody knows who else
// to call. This module is that directory: one entry per business
// contact, with its organisation as entered, contact name, role,
// phone or address as entered, and note.
//
// Scope fence, stated plainly:
//   - This stores business contacts only. It never stores customer
//     contacts, and it sends no message automatically.
//   - It is a directory only: recording a contact never changes any
//     bill, payment, vendor record, or customer record.
//   - It is NOT the customer contact modules: contact-preferences.js
//     and contact-cooldown-tracker.js are neither read nor written
//     here, and neither are vendor-bills.js or vendor-contracts.js.
//     This adds only the business-contacts piece.
//   - It is import-free: the caller supplies every contact and the
//     module never reads storage, the clock, or the network, and
//     never mutates an input.
//   - Unknown fields are dropped, so no bill, payment, vendor,
//     customer, or sending field can ever creep into a contact.

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/[\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /[\u200B-\u200D]/.test(cleaned) && !cleaned.replace(/[\u200B-\u200D\s]/g, '')
    ? '' : cleaned;
}

// Fold for matching only (display text is kept as entered): case,
// Urdu/Arabic letter variants, vowel marks, tatweel, Urdu/Arabic
// digits and punctuation all compare equal.
function foldKey(value) {
  return cleanText(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u064A/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/[\u0629\u0647]/g, '\u06C1')
    .replace(/\u0649/g, '\u06CC')
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/[\u064B-\u0652\u0670\u0640\u200B-\u200D]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function idKey(value) {
  // Canonical id for matching only (stored id never changes): fullwidth
  // and Urdu-digit spellings and leading zeros are the same contact.
  const folded = foldKey(value).replace(/\s+/g, '');
  return /^\d+$/.test(folded) ? folded.replace(/^0+(?=\d)/, '') : folded;
}

const BUSINESS_CONTACT_PLACEHOLDERS = new Set(['', '—', '–', 'na', 'null', 'none', 'nil', 'notset', 'unknown', 'undefined', 'false', 'نامعلوم', 'کوئی نہیں']);
function isBusinessContactPlaceholder(value) {
  const folded = value.normalize('NFKC').replace(/[\u0640\u064B-\u0652\u0670]/g, '');
  const key = folded.toLowerCase().replace(/[\s./_\-۔،!؟?]+/g, '');
  return BUSINESS_CONTACT_PLACEHOLDERS.has(key)
    || BUSINESS_CONTACT_PLACEHOLDERS.has(folded.trim().replace(/[۔.!]+$/, '').toLowerCase());
}
function businessContactField(raw, key) {
  try { return raw[key]; } catch { return undefined; }
}

// Phone key: digits only, Urdu digits folded, +92 / 0092 / leading 0
// all the same subscriber number, so 0300-1111111 and +92 300 1111111
// are one contact, not two. Non-phone reach text folds as words.
function reachKey(value) {
  const folded = foldKey(value);
  const digits = folded.replace(/\D/g, '');
  if (digits.length >= 7 && digits.length >= folded.replace(/\s/g, '').length - 2) {
    let d = digits;
    if (d.startsWith('0092')) d = d.slice(4);
    else if (d.startsWith('92') && d.length > 10) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    return `tel:${d}`;
  }
  return folded;
}

function contactKey(contact) {
  return `${foldKey(contact.organisation)}|${foldKey(contact.contactName)}|${reachKey(contact.phoneOrAddress)}`;
}

function tokensMatch(haystack, query) {
  const tokens = foldKey(query).split(' ').filter(Boolean);
  if (!tokens.length) return true;
  const hay = foldKey(haystack);
  return tokens.every((token) => hay.includes(token));
}

export function normalizeBusinessContact(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanText(businessContactField(raw, 'id'));
  const organisation = cleanText(businessContactField(raw, 'organisation'));
  const contactName = cleanText(businessContactField(raw, 'contactName'));
  // A placeholder organisation/name names nobody to call.
  if (!id || isBusinessContactPlaceholder(id)
    || !organisation || isBusinessContactPlaceholder(organisation)
    || !contactName || isBusinessContactPlaceholder(contactName)) return null;
  const role = cleanText(businessContactField(raw, 'role'));
  const phoneOrAddress = cleanText(businessContactField(raw, 'phoneOrAddress'));
  const note = cleanText(businessContactField(raw, 'note'));
  return {
    id,
    organisation,
    contactName,
    role: isBusinessContactPlaceholder(role) ? '' : role,
    phoneOrAddress: isBusinessContactPlaceholder(phoneOrAddress) ? '' : phoneOrAddress,
    note: isBusinessContactPlaceholder(note) ? '' : note,
  };
}

export function normalizeBusinessContactList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const seenContacts = new Set();
  const out = [];
  for (const raw of list) {
    const contact = normalizeBusinessContact(raw);
    if (!contact || seen.has(idKey(contact.id))) continue;
    if (seenContacts.has(contactKey(contact))) continue;
    seen.add(idKey(contact.id));
    seenContacts.add(contactKey(contact));
    out.push(contact);
  }
  return out;
}

export function findBusinessContact(list, id) {
  const clean = cleanText(id);
  if (!clean) return null;
  return normalizeBusinessContactList(list).find((contact) => idKey(contact.id) === idKey(clean)) ?? null;
}

export function recordBusinessContact(list, contact) {
  const clean = normalizeBusinessContactList(list);
  const next = normalizeBusinessContact(contact);
  if (!next) return clean;
  if (clean.some((contact) => idKey(contact.id) === idKey(next.id))) return clean;
  if (clean.some((contact) => contactKey(contact) === contactKey(next))) return clean;
  return [...clean, next];
}

export function removeBusinessContact(list, id) {
  const clean = cleanText(id);
  if (!clean) return normalizeBusinessContactList(list);
  return normalizeBusinessContactList(list).filter((contact) => idKey(contact.id) !== idKey(clean));
}

export function businessContactsSorted(list) {
  return normalizeBusinessContactList(list).sort((a, b) => {
    const byOrg = foldKey(a.organisation).localeCompare(foldKey(b.organisation), undefined, { numeric: true });
    if (byOrg !== 0) return byOrg;
    const byName = foldKey(a.contactName).localeCompare(foldKey(b.contactName), undefined, { numeric: true });
    if (byName !== 0) return byName;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

export function businessContactsByOrganisation(list, organisation) {
  if (!foldKey(organisation)) return businessContactsSorted(list);
  return businessContactsSorted(list).filter((contact) =>
    tokensMatch(contact.organisation, organisation));
}

export function businessContactsByRole(list, role) {
  if (!foldKey(role)) return businessContactsSorted(list);
  return businessContactsSorted(list).filter((contact) =>
    tokensMatch(contact.role, role));
}

export function businessContactsBySearch(list, query) {
  if (!foldKey(query)) return businessContactsSorted(list);
  const queryReach = reachKey(query);
  return businessContactsSorted(list).filter((contact) =>
    tokensMatch(`${contact.organisation} ${contact.contactName} ${contact.role} ${contact.phoneOrAddress} ${contact.note}`, query) ||
    (queryReach.startsWith('tel:') && reachKey(contact.phoneOrAddress).includes(queryReach.slice(4))));
}

export function businessContactSummaryText(list) {
  const clean = normalizeBusinessContactList(list);
  if (!clean.length) return 'No business contacts recorded.';
  const organisations = new Set(clean.map((contact) => foldKey(contact.organisation))).size;
  const orgWord = organisations === 1 ? 'organisation' : 'organisations';
  return `${clean.length} business ${clean.length === 1 ? 'contact' : 'contacts'} across ${organisations} ${orgWord}.`;
}

export function businessContactText(contact) {
  const clean = normalizeBusinessContact(contact);
  if (!clean) return '';
  const role = clean.role ? ` · ${clean.role}` : '';
  const reach = clean.phoneOrAddress ? ` · ${clean.phoneOrAddress}` : '';
  const note = clean.note ? ` — ${clean.note}` : ' — No note.';
  return `${clean.organisation} · ${clean.contactName}${role}${reach}${note}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function businessContactHtml(contact) {
  const clean = normalizeBusinessContact(contact);
  if (!clean) return '';
  const role = clean.role ? ` · ${escapeHtml(clean.role)}` : '';
  const reach = clean.phoneOrAddress ? ` · ${escapeHtml(clean.phoneOrAddress)}` : '';
  const note = clean.note ? ` — ${escapeHtml(clean.note)}` : ' — No note.';
  return `<p>${escapeHtml(clean.organisation)} · ${escapeHtml(clean.contactName)}${role}${reach}${note}</p>`;
}

export function businessContactAllHtml(list) {
  return businessContactsSorted(list).map(businessContactHtml).join('');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[ \t]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function businessContactCsv(list) {
  const rows = [['id', 'organisation', 'contact_name', 'role', 'phone_or_address', 'note']];
  for (const contact of businessContactsSorted(list)) {
    rows.push([contact.id, contact.organisation, contact.contactName, contact.role, contact.phoneOrAddress, contact.note]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function businessContactFilename() {
  return 'business-contacts.csv';
}
