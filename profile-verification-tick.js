// Customer profile verification tick (Plan 372): one verification
// tick per profile, recorded by the operator — verified by whom, on
// what date, and which of the four fields were checked that day
// (name, number, mohalla, and package, as shown that day). The tick
// verifies the record only: it changes no bill, payment, or customer
// field by itself, and it is never sent anywhere. A profile never
// verified shows "not checked yet" (Plan 514: one wording pair —
// "Checked on …" / "Not checked yet" — shared with the freshness
// stamp, so both signals answer "is this record current?" in the
// same words). Other verification records in the app cover backups,
// exports, receipts, and restores — none of them is a per-profile
// tick, so only the missing piece is added here.
//
// Plan 514: the section also takes an optional `formatDate`
// function (a date string in, display text out — the app passes its
// humanDate) so the tick and the stamp share one date format; the
// date input itself keeps the raw ISO value. A null or empty
// `labels.heading` means the caller renders the one group heading
// itself: the section then carries no <h4> of its own.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const PROFILE_VERIFICATION_TICK_STORE_KEY = 'shahdara_pvt_ticks_v1';
export const PROFILE_VERIFICATION_TICK_BY_MAX_LENGTH = 60;
export const PROFILE_VERIFICATION_TICK_FIELDS = ['name', 'number', 'mohalla', 'package'];

const PROFILE_VERIFICATION_TICK_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function foldFullwidthText(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function placeholderKeyText(value) {
  return foldFullwidthText(value).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
}
const PLACEHOLDER_KEYS = new Set(['na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'nil', 'notset', 'notrecorded', 'نامعلوم']);
function safeGet(raw, key) {
  try { return raw?.[key]; } catch { return undefined; }
}
function isCompoundPlaceholderText(cleaned) {
  const parts = cleaned.split(/\s*[-–—|,:;]\s*|\s+\/\s+/).map(part => placeholderKeyText(part)).filter(Boolean);
  return parts.length > 1 && parts.every(part => PLACEHOLDER_KEYS.has(part));
}

function cleanProfileVerificationTickText(value) {
  if (typeof value !== 'string') return '';
  // Bidi overrides, zero-width marks and control characters never
  // belong in a tick label; the Urdu ZWNJ joiner is kept.
  const cleaned = value
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF\u0640\u00AD\u061C]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const pkey = placeholderKeyText(cleaned);
  return (PLACEHOLDER_KEYS.has(pkey) || isCompoundPlaceholderText(cleaned) || (!pkey && !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(cleaned))) ? '' : cleaned;
}

function foldProfileVerificationTickDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, ch => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

/** An id as stored text: a finite numeric id is the same customer as
 * its string form; invisible marks never split one id into two. */
function cleanProfileVerificationTickId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const cleaned = foldProfileVerificationTickDigits(value.normalize('NFKC'))
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFE00-\uFE0F\uFEFF\u0640\u00AD\u061C]/g, '')
    .trim();
  if (!cleaned || /^0+$/.test(cleaned)) return '';
  const pkey = placeholderKeyText(cleaned);
  return (PLACEHOLDER_KEYS.has(pkey) || isCompoundPlaceholderText(cleaned) || (!pkey && !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(cleaned))) ? '' : cleaned;
}

function cleanProfileVerificationTickKey(value) {
  // Lookup key only: separators and leading zeros in a digit run do
  // not split one customer/tick into two; the stored id is unchanged.
  return cleanProfileVerificationTickId(value).toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

/** A stored date with hand-typed Urdu/fullwidth digits folds to the
 * plain ISO day; anything else strict-invalid reads as no date. */
function cleanProfileVerificationTickDate(value) {
  if (typeof value !== 'string') return '';
  const folded = foldProfileVerificationTickDigits(value.normalize('NFKC'))
    .replace(/[\u200B\u2060\uFE00-\uFE0F\uFEFF\u0640\u00AD\u061C]/g, '').trim();
  if (isStrictProfileVerificationTickDate(folded)) return folded;
  // Hand-typed dot/slash day, optionally with a real clock and a
  // possible timezone offset, reads as the same ISO day.
  const dotted = /^(\d{4})[./](\d{1,2})[./](\d{1,2})$/.exec(folded);
  if (dotted) {
    const iso = `${dotted[1]}-${dotted[2].padStart(2, '0')}-${dotted[3].padStart(2, '0')}`;
    return isStrictProfileVerificationTickDate(iso) ? iso : '';
  }
  const stamp = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(folded);
  if (stamp) {
    const iso = `${stamp[1]}-${stamp[2]}-${stamp[3]}`;
    if (!isStrictProfileVerificationTickDate(iso)) return '';
    if (Number(stamp[4]) > 23 || Number(stamp[5]) > 59 || Number(stamp[6] ?? 0) > 59) return '';
    const offset = stamp[7];
    if (offset && offset.toUpperCase() !== 'Z') {
      const digits = offset.replace(':', '');
      if (Number(digits.slice(1, 3)) > 14 || Number(digits.slice(3, 5)) > 59) return '';
    }
    return iso;
  }
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const named = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})$/.exec(folded)
    || (() => { const m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(folded); return m ? [m[0], m[2], m[1], m[3]] : null; })();
  if (named) {
    const month = months[named[2].slice(0, 3).toLowerCase()];
    if (!month) return '';
    const iso = `${named[3]}-${String(month).padStart(2, '0')}-${named[1].padStart(2, '0')}`;
    return isStrictProfileVerificationTickDate(iso) ? iso : '';
  }
  return '';
}

/** The shared formatter is caller code: a throw, a blank or a
 * non-string result falls back to the plain ISO date. */
function formatProfileVerificationTickDate(formatDate, date) {
  if (typeof formatDate !== 'function') return date;
  try {
    const shown = cleanProfileVerificationTickText(formatDate(date));
    return shown || date;
  } catch {
    return date;
  }
}

function isProfileVerificationTickLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictProfileVerificationTickDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12) return false;
  let limit = PROFILE_VERIFICATION_TICK_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isProfileVerificationTickLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeProfileVerificationTickHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** Clean a fields-checked list to the known fields, in fixed order, deduped. */
export function cleanProfileVerificationTickFields(value) {
  if (!Array.isArray(value)) return [];
  const wanted = new Set(value.map(item => cleanProfileVerificationTickKey(item)));
  return PROFILE_VERIFICATION_TICK_FIELDS.filter(field => wanted.has(field));
}

const GONE_TICK_KEYS = new Set(['void', 'voided', 'deleted', 'delete', 'refunded', 'refund', 'cancelled', 'canceled', 'removed']);
function isGoneProfileVerificationTick(raw) {
  for (const field of ['status', 'state']) {
    const value = safeGet(raw, field);
    if (typeof value === 'string' && GONE_TICK_KEYS.has(placeholderKeyText(cleanProfileVerificationTickText(value)))) return true;
  }
  return ['voided', 'deleted', 'refunded', 'cancelled', 'removed'].some(field => safeGet(raw, field) === true);
}

export function normalizeProfileVerificationTick(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (isGoneProfileVerificationTick(raw)) return null;
  const id = cleanProfileVerificationTickId(safeGet(raw, 'id'));
  const customerId = cleanProfileVerificationTickId(safeGet(raw, 'customerId'));
  // Cap by whole characters so the limit never splits a surrogate
  // pair; an invisible-only verifier cleans to blank and is refused.
  const verifiedBy = [...cleanProfileVerificationTickText(safeGet(raw, 'verifiedBy'))]
    .slice(0, PROFILE_VERIFICATION_TICK_BY_MAX_LENGTH).join('');
  const verifiedDate = cleanProfileVerificationTickDate(safeGet(raw, 'verifiedDate'));
  const fieldsChecked = cleanProfileVerificationTickFields(safeGet(raw, 'fieldsChecked'));
  if (!id || !customerId) return null;
  if (!verifiedBy) return null;
  if (!verifiedDate) return null;
  if (fieldsChecked.length === 0) return null;
  return { id, customerId, verifiedBy, verifiedDate, fieldsChecked };
}

export function normalizeProfileVerificationTickList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (const raw of list) {
    const tick = normalizeProfileVerificationTick(raw);
    if (!tick) continue;
    const idKey = cleanProfileVerificationTickKey(tick.id);
    const customerKey = cleanProfileVerificationTickKey(tick.customerId);
    if (seenIds.has(idKey)) continue;
    if (seenCustomers.has(customerKey)) continue;
    seenIds.add(idKey);
    seenCustomers.add(customerKey);
    out.push(tick);
  }
  return out;
}

/**
 * Record (or replace) the verification tick for one profile. One tick
 * per profile: recording a new tick for a profile that already has one
 * replaces that tick in place. Returns the list unchanged when the
 * tick is invalid (no id, no customer, no verifier, no strict date,
 * or no field checked).
 */
export function recordProfileVerificationTick(list, tick) {
  const normalized = normalizeProfileVerificationTickList(list);
  const fresh = normalizeProfileVerificationTick(tick);
  if (!fresh) return normalized;
  const customerKey = cleanProfileVerificationTickKey(fresh.customerId);
  const idKey = cleanProfileVerificationTickKey(fresh.id);
  // One tick id belongs to one profile: a fresh tick reusing another
  // customer's id would be dropped as a duplicate on the next read,
  // so the list stays unchanged instead of silently losing a tick.
  if (normalized.some(existing => cleanProfileVerificationTickKey(existing.id) === idKey
    && cleanProfileVerificationTickKey(existing.customerId) !== customerKey)) return normalized;
  let replaced = false;
  const out = normalized.map(existing => {
    if (cleanProfileVerificationTickKey(existing.customerId) !== customerKey) return existing;
    replaced = true;
    return fresh;
  });
  return replaced ? out : [...normalized, fresh];
}

/** Remove the verification tick for one profile; nothing else changes. */
export function removeProfileVerificationTick(list, customerId) {
  const normalized = normalizeProfileVerificationTickList(list);
  const customerKey = cleanProfileVerificationTickKey(customerId);
  if (!customerKey) return normalized;
  return normalized.filter(tick => cleanProfileVerificationTickKey(tick.customerId) !== customerKey);
}

export function profileVerificationTickForCustomer(list, customerId) {
  const key = cleanProfileVerificationTickKey(customerId);
  if (!key) return null;
  return normalizeProfileVerificationTickList(list).find(tick => cleanProfileVerificationTickKey(tick.customerId) === key) ?? null;
}

export function hasProfileVerificationTick(list, customerId) {
  return profileVerificationTickForCustomer(list, customerId) !== null;
}

export function profileVerificationTickSummaryText(list) {
  const count = normalizeProfileVerificationTickList(list).length;
  if (count === 0) return 'No profile verified yet.';
  if (count === 1) return '1 profile verified.';
  return `${count} profiles verified.`;
}

function profileVerificationTickFieldLabel(field, labels) {
  const defaults = { name: 'Name', number: 'Number', mohalla: 'Mohalla', package: 'Package' };
  const fields = labels && typeof labels === 'object' ? safeGet(labels, 'fields') : null;
  const supplied = fields && typeof fields === 'object' ? fields : {};
  return cleanProfileVerificationTickText(safeGet(supplied, field)) || defaults[field];
}

export function profileVerificationTickSectionHtml(customer, list, labels = {}, formatDate) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return '';
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) labels = {};
  const tick = profileVerificationTickForCustomer(list, safeGet(customer, 'id'));
  // Plan 514: a null or empty heading means the caller renders the
  // one group heading itself — the tick then carries no <h4> of its
  // own. The section keeps its class and its aria-label, which falls
  // back to the default heading.
  const heading = (safeGet(labels, 'heading') === null || safeGet(labels, 'heading') === '') ? '' : (cleanProfileVerificationTickText(safeGet(labels, 'heading')) || 'Profile verification');
  const ariaLabel = heading || 'Profile verification';
  const intro = cleanProfileVerificationTickText(safeGet(labels, 'intro')) || 'A quick yearly check keeps every profile trustworthy. This tick verifies the record only — it changes no field.';
  const verifiedByLabel = cleanProfileVerificationTickText(safeGet(labels, 'verifiedBy')) || 'Verified by';
  const dateLabel = cleanProfileVerificationTickText(safeGet(labels, 'date')) || 'Date';
  const fieldsLabel = cleanProfileVerificationTickText(safeGet(labels, 'fieldsHeading')) || 'Fields checked';
  const saveLabel = cleanProfileVerificationTickText(safeGet(labels, 'save')) || 'Save';
  const removeLabel = cleanProfileVerificationTickText(safeGet(labels, 'remove')) || 'Remove';
  const noneText = cleanProfileVerificationTickText(safeGet(labels, 'none')) || 'Not checked yet.';
  const fieldNames = PROFILE_VERIFICATION_TICK_FIELDS.map(field => profileVerificationTickFieldLabel(field, labels));
  // Plan 514: the display line uses the shared date formatter; the
  // date input below keeps the raw ISO value it needs.
  const displayDate = tick ? formatProfileVerificationTickDate(formatDate, tick.verifiedDate) : '';
  const currentHtml = tick
    ? `<p class="pvt-current"><strong>✓ ${escapeProfileVerificationTickHtml(tick.verifiedBy)}</strong><span class="pvt-meta"> — ${escapeProfileVerificationTickHtml(displayDate)} · ${tick.fieldsChecked.map(field => escapeProfileVerificationTickHtml(profileVerificationTickFieldLabel(field, labels))).join(', ')}</span></p>`
    : `<p class="pvt-none">${escapeProfileVerificationTickHtml(noneText)}</p>`;
  const checksHtml = PROFILE_VERIFICATION_TICK_FIELDS.map((field, index) => `<label class="pvt-field"><input type="checkbox" name="pvtField" value="${field}"${tick && tick.fieldsChecked.includes(field) ? ' checked' : ''}> ${escapeProfileVerificationTickHtml(fieldNames[index])}</label>`).join('');
  const formHtml = `<form class="pvt-form" id="pvtForm"><label for="pvtBy">${escapeProfileVerificationTickHtml(verifiedByLabel)}<span class="required-star" aria-hidden="true">*</span> <input id="pvtBy" type="text" maxlength="60" value="${tick ? escapeProfileVerificationTickHtml(tick.verifiedBy) : ''}" required></label><label for="pvtDate">${escapeProfileVerificationTickHtml(dateLabel)}<span class="required-star" aria-hidden="true">*</span> <input id="pvtDate" type="date" value="${tick ? escapeProfileVerificationTickHtml(tick.verifiedDate) : ''}" required></label><fieldset class="pvt-fields"><legend>${escapeProfileVerificationTickHtml(fieldsLabel)}</legend>${checksHtml}</fieldset><button type="submit" class="primary-button" id="pvtSaveBtn">${escapeProfileVerificationTickHtml(saveLabel)}</button>${tick ? `<button type="button" class="secondary-button" id="pvtRemoveBtn">${escapeProfileVerificationTickHtml(removeLabel)}</button>` : ''}</form>`;
  return `<section class="profile-custody-section profile-verification-tick" aria-label="${escapeProfileVerificationTickHtml(ariaLabel)}">${heading ? `<h4>${escapeProfileVerificationTickHtml(heading)}</h4>` : ''}<p>${escapeProfileVerificationTickHtml(intro)}</p>${currentHtml}${formHtml}</section>`;
}
