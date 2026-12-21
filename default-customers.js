/**
 * default-customers.js — Default customer roster import machinery.
 *
 * PRIVACY (owner order, 2026-10-29): customer names are intentionally
 * NOT shipped in this public repository. The shipped roster below is
 * EMPTY, so the import adds nobody: the app starts with an empty
 * customer list and every record is entered by the owner locally. The
 * planner/import plumbing is kept fully working so a future PRIVATE
 * roster can be supplied outside this repo without code changes.
 *
 * Roster entries may carry `free: true`; such an entry lands on the
 * customer record as `isFreeConnection: true`, shows a visible FREE
 * tag, and NEVER gets a bill: bill generation skips free connections
 * (core generateMonthlyBills and the SISP-2 billing cycle), and
 * defaulter/grace outputs exclude them.
 *
 * Roster entries may also carry `nameUrdu` (the user-reviewed Urdu
 * spelling from the Mohalla Seed draft, shipped as data — never
 * transliterator output). `applyDefaultCustomerRoster` passes it
 * through to core addCustomer, which stores it on the record as the
 * saved Urdu-name override (urdu-names.js layer 1). The planner's
 * output shape stays { name, mohalla, free }; the Urdu name is
 * looked up per group at apply time, never planned.
 *
 * Import behaviour (runs once on app load, see app.js):
 *  - A settings marker (`state.settings.defaultCustomersImport`) records
 *    { doneAt, rosterVersion } once the import has run for the current
 *    DEFAULT_ROSTER_VERSION, so later loads skip it entirely.
 *  - The planner is independently idempotent: it counts, per
 *    (canonical mohalla, normalized name) group, how many ACTIVE
 *    (non-archived) customers already exist versus how many the roster
 *    lists, and adds ONLY the shortfall — so running it twice adds 0
 *    the second time, and a device that already has some of these
 *    customers (typed in by hand, or restored from a backup without the
 *    marker) is topped up, never duplicated. Existing customers are
 *    never modified, renamed or deleted by this import.
 *  - New records are created through the app's real creation path
 *    (core addCustomer), so customerNumber assignment and record shape
 *    match a hand-added customer exactly.
 */

import { addCustomer } from './core.js';
import { canonicalMohalla } from './phase3.js';

/** Bump when a (private) roster is supplied or corrected; the settings
 *  marker stores the version that already ran, so a bump re-runs the
 *  (still idempotent) planner once on every device. Bumped to 2 for the
 *  2026-10-29 privacy cleanup that emptied the shipped roster. */
export const DEFAULT_ROSTER_VERSION = 2;

const entry = (name, mohalla, free = false, nameUrdu = '') =>
  Object.freeze(free
    ? { name, mohalla, free: true, ...(nameUrdu ? { nameUrdu } : {}) }
    : { name, mohalla, ...(nameUrdu ? { nameUrdu } : {}) });

/** The shipped roster is intentionally EMPTY (privacy, see header):
 *  no customer names are bundled with this public app. `entry` above
 *  documents the entry shape a future private roster would use. */
export const DEFAULT_CUSTOMER_ROSTER = Object.freeze([]);


/** Fold Urdu/Arabic/fullwidth digits to ASCII so a hand-typed variant
 *  (e.g. a house number in Urdu digits) matches the roster spelling. */
const foldDigits = (value) => String(value ?? '')
  .replace(/[\u06F0-\u06F9]/gu, (d) => String(d.codePointAt(0) - 0x06F0))
  .replace(/[\u0660-\u0669]/gu, (d) => String(d.codePointAt(0) - 0x0660))
  .replace(/[\uFF10-\uFF19]/gu, (d) => String(d.codePointAt(0) - 0xFF10));

/** Invisible/bidi/tatweel characters never change identity: a name
 *  pasted with a zero-width space is the same name. */
const stripInvisible = (value) => String(value ?? '')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u0640\u061C]/gu, '');

/** Display-clean a roster field: invisible/control characters out,
 *  whitespace collapsed, real spelling and case preserved. */
const cleanField = (value) => (typeof value === 'string' ? stripInvisible(value) : '')
  .replace(/[\u0000-\u001F\u007F]/gu, ' ').replace(/\s+/gu, ' ').trim();

const PLACEHOLDER_NAMES = new Set(['unknown', 'unnamed', 'no name', 'not known',
  'n/a', 'na', 'none', '-', 'customer', 'name',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);

/** Placeholder check with trailing punctuation folded: 'Unknown.'
 *  and the Urdu full-stop variant are still placeholders. */
const isPlaceholderName = (value) => {
  const key = normalizeRosterName(value).replace(/[.!\u06D4?()\[\]]+/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  if (PLACEHOLDER_NAMES.has(key)) return true;
  const tokens = key.split(' ').filter(Boolean);
  const filler = new Set(['unknown', 'unnamed', 'mr', 'mrs', 'ms', 'father',
    'customer', 'name', 'no', 'not', 'known', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '\u0648\u0627\u0644\u062F']);
  return tokens.length > 1 && tokens.every((t) => filler.has(t))
    && tokens.some((t) => ['unknown', 'unnamed', 'no', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645'].includes(t));
};

/** A throwing getter on an imported row never breaks the planner. */
const safeGet = (object, key) => { try { return object?.[key]; } catch { return undefined; } };

/** A roster entry is usable only with a real name: blank,
 *  invisible-only and placeholder-name rows are never planned. */
const usableEntry = (item) => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const name = cleanField(safeGet(item, 'name'));
  // Blank mohalla is legitimate (private-roster imports may omit it);
  // only a blank/placeholder NAME makes an entry unusable.
  const rawMohalla = cleanField(safeGet(item, 'mohalla'));
  const mohalla = isPlaceholderName(rawMohalla) ? '' : rawMohalla;
  if (!name) return null;
  if (isPlaceholderName(name)) return null;
  // An email address pasted into the name column names nobody.
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(name)) return null;
  return { ...item, name, mohalla, free: safeGet(item, 'free'),
    nameUrdu: safeGet(item, 'nameUrdu') };
};

const truthyFlag = (value) => value === true || value === 1
  || ['true', 'yes', 'on', '1', 'archived', 'deleted'].includes(
    foldDigits(stripInvisible(value)).normalize('NFKC').trim().toLowerCase()
      .replace(/[.!]+$/u, '').trim());

/** Deleted/merged/cancelled/opted-out records are not ACTIVE and must
 *  not satisfy a roster group; archived:'false' is still active. */
const isInactiveCustomer = (customer) => {
  if (truthyFlag(safeGet(customer, 'archived')) || truthyFlag(safeGet(customer, 'deleted'))
    || truthyFlag(safeGet(customer, 'merged')) || truthyFlag(safeGet(customer, 'optedOut'))
    || truthyFlag(safeGet(customer, 'isDeleted')) || truthyFlag(safeGet(customer, 'optOut'))) return true;
  // An archive/delete timestamp means the record already left.
  for (const stampKey of ['archivedAt', 'deletedAt']) {
    const stamp = cleanField(safeGet(customer, stampKey));
    if (stamp && !isPlaceholderName(stamp)) return true;
  }
  // A placeholder mergedInto ('unknown', '-', '#0') names no target
  // record: the customer is still live and satisfies the roster.
  const mergedInto = foldDigits(stripInvisible(safeGet(customer, 'mergedInto'))).normalize('NFKC')
    .trim().replace(/^#+/u, '').trim();
  if (mergedInto && !/^0+$/u.test(mergedInto) && !isPlaceholderName(mergedInto)) return true;
  const status = foldDigits(stripInvisible(safeGet(customer, 'status'))).normalize('NFKC').trim()
    .toLowerCase().replace(/[.!]+$/u, '').replace(/[\s_]+/gu, '-').trim();
  return ['deleted', 'merged', 'cancelled', 'canceled', 'archived', 'opted-out', 'optedout',
    'inactive', 'disabled', 'suspended', 'left', 'moved', 'closed'].includes(status);
};

/** Name comparison for roster matching: Unicode-normalized, whitespace
 *  collapsed, case-insensitive — so a hand-typed name in the app
 *  satisfies the same name on a roster regardless of case/spacing. */
export function normalizeRosterName(value) {
  return foldDigits(stripInvisible(value)).normalize('NFKC')
    .replace(/[\u064B-\u0652\u0670]/gu, '')
    .replace(/\u064A/gu, '\u06CC').replace(/\u0643/gu, '\u06A9')
    .replace(/\u0649/gu, '\u06CC').replace(/\u0629/gu, '\u0647')
    .replace(/[-_\/.]+/gu, ' ').replace(/['\u2019]/gu, '')
    .replace(/\s+/gu, ' ').trim().toLowerCase();
}

/** Group identity for reconciliation: canonical mohalla + normalized
 *  name. The same name in a different mohalla is a different group and
 *  never satisfies this mohalla's count. */
export function rosterGroupKey(name, mohalla) {
  const cleanMohalla = isPlaceholderName(cleanField(mohalla)) ? '' : mohalla;
  return `${canonicalMohalla(cleanMohalla)?.key ?? ''}|${normalizeRosterName(name)}`;
}

/**
 * Pure reconciliation planner: (existingCustomers, roster) → the list of
 * roster entries to add. For each (mohalla, name) group the roster's
 * multiplicity is compared with the count of ACTIVE (non-archived)
 * existing customers in that group; only the shortfall is planned, in
 * roster order. Existing records are never returned for modification —
 * the output is additions only.
 */
export function planDefaultCustomerAdditions(customers, roster = DEFAULT_CUSTOMER_ROSTER) {
  const list = Array.isArray(customers) ? customers : [];
  const entries = (Array.isArray(roster) ? roster : []).map(usableEntry).filter(Boolean);
  const rosterTotals = new Map();
  for (const item of entries) {
    const key = rosterGroupKey(item.name, item.mohalla);
    rosterTotals.set(key, (rosterTotals.get(key) ?? 0) + 1);
  }
  const existingCounts = new Map();
  const seenIds = new Set();
  for (const customer of list) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)
      || isInactiveCustomer(customer)) continue;
    // A duplicated record row (same id, numeric or string form) is one
    // customer: it must not satisfy a two-entry roster group alone.
    const rawIdKey = foldDigits(stripInvisible(safeGet(customer, 'id'))).normalize('NFKC').trim()
      .replace(/^[#+]+/u, '').trim().replace(/\.+$/u, '').replace(/\s+/gu, '')
      .toLowerCase();
    const alnumId = rawIdKey.match(/^([a-z]*)[-_]?(\d+)$/u);
    const idKey = alnumId ? alnumId[1] + alnumId[2].replace(/^0+(?=\d)/u, '') : rawIdKey;
    if (idKey && !isPlaceholderName(idKey)) {
      if (seenIds.has(idKey)) continue;
      seenIds.add(idKey);
    }
    const key = rosterGroupKey(safeGet(customer, 'name'), safeGet(customer, 'mohalla'));
    if (!rosterTotals.has(key)) continue;
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }
  const planned = new Map();
  const additions = [];
  for (const item of entries) {
    const key = rosterGroupKey(item.name, item.mohalla);
    const shortfall = Math.max(0, (rosterTotals.get(key) ?? 0) - (existingCounts.get(key) ?? 0));
    const alreadyPlanned = planned.get(key) ?? 0;
    if (alreadyPlanned < shortfall) {
      planned.set(key, alreadyPlanned + 1);
      additions.push({ name: item.name, mohalla: item.mohalla,
        free: truthyFlag(item.free) || ['free', 'muft', 'gratis'].includes(
          foldDigits(stripInvisible(item.free)).normalize('NFKC').trim().toLowerCase()) });
    }
  }
  return additions;
}

/**
 * One-shot default import, run on app load. Returns the SAME state
 * reference when the settings marker shows the current roster version
 * already ran. Otherwise adds the planned shortfall through core
 * addCustomer (blank records: name + mohalla only, plus
 * isFreeConnection for entries flagged free) and stamps the
 * marker. The input state is never mutated.
 */
export function applyDefaultCustomerRoster(state, referenceDate = new Date(), roster = DEFAULT_CUSTOMER_ROSTER) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.customers)) return state;
  const marker = state.settings?.defaultCustomersImport;
  const markerVersion = Number(foldDigits(safeGet(marker, 'rosterVersion')).trim()
    .replace(/^v/iu, ''));
  if (marker && Number.isFinite(markerVersion) && markerVersion >= DEFAULT_ROSTER_VERSION) return state;
  const safeRoster = Array.isArray(roster) ? roster : [];
  const parsedDate = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const additions = planDefaultCustomerAdditions(state.customers, safeRoster);
  // Mohalla Seed: the planner's output shape stays { name, mohalla,
  // free } (pinned by tests) — the reviewed Urdu name rides along by
  // looking the roster entry back up per group, never by changing
  // the planner. A roster entry without nameUrdu lands with ''.
  const rosterUrdu = new Map();
  for (const raw of safeRoster) {
    const item = usableEntry(raw);
    if (!item) continue;
    const key = rosterGroupKey(item.name, item.mohalla);
    // First VALID Urdu spelling wins: a blank/invisible/placeholder
    // value must not block a real one later in the same group.
    const urdu = cleanField(item.nameUrdu);
    if (urdu && !isPlaceholderName(urdu) && !rosterUrdu.has(key)) {
      rosterUrdu.set(key, urdu);
    }
  }
  let next = state;
  for (const addition of additions) {
    next = addCustomer(next, addition.name, safeDate, {
      mohalla: addition.mohalla,
      nameUrdu: rosterUrdu.get(rosterGroupKey(addition.name, addition.mohalla)) ?? '',
      // Roster names legitimately repeat (same name, another mohalla —
      // and the planner has already removed every satisfied entry), so
      // the hand-entry duplicate guard must not refuse them.
      allowDuplicateName: true,
      isFreeConnection: addition.free === true
    });
  }
  const doneAt = safeDate.toISOString();
  const baseSettings = next.settings && typeof next.settings === 'object' && !Array.isArray(next.settings)
    ? next.settings : {};
  return {
    ...next,
    settings: {
      ...baseSettings,
      defaultCustomersImport: { doneAt, rosterVersion: DEFAULT_ROSTER_VERSION, addedCount: additions.length }
    }
  };
}
