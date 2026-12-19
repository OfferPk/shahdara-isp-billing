/**
 * splitter-map.js — SISP-24: Optical Splitter Box (1:8 / 1:16 PLC) Port Map
 * & Customer RX Signal (dBm) Tracker.
 *
 * Problem: when troubleshooting fiber cuts or high attenuation, technicians
 * need to know which street PLC splitter box and port feeds a customer, and
 * whether that customer's optical RX signal is healthy or degraded.
 *
 * Storage: the four optical fields live ON the customer record (validated in
 * core.js addCustomer / updateCustomerProfile, so old records without them
 * read back as empty — never a crash, never invented data):
 *   splitterBoxId (e.g. "SPL-Barrian-02"), splitterPort (1–16),
 *   oltPonPort (e.g. "PON 1/2/3"), lastRxDbm (e.g. -19.4).
 * This module invents no storage of its own; the port map is derived from
 * the customers array every render, so it can never go stale.
 *
 * Weak-signal rule (spec): lastRxDbm < -26.0 dBm flags a high-loss /
 * attenuation warning (red badge). Anything at or above -26.0 is healthy;
 * a missing reading is unknown, never healthy and never weak.
 *
 * SISP-92 adds a GPS pin row for the selected box: [📍 Capture GPS]
 * stores the box's position, [🗺️ Open in Maps] opens it. A box is a
 * splitterBoxId string shared by its customers — it has no record of
 * its own — so its pin lives in the gps-pin-helper.js box-pin store
 * (pins only, keyed by box id); the port map below still derives from
 * the customers array exactly as before. Capture is fail-safe: denial
 * or an unsupported device toasts and changes nothing.
 *
 * All helpers are pure except the modal controller's DOM wiring. Tests use
 * synthetic data only.
 *
 * SISP-66 extends this module with the Splitter Box Cut Simulator and the
 * Attenuation Ticket link: simulating a cut on one box lists every
 * subscriber it feeds — the customers assigned to its ports PLUS their
 * transitive SISP-7 downstream homes (upstreamCustomerId chain) — as a
 * ready-to-send WhatsApp maintenance alert queue (read-only: a simulation
 * never changes network state), and any port whose recorded RX is below
 * -27.0 dBm can raise a SISP-12 lineman ticket in one click through the
 * existing createTicket flow (no parallel store).
 */

import { evaluateConnectorMismatch } from './connector-polish-guard.js';
import {
  captureCurrentPosition,
  clearSplitterBoxPin,
  formatGpsCoords,
  getSplitterBoxPin,
  googleMapsUrl,
  normalizeGpsPin,
  setSplitterBoxPin
} from './gps-pin-helper.js';
import { t } from './nav-language.js';
import { buildOutageMessage, traceDownstreamImpact } from './outage-impact.js';
import { formatWhatsAppUrl } from './form-validation.js';
import { createTicket } from './complaint-tickets.js';

export const WEAK_RX_DBM_THRESHOLD = -26.0;

export const SPLITTER_PORT_COUNTS = Object.freeze([8, 16]);

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

const PLACEHOLDER_TEXT = new Set(['n/a', 'na', 'not set', 'not-set', 'none', 'null', '-', '--', 'unknown']);

// Placeholder words are not a box, a PON port, a customer or a lineman.
function cleanRealText(value) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : cleanText(value);
  return PLACEHOLDER_TEXT.has(text.toLowerCase()) ? '' : text;
}

// Urdu/Arabic-Indic digits typed on a phone keypad read as ASCII digits.
function foldDigits(text) {
  return text
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

// Strict decimal only: booleans, arrays, blank strings and hex never
// coerce into a port number or a 0 dBm reading.
function parseDecimal(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(value.trim());
  if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

// A real RX reading lives in the same -60..10 dBm range core.js enforces;
// outside it the reading is damaged data, not a weak/healthy signal.
function parseRxDbm(value) {
  const n = parseDecimal(value);
  return n !== null && n >= -60 && n <= 10 ? n : null;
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
 * Normalize one customer's optical fields. Missing / malformed values fall
 * back to empty / null — backward-compatible with every record saved before
 * SISP-24 existed.
 */
export function normalizeOpticalFields(customer) {
  const portNumber = parseDecimal(customer?.splitterPort);
  const dbmNumber = parseRxDbm(customer?.lastRxDbm);
  return {
    splitterBoxId: cleanRealText(customer?.splitterBoxId),
    splitterPort: Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 16
      ? portNumber
      : null,
    oltPonPort: cleanRealText(customer?.oltPonPort),
    lastRxDbm: dbmNumber !== null ? Math.round(dbmNumber * 10) / 10 : null
  };
}

/** 'weak' | 'healthy' | 'unknown' for one RX reading. */
export function rxSignalStatus(lastRxDbm) {
  const n = parseRxDbm(lastRxDbm);
  if (n === null) return 'unknown';
  return n < WEAK_RX_DBM_THRESHOLD ? 'weak' : 'healthy';
}

export function isWeakRx(lastRxDbm) {
  return rxSignalStatus(lastRxDbm) === 'weak';
}

export function formatRxDbm(lastRxDbm) {
  const status = rxSignalStatus(lastRxDbm);
  if (status === 'unknown') return 'Not recorded';
  const n = Math.round(parseRxDbm(lastRxDbm) * 10) / 10;
  return `${n} dBm`;
}

/**
 * SISP-152: the dead-port lock entry covering one port of a box, read
 * from the (already sanitized — see splitter-port-swap.js
 * sanitizeDeadPorts) lockout list the host passes in. Display-level
 * lookup only; the assignment guard itself is isPortDead there.
 */
function deadEntryFor(deadPorts, boxId, port) {
  if (!Array.isArray(deadPorts)) return null;
  for (const entry of deadPorts) {
    if (!entry || typeof entry !== 'object') continue;
    if (String(entry.boxId ?? '').trim() === boxId && Number(entry.port) === port) return entry;
  }
  return null;
}

/**
 * Port map for ONE splitter box. Ports are 1-based; a customer counts as
 * occupying a port only when their box id matches and their port falls
 * inside 1..portCount. Assignments outside that range are reported in
 * outOfRange instead of silently vanishing (e.g. port 12 saved against a
 * 1:8 box is a data-entry mistake worth seeing, not a free port).
 *
 * SISP-152: when the host passes the dead-port lockout list, a spare
 * port that is locked out renders as status 'dead' (never counted as
 * free). An occupied port always wins over a lock — the customer using
 * it stays visible; the lock still blocks any NEW assignment.
 */
export function buildSplitterPortMap(customers, boxId, portCount = 8, deadPorts = [], polishMap = null) {
  // SISP-152 x SISP-167 composition: an array 4th argument is the dead-port
  // lock list; a plain-object 4th argument is the box-polish map (each
  // feature's original calling convention), normalized here.
  if (polishMap === null && deadPorts && !Array.isArray(deadPorts) && typeof deadPorts === 'object') { polishMap = deadPorts; deadPorts = []; }
  const cleanBoxId = cleanText(boxId);
  const countValue = parseDecimal(portCount);
  const count = SPLITTER_PORT_COUNTS.includes(countValue) ? countValue : 8;
  const ports = [];
  for (let port = 1; port <= count; port += 1) {
    ports.push({ port, status: 'spare', customerId: null, customerName: '', lastRxDbm: null, signalStatus: 'unknown', polishStatus: 'unknown' });
  }
  const outOfRange = [];
  const occupyingCustomerIds = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    const optical = normalizeOpticalFields(customer);
    if (!optical.splitterBoxId || optical.splitterBoxId !== cleanBoxId) continue;
    if (optical.splitterPort === null) continue;
    // SISP-167: connector polish pair for this assignment (only evaluated
    // when the caller supplies the box-polish map; otherwise 'unknown').
    const polishStatus = polishMap ? evaluateConnectorMismatch(customer, polishMap).status : 'unknown';
    if (optical.splitterPort < 1 || optical.splitterPort > count) {
      outOfRange.push({
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? '',
        splitterPort: optical.splitterPort,
        lastRxDbm: optical.lastRxDbm,
        signalStatus: rxSignalStatus(optical.lastRxDbm),
        polishStatus
      });
      continue;
    }
    const customerKey = (typeof customer?.id === 'string' || typeof customer?.id === 'number')
      ? String(customer.id).trim() : '';
    if (customerKey && occupyingCustomerIds.has(customerKey)) {
      outOfRange.push({
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? '',
        splitterPort: optical.splitterPort,
        lastRxDbm: optical.lastRxDbm,
        signalStatus: rxSignalStatus(optical.lastRxDbm),
        polishStatus,
        duplicateCustomer: true
      });
      continue;
    }
    const slot = ports[optical.splitterPort - 1];
    // First assignment wins; a double-booked port is surfaced via
    // outOfRange-style visibility in the weak/duplicate list below.
    if (slot.status === 'occupied') {
      outOfRange.push({
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? '',
        splitterPort: optical.splitterPort,
        lastRxDbm: optical.lastRxDbm,
        signalStatus: rxSignalStatus(optical.lastRxDbm),
        polishStatus,
        duplicatePort: true
      });
      continue;
    }
    if (customerKey) occupyingCustomerIds.add(customerKey);
    slot.status = 'occupied';
    slot.customerId = customer?.id ?? null;
    slot.customerName = customer?.name ?? '';
    slot.lastRxDbm = optical.lastRxDbm;
    slot.signalStatus = rxSignalStatus(optical.lastRxDbm);
    slot.polishStatus = polishStatus;
  }
  // SISP-152: lockout marking — only spare slots can be dead; an
  // occupied slot keeps its customer (see the header note above).
  for (const slot of ports) {
    if (slot.status !== 'spare') continue;
    const dead = deadEntryFor(deadPorts, cleanBoxId, slot.port);
    if (dead) {
      slot.status = 'dead';
      slot.deadNote = cleanText(dead.note);
      slot.deadLockedAt = typeof dead.lockedAt === 'string' ? dead.lockedAt : '';
    }
  }
  const occupied = ports.filter((slot) => slot.status === 'occupied');
  const dead = ports.filter((slot) => slot.status === 'dead');
  const weak = occupied.filter((slot) => slot.signalStatus === 'weak');
  // SISP-167: polish mismatches among this box's port assignments
  // (occupied slots + out-of-range entries), 0 when no polish map given.
  const polishMismatches = [...occupied, ...outOfRange].filter((slot) => slot.polishStatus === 'mismatch');
  return {
    boxId: cleanBoxId,
    portCount: count,
    ports,
    occupiedCount: occupied.length,
    deadCount: dead.length,
    deadPorts: dead,
    freeCount: count - occupied.length - dead.length,
    freePorts: ports.filter((slot) => slot.status === 'spare').map((slot) => slot.port),
    weakCount: weak.length,
    weakPorts: weak,
    polishMismatchCount: polishMismatches.length,
    polishMismatches,
    outOfRange
  };
}

/**
 * Every splitter box referenced by at least one customer, with its port
 * count derived from the data itself: a box with any port above 8 is a
 * 1:16 box, otherwise 1:8. Boxes sort by id so the selector order is stable.
 */
export function buildSplitterBoxes(customers, deadPorts = [], polishMap = null) {
  // SISP-152 x SISP-167 composition: same normalization as the port map —
  // an array is the dead-port list, a plain object is the polish map.
  if (polishMap === null && deadPorts && !Array.isArray(deadPorts) && typeof deadPorts === 'object') { polishMap = deadPorts; deadPorts = []; }
  const list = Array.isArray(customers) ? customers : [];
  const boxIds = [...new Set(list.map((c) => normalizeOpticalFields(c).splitterBoxId).filter(Boolean))].sort();
  return boxIds.map((boxId) => {
    const maxPort = list.reduce((max, c) => {
      const optical = normalizeOpticalFields(c);
      return optical.splitterBoxId === boxId && optical.splitterPort !== null
        ? Math.max(max, optical.splitterPort)
        : max;
    }, 0);
    return buildSplitterPortMap(list, boxId, maxPort > 8 ? 16 : 8, deadPorts, polishMap);
  });
}

/** Network-wide optical headline for the dashboard card. */
export function buildSplitterOverview(customers, polishMap = null) {
  const boxes = buildSplitterBoxes(customers, polishMap);
  const weakCustomers = [];
  for (const box of boxes) {
    for (const slot of box.weakPorts) {
      weakCustomers.push({ ...slot, boxId: box.boxId });
    }
    for (const entry of box.outOfRange) {
      if (entry.signalStatus === 'weak') weakCustomers.push({ ...entry, boxId: box.boxId });
    }
  }
  return {
    boxes,
    boxCount: boxes.length,
    occupiedPorts: boxes.reduce((sum, box) => sum + box.occupiedCount, 0),
    freePorts: boxes.reduce((sum, box) => sum + box.freeCount, 0),
    weakCount: weakCustomers.length,
    weakCustomers,
    // SISP-167: network-wide connector polish mismatch total (0 when no
    // polish map was supplied or nothing mismatches).
    polishMismatchCount: boxes.reduce((sum, box) => sum + (box.polishMismatchCount ?? 0), 0)
  };
}

/**
 * One port cell of the visual grid. Occupied ports name their customer.
 * SISP-152: dead-locked ports render with the 🔴 Faulty / Dead Port
 * lockout label, and when the host enables `actions`, each cell carries
 * its port action (Swap on occupied, Lock on spare, Unlock on dead) as
 * a data-attribute button the modal controller delegates clicks for.
 * Without `actions` the markup is exactly the pre-SISP-152 grid.
 */
export function renderSplitterPortCell(slot, { actions = false } = {}) {
  if (!slot || typeof slot !== 'object') return '';
  const safePort = Number.isInteger(slot.port) && slot.port >= 1 && slot.port <= 16 ? slot.port : '?';
  if (slot.status === 'dead') {
    const unlock = actions
      ? `<button type="button" class="splitter-port-action" data-pswap-unlock="${safePort}">${escapeHtml(t('pswap_action_unlock'))}</button>`
      : '';
    const note = slot.deadNote ? `<span class="splitter-port-state">${escapeHtml(slot.deadNote)}</span>` : '';
    return `<div class="splitter-port splitter-port-dead"><span class="splitter-port-number">${safePort}</span><span class="splitter-port-state splitter-port-dead-label">${escapeHtml(t('pswap_dead_label'))}</span>${note}${unlock}</div>`;
  }
  if (slot.status === 'spare') {
    const lock = actions
      ? `<button type="button" class="splitter-port-action" data-pswap-lock="${safePort}">${escapeHtml(t('pswap_action_lock'))}</button>`
      : '';
    return `<div class="splitter-port splitter-port-spare"><span class="splitter-port-number">${safePort}</span><span class="splitter-port-state">Spare</span>${lock}</div>`;
  }
  const badge = slot.signalStatus === 'weak'
    ? '<span class="safety-badge badge-danger splitter-weak-badge">High-loss · weak signal</span>'
    : slot.signalStatus === 'healthy'
      ? '<span class="safety-badge badge-healthy splitter-weak-badge">Signal OK</span>'
      : '';
  // SISP-167: a known box↔ONU polish mismatch earns its own badge; a
  // match or an unknown pair renders nothing extra.
  const polishBadge = slot.polishStatus === 'mismatch'
    ? `<span class="safety-badge polish-mismatch-badge">${escapeHtml(t('polish_cell_badge'))}</span>`
    : '';
  const swap = actions && cleanRealText(slot.customerId)
    ? `<button type="button" class="splitter-port-action" data-pswap-swap="${escapeHtml(String(slot.customerId))}">🔀 ${escapeHtml(t('pswap_action_swap'))}</button>`
    : '';
  const attBadge = isAttenuationTicketRx(slot.lastRxDbm)
    ? '<span class="safety-badge badge-danger splitter-weak-badge">Attenuation ticket advised</span>'
    : '';
  return `<div class="splitter-port splitter-port-occupied${slot.signalStatus === 'weak' ? ' splitter-port-weak' : ''}${slot.polishStatus === 'mismatch' ? ' splitter-port-polish-mismatch' : ''}"><span class="splitter-port-number">${safePort}</span><span class="splitter-port-customer">${escapeHtml(slot.customerName || 'Unnamed')}</span><span class="splitter-port-rx">${escapeHtml(formatRxDbm(slot.lastRxDbm))}</span>${badge}${polishBadge}${attBadge}${swap}</div>`;
}

/* ------------------------------------------------------------------ */
/* SISP-66: Splitter Box Cut Simulator + Attenuation Ticket link       */
/* ------------------------------------------------------------------ */

/**
 * RX line for the 1-click attenuation ticket: strictly below -27.0 dBm
 * (one dB past the SISP-24 weak-signal warning line at -26.0, so a port
 * can warn without yet needing a ticket). Exactly -27.0 does not qualify;
 * a missing or malformed reading never qualifies.
 */
export const ATTENUATION_TICKET_DBM_THRESHOLD = -27.0;

/** True when a recorded RX reading is low enough to raise an attenuation ticket. */
export function isAttenuationTicketRx(lastRxDbm) {
  const n = parseRxDbm(lastRxDbm);
  return n !== null && n < ATTENUATION_TICKET_DBM_THRESHOLD;
}

/**
 * Marker written into an attenuation ticket's note so a second click on
 * the same port recognises the still-open ticket instead of duplicating
 * it (the SISP-44 assign flow's dedupe precedent).
 */
function attenuationTicketMarker(boxId, port) {
  return `Splitter attenuation · ${cleanText(boxId)} port ${port}`;
}

/**
 * SISP-66 cut simulation for ONE splitter box. Returns null when the box
 * id is blank or no customer references it. Otherwise:
 *   direct     — customers assigned to the box's ports (port order;
 *                out-of-range / duplicate assignments are fed by the box
 *                too, so they follow in port-map order),
 *   downstream — every home fed through a direct customer via the SISP-7
 *                upstreamCustomerId chain (transitive, cycle-safe),
 *   affected   — direct + downstream deduplicated by customer id, each
 *                with the maintenance message and a wa.me draft URL
 *                (empty when the phone cannot form a valid WhatsApp
 *                number). Archived customers are never listed (a
 *                cancelled house has no internet left to lose) but the
 *                chain is traced THROUGH them, per the SISP-7 rule.
 * Pure and read-only: nothing here mutates the customer list or any
 * network state.
 */
export function buildSplitterCutSimulation(customers, boxId, { urdu = false } = {}) {
  const list = Array.isArray(customers) ? customers : [];
  const cleanBoxId = cleanText(boxId);
  if (!cleanBoxId) return null;
  const box = buildSplitterBoxes(list).find((item) => item.boxId === cleanBoxId) ?? null;
  if (!box) return null;
  const byId = new Map(list.map((c) => [String(c?.id), c]));
  const message = buildOutageMessage({ urdu });
  const seen = new Set();
  const affected = [];
  const pushAffected = (customer, entry) => {
    if (!customer || customer.archived) return;
    const key = String(customer.id);
    if (seen.has(key)) return;
    seen.add(key);
    const wa = formatWhatsAppUrl(customer.phone || '', message);
    affected.push({ customer, message, whatsappUrl: wa.validPhone ? wa.url : '', ...entry });
  };
  const direct = [];
  for (const slot of box.ports) {
    if (slot.status !== 'occupied' || slot.customerId === null) continue;
    direct.push({ customer: byId.get(String(slot.customerId)) ?? null, port: slot.port, lastRxDbm: slot.lastRxDbm });
  }
  for (const entry of box.outOfRange) {
    if (entry.customerId === null) continue;
    direct.push({ customer: byId.get(String(entry.customerId)) ?? null, port: entry.splitterPort, lastRxDbm: entry.lastRxDbm });
  }
  for (const item of direct) {
    if (!item.customer) continue;
    pushAffected(item.customer, { kind: 'direct', port: item.port, lastRxDbm: item.lastRxDbm });
  }
  for (const item of direct) {
    if (!item.customer) continue;
    for (const downstream of traceDownstreamImpact(list, item.customer.id)) {
      pushAffected(downstream, {
        kind: 'downstream',
        viaCustomerId: String(item.customer.id),
        viaCustomerName: cleanText(item.customer.name)
      });
    }
  }
  const directCount = affected.filter((entry) => entry.kind === 'direct').length;
  return {
    boxId: box.boxId,
    portCount: box.portCount,
    affected,
    count: affected.length,
    directCount,
    downstreamCount: affected.length - directCount
  };
}

/** Copy-all text for a cut simulation queue: one "Name: message" line per subscriber. */
export function buildSplitterCutQueueText(simulation, { urdu = false } = {}) {
  if (!simulation) return '';
  const message = buildOutageMessage({ urdu });
  const header = `Splitter cut alert — box ${simulation.boxId}`;
  if (simulation.affected.length === 0) return `${header}\nNo subscribers affected.`;
  return [
    header,
    '',
    ...simulation.affected.map((entry) => `${cleanText(entry.customer.name) || 'Unknown'}: ${message}`)
  ].join('\n');
}

/**
 * SISP-66: create the SISP-12 lineman ticket for one weak port in one
 * click. The ticket goes through complaint-tickets.js createTicket with
 * the 'Slow Speed / High Attenuation' preset and a note carrying the box,
 * port and recorded RX, so it lands in the normal field-ticket flow —
 * no parallel store. While an UNRESOLVED ticket for the same customer +
 * box + port exists, that ticket is returned with created:false instead
 * of duplicating it. Throws (mirroring createTicket) when the customer,
 * the lineman name or a qualifying RX reading is missing. Returns
 * { tickets, ticket, created } like assignTicketForComplaint; the input
 * list is never mutated.
 */
export function createAttenuationTicket(existingTickets, input, referenceDate = new Date()) {
  const list = Array.isArray(existingTickets) ? existingTickets : [];
  const customer = input?.customer ?? null;
  const customerId = cleanRealText(customer?.id ?? input?.customerId ?? '');
  if (!customerId) throw new Error('Select a customer first.');
  const technician = cleanRealText(input?.technician);
  if (!technician) throw new Error('Assign a lineman / technician first.');
  if (!isAttenuationTicketRx(input?.lastRxDbm)) {
    throw new Error(`Attenuation ticket needs an RX reading below ${ATTENUATION_TICKET_DBM_THRESHOLD} dBm.`);
  }
  const boxId = cleanRealText(input?.boxId);
  if (!boxId) throw new Error('Select a splitter box first.');
  const portNumber = parseDecimal(input?.port);
  const port = Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 16 ? portNumber : null;
  if (port === null) throw new Error('Select a splitter port first.');
  const marker = attenuationTicketMarker(boxId, port);
  const existing = list.find((ticket) => ticket
    && String(ticket.customerId) === customerId
    && !['resolved', 'closed', 'done', 'cancelled', 'canceled'].includes(cleanText(ticket.status).toLowerCase())
    && cleanText(ticket.note).includes(marker));
  if (existing) return { tickets: list, ticket: existing, created: false };
  const dbm = Math.round(parseRxDbm(input.lastRxDbm) * 10) / 10;
  const ticket = createTicket({
    customerId,
    customerName: cleanText(customer?.name ?? input?.customerName ?? ''),
    faultPreset: 'Slow Speed / High Attenuation',
    technician,
    priority: 'Normal',
    note: `${marker} — RX ${dbm} dBm recorded (ticket line ${ATTENUATION_TICKET_DBM_THRESHOLD} dBm).`
  }, list, referenceDate);
  return { tickets: [...list, ticket], ticket, created: true };
}

export function renderSplitterPortGrid(box, { actions = false } = {}) {
  if (!box || !Array.isArray(box.ports)) return '<p class="splitter-map-empty">No splitter box selected.</p>';
  return `<div class="splitter-port-grid" aria-label="Splitter ${escapeHtml(box.boxId)} port map">${box.ports.map((slot) => renderSplitterPortCell(slot, { actions })).join('')}</div>`;
}

/**
 * SISP-92: the GPS pin row for one splitter box. `pin` is the stored
 * { lat, lng } pair or null. Without a pin there is no Maps link and no
 * Remove button (never a dead control); with one, the coordinates and
 * both actions render. Pure markup — the modal controller wires the
 * [data-splitter-gps] actions.
 */
export function renderSplitterBoxGpsRow(boxId, pin) {
  const cleanBoxId = cleanText(boxId);
  if (!cleanBoxId) return '';
  const normalized = pin ? normalizeGpsPin(pin) : null;
  const mapsUrl = normalized ? googleMapsUrl(normalized) : null;
  return `<p class="splitter-map-gps-title"><strong>${escapeHtml(t('gpspin_box_title'))}</strong></p>`
    + `<p class="splitter-map-gps-line">${normalized ? escapeHtml(formatGpsCoords(normalized)) : escapeHtml(t('gpspin_not_recorded'))}</p>`
    + '<div class="splitter-map-gps-actions">'
    + `<button type="button" class="secondary-button" data-splitter-gps="capture">${escapeHtml(t(normalized ? 'gpspin_recapture' : 'gpspin_capture'))}</button>`
    + (mapsUrl ? `<a class="secondary-button" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('gpspin_open_maps'))}</a>` : '')
    + (normalized ? `<button type="button" class="secondary-button" data-splitter-gps="clear">${escapeHtml(t('gpspin_clear'))}</button>` : '')
    + '</div>';
}

/**
 * Modal controller, mirroring setupDowntimeAnalyticsModal: a box selector,
 * the visual port grid, and the weak-signal list. getState supplies the
 * live app state ({ customers }); nothing is cached between renders.
 * SISP-152 host callbacks (all optional — without them the modal renders
 * exactly as before): getDeadPorts supplies the lockout list so dead
 * ports render locked; onSwapPort(customerId) opens the port-swap
 * dialog; onLockPort(boxId, port) / onUnlockPort(boxId, port) persist a
 * lock change and the host re-renders via refresh().
 */
export function setupSplitterMapModal(getState, { onToast, onCreateAttenuationTicket, getOpticalBadge, getBoxOpticalBadge, getDeadPorts, onSwapPort, onLockPort, onUnlockPort, getPolishMap, onPolishChange } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('splitterMapModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  let selectedBoxId = '';
  const portActions = Boolean(onSwapPort || onLockPort || onUnlockPort);
  let simulated = false;
  let simUrdu = false;

  function render() {
    const state = typeof getState === 'function' ? getState() : {};
    const customers = state?.customers ?? [];
    // SISP-167: the box-polish map lives outside the ledger state; the
    // host supplies it (and the save callback) so this module stays a
    // pure view over it. Without a supplier, polish renders as unknown.
    const polishMap = typeof getPolishMap === 'function' ? getPolishMap() : null;
    const deadPorts = typeof getDeadPorts === 'function' ? getDeadPorts() : [];
    const boxes = buildSplitterBoxes(customers, deadPorts, polishMap);
    const select = $('splitterMapBoxSelect');
    if (select) {
      const previous = selectedBoxId;
      select.innerHTML = boxes.length === 0
        ? '<option value="">No splitter boxes recorded yet</option>'
        : boxes.map((box) => `<option value="${escapeHtml(box.boxId)}">${escapeHtml(box.boxId)} · 1:${box.portCount} · ${box.occupiedCount} used · ${box.freeCount} spare${box.weakCount ? ` · ${box.weakCount} weak` : ''}</option>`).join('');
      selectedBoxId = boxes.some((box) => box.boxId === previous) ? previous : (boxes[0]?.boxId ?? '');
      select.value = selectedBoxId;
    }
    const box = boxes.find((item) => item.boxId === selectedBoxId) ?? null;
    // SISP-167: the per-box polish picker reflects the recorded polish
    // for the selected box ('' = not recorded); it is disabled when no
    // box exists or the host gave no save callback.
    const polishSelect = $('splitterMapPolishSelect');
    if (polishSelect) {
      polishSelect.value = box && polishMap ? (polishMap[box.boxId] ?? '') : '';
      polishSelect.disabled = !box || typeof onPolishChange !== 'function';
    }
    const summaryEl = $('splitterMapSummaryLine');
    if (summaryEl) {
      summaryEl.textContent = !box
        ? 'No splitter box recorded yet — add a splitter box id and port on a customer profile to start the map.'
        : `${box.boxId} · 1:${box.portCount} PLC · ${box.occupiedCount} occupied · ${box.freeCount} spare${box.deadCount ? ` · ${box.deadCount} dead (locked)` : ''}${box.weakCount ? ` · ${box.weakCount} weak signal${box.weakCount === 1 ? '' : 's'} (below ${WEAK_RX_DBM_THRESHOLD} dBm)` : ''}${box.outOfRange.length ? ` · ${box.outOfRange.length} assignment${box.outOfRange.length === 1 ? '' : 's'} need attention` : ''}${box.polishMismatchCount ? ` · ${t(box.polishMismatchCount === 1 ? 'polish_modal_mismatch_1' : 'polish_modal_mismatch_n', null, { count: box.polishMismatchCount })}` : ''}`;
    }
    const gpsEl = $('splitterMapGpsRow');
    if (gpsEl) {
      gpsEl.innerHTML = box
        ? renderSplitterBoxGpsRow(box.boxId, getSplitterBoxPin(box.boxId))
        : '';
    }
    const gridEl = $('splitterMapGrid');
    if (gridEl) {
      // SISP-132: selected box's fault classification badge (host
      // callback from optical-anomaly-detector.js; absent callback or
      // no weak port on the box -> nothing extra renders).
      const boxBadge = box && typeof getBoxOpticalBadge === 'function' ? getBoxOpticalBadge(box.boxId) : '';
      gridEl.innerHTML = renderSplitterPortGrid(box, { actions: portActions }) + (boxBadge ? `<p class="splitter-box-fault">${boxBadge}</p>` : '');
    }
    const weakEl = $('splitterMapWeakList');
    if (weakEl) {
      const overview = buildSplitterOverview(customers);
      weakEl.innerHTML = overview.weakCustomers.length === 0
        ? '<p class="splitter-map-empty">No weak optical signals recorded.</p>'
        : overview.weakCustomers.map((entry) => {
          const attBtn = typeof onCreateAttenuationTicket === 'function' && isAttenuationTicketRx(entry.lastRxDbm)
            ? `<button type="button" class="action-btn-sm splitter-att-btn" data-att-customer="${escapeHtml(String(entry.customerId ?? ''))}" data-att-box="${escapeHtml(entry.boxId)}" data-att-port="${escapeHtml(String(entry.port ?? entry.splitterPort ?? ''))}" data-att-dbm="${escapeHtml(String(entry.lastRxDbm ?? ''))}">${escapeHtml(t('split_att_btn'))}</button>`
            : '';
          const opticalBadge = typeof getOpticalBadge === 'function' ? getOpticalBadge(entry.customerId) : '';
          return `<article class="splitter-weak-card"><p><span>Customer</span><strong>${escapeHtml(entry.customerName || 'Unnamed')}</strong></p><p><span>Splitter</span><strong>${escapeHtml(entry.boxId)} · port ${escapeHtml(String(entry.splitterPort ?? entry.port ?? ''))}</strong></p><p><span>RX signal</span><strong>${escapeHtml(formatRxDbm(entry.lastRxDbm))}</strong></p><span class="safety-badge badge-danger">High-loss · check attenuation</span>${attBtn}${opticalBadge}</article>`;
        }).join('');
    }
    renderSimulation();
  }

  // SISP-66: read-only cut simulation for the selected box — the affected
  // list plus one WhatsApp maintenance draft per subscriber.
  function renderSimulation() {
    const summaryEl = $('splitterMapSimSummary');
    const listEl = $('splitterMapSimList');
    const copyBtn = $('splitterMapSimCopyBtn');
    if (!summaryEl && !listEl) return;
    if (!simulated || !selectedBoxId) {
      if (summaryEl) summaryEl.textContent = '';
      if (listEl) listEl.innerHTML = '';
      if (copyBtn) copyBtn.disabled = true;
      return;
    }
    const state = typeof getState === 'function' ? getState() : {};
    const simulation = buildSplitterCutSimulation(state?.customers ?? [], selectedBoxId, { urdu: simUrdu });
    if (!simulation) {
      if (summaryEl) summaryEl.textContent = '';
      if (listEl) listEl.innerHTML = '';
      if (copyBtn) copyBtn.disabled = true;
      return;
    }
    if (summaryEl) {
      summaryEl.textContent = simulation.count === 0
        ? t('split_sim_none')
        : t('split_sim_summary', null, { box: simulation.boxId, count: simulation.count, direct: simulation.directCount, downstream: simulation.downstreamCount });
    }
    if (listEl) {
      listEl.innerHTML = simulation.affected.map((entry) => {
        const name = escapeHtml(cleanText(entry.customer.name) || 'Unknown');
        const meta = escapeHtml([cleanText(entry.customer.mohalla), cleanText(entry.customer.fiberZone)].filter(Boolean).join(' · ') || t('split_sim_no_area'));
        const kind = entry.kind === 'direct'
          ? escapeHtml(t('split_sim_direct', null, { port: entry.port ?? '' }))
          : escapeHtml(t('split_sim_downstream', null, { name: entry.viaCustomerName || 'Unknown' }));
        const draft = entry.whatsappUrl
          ? `<a class="secondary-button" href="${escapeHtml(entry.whatsappUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('split_sim_draft_btn'))}</a>`
          : `<span class="splitter-sim-no-phone">${escapeHtml(t('split_sim_no_phone'))}</span>`;
        return `<article class="splitter-sim-card"><p><span>${name}</span><strong>${kind}</strong></p><p><span>${meta}</span></p><p class="splitter-sim-message">${escapeHtml(entry.message)}</p>${draft}</article>`;
      }).join('');
    }
    if (copyBtn) copyBtn.disabled = simulation.count === 0;
  }

  const select = $('splitterMapBoxSelect');
  if (select) {
    select.addEventListener('change', () => {
      selectedBoxId = select.value;
      simulated = false;
      render();
    });
  }
  // SISP-167: changing the box polish saves through the host callback
  // (which persists the sibling store), then the map re-renders so port
  // badges reflect the new pairings immediately.
  const polishSelectEl = $('splitterMapPolishSelect');
  if (polishSelectEl) {
    polishSelectEl.addEventListener('change', () => {
      if (!selectedBoxId || typeof onPolishChange !== 'function') return;
      onPolishChange(selectedBoxId, polishSelectEl.value);
      render();
    });
  }
  // SISP-152: one delegated listener for the per-port action buttons
  // rendered into the grid (Swap / Lock / Unlock).
  const gridEl = $('splitterMapGrid');
  if (gridEl && portActions) {
    gridEl.addEventListener('click', (event) => {
      const button = event.target?.closest?.('button[data-pswap-swap], button[data-pswap-lock], button[data-pswap-unlock]');
      if (!button) return;
      if (button.dataset.pswapSwap && typeof onSwapPort === 'function') onSwapPort(button.dataset.pswapSwap);
      else if (button.dataset.pswapLock && typeof onLockPort === 'function') onLockPort(selectedBoxId, Number(button.dataset.pswapLock));
      else if (button.dataset.pswapUnlock && typeof onUnlockPort === 'function') onUnlockPort(selectedBoxId, Number(button.dataset.pswapUnlock));
    });
  }
  // SISP-92: box GPS actions (delegated — the row re-renders per box).
  const gpsRowEl = $('splitterMapGpsRow');
  if (gpsRowEl) {
    gpsRowEl.addEventListener('click', async (event) => {
      const btn = event.target.closest?.('[data-splitter-gps]');
      if (!btn || !selectedBoxId) return;
      const action = btn.getAttribute('data-splitter-gps');
      if (action === 'clear') {
        clearSplitterBoxPin(selectedBoxId);
        if (onToast) onToast(t('gpspin_cleared'));
        render();
        return;
      }
      if (action === 'capture') {
        btn.disabled = true;
        const result = await captureCurrentPosition();
        btn.disabled = false;
        if (result.ok && setSplitterBoxPin(selectedBoxId, { lat: result.lat, lng: result.lng })) {
          if (onToast) onToast(t('gpspin_saved'));
        } else if (onToast) {
          onToast(t(result.reason === 'unsupported' ? 'gpspin_unsupported' : 'gpspin_failed'));
        }
        render();
      }
    });
  }
  const simulateBtn = $('splitterMapSimulateBtn');
  if (simulateBtn) {
    simulateBtn.addEventListener('click', () => {
      simulated = true;
      renderSimulation();
    });
  }
  const simRadios = dialog.querySelectorAll('[name="splitterMapSimScript"]');
  simRadios.forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        simUrdu = radio.value === 'urdu';
        if (simulated) renderSimulation();
      }
    });
  });
  const simCopyBtn = $('splitterMapSimCopyBtn');
  if (simCopyBtn) {
    simCopyBtn.addEventListener('click', async () => {
      const state = typeof getState === 'function' ? getState() : {};
      const simulation = buildSplitterCutSimulation(state?.customers ?? [], selectedBoxId, { urdu: simUrdu });
      const text = buildSplitterCutQueueText(simulation, { urdu: simUrdu });
      try {
        await navigator.clipboard.writeText(text);
        if (onToast) onToast(t('split_sim_copied_toast', null, { count: simulation ? simulation.count : 0 }));
      } catch {
        if (onToast) onToast(t('split_sim_copy_failed_toast'));
      }
    });
  }
  const weakListEl = $('splitterMapWeakList');
  if (weakListEl) {
    weakListEl.addEventListener('click', (event) => {
      const btn = event.target.closest('.splitter-att-btn');
      if (!btn) return;
      const technician = ($('splitterMapTechnicianInput')?.value || '').trim();
      if (!technician) {
        if (onToast) onToast(t('cmp_link_technician_required'));
        return;
      }
      const state = typeof getState === 'function' ? getState() : {};
      const customers = state?.customers ?? [];
      const customer = customers.find((c) => String(c.id) === String(btn.dataset.attCustomer)) ?? null;
      try {
        const result = typeof onCreateAttenuationTicket === 'function'
          ? onCreateAttenuationTicket({
            customer,
            customerId: btn.dataset.attCustomer,
            boxId: btn.dataset.attBox,
            port: Number(btn.dataset.attPort),
            lastRxDbm: Number(btn.dataset.attDbm),
            technician
          })
          : null;
        if (result && result.ticket && onToast) {
          onToast(result.created
            ? t('split_att_created_toast', null, { ticket: result.ticket.id })
            : t('split_att_exists_toast', null, { ticket: result.ticket.id }));
        }
      } catch (error) {
        if (onToast) onToast(error && error.message ? error.message : 'Ticket could not be created.');
      }
    });
  }
  const closeBtn = $('splitterMapCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  const openBtn = typeof document !== 'undefined' ? document.getElementById('openSplitterMapModalBtn') : null;
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      render();
      dialog.showModal();
    });
  }

  return {
    open(prefilter = {}) {
      if (typeof prefilter.boxId === 'string' && prefilter.boxId.trim()) selectedBoxId = prefilter.boxId.trim();
      render();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else if (onToast) onToast('Splitter map is not available in this view.');
    },
    refresh() {
      render();
    }
  };
}
