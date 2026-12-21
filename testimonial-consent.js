// Plan 178 (Plan 101-202) — Testimonial consent note.
//
// The owner would like to share a happy customer's words with others,
// but there is no record of whether the customer agreed, so a story
// is either never used or used without clear permission. This module
// adds only that consent note; it never publishes or sends anything,
// and it never changes any bill, payment, or customer record beyond
// the consent note itself.
//
// Scope fence, stated plainly:
//   - One consent note per customer. It records only whether the
//     customer agreed to have their words shared, in what form
//     (name, mohalla, or anonymous), and the date of agreement, plus
//     the customer's own words exactly as given. The note stores no
//     words beyond what the customer gave — the module never invents,
//     paraphrases, or embellishes words.
//   - A testimonial is usable only while its consent note says
//     agreed. Withdrawing consent immediately marks it unusable:
//     agreed becomes false and the agreed form and agreement date
//     are cleared, so nothing about a withdrawn testimonial can be
//     mistaken for a usable one.
//   - It is import-free (like new-customer-checkin.js): the caller
//     supplies every record, and the module never reads storage, the
//     clock, or the network, and never mutates an input.
//   - Dates are strict YYYY-MM-DD calendar dates. A date that is not
//     real becomes null, never a guessed date.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const FORMS = ['name', 'mohalla', 'anonymous'];

function text(value) {
  // Bidi overrides, zero-width marks and newlines pasted from a chat
  // app must never forge a second line in the customer's words.
  return typeof value === 'string'
    ? value.replace(/[\u00ad\u0640]/g, '')
      .replace(/[\u0000-\u000c\u000e-\u001f\u007f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
      .replace(/[^\S\r]+/g, ' ').trim()
    : '';
}
const CONSENT_PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'unknown', 'false', 'undefined', 'nan', 'todo', 'tbd', 'pending',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isConsentPlaceholder(value) {
  const bare = text(value).toLowerCase()
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '')
    .replace(/[\s./_-]+/g, '');
  return CONSENT_PLACEHOLDERS.has(bare);
}

// Ids only: zero-width marks must not forge a second customer/id.
function cleanId(value) {
  // A numeric id is the same customer as its string form.
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f\u00ad\u061c\u0640\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function idKey(value) {
  // Matching key only (stored spelling untouched): 'TC-01' is
  // 'tc 01', 'CUST-01' is 'cust 01'.
  return foldDigits(cleanId(value)).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .replace(/([a-z])0+(?=\d)/g, '$1');
}
function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9]/g, ch =>
    String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
    .replace(/[\uff10-\uff19]/g, ch => String(ch.charCodeAt(0) - 0xff10));
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return DAYS_IN_MONTH[month - 1];
}

function parseStrictDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isStrictDate(value) {
  return parseStrictDate(value) !== null;
}

function normalizeForm(value) {
  const form = text(value).toLowerCase()
    .replace(/^[\s()\[\]{}<>"'.,;:!?]+|[\s()\[\]{}<>"'.,;:!?]+$/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^[-.,;:!?]+|[-.,;:!?]+$/g, '')
    .replace(/^with-/, '').replace(/-only$/, '');
  return FORMS.includes(form) ? form : 'anonymous';
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let cell = String(value);
  // Spreadsheet formula guard: words starting =,+,-,@ must stay text.
  if (/^[=+\-@\t\r|%]/.test(cell) || /^\s+[=+\-@|%]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

// Normalize one consent note. Returns null when the note is
// half-formed: no id, no customer, or (for an agreed note) no strict
// agreement date. An agreed note with a missing or unrecognised form
// falls back to anonymous, the safest form. A note that does not say
// agreed keeps no form and no agreement date, so it can never be
// mistaken for a usable testimonial. Unknown fields are dropped.
export function normalizeTestimonialConsent(value) {
  try { return normalizeTestimonialConsentInner(value); } catch { return null; }
}
function normalizeTestimonialConsentInner(value) {
  if (!value || typeof value !== 'object') return null;
  const id = cleanId(value.id);
  const customerId = cleanId(value.customerId);
  if (!id || !customerId) return null;
  if (isConsentPlaceholder(id) || isConsentPlaceholder(customerId)) return null;
  const agreed = value.agreed === true;
  // Placeholder words are no words: consent stays, the fake
  // 'unknown.' text never shows as the customer's own words.
  const words = isConsentPlaceholder(value.words) ? '' : text(value.words);
  if (!agreed) {
    return { id, customerId, agreed: false, form: '', agreementDate: '', words };
  }
  const agreementDate = foldDigits(text(value.agreementDate))
    .replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3');
  if (!isStrictDate(agreementDate)) return null;
  return { id, customerId, agreed: true, form: normalizeForm(value.form), agreementDate, words };
}

export function normalizeTestimonialConsentList(value) {
  if (!Array.isArray(value)) return [];
  // One note per customer and per id (case/zero-width folded):
  // first wins, matching upsert refusing a second note.
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (const item of value) {
    const note = normalizeTestimonialConsent(item);
    if (!note) continue;
    if (seenIds.has(idKey(note.id)) || seenCustomers.has(idKey(note.customerId))) continue;
    seenIds.add(idKey(note.id));
    seenCustomers.add(idKey(note.customerId));
    out.push(note);
  }
  return out;
}

export function findTestimonialConsent(list, id) {
  const wanted = idKey(id);
  if (!wanted) return null;
  for (const note of normalizeTestimonialConsentList(list)) {
    if (idKey(note.id) === wanted) return note;
  }
  return null;
}

// One consent note per customer (case-insensitive). A second note
// for the same customer with a different id is refused, and a
// duplicate id is never rewritten: an identical re-save leaves the
// list unchanged, different figures are refused. Returns a new list;
// the input list and its records are never mutated.
export function upsertTestimonialConsent(list, record) {
  const base = normalizeTestimonialConsentList(list);
  const note = normalizeTestimonialConsent(record);
  if (!note) return base;
  const sameId = base.find((item) => idKey(item.id) === idKey(note.id));
  if (sameId) {
    if (JSON.stringify(sameId) === JSON.stringify(note)) return base;
    return base;
  }
  const sameCustomer = base.find(
    (item) => idKey(item.customerId) === idKey(note.customerId),
  );
  if (sameCustomer) return base;
  return [...base, note];
}

export function removeTestimonialConsent(list, id) {
  const wanted = idKey(id);
  if (!wanted) return normalizeTestimonialConsentList(list);
  return normalizeTestimonialConsentList(list).filter((note) => idKey(note.id) !== wanted);
}

// Withdrawing consent immediately marks the testimonial unusable:
// agreed becomes false and the agreed form and agreement date are
// cleared. The customer's own words stay exactly as given, so the
// record still shows what was withdrawn. Withdrawing an unknown id,
// or a note that already says not agreed, leaves the list unchanged.
export function withdrawTestimonialConsent(list, id) {
  const base = normalizeTestimonialConsentList(list);
  const wanted = idKey(id);
  if (!wanted) return base;
  let changed = false;
  const next = base.map((note) => {
    if (idKey(note.id) === wanted && note.agreed) {
      changed = true;
      return { ...note, agreed: false, form: '', agreementDate: '' };
    }
    return note;
  });
  return changed ? next : base;
}

// The note for one customer (case-insensitive), or null. This is the
// only view the operator checks before sharing words: a null, or a
// note that does not say agreed, means the words must not be used.
export function testimonialForCustomer(list, customerId) {
  const wanted = idKey(customerId);
  if (!wanted) return null;
  for (const note of normalizeTestimonialConsentList(list)) {
    if (idKey(note.customerId) === wanted) return note;
  }
  return null;
}

// Usable testimonials only: notes that currently say agreed,
// customer A-Z. Anything else is never listed here.
export function usableTestimonials(list) {
  return normalizeTestimonialConsentList(list)
    .filter((note) => note.agreed)
    .sort((a, b) => {
      const ca = a.customerId.toLowerCase();
      const cb = b.customerId.toLowerCase();
      if (ca !== cb) return ca < cb ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

export function testimonialsForCustomer(list, customerId) {
  const wanted = idKey(customerId);
  if (!wanted) return [];
  return normalizeTestimonialConsentList(list).filter(
    (note) => idKey(note.customerId) === wanted,
  );
}

// Customers with a consent note, first spelling kept, A-Z.
export function customersWithConsent(list) {
  const seen = new Map();
  for (const note of normalizeTestimonialConsentList(list)) {
    const key = idKey(note.customerId);
    if (!seen.has(key)) seen.set(key, note.customerId);
  }
  return [...seen.values()].sort((a, b) => {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

function formLabel(form) {
  if (form === 'name') return 'with name';
  if (form === 'mohalla') return 'with mohalla';
  return 'anonymously';
}

// Plain-words text for one note. A usable note states the agreed
// form, the agreement date, and the customer's own words exactly as
// given; an unusable note says so plainly and shows no sharing form.
export function testimonialConsentText(note) {
  const clean = normalizeTestimonialConsent(note);
  if (!clean) return '';
  if (!clean.agreed) {
    return `Testimonial for ${clean.customerId}: not usable — consent not agreed or withdrawn.`;
  }
  const words = clean.words ? ` Words: "${clean.words}"` : '';
  return `Testimonial for ${clean.customerId}: agreed to share ${formLabel(clean.form)} on ${clean.agreementDate}.${words}`;
}

export function testimonialConsentSummaryText(list) {
  const notes = normalizeTestimonialConsentList(list);
  const usable = notes.filter((note) => note.agreed).length;
  const unusable = notes.length - usable;
  return `${notes.length} consent notes, ${usable} usable, ${unusable} not usable`;
}

export function testimonialConsentHtml(note) {
  const clean = normalizeTestimonialConsent(note);
  if (!clean) return '';
  const status = clean.agreed ? `Usable — agreed ${formLabel(clean.form)} on ${escapeHtml(clean.agreementDate)}` : 'Not usable — consent not agreed or withdrawn';
  const words = clean.words ? `<br>Words: &quot;${escapeHtml(clean.words)}&quot;` : '';
  return `<p><strong>${escapeHtml(clean.customerId)}</strong> — ${status}${words}</p>`;
}

export function testimonialConsentAllHtml(list) {
  const notes = normalizeTestimonialConsentList(list);
  if (!notes.length) return '<p>No testimonial consent notes.</p>';
  return notes.map((note) => testimonialConsentHtml(note)).join('');
}

export function testimonialConsentCsv(list) {
  const rows = [['id', 'customerId', 'agreed', 'form', 'agreementDate', 'words']];
  for (const note of normalizeTestimonialConsentList(list)) {
    rows.push([
      csvCell(note.id),
      csvCell(note.customerId),
      csvCell(note.agreed ? 'yes' : 'no'),
      csvCell(note.form),
      csvCell(note.agreementDate),
      csvCell(note.words),
    ]);
  }
  return rows.map((row) => row.join(',')).join('\n');
}

export function testimonialConsentFilename() {
  return 'testimonial-consents.csv';
}
