/**
 * olt-pon-capacity.js — SISP-103: OLT PON Port (PON-1..PON-8) Capacity &
 * Split Ratio Saturation Alert.
 *
 * Problem: a GPON port feeds at most 64 ONUs (1:64 split). As a street
 * fills up, the owner needs to see — per OLT PON port — how many active
 * ONUs are on it, how much speed has been sold against it, and a clear
 * warning BEFORE the port is full, not after a new install fails.
 *
 * Data model (derived, never stored): this module invents no storage.
 * The PON assignment lives ON the customer record as the free-text
 * `oltPonPort` field (SISP-24 optical fields, validated in core.js —
 * e.g. "PON 1/2/3", where 1 is the OLT PON port and the rest is the
 * splitter cascade path). Street splitter boxes are likewise derived
 * from customer records (splitter-map.js buildSplitterBoxes), so a box
 * is attributed to the port(s) its own customers record. Aggregation:
 *
 *   active (non-archived) customers
 *     -> parse the PON port number out of their recorded oltPonPort
 *     -> group per port; customers with no parseable port form ONE
 *        honest "Unassigned" bucket (never given an invented port,
 *        a default, or a capacity figure).
 *
 * Sold Mbps reuses the app's existing speed resolution
 * (mikrotik-generator.js resolvePackageSpeedMbps — package catalogue
 * label match, then a "<number> Mbps" parse of packageSpeed). A
 * customer whose speed cannot be resolved counts toward the ONU count,
 * contributes 0 sold Mbps, and is counted as `unpricedCount` so the
 * gap is visible instead of silently priced.
 *
 * Oversubscription ratio = total sold Mbps on the port / 2,488 Mbps,
 * the GPON downstream line rate (ITU-T G.984 — the same constant the
 * repo's dashboard-pon-dba.js carries for a GPON port). It states how
 * much of the port's downstream line rate has been sold; > 1.00 means
 * more speed is sold than the line can carry at once.
 *
 * Saturation thresholds (spec): capacity 64 ONUs per port; a port at
 * >= 56 ONUs (87.5%) is flagged amber ("saturation warning"); a port
 * at >= 64 ONUs is flagged red ("port full").
 *
 * READ-ONLY telemetry: every function here is pure — nothing is
 * written, stamped or mutated (pinned by test).
 */

import { normalizeOpticalFields } from './splitter-map.js';
import { resolvePackageSpeedMbps } from './mikrotik-generator.js';

export const PON_PORT_CAPACITY_ONUS = 64;
export const PON_SATURATION_ONUS = 56;
export const GPON_DOWNSTREAM_MBPS = 2488;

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

// A throwing getter drops only its own field, never the whole report.
const UNREADABLE = Symbol('unreadable');
function safeField(obj, key) {
  try { return obj?.[key]; } catch { return UNREADABLE; }
}

const PLACEHOLDER_TEXT = new Set(['n/a', 'na', 'not set', 'not-set', 'none', 'null', '-', '--', 'unknown']);
const PLACEHOLDER_TOKENS = new Set(['n', 'a', 'na', 'not', 'set', 'none', 'null', 'unknown', 'nil', 'missing', 'yet', 'recorded', 'available']);

// A compound placeholder ("Not Available", "unknown / not set") names
// nothing; a lone "a"/"n" or an Urdu name is a real label and stays.
function isPlaceholderText(value) {
  const text = cleanText(value).toLowerCase();
  if (!text) return true;
  if (PLACEHOLDER_TEXT.has(text)) return true;
  const tokens = text.split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length > 1 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token));
}

function realText(value) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : cleanText(value);
  return isPlaceholderText(text) ? '' : text.slice(0, 100);
}

// One canonical key per customer/box/label: fullwidth, tatweel and
// case never split one record in two; the first recorded shape stays.
function canonicalKey(value) {
  return realText(value).toLowerCase();
}

// A written number ("70", fullwidth digits) reads as a number; junk,
// booleans and grouped/exponent shapes never coerce.
function writtenNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(cleanText(value));
  return /^[+-]?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

// Urdu/Arabic-Indic digits typed on a phone keypad read as ASCII digits.
function foldDigits(text) {
  return text
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

// Archived flag spellings from stored/imported rows: only an explicit
// true/'true'/1/'1' archives; 'false'/0 stay active.
function isArchivedFlag(value) {
  if (value === UNREADABLE) return true;
  return value === true || value === 1
    || (typeof value === 'string' && ['true', '1'].includes(cleanText(value).toLowerCase().replace(/\.+$/, '')));
}

function customerKey(customer) {
  const id = safeField(customer, 'id');
  if (typeof id === 'string' && cleanText(id)) return canonicalKey(id);
  if (typeof id === 'number' && Number.isFinite(id)) return String(id);
  return '';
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

function roundTo(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

/**
 * Extract the OLT PON port number from a recorded oltPonPort value.
 * Accepts the shapes the profile form invites ("PON 1/2/3", "PON-1",
 * "PON 2") and a bare leading-number cascade ("1/2/3"). Returns null
 * when the record carries no readable port number — the caller groups
 * those customers as Unassigned instead of guessing a port.
 */
export function parsePonPortNumber(oltPonPort) {
  const text = foldDigits(cleanText(oltPonPort));
  if (!text) return null;
  // A spaced minus ('PON -1') is a negative, never port 1; a decimal or
  // letter tail ('PON 1.5', 'PON 1abc') is damaged, never truncated.
  const named = /pon(?:-\s*|\s+#?\s*|\s*#\s*)?(\d+)(?![\d.a-z])/i.exec(text);
  if (named) {
    const n = Number.parseInt(named[1], 10);
    return Number.isSafeInteger(n) && n >= 1 && n <= 256 ? n : null;
  }
  const leading = /^(\d+)(?![\d.a-z])\s*(?:\/|$)/.exec(text);
  if (leading) {
    const n = Number.parseInt(leading[1], 10);
    return Number.isSafeInteger(n) && n >= 1 && n <= 256 ? n : null;
  }
  return null;
}

/** Display label for a PON port number: 1 -> "PON-1". */
export function ponPortLabel(portNumber) {
  return Number.isSafeInteger(portNumber) && portNumber >= 1 && portNumber <= 256
    ? `PON-${portNumber}`
    : 'PON-?';
}

/** 'ok' | 'amber' | 'red' for an active-ONU count, per spec thresholds. */
export function ponSaturationLevel(activeOnus) {
  // An unreadable count is never the healthy side: invalid evidence
  // (Infinity/NaN/string/boolean/negative/fractional) fails red.
  if (typeof activeOnus !== 'number' || !Number.isInteger(activeOnus) || activeOnus < 0) return 'red';
  const n = activeOnus;
  if (n >= PON_PORT_CAPACITY_ONUS) return 'red';
  if (n >= PON_SATURATION_ONUS) return 'amber';
  return 'ok';
}

/**
 * Aggregate active customers into per-PON-port capacity rows plus one
 * Unassigned bucket. Pure: the input array and records are never
 * mutated.
 */
export function buildPonCapacityReport(customers) {
  const list = Array.isArray(customers) ? customers : [];
  const byPort = new Map();
  const unassigned = { activeOnus: 0, soldMbps: 0, unpricedCount: 0, unreadableLabels: [] };
  const unreadable = new Set();
  let activeOnus = 0;
  let soldMbpsTotal = 0;

  const seenCustomers = new Set();
  for (let index = 0; index < list.length; index += 1) {
    let customer;
    try { customer = list[index]; } catch { continue; }
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    if (isArchivedFlag(safeField(customer, 'archived'))) continue;
    const key = customerKey(customer);
    if (key) {
      if (seenCustomers.has(key)) continue;
      seenCustomers.add(key);
    }
    activeOnus += 1;
    let optical;
    try { optical = normalizeOpticalFields(customer); } catch { optical = { splitterBoxId: '', oltPonPort: '' }; }
    let mbps = null;
    try { mbps = resolvePackageSpeedMbps(customer); } catch { mbps = null; }
    if (typeof mbps !== 'number' || !Number.isFinite(mbps) || mbps < 0) mbps = null;
    const sold = mbps === null ? 0 : mbps;
    soldMbpsTotal += sold;
    const portNumber = parsePonPortNumber(optical.oltPonPort);
    if (portNumber === null) {
      unassigned.activeOnus += 1;
      unassigned.soldMbps += sold;
      if (mbps === null) unassigned.unpricedCount += 1;
      if (realText(optical.oltPonPort)) unreadable.add(realText(optical.oltPonPort));
      continue;
    }
    let row = byPort.get(portNumber);
    if (!row) {
      row = {
        portNumber,
        label: ponPortLabel(portNumber),
        activeOnus: 0,
        soldMbps: 0,
        unpricedCount: 0,
        boxIds: new Map(),
        recordedLabels: new Map()
      };
      byPort.set(portNumber, row);
    }
    row.activeOnus += 1;
    row.soldMbps += sold;
    if (mbps === null) row.unpricedCount += 1;
    if (realText(optical.splitterBoxId) && !row.boxIds.has(canonicalKey(optical.splitterBoxId))) {
      row.boxIds.set(canonicalKey(optical.splitterBoxId), realText(optical.splitterBoxId));
    }
    if (realText(optical.oltPonPort) && !row.recordedLabels.has(canonicalKey(optical.oltPonPort))) {
      row.recordedLabels.set(canonicalKey(optical.oltPonPort), realText(optical.oltPonPort));
    }
  }

  const ports = [...byPort.values()]
    .sort((a, b) => a.portNumber - b.portNumber)
    .map((row) => {
      const soldMbps = roundTo(row.soldMbps, 1);
      return {
        portNumber: row.portNumber,
        label: row.label,
        activeOnus: row.activeOnus,
        capacityOnus: PON_PORT_CAPACITY_ONUS,
        freeOnus: PON_PORT_CAPACITY_ONUS - row.activeOnus,
        fillPercent: roundTo((row.activeOnus / PON_PORT_CAPACITY_ONUS) * 100, 1),
        soldMbps,
        unpricedCount: row.unpricedCount,
        oversubscriptionRatio: roundTo(soldMbps / GPON_DOWNSTREAM_MBPS, 2),
        level: ponSaturationLevel(row.activeOnus),
        boxes: [...row.boxIds.values()].sort(),
        recordedLabels: [...row.recordedLabels.values()].sort()
      };
    });

  unassigned.soldMbps = roundTo(unassigned.soldMbps, 1);
  unassigned.unreadableLabels = [...unreadable].sort();

  return {
    ports,
    unassigned,
    totals: {
      activeOnus,
      assignedOnus: ports.reduce((sum, row) => sum + row.activeOnus, 0),
      soldMbps: roundTo(soldMbpsTotal, 1),
      portCount: ports.length,
      saturatedPorts: ports.filter((row) => row.level !== 'ok').map((row) => row.label),
      fullPorts: ports.filter((row) => row.level === 'red').map((row) => row.label)
    }
  };
}

function formatRatio(ratio) {
  return Number(ratio).toFixed(2);
}

function formatMbps(mbps) {
  return Number.isInteger(mbps) ? String(mbps) : String(roundTo(mbps, 1));
}

/**
 * Render the per-port rows (plus the Unassigned row when it holds
 * anyone) for the dashboard PON capacity card. `tr` is the caller's
 * translator: tr(key, params) -> localized string. All dynamic figures
 * stay Latin; recorded labels and box ids render verbatim (escaped).
 */
export function renderPonCapacityRows(report, tr) {
  if (typeof tr !== 'function') return '';
  const rows = [];
  const portRows = Array.isArray(safeField(report, 'ports')) ? safeField(report, 'ports') : [];
  for (let index = 0; index < portRows.length; index += 1) {
    let row;
    try { row = portRows[index]; } catch { continue; }
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const activeRaw = writtenNumber(safeField(row, 'activeOnus'));
    if (activeRaw === null || !Number.isInteger(activeRaw) || activeRaw < 0) continue;
    const activeOnus = Math.min(activeRaw, 10000);
    // The flag is re-derived from the ONU evidence, never trusted from
    // a stored/forged level string (which also keeps it out of the
    // class attribute unescaped).
    const level = ponSaturationLevel(activeRaw);
    const capacityRaw = writtenNumber(safeField(row, 'capacityOnus'));
    const capacityOnus = capacityRaw !== null && Number.isInteger(capacityRaw) && capacityRaw >= 1
      ? Math.min(capacityRaw, 1024) : PON_PORT_CAPACITY_ONUS;
    const freeOnus = capacityOnus - activeOnus;
    const soldRaw = writtenNumber(safeField(row, 'soldMbps'));
    const soldMbps = soldRaw !== null && soldRaw >= 0 ? Math.min(soldRaw, 640000) : 0;
    const ratioRaw = writtenNumber(safeField(row, 'oversubscriptionRatio'));
    const ratio = ratioRaw !== null && ratioRaw >= 0 ? Math.min(ratioRaw, 300) : 0;
    const unpricedRaw = writtenNumber(safeField(row, 'unpricedCount'));
    const unpricedCount = unpricedRaw !== null && Number.isInteger(unpricedRaw) && unpricedRaw > 0
      ? Math.min(unpricedRaw, 10000) : 0;
    const label = realText(safeField(row, 'label')) || ponPortLabel(safeField(row, 'portNumber'));
    const seenBoxes = new Set();
    const boxIds = (Array.isArray(safeField(row, 'boxes')) ? safeField(row, 'boxes') : [])
      .map((boxId) => realText(boxId))
      .filter((boxId) => {
        if (!boxId || seenBoxes.has(canonicalKey(boxId))) return false;
        seenBoxes.add(canonicalKey(boxId));
        return true;
      })
      .slice(0, 50);
    const detail = [
      tr('poncap_row_sold', { mbps: formatMbps(soldMbps) }),
      tr('poncap_row_ratio', { ratio: formatRatio(ratio) }),
      freeOnus >= 0
        ? tr('poncap_row_free', { count: freeOnus })
        : tr('poncap_row_over', { count: Math.abs(freeOnus) }),
      unpricedCount > 0 ? tr('poncap_row_unpriced', { count: unpricedCount }) : ''
    ].filter(Boolean).join(' · ');
    const flag = level === 'red'
      ? `<p class="pon-cap-flag pon-cap-flag-red">${escapeHtml(tr('poncap_flag_red'))}</p>`
      : level === 'amber'
        ? `<p class="pon-cap-flag pon-cap-flag-amber">${escapeHtml(tr('poncap_flag_amber'))}</p>`
        : '';
    const boxes = boxIds.length
      ? `<p><small>${boxIds.map((boxId) => escapeHtml(boxId)).join(' · ')}</small></p>`
      : '';
    rows.push(`<div class="pon-cap-row pon-cap-row-${level}"><p><span class="pon-cap-label">${escapeHtml(label)}</span><strong>${escapeHtml(tr('poncap_row_onus',       { onus: activeOnus, max: capacityOnus }))}</strong><small>${escapeHtml(detail)}</small></p>${flag}${boxes}</div>`);
  }
  const unassigned = safeField(report, 'unassigned');
  const unassignedRaw = unassigned && typeof unassigned === 'object'
    ? writtenNumber(safeField(unassigned, 'activeOnus')) : null;
  if (unassigned && typeof unassigned === 'object'
    && unassignedRaw !== null && Number.isInteger(unassignedRaw) && unassignedRaw > 0) {
    const unreadableLabels = (Array.isArray(safeField(unassigned, 'unreadableLabels')) ? safeField(unassigned, 'unreadableLabels') : [])
      .map((label) => realText(label))
      .filter(Boolean)
      .slice(0, 50);
    const unassignedUnpricedRaw = writtenNumber(safeField(unassigned, 'unpricedCount'));
    const unassignedUnpriced = unassignedUnpricedRaw !== null && Number.isInteger(unassignedUnpricedRaw) && unassignedUnpricedRaw > 0
      ? Math.min(unassignedUnpricedRaw, 10000) : 0;
    const note = [
      tr('poncap_unassigned_note'),
      unreadableLabels.length
        ? tr('poncap_unreadable', { labels: unreadableLabels.join(', ') })
        : '',
      unassignedUnpriced > 0 ? tr('poncap_row_unpriced', { count: unassignedUnpriced }) : ''
    ].filter(Boolean).join(' · ');
    rows.push(`<div class="pon-cap-row pon-cap-row-unassigned"><p><span class="pon-cap-label">${escapeHtml(tr('poncap_unassigned'))}</span><strong>${escapeHtml(tr('poncap_unassigned_onus',       { onus: Math.min(unassignedRaw, 10000) }))}</strong><small>${escapeHtml(note)}</small></p></div>`);
  }
  return rows.join('');
}
