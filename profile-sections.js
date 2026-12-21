/*
 * profile-sections.js — the Customer Profile's 7 expandable sections
 * (polish #28 Phase A).
 *
 * The Info tab renders as 7 native <details> sections (Customer
 * Information, Service & Package, Financial Details, Connection &
 * Installation, Network Configuration, Hardware & Equipment, History &
 * Activity) instead of one flat list. This module is the structure's
 * only logic: the section keys + default open state, the per-customer
 * open/closed store (UI state only — it never touches a customer, bill
 * or payment record), and the <details> shell builder.
 *
 * The caller passes the record store in, so this module reads no store,
 * clock, page or network itself. A missing key, unreadable text or a
 * wrong shape all read as "no saved state", never as a guessed open
 * state. The render replaces innerHTML on every profile render, so the
 * choice must live in the store to survive a re-render or a reload.
 */

export const PROFILE_SECTION_OPEN_KEY = 'shahdara_profile_section_open_v1';

export const PROFILE_SECTION_KEYS = Object.freeze([
  'customer',
  'service',
  'financial',
  'connection',
  'network',
  'hardware',
  'history',
]);

// Polish #28 Phase A default (Req 1, open question Q1): the operator
// opens a profile to check who the customer is, what service they have
// and what money is involved — S1/S2/S3 open, the other four on demand.
export const PROFILE_SECTION_DEFAULT_OPEN = Object.freeze({
  customer: true,
  service: true,
  financial: true,
  connection: false,
  network: false,
  hardware: false,
  history: false,
});

function escapeProfileSectionHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
const SECTION_UNSAFE_ID_RE = /^(?:__proto__|constructor|prototype)$/;

function cleanSectionText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, ' ')
    .replace(/[\u200B-\u200D\u2060\uFE00-\uFE0F\uFEFF\u00AD\u0640]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const pkey = placeholderKeyText(cleaned);
  return (PLACEHOLDER_KEYS.has(pkey) || isCompoundPlaceholderText(cleaned) || (!pkey && !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(cleaned))) ? '' : cleaned;
}
function foldSectionDigits(value) {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xFF10);
  });
}

function canonicalSectionCustomerId(customerId) {
  const raw = typeof customerId === 'number' && Number.isSafeInteger(customerId)
    ? String(customerId)
    : cleanSectionText(customerId);
  // One customer, one store entry: fullwidth/Urdu digits fold,
  // separators and leading zeros in a digit run do not split the id.
  // This keys UI open-state only; the stored customer id never changes.
  const id = foldSectionDigits(foldFullwidthText(raw))
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
  return id && !/^0+$/.test(id) && !SECTION_UNSAFE_ID_RE.test(raw.trim().toLowerCase()) && !SECTION_UNSAFE_ID_RE.test(id) ? id : '';
}

function canonicalSectionKey(key) {
  if (typeof key !== 'string') return '';
  const folded = foldFullwidthText(key)
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u0640\u061C]/g, '')
    .trim().toLowerCase().replace(/[^a-z]/g, '');
  return PROFILE_SECTION_KEYS.includes(folded) ? folded : '';
}

function normalizeSectionOpenMap(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  const out = {};
  let rawIds = [];
  try { rawIds = Object.keys(map); } catch { return {}; }
  for (const rawId of rawIds) {
    const sections = safeGet(map, rawId);
    const customerId = canonicalSectionCustomerId(rawId);
    if (!customerId) continue;
    if (!sections || typeof sections !== 'object' || Array.isArray(sections)) continue;
    const kept = { ...(out[customerId] ?? {}) };
    let rawKeys = [];
    try { rawKeys = Object.keys(sections); } catch { rawKeys = []; }
    for (const rawKey of rawKeys) {
      const key = canonicalSectionKey(rawKey);
      if (!key) continue;
      const value = safeGet(sections, rawKey);
      if (typeof value === 'boolean') kept[key] = value;
    }
    out[customerId] = kept;
  }
  return out;
}

/**
 * Reads the saved per-customer open/closed map back, or {} when nothing
 * usable was saved — a missing key, unreadable text, or a wrong shape
 * all read as no saved state, never as a guessed open state.
 *
 * @param {Object|null} storage - The record store, or null when
 *   storage is unavailable
 * @returns {Object} { [customerId]: { [sectionKey]: boolean } }
 */
export function loadProfileSectionOpen(storage) {
  if (!storage) return {};
  let raw = null;
  try {
    raw = storage.getItem(PROFILE_SECTION_OPEN_KEY);
  } catch {
    return {};
  }
  if (typeof raw !== 'string' || raw.length === 0) return {};
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  return normalizeSectionOpenMap(parsed);
}

/**
 * Saves the per-customer open/closed map on this device.
 *
 * @param {Object|null} storage - The record store, or null when
 *   storage is unavailable
 * @param {Object} map - The map to save, as read by
 *   loadProfileSectionOpen
 * @returns {boolean} True when the map was saved
 */
export function saveProfileSectionOpen(storage, map) {
  if (!storage) return false;
  try {
    storage.setItem(PROFILE_SECTION_OPEN_KEY, JSON.stringify(normalizeSectionOpenMap(map)));
    return true;
  } catch {
    return false;
  }
}

/**
 * The open state of one section for one customer: the stored choice
 * when one exists, the Phase A default otherwise. An unknown section
 * key reads closed.
 */
export function profileSectionOpenFor(customerId, stored, rawKey) {
  const key = canonicalSectionKey(rawKey);
  if (!key) return false;
  const id = canonicalSectionCustomerId(customerId);
  const entry = id && stored && typeof stored === 'object' && !Array.isArray(stored)
    ? safeGet(stored, id)
    : null;
  const saved = entry && typeof entry === 'object' && !Array.isArray(entry) ? safeGet(entry, key) : undefined;
  if (typeof saved === 'boolean') return saved;
  return PROFILE_SECTION_DEFAULT_OPEN[key] ?? false;
}

/**
 * Returns a new map with one section's choice set for one customer.
 * Pure: the input map is never mutated, and unknown section keys are
 * ignored (they would be dropped on the next load anyway).
 */
export function withProfileSectionOpen(map, customerId, rawKey, isOpen) {
  const next = normalizeSectionOpenMap(map);
  const key = canonicalSectionKey(rawKey);
  const id = canonicalSectionCustomerId(customerId);
  if (!key || !id) return next;
  // Only a real true opens: a stored string 'false' must never read
  // as open through truthiness.
  next[id] = { ...(next[id] ?? {}), [key]: isOpen === true };
  return next;
}

/**
 * The <details> shell for one profile section. The heading and summary
 * are escaped; the body is the section's already-rendered markup and
 * passes through untouched.
 *
 * Polish #28 Phase C (Req 5) — an optional editLabel adds a small Edit
 * button to the summary (class-found wiring in app.js opens the same
 * edit form at this section's group). Omitting it renders exactly the
 * Phase A output, so sections without an edit control are byte-identical.
 *
 * Profile Polish C (15) — an optional summaryHtml renders caller-owned
 * HTML inside the summary span instead of the escaped summary (the
 * section-header status pill). It passes through unescaped exactly
 * like the body, so the caller owns its escaping; omitting it renders
 * exactly the Phase A output, so sections without a pill are
 * byte-identical.
 */
export function profileDetailSectionHtml(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return '';
  const heading = safeGet(input, 'heading');
  const summary = safeGet(input, 'summary');
  const summaryHtml = safeGet(input, 'summaryHtml');
  const body = safeGet(input, 'body');
  const open = safeGet(input, 'open');
  const editLabel = safeGet(input, 'editLabel');
  const key = canonicalSectionKey(safeGet(input, 'key'));
  if (!key) return '';
  const editText = cleanSectionText(editLabel);
  const edit = editText ? `<button type="button" class="profile-section-edit secondary-button" data-profile-section-edit="${escapeProfileSectionHtml(key)}">${escapeProfileSectionHtml(editText)}</button>` : '';
  const summaryInner = (typeof summaryHtml === 'string' && summaryHtml.trim().length > 0
    && cleanSectionText(summaryHtml) !== '')
    ? summaryHtml
    : escapeProfileSectionHtml(cleanSectionText(summary));
  return `<details class="profile-detail-section" data-profile-section="${escapeProfileSectionHtml(key)}"${open === true ? ' open' : ''}><summary><h3>${escapeProfileSectionHtml(cleanSectionText(heading))}</h3><span class="profile-section-summary">${summaryInner}</span>${edit}</summary><div class="profile-section-body">${typeof body === 'string' ? body : ''}</div></details>`;
}
