// Plan 103 (Plan 101-202) — Customer credit balance from overpayment.
//
// This module is the CREDIT RECORD and the CREDIT VIEW only, and
// nothing else:
//
//   - It is pure and import-free: the caller supplies every credit
//     entry and every application, and the module never reads
//     storage, the clock, or the network, and never mutates an
//     input. It never reads or rewrites any payment, bill, or
//     Plan 102 part-payment allocation — a Plan 102 unallocated
//     remainder may be *supplied* as the amount of a credit entry
//     by the caller, but this module never opens that record itself.
//   - One credit-balance record per customer, built from entries
//     created only from an identified overpayment or an approved
//     adjustment. An overpayment entry names its source payment;
//     an adjustment entry carries its approval note. Anything else
//     is refused outright.
//   - Credit is applied to a bill ONLY by an operator-recorded
//     application that names the bill it settles. There is no
//     automatic application and no silent application anywhere in
//     this module: an application that names no bill, exceeds the
//     remaining credit, or points at an unknown entry is refused
//     and the lists are left exactly unchanged.
//   - Credit in, credit applied, and credit remaining always sum
//     exactly, in integer cents, with no rounding anywhere: rupees
//     convert to cents exactly once on the way in and cents are
//     never converted back.
//   - Credit is NEVER converted to cash here. There is no cash-out
//     path in this module at all: turning credit into cash needs a
//     refund record, and that is Plan 116's work, a future plan,
//     not built here. This module only records credit and its
//     applications to bills.
//   - No past payment is ever rewritten: entries and applications
//     are records of their own, and every function returns fresh
//     objects, never edited inputs.


function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  // Currency words (Rs. 1,000 / 1000 PKR), a leading + and the
  // unicode minus are the same money typed another way; grouping
  // rules below still refuse malformed figures outright.
  const text = foldDigits(value.normalize('NFKC')).replace(/\u066C/g, ',').replace(/\u066B/g, '.').replace(/\u2212/g, '-').trim()
    .replace(/^(?:rs\.?|pkr|روپے)\s*/i, '').replace(/\s*(?:rs\.?|pkr|روپے)$/i, '').replace(/^\+(?=\d)/, '');
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) || /^-?\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/.test(text);
  const plain = /^-?\d+(\.\d+)?$/.test(text);
  if (!grouped && !plain) return null;
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 && (negative || n >= 0) ? n : null;
}
function plainCents(value, opts) {
  const n = plainNumber(value, opts);
  return n === null || !Number.isInteger(n) ? null : n;
}

function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return stripBidi(String(value).normalize('NFKC')).replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim();
}
function safeGet(obj, key) { try { return obj ? obj[key] : undefined; } catch { return undefined; } }
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', 'nil', '?', 'not recorded', 'not available', 'not set', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholder(text) {
  // Punctuated placeholders ((unknown), [n/a], unknown!, نامعلوم۔)
  // are the same placeholder wearing punctuation; strip the wrapping
  // before the set lookup so none slips through as a real identity.
  const raw = String(text).toLowerCase().trim();
  if (PLACEHOLDERS.has(raw)) return true;
  const cleaned = raw.replace(/\u0640/g, '').replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ').trim();
  return PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'));
}
function canonicalKey(text) {
  // Tatweel and a trailing dot cannot split one record into two.
  return foldDigits(String(text).normalize('NFKC')).toLowerCase().replace(/\u0640/g, '').replace(/\s+/g, '').replace(/\.+$/, '').replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
}
function flagOn(value) { return value === true || value === 1 || (typeof value === 'string' && ['true', 'yes', 'on', '1', 'haan', 'ہاں', 'جی ہاں'].includes(value.trim().toLowerCase().replace(/[.!,]+$/, ''))); }
function isGone(value) {
  if (!value || typeof value !== 'object') return false;
  for (const key of ['deleted', 'archived', 'voided', 'cancelled', 'canceled', 'removed']) if (flagOn(safeGet(value, key))) return true;
  // Both fields are read: a live-looking status must never hide a
  // deleted state behind it (and the other way round).
  for (const key of ['status', 'state']) {
    const word = cleanText(safeGet(value, key)).toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    if (['deleted', 'cancelled', 'canceled', 'void', 'voided', 'archived', 'removed', 'trashed', 'opted out', 'inactive'].includes(word)) return true;
    if (cleanText(safeGet(value, key)) === 'حذف') return true;
  }
  return false;
}


function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}

// Dot/slash dates (2026.11.01, 2026/11/01) and a space/lower-t
// datetime are the same calendar date; canonical form is YYYY-MM-DD.
function canonicalCreditDate(value) {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(stripBidi(value.normalize('NFKC')).trim());
  const raw = folded.slice(0, 10).replace(/[/.]/g, '-') + folded.slice(10);
  if (raw.length > 10) {
    const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(raw.slice(10));
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return '';
  }
  const datePart = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return '';
  const [year, month, day] = datePart.split('-').map(Number);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? datePart : '';
}
/** Strict calendar date that really exists (dot/slash spellings read). */
export function validCreditDate(value) {
  return canonicalCreditDate(value) !== '';
}
// A placeholder in the first field must not hide a real fallback
// field behind it (customerId 'n/a' with customer 'C-101').
function pickText(value, keys) {
  const texts = keys.map((key) => cleanText(safeGet(value, key)));
  return texts.find((text) => text !== '' && !isPlaceholder(text)) ?? texts.find((text) => text !== '') ?? '';
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `amountCents` integer is used as-is, while a plain `amount` is
 * always rupees and converts exactly once (×100). Anything else is null.
 */
export function creditAmountCents(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const cents = plainCents(safeGet(value, 'amountCents'), { negative: true });
  if (cents !== null) return cents;
  const plain = plainNumber(safeGet(value, 'amount'), { negative: true });
  if (plain === null || Math.abs(plain * 100 - Math.round(plain * 100)) > 1e-9) return null;
  return Math.round(plain * 100);
}

function formatRs(cents) {
  if (!Number.isInteger(cents) || Math.abs(cents) > 1e14) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CREDIT_SOURCES = ['overpayment', 'adjustment'];

/**
 * Normalise one credit entry, or null when half-formed. Unknown
 * fields are dropped, so an entry carries exactly its own keys.
 * An overpayment must name its source payment; an adjustment must
 * carry its approval note — otherwise the entry is refused.
 */
export function normalizeCreditEntry(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || isGone(value)) return null;
  const id = cleanText(safeGet(value, 'id'));
  const customerId = pickText(value, ['customerId', 'customer']);
  const sourceKey = cleanText(safeGet(value, 'source')).toLowerCase().replace(/[^a-z]+/g, '');
  const source = ['overpayment', 'overpaid', 'excesspayment'].includes(sourceKey) ? 'overpayment'
    : ['adjustment', 'approvedadjustment', 'adjustmentapproved', 'manualadjustment'].includes(sourceKey) ? 'adjustment' : '';
  if (isPlaceholder(id) || isPlaceholder(customerId) || !CREDIT_SOURCES.includes(source)) return null;
  const amountCents = creditAmountCents(value);
  if (amountCents === null || amountCents <= 0) return null;
  const rawDate = cleanText(safeGet(value, 'date'));
  const date = rawDate === '' ? '' : canonicalCreditDate(rawDate);
  if (rawDate !== '' && date === '') return null;
  const sourcePaymentId = pickText(value, ['sourcePaymentId', 'paymentId']);
  const note = pickText(value, ['note', 'reason']);
  if (source === 'overpayment' && isPlaceholder(sourcePaymentId)) return null;
  if (source === 'adjustment' && isPlaceholder(note)) return null;
  return {
    id,
    customerId,
    customerName: isPlaceholder(pickText(value, ['customerName', 'name'])) ? '' : pickText(value, ['customerName', 'name']),
    source,
    sourcePaymentId,
    amountCents,
    date,
    note,
  };
}

/** Normalise a list of credit entries, dropping every half-formed one. */
export function normalizeCreditEntryList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const entry of list) {
    const clean = normalizeCreditEntry(entry);
    if (clean) byId.set(canonicalKey(clean.id), clean);
  }
  return [...byId.values()];
}

/**
 * Insert or replace one credit entry. Returns the new list, or null
 * when the entry is half-formed — the caller's list is then left
 * exactly unchanged. A second entry with the same id replaces the
 * first, so one stored record per entry id is all there ever is.
 */
export function upsertCreditEntry(list, entry) {
  const clean = normalizeCreditEntry(entry);
  if (!clean) return null;
  const base = normalizeCreditEntryList(list);
  const next = base.filter((item) => canonicalKey(item.id) !== canonicalKey(clean.id));
  next.push(clean);
  return next;
}

/**
 * Remove one credit entry. Returns the new list, or null when the
 * entry is still named by an application — an applied credit cannot
 * be silently deleted out from under its own application history.
 */
export function removeCreditEntry(list, applications, id) {
  const cleanId = cleanText(id);
  if (isPlaceholder(cleanId)) return null;
  const apps = normalizeCreditApplicationList(applications);
  if (apps.some((app) => canonicalKey(app.creditEntryId) === canonicalKey(cleanId))) return null;
  return normalizeCreditEntryList(list).filter((item) => canonicalKey(item.id) !== canonicalKey(cleanId));
}

/**
 * Normalise one credit application, or null when half-formed.
 * An application must name the credit entry it draws on AND the
 * bill it settles — an application naming no bill is refused.
 */
export function normalizeCreditApplication(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || isGone(value)) return null;
  const id = cleanText(safeGet(value, 'id'));
  const creditEntryId = pickText(value, ['creditEntryId', 'entryId']);
  const customerId = pickText(value, ['customerId', 'customer']);
  const billId = pickText(value, ['billId', 'bill']);
  if (isPlaceholder(id) || isPlaceholder(creditEntryId) || isPlaceholder(customerId) || isPlaceholder(billId)) return null;
  const amountCents = creditAmountCents(value);
  if (amountCents === null || amountCents <= 0) return null;
  const rawDate = cleanText(safeGet(value, 'date'));
  const date = rawDate === '' ? '' : canonicalCreditDate(rawDate);
  if (rawDate !== '' && date === '') return null;
  return {
    id,
    creditEntryId,
    customerId,
    billId,
    billLabel: pickText(value, ['billLabel', 'billMonth']),
    amountCents,
    date,
    note: pickText(value, ['note', 'reason']),
  };
}

/** Normalise a list of credit applications, dropping half-formed ones. */
export function normalizeCreditApplicationList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const app of list) {
    const clean = normalizeCreditApplication(app);
    if (clean) byId.set(canonicalKey(clean.id), clean);
  }
  return [...byId.values()];
}

/** Credit already applied against one entry, in integer cents. */
export function appliedForEntry(applications, entryId) {
  return normalizeCreditApplicationList(applications)
    .filter((app) => canonicalKey(app.creditEntryId) === canonicalKey(cleanText(entryId)))
    .reduce((sum, app) => sum + app.amountCents, 0);
}

/** Credit remaining on one entry, in integer cents. */
export function remainingForEntry(entries, applications, entryId) {
  const entry = normalizeCreditEntryList(entries).find((item) => canonicalKey(item.id) === canonicalKey(cleanText(entryId)));
  if (!entry) return null;
  return entry.amountCents - appliedForEntry(applications, entryId);
}

/**
 * Record one operator application of credit to a bill. Returns the
 * new application list, or null when refused — unknown entry, an
 * entry belonging to another customer, no bill named, or an amount
 * above the entry's remaining credit — with the caller's list left
 * exactly unchanged. This is the ONLY way credit moves: there is
 * no automatic application anywhere in this module.
 */
export function applyCredit(entries, applications, application) {
  const clean = normalizeCreditApplication(application);
  if (!clean) return null;
  const entryList = normalizeCreditEntryList(entries);
  const entry = entryList.find((item) => canonicalKey(item.id) === canonicalKey(clean.creditEntryId));
  if (!entry) return null;
  if (canonicalKey(entry.customerId) !== canonicalKey(clean.customerId)) return null;
  const others = normalizeCreditApplicationList(applications).filter((app) => canonicalKey(app.id) !== canonicalKey(clean.id));
  const remaining = entry.amountCents - appliedForEntry(others, entry.id);
  if (clean.amountCents > remaining) return null;
  const base = normalizeCreditApplicationList(applications);
  const next = base.filter((app) => canonicalKey(app.id) !== canonicalKey(clean.id));
  next.push(clean);
  return next;
}

/** Remove one application. Its credit simply becomes available again. */
export function removeCreditApplication(applications, id) {
  const cleanId = cleanText(id);
  if (isPlaceholder(cleanId)) return null;
  return normalizeCreditApplicationList(applications).filter((app) => canonicalKey(app.id) !== canonicalKey(cleanId));
}

/**
 * One customer's whole credit picture: credit in, credit applied,
 * and credit remaining, always summing exactly —
 * remaining = in − applied, in integer cents. Entries are oldest
 * first by date, undated last; applications follow their entries.
 */
export function creditBalanceForCustomer(entries, applications, customerId) {
  const cleanId = cleanText(customerId);
  const customerEntries = normalizeCreditEntryList(entries)
    .filter((item) => canonicalKey(item.customerId) === canonicalKey(cleanId))
    .sort((a, b) => {
      if (a.date === '' && b.date === '') return 0;
      if (a.date === '') return 1;
      if (b.date === '') return -1;
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
  const ownEntryIds = new Set(customerEntries.map((item) => canonicalKey(item.id)));
  const customerApps = normalizeCreditApplicationList(applications)
    .filter((app) => canonicalKey(app.customerId) === canonicalKey(cleanId) && ownEntryIds.has(canonicalKey(app.creditEntryId)));
  const totalInCents = customerEntries.reduce((sum, item) => sum + item.amountCents, 0);
  const totalAppliedCents = customerApps.reduce((sum, app) => sum + app.amountCents, 0);
  const entriesWithRemaining = customerEntries.map((item) => ({
    ...item,
    appliedCents: appliedForEntry(customerApps, item.id),
    remainingCents: item.amountCents - appliedForEntry(customerApps, item.id),
  }));
  return {
    customerId: cleanId,
    totalInCents,
    totalAppliedCents,
    remainingCents: totalInCents - totalAppliedCents,
    entries: entriesWithRemaining,
    applications: customerApps,
  };
}

/** Credit entries for one customer, oldest first. */
export function creditEntriesForCustomer(entries, customerId) {
  return creditBalanceForCustomer(entries, [], customerId).entries;
}

// Plan 600 — the profile section's visible line renders through a
// caller-supplied labels object (the 591 header-strip pattern), so
// this module stays import-free. Defaults are the English strings, so
// old callers (and old tests) keep byte-identical output. The money
// figures are params filled by the existing formatRs emitter (D2: no
// emitter change); creditHtml (the ledger table) is OUT (D5) and keeps
// calling this with the defaults.
const DEFAULT_CREDIT_BALANCE_LABELS = {
  noRecord: 'No credit record.',
  summary: 'Credit in {in} · applied {applied} · remaining {remaining}.',
};
function creditLabel(labels, key) {
  const value = labels && typeof labels === 'object' ? safeGet(labels, key) : undefined;
  return (typeof value === 'string' && value !== '') ? value : DEFAULT_CREDIT_BALANCE_LABELS[key];
}
function creditFill(template, params) {
  let out = String(template);
  for (const [k, v] of Object.entries(params || {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export function creditSummaryText(balance, labels = DEFAULT_CREDIT_BALANCE_LABELS) {
  if (!balance) return creditLabel(labels, 'noRecord');
  return creditFill(creditLabel(labels, 'summary'), { in: formatRs(safeGet(balance, 'totalInCents')), applied: formatRs(safeGet(balance, 'totalAppliedCents')), remaining: formatRs(safeGet(balance, 'remainingCents')) });
}

export function creditHtml(balance) {
  // Getter-safe: a throwing accessor renders the empty line, never crashes.
  const entries = balance && typeof balance === 'object' ? safeGet(balance, 'entries') : null;
  if (!Array.isArray(entries) || entries.length === 0) return '<p>No credit recorded for this customer.</p>';
  const rawApps = safeGet(balance, 'applications');
  const allApps = Array.isArray(rawApps) ? rawApps : [];
  const rows = entries.filter((item) => item && typeof item === 'object').map((item) => {
    const apps = allApps.filter((app) => app && typeof app === 'object' && canonicalKey(cleanText(safeGet(app, 'creditEntryId'))) === canonicalKey(cleanText(safeGet(item, 'id'))));
    const appText = apps.length === 0
      ? 'Not yet applied'
      : apps.map((app) => `${formatRs(safeGet(app, 'amountCents'))} → bill ${cleanText(safeGet(app, 'billId'))}`).join('; ');
    return `<tr><td>${escapeHtml(cleanText(safeGet(item, 'date')) || 'Undated')}</td><td>${escapeHtml(cleanText(safeGet(item, 'source')))}</td><td>${formatRs(safeGet(item, 'amountCents'))}</td><td>${formatRs(safeGet(item, 'appliedCents'))}</td><td>${formatRs(safeGet(item, 'remainingCents'))}</td><td>${escapeHtml(appText)}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Date</th><th>Source</th><th>Credit in</th><th>Applied</th><th>Remaining</th><th>Applied to</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p>${escapeHtml(creditSummaryText(balance))} Credit is applied only by a recorded application naming the bill; it is never converted to cash here.</p>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+\-@|%]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function creditCsv(balance) {
  const lines = ['date,source,credit_in_cents,applied_cents,remaining_cents,applied_to_bill'];
  const entries = balance && typeof balance === 'object' ? safeGet(balance, 'entries') : null;
  const rawApps = balance && typeof balance === 'object' ? safeGet(balance, 'applications') : null;
  if (Array.isArray(entries)) {
    for (const item of entries.filter((x) => x && typeof x === 'object')) {
      const bills = (Array.isArray(rawApps) ? rawApps : [])
        .filter((app) => app && typeof app === 'object' && canonicalKey(cleanText(safeGet(app, 'creditEntryId'))) === canonicalKey(cleanText(safeGet(item, 'id'))))
        .map((app) => cleanText(safeGet(app, 'billId')))
        .join('; ');
      lines.push([cleanText(safeGet(item, 'date')), cleanText(safeGet(item, 'source')), safeGet(item, 'amountCents'), safeGet(item, 'appliedCents'), safeGet(item, 'remainingCents'), bills].map(csvCell).join(','));
    }
  }
  return lines.join('\n');
}

export function creditFilename() {
  return 'customer-credit-balance.csv';
}
