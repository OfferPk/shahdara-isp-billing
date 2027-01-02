/**
 * complaint-register.js — SISP-15: Centralized Monthly Complaint Register +
 * Resolution Timeline.
 *
 * Problem: complaints lived as scattered notes (or not at all) — no single
 * register of who reported what, when it was fixed, or how long the customer
 * was down. This module is that register: one ledger of complaints with a
 * resolution timeline (reported → in progress → resolved) and automatic
 * downtime math.
 *
 * Storage: complaint records live in localStorage under COMPLAINTS_KEY
 * (sisp_complaints_ledger_v1). Records additionally travel inside JSON
 * backups via the `settings.complaints` section (see core.js
 * createJsonBackup), under the same safe-merge rules as shop settlements.
 *
 * This module imports nothing from core.js on purpose: core.js imports
 * sanitizeComplaints from here for backup restore, and a core import here
 * would create a module cycle. PKT dates are small local helpers mirroring
 * core.js (Intl en-PK / Asia/Karachi).
 *
 * SISP-44: a complaint can be linked to a SISP-12 field ticket (the link
 * lives on the ticket as complaintId). complaint-ticket-sync.js keeps the
 * two ledgers in step: resolving the ticket resolves the complaint (and
 * stamps resolvedViaTicketId here so a later ticket reopen can undo
 * exactly that synced resolution), resolving the complaint resolves the
 * ticket, and a reopen on either side reopens the other only when the
 * resolution being undone was itself a synced one. A direct status
 * change through setComplaintStatus is a human decision: resolving here
 * clears resolvedViaTicketId (the sync layer stamps it again after its
 * own calls), so manual resolutions are never overwritten by the sync.
 *
 * SISP-173: a complaint with NO linked ticket can record who resolved
 * it directly (resolvedByLineman, free text, set at resolve time or via
 * the card's inline field) so the SISP-39 lineman scorecard can
 * attribute direct register work. A complaint WITH a linked ticket is
 * attributed only through the ticket's technician — this field is then
 * inert, so a SISP-44 synced pair is still one job, counted once.
 * Reopening clears the field, exactly like resolvedAt/downtime.
 *
 * SISP-123: a complaint whose category has repeated for the same
 * customer within 60 days (register + standalone field tickets, SISP-44
 * pairs counted once) renders a root-cause banner prescribing the
 * permanent engineering fix for that category. The advice is derived by
 * root-cause-advisor.js and supplied per customer through the host's
 * getRootCauseAdvice callback; strictly read-only.
 *
 * SISP-49: an unresolved complaint whose customer feeds downstream
 * homes (SISP-7 outage-impact.js) renders an inline daisy-chain alert
 * banner on its card listing every affected downstream home, with a
 * 1-tap button that launches their bulk WhatsApp outage notifications
 * (host callback opens the SISP-7 tool prefilled; standalone fallback
 * copies the message list). The banner is computed fresh from live
 * data on every render and is strictly read-only — it never mutates,
 * hides or auto-closes any complaint.
 *
 * SISP-188: the reverse check. An unresolved complaint whose customer
 * is FED through upstream homes renders an "Upstream Feeder Chain"
 * banner on its card listing each ancestor home, warning by name when
 * an ancestor already has an open complaint (register record, or an
 * unlinked SISP-12 field ticket — SISP-44 pairs count once, via the
 * register; see buildUpstreamChainCheck in outage-impact.js). The add
 * form shows the same banner live for the selected customer, so the
 * parent check happens while the complaint is being logged, not only
 * afterwards. Ticket data reaches this modal through the host's
 * getTickets callback (the getTicketLink pattern); without a host it
 * simply sees the register alone. Like SISP-49 the banner is computed
 * fresh on every render and is strictly read-only.
 *
 * SISP-177: a bulk-assign bar above the filters assigns every open
 * unlinked complaint to one lineman in a click (host callbacks
 * getBulkAssignInfo / onBulkAssignTickets, backed by complaint-ticket-
 * sync.js's bulkAssignTicketsForComplaints, which reuses the single
 * assign seam per complaint). The lineman input is free text — the
 * same pattern as the per-card assign input — with a datalist of the
 * technician names already recorded on tickets. A card whose displayed
 * linked ticket is resolved with SISP-42 stock deductions consumed
 * also shows its recorded materials as a badge line (from
 * linkedTicketSummary's materialBadge; display-only).
 *
 * SISP-163: an unresolved complaint whose customer still owes money
 * (host-derived via fix-and-collect-bridge.js, passed in as the
 * getFixCollect callback) renders a 🔧💰 Fix & Collect badge and a
 * "Resolve + Collect Bill" action. That action is delegated to the
 * host's onResolveAndCollect, which runs the normal resolve path (this
 * module's setComplaintStatus + the app's sync/stock bridges) and only
 * then opens Quick Collect; without host callbacks nothing renders.
 *
 * SISP-104: each record carries followUpSentAt (null until stamped) —
 * the post-repair satisfaction check-in stamp owned by
 * post-repair-checkin.js. The follow-up lives on the COMPLAINT (this
 * register is the customer-facing record of the fault; a SISP-12
 * ticket is the field work order that syncs into it). The stamp is
 * historical: reopening a complaint never clears it, so a complaint
 * that was already checked on never re-enters the check-in queue,
 * even if it is resolved a second time.
 *
 * SISP-84: a complaint carries a stored priority ('Urgent' | 'Normal').
 * A complaint logged for a commercial_vip customer (commercial-sla.js)
 * is born 'Urgent', and on every render the queue is SLA-sorted: open
 * complaints of VIP customers pin to the top with Urgent + "< 2 Hours
 * SLA" badges (effective priority is derived live, so upgrading a
 * customer re-prioritizes their open complaints; resolved complaints
 * are never pinned or reordered).
 *
 * All helpers are pure except load/saveComplaints and the modal setup.
 * Tests use synthetic data only.
 */

import { t } from './nav-language.js';
import { buildDaisyChainAlert, buildOutageQueueText, buildOutageQueue, buildUpstreamChainCheck } from './outage-impact.js';
import { complaintFaultGroup, rootCauseBannerHtml } from './root-cause-advisor.js';
import { effectiveQueuePriority, isSlaPinned, priorityForNewQueueItem, sortQueueBySla } from './commercial-sla.js';
import { getWaTemplates } from './whatsapp-templates.js';
import { canonicalMohalla, recoveryMohallaRank, RECOVERY_MOHALLA_ORDER, compareMohallaAreas } from './phase3.js';

export const COMPLAINTS_KEY = 'sisp_complaints_ledger_v1';

/**
 * Sharafat 68 — quarantine for rows the loader dropped. The first save
 * after a load permanently deletes dropped rows from the complaint
 * store (every caller persists an already-sanitized list), so the
 * preserved copy lives in its own key, written at load time:
 * { corrupt, dropped: [{ raw, reason }] }. It is the source of truth
 * for the dropped-rows view and is cleared only by an explicit
 * operator action from that view — never by a load or a save.
 * Separate from the Sharafat 67 counter key; it never touches the id
 * counter.
 */
export const COMPLAINTS_DROPPED_KEY = 'sisp_complaints_dropped_v1';

/**
 * Sharafat 67 — monotonic complaint-id counter. The next number to issue
 * lives in its own key so an id is never re-issued after its record
 * drops out of the sanitized lists (malformed-row drop) or an older
 * backup is restored. The value is the NEXT number to issue (101 when
 * nothing was ever issued). It is never rewound: reads self-heal to
 * max(stored, max-over-list) and writes keep max(stored, written).
 */
export const COMPLAINTS_NEXT_ID_KEY = 'sisp_complaints_next_id_v1';

/** Sentinel customer id for main-line / zone-wide faults (no single customer). */
export const AREA_OUTAGE_CUSTOMER_ID = 'AREA_OUTAGE';

export const COMPLAINT_CATEGORIES = [
  'Fiber Cut',
  'Media Converter / Charger Off',
  'Fiber Splice Loss',
  'Router / Wi-Fi Config',
  'CAT6 / Connector Fault',
  'WAPDA / Power Outage',
  'Main Uplink / NayaPay Down',
  'Other'
];

export const COMPLAINT_STATUSES = ['Open', 'In Progress', 'Resolved'];

// Chief idea 2027-01-02: complaint band karte waqt asal wajah —
// ghar router/wiring, drop fiber, main fiber ya bijli. Sirf ye
// chaar code mehfooz hote hain (aggregate board ke liye); khaali =
// wajah darj nahi, andaza kabhi nahi.
export const COMPLAINT_FAULT_CAUSES = ['home', 'drop', 'main', 'power'];
export function canonicalComplaintFaultCause(value) {
  if (typeof value !== 'string') return '';
  const key = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const aliases = { home: 'home', homerouterwiring: 'home', routerwiring: 'home', ghar: 'home',
    drop: 'drop', dropfiber: 'drop', main: 'main', mainfiber: 'main',
    power: 'power', bijli: 'power', electricity: 'power' };
  return aliases[key] ?? '';
}

const PAKISTAN_TIME_ZONE = 'Asia/Karachi';
const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const ID_RE = /^CMP-(\d+)$/;
const TICKET_ID_RE = /^TKT-\d+$/;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Damaged-record guards (Customers next20): Urdu/Arabic digits fold to
// ASCII, bidi marks never make a second identity, and placeholder text
// ('N/A', 'not set', ...) is empty — never a customer, zone, or note.
function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g,
    (ch) => String(ch.charCodeAt(0) % 16));
}
function stripBidi(value) {
  return String(value).replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
const PLACEHOLDERS = new Set(['', 'n/a', 'na', 'not set', 'not-set', 'none',
  'null', 'undefined', '-', '--', '\u2014', 'unknown', 'tbd']);
function nameKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldDigits(stripBidi(String(value).normalize('NFKC')))
    .replace(/\u200B/g, ' ').replace(/[\u200C\u200D]/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
function cleanField(value) {
  if (typeof value !== 'string') return '';
  const clean = stripBidi(value).replace(/\s+/g, ' ').trim();
  return PLACEHOLDERS.has(nameKey(clean).replace(/\.+$/, '')) ? '' : clean;
}
function idKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldDigits(stripBidi(String(value))).replace(/\u200B/g, '').trim().toUpperCase();
}

function canonicalFrom(list, value) {
  const key = nameKey(value);
  if (!key) return null;
  return list.find((item) => nameKey(item) === key) ?? null;
}
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Canonical 'YYYY-MM-DDTHH:MM' for a real date/time, else ''. */
function validDateTime(value) {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(stripBidi(value)).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(folded);
  if (!match) return '';
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit ? folded : '';
}
/** Strict number: a finite number or numeric string (Urdu digits fold);
 *  null/''/true/[] are missing, never a fake 0 or 1. */
function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(stripBidi(value)).trim();
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? n : null;
}
function cleanCustomerId(value) {
  if (idKey(value) === AREA_OUTAGE_CUSTOMER_ID) return AREA_OUTAGE_CUSTOMER_ID;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const clean = stripBidi(String(value)).trim();
  return clean && !PLACEHOLDERS.has(nameKey(clean)) ? clean : null;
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

function zonedParts(date) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: PAKISTAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value])
  );
}

/** "YYYY-MM-DDTHH:MM" in Pakistan time — the datetime-local input format. */
export function pakistanDateTimeNow(referenceDate = new Date()) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const parts = zonedParts(date);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** YYYY-MM in Pakistan time. */
export function pakistanMonthNow(referenceDate = new Date()) {
  return pakistanDateTimeNow(referenceDate).slice(0, 7);
}

/**
 * Downtime in hours between reportedAt and resolvedAt, rounded to 2 decimals
 * (so 10:00 → 14:30 is exactly 4.5, never 4.499999). Returns null when either
 * endpoint is missing/invalid, 0 when resolved precedes reported.
 */
export function computeDowntimeHours(reportedAt, resolvedAt) {
  const from = validDateTime(reportedAt);
  const to = validDateTime(resolvedAt);
  if (!from || !to) return null;
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, Math.round(((end - start) / 3600000) * 100) / 100);
}

export function formatDowntimeHours(hours) {
  const n = strictNumber(hours);
  if (n === null || n < 0) return 'Not resolved yet';
  return `${n} h`;
}

/** Next ticket id: one above the highest existing CMP-N, starting at CMP-101. */
export function nextComplaintId(existing) {
  let max = 100;
  for (const entry of (Array.isArray(existing) ? existing : [])) {
    if (!entry || typeof entry !== 'object') continue;
    const match = idKey(entry.id).match(ID_RE);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `CMP-${max + 1}`;
}

function complaintNumberOf(value) {
  const match = idKey(value).match(ID_RE);
  return match ? Number(match[1]) : 0;
}

function maxComplaintNumber(list) {
  let max = 0;
  for (const entry of (Array.isArray(list) ? list : [])) {
    if (!entry || typeof entry !== 'object') continue;
    max = Math.max(max, complaintNumberOf(entry.id));
  }
  return max;
}

function defaultComplaintStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') return storage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  return null;
}

/** Stored next complaint number, or null when the key is absent/unreadable. Never throws. */
export function readComplaintCounter(storage) {
  try {
    const store = defaultComplaintStorage(storage);
    if (!store) return null;
    const n = strictNumber(store.getItem(COMPLAINTS_NEXT_ID_KEY));
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/**
 * Store the next complaint number, never rewinding: the stored value
 * stays max(stored, nextNumber). Returns the stored value, or null
 * without storage. Never throws.
 */
export function writeComplaintCounter(storage, nextNumber) {
  try {
    const store = defaultComplaintStorage(storage);
    if (!store) return null;
    const parsed = strictNumber(nextNumber);
    const n = parsed === null ? NaN : Math.floor(parsed);
    if (!Number.isFinite(n) || n <= 0) return readComplaintCounter(store);
    const kept = Math.max(readComplaintCounter(store) ?? 0, n);
    store.setItem(COMPLAINTS_NEXT_ID_KEY, String(kept));
    return kept;
  } catch {
    return null;
  }
}

/**
 * Next complaint number for a create: max(stored counter, max-over-list + 1, 101).
 * The list is the floor, so a lost counter save can never re-issue an id
 * that is still on a record (R11). Does not write.
 */
export function nextComplaintNumber(storage, existing) {
  return Math.max(readComplaintCounter(storage) ?? 0, maxComplaintNumber(existing) + 1, 101);
}

/**
 * Sharafat 67 D5(b) — one-time seed from the ledgers AND the reference
 * stores: ticket.complaintId + the ticket-side sync stamp
 * resolvedViaComplaintId, and complaintRef on follow-up / reopen /
 * escalation notes. Reference values are upper-cased before matching,
 * so a hand-edited lowercase ref still counts (the generator only ever
 * issues uppercase ids). A legacy id shaped like CMP-999 counts toward
 * max (R7). Pure: returns the next number to issue, never below 101.
 */
export function computeComplaintSeed(complaints, tickets, followups, reopenNotes, escalationNotes) {
  let max = Math.max(maxComplaintNumber(complaints), 100);
  for (const ticket of (Array.isArray(tickets) ? tickets : [])) {
    if (!ticket || typeof ticket !== 'object') continue;
    max = Math.max(max, complaintNumberOf(ticket.complaintId));
    max = Math.max(max, complaintNumberOf(ticket.resolvedViaComplaintId));
  }
  for (const notes of [followups, reopenNotes, escalationNotes]) {
    for (const note of (Array.isArray(notes) ? notes : [])) {
      if (!note || typeof note !== 'object') continue;
      max = Math.max(max, complaintNumberOf(note.complaintRef));
    }
  }
  return max + 1;
}

/**
 * Seed the counter once, when the key is absent. Later calls are no-ops
 * (the counter only moves forward via creates/restores). Returns the
 * seeded (or already stored) next number, or the list-derived value
 * without storage. Never throws.
 */
export function seedComplaintCounter(storage, complaints, tickets, followups, reopenNotes, escalationNotes) {
  const existing = readComplaintCounter(storage);
  if (existing !== null) return existing;
  const next = computeComplaintSeed(complaints, tickets, followups, reopenNotes, escalationNotes);
  writeComplaintCounter(storage, next);
  return next;
}

/**
 * Drops malformed complaint entries; keeps only known fields with safe
 * defaults so old records (missing new fields) never break the register.
 * Sharafat 68: the reporting twin — `dropped` holds the RAW rows the
 * sanitizer skipped, each with the rule that dropped it, so the owner
 * can still see what was lost. Rows only: repairs (unknown status /
 * category / dates) are the sanitizer working as designed, not drops.
 * ASYMMETRY with tickets: the register keeps ANY non-empty id — a
 * legacy id loads here where the same id is dropped by the ticket
 * sanitizer, so the view must show WHY each row dropped.
 */
export function sanitizeComplaintsWithReport(value) {
  if (!Array.isArray(value)) return { list: [], dropped: [] };
  const list = [];
  const dropped = [];
  const seenIds = new Map();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') { dropped.push({ raw: entry === undefined ? null : entry, reason: 'not a record' }); continue; }
    const id = stripBidi(cleanText(entry.id)).trim();
    if (!id || PLACEHOLDERS.has(nameKey(id))) { dropped.push({ raw: entry, reason: 'missing complaint id' }); continue; }
    // Conflicting duplicate ids: first row stays. Byte-identical
    // duplicates pass through so backup delta-merge can count them as
    // skippedDuplicates itself (SISP-102 pin).
    const status = canonicalFrom(COMPLAINT_STATUSES, entry.status) ?? 'Open';
    const reportedAt = validDateTime(entry.reportedAt);
    const resolvedAt = validDateTime(entry.resolvedAt);
    const downtime = strictNumber(entry.downtimeHours);
    const ticketMatch = /^TKT-(\d+)$/.exec(idKey(entry.resolvedViaTicketId));
    const ticketStamp = ticketMatch ? `TKT-${Number(ticketMatch[1])}` : '';
    const guardMatch = /^TKT-(\d+)@(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})$/.exec(idKey(entry.syncReopenGuard));
    const guardStamp = guardMatch && validDateTime(guardMatch[2]) ? `TKT-${Number(guardMatch[1])}@${guardMatch[2]}` : '';
    const row = {
      id,
      customerId: cleanCustomerId(entry.customerId),
      customerName: cleanField(entry.customerName),
      zone: cleanField(entry.zone),
      issueCategory: canonicalFrom(COMPLAINT_CATEGORIES, entry.issueCategory) ?? 'Other',
      reportedAt,
      resolvedAt,
      downtimeHours: downtime !== null && downtime >= 0 ? downtime : null,
      downtimeManual: entry.downtimeManual === true || entry.downtimeManual === 1
        || nameKey(entry.downtimeManual) === 'true',
      // SISP-84: stored priority — set to 'Urgent' at creation for
      // commercial_vip customers; legacy records load as 'Normal' (the
      // live SLA derivation can still raise an open VIP complaint).
      priority: nameKey(entry.priority) === 'urgent' ? 'Urgent' : 'Normal',
      status,
      resolutionNote: cleanField(entry.resolutionNote),
      // SISP-173: who resolved a ticket-less complaint directly
      // (free text; empty = not recorded). Inert when a SISP-12 ticket
      // links to this complaint — attribution then flows via the ticket.
      resolvedByLineman: cleanField(entry.resolvedByLineman),
      faultCause: canonicalComplaintFaultCause(entry.faultCause),
      // SISP-44: set only while this complaint's Resolved state was
      // produced by the ticket sync from that ticket (see header).
      resolvedViaTicketId: TICKET_ID_RE.test(ticketStamp) ? ticketStamp : '',
      // SISP-44: "TKT-NNN@<resolvedAt>" while this complaint stands
      // deliberately reopened against that exact ticket resolution —
      // the sync must not slam it shut again (see sync module header).
      syncReopenGuard: guardStamp,
      // SISP-104: post-repair check-in stamp ("YYYY-MM-DDTHH:MM" PKT)
      // or null when no check-in has been sent yet. Never erased by
      // status changes — see the header note.
      followUpSentAt: validDateTime(entry.followUpSentAt) || null,
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : ''
    };
    const seenRow = seenIds.get(idKey(id));
    if (seenRow !== undefined && seenRow !== JSON.stringify(row)) {
      dropped.push({ raw: entry, reason: 'duplicate complaint id' });
      continue;
    }
    seenIds.set(idKey(id), JSON.stringify(row));
    list.push(row);
  }
  return { list, dropped };
}

export function sanitizeComplaints(value) {
  return sanitizeComplaintsWithReport(value).list;
}

/** Reads complaint records; [] on missing/corrupt storage. */
export function loadComplaints(storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return [];
    const raw = store.getItem(COMPLAINTS_KEY);
    if (!raw) return [];
    return sanitizeComplaints(JSON.parse(raw));
  } catch {
    return [];
  }
}

/**
 * Sharafat 68 — the reporting load: the sanitized list, the raw rows
 * the sanitizer skipped (with the rule that dropped each), and whether
 * the whole store failed to parse. An empty store and a corrupt store
 * are no longer indistinguishable: corrupt JSON and non-array JSON
 * both report corrupt: true instead of silently returning []. The
 * existing loadComplaints keeps its signature and behaviour — only
 * the modal (and tests) use this variant.
 */
export function loadComplaintsWithReport(storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return { list: [], dropped: [], corrupt: false };
    const raw = store.getItem(COMPLAINTS_KEY);
    if (!raw) return { list: [], dropped: [], corrupt: false };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { list: [], dropped: [], corrupt: true };
    const { list, dropped } = sanitizeComplaintsWithReport(parsed);
    return { list, dropped, corrupt: false };
  } catch {
    return { list: [], dropped: [], corrupt: true };
  }
}

/** The preserved copy of dropped complaint rows ({ corrupt, dropped } | null). Never throws. */
export function readComplaintQuarantine(storage) {
  try {
    const store = defaultComplaintStorage(storage);
    if (!store) return null;
    const raw = store.getItem(COMPLAINTS_DROPPED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.dropped)) return null;
    return { corrupt: parsed.corrupt === true, dropped: parsed.dropped };
  } catch {
    return null;
  }
}

/**
 * Sharafat 68 — write the quarantine, but only when the preserved set
 * changed: renderList loads (and reports) several times per render, and
 * an unconditional write would rewrite the key on every open. A fresh
 * load that finds drops (or a corrupt store) OVERWRITES the quarantine
 * with the new set, so a second corruption never hides behind the
 * first. Returns the stored quarantine, or null without storage.
 * Never throws.
 */
export function writeComplaintQuarantine(storage, report) {
  try {
    const store = defaultComplaintStorage(storage);
    if (!store) return null;
    const next = { corrupt: report?.corrupt === true, dropped: Array.isArray(report?.dropped) ? report.dropped : [] };
    const serialized = JSON.stringify(next);
    if (store.getItem(COMPLAINTS_DROPPED_KEY) === serialized) return readComplaintQuarantine(store);
    store.setItem(COMPLAINTS_DROPPED_KEY, serialized);
    return next;
  } catch {
    return null;
  }
}

/**
 * Sharafat 68 — clear the preserved copy. The ONLY way the quarantine
 * goes away: an explicit operator action from the dropped-rows view.
 * The rows are already gone from the live store, so clearing drops
 * only the preserved copy. Returns false without storage. Never throws.
 */
export function clearComplaintQuarantine(storage) {
  try {
    const store = defaultComplaintStorage(storage);
    if (!store) return false;
    if (typeof store.removeItem === 'function') store.removeItem(COMPLAINTS_DROPPED_KEY);
    else store.setItem(COMPLAINTS_DROPPED_KEY, '');
    return true;
  } catch {
    return false;
  }
}

/** Persists complaint records; never throws. */
export function saveComplaints(complaints, storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return false;
    store.setItem(COMPLAINTS_KEY, JSON.stringify(Array.isArray(complaints) ? complaints : []));
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds a new complaint. Area outages pass customerId AREA_OUTAGE_CUSTOMER_ID
 * (customerName is stored as AREA_OUTAGE per spec; the UI renders it as
 * "Area outage"). reportedAt defaults to now and is editable afterwards.
 * Throws on a missing category or an area outage without a zone.
 */
export function createComplaint(input, existing, referenceDate = new Date(), storage) {
  const category = canonicalFrom(COMPLAINT_CATEGORIES, input?.issueCategory);
  if (!category) throw new Error('Pick an issue category for the complaint.');
  const isAreaOutage = idKey(input?.customerId) === AREA_OUTAGE_CUSTOMER_ID || input?.areaOutage === true;
  const zone = cleanField(input?.zone);
  if (isAreaOutage && !zone) throw new Error('An area outage needs a zone.');
  const reportedAt = validDateTime(input?.reportedAt) || pakistanDateTimeNow(referenceDate);
  // Sharafat 67: the id comes from the monotonic counter, not from
  // max-over-list — so a deleted (or sanitize-dropped) max id is never
  // re-issued. The counter is bumped here, at create time, before the
  // caller persists the record: a lost record save only skips a number,
  // and a lost counter save is healed by the list floor on the next
  // create (R11). Without storage (pure/test use) this is exactly
  // nextComplaintId(existing) — the counter is invisible.
  const store = defaultComplaintStorage(storage);
  const next = nextComplaintNumber(store, existing);
  if (store) writeComplaintCounter(store, next + 1);
  return {
    id: `CMP-${next}`,
    customerId: isAreaOutage ? AREA_OUTAGE_CUSTOMER_ID : cleanCustomerId(input?.customerId),
    customerName: isAreaOutage ? AREA_OUTAGE_CUSTOMER_ID : cleanField(input?.customerName),
    zone,
    issueCategory: category,
    reportedAt,
    resolvedAt: '',
    downtimeHours: null,
    downtimeManual: false,
    // SISP-84: the register modal passes priorityForNewQueueItem's
    // verdict, so a commercial_vip customer's complaint is born
    // 'Urgent'; any other explicit 'Urgent' request is honoured too.
    priority: nameKey(input?.priority) === 'urgent' ? 'Urgent' : 'Normal',
    status: 'Open',
    resolutionNote: cleanField(input?.resolutionNote),
    resolvedByLineman: '',
    faultCause: '',
    resolvedViaTicketId: '',
    syncReopenGuard: '',
    followUpSentAt: null,
    createdAt: new Date().toISOString()
  };
}

/** Display label for a complaint's customer: "Area outage · <zone>" for zone-wide faults. */
export function complaintCustomerLabel(complaint) {
  if (!complaint || typeof complaint !== 'object') return '';
  if (idKey(complaint.customerId) === AREA_OUTAGE_CUSTOMER_ID) {
    const zone = cleanField(complaint.zone);
    return zone ? `Area outage · ${zone}` : 'Area outage';
  }
  return cleanField(complaint.customerName) || 'Unknown customer';
}

/**
 * SISP-49: daisy-chain alert for one complaint, or null when no banner
 * should show. The banner exists to act on a LIVE fault, so it shows
 * only while the complaint is unresolved (Open / In Progress): a
 * resolved complaint's outage is over and there is nobody left to
 * notify. Area-outage records have no single feeder customer, and an
 * unknown customer id can have no traced dependents — both return null.
 * Read-only by construction (buildDaisyChainAlert never mutates), so
 * rendering a banner can never hide, merge, auto-close or otherwise
 * alter any complaint record.
 */
export function complaintDaisyChainAlert(customers, complaint) {
  if (!complaint || typeof complaint !== 'object') return null;
  if (canonicalFrom(COMPLAINT_STATUSES, complaint.status) === 'Resolved') return null;
  if (!cleanCustomerId(complaint.customerId) || idKey(complaint.customerId) === AREA_OUTAGE_CUSTOMER_ID) return null;
  return buildDaisyChainAlert(customers, cleanCustomerId(complaint.customerId));
}

/**
 * SISP-188: upstream feeder-chain check for one complaint, or null
 * when no banner should show. Same live-fault gate as SISP-49: the
 * banner exists to steer work on an UNRESOLVED complaint (check the
 * parent home first), so a resolved complaint's card stays quiet.
 * Area-outage records have no single customer chain, a customer fed
 * directly from the root has no ancestors, and an unknown customer id
 * has no traceable chain — all return null. The extras carry the two
 * complaint seams ({ complaints, tickets }); they default to empty,
 * in which case the chain still lists, just without warnings.
 * Read-only by construction (buildUpstreamChainCheck never mutates).
 */
export function complaintUpstreamChainAlert(customers, complaint, extras = {}) {
  if (!complaint || typeof complaint !== 'object') return null;
  if (canonicalFrom(COMPLAINT_STATUSES, complaint.status) === 'Resolved') return null;
  if (!cleanCustomerId(complaint.customerId) || idKey(complaint.customerId) === AREA_OUTAGE_CUSTOMER_ID) return null;
  const check = buildUpstreamChainCheck(customers, cleanCustomerId(complaint.customerId), extras);
  if (!check || check.count === 0) return null;
  return check;
}

/**
 * Applies a status change. Resolving auto-fills resolvedAt (now, unless
 * given) and auto-computes downtime unless a manual override is on record.
 * Reopening clears resolvedAt/downtime so the timeline restarts cleanly;
 * the resolution note is kept as history. Returns a NEW list.
 */
export function setComplaintStatus(list, id, status, options = {}) {
  const canonicalStatus = canonicalFrom(COMPLAINT_STATUSES, status);
  if (!canonicalStatus) throw new Error(`Unknown complaint status: ${status}.`);
  status = canonicalStatus;
  if (!options || typeof options !== 'object') options = {};
  const next = clone(Array.isArray(list) ? list : []);
  const entry = next.find((c) => c && idKey(c.id) === idKey(id) && idKey(id));
  if (!entry) throw new Error(`Complaint not found: ${id}.`);
  entry.status = status;
  if (status === 'Resolved') {
    // A direct resolution is a human decision, not a synced one: clear
    // the SISP-44 provenance stamp. The sync layer stamps it again
    // immediately after its own setComplaintStatus calls.
    entry.resolvedViaTicketId = '';
    entry.syncReopenGuard = '';
    if (validDateTime(options.resolvedAt)) entry.resolvedAt = validDateTime(options.resolvedAt);
    else if (!entry.resolvedAt) entry.resolvedAt = pakistanDateTimeNow(options.referenceDate);
    if (typeof options.resolutionNote === 'string') entry.resolutionNote = cleanField(options.resolutionNote);
    // SISP-173: the resolver's name can ride the resolve call (the
    // register card passes its inline "Resolved by" input). Ticket-sync
    // resolutions never pass it — a linked complaint attributes via the
    // ticket, so this field stays whatever it was (inert either way).
    if (typeof options.resolvedByLineman === 'string') entry.resolvedByLineman = cleanField(options.resolvedByLineman);
    if (typeof options.faultCause === 'string') entry.faultCause = canonicalComplaintFaultCause(options.faultCause);
    if (!entry.downtimeManual) {
      const computed = computeDowntimeHours(entry.reportedAt, entry.resolvedAt);
      if (computed !== null) entry.downtimeHours = computed;
    }
  } else {
    // Sharafat 66: ANY move out of Resolved clears the resolution
    // record — Open and In Progress alike. The old code cleared it
    // only for Open, so a complaint moved to In Progress kept its
    // resolvedAt, downtime and resolver, and a later re-resolve (no
    // explicit time) kept the stale stamp instead of stamping fresh.
    // Clearing downtimeManual too means the next real resolution
    // recomputes downtime from the new interval (D4).
    entry.resolvedAt = '';
    entry.downtimeHours = null;
    entry.downtimeManual = false;
    // SISP-173: reopening undoes the resolution, so its resolver goes too.
    entry.resolvedByLineman = '';
    entry.faultCause = '';
    // SISP-104: followUpSentAt is deliberately NOT cleared — the
    // check-in was really sent, and the stamp keeps this complaint
    // out of the post-repair queue even after a later re-resolution.
  }
  return next;
}

/**
 * Inline edits for reportedAt, resolvedAt, downtimeHours, resolutionNote,
 * resolvedByLineman, zone and category. Editing downtimeHours directly marks it a manual
 * override (later time edits no longer recompute it); editing a time
 * recomputes downtime for resolved complaints unless manually overridden.
 * Returns a NEW list.
 */
export function updateComplaint(list, id, patch) {
  const next = clone(Array.isArray(list) ? list : []);
  const entry = next.find((c) => c && idKey(c.id) === idKey(id) && idKey(id));
  if (!entry) throw new Error(`Complaint not found: ${id}.`);
  if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) return next;
  if (validDateTime(patch.reportedAt)) entry.reportedAt = validDateTime(patch.reportedAt);
  if (validDateTime(patch.resolvedAt)) entry.resolvedAt = validDateTime(patch.resolvedAt);
  if (typeof patch.resolutionNote === 'string') entry.resolutionNote = cleanField(patch.resolutionNote);
  if (typeof patch.resolvedByLineman === 'string') entry.resolvedByLineman = cleanField(patch.resolvedByLineman);
  if (typeof patch.faultCause === 'string') entry.faultCause = canonicalComplaintFaultCause(patch.faultCause);
  if (typeof patch.zone === 'string') entry.zone = cleanField(patch.zone);
  const patchedCategory = canonicalFrom(COMPLAINT_CATEGORIES, patch.issueCategory);
  if (patchedCategory) entry.issueCategory = patchedCategory;
  if (patch.downtimeHours !== undefined && patch.downtimeHours !== null && patch.downtimeHours !== '') {
    const n = strictNumber(patch.downtimeHours);
    if (n !== null && n >= 0) {
      entry.downtimeHours = Math.round(n * 100) / 100;
      entry.downtimeManual = true;
    }
  }
  if (entry.status === 'Resolved' && !entry.downtimeManual) {
    const computed = computeDowntimeHours(entry.reportedAt, entry.resolvedAt);
    if (computed !== null) entry.downtimeHours = computed;
  }
  return next;
}

/**
 * Register filters. Month matches the reported month (YYYY-MM); customer
 * matches customer id or name substring; category matches exactly; zone
 * matches through the canonical mohalla (Sharafat 72: rank-or-key, so
 * spelling variants fold together — THALI/THALII, Haweli/End Point,
 * Palaliya/PALALIYAA). Empty filter values mean "no filter".
 */
/**
 * Sharafat 72 — zone match key: two zone spellings match iff they are the
 * same mohalla. A ranked mohalla matches by its number in the fixed
 * numbered order (so THALI/THALII share #7 and Haweli/End Point share
 * #12); anything else matches by its canonical key (case/prefix/spacing
 * folded by canonicalMohalla). Null when the zone is blank.
 */
function zoneMatchKey(value) {
  const canon = canonicalMohalla(value);
  if (!canon) return null;
  return recoveryMohallaRank(value)?.number ?? canon.key;
}

export function filterComplaints(list, filters = {}) {
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) filters = {};
  const monthRaw = foldDigits(stripBidi(String(filters.month || ''))).trim();
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(monthRaw);
  const month = monthMatch && Number(monthMatch[2]) >= 1 && Number(monthMatch[2]) <= 12 ? monthRaw : '';
  const status = canonicalFrom(COMPLAINT_STATUSES, filters.status) ?? '';
  const customer = cleanField(filters.customer);
  const zone = cleanField(filters.zone);
  const category = canonicalFrom(COMPLAINT_CATEGORIES, filters.category) ?? '';
  return (Array.isArray(list) ? list : []).filter((c) => {
    if (!c || typeof c !== 'object') return false;
    if (month && validDateTime(c.reportedAt).slice(0, 7) !== month) return false;
    if (status && canonicalFrom(COMPLAINT_STATUSES, c.status) !== status) return false;
    if (customer && idKey(c.customerId) !== idKey(customer) && !nameKey(c.customerName).includes(nameKey(customer))) return false;
    if (zone && zoneMatchKey(cleanField(c.zone)) !== zoneMatchKey(zone)) return false;
    if (category && canonicalFrom(COMPLAINT_CATEGORIES, c.issueCategory) !== category) return false;
    return true;
  });
}

/** Dashboard summary: open/in-progress/resolved counts + downtime totals. */
export function buildComplaintSummary(list, referenceDate = new Date()) {
  const seenSummaryIds = new Set();
  const all = sanitizeComplaints(Array.isArray(list) ? list : [])
    .filter((c) => (seenSummaryIds.has(idKey(c.id)) ? false : seenSummaryIds.add(idKey(c.id))));
  const month = pakistanMonthNow(referenceDate);
  const thisMonth = all.filter((c) => c.reportedAt.slice(0, 7) === month);
  const sumDowntime = (rows) => rows.reduce((sum, c) => sum + (c.downtimeHours ?? 0), 0);
  return {
    month,
    total: all.length,
    open: all.filter((c) => c.status === 'Open').length,
    inProgress: all.filter((c) => c.status === 'In Progress').length,
    resolved: all.filter((c) => c.status === 'Resolved').length,
    thisMonthCount: thisMonth.length,
    thisMonthDowntime: Math.round(sumDowntime(thisMonth) * 100) / 100,
    totalDowntime: Math.round(sumDowntime(all) * 100) / 100
  };
}

/** Zones for the register filters: customer zones + known Shahdara zones, deduped. */
/**
 * Sharafat 72 — zones offered by the complaint filter (and the add-form
 * zone datalist, which shares this list): the 12 numbered mohallas
 * always, plus zones actually in use on a customer or a complaint,
 * deduped by zone match key and shown by canonical label when the zone
 * has a canonical home, raw spelling otherwise. The old 5-entry seed
 * list is gone: it offered zones that match nothing (Chandall appears
 * nowhere in the seeded lists; Palaliya is a misspelling of PALALIYAA;
 * Shahdara Town is generic). A stored zone that is actually in use
 * still appears — even Chandall or Shahdara Town — because the rule
 * is "in use", not "canonical only". Complaints live in the ledger,
 * not app state, so callers pass them as the second argument.
 */
export function collectComplaintZones(state, complaints = []) {
  const byKey = new Map();
  for (const row of RECOVERY_MOHALLA_ORDER) {
    byKey.set(row.number, canonicalMohalla(row.label)?.label ?? row.label);
  }
  const addZone = (raw) => {
    const zone = cleanField(raw);
    if (!zone) return;
    const key = zoneMatchKey(zone);
    if (!byKey.has(key)) byKey.set(key, canonicalMohalla(zone)?.label ?? zone);
  };
  for (const customer of (state && Array.isArray(state.customers) ? state.customers : [])) addZone(customer?.zone);
  for (const complaint of (Array.isArray(complaints) ? complaints : [])) addZone(complaint?.zone);
  return [...byKey.values()].sort(compareMohallaAreas);
}

/**
 * Wires the complaint register modal (dialog in index.html). Pure logic
 * lives above; this controller only renders and persists via load/save
 * + the app's onComplaintsChanged callback (dashboard + profile refresh).
 */
export function setupComplaintRegisterModal(getState, { onComplaintsChanged, onToast, getTicketLink, onAssignTicket, onLaunchOutageAlerts, getRootCauseAdvice, getFixCollect, onResolveAndCollect, getBulkAssignInfo, onBulkAssignTickets, getTickets } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('complaintRegisterModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  const filters = { month: '', status: '', customer: '', zone: '', category: '' };
  // Sharafat 68 — whether the dropped-rows view is expanded. Closure
  // state: renderList re-renders the banner on every call, so the open
  // state has to live here, not in the banner element.
  let droppedViewOpen = false;

  /** A raw dropped row as display text (capped — a hand-edited row can be huge). */
  function droppedRawText(raw) {
    let text;
    try {
      text = JSON.stringify(raw) ?? 'null';
    } catch {
      text = String(raw);
    }
    return text.length > 500 ? `${text.slice(0, 500)}…` : text;
  }

  /**
   * Sharafat 68 — the dropped-records banner element, built dynamically
   * (the 63 precedent) so index.html stays untouched. It lives OUTSIDE
   * the list element, before it, because renderList rewrites the list
   * innerHTML on every call. Created once; the click listener survives
   * the innerHTML rewrites below (delegation on the container).
   */
  function droppedBannerEl() {
    let el = $('complaintRegisterDroppedBanner');
    if (el) return el;
    const listEl = $('complaintRegisterList');
    if (!listEl || !listEl.parentNode || typeof document === 'undefined') return null;
    el = document.createElement('div');
    el.id = 'complaintRegisterDroppedBanner';
    listEl.parentNode.insertBefore(el, listEl);
    el.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-dropped-action]');
      if (!btn) return;
      if (btn.dataset.droppedAction === 'view') {
        droppedViewOpen = !droppedViewOpen;
        renderList();
      } else if (btn.dataset.droppedAction === 'clear') {
        // The ONLY way the quarantine goes away: the operator clears
        // the preserved copy from this view. The rows are already gone
        // from the live store — clearing drops only the saved copy.
        clearComplaintQuarantine();
        droppedViewOpen = false;
        renderList();
      }
    });
    return el;
  }

  /**
   * Sharafat 68 — render the banner for a dropped-records report
   * ({ corrupt, dropped } | null). No report → the banner is hidden.
   * A corrupt store gets the whole-store failure banner (no rows to
   * show, nothing to clear — the store is still broken, so the banner
   * returns on the next load until the store itself is fixed). Per-row
   * drops get the count + the view path; the view lists the RAW rows
   * with the rule that dropped each, every field escaped.
   */
  function renderDroppedBanner(droppedReport) {
    const banner = droppedBannerEl();
    if (!banner) return;
    if (!droppedReport || (!droppedReport.corrupt && droppedReport.dropped.length === 0)) {
      banner.innerHTML = '';
      banner.style.display = 'none';
      return;
    }
    banner.style.display = '';
    if (droppedReport.corrupt) {
      banner.innerHTML = `<div class="complaint-upchain-banner complaint-upchain-banner-warn" role="alert">
        <div class="complaint-upchain-title">⚠️ The complaint store could not be read</div>
        <p class="complaint-upchain-body">The saved complaint data is damaged, so no complaints are shown. Restore a backup to recover them.</p>
      </div>`;
      return;
    }
    const count = droppedReport.dropped.length;
    const rowsHtml = droppedViewOpen
      ? `<ul class="complaint-chain-list">${droppedReport.dropped.map((entry) => `<li><strong>${escapeHtml(entry.reason || 'could not be read')}</strong><span>${escapeHtml(droppedRawText(entry.raw))}</span></li>`).join('')}</ul>
        <p class="complaint-upchain-body">These records are already gone from the complaint list — clearing removes only this saved copy.</p>
        <button type="button" class="secondary-button" data-dropped-action="clear">Clear saved copy</button>`
      : '';
    banner.innerHTML = `<div class="complaint-upchain-banner complaint-upchain-banner-warn" role="alert">
      <div class="complaint-upchain-title">⚠️ ${count} record${count === 1 ? '' : 's'} could not be read</div>
      <p class="complaint-upchain-body">Some saved complaints were damaged and are not shown in the list. The damaged rows are kept here so they can still be checked.</p>
      <button type="button" class="secondary-button" data-dropped-action="view">${droppedViewOpen ? 'Hide dropped rows' : 'View dropped rows'}</button>
      ${rowsHtml}
    </div>`;
  }

  function customerOptions() {
    const state = getState() || { customers: [] };
    return (Array.isArray(state.customers) ? state.customers : [])
      .filter((c) => c && !c.archived)
      .map((c) => ({ id: c.id, label: `#${c.customerNumber ?? ''} ${c.name || ''}`.trim() }));
  }

  function refreshFilterSelects() {
    const state = getState() || { customers: [] };
    const zones = collectComplaintZones(state, loadComplaints());
    const zoneFilter = $('complaintFilterZone');
    if (zoneFilter) {
      const prev = filters.zone;
      zoneFilter.innerHTML = '<option value="">All zones</option>' + zones.map((z) => `<option value="${escapeHtml(z)}">${escapeHtml(z)}</option>`).join('');
      zoneFilter.value = zones.includes(prev) ? prev : '';
      filters.zone = zoneFilter.value;
    }
    const customerFilter = $('complaintFilterCustomer');
    if (customerFilter) {
      const prev = filters.customer;
      customerFilter.innerHTML = '<option value="">All customers</option><option value="' + AREA_OUTAGE_CUSTOMER_ID + '">Area outage (zone-wide)</option>' + customerOptions().map((c) => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.label)}</option>`).join('');
      customerFilter.value = prev;
      filters.customer = customerFilter.value;
    }
    const zoneList = $('complaintZoneOptions');
    if (zoneList) zoneList.innerHTML = zones.map((z) => `<option value="${escapeHtml(z)}">`).join('');
    const addCustomer = $('complaintAddCustomer');
    if (addCustomer) {
      const prev = addCustomer.value;
      addCustomer.innerHTML = '<option value="">Select customer…</option><option value="' + AREA_OUTAGE_CUSTOMER_ID + '">Area outage (zone-wide fault)</option>' + customerOptions().map((c) => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.label)}</option>`).join('');
      if ([...addCustomer.options].some((o) => o.value === prev)) addCustomer.value = prev;
    }
  }

  function statusButtons(complaint, fixCollect = null) {
    // SISP-163: when the host reports money still due for this customer,
    // offer the combined Fix & Collect action next to the plain resolve.
    // The host performs resolve → Quick Collect (see app.js); without a
    // host callback the button never renders.
    const collectBtn = fixCollect && typeof onResolveAndCollect === 'function'
      ? `<button type="button" class="primary-button complaint-status-btn" data-complaint-action="resolve-collect" data-complaint-id="${escapeHtml(complaint.id)}">${escapeHtml(t('fcx_resolve_collect_btn'))}</button>`
      : '';
    if (complaint.status === 'Open') {
      return `<button type="button" class="secondary-button complaint-status-btn" data-complaint-action="start" data-complaint-id="${escapeHtml(complaint.id)}">Start work</button><button type="button" class="primary-button complaint-status-btn" data-complaint-action="resolve" data-complaint-id="${escapeHtml(complaint.id)}">Mark resolved</button>${collectBtn}`;
    }
    if (complaint.status === 'In Progress') {
      return `<button type="button" class="primary-button complaint-status-btn" data-complaint-action="resolve" data-complaint-id="${escapeHtml(complaint.id)}">Mark resolved</button>${collectBtn}<button type="button" class="secondary-button complaint-status-btn" data-complaint-action="reopen" data-complaint-id="${escapeHtml(complaint.id)}">Reopen</button>`;
    }
    return `<button type="button" class="secondary-button complaint-status-btn" data-complaint-action="reopen" data-complaint-id="${escapeHtml(complaint.id)}">Reopen</button>`;
  }

  // SISP-188: shared markup for the upstream feeder-chain banner —
  // used on complaint cards and as the add form's live preview. The
  // neutral variant just lists the chain; when an ancestor already has
  // an open complaint the banner turns amber, becomes an alert, and
  // names each open record (id · recorded label · status).
  function upstreamChainBannerHtml(check) {
    const warn = check.hasOpenUpstreamComplaint;
    const rows = check.ancestors.map((entry) => {
      const home = entry.customer;
      const meta = [cleanText(home.mohalla), cleanText(home.fiberZone)].filter(Boolean).join(' · ') || t('cmp_chain_no_area');
      const number = home.customerNumber === null || home.customerNumber === undefined || home.customerNumber === '' ? '' : ` #${home.customerNumber}`;
      return `<li><strong>${escapeHtml(cleanText(home.name) || 'Unknown')}${escapeHtml(number)}</strong><span>${escapeHtml(meta)}</span></li>`;
    }).join('');
    const warnings = warn ? check.warnings.map((w) => {
      const detail = [w.issue.id, w.issue.label, w.issue.status].filter(Boolean).join(' · ');
      return `<p class="complaint-upchain-warning">⚠️ ${escapeHtml(t('cmp_upchain_warn', null, { name: cleanText(w.customer.name) || 'Unknown', detail }))}</p>`;
    }).join('') : '';
    return `
        <div class="complaint-upchain-banner${warn ? ' complaint-upchain-banner-warn' : ''}"${warn ? ' role="alert"' : ''}>
          <div class="complaint-upchain-title">⬆️ ${escapeHtml(t('cmp_upchain_title'))}</div>
          <p class="complaint-upchain-body">${escapeHtml(t('cmp_upchain_body'))}</p>
          <ul class="complaint-chain-list complaint-upchain-list">
            ${rows}
          </ul>
          ${warnings}
        </div>`;
  }

  // SISP-188: the add form's parent check — while a complaint is being
  // logged, show the selected customer's feeder chain (and any open
  // complaint above it) before the record is even saved. No customer
  // (or the area-outage sentinel, which has no single chain) clears it.
  function renderAddUpstreamPreview() {
    const previewEl = $('complaintAddUpstreamPreview');
    if (!previewEl) return;
    const customerId = $('complaintAddCustomer')?.value || '';
    if (!customerId || customerId === AREA_OUTAGE_CUSTOMER_ID) {
      previewEl.innerHTML = '';
      return;
    }
    const state = getState() || { customers: [] };
    const check = buildUpstreamChainCheck(
      Array.isArray(state.customers) ? state.customers : [],
      customerId,
      { complaints: loadComplaints(), tickets: typeof getTickets === 'function' ? (getTickets() || []) : [] }
    );
    previewEl.innerHTML = check && check.count > 0 ? upstreamChainBannerHtml(check) : '';
  }

  // SISP-177: the bulk-assign bar (static shell in index.html) is
  // filled from the host's live info — how many open complaints still
  // have no ticket, and the technician names recorded so far. Without
  // the host callbacks the bar stays hidden, like the per-card assign
  // controls. Shown above the filters, independent of them: the count
  // always describes the whole register, not the filtered view.
  function renderBulkBar() {
    const bar = $('complaintBulkAssignBar');
    if (!bar) return;
    if (typeof onBulkAssignTickets !== 'function' || typeof getBulkAssignInfo !== 'function') {
      bar.hidden = true;
      return;
    }
    const info = getBulkAssignInfo() || { count: 0, technicians: [] };
    bar.hidden = false;
    const countEl = $('complaintBulkAssignCount');
    if (countEl) countEl.textContent = t('cmp_bulk_count', null, { count: info.count || 0 });
    const btn = $('complaintBulkAssignBtn');
    if (btn) {
      btn.textContent = t('cmp_bulk_assign_btn');
      btn.disabled = !(info.count > 0);
    }
    const input = $('complaintBulkAssignTechnician');
    if (input) input.placeholder = t('cmp_link_technician_ph');
    const list = $('complaintTechnicianOptions');
    if (list) {
      list.innerHTML = (Array.isArray(info.technicians) ? info.technicians : [])
        .map((name) => `<option value="${escapeHtml(name)}">`).join('');
    }
  }

  function renderList() {
    const listEl = $('complaintRegisterList');
    if (!listEl) return;
    renderBulkBar();
    // Sharafat 68 — the load report drives the dropped-records banner.
    // A fresh load that finds dropped rows (or a corrupt store) writes
    // the quarantine AT LOAD TIME, before any save inside the modal can
    // delete the evidence; the banner then shows the quarantine's count
    // when one exists, else the fresh-load count — so the evidence
    // survives the first save and the reload after it.
    const report = loadComplaintsWithReport();
    if (report.dropped.length > 0 || report.corrupt) writeComplaintQuarantine(undefined, report);
    const quarantine = readComplaintQuarantine();
    const droppedReport = quarantine
      ?? (report.dropped.length > 0 || report.corrupt ? { corrupt: report.corrupt, dropped: report.dropped } : null);
    const allComplaints = report.list;
    const allTickets = typeof getTickets === 'function' ? (getTickets() || []) : [];
    const rows = filterComplaints(allComplaints, filters);
    const summaryEl = $('complaintRegisterSummaryLine');
    if (summaryEl) {
      const droppedSuffix = droppedReport && droppedReport.dropped.length > 0
        ? ` · ${droppedReport.dropped.length} record${droppedReport.dropped.length === 1 ? '' : 's'} could not be read`
        : '';
      const corruptSuffix = droppedReport && droppedReport.corrupt ? ' · complaint store could not be read' : '';
      summaryEl.textContent = rows.length === 0
        ? `No complaints match these filters.${droppedSuffix}${corruptSuffix}`
        : `${rows.length} complaint${rows.length === 1 ? '' : 's'} · ${rows.filter((c) => c.status === 'Open').length} open · ${rows.filter((c) => c.status === 'In Progress').length} in progress · ${rows.filter((c) => c.status === 'Resolved').length} resolved${droppedSuffix}${corruptSuffix}`;
    }
    renderDroppedBanner(droppedReport);
    if (rows.length === 0) {
      // Sharafat 68 — the empty state used to LIE: a corrupt store
      // showed "No complaints recorded yet". The failure banner
      // REPLACES the empty state, and an all-dropped store says so.
      listEl.innerHTML = droppedReport && droppedReport.corrupt
        ? '<p class="complaint-register-empty">The complaint store could not be read. Restore a backup to recover the complaints.</p>'
        : droppedReport && droppedReport.dropped.length > 0
          ? '<p class="complaint-register-empty">No readable complaints. Some records could not be read — see the notice above.</p>'
          : '<p class="complaint-register-empty">No complaints recorded yet. Add the first one above.</p>';
      return;
    }
    const state = getState() || { customers: [] };
    const allCustomers = Array.isArray(state.customers) ? state.customers : [];
    // SISP-84: base order stays newest-reported first; the SLA pass
    // then pins open commercial_vip complaints to the top (stable —
    // residential and resolved rows keep their relative order).
    const sorted = sortQueueBySla(
      [...rows].sort((a, b) => String(b.reportedAt || '').localeCompare(String(a.reportedAt || ''))),
      allCustomers
    );
    listEl.innerHTML = sorted.map((c) => {
      // SISP-84: SLA badges — only while the complaint is open and its
      // customer is commercial_vip (derived live on every render).
      const slaBadges = isSlaPinned(c, allCustomers)
        ? `<span class="ticket-priority-badge ticket-priority-urgent">${escapeHtml(effectiveQueuePriority(c, allCustomers))}</span><span class="sla-vip-badge">${escapeHtml(t('sla_vip_badge'))}</span><span class="sla-badge">${escapeHtml(t('sla_hours_badge'))}</span>`
        : '';
      // SISP-49: daisy-chain alert banner — when this complaint's
      // customer feeds downstream homes, list every affected home and
      // offer the 1-tap bulk WhatsApp outage launch. Purely additive:
      // it renders from live data and never touches the record.
      // SISP-123: root-cause banner — when this complaint's category has
      // repeated for the customer within 60 days (register + standalone
      // tickets, SISP-44 pairs counted once), show the permanent-fix
      // prescription. Advice is derived by the host callback; without it
      // (or for area-outage rows) no banner renders. Read-only.
      const rcaBanner = c.customerId !== AREA_OUTAGE_CUSTOMER_ID && typeof getRootCauseAdvice === 'function'
        ? rootCauseBannerHtml((getRootCauseAdvice(c.customerId) || []).filter((entry) => entry.group === complaintFaultGroup(c)))
        : '';
      const chainAlert = complaintDaisyChainAlert(allCustomers, c);
      const chainBanner = chainAlert ? `
        <div class="complaint-chain-banner" role="alert">
          <div class="complaint-chain-title">⚡ ${escapeHtml(t('cmp_chain_title'))}</div>
          <p class="complaint-chain-body">${escapeHtml(t('cmp_chain_body', null, { count: chainAlert.count }))}</p>
          <ul class="complaint-chain-list">
            ${chainAlert.impacted.map((entry) => {
              const home = entry.customer;
              const meta = [cleanText(home.mohalla), cleanText(home.fiberZone)].filter(Boolean).join(' · ') || t('cmp_chain_no_area');
              return `<li><strong>${escapeHtml(cleanText(home.name) || 'Unknown')}</strong><span>${escapeHtml(meta)}</span></li>`;
            }).join('')}
          </ul>
          <button type="button" class="primary-button complaint-status-btn" data-complaint-action="notify-chain" data-complaint-id="${escapeHtml(c.id)}">${escapeHtml(t('cmp_chain_notify_btn'))}</button>
        </div>` : '';
      // SISP-188: upstream feeder-chain banner — the reverse of the
      // SISP-49 alert above. When this complaint's customer is fed
      // through other homes, list the chain and warn if a feeder home
      // already has an open complaint: the fault may live up there.
      // Purely additive and read-only, like the SISP-49 banner.
      const upCheck = complaintUpstreamChainAlert(allCustomers, c, { complaints: allComplaints, tickets: allTickets });
      const upBanner = upCheck ? upstreamChainBannerHtml(upCheck) : '';
      // SISP-44: linked-ticket line, or the 1-click assign controls when
      // no ticket is linked yet (host callbacks supplied by app.js).
      const link = typeof getTicketLink === 'function' ? getTicketLink(c.id) : null;
      const ticketLine = link
        ? `<p><span>${escapeHtml(t('cmp_link_ticket_label'))}</span><strong>${escapeHtml(link.id)} · ${escapeHtml(link.status)}</strong></p>`
        : '';
      // SISP-177: material badge — the displayed linked ticket is
      // resolved and its SISP-42 stock deductions were consumed, so
      // show the recorded materials (display-only, from the summary).
      const materialLine = link && link.materialBadge
        ? `<p class="complaint-material-line"><span>${escapeHtml(t('cmp_materials_badge', null, { items: link.materialBadge.items.join(', ') }))}</span></p>`
        : '';
      // Assign stays available when the only linked ticket is already
      // resolved: idempotency reuses open/in-progress tickets only, so
      // a resolved link must never block a fresh ticket for the same
      // complaint (assignTicketForComplaint creates a new one then).
      const assignControls = (!link || link.status === 'Resolved') && typeof onAssignTicket === 'function'
        ? `<input class="form-input complaint-assign-input" type="text" data-assign-technician="${escapeHtml(c.id)}" placeholder="${escapeHtml(t('cmp_link_technician_ph'))}" aria-label="${escapeHtml(t('cmp_link_technician_ph'))}"><button type="button" class="secondary-button complaint-status-btn" data-complaint-action="assign" data-complaint-id="${escapeHtml(c.id)}">${escapeHtml(t('cmp_link_assign_btn'))}</button>`
        : '';
      // SISP-163: Fix & Collect badge — the host derives the customer's
      // outstanding from the billing engine; the badge renders only for
      // an unresolved complaint whose customer still owes money.
      const fixCollect = c.status !== 'Resolved' && typeof getFixCollect === 'function'
        ? getFixCollect(c.customerId)
        : null;
      const fixBadge = fixCollect && fixCollect.badgeHtml
        ? `<p class="complaint-fix-collect-row">${fixCollect.badgeHtml}</p>`
        : '';
      return `
      <article class="complaint-register-card" data-complaint-id="${escapeHtml(c.id)}">
        <header class="complaint-register-head">
          <strong>${escapeHtml(c.id)}</strong>
          <span class="complaint-status-badge complaint-status-${c.status === 'Resolved' ? 'resolved' : c.status === 'In Progress' ? 'progress' : 'open'}">${escapeHtml(c.status)}</span>
          ${slaBadges}
        </header>
        <p><span>Customer</span><strong>${escapeHtml(complaintCustomerLabel(c))}</strong></p>
        <p><span>Zone</span><strong>${escapeHtml(c.zone || 'Not set')}</strong></p>
        <p><span>Issue</span><strong>${escapeHtml(c.issueCategory)}</strong></p>
        ${fixBadge}
        ${chainBanner}
        ${upBanner}
        ${rcaBanner}
        ${ticketLine}
        ${materialLine}
        <p><span>Reported</span><input class="form-input complaint-inline-input" type="datetime-local" data-complaint-field="reportedAt" data-complaint-id="${escapeHtml(c.id)}" value="${escapeHtml(c.reportedAt || '')}" aria-label="Reported at"></p>
        <p><span>Resolved</span><input class="form-input complaint-inline-input" type="datetime-local" data-complaint-field="resolvedAt" data-complaint-id="${escapeHtml(c.id)}" value="${escapeHtml(c.resolvedAt || '')}" aria-label="Resolved at" ${c.status !== 'Resolved' ? 'disabled' : ''}></p>
        <p><span>Downtime</span><span class="complaint-downtime-wrap"><input class="form-input complaint-inline-input complaint-downtime-input" type="number" min="0" step="0.25" data-complaint-field="downtimeHours" data-complaint-id="${escapeHtml(c.id)}" value="${c.downtimeHours === null || c.downtimeHours === undefined ? '' : escapeHtml(String(c.downtimeHours))}" placeholder="auto" aria-label="Downtime hours"><small>h${c.downtimeManual ? ' (manual)' : ''}</small></span></p>
        <p><span>Fix note</span><input class="form-input complaint-inline-input" type="text" data-complaint-field="resolutionNote" data-complaint-id="${escapeHtml(c.id)}" value="${escapeHtml(c.resolutionNote || '')}" placeholder="Permanent fix…" aria-label="Resolution note"></p>
        <p><span>${escapeHtml(t('cmp_resolved_by_label'))}</span><input class="form-input complaint-inline-input" type="text" data-complaint-field="resolvedByLineman" data-complaint-id="${escapeHtml(c.id)}" value="${escapeHtml(c.resolvedByLineman || '')}" placeholder="—" aria-label="${escapeHtml(t('cmp_resolved_by_label'))}"></p>
        <p><span>${escapeHtml(t('faultcause_label'))}</span><select class="form-input complaint-inline-input" data-complaint-field="faultCause" data-complaint-id="${escapeHtml(c.id)}" aria-label="${escapeHtml(t('faultcause_label'))}"><option value=""${!c.faultCause ? ' selected' : ''}>${escapeHtml(t('faultcause_not_recorded'))}</option>${COMPLAINT_FAULT_CAUSES.map((cause) => `<option value="${cause}"${c.faultCause === cause ? ' selected' : ''}>${escapeHtml(t(`faultcause_${cause}`))}</option>`).join('')}</select></p>
        <div class="complaint-register-actions">${statusButtons(c, fixCollect)}${assignControls}</div>
      </article>`;
    }).join('');
  }

  function persist(next) {
    saveComplaints(next);
    if (onComplaintsChanged) onComplaintsChanged(next);
  }

  function renderAll() {
    refreshFilterSelects();
    renderList();
    renderAddUpstreamPreview();
  }

  const filterIds = {
    month: 'complaintFilterMonth',
    status: 'complaintFilterStatus',
    customer: 'complaintFilterCustomer',
    zone: 'complaintFilterZone',
    category: 'complaintFilterCategory'
  };
  for (const [key, id] of Object.entries(filterIds)) {
    const el = $(id);
    if (el) el.addEventListener('change', () => { filters[key] = el.value || ''; renderList(); });
  }
  const clearBtn = $('complaintFilterClearBtn');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    Object.assign(filters, { month: '', status: '', customer: '', zone: '', category: '' });
    for (const [key, id] of Object.entries(filterIds)) {
      const el = $(id);
      if (el) el.value = '';
    }
    renderList();
  });

  // SISP-188: the parent check follows the add form's customer pick.
  const addCustomerSelect = $('complaintAddCustomer');
  if (addCustomerSelect) addCustomerSelect.addEventListener('change', renderAddUpstreamPreview);

  // SISP-177: 1-click bulk assign. Like the per-card assign, there is
  // no separate confirm step — the bar itself shows the live count it
  // will act on before the click. The host creates one linked ticket
  // per open unlinked complaint via the single-assign seam.
  const bulkBtn = $('complaintBulkAssignBtn');
  if (bulkBtn) bulkBtn.addEventListener('click', () => {
    const input = $('complaintBulkAssignTechnician');
    const technician = input ? input.value.trim() : '';
    if (!technician) { onToast && onToast(t('cmp_link_technician_required')); return; }
    try {
      const result = typeof onBulkAssignTickets === 'function' ? onBulkAssignTickets(technician) : null;
      if (result && result.count > 0) {
        onToast && onToast(t('cmp_bulk_assigned_toast', null, { count: result.count, technician }));
        if (input) input.value = '';
      }
      renderList();
    } catch (error) {
      onToast && onToast(error && error.message ? error.message : 'Tickets could not be assigned.');
    }
  });

  const addForm = $('complaintAddForm');
  if (addForm) addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const state = getState() || { customers: [] };
    const customerId = $('complaintAddCustomer')?.value || '';
    if (!customerId) { onToast && onToast('Select a customer or area outage first.'); return; }
    const customer = (Array.isArray(state.customers) ? state.customers : []).find((c) => String(c.id) === String(customerId));
    try {
      const next = [...loadComplaints(), createComplaint({
        customerId,
        customerName: customer ? customer.name : '',
        zone: $('complaintAddZone')?.value || (customer ? customer.zone : ''),
        issueCategory: $('complaintAddCategory')?.value || '',
        reportedAt: $('complaintAddReportedAt')?.value || '',
        // SISP-84: a commercial_vip customer's complaint is born Urgent.
        priority: priorityForNewQueueItem(customer),
        resolutionNote: $('complaintAddNote')?.value || ''
      }, loadComplaints())];
      persist(next);
      onToast && onToast(`Complaint ${next[next.length - 1].id} recorded.`);
      addForm.reset();
      renderAddUpstreamPreview();
      const reportedInput = $('complaintAddReportedAt');
      if (reportedInput) reportedInput.value = pakistanDateTimeNow();
      renderList();
    } catch (error) {
      onToast && onToast(error && error.message ? error.message : 'Complaint could not be recorded.');
    }
  });

  const listEl = $('complaintRegisterList');
  if (listEl) {
    listEl.addEventListener('click', (event) => {
      const btn = event.target.closest('.complaint-status-btn');
      if (!btn) return;
      const id = btn.dataset.complaintId;
      const action = btn.dataset.complaintAction;
      if (action === 'notify-chain') {
        // SISP-49: 1-tap launch of the bulk WhatsApp outage
        // notifications for this complaint's downstream homes. The host
        // opens the SISP-7 outage tool prefilled with the feeder
        // customer; without a host callback, fall back to copying the
        // ready-to-send message list so the button never dead-ends.
        const complaint = loadComplaints().find((c) => c.id === id);
        if (!complaint) return;
        if (typeof onLaunchOutageAlerts === 'function') {
          onLaunchOutageAlerts(complaint.customerId, id);
          return;
        }
        const st = getState() || { customers: [] };
        const queue = buildOutageQueue(Array.isArray(st.customers) ? st.customers : [], complaint.customerId, { templates: getWaTemplates() });
        const text = buildOutageQueueText(queue);
        (async () => {
          try {
            await navigator.clipboard.writeText(text);
            onToast && onToast(t('cmp_chain_copied_toast', null, { count: queue ? queue.impacted.length : 0 }));
          } catch {
            onToast && onToast(t('cmp_chain_copy_failed_toast'));
          }
        })();
        return;
      }
      if (action === 'assign') {
        // SISP-44: 1-click "Assign Lineman Ticket" — the host (app.js)
        // creates the linked ticket via complaint-ticket-sync.js.
        const input = listEl.querySelector(`[data-assign-technician="${CSS.escape(id)}"]`);
        const technician = input ? input.value.trim() : '';
        if (!technician) { onToast && onToast(t('cmp_link_technician_required')); return; }
        try {
          const result = typeof onAssignTicket === 'function' ? onAssignTicket(id, technician) : null;
          if (result && result.ticket) {
            onToast && onToast(result.created
              ? t('cmp_link_assigned_toast', null, { ticket: result.ticket.id, complaint: id })
              : t('cmp_link_exists_toast', null, { ticket: result.ticket.id, complaint: id }));
          }
          renderList();
        } catch (error) {
          onToast && onToast(error && error.message ? error.message : 'Ticket could not be assigned.');
        }
        return;
      }
      if (action === 'resolve-collect') {
        // SISP-163: the host runs the combined flow (resolve through the
        // normal status path incl. the complaint↔ticket sync + stock
        // bridges, then open Quick Collect). It returns a promise: a
        // rejection means the RESOLVE failed, so no collection was
        // opened and the complaint stays open. A skipped collection
        // never reaches here — it cannot un-resolve.
        const complaint = loadComplaints().find((c) => c.id === id);
        if (!complaint || typeof onResolveAndCollect !== 'function') return;
        Promise.resolve()
          .then(() => onResolveAndCollect(complaint))
          .then(() => renderList())
          .catch((error) => {
            onToast && onToast(error && error.message ? error.message : t('fcx_resolve_collect_failed'));
            renderList();
          });
        return;
      }
      try {
        let next;
        if (action === 'resolve') {
          // SISP-173: capture the card's "Resolved by" name with the
          // resolve itself, so attribution never needs a second save.
          const card = listEl.querySelector(`article[data-complaint-id="${CSS.escape(id)}"]`);
          const byInput = card ? card.querySelector('[data-complaint-field="resolvedByLineman"]') : null;
          const causeInput = card ? card.querySelector('[data-complaint-field="faultCause"]') : null;
          next = setComplaintStatus(loadComplaints(), id, 'Resolved', {
            ...(byInput ? { resolvedByLineman: byInput.value } : {}),
            ...(causeInput ? { faultCause: causeInput.value } : {}),
          });
        }
        else if (action === 'start') next = setComplaintStatus(loadComplaints(), id, 'In Progress');
        else if (action === 'reopen') next = setComplaintStatus(loadComplaints(), id, 'Open');
        else return;
        persist(next);
        const entry = next.find((c) => c.id === id);
        onToast && onToast(action === 'resolve'
          ? `Complaint ${id} resolved — downtime ${formatDowntimeHours(entry ? entry.downtimeHours : null)}.`
          : action === 'start' ? `Complaint ${id} in progress.` : `Complaint ${id} reopened.`);
        renderList();
      } catch (error) {
        onToast && onToast(error && error.message ? error.message : 'Status could not be changed.');
      }
    });
    listEl.addEventListener('change', (event) => {
      const input = event.target.closest('.complaint-inline-input');
      if (!input) return;
      const id = input.dataset.complaintId;
      const field = input.dataset.complaintField;
      try {
        const patch = { [field]: input.value };
        const next = updateComplaint(loadComplaints(), id, patch);
        saveComplaints(next);
        if (onComplaintsChanged) onComplaintsChanged(next);
        // Refresh only the downtime display of this card so auto-recomputed
        // values show without losing the user's edit focus.
        const card = listEl.querySelector(`article[data-complaint-id="${CSS.escape(id)}"]`);
        const entry = next.find((c) => c.id === id);
        if (card && entry && field !== 'downtimeHours') {
          const downtimeInput = card.querySelector('.complaint-downtime-input');
          if (downtimeInput && document.activeElement !== downtimeInput) {
            downtimeInput.value = entry.downtimeHours === null || entry.downtimeHours === undefined ? '' : String(entry.downtimeHours);
          }
        }
      } catch (error) {
        onToast && onToast(error && error.message ? error.message : 'Edit could not be saved.');
      }
    });
  }

  const closeBtn = $('complaintRegisterCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  const openBtn = typeof document !== 'undefined' ? document.getElementById('openComplaintRegisterModalBtn') : null;
  if (openBtn) openBtn.addEventListener('click', () => {
    Object.assign(filters, { month: '', status: '', customer: '', zone: '', category: '' });
    for (const [key, id] of Object.entries(filterIds)) {
      const el = $(id);
      if (el) el.value = '';
    }
    renderAll();
    dialog.showModal();
  });

  return {
    open(prefilter = {}) {
      Object.assign(filters, { month: '', status: '', customer: '', zone: '', category: '' }, prefilter);
      renderAll();
      for (const [key, id] of Object.entries(filterIds)) {
        const el = $(id);
        if (el && filters[key] !== undefined) el.value = filters[key];
      }
      renderList();
      dialog.showModal();
    },
    refresh: renderAll
  };
}
