/**
 * Shahdara ISP Billing - Field Collection Rounds & Door-to-Door Dues Recovery Suite
 *
 * Implements:
 * 1. Per Area / Mohalla collection route lists prioritizing customers with outstanding dues.
 * 2. Real-time route progress counter: completed vs pending stops, collected vs target dues.
 * 3. 1-Tap 2-tap Quick Collect integration for instant field payment recording and automated stop checkoff.
 * 4. 1-Tap Mobile Quick Profile access for instant balance, billing history, and package details.
 * 5. Direct telephone calling (tel:), Google Maps door-to-door directions, and personalized WhatsApp reminder drafts.
 * 6. One-click clipboard copy reminder fallback when customer phone is missing or unrecorded.
 * 7. Daily dispatch manifest export and 80mm thermal/A4 printable field technician route slip.
 * 8. Persistent date-indexed progress tracking in localStorage under 'shahdara_field_route_progress'.
 */

export const FIELD_ROUTE_PROGRESS_KEY = 'shahdara_field_route_progress';
export const FIELD_ROUTE_NOTES_KEY = 'shahdara_field_route_notes';
export const FIELD_ROUTE_OUTCOMES_KEY = 'shahdara_field_route_outcomes';
export const FIELD_ROUTE_ORDER_KEY = 'shahdara_field_route_order';
import { sequenceRouteStops } from './route-sequencing.js';
import { compareMohallaAreas } from './owner-insights.js';
import { buildDayTargetProgress, getDayTarget, setDayTarget, clearDayTarget } from './day-target.js';
import { fieldViewRouteOutcomeButtons } from './field-view.js';
import { loadPreferredCollectionDayList, preferredCollectionDayForCustomer, preferredCollectionDayLineHtml } from './preferred-collection-day.js';
import { loadGateAccessInstructionList, gateAccessInstructionForCustomer, gateAccessInstructionLineHtml } from './gate-access-instruction.js';
import { loadTemporarilyAwayFlagList, temporarilyAwayFlagForCustomer, temporarilyAwayLineHtml, isTemporarilyAwayFlagActive } from './temporarily-away-flag.js';
// QC-8: the append-only visit log (history beside the single-slot
// round stores) and the operator audit log (one field_visit entry
// per recorded visit).
import { loadVisitLog, visitLogDates, visitLogEntriesForDate, visitHistoryDayHtml, visitHistoryDateOptionsHtml, recordVisitLogEntry, VISIT_LOG_OUTCOME_LABELS } from './route-visit-history.js';
import { appendAuditEntry, normalizeAuditLog, AUDIT_LOG_STORAGE_KEY } from './audit-log.js';
import { formatPKR } from './core.js';


const foldDigitsQc=(v)=>String(v).replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g,(ch)=>{const c=ch.charCodeAt(0);return String(c>=0xff10?c-0xff10:c>=0x06f0?c-0x06f0:c-0x0660);});
const strictNumQc=(v)=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;const t=foldDigitsQc(v).trim();if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(t))return null;const n=Number(t.replace(/,/g,''));return Number.isFinite(n)?n:null;};
const truthyQc=(v)=>v===true||v===1||(typeof v==='string'&&['true','yes','on','1'].includes(v.trim().toLowerCase()));
const PLACEHOLDER_QC=new Set(['','-','null','undefined','none','n/a','__proto__','constructor','prototype']);
const cleanIdQc=(v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;const t=foldDigitsQc(String(v)).trim();return PLACEHOLDER_QC.has(t.toLowerCase())?null:t;};
const targetDateQc=(v)=>{const t=typeof v==='string'?foldDigitsQc(v).trim():'';return validDateQc(t)?t:getTodayDateString();};
const safeReadQc=(obj,key)=>{try{return obj?.[key];}catch{return undefined;}};
const validDateQc=(v)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00.000Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v;};

const textQc=(v)=>typeof v==='string'?v:(typeof v==='number'&&Number.isFinite(v)?String(v):'');
const flatQc=(v)=>textQc(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g,'').replace(/[\r\n\u2028\u2029]+/g,' ').trim();
const outcomeQc=(v)=>{const t=textQc(v).trim().toLowerCase().replace(/[\s-]+/g,'_');return ['pending','paid','partial','promised','not_home','refused','dispute','no_answer','call_later'].includes(t)?t:'pending';};
export const COLLECTION_PROMISES_STORAGE_KEY = 'shahdara_collection_promises_v1';
export const PAKISTAN_TIME_ZONE = 'Asia/Karachi';

// Field Route ⋯ menu: the document-level tap-outside listener binds once
// per module load (setupFieldRouteSheet can run more than once).
let routeFooterMenuOutsideBound = false;

export const FIELD_ROUTE_OUTCOMES = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  PARTIAL: 'partial',
  PROMISED: 'promised',
  NOT_HOME: 'not_home',
  REFUSED: 'refused',
  // Plan 2 (Plan 1-100): the two visit outcomes the route sheet
  // could not record before — a dispute is a visit note only, it
  // does not create or resolve a dispute case (see
  // visit-outcomes.js).
  DISPUTE: 'dispute',
  NO_ANSWER: 'no_answer',
  // QC-1: a "call them later" visit — attended, no money, follow up
  // by phone. Same shape as the other missed-visit outcomes.
  CALL_LATER: 'call_later'
});

/**
 * Returns today's date formatted as YYYY-MM-DD in Pakistan Standard Time (Asia/Karachi).
 * @param {Date} [date]
 * @returns {string} YYYY-MM-DD
 */
export function getTodayDateString(date = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: PAKISTAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = Object.fromEntries(
      formatter.formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

function createSafeElement(tag) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    return document.createElement(tag);
  }
  return {
    tagName: String(tag).toUpperCase(),
    className: '',
    innerHTML: '',
    textContent: '',
    style: {},
    setAttribute() {},
    getAttribute() { return null; },
    appendChild() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    classList: {
      add() {},
      remove() {},
      contains() { return false; },
      toggle() {}
    }
  };
}

/**
 * Retrieves the field route progress record from storage for the specified date.
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @returns {{ date: string, collectedIds: string[] }}
 */
export function getFieldRouteProgress(storage, dateStr) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store || typeof store.getItem !== 'function') {
    return { date: targetDate, collectedIds: [] };
  }
  try {
    const raw = store.getItem(FIELD_ROUTE_PROGRESS_KEY);
    if (!raw) return { date: targetDate, collectedIds: [] };
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === targetDate && Array.isArray(parsed.collectedIds)) {
      const seen=new Set();const ids=[];
      for(const raw of parsed.collectedIds){const id=cleanIdQc(raw);if(id&&!seen.has(id)){seen.add(id);ids.push(id);}}
      return { date: targetDate, collectedIds: ids };
    }
    return { date: targetDate, collectedIds: [] };
  } catch {
    return { date: targetDate, collectedIds: [] };
  }
}

/**
 * Marks a customer stop as collected or pending in storage for the specified date.
 * @param {string} customerId
 * @param {boolean} [collected=true]
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @returns {{ date: string, collectedIds: string[] }}
 */
export function markRouteStopCollected(customerId, collected = true, storage, dateStr) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const progress = getFieldRouteProgress(store, targetDate);
  const set = new Set(progress.collectedIds || []);
  const cid = cleanIdQc(customerId);
  if (!cid) return progress;
  const isCollected = collected === true || collected === 1 || (typeof collected === 'string' && ['true','yes','on','1'].includes(collected.trim().toLowerCase()));
  if (isCollected) {
    set.add(cid);
  } else {
    set.delete(cid);
  }
  const updated = {
    date: targetDate,
    collectedIds: Array.from(set)
  };
  if (store && typeof store.setItem === 'function') {
    try {
      store.setItem(FIELD_ROUTE_PROGRESS_KEY, JSON.stringify(updated));
    } catch {}
  }
  return updated;
}

/**
 * Resets the field route progress for the specified date.
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @returns {{ date: string, collectedIds: string[] }}
 */
export function clearFieldRouteProgress(storage, dateStr) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const empty = { date: targetDate, collectedIds: [] };
  if (store && typeof store.setItem === 'function') {
    try {
      store.setItem(FIELD_ROUTE_PROGRESS_KEY, JSON.stringify(empty));
    } catch {}
  }
  return empty;
}

/**
 * Retrieves the field route notes from storage for the specified date.
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @returns {Record<string, string>} Mapping of customerId to note text
 */
export function getFieldRouteNotes(storage, dateStr) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store || typeof store.getItem !== 'function') {
    return {};
  }
  try {
    const raw = store.getItem(FIELD_ROUTE_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === targetDate && typeof parsed.notes === 'object' && parsed.notes !== null && !Array.isArray(parsed.notes)) {
      const clean={};
      for(const [k,v] of Object.entries(parsed.notes)){const id=cleanIdQc(k);if(id&&(typeof v==='string'||typeof v==='number'))clean[id]=String(v);}
      return clean;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Saves a quick field note (e.g. "Promise 20th", "Shop closed") for a stop.
 * @param {string} customerId
 * @param {string} note
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @returns {Record<string, string>} Updated notes mapping
 */
export function saveFieldRouteNote(customerId, note, storage, dateStr) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const currentNotes = getFieldRouteNotes(store, targetDate);
  const cid = cleanIdQc(customerId);
  if (!cid) return currentNotes;
  const trimmed = flatQc(note);
  if (trimmed) {
    currentNotes[cid] = trimmed;
  } else {
    delete currentNotes[cid];
  }
  const payload = {
    date: targetDate,
    notes: currentNotes
  };
  if (store && typeof store.setItem === 'function') {
    try {
      store.setItem(FIELD_ROUTE_NOTES_KEY, JSON.stringify(payload));
    } catch {}
  }
  return currentNotes;
}

/**
 * Retrieves recorded field route visit outcomes for the specified date.
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @returns {Record<string, { outcome: string, promiseDate?: string|null, promiseAmount?: number|null, note?: string, timestamp?: string }>}
 */
export function getFieldRouteOutcomes(storage, dateStr) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store || typeof store.getItem !== 'function') {
    return {};
  }
  try {
    const raw = store.getItem(FIELD_ROUTE_OUTCOMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const cleanOutcomes=(src)=>{const clean={};if(!src||typeof src!=='object'||Array.isArray(src))return clean;for(const [k,v] of Object.entries(src)){const id=cleanIdQc(k);if(id&&v&&typeof v==='object')clean[id]={...v,outcome:outcomeQc(v.outcome)};}return clean;};
    if (parsed && parsed.date === targetDate && typeof parsed.outcomes === 'object' && parsed.outcomes !== null) {
      return cleanOutcomes(parsed.outcomes);
    }
    if (parsed && typeof parsed === 'object' && parsed[targetDate] && typeof parsed[targetDate] === 'object') {
      return cleanOutcomes(parsed[targetDate]);
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Saves a structured visit outcome (paid, partial, promised, not_home, refused, dispute, no_answer, call_later) for a customer stop.
 * Plan 2 (Plan 1-100) added dispute and no_answer to the catalogue;
 * both are non-payment outcomes, so they mark the stop uncollected
 * like not_home and refused, and neither creates a payment, a Waada
 * promise, or a dispute case.
 * Automatically synchronizes with stop collection status and collection promises.
 *
 * @param {string} customerId
 * @param {string|object} outcomeData - 'paid'|'partial'|'promised'|'not_home'|'refused'|'dispute'|'no_answer'|'call_later' or object
 * @param {Storage|object} [storage]
 * @param {string} [dateStr]
 * @param {object} [options]
 * @returns {object} Updated customer outcome record
 */
export function saveFieldRouteOutcome(customerId, outcomeData, storage, dateStr, options = {}) {
  const targetDate = targetDateQc(dateStr);
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const currentOutcomes = getFieldRouteOutcomes(store, targetDate);
  const cid = cleanIdQc(customerId);
  if (!cid) return { outcome: 'pending' };
  customerId = cid;
  const outcome = outcomeQc(typeof outcomeData === 'string' ? outcomeData : (safeReadQc(outcomeData, 'outcome') || 'pending'));
  const rawNote = typeof outcomeData === 'object' ? (safeReadQc(outcomeData, 'note') ?? safeReadQc(outcomeData, 'visitNote')) : '';
  const noteVal = flatQc(rawNote);

  const nowIso = new Date().toISOString();
  const record = {
    outcome,
    promiseDate: typeof outcomeData === 'object' && validDateQc(safeReadQc(outcomeData, 'promiseDate')) ? safeReadQc(outcomeData, 'promiseDate') : null,
    promiseAmount: typeof outcomeData === 'object' && strictNumQc(safeReadQc(outcomeData, 'promiseAmount')) !== null ? Math.max(0, strictNumQc(safeReadQc(outcomeData, 'promiseAmount'))) : null,
    note: noteVal,
    visitNote: noteVal,
    // Plan 2 (Plan 1-100): the follow-up date for this visit, used
    // by visit-outcomes.js buildNextActionQueue. Stored as recorded;
    // the queue derives a date when none is given.
    nextActionDate: typeof outcomeData === 'object' && validDateQc(safeReadQc(outcomeData, 'nextActionDate')) ? safeReadQc(outcomeData, 'nextActionDate') : null,
    amount: typeof outcomeData === 'object' && strictNumQc(safeReadQc(outcomeData, 'amount')) !== null ? Math.max(0, strictNumQc(safeReadQc(outcomeData, 'amount'))) : null,
    timestamp: nowIso
  };

  if (outcome === 'pending') {
    delete currentOutcomes[customerId];
  } else {
    currentOutcomes[customerId] = record;
  }

  const payload = {
    date: targetDate,
    outcomes: currentOutcomes
  };

  if (store && typeof store.setItem === 'function') {
    try {
      store.setItem(FIELD_ROUTE_OUTCOMES_KEY, JSON.stringify(payload));
    } catch {}
  }

  // Synchronize with markRouteStopCollected
  if (outcome === 'paid' || outcome === 'partial') {
    markRouteStopCollected(customerId, true, store, targetDate);
  } else {
    markRouteStopCollected(customerId, false, store, targetDate);
  }

  // If promised, also synchronize with collection promises storage
  if (outcome === 'promised' && record.promiseDate && store && typeof store.getItem === 'function') {
    try {
      const rawPromises = store.getItem(COLLECTION_PROMISES_STORAGE_KEY);
      const promisesList = rawPromises ? JSON.parse(rawPromises) : [];
      const custObj = options.customer || {};
      const promiseId = `prom-${customerId}-${targetDate}`;

      const promiseEntry = {
        id: promiseId,
        customerId: String(customerId),
        customerNumber: strictNumQc(custObj.customerNumber),
        customerName: String(custObj.name || options.name || 'Subscriber').trim(),
        phone: String(custObj.phone || options.phone || '').trim(),
        area: String(custObj.area || custObj.sector || options.area || '').trim(),
        promisedDate: record.promiseDate,
        promisedAmount: record.promiseAmount || Math.max(0, strictNumQc(custObj.totalDue) || 0),
        note: record.note || 'Promise recorded on route visit',
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
        fulfilledAt: null,
        fulfilledPaymentId: null
      };

      const existingIdx = Array.isArray(promisesList)
        ? promisesList.findIndex(p => p.id === promiseId || (p.customerId === customerId && p.status === 'pending'))
        : -1;
      if (existingIdx >= 0) {
        promisesList[existingIdx] = { ...promisesList[existingIdx], ...promiseEntry };
      } else if (Array.isArray(promisesList)) {
        promisesList.push(promiseEntry);
      }
      store.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promisesList));
    } catch {}
  }

  // QC-8: every recorded visit (any non-pending outcome) appends to
  // the append-only visit log and to the operator audit log. A
  // re-mark appends a new entry — the earlier entry is never
  // overwritten. Clearing a mark ('pending') is not a visit: it
  // writes nothing here. Both writes are best-effort and never
  // block the outcome save itself.
  if (outcome !== 'pending') {
    recordVisitLogEntry(store, {
      date: targetDate,
      customerId: String(customerId),
      customerNumber: options.customer?.customerNumber ?? null,
      customerName: options.customer?.name ?? '',
      outcome,
      note: noteVal,
      timestamp: nowIso,
      source: typeof options.source === 'string' ? options.source : '',
    }, targetDate);
    appendFieldVisitAudit(store, {
      customerId: String(customerId),
      customerName: String(options.customer?.name ?? ''),
      outcome,
      note: noteVal,
      timestamp: nowIso,
    });
  }

  return currentOutcomes[customerId] || { outcome: 'pending' };
}

/**
 * QC-8: one `field_visit` audit entry per recorded visit, so the
 * audit trail shows what happened on each stop. The audit log is
 * append-only by construction; a logging failure is contained (the
 * visit itself was already recorded) and never throws.
 * @param {Storage|object} store
 * @param {object} fields
 */
function appendFieldVisitAudit(store, { customerId, customerName, outcome, note, timestamp }) {
  if (!store || typeof store.getItem !== 'function' || typeof store.setItem !== 'function') return;
  try {
    const label = VISIT_LOG_OUTCOME_LABELS[outcome] || outcome;
    const detail = note ? `${label} · ${note}` : label;
    const raw = store.getItem(AUDIT_LOG_STORAGE_KEY);
    const current = raw ? normalizeAuditLog(JSON.parse(raw)) : [];
    const updated = appendAuditEntry(current, {
      id: `audit-${Date.now()}-${customerId}`,
      timestamp,
      action: 'field_visit',
      recordRef: customerId,
      customerId,
      customerName,
      detail,
    });
    store.setItem(AUDIT_LOG_STORAGE_KEY, JSON.stringify(updated));
  } catch {}
}

/**
 * Retrieves the custom ordered stop customer IDs for a sector.
 * @param {string} [sector='All']
 * @param {Storage|object} [storage]
 * @returns {Array<string>}
 */
export function getFieldRouteCustomOrder(sector = 'All', storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store || typeof store.getItem !== 'function') return [];
  try {
    const raw = store.getItem(FIELD_ROUTE_ORDER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const key = sector || 'All';
      if (!Array.isArray(parsed[key])) return [];
      const seen=new Set();const ids=[];
      for(const raw of parsed[key]){const id=cleanIdQc(raw);if(id&&!seen.has(id)){seen.add(id);ids.push(id);}}
      return ids;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Saves the custom ordered stop customer IDs for a sector.
 * @param {string} [sector='All']
 * @param {Array<string>} orderedIds
 * @param {Storage|object} [storage]
 * @returns {Array<string>}
 */
export function saveFieldRouteCustomOrder(sector = 'All', orderedIds = [], storage) {
  const seenIds=new Set();const cleanIds=[];
  for(const raw of Array.isArray(orderedIds)?orderedIds:[]){const id=cleanIdQc(raw);if(id&&!seenIds.has(id)){seenIds.add(id);cleanIds.push(id);}}
  orderedIds = cleanIds;
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store || typeof store.setItem !== 'function') return orderedIds;
  try {
    let currentMap = {};
    const raw = store.getItem(FIELD_ROUTE_ORDER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') currentMap = parsed;
    }
    currentMap[sector || 'All'] = orderedIds;
    store.setItem(FIELD_ROUTE_ORDER_KEY, JSON.stringify(currentMap));
    return currentMap[sector || 'All'];
  } catch {
    return orderedIds;
  }
}

/**
 * Moves a customer stop up or down in the route order for a sector.
 * @param {string} customerId
 * @param {'up'|'down'} direction
 * @param {string} [sector='All']
 * @param {Array<string>} [fallbackOrder=[]]
 * @param {Storage|object} [storage]
 * @returns {Array<string>}
 */
export function moveRouteStop(customerId, direction, sector = 'All', fallbackOrder = [], storage) {
  const cid = cleanIdQc(customerId);
  const currentOrder = getFieldRouteCustomOrder(sector, storage);
  const seenMove=new Set();const cleanFallback=[];
  for(const raw of Array.isArray(fallbackOrder)?fallbackOrder:[]){const id=cleanIdQc(raw);if(id&&!seenMove.has(id)){seenMove.add(id);cleanFallback.push(id);}}
  let orderList = currentOrder.length > 0 ? [...currentOrder] : cleanFallback;
  if (!cid) return orderList;
  customerId = cid;
  direction = typeof direction === 'string' ? direction.trim().toLowerCase() : direction;

  if (!orderList.includes(customerId)) {
    orderList.push(customerId);
  }

  const idx = orderList.indexOf(customerId);
  if (idx < 0) return orderList;

  if (direction === 'up' && idx > 0) {
    const temp = orderList[idx - 1];
    orderList[idx - 1] = orderList[idx];
    orderList[idx] = temp;
  } else if (direction === 'down' && idx < orderList.length - 1) {
    const temp = orderList[idx + 1];
    orderList[idx + 1] = orderList[idx];
    orderList[idx] = temp;
  }

  saveFieldRouteCustomOrder(sector, orderList, storage);
  return orderList;
}

/**
 * Calculates field collection routes, prioritizing accounts with outstanding dues,
 * grouping by area/mohalla, and evaluating real-time progress.
 *
 * @param {object} state - App state with customers, bills, etc.
 * @param {object} [options]
 * @param {string} [options.sector='All'] - Sector filter ('All' or specific area/mohalla)
 * @param {string} [options.area='All'] - Optional direct area filter
 * @param {string} [options.mohalla] - Optional direct mohalla filter
 * @param {string} [options.sortBy='priority'] - 'priority' | 'due-high' | 'area' | 'name' | 'offline-first' | 'sequenced' (Plan 1: mohalla groups, Waada-broken first — see route-sequencing.js)
 * @param {string} [options.query=''] - Text search query
 * @param {string} [options.filterTab='all'] - 'all' | 'pending' | 'collected'
 * @param {string} [options.dateStr] - Target date string
 * @param {Storage|object} [options.storage] - Storage engine
 * @param {boolean} [options.includeZeroBalance=false] - Whether to include settled accounts
 * @returns {object} Comprehensive route data
 */
export function calculateFieldCollectionRoutes(state, options = {}) {
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const selectedSector = options.sector || 'All';
  const selectedArea = options.area || 'All';
  const selectedMohalla = options.mohalla || '';
  const sortBy = options.sortBy || 'priority';
  const filterQuery = (options.query || '').trim().toLowerCase();
  const filterTab = options.filterTab || 'all'; // 'all', 'pending', 'collected'
  const dateStr = options.dateStr || getTodayDateString();
  const storage = options.storage;
  const progress = getFieldRouteProgress(storage, dateStr);
  const collectedSet = new Set(progress.collectedIds || []);
  const notesMap = getFieldRouteNotes(storage, dateStr);
  const outcomesMap = getFieldRouteOutcomes(storage, dateStr);
  const customOrder = getFieldRouteCustomOrder(selectedSector, storage);
  const customOrderMap = new Map();
  if (Array.isArray(customOrder)) {
    customOrder.forEach((id, idx) => customOrderMap.set(id, idx));
  }

  const allSectors = new Set();
  const allAreas = new Set();
  const candidateStops = [];

  const seenCustomers = new Set();
  for (const c of customers) {
    if (!c || typeof c !== 'object' || truthyQc(c.archived)) continue;
    const custId = cleanIdQc(c.id);
    if (custId && seenCustomers.has(custId)) continue;
    if (custId) seenCustomers.add(custId);

    let totalDue = 0;
    let overdueBillsCount = 0;
    let unpaidMonthsCount = 0;
    let earliestUnpaidMonth = null;

    if (Array.isArray(c.bills)) {
      for (const b of c.bills) {
        const amt = strictNumQc(b?.dueAmount) || 0;
        if (amt > 0 && textQc(b?.status).trim().toLowerCase() !== 'paid') {
          totalDue += amt;
          overdueBillsCount++;
          unpaidMonthsCount++;
          if (!earliestUnpaidMonth || (b.month && b.month < earliestUnpaidMonth)) {
            earliestUnpaidMonth = b.month;
          }
        }
      }
    } else if (c.balance != null || c.totalDue != null) {
      totalDue = Math.max(0, strictNumQc(c.balance) ?? strictNumQc(c.totalDue) ?? 0);
      if (totalDue > 0) overdueBillsCount = 1;
    }

    const areaName = textQc(c.area).trim() || 'Unassigned';
    const mohallaName = textQc(c.mohalla).trim();
    const sector = (textQc(c.area).trim() ? (mohallaName ? `${textQc(c.area).trim()} - ${mohallaName}` : textQc(c.area).trim()) : (mohallaName || 'Unassigned')).trim();

    if (sector) allSectors.add(sector);
    if (areaName) allAreas.add(areaName);

    if (!options.includeZeroBalance && totalDue <= 0) {
      continue;
    }

    const isCollected = custId ? collectedSet.has(custId) : collectedSet.has(c.id);
    const outcomeData = outcomesMap[custId] || outcomesMap[c.id];
    const outcome = outcomeData ? outcomeQc(outcomeData.outcome) : (isCollected ? 'paid' : 'pending');
    const promiseDate = outcomeData?.promiseDate || null;
    const promiseAmount = outcomeData?.promiseAmount != null ? outcomeData.promiseAmount : null;
    const visitNote = textQc(outcomeData?.note) || notesMap[custId] || notesMap[c.id] || '';
    const visitTimestamp = outcomeData?.timestamp || null;

    const isOffline = textQc(c.status).trim().toLowerCase() === 'offline';
    const isSuspended = textQc(c.status).trim().toLowerCase() === 'suspended';

    let urgencyScore = totalDue;
    if (isOffline) urgencyScore += 2500;
    if (isSuspended) urgencyScore += 1500;
    if (overdueBillsCount > 1) urgencyScore += overdueBillsCount * 500;

    const rawPhone = foldDigitsQc(textQc(c.phone)).trim();
    const cleanPhone = rawPhone.replace(/[^\d+]/g, '');
    // SISP-118: WhatsApp drafts prefer the customer's dedicated WhatsApp
    // number when it carries a plausible number of digits; otherwise the
    // primary phone drives the link exactly as before. (This module is
    // import-free by design, so the preference is applied at the source
    // instead of through core's whatsappPhoneFor seam.)
    const waCandidate = foldDigitsQc(textQc(c.whatsappPhone)).trim().replace(/[^\d+]/g, '');
    let whatsappPhone = waCandidate.replace(/\D/g, '').length >= 10 ? waCandidate : cleanPhone;
    if (whatsappPhone.startsWith('03')) {
      whatsappPhone = '92' + whatsappPhone.slice(1);
    } else if (whatsappPhone.startsWith('3') && whatsappPhone.length === 10) {
      whatsappPhone = '92' + whatsappPhone;
    }

    // Compose polite bilingual payment reminder draft for field technician WhatsApp dispatch
    const reminderLines = [
      `*SHAHDARA ISP - FIELD COLLECTION REMINDER*`,
      `Assalam-o-Alaikum ${flatQc(c.name) || 'Valued Subscriber'},`,
      `Account: #${c.customerNumber || c.id}`,
      `Area: ${areaName}${mohallaName ? ` (${mohallaName})` : ''}`,
      `Outstanding Due: *PKR ${Number(totalDue).toLocaleString()}*`,
      earliestUnpaidMonth ? `Billing Month(s): from ${earliestUnpaidMonth}` : '',
      `Our field representative is in your area today for bill collection.`,
      `Please pay in cash to the collector or via JazzCash/Easypaisa to avoid interruption.`,
      `Thank you!\nShahdara ISP & Fiber Network`
    ].filter(Boolean);

    const whatsappReminderText = reminderLines.join('\n');
    const whatsappReminderUrl = whatsappPhone
      ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(whatsappReminderText)}`
      : null;
    const whatsappUrl = whatsappPhone ? `https://wa.me/${whatsappPhone}` : null;
    const phoneUrl = cleanPhone ? `tel:${cleanPhone}` : null;
    // SISP-118: a recorded alternate number gets its own Call target.
    const cleanAlternatePhone = foldDigitsQc(textQc(c.alternatePhone)).replace(/[^\d+]/g, '');
    const alternatePhoneUrl = cleanAlternatePhone ? `tel:${cleanAlternatePhone}` : null;

    const encodedAddr = encodeURIComponent(`${textQc(c.address)} ${sector} Shahdara Islamabad`.trim());
    const mapsQueryUrl = `https://www.google.com/maps/search/?api=1&query=${encodedAddr}`;

    candidateStops.push({
      id: custId || c.id,
      customerNumber: c.customerNumber || null,
      name: textQc(c.name) || 'Unnamed Subscriber',
      username: textQc(c.username) || textQc(c.id),
      phone: rawPhone,
      cleanPhone,
      whatsappPhone,
      whatsappUrl,
      whatsappReminderUrl,
      whatsappReminderText,
      phoneUrl,
      alternatePhoneUrl,
      mapsQueryUrl,
      address: textQc(c.address) || 'Address on file',
      area: areaName,
      mohalla: mohallaName,
      sector,
      plan: textQc(c.plan) || textQc(c.package) || 'Standard',
      status: textQc(c.status) || 'active',
      isOffline,
      isSuspended,
      totalDue,
      overdueBillsCount,
      unpaidMonthsCount,
      earliestUnpaidMonth,
      isCollected,
      outcome,
      promiseDate,
      promiseAmount,
      visitNote,
      visitTimestamp,
      fieldNote: visitNote || notesMap[custId] || notesMap[c.id] || '',
      urgencyScore
    });
  }

  let filteredStops = candidateStops.filter(stop => {
    if (selectedSector !== 'All' && stop.sector !== selectedSector && stop.area !== selectedSector) {
      return false;
    }
    if (selectedArea !== 'All' && stop.area !== selectedArea) {
      return false;
    }
    if (selectedMohalla && stop.mohalla !== selectedMohalla) {
      return false;
    }
    if (filterTab === 'pending' && (stop.isCollected || stop.outcome === 'paid' || stop.outcome === 'partial')) {
      return false;
    }
    if (filterTab === 'collected' && !stop.isCollected && stop.outcome !== 'paid' && stop.outcome !== 'partial') {
      return false;
    }
    if (filterTab === 'paid' && stop.outcome !== 'paid') {
      return false;
    }
    if (filterTab === 'partial' && stop.outcome !== 'partial') {
      return false;
    }
    if (filterTab === 'promised' && stop.outcome !== 'promised') {
      return false;
    }
    if (filterTab === 'not_home' && stop.outcome !== 'not_home') {
      return false;
    }
    if (filterTab === 'refused' && stop.outcome !== 'refused') {
      return false;
    }
    if (filterQuery) {
      const matchName = stop.name.toLowerCase().includes(filterQuery);
      const matchUser = stop.username.toLowerCase().includes(filterQuery);
      const matchPhone = stop.phone.toLowerCase().includes(filterQuery);
      const matchAddr = stop.address.toLowerCase().includes(filterQuery);
      const matchSector = stop.sector.toLowerCase().includes(filterQuery);
      const matchArea = stop.area.toLowerCase().includes(filterQuery);
      const matchMohalla = stop.mohalla.toLowerCase().includes(filterQuery);
      const matchId = String(stop.customerNumber || '').includes(filterQuery) || String(stop.id || '').toLowerCase().includes(filterQuery);
      if (!matchName && !matchUser && !matchPhone && !matchAddr && !matchSector && !matchArea && !matchMohalla && !matchId) {
        return false;
      }
    }
    return true;
  });

  // Plan 1: sequenced order is computed by the pure route-sequencing
  // module (mohalla groups, Waada-broken first), not by this switch —
  // it replaces, never edits, the stops the builder just computed.
  // Mohalla Numbering: group ties break by the numbered mohalla order.
  if (sortBy === 'sequenced') {
    filteredStops = sequenceRouteStops(filteredStops, { todayStr: dateStr, compareAreas: compareMohallaAreas }).stops;
  } else filteredStops.sort((a, b) => {
    if (sortBy === 'manual' || (sortBy === 'custom' && customOrderMap.size > 0)) {
      const idxA = customOrderMap.has(a.id) ? customOrderMap.get(a.id) : 999999;
      const idxB = customOrderMap.has(b.id) ? customOrderMap.get(b.id) : 999999;
      if (idxA !== idxB) return idxA - idxB;
      return b.urgencyScore - a.urgencyScore;
    }
    if (sortBy === 'priority') {
      if (a.isCollected !== b.isCollected) {
        return a.isCollected ? 1 : -1;
      }
      return b.urgencyScore - a.urgencyScore;
    }
    if (sortBy === 'due-high') {
      if (a.isCollected !== b.isCollected) {
        return a.isCollected ? 1 : -1;
      }
      return b.totalDue - a.totalDue;
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'area' || sortBy === 'sector') {
      const cmp = a.sector.localeCompare(b.sector);
      return cmp !== 0 ? cmp : b.totalDue - a.totalDue;
    }
    if (sortBy === 'offline-first') {
      if (a.isOffline !== b.isOffline) {
        return a.isOffline ? -1 : 1;
      }
      return b.totalDue - a.totalDue;
    }
    return 0;
  });

  filteredStops = filteredStops.map((stop, index, arr) => ({
    ...stop,
    stopNumber: index + 1,
    canMoveUp: index > 0,
    canMoveDown: index < arr.length - 1
  }));

  const totalStops = filteredStops.length;
  let totalDue = 0;
  let collectedStops = 0;
  let collectedAmount = 0;
  // QC-8: stop-based progress — visited means any non-pending
  // outcome was recorded for the stop today; marked means visited
  // without money (a marked stop counts as visited, never pending).
  let visitedStops = 0;
  let markedStops = 0;

  for (const s of filteredStops) {
    totalDue += s.totalDue;
    if (s.isCollected || s.outcome === 'paid' || s.outcome === 'partial') {
      collectedStops++;
      collectedAmount += s.totalDue;
    }
    if (s.isCollected || (s.outcome && s.outcome !== 'pending')) {
      visitedStops++;
      if (!(s.isCollected || s.outcome === 'paid' || s.outcome === 'partial')) {
        markedStops++;
      }
    }
  }

  const pendingStops = totalStops - collectedStops;
  const pendingAmount = totalDue - collectedAmount;
  const completionRate = totalStops > 0 ? Math.round((collectedStops / totalStops) * 100) : 0;
  // QC-8: stop-visit figures, alongside the money-based ones above.
  const pendingVisitStops = totalStops - visitedStops;
  const visitedRate = totalStops > 0 ? Math.round((visitedStops / totalStops) * 100) : 0;

  const roundStatus = completionRate === 100 && totalStops > 0
    ? 'COMPLETED'
    : collectedStops > 0
    ? 'IN_PROGRESS'
    : 'NOT_STARTED';

  // Calculate outcome breakdowns across sector stops
  const outcomesCount = {
    all: 0,
    pending: 0,
    paid: 0,
    partial: 0,
    promised: 0,
    not_home: 0,
    refused: 0
  };

  for (const s of candidateStops) {
    if (selectedSector !== 'All' && s.sector !== selectedSector && s.area !== selectedSector) {
      continue;
    }
    outcomesCount.all++;
    if (s.outcome === 'paid') outcomesCount.paid++;
    else if (s.outcome === 'partial') outcomesCount.partial++;
    else if (s.outcome === 'promised') outcomesCount.promised++;
    else if (s.outcome === 'not_home') outcomesCount.not_home++;
    else if (s.outcome === 'refused') outcomesCount.refused++;
    else outcomesCount.pending++;
  }

  // Area & Sector breakdowns for filtering & analytics
  const sectorMap = new Map();
  const areaMap = new Map();

  for (const s of candidateStops) {
    // Sector map
    if (!sectorMap.has(s.sector)) {
      sectorMap.set(s.sector, { sector: s.sector, totalStops: 0, totalDue: 0, collectedStops: 0, collectedAmount: 0, visitedStops: 0, markedStops: 0 });
    }
    const sec = sectorMap.get(s.sector);
    sec.totalStops++;
    sec.totalDue += s.totalDue;
    if (s.isCollected) {
      sec.collectedStops++;
      sec.collectedAmount += s.totalDue;
    }
    // QC-8: stop-visit counts per sector (same visited rule as the
    // overall figures above).
    if (s.isCollected || (s.outcome && s.outcome !== 'pending')) {
      sec.visitedStops++;
      if (!(s.isCollected || s.outcome === 'paid' || s.outcome === 'partial')) sec.markedStops++;
    }

    // Area map
    if (!areaMap.has(s.area)) {
      areaMap.set(s.area, { area: s.area, totalStops: 0, totalDue: 0, collectedStops: 0, collectedAmount: 0, visitedStops: 0, markedStops: 0 });
    }
    const ar = areaMap.get(s.area);
    ar.totalStops++;
    ar.totalDue += s.totalDue;
    if (s.isCollected) {
      ar.collectedStops++;
      ar.collectedAmount += s.totalDue;
    }
    // QC-8: stop-visit counts per area (same visited rule).
    if (s.isCollected || (s.outcome && s.outcome !== 'pending')) {
      ar.visitedStops++;
      if (!(s.isCollected || s.outcome === 'paid' || s.outcome === 'partial')) ar.markedStops++;
    }
  }

  const sectors = Array.from(sectorMap.values()).sort((a, b) => b.totalDue - a.totalDue);
  const areas = Array.from(areaMap.values()).sort((a, b) => b.totalDue - a.totalDue);

  return {
    date: dateStr,
    selectedSector,
    selectedArea,
    sortBy,
    filterQuery,
    filterTab,
    outcomesCount,

    totalStops,
    totalDue,
    collectedStops,
    collectedAmount,
    pendingStops,
    pendingAmount,
    completionRate,
    // QC-8: stop-based route progress (visited / marked / pending
    // stops + visited rate) — the money figures above are untouched.
    visitedStops,
    markedStops,
    pendingVisitStops,
    visitedRate,
    roundStatus,
    stops: filteredStops,
    allSectors: ['All', ...Array.from(allSectors).sort()],
    allAreas: ['All', ...Array.from(allAreas).sort()],
    sectors,
    areas
  };
}

/**
 * QC-8: the stop-based progress line for the route sheet —
 * "Visited X of Y stops · Z collected · W marked · V pending".
 * Pure; reads the QC-8 fields calculateFieldCollectionRoutes
 * returns, so the line always agrees with the route figures.
 * @param {object} routeData calculateFieldCollectionRoutes output
 * @returns {string}
 */
export function routeVisitProgressText(routeData) {
  const total = Math.max(0, Number(routeData?.totalStops || 0));
  const visited = Math.max(0, Number(routeData?.visitedStops || 0));
  const collected = Math.max(0, Number(routeData?.collectedStops || 0));
  const marked = Math.max(0, Number(routeData?.markedStops || 0));
  const pending = Math.max(0, total - visited);
  return `Visited ${visited} of ${total} stops · ${collected} collected · ${marked} marked · ${pending} pending`;
}

/**
 * Plan 3 (Plan 1-100): builds the day-target view for one route
 * calculation. The stored operator target for the route date is
 * read (or none, when unset) and the route figures are carried
 * verbatim into buildDayTargetProgress, so the day view matches
 * the route list on the same fixture. The route sheet's updateUi
 * calls this on every recalculation, so progress updates as
 * payments are recorded — the view is never a stale snapshot.
 * Cash receipts are not available inside the route sheet, so the
 * progress basis here is the route collected figure; callers with
 * handover receipts can pass them to buildDayTargetProgress
 * directly as `cashCollected`.
 * @param {object} routeData calculateFieldCollectionRoutes output
 * @param {Storage|object} [storage]
 */
export function buildRouteDayTarget(routeData, storage) {
  const date = routeData?.date || getTodayDateString();
  const stored = getDayTarget(storage, date);
  return buildDayTargetProgress({
    routeData,
    targetAmount: stored.amount,
    date,
  });
}

/**
 * Generates formatted text manifest for clipboard copy and WhatsApp dispatch to field technician.
 * @param {object} routeData
 * @param {object} [options]
 * @returns {string} Plain text manifest
 */
export function generateFieldRouteManifestText(routeData, options = {}) {
  const date = routeData?.date || getTodayDateString();
  const sector = routeData?.selectedSector || 'All';
  const totalDue = Number(routeData?.totalDue || 0);
  const collectedAmount = Number(routeData?.collectedAmount || 0);
  const pendingAmount = Number(routeData?.pendingAmount || 0);
  const totalStops = Number(routeData?.totalStops || 0);
  const collectedStops = Number(routeData?.collectedStops || 0);
  const pendingStops = Number(routeData?.pendingStops || 0);
  const completionRate = Number(routeData?.completionRate || 0);

  const lines = [
    `*SHAHDARA FIBER NET - FIELD COLLECTION DISPATCH*`,
    `📅 Date: ${date} | 📍 Sector: ${sector}`,
    `🎯 Target Dues: ${formatPKR(totalDue)} (${totalStops} stops)`,
    `✅ Recovered: ${formatPKR(collectedAmount)} (${collectedStops}/${totalStops} stops - ${completionRate}%)`,
    `⏳ Pending: ${formatPKR(pendingAmount)} (${pendingStops} stops remaining)`,
    `----------------------------------------`
  ];

  if (!routeData?.stops || routeData.stops.length === 0) {
    lines.push(`No pending collection stops for this route.`);
  } else {
    routeData.stops.forEach((stop) => {
      let statusIcon = '⚪ [PENDING]';
      if (stop.outcome === 'paid') statusIcon = '✅ [PAID]';
      else if (stop.outcome === 'partial') statusIcon = '½ [PARTIAL]';
      else if (stop.outcome === 'promised') statusIcon = `🤝 [PROMISED${stop.promiseDate ? ` ${stop.promiseDate}` : ''}]`;
      else if (stop.outcome === 'not_home') statusIcon = '🚪 [NOT HOME]';
      else if (stop.outcome === 'refused') statusIcon = '✕ [REFUSED]';
      else if (stop.isCollected) statusIcon = '✅ [COLLECTED]';
      else if (stop.isOffline) statusIcon = '🔴 [OFFLINE]';

      lines.push(`${stop.stopNumber}. ${statusIcon} ${flatQc(stop.name)} (@${flatQc(stop.username)})`);
      lines.push(`   💰 Due: ${formatPKR(strictNumQc(stop.totalDue) || 0)} | 📞 ${flatQc(stop.phone) || 'No phone'}`);
      if (stop.visitNote) {
        lines.push(`   📝 Visit Note: ${flatQc(stop.visitNote)}`);
      }
      lines.push(`   🏠 ${flatQc(stop.address)} [${flatQc(stop.sector)}]`);
    });
  }

  lines.push(`----------------------------------------`);
  lines.push(`Dispatch Generated by Shahdara Mobile Dispatcher`);
  return lines.join('\n');
}

/**
 * Generates an 80mm POS or A4 printable collection checklist slip HTML.
 * @param {object} routeData
 * @returns {string} HTML string
 */
export function generateFieldRouteSlipHtml(routeData) {
  const date = routeData?.date || getTodayDateString();
  const sector = routeData?.selectedSector || 'All';
  const totalDue = Number(routeData?.totalDue || 0);
  const collectedAmount = Number(routeData?.collectedAmount || 0);
  const pendingAmount = Number(routeData?.pendingAmount || 0);
  const totalStops = Number(routeData?.totalStops || 0);
  const stops = routeData?.stops || [];

  const rows = stops.map(s => `
    <tr style="border-bottom: 1px solid #cbd5e1;">
      <td style="padding: 6px 4px; text-align: center; font-size: 11px;">[ ] #${escapeHtml(s.stopNumber)}</td>
      <td style="padding: 6px 4px;">
        <strong style="font-size: 12px;">${escapeHtml(s.name)}</strong>
        <div style="font-size: 10px; color: #64748b;">${escapeHtml(s.address)} · ${escapeHtml(s.phone || 'No phone')}</div>
      </td>
      <td style="padding: 6px 4px; text-align: right; font-weight: bold; font-size: 12px;">
        ${formatPKR(Number(s.totalDue))}
      </td>
    </tr>
  `).join('');

  return `
    <div class="field-route-print-slip" style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 16px; color: #0f172a;">
      <div style="text-align: center; border-bottom: 2px dashed #94a3b8; padding-bottom: 8px; margin-bottom: 12px;">
        <h2 style="margin: 0; font-size: 16px; font-weight: 800;">SHAHDARA FIBER NET</h2>
        <div style="font-size: 12px; font-weight: 600; color: #475569;">Door-to-Door Field Collection Manifest</div>
        <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Date: ${escapeHtml(date)} | Area: ${escapeHtml(sector)}</div>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 12px; background: #f1f5f9; padding: 8px; border-radius: 6px;">
        <div><strong>Stops:</strong> ${totalStops}</div>
        <div><strong>Target:</strong> ${formatPKR(totalDue)}</div>
        <div><strong>Pending:</strong> ${formatPKR(pendingAmount)}</div>
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
        <thead>
          <tr style="border-bottom: 2px solid #0f172a; text-align: left;">
            <th style="padding: 4px; width: 45px; text-align: center;">Done</th>
            <th style="padding: 4px;">Customer &amp; Address</th>
            <th style="padding: 4px; text-align: right;">Due</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="3" style="text-align: center; padding: 12px;">No stops recorded</td></tr>'}
        </tbody>
      </table>
      <div style="border-top: 2px dashed #94a3b8; margin-top: 16px; padding-top: 8px; font-size: 10px; text-align: center; color: #64748b;">
        Collected by: _______________________ · Signature: _______________________
      </div>
    </div>
  `;
}

/**
 * Escapes HTML characters.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sets up and manages the Technician Field Collection Route Sheet modal dialog.
 *
 * @param {object} options
 * @param {object} [options.state]
 * @param {function} [options.getState]
 * @param {function} [options.onNavigateCustomer]
 * @param {function} [options.onCollectPayment]
 * @param {function} [options.onQuickProfile]
 * @param {function} [options.onToast]
 * @param {object} [options.clipboard]
 * @param {Storage|object} [options.storage]
 * @returns {object} Controller API
 */
export function setupFieldRouteSheet({
  state,
  getState,
  onNavigateCustomer,
  onCollectPayment,
  onQuickProfile,
  onToast,
  clipboard,
  storage,
  // Plan S: optional hooks, so the route sheet stays import-free.
  // onRouteData(routeData) runs after every recalculation; the app
  // uses it to render the shared day-flow strip from the same figures.
  // onOpenHandover() replaces the old close-then-open handover jump,
  // so the collector's route view is not closed (and its place lost)
  // on the way to cash handover. Without it, the old behaviour stays.
  onRouteData,
  onOpenHandover
} = {}) {
  if (typeof document === 'undefined') {
    return {
      open: () => {},
      close: () => {},
      recalculate: () => ({ totalStops: 0 }),
      getRouteData: () => ({ stops: [] })
    };
  }

  const modal = document.getElementById('fieldRouteModal');
  const closeBtn = document.getElementById('fieldRouteCloseBtn');
  const sectorFilter = document.getElementById('routeSectorFilter');
  const sortFilter = document.getElementById('routeSortFilter');
  const searchInput = document.getElementById('routeSearchInput');
  const stopsList = document.getElementById('fieldRouteStopsList');
  const emptyState = document.getElementById('routeEmptyState');
  const targetVal = document.getElementById('routeMetricTarget');
  const collectedVal = document.getElementById('routeMetricCollected');
  const pendingVal = document.getElementById('routeMetricPending');
  const stopsVal = document.getElementById('routeMetricStops');
  const progressText = document.getElementById('routeProgressText');
  const progressBarFill = document.getElementById('routeProgressBarFill');
  const resetBtn = document.getElementById('resetRouteProgressBtn');
  const copyBtn = document.getElementById('copyRouteManifestBtn');
  const shareWhatsappBtn = document.getElementById('shareRouteWhatsappBtn');
  const printSlipBtn = document.getElementById('printRouteSlipBtn');
  const routeFooterMenuBtn = document.getElementById('routeFooterMenuBtn');
  const routeFooterMenu = document.getElementById('routeFooterMenu');
  const routeViewStopsPanel = document.getElementById('routeViewStops');
  const routeViewSummaryPanel = document.getElementById('routeViewSummary');

  const openBtns = document.querySelectorAll('[data-open-field-route]');

  let currentState = state || (typeof getState === 'function' ? getState() : null);
  let lastRouteData = null;
  let currentFilterTab = 'all'; // 'all', 'pending', 'collected'
  let currentRouteView = 'stops'; // 'stops' | 'summary' — which half of the sheet is visible

  // Route sheet view toggle (Stops | Summary & Target): one sync, modal-scoped.
  // Default Stops. Hidden panels still update (updateUi writes by id) — the
  // toggle only changes visibility, never the data flow.
  function syncRouteView() {
    const view = currentRouteView === 'summary' ? 'summary' : 'stops';
    if (routeViewStopsPanel) routeViewStopsPanel.hidden = view !== 'stops';
    if (routeViewSummaryPanel) routeViewSummaryPanel.hidden = view !== 'summary';
    if (modal && typeof modal.querySelectorAll === 'function') {
      modal.querySelectorAll('[data-route-view]').forEach((tabBtn) => {
        const isSelected = tabBtn.getAttribute('data-route-view') === view;
        tabBtn.classList.toggle('is-active', isSelected);
        tabBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      });
    }
  }

  // Field Route ⋯ menu (D1): Print / Copy / Reset live in the menu with
  // their ids intact (the id-bound wiring below still binds at load).
  // The menu closes on Escape / tap-outside / item tap and returns
  // focus to the ⋯ button; it is hidden whenever the modal opens.
  function setRouteFooterMenu(open) {
    if (routeFooterMenu) routeFooterMenu.hidden = !open;
    if (routeFooterMenuBtn) routeFooterMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function closeRouteFooterMenu(returnFocus) {
    const wasOpen = routeFooterMenu && !routeFooterMenu.hidden;
    setRouteFooterMenu(false);
    if (wasOpen && returnFocus && routeFooterMenuBtn && typeof routeFooterMenuBtn.focus === 'function') {
      routeFooterMenuBtn.focus();
    }
  }
  // Document-level Escape + tap-outside: bound once per module load
  // (setupFieldRouteSheet can run more than once). The mock document
  // in the route unit tests has no addEventListener — guard it.
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !routeFooterMenuOutsideBound) {
    routeFooterMenuOutsideBound = true;
    document.addEventListener('click', (e) => {
      if (!routeFooterMenu || routeFooterMenu.hidden) return;
      const target = e.target;
      if (target && typeof target.closest === 'function') {
        if (target.closest('#routeFooterMenu') || target.closest('#routeFooterMenuBtn')) return;
      }
      setRouteFooterMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && routeFooterMenu && !routeFooterMenu.hidden) {
        closeRouteFooterMenu(true);
      }
    });
  }

  function getCurrentState() {
    if (typeof getState === 'function') {
      const s = getState();
      if (s) currentState = s;
    }
    return currentState || {};
  }

  function triggerHaptic(type = 'light') {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (type === 'light') navigator.vibrate(10);
      else if (type === 'medium') navigator.vibrate(25);
      else if (type === 'selection') navigator.vibrate(15);
    }
  }

  // QC-8: the multi-day visit history — the append-only log,
  // viewable by day. Independent of today's route figures: a past
  // day renders from the log even when the route list is empty.
  // The date select keeps its selection across recalculations when
  // the day still has entries; otherwise it shows the newest day.
  // Names resolve against the live state first, so a mark shows
  // the customer's current name; the stored name (or id) is the
  // fallback for a customer no longer in the list.
  function renderRouteVisitHistory() {
    const historyDateEl = document.getElementById('routeHistoryDateFilter');
    const historyListEl = document.getElementById('routeHistoryList');
    if (!historyDateEl || !historyListEl) return;
    const log = loadVisitLog(storage);
    const dates = visitLogDates(log);
    const previous = historyDateEl.value;
    const selected = dates.includes(previous) ? previous : (dates[0] || getTodayDateString());
    historyDateEl.innerHTML = visitHistoryDateOptionsHtml(dates, selected);
    historyDateEl.value = selected;
    const state = getCurrentState();
    const customers = Array.isArray(state?.customers) ? state.customers : [];
    historyListEl.innerHTML = visitHistoryDayHtml(visitLogEntriesForDate(log, selected), selected, (row) => {
      const live = customers.find((c) => c.id === row.customerId);
      return live?.name || row.customerName || row.customerId;
    });
  }

  function updateUi() {
    const s = getCurrentState();
    const sector = sectorFilter ? sectorFilter.value : 'All';
    const sortBy = sortFilter ? sortFilter.value : 'priority';
    const query = searchInput ? searchInput.value : '';

    const routeData = calculateFieldCollectionRoutes(s, {
      sector,
      sortBy,
      query,
      filterTab: currentFilterTab,
      storage
    });
    lastRouteData = routeData;

    // Plan 365: the preferred collection day notes, read once per
    // recalculation — so Saad sees beside each customer the day that
    // customer prefers to be visited. A customer without one shows
    // nothing extra.
    const pcdNotes = loadPreferredCollectionDayList(storage);
    // Plan 367: the gate and access instructions, read once per
    // recalculation — so Saad sees beside each customer how to reach
    // them at the door. A customer without one shows nothing extra.
    const gaiNotes = loadGateAccessInstructionList(storage);
    // Plan 373: the temporarily-away flags, read once per
    // recalculation — so Saad sees beside each customer that they are
    // away until a date, and no visit reminder goes out while they are
    // away. A customer without one shows nothing extra.
    const tawFlags = loadTemporarilyAwayFlagList(storage);
    const todayStr = getTodayDateString();
    // Plan S: hand the freshly calculated route figures to the app so
    // the day-flow strip (promised + handover expected) renders from
    // exactly these numbers, never from a second calculation.
    if (typeof onRouteData === 'function') {
      onRouteData(routeData);
    }

    // Populate sector dropdown if not already populated
    if (sectorFilter && sectorFilter.options && sectorFilter.options.length <= 1 && routeData.allSectors.length > 1) {
      const prevVal = sectorFilter.value;
      sectorFilter.innerHTML = '';
      routeData.allSectors.forEach(sec => {
        const opt = createSafeElement('option');
        opt.value = sec;
        opt.textContent = sec === 'All' ? 'All Sectors' : sec;
        if (sec === prevVal) opt.selected = true;
        sectorFilter.appendChild(opt);
      });
    }

    if (targetVal) targetVal.textContent = formatPKR(routeData.totalDue);
    if (collectedVal) collectedVal.textContent = formatPKR(routeData.collectedAmount);
    if (pendingVal) pendingVal.textContent = formatPKR(routeData.pendingAmount);
    if (stopsVal) stopsVal.textContent = `${routeData.pendingStops} / ${routeData.totalStops}`;
    // Stops tab count = the stops currently listed (after sector / sort /
    // search / status filtering), so the label always matches the list.
    const routeViewStopsCountEl = document.getElementById('routeViewStopsCount');
    if (routeViewStopsCountEl) routeViewStopsCountEl.textContent = String(routeData.stops.length);

    if (progressText) {
      progressText.textContent = `${routeData.completionRate}% Route Completed (${routeData.collectedStops}/${routeData.totalStops} stops)`;
    }
    if (progressBarFill) {
      progressBarFill.style.width = `${routeData.completionRate}%`;
    }

    // QC-8: stop-based progress line — visited stops (collected +
    // marked) beside the money-based completion above — and the
    // multi-day visit history below the stops list.
    const visitTextEl = document.getElementById('routeVisitText');
    if (visitTextEl) visitTextEl.textContent = routeVisitProgressText(routeData);
    renderRouteVisitHistory();

    // Plan 3 (Plan 1-100): day-target view, rebuilt from the same
    // routeData on every recalculation, so target, collected,
    // remaining and visit counts always match the route list and
    // update as payments are recorded. Elements are optional (the
    // panel is guarded the same way as the other metrics), so an
    // older modal without the panel keeps working unchanged.
    const dayTarget = buildRouteDayTarget(routeData, storage);
    const dayTargetAmountEl = document.getElementById('dayTargetAmount');
    const dayTargetCollectedEl = document.getElementById('dayTargetCollected');
    const dayTargetRemainingEl = document.getElementById('dayTargetRemaining');
    const dayTargetVisitsEl = document.getElementById('dayTargetVisits');
    const dayTargetTextEl = document.getElementById('dayTargetText');
    const dayTargetBarFillEl = document.getElementById('dayTargetBarFill');
    if (dayTargetAmountEl) dayTargetAmountEl.textContent = formatPKR(dayTarget.targetAmount);
    if (dayTargetCollectedEl) dayTargetCollectedEl.textContent = formatPKR(dayTarget.collectedAmount);
    if (dayTargetRemainingEl) dayTargetRemainingEl.textContent = formatPKR(dayTarget.remainingToTarget);
    if (dayTargetVisitsEl) dayTargetVisitsEl.textContent = `${dayTarget.visitsDone}/${dayTarget.visitsPlanned} done, ${dayTarget.visitsRemaining} remaining`;
    if (dayTargetTextEl) dayTargetTextEl.textContent = dayTarget.targetSet
      ? `Day target set · ${dayTarget.statusLabel}`
      : `No day target set — route total dues shown · ${dayTarget.statusLabel}`;
    if (dayTargetBarFillEl) dayTargetBarFillEl.style.width = `${dayTarget.amountProgressPct}%`;

    if (stopsList) {
      stopsList.innerHTML = '';
      if (!routeData.stops || routeData.stops.length === 0) {
        if (emptyState) emptyState.hidden = false;
      } else {
        if (emptyState) emptyState.hidden = true;
        routeData.stops.forEach(stop => {
          const card = createSafeElement('div');
          const isStopCollected = stop.isCollected || stop.outcome === 'paid' || stop.outcome === 'partial';
          card.className = `route-card${isStopCollected ? ' is-collected' : ''}`;
          card.setAttribute('data-customer-id', stop.id);

          const statusBadge = stop.isOffline
            ? '<span class="role-badge role-warn">Offline</span>'
            : stop.isSuspended
            ? '<span class="role-badge role-danger">Suspended</span>'
            : '<span class="role-badge role-primary">Active</span>';

          const outcome = stop.outcome || (isStopCollected ? 'paid' : 'pending');
          const outcomeBadge = outcome === 'paid'
            ? '<span class="role-badge route-outcome-paid">✓ Paid</span>'
            : outcome === 'partial'
            ? '<span class="role-badge route-outcome-partial">½ Partial</span>'
            : outcome === 'promised'
            ? '<span class="role-badge route-outcome-warn">🤝 Promised</span>'
            : outcome === 'not_home'
            ? '<span class="role-badge route-outcome-muted">🚪 Not Home</span>'
            : outcome === 'refused'
            ? '<span class="role-badge route-outcome-refused">✕ Refused</span>'
            : outcome === 'dispute'
            ? '<span class="role-badge route-outcome-warn">⚠️ Dispute</span>'
            : outcome === 'no_answer'
            ? '<span class="role-badge route-outcome-muted">🔕 No answer</span>'
            : outcome === 'call_later'
            ? '<span class="role-badge route-outcome-muted">📞 Call later</span>'
            : '';

          // Plan 373: a customer flagged away gets no visit reminder
          // while the flag is active — Saad skips the empty house.
          const awayFlag = temporarilyAwayFlagForCustomer(tawFlags, stop.id);
          const awayInfo = temporarilyAwayLineHtml(awayFlag, todayStr);
          const awayActive = isTemporarilyAwayFlagActive(awayFlag, todayStr);

          const whatsappAction = awayActive
            ? ''
            : stop.whatsappReminderUrl || stop.whatsappUrl
            ? `<a href="${escapeHtml(stop.whatsappReminderUrl || stop.whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="action-btn-sm" aria-label="WhatsApp reminder for ${escapeHtml(stop.name)}">💬 WhatsApp</a>`
            : `<button type="button" class="action-btn-sm" data-copy-reminder="${escapeHtml(stop.id)}" aria-label="Copy reminder text for ${escapeHtml(stop.name)}">📋 Reminder</button>`;

          const promiseDetails = (outcome === 'promised' && stop.promiseDate)
            ? `<div class="route-stop-promise-info">
                 📅 Promised Date: ${escapeHtml(stop.promiseDate)}${stop.promiseAmount ? ` · ${formatPKR(Number(stop.promiseAmount))}` : ''}
               </div>`
            : '';

          const visitNoteInfo = (stop.visitNote)
            ? `<div class="route-stop-note-info">
                 📝 Note: ${escapeHtml(stop.visitNote)}
               </div>`
            : '';

          const preferredDayInfo = preferredCollectionDayLineHtml(preferredCollectionDayForCustomer(pcdNotes, stop.id));

          const gateAccessInfo = gateAccessInstructionLineHtml(gateAccessInstructionForCustomer(gaiNotes, stop.id));

          card.innerHTML = `
            <div class="route-card-left">
              <div class="route-card-header">
                <span class="route-card-stop-num">#${stop.stopNumber}</span>
                <span class="route-card-name">${escapeHtml(stop.name)}</span>
                <span class="route-card-username">@${escapeHtml(stop.username)}</span>
                ${statusBadge}
                ${outcomeBadge}
              </div>
              <div class="route-card-meta">
                <span class="route-card-addr">📍 ${escapeHtml(stop.address)} [${escapeHtml(stop.sector)}]</span>
                <span class="route-card-due">💰 Due: <strong>${formatPKR(Number(stop.totalDue))}</strong></span>
              </div>
              ${promiseDetails}
              ${visitNoteInfo}
              ${preferredDayInfo}
              ${gateAccessInfo}
              ${awayInfo}
              <div class="route-card-contact-row">
                ${stop.phoneUrl ? `<a href="${stop.phoneUrl}" class="action-btn-sm" aria-label="Call ${escapeHtml(stop.name)}">📞 Call</a>` : ''}
                ${stop.alternatePhoneUrl ? `<a href="${stop.alternatePhoneUrl}" class="action-btn-sm" aria-label="Call alternate number for ${escapeHtml(stop.name)}">📞 Alt Call</a>` : ''}
                ${whatsappAction}
                <a href="${stop.mapsQueryUrl}" target="_blank" rel="noopener noreferrer" class="action-btn-sm" aria-label="Navigate to ${escapeHtml(stop.name)}">🗺️ Map</a>
              </div>
            </div>
            <div class="route-outcome-actions">
              ${fieldViewRouteOutcomeButtons({ activeOutcome: outcome, customerId: stop.id })}
            </div>
            <div class="route-action-buttons-row">
              <button type="button" class="action-btn-xs route-reorder-btn" data-move-stop="up" data-customer-id="${escapeHtml(stop.id)}" ${!stop.canMoveUp ? 'disabled' : ''} title="Move Stop Up">▲</button>
              <button type="button" class="action-btn-xs route-reorder-btn" data-move-stop="down" data-customer-id="${escapeHtml(stop.id)}" ${!stop.canMoveDown ? 'disabled' : ''} title="Move Stop Down">▼</button>
              <label class="route-stop-toggle-label">
                <input type="checkbox" class="route-stop-checkbox" data-stop-toggle="${escapeHtml(stop.id)}" ${isStopCollected ? 'checked' : ''}>
                <span>Done</span>
              </label>
              <button type="button" class="action-btn-sm primary-sm" data-stop-collect="${escapeHtml(stop.id)}">Receive Cash</button>
              <button type="button" class="action-btn-sm" data-stop-quick-profile="${escapeHtml(stop.id)}">ℹ️ Profile</button>
              <button type="button" class="action-btn-sm" data-stop-note-btn="${escapeHtml(stop.id)}">📝 Note</button>
            </div>
          `;


          stopsList.appendChild(card);
        });
      }
    }

    return routeData;
  }

  if (sectorFilter && !sectorFilter.dataset?.wiredRoute) {
    if (sectorFilter.dataset) sectorFilter.dataset.wiredRoute = 'true';
    sectorFilter.addEventListener('change', () => {
      triggerHaptic('selection');
      updateUi();
    });
  }

  if (sortFilter && !sortFilter.dataset?.wiredRoute) {
    if (sortFilter.dataset) sortFilter.dataset.wiredRoute = 'true';
    sortFilter.addEventListener('change', () => {
      triggerHaptic('selection');
      updateUi();
    });
  }

  if (searchInput && !searchInput.dataset?.wiredRoute) {
    if (searchInput.dataset) searchInput.dataset.wiredRoute = 'true';
    searchInput.addEventListener('input', () => {
      updateUi();
    });
  }

  if (stopsList && !stopsList.dataset?.wiredRoute) {
    if (stopsList.dataset) stopsList.dataset.wiredRoute = 'true';
    stopsList.addEventListener('click', (e) => {
      // 1. Toggle collected checkbox
      const toggle = e.target.closest('[data-stop-toggle]');
      if (toggle) {
        const custId = toggle.getAttribute('data-stop-toggle');
        const isChecked = toggle.checked;
        triggerHaptic('light');
        markRouteStopCollected(custId, isChecked, storage);
        updateUi();
        if (typeof onToast === 'function') {
          onToast(isChecked ? 'Stop marked as collected' : 'Stop reverted to pending');
        }
        return;
      }

      // 2. 1-Tap Receive Cash -> Quick Collect
      const collectBtn = e.target.closest('[data-stop-collect]');
      if (collectBtn) {
        const custId = collectBtn.getAttribute('data-stop-collect');
        triggerHaptic('medium');
        if (typeof onCollectPayment === 'function') {
          onCollectPayment(custId);
        }
        return;
      }

      // 3. 1-Tap Quick Profile Sheet
      const quickProfileBtn = e.target.closest('[data-stop-quick-profile]');
      if (quickProfileBtn) {
        const custId = quickProfileBtn.getAttribute('data-stop-quick-profile');
        triggerHaptic('selection');
        if (typeof onQuickProfile === 'function') {
          onQuickProfile(custId);
        } else if (typeof onNavigateCustomer === 'function') {
          if (typeof modal?.close === 'function') modal.close();
          onNavigateCustomer(custId);
        }
        return;
      }

      // 4. Fallback Full Profile
      const profileBtn = e.target.closest('[data-stop-profile]');
      if (profileBtn) {
        const custId = profileBtn.getAttribute('data-stop-profile');
        triggerHaptic('selection');
        if (typeof modal?.close === 'function') modal.close();
        else if (modal) modal.removeAttribute('open');
        if (typeof onNavigateCustomer === 'function') {
          onNavigateCustomer(custId);
        }
        return;
      }

      // 5. Copy Reminder draft text
      const copyReminderBtn = e.target.closest('[data-copy-reminder]');
      if (copyReminderBtn) {
        const custId = copyReminderBtn.getAttribute('data-copy-reminder');
        const stop = lastRouteData?.stops?.find(s => s.id === custId);
        if (stop?.whatsappReminderText) {
          triggerHaptic('light');
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(stop.whatsappReminderText).then(() => {
              if (typeof onToast === 'function') onToast(`Reminder copied for ${stop.name}`);
            }).catch(() => {});
          } else if (typeof onToast === 'function') {
            onToast(`Reminder copied for ${stop.name}`);
          }
        }
        return;
      }

      // 6. Set visit outcome (Plan 97: paid, partial, promised, not home,
      // refused, dispute, no answer — icon-led Urdu-labelled buttons)
      const outcomeBtn = e.target.closest('[data-set-outcome]');
      if (outcomeBtn) {
        const outcome = outcomeBtn.getAttribute('data-set-outcome');
        const custId = outcomeBtn.getAttribute('data-customer-id');
        const stop = lastRouteData?.stops?.find(s => s.id === custId);
        if (outcome === 'promised') {
          const tomorrow = new Date();
          tomorrow.setDate(tomorrow.getDate() + 1);
          const defDate = getTodayDateString(tomorrow);
          const promiseDateInput = (typeof window !== 'undefined' && typeof window.prompt === 'function')
            ? window.prompt(`Enter promise date (YYYY-MM-DD) for ${stop?.name || 'Customer'}:`, defDate)
            : defDate;
          if (promiseDateInput && promiseDateInput.trim()) {
            const noteInput = (typeof window !== 'undefined' && typeof window.prompt === 'function')
              ? (window.prompt('Promise note / remarks (optional):', 'Will pay on visit') || '')
              : '';
            saveFieldRouteOutcome(custId, {
              outcome: 'promised',
              promiseDate: promiseDateInput.trim(),
              promiseAmount: stop?.totalDue,
              note: noteInput
            }, storage, undefined, { customer: stop });
            if (typeof onToast === 'function') onToast(`Recorded promise for ${stop?.name || 'Customer'}`);
          }
        } else {
          saveFieldRouteOutcome(custId, outcome, storage, undefined, { customer: stop });
          if (typeof onToast === 'function') {
            const labels = {
              paid: 'Stop marked as Paid (Full)',
              partial: 'Stop marked as Partial Payment',
              not_home: 'Stop marked as Not at Home',
              refused: 'Stop marked as Refused / Disputed'
            };
            onToast(labels[outcome] || `Outcome updated to ${outcome}`);
          }
        }
        triggerHaptic('light');
        updateUi();
        return;
      }

      // 7. Reorder stop (Up / Down)
      const moveBtn = e.target.closest('[data-move-stop]');
      if (moveBtn) {
        const dir = moveBtn.getAttribute('data-move-stop');
        const custId = moveBtn.getAttribute('data-customer-id');
        const sec = sectorFilter ? sectorFilter.value : 'All';
        const fallbackIds = (lastRouteData?.stops || []).map(s => s.id);
        moveRouteStop(custId, dir, sec, fallbackIds, storage);
        if (sortFilter) sortFilter.value = 'manual';
        triggerHaptic('selection');
        updateUi();
        return;
      }

      // 8. Add / Edit Stop Note
      const noteBtn = e.target.closest('[data-stop-note-btn]');
      if (noteBtn) {
        const custId = noteBtn.getAttribute('data-stop-note-btn');
        const stop = lastRouteData?.stops?.find(s => s.id === custId);
        const existingNote = stop?.visitNote || stop?.fieldNote || '';
        const newNote = (typeof window !== 'undefined' && typeof window.prompt === 'function')
          ? window.prompt(`Field note for ${stop?.name || 'Customer'}:`, existingNote)
          : null;
        if (newNote !== null) {
          saveFieldRouteNote(custId, newNote, storage);
          if (stop?.outcome && stop.outcome !== 'pending') {
            saveFieldRouteOutcome(custId, { ...stop, outcome: stop.outcome, note: newNote }, storage, undefined, { customer: stop });
          }
          triggerHaptic('light');
          updateUi();
          if (typeof onToast === 'function') onToast(`Note saved for ${stop?.name || 'Customer'}`);
        }
        return;
      }
    });
  }

  // Filter tabs click wiring
  const routeTabs = modal && typeof modal.querySelectorAll === 'function'
    ? modal.querySelectorAll('[data-route-tab]')
    : [];
  routeTabs.forEach(tabBtn => {
    if (!tabBtn.dataset?.wiredRouteTab) {
      tabBtn.dataset.wiredRouteTab = 'true';
      tabBtn.addEventListener('click', () => {
        const tab = tabBtn.getAttribute('data-route-tab') || 'all';
        currentFilterTab = tab;
        routeTabs.forEach(t => {
          const isSelected = t === tabBtn;
          t.classList.toggle('is-active', isSelected);
          t.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        });
        triggerHaptic('selection');
        updateUi();
      });
    }
  });

  // Route sheet view toggle (Stops | Summary & Target): the tabs only
  // switch visibility — syncRouteView owns is-active/aria-selected and
  // the hidden panels keep updating (updateUi writes by id).
  const routeViewTabs = modal && typeof modal.querySelectorAll === 'function'
    ? modal.querySelectorAll('[data-route-view]')
    : [];
  routeViewTabs.forEach(tabBtn => {
    if (!tabBtn.dataset?.wiredRouteView) {
      tabBtn.dataset.wiredRouteView = 'true';
      tabBtn.addEventListener('click', () => {
        const view = tabBtn.getAttribute('data-route-view') || 'stops';
        currentRouteView = view === 'summary' ? 'summary' : 'stops';
        syncRouteView();
        triggerHaptic('selection');
      });
    }
  });

  // QC-8: changing the history day re-renders only the history
  // list (the route figures are untouched).
  const historyDateEl = document.getElementById('routeHistoryDateFilter');
  if (historyDateEl && !historyDateEl.dataset?.wiredRouteHistory) {
    if (historyDateEl.dataset) historyDateEl.dataset.wiredRouteHistory = 'true';
    historyDateEl.addEventListener('change', () => { renderRouteVisitHistory(); });
  }

  // Open Daily Closing Cash Handover from Field Route Sheet
  const handoverFromRouteBtn = document.getElementById('openHandoverFromRouteBtn');
  if (handoverFromRouteBtn && !handoverFromRouteBtn.dataset?.wiredRoute) {
    handoverFromRouteBtn.dataset.wiredRoute = 'true';
    handoverFromRouteBtn.addEventListener('click', () => {
      // Plan S: when the app wires onOpenHandover, the route modal
      // stays open underneath the daily-closing modal, so the
      // collector returns to the same route view (same sector, tab
      // and search) instead of starting the route over. The fallback
      // keeps the previous close-then-open behaviour.
      if (typeof onOpenHandover === 'function') {
        onOpenHandover();
        return;
      }
      close();
      const dcModal = document.getElementById('dailyClosingModal');
      if (dcModal && typeof dcModal.showModal === 'function') {
        dcModal.showModal();
        const sec = document.getElementById('dailyClosingHandoverSection');
        if (sec && typeof sec.scrollIntoView === 'function') {
          setTimeout(() => sec.scrollIntoView({ behavior: 'smooth' }), 100);
        }
      }
    });
  }

  // ⋯ menu button: toggles the footer menu. The menu itself closes
  // on item tap (the item's own handler runs first — it is bound on
  // the button, which fires before this bubbling listener).
  if (routeFooterMenuBtn && !routeFooterMenuBtn.dataset?.wiredRouteMenu) {
    if (routeFooterMenuBtn.dataset) routeFooterMenuBtn.dataset.wiredRouteMenu = 'true';
    routeFooterMenuBtn.addEventListener('click', () => {
      const willOpen = !routeFooterMenu || routeFooterMenu.hidden;
      setRouteFooterMenu(willOpen);
      triggerHaptic('selection');
    });
  }
  if (routeFooterMenu && !routeFooterMenu.dataset?.wiredRouteMenu) {
    if (routeFooterMenu.dataset) routeFooterMenu.dataset.wiredRouteMenu = 'true';
    routeFooterMenu.addEventListener('click', (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('button')) {
        closeRouteFooterMenu(false);
      }
    });
  }

  if (resetBtn && !resetBtn.dataset?.wiredRoute) {
    if (resetBtn.dataset) resetBtn.dataset.wiredRoute = 'true';
    resetBtn.addEventListener('click', () => {
      clearFieldRouteProgress(storage);
      triggerHaptic('medium');
      updateUi();
      if (typeof onToast === 'function') onToast("Today's route collection progress reset.");
    });
  }

  // Plan 3 (Plan 1-100): operator-set day target. Setting a target
  // changes no collection, commission or handover figure — it only
  // changes the number the day view measures progress against.
  // Clearing it returns the view to the route total dues.
  const dayTargetInput = document.getElementById('dayTargetInput');
  const dayTargetSetBtn = document.getElementById('dayTargetSetBtn');
  const dayTargetClearBtn = document.getElementById('dayTargetClearBtn');
  if (dayTargetSetBtn && !dayTargetSetBtn.dataset?.wiredRoute) {
    if (dayTargetSetBtn.dataset) dayTargetSetBtn.dataset.wiredRoute = 'true';
    dayTargetSetBtn.addEventListener('click', () => {
      const amount = dayTargetInput ? Number(dayTargetInput.value) : NaN;
      setDayTarget(storage, lastRouteData?.date || getTodayDateString(), amount);
      triggerHaptic('medium');
      updateUi();
      if (typeof onToast === 'function') onToast('Day target saved.');
    });
  }
  if (dayTargetClearBtn && !dayTargetClearBtn.dataset?.wiredRoute) {
    if (dayTargetClearBtn.dataset) dayTargetClearBtn.dataset.wiredRoute = 'true';
    dayTargetClearBtn.addEventListener('click', () => {
      clearDayTarget(storage, lastRouteData?.date || getTodayDateString());
      if (dayTargetInput) dayTargetInput.value = '';
      triggerHaptic('medium');
      updateUi();
      if (typeof onToast === 'function') onToast('Day target cleared.');
    });
  }

  if (copyBtn && !copyBtn.dataset?.wiredRoute) {
    if (copyBtn.dataset) copyBtn.dataset.wiredRoute = 'true';
    copyBtn.addEventListener('click', () => {
      const manifest = generateFieldRouteManifestText(lastRouteData);
      triggerHaptic('medium');
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(manifest).then(() => {
          if (typeof onToast === 'function') onToast('Field collection manifest copied to clipboard.');
        }).catch(() => {});
      } else if (typeof onToast === 'function') {
        onToast('Field collection manifest copied to clipboard.');
      }
    });
  }

  if (shareWhatsappBtn && !shareWhatsappBtn.dataset?.wiredRoute) {
    if (shareWhatsappBtn.dataset) shareWhatsappBtn.dataset.wiredRoute = 'true';
    shareWhatsappBtn.addEventListener('click', () => {
      const manifest = generateFieldRouteManifestText(lastRouteData);
      triggerHaptic('medium');
      const waUrl = `https://wa.me/?text=${encodeURIComponent(manifest)}`;
      if (typeof window !== 'undefined') {
        window.open(waUrl, '_blank');
      }
    });
  }

  if (printSlipBtn && !printSlipBtn.dataset?.wiredRoute) {
    if (printSlipBtn.dataset) printSlipBtn.dataset.wiredRoute = 'true';
    printSlipBtn.addEventListener('click', () => {
      triggerHaptic('medium');
      const slipHtml = generateFieldRouteSlipHtml(lastRouteData);
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`<!DOCTYPE html><html><head><title>Field Route Manifest</title></head><body>${slipHtml}</body></html>`);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 250);
      }
    });
  }

  function open(preferredSector) {
    closeRouteFooterMenu(false);
    // Field Collection Route 5 fixes (D2): the sheet always opens on
    // Stops (the working view) — a previous visit to Summary does not
    // stick across opens.
    currentRouteView = 'stops';
    syncRouteView();
    if (preferredSector && sectorFilter) {
      sectorFilter.value = preferredSector;
    }
    updateUi();
    if (typeof modal?.showModal === 'function') {
      modal.showModal();
    } else if (modal) {
      modal.setAttribute('open', '');
    }
    triggerHaptic('selection');
  }

  function close() {
    if (typeof modal?.close === 'function') {
      modal.close();
    } else if (modal) {
      modal.removeAttribute('open');
    }
  }

  if (closeBtn && !closeBtn.dataset?.wiredRoute) {
    if (closeBtn.dataset) closeBtn.dataset.wiredRoute = 'true';
    closeBtn.addEventListener('click', () => close());
  }

  if (modal && !modal.dataset?.wiredBackdrop) {
    if (modal.dataset) modal.dataset.wiredBackdrop = 'true';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
  }

  openBtns.forEach((btn) => {
    if (!btn.dataset?.wiredRouteOpen) {
      if (btn.dataset) btn.dataset.wiredRouteOpen = 'true';
      btn.addEventListener('click', () => {
        const targetSector = btn.getAttribute('data-field-sector') || null;
        open(targetSector);
      });
    }
  });

  return {
    open,
    close,
    recalculate: () => updateUi(),
    getRouteData: () => lastRouteData || updateUi(),
    setFilterTab: (tab) => {
      currentFilterTab = tab;
      return updateUi();
    },
    // Plan S: the view the collector is standing on, and a way to
    // put it back after a handover round-trip. The app sanitises
    // these through preserve/restoreFieldDayView before applying.
    getViewState: () => ({
      sector: sectorFilter ? sectorFilter.value : 'All',
      sortBy: sortFilter ? sortFilter.value : 'priority',
      query: searchInput ? searchInput.value : '',
      filterTab: currentFilterTab
    }),
    restoreViewState: (view = {}) => {
      if (sectorFilter && view.sector != null) sectorFilter.value = view.sector;
      if (sortFilter && view.sortBy != null) sortFilter.value = view.sortBy;
      if (searchInput && view.query != null) searchInput.value = view.query;
      if (view.filterTab != null) currentFilterTab = view.filterTab;
      return updateUi();
    }
  };
}
