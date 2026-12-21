/**
 * optical-anomaly-detector.js — SISP-132: Splitter-Wide vs. Single-Port
 * Optical Loss (dBm) Classifier.
 *
 * Problem: a weak RX reading (< -26.0 dBm) on one customer can mean two
 * very different faults — a damaged drop fibre/connector for that one
 * house, or a feeder-side problem (upstream core / coupler) degrading
 * EVERY port on the splitter box. Sending the lineman out with the
 * wrong assumption wastes the visit. This module compares a customer's
 * recorded lastRxDbm against the sibling ports on the same
 * splitterBoxId and classifies the fault before anyone leaves.
 *
 * Facts are REUSED, never re-derived: the optical fields and the weak
 * line come from splitter-map.js (SISP-24) — normalizeOpticalFields,
 * rxSignalStatus and WEAK_RX_DBM_THRESHOLD (-26.0 dBm, weak = strictly
 * below). This module owns no storage and invents no plant model: the
 * sibling set is the active (non-archived) customers sharing the box.
 *
 * Classification rule (for a customer whose own reading is weak):
 *   - degradedCount = active customers on the same box whose recorded
 *     reading is weak (including this customer).
 *   - degradedCount >= 2  -> 'splitter-wide' (Splitter-Wide Feeder
 *     Fault — check the upstream core / coupler first).
 *   - degradedCount == 1  -> 'isolated' (Isolated Drop Fault — only
 *     this port is weak; the fault is in this drop/connector).
 * A customer with no reading, a healthy reading, no splitter box, or an
 * archived record is NEVER classified (null). A box whose only active
 * port has a weak reading can only classify 'isolated' — there is no
 * sibling evidence for anything wider.
 *
 * Everything here is a pure derivation from recorded readings:
 * rendering a classification mutates no state and never edits a
 * lastRxDbm or any other plant record.
 *
 * Surfaces (wired in app.js / splitter-map.js / complaint-tickets.js):
 * the customer profile optical section, the splitter port map modal
 * (per weak-signal card + per selected box, via host callbacks), and
 * the field-ticket card for 'Slow Speed / High Attenuation' tickets
 * (via a host callback). On tickets the classification is derived LIVE
 * at view time — never stamped onto the ticket at creation — so it can
 * never go stale as readings are updated.
 */

import { WEAK_RX_DBM_THRESHOLD, normalizeOpticalFields, rxSignalStatus } from './splitter-map.js';
import { t } from './nav-language.js';

/** The house weak-signal line (SISP-24): weak = strictly below this. */
export const OPTICAL_DEGRADED_THRESHOLD_DBM = WEAK_RX_DBM_THRESHOLD;

export const ISOLATED_DROP_FAULT = 'isolated';
export const SPLITTER_WIDE_FAULT = 'splitter-wide';

// Fullwidth phone-keyboard shapes and tatweel read as plain ASCII;
// the recorded shape itself is never rewritten, only matching folds.
function foldFullwidth(value) {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}

function cleanText(value) {
  return typeof value === 'string' ? foldFullwidth(value).trim() : '';
}

// A throwing getter drops only its own field, never the whole box.
const UNREADABLE = Symbol('unreadable');
function safeField(obj, key) {
  try { return obj?.[key]; } catch { return UNREADABLE; }
}

const PLACEHOLDER_TEXT = new Set(['n/a', 'na', 'not set', 'not-set', 'none', 'null', '-', '--', 'unknown']);
const PLACEHOLDER_TOKENS = new Set(['n', 'a', 'na', 'not', 'set', 'none', 'null', 'unknown', 'nil', 'missing', 'yet', 'recorded', 'available']);

// A compound placeholder ("Not Available") names nothing; a lone
// "a"/"n" or an Urdu name is real and stays.
function realText(value) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : cleanText(value);
  const lower = text.toLowerCase();
  if (!text || PLACEHOLDER_TEXT.has(lower)) return '';
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token))) return '';
  return text.slice(0, 100);
}

// One canonical key per box/customer for matching only; the first
// recorded shape is what stays shown.
function canonicalKey(value) {
  return realText(value).toLowerCase();
}

// A written count ("2", "2.", fullwidth digits) reads as a number;
// junk and grouped/exponent shapes never coerce.
function writtenCount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = cleanText(value)
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\.+$/, '');
  return /^\d+$/.test(text) ? Number.parseInt(text, 10) : null;
}

// Archived flag spellings from stored/imported rows: only an explicit
// true/'true'/1/'1' archives; 'false'/0 stay active sibling evidence.
function isArchivedFlag(value) {
  if (value === UNREADABLE) return true;
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1'].includes(cleanText(value).toLowerCase().replace(/\.+$/, '')));
}

function idKey(value) {
  if (typeof value === 'string' && cleanText(value)) return canonicalKey(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function boxKey(value) {
  return canonicalKey(value);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Active (non-archived) customers recorded on one splitter box, with
 * their normalized optical fields. Archived customers are excluded:
 * their stale readings are not sibling evidence.
 */
function boxMembersWithShape(customers, boxId) {
  const wantedBox = boxKey(boxId);
  if (!wantedBox) return { members: [], boxShape: '' };
  const members = [];
  const seen = new Set();
  let boxShape = '';
  const list = Array.isArray(customers) ? customers : [];
  for (let index = 0; index < list.length; index += 1) {
    let customer;
    try { customer = list[index]; } catch { continue; }
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (isArchivedFlag(safeField(customer, 'archived'))) continue;
    let optical;
    try { optical = normalizeOpticalFields(customer); } catch { continue; }
    if (!optical.splitterBoxId || boxKey(optical.splitterBoxId) !== wantedBox) continue;
    if (!boxShape) boxShape = realText(optical.splitterBoxId);
    // One house recorded twice is one sibling, never two weak ports.
    const rawId = safeField(customer, 'id');
    const key = idKey(rawId);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    members.push({
      customerId: key ? rawId : null,
      customerName: realText(safeField(customer, 'name')),
      splitterPort: optical.splitterPort,
      lastRxDbm: optical.lastRxDbm,
      signalStatus: rxSignalStatus(optical.lastRxDbm)
    });
  }
  return { members, boxShape };
}

export function activeBoxMembers(customers, boxId) {
  return boxMembersWithShape(customers, boxId).members;
}

function kindForDegradedCount(degradedCount) {
  if (degradedCount >= 2) return SPLITTER_WIDE_FAULT;
  if (degradedCount === 1) return ISOLATED_DROP_FAULT;
  return null;
}

/**
 * Optical summary for ONE splitter box over its active members.
 * kind is null while no active port on the box is weak.
 */
export function classifySplitterBoxFault(customers, boxId) {
  const { members, boxShape } = boxMembersWithShape(customers, boxId);
  const cleanBoxId = boxShape || realText(boxId);
  // Degraded evidence counts physical ports: two records on the same
  // splitter port are one weak port, not a splitter-wide fault.
  const degradedMembers = [];
  const seenPorts = new Set();
  for (const member of members) {
    if (member.signalStatus !== 'weak') continue;
    const portKey = member.splitterPort !== null
      ? `port:${member.splitterPort}`
      : `id:${idKey(member.customerId) || degradedMembers.length}`;
    if (seenPorts.has(portKey)) continue;
    seenPorts.add(portKey);
    degradedMembers.push(member);
  }
  return {
    kind: kindForDegradedCount(degradedMembers.length),
    boxId: cleanBoxId,
    memberCount: members.length,
    readingsCount: members.filter((m) => m.signalStatus !== 'unknown').length,
    degradedCount: degradedMembers.length,
    degradedMembers
  };
}

/**
 * Classify ONE customer's weak reading against their box siblings.
 * Returns null when the customer is unknown, archived, has no splitter
 * box, or their own recorded reading is not weak (healthy / missing).
 */
export function classifyCustomerOpticalFault(customers, customerId) {
  const list = Array.isArray(customers) ? customers : [];
  const wanted = idKey(customerId);
  if (!wanted) return null;
  let customer = null;
  for (let index = 0; index < list.length; index += 1) {
    let candidate;
    try { candidate = list[index]; } catch { continue; }
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
    if (isArchivedFlag(safeField(candidate, 'archived'))) continue;
    if (idKey(safeField(candidate, 'id')) === wanted) { customer = candidate; break; }
  }
  if (!customer) return null;
  let optical;
  try { optical = normalizeOpticalFields(customer); } catch { return null; }
  if (!optical.splitterBoxId) return null;
  if (rxSignalStatus(optical.lastRxDbm) !== 'weak') return null;
  const box = classifySplitterBoxFault(list, optical.splitterBoxId);
  return {
    kind: box.kind,
    boxId: optical.splitterBoxId,
    customerId: safeField(customer, 'id') === UNREADABLE ? null : (safeField(customer, 'id') ?? null),
    splitterPort: optical.splitterPort,
    lastRxDbm: optical.lastRxDbm,
    memberCount: box.memberCount,
    readingsCount: box.readingsCount,
    degradedCount: box.degradedCount,
    degradedPeers: box.degradedMembers.filter((m) => idKey(m.customerId) !== wanted)
  };
}

/** Short translated badge label for a classification ('' when null). */
// A classification label is bound to its degraded-port evidence: a
// forged kind with a contradicting count is re-derived, and a kind or
// count that cannot be read renders nothing at all.
// A written kind ("splitter/wide.", fullwidth) canonicalises only
// when it names exactly one kind; an ambiguous compound naming both
// is refused, and the degraded count always re-derives the kind, so
// a written kind never lifts bad evidence to the healthy side.
function canonicalKind(value) {
  const text = cleanText(value).toLowerCase().replace(/\.+$/, '');
  if (text === ISOLATED_DROP_FAULT) return ISOLATED_DROP_FAULT;
  if (text === SPLITTER_WIDE_FAULT) return SPLITTER_WIDE_FAULT;
  const tokens = text.split(/[^a-z]+/).filter(Boolean);
  const namesIsolated = tokens.includes('isolated');
  const namesWide = tokens.includes('splitter') && tokens.includes('wide');
  if (namesIsolated && namesWide) return null;
  if (namesIsolated && tokens.every((token) => ['isolated', 'drop', 'fault'].includes(token))) return ISOLATED_DROP_FAULT;
  if (namesWide && tokens.every((token) => ['splitter', 'wide', 'fault'].includes(token))) return SPLITTER_WIDE_FAULT;
  return null;
}

function evidenceKind(classification) {
  if (!classification || typeof classification !== 'object') return null;
  if (!canonicalKind(safeField(classification, 'kind'))) return null;
  const count = writtenCount(safeField(classification, 'degradedCount'));
  if (count === null || !Number.isInteger(count) || count < 1) return null;
  return kindForDegradedCount(count);
}

export function opticalFaultLabel(classification) {
  const kind = evidenceKind(classification);
  if (!kind) return '';
  return kind === SPLITTER_WIDE_FAULT
    ? t('optcls_wide_badge')
    : t('optcls_isolated_badge');
}

/** Translated guidance line for a classification ('' when null). */
export function opticalFaultHintText(classification) {
  const kind = evidenceKind(classification);
  if (!kind) return '';
  const count = writtenCount(safeField(classification, 'degradedCount'));
  const params = {
    box: realText(safeField(classification, 'boxId')),
    count: count === null ? 0 : Math.min(count, 100)
  };
  return kind === SPLITTER_WIDE_FAULT
    ? t('optcls_wide_hint', null, params)
    : t('optcls_isolated_hint', null, params);
}

/**
 * Badge HTML for a classification: amber for an isolated drop fault,
 * red for a splitter-wide feeder fault. Reuses the theme-aware
 * .safety-badge classes (light + dark variants ship in styles.css), so
 * no new CSS and no new colours. '' when there is no classification.
 */
export function opticalFaultBadgeHtml(classification) {
  const label = opticalFaultLabel(classification);
  if (!label) return '';
  const tone = evidenceKind(classification) === SPLITTER_WIDE_FAULT ? 'badge-danger' : 'badge-warning';
  return `<span class="safety-badge ${tone} optical-fault-badge">${escapeHtml(label)}</span>`;
}

/** Badge + guidance line together, for profile / ticket rows. */
export function opticalFaultLineHtml(classification) {
  const badge = opticalFaultBadgeHtml(classification);
  if (!badge) return '';
  const hint = opticalFaultHintText(classification);
  return hint ? `${badge} <span class="optical-fault-hint">${escapeHtml(hint)}</span>` : badge;
}
