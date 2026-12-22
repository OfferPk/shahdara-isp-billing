/* Polish #24 — full-history delete: every record keyed to a deleted
 * customer goes with them.
 *
 * Deleting a customer used to remove only the customer record (the
 * polish #10 clean-account gate refused anything else). The user
 * changed the rule on 2026-11-09: deleting a customer deletes the
 * profile AND its entire history, no matter what payments they made —
 * the main use case is a duplicate profile for one household.
 *
 * What rides the record already goes with it: `deleteCustomer` in
 * the ledger core removes the record, and the record carries its
 * bills (with their payments), manual baqaya, complaint tickets
 * (incidents), installment plans, sub-contributors, package history,
 * relocation log, service-status history, disconnect history, monthly
 * price schedule, deposit offsets and pause-skipped months. The gap
 * was the separate per-customer stores — each a localStorage key
 * holding rows keyed to a customer id — whose rows stayed behind as
 * orphans keyed to a customer id that no longer exists.
 *
 * This module is the registry of those stores and the pure
 * purge/restore over them. It never reads storage, the clock or the
 * network, and never mutates an input: the caller supplies the parsed
 * store values (or a storage-like object for the wrappers) and gets
 * new values back. A store whose value does not match its expected
 * shape is left exactly as it was — the purge never guesses.
 *
 * Match kinds:
 *   'customerId' — array of records; record.customerId is the owner.
 *   'customer' — array of records; record.customer is the owner
 *     (wada records and collection promises use `customer`, not
 *     `customerId`).
 *   'either' — household links; record.customerA or record.customerB
 *     is the deleted customer (a link to a deleted customer is dead).
 *   'nestedCustomer' — array of records; record.customer.id is the
 *     owner (optical acceptance certs nest the subscriber).
 *   'complaintRef' — array of records; record.complaintRef is one of
 *     the deleted customer's incident ids (follow-ups, reopen notes
 *     and escalations are filed against the complaint, not the
 *     customer).
 *   'ticketId' — array of records; record.ticketId is one of the
 *     deleted customer's incident ids (satisfaction notes).
 *   'caseId' — array of records; record.caseId is one of the deleted
 *     customer's dispute case ids (resolutions). The case ids come
 *     from the dispute cases removed in the first pass.
 *   'caseRef' — array of records; record.caseRef is one of the deleted
 *     customer's dispute case ids (evidence).
 *   'routeNotes' — one day's object { date, notes: { customerId:
 *     note } }; the deleted customer's note is removed.
 *   'routeOutcomes' — one day's object { date, outcomes: {
 *     customerId: outcome } }; the deleted customer's outcome is
 *     removed.
 *   'routeProgress' — one day's object { date, collectedIds: [...] };
 *     the deleted customer leaves the collected list.
 *
 * Deliberately NOT in the registry (documented, not an oversight):
 *   - Audit trails (the operator audit log, the payment deletion
 *     log) — deleting them would destroy the record of what the
 *     operator did, including the delete itself.
 *   - Splice inspection certs — their records carry no customer key
 *     (enclosure id and location only); they are plant records, not
 *     customer history.
 *   - Referral tracking — a referral record names both the referrer
 *     and the new customer; deleting the referrer must not erase the
 *     new customer's referral, so it needs its own rule, not a blind
 *     customer-id match.
 *   - Any store not listed here: the registry extends one line per
 *     store, once its record shape is verified the same way.
 */

export const CUSTOMER_HISTORY_STORES = Object.freeze([
  // Billing, promises and service state — the customer's money history.
  { key: 'shahdara_wada_records_v1', match: 'customer' },
  { key: 'shahdara_collection_promises_v1', match: 'customer' },
  { key: 'shahdara_collection_promises_v2', match: 'customer' },
  { key: 'shahdara_suspension_records_v1', match: 'customerId' },
  { key: 'shahdara_payment_claims_v1', match: 'customerId' },
  { key: 'shahdara_customer_adjustments', match: 'customerId' },
  { key: 'shahdara_reminder_log_v1', match: 'customerId' },
  // Complaints and disputes — the customer's complaint history.
  { key: 'shahdara_complaint_acks_v1', match: 'customerId' },
  { key: 'shahdara_complaint_followups_v1', match: 'complaintRef' },
  { key: 'shahdara_complaint_reopen_notes_v1', match: 'complaintRef' },
  { key: 'shahdara_complaint_escalations_v1', match: 'complaintRef' },
  { key: 'shahdara_satisfaction_notes_v1', match: 'ticketId' },
  { key: 'shahdara_dispute_cases_v1', match: 'customerId' },
  { key: 'shahdara_dispute_claims', match: 'customerId' },
  { key: 'shahdara_dispute_followups_v1', match: 'customerId' },
  { key: 'shahdara_dispute_letters_sent_v1', match: 'customerId' },
  { key: 'shahdara_dispute_resolutions_v1', match: 'caseId' },
  { key: 'shahdara_dispute_evidence_v1', match: 'caseRef' },
  // Contacts, notes and change history — the customer's record.
  { key: 'shahdara_emc_contacts_v1', match: 'customerId' },
  { key: 'shahdara_chn_notes_v1', match: 'customerId' },
  { key: 'shahdara_gai_notes_v1', match: 'customerId' },
  { key: 'shahdara_hea_notes_v1', match: 'customerId' },
  { key: 'shahdara_sln_notes_v1', match: 'customerId' },
  { key: 'shahdara_sin_notes_v1', match: 'customerId' },
  { key: 'shahdara_taw_flags_v1', match: 'customerId' },
  { key: 'shahdara_fch_changes_v1', match: 'customerId' },
  { key: 'shahdara_mcr_changes_v1', match: 'customerId' },
  { key: 'shahdara_ncl_logs_v1', match: 'customerId' },
  { key: 'shahdara_mvh_moves_v1', match: 'customerId' },
  { key: 'shahdara_hhl_links_v1', match: 'either' },
  { key: 'shahdara_pcd_notes_v1', match: 'customerId' },
  // Service and field QA records for the customer's connection.
  { key: 'shahdara_service_agreements', match: 'customerId' },
  { key: 'shahdara_equipment_retrievals_v1', match: 'customerId' },
  { key: 'shahdara_plan_migrations_v1', match: 'customerId' },
  { key: 'shahdara_orl_certs_v1', match: 'customerId' },
  { key: 'shahdara_ddmi_certs_v1', match: 'customerId' },
  { key: 'shahdara_drop_inspections_v1', match: 'customerId' },
  { key: 'shahdara_ethernet_cert_v1', match: 'customerId' },
  { key: 'shahdara_optical_acceptance_v1', match: 'nestedCustomer' },
  // Today's field route state — date-scoped, gone at midnight anyway.
  { key: 'shahdara_field_route_notes', match: 'routeNotes' },
  { key: 'shahdara_field_route_outcomes', match: 'routeOutcomes' },
  { key: 'shahdara_field_route_progress', match: 'routeProgress' },
]);

const DISPUTE_CASES_KEY = 'shahdara_dispute_cases_v1';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Copy own enumerable keys without letting one throwing getter
// crash the whole purge/restore; that key is simply left out of
// the copy (its store stays untouched).
function safeStoreCopy(source) {
  const out = {};
  for (const key of Object.keys(source)) {
    try {
      Object.defineProperty(out, key, { value: source[key], enumerable: true, writable: true, configurable: true });
    } catch { /* damaged store value: leave it out */ }
  }
  return out;
}

// One identity read for every owner key: a numeric id, a padded
// spelling, or Urdu/Arabic/fullwidth digits name the same customer
// the rest of the app reads, so their history must purge too —
// strict string equality left those rows behind as orphans.
// Case is preserved: 'C1' and 'c1' may be different customers.
const HISTORY_INVISIBLE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const HISTORY_PLACEHOLDER_IDS = new Set(['undefined', 'null', 'nan', 'n/a', 'na', '-', '{id}', '{customerid}', 'unknown', 'tbd']);
const HISTORY_PLACEHOLDER_WORDS = new Set(['undefined', 'null', 'nan', 'na', 'n', 'a', 'none', 'nil',
  'missing', 'blank', 'pending', 'not', 'known', 'available', 'yet', 'still', 'currently', 'now',
  'no', 'unknown', 'tbd', 'نامعلوم', 'معلوم', 'نہیں', 'خالی', 'کوئی']);
function historyIdText(value) {
  // An unsafe-integer numeric id cannot be held exactly: two
  // different customers collapse to one rounded id, so it names
  // nobody here and must never purge.
  if (typeof value === 'number') return Number.isSafeInteger(value) && value !== 0 ? String(value) : '';
  if (typeof value !== 'string') return '';
  // NFKC folds fullwidth letters too (Ｃ1 is C1); tatweel is an
  // invisible stretch mark, never part of an id.
  const text = value.normalize('NFKC').replace(HISTORY_INVISIBLE_RE, '').replace(/\u0640/g, '').trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
  // A placeholder names nobody: purging by it would delete every
  // orphan row that carries the same placeholder. A compound
  // placeholder ("unknown / tbd") and a template ("{customer id}")
  // name nobody either.
  if (HISTORY_PLACEHOLDER_IDS.has(text.toLowerCase())) return '';
  if (/^\{\s*(customer\s*)?(id|record|ref|name)?\s*\}$/i.test(text)) return '';
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/gu).filter(Boolean);
  if (words.length > 1 && words.every((word) => HISTORY_PLACEHOLDER_WORDS.has(word))) return '';
  // A zero id names no customer: purging by it would take every
  // zero-keyed orphan row at once.
  if (/^0+$/.test(text)) return '';
  // A purely numeric id reads the same with leading zeros.
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  // Slash/dot/underscore spellings of one id (C/1, C.1, C_1) are
  // the same customer as C-1, so their history purges too; case
  // is still preserved.
  return text.replace(/(?<=[\p{L}\p{N}])[\/._]+(?=[\p{L}\p{N}])/gu, '-');
}
function isHistoryRow(value) {
  return value !== null && typeof value === 'object';
}
function sameHistoryId(value, customerId) {
  const id = historyIdText(value);
  return id !== '' && id === customerId;
}

function rowBelongsToCustomer(row, entry, customerId) {
  if (!isHistoryRow(row)) return false;
  try { return rowBelongsToCustomerInner(row, entry, customerId); } catch { return false; }
}
function rowBelongsToCustomerInner(row, entry, customerId) {
  switch (entry.match) {
    case 'customerId': return sameHistoryId(row.customerId, customerId);
    case 'customer': return sameHistoryId(row.customer, customerId);
    case 'either': return sameHistoryId(row.customerA, customerId) || sameHistoryId(row.customerB, customerId);
    case 'nestedCustomer': return isHistoryRow(row.customer) && sameHistoryId(row.customer.id, customerId);
    default: return false;
  }
}

// Purge one array store. Returns { kept, removed } where removed is
// [{ index, row }] — the index is kept so restore puts each row back
// at its exact position.
function purgeArrayStore(value, belongs) {
  if (!Array.isArray(value)) return null;
  const kept = [];
  const removed = [];
  value.forEach((row, index) => {
    let hit = false;
    try { hit = belongs(row); } catch { hit = false; }
    if (hit) removed.push({ index, row });
    else kept.push(row);
  });
  return { kept, removed };
}

function purgeRouteMapStore(value, containerField, customerId) {
  // A container (or a value inside it) whose getter throws is a
  // damaged store: it stays exactly as it was and the other
  // stores still purge — the spread must never crash the delete.
  try { return purgeRouteMapStoreInner(value, containerField, customerId); } catch { return null; }
}
function purgeRouteMapStoreInner(value, containerField, customerId) {
  if (!isObject(value) || !isObject(value[containerField])) return null;
  // Every key spelling of this customer leaves, not only the exact
  // key: a padded/Urdu-digit note key is still their note.
  const keys = Object.keys(value[containerField])
    .filter((key) => sameHistoryId(key, customerId));
  if (keys.length === 0) return { kept: value, removed: null };
  const keptContainer = { ...value[containerField] };
  const removed = {};
  // defineProperty so a '__proto__' note is an own bundle key that
  // survives JSON, not a prototype write that vanishes.
  for (const key of keys) {
    Object.defineProperty(removed, key, { value: keptContainer[key], enumerable: true, writable: true, configurable: true });
    delete keptContainer[key];
  }
  return { kept: { ...value, [containerField]: keptContainer }, removed };
}

function purgeRouteProgressStore(value, customerId) {
  try { return purgeRouteProgressStoreInner(value, customerId); } catch { return null; }
}
function purgeRouteProgressStoreInner(value, customerId) {
  if (!isObject(value) || !Array.isArray(value.collectedIds)) return null;
  // Every occurrence leaves: a duplicated collected id must not
  // keep the deleted customer on today's route after the purge.
  const entries = [];
  const keptIds = [];
  value.collectedIds.forEach((id, index) => {
    if (sameHistoryId(id, customerId)) entries.push({ index, value: id });
    else keptIds.push(id);
  });
  if (entries.length === 0) return { kept: value, removed: null };
  return {
    kept: { ...value, collectedIds: keptIds },
    // Single occurrence keeps the original bundle shape exactly;
    // entries ride along only when duplicates were removed.
    removed: entries.length === 1
      ? { index: entries[0].index, customerId }
      : { index: entries[0].index, customerId, entries },
  };
}

/**
 * Purge every registry store row keyed to the deleted customer.
 * `stores` is a plain object of parsed store values ({ storeKey:
 * parsedValue }); it is never mutated. `complaintRefs` is the deleted
 * customer's incident ids (their complaint tickets ride the customer
 * record, so the caller passes them in). Returns { stores, removed }:
 * `stores` holds the kept values, `removed` holds exactly what was
 * taken out, keyed by store — the 5-second Undo restores from it.
 */
export function purgeCustomerHistoryStores(stores, { customerId: rawCustomerId, complaintRefs = [] } = {}) {
  const source = isObject(stores) ? stores : {};
  const removed = {};
  const next = safeStoreCopy(source);
  const customerId = historyIdText(rawCustomerId);
  if (customerId === '') return { stores: next, removed };
  // An empty ref names no complaint; it must never purge rows whose
  // ref is blank. Numeric/padded/Urdu-digit refs read as their id.
  const complaintRefSet = new Set((Array.isArray(complaintRefs) ? complaintRefs : [complaintRefs])
    .map(historyIdText).filter((ref) => ref !== ''));
  const disputeCaseIds = new Set();

  // Pass 1 — everything keyed directly to the customer. The dispute
  // cases removed here give the case ids for pass 2.
  for (const entry of CUSTOMER_HISTORY_STORES) {
    if (!(entry.key in source)) continue;
    let value;
    try { value = source[entry.key]; } catch { continue; }
    let result = null;
    if (entry.match === 'routeNotes') result = purgeRouteMapStore(value, 'notes', customerId);
    else if (entry.match === 'routeOutcomes') result = purgeRouteMapStore(value, 'outcomes', customerId);
    else if (entry.match === 'routeProgress') result = purgeRouteProgressStore(value, customerId);
    else if (['customerId', 'customer', 'either', 'nestedCustomer'].includes(entry.match)) {
      result = purgeArrayStore(value, row => rowBelongsToCustomer(row, entry, customerId));
    } else continue;
    if (result === null) continue;
    if (result.removed === null || (Array.isArray(result.removed) && result.removed.length === 0)) continue;
    next[entry.key] = result.kept;
    removed[entry.key] = result.removed;
    if (entry.key === DISPUTE_CASES_KEY) {
      for (const { row } of result.removed) {
        // A dispute row whose id getter throws contributes no case
        // id; it must never crash the rest of the purge.
        let caseId = '';
        try { caseId = isHistoryRow(row) ? historyIdText(row.id) : ''; } catch { caseId = ''; }
        if (caseId !== '') disputeCaseIds.add(caseId);
      }
    }
  }

  // Pass 2 — rows filed against the customer's complaints and dispute
  // cases, not against the customer directly.
  for (const entry of CUSTOMER_HISTORY_STORES) {
    if (!(entry.key in source)) continue;
    if (entry.match !== 'complaintRef' && entry.match !== 'ticketId' && entry.match !== 'caseId' && entry.match !== 'caseRef') continue;
    const field = entry.match;
    const ids = (field === 'complaintRef' || field === 'ticketId') ? complaintRefSet : disputeCaseIds;
    if (ids.size === 0) continue;
    let pass2Value;
    try { pass2Value = source[entry.key]; } catch { continue; }
    const result = purgeArrayStore(pass2Value, row => isHistoryRow(row) && ids.has(historyIdText(row[field])));
    if (result === null || result.removed.length === 0) continue;
    next[entry.key] = result.kept;
    removed[entry.key] = result.removed;
  }

  return { stores: next, removed };
}

/**
 * Put a removed bundle back, exactly: array rows return to their
 * recorded positions, route entries return to their maps, the
 * collected id returns to its slot. `stores` is never mutated.
 */
export function restoreCustomerHistoryStores(stores, removed) {
  const source = isObject(stores) ? stores : {};
  const bundle = isObject(removed) ? removed : {};
  const next = safeStoreCopy(source);
  for (const entry of CUSTOMER_HISTORY_STORES) {
    if (!(entry.key in bundle)) continue;
    let taken; let value;
    try { taken = bundle[entry.key]; } catch { continue; }
    try { value = source[entry.key]; } catch { value = undefined; }
    if (entry.match === 'routeNotes' || entry.match === 'routeOutcomes') {
      const field = entry.match === 'routeNotes' ? 'notes' : 'outcomes';
      if (!isObject(taken)) continue;
      let container;
      try { container = isObject(value) ? value[field] : undefined; } catch { container = undefined; }
      const base = isObject(value) && isObject(container) ? safeStoreCopy(value) : { [field]: {} };
      // Undo never clobbers a newer entry written after the purge
      // under the same key; it only fills keys still missing.
      const merged = isObject(container) ? safeStoreCopy(container) : {};
      for (const key of Object.keys(taken)) {
        // Own-key check: 'constructor'/'__proto__' are inherited on
        // every object, so `in` would block their restore forever.
        if (!Object.prototype.hasOwnProperty.call(merged, key)) {
          try {
            Object.defineProperty(merged, key, { value: taken[key], enumerable: true, writable: true, configurable: true });
          } catch { /* damaged bundle entry: skip it */ }
        }
      }
      base[field] = merged;
      next[entry.key] = base;
    } else if (entry.match === 'routeProgress') {
      if (!isObject(taken)) continue;
      let rawEntries;
      try {
        rawEntries = Array.isArray(taken.entries) && taken.entries.length > 0
          ? taken.entries
          : (Number.isInteger(taken.index) && historyIdText(taken.customerId) !== ''
            ? [{ index: taken.index, value: taken.customerId }] : []);
      } catch { continue; }
      // Extract safely before sorting, as with array stores.
      const entries = [];
      for (let i = 0; i < rawEntries.length; i += 1) {
        try {
          const entryRow = rawEntries[i];
          entries.push({ index: entryRow?.index, value: entryRow?.value });
        } catch { /* damaged bundle entry: skip it */ }
      }
      if (entries.length === 0) continue;
      let collected;
      try { collected = isObject(value) ? value.collectedIds : undefined; } catch { collected = undefined; }
      const ids = Array.isArray(collected) ? [...collected] : [];
      // A negative recorded index clamps to the front, never splices
      // in from the end; an entry already back in place (Undo tapped
      // twice) is not inserted again.
      for (const entryRow of entries.sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
        if (!Number.isInteger(entryRow.index)) continue;
        const at = Math.max(0, Math.min(entryRow.index, ids.length));
        if (ids[at] !== entryRow.value) ids.splice(at, 0, entryRow.value);
      }
      next[entry.key] = isObject(value) ? { ...safeStoreCopy(value), collectedIds: ids } : { collectedIds: ids };
    } else {
      if (!Array.isArray(taken)) continue;
      const kept = Array.isArray(value) ? [...value] : [];
      // Extract index/row safely before sorting: a bundle entry
      // whose getter throws is skipped, never a sort crash that
      // loses the rest of the Undo.
      const extracted = [];
      for (let i = 0; i < taken.length; i += 1) {
        try {
          const item = taken[i];
          extracted.push({ index: item?.index, row: item?.row });
        } catch { /* damaged bundle entry: skip it */ }
      }
      const ordered = extracted.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      for (const item of ordered) {
        const { index, row } = item;
        if (!isHistoryRow(row) || !Number.isInteger(index)) continue;
        const at = Math.max(0, Math.min(index, kept.length));
        // Undo tapped twice must not duplicate the row: if the exact
        // row already sits at its recorded position, it is restored.
        let already = false;
        try { already = JSON.stringify(kept[at]) === JSON.stringify(row); } catch { already = false; }
        if (!already) kept.splice(at, 0, row);
      }
      next[entry.key] = kept;
    }
  }
  return next;
}

function readStore(storage, key) {
  try {
    const raw = storage?.getItem?.(key);
    if (raw === null || raw === undefined) return { present: false, value: undefined };
    return { present: true, value: JSON.parse(raw) };
  } catch {
    return { present: false, value: undefined };
  }
}

function writeStore(storage, key, value) {
  try {
    storage?.setItem?.(key, JSON.stringify(value));
    return true;
  } catch { return false; /* a failed write leaves the previous value in place */ }
}

/**
 * Storage wrapper for the delete handler: purge the registry stores
 * in a storage-like object ({ getItem, setItem }) and return the
 * removed bundle for the Undo. Only stores that actually change are
 * written back. Never throws — unreadable storage simply purges
 * nothing.
 */
export function purgeCustomerHistoryFromStorage(storage, { customerId, complaintRefs = [] } = {}) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') return { removed: {} };
  const parsed = {};
  for (const entry of CUSTOMER_HISTORY_STORES) {
    const { present, value } = readStore(storage, entry.key);
    if (present) parsed[entry.key] = value;
  }
  const { stores, removed } = purgeCustomerHistoryStores(parsed, { customerId, complaintRefs });
  // Only a store that actually wrote is claimed removed: a failed
  // write left its rows in place, so its Undo bundle must not
  // pretend they were taken out.
  const written = {};
  for (const key of Object.keys(removed)) {
    if (writeStore(storage, key, stores[key])) written[key] = removed[key];
  }
  return { removed: written };
}

/**
 * Storage wrapper for the Undo: put a removed bundle back into a
 * storage-like object. Never throws.
 */
export function restoreCustomerHistoryToStorage(storage, removed) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') return;
  if (!isObject(removed)) return;
  // Only registry stores are ever written back. A bundle key
  // outside the registry, or a registry entry that could not be
  // restored, must never write `undefined` over a live store.
  const registryKeys = new Set(CUSTOMER_HISTORY_STORES.map((entry) => entry.key));
  const parsed = {};
  for (const key of Object.keys(removed)) {
    if (!registryKeys.has(key)) continue;
    const { present, value } = readStore(storage, key);
    if (present) parsed[key] = value;
  }
  const restored = restoreCustomerHistoryStores(parsed, removed);
  for (const key of Object.keys(removed)) {
    if (!registryKeys.has(key)) continue;
    if (!Object.prototype.hasOwnProperty.call(restored, key)) continue;
    if (restored[key] === undefined) continue;
    // A bundle entry the restore skipped (wrong shape) leaves the
    // stored value exactly as it was: writing the parsed copy
    // back would still overwrite a newer write with a stale one.
    let taken;
    try { taken = removed[key]; } catch { continue; }
    const entry = CUSTOMER_HISTORY_STORES.find((item) => item.key === key);
    const restorable = entry.match === 'routeNotes' || entry.match === 'routeOutcomes' || entry.match === 'routeProgress'
      ? isObject(taken) : Array.isArray(taken);
    if (!restorable) continue;
    writeStore(storage, key, restored[key]);
  }
}
