/**
 * hardware-speed-audit.js — SISP-69: Package Speed vs Optical RX (dBm)
 * Bottleneck Auditor.
 *
 * Cross-checks three REAL recorded data sources and flags subscribers
 * whose physical line almost certainly cannot deliver the package
 * speed they are on — "Hardware / Optical Bottleneck Suspected":
 *
 *   (a) Package speed >= 15 Mbps. Speed truth is the shipped catalogue
 *       model ONLY: customer.packageSpeed matched against BILL_PACKAGES
 *       via billPackageByLabel -> speedMbps (the SISP-59 precedent,
 *       reused here through currentPackageInfo). A customer whose
 *       label matches no catalogue entry has NO provable speed and is
 *       never flagged — speeds are never parsed out of free-text
 *       labels.
 *   (b) Optical RX signal < -26.0 dBm. The reading is the SISP-24
 *       field stored on the customer record, customer.lastRxDbm,
 *       normalized through splitter-map.js's normalizeOpticalFields
 *       and judged by its own rxSignalStatus / WEAK_RX_DBM_THRESHOLD
 *       (-26.0 dBm — the same weak-signal line the splitter map and
 *       the profile optical section use). The comparison is STRICT:
 *       exactly -26.0 is healthy. A customer with NO recorded RX
 *       reading is 'unknown' and is NEVER flagged — no reading, no
 *       verdict.
 *   (c) Recurring slow-speed complaints — CORROBORATING evidence, not
 *       a gate. Counted with the exact SISP-59 matcher
 *       (countSlowSpeedComplaints: SISP-12 'Slow Speed / High
 *       Attenuation' preset tickets, bilingual keyword matches across
 *       SISP-15 register complaints, tickets and profile incidents;
 *       all statuses count). The count rides on the audit row, drives
 *       the sort priority, and >= BOTTLENECK_RECURRING_COMPLAINTS is
 *       reported as `recurringComplaints`. It is deliberately NOT
 *       required for the flag: a silent customer on a 15 Mbps package
 *       whose light level is -30 dBm has the same physical bottleneck
 *       as one who complained five times — requiring a complaint
 *       would hide exactly the subscribers this audit exists to find.
 *
 * FLAG RULE (pinned in tests): an ACTIVE, non-archived customer is
 * flagged iff (a) AND (b) both hold. (c) never adds or removes a flag.
 *
 * STRICTLY READ-ONLY: this module never writes a record — it only
 * reads the ledger and returns rows for the dashboard panel and the
 * profile hint. Fixing a flagged line stays with the existing field
 * flows (tickets, splitter map, profile optical fields).
 *
 * Amounts are PKR rupees (the catalogue / monthlySellingAmount unit).
 * Tests use synthetic data only.
 */

import { currentPackageInfo, countSlowSpeedComplaints } from './upsell-optimizer.js';
import { normalizeOpticalFields, rxSignalStatus, WEAK_RX_DBM_THRESHOLD } from './splitter-map.js';

/** Minimum catalogue-provable package speed for the audit (Mbps). */
export const BOTTLENECK_MIN_SPEED_MBPS = 15;

/** Slow-speed complaint count at which complaints read as "recurring". */
export const BOTTLENECK_RECURRING_COMPLAINTS = 2;

/** The weak-signal line, re-exported from the SISP-24 source of truth. */
export const BOTTLENECK_WEAK_RX_DBM = WEAK_RX_DBM_THRESHOLD;


// Damaged-record guards (Add Customer hardware-audit batch):
// placeholder text is never a customer/name/phone, bidi/ZW forge is
// stripped, status/archived spellings fold, Urdu-digit customer
// numbers fold, duplicate customers/complaints/tickets count once,
// and a damaged summary row is skipped instead of crashing.
function foldAuditDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g,
    (ch) => String(ch.charCodeAt(0) % 16));
}
function stripAuditForge(value) {
  return String(value).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
const AUDIT_PLACEHOLDERS = new Set(['', 'n/a', 'na', 'not set', 'not-set',
  'not recorded', 'none', 'null', 'undefined', '-', '--', '\u2014', 'unknown', 'tbd']);
function auditCleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const clean = stripAuditForge(value.normalize('NFKC')).replace(/\s+/g, ' ').trim();
  return AUDIT_PLACEHOLDERS.has(clean.toLowerCase().replace(/\.+$/, '')) ? '' : clean;
}
function auditArchived(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', 'archived', '1'].includes(stripAuditForge(value).trim().toLowerCase());
}
function auditCustomerNumber(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const clean = foldAuditDigits(stripAuditForge(value)).trim().replace(/,/g, '');
  return /^\d+$/.test(clean) ? Number(clean) : null;
}
function auditDedupeById(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const id = row && typeof row === 'object' ? auditCleanText(row.id) : '';
    if (id) {
      if (seen.has(id.toLowerCase())) continue;
      seen.add(id.toLowerCase());
    }
    out.push(row);
  }
  return out;
}
function auditLedgers(options) {
  const opts = options && typeof options === 'object' ? options : {};
  return {
    complaints: auditDedupeById(Array.isArray(opts.complaints) ? opts.complaints : []),
    tickets: auditDedupeById(Array.isArray(opts.tickets) ? opts.tickets : [])
  };
}

function text(value) {
  return auditCleanText(value);
}

function evaluateCustomer(customer, { complaints, tickets }) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return null;
  if (!auditCleanText(customer.id)) return null;
  if (auditArchived(customer.archived)) return null;
  const status = typeof customer.serviceStatus === 'string'
    ? stripAuditForge(customer.serviceStatus).trim().toLowerCase() : '';
  if (status !== 'active') return null;
  // (a) catalogue-provable speed >= 15 Mbps — no catalogue match, no flag.
  const info = currentPackageInfo(customer);
  if (info.speedMbps === null || info.speedMbps < BOTTLENECK_MIN_SPEED_MBPS) return null;
  // (b) recorded RX strictly below the -26.0 dBm weak-signal line —
  // 'healthy' and 'unknown' (no reading) both stay unflagged.
  const optical = normalizeOpticalFields(customer);
  if (rxSignalStatus(optical.lastRxDbm) !== 'weak') return null;
  // (c) corroboration only — counted, reported, never gating.
  const complaintCounts = countSlowSpeedComplaints(customer, { complaints, tickets });
  return {
    customerId: auditCleanText(customer.id),
    customerNumber: auditCustomerNumber(customer.customerNumber),
    customerName: text(customer.name),
    phone: text(customer.phone),
    mohalla: text(customer.mohalla),
    packageLabel: info.label,
    speedMbps: info.speedMbps,
    fee: info.fee,
    lastRxDbm: optical.lastRxDbm,
    splitterBoxId: optical.splitterBoxId,
    splitterPort: optical.splitterPort,
    oltPonPort: optical.oltPonPort,
    slowSpeedComplaints: complaintCounts.total,
    complaintBreakdown: complaintCounts,
    recurringComplaints: complaintCounts.total >= BOTTLENECK_RECURRING_COMPLAINTS
  };
}

/**
 * All bottleneck suspects in the ledger, weakest RX first (the worst
 * line is the first one to fix), then most slow-speed complaints, then
 * lowest customer number. Pure and read-only.
 */
export function buildBottleneckSuspects(state, options = {}) {
  const customers = state && typeof state === 'object' && Array.isArray(state.customers)
    ? state.customers : [];
  const ledgers = auditLedgers(options);
  const seen = new Set();
  const out = [];
  for (const customer of customers) {
    const id = customer && typeof customer === 'object'
      ? auditCleanText(customer.id).toLowerCase() : '';
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    const row = evaluateCustomer(customer, ledgers);
    if (row) out.push(row);
  }
  out.sort((a, b) => (a.lastRxDbm - b.lastRxDbm)
    || (b.slowSpeedComplaints - a.slowSpeedComplaints)
    || ((a.customerNumber ?? Number.MAX_SAFE_INTEGER)
      - (b.customerNumber ?? Number.MAX_SAFE_INTEGER)));
  return out;
}

/** One customer's suspect row, or null when they are not flagged. */
export function bottleneckForCustomer(customer, options = {}) {
  return evaluateCustomer(customer, auditLedgers(options));
}

/** Headline figures for the dashboard panel header. */
export function buildBottleneckSummary(suspects) {
  const list = (Array.isArray(suspects) ? suspects : [])
    .filter((row) => row && typeof row === 'object' && !Array.isArray(row));
  const readings = list.map((row) => row.lastRxDbm)
    .filter((value) => typeof value === 'number' && Number.isFinite(value));
  return {
    count: list.length,
    recurringCount: list.filter((row) => row.recurringComplaints === true).length,
    weakestRxDbm: readings.length ? Math.min(...readings) : null
  };
}
