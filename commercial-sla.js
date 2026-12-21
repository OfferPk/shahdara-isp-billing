/**
 * commercial-sla.js — SISP-84: Commercial / Plaza VIP Connection SLA
 * Priority Tag (🏢 Commercial VIP).
 *
 * A customer profile carries connectionType: 'residential' (the default
 * for every existing record) or 'commercial_vip'. Commercial / plaza
 * connections pay for a response SLA, so any OPEN complaint (SISP-15
 * register) or OPEN field ticket (SISP-12) belonging to a commercial_vip
 * customer is treated as Urgent and pinned to the top of its queue with
 * a "< 2 Hours SLA" badge.
 *
 * Everything here is pure and derived live from the customer record:
 * upgrading a customer to commercial_vip immediately re-prioritizes
 * their already-open items, resolving an item removes its pin (a
 * resolved item is never reordered), and residential items always keep
 * their existing relative order. Nothing in this module mutates a
 * complaint, a ticket or a customer.
 *
 * The stored priority written at creation time comes from
 * priorityForNewQueueItem (a VIP customer's new complaint/ticket is
 * born 'Urgent'); effectiveQueuePriority then derives the display
 * priority so a customer upgraded AFTER logging still shows Urgent.
 * This module imports nothing: core.js sanitizes connectionType inline
 * (the serviceStatus pattern), and the two queue modules import these
 * helpers directly.
 */


const PLACEHOLDERS = new Set(['', '-', '--', '\u2014', '\u2013', 'n/a', 'na', 'not set', 'not recorded', 'not available', 'none', 'null', 'undefined', 'unknown', 'tbd']);
function foldDigits(value) {
  return String(value).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
    if (code >= 0x6f0 && code <= 0x6f9) return String(code - 0x6f0);
    return String(code - 0xff10);
  });
}
function cleanLine(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\u0640\u00ad\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const bare = cleaned.toLowerCase().replace(/^[\s"'`([{<]+|[\s"'`)\]}>.:;!]+$/g, '');
  return PLACEHOLDERS.has(bare) ? '' : cleaned;
}
// Re-audit guards: canonical matching key (display/stored id untouched),
// alias spellings read canonically, deleted rows never pin, and a
// throwing getter on a damaged record reads as absent, never a crash.
function safeGet(obj, key) { try { return obj?.[key]; } catch { return undefined; } }
function canonKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldDigits(cleanLine(String(value))).toLowerCase().replace(/[^a-z0-9]+/g, '');
}
function flagOn(value) {
  if (value === true || value === 1) return true;
  return ['true', 'yes', 'deleted', 'archived', '1'].includes(cleanLine(value).toLowerCase().replace(/\.+$/, ''));
}
function canonWord(value) {
  return cleanLine(value).toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s"'`([{<]+|[\s"'`)\]}>.:;!]+$/g, '').trim();
}

export const CONNECTION_TYPE_RESIDENTIAL = 'residential';
export const CONNECTION_TYPE_COMMERCIAL_VIP = 'commercial_vip';
export const CONNECTION_TYPES = [CONNECTION_TYPE_RESIDENTIAL, CONNECTION_TYPE_COMMERCIAL_VIP];

/** The only valid stored values; anything else reads as 'residential'. */
export function normalizeConnectionType(value) {
  return canonKey(value) === 'commercialvip' ? CONNECTION_TYPE_COMMERCIAL_VIP : CONNECTION_TYPE_RESIDENTIAL;
}

/** True when the customer record is tagged commercial / plaza VIP. */
export function isCommercialVip(customer) {
  return !!customer && typeof customer === 'object' && !Array.isArray(customer)
    && !flagOn(safeGet(customer, 'deleted'))
    && normalizeConnectionType(safeGet(customer, 'connectionType')) === CONNECTION_TYPE_COMMERCIAL_VIP;
}

/**
 * Open means "still owed work" in both ledgers (SISP-15 + SISP-12 share
 * the Open / In Progress / Resolved status vocabulary). A Resolved item
 * is closed history: it is never pinned and never re-prioritized.
 */
export function isOpenQueueItem(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  if (flagOn(safeGet(item, 'deleted')) || flagOn(safeGet(item, 'archived'))) return false;
  const status = canonWord(safeGet(item, 'status'));
  return status === 'open' || status === 'in progress';
}

/**
 * Finds the customer for a queue item. `customers` may be an array of
 * customer records, a Map keyed by id, a plain object keyed by id, or a
 * lookup function (id) => customer. Unknown ids resolve to null, so
 * area-outage records (customerId AREA_OUTAGE) never pin.
 */
export function queueItemCustomer(customers, item) {
  const customerId = item && typeof item === 'object' ? safeGet(item, 'customerId') : null;
  if (customerId === null || customerId === undefined || customerId === '') return null;
  if (typeof customerId === 'string' && !cleanLine(customerId)) return null;
  const asCustomer = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : null);
  const wanted = canonKey(customerId);
  if (typeof customers === 'function') {
    try { return asCustomer(customers(customerId)); } catch { return null; }
  }
  if (customers instanceof Map) {
    const direct = customers.get(customerId) ?? customers.get(String(customerId));
    if (direct !== undefined) return asCustomer(direct);
    for (const [key, value] of customers) if (canonKey(key) === wanted && wanted) return asCustomer(value);
    return null;
  }
  if (Array.isArray(customers)) {
    return asCustomer(customers.find((c) => c && typeof c === 'object' && !Array.isArray(c) && wanted && canonKey(safeGet(c, 'id')) === wanted));
  }
  if (customers && typeof customers === 'object') {
    if (Object.hasOwn(customers, customerId)) return asCustomer(safeGet(customers, customerId));
    for (const key of Object.keys(customers)) if (wanted && canonKey(key) === wanted) return asCustomer(safeGet(customers, key));
    return null;
  }
  return null;
}

/** True when this queue item must pin to the top: open + VIP customer. */
export function isSlaPinned(item, customers) {
  return isOpenQueueItem(item) && isCommercialVip(queueItemCustomer(customers, item));
}

/**
 * The priority a queue item is worked/displayed at: a pinned (open,
 * VIP) item is always 'Urgent'; any other item keeps its stored
 * priority when it is a known value, else 'Normal'.
 */
export function effectiveQueuePriority(item, customers) {
  if (isSlaPinned(item, customers)) return 'Urgent';
  const priority = item ? canonWord(safeGet(item, 'priority')) : '';
  return priority === 'urgent' ? 'Urgent' : 'Normal';
}

/**
 * The stored priority for a newly logged complaint/ticket: a
 * commercial_vip customer's item is born 'Urgent' whatever the form
 * asked for; a residential item keeps the requested priority (default
 * 'Normal').
 */
export function priorityForNewQueueItem(customer, requestedPriority) {
  if (isCommercialVip(customer)) return 'Urgent';
  return canonWord(requestedPriority) === 'urgent' ? 'Urgent' : 'Normal';
}

/**
 * Pure, stable queue ordering: SLA-pinned items (open + VIP) first, in
 * their existing relative order, then every other item in its existing
 * relative order — residential and resolved items are never reordered
 * among themselves. Returns a NEW array; the input is not mutated.
 * Callers apply their own base ordering first (register: newest
 * reported first; tickets: Open first, newest first) and this pass on
 * top, so a pinned item rises above older residential items without
 * disturbing anything else.
 */
export function sortQueueBySla(items, customers) {
  const rows = Array.isArray(items) ? items : [];
  const pinned = [];
  const rest = [];
  const seenIds = new Set();
  for (const item of rows) {
    const rawId = item && typeof item === 'object' ? safeGet(item, 'id') : '';
    const id = canonKey(rawId);
    if (id) {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
    }
    (isSlaPinned(item, customers) ? pinned : rest).push(item);
  }
  return [...pinned, ...rest];
}
