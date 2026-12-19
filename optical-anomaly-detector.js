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

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Archived flag spellings from stored/imported rows: only an explicit
// true/'true'/1/'1' archives; 'false'/0 stay active sibling evidence.
function isArchivedFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1'].includes(value.trim().toLowerCase()));
}

function idKey(value) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function boxKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return cleanText(value);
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
export function activeBoxMembers(customers, boxId) {
  const cleanBoxId = boxKey(boxId);
  if (!cleanBoxId) return [];
  const members = [];
  const seen = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (isArchivedFlag(customer.archived)) continue;
    const optical = normalizeOpticalFields(customer);
    if (!optical.splitterBoxId || optical.splitterBoxId !== cleanBoxId) continue;
    // One house recorded twice is one sibling, never two weak ports.
    const key = idKey(customer.id);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    members.push({
      customerId: key ? customer.id : null,
      customerName: typeof customer.name === 'string' ? customer.name : '',
      splitterPort: optical.splitterPort,
      lastRxDbm: optical.lastRxDbm,
      signalStatus: rxSignalStatus(optical.lastRxDbm)
    });
  }
  return members;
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
  const cleanBoxId = boxKey(boxId);
  const members = activeBoxMembers(customers, cleanBoxId);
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
  const customer = list.find((c) => c && typeof c === 'object' && !Array.isArray(c)
    && !isArchivedFlag(c.archived) && idKey(c.id) === wanted);
  if (!customer) return null;
  const optical = normalizeOpticalFields(customer);
  if (!optical.splitterBoxId) return null;
  if (rxSignalStatus(optical.lastRxDbm) !== 'weak') return null;
  const box = classifySplitterBoxFault(list, optical.splitterBoxId);
  return {
    kind: box.kind,
    boxId: optical.splitterBoxId,
    customerId: customer.id ?? null,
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
function evidenceKind(classification) {
  if (!classification || typeof classification !== 'object') return null;
  if (classification.kind !== ISOLATED_DROP_FAULT
    && classification.kind !== SPLITTER_WIDE_FAULT) return null;
  const count = classification.degradedCount;
  if (!Number.isInteger(count) || count < 1) return null;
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
  const params = { box: boxKey(classification.boxId), count: classification.degradedCount };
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
