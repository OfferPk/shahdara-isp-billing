/**
 * lineman-scorecard.js — SISP-39: Lineman Monthly Performance, Collection &
 * Ticket Scorecard ("لائن مین کارکردگی اور کلیکشن ریکارڈ").
 *
 * Problem: nobody could see, per field worker and per month, how many
 * complaints a lineman actually closed, how much drawer petty cash he
 * burned through, or how much cash the shop collectors took in. The raw
 * facts already exist across SISP-11/12/15 and the payment ledger — this
 * module is the read-only scorecard that aggregates them.
 *
 * ATTRIBUTION — only fields that really exist in the data model are used:
 * - Complaints/tickets resolved: complaint-tickets.js (SISP-12) tickets
 *   carry a free-text `technician`. A register complaint counts for a
 *   lineman through a ticket linked to it (ticket.complaintId) — and
 *   the linked pair is one job, counted once, never twice. SISP-173: a
 *   register complaint with NO linked ticket can instead name its
 *   resolver directly (resolvedByLineman on the register entry); the
 *   field is inert the moment any ticket links to the complaint, so a
 *   synced pair still attributes only via the ticket.
 * - Petty cash spent: roznamcha.js (SISP-11) outflows carry `lineman` +
 *   `category` on a dated day record.
 * - Cash collected: payments carry NO lineman field — the only recorded
 *   collectors are the shop collectors SISP-1 derives from the payment
 *   method ("Cash at <Name> shop", see shop-settlement.js
 *   resolveShopCollector). They get their own collector cards. Voided
 *   payments (SISP-34) never count as collected cash.
 * - New connections: the month total uses connectionDate / addedOn
 *   (PR #398). SISP-173: customers can record who installed the
 *   connection (installedByLineman, optional free text on the profile),
 *   so the total now splits per installer; connections without a
 *   recorded installer stay in an explicit "Team / not recorded"
 *   bucket, and split + bucket always sum back to the team total.
 *
 * Read-only aggregation: no storage key, no writes, no data changes.
 * All builders are pure; setupLinemanScorecardModal is the DOM controller
 * (returns null outside a browser, mirroring the sibling modules).
 */

import { sanitizeTickets, loadTickets } from './complaint-tickets.js';
import { sanitizeComplaints, loadComplaints } from './complaint-register.js';
import { sanitizeRoznamchaDays, loadRoznamchaDays } from './roznamcha.js';
import { resolveShopCollector } from './shop-settlement.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { t } from './nav-language.js';

const PAKISTAN_TIME_ZONE = 'Asia/Karachi';

/** Urdu (Eastern Arabic), Arabic-Indic and fullwidth digits -> ASCII. */
function normalizeDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0);
    const base = code >= 0xFF10 ? 0xFF10 : code >= 0x06F0 ? 0x06F0 : 0x0660;
    return String(code - base);
  });
}

/**
 * Strip zero-width space, bidi controls, word joiner/BOM and C0/C1
 * controls. ZWNJ/ZWJ are kept: they are meaningful inside Urdu names.
 */
function stripInvisible(value) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, '');
}

const PLACEHOLDER_NAMES = new Set([
  'n/a', 'n.a', 'na', 'unknown', 'null', 'undefined', 'not set',
  'not recorded', 'team/not recorded', 'team not recorded', 'team',
  'none', 'unnamed', 'unassigned', 'not assigned', 'no name'
]);

function isPlaceholderName(cleaned) {
  if (/^[-–—]+$/.test(cleaned)) return true;
  const normalized = cleaned
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\((.*)\)$/, '$1')
    .replace(/^\[(.*)\]$/, '$1')
    .replace(/\.+$/, '')
    .trim();
  return PLACEHOLDER_NAMES.has(normalized);
}

/**
 * Clean a free-text person name for display: string-only, invisible/bidi/
 * control characters stripped, NFKC then NFC, whitespace collapsed.
 * Placeholder names ("unknown", "n/a", "Team / not recorded", ...) clean
 * to '' so they never create a fake person or forge the unrecorded bucket.
 */
function cleanText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = stripInvisible(stripInvisible(value).normalize('NFKC').normalize('NFC'))
    .replace(/\u0640/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return isPlaceholderName(cleaned) ? '' : cleaned;
}

/**
 * Canonical record id for dedupe: string/number only, invisible characters
 * stripped, NFKC+NFC, Urdu/fullwidth digits folded, trimmed, case-folded,
 * purely numeric ids lose leading zeros ("001" === 1 === "1"). Missing,
 * blank, placeholder or non-string/number ids canonicalise to '' (id-less:
 * such records are never deduped against each other).
 */
function canonicalId(value) {
  let text = '';
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) return '';
    text = String(value);
  } else if (typeof value === 'string') {
    text = normalizeDigits(stripInvisible(stripInvisible(value).normalize('NFKC').normalize('NFC')))
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  } else {
    return '';
  }
  if (!text || isPlaceholderName(text)) return '';
  const numeric = /^([+-]?)(\d+)(?:\.0+)?$/.exec(text);
  if (numeric) {
    const digits = numeric[2].replace(/^0+(?=\d)/, '');
    if (digits === '0') return '0';
    return `${numeric[1] === '-' ? '-' : ''}${digits}`;
  }
  return text;
}

/** First occurrence wins per canonical id; id-less records all survive. */
function dedupeByCanonicalId(records, getId = (record) => record?.id) {
  const seen = new Set();
  const out = [];
  for (const record of records) {
    const id = canonicalId(getId(record));
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(record);
  }
  return out;
}

function flagIsSet(value) {
  return value === true
    || value === 1
    || (typeof value === 'string'
      && ['true', 'yes', '1', 'deleted', 'archived'].includes(normalizeDigits(value).trim().toLowerCase()));
}

function timestampIsSet(value) {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    return text !== '' && !['null', 'undefined', 'false', '0', '-', 'n/a', 'not set'].includes(text);
  }
  return value === true;
}

function statusIsDeletedOrArchived(value) {
  if (typeof value !== 'string') return false;
  const normalized = stripInvisible(value.normalize('NFKC').normalize('NFC'))
    .toLowerCase()
    .replace(/[_/-]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return false;
  if (['delete', 'archive', 'trash', 'removed'].includes(normalized)) return true;
  const tokens = normalized.split(' ');
  return tokens.some((token, index) => (
    (token === 'deleted' || token === 'archived' || token === 'trashed')
    && tokens[index - 1] !== 'not'
    && tokens[index - 1] !== 'non'
  ));
}

/**
 * Deleted/archived records never count: boolean/string/number flags
 * (deleted, archived, isDeleted, soft_deleted, ...), deletedAt/archivedAt
 * timestamps, and status variants ("Deleted", "ARCHIVED", "soft-deleted",
 * "customer_archived", ...). Ordinary statuses (inactive, disconnected,
 * unpaid, paid) are not deletion and keep counting.
 */
function isDeletedOrArchived(record) {
  if (!record || typeof record !== 'object') return false;
  for (const key of ['deleted', 'archived', 'isDeleted', 'isArchived', 'is_deleted', 'is_archived', 'softDeleted', 'softArchived', 'soft_deleted', 'soft_archived']) {
    if (flagIsSet(record[key])) return true;
  }
  for (const key of ['deletedAt', 'archivedAt', 'deleted_at', 'archived_at']) {
    if (timestampIsSet(record[key])) return true;
  }
  for (const key of ['status', 'state', 'lifecycleStatus', 'recordStatus', 'lifecycle']) {
    if (statusIsDeletedOrArchived(record[key])) return true;
  }
  return false;
}

/**
 * Customers that may count: objects only, deleted/archived skipped, then
 * deduped by canonical id (first live occurrence wins; id-less customers
 * each count). Shared by the team total, the installer split and the
 * per-lineman installer counts so all three always conserve.
 */
function activeCustomers(customers) {
  const list = (Array.isArray(customers) ? customers : [])
    .filter((customer) => {
      try {
        return customer && typeof customer === 'object' && !isDeletedOrArchived(customer);
      } catch { return false; }
    });
  try { return dedupeByCanonicalId(list); } catch { return list; }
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
 * Strict money parser shared by moneyValue and formatScorecardPKR.
 * Accepts: finite numbers that are safe integers or exact to the cent
 * (paisa) with safe-integer cents; and strings of ASCII/Urdu/fullwidth
 * digits with valid Western (1,500,000) or South-Asian (15,00,000)
 * grouping, an optional sign and an optional 1-2 digit fraction (Urdu
 * thousands/decimal separators and fullwidth punctuation fold first).
 * Refuses (null): booleans, arrays, objects and every other type, hex /
 * binary / octal / exponent strings, any whitespace, malformed grouping,
 * sub-cent precision and unsafe magnitudes. -0 parses to 0.
 */
function parseMoney(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    if (value === 0) return 0;
    if (Number.isInteger(value)) return Number.isSafeInteger(value) ? value : null;
    const cents = value * 100;
    if (!Number.isFinite(cents) || Math.abs(cents) > Number.MAX_SAFE_INTEGER) return null;
    const rounded = Math.round(cents);
    const tolerance = Math.max(1e-7, Math.abs(cents) * Number.EPSILON * 4);
    if (Math.abs(cents - rounded) > tolerance) return null;
    return rounded === 0 ? 0 : rounded / 100;
  }
  if (typeof value !== 'string') return null;
  if (value === '' || /\s/u.test(value)) return null;
  const text = normalizeDigits(value)
    .replace(/[\uFF0C\u066C\u060C]/g, ',')
    .replace(/[\uFF0E\u066B]/g, '.')
    .replace(/\uFF0B/g, '+')
    .replace(/[\uFF0D\u2212]/g, '-');
  const match = /^([+-]?)([0-9][0-9,]*)(?:\.([0-9]{1,2}))?$/.exec(text);
  if (!match) return null;
  const [, sign, integerPart, fractionPart = ''] = match;
  if (integerPart.includes(',')) {
    const western = /^\d{1,3}(?:,\d{3})+$/.test(integerPart);
    const southAsian = /^\d{1,2}(?:,\d{2})*,\d{3}$/.test(integerPart);
    if (!western && !southAsian) return null;
  }
  const integerDigits = integerPart.replace(/,/g, '').replace(/^0+(?=\d)/, '');
  if (integerDigits.length > 16) return null;
  const cents = BigInt(integerDigits) * 100n + BigInt(fractionPart.padEnd(2, '0'));
  if (cents === 0n) return 0;
  const negative = sign === '-';
  if (cents % 100n === 0n) {
    const amount = cents / 100n;
    if (amount > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return negative ? -Number(amount) : Number(amount);
  }
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const amount = Number(cents) / 100;
  return negative ? -amount : amount;
}

function moneyValue(value) {
  const parsed = parseMoney(value);
  return parsed === null ? 0 : parsed;
}

function round2(value) {
  const parsed = parseMoney(value);
  return parsed === null || parsed === 0 ? 0 : parsed;
}

export function formatScorecardPKR(value) {
  const amount = parseMoney(value);
  if (amount === null) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2
  });
  return `PKR ${formatter.format(amount)}`;
}

function zonedParts(date) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: PAKISTAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value])
  );
}

/** YYYY-MM in Pakistan time. */
export function scorecardMonthNow(referenceDate = new Date()) {
  const date = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const parts = zonedParts(date);
  return `${String(parts.year).padStart(4, '0')}-${parts.month}`;
}

/** Fold Urdu/fullwidth digits and fullwidth date punctuation to ASCII. */
function normalizeDateText(value) {
  return normalizeDigits(value)
    .replace(/[\uFF0D\u2212]/g, '-')
    .replace(/\uFF34/g, 'T')
    .replace(/\uFF54/g, 't')
    .replace(/\uFF3A/g, 'Z')
    .replace(/\uFF5A/g, 'z')
    .replace(/\uFF1A/g, ':')
    .replace(/\uFF0B/g, '+')
    .replace(/\uFF0E/g, '.');
}

/**
 * A valid YYYY-MM month, or the current PKT month as fallback. String-only
 * (numbers, arrays and objects never coerce), trimmed, Urdu/fullwidth
 * digits folded, month 01-12 and year >= 0001 required.
 */
export function normalizeScorecardMonth(month, referenceDate = new Date()) {
  if (typeof month !== 'string') return scorecardMonthNow(referenceDate);
  const text = normalizeDateText(month.trim())
    .replace(/^(\d{4})\/(\d{2})$/, '$1-$2');
  const match = /^(\d{4})-(\d{2})$/.exec(text);
  if (!match) return scorecardMonthNow(referenceDate);
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) {
    return scorecardMonthNow(referenceDate);
  }
  return text;
}

/**
 * Grouping key for a free-text lineman/technician name: cleaned (see
 * cleanText — invisible/bidi/control stripped, NFKC+NFC, placeholders
 * blank) and case-insensitive — "Ali", "ali " and "ALI" are the same
 * person. Returns '' for blank/placeholder names (never attributed).
 */
export function linemanNameKey(name) {
  return cleanText(name).toLowerCase();
}

function isRealCalendarDate(year, month, day) {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth;
}

/**
 * YYYY-MM of a real calendar date (string-only, Urdu/fullwidth digits
 * folded, leap years and days-in-month honoured, year >= 0001), or ''
 * when the value is not exactly one valid YYYY-MM-DD date. Returning ''
 * for an invalid connectionDate is what lets callers fall through to
 * addedOn.
 */
function monthOfDate(value) {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/
    .exec(normalizeDateText(value).replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, '$1-$2-$3'));
  if (!match) return '';
  if (!isRealCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) return '';
  return `${match[1]}-${match[2]}`;
}

/**
 * YYYY-MM of a real calendar date or datetime (string-only, Urdu/fullwidth
 * digits folded). A time, when present, must be a valid HH:MM[:SS[.fff]]
 * with an optional Z or ±HH[:MM] offset; impossible dates (2026-02-30)
 * and times (25:00, 12:60) return ''.
 */
function monthOfDateTime(value) {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?([Zz]|[+-]\d{2}(?::?\d{2})?)?)?$/
    .exec(normalizeDateText(value).replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3'));
  if (!match) return '';
  if (!isRealCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) return '';
  if (match[4] !== undefined) {
    if (Number(match[4]) > 23 || Number(match[5]) > 59) return '';
    if (match[6] !== undefined && Number(match[6]) > 59) return '';
    const offset = match[8];
    if (offset && offset !== 'Z' && offset !== 'z') {
      const digits = offset.slice(1).replace(':', '');
      const offsetHour = Number(digits.slice(0, 2));
      const offsetMinute = digits.length > 2 ? Number(digits.slice(2)) : 0;
      if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return '';
    }
  }
  return `${match[1]}-${match[2]}`;
}

/** Read one field without letting a throwing getter kill the build. */
function safeGet(record, key) {
  try { return record?.[key]; } catch { return undefined; }
}

/** Status identity: case, spacing, hyphen and trailing-dot spellings
 *  of Resolved/Open/In Progress are that status. */
function canonicalStatus(value) {
  if (typeof value !== 'string') return value;
  const key = stripInvisible(value.normalize('NFKC')).replace(/\u0640/g, '')
    .trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
    .replace(/\.+$/, '').trim();
  if (key === 'resolved') return 'Resolved';
  if (key === 'open') return 'Open';
  if (key === 'in progress') return 'In Progress';
  return value;
}

function isResolvedStatus(value) {
  return canonicalStatus(value) === 'Resolved';
}

/** Slash YYYY/MM/DD date/datetime spellings canonicalise to hyphens
 *  before the sibling sanitizers (which accept hyphens only) see them. */
function canonicalDateText(value) {
  if (typeof value !== 'string') return value;
  return normalizeDateText(value).replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3');
}

/** Copy ticket/complaint rows with canonical status/dates; a damaged
 *  (throwing-getter) row drops alone. Stored records are never mutated. */
function prepareWorkRows(list) {
  const out = [];
  for (const row of Array.isArray(list) ? list : []) {
    try {
      if (!row || typeof row !== 'object') { out.push(row); continue; }
      const copy = { ...row };
      copy.status = canonicalStatus(copy.status);
      for (const key of ['resolvedAt', 'createdAt', 'reportedAt']) {
        if (key in copy) copy[key] = canonicalDateText(copy[key]);
      }
      out.push(copy);
    } catch { /* damaged row only */ }
  }
  return out;
}

/** Copy roznamcha days with canonical slash dates; damaged day/outflow
 *  rows drop alone. */
function prepareDays(list) {
  const out = [];
  for (const day of Array.isArray(list) ? list : []) {
    try {
      if (!day || typeof day !== 'object') { out.push(day); continue; }
      const copy = { ...day, date: canonicalDateText(day.date) };
      if (Array.isArray(day.outflows)) {
        copy.outflows = [];
        for (const outflow of day.outflows) {
          try { copy.outflows.push(outflow && typeof outflow === 'object' ? { ...outflow } : outflow); }
          catch { /* damaged outflow only */ }
        }
      }
      out.push(copy);
    } catch { /* damaged day only */ }
  }
  return out;
}

/** Sanitize with per-row fallback so one damaged row cannot empty a list. */
function sanitizeSafely(list, sanitize) {
  try { return sanitize(list); } catch { /* fall through per-row */ }
  const out = [];
  for (const row of Array.isArray(list) ? list : []) {
    try { out.push(...sanitize([row])); } catch { /* damaged row only */ }
  }
  return out;
}

/**
 * Per-lineman monthly scorecards.
 *
 * People are discovered from the attribution fields themselves: every
 * ticket `technician`, every roznamcha outflow `lineman`, every customer
 * `installedByLineman` and every unlinked complaint's
 * `resolvedByLineman`, across ALL months — so a lineman with no activity
 * in the target month still gets a card of zeros instead of silently
 * vanishing. Names are grouped by linemanNameKey; the display name is
 * the first-seen original spelling.
 *
 * @param {{tickets?: Array, complaints?: Array, roznamchaDays?: Array, customers?: Array}} sources
 * @param {string} month YYYY-MM
 * @returns {Array<{name, key, complaintsResolved, directComplaintsResolved,
 *   ticketsResolved, ticketsOpen, newConnections, pettyCashSpent,
 *   pettyCashByCategory: Array<{category, amount}>}>}
 *   Sorted by complaints resolved desc, then petty cash desc, then name.
 */
export function buildLinemanScorecards(sources = {}, month, referenceDate = new Date()) {
  const targetMonth = normalizeScorecardMonth(month, referenceDate);
  const sanitizedTickets = sanitizeSafely(prepareWorkRows(safeGet(sources, 'tickets')), sanitizeTickets);
  const sanitizedComplaints = sanitizeSafely(prepareWorkRows(safeGet(sources, 'complaints')), sanitizeComplaints);
  const sanitizedDays = sanitizeSafely(prepareDays(safeGet(sources, 'roznamchaDays')), sanitizeRoznamchaDays);
  // Tickets dedupe by canonical id (first attributable occurrence wins, so
  // a duplicated ticket row never inflates resolved/open counts and a
  // conflicting duplicate never discovers a second person); id-less
  // tickets each count. Customers arrive deleted/archived-skipped and
  // deduped by canonical id, exactly as count/split see them.
  const tickets = dedupeByCanonicalId(
    (Array.isArray(sanitizedTickets) ? sanitizedTickets : [])
      .filter((ticket) => ticket && typeof ticket === 'object' && linemanNameKey(ticket.technician))
  );
  const complaints = (Array.isArray(sanitizedComplaints) ? sanitizedComplaints : [])
    .filter((complaint) => complaint && typeof complaint === 'object');
  const days = (Array.isArray(sanitizedDays) ? sanitizedDays : [])
    .filter((day) => day && typeof day === 'object');
  const customers = activeCustomers(safeGet(sources, 'customers'));

  // Every complaint any ticket links to (SISP-44 pairs). Membership here
  // decides a complaint's attribution channel: the ticket's technician
  // when linked, the register's own resolvedByLineman when not. Link ids
  // compare canonically; id-less complaints are never linked.
  const linkedComplaintIdsAll = new Set();
  for (const ticket of tickets) {
    const complaintId = canonicalId(ticket.complaintId);
    if (complaintId) linkedComplaintIdsAll.add(complaintId);
  }
  // One work-item key per complaint: canonical id when present (duplicate
  // register rows are one job), otherwise the row itself (id-less rows
  // never merge into each other).
  const complaintItemKeys = new Map();
  complaints.forEach((complaint, index) => {
    const complaintId = canonicalId(complaint.id);
    complaintItemKeys.set(complaint, complaintId ? `cmp:${complaintId}` : `cmp-row:${index}`);
  });

  const people = new Map();
  const ensure = (rawName) => {
    const key = linemanNameKey(rawName);
    if (!key) return null;
    if (!people.has(key)) {
      people.set(key, {
        name: cleanText(rawName),
        key,
        complaintsResolved: 0,
        directComplaintsResolved: 0,
        ticketsResolved: 0,
        ticketsOpen: 0,
        newConnections: 0,
        pettyCashSpent: 0,
        pettyCashByCategory: []
      });
    }
    return people.get(key);
  };

  for (const ticket of tickets) ensure(ticket.technician);
  for (const day of days) {
    for (const outflow of (Array.isArray(day.outflows) ? day.outflows : [])) {
      if (outflow && typeof outflow === 'object') ensure(outflow.lineman);
    }
  }
  // SISP-173: people are also discovered from installer attribution on
  // customers and from direct register resolutions, so a lineman whose
  // only trace is installs or ticket-less fixes still gets a card. A
  // LINKED complaint's register field is inert, so it never discovers
  // (or credits) a second person for a synced pair.
  for (const customer of customers) ensure(customer.installedByLineman);
  for (const complaint of complaints) {
    const complaintId = canonicalId(complaint.id);
    if (!complaintId || !linkedComplaintIdsAll.has(complaintId)) ensure(complaint.resolvedByLineman);
  }

  // Complaints resolved: union of resolved-in-month work items. A resolved
  // ticket is one item (keyed by its linked complaint when it has one, so
  // ticket + register entry never double-count); a register complaint
  // resolved in the month counts for the lineman whose ticket links to it.
  for (const person of people.values()) {
    const itemKeys = new Set();
    const linkedComplaintIds = new Set();
    let resolvedCount = 0;
    tickets.forEach((ticket, ticketIndex) => {
      if (linemanNameKey(ticket.technician) !== person.key) return;
      const complaintId = canonicalId(ticket.complaintId);
      if (complaintId) linkedComplaintIds.add(complaintId);
      if (!isResolvedStatus(ticket.status)) {
        person.ticketsOpen += 1;
        return;
      }
      if (monthOfDateTime(ticket.resolvedAt) !== targetMonth) return;
      resolvedCount += 1;
      const ticketId = canonicalId(ticket.id);
      itemKeys.add(complaintId ? `cmp:${complaintId}` : ticketId ? `tkt:${ticketId}` : `tkt-row:${ticketIndex}`);
    });
    person.ticketsResolved = resolvedCount;
    for (const complaint of complaints) {
      if (!isResolvedStatus(complaint.status)) continue;
      if (monthOfDateTime(complaint.resolvedAt) !== targetMonth) continue;
      const complaintId = canonicalId(complaint.id);
      if (complaintId && linkedComplaintIds.has(complaintId)) itemKeys.add(complaintItemKeys.get(complaint));
    }
    // SISP-173: direct register work — a resolved complaint with NO
    // linked ticket attributes to the lineman named on the register
    // entry itself. Linked complaints are skipped on purpose: they
    // already entered via the ticket above, so the pair stays one job.
    let directCount = 0;
    for (const complaint of complaints) {
      if (!isResolvedStatus(complaint.status)) continue;
      if (monthOfDateTime(complaint.resolvedAt) !== targetMonth) continue;
      const complaintId = canonicalId(complaint.id);
      if (complaintId && linkedComplaintIdsAll.has(complaintId)) continue;
      if (linemanNameKey(complaint.resolvedByLineman) !== person.key) continue;
      const itemKey = complaintItemKeys.get(complaint);
      if (!itemKeys.has(itemKey)) { itemKeys.add(itemKey); directCount += 1; }
    }
    person.directComplaintsResolved = directCount;
    person.complaintsResolved = itemKeys.size;

    // SISP-173: new connections this lineman installed in the month
    // (join month = connectionDate first, then addedOn — the same rule
    // countNewConnections uses for the team total).
    let installed = 0;
    for (const customer of customers) {
      const joined = monthOfDate(customer.connectionDate) || monthOfDate(customer.addedOn);
      if (joined !== targetMonth) continue;
      if (linemanNameKey(customer.installedByLineman) === person.key) installed += 1;
    }
    person.newConnections = installed;
  }

  // Petty cash: roznamcha outflows on days inside the target month.
  const categoryTotals = new Map(); // person key -> Map(category -> amount)
  const seenOutflowIds = new Set();
  for (const day of days) {
    const inMonth = monthOfDate(day.date) === targetMonth;
    for (const outflow of (Array.isArray(day.outflows) ? day.outflows : [])) {
      if (!outflow || typeof outflow !== 'object') continue;
      // One outflow id is one spend, even copied onto another day
      // (case/leading-zero spellings included); first occurrence wins.
      const outflowId = canonicalId(safeGet(outflow, 'id'));
      if (outflowId) {
        if (seenOutflowIds.has(outflowId)) continue;
        seenOutflowIds.add(outflowId);
      }
      if (!inMonth) continue;
      const person = ensure(outflow.lineman);
      if (!person) continue;
      const amount = moneyValue(outflow.amount);
      if (!(amount > 0)) continue;
      const category = typeof outflow.category === 'string' ? outflow.category : '';
      person.pettyCashSpent = round2(person.pettyCashSpent + amount);
      if (!categoryTotals.has(person.key)) categoryTotals.set(person.key, new Map());
      const byCategory = categoryTotals.get(person.key);
      byCategory.set(category, round2((byCategory.get(category) || 0) + amount));
    }
  }
  for (const person of people.values()) {
    const byCategory = categoryTotals.get(person.key);
    person.pettyCashByCategory = byCategory
      ? [...byCategory.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category))
      : [];
    person.pettyCashSpent = round2(person.pettyCashSpent);
  }

  return [...people.values()].sort((a, b) =>
    b.complaintsResolved - a.complaintsResolved
    || b.pettyCashSpent - a.pettyCashSpent
    || a.name.localeCompare(b.name));
}

/**
 * Per-shop-collector cash collected in a month (SISP-1 collectors derived
 * from payment methods). Voided payments (SISP-34) are never receipts, so
 * they never count as collected cash.
 *
 * @param {object} state ledger state ({ customers: [...] })
 * @param {string} month YYYY-MM (payment date month)
 * @returns {Array<{name, cashCollected, paymentCount}>} sorted by cash desc.
 */
export function buildCollectorScorecards(state, month, referenceDate = new Date()) {
  const targetMonth = normalizeScorecardMonth(month, referenceDate);
  const rawCustomers = safeGet(state, 'customers');
  const customers = Array.isArray(rawCustomers) ? rawCustomers : [];
  // Collect countable payments first, then dedupe by canonical payment id
  // (first countable occurrence wins; id-less payments each count), then
  // aggregate the target month. A payment is countable only when its
  // customer/bill/payment are not deleted/archived, it is not voided, its
  // date is a real calendar date, its amount parses strictly positive
  // (non-positive/unparseable amounts are not counted at all — no cash,
  // no paymentCount, no collector card), method and paidBy are strings
  // (non-strings are refused before resolveShopCollector can coerce them)
  // and a real collector resolves.
  const candidates = [];
  for (const customer of customers) {
    try {
    if (!customer || typeof customer !== 'object' || isDeletedOrArchived(customer)) continue;
    for (const bill of (Array.isArray(customer.bills) ? customer.bills : [])) {
      if (!bill || typeof bill !== 'object' || isDeletedOrArchived(bill)) continue;
      for (const payment of (Array.isArray(bill.payments) ? bill.payments : [])) {
        if (!payment || typeof payment !== 'object' || isDeletedOrArchived(payment)) continue;
        if (isVoidedPayment(payment)) continue;
        if (typeof payment.method !== 'string' || (payment.paidBy != null && typeof payment.paidBy !== 'string')) continue;
        const amount = parseMoney(payment.amount);
        if (amount === null || amount <= 0) continue;
        const paymentMonth = monthOfDate(payment.date);
        if (!paymentMonth) continue;
        const collector = resolveShopCollector(payment.method, payment.paidBy || '');
        if (typeof collector !== 'string') continue;
        const name = cleanText(collector);
        if (!name) continue;
        candidates.push({ id: payment.id, month: paymentMonth, name, key: name.toLowerCase(), amount });
      }
    }
    } catch { /* damaged customer row only */ }
  }
  // Collector cards group case/space-insensitively; the display name is
  // the first-seen cleaned spelling in the target month.
  const byCollector = new Map();
  for (const candidate of dedupeByCanonicalId(candidates)) {
    if (candidate.month !== targetMonth) continue;
    const entry = byCollector.get(candidate.key)
      || { name: candidate.name, cashCollected: 0, paymentCount: 0 };
    entry.cashCollected = round2(entry.cashCollected + candidate.amount);
    entry.paymentCount += 1;
    byCollector.set(candidate.key, entry);
  }
  return [...byCollector.values()].sort((a, b) =>
    b.cashCollected - a.cashCollected || a.name.localeCompare(b.name));
}

/**
 * New connections recorded in a month (PR #398 dating: connectionDate
 * first, then addedOn — the dashboard.js join-month rule). This is the
 * team total; splitNewConnectionsByInstaller breaks the same total down
 * per installer.
 */
export function countNewConnections(customers, month, referenceDate = new Date()) {
  const targetMonth = normalizeScorecardMonth(month, referenceDate);
  let count = 0;
  for (const customer of activeCustomers(customers)) {
    const joined = monthOfDate(customer.connectionDate) || monthOfDate(customer.addedOn);
    if (joined === targetMonth) count += 1;
  }
  return count;
}

/**
 * SISP-173: the month's new connections split by the installer recorded
 * on each customer (installedByLineman, grouped by linemanNameKey).
 * Conservation invariant: sum(byInstaller.count) + unrecorded === total,
 * and total === countNewConnections for the same input — connections
 * with no recorded installer are never dropped, they land in the
 * explicit unrecorded ("Team / not recorded") bucket.
 *
 * @returns {{total: number, byInstaller: Array<{name, key, count}>, unrecorded: number}}
 *   byInstaller sorted by count desc, then name.
 */
export function splitNewConnectionsByInstaller(customers, month, referenceDate = new Date()) {
  const targetMonth = normalizeScorecardMonth(month, referenceDate);
  const byKey = new Map();
  let unrecorded = 0;
  let total = 0;
  for (const customer of activeCustomers(customers)) {
    const joined = monthOfDate(customer.connectionDate) || monthOfDate(customer.addedOn);
    if (joined !== targetMonth) continue;
    total += 1;
    const key = linemanNameKey(customer.installedByLineman);
    if (!key) { unrecorded += 1; continue; }
    const entry = byKey.get(key) || { name: cleanText(customer.installedByLineman), key, count: 0 };
    entry.count += 1;
    byKey.set(key, entry);
  }
  const byInstaller = [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { total, byInstaller, unrecorded };
}

/** The full monthly scorecard bundle the dashboard card + modal render. */
export function buildMonthlyScorecard({ state, tickets, complaints, roznamchaDays } = {}, month, referenceDate = new Date()) {
  const targetMonth = normalizeScorecardMonth(month, referenceDate);
  return {
    month: targetMonth,
    linemen: buildLinemanScorecards({ tickets, complaints, roznamchaDays, customers: safeGet(state, 'customers') }, targetMonth),
    collectors: buildCollectorScorecards(state, targetMonth),
    newConnections: countNewConnections(safeGet(state, 'customers'), targetMonth),
    newConnectionsSplit: splitNewConnectionsByInstaller(safeGet(state, 'customers'), targetMonth)
  };
}

/**
 * Dashboard card + modal controller. getState() returns the live ledger
 * state; tickets / complaints / roznamcha days are read through their own
 * modules' loaders, exactly like the dashboard's other summary cards.
 * Returns null when the dialog is absent (non-browser / tests).
 */
export function setupLinemanScorecardModal(getState) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('linemanScorecardModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);

  const readScorecard = (month) => {
    let state = null;
    try { state = typeof getState === 'function' ? getState() : null; } catch { state = null; }
    return buildMonthlyScorecard({
      state,
      tickets: loadTickets(),
      complaints: loadComplaints(),
      roznamchaDays: loadRoznamchaDays()
    }, month);
  };

  function render() {
    const monthInput = $('linemanScorecardMonth');
    const month = normalizeScorecardMonth(monthInput?.value || scorecardMonthNow());
    if (monthInput && monthInput.value !== month) monthInput.value = month;
    const scorecard = readScorecard(month);

    const newConnEl = $('linemanScorecardNewConnections');
    if (newConnEl) {
      const split = scorecard.newConnectionsSplit || { byInstaller: [], unrecorded: 0 };
      newConnEl.innerHTML = `<p><span>${escapeHtml(t('lineman_new_connections', null, { count: scorecard.newConnections }))}</span></p>`
        + split.byInstaller.map((entry) => `<p><span>${escapeHtml(t('lineman_new_connections_installer', null, { name: entry.name }))}</span><strong>${entry.count}</strong></p>`).join('')
        + (split.unrecorded > 0 ? `<p><span>${escapeHtml(t('lineman_new_connections_unrecorded'))}</span><strong>${split.unrecorded}</strong></p>` : '')
        + `<p class="lineman-note">${escapeHtml(t('lineman_new_connections_note'))}</p>`;
    }

    const listEl = $('linemanScorecardList');
    if (listEl) {
      listEl.innerHTML = scorecard.linemen.length === 0
        ? `<p class="lineman-empty">${escapeHtml(t('lineman_empty'))}</p>`
        : scorecard.linemen.map((person) => `
          <article class="lineman-card">
            <p class="lineman-card-name"><strong>${escapeHtml(person.name)}</strong></p>
            <p><span>${escapeHtml(t('lineman_complaints_resolved'))}</span><strong>${person.complaintsResolved}</strong></p>
            <p><span>${escapeHtml(t('lineman_tickets_resolved'))}</span><strong>${person.ticketsResolved}</strong></p>
            <p><span>${escapeHtml(t('lineman_tickets_open'))}</span><strong>${person.ticketsOpen}</strong></p>
            <p><span>${escapeHtml(t('lineman_installed_count'))}</span><strong>${person.newConnections}</strong></p>
            <p><span>${escapeHtml(t('lineman_petty_spent'))}</span><strong>${escapeHtml(formatScorecardPKR(person.pettyCashSpent))}</strong></p>
            ${person.pettyCashByCategory.map((line) => `<p class="lineman-sub"><span>${escapeHtml(line.category)}</span><strong>${escapeHtml(formatScorecardPKR(line.amount))}</strong></p>`).join('')}
          </article>`).join('');
    }

    const collectorsEl = $('linemanCollectorList');
    if (collectorsEl) {
      collectorsEl.innerHTML = scorecard.collectors.length === 0
        ? `<p class="lineman-empty">${escapeHtml(t('lineman_collectors_empty'))}</p>`
        : scorecard.collectors.map((collector) => `
          <article class="lineman-card">
            <p class="lineman-card-name"><strong>${escapeHtml(collector.name)}</strong></p>
            <p><span>${escapeHtml(t('lineman_cash_collected'))}</span><strong>${escapeHtml(formatScorecardPKR(collector.cashCollected))}</strong></p>
            <p><span>${escapeHtml(t('lineman_payments_count', null, { count: collector.paymentCount }))}</span><strong>${collector.paymentCount}</strong></p>
          </article>`).join('');
    }
  }

  const monthInput = $('linemanScorecardMonth');
  if (monthInput) {
    monthInput.value = scorecardMonthNow();
    monthInput.addEventListener('change', render);
  }
  const closeBtn = $('linemanScorecardCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  const openBtn = typeof document !== 'undefined' ? document.getElementById('openLinemanScorecardModalBtn') : null;
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      render();
      dialog.showModal();
    });
  }

  return { render };
}
