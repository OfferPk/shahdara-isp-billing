// Customer gate and access instruction note (Plan 367): one short
// access instruction per customer, shown at the top of the profile and
// beside the customer on the visit list, in plain words — how to reach
// the customer at the door, for example "call first" or "ask at the
// neighbour's shop". It is an instruction note only: it is not the
// access difficulty record (Plan 245), which logs difficulties per
// premises with a type and dated updates, and it is not the safety note
// (Plan 153), which warns about hazards at a location. It appears on
// the profile and on visit lists for that customer; a customer without
// one shows nothing extra. The note never changes any visit, ticket,
// bill, or payment record by itself, and it is never sent anywhere.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const GATE_ACCESS_INSTRUCTION_STORE_KEY = 'shahdara_gai_notes_v1';
export const GATE_ACCESS_INSTRUCTION_TEXT_MAX_LENGTH = 200;
export const GATE_ACCESS_INSTRUCTION_BY_MAX_LENGTH = 60;

const GATE_ACCESS_INSTRUCTION_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const GATE_ACCESS_INSTRUCTION_PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'none', 'null', 'undefined', 'not set', 'not-set', 'unknown', '.', 'not recorded', 'not recorded yet', 'not yet recorded', 'to be confirmed', 'yet to be confirmed', 'pending verification', 'awaiting confirmation', 'not available', 'not applicable', 'not provided', 'not entered', 'not known', 'not given', 'no data', 'no record', 'tbc', 'tbd', 'pending']);

function cleanGateAccessInstructionText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF\u034F\uFE0F\u061D\u180E\u2065]/g, '')
    .replace(/\u200B/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanGateAccessInstructionId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return cleanGateAccessInstructionText(value).replace(/\s+/g, '');
}

function cleanGateAccessInstructionKey(value) {
  const key = foldGateAccessInstructionDigits(cleanGateAccessInstructionId(value)).toLowerCase()
    .replace(/^#+/, '').replace(/,/g, '').replace(/\.0+$/, '');
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}

function isGateAccessInstructionPlaceholder(value) {
  if (typeof value === 'number') return false;
  return GATE_ACCESS_INSTRUCTION_PLACEHOLDERS.has(gateAccessInstructionPlaceholderKey(value));
}
function gateAccessInstructionPlaceholderKey(value) {
  return cleanGateAccessInstructionText(value).replace(/[\u0640\u00AD\u200C\u200D]/g, '').toLowerCase()
    .replace(/^[\s\[\](){}<>*_\-.!?:;'"‘’“”]+/, '').replace(/[\s\[\](){}<>*_\-.!?:;'"‘’“”]+$/, '').trim();
}
function gateAccessInstructionUnwrapText(value) {
  let out = value;
  for (let i = 0; i < 2; i++) {
    const match = /^\[(.+)\]$|^\((.+)\)$/.exec(out);
    if (!match) break;
    out = (match[1] ?? match[2]).trim();
  }
  return out;
}
function gateAccessInstructionNameKey(value) {
  return gateAccessInstructionUnwrapText(cleanGateAccessInstructionText(value)).normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u200C\u200D]/g, '').toLowerCase().replace(/^[\s\[\](){}<>*_\-.!?:;]+/, '')
    .replace(/[\s\[\](){}<>*_\-.!?:;]+$/, '').replace(/\s+/g, ' ').trim();
}
function gateAccessInstructionCanonicalDate(value) {
  let text = foldGateAccessInstructionDigits(cleanGateAccessInstructionText(value));
  text = gateAccessInstructionUnwrapText(text).replace(/[\u2212\u2010-\u2015]/g, '-').replace(/\s*-\s*/g, '-');
  text = text.replace(/T.*$/, '').replace(/\s+\d{2}:\d{2}(:\d{2})?$/, '');
  return text;
}
function gateAccessInstructionIsGone(raw) {
  try {
    for (const key of ['isDeleted', 'deleted', 'isArchived', 'archived', 'is_deleted', 'is_archived']) {
      const flag = raw[key];
      if (flag === true || flag === 1 || (typeof flag === 'string' && ['true', 'yes'].includes(gateAccessInstructionPlaceholderKey(flag)))) return true;
    }
    for (const key of ['deletedAt', 'archivedAt', 'deleted_at', 'archived_at']) {
      const when = raw[key];
      if (when && !isGateAccessInstructionPlaceholder(when)) return true;
    }
    for (const key of ['status', 'state', 'lifecycle']) {
      if (['deleted', 'archived', 'removed', 'gone', 'trashed'].includes(gateAccessInstructionPlaceholderKey(raw[key]))) return true;
    }
  } catch { return true; }
  return false;
}
function gateAccessInstructionPick(raw, ...keys) {
  for (const key of keys) if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') return raw[key];
  return undefined;
}
function gateAccessInstructionBadId(value) {
  const key = cleanGateAccessInstructionKey(value);
  return !key || key === '0' || /^-\d+$/.test(key) || isGateAccessInstructionPlaceholder(value);
}
function gateAccessInstructionFormulaLeading(value) { return /^[=+@]/.test(value); }


function foldGateAccessInstructionDigits(value) {
  const blocks = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xED0, 0x1040, 0x17E0, 0x1810, 0xFF10];
  return cleanGateAccessInstructionText(value).replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u0ED0-\u0ED9\u1040-\u1049\u17E0-\u17E9\u1810-\u1819\uFF10-\uFF19]/g,
    ch => String(ch.charCodeAt(0) - blocks.find(start => ch.charCodeAt(0) >= start && ch.charCodeAt(0) <= start + 9)));
}

function capGateAccessInstructionText(value, max) {
  return [...value].slice(0, max).join('');
}

function isGateAccessInstructionLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictGateAccessInstructionDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldGateAccessInstructionDigits(value));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = GATE_ACCESS_INSTRUCTION_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isGateAccessInstructionLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeGateAccessInstructionHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function normalizeGateAccessInstruction(raw) {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (gateAccessInstructionIsGone(raw)) return null;
  const id = cleanGateAccessInstructionId(raw.id);
  const customerRaw = gateAccessInstructionPick(raw, 'customerId', 'customer_id', 'customerID');
  const customerId = cleanGateAccessInstructionId(customerRaw);
  const instructionRaw = cleanGateAccessInstructionText(raw.instruction);
  const instruction = capGateAccessInstructionText(gateAccessInstructionUnwrapText(instructionRaw), GATE_ACCESS_INSTRUCTION_TEXT_MAX_LENGTH);
  const notedByRaw = cleanGateAccessInstructionText(gateAccessInstructionPick(raw, 'notedBy', 'noted_by'));
  const notedBy = isGateAccessInstructionPlaceholder(notedByRaw) ? '' : capGateAccessInstructionText(gateAccessInstructionUnwrapText(notedByRaw), GATE_ACCESS_INSTRUCTION_BY_MAX_LENGTH);
  const notedDateRaw = gateAccessInstructionPick(raw, 'notedDate', 'noted_date');
  const notedDate = isGateAccessInstructionPlaceholder(notedDateRaw) ? '' : gateAccessInstructionCanonicalDate(notedDateRaw);
  if (!id || !customerId) return null;
  if (gateAccessInstructionBadId(raw.id) || gateAccessInstructionBadId(customerRaw) || gateAccessInstructionBadId(customerId)) return null;
  if (!instruction || isGateAccessInstructionPlaceholder(instructionRaw) || gateAccessInstructionFormulaLeading(instruction)) return null;
  if (notedDate && !isStrictGateAccessInstructionDate(notedDate)) return null;
  return { id, customerId, instruction, notedBy, notedDate };
  } catch { return null; }
}

export function normalizeGateAccessInstructionList(list) {
  if (!Array.isArray(list)) list = (list && typeof list === 'object') ? [list] : [];
  const seenIds = new Set();
  const seenCustomers = new Set();
  const out = [];
  for (let index = 0; index < list.length; index++) {
    let raw;
    try { raw = list[index]; } catch { continue; }
    const note = normalizeGateAccessInstruction(raw);
    if (!note) continue;
    const idKey = cleanGateAccessInstructionKey(note.id);
    const customerKey = cleanGateAccessInstructionKey(note.customerId);
    if (seenIds.has(idKey)) continue;
    if (seenCustomers.has(customerKey)) continue;
    seenIds.add(idKey);
    seenCustomers.add(customerKey);
    out.push(note);
  }
  return out;
}

/** Read the instruction list from a storage-like object (or [] when unreadable). */
export function loadGateAccessInstructionList(storage) {
  try {
    const raw = storage?.getItem?.(GATE_ACCESS_INSTRUCTION_STORE_KEY);
    return normalizeGateAccessInstructionList(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

/**
 * Record (or replace) the access instruction for one customer. One
 * instruction per customer: recording a new instruction for a customer
 * who already has one replaces that instruction in place. Returns the
 * list unchanged when the instruction is invalid (no id, no customer,
 * or empty instruction).
 */
export function recordGateAccessInstruction(list, note) {
  const normalized = normalizeGateAccessInstructionList(list);
  const fresh = normalizeGateAccessInstruction(note);
  if (!fresh) return normalized;
  const freshIdKey = cleanGateAccessInstructionKey(fresh.id);
  if (normalized.some(existing => cleanGateAccessInstructionKey(existing.id) === freshIdKey
    && cleanGateAccessInstructionKey(existing.customerId) !== cleanGateAccessInstructionKey(fresh.customerId))) return normalized;
  const customerKey = cleanGateAccessInstructionKey(fresh.customerId);
  let replaced = false;
  const out = normalized.map(existing => {
    if (cleanGateAccessInstructionKey(existing.customerId) !== customerKey) return existing;
    replaced = true;
    return fresh;
  });
  return replaced ? out : [...normalized, fresh];
}

/** Remove the access instruction for one customer; nothing else changes. */
export function removeGateAccessInstruction(list, customerId) {
  const normalized = normalizeGateAccessInstructionList(list);
  const customerKey = cleanGateAccessInstructionKey(customerId);
  if (!customerKey) return normalized;
  return normalized.filter(note => cleanGateAccessInstructionKey(note.customerId) !== customerKey);
}

export function gateAccessInstructionForCustomer(list, customerId) {
  const key = cleanGateAccessInstructionKey(customerId);
  if (!key) return null;
  return normalizeGateAccessInstructionList(list).find(note => cleanGateAccessInstructionKey(note.customerId) === key) ?? null;
}

export function hasGateAccessInstruction(list, customerId) {
  return gateAccessInstructionForCustomer(list, customerId) !== null;
}

export function gateAccessInstructionSummaryText(list) {
  const count = normalizeGateAccessInstructionList(list).length;
  if (count === 0) return 'No gate access instruction noted.';
  if (count === 1) return '1 customer has a gate access instruction noted.';
  return `${count} customers have a gate access instruction noted.`;
}

export function gateAccessInstructionText(note) {
  const clean = normalizeGateAccessInstruction(note);
  return clean ? clean.instruction : '';
}

/** One line for a visit list beside the customer; empty when there is no instruction. */
export function gateAccessInstructionLineHtml(note) {
  const text = gateAccessInstructionText(note);
  if (!text) return '';
  return `<div class="gai-route-line">🚪 Access: ${escapeGateAccessInstructionHtml(text)}</div>`;
}

export function gateAccessInstructionSectionHtml(customer, list, labels = {}) {
  if (!customer || typeof customer !== 'object') return '';
  if (!labels || typeof labels !== 'object') labels = {};
  let customerKeyValue;
  try { customerKeyValue = gateAccessInstructionPick(customer, 'id', 'customerId', 'customer_id', 'customerID'); } catch { return ''; }
  const note = gateAccessInstructionForCustomer(list, customerKeyValue);
  const labelText = (read) => { try { return cleanGateAccessInstructionText(read()); } catch { return ''; } };
  const heading = labelText(() => labels.heading) || 'Gate and access';
  const placeholder = labelText(() => labels.placeholder) || 'e.g. Call first, ask at the neighbour’s shop';
  const notedByLabel = labelText(() => labels.notedBy) || 'Noted by';
  const dateLabel = labelText(() => labels.date) || 'Date';
  const saveLabel = labelText(() => labels.save) || 'Save';
  const removeLabel = labelText(() => labels.remove) || 'Remove';
  const noneText = labelText(() => labels.none) || 'No gate access instruction noted for this customer.';
  const addLabel = labelText(() => labels.add) || `Add ${heading}`;
  // Plan 601 — the explainer rides labels.explainer (t('prv_note_gate_explainer'));
  // the English paragraph below is the default when no labels are passed.
  const explainer = labelText(() => labels.explainer) || 'First visits succeed instead of ending at a locked gate, which saves a wasted trip across the mohallas. This note changes nothing by itself.';
  const explainerHtml = `<p>${escapeGateAccessInstructionHtml(explainer)}</p>`;
  const currentHtml = note
    ? `<p class="gai-current"><strong>${escapeGateAccessInstructionHtml(note.instruction)}</strong>${note.notedBy || note.notedDate ? `<span class="gai-meta"> — ${escapeGateAccessInstructionHtml([note.notedBy, note.notedDate].filter(Boolean).join(', '))}</span>` : ''}</p>`
    : `<p class="gai-none">${escapeGateAccessInstructionHtml(noneText)}</p>`;
  const formHtml = `<form class="gai-form" id="gaiForm"><label for="gaiInstruction">${escapeGateAccessInstructionHtml(heading)}<span class="required-star" aria-hidden="true">*</span> <input id="gaiInstruction" type="text" maxlength="200" placeholder="${escapeGateAccessInstructionHtml(placeholder)}" value="${note ? escapeGateAccessInstructionHtml(note.instruction) : ''}" required></label><label for="gaiBy">${escapeGateAccessInstructionHtml(notedByLabel)}<input id="gaiBy" type="text" maxlength="60" value="${note ? escapeGateAccessInstructionHtml(note.notedBy) : ''}"></label><label for="gaiDate">${escapeGateAccessInstructionHtml(dateLabel)}<input id="gaiDate" type="date" value="${note ? escapeGateAccessInstructionHtml(note.notedDate) : ''}"></label><button type="submit" class="primary-button" id="gaiSaveBtn">${escapeGateAccessInstructionHtml(saveLabel)}</button>${note ? `<button type="button" class="secondary-button" id="gaiRemoveBtn">${escapeGateAccessInstructionHtml(removeLabel)}</button>` : ''}</form>`;
  // Plan 596 — when there is no note, the explainer + form collapse
  // behind a closed <details class="profile-accordion"> (the in-app
  // accordion precedent); heading + none line stay visible, and the
  // summary carries the Add label. With a note the rendering is
  // byte-identical to the base (explainer + note line + form, no details).
  if (note) return `<section class="profile-custody-section profile-gate-access-instruction" aria-label="${escapeGateAccessInstructionHtml(heading)}"><h4>${escapeGateAccessInstructionHtml(heading)}</h4>${explainerHtml}${currentHtml}${formHtml}</section>`;
  return `<section class="profile-custody-section profile-gate-access-instruction" aria-label="${escapeGateAccessInstructionHtml(heading)}"><h4>${escapeGateAccessInstructionHtml(heading)}</h4>${currentHtml}<details class="profile-accordion"><summary>${escapeGateAccessInstructionHtml(addLabel)}</summary><div class="profile-accordion-body">${explainerHtml}${formHtml}</div></details></section>`;
}
