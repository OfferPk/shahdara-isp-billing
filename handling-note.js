// Customer handling note (Plan 361): one handling note per customer,
// shown at the top of the profile and again on the payment entry
// screen before saving, in plain words. It is a display note only:
// it blocks nothing, grants nothing, and never changes any bill,
// payment, or customer record by itself. Editing the note changes
// only that note; removing it removes only the note. A customer
// without one shows nothing extra.
//
// The note is not the pin-ordering record that only orders note
// references supplied by the caller, and it is not a general log:
// it belongs to one customer and is read before money moves.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const HANDLING_NOTE_STORE_KEY = 'shahdara_chn_notes_v1';
export const HANDLING_NOTE_TEXT_MAX_LENGTH = 300;
export const HANDLING_NOTE_BY_MAX_LENGTH = 60;

const HANDLING_NOTE_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const PLACEHOLDERS = new Set(['', 'n/a', 'na', '-', '--', 'not set', 'unknown', 'none', 'null', 'nil', 'tbd', '?', '.']);

function cleanHandlingNoteText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, ' ').replace(/[\u0000-\u0008\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

function cleanHandlingNoteKey(value) {
  return idHandlingNoteText(value).toLowerCase();
}

function isHandlingNotePlaceholder(clean) {
  const stripped = clean.toLowerCase().replace(/^[\s()[\]{}.,:;!?'"]+/, '').replace(/[\s()[\]{}.,:;!?'"]+$/, '');
  return PLACEHOLDERS.has(clean.toLowerCase()) || PLACEHOLDERS.has(stripped);
}

function isHandlingNoteDeletedFlag(raw) {
  const flag = (v) => v === true || v === 1 || (typeof v === 'string' && /^(yes|true|1|deleted|archived|removed)$/i.test(v.trim()));
  return flag(raw.deleted) || flag(raw.archived) || flag(raw.status);
}

function idHandlingNoteText(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  const clean = cleanHandlingNoteText(value);
  return isHandlingNotePlaceholder(clean) || /^-?0+$/.test(clean) || /^-\d+$/.test(clean) ? '' : clean;
}

function optHandlingNoteText(value) {
  const clean = cleanHandlingNoteText(value);
  return isHandlingNotePlaceholder(clean) ? '' : clean;
}

function foldHandlingNoteDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function capHandlingNoteText(value, max) {
  return [...value].slice(0, max).join('');
}

function isHandlingNoteLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictHandlingNoteDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  let limit = HANDLING_NOTE_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isHandlingNoteLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeHandlingNoteHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function normalizeHandlingNote(raw) {
  try { return normalizeHandlingNoteInner(raw); } catch { return null; }
}

function normalizeHandlingNoteInner(raw) {
  if (!raw || typeof raw !== 'object' || isHandlingNoteDeletedFlag(raw)) return null;
  const id = idHandlingNoteText(raw.id);
  const customerId = idHandlingNoteText(raw.customerId);
  const text = capHandlingNoteText(optHandlingNoteText(raw.text), HANDLING_NOTE_TEXT_MAX_LENGTH);
  const updatedBy = capHandlingNoteText(optHandlingNoteText(raw.updatedBy), HANDLING_NOTE_BY_MAX_LENGTH);
  const updatedDate = foldHandlingNoteDigits(optHandlingNoteText(raw.updatedDate)).replace(/^(\d{4})[/.](\d{2})[/.](\d{2})$/, '$1-$2-$3');
  if (!id || !customerId) return null;
  if (!text) return null;
  if (updatedDate && !isStrictHandlingNoteDate(updatedDate)) return null;
  return { id, customerId, text, updatedBy, updatedDate };
}

export function normalizeHandlingNoteList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (const raw of list) {
    const note = normalizeHandlingNote(raw);
    if (!note) continue;
    const idKey = cleanHandlingNoteKey(note.id);
    const customerKey = cleanHandlingNoteKey(note.customerId);
    if (seenIds.has(idKey)) continue;
    if (seenCustomers.has(customerKey)) continue;
    seenIds.add(idKey);
    seenCustomers.add(customerKey);
    out.push(note);
  }
  return out;
}

/**
 * Record (or replace) the handling note for one customer. One note per
 * customer: recording a new note for a customer who already has one
 * replaces that note in place. Returns the list unchanged when the
 * note is invalid (no id, no customer, or empty text).
 */
export function recordHandlingNote(list, note) {
  const normalized = normalizeHandlingNoteList(list);
  const fresh = normalizeHandlingNote(note);
  if (!fresh) return normalized;
  const customerKey = cleanHandlingNoteKey(fresh.customerId);
  const idClash = normalized.some(existing =>
    cleanHandlingNoteKey(existing.id) === cleanHandlingNoteKey(fresh.id) &&
    cleanHandlingNoteKey(existing.customerId) !== customerKey);
  if (idClash) return normalized;
  let replaced = false;
  const out = normalized.map(existing => {
    if (cleanHandlingNoteKey(existing.customerId) !== customerKey) return existing;
    replaced = true;
    return fresh;
  });
  return replaced ? out : [...normalized, fresh];
}

/** Remove the handling note for one customer; nothing else changes. */
export function removeHandlingNote(list, customerId) {
  const normalized = normalizeHandlingNoteList(list);
  const customerKey = cleanHandlingNoteKey(customerId);
  if (!customerKey) return normalized;
  return normalized.filter(note => cleanHandlingNoteKey(note.customerId) !== customerKey);
}

export function handlingNoteForCustomer(list, customerId) {
  const key = cleanHandlingNoteKey(customerId);
  if (!key) return null;
  return normalizeHandlingNoteList(list).find(note => cleanHandlingNoteKey(note.customerId) === key) ?? null;
}

export function hasHandlingNote(list, customerId) {
  return handlingNoteForCustomer(list, customerId) !== null;
}

export function handlingNoteSummaryText(list) {
  const count = normalizeHandlingNoteList(list).length;
  if (count === 0) return 'No handling note recorded.';
  if (count === 1) return '1 customer has a handling note.';
  return `${count} customers have a handling note.`;
}

export function handlingNoteSectionHtml(customer, list, labels = {}) {
  if (!customer || typeof customer !== 'object') return '';
  if (!labels || typeof labels !== 'object') labels = {};
  const note = handlingNoteForCustomer(list, customer.id);
  const heading = optHandlingNoteText(labels.heading) || 'Handling note';
  const placeholder = optHandlingNoteText(labels.placeholder) || 'e.g. Collect only from the father';
  const notedByLabel = optHandlingNoteText(labels.notedBy) || 'Noted by';
  const dateLabel = optHandlingNoteText(labels.date) || 'Date';
  const saveLabel = optHandlingNoteText(labels.save) || 'Save';
  const removeLabel = optHandlingNoteText(labels.remove) || 'Remove';
  const noneText = optHandlingNoteText(labels.none) || 'No handling note for this customer.';
  const addLabel = optHandlingNoteText(labels.add) || `Add ${heading}`;
  // Plan 601 — the explainer rides labels.explainer (t('prv_note_handling_explainer'));
  // the English paragraph below is the default when no labels are passed.
  const explainer = optHandlingNoteText(labels.explainer) || 'The one instruction that matters for this household is read before the money moves, not discovered after a mistake at the counter. This note blocks nothing and grants nothing; editing it changes only this note.';
  const explainerHtml = `<p>${escapeHandlingNoteHtml(explainer)}</p>`;
  const currentHtml = note
    ? `<p class="chn-current"><strong>${escapeHandlingNoteHtml(note.text)}</strong>${note.updatedBy || note.updatedDate ? `<span class="chn-meta"> — ${escapeHandlingNoteHtml([note.updatedBy, note.updatedDate].filter(Boolean).join(', '))}</span>` : ''}</p>`
    : `<p class="chn-none">${escapeHandlingNoteHtml(noneText)}</p>`;
  const formHtml = `<form class="chn-form" id="chnForm"><label for="chnText">${escapeHandlingNoteHtml(heading)}<span class="required-star" aria-hidden="true">*</span> <textarea id="chnText" maxlength="300" placeholder="${escapeHandlingNoteHtml(placeholder)}" required>${note ? escapeHandlingNoteHtml(note.text) : ''}</textarea></label><label for="chnBy">${escapeHandlingNoteHtml(notedByLabel)}<input id="chnBy" type="text" maxlength="60" value="${note ? escapeHandlingNoteHtml(note.updatedBy) : ''}"></label><label for="chnDate">${escapeHandlingNoteHtml(dateLabel)}<input id="chnDate" type="date" value="${note ? escapeHandlingNoteHtml(note.updatedDate) : ''}"></label><button type="submit" class="primary-button" id="chnSaveBtn">${escapeHandlingNoteHtml(saveLabel)}</button>${note ? `<button type="button" class="secondary-button" id="chnRemoveBtn">${escapeHandlingNoteHtml(removeLabel)}</button>` : ''}</form>`;
  // Plan 596 — when there is no note, the explainer + form collapse
  // behind a closed <details class="profile-accordion"> (the in-app
  // accordion precedent); heading + none line stay visible, and the
  // summary carries the Add label. With a note the rendering is
  // byte-identical to the base (explainer + note line + form, no details).
  if (note) return `<section class="profile-custody-section profile-handling-note" aria-label="${escapeHandlingNoteHtml(heading)}"><h4>${escapeHandlingNoteHtml(heading)}</h4>${explainerHtml}${currentHtml}${formHtml}</section>`;
  return `<section class="profile-custody-section profile-handling-note" aria-label="${escapeHandlingNoteHtml(heading)}"><h4>${escapeHandlingNoteHtml(heading)}</h4>${currentHtml}<details class="profile-accordion"><summary>${escapeHandlingNoteHtml(addLabel)}</summary><div class="profile-accordion-body">${explainerHtml}${formHtml}</div></details></section>`;
}

/**
 * The payment-entry alert: the same note, shown on the payment entry
 * screen before saving. Empty when the customer has no note, so a
 * customer without one shows nothing extra.
 */
export function handlingNoteAlertHtml(text, heading = 'Handling note') {
  const clean = optHandlingNoteText(text);
  if (!clean) return '';
  const safeHeading = optHandlingNoteText(heading) || 'Handling note';
  return `<div class="chn-alert" role="alert"><strong>⚠️ ${escapeHandlingNoteHtml(safeHeading)}</strong><p>${escapeHandlingNoteHtml(clean)}</p></div>`;
}
